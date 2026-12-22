/**
 * F5.1-02: building instances ("sites") and complexes (DEC-0038).
 *
 * The per-sector counts (`Sector.buildings`) stay the authoritative economy
 * ledger. Sites are the placement layer on top of them: every surface
 * building except pylons (masts, no ground slot) has exactly one site with an
 * id, a slot (one capacity slot of the sector, so footprints never overlap),
 * a variant seed and optionally a complex. The invariant
 *   sites of type T in a sector === buildings[T] (T != pylon)
 * is restored by `syncSites` after anything that changes counts (worldgen,
 * start kits, meteors, migration); build orders place their site exactly
 * where the player put the ghost (order.slot). No double counting: a site
 * never adds capacity, production or cost of its own.
 *
 * Complexes: adjacent sites (neighbour slots) of compatible types form a
 * complex; a new building placed next to a complex that accepts its type
 * joins it (expansion) and needs 15 % less work (shared infrastructure).
 */
import { hash32 } from './biosphere';
import { sectorCapacity } from './economy';
import { terrainSlope } from './terrainQuery';
import type { Body, BuildingSite, BuildingType, ComplexKind, GameState, Id, Sector, SiteArt } from './types';

export const COMPLEX_KINDS: Record<ComplexKind, { label: string; members: readonly BuildingType[] }> = {
  agri: { label: 'Tarım yerleşkesi', members: ['farm', 'ranch', 'pump', 'tank', 'storage'] },
  industry: { label: 'Sanayi yerleşkesi', members: ['mine', 'refinery', 'workshop', 'storage'] },
  energy: { label: 'Enerji parkı', members: ['solar', 'geothermal', 'battery'] },
  science: { label: 'Araştırma kampüsü', members: ['biolab', 'techlab', 'observatory'] },
  civic: { label: 'Kent merkezi', members: ['housing', 'admin', 'storage'] },
};
/**
 * F6.2-02: complex templates — one order group over several adjacent slots of one sector.
 * The member building counts stay the economy authority (no extra capacity or output);
 * the template reserves the whole footprint at once and the members form one complex.
 */
export const COMPLEX_TEMPLATES = {
  habitat: { label: 'Yaşam kompleksi', kind: 'civic', members: ['housing', 'housing', 'housing'] },
  campus: { label: 'Bilim kompleksi', kind: 'science', members: ['biolab', 'techlab', 'observatory'] },
  works: { label: 'Maden ve sanayi kompleksi', kind: 'industry', members: ['mine', 'refinery', 'storage'] },
  // F6.3-CLOSE-03: seabed templates V1 (life and research first). Placed only in a liquid sector, on its
  // seabed slots; each member keeps the ordinary building rules (habitat or crossing research, energy,
  // workforce, materials), so a non-aquatic species needs the aquatic life-support research.
  reefHabitat: { label: 'Sualtı yaşam kompleksi', kind: 'civic', members: ['housing', 'housing', 'storage'], medium: 'liquid' },
  reefLab: { label: 'Sualtı araştırma kompleksi', kind: 'science', members: ['biolab', 'biolab', 'techlab'], medium: 'liquid' },
} as const satisfies Record<string, { label: string; kind: ComplexKind; members: readonly BuildingType[]; medium?: 'liquid' }>;
/** F6.3-CLOSE-03: the medium a template is restricted to (undefined: any sector the members allow). */
export const templateMedium = (t: ComplexTemplate): 'liquid' | undefined => (COMPLEX_TEMPLATES[t] as { medium?: 'liquid' }).medium;
export type ComplexTemplate = keyof typeof COMPLEX_TEMPLATES;
export const COMPLEX_TEMPLATE_IDS = Object.keys(COMPLEX_TEMPLATES) as ComplexTemplate[];

/**
 * First slot of a free, flat footprint of `width` adjacent slots (nearest the preferred start, else
 * the sector centre); null when none. A footprint never crosses the sector border (explicit rule).
 */
