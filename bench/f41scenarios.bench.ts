// F4.1/HUD.1-05 scenarios (Node, deterministic): numbers for docs/reports/F4.1-HUD.1.md.
// Run: npx vitest run --config bench/vitest.config.ts bench/f41scenarios.bench.ts
//  M1  4 chemistries x 3k/50k/500k, 30 days, the player's state under the AI controller.
//  M2  KI-0036: 500k boron-ammonia amphibious carnivore, 120 days, 3 seeds, AI vs unmanaged.
//  M3  3k colony, 120 days, two species x two seeds, AI vs unmanaged (first production time).
//  M4  playable flow by commands: food -> mine -> refinery -> tank -> storage -> zone automation ->
//      template -> energy outage warning -> save/reload/continue equality.
//  M5  replay equality with the AI controller (new commands included).
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session, hashState, replay } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { colonyFlows } from '../src/sim/life';
import { planHour, scienceRate } from '../src/sim/economy';
import { RESEARCH_PARALLEL, researchedCount, suggestResearch } from '../src/sim/research';
import { fluidLedger } from '../src/sim/fluids';
import { createSave, loadSave } from '../src/persist/save';
import { PRODUCTS, type BuildingType, type GameState, type PoliticalState } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';
import { designs, exploreTarget, facilities, produceBlock, rangeAdvice, VEHICLE_TECH } from '../src/sim/vehicles';
import { hasTech } from '../src/sim/research';

/** F6.3-02: why a state ended without vehicles (first blocking step). */
function noVehicleWhy(s: GameState, st: PoliticalState): string {
  if (!st.vehicles || !st.research) return 'araç defteri yok';
  if (!hasTech(st, VEHICLE_TECH)) return `teknoloji yok (${VEHICLE_TECH} araştırılmadı)`;
  const bp = designs(st.vehicles).find((b) => b.role === 'scout');
  if (!bp) return 'geçerli keşif taslağı yok';
  const col = st.life!.colonies[0]!;
  const body = s.bodies.find((b) => b.id === col.bodyId)!;
  if (!facilities(body, st.id, st.vehicles.style, bp.cls).length) return `tesis yok (${bp.cls} için atölye/biyolab)${col.orders.length ? ` · kuyrukta ${col.orders.length} sipariş` : ''}`;
  if (col.vehicleOrders?.length) return `üretimde (${col.vehicleOrders.length} sipariş)`;
  return produceBlock(s, st, col, bp) ?? 'üretim emri verilmedi';
}

const DAY = 1440;
const sp = (over: Partial<SpeciesDesign>): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'S', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const COAST = sp({ name: 'Kıyı', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } });
const SPECIES: [string, SpeciesDesign][] = [
  ['karbon-su kara hepçil', sp({ name: 'Kara' })],
  ['silisyum-metan sucul otçul', sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } })],
  ['bor-amonyak amfibik etçil', COAST],
  ['hibrit-formamid yeraltı kemotrof', sp({ name: 'Derin', biochem: 'carbonSilicon', solvent: 'formamide', habitat: 'subterranean', metabolism: 'chemotroph', diet: null })],
];
const world = (d: SpeciesDesign, pop: number, seed = 'f40-s', vehicleStyle?: 'mechanical' | 'biological') =>
  Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop, ...(vehicleStyle ? { vehicleStyle } : {}) });
