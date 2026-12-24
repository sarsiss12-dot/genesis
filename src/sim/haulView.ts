/**
 * LOJİSTİK-1: what the player is told about stores and transport, read off the same books the hour writes (no state of its own,
 * nothing here changes the simulation). The planet's total is a figure; what can be spent lies in the stores.
 */
import { docks, figuresOf, type TemplateId } from './vehicles';
import { sectorOf } from './coords';
import { applyFinal, finalBlock, FINALS_MAX, placeFor, type GapAct } from './finals';
import { findBody } from './orbit';
import { restPeople } from './rest';
import { bestOf, carrierAdvice, carrierOptions, carriers, paysWithin, STRAIN_H, type CarrierAdvice } from './carriers';
import { GATE_H, haulTicks, roadsOf } from './haul';
import { booked, handOf, isDepot, pairs, storeCap, storesAt, sumOf, teamsBusy, teamsMax } from './stores';
import { MATERIAL_LABEL } from './economy';
import type { Body, Colony, GameState, Id, Load, LoadFor, Material, MaterialMap, PoliticalState } from './types';

const H = 60;
const low = (m: Material): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');

export const peopleOn = (body: Body, owner: Id): number => body.sectors.reduce((a, s) => a + (s.owner === owner ? s.population : 0), 0);

export interface HaulTotals {
  /** Everything the colony owns; the parts below add up to it. */
  total: number;
  lying: number;
  /** Set aside, still at its tile. */
  ready: number;
  /** On the road with teams, aboard vehicles, or at a full gate. */
  road: number;
  aboard: number;
  gate: number;
  cap: number;
  teams: { busy: number; max: number };
}
export function haulTotals(st: PoliticalState, body: Body, col: Colony, population: number): HaulTotals {
  const t = (f: (l: Load) => boolean) => (col.loads ?? []).reduce((a, l) => a + (f(l) ? sumOf(l.stock) : 0), 0);
  const out = {
    lying: col.stores.reduce((a, s) => a + sumOf(s.stock), 0),
    ready: t((l) => l.step === 'ready'),
    road: t((l) => l.step === 'way' && l.unit === undefined),
    aboard: t((l) => l.step === 'way' && l.unit !== undefined),
    gate: t((l) => l.step === 'gate'),
    cap: col.stores.reduce((a, s) => a + storeCap(st, body, s.id, s.sector), 0),
    teams: { busy: teamsBusy(col), max: teamsMax(population, restPeople(col, body, st.id)) },
  };
  return { ...out, total: out.lying + out.ready + out.road + out.aboard + out.gate };
}

export interface Place {
  sector: number;
  used: number;
  cap: number;
  depot: boolean;
  keep: boolean;
  /** Set aside here for the way out, and on its way in. */
  ready: number;
  coming: number;
  mats: MaterialMap;
  /** What the works of the tile want to have lying here. */
  want: MaterialMap;
}
/** The local stock of one tile: all complexes of a tile share it. */
export function placeAt(st: PoliticalState, body: Body, col: Colony, sector: number): Place | null {
  const all = storesAt(col, sector);
  if (!all.length || body.sectors[sector]?.owner !== st.id) return null;
  const out: Place = { sector, used: 0, cap: 0, depot: false, keep: all.some((s) => s.keep), ready: 0, coming: 0, mats: {}, want: {} };
  for (const s of all) {
    out.cap += storeCap(st, body, s.id, sector);
    out.used += sumOf(s.stock);
    out.depot ||= isDepot(body, s.id, sector);
    const b = booked(col, s.id);
    out.ready += b.ready;
    out.coming += b.coming;
    for (const [m, v] of pairs(s.stock)) out.mats[m] = (out.mats[m] ?? 0) + v;
    for (const [m, v] of pairs(s.want)) out.want[m] = (out.want[m] ?? 0) + v;
  }
  return out;
}
export const places = (st: PoliticalState, body: Body, col: Colony): Place[] => [...new Set(col.stores.map((s) => s.sector))].sort((a, b) => a - b).map((i) => placeAt(st, body, col, i)).filter((p): p is Place => p !== null);