export function freeFootprint(body: Body, sec: Sector, width: number, pending: readonly number[] = [], prefer?: number): number | null {
  const slots = slotCount(body, sec);
  const c = prefer ?? Math.max(0, Math.floor((slots - width) / 2));
  for (let d = 0; d < slots; d++)
    for (const s of d === 0 ? [c] : [c - d, c + d]) {
      if (s < 0 || s + width > slots) continue;
      let ok = true;
      for (let i = 0; i < width && ok; i++) if (slotBlock(body, sec, s + i, pending)) ok = false;
      if (ok) return s;
    }
  return null;
}

/** After a member of a template group stands: every standing member in the footprint shares one complex. */
export function mergeFootprint(state: Pick<GameState, 'nextId'>, sec: Sector, foot: readonly [number, number], kind: ComplexKind): void {
  const inFoot = (sec.sites ?? []).filter((x) => x.slot >= foot[0] && x.slot < foot[0] + foot[1] && COMPLEX_KINDS[kind].members.includes(x.type));
  if (inFoot.length < 2) return;
  const have = inFoot.map((x) => x.complex).filter((c): c is number => c !== undefined && sec.complexes?.[String(c)] === kind);
  const cid = have.length ? Math.min(...have) : state.nextId++;
  const old = new Set(inFoot.map((x) => x.complex).filter((c): c is number => c !== undefined && c !== cid));
  for (const x of inFoot) x.complex = cid;
  sec.complexes = { ...(sec.complexes ?? {}), [String(cid)]: kind };
  // A complex left with fewer than two members dissolves.
  for (const o of old) {
    const left = (sec.sites ?? []).filter((x) => x.complex === o);
    if (left.length < 2) {
      for (const x of left) delete x.complex;
      delete sec.complexes[String(o)];
    }
  }
}

const KIND_ORDER: readonly ComplexKind[] = ['science', 'energy', 'industry', 'agri', 'civic'];
/** Most members of one complex. */
export const COMPLEX_MAX = 8;
/** Work of a building that joins an existing complex (permille of the normal work). */
export const COMPLEX_WORK_PERMILLE = 850;
/** Steepest ground (rise over run, about 2°) a building can stand on: the steepest 1–2 % of land slots on a typical start world. */
export const MAX_BUILD_SLOPE = 0.035;

/** Whether a type has a site (pylons are masts without a ground slot). */
export const hasSite = (t: BuildingType) => t !== 'pylon';

/** Slots of a sector for sites (one per capacity slot). */
export const slotCount = (body: Body, sec: Sector) => sectorCapacity(body, sec);

/** Body angle (turns) of a slot centre. */
export function slotAngle(body: Body, sector: number, slot: number, slots: number): number {
  return (sector + (slot + 0.5) / slots) / body.sectors.length;
}

/** Ground slope at a slot (seabed in liquid sectors). */
export function slotSlope(body: Body, sec: Sector, slot: number, slots = slotCount(body, sec)): number {
  const n = body.sectors.length;
  return terrainSlope(body, slotAngle(body, sec.index, slot, slots), 0.5 / (n * slots));
}

/** Occupied slots of a sector (sites plus pending build orders' slots). */
function occupied(sec: Sector, pending: readonly number[]): Set<number> {
  const s = new Set<number>(pending);
  for (const x of sec.sites ?? []) s.add(x.slot);
  return s;
}

/**
 * Why a slot cannot take a new building (null: it can): out of range, taken
 * (by a site or a queued order) or too steep.
 */
export function slotBlock(body: Body, sec: Sector, slot: number, pending: readonly number[] = []): string | null {
  const slots = slotCount(body, sec);
  if (!Number.isInteger(slot) || slot < 0 || slot >= slots) return `yer ${slot} bu sektörde yok (0–${slots - 1})`;
  if (occupied(sec, pending).has(slot)) return `yer ${slot} dolu`;
  const sl = Math.abs(slotSlope(body, sec, slot, slots));
  if (sl > MAX_BUILD_SLOPE) return `zemin çok eğimli (%${Math.round(sl * 100)} > %${Math.round(MAX_BUILD_SLOPE * 100)})`;
  return null;
}

