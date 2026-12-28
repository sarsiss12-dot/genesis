/**
 * UZAY-ARAÇ-1.1 C (YERSEC-02/03): which part of the ground of another body an instrument sees. Every tile is asked for by
 * itself, from the place the instrument stands at: it must be turned towards it, stand above its horizon, out of the star's
 * glare, with no body in between, be large enough at that slant for the instrument, and lit (radar and the infrared bring or
 * need no light). A body whose middle is in sight is therefore never seen whole, and at the edge of the view only a part is.
 * The same rules serve any instrument with a place and a horizon (or none: a craft). Simulation coordinates only.
 */
import { sectorCenter } from './coords';
import { cosTurns, sinTurns } from './dmath';
import { rotationAt } from './orbit';
import type { Body, Id } from './types';

type Point = { x: number; y: number };
/** Not in line of sight at all. */
export const UNSEEN = 255;
/** Slant (sine) under which a tile at the rim is not told apart from the next, and height under which the air swallows it. */
const LIMB = 0.17;
export const LIT = 1;
export const GLARE = 2;
/** The star has to stand a little over the horizon of a tile for its ground to show. */
const DUSK = 0.05;
export const HORIZON = 0.17;

/** Integer floor(log2(x)) + 1 for x >= 1 (bit length): engine-independent. */
export const bits = (x: number) => (x < 1 ? 1 : 32 - Math.clz32(Math.min(0x7fffffff, Math.floor(x))));

export interface Face {
  /** Per tile: how hard it is to resolve (bits of distance / foreshortened radius), or UNSEEN. */
  hard: Uint8Array;
  /** Per tile: LIT by the star, lost in its GLARE (both can hold). */
  light: Uint8Array;
  /** Tiles in line of sight. */
  n: number;
}
export interface Eye {
  body: Body;
  /** Tile the instrument stands on (null: from the middle, no horizon). */
  sector: number | null;
}
/** Outward directions of the tiles of a body, kept for the hour: many instruments look at the same body. */
const turned = new WeakMap<Body, { t: number; xy: Float64Array }>();
function outward(b: Body, t: number): Float64Array {
  const n = b.sectors.length;
  const old = turned.get(b);
  if (old && old.t === t && old.xy.length === 2 * n) return old.xy;
  const spin = rotationAt(b, t);
  const xy = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    const a = sectorCenter(i, n) + spin;
    xy[2 * i] = cosTurns(a);
    xy[2 * i + 1] = sinTurns(a);
  }
  turned.set(b, { t, xy });
  return xy;
}
/** `glare`: cosine to the star within which light is lost there. */
export function faceOf(pos: ReadonlyMap<Id, Point>, eye: Eye, to: Body, star: Body | undefined, blockers: readonly Body[], t: number, glare: number): Face {
  const n = to.sectors.length;
  const hard = new Uint8Array(n).fill(UNSEEN);
  const light = new Uint8Array(n);
  const face: Face = { hard, light, n: 0 };
  const c = pos.get(eye.body.id)!;
  const m = pos.get(to.id)!;
  let ox = c.x;
  let oy = c.y;
  let ux = 0;
  let uy = 0;
  if (eye.sector !== null) {
    const a = sectorCenter(eye.sector, eye.body.sectors.length) + rotationAt(eye.body, t);
    ux = cosTurns(a);
    uy = sinTurns(a);
    ox += ux * eye.body.radiusKm;
    oy += uy * eye.body.radiusKm;
  }
  const s = star && pos.get(star.id)!;
  let lx = 0;
  let ly = 0;
  let gx = 0;
  let gy = 0;
  if (s) {
    const ld = Math.sqrt((s.x - m.x) * (s.x - m.x) + (s.y - m.y) * (s.y - m.y));
    lx = (s.x - m.x) / ld;
    ly = (s.y - m.y) / ld;
    const gd = Math.sqrt((s.x - ox) * (s.x - ox) + (s.y - oy) * (s.y - oy));
    gx = (s.x - ox) / gd;
    gy = (s.y - oy) / gd;
  }
  // Only bodies that come near the line can stand in it.
  const mx = m.x - ox;
  const my = m.y - oy;
  const md = Math.sqrt(mx * mx + my * my);
  if (!(md > to.radiusKm)) return face;
  // Wholly under the horizon: no tile of it can stand higher than its disc does.
  if (eye.sector !== null && mx * ux + my * uy + to.radiusKm <= HORIZON * (md - to.radiusKm)) return face;
  const near = blockers.filter((q) => {
    if (q.id === eye.body.id || q.id === to.id) return false;
    const p = pos.get(q.id)!;
    const px = p.x - ox;
    const py = p.y - oy;
    const along = (px * mx + py * my) / md;
    return along > -q.radiusKm && along < md + q.radiusKm && Math.abs(px * my - py * mx) / md < q.radiusKm + to.radiusKm;
  });
  const out = outward(to, t);
  for (let i = 0; i < n; i++) {
    const nx = out[2 * i]!;
    const ny = out[2 * i + 1]!;
    const px = m.x + nx * to.radiusKm - ox;
    const py = m.y + ny * to.radiusKm - oy;
    const d = Math.sqrt(px * px + py * py);
    const slant = -(nx * px + ny * py) / d;
    if (slant <= LIMB) continue;
    if (eye.sector !== null && (px * ux + py * uy) / d <= HORIZON) continue;
    if (
      near.some((q) => {
        const p = pos.get(q.id)!;
        const qx = p.x - ox;
        const qy = p.y - oy;
        const along = (qx * px + qy * py) / d;
        return along > 0 && along < d && Math.abs(qx * py - qy * px) / d < q.radiusKm;
      })
    )
      continue;
    hard[i] = bits(d / (Math.max(1, to.radiusKm) * slant));
    face.n++;
    light[i] = (!s || nx * lx + ny * ly > DUSK ? LIT : 0) | (s && (px * gx + py * gy) / d > glare ? GLARE : 0);
  }
  return face;
}
