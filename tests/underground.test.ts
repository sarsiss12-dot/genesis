// F1.0-03 underground slot prototype: validated excavation, separate
// occupancy, impact collapse, determinism, save migration from a real v1
// (FOUNDATION.0) save and the multiplayer knowledge boundary.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXCAVATE_COST, maxUndergroundSlots, SLOT_DEPTH_M } from '../src/sim/constants';
import { isOcean } from '../src/sim/coords';
import { collapseSlots, strikeSpec } from '../src/sim/meteor';
import { continueReplay, hashState, Session } from '../src/sim/session';
import type { Body, GameState, Sector } from '../src/sim/types';
import { createSave, loadSave, SAVE_VERSION } from '../src/persist/save';
import { canonicalHash } from '../src/sim/canonical';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import { projectState, publicPart } from '../src/net/view';
import { createWorld } from '../src/sim/worldgen';
import { validateCommand, type Envelope } from '../src/sim/commands';
import { testConfig } from './helpers';

const homeOf = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;

function setup(seed = 'ug') {
  const s = new Session(createWorld(testConfig({ seed, meteorsPerDay: 0 })));
  const me = s.state.states[0]!.id;
  const other = s.state.states[1]!.id;
  const home = homeOf(s.state);
  const land = home.sectors.find((x) => x.owner === me && !isOcean(home, x))!;
  land.undergroundDepthM = 900; // terrain allows 3 slots
  return { s, me, other, home, land };
}

/** Validate against the current state (as the tick will) and queue only valid commands. */
function send(s: Session, env: Envelope) {
  const shape = s.submit(env);
  if (!shape.ok) return shape;
  const v = validateCommand(s.state, env);
  if (!v.ok) s.tick(); // let the queued command be rejected by the simulation itself
  return v;
}
const dig = (s: Session, issuer: number | 'host', home: Body, sec: Sector) => send(s, { issuer, cmd: { type: 'excavate', bodyId: home.id, sector: sec.index } });

