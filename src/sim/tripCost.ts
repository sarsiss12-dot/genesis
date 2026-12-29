/**
 * ASTEROİT-1.1: what one trip of a craft takes from the stores: the propellant of its tanks and the take-off stage that stays behind,
 * work and all, in the materials the yard really asks for. No price: tonnes and hours, to be set beside what the same work gives at home.
 */
import { spaceStats, withoutBoost } from './spaceDesign';
import { KG_PER_TONNE } from './spaceflight';
import type { Material, MaterialMap, VehicleLook } from './types';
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
  return { propellant: q.burns ?? 'fuel', propT: Math.floor(q.tankKg / KG_PER_TONNE), stage: r.cost, stageWork: r.work, craft: q.cost, craftWork: q.work, startT: Math.round((q.dryKg + q.tankKg) / 100) / 10 };
}
