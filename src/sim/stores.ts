/**
 * LOJİSTİK-1 (DEC-0109): the ledger of a colony's material. Every tonne lies in one store (the yard of a complex or the
 * ground of a tile), is on a load, or was brought to a building site; nothing is anywhere twice. Buildings of one complex
 * share its store. `Colony.stock` is only the sum of the stores, kept here so that it never has to be added up; nothing is
 * paid from it. This file is the only writer of `Store.stock` and `Colony.stock`.
 *
 * The solvent and the food stay in the colony's own cisterns and pantries (life.ts), energy in the batteries of the grid.
 */
import { campRoom } from './camps';
import { findComplex } from './macro';
import { mixQuality, qualityOf, tidyQuality } from './processes';
import { deepFitted, FIT, hasFit } from './fits';
import { MATERIALS, type Body, type BuildingType, type Colony, type HaulPolicy, type Id, type Load, type LossKind, type Lot, type Material, type MaterialMap, type PoliticalState, type Sector, type Store } from './types';

/** Open yard of a complex, per slot of its width (t). The colony centre and storage modules hold the bulk. */
export const YARD_T = 500;
/** Base store of the colony centre, and what one storage module adds (t, all solids together). */
export const SOLID_BASE = 4000;
export const SOLID_PER_STORAGE = 6000;
/** Liquid fuel stands in tanks: this share of a store (permille), and at least this much (t). */
export const FUEL_SHARE = 100;
export const FUEL_MIN_T = 100;

type Pairs = [Material, number][];
export const pairs = (m: MaterialMap | undefined): Pairs => (m ? (Object.entries(m) as Pairs) : []);
export const sumOf = (m: MaterialMap | undefined): number => {
  let t = 0;
  for (const k in m) t += m[k as Material]!;
  return t;
};
const sorted = (m: MaterialMap): MaterialMap => {
  const out: MaterialMap = {};
  for (const k of MATERIALS) if (m[k]) out[k] = m[k];
  return out;
};
export function addTo(map: MaterialMap, m: Material, v: number): void {
  const next = (map[m] ?? 0) + v;
  if (next) map[m] = next;
  else delete map[m];
}

/** The ground of a tile as a store: colony centre, underground works, open piles. */
export const groundId = (sector: number): Id => -(sector + 1);
export const storeOf = (col: Pick<Colony, 'stores'>, id: Id): Store | undefined => col.stores.find((s) => s.id === id);
export const storesAt = (col: Pick<Colony, 'stores'>, sector: number): Store[] => col.stores.filter((s) => s.sector === sector);
/** The store, opened empty where there is none yet; the list stays sorted by tile and id. */
export function openStore(col: Colony, id: Id, sector: number): Store {
  const had = storeOf(col, id);
  if (had) return had;
  const s: Store = { id, sector, stock: {} };
  let i = col.stores.length;
  while (i > 0 && (col.stores[i - 1]!.sector > sector || (col.stores[i - 1]!.sector === sector && col.stores[i - 1]!.id > id))) i--;
  col.stores.splice(i, 0, s);
  return s;
}

/** `t` tonnes more (or, below zero, less) of a class in a store. A store never goes below nothing: that would be a fault of the caller. */
export function put(col: Colony, s: Store, m: Material, t: number): void {
  if (!t) return;
  const next = (s.stock[m] ?? 0) + t;
  if (next < 0) throw new Error(`store ${s.id}: ${m} below zero`);
  addTo(s.stock, m, t);
  addTo(col.stock as MaterialMap, m, t);
}
/** Material of a known quality joins a store. */
export function putLot(col: Colony, s: Store, lot: Lot, mats: MaterialMap = lot.stock): void {
  for (const [m, v] of pairs({ ...mats })) {
    mixQuality(s, m, v, qualityOf(lot, m));
    put(col, s, m, v);
  }
}
/** Take material out of a store into a lot, with its quality. */
export function draw(col: Colony, s: Store, m: Material, t: number, into: Lot): void {
  if (t <= 0) return;
  mixQuality(into, m, t, qualityOf(s, m));
  addTo(into.stock, m, t);
  put(col, s, m, -t);
  if (!s.stock[m]) tidyQuality(s);
}
/** Material that comes back from a site, a scrapped building or a vehicle: never better than the base, never better than what it joins. */
export function giveBack(col: Colony, s: Store, mats: MaterialMap, permille = 1000): void {
  for (const [m, v] of pairs(mats)) {
    const t = Math.floor((v * permille) / 1000);
    if (t <= 0) continue;
    const q = qualityOf(s, m);
    mixQuality(s, m, t, { mass: Math.max(1000, q.mass), strength: Math.min(1000, q.strength), heat: Math.min(1000, q.heat), loss: Math.max(1000, q.loss) });
    put(col, s, m, t);
  }
}
/** What is used up all over the colony in small amounts (daily fittings): from the fullest store down. */
export function takeAny(col: Colony, m: Material, t: number): number {
  let left = t;
  for (const s of col.stores.filter((x) => (x.stock[m] ?? 0) > 0).sort((a, b) => b.stock[m]! - a.stock[m]!)) {
    const k = Math.min(left, s.stock[m]!);
    put(col, s, m, -k);
    left -= k;
    if (left <= 0) break;
  }
  return t - left;
}
export function lose(col: Colony, why: LossKind, mats: MaterialMap): void {
  for (const [m, v] of pairs(mats)) if (v > 0) addTo(((col.lost ??= {})[why] ??= {}), m, v);
}

