/**
 * KOLONİ-1 (DEC-0151): what lies in the hold of a craft besides whole tonnes of goods: rations and liquid for a settlement, by
 * weight; and the two jobs of a standing craft that belong to a settlement, loading and setting up its kit (sim/settle).
 */
import type { Larder } from './craft';
import type { MaterialMap } from './types';
import { MATERIALS } from './types';

/** Weight of one day of one person: food, and the liquid that goes with it (much of it is won back aboard and in a habitat). */
export const RATION_KG = 1;
export const LIQUID_KG = 3;
/** Of the liquid settlers use on their way four fifths come back from the closed loop of the cabin; the rest is stored for them. */
export const tripLiquid = (peopleDays: number): number => Math.ceil(Math.max(0, peopleDays) / 5);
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
