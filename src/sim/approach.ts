/**
 * ASTEROİT-1 B (DEC-0141): the last part of a way to a small body, flown and not told. An asteroid is met, not orbited into: its
 * sphere is crossed within minutes, so the craft brakes against the meeting speed while it still belongs to the planet or the
 * star, stops at a distance, and then flies by its engine: into a slow orbit, or down to a place that turns away under it.
 *
 * There is no air to brake in and hardly any weight to stand by: a craft stays where it touches only if its anchor grips
 * (or if the body is heavy enough for legs); else it is thrown back and withdraws. The same minute is flown in every forecast.
 *
 * APPROXIMATION: a point mass in the plane, throttled thrust, a mass-less target in the frame of the body both turn round.
 */
import { TICK_SECONDS } from './constants';
import { sectorOf } from './coords';
import { atan2Turns, TAU, turnDiff, wrapTurns } from './dmath';
import { into, type Well } from './gravity';
import { groundKm, pullLimit, stand } from './landing';
import type { Goal } from './mission';
import { rotationAt, type Vec2 } from './orbit';
import { bodyGm } from './physics';
import { engineOf } from './orbitManeuver';
import { flightOrbit, scheduleBurn, stepFlight, type CraftKit, type FlightEnvironment, type Spaceflight } from './spaceflight';
import { terrainSlope } from './terrainQuery';
import type { Body } from './types';

const size = (v: Vec2): number => Math.sqrt(v.x * v.x + v.y * v.y);
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;

export const isSmall = (b: Pick<Body, 'kind'> | undefined): boolean => b?.kind === 'asteroid';
/** Distance from the centre (km) at which a craft stops before it goes on by its engine. */
const holdKm = (w: Well): number => Math.max(1.6 * w.body.radiusKm, 0.45 * w.soiKm);
/** Share of its thrust a craft plans to brake with. */
const PLAN_SHARE = 0.75;
/** Slowest and fastest it moves about near the body (km/s). */
const CREEP = 0.0004;
const HASTE = 0.04;

/** What the ground of a body does to something that rests on it (m/s²): its pull less the swing of its turning. */
export function restG(body: Pick<Body, 'radiusKm' | 'surfaceKind' | 'rotationPeriodS'>): number {
  const w = body.rotationPeriodS === 0 ? 0 : TAU / body.rotationPeriodS;
  return 1000 * (bodyGm(body) / (body.radiusKm * body.radiusKm) - w * w * body.radiusKm);
}
/** Under this pull (m/s²) legs alone do not hold a craft: it bounces off. */
export const LEG_G = 0.05;
/** Hardest contact (m/s) and steepest ground an anchor takes. */
export const ANCHOR_MS = 2;
export const ANCHOR_SLOPE = 0.9;
/** Why a craft would not stay on the ground of a small body (null: it stays). */
export function gripIssue(kit: CraftKit | undefined, massKg: number, body: Body, slope: number): string | null {
  const g = restG(body);
  if (kit?.anchorN) {
    if (slope > ANCHOR_SLOPE) return `yamaç çok dik (%${Math.round(slope * 100)}): kıskaç tutunamaz, başka karo seçin`;
    // Where the body turns so fast that the ground would throw it off, the anchor has to hold the whole craft.
    if (-g * massKg > kit.anchorN) return `cisim çok hızlı dönüyor: savrulma ${(-g * massKg / 1000).toFixed(1)} kN, kıskaç ${(kit.anchorN / 1000).toFixed(0)} kN tutar`;
    return null;
  }
  if (g < LEG_G) return 'çekim çok zayıf: ayak yere tutunamaz, araç seker; kıskaç (ankraj) gerekir';
  if (!kit?.legsKg) return 'kıskaç ya da iniş ayağı gerekir';
  return slope > 0.35 ? `zemin çok dik (%${Math.round(slope * 100)}): başka karo seçin` : null;
}

const pull = (gm: number, p: Vec2): Vec2 => {
  const r = size(p);
  const k = -gm / (r * r * r);
  return { x: k * p.x, y: k * p.y };
};
const mostOf = (s: Spaceflight): number => (0.95 * Math.min(engineOf(s).thrustN, pullLimit(s.kit) * (s.dryKg + s.fuelKg))) / (1000 * (s.dryKg + s.fuelKg));
/** Asks the engine for an acceleration (km/s²) for a while; falls on without propellant or electricity. */
function push(s: Spaceflight, a: Vec2, most: number, dt: number): Spaceflight {
  const want = size(a);
  if (!(want > 1e-9) || s.fuelKg < 0.01 || s.powerWh === 0) return s;
  const mass = s.dryKg + s.fuelKg;
  const thrust = 1000 * mass * Math.min(want, most);
  const { exhaustKms } = engineOf(s);
  return scheduleBurn(s, a, thrust, exhaustKms, Math.min(dt, ((s.fuelKg * 1000 * exhaustKms) / thrust) * (1 - 1e-14))) ?? s;
}

