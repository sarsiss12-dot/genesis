/**
 * Physical local economy of species worlds (F4.0-02..07, DEC-0028).
 *
 * - Materials live in colony stocks (state + body). Nothing moves between
 *   bodies (cargo is F8); inside one body logistics stays abstract. Classic
 *   worlds (life null) keep the F0 global stock and instant build.
 * - Deposits are seeded per sector (surface and underground). A state sees a
 *   site estimate in explored sectors and exact, minable amounts only after
 *   an analysis (scout survey; the start land is analysed).
 * - Mines extract over time with workers, power and storage room; reserves
 *   deplete per the world's depletion setting. Rare/strategic resources stay
 *   locked until technology (F5).
 * - Recipes (one central table) turn ore into refined materials and
 *   components in refineries and workshops, toward target stocks, never
 *   draining inputs below a floor; every stop has a stated reason.
 * - The power grid: generators, pylons and batteries on owned sectors form
 *   components by ring distance (0/360 wrap); consumers near a node draw from
 *   their component; shortages are shed by priority, fairly inside a class.
 *   Basic life buildings (farms, pumps, housing, storage, administration)
 *   need no grid power, so no colony loses its food when the grid is added.
 * - Building is a work order: materials are reserved atomically when the
 *   order is accepted, consumed as worker-hours progress, refunded (unused
 *   part) on cancel; damage destroys progress. Sector capacity follows the
 *   body's size and slope.
 * - Zones automate building with the same validation and real resources.
 * Integer arithmetic throughout (deterministic). Values are game-scale
 * assumptions pending playtests.
 */
import { worldBlock } from './camps';
import { campCharge, campHour, hasCamp } from './campWork';
import { mineOptions, planMines, type DigLedger } from './mining';
import { buriedRead } from './veins';
import { siteArt } from './sites';
import { crowds, findComplex, freeModules, inSync, newModule, project, PYLON_QUOTA, reconcile, sectorModules, tidy, unitsOf } from './macro';
import { hullOf, moduleScrap, planAuto, type ComplexPlan, applyPlan as applyComplexPlan } from './complexes';
import { hash32, isLiquidSector } from './biosphere';
import { isOcean } from './coords';
import { weatherAt } from './ecology';
import { FLUID_SPEC, PROFILE_LABEL, PROFILE_PERMILLE, TANK_T, tankProfile, type Fluid } from './fluids';
import { activeOrders, canRanch, colonyFlows, type ColonyFlows, FARM_YIELD, farmGain, foodBuildingName, pumpYield, RANCH_LIQUID, RANCH_UPKEEP, ranchGain, ORDER_CREW, PEOPLE_PER_HOUSING } from './life';
import { findBody } from './orbit';
import { retargetExplorer } from './explore';
import { trainingHour } from './teams';
import { seedRng } from './rng';
import { scaledCost, speciesEffects, type SpeciesDesign } from './species';
import { blockedReason, canBuildIn, designOf } from './speciesRules';
import { generateName } from './names';
import { nextFloat } from './rng';
import { maxUndergroundSlots, UNDERGROUND_BUILDINGS } from './constants';
import type { TickEvent } from './events';
import { observeHour, scopesOf, SKY_TOOLS, type Scope } from './sky';
import { rigless } from './rigs';
import { dockDemand, DOCK_CHARGE_KW, spawnSector, vehicleHour, vehicleProductionHour, statsOf } from './vehicles';
import { hasTech } from './researchState';
import { collectNeed, planCollect, type CollectPlan } from './collect';
import { BRINE, brineDay, brineDraw, COLLECT_PER_TILE, COLLECT_T, ENV, envGrade, envOffers } from './environs';
import { chooseWay, FACILITY_RATE, LINES, mixQuality, modeOf, PROCESS, processLock, WAY_HOLD_H, waysOf, wishOf, type Line, type Process } from './processes';
import { applyFit, fitCost, planFit, suggestFit } from './fitOrders';
import { crewShare, restHour, type HourOf } from './rest';
import { aimed, demands, finalsHour, holdOf, plantWanted, RECOVERY } from './finals';
import { kitDay, kitRate } from './kits';
import { awaited, carryHome, haulHour, release, setAside } from './haul';
import { investDay } from './haulView';
import { askAt, book, fuelCap, giveBack, groundId, handOf, lies, onHand, openStore, pairs, placeOn, put, Rooms, SOLID_BASE, SOLID_PER_STORAGE, storeCap, storeOf, sumOf, tileStore, useAt } from './stores';
import { applyRework, FILL_T, filling, heapAdd, heapFill, heapMine, planRework, REWORK, type Rework } from './tailings';
import { LAB_ORDER, buildingLock, canCrossBuild, canExcavate, canMineRare, canSeparate, claimSite, labOutput, LAB_TYPES, LAB_RATE, researchHour, capacityFor, LAB_POOL, labsAtWork, OPEN_RATE_MIN_POP, wantsPool, zeroPoints, type LabInput } from './research';
import { addFit, FIT, setDeepFit, clampDeep, colonyRate, deepGain, fittedUnits, gearRate, modulesGain, settleGear, tileRate } from './fits';
import { padBusy, throwKw, yardHour, yardNeed } from './yard';
import {
  BUILDING_TYPES,
  MATERIALS,
  RARE_RESOURCES,
  RESOURCES,
  SCIENCE_POOLS,
  type Body,
  type BuildingMap,
  type BuildingType,
  type Colony,
  type GameState, type JobMap,
  type Id,
  type Material,
  type MaterialMap,
  type ModuleTier,
  type PoliticalState,
  type PowerUse,
  type SciencePoints,
  type Resource,
  type Sector,
  type Unit,
  type WorkOrder,
  type Zone,
  type ZoneTemplate,
  type ZoneKind,
} from './types';

// ---------------------------------------------------------------- catalogue

export const MATERIAL_LABEL: Record<Material, string> = {
  water: 'Su',
  silicate: 'Silikat (taş)',
  carbon: 'Karbon',
  iron: 'Demir',
  nickel: 'Nikel',
  iridium: 'İridyum',
  platinum: 'Platin',
  copper: 'Bakır',
  aluminum: 'Alüminyum',
  titanium: 'Titanyum',
  tungsten: 'Tungsten',
  gold: 'Altın',
  lithium: 'Lityum',
  uranium: 'Uranyum',
  silicon: 'Silisyum',
  magnesium: 'Magnezyum',
  phosphate: 'Fosfat',
  boron: 'Bor',
  rareEarth: 'Nadir toprak',
  steel: 'Yapısal alaşım',
  wire: 'İletken tel',
  alloy: 'Hafif alaşım',
  components: 'Bileşen',
  fuel: 'Sentetik yakıt',
  biomass: 'Endüstriyel biyokütle',
  block: 'İnşaat bloğu',
  highAlloy: 'Dayanımlı alaşım',
  refractory: 'Isıya dayanıklı malzeme',
  semiconductor: 'Yarı iletken',
  ceramic: 'Seramik ve optik',
  composite: 'Kompozit',
  cell: 'Enerji hücresi',
  nuclearFuel: 'Nükleer yakıt',
};
/** Short colour-blind-safe glyphs for deposits/materials (shape + letter, not colour alone). */
export const MATERIAL_GLYPH: Record<Material, string> = {
  water: '≈S', silicate: '▲Ta', carbon: '●C', iron: '■Fe', nickel: '■Ni', iridium: '◆Ir', platinum: '◆Pt', copper: '■Cu', aluminum: '■Al', titanium: '■Ti', tungsten: '◆W', gold: '◆Au', lithium: '◆Li', uranium: '◆U', silicon: '◇Si', magnesium: '■Mg', phosphate: '●P', boron: '●B', rareEarth: '◆NT', steel: '▣Ya', wire: '∿Te', alloy: '▣Al', components: '⚙Bi', fuel: '▽Yk', biomass: '❀Bk', block: '▤Bl', highAlloy: '▣Da', refractory: '▥Is', semiconductor: '▦Yi', ceramic: '◎Se', composite: '▧Ko', cell: '▮Hü', nuclearFuel: '☢Nü',
};

/** Locked until technology (F5): rare/strategic resources, and liquids (pumps/tanks, not mines). */
export function lockedReason(m: Material, st?: Pick<PoliticalState, 'research'>): string | null {
  if ((RARE_RESOURCES as readonly string[]).includes(m) && !(st && canMineRare(st))) return 'araştırma gerekli: Nadir element çıkarımı';
  if (m === 'water') return 'sıvılar madenle değil pompa/tankla alınır (tank F4 sonrası)';
  return null;
}
export const MINABLE: readonly Resource[] = RESOURCES.filter((r) => lockedReason(r) === null);
const MINABLE_RARE: readonly Resource[] = RESOURCES.filter((r) => r !== 'water');
/** Resources the state's mines may extract (rare ones after research, F5.0-04). */
export function minableFor(st: Pick<PoliticalState, 'research'>): readonly Resource[] {
  return st.research && !canMineRare(st) ? MINABLE : st.research ? MINABLE_RARE : MINABLE;
}

/** Default target stocks: mining and production run toward these (player-adjustable per colony). */
export const DEFAULT_TARGETS: Readonly<MaterialMap> = { silicate: 3000, iron: 1500, carbon: 600, nickel: 200, copper: 800, aluminum: 400, titanium: 200, steel: 400, wire: 200, alloy: 100, components: 100, fuel: 60, biomass: 0, block: 40, highAlloy: 20, refractory: 20, semiconductor: 15, ceramic: 20, composite: 10, cell: 15, nuclearFuel: 0 };
/** Raw matter only the further classes ask for: a mine or collector that serves the basics as well takes it last. */
export const SIDE_RAW: ReadonlySet<Material> = new Set<Material>(['silicon', 'magnesium', 'boron', 'phosphate']);
const BASIC_RAW = ['silicate', 'iron', 'carbon', 'copper'] as const;
export const basicShort = (col: Colony, stock: Record<string, number>): boolean => BASIC_RAW.some((m) => (stock[m] ?? 0) < lowMark(col, m));
/** The stock a colony works toward: the player's own target or the default, raised by what final orders ask for (`own`: without them). */
export function targetOf(col: Colony, m: Material, own = false): number {
  const base = col.targets[m] ?? Math.floor(((DEFAULT_TARGETS[m] ?? 0) * (col.scale ?? 1000)) / 1000);
  // ENDÜSTRİ-2.1: a target of 0 the player set is a lock no order opens.
  if (own || col.targets[m] === 0) return base;
  const probe = col.yard ? yardNeed(col, m) : 0;
  return Math.max(base, col.need?.[m] ?? 0) + probe;
}
/** ENDÜSTRİ-2: silicon is looked for once a colony can use it: for chips, or in place of the carbon it lacks. No target of its own before. */
export function wantOf(st: Pick<PoliticalState, 'research'>, col: Colony, m: Material): number {
  const t = targetOf(col, m);
  return m === 'silicon' && !t && col.targets.silicon === undefined && (hasTech(st, 'B_MATERIALS') || handOf(col, 'carbon') < INPUT_FLOOR) ? Math.floor((300 * (col.scale ?? 1000)) / 1000) : t;
}
/** Raw inputs are never refined below this (critical construction material stays available). */
export const INPUT_FLOOR = 150;
/** F6.3-CLOSE-03: the stock under which mining automation sees a shortage: a third of the target, or the reserve. */
export const lowMark = (col: Colony, m: Material): number => Math.max(Math.floor(targetOf(col, m, true) / 3), col.reserves?.[m] ?? 0, col.need && col.targets[m] !== 0 ? (col.need[m] ?? 0) : 0);

/** ENDÜSTRİ-1: refinery work (thousandths of a batch) per tonne of by-product, and the most it may take of an hour. */
export const SEPARATE_WORK = 250;
export const SEPARATE_SHARE = 500;
/** Tonnes of by-products a colony's refineries can separate in an hour: their real workers, power and time. */
function separation(st: PoliticalState, body: Body, col: Colony, f: Pick<ColonyFlows, 'staffing' | 'efficiency'>, grid: GridResult): number {
  if (!canSeparate(st)) return 0;
  let work = 0;
  // BİLİM-1: only refineries with a separation module.
  for (const sec of body.sectors) {
    if (sec.owner !== st.id || !count(sec, 'refinery')) continue;
    let v = 0;
    for (const layer of ['surface', 'underground'] as const) {
      const c = fittedUnits(sec, 'refinery', 'separator', layer);
      if (c) v += c * Math.floor((powerAt(grid, sec.index, 'refinery', layer) * (1000 - sec.damage)) / 1000);
    }
    work += Math.floor((v * crewShare(col, 'refinery', sec.index)) / 1000);
  }
  return Math.floor((work * FACILITY_RATE.refinery * f.staffing.industry * f.efficiency * SEPARATE_SHARE) / (1_000_000 * 1000 * SEPARATE_WORK));
}

/** Species-world building costs (tonnes) and work (worker-hours). */
/** F6.1-03: steel/wire a workshop leaves while the colony has no refinery (a pylon + a generator + spare). */
export const WORKSHOP_KEEP: Partial<Record<Material, number>> = { steel: 60, wire: 30 };
export const BUILD_COST_V2: Record<BuildingType, MaterialMap> = {
  farm: { silicate: 50 },
  housing: { silicate: 80 },
  storage: { silicate: 60 },
  admin: { silicate: 100, steel: 10 },
  pump: { silicate: 30, steel: 20 },
  mine: { silicate: 20, steel: 30 },
  workshop: { silicate: 40, steel: 30 },
  refinery: { silicate: 60, iron: 40 },
  solar: { silicate: 40, wire: 10 },
  geothermal: { silicate: 40, steel: 40 },
  battery: { steel: 20, wire: 10 },
  pylon: { steel: 5, wire: 5 },
  launchpad: { silicate: 200, steel: 300, components: 20 },
  ranch: { silicate: 60, steel: 10 },
  tank: { silicate: 20, steel: 30 },
  biolab: { silicate: 60, steel: 15 },
  techlab: { silicate: 50, steel: 25 },
  observatory: { silicate: 60, steel: 20, wire: 5 },
  collector: { silicate: 40, steel: 10 },
  reactor: { silicate: 150, steel: 120, wire: 20, components: 20 },
};
export const BUILD_WORK: Record<BuildingType, number> = { farm: 4000, housing: 6000, storage: 4000, admin: 10000, pump: 5000, mine: 8000, workshop: 10000, refinery: 12000, solar: 5000, geothermal: 10000, battery: 5000, pylon: 1500, launchpad: 40000, ranch: 5000, tank: 4000, biolab: 6000, techlab: 6000, observatory: 7000, collector: 6000, reactor: 30000 };
export const EXCAVATE_COST_V2: MaterialMap = { silicate: 40, steel: 20 };
export const EXCAVATE_WORK = 12000;
/** KOMPLEKS-3.1: a gallery under the sea bed (sealed shaft, pumps): materials and work, permille of one on land. */
export const SEABED_DIG_PERMILLE = 1500;
/** Demolition takes this share of the build work and returns this share of the materials. */
export const DEMOLISH_WORK_PERMILLE = 250;
export const SCRAP_PERMILLE = 500;
/** Buildings whose loss endangers the colony (bulk demolish asks for confirmation). */
export const CRITICAL_BUILDINGS: readonly BuildingType[] = ['farm', 'ranch', 'pump', 'housing', 'storage', 'admin', 'solar', 'geothermal', 'reactor'];

export function buildCostV2(d: SpeciesDesign, b: BuildingType): MaterialMap {
  const p = speciesEffects(d).buildCost;
  const out: MaterialMap = {};
  for (const [m, v] of Object.entries(BUILD_COST_V2[b]) as [Material, number][]) out[m] = p === 1000 ? v : scaledCost(v, p);
  return out;
}

// ------------------------------------------------------------------ helpers

export function addMat(map: MaterialMap, m: Material, amount: number): void {
  const v = (map[m] ?? 0) + amount;
  if (v === 0) delete map[m];
  else map[m] = v;
}
export function total(map: MaterialMap): number {
  let t = 0;
  for (const v of Object.values(map)) t += v ?? 0;
  return t;
}
export function has(stock: MaterialMap, cost: MaterialMap, times = 1): boolean {
  for (const [m, v] of Object.entries(cost) as [Material, number][]) if ((stock[m] ?? 0) < v * times) return false;
  return true;
}
export function missing(stock: MaterialMap, cost: MaterialMap): string {
  return (Object.entries(cost) as [Material, number][])
    .filter(([m, v]) => (stock[m] ?? 0) < v)
    .map(([m, v]) => `${MATERIAL_LABEL[m]} ${stock[m] ?? 0}/${v}`)
    .join(', ');
}
/** Keep maps canonical: materials in catalogue order. */
export function canonicalMats(map: MaterialMap): MaterialMap {
  const out: MaterialMap = {};
  for (const m of MATERIALS) if (map[m]) out[m] = map[m];
  return out;
}
const ring = (a: number, b: number, n: number) => {
  const d = Math.abs(a - b) % n;
  return Math.min(d, n - d);
};
/** Sector indices of an inclusive range that may wrap past 0/360. */
export function rangeSectors(from: number, to: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0, i = from; k < n; k++, i = (i + 1) % n) {
    out.push(i);
    if (i === to) break;
  }
  return out;
}
export function inRange(i: number, from: number, to: number): boolean {
  return from <= to ? i >= from && i <= to : i >= from || i <= to;
}

// ------------------------------------------------------------------ geology

const GEO_RES: readonly { r: Resource; chance: number; surf: number; deep: number }[] = [
  { r: 'carbon', chance: 600, surf: 400, deep: 600 },
  { r: 'copper', chance: 450, surf: 500, deep: 2500 },
  { r: 'aluminum', chance: 400, surf: 600, deep: 3000 },
  { r: 'titanium', chance: 200, surf: 200, deep: 1200 },
  { r: 'tungsten', chance: 80, surf: 0, deep: 300 },
  { r: 'gold', chance: 50, surf: 20, deep: 80 },
  { r: 'lithium', chance: 90, surf: 100, deep: 400 },
  { r: 'uranium', chance: 60, surf: 0, deep: 200 },
];
function geoSeed(state: Pick<GameState, 'config'>): number {
  return seedRng(state.config.seed, 'geology')[0];
}
/**
 * Seeded deposits of the F4.0 catalogue for species worlds (no RNG draws:
 * hash of seed, body and sector). Additive: existing deposits are kept.
 * Every rocky body differs; nothing guarantees riches.
 */
export function applyGeology(state: Pick<GameState, 'config' | 'bodies'>): void {
  const g = geoSeed(state);
  for (const body of state.bodies) {
    if (body.surfaceKind !== 'rocky') continue;
    // Body-wide character: some worlds are metal-poor, some rich.
    const richness = 400 + (hash32(g, body.id, 7) % 1200);
    for (const sec of body.sectors)
      GEO_RES.forEach((x, k) => {
        const h = hash32(g ^ (k * 0x9e37), body.id * 4096 + sec.index, 11);
        if (h % 1000 >= x.chance) return;
        const amt = (v: number, salt: number) => Math.floor((v * richness * (200 + (hash32(h, salt) % 1600))) / 1_000_000);
        const s = x.surf ? amt(x.surf, 1) : 0;
        const d = amt(x.deep, 2);
        if (s > 0) sec.surface[x.r] = (sec.surface[x.r] ?? 0) + s;
        if (d > 0) sec.underground[x.r] = (sec.underground[x.r] ?? 0) + d;
      });
  }
}
/** Minimum starter deposits in a colony's first sector: the basic build/energy chain is reachable. */
export const STARTER_DEPOSITS: Readonly<Partial<Record<Resource, number>>> = { silicate: 3000, iron: 2500, carbon: 800, copper: 1200 };
export function guaranteeStarter(sec: Sector): void {
  for (const [r, v] of Object.entries(STARTER_DEPOSITS) as [Resource, number][]) if ((sec.surface[r] ?? 0) < v) sec.surface[r] = v;
  sec.surface = canonicalRes(sec.surface);
}
function canonicalRes<T extends Partial<Record<Resource, number>>>(m: T): T {
  const out = {} as T;
  for (const r of RESOURCES) if (m[r]) (out as Partial<Record<Resource, number>>)[r] = m[r];
  return out;
}

export function isAssayed(st: Pick<PoliticalState, 'assayed'>, bodyId: Id, sector: number): boolean {
  if (!st.assayed) return true;
  return st.assayed[String(bodyId)]?.includes(sector) ?? false;
}
export function assay(st: PoliticalState, bodyId: Id, sector: number): void {
  if (!st.assayed) return;
  const k = String(bodyId);
  const list = st.assayed[k] ?? [];
  if (list.includes(sector)) return;
  list.push(sector);
  list.sort((a, b) => a - b);
  st.assayed[k] = list;
  st.assayed = Object.fromEntries(Object.entries(st.assayed).sort((a, b) => Number(a[0]) - Number(b[0])));
}
/** K2-1: whether the state scanned the underground layer of a sector. */
export function isDeepAssayed(st: Pick<PoliticalState, 'assayed' | 'deep'>, bodyId: Id, sector: number): boolean {
  if (!st.assayed) return true;
  return st.deep?.[String(bodyId)]?.includes(sector) ?? false;
}
export const layerAssayed = (st: Pick<PoliticalState, 'assayed' | 'deep'>, bodyId: Id, sector: number, layer: 'surface' | 'underground') => (layer === 'surface' ? isAssayed(st, bodyId, sector) : isDeepAssayed(st, bodyId, sector));
/** Record a deep scan; `full`: made with instruments that reach the deepest veins (KOMPLEKS-2.1). */
export function assayDeep(st: PoliticalState, bodyId: Id, sector: number, full = false): void {
  if (!st.assayed) return;
  const k = String(bodyId);
  for (const key of full ? (['deep', 'deepest'] as const) : (['deep'] as const)) {
    const list = st[key]?.[k] ?? [];
    if (list.includes(sector)) continue;
    st[key] = Object.fromEntries(Object.entries({ ...st[key], [k]: [...list, sector].sort((a, b) => a - b) }).sort((a, b) => Number(a[0]) - Number(b[0])));
  }
}
/** Whether the state's instruments reach below SHALLOW_M today. It opens no scanned tile by itself: that takes a new scan. */
export const fullDepth = (st: Pick<PoliticalState, 'research'>): boolean => hasTech(st, 'C_INSTRUMENTS');
/** Nothing more to learn from another analysis of this layer today (a deeper signal the instruments now reach is work left). */
export function surveyDone(st: PoliticalState, body: Body, sector: number, layer: 'surface' | 'underground'): boolean {
  if (!layerAssayed(st, body.id, sector, layer)) return false;
  if (layer === 'surface' || !body.geology || !fullDepth(st)) return true;
  return RESOURCES.every((r) => !(body.sectors[sector]!.underground[r] ?? 0) || buriedRead(st, body, sector, r));
}
/**
 * K2-1 discovery registry: every resource an analysis of this layer identifies for the first time is
 * recorded once per state. `tick` -1 marks what was known from the start. Returns the new ones.
 */
