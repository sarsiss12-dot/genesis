import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { gripIssue, isSmall, restG } from '../src/sim/approach';
import { coast } from '../src/sim/kepler';
import { wellsOf } from '../src/sim/gravity';
import { flightOrbit, type CraftKit } from '../src/sim/spaceflight';
import { restPlace } from '../src/sim/landing';
import { relativeOrbitPosition } from '../src/sim/orbit';
import { bodyGm } from '../src/sim/physics';
import { hashState, Session } from '../src/sim/session';
import { remoteReading } from '../src/sim/sky';
import { familyName, rockClass, ROCK_LABEL } from '../src/sim/smallBodies';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Body } from '../src/sim/types';
import { createWorld, validateConfig } from '../src/sim/worldgen';
import { testConfig } from './helpers';

const world = (seed: string, over: object = {}) => createWorld(testConfig({ seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, ...over }));
const sha = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex');

describe('AST-01 near small bodies: a natural variety, nothing old moved', () => {
  it('every body, deposit and id a seed had in 87fb50f is as it was; the new ones come after them', () => {
    // Fingerprints of all bodies taken with the code of 87fb50f.
    const was: [string, number, string][] = [['c', 17, 'c041840df0efa7f7b1da69ba57358937723d88ed'], ['s2', 19, '5212827d2e76c7033b8579050fe606c289f9684d'], ['M1', 21, '6a1b592aec98173c2b7111253391ef699f67a283'], ['k6', 17, '422bf70dd4eb2180dc40c5170be6d15ec98284dc']];
    let more = 0;
    for (const [seed, n, print] of was) {
      const w = world(seed);
      expect(sha(w.bodies.slice(0, n)), seed).toBe(print);
      expect(w.bodies.slice(0, n).every((b) => !b.family)).toBe(true);
      expect(w.bodies.slice(n).every((b) => b.family && b.id > w.bodies[n - 1]!.id)).toBe(true);
      more += w.bodies.length - n;
      expect(sha(world(seed, { nearAsteroids: false }).bodies)).toBe(print);
    }
    expect(more).toBeGreaterThan(0);
    expect(sha(createWorld(testConfig({ seed: 'classic1' })).bodies.slice(0, 19))).toBe('ae7607c8092eaa7bab6552dd61c8f839843e2690');
  });
  it('none, six or two hundred: no asteroids asked for, none at all; many keep every rule of a body', () => {
    const none = world('k6', { asteroidCount: 0 });
    expect(none.bodies.some((b) => b.kind === 'asteroid')).toBe(false);
    expect(validateConfig(testConfig({ nearAsteroids: 1 as unknown as boolean })).length).toBeGreaterThan(0);
    const many = world('k6', { asteroidCount: 200 });
    expect(many.bodies.filter((b) => b.kind === 'asteroid' && !b.family)).toHaveLength(200);
    expect(validateState(many)).toEqual([]);
    expect(hashState(world('k6', { asteroidCount: 200 }))).toBe(hashState(many));
    expect(new Set(many.bodies.map((b) => b.id)).size).toBe(many.bodies.length);
  });
  it('over sixty worlds: some have a caught stone or a companion near home, many do not; no family and no ore is promised', () => {
    const all = Array.from({ length: 60 }, (_, i) => world(`w${i}`));
    const small = all.flatMap((w) => w.bodies.filter((b) => b.family));
    const withHome = all.filter((w) => w.bodies.some((b) => b.family === 'captured' && b.orbit!.parentId === w.homeBodyId)).length;
    expect(withHome).toBeGreaterThan(5);
    expect(withHome).toBeLessThan(35);
    expect(new Set(small.map((b) => b.family))).toEqual(new Set(['captured', 'near', 'comet']));
    expect(small.filter((b) => b.family === 'comet').length).toBeLessThan(25);
    const kinds = new Map<string, number>();
    for (const b of small) kinds.set(rockClass(b.traits!), (kinds.get(rockClass(b.traits!)) ?? 0) + 1);
    expect(Object.keys(ROCK_LABEL).every((k) => (kinds.get(k) ?? 0) > 0)).toBe(true);
    // Rare metals: some stones have them in reach, most do not.
    const rare = small.filter((b) => b.veins?.some((v) => v.layer === 'surface' && ['titanium', 'nickel', 'tungsten', 'rareEarth'].includes(v.resource)));
    expect(rare.length).toBeGreaterThan(0);
    expect(rare.length).toBeLessThan(small.length / 2);
    for (const b of small) {
      // Real ground, finite deposits, no air, sea or life.
      expect(b.radiusKm).toBeGreaterThanOrEqual(1);
      expect(b.radiusKm).toBeLessThanOrEqual(22);
      expect([b.atmosphereKm, b.sectors.length, b.climate?.pressureMbar ?? 0, b.climate?.liquid ?? null]).toEqual([0, 12, 0, null]);
      expect(b.sectors.every((s) => s.flora === 0 && s.fauna === 0 && s.owner === null && s.elevationM > b.seaLevelM)).toBe(true);
      expect(b.rotationPeriodS).toBeGreaterThan(8000);
      for (const v of b.veins ?? []) for (const i of v.sectors) expect(Object.values(b.sectors[i]![v.layer]).every((t) => Number.isInteger(t) && t! > 0 && t! < 1e7)).toBe(true);
    }
    expect(familyName(small[0]!)).not.toBe('');
  });
  it('a stone caught by a planet lies beyond its moons, inside its hold, and its orbit is the one of its distance', () => {
    for (let i = 0; i < 40; i++) {
      const w = world(`w${i}`);
      const wells = wellsOf(w.bodies);
      for (const b of w.bodies.filter((x) => x.family === 'captured')) {
        const p = w.bodies.find((x) => x.id === b.orbit!.parentId)!;
        const far = b.orbit!.radiusKm * (1 + b.orbit!.eccentricity!);
        expect(far).toBeLessThan(wells.by.get(p.id)!.soiKm);
        for (const m of w.bodies) if (m.kind === 'moon' && m.orbit!.parentId === p.id) expect(b.orbit!.radiusKm * (1 - b.orbit!.eccentricity!)).toBeGreaterThan(m.orbit!.radiusKm);
        const n = (2 * Math.PI * Math.sqrt(b.orbit!.radiusKm ** 3 / bodyGm(p))) / b.orbit!.periodS;
        expect(n).toBeCloseTo(1, 3);
      }
    }
  });
});

