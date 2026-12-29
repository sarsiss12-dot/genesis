/**
 * APPROXIMATION: local planar point-mass gravity and finite thrust in the body-relative inertial frame.
 * The body supplies GM and the solid boundary. Optional air drag is approximate.
 * All distances are km, velocities km/s, mass kg, thrust N.
 */
import { atan2Turns, TAU } from './dmath';
import { TICK_SECONDS } from './constants';
import type { Vec2 } from './orbit';
import type { OrbitPlan } from './orbitManeuver';
import type { Landed, Landing } from './landing';
import type { Mission } from './mission';
import { coast, nearest, type Motion } from './kepler';
import { bodyGm } from './physics';
import type { Body, Id } from './types';

export interface FlightEnvironment {
  gm: number; // km³/s²
  surfaceKm: number;
  atmosphereTopKm: number;
  /** Optional rotating, still-air approximation for the probe. Cd is folded into area. */
  drag?: { angularSpeed: number; areaM2: number; densityAt(altitudeKm: number): number };
  /** Electricity made on board now (W); it fills the battery up to its size. */
  inputW?: number;
}

/**
 * UZAY-ARAÇ-1: what a craft of the design book can do, worked out once from its modules when it leaves the ground, so a later
 * revision or rule never changes a craft in flight. Absent: the first probe of YÖRÜNGE-1 (the constants below).
 */
export interface CraftKit {
  /** Engine used in space and for landing (N), its exhaust speed (km/s), and full thrust at take-off (N). */
  thrustN: number;
  exhaustKms: number;
  liftN: number;
  tankKg: number;
  /** Battery (Wh); electricity asleep and with engine and instruments at work (W). */
  capWh: number;
  houseW: number;
  activeW: number;
  /** Solar cells at the light of one Earth distance from one Sun, and a source that needs no light (W). */
  sunW: number;
  coreW: number;
  /** Frontal area with its drag coefficient (m²), and that of an open parachute. */
  areaM2: number;
  chuteM2: number;
  /** Heaviest landing its legs stand (kg; 0: it has none), hardest pull it stands (m/s²). */
  legsKg: number;
  maxG: number;
  /** Stands the heat of an entry; can start again from the ground. */
  shield?: true;
  relaunch?: true;
  /** Floats on a liquid; is itself alive and eats. */
  floats?: true;
  living?: true;
  /** People or living craft aboard, and stores for them (days for all of them). */
  crew: number;
  lifeDays: number;
  /** UZAY-ARAÇ-1.1: a take-off belly still attached: its dry weight and tank (both counted in the craft's), its engine. */
  boost?: { kg: number; tankKg: number; liftN: number; exhaustKms: number };
  /** ASTEROİT-1: what its anchor holds on a small body (N); its drill (kg of rock an hour at full power, W), which
   *  sorts what it raises aboard; its ground scanner (W while it works). */
  anchorN?: number;
  drill?: { kgH: number; useW: number };
  scanW?: number;
  /** KOLONİ-1: places for passengers, and settlers aboard: they left their colony's books when it took off. */
  seats?: number;
  folk?: number;
}
/** In orbit the belly is let go: what is left in it goes into the craft's own tank as far as there is room, the rest falls with it. */
export function dropBoost(s: Spaceflight): Spaceflight {
  const b = s.kit?.boost;
  if (!b) return s;
  const { boost: _b, ...kit } = s.kit!;
  const tankKg = kit.tankKg - b.tankKg;
  return { ...s, dryKg: s.dryKg - b.kg, fuelKg: Math.min(s.fuelKg, tankKg), kit: { ...kit, tankKg } };
}

export interface Burn {
  direction: Vec2; // fixed inertial unit vector
  thrustN: number;
  exhaustKms: number;
  remainingS: number;
}

