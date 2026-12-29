/**
 * KOLONİ-1 (DEC-0151): what lies in the hold of a craft besides whole tonnes of goods: rations and liquid for a settlement, by
 * weight; and the two jobs of a standing craft that belong to a settlement, loading and setting up its kit (sim/settle).
 */
import type { Larder } from './craft';
import type { Colony, MaterialMap } from './types';
import { MATERIALS } from './types';

/**
 * KOLONİ-1.1 (DEC-0153): one unit for everything that is moved, the kilogram. A ration is a day's food of a person (1 kg); a portion
 * of liquid, as holds and orders count it, is what a person drinks and washes with in a day (3 kg). The stores of a colony count the
 * same liquid in tonnes, with what is over a whole tonne in kilograms: a colony that waters fields turns over about a tonne a day for
 * each of its people, one that lives in kits is metered by the portion.
 */
export const RATION_KG = 1;
export const LIQUID_KG = 3;
/** Of the liquid people use on their way four fifths come back from the closed loop of the cabin; the rest is stored for them. */
export const tripLiquid = (peopleDays: number): number => Math.ceil(Math.max(0, peopleDays) / 5);
/** The same in kilograms, to the kilogram: what a cabin is filled with. */
export const cabinLiquidKg = (peopleDays: number): number => Math.ceil((Math.max(0, peopleDays) * LIQUID_KG) / 5 - 1e-9);
/** One passenger with what they wear and carry. Flight crews are part of the weight of their cabin. */
export const FOLK_KG = 80;

/** Life liquid of a colony in kilograms, and in tonnes. */
export const solventKg = (c: Pick<Colony, 'liquid' | 'liquidKg'>): number => c.liquid * 1000 + (c.liquidKg ?? 0);
export const solventT = (c: Pick<Colony, 'liquid' | 'liquidKg'>): number => c.liquid + (c.liquidKg ?? 0) / 1000;
/** Puts whole kilograms into the stores of a colony or takes them out; never below nothing. Returns what really moved. */
export function moveSolvent(c: Pick<Colony, 'liquid' | 'liquidKg'>, kg: number): number {
  const had = solventKg(c);
  const now = Math.max(0, had + Math.trunc(kg));
  c.liquid = Math.floor(now / 1000);
  const rest = now % 1000;
  if (rest) c.liquidKg = rest;
  else delete c.liquidKg;
  return now - had;
}

/**
 * Reader of the food and liquid books, for checks and benches (nothing is kept in play): where, why, kilograms of food and liquid
 * (more than nothing: it came there). What leaves one place comes to another, or was used, or was lost.
 */
export type LifeBooks = (where: 'colony' | 'craft', id: number, why: string, foodKg: number, liquidKg: number) => void;
let books: LifeBooks | null = null;
export const watchLife = (f: LifeBooks | null): void => void (books = f);
export function bookLife(where: 'colony' | 'craft', id: number, why: string, foodKg: number, liquidKg: number): void {
  if (books && (foodKg || liquidKg)) books(where, id, why, foodKg, liquidKg);
}
export const larderKg = (l: Larder | undefined): number => (l ? l.food * RATION_KG + l.liquid * LIQUID_KG : 0);
/** Everything in a hold (kg). */
export const holdKg = (c: { cargo: MaterialMap; larder?: Larder }): number => Object.values(c.cargo).reduce((a, t) => a + t, 0) * 1000 + larderKg(c.larder);

/** What is to be in the craft when it is loaded: everything more goes ashore, everything less is brought. */
export interface Stow extends Larder {
  cargo: MaterialMap;
  folk: number;
}
export type SettleWork = { op: 'found'; done: number; wait?: string } | ({ op: 'stow'; wait?: string } & Stow);

const int = (v: unknown, hi: number): boolean => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= hi;
export const larderOk = (l: unknown): l is Larder => typeof l === 'object' && l !== null && int((l as Larder).food, 1e7) && int((l as Larder).liquid, 1e7);
export const cargoOk = (v: unknown): v is MaterialMap => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).length <= 12
  && Object.entries(v).every(([m, t]) => (MATERIALS as readonly string[]).includes(m) && Number.isSafeInteger(t) && (t as number) > 0 && (t as number) <= 1e5);
export const stowOk = (o: unknown): o is Stow => larderOk(o) && cargoOk((o as Stow).cargo) && int((o as Stow).folk, 1000);
export const settleWorkOk = (o: Record<string, unknown>): boolean => (o.op === 'found' ? typeof o.done === 'number' && Number.isFinite(o.done) && o.done >= 0 && o.done <= 1e6 : stowOk(o));
