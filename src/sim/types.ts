/** Simulation state types. Everything here is plain JSON data. */
import type { RngState } from './rng';
import type { Climate } from './environment';
import type { Biochem, SpeciesDesign } from './species';
import type { EnvId } from './environs';
import type { GeoProfile } from './ores';
import type { CraftData } from './craft';
import type { Spaceflight } from './spaceflight';
import type { Yard } from './yard';
import type { MineRun } from './mineRuns';
import type { Voyage } from './voyages';

export type Id = number;
/** Angle in turns; 1 turn = 360 degrees. Stored wrapped to [0, 1). */
export type Turns = number;

/**
 * Raw resources (deposits, meteor composition). The F0 ids are kept in their
 * order; F4.0-03 appends the main metals (copper, aluminum, titanium) and the
 * rare/strategic group (tungsten, gold, lithium, uranium), which stay locked
 * until technology (F5). ENDÜSTRİ-1 appends five ore families (sim/ores): ids are only ever added at the end.
 */
export const RESOURCES = ['water', 'silicate', 'carbon', 'iron', 'nickel', 'iridium', 'platinum', 'copper', 'aluminum', 'titanium', 'tungsten', 'gold', 'lithium', 'uranium', 'silicon', 'magnesium', 'phosphate', 'boron', 'rareEarth'] as const;
export type Resource = (typeof RESOURCES)[number];
/** Integer tonnes per resource. Missing key = 0. */
export type ResourceMap = Partial<Record<Resource, number>>;
/** Resources considered rare: only obtained when actually present in a source. */
export const RARE_RESOURCES: readonly Resource[] = ['iridium', 'platinum', 'tungsten', 'gold', 'lithium', 'uranium', 'rareEarth'];
/** Refined materials and components (F4.0-04), produced by recipes only. */
export const PRODUCTS = ['steel', 'wire', 'alloy', 'components', 'fuel', 'biomass', 'block', 'highAlloy', 'refractory', 'semiconductor', 'ceramic', 'composite', 'cell', 'nuclearFuel'] as const;
export type Product = (typeof PRODUCTS)[number];
export type Material = Resource | Product;
export const MATERIALS: readonly Material[] = [...RESOURCES, ...PRODUCTS];
/** Integer tonnes per material (colony stocks, costs). Missing key = 0. */
export type MaterialMap = Partial<Record<Material, number>>;

/**
 * 'storage', 'admin' and 'pump' (life-liquid extraction) since F2.1-06;
 * 'refinery' and the grid ('solar', 'geothermal', 'battery', 'pylon') since F4.0.
 */
export const BUILDING_TYPES = ['farm', 'housing', 'workshop', 'mine', 'launchpad', 'storage', 'admin', 'pump', 'refinery', 'solar', 'geothermal', 'battery', 'pylon', 'ranch', 'tank', 'biolab', 'techlab', 'observatory', 'collector', 'reactor'] as const;
export type BuildingType = (typeof BUILDING_TYPES)[number];
export type BuildingMap = Partial<Record<BuildingType, number>>;

/** Vertical layers of a body (REQ-P10). */
export const LAYERS = ['underground', 'ocean', 'surface', 'upper', 'atmosphere', 'orbit'] as const;
export type Layer = (typeof LAYERS)[number];

export type BodyKind = 'star' | 'planet' | 'moon' | 'asteroid';

/**
 * Analytic Kepler orbit (APPROXIMATION, see DEC-0007).
 * parentId null means the system barycentre (origin).
 */
export interface Orbit {
  parentId: Id | null;
  /** Semi-major axis, also the radius of a circular orbit. */
  radiusKm: number;
  periodS: number;
  /** Mean anomaly at t=0, measured from apsis. */
  phase0: Turns;
  /** All three optional elements default to the original prograde circular orbit. */
  eccentricity?: number;
  apsis?: Turns;
  direction?: -1 | 1;
}

/** TERRAIN-1: landform of a sector on a relief-2 body: 0 plain, 1 canyon, 2 hills, 3 mountains (landform.ts). */
export type Landform = 0 | 1 | 2 | 3;

export interface Sector {
  index: number;
  /** Integer metres relative to the body's datum; below seaLevelM means ocean. */
  elevationM: number;
  /** TERRAIN-1: only on bodies with `relief: 2`. */
  form?: Landform;
  owner: Id | null;
  /** K2-2: the tile was claimed by an outpost of its owner (a mark, not a facility). */
  outpost?: true;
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
  /** Native flora cover, permille of the ground (F2.1-05/06; 0 on lifeless worlds). */
  flora: number;
  /** Native fauna, permille (F3.0-04; 0 on lifeless worlds). Hunting and fishing reduce it. */
  fauna: number;
  /** Soil / ground condition, permille (F3.0-04; 1000 = intact). Stripped cover degrades it: desertification. */
  soil: number;
  /**
   * F5.1-02: placed surface buildings (one per counted building except
   * pylons), sorted by slot; absent = none. Mirrors `buildings` (sim/sites).
   */
  sites?: BuildingSite[];
  /** F5.1-02: complex kinds by complex id (members carry the id). */
  complexes?: Record<string, ComplexKind>;
  /**
   * KOMPLEKS-1 (schema 12): complexes on the sector's three macro slots, sorted by slot; absent = none.
   * In species worlds the modules are the building ledger of the surface: `buildings` (all but pylons)
   * is their projection (sim/macro). `sites`/`complexes` above exist only in saves before schema 12.
   */
  macro?: MacroComplex[];
  /** K2-3: chosen target of the underground mines (absent: automatic). */
  deepTarget?: MineTarget;
  /** LOJİSTİK-1: the colony centre of its owner, with the base store; it stays where it was founded. */
  centre?: true;
  /** KOLONİ-1 (DEC-0151): a settlement or outpost that came as a kit and was set up here (sim/camps). */
  camp?: Camp;
  /** BİLİM-1: underground plants of the tile that carry an equipment, by equipment (units). */
  deepFits?: Partial<Record<FitId, number>>;
  /** ENDÜSTRİ-2B: tailings of the tile (absent: none). */
  heap?: Heap;
  /** ENDÜSTRİ-2B: kilograms drawn from the tile's dissolved salts and not yet renewed, by source (sim/environs). */
  drawn?: Partial<Record<EnvId, number>>;
}
/** KOLONİ-1: a set-up kit: which one, how many of it stand side by side, and how they fare. Its figures are those of the part (sim/spaceParts, CampFig). */
export interface Camp {
  part: string;
  n: number;
  /** Electricity stored (Wh), and what share of the life support ran in the last hour (permille). */
  wh: number;
  up: number;
  /** Wear (permille): at 1000 it stands still until parts are there. */
  wear: number;
  /** What its rig works on: chosen by the player (absent: what is needed most), kilograms of the next tonne, switched off. */
  dig?: Resource;
  now?: Resource;
  kg: number;
  off?: true;
  /** Hours the bench has worked on its next batch. */
  bench: number;
  /** Why the rig stands still, and kilograms it raised in the last hour. */
  wait?: string;
  rate?: number;
}
/** ENDÜSTRİ-2B: what lies on a tile's heap (t): all of it, separable components in it, and rock already filled back. */
export interface Heap {
  t: number;
  parts?: Partial<Record<Resource, number>>;
  back?: number;
}

