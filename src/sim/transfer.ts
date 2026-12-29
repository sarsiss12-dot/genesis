/**
 * UZAY-ARAÇ-1 D (DEC-0134): works a mission out: from where a craft flies now to an orbit round another body or a landing on a
 * chosen sector. A first guess comes from Lambert's problem and impulsive burns; then the real flight (mission.ts, finite
 * burns, wells) is flown in advance and corrected until it arrives. A plan that does not arrive in that flight is no plan.
 *
 * Nothing of a body is used but what `wells` holds; the caller gives the wells of the bodies its state has measured.
 */
import { TICK_SECONDS } from './constants';
import { atan2Turns, TAU, turnDiff } from './dmath';
import { gripIssue, isSmall } from './approach';
import { chain, wellMotion, type Motion, type Well } from './gravity';
import { coast, nearest, stumpff } from './kepler';
import { sectorOf } from './coords';
import { brakeN, brakeRate, fallMs, groundKm, pullLimit, restPlace, STAND_SLOPE, touchLimit } from './landing';
import { burnVector, flyUntil, wellEnvironment, type FlightNode, type Fly, type Goal } from './mission';
import { engineOf } from './orbitManeuver';
import { rotationAt, type Vec2 } from './orbit';
import { bodyGm } from './physics';
import { craftEnvironment } from './probeFlight';
import { availableDeltaV, flightOrbit, type Spaceflight } from './spaceflight';
import { terrainAt } from './terrainQuery';
import type { Body, Id } from './types';

const DAY = 86_400;
/** Farthest a departure is looked for (s), and what is left between ordering and the first burn. */
const MAX_WAIT_S = 1100 * DAY;
const LEAD_S = 5 * TICK_SECONDS;

const size = (v: Vec2): number => Math.sqrt(v.x * v.x + v.y * v.y);
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
const minus = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });

export interface Plan {
  ok: true;
  nodes: FlightNode[];
  goal: Goal;
  /** Where the craft is when it is over, and how it stands. */
  end: Fly;
  usedKg: number;
  dvKms: number;
  /** Seconds from now to the end, and the wait for the first burn. */
  totalS: number;
  waitS: number;
  /** Legs flown, for the list on the screen. */
  legs: Leg[];
  /** The propellant reached for a long ellipse only, not for the height that was asked. */
  wide?: true;
}
export interface Leg {
  kind: 'leave' | 'capture' | 'orbit' | 'descend' | 'meet' | 'entry';
  at: Id;
  t: number;
  dvKms: number;
}
export type PlanResult = Plan | { ok: false; reason: string };
export type Style = 'economic' | 'fast';

/** Orbit height a craft parks at when none is named. */
export const parkingKm = (b: Body): number => isSmall(b) ? Math.max(0.5, Math.round(6 * b.radiusKm) / 10) : Math.round(Math.max(b.atmosphereKm > 0 ? b.atmosphereKm + 80 : 0, 40, b.radiusKm * 0.06));

/**
 * Lambert's problem for less than one turn by universal variables: speeds at both ends of the conic from r1 to r2 in `dt`.
 * `way` 1: counter-clockwise.
 */
export function lambert(r1: Vec2, r2: Vec2, dt: number, gm: number, way: 1 | -1): { v1: Vec2; v2: Vec2 } | null {
  const a = size(r1);
  const b = size(r2);
  const cos = dot(r1, r2) / (a * b);
  const sin = (way * cross(r1, r2)) / (a * b); // > 0: under half a turn
  if (1 - cos < 1e-9 || Math.abs(sin) < 1e-9) return null;
  const A = sin * Math.sqrt((a * b) / (1 - cos));
  const root = Math.sqrt(gm);
  const time = (z: number): { t: number; y: number; c2: number } => {
    const [c2, c3] = stumpff(z);
    const y = a + b + (A * (z * c3 - 1)) / Math.sqrt(c2);
    if (y < 0) return { t: -1, y, c2 };
    const x = Math.sqrt(y / c2);
    return { t: (x * x * x * c3 + A * Math.sqrt(y)) / root, y, c2 };
  };
  let lo = -200;
  let hi = 39.4;
  if (time(hi).t < dt) return null;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (time(mid).t < dt) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-12 * Math.max(1, Math.abs(hi))) break;
  }
  const { y } = time(hi);
  if (!(y > 0)) return null;
  const f = 1 - y / a;
  const g = A * Math.sqrt(y / gm);
  const dg = 1 - y / b;
  if (!(Math.abs(g) > 0)) return null;
  return { v1: { x: (r2.x - f * r1.x) / g, y: (r2.y - f * r1.y) / g }, v2: { x: (dg * r2.x - r1.x) / g, y: (dg * r2.y - r1.y) / g } };
}

/** Seconds the engine needs for a speed change at this mass. */
function burnS(s: Spaceflight, dvKms: number): number {
  const { exhaustKms, flow } = engineOf(s);
  const m = s.dryKg + s.fuelKg;
  // m (1 - exp(-dv/ve)) without exp: the rocket equation turned round by halving.
  let lo = 0;
  let hi = m;
  for (let k = 0; k < 50; k++) {
    const mid = (lo + hi) / 2;
    if (availableDeltaV(m - mid, mid, exhaustKms) < dvKms) lo = mid;
    else hi = mid;
  }
  return hi / flow;
}
const dvOf = (s: Spaceflight): number => availableDeltaV(s.dryKg, s.fuelKg, engineOf(s).exhaustKms);

/** A craft with burns ahead (numbered from 1): what the executor flies. */
const armed = (f: Fly, nodes: Omit<FlightNode, 'id'>[], goal?: Goal): Fly => {
  const s: Spaceflight = { ...f.s, mission: { nodes: nodes.map((n, i) => ({ ...n, id: i + 1 })), tick: 0, fuelKg: f.s.fuelKg, nextId: nodes.length + 1, etaS: 0, ...(goal ? { goal } : {}) } };
  return { ...f, s };
};
const bare = (f: Fly): Fly => {
  const s = { ...f.s };
  delete s.mission;
  return { ...f, s };
};
type Draft = Omit<FlightNode, 'id'>;
/** Ground a way down through the air may end on besides the one asked for (missionOrders.ts). */
export type Down = null | 'any' | ReadonlySet<number>;

class Planner {
  constructor(readonly bodies: readonly Body[]) {}

  /** Flies burns in advance to a moment or stop; the mission's own end does not stop it. */
  fly(f: Fly, nodes: Draft[], until: number, stop?: (x: Fly) => boolean, skip?: Id): Fly | null {
    let x: Fly | null = armed(f, nodes);
    const o = { bodies: this.bodies, ...(stop ? { stop } : {}), ...(skip !== undefined ? { skip } : {}) };
    x = flyUntil(x, until, o);
    // The mission is over once its last burn is: it coasts on.
    if (x && x.t < until && !x.s.impact && !stop?.(x)) x = flyUntil(bare(x), until, o);
    return x && bare(x);
  }

  // ------------------------------------------------------------ guesses

