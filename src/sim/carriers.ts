/**
 * LOJİSTİK-1 (DEC-0110): vehicles as carriers. A load (sim/haul) that waits is taken by a vehicle with a hold when that is
 * faster than the carrier teams, or not much slower (it spares their people), or the only way there is. Everything about the
 * journey is the vehicle's own: route and medium of its class, its pace with this weight, its tank, its docks, its rescue.
 *
 * - Set aside -> `unit` names the vehicle -> it drives to tile `a` -> loading takes an hour, the load leaves the store (`way`)
 *   -> it drives to tile `b` -> what finds room is taken in, the rest waits at the gate -> next load, or home.
 * - The tonnes aboard are the loads with this `unit` on their `way`; `VehicleData.haulT` is only their sum, for the weight.
 * - A vehicle the player holds (`lock`), sends somewhere or gives a route is left alone; what is aboard is delivered or put
 *   down at a depot, never anywhere else and never twice.
 */
import { DOCK_KW, readyTemplates } from './design';
import { billOf, dayOf, footH, freightWays, haulerOf, noteWay, outlook, PAYS_DAYS, pricesOf, runOf, SPANS_D, tripCost, wayKey, type Hauler } from './freight';
import { haulTicks, HANDLING_MIN, MAX_WAIT_H, MIN_LOAD_T, newLoad, perish, putBack, roadsOf, splitLoad, takeIn, tileKm, unbook, type Roads } from './haul';
import { legsOf } from './legs';
import { CLASS_PACE } from './pace';
import { sectorOf } from './coords';
import { colonyFlows, colonyOf } from './life';
import { findBody } from './orbit';
import { MATERIAL_LABEL } from './economy';
import { draw, groundId, HAUL_TEAM_T, isDepot, placeOn, rank, roomOf, storesAt, sumOf } from './stores';
import { LOAD_FOR, MATERIALS, VEHICLE_CLASSES, type Body, type Colony, type GameState, type HaulPolicy, type Id, type Load, type LoadFor, type Lot, type Material, type PoliticalState, type Unit, type VehicleClass, type VehicleData } from './types';
import { asLook, classPass, depotTiles, facilities, spawnSector, docks, dockSpot, figuresOf, fuelFor, mostLoad, route, SAFETY_PERMILLE, setPace, statsOn, styleOf, tripBurn, wantsSupply } from './vehicles';

/** A vehicle is taken although the teams would be there so many hours sooner: it spares their people. */
export const VEHICLE_SLACK_H = 3;
/** Goods that only make room in a yard may be so much later with a vehicle when it is the cheaper way. */
export const CLEAR_SLACK_H = 48;
/** Hours before a load or a vehicle that could not go is tried again. */
export const RETRY_H = 6;
/** Hours in a row of waiting goods or worn-out teams before a carrier is asked for. */
export const STRAIN_H = 12;
export const STRAIN_MAX = 72;
/** Tonnes that waited for hours already: that many are a bottleneck. */
export const STRAIN_T = 20;
/** Ways looked at for vehicles in an hour, and of these how many trips over several depots are worked out. */
const WAYS = 12;
const FAR_TRIPS = 8;
const H = 60;

export const hauls = (v: VehicleData): boolean => v.task.kind === 'haul' || v.resume?.kind === 'haul';
export const aboard = (col: Pick<Colony, 'loads'>, id: Id): Load[] => (col.loads ?? []).filter((l) => l.unit === id && l.step === 'way');
/** Vehicles with a hold of a state on a body, by id. */
export function carriers(state: GameState, owner: Id, body: Body): Unit[] {
  return state.units.filter((u) => u.owner === owner && u.bodyId === body.id && !!u.vehicle?.look && figuresOf(body, u.vehicle).holdT > 0);
}
/** What the automation may use now: nothing the player gave another task, holds or sent on a route. */
const ready = (state: GameState, u: Unit): boolean => {
  const v = u.vehicle!;
  if (v.retrofit || v.lock || v.run || v.cargo || v.haulT || v.resume || v.rescue || u.surveyEnd >= 0 || state.tick < (v.haulAt ?? 0)) return false;
  // One that fills up at a dock may go as soon as what it has is enough for the way.
  return (u.status === 'idle' && (v.task.kind === 'idle' || v.task.kind === 'refuel')) || (v.task.kind === 'return' && u.status !== 'stalled');
};

export interface Trip {
  /** Tonnes it can take, what has to be in the tank to set out, and hours until the goods are there. */
  t: number;
  need: number;
  hours: number;
  /** What the whole trip burns, its kilometres, and the stops for fuel on it (LOJİSTİK-1.1). */
  burn: number;
  km: number;
  stops: number;
  from: number;
  to: number;
}
const kmh = (body: Body, v: VehicleData): number => (figuresOf(body, v).speedKmh * CLASS_PACE[v.look.cls] * (500 + v.condition / 2)) / 1000;
/**
 * The trip of a vehicle from where it is over tile `a` to tile `b` and on to a dock with up to `t` tonnes: on one tank, or
 * (`far`) over the depots on the way (sim/legs). Null: neither.
 */
