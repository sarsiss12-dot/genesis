/**
 * UZAY-ARAÇ-1 D: where a craft far from a body is drawn. The map squeezes distances (moons on even rings, planets by the root of
 * their distance), so the way of a craft is squeezed the same: along rising steps through the rings, and near a smaller body it
 * slides over to that body's own scale. A way that is smooth in space stays smooth on the screen.
 */
import { wellsOf, type Well } from '../sim/gravity';
import { relativeOrbitPosition, type Vec2 } from '../sim/orbit';
import type { Body, Id } from '../sim/types';
import { bodyOffset, systemDistance, visualOrbitDistance, visualRadius } from './scale';

/** From this many radii out the steps through the rings begin (below it the orbit band of the body). */
export const NEAR_RADII = 3;
const NEAR_VISUAL = 1.7;
const size = (v: Vec2): number => Math.hypot(v.x, v.y);

interface Rings {
  /** Distance (km) and its place on the map (view units), rising. */
  steps: [number, number][];
  rank: Map<Id, number>;
}
const RINGS = new WeakMap<Well, Rings>();
function ringsOf(w: Well): Rings {
  let r = RINGS.get(w);
  if (r) return r;
  const vr = visualRadius(w.body);
  const moons = [...w.down].sort((a, b) => a.body.orbit!.radiusKm - b.body.orbit!.radiusKm);
  const rank = new Map(moons.map((m, i) => [m.id, i] as const));
  const steps: [number, number][] = [[NEAR_RADII * w.body.radiusKm, NEAR_VISUAL * vr]];
  const add = (km: number, v: number) => {
    const last = steps[steps.length - 1]!;
    if (km > last[0] * 1.001 && v > last[1]) steps.push([km, v]);
  };
  moons.forEach((m, i) => add(m.body.orbit!.radiusKm, visualOrbitDistance(vr, i)));
  add(w.soiKm, w.body.kind === 'moon' ? 2.6 * vr : visualOrbitDistance(vr, moons.length));
  RINGS.set(w, (r = { steps, rank }));
  return r;
}
/** Distance on the map (view units) of a distance (km) from a body, beyond its orbit band. */
export function farRadius(w: Well, km: number): number {
  if (!w.up) return systemDistance(km);
  const { steps } = ringsOf(w);
  let i = 0;
  while (i < steps.length - 2 && km > steps[i + 1]![0]) i++;
  const a = steps[i]!;
  const b = steps[i + 1];
  if (!b) return (a[1] * km) / a[0];
  const k = Math.log(km / a[0]) / Math.log(b[0] / a[0]);
  return a[1] + (b[1] - a[1]) * k;
}
const offsetOf = (c: Well, t: number): Vec2 => (c.up!.up ? bodyOffset(c.body, t, visualRadius(c.up!.body), ringsOf(c.up!).rank.get(c.id) ?? 0) : bodyOffset(c.body, t, 0, 0));

/** Where a point of the well is drawn, from the middle of the well's body; `near` draws the orbit band close to the ground. */
export function localPlace(w: Well, p: Vec2, t: number, near: (angle: number, altitudeKm: number) => number): Vec2 {
  const r = size(p) || 1;
  const v = w.up && r < NEAR_RADII * w.body.radiusKm ? near(Math.atan2(p.y, p.x) / (2 * Math.PI), r - w.body.radiusKm) : farRadius(w, r);
  let x = (p.x / r) * v;
  let y = (p.y / r) * v;
  for (const c of w.down) {
    const m = relativeOrbitPosition(c.body.orbit!, t);
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 3 * c.soiKm) continue;
    const k = Math.min(1, (3 * c.soiKm - d) / (2 * c.soiKm));
    const s = k * k * (3 - 2 * k);
    const o = offsetOf(c, t);
    const cv = d > c.soiKm ? (farRadius(c, c.soiKm) * d) / c.soiKm : farRadius(c, Math.max(d, NEAR_RADII * c.body.radiusKm));
    x += s * (o.x + (dx / d) * cv - x);
    y += s * (o.y + (dy / d) * cv - y);
  }
  return { x, y };
}

/** The middle of a well's body seen from the well `root` above it (or the same), at time t. */
export function wellPlace(w: Well, root: Well, t: number): Vec2 {
  let x = 0;
  let y = 0;
  for (let c: Well | null = w; c && c !== root; c = c.up) {
    const o = offsetOf(c, t);
    x += o.x;
    y += o.y;
  }
  return { x, y };
}
export const wellFor = (bodies: readonly Body[], id: Id): Well | undefined => wellsOf(bodies).by.get(id);
