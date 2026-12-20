/** Unit movement along body circumference, atmosphere rings and orbits (F0-05). */
import { TICK_SECONDS } from './constants';
import { sectorOf, stepToward } from './coords';
import { blockedReason, designOf } from './speciesRules';
import { turnDiff, wrapTurns } from './dmath';
import { findBody } from './orbit';
import type { GameState, Unit } from './types';
import type { TickEvent } from './events';

export function updateUnits(state: GameState, events: TickEvent[]): void {
  for (const u of state.units) {
    if (u.kind === 'satellite') {
      // Inertial orbit; analytic circular period (APPROXIMATION).
      u.angle = wrapTurns(u.angle + TICK_SECONDS / u.orbitPeriodS);
      continue;
    }
    if (u.status !== 'moving' || u.targetAngle === null) continue;
    moveAlongSurface(state, u, events);
  }
}

function moveAlongSurface(state: GameState, u: Unit, events: TickEvent[]): void {
  const body = findBody(state, u.bodyId)!;
  const n = body.sectors.length;
  const next = stepToward(u.angle, u.targetAngle!, u.speed);
  if (u.kind === 'ground') {
    // Check every sector crossed on the way (handles wrap and multi-sector steps).
    const from = sectorOf(u.angle, n);
    const to = sectorOf(next.angle, n);
    const dir = turnDiff(next.angle, u.angle) >= 0 ? 1 : -1;
    for (let i = from; i !== to; ) {
      i = (i + dir + n) % n;
      const sec = body.sectors[i]!;
      const why = blockedReason(designOf(state, u.owner), body, sec);
      if (why) {
        if (u.status !== 'stalled') events.push({ type: 'unitStalled', unitId: u.id, reason: why });
        u.status = 'stalled';
        u.stallReason = why;
        return;
      }
    }
  }
  u.angle = next.angle;
  if (next.arrived) {
    u.status = 'idle';
    u.targetAngle = null;
    events.push({ type: 'unitArrived', unitId: u.id });
  }
}
