/**
 * UZAY-ARAÇ-1 B: what lives inside a flying craft (DEC-0131): starlight on its cells, the shadow of the body below, stores
 * and the state of whoever is aboard. Flight itself is spaceflight.ts; this is asked once a minute for a craft that needs it.
 */
import { TICK_SECONDS } from './constants';
import { FOLK_KG, LIQUID_KG, RATION_KG } from './hold';
import { atan2Turns } from './dmath';
import { luminosity } from './environment';
import { bodyPositions, relativeOrbitPosition, type Vec2 } from './orbit';
import { powerMode, type CraftKit, type FlightEnvironment, type Spaceflight } from './spaceflight';
import type { CraftWork } from './spaceMining';
import type { Body, GameState, Id, MaterialMap, Unit, VehicleLook } from './types';

const AU_KM = 149_597_870.7;
const magnitude = (v: Vec2) => Math.sqrt(v.x * v.x + v.y * v.y);

/** Everything about a flying craft of the design book that is no motion: its name and revision, its look, what is in its hold. */
export interface CraftData {
  name: string;
  bp: Id;
  rev: number;
  look: VehicleLook;
  /** Whole tonnes in the hold. */
  cargo: MaterialMap;
  /** KOLONİ-1: rations and liquid (a day's need of a person each) in the hold, for those it goes to. */
  larder?: Larder;
  /** Body of the colony it started from: its people are away from there. */
  home?: Id;
  /** ASTEROİT-1: what it does on the ground of a small body now (sim/spaceMining). */
  work?: CraftWork;
}
export interface Larder {
  food: number;
  liquid: number;
}
export interface LifeState {
  /** Stores left for everybody aboard (days) and how they are (permille; 0: nobody lives). */
  days: number;
  health: number;
  mass?: true;
}

const LUM = new WeakMap<readonly Body[], number>();
const lumOf = (bodies: readonly Body[]): number => {
  let l = LUM.get(bodies);
  if (l === undefined) LUM.set(bodies, (l = luminosity(bodies)));
  return l;
};
const AT = new WeakMap<readonly Body[], { t: number; at: Map<Id, Vec2> }>();
/** Positions of all bodies at an instant; the last answer is kept, a tick asks for one. */
export function positionsAt(bodies: readonly Body[], t: number): Map<Id, Vec2> {
  const had = AT.get(bodies);
  if (had?.t === t) return had.at;
  const at = bodyPositions(bodies, t);
  AT.set(bodies, { t, at });
  return at;
}
/** Position of one body: a flight looked at in advance asks for another moment every minute, the rest of the sky is not needed for that. */
function placeAt(bodies: readonly Body[], body: Body, t: number): Vec2 {
  const had = AT.get(bodies);
  if (had?.t === t) return had.at.get(body.id)!;
  const o = body.orbit;
  if (!o) return { x: 0, y: 0 };
  const p = relativeOrbitPosition(o, t);
  const up = o.parentId === null ? undefined : bodies.find((b) => b.id === o.parentId);
  if (!up) return p;
  const q = placeAt(bodies, up, t);
  return { x: q.x + p.x, y: q.y + p.y };
}
/** Starlight at a place, in units of one Sun at one Earth distance: 0 in the shadow of the body it flies round. */
export function lightAt(bodies: readonly Body[], body: Body, position: Vec2, t: number): number {
  const at = body.kind === 'star' ? { x: 0, y: 0 } : positionsAt(bodies, t).get(body.id)!;
  const to = { x: -at.x - position.x, y: -at.y - position.y };
  const d = magnitude(to);
  if (!(d > 0)) return 0;
  if (body.kind !== 'star') {
    // Away from the star and within the body's width: night.
    const along = (position.x * to.x + position.y * to.y) / d;
    const r2 = position.x * position.x + position.y * position.y;
    if (along < 0 && r2 - along * along < body.radiusKm * body.radiusKm) return 0;
  }
  return lumOf(bodies) * (AU_KM / d) ** 2;
}
/** Electricity made on board now (W). */
export function madeW(kit: CraftKit | undefined, bodies: readonly Body[], body: Body, position: Vec2, t: number): number {
  if (!kit || (!kit.sunW && !kit.coreW)) return 0;
  return kit.coreW + (kit.sunW ? kit.sunW * lightAt(bodies, body, position, t) : 0);
}
/** The same on average over the orbit it is on: light at this distance less the night side. */
export function meanW(kit: CraftKit | undefined, bodies: readonly Body[], body: Body, rKm: number, t: number): number {
  if (!kit || (!kit.sunW && !kit.coreW)) return 0;
  if (body.kind === 'star') return kit.coreW + kit.sunW * lumOf(bodies) * (AU_KM / rKm) ** 2;
  const at = placeAt(bodies, body, t);
  const share = 1 - 2 * atan2Turns(body.radiusKm, Math.sqrt(Math.max(1, rKm * rKm - body.radiusKm * body.radiusKm)));
  return kit.coreW + kit.sunW * lumOf(bodies) * (AU_KM / magnitude(at)) ** 2 * share;
}
/** Starlight at a body as a share of one Sun at one Earth distance. */
export const lightOf = (bodies: readonly Body[], body: Body, t: number): number => lumOf(bodies) * (AU_KM / Math.max(1, magnitude(placeAt(bodies, body, t)))) ** 2;
export const withPower = (env: FlightEnvironment, w: number): FlightEnvironment => (w > 0 ? { ...env, inputW: w } : env);

