// F4.0-11 acceptance scenarios (Node, deterministic): numbers for docs/reports/F4.0.md.
// Run: npx vitest run --config bench/vitest.config.ts bench/scenarios.bench.ts
//  S1  4 chemistries x 4 habitats x 3k/50k/500k, 30 days, the player's state under the AI controller
//      (same commands as any player; every rival AI state runs too), plus the same 50k worlds unmanaged.
//  S2  3k boron-ammonia aquatic carnivore, 120 days, AI controller (KI-0029).
//  S3  basic playable flow by commands: mine -> refinery -> storage -> zone automation -> outage ->
//      save/load/replay equality.
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session, hashState, replay } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { colonyFlows } from '../src/sim/life';
import { planHour, total } from '../src/sim/economy';
import { strategyOf } from '../src/sim/ai';
import { createSave, loadSave } from '../src/persist/save';
import { PRODUCTS, type BuildingType, type GameState, type PoliticalState } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';

const DAY = 1440;
const sp = (over: Partial<SpeciesDesign>): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'S', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const SPECIES: [string, SpeciesDesign][] = [
  ['karbon-su kara hepçil', sp({ name: 'Kara' })],
  ['silisyum-metan sucul otçul', sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } })],
  ['bor-amonyak amfibik etçil', sp({ name: 'Kıyı', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } })],
  ['hibrit-formamid yeraltı kemotrof', sp({ name: 'Derin', biochem: 'carbonSilicon', solvent: 'formamide', habitat: 'subterranean', metabolism: 'chemotroph', diet: null })],
];
const BORON_AQ = sp({ name: 'Amonyak', biochem: 'boron', solvent: 'ammonia', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, plan: 'radial', head: 'none', tail: 'none', eyes: 3, arms: 0, manipulator: 'mandibles', legs: 0, tentacles: 5 } });

