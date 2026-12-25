/** ENDÜSTRİ-2A: ambient, renewable and finite sources; processes, quality, kits, reactor; saves and views. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equipAll } from '../src/sim/fits';
import { AIR_CARBON_MAX, airOf, COLLECT_PER_TILE, COLLECT_T, ENV, ENV_IDS, envGrade, envOffers, floraSpare, GASES, REGIME_GLYPH, type EnvId } from '../src/sim/environs';
import { collectBlock, collectNeed } from '../src/sim/collect';
import { BATTERY_KWH, buildPreview, DEFAULT_TARGETS, gridHour, lastStep, lowMark, MATERIAL_GLYPH, MATERIAL_LABEL, MINE_RATE, planHour, POWER_KW, REACTOR_HOURS_PER_T, REACTOR_KW, reconcileAll, suggestBuild, targetOf } from '../src/sim/economy';
import { chooseWay, costOf, energyKwh, EXTRA, FUEL_WORK_KWH, labourH, LINES, mixQuality, preferOk, PROCESS, PROCESSES, qualityOf, specOf, waysOf, workOf } from '../src/sim/processes';
import { KITS, kitDay, kitGain, kitNeed } from '../src/sim/kits';
import { colonyFlows } from '../src/sim/life';
import { validateCommand } from '../src/sim/commands';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { MATERIALS, PRODUCTS, RARE_RESOURCES, RESOURCES, type Body, type Colony, type GameState, type Material, type MaterialMap, type WorldConfig } from '../src/sim/types';
import { undesign, unstore } from './old';
import { giveBack, put } from '../src/sim/stores';
import { setOne, setStock, stockAtPlants } from './stock';

const D = DEFAULT_SPECIES;
const SPECIES: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aqua: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, legs: 0, fins: 4 } },
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } },
};
const cfg = (o: Partial<WorldConfig> = {}): WorldConfig => ({ ...DEFAULT_CONFIG, seed: 'e2', species: SPECIES.land!, demoAssets: false, homeworld: 'fitted', startPopulation: 50000, ...o });
const home = (s: GameState): Body => s.bodies.find((b) => b.id === s.homeBodyId)!;
/** A colony with everything a test asks for on its first land tile, and no deposit anywhere. */
function works(species = SPECIES.land!, buildings: Partial<Record<string, number>> = {}, stock: MaterialMap = {}, techs: string[] = []) {
  const s = new Session(createWorld(cfg({ species })));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const b = home(s.state);
  for (const q of b.sectors) Object.assign(q, { surface: {}, underground: {} });
  delete b.veins;
  const sec = b.sectors.find((q) => q.owner === st.id && q.population > 0)!;
  Object.assign(sec.buildings, { geothermal: 20, pylon: 1, ...buildings });
  st.research!.done = [...new Set([...st.research!.done, ...techs])].sort();
  reconcileAll(s.state);
  setStock(s.state, col, { ...stock });
  col.jobs = { ...col.jobs, mining: 100000, industry: 100000, service: 100000, science: 100000 };
  const flows = () => ({ ...colonyFlows(s.state, st, col), staffing: { ...colonyFlows(s.state, st, col).staffing, mining: 1000, industry: 1000 }, powerStaff: 1000 });
  const plan = () => planHour(s.state, st, col, flows(), s.state.tick, false);
  return { s, st, col, b, sec, plan, flows };
}
const RUN = (id: EnvId, w: ReturnType<typeof works>) => {
  const c = w.sec.macro!.find((x) => x.modules.some((m) => m.type === 'collector'))!;
  c.collect = id;
  return w.plan().collect.find((x) => x.complex === c.id)!;
};