export const COMPLEX_FAMILIES = ['life', 'food', 'energy', 'mine', 'industry', 'science', 'logistics'] as const;
export type ComplexFamily = (typeof COMPLEX_FAMILIES)[number];
/** Module size: standard, or the large variant (a fixed multiple at the same cost per unit). */
export type ModuleTier = 's' | 'l';
/** One inner module of a complex: `units` old building equivalents of one function. */
export interface MacroModule {
  id: Id;
  type: BuildingType;
  tier: ModuleTier;
  /** Working units; below the catalogue size after damage or for a migrated remainder. */
  units: number;
  /** Switched off by the player (keeps its place; no output, staff or power). */
  off?: true;
  /** BİLİM-1: equipment built into the module (sim/fits), sorted; absent: none. */
  fits?: FitId[];
  seed: number;
  art?: SiteArt;
}
/** A complex: 1-3 adjacent macro slots of a sector with 5 module places each. */
/** K2-3: a chosen mining target; `fallback`: work automatically while it is exhausted or full. */
export interface MineTarget {
  res: Resource;
  fallback?: true;
}
export interface MacroComplex {
  id: Id;
  family: ComplexFamily;
  /** Finished footprint; width 0 while the first hull is under construction. */
  slot: number;
  width: number;
  /** Footprint reserved by a running founding or enlargement order [slot, width]. */
  want?: [number, number];
  modules: MacroModule[];
  /** K2-3: chosen target of its mines (absent: automatic). */
  target?: MineTarget;
  /** ENDÜSTRİ-2: chosen source of the collectors of this complex (absent: automatic). */
  collect?: EnvId;
  seed: number;
  art?: SiteArt;
  /** Migrated complex above today's limits: works as before, takes no new module until within them. */
  legacy?: true;
}

export type ComplexKind = 'agri' | 'industry' | 'energy' | 'science' | 'civic';
/** F5.1-02: one placed building: capacity slot of its sector, variant seed, optional complex. */
export interface BuildingSite {
  id: Id;
  type: BuildingType;
  slot: number;
  seed: number;
  complex?: Id;
  /**
   * F6.3-06 (DEC-0053): art profile of the builder at completion (architecture
   * family + base element). Presentation only; kept when the sector changes
   * hands, so a captured building is not visibly rebuilt.
   */
  art?: SiteArt;
}
/** KOMPLEKS-3: built of machines or grown (its own geometry, the same function and numbers). */
export type ArchCraft = 'mechanical' | 'organic';
/** F6.3-06: the builder's architecture family and base element (presentation only). KOMPLEKS-3: + craft and race mark. */
export interface SiteArt {
  style: ArchStyle;
  base: Biochem;
  /** Absent: mechanical. */
  craft?: 'organic';
  /** The builders' race mark (raceMark.ts); absent only on buildings nobody's species is known for. */
  mark?: number;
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
  /** Simple climate (schema 4, F2.0-04); null for stars. Physical, observable data. */
  climate: Climate | null;
  atmosphereKm: number;
  /** Meteors with a radius below this (metres) burn up in the atmosphere. */
  airburstRadiusM: number;
  seaLevelM: number;
  sectors: Sector[];
  craters: Crater[];
  /** TERRAIN-1: relief version. Absent: the profile of worlds made before schema 13 (never changed for them). */
  relief?: 2;
  /** KOMPLEKS-2.1: geology version (3 since ENDÜSTRİ-1). Absent: the ground of worlds made before schema 15. Never changed for an existing world. */
  geology?: 2 | 3;
  /** ENDÜSTRİ-2: the five geological traits (sim/geology `profileOf`), kept so that the surroundings of a tile can be read without the world's seed. Rocky bodies of species worlds. */
  traits?: GeoProfile;
  /** F5.1-04: deposit veins linking adjacent sectors (sim/veins); absent = none. */
  veins?: Vein[];
  /** ASTEROİT-1: a small body outside the belt (sim/smallBodies); absent: a belt asteroid, or no asteroid at all. */
  family?: SmallFamily;
}
export const SMALL_FAMILIES = ['captured', 'near', 'comet'] as const;
export type SmallFamily = (typeof SMALL_FAMILIES)[number];

/** F5.1-04: one vein: a resource in one layer over adjacent sectors sharing their reserve. */
export interface Vein {
  id: Id;
  resource: Resource;
  layer: 'surface' | 'underground';
  /** Member sectors, ascending (a run may cross the 0/360 seam). */
  sectors: number[];
  /** KOMPLEKS-2.1: shape and depth (geology 2 and later). */
  form?: VeinForm;
  /** ENDÜSTRİ-1: what the rock is made of (every vein since schema 17). */
  ore?: OreBody;
  /** Tonnes of the main component mined so far: says which whole tonnes of the others came up with them. */
  dug?: number;
}
/** Composition of an ore body in ppm of its mass: main component, others; the rest (never negative) is gangue. */
export interface OreBody {
  g: number;
  with?: [Resource, number][];
}
export const VEIN_KINDS = ['lens', 'seam', 'dyke', 'branch', 'cluster'] as const;
export type VeinKind = (typeof VEIN_KINDS)[number];
/** Shape of a deposit: how it lies, from which to which depth (m), and one shape number per member sector. */
export interface VeinForm {
  kind: VeinKind;
  d0: number;
  d1: number;
  s: number[];
}

/** K2-1: where and when a resource was first identified by an analysis. */
export interface FoundRecord {
  tick: number;
  bodyId: Id;
  sector: number;
  layer: 'surface' | 'underground';
}

