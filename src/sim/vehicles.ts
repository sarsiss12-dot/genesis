/**
 * F6.0 local vehicles (DEC-0042..0045): a stable part catalogue, blueprint
 * revisions, physical production (workshop assembly or biolab growth), local
 * navigation by class (land / sea surface / submarine / atmospheric aircraft),
 * fuel spent only while moving, separate auxiliary power and organic upkeep,
 * automatic refuel at the nearest reachable compatible dock, groups.
 *
 * Units: fuel in kg (battery drive: kWh), stocks in tonnes; a tank refills in
 * whole tonnes only (no mass is created or lost). Catalogue speeds become map
 * motion only in sim/pace.ts (class tempo, body size; DEC-0062).
 * Space craft share the contract (F7) but no space class is producible here.
 */
import { flightOf, BURN_SCALE, CLEAR_KM, type AirDrive, type Craft, type Flight } from './flight';
import { envOf, REFERENCE, type Env } from './physics';
import { autoPlace, billIn, blend, DESIGN_SCHEMA, extrasShape, FORMS, formsFor, matOf, MATS, MAT_SLOTS, NOMINAL, ownForms, qualityMix } from './designCore';
import { fitShape, ORNAMENT, pieceKey, standTroubles, type Trouble } from './pieces';
import { processLock, waysOf } from './processes';
import { siteArt } from './sites';
import { SPACE_PARTS, type SpaceFig } from './spaceParts';
import { spaceFlaws } from './spaceDesign';
import { hash32 } from './biosphere';
import { footGround } from './macro';
import { isOcean, sectorCenter, sectorOf } from './coords';
import { turnDiff, wrapTurns } from './dmath';
import { backTo, SITE_PRIO, buildPreview, crewPass, depotOptions, depotSectors, gridAccess, surveyDone, SERVE_REACH, powerAt, surveyTicks, unitSurveyTicks, vlog, MATERIAL_LABEL, type GridComponent, type GridResult } from './economy';
import { isKnown, reservedSectors, revealAround, samplesSilent, sampleWorth } from './explore';
import { colonyFlows, colonyOf, homeColony, type ColonyFlows } from './life';
import { findBody } from './orbit';
import { aboard, haulRun, nextRun, putDown, stranded, unhand } from './carriers';
import { release, setAside } from './haul';
import { heldAt, legsOf, legsText } from './legs';
import { addTo, askAt, book, lies, onHand, pairs, put, storesAt, tileStore, useAt } from './stores';
import { effectiveSpeed, vehicleSpeed } from './pace';
import { canCrossBuild, hasTech, TECH } from './research';
import { moves } from './species';
import { designOf } from './speciesRules';
import { FLUID_SPEC, type Fluid } from './fluids';
import type { TickEvent } from './events';
import {
  VEHICLE_SLOTS,
  type Blueprint,
  type Body,
  type Colony,
  type DesignPiece,
  type GameState,
  type Id,
  type Material,
  type MaterialMap,
  type PoliticalState,
  type Store,
  type Unit,
  type VehicleBook,
  type VehicleOrder,
  type VehicleClass,
  type VehicleForms,
  type Quality4,
  type SiteArt,
  type VehicleLook,
  type VehicleMats,
  type VehicleParts,
  type VehiclePlaces,
  type VehicleRole,
  type VehicleSlot,
  type VehicleStyle,
  type VehicleData,
  type VehicleTask,
} from './types';

// ---------------------------------------------------------------- catalogue (version 1, stable ids)

export type Carrier = 'fuel' | 'solvent' | 'battery' | 'biomass';
export interface PartDef {
  id: string;
  version: 1;
  slot: VehicleSlot;
  style: VehicleStyle;
  classes: readonly VehicleClass[];
  name: string;
  massT: number;
  cost: MaterialMap;
  /** Worker-hours of assembly / growth. */
  work: number;
  /** Drive: top speed (km/h, game scale). */
  speedKmh?: number;
  /** Power: what the drive burns, and how much per 100 km (kg, or kWh for a battery). */
  carrier?: Carrier;
  burn100?: number;
  /** Tank: propulsion reserve added (kg / kWh); cargo (t). */
  cap?: number;
  cargoT?: number;
  /** Sensor: extra sight sectors; sampler (deposit analysis); sonar (liquid only). */
  sight?: number;
  sampler?: boolean;
  /** Protection: pressure (submarine) or thermal (hot/cold worlds). */
  protect?: 'pressure' | 'thermal';
  /** Organic upkeep reserve (hours). */
  life?: number;
  /** ARAÇ-TASARIM-3: hull: full weight (t) its drive figures are rated for; power: full weight (t) it still moves at full speed. */
  rated?: number;
  /** Viewing sensors: how much they see (tenths of a sector of further coverage). */
  view?: number;
  /** ARAÇ-TASARIM-3: shaft power (kW, aircraft), how an air drive flies, and wing area (m²) of a further wing. */
  kw?: number;
  air?: AirDrive;
  wing?: number;
  /** Never in a slot, only as a further piece. */
  extra?: true;
  /** Research gate (besides the base vehicle technology). */
  tech?: string;
  /** UZAY-ARAÇ-1: figures of a spacecraft module (spaceParts.ts); read by spaceDesign.ts. */
  sp?: SpaceFig;
  /** Visual variants of the part (seeded, controlled). */
  variants: number;
}
const P = (id: string, slot: VehicleSlot, style: VehicleStyle, classes: readonly VehicleClass[], name: string, massT: number, cost: MaterialMap, work: number, extra: Partial<PartDef> = {}): PartDef => ({ id, version: 1, slot, style, classes, name, massT, cost, work, variants: 3, ...extra });
const ALL: readonly VehicleClass[] = ['land', 'sea', 'sub', 'air'];
const WET: readonly VehicleClass[] = ['sea', 'sub'];
export const PARTS: readonly PartDef[] = [
  // Mechanical: assembled in a workshop from metal and components.
  P('m_frame', 'hull', 'mechanical', ['land', 'sea'], 'Hafif şasi', 4, { steel: 8, components: 2 }, 300, { rated: 10 }),
  P('m_sealed', 'hull', 'mechanical', WET, 'Kapalı gövde', 7, { steel: 14, components: 3 }, 420, { rated: 16 }),
  P('m_airframe', 'hull', 'mechanical', ['air'], 'Uçak gövdesi', 2, { steel: 4, components: 4, wire: 2 }, 380, { tech: 'C_FLIGHT', rated: 8 }),
  P('m_light', 'hull', 'mechanical', ['land', 'sea'], 'Kompozit gövde', 3, { composite: 6, components: 2 }, 280, { tech: 'B_MATERIALS', rated: 9 }),
  P('m_wheels', 'drive', 'mechanical', ['land'], 'Tekerlek', 1, { steel: 4, components: 1 }, 120, { speedKmh: 60 }),
  P('m_tracks', 'drive', 'mechanical', ['land'], 'Palet', 2, { steel: 7, components: 1 }, 160, { speedKmh: 40 }),
  P('m_screw', 'drive', 'mechanical', WET, 'Pervane (su)', 1, { steel: 4, components: 1 }, 120, { speedKmh: 35 }),
  P('m_prop', 'drive', 'mechanical', ['air'], 'Pervane (hava)', 1, { components: 3, wire: 2 }, 160, { speedKmh: 220, tech: 'C_FLIGHT', air: { kind: 'wing', area: 80, ms: 61, eta: 0.8, cd0: 0.035, k: 0.05 } }),
  P('m_wide', 'drive', 'mechanical', ['air'], 'Geniş kanat ve pervane', 2, { steel: 2, components: 4, wire: 2 }, 200, { speedKmh: 187, tech: 'C_FLIGHT', air: { kind: 'wing', area: 150, ms: 52, eta: 0.8, cd0: 0.035, k: 0.045 } }),
  P('m_rotor', 'drive', 'mechanical', ['air'], 'Rotor', 2, { steel: 3, components: 5, wire: 3 }, 240, { speedKmh: 160, tech: 'C_FLIGHT', air: { kind: 'hover', area: 1200, ms: 45, eta: 0.75, cd0: 0, k: 0 } }),
  P('m_jet', 'drive', 'mechanical', ['air'], 'Jet ve ok kanat', 2, { highAlloy: 2, components: 5, wire: 2 }, 280, { speedKmh: 390, tech: 'B_PROPELLANT', air: { kind: 'wing', area: 45, ms: 110, eta: 0.36, cd0: 0.03, k: 0.05, kw: 1500 } }),
  P('m_wing', 'drive', 'mechanical', ['air'], 'Ek kanat', 1, { steel: 2, components: 1 }, 100, { tech: 'C_FLIGHT', extra: true, wing: 25 }),
  P('m_cells', 'power', 'mechanical', ALL, 'Batarya tahriki', 2, { wire: 4, components: 2 }, 140, { carrier: 'battery', burn100: 30, rated: 13, kw: 900 }),
  P('m_cells_d', 'power', 'mechanical', ALL, 'Yoğun hücreli tahrik', 1, { cell: 3, components: 2 }, 140, { carrier: 'battery', burn100: 24, tech: 'B_STORAGE', rated: 14, kw: 1000 }),
  P('m_solvent', 'power', 'mechanical', ALL, 'Çözücü yakıtlı motor', 2, { steel: 4, components: 2 }, 160, { carrier: 'solvent', burn100: 30, rated: 14, kw: 950 }),
  P('m_engine', 'power', 'mechanical', ALL, 'Sentetik yakıt motoru', 2, { steel: 4, components: 2 }, 160, { carrier: 'fuel', burn100: 25, tech: 'B_PROPELLANT', rated: 16, kw: 1300 }),
  P('m_tank_s', 'tank', 'mechanical', ALL, 'Küçük depo / batarya', 1, { steel: 2 }, 60, { cap: 1000 }),
  P('m_tank_l', 'tank', 'mechanical', ALL, 'Büyük depo / batarya', 2, { steel: 5, components: 1 }, 100, { cap: 3000 }),
  P('m_cargo', 'tank', 'mechanical', ['land', 'sea', 'sub'], 'Yük bölmesi + küçük depo', 3, { steel: 6 }, 120, { cap: 1000, cargoT: 20 }),
  P('m_hold', 'tank', 'mechanical', ['air'], 'Hava yük bölmesi + büyük depo', 3, { steel: 7, components: 2 }, 160, { cap: 3000, cargoT: 4, tech: 'C_FLIGHT' }),
  P('m_camera', 'sensor', 'mechanical', ALL, 'Kamera', 0, { components: 1 }, 40, { sight: 0, view: 7 }),
  P('m_optic', 'sensor', 'mechanical', ['land', 'sea', 'air'], 'Optik algılayıcı', 0, { components: 2, wire: 1 }, 60, { sight: 1, tech: 'C_OPTICS', view: 10 }),
  P('m_sonar', 'sensor', 'mechanical', WET, 'Sonar', 0, { components: 2, wire: 1 }, 60, { sight: 1, tech: 'C_SONAR', view: 10 }),
  P('m_sampler', 'sensor', 'mechanical', ['land', 'sub'], 'Numune sondası', 1, { steel: 2, components: 2 }, 80, { sampler: true, tech: 'B_GEOLOGY' }),
  P('m_precise', 'sensor', 'mechanical', ['land', 'sea', 'air'], 'Hassas optik', 0, { ceramic: 1, semiconductor: 1, components: 1 }, 60, { sight: 2, tech: 'B_MATERIALS', view: 20 }),
  P('m_pressure', 'protect', 'mechanical', ['sub'], 'Basınç kabuğu', 3, { steel: 10 }, 200, { protect: 'pressure' }),
  P('m_thermal', 'protect', 'mechanical', ALL, 'Isı kalkanı', 1, { steel: 3, components: 1 }, 80, { protect: 'thermal' }),
  P('m_tiles', 'protect', 'mechanical', ALL, 'Seramik karo kalkan', 0, { refractory: 3 }, 90, { protect: 'thermal', tech: 'B_REFINING' }),
  // Biological: grown in a biolab from industrial biomass (a separate stock from food) with few minerals.
  P('b_carapace', 'hull', 'biological', ['land', 'sea'], 'Kabuk gövde', 4, { biomass: 10, silicate: 2 }, 360, { rated: 9 }),
  P('b_mantle', 'hull', 'biological', WET, 'Basınca dayanıklı manto', 5, { biomass: 12, carbon: 2 }, 420, { protect: 'pressure', rated: 10 }),
  P('b_glider', 'hull', 'biological', ['air'], 'Süzülen gövde', 2, { biomass: 6, carbon: 1 }, 400, { tech: 'C_FLIGHT', rated: 8 }),
  P('b_lamina', 'hull', 'biological', ['land', 'sea'], 'Lifli kabuk', 3, { composite: 5, biomass: 4 }, 320, { tech: 'B_MATERIALS', rated: 8 }),
  P('b_legs', 'drive', 'biological', ['land'], 'Bacaklar', 1, { biomass: 4 }, 140, { speedKmh: 35 }),
  P('b_fins', 'drive', 'biological', WET, 'Yüzgeçler', 1, { biomass: 4 }, 140, { speedKmh: 35 }),
  P('b_wings', 'drive', 'biological', ['air'], 'Kanatlar', 1, { biomass: 5 }, 180, { speedKmh: 150, tech: 'C_FLIGHT', air: { kind: 'wing', area: 115, ms: 41.7, eta: 0.7, cd0: 0.035, k: 0.05 } }),
  P('b_beat', 'drive', 'biological', ['air'], 'Böceksi çırpan kanat', 1, { biomass: 6 }, 200, { speedKmh: 118, tech: 'C_FLIGHT', air: { kind: 'hover', area: 950, ms: 33, eta: 0.65, cd0: 0, k: 0 } }),
  P('b_skin', 'drive', 'biological', ['air'], 'Zar kanat (süzülen)', 2, { biomass: 8 }, 220, { speedKmh: 129, tech: 'C_FLIGHT', air: { kind: 'wing', area: 240, ms: 36, eta: 0.72, cd0: 0.035, k: 0.04 } }),
  P('b_winglet', 'drive', 'biological', ['air'], 'Ek kanat zarı', 1, { biomass: 3 }, 110, { tech: 'C_FLIGHT', extra: true, wing: 30 }),
  P('b_metabolic', 'power', 'biological', ALL, 'Metabolik kas', 1, { biomass: 3 }, 100, { carrier: 'biomass', burn100: 25, rated: 10, kw: 700 }),
  P('b_fat', 'tank', 'biological', ALL, 'Yağ kesesi', 1, { biomass: 3 }, 60, { cap: 1000 }),
  P('b_crop', 'tank', 'biological', ['land', 'sea', 'sub'], 'Taşıma kesesi + yağ', 2, { biomass: 5 }, 100, { cap: 1000, cargoT: 10 }),
  P('b_pouch', 'tank', 'biological', ['air'], 'Uçuş kesesi + yağ', 3, { biomass: 9 }, 150, { cap: 3000, cargoT: 3, tech: 'C_FLIGHT' }),
  P('b_eyes', 'sensor', 'biological', ALL, 'Gözler', 0, { biomass: 1 }, 40, { sight: 0, view: 7 }),
  P('b_keen', 'sensor', 'biological', ['land', 'sea', 'air'], 'Keskin gözler', 0, { biomass: 2 }, 60, { sight: 1, tech: 'C_OPTICS', view: 10 }),
  P('b_lateral', 'sensor', 'biological', WET, 'Yan çizgi organı', 0, { biomass: 2 }, 60, { sight: 1, tech: 'C_SONAR', view: 10 }),
  P('b_crystal', 'sensor', 'biological', ['land', 'sea', 'air'], 'Kristal göz', 0, { ceramic: 1, semiconductor: 1, biomass: 1 }, 60, { sight: 2, tech: 'B_MATERIALS', view: 20 }),
  P('b_probe', 'sensor', 'biological', ['land', 'sub'], 'Tat sondası', 0, { biomass: 2, silicate: 1 }, 80, { sampler: true, tech: 'B_GEOLOGY' }),
  P('b_thick', 'protect', 'biological', ALL, 'Kalın deri', 1, { biomass: 3 }, 80, { protect: 'thermal' }),
  P('b_gut', 'life', 'biological', ALL, 'Sindirim ve bakım organı', 1, { biomass: 2 }, 60, { life: 120 }),
  ...SPACE_PARTS,
];
export const PART: ReadonlyMap<string, PartDef> = new Map(PARTS.map((p) => [p.id, p]));
export const CLASS_LABEL: Record<VehicleClass, string> = { land: 'Kara aracı', sea: 'Su üstü aracı', sub: 'Sualtı aracı', air: 'Atmosferik uçak', space: 'Uzay aracı' };
export const STYLE_LABEL: Record<VehicleStyle, string> = { mechanical: 'Mekanik', biological: 'Biyo-organik' };
export const ROLE_LABEL: Record<VehicleRole, string> = { scout: 'Keşif', transport: 'Taşıma/servis' };
export const SLOT_LABEL: Record<VehicleSlot, string> = { hull: 'Gövde', drive: 'Hareket', power: 'Güç/itki', tank: 'Depo/kapasite', sensor: 'Algılayıcı', protect: 'Koruma', life: 'Yaşam desteği' };
export const CARRIER_LABEL: Record<Carrier, string> = { fuel: 'sentetik yakıt', solvent: 'çözücü yakıtı', battery: 'batarya (kWh)', biomass: 'biyokütle' };

/** Sensor battery (kWh, one per active hour). K2-0: the slower tempo needs two days of sensors for the same trip. */
export const AUX_POWER_KWH = 48;
/** An exploring vehicle goes back to charge its sensors at this level: without them it maps and samples nothing. */
export const AUX_LOW_KWH = 3;
/** Under this no wing or rotor of any design finds air (mbar); above it the flight of the design decides (sim/flight). */
export const AIR_MIN_MBAR = 20;
/** Condition lost (permille) per 1000 km: [normal, harsh climate without protection]. */
export const WEAR_PER_1000KM = { surface: [0, 50], air: [14, 55] } as const;
export const THERMAL_BAND_K: readonly [number, number] = [180, 360];
/** Assembly / growth worker-hours per facility and hour at full staffing and power. */
export const VEHICLE_WORK_RATE = 60;
/** Organic growth feeding per hour of progress (food units, solvent t). */
export const GROWTH_FOOD = 2;
export const GROWTH_LIQUID = 1;
/** Industrial biomass: 2 food + 1 solvent t + 1 carbon t -> 1 t, two batches per biolab hour (surplus only). */
export const BIOMASS_BATCHES = 2;
export const SAFETY_PERMILLE = 1200;
/** Organic upkeep: one tonne of biomass feeds 100 hours. */
export const LIFE_HOURS_PER_T = 100;

/** Base technology of all local vehicles; crossing the species' medium needs its life-support technology. */
export const VEHICLE_TECH = 'C_VEHICLES';
/** Longest vehicle order queue of a colony (builds and retrofits). */
export const VEHICLE_QUEUE_MAX = 32;

// ---------------------------------------------------------------- stats and rules