/** `mass`: whoever and whatever is aboard is part of the dry weight, and what is used up leaves it (KOLONİ-1.1; absent: a craft that started before). */
export interface LifeAboard {
  days: number;
  health: number;
  mass?: true;
}
export interface Spaceflight {
  position: Vec2;
  velocity: Vec2;
  dryKg: number;
  fuelKg: number;
  burn?: Burn;
  /** Present during automatic ascent, even at elapsed zero. */
  ascentS?: number;
  /** UZAY-ARAÇ-1 C: thrown by a launcher: it coasts up and its engine only closes the orbit. */
  shot?: true;
  plan?: OrbitPlan;
  /** Onboard electrical energy from the pad. Legacy fixtures need not have a battery. */
  powerWh?: number;
  impact?: true;
  kit?: CraftKit;
  /** Stores and state of whoever is aboard (craft.ts). */
  life?: LifeAboard;
  /** The maneuver order under way, and how the last one really ended (measured, never assumed). */
  order?: FlightOrder;
  result?: FlightResult;
  /** UZAY-ARAÇ-1 D: burns still ahead and what they are for; the last part of a way down; standing on the ground. */
  mission?: Mission;
  land?: Landing;
  landed?: Landed;
}
export interface FlightOrder {
  op: 'altitude' | 'node';
  targetKm: number;
  tick: number;
  fuelKg: number;
}
export const OUTCOMES = ['done', 'missed', 'cancelled', 'power', 'lost'] as const;
export const RESULT_OPS = ['altitude', 'node', 'transfer', 'land'] as const;
export interface FlightResult {
  op: (typeof RESULT_OPS)[number];
  /** Body a transfer or landing was for. */
  body?: Id;
  targetKm: number;
  outcome: (typeof OUTCOMES)[number];
  periKm: number | null;
  apoKm: number | null;
  usedKg: number;
  /** Speed change really spent (km/s). */
  dvKms: number;
  tick: number;
}
/** A target is met when both ends of the orbit are this near to it (km); a node, when it ran to its end in a safe orbit. */
export const MET_KM = 40;
/** How an order ended: called when nothing of it is left to burn. */
export function settleOrder(s: Spaceflight, env: FlightEnvironment, tick: number, why?: 'cancelled'): Spaceflight {
  const o = s.order;
  if (!o) return s;
  const orbit = s.impact ? null : flightOrbit(s, env.gm);
  const periKm = orbit ? orbit.periapsisKm - env.surfaceKm : null;
  const apoKm = orbit?.apoapsisKm != null ? orbit.apoapsisKm - env.surfaceKm : null;
  const usedKg = Math.max(0, o.fuelKg - s.fuelKg);
  const met = periKm !== null && apoKm !== null && periKm + env.surfaceKm > env.atmosphereTopKm && (o.op === 'node' ? Math.abs((periKm + apoKm) / 2 - o.targetKm) < MET_KM : Math.abs(periKm - o.targetKm) < MET_KM && Math.abs(apoKm - o.targetKm) < MET_KM);
  const outcome = s.impact ? 'lost' : (why ?? (s.powerWh === 0 ? 'power' : met ? 'done' : 'missed'));
  const next: Spaceflight = { ...s, result: { op: o.op, targetKm: o.targetKm, outcome, periKm, apoKm, usedKg, dvKms: availableDeltaV(s.dryKg + s.fuelKg, usedKg, s.kit?.exhaustKms ?? 5), tick } };
  delete next.order;
  return next;
}

/** The first probe: battery, housekeeping, engine control (W). */
export const FIRST_BUS = { capWh: 8000, houseW: 3.6, activeW: 288 } as const;
/** Under a tenth of its battery a craft goes to sleep: instruments off, a third of the housekeeping. It still hears orders. */
export const SAFE_SHARE = 0.1;
const SLEEP_SHARE = 1 / 3;
export const batteryOf = (s: Pick<Spaceflight, 'kit'>): number => s.kit?.capWh ?? FIRST_BUS.capWh;
export const powerMode = (s: Pick<Spaceflight, 'kit' | 'powerWh'>): 'normal' | 'safe' | 'flat' =>
  s.powerWh === undefined ? 'normal' : s.powerWh <= 0 ? 'flat' : s.powerWh < batteryOf(s) * SAFE_SHARE ? 'safe' : 'normal';
