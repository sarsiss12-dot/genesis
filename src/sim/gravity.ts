/**
 * UZAY-ARAÇ-1 D (DEC-0133): the gravity wells of a system for patched conics. APPROXIMATION: a craft is pulled by one body at a
 * time, the innermost whose sphere of influence it is in; outside all of them by the star(s) at the barycentre. The bodies themselves move on their analytic orbits (orbit.ts).
 *
 * ASTEROİT-1 (DEC-0141): an asteroid holds only what comes to it on purpose: its sphere is a few hundred kilometres wide and
 * would be crossed within minutes. Such wells (`small`) stand apart from the others and are entered by a craft whose mission
 * leads there; nobody falls into one by chance, and two hundred of them cost a craft on its way nothing.
 *
 * The frame of a craft is `unit.bodyId`; changing it adds the place and speed of the body, so nothing jumps.
 */
import { relativeOrbitPosition, relativeOrbitVelocity, type Vec2 } from './orbit';
import { bodyGm } from './physics';
import type { FlightEnvironment } from './spaceflight';
import type { Body, Id } from './types';

const SUN_GM = 1.32712440018e11; // km^3 s^-2, as in worldgen

export interface Well {
  id: Id;
  body: Body;
  gm: number;
  /** Radius of the sphere of influence (km); Infinity for the star frame. */
  soiKm: number;
  /** Nearest the well (with its sphere) comes to what it turns round, and farthest. */
  innerKm: number;
  outerKm: number;
  /** Fastest it moves on its orbit (km/s). */
  fastKms: number;
  up: Well | null;
  down: Well[];
  /** Asteroids that turn round this body. */
  small: Well[];
  /** Gravity and the ground for whoever flies here (no air: that is the craft's environment). */
  env: FlightEnvironment;
}
export interface Wells {
  root: Well;
  by: Map<Id, Well>;
}

/** x^(2/5) by Newton on y^5 = x²: the same bits everywhere. */
export function pow25(x: number): number {
  if (!(x > 0)) return 0;
  let y = x < 1 ? 1 : x;
  for (let k = 0; k < 200; k++) {
    const y2 = y * y;
    const next = y - (y - (x * x) / (y2 * y2)) / 5;
    if (Math.abs(next - y) <= 1e-15 * y) return next;
    y = next;
  }
  return y;
}

function build(bodies: readonly Body[]): Wells {
  const stars = bodies.filter((b) => b.kind === 'star');
  const inner = stars.slice(0, 2);
  const first = stars[0]!;
  const gm = SUN_GM * Math.max(1, inner.length);
  const surfaceKm = Math.max(...inner.map((s) => s.radiusKm + (s.orbit?.radiusKm ?? 0)));
  const root: Well = { id: first.id, body: first, gm, soiKm: Infinity, innerKm: 0, outerKm: 0, fastKms: 0, up: null, down: [], small: [], env: Object.freeze({ gm, surfaceKm, atmosphereTopKm: surfaceKm }) };
  const by = new Map<Id, Well>([[first.id, root]]);
  for (const b of bodies) {
    if (b.kind === 'star' || !b.orbit) continue;
    const up = b.orbit.parentId === null ? root : by.get(b.orbit.parentId);
    if (!up) continue;
    const own = bodyGm(b);
    const e = b.orbit.eccentricity ?? 0;
    const soiKm = b.orbit.radiusKm * (1 - e) * pow25(own / up.gm);
    // A sphere hardly larger than the body itself holds no orbit.
    if (soiKm < 1.5 * b.radiusKm) continue;
    const near = b.orbit.radiusKm * (1 - e);
    const w: Well = {
      id: b.id, body: b, gm: own, soiKm, innerKm: near - soiKm, outerKm: b.orbit.radiusKm * (1 + e) + soiKm,
      fastKms: Math.sqrt(up.gm * (2 / near - 1 / b.orbit.radiusKm)), up, down: [], small: [],
      env: Object.freeze({ gm: own, surfaceKm: b.radiusKm, atmosphereTopKm: b.radiusKm + b.atmosphereKm }),
    };
    (b.kind === 'asteroid' ? up.small : up.down).push(w);
    by.set(b.id, w);
  }
  return { root, by };
}