describe('underground slots (F1.0-03)', () => {
  it('excavation is validated, costs resources and is limited by the overburden above the buried layer', () => {
    const { s, me, other, home, land } = setup();
    expect(maxUndergroundSlots(900)).toBe(3);
    expect(maxUndergroundSlots(10_000)).toBe(4);
    expect(maxUndergroundSlots(SLOT_DEPTH_M - 1)).toBe(0);
    const stock0 = { ...s.state.states[0]!.stock };
    for (let k = 0; k < 3; k++) {
      expect(dig(s, me, home, land).ok).toBe(true);
      s.tick();
    }
    expect(land.excavatedSlots).toBe(3);
    expect(s.state.states[0]!.stock.iron).toBe((stock0.iron ?? 0) - 3 * EXCAVATE_COST.iron!);
    expect(s.state.states[0]!.stock.silicate).toBe((stock0.silicate ?? 0) - 3 * EXCAVATE_COST.silicate!);
    // Fourth slot: the terrain allows only three.
    const r = dig(s, me, home, land);
    expect(r.ok).toBe(false);
    s.tick();
    expect(land.excavatedSlots).toBe(3);
    // Not the owner / host / ocean / damaged / broke.
    expect(dig(s, other, home, land)).toMatchObject({ ok: false });
    expect(dig(s, 'host', home, land)).toMatchObject({ ok: false });
    const ocean = home.sectors.find((x) => x.owner === me && isOcean(home, x));
    if (ocean) expect(dig(s, me, home, ocean)).toMatchObject({ ok: false });
    const other2 = home.sectors.find((x) => x.owner === me && !isOcean(home, x) && x !== land)!;
    other2.undergroundDepthM = 2000;
    other2.damage = 600;
    expect((dig(s, me, home, other2) as { reason: string }).reason).toMatch(/too damaged/);
    other2.damage = 0;
    s.state.states[0]!.stock.iron = 0;
    expect((dig(s, me, home, other2) as { reason: string }).reason).toMatch(/insufficient iron/);
    expect(s.submit({ issuer: me, cmd: { type: 'build', bodyId: home.id, sector: land.index, building: 'farm', layer: 'sideways' } as never })).toMatchObject({ ok: false });
    expect(land.excavatedSlots).toBe(3);
  });

  it('underground buildings need a free slot, are separate from surface buildings and cost the same', () => {
    const { s, me, home, land } = setup();
    const surface0 = { ...land.buildings };
    const build = (building: string, layer?: string) => {
      const v = send(s, { issuer: me, cmd: { type: 'build', bodyId: home.id, sector: land.index, building, ...(layer ? { layer } : {}) } as never });
      if (v.ok) s.tick();
      return v;
    };
    expect((build('housing', 'underground') as { reason: string }).reason).toMatch(/no free excavated slot/);
    expect(dig(s, me, home, land).ok).toBe(true);
    s.tick();
    expect((build('farm', 'underground') as { reason: string }).reason).toMatch(/cannot be built underground/);
    const si0 = s.state.states[0]!.stock.silicate!;
    expect(build('housing', 'underground').ok).toBe(true);
    expect(land.undergroundBuildings).toEqual({ housing: 1 });
    expect(land.buildings).toEqual(surface0);
    expect(s.state.states[0]!.stock.silicate).toBe(si0 - 80);
    // Slot now full: a second underground building is rejected; surface building still allowed.
    expect(build('workshop', 'underground').ok).toBe(false);
    expect(build('farm').ok).toBe(true);
  });

  it('a crater deeper than the slots collapses them; losses are counted once', () => {
    const sec: Sector = { index: 0, elevationM: 0, owner: 1, population: 0, buildings: {}, damage: 0, surface: {}, underground: {}, undergroundDepthM: 1200, excavatedSlots: 3, undergroundBuildings: { housing: 2, mine: 1 } };
    const lost: Record<string, number> = {};
    collapseSlots(sec, 2 * SLOT_DEPTH_M + 10, lost);
    expect(sec.excavatedSlots).toBe(1);
    expect(sec.undergroundBuildings).toEqual({ mine: 1 });
    expect(lost).toEqual({ housing: 2 });
    collapseSlots(sec, SLOT_DEPTH_M - 1, lost);
    expect(sec.excavatedSlots).toBe(1);
  });

  it('a real impact collapses slots in the crater and the run replays and save/loads to the same hash', () => {
    const { s, me, home, land } = setup('ug-impact');
    land.undergroundDepthM = 3000;
    const initial = structuredClone(s.state);
    for (let k = 0; k < 4; k++) {
      dig(s, me, home, land);
      s.tick();
    }
    s.submit({ issuer: me, cmd: { type: 'build', bodyId: home.id, sector: land.index, building: 'workshop', layer: 'underground' } });
    s.tick();
    expect(land.excavatedSlots).toBe(4);
    // Save before the impact; the uninterrupted run and the loaded run must agree.
    s.submit({ issuer: 'host', cmd: { type: 'spawnMeteor', ...strikeSpec(s.state, home.id, (land.index + 0.5) / home.sectors.length, { massT: 2e11, speedKmS: 25, type: 'stony' }) } });
    s.tick(); // the meteor is now in flight (saves are taken at tick boundaries)
    const saved = createSave(s.state, s.log);
    for (let i = 0; i < 59; i++) s.tick();
    const rec = s.state.impacts.find((r) => r.kind === 'impact');
    expect(rec).toBeDefined();
    const after = homeOf(s.state).sectors[land.index]!;
    expect(after.excavatedSlots).toBeLessThan(4);
    const loaded = loadSave(saved);
    const s2 = new Session(loaded.state, loaded.log);
    for (let i = 0; i < 59; i++) s2.tick();
    expect(s2.hash()).toBe(s.hash());
    // Replaying the full log from the pre-excavation state reproduces the same hash.
    continueReplay(initial, s.log, s.state.tick);
    expect(hashState(initial)).toBe(s.hash());
  });

  it('replay with excavation commands is deterministic', () => {
    const { s, me, home, land } = setup('ug-replay');
    const start = structuredClone(s.state);
    for (let t = 0; t < 30; t++) {
      if (t % 7 === 0) dig(s, me, home, land);
      if (t % 11 === 0) s.submit({ issuer: me, cmd: { type: 'build', bodyId: home.id, sector: land.index, building: 'housing', layer: 'underground' } });
      s.tick();
    }
    continueReplay(start, s.log, s.state.tick);
    expect(hashState(start)).toBe(s.hash());
  });
});

