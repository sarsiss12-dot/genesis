/** ENDÜSTRİ-1: catalogue, traits, grades, by-products, mass balance, migration, knowledge and views. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILD_COST_V2, DEFAULT_TARGETS, MATERIAL_GLYPH, MATERIAL_LABEL, SEPARATE_WORK, craftKey, planHour, reconcileAll } from '../src/sim/economy';
import { PROCESSES, recipeLock } from '../src/sim/processes';
import { profileOf, STARTER_FLOOR, suits } from '../src/sim/geology';
import { depositKnowledge, oreKnowledge, RESOURCE_SYMBOL } from '../src/sim/knowledge';
import { colonyFlows } from '../src/sim/life';
import { mineOptions } from '../src/sim/mining';
import { comesWith, FAMILIES, FAMILY_IDS, gradeYield, isFamily, KEPT, layOre, METHODS, methodOf, oreMass, plainOre, TOTAL_WEIGHT, usualGrade } from '../src/sim/ores';
import { equipAll } from '../src/sim/fits';
import { TECH, validateCatalog } from '../src/sim/research';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { RESOURCES, type Body, type GameState, type Material, type Resource, type WorldConfig } from '../src/sim/types';
import { undesign, unstore } from './old';
import { setOne, stockAtPlants } from './stock';

const cfg = (o: Partial<WorldConfig> = {}): WorldConfig => ({ ...DEFAULT_CONFIG, seed: 'e1', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, ...o });
const home = (s: GameState): Body => s.bodies.find((b) => b.id === s.homeBodyId)!;
const learn = (st: GameState['states'][number], ...t: string[]) => (st.research!.done = [...new Set([...st.research!.done, ...t])].sort());
const AQUA: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4 } };

describe('E1 catalogue', () => {
  it('fifteen families with the given weights; every other resource has its reason to stay', () => {
    expect(Object.fromEntries(FAMILY_IDS.map((f) => [f, FAMILIES[f].weight]))).toEqual({ silicate: 100, iron: 85, silicon: 80, aluminum: 60, carbon: 45, magnesium: 35, phosphate: 30, copper: 25, nickel: 18, titanium: 15, boron: 12, lithium: 8, rareEarth: 6, tungsten: 4, uranium: 2 });
    expect(FAMILY_IDS).toHaveLength(15);
    expect([...FAMILY_IDS, ...Object.keys(KEPT)].sort()).toEqual([...RESOURCES].sort());
    // Old ids keep their place: only added at the end.
    expect(RESOURCES.slice(0, 14)).toEqual(['water', 'silicate', 'carbon', 'iron', 'nickel', 'iridium', 'platinum', 'copper', 'aluminum', 'titanium', 'tungsten', 'gold', 'lithium', 'uranium']);
    for (const m of [RESOURCE_SYMBOL, MATERIAL_LABEL, MATERIAL_GLYPH]) {
      const v = RESOURCES.map((r) => (m as Record<string, string>)[r]);
      expect(v.every(Boolean)).toBe(true);
      expect(new Set(v).size).toBe(v.length);
    }
    expect(validateCatalog()).toEqual([]);
  });

  it('stone and industrial silicon are different deposits: no tonne counts twice', () => {
    for (const seed of ['e1', 'a', 'b', 'c']) {
      const b = home(createWorld(cfg({ seed })));
      const of = (r: Resource) => b.veins!.filter((v) => v.resource === r);
      for (const v of of('silicate')) expect(v.ore!.with?.some(([r]) => r === 'silicon') ?? false).toBe(false);
      for (const v of of('silicon')) expect(v.ore!.with?.some(([r]) => r === 'silicate') ?? false).toBe(false);
    }
  });

  it('nothing the colony must have needs a rare or a new ore: every way in has one from the starter deposits', () => {
    const basic = new Set<Material>(Object.keys(STARTER_FLOOR) as Material[]);
    // What the recipes make of them, until nothing new comes.
    for (let k = 0; k < 5; k++) for (const p of PROCESSES) if (p.list.every(([m]) => basic.has(m))) basic.add(p.out);
    for (const cost of Object.values(BUILD_COST_V2)) for (const m of Object.keys(cost)) expect(basic.has(m as Material), m).toBe(true);
    const open = { research: { done: [] } } as never;
    for (const id of ['steel', 'wire', 'components']) expect(recipeLock(open, id)).toBeNull();
    // No colony is told to look for something its world may not have.
    for (const r of ['silicon', 'magnesium', 'phosphate', 'boron', 'rareEarth', 'lithium', 'tungsten', 'uranium'] as const) expect(DEFAULT_TARGETS[r] ?? 0).toBe(0);
  });

  it('one table of extraction methods: today and later ways', () => {
    expect(METHODS.map((m) => m.id)).toEqual(['openPit', 'seabed', 'underground', 'deepBore', 'brine', 'biological', 'asteroid']);
    for (const m of METHODS) for (const t of m.tech) expect(TECH.has(t)).toBe(true);
    const b = { seaLevelM: 0 };
    const form = (d0: number) => ({ kind: 'lens' as const, d0, d1: d0 + 100, s: [1] });
    expect(methodOf(b, { elevationM: 10 }, { layer: 'surface' }).id).toBe('openPit');
    expect(methodOf(b, { elevationM: -10 }, { layer: 'surface' }).id).toBe('seabed');
    expect(methodOf(b, { elevationM: 10 }, { layer: 'underground', form: form(400) }).id).toBe('underground');
    expect(methodOf(b, { elevationM: 10 }, { layer: 'underground', form: form(1500) }).id).toBe('deepBore');
  });
});

describe('E1 geology', () => {
  it('traits are continuous, follow the body and repeat with the seed', () => {
    const s = createWorld(cfg({ asteroidCount: 12 }));
    const seen = new Set<number>();
    for (const b of s.bodies.filter((x) => x.surfaceKind === 'rocky')) {
      const p = profileOf(7, b, false);
      expect(profileOf(7, b, false)).toEqual(p);
      for (const v of Object.values(p)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1000); seen.add(v); }
      if (b.kind === 'asteroid') expect(p.volcanic).toBe(0);
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(suits({ rock: 500, metal: 500, volcanic: 500, ocean: 500, ice: 500 }, { rock: 3, ice: 1 })).toBe(1000);
  });

  it('over many worlds: frequent families are frequent, rare ones rare; no world has all; each is missing somewhere', () => {
    const worlds = Array.from({ length: 60 }, (_, k) => home(createWorld(cfg({ seed: `w${k}` }))));
    const tiles = worlds.reduce((a, b) => a + b.sectors.length, 0);
    const count = (r: Resource) => worlds.reduce((a, b) => a + b.veins!.filter((v) => v.resource === r).length, 0);
    const share = Object.fromEntries(FAMILY_IDS.map((f) => [f, count(f) / tiles]));
    // Neighbours in the weight list may swap in a sample, groups may not.
    const groups: Resource[][] = [['silicate', 'iron', 'silicon'], ['aluminum', 'carbon', 'magnesium', 'phosphate'], ['copper', 'nickel', 'titanium', 'boron'], ['lithium', 'rareEarth', 'tungsten', 'uranium']];
    const mean = groups.map((g) => g.reduce((a, r) => a + share[r]!, 0) / g.length);
    expect([...mean].sort((a, b) => b - a)).toEqual(mean);
    for (const b of worlds) expect(FAMILY_IDS.some((f) => !b.veins!.some((v) => v.resource === f))).toBe(true);
    for (const r of ['lithium', 'rareEarth', 'tungsten', 'uranium', 'boron'] as const) {
      const have = worlds.filter((b) => b.veins!.some((v) => v.resource === r)).length;
      expect(have, r).toBeGreaterThan(0);
      expect(have, r).toBeLessThan(worlds.length);
    }
    for (const b of worlds) for (const r of ['gold', 'iridium', 'platinum'] as const) expect(b.veins!.some((v) => v.resource === r)).toBe(false);
  });

  it('every ore body adds up: components and gangue make the whole rock; grade and reserve are independent draws', () => {
    let many = 0;
    const g: number[] = [];
    for (const seed of ['e1', 'a', 'b', 'c', 'd']) {
      const s = createWorld(cfg({ seed }));
      expect(validateState(s)).toEqual([]);
      for (const b of s.bodies) for (const v of b.veins ?? []) {
        const sum = v.ore!.g + (v.ore!.with ?? []).reduce((a, [, x]) => a + x, 0);
        expect(sum).toBeLessThanOrEqual(1_000_000);
        expect(v.ore!.with?.some(([r]) => r === v.resource) ?? false).toBe(false);
        if ((v.ore!.with ?? []).length > 1) many++;
        g.push(gradeYield(v));
      }
    }
    expect(many).toBeGreaterThan(5);
    expect(Math.min(...g)).toBeLessThan(850);
    expect(Math.max(...g)).toBeGreaterThan(1150);
    expect(layOre('iron', 5)).toEqual(layOre('iron', 5));
    expect(TOTAL_WEIGHT).toBe(525);
  });

  it('start grounds have the basic chain on every setting and for every way of life, whatever the rest looks like', () => {
    for (const species of [structuredClone(DEFAULT_SPECIES), AQUA]) for (const mineralAbundance of [50, 200]) for (const seed of ['e1', 'q']) {
      const s = createWorld(cfg({ species, mineralAbundance, seed, startPopulation: 3000 }));
      const st = s.states[0]!;
      const b = home(s);
      const mine = b.sectors.find((q) => q.owner === st.id && q.buildings.mine)!;
      const got = mineOptions(s, st, b, mine.index, 'surface').filter((o) => !o.lock).map((o) => o.res);
      expect(got).toEqual(expect.arrayContaining(['silicate', 'iron', 'carbon', 'copper']));
    }
  });
});

/** A running colony whose mines have one copper ore body with gold and nickel in it (set up by the test). */
function mineWorld(techs: string[]) {
  const s = Session.fromConfig(cfg({ seed: 'e1-mine', startPopulation: 200_000 }));
  const st = s.state.states[0]!;
  const b = home(s.state);
  const col = st.life!.colonies[0]!;
  const sec = b.sectors.find((q) => q.owner === st.id && q.buildings.mine)!;
  s.run(24 * 60);
  learn(st, ...techs);
  for (const q of b.sectors) q.surface = {};
  sec.surface = { copper: 5000 };
  b.veins = [{ id: s.state.nextId++, resource: 'copper', layer: 'surface', sectors: [sec.index], form: { kind: 'branch', d0: 0, d1: 60, s: [1] }, ore: { g: 12_000, with: [['nickel', 1200], ['gold', 48]] } }];
  col.targets = { ...col.targets, copper: 20_000 };
  setOne(s.state, col, 'copper', 0);
  return { s, st, b, col, sec, v: () => b.veins![0]! };
}

