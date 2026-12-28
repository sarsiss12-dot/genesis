/**
 * LOJİSTİK-1 (DEC-0109, DEC-0110): material on the move inside one body. The player never has to order any of it: building
 * sites, vehicle works, plants, docks and full yards ask, and this file sets loads aside, sends them and takes them in.
 *
 * - A load is set aside out of a store in one step (`ready`: it still lies there, but is nobody else's), leaves it when
 *   carriers are free (`way`), and is taken in where there is room (`gate` until then). Carriers are busy until they are back.
 * - Carrier teams are people of the construction and upkeep job; the way takes time by its length. That is slow and takes
 *   hands, but needs no vehicle, so no colony can lock itself out of building its first one.
 * - Nothing is moved without a load, nothing is lost on the way but by a documented cause.
 */
import { assignCarriers, strainHour } from './carriers';
import { freightHour, noteWay } from './freight';
import { crewPass, walk } from './economy';
import { findComplex } from './macro';
import { mixQuality, qualityOf, tidyQuality } from './processes';
import { addTo, booked, draw, fuelCap, groundId, HAUL_CREW, HAUL_TEAM_T, isDepot, lose, openStore, pairs, put, putLot, rank, Rooms, roomOf, storeCap, storeOf, sumOf, teamsBusy, tidyStores, tileStore } from './stores';
import { MATERIALS, type Body, type Colony, type GameState, type Id, type Load, type LoadFor, type LossKind, type Lot, type Material, type MaterialMap, type PoliticalState, type Store } from './types';

/** Pace of a loaded team over ground (km/h, the crews' own scale), and what loading and unloading takes (minutes). */
export const HAUL_KMH = 450;
export const HANDLING_MIN = 30;
/** Loads smaller than this (t) wait for more to go along, but no longer than the hours below. */
export const MIN_LOAD_T = 5;
export const MAX_WAIT_H = 6;
/** New loads a colony plans in an hour. */
export const NEW_LOADS = 24;
/** Loads for plants and clearing are set aside only as far ahead as the teams carry in so many trips. */
export const QUEUE_TRIPS = 2;
/** A load that finds no room looks for another store after so many hours. */
export const GATE_H = 12;
/** Yards are cleared above this share of their room (permille) down to the lower one. */
export const CLEAR_ABOVE = 500;
export const CLEAR_TO = 200;

const H = 60;
/** Ways over the ground of a body for the carriers of a state: tiles between two places, or null where none is passable. */
export type Roads = (a: number, b: number) => number | null;
export function roadsOf(state: GameState, body: Body, owner: Id): Roads {
  const n = body.sectors.length;
  const pass = crewPass(state, owner, body);
  const open: (boolean | undefined)[] = [];
  const ok = (i: number): boolean => (open[i] ??= pass(i));
  const known = new Map<number, number | null>();
  return (a, b) => {
    if (a === b) return 0;
    const k = a < b ? a * n + b : b * n + a;
    let d = known.get(k);
    // The way there is the way back: both ends must be passable.
    if (d === undefined) known.set(k, (d = ok(a) && ok(b) ? walk(n, a, b, ok) : null));
    return d;
  };
}
export const tileKm = (body: Body): number => (2 * Math.PI * body.radiusKm) / body.sectors.length;
export const haulTicks = (body: Body, dist: number): number => Math.max(1, Math.ceil(HANDLING_MIN / H + (dist * tileKm(body)) / HAUL_KMH)) * H;

const loadsOf = (col: Colony): Load[] => (col.loads ??= []);
const drop = (col: Colony, l: Load): void => {
  const i = col.loads?.indexOf(l) ?? -1;
  if (i >= 0) col.loads!.splice(i, 1);
  if (!col.loads?.length) delete col.loads;
};
/** Stores in the order material for a tile is taken from them: nearest first, those out of reach of the teams last. */
const near = (col: Colony, roads: Roads, sector: number): { s: Store; d: number }[] =>
  col.stores.map((s) => ({ s, d: roads(s.sector, sector) ?? Infinity })).sort((a, b) => (a.d === b.d ? 0 : a.d - b.d) || a.s.sector - b.s.sector || a.s.id - b.s.id);