const world = (d: SpeciesDesign, pop: number, seed = 'f40-s') => Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop });
const pop = (s: GameState, st: PoliticalState) => s.bodies.reduce((a, b) => a + b.sectors.reduce((c, x) => c + (x.owner === st.id ? x.population : 0), 0), 0);
const blds = (s: GameState, st: PoliticalState) => {
  const out: Partial<Record<BuildingType, number>> = {};
  for (const b of s.bodies) for (const x of b.sectors) if (x.owner === st.id) for (const [k, v] of Object.entries(x.buildings) as [BuildingType, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
};
const deposits = (s: GameState, st: PoliticalState) => s.bodies.reduce((a, b) => a + b.sectors.reduce((c, x) => c + (x.owner === st.id ? total(x.surface) + total(x.underground) : 0), 0), 0);

function snapshot(s: Session, st: PoliticalState, ev: TickEvent[], p0: number, dep0: number, b0: Partial<Record<BuildingType, number>>) {
  const col = st.life!.colonies[0]!;
  const f = colonyFlows(s.state, st, col);
  const plan = planHour(s.state, st, col, f, s.state.lifeNext, false);
  const b1 = blds(s.state, st);
  const built: Record<string, number> = {};
  for (const [k, v] of Object.entries(b1)) if ((v ?? 0) !== (b0[k as BuildingType] ?? 0)) built[k] = (v ?? 0) - (b0[k as BuildingType] ?? 0);
  const prod = PRODUCTS.reduce((a, m) => a + (col.stock[m] ?? 0), 0);
  const g = plan.grid.components;
  return {
    pop: [p0, pop(s.state, st)],
    popPct: +(((pop(s.state, st) - p0) * 100) / Math.max(1, p0)).toFixed(1),
    food: col.food,
    liquid: col.liquid,
    health: col.health,
    welfare: col.welfare,
    shortages: ev.filter((e) => e.type === 'shortage' && e.stateId === st.id).length,
    ordersDone: ev.filter((e) => e.type === 'orderDone' && e.stateId === st.id).length,
    openOrders: col.orders.length,
    built,
    stockRaw: total(col.stock) - prod,
    stockProducts: prod,
    depositsUsed: dep0 - deposits(s.state, st),
    gridKw: g.reduce((a, c) => a + c.genKw, 0),
    demandKw: g.reduce((a, c) => a + c.demandKw, 0),
    buildCrew: f.buildCrew,
    reasons: [...new Set([...plan.mines.map((m) => m.reason), ...plan.facilities.map((x) => x.reason)].filter(Boolean))].slice(0, 3),
  };
}

function runCase(d: SpeciesDesign, popN: number, days: number, ai: boolean, seed?: string) {
  const s = world(d, popN, seed);
  const st = s.state.states[0]!;
  if (ai) s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const p0 = pop(s.state, st);
  const dep0 = deposits(s.state, st);
  const b0 = blds(s.state, st);
  const ev = s.run(days * DAY);
  const rivals = s.state.states.slice(1).map((r) => ({ id: r.id, strategy: strategyOf(r.id), pop: pop(s.state, r), built: Object.values(blds(s.state, r)).reduce((a, v) => a + (v ?? 0), 0), orders: r.life?.colonies.reduce((a, c) => a + c.orders.length, 0) ?? 0, style: s.state.species[r.speciesIndex]?.style }));
  return { ...snapshot(s, st, ev, p0, dep0, b0), strategy: ai ? strategyOf(st.id) : 'insan (yönetimsiz)', style: s.state.species[st.speciesIndex]?.style, rivals };
}

function flow() {
  const s = world(sp({ name: 'Akış' }), 50000, 'f40-flow');
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const home = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
  const sec = home.sectors.find((x) => x.owner === st.id && x.population > 0)!;
  const out: Record<string, unknown> = {};
  const env = (cmd: Parameters<Session['submit']>[0]['cmd']) => s.submit({ issuer: st.id, cmd });
  for (const b of ['mine', 'refinery', 'storage'] as const) env({ type: 'build', bodyId: home.id, sector: sec.index, building: b });
  let ev = s.run(1);
  out.rejected = ev.filter((e) => e.type === 'commandRejected').map((e) => (e as { reason: string }).reason);
  out.ordersPlaced = col.orders.map((o) => o.building);
  out.reservedAfterOrder = col.orders.reduce((a, o) => a + total(o.held), 0);
  ev = s.run(5 * DAY);
  out.after5d = { done: ev.filter((e) => e.type === 'orderDone' && e.stateId === st.id).map((e) => (e as { building: string }).building), open: col.orders.length, steel: col.stock.steel ?? 0, wire: col.stock.wire ?? 0, components: col.stock.components ?? 0, iron: col.stock.iron ?? 0 };
  const n = home.sectors.length;
  env({ type: 'zone', bodyId: home.id, op: 'add', from: sec.index, to: (sec.index + 2) % n, kind: 'mixed', auto: 'full', budget: 2000 });
  ev = s.run(10 * DAY);
  out.zone10d = { zoneOrdersDone: ev.filter((e) => e.type === 'orderDone' && e.stateId === st.id).length, zones: col.zones.map((z) => ({ name: z.name, spent: z.spent })) };
  // Outage: remove every generator of the colony, one hour later put a solar back.
  const gens = home.sectors.filter((x) => x.owner === st.id && ((x.buildings.solar ?? 0) > 0 || (x.buildings.geothermal ?? 0) > 0 || (x.undergroundBuildings.geothermal ?? 0) > 0));
  const saved = gens.map((x) => ({ x, solar: x.buildings.solar, geo: x.buildings.geothermal, ug: x.undergroundBuildings.geothermal }));
  for (const g of gens) {
    delete g.buildings.solar;
    delete g.buildings.geothermal;
    delete g.undergroundBuildings.geothermal;
  }
  const f = colonyFlows(s.state, st, col);
  const cut = planHour(s.state, st, col, f, s.state.lifeNext, false);
  out.outage = { components: cut.grid.components.length, gen: cut.grid.components.reduce((a, c) => a + c.genKw, 0), reasons: [...new Set([...cut.mines.map((m) => m.reason), ...cut.facilities.map((x) => x.reason)].filter(Boolean))], foodStillPositive: f.foodProd >= f.foodUse };
  for (const r of saved) {
    if (r.solar) r.x.buildings.solar = r.solar;
    if (r.geo) r.x.buildings.geothermal = r.geo;
    if (r.ug) r.x.undergroundBuildings.geothermal = r.ug;
  }
  const back = planHour(s.state, st, col, colonyFlows(s.state, st, col), s.state.lifeNext, false);
  out.reconnected = { components: back.grid.components.length, gen: back.grid.components.reduce((a, c) => a + c.genKw, 0) };
  // Save mid-work, load, continue; replay from the log reaches the same hash (the outage edit above was undone exactly).
  env({ type: 'build', bodyId: home.id, sector: sec.index, building: 'housing' });
  s.run(90);
  const loaded = loadSave(createSave(s.state, s.log));
  out.saveLoadEqual = hashState(loaded.state) === hashState(s.state);
  // Continue both one day: the loaded game must stay on the same hash as the original.
  const cont = new Session(loaded.state, loaded.log);
  s.run(DAY);
  cont.run(DAY);
  out.continueEqual = hashState(cont.state) === hashState(s.state);
  return out;
}

it('F4.0-11 scenarios', () => {
  const S1: Record<string, unknown>[] = [];
  for (const [name, d] of SPECIES) {
    for (const p of [3000, 50000, 500000]) S1.push({ species: name, popStart: p, mode: 'ai', ...runCase(d, p, 30, true) });
    S1.push({ species: name, popStart: 50000, mode: 'unmanaged', ...runCase(d, 50000, 30, false) });
  }
  const S2 = { species: 'bor-amonyak sucul etçil', popStart: 3000, days: 120, ...runCase(BORON_AQ, 3000, 120, true, 'f30') };
  const S3 = flow();
  // Replay: the S3 world replayed from its config + log equals a fresh run (determinism of the new mechanics).
  const a = world(sp({ name: 'Rp' }), 50000, 'f40-rp');
  const st = a.state.states[0]!;
  a.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  a.run(10 * DAY);
  const r = replay(a.state.config, a.log, a.state.tick);
  const S4 = { replayEqual: hashState(r) === hashState(a.state), tick: a.state.tick };
  writeFileSync('bench/scenarios-results.json', JSON.stringify({ S1, S2, S3, S4 }, null, 2));
  for (const x of S1) console.log(JSON.stringify(x));
  console.log(JSON.stringify(S2));
  console.log(JSON.stringify(S3));
  console.log(JSON.stringify(S4));
}, 900000);
