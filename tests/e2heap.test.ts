/** ENDÜSTRİ-2B: tailings, winning back, dissolved salts; one ledger of mass, nothing leaks, old saves unchanged. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equipAll } from '../src/sim/fits';
import { BRINE, brineLeft, envGrade } from '../src/sim/environs';
import { buildCostV2, planHour, reconcileAll, suggestBuild } from '../src/sim/economy';
import { FILL_COST, gangueOf, haulRate, HEAP_FREE_T, HEAP_SLOW_MAX, heapAdd, heapFill, heapMine, heapRate, heapView } from '../src/sim/tailings';
import { colonyFlows } from '../src/sim/life';
import { PROCESSES } from '../src/sim/processes';
import { designOf } from '../src/sim/speciesRules';
import { comesWith } from '../src/sim/ores';
import { validateCommand } from '../src/sim/commands';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { MATERIALS, type Body, type Colony, type GameState, type Material, type OreBody, type Resource, type Sector } from '../src/sim/types';
import { setOne, setStock } from './stock';
import { onHand } from '../src/sim/stores';

const home = (s: GameState): Body => s.bodies.find((b) => b.id === s.homeBodyId)!;
const ORE: OreBody = { g: 500_000, with: [['titanium', 30_000], ['copper', 8000]] };
/** A colony with one iron vein of known rock under its first tile, mines, a refinery and power. */
/** In the stores or on the way between them. */
const held = (col: Colony, m: Material) => onHand(col)[m] ?? 0;
function pit(techs: string[] = [], ore: OreBody = ORE, mines = 4) {
  const s = new Session(createWorld({ ...DEFAULT_CONFIG, seed: 'e2b', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const b = home(s.state);
  for (const q of b.sectors) Object.assign(q, { surface: {}, underground: {} });
  const sec = b.sectors.find((q) => q.owner === st.id && q.population > 0)!;
  sec.surface = { iron: 400_000 };
  b.veins = [{ id: 900_000, resource: 'iron', layer: 'surface', sectors: [sec.index], form: { kind: 'branch', d0: 0, d1: 60, s: [1] }, ore: structuredClone(ore) }];
  s.state.nextId = Math.max(s.state.nextId, 900_001);
  Object.assign(sec.buildings, { geothermal: 25, pylon: 1, mine: mines, refinery: 2 });
  st.research!.done = [...new Set([...st.research!.done, ...techs])].sort();
  (st.assayed ??= {})[String(b.id)] = [sec.index];
  reconcileAll(s.state);
  setStock(s.state, col, { silicate: 900, copper: 500, carbon: 900 });
  col.targets = { iron: 1e6, titanium: 1e5, copper: 1e5, steel: 0, wire: 0, components: 0, block: 0, ceramic: 0, refractory: 0, highAlloy: 0 };
  return { s, st, col, b, sec, vein: b.veins![0]! };
}
const FULL = ['B_GEOLOGY', 'B_GEO_SURVEY', 'B_EXTRACTION', 'B_REFINING', 'B_RARE', 'B_SEPARATION'];
const up = (ore: OreBody, r: Resource, dug: number) => comesWith(ore, ore.with!.find((x) => x[0] === r)![1], dug);

describe('E2B tailings', () => {
  it('every tonne of rock is in the stock, on the heap or back in the ground, whatever the order of the steps', () => {
    for (const g of [12_000, 333_333, 500_000, 900_000]) {
      const ore: OreBody = { g, with: [['titanium', 30_000], ['gold', 40]] };
      const sec = {} as Sector;
      let dug = 0;
      let taken = 0;
      for (let k = 0; k < 400; k++) {
        const a = 1 + ((k * 7) % 13);
        const ti = comesWith(ore, 30_000, dug + a) - comesWith(ore, 30_000, dug);
        const by = k % 3 ? [] : ([['titanium', ti]] as [Resource, number][]).filter((x) => x[1] > 0);
        heapMine(sec, ore, dug, a, by);
        taken += by.reduce((x, [, t]) => x + t, 0);
        dug += a;
        if (k % 50 === 49) heapFill(sec, 37);
      }
      const h = sec.heap!;
      expect(dug + taken + h.t + (h.back ?? 0)).toBeLessThanOrEqual(Math.floor((dug * 1e6) / g));
      // Whole tonnes only: at most one is lost per kind of matter, over the whole life of the vein.
      expect(dug + taken + h.t + (h.back ?? 0)).toBeGreaterThanOrEqual(Math.floor((dug * 1e6) / g) - 3);
      expect((h.parts!.titanium ?? 0) + taken).toBe(comesWith(ore, 30_000, dug));
      expect(h.parts!.gold ?? 0).toBe(comesWith(ore, 40, dug));
      expect(gangueOf(h)).toBeGreaterThanOrEqual(0);
    }
  });

  it('without the technology the components wait on the heap; with it they are won back once, and never more than came up', () => {
    const { s, st, col, b, sec, vein } = pit();
    s.run(1440 * 10);
    const dug = vein.dug!;
    expect(dug).toBeGreaterThan(500);
    expect(col.stock.titanium ?? 0).toBe(0);
    // A second mine reaches the same vein from the next tile: what it brings up lies there.
    const lie = (r: Resource) => b.sectors.reduce((a, q) => a + (q.heap?.parts?.[r] ?? 0), 0);
    expect([lie('copper'), lie('titanium')]).toEqual([up(ORE, 'copper', dug), up(ORE, 'titanium', dug)]);
    expect(validateState(s.state)).toEqual([]);
    const waiting = lie('titanium');
    st.research!.done = [...new Set([...st.research!.done, ...FULL])].sort();
    equipAll(s.state, st); // BİLİM-1: the separation module, built in by the test
    // The mine rests: what arrives now comes from the heap alone.
    sec.surface = {};
    s.run(1440 * 30);
    expect(lie('titanium')).toBeLessThan(waiting);
    expect(held(col, 'titanium') + lie('titanium')).toBe(waiting);
    expect(col.gross!.rework).toBeGreaterThan(0);
    s.run(1440 * 40);
    expect(held(col, 'titanium') + lie('titanium')).toBe(waiting);
    expect(validateState(s.state)).toEqual([]);
  });

  it('mining, separating, filling and winning back at once keep one ledger', () => {
    const { s, col, b, sec, vein } = pit(FULL);
    const lie = (r: Resource) => b.sectors.reduce((a, q) => a + (q.heap?.parts?.[r] ?? 0), 0);
    col.tailings = 'fill';
    const start = { ti: held(col, 'titanium') };
    for (let d = 0; d < 20; d++) {
      s.run(1440);
      const h = sec.heap!;
      expect(held(col, 'titanium') - start.ti + lie('titanium')).toBe(up(ORE, 'titanium', vein.dug!));
      const by = (['titanium', 'copper'] as const).reduce((a, r) => a + up(ORE, r, vein.dug!) - lie(r), 0);
      // Slag of the plants lies there too, so at least the rock.
      expect(vein.dug! + by + b.sectors.reduce((a, q) => a + (q === sec ? 0 : (q.heap?.t ?? 0) + (q.heap?.back ?? 0)), 0) + h.t + (h.back ?? 0)).toBeGreaterThanOrEqual(Math.floor((vein.dug! * 1e6) / ORE.g) - 3);
    }
    expect(sec.heap!.back).toBeGreaterThan(0);
  });

  it('winning back takes plant work: no refinery, no power or "keep", nothing comes', () => {
    for (const how of ['refinery', 'keep', 'tech'] as const) {
      const { s, col, sec } = pit(how === 'tech' ? FULL.slice(0, 4) : FULL);
      heapAdd(sec, 5000, { titanium: 100 });
      sec.surface = {};
      if (how === 'refinery') {
        for (const c of sec.macro!) c.modules = c.modules.filter((m) => m.type !== 'refinery');
        sec.buildings.refinery = 0;
      }
      if (how === 'keep') col.tailings = 'keep';
      s.run(1440 * 3);
      expect(sec.heap!.parts!.titanium, how).toBe(100);
    }
  });

  it('a big heap slows the mines a little; filling back costs a tenth and shrinks it; automation takes the cheaper way', () => {
    const h = (t: number) => ({ t });
    expect(haulRate(undefined)).toBe(1000);
    expect(haulRate(h(HEAP_FREE_T))).toBe(1000);
    expect(haulRate(h(HEAP_FREE_T * 2))).toBe(950);
    expect(haulRate(h(1e12))).toBe(1000 - HEAP_SLOW_MAX);
    expect(heapRate({}, h(HEAP_FREE_T * 2))).toBe(950);
    expect(heapRate({}, h(1e9))).toBe(1000 - FILL_COST);
    expect(heapRate({ tailings: 'keep' }, h(1e9))).toBe(1000 - HEAP_SLOW_MAX);
    expect(heapRate({ tailings: 'fill' }, h(5))).toBe(1000 - FILL_COST);
    const run = (tailings?: 'keep') => {
      const { s, col, sec, vein } = pit([], { g: 12_000 }, 1);
      if (tailings) col.tailings = tailings;
      heapAdd(sec, 900_000);
      s.run(1440 * 12);
      return { dug: vein.dug!, t: sec.heap!.t, back: sec.heap!.back ?? 0 };
    };
    const [auto, keep] = [run(), run('keep')];
    expect(auto.back).toBeGreaterThan(0);
    expect(keep.back).toBe(0);
    expect(auto.t).toBeLessThan(keep.t);
    expect(auto.dug).toBeGreaterThan(keep.dug);
  });

  it('a state without the precise survey does not learn what lies in its heap; others learn nothing; the command is checked', () => {
    const { s, st, b, sec } = pit();
    st.assayed ??= {};
    s.run(1440 * 6);
    expect(sec.heap!.parts).toBeDefined();
    expect(heapView(st, sec.heap!)).toMatchObject({ t: sec.heap!.t, unread: true });
    const of = (id: number) => projectState(s.state, id).bodies.find((x) => x.id === b.id)!.sectors.find((q) => q.index === sec.index)!;
    expect(of(st.id).heap).toEqual({ t: sec.heap!.t });
    st.research!.done = [...new Set([...st.research!.done, 'B_GEOLOGY', 'B_GEO_SURVEY'])].sort();
    expect(of(st.id).heap!.parts).toEqual(sec.heap!.parts);
    const other = projectState(s.state, s.state.states[1]!.id);
    for (const x of other.bodies) for (const q of x.sectors) if (q.owner !== s.state.states[1]!.id) expect('heap' in q || 'drawn' in q).toBe(false);
    const cmd = (mode: unknown) => validateCommand(s.state, { issuer: st.id, cmd: { type: 'setTailings', bodyId: b.id, mode } as never }).ok;
    expect([cmd('keep'), cmd('fill'), cmd(null), cmd('sell')]).toEqual([true, true, true, false]);
    s.submit({ issuer: st.id, cmd: { type: 'setTailings', bodyId: b.id, mode: 'keep' } });
    s.tick();
    expect(st.life!.colonies[0]!.tailings).toBe('keep');
  });

  it('building and pulling down, over and over, loses material every time', () => {
    const { s, st, col, b, sec } = pit();
    for (const q of b.sectors) q.surface = {};
    delete b.veins;
    col.targets = Object.fromEntries(MATERIALS.map((m) => [m, 0]));
    setStock(s.state, col, Object.fromEntries(MATERIALS.map((m) => [m, 200])));
    // A purely industrial complex: a mixed one takes no new modules.
    const plant = sec.macro!.find((x) => x.modules.some((m) => m.type === 'refinery'))!;
    sec.buildings.mine = (sec.buildings.mine ?? 0) - plant.modules.filter((m) => m.type === 'mine').length;
    plant.modules = plant.modules.filter((m) => m.type !== 'mine');
    const send = (cmd: object) => expect(s.submit({ issuer: st.id, cmd: { type: 'complex', bodyId: b.id, sector: sec.index, ...cmd } as never })).toEqual({ ok: true });
    const built = (Object.keys(buildCostV2(designOf(s.state, st.id), 'refinery')) as Material[]);
    const sum = () => built.reduce((a, m) => a + (col.stock[m] ?? 0), 0);
    let rounds = 0;
    for (let k = 0; k < 3; k++) {
      const c = sec.macro!.find((x) => x.modules.some((m) => m.type === 'refinery'))!;
      // Units, not modules: a new unit may fill up a module that stands.
      const units = () => c.modules.reduce((a, m) => a + (m.type === 'refinery' ? m.units : 0), 0);
      const n = units();
      const before = sum();
      send({ op: 'remove', complex: c.id, module: c.modules.find((x) => x.type === 'refinery')!.id, confirm: true });
      for (let h = 0; h < 24 * 60 && units() === n; h++) s.run(60);
      const gone = n - units();
      expect(gone).toBeGreaterThan(0);
      send({ op: 'module', complex: c.id, modules: [{ type: 'refinery', n: gone }] });
      for (let h = 0; h < 24 * 60 && units() < n; h++) s.run(60);
      expect(units()).toBe(n);
      expect(sum()).toBeLessThan(before);
      rounds++;
    }
    expect(rounds).toBe(3);
  });

  it('no chain of processes gives back more of what it began with, and plants never make mass', () => {
    for (const p of PROCESSES) expect(p.list.reduce((a, [, v]) => a + v, 0) + (p.fluid?.t ?? 0), p.id).toBe(p.amount + (p.waste ?? 0));
    // Follow every product into everything made of it: nothing leads back to itself.
    const next = new Map<Material, Set<Material>>();
    for (const p of PROCESSES) for (const [m] of p.list) next.set(m, (next.get(m) ?? new Set()).add(p.out));
    const reach = (m: Material, seen = new Set<Material>()): Set<Material> => {
      for (const x of next.get(m) ?? []) if (!seen.has(x)) reach(x, seen.add(x));
      return seen;
    };
    for (const m of next.keys()) expect(reach(m).has(m), m).toBe(false);
  });
});

describe('E2B dissolved salts', () => {
  const seaWorld = () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      const s = new Session(createWorld({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
      const b = home(s.state);
      const st = s.state.states[0]!;
      const sec = b.sectors.find((q) => q.owner === st.id && envGrade(b, q, 'brine') > 0);
      if (sec) return { s, b, st, sec, col: st.life!.colonies[0]! };
    }
    throw new Error('no world with a salty shore');
  };

  it('are found only at a water or ammonia sea on the right rock, lithium only on volcanic worlds, and thinner than any ore', () => {
    const { b, sec } = seaWorld();
    expect(envGrade({ ...b, climate: { ...b.climate!, liquid: 'methane' } }, sec, 'brine')).toBe(0);
    expect(envGrade({ ...b, climate: { ...b.climate!, liquid: null } }, sec, 'brine')).toBe(0);
    expect(envGrade({ ...b, traits: { ...b.traits!, rock: 100 } }, sec, 'brine')).toBe(0);
    expect(envGrade({ ...b, traits: { ...b.traits!, volcanic: 300 } }, sec, 'brineLi')).toBe(0);
    for (const seed of ['a', 'b', 'c', 'd', 'e']) for (const x of createWorld({ ...DEFAULT_CONFIG, seed }).bodies) for (const q of x.sectors) {
      expect(envGrade(x, q, 'brine')).toBeLessThan(60);
      expect(envGrade(x, q, 'brineLi')).toBeLessThan(12);
      if (!x.climate?.liquid) expect(envGrade(x, q, 'brineLi') + envGrade(x, q, 'brine')).toBe(0);
    }
  });

  it('a tile holds a stock that shrinks, gives less when it does, and comes back slowly; it is never negative', () => {
    const { s, b, st, sec, col } = seaWorld();
    Object.assign(sec.buildings, { geothermal: 20, pylon: 1, collector: 3 });
    st.research!.done = [...new Set([...st.research!.done, 'A_ECOLOGY', 'A_SOLVENT'])].sort();
    reconcileAll(s.state);
    const c = sec.macro!.find((x) => x.modules.some((m) => m.type === 'collector'))!;
    const cmd = (src: string) => validateCommand(s.state, { issuer: st.id, cmd: { type: 'complex', op: 'collect', bodyId: b.id, sector: sec.index, complex: c.id, src } as never });
    expect(cmd('brine').ok).toBe(true);
    st.research!.done = st.research!.done.filter((t) => t !== 'A_SOLVENT');
    expect(cmd('brine').ok).toBe(false);
    st.research!.done = [...st.research!.done, 'A_SOLVENT'].sort();
    equipAll(s.state, st); // BİLİM-1: with the sorbent bed, as the technology alone gave before
    c.collect = 'brine';
    const g0 = envGrade(b, sec, 'brine');
    setOne(s.state, col, 'magnesium', 0);
    let won = 0;
    for (let d = 0; d < 30; d++) {
      s.run(1440);
      won = col.gross?.env?.brine ?? 0;
      expect(brineLeft(sec, 'brine')).toBeGreaterThanOrEqual(0);
    }
    expect(won).toBeGreaterThan(0);
    expect(won * 1000).toBeLessThanOrEqual(BRINE.brine!.cap * (1 + (31 * BRINE.brine!.renew) / 1000));
    expect(sec.drawn!.brine).toBeGreaterThan(0);
    expect(envGrade(b, sec, 'brine')).toBeLessThan(g0);
    expect(validateState(s.state)).toEqual([]);
    const left = brineLeft(sec, 'brine');
    delete c.collect;
    c.modules = c.modules.filter((m) => m.type !== 'collector');
    sec.buildings.collector = 0;
    s.run(1440 * 5);
    expect(brineLeft(sec, 'brine')).toBeGreaterThan(left);
    expect(JSON.stringify(projectState(s.state, s.state.states[1]!.id))).not.toContain('"drawn"');
  });

  it('lithium is never an easy endless source: a tile gives at most 120 kg a day in the long run', () => {
    expect((BRINE.brineLi!.cap * BRINE.brineLi!.renew) / 1000).toBe(120);
    expect(BRINE.brineLi!.tech).toBe('B_RARE');
  });
});

describe('E2B power automation (DEC-0092)', () => {
  it('a solar grid short only at night is given storage, not one more panel; short by day it still gets panels', () => {
    const { s, st, col, b, sec } = pit([], ORE, 1);
    st.research!.done = [...new Set([...st.research!.done, 'B_STORAGE', 'B_SOLAR'])].sort();
    const ask = (solar: number, battery: number) => {
      // Set-up: this tile's panels and batteries are the colony's only power.
      for (const q of b.sectors) if (q.owner === st.id) {
        for (const c of q.macro ?? []) c.modules = c.modules.filter((m) => !['solar', 'geothermal', 'battery'].includes(m.type));
        for (const t of ['solar', 'geothermal', 'battery'] as const) delete q.buildings[t];
      }
      Object.assign(sec.buildings, { solar, battery });
      reconcileAll(s.state);
      col.charge = {};
      col.orders = [];
      setStock(s.state, col, { silicate: 900, iron: 900, copper: 900, carbon: 900, steel: 900, wire: 900, components: 900, cell: 900, block: 900 });
      const f = colonyFlows(s.state, st, col);
      // The hour of the night at which the grid serves nothing.
      for (let h = 0; h < 48 && planHour(s.state, st, col, f, s.state.tick, false).grid.components.every((c) => c.genKw > 0); h++) s.state.tick += 60;
      const r = suggestBuild(s.state, st, col, { ...f, foodProd: f.foodUse + 9, liquidProd: f.liquidUse + 9, foodFull: 1e6, liquidFull: 1e6 }, b.sectors.filter((q) => q.owner === st.id).map((q) => q.index), 'energy');
      return 'building' in r ? r.building : r.none;
    };
    expect(b.climate!.fluxPermille).toBeGreaterThanOrEqual(500);
    expect(ask(1, 0)).toBe('solar');
    expect(ask(60, 0)).toBe('battery');
    expect(ask(60, 40)).not.toBe('solar');
  });
});

describe('E2B saves', () => {
  it('heaps, salts and the way with them survive saving; twice the same run is the same state; bad ones are refused', () => {
    const run = () => { const { s, col, sec } = pit(FULL); col.tailings = 'fill'; sec.drawn = { brine: 5000 }; s.run(1440 * 4 + 777); return s; };
    const a = run();
    expect(hashState(a.state)).toBe(hashState(run().state));
    const b = new Session(loadSave(createSave(a.state, [])).state);
    expect(hashState(b.state)).toBe(hashState(a.state));
    a.run(3000);
    b.run(3000);
    expect(hashState(b.state)).toBe(hashState(a.state));
    const bad = (f: (sec: Sector) => void) => { const s = loadSave(createSave(run().state, [])).state; f(home(s).sectors.find((q) => q.heap)!); return validateState(s).length > 0; };
    expect(bad(() => undefined)).toBe(false);
    expect(bad((q) => (q.heap!.t = -1))).toBe(true);
    expect(bad((q) => (q.heap!.parts = { titanium: q.heap!.t + 1 }))).toBe(true);
    expect(bad((q) => (q.heap!.parts = {}))).toBe(true);
    expect(bad((q) => (q.drawn = { brine: 9e9 }))).toBe(true);
    expect(bad((q) => (q.drawn = { stone: 5 } as never))).toBe(true);
  });

  it('an ENDÜSTRİ-1 save gets heaps only from what is dug from now on: nothing of the past is made up', () => {
    const s = new Session(loadSave(readFileSync(new URL('./fixtures/save-v17-e1-species.json', import.meta.url), 'utf8')).state);
    const b = home(s.state);
    expect(b.sectors.every((q) => !q.heap)).toBe(true);
    const before = new Map((b.veins ?? []).map((v) => [v.id, v.dug ?? 0]));
    s.run(1440 * 5);
    const rock = (b.veins ?? []).filter((v) => v.ore).reduce((a, v) => a + Math.ceil((((v.dug ?? 0) - before.get(v.id)!) * 1e6) / v.ore!.g) + 1, 0);
    const waste = b.sectors.reduce((a, q) => a + (q.heap ? q.heap.t + (q.heap.back ?? 0) : 0), 0);
    expect(waste).toBeGreaterThan(0);
    expect(waste).toBeLessThanOrEqual(rock + (s.state.states.reduce((a, st) => a + (st.life?.colonies ?? []).reduce((x, c) => x + (c.gross?.made ?? 0), 0), 0)) * 4);
    expect(validateState(s.state)).toEqual([]);
  });
});
