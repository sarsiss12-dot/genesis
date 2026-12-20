/** Meteor motion. Collision handling is added in F0-07. */
import { SECONDS_PER_DAY, SYSTEM_BOUNDARY_KM, TICK_SECONDS } from './constants';
import type { TickEvent } from './events';
import type { GameState } from './types';

export function spawnRandomMeteors(state: GameState, _events: TickEvent[]): void {
  if (state.config.meteorsPerDay <= 0) return;
  // Implemented in F0-07.
  void SECONDS_PER_DAY;
}

export function processMeteors(state: GameState, events: TickEvent[]): void {
  const keep = [];
  for (const m of state.meteors) {
    m.x += m.vx * TICK_SECONDS;
    m.y += m.vy * TICK_SECONDS;
    if (Math.abs(m.x) > SYSTEM_BOUNDARY_KM || Math.abs(m.y) > SYSTEM_BOUNDARY_KM) {
      events.push({ type: 'meteorDespawned', meteorId: m.id });
      continue;
    }
    keep.push(m);
  }
  state.meteors = keep;
}