export function noteFound(st: PoliticalState, body: Body, sector: number, layer: 'surface' | 'underground', tick: number): Resource[] {
  const sec = body.sectors[sector]!;
  const map = layer === 'surface' ? sec.surface : sec.underground;
  const fresh = RESOURCES.filter((r) => (map[r] ?? 0) > 0 && !st.found?.[r] && (layer === 'surface' || buriedRead(st, body, sector, r)));
  for (const r of fresh) (st.found ??= {})[r] = { tick, bodyId: body.id, sector, layer };
  if (fresh.length) st.found = canonicalRes(st.found! as Partial<Record<Resource, never>>);
  return fresh;
}
/** K2-1: own start sectors whose surface is analysed from the beginning: every mine's and its neighbours'. */
export function startSampled(body: Body, owner: Id): number[] {
  const n = body.sectors.length;
  const mines = body.sectors.filter((s) => s.owner === owner && (s.buildings.mine ?? 0) > 0).map((s) => s.index);
  return body.sectors.filter((s) => s.owner === owner && mines.some((m) => ring(m, s.index, n) <= 1)).map((s) => s.index);
}
/** Starting knowledge: what the start stock and the analysed start land hold is no discovery. */
export function startFound(st: PoliticalState, body: Body, sectors: readonly number[], stock: MaterialMap): void {
  for (const i of sectors) noteFound(st, body, i, 'surface', -1);
  for (const r of RESOURCES) if ((stock[r] ?? 0) > 0) (st.found ??= {})[r] ??= { tick: -1, bodyId: body.id, sector: sectors[0] ?? 0, layer: 'surface' };
  if (st.found) st.found = canonicalRes(st.found as Partial<Record<Resource, never>>);
}
/** Site estimate of an explored but unanalysed deposit: order of magnitude only. */
export function siteEstimate(v: number): number {
  if (v <= 0) return 0;
  let p = 1;
  while (p * 10 <= v) p *= 10;
  return p;
}
/** Survey (sample + analysis) time of a scout at its sector. */
export const SURVEY_TICKS = 360;
/** Survey time of a state's scouts (field sample kits from a bench shorten it: sim/fits). */
export function surveyTicks(st: Pick<PoliticalState, 'research'>): number {
  return Math.floor((SURVEY_TICKS * 1000) / gearRate(st, 'survey'));
}

/** K2-1: the underground scan (borehole and seismic line) is its own, longer work. */
export const DEEP_SURVEY_TICKS = 720;
export function deepSurveyTicks(st: Pick<PoliticalState, 'research'>): number {
  return Math.floor((DEEP_SURVEY_TICKS * 1000) / gearRate(st, 'survey'));
}
export const unitSurveyTicks = (st: Pick<PoliticalState, 'research'>, u: Pick<Unit, 'surveyDeep'>): number => (u.surveyDeep ? deepSurveyTicks(st) : surveyTicks(st));
/** Why a state cannot scan the underground yet (null: it can). The unit still needs its probe. */
export const deepScanLock = (st: Pick<PoliticalState, 'research'>): string | null => (hasTech(st, 'B_DEEP_SURVEY') ? null : 'derin tarama için araştırma gerekir: Katmanlı sondaj');

/**
 * A reliable first power source for every habitat (no closed loop): solar
 * where the star shines on livable ground, otherwise geothermal or a
 * hydrothermal vent, plus a pylon (F4.0-05). Used by the start and by the
 * v6 -> v7 migration (a stated compatibility grant, DEC-0028).
 */
export function grantStarterGrid(d: SpeciesDesign, body: Body, sec: Sector, col?: Colony): void {
  const light = (body.climate?.fluxPermille ?? 0) >= 500 && !isOcean(body, sec) && d.habitat !== 'subterranean';
  if (light) {
    // F5.0-01 (KI-0038): solar is only daytime, so a solar start gets enough collectors for the
    // daily mean and charged batteries for the first nights (a real, finite buffer; not free power).
    sec.buildings.solar = (sec.buildings.solar ?? 0) + START_SOLAR;
    sec.buildings.battery = (sec.buildings.battery ?? 0) + START_BATTERIES;
    if (col) col.charge[String(sec.index)] = (sec.buildings.battery ?? 0) * BATTERY_KWH;
  } else sec.buildings.geothermal = (sec.buildings.geothermal ?? 0) + 1;
  sec.buildings.pylon = (sec.buildings.pylon ?? 0) + 1;
}
/**
 * F6.3-01 first planned load of a new colony (kW): its start power consumers plus a
 * small lab, and a refinery for a large start (100k+). Not a promise of free power:
 * the start plants are sized so this package keeps STARTER_SPARE_PERMILLE spare.
 */
export function starterPlannedKw(owned: readonly Sector[], pop: number): number {
  let kw = 0;
  for (const sec of owned) for (const u of POWER_USES_L) kw += (layerCount(sec, 'surface', u) + layerCount(sec, 'underground', u)) * POWER_KW[u];
  return kw + POWER_KW.lab + (pop >= 100_000 ? POWER_KW.refinery : 0);
}
export const STARTER_SPARE_PERMILLE = 200;
/** At most this many extra start plants (a 3k colony must not be staffed out by plants). */
export const STARTER_EXTRA_PLANTS = 2;
/** Below this start population no extra plant is added (workforce first). */
export const STARTER_PLANT_MIN_POP = 20_000;
/** Mean output (kW) of a sector's start plants over the first day (solar sampled hourly). */
export function starterMeanKw(state: Pick<GameState, 'config'>, body: Body, secs: readonly Sector[]): number {
  let kw = 0;
  for (const sec of secs) {
    const geo = sec.buildings.geothermal ?? 0;
    if (geo) kw += Math.floor((geo * GEO_KW * geoPotential(state, body, sec)) / 1000);
    const sol = sec.buildings.solar ?? 0;
    if (sol) {
      let sum = 0;
      for (let h = 0; h < 24; h++) sum += solarKw(body, sec, h * 60);
      kw += Math.floor((sol * sum) / 24);
    }
  }
  return kw;
}
/**
 * F6.3-01: the shortest pylon chain from the given node sectors to a sector: new pylon
 * sectors (owned by the state, hops of at most LINK_REACH, wrapping at 0/n, lowest index
 * first on ties), [] when the sector is already within SERVE_REACH of a node, null when no
 * chain over owned sectors reaches it.
 */
export function gridPath(body: Body, ownerId: Id, nodes: readonly number[], target: number): number[] | null {
  const n = body.sectors.length;
  if (nodes.some((x) => ring(x, target, n) <= SERVE_REACH)) return [];
  if (!nodes.length) return null;
  const prev = new Map<number, number>();
  const queue = [...new Set(nodes)].sort((a, b) => a - b);
  for (const x of queue) prev.set(x, -1);
  for (let qi = 0; qi < queue.length; qi++) {
    const c = queue[qi]!;
    const next: number[] = [];
    for (let k = -LINK_REACH; k <= LINK_REACH; k++) if (k) next.push((c + k + n) % n);
    next.sort((a, b) => ring(a, target, n) - ring(b, target, n) || a - b);
    for (const m of next) {
      if (prev.has(m) || body.sectors[m]!.owner !== ownerId) continue;
      prev.set(m, c);
      if (ring(m, target, n) <= SERVE_REACH) {
        const path: number[] = [];
        for (let x = m; prev.get(x) !== -1; x = prev.get(x)!) path.push(x);
        return path.sort((a, b) => a - b);
      }
      queue.push(m);
    }
  }
  return null;
}
/** F6.3-01 grid access of a sector, as the player sees it (own, authorised grid only). */
export type GridAccessKind = 'connected' | 'short' | 'damaged' | 'needsInfra' | 'remote';
export interface GridAccess {
  kind: GridAccessKind;
  text: string;
  /** Serving node sector (connected/short/damaged). */
  node?: number;
  /** New pylon sectors a link needs (needsInfra), pending pylon orders counted as nodes. */
  path: number[];
  /** Serving component: generation, demand and served power this hour (kW). */
  genKw?: number;
  demandKw?: number;
  servedKw?: number;
}
/** Surface node sectors of a colony, plus the sectors of its pending pylon orders when asked. */
export function gridNodes(body: Body, ownerId: Id, col: Colony, withPending: boolean): number[] {
  const out = body.sectors.filter((q) => q.owner === ownerId && isLayerNode(q, 'surface')).map((q) => q.index);
  if (withPending) for (const o of col.orders) if (o.kind === 'build' && o.building === 'pylon' && o.layer === 'surface' && !out.includes(o.sector)) out.push(o.sector);
  return out.sort((a, b) => a - b);
}
/**
 * F6.3-01: grid access of one sector, separated: connected (a node within SERVE_REACH, even
 * with no consumer there yet), short (connected, the grid serves less than its demand),
 * damaged (the serving node's sector is heavily damaged), needsInfra (an owned pylon chain
 * reaches it) and remote (no owned chain). `grid` is the colony's hour result if known.
 */
export function gridAccess(body: Body, ownerId: Id, col: Colony, sector: number, grid?: GridResult): GridAccess {
  const n = body.sectors.length;
  const nodes = gridNodes(body, ownerId, col, false);
  let node = -1;
  for (const x of nodes) if (ring(x, sector, n) <= SERVE_REACH && (node < 0 || ring(x, sector, n) < ring(node, sector, n))) node = x;
  if (node >= 0) {
    const comp = grid?.components.find((c) => c.nodes.includes(node));
    const base = { node, path: [] as number[], ...(comp ? { genKw: comp.genKw, demandKw: comp.demandKw, servedKw: comp.servedKw } : {}) };
    if (body.sectors[node]!.damage > 500) return { ...base, kind: 'damaged', text: `şebeke altyapısı hasarlı: düğüm sektör ${node} (‰${body.sectors[node]!.damage}); önce onarım` };
    if (comp && comp.servedKw < comp.demandKw) return { ...base, kind: 'short', text: `şebekeye bağlı ama kapasite yetersiz: ${comp.servedKw}/${comp.demandKw} kW karşılanıyor` };
    return { ...base, kind: 'connected', text: comp ? `şebeke erişimi var: düğüm sektör ${node} · üretim ${comp.genKw} kW, talep ${comp.demandKw} kW` : `şebeke erişimi var: düğüm sektör ${node}` };
  }
  const path = gridPath(body, ownerId, gridNodes(body, ownerId, col, true), sector);
  if (path === null) return { kind: 'remote', path: [], text: nodes.length ? 'şebekeye uzak: sahip olunan sektörler üzerinden bağlantı yolu yok' : 'şebeke yok: önce bir santral kurun' };
  if (!path.length) return { kind: 'needsInfra', path, text: 'bağlantı hattı sırada: bekleyen düğüm siparişi tamamlanınca bağlanır' };
  return { kind: 'needsInfra', path, text: `bağlantı için altyapı gerekiyor: ${path.length} düğüm (sektör ${path.join(', ')})` };
}
export interface StarterCover {
  /** Sectors that received a start pylon (cable node on land or sea floor). */
  pylons: number[];
  /** Livable sectors with no owned link path: own small local node (geothermal + pylon). */
  local: number[];
  /** Extra start plants added for the first planned load. */
  extraPlants: number;
  plannedKw: number;
  meanKw: number;
}
/** Default start plant: one more geothermal in the counts (the world generator places a module instead). */
const countPlant = (sec: Sector): boolean => {
  sec.buildings.geothermal = (sec.buildings.geothermal ?? 0) + 1;
  return true;
};
/**
 * F6.3-01: connect every livable sector of a new colony's first settlement area to the
 * grid at t=0 (worldgen only; loading a save never grants anything). Pylons go only on the
 * state's own sectors, along the shortest chain of LINK_REACH hops from an existing node,
 * wrapping at 0/n; liquid sectors carry a sea-floor cable node (not a settlement). A
 * livable island with no owned path gets its own small local node. Underground layers
 * are not linked: they still need a port (a pylon in their sector, KI-0040 contract).
 * Then the start plants are sized for the first planned load with 20 % spare.
 */
export function starterGridCover(state: Pick<GameState, 'config'>, body: Body, ownerId: Id, livable: readonly Sector[], pop: number, plant: (sec: Sector) => boolean = countPlant): StarterCover {
  const n = body.sectors.length;
  const owned = body.sectors.filter((q) => q.owner === ownerId);
  const out: StarterCover = { pylons: [], local: [], extraPlants: 0, plannedKw: 0, meanKw: 0 };
  const nodes = () => owned.filter((q) => isLayerNode(q, 'surface')).map((q) => q.index);
  const main = livable[0]!;
  const order = [...livable].sort((a, b) => ring(a.index, main.index, n) - ring(b.index, main.index, n) || a.index - b.index);
  for (const t of order) {
    const ns = nodes();
    const path = gridPath(body, ownerId, ns, t.index);
    if (path === null) {
      plant(t);
      t.buildings.pylon = (t.buildings.pylon ?? 0) + 1;
      out.local.push(t.index);
      continue;
    }
    for (const c of path) {
      const sec = body.sectors[c]!;
      sec.buildings.pylon = (sec.buildings.pylon ?? 0) + 1;
      out.pylons.push(c);
    }
  }
  out.pylons.sort((a, b) => a - b);
  out.plannedKw = starterPlannedKw(owned, pop);
  const need = Math.ceil((out.plannedKw * 1000) / (1000 - STARTER_SPARE_PERMILLE));
  out.meanKw = starterMeanKw(state, body, owned);
  // A small colony gets no extra plant: its few service workers would be taken from mining (F6.1-02).
  while (pop >= STARTER_PLANT_MIN_POP && out.meanKw < need && out.extraPlants < STARTER_EXTRA_PLANTS) {
    if (!plant(main)) break;
    out.extraPlants++;
    out.meanKw = starterMeanKw(state, body, owned);
  }
  return out;
}

/** F5.0-01 start grid of a sunlit habitat: collectors and charged batteries (KI-0038). */
export const START_SOLAR = 3;
export const START_BATTERIES = 2;

/**
 * Split a legacy global stock over colonies by population, exactly
 * (largest remainder, ties by list order). Returns false if there is no colony.
 */
export function distributeLegacyStock(stock: MaterialMap, cols: { col: { stock: MaterialMap }; pop: number }[]): boolean {
  if (!cols.length) return false;
  const popTotal = cols.reduce((a, c) => a + c.pop, 0);
  for (const m of MATERIALS) {
    const v = stock[m] ?? 0;
    if (!v) continue;
    let left = v;
    const den = popTotal || cols.length;
    const parts = cols.map((c, i) => {
      const num = popTotal ? v * c.pop : v;
      const share = Math.floor(num / den);
      left -= share;
      return { i, share, rem: num % den };
    });
    for (const p of [...parts].sort((a, b) => b.rem - a.rem || a.i - b.i)) {
      if (left <= 0) break;
      p.share++;
      left--;
    }
    for (const p of parts) if (p.share) addMat(cols[p.i]!.col.stock, m, p.share);
  }
  for (const c of cols) c.col.stock = canonicalMats(c.col.stock);
  return true;
}

// ----------------------------------------------------------------- capacity

/** Building slots of a surface sector: arc length (body size) and slope (F4.0-06). */
export function sectorCapacity(body: Body, sec: Sector): number {
  const n = body.sectors.length;
  const arcKm = Math.floor((2 * Math.PI * body.radiusKm) / n);
  let cap = Math.max(6, Math.min(300, Math.floor(arcKm / 5)));
  const a = body.sectors[(sec.index + 1) % n]!;
  const b = body.sectors[(sec.index + n - 1) % n]!;
  const slope = Math.max(Math.abs(a.elevationM - sec.elevationM), Math.abs(b.elevationM - sec.elevationM));
  if (slope > 5000) cap = Math.floor(cap / 4);
  else if (slope > 2500) cap = Math.floor(cap / 2);
  return Math.max(2, cap);
}
/** Surface buildings that occupy ground (pylons are masts and take none). */
export function usedSlots(map: BuildingMap): number {
  let n = 0;
  for (const b of BUILDING_TYPES) if (b !== 'pylon') n += map[b] ?? 0;
  return n;
}
function pendingIn(col: Colony, sector: number, layer: 'surface' | 'underground'): number {
  let n = 0;
  for (const o of col.orders) if (o.kind === 'build' && o.sector === sector && o.layer === layer && o.building !== 'pylon') n++;
  return n;
}

// --------------------------------------------------------------------- power

/** Power draw (kW) of consumers; generators' nominal output. */
export const POWER_KW: Record<PowerUse, number> = { mine: 50, refinery: 150, workshop: 80, launchpad: 100, lab: 40 };
export const SOLAR_KW = 150;
export const GEO_KW = 180;
/** ENDÜSTRİ-2: a reactor's output, and how long it runs on a tonne of nuclear fuel. */
export const REACTOR_KW = 1500;
export const REACTOR_HOURS_PER_T = 125;
/** LOJİSTİK-1: hours left of the tonne in the cores of a tile. */
export const reactorKey = (sector: number): string => `reactor@${sector}`;
export const BATTERY_KWH = 1000;
export const BATTERY_KW = 200;
/** Most of a grid's hour (permille of generation and battery power) that docked vehicles with a task are served before the industry. */
export const DOCK_SHARE_PERMILLE = 100;
/** Ring distance (sectors) that links two grid nodes, and that a node serves consumers within. */
export const LINK_REACH = 2;
export const SERVE_REACH = 1;

const NODE_TYPES: readonly BuildingType[] = ['solar', 'geothermal', 'battery', 'pylon', 'reactor'];
const POWER_USES_L = ['mine', 'refinery', 'workshop', 'launchpad', 'lab'] as const;
export const count = (sec: Sector, b: BuildingType) => (sec.buildings[b] ?? 0) + (sec.undergroundBuildings[b] ?? 0);

/** Geothermal / hydrothermal potential of a sector, permille (seeded; vents in liquid are richer). */
export function geoPotential(state: Pick<GameState, 'config'>, body: Body, sec: Sector): number {
  const base = 500 + (hash32(geoSeed(state), body.id * 4096 + sec.index, 23) % 900);
  return isLiquidSector(body, sec) ? base + 200 : base;
}
/** Solar output (kW) of one collector now: star flux x weather light x sun height; nothing at night or underground. */
export function solarKw(body: Body, sec: Sector, tick: number): number {
  const c = body.climate;
  if (!c) return 0;
  const w = weatherAt(body, sec.index, tick);
  // Night side gives nothing (sun is signed, -1000..1000); before F4.1 it gave a negative output.
  return Math.floor((SOLAR_KW * Math.min(1500, c.fluxPermille) * w.light * Math.max(0, w.sun)) / 1_000_000_000);
}

/** What a solar grid lacks: null: generation; 'battery': storage for the night; 'enough': neither. */
function nightPlan(state: GameState, st: PoliticalState, body: Body, col: Colony, grid: GridResult): 'battery' | 'enough' | null {
  const n = (b: 'solar' | 'geothermal' | 'battery') => body.sectors.reduce((a, s) => a + (s.owner === st.id ? layerCount(s, 'surface', b) : 0), 0);
  // Geothermal power runs day and night: only the rest is up to the panels and the batteries.
  const steady = body.sectors.reduce((a, s) => a + (s.owner === st.id && s.buildings.geothermal ? (s.buildings.geothermal * GEO_KW * geoPotential(state, body, s)) / 1000 : 0), 0);
  const demand = Math.max(0, grid.components.reduce((a, c) => a + c.demandKw, 0) - steady);
  // Mean over a turn of the body: the sun is up for half of it and gives 1/π of its height; a fifth is lost to weather.
  const panel = (((SOLAR_KW * Math.min(1500, body.climate?.fluxPermille ?? 0)) / 1000) * 255 * kitRate(col, 'solar')) / 1e9;
  const suns = body.sectors.reduce((a, s) => a + (s.owner === st.id && s.buildings.solar ? layerCount(s, 'surface', 'solar') * tileRate(s, 'solar', 'solar') : 0), 0);
  if (panel * suns < demand * 1.3) return null;
  const hours = Math.min(48, Math.ceil(body.rotationPeriodS / 7200) + 2);
  return !buildingLock(st, 'battery') && n('battery') * BATTERY_KWH < demand * hours ? 'battery' : 'enough';
}

export interface GridComponent {
  /** Node sectors (sorted) and the consumer sectors it serves. */
  nodes: number[];
  served: number[];
  genKw: number;
  demandKw: number;
  servedKw: number;
  batteries: number;
  charge: number;
  capacity: number;
  /** Permille of demand met, per consumer group. */
  satisfaction: Record<PowerUse, number>;
  /**
   * F6.2-01 hour ledger: generation neither served nor stored this hour (kW; the only
   * part a dock may still take), the battery discharge power left this hour, and the
   * charge keys of this component's batteries (a dock draws only from its own grid).
   */
  spareKw: number;
  /** KOMPLEKS-3.1: of what is served, the share booked for docked vehicles that wait to go on with a task (kW). */
  dockKw: number;
  dischargeLeftKw: number;
  chargeKeys: string[];
}
export interface GridResult {
  components: GridComponent[];
  /** Surface consumer sector -> component index (absent: not connected). */
  sectorComp: Map<number, number>;
  /** Underground consumer sector -> component index (through its own node or a port). */
  undergroundComp: Map<number, number>;
  /** Consumer sectors with power buildings but no node in reach. */
  unconnected: number[];
}

/**
 * Layer link contract (F5.0-01, KI-0040). Grid entities are (sector, layer):
 * surface buildings (land or sea floor: a liquid sector's surface layer is its
 * seabed, cables run along the floor, no air transformer needed) and
 * underground buildings. Surface nodes link within LINK_REACH; an underground
 * node or consumer reaches the surface grid only through a vertical port: a
 * pylon (either layer) in its own sector. Without a port the underground part
 * of a sector is an island served only by its own underground nodes; being in
 * the same sector gives no free power. No tunnel network between underground
 * sectors yet (F12). A floating layer is reserved for later ('float').
 */
export type GridLayer = 'surface' | 'underground';
export const hasLayerPort = (sec: Sector) => (sec.buildings.pylon ?? 0) + (sec.undergroundBuildings.pylon ?? 0) > 0;
const layerMap = (sec: Sector, layer: GridLayer) => (layer === 'surface' ? sec.buildings : sec.undergroundBuildings);
/** Count of a power user on a layer; 'lab' counts every science building (F5.0-04), 'mine' the collectors too (ENDÜSTRİ-2). */
const layerCount = (sec: Sector, layer: GridLayer, b: BuildingType | 'lab') => {
  const m = layerMap(sec, layer);
  return b === 'lab' ? (m.biolab ?? 0) + (m.techlab ?? 0) + (m.observatory ?? 0) : b === 'mine' ? (m.mine ?? 0) + (m.collector ?? 0) : (m[b] ?? 0);
};
const isLayerNode = (sec: Sector, layer: GridLayer) => NODE_TYPES.some((b) => layerCount(sec, layer, b) > 0);
const isLayerConsumer = (sec: Sector, layer: GridLayer) => POWER_USES_L.some((b) => layerCount(sec, layer, b) > 0);
/** Battery charge key of a grid entity (surface: sector index; underground: 'u' + index). */
export const chargeKey = (s: number, layer: GridLayer) => (layer === 'surface' ? String(s) : `u${s}`);
const chargeOrder = (k: string) => (k.startsWith('u') ? 1_000_000 + Number(k.slice(1)) : Number(k));

interface TopoEntity {
  s: number;
  layer: GridLayer;
}
interface TopoComp {
  /** Node sectors (sorted, unique) and the consumer sectors it serves (any layer). */
  nodes: number[];
  served: number[];
  ent: TopoEntity[];
  servedEnt: TopoEntity[];
}
const topoCache = new WeakMap<Colony, { sig: string; comps: TopoComp[]; sectorComp: Map<number, number>; undergroundComp: Map<number, number>; unconnected: number[] }>();
/**
 * Grid topology of a colony: surface nodes linked within LINK_REACH (0/360
 * wrap), underground entities through ports, consumers joined to the nearest
 * node within SERVE_REACH (ties: lower index). Derived data, cached per colony
 * and recomputed only when the set of node/consumer/port entities changes.
 */
