// F2.0-01: planets spin clockwise or counter-clockwise, chosen deterministically
// from the seed; moon orbits are a separate concept; everything on the surface
// follows the spin; determinism, save/load/replay and old saves are preserved.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/sim/worldgen';
import { Session, replay, hashState } from '../src/sim/session';
import { rotationAt, orbitAngleAt } from '../src/sim/orbit';
import { surfaceToWorld, worldToSurface, layerWorldAngle, isOcean } from '../src/sim/coords';
import { canonicalHash } from '../src/sim/canonical';
import { createSave, loadSave, SAVE_VERSION, SaveError } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { PROTOCOL_VERSION } from '../src/net/protocol';
import type { Body, GameState, WorldConfig } from '../src/sim/types';
import { testConfig } from './helpers';

const homeOf = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;
const wrap = (x: number) => x - Math.floor(x);
/** Signed shortest difference b - a in turns, in (-0.5, 0.5]. */
const dTurns = (a: number, b: number) => {
  const d = wrap(b - a);
  return d > 0.5 ? d - 1 : d;
};

/** First seed (from a fixed list) whose home planet spins in `spin`. */
function seedWithHomeSpin(spin: 1 | -1): WorldConfig {
  for (let i = 0; i < 64; i++) {
    const cfg = testConfig({ seed: `spin-${i}`, meteorsPerDay: 300, maxMoonsPerPlanet: 2 });
    if (homeOf(createWorld(cfg)).spin === spin) return cfg;
  }
  throw new Error('no seed found');
}

describe('spin direction (F2.0-01)', () => {
  it('is chosen deterministically from the seed; both directions occur; stars and locked moons follow their orbit', () => {
    const counts = { 1: 0, [-1]: 0 } as Record<number, number>;
    for (let i = 0; i < 24; i++) {
      const cfg = testConfig({ seed: `spin-${i}`, maxMoonsPerPlanet: 2 });
      const a = createWorld(cfg);
      const b = createWorld(cfg);
      expect(a.bodies.map((x) => x.spin)).toEqual(b.bodies.map((x) => x.spin));
      for (const body of a.bodies) {
        expect([1, -1]).toContain(body.spin);
        if (body.kind === 'star' || body.kind === 'moon') expect(body.spin).toBe(1);
        if (body.kind === 'planet' || body.kind === 'asteroid') counts[body.spin]!++;
      }
    }
    expect(counts[1]).toBeGreaterThan(10);
    expect(counts[-1]).toBeGreaterThan(10);
    // Planets of one system do not all turn the same way.
    const mixed = Array.from({ length: 24 }, (_, i) => createWorld(testConfig({ seed: `spin-${i}` }))).some((w) => new Set(w.bodies.filter((b) => b.kind === 'planet').map((b) => b.spin)).size === 2);
    expect(mixed).toBe(true);
  });

  it('spin uses its own random stream: apart from the new field, worlds equal those of the F1.0 code', () => {
    // Hashes computed with the F1.0 code (commit 4478828) for the same configs.
    const f1 = {
      'spin-compat': '45d3fcf18f241b1b06cd27061bf1405cc98e355e6598dafff0d2cf36ccd3e65a',
      genesis: 'ea0c21e1a3a1ccb57e5d640ab87c39a746fd45a89a7737454b0d216d053cdc24',
      perf: '879d73f5748661b9203d9d9e447184e6bbc8aab905bd2dc5c3446aaff8524cda',
    };
    for (const [seed, hash] of Object.entries(f1)) {
      const w = createWorld(testConfig({ seed, meteorsPerDay: 50 })) as unknown as { schema: number; bodies: Record<string, unknown>[] };
      w.schema = 2;
      for (const b of w.bodies) delete b.spin;
      expect(canonicalHash(w), seed).toBe(hash);
    }
  });

  it('rotation, day/night and surface<->world mapping follow the spin; the orbit direction does not', () => {
    const w = createWorld(testConfig({ seed: 'spin-axes' }));
    const planet = w.bodies.find((b) => b.kind === 'planet')!;
    for (const spin of [1, -1] as const) {
      const b: Body = { ...planet, spin };
      const dt = b.rotationPeriodS / 100;
      // Rotation advances by spin * dt / period.
      expect(dTurns(rotationAt(b, 0), rotationAt(b, dt))).toBeCloseTo((spin * dt) / b.rotationPeriodS, 9);
      // The orbit runs prograde for both spins.
      expect(dTurns(orbitAngleAt(b, 0), orbitAngleAt(b, dt))).toBeGreaterThan(0);
      // A fixed surface point (a building, a parked unit) is carried round with the spin.
      const sp = 0.3;
      expect(Math.sign(dTurns(surfaceToWorld(b, sp, 0), surfaceToWorld(b, sp, dt)))).toBe(spin);
      expect(layerWorldAngle(b, 'surface', sp, dt)).toBeCloseTo(surfaceToWorld(b, sp, dt), 12);
      // The sub-star point moves over the surface against the spin (day/night order reverses).
      const towardStar = 0.5;
      expect(Math.sign(dTurns(worldToSurface(b, towardStar, 0), worldToSurface(b, towardStar, dt)))).toBe(-spin);
      // Round trip is exact for both directions.
      for (const t of [0, dt, 7 * dt, 1e7]) expect(wrap(worldToSurface(b, surfaceToWorld(b, sp, t), t))).toBeCloseTo(sp, 9);
    }
  });

  for (const spin of [1, -1] as const) {
    it(`simulation with a home planet spinning ${spin === 1 ? 'clockwise' : 'counter-clockwise'} is deterministic across replay and save/load`, () => {
      const cfg = seedWithHomeSpin(spin);
      const a = Session.fromConfig(cfg);
      const b = Session.fromConfig(cfg);
      expect(homeOf(a.state).spin).toBe(spin);
      const me = a.state.states[0]!.id;
      const home = homeOf(a.state);
      const land = home.sectors.find((x) => x.owner === me && !isOcean(home, x))!;
      const unit = a.state.units.find((u) => u.owner === me && u.kind === 'ground')!;
      const target = home.sectors.find((x) => x.index !== land.index && !isOcean(home, x))!;
      const startAngle = unit.angle;
      let saved = '';
      for (let t = 0; t < 600; t++) {
        if (t === 3) for (const s of [a, b]) s.submit({ issuer: me, cmd: { type: 'build', bodyId: home.id, sector: land.index, building: 'workshop', layer: 'surface' } });
        if (t === 4) for (const s of [a, b]) s.submit({ issuer: me, cmd: { type: 'moveUnit', unitId: unit.id, targetAngle: (target.index + 0.5) / home.sectors.length } });
        if (t === 300) saved = createSave(a.state, a.log);
        a.tick();
        b.tick();
      }
      expect(a.state.impacts.length).toBeGreaterThan(0);
      // The surface unit moved in the surface frame (it is carried by the spin in the world frame).
      expect(a.state.units.find((u) => u.id === unit.id)!.angle).not.toBe(startAngle);
      expect(a.hash()).toBe(b.hash());
      expect(hashState(replay(cfg, a.log, a.state.tick))).toBe(a.hash());
      const loaded = loadSave(saved);
      expect(loaded.migratedFrom).toBe(SAVE_VERSION);
      const c = new Session(loaded.state, loaded.log);
      while (c.state.tick < a.state.tick) c.tick();
      expect(c.hash()).toBe(a.hash());
      expect(homeOf(c.state).spin).toBe(spin);
    });
  }

  it('impacts land in the sector under the contact point for both spins', () => {
    for (const spin of [1, -1] as const) {
      const s = Session.fromConfig(seedWithHomeSpin(spin));
      s.run(3000);
      const recs = s.state.impacts.filter((r) => r.sector >= 0);
      expect(recs.length).toBeGreaterThan(0);
      for (const r of recs) {
        const body = s.state.bodies.find((b) => b.id === r.bodyId)!;
        expect(Math.floor(wrap(r.angle) * body.sectors.length)).toBe(r.sector);
      }
    }
  });

  it('validation rejects a missing or invalid spin and a counter-rotating locked moon; snapshots carry the spin', () => {
    const w = createWorld(testConfig({ seed: 'spin-val', maxMoonsPerPlanet: 2 }));
    expect(validateState(w)).toEqual([]);
    const bad = structuredClone(w) as unknown as { bodies: Record<string, unknown>[] };
    bad.bodies[1]!.spin = 0;
    expect(validateState(bad).join()).toMatch(/spin must be 1 or -1/);
    delete bad.bodies[1]!.spin;
    expect(validateState(bad).join()).toMatch(/spin must be 1 or -1/);
    const moon = structuredClone(w);
    const m = moon.bodies.find((b) => b.kind === 'moon');
    if (m) {
      m.spin = -1;
      expect(validateState(moon).join()).toMatch(/tidally locked/);
    }
    const v = projectState(w, w.states[0]!.id);
    expect(v.bodies.map((b) => b.spin)).toEqual(w.bodies.map((b) => b.spin));
    expect(PROTOCOL_VERSION).toBe(3);
  });
});