const CACHE = new WeakMap<readonly Body[], Wells>();
/** The wells of a system; with `known`, only those a state has measured (what it does not know it cannot reckon with). */
const PARTS = new WeakMap<readonly Body[], Map<string, Wells>>();
export function wellsOf(bodies: readonly Body[], known?: (b: Body) => boolean): Wells {
  if (known) {
    const some = bodies.filter((b) => b.kind === 'star' || known(b));
    if (some.length !== bodies.length) {
      // Wells are told apart by identity: the same knowledge must give the same ones.
      let parts = PARTS.get(bodies);
      if (!parts) PARTS.set(bodies, (parts = new Map()));
      const key = some.map((b) => b.id).join();
      let p = parts.get(key);
      if (!p) {
        if (parts.size >= 8) parts.clear();
        parts.set(key, (p = build(some)));
      }
      return p;
    }
  }
  let w = CACHE.get(bodies);
  if (!w) CACHE.set(bodies, (w = build(bodies)));
  return w;
}

export interface Motion {
  position: Vec2;
  velocity: Vec2;
}
/** Where a well is and how it moves, seen from what it turns round. */
export const wellMotion = (w: Well, t: number): Motion => ({ position: relativeOrbitPosition(w.body.orbit!, t), velocity: relativeOrbitVelocity(w.body.orbit!, t) });
const plus = (a: Vec2, b: Vec2, k: number): Vec2 => ({ x: a.x + k * b.x, y: a.y + k * b.y });
export const outOf = (w: Well, m: Motion, t: number): Motion => {
  const o = wellMotion(w, t);
  return { position: plus(m.position, o.position, 1), velocity: plus(m.velocity, o.velocity, 1) };
};
export const into = (w: Well, m: Motion, t: number): Motion => {
  const o = wellMotion(w, t);
  return { position: plus(m.position, o.position, -1), velocity: plus(m.velocity, o.velocity, -1) };
};

/**
 * The well a craft belongs to at time `t` after moving in `w`: leaving needs to be outside and going out, entering inside and
 * coming in, so a craft at the edge never flickers between two.
 */
export function settleFrame(w: Well, m: Motion, t: number, skip?: Id, aim?: Id): { well: Well; motion: Motion } | null {
  const r2 = m.position.x * m.position.x + m.position.y * m.position.y;
  if (w.up && r2 > w.soiKm * w.soiKm && m.position.x * m.velocity.x + m.position.y * m.velocity.y > 0) return { well: w.up, motion: outOf(w, m, t) };
  for (const c of w.down) {
    if (c.id === skip || r2 < c.innerKm * c.innerKm || r2 > c.outerKm * c.outerKm) continue;
    const p = into(c, m, t);
    const d2 = p.position.x * p.position.x + p.position.y * p.position.y;
    if (d2 < c.soiKm * c.soiKm && p.position.x * p.velocity.x + p.position.y * p.velocity.y < 0) return { well: c, motion: p };
  }
  const c = aim === undefined || aim === skip ? undefined : smallWell(w, aim);
  if (c) {
    const p = into(c, m, t);
    if (p.position.x * p.position.x + p.position.y * p.position.y < 0.9 * c.soiKm * c.soiKm) return { well: c, motion: p };
  }
  return null;
}
/** The asteroid a mission is meant for, if it turns round the body the craft is at. */
export function smallWell(w: Well, id: Id): Well | undefined {
  return w.small.find((c) => c.id === id);
}
/** The ways down from the star to a well, itself last. */
export function chain(w: Well): Well[] {
  const out: Well[] = [];
  for (let x: Well | null = w; x; x = x.up) out.unshift(x);
  return out;
}
