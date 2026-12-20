/**
 * Organic planet art (F1.0-02): a deterministic, presentation-only terrain
 * field derived from simulation data. Pure TypeScript, no DOM, so it is
 * unit-testable and its output is reproducible for the same inputs.
 *
 * View model: a body is drawn as a disk seen from above its rotation pole;
 * the rim is the simulated surface ring, where sector i covers surface
 * angles [i/N, (i+1)/N) (MASTER_DESIGN §5). The interior is a visual
 * extrapolation (higher latitudes are not simulated).
 *
 * Authority rules (no misleading land/sea):
 *  - In the rim band (rho >= RIM_BAND) every point within the central part
 *    of a sector (|f - 0.5| <= 0.5 - RIM_JITTER) has exactly the sector's
 *    simulated class (land vs liquid). Only boundaries between sectors are
 *    made irregular, by at most RIM_JITTER of a sector width.
 *  - The interior blends sector-derived land fractions with noise.
 *  - Inputs are only data already visible in the F0 UI: elevation, sea
 *    level, craters, sector damage, body kind and orbit. Hidden data
 *    (underground deposits, buried depth, other states' stock) are never read.
 */
import type { Biochem, Solvent } from '../sim/species';
import type { Body } from '../sim/types';

export const RIM_BAND = 0.9;
export const RIM_JITTER = 0.25;
const TAU = Math.PI * 2;

/** Terrain classes (also used by tests). */
export const T = {
  Outside: 0,
  DeepLiquid: 1,
  ShallowLiquid: 2,
  Lowland: 3,
  Desert: 4,
  Upland: 5,
  Mountain: 6,
  Ice: 7,
  Regolith: 8,
  Mare: 9,
  Crater: 10,
  GasBand: 11,
} as const;
export type T = (typeof T)[keyof typeof T];

export type Rgb = [number, number, number];

export type TerrainKind = 'living' | 'barren' | 'airless' | 'gas' | 'star';

export interface TerrainModel {
  kind: TerrainKind;
  bodyId: number;
  seed: number;
  n: number;
  /** 1 = land, 0 = liquid, per sector (simulation authority). */
  land: Uint8Array;
  /** Elevation relative to sea level (m), per sector. */
  rel: Float64Array;
  /** Prefix sums of `land` over two wraps for windowed land fractions. */
  landPrefix: Float64Array;
  damage: Float64Array;
  craters: { x: number; y: number; r: number; depth: number }[];
  decoCraters: { x: number; y: number; r: number }[];
  hasLiquid: boolean;
  iceCap: number;
  palette: Palette;
  /** Changes whenever any input that affects the picture changes. */
  signature: string;
  /**
   * Changes only when an input of the cloud layer changes (seed, kind,
   * liquid). Impacts do not change it, so clouds are not regenerated (KI-0020).
   */
  cloudSignature: string;
}

export interface Palette {
  deep: Rgb;
  shallow: Rgb;
  low: Rgb;
  desert: Rgb;
  up: Rgb;
  mount: Rgb;
  ice: Rgb;
  regolith: Rgb;
  mare: Rgb;
  bandA: Rgb;
  bandB: Rgb;
  storm: Rgb;
  /** Average colour used for tiny bodies. */
  base: Rgb;
}