  /** Best departures for a flight between two moving points round one well. */
  windows(w: Well, from: (t: number) => Motion | null, to: Well, start: number, span: number, steps: number, leave: (v: Vec2, m: Motion) => number, arriveKm: number, style: Style, budget: number, top = arriveKm): { t1: number; t2: number; v1: Vec2; v2: Vec2; cost: number }[] {
    const out: { t1: number; t2: number; v1: Vec2; v2: Vec2; cost: number }[] = [];
    const m0 = from(start);
    if (!m0) return out;
    const way = cross(m0.position, m0.velocity) < 0 ? -1 : 1;
    const a = (size(m0.position) + to.body.orbit!.radiusKm) / 2;
    const half = (TAU / 2) * Math.sqrt((a * a * a) / w.gm);
    const look = (t1: number, tof: number) => {
      const at = from(t1);
      if (!at) return;
      const goal = wellMotion(to, t1 + tof);
      for (const dir of [way] as (1 | -1)[]) {
        const l = lambert(at.position, goal.position, tof, w.gm, dir);
        if (!l || (nearest(at.position, l.v1, w.gm) < w.env.atmosphereTopKm + 20 && passes(at.position, l.v1, goal.position, l.v2))) continue;
        const vinf = size(minus(l.v2, goal.velocity));
        const rp = arriveKm;
        const stop = Math.sqrt(vinf * vinf + (2 * to.gm) / rp) - Math.sqrt(to.gm * (2 / rp - 2 / (rp + top)));
        out.push({ t1, t2: t1 + tof, v1: l.v1, v2: l.v2, cost: leave(l.v1, at) + stop });
      }
    };
    const shares = [0.3, 0.4, 0.5, 0.6, 0.68, 0.76, 0.84, 0.92, 0.97, 1.03, 1.1, 1.2];
    for (let k = 0; k < steps; k++) for (const x of shares) look(start + (span * k) / steps, half * x);
    const rank = (x: { t2: number; cost: number }) => (style === 'fast' ? (x.cost < 0.92 * budget ? x.t2 : Infinity) : x.cost);
    out.sort((p, q) => rank(p) - rank(q) || p.t1 - q.t1);
    // Finer round the best few.
    const best = out.slice(0, 3);
    for (const b of best) {
      let [t1, tof, dt, df] = [b.t1, b.t2 - b.t1, span / steps / 2, half * 0.04];
      let low = rank(b);
      for (let r = 0; r < 14; r++) {
        const n = out.length;
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (t1 + i * dt >= start) look(t1 + i * dt, tof + j * df);
        const found = out.slice(n).sort((p, q) => rank(p) - rank(q))[0];
        if (found && rank(found) < low) [t1, tof, low] = [found.t1, found.t2 - found.t1, rank(found)];
        else [dt, df] = [dt / 2, df / 2];
      }
    }
    out.sort((p, q) => rank(p) - rank(q) || p.t1 - q.t1);
    return out.filter((x) => rank(x) < Infinity);
  }

  // ------------------------------------------------------------ legs

  /**
   * One or two burn figures moved until a flight ends where it should: Newton on two unknowns with measured slopes.
   */
  solve2(x0: [number, number], step: [number, number], miss: (x: [number, number]) => Vec2 | null, good: number, limit: [number, number]): [number, number] | null {
    let x = x0;
    let e = miss(x);
    for (let k = 0; k < 14 && e; k++) {
      if (size(e) < good) return x;
      const a = miss([x[0] + step[0], x[1]]);
      const b = miss([x[0], x[1] + step[1]]);
      if (!a || !b) return null;
      const [j11, j21, j12, j22] = [(a.x - e.x) / step[0], (a.y - e.y) / step[0], (b.x - e.x) / step[1], (b.y - e.y) / step[1]];
      const det = j11 * j22 - j12 * j21;
      if (!(Math.abs(det) > 0)) return null;
      const d: [number, number] = [-(e.x * j22 - e.y * j12) / det, -(e.y * j11 - e.x * j21) / det];
      let scale = Math.min(1, limit[0] / Math.max(1e-300, Math.abs(d[0])), limit[1] / Math.max(1e-300, Math.abs(d[1])));
      let next: Vec2 | null = null;
      for (let h = 0; h < 6; h++) {
        const y: [number, number] = [x[0] + scale * d[0], x[1] + scale * d[1]];
        next = miss(y);
        if (next && size(next) < size(e)) {
          x = y;
          break;
        }
        next = null;
        scale /= 3;
      }
      if (!next) return size(e) < 200 * good ? x : null;
      e = next;
    }
    return e && size(e) < 200 * good ? x : null;
  }

