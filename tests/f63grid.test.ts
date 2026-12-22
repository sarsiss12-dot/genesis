/** F6.3-01: starter grid coverage, separated grid access, automatic link plan (DEC-0054). */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { colonyFlows } from '../src/sim/life';
import { buildPreview, gridAccess, gridHour, gridPath, gridTopology, LINK_REACH, SERVE_REACH, STARTER_PLANT_MIN_POP, STARTER_SPARE_PERMILLE, starterGridCover, starterMeanKw, starterPlannedKw } from '../src/sim/economy';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { isOcean } from '../src/sim/coords';
import type { Command } from '../src/sim/commands';
import type { Body, Sector } from '../src/sim/types';
import { testConfig } from './helpers';

type Kind = 'land' | 'aquatic' | 'amphibious';
const design = (k: Kind): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'T' };
  if (k === 'aquatic') Object.assign(d, { biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon.includes('methane' as never) ? 'methane' : BIOCHEM_SOLVENTS.silicon[0], habitat: 'aquatic', anatomy: { ...d.anatomy, fins: 2, legs: 0 } });
  if (k === 'amphibious') d.habitat = 'amphibious';
  return d;
};
const world = (k: Kind = 'land', pop = 50000, seed = 'f63g') => {
  const s = Session.fromConfig(testConfig({ seed, species: design(k), demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  return { s, st, col, body };
};
const env = (x: ReturnType<typeof world>, cmd: Command) => ({ issuer: x.st.id, cmd });
const ring = (a: number, b: number, n: number) => Math.min((a - b + n) % n, (b - a + n) % n);

describe('F6.3-01 starter grid', () => {
  it('every livable start sector of land, aquatic and amphibious colonies is on the grid at t=0 (3k/50k/500k)', () => {
    for (const k of ['land', 'aquatic', 'amphibious'] as const)
      for (const pop of [3000, 50000, 500000]) {
        const x = world(k, pop);
        const n = x.body.sectors.length;
        const livable = x.body.sectors.filter((q) => q.owner === x.st.id && q.population > 0);
        expect(livable.length, `${k} ${pop}`).toBeGreaterThan(2);
        const topo = gridTopology(x.body, x.st.id, x.col);
        // One connected grid component carries every start node.
        expect(topo.comps.filter((c) => c.ent.some((e) => e.layer === 'surface')).length, `${k} ${pop} components`).toBe(1);
        for (const q of livable) expect(gridAccess(x.body, x.st.id, x.col, q.index).kind, `${k} ${pop} s${q.index}`).toBe('connected');
        // Pylons only on the state's own sectors; a liquid one is a sea-floor cable node, never a settlement.
        for (const q of x.body.sectors) if ((q.buildings.pylon ?? 0) > 0) expect(q.owner).toBe(x.st.id);
        if (k === 'land') for (const q of x.body.sectors) if (q.owner === x.st.id && isOcean(x.body, q)) expect(q.population).toBe(0);
        // AI states too.
        for (const ai of x.s.state.states.slice(1)) {
          const c = ai.life!.colonies[0]!;
          const b = x.s.state.bodies.find((bb) => bb.id === c.bodyId)!;
          for (const q of b.sectors.filter((qq) => qq.owner === ai.id && qq.population > 0)) expect(gridAccess(b, ai.id, c, q.index).kind, `ai ${ai.id} s${q.index}`).toBe('connected');
        }
        expect(n).toBeGreaterThan(0);
      }
  });

  it('first planned load: 20k+ starts keep 20 % spare; a 3k start gets no extra plant (workforce first)', () => {
    for (const pop of [3000, 50000, 500000]) {
      const x = world('land', pop);
      const own = x.body.sectors.filter((q) => q.owner === x.st.id);
      const planned = starterPlannedKw(own, pop);
      const mean = starterMeanKw(x.s.state, x.body, own);
      const plants = own.reduce((a, q) => a + (q.buildings.geothermal ?? 0) + (q.buildings.solar ? 1 : 0), 0);
      if (pop >= STARTER_PLANT_MIN_POP) expect(mean * (1000 - STARTER_SPARE_PERMILLE), `pop ${pop}`).toBeGreaterThanOrEqual(planned * 1000);
      else expect(plants, 'a 3k start keeps the one start plant').toBe(1);
      // Not infinite: at most the planned load plus two plants of slack.
      expect(mean).toBeLessThan(planned + 2 * 220 + 300);
    }
  });

  it('a 30-hour run of a new 50k colony never leaves a start consumer unserved', () => {
    const x = world('land', 50000);
    for (let h = 0; h < 30; h++) {
      for (let i = 0; i < 60; i++) x.s.tick();
      const f = colonyFlows(x.s.state, x.st, x.col);
      const g = gridHour(x.s.state, x.body, x.st, x.col, x.s.state.tick, false, f.staffing, f.powerStaff);
      for (const c of g.components) expect(c.servedKw, `hour ${h}`).toBeGreaterThanOrEqual(c.demandKw);
      expect(g.unconnected, `hour ${h}`).toEqual([]);
    }
  });

  it('gridPath wraps at 0/n, uses only owned sectors and gives null for an island', () => {
    const x = world('land', 50000);
    const n = x.body.sectors.length;
    const own = (i: number) => x.body.sectors[(i + n) % n]!;
    for (const q of x.body.sectors) q.owner = null;
    for (const i of [n - 3, n - 2, n - 1, 0, 1, 2]) own(i).owner = x.st.id;
    const p = gridPath(x.body, x.st.id, [n - 3], 2)!;
    expect(p).not.toBeNull();
    expect(p.length).toBeGreaterThan(0);
    for (const s of p) expect(own(s).owner).toBe(x.st.id);
    // Each hop within LINK_REACH, last node serves the target.
    const chain = [n - 3, ...p.sort((a, b) => ((a + 3) % n) - ((b + 3) % n))];
    for (let i = 1; i < chain.length; i++) expect(ring(chain[i]!, chain[i - 1]!, n)).toBeLessThanOrEqual(LINK_REACH);
    expect(ring(chain[chain.length - 1]!, 2, n)).toBeLessThanOrEqual(SERVE_REACH);
    // An owned island five sectors away with foreign sectors between: no chain.
    own(8).owner = x.st.id;
    expect(gridPath(x.body, x.st.id, [n - 3], 8)).toBeNull();
  });

  it('a livable island with no owned link path gets its own small local node', () => {
    const x = world('land', 50000);
    const n = x.body.sectors.length;
    // Fresh area: strip the start grid of a copy of the colony area and add a far owned island.
    for (const q of x.body.sectors) {
      delete q.buildings.pylon;
      delete q.buildings.geothermal;
      delete q.buildings.solar;
      delete q.buildings.battery;
    }
    const livable = x.body.sectors.filter((q) => q.owner === x.st.id && q.population > 0);
    const island = x.body.sectors[(livable[0]!.index + Math.floor(n / 2)) % n]!;
    island.owner = x.st.id;
    livable[0]!.buildings.geothermal = 1;
    livable[0]!.buildings.pylon = 1;
    const out = starterGridCover(x.s.state, x.body, x.st.id, [...livable, island], 50000);
    expect(out.local).toEqual([island.index]);
    expect(island.buildings.geothermal).toBe(1);
    for (const q of [...livable, island]) expect(gridAccess(x.body, x.st.id, x.col, q.index).kind).toBe('connected');
  });

  it('underground stays unlinked without a port: a covered sector gives no free underground power', () => {
    const x = world('land', 50000);
    const q = x.body.sectors.find((s) => s.owner === x.st.id && s.population > 0 && !(s.buildings.pylon ?? 0))!;
    expect(gridAccess(x.body, x.st.id, x.col, q.index).kind).toBe('connected');
    q.undergroundBuildings.mine = 1;
    const topo = gridTopology(x.body, x.st.id, x.col);
    expect(topo.unconnected).toContain(q.index);
    expect(topo.undergroundComp.has(q.index)).toBe(false);
  });
});

describe('F6.3-01 grid access and automatic link plan', () => {
  /** The colony's farthest livable sector, cut off from the grid (its nearby start pylons removed). */
  function farSector(x: ReturnType<typeof world>): Sector {
    const n = x.body.sectors.length;
    const livable = x.body.sectors.filter((q) => q.owner === x.st.id && q.population > 0);
    const main = livable.find((q) => (q.buildings.geothermal ?? 0) + (q.buildings.solar ?? 0) > 0)!;
    // Farthest from the start plant among sectors the depot crews reach (F5.0-08 range).
    // TERRAIN-1: with dry ground all the way (a start may reach round a bay, where a land species sets no pylon).
    const dry = (q: Sector) => Array.from({ length: n }, (_, k) => k).every((k) => ring(k, q.index, n) + ring(k, main.index, n) > ring(q.index, main.index, n) || x.body.sectors[k]!.elevationM >= x.body.seaLevelM);
    const t = [...livable].filter((q) => dry(q) && buildPreview(x.s.state, x.st.id, x.body.id, q.index, 'housing').ok).sort((a, b) => ring(b.index, main.index, n) - ring(a.index, main.index, n))[0]!;
    for (const q of x.body.sectors) if (q !== main && ring(q.index, t.index, n) <= 3) delete q.buildings.pylon;
    return t;
  }

  it('separates connected (empty too), needs infrastructure, remote and damaged', () => {
    const x = world('land', 50000);
    const empty = x.body.sectors.find((q) => q.owner === x.st.id && q.population > 0 && !Object.keys(q.buildings).some((b) => ['mine', 'workshop', 'refinery'].includes(b)))!;
    expect(gridAccess(x.body, x.st.id, x.col, empty.index).kind).toBe('connected');
    const t = farSector(x);
    const a = gridAccess(x.body, x.st.id, x.col, t.index);
    expect(a.kind).toBe('needsInfra');
    expect(a.path.length).toBeGreaterThan(0);
    const n = x.body.sectors.length;
    const foreign = x.body.sectors.find((q) => q.owner === null && ring(q.index, t.index, n) > n / 3)!;
    foreign.owner = x.st.id;
    expect(gridAccess(x.body, x.st.id, x.col, foreign.index).kind).toBe('remote');
    const node = x.body.sectors.find((q) => q.owner === x.st.id && (q.buildings.pylon ?? 0) > 0)!;
    node.damage = 800;
    expect(gridAccess(x.body, x.st.id, x.col, node.index).kind).toBe('damaged');
  });

  it('a consumer beyond the grid queues its pylon chain (real cost, linked orders); a cancel refunds the unstarted links', () => {
    const x = world('land', 50000);
    const t = farSector(x);
    const before = JSON.stringify(x.col.stock);
    const p = buildPreview(x.s.state, x.st.id, x.body.id, t.index, 'mine');
    expect(p.ok, p.reason ?? '').toBe(true);
    expect(p.gridPlan!.pylons.length).toBeGreaterThan(0);
    expect(p.gridPlan!.cost.steel).toBeGreaterThan(0);
    // The preview changes nothing.
    expect(JSON.stringify(x.col.stock)).toBe(before);
    expect(x.s.submit(env(x, { type: 'build', bodyId: x.body.id, sector: t.index, building: 'mine' }))).toEqual({ ok: true });
    x.s.tick();
    const consumer = x.col.orders.find((o) => o.building === 'mine' && o.sector === t.index)!;
    // KOMPLEKS-1: the links belong to the hull the mine module stands in.
    const head = consumer.after ?? consumer.id;
    const links = x.col.orders.filter((o) => o.gridFor === head);
    expect(links.map((o) => o.sector).sort((a, b) => a - b)).toEqual(p.gridPlan!.pylons.map((q) => q.sector));
    // A second consumer there needs no new link (pending pylons count as nodes).
    const p2 = buildPreview(x.s.state, x.st.id, x.body.id, t.index, 'workshop');
    expect(p2.gridPlan).toBeUndefined();
    expect(x.s.submit(env(x, { type: 'order', bodyId: x.body.id, orderId: head, op: 'cancel' }))).toEqual({ ok: true });
    x.s.tick();
    expect(x.col.orders.some((o) => o.gridFor === head || o.id === consumer.id)).toBe(false);
    for (const [m, v] of Object.entries(JSON.parse(before) as Record<string, number>)) expect(x.col.stock[m as keyof typeof x.col.stock] ?? 0, m).toBeGreaterThanOrEqual(v - 1);
  });

  it('a connected sector needs no link; automatic extension off is a saved preference; save/load and replay hold', () => {
    const x = world('land', 50000);
    const near = x.body.sectors.find((q) => q.owner === x.st.id && q.population > 0 && buildPreview(x.s.state, x.st.id, x.body.id, q.index, 'mine').ok)!;
    const pn = buildPreview(x.s.state, x.st.id, x.body.id, near.index, 'mine');
    expect(pn.gridPlan).toBeUndefined();
    expect(pn.grid?.kind).toBe('connected');
    const t = farSector(x);
    expect(x.s.submit(env(x, { type: 'setAutoGrid', on: false }))).toEqual({ ok: true });
    x.s.tick();
    expect(x.st.autoGrid).toBe(false);
    const p = buildPreview(x.s.state, x.st.id, x.body.id, t.index, 'mine');
    expect(p.gridPlan).toBeUndefined();
    expect(p.grid?.kind).toBe('needsInfra');
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(back.state.states[0]!.autoGrid).toBe(false);
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    expect(validateState(back.state)).toEqual([]);
    // Loading grants nothing: the same pylons.
    const pylons = (b: Body) => b.sectors.reduce((a, q) => a + (q.buildings.pylon ?? 0), 0);
    expect(pylons(back.state.bodies.find((b) => b.id === x.body.id)!)).toBe(pylons(x.body));
    expect(x.s.submit(env(x, { type: 'setAutoGrid', on: true }))).toEqual({ ok: true });
    x.s.tick();
    expect(x.st.autoGrid).toBeUndefined();
    const bad = structuredClone(x.s.state);
    (bad.states[0] as { autoGrid?: unknown }).autoGrid = 'yes';
    expect(validateState(bad).length).toBeGreaterThan(0);
  });
});
