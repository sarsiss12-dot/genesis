/**
 * UZAY-ARAÇ-1.1 D (YERSEC-04): what a state remembers of buildings of others that it once really saw and made out.
 *
 * A record is a copy of a few fields at the hour of the look (where, what kind, whose, when), never a link to the thing
 * itself: nothing that happens out of sight (built on, damaged, taken, pulled down) changes it. Only another real look at
 * the same tile does: it writes down what stands there now, or that there is nothing. Looks are the live sight of own
 * tiles and units on explored ground, and an observatory whose instrument resolves far more than the tile itself.
 * Units have the same memory in `PoliticalState.seen` (sim/sight), one record per unit wherever it is seen again.
 */
import { familyOf } from './macro';
import { BUILDING_TYPES, type Body, type Id, type PoliticalState, type Sector, type SeenSite } from './types';

/** At most this many records of a state (the oldest go first). */
export const SITES_CAP = 256;
/** How many bits finer than the tile an instrument must resolve to make out a building on it: a map of the ground is no list of what stands there. */
export const SITE_BITS = 5;
/** A look counts as "now" until the next hour. */
export const FRESH_TICKS = 60;

/** What a look at a tile shows of the buildings of others. */
export function sitesOn(sec: Pick<Sector, 'index' | 'owner' | 'macro' | 'buildings'>, viewer: Id, tick: number): SeenSite[] {
  if (sec.owner === null || sec.owner === viewer) return [];
  const owner = sec.owner;
  const whole = (sec.macro ?? []).filter((c) => c.width > 0).map((c): SeenSite => ({ sector: sec.index, slot: c.slot, width: c.width, family: c.family, owner, tick }));
  if (whole.length) return whole.sort((a, b) => a.slot - b.slot);
  // Worlds without complexes: the group on the tile, by what there is most of.
  const [first] = BUILDING_TYPES.filter((t) => (sec.buildings[t] ?? 0) > 0).sort((a, b) => sec.buildings[b]! - sec.buildings[a]! || BUILDING_TYPES.indexOf(a) - BUILDING_TYPES.indexOf(b));
  return first ? [{ sector: sec.index, slot: 0, width: 3, family: familyOf(first), owner, tick }] : [];
}

/** Tiles of a body were really seen: their records become what stands there now. */
export function lookAt(st: PoliticalState, b: Body, tiles: Iterable<number>, tick: number): void {
  const key = String(b.id);
  const old = st.sites?.[key];
  const fresh: SeenSite[] = [];
  const looked = new Set<number>();
  for (const i of tiles) {
    looked.add(i);
    const sec = b.sectors[i]!;
    if (sec.owner !== null && sec.owner !== st.id) fresh.push(...sitesOn(sec, st.id, tick));
  }
  if (!fresh.length && !old?.some((r) => looked.has(r.sector))) return;
  const list = [...(old ?? []).filter((r) => !looked.has(r.sector)), ...fresh].sort((x, y) => x.sector - y.sector || x.slot - y.slot);
  const all = { ...st.sites, [key]: list };
  if (!list.length) delete all[key];
  if (Object.keys(all).length) st.sites = all;
  else delete st.sites;
}

/** Once an hour: no more than SITES_CAP records, the oldest dropped (ties: body, tile, slot). */
export function capSites(st: PoliticalState): void {
  if (!st.sites) return;
  const all = Object.entries(st.sites).flatMap(([k, l]) => l.map((r) => ({ k, r })));
  if (all.length <= SITES_CAP) return;
  const drop = new Set(all.sort((x, y) => x.r.tick - y.r.tick || Number(x.k) - Number(y.k) || x.r.sector - y.r.sector || x.r.slot - y.r.slot).slice(0, all.length - SITES_CAP).map((x) => x.r));
  const left = Object.entries(st.sites).map(([k, l]) => [k, l.filter((r) => !drop.has(r))] as const).filter(([, l]) => l.length);
  st.sites = Object.fromEntries(left);
}