// ---------------------------------------------------------------- life support

/** Under this many days of stores the player is warned, and once more when they are gone. */
export const STORES_LOW_DAYS = 10;
/** Days from full health to death without stores or electricity. */
const DECLINE_DAYS = 6;
const DAY_TICKS = 86_400 / TICK_SECONDS;
/** What somebody aboard needs in stores: a grown craft eats like this many people. */
const CRAFT_MOUTHS = 6;
export const mouths = (kit: { crew: number; folk?: number; living?: boolean }): number => kit.crew + (kit.folk ?? 0) + (kit.living ? CRAFT_MOUTHS : 0);
/** What somebody aboard uses up in a day (kg): the ration, and the fifth of the liquid the loop does not win back. */
export const MOUTH_KG = RATION_KG + LIQUID_KG / 5;
/** Weight (kg) of the passengers and of the cabin's stores for so many days. */
export const aboardKg = (kit: { crew: number; folk?: number; living?: boolean }, days: number): number => (kit.folk ?? 0) * FOLK_KG + mouths(kit) * days * MOUTH_KG;
/** The same of a craft as it flies now (0: nothing aboard, or it started before that was weighed). */
export const lifeKg = (s: Pick<Spaceflight, 'kit' | 'life'>): number => (s.kit && s.life?.mass ? aboardKg(s.kit, s.life.days) : 0);
/** Whether anybody or the craft itself has to be kept alive. */
export const hasLife = (kit: CraftKit | undefined): boolean => !!kit && (kit.crew > 0 || !!kit.folk || !!kit.living);
/** A grown craft without its life is a hull; machines fly on by themselves. */
export const isDead = (s: Pick<Spaceflight, 'kit' | 'life'>): boolean => !!s.kit?.living && s.life?.health === 0;

/** One minute aboard (or a leap of several in a forecast). A grown craft without people sleeps when its battery is low and then eats a third. */
export function stepLife(s: Spaceflight, minutes = 1): Spaceflight {
  const life = s.life;
  if (!life || life.health === 0 || s.impact) return s;
  const mode = powerMode(s);
  const people = s.kit!.crew + (s.kit!.folk ?? 0);
  const asleep = mode !== 'normal' && people === 0;
  const days = Math.max(0, life.days - ((asleep ? 1 / 3 : 1) * minutes) / DAY_TICKS);
  const suffers = days === 0 || (people > 0 && mode === 'flat');
  const health = Math.max(0, Math.min(1000, life.health + ((suffers ? -1000 / DECLINE_DAYS : 200) * minutes) / DAY_TICKS));
  if (days === life.days && health === life.health) return s;
  return { ...s, ...(life.mass ? { dryKg: s.dryKg - mouths(s.kit!) * (life.days - days) * MOUTH_KG } : {}), life: { ...life, days, health } };
}
export type CraftAlarm = 'powerLow' | 'powerOut' | 'storesLow' | 'storesOut' | 'lifeLost';
/** What became worth a word between two moments of a craft. */
export function alarms(was: Spaceflight, now: Spaceflight): CraftAlarm[] {
  const out: CraftAlarm[] = [];
  const [a, b] = [powerMode(was), powerMode(now)];
  if (a === 'normal' && b === 'safe') out.push('powerLow');
  if (a !== 'flat' && b === 'flat') out.push('powerOut');
  if (was.life && now.life) {
    if (was.life.days >= STORES_LOW_DAYS && now.life.days < STORES_LOW_DAYS) out.push('storesLow');
    if (was.life.days > 0 && now.life.days === 0) out.push('storesOut');
    if (was.life.health > 0 && now.life.health === 0) out.push('lifeLost');
  }
  return out;
}

/** The people of a lost craft are gone: they leave the books of the colony they came from. */
export function loseCrew(state: GameState, u: Unit): void {
  const n = u.crew ?? 0;
  delete u.crew;
  const home = state.bodies.find((b) => b.id === (u.craft?.home ?? u.bodyId));
  const own = home?.sectors.filter((s) => s.owner === u.owner).sort((a, b) => b.population - a.population || a.index - b.index)[0];
  if (n && own) own.population = Math.max(0, own.population - n);
}
