import { describe, expect, it } from 'vitest';
import { aimedMeteor, applyImpact, sectorFootprint, sweptCircleHit } from '../src/sim/meteor';
import { Session, hashState, replay } from '../src/sim/session';
import { createWorld } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { rotationAt, timeAt } from '../src/sim/orbit';
import { sectorCenter, sectorOf, isOcean } from '../src/sim/coords';
import { wrapTurns } from '../src/sim/dmath';
import { RESOURCES, type Body, type GameState, type ResourceMap } from '../src/sim/types';
import type { MeteorType } from '../src/sim/constants';
import type { Envelope } from '../src/sim/commands';
import { testConfig } from './helpers';

const home = (s: GameState): Body => s.bodies.find((b) => b.id === s.homeBodyId)!;

/** Spawn command for a head-on meteor that will strike `body` near surface angle `surfaceAngle`. */
function strike(s: GameState, body: Body, surfaceAngle: number, o: { massT?: number; speedKmS?: number; distanceKm?: number; offsetKm?: number; type?: MeteorType } = {}): Envelope {
  const speed = o.speedKmS ?? 20;
  const dist = o.distanceKm ?? body.radiusKm + 2000;
  const flight = (dist - body.radiusKm) / speed; // seconds until contact (head-on)
  const tHit = timeAt(s.tick) + flight; // meteor is spawned during this tick and moves from its start
  const approach = wrapTurns(surfaceAngle + rotationAt(body, tHit));
  const spec = aimedMeteor(s, body.id, { distanceKm: dist, speedKmS: speed, approach, offsetKm: o.offsetKm ?? 0, massT: o.massT ?? 1e11, type: o.type ?? 'stony' });
  return { issuer: 'host', cmd: { type: 'spawnMeteor', ...spec } };
}

function totalResources(s: GameState): Record<string, number> {
  const t: Record<string, number> = {};
  const add = (m: ResourceMap) => {
    for (const r of RESOURCES) t[r] = (t[r] ?? 0) + (m[r] ?? 0);
  };
  for (const b of s.bodies) for (const sec of b.sectors) {
    add(sec.surface);
    add(sec.underground);
  }
  for (const st of s.states) add(st.stock);
  return t;
}

function populatedSector(s: GameState) {
  const b = home(s);
  return b.sectors.filter((x) => x.population > 0).sort((a, c) => c.population - a.population)[0]!;
}