/**
 * Where material comes into being and where it is used up: `t` tonnes above or below nothing. Only tests and measurements
 * listen (nothing is kept in play); with it, what was there + what came - what was used - what was lost must be what is there.
 */
export type Books = (col: Colony, why: string, m: Material, t: number) => void;
let books: Books | null = null;
export const watchBooks = (f: Books | null): void => void (books = f);
export function book(col: Colony, why: string, mats: MaterialMap | [Material, number][], sign = 1): void {
  if (books) for (const [m, v] of Array.isArray(mats) ? mats : pairs(mats)) if (v) books(col, why, m, v * sign);
}

// ---------------------------------------------------------------- capacity

const storage = (sec: Sector): [number, number] => {
  let inside = 0;
  for (const c of sec.macro ?? []) for (const m of c.modules) if (m.type === 'storage') inside += m.units;
  return [inside, (sec.buildings.storage ?? 0) + (sec.undergroundBuildings.storage ?? 0) - inside];
};
/** Room of `n` storage units, `racked` of them with high racks (BİLİM-1). */
const perStorage = (n: number, racked: number): number => Math.floor((SOLID_PER_STORAGE * (n * 1000 + racked * FIT.get('highRack')!.gain)) / 1000);
const anyWorks = (of: Partial<Record<BuildingType, number>>): boolean => {
  for (const b in of) if (b !== 'pylon' && of[b as BuildingType]! > 0) return true;
  return false;
};
/** Tonnes a store holds. A complex that is not finished, and open ground, hold nothing: what lies there is a pile to be cleared. */
export function storeCap(st: Pick<PoliticalState, 'id' | 'research'>, body: Body, id: Id, sector: number): number {
  const sec = body.sectors[sector];
  if (!sec || sec.owner !== st.id) return 0;
  if (id > 0) {
    const c = findComplex(sec, id);
    if (!c) return 0;
    let n = 0;
    let racked = 0;
    for (const m of c.modules)
      if (m.type === 'storage') {
        n += m.units;
        if (hasFit(m, 'highRack')) racked += m.units;
      }
    return c.width * YARD_T + (n ? perStorage(n, racked) : 0);
  }
  const [, rest] = storage(sec);
  const works = anyWorks(sec.undergroundBuildings) || (!sec.macro && anyWorks(sec.buildings));
  // KOLONİ-1: a settlement that came as a kit has the yard it brought, not the store house of a founded people.
  return (sec.camp ? campRoom(sec.camp) : sec.centre ? SOLID_BASE : 0) + (works ? YARD_T : 0) + (rest > 0 ? perStorage(rest, deepFitted(sec, 'storage', 'highRack')) : 0);
}
/** A store that is there to keep things: the colony centre, or one with storage modules. */
export function isDepot(body: Body, id: Id, sector: number): boolean {
  const sec = body.sectors[sector]!;
  if (id < 0) return !!sec.centre || !!sec.camp || storage(sec)[1] > 0;
  return !!findComplex(sec, id)?.modules.some((m) => m.type === 'storage' && m.units > 0);
}
/** Everything set aside here and still waiting, and everything on its way here (t). */
export function booked(col: Pick<Colony, 'loads'>, id: Id): { ready: number; coming: number } {
  const out = { ready: 0, coming: 0 };
  for (const l of col.loads ?? []) {
    if (l.step === 'back') continue;
    if (l.step === 'ready' && l.from === id) out.ready += sumOf(l.stock);
    else if (l.to === id) out.coming += sumOf(l.stock);
  }
  return out;
}
/** Free room of a store (t): below zero when it holds more than it should. */
export function roomOf(st: Pick<PoliticalState, 'id' | 'research'>, body: Body, col: Colony, id: Id, sector: number): number {
  const b = booked(col, id);
  return storeCap(st, body, id, sector) - sumOf(storeOf(col, id)?.stock) - b.ready - b.coming;
}
export const fuelCap = (cap: number): number => Math.max(FUEL_MIN_T, Math.floor((cap * FUEL_SHARE) / 1000));