export interface VehicleStats {
  massT: number;
  speedKmh: number;
  carrier: Carrier | null;
  burn100: number;
  fuelCap: number;
  rangeKm: number;
  /** What it can carry (t): its hold, for an aircraft no more than it still lifts with a full tank; and the hold itself. */
  cargoT: number;
  holdT: number;
  sight: number;
  sampler: boolean;
  pressure: boolean;
  thermal: boolean;
  lifeCap: number;
  cost: MaterialMap;
  work: number;
  /** ARAÇ-TASARIM-1: strength of the body (permille of the reference class; wear is divided by it), hottest climate it stands bare (K). */
  strength: number;
  heatK: number;
  /**
   * ARAÇ-TASARIM-3 (DEC-0103): burn with an empty tank (`burn100` is that of a full one, which plans the way), weight of the
   * full reserve (t), sectors mapped beyond the usual on each side, speed of an analysis (permille), kWh the sensors take
   * in an hour of work.
   */
  burnDry: number;
  fuelT: number;
  cover: number;
  scan: number;
  aux: number;
  /** Energy of a take-off and climb (units of the tank). */
  climb: number;
  /** Flight on the body asked about (the reference world for a design by itself); null: it does not fly, or by old rules. */
  flight: Flight | null;
}
/** Version of the rules a vehicle's figures are read by. One built before ARAÇ-TASARIM-3 has none and keeps its old figures. */
export const FIGURES = 2;
/** What the figures of a vehicle are read from: a design, a look, or loose parts of the screen. */
export interface Build {
  parts: VehicleParts;
  style?: VehicleStyle;
  mats?: VehicleMats;
  /** ARAÇ-TASARIM-2: further pieces; each costs, weighs and gives what its part does. Their places and sizes are looks. */
  pieces?: readonly DesignPiece[];
  /** Quality of its materials; absent on a vehicle from before ARAÇ-TASARIM-1: it keeps its old figures. */
  q?: Quality4;
  /** Rules its figures follow (FIGURES); absent: built before ARAÇ-TASARIM-3. */
  fig?: 2;
}
/** Figures of loose parts in the family's own class, as they always were. */
export const vehicleStats = (parts: VehicleParts): VehicleStats => statsOf({ parts });
/** Figures of a design at base quality, or at the quality its materials would have (an estimate until they are taken). */
export const designStats = (d: Build, q: Quality4 = NOMINAL): VehicleStats => statsOf({ parts: d.parts, ...(d.style ? { style: d.style } : {}), ...(d.mats ? { mats: d.mats } : {}), ...(d.pieces ? { pieces: d.pieces } : {}), q, fig: FIGURES });
/** Figures of a built vehicle or any build. Asked for every moving vehicle every tick: one frozen answer per build. */
export function statsOf(d: Build): VehicleStats {
  let key = '';
  for (const slot of VEHICLE_SLOTS) key += `${d.parts[slot] ?? ''}|`;
  if (d.mats) for (const slot of MAT_SLOTS) key += `${d.mats[slot] ?? ''}|`;
  if (d.pieces) key += `p${pieceKey(d.pieces)}`;
  if (d.q) key += `q${d.q[0]},${d.q[1]},${d.q[2]},${d.q[3]}`;
  if (d.fig) key += `f${d.fig}`;
  let s = STATS.get(key);
  if (!s) {
    if (STATS.size > 2000) STATS.clear();
    s = readStats(d);
    Object.freeze(s.cost);
    STATS.set(key, Object.freeze(s));
  }
  return s;
}
type Ground = Parameters<typeof envOf>[0];
const HERE = new WeakMap<object, { env: Env; parts: VehicleParts; pieces: unknown; q: unknown; fig: unknown; by: Map<number, VehicleStats> }>();
/** Loads answered for one look: a carrier is asked empty and full in turn. */
const LOADS_KEPT = 8;
/**
 * ARAÇ-TASARIM-3: the figures of a vehicle on a body, with what it carries (t): its g and liquid, and for aircraft its air.
 * A vehicle from before has the same figures everywhere, as it had. The last answers are kept per look: it is asked for every tick.
 */
export function statsOn(d: Build, body: Ground, loadT = 0): VehicleStats {
  if (!d.fig) return statsOf(d);
  const env = envOf(body);
  let had = HERE.get(d);
  if (!had || had.env !== env || had.parts !== d.parts || had.pieces !== d.pieces || had.q !== d.q || had.fig !== d.fig) HERE.set(d, (had = { env, parts: d.parts, pieces: d.pieces, q: d.q, fig: d.fig, by: new Map() }));
  const known = had.by.get(loadT);
  if (known) return known;
  const s = readStats(d, env, loadT);
  Object.freeze(s.cost);
  if (had.by.size >= LOADS_KEPT) had.by.clear();
  had.by.set(loadT, Object.freeze(s));
  return s;
}
/** Figures of a design on a body, at base quality or at that of a stock. */
export const designOn = (d: Build, body: Ground, q: Quality4 = NOMINAL, loadT = 0): VehicleStats => statsOn({ parts: d.parts, ...(d.style ? { style: d.style } : {}), ...(d.mats ? { mats: d.mats } : {}), ...(d.pieces ? { pieces: d.pieces } : {}), q, fig: FIGURES }, body, loadT);
/** How much a g changes what weighs (bounded: a wheel and a frame are built for some of it), and a sea its drag. */
export const gFactor = (env: Env): number => (Math.abs(env.g / REFERENCE.g - 1) < 0.01 ? 1 : Math.max(0.6, Math.min(1.5, env.g / REFERENCE.g)));
export const seaFactor = (env: Env): number => Math.max(0.6, Math.min(1.15, (env.liquidRho ?? 1000) / 1000));
const STATS = new Map<string, VehicleStats>();
/** The part's class in a build: the chosen one, or the class its own bill is mostly of. */
function classOf(style: VehicleStyle, p: PartDef, mats: VehicleMats | undefined): Material {
  const own = MATS[style].own;
  if (p.cost[own]) return matOf(style, mats, p.slot);
  return (Object.keys(MATS[style].classes) as Material[]).find((m) => p.cost[m]) ?? own;
}
function readStats(d: Build, env: Env = REFERENCE, loadT = 0): VehicleStats {
  const { parts, mats, q } = d;
  const s: VehicleStats = { massT: 0, speedKmh: 0, carrier: null, burn100: 0, fuelCap: 0, rangeKm: 0, cargoT: 0, holdT: 0, sight: 0, sampler: false, pressure: false, thermal: false, lifeCap: 0, cost: {}, work: 0, strength: 1000, heatK: THERMAL_BAND_K[1], burnDry: 0, fuelT: 0, cover: 0, scan: 1000, aux: 1, climb: 0, flight: null };
  // Tenths of a tonne, so that classes and quality show; whole tonnes give exactly the old figures.
  let mass = 0;
  const load = { t: 0, strength: 0, heat: 0 };
  const sensors: PartDef[] = [];
  let [decoKg, decoWork, rated, pulls] = [0, 0, 0, 0];
  const decoBill: MaterialMap = {};
  let wet = false;
  let [air, kw] = [null as AirDrive | null, 0];
  const wings: number[] = [];
  const add = (cost: MaterialMap, work: number) => {
    s.work += work;
    for (const [k, v] of Object.entries(cost) as [keyof MaterialMap, number][]) s.cost[k] = (s.cost[k] ?? 0) + v;
  };
  const fit = (p: PartDef, m: Material | null) => {
    const style = p.style;
    const def = m ? MATS[style].classes[m]! : null;
    const swapped = !!def && !!p.cost[MATS[style].own];
    mass += Math.round(p.massT * 10 * (swapped ? def.mass / 1000 : 1));
    // The hull carries the vehicle: it counts by its weight, three times over.
    if (def) {
      const w = p.massT * (p.slot === 'hull' ? 3 : 1);
      load.t += w;
      load.strength += def.strength * w;
      load.heat += def.heatK * w;
    }
    add(billIn(style, p.cost, swapped ? m! : undefined), p.work);
    if (p.speedKmh) s.speedKmh = p.speedKmh;
    if (p.carrier) {
      s.carrier = p.carrier;
      s.burn100 = p.burn100!;
    }
    s.fuelCap += p.cap ?? 0;
    if (p.slot === 'hull') rated = p.rated ?? 0;
    if (p.slot === 'power') pulls = p.rated ?? 0;
    if (p.slot === 'drive') wet = p.classes.includes('sub');
    if (p.air) air = p.air;
    if (p.wing) wings.push(p.wing);
    kw += p.kw ?? 0;
    if (p.slot === 'sensor') sensors.push(p);
    s.cargoT = s.holdT += p.cargoT ?? 0;
    // Two eyes see no further than the better one; two tanks hold what both hold.
    s.sight = Math.max(s.sight, p.sight ?? 0);
    if (p.sampler) s.sampler = true;
    if (p.protect === 'pressure') s.pressure = true;
    if (p.protect === 'thermal') s.thermal = true;
    s.lifeCap += p.life ?? 0;
  };
  const carries = (slot: VehicleSlot) => (MAT_SLOTS as readonly string[]).includes(slot);
  for (const slot of VEHICLE_SLOTS) {
    const p = parts[slot] ? PART.get(parts[slot]!) : undefined;
    if (p) fit(p, carries(slot) ? classOf(p.style, p, mats) : null);
  }
  for (const x of d.pieces ?? []) {
    const deco = ORNAMENT.get(x.part);
    if (deco) {
      if (d.fig) {
        decoKg += deco.kg;
        decoWork += deco.work;
        for (const m of Object.keys(deco.cost) as Material[]) decoBill[m] = (decoBill[m] ?? 0) + deco.kg * DECO_WASTE;
      } else {
        mass += deco.mass;
        add(deco.cost, deco.work);
      }
      continue;
    }
    const p = PART.get(x.part);
    if (p) fit(p, carries(p.slot) ? classOf(p.style, p, x.mat ? { [p.slot]: x.mat } : undefined) : null);
  }
  if (d.fig) {
    mass += Math.round(decoKg / 100);
    add(decoTonnes(decoBill), Math.round(decoWork / DECO_WASTE / 2));
    // The first thousand kWh are in the bill of the drive; every further one is cells of its own.
    if (s.carrier === 'battery') for (let k = 1000; k < s.fuelCap; k += 1000) add(parts.power === 'm_cells_d' ? { cell: 1, components: 1 } : { wire: 1, components: 1 }, 20);
  }
  if (q) {
    mass = Math.round((mass * q[0]) / 1000);
    if (load.t > 0) {
      s.strength = Math.max(100, Math.round(((load.strength / load.t) * q[1]) / 1000));
      s.heatK = Math.max(330, Math.min(430, THERMAL_BAND_K[1] + Math.round(load.heat / load.t + (q[2] - 1000) / 10)));
    }
    if (s.burn100) s.burn100 = Math.max(1, Math.round((s.burn100 * q[3]) / 1000));
  }
  s.massT = mass / 10;
  // Heavier vehicles are slower (integer, deterministic).
  s.speedKmh = Math.floor((s.speedKmh * 1000) / (1000 + Math.max(0, mass - 80) * 4));
  if (d.fig) {
    // A kilogram of fuel or biomass weighs what it weighs; a kWh of battery as much, charged or not (new cells: 700 g).
    const perT = s.carrier === 'battery' ? (parts.power === 'm_cells_d' ? 700 : 1000) : 1000;
    s.fuelT = Math.round((s.fuelCap * perT) / 100_000) / 10;
    // What does not depend on the weight (bearings, drag) and what does; a hull in its liquid is carried by it.
    const base = s.burn100;
    const dry = s.massT + loadT;
    const full = dry + s.fuelT;
    if (air) {
      const craft: Craft = { drive: air, more: wings.reduce((a, w, i) => a + w * (i ? 0.7 : 0.85), 0), kw };
      const f = (s.flight = flightOf(craft, env, full));
      // 30 units to 100 km is the battery drive the scale is set by; other carriers and the quality of the drive follow it.
      const burn = (x: Flight) => Math.max(1, Math.round((x.kwh100 * BURN_SCALE * base) / 30));
      s.speedKmh = f.kmh;
      while (s.cargoT > 0 && !flightOf(craft, env, s.massT + s.fuelT + s.cargoT).ok) s.cargoT--;
      s.burn100 = f.ok && base ? burn(f) : 0;
      s.climb = s.burn100 ? Math.ceil((f.climbKwh * BURN_SCALE * base) / 30) : 0;
      s.burnDry = s.carrier === 'battery' || !s.burn100 ? s.burn100 : Math.min(s.burn100, burn(flightOf(craft, env, dry)));
    } else {
      const g = wet ? 1 : gFactor(env);
      const drag = wet ? 600 * seaFactor(env) : 350;
      const at = (t: number) => (rated ? Math.max(1, Math.round((base * (drag + ((wet ? 400 : 650) * t * g) / rated)) / 1000)) : base);
      s.burn100 = base ? at(full) : 0;
      s.burnDry = base ? (s.carrier === 'battery' ? s.burn100 : at(dry)) : 0;
      const most = pulls * (wet ? 1.35 : 1);
      if (most && full * g > most) s.speedKmh = Math.floor((s.speedKmh * most) / (full * g));
    }
    const v = viewOf(sensors);
    s.sight = s.cover = v >= 25 ? 3 : v >= 15 ? 2 : v >= 10 ? 1 : 0;
    const probes = sensors.filter((p) => p.sampler).length;
    if (probes) s.scan = 1000 + Math.round(v * 10) + (probes > 1 ? 350 : 0) + (probes > 2 ? 175 : 0);
    s.aux = Math.max(1, sensors.length);
    s.rangeKm = s.burn100 ? Math.floor((Math.max(0, s.fuelCap - s.climb) * 200) / (s.burn100 + s.burnDry)) : 0;
    return s;
  }
  s.burnDry = s.burn100;
  s.cover = Math.min(1, s.sight);
  s.rangeKm = s.burn100 > 0 ? Math.floor((s.fuelCap * 100) / s.burn100) : 0;
  return s;
}
/** Tonnes bought per tonne of ornament (scrap and joints). */
export const DECO_WASTE = 2;
/** Kilograms of small parts as whole tonnes of the stock, to the nearest: less than half a tonne comes out of the scrap. */
function decoTonnes(kg: MaterialMap): MaterialMap {
  const out: MaterialMap = {};
  for (const [m, v] of Object.entries(kg) as [Material, number][]) if (v >= 500) out[m] = Math.round(v / 1000);
  return out;
}
/** What several viewing sensors see together: the best in full, a second of the same kind half, of another kind three quarters, a third half of that. */
function viewOf(list: readonly PartDef[]): number {
  const eyes = list.filter((p) => p.view).sort((a, b) => b.view! - a.view! || (a.id < b.id ? -1 : 1));
  return eyes.reduce((sum, p, i) => sum + (i === 0 ? 1 : (eyes.slice(0, i).some((x) => x.id === p.id) ? 0.5 : 0.75) / (i === 1 ? 1 : 2)) * p.view!, 0);
}
/** Burn per 100 km with what is in the tank now. */
export const burnNow = (s: VehicleStats, fuel: number): number => (s.burnDry === s.burn100 || !s.fuelCap ? s.burn100 : Math.round(s.burnDry + ((s.burn100 - s.burnDry) * Math.min(fuel, s.fuelCap)) / s.fuelCap));
/** Whether a climate wears a body down (cold or hot beyond what it stands, and no shield). */
export const harshFor = (s: Pick<VehicleStats, 'thermal' | 'heatK'>, tempK: number | undefined): boolean => !s.thermal && ((tempK ?? 288) < THERMAL_BAND_K[0] || (tempK ?? 288) > s.heatK);
/** Condition lost per 1000 km (permille) of a build on a body. */
export const wearOf = (s: Pick<VehicleStats, 'thermal' | 'heatK' | 'strength'>, cls: VehicleClass, tempK: number | undefined): number => Math.round((WEAR_PER_1000KM[cls === 'air' ? 'air' : 'surface'][harshFor(s, tempK) ? 1 : 0] * 1000) / s.strength);
/** The state cannot make a material class yet (null: it can). */
export function classLock(st: PoliticalState, m: Material): string | null {
  const ways = waysOf(m);
  const locks = ways.map((p) => processLock(st, p));
  return !ways.length || locks.some((l) => l === null) ? null : locks[0]!;
}

/** Medium of a class: where it can be (null = everywhere with an atmosphere). */
export function classMedium(cls: VehicleClass): 'land' | 'liquid' | null {
  return cls === 'land' ? 'land' : cls === 'air' || cls === 'space' ? null : 'liquid';
}
/** Who goes a way: a class, or one vehicle (or its look), whose own flight counts when it is an aircraft of the new rules. */
export type Way = VehicleClass | VehicleLook | VehicleData;
const lookIn = (w: Way): VehicleLook | null => (typeof w === 'string' ? null : ((w as VehicleData).look ?? (w as VehicleLook)));
const clsIn = (w: Way): VehicleClass => (typeof w === 'string' ? w : lookIn(w)!.cls);
/** An aircraft that takes off, holds a height and lands (ARAÇ-TASARIM-3); one from before keeps hanging where it is. */
export function craftIn(w: Way): VehicleLook | null {
  const l = lookIn(w);
  return l && l.cls === 'air' && l.fig ? l : null;
}
/** The same way in its shortest form: what is no such aircraft goes as its class. Asked once before a loop, every vehicle asks every minute. */
const short = (w: Way): Way => (typeof w === 'string' || craftIn(w) ? w : clsIn(w));
const LOOK = new WeakMap<object, VehicleLook>();
/** A design as the vehicle it would be, for questions about its ways. */
export function asLook(bp: Pick<Blueprint, 'cls' | 'style' | 'parts' | 'seed' | 'mats' | 'pieces'>): VehicleLook {
  let l = LOOK.get(bp);
  if (!l) LOOK.set(bp, (l = { cls: bp.cls, style: bp.style, parts: bp.parts, seed: bp.seed, ...(bp.mats ? { mats: bp.mats } : {}), ...(bp.pieces ? { pieces: bp.pieces } : {}), fig: FIGURES }));
  return l;
}
/** Tonnes aboard, and the figures of a vehicle where it is with what it carries. */
export const loadT = (v: Pick<VehicleData, 'cargo' | 'haulT'>): number => (v.cargo ? v.cargo.n / 1000 : 0) + (v.haulT ?? 0);
export const figuresOf = (body: Body, v: VehicleData): VehicleStats => statsOn(v.look, body, loadT(v));
/** Height of the ground, or of the sea over it, above the reference surface (km). */
export const topKm = (body: Body, i: number): number => Math.max(body.sectors[i]!.elevationM, body.climate?.liquid ? body.seaLevelM : -Infinity) / 1000;
const FLAT = new WeakMap<object, { e: number; ok: boolean }>();
/** Whether an aircraft can come down in a sector: never on liquid; a rotor on any ground, a wing on level or built ground. */
export function landable(body: Body, look: VehicleLook, i: number, owner?: Id): boolean {
  const sec = body.sectors[i]!;
  if (isOcean(body, sec)) return false;
  if (PART.get(look.parts.drive ?? '')?.air?.kind === 'hover') return true;
  if (sec.owner !== null && (owner === undefined || sec.owner === owner)) return true;
  let f = FLAT.get(sec);
  if (!f || f.e !== sec.elevationM) FLAT.set(sec, (f = { e: sec.elevationM, ok: [0, 1, 2].some((k) => footGround(body, sec, k, 1).ok) }));
  return f.ok;
}
/** Whether a vehicle may be in a sector (terrain, seas, atmosphere; an aircraft: high enough over the ground). */
export function classPass(body: Body, w: Way): (i: number) => boolean {
  const cls = clsIn(w);
  if (body.surfaceKind !== 'rocky') return () => false;
  const craft = craftIn(w);
  if (craft) {
    const f = statsOn(craft, body, typeof w !== 'string' && 'look' in w ? loadT(w) : 0).flight;
    if (!f?.ok) return () => false;
    return (i) => topKm(body, i) + CLEAR_KM <= f.ceilKm;
  }
  if (cls === 'air') {
    const ok = (body.climate?.pressureMbar ?? 0) >= AIR_MIN_MBAR;
    return () => ok;
  }
  const seas = !!body.climate?.liquid;
  return (i) => {
    const ocean = isOcean(body, body.sectors[i]!);
    return cls === 'land' ? !ocean : ocean && seas;
  };
}
/** Why a class cannot operate on a body at all (null: it can). */
export function bodyBlock(body: Body, cls: VehicleClass): string | null {
  if (body.surfaceKind !== 'rocky') return 'katı yüzey yok';
  if (cls === 'air' && (body.climate?.pressureMbar ?? 0) < AIR_MIN_MBAR) return `atmosfer çok ince (${body.climate?.pressureMbar ?? 0} mbar < ${AIR_MIN_MBAR}): klasik uçak uçamaz`;
  if ((cls === 'sea' || cls === 'sub') && !body.climate?.liquid) return 'sıvı deniz yok (donmuş veya yok)';
  return null;
}

