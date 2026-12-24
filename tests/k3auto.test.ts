/** KOMPLEKS-3 K3-6: automation works for the size of its colony, shares its land, leaves room to grow and widens full complexes. */
import { statsOf } from '../src/sim/vehicles';
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { DEFAULT_TARGETS, lowMark, suggestBuild, targetOf } from '../src/sim/economy';
import { colonyFlows, goalScale } from '../src/sim/life';
import { designOf } from '../src/sim/speciesRules';
import { habitatBlock, planAuto, widthNeed } from '../src/sim/complexes';
import { capacityOf, crowds, footOf, MODULES_PER_SLOT, newComplex, newModule, project, roomyFoot } from '../src/sim/macro';
import { suggestResearch } from '../src/sim/research';
import { scienceRate } from '../src/sim/economy';
import { validateState } from '../src/persist/validate';
import type { Colony, Sector } from '../src/sim/types';
import { setStock } from './stock';

const DAY = 1440;
const world = (pop: number, seed = 'k21', over: Partial<typeof DEFAULT_CONFIG> = {}, species: SpeciesDesign = structuredClone(DEFAULT_SPECIES)) => Session.fromConfig({ ...DEFAULT_CONFIG, seed, species, demoAssets: false, homeworld: 'fitted', startPopulation: pop, ...over });
const mine = (s: Session) => {
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  return { st, col, body, own: () => body.sectors.filter((q) => q.owner === st.id) };
};
/** One full-automation zone on every own tile, as a player taps them. */
const automate = (s: Session, budget = 20000) => {
  const { st, body, own } = mine(s);
  for (const q of own()) s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget } });
};

describe('K3-6 stock for the size of the colony', () => {
  it('defaults grow with the square root of the population; a target set by hand never does', () => {
    expect([3000, 25_000, 50_000, 500_000].map(goalScale)).toEqual([1000, 1000, 1414, 4472]);
    const col = { targets: { iron: 900 }, scale: 4472 } as unknown as Colony;
    expect(targetOf(col, 'iron')).toBe(900);
    expect(targetOf(col, 'silicate')).toBe(Math.floor((DEFAULT_TARGETS.silicate! * 4472) / 1000));
    expect(targetOf({ targets: {} } as unknown as Colony, 'silicate')).toBe(DEFAULT_TARGETS.silicate);
    expect(lowMark(col, 'silicate')).toBe(Math.floor(targetOf(col, 'silicate') / 3));
  });
  it('is set each hour from the people and passes the save check', () => {
    const s = world(500_000);
    s.run(120);
    expect(mine(s).col.scale).toBeGreaterThan(4000);
    expect(validateState(s.state)).toEqual([]);
    const small = world(3000);
    small.run(120);
    expect(mine(small).col.scale).toBeUndefined();
    mine(s).col.scale = 1000;
    expect(validateState(s.state).join()).toContain('scale');
  });
});

describe('K3-6 room to grow', () => {
  /** A free tile of three usable slots, owned, with one full complex on the first (declared set-up). */
  const bench = () => {
    const s = world(50_000);
    const m = mine(s);
    const sec = m.body.sectors.find((q) => q.owner === m.st.id && habitatBlock(m.st, designOf(s.state, m.st.id), m.body, q) === null && roomyFoot(m.body, { ...q, macro: undefined } as unknown as Sector, 3) === 0)!;
    m.col.orders = [];
    delete sec.macro;
    sec.buildings = {};
    const c = newComplex(s.state, m.body, sec, 'energy', [0, 1], true);
    for (let k = 0; k < MODULES_PER_SLOT; k++) c.modules.push(newModule(m.body, sec, s.state.nextId++, 'geothermal', 's', 1));
    project(sec);
    return { s, ...m, sec, c };
  };
  it('a second complex leaves the slot beside the first one free; only the last slot crowds it', () => {
    const { s, body, sec } = bench();
    expect(roomyFoot(body, sec, 1)).toBe(2);
    expect(crowds(body, sec, [2, 1])).toBe(false);
    expect(crowds(body, sec, [1, 1])).toBe(true);
    newComplex(s.state, body, sec, 'life', [2, 1], true);
    expect(roomyFoot(body, sec, 1)).toBe(1);
    expect(crowds(body, sec, [1, 1])).toBe(true);
  });
  it('the technology is asked for by a full complex with free ground beside it, then the next module widens it to 2 and 3 slots', () => {
    const { s, st, col, body, sec, c } = bench();
    for (const q of body.sectors) if (q !== sec && q.owner === st.id) q.owner = null;
    expect(widthNeed(s.state, st)).toEqual(['B_LOGISTICS']);
    const learn = (t: string) => (st.research!.done = [...st.research!.done, t].sort());
    if (!st.research!.done.includes('B_GEOTHERMAL')) learn('B_GEOTHERMAL');
    learn('B_LOGISTICS');
    expect(widthNeed(s.state, st)).toEqual([]);
    setStock(s.state, col, { silicate: 3000, steel: 500, wire: 200, iron: 1000, copper: 300, components: 200 });
    const plan = planAuto(s.state, st.id, body.id, sec.index, 'geothermal');
    expect([plan.op, plan.complex, plan.foot], plan.reason ?? '').toEqual(['grow', c.id, [0, 2]]);
    c.width = 2;
    for (let k = 0; k < MODULES_PER_SLOT; k++) c.modules.push(newModule(body, sec, s.state.nextId++, 'geothermal', 's', 1));
    expect(widthNeed(s.state, st)).toEqual(['B_LOGISTICS', 'B_MATERIALS']);
    learn('B_MATERIALS');
    expect(planAuto(s.state, st.id, body.id, sec.index, 'geothermal').foot).toEqual([0, 3]);
    c.width = 3;
    for (let k = 0; k < MODULES_PER_SLOT; k++) c.modules.push(newModule(body, sec, s.state.nextId++, 'geothermal', 's', 1));
    expect(widthNeed(s.state, st)).toEqual([]);
  });
});

