/**
 * Native biosphere (F2.1-05): flora cover per sector and simple regional
 * flora families and fauna roles, all derived deterministically from the
 * body and sector (no RNG stream is consumed, so adding them changes no other
 * generated value). Native life is never recoloured or replaced by a
 * colonist: it keeps its own chemistry (climate.life).
 *
 * The flora/fauna lists are game assumptions (DEC-0024) inspired by
 * DESIGN_BIOSPHERE_VISUALS.md, not copied from any external art.
 */
import type { Body, Sector } from './types';

/** Small integer hash (deterministic, platform independent). */
export function hash32(a: number, b: number, c = 0): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function isLiquidSector(body: Body, sec: Pick<Sector, 'elevationM'>): boolean {
  return sec.elevationM < body.seaLevelM;
}

/**
 * Maximum flora cover of a sector, permille. Zero on lifeless, airless or
 * non-rocky bodies; high ground and deep liquid carry less.
 */
export function floraCap(body: Body, sec: Sector): number {
  const c = body.climate;
  if (!c || c.life === null || body.surfaceKind !== 'rocky' || c.pressureMbar <= 0) return 0;
  if (isLiquidSector(body, sec)) {
    const depth = body.seaLevelM - sec.elevationM;
    return Math.max(150, 700 - Math.floor(depth / 10));
  }
  const height = sec.elevationM - body.seaLevelM;
  return Math.max(150, Math.min(950, 950 - Math.floor(height / 8)));
}

/** Initial flora cover: the cap with a small deterministic per-sector variation. */
export function initialFlora(body: Body, sec: Sector): number {
  const cap = floraCap(body, sec);
  return cap === 0 ? 0 : Math.floor((cap * (850 + (hash32(body.id, sec.index, 1) % 151))) / 1000);
}

export const FLORA_FAMILIES = ['tree', 'shrub', 'groundcover', 'underwater', 'fungal', 'mineral'] as const;
export type FloraFamily = (typeof FLORA_FAMILIES)[number];
export const FLORA_LABEL: Record<FloraFamily, string> = {
  tree: 'Ağaç benzeri',
  shrub: 'Çalı / koloni',
  groundcover: 'Yer örtüsü',
  underwater: 'Sualtı örtüsü',
  fungal: 'Mantarsı',
  mineral: 'Mineral / lifli',
};

/**
 * Flora family of a sector, by chemistry and biome: liquid sectors carry
 * underwater cover, high ground low cover, silicon/boron worlds mineral or
 * fibrous forms; the rest is varied by the body and sector.
 */
export function floraFamily(body: Body, sec: Sector): FloraFamily | null {
  if (floraCap(body, sec) === 0) return null;
  if (isLiquidSector(body, sec)) return 'underwater';
  const life = body.climate!.life!;
  const height = sec.elevationM - body.seaLevelM;
  const h = hash32(body.id, sec.index, 2) % 100;
  if (life === 'silicon' || life === 'boron') return h < 60 ? 'mineral' : height > 3000 ? 'groundcover' : 'fungal';
  if (height > 3500) return 'groundcover';
  if (body.climate!.fluxPermille < 120) return h < 55 ? 'fungal' : 'groundcover';
  return h < 45 ? 'tree' : h < 75 ? 'shrub' : h < 90 ? 'groundcover' : 'fungal';
}

export type FaunaMedium = 'air' | 'land' | 'liquid';
export interface FaunaProfile {
  id: string;
  medium: FaunaMedium;
  label: string;
  /** Visual size class 1..3. */
  size: number;
  /** Sector the group ranges around. */
  sector: number;
}

/**
 * Minimal regional fauna (F2.1-05): about 2 flying, 3 land and a few aquatic
 * roles where suitable. Purely descriptive for now (hunting yields use flora
 * cover as a proxy, DEC-0024); flying roles need an atmosphere.
 */
export function faunaProfiles(body: Body): FaunaProfile[] {
  const c = body.climate;
  if (!c || c.life === null || body.surfaceKind !== 'rocky') return [];
  const land = body.sectors.filter((s) => !isLiquidSector(body, s) && floraCap(body, s) > 0);
  const liquid = body.sectors.filter((s) => isLiquidSector(body, s) && floraCap(body, s) > 0);
  const out: FaunaProfile[] = [];
  const at = (list: Sector[], k: number) => list[hash32(body.id, k, 3) % list.length]!.index;
  const roles: [FaunaMedium, string, number][] = [
    ['air', 'Süzülen otçul', 1],
    ['air', 'Avcı uçucu', 2],
    ['land', 'Sürü otçulu', 2],
    ['land', 'Küçük kazıcı', 1],
    ['land', 'Pusucu avcı', 3],
    ['liquid', 'Süzen yüzücü', 1],
    ['liquid', 'Derin avcı', 3],
  ];
  roles.forEach(([medium, label, size], k) => {
    if (medium === 'air' && c.pressureMbar < 300) return;
    const list = medium === 'liquid' ? liquid : land;
    if (list.length === 0) return;
    out.push({ id: `${body.id}-${k}`, medium, label, size, sector: at(list, k) });
  });
  return out;
}