/** Tonnes of a class a store has beyond what its own plants and docks take in the coming day. */
const beyond = (s: Store, m: Material): number => Math.max(0, (s.stock[m] ?? 0) - (s.want?.[m] ?? 0) - (s.call?.[m] ?? 0));
/** The same for the automation, which leaves a store the player keeps alone. */
const spare = (s: Store, m: Material): number => (s.keep ? 0 : beyond(s, m));
export const newLoad = (state: GameState, col: Colony, s: Store, b: number, lot: Lot, more: Partial<Load> & { for: LoadFor; prio: Load['prio'] }): Load => {
  const l: Load = { id: state.nextId++, step: 'ready', a: s.sector, b, from: s.id, born: state.tick, ...more, ...lot };
  loadsOf(col).push(l);
  return l;
};

// ------------------------------------------------------------------ bills

/**
 * Set a bill aside for a place of work, whole or (without `part`) not at all. What lies on the tile itself is handed over at
 * once (`site`), the rest is set aside in the nearest stores as loads. `lot` is all of it together, for its quality.
 */
/** Hours until what an order waits for stands at its works: what is on the road by its clock, the rest a whole trip from now. */
export function comingH(state: GameState, st: PoliticalState, body: Body, col: Colony, vo: Id): number {
  const roads = roadsOf(state, body, st.id);
  let t = 0;
  for (const l of col.loads ?? []) if (l.vo === vo && l.step !== 'back') t = Math.max(t, l.step === 'way' && l.unit === undefined ? l.at! - state.tick : haulTicks(body, roads(l.a, l.b) ?? 0));
  return Math.ceil(t / H);
}
/** Hours a bill takes to come to a tile when it goes out now: the farthest of the stores nearest to it that have each part of it. */
export function bringH(state: GameState, st: PoliticalState, body: Body, col: Colony, sector: number, cost: MaterialMap): number {
  const from = near(col, roadsOf(state, body, st.id), sector);
  let t = 0;
  for (const [m, v] of pairs(cost)) {
    const at = from.find(({ s }) => (s.stock[m] ?? 0) >= v) ?? from.find(({ s }) => isDepot(body, s.id, s.sector));
    if (at && at.s.sector !== sector && at.d !== Infinity) t = Math.max(t, haulTicks(body, at.d));
  }
  return Math.ceil(t / H);
}
export function setAside(state: GameState, st: PoliticalState, body: Body, col: Colony, sector: number, cost: MaterialMap, to: { order: Id } | { vo: Id }, prio: Load['prio'], part = false): { site: MaterialMap; lot: Lot } | null {
  const from = near(col, roadsOf(state, body, st.id), sector);
  const picks = new Map<Store, MaterialMap>();
  for (const [m, v] of pairs(cost)) {
    let left = v;
    // First what no plant waits for, then, if it must be, what one does.
    for (const all of [false, true])
      for (const { s } of from) {
        if (left <= 0) break;
        const t = Math.min(left, (all ? (s.stock[m] ?? 0) : beyond(s, m)) - (picks.get(s)?.[m] ?? 0));
        if (t <= 0) continue;
        if (!picks.has(s)) picks.set(s, {});
        addTo(picks.get(s)!, m, t);
        left -= t;
      }
    if (left > 0 && !part) return null;
  }
  const out: { site: MaterialMap; lot: Lot } = { site: {}, lot: { stock: {} } };
  for (const { s } of from) {
    const got = picks.get(s);
    if (!got) continue;
    const lot: Lot = { stock: {} };
    for (const m of MATERIALS) if (got[m]) draw(col, s, m, got[m], lot);
    for (const [m, v] of pairs(lot.stock)) {
      mixQuality(out.lot, m, v, qualityOf(lot, m));
      addTo(out.lot.stock, m, v);
      if (s.sector === sector) addTo(out.site, m, v);
    }
    if (s.sector !== sector) newLoad(state, col, s, sector, lot, { ...to, for: 'site', prio });
  }
  return out;
}
/** Tonnes set aside for an order that are not there yet. */
export function awaited(col: Colony, to: { order: Id } | { vo: Id }): MaterialMap {
  const out: MaterialMap = {};
  for (const l of col.loads ?? []) if (l.step !== 'back' && ('order' in to ? l.order === to.order : l.vo === to.vo)) for (const [m, v] of pairs(l.stock)) addTo(out, m, v);
  return out;
}
/**
 * An order ended before all of its loads came: what still lies in its store is free there again, what is on the road goes on
 * to the tile and is put down there. Returns what was not at the site (it must not be paid back once more).
 */
