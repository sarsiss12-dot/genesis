/**
 * UZAY-ARAÇ-1 D (DEC-0134): the one executor of every plan, drawn by hand or worked out: an ordered list of burns at moments in
 * game time, flown minute by minute through the gravity wells. `flyUntil` is the same flight looked at in advance: it calls the
 * very same minute and only leaps over stretches in which nothing can happen, so what is shown is what will be flown.
 */
import { TICK_SECONDS } from './constants';
import { meanW, stepLife, withPower } from './craft';
import { approachMinute, approachOver, isSmall, untilBrake } from './approach';
import { settleFrame, smallWell, type Well, type Wells } from './gravity';
import { coast, nearest } from './kepler';
import { landMinute, type Landed, type Landing } from './landing';
import { startForDeltaV } from './orbitManeuver';
import { relativeOrbitPosition, type Vec2 } from './orbit';
import { craftEnvironment } from './probeFlight';
import { availableDeltaV, batteryOf, drainW, flightOrbit, SAFE_SHARE, stepFlight, type FlightEnvironment, type FlightResult, type Spaceflight } from './spaceflight';
import type { Body, Id } from './types';

/** One burn: when (game seconds), how much along the way it flies and away from the body (km/s), and in whose well it was meant. */
export interface FlightNode {
  id: number;
  t: number;
  along: number;
  out: number;
  at: Id;
}
export interface Goal {
  body: Id;
  op: 'orbit' | 'land';
  altitudeKm: number;
  /** Sector and body-fixed direction it is to come down at. */
  sector?: number;
  angle?: number;
}
export interface Mission {
  nodes: FlightNode[];
  goal?: Goal;
  /** When it was ordered and with how much propellant; the next free node number; when it should be over (game seconds). */
  tick: number;
  fuelKg: number;
  nextId: number;
  etaS: number;
  /** A burn could not be made as planned: the rest was dropped. */
  fault?: true;
}
export const MAX_NODES = 12;
/** A burn may be ordered this far ahead (s): over ten years. */
export const MAX_AHEAD_S = 12 * 365 * 86_400;

const size = (v: Vec2): number => Math.sqrt(v.x * v.x + v.y * v.y);
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;

/** A craft somewhere at the start of a minute. */
export interface Fly {
  well: Well;
  /** Game seconds, whole minutes. */
  t: number;
  s: Spaceflight;
}

/** The small body a craft without burns ahead is flown to by hand (approach.ts), or null. */
function nearing(s: Spaceflight, w: Well): Well | null {
  const g = s.mission?.goal;
  if (!g || s.mission!.nodes.length || s.burn || s.landed || (s.mission!.fault && w.id !== g.body)) return null;
  if (w.id === g.body) return isSmall(w.body) ? w : null;
  return w.small.length ? (smallWell(w, g.body) ?? null) : null;
}

/** Everything that acts on a craft in a well: gravity, ground, air, and what its cells make there. */
export function wellEnvironment(w: Well, s: Pick<Spaceflight, 'kit'>, inputW = 0): FlightEnvironment {
  return withPower(w.up ? craftEnvironment(w.body, s) : w.env, inputW);
}

/** Along and outward as the pilot means it: along the way it flies, and across it away from the body. */
export function burnVector(s: Pick<Spaceflight, 'position' | 'velocity'>, along: number, out: number): Vec2 {
  const v = size(s.velocity);
  const f = v > 0 ? { x: s.velocity.x / v, y: s.velocity.y / v } : { x: 0, y: 1 };
  const side = { x: -f.y, y: f.x };
  const k = dot(side, s.position) < 0 ? -1 : 1;
  return { x: along * f.x + k * out * side.x, y: along * f.y + k * out * side.y };
}

