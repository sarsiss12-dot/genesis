/**
 * F4.1-03 (KI-0034) liquid and gas stocks. Fluids have their own ids, phases
 * and storage classes, separate from solid materials (t in the solid depot):
 * solvents (a species' life liquid) and future fuels. One physical stock is
 * counted once: the colony's life liquid (Colony.liquid, t) is the physical
 * stock of its solvent; a fuel reservation of the same fluid (Colony.fuelReserve)
 * is a share of that stock, never extra. The life-safety reserve (one day of
 * use) comes first; fuel can only reserve what is left.
 *
 * Tanks hold fluids; their capacity depends on a simple pressure/thermal
 * profile of the fluid at the body's temperature and falls with sector damage.
 * Fuel recipes are a locked registry for F5 research: nothing produces fuel
 * in this version (no fake fuel).
 */
import type { Body, Colony, Sector } from './types';
import type { Solvent } from './species';

export const FLUIDS = ['water', 'ammonia', 'methane', 'formamide', 'hydrogen', 'oxygen'] as const;
export type Fluid = (typeof FLUIDS)[number];
export type Phase = 'liquid' | 'gas';
export const PHASE_LABEL: Record<Phase, string> = { liquid: 'sıvı', gas: 'gaz' };
export type TankProfile = 'ambient' | 'heated' | 'pressurized' | 'cryogenic';

export interface FluidSpec {
  label: string;
  /** Melting and boiling point at one atmosphere, K. */
  meltK: number;
  boilK: number;
  /** A species can use it as its life solvent. */
  solvent: boolean;
  /** Can later serve as fuel or oxidiser (recipes locked until F5). */
  fuel: boolean;
}
export const FLUID_SPEC: Readonly<Record<Fluid, FluidSpec>> = {
  water: { label: 'Su', meltK: 273, boilK: 373, solvent: true, fuel: false },
  ammonia: { label: 'Amonyak', meltK: 195, boilK: 240, solvent: true, fuel: true },
  methane: { label: 'Metan', meltK: 91, boilK: 112, solvent: true, fuel: true },
  formamide: { label: 'Formamid', meltK: 275, boilK: 483, solvent: true, fuel: false },
  hydrogen: { label: 'Hidrojen', meltK: 14, boilK: 20, solvent: false, fuel: true },
  oxygen: { label: 'Oksijen', meltK: 54, boilK: 90, solvent: false, fuel: true },
};

/** Phase of a fluid at a temperature (frozen fluids count as liquid in a heated tank). */
export function phaseAt(f: Fluid, tempK: number): Phase {
  return tempK > FLUID_SPEC[f].boilK ? 'gas' : 'liquid';
}
/** Storage class a tank needs for a fluid at the body's temperature. */
export function tankProfile(f: Fluid, tempK: number): TankProfile {
  const s = FLUID_SPEC[f];
  if (tempK < s.meltK) return 'heated';
  if (tempK <= s.boilK) return 'ambient';
  return s.boilK < 150 ? 'cryogenic' : 'pressurized';
}
export const PROFILE_LABEL: Record<TankProfile, string> = { ambient: 'ortam basıncı', heated: 'ısıtmalı (donma noktası altı)', pressurized: 'basınçlı (kaynama noktası üstü)', cryogenic: 'kriyojenik (soğutmalı)' };
/** Usable share of a tank's volume per profile, permille (pressure walls, insulation, boil-off margin). */
export const PROFILE_PERMILLE: Record<TankProfile, number> = { ambient: 1000, heated: 850, pressurized: 600, cryogenic: 500 };
/** Fluid one ambient tank holds, t. */
export const TANK_T = 40_000;

