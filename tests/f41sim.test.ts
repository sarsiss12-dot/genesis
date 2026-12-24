// F4.1-01..04 focused tests: food functions and start sizing (KI-0036), small-colony
// workforce and AI progress, liquid/gas tanks and fuel registry, zone templates and overlays.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { canRanch, colonyFlows, DAY_TICKS, foodBuildingName, foodFunction, pastureCapacity, RANCH_CARRY, ranchGain, ranchUnits, targetJobs, DEFAULT_LABOR } from '../src/sim/life';
import { validateCommand, type Envelope } from '../src/sim/commands';
import { buildPreview, suggestBuild } from '../src/sim/economy';
import { isLiquidSector } from '../src/sim/biosphere';
import type { GameState, JobMap, LaborPolicy, Sector } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';
import { testConfig } from './helpers';
import { setStock } from './stock';

const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
export const COAST = sp({ name: 'Kıyı', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } });
const HERB = sp({ name: 'Ot', diet: 'herbivore' });
const game = (d: SpeciesDesign = sp(), pop = 50000, seed = 'f40') => Session.fromConfig(testConfig({ seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
const run = (s: Session, ticks: number) => {
  const ev: TickEvent[] = [];
  for (let i = 0; i < ticks; i++) ev.push(...s.tick());
  return ev;
};
const popOf = (s: GameState, id: number) => s.bodies.reduce((a, b) => a + b.sectors.reduce((c, x) => c + (x.owner === id ? x.population : 0), 0), 0);
const me = (s: GameState) => s.states[0]!;
const myCol = (s: GameState) => me(s).life!.colonies[0]!;
const homeOf = (s: GameState) => s.bodies.find((b) => b.id === myCol(s).bodyId)!;
const owned = (s: GameState) => homeOf(s).sectors.filter((x) => x.owner === me(s).id);
const count = (s: GameState, b: 'farm' | 'ranch' | 'tank') => owned(s).reduce((a, x) => a + (x.buildings[b] ?? 0), 0);
const env = (s: GameState, cmd: Envelope['cmd']): Envelope => ({ issuer: me(s).id, cmd });

describe('food functions and closed husbandry (F4.1-01)', () => {
  it('ranches: meat eaters only, diminishing returns past the carrying capacity, context names', () => {
    expect(canRanch(COAST)).toBe(true);
    expect(canRanch(HERB)).toBe(false);
    expect(canRanch(sp({ metabolism: 'phototroph' }))).toBe(false);
    expect(ranchUnits(RANCH_CARRY) - ranchUnits(RANCH_CARRY - 1)).toBe(1000);
    expect(ranchUnits(RANCH_CARRY + 1) - ranchUnits(RANCH_CARRY)).toBe(500);
    expect(ranchUnits(3 * RANCH_CARRY + 1) - ranchUnits(3 * RANCH_CARRY)).toBe(0);
    const s = game(COAST, 500000, 'f40-s');
    const home = homeOf(s.state);
    const land = owned(s.state).find((x) => !isLiquidSector(home, x))!;
    const sea = owned(s.state).find((x) => isLiquidSector(home, x));
    expect(foodFunction(COAST, home, land, 'farm')).toBe('pasture');
    expect(foodFunction(COAST, home, land, 'ranch')).toBe('closedHusbandry');
    expect(foodBuildingName(COAST, home, land, 'ranch')).toBe('kapalı sürü ağılı');
    if (sea) {
      expect(foodFunction(COAST, home, sea, 'farm')).toBe('aquaculture');
      expect(foodBuildingName(COAST, home, sea, 'ranch')).toBe('kapalı yetiştirme havuzu');
    }
    expect(foodBuildingName(sp({ metabolism: 'phototroph', diet: null }), home, land, 'farm')).toBe('ışık bahçesi');
    // A land pasture has a finite sustainable size; a sea sector has none.
    expect(pastureCapacity(COAST, home, land)).toBeGreaterThan(0);
    expect(pastureCapacity(COAST, home, land)).toBeLessThan(200);
    if (sea) expect(pastureCapacity(COAST, home, sea)).toBe(Number.MAX_SAFE_INTEGER);
    // Herbivores are refused with the reason; meat eaters get a preview with inputs.
    const h = game(HERB, 50000);
    const hs = owned(h.state)[0]!;
    const ph = buildPreview(h.state, me(h.state).id, homeOf(h.state).id, hs.index, 'ranch');
    expect(ph.ok).toBe(false);
    expect(ph.reason).toContain('etçil/hepçil');
    const pc = buildPreview(s.state, me(s.state).id, home.id, land.index, 'ranch');
    expect(pc.effect).toContain('yaşam sıvısı/sa');
    expect(ranchGain(COAST, { ...land, buildings: {} } as Sector)).toBeGreaterThan(0);
  });

  it('ranches have real inputs: food workers, life liquid and heavier upkeep', () => {
    const s = game(COAST, 50000, 'f40-s');
    const col = myCol(s.state);
    const f0 = colonyFlows(s.state, me(s.state), col);
    const land = owned(s.state).find((x) => !isLiquidSector(homeOf(s.state), x))!;
    land.buildings.ranch = (land.buildings.ranch ?? 0) + 2;
    const f1 = colonyFlows(s.state, me(s.state), col);
    expect(f1.demand.food - f0.demand.food).toBe(600);
    expect(f1.liquidUse - f0.liquidUse).toBe(24);
    expect(f1.upkeep).toBeGreaterThan(f0.upkeep);
  });

  it('KI-0036: 500k boron-ammonia amphibious carnivore on f40-s has no start-caused die-off (30 days, unmanaged)', () => {
    const s = game(COAST, 500000, 'f40-s');
    const id = me(s.state).id;
    // Pastures stop at their sustainable size and the rest is closed husbandry.
    const home = homeOf(s.state);
    for (const x of owned(s.state)) if (!isLiquidSector(home, x)) expect(x.buildings.farm ?? 0).toBeLessThanOrEqual(pastureCapacity(COAST, home, { ...x, buildings: { ...x.buildings, farm: 0 } }));
    // KOMPLEKS-1: the start claims land instead of overfilling it, so pastures alone may do.
    expect(count(s.state, 'farm') + count(s.state, 'ranch')).toBeGreaterThan(0);
    const ev = run(s, 30 * DAY_TICKS);
    expect(ev.filter((e) => e.type === 'shortage' && e.stateId === id)).toHaveLength(0);
    expect(popOf(s.state, id)).toBeGreaterThanOrEqual(500000);
    const f = colonyFlows(s.state, me(s.state), myCol(s.state));
    expect(f.foodProd).toBeGreaterThanOrEqual(f.foodUse);
  });

  it('start food buildings scale with the population (3k / 50k / 500k) and stay near the need', () => {
    for (const [pop, d] of [[3000, COAST], [50000, COAST], [500000, COAST], [50000, sp()], [500000, HERB]] as const) {
      const s = game(d, pop, 'f40-s');
      const f = colonyFlows(s.state, me(s.state), myCol(s.state));
      expect(f.foodProd, `${pop} prod`).toBeGreaterThanOrEqual(f.foodUse);
      // At most ~1.5x the use (KOMPLEKS-1: whole modules). 3k: one farm feeds ~1400 people and KOMPLEKS-1 builds them two to a module (up to ~2x).
      expect(f.foodProd * 1000, `${pop} overshoot`).toBeLessThan(f.foodUse * (pop <= 3000 ? 2100 : 1500));
    }
  });
});

describe('small population workforce and AI progress (F4.1-02)', () => {
  it('auto allocation: life-safety minimum, then crew and industry; capped farm workers; no worker counted twice', () => {
    const demand: JobMap = { food: 1000, service: 500, mining: 200, industry: 260, build: 515, science: 0 };
    const t = targetJobs(DEFAULT_LABOR as LaborPolicy, 1800, demand, false, { coreFood: 1000, coreCap: 700, upkeep: 315 });
    expect(t.jobs.food).toBe(700);
    expect(t.jobs.build).toBeGreaterThanOrEqual(315);
    expect(t.jobs.service).toBeGreaterThanOrEqual(250);
    expect(t.jobs.industry).toBeGreaterThan(0);
    expect(t.jobs.food + t.jobs.industry + t.jobs.build + t.jobs.service).toBeLessThanOrEqual(1800);
    // A critical shortage ignores the cap: farms and pumps get every worker they want.
    expect(targetJobs(DEFAULT_LABOR as LaborPolicy, 1800, demand, true, { coreFood: 1000, coreCap: 700, upkeep: 315 }).jobs.food).toBe(1000);
    // Temporary priority: industry before the construction crew and the rest of the services.
    const b = targetJobs(DEFAULT_LABOR as LaborPolicy, 1500, demand, false, { coreFood: 1000, coreCap: 700, upkeep: 315, boost: 'industry' });
    expect(b.jobs.industry).toBe(Math.min(460, 1500 - 700 - 315 - 250));
    expect(b.notes.join(' ')).toContain('geçici öncelik');
  });

  it('3k colonies staff industry under the same rules (carnivore, omnivore)', () => {
    for (const d of [COAST, sp()]) {
      const s = game(d, 3000, 'f40-s');
      run(s, 2 * DAY_TICKS);
      const f = colonyFlows(s.state, me(s.state), myCol(s.state));
      const j = myCol(s.state).jobs;
      expect(j.food + j.industry + j.build + j.service).toBeLessThanOrEqual(f.workforce);
      expect(j.industry, d.name).toBeGreaterThan(0);
      expect(f.foodProd).toBeGreaterThanOrEqual(f.foodUse);
    }
  });

  it('3k AI colonies reach real refining: refinery on the grid, steel and wire made (60 days, no bonus)', () => {
    for (const d of [COAST, sp()]) {
      const s = game(d, 3000, 'f40-s');
      s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: me(s.state).id, controller: 'ai' } });
      const ev = run(s, 60 * DAY_TICKS);
      expect(owned(s.state).reduce((a, x) => a + (x.buildings.refinery ?? 0), 0), d.name).toBeGreaterThan(0);
      const stock = myCol(s.state).stock;
      expect((stock.wire ?? 0) + (stock.components ?? 0), d.name).toBeGreaterThan(60 + 60);
      expect(ev.filter((e) => e.type === 'shortage' && e.stateId === me(s.state).id)).toHaveLength(0);
      expect(myCol(s.state).labor.mode).toBe('auto');
    }
  });

  it('boostLabor: validated, applied for the given hours, then expires; saved with the colony', () => {
    const s = game(COAST, 3000, 'f40-s');
    const body = myCol(s.state).bodyId;
    expect(validateCommand(s.state, env(s.state, { type: 'boostLabor', bodyId: body, job: 'industry', hours: 0 })).ok).toBe(false);
    expect(validateCommand(s.state, env(s.state, { type: 'boostLabor', bodyId: body, job: 'industry', hours: 999 })).ok).toBe(false);
    expect(validateCommand(s.state, { issuer: 'host', cmd: { type: 'boostLabor', bodyId: body, job: 'industry', hours: 2 } }).ok).toBe(false);
    expect(validateCommand(s.state, env(s.state, { type: 'boostLabor', bodyId: body, job: 'mining2' as never, hours: 2 })).ok).toBe(false);
    s.submit(env(s.state, { type: 'boostLabor', bodyId: body, job: 'industry', hours: 2 }));
    s.tick();
    expect(myCol(s.state).labor.boost?.job).toBe('industry');
    expect(colonyFlows(s.state, me(s.state), myCol(s.state)).laborNotes.join(' ')).toContain('geçici öncelik');
    run(s, 2 * 60 + 1);
    expect(colonyFlows(s.state, me(s.state), myCol(s.state)).laborNotes.join(' ')).not.toContain('geçici öncelik');
    s.submit(env(s.state, { type: 'boostLabor', bodyId: body, job: null, hours: 1 }));
    s.tick();
    expect(myCol(s.state).labor.boost).toBeUndefined();
  });

  it('the AI closes a food gap with the same build commands (farm or ranch by marginal yield)', () => {
    const s = game(COAST, 50000, 'f40-s');
    const id = me(s.state).id;
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: id, controller: 'ai' } });
    // Lose a third of the food buildings (as after a disaster).
    for (const x of owned(s.state)) {
      if (x.buildings.farm) x.buildings.farm = Math.floor((x.buildings.farm * 2) / 3);
      if (x.buildings.ranch) x.buildings.ranch = Math.floor((x.buildings.ranch * 2) / 3);
    }
    const before = count(s.state, 'farm') + count(s.state, 'ranch');
    const f0 = colonyFlows(s.state, me(s.state), myCol(s.state));
    expect(f0.foodProd).toBeLessThan(f0.foodUse);
    const sug = suggestBuild(s.state, me(s.state), myCol(s.state), f0, owned(s.state).map((x) => x.index), 'ai');
    expect('building' in sug && ['farm', 'ranch'].includes(sug.building)).toBe(true);
    run(s, 12 * DAY_TICKS);
    expect(count(s.state, 'farm') + count(s.state, 'ranch')).toBeGreaterThan(before);
    const f = colonyFlows(s.state, me(s.state), myCol(s.state));
    expect(f.foodProd).toBeGreaterThanOrEqual(f.foodUse);
    expect(popOf(s.state, id)).toBeGreaterThan(45000);
  });
});