/** One game minute of a craft with a mission (or just coasting); the landing guidance takes over after the last burn. */
export function missionMinute(f: Fly, env: FlightEnvironment): Spaceflight | null {
  let s = f.s;
  let now = f.t;
  const end = f.t + TICK_SECONDS;
  /** Flies on for a while; false when that ends the minute. */
  let last: Spaceflight | null = s;
  const fly = (dt: number): boolean => {
    last = stepFlight(s, env, dt);
    if (!last || last.impact) return false;
    s = last;
    now += dt;
    return true;
  };
  for (let guard = 0; guard < 4 * MAX_NODES && now < end; guard++) {
    if (s.landed) return s;
    const left = end - now;
    if (s.burn) {
      if (!fly(Math.min(left, s.burn.remainingS))) return last;
      continue;
    }
    const m = s.mission;
    const node = m?.nodes[0];
    if (!m || !node || node.t >= end) {
      const to = nearing(s, f.well);
      if (to) return approachMinute(s, f.well, to, env, m!.goal!, now, left);
      // A landing that lost its engine before the way led to the ground is over: it goes on round the body.
      if (s.land && (s.fuelKg < 0.01 || s.powerWh === 0) && (flightOrbit(s, f.well.gm)?.periapsisKm ?? 0) > Math.max(env.atmosphereTopKm, env.surfaceKm + 15)) {
        const { land: _l, ...up } = s;
        return stepFlight({ ...up, mission: { ...m!, fault: true } }, env, left);
      }
      if (m && !node && !m.fault && m.goal?.op === 'land' && m.goal.body === f.well.id) return landMinute(s, f.well.body, env, m.goal, now, left);
      return stepFlight(s, env, left);
    }
    if (node.t > now && !fly(node.t - now)) return last;
    const rest: Mission = { ...m, nodes: m.nodes.slice(1) };
    const lit = node.at === f.well.id && s.powerWh !== 0 ? startForDeltaV(s, burnVector(s, node.along, node.out)) : null;
    s = lit ? { ...lit, mission: rest } : { ...s, mission: { ...rest, nodes: [], fault: true } };
  }
  return s;
}

/** How a mission ended: measured from where the craft is, once nothing of it is left. */
export function settleMission(s: Spaceflight, w: Well, tick: number, why?: 'cancelled'): Spaceflight {
  const m = s.mission;
  if (!m) return s;
  const orbit = s.impact || s.landed ? null : flightOrbit(s, w.gm);
  const usedKg = Math.max(0, m.fuelKg - s.fuelKg);
  const kept = !!orbit && orbit.apoapsisKm !== null && orbit.periapsisKm > w.env.atmosphereTopKm && orbit.apoapsisKm < w.soiKm;
  const met = !m.goal ? !m.fault : m.goal.op === 'land' ? !!s.landed && s.landed.sector === m.goal.sector : w.id === m.goal.body && kept && !(m.fault && isSmall(w.body));
  const outcome = s.impact ? 'lost' : (why ?? (s.powerWh === 0 ? 'power' : met ? 'done' : 'missed'));
  const result: FlightResult = {
    op: !m.goal ? 'node' : m.goal.op === 'land' ? 'land' : 'transfer', targetKm: m.goal?.altitudeKm ?? 0, outcome,
    periKm: orbit ? orbit.periapsisKm - w.env.surfaceKm : null, apoKm: orbit?.apoapsisKm != null ? orbit.apoapsisKm - w.env.surfaceKm : null,
    usedKg, dvKms: availableDeltaV(s.dryKg + s.fuelKg, usedKg, s.kit?.exhaustKms ?? 5), tick, ...(m.goal ? { body: m.goal.body } : {}),
  };
  const next: Spaceflight = { ...s, result };
  delete next.mission;
  delete next.land;
  return next;
}
/** Whether nothing of a mission is left to do. */
export const missionOver = (s: Spaceflight, w: Well, t = 0): boolean => {
  const m = s.mission;
  if (!m) return false;
  if (s.impact || s.landed) return true;
  if (m.nodes.length || s.burn) return false;
  if (m.goal && (isSmall(w.body) ? w.id === m.goal.body : smallWell(w, m.goal.body))) return approachOver(s, w, m.goal);
  if (m.fault || !m.goal) return true;
  if (m.goal.op !== 'land' && !ahead(w, m.goal.body)) return true;
  // On its way to where it is to come down (ASTEROİT-1: from a small body straight into the air), until long after its time.
  return m.goal.body !== w.id && (!coming(w, m.goal.body) || (m.etaS > 0 && t > m.etaS + 20 * 86_400));
};
/** Whether a craft in this well can still fall into that of the body: it turns round the same one, or round this. */
const coming = (w: Well, body: Id): boolean => w.up?.id === body || w.down.some((c) => c.id === body) || ahead(w, body);
/** Whether a small body is met further out: it turns round what this well lies in. */
const ahead = (w: Well, body: Id): boolean => {
  for (let at: Well | null = w.up; at; at = at.up) if (smallWell(at, body)) return true;
  return false;
};