  /** Time of the lowest point ahead on this conic (s from now), or null when it is behind and never comes again. */
  toLowest(s: Spaceflight, gm: number): number | null {
    const vr = dot(s.position, s.velocity);
    const o = flightOrbit(s, gm)!;
    const rate = (t: number) => {
      const m = coast(s.position, s.velocity, gm, t);
      return m ? dot(m.position, m.velocity) : NaN;
    };
    let hi: number;
    let lo = 0;
    if (o.periodS !== null) {
      hi = o.periodS;
      if (vr >= 0) {
        // Up first: the top lies before half the period.
        lo = o.periodS * 0.5;
        if (o.eccentricity < 1e-4) return 0;
        while (rate(lo) > 0 && lo < o.periodS) lo += o.periodS * 0.02;
      } else hi = o.periodS * 0.5;
    } else {
      if (vr >= 0) return null;
      hi = 60;
      while (rate(hi) < 0) hi *= 2;
    }
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (rate(mid) < 0) lo = mid;
      else hi = mid;
    }
    return hi;
  }

  /** Burn at the lowest point ahead that leaves an orbit from there up to `top` (km from the centre; absent: a round one). */
  round(f: Fly, top?: number): { node: Draft; end: Fly } | null {
    const dt = this.toLowest(f.s, f.well.gm);
    if (dt === null) return null;
    const m = coast(f.s.position, f.s.velocity, f.well.gm, dt);
    if (!m) return null;
    const r = size(m.position);
    const keep = (p: number) => Math.sqrt(f.well.gm * (2 / p - 2 / (p + Math.max(p, top ?? 0))));
    const dv = size(m.velocity) - keep(r);
    if (dv > dvOf(f.s)) return null;
    const long = burnS(f.s, dv);
    const t = Math.max(f.t, f.t + dt - long / 2);
    const node = (x: [number, number]): Draft => ({ t, along: x[0], out: x[1], at: f.well.id });
    const until = t + long + 2 * TICK_SECONDS;
    const x = this.solve2([-dv, 0], [1e-4, 1e-4], (y) => {
      const e = this.fly(f, [node(y)], until);
      if (!e || e.s.impact || e.well !== f.well) return null;
      const p = size(e.s.position);
      const u = { x: e.s.position.x / p, y: e.s.position.y / p };
      const turn = cross(e.s.position, e.s.velocity) < 0 ? -1 : 1;
      return { x: dot(e.s.velocity, u), y: turn * cross(u, e.s.velocity) - keep(p) };
    }, 1e-5, [0.3, 0.3]);
    if (!x) return null;
    const end = this.fly(f, [node(x)], until);
    return end && !end.s.impact ? { node: node(x), end } : null;
  }

  /** Burn from a round orbit that leaves the well with the wanted speed far out; tried all round the orbit. */
  leave(f: Fly, about: number, wish: Vec2): { t: number; along: number }[] {
    const { gm, soiKm } = f.well;
    const o = flightOrbit(f.s, gm);
    if (!o?.periodS) return [];
    const r = size(f.s.position);
    const vinf2 = dot(wish, wish);
    const along = Math.sqrt(vinf2 + 2 * gm * (1 / r - 1 / soiKm)) - size(f.s.velocity);
    const first = f.t + LEAD_S + Math.max(0, Math.floor((about - f.t - LEAD_S) / o.periodS)) * o.periodS;
    const err = (t: number): number => {
      const m = coast(f.s.position, f.s.velocity, gm, t - f.t);
      if (!m) return 1;
      const d = burnVector(m, along, 0);
      const v = { x: m.velocity.x + d.x, y: m.velocity.y + d.y };
      // Out to the edge.
      let hi = 600;
      const at = (x: number) => coast(m.position, v, gm, x);
      for (let k = 0; k < 40 && size(at(hi)?.position ?? { x: soiKm, y: 0 }) < soiKm; k++) hi *= 1.6;
      const e = at(hi);
      return e ? turnDiff(atan2Turns(wish.y, wish.x), atan2Turns(e.velocity.y, e.velocity.x)) : 1;
    };
    // The direction turns once with the orbit: a guess, then the secant.
    const turn = o.direction < 0 ? -1 : 1;
    let t = first + (((err(first) * turn) % 1) + 1) % 1 * o.periodS;
    for (let k = 0; k < 6; k++) t += err(t) * turn * o.periodS;
    if (t < f.t + LEAD_S) t += o.periodS;
    const lead = burnS(f.s, Math.min(along, dvOf(f.s))) / 2;
    return [t, t + o.periodS].map((x) => ({ t: x - lead, along })).filter((x) => x.t >= f.t + TICK_SECONDS);
  }

  /**
   * KOLONİ-1.1: the way out for a heavy ship in two burns. An engine that burns for a quarter of the orbit loses a third of its work
   * to gravity; one that first lifts the far end of the orbit and burns again where it comes round close by loses a tenth of that.
   * The first burn takes half, the second is really flown and moved until the ship leaves its body as the way to the target wants it.
   */
  heave(f: Fly, d: { t: number; along: number }, over: Well, target: Well, t2: number, most: number): [Draft, Draft] | null {
    const { gm } = f.well;
    const o = flightOrbit(f.s, gm);
    if (!o?.periodS || o.eccentricity > 0.05) return null;
    const turn = o.direction < 0 ? -1 : 1;
    const r = size(f.s.position);
    const lift = d.along / 2;
    const v = size(f.s.velocity) + lift;
    const a = 1 / (2 / r - (v * v) / gm);
    if (!(a > 0) || 2 * a - r > 0.5 * f.well.soiKm) return null;
    // Each burn has its middle at the low point; the ellipse brings the ship back there after one turn.
    const lap = TAU * Math.sqrt((a * a * a) / gm);
    const mid = d.t + burnS(f.s, d.along) / 2;
    const b1 = burnS(f.s, lift);
    let t = mid - lap - b1 / 2;
    while (t < f.t + LEAD_S) t += o.periodS;
    // How long after the first burn begins the ship is really lowest again: read off its flight, which no formula for a kick gives.
    const up = this.fly(f, [{ t, along: lift, out: 0, at: f.well.id }], t + b1 + 2 * TICK_SECONDS);
    const turned = up && up.well === f.well && !up.s.burn ? flightOrbit(up.s, gm) : null;
    if (!up || !turned?.periodS) return null;
    const high = (x: number) => size(coast(up.s.position, up.s.velocity, gm, x)?.position ?? { x: 1e12, y: 0 });
    let [lo, hi] = [0.8 * turned.periodS, 1.1 * turned.periodS];
    for (let k = 0; k < 40; k++) {
      const [x, y] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3];
      if (high(x) < high(y)) hi = y;
      else lo = x;
    }
    const low = up.t - t + (lo + hi) / 2;
    let along = d.along - lift;
    const both = (): [Draft, Draft] => [{ t, along: lift, out: 0, at: f.well.id }, { t: t + low - burnS(up.s, along) / 2, along, out: 0, at: f.well.id }];
    for (let k = 0; k < 24; k++) {
      if (lift + along > most || t < f.t + TICK_SECONDS) return null;
      const n = both();
      const e = this.fly(f, n, t2, (y) => y.well === over);
      if (!e || e.well !== over || e.t > t2 - 3600) {
        along += 0.08;
        continue;
      }
      const l = lambert(e.s.position, wellMotion(target, t2).position, t2 - e.t, over.gm, cross(e.s.position, e.s.velocity) < 0 ? -1 : 1);
      if (!l) return null;
      const own = wellMotion(f.well, e.t).velocity;
      const want = minus(l.v1, own);
      const got = minus(e.s.velocity, own);
      if (size(minus(want, got)) < 2e-3) return n;
      along += Math.max(-0.2, Math.min(0.2, (dot(want, want) - dot(got, got)) / (2 * (v + along))));
      // Both burns go round the body together: the parking orbit is a circle.
      t += turnDiff(atan2Turns(want.y, want.x), atan2Turns(got.y, got.x)) * turn * o.periodS;
      if (t < f.t + LEAD_S) t += o.periodS;
    }
    return null;
  }

  /** Aims a flight that passes a moving body so that its lowest point there lies at `rp`, then brakes. */
  arrive(f: Fly, first: (x: [number, number]) => Draft | Draft[], x0: [number, number], step: [number, number], limit: [number, number], to: Well, t2: number, rp: number, wayIn: Vec2, top?: number): { nodes: Draft[]; end: Fly } | null {
    const vinf = size(wayIn);
    const side = { x: -wayIn.y / vinf, y: wayIn.x / vinf };
    let guess = x0;
    const aim = (b: number): [number, number] | null => {
      const x = this.solve2(guess, step, (y) => {
        const n = [first(y)].flat();
        if (n[0]!.t < f.t + TICK_SECONDS) return null;
        const e = this.fly(f, n, t2, undefined, to.id);
        if (!e || e.s.impact || e.well !== to.up) return null;
        const at = wellMotion(to, e.t).position;
        return { x: e.s.position.x - at.x - b * side.x, y: e.s.position.y - at.y - b * side.y };
      }, 0.5, limit);
      if (x) guess = x;
      return x;
    };
    const pass = (x: [number, number]): { f: Fly; q: number } | null => {
      const e = this.fly(f, [first(x)].flat(), t2 + 40 * DAY, (y) => y.well === to && y.s.burn === undefined);
      if (!e || e.well !== to) return null;
      return { f: e, q: (cross(e.s.position, e.s.velocity) < 0 ? -1 : 1) * nearest(e.s.position, e.s.velocity, to.gm) };
    };
    // Offset for the wanted lowest point: gravity bends the way in.
    const want = rp * Math.sqrt(1 + (2 * to.gm) / (rp * vinf * vinf));
    const spin = to.body.spin < 0 ? -1 : 1;
    for (const sign of [spin, -spin]) {
      guess = x0;
      let b = -sign * want;
      for (let k = 0; k < 7; k++) {
        const x = aim(b);
        if (!x) break;
        const p = pass(x);
        if (!p) {
          b *= 0.7;
          continue;
        }
        const low = Math.abs(p.q);
        if (Math.sign(p.q) === sign && Math.abs(low - rp) < Math.max(4, 0.01 * rp)) {
          const r = this.round(p.f, top);
          if (!r) break;
          return { nodes: [...[first(x)].flat(), r.node], end: r.end };
        }
        const o = flightOrbit(p.f.s, to.gm)!;
        const v2 = Math.max(1e-9, 2 * o.specificEnergy);
        // From lowest point to offset and back, both with the measured speed far out.
        const off = (q: number) => Math.sign(q) * Math.sqrt(q * q + (2 * to.gm * Math.abs(q)) / v2);
        b -= off(sign * rp) - off(p.q);
      }
    }
    return null;
  }
}
/** Days a flight to or from a small body is looked at beyond its reckoned time. */
const PATIENCE_S = 30 * DAY;

/**
 * ASTEROİT-1: the way to a small body from an orbit round a planet: one burn that leads past it, corrected until the flight
 * really meets it; from there the craft brakes and settles by its engine (approach.ts), which is flown to its end here.
 */
