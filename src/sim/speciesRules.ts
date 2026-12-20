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

/**
 * Why a surface unit of this species cannot enter the sector, or null if it
 * can (F2.1-01). One rule for the player, AI and authoritative commands:
 * habitat decides where the species may be, locomotion how it gets there;
 * flight works only inside an atmosphere and never lets an aquatic species
 * leave the liquid. Returns a short stable code "<kind> at sector <n>"
 * (stored in unit.stallReason, so it is part of the state hash; the F0 code
 * "ocean at sector n" is kept); blockedText explains it to the player.
 *   ocean: the habitat does not allow liquid; swim: amphibious but cannot
 *   swim; shore: aquatic species cannot leave the liquid; land: cannot walk.
 */
export function blockedReason(d: SpeciesDesign, body: Body, sec: Sector): string | null {
  const m = moves(d);
  const air = body.atmosphereKm > 0 && m.fly;
  if (sec.elevationM < body.seaLevelM) {
    if (m.liquid || air) return null;
    return `${d.habitat === 'amphibious' || d.habitat === 'aquatic' ? 'swim' : 'ocean'} at sector ${sec.index}`;
  }
  if (m.land || air) return null;
  return `${d.habitat === 'aquatic' ? 'shore' : 'land'} at sector ${sec.index}`;
}

const BLOCKED_TEXT: Record<string, string> = {
  ocean: 'sıvı bölge: bu türün yaşam alanı sıvıya izin vermiyor (kanat yalnızca atmosferde aşar)',
  swim: 'sıvı bölge: bu gövde yüzemiyor (yüzgeç, dokunaç veya yüzgeçli kuyruk gerekir)',
  shore: 'kara bölge: sucul tür bacak veya kanatla da sıvıdan çıkamaz',
  land: 'kara bölge: bu gövde karada yürüyemiyor (yalnızca yüzgeç yetmez; bacak veya dokunaç gerekir)',
};

/** Player-facing explanation of a blockedReason code. */
export function blockedText(reason: string): string {
  const m = /^(\w+) at sector (\d+)$/.exec(reason);
  return m && BLOCKED_TEXT[m[1]!] ? `sektör ${m[2]}: ${BLOCKED_TEXT[m[1]!]}` : reason;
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

/**
 * Excavation: build modifier x dig modifier (digger claws, segmented plans,
 * chemotrophs); subterranean species dig for a living and pay half.
 */
export function excavateCost(d: SpeciesDesign): ResourceMap {
  const e = speciesEffects(d);
  const p = e.digCost === 1000 ? e.buildCost : Math.round((e.buildCost * e.digCost) / 1000);
  return scale(EXCAVATE_COST, d.habitat === 'subterranean' ? Math.round(p / 2) : p);
}

/** Permille of population that an impact of `severity` removes in a sector owned by this species. */
export function populationLoss(pop: number, severity: number, d: SpeciesDesign): number {
  const r = speciesEffects(d).resilience;
  if (r === 0) return Math.floor((pop * severity) / 1000);
  return Math.floor((pop * severity * (1000 - r)) / 1_000_000);
}
