/**
 * LOJİSTİK-1: the books of one colony class by class (what was there + what came - what was used - what was lost against what lies
 * in stores, on loads, at building sites and at vehicle works), what transport delivered and cost, and how long orders take.
 * Runs on the tree before the package as well (no stores there: only the times and the output are written).
 * SINGLE=1: control with one tile of land, where nothing has to travel (the other tiles are given up at the start: declared set-up).
 * Usage: KIND=land POP=50000 SEED=l1-a DAYS=40 OUT=x.jsonl npx vitest run --config bench/vitest.config.ts bench/l1books.bench.ts
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import * as stores from '../src/sim/stores';
import { findBody } from '../src/sim/orbit';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { validateState } from '../src/persist/validate';
import type { MaterialMap } from '../src/sim/types';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
type M = Record<string, number>;
const add = (a: M, b: object | undefined, k = 1): M => {
  for (const [m, v] of Object.entries(b ?? {})) a[m] = (a[m] ?? 0) + (v as number) * k;
  return a;
};
const sum = (m: object | undefined): number => Object.values(m ?? {}).reduce((a: number, v) => a + (v as number), 0);
const at = (a: number[], q: number): number | null => a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] ?? null;
interface AnyLoad { id: number; step: string; stock: MaterialMap; vo?: number; born: number; leave?: number; unit?: number; teams?: number }
interface AnyCol { stock: MaterialMap; stores?: { stock: MaterialMap }[]; loads?: AnyLoad[]; lost?: Record<string, MaterialMap>; orders: { id: number; held?: MaterialMap; kind: string }[]; vehicleOrders?: { id: number; cost: MaterialMap; lack?: MaterialMap }[]; gross?: { mined: number; made: number } }

it('books', () => {
  const e = process.env;
  const kind = e.KIND ?? 'land';
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: e.SEED ?? 'l1-a', species: KINDS[kind]!, demoAssets: false, homeworld: 'fitted', ...(process.env.STYLE ? { vehicleStyle: process.env.STYLE as 'biological' } : {}), startPopulation: Number(e.POP ?? 50000) });
  const st = s.state.states[0]!;
  const real = st.life!.colonies[0]!;
  const col = real as unknown as AnyCol;
  const body = findBody(s.state, real.bodyId)!;
  if (e.SINGLE) {
    const home = body.sectors.find((q) => q.owner === st.id && q.centre) ?? body.sectors.filter((q) => q.owner === st.id).sort((a, b) => b.population - a.population)[0]!;
    // One tile: what the plants and the depot of the others were stands on it, and everything lies in its store.
    for (const q of body.sectors) if (q !== home && q.owner === st.id) {
      home.population += q.population;
      q.population = 0;
      q.owner = null;
      add(home.buildings as M, q.buildings);
      add(home.undergroundBuildings as M, q.undergroundBuildings);
      q.buildings = {};
      q.undergroundBuildings = {};
      delete q.macro;
    }
    // Plain buildings, not complexes of a limited width: the other tiles' works all stand here.
    delete home.macro;
    if (col.stores) {
      const c = st.life!.colonies[0]! as never as { stores: { id: number; sector: number; stock: MaterialMap }[] };
      const keep = { id: -(home.index + 1), sector: home.index, stock: {} as MaterialMap };
      for (const x of c.stores) add(keep.stock as M, x.stock);
      c.stores = [keep];
    }
    // Something to make: a refinery and a workshop (declared set-up), and the same two orders in every tree.
    for (const b of ['refinery', 'workshop', 'geothermal'] as const) home.buildings[b] = (home.buildings[b] ?? 0) + 1;
    for (const [material, count] of [['steel', 900], ['components', 200]] as const) s.submit({ issuer: st.id, cmd: { type: 'final', op: 'add', bodyId: body.id, material, count, prio: 1 } });
    s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: home.index, to: home.index, kind: 'mixed', auto: 'full', budget: 100_000 } });
  } else s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const lostOf = (): M => Object.values(col.lost ?? {}).reduce<M>((a, m) => add(a, m), {});
  const where = () => {
    const site: M = {};
    for (const o of col.orders) add(site, o.held);
    for (const o of col.vehicleOrders ?? []) {
      add(add(site, o.cost), o.lack, -1);
      for (const l of col.loads ?? []) if (l.vo === o.id && l.step !== 'back') add(site, l.stock, -1);
    }
    const [lying, waiting, moving, aboard] = [{}, {}, {}, {}] as [M, M, M, M];
    for (const x of col.stores ?? []) add(lying, x.stock);
    for (const l of col.loads ?? []) add(l.step === 'way' ? (l.unit === undefined ? moving : aboard) : waiting, l.stock);
    return { lying, waiting, moving, aboard, site };
  };
  const has = !!col.stores;
  const start = has ? Object.values(where()).reduce<M>((a, m) => add(a, m), {}) : {};
  const [came, used] = [{}, {}] as [M, M];
  if (has) stores.watchBooks((c, _why, m, t) => {
    if (c === real) add(t > 0 ? came : used, { [m]: Math.abs(t) });
  });
  let out = 0, energy = 0, crew = 0, byVehicle = 0, worst = 0, crises = 0;
  const seen = new Set<number>();
  const born = { build: new Map<number, number>(), vehicle: new Map<number, number>() };
  const took = { build: [] as number[], vehicle: [] as number[] };
  const fuel = new Map<number, number>();
  const days = Number(e.DAYS ?? 40);
  // Alarms: the longest a load was under way or waited, an order stood without its material, a vehicle stood dry.
  const longest = { load: 0, loadId: 0, mats: 0, dry: 0 };
  const stood = new Map<string, number>();
  const run = (k: string, on: boolean): number => {
    const n = on ? (stood.get(k) ?? 0) + 1 : 0;
    stood.set(k, n);
    return n;
  };
  const travels = (l: AnyLoad & { a?: number; b?: number }) => l.step === 'way' && l.leave !== undefined && l.a !== l.b;
  for (let h = 1; h <= days * 24; h++) {
    for (let k = 0; k < 60; k++) for (const x of s.tick()) if (/crisis|starv|famine/i.test(x.type)) crises++;
    for (const l of col.loads ?? []) if (travels(l) && !seen.has(l.id)) {
      seen.add(l.id);
      out += sum(l.stock);
      if (l.unit !== undefined) byVehicle += sum(l.stock);
    }
    crew += (col.loads ?? []).reduce((a, l) => a + (l.step === 'way' || l.step === 'back' ? (l.teams ?? 0) * 10 : 0), 0);
    for (const u of s.state.units) if (u.owner === st.id && u.vehicle) {
      const v = u.vehicle;
      if (v.task.kind === ('haul' as string)) energy += Math.max(0, (fuel.get(u.id) ?? v.fuel) - v.fuel);
      fuel.set(u.id, v.fuel);
    }
    for (const [k, list] of [['build', col.orders.filter((o) => o.kind === 'build')], ['vehicle', col.vehicleOrders ?? []]] as const) {
      const on = new Set(list.map((o) => o.id));
      for (const i of on) if (!born[k].has(i)) born[k].set(i, h);
      for (const [i, t] of born[k]) if (!on.has(i)) {
        took[k].push(h - t);
        born[k].delete(i);
      }
    }
    for (const l of col.loads ?? []) if (l.step !== 'back' && h - l.born / 60 > longest.load) Object.assign(longest, { load: Math.round(h - l.born / 60), loadId: l.id });
    for (const o of col.orders) longest.mats = Math.max(longest.mats, run(`o${o.id}`, (o as { wait?: string }).wait === 'mats'));
    for (const u of s.state.units) if (u.owner === st.id && u.vehicle) longest.dry = Math.max(longest.dry, run(`u${u.id}`, u.status === 'stalled'));
    if (has) {
      const now = add(Object.values(where()).reduce<M>((a, m) => add(a, m), {}), lostOf());
      const should = add(add({ ...start }, came), used, -1);
      for (const m of new Set([...Object.keys(now), ...Object.keys(should)])) worst = Math.max(worst, Math.abs((now[m] ?? 0) - (should[m] ?? 0)));
    }
  }
  stores.watchBooks?.(null);
  const w = where();
  const lost = lostOf();
  const road = sum(w.moving) + sum(w.aboard);
  const res = {
    kind, pop: Number(e.POP ?? 50000), seed: e.SEED ?? 'l1-a', single: !!e.SINGLE, days, crises, tiles: body.sectors.filter((q) => q.owner === st.id).length, mined: col.gross?.mined, made: col.gross?.made,
    buildH: { n: took.build.length, p50: at(took.build, 0.5), p95: at(took.build, 0.95) }, vehicleH: { n: took.vehicle.length, p50: at(took.vehicle, 0.5), p95: at(took.vehicle, 0.95) },
    outT: out, byVehicleT: byVehicle, onRoadT: road, lostT: sum(lost), deliveredPermille: out ? Math.round(((out - road - sum(lost)) / out) * 1000) : null, haulPersonHours: crew, haulEnergy: energy, style: st.vehicles?.style,
    longestH: longest, worstGapT: worst, errors: validateState(s.state).slice(0, 5),
    ...(has ? { table: [...new Set([...Object.keys(start), ...Object.keys(came)])].map((m) => ({ m, start: start[m] ?? 0, came: came[m] ?? 0, used: used[m] ?? 0, lost: lost[m] ?? 0, lying: w.lying[m] ?? 0, waiting: w.waiting[m] ?? 0, moving: w.moving[m] ?? 0, aboard: w.aboard[m] ?? 0, site: w.site[m] ?? 0 })) } : {}),
  };
  appendFileSync(e.OUT!, JSON.stringify(res) + '\n');
}, 1e9);
