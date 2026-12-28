/** Guidance for the one uncrewed YÖRÜNGE-1 probe. The same steps run in preflight and live play. */
import { TICK_SECONDS } from './constants';
import { cosTurns, sinTurns, TAU } from './dmath';
import { rotationAt, type Vec2 } from './orbit';
import { envOf, rhoAt } from './physics';
import { stepManeuver } from './orbitManeuver';
import { ASCENT_LIMIT_S, SHOT_LIMIT_S, flightEnvironment, flightOrbit, KG_PER_TONNE, dropBoost, scheduleBurn, stepFlight, type CraftKit, type FlightEnvironment, type Spaceflight } from './spaceflight';
import type { Body } from './types';

export const PROBE_DRY_KG = 6 * KG_PER_TONNE;
export const PROBE_FUEL_T = 67;
export const PROBE_THRUST_N = 2_200_000;
export const PROBE_EXHAUST_KMS = 5;
export const PROBE_BATTERY_WH = 8000;

const magnitude = (v: Vec2) => Math.sqrt(v.x * v.x + v.y * v.y);
const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;

/** Take-off engine of a craft: that of its design, or the first probe's. */
const liftOf = (s: Pick<Spaceflight, 'kit'>) => ({ liftN: s.kit?.boost?.liftN || s.kit?.liftN || s.kit?.thrustN || PROBE_THRUST_N, exhaustKms: s.kit?.boost?.exhaustKms ?? s.kit?.exhaustKms ?? PROBE_EXHAUST_KMS, maxG: s.kit?.maxG ?? Infinity });

const ENVS = new WeakMap<Body, { air: ReturnType<typeof envOf>; env: FlightEnvironment }>();
/** Gravity, ground and air of a body for a craft; asked for every craft every minute, so one answer per body and climate. */
export function probeEnvironment(body: Body): FlightEnvironment {
  const air = envOf(body);
  const had = ENVS.get(body);
  if (had?.air === air) return had.env;
  const angularSpeed = body.rotationPeriodS === 0 ? 0 : (body.spin * TAU) / body.rotationPeriodS;
  const env = Object.freeze({ ...flightEnvironment(body), drag: Object.freeze({ angularSpeed, areaM2: 2, densityAt: (h: number) => rhoAt(air, h) }) });
  ENVS.set(body, { air, env });
  return env;
}

const KITS = new WeakMap<CraftKit, { base: FlightEnvironment; env: FlightEnvironment }>();
/** The same for one craft: its own frontal area. */
export function craftEnvironment(body: Body, craft: Pick<Spaceflight, 'kit'>): FlightEnvironment {
  const base = probeEnvironment(body);
  const kit = craft.kit;
  if (!kit || !base.drag) return base;
  const had = KITS.get(kit);
  if (had?.base === base) return had.env;
  const env = Object.freeze({ ...base, drag: Object.freeze({ ...base.drag, areaM2: kit.areaM2 }) });
  KITS.set(kit, { base, env });
  return env;
}

export function probeAtSite(body: Body, surfaceAngle: number, elevationM: number, timeS: number): Spaceflight {
  const angle = surfaceAngle + rotationAt(body, timeS);
  const radius = body.radiusKm + Math.max(0, elevationM) / 1000;
  const surfaceSpeed = body.rotationPeriodS === 0 ? 0 : (body.spin * TAU * radius) / body.rotationPeriodS;
  return {
    position: { x: radius * cosTurns(angle), y: radius * sinTurns(angle) },
    velocity: { x: -surfaceSpeed * sinTurns(angle), y: surfaceSpeed * cosTurns(angle) },
    fuelKg: PROBE_FUEL_T * KG_PER_TONNE, dryKg: PROBE_DRY_KG, powerWh: PROBE_BATTERY_WH, ascentS: 0,
  };
}

/** Height a rising craft is held at (km): clear of the air; where there is none, only clear of the mountains. */
const altitudeTarget = (env: FlightEnvironment) => (env.atmosphereTopKm > env.surfaceKm ? Math.max(180, env.atmosphereTopKm - env.surfaceKm + 115) : 80);
const startGravity = (env: FlightEnvironment) => (1000 * env.gm) / (env.surfaceKm * env.surfaceKm);

