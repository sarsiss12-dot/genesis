/**
 * Population ledger and life economy (F2.1-06; local colonies, workforce,
 * welfare, growth and crisis since F3.0-01/02/03, DEC-0027). Runs only for
 * states whose `life` is set (pregame games); classic worlds and saves made
 * before F2.1 keep `life: null` and continue exactly as before.
 *
 * - Population stays in Sector.population (single source of truth). A colony
 *   is one state's community on one body: it holds that body's food and
 *   life-liquid stocks, health, welfare and labour. Stocks never move between
 *   bodies on their own (transport is F4/F7); inside one body logistics is
 *   abstracted.
 * - Workforce = population x the life cycle's working share. Every building
 *   needs workers of one job (BUILDING_JOBS); output scales with staffing, so
 *   an empty building produces nothing. Foraging/hunting and maintenance need
 *   workers too. Allocation is automatic, priority-ordered or manual
 *   (setLabor), recomputed hourly and moved gradually (no oscillation).
 * - Health follows food/liquid shortage and climate exposure; welfare is an
 *   abstract functioning score (not human happiness) from listed factors and
 *   changes work efficiency and growth. Growth is daily, bounded by housing,
 *   food and the life cycle; fractions are carried, so small groups do not
 *   lose people to rounding.
 * - Units: 1 food = one person's daily ration; 1 liquid = one person's daily
 *   life liquid. Integers throughout (deterministic).
 * All values are game-scale assumptions pending playtests.
 */
import { bookLife, LIQUID_KG, moveSolvent, RATION_KG, solventKg, solventT } from './hold';
import { colonyRate, tileRate } from './fits';
import { canCrossBuild } from './research';
import { floraCap, isLiquidSector } from './biosphere';
import { isOcean } from './coords';
import { campsOf, needOf, openHab } from './camps';
import { designOf } from './speciesRules';
import { comfortBand, speciesEffects, type Lifecycle, type SpeciesDesign } from './species';
import { assess, habitableSector } from './environment';
import { faunaCap, floraCapEff, HABITAT_ECO, NATIVE_ECO, SPECIES_ECO, weatherAt, wildFloraCap, type Weather } from './ecology';
import { findBody } from './orbit';
import { crewShare, restPeople } from './rest';
import { yardLab } from './yard';
import { HAUL_CREW, onHand, teamsMax, teamsWanted } from './stores';
import { sectorTankNominalT, sectorTankT, tankProfile, type Fluid } from './fluids';
import type { TickEvent } from './events';
import { BUILDING_TYPES, JOBS, type Body, type BuildingType, type Colony, type GameState, type HarvestMode, type Id, type Job, type JobMap, type LaborPolicy, type PoliticalState, type Sector } from './types';

export const LIFE_PERIOD_TICKS = 60;
export const DAY_TICKS = 1440;
/** Food per farm per hour at a yield factor of 1000 (fully staffed). */
export const FARM_YIELD = 70;
/** Life liquid per pump per hour when the pump reaches the species' own solvent. */
export const PUMP_YIELD = 400;
/** Sectors a pump can channel liquid from. */
export const PUMP_REACH = 3;
/** Storage capacity in days of consumption: base + per storage building. */
export const CAP_DAYS_BASE = 2;
export const CAP_DAYS_PER_STORAGE = 2;
/** Housing capacity: people per housing building. */
export const PEOPLE_PER_HOUSING = 900;

/** Workers a building needs for full output, and their job (F3.0-02). Reservation/capacity API for F4. */
export const BUILDING_JOBS: Readonly<Record<BuildingType, readonly [Job, number]>> = {
  farm: ['food', 300],
  pump: ['food', 100],
  mine: ['mining', 200],
  workshop: ['industry', 200],
  launchpad: ['industry', 200],
  storage: ['service', 50],
  admin: ['service', 200],
  housing: ['service', 25],
  refinery: ['industry', 250],
  solar: ['service', 20],
  geothermal: ['service', 60],
  battery: ['service', 10],
  pylon: ['service', 0],
  ranch: ['food', 300],
  tank: ['service', 10],
  biolab: ['science', 100],
  techlab: ['science', 100],
  observatory: ['science', 80],
  collector: ['mining', 200],
  reactor: ['service', 120],
};
/** F4.0-06: work orders progressing at once per colony, and the crew each wants (build job). */
export const MAX_ACTIVE_ORDERS = 3;
export const ORDER_CREW = 200;
/**
 * F5.0-01 (KI-0039): work orders progressing at once grow with the colony: 3 for a small
 * colony, one more per ORDERS_PER_POP people, at most MAX_ORDER_CAP. Each order still takes a
 * real crew from the build job (no free workers): before F5.0 a 500k colony could use only
 * 600 construction workers while ~180k stood idle.
 */
export const ORDERS_PER_POP = 50_000;
export const MAX_ORDER_CAP = 12;
export function orderCap(population: number): number {
  return Math.min(MAX_ORDER_CAP, MAX_ACTIVE_ORDERS + Math.floor(Math.max(0, population) / ORDERS_PER_POP));
}
/** LOJİSTİK-1: hours ahead that a crew is called together for a site whose material is still on the road. */
export const CREW_LEAD_H = 2;
/**
 * Orders that progress this hour: the first `cap` unpaused ones (modules waiting for their hull take none). LOJİSTİK-1: one
 * whose material is still far away takes no people either: they work elsewhere until it is nearly there.
 */
export function activeOrders(col: Pick<Colony, 'orders' | 'loads'>, cap = MAX_ACTIVE_ORDERS, tick?: number): number {
  let n = 0;
  for (const o of col.orders ?? []) {
    if (o.paused || o.after !== undefined) continue;
    if (o.wait === 'mats' && tick !== undefined) {
      const way = (col.loads ?? []).filter((l) => l.order === o.id && l.step !== 'back');
      if (!way.length || way.some((l) => l.step !== 'way' || l.at === undefined || l.at - tick > CREW_LEAD_H * 60)) continue;
    }
    if (++n >= cap) break;
  }
  return n;
}
/** Foragers / hunters / fishers per sector open to wild harvest. */
export const FORAGERS_PER_SECTOR = 100;
/** Maintenance workers per building (before the species' upkeep and the world's difficulty). */
export const MAINTENANCE_PER_BUILDING = 15;
/** Repair crew per damaged sector. */
export const REPAIR_WORKERS = 300;
/** Restoration crew per sector under restoration. */
export const RESTORE_WORKERS = 400;
/** Food per permille of cover taken from wild flora / from fauna. */
export const WILD_FOOD_FLORA = 4;
export const WILD_FOOD_FAUNA = 6;
/** Crisis: hunger hours before a predator food crisis, and the cooldown between crises. */
export const CRISIS_HUNGER_HOURS = 48;
export const CRISIS_COOLDOWN_TICKS = 5 * DAY_TICKS;
export const WARN_COOLDOWN_TICKS = 2 * DAY_TICKS;

/**
 * Life-cycle rules (F3.0-03, central table). work: working share of the
 * population (permille); growth10k: best daily growth (1/10000); stress:
 * health lost to shortage and exposure (permille).
 */
export const LIFECYCLE_RULES: Readonly<Record<Lifecycle, { work: number; growth10k: number; stress: number }>> = {
  slow: { work: 650, growth10k: 15, stress: 850 },
  balanced: { work: 600, growth10k: 30, stress: 1000 },
  fast: { work: 520, growth10k: 60, stress: 1150 },
};

export const JOB_LABEL: Record<Job, string> = { food: 'Besin ve yaşam sıvısı', service: 'Enerji ve hizmet', mining: 'Maden', industry: 'Sanayi ve üretim', build: 'İnşa ve bakım', science: 'Bilim' };
/** F6.1-02: power plants: their staff belongs to the life-safety minimum (safe energy). */
export const ENERGY_BUILDINGS: ReadonlySet<BuildingType> = new Set<BuildingType>(['solar', 'geothermal', 'reactor']);
export const HARVEST_LABEL: Record<HarvestMode, string> = { sustainable: 'Sürdürülebilir', aggressive: 'Agresif', protect: 'Koruma', restore: 'Restorasyon' };

/** Automatic order: food first, then the services that keep the colony functioning, then upkeep, then industry. */
export const AUTO_ORDER: readonly Job[] = ['food', 'service', 'build', 'mining', 'industry', 'science'];
export const DEFAULT_LABOR: Readonly<LaborPolicy> = { mode: 'auto', priority: [...AUTO_ORDER], shares: { food: 500, service: 150, mining: 70, industry: 80, build: 150, science: 0 } };

export const zeroJobs = (): JobMap => ({ food: 0, service: 0, mining: 0, industry: 0, build: 0, science: 0 });

export function newColony(bodyId: Id): Colony {
  return { bodyId, food: 0, liquid: 0, health: 1000, welfare: 600, jobs: zeroJobs(), carry: 0, hunger: 0, crisisTick: -1, warnTick: -1, labor: structuredClone(DEFAULT_LABOR) as LaborPolicy, harvest: {}, ...newEconomy() };
}

