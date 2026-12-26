/**
 * APPROXIMATION: local planar point-mass gravity and finite thrust in the body-relative inertial frame.
 * The body supplies GM and the solid boundary. Optional air drag is approximate.
 * All distances are km, velocities km/s, mass kg, thrust N.
 */
import { atan2Turns, TAU } from './dmath';
import { TICK_SECONDS } from './constants';
import type { Vec2 } from './orbit';
import type { OrbitPlan } from './orbitManeuver';
import { bodyGm } from './physics';
import type { Body } from './types';

export interface FlightEnvironment {
  gm: number; // km³/s²
  surfaceKm: number;
  atmosphereTopKm: number;
  /** Optional rotating, still-air approximation for the probe. Cd is folded into area. */
  drag?: { angularSpeed: number; areaM2: number; densityAt(altitudeKm: number): number };
}

export interface Burn {
  direction: Vec2; // fixed inertial unit vector
  thrustN: number;
  exhaustKms: number;
  remainingS: number;
}

export interface Spaceflight {
  position: Vec2;
  velocity: Vec2;
  dryKg: number;
  fuelKg: number;
  burn?: Burn;
  /** Present during automatic ascent, even at elapsed zero. */
  ascentS?: number;
  plan?: OrbitPlan;
  /** Onboard electrical energy from the pad. Legacy fixtures need not have a battery. */
  powerWh?: number;
  impact?: true;
}

const magnitude = ({ x, y }: Vec2): number => Math.sqrt(x * x + y * y);
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
const add = (a: Vec2, b: Vec2, scale = 1): Vec2 => ({ x: a.x + b.x * scale, y: a.y + b.y * scale });
const flowKgS = (burn: Burn) => burn.thrustN / (1000 * burn.exhaustKms);
const finiteVector = (v: Vec2): boolean => Number.isFinite(v.x) && Number.isFinite(v.y);
const MAX_BURN_SECONDS = 3600;
export const ASCENT_LIMIT_S = 1200;
export const MAX_PLAN_WAIT_S = 14400;
const MAX_INTEGRATION_STEPS = 2048;
export const KG_PER_TONNE = 1000;

export function flightEnvironment(body: Pick<Body, 'radiusKm' | 'surfaceKind' | 'atmosphereKm'>): FlightEnvironment {
  return { gm: bodyGm(body), surfaceKm: body.radiusKm, atmosphereTopKm: body.radiusKm + body.atmosphereKm };
}

/** Limits for serialized positions and engine parameters, before they reach the integrator. */
export function validSpaceflight(value: unknown): value is Spaceflight {
  const object = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
  const bounded = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && x >= lo && x <= hi;
  const vector = (x: unknown, max: number): x is Vec2 => object(x) && bounded(x.x, -max, max) && bounded(x.y, -max, max);
  if (!object(value) || !vector(value.position, 1e14) || magnitude(value.position) === 0 || !vector(value.velocity, 10000)
    || !bounded(value.dryKg, 1, 1e9) || !bounded(value.fuelKg, 0, 1e9) || (value.impact !== undefined && value.impact !== true)
    || (value.powerWh !== undefined && !bounded(value.powerWh, 0, 1e9))
    || (value.ascentS !== undefined && (!bounded(value.ascentS, 0, ASCENT_LIMIT_S) || value.impact === true))) return false;
  const b = value.burn;
  const burn = (x: unknown): x is Burn => object(x) && vector(x.direction, 1) && Math.abs(magnitude(x.direction) - 1) < 1e-12
    && bounded(x.thrustN, 1e-6, 1e12) && bounded(x.exhaustKms, 0.001, 100) && bounded(x.remainingS, Number.MIN_VALUE, MAX_BURN_SECONDS);
  if (b !== undefined && (value.impact === true || value.ascentS !== undefined || value.fuelKg <= 0 || !burn(b))) return false;
  const plan = value.plan;
  return plan === undefined || (value.impact !== true && value.ascentS === undefined && object(plan)
    && bounded(plan.waitS, 0, MAX_PLAN_WAIT_S) && bounded(plan.targetAltitudeKm, 0, 1e9) && burn(plan.second));
}

/** Delta-v in km/s. Range reduction keeps the odd log series within |x| <= 1/3. */
export function availableDeltaV(dryKg: number, fuelKg: number, exhaustKms: number): number {
  if (!(dryKg > 0 && fuelKg >= 0 && exhaustKms > 0) || ![dryKg, fuelKg, exhaustKms].every(Number.isFinite)) return 0;
  let ratio = fuelKg / dryKg;
  if (!Number.isFinite(ratio)) return 0;
  let exponent = 0;
  while (ratio >= 1) {
    ratio = (ratio - 1) / 2;
    exponent++;
  }
  const x = ratio / (2 + ratio);
  const squared = x * x;
  let series = 0;
  for (let k = 33; k >= 1; k -= 2) series = 1 / k + squared * series;
  return exhaustKms * (2 * x * series + exponent * 0.6931471805599453);
}

