/**
 * 13 -> 14 (KOMPLEKS-2). Species worlds only; a classic world just gets the new number.
 * - Tempo: scouts, expeditions and vehicles get the central speed (sim/pace). Places, targets, tasks,
 *   designs, fuel and kilometres stay, so a unit on its way keeps going, only at the new pace.
 * - Layered knowledge: what the state could already see underground stays known (own, analysed sectors
 *   when it has the deep survey; own sectors with a working underground mine). Nothing new is shown.
 * - Discovery registry: resources of all analysed sectors and of the stock count as known, so an old
 *   save is not greeted with a row of "new element" notices.
 */
import { assayDeep, isAssayed, noteFound, startFound } from '../sim/economy';
import { hasTech } from '../sim/researchState';
import { speciesEffects } from '../sim/species';
import { designOf } from '../sim/speciesRules';
import { teamSpeed, vehicleSpeed } from '../sim/pace';
import { vehicleStats } from '../sim/vehicles';
import type { GameState } from '../sim/types';

export function migrateK2(state: GameState): void {
  state.schema = 14 as never;
  for (const st of state.states) {
    if (!st.assayed) continue;
    for (const body of state.bodies) {
      const mine: number[] = [];
      for (const sec of body.sectors) {
        if (!isAssayed(st, body.id, sec.index)) continue;
        if (sec.owner === st.id) mine.push(sec.index);
        if (sec.owner === st.id && (hasTech(st, 'B_DEEP_SURVEY') || (sec.undergroundBuildings.mine ?? 0) > 0)) {
          assayDeep(st, body.id, sec.index);
          noteFound(st, body, sec.index, 'underground', -1);
        }
        noteFound(st, body, sec.index, 'surface', -1);
      }
      const col = st.life?.colonies.find((c) => c.bodyId === body.id);
      if (col) startFound(st, body, mine, col.stock);
    }
  }
  for (const u of state.units) {
    const st = state.states.find((s) => s.id === u.owner);
    const body = state.bodies.find((b) => b.id === u.bodyId);
    if (!st?.life || !body) continue;
    if (u.kind === 'scout' || u.kind === 'ground') u.speed = teamSpeed(body, u.kind, speciesEffects(designOf(state, st.id)).mobility);
    else if (u.kind === 'vehicle' && u.vehicle) u.speed = vehicleSpeed(body, u.vehicle.look.cls, vehicleStats(u.vehicle.look.parts).speedKmh);
  }
}