describe('E1 one ore, several components', () => {
  it('without the technology they stay in the rock pile: the stock gets the main component only', () => {
    const w = mineWorld(['B_GEO_SURVEY', 'B_RARE']);
    const before = { ...w.col.stock };
    w.s.run(48 * 60);
    expect(w.sec.surface.copper).toBeLessThan(5000);
    expect(w.col.stock.nickel ?? 0).toBeLessThanOrEqual(before.nickel ?? 0);
    expect(w.col.stock.gold ?? 0).toBe(before.gold ?? 0);
    expect(w.v().dug).toBe(5000 - w.sec.surface.copper!);
  });

  it('with it a working refinery wins them once: the sum is what the ore held, and an empty deposit gives nothing more', () => {
    const w = mineWorld(['B_GEOLOGY', 'B_GEO_SURVEY', 'B_EXTRACTION', 'B_REFINING', 'B_RARE', 'B_SEPARATION']);
    // Placed by the test: a powered refinery next to the mine.
    w.sec.buildings.refinery = 2;
    w.sec.buildings.geothermal = (w.sec.buildings.geothermal ?? 0) + 1;
    w.sec.buildings.pylon = 1;
    reconcileAll(w.s.state);
    // BİLİM-1: separation is done by a refinery with the separation module: built in by the test.
    equipAll(w.s.state, w.st);
    const ore = w.v().ore!;
    const start = { nickel: w.col.stock.nickel ?? 0, gold: w.col.stock.gold ?? 0 };
    const got = { nickel: 0, gold: 0 };
    let last = 0;
    for (let h = 0; h < 24 * 60 && (w.sec.surface.copper ?? 0) > 0; h++) {
      const plan = planHour(w.s.state, w.st, w.col, colonyFlows(w.s.state, w.st, w.col), w.s.state.tick, false);
      const sep = plan.mines.reduce((a, m) => a + (m.by ?? []).reduce((x, [, t]) => x + t, 0), 0);
      expect(plan.sep).toBe(sep);
      for (const m of plan.mines) for (const [r, t] of m.by ?? []) if (r === 'nickel' || r === 'gold') got[r] += t;
      // Room for more: the by-product store is not what this test is about.
      setOne(w.s.state, w.col, 'nickel', start.nickel);
      w.s.run(60);
      expect(validateState(w.s.state).filter((x) => /vein|sector|stock/.test(x))).toEqual([]);
      const dug = w.v().dug ?? 0;
      expect(dug).toBeGreaterThanOrEqual(last);
      expect(dug + (w.sec.surface.copper ?? 0)).toBe(5000);
      last = dug;
    }
    expect(last).toBeGreaterThan(500);
    expect(got.nickel).toBeGreaterThan(0);
    // Never more than the rock held; the plan of an hour is what the hour does.
    expect(got.nickel).toBeLessThanOrEqual(comesWith(ore, 1200, last));
    expect(got.gold).toBeLessThanOrEqual(comesWith(ore, 48, last));
    expect(got.nickel).toBeGreaterThan(comesWith(ore, 1200, last) * 0.9);
    expect(SEPARATE_WORK).toBeGreaterThan(0);
  });

  it('ore = main component + others + gangue, for any amount taken', () => {
    const ore = { g: 12_000, with: [['nickel', 1200], ['gold', 48]] as [Resource, number][] };
    let sum = 0;
    for (let t = 0; t < 5000; t += 7) sum += comesWith(ore, 1200, t + 7) - comesWith(ore, 1200, t);
    expect(sum).toBe(comesWith(ore, 1200, 5005));
    expect(oreMass(ore, 12)).toBe(1000);
    expect(oreMass(ore, 5000)).toBeGreaterThan(5000 + comesWith(ore, 1200, 5000) + comesWith(ore, 48, 5000));
  });
});

