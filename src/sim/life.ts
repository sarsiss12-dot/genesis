/**
 * Simplified food and life-liquid economy (F2.1-06, DEC-0024). Runs only for
 * states whose `life` is set (new pregame games); classic worlds and saves
 * made before F2.1 keep `life: null` and continue exactly as before.
 *
 * Units: 1 food = one person's daily ration; 1 liquid = one person's daily
 * life-liquid. Every hour (60 ticks) farms produce by the species' food path
 * and pumps by the solvent supply; the population consumes; stocks are capped
 * by storage. Shortage lowers health, which shrinks the population daily;
 * restored supply restores health. No phantom or negative stock.
 */
import { floraCap } from './biosphere';
import { isOcean } from './coords';
import { designOf } from './speciesRules';
import { speciesEffects, type SpeciesDesign } from './species';
import type { TickEvent } from './events';
import type { Body, GameState, Id, PoliticalState, Sector } from './types';

export const LIFE_PERIOD_TICKS = 60;
export const DAY_TICKS = 1440;
/** Food per farm per hour at a yield factor of 1000. */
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

export interface LifeFlows {
  population: number;
  /** Per hour. */
  foodProd: number;
  foodUse: number;
  liquidProd: number;
  liquidUse: number;
  foodCap: number;
  liquidCap: number;
  housing: number;
  /** Why liquid production is zero, if it is. */
  liquidNote: string | null;
  /** Food path explanation (player-facing). */
  foodPath: string;
}

/** Food yield factor (permille) of one farm in a sector, by the species' food path. */
export function farmFactor(d: SpeciesDesign, body: Body, sec: Sector): number {
  const c = body.climate;
  if (d.metabolism === 'phototroph') return Math.max(100, Math.min(1500, c?.fluxPermille ?? 0));
  if (d.metabolism === 'chemotroph') return (sec.surface.iron ?? 0) > 0 || sec.excavatedSlots > 0 ? 1000 : 850;
  const diet = d.diet ?? 'omnivore';
  if (diet === 'herbivore') return Math.min(1200, Math.floor((sec.flora * 3) / 2));
  if (diet === 'carnivore') return Math.min(1000, sec.flora);
  return Math.min(1100, Math.floor((sec.flora * 5) / 4));
}

/** Flora (permille) a sector loses per hour to the farms in it (heterotrophs only). */
export function harvestPerHour(d: SpeciesDesign, farms: number): number {
  if (d.metabolism !== 'heterotroph' || farms === 0) return 0;
  const div = d.diet === 'herbivore' ? 2 : d.diet === 'carnivore' ? 4 : 3;
  return Math.ceil(farms / div);
}

export function foodPathText(d: SpeciesDesign): string {
  if (d.metabolism === 'phototroph') return 'ışık bahçeleri: yıldız ışığıyla üretim';
  if (d.metabolism === 'chemotroph') return 'mineral kaynaklar: bitki örtüsüne bağlı değil';
  return { herbivore: 'yerli bitki örtüsünün hasadı', carnivore: 'yerli hayvan benzeri yaşamın avı (bitki örtüsüne bağlı)', omnivore: 'bitki hasadı ve av' }[d.diet ?? 'omnivore'];
}

/**
 * Life liquid one pump in this sector yields per hour: 0 if the body holds no
 * liquid of the species' own solvent (resupply is F4/F7); full yield in or
 * near the liquid (PUMP_REACH sectors) and for subterranean species (buried
 * aquifers); half from inland wells.
 */
export function pumpYield(d: SpeciesDesign, body: Body, sec: Sector): number {
  if (body.climate?.liquid !== d.solvent) return 0;
  if (isOcean(body, sec) || d.habitat === 'subterranean') return PUMP_YIELD;
  const n = body.sectors.length;
  for (let k = 1; k <= PUMP_REACH; k++) if (isOcean(body, body.sectors[(sec.index + k) % n]!) || isOcean(body, body.sectors[(sec.index - k + n) % n]!)) return PUMP_YIELD;
  return PUMP_YIELD / 2;
}

const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b);