/** F4.0 colony economy fields (empty stock; default targets and power order). */
export function newEconomy(): Pick<Colony, 'stock' | 'stores' | 'targets' | 'orders' | 'zones' | 'charge' | 'craft' | 'powerOrder'> {
  return { stock: {}, stores: [], targets: {}, orders: [], zones: [], charge: {}, craft: {}, powerOrder: ['mine', 'refinery', 'workshop', 'launchpad', 'lab'] };
}

export function colonyOf(st: Pick<PoliticalState, 'life'>, bodyId: Id): Colony | undefined {
  return st.life?.colonies.find((c) => c.bodyId === bodyId);
}

/** KOLONİ-1: the colony a people started from, else its largest: where it designs, researches for and sends out from. */
export function homeColony(state: Pick<GameState, 'species' | 'bodies'>, st: PoliticalState): Colony | undefined {
  const list = st.life?.colonies ?? [];
  if (list.length < 2) return list[0];
  const first = colonyOf(st, state.species[st.speciesIndex]?.homeBodyId ?? -1);
  if (first) return first;
  const crowd = (c: Colony) => findBody(state, c.bodyId)?.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0) ?? 0;
  return [...list].sort((a, b) => crowd(b) - crowd(a) || a.bodyId - b.bodyId)[0];
}

const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Cultivation yield permille of the species' chemistry (boron: only inside its comfort band). */
export function cultivationPermille(d: SpeciesDesign, tempK: number): number {
  if (d.biochem !== 'boron') return SPECIES_ECO[d.biochem].cultivation;
  const [lo, hi] = comfortBand(d);
  return tempK >= lo && tempK <= hi ? SPECIES_ECO.boron.cultivation : 850;
}

/**
 * Food yield factor (permille) of one farm in a sector, by the species' food
 * path (F3.0-04). Farms are controlled production, separate from the wild
 * ecosystem: light gardens (phototrophs; weather dims them), mineral pools
 * (chemotrophs; need iron or excavations), crop fields on fertile ground
 * (herbivores; soil-limited), husbandry fed by grazing on wild flora or
 * aquaculture in liquid (carnivores), mixed (omnivores).
 */
export function farmFactor(d: SpeciesDesign, body: Body, sec: Sector, w?: Pick<Weather, 'light' | 'tempK'>, mode: HarvestMode = 'sustainable'): number {
  const c = body.climate;
  let f: number;
  if (d.metabolism === 'phototroph') f = clamp(Math.floor(((c?.fluxPermille ?? 0) * (w?.light ?? 1000)) / 1000), 100, 1500);
  else if (d.metabolism === 'chemotroph') f = body.geology || (sec.surface.iron ?? 0) > 0 || sec.excavatedSlots > 0 ? 1000 : 850;
  else {
    const diet = d.diet ?? 'omnivore';
    const fertile = floraCapEff(body, sec);
    // Pasture: output follows the fodder the herds actually get this hour.
    const farms = sec.buildings.farm ?? 0;
    const need = farms ? Math.ceil(farms / (diet === 'carnivore' ? 4 : 6)) : 0;
    const fodder = need ? Math.floor((Math.min(need, grazePerHour(d, body, sec, mode)) * 1000) / need) : 1000;
    if (diet === 'herbivore') f = Math.min(1200, Math.floor((fertile * 3) / 2));
    else if (diet === 'carnivore') f = isLiquidSector(body, sec) ? Math.min(1000, 300 + Math.floor((faunaCap(body, sec) * 14) / 10)) : fodder;
    else f = Math.floor((Math.min(1100, Math.floor((fertile * 5) / 4)) * (700 + Math.floor((300 * fodder) / 1000))) / 1000);
  }
  return Math.floor((f * cultivationPermille(d, w?.tempK ?? c?.tempK ?? 0)) / 1000);
}

/**
 * BİLİM-2 (KI-0080): what share (permille) of a species' workforce its own food takes on a body, at the start efficiency.
 * Output and workers both scale with the people, so above 1000 a colony starves whatever it builds, and close to it nobody
 * is left for anything else. Averages over the ground the species can live on; `climate` is the one the colony starts with.
 */
export function foodLabour(d: SpeciesDesign, body: Body, climate = body.climate): number {
  const at = { ...body, climate };
  const live = body.sectors.filter((s) => habitableSector(d, body, s.elevationM));
  if (!live.length || !climate) return Number.MAX_SAFE_INTEGER;
  // The better half of the ground: settlers choose where they farm.
  const f = live.map((s) => farmFactor(d, at, { ...s, buildings: { farm: 1 }, flora: floraCap(at, s) })).sort((a, b) => b - a).slice(0, Math.ceil(live.length / 2));
  const farm = Math.floor(f.reduce((a, v) => a + v, 0) / f.length);
  const best = Math.max(1, farm, canRanch(d) ? RANCH_FACTOR : 0);
  const e = speciesEffects(d);
  const perPlant = (FARM_YIELD * 24 * best * FOOD_EFFICIENCY) / 1_000_000;
  return Math.round((e.foodNeed * BUILDING_JOBS.farm[1] * 1000) / (perPlant * LIFECYCLE_RULES[d.lifecycle].work));
}
const FOOD_EFFICIENCY = 920;
/** A start is only given to a computer state whose food takes at most this share of its workers (starts above it died out). */
export const FOOD_LABOUR_MAX = 650;

/**
 * Extra base output (farm-factor permille, before staffing and weather) of one
 * more farm in a sector. Pastures saturate: past the fodder the wild cover can
 * give, another farm adds nothing (F4.0-11 start sizing and AI placement).
 */
export function farmGain(d: SpeciesDesign, body: Body, sec: Sector): number {
  const k = sec.buildings.farm ?? 0;
  // F4.1-01: past the sustainable pasture the extra herd only eats the cover down.
  if (d.diet === 'carnivore' && k + 1 > pastureCapacity(d, body, sec)) return 0;
  const at = (n: number) => n * farmFactor(d, body, { ...sec, buildings: { ...sec.buildings, farm: n } });
  return Math.max(0, at(k + 1) - at(k));
}

/**
 * F4.1-01 closed husbandry / aquaculture (ranch): prey animals raised on feed
 * grown inside the enclosure, independent of the wild pasture. Real inputs:
 * one ground slot, food-job workers (BUILDING_JOBS), life liquid per hour
 * (RANCH_LIQUID) and heavier upkeep (RANCH_UPKEEP building-equivalents).
 * Climate-controlled: no comfort-band penalty, but weather still slows work.
 * Carrying capacity: the first RANCH_CARRY ranches of a sector yield fully,
 * the next RANCH_CARRY at half, more add nothing (diminishing returns).
 */
export const RANCH_FACTOR = 800;
export const RANCH_LIQUID = 12;
export const RANCH_UPKEEP = 3;
export const RANCH_CARRY = 24;
/** Species that can keep closed husbandry (meat eaters). */
export function canRanch(d: SpeciesDesign): boolean {
  return d.metabolism === 'heterotroph' && d.diet !== 'herbivore';
}
/** Full-yield equivalents (permille units) of k ranches in one sector. */
export function ranchUnits(k: number): number {
  const full = Math.min(k, RANCH_CARRY);
  const half = Math.min(Math.max(0, k - RANCH_CARRY), RANCH_CARRY);
  return full * 1000 + half * 500;
}
/** Extra base output (factor permille) of one more ranch in a sector. */
export function ranchGain(d: SpeciesDesign, sec: Sector): number {
  if (!canRanch(d)) return 0;
  const k = sec.buildings.ranch ?? 0;
  return Math.floor(((ranchUnits(k + 1) - ranchUnits(k)) * RANCH_FACTOR) / 1000);
}

/**
 * Pasture farms (land carnivore/omnivore husbandry) a sector feeds for good:
 * herds graze 1 flora per 4 (carnivore) or 6 (omnivore) farms an hour, and the
 * wild cover regrows NATIVE_ECO.regrowth-scaled toward its cap; at half cover
 * the regrowth matches this many farms (F4.1-01, KI-0036 root cause: the start
 * sized pastures by the untouched cover, which the herds then ate down).
 */
export function pastureCapacity(d: SpeciesDesign, body: Body, sec: Sector): number {
  const life = body.climate?.life;
  if (d.metabolism !== 'heterotroph' || d.diet === 'herbivore' || isLiquidSector(body, sec) || !life) return Number.MAX_SAFE_INTEGER;
  const wcap = wildFloraCap(body, sec, fieldsOf(d, sec));
  const rate = Math.floor((20 * NATIVE_ECO[life].regrowth) / 1000);
  const regrow = Math.floor(((wcap - Math.floor(wcap / 2)) * rate) / 1000);
  return regrow * (d.diet === 'carnivore' ? 4 : 6);
}

