/**
 * Visual scale (REQ-F07): maps physical quantities to view units. This is a
 * deliberately non-physical, compressed layout so that a whole star system and
 * individual sectors can both be shown. It reads simulation state only.
 */
import { PROFILE_MIN_PX, reliefScale, surfaceFactor } from './relief';
import { orbitAngleAt, relativeOrbitPosition, rotationAt, timeAt, type Vec2 } from '../sim/orbit';
import { localPlace, wellFor } from './spaceView';
import { AU_KM } from '../sim/worldgen';
import type { Body, GameState, Id, Layer, Unit } from '../sim/types';
import { TICK_SECONDS } from '../sim/constants';
import { moves, type SpeciesDesign } from '../sim/species';
import { designOf } from '../sim/speciesRules';

export interface VisualBody {
  id: Id;
  x: number;
  y: number;
  /** Visual radius in view units. */
  r: number;
  /** Body rotation (turns) at render time. */
  rotation: number;
}

export function visualRadius(b: Body): number {
  switch (b.kind) {
    case 'star':
      return 18 + 8 * Math.min(2, b.radiusKm / 696000);
    case 'planet':
      return b.surfaceKind === 'gas' ? 12 + 8 * Math.min(1, b.radiusKm / 70000) : Math.min(14, Math.max(5, 5 + 5 * (b.radiusKm / 6371)));
    case 'moon':
      return 2.5 + 2 * Math.min(1, b.radiusKm / 1800);
    case 'asteroid':
      return 1.6;
  }
}

/** Compressed distance of a barycentric orbit. */
export function systemDistance(radiusKm: number): number {
  return 160 * Math.sqrt(radiusKm / AU_KM);
}

/** Render time in game seconds for tick + interpolation fraction. */
export function renderTime(state: Pick<GameState, 'tick'>, alpha: number): number {
  return (state.tick + alpha) * TICK_SECONDS;
}

export function layoutSystem(state: GameState, t: number): Map<Id, VisualBody> {
  const out = new Map<Id, VisualBody>();
  // Rank moons by orbital radius among siblings for evenly spaced visual orbits.
  const rank = new Map<Id, number>();
  const byParent = new Map<Id, Body[]>();
  for (const b of state.bodies) {
    const pid = b.orbit?.parentId;
    if (pid != null) byParent.set(pid, [...(byParent.get(pid) ?? []), b]);
  }
  for (const list of byParent.values()) [...list].sort((a, c) => a.orbit!.radiusKm - c.orbit!.radiusKm).forEach((b, i) => rank.set(b.id, i));

  for (const b of state.bodies) {
    const parent = b.orbit?.parentId == null ? null : out.get(b.orbit.parentId)!;
    const at = bodyOffset(b, t, parent?.r ?? 0, rank.get(b.id) ?? 0);
    out.set(b.id, { id: b.id, x: (parent?.x ?? 0) + at.x, y: (parent?.y ?? 0) + at.y, r: visualRadius(b), rotation: rotationAt(b, t) });
  }
  return out;
}
/** Where a body is drawn, seen from the one it turns round (view units). */
export function bodyOffset(b: Body, t: number, parentR: number, rank: number): { x: number; y: number } {
  if (!b.orbit) return { x: 0, y: 0 };
  const dist = b.orbit.parentId !== null ? visualOrbitDistance(parentR, rank) : b.kind === 'star' && b.orbit.radiusKm < AU_KM ? 34 : systemDistance(b.orbit.radiusKm);
  if (b.orbit.eccentricity) {
    const local = relativeOrbitPosition(b.orbit, t);
    const scale = dist / b.orbit.radiusKm;
    return { x: local.x * scale, y: local.y * scale };
  }
  const a = orbitAngleAt(b, t) * 2 * Math.PI;
  return { x: dist * Math.cos(a), y: dist * Math.sin(a) };
}

export function visualOrbitDistance(parentR: number, rank: number): number {
  return parentR * 2.6 + 9 * (rank + 1);
}

/** Visual radius (from body centre, view units) of a layer at a given altitude. */
export function layerVisualRadius(body: Body, vis: VisualBody, layer: Layer, altitudeKm: number): number {
  switch (layer) {
    case 'underground':
      return vis.r * 0.9;
    case 'ocean':
    case 'surface':
      return vis.r;
    case 'upper':
      return vis.r * 1.04;
    case 'atmosphere':
      return vis.r * (1.04 + 0.12 * Math.min(1, altitudeKm / Math.max(1, body.atmosphereKm)));
    case 'orbit':
      return vis.r * (1.3 + 0.4 * Math.min(1, altitudeKm / (body.radiusKm * 2)));
  }
}