export function gridTopology(body: Body, owner: Id, col: Colony) {
  const n = body.sectors.length;
  const ents: TopoEntity[] = [];
  const consumers: TopoEntity[] = [];
  const ports: number[] = [];
  for (const sec of body.sectors) {
    if (sec.owner !== owner) continue;
    for (const layer of ['surface', 'underground'] as const) {
      if (isLayerNode(sec, layer)) ents.push({ s: sec.index, layer });
      if (isLayerConsumer(sec, layer)) consumers.push({ s: sec.index, layer });
    }
    if (hasLayerPort(sec)) ports.push(sec.index);
  }
  const sig = `${ents.map((e) => `${e.layer[0]}${e.s}`).join(',')}|${consumers.map((e) => `${e.layer[0]}${e.s}`).join(',')}|${ports.join(',')}`;
  const hit = topoCache.get(col);
  if (hit && hit.sig === sig) return hit;
  const parent = ents.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const join = (i: number, j: number) => {
    const a = find(i);
    const b = find(j);
    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
  };
  const surfPos = new Map<number, number>();
  const ugPos = new Map<number, number>();
  ents.forEach((e, i) => (e.layer === 'surface' ? surfPos : ugPos).set(e.s, i));
  const portSet = new Set(ports);
  // Surface links (linear: each node checks the next LINK_REACH sectors).
  ents.forEach((e, i) => {
    if (e.layer !== 'surface') return;
    for (let k = 1; k <= LINK_REACH; k++) {
      const j = surfPos.get((e.s + k) % n);
      if (j !== undefined) join(i, j);
    }
  });
  /** Nearest surface node entity within SERVE_REACH of sector s (ties: lower sector index), or -1. */
  const nearestSurface = (s: number) => {
    let best = -1;
    let bestD = SERVE_REACH + 1;
    let bestS = Infinity;
    for (const [ns, i] of surfPos) {
      const d = ring(ns, s, n);
      if (d < bestD || (d === bestD && ns < bestS)) {
        bestD = d;
        best = i;
        bestS = ns;
      }
    }
    return best;
  };
  // Vertical ports: an underground node joins the surface grid through a pylon in its sector.
  ents.forEach((e, i) => {
    if (e.layer !== 'underground' || !portSet.has(e.s)) return;
    const j = nearestSurface(e.s);
    if (j >= 0) join(i, j);
  });
  const rootIdx = new Map<number, number>();
  const comps: TopoComp[] = [];
  ents.forEach((e, i) => {
    const r = find(i);
    let c = rootIdx.get(r);
    if (c === undefined) {
      c = comps.length;
      rootIdx.set(r, c);
      comps.push({ nodes: [], served: [], ent: [], servedEnt: [] });
    }
    comps[c]!.ent.push(e);
    if (!comps[c]!.nodes.includes(e.s)) comps[c]!.nodes.push(e.s);
  });
  for (const c of comps) c.nodes.sort((a, b) => a - b);
  const sectorComp = new Map<number, number>();
  const undergroundComp = new Map<number, number>();
  const unconnected: number[] = [];
  for (const e of consumers) {
    const ent = e.layer === 'surface' ? nearestSurface(e.s) : (ugPos.get(e.s) ?? (portSet.has(e.s) ? nearestSurface(e.s) : -1));
    if (ent < 0) {
      if (!unconnected.includes(e.s)) unconnected.push(e.s);
      continue;
    }
    const ci = rootIdx.get(find(ent))!;
    (e.layer === 'surface' ? sectorComp : undergroundComp).set(e.s, ci);
    comps[ci]!.servedEnt.push(e);
    if (!comps[ci]!.served.includes(e.s)) comps[ci]!.served.push(e.s);
  }
  unconnected.sort((a, b) => a - b);
  const v = { sig, comps, sectorComp, undergroundComp, unconnected };
  topoCache.set(col, v);
  return v;
}

/**
 * One hour of the grid. Generation is used first, then batteries; consumer
 * groups are served in the colony's priority order, a short group gets the
 * same share everywhere (fair, deterministic). Surplus charges batteries.
 * commit=false computes the same result without changing stored charge.
 */
export function gridHour(state: GameState, body: Body, st: PoliticalState, col: Colony, hour: number, commit: boolean, staffing: number | JobMap = 1000, powerStaff = 1000): GridResult {
  // F6.1-02: each consumer draws by the staffing of its own job (mines: mining, labs: science, the rest: industry).
  const staffOf = (u: PowerUse): number => (typeof staffing === 'number' ? staffing : u === 'mine' ? staffing.mining : u === 'lab' ? staffing.science : staffing.industry);
  const topo = gridTopology(body, st.id, col);
  const solarOf = (sec: Sector): number => Math.floor((tileRate(sec, 'solar', 'solar') * kitRate(col, 'solar')) / 1000);
  const batOf = (sec: Sector, layer: GridLayer): number => Math.floor((tileRate(sec, 'battery', 'battery', layer) * kitRate(col, 'battery')) / 1000);
  // ENDÜSTRİ-2: reactors run as long as there is fuel: hours left of the tonne in the core, then the stock.
  // LOJİSTİK-1: a reactor burns what lies on its own tile.
  const fuelH = (s: number): number => (col.craft[reactorKey(s)] ?? 0) + lies(col, s, 'nuclearFuel') * REACTOR_HOURS_PER_T;
  const burnt = new Map<number, number>();
  const docks = dockDemand(state, body, st.id, topo.sectorComp, topo.comps.map((c) => c.nodes));
  const components: GridComponent[] = topo.comps.map((c, ci) => {
    let gen = 0;
    let batteries = 0;
    let charge = 0;
    let capacity = 0;
    /** Room of the batteries of an entity (kWh). */
    const holds = new Map<string, number>();
    for (const e of c.ent) {
      const sec = body.sectors[e.s]!;
      const ok = 1000 - sec.damage;
      // F6.2-01: a staffed power plant generates by the staffing of its workers (energy job, 0 workers = 0 kW).
      const sol = e.layer === 'surface' ? (sec.buildings.solar ?? 0) : 0;
      if (sol) gen += Math.floor((Math.floor((Math.floor((sol * solarKw(body, sec, hour) * ok) / 1000) * solarOf(sec)) / 1000) * powerStaff) / 1000);
      const geo = layerCount(sec, e.layer, 'geothermal');
      if (geo) gen += Math.floor((Math.floor((geo * GEO_KW * geoPotential(state, body, sec) * ok) / 1_000_000) * powerStaff) / 1000);
      const core = sec.buildings.reactor && e.layer === 'surface' ? Math.min(sec.buildings.reactor, fuelH(e.s)) : 0;
      if (core && powerStaff > 0) {
        gen += Math.floor((core * REACTOR_KW * ok * powerStaff) / 1_000_000);
        burnt.set(e.s, core);
      }
      const bat = layerCount(sec, e.layer, 'battery');
      batteries += bat;
      if (bat) {
        const room = Math.floor((bat * BATTERY_KWH * batOf(sec, e.layer)) / 1000);
        holds.set(chargeKey(e.s, e.layer), room);
        capacity += room;
        charge += Math.min(col.charge[chargeKey(e.s, e.layer)] ?? 0, room);
      }
    }
    const want: Record<PowerUse, number> = { mine: 0, refinery: 0, workshop: 0, launchpad: 0, lab: 0 };
    for (const e of c.servedEnt) {
      const sec = body.sectors[e.s]!;
      // An idle facility draws nothing: draw follows the staffing of its job.
      for (const u of POWER_USES_L) {
        // A pad draws power only while something is about to start from it.
        if (u === 'launchpad' && (e.layer !== 'surface' || !padBusy(col, e.s))) continue;
        want[u] += Math.floor((layerCount(sec, e.layer, u) * POWER_KW[u] * staffOf(u)) / 1000);
      }
    }
    // Launchers that are being made ready for a throw (UZAY-ARAÇ-1).
    if (col.yard) for (const e of c.servedEnt) if (e.layer === 'surface') want.launchpad += Math.floor((throwKw(col, e.s) * staffOf('launchpad')) / 1000);
    const discharge = Math.min(charge, batteries * BATTERY_KW);
    // KOMPLEKS-3.1: vehicles that broke off a task to charge get a bounded share before the industry; a grid that is
    // always short used to leave them at the dock for weeks (KI-0070). Real generation, nothing extra.
    const dock = Math.min(docks?.[ci] ?? 0, Math.floor(((gen + discharge) * DOCK_SHARE_PERMILLE) / 1000));
    const demand = want.mine + want.refinery + want.workshop + want.launchpad + want.lab + dock;
    let avail = gen + discharge - dock;
    const satisfaction: Record<PowerUse, number> = { mine: 1000, refinery: 1000, workshop: 1000, launchpad: 1000, lab: 1000 };
    // Nothing to serve: report what the grid could give (0 only if it has no supply at all).
    if (demand === dock) for (const u of POWER_USES_L) satisfaction[u] = gen + discharge > 0 ? 1000 : 0;
    let served = dock;
    for (const u of col.powerOrder) {
      const w = want[u];
      if (!w) continue;
      const give = Math.min(w, avail);
      satisfaction[u] = Math.floor((give * 1000) / w);
      avail -= give;
      served += give;
    }
    let next = charge;
    if (served > gen) next = charge - (served - gen);
    else next = Math.min(capacity, charge + Math.min(gen - served, batteries * BATTERY_KW));
    if (commit && batteries) {
      // Split the component's charge over its battery entities by what they hold (largest remainder, lower key first).
      const bs = c.ent.filter((e) => layerCount(body.sectors[e.s]!, e.layer, 'battery') > 0);
      let left = next;
      const shares = bs.map((e) => {
        const key = chargeKey(e.s, e.layer);
        const k = holds.get(key)!;
        const v = Math.floor((next * k) / capacity);
        left -= v;
        return { key, v, rem: (next * k) % capacity };
      });
      for (const x of [...shares].sort((a, b) => b.rem - a.rem || chargeOrder(a.key) - chargeOrder(b.key))) {
        if (left <= 0) break;
        x.v++;
        left--;
      }
      for (const x of shares) col.charge[x.key] = x.v;
    }
    // F6.2-01: one hour ledger. charge + gen = served + (next - charge stored) + spare (+ curtailed when full).
    const stored = Math.max(0, next - charge);
    const spare = Math.max(0, gen - served - stored);
    const dischargeLeft = Math.max(0, batteries * BATTERY_KW - Math.max(0, charge - next));
    const chargeKeys = c.ent.filter((e) => layerCount(body.sectors[e.s]!, e.layer, 'battery') > 0).map((e) => chargeKey(e.s, e.layer));
    return { nodes: c.nodes, served: c.served, genKw: gen, demandKw: demand, servedKw: served, batteries, charge: commit ? next : charge, capacity, satisfaction, spareKw: spare, dockKw: dock, dischargeLeftKw: dischargeLeft, chargeKeys };
  });
  if (commit)
    for (const [i, h] of burnt) {
      let left = (col.craft[reactorKey(i)] ?? 0) - h;
      while (left < 0 && useAt(col, i, 'nuclearFuel', 1)) {
        left += REACTOR_HOURS_PER_T;
        book(col, 'reactor', [['nuclearFuel', 1]], -1);
      }
      if (left > 0) col.craft[reactorKey(i)] = left;
      else delete col.craft[reactorKey(i)];
    }
  if (commit) {
    // Drop charge entries without batteries (destroyed or demolished): that energy is lost.
    for (const k of Object.keys(col.charge)) {
      const u = k.startsWith('u');
      const sec = body.sectors[Number(u ? k.slice(1) : k)];
      if (!sec || !layerCount(sec, u ? 'underground' : 'surface', 'battery')) delete col.charge[k];
    }
    col.charge = Object.fromEntries(Object.entries(col.charge).sort((a, b) => chargeOrder(a[0]) - chargeOrder(b[0])));
  }
  return { components, sectorComp: topo.sectorComp, undergroundComp: topo.undergroundComp, unconnected: topo.unconnected };
}
const body0 = (state: GameState, col: Colony) => findBody(state, col.bodyId)!;
/**
 * Science production per day of a state now (all colonies; the simulation
 * hour's rule summed over the next 24 hours with today's labs, no commit).
 * Per day because open research pays only on some hours (F5.1-05).
 */
export function scienceRate(state: GameState, st: PoliticalState): SciencePoints {
  const out: SciencePoints = { bio: 0, tech: 0, space: 0 };
  for (const col of st.life?.colonies ?? []) {
    const body = body0(state, col);
    const f = colonyFlows(state, st, col);
    const g = gridHour(state, body, st, col, state.tick, false, f.staffing, f.powerStaff);
    const inp = labInput(body, st, col, g, f, state.tick);
    for (let h = 0; h < 24; h++) {
      const p = labOutput(st, { ...inp, tick: state.tick + h * 60 });
      out.bio += p.bio;
      out.tech += p.tech;
      out.space += p.space;
    }
  }
  return out;
}
/** Science buildings of a colony with their power and condition (F5.0-04). */
export function labInput(body: Body, st: PoliticalState, col: Colony, g: GridResult, f: ColonyFlows, tick: number): LabInput {
  const labs: LabInput['labs'] = [];
  for (const sec of body.sectors) {
    if (sec.owner !== st.id) continue;
    for (const layer of ['surface', 'underground'] as const) {
      const m = layerMap(sec, layer);
      for (const b of LAB_TYPES) if (m[b]) labs.push({ building: b, count: m[b]!, power: powerAt(g, sec.index, 'lab', layer), condition: 1000 - sec.damage, sci: tileRate(sec, b, 'science', layer), ...(b === 'observatory' ? { detect: tileRate(sec, b, 'detect', layer), sector: sec.index, tools: Object.fromEntries(SKY_TOOLS.map((t) => [t, fittedUnits(sec, b, t, layer)] as const).filter(([, n]) => n > 0)) } : {}), share: crewShare(col, b, sec.index) });
    }
  }
  return { labs, staffing: f.staffing.science, population: f.population, tick, ...(col.kits ? { kit: kitRate(col, 'lab') } : {}) };
}
export function powerAt(g: GridResult, sector: number, use: PowerUse, layer: GridLayer = 'surface'): number {
  const c = (layer === 'surface' ? g.sectorComp : g.undergroundComp).get(sector);
  return c === undefined ? 0 : g.components[c]!.satisfaction[use];
}

// --------------------------------------------------------------- production

export const MINE_RATE = 20;
/** Thousandths of a tonne per hour of one collector at full crew and power. */
export const collectNominal = (grade: number): number => COLLECT_T * grade;
const tenths = (milli: number) => Math.round(milli / 100) / 10;
/** Solid storage: base buffer + per storage building (tonnes, all materials together). */
export { SOLID_BASE, SOLID_PER_STORAGE };
/** What the depots of a body hold together (the centre and the storage modules); the yards of the working complexes come on top. */
export function storageCap(body: Body, owner: Id): number {
  let t = 0;
  for (const sec of body.sectors) {
    if (sec.owner !== owner) continue;
    if (sec.buildings.storage) t += sec.buildings.storage * tileRate(sec, 'storage', 'storage');
    if (sec.undergroundBuildings.storage) t += sec.undergroundBuildings.storage * tileRate(sec, 'storage', 'storage', 'underground');
  }
  return SOLID_BASE + Math.floor((t * SOLID_PER_STORAGE) / 1000);
}
/** LOJİSTİK-1: everything that has a store on a body, with what it holds. */
export function storesCap(st: Pick<PoliticalState, 'id' | 'research'>, body: Body): number {
  let t = 0;
  for (const sec of body.sectors) if (sec.owner === st.id) {
    t += storeCap(st, body, groundId(sec.index), sec.index);
    for (const c of sec.macro ?? []) t += storeCap(st, body, c.id, sec.index);
  }
  return t;
}

const RAW: ReadonlySet<string> = new Set(RESOURCES);
/** Works a colony lives without for a while (automation puts them behind a final order). */
const CAN_WAIT: ReadonlySet<BuildingType> = new Set(['admin', 'techlab', 'observatory', 'launchpad', 'reactor']);
/** The lines of a plant: basic classes, further classes. */
const TOUCHED: ReadonlyMap<Process, readonly Line[]> = new Map(LINES.flatMap((x) => x.ways).map((p) => [p, LINES.filter((l) => p.list.some(([m]) => m === l.out) || l.out === p.out || l.ways.some((w) => w.list.some(([m]) => m === p.out)))]));
const LINES_OF = Object.fromEntries((['refinery', 'workshop'] as const).map((f) => [f, [false, true].map((x) => LINES.filter((l) => l.facility === f && l.extra === x))])) as unknown as Record<'refinery' | 'workshop', readonly [readonly Line[], readonly Line[]]>;
export interface MinePlan {
  sector: number;
  layer: 'surface' | 'underground';
  res: Resource | null;
  amount: number;
  reason: string | null;
  /** F5.1-04: vein the amount is debited from (shared reserve), if any. */
  vein?: Id;
  /** K2-3: the complex that digs (absent: the tile's underground mines), its mine units, what they could dig this hour. */
  complex?: Id;
  units?: number;
  rate?: number;
  /** Tile beside it the deposit is reached on (absent: the own tile), and the tonnes debited per tile. */
  from?: number;
  take?: [number, number][];
  /** ENDÜSTRİ-1: by-products separated from the same ore (t). */
  by?: [Resource, number][];
  /** The chosen target rests; it works automatically meanwhile. */
  fallback?: boolean;
}
export interface FacilityPlan {
  facility: 'refinery' | 'workshop';
  count: number;
  batches: { process: string; n: number }[];
  /** Thousandths of a batch the plant has for this hour, with what it carried over (negative: it still works off a long batch). */
  milli: number;
  /** Thousandths of a batch it does per hour with these workers, power and technology. */
  rate: number;
  reason: string | null;
}
/** LOJİSTİK-1: the plants of one type that share a store: they use what lies there and put there what they make. */
export interface PlantWork {
  facility: 'refinery' | 'workshop';
  store: Id;
  sector: number;
  count: number;
  batches: { process: string; n: number }[];
  milli: number;
  rate: number;
  reason: string | null;
}
export const craftKey = (facility: string, store: Id): string => `${facility}@${store}`;
export interface EconomyPlan {
  grid: GridResult;
  mines: MinePlan[];
  /** ENDÜSTRİ-2: the collectors, and their fractions of a tonne carried on. */
  collect: CollectPlan[];
  collectCarry: Record<string, number>;
  /** The plants of the whole colony by type, and store by store. */
  facilities: FacilityPlan[];
  works: PlantWork[];
  /** By-products the refineries separate this hour (t); each takes SEPARATE_WORK of refinery work. */
  sep: number;
  /** ENDÜSTRİ-2B: components won back from the tailings (each counts REWORK times in `sep`). */
  rework: Rework[];
  cap: number;
  reserved: MaterialMap;
  /** Expected change per material this hour (+ production, - use). */
  delta: MaterialMap;
}

/**
 * Everything the colony's industry would do this hour (pure planning on a
 * copy of the stock); economyHour applies exactly this plan.
 */
export function planHour(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, hour: number, commitGrid: boolean, ledger: DigLedger = new Map()): EconomyPlan {
  const body = findBody(state, col.bodyId)!;
  const grid = gridHour(state, body, st, col, hour, commitGrid, f.staffing, f.powerStaff);
  // LOJİSTİK-1: targets look at what the colony has, wherever it lies or travels; room and inputs are those of each store.
  const stock = onHand(col);
  const rooms = new Rooms(st, body, col);
  const cap = storesCap(st, body);
  const delta: MaterialMap = {};
  const reserved: MaterialMap = {};
  for (const o of col.orders) for (const [m, v] of Object.entries(o.held) as [Material, number][]) addMat(reserved, m, v);
  for (const l of col.loads ?? []) if (l.order !== undefined || l.vo !== undefined) for (const [m, v] of pairs(l.stock)) addMat(reserved, m, v);
  // K2-3: every mine complex on its own target, one ledger of the ground for the whole hour (sim/mining).
  const canSep = separation(st, body, col, f, grid);
  const mines = planMines(state, st, body, col, f, { stock: stock as Record<string, number>, rooms, grid, sep: canSep, ledger });
  let sep = 0;
  for (const m of mines) {
    if (m.res) addMat(delta, m.res, m.amount);
    for (const [r, t] of m.by ?? []) {
      addMat(delta, r, t);
      sep += t;
    }
  }
  // What the mines left of the separation work goes over the heaps.
  const re = planRework(st, col, body.sectors, stock as Record<string, number>, canSep - sep, (i) => {
    const s = placeOn(st, body, i);
    return { of: rooms.of(s, i), fill: (t: number) => rooms.fill(s, i, t) };
  });
  for (const w of re.list) for (const [r, t] of w.got) addMat(delta, r, t);
  sep += re.t * REWORK;
  const ambient = planCollect(state, st, body, col, f, { stock: stock as Record<string, number>, rooms, grid, mines });
  for (const c of ambient.plans) if (c.src && c.amount) addMat(delta, ENV[c.src].res, c.amount);
  const { facilities, works } = planPlants(state, st, body, col, f, hour, grid, stock, sep, delta, rooms);
  return { grid, mines, collect: ambient.plans, collectCarry: ambient.carry, facilities, works, sep, rework: re.list, cap, reserved: canonicalMats(reserved), delta: canonicalMats(delta) };
}

interface PlantNode {
  facility: 'refinery' | 'workshop';
  store: Id;
  sector: number;
  count: number;
  powerSum: number;
  /** BİLİM-1: what the equipment of these units gives on average (permille above 0). */
  gain: number;
}
/** The plants of a type, store by store: complexes by their modules, the rest (underground, older worlds) on the ground of the tile. */
export function plantNodes(body: Body, owner: Id, fac: 'refinery' | 'workshop', grid: GridResult): PlantNode[] {
  const out: PlantNode[] = [];
  for (const sec of body.sectors) {
    if (sec.owner !== owner || !count(sec, fac)) continue;
    const ok = 1000 - sec.damage;
    const top = Math.floor((powerAt(grid, sec.index, fac, 'surface') * ok) / 1000);
    let left = sec.buildings[fac] ?? 0;
    for (const c of left ? (sec.macro ?? []) : []) {
      let units = 0;
      for (const m of c.modules) if (m.type === fac && !m.off) units += m.units;
      units = Math.min(left, units);
      if (units > 0) out.push({ facility: fac, store: c.id, sector: sec.index, count: units, powerSum: units * top, gain: modulesGain(c.modules, fac, 'refine') });
      left -= units;
    }
    const deep = sec.undergroundBuildings[fac] ?? 0;
    if (left + deep > 0) out.push({ facility: fac, store: groundId(sec.index), sector: sec.index, count: left + deep, powerSum: left * top + (deep ? deep * Math.floor((powerAt(grid, sec.index, fac, 'underground') * ok) / 1000) : 0), gain: deep ? Math.floor((deepGain(sec, fac, 'refine') * deep) / (left + deep)) : 0 });
  }
  return out;
}
/** Hours a round of `want` looks ahead, and how often it is made (hours); batches are then planned in larger lots. */
export const WANT_H = 6;
export const WANT_EVERY_H = 4;
/** Tonnes a plant likes to have at hand: so many times what it takes in WANT_H hours, at most this share (permille) of its yard. */
const WANT_TIMES = 3;
/** Even the slowest plant has its next batches beside it (thousandths of a batch). */
const WANT_LEAST = 4000;
const WANT_SHARE = 450;

