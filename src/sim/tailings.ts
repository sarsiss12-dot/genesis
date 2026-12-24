/**
 * ENDÜSTRİ-2B: what mines and refineries leave behind (DEC-0090).
 *
 * - One heap per tile: whole tonnes of everything that lies there, and of the components in it that nobody separated.
 *   Summary data, never single loads; its size does not grow with its age.
 * - A vein remembers what it gave (`Vein.dug`), so rock, components and what was separated follow from one running
 *   total: a tonne is either in the stock or in the heap, never in both. What is won back later leaves the heap.
 * - A heap costs room and hauling: above HEAP_FREE_T the mines of its tile slow down. The colony may leave it, fill the
 *   rock back into the ground for a tenth of the mines' work, or let automation do so when it pays (the default).
 * - Slag of a plant is inert: mass only. What lies in a heap is known to its owner as far as the ore was read.
 */
import { comesWith } from './ores';
import { canSeparate } from './research';
import { hasTech } from './researchState';
import { sideStock } from './mining';
import type { Colony, Heap, OreBody, PoliticalState, Resource, Sector } from './types';
import { RESOURCES } from './types';

/** Tonnes a tile takes without extra hauling; above it 5 % slower per as much again, at most a quarter. */
export const HEAP_FREE_T = 60_000;
export const HEAP_SLOW_MAX = 250;
/** Work a mine gives up to fill rock back (permille), and the rock (t) one mine can move back per hour. */
export const FILL_COST = 100;
export const FILL_T = 1500;
/** Winning a component back from a heap takes this many times the plant work of separating it from fresh ore. */
export const REWORK = 2;
/** Tonnes won back from one heap per hour at most: it has to be dug over. */
export const REWORK_T = 5;

export const TAILINGS = ['keep', 'fill'] as const;
export type Tailings = (typeof TAILINGS)[number];
export const TAILINGS_LABEL: Record<Tailings | 'auto', string> = { auto: 'Otomatik', keep: 'Beklet', fill: 'Hep geri doldur' };

const sumParts = (h: Pick<Heap, 'parts'>): number => Object.values(h.parts ?? {}).reduce((a, v) => a + v, 0);
/** Inert rock and slag of a heap (t). */
export const gangueOf = (h: Heap | undefined): number => (h ? h.t - sumParts(h) : 0);

/** Permille of the mines' rate a heap leaves, without filling back. */
export const haulRate = (h: Heap | undefined): number => 1000 - Math.min(HEAP_SLOW_MAX, h && h.t > HEAP_FREE_T ? Math.floor(((h.t - HEAP_FREE_T) * 50) / HEAP_FREE_T) : 0);
/** Whether the mines of a tile fill rock back this hour. */
export function filling(col: Pick<Colony, 'tailings'>, h: Heap | undefined): boolean {
  if (!h || col.tailings === 'keep' || gangueOf(h) <= 0) return false;
  return col.tailings === 'fill' || haulRate(h) < 1000 - FILL_COST;
}
/** Permille of the mines' rate on a tile under the colony's way with its heap: rock that goes back needs no hauling away. */
export const heapRate = (col: Pick<Colony, 'tailings'>, h: Heap | undefined): number => (filling(col, h) ? 1000 - FILL_COST : haulRate(h));

/** Barren rock (t) that came up with the first `t` tonnes of the main component: what neither it nor a component is. */
export const rockUp = (ore: OreBody, t: number): number => Math.floor((t * Math.max(0, 1_000_000 - ore.g - (ore.with ?? []).reduce((a, [, s]) => a + s, 0))) / ore.g);

