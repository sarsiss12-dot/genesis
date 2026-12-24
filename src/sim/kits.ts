/**
 * ENDÜSTRİ-2A-3: what the further processed classes are for (DEC-0089).
 *
 * Once a day a colony fits its plants with the classes it has in stock; the kit helps for that day, and by how much
 * follows the quality of the stock. No class is ever required: without a kit a plant works exactly as before.
 * The other uses are vehicle parts (sim/vehicles) and the reactor.
 */
import { qualityOf, type Quality } from './processes';
import { book, takeAny } from './stores';
import type { MaterialMap, Body, BuildingType, Colony, Id, Product } from './types';

export type KitUse = 'build' | 'mine' | 'refine' | 'lab' | 'solar' | 'battery';
export interface Kit {
  m: Product;
  use: KitUse;
  /** Plants one tonne a day fits. */
  per: number;
  types: readonly BuildingType[];
  /** Advantage of the base quality (permille) and the property it follows. */
  gain: number;
  by: keyof Quality;
  what: string;
}
export const KITS: readonly Kit[] = [
  { m: 'block', use: 'build', per: 1, types: [], gain: 100, by: 'strength', what: 'inşaat hızı' },
  { m: 'highAlloy', use: 'mine', per: 6, types: ['mine', 'collector'], gain: 100, by: 'strength', what: 'maden ve toplayıcı verimi' },
  { m: 'refractory', use: 'refine', per: 4, types: ['refinery'], gain: 100, by: 'heat', what: 'rafineri hızı' },
  { m: 'semiconductor', use: 'lab', per: 4, types: ['biolab', 'techlab', 'observatory'], gain: 100, by: 'loss', what: 'bilim üretimi' },
  { m: 'ceramic', use: 'solar', per: 8, types: ['solar'], gain: 80, by: 'loss', what: 'güneş enerjisi' },
  { m: 'cell', use: 'battery', per: 8, types: ['battery'], gain: 200, by: 'loss', what: 'batarya kapasitesi' },
];
const BY_USE = new Map(KITS.map((k) => [k.use, k]));
/** The advantage a stock of this quality gives (permille); mass and loss count the other way round. */
export const kitGain = (k: Kit, q: Quality): number => Math.min(k.gain * 2, k.by === 'mass' || k.by === 'loss' ? Math.round((k.gain * 1000) / q[k.by]) : Math.round((k.gain * q[k.by]) / 1000));
/** Rate of a use today (permille, 1000: no kit). */
export const kitRate = (col: Pick<Colony, 'kits'>, use: KitUse): number => 1000 + (col.kits?.[BY_USE.get(use)!.m] ?? 0);

/** Tonnes a kit takes per day for the plants that stand (0: nothing to fit). */
export function kitNeed(body: Body, owner: Id, col: Pick<Colony, 'orders'>, k: Kit): number {
  if (k.use === 'build') return Math.min(3, col.orders.filter((o) => !o.paused && o.after === undefined).length);
  let n = 0;
  for (const s of body.sectors) if (s.owner === owner) for (const b of k.types) n += (s.buildings[b] ?? 0) + (s.undergroundBuildings[b] ?? 0);
  return Math.ceil(n / k.per);
}
/** Fit the kits of one day from the stock (above the reserve the player set). */
export function kitDay(body: Body, owner: Id, col: Colony, hold: MaterialMap = col.need ?? {}): void {
  const kits: Partial<Record<Product, number>> = {};
  let used = false;
  for (const k of KITS) {
    // ENDÜSTRİ-2.1: what a final order waits for is not fitted away.
    const have = (col.stock[k.m] ?? 0) - Math.max(col.reserves?.[k.m] ?? 0, hold[k.m] ?? 0);
    if (have <= 0) continue;
    const need = kitNeed(body, owner, col, k);
    if (!need || have < need) continue;
    kits[k.m] = kitGain(k, qualityOf(col, k.m));
    // LOJİSTİK-1: the maintenance round takes these few tonnes along from the fullest store.
    takeAny(col, k.m, need);
    book(col, 'kit', [[k.m, need]], -1);
    used = true;
  }
  if (used) col.kits = kits;
  else delete col.kits;
}