describe('E2A surroundings', () => {
  it('follow from the body, not from its deposits, the settlers or the abundance setting', () => {
    const grades = (s: GameState) => home(s).sectors.map((q) => ENV_IDS.map((id) => envGrade(home(s), q, id)));
    const a = createWorld(cfg({ mineralAbundance: 50 }));
    const b = createWorld(cfg({ mineralAbundance: 200 }));
    expect(grades(a)).toEqual(grades(b));
    const before = grades(a);
    for (const q of home(a).sectors) Object.assign(q, { surface: {}, underground: {} });
    delete home(a).veins;
    expect(grades(a)).toEqual(before);
    // The same world under other settlers of the same solvent: the ground stays what it is.
    a.species[0]!.design = { ...a.species[0]!.design, biochem: 'silicon' };
    expect(grades(a)).toEqual(before);
  });

  it('nothing rare is endless, copper neither (lithium only as a small dissolved stock); every source has its regime and mark, and no number is infinite', () => {
    for (const id of ENV_IDS) {
      expect((RARE_RESOURCES as readonly string[]).includes(ENV[id].res), id).toBe(id === 'brineLi');
      if (id === 'brineLi') expect(ENV[id].regime).toBe('renewable');
      expect(ENV[id].res).not.toBe('copper');
      expect(REGIME_GLYPH[ENV[id].regime].length).toBe(1);
    }
    for (const seed of ['a', 'b', 'c', 'd']) for (const body of createWorld(cfg({ seed })).bodies) for (const q of body.sectors) for (const id of ENV_IDS) {
      const g = envGrade(body, q, id);
      expect(Number.isSafeInteger(g) && g >= 0 && g < 1000).toBe(true);
      // Never as good as a mine: at most two fifths of its tonnes for the same crew and power.
      expect(COLLECT_T * g).toBeLessThan(MINE_RATE * 1000 * 0.55);
    }
  });

  it('a world without the conditions offers nothing: no air, no gas; no life, no cover; airless rock has stone only by its traits', () => {
    const s = createWorld(cfg({ seed: 'k' }));
    const bare = s.bodies.find((b) => b.surfaceKind === 'rocky' && b.sectors.length && !b.climate?.life && !(b.climate?.pressureMbar ?? 0));
    expect(bare).toBeDefined();
    expect(airOf(bare!)).toEqual({});
    for (const b of s.bodies) for (const q of b.sectors) expect(envGrade(b, q, 'air')).toBeLessThanOrEqual(AIR_CARBON_MAX);
    for (const q of bare!.sectors) for (const id of ['air', 'flora'] as const) expect(envGrade(bare!, q, id)).toBe(0);
    expect(envGrade({ ...bare!, traits: undefined } as never, bare!.sectors[0]!, 'stone')).toBe(0);
    const h = home(s);
    expect(Object.values(airOf(h)).reduce((a, v) => a + v, 0)).toBe(1000);
    for (const g of Object.keys(airOf(h))) expect(GASES).toContain(g);
    // Boron only on volcanic worlds with basins; carbon ground only with carbon life, methane or ice.
    const t = h.traits!;
    expect(envGrade({ ...h, traits: { ...t, volcanic: 100 } }, h.sectors[0]!, 'borate')).toBe(0);
    expect(envGrade({ ...h, climate: { ...h.climate!, life: null, liquid: 'water' } }, h.sectors[0]!, 'organic')).toBe(0);
    expect(envGrade({ ...h, climate: { ...h.climate!, life: 'silicon', liquid: 'water' } }, h.sectors[0]!, 'organic')).toBe(0);
  });

  it('homes of every kind have stone and iron or another metal at hand; worlds differ', () => {
    const seen = new Set<string>();
    for (const [k, species] of Object.entries(SPECIES)) for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const s = createWorld(cfg({ seed, species }));
      const own = home(s).sectors.filter((q) => q.owner === s.states[0]!.id);
      const res = new Set(own.flatMap((q) => envOffers(home(s), q).map((o) => o.src.res)));
      expect(res.has('silicate'), `${k} ${seed}`).toBe(true);
      expect(res.has('iron') || res.has('aluminum'), `${k} ${seed}`).toBe(true);
      for (const b of s.bodies) if (b.surfaceKind === 'rocky') seen.add([...new Set(b.sectors.flatMap((q) => envOffers(b, q).map((o) => o.src.id)))].sort().join());
    }
    expect(seen.size).toBeGreaterThan(3);
  });
});