export function tripOf(body: Body, u: Unit, a: number, b: number, t: number, far?: { state: GameState; st: PoliticalState }): Trip | null {
  const v = u.vehicle!;
  const n = body.sectors.length;
  const from = dockSpot(body, v, a);
  const to = dockSpot(body, v, b);
  if (from === null || to === null) return null;
  const pass = classPass(body, v);
  const here = sectorOf(u.angle, n);
  const r0 = route(n, here, from, pass);
  const back = docks(body, u.owner, v, to)[0];
  if (!r0 || !back) return null;
  const empty = statsOn(v.look, body);
  const cap = Math.min(empty.cargoT, t);
  const at = (k: number): Trip | null => {
    const laden = { ...v, haulT: k };
    const s = figuresOf(body, laden);
    if (s.flight && !s.flight.ok) return null;
    const r = route(n, from, to, classPass(body, laden));
    if (!r) return null;
    const burn = fuelFor(body, tripBurn(empty), r0.dist + back.dist) + fuelFor(body, tripBurn(s), r.dist);
    const need = Math.ceil((burn * SAFETY_PERMILLE) / 1000) + 3 * s.climb;
    const km = (r0.dist + r.dist + back.dist) * tileKm(body);
    const hours = (r0.dist * tileKm(body)) / kmh(body, v) + (r.dist * tileKm(body)) / kmh(body, laden) + (2 * HANDLING_MIN) / H;
    if (need <= empty.fuelCap) return { t: k, need, hours, burn: burn + 3 * s.climb, km, stops: 0, from, to };
    if (!far) return null;
    const docked = (i: number) => docks(body, u.owner, v, i)[0]?.dist === 0;
    const out = r0.dist ? legsOf(far.state, far.st, body, u, here, from, 0, v.fuel, docked(here)) : null;
    if (r0.dist && !out) return null;
    const on = legsOf(far.state, far.st, body, u, from, to, k, out ? out.left : v.fuel, docked(from));
    if (!on) return null;
    const stops = (out?.stops.length ?? 0) + on.stops.length;
    const total = (out?.burn ?? 0) + on.burn;
    // Reckoned from a full tank where it stands. Without a stop on the way out it needs in there now what the way on begins with too.
    const first = !out ? on.first : out.stops.length || docked(from) ? out.first : Math.max(out.first, Math.ceil(out.burn) + on.first);
    return { t: k, need: first, hours: hours + (empty.carrier === 'battery' ? total / DOCK_KW : stops), burn: total, km, stops, from, to };
  };
  // The more it carries, the more it burns and the lower it flies: the most that still goes, by halving.
  let best = cap > 0 ? at(cap) : null;
  for (let lo = 0, hi = cap; !best || lo > 0; ) {
    const mid = (lo + hi) >> 1;
    if (mid <= lo) break;
    const t = at(mid);
    if (t) [best, lo] = [t, mid];
    else hi = mid;
  }
  return best;
}

/** Loads whose vehicle is gone, was sent elsewhere or stands dry before it fetched them. */
function settle(state: GameState, col: Colony, fleet: readonly Unit[]): void {
  for (const l of [...(col.loads ?? [])]) {
    if (l.unit === undefined) continue;
    const u = fleet.find((x) => x.id === l.unit);
    if (!u) {
      if (l.step === 'way') perish(col, l, 'vehicle');
      else delete l.unit;
    } else if (l.step === 'ready' && (!hauls(u.vehicle!) || u.status === 'stalled')) {
      delete l.unit;
      l.hold = state.tick + RETRY_H * H;
    }
  }
}

