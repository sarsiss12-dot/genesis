/**
 * LOJİSTİK-1.1 (DEC-0113): what carrying costs, on foot and by vehicle, in one and the same measure: the price level of a tonne
 * (points, sim/processes VALUE), thousandths of it. The dispatcher asks it which goods a vehicle takes, the player's advice and
 * the AI ask it whether another vehicle pays for itself; nobody has a number of vehicles by population.
 *
 *   on foot   the hours of the people of a team there and back
 *   vehicle   what the trip draws from the tank, what it wears, over the tonnes it brings; its price once, against what a day saves
 *
 * What a colony has plenty of (people without work, material far beyond the bill) counts half.
 * `col.freight` remembers what left each way (hundredths of a tonne) over some twenty and over two days. What fills the depots of
 * a young colony is no traffic to count on: `outlook` asks how much will still be dug until the stocks are full and after that.
 */
import { targetOf } from './economy';
import { haulTicks, HANDLING_MIN, tileKm, type Roads } from './haul';
import { CLASS_PACE } from './pace';
import { VALUE } from './processes';
import { HAUL_CREW, HAUL_TEAM_T, onHand, pairs, sumOf } from './stores';
import { MATERIALS, type Body, type Colony, type Load, type Material, type MaterialMap, type VehicleClass, type VehicleLook } from './types';
import { classPass, dockSpot, fuelFor, route, SAFETY_PERMILLE, statsOn, tripBurn, wearOf, type VehicleStats } from './vehicles';

const H = 60;
/** Thousandths of a point for an hour of one person: what a workshop's or a mine's hour of work brings. */
export const LABOUR_MP = 20;
/** A kWh out of the colony's own plants: a panel's price over a season of its yield and the hours of those who run it, so it goes with the price of labour. Fuels count by their tonne. */
export const GRID_MP = 1;
/** One component mends 50 permille of a body. */
const MEND_PERMILLE = 50;
/** A vehicle has to bring its price back within so many days; twice that where goods lie because nobody can fetch them. */
export const PAYS_DAYS = 120;
/** Those days in steps: most depots fill in the first of them. */
export const SPANS_D = [0, 10, 30, 60, PAYS_DAYS] as const;
/** Hours a tank takes to fill between two trips: a dock's cable, or a pump. */
const CABLE_KW = 200;
const PUMP_H = 1;
/** Ways remembered, and over how many days: the long and the short memory. */
export const WAYS_MAX = 16;
export const MEMORY_D = [20, 2] as const;

export const wayKey = (a: number, b: number): string => `${a}>${b}`;
export const freightOk = (k: string, v: unknown): boolean => /^\d+>\d+$/.test(k) && Array.isArray(v) && v.length === 2 && v.every((x) => Number.isSafeInteger(x) && x >= 0) && v[0] + v[1] > 0;
/** Goods left on a way. */
export function noteWay(col: Colony, l: Pick<Load, 'a' | 'b' | 'stock'>): void {
  if (l.a === l.b) return;
  const w = ((col.freight ??= {})[wayKey(l.a, l.b)] ??= [0, 0]);
  const t = sumOf(l.stock) * 100;
  w[0] += t;
  w[1] += t;
}
/** One hour of forgetting; the least used ways beyond the number go. */
export function freightHour(col: Colony): void {
  const now = rawBooks(col);
  if (!now) delete col.dug;
  else if (!col.dug) col.dug = [...now, 0];
  else {
    now.forEach((x, i) => (col.dug![i] = col.dug![i]! + Math.round((x - col.dug![i]!) / (MEMORY_D[0] * 24))));
    col.dug[2] = Math.min(DUG_H, col.dug[2] + 1);
  }
  const f = col.freight;
  if (!f) return;
  for (const [k, w] of Object.entries(f)) {
    MEMORY_D.forEach((d, i) => (w[i] = w[i]! - Math.ceil(w[i]! / (d * 24))));
    if (w[0] < 100) delete f[k];
  }
  const keys = Object.keys(f);
  if (keys.length > WAYS_MAX) for (const k of keys.sort((x, y) => f[x]![0] - f[y]![0] || (x < y ? -1 : 1)).slice(0, keys.length - WAYS_MAX)) delete f[k];
  if (!Object.keys(f).length) delete col.freight;
}
/** Raw matter dug and gathered so far, and what has left the stocks for good, as raw matter or made into something: hundredths of a tonne. */
export const DUG_H = 4 * MEMORY_D[0] * 24;
function rawBooks(col: Pick<Colony, 'gross' | 'stock' | 'loads'>): [number, number] | null {
  if (!col.gross) return null;
  const have = onHand(col);
  const dug = col.gross.mined + sumOf(col.gross.env as MaterialMap | undefined);
  return [dug * 100, Math.round((dug - GOODS.reduce((a, m) => a + (have[m] ?? 0), 0)) * 100)];
}
const GOODS = MATERIALS.filter((m) => m !== 'water');
/**
 * How many days traffic goes on as it was lately, and what of it is left after that. Depots are filled at what is dug beyond what is used up; once they are full, only that is dug.
 */