/** Tonnes per class on the way into a store of the colony (or waiting to be): on hand soon, in no store now. */
export function moving(col: Pick<Colony, 'loads'>): MaterialMap {
  const out: MaterialMap = {};
  for (const l of col.loads ?? []) if (l.step !== 'back' && l.order === undefined && l.vo === undefined) for (const [m, v] of pairs(l.stock)) addTo(out, m, v);
  return out;
}
/** What the colony has for its stores: free in them, or on the way between them. Planning looks at this, paying never does. */
export function onHand(col: Pick<Colony, 'stock' | 'loads'>): MaterialMap {
  const out: MaterialMap = { ...col.stock };
  if (col.loads) for (const [m, v] of pairs(moving(col))) addTo(out, m, v);
  return out;
}
/** One class of `onHand`. */
export function handOf(col: Pick<Colony, 'stock' | 'loads'> | undefined, m: Material): number {
  let t = col?.stock[m] ?? 0;
  for (const l of col?.loads ?? []) if (l.step !== 'back' && l.order === undefined && l.vo === undefined) t += l.stock[m] ?? 0;
  return t;
}
/** What lies free on a tile. */
export const lies = (col: Pick<Colony, 'stores'>, sector: number, m: Material): number => {
  let t = 0;
  for (const s of col.stores) if (s.sector === sector) t += s.stock[m] ?? 0;
  return t;
};
/** Use up to `t` tonnes that lie on a tile; returns what there was. */
export function useAt(col: Colony, sector: number, m: Material, t: number): number {
  let left = Math.max(0, t);
  for (const s of storesAt(col, sector)) {
    const k = Math.min(left, s.stock[m] ?? 0);
    if (k > 0) put(col, s, m, -k);
    left -= k;
  }
  return Math.max(0, t) - left;
}

/** What docks, reactors and laboratories on a tile need to have there: the next hour's loads bring what does not lie there yet. Asked anew every hour. */
export function askAt(st: Pick<PoliticalState, 'id' | 'research'>, body: Body, col: Colony, sector: number, m: Material, t: number): void {
  if (t > 0 && body.sectors[sector]!.owner === st.id) addTo((tileStore(st, body, col, sector).call ??= {}), m, t);
}
/** The same for something that waits for `t` tonnes more than lie there (what lies there is not counted twice). */
export const askMore = (st: Pick<PoliticalState, 'id' | 'research'>, body: Body, col: Colony, sector: number, m: Material, t: number): void => (t > 0 ? askAt(st, body, col, sector, m, t + Math.floor(tileStore(st, body, col, sector).stock[m] ?? 0)) : undefined);

// ------------------------------------------------------------- carrier teams

/** People of a carrier team, and what it carries (t). */
export const HAUL_CREW = 10;
export const HAUL_TEAM_T = 10;
/** Teams a colony can field at most; people of plants without work may double them (LOJİSTİK-1.1). */
export const teamsMax = (population: number, resting = 0): number => (population > 0 ? 6 + Math.floor(population / 1500) + Math.min(Math.floor(resting / HAUL_CREW), 6 + Math.floor(population / 1500)) : 0);
export const teamsBusy = (col: Pick<Colony, 'loads'>): number => (col.loads ?? []).reduce((a, l) => a + (l.step === 'way' || l.step === 'back' ? (l.teams ?? 0) : 0), 0);
/** A waiting load moves up one step of priority after so many hours: nothing waits for ever. */
export const AGE_STEP_H = 12;
/** Steps of priority a load has now, with the ones waiting brought it. */
export const rank = (tick: number, l: Pick<Load, 'prio' | 'born' | 'for'>, p?: HaulPolicy): number => l.prio + Math.floor((tick - l.born) / (AGE_STEP_H * 60)) + (p?.mode === 'semi' && p.first === l.for ? 2 : 0);
/**
 * Teams the loads of now ask for: on the road, and for what waits. `soon`: those that come before other work; clearing a
 * yard that still has room waits until the plants have their people.
 */