/** All loads between two tiles for one purpose, as one line. */
export interface Lane {
  key: string;
  a: number;
  b: number;
  for: LoadFor;
  t: number;
  /** Tonnes waiting and moving. */
  wait: number;
  move: number;
  gate: number;
  loads: number;
  units: Id[];
  teams: number;
  /** Hours the oldest one waits. */
  age: number;
  /** Hours until the next one is there, by the clock of the road; null: not on its way yet. An estimate. */
  eta: number | null;
  /** Loads the player may call back. */
  free: Id[];
  /** Most of what is on it. */
  top: Material[];
}
export type LaneFilter = 'all' | 'move' | 'wait' | 'order';
export function lanes(state: GameState, col: Colony, filter: LaneFilter = 'all'): Lane[] {
  const by = new Map<string, Lane & { mats: MaterialMap }>();
  for (const l of col.loads ?? []) {
    if (l.step === 'back' || l.a === l.b) continue;
    const paid = l.order !== undefined || l.vo !== undefined;
    if (filter === 'move' ? l.step !== 'way' : filter === 'wait' ? l.step === 'way' : filter === 'order' ? !paid : false) continue;
    const key = `${l.a}>${l.b}:${l.for}`;
    let w = by.get(key);
    if (!w) by.set(key, (w = { key, a: l.a, b: l.b, for: l.for, t: 0, wait: 0, move: 0, gate: 0, loads: 0, units: [], teams: 0, age: 0, eta: null, free: [], top: [], mats: {} }));
    const t = sumOf(l.stock);
    w.t += t;
    w.loads++;
    w[l.step === 'way' ? 'move' : l.step === 'gate' ? 'gate' : 'wait'] += t;
    w.teams += l.teams ?? 0;
    if (l.unit !== undefined && !w.units.includes(l.unit)) w.units.push(l.unit);
    if (l.step === 'ready') w.age = Math.max(w.age, Math.floor((state.tick - l.born) / H));
    if (l.step === 'way' && l.at !== undefined && l.unit === undefined) w.eta = Math.min(w.eta ?? Infinity, Math.max(1, Math.ceil((l.at - state.tick) / H)));
    if (!paid && l.for !== 'home' && l.step !== 'gate') w.free.push(l.id);
    for (const [m, v] of pairs(l.stock)) w.mats[m] = (w.mats[m] ?? 0) + v;
  }
  return [...by.values()].map(({ mats, ...w }) => ({ ...w, top: pairs(mats).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([m]) => m) })).sort((x, y) => Number(y.move > 0) - Number(x.move > 0) || y.t - x.t || (x.key < y.key ? -1 : 1));
}