import { readFileSync } from 'node:fs';
import { loadSave, createSave, SAVE_VERSION } from '../src/persist/save';
import { waysOf } from '../src/sim/processes';
import { FLUID_SPEC, fluidLedger, PROFILE_PERMILLE, TANK_T, tankProfile, phaseAt } from '../src/sim/fluids';
import { templatePreview, POWER_WARN_OFF, POWER_WARN_ON, POWER_WARN_QUIET_TICKS } from '../src/sim/economy';
import { CAP_DAYS_BASE } from '../src/sim/life';

describe('liquid/gas stocks and tanks (F4.1-03)', () => {
  it('fluid registry: own ids, phases and tank profiles by temperature; fuel recipes are locked', () => {
    expect(tankProfile('water', 300)).toBe('ambient');
    expect(tankProfile('water', 250)).toBe('heated');
    expect(tankProfile('ammonia', 300)).toBe('pressurized');
    expect(tankProfile('methane', 300)).toBe('cryogenic');
    expect(phaseAt('methane', 300)).toBe('gas');
    expect(PROFILE_PERMILLE.cryogenic).toBeLessThan(PROFILE_PERMILLE.ambient);
    expect(FLUID_SPEC.water.fuel).toBe(false);
    // ENDÜSTRİ-2: the registry of planned fuel recipes became real processes; all of them still wait for the fuel technology.
    expect(waysOf('fuel').length).toBeGreaterThan(0);
    for (const p of waysOf('fuel')) expect(p.tech).toBe('B_PROPELLANT');
  });

  it('solid depots and tanks have separate capacities; damage shrinks tanks and overflow is reported', () => {
    const s = game(COAST, 50000, 'f40-s');
    const st = me(s.state);
    const col = myCol(s.state);
    const home = homeOf(s.state);
    const f0 = colonyFlows(s.state, st, col);
    const tankSec = owned(s.state).find((x) => (x.buildings.tank ?? 0) > 0)!;
    expect(tankSec).toBeDefined();
    const per = Math.floor((TANK_T * PROFILE_PERMILLE[tankProfile('ammonia', home.climate!.tempK)]) / 1000);
    expect(f0.liquidCap).toBe(f0.liquidUse * 24 * CAP_DAYS_BASE + count(s.state, 'tank') * per);
    // A storage building adds food days and solid tonnes, no liquid.
    tankSec.buildings.storage = (tankSec.buildings.storage ?? 0) + 3;
    const f1 = colonyFlows(s.state, st, col);
    expect(f1.liquidCap).toBe(f0.liquidCap);
    expect(f1.foodCap).toBeGreaterThan(f0.foodCap);
    // Damage: capacity falls, the note says so, the ledger reports the loss.
    tankSec.damage = 500;
    const f2 = colonyFlows(s.state, st, col);
    expect(f2.liquidCap).toBeLessThan(f1.liquidCap);
    expect(f2.liquidNotes.join(' ')).toContain('tank hasarı');
    const led = fluidLedger(home, st.id, col, COAST.solvent, f2);
    expect(led.tankLostT).toBeGreaterThan(0);
    expect(led.phase).toBe(phaseAt('ammonia', home.climate!.tempK));
    run(s, 2 * 60);
    expect(col.liquid).toBeLessThanOrEqual(colonyFlows(s.state, st, col).liquidCap);
  });

  it('one physical stock: life reserve first, fuel only from the rest; never above the stock', () => {
    const s = game(COAST, 50000, 'f40-s');
    const st = me(s.state);
    const col = myCol(s.state);
    const home = homeOf(s.state);
    const body = col.bodyId;
    expect(validateCommand(s.state, env(s.state, { type: 'setFuelReserve', bodyId: body, amount: -1 })).ok).toBe(false);
    s.submit(env(s.state, { type: 'setFuelReserve', bodyId: body, amount: 10_000_000 }));
    s.tick();
    expect(col.fuelReserve).toBe(10_000_000);
    const led = fluidLedger(home, st.id, col, COAST.solvent, colonyFlows(s.state, st, col));
    expect(led.reservedLife + led.reservedFuel + led.free).toBe(led.physical);
    expect(led.reservedLife + led.reservedFuel).toBeLessThanOrEqual(led.physical);
    expect(led.reservedFuel).toBe(led.physical - led.reservedLife);
    // Water is no fuel: the reservation is refused.
    const w = game(sp(), 50000);
    expect(validateCommand(w.state, env(w.state, { type: 'setFuelReserve', bodyId: myCol(w.state).bodyId, amount: 10 })).ok).toBe(false);
  });

  it('a real F4.0 v7 save migrates: storage liquid days become tanks, no stored liquid lost, game continues', () => {
    const text = readFileSync('tests/fixtures/save-v7-f40-species.json', 'utf8');
    const exp = JSON.parse(readFileSync('tests/fixtures/save-v7-f40-species.expected.json', 'utf8')) as { savedTick: number; colonies: { bodyId: number; liquid: number; liquidCap: number }[] };
    const { state, migratedFrom } = loadSave(text);
    expect(migratedFrom).toBe(7);
    expect(state.schema).toBe(23);
    expect(state.tick).toBe(exp.savedTick);
    const st = state.states[0]!;
    for (const c of exp.colonies) {
      const col = st.life!.colonies.find((x) => x.bodyId === c.bodyId)!;
      expect(col.liquid).toBe(c.liquid);
      expect(colonyFlows(state, st, col).liquidCap).toBeGreaterThanOrEqual(c.liquidCap);
    }
    const s = new Session(state);
    run(s, DAY_TICKS);
    const again = loadSave(createSave(s.state, s.log));
    expect(again.migratedFrom).toBe(SAVE_VERSION);
  });
});

