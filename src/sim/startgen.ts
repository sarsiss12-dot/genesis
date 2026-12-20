/**
 * Seeded AI species and homeworld co-generation (F2.0-05, GEN-WORLD-08).
 * AI species obey exactly the same validation and compatibility rules as the
 * player's species. A body is chosen first, then a species that can live on
 * it; bounded retries, then a fallback compatible with the home planet, then
 * an explicit error. No invalid start is ever produced.
 */
import { nextInt, type RngState } from './rng';
import {
  ANATOMY,
  BIOCHEM_SOLVENTS,
  BIOCHEMS,
  HABITATS,
  INCOMPATIBLE_TRAITS,
  METABOLISMS,
  POINT_BUDGET,
  pointsUsed,
  TRAITS,
  validateSpecies,
  type Biochem,
  type Habitat,
  type Metabolism,
  type SlotId,
  type Solvent,
  type SpeciesDesign,
} from './species';
import { assess, type Assessment } from './environment';
import type { Body, Id } from './types';

const pick = <T>(rng: RngState, xs: readonly T[]): T => xs[nextInt(rng, 0, xs.length - 1)]!;

const AI_NAMES = ['Vel', 'Orun', 'Sika', 'Thar', 'Muun', 'Ekri', 'Zan', 'Ilo'];

/** A random valid species living in `solvent`. */
export function randomSpecies(rng: RngState, solvent: Solvent, color: string, habitats: readonly Habitat[] = HABITATS): SpeciesDesign {
  const biochems = BIOCHEMS.filter((b) => BIOCHEM_SOLVENTS[b].includes(solvent));
  const biochem: Biochem = pick(rng, biochems);
  const habitat: Habitat = pick(rng, habitats);
  let metabolism: Metabolism = pick(rng, METABOLISMS);
  if (habitat === 'subterranean' && metabolism === 'phototroph') metabolism = 'chemotroph';
  const anatomy = {} as Record<SlotId, string>;
  for (const slot of ANATOMY) {
    let opts = slot.options;
    if (slot.id === 'locomotion' && (habitat === 'terrestrial' || habitat === 'subterranean')) opts = opts.filter((o) => o.moves?.includes('land'));
    anatomy[slot.id] = pick(rng, opts).id;
  }
  const traits: string[] = [];
  const want = nextInt(rng, 0, 2);
  for (let k = 0; k < 6 && traits.length < want; k++) {
    const t = pick(rng, TRAITS).id;
    if (traits.includes(t) || INCOMPATIBLE_TRAITS.some(([a, b]) => (a === t && traits.includes(b)) || (b === t && traits.includes(a)))) continue;
    traits.push(t);
  }
  const d: SpeciesDesign = { name: pick(rng, AI_NAMES), color, biochem, solvent, metabolism, habitat, anatomy, traits, pointBudget: true, fantasy: false };
  // Keep within the point budget: drop traits, then fall back to cost-0 parts.
  while (pointsUsed(d) > POINT_BUDGET && d.traits.length) d.traits.pop();
  for (const slot of ANATOMY) if (pointsUsed(d) > POINT_BUDGET) d.anatomy[slot.id] = slot.options.find((o) => o.cost === 0 && (slot.id !== 'locomotion' || o.moves?.includes('land') || habitat === 'aquatic' || habitat === 'amphibious'))!.id;
  return d;
}

export interface Placement {
  design: SpeciesDesign;
  body: Body;
  assessment: Assessment;
  attempts: number;
  fallback: boolean;
}

export class StartGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StartGenerationError';
  }
}

export const MAX_AI_ATTEMPTS = 20;

/**
 * Co-generate one AI species and its start body. `candidates`: bodies it may
 * start on (each non-home body hosts one state); `home`: the player's home
 * planet, usable as a fallback start.
 */
export function placeAiSpecies(rng: RngState, candidates: readonly Body[], home: Body, color: string): Placement {
  const usable = candidates.filter((b) => b.climate?.liquid && b.sectors.length >= 16);
  for (let attempt = 1; attempt <= MAX_AI_ATTEMPTS && usable.length; attempt++) {
    const body = pick(rng, usable);
    const design = randomSpecies(rng, body.climate!.liquid!, color);
    if (validateSpecies(design).errors.length) continue;
    const a = assess(design, body, body.climate);
    if (a.blocking.length === 0) return { design, body, assessment: a, attempts: attempt, fallback: false };
  }
  // Fallback: a species built for the home planet's conditions (shares the world).
  if (home.climate?.liquid) {
    for (const habitats of [['terrestrial'], ['amphibious'], ['aquatic']] as const) {
      const design = randomSpecies(rng, home.climate.liquid, color, habitats);
      const a = assess(design, home, home.climate);
      if (!validateSpecies(design).errors.length && a.blocking.length === 0) return { design, body: home, assessment: a, attempts: MAX_AI_ATTEMPTS, fallback: true };
    }
  }
  throw new StartGenerationError('YZ türü için yaşanabilir bir başlangıç gövdesi bulunamadı. Başka bir tohum veya daha az devlet deneyin.');
}

/** Ids of bodies an AI may start on (rocky planets and moons, not the home planet unless shared). */
export function aiCandidates(bodies: readonly Body[], taken: ReadonlySet<Id>): Body[] {
  return bodies.filter((b) => (b.kind === 'planet' || b.kind === 'moon') && b.surfaceKind === 'rocky' && !taken.has(b.id));
}