/** Seconds a craft on its way may surely fall on before it has to look at the target again. */
export function untilBrake(s: Spaceflight, at: Well, to: Well, t: number): number {
  const m = into(to, s, t);
  const d = size(m.position) - holdKm(to);
  if (d <= 0) return 0;
  const v = size(m.velocity);
  const stop = (v * v) / (2 * PLAN_SHARE * mostOf(s));
  // Neither its own speed nor the target's changes by more than the pull of what both turn round.
  const r = Math.max(at.env.surfaceKm, size(s.position) - d);
  const g = (2 * at.gm) / (r * r);
  const free = Math.max(0, d - 1.3 * stop);
  return free / (v + Math.sqrt(2 * g * free) + 1e-6);
}

/** On the way: falls until it is time, then brakes to rest beside the target. */
function meet(s0: Spaceflight, at: Well, to: Well, env: FlightEnvironment, from: number, seconds: number): Spaceflight | null {
  let s = s0;
  const hold = holdKm(to);
  for (let done = 0; done < seconds; ) {
    const t = from + done;
    const m = into(to, s, t);
    const d = size(m.position);
    const v = size(m.velocity);
    const most = mostOf(s);
    const e = { x: (m.position.x * (d - hold)) / d, y: (m.position.y * (d - hold)) / d };
    const D = size(e);
    const closing = -dot(m.position, m.velocity) / d;
    const left = seconds - done;
    let dt = Math.min(left, 4);
    let burn: Vec2 | null = null;
    if (v > 0.03 && closing > 0) {
      const need = (v * v) / (2 * Math.max(0.01, d > hold ? D : 0.01));
      if (need < PLAN_SHARE * most) dt = Math.min(left, Math.max(1, ((D - (v * v) / (2 * PLAN_SHARE * most)) / v) * 0.98));
      else {
        const tg = Math.max(6, (2 * D) / v);
        burn = { x: (-6 * e.x) / (tg * tg) - (4 * m.velocity.x) / tg, y: (-6 * e.y) / (tg * tg) - (4 * m.velocity.y) / tg };
        // Late, or nearly there: all it has against the way it moves.
        if (need > most || d <= hold) burn = { x: (-m.velocity.x / v) * most, y: (-m.velocity.y / v) * most };
      }
    } else if (d > 40 * to.soiKm) {
      // Far off and not coming nearer yet: on many ways the two first draw apart. Long after the time it is a miss.
      const eta = s.mission!.etaS;
      return stepFlight(eta > 0 && t > eta + 20 * 86_400 ? { ...s, mission: { ...s.mission!, fault: true } } : s, env, left);
    } else if (v > 0.03) {
      burn = { x: (-m.velocity.x / v) * most, y: (-m.velocity.y / v) * most };
    } else {
      const k = 1 / 45;
      const vmax = Math.min(HASTE, D * k);
      const want = { x: (-e.x / Math.max(D, 1e-9)) * vmax, y: (-e.y / Math.max(D, 1e-9)) * vmax };
      burn = { x: (want.x - m.velocity.x) / 12, y: (want.y - m.velocity.y) / 12 };
    }
    let craft = s;
    if (burn) {
      // Both fall round the same body: only the difference has to be made up for.
      const a = pull(at.gm, s.position);
      const b = pull(at.gm, { x: s.position.x - m.position.x, y: s.position.y - m.position.y });
      craft = push(s, { x: burn.x - a.x + b.x, y: burn.y - a.y + b.y }, most, dt);
      if (s.fuelKg < 0.01 || s.powerWh === 0) return stepFlight({ ...s, mission: { ...s.mission!, fault: true } }, env, left);
    }
    const next = stepFlight(craft, env, dt);
    if (!next || next.impact) return next;
    s = next;
    delete s.burn;
    done += dt;
  }
  return s;
}

/** Whether a craft goes round the body as slowly and as roundly as its mission asks. */
export function parkedAt(s: Spaceflight, w: Well, altitudeKm: number): boolean {
  const o = flightOrbit(s, w.gm);
  const r = w.body.radiusKm + altitudeKm;
  return !!o && o.apoapsisKm !== null && Math.abs(o.periapsisKm - r) < 0.06 * r && Math.abs(o.apoapsisKm - r) < 0.06 * r;
}