export function teamsWanted(col: Pick<Colony, 'loads' | 'haul'>, population: number, tick: number, resting = 0): { all: number; soon: number } {
  if (!col.loads) return { all: 0, soon: 0 };
  let wait = 0;
  let soon = 0;
  for (const l of col.loads) if (l.step === 'ready' && l.a !== l.b && l.unit === undefined && !l.ride) {
    const t = sumOf(l.stock);
    wait += t;
    if (l.for !== 'clear' || rank(tick, l, col.haul) > 1) soon += t;
  }
  const most = teamsMax(population, resting);
  const busy = teamsBusy(col);
  return { all: Math.min(most, busy + Math.ceil(wait / HAUL_TEAM_T)), soon: Math.min(most, busy + Math.ceil(soon / HAUL_TEAM_T)) };
}

/** The rooms of an hour's plan: read once, then counted down. */
export class Rooms {
  private left = new Map<Id, number>();
  constructor(private st: Pick<PoliticalState, 'id' | 'research'>, private body: Body, private col: Colony) {}
  of(id: Id, sector: number): number {
    let v = this.left.get(id);
    if (v === undefined) this.left.set(id, (v = roomOf(this.st, this.body, this.col, id, sector)));
    return Math.max(0, v);
  }
  fill(id: Id, sector: number, t: number): void {
    this.of(id, sector);
    this.left.set(id, this.left.get(id)! - t);
  }
}

// ------------------------------------------------------------------ places

/** Where what comes up or comes back on a tile is put: its largest depot, else a complex with a yard that has room, else the open ground. */
export const tileStore = (st: Pick<PoliticalState, 'id' | 'research'>, body: Body, col: Colony, sector: number): Store => openStore(col, placeOn(st, body, sector), sector);
export function placeOn(st: Pick<PoliticalState, 'id' | 'research'>, body: Body, sector: number): Id {
  const sec = body.sectors[sector]!;
  let best: { id: Id; cap: number } = { id: groundId(sector), cap: storeCap(st, body, groundId(sector), sector) };
  for (const c of sec.macro ?? []) {
    const cap = storeCap(st, body, c.id, sector);
    if (cap > best.cap) best = { id: c.id, cap };
  }
  return best.id;
}
/** The centre of a colony: fixed where it was founded; a colony that lost it (or never had one) gets it on its most populous tile. */
export function keepCentre(body: Body, owner: Id): void {
  let best: Sector | null = null;
  for (const s of body.sectors) {
    if (s.owner !== owner) continue;
    if (s.centre) return;
    if (!best || s.population > best.population) best = s;
  }
  if (best) best.centre = true;
}
/** Once an hour: stores follow what happened to their complexes and tiles. Nothing is lost but with a lost tile, and that is written down. */
export function tidyStores(st: PoliticalState, body: Body, col: Colony): void {
  keepCentre(body, st.id);
  for (const s of [...col.stores]) {
    const sec = body.sectors[s.sector]!;
    if (sec.owner !== st.id) {
      lose(col, 'tile', s.stock);
      for (const [m, v] of pairs({ ...s.stock })) put(col, s, m, -v);
      col.stores.splice(col.stores.indexOf(s), 1);
      continue;
    }
    if (s.id > 0 && !findComplex(sec, s.id)) {
      // The complex is gone: its goods lie on the open ground of the tile until they are fetched.
      for (const l of col.loads ?? []) if (l.from === s.id) l.from = groundId(s.sector);
      const g = openStore(col, groundId(s.sector), s.sector);
      for (const [m, v] of pairs({ ...s.stock })) {
        mixQuality(g, m, v, qualityOf(s, m));
        put(col, s, m, -v);
        put(col, g, m, v);
      }
      for (const [k, v] of Object.entries(s.loose ?? {})) {
        const all = (g.loose?.[k] ?? 0) + v!;
        if (all >= 1000 && k !== 'solvent') {
          put(col, g, k as Material, 1);
          book(col, 'dock', [[k as Material, 1]]);
        }
        (g.loose ??= {})[k] = all % 1000;
        if (!g.loose[k]) delete g.loose[k];
      }
      if (g.loose && !Object.keys(g.loose).length) delete g.loose;
      col.stores.splice(col.stores.indexOf(s), 1);
      continue;
    }
    s.stock = sorted(s.stock);
    if (s.old && sumOf(s.stock) <= storeCap(st, body, s.id, s.sector)) delete s.old;
    tidyQuality(s);
    if (!Object.keys(s.stock).length && !s.want && !s.call && !s.loose) col.stores.splice(col.stores.indexOf(s), 1);
  }
  (col as { stock: MaterialMap }).stock = sorted(col.stock);
}