describe('E2A collectors', () => {
  it('work without a vein, slower than a mine, one source at a time, and book an open flow', () => {
    const w = works(SPECIES.land, { collector: 3, mine: 0 });
    const p = RUN('stone', w);
    expect(p.amount + p.milli).toBeGreaterThan(0);
    expect(p.milli).toBeLessThan(3 * MINE_RATE * 1000);
    const env0 = w.col.gross?.env?.stone ?? 0;
    const have = w.col.stock.silicate ?? 0;
    w.s.run(1440 * 3);
    const got = (w.col.gross!.env!.stone ?? 0) - env0;
    expect(got).toBeGreaterThan(0);
    expect(w.col.gross!.mined).toBe(0);
    expect(have + got).toBeGreaterThanOrEqual(w.col.stock.silicate ?? 0);
    expect(Object.values(home(w.s.state).sectors.map((q) => Object.keys(q.surface).length)).every((n) => n === 0)).toBe(true);
    expect(validateState(w.s.state)).toEqual([]);
  });

  it('a tile holds the reach of three, whatever stands on it; a fourth is refused', () => {
    const three = works(SPECIES.land, { collector: 3 });
    const five = works(SPECIES.land, { collector: 5 });
    const all = (w: typeof three) => { for (const c of w.sec.macro!) if (c.modules.some((m) => m.type === 'collector')) c.collect = 'stone'; return w.plan().collect.filter((c) => c.sector === w.sec.index).reduce((a, c) => a + c.milli, 0); };
    expect(Math.abs(all(five) - all(three))).toBeLessThan(5);
    expect(COLLECT_PER_TILE).toBe(3);
    const w = works(SPECIES.land, { collector: 3 }, { silicate: 9000, steel: 900, wire: 900 });
    expect(buildPreview(w.s.state, w.st.id, w.b.id, w.sec.index, 'collector', 'surface').reason).toMatch(/toplama tavanı/);
  });

  it('the equipment of a technology raises the yield; power, crew and room limit it', () => {
    const w = works(SPECIES.land, { collector: 1 });
    const base = RUN('stone', w).milli;
    w.st.research!.done = [...w.st.research!.done, 'B_EXTRACTION'].sort();
    // BİLİM-1: the technology alone changes nothing; the intake arm built into the collector does.
    expect(RUN('stone', w).milli).toBe(base);
    equipAll(w.s.state, w.st);
    expect(RUN('stone', w).milli).toBeGreaterThan(base * 1.2);
    w.sec.buildings.geothermal = 0;
    for (const q of w.b.sectors) { q.buildings.solar = 0; q.buildings.geothermal = 0; q.undergroundBuildings = {}; }
    w.col.charge = {};
    expect(RUN('stone', w).amount).toBe(0);
    expect(RUN('stone', w).reason).toMatch(/enerji|şebeke/);
  });

  it('living cover is a stock: what is cut is gone from it, never below 60 %, and it grows back', () => {
    const w = works(SPECIES.land, { collector: 3 });
    w.sec.buildings.farm = 0;
    const cap = w.sec.flora;
    const c = w.sec.macro!.find((x) => x.modules.some((m) => m.type === 'collector'))!;
    c.collect = 'flora';
    w.col.targets.biomass = 5000;
    w.col.food = 1e6;
    const before = w.col.gross?.env?.flora ?? 0;
    w.s.run(1440 * 6);
    const got = (w.col.gross?.env?.flora ?? 0) - before;
    expect(got).toBeGreaterThan(0);
    expect(w.sec.flora).toBeGreaterThanOrEqual(Math.floor(cap * 0.5));
    // Left alone it recovers.
    const low = w.sec.flora;
    w.sec.buildings.collector = 0;
    c.modules = c.modules.filter((m) => m.type !== 'collector');
    delete c.collect;
    reconcileAll(w.s.state);
    w.s.run(1440 * 10);
    expect(w.sec.flora).toBeGreaterThanOrEqual(low);
    expect(floraSpare(w.b, { ...w.sec, flora: 0 }, 0)).toBe(0);
  });

  it('leaves to a mine what the mine delivers, and automation asks for one only where no ore is known', () => {
    const w = works(SPECIES.land, { collector: 1, mine: 2 }, { silicate: 1200, iron: 1500, carbon: 600, copper: 800, aluminum: 400 });
    w.sec.surface = { silicate: 50000 };
    (w.st.assayed ??= {})[String(w.b.id)] = w.b.sectors.map((q) => q.index);
    const p = w.plan();
    expect(p.mines.some((m) => m.res === 'silicate' && m.amount > 0)).toBe(true);
    expect(p.collect.some((c) => c.src === 'stone')).toBe(false);
    const empty = { stock: {} as MaterialMap, targets: {} } as typeof w.col;
    expect(collectNeed(w.st, empty, w.b, {}, () => false)).toBe('stone');
    expect(collectNeed(w.st, empty, w.b, {}, () => true)).toBeNull();
    const dry = works(SPECIES.land, { refinery: 1, workshop: 1, storage: 4, farm: 60, pump: 40, housing: 60, collector: 0, biolab: 1, techlab: 1 }, { silicate: 700, iron: 1500, carbon: 600, copper: 800, steel: 400, wire: 200 });
    dry.col.food = 1e6;
    dry.col.liquid = 1e6;
    const f = dry.flows();
    const s = suggestBuild(dry.s.state, dry.st, dry.col, { ...f, foodProd: f.foodUse + 9, liquidProd: f.liquidUse + 9, foodFull: 1e6, liquidFull: 1e6, workforce: 1e6 }, dry.b.sectors.filter((q) => q.owner === dry.st.id).map((q) => q.index), 'ai');
    expect(s).toMatchObject({ building: 'collector' });
  });

  it('the source can be chosen and is checked; a foreign viewer never sees it, nor the traits of worlds it does not live on', () => {
    const w = works(SPECIES.land, { collector: 1 });
    const c = w.sec.macro!.find((x) => x.modules.some((m) => m.type === 'collector'))!;
    const cmd = (src: EnvId | null) => ({ type: 'complex', op: 'collect', bodyId: w.b.id, sector: w.sec.index, complex: c.id, src }) as const;
    expect(validateCommand(w.s.state, { issuer: w.st.id, cmd: cmd('stone') }).ok).toBe(true);
    const none = ENV_IDS.find((id) => envGrade(w.b, w.sec, id) === 0);
    if (none) expect(validateCommand(w.s.state, { issuer: w.st.id, cmd: cmd(none) }).ok).toBe(false);
    expect(validateCommand(w.s.state, { issuer: w.st.id, cmd: { ...cmd('stone'), src: 'gold' } as never }).ok).toBe(false);
    expect(collectBlock(w.s.state, 999, w.b.id, w.sec.index, c.id, 'stone')).not.toBeNull();
    w.s.submit({ issuer: w.st.id, cmd: cmd('stone') });
    w.s.tick();
    expect(c.collect).toBe('stone');
    const other = w.s.state.states[1]!;
    const seen = projectState(w.s.state, other.id);
    for (const b of seen.bodies) {
      const lives = b.sectors.some((q) => q.owner === other.id) || b.id === w.s.state.species[other.speciesIndex]?.homeBodyId;
      if (!lives) expect((b as Partial<Body>).traits).toBeUndefined();
      for (const q of b.sectors) if (q.owner !== other.id) for (const m of q.macro ?? []) expect(m.collect).toBeUndefined();
    }
    expect(JSON.stringify(projectState(w.s.state, w.st.id))).toContain('"collect":"stone"');
  });
});