/** Food function of a farm/ranch in a sector, named for the species' context (F4.1-01). */
export type FoodFunction = 'wild' | 'pasture' | 'aquaculture' | 'cultivation' | 'closedHusbandry' | 'closedAquaculture';
export function foodFunction(d: SpeciesDesign, body: Body, sec: Sector, b: 'farm' | 'ranch'): FoodFunction {
  const liquid = isLiquidSector(body, sec);
  if (b === 'ranch') return liquid ? 'closedAquaculture' : 'closedHusbandry';
  if (d.metabolism === 'heterotroph' && d.diet === 'carnivore') return liquid ? 'aquaculture' : 'pasture';
  return 'cultivation';
}
export function foodBuildingName(d: SpeciesDesign, body: Body, sec: Sector, b: 'farm' | 'ranch'): string {
  const fn = foodFunction(d, body, sec, b);
  if (fn === 'closedAquaculture') return 'kapalı yetiştirme havuzu';
  if (fn === 'closedHusbandry') return 'kapalı sürü ağılı';
  if (fn === 'aquaculture') return 'açık su kafesleri';
  if (fn === 'pasture') return 'otlak sürüsü';
  if (d.metabolism === 'phototroph') return 'ışık bahçesi';
  if (d.metabolism === 'chemotroph') return 'mineral havuzu';
  return d.diet === 'herbivore' ? 'ekili tarla' : 'karma çiftlik';
}

/** Cultivated fields that take wild ground (herbivore/omnivore crops). */
export function fieldsOf(d: SpeciesDesign, sec: Sector): number {
  return d.metabolism === 'heterotroph' && d.diet !== 'carnivore' ? (sec.buildings.farm ?? 0) : 0;
}

/**
 * Flora (permille) a sector's husbandry grazes per hour (carnivore/omnivore
 * pasture on land): the herds' need, but never below 40 % of the wild cover
 * (10 % under an aggressive policy). Less fodder means less output, because
 * the pasture factor follows the remaining cover (farmFactor).
 */
export function grazePerHour(d: SpeciesDesign, body: Body, sec: Sector, mode: HarvestMode = 'sustainable'): number {
  const farms = sec.buildings.farm ?? 0;
  if (d.metabolism !== 'heterotroph' || farms === 0 || isLiquidSector(body, sec) || d.diet === 'herbivore') return 0;
  const need = Math.ceil(farms / (d.diet === 'carnivore' ? 4 : 6));
  const floor = Math.floor((wildFloraCap(body, sec, fieldsOf(d, sec)) * (mode === 'aggressive' ? 1 : 4)) / 10);
  return Math.max(0, Math.min(need, sec.flora - floor));
}

export function foodPathText(d: SpeciesDesign): string {
  if (d.metabolism === 'phototroph') return 'ışık bahçeleri: yıldız ışığıyla üretim (bulut ve fırtına düşürür)';
  if (d.metabolism === 'chemotroph') return 'mineral havuzları: demir veya kazı gerekir; bitki örtüsüne bağlı değil';
  return {
    herbivore: 'ekili tarlalar + yerli bitki hasadı',
    carnivore: 'otlatılan sürüler / sıvıda yetiştiricilik + yerli hayvan avı',
    omnivore: 'karma tarım + bitki hasadı ve av',
  }[d.diet ?? 'omnivore'];
}

/**
 * Life liquid one pump in this sector yields per hour: 0 if the body holds no
 * liquid of the species' own solvent (resupply is F4/F7); full yield in or
 * near the liquid (PUMP_REACH sectors) and for subterranean species (buried
 * aquifers); half from inland wells. The solvent is the life liquid, not fuel.
 */
export function pumpYield(d: SpeciesDesign, body: Body, sec: Sector): number {
  if (body.climate?.liquid !== d.solvent) return 0;
  if (isOcean(body, sec) || d.habitat === 'subterranean') return PUMP_YIELD;
  const n = body.sectors.length;
  for (let k = 1; k <= PUMP_REACH; k++) if (isOcean(body, body.sectors[(sec.index + k) % n]!) || isOcean(body, body.sectors[(sec.index - k + n) % n]!)) return PUMP_YIELD;
  return PUMP_YIELD / 2;
}

/** Whether a sector is open to wild harvest by this species under this mode. */
export function forages(d: SpeciesDesign, body: Body, sec: Sector, mode: HarvestMode): boolean {
  if (d.metabolism !== 'heterotroph' || (mode !== 'sustainable' && mode !== 'aggressive') || floraCap(body, sec) === 0) return false;
  const he = HABITAT_ECO[d.habitat];
  return isLiquidSector(body, sec) ? he.liquidHarvest > 0 : he.landHarvest > 0;
}

/** Permille of cover that may be taken this hour: sustainable keeps >= 60 % of the cap, aggressive down to 10 % at triple pace. */
export function wildAllowance(cap: number, stock: number, mode: HarvestMode): number {
  if (cap <= 0) return 0;
  if (mode === 'sustainable') return Math.max(0, Math.min(stock - Math.floor((cap * 6) / 10), 1 + Math.floor(cap / 100)));
  if (mode === 'aggressive') return Math.max(0, Math.min(stock - Math.floor(cap / 10), 1 + Math.floor((cap * 3) / 100)));
  return 0;
}

export interface SectorPlan {
  sec: Sector;
  floraTake: number;
  faunaTake: number;
  graze: number;
}

export interface WelfareFactor {
  label: string;
  delta: number;
}

export interface ColonyFlows {
  bodyId: Id;
  sectors: number;
  population: number;
  workforce: number;
  dependents: number;
  demand: JobMap;
  jobs: JobMap;
  idle: number;
  /** Permille of each job's demand that is staffed. */
  staffing: JobMap;
  /** F6.2-01: permille of power-plant positions staffed (service workers, plants first). */
  powerStaff: number;
  /** F6.2-01: power-plant positions inside the service demand. */
  energyJobs: number;
  /** F4.0-06: build-job demand for upkeep/repair/restoration, and the workers left for construction orders. */
  upkeep: number;
  buildCrew: number;
  /** LOJİSTİK-1: people carrying material between the stores this hour. */
  haulCrew: number;
  /** F5.0-01: work orders that may progress at once (grows with population). */
  orderCap: number;
  /** Food-job workers that farms and pumps need (the rest of the food demand is wild harvest). */
  coreFood: number;
  housing: number;
  /** Per hour. */
  foodFarm: number;
  /** F4.1-02: farm/ranch and pump output at full staffing (capacity, not the staffed flow). */
  foodFull: number;
  /** Part of foodFarm from closed husbandry/aquaculture (ranches). */
  foodRanch: number;
  liquidFull: number;
  /** F4.1-02: farm/pump workers the automatic allocation wants (life-safety minimum). */
  coreCap: number;
  foodWild: number;
  foodProd: number;
  foodUse: number;
  liquidProd: number;
  liquidUse: number;
  foodCap: number;
  liquidCap: number;
  /** Work efficiency from welfare, permille. */
  efficiency: number;
  habitability: number;
  healthCeil: number;
  welfareTarget: number;
  welfareFactors: WelfareFactor[];
  /** Health lost per hour to climate exposure (before stress). */
  exposure: number;
  /** Weather at the colony's most populous sector (null without one). */
  weather: Weather | null;
  /** Reasons food / liquid output is limited (player-facing). */
  foodNotes: string[];
  liquidNotes: string[];
  liquidNote: string | null;
  foodPath: string;
  laborNotes: string[];
  /** LOJİSTİK-1.1: people the plants without work set free (sim/rest). */
  resting: number;
  targetJobs: JobMap;
  critical: boolean;
  plan: SectorPlan[];
}

/** KOLONİ-1: how life under a closed roof compares with a world (0..100): kept, but narrow. */
const CLOSED_HAB = 60;
/** Health a people loses each hour outside its closed roof on a world it cannot live on: gone within five days. */
const BARE_LOSS = 8;
const habCache = new WeakMap<SpeciesDesign, Map<Body, number>>();
/** Habitability (0..100) of the body for the species: static data, memoised per design object. */
export function habitabilityOf(d: SpeciesDesign, body: Body): number {
  let m = habCache.get(d);
  if (!m) habCache.set(d, (m = new Map()));
  let v = m.get(body);
  if (v === undefined) m.set(body, (v = assess(d, body, body.climate).habitability));
  return v;
}

/**
 * Target allocation for the next hour (F3.0-02). Food work has two tiers:
 * farms/pumps (`coreFood`) and wild harvest. Automatic (F4.1-02): the
 * life-safety minimum (the farm/pump workers the need takes, upkeep, half the
 * services), a temporary player priority, one construction crew, industry, the
 * other crews, the rest of the services, full farm staffing, then foraging;
 * when food or liquid is critical, farms get every worker and foraging moves
 * up right after them. Priority mode: the
 * player's order (food = both tiers), core food still first when critical.
 * Manual: the player's shares, clamped to each job's need (excess stays free).
 */
