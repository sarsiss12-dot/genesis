/**
 * KOMPLEKS-2.1: the outline of a deposit inside one tile, as pure geometry (no canvas, no state).
 *
 * `u` runs over the tile (0-1 along the ground), `v` over the deposit's depth range (0 top, 1 bottom). Shapes come
 * from the deposit's own kind and shape number (`VeinForm`), so they are the same in every frame, after a reload
 * and on every client. Where the viewer knows that the deposit goes on in the next tile, both pieces meet in one
 * joint made from both numbers; everywhere else the piece ends the way every deposit ends, whether the ground
 * beyond is empty or merely unread. The simulation only knows tiles: a shape never changes reach or yield.
 */
import { hash32 } from '../sim/biosphere';
import type { VeinKind } from '../sim/types';

export type Pt = [u: number, v: number];
export interface Piece {
  /** Closed angular outlines. */
  parts: Pt[][];
  /** Open lines inside them: bedding and fractures. */
  cracks: Pt[][];
  /** The rims to draw: as `parts`, but open where the body runs on into the next tile. */
  rims: { pts: Pt[]; closed: boolean }[];
}
const closed = (parts: Pt[][]) => parts.map((pts) => ({ pts, closed: true }));
const rnd = (seed: number) => (k: number) => hash32(seed, k, 0x51) / 4294967296;
/** Centre and half thickness where two known neighbours meet. */
const joint = (a: number, b: number): { c: number; h: number } => {
  const r = rnd(hash32(Math.min(a, b), Math.max(a, b), 0x33));
  return { c: 0.32 + r(1) * 0.36, h: 0.14 + r(2) * 0.12 };
};

/** A lying body: an uneven band between two ends, tapering at free ends and running into a joint. */
function band(r: (k: number) => number, left: { c: number; h: number } | null, right: { c: number; h: number } | null, thick: number, steps: number, wander: number): Piece {
  const u0 = left ? 0 : 0.08 + r(1) * 0.24;
  const u1 = right ? 1 : 0.92 - r(2) * 0.24;
  const c0 = left ? left.c : 0.22 + r(3) * 0.56;
  const c1 = right ? right.c : 0.22 + r(4) * 0.56;
  // Thickest somewhere off the middle: nature does not centre its lenses.
  const peak = 0.25 + r(5) * 0.5;
  const top: Pt[] = [];
  const bottom: Pt[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const swell = t < peak ? t / peak : (1 - t) / (1 - peak);
    const body = Math.sqrt(Math.max(0, swell));
    const hEnd = t < peak ? (left?.h ?? 0.03) : (right?.h ?? 0.03);
    const h = hEnd + (thick - hEnd) * body;
    const inner = k > 0 && k < steps;
    const c = c0 + (c1 - c0) * t + (inner ? (r(10 + k) - 0.5) * wander : 0);
    const u = u0 + (u1 - u0) * (t + (inner ? ((r(30 + k) - 0.5) * 0.55) / steps : 0));
    top.push([u, c - h * (inner ? 0.65 + r(50 + k) * 0.7 : 1)]);
    bottom.push([u + (inner ? ((r(70 + k) - 0.5) * 0.5) / steps : 0), c + h * (inner ? 0.65 + r(90 + k) * 0.7 : 1)]);
  }
  const cracks: Pt[][] = [];
  // One bedding line along the body and a few short fractures across it.
  cracks.push(top.slice(1, -1).map(([u, v], k) => [u, v + (bottom[k + 1]![1] - v) * (0.42 + r(110 + k) * 0.2)] as Pt));
  for (let k = 2; k < steps - 1; k += 2) cracks.push([[top[k]![0], top[k]![1] + (bottom[k]![1] - top[k]![1]) * 0.12], [bottom[k]![0] + (r(130 + k) - 0.5) * 0.05, bottom[k]![1] - (bottom[k]![1] - top[k]![1]) * 0.3]]);
  // Pieces overlap by a hair at a joint, so no seam shows; the rim stays open there.
  const over = (q: Pt[]): Pt[] => q.map(([u, v], k) => [k === 0 && left ? u - 0.004 : k === steps && right ? u + 0.004 : u, v]);
  const [t, b] = [over(top), over(bottom)];
  const back = [...b].reverse();
  const rims = left && right ? [{ pts: t, closed: false }, { pts: b, closed: false }] : left ? [{ pts: [...t, ...back], closed: false }] : right ? [{ pts: [...[...t].reverse(), ...b], closed: false }] : [{ pts: [...t, ...back], closed: true }];
  return { parts: [[...t, ...back]], cracks, rims };
}

/** A loose angular fragment around a centre. */
function chunk(r: (k: number) => number, k0: number, cu: number, cv: number, ru: number, rv: number, sides = 6): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k < sides; k++) {
    const a = ((k + (r(k0 + k) - 0.5) * 0.7) / sides) * Math.PI * 2;
    const q = 0.62 + r(k0 + 20 + k) * 0.5;
    out.push([cu + Math.cos(a) * ru * q, cv + Math.sin(a) * rv * q]);
  }
  return out;
}

/** A thin limb from `a` to `b`, thick at the start, with a kink. */
function limb(r: (k: number) => number, k0: number, a: Pt, b: Pt, w0: number, w1: number): Pt[] {
  const kink: Pt = [a[0] + (b[0] - a[0]) * (0.4 + r(k0) * 0.25) + (r(k0 + 1) - 0.5) * 0.08, a[1] + (b[1] - a[1]) * (0.35 + r(k0 + 2) * 0.3)];
  // Widths along the ground: limbs are steep and run out in a point.
  return [[a[0] - w0, a[1]], [kink[0] - w0 * 0.55, kink[1]], [b[0] - w1, b[1]], [b[0] + w1 * 0.6, b[1] + (b[1] > a[1] ? -0.03 : 0.03)], [kink[0] + w0 * 0.7, kink[1] - 0.04], [a[0] + w0, a[1]]];
}