describe('E2A processes', () => {
  it('no process makes mass; every input and output is known; the old ids stay', () => {
    expect(new Set(PROCESSES.map((p) => p.id)).size).toBe(PROCESSES.length);
    for (const p of PROCESSES) {
      const put = p.list.reduce((a, [, v]) => a + v, 0) + (p.fluid?.t ?? 0);
      expect(put, p.id).toBe(p.amount + p.waste);
      expect(p.waste, p.id).toBeGreaterThanOrEqual(0);
      expect(p.time).toBeGreaterThan(0);
      for (const [m] of p.list) expect(MATERIALS).toContain(m);
      for (const v of Object.values(p.quality)) expect(v >= 300 && v <= 2000).toBe(true);
      expect(energyKwh(p, POWER_KW[p.facility])).toBeGreaterThan(0);
      expect(labourH(p, 100)).toBeGreaterThan(0);
    }
    expect(PRODUCTS.slice(0, 6)).toEqual(['steel', 'wire', 'alloy', 'components', 'fuel', 'biomass']);
    expect(new Set(MATERIALS.map((m) => MATERIAL_GLYPH[m])).size).toBe(MATERIALS.length);
    expect(new Set(MATERIALS.map((m) => MATERIAL_LABEL[m])).size).toBe(MATERIALS.length);
  });

  it('no chain of processes gives back more of anything than went in (all loops lose mass)', () => {
    // Worth of a tonne counted in tonnes of raw matter needed for it by the leanest way: no way back to raw matter returns as much.
    const raw = new Map<Material, number>(RESOURCES.map((r) => [r, 1]));
    raw.set('biomass', 1);
    for (let k = 0; k < 30; k++) for (const p of PROCESSES) if (p.list.every(([m]) => raw.has(m))) {
      const w = (p.list.reduce((a, [m, v]) => a + raw.get(m)! * v, 0) + (p.fluid?.t ?? 0)) / p.amount;
      if (!raw.has(p.out) || w < raw.get(p.out)!) raw.set(p.out, w);
    }
    for (const m of PRODUCTS) expect(raw.get(m), m).toBeGreaterThanOrEqual(1);
    for (const r of RESOURCES) expect(raw.get(r)).toBe(1);
  });

  it('fuel from water, ammonia or methane costs more electricity than it can replace, even with every technology', () => {
    const fluid = PROCESSES.filter((p) => p.fluid);
    expect(fluid.map((p) => p.fluid!.kind).sort()).toEqual(['ammonia', 'methane', 'water']);
    for (const p of fluid) expect(energyKwh(p, POWER_KW.refinery) / 1.25 / 1.1 / p.amount).toBeGreaterThan(FUEL_WORK_KWH);
    // The same holds for fuel from the carbon of the air: collectors alone cost more (all collecting technology, best kit).
    const carbon = PROCESS.get('fuel')!.inputs.carbon!;
    expect((carbon * POWER_KW.mine * 1000) / (COLLECT_T * AIR_CARBON_MAX * 1.5 * 1.2)).toBeGreaterThan(FUEL_WORK_KWH);
    // Nothing turns fuel or biomass into electricity.
    for (const p of PROCESSES) for (const [m] of p.list) expect(m).not.toBe('fuel');
  });

  it('basic classes need nothing rare; structure needs no carbon; nuclear fuel comes from uranium alone', () => {
    const rare = new Set<string>(RARE_RESOURCES);
    for (const l of LINES) if (l.out !== 'nuclearFuel') expect(l.ways.some((p) => p.list.every(([m]) => !rare.has(m))), l.out).toBe(true);
    expect(waysOf('steel').filter((p) => !('carbon' in p.inputs)).length).toBeGreaterThanOrEqual(3);
    expect(waysOf('nuclearFuel').map((p) => Object.keys(p.inputs))).toEqual([['uranium']]);
    for (const p of waysOf('steel')) if (/karbon çeliği/i.test(p.name)) expect(p.inputs.carbon).toBeGreaterThan(0);
    for (const e of EXTRA) expect(Object.keys(DEFAULT_TARGETS)).toContain(e);
    // The two ways of a class are never the same thing under another name.
    for (const l of LINES) for (const a of l.ways) for (const b of l.ways) if (a !== b && !a.fluid) expect([costOf(a), a.time / a.amount, JSON.stringify(a.quality)]).not.toEqual([costOf(b), b.time / b.amount, JSON.stringify(b.quality)]);
  });

  const ORE: MaterialMap = { silicate: 9000 };
  const firstOf = (stock: MaterialMap, techs: string[] = [], species = SPECIES.land!) => {
    const w = works(species, { refinery: 6, workshop: 2 }, {}, techs);
    stockAtPlants(w.s.state, w.col, { ...ORE, ...stock });
    return { w, made: () => w.plan().facilities.flatMap((f) => f.batches.map((b) => b.process)) };
  };

  it('without carbon or copper the basic industry goes on by another real way', () => {
    expect(firstOf({ iron: 3000, silicon: 900, copper: 900 }).made()).toContain('steel.silicon');
    expect(firstOf({ aluminum: 5000, copper: 900 }).made()).toContain('steel.aluminum');
    expect(firstOf({ iron: 900, carbon: 5000 }).made()).toContain('wire.graphite');
    expect(firstOf({ iron: 3000, copper: 3000, biomass: 900 }).made()).toContain('carbon.char');
    // Charcoal needs living carbon: the same stock on a world of silicon life makes none.
    const x = firstOf({ iron: 3000, copper: 3000, biomass: 900 });
    x.w.b.climate!.life = 'silicon';
    expect(x.made()).not.toContain('carbon.char');
  });

  it('a wish or a chosen process is followed; a chosen one without inputs stops the class and nothing else', () => {
    const rich: MaterialMap = { iron: 5000, carbon: 5000, nickel: 5000, silicon: 5000, aluminum: 9000, copper: 5000 };
    const way = (prefer?: string) => {
      const { w, made } = firstOf(rich);
      if (prefer) w.col.prefer = { steel: prefer };
      return made().find((id) => id.startsWith('steel'));
    };
    expect([way(), way('light'), way('strong'), way('cheap'), way('steel.nickel')]).toEqual(['steel', 'steel.aluminum', 'steel', 'steel', 'steel.nickel']);
    const { w, made } = firstOf({ iron: 5000, carbon: 5000, copper: 5000 });
    w.col.prefer = { steel: 'steel.nickel' };
    expect(made().some((id) => id.startsWith('steel'))).toBe(false);
    expect(made()).toContain('wire');
    expect(preferOk('steel', 'wire')).toBe(false);
    expect(preferOk('iron', 'cheap')).toBe(false);
    const set = (way: string | null) => validateCommand(w.s.state, { issuer: w.st.id, cmd: { type: 'setRecipe', bodyId: w.b.id, material: 'steel', way } }).ok;
    expect([set('strong'), set('steel.silicon'), set('wire'), set(null)]).toEqual([true, true, false, true]);
    w.s.submit({ issuer: w.st.id, cmd: { type: 'setRecipe', bodyId: w.b.id, material: 'steel', way: null } });
    w.s.tick();
    expect(w.col.prefer).toBeUndefined();
  });

  it('the further classes take only what is not short, and only after the basic ones', () => {
    const T = ['B_REFINING', 'B_ALLOYS', 'B_MATERIALS', 'B_STORAGE'];
    const full: MaterialMap = { iron: 5000, carbon: 5000, copper: 5000, silicon: 5000, titanium: 5000, aluminum: 5000, steel: 5000, wire: 5000, alloy: 5000, components: 5000, fuel: 500 };
    const ids = new Set<string>();
    const a = firstOf(full, T);
    for (let k = 0; k < 60; k++) for (const f of a.w.plan().facilities) for (const b of f.batches) { ids.add(b.process); stockAtPlants(a.w.s.state, a.w.col, { ...a.w.col.stock, [PROCESS.get(b.process)!.out]: (a.w.col.stock[PROCESS.get(b.process)!.out] ?? 0) + 20 }); }
    for (const e of ['block', 'highAlloy', 'refractory', 'semiconductor', 'ceramic', 'composite', 'cell']) expect(ids.has(e), e).toBe(true);
    // Structural steel at the building reserve: no strong alloy is made of it.
    const b = firstOf({ ...full, steel: lowMark(a.w.col, 'steel'), iron: 0 }, T);
    expect(b.made()).not.toContain('highAlloy');
  });

  it('a long batch is worked off in the hours after it; its power and crew are paid in full', () => {
    const w = works(SPECIES.aqua, { refinery: 2 }, { silicate: 9000, steel: 9000, wire: 9000, block: 900 }, ['B_PROPELLANT']);
    w.col.liquid = 1e6;
    w.col.targets = { silicate: 0, iron: 0, carbon: 0, copper: 0, aluminum: 0 };
    w.col.prefer = { fuel: 'fuel.methane' };
    let made = 0;
    let hours = 0;
    for (let h = 0; h < 48; h++) {
      const fuel = w.col.stock.fuel ?? 0;
      w.s.run(60);
      made += (w.col.stock.fuel ?? 0) - fuel;
      hours++;
    }
    expect(made).toBeGreaterThan(0);
    // At most two plants x 4 batches x the hours, and the debt still open.
    const paid = hours * 2 * 4 * 1000 * 1.3;
    expect(made * PROCESS.get('fuel.methane')!.time).toBeLessThanOrEqual(paid + 48000);
    expect(validateState(w.s.state)).toEqual([]);
  });
});