/**
 * Free slot for a building: the given slot if valid, else the free slot
 * nearest the preferred one (sector centre by default) that is not too steep;
 * ties to the lower slot. null when none.
 */
export function freeSlot(body: Body, sec: Sector, pending: readonly number[] = [], prefer?: number): number | null {
  const slots = slotCount(body, sec);
  const taken = occupied(sec, pending);
  const c = prefer ?? Math.floor(slots / 2);
  for (let d = 0; d < slots; d++) {
    for (const s of d === 0 ? [c] : [c - d, c + d]) {
      if (s < 0 || s >= slots || taken.has(s)) continue;
      if (Math.abs(slotSlope(body, sec, s, slots)) > MAX_BUILD_SLOPE) continue;
      return s;
    }
  }
  return null;
}

/** Complex a new building of `type` at `slot` would join (or found with a neighbour). */
export function complexAt(sec: Sector, slot: number, type: BuildingType): { join: number | null; kind: ComplexKind | null } {
  const sites = sec.sites ?? [];
  const nb = sites.filter((x) => x.slot === slot - 1 || x.slot === slot + 1).sort((a, b) => a.id - b.id);
  for (const x of nb) {
    if (x.complex === undefined) continue;
    const kind = sec.complexes?.[String(x.complex)];
    const size = sites.filter((y) => y.complex === x.complex).length;
    if (kind && COMPLEX_KINDS[kind].members.includes(type) && size < COMPLEX_MAX) return { join: x.complex, kind };
  }
  for (const x of nb) {
    if (x.complex !== undefined) continue;
    const kind = KIND_ORDER.find((k) => COMPLEX_KINDS[k].members.includes(type) && COMPLEX_KINDS[k].members.includes(x.type));
    if (kind) return { join: null, kind };
  }
  return { join: null, kind: null };
}

/** Add a site (slot given, or the nearest free one). Returns it, or null when the sector has no room. */
export function addSite(state: Pick<GameState, 'nextId'>, body: Body, sec: Sector, type: BuildingType, slot?: number | null, art?: SiteArt): BuildingSite | null {
  if (!hasSite(type)) return null;
  // A slot chosen for an order is honoured if still free (the slope was checked when it was ordered).
  const s = slot != null && Number.isInteger(slot) && slot >= 0 && slot < slotCount(body, sec) && !occupied(sec, []).has(slot) ? slot : freeSlotAny(body, sec, slot ?? undefined);
  if (s === null) return null;
  const id = state.nextId++;
  const site: BuildingSite = { id, type, slot: s, seed: hash32(body.id, sec.index, id) };
  if (art) site.art = { style: art.style, base: art.base };
  const cx = complexAt(sec, s, type);
  if (cx.join !== null) site.complex = cx.join;
  else if (cx.kind) {
    // Found a complex with the free neighbour of a compatible type.
    const cid = state.nextId++;
    const nb = (sec.sites ?? []).filter((x) => (x.slot === s - 1 || x.slot === s + 1) && x.complex === undefined && COMPLEX_KINDS[cx.kind!].members.includes(x.type)).sort((a, b) => a.id - b.id)[0]!;
    nb.complex = cid;
    site.complex = cid;
    sec.complexes = { ...(sec.complexes ?? {}), [String(cid)]: cx.kind };
  }
  sec.sites = [...(sec.sites ?? []), site].sort((a, b) => a.slot - b.slot || a.id - b.id);
  return site;
}

/** Slot for a site when counts must be mirrored: free slot ignoring the slope limit if no flat one is left. */
function freeSlotAny(body: Body, sec: Sector, prefer?: number): number | null {
  const s = freeSlot(body, sec, [], prefer);
  if (s !== null) return s;
  const slots = slotCount(body, sec);
  const taken = occupied(sec, []);
  for (let i = 0; i < slots; i++) if (!taken.has(i)) return i;
  // Over capacity (legacy saves, capacity shrunk by impacts): stack beyond the last slot.
  let k = slots;
  while (taken.has(k)) k++;
  return k;
}