/** Draw now (W): the engine takes its control even in the safe mode. */
export function drainW(s: Pick<Spaceflight, 'kit' | 'powerWh'>, burning: boolean): number {
  const bus = s.kit ?? FIRST_BUS;
  return burning ? bus.activeW : powerMode(s) === 'normal' ? bus.houseW : bus.houseW * SLEEP_SHARE;
}
export interface PowerReport {
  mode: 'normal' | 'safe' | 'flat';
  wh: number;
  capWh: number;
  /** Made on board and used on average (W), with nothing burning. */
  inW: number;
  outW: number;
  /** Days until the battery is flat, asleep at the end; null: it does not run down. */
  days: number | null;
}
/** The electricity of a coasting craft with `meanW` made on board on average. */
export function powerReport(s: Pick<Spaceflight, 'kit' | 'powerWh'>, meanW: number): PowerReport | null {
  if (s.powerWh === undefined) return null;
  const capWh = batteryOf(s);
  const bus = s.kit ?? FIRST_BUS;
  const floor = capWh * SAFE_SHARE;
  const wake = Math.max(0, s.powerWh - floor);
  const rest = Math.min(s.powerWh, floor);
  const outW = drainW(s, false);
  const hours = meanW >= bus.houseW ? null : meanW >= bus.houseW * SLEEP_SHARE ? null : wake / (bus.houseW - meanW) + rest / (bus.houseW * SLEEP_SHARE - meanW);
  return { mode: powerMode(s), wh: s.powerWh, capWh, inW: meanW, outW, days: hours === null ? null : hours / 24 };
}

const magnitude = ({ x, y }: Vec2): number => Math.sqrt(x * x + y * y);
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
const add = (a: Vec2, b: Vec2, scale = 1): Vec2 => ({ x: a.x + b.x * scale, y: a.y + b.y * scale });
const flowKgS = (burn: Burn) => burn.thrustN / (1000 * burn.exhaustKms);
const finiteVector = (v: Vec2): boolean => Number.isFinite(v.x) && Number.isFinite(v.y);
const MAX_BURN_SECONDS = 3600;
export const ASCENT_LIMIT_S = 1200;
/** A throw from a small body coasts for hours before its engine closes the orbit. */
export const SHOT_LIMIT_S = 14_400;
export const MAX_PLAN_WAIT_S = 14400;
const MAX_INTEGRATION_STEPS = 2048;
export const KG_PER_TONNE = 1000;

export function flightEnvironment(body: Pick<Body, 'radiusKm' | 'surfaceKind' | 'atmosphereKm'>): FlightEnvironment {
  return { gm: bodyGm(body), surfaceKm: body.radiusKm, atmosphereTopKm: body.radiusKm + body.atmosphereKm };
}

const KIT_KEYS = ['thrustN', 'exhaustKms', 'liftN', 'tankKg', 'capWh', 'houseW', 'activeW', 'sunW', 'coreW', 'areaM2', 'chuteM2', 'legsKg', 'maxG', 'crew', 'lifeDays'] as const;
const validBoost = (b: unknown, tankKg: number): boolean => rec(b) && Object.keys(b).length === 4 && num(b.kg, 1, 1e7) && num(b.tankKg, 0, tankKg) && num(b.liftN, 1, 1e12) && num(b.exhaustKms, 0.001, 100);
const validDrill = (d: unknown): boolean => rec(d) && num(d.kgH, 1, 1e6) && num(d.useW, 1, 1e6) && Object.keys(d).length === 2;
export function validKit(value: unknown): value is CraftKit {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const k = value as Record<string, unknown>;
  return KIT_KEYS.every((x) => typeof k[x] === 'number' && Number.isFinite(k[x]) && (k[x] as number) >= 0 && (k[x] as number) <= 1e12)
    && Object.keys(k).every((x) => (KIT_KEYS as readonly string[]).includes(x) || (x === 'boost' && validBoost(k[x], k.tankKg as number)) || (x === 'anchorN' && num(k[x], 1, 1e9)) || (x === 'scanW' && num(k[x], 1, 1e6)) || (x === 'seats' && Number.isSafeInteger(k[x]) && num(k[x], 1, 1000)) || (x === 'folk' && Number.isSafeInteger(k[x]) && num(k[x], 1, 1000) && Number(k.seats ?? 0) >= Number(k[x])) || (x === 'drill' && validDrill(k[x])) || (['shield', 'relaunch', 'floats', 'living'].includes(x) && k[x] === true));
}

