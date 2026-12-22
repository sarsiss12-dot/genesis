/** F5.1 + F6.0 simulation tests (knowledge DTO, live sight, footprints, veins, vehicles). */
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { projectState } from '../src/net/view';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import { canonicalize } from '../src/sim/canonical';
import { skyLevel, sightOf } from '../src/sim/sky';
import { sightFn, updateSeen } from '../src/sim/sight';
import { mapsFn, roundSig } from '../src/sim/knowledge';
import { validateCommand } from '../src/sim/commands';
import { validateState } from '../src/persist/validate';
import { createSave, loadSave } from '../src/persist/save';
import { readFileSync } from 'node:fs';
import { assay, buildPreview, BUILD_WORK, CREW_KMH, crewPass, DEPOT_CORE_CREWS, depotCrews, depotSectors, depotService, gridTopology, hasLayerPort, staffOrders } from '../src/sim/economy';
import { colonyFlows } from '../src/sim/life';
import { attachSediment, buildVeins, debitVein, veinCap, veinOf, veinReserve, VEIN_DEBIT_PER_SECTOR } from '../src/sim/veins';
import { hashState } from '../src/sim/session';
import { addSite, complexAt, COMPLEX_KINDS, COMPLEX_WORK_PERMILLE, freeSlot, MAX_BUILD_SLOPE, removeSite, sitesInSync, slotBlock, slotCount, slotSlope, syncAllSites } from '../src/sim/sites';
import { aiCommands } from '../src/sim/ai';
import { edgeMarker } from '../src/app/render';
import { sectorCenter } from '../src/sim/coords';
import type { Body, BuildingType, GameState, Unit } from '../src/sim/types';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { testConfig } from './helpers';