function meetSmall(P: Planner, f: Fly, target: Well, goal: Goal, style: Style): { nodes: Draft[]; end: Fly } | null {
  const over = target.up!;
  const here = f.well;
  const spendable = 0.98 * dvOf(f.s);
  const across = over !== here;
  const own = flightOrbit(f.s, here.gm);
  if (across && !own?.periodS) return null;
  const r0 = size(f.s.position);
  const v0 = size(f.s.velocity);
  const from = across ? (t: number) => wellMotion(here, t) : (t: number) => coast(f.s.position, f.s.velocity, over.gm, t - f.t);
  const mine = across ? here.body.orbit!.periodS : own!.periodS!;
  const lap = synodic(mine, target.body.orbit!.periodS) * 1.05;
  const span = Math.min(MAX_WAIT_S, across ? Math.max(0.6 * mine, Math.min(1.5 * mine, lap)) : Math.max(mine * 1.05, Math.min(3 * mine, lap)));
  const cost = (v: Vec2, m: Motion) => {
    const d = minus(v, m.velocity);
    return across ? Math.sqrt(dot(d, d) + (2 * here.gm) / r0) - v0 : size(d);
  };
  const rp = target.body.radiusKm + goal.altitudeKm;
  // A long burn climbs while it pushes: what that costs is made up for, or a slow way out would not get out at all.
  let loss = 0;
  const trim = (d: { t: number; along: number }): { t: number; along: number } => {
    const v = v0 + d.along;
    const want = (v * v) / 2 - here.gm / r0;
    for (let k = 0; k < 3; k++) {
      const n = { t: d.t, along: d.along + loss };
      const e = P.fly(f, [{ ...n, out: 0, at: here.id }], n.t + burnS(f.s, Math.min(n.along, dvOf(f.s))) + 2 * TICK_SECONDS);
      if (!e || e.s.impact || e.well !== here) break;
      loss += (want - (dot(e.s.velocity, e.s.velocity) / 2 - here.gm / size(e.s.position))) / v;
    }
    return { t: d.t, along: d.along + loss };
  };
  for (const w of distinct(P.windows(over, from, target, f.t + LEAD_S, span, 72, cost, rp, style, spendable), span / 60)) {
    if (w.cost > spendable) break;
    const t2 = Math.ceil(w.t2 / TICK_SECONDS) * TICK_SECONDS;
    const starts: { t: number; along: number; out: number }[] = [];
    if (across) {
      for (const pick of [0, 1]) {
        let wish = minus(w.v1, wellMotion(here, w.t1).velocity);
        const next = () => {
          const x = P.leave(f, w.t1, wish)[pick];
          return x && trim(x);
        };
        let d = next();
        for (let k = 0; k < 8 && d; k++) {
          const { t, along } = d;
          const e = P.fly(f, [{ t, along, out: 0, at: here.id }], t2, (y) => y.well === over);
          if (!e || e.well !== over || e.t > t2 - 3600) break;
          const l = lambert(e.s.position, wellMotion(target, t2).position, t2 - e.t, over.gm, cross(e.s.position, e.s.velocity) < 0 ? -1 : 1);
          if (!l) break;
          const off = minus(l.v1, e.s.velocity);
          if (size(off) < 1e-3) break;
          wish = { x: wish.x + off.x, y: wish.y + off.y };
          d = next();
        }
        if (d) starts.push({ ...d, out: 0 });
      }
    } else {
      const m = from(w.t1)!;
      const d = minus(w.v1, m.velocity);
      starts.push({ t: Math.max(f.t + TICK_SECONDS, w.t1 - burnS(f.s, size(d)) / 2), along: dot(d, burnVector(m, 1, 0)), out: dot(d, burnVector(m, 0, 1)) });
    }
    for (const n of starts) {
      const node = (x: [number, number]): Draft => ({ t: n.t, along: n.along + x[0], out: n.out + x[1], at: here.id });
      const x = P.solve2([0, 0], [1e-5, 1e-5], (y) => {
        const e = P.fly(f, [node(y)], t2);
        if (!e || e.s.impact || e.well !== over) return null;
        return minus(e.s.position, wellMotion(target, e.t).position);
      }, 0.5, [0.2, 0.2]);
      if (!x) continue;
      const end = flyUntil(armed(f, [node(x)], goal), t2 + PATIENCE_S, { bodies: P.bodies });
      if (arrived(end, target, goal)) return { nodes: [node(x)], end: bare(end!) };
    }
  }
  return null;
}
/** ASTEROİT-1: a way home that is down within this is taken first; of longer ones only a few are flown. */
const SOON_S = 8 * DAY;
const SLOW_TRIES = 4;
/** ASTEROİT-1.1: ways of weeks that are flown to their end in one search. Each costs as much as all short ones; a moon that spoils two spoils the next. */
const LONG_TRIES = 2;
/** Depths of the first pass that are tried, as shares of the air the craft bears easily. */
const SHARES = [1, 0.4, 2, 5] as const;
const arrived = (e: Fly | null, w: Well, goal: Goal): boolean => !!e && e.well === w && !e.s.impact && (goal.op === 'land' ? e.s.landed?.sector === goal.sector : !e.s.mission!.fault);

/**
 * ASTEROİT-1: home from a small body or a long ellipse straight into the air: one burn that lays the lowest point into the upper
 * air, chosen in time so that the ground that turns below brings the wanted sector there. Shield, air and parachute do the rest.
 * `down`: 'any' only asks whether it comes down slowly at all (the flight then ends hanging in the air); a set names other sectors
 * that do as well.
 */
