/**
 * LOJİSTİK-1.1 (DEC-0114): a way longer than one tank, over the own depots that lie on it and really have what the vehicle
 * burns. Planned anew from where the vehicle stands every time it goes on, so a depot that ran dry, was lost or cut off changes
 * the plan by itself; what is kept (`VehicleData.legs`) is only what is set aside for it at the stops ahead.
 *
 * Every leg is reckoned with the weight aboard and the safety margin of any trip, and the last one with the way on to a dock.
 * Nothing is moved, made or asked for here: a stop fills the tank by the ordinary service of its dock, out of what lies there.
 */
import { gridAccess } from './economy';
import { colonyOf } from './life';
import { storesAt } from './stores';
import type { Body, Colony, GameState, Id, PoliticalState, Unit, VehicleData } from './types';
import { classPass, depotTiles, docks, figuresOf, fuelFor, landable, route, SAFETY_PERMILLE, statsOn, tripBurn, type VehicleStats } from './vehicles';

/** Stops on one way at most, and docks looked at. */
export const LEGS_MAX = 6;
const DOCKS_MAX = 24;
export type Stop = [sector: number, kg: number];
export interface Legs {
  stops: Stop[];
  /** Tiles, and what all of it burns (kg or kWh). */
  dist: number;
  burn: number;
  /** What has to be in the tank to leave. */
  first: number;
  /** In the tank on arrival. */
  left: number;
}

/** What others have set aside for their own ways at a dock. */
export function heldAt(state: GameState, owner: Id, body: Body, sector: number, but: Id): number {
  let kg = 0;
  for (const u of state.units) if (u.id !== but && u.owner === owner && u.bodyId === body.id && u.vehicle?.legs) for (const [s, k] of u.vehicle.legs) if (s === sector) kg += k;
  return kg;
}
/** What a dock has for a tank now (kg or kWh): what lies in its depots less what others wait for; a battery wants a grid. */
export function dockHas(state: GameState, st: PoliticalState, body: Body, col: Colony, u: Unit, s: VehicleStats, sector: number): number {
  if (!s.carrier) return 0;
  const tiles = depotTiles(body, u.owner, u.vehicle!, sector);
  if (s.carrier === 'battery') return tiles.some((i) => ['connected', 'short'].includes(gridAccess(body, st.id, col, i).kind)) ? s.fuelCap : 0;
  if (s.carrier === 'solvent') return Math.max(0, col.liquid * 1000 - heldAt(state, st.id, body, sector, u.id));
  const m = s.carrier;
  const kg = tiles.reduce((a, i) => a + storesAt(col, i).reduce((x, q) => x + (q.stock[m] ?? 0) * 1000 + (q.loose?.[m] ?? 0), 0), 0);
  return Math.max(0, kg - heldAt(state, st.id, body, sector, u.id));
}

/**
 * The way of a vehicle from `from` to `to` with `load` tonnes, `tank` in it now, and on from there to a dock. Fewest stops, then
 * the most left. Null: not even over depots. `docked`: it may fill up before it leaves.
 */
export function legsOf(state: GameState, st: PoliticalState, body: Body, u: Unit, from: number, to: number, load: number, tank: number, docked: boolean): Legs | null {
  const v = u.vehicle!;
  const col = colonyOf(st, body.id);
  if (!col) return null;
  const n = body.sectors.length;
  const laden: VehicleData = { ...v, haulT: load };
  if (!load) delete laden.haulT;
  const s = figuresOf(body, laden);
  const empty = statsOn(v.look, body);
  if (!s.burn100 || (s.flight && !s.flight.ok)) return null;
  const r = route(n, from, to, classPass(body, laden));
  const home = docks(body, u.owner, v, to)[0];
  if (!r || !home) return null;
  const burn = tripBurn(s);
  // The docks on the way itself, in its order; a landing craft needs ground at each of them.
  const pos = (i: number) => (r.dir > 0 ? (i - from + n) % n : (from - i + n) % n);
  const at = docks(body, u.owner, v, from).map((d) => ({ sector: d.sector, at: pos(d.sector) })).filter((d) => d.at > 0 && d.at < r.dist && (!s.climb || landable(body, v.look, d.sector, u.owner))).sort((x, y) => x.at - y.at).slice(0, DOCKS_MAX);
  const safe = (x: number) => Math.ceil((x * SAFETY_PERMILLE) / 1000);
  const leg = (tiles: number) => fuelFor(body, burn, tiles) + 2 * s.climb;
  // The last leg also has to leave enough to get to a dock from there.
  const last = home.dist ? fuelFor(body, tripBurn(empty), home.dist) + 2 * empty.climb : 0;
  interface Mark { at: number; sector: number; fuel: number; n: number; prev: number; took: number; first: number }
  const start = docked ? Math.max(tank, Math.min(s.fuelCap, tank + dockHas(state, st, body, col, u, s, from))) : tank;
  const marks: (Mark | null)[] = [{ at: 0, sector: from, fuel: start, n: 0, prev: -1, took: 0, first: 0 }, ...at.map(() => null)];
  let best: { mark: number; left: number } | null = null;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    if (!m) continue;
    const end = leg(r.dist - m.at);
    if (safe(end + last) <= m.fuel && (!best || marks[best.mark]!.n > m.n || (marks[best.mark]!.n === m.n && m.fuel - end > best.left))) best = { mark: i, left: m.fuel - end };
    if (m.n >= LEGS_MAX) continue;
    for (let j = i + 1; j < marks.length; j++) {
      const d = at[j - 1]!;
      const need = leg(d.at - m.at);
      if (safe(need) > m.fuel) break;
      const old = marks[j];
      const rest = m.fuel - need;
      const took = Math.min(s.fuelCap - rest, dockHas(state, st, body, col, u, s, d.sector));
      if (took <= 0 || (old && (old.n < m.n + 1 || (old.n === m.n + 1 && old.fuel >= rest + took)))) continue;
      marks[j] = { ...d, fuel: rest + took, n: m.n + 1, prev: i, took, first: 0 };
    }
  }
  if (!best) return null;
  const chain: Mark[] = [];
  for (let i = best.mark; i > 0; i = marks[i]!.prev) chain.unshift(marks[i]!);
  // Only what the way on takes is set aside, not a full tank for everyone who comes by.
  const stops: Stop[] = chain.map((c, k) => {
    const on = k + 1 < chain.length ? leg(chain[k + 1]!.at - c.at) : leg(r.dist - c.at) + last;
    return [c.sector, Math.min(c.took, safe(on))];
  });
  return { stops, dist: r.dist, burn: leg(r.dist) + 2 * s.climb * stops.length, first: safe(stops.length ? leg(chain[0]!.at) : leg(r.dist) + last), left: Math.floor(best.left) };
}
export const legsText = (stops: readonly Stop[], unit: string): string => stops.map(([s, k]) => `s${s} (${k} ${unit})`).join(' → ');
export const legsOk = (x: unknown, sectors: number): boolean => Array.isArray(x) && x.length > 0 && x.length <= LEGS_MAX && x.every((p) => Array.isArray(p) && p.length === 2 && p.every((q) => Number.isSafeInteger(q) && q >= 0) && p[0] < sectors);