export function lifeFlows(state: GameState, st: PoliticalState): LifeFlows {
  const d = designOf(state, st.id);
  const e = speciesEffects(d);
  let population = 0;
  let foodProd = 0;
  let liquidProd = 0;
  let storage = 0;
  let housing = 0;
  let pumps = 0;
  let reachable = 0;
  for (const body of state.bodies) {
    for (const sec of body.sectors) {
      if (sec.owner !== st.id) continue;
      population += sec.population;
      const farms = sec.buildings.farm ?? 0;
      if (farms) foodProd += Math.floor((farms * FARM_YIELD * farmFactor(d, body, sec)) / 1000);
      storage += (sec.buildings.storage ?? 0) + (sec.undergroundBuildings.storage ?? 0);
      housing += (sec.buildings.housing ?? 0) + (sec.undergroundBuildings.housing ?? 0);
      const p = sec.buildings.pump ?? 0;
      pumps += p;
      const y = p ? pumpYield(d, body, sec) : 0;
      if (y) {
        reachable += p;
        liquidProd += p * y;
      }
    }
  }
  const foodUse = population === 0 ? 0 : ceilDiv(population * e.foodNeed, 24_000);
  const liquidUse = population === 0 ? 0 : ceilDiv(population * e.liquidNeed, 24_000);
  const days = CAP_DAYS_BASE + CAP_DAYS_PER_STORAGE * storage;
  let liquidNote: string | null = null;
  if (liquidProd === 0) liquidNote = pumps === 0 ? 'pompa yok' : reachable === 0 ? 'pompalar türün çözücüsüne ulaşamıyor (ikmal F4/F7)' : null;
  return { population, foodProd, foodUse, liquidProd, liquidUse, foodCap: foodUse * 24 * days, liquidCap: liquidUse * 24 * days, housing: housing * PEOPLE_PER_HOUSING, liquidNote, foodPath: foodPathText(d) };
}

/** Flora regrowth toward the cap and harvest by farms (hourly; only on bodies with a running economy). */
function updateFlora(state: GameState, active: ReadonlySet<Id>): void {
  for (const body of state.bodies) {
    if (!body.climate?.life) continue;
    for (const sec of body.sectors) {
      const cap = floraCap(body, sec);
      let f = sec.flora;
      if (sec.owner !== null && active.has(sec.owner)) f -= harvestPerHour(designOf(state, sec.owner), sec.buildings.farm ?? 0);
      if (f < cap) f += ceilDiv((cap - f) * 2, 100);
      f = Math.max(0, Math.min(cap, f));
      sec.flora = f;
    }
  }
}

export function updateLife(state: GameState, events: TickEvent[]): void {
  if (state.tick % LIFE_PERIOD_TICKS !== 0) return;
  const active = new Set<Id>();
  for (const st of state.states) if (st.life) active.add(st.id);
  if (active.size === 0) return;
  updateFlora(state, active);
  const daily = state.tick % DAY_TICKS === 0;
  for (const st of state.states) {
    const life = st.life;
    if (!life) continue;
    const f = lifeFlows(state, st);
    const food = life.food + f.foodProd - f.foodUse;
    const liquid = life.liquid + f.liquidProd - f.liquidUse;
    const foodShort = food < 0;
    const liquidShort = liquid < 0;
    life.food = Math.max(0, Math.min(f.foodCap, food));
    life.liquid = Math.max(0, Math.min(f.liquidCap, liquid));
    const before = life.health;
    if (foodShort || liquidShort) life.health = Math.max(0, life.health - (foodShort ? 8 : 0) - (liquidShort ? 12 : 0));
    else life.health = Math.min(1000, life.health + 5);
    if (before >= 700 && life.health < 700) events.push({ type: 'shortage', stateId: st.id, food: foodShort, liquid: liquidShort });
    if (daily) applyDailyPopulation(state, st, f);
  }
}

/** Daily: low health shrinks the population; good health and free housing let it grow slowly. */
function applyDailyPopulation(state: GameState, st: PoliticalState, f: LifeFlows): void {
  const life = st.life!;
  let permille = 0;
  if (life.health < 700) permille = -Math.min(50, Math.max(1, Math.floor((700 - life.health) / 10)));
  else if (life.health >= 900 && life.food >= f.foodUse * 24 && life.liquid >= f.liquidUse * 24 && f.population < f.housing) permille = 2;
  if (permille === 0) return;
  for (const body of state.bodies)
    for (const sec of body.sectors) {
      if (sec.owner !== st.id || sec.population === 0) continue;
      const delta = permille < 0 ? -Math.ceil((sec.population * -permille) / 1000) : Math.floor((sec.population * permille) / 1000);
      sec.population = Math.max(0, sec.population + delta);
    }
}
