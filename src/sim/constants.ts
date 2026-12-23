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
/** Crater depth (km) = min(0.4 r, 0.5 + 0.05 r): simple-crater ratio, capped for complex craters. Approximation. */
export function craterDepthKm(radiusKm: number): number {
  return Math.min(0.4 * radiusKm, 0.5 + 0.05 * radiusKm);
}
/** Effect (blast) radius as a multiple of crater radius. */
export const EFFECT_RADIUS_FACTOR = 3;
/** Permille of the meteor mass that survives as a local deposit; the rest is vaporised/ejected. */
export const RETAINED_PERMILLE = 300;
/** Airbursts only happen below this energy (J), ~10 Mt TNT, Tunguska-class. Above it the body reaches the ground. */
export const AIRBURST_MAX_ENERGY_J = 4e16;
/** Damage permille added to a sector by an airburst. */
export const AIRBURST_DAMAGE = 5;

/** Game-scale unit speeds in turns per tick. */
export const GROUND_SPEED = 1 / 2000;
export const AIRCRAFT_SPEED = 1 / 400;

/** Meteors that have not hit anything after this many ticks (2 game days) are despawned. Prototype simplification: missed meteors are not tracked on heliocentric orbits. */
export const METEOR_MAX_AGE_TICKS = 2880;
/** Meteors further than this many km from the origin are despawned. */
export const SYSTEM_BOUNDARY_KM = 3.0e9;

/** Game-scale construction costs (tonnes from the state stock). */
/**
 * Underground slot prototype (F1.0-03). Game-scale values, pending balance.
 * A slot is a stabilised cavity of SLOT_DEPTH_M of overburden; slots are dug
 * top-down and only through the overburden above the sector's buried deposit
 * layer (mining that layer is F3). Digging needs supports and tools.
 */
export const EXCAVATE_COST: ResourceMap = { iron: 30, silicate: 60 };
export const SLOT_DEPTH_M = 250;
export const MAX_UNDERGROUND_SLOTS = 4;
/** Sectors damaged above this (permille) are unstable and cannot be dug. */
export const EXCAVATE_MAX_DAMAGE = 500;
/** Building types that can occupy an underground slot (no farms/launch pads below ground). */
export const UNDERGROUND_BUILDINGS: readonly BuildingType[] = ['housing', 'workshop', 'mine', 'refinery', 'geothermal', 'battery', 'storage', 'tank'];

/** Slots that a sector's terrain allows (overburden above the buried layer). */
export function maxUndergroundSlots(undergroundDepthM: number): number {
  return Math.max(0, Math.min(MAX_UNDERGROUND_SLOTS, Math.floor(undergroundDepthM / SLOT_DEPTH_M)));
}

export const BUILD_COST: Record<BuildingType, ResourceMap> = {
  farm: { silicate: 50 },
  housing: { silicate: 80 },
  workshop: { iron: 40, silicate: 40 },
  mine: { iron: 60 },
  launchpad: { iron: 300, silicate: 200 },
  storage: { silicate: 60 },
  admin: { silicate: 100, iron: 20 },
  pump: { iron: 30, silicate: 30 },
  // F4.0 buildings exist only in species worlds (classic build rejects them); listed for completeness.
  refinery: { iron: 40, silicate: 60 },
  solar: { iron: 20, silicate: 40 },
  geothermal: { iron: 40, silicate: 40 },
  battery: { iron: 30, silicate: 10 },
  pylon: { iron: 10 },
  ranch: { iron: 10, silicate: 60 },
  tank: { iron: 30, silicate: 20 },
  biolab: { iron: 20, silicate: 60 },
  techlab: { iron: 30, silicate: 50 },
  observatory: { iron: 30, silicate: 60 },
  collector: { iron: 20, silicate: 40 },
  reactor: { iron: 200, silicate: 200 },
};
/** Building types of the classic (F0..F3) compatibility mode. */
export const CLASSIC_BUILDINGS: readonly BuildingType[] = ['farm', 'housing', 'workshop', 'mine', 'launchpad', 'storage', 'admin', 'pump'];

/** Meteor composition presets in ppm (game-scale; rare-metal enrichment exaggerated, see MASTER_DESIGN 6). */
export const METEOR_TYPES = {
  stony: { silicate: 880000, iron: 70000, nickel: 10000, carbon: 40000 },
  carbonaceous: { silicate: 600000, carbon: 200000, water: 180000, iron: 20000 },
  iron: { iron: 900000, nickel: 95000, iridium: 3000, platinum: 2000 },
} as const satisfies Record<string, ResourceMap>;
export type MeteorType = keyof typeof METEOR_TYPES;