const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const game = (d: SpeciesDesign, pop: number, seed: string) => Session.fromConfig(testConfig({ seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
const run = (s: Session, ticks: number) => {
  for (let i = 0; i < ticks; i++) s.tick();
};
const me = (s: GameState) => s.states[0]!;
const homeOf = (s: GameState) => s.bodies.find((b) => b.id === me(s).life!.colonies[0]!.bodyId)!;

/** Index of the sector farthest (circular) from every sector the viewer owns. */
function farSector(b: Body, owner: number): number {
  const n = b.sectors.length;
  const own = b.sectors.filter((x) => x.owner === owner).map((x) => x.index);
  let best = 0;
  let bestD = -1;
  for (let i = 0; i < n; i++) {
    const d = Math.min(...own.map((o) => Math.min((i - o + n) % n, (o - i + n) % n)));
    if (d > bestD) [best, bestD] = [i, d];
  }
  return best;
}

describe('F5.1-01 knowledge allowlist (DEC-0037)', () => {
  it('hidden bodies are absent from the JSON; silhouettes rough; detected bodies have no exact orbit; tracked ones do', () => {
    const s = game(sp(), 50000, 'f51-sky');
    const st = me(s.state);
    const hidden = s.state.bodies.filter((b) => skyLevel(st, b) === 0);
    expect(hidden.length).toBeGreaterThan(1);
    const v = projectState(s.state, st.id);
    const json = JSON.stringify(v);
    for (const b of hidden) {
      expect(v.bodies.some((x) => x.id === b.id) || v.sky.some((x) => x.id === b.id)).toBe(false);
      expect(json).not.toContain(`"${b.name}"`);
    }
    // No body count leaks: what is sent is exactly the known plus the detected bodies.
    expect(v.bodies.length + v.sky.length).toBe(s.state.bodies.length - hidden.length);

    // Detected (level 2): name and rough properties only.
    const target = hidden.find((b) => b.kind !== 'asteroid' && b.orbit)!;
    st.sky![String(target.id)] = { level: 2, progress: 0 };
    const v2 = projectState(s.state, st.id).sky.find((x) => x.id === target.id)!;
    expect(v2.name).toBe(target.name);
    expect(v2.orbit).toBeNull();
    expect(v2.rotationPeriodS).toBeNull();
    expect(v2.sectorCount).toBeNull();
    expect(roundSig(v2.x, 2)).toBe(v2.x);
    expect(roundSig(v2.radiusKm, 2)).toBe(v2.radiusKm);
    expect(JSON.stringify(v2)).not.toContain(String(target.orbit!.radiusKm));
    // Tracked (level 3): the measured orbit and only the mapped sectors' geography.
    st.sky![String(target.id)] = { level: 3, progress: 0 };
    st.mapped = { ...(st.mapped ?? {}), [String(target.id)]: [0, 1] };
    const v3 = projectState(s.state, st.id).sky.find((x) => x.id === target.id)!;
    expect(v3.orbit).toEqual(target.orbit);
    expect(v3.mapped.map((m) => m.index)).toEqual([0, 1]);
    expect(JSON.stringify(v3)).not.toMatch(/surface|owner|population|climate|flora/);
    // Errors about unexplored bodies answer exactly like a missing body.
    const missing = validateCommand(s.state, { issuer: st.id, cmd: { type: 'setTarget', bodyId: 987654, material: 'iron', amount: 1 } });
    const unexplored = validateCommand(s.state, { issuer: st.id, cmd: { type: 'setTarget', bodyId: target.id, material: 'iron', amount: 1 } });
    expect(missing.ok || unexplored.ok).toBe(false);
    if (!missing.ok && !unexplored.ok) expect(unexplored.reason.replace(String(target.id), 'X')).toBe(missing.reason.replace('987654', 'X'));
  });

  it('analytic occlusion: a body disc on the line of sight hides the target', () => {
    const mk = (id: number, radiusKm: number) => ({ id, radiusKm }) as Body;
    const pos = new Map([
      [1, { x: 0, y: 0 }],
      [2, { x: 1000, y: 0 }],
      [3, { x: 500, y: 10 }],
    ]);
    expect(sightOf(pos, mk(1, 5), mk(2, 5), undefined, [mk(1, 5), mk(2, 5), mk(3, 20)]).visible).toBe(false);
    expect(sightOf(pos, mk(1, 5), mk(2, 5), undefined, [mk(1, 5), mk(2, 5), mk(3, 5)]).visible).toBe(true);
  });

  it('unknown land elevation is not sent under all three map profiles; mapped land keeps its relief, seabeds never', () => {
    for (const mk of ['region', 'partial', 'surface'] as const) {
      const s = Session.fromConfig(testConfig({ seed: 'f51-map', species: sp(), demoAssets: false, homeworld: 'fitted', startPopulation: 3000, mapKnowledge: mk }));
      const st = me(s.state);
      const body = homeOf(s.state);
      const maps = mapsFn(s.state, st.id);
      const vb = projectState(s.state, st.id).bodies.find((b) => b.id === body.id)!;
      let unknownLand = 0;
      for (const sec of body.sectors) {
        const vs = vb.sectors[sec.index]!;
        if (vs.known) continue;
        if (!maps(body.id, sec.index)) {
          expect(vs.elevationM, `${mk} sector ${sec.index}`).toBeNull();
          if (sec.elevationM >= body.seaLevelM) unknownLand++;
        } else if (sec.elevationM >= body.seaLevelM) expect(vs.elevationM).toBe(sec.elevationM);
        else expect(vs.elevationM).toBeNull();
      }
      if (mk !== 'surface') expect(unknownLand, mk).toBeGreaterThan(0);
    }
  });

  it('persistent map, live sight and last-seen records stay apart (one rule for host, render and pick)', () => {
    const s = game(sp(), 50000, 'f51-live');
    const st = me(s.state);
    const other = s.state.states[1]!;
    const body = homeOf(s.state);
    const n = body.sectors.length;
    // The viewer has explored the whole world: the map is persistent, but it is not live sight.
    st.known![String(body.id)] = body.sectors.map((x) => x.index);
    const far = farSector(body, st.id);
    const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout')!;
    const home = body.sectors.find((x) => x.owner === st.id)!.index;
    scout.angle = sectorCenter(home, n);
    const foe: Unit = { ...structuredClone(scout), id: s.state.nextId++, owner: other.id, angle: sectorCenter(far, n), explore: false, targetAngle: null, status: 'idle' };
    s.state.units.push(foe);
    const sec = body.sectors[far]!;
    sec.owner = other.id;
    sec.buildings = { farm: 2 };
    sec.population = 40;

    const out = projectState(s.state, st.id);
    expect(out.units.some((u) => u.id === foe.id)).toBe(false);
    expect(sightFn(s.state, st.id).unit(foe)).toBe(false);
    const vSec = out.bodies.find((b) => b.id === body.id)!.sectors[far]!;
    expect(vSec.known).toBe(true);
    expect(vSec.elevationM).toBe(sec.elevationM);
    expect([vSec.owner, vSec.buildings, vSec.population]).toEqual([null, null, null]);

    // Live: the scout walks next to it.
    scout.angle = sectorCenter((far + 1) % n, n);
    const live = projectState(s.state, st.id);
    expect(live.units.some((u) => u.id === foe.id)).toBe(true);
    expect(live.bodies.find((b) => b.id === body.id)!.sectors[far]!.owner).toBe(other.id);
    s.state.tick = 600;
    updateSeen(s.state);
    expect(st.seen?.[String(foe.id)]).toEqual({ owner: other.id, kind: foe.kind, bodyId: body.id, angle: foe.angle, tick: 600 });

    // Out of sight again: the record keeps the last sighting; the foe moves unseen.
    scout.angle = sectorCenter(home, n);
    foe.angle = sectorCenter((far + 3) % n, n);
    s.state.tick = 660;
    updateSeen(s.state);
    expect(st.seen?.[String(foe.id)]?.tick).toBe(600);
    expect(projectState(s.state, st.id).units.some((u) => u.id === foe.id)).toBe(false);
    // Records are saved and validated.
    s.state.lifeNext = Math.max(s.state.lifeNext, 660);
    expect(validateState(s.state).filter((x) => /seen/.test(x))).toEqual([]);
    const bad = structuredClone(s.state);
    bad.states[0]!.seen![String(foe.id)]!.tick = bad.tick + 1;
    expect(validateState(bad).join()).toMatch(/bad seen record/);
    // The other state never receives the viewer's records.
    expect('seen' in projectState(s.state, other.id).states.find((x) => x.id === st.id)!).toBe(false);
  });

  it('two viewers and a reconnect get the same per-viewer allowlist the host computes', () => {
    const net = new LoopbackNetwork(20, 0, 'f51-net');
    const session = Session.fromConfig(testConfig({ seed: 'f51-net', species: sp(), demoAssets: false, homeworld: 'fitted', startPopulation: 3000 }));
    const [s1, s2] = session.state.states;
    const host = new Host(session, net, { adminStateId: s1!.id, snapshotEvery: 5 });
    const a = new Client('A', net);
    const b = new Client('B', net);
    a.join(s1!.id);
    b.join(s2!.id);
    net.advance(2000);
    for (let i = 0; i < 120; i++) {
      net.advance(100);
      host.tick();
    }
    net.detach('B');
    host.disconnect('B');
    const b2 = new Client('B2', net);
    b2.join(s2!.id);
    net.advance(10_000);
    host.broadcastSnapshots();
    net.advance(10_000);
    for (const [c, st] of [
      [a, s1!],
      [b2, s2!],
    ] as const) {
      expect(canonicalize(c.view)).toBe(canonicalize(projectState(session.state, st.id)));
      for (const body of session.state.bodies) if (skyLevel(st, body) === 0) expect(JSON.stringify(c.view)).not.toContain(`"${body.name}"`);
    }
  });

  it('the AI only names bodies it has explored', () => {
    const s = game(sp(), 3000, 'f51-ai');
    for (let h = 0; h < 72; h++) {
      for (const env of aiCommands(structuredClone(s.state))) {
        const id = (env.cmd as { bodyId?: number }).bodyId;
        if (typeof id !== 'number' || env.issuer === 'host') continue;
        const st = s.state.states.find((x) => x.id === env.issuer)!;
        expect(skyLevel(st, s.state.bodies.find((b) => b.id === id)!)).toBe(4);
      }
      run(s, 60);
    }
  });

  it('home edge arrow: none while the world is on screen, on the edge towards it otherwise', () => {
    expect(edgeMarker({ x: 400, y: 200 }, 50, 800, 400, 20)).toBeNull();
    expect(edgeMarker({ x: 900, y: 200 }, 150, 800, 400, 20)).toBeNull();
    const m = edgeMarker({ x: 2000, y: 200 }, 50, 800, 400, 20)!;
    expect(m.x).toBeCloseTo(780, 6);
    expect(m.y).toBeCloseTo(200, 6);
    expect(m.angle).toBeCloseTo(0, 6);
  });
});

describe('F5.1-02 building sites and complexes (DEC-0038)', () => {
  const allInSync = (st: GameState) => st.bodies.every((b) => b.sectors.every((x) => sitesInSync(x) && new Set((x.sites ?? []).map((q) => q.slot)).size === (x.sites ?? []).length));

  it('every counted surface building has exactly one placed site, from the start and while the colony builds (no double counting)', () => {
    const s = game(sp(), 50000, 'f51-sites');
    expect(allInSync(s.state)).toBe(true);
    const home = homeOf(s.state);
    const total = home.sectors.reduce((a, x) => a + Object.entries(x.buildings).reduce((q, [t, c]) => q + (t === 'pylon' ? 0 : c), 0), 0);
    expect(home.sectors.reduce((a, x) => a + (x.sites?.length ?? 0), 0)).toBe(total);
    run(s, 3 * 1440);
    expect(allInSync(s.state)).toBe(true);
    expect(validateState(s.state)).toEqual([]);
  });

  it('a build order goes to the chosen slot; taken, out-of-range and too-steep slots are refused with a reason', () => {
    const s = game(sp(), 50000, 'f51-slot');
    const st = me(s.state);
    const home = homeOf(s.state);
    const col = st.life!.colonies[0]!;
    col.stock = { ...col.stock, silicate: 1e6, iron: 1e6, steel: 1e5, wire: 1e5, components: 1e5 };
    const sec = home.sectors.find((x) => x.owner === st.id && (x.sites?.length ?? 0) > 0 && buildPreview(s.state, st.id, home.id, x.index, 'storage').ok)!;
    expect(sec).toBeDefined();
    const taken = sec.sites![0]!.slot;
    expect(buildPreview(s.state, st.id, home.id, sec.index, 'storage', 'surface', taken).reason).toMatch(/dolu/);
    expect(buildPreview(s.state, st.id, home.id, sec.index, 'storage', 'surface', 99999).reason).toMatch(/yok/);
    const free = freeSlot(home, sec)!;
    const p = buildPreview(s.state, st.id, home.id, sec.index, 'storage', 'surface', free);
    expect(p.ok).toBe(true);
    expect(p.slot).toBe(free);
    s.submit({ issuer: st.id, cmd: { type: 'build', bodyId: home.id, sector: sec.index, building: 'storage', slot: free } });
    run(s, 1);
    const order = col.orders.find((o) => o.kind === 'build' && o.sector === sec.index && o.slot === free)!;
    expect(order).toBeDefined();
    // A queued order reserves its slot.
    expect(buildPreview(s.state, st.id, home.id, sec.index, 'storage', 'surface', free).reason).toMatch(/dolu/);
    for (let h = 0; h < 24 * 20 && col.orders.includes(order); h++) run(s, 60);
    expect(col.orders.includes(order)).toBe(false);
    expect(sec.sites!.find((x) => x.slot === free)?.type).toBe('storage');
    expect(sitesInSync(sec)).toBe(true);
    // A cliff towards the next sector is too steep to build on.
    const n = home.sectors.length;
    home.sectors[(sec.index + 1) % n]!.elevationM = sec.elevationM + 200_000;
    const slots = slotCount(home, sec);
    const empty = [...Array(slots).keys()].reverse().find((k) => !(sec.sites ?? []).some((x) => x.slot === k))!;
    expect(Math.abs(slotSlope(home, sec, empty))).toBeGreaterThan(MAX_BUILD_SLOPE);
    expect(slotBlock(home, sec, empty)).toMatch(/eğimli/);
    expect(freeSlot(home, sec, [], empty)).not.toBe(empty);
  });

  it('complexes: five kinds form from compatible neighbours, grow by expansion with less work, dissolve when emptied', () => {
    const s = game(sp(), 50000, 'f51-cx');
    const home = homeOf(s.state);
    const sec = structuredClone(home.sectors.find((x) => x.owner === me(s.state).id)!);
    delete sec.sites;
    delete sec.complexes;
    sec.buildings = {};
    const ids = { nextId: 1_000_000 };
    const pairs: [BuildingType, BuildingType, string][] = [
      ['biolab', 'techlab', 'science'],
      ['solar', 'battery', 'energy'],
      ['mine', 'refinery', 'industry'],
      ['farm', 'ranch', 'agri'],
      ['housing', 'admin', 'civic'],
    ];
    let slot = 0;
    for (const [a, b, kind] of pairs) {
      addSite(ids, home, sec, a, slot);
      expect(complexAt(sec, slot + 1, b).kind).toBe(kind);
      addSite(ids, home, sec, b, slot + 1);
      const cid = sec.sites!.find((x) => x.slot === slot + 1)!.complex!;
      expect(sec.complexes![String(cid)]).toBe(kind);
      slot += 3; // a gap keeps complexes apart
    }
    expect(new Set(Object.values(sec.complexes!)).size).toBe(5);
    // Expansion: a third energy building next to the park joins it.
    expect(complexAt(sec, 5, 'geothermal').join).not.toBeNull();
    // Removing members dissolves a two-member complex.
    removeSite(sec, 'techlab');
    expect(Object.values(sec.complexes!)).not.toContain('science');
    expect(sec.sites!.find((x) => x.type === 'biolab')!.complex).toBeUndefined();
    // The economy sees the expansion as cheaper work.
    const s2 = game(sp(), 50000, 'f51-cx2');
    const st2 = me(s2.state);
    const h2 = homeOf(s2.state);
    const col2 = st2.life!.colonies[0]!;
    col2.stock = { ...col2.stock, silicate: 1e6, iron: 1e6, steel: 1e5, wire: 1e5, components: 1e5 };
    let found = false;
    for (const x of h2.sectors.filter((q) => q.owner === st2.id)) {
      for (const site of x.sites ?? []) {
        if (site.complex === undefined) continue;
        for (const k of [site.slot - 1, site.slot + 1]) {
          const t = COMPLEX_KINDS[x.complexes![String(site.complex)]!].members[0]!;
          const p = buildPreview(s2.state, st2.id, h2.id, x.index, t, 'surface', k);
          if (p.ok && p.complex?.includes('genişletme')) {
            expect(p.work).toBe(Math.floor((BUILD_WORK[t] * COMPLEX_WORK_PERMILLE) / 1000));
            found = true;
          }
        }
      }
    }
    expect(found).toBe(true);
  });

  it('a v8 save migrates to sites that mirror its counts exactly', () => {
    const { state } = loadSave(readFileSync('tests/fixtures/save-v8-f41-species.json', 'utf8'));
    const before = state.bodies.map((b) => b.sectors.map((x) => ({ ...x.buildings })));
    syncAllSites(state);
    expect(state.bodies.map((b) => b.sectors.map((x) => ({ ...x.buildings })))).toEqual(before);
    expect(allInSync(state)).toBe(true);
    expect(validateState(state)).toEqual([]);
  });
});

describe('F5.1-03 depot network and crews (DEC-0039)', () => {
  it('crews come from the construction workforce: never double-booked, depots field at most their crews', () => {
    const s = game(sp(), 50000, 'f51-crew');
    const st = me(s.state);
    const col = st.life!.colonies[0]!;
    const home = homeOf(s.state);
    col.stock = { ...col.stock, silicate: 1e6, iron: 1e6, steel: 1e5, wire: 1e5, components: 1e5 };
    // Queue many orders across the colony.
    const own = home.sectors.filter((x) => x.owner === st.id && buildPreview(s.state, st.id, home.id, x.index, 'housing').ok);
    for (const x of own.slice(0, 12)) s.submit({ issuer: st.id, cmd: { type: 'build', bodyId: home.id, sector: x.index, building: 'housing' } });
    let staffedHours = 0;
    for (let h = 0; h < 48; h++) {
      run(s, 60);
      const f = colonyFlows(s.state, st, col);
      const crews = col.orders.filter((o) => o.crew !== undefined);
      expect(crews.reduce((a, o) => a + o.crew!, 0)).toBeLessThanOrEqual(f.buildCrew);
      const per = new Map<number, number>();
      for (const o of crews) if (o.depot !== undefined) per.set(o.depot, (per.get(o.depot) ?? 0) + 1);
      for (const [d, k] of per) expect(k).toBeLessThanOrEqual(depotCrews(home, st.id, d));
      if (crews.length) staffedHours++;
    }
    expect(staffedHours).toBeGreaterThan(0);
  });

  it('a depot with no storage fields three crews; more orders wait with a reason', () => {
    const s = game(sp(), 50000, 'f51-depot');
    const st = me(s.state);
    const col = st.life!.colonies[0]!;
    const home = homeOf(s.state);
    for (const x of home.sectors) {
      delete x.buildings.storage;
      delete x.undergroundBuildings.storage;
    }
    const core = depotSectors(home, st.id);
    expect(core).toHaveLength(1);
    expect(depotCrews(home, st.id, core[0]!)).toBe(DEPOT_CORE_CREWS);
    col.orders = [];
    for (let k = 0; k < 6; k++) col.orders.push({ id: s.state.nextId++, kind: 'build', sector: core[0]!, layer: 'surface', building: 'housing', work: 5000, done: 0, cost: {}, held: {}, paused: false, zone: null, depot: core[0]! });
    const active = staffOrders(s.state, home, st.id, col, { buildCrew: 600, orderCap: 10 });
    expect(active).toHaveLength(3);
    expect(col.orders.filter((o) => o.wait === 'depot')).toHaveLength(3);
    expect(active.every((o) => o.crew === 200)).toBe(true);
    // A storage building adds two crews.
    home.sectors[core[0]!]!.buildings.storage = 1;
    expect(staffOrders(s.state, home, st.id, col, { buildCrew: 600, orderCap: 10 })).toHaveLength(5);
  });

  it('crews walk the real surface distance, only through passable ground; a crossing technology opens the way', () => {
    const s = game(sp(), 50000, 'f51-walk');
    const st = me(s.state);
    const home = homeOf(s.state);
    const n = home.sectors.length;
    const c = depotSectors(home, st.id)[0]!;
    const t = (c + 2) % n;
    const site = home.sectors[t]!;
    site.owner = st.id;
    const pass = crewPass(s.state, st.id, home);
    const dep = depotService(home, st.id, t, () => true)!;
    const arcKm = (2 * Math.PI * home.radiusKm) / n;
    expect(dep.km).toBe(Math.round(dep.dist * arcKm));
    expect(dep.travelTicks).toBe(Math.max(1, Math.ceil(dep.km / CREW_KMH)) * 60);
    // Flood one sector on each way round: no passable walk for a land species.
    for (const k of [(c + 1) % n, (c + n - 3) % n]) {
      home.sectors[k]!.elevationM = home.seaLevelM - 500;
      // Own waters are crossable (ferry/causeway); unowned ones are not.
      home.sectors[k]!.owner = st.id;
      expect(crewPass(s.state, st.id, home)(k)).toBe(true);
      home.sectors[k]!.owner = null;
    }
    for (const k of [(c + 1) % n, (c + n - 3) % n]) expect(crewPass(s.state, st.id, home)(k)).toBe(false);
    expect(depotService(home, st.id, t, crewPass(s.state, st.id, home))).toBeNull();
    expect(pass(t)).toBe(true);
    st.research!.done = [...st.research!.done, 'A_AQUA_LIFE'].sort();
    expect(depotService(home, st.id, t, crewPass(s.state, st.id, home))?.dist).toBe(2);
  });

  it('KI-0040: a seabed sector of an aquatic species carries power down its shaft only with a port there', () => {
    const s = game(sp({ habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } } as Partial<SpeciesDesign>), 3000, 'f51-aq');
    const st = me(s.state);
    const col = st.life!.colonies[0]!;
    const body = homeOf(s.state);
    const node = body.sectors.find((x) => x.owner === st.id && (x.buildings.solar ?? 0) + (x.buildings.geothermal ?? 0) > 0)!;
    const sec = body.sectors[(node.index + 1) % body.sectors.length]!;
    sec.owner = st.id;
    sec.elevationM = Math.min(sec.elevationM, body.seaLevelM - 800);
    expect(sec.elevationM < body.seaLevelM).toBe(true);
    delete sec.buildings.pylon;
    delete sec.undergroundBuildings.pylon;
    sec.excavatedSlots = Math.max(1, sec.excavatedSlots);
    sec.undergroundBuildings.mine = 1;
    expect(gridTopology(body, st.id, col).undergroundComp.has(sec.index)).toBe(false);
    sec.undergroundBuildings.pylon = 1;
    expect(hasLayerPort(sec)).toBe(true);
    expect(gridTopology(body, st.id, col).undergroundComp.has(sec.index)).toBe(true);
  });
});

describe('F5.1-04 veins (DEC-0040)', () => {
  const totals = (st: GameState) => {
    const t: Record<string, number> = {};
    for (const b of st.bodies) for (const x of b.sectors) for (const m of [x.surface, x.underground]) for (const [r, v] of Object.entries(m)) t[r] = (t[r] ?? 0) + (v as number);
    return t;
  };

  it('veins link adjacent sectors of one resource (split at 4, whole across the seam) and debit their shared reserve nearest-first', () => {
    const s = game(sp(), 3000, 'f51-vein');
    const body = homeOf(s.state);
    const n = body.sectors.length;
    for (const x of body.sectors) x.surface = {};
    for (const i of [n - 2, n - 1, 0, 1, 2, 3, 10]) body.sectors[i]!.surface = { iron: 100 };
    buildVeins(s.state, body);
    const iron = body.veins!.filter((v) => v.resource === 'iron' && v.layer === 'surface');
    expect(iron.map((v) => v.sectors.length).sort()).toEqual([1, 2, 4]);
    const a = veinOf(body, 'surface', 'iron', 0)!;
    expect(a.sectors).toEqual([0, 1, n - 2, n - 1]);
    expect(veinReserve(body, a)).toBe(400);
    // Debit 150 at sector 0: its own 100 first, then the nearest member (1 before n-1 by index tie-break).
    expect(debitVein(body, a, 0, 150)).toBe(150);
    expect(body.sectors[0]!.surface.iron).toBeUndefined();
    expect(body.sectors[1]!.surface.iron).toBe(50);
    expect(veinReserve(body, a)).toBe(250);
    // Depletion: never more than the reserve.
    expect(debitVein(body, a, 0, 1000)).toBe(250);
    expect(veinReserve(body, a)).toBe(0);
    expect(veinCap(a)).toBe(4 * VEIN_DEBIT_PER_SECTOR);
    // Sediment next to a vein joins it; elsewhere it starts its own.
    body.sectors[11]!.surface = { iron: 5 };
    attachSediment(s.state, body, 11, 'iron');
    expect(veinOf(body, 'surface', 'iron', 11)).toBe(veinOf(body, 'surface', 'iron', 10));
    body.sectors[20]!.surface = { nickel: 5 };
    attachSediment(s.state, body, 20, 'nickel');
    expect(veinOf(body, 'surface', 'nickel', 20)!.sectors).toEqual([20]);
    expect(validateState(s.state).filter((x) => /vein/.test(x))).toEqual([]);
    // The view sends a vein only with the members the viewer has analysed.
    const st = me(s.state);
    body.sectors[1]!.surface = { iron: 50 };
    st.assayed![String(body.id)] = [];
    expect(projectState(s.state, st.id).bodies.find((x) => x.id === body.id)!.veins ?? []).toEqual([]);
    st.known![String(body.id)] = [...new Set([...(st.known![String(body.id)] ?? []), 1])].sort((x, y) => x - y);
    assay(st, body.id, 1);
    const vv = projectState(s.state, st.id).bodies.find((x) => x.id === body.id)!.veins!;
    expect(vv.find((x) => x.id === a.id)!.sectors).toEqual([1]);
  });

  it('two mines on one vein share its reserve and its hourly cap; mass is conserved', () => {
    const s = game(sp(), 50000, 'f51-mine');
    const st = me(s.state);
    const col = st.life!.colonies[0]!;
    const body = homeOf(s.state);
    const n = body.sectors.length;
    // Two powered own sectors next to each other become one iron vein; only B holds iron.
    const nodes = body.sectors.filter((x) => x.owner === st.id && (x.buildings.solar ?? 0) > 0);
    const A = nodes[0]!;
    const B = body.sectors[(A.index + 1) % n]!;
    for (const x of body.sectors) {
      delete x.surface.iron;
      delete x.underground.iron;
    }
    A.surface.iron = 1;
    B.surface.iron = 5000;
    B.owner = st.id;
    for (const x of [A, B]) {
      x.buildings.mine = 3;
      x.buildings.pylon = (x.buildings.pylon ?? 0) + 1;
      assay(st, body.id, x.index);
    }
    syncAllSites(s.state);
    buildVeins(s.state, body);
    const v = veinOf(body, 'surface', 'iron', A.index)!;
    expect(v.sectors).toContain(B.index);
    col.targets = { ...col.targets, iron: 1_000_000 };
    st.research!.done = [...new Set([...st.research!.done])].sort();
    const before = totals(s.state).iron ?? 0;
    const stock0 = col.stock.iron ?? 0;
    run(s, 6 * 60);
    const minedFromVein = before - (totals(s.state).iron ?? 0);
    expect(minedFromVein).toBeGreaterThan(0);
    // A's own tonne is gone, B paid the rest: the shared reserve.
    expect(A.surface.iron ?? 0).toBe(0);
    // Six hours at most at the vein's cap.
    expect(minedFromVein).toBeLessThanOrEqual(6 * veinCap(v));
    // Every tonne taken from the ground reached the stock or was used by industry.
    expect((col.stock.iron ?? 0) - stock0).toBeLessThanOrEqual(minedFromVein);
  });

  it('a real v9 save (built at 58f1b86) migrates to v10: sites and veins added, not one tonne moved, play continues deterministically', () => {
    const text = readFileSync('tests/fixtures/save-v9-f50-species.json', 'utf8');
    const raw = JSON.parse(text) as { state: GameState };
    const a = loadSave(text);
    expect(a.migratedFrom).toBe(9);
    expect(a.state.schema).toBe(11);
    expect(totals(a.state)).toEqual(totals(raw.state));
    expect(a.state.bodies.some((b) => (b.veins?.length ?? 0) > 0)).toBe(true);
    expect(allSites(a.state)).toBe(true);
    const b = loadSave(text);
    const sa = new Session(a.state, a.log);
    const sb = new Session(b.state, b.log);
    run(sa, 1440);
    run(sb, 1440);
    expect(hashState(sa.state)).toBe(hashState(sb.state));
    expect(validateState(sa.state)).toEqual([]);
  });
});
const allSites = (st: GameState) => st.bodies.every((b) => b.sectors.every((x) => sitesInSync(x)));

// ------------------------------------------------------------------ F5.1-05 research pacing
import { ANOMALY_REWARD, LAB_RATE, labOutput, newResearch, OPEN_RATE, OPEN_SOFT_STEP, openPeriod, researchedCount, SAMPLE_REWARD, starterTechs } from '../src/sim/research';

describe('F5.1-05 research pacing (DEC-0041)', () => {
  it('open research thins out with researched technologies (grants excluded) and never stops; labs are not capped', () => {
    const s = game(sp(), 50000, 'f51-pace');
    const st = me(s.state);
    const rs = st.research!;
    expect(rs.granted).toEqual(rs.done);
    expect(researchedCount(rs)).toBe(0);
    expect(openPeriod(rs)).toBe(1);
    const inp = (tick: number, labs = 0) => ({ labs: labs ? [{ building: 'techlab' as BuildingType, count: labs, power: 1000, condition: 1000 }] : [], staffing: 1000, population: 50000, tick });
    const day = (labs = 0) => {
      let t = 0;
      for (let h = 0; h < 24; h++) t += labOutput(st, inp(h * 60, labs)).tech;
      return t;
    };
    expect(day()).toBe(24 * OPEN_RATE);
    // Research OPEN_SOFT_STEP technologies: open research pays every 2nd hour, then every 3rd.
    const extra = ['B_GEOLOGY', 'B_EXTRACTION', 'B_LOGISTICS', 'B_GEO_SURVEY', 'B_REFINING', 'C_OBSERVATION'].filter((x) => !rs.done.includes(x));
    rs.done = [...rs.done, ...extra.slice(0, OPEN_SOFT_STEP)].sort();
    expect(researchedCount(rs)).toBe(OPEN_SOFT_STEP);
    expect(openPeriod(rs)).toBe(2);
    expect(day()).toBe(12 * OPEN_RATE);
    rs.done = [...rs.done, ...extra.slice(OPEN_SOFT_STEP, 2 * OPEN_SOFT_STEP)].sort();
    expect(day()).toBe(8 * OPEN_RATE);
    // A granted technology does not count.
    rs.granted = [...rs.done];
    expect(day()).toBe(24 * OPEN_RATE);
    rs.granted = newResearch(starterTechs(s.state, st, true), 'planet').granted.filter((x) => rs.done.includes(x));
    // Laboratories: LAB_RATE per staffed, powered lab and hour, whatever the open period.
    expect(day(2) - day()).toBe(24 * 2 * LAB_RATE);
    expect(SAMPLE_REWARD).toBeGreaterThan(8);
    expect(ANOMALY_REWARD).toBeGreaterThan(40);
    // Below 100 people there is no open research at all (unchanged rule).
    expect(labOutput(st, { ...inp(0), population: 50 }).tech).toBe(0);
  });

  it('granted technologies are stored, validated and counted apart; a v9 save gets them from the species starter set', () => {
    const s = game(sp(), 3000, 'f51-grant');
    const st = me(s.state);
    expect(validateState(s.state)).toEqual([]);
    st.research!.granted = [...st.research!.granted, 'C_ORBIT'].sort();
    expect(validateState(s.state).some((e) => /granted/.test(e))).toBe(true);
    const text = readFileSync('tests/fixtures/save-v9-f50-species.json', 'utf8');
    const raw = JSON.parse(text) as { state: GameState };
    expect((raw.state.states[0]!.research as { granted?: string[] }).granted).toBeUndefined();
    const a = loadSave(text);
    for (const x of a.state.states) {
      if (!x.research) continue;
      expect(x.research.granted.every((id) => x.research!.done.includes(id))).toBe(true);
      expect(x.research.granted.length).toBeGreaterThan(0);
      expect(x.research.granted.length).toBeLessThanOrEqual(x.research.done.length);
    }
    expect(validateState(a.state)).toEqual([]);
  });

  it('a researched project counts as researched, not granted; save and reload keep both lists', () => {
    const s = game(sp(), 50000, 'f51-res');
    const st = me(s.state);
    const rs = st.research!;
    const before = rs.granted.length;
    const target = ['B_GEOLOGY', 'B_LOGISTICS', 'C_OBSERVATION', 'A_ECOLOGY'].find((x) => !rs.done.includes(x))!;
    s.submit({ issuer: st.id, cmd: { type: 'research', op: 'start', tech: target } });
    for (let d = 0; d < 20 && !rs.done.includes(target); d++) run(s, 1440);
    expect(rs.done).toContain(target);
    expect(rs.granted.length).toBe(before);
    expect(researchedCount(rs)).toBeGreaterThanOrEqual(1);
    const back = loadSave(createSave(s.state, s.log));
    expect(back.state.states[0]!.research!.granted).toEqual(rs.granted);
  });
});