const popOf = (s: GameState, st: PoliticalState) => s.bodies.reduce((a, b) => a + b.sectors.reduce((c, x) => c + (x.owner === st.id ? x.population : 0), 0), 0);
const blds = (s: GameState, st: PoliticalState) => {
  const out: Partial<Record<BuildingType, number>> = {};
  for (const b of s.bodies) for (const x of b.sectors) if (x.owner === st.id) for (const [k, v] of Object.entries(x.buildings) as [BuildingType, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
};
const products = (st: PoliticalState) => st.life!.colonies.reduce((a, c) => a + PRODUCTS.reduce((q, m) => q + (c.stock[m] ?? 0), 0), 0);

/** player: no controller, but the suggested research is started every hour and no laboratory is ever built (F5.1-05). */
function runCase(d: SpeciesDesign, popN: number, days: number, ai: boolean, seed?: string, player = false, vehicleStyle?: 'mechanical' | 'biological') {
  const s = world(d, popN, seed, vehicleStyle);
  const st = s.state.states[0]!;
  if (ai) s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const learnedAt: Record<string, number> = {};
  let firstObservatoryH: number | null = null;
  const p0 = popOf(s.state, st);
  const b0 = blds(s.state, st);
  const prod0 = products(st);
  const t0tick = s.state.tick;
  const startList = st.research ? [...st.research.done] : null;
  const startDone = startList?.length;
  const order: string[] = [];
  let minPop = p0;
  let firstProductionH: number | null = null;
  let firstOrderH: number | null = null;
  const ev: TickEvent[] = [];
  // F6.2-03: exploration/supply metrics (known and assayed sectors of the home body, refuel trips, stuck vehicle-hours).
  const homeId = st.life!.colonies[0]!.bodyId;
  const knownOf = () => st.known?.[String(homeId)]?.length ?? 0;
  const assayOf = () => st.assayed?.[String(homeId)]?.length ?? 0;
  const known0 = knownOf();
  const assay0 = assayOf();
  let refuels = 0;
  let stuckH = 0;
  // KOMPLEKS-2: of these, hours really stranded on the way (the rest waits for supply at an own dock).
  let strandedH = 0;
  const lastTask = new Map<number, string>();
  const t0 = performance.now();
  for (let h = 1; h <= days * 24; h++) {
    if (player && st.research) {
      const rs = st.research;
      const sug = suggestResearch(rs, rs.focus, scienceRate(s.state, st));
      if (sug && rs.projects.length < RESEARCH_PARALLEL) s.submit({ issuer: st.id, cmd: { type: 'research', op: 'start', tech: sug.id } });
    }
    const e = s.run(60);
    for (const x of e)
      if (x.type === 'researchDone' && x.stateId === st.id) {
        order.push(x.tech);
        learnedAt[x.tech] = h;
      }
    if (firstObservatoryH === null && (blds(s.state, st).observatory ?? 0) > 0) firstObservatoryH = h;
    ev.push(...e.filter((x) => 'stateId' in x && x.stateId === st.id && (x.type === 'shortage' || x.type === 'orderDone' || x.type === 'lifeCrisis' || x.type === 'powerWarning')));
    if (firstOrderH === null && e.some((x) => x.type === 'orderDone' && x.stateId === st.id)) firstOrderH = h;
    if (firstProductionH === null && products(st) > prod0) firstProductionH = h;
    if (h % 24 === 0) minPop = Math.min(minPop, popOf(s.state, st));
    for (const u of s.state.units) {
      if (u.kind !== 'vehicle' || u.owner !== st.id || !u.vehicle) continue;
      const k = u.vehicle.task.kind;
      if (k === 'refuel' && lastTask.get(u.id) !== 'refuel') refuels++;
      lastTask.set(u.id, k);
      if (u.status === 'stalled' || (k !== 'idle' && u.status !== 'moving' && u.vehicle.warn)) stuckH++;
      if (u.status === 'stalled') strandedH++;
    }
  }
  const ms = performance.now() - t0;
  const col = st.life!.colonies[0]!;
  const f = colonyFlows(s.state, st, col);
  const plan = planHour(s.state, st, col, f, s.state.lifeNext, false);
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const led = fluidLedger(body, st.id, col, s.state.species[st.speciesIndex]!.design.solvent, f);
  const b1 = blds(s.state, st);
  const built: Record<string, number> = {};
  for (const [k, v] of Object.entries(b1)) if ((v ?? 0) !== (b0[k as BuildingType] ?? 0)) built[k] = (v ?? 0) - (b0[k as BuildingType] ?? 0);
  const p1 = popOf(s.state, st);
  return {
    pop: [p0, p1],
    popPct: +(((p1 - p0) * 100) / Math.max(1, p0)).toFixed(1),
    minPopPct: +(((minPop - p0) * 100) / Math.max(1, p0)).toFixed(1),
    health: col.health,
    welfare: col.welfare,
    foodNet: f.foodProd - f.foodUse,
    liquidNet: f.liquidProd - f.liquidUse,
    jobs: { ...col.jobs },
    workforce: f.workforce,
    idle: f.idle,
    gridKw: plan.grid.components.reduce((a, c) => a + c.genKw, 0),
    demandKw: plan.grid.components.reduce((a, c) => a + c.demandKw, 0),
    servedKw: plan.grid.components.reduce((a, c) => a + c.servedKw, 0),
    shortages: ev.filter((e) => e.type === 'shortage').length,
    crises: ev.filter((e) => e.type === 'lifeCrisis').length,
    powerWarnings: ev.filter((e) => e.type === 'powerWarning' && e.on).length,
    ordersDone: ev.filter((e) => e.type === 'orderDone').length,
    built,
    products: products(st),
    firstOrderH,
    firstProductionH,
    // F5.0-01 (KI-0039): gross ledger; firstProductionH above only means the net product stock rose.
    gross: (() => {
      const g = st.life!.colonies[0]!.gross;
      return g ? { mined: g.mined, made: g.made, firstMinedH: g.firstMined < 0 ? null : Math.ceil((g.firstMined - t0tick) / 60), firstMadeH: g.firstMade < 0 ? null : Math.ceil((g.firstMade - t0tick) / 60), refined: g.refined ?? 0, firstRefinedH: g.firstRefined === undefined ? null : Math.ceil((g.firstRefined - t0tick) / 60) } : null;
    })(),
    liquid: { physical: led.physical, cap: led.cap, life: led.reservedLife, fuel: led.reservedFuel, tanks: led.tanks, profile: led.profile },
    ranches: b1.ranch ?? 0,
    farms: b1.farm ?? 0,
    // F5.0: research and sky (the state is AI-controlled in M1).
    research: st.research ? { focus: st.research.focus, done: st.research.done.length, granted: st.research.granted.length, researched: researchedCount(st.research), start: st.research.done.length - (startDone ?? 0), produced: { ...st.research.produced }, projects: st.research.projects.map((x) => x.tech), learned: order, learnedAt, observationH: st.research.granted.includes('C_OBSERVATION') ? 0 : (learnedAt.C_OBSERVATION ?? null), firstObservatoryH } : null,
    labs: { biolab: b1.biolab ?? 0, techlab: b1.techlab ?? 0, observatory: b1.observatory ?? 0 },
    // F6.0: the state's vehicles (designs, vehicles, km driven, explored sectors).
    vehicles: {
      style: st.vehicles?.style ?? null,
      designs: st.vehicles?.blueprints.length ?? 0,
      count: s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id).length,
      km: s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id).reduce((a, u) => a + (u.vehicle?.km ?? 0), 0),
      techH: learnedAt.C_VEHICLES ?? null,
      explored: knownOf() - known0,
      assayed: assayOf() - assay0,
      refuels,
      stuckH,
      strandedH,
      // F6.3-02: per vehicle telemetry (mapped/assayed/service trips/stuck hours) and why a vehicle is parked.
      units: s.state.units
        .filter((u) => u.kind === 'vehicle' && u.owner === st.id && u.vehicle)
        .map((u) => ({ id: u.id, cls: u.vehicle!.look.cls, km: u.vehicle!.km, task: u.vehicle!.task.kind, status: u.status, ...(u.vehicle!.log ?? { mapped: 0, assayed: 0, trips: 0, stuckH: 0 }), why: u.vehicle!.km === 0 || u.vehicle!.task.kind === 'idle' ? (u.vehicle!.why ?? u.vehicle!.warn ?? rangeAdvice(s.state, u)?.text ?? (exploreTarget(s.state, u, true).reason || null)) : null })),
      // Why the state has no vehicle (tech, facility, design or material), when it has none.
      noVehicle: s.state.units.some((u) => u.kind === 'vehicle' && u.owner === st.id) ? null : noVehicleWhy(s.state, st),
      storages: blds(s.state, st).storage ?? 0,
    },
    sky: st.sky ? Object.values(st.sky).filter((e) => e.level >= 2).length : null,
    ms: Math.round(ms),
  };
}