/** Problems of a design for a state (empty = producible design; reasons are player-facing). */
export function designIssues(state: GameState, st: PoliticalState, cls: VehicleClass, style: VehicleStyle, parts: VehicleParts, mats?: VehicleMats, place?: VehiclePlaces, pieces?: readonly DesignPiece[]): string[] {
  return designTroubles(state, st, { cls, style, parts, mats, place, pieces }).map((t) => t.text);
}
export const partName = (id: string): string => PART.get(id)?.name ?? ORNAMENT.get(id)?.name ?? id;
export interface DesignChoice {
  cls: VehicleClass;
  style: VehicleStyle;
  parts: VehicleParts;
  mats?: VehicleMats | undefined;
  place?: VehiclePlaces | undefined;
  pieces?: readonly DesignPiece[] | undefined;
}
/** The same with the slot or piece each problem is about (the editor marks it). */
export function designTroubles(state: GameState, st: PoliticalState, d0: DesignChoice): Trouble[] {
  const { cls, style, parts, mats, pieces } = d0;
  const list: Trouble[] = [];
  let about: Trouble['at'] = 'hull';
  const out = { push: (...texts: string[]) => void list.push(...texts.map((text) => ({ at: about, text }))) };
  const space = cls === 'space';
  if (space && !hasTech(st, 'C_LAUNCH')) out.push('araştırma gerekli: Basit fırlatma araştırması');
  if (!space && !hasTech(st, VEHICLE_TECH)) out.push('araştırma gerekli: Yerel taşıtlar');
  if (style === 'biological' && !hasTech(st, 'A_BIOMASS')) out.push('araştırma gerekli: Biyokütle prensibi (biyo-organik parçalar)');
  const medium = classMedium(cls);
  const d = designOf(state, st.id);
  const m = moves(d);
  if (medium === 'land' && !m.land && !canCrossBuild(st, 'land')) out.push('kara aracı için Kara yaşam desteği araştırması gerekli (türünüz sucul)');
  if (medium === 'liquid' && !m.liquid && !canCrossBuild(st, 'liquid')) out.push('su/sualtı aracı için Sucul yaşam desteği araştırması gerekli (türünüz karasal)');
  if (cls === 'air' && !hasTech(st, 'C_FLIGHT')) out.push('araştırma gerekli: Atmosferik uçuş');
  if (cls === 'air' && !m.land && !canCrossBuild(st, 'land')) out.push('araştırma gerekli: Kara yaşam desteği (uçak karadan kalkar; türünüz sucul)');
  for (const slot of VEHICLE_SLOTS) {
    const id = parts[slot];
    if (!id) continue;
    about = slot;
    const p = PART.get(id);
    if (!p) {
      out.push(`${SLOT_LABEL[slot]}: bilinmeyen parça ${id}`);
      continue;
    }
    if (p.slot !== slot || p.extra) out.push(`${p.name}: ${SLOT_LABEL[slot]} yuvasına takılamaz`);
    if (p.style !== style) out.push(`${p.name}: ${STYLE_LABEL[p.style]} parça, tasarım ${STYLE_LABEL[style]}`);
    if (!p.classes.includes(cls)) out.push(`${p.name}: ${CLASS_LABEL[cls]} ile uyumsuz`);
    if (p.tech && !hasTech(st, p.tech)) out.push(`${p.name}: araştırma gerekli: ${TECH.get(p.tech)!.name}`);
    if (p.carrier === 'solvent' && !FLUID_SPEC[d.solvent as Fluid]?.fuel) out.push(`${p.name}: türün çözücüsü (${d.solvent}) yakıt olarak yanmaz`);
  }
  for (const req of ['hull', 'drive', 'power', 'tank'] as const) if (!parts[req]) list.push({ at: req, text: `${SLOT_LABEL[req]} yuvası boş` });
  for (const [slot, m] of Object.entries(mats ?? {}) as [VehicleSlot, Material][]) {
    about = slot;
    const p = PART.get(parts[slot] ?? '');
    if (!MATS[style].classes[m]) out.push(`${SLOT_LABEL[slot]}: ${STYLE_LABEL[style]} üretim bu malzemeyle gövde yapmaz`);
    else if (!p?.cost[MATS[style].own]) out.push(`${p?.name ?? SLOT_LABEL[slot]}: malzemesi değiştirilemez`);
    else if (classLock(st, m)) out.push(`${p.name}: malzeme için ${classLock(st, m)}`);
  }
  for (const x of pieces ?? []) {
    about = x.n;
    const deco = ORNAMENT.get(x.part);
    const p = PART.get(x.part);
    const name = partName(x.part);
    const own = deco ? deco.style : p?.style;
    if (own && own !== style) out.push(`${name}: ${STYLE_LABEL[own]} parça, tasarım ${STYLE_LABEL[style]}`);
    if (!((deco ? deco.classes : p?.classes)?.includes(cls) ?? true)) out.push(`${name}: ${CLASS_LABEL[cls]} ile uyumsuz`);
    const tech = deco ? deco.tech : p?.tech;
    if (tech && !hasTech(st, tech)) out.push(`${name}: araştırma gerekli: ${TECH.get(tech)!.name}`);
    if (deco?.base && !deco.base.includes(d.biochem)) out.push(`${name}: türünüzün kimyası bunu üretmez`);
    if (x.mat && classLock(st, x.mat)) out.push(`${name}: malzeme için ${classLock(st, x.mat)}`);
  }
  list.push(...standTroubles(d0, (x) => SLOT_LABEL[x], partName));
  if (space) {
    list.push(...spaceFlaws({ parts, style, ...(mats ? { mats } : {}), ...(pieces ? { pieces } : {}) }));
    return list;
  }
  about = 'protect';
  const s = statsOf({ parts, ...(pieces ? { pieces } : {}) });
  if (cls === 'sub' && !s.pressure) out.push('sualtı aracı basınç koruması ister (basınç kabuğu / manto)');
  const wings = (pieces ?? []).filter((x) => PART.get(x.part)?.wing).length;
  about = 'drive';
  if (wings && !PART.get(parts.drive ?? '')?.air) out.push('ek kanat yalnız kanat veya rotoru olan araçta işe yarar');
  if (wings && PART.get(parts.drive ?? '')?.air?.kind === 'hover') out.push('ek kanat rotorun altında taşımaz: sabit kanatlı itki seçin');
  about = 'life';
  if (style === 'biological' && !parts.life) out.push('biyo-organik araç yaşam desteği organı ister');
  if (style === 'mechanical' && parts.life) out.push('mekanik araç mürettebatsızdır: yaşam desteği yuvası boş kalır');
  about = 'sensor';
  if (cls === 'air' && s.sampler) out.push('uçak numune alamaz (derin cevheri havadan analiz etmez)');
  return list;
}

/** What is wrong with a design whatever is researched (a draft): research and stock do not mend it. */
export const designFlaws = (state: GameState, st: PoliticalState, d: DesignChoice): string[] => designTroubles(state, st, d).map((t) => t.text).filter((t) => !/araştırma/.test(t));

/** Ready templates (role x class x style); parts the state cannot use yet are reported, not hidden. */
export function template(cls: VehicleClass, role: VehicleRole, style: VehicleStyle): VehicleParts {
  if (cls === 'space') return style === 'mechanical' ? { hull: 's_frame', drive: 's_engine', power: 's_cells', tank: 's_tank_l', sensor: 's_eye' } : { hull: 'o_shell', drive: 'o_jet', power: 'o_fat', tank: 'o_sac_l', sensor: 'o_eyes', life: 'o_gut' };
  if (style === 'mechanical') {
    const hull = cls === 'air' ? 'm_airframe' : cls === 'land' ? 'm_frame' : 'm_sealed';
    const drive = cls === 'land' ? (role === 'transport' ? 'm_tracks' : 'm_wheels') : cls === 'air' ? (role === 'transport' ? 'm_wide' : 'm_prop') : 'm_screw';
    const tank = role === 'transport' ? (cls === 'air' ? 'm_hold' : 'm_cargo') : cls === 'air' ? 'm_tank_l' : 'm_tank_s';
    const sensor = role === 'scout' ? (cls === 'air' ? 'm_optic' : cls === 'sea' ? 'm_sonar' : 'm_sampler') : 'm_camera';
    return { hull, drive, power: 'm_cells', tank, sensor, ...(cls === 'sub' ? { protect: 'm_pressure' } : {}) };
  }
  const hull = cls === 'air' ? 'b_glider' : cls === 'land' ? 'b_carapace' : 'b_mantle';
  const drive = cls === 'land' ? 'b_legs' : cls === 'air' ? (role === 'transport' ? 'b_skin' : 'b_wings') : 'b_fins';
  const tank = role === 'transport' ? (cls === 'air' ? 'b_pouch' : 'b_crop') : 'b_fat';
  const sensor = role === 'scout' ? (cls === 'air' ? 'b_keen' : cls === 'sea' ? 'b_lateral' : 'b_probe') : 'b_eyes';
  return { hull, drive, power: 'b_metabolic', tank, sensor, life: 'b_gut' };
}
/** The template with every part the state cannot use yet swapped for a usable one of the same slot (if any). */
export function usableTemplate(state: GameState, st: PoliticalState, cls: VehicleClass, role: VehicleRole, style: VehicleStyle): VehicleParts {
  const t = template(cls, role, style);
  const d = designOf(state, st.id);
  const usable = (p: PartDef) => !p.extra && p.style === style && p.classes.includes(cls) && (!p.tech || hasTech(st, p.tech)) && !(p.carrier === 'solvent' && !FLUID_SPEC[d.solvent as Fluid]?.fuel) && !(cls === 'air' && p.sampler);
  for (const slot of VEHICLE_SLOTS) {
    const id = t[slot];
    if (!id) continue;
    if (usable(PART.get(id)!)) continue;
    const alt = PARTS.find((p) => p.slot === slot && usable(p) && (slot !== 'sensor' || !p.sampler || cls !== 'air'));
    if (alt) t[slot] = alt.id;
  }
  return t;
}

/** Ready templates (design.ts): the standard one and its variants. */
export const TEMPLATE_IDS = ['std', 'env', 'light', 'tough', 'range', 'solvent', 'rotor', 'jet', 'wide', 'sp_probe', 'sp_cargo', 'sp_lander', 'sp_capsule', 'sp_orbit', 'sp_land', 'sp_return', 'sp_home', 'sp_scan', 'sp_miner', 'sp_settle', 'sp_outpost', 'sp_supply'] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];
/** A design record as the host makes it: only choices come in; identity, automatic places and the seed are the simulation's. */
export function newDesign(state: GameState, st: PoliticalState, d: { id: Id; rev: number; name: string; cls: VehicleClass; role: VehicleRole; parts: VehicleParts; seed?: number | undefined; mats?: VehicleMats; place?: VehiclePlaces; forms?: VehicleForms; pieces?: readonly DesignPiece[]; tpl?: string }): Blueprint {
  const dress = designDress(state, st, d.parts);
  const place = d.place ?? dress.place;
  // `{}` says plainly: every part in its plain form.
  const forms = formsFor(d.parts, d.forms) ?? (d.forms ? undefined : dress.forms);
  const mats: VehicleMats = {};
  for (const slot of MAT_SLOTS) if (d.mats?.[slot]) mats[slot] = d.mats[slot];
  return { id: d.id, rev: d.rev, name: d.name, cls: d.cls, role: d.role, style: styleOf(st), parts: { ...d.parts }, seed: d.seed ?? hash32(st.id, d.id, state.tick) >>> 0, catalog: 1, schema: DESIGN_SCHEMA, ...(Object.keys(mats).length ? { mats } : {}), ...(place ? { place: structuredClone(place) } : {}), ...(forms ? { forms } : {}), ...(d.pieces?.length ? { pieces: structuredClone(d.pieces) as DesignPiece[] } : {}), ...(dress.art ? { art: dress.art } : {}), ...(d.tpl ? { tpl: d.tpl } : {}), tick: state.tick };
}

/** Vehicle production style of a state (pregame choice; legacy and absent: mechanical). */
export const styleOf = (st: Pick<PoliticalState, 'vehicles'>): VehicleStyle => st.vehicles?.style ?? 'mechanical';
/** Deterministic AI style: aquatic and amphibious heterotrophs grow organic vehicles. */
export function aiVehicleStyle(state: GameState, st: PoliticalState): VehicleStyle {
  const d = designOf(state, st.id);
  return d.metabolism === 'heterotroph' && (d.habitat === 'aquatic' || d.habitat === 'amphibious') ? 'biological' : 'mechanical';
}
export function newBook(style: VehicleStyle): VehicleBook {
  return { style, blueprints: [], groups: [], nextId: 1 };
}
export function latest(book: VehicleBook, id: Id): Blueprint | undefined {
  let b: Blueprint | undefined;
  for (const x of book.blueprints) if (x.id === id && (!b || x.rev > b.rev)) b = x;
  return b;
}
export function revision(book: VehicleBook | undefined, id: Id, rev: number): Blueprint | undefined {
  return book?.blueprints.find((x) => x.id === id && x.rev === rev);
}
/** Latest revision of every design, in id order, spacecraft included. */
export function allDesigns(book: VehicleBook | undefined): Blueprint[] {
  if (!book) return [];
  const ids = [...new Set(book.blueprints.map((b) => b.id))].sort((a, b) => a - b);
  return ids.map((id) => latest(book, id)!);
}
/** The designs of local vehicles; those of spacecraft are `spaceDesigns`. */
export const designs = (book: VehicleBook | undefined): Blueprint[] => allDesigns(book).filter((b) => b.cls !== 'space');
export const spaceDesigns = (book: VehicleBook | undefined): Blueprint[] => allDesigns(book).filter((b) => b.cls === 'space');
/** Strategic preview of a production style for the pregame (honest trade-offs, no numbers invented). */
export function styleSummary(style: VehicleStyle): string {
  return style === 'mechanical'
    ? 'Mekanik: atölyede yapısal alaşım, bileşen ve iletken telle hızlı montaj; batarya, çözücü veya sentetik yakıt; çevreye dayanıklı modüller. Karşılığı: maden ve enerji bağımlılığı, onarım yedek parça ister.'
    : 'Biyo-organik: biyolaboratuvarda endüstriyel biyokütleden (besin + çözücü + karbon) büyütülür; az mineral, limanda kendini onarır. Karşılığı: yavaş büyüme, parkta da beslenme gideri, besin fazlası gerekir.';
}

// ---------------------------------------------------------------- facilities and production

export const facilityOf = (style: VehicleStyle) => (style === 'mechanical' ? 'workshop' : 'biolab');
const countB = (body: Body, i: number, b: 'workshop' | 'biolab') => (body.sectors[i]!.buildings[b] ?? 0) + (body.sectors[i]!.undergroundBuildings[b] ?? 0);

/** Where a new vehicle of a class appears for a facility sector: the sector or an adjacent one of its medium. */
export function spawnSector(body: Body, w: Way, sector: number): number | null {
  const craft = typeof w === 'string' ? null : craftIn(w);
  const way = classPass(body, w);
  const pass = craft ? (i: number) => way(i) && landable(body, craft, i) : way;
  const n = body.sectors.length;
  for (const k of [0, 1, -1]) {
    const i = (sector + k + n) % n;
    if (pass(i)) return i;
  }
  return null;
}
/** Facility sectors of a colony able to make a class (nearest suitable first: lower index). */
export function facilities(body: Body, owner: Id, style: VehicleStyle, cls: Way): number[] {
  const f = facilityOf(style);
  const out: number[] = [];
  for (const sec of body.sectors) if (sec.owner === owner && countB(body, sec.index, f) > 0 && spawnSector(body, cls, sec.index) !== null) out.push(sec.index);
  return out;
}
const lowMat = (m: Material): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
/** Why a design cannot be ordered now at a colony (null = it can). */
export function produceBlock(state: GameState, st: PoliticalState, col: Colony, bp: Blueprint): string | null {
  if (bp.cls === 'space') return 'uzay aracı Uzay ekranında bir tesis seçilerek üretilir';
  const body = findBody(state, col.bodyId)!;
  const issues = designIssues(state, st, bp.cls, bp.style, bp.parts, bp.mats, bp.place, bp.pieces);
  if (issues.length) return issues[0]!;
  if (bp.style !== styleOf(st)) return `üretim tarzınız ${STYLE_LABEL[styleOf(st)]}: bu tasarım üretilemez`;
  const bb = bodyBlock(body, bp.cls);
  if (bb) return `${CLASS_LABEL[bp.cls]} bu gövdede çalışmaz: ${bb}`;
  if (bp.cls === 'air') {
    const f = designOn(bp, body).flight;
    if (f && !f.ok) return `uçuşa uygun değil: ${f.why}`;
  }
  if (!facilities(body, st.id, bp.style, asLook(bp)).length) return bp.style === 'mechanical' ? `uygun atölye yok (${bp.cls === 'land' ? 'kara' : bp.cls === 'air' ? 'kara veya kıyı' : 'kıyı/deniz'} sektöründe atölye kurun)` : `uygun biyolaboratuvar yok (${bp.cls === 'land' ? 'kara' : bp.cls === 'air' ? 'kara veya kıyı' : 'kıyı/deniz'} sektöründe biyolaboratuvar kurun)`;
  const s = designStats(bp);
  const missing = (Object.entries(s.cost) as [keyof MaterialMap, number][]).filter(([m, v]) => (col.stock[m] ?? 0) < v).map(([m, v]) => `${lowMat(m)} ${col.stock[m] ?? 0}/${v}`);
  if (missing.length) return `malzeme yetersiz: ${missing.join(', ')}`;
  return null;
}
/** LOJİSTİK-1: an order that ends gives back what is left of its bill: what never arrived whole, the rest where the plant stands. */
export function refundVehicle(state: GameState, st: PoliticalState, body: Body, col: Colony, o: VehicleOrder, permille: number): void {
  const rest: MaterialMap = { ...o.cost };
  for (const [m, v] of [...pairs(release(st, body, col, { vo: o.id })), ...pairs(o.lack)]) addTo(rest, m, -v);
  book(col, 'vehicle', pairs(rest).map(([m, v]) => [m, v - Math.floor((v * permille) / 1000)]), -1);
  backTo(state, st, body, col, o.sector, rest, permille);
}
/**
 * One vehicle into the queue of the least loaded suitable plant (ties: lower sector); its materials leave the stock in one
 * step. LOJİSTİK-1: what does not lie at the plant is brought there from the nearest stores; the work waits for it.
 */