function enter(P: Planner, f: Fly, to: Well, goal: Goal, down: Down): { ok: true; node: Draft; end: Fly; goal: Goal } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  const { body } = to;
  const why = groundIssue(f.s, body, goal.sector!);
  if (why) return no(why);
  const here = f.well;
  const spin = body.rotationPeriodS === 0 ? 0 : body.spin / body.rotationPeriodS;
  const turn = here === to ? (flightOrbit(f.s, here.gm)?.periodS ?? 0) : here.body.orbit!.periodS;
  const rate = (turn ? (cross(...posVel(here === to ? f.s : wellMotion(here, f.t))) < 0 ? -1 : 1) / turn : 0) - spin;
  const lap = Math.abs(1 / rate);
  // Where the burn is made and how fast the craft goes round the planet there.
  const state = (t: number): Motion | null => {
    if (here === to) return coast(f.s.position, f.s.velocity, to.gm, t - f.t);
    const m = coast(f.s.position, f.s.velocity, here.gm, t - f.t);
    const w = wellMotion(here, t);
    return m && { position: { x: m.position.x + w.position.x, y: m.position.y + w.position.y }, velocity: { x: m.velocity.x + w.velocity.x, y: m.velocity.y + w.velocity.y } };
  };
  const shot = (t: number, low: number): Draft | null => {
    const m = state(t);
    if (!m) return null;
    const r = size(m.position);
    const u = { x: m.position.x / r, y: m.position.y / r };
    const way = cross(m.position, m.velocity) < 0 ? -1 : 1;
    const side = { x: -u.y * way, y: u.x * way };
    const vr = dot(m.velocity, u);
    // The sideways speed that leads down to `low` with the outward speed it has.
    const vt = Math.sqrt(Math.max(0, (vr * vr + 2 * to.gm * (1 / low - 1 / r)) / ((r * r) / (low * low) - 1)));
    const d = minus({ x: vr * u.x + vt * side.x, y: vr * u.y + vt * side.y }, m.velocity);
    const mine = coast(f.s.position, f.s.velocity, here.gm, t - f.t)!;
    return { t: t - burnS(f.s, Math.min(size(d), dvOf(f.s))) / 2, along: dot(d, burnVector(mine, 1, 0)), out: dot(d, burnVector(mine, 0, 1)), at: here.id };
  };
  const airKm = to.env.atmosphereTopKm - body.radiusKm;
  let worst = `${body.name} hava girişi yolu bulunamadı`;
  const cheap = dvOf(f.s);
  const env = wellEnvironment(to, f.s);
  // Depth of the first pass: air so thin that the pull stays well under what the craft bears; the rest of the speed goes in later passes.
  const fast2 = (2 * to.gm) / body.radiusKm;
  const thin = (0.7 * pullLimit(f.s.kit) * (f.s.dryKg + 0.3 * f.s.fuelKg)) / (1e6 * fast2 * 8 * (f.s.kit?.areaM2 ?? 2));
  const depth = (rho: number): number => {
    let [lo, hi] = [0, airKm];
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2;
      if ((env.drag?.densityAt(mid) ?? 0) > rho) lo = mid;
      else hi = mid;
    }
    return hi;
  };
  const first = f.t + LEAD_S + 120;
  /** Slower than sound against the air that turns with the ground, and deep in it. */
  const hangs = (y: Fly): boolean => {
    const { x, y: z } = y.s.position;
    if (size(y.s.position) > body.radiusKm + 0.4 * airKm) return false;
    const w = TAU * spin;
    return size(minus(y.s.velocity, { x: -w * z, y: w * x })) < 0.25;
  };
  const top = here === to ? (P.toLowest(f.s, to.gm) ?? 0) + turn / 2 : 0;
  // A moon can bend the way into weeks of grazing the air: a way that is down soon is looked for first, a long one only where none is.
  let slow = 0;
  let long = 0;
  type Try = { e: Fly; node: Draft; angle: number | null } | 'slow' | null;
  /** Flown ways by depth, patience and moment: in thin air the depths that are tried come out as one and the same. */
  const flown = new Map<string, { r: Try; why: string | null }>();
  const again = new Map<string, Fly | null>();
  for (const [patience, share] of [...SHARES.map((x) => [SOON_S, x] as const), ...SHARES.map((x) => [60 * DAY, x] as const)]) {
    if (patience > SOON_S && (!slow || slow > SLOW_TRIES || long >= LONG_TRIES)) break;
    const low = body.radiusKm + depth(share * thin);
    /** Lowest point corrected on the real flight, then the whole way down. */
    const way = (t: number): Try => {
      let n = shot(t, low);
      const len = n && Math.sqrt(n.along ** 2 + n.out ** 2);
      if (!n || !len || n.t < f.t + TICK_SECONDS || len > cheap) {
        if (len && len > cheap) short = `dönüş yanması için itici yetmiyor (${len.toFixed(2)} km/s gerekir, ${cheap.toFixed(2)} var)`;
        return null;
      }
      const lowest = (x: Draft): number | null => {
        const e = P.fly(f, [x], x.t + 60 * DAY, (y) => y.well === to && !y.s.burn && y.t > x.t + 300);
        return e && !e.s.impact && e.well === to ? nearest(e.s.position, e.s.velocity, to.gm) : null;
      };
      for (let k = 0; k < 8; k++) {
        const q = lowest(n);
        if (q === null) return null;
        // The drag of the first pass decides where the last one ends: a hair in depth is a sector on the ground.
        if (Math.abs(q - low) < 1e-5 * airKm) break;
        const h = 1e-4 / len;
        const scaled = (x: number): Draft => ({ ...n!, along: n!.along * x, out: n!.out * x });
        const b = lowest(scaled(1 + h));
        if (b === null || b === q) return null;
        n = scaled(1 + Math.max(-0.1, Math.min(0.1, ((low - q) * h) / (b - q))));
      }
      const set = armed(f, [n], goal);
      const until = n.t + patience;
      // Once it hangs in the air it comes down where it is over: the slow fall is flown only where that is the place.
      const hung = flyUntil(set, until, { bodies: P.bodies, stop: (y) => y.well === to && hangs(y) });
      if (!hung) return null;
      if (hung.t > n.t + SOON_S) long++;
      if (hung.t >= until && !hung.s.impact && !hung.s.landed) return 'slow';
      const over = atan2Turns(hung.s.position.y, hung.s.position.x) - rotationAt(body, hung.t);
      if (!hung.s.impact && !hung.s.landed && (down === 'any' || Math.abs(turnDiff(goal.angle!, over)) > 1.2 / body.sectors.length)) return { e: hung, node: n, angle: over };
      const e = hung.s.impact || hung.s.landed ? hung : flyUntil(hung, until, { bodies: P.bodies });
      if (!e) return null;
      if (e.t >= until && !e.s.impact && !e.s.landed) return 'slow';
      // Down gently, but on ground it cannot stand on: the way is good, only the place is not.
      const r = size(e.s.position);
      const w = TAU * spin * r;
      const gentle = e.s.impact && size(minus(e.s.velocity, { x: (-w * e.s.position.y) / r, y: (w * e.s.position.x) / r })) < 0.03;
      return { e, node: n, angle: e.s.landed ? e.s.landed.angle : gentle ? atan2Turns(e.s.position.y, e.s.position.x) - rotationAt(body, e.t) : null };
    };
    let short: string | null = null;
    const fly = (t: number): Try => {
      const key = `${low}:${patience}:${t}`;
      let had = flown.get(key);
      if (!had) {
        short = null;
        const r = way(t);
        flown.set(key, (had = { r, why: short }));
      }
      if (had.why) worst = had.why;
      return had.r;
    };
    let t = here === to ? f.t + top : first;
    let lapNo = 0;
    // Moments tried and how far from the place they came down: a pair on either side of it closes in.
    let before: { t: number; off: number } | null = null;
    let other: { t: number; off: number } | null = null;
    for (let k = 0; k < 10; k++) {
      if (patience > SOON_S && long >= LONG_TRIES) break;
      const r = fly(t);
      if (r === 'slow') {
        worst = 'dönüş yolu haftalarca havaya girip çıkıyor';
        if (++slow > SLOW_TRIES && patience > SOON_S) break;
        t += here === to ? turn : 0.09 * lap;
        before = other = null;
        continue;
      }
      if (r && (down === 'any' ? r.angle !== null && !r.e.s.impact : r.e.s.landed?.sector === goal.sector)) return { ok: true, node: r.node, end: bare(r.e), goal };
      const nearby = r?.angle != null && down && down !== 'any' ? sectorOf(r.angle, body.sectors.length) : null;
      if (r && nearby !== null && (down as ReadonlySet<number>).has(nearby) && !groundIssue(f.s, body, nearby)) {
        // Not where it was aimed, but on ground that does as well: flown again with that as its goal.
        const g: Goal = { ...goal, sector: nearby, angle: restPlace(body, nearby).angle };
        const key = `${low}:${t}:${nearby}`;
        let e = again.get(key);
        if (e === undefined) again.set(key, (e = flyUntil(armed(f, [r.node], g), r.node.t + 60 * DAY, { bodies: P.bodies })));
        if (e?.s.landed?.sector === nearby) return { ok: true, node: r.node, end: bare(e), goal: g };
      }
      if (r && r.angle !== null && r.e.s.impact && r.e.s.fuelKg < 1 && sectorOf(r.angle, body.sectors.length) === goal.sector && softKg(f.s, body, goal.sector!) < f.s.dryKg) return no(`${(f.s.dryKg / 1000).toFixed(1)} t ağırlık paraşüte çok: burada sert iner`);
      if (!r) {
        if (cheap < 0.05) break;
        t += here === to ? turn : 0.09 * lap;
        continue;
      }
      if (r.angle === null && here !== to && r.e.s.impact) {
        // A moon stood in the way, or bent it: at another hour it does not.
        worst = r.e.well !== to ? 'dönüş yolu bir uyduya çarpıyor' : f.s.kit?.shield ? 'hava girişi araç için çok sert' : 'hava girişinde yanar: ısı kalkanı gerekir';
        t += 0.09 * lap;
        before = other = null;
        continue;
      }
      if (r.angle === null) {
        worst = r.e.s.impact ? (f.s.kit?.shield ? 'hava girişi araç için çok sert' : 'hava girişinde yanar: ısı kalkanı gerekir') : 'iniş tamamlanmadı';
        break;
      }
      // Over good ground and still broken: it is the fall that is too hard, not the place.
      const mass = r.e.s.dryKg + r.e.s.fuelKg;
      const under = sectorOf(r.angle, body.sectors.length);
      const bears = r.e.s.impact && !groundIssue(f.s, body, under) ? softKg(f.s, body, under) : Infinity;
      worst = bears < mass ? `iniş çok sert: paraşüt ${(bears / 1000).toFixed(1)} t indirir, araç ${(mass / 1000).toFixed(1)} t` : 'hava girişi seçilen karoya düşmüyor: başka karo seçin';
      const off = turnDiff(goal.angle!, r.angle);
      if (here !== to) {
        const now = { t, off };
        if (before && Math.abs(off) < 0.25 && Math.abs(before.off) < 0.25 && Math.sign(off) !== Math.sign(before.off) && Math.abs(before.t - t) < 0.4 * lap) other = before;
        else if (other && Math.sign(off) === Math.sign(other.off)) other = before && Math.sign(before.off) !== Math.sign(off) ? before : null;
        before = now;
        if (other) t += (Math.min(0.9, Math.max(0.1, off / (off - other.off)))) * (other.t - t);
        else {
          t += off / rate;
          while (t < first) t += lap;
        }
      } else {
        // Later turns come down over other ground: the turn that brings the place nearest.
        let best = Infinity;
        let next = 0;
        for (let j = -lapNo; j < 60 - lapNo; j++) {
          const miss = Math.abs(turnDiff(off, -spin * turn * j));
          if (j !== 0 && miss < best) [best, next] = [miss, j];
        }
        t += next * turn;
        lapNo += next;
      }
    }
  }
  return no(worst);
}
const posVel = (m: Motion): [Vec2, Vec2] => [m.position, m.velocity];

const passes = (r1: Vec2, v1: Vec2, r2: Vec2, v2: Vec2): boolean => dot(r1, v1) < 0 && dot(r2, v2) > 0;

/** Legs of the way between two wells: up and across and down. */
export function route(from: Well, to: Well): { kind: 'up' | 'across' | 'down'; to: Well }[] {
  const a = chain(from);
  const b = chain(to);
  let k = 0;
  while (k < a.length && k < b.length && a[k] === b[k]) k++;
  const out: { kind: 'up' | 'across' | 'down'; to: Well }[] = [];
  // Up to just under the common well, then over to the other branch.
  for (let i = a.length - 1; i > k; i--) out.push({ kind: 'up', to: a[i - 1]! });
  if (k < a.length && k < b.length) out.push({ kind: 'across', to: b[k]! });
  else if (k < a.length) out.push({ kind: 'up', to: a[k - 1]! });
  for (let i = k < a.length ? k + 1 : k; i < b.length; i++) out.push({ kind: 'down', to: b[i]! });
  return out;
}

