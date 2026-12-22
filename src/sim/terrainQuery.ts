/**
 * Terrain query (F2.1-03): the one helper every layer uses to ask "what is
 * at this angle of this body?": solid ground height, liquid surface and
 * depth, the sector, and world <-> body angle conversion. Drawing, picking,
 * unit/building anchoring and meteor craters use it, so the 0/360 seam, both
 * spin directions and save/load behave the same everywhere.
 *
 * The solid profile interpolates the authoritative sector elevations
 * and carves the persistent craters. New species worlds (`relief: 2`) use the
 * landforms of landform.ts; older ones smoothstep between sector centres plus
 * micro-relief. It is clamped
 * so that it never contradicts the simulation rule: a liquid sector's ground
 * stays below the liquid surface and a land sector's above it (coasts become
 * cliffs or shelves at the sector edge). Gas giants and stars have no solid
 * ground (solidM null, no fake surface). Deterministic, render-independent.
 */
import { hash32 } from './biosphere';
import { sectorOf } from './coords';
import { landHeight } from './landform';
import { turnDiff, wrapTurns } from './dmath';
import { rotationAt } from './orbit';
import type { Body, Turns } from './types';

export interface TerrainPoint {
  /** Angle in the body's own (surface) frame, [0, 1). */
  bodyAngle: Turns;
  sector: number;
  /** Solid ground height (m, same datum as sector elevations); null where there is no solid surface. */
  solidM: number | null;
  /** Liquid surface height (m) where liquid covers the ground, else null. */
  liquidTopM: number | null;
  /** Liquid depth (m), 0 on land. */
  depthM: number;
  /** Same classification as the simulation (isOcean of the sector). */
  liquid: boolean;
}

/** Micro-relief cells per sector and amplitude (m). */
export const RELIEF_CELLS = 8;
const RELIEF_M = 380;
const RUGGED_M = 900;
/** Minimum height (m) of a coast cliff / shelf above or below the liquid surface. */
export const SHORE_M = 40;

export const hasSea = (body: Body) => body.seaLevelM > -1e8;

export function worldToBodyAngle(body: Body, worldAngle: Turns, t: number): Turns {
  return wrapTurns(worldAngle - rotationAt(body, t));
}

export function bodyToWorldAngle(body: Body, bodyAngle: Turns, t: number): Turns {
  return wrapTurns(bodyAngle + rotationAt(body, t));
}

const smoothstep = (f: number) => f * f * (3 - 2 * f);

function noise1(body: Body, x: number, cells: number): number {
  const i0 = Math.floor(x);
  const f = x - i0;
  const a = (hash32(body.id, ((i0 % cells) + cells) % cells, 7) % 2001) / 1000 - 1;
  const b = (hash32(body.id, (((i0 + 1) % cells) + cells) % cells, 7) % 2001) / 1000 - 1;
  return a + (b - a) * smoothstep(f);
}

/** Profile of worlds made before TERRAIN-1 (kept as it was: saved ground never changes). */
function reliefV1(body: Body, a: number, n: number): number {
  const p = a * n - 0.5;
  const i0 = Math.floor(p);
  const f = p - i0;
  const e0 = body.sectors[((i0 % n) + n) % n]!.elevationM;
  const e1 = body.sectors[(((i0 + 1) % n) + n) % n]!.elevationM;
  const solid = e0 + (e1 - e0) * smoothstep(f);
  // Micro-relief: two octaves, stronger on high ground (ridges) than in lowlands.
  const cells = n * RELIEF_CELLS;
  const height = solid - (hasSea(body) ? body.seaLevelM : 0);
  const amp = height > 2500 ? RUGGED_M : RELIEF_M;
  return solid + amp * noise1(body, a * cells, cells) + amp * 0.45 * noise1(body, a * cells * 3, cells * 3);
}

export function terrainAt(body: Body, bodyAngle: Turns): TerrainPoint {
  const a = wrapTurns(bodyAngle);
  const n = body.sectors.length;
  if (body.surfaceKind !== 'rocky' || n === 0) return { bodyAngle: a, sector: n ? sectorOf(a, n) : 0, solidM: null, liquidTopM: null, depthM: 0, liquid: false };
  const sector = sectorOf(a, n);
  let solid = body.relief === 2 ? landHeight(body, a, sector, a * n - sector, SHORE_M) : reliefV1(body, a, n);
  // Persistent craters (bowl profile).
  for (const c of body.craters) {
    const dKm = Math.abs(turnDiff(a, c.angle)) * 2 * Math.PI * body.radiusKm;
    if (dKm < c.radiusKm) {
      const q = dKm / c.radiusKm;
      solid -= c.depthM * (1 - q * q);
    }
  }
  const sec = body.sectors[sector]!;
  const liquid = sec.elevationM < body.seaLevelM;
  if (hasSea(body)) solid = liquid ? Math.min(solid, body.seaLevelM - SHORE_M) : Math.max(solid, body.seaLevelM + SHORE_M);
  const s = Math.round(solid);
  return { bodyAngle: a, sector, solidM: s, liquidTopM: liquid ? body.seaLevelM : null, depthM: liquid ? body.seaLevelM - s : 0, liquid };
}

/** Terrain at a world-frame angle at time t (rotation and spin direction applied). */
export function terrainAtWorld(body: Body, worldAngle: Turns, t: number): TerrainPoint {
  return terrainAt(body, worldToBodyAngle(body, worldAngle, t));
}

/**
 * F5.1-02: ground slope (rise over run, dimensionless) of the solid ground —
 * the seabed in liquid sectors — around a body angle, over `spanTurns`
 * either side. 0 where there is no solid ground. Placement and the building
 * tilt (terrain normal) use it.
 */
export function terrainSlope(body: Body, bodyAngle: Turns, spanTurns: number): number {
  const a = terrainAt(body, bodyAngle - spanTurns).solidM;
  const b = terrainAt(body, bodyAngle + spanTurns).solidM;
  if (a === null || b === null || spanTurns <= 0) return 0;
  const runM = 2 * spanTurns * 2 * Math.PI * body.radiusKm * 1000;
  return (b - a) / runM;
}