export function placeVehicle(state: GameState, st: PoliticalState, col: Colony, body: Body, bp: Blueprint, final?: Id): void {
  const s = designStats(bp);
  const queue = (col.vehicleOrders ??= []);
  const load = (i: number) => queue.filter((o) => o.sector === i).length;
  const fac = facilities(body, st.id, bp.style, asLook(bp));
  const sector = fac.reduce((b, i) => (load(i) < load(b) ? i : b), fac[0]!);
  // The quality of what is taken is known now and stays with the vehicle, whatever the stock becomes later.
  const id = st.vehicles!.nextId++;
  const prio = final !== undefined && col.finals?.some((o) => o.id === final && o.prio === 2) ? 3 : SITE_PRIO;
  const q = qualityMix(setAside(state, st, body, col, sector, s.cost, { vo: id }, prio, true)!.lot, s.cost);
  queue.push({ id, kind: 'build', bp: bp.id, rev: bp.rev, sector, work: s.work, done: 0, cost: { ...s.cost }, q, fig: FIGURES, ...(final !== undefined ? { final } : {}) });
}
/** Material and work of a retrofit: parts that change (or change their class) are bought new; half their work. */
export function retrofitCost(from: Pick<Build, 'parts' | 'mats' | 'pieces'>, to: Pick<Build, 'parts' | 'mats' | 'pieces'>): { cost: MaterialMap; work: number } {
  const cost: MaterialMap = {};
  let work = 0;
  const buy = (bill: MaterialMap, w: number) => {
    for (const [m, v] of Object.entries(bill) as [keyof MaterialMap, number][]) cost[m] = (cost[m] ?? 0) + v;
    work += Math.ceil(w / 2);
  };
  for (const slot of VEHICLE_SLOTS) {
    if (!to.parts[slot] || (from.parts[slot] === to.parts[slot] && from.mats?.[slot] === to.mats?.[slot])) continue;
    const p = PART.get(to.parts[slot]!)!;
    buy(billIn(p.style, p.cost, to.mats?.[slot]), p.work);
  }
  // A piece that only moved is the same piece; one more of its kind is bought.
  const kind = (x: DesignPiece) => `${x.part}:${x.mat ?? ''}`;
  const had = (from.pieces ?? []).map(kind);
  const small: MaterialMap = {};
  let smallWork = 0;
  for (const x of to.pieces ?? []) {
    const at = had.indexOf(kind(x));
    if (at >= 0) had.splice(at, 1);
    else {
      const p = PART.get(x.part);
      const deco = ORNAMENT.get(x.part);
      if (p) buy(billIn(p.style, p.cost, x.mat), p.work);
      else if (deco) {
        for (const m of Object.keys(deco.cost) as Material[]) small[m] = (small[m] ?? 0) + deco.kg * DECO_WASTE;
        smallWork += deco.work;
      }
    }
  }
  buy(decoTonnes(small), Math.round(smallWork / DECO_WASTE / 2));
  // Cells of the battery the new design has more of.
  const cells = (b: Pick<Build, 'parts' | 'mats' | 'pieces'>): MaterialMap => {
    const all = designStats(b);
    return all.carrier === 'battery' ? Object.fromEntries((b.parts.power === 'm_cells_d' ? ['cell', 'components'] : ['wire', 'components']).map((m) => [m, Math.max(0, Math.ceil(all.fuelCap / 1000) - 1)])) : {};
  };
  const [was, now] = [cells(from), cells(to)];
  for (const [m, v] of Object.entries(now) as [Material, number][]) if (v > (was[m] ?? 0)) cost[m] = (cost[m] ?? 0) + v - (was[m] ?? 0);
  return { cost, work: Math.max(30, work) };
}
/** The look of a design as it is built now, with the quality its materials had. */
export const lookOf = (bp: Blueprint, q: Quality4 | undefined, fig: 2 | undefined): VehicleLook => ({ cls: bp.cls, style: bp.style, parts: { ...bp.parts }, seed: bp.seed, ...(bp.mats ? { mats: { ...bp.mats } } : {}), ...(bp.place ? { place: structuredClone(bp.place) } : {}), ...(bp.forms ? { forms: { ...bp.forms } } : {}), ...(bp.pieces ? { pieces: structuredClone(bp.pieces) } : {}), ...(bp.art ? { art: { ...bp.art } } : {}), ...(q ? { q } : {}), ...(fig ? { fig } : {}) });
/** One people's hand: its identity and where it puts its parts. */
export function designDress(state: GameState, st: PoliticalState, parts: VehicleParts): { art?: SiteArt; place?: VehiclePlaces; forms?: VehicleForms } {
  const art = siteArt(state, st.id);
  const place = autoPlace(parts, art?.mark ?? 0);
  let forms = art?.mark !== undefined ? ownForms(parts, art.mark) : undefined;
  // ARAÇ-TASARIM-3: the wing a people builds by habit is that of its own air: another shape in a thin and in a dense one (looks only).
  const n = PART.get(parts.drive ?? '')?.air ? (FORMS[parts.drive!]?.length ?? 0) : 0;
  const at = n && art?.mark !== undefined ? homeColony(state, st)?.bodyId : undefined;
  const home = at !== undefined ? findBody(state, at) : undefined;
  if (home) {
    const rho = envOf(home).rho;
    const drive = ((forms?.drive ?? 0) + (rho < 0.7 ? 1 : rho > 2.5 ? 2 : 0)) % (n + 1);
    forms = formsFor(parts, { ...forms, drive });
  }
  return { ...(art ? { art } : {}), ...(place ? { place } : {}), ...(forms ? { forms } : {}) };
}
/** Whether two designs are the same machine (names, seeds, forms and places aside). */
export const sameBuild = (a: Pick<Build, 'parts' | 'mats' | 'pieces'>, b: Pick<Build, 'parts' | 'mats' | 'pieces'>): boolean => pieceKey(a.pieces) === pieceKey(b.pieces) && VEHICLE_SLOTS.every((s) => a.parts[s] === b.parts[s] && a.mats?.[s] === b.mats?.[s]);

/** KOLONİ-1.1: what keeps the laboratories of a colony from growing industrial biomass (null: nothing); the conditions of the hour below. */
export function biomassStop(st: PoliticalState, body: Body, col: Colony, f: ColonyFlows): string | null {
  const labs = body.sectors.filter((q) => q.owner === st.id && countB(body, q.index, 'biolab'));
  if (!labs.length) return 'biyolaboratuvar yok';
  if ((col.stock.carbon ?? 0) < 1) return 'laboratuvarın karbonu bitti: karbon çıkarın';
  if (col.food - GROWTH_FOOD < f.foodUse * 48) return 'laboratuvar iki günlük besin stoğunu bekliyor';
  if (f.foodProd <= f.foodUse) return 'laboratuvar yalnız besin fazlasıyla çalışır, günlük üretim tüketimin altında: çiftlik veya yeni karo gerekli';
  if (col.liquid - 1 < f.liquidUse * 24) return 'laboratuvar bir günlük sıvı stoğunu bekliyor';
  return f.staffing.science <= 0 ? 'laboratuvarda çalışan yok' : null;
}

/**
 * One economy hour of vehicle production of a colony: industrial biomass
 * (biological style, surplus food only), then assembly/growth orders at real
 * facilities with real staffing and power; finished vehicles appear at the
 * facility (or the adjacent sector of their medium).
 */
export function vehicleProductionHour(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, grid: GridResult, events: TickEvent[]): void {
  const body = findBody(state, col.bodyId)!;
  const style = styleOf(st);
  // F6.1-02: a workshop runs on industry workers, a biolab (biomass, growth) on science workers.
  const staffing = f.staffing.industry;
  const labStaff = f.staffing.science;
  // Industrial biomass: surplus food (two days kept), solvent above a day's use, carbon.
  if (style === 'biological' && hasTech(st, 'A_BIOMASS')) {
    let labs = 0;
    for (const sec of body.sectors) if (sec.owner === st.id) labs += countB(body, sec.index, 'biolab');
    const want = Math.max(200, col.need?.biomass ?? 0) - (onHand(col).biomass ?? 0);
    let batches = Math.min(Math.max(0, want), Math.floor((labs * BIOMASS_BATCHES * labStaff) / 1000));
    // LOJİSTİK-1: the laboratories use the carbon that lies on their tiles and ask for more for the next hours.
    const own = body.sectors.filter((sec) => sec.owner === st.id && countB(body, sec.index, 'biolab'));
    if (batches > 0) for (const sec of own) askAt(st, body, col, sec.index, 'carbon', Math.ceil(Math.min(want, countB(body, sec.index, 'biolab') * BIOMASS_BATCHES * LAB_AHEAD_H)));
    let at = 0;
    while (batches > 0 && col.food - GROWTH_FOOD >= f.foodUse * 48 && col.liquid - 1 >= f.liquidUse * 24 && f.foodProd > f.foodUse) {
      while (at < own.length && lies(col, own[at]!.index, 'carbon') < 1) at++;
      if (at >= own.length) break;
      col.food -= 2;
      col.liquid -= 1;
      useAt(col, own[at]!.index, 'carbon', 1);
      put(col, tileStore(st, body, col, own[at]!.index), 'biomass', 1);
      book(col, 'lab', [['carbon', -1], ['biomass', 1]]);
      batches--;
    }
  }
  const orders = col.vehicleOrders;
  if (!orders?.length) return;
  const busy = new Map<number, number>();
  // LOJİSTİK-1.1: a refit is an hour or two and holds a finished vehicle in the dock: it goes before what is still to be built.
  for (const o of [...orders].sort((a, b) => Number(b.kind === 'retrofit') - Number(a.kind === 'retrofit'))) {
    const bp = revision(st.vehicles, o.bp, o.rev);
    if (!bp) continue;
    const fac = facilityOf(bp.style);
    const used = busy.get(o.sector) ?? 0;
    if (used >= countB(body, o.sector, fac) || body.sectors[o.sector]!.owner !== st.id) {
      o.wait = countB(body, o.sector, fac) ? 'tesis meşgul (sırada)' : 'tesis yok: yeniden kurun veya iptal edin';
      continue;
    }
    if (o.arrive !== undefined) {
      if (state.tick < o.arrive) {
        o.wait = 'malzeme depodan yolda';
        continue;
      }
      delete o.arrive;
    }
    // What was lost on its way is set aside once more as soon as there is any.
    if (o.lack) {
      for (const [m, v] of pairs(setAside(state, st, body, col, o.sector, o.lack, { vo: o.id }, SITE_PRIO, true)!.lot.stock)) addTo(o.lack, m, -v);
      if (!Object.keys(o.lack).length) delete o.lack;
    }
    if (o.lack || col.loads?.some((l) => l.vo === o.id && l.step !== 'back')) {
      o.wait = o.lack ? 'malzeme eksik (yolda kayboldu)' : 'malzeme depodan yolda';
      continue;
    }
    busy.set(o.sector, used + 1);
    const power = powerAt(grid, o.sector, fac === 'workshop' ? 'workshop' : 'lab');
    if (power <= 0) {
      o.wait = 'tesis enerjisiz';
      continue;
    }
    if (bp.style === 'biological') {
      if (col.food < GROWTH_FOOD || col.liquid < GROWTH_LIQUID + f.liquidUse) {
        o.wait = 'büyütme beslemesi yok (besin/çözücü)';
        continue;
      }
      col.food -= GROWTH_FOOD;
      col.liquid -= GROWTH_LIQUID;
    }
    const step = Math.floor((VEHICLE_WORK_RATE * (fac === 'workshop' ? staffing : labStaff) * power) / 1_000_000);
    if (step <= 0) {
      o.wait = fac === 'workshop' ? 'sanayi işçisi yok' : 'bilim (laboratuvar) işçisi yok';
      continue;
    }
    delete o.wait;
    o.done = Math.min(o.work, o.done + step);
    if (o.done < o.work) continue;
    orders.splice(orders.indexOf(o), 1);
    book(col, 'vehicle', o.cost, -1);
    if (o.kind === 'retrofit') {
      const u = state.units.find((x) => x.id === o.unitId && x.vehicle);
      if (u?.vehicle) {
        u.vehicle.bp = bp.id;
        u.vehicle.rev = bp.rev;
        // What stayed on the vehicle keeps its quality; the new parts bring theirs.
        u.vehicle.look = lookOf(bp, !u.vehicle.look.q && !o.q ? undefined : blend(u.vehicle.look.q ?? NOMINAL, designStats(bp).cost, o.q ?? NOMINAL, o.cost), o.fig);
        delete u.vehicle.retrofit;
        const s = figuresOf(body, u.vehicle);
        u.vehicle.fuel = Math.min(u.vehicle.fuel, s.fuelCap);
        u.vehicle.life = Math.min(u.vehicle.life, s.lifeCap);
        u.speed = vehicleSpeed(body, bp.cls, s.speedKmh);
        events.push({ type: 'vehicleBuilt', stateId: st.id, unitId: u.id, bp: bp.id, rev: bp.rev, name: bp.name, retrofit: true });
      }
      continue;
    }
    const at = spawnSector(body, o.fig ? asLook(bp) : bp.cls, o.sector) ?? o.sector;
    const u = spawnVehicle(state, st.id, body, bp, at, o.q, o.fig);
    events.push({ type: 'vehicleBuilt', stateId: st.id, unitId: u.id, bp: bp.id, rev: bp.rev, name: bp.name, retrofit: false });
  }
}

/** Which grid component serves a dock (its own sector, else the depot it serves); -1: none. */
function dockComp(body: Body, owner: Id, w: Way, here: number, sectorComp: ReadonlyMap<number, number>, nodes: readonly (readonly number[])[]): number {
  const own = sectorComp.get(here);
  if (own !== undefined) return own;
  const cls = short(w);
  const deps = depotSectors(body, owner).filter((d) => d === here || dockSpot(body, cls, d) === here);
  const ci = deps.map((d) => sectorComp.get(d)).find((c) => c !== undefined);
  if (ci !== undefined) return ci;
  // F6.3-02: a depot inside a node's service reach is on that grid too (a forward depot next to a pylon).
  const n = body.sectors.length;
  const near = (a: number, b: number) => Math.min((a - b + n) % n, (b - a + n) % n) <= SERVE_REACH;
  return nodes.findIndex((c) => c.some((x) => near(x, here) || deps.some((d) => near(x, d))));
}
function dockGrid(body: Body, owner: Id, cls: Way, here: number, grid: GridResult | undefined): GridComponent | undefined {
  return grid?.components[dockComp(body, owner, cls, here, grid.sectorComp, grid.components.map((c) => c.nodes))];
}
/** Charge (kW) a docked vehicle asks of the grid this hour: its battery drive and its sensors. */
const chargeWant = (v: VehicleData, s: VehicleStats) => Math.min(s.holdT > 0 ? RAMP_CHARGE_KW : DOCK_CHARGE_KW, (s.carrier === 'battery' ? Math.max(0, s.fuelCap - v.fuel) : 0) + Math.max(0, AUX_POWER_KWH - v.power));
/**
 * KOMPLEKS-3.1 (KI-0070): what the vehicles that broke off a task to charge ask of each grid component this hour.
 * The grid books it as a load of its own (economy.gridHour); parked vehicles without a task live on the surplus.
 */
export function dockDemand(state: GameState, body: Body, owner: Id, sectorComp: ReadonlyMap<number, number>, nodes: readonly (readonly number[])[]): number[] | null {
  let out: number[] | null = null;
  for (const u of state.units) {
    const task = u.vehicle?.task.kind;
    if (u.owner !== owner || !u.vehicle || (task !== 'refuel' && task !== 'supply') || u.bodyId !== body.id || u.status === 'moving' || u.vehicle.retrofit) continue;
    const here = sectorOf(u.angle, body.sectors.length);
    const want = task === 'supply' ? cellsWant(state, body, u, here) : Math.min(DOCK_CHARGE_KW, chargeWant(u.vehicle, statsOf(u.vehicle.look)));
    if (want <= 0 || !dockHere(body, owner, u.vehicle, here)) continue;
    const c = dockComp(body, owner, u.vehicle, here, sectorComp, nodes);
    if (c >= 0) (out ??= nodes.map(() => 0))[c]! += want;
  }
  return out;
}
/** Charge (kW) a supply vehicle at a dock still wants for the cells it is to carry this hour. */
function cellsWant(state: GameState, body: Body, u: Unit, here: number): number {
  const v = u.vehicle!;
  const to = state.units.find((x) => x.id === (v.task as { to: Id }).to && x.owner === u.owner && x.bodyId === u.bodyId);
  const f = to?.vehicle ? figuresOf(body, to.vehicle) : null;
  if (f?.carrier !== 'battery' || !wantsSupply(state, to!)) return 0;
  const want = Math.min(f.fuelCap - to!.vehicle!.fuel, mostLoad(body, v, here, sectorOf(to!.angle, body.sectors.length)));
  return Math.max(0, Math.min(DOCK_CHARGE_KW, want - (v.cargo?.n ?? 0)));
}
// F6.2-01: only generation the grid neither served nor stored this hour (no kWh twice).
const surplus = (c: GridComponent | undefined) => (c ? Math.max(0, c.spareKw) : 0);
/** Stored kWh a dock may draw this hour: its own grid's batteries, within their discharge power. */
const dockCharge = (col: Colony, c: GridComponent | undefined) =>
  c ? Math.min(c.dischargeLeftKw, c.chargeKeys.reduce((a, k) => a + Math.max(0, Math.floor(col.charge[k] ?? 0)), 0)) : 0;
/** Take up to `want` kWh from the dock grid's batteries (in key order); returns what was taken. */
function drawCharge(col: Colony, c: GridComponent | undefined, want: number): number {
  if (!c || want <= 0) return 0;
  let left = Math.min(want, c.dischargeLeftKw);
  let got = 0;
  for (const k of c.chargeKeys) {
    if (left <= 0) break;
    const take = Math.min(left, Math.max(0, Math.floor(col.charge[k] ?? 0)));
    col.charge[k] = (col.charge[k] ?? 0) - take;
    left -= take;
    got += take;
  }
  c.dischargeLeftKw -= got;
  c.charge -= got;
  return got;
}

export function spawnVehicle(state: GameState, owner: Id, body: Body, bp: Blueprint, sector: number, q?: Quality4, fig?: 2): Unit {
  const look = lookOf(bp, q, fig);
  const s = statsOn(look, body);
  const id = state.nextId++;
  const craft = craftIn(look);
  const layer = bp.cls === 'air' && !craft ? 'atmosphere' : 'surface';
  const u: Unit = {
    id,
    owner,
    kind: 'vehicle',
    bodyId: body.id,
    layer,
    angle: sectorCenter(sector, body.sectors.length),
    altitudeKm: craft ? 0 : bp.cls === 'air' ? 2 : bp.cls === 'sub' ? -0.2 : 0,
    speed: vehicleSpeed(body, bp.cls, s.speedKmh),
    orbitPeriodS: 0,
    targetAngle: null,
    status: 'idle',
    stallReason: null,
    explore: false,
    surveyEnd: -1,
    // A new vehicle leaves the facility with empty tanks: the first dock fills it (no free fuel).
    vehicle: { bp: bp.id, rev: bp.rev, look, fuel: 0, power: 0, life: s.lifeCap, condition: 1000, task: { kind: 'idle' }, km: 0 },
  };
  state.units.push(u);
  return u;
}

// ---------------------------------------------------------------- routes, docks, range