describe('AST-01 knowledge: nothing of what was not found', () => {
  it('a player is not told of an unknown stone, how many there are, or what a known one holds', () => {
    const s = Session.fromConfig(testConfig({ seed: 'k6', species: structuredClone(DEFAULT_SPECIES), demoAssets: false }));
    const st = s.state.states[0]!;
    const stone = s.state.bodies.find((b) => b.family === 'captured')!;
    const text = () => JSON.stringify(projectState(s.state, st.id));
    expect(st.sky![String(stone.id)]?.level ?? 0).toBe(0);
    let v = projectState(s.state, st.id);
    expect(v.nextId).toBe(0);
    expect([...v.bodies, ...(v.sky ?? [])].some((b) => b.id === stone.id)).toBe(false);
    expect(text()).not.toContain(stone.name);
    st.sky![String(stone.id)] = { level: 2, progress: 0, seen: 0 };
    v = projectState(s.state, st.id);
    let seen = v.sky!.find((b) => b.id === stone.id)!;
    expect([seen.orbit, seen.read, seen.sectorCount]).toEqual([null, null, null]);
    st.sky![String(stone.id)] = { level: 3, progress: 0, read: true } as never;
    v = projectState(s.state, st.id);
    seen = v.sky!.find((b) => b.id === stone.id)!;
    expect(seen.orbit).toEqual(stone.orbit);
    // Its colours tell the kind of rock, never an ore.
    expect(seen.read).toEqual(remoteReading(stone));
    expect(seen.read!.rock).toBe(rockClass(stone.traits!));
    const card = JSON.stringify(seen);
    for (const word of ['veins', 'surface"', 'traits', 'dug', 'reserve']) expect(card).not.toContain(word);
  });
  it('a real save of 87fb50f (v29, a craft on its way) loads twice the same, gets no new stones and flies on', async () => {
    const { readFileSync } = await import('node:fs');
    const text = readFileSync('tests/fixtures/save-v29-uza11-mission.json', 'utf8');
    const a = loadSave(text);
    expect([a.migratedFrom, a.state.schema]).toEqual([29, 30]);
    expect(validateState(a.state)).toEqual([]);
    expect(a.state.bodies.some((b) => b.family)).toBe(false);
    const old = (JSON.parse(text) as { state: { bodies: Body[]; units: { id: number; spaceflight?: unknown; craft?: unknown }[]; states: { sky?: unknown; mapped?: unknown; seen?: unknown }[] } }).state;
    expect(a.state.bodies).toEqual(old.bodies);
    for (const u of old.units.filter((x) => x.spaceflight)) expect(a.state.units.find((x) => x.id === u.id)).toMatchObject({ spaceflight: u.spaceflight, ...(u.craft ? { craft: u.craft } : {}) });
    a.state.states.forEach((q, i) => expect([q.sky, q.mapped, q.seen]).toEqual([old.states[i]!.sky, old.states[i]!.mapped, old.states[i]!.seen]));
    const [x, y] = [new Session(a.state), new Session(loadSave(text).state)];
    x.run(1440);
    y.run(720);
    const z = new Session(loadSave(createSave(y.state, [])).state);
    z.run(720);
    expect(z.hash()).toBe(x.hash());
    expect(validateState(x.state)).toEqual([]);
  });
});

