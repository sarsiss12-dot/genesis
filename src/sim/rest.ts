/**
 * LOJİSTİK-1.1 (DEC-0112): a plant with nothing to do does not hold its people. A mine whose targets are full, a workshop
 * that waits for its material: after a few hours without work only a watch stays, the others are free for carrying, for
 * building, for other plants. The watch goes on working; as soon as there is more to do than it can manage, the whole crew
 * is called back (they return by the ordinary hourly steps of `smoothJobs`).
 *
 * One worker is counted once: a resting plant offers only the places of its watch (`demand` in sim/life) and does only the
 * work of its watch (`crewShare` in the rates of mines, collectors and plants). Resting is the automatic allocation's own
 * matter: shares or an order set by hand, and a job the player raised, keep their people where they are.
 */
import { BUILDING_JOBS } from './life';
import type { Body, BuildingType, Colony, Id, Job } from './types';

/** Hours without work before the crew leaves; the share (permille) of the watch; below which share of its rate a plant is idle. */
export const REST_AFTER_H = 3;
export const WATCH = 200;
const IDLE_BELOW = 200;
/** BİLİM-1: laboratories too: with nothing to find out and enough on record only a watch stays. */
export type RestKind = 'mine' | 'collector' | 'refinery' | 'workshop' | 'biolab' | 'techlab' | 'observatory';
const KINDS: readonly RestKind[] = ['mine', 'collector', 'refinery', 'workshop', 'biolab', 'techlab', 'observatory'];
export const restKey = (b: RestKind, sector: number): string => `${b}:${sector}`;
export const restOk = (k: string, v: unknown): boolean => /^(mine|collector|refinery|workshop|biolab|techlab|observatory):\d+$/.test(k) && Number.isSafeInteger(v) && (v as number) >= 1 && (v as number) <= REST_AFTER_H;
const jobOf = (b: RestKind): Job => BUILDING_JOBS[b][0];
/** Whether the automatic allocation may move the people of a job. */
const free = (col: Pick<Colony, 'labor'>, j: Job): boolean => col.labor.mode === 'auto' && col.labor.levels?.[j] !== 'high';

/** Share (permille) of its crew a plant of a tile has places for. */
export function crewShare(col: Pick<Colony, 'labor' | 'rest'>, b: BuildingType, sector: number): number {
  if (!col.rest || !(KINDS as readonly string[]).includes(b)) return 1000;
  return (col.rest[restKey(b as RestKind, sector)] ?? 0) >= REST_AFTER_H && free(col, jobOf(b as RestKind)) ? WATCH : 1000;
}
/** What an hour of a plant came to: how much it could have done, how much it did (same unit); null: it cannot be told yet. */
export interface HourOf {
  kind: RestKind;
  sector: number;
  could: number;
  did: number;
}
/** Count the hours without work. `hours` holds every plant that could be judged; the others keep their count. */
export function restHour(col: Colony, body: Body, owner: Id, hours: readonly HourOf[]): void {
  const by = new Map<string, HourOf>();
  for (const h of hours) {
    const k = restKey(h.kind, h.sector);
    const was = by.get(k);
    by.set(k, was ? { ...h, could: was.could + h.could, did: was.did + h.did } : h);
  }
  const rest = { ...col.rest };
  for (const [k, h] of by) {
    const resting = (rest[k] ?? 0) >= REST_AFTER_H && crewShare(col, h.kind, h.sector) < 1000;
    // The watch at its limit calls the others back.
    const idle = resting ? h.did * 10 < h.could * 9 : h.did * 1000 < h.could * IDLE_BELOW;
    if (!idle) delete rest[k];
    else rest[k] = Math.min(REST_AFTER_H, (rest[k] ?? 0) + 1);
  }
  for (const k of Object.keys(rest)) {
    const [b, i] = k.split(':') as [RestKind, string];
    const q = body.sectors[Number(i)];
    if (!q || q.owner !== owner || !((q.buildings[b] ?? 0) + (q.undergroundBuildings[b] ?? 0))) delete rest[k];
  }
  if (Object.keys(rest).length) col.rest = Object.fromEntries(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)));
  else delete col.rest;
}
/** People a colony's resting plants set free. */
export function restPeople(col: Pick<Colony, 'labor' | 'rest'>, body: Body, owner: Id): number {
  if (!col.rest) return 0;
  let n = 0;
  for (const k of Object.keys(col.rest)) {
    const [b, i] = k.split(':') as [RestKind, string];
    const q = body.sectors[Number(i)];
    if (!q || q.owner !== owner) continue;
    const all = Math.ceil((((q.buildings[b] ?? 0) + (q.undergroundBuildings[b] ?? 0)) * BUILDING_JOBS[b][1] * (1000 - q.damage)) / 1000);
    n += all - Math.ceil((all * crewShare(col, b, q.index)) / 1000);
  }
  return n;
}