/** Far end of a long ellipse: well inside the sphere of influence, and under the nearest moon that could upset it. */
const longTop = (w: Well, rp: number): number => Math.max(rp, Math.min(0.35 * w.soiKm, 14 * w.body.radiusKm, ...w.down.map((m) => 0.85 * m.innerKm)));
const synodic = (a: number, b: number): number => 1 / Math.max(1e-30, Math.abs(1 / a - 1 / b));

/** Works a mission out for a coasting craft; `null` parts of the goal are filled in. */
export function planMission(f0: Fly, bodies: readonly Body[], to: Well, goal: Goal, style: Style = 'economic', down: Down = null): PlanResult {
  const no = (reason: string): PlanResult => ({ ok: false, reason });
  const P = new Planner(bodies);
  let f = bare(f0);
  const nodes: Draft[] = [];
  const legs: Leg[] = [];
  const budget0 = dvOf(f.s);
  let wide = false;
  const steps = route(f.well, to);
  const parked = (x: Fly) => {
    const o = flightOrbit(x.s, x.well.gm);
    return !!o && o.apoapsisKm !== null && o.apoapsisKm < 0.8 * x.well.soiKm && o.periapsisKm > x.well.env.atmosphereTopKm + 5;
  };
  const add = (list: Draft[], end: Fly, kinds: Leg['kind'][]) => {
    list.forEach((n, i) => {
      nodes.push(n);
      legs.push({ kind: kinds[i]!, at: n.at, t: n.t, dvKms: Math.sqrt(n.along * n.along + n.out * n.out) });
    });
    f = end;
  };
  const height = (w: Well): number => w.body.radiusKm + (w === to ? goal.altitudeKm : parkingKm(w.body));
  // ASTEROİT-1: already at a small body: all of it is flown by the engine, without a burn drawn beforehand.
  if (f.well === to && isSmall(to.body)) {
    const end = flyUntil(armed(f, [], goal), f.t + PATIENCE_S, { bodies });
    if (!arrived(end, to, goal)) return no(end?.s.impact ? 'yaklaşma yüzeye çok hızlı biter' : 'yaklaşma için itici yetmiyor ya da kıskaç tutunamıyor');
    return finish(f0, bare(end!), nodes, goal, [{ kind: goal.op === 'land' ? 'descend' : 'orbit', at: to.id, t: f.t, dvKms: 0 }]);
  }
  if (isSmall(to.body) && goal.op === 'land') {
    const issue = groundIssue(f.s, to.body, goal.sector!);
    if (issue) return no(issue);
  }
  // Down through the air of a planet: from an ellipse or a small body beside it there is no need of a round orbit first.
  const aero = goal.op === 'land' && !!f.s.kit?.shield && to.env.atmosphereTopKm > to.env.surfaceKm;
  if (aero && ((f.well.up === to && isSmall(f.well.body)) || (f.well === to && !isRound(f)))) {
    let e = enter(P, f, to, goal, down);
    // KOLONİ-1.1: still coming in from outside: braked onto a long ellipse first, under the nearest moon, as a way from home would have been.
    if (!e.ok && f.well === to && !parked(f) && nearest(f.s.position, f.s.velocity, to.gm) > to.env.atmosphereTopKm + 5) {
      const r = P.round(f, longTop(to, height(to)));
      const next = r && parked(r.end) ? enter(P, r.end, to, goal, down) : null;
      if (r && next?.ok) {
        add([r.node], r.end, ['capture']);
        e = next;
      }
    }
    if (!e.ok) return no(e.reason);
    add([e.node], e.end, ['entry']);
    return finish(f0, e.end, nodes, e.goal, legs);
  }
  if (f.well.up && !isSmall(f.well.body) && !parked(f)) {
    // Passing by, or on a wild ellipse: first a round orbit at its lowest point.
    const r = nearest(f.s.position, f.s.velocity, f.well.gm) > f.well.env.atmosphereTopKm + 5 ? P.round(f) : null;
    if (!r || !parked(r.end)) return no('araç şu an güvenli bir yörüngede değil; önce en alçak noktasında yavaşlatılamıyor');
    add([r.node], r.end, ['capture']);
  }
  for (const leg of steps) {
    const here = f.well;
    let done: { nodes: Draft[]; end: Fly } | null = null;
    // Where the way goes on to a moon, or the propellant does not reach for a round orbit, the braking stops at a long ellipse.
    if (isSmall(leg.to.body)) {
      done = meetSmall(P, f, leg.to, leg.to === to ? goal : { body: leg.to.id, op: 'orbit', altitudeKm: parkingKm(leg.to.body) }, style);
      if (!done) return no(`${leg.to.body.name} ile buluşma için itici yetmiyor ya da uygun yol bulunamadı (kalan Δv ${dvOf(f.s).toFixed(1)} km/s)`);
      add(done.nodes, done.end, ['meet']);
      continue;
    }
    for (const long of steps.length > 1 && leg !== steps[steps.length - 1] ? [true] : aero ? [true] : [false, true]) {
    if (done) break;
    if (leg.kind === 'up') {
      const over = here.up!;
      if (over !== leg.to) return no('bu rota desteklenmiyor');
      if (!over.up) return no('yıldız çevresinde yörünge hedefi yok');
      const rp = height(over);
      const top = long ? longTop(over, rp) : rp;
      for (const wait of [0, 0.5, 1]) {
        const t1 = f.t + LEAD_S + wait * (flightOrbit(f.s, here.gm)!.periodS ?? 0);
        const m = wellMotion(here, t1);
        const a = size(m.position);
        const v = Math.sqrt(over.gm * (2 / a - 2 / (a + rp)));
        const k = v / size(m.velocity) - 1;
        const wish = { x: k * m.velocity.x, y: k * m.velocity.y };
        for (const d of P.leave(f, t1, wish)) {
          // One figure for one condition: the lowest point round the larger body.
          const low = (along: number): { q: number; e: Fly } | null => {
            const e = P.fly(f, [{ t: d.t, along, out: 0, at: here.id }], d.t + 60 * DAY, (y) => y.well === over);
            return e && e.well === over ? { q: nearest(e.s.position, e.s.velocity, over.gm), e } : null;
          };
          let [x, h] = [d.along, 1e-4];
          let at = low(x);
          for (let n = 0; n < 16 && at && Math.abs(at.q - rp) > Math.max(2, 0.004 * rp); n++) {
            const b = low(x + h);
            if (!b || b.q === at.q) break;
            const dx = Math.max(-0.08, Math.min(0.08, ((rp - at.q) * h) / (b.q - at.q)));
            let step = dx;
            let next = low(x + step);
            if (!next) next = low(x + (step = dx / 4));
            if (!next) break;
            x += step;
            at = next;
            h = Math.max(1e-6, Math.min(1e-4, Math.abs(dx) / 10));
          }
          if (!at || Math.abs(at.q - rp) > 0.05 * rp) continue;
          const r = P.round(at.e, top);
          if (!r) continue;
          done = { nodes: [{ t: d.t, along: x, out: 0, at: here.id }, r.node], end: r.end };
          break;
        }
        if (done) break;
      }
    } else {
      const over = leg.to.up!;
      const target = leg.to;
      const rp = height(target);
      const top = long ? longTop(target, rp) : rp;
      const spendable = 0.97 * dvOf(f.s);
      if (leg.kind === 'across') {
        const own = here.body.orbit!;
        const span = Math.min(MAX_WAIT_S, 1.02 * synodic(own.periodS, target.body.orbit!.periodS));
        const r0 = size(f.s.position);
        const v0 = size(f.s.velocity);
        const cost = (v: Vec2, m: Motion) => {
          const vi = minus(v, m.velocity);
          return Math.sqrt(dot(vi, vi) + (2 * here.gm) / r0) - v0;
        };
        const list = P.windows(over, (t) => wellMotion(here, t), target, f.t + LEAD_S, span, 72, cost, rp, style, spendable, top);
        const lap = flightOrbit(f.s, here.gm)?.periodS ?? 0;
        // A burn that takes more than a tenth of the orbit is flown in two.
        for (const w of distinct(list, span / 60).slice(0, 3)) {
          if (w.cost > spendable) break;
          const kick = P.leave(f, w.t1, minus(w.v1, wellMotion(here, w.t1).velocity))[1];
          if (!kick || !lap || burnS(f.s, kick.along) < 0.1 * lap) break;
          const t2 = Math.ceil(w.t2 / TICK_SECONDS) * TICK_SECONDS;
          const two = P.heave(f, kick, over, target, t2, spendable);
          if (!two) continue;
          done = P.arrive(f, (x) => [two[0], { ...two[1], along: two[1].along + x[0], out: x[1] }], [0, 0], [1e-5, 1e-5], [0.2, 0.2], target, t2, rp, minus(w.v2, wellMotion(target, w.t2).velocity), top);
          if (done) break;
        }
        for (const w of done ? [] : distinct(list, span / 60)) {
          if (w.cost > spendable) break;
          // The craft needs hours or days to the edge and comes out beside its body: the way from there is worked out anew
          // and the wanted speed far out corrected, a few times over.
          let wish = minus(w.v1, wellMotion(here, w.t1).velocity);
          const t2 = Math.ceil(w.t2 / TICK_SECONDS) * TICK_SECONDS;
          for (const pick of [0, 1]) {
            let d = P.leave(f, w.t1, wish)[pick];
            for (let k = 0; k < 6 && d; k++) {
              const { t, along } = d;
              const e = P.fly(f, [{ t, along, out: 0, at: here.id }], t2, (y) => y.well === over);
              if (!e || e.well !== over || e.t > t2 - 3600) break;
              const l = lambert(e.s.position, wellMotion(target, t2).position, t2 - e.t, over.gm, cross(e.s.position, e.s.velocity) < 0 ? -1 : 1);
              if (!l) break;
              const off = minus(l.v1, e.s.velocity);
              if (size(off) < 1e-3) break;
              wish = { x: wish.x + off.x, y: wish.y + off.y };
              d = P.leave(f, w.t1, wish)[pick];
            }
            if (!d) break;
            const { t, along } = d;
            done = P.arrive(f, (x) => ({ t, along: along + x[0], out: x[1], at: here.id }), [0, 0], [1e-5, 1e-5], [0.2, 0.2], target, t2, rp, minus(w.v2, wellMotion(target, w.t2).velocity), top);
            if (done) break;
          }
          if (done) break;
        }
      } else {
        const own = flightOrbit(f.s, over.gm);
        const period = own?.periodS ?? 0;
        const span = period ? Math.min(MAX_WAIT_S, Math.max(period * 1.05, Math.min(3 * period, synodic(period, target.body.orbit!.periodS) * 1.05))) : 30 * DAY;
        const at = (t: number) => coast(f.s.position, f.s.velocity, over.gm, t - f.t);
        const list = P.windows(over, at, target, f.t + LEAD_S, span, 72, (v, m) => size(minus(v, m.velocity)), rp, style, spendable, top);
        for (const w of distinct(list, span / 60)) {
          if (w.cost > spendable) break;
          const m = at(w.t1)!;
          const d = minus(w.v1, m.velocity);
          const lead = burnS(f.s, size(d)) / 2;
          const t = Math.max(f.t + TICK_SECONDS, w.t1 - lead);
          const u = burnVector(m, 1, 0);
          const o = burnVector(m, 0, 1);
          done = P.arrive(f, (x) => ({ t, along: dot(d, u) + x[0], out: dot(d, o) + x[1], at: over.id }), [0, 0], [1e-5, 1e-5], [0.3, 0.3], target, Math.ceil(w.t2 / TICK_SECONDS) * TICK_SECONDS, rp, minus(w.v2, wellMotion(target, w.t2).velocity), top);
          if (done) break;
        }
      }
    }
    }
    if (!done) {
      const need = budget0 - dvOf(f.s);
      return no(`${leg.to.body.name} için itici yetmiyor ya da uygun yol bulunamadı (kalan Δv ${dvOf(f.s).toFixed(1)} km/s${need > 0.01 ? `, yol boyunca ${need.toFixed(1)} km/s harcanır` : ''})`);
    }
    add(done.nodes, done.end, done.nodes.length > 2 ? ['leave', 'leave', 'capture'] : ['leave', 'capture']);
    wide = flightOrbit(f.s, f.well.gm)!.eccentricity > 0.05;
  }
  if (isSmall(to.body)) return finish(f0, f, nodes, goal, legs);
  // At the body: the wanted height, or down to the ground.
  if (goal.op === 'orbit') {
    const r = size(f.s.position);
    const want = to.body.radiusKm + goal.altitudeKm;
    if (!wide && Math.abs(r - want) > Math.max(25, 0.02 * want)) {
      const h = hohmann(P, f, want);
      if (!h) return no('hedef irtifaya geçiş için itici yetmiyor');
      add(h.nodes, h.end, ['orbit', 'orbit']);
    }
    if (!nodes.length) return no('araç zaten bu yörüngede');
    return { ...finish(f0, f, nodes, goal, legs), ...(wide ? { wide: true as const } : {}) };
  }
  if (aero && !isRound(f)) {
    const e = enter(P, f, to, goal, down);
    if (!e.ok) return no(e.reason);
    add([e.node], e.end, ['entry']);
    return finish(f0, e.end, nodes, e.goal, legs);
  }
  if (flightOrbit(f.s, f.well.gm)!.eccentricity > 0.05) {
    const r = P.round(f);
    if (!r) return no(`${to.body.name} çevresinde uzun bir elips yörüngeye kadar yetiyor; iniş için gereken alçak yörüngeye itici kalmıyor`);
    add([r.node], r.end, ['orbit']);
  }
  const d = descend(P, f, goal);
  if (!d.ok) return no(d.reason);
  add([d.node], d.end, ['descend']);
  return finish(f0, d.end, nodes, goal, legs);
}
const isRound = (f: Fly): boolean => (flightOrbit(f.s, f.well.gm)?.eccentricity ?? 1) <= 0.05;
const distinct = <T extends { t1: number }>(list: T[], gap: number): T[] => {
  const out: T[] = [];
  for (const x of list) if (!out.some((y) => Math.abs(y.t1 - x.t1) < gap)) if (out.push(x) >= 5) break;
  return out;
};
function finish(f0: Fly, end: Fly, nodes: Draft[], goal: Goal, legs: Leg[]): Plan {
  const usedKg = f0.s.fuelKg - end.s.fuelKg;
  return { ok: true, nodes: nodes.map((n, i) => ({ ...n, id: i + 1 })), goal, end, usedKg, dvKms: availableDeltaV(end.s.dryKg + end.s.fuelKg, usedKg, engineOf(f0.s).exhaustKms), totalS: end.t - f0.t, waitS: (nodes[0]?.t ?? f0.t) - f0.t, legs };
}

