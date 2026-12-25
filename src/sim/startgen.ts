/**
 * Seeded AI species and homeworld co-generation (F2.0-05, GEN-WORLD-08).
 * AI species obey exactly the same validation and compatibility rules as the
 * player's species. A body is chosen first, then a species that can live on
 * it; bounded retries, then a fallback compatible with the home planet, then
 * an explicit error. No invalid start is ever produced.
 */
import { nextInt, type RngState } from './rng';
import {
  BIOCHEM_SOLVENTS,
  BIOCHEMS,
  BODY_PLANS,
  COUNT_SLOTS,
  COVERINGS,
  DIETS,
  NEW_GAME_HABITATS,
  INCOMPATIBLE_TRAITS,
  locomotion,
  MANIPULATORS,
  METABOLISMS,
  PLAN_LIMITS,
  POINT_BUDGET,
  pointsUsed,
  SENSES,
  SIZES,
  TRAITS,
  validateSpecies,
  type Anatomy,
  type Biochem,
  type CountSlot,
  type Habitat,
  type Metabolism,
  type Solvent,
  type SpeciesDesign,
} from './species';
import { assess, type Assessment } from './environment';
import { FOOD_LABOUR_MAX, foodLabour } from './life';
import type { Body, Id } from './types';

const pick = <T>(rng: RngState, xs: readonly T[]): T => xs[nextInt(rng, 0, xs.length - 1)]!;

const AI_NAMES = ['Vel', 'Orun', 'Sika', 'Thar', 'Muun', 'Ekri', 'Zan', 'Ilo'];

const smallestNonZero = (a: Anatomy, k: CountSlot) => PLAN_LIMITS[a.plan].counts[k].find((v) => v > 0) ?? 0;

/** Make an anatomy satisfy its plan's limits and the habitat's movement needs (deterministic, no RNG; also used by the editor). */
export function repairAnatomy(a: Anatomy, habitat: Habitat): void {
  const lim = PLAN_LIMITS[a.plan];
  for (const k of COUNT_SLOTS) if (!lim.counts[k].includes(a[k])) a[k] = 0;
  if (!lim.heads.includes(a.head)) a.head = lim.heads[0]!;
  if (!lim.tails.includes(a.tail)) a.tail = lim.tails[0]!;
  if (a.wings > 0 && a.size === 'large') a.size = 'medium';
  const l = locomotion(a);
  if ((habitat === 'terrestrial' || habitat === 'subterranean' || habitat === 'amphibious') && !l.walk) a.legs = smallestNonZero(a, 'legs') || a.legs;
  if (!locomotion(a).walk && habitat !== 'aquatic') a.tentacles = smallestNonZero(a, 'tentacles');
  if ((habitat === 'aquatic' || habitat === 'amphibious') && !locomotion(a).swim) a.fins = smallestNonZero(a, 'fins');
  if (a.senses === 'eyes' && a.eyes === 0) a.eyes = smallestNonZero(a, 'eyes');
  if (a.manipulator === 'hands' && a.arms === 0) {
    if (smallestNonZero(a, 'arms') > 0) a.arms = smallestNonZero(a, 'arms');
    else a.manipulator = a.tentacles > 0 ? 'grasping' : 'mandibles';
  }
  if (a.manipulator === 'grasping' && a.arms === 0 && a.tentacles === 0) a.manipulator = 'mandibles';
  if (a.manipulator === 'mandibles' && a.head === 'none' && a.plan !== 'radial') a.head = lim.heads.includes('compact') ? 'compact' : lim.heads[0]!;
}

/** Point-saving steps, applied in order until the design fits the budget; each keeps the anatomy repairable. */
const SAVINGS: readonly ((a: Anatomy) => void)[] = [
  (a) => (a.wings = 0),
  (a) => (a.size = a.size === 'large' ? 'medium' : a.size),
  (a) => (a.legs = a.legs >= 6 ? 4 : a.legs),
  (a) => (a.eyes = a.eyes >= 4 ? (a.plan === 'radial' ? 3 : 2) : a.eyes),
  (a) => (a.digger = false),
  (a) => (a.covering = 'skin'),
  (a) => (a.senses = 'eyes'),
  (a) => (a.manipulator = a.manipulator === 'grasping' ? 'mandibles' : a.manipulator),
  (a) => (a.tentacles = a.legs > 0 || a.fins > 0 ? 0 : a.tentacles),
  (a) => (a.plan = 'bilateralHorizontal'),
];