/**
 * The hour of the refineries and workshops. The class furthest below its target comes first, colony-wide as before; what
 * goes into a batch has to lie in the plant's own store, and there has to be room for what comes out. With `wants` the same
 * rules run for some hours ahead as if everything were at hand everywhere: what each store would use is what it asks for.
 */
function planPlants(state: GameState, st: PoliticalState, body: Body, col: Colony, f: ColonyFlows, hour: number, grid: GridResult, stock: MaterialMap, sep: number, delta: MaterialMap, rooms: Rooms, wants?: Map<Id, { sector: number; mats: MaterialMap }>): { facilities: FacilityPlan[]; works: PlantWork[] } {
  const facilities: FacilityPlan[] = [];
  const works: PlantWork[] = [];
  // F6.1-02: mines run on the mining workers, refineries/workshops on the industry workers.
  const staff = f.staffing.industry;
  const eff = f.efficiency;
  const kit = kitRate(col, 'refine');
  /** Processes the state can run, per class: the same all hour long. */
  const known = new Map<Line, Process[]>();
  const openOf = (line: Line): Process[] => {
    let l = known.get(line);
    // Manual mode: the process the player locked, else the base one; nothing is chosen for them.
    if (!l) known.set(line, (l = line.ways.filter((p, k) => (!p.tech || hasTech(st, p.tech)) && (modeOf(col) !== 'manual' || !k || col.prefer?.[line.out] !== undefined))));
    return l;
  };
  // F6.1-03 (KI-0046): while the colony has no refinery its steel and wire cannot be replaced: the
  // workshop leaves a construction reserve (a pylon, a generator, the first refinery's grid).
  const refineryHere = body.sectors.some((x) => x.owner === st.id && count(x, 'refinery') > 0);
  const spare = (m: Material, v: number, floor: number) => (stock[m] ?? 0) - v >= Math.max(col.reserves?.[m] ?? 0, floor);
  // ENDÜSTRİ-1: a refinery without ore refills nothing either. Then too the workshop leaves the steel and wire that a
  // new mine and its line take; before, it turned the last of them into components and the colony stood still for good.
  const refills = (m: Material) => refineryHere && waysOf(m).some((p) => !processLock(st, p) && p.list.every(([k, v]) => spare(k, v, INPUT_FLOOR)));
  const keep = (fac: string, m: Material) => (fac === 'workshop' && WORKSHOP_KEEP[m] && !refills(m) ? WORKSHOP_KEEP[m]! : 0);
  const solvent = designOf(state, st.id).solvent;
  const carbonLife = body.climate?.life === 'carbon' || body.climate?.life === 'carbonSilicon';
  let fluid = col.liquid - (col.fuelReserve ?? 0);
  const reactors = body.sectors.reduce((a, x) => a + (x.owner === st.id ? count(x, 'reactor') : 0), 0);
  // ENDÜSTRİ-2.1: classes final orders wait for come before the filling of the store, ahead of everything for an urgent one.
  const lift = col.need ? 500 * (1 + Math.max(0, ...(col.finals ?? []).map((o) => o.prio))) : 0;
  const wanted = (m: Material) => lift > 0 && (stock[m] ?? 0) < (col.need![m] ?? 0) && col.targets[m] !== 0;
  const manual = modeOf(col) === 'manual';
  const hold = lift ? holdOf(state, st, col) : {};
  /** What lies in each store now (this hour's own batches included). */
  const local = new Map<Id, MaterialMap>();
  for (const fac of ['refinery', 'workshop'] as const) {
    const nodes = plantNodes(body, st.id, fac, grid);
    if (!nodes.length) continue;
    const sum: FacilityPlan = { facility: fac, count: 0, batches: [], milli: 0, rate: 0, reason: null };
    facilities.push(sum);
    const rateOf = (x: PlantNode) => Math.floor((Math.floor((x.count * FACILITY_RATE[fac] * staff * Math.floor(x.powerSum / x.count) * eff) / 1_000_000) * Math.floor(((1000 + x.gain) * kit) / 1000) * crewShare(col, fac, x.sector)) / 1_000_000);
    const all = nodes.reduce((a, x) => a + rateOf(x), 0);
    let sepLeft = fac === 'refinery' ? sep * SEPARATE_WORK : 0;
    const why: string[] = [];
    let anyMade = 0;
    for (const [at, node] of nodes.entries()) {
      const power = Math.floor(node.powerSum / node.count);
      // Fractional batches carry over (thousandths).
      const carry = wants ? 0 : (col.craft[craftKey(fac, node.store)] ?? 0);
      const plan: PlantWork = { facility: fac, store: node.store, sector: node.sector, count: node.count, batches: [], milli: 0, rate: rateOf(node), reason: null };
      works.push(plan);
      const milli = wants ? Math.max(WANT_LEAST, plan.rate * WANT_H) : carry + plan.rate;
      // The separation of by-products is shared out by what each plant can do.
      const share = at === nodes.length - 1 ? sepLeft : Math.min(sepLeft, Math.floor((sep * SEPARATE_WORK * plan.rate) / Math.max(1, all)));
      sepLeft -= share;
      let left = milli - share;
      plan.milli = left;
      const lot = wants ? Math.max(1, Math.floor(milli / 16_000)) : 1;
      const hurry = power < 700 || staff < 600;
      if (power === 0) plan.reason = 'enerji yok veya şebeke bağlantısı yok';
      else if (staff === 0) plan.reason = 'işçi yok (sanayi işi)';
      let made = 0;
      let here = local.get(node.store);
      if (!here) local.set(node.store, (here = { ...storeOf(col, node.store)?.stock }));
      const at_ = here;
      const near = (p: Process) => !!wants || p.list.every(([m, v]) => (at_[m] ?? 0) >= v);
      const yard = wants ? 0 : fuelCap(storeCap(st, body, node.store, node.sector));
      let full = false;
      /** Whether what a batch leaves finds room where it is made. */
      const room = (p: Process) => {
        if (wants) return true;
        const more = p.amount - p.list.reduce((a, [, v]) => a + v, 0);
        if ((more <= 0 || rooms.of(node.store, node.sector) >= more) && (p.out !== 'fuel' || (at_.fuel ?? 0) + p.amount <= yard)) return true;
        full = true;
        return false;
      };
      /** The way a class would be made now; null: it is not wanted, a text: it is, but cannot be made. */
      const wayFor = (line: Line, t: number): Process | string | null => {
        const { out } = line;
        const have = stock[out] ?? 0;
        const open = openOf(line);
        const wish = wishOf(col, out);
        // The reasons are read only when the plant makes nothing at all.
        if (!open.length) return made ? null : `${MATERIAL_LABEL[out]}: ${processLock(st, line.ways[0]!)}`;
        const fits = (p: Process) => (!p.stopgap || have < Math.floor(t / 3) || wish === p.id) && (!p.carbonLife || carbonLife) && (!p.fluid || (p.fluid.kind === solvent && fluid - p.fluid.t >= f.liquidUse * 72));
        // ENDÜSTRİ-2.1: what the orders wait for is not used up for the store; for a class they wait for, its inputs are there
        // down to what the orders take of the input itself (and the pylon's worth a colony starts again with).
        const aim = manual ? 0 : aimed(col, out);
        const gapT = wanted(out) ? (col.need![out] ?? 0) - have : aim;
        const runs = gapT > 0 ? (p: Process) => Math.ceil(gapT / p.amount) : null;
        let asked = false;
        const from = (floor: number) => (p: Process) => {
          if (!fits(p) || !p.list.every(([m, v]) => spare(m, v, RAW.has(m) ? floor : !lift ? keep(fac, m) : runs ? Math.max(Math.min(keep(fac, m), RECOVERY[m] ?? 0), (hold[m] ?? 0) - v * runs(p)) : Math.max(keep(fac, m), hold[m] ?? 0)))) return false;
          if (near(p)) return room(p);
          asked = true;
          return false;
        };
        // Nothing it takes is short afterwards: what building, basic classes and vehicles count on stays.
        const easy = (p: Process) => p.list.every(([m, v]) => spare(m, v, Math.max(lowMark(col, m), WORKSHOP_KEEP[m] ?? 0)));
        const can = from(INPUT_FLOOR);
        const inStock = (m: Material) => stock[m] ?? 0;
        // ENDÜSTRİ-2.1: the last choice stays for a day while it hurts nobody; before, two inputs near their marks could swap the process every hour.
        const ran = !manual && (wish === undefined || wish === 'local') ? col.ways?.[out] : undefined;
        const same = ran && hour - ran[1] < WAY_HOLD_H * 60 ? open.find((p) => p.id === ran[0]) : undefined;
        if (same && can(same) && easy(same)) return same;
        if (line.extra && !wanted(out) && !aim) return chooseWay({ ways: open }, wish, (p) => can(p) && easy(p), easy, hurry, inStock) ?? null;
        let way = chooseWay({ ways: open }, wish, can, easy, hurry, inStock);
        // Below that building reserve, with no other way, the refinery uses up the raw floor too: 150 t of carbon help nobody without steel.
        if (!way && (have < (WORKSHOP_KEEP[out] ?? 0) || wanted(out))) way = chooseWay({ ways: open }, wish, from(0), easy, hurry, inStock);
        if (way || made) return way ?? null;
        if (full) return `${MATERIAL_LABEL[out]}: depo dolu (ürüne yer yok)`;
        if (asked) return `${MATERIAL_LABEL[out]}: girdi komplekste yok, taşınması bekleniyor`;
        const seen = open.filter((p) => !p.stopgap && (!p.fluid || p.fluid.kind === solvent));
        if (!seen.length && !(wish && PROCESS.get(wish))) return null;
        return `${MATERIAL_LABEL[out]}: girdi yok (${(wish && PROCESS.get(wish) ? [PROCESS.get(wish)!] : seen).map((p) => p.list.map(([m]) => MATERIAL_LABEL[m]).join('+')).join(' veya ')})`;
      };
      /** Classes that cannot be made now; a batch opens only those whose inputs or product it moved again. */
      const shut = new Set<Line>();
      const said: string[] = [];
      while (left >= 1000) {
        // The product most below its target with inputs available above the floor; the further classes only when no basic one can be made.
        let pick: Process | null = null;
        let gap = 0;
        for (const extra of [false, true]) {
          if (pick) break;
          for (const line of extra || !lift ? LINES_OF[fac][extra ? 1 : 0] : [...LINES_OF[fac][0], ...LINES_OF[fac][1].filter((l) => wanted(l.out))]) {
            const { out } = line;
            // Raw matter made in a plant (charcoal) only fills a real gap.
            const t = out === 'nuclearFuel' && reactors && col.targets[out] === undefined ? 10 : targetOf(col, out);
            const base = t > 0 ? Math.floor(((t - (stock[out] ?? 0)) * 1000) / t) : 0;
            const g = base > 0 && wanted(out) ? base + lift : base;
            if (g <= 0 || g <= gap || shut.has(line) || (RAW.has(out) && (stock[out] ?? 0) >= lowMark(col, out))) continue;
            const way = wayFor(line, t);
            if (typeof way === 'string') said.push(way);
            if (way && typeof way !== 'string') {
              gap = g;
              pick = way;
            } else shut.add(line);
          }
        }
        if (!pick) break;
        if (shut.size) for (const line of TOUCHED.get(pick)!) shut.delete(line);
        // Looking ahead, several batches at once, as long as the colony has the inputs for all of them.
        const n = lot === 1 ? 1 : Math.max(1, Math.min(lot, ...pick.list.map(([m, v]) => Math.floor((stock[m] ?? 0) / v))));
        for (const [m, v] of pick.list) {
          addMat(stock, m, -v * n);
          addMat(delta, m, -v * n);
          if (!wants) addMat(here, m, -v);
          else {
            let w = wants.get(node.store);
            if (!w) wants.set(node.store, (w = { sector: node.sector, mats: {} }));
            addMat(w.mats, m, v * n);
          }
        }
        if (pick.fluid) fluid -= pick.fluid.t * n;
        addMat(stock, pick.out, pick.amount * n);
        addMat(delta, pick.out, pick.amount * n);
        if (!wants) {
          addMat(here, pick.out, pick.amount);
          rooms.fill(node.store, node.sector, pick.amount - pick.list.reduce((a, [, v]) => a + v, 0));
        }
        const last = plan.batches[plan.batches.length - 1];
        if (last && last.process === pick.id) last.n += n;
        else plan.batches.push({ process: pick.id, n });
        left -= pick.time * n;
        made += n;
      }
      if (!plan.reason && made === 0) plan.reason = said.length ? [...new Set(said)].join('; ') : milli < 1000 ? 'üretim birikiyor (kısmi parti)' : 'hedef stoklar dolu';
      why.push(...(made || !plan.reason ? [] : [plan.reason]));
      anyMade += made;
      sum.count += plan.count;
      sum.rate += plan.rate;
      sum.milli += plan.milli;
      for (const b of plan.batches) {
        const same = sum.batches.find((x) => x.process === b.process);
        if (same) same.n += b.n;
        else sum.batches.push({ ...b });
      }
    }
    if (!anyMade) sum.reason = [...new Set(why)].join('; ') || null;
    else if (works.some((w) => w.facility === fac && w.reason && /^(enerji|işçi)/.test(w.reason)) && works.every((w) => w.facility !== fac || (w.reason && /^(enerji|işçi)/.test(w.reason)))) sum.reason = works.find((w) => w.facility === fac)!.reason;
  }
  return { facilities, works };
}
/** What each store of plants would use in the coming day if everything were at hand (LOJİSTİK-1: the demand of the plants). */
export function plantWants(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, hour: number, grid: GridResult): Map<Id, { sector: number; mats: MaterialMap }> {
  const body = findBody(state, col.bodyId)!;
  const wants = new Map<Id, { sector: number; mats: MaterialMap }>();
  planPlants(state, st, body, col, f, hour, grid, onHand(col), 0, {}, new Rooms(st, body, col), wants);
  for (const [id, w] of wants) {
    const cap = Math.floor((storeCap(st, body, id, w.sector) * WANT_SHARE) / 1000);
    const t = sumOf(w.mats) * WANT_TIMES;
    for (const [m, v] of pairs({ ...w.mats })) w.mats[m] = t > cap ? Math.floor((v * WANT_TIMES * cap) / t) || 1 : v * WANT_TIMES;
  }
  return wants;
}
/**
 * F5.0-01 (KI-0039): gross production ledger of a colony, independent of the
 * net stock: tonnes ever extracted and made by recipes, and the tick of the
 * first extraction / first finished batch (-1: not yet). A stock that falls
 * because construction uses it no longer hides real production.
 */
function grossAdd(col: Colony, k: 'mined' | 'made', amount: number, tick: number): void {
  if (amount <= 0) return;
  const g = (col.gross ??= { mined: 0, made: 0, firstMined: -1, firstMade: -1 });
  g[k] += amount;
  if (k === 'mined' && g.firstMined < 0) g.firstMined = tick;
  if (k === 'made' && g.firstMade < 0) g.firstMade = tick;
}
/** Apply the hour's plan: extraction from deposits (with depletion), recipes, carries, overflow. */
function applyPlan(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, plan: EconomyPlan, hour: number): void {
  const body = findBody(state, col.bodyId)!;
  const depletion = state.config.depletion ?? 'finite';
  for (const m of plan.mines) {
    if (!m.res || m.amount <= 0) continue;
    // Slow and endless worlds wear the ground less than the stock grows; else tonne for tonne, tile by tile.
    let used = depletion === 'infinite' ? 0 : depletion === 'long' ? Math.floor((m.amount + 3) / 4) : m.amount;
    for (const [i, t] of m.take ?? []) {
      const dep = m.layer === 'surface' ? body.sectors[i]!.surface : body.sectors[i]!.underground;
      const cut = Math.min(used, t, dep[m.res] ?? 0);
      const v = (dep[m.res] ?? 0) - cut;
      if (v === 0) delete dep[m.res];
      else dep[m.res] = v;
      used -= cut;
    }
    const yard = openStore(col, m.complex ?? groundId(m.sector), m.sector);
    put(col, yard, m.res, m.amount);
    book(col, 'mine', [[m.res, m.amount], ...(m.by ?? [])]);
    grossAdd(col, 'mined', m.amount, state.tick);
    // ENDÜSTRİ-1: the vein remembers what it gave, so no whole tonne of a component is ever counted twice.
    const v = m.vein === undefined ? undefined : body.veins?.find((x) => x.id === m.vein);
    if (v) {
      if (v.ore) heapMine(body.sectors[m.sector]!, v.ore, v.dug ?? 0, m.amount, m.by ?? []);
      v.dug = (v.dug ?? 0) + m.amount;
    }
    if (filling(col, body.sectors[m.sector]!.heap)) heapFill(body.sectors[m.sector]!, (m.units ?? 1) * FILL_T);
    for (const [r, t] of m.by ?? []) {
      put(col, yard, r, t);
      grossAdd(col, 'mined', t, state.tick);
      if (st.found?.[r]) continue;
      (st.found ??= {})[r] = { tick: state.tick, bodyId: body.id, sector: m.from ?? m.sector, layer: m.layer };
      st.found = canonicalRes(st.found as Partial<Record<Resource, never>>);
    }
  }
  for (const w of plan.rework) {
    applyRework(body.sectors[w.sector]!, w.got);
    const yard = tileStore(st, body, col, w.sector);
    book(col, 'heap', w.got);
    const t = w.got.reduce((a, [r, v]) => (put(col, yard, r, v), a + v), 0);
    const g = (col.gross ??= { mined: 0, made: 0, firstMined: -1, firstMade: -1 });
    g.rework = (g.rework ?? 0) + t;
  }
  // ENDÜSTRİ-2: an open flow from the surroundings: booked by source, never as mined ore; living cover shrinks by what was cut.
  for (const c of plan.collect) {
    if (!c.src || c.amount <= 0) continue;
    put(col, openStore(col, c.complex ?? groundId(c.sector), c.sector), ENV[c.src].res, c.amount);
    book(col, 'collect', [[ENV[c.src].res, c.amount]]);
    const env = ((col.gross ??= { mined: 0, made: 0, firstMined: -1, firstMade: -1 }).env ??= {});
    env[c.src] = (env[c.src] ?? 0) + c.amount;
    if (BRINE[c.src]) brineDraw(body.sectors[c.sector]!, c.src, c.amount * 1000);
    if (c.flora) body.sectors[c.sector]!.flora = Math.max(0, body.sectors[c.sector]!.flora - c.flora);
  }
  Object.assign(col.craft, plan.collectCarry);
  for (const w of plan.works) {
    const yard = openStore(col, w.store, w.sector);
    const done = w.batches.reduce((a, b) => a + b.n * PROCESS.get(b.process)!.time, 0);
    // Keep at most one batch of carry when production is blocked (no hoarding of time); a long batch is worked off in the hours that follow.
    col.craft[craftKey(w.facility, w.store)] = Math.min(999, w.milli - done);
    for (const b of w.batches) {
      const r = PROCESS.get(b.process)!;
      for (const [m, v] of r.list) put(col, yard, m, -v * b.n);
      book(col, 'process', r.list as [Material, number][], -b.n);
      if (r.fluid) col.liquid = Math.max(0, col.liquid - r.fluid.t * b.n);
      // The slag lies where the plant stands; what a fluid leaves is gas.
      else if (r.waste) heapAdd(body.sectors[w.sector]!, r.waste * b.n);
      if (waysOf(r.out).length > 1 && col.ways?.[r.out]?.[0] !== r.id) (col.ways ??= {})[r.out] = [r.id, hour];
      else if (col.ways?.[r.out] && hour - col.ways[r.out]![1] >= WAY_HOLD_H * 60) col.ways[r.out] = [r.id, hour];
      mixQuality(yard, r.out, r.amount * b.n, r.quality);
      put(col, yard, r.out, r.amount * b.n);
      book(col, 'process', [[r.out, r.amount * b.n]]);
      grossAdd(col, 'made', r.amount * b.n, state.tick);
      // F6.1-03 (KI-0046): refinery output on its own: a workshop turning start steel into
      // components is production, but not the first refined product of the colony.
      if (w.facility === 'refinery') {
        const g = col.gross!;
        g.refined = (g.refined ?? 0) + r.amount * b.n;
        g.firstRefined ??= state.tick;
      }
    }
  }
  // Plants that are gone take their half-finished batch with them.
  const live = new Set(plan.works.map((w) => craftKey(w.facility, w.store)));
  for (const k of Object.keys(col.craft)) if (!col.craft[k] || (/^(refinery|workshop)/.test(k) && !live.has(k))) delete col.craft[k];
}

// --------------------------------------------------------------- work orders

export interface Preview {
  ok: boolean;
  reason: string | null;
  cost: MaterialMap;
  work: number;
  /** Estimated hours at the current construction crew (null: no crew). */
  hours: number | null;
  crew: number;
  powerKw: number;
  slots: [number, number];
  effect: string;
  /** F5.0-08: serving depot sector, surface distance (sectors) and the crew's travel hours. */
  depot?: { sector: number; dist: number; range: number; travelH: number; km: number };
  /** F5.1-02: macro slot of the new module and the complex it founds, enlarges or joins. */
  slot?: number;
  complex?: string;
  /** KOMPLEKS-1: the complex plan behind a surface building (hull, modules, footprint). */
  plan?: ComplexPlan;
  /** F6.3-01: grid access of the sector for a power consumer, and the automatic link plan. */
  grid?: GridAccess;
  gridPlan?: GridPlan;
}
/** F6.3-01 automatic grid extension: pylon orders queued with a consumer (real cost and work). */
export interface GridPlan {
  pylons: { sector: number; slot?: number; work: number; cost: MaterialMap }[];
  cost: MaterialMap;
  work: number;
}
/** The power group a consumer belongs to. */
export const powerUseOf = (b: BuildingType): PowerUse => (b === 'collector' ? 'mine' : b in POWER_KW ? (b as PowerUse) : 'lab');
/** Building types that draw grid power (labs share the 'lab' group). */
export const isPowerConsumer = (b: BuildingType) => (POWER_USES_L as readonly string[]).includes(b) || b === 'collector' || b === 'biolab' || b === 'techlab' || b === 'observatory';
/** Automatic grid extension is on unless the state turned it off (F6.3-01, saved preference). */
export const autoGridOn = (st: Pick<PoliticalState, 'autoGrid'>) => st.autoGrid !== false;
/**
 * F6.3-01: grid access of a consumer site and, with automatic extension on, the pylon chain
 * to queue with it: each pylon is checked like a normal build order (owner, slot, depot
 * range, research lock); a failing link refuses the plan with its reason. No free power:
 * the pylons cost steel and wire and take crew work.
 */
