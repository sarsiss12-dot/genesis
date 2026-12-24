/** BİLİM-1 stage B: the graph and its texts, forecasts against what happens, laboratories and people, what helps a state now. */
import { describe, expect, it } from 'vitest';
import { CARD_H, CARD_W, depsText, GRAPH_ZOOM_MAX, GRAPH_ZOOM_MIN, graphLayout, hoursText, matches, pinchScroll, pinchZoom, twoLines, unlockName } from '../src/app/researchPanel';
import { sceneOf, showpiece } from '../src/app/techArt';
import { finalView, researchAct, techPath } from '../src/sim/finals';
import { colonyFlows } from '../src/sim/life';
import { labStaff, POOL_RESERVE, suggestResearch, TECH, TECHS, wantsPool, zeroPoints } from '../src/sim/research';
import { bottlenecks, idleTechs } from '../src/sim/researchNeeds';
import { doneOf, forecast, labReport, limitOf } from '../src/sim/researchPlan';
import { findBody } from '../src/sim/orbit';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { designTroubles } from '../src/sim/vehicles';
import { unlocksOf } from '../src/sim/unlocks';
import type { Command } from '../src/sim/commands';
import { testConfig } from './helpers';

const SEA = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign;
const world = (o: { seed?: string; people?: number; sea?: boolean; states?: number; bio?: boolean } = {}) => {
  const s = Session.fromConfig(testConfig({ seed: o.seed ?? 'bilim-b', species: o.sea ? SEA : { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: o.people ?? 50_000, ...(o.states ? { stateCount: o.states } : {}), ...(o.bio ? { vehicleStyle: 'biological' as const } : {}) }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const send = (cmd: Command) => (s.submit({ issuer: st.id, cmd }), s.tick());
  return { s, st, col, rs: st.research!, body: findBody(s.state, col.bodyId)!, send };
};

describe('BİLİM-1 B: the graph', () => {
  const g = graphLayout();
  const at = g.at;
  const nodes = [...g.at.values()];
  it('holds every technology once, no two cards touch, prerequisites of the same tree always stand to the left', () => {
    expect(nodes).toHaveLength(TECHS.length);
    for (const a of nodes) for (const b of nodes) if (a.id < b.id) expect(Math.abs(a.x - b.x) >= CARD_W || Math.abs(a.y - b.y) >= CARD_H, `${a.id} ${b.id}`).toBe(true);
    for (const t of TECHS) for (const r of [...t.req, ...t.anyOf]) if (TECH.get(r)!.tree === t.tree) expect(at.get(r)!.x + CARD_W, `${r} → ${t.id}`).toBeLessThan(at.get(t.id)!.x);
    for (const n of nodes) expect(n.x >= 0 && n.y >= 0 && n.x + CARD_W <= g.w && n.y + CARD_H <= g.h, n.id).toBe(true);
  });
  it('three trees stand one below the other and never mix', () => {
    const span = (tree: string) => {
      const ys = TECHS.filter((t) => t.tree === tree).map((t) => at.get(t.id)!.y);
      return [Math.min(...ys), Math.max(...ys)] as const;
    };
    const [a, b, c] = [span('space'), span('planet'), span('life')].sort((x, y) => x[0] - y[0]);
    expect(a![1] + CARD_H).toBeLessThan(b![0]);
    expect(b![1] + CARD_H).toBeLessThan(c![0]);
  });
  it('zoom stays in its bounds and keeps the point under the fingers', () => {
    expect(pinchZoom(1000, 100, 10_000)).toBe(GRAPH_ZOOM_MAX);
    expect(pinchZoom(1000, 100, 1)).toBe(GRAPH_ZOOM_MIN);
    expect(pinchZoom(1000, 100, 120)).toBe(1200);
    const p = pinchScroll(300, 200, 1500, 50, 40);
    expect([p.left + 50, p.top + 40]).toEqual([450, 300]);
  });
  it('every technology shows what it really opens, in a place it belongs to; two lines never lose a word', () => {
    for (const t of TECHS) {
      const u = showpiece(t.id);
      if (t.future) expect(u, t.id).toBeNull();
      else expect(unlocksOf(t.id)).toContain(u);
      expect(['land', 'sea', 'deep', 'sky']).toContain(sceneOf(t.id));
      for (const x of unlocksOf(t.id)) expect(unlockName(x).length, t.id).toBeGreaterThan(2);
      const [a, b] = twoLines(t.name);
      if (!`${a} ${b}`.includes('…')) expect(`${a} ${b}`.trim()).toBe(t.name);
    }
  });
  it('finds by name and by what is opened; prerequisites say what is there and what is missing', () => {
    expect(TECHS.filter((t) => matches(t, 'gözlemevi')).map((t) => t.id)).toContain('C_OBSERVATION');
    expect(TECHS.filter((t) => matches(t, 'HAFİF')).map((t) => t.id)).toContain('B_ALLOYS');
    expect(TECHS.filter((t) => matches(t, 'yok böyle bir şey'))).toEqual([]);
    expect(depsText(['B_GEOLOGY'], TECH.get('B_REFINING')!)).toMatch(/✓ Temel jeoloji.*✗/);
    expect(hoursText(undefined)).toMatch(/bitmiyor/);
    expect(hoursText(100)).toBe('4 gün 4 sa');
  });
});

describe('BİLİM-1 B: what the screen promises', () => {
  it('the forecast is what then happens (same crew, same laboratories), also for what waits behind it', () => {
    const w = world();
    for (let k = 0; k < 12 * 60; k++) w.s.tick();
    w.send({ type: 'research', op: 'chain', tech: 'B_EXTRACTION' });
    w.send({ type: 'research', op: 'start', tech: 'C_OBSERVATION' });
    for (let k = 0; k < 120; k++) w.s.tick();
    const says = forecast(w.rs, labReport(w.s.state, w.st).rate);
    const h0 = Math.floor(w.s.state.tick / 60);
    const got = new Map<string, number>();
    for (let h = 1; h <= 400 && got.size < 3; h++) {
      w.s.run(60);
      for (const id of ['B_GEOLOGY', 'B_EXTRACTION', 'C_OBSERVATION']) if (w.rs.done.includes(id) && !got.has(id)) got.set(id, Math.floor(w.s.state.tick / 60) - h0);
    }
    expect([...got.keys()].sort()).toEqual(['B_EXTRACTION', 'B_GEOLOGY', 'C_OBSERVATION']);
    // Discoveries of the scouts bring points of their own, so it can only be quicker, never much later.
    for (const [id, h] of got) expect(h, `${id} ${says.get(id)}`).toBeLessThanOrEqual(Math.ceil(says.get(id)! * 1.1) + 2);
    expect(got.get('C_OBSERVATION')!).toBeGreaterThan(says.get('C_OBSERVATION')! / 2);
  });
  it('says what holds a project up', () => {
    const w = world();
    w.send({ type: 'research', op: 'start', tech: 'B_GEOLOGY' });
    w.s.run(120);
    const x = w.rs.projects[0]!;
    const rep = labReport(w.s.state, w.st);
    expect(limitOf(w.rs, { ...x, paused: true }, rep)).toEqual({ kind: 'paused' });
    w.rs.pool.tech = 0;
    expect(limitOf(w.rs, x, rep)).toEqual({ kind: 'points', pool: 'tech' });
    expect(doneOf(x)).toBeGreaterThan(0);
    expect(doneOf(x)).toBeLessThan(1000);
  });
  it('looking changes nothing: a world whose screen is asked every hour is the same world', () => {
    const a = world();
    const b = world();
    for (let h = 0; h < 48; h++) {
      a.s.run(60);
      b.s.run(60);
      const r = labReport(b.s.state, b.st);
      forecast(b.rs, r.rate, ['B_ALLOYS']);
      idleTechs(b.s.state, b.st);
      bottlenecks(b.s.state, b.st, (c) => colonyFlows(b.s.state, b.st, c));
      for (const p of b.rs.projects) limitOf(b.rs, p, r);
    }
    expect(hashState(b.s.state)).toBe(hashState(a.s.state));
  });
});

describe('BİLİM-1 B: people where they are needed', () => {
  const labs = (['biolab', 'techlab', 'observatory'] as const).map((building) => ({ building, count: 1, power: 1000, condition: 1000 }));
  const st = (pool: Partial<Record<'bio' | 'tech' | 'space', number>>, prio?: 'space' | 'planet' | 'life') => ({ research: { ...structuredClone(world().rs), pool: { ...zeroPoints(), ...pool }, projects: [], queue: [], ...(prio ? { prio } : {}) } });
  it('too few people: first the laboratories whose points are wanted, the tree with precedence before the others', () => {
    expect(labStaff(st({}), { labs, staffing: 300 })).toEqual([300, 300, 300]);
    const full = { bio: 0, tech: 0, space: POOL_RESERVE };
    expect(wantsPool(st(full).research, 'space')).toBe(false);
    expect(labStaff(st(full), { labs, staffing: 300 })).toEqual([450, 450, 0]);
    expect(labStaff(st(full, 'space'), { labs, staffing: 300 })).toEqual([450, 450, 0]);
    expect(labStaff(st({}, 'planet'), { labs, staffing: 400 })).toEqual([100, 1000, 100]);
    // Enough people: nobody is taken away anywhere, and nobody is counted twice.
    expect(labStaff(st(full, 'space'), { labs, staffing: 1000 })).toEqual([1000, 1000, 1000]);
    for (const s of [100, 250, 400, 650, 999]) for (const p of [undefined, 'space', 'life'] as const) expect(labStaff(st(full, p), { labs, staffing: s }).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(3 * s);
  });
});

describe('BİLİM-1 B: what helps now', () => {
  it('a shortage points to its remedy with the reason; without one nothing is urged', () => {
    const w = world();
    w.s.run(60);
    const flows = (c: typeof w.col) => colonyFlows(w.s.state, w.st, c);
    const f = flows(w.col);
    const calm = bottlenecks(w.s.state, w.st, () => ({ ...f, foodProd: f.foodUse + 1, liquidProd: f.liquidUse + 1 }));
    expect(calm.some((b) => /besin|sıvı|enerji/.test(b.why))).toBe(false);
    const hungry = bottlenecks(w.s.state, w.st, () => ({ ...f, foodProd: 0, liquidProd: 0 }));
    expect(hungry[0]).toMatchObject({ why: 'besin açığı' });
    expect(['A_HUSBANDRY', 'A_ECOLOGY', 'A_BIOMASS']).toContain(hungry[0]!.tech);
    expect(hungry.find((b) => b.why === 'yaşam sıvısı açığı')?.tech).toBe('A_SOLVENT');
    w.col.powerAlert = true;
    expect(bottlenecks(w.s.state, w.st, flows).find((b) => b.why === 'enerji açığı')).toBeDefined();
    for (const b of hungry) expect(w.rs.done).not.toContain(b.tech);
  });
  it('what has no use here waits: equipment for plants nobody owns, sonar ashore, wings under water; it counts once there is a use', () => {
    const land = world();
    const idle = idleTechs(land.s.state, land.st);
    for (const id of ['C_SONAR', 'A_EXOBIO', 'C_ASTRONOMY', 'B_SEPARATION']) expect(idle.has(id), id).toBe(true);
    for (const id of ['B_GEOLOGY', 'B_EXTRACTION', 'B_ALLOYS', 'C_OBSERVATION', 'A_HUSBANDRY']) expect(idle.has(id), id).toBe(false);
    const sea = world({ sea: true });
    expect(idleTechs(sea.s.state, sea.st).has('C_FLIGHT')).toBe(true);
    expect(idleTechs(sea.s.state, sea.st).has('C_SONAR')).toBe(false);
    // A biological laboratory stands (declared set-up): its culture chamber is of use now.
    const own = land.body.sectors.find((q) => q.owner === land.st.id)!;
    own.buildings.biolab = 1;
    expect(idleTechs(land.s.state, land.st).has('A_EXOBIO')).toBe(false);
    delete own.buildings.biolab;
    // Never the only way to something useful.
    for (const w of [land, sea]) {
      const i = idleTechs(w.s.state, w.st);
      for (const t of TECHS) if (!t.future && !i.has(t.id)) for (const r of t.req) expect(i.has(r), `${r} before ${t.id}`).toBe(false);
    }
  });
  it('the proposal follows aim, need and use, and never dries up while something is open', () => {
    const w = world();
    const rate = { bio: 24, tech: 24, space: 24 };
    const idle = idleTechs(w.s.state, w.st);
    expect(TECH.get(suggestResearch(w.rs, 'space', rate)!.id)!.tree).toBe('space');
    expect(suggestResearch(w.rs, 'space', rate, new Set(['A_HUSBANDRY']))!.id).toBe('A_HUSBANDRY');
    const rs = structuredClone(w.rs);
    const order: string[] = [];
    for (let t = suggestResearch(rs, 'planet', rate, new Set(), idle); t; t = suggestResearch(rs, 'planet', rate, new Set(), idle)) {
      order.push(t.id);
      rs.done.push(t.id);
    }
    expect(order.length + w.rs.done.length).toBe(TECHS.filter((t) => !t.future).length);
    // What is of no use here comes after everything that is.
    const first = order.findIndex((id) => idle.has(id));
    if (first >= 0) expect(order.slice(first).every((id) => idle.has(id))).toBe(true);
  });
  it('AI states of different species and worlds take different ways through the same catalogue', () => {
    const ways = [{ seed: 'yz-1' }, { seed: 'yz-2', sea: true }].map((o) => {
      const w = world({ ...o, states: 3 });
      w.s.run(12 * 1440);
      return w.s.state.states.slice(1).map((st) => st.research!.done.filter((id) => !st.research!.granted.includes(id)).join());
    }).flat();
    expect(ways.every((x) => x.length > 0)).toBe(true);
    expect(new Set(ways).size).toBeGreaterThan(1);
  });
});

describe('BİLİM-1 B: from a lock to its technology', () => {
  it('an order names the way, its goal, and the laboratory it lacks', () => {
    const w = world();
    w.send({ type: 'final', op: 'add', bodyId: w.col.bodyId, material: 'alloy', count: 50 } as Command);
    const v = finalView(w.s.state, w.st, w.col, w.col.finals![0]!, colonyFlows(w.s.state, w.st, w.col));
    const g = v.gaps.find((x) => x.id === 'tech')!;
    expect(g.act).toMatchObject({ kind: 'research', goal: 'B_ALLOYS', techs: ['B_GEOLOGY', 'B_EXTRACTION', 'B_REFINING', 'B_ALLOYS'] });
    const lab = v.gaps.find((x) => x.id === 'lab')!;
    expect(lab.text).toMatch(/Teknik puan eksik/);
    expect(lab.act).toMatchObject({ kind: 'build', building: 'techlab' });
    // Not for a way that is nearly walked.
    w.rs.pool.tech = 400;
    expect(finalView(w.s.state, w.st, w.col, w.col.finals![0]!, colonyFlows(w.s.state, w.st, w.col)).gaps.some((x) => x.id === 'lab')).toBe(false);
    expect(researchAct(w.st, [])).toEqual({ kind: 'research', techs: [], running: false });
    expect(techPath(w.st, ['B_ALLOYS']).at(-1)).toBe('B_ALLOYS');
  });
  it('no lock of a vehicle shows an id: every reason carries the name of its technology', () => {
    const w = world();
    const t = designTroubles(w.s.state, w.st, { cls: 'land', style: 'mechanical', parts: { hull: 'm_hull_land' } as never });
    for (const x of t) expect(x.text).not.toMatch(/[ABC]_[A-Z]/);
  });
});