/**
 * One minute of a free craft in the real system: flight, change of well, end of the mission. The well is changed at the instant
 * the edge is crossed (found by halving), so the way bends smoothly; only under thrust it waits for the end of the minute.
 */
export function flyMinute(f: Fly, env: FlightEnvironment, skip?: Id): Fly | null {
  const s = missionMinute(f, env);
  if (!s) return null;
  const t = f.t + TICK_SECONDS;
  if (s.impact || s.landed) return { well: f.well, t, s };
  const aim = s.mission?.goal?.body;
  const moved = settleFrame(f.well, s, t, skip, aim);
  if (!moved) return { well: f.well, t, s };
  if (!nearing(f.s, f.well) && !f.s.burn && !s.burn && f.s.mission?.nodes[0]?.id === s.mission?.nodes[0]?.id && !s.land) {
    let lo = 0;
    let hi = TICK_SECONDS;
    let at: { well: Well; s: Spaceflight } | null = null;
    for (let k = 0; k < 32; k++) {
      const mid = (lo + hi) / 2;
      const m = stepFlight(f.s, env, mid);
      const over = m && settleFrame(f.well, m, f.t + mid, skip, aim);
      if (over && over.well === moved.well) {
        hi = mid;
        at = { well: over.well, s: { ...m, ...over.motion } };
      } else lo = mid;
    }
    const rest = at && stepFlight(at.s, wellEnvironment(at.well, at.s, env.inputW ?? 0), TICK_SECONDS - hi);
    if (at && rest) return { well: at.well, t, s: rest };
  }
  return { well: moved.well, t, s: { ...s, ...moved.motion } };
}

/** Height (km over the mean ground) under which a craft that is to land is watched by the minute: it steers below 60 km. */
const WATCH_KM = 90;
/** Whole minutes for which a craft certainly meets nothing: no air or ground, no edge of a well, no burn. */
function quiet(f: Fly, w: Well, skip?: Id): number {
  const { s, t } = f;
  const r = size(s.position);
  // A way down is flown by the minute; far out on a long way in there is nothing to steer yet.
  const down = !!s.mission && !s.mission.nodes.length && s.mission.goal?.op === 'land' && s.mission.goal.body === w.id;
  if (s.burn || s.land || (down && (isSmall(w.body) || r < w.env.surfaceKm + WATCH_KM))) return 0;
  const top = down ? Math.max(w.env.atmosphereTopKm, w.env.surfaceKm + WATCH_KM) : w.env.atmosphereTopKm;
  if (r <= top) return 0;
  const v2 = dot(s.velocity, s.velocity);
  const low = nearest(s.position, s.velocity, w.gm);
  const energy = v2 / 2 - w.gm / r;
  const high = energy < 0 ? -w.gm / energy - low : Infinity;
  const floor = Math.max(low, r / 2, top);
  const fast = Math.sqrt(v2 + 2 * w.gm * (1 / Math.min(r, floor) - 1 / r));
  let time = Infinity;
  if (low <= top) time = Math.min(time, (r - top) / fast);
  if (low < r / 2) time = Math.min(time, r / 2 / fast);
  if (high > w.soiKm) time = Math.min(time, (w.soiKm - r) / fast);
  for (const c of w.down) {
    if (c.id === skip || high < c.innerKm || low > c.outerKm) continue;
    const at = into2(c, t);
    const d = size({ x: s.position.x - at.x, y: s.position.y - at.y }) - c.soiKm;
    time = Math.min(time, Math.max(0, d) / (fast + c.fastKms));
  }
  const node = s.mission?.nodes[0];
  if (node) time = Math.min(time, node.t - t);
  else {
    const to = nearing(s, w);
    if (to) time = Math.min(time, to === w ? 0 : untilBrake(s, w, to, t));
  }
  return time === Infinity ? 1e9 : Math.floor(time / TICK_SECONDS);
}
const into2 = (c: Well, t: number): Vec2 => relativeOrbitPosition(c.body.orbit!, t);