export interface FlightOrbit {
  periapsisKm: number;
  apoapsisKm: number | null;
  periodS: number | null;
  eccentricity: number;
  apsis: number;
  direction: -1 | 0 | 1;
  specificEnergy: number;
}

export function flightOrbit(state: Pick<Spaceflight, 'position' | 'velocity'>, gm: number): FlightOrbit | null {
  const r = magnitude(state.position);
  if (!(r > 0 && gm > 0) || !finiteVector(state.position) || !finiteVector(state.velocity)) return null;
  const h = cross(state.position, state.velocity);
  const v2 = dot(state.velocity, state.velocity);
  const specificEnergy = v2 / 2 - gm / r;
  const eccentricityVector = add(
    add({ x: 0, y: 0 }, state.position, v2 / gm - 1 / r),
    state.velocity, -dot(state.position, state.velocity) / gm,
  );
  const eccentricity = magnitude(eccentricityVector);
  const periapsisKm = (h * h) / (gm * (1 + eccentricity));
  const a = specificEnergy < 0 ? -gm / (2 * specificEnergy) : null;
  return {
    periapsisKm,
    apoapsisKm: a === null ? null : a * (1 + eccentricity),
    periodS: a === null ? null : TAU * Math.sqrt((a * a * a) / gm),
    eccentricity,
    apsis: atan2Turns(eccentricityVector.y, eccentricityVector.x),
    direction: h < 0 ? -1 : h > 0 ? 1 : 0,
    specificEnergy,
  };
}

export function flightStatus(state: Spaceflight, env: FlightEnvironment): 'impact' | 'burn' | 'entry' | 'orbit' | 'escape' | 'coast' {
  if (state.impact) return 'impact';
  if (state.burn || state.ascentS !== undefined) return 'burn';
  if (magnitude(state.position) <= env.atmosphereTopKm) return 'entry';
  const orbit = flightOrbit(state, env.gm);
  if (orbit && orbit.specificEnergy >= 0 && dot(state.position, state.velocity) >= 0) return 'escape';
  return orbit && orbit.apoapsisKm !== null && orbit.periapsisKm > env.atmosphereTopKm ? 'orbit' : 'coast';
}

/** One bounded inertial command, rejected atomically if the engine or fuel cannot support it. */
export function scheduleBurn(state: Spaceflight, direction: Vec2, thrustN: number, exhaustKms: number, seconds: number): Spaceflight | null {
  if (state.impact || state.burn || state.powerWh === 0 || ![thrustN, exhaustKms, seconds].every((v) => Number.isFinite(v) && v > 0)
    || seconds > MAX_BURN_SECONDS || !(state.dryKg > 0) || !Number.isFinite(state.dryKg)) return null;
  const norm = magnitude(direction);
  if (!(norm > 0) || !Number.isFinite(norm)) return null;
  const burn = { direction: { x: direction.x / norm, y: direction.y / norm }, thrustN, exhaustKms, remainingS: seconds };
  const flow = flowKgS(burn);
  if (!(flow > 0) || !Number.isFinite(state.fuelKg) || flow * seconds > state.fuelKg) return null;
  return { ...state, burn };
}

interface Motion {
  position: Vec2;
  velocity: Vec2;
}

function rk4(state: Motion, env: FlightEnvironment, fuelKg: number, dryKg: number, burn: Burn | undefined, dt: number): Motion {
  const flow = burn ? flowKgS(burn) : 0;
  const acceleration = (p: Vec2, v: Vec2, elapsedS: number): Vec2 => {
    const r = Math.max(env.surfaceKm, magnitude(p));
    const gravity = add({ x: 0, y: 0 }, p, -env.gm / (r * r * r));
    const mass = dryKg + Math.max(0, fuelKg - flow * elapsedS);
    const a = burn ? add(gravity, burn.direction, burn.thrustN / (1000 * mass)) : gravity;
    if (!env.drag || r >= env.atmosphereTopKm) return a;
    const air = env.drag;
    const relative = { x: v.x + air.angularSpeed * p.y, y: v.y - air.angularSpeed * p.x };
    return add(a, relative, (-500 * air.densityAt(r - env.surfaceKm) * air.areaM2 * magnitude(relative)) / mass);
  };
  const { position: p, velocity: v } = state;
  const a1 = acceleration(p, v, 0);
  const v2 = add(v, a1, dt / 2);
  const a2 = acceleration(add(p, v, dt / 2), v2, dt / 2);
  const v3 = add(v, a2, dt / 2);
  const a3 = acceleration(add(p, v2, dt / 2), v3, dt / 2);
  const v4 = add(v, a3, dt);
  const a4 = acceleration(add(p, v3, dt), v4, dt);
  const weight = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => add(add(add(a, b, 2), c, 2), d);
  return { position: add(p, weight(v, v2, v3, v4), dt / 6), velocity: add(v, weight(a1, a2, a3, a4), dt / 6) };
}