/** Visual outer radius of the atmosphere band. */
export function atmosphereVisualRadius(body: Body, vis: VisualBody): number {
  return body.atmosphereKm > 0 ? vis.r * 1.16 : vis.r;
}

/**
 * Meteor position in view units: placed relative to the physically nearest
 * body with a compressed distance (visual scale only).
 */
export function meteorView(state: GameState, layout: Map<Id, VisualBody>, pos: Map<Id, { x: number; y: number }>, m: { x: number; y: number }): { x: number; y: number } {
  let best: Body | null = null;
  let bestD = Infinity;
  for (const b of state.bodies) {
    const p = pos.get(b.id)!;
    const d = Math.hypot(m.x - p.x, m.y - p.y) / b.radiusKm;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  if (!best) return { x: 0, y: 0 };
  const p = pos.get(best.id)!;
  const vis = layout.get(best.id)!;
  const dx = m.x - p.x;
  const dy = m.y - p.y;
  const dKm = Math.hypot(dx, dy) || 1;
  const rel = dKm / best.radiusKm;
  const vd = vis.r * (rel <= 1 ? rel : Math.pow(rel, 0.35));
  return { x: vis.x + (dx / dKm) * vd, y: vis.y + (dy / dKm) * vd };
}

/**
 * TERRAIN-1: whether a crew or scout is in the liquid itself, by its species: an aquatic one always, an
 * amphibious one as a swimmer. Land and flying species cross on the surface; ships, submarines and
 * aircraft keep the place of their class.
 */
export function unitSwims(state: GameState, u: Pick<Unit, 'kind' | 'owner'>): boolean {
  return (u.kind === 'ground' || u.kind === 'scout') && speciesSwims(designOf(state, u.owner));
}
const swimMemo = new WeakMap<SpeciesDesign, boolean>();
export function speciesSwims(d: SpeciesDesign): boolean {
  let v = swimMemo.get(d);
  if (v === undefined) swimMemo.set(d, (v = d.habitat === 'aquatic' || moves(d).liquid));
  return v;
}

/** The place of a unit on the screen's world plane: the one anchor of drawing, picking, symbols and bars. */
export function unitAnchor(state: GameState, body: Body, vis: VisualBody, u: Pick<Unit, 'layer' | 'angle' | 'altitudeKm' | 'kind' | 'owner' | 'spaceflight'>, zoom?: number): { x: number; y: number; depthPx: number; floorPx: number } {
  const onProfile = zoom === undefined || vis.r * zoom >= PROFILE_MIN_PX;
  if (onProfile && unitSwims(state, u)) {
    const base = layerVisualRadius(body, vis, 'surface', 0);
    const sc = reliefScale(zoom === undefined ? undefined : vis.r * zoom);
    const floor = base * surfaceFactor(body, u.angle, 'solid', sc);
    const depth = base * surfaceFactor(body, u.angle, 'top', sc) - floor;
    if (depth > 0) {
      // Crews work near the bed, scouts swim in mid-water.
      const up = u.kind === 'ground' ? Math.min(depth * 0.4, 16 / (zoom ?? 1)) : depth * 0.5;
      const a = (u.angle + vis.rotation) * 2 * Math.PI;
      return { x: vis.x + (floor + up) * Math.cos(a), y: vis.y + (floor + up) * Math.sin(a), depthPx: depth * (zoom ?? 1), floorPx: up * (zoom ?? 1) };
    }
  }
  if (u.spaceflight && u.layer === 'orbit') return { ...craftAnchor(state, body, vis, u.spaceflight.position, zoom), depthPx: 0, floorPx: 0 };
  return { ...unitViewPosition(body, vis, u, zoom), depthPx: 0, floorPx: 0 };
}

/** A craft in flight, near its body or far out among the others. */
export function craftAnchor(state: Pick<GameState, 'bodies' | 'tick'>, body: Body, vis: VisualBody, position: Vec2, zoom?: number, t = timeAt(state.tick)): { x: number; y: number } {
  const w = wellFor(state.bodies, body.id);
  const near = (angle: number, km: number) => {
    const p = probeAnchor(body, vis, angle, km, zoom);
    return Math.hypot(p.x - vis.x, p.y - vis.y);
  };
  if (!w) return probeAnchor(body, vis, Math.atan2(position.y, position.x) / (2 * Math.PI), Math.hypot(position.x, position.y) - body.radiusKm, zoom);
  const p = localPlace(w, position, t, near);
  return w.up ? { x: vis.x + p.x, y: vis.y + p.y } : p;
}

/** Shared visual compression for the physical probe marker, pick point and selected orbit. */
export function probeAnchor(body: Body, vis: VisualBody, angle: number, altitudeKm: number, zoom?: number): { x: number; y: number } {
  const bearing = angle * 2 * Math.PI;
  let radius = layerVisualRadius(body, vis, 'orbit', altitudeKm);
  const boundary = Math.max(20, body.atmosphereKm);
  if (altitudeKm < boundary) {
    const surface = zoom === undefined || vis.r * zoom >= PROFILE_MIN_PX
      ? vis.r * surfaceFactor(body, angle - vis.rotation, 'top', reliefScale(zoom === undefined ? undefined : vis.r * zoom))
      : vis.r;
    const orbit = layerVisualRadius(body, vis, 'orbit', boundary);
    radius = surface + (orbit - surface) * (altitudeKm / boundary);
  }
  return { x: vis.x + radius * Math.cos(bearing), y: vis.y + radius * Math.sin(bearing) };
}

/** View position of a unit by its class alone (surface units sit on the rim, others on their ring). */
function unitViewPosition(body: Body, vis: VisualBody, u: Pick<Unit, 'layer' | 'angle' | 'altitudeKm' | 'kind'>, zoom?: number): { x: number; y: number } {
  const worldAngle = (u.layer === 'orbit' ? u.angle : u.angle + vis.rotation) * 2 * Math.PI;
  // F2.1-03: surface units stand on the terrain profile (solid ground or liquid surface) at their angle.
  // F6.0: land and sea vehicles too; a submarine (negative altitude) runs midway between seabed and surface.
  const surface = u.kind === 'ground' || u.kind === 'scout' || ((u.kind === 'vehicle' || u.kind === 'satellite') && u.layer === 'surface');
  if (u.kind === 'vehicle' && u.layer === 'surface' && u.altitudeKm < 0 && (zoom === undefined || vis.r * zoom >= PROFILE_MIN_PX)) {
    const base = layerVisualRadius(body, vis, 'surface', 0);
    const sc = reliefScale(zoom === undefined ? undefined : vis.r * zoom);
    const rr = (base * (surfaceFactor(body, u.angle, 'top', sc) + surfaceFactor(body, u.angle, 'solid', sc))) / 2;
    return { x: vis.x + rr * Math.cos(worldAngle), y: vis.y + rr * Math.sin(worldAngle) };
  }
  const rPx = zoom === undefined ? undefined : vis.r * zoom;
  // Same LOD as the drawn silhouette: plain disk below PROFILE_MIN_PX.
  const onProfile = surface && (rPx === undefined || rPx >= PROFILE_MIN_PX);
  const base = layerVisualRadius(body, vis, u.layer, u.altitudeKm);
  // Surface units stand just above the ground: 4 % of the radius, but at most ~9 px at close zoom.
  const lift = zoom === undefined ? 0.04 * base : Math.min(0.04 * base, 9 / zoom);
  let rr = onProfile ? base * surfaceFactor(body, u.angle, 'top', reliefScale(rPx)) + lift : surface ? base + lift : base;
  // ARAÇ-TASARIM-3: an aircraft climbs from the ground it stands on to its ring in the first two kilometres, and never flies through a peak.
  if (u.kind === 'vehicle' && u.layer === 'atmosphere') {
    const ground = vis.r * (rPx === undefined || rPx >= PROFILE_MIN_PX ? surfaceFactor(body, u.angle, 'top', reliefScale(rPx)) : 1) + lift;
    // High land reaches above that ring: the way up stays clear of the buildings there too.
    const clear = zoom === undefined ? 0.03 * vis.r : Math.min(0.03 * vis.r, 130 / zoom);
    rr = ground + Math.max(clear, base - ground) * Math.min(1, Math.max(0, u.altitudeKm) / 2);
  }
  return { x: vis.x + rr * Math.cos(worldAngle), y: vis.y + rr * Math.sin(worldAngle) };
}