describe('swept collision', () => {
  it('detects contact for any speed (no tunnelling) and reports misses', () => {
    // Passes straight through the circle within one step: must hit at the entry point.
    const s = sweptCircleHit({ x: -1e7, y: 0 }, { x: 1e7, y: 0 }, 1)!;
    expect(Math.abs(-1e7 + s * 2e7 + 1)).toBeLessThan(1e-6); // contact point within 1e-6 of x = -1
    expect(sweptCircleHit({ x: -10, y: 0 }, { x: -5, y: 0 }, 1)).toBeNull(); // falls short
    expect(sweptCircleHit({ x: -10, y: 2 }, { x: 10, y: 2 }, 1)).toBeNull(); // passes beside
    expect(sweptCircleHit({ x: 5, y: 0 }, { x: 10, y: 0 }, 1)).toBeNull(); // moving away
    expect(sweptCircleHit({ x: 0.5, y: 0 }, { x: 10, y: 0 }, 1)).toBe(0); // starts inside
  });

  it('a 100,000 km/s meteor hits the planet instead of tunnelling through it', () => {
    const s = Session.fromConfig(testConfig({ seed: 'tunnel' }));
    const b = home(s.state);
    s.submit(strike(s.state, b, 0.2, { speedKmS: 100000, distanceKm: 3e6, massT: 1000 }));
    const ev = s.run(3);
    const hits = ev.filter((e) => e.type === 'impact');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ bodyId: b.id, kind: 'impact' });
    expect(s.state.meteors).toHaveLength(0);
  });

  it('a 100,000 km/s meteor also hits a 1 km asteroid', () => {
    const s = Session.fromConfig(testConfig({ seed: 'tiny', asteroidCount: 3 }));
    const ast = s.state.bodies.find((b) => b.kind === 'asteroid')!;
    ast.radiusKm = 1;
    s.submit(strike(s.state, ast, 0.1, { speedKmS: 100000, distanceKm: 4e6, massT: 10 }));
    const ev = s.run(3);
    expect(ev.filter((e) => e.type === 'impact')).toEqual([expect.objectContaining({ bodyId: ast.id })]);
  });

  it('a near miss leaves everything untouched and the meteor keeps flying', () => {
    const s = Session.fromConfig(testConfig({ seed: 'miss' }));
    const b = home(s.state);
    s.submit(strike(s.state, b, 0.3, { offsetKm: b.radiusKm * 1.3 }));
    s.tick();
    const before = structuredClone(b.sectors);
    const ev = s.run(200);
    expect(ev.filter((e) => e.type === 'impact')).toHaveLength(0);
    expect(b.sectors).toEqual(before);
    expect(b.craters).toHaveLength(0);
    expect(s.state.meteors).toHaveLength(1);
  });

  it('impact lands where it was aimed on the rotating surface', () => {
    const s = Session.fromConfig(testConfig({ seed: 'aim' }));
    const b = home(s.state);
    for (const target of [0.05, 0.37, 0.81]) {
      s.submit(strike(s.state, b, target, { massT: 100 }));
      const ev = s.run(10);
      const hit = ev.find((e) => e.type === 'impact')!;
      expect(hit).toBeDefined();
      expect(hit.type === 'impact' && hit.sector).toBe(sectorOf(target, b.sectors.length));
    }
  });
});

