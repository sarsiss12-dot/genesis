/** Simulation state types. Everything here is plain JSON data. */
import type { RngState } from './rng';

export type Id = number;
/** Angle in turns; 1 turn = 360 degrees. Stored wrapped to [0, 1). */
export type Turns = number;

export const RESOURCES = ['water', 'silicate', 'carbon', 'iron', 'nickel', 'iridium', 'platinum'] as const;
export type Resource = (typeof RESOURCES)[number];
/** Integer tonnes per resource. Missing key = 0. */
export type ResourceMap = Partial<Record<Resource, number>>;
/** Resources considered rare: only obtained when actually present in a source. */
export const RARE_RESOURCES: readonly Resource[] = ['iridium', 'platinum'];

export const BUILDING_TYPES = ['farm', 'housing', 'workshop', 'mine', 'launchpad'] as const;
export type BuildingType = (typeof BUILDING_TYPES)[number];
export type BuildingMap = Partial<Record<BuildingType, number>>;

/** Vertical layers of a body (REQ-P10). */
export const LAYERS = ['underground', 'ocean', 'surface', 'upper', 'atmosphere', 'orbit'] as const;
export type Layer = (typeof LAYERS)[number];

export type BodyKind = 'star' | 'planet' | 'moon' | 'asteroid';

/**
 * Analytic circular orbit (APPROXIMATION, see DEC-0007).
 * parentId null means the system barycentre (origin).
 */
export interface Orbit {
  parentId: Id | null;
  radiusKm: number;
  periodS: number;
  phase0: Turns;
}

export interface Sector {
  index: number;
  /** Integer metres relative to the body's datum; below seaLevelM means ocean. */
  elevationM: number;
  owner: Id | null;
  population: number;
  buildings: BuildingMap;
  /** 0..1000 permille of accumulated damage. */
  damage: number;
  /** Surface-accessible deposits (tonnes). */
  surface: ResourceMap;
  /** Buried deposits (tonnes), only reachable once exposed. */
  underground: ResourceMap;
  undergroundDepthM: number;
  /** Excavated underground slots (F1.0-03 prototype, schema 2). */
  excavatedSlots: number;
  /** Buildings occupying excavated slots (separate from surface buildings). */
  undergroundBuildings: BuildingMap;
}

export interface Crater {
  id: Id;
  meteorId: Id;
  tick: number;
  /** Surface-frame angle of the crater centre. */
  angle: Turns;
  radiusKm: number;
  depthM: number;
}

export type SurfaceKind = 'rocky' | 'gas' | 'stellar';

/**
 * Axial spin direction (F2.0-01). +1: the surface angle grows with time,
 * which is clockwise on screen (screen y points down); -1: counter-clockwise.
 * Independent of orbit direction: all orbits are prograde (+1, DEC-0007).
 */
export type Spin = 1 | -1;

export interface Body {
  id: Id;
  kind: BodyKind;
  name: string;
  surfaceKind: SurfaceKind;
  radiusKm: number;
  orbit: Orbit | null;
  rotationPeriodS: number;
  rotation0: Turns;
  /** Spin direction (schema 3; worlds saved before F2.0 load with +1). */
  spin: Spin;
  atmosphereKm: number;
  /** Meteors with a radius below this (metres) burn up in the atmosphere. */
  airburstRadiusM: number;
  seaLevelM: number;
  sectors: Sector[];
  craters: Crater[];
}

export interface PoliticalState {
  id: Id;
  name: string;
  color: string;
  stock: ResourceMap;
}

export type UnitKind = 'ground' | 'aircraft' | 'satellite';

export interface Unit {
  id: Id;
  owner: Id;
  kind: UnitKind;
  bodyId: Id;
  layer: Layer;
  /** Surface frame for co-rotating layers, inertial frame for orbit. */
  angle: Turns;
  altitudeKm: number;
  /** Turns per tick (game-scale speed). For satellites: unused, see orbitPeriodS. */
  speed: number;
  /** Satellites only: analytic orbital period in seconds. */
  orbitPeriodS: number;
  targetAngle: Turns | null;
  status: 'idle' | 'moving' | 'stalled';
  stallReason: string | null;
}

export type CompositionPpm = Partial<Record<Resource, number>>;

export interface Meteor {
  id: Id;
  spawnTick: number;
  /** Inertial position (km) at the start of the current tick. */
  x: number;
  y: number;
  /** Velocity in km/s; straight-line motion (APPROXIMATION: no gravity). */
  vx: number;
  vy: number;
  massT: number;
  radiusM: number;
  composition: CompositionPpm;
}

/** impact: solid surface; airburst: burned up in atmosphere; absorbed: gas giant; star: vaporised. */
export type ImpactKind = 'impact' | 'airburst' | 'absorbed' | 'star';

/** Ledger record of one meteor's fate. id === meteorId; applied exactly once. */
export interface ImpactRecord {
  id: Id;
  tick: number;
  /** Fraction of the tick at which contact happened, [0, 1]. */
  tickFraction: number;
  kind: ImpactKind;
  bodyId: Id;
  /** Sector index on the body, or -1 for stars. */
  sector: number;
  /** Surface-frame angle (world-frame for stars). */
  angle: Turns;
  massT: number;
  speedKmS: number;
  energyJ: number;
  craterId: Id | null;
  deposited: ResourceMap;
  vaporizedT: number;
  exposed: ResourceMap;
  populationLost: number;
  buildingsLost: BuildingMap;
  affectedSectors: number[];
}

export type PopulationScope = 'state' | 'planet';

export interface WorldConfig {
  seed: string;
  starCount: 1 | 2 | 3;
  planetCount: number;
  maxMoonsPerPlanet: number;
  asteroidCount: number;
  stateCount: number;
  startPopulation: number;
  populationScope: PopulationScope;
  sectorsPerPlanet: number;
  /** Mean random meteors per game day (0 disables the spawner). */
  meteorsPerDay: number;
  /** Adds technology-gated demo assets (aircraft, satellite) for the technical demo. */
  demoAssets: boolean;
}

export interface GameState {
  /** 2 since F1.0 (underground slots); v1 saves are migrated. */
  schema: 3;
  config: WorldConfig;
  tick: number;
  nextId: Id;
  rng: RngState;
  homeBodyId: Id;
  bodies: Body[];
  states: PoliticalState[];
  units: Unit[];
  meteors: Meteor[];
  impacts: ImpactRecord[];
}
