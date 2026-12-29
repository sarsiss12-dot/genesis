/**
 * ASTEROİT-1.1 C (DEC-0147): what a colony can get of an ore at home, by what its state has read, and which ores hold something up:
 * the one judgement behind the automatic choice of ore on a stone, the AI's decision to send a miner, and the comparison on the
 * mining screen. It only sorts; it makes, moves and promises nothing, and it knows no more than the state does.
 */
import { layerAssayed } from './economy';
import { LINES, processLock, type Process } from './processes';
import { handOf } from './stores';
import { RESOURCES, type Body, type Colony, type Material, type PoliticalState, type Resource } from './types';
import { buriedRead } from './veins';

/** Tonnes in own, read ground from which on an ore counts as had at home; below, a mine would be worked out in days. */
export const HOME_T = 500;
/** Tonnes in the stores that keep a process going for a while. */
const HAND_T = 20;

export interface HomeOre {
  /** Tonnes in own ground that was read, and in read ground nobody owns (an outpost away). */
  own: number;
  free: number;
}
/** What the state has read at home, by ore. */
export function homeOres(st: PoliticalState, body: Body): Partial<Record<Resource, HomeOre>> {
  const out: Partial<Record<Resource, HomeOre>> = {};
  for (const q of body.sectors) {
    if (q.owner !== null && q.owner !== st.id) continue;
    for (const layer of ['surface', 'underground'] as const) {
      if (!layerAssayed(st, body.id, q.index, layer)) continue;
      for (const [r, t] of Object.entries(layer === 'surface' ? q.surface : q.underground) as [Resource, number][]) {
        if (!t || (layer === 'underground' && !buriedRead(st, body, q.index, r))) continue;
        const o = (out[r] ??= { own: 0, free: 0 });
        o[q.owner === null ? 'free' : 'own'] += t;
      }
    }
  }
  return out;
}
/** Own tiles whose surface or depth nobody has read yet: home may still hold what it seems to lack. */
export const unreadOwn = (st: PoliticalState, body: Body): number =>
  body.sectors.filter((q) => q.owner === st.id && !(layerAssayed(st, body.id, q.index, 'surface') && layerAssayed(st, body.id, q.index, 'underground'))).length;

const isRaw = (m: Material): m is Resource => (RESOURCES as readonly Material[]).includes(m);
/**
 * Ores without which a class of materials cannot be made here at all, though it is known how: neither in the stores nor in own ground, for
 * any of its processes. An ore another recipe can do without is not in the list.
 */
export function missingOres(st: PoliticalState, col: Pick<Colony, 'stock' | 'loads'>, home: Partial<Record<Resource, HomeOre>>): Set<Resource> {
  const has = (r: Resource) => handOf(col, r) >= HAND_T || (home[r]?.own ?? 0) >= HOME_T;
  const style = st.vehicles?.style;
  const usable = (p: Process) => !p.stopgap && !processLock(st, p) && (p.family === 'both' || !style || (p.family === 'organic') === (style === 'biological'));
  const seen = new Map<Material, boolean>();
  const got = (m: Material): boolean => {
    if (isRaw(m)) return has(m);
    if (m === 'biomass' || handOf(col, m) >= HAND_T) return true;
    const known = seen.get(m);
    if (known !== undefined) return known;
    seen.set(m, false);
    const ok = LINES.some((l) => l.out === m && l.ways.some((p) => usable(p) && p.list.every(([x]) => got(x))));
    seen.set(m, ok);
    return ok;
  };
  const out = new Set<Resource>();
  for (const l of LINES) {
    const ways = l.ways.filter(usable);
    if (!ways.length || ways.some((p) => p.list.every(([x]) => got(x)))) continue;
    for (const p of ways) for (const [m] of p.list) if (isRaw(m) && !has(m)) out.add(m);
  }
  return out;
}
/** How a colony stands with ores: `missing` holds something up, `plenty` is dug at home, every other is wanted for its own sake. */
export interface OreNeeds {
  home: Partial<Record<Resource, HomeOre>>;
  missing: ReadonlySet<Resource>;
}
export function oreNeeds(st: PoliticalState, col: Pick<Colony, 'stock' | 'loads'>, body: Body): OreNeeds {
  const home = homeOres(st, body);
  return { home, missing: missingOres(st, col, home) };
}
export const plentyAtHome = (n: OreNeeds, r: Resource): boolean => (n.home[r]?.own ?? 0) >= HOME_T;
