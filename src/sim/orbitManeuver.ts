import { TICK_SECONDS } from './constants';
import { availableDeltaV, flightOrbit, MAX_PLAN_WAIT_S, scheduleBurn, stepFlight, type Burn, type FlightEnvironment, type Spaceflight } from './spaceflight';
import type { Vec2 } from './orbit';

/** The engine a craft burns with in space: that of its design, or the first probe's. */
export const engineOf = (s: Pick<Spaceflight, 'kit'>): { thrustN: number; exhaustKms: number; flow: number } => {
  const thrustN = s.kit?.thrustN ?? 100_000;
  const exhaustKms = s.kit?.exhaustKms ?? 5;
  return { thrustN, exhaustKms, flow: thrustN / (1000 * exhaustKms) };
};
const SAFETY_KM = 20;
const magnitude = (v: Vec2) => Math.sqrt(v.x * v.x + v.y * v.y);
const radialMotion = (s: Spaceflight) => s.position.x * s.velocity.x + s.position.y * s.velocity.y;

export interface OrbitPlan {
  targetAltitudeKm: number;
  waitS: number;
  second: Burn;
}

type Rejected = { ok: false; reason: string };
export type ManeuverPreview = Rejected | {
  ok: true;
  flight: Spaceflight;
  arrived: Spaceflight;
  totalS: number;
  waitS: number;
  usedKg: number;
  requiredKms: number;
  remainingKms: number;
};

function simulate(start: Spaceflight, env: FlightEnvironment, seconds: number): Spaceflight | null {
  let state: Spaceflight | null = start;
  for (let left = seconds; left > 0; left -= TICK_SECONDS) {
    state = stepFlight(state, env, Math.min(left, TICK_SECONDS));
    if (!state || state.impact) return null;
  }
  return state;
}

function tangential(state: Spaceflight): Vec2 {
  const radius = magnitude(state.position);
  const sign = state.position.x * state.velocity.y - state.position.y * state.velocity.x < 0 ? -1 : 1;
  return { x: -sign * state.position.y / radius, y: sign * state.position.x / radius };
}

export function startForDeltaV(state: Spaceflight, delta: Vec2): Spaceflight | null {
  const speed = magnitude(delta);
  const { thrustN: MANEUVER_THRUST_N, exhaustKms: EXHAUST_KMS, flow: FLOW_KG_S } = engineOf(state);
  if (speed < 0.000001 || speed > availableDeltaV(state.dryKg, state.fuelKg, EXHAUST_KMS)) return null;
  let lo = 0;
  let hi = Math.min(3600, (state.fuelKg / FLOW_KG_S) * (1 - 1e-14));
  const spentDelta = (s: number) => availableDeltaV(state.dryKg + state.fuelKg - s * FLOW_KG_S, s * FLOW_KG_S, EXHAUST_KMS);
  if (spentDelta(hi) < speed) return null;
  for (let n = 0; n < 36; n++) {
    const mid = (lo + hi) / 2;
    if (spentDelta(mid) < speed) lo = mid;
    else hi = mid;
  }
  return scheduleBurn(state, delta, MANEUVER_THRUST_N, EXHAUST_KMS, hi);
}

function flightIssue(state: Spaceflight): string | null {
  return state.impact ? 'sonda yüzeye çarptı' : state.powerWh === 0 ? 'sondanın elektrik enerjisi tükendi'
    : state.ascentS !== undefined ? 'sonda hâlâ kalkışta' : state.plan || state.burn ? 'bir manevra zaten yürütülüyor' : null;
}

function safeOrbit(state: Spaceflight, env: FlightEnvironment) {
  const orbit = flightOrbit(state, env.gm);
  return orbit?.apoapsisKm != null && orbit.periapsisKm > env.atmosphereTopKm + SAFETY_KM ? orbit : null;
}

function summary(start: Spaceflight, flight: Spaceflight, arrived: Spaceflight, totalS: number, waitS = 0): ManeuverPreview {
  const usedKg = start.fuelKg - arrived.fuelKg;
  const EXHAUST_KMS = engineOf(start).exhaustKms;
  const dryWithRemaining = start.dryKg + arrived.fuelKg;
  return {
    ok: true, flight, arrived, totalS, waitS, usedKg,
    requiredKms: availableDeltaV(dryWithRemaining, usedKg, EXHAUST_KMS),
    remainingKms: availableDeltaV(start.dryKg, arrived.fuelKg, EXHAUST_KMS),
  };
}

