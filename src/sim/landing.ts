/**
 * UZAY-ARAÇ-1 D (DEC-0135): the last part of a way down, flown and not told: braking engine, air, parachute, ground. The craft
 * comes from an orbit whose lowest point lies near the chosen sector and is steered every few seconds. Whether it stands
 * afterwards is decided by its real speed at the ground and by what it stands on; too fast is a crash.
 *
 * APPROXIMATION: a point mass in the plane of the orbit, air at rest turning with the body, throttled thrust, and a heating
 * figure of ½ρv³ at the nose.
 */
import { TICK_SECONDS } from './constants';
import { sectorOf } from './coords';
import { atan2Turns, cosTurns, sinTurns, TAU, turnDiff, wrapTurns } from './dmath';
import type { Goal } from './mission';
import { rotationAt, type Vec2 } from './orbit';
import { scheduleBurn, stepFlight, type CraftKit, type FlightEnvironment, type Spaceflight } from './spaceflight';
import { terrainAt, terrainSlope } from './terrainQuery';
import type { Body } from './types';

/** On the way down: what has begun. */
export interface Landing {
  /** The braking burn over the target has started; the parachute is out. */
  brake?: true;
  chute?: true;
}
/** Standing on the ground: where (body-fixed direction), how fast it came down (m/s), since when. */
export interface Landed {
  sector: number;
  angle: number;
  speedMs: number;
  liquid?: true;
  /** ASTEROİT-1: held by its anchor on a small body. */
  held?: true;
}

const size = (v: Vec2): number => Math.sqrt(v.x * v.x + v.y * v.y);
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;

/** Heating a bare hull and a heat shield bear (W/m²). */
export const HEAT_BARE = 1e6;
export const HEAT_SHIELD = 1.5e9;
/** Steepest ground a craft stands on (rise over run). */
export const STAND_SLOPE = 0.35;
/** The parachute is let out below this speed (km/s) and opens only as far as this pull allows (m/s²). */
const CHUTE_KMS = 0.6;
const CHUTE_PULL = 25;
/** People aboard stand no more than this (m/s²). */
const CREW_PULL = 90;

/** Hardest pull of a craft with whoever is aboard. */
export const pullLimit = (kit: CraftKit | undefined): number => Math.min(kit?.maxG ?? 60, kit?.crew ? CREW_PULL : Infinity);
/** Engine for the way down: the same as for take-off where it has one. */
export const brakeN = (s: Pick<Spaceflight, 'kit'>): number => Math.max(s.kit?.liftN ?? 0, s.kit?.thrustN ?? 100_000);

/** Speed at the ground (m/s) a craft of this mass still stands: 0 where it cannot stand at all. */
export function touchLimit(kit: CraftKit | undefined, massKg: number, liquid: boolean): number {
  if (!kit) return 0;
  if (liquid) return kit.floats ? 15 : 0;
  if (kit.legsKg >= massKg) return 8;
  // A tough shell lies where it falls.
  return kit.maxG >= 300 ? 18 : 0;
}

/** Top of the ground or liquid (km over the datum) under a body-fixed direction. */
export function groundKm(body: Body, angle: number): number {
  const p = terrainAt(body, angle);
  // Below the datum the datum is the ground, as it is for a launch and for an impact (the map still draws the hollow).
  return Math.max(0, p.solidM ?? 0, p.liquidTopM ?? 0) / 1000;
}
/** The flattest place of a sector: body-fixed direction and slope there. */
export function restPlace(body: Body, sector: number): { angle: number; slope: number; liquid: boolean } {
  const n = body.sectors.length;
  const span = 0.4 / (TAU * body.radiusKm);
  let best = { angle: (sector + 0.5) / n, slope: Infinity, liquid: false };
  for (let k = 1; k < 16; k++) {
    const angle = (sector + k / 16) / n;
    const p = terrainAt(body, angle);
    const slope = p.liquid ? 0 : Math.abs(terrainSlope(body, angle, span));
    // Near the middle wins a tie.
    if (slope < best.slope - 1e-9 || (slope === best.slope && Math.abs(k - 8) < Math.abs((best.angle * n - sector) * 16 - 8))) best = { angle, slope, liquid: p.liquid };
  }
  return best;
}

/** Fall speed (m/s) at the ground with everything open. */
export function fallMs(kit: CraftKit | undefined, massKg: number, g: number, rho: number): number {
  const area = (kit?.areaM2 ?? 2) + (kit?.chuteM2 ?? 0);
  return rho > 0 ? Math.sqrt((2 * massKg * g) / (rho * area)) : Infinity;
}

/** Shortest braking (s): a stronger engine is throttled so that there is time to come down from the low pass. */
const BRAKE_S = 170;
/** Braking the guidance plans with (km/s²) at a speed over the ground, for an engine that can give `most`. */
export const brakeRate = (most: number, g: number, vh: number): number => Math.min(0.72 * Math.sqrt(Math.max(1e-12, most * most - Math.max(0, g) ** 2)), vh / BRAKE_S);

