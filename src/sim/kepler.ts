/**
 * UZAY-ARAÇ-1: closed-form two-body motion (universal variables) for a craft that only falls. APPROXIMATION: one point mass.
 * Only + - * / and sqrt are used, so every machine reads the same bits. Units: km, km/s, km³/s², s.
 */
import type { Vec2 } from './orbit';

export interface Motion {
  position: Vec2;
  velocity: Vec2;
}

/** Stumpff functions c2 and c3 of z, by series near zero and quarter steps back up. */
export function stumpff(z: number): [number, number] {
  let n = 0;
  let x = z;
  while (Math.abs(x) > 0.1) {
    x /= 4;
    n++;
  }
  let c2 = (1 - (x / 12) * (1 - (x / 30) * (1 - (x / 56) * (1 - (x / 90) * (1 - (x / 132) * (1 - x / 182)))))) / 2;
  let c3 = (1 - (x / 20) * (1 - (x / 42) * (1 - (x / 72) * (1 - (x / 110) * (1 - (x / 156) * (1 - x / 210)))))) / 6;
  for (; n > 0; n--) {
    const c1 = 1 - x * c3;
    const c0 = 1 - x * c2;
    c3 = (c2 + c0 * c3) / 4;
    c2 = (c1 * c1) / 2;
    x *= 4;
  }
  return [c2, c3];
}

/** Where a falling craft is after dt seconds (either sign); null outside the numerical domain. */
export function coast(position: Vec2, velocity: Vec2, gm: number, dt: number): Motion | null {
  const r0 = Math.sqrt(position.x * position.x + position.y * position.y);
  if (!(r0 > 0 && gm > 0) || !Number.isFinite(dt)) return null;
  if (dt === 0) return { position, velocity };
  const root = Math.sqrt(gm);
  const v2 = velocity.x * velocity.x + velocity.y * velocity.y;
  const u = (position.x * velocity.x + position.y * velocity.y) / root;
  const alpha = 2 / r0 - v2 / gm;
  let left = dt;
  if (alpha > 0) {
    // Whole turns bring it back to the same place.
    const period = 6.283185307179586 / (alpha * Math.sqrt(alpha) * root);
    if (Math.abs(left) > period) left -= Math.trunc(left / period) * period;
  }
  const goal = root * left;
  const sign = goal < 0 ? -1 : 1;
  // Time as a function of the universal anomaly rises everywhere (its slope is the radius): bracket, then Newton inside it.
  let c2 = 0.5;
  let c3 = 1 / 6;
  let r = r0;
  const at = (x: number): number => {
    const x2 = x * x;
    const z = alpha * x2;
    [c2, c3] = stumpff(z);
    r = x2 * c2 + u * x * (1 - z * c3) + r0 * (1 - z * c2);
    return x2 * x * c3 + u * x2 * c2 + r0 * x * (1 - z * c3) - goal;
  };
  let lo = 0;
  let hi = (sign * Math.abs(goal)) / r0;
  for (let k = 0; sign * at(hi) < 0; k++) {
    if (k > 200) return null;
    lo = hi;
    hi *= 2;
  }
  let x = hi;
  let f = at(x);
  let best = x;
  let least = Math.abs(f);
  for (let k = 0; k < 60 && f !== 0; k++) {
    if (sign * f > 0) hi = x;
    else lo = x;
    const by = f / r;
    let next = x - by;
    if (!(sign * next > sign * lo && sign * next < sign * hi)) {
      // KOLONİ-1.1: found already, and only the rounding of the time points out of the bracket: halving it would leave the place again.
      if (Math.abs(by) <= 1e-11 * Math.abs(x)) break;
      next = (lo + hi) / 2;
    }
    const step = Math.abs(next - x);
    x = next;
    f = at(x);
    if (Math.abs(f) < least) {
      least = Math.abs(f);
      best = x;
    }
    if (step <= 1e-15 * Math.abs(x)) break;
  }
  if (x !== best) at((x = best));
  const x2 = x * x;
  const z = alpha * x2;
  const s = 1 - z * c3;
  const F = 1 - (x2 * c2) / r0;
  const G = left - (x2 * x * c3) / root;
  const p = { x: F * position.x + G * velocity.x, y: F * position.y + G * velocity.y };
  const dF = (-root * x * s) / (r * r0);
  const dG = 1 - (x2 * c2) / r;
  const v = { x: dF * position.x + dG * velocity.x, y: dF * position.y + dG * velocity.y };
  return Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(v.x) && Number.isFinite(v.y) ? { position: p, velocity: v } : null;
}

/** Nearest point of the whole conic to its focus (km). */
export function nearest(position: Vec2, velocity: Vec2, gm: number): number {
  const r = Math.sqrt(position.x * position.x + position.y * position.y);
  const h = position.x * velocity.y - position.y * velocity.x;
  const energy = (velocity.x * velocity.x + velocity.y * velocity.y) / 2 - gm / r;
  const e = Math.sqrt(Math.max(0, 1 + (2 * energy * h * h) / (gm * gm)));
  return (h * h) / (gm * (1 + e));
}