/** A random valid species living in `solvent` (F2.1-01: parametric body within its plan's limits). */
export function randomSpecies(rng: RngState, solvent: Solvent, color: string, habitats: readonly Habitat[] = NEW_GAME_HABITATS): SpeciesDesign {
  const biochems = BIOCHEMS.filter((b) => BIOCHEM_SOLVENTS[b].includes(solvent));
  const biochem: Biochem = pick(rng, biochems);
  const habitat: Habitat = pick(rng, habitats);
  let metabolism: Metabolism = pick(rng, METABOLISMS);
  if (habitat === 'subterranean' && metabolism === 'phototroph') metabolism = 'chemotroph';
  const diet = metabolism === 'heterotroph' ? pick(rng, DIETS) : null;
  const plan = pick(rng, BODY_PLANS);
  const lim = PLAN_LIMITS[plan];
  const a: Anatomy = {
    plan,
    size: pick(rng, SIZES),
    covering: pick(rng, COVERINGS),
    head: pick(rng, lim.heads),
    senses: pick(rng, SENSES),
    eyes: pick(rng, lim.counts.eyes),
    manipulator: pick(rng, MANIPULATORS),
    arms: pick(rng, lim.counts.arms),
    legs: pick(rng, lim.counts.legs),
    fins: pick(rng, lim.counts.fins),
    wings: nextInt(rng, 0, 3) === 0 ? pick(rng, lim.counts.wings) : 0,
    tentacles: nextInt(rng, 0, 2) === 0 ? pick(rng, lim.counts.tentacles) : 0,
    digger: habitat === 'subterranean' || nextInt(rng, 0, 4) === 0,
    tail: pick(rng, lim.tails),
  };
  repairAnatomy(a, habitat);
  const traits: string[] = [];
  const want = nextInt(rng, 0, 2);
  for (let k = 0; k < 6 && traits.length < want; k++) {
    const t = pick(rng, TRAITS).id;
    if (traits.includes(t) || INCOMPATIBLE_TRAITS.some(([x, y]) => (x === t && traits.includes(y)) || (y === t && traits.includes(x)))) continue;
    traits.push(t);
  }
  // Life cycle follows body size (no RNG draw, so other generated values are unchanged): large bodies live long, small ones breed fast.
  const lifecycle = a.size === 'large' ? 'slow' : a.size === 'small' ? 'fast' : 'balanced';
  const d: SpeciesDesign = { name: pick(rng, AI_NAMES), color, biochem, solvent, metabolism, diet, habitat, anatomy: a, lifecycle, traits, pointBudget: true, fantasy: false };
  // Keep within the point budget: drop traits, then cheaper parts.
  while (pointsUsed(d) > POINT_BUDGET && d.traits.length) d.traits.pop();
  for (const save of SAVINGS) {
    if (pointsUsed(d) <= POINT_BUDGET) break;
    save(a);
    repairAnatomy(a, habitat);
  }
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
/** Species tried on the home planet, in this order (the first round is the order it always had). */
const FALLBACK_HABITATS: readonly (readonly Habitat[])[] = Array.from({ length: 5 }, () => [['terrestrial'], ['amphibious'], ['aquatic']] as const).flat();
/** Whether a colony of the species can feed itself on the body with its own workers. */
const feeds = (d: SpeciesDesign, body: Body): boolean => foodLabour(d, body, startClimate(d, body)) <= FOOD_LABOUR_MAX;

/**
 * The climate an AI start body will have once its species is placed: a
 * lifeless body gets a native biosphere of the species' chemistry
 * (co-generation, as for the player's homeworld); existing native life is
 * never changed.
 */
function startClimate(design: SpeciesDesign, body: Body) {
  return body.climate && body.climate.life === null && body.climate.liquid === design.solvent ? { ...body.climate, life: design.biochem } : body.climate;
}

/**
 * Co-generate one AI species and its start body (F2.0-05; F2.1-05 fix). The
 * same assess() rules as the player's homeworld check solvent, native
 * biochemistry and food, temperature/pressure, surface and living space.
 * `candidates`: bodies it may start on; `home`: the player's home planet and
 * `player` its species, used by the fallback: an independent state of the
 * player's own species on the home planet (always compatible, no filler
 * species is invented), then an explicit error.
 */
export function placeAiSpecies(rng: RngState, candidates: readonly Body[], home: Body, color: string, player?: SpeciesDesign): Placement {
  const usable = candidates.filter((b) => b.climate?.liquid && b.sectors.length >= 16);
  for (let attempt = 1; attempt <= MAX_AI_ATTEMPTS && usable.length; attempt++) {
    const body = pick(rng, usable);
    const design = randomSpecies(rng, body.climate!.liquid!, color);
    if (validateSpecies(design).errors.length) continue;
    const a = assess(design, body, startClimate(design, body));
    // BİLİM-2 (KI-0080): nor a body on which its people could not grow their own food (a light eater far from its star).
    if (a.blocking.length === 0 && feeds(design, body)) return { design, body, assessment: a, attempts: attempt, fallback: false };
  }
  // Fallback on the home planet: a random species built for it, then the player's own species.
  if (home.climate?.liquid) {
    for (const habitats of FALLBACK_HABITATS) {
      const design = randomSpecies(rng, home.climate.liquid, color, habitats);
      const a = assess(design, home, home.climate);
      if (!validateSpecies(design).errors.length && a.blocking.length === 0 && feeds(design, home)) return { design, body: home, assessment: a, attempts: MAX_AI_ATTEMPTS, fallback: true };
    }
    if (player) {
      const design: SpeciesDesign = { ...structuredClone(player), color };
      const a = assess(design, home, home.climate);
      if (a.blocking.length === 0) return { design, body: home, assessment: a, attempts: MAX_AI_ATTEMPTS, fallback: true };
    }
  }
  throw new StartGenerationError('YZ türü için yaşanabilir bir başlangıç gövdesi bulunamadı. Başka bir tohum veya daha az devlet deneyin.');
}

/** Ids of bodies an AI may start on (rocky planets and moons, not the home planet unless shared). */
export function aiCandidates(bodies: readonly Body[], taken: ReadonlySet<Id>): Body[] {
  return bodies.filter((b) => (b.kind === 'planet' || b.kind === 'moon') && b.surfaceKind === 'rocky' && !taken.has(b.id));
}