/** Workers of one biolab. */
const LAB_CREW = 100;
export interface JobOptions {
  /** Farm/pump workers at full staffing (the rest of the food demand is wild harvest). */
  coreFood?: number;
  /** Auto mode: farm/pump workers the need takes (F4.1-02; at most coreFood). */
  coreCap?: number;
  /** Upkeep part of the build demand (life safety); the rest is construction crews. */
  upkeep?: number;
  /** LOJİSTİK-1: carriers inside the build demand, right after the life-safety minimum. */
  haul?: number;
  /** The part of them that cannot wait (absent: all). */
  haulSoon?: number;
  /** Temporary player priority (F4.1-02): this job right after the life-safety minimum. */
  boost?: Job | null;
  /** F6.1-02: power-plant workers inside the service demand (life-safety minimum: safe energy). */
  energy?: number;
  /** ENDÜSTRİ-2.1: automatic allocation: science workers a waiting final order needs in the biolab, ahead of the store's industry. */
  lab?: number;
  /** LOJİSTİK-1.1: industry workers a waiting order needs before the mines take everybody (half the places of the plants with work). */
  works?: number;
}
export function targetJobs(policy: LaborPolicy, workforce: number, demand: JobMap, critical: boolean, opts: JobOptions | number = {}): { jobs: JobMap; notes: string[] } {
  const o: JobOptions = typeof opts === 'number' ? { coreFood: opts } : opts;
  const coreFood = Math.min(o.coreFood ?? demand.food, demand.food);
  const coreCap = policy.mode === 'auto' && !critical ? Math.min(coreFood, o.coreCap ?? coreFood) : coreFood;
  const upkeep = Math.min(o.upkeep ?? demand.build, demand.build);
  const boost = o.boost ?? null;
  const jobs = zeroJobs();
  const notes: string[] = [];
  if (policy.mode === 'manual') {
    for (const j of JOBS) {
      const want = Math.floor((workforce * policy.shares[j]) / 1000);
      jobs[j] = Math.min(want, demand[j]);
      if (want > demand[j]) notes.push(`${JOB_LABEL[j]}: hedef ihtiyaçtan ${want - demand[j]} fazla; fazlası serbest`);
      else if (want < demand[j]) notes.push(`${JOB_LABEL[j]}: ${demand[j] - want} işçi eksik (elle hedef)`);
    }
    if (critical && jobs.food < demand.food) notes.push('besin/yaşam sıvısı kritik: elle dağılım besin işini tam karşılamıyor');
    if ((o.energy ?? 0) > jobs.service) notes.push(`enerji santralleri: ${(o.energy ?? 0) - jobs.service} işçi eksik, üretim düşer (elle dağılım)`);
    return { jobs, notes };
  }
  type Tier = Job | 'wild' | 'upkeep' | 'serviceMin' | 'haul' | 'haulRest' | 'crew1' | 'lab1' | 'works1';
  let order: Tier[];
  if (policy.mode === 'priority') {
    order = policy.priority.flatMap((j): Tier[] => (j === 'food' ? ['food', 'wild'] : [j]));
    if (boost) order = [boost, ...order.filter((j) => j !== boost)];
    if (critical && order[0] !== 'food') {
      order = ['food', ...order.filter((j) => j !== 'food')];
      notes.push('besin/yaşam sıvısı kritik: çiftlik ve pompa işi öne alındı');
    }
  } else {
    // F4.1-02 automatic allocation: the life-safety minimum (farm/pump workers the need
    // takes, upkeep, half the services) first, then a temporary player priority, one
    // construction crew, industry, the other crews, the rest of the services, wild harvest.
    const safety: Tier[] = critical ? ['food', 'wild', 'upkeep', 'serviceMin'] : ['food', 'upkeep', 'serviceMin'];
    const rest: Tier[] = ['haul', 'crew1', ...(o.lab ? (['lab1'] as const) : []), ...(o.works ? (['works1'] as const) : []), 'mining', 'industry', 'haulRest', 'science', 'build', 'service', 'food', 'wild'];
    // F6.1-02: the player's high/normal/low levels reorder the categories after the safety
    // minimum (stable inside each level); a temporary boost still comes first.
    const lv = policy.levels ?? {};
    const levelOf = (t: Tier): number => {
      const j = t === 'wild' ? 'food' : t === 'crew1' || t === 'haul' || t === 'haulRest' ? 'build' : t === 'lab1' ? 'science' : t === 'works1' ? 'industry' : (t as Job);
      return lv[j] === 'high' ? 0 : lv[j] === 'low' ? 2 : 1;
    };
    const ranked = rest.filter((t) => t !== boost).map((t, i) => ({ t, i, l: levelOf(t) })).sort((a, b) => a.l - b.l || a.i - b.i).map((x) => x.t);
    order = [...safety, ...(boost ? [boost] : []), ...ranked];
    if (boost) notes.push(`geçici öncelik: ${JOB_LABEL[boost]}`);
  }
  const need: Record<Tier, number> = {
    ...demand,
    food: coreCap,
    wild: Math.max(0, demand.food - coreFood),
    upkeep,
    // F6.1-02: the safety minimum keeps every power-plant position staffed plus half of the other services.
    serviceMin: Math.min(demand.service, (o.energy ?? 0) + Math.ceil((demand.service - (o.energy ?? 0)) / 2)),
    haul: Math.min(o.haulSoon ?? o.haul ?? 0, demand.build - upkeep),
    haulRest: Math.max(0, Math.min(o.haul ?? 0, demand.build - upkeep) - (o.haulSoon ?? o.haul ?? 0)),
    crew1: Math.min(ORDER_CREW, demand.build - upkeep - (o.haul ?? 0)),
    lab1: Math.min(o.lab ?? 0, demand.science),
    works1: Math.min(o.works ?? 0, demand.industry),
  };
  let left = workforce;
  const jobOf = (t: Tier): Job => (t === 'wild' ? 'food' : t === 'upkeep' || t === 'haul' || t === 'haulRest' || t === 'crew1' ? 'build' : t === 'serviceMin' ? 'service' : t === 'lab1' ? 'science' : t === 'works1' ? 'industry' : t);
  let foodSeen = false;
  for (const t of order) {
    const j = jobOf(t);
    // The second auto 'food' tier tops the farms/pumps up to full staffing (spare workers only).
    const cap = t === 'food' ? (foodSeen ? coreFood : coreCap) - Math.min(jobs.food, coreFood) : t === 'wild' ? need.wild : need[t] - (t === j ? jobs[j] : 0);
    if (t === 'food') foodSeen = true;
    const give = Math.max(0, Math.min(left, cap, demand[j] - jobs[j]));
    left -= give;
    jobs[j] += give;
  }
  for (const j of JOBS) if (jobs[j] < demand[j] && !(j === 'food' && jobs.food >= coreCap && policy.mode === 'auto')) notes.push(`${JOB_LABEL[j]}: ${demand[j] - jobs[j]} işçi eksik`);
  // F6.2-01: under-staffed power plants generate less (explicit risk of a player's order).
  if ((o.energy ?? 0) > jobs.service) notes.push(`enerji santralleri: ${(o.energy ?? 0) - jobs.service} işçi eksik, üretim düşer`);
  return { jobs, notes };
}

/**
 * F6.2-01: the order in which surplus workers are cut (last first): the player's list in
 * priority mode; in auto mode the life-safety jobs, then the high/normal/low levels (stable).
 */
