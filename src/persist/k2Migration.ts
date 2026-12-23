/**
 * 13 -> 14 (KOMPLEKS-2). Species worlds only; a classic world just gets the new number.
 * - Tempo: scouts, expeditions and vehicles get the central speed (sim/pace). Places, targets, tasks,
 *   designs, fuel and kilometres stay, so a unit on its way keeps going, only at the new pace.
 */
import { speciesEffects } from '../sim/species';
import { designOf } from '../sim/speciesRules';
import { teamSpeed, vehicleSpeed } from '../sim/pace';
import { vehicleStats } from '../sim/vehicles';
import type { GameState } from '../sim/types';

export function migrateK2(state: GameState): void {
  state.schema = 14;
  for (const u of state.units) {
    const st = state.states.find((s) => s.id === u.owner);
    const body = state.bodies.find((b) => b.id === u.bodyId);
    if (!st?.life || !body) continue;
    if (u.kind === 'scout' || u.kind === 'ground') u.speed = teamSpeed(body, u.kind, speciesEffects(designOf(state, st.id)).mobility);
    else if (u.kind === 'vehicle' && u.vehicle) u.speed = vehicleSpeed(body, u.vehicle.look.cls, vehicleStats(u.vehicle.look.parts).speedKmh);
  }
}