function flow() {
  const s = world(sp({ name: 'Akış' }), 50000, 'f41-flow');
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const home = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const own = home.sectors.filter((x) => x.owner === st.id);
  const sec = own.find((x) => x.population > 0)!;
  const out: Record<string, unknown> = {};
  const env = (cmd: Parameters<Session['submit']>[0]['cmd']) => s.submit({ issuer: st.id, cmd });
  const events: TickEvent[] = [];
  const run = (n: number) => {
    const e = s.run(n);
    events.push(...e);
    return e;
  };
  for (const b of ['farm', 'mine', 'refinery', 'tank', 'storage'] as const) env({ type: 'build', bodyId: home.id, sector: sec.index, building: b });
  run(1);
  out.rejected = events.filter((e) => e.type === 'commandRejected').map((e) => (e as { reason: string }).reason);
  out.ordersPlaced = col.orders.map((o) => o.building);
  run(6 * DAY);
  out.after6d = { done: events.filter((e) => e.type === 'orderDone' && e.stateId === st.id).map((e) => (e as { building: string }).building), open: col.orders.length, steel: col.stock.steel ?? 0, wire: col.stock.wire ?? 0 };
  const n = home.sectors.length;
  env({ type: 'zone', bodyId: home.id, op: 'add', from: sec.index, to: (sec.index + 1) % n, kind: 'mixed', auto: 'full', budget: 2000 });
  run(1);
  const z = col.zones.at(-1)!;
  env({ type: 'zoneTemplate', op: 'save', bodyId: home.id, zoneId: z.id, name: 'Karma 2' });
  run(10 * DAY);
  out.zone10d = { zoneOrdersDone: events.filter((e) => e.type === 'orderDone' && e.stateId === st.id).length, zones: col.zones.map((q) => ({ name: q.name, spent: q.spent })), templates: st.life!.templates?.map((t) => t.name) ?? [] };
  // Energy outage: generators removed; the grouped warning fires once, then clears after they return.
  const gens = home.sectors.filter((x) => x.owner === st.id && ((x.buildings.solar ?? 0) > 0 || (x.buildings.geothermal ?? 0) > 0));
  const saved = gens.map((x) => ({ ...x.buildings }));
  for (const g of gens) {
    delete g.buildings.solar;
    delete g.buildings.geothermal;
  }
  const alertBefore = col.powerAlert === true;
  const e1 = run(3 * 60).filter((e) => e.type === 'powerWarning' && e.stateId === st.id);
  const alertDuring = col.powerAlert === true;
  gens.forEach((g, i) => Object.assign(g.buildings, saved[i]));
  const e2 = run(DAY).filter((e) => e.type === 'powerWarning' && e.stateId === st.id);
  out.outage = { alertBefore, warningsOn: e1.filter((e) => e.type === 'powerWarning' && e.on).length, alertDuring, offAfter: e2.filter((e) => e.type === 'powerWarning' && !e.on).length, alertAfter: col.powerAlert === true, warningsOnWholeRun: events.filter((e) => e.type === 'powerWarning' && e.stateId === st.id && e.on).length, clearsWholeRun: events.filter((e) => e.type === 'powerWarning' && e.stateId === st.id && !e.on).length, days: Math.round(s.state.tick / DAY) };
  env({ type: 'build', bodyId: home.id, sector: sec.index, building: 'housing' });
  run(90);
  const loaded = loadSave(createSave(s.state, s.log));
  out.saveLoadEqual = hashState(loaded.state) === hashState(s.state);
  const cont = new Session(loaded.state, loaded.log);
  s.run(DAY);
  cont.run(DAY);
  out.continueEqual = hashState(cont.state) === hashState(s.state);
  out.final = { pop: popOf(s.state, st), health: col.health, built: blds(s.state, st) };
  return out;
}