interface Local {
  r: number;
  /** Height over the ground below (km); ground there (km over the datum); body-fixed direction. */
  h: number;
  ground: number;
  angle: number;
  up: Vec2;
  east: Vec2;
  /** Over the ground: upward and eastward (km/s). */
  vr: number;
  vh: number;
  /** Upward pull that is left at this speed round the body (km/s²). */
  g: number;
}
function local(s: Spaceflight, body: Body, env: FlightEnvironment, t: number): Local {
  const r = size(s.position);
  const up = { x: s.position.x / r, y: s.position.y / r };
  const east = { x: -up.y, y: up.x };
  const angle = wrapTurns(atan2Turns(up.y, up.x) - rotationAt(body, t));
  const ground = r - body.radiusKm > 60 ? 0 : groundKm(body, angle);
  const vt = dot(s.velocity, east);
  return { r, h: r - body.radiusKm - ground, ground, angle, up, east, vr: dot(s.velocity, up), vh: vt - (env.drag?.angularSpeed ?? 0) * r, g: env.gm / (r * r) - (vt * vt) / r };
}

/** What the engine is asked for in this moment (km/s², up and east), or null to let it fall. */
function steer(s: Spaceflight, body: Body, L: Local, goal: Goal, land: Landing, most: number, rho: number, gm: number): { up: number; east: number; brake?: boolean } | null {
  const g0 = L.g;
  const pull = gm / (body.radiusKm * body.radiusKm);
  const speed = Math.sqrt(L.vr * L.vr + L.vh * L.vh);
  const settle = () => {
    const spare = Math.max(1e-5, most - g0);
    const curve = Math.sqrt(2 * 0.35 * spare * Math.max(0, L.h)) + 0.0012;
    const want = -Math.min(0.12, curve);
    // On the curve its own slowing is asked for beforehand, not only once the craft lags behind it.
    const feed = curve < 0.12 ? 0.35 * spare * ((curve - 0.0012) / curve) * Math.max(0, Math.min(1.5, -L.vr / curve)) : 0;
    const up = (want - L.vr) / 1.5 + g0 + feed;
    return { up: Math.max(0, Math.min(0.97 * most, up)), east: -L.vh / 3 };
  };
  if (rho > 0) {
    // Air does the work: the engine only takes off the rest just over the ground.
    if (most <= 1.05 * g0) return null;
    const stop = Math.max(0, speed * speed - 1e-6) / (2 * 0.6 * (most - g0));
    return L.h < stop + 0.03 && speed < 1 ? settle() : null;
  }
  const dir = L.vh < 0 ? -1 : 1;
  const D = dir * turnDiff(goal.angle!, L.angle) * TAU * (body.radiusKm + L.ground);
  const vh = Math.abs(L.vh);
  if (!land.brake) {
    const need = D > 0 ? (vh * vh) / (2 * D) : Infinity;
    // Not over there yet, or already past it by far: it goes on.
    if (need < brakeRate(most, 0.5 * pull, vh) && D > 0) return null;
    if (D <= -0.05 * TAU * body.radiusKm) return null;
  }
  const tg = D > 0 && vh > 1e-6 ? (2 * D) / vh : 0;
  if (tg < 14 || vh < 0.03) return { ...settle(), brake: true };
  const hover = 0.4;
  const up = (6 * (hover - L.h)) / (tg * tg) - (4 * L.vr) / tg + g0;
  return { up, east: (-dir * vh * vh) / (2 * D), brake: true };
}

/** Height (km) over which nothing on the way down looks at the ground, and one that no ground reaches. */
const CALM_KM = 60;
const HIGHEST_KM = 30;