/** First filling of a depot when a stock is laid out (permille of its room). */
const LAY_SHARE = 600;
/**
 * Lay a colony's material out for the first time (new world, older save): what the plants of each tile use in a day next to
 * them, the rest in the depots nearest to the centre, the centre taking what no depot holds (marked, kept, worked off first). The
 * same input always gives the same layout, tonnes and quality are exactly those of the input, and a colony that has stores
 * already is left alone.
 */
export function layOut(st: PoliticalState, body: Body, col: Colony, all: Lot, wants: ReadonlyMap<Id, { sector: number; mats: MaterialMap }> = new Map()): void {
  if (col.stores.length) return;
  (col as { stock: MaterialMap }).stock = {};
  keepCentre(body, st.id);
  const centre = body.sectors.find((s) => s.owner === st.id && s.centre);
  if (!centre) return;
  const left: MaterialMap = { ...all.stock };
  const give = (id: Id, sector: number, m: Material, t: number) => {
    if (t <= 0) return;
    const s = openStore(col, id, sector);
    mixQuality(s, m, t, qualityOf(all, m));
    put(col, s, m, t);
    addTo(left, m, -t);
  };
  const sum = new Map<Material, number>();
  for (const w of wants.values()) for (const [m, v] of pairs(w.mats)) sum.set(m, (sum.get(m) ?? 0) + v);
  for (const [id, w] of [...wants].sort((a, b) => a[1].sector - b[1].sector || a[0] - b[0])) {
    let room = storeCap(st, body, id, w.sector);
    for (const m of MATERIALS) {
      const v = w.mats[m];
      if (!v) continue;
      // Short classes are shared out by what each plant would use.
      const t = Math.min(room, v, Math.floor(((all.stock[m] ?? 0) * v) / Math.max(sum.get(m)!, 1)), left[m] ?? 0);
      give(id, w.sector, m, t);
      room -= Math.max(0, t);
    }
  }
  // The depots nearest to the centre first, with some room left in each; then what is still over fills them up.
  const n = body.sectors.length;
  const off = (i: number) => Math.min((i - centre.index + n) % n, (centre.index - i + n) % n);
  const depots: { id: Id; sector: number; room: number }[] = [];
  for (const sec of body.sectors) {
    if (sec.owner !== st.id) continue;
    for (const id of [groundId(sec.index), ...(sec.macro ?? []).map((c) => c.id)])
      if (isDepot(body, id, sec.index)) depots.push({ id, sector: sec.index, room: Math.max(0, storeCap(st, body, id, sec.index) - sumOf(storeOf(col, id)?.stock)) });
  }
  depots.sort((a, b) => off(a.sector) - off(b.sector) || a.sector - b.sector || a.id - b.id);
  for (const [share, d] of [LAY_SHARE, 1000].flatMap((p) => depots.map((x) => [p, x] as const))) {
    let free = Math.floor((d.room * share) / 1000);
    if (share === 1000) free = Math.max(0, storeCap(st, body, d.id, d.sector) - sumOf(storeOf(col, d.id)?.stock));
    const all = sumOf(left);
    if (all <= 0 || free <= 0) continue;
    // Every class in the same proportion.
    const part = Math.min(free, all);
    for (const m of MATERIALS) give(d.id, d.sector, m, Math.min(left[m] ?? 0, Math.floor(((left[m] ?? 0) * part) / all)));
  }
  for (const m of MATERIALS) give(groundId(centre.index), centre.index, m, left[m] ?? 0);
  const c = storeOf(col, groundId(centre.index));
  if (c && sumOf(c.stock) > storeCap(st, body, c.id, c.sector)) c.old = true;
}
