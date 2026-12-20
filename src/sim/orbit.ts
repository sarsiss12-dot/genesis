/**
 * Analytic circular orbits and body rotation.
 * APPROXIMATION (DEC-0007): no gravity integration, no eccentricity, no n-body effects.
 */
import { cosTurns, sinTurns, wrapTurns } from './dmath';
import type { Body, GameState, Id } from './types';
import { TICK_SECONDS } from './constants';

export interface Vec2 {
  x: number;
  y: number;
}

/** Game time in seconds at the start of tick `tick` plus a fraction of a tick. */
export function timeAt(tick: number, fraction = 0): number {
  return (tick + fraction) * TICK_SECONDS;
}

/**
 * Body rotation in turns at time t (s), in the body's spin direction. This is
 * the single source of rotation: surface<->world coordinates, impacts, units,
 * buildings and day/night all follow it (F2.0-01).
 */
export function rotationAt(body: Body, t: number): number {
  if (body.rotationPeriodS === 0) return wrapTurns(body.rotation0);
  return wrapTurns(body.rotation0 + (body.spin * t) / body.rotationPeriodS);
}

/** Orbital angle (turns) of a body around its parent at time t. */
export function orbitAngleAt(body: Body, t: number): number {
  if (!body.orbit) return 0;
  return wrapTurns(body.orbit.phase0 + t / body.orbit.periodS);
}

/**
 * Positions (km, inertial frame) of every body at time t. Bodies are stored so
 * that a parent always precedes its children (validated by worldgen).
 */
export function bodyPositions(bodies: readonly Body[], t: number): Map<Id, Vec2> {
  const out = new Map<Id, Vec2>();
  for (const b of bodies) {
    if (!b.orbit) {
      out.set(b.id, { x: 0, y: 0 });
      continue;
    }
    const parent = b.orbit.parentId === null ? { x: 0, y: 0 } : out.get(b.orbit.parentId);
    if (!parent) throw new Error(`bodyPositions: parent ${b.orbit.parentId} of ${b.id} not resolved first`);
    const a = orbitAngleAt(b, t);
    out.set(b.id, { x: parent.x + b.orbit.radiusKm * cosTurns(a), y: parent.y + b.orbit.radiusKm * sinTurns(a) });
  }
  return out;
}

export function bodyPosition(state: Pick<GameState, 'bodies'>, id: Id, t: number): Vec2 {
  const p = bodyPositions(state.bodies, t).get(id);
  if (!p) throw new Error(`bodyPosition: unknown body ${id}`);
  return p;
}

export function findBody(state: Pick<GameState, 'bodies'>, id: Id): Body | undefined {
  // Bodies are sorted by id; linear scan is fine for system-sized arrays.
  for (const b of state.bodies) if (b.id === id) return b;
  return undefined;
}