describe('zone templates and energy warnings (F4.1-04)', () => {
  it('save a zone as a template, preview area/permission/stock, apply elsewhere, delete', () => {
    const s = game(sp(), 50000);
    const st = me(s.state);
    const col = myCol(s.state);
    const home = homeOf(s.state);
    const mine = owned(s.state).map((x) => x.index);
    s.submit(env(s.state, { type: 'zone', bodyId: home.id, op: 'add', from: mine[0]!, to: mine[0]!, kind: 'mixed', plan: { storage: 1 } }));
    s.tick();
    const z = col.zones[0]!;
    s.submit(env(s.state, { type: 'zoneTemplate', op: 'save', bodyId: home.id, zoneId: z.id, name: 'Depo hücresi' }));
    s.tick();
    const tpl = st.life!.templates![0]!;
    expect(tpl.span).toBe(1);
    expect(tpl.plan).toEqual({ storage: 1 });
    // Overlap and foreign ground are refused with reasons.
    expect(templatePreview(s.state, st.id, home.id, tpl, mine[0]!).reason).toContain('çakışıyor');
    const foreign = home.sectors.find((x) => x.owner !== st.id)!;
    expect(templatePreview(s.state, st.id, home.id, tpl, foreign.index).reason).toContain('yetki');
    // Not enough materials: refused before anything is placed.
    const saved = { ...col.stock };
    setStock(s.state, col, {});
    expect(templatePreview(s.state, st.id, home.id, tpl, mine[1]!).reason).toContain('malzeme yetersiz');
    setStock(s.state, col, saved);
    const p = templatePreview(s.state, st.id, home.id, tpl, mine[1]!);
    expect(p.ok, p.reason ?? '').toBe(true);
    expect(p.cost.silicate).toBeGreaterThan(0);
    s.submit(env(s.state, { type: 'zoneTemplate', op: 'apply', bodyId: home.id, templateId: tpl.id, from: mine[1]! }));
    s.tick();
    expect(col.zones).toHaveLength(2);
    expect(col.zones[1]!.plan).toEqual({ storage: 1 });
    expect(validateCommand(s.state, env(s.state, { type: 'zoneTemplate', op: 'apply', bodyId: home.id, templateId: 999999, from: 0 })).ok).toBe(false);
    s.submit(env(s.state, { type: 'zoneTemplate', op: 'delete', templateId: tpl.id }));
    s.tick();
    expect(st.life!.templates).toBeUndefined();
    expect(loadSave(createSave(s.state, s.log)).state.states[0]!.life!.templates).toBeUndefined();
  });

  it('energy warning: one grouped event on, none while short, one off after recovery (hysteresis)', () => {
    expect(POWER_WARN_ON).toBeLessThan(POWER_WARN_OFF);
    const s = game(sp(), 50000);
    const col = myCol(s.state);
    // F5.0-01: the start grid has charged batteries (KI-0038); the outage removes them too.
    const gens = owned(s.state).filter((x) => (x.buildings.solar ?? 0) + (x.buildings.geothermal ?? 0) + (x.buildings.battery ?? 0) > 0);
    const saved = gens.map((x) => ({ ...x.buildings }));
    const charge = { ...col.charge };
    for (const x of gens) {
      delete x.buildings.solar;
      delete x.buildings.geothermal;
      delete x.buildings.battery;
    }
    col.charge = {};
    const ev1 = run(s, 3 * 60).filter((e) => e.type === 'powerWarning' && e.stateId === me(s.state).id);
    expect(ev1, JSON.stringify(ev1)).toHaveLength(1);
    expect(ev1[0]!.type === 'powerWarning' && ev1[0]!.on).toBe(true);
    expect(col.powerAlert).toBe(true);
    gens.forEach((x, i) => Object.assign(x.buildings, saved[i]));
    col.charge = charge;
    // Recovery: run hour by hour until the warning clears (at most a day).
    const ev2: TickEvent[] = [];
    for (let h = 0; h < 24 && !ev2.some((e) => e.type === 'powerWarning' && !e.on); h++) ev2.push(...run(s, 60).filter((e) => e.type === 'powerWarning' && e.stateId === me(s.state).id));
    expect(ev2.filter((e) => e.type === 'powerWarning' && !e.on).length).toBeGreaterThanOrEqual(1);
    expect(ev2.length).toBeLessThanOrEqual(4);
    // quiet period: a shortage returning within a day of the last clear raises the alert silently
    expect(col.powerAlert).toBeUndefined();
    expect(POWER_WARN_QUIET_TICKS).toBe(DAY_TICKS);
    for (const x of gens) {
      delete x.buildings.solar;
      delete x.buildings.geothermal;
      delete x.buildings.battery;
    }
    col.charge = {};
    const ev3 = run(s, 60).filter((e) => e.type === 'powerWarning' && e.stateId === me(s.state).id);
    expect(col.powerAlert).toBe(true);
    expect(ev3.filter((e) => e.type === 'powerWarning' && e.on)).toHaveLength(0);
    expect(loadSave(createSave(s.state, s.log)).state.states[0]!.life!.colonies[0]!.powerAlertOff).toBe(col.powerAlertOff);
  });
});