export function gridPlanFor(state: GameState, st: PoliticalState, col: Colony, body: Body, sector: number): { access: GridAccess; plan?: GridPlan; reason?: string } {
  const access = gridAccess(body, st.id, col, sector);
  if (access.kind !== 'needsInfra' || !access.path.length || !autoGridOn(st)) return { access };
  const plan: GridPlan = { pylons: [], cost: {}, work: 0 };
  for (const x of access.path) {
    const p = buildPreview(state, st.id, body.id, x, 'pylon');
    if (!p.ok && !p.reason?.startsWith('malzeme yetersiz')) return { access, reason: `şebeke hattı sektör ${x}: ${p.reason}` };
    plan.pylons.push({ sector: x, ...(p.slot !== undefined ? { slot: p.slot } : {}), work: p.work, cost: p.cost });
    for (const [m, v] of Object.entries(p.cost) as [Material, number][]) addMat(plan.cost, m, v);
    plan.work += p.work;
  }
  plan.cost = canonicalMats(plan.cost);
  return { access, plan };
}
/**
 * Queue the pylon orders of a grid plan (before the consumer, so the link is built first);
 * `gridFor` is set by the caller to the consumer order or complex group: cancelling that
 * also cancels the link orders not started yet (their reserve is refunded).
 */
export function queueGridPlan(state: GameState, col: Colony, plan: GridPlan): WorkOrder[] {
  return plan.pylons.map((p) => placeOrder(state, col, { kind: 'build', sector: p.sector, layer: 'surface', building: 'pylon', work: p.work, cost: p.cost, zone: null, ...(p.slot !== undefined ? { slot: p.slot } : {}) }));
}

// ------------------------------------------------------------ F5.0-08 depots
/**
 * Depot service (first slice): materials and crews leave from a depot — a
 * sector with a storage building (surface or underground) — or from the
 * colony core (its most populous sector), which always serves, so a new
 * colony never locks itself out. Work is allowed within the service range
 * (surface sectors); a new depot may be placed up to twice the range, to
 * extend the network. Crews walk to the site: one hour per sector.
 */
export const depotRange = (n: number) => Math.max(3, Math.floor(n / 16));
/** Hour granularity of crew travel (kept for F5.0 tests and saves): one hour per hour of walking. */
export const DEPOT_TRAVEL_TICKS = 60;
/**
 * F5.1-03 (DEC-0039): crews travel the real surface distance (km along the
 * walked arc) at this speed; at least one hour when the site is not the
 * depot's own sector.
 */
export const CREW_KMH = 600;
/** Crews a depot can field at once: the colony core 3, each storage building 2 more; at most 10. */
export const DEPOT_CORE_CREWS = 3;
export const DEPOT_CREWS_PER_STORAGE = 2;
export const DEPOT_MAX_CREWS = 10;

export function coreSector(body: Body, owner: Id): number {
  let core = -1;
  let corePop = -1;
  for (const s of body.sectors) if (s.owner === owner) {
    if (s.centre) return s.index;
    if (s.population > corePop) [core, corePop] = [s.index, s.population];
  }
  return core;
}
export function depotSectors(body: Body, owner: Id): number[] {
  // One pass (asked for every docked vehicle every hour): sectors stand in index order, the core joins where it belongs.
  const out: number[] = [];
  let core = -1;
  let corePop = -1;
  let at = 0;
  for (const s of body.sectors) {
    if (s.owner !== owner) continue;
    const store = (s.buildings.storage ?? 0) + (s.undergroundBuildings.storage ?? 0) > 0;
    const pop = s.centre ? Infinity : s.population;
    if (pop > corePop) [core, corePop, at] = [store ? -1 : s.index, pop, out.length];
    if (store) out.push(s.index);
  }
  if (core >= 0) out.splice(at, 0, core);
  return out;
}
/** Crews a depot sector can field at once (0: not a depot). */
export function depotCrews(body: Body, owner: Id, sector: number): number {
  const sec = body.sectors[sector];
  if (!sec || sec.owner !== owner) return 0;
  const st = (sec.buildings.storage ?? 0) + (sec.undergroundBuildings.storage ?? 0);
  const core = coreSector(body, owner) === sector ? DEPOT_CORE_CREWS : 0;
  return st || core ? Math.min(DEPOT_MAX_CREWS, core + DEPOT_CREWS_PER_STORAGE * st) : 0;
}
/**
 * Whether a crew of the state can cross a sector: its species' habitat (or a
 * crossing technology for the other medium). Gas giants have no walkable ground.
 */
export function crewPass(state: GameState, owner: Id, body: Body): (sector: number) => boolean {
  if (body.surfaceKind !== 'rocky') return () => false;
  const d = designOf(state, owner);
  const st = state.states.find((x) => x.id === owner);
  const land = !!st && canCrossBuild(st, 'land');
  const liquid = !!st && canCrossBuild(st, 'liquid');
  return (i) => {
    const sec = body.sectors[i]!;
    // Own territory is crossable by ferry or causeway (F5.1-03 regression fix: a land colony's own
    // islands across its own waters stay serviceable); foreign/unowned ground of the other medium needs the crossing technology.
    if (sec.owner === owner || blockedReason(d, body, sec) === null) return true;
    return isOcean(body, sec) ? liquid : land;
  };
}
export interface DepotService {
  sector: number;
  /** Sectors walked (the shorter passable way round). */
  dist: number;
  km: number;
  range: number;
  /** Ticks the crew needs to arrive (0 on site). */
  travelTicks: number;
}
/** Walked distance from a depot to a site along a passable way round (null: none passable). */
export function walk(n: number, from: number, to: number, pass: (i: number) => boolean): number | null {
  let best: number | null = null;
  for (const dir of [1, -1]) {
    const d = dir > 0 ? (to - from + n) % n : (from - to + n) % n;
    if (best !== null && d >= best) continue;
    let ok = true;
    for (let k = 1; k <= d && ok; k++) if (!pass((from + dir * k + n * k) % n)) ok = false;
    if (ok) best = d;
  }
  return best;
}
/** Nearest depot (by walked distance) serving a sector; ties to the lower depot sector. */
/** F6.2-02: every depot that can reach a site, nearest walk first (ties: lower sector). */
export function depotOptions(body: Body, owner: Id, sector: number, pass: (i: number) => boolean = () => true): DepotService[] {
  const n = body.sectors.length;
  const arcKm = (2 * Math.PI * body.radiusKm) / n;
  const out: DepotService[] = [];
  for (const d of depotSectors(body, owner)) {
    const dist = walk(n, d, sector, pass);
    if (dist === null) continue;
    const km = Math.round(dist * arcKm);
    out.push({ sector: d, dist, km, range: depotRange(n), travelTicks: dist === 0 ? 0 : Math.max(1, Math.ceil(km / CREW_KMH)) * DEPOT_TRAVEL_TICKS });
  }
  return out.sort((a, b) => a.dist - b.dist || a.sector - b.sector);
}
export function depotService(body: Body, owner: Id, sector: number, pass: (i: number) => boolean = () => true): DepotService | null {
  const n = body.sectors.length;
  const arcKm = (2 * Math.PI * body.radiusKm) / n;
  let best: { sector: number; dist: number } | null = null;
  for (const d of depotSectors(body, owner)) {
    const dist = walk(n, d, sector, pass);
    if (dist === null) continue;
    if (!best || dist < best.dist) best = { sector: d, dist };
  }
  if (!best) return null;
  const km = Math.round(best.dist * arcKm);
  return { ...best, km, range: depotRange(n), travelTicks: best.dist === 0 ? 0 : Math.max(1, Math.ceil(km / CREW_KMH)) * DEPOT_TRAVEL_TICKS };
}
export function depotCheck(state: GameState, body: Body, owner: Id, sector: number, building: BuildingType | null, out: Preview): string | null {
  const pass = crewPass(state, owner, body);
  const dep = depotService(body, owner, sector, pass);
  if (!dep) return depotSectors(body, owner).length ? 'hiçbir depodan bu sektöre yürünebilir yol yok (tür yaşam alanı dışı bölgeler; araştırma: Kara/Sucul yaşam desteği)' : null;
  const travelH = dep.travelTicks / 60;
  out.depot = { sector: dep.sector, dist: dep.dist, range: dep.range, travelH, km: dep.km };
  if (out.hours !== null) out.hours += travelH;
  const reach = building === 'storage' ? dep.range * 2 : dep.range;
  return dep.dist > reach ? `depo hizmet menzili dışında: en yakın depo s${dep.sector}, ${dep.dist} sektör (menzil ${reach}). Önce aradaki bir sektöre depo kurun.` : null;
}

export function effectText(state: GameState, st: PoliticalState, body: Body, sec: Sector, b: BuildingType): string {
  const d = designOf(state, st.id);
  switch (b) {
    case 'farm':
      return `${foodBuildingName(d, body, sec, 'farm')}: besin ≈ +${Math.floor((FARM_YIELD * farmGain(d, body, sec)) / 1000)}/sa (tam kadro)${farmGain(d, body, sec) === 0 && d.diet === 'carnivore' ? ' — otlak sürdürülebilir kapasitede; kapalı yetiştirme önerilir' : ''}`;
    case 'ranch':
      return canRanch(d)
        ? `${foodBuildingName(d, body, sec, 'ranch')}: besin ≈ +${Math.floor((FARM_YIELD * ranchGain(d, sec)) / 1000)}/sa (tam kadro), ${RANCH_LIQUID} yaşam sıvısı/sa, ${RANCH_UPKEEP}× bakım; yabani otlaktan bağımsız`
        : 'otçul/ototrof tür hayvan yetiştirmez';
    case 'pump': {
      const y = pumpYield(d, body, sec);
      return y ? `yaşam sıvısı ≈ +${y}/sa` : 'bu gövdede türün çözücüsü yok: pompa sıvı veremez';
    }
    case 'housing':
      return `konut +${PEOPLE_PER_HOUSING} kişi`;
    case 'storage':
      return `besin deposu + katı depo +${SOLID_PER_STORAGE} t (sıvı/gaz tanka girer)`;
    case 'tank': {
      const p = tankProfile(d.solvent as Fluid, body.climate?.tempK ?? 0);
      return `${FLUID_SPEC[d.solvent as Fluid].label} tankı: +${Math.floor((TANK_T * PROFILE_PERMILLE[p]) / 1000)} t (${PROFILE_LABEL[p]}); hasarda kapasite düşer`;
    }
    case 'mine':
      return mineOptions(state, st, body, sec.index, 'surface').length ? `en fazla ${MINE_RATE} t/sa (işçi + ${POWER_KW.mine} kW)` : 'uyarı: bu sektörün damarı analiz edilmedi';
    case 'collector': {
      const o = envOffers(body, sec);
      return o.length ? `çevreden toplar: ${o.slice(0, 3).map((x) => `${ENV[x.src.id].name} ${tenths(collectNominal(x.grade))} t/sa`).join(', ')} (${POWER_KW.mine} kW)` : 'bu karoda çevresel kaynak yok';
    }
    case 'reactor':
      return `${REACTOR_KW} kW sürekli; ${REACTOR_HOURS_PER_T} saatte 1 t nükleer yakıt yakar, yakıtsız durur`;
    case 'refinery':
      return `saatte ${FACILITY_RATE.refinery} parti yapısal alaşım, iletken tel ve öbür işlenmiş malzeme (${POWER_KW.refinery} kW)`;
    case 'workshop':
      return `saatte ${FACILITY_RATE.workshop} parti bileşen (${POWER_KW.workshop} kW)${(sec.buildings.storage ?? 0) + (sec.undergroundBuildings.storage ?? 0) > 0 ? '' : ' · araç boş tankla çıkar: yakıt için bu sektöre depo da kurun'}`;
    case 'solar':
      return `güneş ≈ ${Math.floor((SOLAR_KW * Math.min(1500, body.climate?.fluxPermille ?? 0)) / 1000)} kW tepe (gece 0, bulut azaltır)`;
    case 'geothermal':
      return `jeotermal ≈ ${Math.floor((GEO_KW * geoPotential(state, body, sec)) / 1000)} kW sürekli`;
    case 'battery':
      return `${BATTERY_KWH} kWh depo, ${BATTERY_KW} kW`;
    case 'pylon':
      return `şebeke düğümü: ${LINK_REACH} sektöre bağlanır, ${SERVE_REACH} sektöre dağıtır`;
    case 'admin':
      return 'yönetim hizmeti (refah)';
    case 'launchpad':
      return 'atölye ile sonda montajı ve kalkış (sanayi işçisi, yerel stok ve şebeke gerekir)';
    case 'biolab':
    case 'techlab':
    case 'observatory':
      return `${b === 'biolab' ? 'Biyolojik' : b === 'techlab' ? 'Teknik' : 'Uzaysal'} bilim ≈ +${LAB_RATE}/sa (tam kadro, ${POWER_KW.lab} kW)${b === 'observatory' ? '; gök taraması ile gövde tespiti' : ''}`;
  }
}

/**
 * K2-4: the same effect as numbers, for `n` buildings: what it gives (`out`), what it uses (`use`, power and
 * liquid) or a capacity (`cap`). One source for the build list, the module picker and the complex card.
 */
export interface EffectFact {
  kind: 'food' | 'liquid' | 'people' | 'solid' | 'fluid' | 'mine' | 'batch' | 'power' | 'charge' | 'bio' | 'tech' | 'space' | 'reach' | 'service';
  role: 'out' | 'use' | 'cap';
  value: number;
  unit: string;
}
export function effectFacts(state: GameState, st: PoliticalState, body: Body, sec: Sector, b: BuildingType, n = 1): EffectFact[] {
  const d = designOf(state, st.id);
  const f = (kind: EffectFact['kind'], role: EffectFact['role'], value: number, unit: string): EffectFact => ({ kind, role, value: value * n, unit });
  const draw = (use: PowerUse): EffectFact => f('power', 'use', POWER_KW[use], 'kW');
  switch (b) {
    case 'farm':
      return [f('food', 'out', Math.floor((FARM_YIELD * farmGain(d, body, sec)) / 1000), 'besin/sa')];
    case 'ranch':
      return canRanch(d) ? [f('food', 'out', Math.floor((FARM_YIELD * ranchGain(d, sec)) / 1000), 'besin/sa'), f('liquid', 'use', RANCH_LIQUID, 'sıvı/sa')] : [];
    case 'pump':
      return [f('liquid', 'out', pumpYield(d, body, sec), 'sıvı/sa')];
    case 'housing':
      return [f('people', 'cap', PEOPLE_PER_HOUSING, 'kişi konut')];
    case 'storage':
      return [f('solid', 'cap', SOLID_PER_STORAGE, 't depo')];
    case 'tank':
      return [f('fluid', 'cap', Math.floor((TANK_T * PROFILE_PERMILLE[tankProfile(d.solvent as Fluid, body.climate?.tempK ?? 0)]) / 1000), 't sıvı deposu')];
    case 'mine':
      return [f('mine', 'out', MINE_RATE, 't/sa maden'), draw('mine')];
    case 'collector':
      return [f('mine', 'out', tenths(collectNominal(envOffers(body, sec)[0]?.grade ?? 0)), 't/sa en çok (çevreden)'), draw('mine')];
    case 'reactor':
      return [f('power', 'out', REACTOR_KW, 'kW (nükleer yakıtla)')];
    case 'refinery':
      return [f('batch', 'out', FACILITY_RATE.refinery, 'parti/sa metal'), draw('refinery')];
    case 'workshop':
      return [f('batch', 'out', FACILITY_RATE.workshop, 'parti/sa bileşen'), draw('workshop')];
    case 'solar':
      return [f('power', 'out', Math.floor((SOLAR_KW * Math.min(1500, body.climate?.fluxPermille ?? 0)) / 1000), 'kW gündüz')];
    case 'geothermal':
      return [f('power', 'out', Math.floor((GEO_KW * geoPotential(state, body, sec)) / 1000), 'kW sürekli')];
    case 'battery':
      return [f('charge', 'cap', BATTERY_KWH, 'kWh depo'), { kind: 'power', role: 'out', value: 0, unit: 'kW üretim' }];
    case 'pylon':
      return [{ kind: 'reach', role: 'cap', value: SERVE_REACH, unit: 'sektöre dağıtır' }];
    case 'admin':
      return [{ kind: 'service', role: 'cap', value: n, unit: 'yönetim hizmeti' }];
    case 'launchpad':
      return [draw('launchpad')];
    case 'biolab':
    case 'techlab':
    case 'observatory': {
      const k = b === 'biolab' ? 'bio' : b === 'techlab' ? 'tech' : 'space';
      return [f(k, 'out', LAB_RATE, `${{ bio: 'biyolojik', tech: 'teknik', space: 'uzaysal' }[k]} bilim/sa`), draw('lab')];
    }
  }
}

/**
 * Preview of a build order (F4.0-06): cost, work, time, crew, power and the
 * reason it cannot be placed. The authoritative command uses the same check.
 */
/**
 * Crew a new order can expect and its duration: the current construction crew
 * shared with the other active orders, or, with no crew yet (labour is
 * re-assigned at the next hour), ORDER_CREW taken from idle workers.
 */
export function estimate(col: Colony | undefined, f: ColonyFlows | null, work: number, tick?: number): { crew: number; hours: number | null } {
  if (!col || !f) return { crew: 0, hours: null };
  const crew = f.buildCrew > 0 ? Math.floor(f.buildCrew / Math.min(f.orderCap, activeOrders(col, f.orderCap, tick) + 1)) : Math.min(ORDER_CREW, f.idle);
  const per = Math.floor((Math.min(crew, ORDER_CREW) * f.efficiency) / 1000);
  return { crew, hours: per > 0 ? Math.ceil(work / per) : null };
}

/** KOMPLEKS-1: options of a build preview: module size, and this hour's flows when the caller has them. */
export interface BuildOpts {
  tier?: ModuleTier;
  f?: ColonyFlows;
}
/**
 * On the surface of a species world a build order is one module of a complex: the preview is the
 * shared complex plan (free place in a compatible complex, else enlarging one, else a new complex;
 * `slot` is the macro slot to use, 0-2). Pylons are external infrastructure with a quota per sector,
 * underground buildings take an excavated slot.
 */
export function buildPreview(state: GameState, stId: Id, bodyId: Id, sector: number, building: BuildingType, layer: 'surface' | 'underground' = 'surface', slot: number | null = null, opts: BuildOpts = {}): Preview {
  const st = state.states.find((s) => s.id === stId)!;
  const body = findBody(state, bodyId)!;
  const sec = body.sectors[sector]!;
  const d = designOf(state, stId);
  const col = st.life?.colonies.find((c) => c.bodyId === bodyId);
  if (layer === 'surface' && building !== 'pylon') {
    const p = planAuto(state, stId, bodyId, sector, building, opts.tier ?? 's', slot, opts.f ? { f: opts.f } : {});
    const room = sectorModules(body, sec, col);
    return {
      ok: p.ok, reason: p.reason, cost: p.cost, work: p.work, hours: p.hours, crew: p.crew, powerKw: p.powerKw, slots: [room.used, room.cap], effect: p.modules[0]?.effect ?? effectText(state, st, body, sec, building), plan: p,
      ...(p.foot ? { slot: p.foot[0], complex: `${p.label} (${p.op === 'module' ? `modül ${p.places[0]}/${p.places[1]}` : p.op === 'grow' ? 'büyütme' : 'yeni'})` } : {}),
      ...(p.depot ? { depot: p.depot } : {}), ...(p.grid ? { grid: p.grid } : {}), ...(p.gridPlan ? { gridPlan: p.gridPlan } : {}),
    };
  }
  const cost = buildCostV2(d, building);
  const work = BUILD_WORK[building];
  const f = col ? (opts.f ?? colonyFlows(state, st, col)) : null;
  const { crew, hours } = estimate(col, f, work, state.tick);
  const out: Preview = { ok: false, reason: null, cost, work, hours, crew, powerKw: building in POWER_KW ? POWER_KW[building as PowerUse] : 0, slots: [0, 0], effect: effectText(state, st, body, sec, building) };
  const fail = (r: string) => ((out.reason = r), out);
  if (!col) return fail('bu gövdede koloniniz yok');
  if (sec.owner !== stId) return fail(`sektör ${sector} sizin değil`);
  if (sec.damage > 500) return fail(`sektör ${sector} ağır hasarlı (‰${sec.damage}): önce onarım`);
  if (layer === 'underground') {
    if (!UNDERGROUND_BUILDINGS.includes(building)) return fail(`${building} yeraltına kurulamaz`);
    const used = usedSlots(sec.undergroundBuildings) + pendingIn(col, sector, 'underground');
    out.slots = [used, sec.excavatedSlots];
    if (used >= sec.excavatedSlots) return fail(`boş kazı yuvası yok (${used}/${sec.excavatedSlots}); önce kazı emri verin`);
  } else {
    if (!canBuildIn(d, body, sec) && !(body.surfaceKind === 'rocky' && canCrossBuild(st, isOcean(body, sec) ? 'liquid' : 'land'))) return fail(`sektör ${sector}: türünüzün yaşam alanı dışında (${isOcean(body, sec) ? 'sıvı; araştırma: Sucul yaşam desteği' : 'kara; araştırma: Kara yaşam desteği'})`);
    const world = worldBlock(d, body, building);
    if (world) return fail(world);
    const have = (sec.buildings.pylon ?? 0) + col.orders.filter((o) => o.kind === 'build' && o.building === 'pylon' && o.sector === sector && o.layer === 'surface').length;
    out.slots = [have, PYLON_QUOTA];
    if (have >= PYLON_QUOTA) return fail(`dış altyapı kotası dolu: sektörde ${have}/${PYLON_QUOTA} direk`);
  }
  const far = depotCheck(state, body, stId, sector, building, out);
  if (far) return fail(far);
  const lock = buildingLock(st, building);
  if (lock) return fail(lock);
  if (!has(col.stock, cost)) return fail(`malzeme yetersiz: ${missing(col.stock, cost)}`);
  out.ok = true;
  return out;
}
/**
 * KOMPLEKS-3.1 (KI-0068): why this state cannot dig a gallery in that ground at all, or null; the one rule for the
 * player, the AI and the interface. The sea bed opens to species that build under liquid (their own habitat or the
 * crossing technology) with underwater construction; no land is needed for it.
 */
export function digBlock(st: PoliticalState, d: SpeciesDesign, body: Body, sec: Sector): string | null {
  if (body.surfaceKind !== 'rocky') return 'bu gövdede kazılacak katı zemin yok';
  if (maxUndergroundSlots(sec.undergroundDepthM) <= 0) return 'gömülü katman yüzeye çok yakın: galeri açılamaz';
  if (!isOcean(body, sec)) return null;
  if (!canBuildIn(d, body, sec) && !canCrossBuild(st, 'liquid')) return 'deniz tabanında galeri için araştırma gerekli: Sucul yaşam desteği';
  return hasTech(st, 'B_SUBSEA_BUILD') ? null : 'deniz tabanında galeri için araştırma gerekli: Sualtı inşaatı';
}
export function excavatePreview(state: GameState, stId: Id, bodyId: Id, sector: number, maxSlots: number): Preview {
  const st = state.states.find((s) => s.id === stId)!;
  const body = findBody(state, bodyId)!;
  const sec = body.sectors[sector]!;
  const d = designOf(state, stId);
  const e = speciesEffects(d);
  const sea = isOcean(body, sec) ? SEABED_DIG_PERMILLE : 1000;
  const p = Math.round((e.buildCost * e.digCost * sea) / 1_000_000 / (d.habitat === 'subterranean' ? 2 : 1));
  const work = Math.round((EXCAVATE_WORK * sea) / 1000);
  const cost: MaterialMap = {};
  for (const [m, v] of Object.entries(EXCAVATE_COST_V2) as [Material, number][]) cost[m] = scaledCost(v, p);
  const col = st.life?.colonies.find((c) => c.bodyId === bodyId);
  const { crew, hours } = estimate(col, col ? colonyFlows(state, st, col) : null, work, state.tick);
  const pending = col ? col.orders.filter((o) => o.kind === 'excavate' && o.sector === sector).length : 0;
  const out: Preview = { ok: false, reason: null, cost, work, hours, crew, powerKw: 0, slots: [sec.excavatedSlots + pending, maxSlots], effect: `yeraltı yuvası +1 (maden/konut/sanayi/jeotermal/batarya/depo)${sea > 1000 ? ' · deniz tabanı: %50 fazla malzeme ve iş' : ''}` };
  if (!col) return ((out.reason = 'bu gövdede koloniniz yok'), out);
  const ground = digBlock(st, d, body, sec);
  if (ground) return ((out.reason = ground), out);
  if (!canExcavate(st)) return ((out.reason = 'araştırma gerekli: Yeraltı mühendisliği'), out);
  const far = depotCheck(state, body, stId, sector, null, out);
  if (far) return ((out.reason = far), out);
  if (sec.excavatedSlots + pending >= maxSlots) return ((out.reason = `bu sektörde en fazla ${maxSlots} yuva açılabilir`), out);
  if (!has(col.stock, cost)) return ((out.reason = `malzeme yetersiz: ${missing(col.stock, cost)}`), out);
  out.ok = true;
  return out;
}