describe('E1 knowledge, views, saves', () => {
  it('an unread deposit tells nothing, an analysis the rough grade, the precise survey the components', () => {
    const w = mineWorld([]);
    w.st.research!.done = w.st.research!.done.filter((t) => t !== 'B_GEO_SURVEY');
    const see = () => oreKnowledge(w.s.state, w.st.id, w.b, w.v());
    expect(see()).toEqual({ g: 10_000, exact: false, parts: null });
    const view = projectState(w.s.state, w.st.id).bodies.find((x) => x.id === w.b.id)!;
    expect(view.veins![0]!.ore).toEqual({ g: 10_000 });
    expect(JSON.stringify(view.veins)).not.toMatch(/gold|nickel|dug/);
    learn(w.st, 'B_GEOLOGY', 'B_GEO_SURVEY');
    expect(see()).toEqual({ g: 12_000, exact: true, parts: [{ resource: 'nickel', share: 1200 }, { resource: 'gold', share: 48 }] });
    w.st.assayed = { [String(w.b.id)]: [] };
    expect(see()).toBeNull();
    expect(projectState(w.s.state, w.st.id).bodies.find((x) => x.id === w.b.id)!.veins).toBeUndefined();
  });

  it('no view holds a component, grade or mined amount the viewer has not read, in natural worlds of several states', () => {
    for (const seed of ['e1', 'z']) {
      const s = createWorld(cfg({ seed, stateCount: 3 }));
      for (const st of s.states) {
        for (const b of projectState(s, st.id).bodies) for (const v of b.veins ?? []) {
          const real = s.bodies.find((x) => x.id === b.id)!.veins!.find((x) => x.id === v.id)!;
          const k = oreKnowledge(s, st.id, s.bodies.find((x) => x.id === b.id)!, real)!;
          expect(v.ore!.g).toBe(k.g);
          expect(!!v.ore!.with).toBe(!!k.parts?.length);
          expect(v.dug).toBeUndefined();
          expect(v.sectors.every((i) => depositKnowledge(s, st.id, s.bodies.find((x) => x.id === b.id)!, s.bodies.find((x) => x.id === b.id)!.sectors[i]!, v.layer).items.some((x) => x.resource === v.resource))).toBe(true);
        }
      }
    }
  });

  it('saved and loaded: same ground, same ores, same future', () => {
    const w = mineWorld(['B_GEOLOGY', 'B_GEO_SURVEY', 'B_EXTRACTION', 'B_REFINING', 'B_RARE', 'B_SEPARATION']);
    w.s.run(600);
    const again = new Session(loadSave(createSave(w.s.state, [])).state);
    expect(hashState(again.state)).toBe(hashState(w.s.state));
    w.s.run(1440);
    again.run(1440);
    expect(hashState(again.state)).toBe(hashState(w.s.state));
  });

  it('migration 16 -> 17: tonnes stand, ores are plain, twice is once; bad ores are refused', () => {
    const s = createWorld(cfg());
    const old = structuredClone(s) as unknown as { schema: number; bodies: Body[] };
    old.schema = 16;
    for (const b of old.bodies) { if (b.geology) b.geology = 2; for (const v of b.veins ?? []) delete v.ore; }
    const text = createSave(old as never, []).replace(/"version":26/, '"version":16');
    const a = loadSave(text);
    expect(a.migratedFrom).toBe(16);
    for (const [k, b] of a.state.bodies.entries()) {
      expect(b.sectors.map((q) => [q.surface, q.underground])).toEqual(old.bodies[k]!.sectors.map((q) => [q.surface, q.underground]));
      for (const v of b.veins ?? []) { expect(v.ore).toEqual(plainOre(v.resource)); expect(gradeYield(v)).toBe(1000); }
    }
    const once = createSave(a.state, []);
    expect(createSave(loadSave(once).state, [])).toBe(once);
    expect(hashState(loadSave(once.replace(/"version":26/, '"version":16')).state)).toBe(hashState(a.state));
    const v = home(s).veins![0]!;
    for (const bad of [undefined, { g: 0 }, { g: 900_000, with: [['gold', 200_000]] }, { g: 1000, with: [[v.resource, 5]] }, { g: 1000, with: [] }, { g: 1000, with: [['gold', 1], ['gold', 1]] }, { g: 1000, with: [['foo', 1]] }]) {
      v.ore = bad as never;
      expect(validateState(s).some((x) => /bad ore/.test(x))).toBe(true);
    }
    expect(RESOURCES.every((r) => usualGrade(r) > 0 && (isFamily(r) || r in KEPT))).toBe(true);
  });
});