const rec = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number): boolean => typeof x === 'number' && x >= lo && x <= hi;
const validOrder = (x: unknown): boolean => rec(x) && (x.op === 'altitude' || x.op === 'node') && num(x.targetKm, 0, 1e9) && num(x.tick, 0, 1e12) && num(x.fuelKg, 0, 1e9);
const flag = (x: unknown): boolean => x === undefined || x === true;
const validGoal = (g: unknown): boolean => rec(g) && num(g.body, 0, 1e9) && (g.op === 'orbit' || g.op === 'land') && num(g.altitudeKm, 0, 1e9)
  && (g.op === 'land' ? num(g.sector, 0, 1e5) && num(g.angle, 0, 1) : g.sector === undefined && g.angle === undefined);
/** Burns ahead: in order of time, with numbers of their own. */
export const validNodes = (list: unknown): boolean => Array.isArray(list) && list.length <= 12 && new Set(list.map((n) => (rec(n) ? n.id : null))).size === list.length
  && list.every((n, i) => rec(n) && Number.isSafeInteger(n.id) && num(n.id, 1, 1e9) && num(n.t, 0, 1e13) && num(n.along, -1000, 1000) && num(n.out, -1000, 1000) && num(n.at, 0, 1e9) && (i === 0 || (list[i - 1] as { t: number }).t < (n.t as number)));
const validMission = (m: unknown): boolean => rec(m) && validNodes(m.nodes) && (m.goal === undefined || validGoal(m.goal)) && num(m.tick, 0, 1e12) && num(m.fuelKg, 0, 1e9) && num(m.nextId, 1, 1e9) && num(m.etaS, 0, 1e13) && flag(m.fault);
const validLanded = (l: unknown): boolean => rec(l) && num(l.sector, 0, 1e5) && num(l.angle, 0, 1) && num(l.speedMs, 0, 1e5) && flag(l.liquid) && flag(l.held);
export const validGoalShape = validGoal;
const validResult = (x: unknown): boolean => rec(x) && (RESULT_OPS as readonly unknown[]).includes(x.op) && (x.body === undefined || num(x.body, 0, 1e9)) && num(x.targetKm, 0, 1e9) && num(x.tick, 0, 1e12) && num(x.usedKg, 0, 1e9) && num(x.dvKms, 0, 1e4)
  && (OUTCOMES as readonly unknown[]).includes(x.outcome) && [x.periKm, x.apoKm].every((v) => v === null || num(v, -1e7, 1e14));