/** Remove the most recent site of a type; complexes that drop below two members dissolve. */
export function removeSite(sec: Sector, type: BuildingType, siteId?: Id): void {
  const list = sec.sites ?? [];
  let idx = siteId === undefined ? -1 : list.findIndex((x) => x.id === siteId && x.type === type);
  if (idx < 0) for (let i = 0; i < list.length; i++) if (list[i]!.type === type && (idx < 0 || list[i]!.id > list[idx]!.id)) idx = i;
  if (idx < 0) return;
  const [gone] = list.splice(idx, 1);
  if (gone!.complex !== undefined) {
    const left = list.filter((x) => x.complex === gone!.complex);
    if (left.length < 2) {
      for (const x of left) delete x.complex;
      if (sec.complexes) delete sec.complexes[String(gone!.complex)];
    }
  }
  if (!list.length) delete sec.sites;
  else sec.sites = list;
  if (sec.complexes && !Object.keys(sec.complexes).length) delete sec.complexes;
}

/** Restore the invariant sites(T) === buildings[T] for one sector (deterministic, by type order). */
export function syncSites(state: Pick<GameState, 'nextId'>, body: Body, sec: Sector, art?: SiteArt): void {
  const have = new Map<BuildingType, number>();
  for (const x of sec.sites ?? []) have.set(x.type, (have.get(x.type) ?? 0) + 1);
  for (const [t, c] of have) {
    for (let k = c; k > (sec.buildings[t] ?? 0); k--) removeSite(sec, t);
  }
  for (const [t, c] of Object.entries(sec.buildings) as [BuildingType, number][]) {
    if (!hasSite(t)) continue;
    for (let k = have.get(t) ?? 0; k < c; k++) addSite(state, body, sec, t, null, art);
  }
}

/** Whether a sector's sites mirror its counts. */
export function sitesInSync(sec: Sector): boolean {
  const have: Partial<Record<BuildingType, number>> = {};
  for (const x of sec.sites ?? []) have[x.type] = (have[x.type] ?? 0) + 1;
  for (const [t, c] of Object.entries(sec.buildings) as [BuildingType, number][]) if (hasSite(t) && (have[t] ?? 0) !== c) return false;
  for (const [t, c] of Object.entries(have) as [BuildingType, number][]) if ((sec.buildings[t] ?? 0) !== c) return false;
  return true;
}

/** F6.3-06: art profile of an owner (its species' architecture family and base element). */
export function siteArt(state: Pick<GameState, 'states' | 'species'>, owner: number | null): SiteArt | undefined {
  const st = owner === null ? undefined : state.states.find((q) => q.id === owner);
  const sp = st ? state.species[st.speciesIndex] : undefined;
  return sp ? { style: sp.style, base: sp.design.biochem } : undefined;
}

/**
 * F6.3-06 (KI-0062): pin the art profile of sites saved before F6.3 (no `art`). Sectors never
 * change owner in the simulation so far (only world generation assigns them), so the owner at
 * load time is the builder: its species' family/base is the real identity. Sites in unowned
 * sectors keep no profile and draw with the fixed neutral profile (never a later owner's).
 * Returns the number of sites stamped. Load-time normalisation; no schema change.
 */
export function stampLegacyArt(state: GameState): number {
  let n = 0;
  for (const b of state.bodies)
    for (const sec of b.sectors) {
      if (!sec.sites?.length || sec.owner === null) continue;
      const art = siteArt(state, sec.owner);
      if (!art) continue;
      for (const site of sec.sites)
        if (!site.art) {
          site.art = { style: art.style, base: art.base };
          n++;
        }
    }
  return n;
}

/** Sync every sector of every body (worldgen, load/migration, hourly safety net). Species worlds only. */
export function syncAllSites(state: GameState): void {
  if (!state.states.some((s) => s.life)) return;
  for (const b of state.bodies) {
    if (b.surfaceKind !== 'rocky') continue;
    for (const s of b.sectors) if ((s.sites || Object.keys(s.buildings).length) && !sitesInSync(s)) syncSites(state, b, s, siteArt(state, s.owner));
  }
}