/** Sectors walked from a to b on the shorter passable way and its direction (null: no way). */
export function route(n: number, from: number, to: number, pass: (i: number) => boolean): { dir: 1 | -1; dist: number } | null {
  let best: { dir: 1 | -1; dist: number } | null = null;
  for (const dir of [1, -1] as const) {
    const d = dir > 0 ? (to - from + n) % n : (from - to + n) % n;
    if (best && d >= best.dist) continue;
    let ok = true;
    for (let k = 1; k <= d && ok; k++) if (!pass((from + dir * k + n * k) % n)) ok = false;
    if (ok) best = { dir, dist: d };
  }
  return best;
}
export const arcKm = (body: Body) => (2 * Math.PI * body.radiusKm) / body.sectors.length;
/** Dock of a depot for a class: the depot sector or an adjacent sector of the class' medium. */
export function dockSpot(body: Body, cls: Way, depot: number): number | null {
  return spawnSector(body, cls, depot);
}
/** Docks of the owner reachable from a sector, nearest first (ties: lower sector). */
export function docks(body: Body, owner: Id, w: Way, from: number): { sector: number; dist: number }[] {
  const cls = short(w);
  const n = body.sectors.length;
  const pass = classPass(body, cls);
  const out: { sector: number; dist: number }[] = [];
  for (const d of depotSectors(body, owner)) {
    const spot = dockSpot(body, cls, d);
    if (spot === null || out.some((x) => x.sector === spot)) continue;
    const r = route(n, from, spot, pass);
    if (r) out.push({ sector: spot, dist: r.dist });
  }
  return out.sort((a, b) => a.dist - b.dist || a.sector - b.sector);
}
export const isDocked = (state: GameState, u: Unit): boolean => {
  const body = findBody(state, u.bodyId);
  if (!body || u.status === 'moving') return false;
  const here = sectorOf(u.angle, body.sectors.length);
  return dockHere(body, u.owner, u.vehicle!, here);
};
/** Whether a depot serves this very tile (no routes needed, unlike `docks`). */
const dockHere = (body: Body, owner: Id, w: Way, here: number): boolean => {
  const cls = short(w);
  return depotSectors(body, owner).some((d) => dockSpot(body, cls, d) === here);
};
/** Fuel (kg/kWh) needed to drive a number of sectors. */
export const fuelFor = (body: Body, burn100: number, sectors: number) => Math.ceil((sectors * arcKm(body) * burn100) / 100);
/** What an aircraft needs besides the way: leaving the ground here and at the target, or an hour of circling where it cannot land. */
export function airExtra(body: Body, u: Unit, s: VehicleStats, target: number): number {
  const craft = craftIn(u.vehicle!);
  if (!craft) return 0;
  return (u.layer === 'atmosphere' ? 0 : s.climb) + (landable(body, craft, target, u.owner) ? s.climb : Math.ceil((60 * airMetres(s) * s.burn100) / 100_000));
}
/** Metres flown in a minute at cruise speed. */
const airMetres = (s: VehicleStats): number => Math.round((s.speedKmh * 1000) / 60);
/** Burn over a whole tank: what `rangeKm` is made of (full at the start, dry at the end). */
export const tripBurn = (s: VehicleStats): number => Math.ceil((s.burn100 + s.burnDry) / 2);
/** Burn of the way home on what is in the tank now; a supply run has left its load by then. */
const homeBurn = (body: Body, v: VehicleData, s: VehicleStats): number => {
  const x = (v.cargo && v.task.kind === 'supply') || (v.haulT && v.task.kind === 'haul') ? statsOn(v.look, body) : s;
  return Math.ceil((burnNow(x, v.fuel) + x.burnDry) / 2);
};
/** Can the vehicle go to a sector and still reach a dock from there (with the safety margin)? */
export function rangeCheck(state: GameState, u: Unit, target: number): { ok: boolean; need: number; reason: string | null } {
  const body = findBody(state, u.bodyId)!;
  const v = u.vehicle!;
  const s = figuresOf(body, v);
  const n = body.sectors.length;
  const here = sectorOf(u.angle, n);
  const r = route(n, here, target, classPass(body, v));
  if (!r) return { ok: false, need: 0, reason: `rota yok: ${CLASS_LABEL[v.look.cls]} bu bölgeye geçemez` };
  const back = docks(body, u.owner, v, target)[0];
  // A supply run and a carrier come home without their load.
  const home = (v.cargo && v.task.kind === 'supply') || (v.haulT && v.task.kind === 'haul') ? statsOn(v.look, body) : s;
  // LOJİSTİK-1.1: under way only what is left of the way counts, not whole tiles from the one it is in: a scout that left with
  // enough was called back just before its target (722 of 723) and set out again, for a year.
  const left = u.status === 'moving' && u.targetAngle !== null && sectorOf(u.targetAngle, n) === target && r.dist > 0 ? Math.min(r.dist, (r.dir > 0 ? wrapTurns(u.targetAngle - u.angle) : wrapTurns(u.angle - u.targetAngle)) * n) : r.dist;
  const need = Math.ceil(((fuelFor(body, tripBurn(s), left) + fuelFor(body, tripBurn(home), back?.dist ?? 0)) * SAFETY_PERMILLE) / 1000) + airExtra(body, u, s, target);
  if (!back) return { ok: false, need, reason: 'hedeften ulaşılabilir ikmal limanı yok' };
  return { ok: v.fuel >= need, need, reason: v.fuel >= need ? null : `yakıt/menzil yetersiz (${v.fuel}/${need})` };
}

// ---------------------------------------------------------------- per tick: movement

function warn(u: Unit, reason: string | null, events: TickEvent[]): void {
  const v = u.vehicle!;
  if ((v.warn ?? null) === reason) return;
  if (v.warn) events.push({ type: 'vehicleWarning', stateId: u.owner, unitId: u.id, reason: v.warn, on: false });
  if (reason) {
    v.warn = reason;
    events.push({ type: 'vehicleWarning', stateId: u.owner, unitId: u.id, reason, on: true });
  } else delete v.warn;
}

/** Time of an analysis by this unit: a vehicle's own sensors shorten it (ARAÇ-TASARIM-3). */
export const scanTicks = (st: PoliticalState, u: Pick<Unit, 'surveyDeep' | 'vehicle'>): number => Math.floor((unitSurveyTicks(st, u) * 1000) / (u.vehicle ? statsOf(u.vehicle.look).scan : 1000));
/** F6.3-05: on arrival at its pending analysis tile a unit starts the analysis (same time as the survey command). */
export function arriveSurvey(state: GameState, u: Unit): boolean {
  if (u.surveyAt === undefined) return false;
  const body = findBody(state, u.bodyId);
  if (!body) return false;
  const here = sectorOf(u.angle, body.sectors.length);
  if (here !== u.surveyAt || u.surveyEnd >= 0) return false;
  const st = state.states.find((x) => x.id === u.owner)!;
  delete u.surveyAt;
  if (surveyDone(st, body, here, u.surveyDeep ? 'underground' : 'surface')) {
    delete u.surveyDeep;
    return false;
  }
  u.status = 'idle';
  u.targetAngle = null;
  u.surveyEnd = state.tick + scanTicks(st, u);
  return true;
}

/** KOMPLEKS-3: a unit looks the way it really moved (`d`: turns, signed); without movement it keeps its side. */
export function face(u: Unit, d: number): void {
  if (d < 0) u.west = true;
  else if (d > 0) delete u.west;
}

/** Climb and descent (km a minute). */
export const CLIMB_KM = 0.3;
const touchDown = (u: Unit): void => {
  u.layer = 'surface';
  u.altitudeKm = 0;
};
/** An aircraft in the air without a way: it comes down where it can, or circles on its fuel; nothing hangs in the air for free. */
function circle(body: Body, u: Unit, events: TickEvent[]): void {
  const v = u.vehicle!;
  if (landable(body, v.look, sectorOf(u.angle, body.sectors.length), u.owner)) {
    touchDown(u);
    return;
  }
  const s = figuresOf(body, v);
  const [m0, f0, w0] = v.rest ?? [0, 0, 0];
  // By the clock: an hour in the air is an hour of the engine, not the way the map's pace would make of it.
  const owed = f0 + airMetres(s) * burnNow(s, v.fuel);
  const burn = Math.floor(owed / 100_000);
  if (burn > v.fuel || v.fuel === 0) {
    emergencyLanding(body, u, events);
    return;
  }
  v.fuel -= burn;
  v.rest = [m0, owed % 100_000, w0];
}
/** Move a vehicle one tick toward its target sector; fuel is spent only for the distance driven. */
export function moveVehicle(state: GameState, u: Unit, events: TickEvent[]): void {
  const v = u.vehicle!;
  const craft = v.look.cls === 'air' ? craftIn(v) : null;
  if (u.status !== 'moving' || u.targetAngle === null || v.retrofit) {
    if (craft && u.layer === 'atmosphere') circle(findBody(state, u.bodyId)!, u, events);
    return;
  }
  const body = findBody(state, u.bodyId)!;
  const n = body.sectors.length;
  const pass = classPass(body, craft ? v : v.look.cls);
  const s = figuresOf(body, v);
  const here = sectorOf(u.angle, n);
  const target = sectorOf(u.targetAngle, n);
  if (craft && u.layer !== 'atmosphere') {
    // Take-off: the design has to carry what is aboard in this air, and the climb is paid for at once.
    const why = s.flight?.ok ? null : `kalkamıyor: ${s.flight?.why ?? 'uçuş verisi yok'}`;
    if (why || v.fuel <= s.climb) {
      u.status = why ? 'idle' : 'stalled';
      u.targetAngle = null;
      u.stallReason = why ? null : 'yakıt bitti';
      if (!why && v.task.kind !== 'refuel' && v.task.kind !== 'idle') v.resume = v.task;
      v.task = { kind: 'idle' };
      warn(u, (why ?? `yakıt bitti: kalkış için ${s.climb} gerekli`).slice(0, 120), events);
      return;
    }
    v.fuel -= s.climb;
    u.layer = 'atmosphere';
    u.altitudeKm = 0;
  }
  const r = route(n, here, target, pass);
  if (!r) {
    if (craft) {
      divertToDock(state, u, events);
      return;
    }
    u.status = 'stalled';
    u.stallReason = 'rota kapandı';
    warn(u, 'rota kapandı: hedefe geçilebilir yol yok', events);
    return;
  }
  // Remaining turns along the chosen direction (within the target sector: to its centre).
  // F6.1-05: inside the target sector the way to its centre decides the direction (a vehicle that
  // entered from the far side used to step away from the centre and oscillate across the border).
  const dir = r.dist === 0 ? (turnDiff(u.targetAngle, u.angle) >= 0 ? 1 : -1) : r.dir;
  let rem = dir > 0 ? wrapTurns(u.targetAngle - u.angle) : wrapTurns(u.angle - u.targetAngle);
  if (rem > 0.5 && r.dist === 0) rem = Math.abs(turnDiff(u.targetAngle, u.angle));
  const step = Math.min(rem, effectiveSpeed(u));
  // K2-0: whole metres are carried over, so fuel, odometer and wear follow the distance, not the number of ticks.
  const metres = Math.round(step * 2 * Math.PI * body.radiusKm * 1000);
  const [m0, f0, w0] = v.rest ?? [0, 0, 0];
  const owed = f0 + metres * burnNow(s, v.fuel);
  const burn = Math.floor(owed / 100_000);
  if (burn > v.fuel || (v.fuel === 0 && s.burn100 > 0)) {
    u.status = 'stalled';
    u.stallReason = 'yakıt bitti';
    // F6.2-03: the task to resume is kept (a vehicle stalled at a dock resumes once refuelled).
    if (v.task.kind !== 'refuel' && v.task.kind !== 'idle') v.resume = v.task;
    v.task = { kind: 'idle' };
    // F6.1-05: an aircraft cannot hang in the air: it comes down where it is (forced landing).
    if (v.look.cls === 'air') {
      emergencyLanding(body, u, events);
      return;
    }
    warn(u, `yakıt bitti: ${CARRIER_LABEL[s.carrier ?? 'fuel']} yok, araç mahsur (ikmal aracı veya yakıt gerekli)`, events);
    return;
  }
  v.fuel -= burn;
  v.km += Math.floor((m0 + metres) / 1000);
  // Wear by distance (thermal stress without protection on hot/cold worlds).
  const worn = w0 + Math.floor((metres * WEAR_PER_1000KM[v.look.cls === 'air' ? 'air' : 'surface'][harshFor(s, body.climate?.tempK) ? 1 : 0] * 1000) / s.strength);
  v.condition = Math.max(0, v.condition - Math.floor(worn / 1_000_000));
  v.rest = [(m0 + metres) % 1000, owed % 100_000, worn % 1_000_000];
  const before = sectorOf(u.angle, n);
  face(u, dir * step);
  u.angle = wrapTurns(u.angle + dir * step);
  const now = sectorOf(u.angle, n);
  if (craft) {
    // Height over the ground: up to the cruise level at the climb rate, and down in time where it is going to land.
    const left = step > 0 && landable(body, craft, target, u.owner) ? ((rem - step) / step) * CLIMB_KM : Infinity;
    const top = Math.max(0, topKm(body, now));
    const want = Math.min(left, Math.max(CLEAR_KM, Math.min(s.flight!.ceilKm - top, Math.max(1, s.flight!.cruiseKm - top))));
    u.altitudeKm = Math.round(Math.max(u.altitudeKm - CLIMB_KM, Math.min(u.altitudeKm + CLIMB_KM, want)) * 100) / 100;
  }
  const st = state.states.find((x) => x.id === u.owner)!;
  if (now !== before && st.known && v.power > 0) {
    const k0 = st.known[String(body.id)]?.length ?? 0;
    revealAround(state, st, body, now);
    for (let c = 1; c <= s.cover; c++) for (const k of [-1, 1]) revealAround(state, st, body, (now + k * c * 2 + n * 2) % n);
    // F6.3-02 telemetry: sectors this vehicle put on the map.
    const k1 = st.known[String(body.id)]?.length ?? 0;
    if (k1 > k0) vlog(v).mapped += k1 - k0;
  }
  // F6.1-05: a fast vehicle (an aircraft crosses several sectors an hour) checks its way home at
  // every sector boundary: when what is left only just reaches the nearest dock, it turns back now.
  if (now !== before && v.task.kind !== 'refuel' && s.burn100 > 0) {
    const home = docks(body, u.owner, v, now)[0];
    const dark = v.task.kind === 'explore' && v.power <= AUX_LOW_KWH;
    // LOJİSTİK-1.1: in the tile it is going to, only the rest of the way to its centre is still ahead, not a whole tile more.
    const ahead = now === target ? Math.min(1, Math.max(0, rem - step) * n) : 1;
    if (home && (dark || v.fuel < Math.ceil((fuelFor(body, homeBurn(body, v, s), home.dist + ahead) * SAFETY_PERMILLE) / 1000))) {
      divertToDock(state, u, events);
      return;
    }
  }
  if (step >= rem - 1e-12) {
    u.angle = u.targetAngle;
    u.status = 'idle';
    u.targetAngle = null;
    if (craft && landable(body, craft, now, u.owner)) touchDown(u);
    events.push({ type: 'unitArrived', unitId: u.id });
  }
}

// ---------------------------------------------------------------- per hour: tasks, docks, upkeep

function goTo(state: GameState, u: Unit, sector: number): string | null {
  const body = findBody(state, u.bodyId)!;
  const n = body.sectors.length;
  if (!route(n, sectorOf(u.angle, n), sector, classPass(body, u.vehicle!))) return 'rota yok';
  u.targetAngle = sectorCenter(sector, n);
  u.status = 'moving';
  u.stallReason = null;
  return null;
}
/** F6.1-05: nearest land sector (ring distance within maxSectors), or null. */
function nearestLand(body: Body, u: Unit, here: number, maxSectors: number): number | null {
  const n = body.sectors.length;
  const craft = craftIn(u.vehicle!);
  const pass = classPass(body, u.vehicle!);
  for (let k = 0; k <= Math.min(maxSectors, n >> 1); k++)
    for (const i of k === 0 ? [here] : [(here + k) % n, (here - k + n) % n]) if (craft ? landable(body, craft, i, u.owner) && (i === here || route(n, here, i, pass)) : !isOcean(body, body.sectors[i]!)) return i;
  return null;
}
/** F6.1-05: forced landing of an aircraft out of fuel: down where it is, damaged, its task dropped. */
function emergencyLanding(body: Body, u: Unit, events: TickEvent[]): void {
  const v = u.vehicle!;
  const sea = isOcean(body, body.sectors[sectorOf(u.angle, body.sectors.length)]!);
  u.status = 'stalled';
  u.stallReason = sea ? 'acil iniş (sıvı yüzeye)' : 'acil iniş';
  u.targetAngle = null;
  if (craftIn(v)) touchDown(u);
  v.task = { kind: 'idle' };
  delete v.resume;
  v.condition = Math.max(0, v.condition - (sea ? EMERGENCY_DAMAGE * 2 : EMERGENCY_DAMAGE));
  warn(u, `acil iniş: yakıt bitti${sea ? ', sıvı yüzeye indi (kurtarma gerekir)' : ''}; araç hasarlı, görev iptal`, events);
}
/** F6.1-05: condition (permille) lost in a forced landing (double on a liquid surface). */
export const EMERGENCY_DAMAGE = 250;
/** Send a vehicle to refuel at the nearest reachable dock, remembering its task. */
/** F6.3-CLOSE-02: organic life reserve under a quarter: time to feed at a dock. */
export const hungry = (v: VehicleData, s: VehicleStats): boolean => v.look.style === 'biological' && s.lifeCap > 0 && v.life * 4 < s.lifeCap;
function divertToDock(state: GameState, u: Unit, events: TickEvent[]): boolean {
  const body = findBody(state, u.bodyId)!;
  const v = u.vehicle!;
  const n = body.sectors.length;
  const here = sectorOf(u.angle, n);
  const s = figuresOf(body, v);
  const d = docks(body, u.owner, v, here).find((x) => fuelFor(body, s.burn100, x.dist) <= v.fuel);
  if (!d) {
    // F6.1-05: an aircraft lands on the nearest land it still reaches (a safe parking place); over
    // open liquid with no land in reach it makes a forced landing. No free hovering, no task resume.
    // (Only when airborne: an aircraft standing at a dock or on the ground just waits, like any vehicle.)
    if (v.look.cls === 'air' && (craftIn(v) ? u.layer === 'atmosphere' : u.status === 'moving')) {
      const land = nearestLand(body, u, here, Math.floor((v.fuel * 100) / Math.max(1, s.burn100) / Math.max(1, arcKm(body))));
      delete v.resume;
      if (land === here) {
        u.status = 'idle';
        u.targetAngle = null;
        v.task = { kind: 'idle' };
        if (craftIn(v)) touchDown(u);
        warn(u, 'yakıt yetersiz ve ulaşılabilir ikmal yok: uçak bulunduğu karaya indi, parkta bekliyor', events);
        return false;
      }
      if (land !== null) {
        v.task = { kind: 'move', sector: land };
        goTo(state, u, land);
        warn(u, `yakıt yetersiz ve ulaşılabilir ikmal yok: uçak en yakın kara sektörüne (${land}) iniyor`, events);
        return false;
      }
      emergencyLanding(body, u, events);
      return false;
    }
    // Safe park: stop where it is (parked vehicles burn nothing); warn the owner.
    u.status = 'idle';
    u.targetAngle = null;
    if (v.task.kind !== 'idle' && v.task.kind !== 'refuel') v.resume = v.task;
    v.task = { kind: 'idle' };
    warn(u, 'yakıt yetersiz ve ulaşılabilir ikmal yok: araç güvenli parkta bekliyor', events);
    return false;
  }
  if (v.task.kind !== 'refuel') {
    v.resume = v.task;
    if (d.sector !== here) vlog(v).trips++;
  }
  v.task = { kind: 'refuel', dock: d.sector };
  if (d.sector === here) {
    u.status = 'idle';
    u.targetAngle = null;
  } else goTo(state, u, d.sector);
  return true;
}
/**
 * Next sector of an exploring vehicle: the nearest reachable sector still to map (unknown) or,
 * with a sampler, still to analyse, that it can come back from; sectors another vehicle of the
 * owner is already going to are skipped (F6.3-02). `beyond` is the nearest such sector a full
 * tank does not reach (for the forward depot / range advice).
 */