/** LOJİSTİK-1: material for a building site goes before what plants keep in store, after what docks and reactors lack. */
export const SITE_PRIO = 2;
/** Reserve the cost and queue the order (atomic: the caller has validated). */
export function placeOrder(state: GameState, col: Colony, o: Omit<WorkOrder, 'id' | 'done' | 'held' | 'paused'>): WorkOrder {
  const order: WorkOrder = { id: state.nextId++, ...o, done: 0, held: {}, paused: false };
  if (o.kind === 'build' && (o.building === 'mine' || o.building === 'refinery')) col.industryAt = state.tick;
  // F5.0-08: the crew walks from the nearest depot (reserved materials travel with it).
  const body = findBody(state, col.bodyId);
  // The crew is the colony's own, also for an outpost on ground nobody owns yet.
  const owner = state.states.find((s) => s.life?.colonies.includes(col))?.id ?? null;
  const dep = body && owner !== null ? depotService(body, owner, o.sector, crewPass(state, owner, body)) : null;
  if (dep) order.depot = dep.sector;
  if (dep && dep.travelTicks > 0) order.arrive = state.tick + dep.travelTicks;
  // LOJİSTİK-1: the bill is set aside in the nearest stores at once; what lies on the tile itself is at the site, the rest is brought.
  const st = state.states.find((s) => s.id === owner);
  if (body && st && Object.keys(o.cost).length) order.held = canonicalMats(setAside(state, st, body, col, o.sector, o.cost, { order: order.id }, SITE_PRIO, true)!.site);
  col.orders.push(order);
  return order;
}
/**
 * Cancel: return what is still held (materials already built in are not refundable). An order group
 * (migrated complex templates) cancels together; cancelling a hull also cancels the modules waiting for
 * it, releases the reserved slots and removes a complex that was never built. Finished modules stay.
 */
export function cancelOrder(state: GameState, col: Colony, id: Id): void {
  const i = col.orders.findIndex((o) => o.id === id);
  if (i < 0) return;
  const o = col.orders[i]!;
  if (o.group !== undefined) {
    const g = o.group;
    delete o.group;
    for (const x of col.orders.filter((y) => y.group === g && y.id !== id)) {
      delete x.group;
      cancelOrder(state, col, x.id);
    }
    cancelOrder(state, col, id);
    cancelLinks(state, col, g);
    return;
  }
  const body = findBody(state, col.bodyId)!;
  const st = state.states.find((s) => s.life?.colonies.includes(col))!;
  release(st, body, col, { order: id });
  backTo(state, st, body, col, o.sector, o.held);
  col.orders.splice(i, 1);
  for (const x of col.orders.filter((y) => y.after === id)) cancelOrder(state, col, x.id);
  releaseSlots(state, col, o);
  cancelLinks(state, col, id);
}
/** Material that comes back on a tile is put down there; from ground that is not the state's own the crew carries it to the nearest depot. */
export function backTo(state: GameState, st: PoliticalState, body: Body, col: Colony, sector: number, mats: MaterialMap, permille = 1000, from?: 'scrap'): void {
  if (!Object.values(mats).some((v) => v)) return;
  if (from) book(col, from, pairs(mats).map(([m, v]) => [m, Math.floor((v * permille) / 1000)]));
  if (body.sectors[sector]!.owner === st.id) return giveBack(col, tileStore(st, body, col, sector), mats, permille);
  carryHome(state, st, body, col, sector, mats, permille);
}
/** After an order of a complex ended: drop reservations and never-built complexes without any order left. */
function releaseSlots(state: GameState, col: Colony, o: Pick<WorkOrder, 'complex' | 'sector'>): void {
  const sec = findBody(state, col.bodyId)?.sectors[o.sector];
  const c = findComplex(sec, o.complex);
  if (!sec || !c) return;
  const mine = col.orders.filter((x) => x.complex === c.id);
  if (c.width > 0) {
    if (c.want && !mine.some((x) => x.kind === 'hull')) delete c.want;
  } else if (!mine.length) sec.macro = sec.macro!.filter((x) => x.id !== c.id);
  tidy(sec);
}
/** F6.3-01: link (pylon) orders queued for a cancelled consumer: unstarted ones go, started ones stay. */
function cancelLinks(state: GameState, col: Colony, owner: Id): void {
  for (const x of col.orders.filter((y) => y.gridFor === owner)) {
    if (x.done === 0) cancelOrder(state, col, x.id);
    else delete x.gridFor;
  }
}

export interface DemolishPreview {
  ok: boolean;
  reason: string | null;
  /** Surface targets are whole modules (`modules`: complex and module ids), else single buildings. */
  targets: { sector: number; building: BuildingType; n: number; modules?: { complex: Id; module: Id; units: number }[] }[];
  count: number;
  scrap: MaterialMap;
  housingLost: number;
  jobsLost: number;
  powerLostKw: number;
  storageLost: number;
  critical: string[];
}
/** What a loss of buildings endangers: it starves, unhouses or cuts the colony's last of a kind. */
export function criticalLoss(state: GameState, st: PoliticalState, col: Colony, lostType: BuildingMap): string[] {
  const out: string[] = [];
  const body = findBody(state, col.bodyId)!;
  const f = colonyFlows(state, st, col);
  const have = (b: BuildingType) => body.sectors.reduce((a, s) => a + (s.owner === st.id ? count(s, b) : 0), 0);
  for (const b of CRITICAL_BUILDINGS) {
    const k = lostType[b] ?? 0;
    if (!k) continue;
    if (b === 'housing' && f.population > (f.housing - k * PEOPLE_PER_HOUSING)) out.push(`konut: ${k * PEOPLE_PER_HOUSING} kişilik yer gider, nüfus ${f.population} > kapasite`);
    else if ((b === 'farm' || b === 'pump') && have(b) - k <= 0) out.push(`son ${b === 'farm' ? 'çiftlik' : 'pompa'} gider: besin/yaşam sıvısı üretimi durur`);
    else if (b === 'farm' && f.foodProd * (have('farm') - k) < f.foodUse * have('farm')) out.push('besin üretimi tüketimin altına düşer');
    else if (b !== 'housing' && b !== 'farm' && b !== 'pump' && have(b) - k <= 0) out.push(`son ${b} gider`);
  }
  return out;
}
/** Bulk demolition preview (F4.0-07): what would go, what it returns and what is endangered. */
export function demolishPreview(state: GameState, stId: Id, bodyId: Id, from: number, to: number, layer: 'surface' | 'underground', building: BuildingType | null, max: number): DemolishPreview {
  const st = state.states.find((s) => s.id === stId)!;
  const body = findBody(state, bodyId)!;
  const d = designOf(state, stId);
  const col = st.life?.colonies.find((c) => c.bodyId === bodyId);
  const out: DemolishPreview = { ok: false, reason: null, targets: [], count: 0, scrap: {}, housingLost: 0, jobsLost: 0, powerLostKw: 0, storageLost: 0, critical: [] };
  if (!col) return ((out.reason = 'bu gövdede koloniniz yok'), out);
  const n = body.sectors.length;
  const pendingDemo = new Map<string, number>();
  for (const o of col.orders) if (o.kind === 'demolish' && o.module === undefined) pendingDemo.set(`${o.sector}:${o.layer}:${o.building}`, (pendingDemo.get(`${o.sector}:${o.layer}:${o.building}`) ?? 0) + 1);
  let left = max;
  const lostType: BuildingMap = {};
  for (const i of rangeSectors(from, to, n)) {
    const sec = body.sectors[i]!;
    if (sec.owner !== stId) continue;
    const map = layer === 'surface' ? sec.buildings : sec.undergroundBuildings;
    for (const b of BUILDING_TYPES) {
      if (left <= 0) break;
      if (building && b !== building) continue;
      if (layer === 'surface' && b !== 'pylon') {
        // KOMPLEKS-1: whole modules, newest first; not those with running work or in a complex being razed.
        const mods = (sec.macro ?? [])
          .filter((c) => !col.orders.some((o) => o.kind === 'demolish' && o.complex === c.id && o.building === null))
          .flatMap((c) => c.modules.filter((m) => m.type === b && !col.orders.some((o) => o.module === m.id)).map((m) => ({ complex: c.id, module: m.id, units: m.units, off: !!m.off })))
          .sort((x, y) => y.module - x.module)
          .slice(0, left);
        if (!mods.length) continue;
        out.targets.push({ sector: i, building: b, n: mods.length, modules: mods.map(({ complex, module, units }) => ({ complex, module, units })) });
        left -= mods.length;
        out.count += mods.length;
        for (const m of mods) {
          if (!m.off) lostType[b] = (lostType[b] ?? 0) + m.units;
          for (const [x, v] of Object.entries(buildCostV2(d, b)) as [Material, number][]) addMat(out.scrap, x, Math.floor((v * m.units * SCRAP_PERMILLE) / 1000));
        }
        continue;
      }
      const avail = (map[b] ?? 0) - (pendingDemo.get(`${i}:${layer}:${b}`) ?? 0);
      const k = Math.min(avail, left);
      if (k <= 0) continue;
      out.targets.push({ sector: i, building: b, n: k });
      left -= k;
      out.count += k;
      lostType[b] = (lostType[b] ?? 0) + k;
      for (const [m, v] of Object.entries(buildCostV2(d, b)) as [Material, number][]) addMat(out.scrap, m, Math.floor((v * SCRAP_PERMILLE * k) / 1000));
    }
  }
  if (out.count === 0) return ((out.reason = 'seçili aralıkta yıkılacak bina yok'), out);
  out.scrap = canonicalMats(out.scrap);
  out.housingLost = (lostType.housing ?? 0) * PEOPLE_PER_HOUSING;
  out.storageLost = (lostType.storage ?? 0) * SOLID_PER_STORAGE;
  out.powerLostKw = (lostType.geothermal ?? 0) * GEO_KW + (lostType.solar ?? 0) * SOLAR_KW;
  out.critical = criticalLoss(state, st, col, lostType);
  for (const [b, k] of Object.entries(lostType) as [BuildingType, number][]) out.jobsLost += k * (['farm', 'pump'].includes(b) ? 0 : 1);
  out.ok = true;
  return out;
}

// ------------------------------------------------------------------- zones

export const ZONE_LABEL: Record<ZoneKind, string> = { housing: 'Konut', farm: 'Tarım/akuakültür', mining: 'Madencilik', industry: 'Sanayi', energy: 'Enerji/lojistik', protect: 'Koruma', mixed: 'Karma' };
export const ZONE_PERIOD_TICKS = 360;
export const ZONE_MAX_OPEN = 2;

/** A unique, pronounceable zone name from the world seed (no Math.random, no keyboard). */
export function zoneName(state: GameState, col: Colony, salt: number): string {
  const r = seedRng(`${state.config.seed}:${col.bodyId}:${salt}`, 'zone-name');
  const taken = new Set(col.zones.map((z) => z.name.toLocaleLowerCase('tr')));
  for (let k = 0; k < 20; k++) {
    const v = generateName(() => nextFloat(r));
    if (!taken.has(v.toLocaleLowerCase('tr'))) return v;
  }
  return `Bölge ${salt}`;
}

export interface Suggestion {
  building: BuildingType;
  sector: number;
  layer: 'surface' | 'underground';
  reason: string;
  /** KOMPLEKS-1: large modules for a large colony (same cost per unit, fewer module places). */
  tier?: ModuleTier;
}
/** From this population automation orders large modules of the bulk functions, where it can pay for them. */
export const LARGE_MODULE_POP = 100_000;
const BULK_TYPES: readonly BuildingType[] = ['housing', 'farm', 'ranch', 'pump', 'tank'];
/** Automation takes a free place in a standing complex over a new site unless the site yields this much more (permille). */
const REUSE_PERMILLE = 600;

/** F6.3-CLOSE-03: automation sizes industry to this horizon: current flow reaching the target sooner is enough. */
export const INDUSTRY_HORIZON_H = 48;
/** F6.3-CLOSE-03: hours between two AI mine/refinery orders (on top of the shared limits). */
export const AI_INDUSTRY_COOLDOWN_H = 24;
export interface IndustryLimit {
  building: 'mine' | 'refinery';
  material: Material;
  /** True: automation may order one more; false: it stops, `reason` says why. */
  go: boolean;
  reason: string;
}
/**
 * F6.3-CLOSE-03: whether mining/refining automation (zones and AI alike) may order one more mine or
 * refinery for a material: pending orders, target/reserve demand, storage, known reserve, free
 * workforce, energy, refinery inputs and the current flow toward the target decide, in that order.
 * Manual building is not limited by this (only by buildPreview).
 * KOMPLEKS-3: an underground mine is asked for when the known surface runs thin, so it may come before the stock is low.
 */
export function industryLimit(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, est: EconomyPlan, building: 'mine' | 'refinery', m: Material, ai = false, layer: 'surface' | 'underground' = 'surface'): IndustryLimit {
  const body = findBody(state, col.bodyId)!;
  const out = (go: boolean, reason: string): IndustryLimit => ({ building, material: m, go, reason });
  const label = MATERIAL_LABEL[m];
  const have = onHand(col);
  const stock = have[m] ?? 0;
  const target = targetOf(col, m);
  if (col.orders.some((o) => o.kind === 'build' && o.building === building)) return out(false, `${building === 'mine' ? 'maden' : 'rafineri'} siparişi zaten bekliyor`);
  if (stock >= (layer === 'underground' ? target : lowMark(col, m))) return out(false, `${label} stoku yeterli (${stock}/${target} t${col.reserves?.[m] ? `, rezerv ${col.reserves[m]}` : ''})`);
  const reserved = Object.values(est.reserved).reduce((a, v) => a + (v ?? 0), 0);
  const depots = Math.min(est.cap, storageCap(body, st.id));
  if ((total(col.stock) + reserved) * 100 >= depots * 95) return out(false, `depo dolu (${total(col.stock) + reserved}/${depots} t): tampon dolarken yeni tesis yok`);
  const free = f.workforce - f.coreCap - f.upkeep - Math.ceil(f.demand.service / 2) - f.demand.mining - f.demand.industry - f.demand.science;
  if (free < (building === 'mine' ? 100 : 1000)) return out(false, `boşta işgücü yok (${Math.max(0, free)} kişi)`);
  if (est.grid.components.some((c) => c.servedKw < c.demandKw)) return out(false, `enerji açığı: yeni ${building === 'mine' ? 'maden' : 'rafineri'} çalışamaz (${POWER_KW[building]} kW)`);
  if (building === 'mine') {
    const known = layer === 'underground' || body.sectors.some((s) => s.owner === st.id && isAssayed(st, body.id, s.index) && (s.surface[m as Resource] ?? 0) > 0);
    if (!known) return out(false, `${label}: bilinen rezerv yok (analiz edilmiş damar yok veya tükendi)`);
  } else {
    const per = FACILITY_RATE.refinery * 24;
    const fed = waysOf(m).some((p) => p.list.every(([k, v]) => (have[k] ?? 0) - Math.max(INPUT_FLOOR, col.reserves?.[k] ?? 0) >= v * per));
    if (!fed) return out(false, `rafineri girdisi yetersiz: ${label} için bir günlük girdi yok`);
  }
  const flow = est.delta[m] ?? 0;
  if (flow > 0 && Math.ceil((target - stock) / flow) <= INDUSTRY_HORIZON_H) return out(false, `mevcut ${building === 'mine' ? 'maden' : 'rafineri'} kapasitesi yeterli (${label} hedefe ~${Math.ceil((target - stock) / flow)} sa)`);
  if (ai && col.industryAt !== undefined && state.tick - col.industryAt < AI_INDUSTRY_COOLDOWN_H * 60) return out(false, `bekleme süresi (son sanayi siparişinden ${Math.floor((state.tick - col.industryAt) / 60)} sa)`);
  return out(true, `${label} stoku ${stock}/${target} t, akış ${flow} t/sa`);
}

/**
 * The next useful building for a set of sectors (shared by zone automation,
 * semi-automatic suggestions and the AI): food and life liquid first, then
 * housing, energy, raw materials, refining and storage. Only buildings that
 * pass buildPreview are suggested.
 */