/** First intersection of the short integration chord with the solid body. */
function impactFraction(start: Vec2, end: Vec2, radius: number): number | null {
  const d = add(end, start, -1);
  const dd = dot(d, d);
  const offset = dot(start, start) - radius * radius;
  if (offset < -1e-12 * radius * radius) return 0;
  const outside = Math.max(0, offset);
  const inward = -dot(start, d);
  if (dd === 0 || inward <= 0) return null;
  const discriminant = inward * inward - dd * outside;
  if (discriminant < 0) return null;
  const fraction = outside / (inward + Math.sqrt(discriminant));
  return fraction <= 1 ? fraction : null;
}

/** Advance at most one game tick. Null means the state is outside the supported numerical domain. */
export function stepFlight(initial: Spaceflight, env: FlightEnvironment, seconds = TICK_SECONDS): Spaceflight | null {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > TICK_SECONDS
    || ![env.gm, env.surfaceKm, env.atmosphereTopKm, initial.dryKg, initial.fuelKg].every(Number.isFinite)
    || env.gm <= 0 || env.surfaceKm <= 0 || env.atmosphereTopKm < env.surfaceKm || initial.dryKg <= 0 || initial.fuelKg < 0
    || !finiteVector(initial.position) || !finiteVector(initial.velocity) || magnitude(initial.position) === 0) return null;
  if (initial.impact || seconds === 0) return initial;
  const next = { ...initial };
  let remaining = seconds;
  for (let step = 0; remaining > 0 && step < MAX_INTEGRATION_STEPS; step++) {
    const r = Math.max(env.surfaceKm, magnitude(next.position));
    const burn = next.fuelKg > 0 && next.powerWh !== 0 ? next.burn : undefined;
    const flow = burn ? flowKgS(burn) : 0;
    const untilEmpty = burn ? next.fuelKg / flow : Infinity;
    const untilCutoff = burn?.remainingS ?? Infinity;
    // Housekeeping at 3.6 W, active engine control at 288 W. A flat battery takes the
    // engine/controller offline but leaves position and velocity in the integrator.
    const drainWhS = burn ? 0.08 : 0.001;
    const untilFlat = next.powerWh !== undefined && next.powerWh > 0 ? next.powerWh / drainWhS : Infinity;
    const speed = magnitude(next.velocity);
    const dt = Math.min(remaining, untilEmpty, untilCutoff, untilFlat, 10, 0.02 * Math.sqrt((r * r * r) / env.gm), speed > 0 ? (0.02 * r) / speed : Infinity);
    if (!(dt > 0)) return null;
    const motion = rk4(next, env, next.fuelKg, next.dryKg, burn, dt);
    if (!finiteVector(motion.position) || !finiteVector(motion.velocity)) return null;
    const hit = impactFraction(next.position, motion.position, env.surfaceKm);
    if (hit !== null) {
      const position = add(next.position, add(motion.position, next.position, -1), hit);
      return {
        position: add({ x: 0, y: 0 }, position, env.surfaceKm / magnitude(position)),
        velocity: add(next.velocity, add(motion.velocity, next.velocity, -1), hit),
        dryKg: next.dryKg,
        fuelKg: Math.max(0, next.fuelKg - flow * dt * hit),
        ...(next.powerWh !== undefined ? { powerWh: Math.max(0, next.powerWh - drainWhS * dt * hit) } : {}),
        impact: true,
      };
    }
    Object.assign(next, motion);
    next.fuelKg = dt === untilEmpty ? 0 : Math.max(0, next.fuelKg - flow * dt);
    if (next.powerWh !== undefined) next.powerWh = dt === untilFlat ? 0 : Math.max(0, next.powerWh - drainWhS * dt);
    if (next.powerWh === 0) {
      delete next.plan;
      delete next.ascentS;
    }
    if (burn && dt < untilCutoff && next.fuelKg > 0 && next.powerWh !== 0) next.burn = { ...burn, remainingS: untilCutoff - dt };
    else delete next.burn;
    remaining -= dt;
  }
  return remaining > 0 ? null : next;
}