/** Battery and stores run on by their average while nothing burns: on the ground, or over a leap of a forecast. */
export function passTime(s: Spaceflight, inputW: number, minutes: number): Spaceflight {
  let next: Spaceflight = { ...s };
  if (next.powerWh !== undefined) {
    const full = batteryOf(next);
    let left = minutes * TICK_SECONDS;
    for (let k = 0; k < 4 && left > 0; k++) {
      const wh = next.powerWh!;
      const net: number = (drainW(next, false) - inputW) / 3600;
      if (net <= 0) {
        next.powerWh = Math.min(Math.max(full, wh), wh - net * left);
        break;
      }
      if (wh === 0) break;
      const spare = wh - full * SAFE_SHARE;
      const dt = Math.min(left, spare > 1e-9 ? spare / net + 1e-6 : wh / net);
      next.powerWh = Math.max(0, wh - net * dt);
      left -= dt;
    }
  }
  if (next.life && next.life.health > 0) {
    // Stores and health move in a straight line between two looks; a day at a time is near enough.
    for (let left = minutes; left > 0; left -= 1440) next = stepLife(next, Math.min(1440, left));
  }
  return next;
}
/** Leaps along the conic. */
function leap(s: Spaceflight, env: FlightEnvironment, minutes: number): Spaceflight | null {
  const m = coast(s.position, s.velocity, env.gm, minutes * TICK_SECONDS);
  return m && { ...passTime(s, env.inputW ?? 0, minutes), ...m };
}

export interface Trace {
  t: number;
  well: Id;
  x: number;
  y: number;
}
export interface FlyOptions {
  bodies: readonly Body[];
  /** Stop when this says so (looked at after every leap and minute). */
  stop?: (f: Fly) => boolean;
  /** A body that is left out: the way is aimed as if it pulled nothing. */
  skip?: Id;
  /** Longest leap (minutes) and where to write the way down. */
  grain?: number;
  trace?: Trace[];
}
/** Points between the ends of a leap, for the drawing; of many turns only the first. */
function arc(trace: Trace[], f: Fly, n: number): void {
  const period = flightOrbit(f.s, f.well.gm)?.periodS ?? Infinity;
  const span = Math.min(n * TICK_SECONDS, period);
  const k = period === Infinity ? 16 : Math.max(1, Math.ceil((40 * span) / period));
  for (let i = 1; i < k; i++) {
    const m = coast(f.s.position, f.s.velocity, f.well.gm, (span * i) / k);
    if (m) trace.push({ t: f.t + (span * i) / k, well: f.well.id, ...m.position });
  }
}
/** The flight looked at in advance until a moment, a stop, the ground, or the end of what can be reckoned (null). */
export function flyUntil(start: Fly, until: number, o: FlyOptions): Fly | null {
  let f = start;
  const mark = () => o.trace?.push({ t: f.t, well: f.well.id, x: f.s.position.x, y: f.s.position.y });
  mark();
  for (let guard = 0; guard < 40_000 && f.t < until; guard++) {
    if (f.s.impact || f.s.landed || o.stop?.(f)) return f;
    const w = f.well;
    const input = meanW(f.s.kit, o.bodies, w.body, size(f.s.position), f.t);
    const n = Math.min(quiet(f, w, o.skip), Math.floor((until - f.t) / TICK_SECONDS), o.grain ?? Infinity);
    const env = wellEnvironment(w, f.s, input);
    let next: Fly | null;
    if (n > 1) {
      const s = leap(f.s, env, n);
      if (!s) return null;
      if (o.trace) arc(o.trace, f, n);
      // A quiet stretch ends short of every edge: the crossing itself is always flown by the minute.
      next = { well: w, t: f.t + n * TICK_SECONDS, s };
    } else {
      next = flyMinute(f, env, o.skip);
      if (next?.s.life) next = { ...next, s: stepLife(next.s) };
    }
    if (!next) return null;
    f = next;
    mark();
    if (f.s.mission && missionOver(f.s, f.well, f.t)) return f;
  }
  return f;
}
export const flyOf = (wells: Wells, frame: Id, tick: number, s: Spaceflight): Fly | null => {
  const well = wells.by.get(frame);
  return well ? { well, t: tick * TICK_SECONDS, s } : null;
};
export type { Landed, Landing };