describe('E1 scarcity', () => {
  /** A colony with a refinery and a workshop at work, given only the stock the test names. */
  const plant = (stock: Partial<Record<Material, number>>) => {
    const w = mineWorld([]);
    w.sec.buildings.refinery = 2;
    w.sec.buildings.workshop = 2;
    w.sec.buildings.geothermal = 3;
    w.sec.buildings.pylon = 1;
    w.sec.surface = {};
    w.b.veins = [];
    reconcileAll(w.s.state);
    stockAtPlants(w.s.state, w.col, { silicate: 5000, ...stock });
    // Each workshop saves up its own part of a batch: here all have the work of three hours in hand.
    for (const c of w.b.sectors.flatMap((q) => q.macro ?? [])) w.col.craft[craftKey('workshop', c.id)] = 3000;
    // LOJİSTİK-1.1: the plants set up here are staffed: the colony's own had sent their people away while their stores were full.
    delete w.col.rest;
    w.col.jobs = { ...colonyFlows(w.s.state, w.st, w.col).targetJobs };
    return () => planHour(w.s.state, w.st, w.col, colonyFlows(w.s.state, w.st, w.col), w.s.state.tick, false);
  };
  const sum = (p: ReturnType<ReturnType<typeof plant>>, fac: string) => p.facilities.find((f) => f.facility === fac)!.batches.reduce((a, x) => a + x.n, 0);

  it('a workshop leaves the steel and wire of a new mine while the refinery has no ore, and uses them while it has', () => {
    // 62 t steel, 31 t wire: one batch of components (2 + 1) is left above the reserve of 60 + 30.
    const dry = plant({ steel: 62, wire: 31 })();
    expect(sum(dry, 'workshop')).toBe(1);
    expect(sum(plant({ steel: 62, wire: 31, iron: 5000, carbon: 5000, copper: 5000 })(), 'workshop')).toBeGreaterThan(1);
  });

  it('below that reserve the refinery uses up the raw floor; above it the floor holds', () => {
    const raw = { iron: 150, carbon: 150, copper: 150 };
    expect(plant({ ...raw, steel: 3, wire: 3 })().facilities[0]!.batches.length).toBeGreaterThan(0);
    // ENDÜSTRİ-2: idle plant may cast blocks from spare stone; the ore below its floor stays untouched all the same.
    const idle = plant({ ...raw, steel: 60, wire: 30 })();
    expect(idle.facilities[0]!.batches.filter((b) => b.process !== 'block')).toEqual([]);
    for (const m of ['iron', 'carbon', 'copper'] as const) expect(idle.delta[m] ?? 0).toBe(0);
  });
});

