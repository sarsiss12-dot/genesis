/**
 * Analytic two-body ephemerides and independent body rotation.
 * APPROXIMATION: prescribed Kepler paths around the parent or barycentre, without mutual perturbations.
 */
import { atan2Turns, cosTurns, sinTurns, TAU, wrapTurns } from './dmath';
import type { Body, GameState, Id, Orbit } from './types';
import { TICK_SECONDS } from './constants';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Ephemeris {
  position: Vec2; // km, inertial frame
  velocity: Vec2; // km/s, inertial frame
}

/** World generation keeps its circular orbits until eccentric climate and starting habitats are validated. */
export const MAX_BODY_ECCENTRICITY = 0.8;

/** Game time in seconds at the start of tick `tick` plus a fraction of a tick. */
export function timeAt(tick: number, fraction = 0): number {
  return (tick + fraction) * TICK_SECONDS;
}

/** Body rotation (turns), independent of the direction of orbital motion. */
export function rotationAt(body: Body, t: number): number {
  if (body.rotationPeriodS === 0) return wrapTurns(body.rotation0);
  return wrapTurns(body.rotation0 + (body.spin * t) / body.rotationPeriodS);
}

export function orbitalApsides(orbit: Orbit): { periapsisKm: number; apoapsisKm: number } {
  const e = orbit.eccentricity ?? 0;
  return { periapsisKm: orbit.radiusKm * (1 - e), apoapsisKm: orbit.radiusKm * (1 + e) };
}

function anomalyAt(orbit: Orbit, t: number): number {
  return wrapTurns(orbit.phase0 + ((orbit.direction ?? 1) * t) / orbit.periodS);
}

/** E - e sin(E) = M in turns. Newton converges quickly inside the monotonic bracket. */
export function eccentricAnomaly(mean: number, e: number): number {
  let lo = 0;
  let hi = 1;
  let estimate = mean;
  for (let i = 0; i < 52; i++) {
    const error = estimate - (e * sinTurns(estimate)) / TAU - mean;
    if (Math.abs(error) <= 2e-16) break;
    if (error > 0) hi = estimate;
    else lo = estimate;
    const next = estimate - error / (1 - e * cosTurns(estimate));
    estimate = next > lo && next < hi ? next : (lo + hi) / 2;
  }
  return estimate;
}

function rotated(x: number, y: number, direction: number): Vec2 {
  if (direction === 0) return { x, y };
  const c = cosTurns(direction);
  const s = sinTurns(direction);
  return { x: x * c - y * s, y: x * s + y * c };
}

export function relativeOrbitPosition(orbit: Orbit, t: number): Vec2 {
  const e = orbit.eccentricity ?? 0;
  const a = orbit.radiusKm;
  const mean = anomalyAt(orbit, t);
  const apsis = orbit.apsis ?? 0;
  if (e === 0) {
    const angle = apsis === 0 ? mean : wrapTurns(mean + apsis);
    return { x: a * cosTurns(angle), y: a * sinTurns(angle) };
  }
  const anomaly = eccentricAnomaly(mean, e);
  return rotated(a * (cosTurns(anomaly) - e), a * Math.sqrt(1 - e * e) * sinTurns(anomaly), apsis);
}

export function relativeOrbitVelocity(orbit: Orbit, t: number): Vec2 {
  const e = orbit.eccentricity ?? 0;
  const mean = anomalyAt(orbit, t);
  const anomaly = e === 0 ? mean : eccentricAnomaly(mean, e);
  const c = cosTurns(anomaly);
  const speed = (((orbit.direction ?? 1) * TAU) / orbit.periodS) * (orbit.radiusKm / (1 - e * c));
  return rotated(-speed * sinTurns(anomaly), speed * Math.sqrt(1 - e * e) * c, orbit.apsis ?? 0);
}

/** True orbital angle around the parent, in turns. */
export function orbitAngleAt(body: Body, t: number): number {
  const orbit = body.orbit;
  if (!orbit) return 0;
  if (!orbit.eccentricity) {
    const mean = anomalyAt(orbit, t);
    return orbit.apsis ? wrapTurns(mean + orbit.apsis) : mean;
  }
  const p = relativeOrbitPosition(orbit, t);
  return atan2Turns(p.y, p.x);
}

function accumulate(bodies: readonly Body[], read: (orbit: Orbit) => Vec2): Map<Id, Vec2> {
  const out = new Map<Id, Vec2>();
  for (const b of bodies) {
    const orbit = b.orbit;
    if (!orbit) {
      out.set(b.id, { x: 0, y: 0 });
      continue;
    }
    const local = read(orbit);
    const parent = orbit.parentId === null ? undefined : out.get(orbit.parentId);
    if (!parent && orbit.parentId !== null) throw new Error(`ephemeris: parent ${orbit.parentId} of ${b.id} not resolved first`);
    out.set(b.id, { x: (parent?.x ?? 0) + local.x, y: (parent?.y ?? 0) + local.y });
  }
  return out;
}

/** Positions only for callers that do not need velocities, including the render loop. */
export function bodyPositions(bodies: readonly Body[], t: number): Map<Id, Vec2> {
  return accumulate(bodies, (orbit) => relativeOrbitPosition(orbit, t));
}

/** Position and velocity at the same instant, with parent motion included in both. */
export function bodyEphemerides(bodies: readonly Body[], t: number): Map<Id, Ephemeris> {
  const positions = bodyPositions(bodies, t);
  const velocities = accumulate(bodies, (orbit) => relativeOrbitVelocity(orbit, t));
  return new Map([...positions].map(([id, position]) => [id, { position, velocity: velocities.get(id)! }]));
}

export function bodyPosition(state: Pick<GameState, 'bodies'>, id: Id, t: number): Vec2 {
  const p = bodyPositions(state.bodies, t).get(id);
  if (!p) throw new Error(`bodyPosition: unknown body ${id}`);
  return p;
}

export function findBody(state: Pick<GameState, 'bodies'>, id: Id): Body | undefined {
  for (const b of state.bodies) if (b.id === id) return b;
  return undefined;
}