export interface PoliticalState {
  id: Id;
  name: string;
  color: string;
  /**
   * Classic worlds: the state's global stock (F0 rules). Species worlds since
   * F4.0-02: materials live in colony stocks; this only holds a quarantined
   * legacy stock that could not be assigned to a colony (reported, unused).
   */
  stock: MaterialMap;
  /** Index into GameState.species (schema 4). */
  speciesIndex: number;
  /** Population ledger and life economy (F2.1-06, local colonies since F3.0-01); null = off (classic worlds and saves made before F2.1). */
  life: LifeState | null;
  /** Explored sectors per body id (F2.1-06); null = no exploration fog (classic worlds and older saves). */
  known: KnownMap | null;
  /**
   * F4.0-03: sectors whose deposits are analysed (exact amounts, minable).
   * Explored sectors show only a site estimate; null on classic worlds.
   */
  assayed: KnownMap | null;
  /**
   * K2-1: sectors whose UNDERGROUND layer was scanned and analysed. Separate from `assayed`
   * (surface): neither a surface sample nor a technology opens it. Absent = none.
   */
  deep?: KnownMap;
  /**
   * KOMPLEKS-2.1: sectors of `deep` that were scanned with instruments reaching the full depth. Elsewhere veins
   * below the normal reach are only a signal. Like `deep` it records work done: a technology alone adds nothing.
   */
  deepest?: KnownMap;
  /** ASTEROİT-1: tiles of small bodies whose depth was sounded by radar from a low orbit: only whether something lies there. */
  sounded?: KnownMap;
  /**
   * K2-1: discovery registry: the first identification of each resource by this state. `tick` -1:
   * known from the start (or before the registry existed), never announced. Private to the state.
   */
  found?: Partial<Record<Resource, FoundRecord>>;
  /**
   * Science (F5.0-04): point pools, finished technologies, active projects
   * and queue. null = no research system (classic worlds; everything allowed).
   */
  research: ResearchState | null;
  /**
   * F5.0-02: coarsely mapped sectors per body (geography only, from the start
   * map profile); absent = none. Exploration (`known`) is still needed for
   * contents.
   */
  mapped?: KnownMap;
  /** UZAY-ARAÇ-1.1 C: tiles of other bodies that are being looked at from afar: milli observatory-hours each has had (sim/sky). */
  mapping?: Record<string, Record<string, number>>;
  /**
   * F5.0-07: celestial knowledge per body id (absent: classic world or older
   * save, every body known). See sim/sky.ts for the levels.
   */
  sky?: Record<string, SkyEntry>;
  /** ASTEROİT-1: standing orders for mining trips to small bodies (sim/mineRuns); absent: none. Private to the state. */
  runs?: MineRun[];
  /** KOLONİ-1: orders for a whole settlement, outpost or supply trip (sim/voyages). */
  voyages?: Voyage[];
  /** BİLİM-2: what the player wants of the observatories (absent: they search and measure on their own). */
  skyPlan?: SkyPlan;
  /** F6.0: vehicle designs, groups and the production style (absent: none yet; mechanical). */
  vehicles?: VehicleBook;
  /**
   * F5.1-01: last-seen records of other states' units, by unit id (see
   * sim/sight.ts); absent = none. Only updated while the unit is in live sight.
   */
  seen?: Record<string, SeenUnit>;
  /** UZAY-ARAÇ-1.1: buildings of others as they were at the last real look, by body (sim/lastSeen); absent = none. */
  sites?: Record<string, SeenSite[]>;
  /**
   * Who commands the state (F4.0-01, KI-0026): a human client or the AI. The
   * host changes it (setController); a species designed for an AI may be
   * played by a human and vice versa. Independent of the species' origin.
   */
  controller: Controller;
  /** F6.3-01: automatic grid extension for new consumer sites (absent: on; false: off). */
  autoGrid?: boolean;
}

export type Controller = 'human' | 'ai';

/** F5.1-01: where another state's unit was last seen (tick of the sighting). */
/** UZAY-ARAÇ-1.1: a building of another state as made out at a look: a copy, never brought up to date out of sight. */
export interface SeenSite {
  sector: number;
  slot: number;
  width: number;
  family: ComplexFamily;
  owner: Id;
  tick: number;
}
export interface SeenUnit {
  owner: Id;
  kind: UnitKind;
  bodyId: Id;
  angle: Turns;
  tick: number;
}

/** BİLİM-1 (DEC-0117): equipment a technology lets a colony build into its plants. Stable ids; the catalogue is sim/fits. */
export const FIT_IDS = [
  'ecoStation', 'greenhouse', 'bioreactor', 'membrane', 'sorbent', 'incubator',
  'sampleDesk', 'landRig', 'seaRig', 'drill', 'intake', 'furnace', 'lathe', 'separator', 'racks', 'panel', 'highRack', 'microscope',
  'spyglass', 'hydrophone', 'wideCam', 'gauges', 'spectrograph',
  // BİLİM-2: ways of seeing an observatory can be given (sim/sky).
  'telescope', 'infrared', 'radar', 'array',
  // UZAY-ARAÇ-1: launchers that throw a craft (sim/launchers).
  'capsuleRamp', 'massDriver', 'tendonCatapult',
] as const;
export type FitId = (typeof FIT_IDS)[number];

/** The three shared science pools (F5.0-04). Integer points. */
export const SCIENCE_POOLS = ['bio', 'tech', 'space'] as const;
export type SciencePool = (typeof SCIENCE_POOLS)[number];
export type SciencePoints = Record<SciencePool, number>;
export interface ResearchProject {
  tech: string;
  /** Points already invested (reserved) per pool; refunded in full on cancel. */
  paid: SciencePoints;
  paused: boolean;
  /** BİLİM-1: held in front by the player: its team is served before every other one. */
  lock?: true;
  /** BİLİM-1: what it cost when it was begun in an older save (it is finished at that price). */
  cost?: Partial<SciencePoints>;
}
export interface ResearchState {
  /** Unspent points per pool. */
  pool: SciencePoints;
  /** Finished technology ids, sorted. */
  done: string[];
  /** F5.1-05: the subset of done that was granted at the start (species identity, legacy buildings), sorted. */
  granted: string[];
  /** Active projects (at most RESEARCH_PARALLEL), in start order. */
  projects: ResearchProject[];
  /** Waiting technology ids, started in order when a slot frees. */
  queue: string[];
  /** Site anomaly / sample rewards already claimed, as "body:sector" keys, sorted (one-time). */
  claimed: string[];
  /** AI priority profile (also a hint for the player's suggestion). */
  focus: ResearchFocus;
  /** Lifetime points produced per pool (statistics, UI rates). */
  produced: SciencePoints;
  /** BİLİM-1: points spent on finished technologies per pool (with stock and running projects: `produced` + what a save began with). */
  used?: SciencePoints;
  /** BİLİM-1: the tree the player gives precedence to (absent: shared out evenly). */
  prio?: ResearchFocus;
  /** BİLİM-1: what the last hour offered: points all teams can work in, points one team can, projects side by side. */
  cap?: number;
  team?: number;
  slots?: number;
  /** BİLİM-1: what the state's benches hand out to its teams (sim/fits `settleGear`). */
  gear?: ('survey' | 'landSight' | 'seaSight')[];
}
export type ResearchFocus = 'planet' | 'space' | 'life';