describe('save migration to v3 (F2.0-01)', () => {
  it('a real F1.0 (v2) save loads with spin +1 and continues exactly like the F1.0 code', () => {
    const text = readFileSync('tests/fixtures/save-v2-f1.json', 'utf8');
    const expected = JSON.parse(readFileSync('tests/fixtures/save-v2-f1.expected.json', 'utf8')) as { savedTick: number; schema2HashAfter300: string; excavated: number };
    expect(JSON.parse(text).version).toBe(2);
    const { state, log, migratedFrom } = loadSave(text);
    expect(migratedFrom).toBe(2);
    expect(state.schema).toBe(3);
    expect(state.tick).toBe(expected.savedTick);
    expect(state.bodies.every((b) => b.spin === 1)).toBe(true);
    expect(homeOf(state).sectors.some((x) => x.excavatedSlots === expected.excavated)).toBe(true);
    const s = new Session(state, log);
    for (let i = 0; i < 300; i++) s.tick();
    const v2 = structuredClone(s.state) as unknown as { schema: number; bodies: Record<string, unknown>[] };
    v2.schema = 2;
    for (const b of v2.bodies) delete b.spin;
    expect(canonicalHash(v2)).toBe(expected.schema2HashAfter300);
    expect(JSON.parse(createSave(s.state, s.log)).version).toBe(SAVE_VERSION);
  });

  it('a corrupted F1.0 save is still rejected before migration', () => {
    const text = readFileSync('tests/fixtures/save-v2-f1.json', 'utf8').replace('"tick":400', '"tick":401');
    expect(() => loadSave(text)).toThrow(SaveError);
  });
});