/** Two burns between round orbits of one body. */
function hohmann(P: Planner, f: Fly, want: number): { nodes: Draft[]; end: Fly } | null {
  const gm = f.well.gm;
  const r = size(f.s.position);
  const dv = Math.sqrt(gm * (2 / r - 2 / (r + want))) - size(f.s.velocity);
  if (Math.abs(dv) > dvOf(f.s)) return null;
  const t = f.t + LEAD_S;
  const far = (e: Fly) => {
    const o = flightOrbit(e.s, gm)!;
    return want > r ? (o.apoapsisKm ?? Infinity) : o.periapsisKm;
  };
  let along = dv;
  let e: Fly | null = null;
  for (let k = 0; k < 8; k++) {
    const long = burnS(f.s, Math.abs(along));
    e = P.fly(f, [{ t, along, out: 0, at: f.well.id }], t + long + 2 * TICK_SECONDS);
    if (!e || e.s.impact) return null;
    const miss = far(e) - want;
    if (Math.abs(miss) < 0.5) break;
    const b = P.fly(f, [{ t, along: along + 1e-5, out: 0, at: f.well.id }], t + long + 2 * TICK_SECONDS);
    if (!b) return null;
    const slope = (far(b) - far(e)) / 1e-5;
    if (!(Math.abs(slope) > 0)) return null;
    along -= miss / slope;
  }
  if (!e) return null;
  const first: Draft = { t, along, out: 0, at: f.well.id };
  if (want < r) {
    const c = P.round(e);
    return c && { nodes: [first, c.node], end: c.end };
  }
  // The top of the ellipse: turned round, it is a lowest point for the same solver.
  const o = flightOrbit(e.s, gm)!;
  const low = P.toLowest(e.s, gm)!;
  let wait = low - o.periodS! / 2;
  if (wait < 0) wait += o.periodS!;
  const m = coast(e.s.position, e.s.velocity, gm, wait)!;
  const add = Math.sqrt(gm / size(m.position)) - size(m.velocity);
  if (add > dvOf(e.s)) return null;
  const long = burnS(e.s, add);
  const at = Math.max(e.t, e.t + wait - long / 2);
  const start = e;
  const until = at + long + 2 * TICK_SECONDS;
  const node = (x: [number, number]): Draft => ({ t: at, along: x[0], out: x[1], at: f.well.id });
  const x = P.solve2([add, 0], [1e-4, 1e-4], (y) => {
    const q = P.fly(start, [node(y)], until);
    if (!q) return null;
    const p = size(q.s.position);
    const u = { x: q.s.position.x / p, y: q.s.position.y / p };
    return { x: dot(q.s.velocity, u), y: Math.abs(cross(u, q.s.velocity)) - Math.sqrt(gm / p) };
  }, 1e-5, [0.3, 0.3]);
  const end = x && P.fly(start, [node(x)], until);
  return end ? { nodes: [first, node(x)], end } : null;
}