describe('AST-02 physics of a small body', () => {
  const kit = { anchorN: 60_000, legsKg: 60_000 } as CraftKit;
  it('hardly any weight: legs do not hold, an anchor does unless the ground is too steep or turns too fast', () => {
    const w = world('k6');
    const b = w.bodies.find((x) => x.family === 'captured')!;
    expect(isSmall(b)).toBe(true);
    expect(restG(b)).toBeLessThan(0.05);
    const { legsKg: _l, ...hook } = kit;
    const { anchorN: _a, ...legs } = kit;
    const q = restPlace(b, 0).slope;
    expect(gripIssue(legs as CraftKit, 5000, b, 0)).toMatch(/seker/);
    expect(gripIssue(hook as CraftKit, 5000, b, Math.min(q, 0.5))).toBeNull();
    expect(gripIssue(kit, 5000, b, 1.2)).toMatch(/dik/);
    expect(gripIssue(kit, 5000, { ...b, rotationPeriodS: 60 }, 0)).toMatch(/savrulma/);
    expect(gripIssue(undefined, 5000, b, 0)).toMatch(/kıskaç/);
  });
  it('an orbit round so small a body holds in its own field', () => {
    const w = world('k6');
    const b = w.bodies.find((x) => x.family === 'captured')!;
    const well = wellsOf(w.bodies).by.get(b.id)!;
    const r = 1.6 * b.radiusKm;
    expect(r).toBeLessThan(well.soiKm);
    const v = Math.sqrt(well.gm / r);
    const o = flightOrbit({ position: { x: r, y: 0 }, velocity: { x: 0, y: v } } as never, well.gm)!;
    expect(o.eccentricity).toBeLessThan(1e-6);
    const m = coast({ x: r, y: 0 }, { x: 0, y: v }, well.gm, o.periodS! / 2)!;
    expect(m.position.x).toBeCloseTo(-r, 3);
    // It moves on while a craft is under way.
    const [p, q] = [relativeOrbitPosition(b.orbit!, 0), relativeOrbitPosition(b.orbit!, 86_400)];
    expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(10 * b.radiusKm);
  });
});