/** Labour categories (F3.0-02). Research is a future slot (F5); no science points exist. */
/**
 * F6.1-02: the six job categories (V3 workforce decision): life support (food, life liquid),
 * energy and services, mining, industry, construction and upkeep, science. Every active
 * building opens positions in one of them (BUILDING_JOBS); housing capacity is not jobs.
 */
export const JOBS = ['food', 'service', 'mining', 'industry', 'build', 'science'] as const;
/** F6.1-02: the player's priority level per job category (absent = normal). */
export const JOB_LEVELS = ['high', 'normal', 'low'] as const;
export type JobLevel = (typeof JOB_LEVELS)[number];
export type Job = (typeof JOBS)[number];
export type JobMap = Record<Job, number>;

/** Wild harvest policy of a sector (F3.0-04). Default (absent) = sustainable. */
export const HARVEST_MODES = ['sustainable', 'aggressive', 'protect', 'restore'] as const;
export type HarvestMode = (typeof HARVEST_MODES)[number];

export const LABOR_MODES = ['auto', 'priority', 'manual'] as const;
export type LaborMode = (typeof LABOR_MODES)[number];

export interface LaborPolicy {
  mode: LaborMode;
  /** 'priority' mode: every job once, highest first (critical food/liquid still comes first). */
  priority: Job[];
  /** 'manual' mode: target share of the workforce per job, permille (sum <= 1000; the rest is free). */
  shares: JobMap;
  /** F4.1-02: temporary player priority until a tick (auto and priority modes). */
  boost?: { job: Job; until: number };
  /** F6.1-02: per-category level in the automatic allocation; only high/low are stored. */
  levels?: Partial<Record<Job, 'high' | 'low'>>;
}

/**
 * A colony (F3.0-01): one state's community on one body, with its own local
 * stocks. Stocks never move between bodies by themselves (transport is
 * F4/F7); inside one body logistics is abstracted. Population itself stays
 * in Sector.population (single source of truth).
 */
/** ENDÜSTRİ-2: quality of a processed class: [mass, strength, heat, loss] permille of its base process, the mean of what lies together. */
export type QualityMap = Partial<Record<Product, [number, number, number, number]>>;
/** LOJİSTİK-1: material that lies or travels together; whole tonnes, free of any reservation. */
export interface Lot {
  stock: MaterialMap;
  /** Absent: 1000 each. */
  quality?: QualityMap;
}
/** A store: the yard and depots of one complex (its id), or the ground of a tile (-(sector + 1)): colony centre, underground works, open piles. */
export interface Store extends Lot {
  id: Id;
  sector: number;
  /** Tonnes per class the plants here use up in the coming day (planned every few hours). */
  want?: MaterialMap;
  /** Tonnes per class docks, reactors and laboratories here asked for this hour. */
  call?: MaterialMap;
  /** kg left of a tonne opened at the dock here for a partial top-up, per carrier (always below one tonne). */
  loose?: Partial<Record<string, number>>;
  /** Taken over from an older save above the capacity: kept, nothing is lost, and worked off first. */
  old?: true;
  /** The player keeps these goods here: the automation takes nothing out of it but for paid orders. */
  keep?: true;
}
export const LOSS_KINDS = ['tile', 'vehicle'] as const;
/** Why material left the ledger without being used: the tile was lost, the vehicle that carried it was destroyed. */
export type LossKind = (typeof LOSS_KINDS)[number];
export const LOAD_FOR = ['site', 'plant', 'fuel', 'clear', 'home', 'manual'] as const;
/** What a load is for: a building site or vehicle order, a plant's input, docks and reactors, clearing a full yard, going back, the player's own order. */
export type LoadFor = (typeof LOAD_FOR)[number];
/**
 * LOJİSTİK-1: one load. `ready`: set aside at tile `a`, still there; `way`: on the road, in no store; `gate`: at tile `b`,
 * waiting for room; `back`: delivered, its carriers are on the way home. Material is in a store, in a load or at a site, never in two.
 */
export interface Load extends Lot {
  id: Id;
  step: 'ready' | 'way' | 'gate' | 'back';
  a: number;
  b: number;
  /** Store it came from and goes to, or the work order / vehicle order it is for. */
  from: Id;
  to?: Id;
  order?: Id;
  vo?: Id;
  for: LoadFor;
  prio: 0 | 1 | 2 | 3;
  born: number;
  leave?: number;
  /** Tick it arrives (`way`), or its carriers are free again (`back`). */
  at?: number;
  /** Carrier teams busy with it. */
  teams?: number;
  /** Vehicle that fetches it (`ready`) or has it aboard (`way`): such a load arrives with its vehicle, not at a tick. */
  unit?: Id;
  /** No vehicle is tried for it before this tick (one could not go). */
  hold?: number;
  /** LOJİSTİK-1.1: left for a vehicle that serves this way and is on its road (written anew every hour). */
  ride?: true;
}
/**
 * LOJİSTİK-1: the player's word on transport (absent: all automatic). `semi`: the system still plans and drives, but `by` says who
 * carries and `first` what goes first; `manual`: only what paid orders and docks need goes by itself, the rest is the player's.
 */
export interface HaulPolicy {
  mode: 'semi' | 'manual';
  by?: 'teams' | 'vehicles';
  first?: LoadFor;
}

