/**
 * Declared test setup (LOJİSTİK-1): the stock of a colony is a ledger of stores and `col.stock` only its total, so a test that
 * wants given tonnes lays them out over the stores by the rule older saves use. Loads on their way and paid orders stay.
 */
import { relay } from '../src/persist/storesMigration';
import { openStore, put, sumOf } from '../src/sim/stores';
import { MATERIALS, type Colony, type GameState, type Lot, type Material, type MaterialMap, type QualityMap } from '../src/sim/types';

export function setStock(state: GameState, col: Colony, stock: MaterialMap, quality?: QualityMap | undefined): void {
  const st = state.states.find((s) => s.life?.colonies.includes(col))!;
  const body = state.bodies.find((b) => b.id === col.bodyId)!;
  const loose = col.stores.find((s) => s.loose);
  const all: Lot = { stock: Object.fromEntries(Object.entries(stock).filter(([, v]) => v)) as MaterialMap, ...(quality ? { quality } : {}) };
  col.stores = [];
  if (sumOf(all.stock) > 0) relay(state, st, body, col, all);
  else (col as { stock: MaterialMap }).stock = {};
  const back = loose && (col.stores.find((s) => s.id === loose.id) ?? col.stores[0]);
  if (back && loose.loose) back.loose = loose.loose;
}

/** Only one class changes; the others keep their tonnes (and are laid out anew). */
export const setOne = (state: GameState, col: Colony, m: Material, t: number): void => setStock(state, col, { ...col.stock, [m]: t });

/** The same tonnes at another quality, in every store alike. */
export function setQuality(state: GameState, col: Colony, quality: QualityMap): void {
  setStock(state, col, { ...col.stock }, quality);
}

/** Opened tonnes of all docks together (kg by carrier). */
export function looseOf(col: Colony): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of col.stores) for (const [k, v] of Object.entries(s.loose ?? {})) out[k] = (out[k] ?? 0) + (v ?? 0);
  return out;
}

/** Opened tonnes at the store on `sector` (default: the first one); an empty map closes every dock. */
export function setLoose(col: Colony, loose: Record<string, number>, sector?: number): void {
  for (const s of col.stores) delete s.loose;
  if (Object.keys(loose).length) (col.stores.find((s) => sector === undefined || s.sector === sector) ?? col.stores[0]!).loose = { ...loose };
}

/** For tests of what a plant makes, not of how its inputs get there: all of it lies in the yards of the refineries and workshops, in equal parts. */
export function stockAtPlants(state: GameState, col: Colony, stock: MaterialMap): void {
  const st = state.states.find((s) => s.life?.colonies.includes(col))!;
  const yards = new Map<number, number>();
  for (const q of state.bodies.find((b) => b.id === col.bodyId)!.sectors) if (q.owner === st.id) for (const c of q.macro ?? []) if (c.modules.some((m) => m.type === 'refinery' || m.type === 'workshop')) yards.set(c.id, q.index);
  setStock(state, col, {});
  const n = yards.size;
  let k = 0;
  for (const [id, sector] of [...yards].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    for (const [m, v] of Object.entries(stock)) if (v) put(col, openStore(col, id, sector), m as Material, Math.floor(v / n) + (k < v % n ? 1 : 0));
    k++;
  }
}
/** What an order has at its site together with what is set aside for it and still comes. */
export function paidOf(col: Colony, o: { id: number; held?: MaterialMap }): MaterialMap {
  const out: MaterialMap = { ...o.held };
  for (const l of col.loads ?? []) if (l.order === o.id) for (const [m, v] of Object.entries(l.stock)) out[m as Material] = (out[m as Material] ?? 0) + v;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => MATERIALS.indexOf(a as Material) - MATERIALS.indexOf(b as Material))) as MaterialMap;
}