export function release(st: PoliticalState, body: Body, col: Colony, to: { order: Id } | { vo: Id }): MaterialMap {
  const out: MaterialMap = {};
  for (const l of [...(col.loads ?? [])]) {
    if (l.step === 'back' || !('order' in to ? l.order === to.order : l.vo === to.vo)) continue;
    for (const [m, v] of pairs(l.stock)) addTo(out, m, v);
    if (l.step === 'ready') {
      putBack(st, body, col, l);
      continue;
    }
    delete l.order;
    delete l.vo;
    l.for = 'home';
  }
  return out;
}
/** What is left at a place of work on ground that is not one's own goes to the nearest depot the way every load does: it is on the road, never at two places. */
export function carryHome(state: GameState, st: PoliticalState, body: Body, col: Colony, sector: number, mats: MaterialMap, permille = 1000): void {
  const roads = roadsOf(state, body, st.id);
  const stock: MaterialMap = {};
  for (const [m, v] of pairs(mats)) addTo(stock, m, Math.floor((v * permille) / 1000));
  if (!Object.keys(stock).length) return;
  const d = depotsFrom(st, body, roads, sector)[0];
  if (!d) return lose(col, 'tile', stock);
  loadsOf(col).push({ id: state.nextId++, step: 'way', a: sector, b: d.sector, from: groundId(sector), to: d.id, for: 'home', prio: 1, born: state.tick, stock, leave: state.tick, at: state.tick + haulTicks(body, d.d) });
}
/** A load that has not left yet is no load any more: its goods are free in their store again. */
export function putBack(st: PoliticalState, body: Body, col: Colony, l: Load): void {
  putLot(col, home(st, body, col, l), l);
  drop(col, l);
}
/** The store a waiting load still lies in. */
const home = (st: PoliticalState, body: Body, col: Colony, l: Load): Store => storeOf(col, l.from) ?? (l.from < 0 || !!findComplex(body.sectors[l.a], l.from) ? openStore(col, l.from, l.a) : tileStore(st, body, col, l.a));

// ------------------------------------------------------------------ the hour

/** Take in what a load brings, as far as there is room. Returns true when nothing is left of it. */
export function takeIn(st: PoliticalState, body: Body, col: Colony, l: Load): boolean {
  if (l.order !== undefined) {
    const o = col.orders.find((x) => x.id === l.order);
    if (o) {
      for (const [m, v] of pairs(l.stock)) addTo(o.held, m, v);
      l.stock = {};
      return true;
    }
  }
  if (l.vo !== undefined && col.vehicleOrders?.some((o) => o.id === l.vo)) {
    l.stock = {};
    return true;
  }
  const sec = body.sectors[l.b]!;
  if (sec.owner !== st.id) return false;
  const known = l.to !== undefined && (l.to < 0 || !!findComplex(sec, l.to));
  const s = known ? openStore(col, l.to!, l.b) : tileStore(st, body, col, l.b);
  // What comes back from a site has no other place than the tile: it is put down there in any case.
  let room = l.for === 'home' ? Infinity : roomOf(st, body, col, s.id, s.sector) + (l.to === s.id ? sumOf(l.stock) : 0);
  const cap = storeCap(st, body, s.id, s.sector);
  for (const [m, v] of pairs({ ...l.stock })) {
    const t = Math.min(v, Math.max(0, room), m === 'fuel' && room < Infinity ? Math.max(0, fuelCap(cap) - (s.stock.fuel ?? 0)) : v);
    if (t <= 0) continue;
    mixQuality(s, m, t, qualityOf(l, m));
    put(col, s, m, t);
    addTo(l.stock, m, -t);
    room -= t;
  }
  return !Object.keys(l.stock).length;
}
/** Depots by their way from a tile, nearest first. */
export function depotsFrom(st: PoliticalState, body: Body, roads: Roads, sector: number): { id: Id; sector: number; d: number }[] {
  const out: { id: Id; sector: number; d: number }[] = [];
  for (const sec of body.sectors) {
    if (sec.owner !== st.id || !(sec.centre || sec.buildings.storage || sec.undergroundBuildings.storage || sec.macro)) continue;
    let d: number | null | undefined;
    for (const id of [groundId(sec.index), ...(sec.macro ?? []).map((c) => c.id)]) {
      if (!isDepot(body, id, sec.index)) continue;
      if (d === undefined) d = roads(sector, sec.index);
      if (d !== null) out.push({ id, sector: sec.index, d });
    }
  }
  return out.sort((a, b) => a.d - b.d || a.sector - b.sector || a.id - b.id);
}
/** One hour of all loads of a colony: arrivals, new requests, departures. `crew`: people carrying this hour. */
export function haulHour(state: GameState, st: PoliticalState, body: Body, col: Colony, crew: number, hands?: { idle: number; workforce: number }): void {
  tidyStores(st, body, col);
  const roads = roadsOf(state, body, st.id);
  freightHour(col);
  const teams = Math.floor(crew / HAUL_CREW);
  for (const l of [...(col.loads ?? [])]) arrive(state, st, body, col, l, roads);
  request(state, st, body, col, roads, teams);
  // What docks and plants lack is asked anew every hour.
  for (const s of col.stores) delete s.call;
  // Vehicles take what they carry sooner, or what no team can reach; the teams take the rest.
  assignCarriers(state, st, body, col, roads, teams - teamsBusy(col), hands);
  depart(state, body, col, roads, teams);
  strainHour(state, col, teams, teamsBusy(col));
}