function guidedBurn(craft: Spaceflight, env: FlightEnvironment, dt: number): Spaceflight {
  const radius = magnitude(craft.position);
  const altitude = radius - env.surfaceKm;
  const target = altitudeTarget(env);
  const radial = { x: craft.position.x / radius, y: craft.position.y / radius };
  const tangent = { x: -radial.y, y: radial.x };
  const vr = dot(craft.velocity, radial);
  const vt = dot(craft.velocity, tangent);
  const circular = Math.sqrt(env.gm / radius);
  // Without air there is nothing to climb out of: it turns along the ground at once and rises on its way round.
  const bare = env.atmosphereTopKm <= env.surfaceKm;
  const insert = altitude > (bare ? 3 : target - 35) || vt > circular / 2;
  const goalVr = Math.max(-0.5, Math.min(bare ? 0.15 : 1.1, (target - altitude) / 65));
  const aRadial = (goalVr - vr) / 12 + env.gm / (radius * radius) - (vt * vt) / radius;
  const aTangent = insert ? (circular - vt) / 15 + (vr * vt) / radius : 0;
  const direction = { x: radial.x * aRadial + tangent.x * aTangent, y: radial.y * aRadial + tangent.y * aTangent };
  const engine = liftOf(craft);
  const mass = craft.dryKg + craft.fuelKg;
  const thrust = Math.min(engine.liftN, engine.maxG * mass, 1000 * magnitude(direction) * mass);
  const available = thrust > 0 ? (craft.fuelKg * engine.exhaustKms * 1000) / thrust : 0;
  return scheduleBurn(craft, direction, thrust, engine.exhaustKms, Math.min(available * (1 - 1e-14), dt)) ?? craft;
}

/** Height over the air (km) from which an orbit counts as safe, and that a thrown craft is held at. */
const CLEAR_KM = 25;
/** Seconds a thrown craft still coasts: its engine starts so that half of the burn lies before the top of its way. */
function untilInsertion(craft: Spaceflight, env: FlightEnvironment, apoKm: number): number {
  const r = magnitude(craft.position);
  const vr = dot(craft.position, craft.velocity) / r;
  const vt2 = Math.max(0, dot(craft.velocity, craft.velocity) - vr * vr);
  const fall = env.gm / (r * r) - vt2 / r;
  // Out of the thick air first: thrust there only heats it.
  if (vr > 0.02 && env.drag && env.drag.densityAt(r - env.surfaceKm) > 0.002) return 2;
  if (vr <= 0 || fall <= 0) return 0;
  const dv = Math.max(0, Math.sqrt(env.gm / apoKm) - (Math.sqrt(vt2) * r) / apoKm);
  const engine = liftOf(craft);
  const mass = craft.dryKg + craft.fuelKg;
  return vr / fall - (0.45 * 1000 * dv * mass) / Math.min(engine.liftN, engine.maxG * mass);
}
function insertionBurn(craft: Spaceflight, env: FlightEnvironment, dt: number): Spaceflight {
  const r = magnitude(craft.position);
  const radial = { x: craft.position.x / r, y: craft.position.y / r };
  const turn = craft.position.x * craft.velocity.y - craft.position.y * craft.velocity.x < 0 ? -1 : 1;
  const tangent = { x: -radial.y * turn, y: radial.x * turn };
  const vr = dot(craft.velocity, radial);
  const vt = dot(craft.velocity, tangent);
  const engine = liftOf(craft);
  const mass = craft.dryKg + craft.fuelKg;
  const most = Math.min(engine.liftN, engine.maxG * mass) / (1000 * mass);
  const hold = env.atmosphereTopKm + CLEAR_KM + 35;
  const goal = Math.max(-0.05, Math.min(0.5, (hold - r) / 65));
  // It is held up only as far as it would sink; what is left of the thrust goes along its way.
  const up = Math.min(0.85 * most, Math.max(0, (goal - vr) / 12 + env.gm / (r * r) - (vt * vt) / r));
  const along = Math.min(Math.sqrt(most * most - up * up), Math.max(0, (Math.sqrt(env.gm / r) - vt) / 8 + 0.0005));
  const thrust = Math.min(engine.liftN, 1000 * mass * Math.sqrt(up * up + along * along));
  const available = thrust > 0 ? (craft.fuelKg * engine.exhaustKms * 1000) / thrust : 0;
  return scheduleBurn(craft, { x: radial.x * up + tangent.x * along, y: radial.y * up + tangent.y * along }, thrust, engine.exhaustKms, Math.min(available * (1 - 1e-14), dt)) ?? craft;
}
/** A minute of a thrown craft: coasting, then the burn that closes the orbit. Without propellant it falls on its real way. */
function stepShot(initial: Spaceflight, env: FlightEnvironment): Spaceflight | null {
  let craft = initial;
  for (let time = 0; time < TICK_SECONDS; ) {
    const orbit = flightOrbit(craft, env.gm);
    const entered = orbit?.apoapsisKm != null && orbit.periapsisKm > env.atmosphereTopKm + CLEAR_KM;
    if (entered || craft.fuelKg < 0.01 || craft.ascentS! >= SHOT_LIMIT_S) {
      const free = { ...craft };
      delete free.ascentS;
      delete free.shot;
      return stepFlight(entered ? dropBoost(free) : free, env, TICK_SECONDS - time);
    }
    const wait = untilInsertion(craft, env, orbit?.apoapsisKm ?? env.atmosphereTopKm);
    const dt = Math.min(TICK_SECONDS - time, Math.max(2, Math.floor(wait)));
    const next = stepFlight(wait > 0 ? craft : insertionBurn(craft, env, dt), env, dt);
    if (!next || next.impact) return next;
    if (next.powerWh === 0) return stepFlight(next, env, TICK_SECONDS - time - dt);
    craft = { ...next, ascentS: craft.ascentS! + dt };
    time += dt;
  }
  return craft;
}