export function exploreTarget(state: GameState, u: Unit, survey?: boolean): { sector: number | null; reason: string; beyond?: { sector: number; dist: number; dir: 1 | -1 }; silent?: true } {
  const body = findBody(state, u.bodyId)!;
  const st = state.states.find((x) => x.id === u.owner)!;
  const v = u.vehicle!;
  const n = body.sectors.length;
  const pass = classPass(body, v);
  const here = sectorOf(u.angle, n);
  const s = figuresOf(body, v);
  const wantSurvey = (survey ?? (v.task.kind === 'explore' && v.task.survey)) && s.sampler;
  const taken = reservedSectors(state, u, n);
  let beyond: { sector: number; dist: number; dir: 1 | -1 } | undefined;
  let busy = false;
  // KOMPLEKS-3: unknown ground and traces first; seen ground without a trace only when none of them is in reach.
  for (const silent of [false, true]) {
    let best: { sector: number; dist: number } | null = null;
    if (silent && !wantSurvey) break;
    for (const dir of [1, -1] as const) {
      for (let k = 1; k < n; k++) {
        const i = (here + dir * k + n * n) % n;
        if (!pass(i)) break;
        const worth = wantSurvey ? sampleWorth(st, body, i) : null;
        if (!(silent ? worth === 'silent' : !isKnown(st, body.id, i) || worth === 'trace')) continue;
        if (taken.has(i)) {
          busy = true;
          continue;
        }
        // F6.1-03: only a target a full tank reaches and comes back from (a dock near it); a farther
        // one would loop refuel → explore → refuel at the dock forever.
        const back = docks(body, u.owner, v, i)[0];
        if (back && Math.ceil((fuelFor(body, tripBurn(s), k + back.dist) * SAFETY_PERMILLE) / 1000) + airExtra(body, u, s, i) <= s.fuelCap) {
          if (!best || k < best.dist) best = { sector: i, dist: k };
          break;
        }
        if (!beyond || k < beyond.dist) beyond = { sector: i, dist: k, dir };
      }
    }
    if (best) return { sector: best.sector, reason: '', ...(silent ? { silent: true as const } : {}) };
  }
  return {
    sector: null,
    reason: beyond ? `menzil içinde keşfedilecek alan kalmadı: en yakın hedef s${beyond.sector} (${beyond.dist} sektör); ileri depo veya daha uzun menzilli tasarım gerekir` : busy ? 'kalan hedeflere diğer araçlar gidiyor' : 'erişilebilir keşfedilmemiş alan kalmadı',
    ...(beyond ? { beyond } : {}),
  };
}

/** F6.3-02: what would open an out-of-range target: a forward depot (storage) or a longer-range revision. */
export interface RangeAdvice {
  target: number;
  /** Own sector toward the target where a depot (storage) brings it into a full tank's reach, if buildable now. */
  depot: number | null;
  /** Nearest own sector toward the target where a storage order is allowed now (a step of a depot chain). */
  step: number | null;
  /** Fuel capacity the target needs from the current docks. */
  needCap: number;
  /** Pylons the chosen depot sector needs to join the grid (its dock charges batteries and sensors from it). */
  gridPath: number[];
  text: string;
}
export function rangeAdvice(state: GameState, u: Unit, survey = true): RangeAdvice | null {
  const e = exploreTarget(state, u, survey);
  if (!e.beyond) return null;
  const body = findBody(state, u.bodyId)!;
  const v = u.vehicle!;
  const n = body.sectors.length;
  const s = figuresOf(body, v);
  const here = sectorOf(u.angle, n);
  const t = e.beyond.sector;
  const back = docks(body, u.owner, v, t)[0];
  const needCap = Math.ceil((fuelFor(body, s.burn100, e.beyond.dist + (back?.dist ?? e.beyond.dist)) * SAFETY_PERMILLE) / 1000);
  // Candidate depot sectors: own sectors between the vehicle and the target, nearest to the target first.
  let depot: number | null = null;
  let step: number | null = null;
  let gridPath: number[] = [];
  const col = state.states.find((x) => x.id === u.owner)?.life?.colonies.find((c) => c.bodyId === body.id);
  if (!col) return null;
  const homeDock = docks(body, u.owner, v, here)[0];
  for (let k = e.beyond.dist - 1; k >= 1; k--) {
    const i = (here + e.beyond.dir * k + n * n) % n;
    const sec = body.sectors[i]!;
    if (sec.owner !== u.owner || depotSectors(body, u.owner).includes(i)) continue;
    const spot = dockSpot(body, v, i);
    if (spot === null) continue;
    const r = route(n, spot, t, classPass(body, v));
    const reach = !!r && Math.ceil((fuelFor(body, s.burn100, 2 * r.dist) * SAFETY_PERMILLE) / 1000) <= s.fuelCap;
    // A dock needs the grid (sensor power, battery charge): connected now, or a pylon chain to queue.
    const ga = gridAccess(body, u.owner, col, i);
    const linkable = ga.kind === 'connected' || ga.kind === 'short' || (ga.kind === 'needsInfra' && ga.path.length > 0);
    const ok = linkable && buildPreview(state, u.owner, body.id, i, 'storage').ok;
    if (reach && ok && depot === null) {
      depot = i;
      gridPath = ga.kind === 'needsInfra' ? ga.path : [];
    }
    // F6.3-CLOSE-02: the next link of a chain is the farthest such sector one tank still reaches one
    // way from the vehicle's dock (a link out of reach could never be used).
    const link = Math.ceil((fuelFor(body, s.burn100, k + (homeDock?.dist ?? 0)) * SAFETY_PERMILLE) / 1000) <= s.fuelCap;
    if (ok && link && step === null) {
      step = i;
      if (depot === null) gridPath = ga.kind === 'needsInfra' ? ga.path : [];
    }
  }
  if (depot !== null && step !== null && step !== depot) {
    const ga = gridAccess(body, u.owner, col, depot);
    gridPath = ga.kind === 'needsInfra' ? ga.path : [];
  }
  const text = depot !== null ? `s${t} için s${depot} sektörüne ileri depo (depolama) kurun` : step !== null ? `s${t} için depo zinciri: önce s${step} sektörüne depo kurun` : `s${t} için sahip olunan ara sektör yok; daha büyük depolu tasarım gerekir (en az ${needCap} kapasite)`;
  return { target: t, depot, step, needCap, gridPath, text: gridPath.length ? `${text} (+${gridPath.length} şebeke düğümü)` : text };
}

/**
 * One hour of every vehicle of a state: upkeep (organic life, self-repair),
 * docked refuel/recharge/feed/repair from the colony's real stock (one
 * vehicle after another: two cannot take the same tonne), then the task logic:
 * refuel diversion with the safety margin, resume, explore + survey, patrol, return.
 */
export function vehicleHour(state: GameState, st: PoliticalState, events: TickEvent[], grids?: ReadonlyMap<Id, GridResult>): void {
  for (const u of state.units) {
    if (u.kind !== 'vehicle' || u.owner !== st.id || !u.vehicle) continue;
    const v = u.vehicle;
    const body = findBody(state, u.bodyId)!;
    const col = colonyOf(st, body.id);
    const s = figuresOf(body, v);
    const n = body.sectors.length;
    const here = sectorOf(u.angle, n);
    // What was set aside at stops is only for the way it is on; the next leg is planned anew below.
    if (v.legs && v.task.kind !== 'refuel') delete v.legs;
    const docked = u.status !== 'moving' && dockHere(body, u.owner, v, here);
    const active = u.status === 'moving' || u.surveyEnd >= 0;
    // Auxiliary power: sensors while active; parked = asleep.
    if (active && v.power > 0) v.power = Math.max(0, v.power - s.aux);
    // Organic upkeep: one hour of life per hour (half asleep when parked); starving wears the body.
    if (v.look.style === 'biological') {
      if (active || state.tick % 120 < 60) v.life = Math.max(0, v.life - 1);
      if (v.life === 0) {
        v.condition = Math.max(0, v.condition - 5);
        warn(u, 'besleme bitti: organik araç zayıflıyor (limana dönmeli)', events);
      } else if (docked && v.condition < 1000) v.condition = Math.min(1000, v.condition + 2);
    }
    const grid = docked ? dockGrid(body, u.owner, v, here, grids?.get(body.id)) : undefined;
    const filled = docked && col && !v.retrofit ? dockService(state, col, u, s, grid) : false;
    // LOJİSTİK-1: goods aboard a vehicle that was sent elsewhere go down at the first depot; one that has no other task delivers them.
    if (v.haulT && v.task.kind !== 'haul' && v.resume?.kind !== 'haul' && !v.retrofit) {
      if (docked && col) putDown(state, body, col, u, depotTiles(body, u.owner, v, here)[0] ?? here);
      else if (v.task.kind === 'idle' && u.status === 'idle' && !v.lock) v.task = { kind: 'haul' };
    }
    if (v.haulT && col && u.status === 'stalled' && !v.rescue) stranded(state, st, body, col, u, here);
    if (docked && col && v.cargo && v.task.kind !== 'supply' && v.resume?.kind !== 'supply') unload(st, col, body, u, s, here);
    // F6.3-02 telemetry: hours stuck (stalled, or a task held by a warning while not moving).
    if (u.status === 'stalled' || (v.task.kind !== 'idle' && u.status !== 'moving' && v.warn)) vlog(v).stuckH++;
    // F6.3-CLOSE-02: a vehicle standing away from every dock without the fuel to reach the nearest one
    // (a new vehicle leaves its facility with empty tanks while its class' dock may be a sector away; a
    // parked vehicle after a diversion) is stranded: it calls the same depot rescue as one that ran dry
    // on the road (fuel from the colony's real stock, crew walk time). It used to wait idle for good.
    // LOJİSTİK-1: one that has come to where its goods go puts them down first; empty it needs less for the way home.
    const giving = v.task.kind === 'haul' && !!v.haulT && !!col && aboard(col, u.id).some((l) => dockSpot(body, v, l.b) === here);
    if (!docked && !giving && !v.retrofit && u.status === 'idle' && u.surveyEnd < 0 && s.carrier) {
      const d0 = docks(body, u.owner, v, here)[0];
      if (d0 && fuelFor(body, s.burn100, d0.dist) > v.fuel) {
        u.status = 'stalled';
        u.stallReason = 'yakıt bitti';
        if (v.task.kind !== 'idle' && v.task.kind !== 'refuel') v.resume ??= v.task;
        v.task = { kind: 'idle' };
      }
    }
    if (col && rescueHour(state, st, col, u, s, docked, grids?.get(body.id), events)) continue;
    if (v.retrofit) continue;
    // Task logic (only when not travelling or between legs).
    if (u.surveyEnd >= 0 || u.status === 'moving') {
      // A moving vehicle checks once an hour that it can still get home from its target.
      if (u.status === 'moving' && u.targetAngle !== null && v.task.kind !== 'refuel' && v.task.kind !== 'return') {
        const chk = rangeCheck(state, u, sectorOf(u.targetAngle, n));
        if (!chk.ok || hungry(v, s)) divertToDock(state, u, events);
      }
      continue;
    }
    // F6.2-03: stalled for fuel inside a dock sector and refuelled there: back in service, old task resumed.
    if (u.status === 'stalled' && u.stallReason === 'yakıt bitti' && docked && v.fuel >= Math.ceil(s.fuelCap / 2)) {
      u.status = 'idle';
      u.stallReason = null;
      delete v.warn;
      v.task = v.resume ?? { kind: 'idle' };
      delete v.resume;
    }
    // LOJİSTİK-1: a carrier whose way was closed looks for another one every hour, with or without what it had aboard.
    if (u.status === 'stalled' && u.stallReason === 'rota kapandı' && v.task.kind === 'haul') {
      u.status = 'idle';
      u.stallReason = null;
    }
    if (u.status === 'stalled') continue;
    // F6.3-CLOSE-02: an organic vehicle low on life reserve goes to a dock to feed (biomass from the
    // colony stock; separate from its propulsion fuel) before it starves and wears its body.
    if (!docked && (hungry(v, s) || (v.task.kind === 'explore' && v.power <= AUX_LOW_KWH)) && v.task.kind !== 'refuel') {
      divertToDock(state, u, events);
      continue;
    }
    if (v.run && col && v.task.kind === 'idle' && !v.haulT) nextRun(state, st, body, col, u);
    const t = v.task;
    if (t.kind === 'refuel') {
      if (here !== t.dock) {
        if (goTo(state, u, t.dock)) divertToDock(state, u, events);
        continue;
      }
      // LOJİSTİK-1.1: a stop on the way for a tank of fuel needs no grid; turning back for one brought the carrier to and fro for good.
      const pass = s.carrier !== 'battery' && !!v.legs?.some(([i]) => i === here);
      // F6.3-02: a dock off the grid can neither charge nor power sensors: use a served dock instead.
      if (!grid && grids && !pass) {
        const g = grids.get(body.id);
        const alt = docks(body, u.owner, v, here).find((d) => d.sector !== here && dockGrid(body, u.owner, v, d.sector, g) && fuelFor(body, s.burn100, d.dist) <= v.fuel);
        if (alt) {
          v.task = { kind: 'refuel', dock: alt.sector };
          goTo(state, u, alt.sector);
          continue;
        }
        if (s.fuelCap - v.fuel >= (s.carrier === 'battery' ? 1 : 1000) || v.power < AUX_POWER_KWH - 1) {
          warn(u, 'limanda şebeke yok ve şebekeli liman menzil dışında: araç bekliyor', events);
          continue;
        }
      }
      if (v.legs) v.legs = v.legs.filter(([i]) => i !== here);
      if (!v.legs?.length) delete v.legs;
      // Nothing left to take now: with half a tank it goes on; below that it waits, and says so when not even a share came.
      const dry = fuelEmptyStock(col, s, grid, depotTiles(body, u.owner, v, here));
      const full = (s.fuelCap - v.fuel < (s.carrier === 'battery' ? 1 : 1000) || dry) && (pass || v.power >= AUX_POWER_KWH - 1);
      if (!full) {
        // F6.3-CLOSE-03: supply is flowing again: an old "no stock" warning no longer holds (a vehicle
        // charging from the grid surplus is waiting for a full tank, not stuck).
        if (v.warn?.startsWith('limanda') && !dry) warn(u, null, events);
        continue;
      }
      if (dry && v.fuel < (s.fuelCap >> 1)) {
        if (filled) {
          if (v.warn?.startsWith('limanda')) warn(u, null, events);
          continue;
        }
        warn(u, `limanda ${CARRIER_LABEL[s.carrier ?? 'fuel']} stoku yok: ikmal bekleniyor`, events);
        continue;
      }
      warn(u, null, events);
      v.task = v.resume ?? { kind: 'idle' };
      delete v.resume;
      continue;
    }
    if (t.kind === 'idle') {
      // An aircraft over ground it cannot land on, with nothing more to do there: home.
      if (craftIn(v) && u.layer === 'atmosphere') {
        divertToDock(state, u, events);
        delete v.resume;
      }
      continue;
    }
    let target: number | null = null;
    if (t.kind === 'haul') {
      const next = col ? haulRun(state, st, body, col, u, docked, here, (why) => warn(u, why, events)) : null;
      if (next === null) {
        if (!col) v.task = { kind: 'return' };
        continue;
      }
      target = next;
    } else if (t.kind === 'supply') {
      const next = supplyHour(state, st, col, body, u, s, docked, here, grid, events);
      if (next === null) continue;
      target = next;
    } else if (t.kind === 'move') target = t.sector === here ? null : t.sector;
    else if (t.kind === 'return') target = docks(body, u.owner, v, here)[0]?.sector ?? null;
    else if (t.kind === 'patrol') {
      const goal = t.leg === 0 ? t.a : t.b;
      if (goal === here) t.leg = t.leg === 0 ? 1 : 0;
      target = t.leg === 0 ? t.a : t.b;
    } else if (t.kind === 'explore') {
      // Sample here first if this sector still needs its analysis.
      const worth = t.survey && s.sampler && v.power > 0 ? sampleWorth(st, body, here) : null;
      const ahead = worth === 'silent' ? exploreTarget(state, u) : null;
      // ARAÇ-TASARIM-3: what is ahead may be in reach of a full tank from here and yet of none from the dock. Turning back for
      // fuel with the ground here left undone brought the vehicle to this very tile again, for good (up to 59 trips for nothing).
      const later = !!ahead && ahead.sector !== null && !rangeCheck(state, u, ahead.sector).ok;
      if (worth === 'trace' || later || (ahead && samplesSilent(st, body, ahead))) {
        u.surveyEnd = state.tick + Math.floor((surveyTicks(st) * 1000) / s.scan);
        continue;
      }
      const e = exploreTarget(state, u);
      if (e.sector === null) {
        v.task = { kind: 'return' };
        v.why = (e.beyond ? rangeAdvice(state, u)?.text : null) ?? e.reason;
        events.push({ type: 'exploreDone', unitId: u.id, reason: e.reason });
        target = docks(body, u.owner, v, here)[0]?.sector ?? null;
      } else target = e.sector;
    }
    if (target === null || target === here) {
      if (t.kind === 'move' || t.kind === 'return') v.task = { kind: 'idle' };
      // F6.3-05: a tile analysis assigned from the map starts on arrival.
      if (t.kind === 'move' && v.power > 0) arriveSurvey(state, u);
      continue;
    }
    const chk = rangeCheck(state, u, target);
    if (!chk.ok) {
      if (t.kind === 'return') {
        // F6.1-05: an aircraft that cannot make it home picks a reachable dock or lands first.
        if (v.look.cls === 'air') divertToDock(state, u, events);
        else goTo(state, u, target);
        continue;
      }
      if (chk.reason?.startsWith('rota yok')) {
        warn(u, chk.reason, events);
        v.task = { kind: 'idle' };
        continue;
      }
      // LOJİSTİK-1.1: farther than one tank: over the depots on the way, planned from here every time (sim/legs).
      if (t.kind === 'haul' || t.kind === 'move') {
        const far = legsOf(state, st, body, u, here, target, v.haulT ?? 0, v.fuel, docked);
        if (far?.stops.length) {
          if (far.first > v.fuel) {
            v.resume = t;
            v.task = { kind: 'refuel', dock: here };
            v.legs = far.stops;
            continue;
          }
          const next = far.stops[0]!;
          vlog(v).trips++;
          v.resume = t;
          v.task = { kind: 'refuel', dock: next[0] };
          v.legs = far.stops;
          v.why = `duraklı yol: ${legsText(far.stops, s.carrier === 'battery' ? 'kWh' : 'kg')}`.slice(0, 160);
          warn(u, null, events);
          goTo(state, u, next[0]);
          continue;
        }
        // Goods aboard and no way on from this depot now (one ahead ran dry, was lost): a day of waiting in the dock, then they go down here.
        if (docked && v.haulT && (s.fuelCap - v.fuel < (s.carrier === 'battery' ? 1 : 1000) || fuelEmptyStock(col, s, grid, depotTiles(body, u.owner, v, here)))) {
          if (v.haulAt === undefined || v.haulAt <= state.tick - 1440) v.haulAt = state.tick + 1440;
          if (state.tick < v.haulAt) {
            warn(u, 'sonraki ikmal durağında yakıt yok veya yol kapandı: limanda bekliyor', events);
            v.why = `yeni durak aranıyor; ${Math.ceil((v.haulAt - state.tick) / 60)} saat sonra yük bu depoya iner`;
            continue;
          }
        }
      }
      // F6.3-CLOSE-06: already docked with a full tank, refuelling cannot help: a direct move beyond the
      // range used to alternate move/refuel every hour without a word. Stop with the reason instead.
      if (docked && s.fuelCap - v.fuel < (s.carrier === 'battery' ? 1 : 1000) && t.kind !== 'explore') {
        if (t.kind === 'haul') unhand(state, col, u.id);
        warn(u, `hedef menzil dışında: ${chk.reason ?? 'yakıt/menzil yetersiz'}`, events);
        v.why = rangeAdvice(state, u)?.text ?? chk.reason ?? 'menzil yetersiz';
        v.task = { kind: 'idle' };
        continue;
      }
      divertToDock(state, u, events);
      continue;
    }
    warn(u, null, events);
    delete v.why;
    delete v.legs;
    goTo(state, u, target);
  }
}