export function outlook(col: Colony): { days: number; after: number } {
  const now = col.dug && rawBooks(col);
  if (!now) return { days: PAYS_DAYS, after: 1 };
  const [dug, used] = [now[0] - col.dug![0], Math.max(0, now[1] - col.dug![1])];
  if (dug < 100 || used >= dug) return { days: PAYS_DAYS, after: 1 };
  const have = onHand(col);
  // What there has never been any of is not under way either: no ore of it is known, or nobody can dig it.
  const lack = GOODS.reduce((a, m) => a + (have[m] ? Math.max(0, targetOf(col, m) - have[m]!) : 0), 0) * 100;
  // A trail that began only some days ago lags less than one of long ago.
  const x = Math.min(col.dug![2], 48 * MEMORY_D[0]) / (MEMORY_D[0] * 24);
  const lag = (MEMORY_D[0] * x) / (1 + x / 2);
  return { days: Math.min(PAYS_DAYS, (lack * lag) / (dug - used)), after: used / dug };
}
export interface FreightWay {
  a: number;
  b: number;
  /** Tonnes a day to reckon with. */
  tpd: number;
}
/**
 * What a colony may expect to go on: the lower of the long and the short memory. A young colony fills its depots for three
 * weeks and then moves a tenth of that; neither its first days nor its habit of yesterday is a reason for a vehicle.
 */
export function freightWays(col: Pick<Colony, 'freight' | 'loads'>): FreightWay[] {
  const wait = new Map<string, number>();
  for (const l of col.loads ?? []) if (l.a !== l.b && (l.step === 'ready' || l.step === 'gate')) wait.set(wayKey(l.a, l.b), (wait.get(wayKey(l.a, l.b)) ?? 0) + sumOf(l.stock));
  return [...new Set([...Object.keys(col.freight ?? {}), ...wait.keys()])].map((k) => {
    const [a, b] = k.split('>').map(Number) as [number, number];
    const w = col.freight?.[k] ?? [0, 0];
    // What lies there now adds to the days to come only.
    return { a, b, tpd: Math.min(w[0] / 100 / MEMORY_D[0], w[1] / 100 / MEMORY_D[1] + (wait.get(k) ?? 0) / MEMORY_D[1]) + (wait.get(k) ?? 0) / MEMORY_D[0] };
  }).sort((x, y) => y.tpd - x.tpd || x.a - y.a || x.b - y.b);
}

/** Prices of a colony now (thousandths of a point): an hour of a person, a kWh, a tonne of a class. */
export interface Prices {
  labour: number;
  kwh: number;
  goods: (m: Material, t: number) => number;
}
/** `idle` of `workforce` have nothing to do. */
export function pricesOf(col: Colony, idle: number, workforce: number): Prices {
  const have = onHand(col);
  return {
    labour: idle * 10 > workforce ? LABOUR_MP / 2 : LABOUR_MP,
    kwh: idle * 10 > workforce ? GRID_MP / 2 : GRID_MP,
    goods: (m, t) => ((have[m] ?? 0) >= t * 5 + (col.need?.[m] ?? 0) ? 500 : 1000) * VALUE[m],
  };
}
export const billOf = (p: Prices, cost: MaterialMap): number => pairs(cost).reduce((a, [m, t]) => a + p.goods(m, t) * t, 0);

/** People's hours a tonne takes on foot, there and back; null: no way on foot. */
export const footH = (body: Body, dist: number | null): number | null => (dist === null ? null : ((2 * haulTicks(body, dist)) / H) * (HAUL_CREW / HAUL_TEAM_T));

