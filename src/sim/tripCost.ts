/**
 * ASTEROİT-1.1: what one trip of a craft takes from the stores: the propellant of its tanks and the take-off stage that stays behind,
 * work and all, in the materials the yard really asks for. No price: tonnes and hours, to be set beside what the same work gives at home.
 */
import { meanW } from './craft';
import { timeAt } from './orbit';
import { kitOf, spaceStats, withoutBoost } from './spaceDesign';
import { KG_PER_TONNE, SAFE_SHARE } from './spaceflight';
import type { Body, GameState, Material, MaterialMap, VehicleLook } from './types';
import { retrofitCost } from './vehicles';

export interface TripCost {
  propellant: Material;
  /** Tonnes of propellant for full tanks. */
  propT: number;
  /** Material and work (person-hours) of a new take-off stage (empty: nothing is left behind). */
  stage: MaterialMap;
  stageWork: number;
  /** Material and work of the whole craft, paid once. */
  craft: MaterialMap;
  craftWork: number;
  startT: number;
}
export function tripCost(look: Pick<VehicleLook, 'parts' | 'style' | 'mats' | 'pieces'>): TripCost {
  const q = spaceStats(look);
  const left = withoutBoost(look);
  const r = q.boost ? retrofitCost(left, look) : { cost: {}, work: 0 };
  return { propellant: q.burns ?? 'fuel', propT: Math.floor(q.tankKg / KG_PER_TONNE), stage: r.cost, stageWork: r.work, craft: q.cost, craftWork: q.work, startT: Math.round((q.dryKg + q.storesKg + q.tankKg) / 100) / 10 };
}
/** What drives the drill of a craft on the ground of a body: the share of hours the mean light there feeds it (0…1), and the hours a full battery does. */
export function drillPower(state: GameState, body: Body, look: Pick<VehicleLook, 'parts' | 'style' | 'mats' | 'pieces'>): { share: number; hours: number } {
  const kit = kitOf(withoutBoost(look));
  if (!kit.drill) return { share: 0, hours: 0 };
  const share = Math.max(0, Math.min(1, (meanW(kit, state.bodies, body, body.radiusKm, timeAt(state.tick)) - kit.houseW) / kit.drill.useW));
  return { share, hours: Math.floor(((1 - SAFE_SHARE) * kit.capWh) / kit.drill.useW) };
}
