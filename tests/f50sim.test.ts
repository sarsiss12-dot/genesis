// F5.0 focused tests: start energy buffer (KI-0038), layer link contract (KI-0040),
// gross production ledger (KI-0039), research, knowledge and discovery.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { colonyFlows, DAY_TICKS } from '../src/sim/life';
import { BATTERY_KWH, gridHour, gridTopology, hasLayerPort, START_BATTERIES, STARTER_PLANT_MIN_POP } from '../src/sim/economy';
import type { GameState, Sector } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';
import { onlyCoreDepot, testConfig } from './helpers';
import { setStock } from './stock';

export const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
export const game = (d: SpeciesDesign = sp(), pop = 50000, seed = 'f40') => Session.fromConfig(testConfig({ seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
export const run = (s: Session, ticks: number) => {
  const ev: TickEvent[] = [];
  for (let i = 0; i < ticks; i++) ev.push(...s.tick());
  return ev;
};
const me = (s: GameState) => s.states[0]!;
const myCol = (s: GameState) => me(s).life!.colonies[0]!;
const homeOf = (s: GameState) => s.bodies.find((b) => b.id === myCol(s).bodyId)!;
const owned = (s: GameState) => homeOf(s).sectors.filter((x) => x.owner === me(s).id);

describe('F5.0-01 economy closure', () => {
  it('KI-0038: a sunlit start has charged batteries and serves its industry through the first nights', () => {
    for (const pop of [3000, 50000]) {
      const s = game(sp(), pop);
      const col = myCol(s.state);
      const bat = owned(s.state).reduce((a, x) => a + (x.buildings.battery ?? 0), 0);
      expect(bat).toBe(START_BATTERIES);
      expect(Object.values(col.charge).reduce((a, v) => a + v, 0)).toBe(bat * BATTERY_KWH);
      let short = 0;
      let night = 0;
      for (let h = 0; h < 72; h++) {
        run(s, 60);
        const st = me(s.state);
        const f = colonyFlows(s.state, st, col);
        const g = gridHour(s.state, homeOf(s.state), st, col, s.state.tick, false, f.staffing);
        for (const c of g.components) {
          if (c.genKw < c.demandKw) night++;
          if (c.servedKw < c.demandKw) short++;
        }
      }
      // F6.3-01: a 20k+ start gets plants for its first planned load (DEC-0054), so its nights may
      // need no battery; the small start still runs on the charged batteries at night.
      if (pop < STARTER_PLANT_MIN_POP) expect(night, `pop ${pop}: hours with generation below demand`).toBeGreaterThan(0);
      expect(short, `pop ${pop}: hours with unserved demand`).toBe(0);
    }
  });

  it('KI-0040: underground power needs a port (pylon) in its sector; same sector alone gives nothing', () => {
    const s = game(sp(), 50000);
    const st = me(s.state);
    const col = myCol(s.state);
    const body = homeOf(s.state);
    const node = owned(s.state).find((x) => (x.buildings.solar ?? 0) + (x.buildings.geothermal ?? 0) > 0)!;
    // An underground mine in a sector next to the grid node, no pylon there.
    const sec = body.sectors[(node.index + 1) % body.sectors.length]! as Sector;
    sec.owner = st.id;
    delete sec.buildings.pylon;
    delete sec.undergroundBuildings.pylon;
    sec.undergroundBuildings.mine = 1;
    let topo = gridTopology(body, st.id, col);
    expect(hasLayerPort(sec)).toBe(false);
    expect(topo.unconnected).toContain(sec.index);
    expect(topo.undergroundComp.has(sec.index)).toBe(false);
    // A surface mine there is served directly (within reach of the node).
    sec.buildings.mine = 1;
    topo = gridTopology(body, st.id, col);
    expect(topo.sectorComp.has(sec.index)).toBe(true);
    expect(topo.undergroundComp.has(sec.index)).toBe(false);
    // Port: a pylon in the sector carries the surface grid down the shaft.
    sec.undergroundBuildings.pylon = 1;
    topo = gridTopology(body, st.id, col);
    expect(topo.undergroundComp.get(sec.index)).toBe(topo.sectorComp.get(sec.index));
    expect(topo.unconnected).not.toContain(sec.index);
    // An underground island: its own geothermal serves it without a port, but does not feed the surface.
    delete sec.undergroundBuildings.pylon;
    delete sec.buildings.mine;
    sec.undergroundBuildings.geothermal = 1;
    topo = gridTopology(body, st.id, col);
    const ci = topo.undergroundComp.get(sec.index)!;
    expect(ci).toBeDefined();
    expect(topo.comps[ci]!.ent.every((e) => e.layer === 'underground')).toBe(true);
  });

  it('KI-0039: gross production ledger counts extraction and recipe output, independent of the net stock', () => {
    const s = game(sp(), 3000);
    const col = myCol(s.state);
    run(s, 2 * DAY_TICKS);
    const g = col.gross;
    expect(g, 'a mine works from day 1').toBeDefined();
    expect(g!.mined).toBeGreaterThan(0);
    expect(g!.firstMined).toBeGreaterThan(0);
    expect(g!.firstMined).toBeLessThanOrEqual(2 * DAY_TICKS);
  });
});

// ------------------------------------------------------------------ F5.0-04 research core
import { recipeLock } from '../src/sim/processes';
import { FIT, fitKnown } from '../src/sim/fits';
import { applyResearch, buildingLock, canExcavate, claimSite, FOCI, newResearch, prereqsMet, researchHour, starterTechs, suggestResearch, TECH, TECHS, validateCatalog, zeroPoints } from '../src/sim/research';
import { isAssayed, surveyTicks } from '../src/sim/economy';
import type { Envelope } from '../src/sim/commands';
import type { ResearchFocus } from '../src/sim/types';

const rejected = (ev: TickEvent[]) => ev.filter((e) => e.type === 'commandRejected');
const cmdResearch = (s: Session, issuer: number | 'host', op: string, tech?: string): TickEvent[] => {
  s.submit({ issuer, cmd: { type: 'research', op, tech } } as unknown as Envelope);
  return s.tick();
};

describe('F5.0-04 research core', () => {
  it('catalog: valid, three trees, orbital research enabled, AND/OR prerequisites', () => {
    expect(validateCatalog()).toEqual([]);
    expect(new Set(TECHS.map((t) => t.tree))).toEqual(new Set(['space', 'planet', 'life']));
    expect(TECHS.filter((t) => t.future).map((t) => t.id)).toEqual([]);
    expect(TECH.get('C_LAUNCH')!.req).toEqual(['C_VEHICLES', 'C_OPTICS', 'B_PROPELLANT']);
    expect(TECH.get('C_ORBIT')!.req).toEqual(['C_LAUNCH', 'C_CELESTIAL']);
    const land = TECH.get('A_LAND_LIFE')!;
    expect(prereqsMet(['A_ECOLOGY'], land)).toBe(false);
    expect(prereqsMet(['A_ECOLOGY', 'B_LAND_BUILD'], land)).toBe(true);
    const und = TECH.get('B_UNDERGROUND')!;
    expect(prereqsMet(['B_GEOLOGY'], und)).toBe(false);
    expect(prereqsMet(['B_GEOLOGY', 'B_SUBSEA_BUILD'], und)).toBe(true);
    expect(prereqsMet(['B_GEOLOGY', 'B_LAND_BUILD'], und)).toBe(true);
  });

  it('starter technologies follow the species identity (asymmetric, closed under prerequisites)', () => {
    const land = game(sp({ habitat: 'terrestrial' }), 3000);
    const sea = game(sp({ habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } }), 3000, 'f50-aq');
    const a = me(land.state).research!.done;
    const b = me(sea.state).research!.done;
    expect(a).toContain('B_LAND_BUILD');
    expect(a).toContain('A_LAND_LIFE');
    expect(a).not.toContain('A_AQUA_LIFE');
    for (const id of ['A_AQUA_LIFE', 'B_SUBSEA_BUILD', 'B_GEOTHERMAL']) expect(b).toContain(id);
    for (const done of [a, b]) for (const id of done) expect(prereqsMet(done, TECH.get(id)!), id).toBe(true);
    // Determinism of the grant.
    expect(starterTechs(land.state, me(land.state), true)).toEqual(starterTechs(land.state, me(land.state), true));
  });

  it('commands: start, parallel cap, queue, pause, cancel refund; host and unmet prerequisites rejected', () => {
    const s = game(sp(), 3000);
    const st = me(s.state);
    const rs = st.research!;
    rs.done = ['B_LAND_BUILD', 'A_LAND_LIFE', 'A_ECOLOGY', 'B_SOLAR'].sort();
    expect(rejected(cmdResearch(s, 'host', 'start', 'B_GEOLOGY'))).toHaveLength(1);
    expect(rejected(cmdResearch(s, st.id, 'start', 'C_LAUNCH'))[0]).toMatchObject({ reason: expect.stringContaining('önkoşul eksik') });
    expect(rejected(cmdResearch(s, st.id, 'start', 'B_EXTRACTION'))[0]).toMatchObject({ reason: expect.stringContaining('önkoşul') });
    for (const t of ['B_GEOLOGY', 'A_HUSBANDRY', 'C_OBSERVATION']) expect(rejected(cmdResearch(s, st.id, 'start', t))).toHaveLength(0);
    expect(rs.projects.map((p) => p.tech)).toEqual(['B_GEOLOGY', 'A_HUSBANDRY', 'C_OBSERVATION']);
    expect(rejected(cmdResearch(s, st.id, 'start', 'B_LOGISTICS'))[0]).toMatchObject({ reason: expect.stringContaining('ekipler dolu') });
    // Queue may depend on a running project (B_EXTRACTION needs B_GEOLOGY).
    expect(rejected(cmdResearch(s, st.id, 'queue', 'B_EXTRACTION'))).toHaveLength(0);
    // Insufficient points: nothing finishes, partial payment only.
    const ev: TickEvent[] = [];
    rs.pool = zeroPoints();
    // BİLİM-1: closed rearing asks mostly for technical points now and would share them evenly: it stands aside here.
    applyResearch(st, 'pause', 'A_HUSBANDRY', undefined);
    researchHour(st, { bio: 0, tech: 20, space: 0 }, ev);
    expect(rs.projects.find((p) => p.tech === 'B_GEOLOGY')!.paid.tech).toBe(20);
    expect(ev.filter((e) => e.type === 'researchDone')).toHaveLength(0);
    // Pause: a paused project takes no points.
    expect(rejected(cmdResearch(s, st.id, 'pause', 'B_GEOLOGY'))).toHaveLength(0);
    researchHour(st, { bio: 0, tech: 10, space: 0 }, ev);
    expect(rs.projects.find((p) => p.tech === 'B_GEOLOGY')!.paid.tech).toBe(20);
    expect(rs.pool.tech).toBe(10);
    // Cancel refunds what was paid and drops queue entries that can no longer arrive.
    expect(rejected(cmdResearch(s, st.id, 'cancel', 'B_GEOLOGY'))).toHaveLength(0);
    expect(rs.pool.tech).toBe(30);
    expect(rs.queue).toEqual([]);
    // Finishing pulls from the queue and emits an event.
    applyResearch(st, 'start', 'B_GEOLOGY', undefined);
    applyResearch(st, 'cancel', 'A_HUSBANDRY', undefined);
    applyResearch(st, 'queue', 'B_EXTRACTION', undefined);
    researchHour(st, { bio: 0, tech: 40, space: 0 }, ev);
    expect(rs.done).toContain('B_GEOLOGY');
    expect(ev.some((e) => e.type === 'researchDone' && e.tech === 'B_GEOLOGY')).toBe(true);
    expect(rs.projects.map((p) => p.tech)).toContain('B_EXTRACTION');
    // Another state cannot touch this state's research (issuer owns only its own).
    const other = s.state.states.find((x) => x.id !== st.id && x.research);
    if (other) {
      const before = JSON.stringify(rs);
      cmdResearch(s, other.id, 'cancel', 'B_EXTRACTION');
      expect(JSON.stringify(rs)).toBe(before);
    }
  });

  it('effects are real: building gate, recipe gate, excavation gate, rates', () => {
    const st = { research: newResearch([], 'planet') };
    expect(buildingLock(st, 'solar')).toBeTruthy();
    expect(recipeLock(st, 'alloy')).toBeTruthy();
    expect(canExcavate(st)).toBe(false);
    const st2 = { research: newResearch(['B_SOLAR', 'B_GEOLOGY', 'B_LAND_BUILD', 'B_UNDERGROUND', 'B_EXTRACTION', 'B_REFINING', 'B_ALLOYS'], 'planet') };
    expect(buildingLock(st2, 'solar')).toBeNull();
    expect(recipeLock(st2, 'alloy')).toBeNull();
    expect(canExcavate(st2)).toBe(true);
    // BİLİM-1 (DEC-0117): rates are no longer a gift of the technology but of the equipment it opens (tests/bilim1*).
    expect(fitKnown(st, FIT.get('drill')!)).toBe(false);
    expect(fitKnown(st2, FIT.get('drill')!)).toBe(true);
    expect(fitKnown(st2, FIT.get('furnace')!)).toBe(true);
    // Classic worlds (research null) are not gated.
    expect(buildingLock({ research: null }, 'solar')).toBeNull();
  });

  it('a survey site pays once per state', () => {
    const s = game(sp(), 3000);
    const st = me(s.state);
    const body = homeOf(s.state);
    const ev: TickEvent[] = [];
    const first = claimSite(st, 7, body, 3, ev);
    expect(first).toBeGreaterThan(0);
    expect(claimSite(st, 7, body, 3, ev)).toBe(0);
    expect(ev.filter((e) => e.type === 'researchReward')).toHaveLength(1);
  });

  it('three focus profiles produce different research paths', () => {
    const path = (focus: ResearchFocus) => {
      const rs = newResearch(['B_LAND_BUILD', 'A_LAND_LIFE', 'A_ECOLOGY', 'B_SOLAR'], focus);
      const out: string[] = [];
      for (let i = 0; i < 6; i++) {
        const t = suggestResearch(rs, focus, { bio: 6, tech: 6, space: 6 });
        if (!t) break;
        out.push(t.id);
        rs.done.push(t.id);
      }
      return out.join(',');
    };
    const paths = FOCI.map(path);
    expect(new Set(paths).size).toBe(3);
  });
});

describe('F5.0-06 auto exploration with survey', () => {
  it('a scout on auto explore + survey analyses new sectors, earns sample points, and stops on a move order', () => {
    const s = game(sp(), 50000);
    const st = me(s.state);
    const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout');
    expect(scout).toBeDefined();
    const body = homeOf(s.state);
    const assayed = () => body.sectors.filter((x) => isAssayed(st, body.id, x.index)).length;
    const a0 = assayed();
    expect(s.submit({ issuer: st.id, cmd: { type: 'explore', unitId: scout!.id, survey: true } }).ok).toBe(true);
    // KOMPLEKS-3: silent ground is no longer sampled first, so the first analysis waits for the first trace on the way.
    const ev = run(s, 6 * surveyTicks(st) + 72 * 60);
    expect(scout!.autoSurvey).toBe(true);
    expect(assayed()).toBeGreaterThan(a0);
    expect(ev.some((e) => e.type === 'researchReward' && e.stateId === st.id)).toBe(true);
    s.submit({ issuer: st.id, cmd: { type: 'moveUnit', unitId: scout!.id, targetAngle: scout!.angle } });
    s.tick();
    expect(scout!.autoSurvey).toBeUndefined();
    expect(scout!.explore).toBeFalsy();
  });
});

// ------------------------------------------------------------------ F5.0-07 celestial discovery
import { observationMilli, observeHour, skyLevel } from '../src/sim/sky';
import { projectState } from '../src/net/view';
import { createSave, loadSave, SAVE_VERSION } from '../src/persist/save';
import { labInput } from '../src/sim/economy';

describe('F5.0-07 celestial discovery', () => {
  it('start: star and home known, home moons are silhouettes, everything else hidden and stripped from the view', () => {
    const s = game(sp(), 50000);
    const st = me(s.state);
    const home = homeOf(s.state);
    expect(st.sky).toBeDefined();
    for (const b of s.state.bodies) {
      const lv = skyLevel(st, b);
      if (b.kind === 'star' || b.id === home.id) expect(lv).toBe(4);
      else if (b.orbit?.parentId === home.id && b.kind !== 'asteroid') expect(lv).toBe(1);
      else expect(lv, b.name).toBe(0);
    }
    const v = projectState(s.state, st.id);
    const hidden = s.state.bodies.filter((b) => skyLevel(st, b) < 2);
    expect(hidden.length).toBeGreaterThan(0);
    for (const b of hidden) {
      // F5.1-01: undetected bodies are never in `bodies`; level 0 is absent everywhere, a silhouette is rough only.
      expect(v.bodies.find((x) => x.id === b.id)).toBeUndefined();
      const vs = v.sky.find((x) => x.id === b.id);
      if (skyLevel(st, b) === 0) expect(vs).toBeUndefined();
      else expect(vs && vs.name === null && vs.kind === null && vs.orbit === null && vs.mapped.length === 0).toBe(true);
    }
    expect(JSON.stringify(v)).not.toContain(hidden.find((b) => skyLevel(st, b) === 0)!.name);
    // Other states' sky stays private.
    for (const o of v.states) if (o.id !== st.id) expect('sky' in o).toBe(false);
    // Classic worlds and older saves (no sky): everything known.
    expect(skyLevel({ known: null }, s.state.bodies[1]!)).toBe(4);
  });

  it('observatory hours detect a body, C_CELESTIAL tracks it and maps its facing side; deterministic and saved', () => {
    const play = () => {
      const s = game(sp(), 50000);
      const st = me(s.state);
      const ev: TickEvent[] = [];
      const seen: number[] = [];
      for (let h = 0; h < 400 && seen.length < 2; h++) {
        s.state.tick += 60;
        const id = observeHour(s.state, st, 2000, ev);
        if (id !== null && !seen.includes(id)) seen.push(id);
      }
      return { s, st, ev };
    };
    const a = play();
    const det = a.ev.filter((e) => e.type === 'bodyDetected');
    expect(det.length).toBeGreaterThan(0);
    expect(Object.values(a.st.sky!).some((e) => e.level >= 2)).toBe(true);
    // Without C_CELESTIAL nothing goes past "detected".
    expect(Object.values(a.st.sky!).every((e) => e.level <= 2)).toBe(true);
    expect(JSON.stringify(play().st.sky)).toBe(JSON.stringify(a.st.sky));
    // Tracking: the orbit gets measured, and the facing hemisphere becomes mapped geography.
    a.st.research!.done = [...a.st.research!.done, 'C_OBSERVATION', 'C_CELESTIAL'].sort();
    const ev: TickEvent[] = [];
    for (let h = 0; h < 600 && !ev.some((e) => e.type === 'bodyDetected' && e.level === 3); h++) {
      a.s.state.tick += 60;
      observeHour(a.s.state, a.st, 2000, ev);
    }
    const tracked = ev.find((e) => e.type === 'bodyDetected' && e.level === 3);
    expect(tracked).toBeDefined();
    const tb = tracked!.type === 'bodyDetected' ? tracked!.bodyId : -1;
    a.s.state.tick += 60;
    observeHour(a.s.state, a.st, 2000, ev);
    const mapped = a.st.mapped?.[String(tb)] ?? [];
    const body = a.s.state.bodies.find((b) => b.id === tb)!;
    expect(mapped.length).toBeGreaterThan(0);
    expect(mapped.length).toBeLessThan(body.sectors.length);
    // Mapped is geography only: still not explored, deposits unknown.
    const v = projectState(a.s.state, a.st.id);
    const vt = v.sky.find((b) => b.id === tb)!;
    expect(vt.level).toBe(3);
    expect(vt.orbit).toEqual(a.s.state.bodies.find((b) => b.id === tb)!.orbit);
    expect(vt.mapped.length).toBeGreaterThan(0);
    expect(JSON.stringify(vt)).not.toMatch(/surface|owner|population|climate/);
    // Save/load keeps the sky (the test moved the clock by hand: realign the life hour).
    a.s.state.lifeNext = a.s.state.tick;
    const back = loadSave(createSave(a.s.state, [])).state;
    expect(back.states[0]!.sky).toEqual(a.st.sky);
  });

  it('a real observatory delivers observation hours only when staffed and powered', () => {
    const s = game(sp(), 50000);
    const st = me(s.state);
    const col = myCol(s.state);
    const body = homeOf(s.state);
    const sec = owned(s.state).find((x) => x.population > 0)!;
    sec.buildings.observatory = 1;
    run(s, 2 * 60);
    const f = colonyFlows(s.state, st, col);
    const g = gridHour(s.state, body, st, col, s.state.tick, false, f.staffing.industry);
    const inp = labInput(body, st, col, g, f, s.state.tick);
    const obs = inp.labs.find((l) => l.building === 'observatory')!;
    expect(obs).toBeDefined();
    expect(observationMilli(st, inp)).toBe(Math.floor((obs.count * inp.staffing * obs.power * obs.condition) / 1_000_000));
    expect(observationMilli(st, { ...inp, staffing: 0 })).toBe(0);
    expect(observationMilli(st, { ...inp, labs: inp.labs.map((l) => ({ ...l, power: 0 })) })).toBe(0);
  });
});

// ------------------------------------------------------------------ F5.0-08 depot service (first slice)
import { buildPreview, DEPOT_TRAVEL_TICKS, depotRange, depotSectors, depotService } from '../src/sim/economy';

describe('F5.0-08 depot service range and crew travel', () => {
  it('the colony core always serves (bootstrap); far sites need a depot; a depot may extend the network; crews walk', () => {
    const s = game(sp(), 50000);
    const st = me(s.state);
    const body = homeOf(s.state);
    const col = myCol(s.state);
    const n = body.sectors.length;
    const R = depotRange(n);
    onlyCoreDepot(s.state, body, st.id);
    const core = depotSectors(body, st.id);
    expect(core.length).toBeGreaterThan(0);
    const c = core[0]!;
    // Own a sector just outside the range, and one twice as far.
    const far = body.sectors[(c + R + 1) % n]!;
    const far2 = body.sectors[(c + 2 * R) % n]!;
    for (const x of [far, far2]) {
      x.owner = st.id;
      x.damage = 0;
    }
    setStock(s.state, col, { ...col.stock, ...Object.fromEntries(Object.keys(col.stock).map((k) => [k, 100000])) });
    const p = buildPreview(s.state, st.id, body.id, far.index, 'housing');
    const dep = depotService(body, st.id, far.index)!;
    expect(dep.dist).toBeGreaterThan(R);
    expect(p.ok).toBe(false);
    expect(p.reason).toContain('depo hizmet menzili');
    // A depot (storage) may go up to twice the range.
    const ps = buildPreview(s.state, st.id, body.id, far2.index, 'storage');
    expect(ps.reason ?? '').not.toContain('depo hizmet menzili');
    // With a storage there, the far sector is served.
    far2.buildings.storage = 1;
    const p2 = buildPreview(s.state, st.id, body.id, far.index, 'housing');
    expect(p2.reason ?? '').not.toContain('depo hizmet menzili');
    expect(p2.depot!.sector).toBe(far2.index);
    // Crew travel: an order at distance d starts after d hours and takes no crew share before.
    expect(s.submit({ issuer: st.id, cmd: { type: 'build', bodyId: body.id, sector: far.index, building: 'housing' } }).ok).toBe(true);
    s.tick();
    const o = col.orders.find((x) => x.sector === far.index)!;
    expect(o).toBeDefined();
    // F5.1-03: travel time follows the walked surface distance (km), in whole hours.
    const d = p2.depot!.travelH;
    expect(o.arrive).toBe(s.state.tick - 1 + d * DEPOT_TRAVEL_TICKS);
    run(s, (d * DEPOT_TRAVEL_TICKS) - 60);
    expect(o.done).toBe(0);
    // LOJİSTİK-1: and work starts when its material is there too, which the carriers bring over the same way.
    run(s, 3 * 60);
    expect(o.done === 0 ? o.wait : 'mats').toBe('mats');
    run(s, 12 * 60);
    expect(o.arrive).toBeUndefined();
    expect(o.done).toBeGreaterThan(0);
  });
});

// ------------------------------------------------------------------ F5.0-09 compatibility
import { readFileSync } from 'node:fs';
import { hashState } from '../src/sim/session';

describe('F5.0-09 v8 save migration', () => {
  it('a real v8 save (built at 914a3a6) loads as schema 9 with research, keeps every body known, and plays on deterministically', () => {
    const text = readFileSync('tests/fixtures/save-v8-f41-species.json', 'utf8');
    const a = loadSave(text);
    expect(a.migratedFrom).toBe(8);
    expect(a.state.schema).toBe(31);
    for (const st of a.state.states) {
      expect(st.research, st.name).not.toBeNull();
      expect(st.research!.done.length).toBeGreaterThan(0);
      for (const id of st.research!.done) expect(prereqsMet(st.research!.done, TECH.get(id)!), id).toBe(true);
      expect(st.sky).toBeUndefined();
      for (const b of a.state.bodies) expect(skyLevel(st, b)).toBe(4);
      expect(st.life!.colonies.every((c) => c.orders.every((o) => o.arrive === undefined))).toBe(true);
    }
    const s1 = new Session(a.state, a.log);
    const s2 = new Session(loadSave(text).state);
    run(s1, DAY_TICKS);
    run(s2, DAY_TICKS);
    expect(hashState(s1.state)).toBe(hashState(s2.state));
    // Round trip at the current version keeps the hash.
    const back = loadSave(createSave(s1.state, s1.log));
    expect(back.migratedFrom).toBe(SAVE_VERSION);
    expect(hashState(back.state)).toBe(hashState(s1.state));
    // Projection still works for every state.
    for (const st of s1.state.states) expect(projectState(s1.state, st.id).bodies.length).toBe(s1.state.bodies.length);
  });
});

// ------------------------------------------------------------------ F5.0-02/03 knowledge profiles and building pick
import { Camera } from '../src/app/camera';
import { layoutSystem } from '../src/app/scale';
import { layoutBuildings } from '../src/app/render';
import { pick } from '../src/app/pick';
import { depositKnowledge, knowsFn, mapsFn } from '../src/sim/knowledge';
import { PROFILE_MIN_PX, reliefScale, surfaceFactor } from '../src/app/relief';
import { testConfig as cfgOf } from './helpers';

describe('F5.0-02 start map profiles', () => {
  it('region / partial / surface differ in mapped geography only; deposits and contents stay unknown', () => {
    const counts: Record<string, number> = {};
    for (const mk of ['region', 'partial', 'surface'] as const) {
      const s = Session.fromConfig(cfgOf({ seed: 'f50-map', species: sp(), demoAssets: false, homeworld: 'fitted', startPopulation: 3000, mapKnowledge: mk }));
      const st = me(s.state);
      const body = homeOf(s.state);
      const knows = knowsFn(s.state, st.id);
      const maps = mapsFn(s.state, st.id);
      counts[mk] = body.sectors.filter((x) => maps(body.id, x.index)).length;
      const onlyMapped = body.sectors.filter((x) => maps(body.id, x.index) && !knows(body.id, x.index));
      if (mk === 'region') expect(onlyMapped).toHaveLength(0);
      else expect(onlyMapped.length).toBeGreaterThan(0);
      for (const x of onlyMapped) expect(depositKnowledge(s.state, st.id, body, x, 'surface').level).toBe('unknown');
      const v = projectState(s.state, st.id);
      for (const x of onlyMapped) expect(v.bodies.find((b) => b.id === body.id)!.sectors[x.index]!.surface).toBeNull();
    }
    expect(counts.region!).toBeLessThan(counts.partial!);
    expect(counts.partial!).toBeLessThan(counts.surface!);
  });
});

describe('F5.0-03 building hit-test follows the drawn symbol (seam and reverse spin)', () => {
  it('every drawn building mark picks its own sector at rotation near 0/360 and with reverse spin', () => {
    for (const spin of [1, -1] as const) {
      const s = game(sp(), 50000, 'f50-pick');
      const body = homeOf(s.state);
      body.spin = spin;
      const st = me(s.state);
      for (const rot0 of [0.999, 0.25]) {
        body.rotation0 = rot0;
        const cam = new Camera();
        cam.resize(1280, 720);
        const t = s.state.tick * 60;
        let layout = layoutSystem(s.state, t);
        const vis0 = layout.get(body.id)!;
        cam.focus(vis0, 420 / vis0.r);
        layout = layoutSystem(s.state, t);
        const vis = layout.get(body.id)!;
        const sr = vis.r * cam.zoom;
        const sp0 = cam.worldToScreen(vis);
        const n = body.sectors.length;
        const ground = body.surfaceKind === 'rocky' && sr >= PROFILE_MIN_PX ? (i: number) => surfaceFactor(body, (i + 0.5) / n, 'top', reliefScale(sr)) : () => 1;
        const marks = layoutBuildings(body, sr, vis.rotation, (i) => body.sectors[i]!.owner === st.id, ground);
        expect(marks.length).toBeGreaterThan(0);
        let hits = 0;
        for (const m of marks) {
          const p = pick(s.state, cam, layout, { x: sp0.x + m.x, y: sp0.y + m.y }, st.id);
          // Units sit on the surface too; where a unit is closer it wins (units first).
          if (p?.kind === 'unit') continue;
          expect(p, `spin ${spin} rot ${rot0} sector ${m.sector}`).toMatchObject({ kind: 'building', sector: m.sector });
          hits++;
        }
        expect(hits).toBeGreaterThan(0);
      }
    }
  });
});