// ------------------------------------------------------------------ noise
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1). */
export function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Fractal value noise in [0, 1). */
export function fbm(x: number, y: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(x * f, y * f, seed + o * 1013);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// ------------------------------------------------------------------ model
const VEGETATION: Rgb[] = [
  [74, 118, 58],
  [52, 112, 98],
  [112, 112, 52],
  [128, 86, 56],
  [96, 76, 120],
];

function hex(c: string): Rgb {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

/**
 * Distance of the body (or its parent) from the system centre in AU: a
 * presentation-only temperature proxy for ice caps and liquid tint.
 */
export function starDistanceAu(body: Body, bodies: readonly Body[]): number {
  let b: Body | undefined = body;
  for (let i = 0; i < 4 && b?.orbit?.parentId != null; i++) {
    const pid: number = b.orbit.parentId;
    b = bodies.find((x) => x.id === pid);
  }
  return (b?.orbit?.radiusKm ?? 149597870.7) / 149597870.7;
}

export function terrainKind(body: Body, inhabited: boolean): TerrainKind {
  if (body.kind === 'star') return 'star';
  if (body.surfaceKind === 'gas') return 'gas';
  if (body.atmosphereKm <= 0) return 'airless';
  // Life only where the simulation has a civilisation (F0: the home world).
  // Other worlds' biospheres are unknown (GEN-WORLD-02 pending): no invented life.
  return inhabited ? 'living' : 'barren';
}

/**
 * What the viewer knows about a body's environment (F2.0-04): the liquid in
 * its seas (public: visible from orbit) and the biochemistry of its life
 * (only where the viewer is present; null otherwise, GEN-KNOW). `undefined`
 * climate data (pre-F2.0 callers) falls back to the distance proxy.
 */
export interface KnownEnv {
  liquid: Solvent | null;
  life: Biochem | null;
}

/** Sea colours (deep, shallow) by liquid; null = frozen seas. */
const LIQUID_RGB: Record<Solvent | 'frozen', [Rgb, Rgb]> = {
  water: [
    [16, 46, 98],
    [38, 104, 150],
  ],
  ammonia: [
    [40, 62, 84],
    [112, 140, 152],
  ],
  methane: [
    [72, 46, 22],
    [132, 92, 48],
  ],
  formamide: [
    [70, 62, 24],
    [142, 128, 62],
  ],
  frozen: [
    [176, 192, 208],
    [212, 224, 234],
  ],
};

/** Ground cover of native life by biochemistry (carbon picks from VEGETATION). */
const LIFE_RGB: Record<Exclude<Biochem, 'carbon'>, Rgb> = {
  silicon: [146, 136, 168],
  carbonSilicon: [64, 126, 128],
  boron: [168, 138, 58],
};

export function terrainModel(body: Body, worldSeed: string, distAu: number, inhabited: boolean, env?: KnownEnv): TerrainModel {
  const kind = terrainKind(body, inhabited || (env?.life ?? null) !== null);
  const seed = hashString(`${worldSeed}#${body.id}`);
  const n = Math.max(1, body.sectors.length);
  const land = new Uint8Array(n);
  const rel = new Float64Array(n);
  const damage = new Float64Array(n);
  const hasLiquid = (kind === 'living' || kind === 'barren') && body.seaLevelM > -1e8;
  for (let i = 0; i < body.sectors.length; i++) {
    const s = body.sectors[i]!;
    land[i] = hasLiquid ? (s.elevationM < body.seaLevelM ? 0 : 1) : 1;
    rel[i] = hasLiquid ? s.elevationM - body.seaLevelM : s.elevationM + 3000;
    damage[i] = s.damage;
  }
  if (body.sectors.length === 0) land[0] = 1;
  const landPrefix = new Float64Array(3 * n + 1);
  for (let k = 0; k < 3 * n; k++) landPrefix[k + 1] = landPrefix[k]! + land[k % n]!;

  const craters = body.craters.map((c) => {
    const r = Math.min(0.13, Math.max(0.03, 0.03 + 8 * (c.radiusKm / body.radiusKm)));
    const rho = 1 - r * 0.55;
    const a = c.angle * TAU;
    return { x: rho * Math.cos(a), y: rho * Math.sin(a), r, depth: c.depthM };
  });
  const decoCraters: TerrainModel['decoCraters'] = [];
  if (kind === 'airless') {
    const count = 10 + Math.floor(hash2(1, 2, seed) * 18);
    for (let k = 0; k < count; k++) {
      const rho = Math.sqrt(hash2(k, 7, seed)) * 0.86;
      const a = hash2(k, 11, seed) * TAU;
      decoCraters.push({ x: rho * Math.cos(a), y: rho * Math.sin(a), r: 0.02 + 0.09 * hash2(k, 13, seed) ** 2 });
    }
  }
  const iceCap = kind === 'gas' || kind === 'star' ? 0 : Math.min(0.55, Math.max(0, 0.12 + 0.16 * (distAu - 0.7)));

  const carbonVeg = VEGETATION[Math.floor(hash2(3, 5, seed) * VEGETATION.length)]!;
  const lifeKind = env?.life ?? 'carbon';
  const vegetation = lifeKind === 'carbon' ? carbonVeg : LIFE_RGB[lifeKind];
  const warm = distAu < 1.8;
  const sea: [Rgb, Rgb] = env ? LIQUID_RGB[env.liquid ?? 'frozen'] : warm ? LIQUID_RGB.water : LIQUID_RGB.methane;
  const rock: Rgb = [132 + 40 * hash2(5, 5, seed), 100 + 26 * hash2(6, 5, seed), 78 + 20 * hash2(7, 5, seed)];
  const gasWarm = body.radiusKm > 35000;
  const palette: Palette =
    kind === 'gas'
      ? {
          ...defaultPalette(rock),
          bandA: gasWarm ? [214, 186, 140] : [140, 186, 214],
          bandB: gasWarm ? [160, 112, 72] : [70, 110, 170],
          storm: gasWarm ? [196, 92, 64] : [230, 240, 255],
          base: gasWarm ? [190, 150, 105] : [110, 150, 195],
        }
      : kind === 'airless'
        ? {
            ...defaultPalette(rock),
            regolith: regolithTone(hash2(8, 1, seed), hash2(8, 2, seed)),
            mare: [70, 68, 66],
            base: [130, 126, 120],
          }
        : {
            ...defaultPalette(rock),
            deep: sea[0],
            shallow: sea[1],
            low: kind === 'living' ? vegetation : rock,
            desert: kind === 'living' ? [196, 168, 112] : mix(rock, [210, 190, 150], 0.35),
            up: kind === 'living' ? [124, 104, 74] : mix(rock, [90, 76, 64], 0.4),
            base: kind === 'living' ? mix(vegetation, [38, 90, 140], 0.5) : rock,
          };
  let sig = `${kind}|${n}|${body.seaLevelM}|${iceCap.toFixed(3)}|${env ? `${env.liquid}/${env.life}` : '-'}`;
  for (let i = 0; i < body.sectors.length; i++) sig += `,${body.sectors[i]!.elevationM}:${body.sectors[i]!.damage}`;
  for (const c of body.craters) sig += `|c${c.id}`;
  return {
    kind,
    bodyId: body.id,
    seed,
    n,
    land,
    rel,
    landPrefix,
    damage,
    craters,
    decoCraters,
    hasLiquid,
    iceCap,
    palette,
    signature: `${seed}:${hashString(sig)}`,
    cloudSignature: `${seed}:${kind}:${hasLiquid ? 1 : 0}`,
  };
}

/** Neutral grey to warm-grey regolith (no green/blue tints). */
function regolithTone(a: number, b: number): Rgb {
  const v = 104 + 46 * a;
  const warm = 14 * b;
  return [v + warm, v + warm * 0.55, v - warm * 0.2];
}

function defaultPalette(rock: Rgb): Palette {
  return {
    deep: [16, 46, 98],
    shallow: [38, 104, 150],
    low: rock,
    desert: [196, 168, 112],
    up: [124, 104, 74],
    mount: [150, 146, 140],
    ice: [232, 238, 244],
    regolith: [128, 124, 118],
    mare: [72, 70, 68],
    bandA: [214, 186, 140],
    bandB: [160, 112, 72],
    storm: [196, 92, 64],
    base: rock,
  };
}

// ------------------------------------------------------------------ sampling
export interface Sample {
  cls: T;
  rgb: Rgb;
  /** Simulation sector under this point (surface frame). */
  sector: number;
}

/** Land fraction of sectors within +-w sectors of position s (wrapping). */
function landFraction(m: TerrainModel, s: number, w: number): number {
  const n = m.n;
  const lo = Math.floor(s - w) + n;
  const hi = Math.floor(s + w) + n;
  const a = Math.max(0, Math.min(3 * n, lo));
  const b = Math.max(0, Math.min(3 * n, hi + 1));
  return (m.landPrefix[b]! - m.landPrefix[a]!) / Math.max(1, b - a);
}

function relAt(m: TerrainModel, s: number): number {
  const n = m.n;
  const t = s - 0.5;
  const i0 = Math.floor(t);
  const f = t - i0;
  const a = m.rel[((i0 % n) + n) % n]!;
  const b = m.rel[(((i0 + 1) % n) + n) % n]!;
  return a + (b - a) * f;
}

/** Sample the terrain at disk point (x, y), |(x, y)| <= 1, in the body's surface frame. */
export function sampleTerrain(m: TerrainModel, x: number, y: number): Sample {
  const rho = Math.sqrt(x * x + y * y);
  let turns = Math.atan2(y, x) / TAU;
  if (turns < 0) turns += 1;
  const s = turns * m.n;
  const sector = Math.min(m.n - 1, Math.floor(s));
  if (rho > 1) return { cls: T.Outside, rgb: [0, 0, 0], sector };
  const p = m.palette;
  const seed = m.seed;

  if (m.kind === 'gas' || m.kind === 'star') {
    // Latitude bands seen from the pole are rings; turbulence and tangential
    // streaks (noise sampled on a circle, so it is seamless) break them up.
    const ca = rho > 1e-9 ? x / rho : 1;
    const sa0 = rho > 1e-9 ? y / rho : 0;
    const warp = fbm(x * 2.6 + 7, y * 2.6, seed + 31, 4) - 0.5;
    const streak = fbm(rho * 26 + ca * 1.8, sa0 * 1.8 + rho * 3, seed + 33, 4) - 0.5;
    let v = rho * (5.5 + 2 * hash2(4, 4, seed)) + warp * 1.1 + streak * 0.55;
    v += 0.35 * Math.sin(v * 1.7 + seed * 1e-9);
    const band = 0.5 + 0.5 * Math.cos(v * Math.PI);
    let rgb = mix(p.bandB, p.bandA, band * band * (3 - 2 * band));
    rgb = mix(rgb, [255, 248, 235], 0.18 * Math.max(0, fbm(rho * 40 + ca * 3, sa0 * 3, seed + 41, 2) - 0.45));
    rgb = mix(rgb, [0, 0, 0], 0.1 * (fbm(x * 12, y * 12, seed + 43, 2) - 0.3));
    // One seeded storm oval, stretched along the band direction.
    const sa = hash2(9, 9, seed) * TAU;
    const sr = 0.35 + 0.4 * hash2(9, 10, seed);
    const sx = sr * Math.cos(sa);
    const sy = sr * Math.sin(sa);
    const dx = x - sx;
    const dy = y - sy;
    const tang = (dx * -Math.sin(sa) + dy * Math.cos(sa)) / 0.13;
    const radial = (dx * Math.cos(sa) + dy * Math.sin(sa)) / 0.07;
    const d = tang * tang + radial * radial;
    if (d < 1) rgb = mix(rgb, p.storm, 0.75 * (1 - d));
    return { cls: T.GasBand, rgb, sector };
  }

  // Coastline jitter: fixed in the rim band (guarantees sector cores), growing inward.
  const jitter = rho >= RIM_BAND ? RIM_JITTER : RIM_JITTER + 2.2 * (RIM_BAND - rho);
  const wx = x + 0.12 * (fbm(x * 2.1 + 3, y * 2.1, seed + 5, 3) - 0.5);
  const wy = y + 0.12 * (fbm(x * 2.1, y * 2.1 + 9, seed + 6, 3) - 0.5);
  const pert = (fbm(wx * 4.5, wy * 4.5, seed + 1, 4) * 2 - 1) * jitter;
  const sp = s + pert;
  const rimSector = ((Math.floor(sp) % m.n) + m.n) % m.n;
  const rimLand = m.land[rimSector]! === 1;

  let isLand = rimLand;
  let height: number;
  const cont = fbm(wx * 2.4 + 11, wy * 2.4, seed + 2, 5);
  if (rho < RIM_BAND) {
    const w = smooth(RIM_BAND, 0.5, rho);
    const lf = landFraction(m, sp, 1 + (1 - rho) * m.n * 0.3);
    const score = (1 - w) * (rimLand ? 1 : -1) + w * (cont - (1 - lf)) * 5;
    isLand = m.hasLiquid ? score > 0 : true;
    height = (1 - w) * Math.abs(relAt(m, sp)) + w * Math.abs(cont - (1 - lf)) * 4500;
  } else {
    height = Math.abs(relAt(m, sp));
  }
  height += (fbm(wx * 8, wy * 8, seed + 4, 4) - 0.5) * 900;
  if (!m.hasLiquid) isLand = true;

  let cls: T;
  let rgb: Rgb;
  if (m.kind === 'airless') {
    const mare = fbm(wx * 1.6 + 2, wy * 1.6, seed + 12, 4);
    cls = mare < 0.4 ? T.Mare : T.Regolith;
    rgb = cls === T.Mare ? mix(p.mare, p.regolith, smooth(0.3, 0.4, mare)) : mix(p.regolith, [200, 196, 188], Math.min(0.5, Math.max(0, (height - 3000) / 9000)));
    rgb = mix(rgb, [0, 0, 0], 0.18 * (fbm(x * 18, y * 18, seed + 13, 2) - 0.3));
    for (const c of m.decoCraters) {
      const d = Math.hypot(x - c.x, y - c.y) / c.r;
      if (d < 1.15) {
        if (d < 0.8) rgb = mix(rgb, [0, 0, 0], 0.18);
        else if (d < 1) rgb = mix(rgb, [255, 255, 255], 0.12);
      }
    }
  } else if (!isLand) {
    const depth = height;
    cls = depth < 700 ? T.ShallowLiquid : T.DeepLiquid;
    rgb = mix(p.shallow, p.deep, smooth(150, 3500, depth));
  } else {
    const moist = fbm(wx * 1.8 + 5, wy * 1.8 + 1, seed + 3, 4);
    if (height > 3600 + 900 * (fbm(x * 6, y * 6, seed + 8, 2) - 0.5)) {
      cls = T.Mountain;
      rgb = mix(p.up, p.mount, smooth(3600, 6000, height));
    } else if (m.kind === 'living' && moist < 0.4) {
      cls = T.Desert;
      rgb = mix(p.desert, p.low, smooth(0.32, 0.4, moist));
    } else if (height > 1600) {
      cls = T.Upland;
      rgb = mix(p.low, p.up, smooth(1600, 3200, height));
    } else {
      cls = T.Lowland;
      rgb = mix(p.low, p.desert, m.kind === 'living' ? 0 : 0.25 * moist);
    }
    // Relief: fine brightness variation so terrain does not look flat.
    const relief = fbm(wx * 14 + 2, wy * 14, seed + 14, 3) - 0.5;
    rgb = mix(rgb, relief > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(relief) * (cls === T.Mountain ? 0.55 : 0.3));
    // Coast: a thin lighter shore.
    if (m.hasLiquid && Math.abs(pert) < jitter && height < 120) rgb = mix(rgb, p.desert, 0.35);
  }

  // Polar ice around the pole (disk centre) and on high peaks.
  const iceEdge = m.iceCap * (0.4 + 1.2 * fbm(wx * 11 + 1, wy * 11, seed + 9, 4));
  if (m.kind !== 'airless' && (rho < iceEdge || (isLand && height > 6500))) {
    cls = T.Ice;
    rgb = mix(p.ice, rgb, rho < iceEdge ? smooth(iceEdge * 0.8, iceEdge, rho) : 0.35);
  }

  // Simulated craters (persistent geometry, visual radius exaggerated).
  for (const c of m.craters) {
    const d = Math.hypot(x - c.x, y - c.y) / c.r;
    if (d < 1.35) {
      if (d < 0.78) {
        cls = T.Crater;
        rgb = mix(rgb, [36, 28, 24], 0.6 + 0.2 * Math.min(1, c.depth / 400));
      } else if (d < 1.0) {
        cls = T.Crater;
        rgb = mix(rgb, [214, 200, 182], 0.55);
      } else {
        rgb = mix(rgb, [170, 150, 130], 0.3 * (1.35 - d) / 0.35);
      }
    }
  }

  // Sector damage: soot tint near the surface ring only.
  const dmg = m.damage[sector]!;
  if (dmg > 0 && rho > 0.8) rgb = mix(rgb, [40, 22, 16], Math.min(0.55, dmg / 1400) * smooth(0.8, 0.95, rho));

  return { cls, rgb, sector };
}

/**
 * Rasterize rows [y0, y1) (and columns [x0, x1)) of a size x size RGBA image
 * of the disk (transparent outside, 1 px anti-aliased edge). Chunked so
 * callers can time-slice and patch a dirty rectangle (KI-0020).
 */
export function rasterize(m: TerrainModel, size: number, y0: number, y1: number, out: Uint8ClampedArray, x0 = 0, x1 = size): void {
  const half = size / 2;
  for (let py = y0; py < y1; py++) {
    const y = (py + 0.5 - half) / half;
    for (let px = x0; px < x1; px++) {
      const x = (px + 0.5 - half) / half;
      const o = (py * size + px) * 4;
      const rho = Math.sqrt(x * x + y * y);
      if (rho > 1 + 1 / half) {
        out[o + 3] = 0;
        continue;
      }
      const smp = sampleTerrain(m, rho > 1 ? x / rho : x, rho > 1 ? y / rho : y);
      out[o] = smp.rgb[0];
      out[o + 1] = smp.rgb[1];
      out[o + 2] = smp.rgb[2];
      out[o + 3] = rho > 1 - 1 / half ? Math.round(255 * Math.min(1, Math.max(0, (1 + 1 / half - rho) * half * 0.5))) : 255;
    }
  }
}

/** Cloud cover alpha (0..255) for worlds with an atmosphere and liquid. */
export function cloudAlpha(m: TerrainModel, x: number, y: number): number {
  const c = fbm(x * 3.1 + 40, y * 3.1, m.seed + 50, 5);
  const streak = fbm(x * 1.2, y * 6.5 + 3, m.seed + 51, 3);
  const v = c * 0.75 + streak * 0.25;
  return Math.round(255 * 0.85 * smooth(0.52, 0.7, v));
}

export function rasterizeClouds(m: TerrainModel, size: number, out: Uint8ClampedArray, y0 = 0, y1 = size): void {
  const half = size / 2;
  for (let py = y0; py < y1; py++) {
    const y = (py + 0.5 - half) / half;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - half) / half;
      const o = (py * size + px) * 4;
      const rho = Math.sqrt(x * x + y * y);
      out[o] = 245;
      out[o + 1] = 248;
      out[o + 2] = 252;
      out[o + 3] = rho > 1 ? 0 : cloudAlpha(m, x, y);
    }
  }
}

