/** LOJİSTİK-1.1 stage A (DEC-0111): sources, live reasons, orders for matter, the one detail; and the v23 save. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MATERIAL_WHAT } from '../src/app/materialText';
import { standingText } from '../src/app/materialCard';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import type { Command } from '../src/sim/commands';
import { MATERIAL_LABEL, planHour, POWER_KW, targetOf } from '../src/sim/economy';
import { finalBlock, finalCheck, finalDemand, finalView } from '../src/sim/finals';
import { depositKnowledge } from '../src/sim/knowledge';
import { BUILDING_JOBS, colonyFlows } from '../src/sim/life';
import { waysOf } from '../src/sim/processes';
import { hashState, Session } from '../src/sim/session';
import { sourceGap, sourcesOf } from '../src/sim/sources';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { onHand } from '../src/sim/stores';
import { materialView, type MaterialView } from '../src/sim/supply';
import { MATERIALS, RESOURCES, type Body, type Colony, type GameState, type Material, type PoliticalState } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const world = (startPopulation = 50_000, seed = 'saha', species: SpeciesDesign = structuredClone(DEFAULT_SPECIES)): Session => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species, demoAssets: false, homeworld: 'fitted', startPopulation });
  s.run(60);
  return s;
};
const my = (s: { state: GameState }): { st: PoliticalState; col: Colony; body: Body } => {
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  return { st, col, body: s.state.bodies.find((b) => b.id === col.bodyId)! };
};
const crew = Object.fromEntries(Object.entries(BUILDING_JOBS).map(([b, [, n]]) => [b, n]));
const view = (s: Session, m: Material): MaterialView => {
  const { st, col } = my(s);
  const f = colonyFlows(s.state, st, col);
  return materialView(s.state, st, col, m, f, planHour(s.state, st, col, f, s.state.lifeNext!, false), POWER_KW as Record<string, number>, crew);
};
const send = (s: Session, cmd: object): unknown => s.submit({ issuer: my(s).st.id, cmd: { bodyId: my(s).col.bodyId, ...cmd } as unknown as Command });
const order = (s: Session, material: Material, count: number): unknown => send(s, { type: 'final', op: 'add', material, count });
const days = (s: Session, n: number, until: () => boolean = () => false): number => {
  let h = 0;
  for (; h < n * 24 && !until(); h++) s.run(60);
  return h;
};

describe('LOJİSTİK-1.1 A: what the detail tells', () => {
  it('every matter has a description, a state in words and a reason when nothing is made; nothing is changed by looking', () => {
    const s = world();
    const before = hashState(s.state);
    for (const m of MATERIALS) {
      const v = view(s, m);
      expect(MATERIAL_WHAT[m].length, m).toBeGreaterThan(20);
      expect(standingText(v).length, m).toBeGreaterThan(5);
      expect(v.total, m).toBe(v.lying + v.held + v.road);
      expect(v.at.reduce((a, x) => a + x.t, 0), m).toBe(v.lying);
      if (v.standing === 'locked' || v.standing === 'stopped') expect(v.gaps.length || v.hours !== null, m).toBeTruthy();
      for (const g of v.gaps) expect(g.text.length, m).toBeGreaterThan(5);
    }
    expect(hashState(s.state)).toBe(before);
  });
  it('structural alloy has its four and light alloy its three recipes; the lock names the whole path', () => {
    const s = world();
    expect(waysOf('steel').map((p) => p.id)).toEqual(['steel', 'steel.nickel', 'steel.silicon', 'steel.aluminum']);
    expect(waysOf('alloy').map((p) => p.id)).toEqual(['alloy', 'alloy.titanium', 'alloy.magnesium']);
    const v = view(s, 'alloy');
    expect(v.standing).toBe('locked');
    expect(v.ways.map((w) => w.tech.at(-1))).toEqual(['B_ALLOYS', 'B_ALLOYS', 'B_ALLOYS']);
    const g = v.gaps.find((x) => x.id === 'tech')!;
    expect(g.text).toMatch(/Hafif alaşımlar/);
    expect(g.act).toMatchObject({ kind: 'research', running: false });
    // What is running or queued is not offered again.
    for (const [k, tech] of (g.act as { techs: string[] }).techs.entries()) s.submit({ issuer: my(s).st.id, cmd: { type: 'research', op: k ? 'queue' : 'start', tech } as unknown as Command });
    s.run(1);
    expect(view(s, 'alloy').gaps.find((x) => x.id === 'tech')!.act).toEqual({ kind: 'research', techs: [], running: true, goal: 'B_ALLOYS' });
  });
  it('steel without a refinery proposes one on an own tile; with the tap it is built and the reason goes', () => {
    const s = world();
    const v = view(s, 'steel');
    const g = v.gaps.find((x) => x.id === 'refinery' || x.id === 'plant')!;
    expect(g.act).toMatchObject({ kind: 'build', building: 'refinery', ok: true });
    const a = g.act as { sector: number };
    expect(my(s).body.sectors[a.sector]!.owner).toBe(my(s).st.id);
    send(s, { type: 'build', sector: a.sector, building: 'refinery' });
    days(s, 6, () => view(s, 'steel').made > 0);
    expect(view(s, 'steel').standing).toBe('making');
  });
  it('unknown ground is not given away: a deposit is told only where the state has read it', () => {
    const s = world();
    const { st, col, body } = my(s);
    let hidden = 0;
    for (const m of RESOURCES) {
      const told = new Set(sourcesOf(s.state, st, body, m).deposits.map((d) => `${d.layer}:${d.sector}`));
      for (const q of body.sectors) for (const layer of ['surface', 'underground'] as const) {
        const real = q[layer][m] ?? 0;
        const read = depositKnowledge(s.state, st.id, body, q, layer).items.some((x) => x.resource === m);
        if (told.has(`${layer}:${q.index}`)) expect(read).toBe(true);
        else if (real > 0 && !read) hidden++;
      }
    }
    expect(hidden).toBeGreaterThan(0);
    // The proposal says how much is unread, not what lies there: the same answer with and without the hidden ore.
    const m = RESOURCES.find((x) => x !== 'water' && sourcesOf(s.state, st, body, x).deposits.length === 0 && !sourcesOf(s.state, st, body, x).lock && !sourcesOf(s.state, st, body, x).env.length)!;
    const was = sourceGap(s.state, st, col, m, '10 t');
    const copy = structuredClone(s.state);
    const b2 = copy.bodies.find((b) => b.id === body.id)!;
    for (const q of b2.sectors) delete q.surface[m];
    const st2 = copy.states[0]!;
    expect(sourceGap(copy, st2, st2.life!.colonies[0]!, m, '10 t')).toEqual(was);
    expect(was.act?.kind).toBe('explore');
  });
  it('liquids and what no plant makes are refused with a word, raw matter can be ordered once', () => {
    const s = world();
    const { st, col } = my(s);
    const no = (material: Material) => finalCheck(s.state, st.id, { type: 'final', op: 'add', bodyId: col.bodyId, material, count: 20 });
    expect(no('water')).toBeTruthy();
    expect(no('biomass')).toMatch(/tek seferlik/);
    expect(no('iron')).toBeNull();
    order(s, 'iron', 200);
    s.run(120);
    expect(col.need?.iron ?? 0).toBeGreaterThanOrEqual((col.stock.iron ?? 0) + 190);
    let done = 0;
    for (let h = 0; h < 24 * 40 && !done; h++) for (let k = 0; k < 60; k++) for (const e of s.tick()) if (e.type === 'finalDone' && e.material === 'iron') done = e.count;
    expect(done).toBe(200);
  });
  it('a target of zero stops a class and says so, a stock set by hand stays, automatic gives the default back', () => {
    const s = world();
    const { st, col } = my(s);
    const auto = targetOf(col, 'wire', true);
    send(s, { type: 'setTarget', material: 'wire', amount: 0 });
    s.run(1);
    const v = view(s, 'wire');
    expect([v.standing, v.target, v.byHand]).toEqual(['closed', 0, true]);
    expect(v.gaps[0]!.act).toEqual({ kind: 'target', material: 'wire' });
    const o = { id: 1, kind: 'stock' as const, material: 'wire' as const, count: 10, made: 0, prio: 1 as const, tick: 0 };
    expect(finalBlock(s.state, st, col, o) ?? finalView(s.state, st, col, o, colonyFlows(s.state, st, col)).gaps[0]?.text).toBeTruthy();
    send(s, { type: 'setTarget', material: 'wire', amount: 700 });
    s.run(60 * 24 * 5);
    expect(col.targets.wire).toBe(700);
    send(s, { type: 'setTarget', material: 'wire', amount: null });
    s.run(1);
    expect(col.targets.wire).toBeUndefined();
    expect(targetOf(col, 'wire', true)).toBeGreaterThanOrEqual(auto - 50);
  });
  it('an order for a stock holds back only what it is made of, not the class itself (the start lock of the field report)', () => {
    const s = world();
    const { st, col } = my(s);
    order(s, 'steel', 100);
    s.run(120);
    const d = finalDemand(s.state, st, col);
    expect(d.need.steel).toBeGreaterThanOrEqual(100);
    expect(d.hold.steel ?? 0).toBe(0);
    expect(d.hold.iron ?? 0).toBeGreaterThan(0);
  });
  it('a cancelled order leaves no demand and what was made', () => {
    const s = world();
    const { col } = my(s);
    order(s, 'components', 40);
    s.run(120);
    expect(col.need?.components).toBeGreaterThan(0);
    send(s, { type: 'final', op: 'cancel', orderId: col.finals![0]!.id });
    s.run(120);
    expect(col.finals).toBeUndefined();
    expect(col.need?.components).toBeUndefined();
  });
});

describe('LOJİSTİK-1.1 A: from a natural start only by what the detail proposes', () => {
  const D = DEFAULT_SPECIES;
  const kinds: [string, SpeciesDesign, number][] = [
    ['land', structuredClone(D), 50_000],
    ['land small', structuredClone(D), 3_000],
    ['aquatic', { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } }, 3_000],
  ];
  for (const [name, species, pop] of kinds) {
    it(`${name}, ${pop} people: structural alloy, components and light alloy`, () => {
      const s = world(pop, 'saha', species);
      const { st, col } = my(s);
      order(s, 'steel', 100);
      order(s, 'components', 50);
      order(s, 'alloy', 50);
      s.run(1);
      const done = new Set<string>();
      for (let h = 1; h <= 24 * 60 && done.size < 3; h++) {
        for (let k = 0; k < 60; k++) for (const e of s.tick()) if (e.type === 'finalDone' && e.material) done.add(e.material);
        if (h % 12) continue;
        for (const o of col.finals ?? []) for (const g of view(s, o.material!).gaps) {
          const a = g.act;
          if (a?.kind === 'research') a.techs.forEach((tech, k) => s.submit({ issuer: st.id, cmd: { type: 'research', op: !st.research!.projects.length && !k ? 'start' : 'queue', tech } as unknown as Command }));
          else if (a?.kind === 'build' && a.ok && col.orders.length < 3) send(s, { type: 'build', sector: a.sector, building: a.building, ...(a.layer ? { layer: a.layer } : {}) });
          else if (a?.kind === 'claim' && a.ok && col.orders.length < 3) send(s, { type: 'claim', sector: a.sector });
          else if (a?.kind === 'explore' && a.cmd) s.submit({ issuer: st.id, cmd: a.cmd });
          s.run(1);
        }
      }
      expect([...done].sort()).toEqual(['alloy', 'components', 'steel']);
      expect(onHand(col).alloy ?? 0).toBeGreaterThan(0);
      expect(validateState(s.state)).toEqual([]);
    }, 60_000);
  }
});

describe('LOJİSTİK-1.1: saves', () => {
  it('v23 (a natural game of LOJİSTİK-1, code 4e934ea): stores, loads, orders and vehicles are those of the file, and it runs on', () => {
    const text = readFileSync('tests/fixtures/save-v23-l1-species.json', 'utf8');
    const raw = JSON.parse(text) as { version: number; state: GameState };
    expect(raw.version).toBe(23);
    const { state, log } = loadSave(text);
    expect(state.units).toEqual(raw.state.units);
    raw.state.states.forEach((x, i) => {
      const was = x.life!.colonies[0]!;
      const col = state.states[i]!.life!.colonies[0]!;
      expect(col.stores).toEqual(was.stores);
      expect(col.loads).toEqual(was.loads);
      expect(col.finals).toEqual(was.finals);
      expect(col.orders).toEqual(was.orders);
      expect(col.rest).toBeUndefined();
    });
    expect(raw.state.states.some((x) => (x.life!.colonies[0]!.loads ?? []).length > 0)).toBe(true);
    expect(validateState(state)).toEqual([]);
    const s = new Session(state, log);
    s.run(1440 * 3);
    expect(validateState(s.state)).toEqual([]);
  });
  it('resting plants, raw orders and hand targets survive a save, and the game goes on the same', () => {
    const s = world(3_000);
    order(s, 'iron', 300);
    send(s, { type: 'setTarget', material: 'copper', amount: 0 });
    s.run(1440 * 4);
    const { col } = my(s);
    expect(col.rest).toBeDefined();
    const b = loadSave(createSave(s.state, s.log));
    const t = new Session(b.state, b.log);
    expect(hashState(t.state)).toBe(hashState(s.state));
    s.run(1440 * 2);
    t.run(1440 * 2);
    expect(hashState(t.state)).toBe(hashState(s.state));
    expect(MATERIAL_LABEL.steel).toBe('Yapısal alaşım');
  });
});
