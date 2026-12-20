/**
 * 2D orbital/sector coordinate model (F0-05).
 *
 * - Angles are turns in [0, 1).
 * - Co-rotating layers (underground, ocean, surface, upper, atmosphere) store
 *   surface-frame angles; world angle = surface angle + body rotation.
 *   APPROXIMATION: the atmosphere rotates rigidly with the body.
 * - The orbit layer is inertial: angles are world-frame.
 */
import { turnDiff, wrapTurns, cosTurns, sinTurns } from './dmath';
import { rotationAt } from './orbit';
import type { Vec2 } from './orbit';
import type { Body, Layer, Sector, Turns } from './types';

export type Frame = 'corotating' | 'inertial';

export const LAYER_FRAME: Record<Layer, Frame> = {
  underground: 'corotating',
  ocean: 'corotating',
  surface: 'corotating',
  upper: 'corotating',
  atmosphere: 'corotating',
  orbit: 'inertial',
};

/** Height above the surface of the artificial upper layer (game-scale). */
export const UPPER_LAYER_KM = 2;

export function sectorOf(angle: Turns, sectorCount: number): number {
  const i = Math.floor(wrapTurns(angle) * sectorCount);
  return i >= sectorCount ? sectorCount - 1 : i;
}

export function sectorCenter(index: number, sectorCount: number): Turns {
  return (index + 0.5) / sectorCount;
}

export function surfaceToWorld(body: Body, surfaceAngle: Turns, t: number): Turns {
  return wrapTurns(surfaceAngle + rotationAt(body, t));
}

export function worldToSurface(body: Body, worldAngle: Turns, t: number): Turns {
  return wrapTurns(worldAngle - rotationAt(body, t));
}

/** World-frame angle of something on `layer` at stored angle `angle`. */
export function layerWorldAngle(body: Body, layer: Layer, angle: Turns, t: number): Turns {
  return LAYER_FRAME[layer] === 'inertial' ? wrapTurns(angle) : surfaceToWorld(body, angle, t);
}

export function isOcean(body: Body, sector: Sector): boolean {
  return sector.elevationM < body.seaLevelM;
}

/** Valid altitude range (km) for a layer of a body. */
export function altitudeRange(body: Body, layer: Layer): [number, number] {
  switch (layer) {
    case 'underground':
      return [-body.radiusKm * 0.5, 0];
    case 'ocean':
    case 'surface':
      return [0, 0];
    case 'upper':
      return [UPPER_LAYER_KM, UPPER_LAYER_KM];
    case 'atmosphere':
      return body.atmosphereKm > 0 ? [UPPER_LAYER_KM, body.atmosphereKm] : [1, 0];
    case 'orbit':
      return [Math.max(body.atmosphereKm, UPPER_LAYER_KM) + 1, body.radiusKm * 60];
  }
}

export function isValidAltitude(body: Body, layer: Layer, altitudeKm: number): boolean {
  const [lo, hi] = altitudeRange(body, layer);
  return altitudeKm >= lo && altitudeKm <= hi;
}

/** Physical radius (km) from the body's centre of a point at `altitudeKm`. */
export function layerRadiusKm(body: Body, altitudeKm: number): number {
  return body.radiusKm + altitudeKm;
}

/** Inertial position of a point given its world angle and radius around a body centre. */
export function polarToWorld(center: Vec2, worldAngle: Turns, radiusKm: number): Vec2 {
  return { x: center.x + radiusKm * cosTurns(worldAngle), y: center.y + radiusKm * sinTurns(worldAngle) };
}

/** Signed step from `from` toward `to` of at most `maxStep` turns along the shorter arc. */
export function stepToward(from: Turns, to: Turns, maxStep: number): { angle: Turns; arrived: boolean } {
  const d = turnDiff(to, from);
  if (Math.abs(d) <= maxStep) return { angle: wrapTurns(to), arrived: true };
  return { angle: wrapTurns(from + (d > 0 ? maxStep : -maxStep)), arrived: false };
}