describe('impact effects', () => {
  it('damage is local: sectors outside the effect radius and other bodies are unchanged', () => {
    const s = Session.fromConfig(testConfig({ seed: 'local' }));
    const b = home(s.state);
    const target = populatedSector(s.state);
    const others = structuredClone(s.state.bodies.filter((x) => x.id !== b.id));
    const before = structuredClone(b.sectors);
    s.submit(strike(s.state, b, sectorCenter(target.index, b.sectors.length), { massT: 1e11 }));
    s.run(20);
    const rec = s.state.impacts[0]!;
    expect(rec.kind).toBe('impact');
    expect(rec.affectedSectors).toContain(target.index);
    expect(rec.affectedSectors.length).toBeLessThan(b.sectors.length / 4);
    for (const sec of b.sectors) {
      if (!rec.affectedSectors.includes(sec.index)) expect(sec).toEqual(before[sec.index]);
    }
    const tgt = b.sectors[target.index]!;
    expect(tgt.population).toBeLessThan(before[target.index]!.population);
    expect(tgt.damage).toBeGreaterThan(0);
    expect(tgt.elevationM).toBeLessThan(before[target.index]!.elevationM);
    expect(rec.populationLost).toBe(before.reduce((a, x) => a + x.population, 0) - b.sectors.reduce((a, x) => a + x.population, 0));
    expect(s.state.bodies.filter((x) => x.id !== b.id)).toEqual(others);
  });

  it('footprint severity falls off with distance and wraps around the 0/1 seam', () => {
    const s = createWorld(testConfig());
    const b = home(s);
    const f = sectorFootprint(b, 0.0001, 900, 300);
    const idx = f.map((x) => x.index);
    expect(idx).toContain(0);
    expect(idx).toContain(b.sectors.length - 1); // wrapped neighbour
    const centre = f.find((x) => x.index === 0)!;
    for (const x of f) expect(x.severity).toBeLessThanOrEqual(centre.severity);
  });

  it('mass is conserved: deposited + vaporised = meteor mass, exposure moves but never creates', () => {
    const s = Session.fromConfig(testConfig({ seed: 'mass' }));
    const b = home(s.state);
    for (const sec of b.sectors) sec.undergroundDepthM = 200; // let craters expose buried deposits
    const before = totalResources(s.state);
    const types: MeteorType[] = ['stony', 'iron', 'carbonaceous', 'iron'];
    types.forEach((type, i) => {
      s.submit(strike(s.state, b, 0.1 + i * 0.2, { massT: 3e10 + i * 7777, type }));
      s.run(10);
    });
    expect(s.state.impacts).toHaveLength(4);
    const after = totalResources(s.state);
    const deposited: Record<string, number> = {};
    for (const r of s.state.impacts) {
      const dep = Object.values(r.deposited).reduce((a, x) => a + x, 0);
      expect(dep + r.vaporizedT).toBe(r.massT);
      for (const [k, v] of Object.entries(r.deposited)) deposited[k] = (deposited[k] ?? 0) + v;
    }
    for (const res of RESOURCES) expect(after[res]).toBe(before[res]! + (deposited[res] ?? 0));
    expect(s.state.impacts.some((r) => Object.keys(r.exposed).length > 0)).toBe(true);
  });

  it('no automatic rare loot: stony impacts deposit no iridium/platinum; iron impacts deposit them proportionally', () => {
    const s = Session.fromConfig(testConfig({ seed: 'rare' }));
    const b = home(s.state);
    for (const sec of b.sectors) sec.undergroundDepthM = 1e9; // no exposure, isolate deposits
    s.submit(strike(s.state, b, 0.2, { massT: 1_000_000, type: 'stony' }));
    s.run(10);
    s.submit(strike(s.state, b, 0.6, { massT: 1_000_000, type: 'iron' }));
    s.run(10);
    const [stony, iron] = s.state.impacts;
    expect(stony!.deposited.iridium ?? 0).toBe(0);
    expect(stony!.deposited.platinum ?? 0).toBe(0);
    const retained = Math.floor((1_000_000 * 300) / 1000);
    expect(iron!.deposited.iridium).toBe(Math.floor((retained * 3000) / 1e6));
    expect(iron!.deposited.platinum).toBe(Math.floor((retained * 2000) / 1e6));
  });

  it('small, low-energy meteors burn up in the atmosphere: no crater, no deposit; airless moons do get craters', () => {
    const s = Session.fromConfig(testConfig({ seed: 'air', maxMoonsPerPlanet: 3 }));
    const b = home(s.state);
    s.submit(strike(s.state, b, 0.4, { massT: 50 })); // radius ~1.6 m < 25 m threshold
    s.run(10);
    expect(s.state.impacts[0]).toMatchObject({ kind: 'airburst', craterId: null, deposited: {}, vaporizedT: 50 });
    expect(b.craters).toHaveLength(0);
    const moon = s.state.bodies.find((x) => x.kind === 'moon')!;
    s.submit(strike(s.state, moon, 0.4, { massT: 50, distanceKm: moon.radiusKm + 500 }));
    s.run(10);
    expect(s.state.impacts[1]).toMatchObject({ kind: 'impact', bodyId: moon.id });
    expect(moon.craters).toHaveLength(1);
  });
});