it('F4.1/HUD.1-05 scenarios', () => {
  const only = process.env.ONLY;
  const scenarioDays = Number(process.env.SCENARIO_DAYS ?? 30);
  if (![30, 40, 120].includes(scenarioDays)) throw new Error('SCENARIO_DAYS must be 30, 40 or 120');
  const res: Record<string, unknown> = {};
  if (!only || only === 'M1') {
    const M1: Record<string, unknown>[] = [];
    for (const [name, d] of SPECIES) for (const p of [3000, 50000, 500000]) M1.push({ species: name, popStart: p, days: scenarioDays, mode: 'ai', ...runCase(d, p, scenarioDays, true) });
    res.M1 = M1;
  }
  if (!only || only === 'M6') {
    // F5.1-05: research pacing, 3 habitats x 3k/50k/500k, 30 days: a player researching without laboratories vs the AI (labs).
    const M6: Record<string, unknown>[] = [];
    for (const [name, d] of SPECIES.slice(0, 3))
      for (const p of [3000, 50000, 500000])
        for (const mode of ['noLabs', 'ai'] as const) {
          const r = runCase(d, p, 30, mode === 'ai', undefined, mode === 'noLabs');
          M6.push({ species: name, popStart: p, mode, research: r.research, labs: r.labs, vehicles: r.vehicles, pop: r.pop, foodNet: r.foodNet, gross: r.gross, ms: r.ms });
        }
    res.M6 = M6;
  }
  if (!only || only === 'M7') {
    // F6.0-06: bio-organic vehicle production of the AI (aquatic and amphibious species), 3k/50k.
    const M7: Record<string, unknown>[] = [];
    for (const [name, d] of [SPECIES[1]!, SPECIES[2]!])
      for (const p of [3000, 50000]) {
        const r = runCase(d, p, scenarioDays, true, undefined, false, 'biological');
        M7.push({ species: name, popStart: p, days: scenarioDays, mode: 'ai', pop: r.pop, crises: r.crises, shortages: r.shortages, vehicles: r.vehicles, research: { researched: r.research?.researched ?? null }, gross: r.gross, foodNet: r.foodNet, ms: r.ms });
      }
    res.M7 = M7;
  }
  if (!only || only === 'M2') {
    const M2: Record<string, unknown>[] = [];
    for (const seed of ['f40-s', 'f41-a', 'f41-b']) for (const ai of [false, true]) M2.push({ species: 'bor-amonyak amfibik etçil', popStart: 500000, days: 120, seed, mode: ai ? 'ai' : 'unmanaged', ...runCase(COAST, 500000, 120, ai, seed) });
    res.M2 = M2;
  }
  if (!only || only === 'M3') {
    const M3: Record<string, unknown>[] = [];
    for (const [name, d] of [SPECIES[0]!, SPECIES[2]!]) for (const seed of ['f40-s', 'f41-a']) for (const ai of [false, true]) M3.push({ species: name, popStart: 3000, days: 120, seed, mode: ai ? 'ai' : 'unmanaged', ...runCase(d, 3000, 120, ai, seed) });
    res.M3 = M3;
  }
  if (!only || only === 'M4') res.M4 = flow();
  if (!only || only === 'M5') {
    const a = world(sp({ name: 'Rp' }), 50000, 'f41-rp');
    const st = a.state.states[0]!;
    a.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    a.submit({ issuer: st.id, cmd: { type: 'boostLabor', bodyId: st.life!.colonies[0]!.bodyId, job: 'build', hours: 12 } });
    a.run(10 * DAY);
    const r = replay(a.state.config, a.log, a.state.tick);
    res.M5 = { replayEqual: hashState(r) === hashState(a.state), tick: a.state.tick, commands: a.log.length };
  }
  writeFileSync(`bench/${process.env.OUT ?? 'f41'}-scenarios-${only ?? 'all'}.json`, JSON.stringify(res, null, 2));
}, 3_600_000);
