/**
 * TERRAIN-1: natural relief of new species worlds (DEC-0061, `Body.relief === 2`).
 *
 * World generation first makes the sector elevations and the sea level as before, then groups the
 * sectors into landforms: wide plains (land plateaus, sea shelves), hills, mountain masses (sea
 * ridges) and canyons (sea trenches). Land/sea, the sea level and every other random draw stay as
 * they were; only the heights inside each stretch are shaped. The ground between sector centres is
 * a pure function of the elevations, the forms and the body id: nothing is stored per point.
 *
 * Bodies without `relief` (all older saves, classic worlds) keep the profile of terrainQuery.ts.
 */
import { hash32 } from './biosphere';
import { nextFloat, nextInt, nextRange, seedRng } from './rng';
import type { Body, Landform } from './types';

export const FORM = { plain: 0, canyon: 1, hill: 2, mountain: 3 } as const satisfies Record<string, Landform>;
export const FORM_LABEL: Record<Landform, [land: string, sea: string]> = { 0: ['ova', 'sahanlık'], 1: ['kanyon', 'hendek'], 2: ['tepelik', 'engebeli taban'], 3: ['dağ', 'deniz sırtı'] };

const smooth = (f: number) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Height classes the ecology tells apart (deep, shallow, low land, highland): plains never cross them. */
const classOf = (h: number) => (h < -1500 ? 0 : h < 0 ? 1 : h < 3000 ? 2 : 3);
const CLASS_RANGE: readonly [number, number][] = [[-9000, -1620], [-1400, -160], [140, 2900], [3080, 9000]];
/** `coast` in the ecology: low land beside liquid. */
const COAST_M = 400;

/** Shape a freshly generated body: sector elevations and landforms. Its own random stream. */
export function shapeRelief(body: Body, seed: string, home: boolean): void {
  const n = body.sectors.length;
  if (body.surfaceKind !== 'rocky' || n === 0) return;
  const rng = seedRng(seed, `relief-${body.id}`);
  // Flat and rugged worlds differ; a homeworld is moderate.
  const rugged = home ? nextRange(rng, 0.85, 1.1) : nextRange(rng, 0.5, 1.7);
  const sea = body.seaLevelM > -1e8;
  const datum = sea ? body.seaLevelM : 0;
  const raw = body.sectors.map((s) => s.elevationM - datum);
  // Without a sea the sign means nothing: the dry lowlands are one class.
  const cls = raw.map((h) => (sea ? classOf(h) : h >= 3000 ? 3 : 2));
  const range = (c: number): readonly [number, number] => (sea || c === 3 ? CLASS_RANGE[c]! : [-9000, 2900]);
  let first = 0;
  while (first < n && cls[first] === cls[(first + n - 1) % n]) first++;
  if (first === n) first = 0;
  const set = (i: number, h: number, form: Landform) => {
    const s = body.sectors[i]!;
    s.elevationM = Math.round(datum + h);
    s.form = form;
  };
  body.relief = 2;
  let wasRugged = false;
  // A canyon cuts through one plain: the ground before and after it lies at one level.
  let carry = null as number | null;
  let plain = null as { c: number; level: number } | null;
  for (let k = 0; k < n; ) {
    const at = (j: number) => (first + j) % n;
    const c = cls[at(k)]!;
    let run = 1;
    while (k + run < n && cls[at(k + run)] === c) run++;
    // High ground is where mountains gather.
    const pRugged = clamp((c === 3 ? 0.7 : 0.6) * rugged, 0.25, 0.85);
    const form: Landform = wasRugged || nextFloat(rng) >= pRugged ? FORM.plain : pick(nextFloat(rng), c);
    const len = Math.min(run, form === FORM.plain ? nextInt(rng, 2, 4) : form === FORM.canyon ? 1 : nextInt(rng, 1, 2));
    const idx = Array.from({ length: len }, (_, j) => at(k + j));
    const [lo, hi] = range(c);
    if (form === FORM.plain) {
      const sorted = idx.map((i) => raw[i]!).sort((a, b) => a - b);
      let level = clamp(sorted[len >> 1]!, lo + 30, hi - 30);
      if (sea && c === 2) {
        // A plain at the shore stays what its shore was: low coast, or a plateau above it.
        const shore = idx.filter((i) => cls[(i + 1) % n]! < 2 || cls[(i + n - 1) % n]! < 2);
        if (shore.length) level = shore.some((i) => raw[i]! < COAST_M) ? clamp(level, 170, COAST_M - 40) : Math.max(level, COAST_M + 40);
      }
      if (carry !== null && plain?.c === c) level = carry;
      for (const i of idx) set(i, level + nextRange(rng, -22, 22), form);
      plain = { c, level };
      carry = null;
    } else if (form === FORM.canyon) {
      const level: number = plain?.c === c ? plain.level : clamp(raw[idx[0]!]!, lo + 30, hi - 30);
      for (const i of idx) set(i, level, form);
      plain = { c, level };
      carry = level;
    } else
      for (const i of idx) {
        const h = clamp(raw[i]!, lo, hi);
        const rise = form === FORM.mountain ? (c >= 2 ? nextRange(rng, 500, 1500) : nextRange(rng, 200, 900)) : 0;
        set(i, c >= 2 ? h + rise : Math.min(h + rise, -160), form);
      }
    wasRugged = form !== FORM.plain;
    k += len;
  }
}
const pick = (q: number, c: number): Landform => (q < (c === 3 ? 0.55 : 0.36) ? FORM.mountain : q < 0.82 ? FORM.hill : FORM.canyon);

