/**
 * Gameplay effects of a state's species inside the simulation (F2.0-03).
 * The neutral default species leaves every rule exactly as in F0/F1.0
 * (old saves continue hash-identically, tested).
 */
import { BUILD_COST, EXCAVATE_COST } from './constants';
import { habitableSector } from './environment';
import { DEFAULT_SPECIES, moves, scaledCost, speciesEffects, type SpeciesDesign } from './species';
import type { Body, BuildingType, GameState, Id, Resource, ResourceMap, Sector } from './types';

export function designOf(state: Pick<GameState, 'states' | 'species'>, stateId: Id | null): SpeciesDesign {
  if (stateId === null) return DEFAULT_SPECIES;
  const st = state.states.find((s) => s.id === stateId);
  return (st && state.species[st.speciesIndex]?.design) ?? DEFAULT_SPECIES;
}

/** Why a ground unit of this species cannot enter the sector, or null if it can. */
export function blockedReason(d: SpeciesDesign, body: Body, sec: Sector): string | null {
  const m = moves(d);
  const air = body.atmosphereKm > 0 && m.fly;
  const ocean = sec.elevationM < body.seaLevelM;
  if (ocean && !m.liquid && !air) return `ocean at sector ${sec.index}`;
  if (!ocean && !m.land && !air) return `land at sector ${sec.index}`;
  return null;
}

/** Sectors where this species can live and put buildings on the surface. */
export function canBuildIn(d: SpeciesDesign, body: Body, sec: Sector): boolean {
  return body.surfaceKind === 'rocky' && habitableSector(d, body, sec.elevationM);
}

function scale(base: ResourceMap, permille: number): ResourceMap {
  if (permille === 1000) return base;
  const out: ResourceMap = {};
  for (const [res, v] of Object.entries(base) as [Resource, number][]) out[res] = scaledCost(v, permille);
  return out;
}

export function buildCost(d: SpeciesDesign, building: BuildingType): ResourceMap {
  return scale(BUILD_COST[building], speciesEffects(d).buildCost);
}

/** Subterranean species dig for a living: excavation costs half (then the build modifier). */
export function excavateCost(d: SpeciesDesign): ResourceMap {
  const p = speciesEffects(d).buildCost;
  return scale(EXCAVATE_COST, d.habitat === 'subterranean' ? Math.round(p / 2) : p);
}

/** Permille of population that an impact of `severity` removes in a sector owned by this species. */
export function populationLoss(pop: number, severity: number, d: SpeciesDesign): number {
  const r = speciesEffects(d).resilience;
  if (r === 0) return Math.floor((pop * severity) / 1000);
  return Math.floor((pop * severity * (1000 - r)) / 1_000_000);
}