export type HaulAct = GapAct | { kind: 'carrier'; advice: CarrierAdvice } | { kind: 'free'; sector: number } | { kind: 'auto' };
export interface Trouble {
  id: 'full' | 'carrier' | 'route' | 'power' | 'fuel' | 'source' | 'kept' | 'manual';
  text: string;
  act?: HaulAct;
}
/** The carrier the cost model would order now, among those the colony may build (LOJİSTİK-1.1); worked out once an hour of the game. */
export function carrierOffer(state: GameState, st: PoliticalState, col: Colony): CarrierAdvice | null {
  const key = [Math.floor(state.tick / H), col.finals?.length ?? 0, col.vehicleOrders?.length ?? 0, col.haul?.by ?? '', st.research?.done.length ?? 0].join('/');
  const old = offers.get(col);
  if (old?.key === key) return old.offer;
  const offer = carrierAdvice(state, st, findBody(state, col.bodyId)!, col, (cls) => finalBlock(state, st, col, { kind: 'vehicle', cls, role: 'transport' }) === null);
  offers.set(col, { key, offer });
  return offer;
}
/** The best carrier there is although it does not pay in time; asked only while goods lie about. */
function slowOffer(state: GameState, st: PoliticalState, col: Colony): CarrierAdvice | null {
  const o = offers.get(col)!;
  return (o.slow ??= [bestOf(carrierOptions(state, st, findBody(state, col.bodyId)!, col, (cls) => finalBlock(state, st, col, { kind: 'vehicle', cls, role: 'transport' }) === null) ?? [])])[0]!;
}
const offers = new WeakMap<Colony, { key: string; offer: CarrierAdvice | null; slow?: [CarrierAdvice | null] }>();
/** Once a day, with the player's leave: the proposed carrier becomes a final order like any other. */
export function investDay(state: GameState, st: PoliticalState, col: Colony): void {
  if (!col.invest || col.haul?.mode === 'manual' || (col.finals?.length ?? 0) >= FINALS_MAX) return;
  const a = carrierAdvice(state, st, findBody(state, col.bodyId)!, col, (cls) => finalBlock(state, st, col, { kind: 'vehicle', cls, role: 'transport' }) === null);
  if (a) applyFinal(state, st.id, { type: 'final', op: 'add', bodyId: col.bodyId, cls: a.cls, role: 'transport', ...(a.tpl !== 'std' ? { tpl: a.tpl as TemplateId } : {}), count: 1, prio: 1 });
}
/** Why goods do not arrive, each with what helps; empty when transport is no obstacle. Never says a delay is none. */
export function haulTroubles(state: GameState, st: PoliticalState, col: Colony): Trouble[] {
  const body = findBody(state, col.bodyId)!;
  const out: Trouble[] = [];
  const loads = (col.loads ?? []).filter((l) => l.a !== l.b);
  const building = (b: string) => col.orders.find((o) => o.kind === 'build' && o.building === b);
  // Depots full: what comes stands at the gate, what is dug stays in the yard.
  const deps = places(st, body, col).filter((p) => p.depot);
  const gate = loads.filter((l) => l.step === 'gate');
  if ((deps.length && deps.every((p) => p.used + p.coming + p.ready >= p.cap * 0.97)) || gate.some((l) => state.tick - l.born >= GATE_H * H)) {
    const q = building('storage');
    const at = deps.reduce((a, p) => (p.used / p.cap > a.used / a.cap ? p : a), deps[0] ?? { sector: 0, used: 0, cap: 1 });
    out.push({ id: 'full', text: `depo dolu: s${at.sector} ${at.used}/${at.cap} t${gate.length ? `, kapıda bekleyen ${gate.reduce((a, l) => a + sumOf(l.stock), 0)} t` : ''}${q ? ` · yeni depo kuruluyor (s${q.sector})` : ''}`, ...(q ? {} : { act: placeFor(state, st, col, 'storage') }) });
  }
  // No way on the ground, and no vehicle that could.
  const roads = roadsOf(state, body, st.id);
  const cut = loads.filter((l) => l.step === 'ready' && l.unit === undefined && roads(l.a, l.b) === null);
  const strained = (col.strain ?? 0) >= STRAIN_H;
  const wait = loads.filter((l) => l.step === 'ready' && l.unit === undefined);
  const paying = strained || cut.length ? carrierOffer(state, st, col) : null;
  // None that pays in time: the best there is all the same, with its days; the player decides, the automation leaves it.
  const slow = !paying && strained && wait.length ? slowOffer(state, st, col) : null;
  const advice = paying ?? slow;
  const act = advice ? { act: { kind: 'carrier' as const, advice } } : {};
  if (cut.length) out.push({ id: 'route', text: `rota yok: s${cut[0]!.a} → s${cut[0]!.b} arasında ekiplerin geçeceği yol yok (${cut.reduce((a, l) => a + sumOf(l.stock), 0)} t bekliyor)`, ...act });
  if (strained && wait.length) {
    const old = Math.floor(Math.max(...wait.map((l) => state.tick - l.born)) / H);
    out.push({ id: 'carrier', text: `taşıyıcı yetişmiyor: ${wait.reduce((a, l) => a + sumOf(l.stock), 0)} t sırada, en eskisi ${old} saattir${paying ? '' : slow ? ` · bu yük için yeni taşıyıcı bedelini ~${slow.days} günde çıkarır (otomasyonun sınırı ${paysWithin(slow)})` : ' · bu yollara uygun hazır taşıyıcı yok'}`, ...(cut.length ? {} : act) });
  }
  // Vehicles that cannot go on, in their own words.
  const stuck = carriers(state, st.id, body).filter((u) => u.vehicle!.warn);
  for (const u of stuck.slice(0, 2)) {
    const power = figuresOf(body, u.vehicle!).carrier === 'battery';
    const near = docks(body, st.id, u.vehicle!, sectorOf(u.angle, body.sectors.length))[0];
    out.push({ id: power ? 'power' : 'fuel', text: `taşıyıcı #${u.id}: ${u.vehicle!.warn}`, ...(power && near ? { act: placeFor(state, st, col, 'solar') } : {}) });
  }
  // Works that wait for a class: nowhere there, kept elsewhere, or left to the player's hand.
  const none = new Set<Material>();
  const kept = new Map<Material, number>();
  const hand = new Set<Material>();
  for (const s of col.stores) for (const [m, w] of pairs(s.want)) {
    if ((s.stock[m] ?? 0) >= Math.max(1, w / 4)) continue;
    const coming = loads.some((l) => l.to === s.id && (l.stock[m] ?? 0) > 0);
    if (coming) continue;
    const other = col.stores.filter((x) => x.sector !== s.sector && (x.stock[m] ?? 0) > 0);
    if (!other.length && handOf(col, m) - (s.stock[m] ?? 0) <= 0) none.add(m);
    else if (other.length && other.every((x) => x.keep)) kept.set(m, other[0]!.sector);
    else if (col.haul?.mode === 'manual') hand.add(m);
  }
  if (none.size) out.push({ id: 'source', text: `kaynak yok: ${[...none].map(low).join(', ')} kolonide hiç yok; maden, toplama veya ara üretim gerekir` });
  for (const [m, sector] of [...kept].slice(0, 2)) out.push({ id: 'kept', text: `${low(m)} s${sector} deposunda tutuluyor (kilit)`, act: { kind: 'free', sector } });
  if (hand.size) out.push({ id: 'manual', text: `elle kipte: ${[...hand].map(low).join(', ')} tesislere kendiliğinden taşınmıyor`, act: { kind: 'auto' } });
  return out;
}

/** Where a load of the teams is now, as a fraction of the ring, on the way its hours belong to (the longer way round when that is the road). */
export function loadAngle(state: GameState, body: Body, l: Pick<Load, 'a' | 'b' | 'leave' | 'at'>): number {
  const n = body.sectors.length;
  const right = (l.b - l.a + n) % n;
  const way = l.at! - l.leave!;
  const near = Math.min(right, n - right);
  const far = Math.abs(haulTicks(body, near) - way) > Math.abs(haulTicks(body, n - near) - way);
  const step = right <= n - right !== far ? right : right - n;
  const share = Math.max(0, Math.min(1, (state.tick - l.leave!) / Math.max(1, way)));
  return ((l.a + 0.5 + step * share) / n + 1) % 1;
}

/** One line on a tile's stock. */
export const localLine = (p: Place): string => `${p.used}/${p.cap} t${p.ready ? ` · ayrılmış ${p.ready}` : ''}${p.coming ? ` · gelen ${p.coming}` : ''}`;