/** Pace of a vehicle where it is, with what it carries. */
export const setPace = (body: Body, u: Unit): void => void (u.speed = vehicleSpeed(body, u.vehicle!.look.cls, figuresOf(body, u.vehicle!).speedKmh));
/** What is left of a load goes back where it came from: whole tonnes and the loose rest; cells into its own battery first. */
function unload(st: PoliticalState, col: Colony, body: Body, u: Unit, s: VehicleStats, here: number): void {
  const v = u.vehicle!;
  const c = v.cargo!;
  if (c.kind === 'battery') {
    const k = s.carrier === 'battery' ? Math.min(c.n, s.fuelCap - v.fuel) : 0;
    v.fuel += k;
    c.n -= k;
  } else {
    const store = tileStore(st, body, col, depotTiles(body, u.owner, v, here)[0] ?? here);
    const all = (store.loose?.[c.kind] ?? 0) + c.n;
    if (c.kind === 'solvent') col.liquid += Math.floor(all / 1000);
    else {
      put(col, store, c.kind, Math.floor(all / 1000));
      book(col, 'dock', [[c.kind, Math.floor(all / 1000)]]);
    }
    setLoose(store, c.kind, all % 1000);
    c.n = 0;
  }
  if (c.n <= 0) delete v.cargo;
  setPace(body, u);
}
/** The most a vehicle takes aboard for a way (kg): its hold, less what it cannot bring there and come home from on one tank, or not lift over the ground between. */
export function mostLoad(body: Body, v: VehicleData, from: number, to: number): number {
  const cap = figuresOf(body, v).cargoT * 1000;
  const empty = statsOn(v.look, body);
  for (let n = cap; n > 0; n -= cap > 5000 ? 1000 : 500) {
    const laden = { ...v, cargo: { kind: 'fuel' as const, n } };
    const pass = classPass(body, laden);
    const r = pass(from) ? route(body.sectors.length, from, to, pass) : null;
    if (r && Math.ceil(((fuelFor(body, tripBurn(figuresOf(body, laden)), r.dist) + fuelFor(body, tripBurn(empty), r.dist)) * SAFETY_PERMILLE) / 1000) + 2 * empty.climb <= empty.fuelCap) return n;
  }
  return 0;
}
/** Whether a vehicle stands in the field without the fuel for a day's work, so that a load helps it. */
export const wantsSupply = (state: GameState, u: Unit): boolean => {
  const v = u.vehicle;
  const body = findBody(state, u.bodyId);
  if (!v?.look || !body || u.status === 'moving' || u.layer === 'atmosphere' || v.retrofit) return false;
  const s = figuresOf(body, v);
  return !!s.carrier && v.fuel * 2 < s.fuelCap && !isDocked(state, u);
};
/**
 * ARAÇ-TASARIM-3: one hour of a supply run. At a dock the load is taken out of the real stock (cells: out of the grid's
 * batteries), it weighs on the way, and the tank of the vehicle that waits takes it over; the rest comes back. Returns the
 * sector to go to, or null when nothing is to be driven this hour.
 */
function supplyHour(state: GameState, st: PoliticalState, col: Colony | undefined, body: Body, u: Unit, s: VehicleStats, docked: boolean, here: number, grid: GridComponent | undefined, events: TickEvent[]): number | null {
  const v = u.vehicle!;
  const to = v.task.kind === 'supply' ? state.units.find((x) => x.id === (v.task as { to: Id }).to && x.owner === u.owner && x.bodyId === u.bodyId) : undefined;
  const w = to?.vehicle;
  const home = (): number | null => {
    v.task = { kind: 'return' };
    return docks(body, u.owner, v, here)[0]?.sector ?? null;
  };
  if (!to || !w || to.id === u.id || !wantsSupply(state, to)) return home();
  const f = figuresOf(body, w);
  const at = sectorOf(to.angle, body.sectors.length);
  if (v.cargo && v.cargo.kind !== f.carrier) return home();
  if (v.cargo && here === at) {
    const pour = Math.min(v.cargo.n, f.fuelCap - w.fuel);
    w.fuel += pour;
    v.cargo.n -= pour;
    if (v.cargo.n <= 0) delete v.cargo;
    setPace(body, u);
    delete w.rescue;
    if (to.status === 'stalled') {
      to.status = 'idle';
      to.stallReason = null;
      if (w.resume) {
        w.task = w.resume;
        delete w.resume;
      }
    }
    warn(to, null, events);
    return home();
  }
  if (!docked || !col) return v.cargo ? at : home() ?? null;
  const want = Math.min(f.fuelCap - w.fuel, mostLoad(body, v, here, at));
  const have = v.cargo?.n ?? 0;
  if (have < want) {
    let got: number;
    if (f.carrier === 'battery') {
      // Out of the batteries, then as any dock charges: the share booked for it, and what the grid served nobody with.
      got = drawCharge(col, grid, want - have);
      if (grid) {
        const share = Math.min(DOCK_CHARGE_KW, want - have - got, grid.dockKw);
        grid.dockKw -= share;
        const free = Math.min(DOCK_CHARGE_KW - share, want - have - got - share, surplus(grid));
        grid.servedKw += free;
        grid.spareKw -= free;
        got += share + free;
      }
    }
    else {
      const t = Math.floor((want - have) / 1000);
      if (f.carrier === 'solvent') {
        const n = Math.max(0, Math.min(t, col.liquid - colonyFlows(state, st, col).liquidUse * SOLVENT_KEEP_H));
        col.liquid -= n;
        got = n * 1000;
      } else {
        const n = useDock(col, depotTiles(body, u.owner, v, here), f.carrier!, t);
        if (n < t) askAt(st, body, col, depotTiles(body, u.owner, v, here)[0] ?? here, f.carrier!, t - n);
        got = n * 1000;
      }
    }
    if (got > 0) {
      v.cargo = { kind: f.carrier!, n: have + got };
      setPace(body, u);
      // Cells are filled as fast as the grid gives: another hour while it still does.
      if (f.carrier === 'battery' && have + got < want) return null;
    } else if (!have) {
      warn(u, `ikmal yükü yok: depoda ${CARRIER_LABEL[f.carrier!]} yetersiz`, events);
      return null;
    }
  }
  return at;
}

/** F6.3-02: crews walk at most this many depot ranges to a stranded vehicle (the depot service range). */
export const RESCUE_RANGE_FACTOR = 1;
/**
 * F6.3-02 stranded-vehicle rescue: a vehicle out of fuel away from a dock calls the nearest depot;
 * if a crew can walk there within the depot's service range, it sets out with fuel reserved
 * from the colony's real stock (battery: charge from the depot grid's batteries), enough to reach
 * the nearest dock with the safety margin; on arrival the vehicle is refuelled and heads to the dock.
 * No teleport, no free fuel: out of range or without stock the vehicle keeps waiting with an explicit call.
 * Returns true when the vehicle is busy with a rescue this hour.
 */
function rescueHour(state: GameState, st: PoliticalState, col: Colony, u: Unit, s: VehicleStats, docked: boolean, grid: GridResult | undefined, events: TickEvent[]): boolean {
  const v = u.vehicle!;
  const body = findBody(state, u.bodyId)!;
  const n = body.sectors.length;
  const here = sectorOf(u.angle, n);
  if (v.rescue) {
    if (state.tick < v.rescue.at) return true;
    v.fuel = Math.min(s.fuelCap, v.fuel + v.rescue.fuel);
    delete v.rescue;
    const d = docks(body, u.owner, v, here)[0];
    // LOJİSTİK-1: what a poor depot could spare was not all it needs: it stands until the next trip of the crew.
    if (d && fuelFor(body, s.burn100, d.dist) > v.fuel) return true;
    u.status = 'idle';
    u.stallReason = null;
    if (d && d.sector !== here) {
      if (v.task.kind !== 'refuel' && v.task.kind !== 'idle') v.resume = v.task;
      v.task = { kind: 'refuel', dock: d.sector };
      vlog(v).trips++;
      goTo(state, u, d.sector);
    }
    warn(u, null, events);
    return true;
  }
  if (docked || u.status !== 'stalled' || u.stallReason !== 'yakıt bitti' || !s.carrier) return false;
  const d = docks(body, u.owner, v, here)[0];
  const svc = depotOptions(body, u.owner, here, crewPass(state, u.owner, body))[0];
  if (!d || !svc || svc.dist > svc.range * RESCUE_RANGE_FACTOR) {
    warn(u, 'kurtarma çağrısı: araç depo hizmet menzili dışında mahsur (yakına ileri depo veya ikmal aracı gerekir)', events);
    return false;
  }
  const need = Math.min(s.fuelCap, Math.max(1, Math.ceil((fuelFor(body, s.burn100, d.dist + 1) * SAFETY_PERMILLE) / 1000)) - v.fuel);
  if (need <= 0) return false;
  let got = 0;
  if (s.carrier === 'battery') {
    const c = dockGrid(body, u.owner, v, svc.sector, grid);
    const avail = c ? Math.min(c.dischargeLeftKw, c.chargeKeys.reduce((a, k) => a + Math.max(0, Math.floor(col.charge[k] ?? 0)), 0)) : 0;
    // A depot that never holds it all at once sends what it has, trip by trip, instead of leaving the vehicle there for good.
    if (avail >= Math.min(need, Math.ceil(s.fuelCap / 10))) got = drawCharge(col, c, Math.min(avail, need));
  }
  else {
    const t = Math.ceil(need / 1000);
    if (s.carrier === 'solvent') {
      const keep = colonyFlows(state, st, col).liquidUse * SOLVENT_KEEP_H;
      if (col.liquid - keep >= t) {
        col.liquid -= t;
        got = t * 1000;
      }
    } else if (lies(col, svc.sector, s.carrier) >= t) {
      got = useAt(col, svc.sector, s.carrier, t) * 1000;
      book(col, 'dock', [[s.carrier, t]], -1);
    }
    else askAt(st, body, col, svc.sector, s.carrier, t);
  }
  if (!got || (got < need && s.carrier !== 'battery')) {
    warn(u, `kurtarma çağrısı: depo s${svc.sector} stokunda yeterli ${CARRIER_LABEL[s.carrier]} yok`, events);
    return false;
  }
  v.rescue = { at: state.tick + Math.max(DEPOT_TRAVEL_TICKS_V, svc.travelTicks), fuel: got };
  warn(u, `kurtarma ekibi yolda: depo s${svc.sector} (~${Math.ceil(Math.max(DEPOT_TRAVEL_TICKS_V, svc.travelTicks) / 60)} sa)`, events);
  return true;
}
const DEPOT_TRAVEL_TICKS_V = 60;
function fuelEmptyStock(col: Colony | undefined, s: VehicleStats, grid: GridComponent | undefined, tiles: readonly number[]): boolean {
  if (!col || !s.carrier) return true;
  if (s.carrier === 'battery') return dockCharge(col, grid) <= 0 && surplus(grid) <= 0;
  if (s.carrier === 'solvent') return col.liquid <= 0;
  return tiles.every((i) => lies(col, i, s.carrier as Material) <= 0);
}
/** The depot tiles a vehicle at this place is docked at (a shore dock belongs to the depot beside it). */
export const depotTiles = (body: Body, owner: Id, w: Way, here: number): number[] => {
  const cls = short(w);
  return depotSectors(body, owner).filter((d) => dockSpot(body, cls, d) === here).sort((a, b) => Number(b === here) - Number(a === here));
};
function useDock(col: Colony, tiles: readonly number[], m: Material, t: number): number {
  let got = 0;
  for (const i of tiles) if (got < t) got += useAt(col, i, m, t - got);
  book(col, 'dock', [[m, got]], -1);
  return got;
}
function setLoose(s: Store, k: string, kg: number): void {
  if (kg > 0) (s.loose ??= {})[k] = kg;
  else if (s.loose) {
    delete s.loose[k];
    if (!Object.keys(s.loose).length) delete s.loose;
  }
}
/** Hours of work a laboratory asks carbon for ahead. */
const LAB_AHEAD_H = 24;
/** Charging power of a dock from the grid's unused generation (kW per vehicle). */
export const DOCK_CHARGE_KW = 50;
/** LOJİSTİK-1: the ramp a carrier is loaded at gives it more, but only out of what the grid has left over: what is booked for it stays the share above. */
export const RAMP_CHARGE_KW = 200;
/** Life-safety reserve of the solvent a vehicle may not take (one day of use; F4.1-03 rule). */
const SOLVENT_KEEP_H = 24;
/** Refuel, recharge, feed and repair a docked vehicle from the colony's physical stock. */
export function dockService(state: GameState, col: Colony, u: Unit, s: VehicleStats, grid?: GridComponent): boolean {
  const v = u.vehicle!;
  const body = findBody(state, u.bodyId)!;
  const st = state.states.find((x) => x.id === u.owner)!;
  // LOJİSTİK-1: a dock gives what lies in the stores of its own depots, and asks for what it lacks.
  const tiles = depotTiles(body, u.owner, v, sectorOf(u.angle, body.sectors.length));
  const dock = tiles[0] ?? sectorOf(u.angle, body.sectors.length);
  const before = v.fuel + v.power;
  const missing = s.fuelCap - v.fuel;
  if (s.carrier === 'battery') {
    const got = drawCharge(col, grid, missing + Math.max(0, AUX_POWER_KWH - v.power));
    const toFuel = Math.min(got, s.fuelCap - v.fuel);
    v.fuel += toFuel;
    v.power = Math.min(AUX_POWER_KWH, v.power + got - toFuel);
  } else {
    // F6.3-CLOSE-02: a partial top-up opens a whole tonne of the stock; the rest of it stays in the
    // colony's loose buffer for the next vehicle (a tank short of less than a tonne used to stay short
    // for good: a 1 t tank at 829 kg never left for a 5-sector hop).
    if (s.carrier && missing > 0) {
      const store = storesAt(col, dock).find((x) => x.loose?.[s.carrier!]) ?? tileStore(st, body, col, dock);
      let have = store.loose?.[s.carrier] ?? 0;
      if (have < missing) {
        let t = Math.ceil((missing - have) / 1000);
        if (s.carrier === 'solvent') {
          const keep = colonyFlows(state, st, col).liquidUse * SOLVENT_KEEP_H;
          t = Math.max(0, Math.min(t, col.liquid - keep));
          col.liquid -= t;
        } else {
          // LOJİSTİK-1.1: what is set aside here for a vehicle on its way is not for whoever stands here first.
          const lie = tiles.reduce((a, i) => a + lies(col, i, s.carrier as Material), 0);
          t = useDock(col, tiles, s.carrier, Math.min(t, Math.max(0, lie - Math.ceil(heldAt(state, u.owner, body, dockSpot(body, v, dock) ?? dock, u.id) / 1000))));
        }
        have += t * 1000;
      }
      const pour = Math.min(missing, have);
      v.fuel += pour;
      have -= pour;
      setLoose(store, s.carrier, have);
    }
    // A tank's worth stays at the dock while vehicles stand there, so that the next one need not wait for the carriers.
    if (s.carrier && s.carrier !== 'solvent') askAt(st, body, col, dock, s.carrier, Math.ceil(s.fuelCap / 1000));
    // Auxiliary power from the dock grid's batteries.
    v.power += drawCharge(col, grid, AUX_POWER_KWH - v.power);
  }
  // Then the dock's grid: the share booked for vehicles with a task, then generation not served this hour (booked as
  // served: no kWh twice).
  const want = chargeWant(v, s);
  const booked = v.task.kind === 'refuel' ? Math.min(want, DOCK_CHARGE_KW, grid?.dockKw ?? 0) : 0;
  if (booked > 0) grid!.dockKw -= booked;
  const free = Math.min(want - booked, surplus(grid));
  if (free > 0) {
    grid!.servedKw += free;
    grid!.spareKw -= free;
  }
  const got = booked + free;
  if (got > 0) {
    const aux = Math.min(got, Math.max(0, AUX_POWER_KWH - v.power));
    v.power += aux;
    if (s.carrier === 'battery') v.fuel += got - aux;
  }
  // Organic feed: one tonne of biomass for each 100 hours missing.
  // LOJİSTİK-1.1: a hungry one is fed although not all of a tonne fits: with 120 h of reserve it turned back for the dock below 30 h
  // and was given nothing before 20 h, and went to and fro between.
  if (s.lifeCap > 0 && (s.lifeCap - v.life >= LIFE_HOURS_PER_T || hungry(v, s))) {
    const want = Math.max(1, Math.floor((s.lifeCap - v.life) / LIFE_HOURS_PER_T));
    const t = useDock(col, tiles, 'biomass', want);
    if (t < want) askAt(st, body, col, dock, 'biomass', want - t);
    v.life = Math.min(s.lifeCap, v.life + t * LIFE_HOURS_PER_T);
  }
  // Mechanical repair: one component per 50 permille.
  if (v.look.style === 'mechanical' && v.condition <= 950) {
    if (useDock(col, tiles, 'components', 1)) v.condition = Math.min(1000, v.condition + 50);
    if (v.condition <= 950) askAt(st, body, col, dock, 'components', Math.floor((1000 - v.condition) / 50));
  }
  return v.fuel + v.power > before;
}
// ---------------------------------------------------------------- commands