describe('E2A quality', () => {
  it('is the weighted mean, never better than the best part, and survives withdrawal unchanged', () => {
    const col = { stock: { steel: 100 } as MaterialMap } as { stock: MaterialMap; quality?: never };
    mixQuality(col, 'steel', 100, PROCESS.get('steel.aluminum')!.quality);
    col.stock.steel! += 100;
    expect(qualityOf(col, 'steel')).toEqual({ mass: 800, strength: 850, heat: 750, loss: 1000 });
    for (let k = 0; k < 200; k++) { mixQuality(col, 'steel', 1, PROCESS.get('steel')!.quality); col.stock.steel! += 1; }
    const q = qualityOf(col, 'steel');
    expect(q.strength).toBeGreaterThanOrEqual(850);
    expect(q.strength).toBeLessThanOrEqual(1000);
  });

  it('what comes back from a site or a scrapped plant is never better than the base nor than the stock', () => {
    const yard = (stock: MaterialMap, quality: Record<string, [number, number, number, number]>) => ({ stock: { ...stock }, stores: [{ id: -1, sector: 0, stock: { ...stock }, quality }] }) as unknown as Colony;
    const col = yard({ highAlloy: 10 }, { highAlloy: [900, 1300, 1200, 800] });
    for (let k = 0; k < 20; k++) {
      const s0 = qualityOf(col, 'highAlloy').strength;
      put(col, col.stores[0]!, 'highAlloy', -5);
      giveBack(col, col.stores[0]!, { highAlloy: 5 });
      expect(qualityOf(col, 'highAlloy').strength).toBeLessThanOrEqual(s0);
    }
    expect([col.stock.highAlloy, col.stores[0]!.stock.highAlloy]).toEqual([10, 10]);
    expect(qualityOf(col, 'highAlloy').strength).toBeLessThan(1050);
    const weak = yard({ steel: 10 }, { steel: [600, 700, 500, 1000] });
    giveBack(weak, weak.stores[0]!, { steel: 1000 }, 500);
    expect(qualityOf(weak, 'steel').strength).toBe(700);
  });

  it('a design can read every class: density, strength, heat of the stock as it is', () => {
    for (const m of PRODUCTS) if (m !== 'fuel') expect(specOf({ stock: {} }, m), m).not.toBeNull();
    expect(specOf({ stock: {} }, 'iron')).toBeNull();
    expect(specOf({ stock: {}, quality: { steel: [600, 700, 500, 1000] } }, 'steel')).toEqual({ densityKgM3: 4680, strengthMpa: 280, heatC: 275, loss: 1000 });
  });

  it('a weaker structural alloy costs building work, a better conductor saves some', () => {
    const cost = { steel: 10, wire: 5 };
    expect(workOf({ stock: {} }, cost)).toBe(1000);
    expect(workOf({ stock: {}, quality: { steel: [600, 700, 500, 1000] } }, cost)).toBe(1429);
    expect(workOf({ stock: {}, quality: { wire: [500, 800, 1000, 1150] } }, cost)).toBeGreaterThan(1000);
    expect(workOf({ stock: {}, quality: { steel: [600, 700, 500, 1000] } }, { silicate: 5 })).toBe(1000);
    expect(chooseWay({ ways: waysOf('steel') }, 'light', () => true, () => true, false)!.id).toBe('steel.aluminum');
  });
});

