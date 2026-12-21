// F5.0 focused tests: start energy buffer (KI-0038), layer link contract (KI-0040),
// gross production ledger (KI-0039), research, knowledge and discovery.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { colonyFlows, DAY_TICKS } from '../src/sim/life';
import { BATTERY_KWH, gridHour, gridTopology, hasLayerPort, START_BATTERIES } from '../src/sim/economy';
import type { GameState, Sector } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';
import { testConfig } from './helpers';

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
        const g = gridHour(s.state, homeOf(s.state), st, col, s.state.tick, false, f.staffing.industry);
        for (const c of g.components) {
          if (c.genKw < c.demandKw) night++;
          if (c.servedKw < c.demandKw) short++;
        }
      }
      expect(night, `pop ${pop}: hours with generation below demand`).toBeGreaterThan(0);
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
import { applyResearch, buildingLock, canExcavate, claimSite, FOCI, newResearch, prereqsMet, recipeLock, researchHour, starterTechs, suggestResearch, TECH, TECHS, techRate, validateCatalog, zeroPoints } from '../src/sim/research';
import { isAssayed, surveyTicks } from '../src/sim/economy';
import type { Envelope } from '../src/sim/commands';
import type { ResearchFocus } from '../src/sim/types';

const rejected = (ev: TickEvent[]) => ev.filter((e) => e.type === 'commandRejected');
const cmdResearch = (s: Session, issuer: number | 'host', op: string, tech?: string): TickEvent[] => {
  s.submit({ issuer, cmd: { type: 'research', op, tech } } as unknown as Envelope);
  return s.tick();
};

describe('F5.0-04 research core', () => {
  it('catalog: valid, three trees, future entries closed, AND/OR prerequisites', () => {
    expect(validateCatalog()).toEqual([]);
    expect(new Set(TECHS.map((t) => t.tree))).toEqual(new Set(['A', 'B', 'C']));
    expect(TECHS.filter((t) => t.future).map((t) => t.id).sort()).toEqual(['B_PROPELLANT', 'C_FLIGHT', 'C_LAUNCH', 'C_ORBIT']);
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

  it('commands: start, parallel cap, queue, pause, cancel refund; host and future rejected', () => {
    const s = game(sp(), 3000);
    const st = me(s.state);
    const rs = st.research!;
    rs.done = ['B_LAND_BUILD', 'A_LAND_LIFE', 'A_ECOLOGY', 'B_SOLAR'].sort();
    expect(rejected(cmdResearch(s, 'host', 'start', 'B_GEOLOGY'))).toHaveLength(1);
    expect(rejected(cmdResearch(s, st.id, 'start', 'C_FLIGHT'))[0]).toMatchObject({ reason: expect.stringContaining('gelecek') });
    expect(rejected(cmdResearch(s, st.id, 'start', 'B_EXTRACTION'))[0]).toMatchObject({ reason: expect.stringContaining('önkoşul') });
    for (const t of ['B_GEOLOGY', 'A_HUSBANDRY', 'C_OBSERVATION']) expect(rejected(cmdResearch(s, st.id, 'start', t))).toHaveLength(0);
    expect(rs.projects.map((p) => p.tech)).toEqual(['B_GEOLOGY', 'A_HUSBANDRY', 'C_OBSERVATION']);
    expect(rejected(cmdResearch(s, st.id, 'start', 'B_LOGISTICS'))[0]).toMatchObject({ reason: expect.stringContaining('paralel') });
    // Queue may depend on a running project (B_EXTRACTION needs B_GEOLOGY).
    expect(rejected(cmdResearch(s, st.id, 'queue', 'B_EXTRACTION'))).toHaveLength(0);
    // Insufficient points: nothing finishes, partial payment only.
    const ev: TickEvent[] = [];
    rs.pool = zeroPoints();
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
    expect(techRate(st, 'mine')).toBe(1000);
    const st2 = { research: newResearch(['B_SOLAR', 'B_GEOLOGY', 'B_LAND_BUILD', 'B_UNDERGROUND', 'B_EXTRACTION', 'B_REFINING', 'B_ALLOYS'], 'planet') };
    expect(buildingLock(st2, 'solar')).toBeNull();
    expect(recipeLock(st2, 'alloy')).toBeNull();
    expect(canExcavate(st2)).toBe(true);
    expect(techRate(st2, 'mine')).toBe(1250);
    expect(techRate(st2, 'refine')).toBe(1250);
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
    const ev = run(s, 6 * surveyTicks(st) + 6 * 60);
    expect(scout!.autoSurvey).toBe(true);
    expect(assayed()).toBeGreaterThan(a0);
    expect(ev.some((e) => e.type === 'researchReward' && e.stateId === st.id)).toBe(true);
    s.submit({ issuer: st.id, cmd: { type: 'moveUnit', unitId: scout!.id, targetAngle: scout!.angle } });
    s.tick();
    expect(scout!.autoSurvey).toBeUndefined();
    expect(scout!.explore).toBeFalsy();
  });
});