/** Value noise on the ring, -1..1 (`cells` whole cells round the body, so 0 and 360 degrees meet). */
function ring(id: number, a: number, cells: number, salt: number): number {
  const x = a * cells;
  const i = Math.floor(x);
  const v = (k: number) => (hash32(id, ((k % cells) + cells) % cells, salt) % 2001) / 1000 - 1;
  const p = v(i);
  return p + (v(i + 1) - p) * smooth(x - i);
}

/** Two neighbours at about the same height share a gentle ground. */
const LEVEL_M = 60;
/** Share of a sector its scarp takes: one macro slot, so the other two stay level. */
const SCARP = 1 / 3;

/** How sector i meets its neighbour j: the height at their edge and how much of i the slope takes. */
function edge(body: Body, i: number, j: number, shoreM: number): { h: number; band: number; same: boolean } {
  const a = body.sectors[i]!;
  const b = body.sectors[j]!;
  const fa = a.form ?? 0;
  const fb = b.form ?? 0;
  const sea = body.seaLevelM;
  const la = a.elevationM < sea;
  if (la !== b.elevationM < sea) {
    const d = Math.abs(a.elevationM - sea);
    return { h: sea + (la ? -shoreM : shoreM), band: d <= 200 ? 0.5 : SCARP, same: false };
  }
  const flat = Math.abs(a.elevationM - b.elevationM) <= LEVEL_M;
  if (fa === fb) {
    if (flat || fa >= FORM.hill) return { h: (a.elevationM + b.elevationM) / 2, band: flat ? 0.5 : SCARP, same: true };
    // Two plains at different heights: the scarp belongs to the upper one.
    return { h: Math.min(a.elevationM, b.elevationM), band: SCARP, same: true };
  }
  // The rougher ground takes the slope; the smoother one stays level to its edge.
  return { h: fa < fb ? a.elevationM : b.elevationM, band: fa === FORM.mountain ? 0.45 : SCARP, same: false };
}

/** Relief of a landform above its level at body angle `a`, `x` being the place inside the sector (0..1). */
function detail(body: Body, sector: number, form: Landform, liquid: boolean, a: number, x: number): number {
  const n = body.sectors.length;
  const id = body.id;
  if (form === FORM.mountain) {
    // One massif a sector: a hashed summit off the middle, concave flanks, and broken ridges on them.
    const h = hash32(id, sector, 31);
    const c = 0.36 + (h % 280) / 1000;
    const f = Math.max(0, 1 - (x < c ? c - x : x - c) / (x < c ? c : 1 - c));
    const massif = f * (0.55 + 0.45 * f);
    // Under liquid the crest stays at the level (never near the surface) and the ground drops to its feet.
    if (liquid) return -950 * (1 - massif) + 130 * ring(id, a, n * 5, 32) + 55 * ring(id, a, n * 13, 39);
    return (1150 + ((h >>> 12) % 800)) * massif + 210 * ring(id, a, n * 5, 32) + 85 * ring(id, a, n * 13, 39);
  }
  if (form === FORM.hill) return 185 * ring(id, a, n * 2, 33) + 45 * ring(id, a, n * 5, 34);
  let h = 24 * ring(id, a, n * 2, 35) + 9 * ring(id, a, n * 5, 36);
  if (form === FORM.canyon) {
    // A gorge inside the middle slot: the outer two stay usable, but not adjacent.
    const c = 0.5 + ((hash32(id, sector, 37) % 100) - 50) / 1500;
    const d = Math.abs(x - c) / 0.115;
    if (d < 1) h -= (800 + (hash32(id, sector, 38) % 900)) * (1 - smooth(d));
  }
  return h;
}

/** Solid ground of a relief-2 body before craters and the shore clamp (m); x: place inside the sector. */
export function landHeight(body: Body, a: number, sector: number, x: number, shoreM: number): number {
  const n = body.sectors.length;
  const s = body.sectors[sector]!;
  const form = s.form ?? 0;
  const left = x < 0.5;
  const e = edge(body, sector, (sector + (left ? n - 1 : 1)) % n, shoreM);
  const d = left ? x : 1 - x;
  const level = s.elevationM + (e.h - s.elevationM) * (1 - smooth(d / e.band));
  // Detail fades out towards ground of another kind, so a plain is never cut by its neighbour.
  return level + detail(body, sector, form, s.elevationM < body.seaLevelM, a, x) * (e.same ? 1 : smooth(d / 0.17));
}