/** Limits for serialized positions and engine parameters, before they reach the integrator. */
export function validSpaceflight(value: unknown): value is Spaceflight {
  const object = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
  const bounded = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && x >= lo && x <= hi;
  const vector = (x: unknown, max: number): x is Vec2 => object(x) && bounded(x.x, -max, max) && bounded(x.y, -max, max);
  if (!object(value) || !vector(value.position, 1e14) || magnitude(value.position) === 0 || !vector(value.velocity, 10000)
    || !bounded(value.dryKg, 1, 1e9) || !bounded(value.fuelKg, 0, 1e9) || (value.impact !== undefined && value.impact !== true)
    || (value.powerWh !== undefined && !bounded(value.powerWh, 0, 1e9)) || (value.kit !== undefined && !validKit(value.kit))
    || (value.life !== undefined && !(object(value.life) && bounded(value.life.days, 0, 1e5) && bounded(value.life.health, 0, 1000) && flag(value.life.mass)))
    || (value.order !== undefined && !validOrder(value.order)) || (value.result !== undefined && !validResult(value.result))
    || (value.mission !== undefined && !(validMission(value.mission) && value.impact !== true && value.ascentS === undefined && value.plan === undefined))
    || (value.land !== undefined && !(rec(value.land) && value.mission !== undefined && flag(value.land.brake) && flag(value.land.chute)))
    || (value.landed !== undefined && !(validLanded(value.landed) && value.mission === undefined && value.burn === undefined && value.plan === undefined && value.impact !== true))
    || (value.shot !== undefined && (value.shot !== true || value.ascentS === undefined))
    || (value.ascentS !== undefined && (!bounded(value.ascentS, 0, value.shot ? SHOT_LIMIT_S : ASCENT_LIMIT_S) || value.impact === true))) return false;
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

/** Whether a craft without thrust stays above air and ground for the whole step: then its way is the conic itself. */
function fallsClear(s: Motion, env: FlightEnvironment, r: number, speed: number, dt: number): boolean {
  const top = Math.max(env.surfaceKm, env.atmosphereTopKm);
  if (r <= top) return false;
  // Too far to fall into the air within the step, or a conic that never comes down to it.
  return r - (speed + (env.gm / (top * top)) * dt) * dt > top || nearest(s.position, s.velocity, env.gm) > top;
}

/** Dense air stops a light fast craft within seconds: the step stays a small part of that time. Speed counts against the air, which turns with the ground. */
function airStep(s: Spaceflight, env: FlightEnvironment, r: number): number {
  if (!env.drag || r >= env.atmosphereTopKm) return Infinity;
  const w = env.drag.angularSpeed;
  const speed = magnitude({ x: s.velocity.x + w * s.position.y, y: s.velocity.y - w * s.position.x });
  const rate = (500 * env.drag.densityAt(r - env.surfaceKm) * env.drag.areaM2 * speed) / (s.dryKg + s.fuelKg);
  return rate > 0 ? 0.25 / rate : Infinity;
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
    // A flat battery takes the engine/controller offline but leaves position and velocity in the integrator.
    const full = batteryOf(next);
    const usedW = drainW(next, !!burn);
    const drainWhS = (usedW - (env.inputW ?? 0)) / 3600;
    const untilFlat = next.powerWh !== undefined && next.powerWh > 0 && drainWhS > 0 ? next.powerWh / drainWhS : Infinity;
    // The safe mode starts at its own instant, not at the next tick.
    const spare = next.powerWh === undefined ? 0 : next.powerWh - full * SAFE_SHARE;
    const untilSleep = !burn && spare > 0 && drainWhS > 0 ? spare / drainWhS + 1e-6 : Infinity;
    const speed = magnitude(next.velocity);
    const passive = !burn && fallsClear(next, env, r, speed, remaining);
    const dt = passive ? Math.min(remaining, untilFlat, untilSleep)
      : Math.min(remaining, untilEmpty, untilCutoff, untilFlat, untilSleep, 10, 0.02 * Math.sqrt((r * r * r) / env.gm), speed > 0 ? (0.02 * r) / speed : Infinity, airStep(next, env, r));
    if (!(dt > 0)) return null;
    const motion = passive ? coast(next.position, next.velocity, env.gm, dt) : rk4(next, env, next.fuelKg, next.dryKg, burn, dt);
    if (!motion || !finiteVector(motion.position) || !finiteVector(motion.velocity)) return null;
    const hit = passive ? null : impactFraction(next.position, motion.position, env.surfaceKm);
    if (hit !== null) {
      const position = add(next.position, add(motion.position, next.position, -1), hit);
      return {
        position: add({ x: 0, y: 0 }, position, env.surfaceKm / magnitude(position)),
        velocity: add(next.velocity, add(motion.velocity, next.velocity, -1), hit),
        dryKg: next.dryKg,
        fuelKg: Math.max(0, next.fuelKg - flow * dt * hit),
        ...(next.powerWh !== undefined ? { powerWh: Math.max(0, Math.min(Math.max(full, next.powerWh), next.powerWh - drainWhS * dt * hit)) } : {}),
        ...(next.kit ? { kit: next.kit } : {}),
        ...(next.life ? { life: next.life } : {}),
        ...(next.order ? { order: next.order } : {}),
        ...(next.result ? { result: next.result } : {}),
        ...(next.mission ? { mission: next.mission } : {}),
        impact: true,
      };
    }
    Object.assign(next, motion);
    next.fuelKg = dt === untilEmpty ? 0 : Math.max(0, next.fuelKg - flow * dt);
    if (next.powerWh !== undefined) next.powerWh = dt === untilFlat ? 0 : Math.max(0, Math.min(Math.max(full, next.powerWh), next.powerWh - drainWhS * dt));
    if (next.powerWh === 0) {
      delete next.plan;
      delete next.ascentS;
      delete next.shot;
    }
    if (burn && dt < untilCutoff && next.fuelKg > 0 && next.powerWh !== 0) next.burn = { ...burn, remainingS: untilCutoff - dt };
    else delete next.burn;
    remaining -= dt;
  }
  return remaining > 0 ? null : next;
}