/** Effective tank capacity of a sector (t): count x profile share x (1 - damage). */
export function sectorTankT(sec: Sector, profile: TankProfile): number {
  const n = (sec.buildings.tank ?? 0) + (sec.undergroundBuildings.tank ?? 0);
  if (!n) return 0;
  return Math.floor((n * TANK_T * PROFILE_PERMILLE[profile] * (1000 - Math.min(1000, sec.damage))) / 1_000_000);
}
/** Nominal (undamaged) tank capacity, to report what damage took. */
export function sectorTankNominalT(sec: Sector, profile: TankProfile): number {
  const n = (sec.buildings.tank ?? 0) + (sec.undergroundBuildings.tank ?? 0);
  return Math.floor((n * TANK_T * PROFILE_PERMILLE[profile]) / 1000);
}

/** Locked fuel recipes (F5 research). Listed so the UI and saves can refer to them; none runs. */
export interface FuelRecipe {
  id: string;
  fuel: Fluid;
  label: string;
  lock: string;
}
export const FUEL_RECIPES: readonly FuelRecipe[] = [
  { id: 'electrolysis', fuel: 'hydrogen', label: 'Elektroliz: su + enerji → hidrojen + oksijen', lock: 'F5 araştırması (yakıt kimyası)' },
  { id: 'methaneFuel', fuel: 'methane', label: 'Metan yakıtı: arıtma + sıvılaştırma', lock: 'F5 araştırması (yakıt kimyası)' },
  { id: 'ammoniaFuel', fuel: 'ammonia', label: 'Amonyak yakıtı: arıtma + basınçlı depolama', lock: 'F5 araştırması (yakıt kimyası)' },
];
export function fuelRecipeLock(id: string): string {
  return FUEL_RECIPES.find((r) => r.id === id)?.lock ?? 'bilinmeyen tarif';
}

export interface FluidLedger {
  fluid: Fluid;
  phase: Phase;
  profile: TankProfile;
  /** Physical stock (t), counted once. */
  physical: number;
  cap: number;
  /** Tank capacity (t) and what damage took from it. */
  tankT: number;
  tankLostT: number;
  tanks: number;
  /** Life-safety reserve (one day of use), then the fuel share (only of what is left). */
  reservedLife: number;
  reservedFuel: number;
  free: number;
  prod: number;
  use: number;
  /** Why the stock cannot grow, or null. */
  stop: string | null;
}

/** Ledger of a colony's solvent (pure; flows from colonyFlows). */
export function fluidLedger(body: Body, owner: number, col: Colony, solvent: Solvent | Fluid, flows: { liquidProd: number; liquidUse: number; liquidCap: number }): FluidLedger {
  const fluid = solvent as Fluid;
  const tempK = body.climate?.tempK ?? 0;
  const profile = tankProfile(fluid, tempK);
  let tankT = 0;
  let nominal = 0;
  let tanks = 0;
  for (const sec of body.sectors) {
    if (sec.owner !== owner) continue;
    tanks += (sec.buildings.tank ?? 0) + (sec.undergroundBuildings.tank ?? 0);
    tankT += sectorTankT(sec, profile);
    nominal += sectorTankNominalT(sec, profile);
  }
  const physical = col.liquid;
  const reservedLife = Math.min(physical, flows.liquidUse * 24);
  const reservedFuel = FLUID_SPEC[fluid].fuel ? Math.min(col.fuelReserve ?? 0, physical - reservedLife) : 0;
  let stop: string | null = null;
  if (flows.liquidProd > flows.liquidUse && physical >= flows.liquidCap) stop = nominal > tankT ? 'tanklar hasarlı ve dolu: fazlası taşıyor' : 'tanklar dolu: fazlası taşıyor (tank kurun)';
  else if (flows.liquidProd === 0 && flows.liquidUse > 0) stop = 'üretim yok (pompa veya çözücü yok)';
  return { fluid, phase: phaseAt(fluid, tempK), profile, physical, cap: flows.liquidCap, tankT, tankLostT: nominal - tankT, tanks, reservedLife, reservedFuel, free: physical - reservedLife - reservedFuel, prod: flows.liquidProd, use: flows.liquidUse, stop };
}