/** Why a craft cannot come down on a place at all: hardware, ground, air. Null: it can be tried. */
export function groundIssue(s: Spaceflight, body: Body, sector: number): string | null {
  if (body.surfaceKind !== 'rocky' || !body.sectors.length) return 'bu gövdenin inilecek katı yüzeyi yok';
  const place = restPlace(body, sector);
  const kit = s.kit;
  if (!kit) return 'ilk sondanın iniş donanımı yok';
  const mass = s.dryKg + s.fuelKg;
  if (isSmall(body)) return gripIssue(kit, mass, body, place.slope);
  if (!touchLimit(kit, mass, place.liquid)) return place.liquid ? 'hedef sıvı: iniş dubası ya da yüzme kesesi gerekir' : kit.legsKg ? `iniş ayakları ${(kit.legsKg / 1000).toFixed(0)} t taşır, araç ${(mass / 1000).toFixed(0)} t` : 'katı zemin için iniş ayağı ya da darbeye dayanıklı kapsül gerekir';
  if (place.slope > STAND_SLOPE) return `zemin çok dik (%${Math.round(place.slope * 100)}): başka karo seçin`;
  return null;
}

/** ASTEROİT-1: kilograms with which a craft with empty tanks still comes down softly under its parachute in a sector (Infinity: no parachute world). */
export function softKg(s: Pick<Spaceflight, 'kit'>, body: Body, sector: number): number {
  const kit = s.kit;
  const rho = kit?.chuteM2 ? (craftEnvironment(body, s).drag?.densityAt(groundKm(body, restPlace(body, sector).angle)) ?? 0) : 0;
  if (!kit || !(rho > 0)) return Infinity;
  const { liquid } = restPlace(body, sector);
  const bears = liquid ? Infinity : kit.legsKg;
  const v = 0.97 * touchLimit(kit, Math.min(bears, 1), liquid);
  const g = (1000 * bodyGm(body)) / (body.radiusKm * body.radiusKm);
  return Math.min(bears, (v * v * rho * (kit.areaM2 + kit.chuteM2)) / (2 * g));
}

function descend(P: Planner, f: Fly, goal: Goal): { ok: true; node: Draft; end: Fly } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  const { body, gm } = f.well;
  const s = f.s;
  const why = groundIssue(s, body, goal.sector!);
  if (why) return no(why);
  const env = wellEnvironment(f.well, s);
  const kit = s.kit;
  const ground = groundKm(body, goal.angle!);
  const g = (1000 * gm) / (body.radiusKm * body.radiusKm);
  const mass = s.dryKg + s.fuelKg;
  const rho = env.drag?.densityAt(ground) ?? 0;
  const airy = fallMs(kit, mass, g, rho) < 400;
  const most = Math.min(brakeN(s) / mass, 0.98 * pullLimit(kit)) / 1000;
  const liquid = terrainAt(body, goal.angle!).liquid;
  const engine = most * 1000 > 1.25 * g;
  if (airy ? !engine && fallMs(kit, mass, g, rho) > touchLimit(kit, mass, liquid) : !engine)
    return no(airy ? 'paraşüt küçük ve motor zayıf: yere çok hızlı çarpar; daha büyük paraşüt veya daha güçlü motor gerekir' : `${rho > 0 ? 'hava çok ince, ' : 'hava yok, paraşüt açılmaz; '}motorun itkisi bu yerçekimini yenmiyor (${(most * 1000).toFixed(1)} / ${(1.25 * g).toFixed(1)} m/s²)`);
  const o = flightOrbit(s, gm)!;
  const r = size(s.position);
  const dir = o.direction < 0 ? -1 : 1;
  const spin = body.rotationPeriodS === 0 ? 0 : body.spin / body.rotationPeriodS;
  const n = dir / o.periodS!;
  // Without air: down to a low pass, braking begins well before the target. With air: into its upper part.
  const lows = airy ? [0.8, 0.65, 0.5, 0.35, 0.2, 0.05].map((x) => body.radiusKm + x * body.atmosphereKm) : [16, 24, 12, 34].map((x) => body.radiusKm + Math.max(ground, 0) + x);
  let worst = 'iniş yolu bulunamadı';
  for (const low of lows) {
    if (low >= r - 5) continue;
    const vp = Math.sqrt(gm * (2 / low - 2 / (low + r)));
    const dv = Math.sqrt(gm * (2 / r - 2 / (low + r))) - Math.sqrt(gm / r);
    if (-dv > dvOf(s)) return no('yörüngeden çıkmaya itici yetmiyor');
    const a = (r + low) / 2;
    const fall = (TAU / 2) * Math.sqrt((a * a * a) / gm);
    const over = Math.max(0.1, vp - dir * spin * TAU * low);
    const brakeKm = airy ? 0 : (over * over) / (2 * brakeRate(most, (0.5 * g) / 1000, over));
    // Direction of the target at touchdown = that of the burn + half a turn + the braking way.
    const place = (t: number): number => {
      const m = coast(s.position, s.velocity, gm, t - f.t)!;
      const land = t + fall + (airy ? 400 : (2 * brakeKm) / over);
      return turnDiff(goal.angle! + rotationAt(body, land), atan2Turns(m.position.y, m.position.x) + dir * (0.5 + brakeKm / (TAU * low)));
    };
    const rate = n - spin;
    let t = f.t + LEAD_S;
    const wait = place(t) / rate;
    const lap = 1 / Math.abs(rate);
    t += ((wait % lap) + lap) % lap;
    for (let k = 0; k < 4; k++) t += place(t) / rate;
    while (t < f.t + LEAD_S) t += lap;
    for (let k = 0; k < 7; k++) {
      const node: Draft = { t, along: dv, out: 0, at: f.well.id };
      const e = flyUntil(armed(f, [node], goal), t + 6 * o.periodS! + 6 * 3600, { bodies: P.bodies });
      if (!e) break;
      if (e.s.landed) {
        if (e.s.landed.sector === goal.sector) return { ok: true, node, end: bare(e) };
        t += turnDiff(goal.angle!, e.s.landed.angle) / rate;
        if (t < f.t + TICK_SECONDS) t += lap;
        worst = 'iniş yolu seçilen karoya düşmüyor';
        continue;
      }
      worst = e.s.impact ? (airy && !kit?.shield ? 'hava girişinde yanar: ısı kalkanı gerekir' : e.s.fuelKg < 1 ? 'iniş yakıtı yetmiyor' : 'araç yere çok hızlı çarpar') : 'iniş tamamlanmadı';
      // Off by a little: a different place on the way may still do; else a different depth.
      if (airy && e.s.impact && e.s.fuelKg >= 1 && k < 2) {
        const back = atan2Turns(e.s.position.y, e.s.position.x) - rotationAt(body, e.t);
        const miss = turnDiff(goal.angle!, back);
        if (Math.abs(miss) > 0.6 / body.sectors.length) {
          t += miss / rate;
          if (t < f.t + TICK_SECONDS) t += lap;
          continue;
        }
      }
      break;
    }
  }
  return no(worst);
}