/** Axis-aligned rectangle in disk coordinates ([-1, 1] on both axes). */
export interface DiskRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Largest coastline perturbation, in sectors, at disk radius >= 0.5 (see
 * `jitter` in sampleTerrain: RIM_JITTER + 2.2 * (RIM_BAND - 0.5)), plus a
 * margin. Inside radius 0.5 the sector elevations have no influence.
 */
const MAX_PERT = RIM_JITTER + 2.2 * (RIM_BAND - 0.5) + 0.02;

/** Bounding box of the annular wedge between `rhoMin` and the rim, angles in sectors [s0, s1]. */
function wedgeRect(n: number, s0: number, s1: number, rhoMin: number): DiskRect | null {
  if (s1 - s0 >= n / 2) return null;
  const a0 = s0 / n;
  const a1 = s1 / n;
  const pts: number[] = [];
  const add = (turns: number, rho: number) => pts.push(rho * Math.cos(turns * TAU), rho * Math.sin(turns * TAU));
  const outer = 1.02;
  add(a0, rhoMin);
  add(a1, rhoMin);
  add(a0, outer);
  add(a1, outer);
  for (let q = Math.ceil(a0 * 4); q <= Math.floor(a1 * 4); q++) add(q / 4, outer);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let k = 0; k < pts.length; k += 2) {
    x0 = Math.min(x0, pts[k]!);
    x1 = Math.max(x1, pts[k]!);
    y0 = Math.min(y0, pts[k + 1]!);
    y1 = Math.max(y1, pts[k + 1]!);
  }
  return { x0, y0, x1, y1 };
}