/** A load is gone for good: written down by cause, and what waited for it learns that it has to ask again. */
export function perish(col: Colony, l: Load, why: LossKind): void {
  lose(col, why, l.stock);
  unbook(col, l);
  drop(col, l);
}
/** A load will not reach the order it was set aside for: the order learns that it has to ask again (a building site sees it by itself). */
export function unbook(col: Colony, l: Load): void {
  const o = l.vo === undefined ? undefined : col.vehicleOrders?.find((x) => x.id === l.vo);
  if (o) for (const [m, v] of pairs(l.stock)) addTo((o.lack ??= {}), m, v);
  delete l.order;
  delete l.vo;
}
function arrive(state: GameState, st: PoliticalState, body: Body, col: Colony, l: Load, roads: Roads): void {
  if (l.step === 'ready') {
    if (body.sectors[l.a]!.owner === st.id) return;
    // The tile it lay on is lost, and it with it.
    return perish(col, l, 'tile');
  }
  // With a vehicle it arrives when the vehicle does.
  if (l.unit !== undefined || (l.step !== 'gate' && state.tick < l.at!)) return;
  if (l.step === 'back') return drop(col, l);
  const first = l.step === 'way';
  if (takeIn(st, body, col, l)) {
    if (!first || !l.teams) return drop(col, l);
    // Delivered; the carriers walk home.
    delete l.quality;
    delete l.order;
    delete l.vo;
    delete l.to;
    l.step = 'back';
    l.at = state.tick + (l.at! - l.leave!);
    return;
  }
  if (body.sectors[l.b]!.owner !== st.id) {
    // Nobody there takes it: the carriers turn round to the nearest own depot. Without any, the goods are gone with the land.
    const d = depotsFrom(st, body, roads, l.b)[0] ?? depotsFrom(st, body, roads, l.a)[0];
    if (!d) return perish(col, l, 'tile');
    const way = haulTicks(body, roads(l.b, d.sector) ?? 0);
    unbook(col, l);
    Object.assign(l, { a: l.b, b: d.sector, to: d.id, for: 'home', leave: state.tick, at: state.tick + way });
    return;
  }
  if (first) {
    // No room, or not for all: it waits at the gate, and the carriers go home without it.
    if (l.teams) loadsOf(col).push({ id: state.nextId++, step: 'back', a: l.a, b: l.b, from: l.from, for: l.for, prio: l.prio, born: l.born, stock: {}, leave: state.tick, at: state.tick + (l.at! - l.leave!), teams: l.teams });
    delete l.teams;
    delete l.leave;
    l.step = 'gate';
    l.at = state.tick;
    return;
  }
  if (state.tick - l.at! < GATE_H * H) return;
  const other = depotsFrom(st, body, roads, l.b).find((d) => d.id !== l.to && roomOf(st, body, col, d.id, d.sector) >= Math.min(MIN_LOAD_T, sumOf(l.stock)));
  if (!other) {
    l.at = state.tick;
    return;
  }
  l.step = 'ready';
  l.a = l.b;
  l.from = groundId(l.b);
  l.b = other.sector;
  l.to = other.id;
  l.for = 'clear';
  l.born = state.tick;
  delete l.at;
}