describe('save migration v1 -> v2 -> v3 with a real FOUNDATION.0 save', () => {
  const text = readFileSync('tests/fixtures/save-v1-f0.json', 'utf8');
  const expected = JSON.parse(readFileSync('tests/fixtures/save-v1-f0.expected.json', 'utf8')) as { savedTick: number; schema1HashAfter300: string; craters: number };

  it('loads, migrates and continues exactly like the schema-1 code', () => {
    expect(JSON.parse(text).version).toBe(1);
    const { state, log, migratedFrom } = loadSave(text);
    expect(migratedFrom).toBe(1);
    expect(state.schema).toBe(3);
    expect(state.bodies.every((b) => b.spin === 1)).toBe(true); // F2.0-01: old worlds keep their direction
    expect(state.tick).toBe(expected.savedTick);
    expect(homeOf(state).craters.length).toBe(expected.craters);
    for (const b of state.bodies) for (const sec of b.sectors) expect([sec.excavatedSlots, sec.undergroundBuildings]).toEqual([0, {}]);
    const s = new Session(state, log);
    for (let i = 0; i < 300; i++) s.tick();
    // Remove the schema-2/3 additions: the rest must equal what FOUNDATION.0 computed.
    const v1 = structuredClone(s.state) as unknown as { schema: number; bodies: ({ sectors: Record<string, unknown>[] } & Record<string, unknown>)[] };
    v1.schema = 1;
    for (const b of v1.bodies) delete b.spin;
    for (const b of v1.bodies) for (const sec of b.sectors) {
      delete sec.excavatedSlots;
      delete sec.undergroundBuildings;
    }
    expect(canonicalHash(v1)).toBe(expected.schema1HashAfter300);
    // Re-saving writes the current version.
    expect(JSON.parse(createSave(s.state, s.log)).version).toBe(SAVE_VERSION);
  });
});

describe('multiplayer knowledge boundary (F1.0-03)', () => {
  it('projections hide other sectors\' buried deposits and excavations; owners still see theirs', () => {
    const state = createWorld(testConfig({ seed: 'mp-ug' }));
    const [a, b] = state.states;
    const home = homeOf(state);
    const mine = home.sectors.find((x) => x.owner === a!.id)!;
    mine.excavatedSlots = 2;
    mine.undergroundBuildings = { housing: 1 };
    const va = projectState(state, a!.id);
    const vb = projectState(state, b!.id);
    const sa = homeOf(va as unknown as GameState).sectors[mine.index]!;
    const sb = homeOf(vb as unknown as GameState).sectors[mine.index]!;
    expect(sa.excavatedSlots).toBe(2);
    expect(sa.undergroundBuildings).toEqual({ housing: 1 });
    expect(sb.excavatedSlots).toBeNull();
    expect(sb.undergroundBuildings).toBeNull();
    expect(sb.underground).toBeNull();
    expect(sb.undergroundDepthM).toBeNull();
    // Unowned sectors are unknown to everyone.
    const free = home.sectors.findIndex((x) => x.owner === null);
    if (free >= 0) expect(homeOf(va as unknown as GameState).sectors[free]!.underground).toBeNull();
    // Shared part agrees between viewers.
    expect(JSON.stringify(publicPart(va))).toBe(JSON.stringify(publicPart(vb)));
  });

  it('host rejects excavation of a sector the client does not own and accepts its own', () => {
    const net = new LoopbackNetwork(0, 0, 'ug-net');
    const session = new Session(createWorld(testConfig({ seed: 'mp-ug2', meteorsPerDay: 0 })));
    const [s1, s2] = session.state.states;
    const host = new Host(session, net, { adminStateId: s1!.id, snapshotEvery: 5 });
    const ca = new Client('A', net);
    const cb = new Client('B', net);
    ca.join(s1!.id);
    cb.join(s2!.id);
    net.advance(1000);
    const home = homeOf(session.state);
    const aLand = home.sectors.find((x) => x.owner === s1!.id && !isOcean(home, x))!;
    aLand.undergroundDepthM = 1000;
    cb.command({ type: 'excavate', bodyId: home.id, sector: aLand.index });
    ca.command({ type: 'excavate', bodyId: home.id, sector: aLand.index });
    for (let i = 0; i < 10; i++) {
      net.advance(100);
      host.tick();
    }
    net.advance(1000);
    host.broadcastSnapshots();
    net.advance(1000);
    expect(cb.rejects.some((r) => /not owned/.test(r.reason))).toBe(true);
    expect(homeOf(session.state).sectors[aLand.index]!.excavatedSlots).toBe(1);
    const viewA = ca.view!.bodies.find((x) => x.id === home.id)!.sectors[aLand.index]!;
    const viewB = cb.view!.bodies.find((x) => x.id === home.id)!.sectors[aLand.index]!;
    expect(viewA.excavatedSlots).toBe(1);
    expect(viewB.excavatedSlots).toBeNull();
  });
});