describe('K3-6 natural automation (nothing injected; zones, research and targets are player commands)', () => {
  // LOJİSTİK-1: goods that have to travel shift what is built when. Of twelve such worlds seven widened a complex within 70 days before
  // and four do now, with as many modules in all (bench/loj1/c/widening.txt); the wider hull is looked for in one that widens in both.
  it.each([['k21', 50_000, 0, 4], ['t1-b', 100_000, 1, 6]] as const)('single-tile zones share their land (%s, %i people): few new complexes, full ones widen, no demolition, no crisis, budgets hold', (seed, people, wide, most) => {
    const s = world(people, seed);
    const { st, col, body, own } = mine(s);
    automate(s);
    const zoned = new Set(own().map((q) => q.index));
    const start = own().flatMap((q) => q.macro ?? []).length;
    const bad: string[] = [];
    let razed = 0;
    let widened = 0;
    for (let d = 0; d < 70; d++) {
      const sug = suggestResearch(st.research!, st.research!.focus, scienceRate(s.state, st), new Set(widthNeed(s.state, st)));
      if (sug && !st.research!.projects.length) s.submit({ issuer: st.id, cmd: { type: 'research', op: 'start', tech: sug.id } });
      for (let h = 0; h < 24; h++) {
        for (const e of s.run(60)) if (/crisis|famine/i.test(e.type)) bad.push(e.type);
        if (col.orders.some((o) => o.kind === 'demolish')) razed++;
        for (const o of col.orders) if (o.zone && !zoned.has(o.sector)) bad.push(`order outside the zones: s${o.sector}`);
        for (const z of col.zones) if (z.spent > z.budget) bad.push(`zone ${z.id} over budget`);
      }
      for (const q of own()) for (const c of q.macro ?? []) if (c.modules.length > capacityOf(c) && !c.legacy) bad.push('over capacity');
      widened = own().flatMap((q) => q.macro ?? []).filter((c) => footOf(c)[1] > 1).length;
    }
    expect(bad).toEqual([]);
    expect(razed).toBe(0);
    // KOMPLEKS-2.1 founded 7 to 10 one-module complexes here and widened none.
    // BİLİM-1: yields come with equipment built module by module, not with the day of the technology; until then the large colony of
    // t1-b founds a sixth complex (panels) where it founded four; the three other worlds measured found as many as before (2, 4 and 5).
    expect(own().flatMap((q) => q.macro ?? []).length - start).toBeLessThanOrEqual(most);
    expect(widened).toBeGreaterThanOrEqual(wide);
    expect(body.sectors.length).toBeGreaterThan(0);
    expect(validateState(s.state)).toEqual([]);
  });
  it('without free workers no industry is suggested, however short the stock is', () => {
    const s = world(3000);
    const { st, col, own } = mine(s);
    s.run(120);
    setStock(s.state, col, { silicate: 900, iron: 5, steel: 100, wire: 50 });
    const f = { ...colonyFlows(s.state, st, col), workforce: 900 };
    const g = suggestBuild(s.state, st, col, f, own().map((q) => q.index), 'mixed');
    if (!('none' in g)) expect(['mine', 'refinery', 'workshop', 'biolab', 'techlab', 'observatory']).not.toContain(g.building);
  });
  it('a 3k bio-organic AI colony grows its vehicles within three weeks (KI-0057)', () => {
    const species = { ...structuredClone(DEFAULT_SPECIES), name: 'Kıyı', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } } as SpeciesDesign;
    const s = world(3000, 'f40-s', { vehicleStyle: 'biological' }, species);
    const { st } = mine(s);
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    let crises = 0;
    for (let d = 0; d < 21; d++) for (const e of s.run(DAY)) if (e.type === 'lifeCrisis') crises++;
    expect(crises).toBe(0);
    // LOJİSTİK-1: the two scouts as before; a carrier may stand beside them since goods have to be carried.
    expect(s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id && !statsOf(u.vehicle!.look).holdT).length).toBe(2);
  });
});

describe('KOMPLEKS-3: a full AI colony gets out of its trench first', () => {
  it('learns to build ashore before the underground chain, and refines within 26 days', () => {
    // Found by the 120-day natural games: the deep mining chain took the slow open research of a colony without
    // laboratories, the crossing came on day 44 instead of day 21, and without a free slot nothing was built for weeks.
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k21', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 500000, stateCount: 2 });
    const st = s.state.states[1]!;
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    s.run(26 * 1440);
    const own = s.state.bodies.flatMap((b) => b.sectors.filter((q) => q.owner === st.id));
    expect(own.reduce((a, q) => a + (q.buildings.refinery ?? 0), 0)).toBeGreaterThan(0);
  });
});
