/**
 * Visual relief of a body (F2.1-03): the terrain query's solid and liquid
 * heights turned into screen radii, with a vertical exaggeration so that
 * mountains, coasts and trenches read as a real silhouette at close zoom.
 * Profiles are sampled at a zoom-dependent resolution (LOD) and cached per
 * body; the cache key includes the craters, so new impacts show at once.
 */
import { hasSea, terrainAt } from '../sim/terrainQuery';
import type { Body } from '../sim/types';

/** Radius change per metre of height (fraction of the body radius); +-8 km -> +-3.5 %. */
export const RELIEF_EXAGGERATION = 0.035 / 8000;
/**
 * Close-zoom readability: the exaggeration grows with the on-screen radius
 * (x1 up to 400 px, x4.5 from 1800 px), quantised so cached profiles are reused.
 */
export function reliefScale(rPx: number | undefined): number {
  if (rPx === undefined || !(rPx > 400)) return 1;
  return Math.round(Math.min(4.5, rPx / 400) * 4) / 4;
}

/** Below this on-screen radius the body is drawn as a plain disk (far LOD). */
export const PROFILE_MIN_PX = 70;

export function datumM(body: Body): number {
  return hasSea(body) ? body.seaLevelM : 0;
}

/** Radius factor (x body radius) of a height in metres. */
export function heightFactor(body: Body, m: number, scale = 1): number {
  const h = Math.max(-9000, Math.min(9000, m - datumM(body)));
  return 1 + h * RELIEF_EXAGGERATION * scale;
}

export interface Profile {
  n: number;
  /** Solid ground radius factor at angle k/n (body frame). */
  solid: Float32Array;
  /** Visible top (liquid surface where liquid, else solid). */
  top: Float32Array;
  /** 1 where the sample is liquid. */
  liquid: Uint8Array;
  /** Highest visible top factor (>= 1 when anything rises above the datum). */
  maxTop: number;
  /** Visible relief span: max(top) - min(top), as a radius factor. */
  span: number;
  /** Deepest liquid column (top - solid), as a radius factor. */
  maxDepth: number;
}

/** Bounded LRU of sampled profiles (key includes craters and sea level, so impacts invalidate it). */
export const PROFILE_CACHE_MAX = 48;
const cache = new Map<string, Profile>();

/** Number of profile samples for an on-screen radius (LOD). */
export function profileSamples(rPx: number): number {
  const n = Math.round(rPx * 0.75);
  return Math.max(96, Math.min(1536, n - (n % 32)));
}

export function bodyProfile(body: Body, n: number, scale = 1): Profile {
  const key = `${body.id}:${n}:${scale}:${body.craters.length}:${body.seaLevelM}`;
  let p = cache.get(key);
  if (p) {
    // True LRU: a hit moves the entry to the young end.
    cache.delete(key);
    cache.set(key, p);
    return p;
  }
  p = { n, solid: new Float32Array(n), top: new Float32Array(n), liquid: new Uint8Array(n), maxTop: 1, span: 0, maxDepth: 0 };
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = 0; k < n; k++) {
    const q = terrainAt(body, k / n);
    const s = heightFactor(body, q.solidM ?? datumM(body), scale);
    const top = q.liquidTopM !== null ? heightFactor(body, q.liquidTopM, scale) : s;
    p.solid[k] = s;
    p.top[k] = top;
    p.liquid[k] = q.liquid ? 1 : 0;
    lo = Math.min(lo, top);
    hi = Math.max(hi, top);
    if (q.liquid) p.maxDepth = Math.max(p.maxDepth, top - s);
  }
  p.maxTop = Math.max(1, hi);
  p.span = hi - lo;
  if (cache.size >= PROFILE_CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, p);
  return p;
}

/** Visible surface radius factor at a body-frame angle (for anchoring units, buildings, flashes). */
export function surfaceFactor(body: Body, bodyAngle: number, kind: 'top' | 'solid' = 'top', scale = 1): number {
  if (body.surfaceKind !== 'rocky' || body.sectors.length === 0) return 1;
  const q = terrainAt(body, bodyAngle);
  return heightFactor(body, kind === 'top' && q.liquidTopM !== null ? q.liquidTopM : (q.solidM ?? datumM(body)), scale);
}