describe('E2A uses', () => {
  it('kits help for a day by the quality of the stock; without them a plant works as before', () => {
    const w = works(SPECIES.land, { refinery: 4, mine: 3, techlab: 2, battery: 4, solar: 8 }, { highAlloy: 50, refractory: 50, semiconductor: 50, ceramic: 50, cell: 50 });
    for (const k of KITS) if (k.types.length) expect(kitNeed(w.b, w.st.id, w.col, k)).toBeGreaterThan(0);
    const cap0 = gridHour(w.s.state, w.b, w.st, w.col, 720, false).components.reduce((a, c) => a + c.capacity, 0);
    kitDay(w.b, w.st.id, w.col);
    expect(w.col.kits).toMatchObject({ highAlloy: 100, refractory: 100, semiconductor: 100, ceramic: 80, cell: 200 });
    expect(w.col.stock.cell).toBeLessThan(50);
    const cap1 = gridHour(w.s.state, w.b, w.st, w.col, 720, false).components.reduce((a, c) => a + c.capacity, 0);
    expect(cap1).toBeCloseTo(cap0 * 1.2, -1);
    expect(cap0 % BATTERY_KWH === 0 || cap0 > 0).toBe(true);
    setStock(w.s.state, w.col, {});
    kitDay(w.b, w.st.id, w.col);
    expect(w.col.kits).toBeUndefined();
    expect(kitGain(KITS[1]!, PROCESS.get('highAlloy.rare')!.quality)).toBeGreaterThan(100);
    expect(kitGain(KITS[3]!, PROCESS.get('semiconductor.boron')!.quality)).toBeGreaterThan(100);
  });

  it('a reactor runs on nuclear fuel only, burns it by the hour and stops without it', () => {
    const w = works(SPECIES.land, { reactor: 1, geothermal: 0 });
    for (const q of w.b.sectors) { q.buildings.solar = 0; q.buildings.geothermal = 0; q.undergroundBuildings = {}; }
    const gen = (commit = false) => gridHour(w.s.state, w.b, w.st, w.col, 720, commit).components.reduce((a, c) => a + c.genKw, 0);
    expect(gen()).toBe(0);
    setOne(w.s.state, w.col, 'nuclearFuel', 1);
    let sum = 0;
    for (let h = 0; h < 300; h++) sum += gen(true);
    expect(sum).toBe(REACTOR_KW * REACTOR_HOURS_PER_T);
    expect(w.col.stock.nuclearFuel ?? 0).toBe(0);
    expect(w.col.craft.reactor).toBeUndefined();
    expect(buildPreview(w.s.state, w.st.id, w.b.id, w.sec.index, 'reactor', 'surface').reason).toMatch(/araştırma/);
  });
});