export function pieceShape(kind: VeinKind, seed: number, left: number | null = null, right: number | null = null): Piece {
  const r = rnd(seed);
  const l = left === null ? null : joint(left, seed);
  const q = right === null ? null : joint(seed, right);
  if (kind === 'lens') return band(r, l, q, 0.28 + r(6) * 0.13, 9, 0.12);
  if (kind === 'seam') {
    // A thin bed; often broken by a small fault, so it goes on a little higher or lower.
    const whole = band(r, l, q, 0.16 + r(6) * 0.08, 9, 0.08);
    if (l || q || r(7) < 0.4) return whole;
    const step = (r(8) < 0.5 ? -1 : 1) * (0.16 + r(9) * 0.14);
    const cut = 0.4 + r(140) * 0.2;
    const side = (from: number, to: number, dv: number, k: number): Pt[] => {
      const src = band(rnd(hash32(seed, k)), null, null, 0.15 + r(6) * 0.07, 4, 0.08);
      return src.parts[0]!.map(([u, v]) => [from + (u - 0.08) * ((to - from) / 0.84), v * 0.7 + 0.15 + dv] as Pt);
    };
    const parts = [side(0.06, cut + 0.03, -step / 2, 1), side(cut, 0.94, step / 2, 2)];
    return { parts, cracks: [], rims: closed(parts) };
  }
  if (kind === 'branch') {
    // A thin crooked trunk; one to three limbs leave its rim outward and slanting, each ending in a point.
    const trunk = band(r, l, q, 0.11 + r(6) * 0.05, 8, 0.2);
    const n = 1 + Math.floor(r(150) * 2.99);
    const rim = trunk.parts[0]!;
    const limbs: Pt[][] = [];
    for (let k = 0; k < n; k++) {
      const up = r(151 + k) < 0.45;
      const step = 2 + ((k * 3 + Math.floor(r(155) * 3)) % 6);
      const a = rim[up ? step : rim.length - 1 - step]!;
      const du = (r(180 + k) < 0.5 ? -1 : 1) * (0.1 + r(184 + k) * 0.2);
      const dv = 0.2 + r(190 + k) * 0.28;
      limbs.push(limb(r, 160 + k * 5, [a[0], a[1] + (up ? 0.05 : -0.05)], [Math.min(0.96, Math.max(0.04, a[0] + du)), Math.min(1, Math.max(0, a[1] + (up ? -dv : dv)))], 0.026 + r(200 + k) * 0.014, 0.004));
    }
    // The limbs' rims go under the trunk: only the trunk's own rim and bedding are drawn.
    return { parts: [rim, ...limbs], cracks: [trunk.cracks[0]!], rims: trunk.rims };
  }
  if (kind === 'dyke') {
    // Steep parallel sheets through the whole range, each a little out of line.
    const n = 1 + Math.floor(r(6) * 2.99);
    const lean = (r(7) - 0.5) * 0.5;
    const at = 0.5 - (n - 1) * 0.08 + (r(8) - 0.5) * 0.2;
    const parts = Array.from({ length: n }, (_, k) => limb(r, 160 + k * 5, [at + k * 0.17 - lean / 2, 0.04 + r(20 + k) * 0.22], [at + k * 0.17 + lean / 2 + (r(24 + k) - 0.5) * 0.08, 1 - r(28 + k) * 0.25], 0.03 + r(32 + k) * 0.022, 0.012));
    return { parts, cracks: [], rims: closed(parts) };
  }
  // Cluster: loose bodies of different size around a gathering point.
  const n = 3 + Math.floor(r(6) * 2.99);
  const parts = Array.from({ length: n }, (_, k) => chunk(r, 210 + k * 41, 0.5 + (r(20 + k) - 0.5) * 0.56, 0.5 + (r(30 + k) - 0.5) * 0.66, (k ? 0.045 : 0.09) + r(40 + k) * 0.05, (k ? 0.1 : 0.19) + r(46 + k) * 0.09));
  return { parts, cracks: [], rims: closed(parts) };
}

/** An unidentified signal: one ragged patch from tile and layer alone, whatever really lies there. */
export function signalShape(seed: number, strength: number): Pt[] {
  const r = rnd(seed);
  return chunk(r, 300, 0.42 + r(1) * 0.16, 0.5, 0.15 + strength * 0.05, 0.3 + strength * 0.06, 9);
}

/** Loose exposed rocks of an outcrop: positions along the tile and sizes (0-1), few and uneven. */
export function outcropStones(seed: number): { u: number; size: number; pts: Pt[] }[] {
  const r = rnd(hash32(seed, 0x77));
  const n = 2 + Math.floor(r(1) * 2.6);
  const at = 0.3 + r(2) * 0.4;
  return Array.from({ length: n }, (_, k) => ({ u: Math.min(0.92, Math.max(0.08, at + (r(3 + k) - 0.5) * 0.34)), size: k ? 0.35 + r(10 + k) * 0.35 : 0.8 + r(9) * 0.2, pts: chunk(r, 400 + k * 41, 0, 0, 1, 0.62, 5 + (k % 2)) }));
}