/** New loads for docks and reactors, for the plants of the coming day, and out of full yards. */
function request(state: GameState, st: PoliticalState, body: Body, col: Colony, roads: Roads, teams: number): void {
  const coming = new Map<Id, MaterialMap>();
  let queued = 0;
  for (const l of col.loads ?? []) {
    if (l.step === 'back') continue;
    if (l.step === 'ready') queued += sumOf(l.stock);
    if (l.to === undefined) continue;
    if (!coming.has(l.to)) coming.set(l.to, {});
    for (const [m, v] of pairs(l.stock)) addTo(coming.get(l.to)!, m, v);
  }
  const most = Math.max(1, teams) * HAUL_TEAM_T * QUEUE_TRIPS;
  const rooms = new Rooms(st, body, col);
  let made = 0;
  const bring = (to: Store, m: Material, t: number, why: LoadFor, prio: Load['prio']): void => {
    let left = Math.min(t, rooms.of(to.id, to.sector));
    // ASTEROİT-1: once a day the last tonnes go too. Before, ore that no store held a full load of (six tonnes a flight brings) lay there for good.
    const least = why !== 'plant' ? 0 : state.tick % (24 * H) < H && !col.stores.some((s) => s !== to && spare(s, m) >= MIN_LOAD_T) ? 1 : MIN_LOAD_T;
    for (const { s, d } of left > 0 ? near(col, roads, to.sector) : []) {
      if (left <= 0 || made >= NEW_LOADS) break;
      if (s === to || d === Infinity) continue;
      const k = Math.min(left, spare(s, m));
      // A few tonnes from here and a few from there are no way to supply a plant.
      if (k <= 0 || k < Math.min(least, left)) continue;
      const lot: Lot = { stock: {} };
      draw(col, s, m, k, lot);
      newLoad(state, col, s, to.sector, lot, { to: to.id, for: why, prio });
      rooms.fill(to.id, to.sector, k);
      queued += k;
      left -= k;
      made++;
    }
  };
  const lack = (s: Store, need: MaterialMap, m: Material) => (need[m] ?? 0) - (s.stock[m] ?? 0) - (coming.get(s.id)?.[m] ?? 0);
  // A dock takes a few tonnes every hour while it fills a tank: they come together, not one by one.
  for (const s of [...col.stores]) if (s.call) for (const m of MATERIALS) if (s.call[m] && lack(s, s.call, m) > 0) bring(s, m, Math.max(MIN_LOAD_T, lack(s, s.call, m)), 'fuel', 3);
  // The emptiest first, whatever tile it is on.
  const asks: { s: Store; m: Material; t: number; share: number }[] = [];
  for (const s of col.stores) if (s.want) for (const m of MATERIALS) {
    const w = s.want[m];
    if (!w) continue;
    const t = lack(s, s.want, m);
    const share = 1 - t / w;
    if (t >= MIN_LOAD_T || (t > 0 && share < 0.25)) asks.push({ s, m, t, share });
  }
  // By the player's own hand: only what orders and docks need goes by itself.
  if (col.haul?.mode === 'manual') return;
  asks.sort((a, b) => a.share - b.share || a.s.sector - b.s.sector || a.s.id - b.s.id);
  for (const a of asks) if (queued < most) bring(a.s, a.m, Math.min(a.t, most - queued), 'plant', 1);
  for (const s of [...col.stores]) {
    const cap = storeCap(st, body, s.id, s.sector);
    const here = sumOf(s.stock) + booked(col, s.id).ready;
    const depot = isDepot(body, s.id, s.sector);
    const tight = here > (cap * 3) / 4;
    // A yard that fills up while its goods wait for carriers makes them urgent.
    if (tight) for (const l of col.loads ?? []) if (l.step === 'ready' && l.for === 'clear' && l.from === s.id) l.prio = 2;
    if (queued >= most || made >= NEW_LOADS) continue;
    if (here <= (depot ? cap : Math.floor((cap * CLEAR_ABOVE) / 1000)) || here === 0) continue;
    let out = here - (depot ? cap : Math.floor((cap * CLEAR_TO) / 1000));
    const classes = MATERIALS.filter((m) => spare(s, m) > 0).sort((a, b) => spare(s, b) - spare(s, a));
    const dest = depotsFrom(st, body, roads, s.sector).filter((d) => d.id !== s.id);
    for (const m of classes) {
      for (const d of dest) {
        const k = Math.min(out, spare(s, m), rooms.of(d.id, d.sector), Math.max(MIN_LOAD_T, most - queued), m === 'fuel' ? Math.max(0, fuelCap(storeCap(st, body, d.id, d.sector)) - (storeOf(col, d.id)?.stock.fuel ?? 0)) : Infinity);
        if (k <= 0 || made >= NEW_LOADS || queued >= most) continue;
        const lot: Lot = { stock: {} };
        draw(col, s, m, k, lot);
        newLoad(state, col, s, d.sector, lot, { to: d.id, for: 'clear', prio: tight ? 2 : 1 });
        rooms.fill(d.id, d.sector, k);
        queued += k;
        out -= k;
        made++;
      }
      if (out <= 0) break;
    }
  }
}