/** One minute (or what is left of it) of the way down. */
export function landMinute(initial: Spaceflight, body: Body, base: FlightEnvironment, goal: Goal, from: number, seconds = TICK_SECONDS): Spaceflight | null {
  let s = initial;
  const limit = pullLimit(s.kit);
  const top = base.atmosphereTopKm;
  // Over the air and too high to steer (60 km, over ground that `local` calls level there): it only falls, step by step as below.
  const calm = Math.max(top, body.radiusKm + CALM_KM);
  const dip = base.surfaceKm <= top && top - body.radiusKm >= HIGHEST_KM ? (base.gm / (top * top)) * 10 : Infinity;
  for (let done = 0; done < seconds; ) {
    const r = size(s.position);
    if (r > calm && r - (size(s.velocity) + dip) * 10 > top) {
      const dt = Math.min(seconds - done, 10);
      const { burn: _b, ...free } = s;
      const next = stepFlight({ ...free, land: { ...s.land } }, base, dt);
      if (!next) return null;
      s = next;
      done += dt;
      continue;
    }
    const t = from + done;
    const L = local(s, body, base, t);
    const land: Landing = { ...s.land };
    const mass = s.dryKg + s.fuelKg;
    const rhoGround = base.drag?.densityAt(L.ground) ?? 0;
    const rho = L.r < base.atmosphereTopKm ? (base.drag?.densityAt(L.h + L.ground) ?? 0) : 0;
    const speed = Math.sqrt(L.vr * L.vr + L.vh * L.vh);
    const kit = s.kit;
    // Air that slows the craft to under 400 m/s by itself does the braking; thinner air only disturbs.
    const airy = fallMs(kit, mass, L.g > 0 ? L.g * 1000 : 0, rhoGround) < 400;
    if (0.5 * rho * (1000 * speed) ** 3 > (kit?.shield ? HEAT_SHIELD : HEAT_BARE)) return lost(s, body, L);
    if (kit?.chuteM2 && speed < CHUTE_KMS && rho > 0.002 && L.h < 14 && airy) land.chute = true;
    const press = 0.5 * rho * (1000 * speed) ** 2; // N/m²
    // It comes in broadside, a heat shield ahead: blunter than on its way up.
    const slim = kit?.areaM2 ?? 2;
    const broad = slim * (kit?.shield ? 8 : 3);
    // It turns out of the stream as far as the pull asks for.
    const bare = press > 0 ? Math.max(slim, Math.min(broad, (0.85 * limit * mass) / press)) : broad;
    if ((press * bare) / mass > limit) return lost(s, body, L);
    const open = land.chute && press > 0 ? Math.min(kit!.chuteM2, Math.max(0, (Math.min(CHUTE_PULL, 0.8 * limit) * mass) / press - bare)) : land.chute ? kit!.chuteM2 : 0;
    const most = Math.min(brakeN(s) / mass, 0.98 * limit) / 1000;
    const dt = Math.min(seconds - done, L.h > 30 ? 10 : L.h > 3 ? 2 : L.h > 0.3 ? 1 : L.h > 0.04 ? 0.5 : 0.25);
    let craft: Spaceflight = { ...s, land };
    if (s.fuelKg > 0.01 && s.powerWh !== 0 && L.h < 60) {
      const want = steer(s, body, L, goal, land, most, airy ? rho : 0, base.gm);
      if (want) {
        if (want.brake) land.brake = true;
        const up = Math.max(-0.5 * most, Math.min(0.97 * most, want.up));
        const rest = Math.sqrt(Math.max(0, most * most - up * up));
        const east = Math.max(-rest, Math.min(rest, want.east));
        const a = Math.sqrt(up * up + east * east);
        if (a > 1e-7) {
          const thrust = 1000 * a * mass;
          const exhaust = kit?.exhaustKms ?? 5;
          const flow = thrust / (1000 * exhaust);
          craft = scheduleBurn({ ...craft, land }, { x: up * L.up.x + east * L.east.x, y: up * L.up.y + east * L.east.y }, thrust, exhaust, Math.min(dt, (s.fuelKg / flow) * (1 - 1e-14))) ?? craft;
        }
      }
    }
    const surfaceKm = body.radiusKm + L.ground;
    const drag = base.drag && { ...base.drag, areaM2: bare + open, densityAt: (h: number) => base.drag!.densityAt(h + L.ground) };
    const env: FlightEnvironment = { ...base, surfaceKm, atmosphereTopKm: Math.max(surfaceKm, base.atmosphereTopKm), ...(drag ? { drag } : {}) };
    const next = stepFlight(craft, env, dt);
    if (!next) return null;
    if (next.impact) return touch(next, body, base, t + dt, s);
    s = next;
    delete s.burn;
    done += dt;
  }
  return s;
}
const lost = (s: Spaceflight, body: Body, L: Local): Spaceflight => {
  // Torn or burnt: what is left falls to the ground below.
  const k = (body.radiusKm + Math.min(L.ground, 0)) / L.r;
  const { land: _l, burn: _b, ...rest } = s;
  return { ...rest, position: { x: s.position.x * k, y: s.position.y * k }, impact: true };
};

/** At the ground: standing or a wreck. */
function touch(s: Spaceflight, body: Body, base: FlightEnvironment, t: number, before: Spaceflight): Spaceflight {
  const L = local(s, body, base, t);
  const speedMs = 1000 * Math.sqrt(L.vr * L.vr + L.vh * L.vh);
  const p = terrainAt(body, L.angle);
  const slope = p.liquid ? 0 : Math.abs(terrainSlope(body, L.angle, 0.4 / (TAU * body.radiusKm)));
  const kept: Spaceflight = { ...s, ...(before.mission ? { mission: before.mission } : {}) };
  delete kept.land;
  delete kept.burn;
  if (body.surfaceKind !== 'rocky' || speedMs > touchLimit(s.kit, s.dryKg + s.fuelKg, p.liquid) || slope > STAND_SLOPE) return kept;
  const { impact: _i, ...whole } = kept;
  return stand({ ...whole, landed: { sector: sectorOf(L.angle, body.sectors.length), angle: L.angle, speedMs, ...(p.liquid ? { liquid: true as const } : {}) } }, body, t);
}

/** A standing craft goes round with its body. */
export function stand(s: Spaceflight, body: Body, t: number): Spaceflight {
  const { angle } = s.landed!;
  const r = body.radiusKm + groundKm(body, angle);
  const a = angle + rotationAt(body, t);
  const c = cosTurns(a);
  const q = sinTurns(a);
  const v = body.rotationPeriodS === 0 ? 0 : (body.spin * TAU * r) / body.rotationPeriodS;
  return { ...s, position: { x: r * c, y: r * q }, velocity: { x: -v * q, y: v * c } };
}