/** Near the body: flown by hand, in height and direction, to an orbit or to the ground. */
function hover(s0: Spaceflight, w: Well, env: FlightEnvironment, goal: Goal, from: number, seconds: number): Spaceflight | null {
  const body = w.body;
  const spin = body.rotationPeriodS === 0 ? 0 : (body.spin * TAU) / body.rotationPeriodS;
  let s = s0;
  const park = body.radiusKm + goal.altitudeKm;
  for (let done = 0; done < seconds; ) {
    const t = from + done;
    const r = size(s.position);
    const up = { x: s.position.x / r, y: s.position.y / r };
    const east = { x: -up.y, y: up.x };
    const vr = dot(s.velocity, up);
    const vt = dot(s.velocity, east);
    const angle = wrapTurns(atan2Turns(up.y, up.x) - rotationAt(body, t));
    const ground = body.radiusKm + groundKm(body, angle);
    if (goal.op === 'orbit' && r - ground < 0.9e-3) {
      // It lets go of the ground: its anchor stood a metre deep.
      const k = (ground + 1e-3) / r;
      s = { ...s, position: { x: s.position.x * k, y: s.position.y * k } };
      if (s.fuelKg >= 0.01 && s.powerWh !== 0) continue;
    }
    const most = mostOf(s);
    const left = seconds - done;
    if (goal.op === 'orbit' && parkedAt(s, w, goal.altitudeKm)) return stepFlight(s, env, left);
    if (s.fuelKg < 0.01 || s.powerWh === 0) return stepFlight({ ...s, mission: { ...s.mission!, fault: true } }, { ...env, surfaceKm: Math.min(r, ground) }, left);
    const speedTo = (d: number, slow: number) => Math.sign(d) * Math.min(HASTE, Math.abs(d) / slow, Math.sqrt(0.3 * most * Math.abs(d)));
    let wantR: number;
    let wantT: number;
    let dt = Math.min(left, 5);
    if (goal.op === 'orbit') {
      wantR = speedTo(park - r, 90);
      wantT = (spin < 0 ? -1 : 1) * Math.sqrt(w.gm / r);
    } else {
      const off = turnDiff(goal.angle!, angle) * TAU * r;
      const h = r - ground;
      // First round to the place, clear of the lumps; then straight down on it, slower and slower.
      const wait = body.radiusKm + groundKm(body, goal.angle!) + Math.max(0.35, 0.18 * body.radiusKm);
      const over = Math.abs(off) < 0.02 + 0.12 * h;
      wantT = spin * r + speedTo(off, over ? 20 : 60);
      wantR = over ? -Math.max(CREEP, Math.min(0.012, h / 70)) : speedTo(wait - r, 70);
      if (h < 0.15) dt = Math.min(left, h < 0.02 ? 1 : 2);
    }
    const g = env.gm / (r * r);
    const tau = 10;
    const ar = (wantR - vr) / tau + g - (vt * vt) / r;
    const at = (wantT - vt) / tau + (vr * vt) / r;
    const craft = push(s, { x: ar * up.x + at * east.x, y: ar * up.y + at * east.y }, most, dt);
    const next = stepFlight(craft, { ...env, surfaceKm: ground, atmosphereTopKm: ground }, dt);
    if (!next) return null;
    if (next.impact) return contact(next, w, goal, t + dt, s);
    s = next;
    delete s.burn;
    done += dt;
  }
  return s;
}

/** At the ground: held, thrown back, or a wreck. */
function contact(s: Spaceflight, w: Well, goal: Goal, t: number, before: Spaceflight): Spaceflight {
  const body = w.body;
  const r = size(s.position);
  const up = { x: s.position.x / r, y: s.position.y / r };
  const east = { x: -up.y, y: up.x };
  const spin = body.rotationPeriodS === 0 ? 0 : (body.spin * TAU) / body.rotationPeriodS;
  const vr = dot(s.velocity, up);
  const vh = dot(s.velocity, east) - spin * r;
  const speedMs = 1000 * Math.sqrt(vr * vr + vh * vh);
  const angle = wrapTurns(atan2Turns(up.y, up.x) - rotationAt(body, t));
  const slope = Math.abs(terrainSlope(body, angle, 0.02 / (TAU * body.radiusKm)));
  const kept: Spaceflight = { ...s, ...(before.mission ? { mission: before.mission } : {}) };
  delete kept.burn;
  delete kept.land;
  if (speedMs > 8 || body.surfaceKind !== 'rocky') return kept;
  const { impact: _i, ...whole } = kept;
  if (goal.op === 'land' && speedMs <= ANCHOR_MS && !gripIssue(s.kit, s.dryKg + s.fuelKg, body, slope))
    return stand({ ...whole, landed: { sector: sectorOf(angle, body.sectors.length), angle, speedMs, ...(s.kit?.anchorN ? { held: true as const } : {}) } }, body, t);
  // It touched and did not stay: off again with a third of the speed, and up to a safe height.
  const out = Math.max(0.0005, -0.35 * vr);
  const v = { x: s.velocity.x + (out - vr) * up.x, y: s.velocity.y + (out - vr) * up.y };
  const lift = 1 + 0.002 / r;
  return { ...whole, position: { x: s.position.x * lift, y: s.position.y * lift }, velocity: v, mission: { ...before.mission!, fault: true, goal: { body: goal.body, op: 'orbit', altitudeKm: goal.altitudeKm } } };
}

/** One minute (or what is left of it) of a craft without burns ahead whose mission leads to a small body. */
export function approachMinute(s: Spaceflight, at: Well, to: Well, env: FlightEnvironment, goal: Goal, from: number, seconds = TICK_SECONDS): Spaceflight | null {
  return at === to ? hover(s, to, env, goal, from, seconds) : meet(s, at, to, env, from, seconds);
}
/** Whether a mission without burns ahead still has something to fly near its small body. */
export function approachOver(s: Spaceflight, at: Well, goal: Goal): boolean {
  const m = s.mission!;
  if (at.id !== goal.body) return !!m.fault;
  return parkedAt(s, at, goal.altitudeKm) ? goal.op === 'orbit' : !!m.fault && (s.fuelKg < 0.01 || s.powerWh === 0);
}
