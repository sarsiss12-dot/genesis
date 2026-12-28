/**
 * KOMPLEKS-2 (K2-0) movement tempo: the only place where a unit's speed becomes map motion.
 *
 * Speeds are kilometres per GAME hour along the real circumference of the body, so a small moon is
 * walked round sooner and a big planet later. The player's 1x/10x only runs more ticks per second;
 * it never enters here. Reference: a lap of an Earth-sized world (40 000 km) takes an early foot
 * team 6-10 days, a land or sea vehicle 3-5 days, an atmospheric aircraft 1-2 days.
 *
 * Classic worlds (no life economy) keep their old angular speed (`GROUND_SPEED`), and depot crews
 * keep their own service speed (`CREW_KMH`): building near home is not slowed down.
 */
import type { Body, Unit, VehicleClass } from './types';

/** Expedition and scout team, before the species' mobility (km per game hour). */
export const GROUND_KMH = 170;
export const TEAM_KMH = 208;
/** Bounds of the species' mobility in the tempo (permille): differences stay readable, never extreme. */
export const TEMPO_MOBILITY: readonly [number, number] = [800, 1300];
/** Map tempo of a vehicle class: catalogue km/h of its drive x this = km per game hour. */
export const CLASS_PACE: Readonly<Record<VehicleClass, number>> = { land: 9, sea: 12, sub: 12, air: 6, space: 0 };

export const circumferenceKm = (body: Pick<Body, 'radiusKm'>): number => 2 * Math.PI * body.radiusKm;
/** Turns per tick (game minute) of a speed in km per game hour. */
export const turnsOf = (body: Pick<Body, 'radiusKm'>, kmh: number): number => kmh / 60 / circumferenceKm(body);
/** Km per game hour of a stored unit speed (turns per tick). */
export const kmhOf = (body: Pick<Body, 'radiusKm'>, turns: number): number => Math.round(turns * 60 * circumferenceKm(body));

export function teamSpeed(body: Pick<Body, 'radiusKm'>, kind: 'ground' | 'scout', mobility: number): number {
  const m = Math.max(TEMPO_MOBILITY[0], Math.min(TEMPO_MOBILITY[1], mobility));
  return turnsOf(body, ((kind === 'scout' ? TEAM_KMH : GROUND_KMH) * m) / 1000);
}
export const vehicleSpeed = (body: Pick<Body, 'radiusKm'>, cls: VehicleClass, speedKmh: number): number => turnsOf(body, speedKmh * CLASS_PACE[cls]);

/** The speed a unit really moves with now (turns per tick): worn vehicles are slower, down to half. */
export const effectiveSpeed = (u: Pick<Unit, 'speed' | 'vehicle'>): number => (u.vehicle ? (u.speed * (500 + u.vehicle.condition / 2)) / 1000 : u.speed);
/** Days of one lap at a speed (null: does not move). */
export const lapDays = (turns: number): number | null => (turns > 0 ? 1 / turns / 1440 : null);
/** Player-facing tempo: "208 km/sa · tam tur ~8 gün". */
export function paceText(body: Pick<Body, 'radiusKm'>, turns: number): string {
  const d = lapDays(turns);
  return d === null ? 'hareketsiz' : `${kmhOf(body, turns)} km/sa · tam tur ~${d >= 10 ? Math.round(d) : (Math.round(d * 10) / 10).toLocaleString('tr-TR')} gün`;
}
/** Remaining travel of a moving unit in ticks (null: not moving). Vehicles keep to a passable way, so `turns` may be given. */
export function etaTicks(u: Unit, turns?: number): number | null {
  if (u.status !== 'moving' || u.targetAngle === null) return null;
  const v = effectiveSpeed(u);
  if (v <= 0) return null;
  const d = Math.abs(u.targetAngle - u.angle);
  return Math.ceil((turns ?? Math.min(d, 1 - d)) / v);
}