/** One hour of the dispatcher: what waits is given to vehicles, before the teams take the rest. */
export function assignCarriers(state: GameState, st: PoliticalState, body: Body, col: Colony, roads: Roads, teams: number, hands: { idle: number; workforce: number } = { idle: 0, workforce: 1 }): void {
  for (const l of col.loads ?? []) delete l.ride;
  const fleet = carriers(state, st.id, body);
  if (!fleet.length) return settle(state, col, fleet);
  settle(state, col, fleet);
  const p = pricesOf(col, hands.idle, hands.workforce);
  let far = FAR_TRIPS;
  const by = col.haul?.mode === 'semi' ? col.haul.by : undefined;
  const free = col.haul?.mode === 'manual' ? [] : fleet.filter((u) => ready(state, u));
  if (free.length) supply(state, st, body, free);
  if (!col.loads) return;
  const groups = new Map<number, Load[]>();
  const n = body.sectors.length;
  for (const l of col.loads) {
    if (l.step !== 'ready' || l.a === l.b || l.unit !== undefined || state.tick < (l.hold ?? 0)) continue;
    const k = l.a * n + l.b;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  const top = (g: Load[]) => Math.max(...g.map((l) => rank(state.tick, l, col.haul)));
  const old = (g: Load[]) => Math.min(...g.map((l) => l.born));
  const ways = [...groups.values()].map((g) => ({ g: g.sort((x, y) => rank(state.tick, y, col.haul) - rank(state.tick, x, col.haul) || x.born - y.born || x.id - y.id), top: top(g), old: old(g), serve: new Set(col.loads!.filter((l) => l.unit !== undefined && l.a === g[0]!.a && l.b === g[0]!.b).map((l) => l.unit!)) })).sort((x, y) => y.top - x.top || x.old - y.old || x.g[0]!.id - y.g[0]!.id);
  for (const w of ways.slice(0, WAYS)) {
    const { a, b } = w.g[0]!;
    let left = w.g.reduce((s, l) => s + sumOf(l.stock), 0);
    const walk = roads(a, b);
    const clear = w.top < 2 && w.g.every((l) => l.for === 'clear');
    // Room of the vehicles that serve this way and come back for more: such goods wait for them, as long as nothing presses.
    let ride = clear && walk !== null && by === undefined ? fleet.reduce((s, u) => s + (w.serve.has(u.id) ? figuresOf(body, u.vehicle!).cargoT : 0), 0) : 0;
    while (free.length && left > 0) {
      if (left < MIN_LOAD_T && w.top < 2 && state.tick - w.old < MAX_WAIT_H * H) break;
      const byFoot = walk === null || teams <= 0 ? Infinity : (haulTicks(body, walk) / H) * Math.ceil(left / (teams * HAUL_TEAM_T));
      if (by === 'teams' && walk !== null) break;
      const onFoot = walk === null ? Infinity : footH(body, walk)! * p.labour;
      let best: { u: Unit; trip: Trip; v: number } | null = null;
      let tank: Unit | null = null;
      for (const u of free) {
        const trip = tripOf(body, u, a, b, Math.ceil(left), far > 0 ? { state, st } : undefined);
        if (!trip) continue;
        if (trip.stops) far--;
        const s = figuresOf(body, u.vehicle!);
        // Fuel that is fetched has to be far more than what fetching it burns: depots never live on each other's tanks.
        if (s.carrier && s.carrier !== 'battery' && w.g.every((l) => l.stock[s.carrier as Material]) && trip.burn * 3 > trip.t * 1000) continue;
        if (trip.need > u.vehicle!.fuel) {
          tank ??= u;
          continue;
        }
        // LOJİSTİK-1.1: what an hour of people is worth against tank and wear (sim/freight). Where every team is out, where nobody
        // gets there on foot, or where it is there sooner with urgent goods, the cost does not matter.
        const gain = onFoot === Infinity ? Infinity : onFoot - tripCost(p, s, u.vehicle!.look.cls, trip.burn, trip.km, body.climate?.tempK) / trip.t;
        if (by !== 'vehicles' && teams > 0) {
          if (trip.hours > byFoot + (clear ? CLEAR_SLACK_H : VEHICLE_SLACK_H)) continue;
          if (gain <= 0 && !(w.top >= 2 && trip.hours <= byFoot)) continue;
        }
        // Urgent goods go with whatever brings the most of them soonest, the others with whatever saves most in an hour of it.
        const v = w.top >= 2 || gain === Infinity ? trip.t / trip.hours : 1000 + (Math.max(0, gain) * trip.t) / trip.hours;
        if (!best || v > best.v) best = { u, trip, v };
      }
      if (!best) {
        // One that only lacks fuel fills up first.
        const v = tank?.vehicle;
        const dock = v ? docks(body, st.id, v, sectorOf(tank!.angle, n)).find((d) => fuelFor(body, figuresOf(body, v).burn100, d.dist) <= v.fuel) : undefined;
        if (v && dock && tank!.status === 'idle' && v.task.kind === 'idle') {
          v.task = { kind: 'refuel', dock: dock.sector };
          free.splice(free.indexOf(tank!), 1);
          if (clear) ride += figuresOf(body, v).cargoT;
          continue;
        }
        break;
      }
      const { u, trip } = best;
      free.splice(free.indexOf(u), 1);
      let hold = trip.t;
      for (const l of [...w.g]) {
        if (hold <= 0 || l.unit !== undefined || l.step !== 'ready') continue;
        const t = sumOf(l.stock);
        const x = t > hold ? splitLoad(state, col, l, hold) : l;
        x.unit = u.id;
        hold -= Math.min(t, hold);
      }
      left -= trip.t - hold;
      send(u, { kind: 'haul' });
    }
    for (const l of w.g) if (ride > 0 && l.step === 'ready' && l.unit === undefined && sumOf(l.stock) <= ride) {
      l.ride = true;
      ride -= sumOf(l.stock);
      left -= sumOf(l.stock);
    }
    // What is left goes on foot: those teams are not there for the next way.
    if (left > 0 && walk !== null) teams -= Math.ceil(left / HAUL_TEAM_T);
  }
}
/** A new task for an idle vehicle, or one that was only going home: it turns where it is. */
function send(u: Unit, task: VehicleData['task']): void {
  u.vehicle!.task = task;
  u.status = 'idle';
  u.targetAngle = null;
  delete u.vehicle!.why;
}

/**
 * Vehicles that stand in the field without fuel: a free one with a hold brings it. One that is itself on such an errand is
 * never helped by another errand (it calls the rescue crew of a depot), so no two of them ever wait for each other.
 */
function supply(state: GameState, st: PoliticalState, body: Body, free: Unit[]): void {
  const errand = (v: VehicleData): Id | null => (v.task.kind === 'supply' ? v.task.to : v.resume?.kind === 'supply' ? v.resume.to : null);
  const own = state.units.filter((u) => u.owner === st.id && u.bodyId === body.id && u.vehicle?.look);
  const helped = new Set(own.map((u) => errand(u.vehicle!)));
  for (const to of own) {
    if (!free.length) return;
    const w = to.vehicle!;
    if (w.rescue || w.retrofit || helped.has(to.id) || errand(w) !== null || !(to.status === 'stalled' || w.warn) || !wantsSupply(state, to)) continue;
    const at = sectorOf(to.angle, body.sectors.length);
    const can = free.map((u) => ({ u, d: docks(body, st.id, u.vehicle!, sectorOf(u.angle, body.sectors.length))[0] })).filter((x) => x.u !== to && x.d && mostLoad(body, x.u.vehicle!, x.d.sector, at) >= 500);
    const best = can.sort((x, y) => x.d!.dist - y.d!.dist || x.u.id - y.u.id)[0];
    if (!best) continue;
    free.splice(free.indexOf(best.u), 1);
    send(best.u, { kind: 'supply', to: to.id });
  }
}

/** Put what is aboard down at a depot tile: it lies there for its old destination and waits for other carriers. */
export function putDown(state: GameState, body: Body, col: Colony, u: Unit, sector: number): void {
  for (const l of aboard(col, u.id)) {
    delete l.unit;
    delete l.leave;
    l.hold = state.tick + RETRY_H * H;
    if (l.b === sector) Object.assign(l, { step: 'gate', at: state.tick });
    else Object.assign(l, { step: 'ready', a: sector, from: groundId(sector) });
  }
  delete u.vehicle!.haulT;
  setPace(body, u);
}
/** Hours an order waits for goods in a vehicle that stands dry where nobody can fetch them, before it asks again. */
export const STRANDED_H = 24;
/**
 * A vehicle that stands dry with goods aboard: on own land they go down there and others fetch them at once; elsewhere they stay
 * aboard, and after a day the order they were for asks again (they are brought to a depot when the vehicle drives once more).
 */
export function stranded(state: GameState, st: PoliticalState, body: Body, col: Colony, u: Unit, here: number): void {
  if (body.sectors[here]!.owner === st.id) return putDown(state, body, col, u, here);
  for (const l of aboard(col, u.id)) {
    if (l.order === undefined && l.vo === undefined) continue;
    if (l.hold === undefined || l.hold < l.leave!) l.hold = state.tick + STRANDED_H * H;
    else if (state.tick >= l.hold) {
      const at = depotTiles(body, u.owner, u.vehicle!, here)[0];
      unbook(col, l);
      l.for = 'home';
      if (at !== undefined) Object.assign(l, { b: at, to: placeOn(st, body, at) });
    }
  }
}
/** Loads not fetched yet are free for others again. */
export function unhand(state: GameState, col: Colony | undefined, id: Id): void {
  for (const l of col?.loads ?? []) if (l.unit === id && l.step === 'ready') {
    delete l.unit;
    l.hold = state.tick + H;
  }
}
/**
 * One hour of a vehicle that carries: the sector to drive to, or null when nothing is to be driven this hour.
 * `warn` is the vehicle's own message.
 */
export function haulRun(state: GameState, st: PoliticalState, body: Body, col: Colony, u: Unit, docked: boolean, here: number, warn: (why: string | null) => void): number | null {
  const v = u.vehicle!;
  const mine = (col.loads ?? []).filter((l) => l.unit === u.id);
  const on = mine.filter((l) => l.step === 'way');
  const home = (): number | null => {
    v.task = docked ? { kind: 'idle' } : { kind: 'return' };
    return docked ? null : (docks(body, u.owner, v, here)[0]?.sector ?? null);
  };
  const giveUp = (why: string): number | null => {
    unhand(state, col, u.id);
    for (const l of mine) if (l.step === 'ready') l.hold = state.tick + RETRY_H * H;
    v.haulAt = state.tick + RETRY_H * H;
    warn(why);
    v.why = why;
    return home();
  };
  const pass = classPass(body, v);
  const way = (i: number | null) => (i === null ? null : route(body.sectors.length, here, i, pass));
  if (!on.length) {
    if (!mine.length) return home();
    const spot = dockSpot(body, v, mine[0]!.a);
    if (!way(spot)) return giveUp('taşıma: yükün olduğu yere rota yok');
    if (spot !== here) return spot;
    // Loading: the goods leave the store now, the vehicle leaves next hour.
    for (const l of mine) {
      Object.assign(l, { step: 'way', leave: state.tick });
      noteWay(col, l);
    }
    v.haulT = mine.reduce((a, l) => a + sumOf(l.stock), 0);
    setPace(body, u);
    warn(null);
    return null;
  }
  // Nobody of ours there any more: no use to drive there.
  if (body.sectors[on[0]!.b]!.owner !== st.id) return turnBack(state, st, body, col, u, on, docked, here, warn);
  const spot = dockSpot(body, v, on[0]!.b);
  if (here !== spot && way(spot)) return spot;
  if (here !== spot) return turnBack(state, st, body, col, u, on, docked, here, warn);
  let moved = 0;
  for (const l of on) {
    const t = sumOf(l.stock);
    if (takeIn(st, body, col, l)) {
      moved += t;
      col.loads!.splice(col.loads!.indexOf(l), 1);
      continue;
    }
    moved += t - sumOf(l.stock);
    // Nobody of ours there any more: on to a depot with it.
    if (body.sectors[l.b]!.owner !== st.id) continue;
    delete l.unit;
    delete l.leave;
    Object.assign(l, { step: 'gate', at: state.tick });
  }
  if (!col.loads!.length) delete col.loads;
  if (moved) (v.log ??= { mapped: 0, assayed: 0, trips: 0, stuckH: 0 }).hauled = (v.log.hauled ?? 0) + moved;
  const left = aboard(col, u.id);
  v.haulT = left.reduce((a, l) => a + sumOf(l.stock), 0);
  if (!v.haulT) delete v.haulT;
  setPace(body, u);
  if (left.length) return turnBack(state, st, body, col, u, left, docked, here, warn);
  warn(null);
  return home();
}
/** The destination cannot be reached or is nobody's of ours any more: to the nearest depot the vehicle can reach. */
export function turnBack(state: GameState, st: PoliticalState, body: Body, col: Colony, u: Unit, on: readonly Load[], docked: boolean, here: number, warn: (why: string | null) => void): number | null {
  const v = u.vehicle!;
  const at = docked ? depotTiles(body, u.owner, v, here)[0] : undefined;
  if (at !== undefined) {
    for (const l of on) if (body.sectors[l.b]!.owner !== st.id) {
      unbook(col, l);
      Object.assign(l, { for: 'home', b: at, to: placeOn(st, body, at) });
    }
    putDown(state, body, col, u, at);
    v.task = { kind: 'idle' };
    warn(null);
    return null;
  }
  const d = docks(body, u.owner, v, here)[0];
  if (d) return d.sector;
  warn('taşıma: ne hedefe ne bir depoya yol var; yük araçta bekliyor');
  return null;
}

/** A vehicle on a route the player gave it: the next load is set aside as soon as there is enough for it and room at the other end. */
export function nextRun(state: GameState, st: PoliticalState, body: Body, col: Colony, u: Unit): void {
  const v = u.vehicle!;
  const r = v.run!;
  const trip = tripOf(body, u, r.a, r.b, figuresOf(body, v).cargoT, { state, st });
  const say = (why: string) => void (v.why = why);
  if (body.sectors[r.a]!.owner !== st.id || body.sectors[r.b]!.owner !== st.id) return say('rota: uçlardan biri artık sizin değil');
  if (!trip) return say('rota: araç yükle gidip dönemez (yol veya menzil yok)');
  if (trip.need > v.fuel) return say('rota: depo doluyor (yakıt/şarj)');
  const to = placeOn(st, body, r.b);
  const room = roomOf(st, body, col, to, r.b);
  let left = Math.min(trip.t, room);
  if (left < Math.min(MIN_LOAD_T, trip.t)) return say(`rota: s${r.b} dolu`);
  // The class asked for, or whatever lies there most; never what the plants there take themselves.
  const from = storesAt(col, r.a);
  const over = (m: Material) => from.reduce((a, s) => a + Math.max(0, (s.stock[m] ?? 0) - (s.want?.[m] ?? 0)), 0);
  const list = r.m ? [r.m] : [...MATERIALS].filter((m) => over(m) > 0).sort((x, y) => over(y) - over(x));
  if (list.reduce((a, m) => a + over(m), 0) < Math.min(MIN_LOAD_T, left)) return say(`rota: s${r.a} yerinde taşınacak ${r.m ? 'malzeme' : 'fazla'} yok`);
  for (const m of list) for (const s of from) {
    const k = Math.min(left, Math.max(0, (s.stock[m] ?? 0) - (s.want?.[m] ?? 0)));
    if (k <= 0) continue;
    const lot: Lot = { stock: {} };
    draw(col, s, m, k, lot);
    newLoad(state, col, s, r.b, lot, { to, for: 'manual', prio: 2, unit: u.id });
    left -= k;
  }
  delete v.why;
  v.task = { kind: 'haul' };
}

// ------------------------------------------------------------------ advice

/** Hours in a row the carriers do not keep up (counted down again when they do): what asks for a vehicle. */
export function strainHour(state: GameState, col: Colony, teams: number, busy: number): void {
  let old = 0;
  for (const l of col.loads ?? []) if (l.step === 'ready' && l.a !== l.b && l.unit === undefined && state.tick - l.born >= 4 * H) old += sumOf(l.stock);
  const next = Math.max(0, Math.min(STRAIN_MAX, (col.strain ?? 0) + (old >= STRAIN_T || (teams > 0 && busy * 4 >= teams * 3 && old > 0) ? 1 : -1)));
  if (next) col.strain = next;
  else delete col.strain;
}
export interface CarrierAdvice {
  cls: VehicleClass;
  /** Ready template that suits this world. */
  tpl: string;
  /** Tonnes a day it would take over, hours of people a day that frees, and days until it has paid for itself (0: nobody else gets there). */
  tpd: number;
  people: number;
  days: number;
  have: number;
  why: string;
  /** It serves a way on which goods lie because nobody fetches them. */
  relief: boolean;
}
/** The longest stretch between two own docks of a class on a way: what the tank has to do when it is filled up under way. */
const gapOn = (body: Body, owner: Id, h: Hauler) => (from: number, to: number): number | null => {
  const n = body.sectors.length;
  const r = route(n, from, to, h.pass);
  if (!r) return null;
  const at = docks(body, owner, h.look, from).map((d) => (r.dir > 0 ? (d.sector - from + n) % n : (from - d.sector + n) % n)).filter((x) => x > 0 && x <= r.dist).sort((x, y) => x - y);
  return Math.max(...[...at, r.dist].map((x, i, l) => x - (i ? l[i - 1]! : 0)));
};
/** Whether one gets empty from where it stands to a way's goods: over dry land or water of its kind, from dock to dock on a tank. */
function getsTo(body: Body, owner: Id, h: Hauler, here: number, to: number): boolean {
  const gap = here === to ? 0 : gapOn(body, owner, h)(here, to);
  return gap !== null && (fuelFor(body, tripBurn(h.empty), gap) + 2 * h.empty.climb) * SAFETY_PERMILLE <= h.empty.fuelCap * 1000;
}
/**
 * The carrier that pays for itself soonest, or null: LOJİSTİK-1.1 (DEC-0113) one cost model for the player's advice, the
 * player's standing leave and the AI (sim/freight). What the vehicles that are there can do is taken off first, so each
 * further one is asked about what is left; one at a time, and none while another is being made.
 */
export function carrierAdvice(state: GameState, st: PoliticalState, body: Body, col: Colony, can: (cls: VehicleClass) => boolean = () => true): CarrierAdvice | null {
  return bestOf((carrierOptions(state, st, body, col, can) ?? []).filter((a) => a.days <= paysWithin(a)));
}
/** Days a carrier may take to pay for itself: twice as long where goods lie because nobody can fetch them. */
export const paysWithin = (a: Pick<CarrierAdvice, 'relief'>): number => PAYS_DAYS * (a.relief ? 2 : 1);
/** Where nobody gets on foot the one that moves most is worth most; else the one that pays soonest. */
export function bestOf(list: readonly CarrierAdvice[]): CarrierAdvice | null {
  let best: CarrierAdvice | null = null;
  for (const a of list) if (!best || a.days < best.days || (a.days === best.days && a.tpd > best.tpd)) best = a;
  return best;
}
/** Every carrier that would save something on what is left to carry, with the days until it has paid for itself; null: nothing to ask about. */
export function carrierOptions(state: GameState, st: PoliticalState, body: Body, col: Colony, can: (cls: VehicleClass) => boolean = () => true): CarrierAdvice[] | null {
  const ways = freightWays(col);
  if (!ways.length || col.haul?.by === 'teams') return null;
  const book = st.vehicles?.blueprints ?? [];
  const role = (id: Id) => book.find((b) => b.id === id)?.role;
  if ((col.vehicleOrders ?? []).some((o) => o.kind === 'build' && role(o.bp) === 'transport') || (col.finals ?? []).some((o) => o.kind === 'vehicle' && o.made < o.count && (o.role ?? (o.bp !== undefined ? role(o.bp) : undefined)) === 'transport')) return null;
  const f = colonyFlows(state, st, col);
  const p = pricesOf(col, f.idle, f.workforce);
  const roads = roadsOf(state, body, st.id);
  // What is to be carried while the depots fill, and what will be after that: the vehicles that are there come off both.
  const { days: fill, after } = outlook(col);
  const until = ways.map((w) => {
    const id = placeOn(st, body, w.b);
    return Math.min(fill, isDepot(body, id, w.b) && after < 1 ? roomOf(st, body, col, id, w.b) / (w.tpd * (1 - after)) : Infinity);
  });
  const spans = SPANS_D.slice(1).map((end, k) => {
    const [from, len] = [SPANS_D[k]!, end - SPANS_D[k]!];
    return { share: len / PAYS_DAYS, left: ways.map((w, i) => w.tpd * (after + (1 - after) * Math.max(0, Math.min(1, (until[i]! - from) / len)))) };
  });
  const fleet = carriers(state, st.id, body).filter((u) => !u.vehicle!.lock && !u.vehicle!.run);
  for (const u of fleet) {
    const h = haulerOf(body, u.vehicle!.look);
    // One that stands about could do the ways it can do: no second one for those before it is on the road itself.
    const idle = u.status === 'idle' && u.vehicle!.task.kind === 'idle' && !aboard(col, u.id).length;
    const here = sectorOf(u.angle, body.sectors.length);
    const its = ways.map((w) => {
      const s = dockSpot(body, u.vehicle!, w.a);
      return s !== null && getsTo(body, st.id, h, here, s);
    });
    if (idle) ways.forEach((w, i) => its[i] && runOf(body, h, p, w.a, w.b, gapOn(body, st.id, h)) && spans.forEach((x) => (x.left[i] = 0)));
    else for (const x of spans) {
      const can = x.left.map((v, i) => (its[i] ? v : 0));
      dayOf(body, h, p, ways, can, roads, true, gapOn(body, st.id, h));
      can.forEach((v, i) => its[i] && (x.left[i] = v));
    }
  }
  const strained = (col.strain ?? 0) >= STRAIN_H;
  const lying = new Map<string, number>();
  if (strained) for (const l of col.loads ?? []) if (l.step === 'ready' && l.unit === undefined && state.tick - l.born >= 4 * H) lying.set(wayKey(l.a, l.b), (lying.get(wayKey(l.a, l.b)) ?? 0) + sumOf(l.stock));
  const style = styleOf(st);
  const out: CarrierAdvice[] = [];
  for (const cls of VEHICLE_CLASSES) if (can(cls)) for (const t of readyTemplates(state, st, body, cls, 'transport')) {
    if (t.issues.length || t.unfit) continue;
    const look = asLook({ cls, style, parts: t.parts, seed: 0, ...(t.mats ? { mats: t.mats } : {}), ...(t.pieces ? { pieces: t.pieces } : {}) });
    const h = haulerOf(body, look);
    // It leaves the works that can make it (or would be built beside a depot) and has to get from there to the goods.
    const from = facilities(body, st.id, style, look).map((i) => spawnSector(body, look, i)).filter((i): i is number => i !== null);
    const near = ways.map((w) => {
      const s = dockSpot(body, look, w.a);
      return s !== null && (!from.length || from.some((x) => getsTo(body, st.id, h, x, s)));
    });
    const day = { saves: 0, people: 0, t: 0, only: false };
    for (const x of spans) {
      const d = dayOf(body, h, p, ways, x.left.map((v, i) => (near[i] ? v : 0)), roads, false, gapOn(body, st.id, h));
      day.saves += d.saves * x.share;
      day.people += d.people * x.share;
      day.t += d.t * x.share;
      day.only ||= d.only;
    }
    if (day.saves <= 0) continue;
    const relief = ways.some((w, i) => near[i] && (lying.get(wayKey(w.a, w.b)) ?? 0) >= STRAIN_T && runOf(body, h, p, w.a, w.b, gapOn(body, st.id, h)) !== null);
    const days = day.only ? 0 : Math.ceil(billOf(p, h.empty.cost) / day.saves);
    out.push({ cls, tpl: t.id, tpd: Math.round(day.t * 10) / 10, people: Math.round(day.people / 24), days, have: fleet.length, relief, why: day.only ? 'ekiplerin geçemediği yolda tek çözüm' : relief ? `taşıma ${col.strain} saattir yetişmiyor` : 'düzenli yükte ekipten ucuz' });
  }
  return out;
}

// ------------------------------------------------------------------ the player's hand

/** What the player may say about transport. Nothing of it is ever needed: without a word everything goes by itself. */
export type HaulCommand =
  /** Who decides: all automatic, automatic with the player's wishes (who carries, what first), or only what paid orders and docks need. */
  | { type: 'haul'; op: 'mode'; bodyId: Id; mode: HaulPolicy['mode'] | 'auto'; by?: 'teams' | 'vehicles'; first?: LoadFor }
  /** LOJİSTİK-1.1: the player's leave to order a carrier wherever the cost model says it pays for itself. */
  | { type: 'haul'; op: 'invest'; bodyId: Id; on: boolean }
  /** Keep vehicles to oneself, or give them back to the automation. */
  | { type: 'haul'; op: 'lock'; unitIds: Id[]; on: boolean }
  /** Keep the goods of a tile where they are: the automation takes nothing out of its stores but for paid orders. */
  | { type: 'haul'; op: 'keep'; bodyId: Id; sector: number; on: boolean }
  /** A standing route for one vehicle (`a` absent: ends it). */
  | { type: 'haul'; op: 'route'; unitId: Id; a?: number; b?: number; m?: Material }
  /** One load by hand, with a chosen vehicle or with whoever is free. */
  | { type: 'haul'; op: 'send'; bodyId: Id; a: number; b: number; m: Material; t: number; unitId?: Id }
  | { type: 'haul'; op: 'cancel'; bodyId: Id; loadId: Id };

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
/** Structure of a command (no state). */
export function haulShape(c: Record<string, unknown>): string | null {
  switch (c.op) {
    case 'mode':
      if (!isInt(c.bodyId) || !['auto', 'semi', 'manual'].includes(c.mode as string)) return 'haul.mode needs bodyId and auto, semi or manual';
      if (c.by !== undefined && c.by !== 'teams' && c.by !== 'vehicles') return 'haul.by must be teams or vehicles';
      return c.first === undefined || (LOAD_FOR as readonly unknown[]).includes(c.first) ? null : 'haul.first unknown';
    case 'invest':
      return isInt(c.bodyId) && typeof c.on === 'boolean' ? null : 'haul.invest needs bodyId and on';
    case 'lock':
      return Array.isArray(c.unitIds) && c.unitIds.length > 0 && c.unitIds.length <= 64 && c.unitIds.every(isInt) && typeof c.on === 'boolean' ? null : 'haul.lock needs unitIds and on';
    case 'keep':
      return isInt(c.bodyId) && isInt(c.sector) && typeof c.on === 'boolean' ? null : 'haul.keep needs bodyId, sector and on';
    case 'route':
      if (!isInt(c.unitId) || (c.a === undefined) !== (c.b === undefined) || (c.a !== undefined && (!isInt(c.a) || !isInt(c.b)))) return 'haul.route needs unitId and two tiles or none';
      return c.m === undefined || MATERIALS.includes(c.m as Material) ? null : 'haul.m unknown';
    case 'send':
      if (!isInt(c.bodyId) || !isInt(c.a) || !isInt(c.b) || !isInt(c.t) || c.t < 1 || c.t > 1_000_000 || (c.unitId !== undefined && !isInt(c.unitId))) return 'haul.send needs bodyId, two tiles and whole tonnes';
      return MATERIALS.includes(c.m as Material) ? null : 'haul.m unknown';
    case 'cancel':
      return isInt(c.bodyId) && isInt(c.loadId) ? null : 'haul.cancel needs bodyId and loadId';
    default:
      return 'haul.op unknown';
  }
}
/** A vehicle with a hold of the issuer, or why not. */
function hauler(state: GameState, issuer: Id, id: Id): { u: Unit; body: Body } | string {
  const u = state.units.find((x) => x.id === id);
  if (!u?.vehicle?.look || u.owner !== issuer) return `araç ${id} sizin değil`;
  const body = findBody(state, u.bodyId)!;
  if (!figuresOf(body, u.vehicle).holdT) return `araç ${id}: yük taşıyamaz (yük bölmeli tasarım gerekir)`;
  return u.vehicle.retrofit ? `araç ${id} güncelleniyor` : { u, body };
}
const reach = (state: GameState, st: PoliticalState, body: Body, u: Unit, a: number, b: number, t: number): string | null => {
  const trip = tripOf(body, u, a, b, t, { state, st });
  return trip ? null : `araç ${u.id}: yükle oraya gidip dönemez (yol, menzil veya kaldırma yetmiyor; yolda yakıtlı depo da yok)`;
};
export function haulCheck(state: GameState, issuer: Id, c: HaulCommand): string | null {
  const st = state.states.find((x) => x.id === issuer);
  if (!st?.life) return 'koloniniz yok';
  if (c.op === 'lock') {
    for (const id of c.unitIds) {
      const h = hauler(state, issuer, id);
      if (typeof h === 'string') return h;
    }
    return null;
  }
  if (c.op === 'route') {
    const h = hauler(state, issuer, c.unitId);
    if (typeof h === 'string') return h;
    if (c.a === undefined) return h.u.vehicle!.run ? null : `araç ${c.unitId}: rotası yok`;
    if (!colonyOf(st, h.body.id)) return 'bu gövdede koloniniz yok';
    if (c.a === c.b || h.body.sectors[c.a]?.owner !== issuer || h.body.sectors[c.b!]?.owner !== issuer) return 'rota iki farklı kendi karonuz arasında olmalı';
    return reach(state, st, h.body, h.u, c.a, c.b!, 1);
  }
  const col = colonyOf(st, c.bodyId);
  const body = findBody(state, c.bodyId);
  if (!col || !body) return 'bu gövdede koloniniz yok';
  if (c.op === 'mode' || c.op === 'invest') return null;
  if (c.op === 'keep') return body.sectors[c.sector]?.owner === issuer && storesAt(col, c.sector).length ? null : 'bu karoda deponuz yok';
  if (c.op === 'cancel') {
    const l = col.loads?.find((x) => x.id === c.loadId);
    if (!l || l.step === 'back') return `yük ${c.loadId} yok`;
    if (l.order !== undefined || l.vo !== undefined) return 'bu yük ödenmiş bir emrin malzemesi: önce emri iptal edin';
    return l.step === 'gate' || l.for === 'home' ? 'yük zaten iniyor' : body.sectors[l.a]!.owner === issuer ? null : 'yükün çıktığı karo artık sizin değil';
  }
  if (c.a === c.b || body.sectors[c.a]?.owner !== issuer || body.sectors[c.b]?.owner !== issuer) return 'taşıma iki farklı kendi karonuz arasında olmalı';
  const have = storesAt(col, c.a).reduce((a, s) => a + (s.stock[c.m] ?? 0), 0);
  if (have < c.t) return `s${c.a}: ${MATERIAL_LABEL[c.m]} ${have}/${c.t} t`;
  const room = roomOf(st, body, col, placeOn(st, body, c.b), c.b);
  if (room < c.t) return `s${c.b}: yer yok (${Math.max(0, room)}/${c.t} t)`;
  if (c.unitId === undefined) return null;
  const h = hauler(state, issuer, c.unitId);
  if (typeof h === 'string') return h;
  const v = h.u.vehicle!;
  if (h.body !== body || v.task.kind !== 'idle' || v.haulT || v.cargo || v.run || h.u.status !== 'idle') return `araç ${c.unitId} boşta değil`;
  const trip = tripOf(body, h.u, c.a, c.b, c.t, { state, st });
  if (!trip) return reach(state, st, body, h.u, c.a, c.b, c.t);
  if (trip.t < c.t) return `araç ${c.unitId}: bu yolda en çok ${trip.t} t taşır`;
  return trip.need > v.fuel ? `araç ${c.unitId}: yakıt/şarj yetmiyor (${v.fuel}/${trip.need})` : null;
}
export function applyHaul(state: GameState, issuer: Id, c: HaulCommand): void {
  const st = state.states.find((x) => x.id === issuer)!;
  if (c.op === 'lock') {
    for (const u of state.units) if (c.unitIds.includes(u.id) && u.vehicle) {
      if (!c.on) delete u.vehicle.lock;
      else {
        u.vehicle.lock = true;
        unhand(state, colonyOf(st, u.bodyId), u.id);
      }
      delete u.vehicle.haulAt;
    }
    return;
  }
  if (c.op === 'route') {
    const v = state.units.find((x) => x.id === c.unitId)!.vehicle!;
    delete v.why;
    if (c.a === undefined) delete v.run;
    else v.run = { a: c.a, b: c.b!, ...(c.m ? { m: c.m } : {}) };
    return;
  }
  const col = colonyOf(st, c.bodyId)!;
  const body = findBody(state, c.bodyId)!;
  if (c.op === 'invest') {
    if (c.on) col.invest = true;
    else delete col.invest;
  } else if (c.op === 'mode') {
    if (c.mode === 'auto') delete col.haul;
    else col.haul = { mode: c.mode, ...(c.mode === 'semi' && c.by ? { by: c.by } : {}), ...(c.mode === 'semi' && c.first ? { first: c.first } : {}) };
  } else if (c.op === 'keep') {
    for (const s of storesAt(col, c.sector)) if (c.on) s.keep = true;
    else delete s.keep;
  } else if (c.op === 'send') {
    let left = c.t;
    for (const s of storesAt(col, c.a)) {
      const k = Math.min(left, s.stock[c.m] ?? 0);
      if (k <= 0) continue;
      const lot: Lot = { stock: {} };
      draw(col, s, c.m, k, lot);
      newLoad(state, col, s, c.b, lot, { to: placeOn(st, body, c.b), for: 'manual', prio: 2, ...(c.unitId !== undefined ? { unit: c.unitId } : {}) });
      left -= k;
    }
    if (c.unitId !== undefined) send(state.units.find((x) => x.id === c.unitId)!, { kind: 'haul' });
  } else {
    const l = col.loads!.find((x) => x.id === c.loadId)!;
    if (l.step === 'ready') return putBack(st, body, col, l);
    // On the road: it turns round where it is and is put down where it came from.
    Object.assign(l, { a: l.b, b: l.a, to: placeOn(st, body, l.a), for: 'home' });
    if (l.unit === undefined) {
      const gone = Math.max(0, state.tick - l.leave!);
      Object.assign(l, { leave: Math.max(0, state.tick - Math.max(0, l.at! - l.leave! - gone)), at: state.tick + Math.max(1, gone) });
    }
  }
}