export type VehicleCommand =
  | { type: 'vehicle'; op: 'design'; bp?: Id; name: string; cls: VehicleClass; role: VehicleRole; parts: VehicleParts; mats?: VehicleMats; place?: VehiclePlaces; forms?: VehicleForms; pieces?: DesignPiece[]; tpl?: string; /** Keep it although it cannot be built yet. */ draft?: true }
  | { type: 'vehicle'; op: 'rename'; bp: Id; name: string }
  | { type: 'vehicle'; op: 'produce'; bodyId: Id; bp: Id; count?: number }
  | { type: 'vehicle'; op: 'cancel'; bodyId: Id; orderId: Id }
  | { type: 'vehicle'; op: 'retrofit'; unitId: Id }
  | { type: 'vehicle'; op: 'order'; unitIds: Id[]; task: 'move' | 'stop' | 'return' | 'patrol' | 'explore' | 'refuel' | 'supply'; /** Supply: the own vehicle to bring fuel to. */ target?: Id; sector?: number; sector2?: number; survey?: boolean }
  | { type: 'vehicle'; op: 'group'; action: 'create' | 'add' | 'remove' | 'rename' | 'disband'; groupId?: Id; unitIds?: Id[]; name?: string };

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nameOk = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 40;
/** Structural validation (no state). */
export function vehicleShape(c: Record<string, unknown>): string | null {
  switch (c.op) {
    case 'design':
      if (c.bp !== undefined && !isInt(c.bp)) return 'vehicle.bp must be an integer';
      if (!nameOk(c.name)) return 'vehicle.name must be 1-40 characters';
      if (!['land', 'sea', 'sub', 'air', 'space'].includes(c.cls as string)) return 'vehicle.cls unknown';
      if (!['scout', 'transport'].includes(c.role as string)) return 'vehicle.role unknown';
      if (!isObj(c.parts) || !Object.entries(c.parts).every(([k, v]) => (VEHICLE_SLOTS as readonly string[]).includes(k) && typeof v === 'string')) return 'vehicle.parts must map slots to part ids';
      if (c.tpl !== undefined && !(TEMPLATE_IDS as readonly unknown[]).includes(c.tpl)) return 'vehicle.tpl unknown';
      if (c.draft !== undefined && c.draft !== true) return 'vehicle.draft is true or absent';
      return extrasShape(null, c.mats, c.place) ?? fitShape(null, c.pieces, isObj(c.forms) && !Object.keys(c.forms).length ? undefined : c.forms);
    case 'rename':
      return isInt(c.bp) && nameOk(c.name) ? null : 'vehicle.rename needs bp and a 1-40 character name';
    case 'produce':
      if (!isInt(c.bodyId) || !isInt(c.bp)) return 'vehicle.produce needs bodyId and bp';
      if (c.count !== undefined && (!isInt(c.count) || (c.count as number) < 1 || (c.count as number) > 10)) return 'vehicle.count must be 1-10';
      return null;
    case 'cancel':
      return isInt(c.bodyId) && isInt(c.orderId) ? null : 'vehicle.cancel needs bodyId and orderId';
    case 'retrofit':
      return isInt(c.unitId) ? null : 'vehicle.retrofit needs unitId';
    case 'order':
      if (!Array.isArray(c.unitIds) || !c.unitIds.length || c.unitIds.length > 64 || !c.unitIds.every(isInt)) return 'vehicle.unitIds must list 1-64 unit ids';
      if (!['move', 'stop', 'return', 'patrol', 'explore', 'refuel', 'supply'].includes(c.task as string)) return 'vehicle.task unknown';
      if (c.task === 'supply' && !isInt(c.target)) return 'vehicle.target must be a unit id';
      if ((c.task === 'move' || c.task === 'patrol') && !isInt(c.sector)) return 'vehicle.sector must be an integer';
      if (c.task === 'patrol' && !isInt(c.sector2)) return 'vehicle.sector2 must be an integer';
      if (c.survey !== undefined && typeof c.survey !== 'boolean') return 'vehicle.survey must be boolean';
      return null;
    case 'group':
      if (!['create', 'add', 'remove', 'rename', 'disband'].includes(c.action as string)) return 'vehicle.group action unknown';
      if (c.groupId !== undefined && !isInt(c.groupId)) return 'vehicle.groupId must be an integer';
      if (c.unitIds !== undefined && (!Array.isArray(c.unitIds) || c.unitIds.length > 64 || !c.unitIds.every(isInt))) return 'vehicle.unitIds must list unit ids';
      if (c.name !== undefined && !nameOk(c.name)) return 'vehicle.name must be 1-40 characters';
      return null;
    default:
      return 'vehicle.op unknown';
  }
}

function ownVehicle(state: GameState, issuer: Id, id: Id): Unit | string {
  const u = state.units.find((x) => x.id === id);
  if (!u || u.kind !== 'vehicle' || !u.vehicle) return `araç ${id} yok`;
  if (u.owner !== issuer) return `araç ${id} sizin değil`;
  return u;
}
/** State validation (the same rules the UI shows); null = valid. */
export function vehicleCheck(state: GameState, issuer: Id, cmd: VehicleCommand): string | null {
  const st = state.states.find((x) => x.id === issuer);
  if (!st?.life) return 'araçlar yalnız tür dünyalarında';
  const book = st.vehicles;
  switch (cmd.op) {
    case 'design': {
      if (cmd.bp !== undefined && !latest(book ?? newBook(styleOf(st)), cmd.bp)) return `tasarım ${cmd.bp} yok`;
      const issues = designIssues(state, st, cmd.cls, styleOf(st), cmd.parts, cmd.mats, cmd.place, cmd.pieces);
      if (issues.length && !cmd.draft) return issues[0]!;
      if (issues.length) {
        // A draft is kept with everything that is wrong about it, but it has to be made of known things and of one family.
        if (Object.entries(cmd.parts).some(([k, id]) => id && PART.get(id)?.slot !== k)) return 'taslak: bilinmeyen parça veya yuva';
        if (extrasShape(styleOf(st), cmd.mats, cmd.place) || fitShape(styleOf(st), cmd.pieces, undefined)) return 'taslak: malzeme veya yerleşim geçersiz';
        if ([...Object.values(cmd.parts), ...(cmd.pieces ?? []).map((x) => x.part)].some((id) => (PART.get(id)?.style ?? ORNAMENT.get(id)?.style ?? styleOf(st)) !== styleOf(st))) return `taslak: parça üretim tarzınıza ait değil`;
        const prev = cmd.bp !== undefined ? latest(book ?? newBook(styleOf(st)), cmd.bp) : undefined;
        if (prev && !designIssues(state, st, prev.cls, prev.style, prev.parts, prev.mats, prev.place, prev.pieces).length) return 'üretilebilir bir tasarımın üstüne taslak yazılamaz: yeni tasarım olarak kaydedin';
      }
      const clash = allDesigns(book).find((b) => b.name.trim().toLowerCase() === cmd.name.trim().toLowerCase() && b.id !== cmd.bp);
      return clash ? `bu ad zaten kullanılıyor: ${clash.name}` : null;
    }
    case 'rename': {
      if (!latest(book ?? newBook('mechanical'), cmd.bp)) return `tasarım ${cmd.bp} yok`;
      const clash = allDesigns(book).find((b) => b.name.trim().toLowerCase() === cmd.name.trim().toLowerCase() && b.id !== cmd.bp);
      return clash ? `bu ad zaten kullanılıyor: ${clash.name}` : null;
    }
    case 'produce': {
      const col = colonyOf(st, cmd.bodyId);
      if (!col) return 'bu gövdede koloniniz yok';
      const bp = book && latest(book, cmd.bp);
      if (!bp) return `tasarım ${cmd.bp} yok`;
      const block = produceBlock(state, st, col, bp);
      if (block) return block;
      const s = designStats(bp);
      const k = cmd.count ?? 1;
      if ((col.vehicleOrders?.length ?? 0) + k > VEHICLE_QUEUE_MAX) return `üretim kuyruğu dolu (en çok ${VEHICLE_QUEUE_MAX} emir)`;
      const short = (Object.entries(s.cost) as [keyof MaterialMap, number][]).find(([m, v]) => (col.stock[m] ?? 0) < v * k);
      return short ? `malzeme yetersiz (${k} araç): ${lowMat(short[0])} ${col.stock[short[0]] ?? 0}/${short[1] * k}` : null;
    }
    case 'cancel': {
      const col = colonyOf(st, cmd.bodyId);
      return col?.vehicleOrders?.some((o) => o.id === cmd.orderId) ? null : `üretim emri ${cmd.orderId} yok`;
    }
    case 'retrofit': {
      const u = ownVehicle(state, issuer, cmd.unitId);
      if (typeof u === 'string') return u;
      const v = u.vehicle!;
      const bp = book && latest(book, v.bp);
      if (!bp || bp.rev === v.rev) return 'güncel revizyon zaten takılı';
      if (v.retrofit) return 'güncelleme sürüyor';
      if (v.haulT) return 'araçta yük var: önce indirilsin';
      const body = findBody(state, u.bodyId)!;
      const col = colonyOf(st, body.id);
      if (!col) return 'bu gövdede koloniniz yok';
      const here = sectorOf(u.angle, body.sectors.length);
      if (u.status === 'moving' || !facilities(body, st.id, bp.style, asLook(bp)).some((f) => spawnSector(body, asLook(bp), f) === here)) return `araç bir ${bp.style === 'mechanical' ? 'atölyede' : 'biyolaboratuvarda'} (veya yanındaki limanda) beklemeli`;
      const issues = designIssues(state, st, bp.cls, bp.style, bp.parts, bp.mats, bp.place, bp.pieces);
      if (issues.length) return issues[0]!;
      const f = bp.cls === 'air' ? designOn(bp, body).flight : null;
      if (f && !f.ok) return `uçuşa uygun değil: ${f.why}`;
      const rc = retrofitCost(v.look, bp);
      const short = (Object.entries(rc.cost) as [keyof MaterialMap, number][]).find(([m, q]) => (col.stock[m] ?? 0) < q);
      return short ? `malzeme yetersiz: ${lowMat(short[0])} ${col.stock[short[0]] ?? 0}/${short[1]}` : null;
    }
    case 'order': {
      for (const id of cmd.unitIds) {
        const u = ownVehicle(state, issuer, id);
        if (typeof u === 'string') return u;
        if (u.vehicle!.retrofit) return `araç ${id} güncelleniyor`;
        const body = findBody(state, u.bodyId)!;
        const n = body.sectors.length;
        if ((cmd.task === 'move' || cmd.task === 'patrol') && (cmd.sector! < 0 || cmd.sector! >= n || (cmd.sector2 !== undefined && (cmd.sector2 < 0 || cmd.sector2 >= n)))) return 'hedef sektör yok';
        const pass = classPass(body, u.vehicle!);
        const here = sectorOf(u.angle, n);
        if (cmd.task === 'move' || cmd.task === 'patrol') {
          for (const t of [cmd.sector!, ...(cmd.task === 'patrol' ? [cmd.sector2!] : [])]) if (!route(n, here, t, pass)) return `araç ${id}: ${CLASS_LABEL[u.vehicle!.look.cls]} hedefe geçemez (ortam uyumsuz)`;
        }
        if ((cmd.task === 'return' || cmd.task === 'refuel') && !docks(body, issuer, u.vehicle!, here).length) return `araç ${id}: ulaşılabilir liman yok`;
        if (cmd.task === 'supply') {
          const to = ownVehicle(state, issuer, cmd.target!);
          if (typeof to === 'string') return to;
          const v = u.vehicle!;
          const s = figuresOf(body, v);
          if (to.id === id || !s.holdT) return `araç ${id}: yük taşıyamaz (yük bölmeli tasarım gerekir)`;
          if (to.bodyId !== u.bodyId || !wantsSupply(state, to)) return `araç ${to.id} sahada ikmal beklemiyor`;
          const at = sectorOf(to.angle, n);
          if (craftIn(v) && !landable(body, v.look, at, issuer)) return `araç ${id}: hedefte iniş yeri yok`;
          if (!route(n, here, at, pass)) return `araç ${id}: ${CLASS_LABEL[v.look.cls]} hedefe geçemez (ortam uyumsuz)`;
          if (!docks(body, issuer, v, here).length) return `araç ${id}: ulaşılabilir liman yok`;
          if (mostLoad(body, v, docks(body, issuer, v, here)[0]!.sector, at) < 500) return `araç ${id}: yükle oraya gidip dönemez (menzil veya kaldırma yetmiyor)`;
        }
        if (cmd.task === 'explore' && !st.known) return 'bu dünyada keşif sisi yok';
      }
      return null;
    }
    case 'group': {
      const g = cmd.groupId !== undefined ? book?.groups.find((x) => x.id === cmd.groupId) : undefined;
      if (cmd.action !== 'create' && !g) return `grup ${cmd.groupId} yok`;
      if (cmd.action === 'create' || cmd.action === 'add') {
        const ids = cmd.unitIds ?? [];
        if (!ids.length) return 'gruba eklenecek araç yok';
        let cls: VehicleClass | null = g?.cls ?? null;
        for (const id of ids) {
          const u = ownVehicle(state, issuer, id);
          if (typeof u === 'string') return u;
          if (cls && u.vehicle!.look.cls !== cls) return `fiziksel grup tek sınıf: ${CLASS_LABEL[u.vehicle!.look.cls]} ≠ ${CLASS_LABEL[cls]}`;
          cls = u.vehicle!.look.cls;
        }
      }
      if (cmd.action === 'rename' && !cmd.name) return 'yeni ad gerekli';
      return null;
    }
  }
}

/** Apply a validated vehicle command. */
export function applyVehicle(state: GameState, issuer: Id, cmd: VehicleCommand): void {
  const st = state.states.find((x) => x.id === issuer)!;
  st.vehicles ??= newBook('mechanical');
  const book = st.vehicles;
  switch (cmd.op) {
    case 'design': {
      const prev = cmd.bp !== undefined ? latest(book, cmd.bp) : undefined;
      const id = prev?.id ?? book.nextId++;
      const parts: VehicleParts = {};
      for (const slot of VEHICLE_SLOTS) if (cmd.parts[slot]) parts[slot] = cmd.parts[slot];
      book.blueprints.push(newDesign(state, st, { id, rev: (prev?.rev ?? 0) + 1, name: cmd.name.trim(), cls: cmd.cls, role: cmd.role, parts, seed: prev?.seed, ...(cmd.mats ? { mats: cmd.mats } : {}), ...(cmd.place ? { place: cmd.place } : {}), ...(cmd.forms ? { forms: cmd.forms } : {}), ...(cmd.pieces ? { pieces: cmd.pieces } : {}), ...(cmd.tpl ? { tpl: cmd.tpl } : {}) }));
      return;
    }
    case 'rename':
      for (const b of book.blueprints) if (b.id === cmd.bp) b.name = cmd.name.trim();
      return;
    case 'produce': {
      const col = colonyOf(st, cmd.bodyId)!;
      const body = findBody(state, cmd.bodyId)!;
      const bp = latest(book, cmd.bp)!;
      for (let k = 0; k < (cmd.count ?? 1); k++) placeVehicle(state, st, col, body, bp);
      return;
    }
    case 'cancel': {
      const col = colonyOf(st, cmd.bodyId)!;
      const o = col.vehicleOrders!.find((x) => x.id === cmd.orderId)!;
      refundVehicle(state, st, findBody(state, cmd.bodyId)!, col, o, Math.floor(((o.work - o.done) * 1000) / Math.max(1, o.work)));
      col.vehicleOrders!.splice(col.vehicleOrders!.indexOf(o), 1);
      if (o.kind === 'retrofit') {
        const u = state.units.find((x) => x.id === o.unitId);
        if (u?.vehicle) delete u.vehicle.retrofit;
      }
      return;
    }
    case 'retrofit': {
      const u = state.units.find((x) => x.id === cmd.unitId)!;
      const v = u.vehicle!;
      const bp = latest(book, v.bp)!;
      const body = findBody(state, u.bodyId)!;
      const col = colonyOf(st, body.id)!;
      const here = sectorOf(u.angle, body.sectors.length);
      const sector = facilities(body, issuer, bp.style, asLook(bp)).find((f) => spawnSector(body, asLook(bp), f) === here)!;
      const rc = retrofitCost(v.look, bp);
      const id = book.nextId++;
      const q = qualityMix(setAside(state, st, body, col, sector, rc.cost, { vo: id }, SITE_PRIO, true)!.lot, rc.cost);
      col.vehicleOrders ??= [];
      col.vehicleOrders.push({ id, kind: 'retrofit', bp: bp.id, rev: bp.rev, sector, work: rc.work, done: 0, cost: rc.cost, q, fig: FIGURES, unitId: u.id });
      v.retrofit = true;
      unhand(state, col, u.id);
      if (v.task.kind === 'haul') v.task = { kind: 'idle' };
      u.status = 'idle';
      u.targetAngle = null;
      return;
    }
    case 'order': {
      for (const id of cmd.unitIds) {
        const u = state.units.find((x) => x.id === id)!;
        const v = u.vehicle!;
        const body = findBody(state, u.bodyId)!;
        const here = sectorOf(u.angle, body.sectors.length);
        delete v.resume;
        delete v.run;
        // Goods it has not fetched yet are free for others; one that is stopped stays the player's until it is freed.
        unhand(state, colonyOf(st, body.id), u.id);
        if (cmd.task === 'stop' && statsOf(v.look).holdT > 0) v.lock = true;
        delete u.surveyAt;
        delete u.surveyDeep;
        u.surveyEnd = -1;
        if (u.status === 'stalled' && u.stallReason !== 'yakıt bitti') u.status = 'idle';
        let task: VehicleTask;
        switch (cmd.task) {
          case 'move':
            task = { kind: 'move', sector: cmd.sector! };
            break;
          case 'patrol':
            task = { kind: 'patrol', a: cmd.sector!, b: cmd.sector2!, leg: 0 };
            break;
          case 'explore':
            task = { kind: 'explore', survey: cmd.survey ?? true };
            break;
          case 'supply':
            task = { kind: 'supply', to: cmd.target! };
            break;
          case 'return':
            task = { kind: 'return' };
            break;
          case 'refuel':
            task = { kind: 'refuel', dock: docks(body, issuer, v, here)[0]!.sector };
            break;
          default:
            task = { kind: 'idle' };
        }
        v.task = task;
        if (task.kind === 'idle' && u.status === 'moving') {
          // Stop: park where it is (parked vehicles burn nothing).
          u.status = 'idle';
          u.targetAngle = null;
        }
        if (task.kind === 'refuel') goTo(state, u, task.dock);
      }
      return;
    }
    case 'group': {
      const g = cmd.groupId !== undefined ? book.groups.find((x) => x.id === cmd.groupId) : undefined;
      const strip = (ids: readonly Id[]) => {
        for (const x of book.groups) x.members = x.members.filter((m) => !ids.includes(m));
      };
      if (cmd.action === 'create') {
        const ids = [...cmd.unitIds!].sort((a, b) => a - b);
        strip(ids);
        const u = state.units.find((x) => x.id === ids[0])!;
        book.groups.push({ id: book.nextId++, name: cmd.name?.trim() || `${CLASS_LABEL[u.vehicle!.look.cls]} filosu ${book.groups.length + 1}`, cls: u.vehicle!.look.cls, members: ids });
      } else if (cmd.action === 'add') {
        strip(cmd.unitIds!);
        g!.members = [...new Set([...g!.members, ...cmd.unitIds!])].sort((a, b) => a - b);
      } else if (cmd.action === 'remove') g!.members = g!.members.filter((m) => !(cmd.unitIds ?? []).includes(m));
      else if (cmd.action === 'rename') g!.name = cmd.name!.trim();
      if (cmd.action === 'disband' || (g && !g.members.length)) book.groups = book.groups.filter((x) => x !== g);
      return;
    }
  }
}

/** Group summary: weakest range, members short of fuel for a target (UI warnings). */
export function groupStatus(state: GameState, members: readonly Id[]): { count: number; minRangeKm: number; lowFuel: number } {
  let minRange = Infinity;
  let low = 0;
  let count = 0;
  for (const id of members) {
    const u = state.units.find((x) => x.id === id);
    if (!u?.vehicle) continue;
    count++;
    const s = statsOf(u.vehicle.look);
    const r = rangeNow(u, findBody(state, u.bodyId));
    minRange = Math.min(minRange, r);
    if (u.vehicle.fuel * 4 < s.fuelCap) low++;
  }
  return { count, minRangeKm: count ? minRange : 0, lowFuel: low };
}
/** Current range (km) of a vehicle on its remaining propulsion reserve. */
export const rangeNow = (u: Unit, body?: Body) => {
  const s = body ? figuresOf(body, u.vehicle!) : statsOf(u.vehicle!.look);
  return s.burn100 ? Math.floor((u.vehicle!.fuel * 200) / (burnNow(s, u.vehicle!.fuel) + s.burnDry)) : 0;
};