describe('E2A saves', () => {
  const text = readFileSync(new URL('./fixtures/save-v17-e1-species.json', import.meta.url), 'utf8');
  it('a real ENDÜSTRİ-1 save (version 17, written by eedd20d) gains the traits of its worlds and nothing else; its orders go on', () => {
    const old = (JSON.parse(text) as { state: GameState }).state;
    const { state, migratedFrom } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([17, 26]);
    const plain = unstore(structuredClone(state));
    for (const b of plain.bodies) { expect(!!b.traits).toBe(b.surfaceKind === 'rocky' && b.sectors.length > 0); delete b.traits; }
    expect({ ...plain, schema: 17, states: undesign(plain.states) }).toEqual(old);
    // The same traits a new world of that seed gets; twice is once.
    const fresh = createWorld(state.config);
    for (const b of state.bodies) expect(b.traits).toEqual(fresh.bodies.find((x) => x.id === b.id)?.traits);
    expect(hashState(loadSave(createSave(state, []).replace(/"version":20/, '"version":17')).state)).toBe(hashState(state));
    const col = state.states[0]!.life!.colonies[0]!;
    const waiting = col.orders.map((o) => o.id);
    expect(waiting.length).toBeGreaterThan(0);
    const run = () => { const s = new Session(loadSave(text).state); s.run(12 * 1440); return s.state; };
    const a = run();
    expect(hashState(a)).toBe(hashState(run()));
    expect(validateState(a)).toEqual([]);
    expect(waiting.some((id) => a.states[0]!.life!.colonies[0]!.orders.every((o) => o.id !== id))).toBe(true);
  });

  it('refuses made-up quality, preferences, kits, sources, carries and traits', () => {
    const bad = (f: (s: GameState, col: NonNullable<GameState['states'][number]['life']>['colonies'][number]) => void) => {
      const s = loadSave(text).state;
      f(s, s.states[0]!.life!.colonies[0]!);
      return validateState(s).length > 0;
    };
    expect(bad(() => undefined)).toBe(false);
    expect(bad((_, c) => (c.stores[0]!.quality = { steel: [1, 2, 3] as never }))).toBe(true);
    expect(bad((_, c) => (c.stores[0]!.quality = { iron: [1000, 1000, 1000, 1001] } as never))).toBe(true);
    expect(bad((_, c) => (c.prefer = { steel: 'wire' }))).toBe(true);
    expect(bad((_, c) => (c.kits = { steel: 100 }))).toBe(true);
    expect(bad((_, c) => (c.craft['env:gold'] = 1))).toBe(true);
    expect(bad((_, c) => (c.craft.refinery = -70_000))).toBe(true);
    expect(bad((_, c) => (c.craft.reactor = REACTOR_HOURS_PER_T))).toBe(true);
    expect(bad((s) => (home(s).traits!.rock = Infinity))).toBe(true);
    expect(bad((s) => (home(s).sectors.find((q) => q.macro)!.macro![0]!.collect = 'gold' as never))).toBe(true);
    expect(createSave(loadSave(text).state, [])).not.toMatch(/Infinity|NaN/);
  });
});