export interface Colony {
  bodyId: Id;
  /** Food units (1 = one person's daily ration). */
  food: number;
  /** Physical stock (t) of the species' own solvent (life liquid; F4.1-03: counted once, fuel reserves are shares of it). */
  liquid: number;
  /** KOLONİ-1.1: what is there beyond whole tonnes (kg, 1–999; absent: nothing). Settlements in kits live on kilograms. */
  liquidKg?: number;
  /** F6.0: vehicle production and retrofit queue (absent: empty). */
  vehicleOrders?: VehicleOrder[];
  /** UZAY-ARAÇ-1: spacecraft being put together and those that stand ready (sim/yard; absent: none). */
  yard?: Yard;
  /** F6.3-03: scout teams in training (people reserved; cost refunded on cancel). */
  training?: { id: Id; people: number; sector: number; done: number; food: number; liquid: number }[];
  /** Health, permille. */
  health: number;
  /** Welfare / functioning, permille (abstract: not human happiness). */
  welfare: number;
  /** Workers currently assigned per job (sum <= workforce). */
  jobs: JobMap;
  /** KOLONİ-1: what a small settlement has eaten and drunk of its next ration (24,000ths of it). */
  sip?: [number, number];
  /** Growth remainder in thousandths of a person (no systematic rounding loss). */
  carry: number;
  /** Hunger pressure in hours (rises while food is short, falls twice as fast otherwise). */
  hunger: number;
  /** Tick of the last crisis or crisis prevention, -1 = never. */
  crisisTick: number;
  /** Tick of the last ecology warning, -1 = never. */
  warnTick: number;
  labor: LaborPolicy;
  /** Sector index -> harvest mode, only for sectors not on the default (sustainable). */
  harvest: Record<string, HarvestMode>;
  /**
   * LOJİSTİK-1 (DEC-0109): the one ledger of the colony's material: what lies where, sorted by tile and id. Everything is
   * paid from a store and arrives in one (sim/stores); `loads` is what was taken out and has not arrived yet.
   */
  stores: Store[];
  loads?: Load[];
  /** How transport is run (absent: automatic), and the hours in a row the carriers did not keep up (absent: they do). */
  haul?: HaulPolicy;
  strain?: number;
  /** LOJİSTİK-1.1: what left each way lately (`from>to`: hundredths of a tonne in a long and a short memory; sim/freight). */
  freight?: Record<string, [number, number]>;
  /** LOJİSTİK-1.1: raw matter dug, and goods used up (hundredths of a tonne), each trailing what it really is by some twenty days, and the hours counted (sim/freight outlook). */
  dug?: [number, number, number];
  /** The player's leave to order a carrier wherever it pays for itself (absent: it is only proposed). */
  invest?: true;
  /** Documented losses since the colony stands (t), by cause. */
  lost?: Partial<Record<LossKind, MaterialMap>>;
  /** Derived: what lies free in all stores together. Only sim/stores writes it; nothing is paid from it (checked on load). */
  readonly stock: Readonly<MaterialMap>;
  /** F4.0-02/04: minimum/target stock per material for mining and production (absent = default). */
  targets: MaterialMap;
  /** KOMPLEKS-3: size of the default targets (permille, from the population each hour). Absent: 1000. */
  scale?: number;
  /**
   * F6.3-CLOSE-03: minimum reserve per material (t): refining never draws an input below it and
   * mining automation treats a stock under it as a shortage. Absent: the built-in floor only.
   */
  reserves?: MaterialMap;
  /** F6.3-CLOSE-03: tick of the last mine/refinery order placed (AI cooldown). Absent: none yet. */
  industryAt?: number;
  /** K2-2: tick of the last outpost order placed (AI pause between claims). Absent: none yet. */
  claimAt?: number;
  /** F4.0-06: work orders in queue order (the first MAX_ACTIVE unpaused ones progress). */
  orders: WorkOrder[];
  /** F4.0-07: zones of this colony. */
  zones: Zone[];
  /** F4.0-05: stored energy (kWh) per battery sector index. */
  charge: Record<string, number>;
  /** F4.0-04: fractional production batches per facility type, thousandths (no rounding loss). */
  craft: Record<string, number>;
  /** LOJİSTİK-1.1: hours in a row each plant (`type:tile`) had nothing to do (sim/rest). Absent: all at work. */
  rest?: Record<string, number>;
  /** ENDÜSTRİ-2: how a class is made: 'cheap' | 'light' | 'strong', or the id of one process. Absent: automatic. */
  prefer?: Partial<Record<Material, string>>;
  /** ENDÜSTRİ-2.1: who decides how things are made (absent: automatic), and the wish for the whole colony in semi-automatic mode. */
  mode?: 'semi' | 'manual';
  wish?: string;
  /** ENDÜSTRİ-2.1: final orders of the player, and the tonnes per class they ask the stock to reach (sim/finals). Absent: none. */
  finals?: FinalOrder[];
  need?: MaterialMap;
  /** ENDÜSTRİ-2.1: the process that ran last per class with a choice, and since when (steadies the automatic choice). */
  ways?: Partial<Record<Material, [string, number]>>;
  /** ENDÜSTRİ-2: advantage of the material kits supplied today (permille, sim/kits). */
  kits?: Partial<Record<Product, number>>;
  /** F4.0-05: power priority of the industrial consumers (served in this order when short). */
  powerOrder: PowerUse[];
  /** F4.1-04: an energy warning is active (hysteresis state). */
  powerAlert?: boolean;
  /** Tick the last energy warning cleared (quiet period for a returning shortage). */
  powerAlertOff?: number;
  /** F5.0-01: gross production (t extracted / made by recipes) and first-event ticks (-1: not yet). */
  gross?: { mined: number; made: number; firstMined: number; firstMade: number; refined?: number; firstRefined?: number; env?: Partial<Record<EnvId, number>>; rework?: number };
  /** ENDÜSTRİ-2B: way with the tailings (absent: automatic). */
  tailings?: 'keep' | 'fill';
  /** F4.1-03: fuel share (t) reserved from the solvent's physical stock (fuel-capable solvents only). */
  fuelReserve?: number;
}

/** Power-consuming building groups (F4.0-05); basic life buildings use no grid power. */
export const POWER_USES = ['mine', 'refinery', 'workshop', 'launchpad', 'lab'] as const;
export type PowerUse = (typeof POWER_USES)[number];