export function suggestBuild(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, sectors: readonly number[], kinds: ZoneKind | 'ai', plan: BuildingMap = {}): Suggestion | { none: string } {
  const body = findBody(state, col.bodyId)!;
  const d = designOf(state, st.id);
  const owned = sectors.filter((i) => body.sectors[i]!.owner === st.id);
  if (!owned.length) return { none: 'bölgede sahip olunan sektör yok' };
  const queued = (b: BuildingType) => col.orders.some((o) => o.kind === 'build' && o.building === b);
  const built = (b: BuildingType) => body.sectors.reduce((a, s) => a + (s.owner === st.id ? count(s, b) : 0), 0);
  const inZone = (b: BuildingType) => owned.reduce((a, i) => a + count(body.sectors[i]!, b), 0);
  const est = planHour(state, st, col, f, state.tick, false);
  const anyGrid = est.grid.components.length > 0;
  const powerShort = est.grid.components.some((c) => c.servedKw < c.demandKw) || est.grid.unconnected.length > 0;
  const want: { b: BuildingType; why: string; score: (s: Sector) => number }[] = [];
  const add = (b: BuildingType, why: string, score: (s: Sector) => number) => want.push({ b, why, score });
  const allow = (k: ZoneKind) => kinds === 'ai' || kinds === 'mixed' || kinds === k;
  // While food or life liquid is short, only food and liquid buildings are suggested.
  const hungry = f.foodProd < f.foodUse || f.liquidProd < f.liquidUse;
  // F4.1-01: the net stock trend sets how many food orders may wait at once: one, or two when the
  // stock lasts under 3 days at the current deficit (same commands, same preview; no bonus).
  const foodOrders = col.orders.filter((o) => o.kind === 'build' && (o.building === 'farm' || o.building === 'ranch')).length;
  const deficit = f.foodUse - f.foodProd;
  const foodSlots = deficit > 0 && col.food < deficit * 72 ? 2 : 1;
  const foodRoom = foodOrders < foodSlots;
  if (hungry && !foodRoom && (queued('farm') || queued('ranch')) && (f.liquidProd >= f.liquidUse || queued('pump'))) return { none: 'besin/sıvı binası inşa ediliyor; başka yatırım bekliyor' };
  if (hungry && f.foodProd >= f.foodUse && queued('pump')) return { none: 'besin/sıvı binası inşa ediliyor; başka yatırım bekliyor' };
  for (const [b, n] of Object.entries(plan) as [BuildingType, number][]) if (!hungry && inZone(b) < n && !queued(b)) add(b, `şablon hedefi ${inZone(b)}/${n}`, () => 1);
  if (allow('farm') && f.liquidFull * 100 < f.liquidUse * 105 && !queued('pump')) add('pump', 'yaşam sıvısı açığı', (s) => pumpYield(d, body, s));
  // Capacity at full staffing decides (the auto allocation staffs farms only to ~110 % of use).
  if (allow('farm') && f.foodFull + f.foodWild < (f.foodUse * 105) / 100 && foodRoom) {
    // Marginal yield decides between pasture/field and closed husbandry (diminishing returns, carrying capacity).
    const bestOf = (g: (s: Sector) => number) => owned.reduce((m, i) => Math.max(m, g(body.sectors[i]!)), 0);
    const fg = bestOf((s) => farmGain(d, body, s));
    const rg = canRanch(d) ? bestOf((s) => ranchGain(d, s)) : 0;
    const farmWhy = 'besin açığı';
    if (rg > fg) add('ranch', `${farmWhy}: kapalı yetiştirme marjinal verimi daha yüksek`, (s) => ranchGain(d, s));
    add('farm', farmWhy, (s) => farmGain(d, body, s));
    if (rg > 0 && rg <= fg) add('ranch', farmWhy, (s) => ranchGain(d, s));
  }
  // F5.0-01 (KI-0039): the first refinery comes before more housing (housing used the start steel/wire
  // a refinery or pylon needs, and a large colony then never refined).
  // F6.1-03 (KI-0046): only the life-safety minimum binds the first refinery: the base of every chain
  // takes its crew from optional industry (a workshop without steel idles anyway), not the reverse.
  const firstRefinery = !hungry && allow('industry') && built('refinery') === 0 && !queued('refinery') && f.workforce - f.coreCap - f.upkeep - Math.ceil(f.demand.service / 2) >= ORDER_CREW;
  if (firstRefinery) add('refinery', 'rafineri yok: yapısal alaşım ve iletken tel üretilemiyor', (s) => (est.grid.sectorComp.has(s.index) || est.grid.components.some((c) => c.nodes.some((x) => ring(x, s.index, body.sectors.length) <= SERVE_REACH)) ? 2 : est.grid.components.length ? 0 : 1));
  if (!hungry && allow('housing') && f.population * 100 >= f.housing * 92 && !queued('housing')) add('housing', 'konut doluluğu ≥ %92', (s) => 1 + s.population);
  // F6.3-CLOSE-03: battery vehicles waiting at a dock for a charge the grid surplus cannot give are a
  // real energy demand too (sizing industry down no longer leaves the deficit that built the generator).
  // The fleet's dock charging power (DOCK_CHARGE_KW per battery vehicle) counts against the spare
  // generation, so the generator comes with the fleet, not after it has waited. Only on a grid without
  // solar: one hour's spare of a solar grid is 0 every night, and would ask for generators forever
  // (solar grids answer the waiting vehicles below).
  const chargeKw = state.units.reduce((a, u) => a + (u.kind === 'vehicle' && u.owner === st.id && u.vehicle && statsOf(u.vehicle.look).carrier === 'battery' ? DOCK_CHARGE_KW : 0), 0);
  const spareKw = est.grid.components.reduce((a, c) => Math.max(a, c.spareKw), 0);
  const solarGrid = body.sectors.some((q) => q.owner === st.id && (q.buildings.solar ?? 0) > 0);
  const chargeWait = anyGrid && !solarGrid && chargeKw > 0 && spareKw < chargeKw || state.units.some((u) => u.kind === 'vehicle' && u.owner === st.id && u.vehicle?.task.kind === 'refuel' && (u.vehicle.warn ?? '').startsWith('limanda batarya'));
  if (!hungry && allow('energy') && (powerShort || !anyGrid || chargeWait) && !queued('solar') && !queued('geothermal')) {
    // F5.0-04: only a generator the state has researched (its starter energy source is always known).
    const light = (body.climate?.fluxPermille ?? 0) >= 500 && !isOcean(body, body.sectors[owned[0]!]!) && !buildingLock(st, 'solar') || !!buildingLock(st, 'geothermal');
    // ENDÜSTRİ-2 (DEC-0092): no panel ends a night. Where the panels give the day's demand and what the batteries take in,
    // the shortage is one of storage; before, every short night asked for another panel until the land was full.
    const night = light && est.grid.unconnected.length === 0 ? nightPlan(state, st, body, col, est.grid) : null;
    // New generators join the existing grid (within LINK_REACH of a node) where there is one.
    const nodes = est.grid.components.flatMap((c) => c.nodes);
    const near = (s: Sector) => !nodes.length || nodes.some((x) => ring(x, s.index, body.sectors.length) <= LINK_REACH);
    if (night) {
      if (night === 'battery' && !queued('battery')) add('battery', 'gece açığı: güneş yeterli, depolama az', (s) => (near(s) ? 1 : 0));
    } else add(light ? 'solar' : 'geothermal', !powerShort && anyGrid && chargeWait ? 'araç şarjı için şebeke fazlası yok' : anyGrid ? 'enerji açığı veya bağlantısız tüketici' : 'şebeke yok', (s) => (!near(s) ? 0 : light ? 1 + (isOcean(body, s) ? 0 : 1) : geoPotential(state, body, s)));
  }
  // F6.3-CLOSE-03: a dock where battery vehicles wait off every grid gets a pylon chain toward it
  // (each link within reach of the grid; the depot's service reach then covers the dock).
  const waitDocks = state.units.flatMap((u) => (u.kind === 'vehicle' && u.owner === st.id && u.vehicle?.task.kind === 'refuel' && (u.vehicle.warn ?? '').startsWith('limanda') ? [u.vehicle.task.dock] : []));
  const allNodes = est.grid.components.flatMap((c) => c.nodes);
  const offDock = waitDocks.find((k) => !est.grid.sectorComp.has(k) && !allNodes.some((x) => ring(x, k, body.sectors.length) <= SERVE_REACH));
  if (!hungry && allow('energy') && offDock !== undefined && allNodes.length && !queued('pylon')) {
    const n = body.sectors.length;
    add('pylon', `s${offDock} limanı şebekede değil: pil araçları şarj olamıyor`, (s) => (allNodes.some((x) => ring(x, s.index, n) <= LINK_REACH) && !allNodes.includes(s.index) ? 1000 - ring(s.index, offDock, n) : 0));
  }
  if (!hungry && allow('energy') && est.grid.unconnected.length && !queued('pylon')) {
    const target = est.grid.unconnected[0]!;
    add('pylon', `sektör ${target} şebekeye bağlı değil`, (s) => (ring(s.index, target, body.sectors.length) <= SERVE_REACH ? 1000 - ring(s.index, target, body.sectors.length) : 0));
  }
  // Industry only where workers are free for it (an unstaffed mine produces nothing).
  // F4.1-02: workers left after the life-safety minimum and today's industry; a facility runs
  // in proportion to its staff, so 40 % of a crew (100) is enough to start one in a small colony.
  const freeWorkers = f.workforce - f.coreCap - f.upkeep - Math.ceil(f.demand.service / 2) - f.demand.mining - f.demand.industry - f.demand.science;
  const staffable = freeWorkers >= 100;
  // F6.3-CLOSE-03: one more mine only past the shared industry limits (the first short material that passes).
  const held: string[] = [];
  const gate = (b: 'mine' | 'refinery', m: Material) => {
    const g = industryLimit(state, st, col, f, est, b, m, kinds === 'ai');
    if (!g.go && handOf(col, m) < lowMark(col, m)) held.push(g.reason);
    return g.go;
  };
  const rawShort = staffable && allow('mining') && !hungry ? (['silicate', 'iron', 'copper', 'carbon'] as const).find((r) => handOf(col, r) < lowMark(col, r) && gate('mine', r)) : undefined;
  // F4.1-02: power users go where the grid already serves (an unconnected refinery cannot make the wire a pylon needs).
  // F5.0-01: with a grid, an unserved sector scores 0 (a refinery there deadlocks: the pylon it needs takes wire it cannot make).
  const served = (s: Sector) => (est.grid.sectorComp.has(s.index) || est.grid.components.some((c) => c.nodes.some((x) => ring(x, s.index, body.sectors.length) <= SERVE_REACH)) ? 2 : anyGrid ? 0 : 1);

  if (!hungry && allow('mining') && rawShort && !queued('mine')) add('mine', `${MATERIAL_LABEL[rawShort]} (${MATERIAL_GLYPH[rawShort].slice(1)}) stoku hedefin altında`, (s) => {
    // K2-3: also from the tile beside it (a deposit under a mountain is worked from the plateau next to it).
    const o = mineOptions(state, st, body, s.index, 'surface').find((x) => x.res === rawShort);
    return o ? Math.floor((o.tonnes * o.yield) / 1000) * served(s) : 0;
  });
  // ENDÜSTRİ-2: no known ore for what everything else waits for: gather it thinly. A deposit found later is dug first again.
  const collectors = built('collector');
  if (!hungry && staffable && allow('mining') && !queued('collector') && !queued('mine') && !powerShort && collectors < 1 + Math.floor(f.population / 25_000)) {
    let seen: Set<string> | null = null;
    const id = collectNeed(st, col, body, est.delta, (m) => (seen ??= new Set(owned.flatMap((i) => mineOptions(state, st, body, i, 'surface').map((x) => x.res as string)))).has(m));
    if (id) add('collector', `${MATERIAL_LABEL[ENV[id].res]} için bilinen yatak yok: ${ENV[id].name.toLocaleLowerCase('tr')} toplanacak`, (s) => ((s.buildings.collector ?? 0) < COLLECT_PER_TILE ? envGrade(body, s, id) * served(s) : 0));
  }
  if (!hungry && staffable && allow('industry') && built('refinery') > 0 && built('workshop') === 0 && !queued('workshop')) add('workshop', 'bileşen üretimi için atölye yok', (s) => served(s) * ((s.buildings.storage ?? 0) > 0 ? 2 : 1));
  // ENDÜSTRİ-2.1: the plant a final order waits for, inside the zones and the budget the player gave.
  const wantPlant = !hungry && allow('industry') && col.finals ? plantWanted(state, st, col) : null;
  if (wantPlant && !queued(wantPlant.building)) add(wantPlant.building, `üretim emri bekliyor: ${wantPlant.name}`, (s) => (spawnSector(body, wantPlant.cls, s.index) === null ? 0 : served(s) * ((s.buildings.storage ?? 0) > 0 ? 2 : 1)));
  // F5.0-01 (KI-0039): a large colony sizes refining to its free workforce (one refinery per ~100k
  // people) when refined stock is short; real orders, real inputs, no bonus.
  const refinedShort = !hungry && allow('industry') && built('refinery') > 0 && built('refinery') < 1 + Math.floor(f.population / 100_000) ? (['steel', 'wire'] as const).find((r) => handOf(col, r) < lowMark(col, r) && gate('refinery', r)) : undefined;
  if (refinedShort) add('refinery', `${MATERIAL_LABEL[refinedShort]} stoku düşük; girdi, enerji ve boşta işçi var`, served);
  if (!hungry && allow('mixed') && total(col.stock) * 100 >= est.cap * 85 && !queued('storage')) add('storage', 'depo %85 dolu', () => 1);
  // F5.0-09: science buildings follow the research priority (real staff, power and materials; no bonus).
  if (!hungry && staffable && (kinds === 'ai' || allow('industry')) && built('refinery') > 0 && !LAB_TYPES.some((b) => queued(b)) && st.research) {
    const order = LAB_ORDER[st.research.focus];
    // F6.1-03: one laboratory per open pool first (focus pool first), then the extra focus labs of a
    // large colony: a 500k space focus no longer starves the biological and technical pools.
    const open = order.filter((b) => !buildingLock(st, b));
    const focusGoal = 1 + Math.floor(f.population / 150_000);
    const lab = open.find((b) => built(b) < 1) ?? (open[0] === order[0] && built(order[0]!) < focusGoal ? order[0] : undefined);
    if (lab) add(lab, `araştırma önceliği: ${lab === 'biolab' ? 'Biyolojik' : lab === 'techlab' ? 'Teknik' : 'Uzaysal'} bilim`, served);
  }
  // F4.1-03 auto target: keep three days of the solvent in reach (cisterns hold two).
  if (allow('mixed') && f.liquidUse > 0 && f.liquidFull > f.liquidUse && f.liquidCap < f.liquidUse * 72 && !queued('tank')) add('tank', 'sıvı tank kapasitesi 3 günden az', () => 1);
  const pv = (i: number, b: BuildingType, tier: ModuleTier = 's') => buildPreview(state, st.id, body.id, i, b, 'surface', null, { tier, f });
  // KOMPLEKS-3: a new complex on the last slot beside a standing one comes last (it would keep that one narrow for good).
  const rankOf = (i: number, p: Preview) => (!p.plan ? 0 : p.plan.op === 'found' ? (p.plan.foot && crowds(body, body.sectors[i]!, p.plan.foot) ? 3 : 2) : p.plan.op === 'grow' ? 1 : 0);
  for (const w of want) {
    // KOMPLEKS-1: sites by yield; among those close to the best one a free module place comes first,
    // then enlarging a complex, then a new complex (no new facility while an existing one has room).
    const sites = owned.map((i) => ({ i, v: w.score(body.sectors[i]!) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v || a.i - b.i);
    for (const tier of (f.population >= LARGE_MODULE_POP && BULK_TYPES.includes(w.b) ? ['l', 's'] : ['s']) as ModuleTier[]) {
      let best: { i: number; v: number; op: number } | null = null;
      for (const x of sites) {
        if (best && (best.op === 0 || x.v * 1000 < best.v * REUSE_PERMILLE)) break;
        const p = pv(x.i, w.b, tier);
        if (!p.ok) continue;
        const op = rankOf(x.i, p);
        if (!best) best = { ...x, op };
        else if (op < best.op) best = { i: x.i, v: best.v, op };
      }
      if (best) return { building: w.b, sector: best.i, layer: 'surface', reason: w.why, ...(tier === 'l' ? { tier } : {}) };
    }
    // F5.0-01: no served sector has room for a power user: extend the grid with a pylon to one that has.
    if (w.b === 'refinery' || w.b === 'mine' || w.b === 'collector') {
      const nodes = est.grid.components.flatMap((c) => c.nodes);
      const n = body.sectors.length;
      // Sites with room for the facility; the pylon goes where it serves one, else as close as it can get.
      const room = owned.filter((i) => pv(i, w.b).ok);
      let pick = -1;
      let pd = Infinity;
      for (const i of owned) {
        if (queued('pylon') || !room.length || nodes.includes(i) || !nodes.some((x) => ring(x, i, n) <= LINK_REACH)) continue;
        const d = Math.min(...room.map((r) => ring(r, i, n)));
        if (d < pd && pv(i, 'pylon').ok) {
          pd = d;
          pick = i;
        }
      }
      if (pick >= 0 && !room.some((r) => nodes.some((x) => ring(x, r, n) <= SERVE_REACH))) return { building: 'pylon', sector: pick, layer: 'surface', reason: `${w.why}; şebeke boş alanlı sektöre doğru uzatılıyor` };
      // F6.1-03: no pylon can reach (full or uninhabitable sectors between): a generator on the free
      // site itself starts a local grid there (a real order with its own cost, work and output).
      if (pick < 0 && room.length && !queued('solar') && !queued('geothermal')) {
        for (const r of room)
          for (const g of ['solar', 'geothermal'] as const)
            if (!buildingLock(st, g) && pv(r, g).ok) return { building: g, sector: r, layer: 'surface', reason: `${w.why}; boş alana şebeke ulaşmıyor, yerel üretici kuruluyor` };
      }
    }
  }
  // KOMPLEKS-3: no place on the grid for a power user: free ground the grid can be brought to (the order carries its own
  // pylons). Before, a colony whose served tiles were full never built its laboratories.
  for (const w of want) {
    if (!isPowerConsumer(w.b) || w.b === 'mine' || w.b === 'collector') continue;
    const nodes = est.grid.components.flatMap((c) => c.nodes);
    const n = body.sectors.length;
    const dist = (i: number) => nodes.reduce((a, x) => Math.min(a, ring(x, i, n)), n);
    for (const i of owned.filter((q) => w.score(body.sectors[q]!) <= 0).sort((a, b) => dist(a) - dist(b) || a - b)) if (pv(i, w.b).ok) return { building: w.b, sector: i, layer: 'surface', reason: `${w.why}; şebeke hattı birlikte çekiliyor` };
  }
  if (!want.length) return { none: held.length ? `sanayi otomasyonu durdu: ${held[0]}` : 'ihtiyaç yok (hedefler karşılanıyor)' };
  const first = want[0]!;
  // F5.1-03: every sector with room is beyond depot range: a storage depot extends the crews' reach
  // toward the nearest such sector (a real order with real materials; storage reaches twice as far).
  if (!queued('storage')) {
    const n = body.sectors.length;
    const far = owned.filter((i) => (pv(i, first.b).reason ?? '').startsWith('depo hizmet menzili dışında'));
    let pick = -1;
    let pd = Infinity;
    if (far.length)
      for (const i of owned) {
        if (count(body.sectors[i]!, 'storage') > 0) continue;
        const dd = Math.min(...far.map((r) => ring(r, i, n)));
        if (dd < pd && pv(i, 'storage').ok) {
          pd = dd;
          pick = i;
        }
      }
    if (pick >= 0) return { building: 'storage', sector: pick, layer: 'surface', reason: `${first.why}; boş alan depo menzili dışında, depo ağı uzatılıyor` };
  }
  // The reason of the tile people live on tells more than that of the first (often uninhabitable) one.
  const any = [...owned].sort((x, y) => body.sectors[y]!.population - body.sectors[x]!.population || x - y).find((i) => !pv(i, first.b).ok);
  return { none: `${first.why}: ${any !== undefined ? (pv(any, first.b).reason ?? 'uygun yer yok') : 'uygun yer yok'}` };
}

/**
 * Full automation of the colony's zones. KOMPLEKS-3 (DEC-0077): a need of the colony is met anywhere in its automated
 * land, not only inside the zone whose turn it is: zones of one kind (and mixed ones) look at their tiles together, so a
 * module takes the free place next door and a full complex is enlarged there, instead of every zone founding its own
 * small one. The zone the work lies in pays from its budget and counts it; a zone with a template plans for itself, and
 * land outside full-automation zones is never touched.
 */
function zoneAutomation(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, events: TickEvent[]): void {
  const body = findBody(state, col.bodyId)!;
  const n = body.sectors.length;
  const live = col.zones.filter((z) => z.auto === 'full' && z.kind !== 'protect');
  const open = (z: Zone) => col.orders.filter((o) => o.zone === z.id && o.after === undefined).length < ZONE_MAX_OPEN;
  const tilesOf = (z: Zone) => rangeSectors(z.from, z.to, n);
  const held = holdOf(state, st, col);
  /** Order the suggestion on the account of the first zone it lies in that has a free crew and the budget. */
  const order = (s: Suggestion, payers: readonly Zone[]): boolean => {
    const p = buildPreview(state, st.id, body.id, s.sector, s.building, s.layer, null, { tier: s.tier ?? 's', f });
    // KOMPLEKS-1: the budget pays the whole group (hull, module and grid link), as the stock does.
    const price = total(p.cost) + total(p.gridPlan?.cost ?? {});
    const z = payers.find((q) => open(q) && tilesOf(q).includes(s.sector) && q.spent + price <= q.budget);
    if (!p.ok || !z) return false;
    // ENDÜSTRİ-2.1: what can wait does not take the materials a final order is saving for.
    if (col.need && CAN_WAIT.has(s.building) && (Object.entries(p.cost) as [Material, number][]).some(([m, v]) => !RAW.has(m) && (col.stock[m] ?? 0) - v < Math.min(held[m] ?? 0, col.stock[m] ?? 0))) return false;
    if (p.plan) applyComplexPlan(state, st, col, p.plan, z.id);
    else placeOrder(state, col, { kind: 'build', sector: s.sector, layer: s.layer, building: s.building, work: p.work, cost: p.cost, zone: z.id });
    z.spent += price;
    events.push({ type: 'commandApplied', issuer: st.id, commandType: 'zoneBuild' });
    return true;
  };
  /** Kinds whose shared land has nothing to do until an order changes that (the same question once per round). */
  const idle = new Set<ZoneKind>();
  for (const z of live) {
    if (!open(z)) continue;
    const planned = Object.keys(z.plan ?? {}).length > 0;
    const shared = planned ? [z] : live.filter((q) => (q === z || q.kind === z.kind || q.kind === 'mixed') && !Object.keys(q.plan ?? {}).length);
    if (shared.length > 1 && !idle.has(z.kind)) {
      const s = suggestBuild(state, st, col, f, [...new Set(shared.flatMap(tilesOf))].sort((a, b) => a - b), z.kind);
      if (!('none' in s) && order(s, shared)) {
        idle.clear();
        continue;
      }
      idle.add(z.kind);
      if ('none' in s) continue;
    }
    // Alone, or the shared choice cannot be paid where it lies: this zone's own tiles.
    const own = suggestBuild(state, st, col, f, tilesOf(z), z.kind, z.plan);
    if (!('none' in own) && order(own, [z])) idle.clear();
  }
  // BİLİM-1: with nothing left to build, the automated land is equipped, on the account of the zone the plant lies in.
  const s = suggestFit(state, st, col, f, new Set(live.filter(open).flatMap(tilesOf)));
  if (!s) return;
  const p = planFit(state, st.id, body.id, s.where, s.fit, { f });
  const price = total(p.cost);
  const z = live.find((q) => open(q) && tilesOf(q).includes(s.where.sector!) && q.spent + price <= q.budget);
  if (!p.ok || !z || (col.need && (Object.entries(p.cost) as [Material, number][]).some(([m, v]) => !RAW.has(m) && (col.stock[m] ?? 0) - v < Math.min(held[m] ?? 0, col.stock[m] ?? 0)))) return;
  applyFit(state, col, p, z.id);
  z.spent += price;
  events.push({ type: 'commandApplied', issuer: st.id, commandType: 'zoneFit' });
}

// ---------------------------------------------------------------- the hour

/** Progress work orders with the construction crew; complete, refund rounding, emit events. */
/**
 * F5.1-03: crew assignment of one hour, from the construction workforce
 * (f.buildCrew) — no person is booked twice: each active order gets an equal
 * share (o.crew), the shares never sum above the crew, and each depot fields
 * at most its crews. Orders beyond the cap, paused, still travelling or
 * waiting for a free depot crew get no crew (o.crew absent; o.wait says why).
 */
export function staffOrders(state: GameState, body: Body, owner: Id, col: Colony, f: Pick<ColonyFlows, 'buildCrew' | 'orderCap'>): WorkOrder[] {
  const used = new Map<number, number>();
  const pass = crewPass(state, owner, body);
  const active: WorkOrder[] = [];
  for (const o of col.orders) {
    delete o.crew;
    delete o.wait;
    // KOMPLEKS-1: a module waits for the hull it stands in (no crew slot taken).
    if (o.after !== undefined) {
      if (!o.paused) o.wait = 'hull';
      continue;
    }
    if (o.paused || o.arrive !== undefined) continue;
    // LOJİSTİK-1: no crew stands at a site its material has not reached.
    if (Object.keys(siteLack(o)).length) {
      o.wait = 'mats';
      continue;
    }
    if (active.length >= f.orderCap) {
      o.wait = 'cap';
      continue;
    }
    if (o.depot === undefined || depotCrews(body, owner, o.depot) === 0) {
      const dep = depotService(body, owner, o.sector, pass);
      if (dep) o.depot = dep.sector;
      else delete o.depot;
    }
    let d = o.depot;
    if (d !== undefined && (used.get(d) ?? 0) >= depotCrews(body, owner, d)) {
      // F6.2-02: the nearest depot is busy: a free crew of the next reachable depot in range walks over.
      const alt = depotOptions(body, owner, o.sector, pass).find((x) => x.sector !== d && x.dist <= x.range && (used.get(x.sector) ?? 0) < depotCrews(body, owner, x.sector));
      if (!alt) {
        o.wait = 'depot';
        continue;
      }
      o.depot = alt.sector;
      d = alt.sector;
      if (alt.travelTicks > 0) {
        o.arrive = state.tick + alt.travelTicks;
        used.set(d, (used.get(d) ?? 0) + 1);
        continue;
      }
    }
    if (d !== undefined) used.set(d, (used.get(d) ?? 0) + 1);
    active.push(o);
  }
  const share = active.length ? Math.floor(f.buildCrew / active.length) : 0;
  for (const o of active) if (share > 0) o.crew = share;
  return active;
}

function loseClaim(state: GameState, st: PoliticalState, col: Colony, o: WorkOrder, events: TickEvent[]): void {
  cancelOrder(state, col, o.id);
  events.push({ type: 'claim', stateId: st.id, bodyId: col.bodyId, sector: o.sector, won: false });
}

function progressOrders(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, events: TickEvent[]): void {
  const body = findBody(state, col.bodyId)!;
  // F5.0-08: an order whose crew is still on the way does not take a share of the crew yet.
  for (const o of col.orders) if (o.arrive !== undefined && o.arrive <= state.tick) delete o.arrive;
  // K2-2: a tile that meanwhile belongs to someone cannot be claimed: the order ends, what is unused comes back.
  for (const o of col.orders.filter((x) => x.kind === 'claim' && body.sectors[x.sector]!.owner !== null)) loseClaim(state, st, col, o, events);
  // F5.1-03: every active order is staffed by one crew of a depot; a depot fields at most depotCrews crews.
  // LOJİSTİK-1: what was destroyed (meteor) or lost with its tile is set aside once more as soon as there is any.
  for (const o of col.orders) {
    if (o.paused || o.after !== undefined) continue;
    const lack = siteLack(o);
    if (!Object.keys(lack).length) continue;
    for (const [m, v] of pairs(awaited(col, { order: o.id }))) addMat(lack, m, -v);
    for (const m of Object.keys(lack) as Material[]) if (lack[m]! <= 0 || !col.stock[m]) delete lack[m];
    if (!Object.keys(lack).length) continue;
    for (const [m, v] of pairs(setAside(state, st, body, col, o.sector, lack, { order: o.id }, SITE_PRIO, true)!.site)) addMat(o.held, m, v);
  }
  const active = staffOrders(state, body, st.id, col, f);
  if (!active.length) return;
  const base = Math.floor((Math.floor(f.buildCrew / active.length) * f.efficiency) / 1000);
  const kit = kitRate(col, 'build');
  // BİLİM-1: the machine parks of the colony serve a number of sites at once, on land and under liquid apart.
  const wet = active.filter((o) => isOcean(body, body.sectors[o.sector]!)).length;
  const landRate = Math.floor(((active.length > wet ? colonyRate(body.sectors, st.id, 'landBuild', active.length - wet) : 1000) * kit) / 1000);
  const liquidRate = Math.floor(((wet ? colonyRate(body.sectors, st.id, 'seaBuild', wet) : 1000) * kit) / 1000);
  const done: WorkOrder[] = [];
  for (const o of active) {
    if (base <= 0) break;
    // F5.0-04: construction techniques of the order's medium speed it up.
    const per = Math.floor((base * (isOcean(body, body.sectors[o.sector]!) ? liquidRate : landRate)) / 1000);
    const step = Math.min(per, o.work - o.done);
    // Materials follow progress, out of what was brought to the site.
    const need: MaterialMap = {};
    for (const [m, v] of Object.entries(o.cost) as [Material, number][]) {
      const before = Math.floor((v * o.done) / o.work);
      const after = Math.floor((v * (o.done + step)) / o.work);
      if (after > before) need[m] = after - before;
    }
    for (const [m, v] of Object.entries(need) as [Material, number][]) addMat(o.held, m, -v);
    book(col, 'build', need, -1);
    o.done += step;
    if (o.done >= o.work) done.push(o);
  }
  // What fills up a module comes before what takes it down, whichever was ordered first.
  for (const o of [...done.filter((x) => x.kind !== 'demolish'), ...done.filter((x) => x.kind === 'demolish')]) {
    const sec = body.sectors[o.sector]!;
    if (o.kind === 'claim') {
      sec.owner = st.id;
      sec.outpost = true;
      events.push({ type: 'claim', stateId: st.id, bodyId: body.id, sector: o.sector, won: true });
    }
    const map = o.layer === 'surface' ? sec.buildings : sec.undergroundBuildings;
    if (o.complex !== undefined) finishComplexOrder(state, st, col, body, sec, o);
    else if (o.kind === 'build' && o.building) map[o.building] = (map[o.building] ?? 0) + 1;
    else if (o.kind === 'fit' && o.fit) {
      setDeepFit(sec, o.fit, (sec.deepFits?.[o.fit] ?? 0) + (o.units ?? 1));
      clampDeep(sec);
    } else if (o.kind === 'excavate') sec.excavatedSlots += 1;
    else if (o.kind === 'demolish' && o.building && (map[o.building] ?? 0) > 0) {
      const v = map[o.building]! - 1;
      if (v === 0) delete map[o.building];
      else map[o.building] = v;
      backTo(state, st, body, col, o.sector, buildCostV2(designOf(state, st.id), o.building), SCRAP_PERMILLE, 'scrap');
      for (const [q, n] of clampDeep(sec)) backTo(state, st, body, col, o.sector, fitCost(designOf(state, st.id), FIT.get(q)!, n), SCRAP_PERMILLE, 'scrap');
    }
    backTo(state, st, body, col, o.sector, o.held);
    col.orders.splice(col.orders.indexOf(o), 1);
    for (const x of col.orders) if (x.after === o.id) delete x.after;
    if (o.complex !== undefined) releaseSlots(state, col, o);
    events.push({ type: 'orderDone', stateId: st.id, bodyId: body.id, orderId: o.id, kind: o.kind, building: o.building, sector: o.sector });
  }
}
/** LOJİSTİK-1: what the rest of an order's work still needs beyond what lies at the site (t). */
export function siteLack(o: Pick<WorkOrder, 'cost' | 'done' | 'work' | 'held'>): MaterialMap {
  const out: MaterialMap = {};
  for (const [m, v] of Object.entries(o.cost) as [Material, number][]) {
    const t = v - Math.floor((v * o.done) / o.work) - (o.held[m] ?? 0);
    if (t > 0) out[m] = t;
  }
  return out;
}

/** KOMPLEKS-1: a finished order of a complex: hull stands, module stands or is filled up, module or complex is gone. */
function finishComplexOrder(state: GameState, st: PoliticalState, col: Colony, body: Body, sec: Sector, o: WorkOrder): void {
  const c = findComplex(sec, o.complex);
  if (!c) return;
  const art = siteArt(state, st.id);
  const raiseHull = () => {
    if (c.want) [c.slot, c.width] = c.want;
    delete c.want;
  };
  if (o.kind === 'hull') raiseHull();
  else if (o.kind === 'build' && o.building) {
    // An order taken over from an older save founds its one-slot complex together with the building.
    if (c.width === 0) raiseHull();
    const m = o.module === undefined ? undefined : c.modules.find((q) => q.id === o.module);
    const units = o.units ?? 1;
    if (m) {
      m.units += units;
      if (o.tier) m.tier = o.tier;
      m.units = Math.min(m.units, unitsOf(m.type, m.tier));
    } else if (o.module !== undefined && freeModules(col, c) <= 0) {
      // The module it was to fill up is gone (meteor) and its place is taken: the material comes back as scrap.
      backTo(state, st, body, col, o.sector, o.cost, SCRAP_PERMILLE, 'scrap');
    } else {
      const made = newModule(body, sec, o.id, o.building, o.tier ?? 's', units, art);
      for (const q of o.fits ?? []) addFit(made, q);
      c.modules.push(made);
    }
  } else if (o.kind === 'fit') {
    const m = c.modules.find((q) => q.id === o.module);
    if (m && o.fit) addFit(m, o.fit);
    else backTo(state, st, body, col, o.sector, o.cost, SCRAP_PERMILLE, 'scrap');
  } else if (o.kind === 'role' && o.building) {
    const m = c.modules.find((q) => q.id === o.module);
    if (!m) backTo(state, st, body, col, o.sector, o.cost, SCRAP_PERMILLE, 'scrap');
    else {
      // What does not serve the new science is taken out: half its material comes back.
      const lost = (m.fits ?? []).filter((q) => !FIT.get(q)!.types.includes(o.building!));
      for (const q of lost) backTo(state, st, body, col, o.sector, fitCost(designOf(state, st.id), FIT.get(q)!, m.units), SCRAP_PERMILLE, 'scrap');
      const keep = (m.fits ?? []).filter((q) => !lost.includes(q));
      if (keep.length) m.fits = keep;
      else delete m.fits;
      m.type = o.building;
    }
  } else if (o.kind === 'demolish') {
    const d = designOf(state, st.id);
    const scrap = (cost: MaterialMap) => {
      backTo(state, st, body, col, o.sector, cost, SCRAP_PERMILLE, 'scrap');
    };
    const gone = o.building === null ? c.modules : c.modules.filter((m) => m.id === o.module);
    for (const m of gone) {
      // What a meteor took while the work ran is not paid back; a migrated order removes one unit.
      const k = Math.min(m.units, o.building === null ? m.units : (o.units ?? m.units));
      backTo(state, st, body, col, o.sector, moduleScrap(d, { type: m.type, units: k }), 1000, 'scrap');
      m.units -= k;
    }
    c.modules = c.modules.filter((m) => m.units > 0);
    if (o.building === null) {
      scrap(hullOf(d, 0, c.width).cost);
      sec.macro = sec.macro!.filter((x) => x.id !== c.id);
    }
  }
  tidy(sec);
  project(sec);
}

/** Meteor damage to work in progress (severity permille): progress and the materials built into it are lost. */
export function damageOrders(state: GameState, body: Body, sector: number, severity: number): void {
  const owner = body.sectors[sector]!.owner;
  if (owner === null || severity <= 0) return;
  const col = state.states.find((s) => s.id === owner)?.life?.colonies.find((c) => c.bodyId === body.id);
  if (!col) return;
  for (const o of col.orders) if (o.sector === sector && o.kind !== 'demolish') o.done -= Math.floor((o.done * Math.min(1000, severity)) / 1000);
}

/** KOMPLEKS-1: restore counts === modules wherever something changed the counts directly. Species worlds only. */
export function reconcileAll(state: GameState): void {
  if (!state.states.some((s) => s.life)) return;
  for (const b of state.bodies) {
    if (b.surfaceKind !== 'rocky') continue;
    for (const sec of b.sectors) if (!inSync(sec)) reconcile(state, b, sec, state.states.find((q) => q.id === sec.owner)?.life?.colonies.find((c) => c.bodyId === b.id), siteArt(state, sec.owner));
  }
}

/** F6.3-02: a vehicle's telemetry record (created on first use). */
export const vlog = (v: NonNullable<Unit['vehicle']>) => (v.log ??= { mapped: 0, assayed: 0, trips: 0, stuckH: 0 });
/** Complete scout surveys that have reached their time (analysis of the unit's sector). */
function finishSurveys(state: GameState, hour: number, events: TickEvent[]): void {
  for (const u of state.units) {
    if (u.surveyEnd < 0 || u.surveyEnd > hour) continue;
    const st = state.states.find((s) => s.id === u.owner);
    const body = findBody(state, u.bodyId);
    u.surveyEnd = -1;
    if (!st || !body) continue;
    const n = body.sectors.length;
    const sector = Math.min(n - 1, Math.floor(u.angle * n));
    const layer = u.surveyDeep ? 'underground' : 'surface';
    delete u.surveyDeep;
    // F6.3-02 telemetry: a vehicle's own analysis count.
    if (u.vehicle && !surveyDone(st, body, sector, layer)) vlog(u.vehicle).assayed++;
    if (layer === 'underground') assayDeep(st, body.id, sector, fullDepth(st));
    else {
      assay(st, body.id, sector);
      // F5.0-04: one-time sample/anomaly reward (a sector pays once per state).
      claimSite(st, geoSeed(state), body, sector, events);
    }
    // K2-1: what this analysis identified, and which of it for the first time ever.
    const fresh = noteFound(st, body, sector, layer, state.tick);
    events.push({ type: 'surveyDone', stateId: st.id, unitId: u.id, bodyId: body.id, sector, layer, fresh });
    // F5.0-06: an exploring scout continues to the next unknown area after its analysis.
    if (u.explore) {
      const t = retargetExplorer(state, u);
      if (t.sector === null) {
        u.explore = false;
        events.push({ type: 'exploreDone', unitId: u.id, reason: t.reason });
      }
    }
  }
}

/**
 * The economy's hour for every species state (after the life hour): surveys,
 * work orders, grid, mining, refining, zone automation (every 6 h) and the
 * daily zone budget reset.
 */
export function updateEconomy(state: GameState, hour: number, events: TickEvent[]): DigLedger {
  finishSurveys(state, hour, events);
  // F5.1-02: safety net: complexes mirror the counts (start kits, migrations, any other change).
  reconcileAll(state);
  // K2-3: what all states together take from the ground this hour.
  const ledger: DigLedger = new Map();
  // ENDÜSTRİ-2B: dissolved salts come back once a day, whoever holds the tile.
  if (hour % 1440 === 0) for (const b of state.bodies) for (const q of b.sectors) if (q.drawn) brineDay(q);
  for (const st of state.states) {
    if (!st.life) continue;
    const scopes: Scope[] = [];
    const quiet: SciencePoints = zeroPoints();
    let atWork = 0;
    let open = false;
    const found: SciencePoints = zeroPoints();
    settleGear(state, st);
    const grids = new Map<Id, GridResult>();
    for (const col of st.life.colonies) {
      if (hour % 1440 === 0) kitDay(findBody(state, col.bodyId)!, st.id, col, holdOf(state, st, col));
      const kits = hasCamp(st, body0(state, col));
      if (kits) campHour(state, st, body0(state, col), col, ledger, events);
      const f = colonyFlows(state, st, col, hour);
      haulHour(state, st, body0(state, col), col, f.haulCrew, f);
      if (hour % 1440 === 720) investDay(state, st, col);
      progressOrders(state, st, col, f, events);
      trainingHour(state, st, col, events);
      const plan = planHour(state, st, col, f, hour, true, ledger);
      applyPlan(state, st, col, f, plan, hour);
      if (kits) campCharge(st, body0(state, col), plan.grid);
      restHour(col, body0(state, col), st.id, workHours(col, plan));
      askPlants(state, st, col, f, plan.grid, hour);
      // ENDÜSTRİ-2.1: final orders: pay what can be paid, state what is still wanted.
      if (demands(col)) finalsHour(state, st, col, plan, events);
      lastSteps.set(col, { tick: state.tick, plan, powerStaff: f.powerStaff });
      // F6.0: vehicle production (biomass, assembly/growth) with this hour's grid and staffing.
      vehicleProductionHour(state, st, col, f, plan.grid, events);
      if (col.yard) yardHour(state, st, body0(state, col), col, { industry: f.staffing.industry, science: f.staffing.science }, plan.grid, { food: f.foodCap, liquidKg: Math.round(f.liquidCap * 1000) });
      grids.set(col.bodyId, plan.grid);
      const labs = labInput(body0(state, col), st, col, plan.grid, f, hour);
      const got = labOutput(st, labs);
      const plain = labOutput(st, { ...labs, labs: [] });
      for (const p of SCIENCE_POOLS) {
        found[p] += got[p];
        quiet[p] += plain[p];
      }
      atWork += labsAtWork(st, labs);
      open ||= labs.population >= OPEN_RATE_MIN_POP;
      if (st.sky) scopes.push(...scopesOf(st, body0(state, col), labs));
      powerAlert(st, col, plan.grid, events, state.tick);
      if (hour % ZONE_PERIOD_TICKS === 0 && col.zones.length) zoneAutomation(state, st, col, f, events);
      if (hour % 1440 === 0) for (const z of col.zones) z.spent = 0;
    }
    // F5.0-07: operating observatories scan the sky (detection, orbit tracking, facing-side mapping).
    const watched = scopes.length ? observeHour(state, st, scopes, events) : null;
    // BİLİM-1: one research hour of the whole state: what all its laboratories found and can work in.
    if (st.research) {
      // BİLİM-2: with enough on record and nobody asking, a laboratory writes nothing more down (it used to pile up for good).
      for (const p of SCIENCE_POOLS) if (!wantsPool(st.research, p)) found[p] = quiet[p];
      researchHour(st, found, events, capacityFor(atWork, open), rigless(state, st));
      for (const col of st.life.colonies) labsRest(st, col, body0(state, col), watched !== null);
    }
    // F6.0: vehicle upkeep, docks and tasks.
    vehicleHour(state, st, events, grids);
  }
  return ledger;
}

/** BİLİM-1: a laboratory whose points nobody wants (and that has no other work) rests like any idle plant (sim/rest). */
function labsRest(st: PoliticalState, col: Colony, body: Body, sky: boolean): void {
  const wanted = Object.fromEntries(LAB_TYPES.map((b) => [b, wantsPool(st.research!, LAB_POOL[b]!) || (b === 'observatory' && sky) || (b === 'biolab' && !!col.vehicleOrders?.length)]));
  const hours: HourOf[] = [];
  for (const sec of body.sectors) if (sec.owner === st.id) for (const b of LAB_TYPES) if (count(sec, b)) hours.push({ kind: b as HourOf['kind'], sector: sec.index, could: 1, did: wanted[b] ? 1 : 0 });
  if (hours.length) restHour(col, body, st.id, hours);
}
/** LOJİSTİK-1.1: what the mines, collectors and plants could do this hour and what they did (sim/rest). */
function workHours(col: Colony, plan: EconomyPlan): HourOf[] {
  const out: HourOf[] = [];
  // Without people or power nothing can be said about the work there is.
  const unknown = (r: string | null) => !!r && /işçi yok|enerji yok|enerji yetersiz|şebeke bağlantısı/.test(r);
  for (const m of plan.mines) if (!unknown(m.reason)) out.push({ kind: 'mine', sector: m.sector, could: Math.max(1, m.rate ?? 1), did: m.amount });
  for (const c of plan.collect) if (!unknown(c.reason)) out.push({ kind: 'collector', sector: c.sector, could: 1, did: c.src && c.milli > 0 ? 1 : 0 });
  for (const w of plan.works) {
    if (unknown(w.reason)) continue;
    // A vehicle in the hall, by-products to separate: work that is not a batch.
    const other = (w.facility === 'workshop' && col.vehicleOrders?.some((o) => o.sector === w.sector)) || (w.facility === 'refinery' && plan.sep > 0);
    const did = w.batches.reduce((a, b) => a + b.n * PROCESS.get(b.process)!.time, 0);
    if (other) out.push({ kind: w.facility, sector: w.sector, could: 1, did: 1 });
    // Less than a batch's time together: nothing was tried yet.
    else if (w.milli >= 1000) out.push({ kind: w.facility, sector: w.sector, could: w.milli, did: Math.min(w.milli, did + (did ? 999 : 0)) });
    else if (w.milli < 0) out.push({ kind: w.facility, sector: w.sector, could: 1, did: 1 });
  }
  return out;
}
/** LOJİSTİK-1: what the stores of plants want for the coming day (every few hours), and the fuel of the reactors. */
function askPlants(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, grid: GridResult, hour: number): void {
  const body = body0(state, col);
  for (const sec of body.sectors) if (sec.owner === st.id && sec.buildings.reactor) askAt(st, body, col, sec.index, 'nuclearFuel', 2 * sec.buildings.reactor);
  if ((hour / 60) % WANT_EVERY_H !== 0 && state.tick > 60) return;
  for (const s of col.stores) delete s.want;
  for (const [id, w] of plantWants(state, st, col, f, hour, grid)) if (Object.keys(w.mats).length) openStore(col, id, w.sector).want = canonicalMats(w.mats);
}

/**
 * F6.3-CLOSE-04: the plan each colony really applied in its last completed economy hour (memo for the
 * activity layer: never saved, never read by the simulation; absent after a load until the next hour).
 */
const lastSteps = new WeakMap<Colony, { tick: number; plan: EconomyPlan; powerStaff: number }>();
export const lastStep = (col: Colony): { tick: number; plan: EconomyPlan; powerStaff: number } | undefined => lastSteps.get(col);

/** F4.1-04 energy warning thresholds (permille of demand served): warn below ON, clear at or above OFF. */
export const POWER_WARN_ON = 900;
export const POWER_WARN_OFF = 980;
/**
 * One grouped energy warning per colony with hysteresis: it turns on when less
 * than 90 % of the demand is served or a consumer has no grid connection, and
 * off only once 98 % is served and every consumer is connected (no flapping at
 * dusk). The event lists the short components' sectors (grouped, at most 8).
 * A shortage that comes back within a day of clearing (e.g. every night on
 * solar without batteries) sets the alert again silently: one toast a day.
 */
export const POWER_WARN_QUIET_TICKS = 1440;
function powerAlert(st: PoliticalState, col: Colony, grid: GridResult, events: TickEvent[], tick: number): void {
  const demand = grid.components.reduce((a, c) => a + c.demandKw, 0);
  const served = grid.components.reduce((a, c) => a + c.servedKw, 0);
  const ratio = demand === 0 ? 1000 : Math.floor((served * 1000) / demand);
  const on = col.powerAlert === true;
  const bad = ratio < POWER_WARN_ON || grid.unconnected.length > 0;
  const good = ratio >= POWER_WARN_OFF && grid.unconnected.length === 0;
  if (!on && bad) {
    col.powerAlert = true;
    if (col.powerAlertOff !== undefined && tick - col.powerAlertOff < POWER_WARN_QUIET_TICKS) return;
    const sectors = [...new Set([...grid.components.filter((c) => c.servedKw < c.demandKw).flatMap((c) => c.nodes), ...grid.unconnected])].sort((a, b) => a - b).slice(0, 8);
    events.push({ type: 'powerWarning', stateId: st.id, bodyId: col.bodyId, on: true, deficitKw: demand - served, unconnected: grid.unconnected.length, sectors });
  } else if (on && good) {
    delete col.powerAlert;
    col.powerAlertOff = tick;
    events.push({ type: 'powerWarning', stateId: st.id, bodyId: col.bodyId, on: false, deficitKw: 0, unconnected: 0, sectors: [] });
  }
}

/** Convenience for zone validation. */
export function zoneOverlaps(col: Colony, n: number, from: number, to: number, layer: Zone['layer'], except: Id | null): boolean {
  const mine = new Set(rangeSectors(from, to, n));
  return col.zones.some((z) => z.id !== except && z.layer === layer && rangeSectors(z.from, z.to, n).some((i) => mine.has(i)));
}

// ------------------------------------------------------------ zone templates (F4.1-04)

export const MAX_TEMPLATES = 16;
export interface TemplatePreview {
  ok: boolean;
  reason: string | null;
  from: number;
  to: number;
  /** Owned sectors in the range, free slots there and the slots the plan still needs. */
  owned: number;
  freeSlots: number;
  needSlots: number;
  /** Materials for the buildings the plan still lacks in the range, and what the stock misses. */
  cost: MaterialMap;
  missing: string | null;
}
/** Where a template would go (span from `from`), and whether area, permission and stock allow it. */
export function templatePreview(state: GameState, stId: Id, bodyId: Id, tpl: ZoneTemplate, from: number): TemplatePreview {
  const st = state.states.find((s) => s.id === stId)!;
  const body = findBody(state, bodyId);
  const n = body?.sectors.length ?? 0;
  const to = n ? (from + tpl.span - 1) % n : 0;
  const out: TemplatePreview = { ok: false, reason: null, from, to, owned: 0, freeSlots: 0, needSlots: 0, cost: {}, missing: null };
  const fail = (r: string) => ((out.reason = r), out);
  const col = st.life?.colonies.find((c) => c.bodyId === bodyId);
  if (!body || !col) return fail('bu gövdede koloniniz yok');
  if (from < 0 || from >= n) return fail('başlangıç sektörü gövde dışında');
  if (tpl.span > n) return fail('şablon bu gövdeden geniş');
  const secs = rangeSectors(from, to, n).map((i) => body.sectors[i]!);
  const mine = secs.filter((s) => s.owner === stId);
  out.owned = mine.length;
  if (!mine.length) return fail('aralıkta sahip olunan sektör yok (yetki)');
  if (mine.length < secs.length) return fail(`aralıktaki ${secs.length - mine.length} sektör sizin değil (yetki)`);
  if (zoneOverlaps(col, n, from, to, tpl.layer, null)) return fail('başka bir bölgeyle çakışıyor');
  if (col.zones.length >= 32) return fail('en fazla 32 bölge');
  const d = designOf(state, stId);
  for (const s of mine) {
    if (tpl.layer === 'surface') {
      // KOMPLEKS-1: free module places (standing complexes and empty macro slots).
      const q = sectorModules(body, s, col);
      out.freeSlots += Math.max(0, q.cap - q.used);
    } else out.freeSlots += Math.max(0, s.excavatedSlots - usedSlots(s.undergroundBuildings) - pendingIn(col, s.index, 'underground'));
  }
  for (const [b, k] of Object.entries(tpl.plan) as [BuildingType, number][]) {
    const have = mine.reduce((a, s) => a + ((tpl.layer === 'surface' ? s.buildings : s.undergroundBuildings)[b] ?? 0), 0);
    const lack = Math.max(0, k - have);
    if (b !== 'pylon') out.needSlots += tpl.layer === 'surface' ? Math.ceil(lack / unitsOf(b, 's')) : lack;
    for (const [m, v] of Object.entries(buildCostV2(d, b)) as [Material, number][]) out.cost[m] = (out.cost[m] ?? 0) + v * (b !== 'pylon' && tpl.layer === 'surface' ? Math.ceil(lack / unitsOf(b, 's')) * unitsOf(b, 's') : lack);
    if (lack && tpl.layer === 'underground' && !UNDERGROUND_BUILDINGS.includes(b)) return fail(`${b} yeraltına kurulamaz`);
    if (lack && b === 'ranch' && !canRanch(d)) return fail('şablondaki kapalı yetiştirme bu türe uygun değil');
  }
  if (out.needSlots > out.freeSlots) return fail(`alan yetersiz: plan ${out.needSlots} yer istiyor, ${out.freeSlots} boş`);
  if (!has(col.stock, out.cost)) {
    out.missing = missing(col.stock, out.cost);
    return fail(`malzeme yetersiz: ${out.missing}`);
  }
  out.ok = true;
  return out;
}