export function laborOrder(policy: LaborPolicy): readonly Job[] {
  if (policy.mode === 'priority') return policy.priority;
  const lv = policy.levels ?? {};
  const rank = (j: Job) => (j === 'food' || j === 'service' ? -1 : lv[j] === 'high' ? 0 : lv[j] === 'low' ? 2 : 1);
  return AUTO_ORDER.map((j, i) => ({ j, i, r: rank(j) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.j);
}
export function smoothJobs(current: JobMap, target: JobMap, workforce: number, order: readonly Job[], demand?: JobMap): JobMap {
  const step = Math.max(100, Math.floor(workforce / 20));
  const out = zeroJobs();
  for (const j of JOBS) {
    const c = current[j] ?? 0;
    const t = target[j];
    out[j] = c < t ? Math.min(t, c + step) : Math.max(t, c - step);
    // F6.1-02: a closed, demolished or damaged workplace holds no workers: they are free at once.
    if (demand) out[j] = Math.min(out[j], demand[j]);
  }
  let excess = JOBS.reduce((a, j) => a + out[j], 0) - workforce;
  for (let k = order.length - 1; k >= 0 && excess > 0; k--) {
    const j = order[k]!;
    const cut = Math.min(out[j], excess);
    out[j] -= cut;
    excess -= cut;
  }
  return out;
}

/**
 * Everything the colony produces and needs this hour, with reasons (F3.0-01..04).
 * Pure: reads the state, changes nothing.
 */
/** F6.3-03: people of a colony reserved by scout teams in training or in service on its body. */
export function reservedCrew(state: GameState, st: PoliticalState, col: Colony): number {
  let n = 0;
  for (const t of col.training ?? []) n += t.people;
  for (const u of state.units) if (u.owner === st.id && (u.craft?.home ?? u.bodyId) === col.bodyId && u.crew) n += u.crew;
  return n;
}
export function colonyFlows(state: GameState, st: PoliticalState, col: Colony, tick = state.tick): ColonyFlows {
  const body = findBody(state, col.bodyId)!;
  const d = designOf(state, st.id);
  const e = speciesEffects(d);
  const lc = LIFECYCLE_RULES[d.lifecycle];
  const se = SPECIES_ECO[d.biochem];
  const he = HABITAT_ECO[d.habitat];
  const native = body.climate?.life ? NATIVE_ECO[body.climate.life] : null;
  // KOLONİ-1: what came as a kit and stands here; people under a closed roof do not live in the open.
  const camps = campsOf(body, st.id);
  const open = camps ? openHab(d, body) : 0;
  const hab = !camps ? habitabilityOf(d, body) : open > 0 ? open : CLOSED_HAB;
  const owned: Sector[] = [];
  let population = 0;
  let housing = 0;
  let storage = 0;
  let buildings = 0;
  let damaged = 0;
  let restoring = 0;
  let foragingSites = 0;
  let main: Sector | null = null;
  let ranches = 0;
  const demand = zeroJobs();
  let energy = 0;
  for (const sec of body.sectors) {
    if (sec.owner !== st.id) continue;
    owned.push(sec);
    population += sec.population;
    if (!main || sec.population > main.population) main = sec;
    for (const map of [sec.buildings, sec.undergroundBuildings])
      for (const b of BUILDING_TYPES) {
        const n = map[b] ?? 0;
        if (!n) continue;
        const [job, w] = BUILDING_JOBS[b];
        // F6.2-01: a damaged sector offers the positions of its working capacity only.
        const all = sec.damage > 0 ? Math.ceil((n * w * (1000 - sec.damage)) / 1000) : n * w;
        const share = crewShare(col, b, sec.index);
        // LOJİSTİK-1.1: a plant without work has places for its watch only (sim/rest).
        const pos = share < 1000 ? Math.ceil((all * share) / 1000) : all;
        demand[job] += pos;
        if (ENERGY_BUILDINGS.has(b)) energy += pos;
        buildings += b === 'ranch' ? n * RANCH_UPKEEP : n;
        if (b === 'ranch') ranches += n;
      }
    housing += (sec.buildings.housing ?? 0) + (sec.undergroundBuildings.housing ?? 0);
    storage += (sec.buildings.storage ?? 0) + (sec.undergroundBuildings.storage ?? 0);
    if (sec.damage > 0) damaged++;
    const mode = col.harvest[String(sec.index)] ?? 'sustainable';
    if (mode === 'restore' && floraCap(body, sec) > 0) restoring++;
    if (forages(d, body, sec, mode)) foragingSites++;
  }
  const coreFood = demand.food;
  const wildFood = foragingSites * FORAGERS_PER_SECTOR;
  demand.food += wildFood;
  // Upkeep: species chemistry and the world's difficulty (habitability) make maintenance heavier.
  demand.build += Math.ceil((buildings * MAINTENANCE_PER_BUILDING * se.upkeep * (1000 + (100 - hab) * 5)) / 1_000_000) + damaged * REPAIR_WORKERS + restoring * RESTORE_WORKERS;
  // F4.0-06: construction crews come after upkeep inside the build job.
  const upkeep = demand.build;
  // LOJİSTİK-1: the carriers of what is on the road or waits to be come before new construction work.
  const resting = restPeople(col, body, st.id);
  const teams = teamsWanted(col, population, tick, resting);
  const haul = teams.all * HAUL_CREW;
  const crews = activeOrders(col, orderCap(population), tick) * ORDER_CREW;
  demand.build += haul + crews;
  // LOJİSTİK-1.1: the teams beyond the ordinary number are people of plants without work: they take nobody from a building site.
  const more = Math.max(0, teams.all - teamsMax(population)) * HAUL_CREW;
  // F6.3-03: people serving in scout teams stay in the population but leave the assignable workforce.
  const workforce = Math.max(0, Math.floor((population * lc.work) / 1000) - reservedCrew(state, st, col));
  const jobs = { ...col.jobs };
  const staffing = zeroJobs();
  for (const j of JOBS) staffing[j] = demand[j] === 0 ? 1000 : Math.min(1000, Math.floor((jobs[j] * 1000) / demand[j]));
  // F6.2-01: service workers staff the power plants first (one worker counted once): the plants
  // run by powerStaff, the other services by what is left over their own positions.
  const energyStaffed = Math.min(jobs.service, energy);
  const powerStaff = energy === 0 ? 1000 : Math.floor((energyStaffed * 1000) / energy);
  const otherService = demand.service - energy;
  staffing.service = otherService <= 0 ? 1000 : Math.min(1000, Math.floor(((jobs.service - energyStaffed) * 1000) / otherService));
  const haulCrew = Math.min(haul - more, Math.max(0, jobs.build - upkeep)) + Math.min(more, Math.max(0, jobs.build - upkeep - (haul - more) - crews));
  const assigned = JOBS.reduce((a, j) => a + jobs[j], 0);
  const efficiency = 800 + Math.floor(col.welfare / 5);
  // Food workers staff farms and pumps first; the rest forage, hunt and fish.
  const coreStaff = coreFood === 0 ? 1000 : Math.min(1000, Math.floor((jobs.food * 1000) / coreFood));
  const wildStaff = wildFood === 0 ? 0 : Math.min(1000, Math.floor((Math.max(0, jobs.food - coreFood) * 1000) / wildFood));

  let foodFarm = 0;
  // BİLİM-1: what the equipment built into these plants gives; F5.0-04: sealed habitats in the other medium.
  const wildRate = native && foragingSites ? colonyRate(body.sectors, st.id, 'wild') : 1000;
  const crossOk = (sec: Sector) => !!st.research && body.surfaceKind === 'rocky' && canCrossBuild(st, isLiquidSector(body, sec) ? 'liquid' : 'land');
  let foodFull = 0;
  let foodRanch = 0;
  let liquidFull = 0;
  let foodWild = 0;
  let liquidProd = 0;
  let pumps = 0;
  let reachable = 0;
  let farmsOffHabitat = 0;
  const plan: SectorPlan[] = [];
  const weather = main && body.climate ? weatherAt(body, main.index, tick) : null;
  for (const sec of owned) {
    const farms = sec.buildings.farm ?? 0;
    const ranch = sec.buildings.ranch ?? 0;
    const p = sec.buildings.pump ?? 0;
    const mode = col.harvest[String(sec.index)] ?? 'sustainable';
    const wild = forages(d, body, sec, mode);
    if (!farms && !ranch && !p && !wild) continue;
    const w = weatherAt(body, sec.index, tick);
    const wf = 1000 - Math.floor(((1000 - w.work) * he.exposure) / 1000);
    if (farms) {
      if (!habitableSector(d, body, sec.elevationM) && !crossOk(sec)) farmsOffHabitat += farms;
      else {
        const base = Math.floor((farms * FARM_YIELD * farmFactor(d, body, sec, w, mode) * Math.floor((efficiency * wf) / 1000) * tileRate(sec, 'farm', 'farm')) / 1000);
        foodFarm += Math.floor((base * coreStaff) / 1_000_000_000);
        foodFull += Math.floor(base / 1_000_000);
      }
    }
    if (ranch && canRanch(d)) {
      if (!habitableSector(d, body, sec.elevationM) && !crossOk(sec)) farmsOffHabitat += ranch;
      else {
        const base = Math.floor((Math.floor((ranchUnits(ranch) * FARM_YIELD * RANCH_FACTOR) / 1000) * Math.floor((efficiency * wf) / 1000) * tileRate(sec, 'ranch', 'farm')) / 1000);
        foodFarm += Math.floor((base * coreStaff) / 1_000_000_000);
        foodRanch += Math.floor((base * coreStaff) / 1_000_000_000);
        foodFull += Math.floor(base / 1_000_000);
      }
    }
    if (p) {
      pumps += p;
      const y = pumpYield(d, body, sec);
      if (y) {
        reachable += p;
        const yr = Math.floor((y * tileRate(sec, 'pump', 'pump')) / 1000);
        liquidProd += Math.floor((p * yr * coreStaff * efficiency) / 1_000_000);
        liquidFull += Math.floor((p * yr * efficiency) / 1000);
      }
    }
    let floraTake = 0;
    let faunaTake = 0;
    if (wild && native) {
      const fcap = wildFloraCap(body, sec, fieldsOf(d, sec));
      const acap = faunaCap(body, sec);
      const scale = (v: number) => Math.floor((v * wildStaff * wf) / 1_000_000);
      const diet = d.diet ?? 'omnivore';
      if (diet !== 'carnivore') floraTake = scale(diet === 'omnivore' ? Math.floor(wildAllowance(fcap, sec.flora, mode) / 2) : wildAllowance(fcap, sec.flora, mode));
      if (diet !== 'herbivore') faunaTake = scale(diet === 'omnivore' ? Math.floor(wildAllowance(acap, sec.fauna, mode) / 2) : wildAllowance(acap, sec.fauna, mode));
      const access = isLiquidSector(body, sec) ? he.liquidHarvest : he.landHarvest;
      foodWild += Math.floor((Math.floor(((floraTake * WILD_FOOD_FLORA + faunaTake * WILD_FOOD_FAUNA) * native.yield * access * efficiency) / 1_000_000_000) * wildRate) / 1000);
    }
    const graze = grazePerHour(d, body, sec, mode);
    if (floraTake || faunaTake || graze) plan.push({ sec, floraTake, faunaTake, graze });
  }
  const foodProd = foodFarm + foodWild;
  const foodUse = population === 0 ? 0 : ceilDiv(population * e.foodNeed, 24_000);
  // KOLONİ-1.1: people in the open turn over a tonne a day (fields, washing, works), people in kits live by portions of 3 kg.
  const perHead = camps ? PORTION_T : 1;
  const liquidUse = population === 0 ? 0 : ceilDiv(population * e.liquidNeed, 24_000) * perHead + ranches * RANCH_LIQUID;
  const days = CAP_DAYS_BASE + CAP_DAYS_PER_STORAGE * storage;
  const foodCap = foodUse * 24 * days + (camps?.larder ?? 0);
  // F4.1-03: solid depots no longer hold fluids; the solvent sits in cisterns (base days) and tanks.
  const profile = tankProfile(d.solvent as Fluid, body.climate?.tempK ?? 0);
  let tankT = 0;
  let tankNominal = 0;
  for (const sec of owned) {
    tankT += sectorTankT(sec, profile);
    tankNominal += sectorTankNominalT(sec, profile);
  }
  const liquidCap = liquidUse * 24 * CAP_DAYS_BASE + tankT + (camps?.cistern ?? 0) * PORTION_T;
  const housingCap = housing * PEOPLE_PER_HOUSING + (camps?.beds ?? 0);

  const foodNotes: string[] = [];
  const liquidNotes: string[] = [];
  if (coreStaff < 1000) foodNotes.push(`işçi eksik: çiftlik ve pompalar %${Math.floor(coreStaff / 10)} dolu`);
  if (wildFood > 0 && wildStaff < 1000) foodNotes.push(`yabani hasat %${Math.floor(wildStaff / 10)} işçiyle (öncelik düşük)`);
  if (farmsOffHabitat) foodNotes.push(`habitat uygunsuz: ${farmsOffHabitat} çiftlik türün yaşayamadığı bölgede, üretmiyor`);
  if (d.metabolism === 'heterotroph' && foragingSites === 0) foodNotes.push('yabani hasat kapalı (koruma/restorasyon veya erişim yok)');
  if (foodProd > foodUse && col.food >= foodCap) foodNotes.push('depo dolu: fazla besin saklanamıyor');
  let liquidNote: string | null = null;
  if (liquidProd === 0 && liquidUse > 0) liquidNote = camps && pumps === 0 ? 'pompa yok: habitat sıvıyı geri kazanır, eksiği ikmalle gelir' : pumps === 0 ? 'pompa yok' : reachable === 0 ? 'çözücü yok: pompalar türün çözücüsüne ulaşamıyor (ikmal F4/F7)' : 'işçi eksik: pompalar çalışmıyor';
  if (liquidNote) liquidNotes.push(liquidNote);
  else if (coreStaff < 1000 && pumps) liquidNotes.push(`işçi eksik: pompalar %${Math.floor(coreStaff / 10)} kapasitede`);
  const wet = solventT(col);
  if (liquidProd > liquidUse && wet >= liquidCap) liquidNotes.push('tanklar dolu: fazla sıvı taşıyor (tank kurun)');
  if (tankNominal > tankT) liquidNotes.push(`tank hasarı: kapasite −${tankNominal - tankT} t`);

  // Exposure: outside the comfort band, people without housing suffer (subterranean species are sheltered).
  let exposure = 0;
  if (weather && d.habitat !== 'subterranean' && population > 0) {
    const [lo, hi] = comfortBand(d);
    const diff = weather.tempK < lo ? lo - weather.tempK : weather.tempK > hi ? weather.tempK - hi : 0;
    if (diff > 5) exposure = population > housingCap ? Math.min(3, 1 + Math.floor((diff - 5) / 10)) : diff > 30 ? 1 : 0;
  }

  // KOLONİ-1: nobody lives in the open where it cannot be lived in, whatever the weather.
  if (camps && !open && population > housingCap) exposure = Math.ceil((BARE_LOSS * (population - housingCap)) / population);

  const critical = (foodProd < foodUse && col.food < foodUse * 48) || (liquidProd < liquidUse && wet < liquidUse * 48);
  const factors: WelfareFactor[] = [];
  const stockFactor = (name: string, stock: number, prod: number, use: number) => {
    if (use === 0) return;
    if (stock === 0 && prod < use) factors.push({ label: `${name} kıtlığı`, delta: -250 });
    else if (stock >= use * 72) factors.push({ label: `${name} güvencesi`, delta: 100 });
    else if (stock < use * 24 && prod < use) factors.push({ label: `${name} azalıyor`, delta: -100 });
  };
  stockFactor('besin', col.food, foodProd, foodUse);
  stockFactor('yaşam sıvısı', wet, liquidProd, liquidUse);
  if (population > 0) {
    if (population <= housingCap) factors.push({ label: 'konut yeterli', delta: 100 });
    else factors.push({ label: 'kalabalık konut', delta: -Math.min(250, Math.floor(((population - housingCap) * 500) / population)) });
  }
  if (demand.service > 0) {
    if (staffing.service >= 900) factors.push({ label: 'hizmetler işliyor', delta: 80 });
    else if (staffing.service < 500) factors.push({ label: 'hizmet eksik', delta: -120 });
  }
  // Construction crews are optional work (orders wait), not an overload of the colony.
  const totalDemand = JOBS.reduce((a, j) => a + demand[j], 0) - (demand.build - upkeep);
  if (totalDemand > workforce) factors.push({ label: 'iş gücü yetersiz (aşırı yük)', delta: -60 });
  const idle = Math.max(0, workforce - assigned);
  // People waiting for their plant to go on are not without a task.
  if (workforce > 0 && (idle - resting) * 1000 > workforce * 600) factors.push({ label: 'çok sayıda boşta birey', delta: -40 });
  if (exposure > 0) factors.push({ label: camps && !open ? 'kapalı habitatta yer veya enerji yok' : 'iklim baskısı (barınaksız)', delta: -60 });
  if (hab < 60) factors.push({ label: 'zor dünya', delta: -(60 - hab) * 2 });
  const welfareTarget = clamp(600 + factors.reduce((a, f) => a + f.delta, 0), 0, 1000);

  // F4.1-02: farm/pump workers the need takes (110 % of use) while 2 days of stock remain;
  // the rest of the workforce is free for upkeep, services, construction and industry.
  // LOJİSTİK-1.1: the margin over the use falls from 10 % at three days of stock to 2 % at four: a store that is well filled
  // is kept, not filled further, while a plant beside it stands without one worker (3,000 people, seed saha).
  const margin = (use: number, stock: number) => clamp(1100 - Math.floor(((stock - use * 72) * 80) / (use * 24)), 1020, 1100);
  const share = (use: number, full: number, stock: number) => (use === 0 ? 0 : stock < use * 48 || full === 0 ? 1000 : Math.min(1000, Math.ceil((use * margin(use, stock)) / full)));
  const coreCap = Math.ceil((coreFood * Math.max(share(foodUse, foodFull, col.food), share(liquidUse, liquidFull, wet))) / 1000);
  const boost = col.labor.boost && col.labor.boost.until > tick ? col.labor.boost.job : null;
  // LOJİSTİK-1.1: a vehicle whose material lies at its works keeps their crew as well: the final order it came from ends when it is
  // paid for, and the works then stood without a single hand for days (3,000 people: 61 to 171 hours of an order).
  const hands = col.mode !== 'manual' && (!!col.finals || !!col.vehicleOrders?.some((o) => !o.lack && !col.loads?.some((l) => l.vo === o.id && l.step !== 'back')));
  const t = targetJobs(col.labor, workforce, demand, critical, { coreFood, coreCap, upkeep, works: hands ? Math.ceil(demand.industry / 2) : 0, haul, haulSoon: teams.soon * HAUL_CREW, boost, energy, lab: LAB_CREW * Number(st.vehicles?.style === 'biological' && col.mode !== 'manual' && (!!col.finals?.some((o) => o.kind === 'vehicle') || (hands && !!col.vehicleOrders?.length) || yardLab(col))) });
  return {
    bodyId: col.bodyId,
    sectors: owned.length,
    population,
    workforce,
    dependents: population - workforce,
    demand,
    jobs,
    idle,
    staffing,
    powerStaff,
    energyJobs: energy,
    upkeep,
    haulCrew: haulCrew + Math.min(haul, camps?.hands ?? 0),
    buildCrew: Math.max(0, jobs.build - upkeep - haulCrew) + (camps?.hands ?? 0),
    orderCap: orderCap(population),
    coreFood,
    housing: housingCap,
    foodFarm,
    foodWild,
    foodProd,
    foodUse,
    liquidProd,
    liquidUse,
    foodCap,
    liquidCap,
    efficiency,
    habitability: hab,
    healthCeil: 800 + 2 * hab,
    welfareTarget,
    welfareFactors: factors,
    exposure,
    weather,
    foodNotes,
    liquidNotes,
    liquidNote,
    foodPath: foodPathText(d),
    resting,
    laborNotes: resting ? [...t.notes, `${resting} kişi işi olmayan tesislerden (hedef dolu veya girdi bekliyor) geçici olarak serbest`] : t.notes,
    foodFull,
    foodRanch,
    liquidFull,
    coreCap,
    targetJobs: t.jobs,
    critical,
    plan,
  };
}

export interface LifeFlows {
  population: number;
  /** Per hour, summed over the state's colonies. */
  foodProd: number;
  foodUse: number;
  liquidProd: number;
  liquidUse: number;
  foodCap: number;
  liquidCap: number;
  housing: number;
  liquidNote: string | null;
  foodPath: string;
}

/** A state's totals over all its colonies (global view; the stocks themselves stay local). */
export function lifeFlows(state: GameState, st: PoliticalState): LifeFlows {
  const out: LifeFlows = { population: 0, foodProd: 0, foodUse: 0, liquidProd: 0, liquidUse: 0, foodCap: 0, liquidCap: 0, housing: 0, liquidNote: null, foodPath: foodPathText(designOf(state, st.id)) };
  for (const col of st.life?.colonies ?? []) {
    const f = colonyFlows(state, st, col);
    out.population += f.population;
    out.foodProd += f.foodProd;
    out.foodUse += f.foodUse;
    out.liquidProd += f.liquidProd;
    out.liquidUse += f.liquidUse;
    out.foodCap += f.foodCap;
    out.liquidCap += f.liquidCap;
    out.housing += f.housing;
    out.liquidNote ??= f.liquidNote;
  }
  return out;
}

/** Sum of a state's local stocks (display only). */
export function lifeTotals(st: PoliticalState): { food: number; liquid: number; health: number; welfare: number } {
  const cols = st.life?.colonies ?? [];
  let food = 0;
  let liquid = 0;
  let health = 0;
  let welfare = 0;
  for (const c of cols) {
    food += c.food;
    liquid += solventT(c);
    health += c.health;
    welfare += c.welfare;
  }
  const n = Math.max(1, cols.length);
  return { food, liquid, health: Math.floor(health / n), welfare: Math.floor(welfare / n) };
}

/**
 * Create a state's colonies at world creation: jobs at their target at once,
 * three days of food and liquid in local stock.
 */
export function initColonies(state: GameState, st: PoliticalState): void {
  const bodies = new Set<Id>();
  for (const b of state.bodies) for (const s of b.sectors) if (s.owner === st.id) bodies.add(b.id);
  st.life = { colonies: [...bodies].sort((a, b) => a - b).map(newColony), crisis: 'prevent' };
  for (const col of st.life.colonies) {
    let f = colonyFlows(state, st, col);
    col.jobs = f.targetJobs;
    f = colonyFlows(state, st, col);
    col.jobs = f.targetJobs;
    col.food = Math.min(f.foodCap, f.foodUse * 72);
    col.liquid = Math.min(f.liquidCap, f.liquidUse * 72);
    col.welfare = f.welfareTarget;
  }
}

/** Keep one colony per body the state lives on; a colony without land is lost (its stock cannot move). */
function syncColonies(state: GameState, st: PoliticalState, presence: ReadonlySet<Id>, events: TickEvent[]): void {
  const life = st.life!;
  const kept = life.colonies.filter((c) => {
    if (presence.has(c.bodyId)) return true;
    // F4.0-02: the material stock stays behind (recorded loss); capture is a later feature.
    events.push({ type: 'colonyLost', stateId: st.id, bodyId: c.bodyId, food: c.food, liquid: solventT(c), materials: onHand(c) });
    return false;
  });
  for (const id of presence) if (!kept.some((c) => c.bodyId === id)) kept.push(newColony(id));
  kept.sort((a, b) => a.bodyId - b.bodyId);
  life.colonies = kept;
}

/** Add/remove whole persons across a colony's sectors in proportion to their population (largest remainder; ties by index). */
export function distributePopulation(body: Body, owner: Id, delta: number): number {
  if (delta === 0) return 0;
  const secs = body.sectors.filter((s) => s.owner === owner && s.population > 0);
  const total = secs.reduce((a, s) => a + s.population, 0);
  if (total === 0) return 0;
  const amount = delta < 0 ? Math.min(total, -delta) : delta;
  const parts = secs.map((s) => {
    const exact = amount * s.population;
    return { s, base: Math.floor(exact / total), rem: exact % total };
  });
  let left = amount - parts.reduce((a, p) => a + p.base, 0);
  const byRem = [...parts].sort((a, b) => b.rem - a.rem || a.s.index - b.s.index);
  for (const p of byRem) {
    if (left <= 0) break;
    p.base++;
    left--;
  }
  for (const p of parts) p.s.population = Math.max(0, p.s.population + (delta < 0 ? -p.base : p.base));
  return delta < 0 ? -amount : amount;
}

/** One portion of life liquid in tonnes. */
const PORTION_T = LIQUID_KG / 1000;
/** What a colony that lives in kits takes from its stores this hour: rations, and kilograms of liquid (null: an ordinary colony, by the round figures). */
function metered(col: Colony, body: Body, owner: Id, f: ColonyFlows, d: SpeciesDesign): [number, number] | null {
  const camps = campsOf(body, owner);
  if (!camps) {
    delete col.sip;
    return null;
  }
  const e = speciesEffects(d);
  // Closed herds drink what they always do.
  const herds = Math.round(1000 * (f.liquidUse - (f.population === 0 ? 0 : ceilDiv(f.population * e.liquidNeed, 24_000) * PORTION_T)));
  const day = needOf(camps, f.population, e.foodNeed, e.liquidNeed);
  const out: [number, number] = [0, 0];
  const left: [number, number] = [0, 0];
  for (const k of [0, 1] as const) {
    const all = (col.sip?.[k] ?? 0) + day[k];
    out[k] = Math.floor(all / 24_000);
    left[k] = all % 24_000;
  }
  if (left[0] || left[1]) col.sip = left;
  else delete col.sip;
  out[1] = out[1] * LIQUID_KG + herds;
  return out;
}

function applyColonyHour(state: GameState, st: PoliticalState, col: Colony, events: TickEvent[], restore: Map<Sector, number>, hour: number): ColonyFlows {
  const body = findBody(state, col.bodyId)!;
  const d = designOf(state, st.id);
  const f = colonyFlows(state, st, col, hour);
  const lc = LIFECYCLE_RULES[d.lifecycle];
  const stress = Math.floor((lc.stress * SPECIES_ECO[d.biochem].stress) / 1000);

  const stock = (have: number, prod: number, use: number, cap: number) => {
    const eaten = Math.min(have + prod, use);
    let next = have + prod - eaten;
    if (next > cap) next = have > cap ? Math.max(cap, have - eaten - Math.ceil((have - cap) / 20)) : cap;
    next = Math.max(0, next);
    return { next, deficit: use - eaten, spilt: have + prod - eaten - next };
  };
  // KOLONİ-1: a handful of people would eat three times their ration if every hour were rounded up: a settlement with a kit is
  // metered to the thousandth, less what its garden and its loop give back.
  const need = metered(col, body, st.id, f, d);
  const food = stock(col.food, f.foodProd, need ? need[0] : f.foodUse, f.foodCap);
  // In kilograms where people live by the portion, in whole tonnes elsewhere (what is over a tonne there just lies).
  const liquid = need ? stock(solventKg(col), f.liquidProd * 1000, need[1], Math.round(f.liquidCap * 1000)) : stock(col.liquid, f.liquidProd, f.liquidUse, f.liquidCap);
  bookLife('colony', col.bodyId, 'made', f.foodProd * RATION_KG, f.liquidProd * 1000);
  bookLife('colony', col.bodyId, 'used', food.deficit - (need ? need[0] : f.foodUse), need ? liquid.deficit - need[1] : 1000 * (liquid.deficit - f.liquidUse));
  if (food.spilt || liquid.spilt) bookLife('colony', col.bodyId, 'spilt', -food.spilt, -liquid.spilt * (need ? 1 : 1000));
  col.food = food.next;
  if (need) moveSolvent(col, liquid.next - solventKg(col));
  else col.liquid = liquid.next;
  // A ration that was due and not there stays due: eight people need one only every few hours, and in between they are hungry all the same.
  if (need && (food.deficit || liquid.deficit)) {
    const left = col.sip ?? [0, 0];
    col.sip = [food.deficit ? 23_999 : left[0], liquid.deficit ? 23_999 : left[1]];
  }

  // Wild harvest and grazing remove real cover.
  for (const p of f.plan) {
    p.sec.flora = Math.max(0, p.sec.flora - p.floraTake - p.graze);
    p.sec.fauna = Math.max(0, p.sec.fauna - p.faunaTake);
  }
  for (const sec of body.sectors) if (sec.owner === st.id && col.harvest[String(sec.index)] === 'restore') restore.set(sec, f.staffing.build);

  const before = col.health;
  let dh: number;
  if (food.deficit > 0 || liquid.deficit > 0) {
    const loss = (food.deficit ? 2 + Math.floor((food.deficit * 10) / Math.max(1, f.foodUse)) : 0) + (liquid.deficit ? 3 + Math.floor((liquid.deficit * 15) / Math.max(1, need ? Math.round(f.liquidUse * 1000) : f.liquidUse)) : 0);
    dh = -Math.ceil((loss * stress) / 1000);
  } else dh = 5;
  dh -= Math.ceil((f.exposure * stress) / 1000);
  let h = col.health + dh;
  if (h > f.healthCeil) h = Math.max(f.healthCeil, Math.min(col.health, h) - 2);
  col.health = clamp(h, 0, 1000);
  if (before >= 700 && col.health < 700) events.push({ type: 'shortage', stateId: st.id, bodyId: col.bodyId, food: food.deficit > 0, liquid: liquid.deficit > 0 });

  col.welfare = col.welfare < f.welfareTarget ? Math.min(f.welfareTarget, col.welfare + 10) : Math.max(f.welfareTarget, col.welfare - 10);
  col.hunger = food.deficit > 0 ? col.hunger + 1 : Math.max(0, col.hunger - 2);

  // Predator food crisis (F3.0-03): rare, with cooldown and hysteresis; prevented by default.
  if (d.metabolism === 'heterotroph' && d.diet !== 'herbivore' && col.hunger >= CRISIS_HUNGER_HOURS && (col.crisisTick < 0 || state.tick - col.crisisTick >= CRISIS_COOLDOWN_TICKS)) {
    // Only when hunting cannot cover even half the need (prey scarce, protected or out of reach).
    if (f.foodWild * 2 < f.foodUse) {
      col.crisisTick = state.tick;
      if (st.life!.crisis === 'allow') {
        // Not a food source: the cost is population, health and welfare only.
        const lost = -distributePopulation(body, st.id, -Math.floor((f.population * 20) / 1000));
        col.welfare = Math.max(0, col.welfare - 300);
        col.health = Math.max(0, col.health - 30);
        events.push({ type: 'lifeCrisis', stateId: st.id, bodyId: col.bodyId, kind: 'violence', lost });
      } else {
        col.welfare = Math.max(0, col.welfare - 150);
        events.push({ type: 'lifeCrisis', stateId: st.id, bodyId: col.bodyId, kind: 'prevented', lost: 0 });
      }
    }
  }
  // Ecology warning: harvested ground stripped below a quarter of its cover, or desertifying.
  if (col.warnTick < 0 || state.tick - col.warnTick >= WARN_COOLDOWN_TICKS) {
    let stripped = 0;
    for (const sec of body.sectors) {
      if (sec.owner !== st.id || floraCap(body, sec) === 0 || isLiquidSector(body, sec)) continue;
      if (sec.soil < 700 || sec.flora * 4 < wildFloraCap(body, sec, fieldsOf(d, sec))) stripped++;
    }
    if (stripped > 0) {
      col.warnTick = state.tick;
      events.push({ type: 'ecologyWarning', stateId: st.id, bodyId: col.bodyId, sectors: stripped });
    }
  }
  const order = laborOrder(col.labor);
  col.jobs = smoothJobs(col.jobs, f.targetJobs, f.workforce, order, f.demand);
  const scale = goalScale(f.population);
  if (scale > 1000) col.scale = scale;
  else delete col.scale;
  return f;
}

/**
 * KOMPLEKS-3 (DEC-0077): a colony keeps stock for its own size. The default targets hold up to 25,000 people and
 * then grow with the square root of the population (50k ×1.4, 500k ×4.5), so automation of a large colony goes on
 * finding work instead of stopping at the stock of a village. A target set by hand is never scaled.
 */
export function goalScale(population: number): number {
  let r = Math.floor(Math.sqrt(population * 40));
  while (r * r > population * 40) r--;
  return Math.max(1000, r);
}
/** Daily births and deaths of a colony. */
function applyColonyDay(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows): void {
  const body = findBody(state, col.bodyId)!;
  const d = designOf(state, st.id);
  let rate10k = 0;
  if (col.health < 700) rate10k = -Math.min(500, Math.max(10, 700 - col.health));
  else {
    const fed = (f.foodProd >= f.foodUse || col.food >= f.foodUse * 72) && (f.liquidProd >= f.liquidUse || solventT(col) >= f.liquidUse * 72);
    if (fed && col.welfare >= 300 && f.population < f.housing) {
      const healthF = Math.min(1000, (col.health - 700) * 5);
      const welfareF = Math.min(700, col.welfare - 300);
      rate10k = Math.floor((LIFECYCLE_RULES[d.lifecycle].growth10k * SPECIES_ECO[d.biochem].growth * healthF * welfareF) / (1000 * 1000 * 700));
    }
  }
  if (rate10k === 0) return;
  col.carry += Math.trunc((f.population * rate10k) / 10);
  let whole = Math.trunc(col.carry / 1000);
  if (whole > 0) whole = Math.min(whole, Math.max(0, f.housing - f.population));
  if (whole === 0) {
    if (rate10k > 0 && f.population >= f.housing) col.carry = 0;
    return;
  }
  const applied = distributePopulation(body, st.id, whole);
  col.carry -= applied * 1000;
  if (applied === 0) col.carry = 0;
}

/** Native ecology per hour on living worlds: regrowth, fauna, soil (F3.0-04). */
function updateEcology(state: GameState, active: ReadonlySet<Id>, restore: ReadonlyMap<Sector, number>, hour: number): void {
  for (const body of state.bodies) {
    const life = body.climate?.life;
    if (!life) continue;
    const nat = NATIVE_ECO[life];
    for (const sec of body.sectors) {
      const cap0 = floraCap(body, sec);
      if (cap0 === 0) {
        sec.flora = 0;
        sec.fauna = 0;
        continue;
      }
      const d = sec.owner !== null && active.has(sec.owner) ? designOf(state, sec.owner) : null;
      const wcap = wildFloraCap(body, sec, d ? fieldsOf(d, sec) : 0);
      const w = weatherAt(body, sec.index, hour);
      const wmod = 1000 + Math.floor(((w.regrowth - 1000) * nat.weather) / 1000);
      const restoring = restore.get(sec) ?? 0;
      let rate = Math.floor((20 * nat.regrowth * wmod) / 1_000_000);
      rate += Math.floor((rate * restoring) / 1000);
      let f = sec.flora;
      if (f < wcap) f += Math.ceil(((wcap - f) * rate) / 1000);
      sec.flora = Math.min(wcap, Math.max(0, f));
      const eff = floraCapEff(body, sec);
      const acap = Math.floor((faunaCap(body, sec) * Math.min(1000, eff ? Math.floor((sec.flora * 1000) / eff) : 0)) / 1000);
      let a = sec.fauna;
      if (a < acap) a += Math.ceil(((acap - a) * Math.floor((30 * nat.regrowth) / 1000)) / 1000);
      else if (a > acap) a -= Math.ceil((a - acap) / 20);
      sec.fauna = Math.max(0, a);
      if (isLiquidSector(body, sec)) continue;
      // Soil: stripped ground erodes (desertification); restoration and intact cover rebuild it slowly.
      if (sec.flora * 4 < wcap) sec.soil -= Math.ceil((3 * nat.fragility) / 1000);
      else if (restoring > 0) sec.soil += Math.max(1, Math.floor((4 * restoring) / 1000));
      else if (sec.flora * 10 >= wcap * 6 && hour % 360 === 0) sec.soil += 1;
      sec.soil = clamp(sec.soil, 0, 1000);
    }
  }
}

/**
 * Hourly life step (F4.0-01 clock): runs after the tick counter has advanced,
 * once `state.tick` reaches `state.lifeNext` (an hour boundary). The boundary,
 * not the current tick, defines the hour and the day, so a world loaded with a
 * pending boundary processes it once, late by at most one tick, never twice.
 */
export function updateLife(state: GameState, events: TickEvent[]): number {
  if (state.tick < state.lifeNext) return -1;
  const hour = state.lifeNext;
  state.lifeNext = hour + LIFE_PERIOD_TICKS;
  const active = new Set<Id>();
  for (const st of state.states) if (st.life) active.add(st.id);
  if (active.size === 0) return -1;
  const presence = new Map<Id, Set<Id>>();
  for (const id of active) presence.set(id, new Set());
  for (const body of state.bodies) for (const sec of body.sectors) if (sec.owner !== null && active.has(sec.owner)) presence.get(sec.owner)!.add(body.id);
  const daily = hour % DAY_TICKS === 0;
  const restore = new Map<Sector, number>();
  for (const st of state.states) {
    if (!st.life) continue;
    syncColonies(state, st, presence.get(st.id)!, events);
    for (const col of st.life.colonies) {
      const f = applyColonyHour(state, st, col, events, restore, hour);
      if (daily) applyColonyDay(state, st, col, f);
    }
  }
  updateEcology(state, active, restore, hour);
  return hour;
}

/** Political-risk hook for later packages (F4 politics): 0..1000, rises as welfare falls below 450. */
export function unrestRisk(col: Pick<Colony, 'welfare'>): number {
  return Math.max(0, Math.min(1000, (450 - col.welfare) * 2));
}