describe('impact applied exactly once and persistent', () => {
  it('applyImpact refuses a second application of the same meteor', () => {
    const s = Session.fromConfig(testConfig({ seed: 'dup' }));
    const b = home(s.state);
    s.submit(strike(s.state, b, 0.25, { distanceKm: b.radiusKm + 1e6 })); // far away: still in flight
    s.tick();
    const m = s.state.meteors[0]!;
    const input = { meteorId: m.id, bodyId: b.id, kind: 'impact' as const, angle: 0.25, speedKmS: 20, tickFraction: 0 };
    applyImpact(s.state, input);
    const snapshot = hashState(s.state);
    expect(() => applyImpact(s.state, input)).toThrow(/already applied/);
    expect(hashState(s.state)).toBe(snapshot);
    expect(s.state.meteors).toHaveLength(0);
  });

  it('save just before contact -> load -> exactly one impact, identical to the uninterrupted run; crater survives save/load', () => {
    const cfg = testConfig({ seed: 'persist' });
    const a = Session.fromConfig(cfg);
    const b = Session.fromConfig(cfg);
    const target = populatedSector(a.state);
    const angle = sectorCenter(target.index, 64);
    a.submit(strike(a.state, home(a.state), angle, { distanceKm: 6371 + 20 * 60 * 5 }));
    b.submit(strike(b.state, home(b.state), angle, { distanceKm: 6371 + 20 * 60 * 5 }));
    a.run(4); // contact happens during tick 5
    b.run(4);
    expect(a.state.impacts).toHaveLength(0);
    const loaded = loadSave(createSave(b.state, b.log));
    const c = new Session(loaded.state, loaded.log);
    a.run(200);
    c.run(200);
    expect(a.state.impacts).toHaveLength(1);
    expect(c.state.impacts).toHaveLength(1);
    expect(c.hash()).toBe(a.hash());
    // Persisted crater and terrain after another save/load and many more ticks.
    const crater = home(c.state).craters[0]!;
    const elev = home(c.state).sectors[target.index]!.elevationM;
    const again = loadSave(createSave(c.state, c.log));
    const d = new Session(again.state, again.log);
    d.run(5000);
    expect(home(d.state).craters).toEqual([crater]);
    expect(home(d.state).sectors[target.index]!.elevationM).toBe(elev);
    expect(d.state.impacts).toHaveLength(1);
    // Replay from config + log reproduces the same single impact.
    expect(hashState(replay(cfg, d.log, d.state.tick))).toBe(d.hash());
  });

  it('random meteor spawner: many impacts, every ledger record unique and mass-balanced, replay-identical', () => {
    const cfg = testConfig({ seed: 'storm', meteorsPerDay: 400, maxMoonsPerPlanet: 2 });
    const s = Session.fromConfig(cfg);
    s.run(6000);
    const ids = s.state.impacts.map((r) => r.id);
    expect(ids.length).toBeGreaterThan(10);
    expect(new Set(ids).size).toBe(ids.length);
    for (let i = 1; i < ids.length; i++) expect(ids[i]!).toBeGreaterThan(ids[i - 1]!);
    for (const r of s.state.impacts) {
      expect(Object.values(r.deposited).reduce((a, x) => a + x, 0) + r.vaporizedT).toBe(r.massT);
      expect(s.state.meteors.some((m) => m.id === r.id)).toBe(false);
    }
    const kinds = new Set(s.state.impacts.map((r) => r.kind));
    expect(kinds.has('impact')).toBe(true);
    expect(hashState(replay(cfg, s.log, s.state.tick))).toBe(s.hash());
  }, 60000);
});

describe('extraction conservation', () => {
  it('extract moves material from surface deposits to the state stock; totals unchanged; overdraw rejected', () => {
    const s = Session.fromConfig(testConfig({ seed: 'extract' }));
    const b = home(s.state);
    const st = s.state.states[0]!;
    const sec = b.sectors.find((x) => x.owner === st.id && !isOcean(b, x))!;
    const before = totalResources(s.state);
    const avail = sec.surface.silicate!;
    s.submit({ issuer: st.id, cmd: { type: 'extract', bodyId: b.id, sector: sec.index, resource: 'silicate', amount: avail - 1 } });
    s.submit({ issuer: st.id, cmd: { type: 'extract', bodyId: b.id, sector: sec.index, resource: 'silicate', amount: 2 } }); // only 1 left
    s.submit({ issuer: st.id, cmd: { type: 'extract', bodyId: b.id, sector: sec.index, resource: 'silicate', amount: 1 } });
    const ev = s.tick();
    expect(ev.filter((e) => e.type === 'commandRejected')).toHaveLength(1);
    expect(sec.surface.silicate ?? 0).toBe(0);
    expect(totalResources(s.state)).toEqual(before);
  });
});