/** Manual node in the local tangent/radial basis. It cannot target other bodies. */
export function manualManeuver(start: Spaceflight, env: FlightEnvironment, alongKms: number, radialKms: number): ManeuverPreview {
  const issue = flightIssue(start);
  if (issue) return { ok: false, reason: issue };
  if (!safeOrbit(start, env) || ![alongKms, radialKms].every(Number.isFinite)) return { ok: false, reason: 'önce güvenli park yörüngesi gerekli' };
  const r = magnitude(start.position);
  const t = tangential(start);
  const flight = startForDeltaV(start, { x: alongKms * t.x + radialKms * start.position.x / r, y: alongKms * t.y + radialKms * start.position.y / r });
  if (!flight) return { ok: false, reason: 'geçersiz manevra veya yetersiz yakıt' };
  const seconds = flight.burn!.remainingS;
  const arrived = simulate(flight, env, seconds);
  if (!arrived || arrived.powerWh === 0 || !safeOrbit(arrived, env)) return { ok: false, reason: 'uyarı: yetersiz elektrik veya güvensiz yörünge' };
  return summary(start, flight, arrived, seconds);
}

/** Follow the transfer ellipse to the requested apsis. Motion during the last bracket is recomputed at its root. */
function nextApsis(start: Spaceflight, env: FlightEnvironment, raised: boolean): { state: Spaceflight; waitS: number } | null {
  const side = raised ? 1 : -1;
  const orbit = flightOrbit(start, env.gm);
  const limit = Math.min(MAX_PLAN_WAIT_S, orbit?.periodS ?? 0);
  let state = start;
  for (let waited = 0; waited < limit; waited += TICK_SECONDS) {
    const next = stepFlight(state, env);
    if (!next || next.impact) return null;
    if (side * radialMotion(state) > 0 && side * radialMotion(next) <= 0) {
      let lo = 0;
      let hi = TICK_SECONDS;
      for (let n = 0; n < 22; n++) {
        const mid = (lo + hi) / 2;
        const at = stepFlight(state, env, mid)!;
        if (side * radialMotion(at) > 0) lo = mid;
        else hi = mid;
      }
      return { state: stepFlight(state, env, hi)!, waitS: waited + hi };
    }
    state = next;
  }
  return null;
}

/** Preview two finite burns: set the opposite apsis, wait there, circularize. */
export function automaticManeuver(start: Spaceflight, env: FlightEnvironment, altitudeKm: number): ManeuverPreview {
  const unavailable = (reason: string): Rejected => ({ ok: false, reason });
  const issue = flightIssue(start);
  if (issue) return unavailable(issue);
  const { thrustN: MANEUVER_THRUST_N, exhaustKms: EXHAUST_KMS, flow: FLOW_KG_S } = engineOf(start);
  const initialOrbit = safeOrbit(start, env);
  if (!initialOrbit || initialOrbit.eccentricity > 0.03) return unavailable('önce güvenli ve daireye yakın park yörüngesi gerekli');
  const safety = env.atmosphereTopKm + SAFETY_KM;
  const target = env.surfaceKm + altitudeKm;
  const radius = magnitude(start.position);
  if (!Number.isFinite(altitudeKm) || target <= safety || altitudeKm > 2500) return unavailable('hedef irtifa güvenli yerel sınırın dışında');
  if (Math.abs(target - radius) < 30) return unavailable('en az 30 km irtifa farkı seçin');
  const raised = target > radius;
  const sign = raised ? 1 : -1;
  const tangent = tangential(start);
  const direction = { x: sign * tangent.x, y: sign * tangent.y };
  const limit = Math.min(3600, start.fuelKg / FLOW_KG_S * (1 - 1e-14));
  let lo = 0;
  let hi = limit;
  let first: Spaceflight | null = null;
  let transfer: Spaceflight | null = null;
  for (let n = 0; n < 30; n++) {
    const dt = (lo + hi) / 2;
    const atStart = scheduleBurn(start, direction, MANEUVER_THRUST_N, EXHAUST_KMS, dt);
    const atEnd = atStart && simulate(atStart, env, dt);
    const orbit = atEnd && flightOrbit(atEnd, env.gm);
    const opposite = raised ? (orbit?.apoapsisKm ?? Infinity) : (orbit?.periapsisKm ?? 0);
    if (sign * (opposite - target) < 0) lo = dt;
    else hi = dt;
    if (atStart && atEnd && Math.abs(opposite - target) < 0.05) {
      first = atStart;
      transfer = atEnd;
      break;
    }
  }
  if (!first || !transfer) return unavailable('hedef apsise erişilemiyor: irtifayı veya yakıtı kontrol edin');
  if (!safeOrbit(transfer, env)) return unavailable('transfer elipsi atmosferi kesiyor');
  const far = nextApsis(transfer, env, raised);
  if (!far) return unavailable('bekleme penceresi yerel planın dışında');
  const tangentAtFar = tangential(far.state);
  const circular = Math.sqrt(env.gm / magnitude(far.state.position));
  const second = startForDeltaV(far.state, { x: circular * tangentAtFar.x - far.state.velocity.x, y: circular * tangentAtFar.y - far.state.velocity.y });
  if (!second) return unavailable('daireselleştirme için yakıt yetersiz');
  const seconds = first.burn!.remainingS + far.waitS + second.burn!.remainingS;
  const flight = { ...first, plan: { targetAltitudeKm: altitudeKm, waitS: far.waitS, second: second.burn! } };
  // Re-run across game-tick boundaries, just like the host. This is the displayed prediction.
  let arrived: Spaceflight | null = flight;
  for (let n = 0; n < Math.ceil(seconds / TICK_SECONDS) && arrived; n++) arrived = stepManeuver(arrived, env);
  const final = arrived && safeOrbit(arrived, env);
  if (!arrived || arrived.powerWh === 0 || arrived.plan || arrived.burn || !final || final.eccentricity > 0.02 || Math.abs((final.apoapsisKm! + final.periapsisKm) / 2 - target) > 35)
    return unavailable('sonlu yanmalarla güvenli daireselleştirme sağlanamıyor');
  return summary(start, flight, arrived, seconds, far.waitS);
}