/** What an hour of digging leaves on the tile: `amount` tonnes after `before`, `by` separated at once. */
export function heapMine(sec: Sector, ore: OreBody, before: number, amount: number, by: readonly (readonly [Resource, number])[]): void {
  let add = rockUp(ore, before + amount) - rockUp(ore, before);
  const parts: Partial<Record<Resource, number>> = {};
  for (const [r, share] of ore.with ?? []) {
    const left = comesWith(ore, share, before + amount) - comesWith(ore, share, before) - (by.find((x) => x[0] === r)?.[1] ?? 0);
    if (left <= 0) continue;
    parts[r] = left;
    add += left;
  }
  heapAdd(sec, add, parts);
}
/** Tonnes join a heap; `t` counts the components too. */
export function heapAdd(sec: Sector, t: number, parts: Partial<Record<Resource, number>> = {}): void {
  if (t <= 0 && !Object.keys(parts).length) return;
  const h: Heap = (sec.heap ??= { t: 0 });
  if (Object.keys(parts).length) {
    const all = { ...h.parts };
    for (const [r, v] of Object.entries(parts) as [Resource, number][]) all[r] = (all[r] ?? 0) + v;
    // One order of keys, whatever came first (state hash).
    h.parts = Object.fromEntries(RESOURCES.filter((r) => all[r]).map((r) => [r, all[r]!]));
  }
  h.t += t;
}
/** Rock goes back into the ground; the components stay on the heap. */
export function heapFill(sec: Sector, t: number): number {
  const h = sec.heap;
  const n = Math.min(t, gangueOf(h));
  if (!h || n <= 0) return 0;
  h.t -= n;
  h.back = (h.back ?? 0) + n;
  return n;
}

export interface Rework {
  sector: number;
  got: [Resource, number][];
}
/** What the plants win back this hour with the separation work the mines left (`sep` tonnes of fresh ore's worth). */
export function planRework(st: PoliticalState, col: Colony, sectors: readonly Sector[], stock: Record<string, number>, sep: number, room: (sector: number) => { of: number; fill: (t: number) => void }): { list: Rework[]; t: number } {
  const list: Rework[] = [];
  let left = Math.floor(sep / REWORK);
  let sum = 0;
  if (!canSeparate(st) || col.tailings === 'keep') return { list, t: 0 };
  for (const s of sectors) {
    if (left <= 0) break;
    if (s.owner !== st.id || !s.heap?.parts) continue;
    const yard = room(s.index);
    let here = Math.min(left, REWORK_T, yard.of);
    const got: [Resource, number][] = [];
    // The emptiest store first.
    const order = (Object.entries(s.heap.parts) as [Resource, number][]).map(([r, v]) => ({ r, v, gap: sideStock(col, r) - (stock[r] ?? 0) })).filter((x) => x.gap > 0).sort((a, b) => (stock[a.r] ?? 0) - (stock[b.r] ?? 0) || RESOURCES.indexOf(a.r) - RESOURCES.indexOf(b.r));
    for (const x of order) {
      const t = Math.min(here, x.v, x.gap);
      if (t <= 0) continue;
      got.push([x.r, t]);
      stock[x.r] = (stock[x.r] ?? 0) + t;
      here -= t;
      left -= t;
      sum += t;
      yard.fill(t);
    }
    if (got.length) list.push({ sector: s.index, got });
  }
  return { list, t: sum };
}
export function applyRework(sec: Sector, got: readonly [Resource, number][]): void {
  const h = sec.heap;
  if (!h?.parts) return;
  for (const [r, t] of got) {
    h.t -= t;
    if ((h.parts[r] ?? 0) - t > 0) h.parts[r] = h.parts[r]! - t;
    else delete h.parts[r];
  }
  if (!Object.keys(h.parts).length) delete h.parts;
}

/** What the owner knows of a heap: its mass always, its components once the state can tell them apart. */
export function heapView(st: Pick<PoliticalState, 'research' | 'assayed'>, h: Heap): { t: number; back?: number; parts?: Heap['parts']; unread?: true } {
  const read = !st.assayed || hasTech(st, 'B_GEO_SURVEY');
  return { t: h.t, ...(h.back ? { back: h.back } : {}), ...(h.parts && read ? { parts: { ...h.parts } } : {}), ...(read ? {} : { unread: true as const }) };
}
