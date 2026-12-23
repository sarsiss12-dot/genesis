/**
 * Close-zoom biota (F2.1-02/05): procedural flora along the terrain profile,
 * a few regional fauna silhouettes and species silhouettes for population
 * and surface units. Everything is presentation: sprites are cached in
 * bounded LRU maps keyed by family/look, motion frame and pixel size, and
 * only sectors the viewer knows, on bodies whose biosphere the viewer knows,
 * are drawn (no knowledge leak through rendering, GEN-KNOW).
 */
import { faunaProfiles, hash32, type FaunaProfile } from '../sim/biosphere';
import { DEFAULT_SPECIES, type Biochem, type Solvent, type SpeciesDesign } from '../sim/species';
import type { Body } from '../sim/types';
import { drawHabit, HABITS, type Ecology, type Habit } from './flora';
import { creatureLook, CreatureSprites, type CreatureLook, type Motion } from './creature';

export interface BiotaStats {
  flora: number;
  fauna: number;
  creatures: number;
}

export class BiotaArt {
  readonly creatures: CreatureSprites;
  private flora = new Map<string, HTMLCanvasElement>();
  private looks = new WeakMap<SpeciesDesign, CreatureLook>();
  private faunaLooks = new Map<string, { look: CreatureLook; profiles: FaunaProfile[] }>();
  readonly stats: BiotaStats = { flora: 0, fauna: 0, creatures: 0 };
  /** F6.3-CLOSE-01: flora sprite cache hits and rasterised misses (perf telemetry). */
  readonly floraCache = { hits: 0, misses: 0 };

  constructor(
    private makeCanvas: (w: number, h: number) => HTMLCanvasElement,
    readonly maxFlora = 256,
  ) {
    this.creatures = new CreatureSprites(makeCanvas, 128);
  }

  get floraCached(): number {
    return this.flora.size;
  }

  lookOf(d: SpeciesDesign): CreatureLook {
    let l = this.looks.get(d);
    if (!l) {
      l = creatureLook(d);
      this.looks.set(d, l);
    }
    return l;
  }

  /** Regional fauna of a body with their looks (cached per body and its sector count). */
  faunaOf(body: Body): { profile: FaunaProfile; look: CreatureLook }[] {
    const out: { profile: FaunaProfile; look: CreatureLook }[] = [];
    for (const p of faunaProfiles(body)) {
      const key = `${body.id}:${p.id}`;
      let e = this.faunaLooks.get(key);
      if (!e) {
        e = { look: creatureLook(faunaDesign(body, p)), profiles: [] };
        this.faunaLooks.set(key, e);
      }
      out.push({ profile: p, look: e.look });
    }
    return out;
  }

  creature(look: CreatureLook, motion: Motion, frame: number, px: number, dpr: number): HTMLCanvasElement {
    this.stats.creatures++;
    return this.creatures.sprite(look, motion, frame, px, dpr);
  }

  /** One plant (root at the bottom centre, growing up); the caller sways it, so there is one image per shape. */
  floraSprite(eco: Ecology, habit: Habit, variant: number, hPx: number, dpr: number): HTMLCanvasElement {
    // F6.3-CLOSE-01: heights in quarter-octave steps (the caller draws at its exact size), so a near
    // view's mix of plant sizes fits the bounded cache instead of re-rasterising every few frames.
    const h = Math.max(6, Math.round(6 * 2 ** (Math.round(4 * Math.log2(Math.max(6, hPx) / 6)) / 4)));
    const key = `${eco.key}:${habit}:${variant & 7}:${h}:${dpr}`;
    const hit = this.flora.get(key);
    if (hit) {
      this.floraCache.hits++;
      this.flora.delete(key);
      this.flora.set(key, hit);
      return hit;
    }
    this.floraCache.misses++;
    const W = Math.ceil(h * HABITS[habit].w * dpr);
    const H = Math.ceil(h * dpr);
    const c = this.makeCanvas(W, H);
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.translate((h * HABITS[habit].w) / 2, h);
    drawHabit(ctx, eco, habit, variant & 7, h);
    this.flora.set(key, c);
    while (this.flora.size > this.maxFlora) this.flora.delete(this.flora.keys().next().value!);
    return c;
  }
}

/** A native fauna role as a species design (same procedural geometry and materials). */
export function faunaDesign(body: Body, p: FaunaProfile): SpeciesDesign {
  const c = body.climate!;
  const life: Biochem = c.life ?? 'carbon';
  const solvent: Solvent = c.liquid ?? 'water';
  const h = hash32(body.id, p.sector, 77);
  const hue = (h % 360) / 360;
  const col = (k: number) => Math.round(80 + 120 * Math.abs(Math.sin((hue + k) * Math.PI)));
  const color = `#${[col(0), col(0.33), col(0.66)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  const base = { ...DEFAULT_SPECIES.anatomy };
  let d: SpeciesDesign;
  const size = p.size === 1 ? 'small' : p.size === 3 ? 'large' : 'medium';
  if (p.medium === 'air') {
    d = { ...DEFAULT_SPECIES, color, biochem: life, solvent, habitat: 'terrestrial', diet: p.size > 1 ? 'carnivore' : 'herbivore', anatomy: { ...base, size: 'small', wings: 2, legs: 2, arms: 0, manipulator: 'none', tail: 'long', head: p.size > 1 ? 'crested' : 'compact' } };
  } else if (p.medium === 'liquid') {
    const radial = h % 3 === 0;
    d = radial
      ? { ...DEFAULT_SPECIES, color, biochem: life, solvent, habitat: 'aquatic', anatomy: { ...base, plan: 'radial', size, head: 'none', tail: 'none', legs: 0, arms: 0, tentacles: 6, fins: 0, eyes: 4, manipulator: 'grasping' } }
      : { ...DEFAULT_SPECIES, color, biochem: life, solvent, habitat: 'aquatic', anatomy: { ...base, size, legs: 0, arms: 0, fins: p.size > 2 ? 4 : 2, tail: 'fluke', head: 'elongated', manipulator: 'none' } };
  } else if (p.label.includes('kazıcı')) {
    d = { ...DEFAULT_SPECIES, color, biochem: life, solvent, habitat: 'terrestrial', anatomy: { ...base, plan: 'segmented', size: 'small', legs: 6, arms: 0, digger: true, manipulator: 'mandibles', tail: 'short', senses: 'chemoreception' } };
  } else {
    d = { ...DEFAULT_SPECIES, color, biochem: life, solvent, habitat: 'terrestrial', diet: p.size > 2 ? 'carnivore' : 'herbivore', anatomy: { ...base, size, legs: 4, arms: 0, manipulator: 'none', tail: p.size > 2 ? 'long' : 'short', head: p.size > 2 ? 'elongated' : 'compact', covering: life === 'carbon' ? 'skin' : 'plates' } };
  }
  return { ...d, name: p.label };
}