/** K2-2 'claim': an outpost on a neighbouring free tile; the tile is owned when the work is done. */
/** BİLİM-1 'fit': equipment for a standing module or an underground plant; 'role': a laboratory rebuilt for another science. */
export type OrderKind = 'build' | 'excavate' | 'demolish' | 'hull' | 'claim' | 'fit' | 'role';
/**
 * A work order (F4.0-06). Materials are reserved atomically when the order is
 * accepted (moved from the colony stock into `held`) and consumed as work
 * progresses; cancel returns what is still held. Damage destroys progress
 * (and the materials built into it); redoing it needs new materials.
 */
export interface WorkOrder {
  id: Id;
  kind: OrderKind;
  sector: number;
  layer: 'surface' | 'underground';
  building: BuildingType | null;
  /** Worker-hours needed and done. */
  work: number;
  done: number;
  /** Total materials the finished work embodies, and what is reserved but not yet used. */
  cost: MaterialMap;
  held: MaterialMap;
  paused: boolean;
  /** Zone that created it (automation), or null. */
  zone: Id | null;
  /** F5.0-08: tick the crew reaches the site from the nearest depot (absent: on site). */
  arrive?: number;
  /** F5.1-02: capacity slot chosen for a surface building (absent: nearest free slot on completion). */
  slot?: number;
  /** F5.1-03: depot sector whose crew serves the order; crew size this hour; why it waits for a crew. */
  depot?: number;
  crew?: number;
  wait?: 'cap' | 'depot' | 'hull' | 'mats';
  /** F6.2-02: complex template order group (one id for every member order) and its footprint [first slot, width]. */
  group?: Id;
  foot?: [number, number];
  /** F6.3-01: automatic grid link order queued for this consumer order or complex group id. */
  gridFor?: Id;
  /** F6.3-04: the placed site a demolition removes (whole-complex demolition); absent: the newest of its type. */
  site?: Id;
  /**
   * KOMPLEKS-1: the complex the order belongs to. 'hull' founds or enlarges it, 'build' adds a module
   * (or fills up `module`), 'demolish' takes `module` down, or with no building the whole complex.
   */
  complex?: Id;
  module?: Id;
  units?: number;
  tier?: ModuleTier;
  /** Hull order this one waits for (cleared when the hull stands; cancelled with it). */
  after?: Id;
  /** BİLİM-1: what a 'fit' order installs; `fits`: equipment an order of an older save still brings with its module. */
  fit?: FitId;
  fits?: FitId[];
}

export const ZONE_KINDS = ['housing', 'farm', 'mining', 'industry', 'energy', 'protect', 'mixed'] as const;
export type ZoneKind = (typeof ZONE_KINDS)[number];
export const ZONE_AUTO = ['manual', 'semi', 'full'] as const;
export type ZoneAuto = (typeof ZONE_AUTO)[number];
/** A zone (F4.0-07): a sector range (inclusive, may wrap past 0/360) on one layer. */
export interface Zone {
  id: Id;
  name: string;
  from: number;
  to: number;
  layer: 'surface' | 'underground';
  kind: ZoneKind;
  auto: ZoneAuto;
  /** Material budget (tonnes) automation may commit per day, and what it committed today. */
  budget: number;
  spent: number;
  /** Optional target building counts (template plan). */
  plan: BuildingMap;
}

/** Food crisis policy for heterotroph predators (F3.0-03): prevent (default) or allow. */
export type CrisisPolicy = 'prevent' | 'allow';

/** A state's life economy: one colony per body it lives on (sorted by bodyId). */
export interface LifeState {
  colonies: Colony[];
  crisis: CrisisPolicy;
  /** F4.1-04: saved zone plan templates (reusable on any colony of the state). */
  templates?: ZoneTemplate[];
}

/** F4.1-04 zone plan template: a zone's shape and plan without its place. */
export interface ZoneTemplate {
  id: Id;
  name: string;
  /** Sectors the zone spans (1..n). */
  span: number;
  layer: 'surface' | 'underground';
  kind: ZoneKind;
  auto: ZoneAuto;
  budget: number;
  plan: BuildingMap;
}

/** Body id -> sorted indices of explored sectors. */
export type KnownMap = Record<string, number[]>;
/** F5.0-07: 0 being scanned (still hidden), 1 silhouette, 2 detected, 3 tracked; progress in milli observatory-hours towards the next level. */
export interface SkyEntry {
  level: 0 | 1 | 2 | 3;
  progress: number;
  /** BİLİM-2: tick of the last look at it. */
  seen?: number;
  /** While its orbit is being measured: the first position of the arc; radar has given its distance. */
  since?: number;
  ranged?: true;
  /** Level 3: characterised from afar (its light was taken apart). */
  read?: true;
}
/** BİLİM-2: orders to the observatories: a body to work on first; `false` switches a part of their own round off. */
export interface SkyPlan {
  target?: Id;
  scan?: false;
  track?: false;
}

/**
 * A species in the world (schema 4, F2.0-03). `origin`: designed by the
 * player in the pregame, generated for an AI state, or the neutral default
 * of a classic start / an old save.
 */
export interface SpeciesRecord {
  origin: 'player' | 'ai' | 'default';
  design: SpeciesDesign;
  /** Body the species evolved on. */
  homeBodyId: Id;
  /** F4.0-08: architectural language of its buildings (saved; AI species get a different one deterministically). */
  style: ArchStyle;
}
export const ARCH_STYLES = ['shell', 'lattice', 'strata', 'fiber'] as const;
export type ArchStyle = (typeof ARCH_STYLES)[number];

/** 'scout' (F2.1-06): a habitat-appropriate local exploration unit; moves like a ground unit. */
export type UnitKind = 'ground' | 'aircraft' | 'satellite' | 'scout' | 'vehicle';