/** Part of a load as a load of its own, with its share of every quality; the rest stays where it is. */
export function splitLoad(state: GameState, col: Colony, l: Load, t: number): Load {
  const part: Load = { ...l, id: state.nextId++, stock: {} };
  delete part.quality;
  let hold = t;
  for (const [m, v] of pairs({ ...l.stock })) {
    const k = Math.min(v, hold);
    if (k <= 0) break;
    mixQuality(part, m, k, qualityOf(l, m));
    addTo(part.stock, m, k);
    addTo(l.stock, m, -k);
    hold -= k;
  }
  tidyQuality(l);
  col.loads!.push(part);
  return part;
}
/** Send what waits, the most urgent first, as far as the teams go; what goes the same way fills up a team that is not full. */
function depart(state: GameState, body: Body, col: Colony, roads: Roads, teams: number): void {
  if (!col.loads) return;
  // Inside one tile the yards hand over by themselves: an hour's work of the plants' own people, no carriers, no way.
  for (const l of col.loads) if (l.step === 'ready' && l.a === l.b) Object.assign(l, { step: 'way', leave: state.tick, at: state.tick + H });
  let free = teams - teamsBusy(col);
  if (free <= 0) return;
  const wait = col.loads.filter((l) => l.step === 'ready' && l.unit === undefined && !l.ride).sort((a, b) => rank(state.tick, b, col.haul) - rank(state.tick, a, col.haul) || a.born - b.born || a.id - b.id);
  const go = (l: Load, n: number, d: number) => {
    l.step = 'way';
    l.leave = state.tick;
    l.at = state.tick + haulTicks(body, d);
    if (n) l.teams = n;
    noteWay(col, l);
  };
  for (const l of wait) {
    if (free <= 0) break;
    if (l.step !== 'ready') continue;
    const d = roads(l.a, l.b);
    if (d === null) continue;
    const t = sumOf(l.stock);
    const mates = wait.filter((x) => x !== l && x.step === 'ready' && x.a === l.a && x.b === l.b);
    if (t < MIN_LOAD_T && l.prio < 2 && state.tick - l.born < MAX_WAIT_H * H && t + mates.reduce((a, x) => a + sumOf(x.stock), 0) < MIN_LOAD_T) continue;
    const n = Math.min(free, Math.ceil(t / HAUL_TEAM_T));
    let hold = n * HAUL_TEAM_T;
    if (t > hold) {
      // More than the teams carry: a part goes, the rest waits for the next.
      go(splitLoad(state, col, l, hold), n, d);
    } else {
      go(l, n, d);
      hold -= t;
      for (const x of mates) {
        const w = sumOf(x.stock);
        if (w > hold) continue;
        go(x, 0, d);
        hold -= w;
      }
    }
    free -= n;
  }
}