/** Once inserted, the engine stays off. Failure also coasts or impacts on its real trajectory. */
export function stepProbe(initial: Spaceflight, env: FlightEnvironment): Spaceflight | null {
  if (initial.ascentS === undefined || initial.impact) return stepManeuver(initial, env);
  if (initial.shot) return stepShot(initial, env);
  let craft = initial;
  const guidanceSeconds = 2;
  for (let time = 0; time < TICK_SECONDS; time += guidanceSeconds) {
    const altitude = magnitude(craft.position) - env.surfaceKm;
    const orbit = flightOrbit(craft, env.gm);
    const entered = orbit?.apoapsisKm != null && orbit.eccentricity < 0.012 && orbit.periapsisKm > env.atmosphereTopKm + 25
      && Math.abs(altitude - altitudeTarget(env)) < 40;
    if (entered || craft.fuelKg < 0.01 || craft.ascentS! >= ASCENT_LIMIT_S) {
      const coasting = { ...craft };
      delete coasting.ascentS;
      return stepFlight(entered ? dropBoost(coasting) : coasting, env, TICK_SECONDS - time);
    }
    const guided = guidedBurn(craft, env, guidanceSeconds);
    const next = stepFlight(guided, env, guidanceSeconds);
    if (!next || next.impact) return next;
    if (next.powerWh === 0) return stepFlight(next, env, TICK_SECONDS - time - guidanceSeconds);
    craft = { ...next, ascentS: craft.ascentS! + guidanceSeconds };
  }
  return craft;
}

export type AscentResult = { ok: true; ticks: number; parked: Spaceflight } | { ok: false; reason: string };

export function preflight(initial: Spaceflight, env: FlightEnvironment): AscentResult {
  if (!initial.shot && liftOf(initial).liftN / (initial.dryKg + initial.fuelKg) <= 1.3 * startGravity(env)) return { ok: false, reason: 'itki bu gövdenin yerçekimine yetmiyor' };
  let craft = initial;
  for (let ticks = 1; ticks <= (initial.shot ? SHOT_LIMIT_S : ASCENT_LIMIT_S) / TICK_SECONDS + 1; ticks++) {
    const next = stepProbe(craft, env);
    if (!next || next.impact) return { ok: false, reason: 'kalkış yüzeyle kesişiyor' };
    craft = next;
    if (craft.ascentS !== undefined) continue;
    const orbit = flightOrbit(craft, env.gm);
    if (orbit?.apoapsisKm != null && (initial.shot || orbit.eccentricity < 0.012) && orbit.periapsisKm > env.atmosphereTopKm + 25 && craft.fuelKg >= (craft.kit ? 20 : 200))
      return { ok: true, ticks, parked: craft };
    break;
  }
  return { ok: false, reason: 'güvenli park yörüngesi için itki veya yakıt yetersiz' };
}