describe('E1 a real KOMPLEKS-3 save (version 16, written by that code)', () => {
  const text = readFileSync(new URL('./fixtures/save-v16-k3-species.json', import.meta.url), 'utf8');
  type Raw = { bodies: (Body & { geology?: number })[]; states: GameState['states']; units: GameState['units']; schema: number; tick: number };
  const old = (JSON.parse(text) as { state: Raw }).state;

  it('keeps every deposit, stock, vehicle, building and order; a deposit gains one plain component', () => {
    expect(old.schema).toBe(16);
    const { state, migratedFrom } = loadSave(text);
    expect(migratedFrom).toBe(16);
    expect(validateState(state)).toEqual([]);
    // ENDÜSTRİ-2 (schema 18): the traits of the ground are written down; nothing else of a body changes.
    for (const b of state.bodies) expect(!!b.traits).toBe(b.surfaceKind === 'rocky' && b.sectors.length > 0);
    const plain = unstore(structuredClone(state));
    const strip = ({ traits: _t, ...b }: Body) => ({ ...b, veins: b.veins?.map(({ ore, ...v }) => (expect(ore).toEqual(plainOre(v.resource)), v)) });
    expect(plain.bodies.map(strip)).toEqual(old.bodies);
    expect(state.units).toEqual(old.units);
    expect(state.units.some((u) => u.kind === 'vehicle')).toBe(true);
    expect(undesign(plain.states)).toEqual(old.states);
    expect(state.states[0]!.life!.colonies[0]!.orders.length).toBeGreaterThan(0);
    for (const b of state.bodies) for (const v of b.veins ?? []) expect(gradeYield(v)).toBe(1000);
  });

  it('is the same after a second save and load, and runs on without an error', () => {
    const once = loadSave(text).state;
    const twice = loadSave(createSave(once, [])).state;
    expect(hashState(twice)).toBe(hashState(once));
    const s = new Session(once);
    s.run(5 * 1440);
    expect(validateState(s.state)).toEqual([]);
    expect(home(s.state).geology).toBe(2);
    expect(hashState(loadSave(createSave(s.state, [])).state)).toBe(hashState(s.state));
  });
});