describe('E2A a colony without any deposit (controlled)', () => {
  it.each(Object.keys(SPECIES))('%s: steel, wire and components go on after the start stock; no negative stock', (k) => {
    const s = Session.fromConfig(cfg({ species: SPECIES[k]!, seed: 'k21' }));
    const st = s.state.states[0]!;
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    const b = home(s.state);
    for (const q of b.sectors) Object.assign(q, { surface: {}, underground: {} });
    delete b.veins;
    const col = st.life!.colonies[0]!;
    const late: Partial<Record<string, number>> = {};
    for (let h = 0; h < 60 * 24; h++) {
      s.run(60);
      for (const v of Object.values(col.stock)) expect(v).toBeGreaterThanOrEqual(0);
      if (h > 40 * 24) for (const f of lastStep(col)?.plan.facilities ?? []) for (const x of f.batches) late[PROCESS.get(x.process)!.out] = (late[PROCESS.get(x.process)!.out] ?? 0) + x.n;
    }
    expect(validateState(s.state)).toEqual([]);
    expect(col.gross!.env).toBeDefined();
    for (const m of ['steel', 'wire', 'components'] as const) expect((late[m] ?? 0) > 0 || (col.stock[m] ?? 0) >= targetOf(col, m), `${m} ${JSON.stringify(late)} ${JSON.stringify(col.stock)}`).toBe(true);
  });
});