/** The plan stores the same two inertial burns and their wait, across ticks and saves. */
export function stepManeuver(initial: Spaceflight, env: FlightEnvironment): Spaceflight | null {
  if (!initial.plan) return stepFlight(initial, env);
  let craft = initial;
  let left = TICK_SECONDS;
  const active = craft.burn?.remainingS ?? 0;
  if (active > 0) {
    const dt = Math.min(active, left);
    const next = stepFlight(craft, env, dt);
    if (!next || next.impact) return next;
    left -= dt;
    craft = next;
  }
  if (left <= 0) return craft;
  if (!craft.plan) return stepFlight(craft, env, left);
  const plan = craft.plan!;
  const waited = Math.min(plan.waitS, left);
  const coast = stepFlight(craft, env, waited);
  if (!coast || coast.impact) return coast;
  left -= waited;
  if (!coast.plan) return stepFlight(coast, env, left);
  if (left <= 0) return { ...coast, plan: { ...plan, waitS: plan.waitS - waited } };
  const next = { ...coast };
  delete next.plan;
  const burn = plan.second;
  const fuel = next.fuelKg;
  // The second burn keeps its preflight vector. Recheck actual mass and fuel when it starts.
  if (fuel < engineOf(next).flow * burn.remainingS) return stepFlight(next, env, left);
  return stepFlight({ ...next, burn }, env, left);
}

export function coastPreview(start: Spaceflight, env: FlightEnvironment, delayS: number): Spaceflight | null {
  if (!Number.isFinite(delayS) || delayS < 0 || delayS > MAX_PLAN_WAIT_S) return null;
  return simulate(start, env, delayS);
}

/** Queue one future manual node. Waiting uses the same step size as live ticks. */
export function futureManeuver(start: Spaceflight, env: FlightEnvironment, alongKms: number, radialKms: number, delayTicks: number): ManeuverPreview {
  const issue = flightIssue(start);
  if (issue) return { ok: false, reason: issue };
  const delayS = delayTicks * TICK_SECONDS;
  const future = coastPreview(start, env, delayS);
  if (!future) return { ok: false, reason: 'bekleme sırasında güvenli konum hesaplanamadı' };
  const plan = manualManeuver(future, env, alongKms, radialKms);
  if (!plan.ok || delayTicks === 0) return plan;
  const orbit = flightOrbit(plan.arrived, env.gm)!;
  const targetAltitudeKm = (orbit.periapsisKm + orbit.apoapsisKm!) / 2 - env.surfaceKm;
  return {
    ...plan, totalS: plan.totalS + delayS, waitS: delayS,
    flight: { ...start, plan: { waitS: delayS, targetAltitudeKm, second: plan.flight.burn! } },
  };
}
