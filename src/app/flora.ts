/**
 * KOMPLEKS-3 K3-3: native growth of a world as template families (presentation only, DEC-0075).
 *
 * A world's ecology is read off its base element, solvent, temperature, air and light: each role of the simulation's
 * flora family (tall, bushy, mat, cap, mineral, sea) gets a few *habits* (geometry templates) out of the ones its
 * base element knows, so one world speaks one language and another world of the same chemistry speaks another dialect.
 * Sprites vary in shape and size, stands and clearings come from a noise around the globe. Nothing here is random per
 * frame, knows the camera, or depends on who owns the land. Invented life, not a claim about real biology.
 */
import { hash32, type FloraFamily } from '../sim/biosphere';
import { SOLVENT_LIQUID_K, type Biochem, type Solvent } from '../sim/species';
import type { Body } from '../sim/types';

type Rgb = [number, number, number];
type Ctx = CanvasRenderingContext2D;
const rgb = (c: Rgb, k = 1, a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(255, v * k)))).join()},${a})`;
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Geometry templates; `k`: height against the reference plant, `w`: width over height. */
export const HABITS = {
  // carbon: fibrous, branching, layered
  branch: { k: 1.6, w: 1.1 }, umbrella: { k: 1.5, w: 1.5 }, frond: { k: 1.1, w: 1.5 }, pillar: { k: 1.7, w: 0.6 }, thicket: { k: 0.8, w: 1.5 }, tuft: { k: 0.5, w: 1.7 }, shelfcap: { k: 1, w: 1 },
  // silicon: crystalline, needle, plate
  spire: { k: 1.4, w: 1 }, fan: { k: 1.2, w: 1.4 }, needles: { k: 0.8, w: 1.4 }, slabs: { k: 0.9, w: 1.4 }, crust: { k: 0.35, w: 2.6 },
  // boron: porous, ribbed, membranous
  cage: { k: 1.1, w: 1.1 }, whip: { k: 1.5, w: 0.9 }, scalecone: { k: 1.2, w: 0.9 }, sail: { k: 1.3, w: 1.1 }, vesicle: { k: 0.5, w: 1.8 },
  // hybrid: a grown stem with mineral parts
  gemtree: { k: 1.6, w: 1.1 }, terrace: { k: 1.1, w: 1.3 }, thornmat: { k: 0.55, w: 1.8 },
  // under the liquid
  ribbon: { k: 1.5, w: 0.9 }, reef: { k: 0.9, w: 1.6 }, tubes: { k: 1, w: 1.2 }, anemone: { k: 0.8, w: 1.4 }, vase: { k: 1.2, w: 0.9 }, tablereef: { k: 0.9, w: 1.8 }, bells: { k: 1.3, w: 1 }, star: { k: 0.7, w: 1.5 },
} as const;
export type Habit = keyof typeof HABITS;
/** Habits of the seabed (never on land, and the other way round). */
export const SEA_HABITS: readonly Habit[] = ['ribbon', 'reef', 'tubes', 'anemone', 'vase', 'tablereef', 'bells', 'star'];

type Role = 'tall' | 'bush' | 'mat' | 'cap' | 'mineral' | 'sea';
const ROLE: Record<FloraFamily, Role> = { tree: 'tall', shrub: 'bush', groundcover: 'mat', fungal: 'cap', mineral: 'mineral', underwater: 'sea' };
const KNOWN: Record<Biochem, Record<Role, readonly Habit[]>> = {
  carbon: { tall: ['branch', 'umbrella', 'pillar', 'frond'], bush: ['thicket', 'frond', 'shelfcap'], mat: ['tuft', 'thicket'], cap: ['shelfcap', 'umbrella'], mineral: ['pillar'], sea: ['ribbon', 'reef', 'tubes', 'anemone'] },
  silicon: { tall: ['spire', 'fan'], bush: ['needles', 'slabs'], mat: ['crust', 'needles'], cap: ['slabs', 'fan', 'needles'], mineral: ['spire', 'fan', 'needles', 'slabs'], sea: ['vase', 'star', 'tubes', 'tablereef'] },
  boron: { tall: ['whip', 'sail'], bush: ['cage', 'scalecone'], mat: ['vesicle'], cap: ['cage', 'vesicle', 'scalecone'], mineral: ['whip', 'sail', 'scalecone', 'cage'], sea: ['bells', 'tablereef', 'anemone', 'tubes'] },
  carbonSilicon: { tall: ['gemtree', 'terrace', 'umbrella'], bush: ['terrace', 'needles', 'thicket'], mat: ['thornmat', 'crust'], cap: ['terrace', 'shelfcap'], mineral: ['spire', 'gemtree'], sea: ['reef', 'vase', 'ribbon', 'star'] },
};
const SOLID: Record<Biochem, Rgb[]> = {
  carbon: [[74, 118, 58], [52, 112, 98], [122, 116, 52], [136, 86, 58]],
  silicon: [[152, 140, 176], [118, 138, 168], [168, 156, 150]],
  boron: [[178, 142, 58], [186, 116, 74], [150, 146, 92]],
  carbonSilicon: [[64, 128, 130], [98, 142, 112], [120, 118, 150]],
};
const STEM: Record<Biochem, Rgb> = { carbon: [92, 68, 48], silicon: [112, 108, 124], boron: [132, 104, 74], carbonSilicon: [84, 92, 98] };
const AQUATIC_FORMS: Record<Solvent, readonly Habit[]> = {
  water: ['ribbon', 'reef', 'tablereef', 'anemone'],
  ammonia: ['vase', 'tubes', 'bells', 'tablereef'],
  methane: ['star', 'reef', 'tubes', 'anemone'],
  formamide: ['ribbon', 'bells', 'anemone', 'vase'],
};
const TINT: Record<Solvent, Rgb> = { water: [70, 130, 90], ammonia: [168, 172, 206], methane: [150, 92, 46], formamide: [176, 104, 128] };

export interface Ecology {
  life: Biochem;
  liquid: Solvent | null;
  /** 0 cold … 2 hot within the range of the world's own liquid. */
  warmth: 0 | 1 | 2;
  /** Dense air carries tall and wide growth; thin air keeps it low. */
  dense: boolean;
  dim: boolean;
  habits: Record<Role, readonly Habit[]>;
  leaf: readonly [Rgb, Rgb, Rgb];
  stem: Rgb;
  seed: number;
  /** Cache key of the look. */
  key: string;
}
const ecologies = new Map<string, Ecology>();

/** The ecology of a world (null without life). The same world always gives the same one. */
export function ecologyOf(body: Pick<Body, 'id' | 'climate'>): Ecology | null {
  const c = body.climate;
  if (!c || c.life === null || c.pressureMbar <= 0) return null;
  const key = `${body.id}|${c.life}|${c.liquid}|${c.tempK}|${c.pressureMbar}|${c.fluxPermille}`;
  let e = ecologies.get(key);
  if (e) return e;
  const seed = hash32(body.id, c.tempK * 7 + c.pressureMbar, 61);
  const [lo, hi] = c.liquid ? SOLVENT_LIQUID_K[c.liquid] : [c.tempK - 30, c.tempK + 30];
  const at = (c.tempK - lo) / Math.max(1, hi - lo);
  const warmth = at < 0.2 ? 0 : at < 0.6 ? 1 : 2;
  const dense = c.pressureMbar >= 700;
  const dim = c.fluxPermille < 350;
  const habits = {} as Record<Role, readonly Habit[]>;
  (Object.keys(KNOWN[c.life]) as Role[]).forEach((role, i) => {
    const all = KNOWN[c.life!][role];
    // Keep the base element's vocabulary and favour different aquatic forms in each solvent.
    const templates = c.liquid ? AQUATIC_FORMS[c.liquid] : [];
    const suited = role === 'sea' ? all.filter(h => templates.includes(h)) : [];
    const from = hash32(seed, i, 5) % all.length;
    const dialect = Array.from({ length: all.length }, (_, k) => all[(from + k) % all.length]!);
    const local = suited.length ? [suited[hash32(seed, i, 19) % suited.length]!, ...dialect] : dialect;
    habits[role] = [...new Set(local)].slice(0, dense && warmth > 0 ? 3 : 2);
  });
  const pal = SOLID[c.life];
  const tint = c.liquid ? TINT[c.liquid] : ([140, 140, 140] as Rgb);
  const leaf = [0, 1, 2].map((k) => {
    let q = blend(pal[(hash32(seed, 3, 9) + k) % pal.length]!, tint, c.liquid === 'water' ? 0.1 : 0.3);
    if (warmth === 0) q = blend(q, [190, 205, 215], 0.22);
    if (warmth === 2) q = blend(q, [170, 90, 50], 0.18);
    // Dim skies still separate leaves and stems with a restrained mineral haze.
    return dim ? blend(q, [83, 99, 112], 0.22) : q;
  }) as [Rgb, Rgb, Rgb];
  e = { life: c.life, liquid: c.liquid, warmth, dense, dim, habits, leaf, stem: blend(STEM[c.life], tint, 0.15), seed, key: `2:${c.life}:${c.liquid}:${warmth}${dense ? 'd' : 't'}${dim ? 'm' : 'l'}:${seed}` };
  if (ecologies.size > 64) ecologies.clear();
  ecologies.set(key, e);
  return e;
}

/** Smooth noise 0…1 around the globe (closed over the full turn), `per` cells per turn. */
export function ring(seed: number, turns: number, per: number): number {
  const x = (((turns % 1) + 1) % 1) * per;
  const i = Math.floor(x);
  const f = x - i;
  const v = (k: number) => (hash32(seed, ((k % per) + per) % per, 23) % 1000) / 1000;
  const s = f * f * (3 - 2 * f);
  return v(i) + (v(i + 1) - v(i)) * s;
}

export interface Plant {
  habit: Habit;
  /** Place on the globe (turns). */
  turns: number;
  /** 0…7 shape variant. */
  variant: number;
  /** Height factor. */
  size: number;
}
/** Candidate places of a sector; a coarser zoom shows the first ones only, so plants never move when zooming. */
export const PLANTS_PER_SECTOR = 16;

/**
 * The plants of a sector in drawing priority: stands of one leading habit with undergrowth between, thinned out in
 * clearings; `cover` is the stored flora (permille), `share` the part of the places the zoom has room for.
 */
export function plantsOf(e: Ecology, bodyId: number, sectors: number, index: number, family: FloraFamily, cover: number, share: number): Plant[] {
  const out: Plant[] = [];
  if (cover <= 0 || share <= 0) return out;
  const role = ROLE[family];
  const under = role === 'sea' ? 'sea' : role === 'tall' || role === 'mineral' ? 'bush' : 'mat';
  const n = Math.min(PLANTS_PER_SECTOR, Math.max(1, Math.round(PLANTS_PER_SECTOR * share)));
  for (let j = 0; j < n; j++) {
    // Bit-reversed order spreads the first places evenly over the sector.
    const slot = ((j & 1) << 3) | ((j & 2) << 1) | ((j & 4) >> 1) | ((j & 8) >> 3);
    const h = hash32(bodyId, index * 64 + slot, 5);
    const turns = (index + (slot + 0.5 + ((h % 1000) / 1000 - 0.5) * 0.9) / PLANTS_PER_SECTOR) / sectors;
    const stand = ring(e.seed, turns, sectors * 2) * 0.65 + ring(e.seed + 1, turns, Math.max(5, Math.round(sectors / 3))) * 0.35;
    // Cover opens and closes the clearings: bare worlds keep islands of growth, lush ones only gaps.
    const gate = 0.64 - (cover / 1000) * 0.38;
    if (stand < gate && j > 0) continue;
    const deep = Math.min(1, (stand - gate) / 0.35);
    const lead = Math.floor(ring(e.seed + 2, turns, sectors) * 2.999);
    const low = ((h >>> 9) % 100) / 100 > 0.45 + deep * 0.4;
    const list = e.habits[low ? under : role];
    const tall = (e.dense ? 1.12 : 0.88) * (e.warmth === 0 ? 0.85 : 1);
    out.push({ habit: list[lead % list.length]!, turns, variant: (h >>> 16) & 7, size: tall * (0.62 + 0.3 * Math.max(0, deep) + ((h >>> 20) % 100) / 250) });
  }
  return out;
}

// ------------------------------------------------------------------ drawing

interface Brush {
  ctx: Ctx;
  /** Variant noise 0…1. */
  r: (k: number) => number;
  h: number;
  leaf: Rgb;
  accent: Rgb;
  stem: Rgb;
  e: Ecology;
  edge: string;
}

/** A tapered limb with a dark edge. */
function limb(b: Brush, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: Rgb, bend = 0): void {
  const { ctx } = b;
  const mx = (x0 + x1) / 2 + bend;
  const my = (y0 + y1) / 2;
  const a = Math.atan2(y1 - y0, x1 - x0);
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  ctx.beginPath();
  ctx.moveTo(x0 + (nx * w0) / 2, y0 + (ny * w0) / 2);
  ctx.quadraticCurveTo(mx + (nx * (w0 + w1)) / 4, my + (ny * (w0 + w1)) / 4, x1 + (nx * w1) / 2, y1 + (ny * w1) / 2);
  ctx.lineTo(x1 - (nx * w1) / 2, y1 - (ny * w1) / 2);
  ctx.quadraticCurveTo(mx - (nx * (w0 + w1)) / 4, my - (ny * (w0 + w1)) / 4, x0 - (nx * w0) / 2, y0 - (ny * w0) / 2);
  ctx.closePath();
  ctx.fillStyle = rgb(c);
  ctx.fill();
  ctx.stroke();
}
function poly(b: Brush, pts: readonly (readonly [number, number])[], c: Rgb, k = 1): void {
  const { ctx } = b;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = rgb(c, k);
  ctx.fill();
  ctx.stroke();
}
/** What hangs on a twig end tells the solvent: leaf (water), frost bead (ammonia), hanging drop (methane), plume (formamide). */
function tip(b: Brush, x: number, y: number, s: number, a: number, k = 1): void {
  const { ctx } = b;
  ctx.fillStyle = rgb(b.leaf, k);
  ctx.beginPath();
  if (b.e.liquid === 'ammonia') {
    ctx.moveTo(x - s * 0.55, y + s * 0.17);
    ctx.lineTo(x - s * 0.2, y - s * 0.56);
    ctx.lineTo(x + s * 0.36, y - s * 0.4);
    ctx.lineTo(x + s * 0.59, y + s * 0.1);
    ctx.lineTo(x, y + s * 0.46);
    ctx.closePath();
  } else if (b.e.liquid === 'methane') {
    ctx.moveTo(x, y - s * 0.5);
    ctx.quadraticCurveTo(x + s * 0.75, y + s * 0.7, x, y + s * 1.05);
    ctx.quadraticCurveTo(x - s * 0.75, y + s * 0.7, x, y - s * 0.5);
  } else if (b.e.liquid === 'formamide') {
    for (const d of [-0.6, 0, 0.6]) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a + d - 0.14) * s * 1.35, y + Math.sin(a + d - 0.14) * s * 1.35);
      ctx.lineTo(x + Math.cos(a + d + 0.14) * s * 1.35, y + Math.sin(a + d + 0.14) * s * 1.35);
    }
  } else ctx.ellipse(x + Math.cos(a) * s * 0.4, y + Math.sin(a) * s * 0.4, s, s * 0.5, a, 0, Math.PI * 2);
  ctx.fill();
  if (s > 2.2) {
    ctx.lineWidth *= 0.6;
    ctx.stroke();
    ctx.lineWidth /= 0.6;
  }
}
function crystal(b: Brush, x: number, w: number, h: number, lean: number, c: Rgb): void {
  const tx = x + lean;
  poly(b, [[x - w, 0], [x - w * 0.8 + lean * 0.8, -h * 0.78], [tx, -h], [tx + w * 0.1, -h * 0.72], [x + w * 0.1, 0]], c, 1.28);
  poly(b, [[x + w * 0.1, 0], [tx + w * 0.1, -h * 0.72], [tx, -h], [x + w * 0.85 + lean * 0.8, -h * 0.7], [x + w, 0]], c, 0.76);
}
function forks(b: Brush, x: number, y: number, a: number, len: number, w: number, depth: number, k: number, end: (x: number, y: number, a: number, k: number) => void): void {
  const x1 = x + Math.cos(a) * len;
  const y1 = y + Math.sin(a) * len;
  limb(b, x, y, x1, y1, w, w * 0.62, b.stem, (b.r(k) - 0.5) * len * 0.3);
  if (depth === 0) return end(x1, y1, a, k);
  const spread = 0.42 + b.r(k + 1) * 0.35;
  forks(b, x1, y1, a - spread, len * (0.62 + b.r(k + 2) * 0.2), w * 0.62, depth - 1, k * 2 + 11, end);
  forks(b, x1, y1, a + spread * (0.7 + b.r(k + 3) * 0.5), len * (0.6 + b.r(k + 4) * 0.22), w * 0.62, depth - 1, k * 2 + 12, end);
}

const DRAW: Record<Habit, (b: Brush) => void> = {
  branch: (b) => {
    const { h, r } = b;
    forks(b, 0, 0, -Math.PI / 2 + (r(1) - 0.5) * 0.25, h * 0.34, h * 0.085, 3, 1, (x, y, a, k) => {
      for (let i = 0; i < 3; i++) tip(b, x + (r(k + i) - 0.5) * h * 0.1, y + (r(k + i + 5) - 0.5) * h * 0.08, h * 0.062, a + (i - 1) * 0.9, 0.8 + r(k + i) * 0.5);
    });
  },
  umbrella: (b) => {
    // Flat storeys on a bare trunk, the widest at the top or in the middle.
    const { ctx, h, r } = b;
    const n = 2 + Math.floor(r(1) * 2.4);
    limb(b, 0, 0, (r(2) - 0.5) * h * 0.12, -h * 0.9, h * 0.1, h * 0.03, b.stem, (r(3) - 0.5) * h * 0.1);
    for (let k = 0; k < n; k++) {
      const y = -h * (0.42 + (0.5 * k) / Math.max(1, n - 1));
      const w = h * (r(4) < 0.5 ? 0.34 + 0.32 * (k / n) : 0.68 - 0.36 * (k / n)) * (0.85 + r(10 + k) * 0.25);
      const x = (r(20 + k) - 0.5) * h * 0.14;
      ctx.beginPath();
      ctx.moveTo(x - w, y + h * 0.045);
      ctx.quadraticCurveTo(x - w * 0.5, y - h * 0.1, x, y - h * 0.09);
      ctx.quadraticCurveTo(x + w * 0.6, y - h * 0.09, x + w, y + h * 0.05);
      ctx.quadraticCurveTo(x, y - h * 0.005, x - w, y + h * 0.045);
      ctx.fillStyle = rgb(b.leaf, 0.85 + 0.35 * (k / n));
      ctx.fill();
      ctx.stroke();
    }
  },
  frond: (b) => {
    const { h, r } = b;
    const n = 6 + Math.floor(r(1) * 4);
    const trunk = r(2) < 0.5 ? h * 0.3 : 0;
    if (trunk) limb(b, 0, 0, 0, -trunk, h * 0.09, h * 0.07, b.stem);
    for (let k = 0; k < n; k++) {
      const f = (k / (n - 1)) * 2 - 1;
      const up = h * (0.62 - Math.abs(f) * 0.42 + r(10 + k) * 0.14);
      const x = f * h * 0.68;
      const y = -trunk - up + Math.abs(f) * h * 0.22;
      const { ctx } = b;
      ctx.beginPath();
      ctx.moveTo(-h * 0.02, -trunk);
      ctx.quadraticCurveTo(x * 0.3, -trunk - up * 1.15, x, y);
      ctx.quadraticCurveTo(x * 0.42, -trunk - up * 0.8, h * 0.02, -trunk);
      ctx.fillStyle = rgb(b.leaf, 0.75 + r(30 + k) * 0.5);
      ctx.fill();
      ctx.stroke();
    }
  },
  pillar: (b) => {
    // A narrow column of upward scales.
    const { ctx, h, r } = b;
    const w = h * (0.11 + r(1) * 0.05);
    limb(b, 0, 0, 0, -h * 0.2, h * 0.07, h * 0.06, b.stem);
    const n = 6;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const y = -h * (0.12 + t * 0.7);
      const q = w * (1 - t * 0.55) * (0.9 + r(5 + k) * 0.3);
      ctx.beginPath();
      ctx.moveTo(-q, y);
      ctx.quadraticCurveTo(-q * 1.7, y - h * 0.12, -q * 0.5, y - h * 0.24);
      ctx.lineTo(0, y - h * 0.18);
      ctx.lineTo(q * 0.5, y - h * 0.24);
      ctx.quadraticCurveTo(q * 1.7, y - h * 0.12, q, y);
      ctx.closePath();
      ctx.fillStyle = rgb(b.leaf, 0.78 + t * 0.5);
      ctx.fill();
      ctx.stroke();
    }
  },
  thicket: (b) => {
    const { h, r } = b;
    const n = 4 + Math.floor(r(1) * 2);
    for (let k = 0; k < n; k++) {
      const f = (k / (n - 1)) * 2 - 1;
      forks(b, f * h * 0.16, 0, -Math.PI / 2 + f * 0.85, h * (0.38 + r(6 + k) * 0.18), h * 0.05, 1, 40 + k * 7, (x, y, a, q) => tip(b, x, y, h * 0.11, a, 0.8 + r(q) * 0.45));
    }
  },
  tuft: (b) => {
    const { ctx, h, r } = b;
    const n = 9 + Math.floor(r(1) * 5);
    for (let k = 0; k < n; k++) {
      const f = (k / (n - 1)) * 2 - 1;
      const t = h * (0.5 + r(10 + k) * 0.48) * (1 - Math.abs(f) * 0.35);
      const x = f * h * 0.5;
      ctx.beginPath();
      ctx.moveTo(x - h * 0.05, 0);
      ctx.quadraticCurveTo(x + f * h * 0.1, -t * 0.6, x + f * h * 0.32, -t);
      ctx.quadraticCurveTo(x + f * h * 0.16, -t * 0.5, x + h * 0.05, 0);
      ctx.fillStyle = rgb(b.leaf, 0.7 + r(30 + k) * 0.55);
      ctx.fill();
    }
  },
  shelfcap: (b) => {
    // Mushroom-like caps, one large with small ones on its foot.
    const { ctx, h, r } = b;
    const n = 2 + Math.floor(r(1) * 2);
    for (let k = n - 1; k >= 0; k--) {
      const x = k === 0 ? 0 : (k % 2 ? 1 : -1) * h * (0.24 + r(3 + k) * 0.1);
      const t = h * (k === 0 ? 0.82 : 0.34 + r(6 + k) * 0.2);
      const w = t * (0.4 + r(9 + k) * 0.18);
      limb(b, x, 0, x + (r(12 + k) - 0.5) * h * 0.08, -t * 0.82, h * 0.1, h * 0.06, blend(b.stem, [220, 208, 184], 0.55));
      ctx.beginPath();
      ctx.moveTo(x - w, -t * 0.7);
      ctx.bezierCurveTo(x - w * 0.95, -t * 1.1, x + w * 0.95, -t * 1.1, x + w, -t * 0.7);
      ctx.quadraticCurveTo(x, -t * 0.84, x - w, -t * 0.7);
      ctx.fillStyle = rgb(k % 2 ? b.leaf : b.accent, 1.12);
      ctx.fill();
      ctx.stroke();
    }
  },
  spire: (b) => {
    const { h, r } = b;
    const n = 3 + Math.floor(r(1) * 3);
    for (let k = 0; k < n; k++) {
      const f = (k / (n - 1)) * 2 - 1;
      const t = h * (0.42 + r(5 + k) * 0.56) * (1 - Math.abs(f) * 0.25);
      crystal(b, f * h * 0.25, h * (0.06 + r(10 + k) * 0.05), t, f * h * 0.16, k % 2 ? b.leaf : b.accent);
    }
  },
  fan: (b) => {
    // A flat lattice fan on a short foot.
    const { ctx, h, r } = b;
    const n = 7;
    const R = h * 0.82;
    const open = 0.95 + r(1) * 0.35;
    limb(b, 0, 0, 0, -h * 0.18, h * 0.09, h * 0.06, b.stem);
    const p = (k: number, q: number): [number, number] => {
      const a = -Math.PI / 2 + ((k / (n - 1)) * 2 - 1) * open;
      return [Math.cos(a) * R * q, -h * 0.14 + Math.sin(a) * R * q];
    };
    const rim = Array.from({ length: n }, (_, k) => p(k, 0.82 + r(3 + k) * 0.22));
    poly(b, [[0, -h * 0.12], ...rim], b.leaf, 0.95);
    ctx.strokeStyle = rgb(b.leaf, 1.5, 0.9);
    ctx.beginPath();
    for (const [x, y] of rim) {
      ctx.moveTo(0, -h * 0.12);
      ctx.lineTo(x, y);
    }
    for (const q of [0.4, 0.66]) for (let k = 0; k < n; k++) (k ? ctx.lineTo : ctx.moveTo).apply(ctx, p(k, q));
    ctx.stroke();
    ctx.strokeStyle = b.edge;
  },
  needles: (b) => {
    const { h, r } = b;
    for (let k = 0; k < 9; k++) {
      const f = (k / 8) * 2 - 1;
      const t = h * (0.5 + r(5 + k) * 0.5) * (1 - Math.abs(f) * 0.3);
      poly(b, [[f * h * 0.24 - h * 0.035, 0], [f * h * 0.6, -t], [f * h * 0.24 + h * 0.035, 0]], k % 3 ? b.leaf : b.accent, 0.8 + r(20 + k) * 0.55);
    }
  },
  slabs: (b) => {
    // Stacked shifted plates.
    const { h, r } = b;
    const n = 4 + Math.floor(r(1) * 2);
    for (let k = 0; k < n; k++) {
      const w = h * (0.55 - k * 0.07) * (0.8 + r(3 + k) * 0.4);
      const x = (r(9 + k) - 0.5) * h * 0.3;
      const y = -(h * 0.94 * k) / n;
      const t = (h * 0.8) / n;
      poly(b, [[x - w, y], [x - w * 0.86, y - t], [x + w * 0.9, y - t * 1.15], [x + w, y - t * 0.2]], k % 2 ? b.leaf : b.accent, 0.8 + 0.12 * k);
    }
  },
  crust: (b) => {
    const { h, r } = b;
    for (let k = 0; k < 7; k++) {
      const x = ((k + 0.5) / 7 - 0.5) * h * 2.3;
      const w = h * (0.18 + r(k) * 0.12);
      const t = h * (0.35 + r(10 + k) * 0.6);
      poly(b, [[x - w, 0], [x - w * 0.5, -t], [x + w * 0.35, -t * 0.86], [x + w, 0]], k % 2 ? b.leaf : b.accent, 0.8 + r(20 + k) * 0.45);
    }
  },
  cage: (b) => {
    // A porous globe: ribs around dark pores.
    const { ctx, h, r } = b;
    const R = h * 0.4;
    const y = -h * 0.54;
    const lean = (r(1) - 0.5) * R * 0.65;
    for (const f of [-0.5, 0, 0.5]) limb(b, f * h * 0.4, 0, lean + f * R, y + R * 0.7, h * 0.06, h * 0.04, b.stem);
    ctx.beginPath();
    ctx.moveTo(lean - R * 0.54, y + R * 0.84);
    ctx.quadraticCurveTo(lean - R * 1.42, y + R * 0.27, lean - R * 0.62, y - R * 0.35);
    ctx.quadraticCurveTo(lean - R * 0.66, y - R * 0.75, lean + R * 0.16, y - R * 1.08);
    ctx.bezierCurveTo(lean + R * 0.43, y - R * 0.7, lean + R * 1.24, y - R * 0.1, lean + R * 0.69, y + R * 0.66);
    ctx.closePath();
    ctx.fillStyle = rgb(b.leaf, 1.05);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(28,20,14,0.72)';
    ctx.beginPath();
    for (const [ring_, n] of [[0, 1], [0.58, 6]] as const)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + r(2);
        const s = R * (ring_ ? 0.15 + r(5 + k) * 0.08 : 0.24);
        const x = lean + Math.cos(a) * R * ring_ * 0.85;
        ctx.moveTo(x + s, y + Math.sin(a) * R * ring_);
        ctx.ellipse(x, y + Math.sin(a) * R * ring_, s, s * 0.68, a, 0, Math.PI * 2);
      }
    ctx.fill();
  },
  whip: (b) => {
    const { ctx, h, r } = b;
    const n = 3 + Math.floor(r(1) * 3);
    for (let k = 0; k < n; k++) {
      const f = (k / Math.max(1, n - 1)) * 2 - 1;
      const t = h * (0.6 + r(4 + k) * 0.36);
      const x1 = f * h * 0.3;
      limb(b, f * h * 0.07, 0, x1, -t, h * 0.055, h * 0.02, b.stem, f * h * 0.12);
      for (const q of [0.45, 0.7, 1]) {
        ctx.beginPath();
        ctx.arc(f * h * 0.07 + (x1 - f * h * 0.07) * q + f * h * 0.24 * q * (1 - q), -t * q, h * (0.03 + 0.04 * q), 0, Math.PI * 2);
        ctx.fillStyle = rgb(q === 1 ? b.accent : b.leaf, 1.1);
        ctx.fill();
        ctx.stroke();
      }
    }
  },
  scalecone: (b) => {
    // Overlapping armour plates around a cone.
    const { ctx, h, r } = b;
    const n = 5;
    for (let k = 0; k < n; k++) {
      const y = -(h * 0.95 * k) / n;
      const w = h * 0.36 * (1 - k / (n + 0.6)) * (0.92 + r(3 + k) * 0.2);
      for (const s of [-1, 0, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * w * 0.62 - w * 0.42, y);
        ctx.quadraticCurveTo(s * w * 0.8 - w * 0.3, y - h * 0.22, s * w * 0.95, y - h * 0.27);
        ctx.quadraticCurveTo(s * w * 0.7 + w * 0.4, y - h * 0.12, s * w * 0.62 + w * 0.42, y);
        ctx.closePath();
        ctx.fillStyle = rgb(s ? b.leaf : b.accent, 0.8 + k * 0.1);
        ctx.fill();
        ctx.stroke();
      }
    }
  },
  sail: (b) => {
    // Membranes stretched between a mast and its stays.
    const { ctx, h, r } = b;
    const lean = (r(1) - 0.5) * h * 0.16;
    for (const s of [-1, 1]) {
      const w = h * (0.32 + r(3 + s) * 0.16) * s;
      ctx.beginPath();
      ctx.moveTo(lean, -h * 0.95);
      ctx.quadraticCurveTo(w * 0.35, -h * 0.5, w, -h * (0.22 + r(6 + s) * 0.2));
      ctx.quadraticCurveTo(w * 0.4, -h * 0.24, 0, -h * 0.16);
      ctx.closePath();
      ctx.fillStyle = rgb(s < 0 ? b.leaf : b.accent, 1.05, 0.82);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (const q of [0.35, 0.65]) {
        ctx.moveTo(lean * (1 - q), -h * (0.95 - q * 0.5));
        ctx.lineTo(w * 0.8, -h * 0.3);
      }
      ctx.stroke();
    }
    limb(b, 0, 0, lean, -h * 0.97, h * 0.07, h * 0.02, b.stem);
  },
  vesicle: (b) => {
    const { ctx, h, r } = b;
    for (let k = 0; k < 8; k++) {
      const x = ((k + 0.5) / 8 - 0.5) * h * 1.6;
      const s = h * (0.17 + r(4 + k) * 0.22) * (1 - Math.abs(x / h) * 0.3);
      ctx.beginPath();
      ctx.moveTo(x - s, 0);
      ctx.bezierCurveTo(x - s * 1.15, -s * 2, x + s * 1.15, -s * 2, x + s, 0);
      ctx.fillStyle = rgb(k % 3 ? b.leaf : b.accent, 0.85 + r(20 + k) * 0.4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(28,20,14,0.6)';
      ctx.beginPath();
      ctx.arc(x + s * 0.1, -s * 0.95, s * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  gemtree: (b) => {
    const { h, r } = b;
    forks(b, 0, 0, -Math.PI / 2 + (r(1) - 0.5) * 0.3, h * 0.38, h * 0.09, 2, 3, (x, y, a, k) => {
      const s = h * (0.1 + r(k) * 0.05);
      const p = (d: number, q: number): [number, number] => [x + Math.cos(a + d) * s * q, y + Math.sin(a + d) * s * q];
      poly(b, [p(Math.PI, 0.7), p(-1.35, 0.8), p(0, 1.7), p(1.35, 0.8)], b.leaf, 0.9 + r(k + 1) * 0.5);
      poly(b, [p(Math.PI, 0.7), p(0, 1.7), p(1.35, 0.8)], b.accent, 0.8);
    });
  },
  terrace: (b) => {
    // Mineral shelves on alternating sides of a grown stem.
    const { ctx, h, r } = b;
    const n = 4 + Math.floor(r(1) * 2);
    limb(b, 0, 0, (r(2) - 0.5) * h * 0.2, -h * 0.94, h * 0.14, h * 0.04, b.stem);
    for (let k = 0; k < n; k++) {
      const s = k % 2 ? 1 : -1;
      const y = -h * (0.2 + (0.72 * k) / n);
      const w = h * (0.52 - 0.3 * (k / n)) * (0.85 + r(5 + k) * 0.3) * s;
      ctx.beginPath();
      ctx.moveTo(-s * h * 0.05, y - h * 0.05);
      ctx.lineTo(w, y - h * 0.09);
      ctx.quadraticCurveTo(w * 0.7, y + h * 0.05, -s * h * 0.03, y + h * 0.07);
      ctx.closePath();
      ctx.fillStyle = rgb(k % 2 ? b.leaf : b.accent, 1.05);
      ctx.fill();
      ctx.stroke();
    }
  },
  thornmat: (b) => {
    const { ctx, h, r } = b;
    ctx.beginPath();
    ctx.moveTo(-h * 0.85, 0);
    ctx.quadraticCurveTo(-h * 0.3, -h * 0.55, h * 0.1, -h * 0.35);
    ctx.quadraticCurveTo(h * 0.6, -h * 0.5, h * 0.85, 0);
    ctx.fillStyle = rgb(b.leaf, 0.75);
    ctx.fill();
    ctx.stroke();
    for (let k = 0; k < 7; k++) {
      const f = (k / 6) * 2 - 1;
      poly(b, [[f * h * 0.62 - h * 0.06, -h * 0.2], [f * h * 0.82, -h * (0.55 + r(k) * 0.42)], [f * h * 0.62 + h * 0.06, -h * 0.2]], b.accent, 1.15);
    }
  },
  ribbon: (b) => {
    const { ctx, h, r } = b;
    const n = 3 + Math.floor(r(1) * 2);
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n - 0.5) * h * 0.55;
      const t = h * (0.6 + r(4 + k) * 0.38);
      const s = k % 2 ? 1 : -1;
      const w = h * 0.055;
      ctx.beginPath();
      ctx.moveTo(x - w, 0);
      ctx.bezierCurveTo(x - w + s * h * 0.2, -t * 0.35, x - w - s * h * 0.2, -t * 0.65, x + s * h * 0.06, -t);
      ctx.bezierCurveTo(x + w * 1.6 - s * h * 0.12, -t * 0.65, x + w * 1.6 + s * h * 0.2, -t * 0.35, x + w, 0);
      ctx.fillStyle = rgb(k % 2 ? b.leaf : b.accent, 0.8 + r(9 + k) * 0.4);
      ctx.fill();
      ctx.stroke();
    }
  },
  reef: (b) => {
    // A branched reef: thick blunt fingers.
    const { ctx, h, r } = b;
    const c = b.accent;
    const save = b.stem;
    b.stem = c;
    for (const f of [-0.6, 0, 0.6]) {
      forks(b, f * h * 0.5, 0, -Math.PI / 2 + f * 0.9, h * (0.36 + r(4 + f * 5) * 0.12), h * 0.15, 1, 60 + Math.round(f * 10), (x, y) => {
        ctx.beginPath();
        ctx.arc(x, y, h * 0.075, 0, Math.PI * 2);
        ctx.fillStyle = rgb(b.leaf, 1.3);
        ctx.fill();
        ctx.stroke();
      });
    }
    b.stem = save;
  },
  tubes: (b) => {
    const { ctx, h, r } = b;
    const n = 4 + Math.floor(r(1) * 2);
    for (let k = 0; k < n; k++) {
      const f = (k / (n - 1)) * 2 - 1;
      const x = f * h * 0.36;
      const t = h * (0.4 + r(4 + k) * 0.52);
      const w = h * 0.08;
      limb(b, x * 0.6, 0, x + f * h * 0.08, -t, w * 1.5, w * 2.2, k % 2 ? b.leaf : b.accent);
      ctx.beginPath();
      ctx.ellipse(x + f * h * 0.08, -t, w * 1.1, w * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16,14,20,0.8)';
      ctx.fill();
      ctx.stroke();
    }
  },
  anemone: (b) => {
    const { ctx, h, r } = b;
    const n = 11;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI * (0.06 + (0.88 * k) / (n - 1));
      const t = h * (0.52 + r(3 + k) * 0.2);
      limb(b, Math.cos(a) * h * 0.14, -h * 0.26, Math.cos(a) * t * 1.05, -h * 0.26 + Math.sin(a) * t, h * 0.06, h * 0.035, k % 2 ? b.leaf : b.accent, (r(20 + k) - 0.5) * h * 0.2);
    }
    ctx.beginPath();
    ctx.moveTo(-h * 0.24, 0);
    ctx.quadraticCurveTo(-h * 0.14, -h * 0.4, 0, -h * 0.36);
    ctx.quadraticCurveTo(h * 0.14, -h * 0.4, h * 0.24, 0);
    ctx.fillStyle = rgb(b.stem, 1.1);
    ctx.fill();
    ctx.stroke();
  },
  vase: (b) => {
    // A glass sponge: a lattice vase.
    const { ctx, h, r } = b;
    const top = h * (0.26 + r(1) * 0.1);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(-h * 0.07, 0);
      ctx.bezierCurveTo(-h * 0.36, -h * 0.35, -h * 0.12, -h * 0.65, -top, -h * 0.95);
      ctx.lineTo(top, -h * 0.95);
      ctx.bezierCurveTo(h * 0.12, -h * 0.65, h * 0.36, -h * 0.35, h * 0.07, 0);
      ctx.closePath();
    };
    path();
    ctx.fillStyle = rgb(b.leaf, 1.05, 0.88);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = rgb(b.leaf, 1.6, 0.8);
    ctx.beginPath();
    for (let k = -4; k <= 8; k++) {
      ctx.moveTo(-h * 0.4, -k * h * 0.16);
      ctx.lineTo(h * 0.4, -k * h * 0.16 - h * 0.5);
      ctx.moveTo(h * 0.4, -k * h * 0.16);
      ctx.lineTo(-h * 0.4, -k * h * 0.16 - h * 0.5);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = b.edge;
    path();
    ctx.stroke();
  },
  tablereef: (b) => {
    const { ctx, h, r } = b;
    const n = 3;
    for (let k = 0; k < n; k++) {
      const x = (k - 1) * h * 0.46 + (r(k) - 0.5) * h * 0.1;
      const t = h * (0.4 + r(4 + k) * 0.5);
      const w = h * (0.32 + r(8 + k) * 0.16);
      limb(b, x, 0, x, -t * 0.9, h * 0.13, h * 0.08, b.stem);
      ctx.beginPath();
      ctx.moveTo(x - w, -t);
      ctx.quadraticCurveTo(x, -t * 0.98 - h * 0.05, x + w, -t);
      ctx.quadraticCurveTo(x + w * 0.4, -t + h * 0.16, x, -t + h * 0.17);
      ctx.quadraticCurveTo(x - w * 0.4, -t + h * 0.16, x - w, -t);
      ctx.fillStyle = rgb(k % 2 ? b.leaf : b.accent, 1.1);
      ctx.fill();
      ctx.stroke();
    }
  },
  bells: (b) => {
    // Membrane bells tethered to the ground.
    const { ctx, h, r } = b;
    const n = 2 + Math.floor(r(1) * 2);
    for (let k = 0; k < n; k++) {
      const f = (k / Math.max(1, n - 1)) * 2 - 1;
      const t = h * (0.52 + r(4 + k) * 0.36);
      const s = h * (0.13 + r(8 + k) * 0.06);
      const x = f * h * 0.3;
      limb(b, f * h * 0.08, 0, x, -t + s * 0.4, h * 0.03, h * 0.02, b.stem, f * h * 0.1);
      ctx.beginPath();
      ctx.moveTo(x - s, -t + s * 0.7);
      ctx.bezierCurveTo(x - s * 1.1, -t - s * 1.1, x + s * 1.1, -t - s * 1.1, x + s, -t + s * 0.7);
      ctx.quadraticCurveTo(x + s * 0.5, -t + s * 0.2, x, -t + s * 0.7);
      ctx.quadraticCurveTo(x - s * 0.5, -t + s * 0.2, x - s, -t + s * 0.7);
      ctx.fillStyle = rgb(k % 2 ? b.leaf : b.accent, 1.2, 0.85);
      ctx.fill();
      ctx.stroke();
    }
  },
  star: (b) => {
    const { h, r } = b;
    const n = 9;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI * (0.04 + (0.92 * k) / (n - 1));
      const t = h * (0.62 + r(3 + k) * 0.3);
      const p = (d: number, q: number): [number, number] => [Math.cos(a + d) * q, -h * 0.05 + Math.sin(a + d) * q];
      poly(b, [p(-Math.PI / 2, h * 0.05), p(0, t), p(Math.PI / 2, h * 0.05)], k % 2 ? b.leaf : b.accent, 0.8 + r(20 + k) * 0.5);
    }
  },
};

/** Draw one plant: root at the origin, growing toward -y, `h` tall. Deterministic for (ecology, habit, variant). */
export function drawHabit(ctx: Ctx, e: Ecology, habit: Habit, variant: number, h: number): void {
  const s = hash32(e.seed, variant, Object.keys(HABITS).indexOf(habit));
  const c = s % 3;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const leaf = e.leaf[c]!;
  const edge = rgb(blend(e.stem, leaf, 0.4), h >= 20 ? 0.57 : 0.46, h >= 20 ? 0.55 : 0.78);
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(0.42, h * 0.011);
  // Keep the contact shadow within the sprite's bottom edge.
  if (h >= 12) {
    const width = Math.min(1, HABITS[habit].w);
    ctx.fillStyle = rgb(e.stem, 0.52, 0.28);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.037, h * 0.31 * width, h * 0.033, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  DRAW[habit]({ ctx, h: h * 0.96, e, leaf, accent: e.leaf[(c + 1) % 3]!, stem: [...e.stem], edge, r: (k) => (hash32(s, k, 9) % 1000) / 1000 });
  ctx.restore();
}