/** What a vehicle does on a way with a full hold: hours of a round trip with its refill, and the cost of a tonne; null: it cannot. */
export interface Run {
  t: number;
  hours: number;
  /** Thousandths of a point a tonne: tank and wear. */
  cost: number;
}
const kmOf = (s: VehicleStats, cls: VehicleClass): number => s.speedKmh * CLASS_PACE[cls];
/** Fuel, battery charge or feed of a trip, and the wear of its way, in thousandths of a point. */
export function tripCost(p: Prices, s: VehicleStats, cls: VehicleClass, need: number, km: number, tempK: number | undefined): number {
  const unit = s.carrier === 'battery' ? p.kwh : p.goods(s.carrier === 'solvent' ? 'water' : s.carrier === 'biomass' ? 'biomass' : 'fuel', 1) / 1000;
  return need * unit + ((wearOf(s, cls, tempK) * km) / 1000 / MEND_PERMILLE) * p.goods('components', 1);
}
/** Figures of a look on a body, read once for all its ways. */
export interface Hauler {
  look: VehicleLook;
  empty: VehicleStats;
  full: VehicleStats;
  pass: (i: number) => boolean;
}
export function haulerOf(body: Body, look: VehicleLook): Hauler {
  const empty = statsOn(look, body);
  return { look, empty, full: statsOn(look, body, empty.cargoT), pass: classPass(body, look) };
}
/** `reach`: tiles between two fillings that depots on the way offer (sim/legs); without any the tank has to do for both ways. */
export function runOf(body: Body, h: Hauler, p: Prices, a: number, b: number, reach?: (from: number, to: number) => number | null): Run | null {
  const { look, empty, full, pass } = h;
  if (empty.cargoT <= 0 || (full.flight && !full.flight.ok)) return null;
  const from = dockSpot(body, look, a);
  const to = dockSpot(body, look, b);
  const r = from === null || to === null || !pass(from) ? null : route(body.sectors.length, from, to, pass);
  if (!r || !kmOf(full, look.cls)) return null;
  const km = r.dist * tileKm(body);
  const need = fuelFor(body, tripBurn(full), r.dist) + fuelFor(body, tripBurn(empty), r.dist) + 2 * empty.climb;
  // Out and back on one tank, or over the depots between.
  let gap = r.dist;
  if (need * SAFETY_PERMILLE > empty.fuelCap * 1000) {
    const g = reach?.(from!, to!) ?? null;
    if (g === null) return null;
    gap = g;
    if ((fuelFor(body, tripBurn(full), gap) + empty.climb) * SAFETY_PERMILLE > empty.fuelCap * 1000) return null;
  }
  const refill = empty.carrier === 'battery' ? need / CABLE_KW : PUMP_H * Math.max(1, r.dist / Math.max(1, gap));
  return { t: empty.cargoT, hours: km / kmOf(full, look.cls) + km / kmOf(empty, look.cls) + (2 * HANDLING_MIN) / H + refill, cost: tripCost(p, empty, look.cls, need, 2 * km, body.climate?.tempK) / empty.cargoT };
}

/** A day of one vehicle on the ways that are left: where an hour of it saves most, first. Takes the tonnes off `left`. */
export function dayOf(body: Body, h: Hauler, p: Prices, ways: readonly FreightWay[], left: number[], roads: Roads, take: boolean, reach?: (from: number, to: number) => number | null): { saves: number; people: number; t: number; only: boolean } {
  const list: { i: number; run: Run; gain: number; ph: number; only: boolean }[] = [];
  ways.forEach((w, i) => {
    if (left[i]! <= 0) return;
    const run = runOf(body, h, p, w.a, w.b, reach);
    if (!run) return;
    const d = roads(w.a, w.b);
    const ph = d !== null ? footH(body, d)! : 3 * footH(body, ring(body, w.a, w.b))!;
    // Nobody gets there on foot: what a site stands still for is worth a trip as long as that costs less than the dearest goods.
    const gain = (d !== null ? ph * p.labour : Math.max(ph * p.labour, 1000 * VALUE.components)) - run.cost;
    if (gain > 0) list.push({ i, run, gain, ph, only: d === null });
  });
  list.sort((x, y) => (y.gain * y.run.t) / y.run.hours - (x.gain * x.run.t) / x.run.hours || x.i - y.i);
  let [hours, saves, people, t] = [24, 0, 0, 0];
  let only = false;
  for (const x of list) {
    if (hours <= 0) break;
    const k = Math.min(left[x.i]!, (hours / x.run.hours) * x.run.t);
    hours -= (k / x.run.t) * x.run.hours;
    saves += k * x.gain;
    people += x.only ? 0 : k * x.ph;
    t += k;
    only ||= x.only;
    if (take) left[x.i]! -= k;
  }
  return { saves, people, t, only };
}
const ring = (body: Body, a: number, b: number): number => {
  const n = body.sectors.length;
  return Math.min((a - b + n) % n, (b - a + n) % n);
};