// ---------------------------------------------------------------- F6.0 local vehicles (DEC-0042..0045)
/** Production style chosen in the pregame (independent of the species' chemistry). */
export type VehicleStyle = 'mechanical' | 'biological';
export const VEHICLE_STYLES: readonly VehicleStyle[] = ['mechanical', 'biological'];
/** Local classes of F6.0; space craft share the contract later (F7) but are not producible here. */
/** 'space' (UZAY-ARAÇ-1) shares the design book and the catalogue; it is no local vehicle and is in no list of them. */
export type VehicleClass = 'land' | 'sea' | 'sub' | 'air' | 'space';
export const VEHICLE_CLASSES: readonly VehicleClass[] = ['land', 'sea', 'sub', 'air'];
export type VehicleRole = 'scout' | 'transport';
export const VEHICLE_ROLES: readonly VehicleRole[] = ['scout', 'transport'];
/** Common functional slots (weapon slots: F10 contract, not here). */
export const VEHICLE_SLOTS = ['hull', 'drive', 'power', 'tank', 'sensor', 'protect', 'life'] as const;
export type VehicleSlot = (typeof VEHICLE_SLOTS)[number];
export type VehicleParts = Partial<Record<VehicleSlot, string>>;
/** Material class of the carrying parts (absent: the family's own class, steel or grown tissue). ARAÇ-TASARIM-1 (designCore.ts). */
export type VehicleMats = Partial<Record<VehicleSlot, Material>>;
/** Place of a part against its own mount: offsets in permille of the body's length and height, degrees, permille of size. Looks only. */
export interface PartPlace {
  x: number;
  y: number;
  rot: number;
  scale: number;
  mirror?: true;
}
export type VehiclePlaces = Partial<Record<VehicleSlot, PartPlace>>;
/** ARAÇ-TASARIM-2: the drawn shape of a slot's part (1..: designCore.FORMS; absent: its plain one). Looks only. */
export type VehicleForms = Partial<Record<VehicleSlot, number>>;
export type MountSpot = 'top' | 'side' | 'belly' | 'nose' | 'tail';
/** ARAÇ-TASARIM-2: one more body on the vehicle (sim/pieces.ts): x, y, scale in permille of the body, rot in degrees. */
export interface DesignPiece {
  /** Number within the design. */
  n: number;
  /** Catalogue part or ornament. */
  part: string;
  mat?: Material;
  /** The side of the body it is fixed to. */
  on: MountSpot;
  x: number;
  y: number;
  rot: number;
  scale: number;
  mirror?: true;
  /** On the side turned away. */
  far?: true;
  /** Symmetry group: a pair shares it (101..103: the other half is the tank, sensor or shield slot). */
  sym?: number;
}
/** Permille of the base process: mass, strength, heat resistance, loss. */
export type Quality4 = readonly [number, number, number, number];
/**
 * A design revision: id + rev identify it; parts are stable catalogue ids (catalogue version 1). ARAÇ-TASARIM-1: this is the
 * shared VehicleDesign (schema 3 since ARAÇ-TASARIM-2: pieces and forms). Everything else about it (cost, figures, technology) is computed, never stored.
 */
export interface Blueprint {
  id: Id;
  rev: number;
  name: string;
  cls: VehicleClass;
  role: VehicleRole;
  style: VehicleStyle;
  parts: VehicleParts;
  /** Visual seed (fixed per design: the same look after every reload). */
  seed: number;
  catalog: 1;
  /** Version of the design data (designCore.DESIGN_SCHEMA). */
  schema: 3;
  mats?: VehicleMats;
  place?: VehiclePlaces;
  forms?: VehicleForms;
  pieces?: DesignPiece[];
  /** The people it was drawn by: architecture family, base element, craft, race mark (absent: a design from an older save). */
  art?: SiteArt;
  /** The ready template it was taken from (absent: an own design). */
  tpl?: string;
  tick: number;
}
export type VehicleDesign = Blueprint;
export interface VehicleGroup {
  id: Id;
  name: string;
  cls: VehicleClass;
  members: Id[];
}
export interface VehicleBook {
  style: VehicleStyle;
  /** Every revision ever saved (older revisions stay for existing vehicles). */
  blueprints: Blueprint[];
  groups: VehicleGroup[];
  nextId: Id;
}
/** What the renderer needs (copied from the revision at production/retrofit). */
export interface VehicleLook {
  cls: VehicleClass;
  style: VehicleStyle;
  parts: VehicleParts;
  seed: number;
  mats?: VehicleMats;
  place?: VehiclePlaces;
  forms?: VehicleForms;
  pieces?: DesignPiece[];
  art?: SiteArt;
  /** Quality its materials had when they were taken (absent: built before ARAÇ-TASARIM-1, works as it did). Never sent to others. */
  q?: Quality4;
  /** Rules its figures follow (absent: built before ARAÇ-TASARIM-3, works as it did). */
  fig?: 2;
}
export type VehicleTask =
  | { kind: 'idle' }
  | { kind: 'move'; sector: number }
  | { kind: 'patrol'; a: number; b: number; leg: 0 | 1 }
  | { kind: 'explore'; survey: boolean }
  | { kind: 'return' }
  | { kind: 'refuel'; dock: number }
  /** ARAÇ-TASARIM-3: carry what the vehicle `to` runs on from a dock to where it stands. */
  | { kind: 'supply'; to: Id }
  /** LOJİSTİK-1: fetch and deliver the loads that name this vehicle (sim/carriers). */
  | { kind: 'haul' };
export interface VehicleData {
  bp: Id;
  rev: number;
  look: VehicleLook;
  /** Propulsion reserve (kg of fuel/biomass/solvent, or kWh of a battery drive): spent only while moving. */
  fuel: number;
  /** Auxiliary power (kWh): sensors while active; parked = asleep. */
  power: number;
  /** Organic upkeep reserve (hours); mechanical vehicles have none. */
  life: number;
  /** Condition permille (wear by distance; repair at a dock). */
  condition: number;
  task: VehicleTask;
  /** Task to continue after an automatic refuel. */
  resume?: VehicleTask;
  /** Kilometres driven (statistics, wear). */
  km: number;
  /** K2-0: remainders of the distance ledger [metres, fuel milli-share, wear milli-share] (absent: none). */
  rest?: [number, number, number];
  /** Retrofit in progress (docked, cannot move). */
  retrofit?: boolean;
  /** Last warning shown (one event per state change). */
  warn?: string;
  /** F6.3-02 telemetry: sectors mapped and assayed by this vehicle, service trips, stuck hours. */
  log?: { mapped: number; assayed: number; trips: number; stuckH: number; /** Tonnes delivered. */ hauled?: number };
  /** F6.3-02: why the vehicle is parked without a task (zero-km reason), for the player and the AI. */
  why?: string;
  /** F6.3-02: rescue crew from a depot on its way with reserved fuel (arrives at tick `at`). */
  rescue?: { at: number; fuel: number };
  /** ARAÇ-TASARIM-3: load aboard (kg, or kWh of charged cells at a kilogram each); it left the stock and weighs on the way. */
  cargo?: { kind: 'fuel' | 'solvent' | 'battery' | 'biomass'; n: number };
  /** LOJİSTİK-1: tonnes of loads aboard (the loads themselves are the colony's, `Load.unit`). */
  haulT?: number;
  /** The player keeps it: the automation gives it no loads. */
  lock?: true;
  /** A route of the player's: from tile `a` to tile `b`, one class or whatever is over there. */
  run?: { a: number; b: number; m?: Material };
  /** The automation does not try it again before this tick; under way: how long it waits where it stands before it gives up. */
  haulAt?: number;
  /** LOJİSTİK-1.1: stops ahead on a way longer than its tank, with what is set aside there for it (kg or kWh; sim/legs). */
  legs?: [number, number][];
}
/**
 * ENDÜSTRİ-2.1: one end product the player wants: vehicles of a design (`bp`) or of the ready template of a class and
 * role, or tonnes of a processed class. `made`: units paid into production, tonnes made since. Holds no materials itself.
 */
