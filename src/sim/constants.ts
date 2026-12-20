import type { BuildingType, ResourceMap } from './types';

/** Prototype constants. Values marked "game-scale" are not physical and await playtests (F10-01). */

/** Game seconds per simulation tick (DEC-0006). */
export const TICK_SECONDS = 60;
/** Ticks per real second at 1x speed (DEC-0006). */
export const BASE_TICKS_PER_SECOND = 10;
/** Allowed speed settings; 0 = paused. */
export const SPEEDS = [0, 1, 2, 5, 10] as const;
export type Speed = (typeof SPEEDS)[number];

export const SECONDS_PER_DAY = 86400;

export const POPULATION_MIN = 3000;
export const POPULATION_MAX = 500000;

/** Crater radius (km) = K * cbrt(energy J). Calibrated: 1e16 J -> ~0.6 km. Game-scale approximation. */
export const CRATER_K = 2.8e-6;
/** Simple-crater depth/diameter ratio ~0.2, so depth = 0.4 * radius. */
export const CRATER_DEPTH_PER_RADIUS = 0.4;
/** Effect (blast) radius as a multiple of crater radius. */
export const EFFECT_RADIUS_FACTOR = 3;
/** Permille of the meteor mass that survives as a local deposit; the rest is vaporised/ejected. */
export const RETAINED_PERMILLE = 300;
/** Damage permille added to a sector by an airburst. */
export const AIRBURST_DAMAGE = 5;

/** Game-scale unit speeds in turns per tick. */
export const GROUND_SPEED = 1 / 2000;
export const AIRCRAFT_SPEED = 1 / 400;

/** Meteors further than this many km from the origin are despawned. */
export const SYSTEM_BOUNDARY_KM = 3.0e9;

/** Game-scale construction costs (tonnes from the state stock). */
export const BUILD_COST: Record<BuildingType, ResourceMap> = {
  farm: { silicate: 50 },
  housing: { silicate: 80 },
  workshop: { iron: 40, silicate: 40 },
  mine: { iron: 60 },
  launchpad: { iron: 300, silicate: 200 },
};
