/**
 * Close-zoom biota (F2.1-02/05): procedural flora along the terrain profile,
 * a few regional fauna silhouettes and species silhouettes for population
 * and surface units. Everything is presentation: sprites are cached in
 * bounded LRU maps keyed by family/look, motion frame and pixel size, and
 * only sectors the viewer knows, on bodies whose biosphere the viewer knows,
 * are drawn (no knowledge leak through rendering, GEN-KNOW).
 */
import { faunaProfiles, hash32, type FaunaProfile, type FloraFamily } from '../sim/biosphere';
import { DEFAULT_SPECIES, type Biochem, type Solvent, type SpeciesDesign } from '../sim/species';
import type { Body } from '../sim/types';
import { creatureLook, CreatureSprites, type CreatureLook, type Motion } from './creature';

type Rgb = [number, number, number];
const rgb = (c: Rgb, k = 1, a = 1) => `rgba(${Math.round(Math.min(255, c[0] * k))},${Math.round(Math.min(255, c[1] * k))},${Math.round(Math.min(255, c[2] * k))},${a})`;

/** Flora pigment by native chemistry (matches the planet texture ground cover). */
const FLORA_RGB: Record<Biochem, Rgb[]> = {
  carbon: [
    [74, 118, 58],
    [52, 112, 98],
    [112, 112, 52],
    [128, 86, 56],
  ],
  silicon: [
    [146, 136, 168],
    [120, 132, 160],
  ],
  carbonSilicon: [
    [64, 126, 128],
    [90, 140, 112],
  ],
  boron: [
    [168, 138, 58],
    [180, 120, 70],
  ],
};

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

  /** Flora sprite (base at the bottom centre, up = -y), `variant` 0..7, 4 sway frames. */
  floraSprite(family: FloraFamily, life: Biochem, liquid: Solvent | null, variant: number, hPx: number, frame: number, dpr: number): HTMLCanvasElement {
    // F6.3-CLOSE-01: heights in quarter-octave steps (the caller draws at its exact size), so a near
    // view's mix of plant sizes (8 variants x 4 sway frames of animated families) fits the bounded cache
    // instead of re-rasterising every few frames.
    const h = Math.max(6, Math.round(6 * 2 ** (Math.round(4 * Math.log2(Math.max(6, hPx) / 6)) / 4)));
    const f = family === 'underwater' || family === 'tree' ? frame & 3 : 0;
    const key = `${family}:${life}:${liquid}:${variant & 7}:${h}:${f}:${dpr}`;
    const hit = this.flora.get(key);
    if (hit) {
      this.floraCache.hits++;
      this.flora.delete(key);
      this.flora.set(key, hit);
      return hit;
    }
    this.floraCache.misses++;
    const W = Math.ceil(h * 1.2 * dpr);
    const H = Math.ceil(h * dpr);
    const c = this.makeCanvas(W, H);
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    drawPlant(ctx, family, life, liquid, variant & 7, (h * 1.2) / 2, h, h, f);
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


// ------------------------------------------------------------------ flora drawing

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Rgb) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, rgb(c, 1.35));
  g.addColorStop(0.7, rgb(c, 1));
  g.addColorStop(1, rgb(c, 0.6));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlant(ctx: CanvasRenderingContext2D, family: FloraFamily, life: Biochem, liquid: Solvent | null, v: number, cx: number, base: number, h: number, frame: number) {
  const pal = FLORA_RGB[life];
  const c = pal[v % pal.length]!;
  const r = (k: number) => ((hash32(v, k, 9) % 1000) / 1000);
  const sway = Math.sin((frame / 4) * Math.PI * 2) * 0.06;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const dark = 'rgba(20,16,12,0.65)';
  if (family === 'tree') {
    const trunkC: Rgb = life === 'carbon' ? [84, 62, 44] : [110, 104, 120];
    const top = base - h * (0.5 + r(1) * 0.15);
    const lean = (r(2) - 0.5) * h * 0.12 + sway * h;
    ctx.strokeStyle = dark;
    ctx.lineWidth = h * 0.11;
    ctx.beginPath();
    ctx.moveTo(cx, base);
    ctx.quadraticCurveTo(cx - lean * 0.3, (base + top) / 2, cx + lean, top);
    ctx.stroke();
    ctx.strokeStyle = rgb(trunkC);
    ctx.lineWidth = h * 0.08;
    ctx.stroke();
    // Branches and canopy lobes.
    const lobes = 4 + Math.floor(r(3) * 3);
    for (let k = 0; k < lobes; k++) {
      const a = -Math.PI / 2 + (k / (lobes - 1) - 0.5) * 2.2;
      const rr = h * (0.17 + r(10 + k) * 0.08);
      const bx = cx + lean + Math.cos(a) * h * 0.2;
      const by = top + Math.sin(a) * h * 0.17 + h * 0.06;
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(bx, by, rr + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let k = 0; k < lobes; k++) {
      const a = -Math.PI / 2 + (k / (lobes - 1) - 0.5) * 2.2;
      const rr = h * (0.17 + r(10 + k) * 0.08);
      blob(ctx, cx + lean + Math.cos(a) * h * 0.2, top + Math.sin(a) * h * 0.17 + h * 0.06, rr, c);
    }
  } else if (family === 'shrub') {
    const n = 4 + Math.floor(r(1) * 4);
    for (let k = 0; k < n; k++) {
      const x = cx + (r(20 + k) - 0.5) * h * 0.7;
      const y = base - h * (0.12 + r(30 + k) * 0.25);
      const rr = h * (0.13 + r(40 + k) * 0.08);
      ctx.strokeStyle = rgb(c, 0.55);
      ctx.lineWidth = Math.max(1, h * 0.03);
      ctx.beginPath();
      ctx.moveTo(cx + (x - cx) * 0.3, base);
      ctx.lineTo(x, y);
      ctx.stroke();
      blob(ctx, x, y, rr, [c[0] * (0.85 + r(50 + k) * 0.3), c[1], c[2]]);
    }
  } else if (family === 'groundcover') {
    const n = 9 + Math.floor(r(1) * 6);
    ctx.lineWidth = Math.max(1, h * 0.05);
    for (let k = 0; k < n; k++) {
      const x = cx + (k / (n - 1) - 0.5) * h * 1.05;
      const tall = h * (0.18 + r(60 + k) * 0.22);
      ctx.strokeStyle = rgb(c, 0.75 + r(70 + k) * 0.5);
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.quadraticCurveTo(x + (r(80 + k) - 0.5) * h * 0.2, base - tall * 0.6, x + (r(90 + k) - 0.5) * h * 0.25, base - tall);
      ctx.stroke();
    }
  } else if (family === 'underwater') {
    const n = 2 + Math.floor(r(1) * 3);
    const tint: Rgb = liquid === 'methane' ? [150, 96, 50] : liquid === 'ammonia' ? [110, 96, 150] : c;
    for (let k = 0; k < n; k++) {
      const x0 = cx + (k / Math.max(1, n - 1) - 0.5) * h * 0.6;
      const tall = h * (0.55 + r(100 + k) * 0.4);
      ctx.strokeStyle = rgb(tint, 0.8);
      ctx.lineWidth = Math.max(1, h * 0.06);
      ctx.beginPath();
      ctx.moveTo(x0, base);
      for (let s = 1; s <= 6; s++) {
        const t = s / 6;
        ctx.lineTo(x0 + Math.sin(t * 5 + k + frame * 0.8) * h * 0.07 * t, base - tall * t);
      }
      ctx.stroke();
      for (let s = 2; s <= 5; s += 1) {
        const t = s / 6;
        blob(ctx, x0 + Math.sin(t * 5 + k + frame * 0.8) * h * 0.07 * t + h * 0.04, base - tall * t, Math.max(1, h * 0.04), tint);
      }
    }
  } else if (family === 'fungal') {
    const n = 1 + Math.floor(r(1) * 3);
    const cap: Rgb = life === 'carbon' ? [176, 128, 96] : c;
    for (let k = 0; k < n; k++) {
      const x = cx + (k - (n - 1) / 2) * h * 0.32;
      const tall = h * (0.3 + r(110 + k) * 0.35);
      const cw = h * (0.16 + r(120 + k) * 0.12);
      ctx.strokeStyle = 'rgba(220,210,190,0.95)';
      ctx.lineWidth = Math.max(1, h * 0.06);
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.lineTo(x, base - tall);
      ctx.stroke();
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.ellipse(x, base - tall, cw + 1, cw * 0.6 + 1, 0, Math.PI, 0);
      ctx.fill();
      const g = ctx.createLinearGradient(0, base - tall - cw * 0.6, 0, base - tall);
      g.addColorStop(0, rgb(cap, 1.3));
      g.addColorStop(1, rgb(cap, 0.75));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, base - tall, cw, cw * 0.6, 0, Math.PI, 0);
      ctx.fill();
    }
  } else {
    // Mineral / fibrous: faceted spires (silicon, hybrid) or fibre whips (boron).
    const n = 2 + Math.floor(r(1) * 3);
    for (let k = 0; k < n; k++) {
      const x = cx + (k - (n - 1) / 2) * h * 0.22;
      const tall = h * (0.4 + r(130 + k) * 0.55);
      const w = h * (0.06 + r(140 + k) * 0.05);
      const tilt = (r(150 + k) - 0.5) * h * 0.18;
      if (life === 'boron') {
        ctx.strokeStyle = rgb(c, 0.9 + r(160 + k) * 0.4);
        ctx.lineWidth = Math.max(0.8, h * 0.025);
        for (let f = 0; f < 4; f++) {
          ctx.beginPath();
          ctx.moveTo(x, base);
          ctx.quadraticCurveTo(x + tilt * 0.4 + (f - 1.5) * w * 0.4, base - tall * 0.6, x + tilt + (f - 1.5) * w, base - tall);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.moveTo(x - w - 1, base);
        ctx.lineTo(x + tilt, base - tall - 1);
        ctx.lineTo(x + w + 1, base);
        ctx.fill();
        ctx.fillStyle = rgb(c, 1.25, 0.95);
        ctx.beginPath();
        ctx.moveTo(x - w, base);
        ctx.lineTo(x + tilt, base - tall);
        ctx.lineTo(x, base);
        ctx.fill();
        ctx.fillStyle = rgb(c, 0.75, 0.95);
        ctx.beginPath();
        ctx.moveTo(x, base);
        ctx.lineTo(x + tilt, base - tall);
        ctx.lineTo(x + w, base);
        ctx.fill();
      }
    }
  }
}