export interface FinalOrder {
  id: Id;
  kind: 'vehicle' | 'stock';
  bp?: Id;
  cls?: VehicleClass;
  role?: VehicleRole;
  /** Ready template of the class and role (absent: the standard one). */
  tpl?: string;
  material?: Material;
  count: number;
  made: number;
  /** 0 low (only from what is not short), 1 normal, 2 high. */
  prio: 0 | 1 | 2;
  tick: number;
}
export interface VehicleOrder {
  id: Id;
  kind: 'build' | 'retrofit';
  bp: Id;
  rev: number;
  /** Facility sector (workshop / growth vat). */
  sector: number;
  work: number;
  done: number;
  /** Materials taken at placement (refunded in proportion on cancel). */
  cost: MaterialMap;
  unitId?: Id;
  wait?: string;
  /** ENDÜSTRİ-2.1: the final order it belongs to, and the tick its materials reach a plant that is not at a depot. */
  final?: Id;
  arrive?: number;
  /** LOJİSTİK-1: what was lost on its way to the plant and has to be set aside once more. */
  lack?: MaterialMap;
  /** Quality of the materials taken at placement (absent: placed before ARAÇ-TASARIM-1). */
  q?: Quality4;
  /** Rules the vehicle was paid by (absent: placed before ARAÇ-TASARIM-3; it is built as it was ordered). */
  fig?: 2;
}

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
  /** UZAY-ARAÇ-1: a craft of the design book: name, revision, look, hold (craft.ts). Absent: the first probe. */
  craft?: CraftData;
  /** Optional physical flight. Existing demo satellites retain their circular rules. */
  spaceflight?: Spaceflight;
  targetAngle: Turns | null;
  status: 'idle' | 'moving' | 'stalled';
  stallReason: string | null;
  /** Automatic "explore the nearest unknown accessible area" order (F2.1-06). */
  explore: boolean;
  /** F6.0: local vehicle state (kind 'vehicle' only). */
  vehicle?: VehicleData;
  /** F4.0-03: tick at which the deposit analysis at the unit's sector completes; -1 = none. */
  surveyEnd: number;
  /** F5.0-06: while exploring, a scout stops to sample and analyse every unanalysed sector it reaches (absent = off). */
  autoSurvey?: boolean;
  /** F6.3-03: people of the colony serving in this scout team (reserved from its workforce; absent: legacy unit). */
  crew?: number;
  /** F6.3-05: tile whose deposit analysis this unit starts on arrival (assigned from the map). */
  surveyAt?: number;
  /** K2-1: the pending or running analysis is the separate underground scan (absent: surface). */
  surveyDeep?: true;
  /** KOMPLEKS-3: last moved toward falling angles, so it looks that way, also while it stands (absent: rising angles). */
  west?: true;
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
export type HomeworldMode = 'fitted' | 'random' | 'challenge';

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
  /**
   * The player's species from the pregame (F2.0). Absent: a classic start
   * (URL/test start, old saves): every state uses the neutral default species
   * on the F1.0 home planet, and no AI species are generated.
   */
  species?: SpeciesDesign;
  /**
   * 'fitted' (default): homeworld generated to suit the species. 'random'
   * (F4.0-01): a random but compatible profile (slot and climate drawn within
   * the species' comfort band, its own solvent in the seas). 'challenge':
   * explicit opt-in, not fitted at all; may be hostile, risks shown.
   */
  homeworld?: HomeworldMode;
  /** F4.0-03: how fast mining depletes reserves (absent = 'finite'). */
  depletion?: Depletion;
  /** F4.0-08: the player's architectural style (absent = derived from the species). */
  architecture?: ArchStyle;
  /**
   * F5.0-02: what the player's map of the homeworld shows at the start
   * (absent = 'region'): the start region only, a partly mapped belt, or the
   * whole coarse surface. A map is geography (relief, land/liquid) only:
   * never deposits, seabed depth, underground, life or other states.
   */
  mapKnowledge?: MapKnowledge;
  /**
   * KOMPLEKS-2.1: extractable reserve of the start body in percent of normal (50-200 in steps of 25; absent = 100).
   * Not a cover of the surface, a production bonus or a depletion speed; other bodies are always natural.
   */
  mineralAbundance?: number;
  /** F6.0: the player's vehicle production style (absent = mechanical, legacy). */
  vehicleStyle?: VehicleStyle;
  /** ASTEROİT-1: small bodies near the planets besides the belt (absent = none, as in every world made before). */
  nearAsteroids?: boolean;
  /** ASTEROİT-1.1: some of them hold one lode far richer than a planet's (absent = none, as in every world made before). */
  richStones?: boolean;
}
export type MapKnowledge = 'region' | 'partial' | 'surface';
export const MAP_KNOWLEDGE: readonly MapKnowledge[] = ['region', 'partial', 'surface'];
/** finite: reserves deplete 1:1; long: 1/4 of what is mined; infinite: never (stated in the pregame). */
export type Depletion = 'finite' | 'long' | 'infinite';

export interface GameState {
  /** 2 since F1.0 (underground slots), 6 since F3.0 (colonies, fauna, soil), 7 since F4.0 (local economy); older saves are migrated. */
  schema: 32;
  config: WorldConfig;
  tick: number;
  /**
   * F4.0-01: the next life/economy hour boundary (a multiple of 60 ticks).
   * The hour is processed once, after `tick` has reached it (elapsed time),
   * never at tick 0.
   */
  lifeNext: number;
  nextId: Id;
  rng: RngState;
  homeBodyId: Id;
  bodies: Body[];
  states: PoliticalState[];
  units: Unit[];
  meteors: Meteor[];
  impacts: ImpactRecord[];
  /** Species present in the world (schema 4). */
  species: SpeciesRecord[];
}