/**
 * Regions of the picture that can differ between two terrain models of the
 * same body, or null when the change is not local (different kind, palette,
 * coastline or ice) and the texture must be regenerated entirely. Used to
 * patch textures after impacts (craters, sector damage, sector elevation)
 * instead of regenerating them (KI-0020). The result is conservative: every
 * pixel outside the rectangles is identical for both models (tested).
 */
export function dirtyRegions(a: TerrainModel, b: TerrainModel): DiskRect[] | null {
  if (a.kind !== b.kind || a.seed !== b.seed || a.n !== b.n || a.hasLiquid !== b.hasLiquid || a.iceCap !== b.iceCap) return null;
  if (a.kind === 'gas' || a.kind === 'star') return a.signature === b.signature ? [] : null;
  if (JSON.stringify(a.palette) !== JSON.stringify(b.palette)) return null;
  const n = a.n;
  for (let i = 0; i < n; i++) if (a.land[i] !== b.land[i]) return null;
  const rects: DiskRect[] = [];
  const key = (c: TerrainModel['craters'][number]) => `${c.x},${c.y},${c.r},${c.depth}`;
  const ka = new Map<string, number>();
  for (const c of a.craters) ka.set(key(c), (ka.get(key(c)) ?? 0) + 1);
  const kb = new Map<string, number>();
  for (const c of b.craters) kb.set(key(c), (kb.get(key(c)) ?? 0) + 1);
  const changed = (c: TerrainModel['craters'][number], mine: Map<string, number>, other: Map<string, number>) => (mine.get(key(c)) ?? 0) !== (other.get(key(c)) ?? 0);
  for (const c of [...a.craters.filter((c) => changed(c, ka, kb)), ...b.craters.filter((c) => changed(c, kb, ka))]) {
    const h = 1.35 * c.r + 0.01;
    rects.push({ x0: c.x - h, y0: c.y - h, x1: c.x + h, y1: c.y + h });
  }
  for (let i = 0; i < n; i++) {
    if (a.damage[i] !== b.damage[i]) {
      const r = wedgeRect(n, i - 0.01, i + 1.01, 0.79);
      if (!r) return null;
      rects.push(r);
    }
    if (a.rel[i] !== b.rel[i]) {
      // relAt(s) reads sectors floor(s - 0.5) and the next one.
      const r = wedgeRect(n, i - 0.5 - MAX_PERT, i + 1.5 + MAX_PERT, 0.49);
      if (!r) return null;
      rects.push(r);
    }
  }
  return rects;
}

export function hasClouds(m: TerrainModel): boolean {
  return (m.kind === 'living' || m.kind === 'barren') && m.hasLiquid;
}

export function paletteHex(c: Rgb): string {
  return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

export { hex as hexToRgb };
