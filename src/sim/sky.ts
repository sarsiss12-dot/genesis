/**
 * Celestial discovery (F5.0-07, BİLİM-2). Per state, every body other than the star and the bodies the state has explored
 * has a knowledge level:
 *   0 hidden     — not drawn, not selectable, nothing projected.
 *   1 silhouette — natural moons of the start world: a dark disc at its rough position; surface, name and geology unknown.
 *   2 detected   — an observatory found it: rough position and size as last seen; while its way is being measured the
 *                  estimate gets better with every hour (`uncertainty`).
 *   3 tracked    — orbit measured (needs C_CELESTIAL and an arc of ARC_TICKS, or radar); instruments that resolve its disc
 *                  map the ground they see, tile by tile (geography only, never deposits; UZAY-ARAÇ-1.1 C, sim/skyFace).
 *     + `read`   — characterised from afar (needs a spectrograph): rough temperature, pressure, surface liquid, density.
 *                  Deposits, life and the ground itself need somebody who goes there (survey, samples).
 *   4 known      — the star, explored bodies, and every body in classic worlds / older saves (`sky` absent).
 *
 * BİLİM-2 (DEC-0121): the work is done by real observatories (`Scope`): crew, power and whole walls; the sky over that very
 * tile (night, weather, thickness of the air; none of it over an airless ground); the target above its horizon, out of the
 * star's glare and not behind another body; and an instrument that reaches it. Each instrument is another way of seeing,
 * none is a plain bonus. All of it is an analytic model (DEC-0035): integer costs from the distance/radius ratio.
 * Every step of every body is taken once per state, so what it is worth to science is bounded by the number of bodies.
 */
import { lookAt, SITE_BITS } from './lastSeen';
import { atan2Turns, cosTurns, wrapTurns } from './dmath';
import { bits, faceOf, GLARE, HORIZON, LIT, UNSEEN, type Face } from './skyFace';
import { sectorCenter } from './coords';
import { sunlight, weatherKind, type WeatherKind } from './ecology';
import { bodyPositions, rotationAt, timeAt } from './orbit';
import { roundSig } from './knowledge';
import { hasTech } from './researchState';
import { labStaff, type LabInput } from './research';
import { rockClass, type RockClass } from './smallBodies';
import type { Body, GameState, Id, PoliticalState, SciencePoints, SkyEntry } from './types';
import type { TickEvent } from './events';

export type SkyLevel = 0 | 1 | 2 | 3 | 4;
export const SKY_LABEL: Record<SkyLevel, string> = { 0: 'bilinmiyor', 1: 'karanlık silüet', 2: 'tespit edildi', 3: 'yörüngesi ölçüldü', 4: 'biliniyor' };

export function skyLevel(st: Pick<PoliticalState, 'sky' | 'known'> | undefined, body: Pick<Body, 'id' | 'kind'>): SkyLevel {
  if (!st?.sky || body.kind === 'star') return 4;
  if (st.known && String(body.id) in st.known) return 4;
  return st.sky[String(body.id)]?.level ?? 0;
}
/** Level function for a viewer (null viewer / classic: everything known). */
export function skyFn(state: Pick<GameState, 'states'>, viewer: Id | null | undefined): (b: Pick<Body, 'id' | 'kind'>) => SkyLevel {
  const st = viewer == null ? undefined : state.states.find((s) => s.id === viewer);
  return (b) => skyLevel(st, b);
}

/** Start sky: the natural moons of the start world are seen as dark silhouettes. */
export function startSky(state: Pick<GameState, 'bodies'>, home: Body): Record<string, SkyEntry> {
  const out: Record<string, SkyEntry> = {};
  for (const b of state.bodies) if (b.orbit?.parentId === home.id && b.kind !== 'asteroid') out[String(b.id)] = { level: 1, progress: 0 };
  return out;
}

/** Observatory-hours (milli) one colony delivers this hour: staffed, powered, intact observatories only. */
export function observationMilli(st: Pick<PoliticalState, 'research'>, inp: LabInput): number {
  let m = 0;
  const staff = labStaff(st, inp);
  inp.labs.forEach((l, i) => {
    if (l.building === 'observatory') m += Math.floor((Math.floor((l.count * staff[i]! * l.power * l.condition) / 1_000_000) * (l.detect ?? 1000) * (l.share ?? 1000)) / 1_000_000);
  });
  return m;
}

/** Within this cosine of the star's direction a body is lost in glare (about 10°) in a sky as bright as one Earth has. */
export const GLARE_COS = 0.985;
/** Far out the star is a faint point: the cone round it shrinks with its light (Neptune: a third of a degree). */
export const glareCos = (from: Body): number => 1 - ((1 - GLARE_COS) * Math.min(1000, from.climate?.fluxPermille ?? 1000)) / 1000;
/** Permille of the sky that stays open by day under air: nothing, unless the star gives less than a twenty-fifth of the light Earth gets. */
const dimDay = (body: Body): number => Math.floor(Math.max(0, 1000 - (body.climate?.fluxPermille ?? 1000) * 25) / 2);

interface Sight {
  dist: number;
  visible: boolean;
  /** Why it cannot be seen in ordinary light: the star's glare, or another body in front of it. */
  why: 'glare' | 'behind' | null;
  /** World angle (turns) from the target towards the observer. */
  back: number;
}
export function sightOf(pos: Map<Id, { x: number; y: number }>, from: Body, to: Body, star: Body | undefined, blockers?: readonly Body[]): Sight {
  const a = pos.get(from.id)!;
  const b = pos.get(to.id)!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  let visible = dist > 0;
  let why: Sight['why'] = null;
  if (star && visible) {
    const s = pos.get(star.id)!;
    const sx = s.x - a.x;
    const sy = s.y - a.y;
    const sd = Math.sqrt(sx * sx + sy * sy);
    // Lost in the star's glare (and the star itself blocks a body right behind it).
    if (sd > 0 && (dx * sx + dy * sy) / (dist * sd) > glareCos(from)) {
      visible = false;
      why = 'glare';
    }
  }
  // F5.1-01: analytic occlusion: another body whose disc crosses the line of sight hides the target.
  if (dist > 0 && blockers) {
    for (const c of blockers) {
      if (c.id === from.id || c.id === to.id) continue;
      const p = pos.get(c.id)!;
      const px = p.x - a.x;
      const py = p.y - a.y;
      const along = (px * dx + py * dy) / dist;
      if (along <= 0 || along >= dist) continue;
      const perp = Math.abs(px * dy - py * dx) / dist;
      if (perp < c.radiusKm) {
        visible = false;
        why = 'behind';
        break;
      }
    }
  }
  return { dist, visible, why, back: atan2Turns(-dy, -dx) };
}

// ------------------------------------------------------------- instruments

/** What an observatory can carry besides its plain sighting scope (sim/fits). */
export type SkyTool = 'telescope' | 'wideCam' | 'spectrograph' | 'infrared' | 'radar' | 'array';
export const SKY_TOOLS: readonly SkyTool[] = ['telescope', 'wideCam', 'spectrograph', 'infrared', 'radar', 'array'];
/**
 * How far each way of seeing reaches: bits of distance / radius (one more bit: twice as far or half as large). The plain
 * scope sees planets and large moons near by, a telescope every moon, the infrared the dark asteroids, the array the
 * smallest of them; radar only what is near.
 */
export const REACH = { eye: 17, telescope: 19, wideCam: 19, infrared: 22, array: 26, radar: 15 } as const;
/** The spectrograph needs more light than a sighting: this many bits less than the mirror that feeds it. */
export const SPECTRUM_LOSS = 1;
/** What resolves the disc of a body well enough to draw a map of it (a tile seen at a slant needs more). */
export const MAP_REACH = { eye: 9, telescope: 16, infrared: 12, array: 20, radar: 15 } as const;
/** Clear hours of one observatory (milli) until a tile it resolves well is on the map; at the limit of the instrument four times as long. */
export const MAP_WORK = 2000;
const MARGIN = 4;
/** Without radar an orbit needs positions from at least three days. */
export const ARC_TICKS = 3 * 1440;
/** The observatories of one tile: people and power already counted in, thousandths of an observatory. */
export interface Scope {
  body: Body;
  /** null: no place, no sky, no limits (a bare number of observatory-hours: tools and unit tests). */
  sector: number | null;
  /** All of them; and those that carry each instrument. */
  all: number;
  tools: Partial<Record<SkyTool, number>>;
}
/** Observatories of a colony that work this hour (BİLİM-2). */
export function scopesOf(st: Pick<PoliticalState, 'research'>, body: Body, inp: LabInput): Scope[] {
  const out: Scope[] = [];
  const staff = labStaff(st, inp);
  inp.labs.forEach((l, i) => {
    if (l.building !== 'observatory' || l.sector === undefined) return;
    const each = Math.floor((staff[i]! * l.power * l.condition * (l.share ?? 1000)) / 1_000_000_000);
    if (!each) return;
    const tools: Scope['tools'] = {};
    for (const t of SKY_TOOLS) if (l.tools?.[t]) tools[t] = Math.min(l.count, l.tools[t]!) * each;
    out.push({ body, sector: l.sector, all: l.count * each, tools });
  });
  return out;
}

export interface SiteSky {
  /** What of the light, the infrared and the radio waves gets through (permille). */
  light: number;
  infra: number;
  radio: number;
  sun: boolean;
  air: boolean;
  weather: WeatherKind;
}
const THROUGH: Record<WeatherKind, [number, number, number]> = { none: [1000, 1000, 1000], clear: [1000, 1000, 1000], cloud: [350, 650, 1000], fog: [200, 600, 1000], rain: [100, 300, 1000], dust: [500, 900, 1000], storm: [0, 0, 700] };
/** A floating platform on the liquid sways: what it keeps of the light. */
const AFLOAT = 850;
/** The sky over a tile now: day and night, weather, the thickness of the air above it, a platform on the liquid. */
export function siteSky(body: Body, sector: number, tick: number): SiteSky {
  const p = body.climate?.pressureMbar ?? 0;
  const air = p > 0 && body.atmosphereKm > 0;
  const sec = body.sectors[sector]!;
  const sea = sec.elevationM < body.seaLevelM;
  const sun = sunlight(body, sector, tick) > 0;
  const weather = weatherKind(body, sector, tick);
  if (!air) return { light: sea ? AFLOAT : 1000, infra: sea ? AFLOAT : 1000, radio: 1000, sun, air, weather };
  // High ground has less of the air above it.
  const thick = Math.max(0, p - Math.floor(Math.max(0, sec.elevationM - body.seaLevelM) / 10));
  const clear = Math.max(300, 1050 - Math.floor(thick / 10));
  const k = THROUGH[weather];
  const calm = sea ? AFLOAT : 1000;
  return {
    // By day the bright air hides every star (not where the star itself is faint); the infrared still finds something.
    light: Math.floor((Math.min(1000, clear) * k[0] * calm * (sun ? dimDay(body) : 1000)) / 1_000_000_000),
    infra: Math.floor((Math.min(1000, clear) * k[1] * calm * (sun ? 500 : 1000)) / 1_000_000_000),
    radio: k[2],
    sun,
    air,
    weather,
  };
}
/** Whether a target (seen under the world angle `back` + half a turn) stands above the horizon of the scope. */
export function aboveHorizon(s: Scope, back: number, t: number): boolean {
  if (s.sector === null) return true;
  const up = wrapTurns(sectorCenter(s.sector, s.body.sectors.length) + rotationAt(s.body, t));
  return cosTurns(up - wrapTurns(back + 0.5)) > HORIZON;
}

/** The three things an observatory can do for a body, in this order. */
export type SkyStep = 'find' | 'orbit' | 'read';
export interface Effort {
  /** Observatory-hours (milli) this hour is worth. */
  work: number;
  /** Radar gives the distance itself: no arc of days is needed. */
  ranged: boolean;
}
const NONE: Effort = { work: 0, ranged: false };
/** What one scope does this hour for a step of a body `hard` bits away; `sky`: over its tile. */
export function effortOf(s: Scope, sky: SiteSky | null, step: SkyStep, hard: number, sight: Pick<Sight, 'visible' | 'why'>, arrays: number): Effort {
  if (s.sector === null || !sky) return { work: sight.visible ? s.all : 0, ranged: false };
  const t = s.tools;
  const array = arrays >= 2 ? (t.array ?? 0) : 0;
  const light = sight.visible ? sky.light : 0;
  const infra = sight.why === 'behind' ? 0 : sight.visible ? sky.infra : 0;
  if (step === 'read') {
    // The light of the whole mirror goes into the spectrograph; the infrared adds the heat of the body.
    const far = array ? REACH.array : t.telescope ? REACH.telescope : REACH.eye;
    if (!t.spectrograph || hard > far - SPECTRUM_LOSS) return NONE;
    return { work: Math.floor((t.spectrograph * light + Math.min(t.spectrograph, t.infrared ?? 0) * infra) / 1000), ranged: false };
  }
  let work = 0;
  if (hard <= REACH.eye) work += s.all * light;
  if (hard <= REACH.telescope) work += (t.telescope ?? 0) * light;
  if (hard <= REACH.array) work += array * light;
  if (hard <= REACH.infrared) work += (t.infrared ?? 0) * infra;
  // The camera sees a whole field at once: worth it only for what nobody has found yet.
  if (step === 'find' && hard <= REACH.wideCam) work += (t.wideCam ?? 0) * light;
  let ranged = false;
  if (step === 'orbit' && sight.why !== 'behind' && hard <= REACH.radar && t.radar) {
    work += 2 * t.radar * sky.radio;
    ranged = sky.radio > 0;
  }
  return { work: Math.floor(work / 1000), ranged };
}
/** Whether any instrument that stands there could ever do a step at this distance (whatever the weather). */
export function reaches(scopes: readonly Scope[], step: SkyStep, hard: number): boolean {
  const clear: SiteSky = { light: 1000, infra: 1000, radio: 1000, sun: false, air: true, weather: 'clear' };
  const n = arraysOf(scopes);
  return scopes.some((s) => effortOf(s, clear, step, hard, { visible: true, why: null }, n).work > 0);
}
/** Tiles whose observatories carry an array element: one alone resolves nothing. */
export const arraysOf = (scopes: readonly Scope[]): number => scopes.filter((s) => s.tools.array).length;
/** What of the light of the ground comes up through the air over it (permille): a thick air shows only its clouds. */
export const airOver = (b: Body): number => Math.max(0, Math.min(1000, 1050 - Math.floor((b.climate?.pressureMbar ?? 0) / 20)));

/** One way a scope looks at the ground of a body: how much of it (milli observatory-hours), how fine, and what it needs. */
interface Beam {
  work: number;
  reach: number;
  /** Needs the ground lit; is blinded by the star's glare. */
  lit: boolean;
  glare: boolean;
}
/** The ways of seeing of a scope under a sky (null: a bare number of hours, no limits). */
export function beamsOf(s: Scope, sky: SiteSky | null, air: number, arrays: number): Beam[] {
  if (s.sector === null || !sky) return [{ work: s.all, reach: 31, lit: false, glare: true }];
  const light = Math.floor((sky.light * air) / 1000);
  const out: Beam[] = [];
  const add = (n: number, part: number, reach: number, lit: boolean, glare: boolean) => {
    const work = Math.floor((n * part) / 1000);
    if (work > 0) out.push({ work, reach, lit, glare });
  };
  add(s.all, light, MAP_REACH.eye, true, true);
  add(s.tools.telescope ?? 0, light, MAP_REACH.telescope, true, true);
  if (arrays >= 2) add(s.tools.array ?? 0, light, MAP_REACH.array, true, true);
  add(s.tools.infrared ?? 0, Math.floor((sky.infra * air) / 1000), MAP_REACH.infrared, false, true);
  add(2 * (s.tools.radar ?? 0), sky.radio, MAP_REACH.radar, false, false);
  return out;
}
/** What an hour of these beams is worth for a tile of a face (milli), and by how many bits the best of them resolves it (-1: none). */
export function tileWork(beams: readonly Beam[], face: Face, i: number): { work: number; margin: number } {
  const hard = face.hard[i]!;
  let work = 0;
  let margin = -1;
  if (hard === UNSEEN) return { work, margin };
  const light = face.light[i]!;
  for (const b of beams) {
    if (b.reach < hard || (b.lit && !(light & LIT)) || (b.glare && light & GLARE)) continue;
    const m = b.reach - hard;
    work += Math.floor((b.work * Math.min(MARGIN, 1 + m)) / MARGIN);
    margin = Math.max(margin, m);
  }
  return { work, margin };
}
/** One hour of looking at the ground of a body: tiles gain on the map, and are put on it when seen well enough. Whether anything was seen. */
function mapHour(st: PoliticalState, b: Body, beams: readonly Beam[], face: Face, tick: number): boolean {
  /** Tiles resolved so finely that a building on them is made out (YERSEC-04). */
  const near: number[] = [];
  const key = String(b.id);
  const has = new Set([...(st.mapped?.[key] ?? []), ...(st.known?.[key] ?? [])]);
  const part = { ...st.mapping?.[key] };
  let seen = false;
  let grew = false;
  let changed = false;
  const list = st.mapped?.[key] ?? [];
  const add: number[] = [];
  for (let i = 0; i < face.hard.length; i++) {
    const { work, margin } = tileWork(beams, face, i);
    if (work <= 0) continue;
    seen = true;
    if (margin >= SITE_BITS) near.push(i);
    if (has.has(i)) continue;
    changed = true;
    const now = (part[i] ?? 0) + work;
    if (now < MAP_WORK) part[i] = now;
    else {
      delete part[i];
      add.push(i);
      grew = true;
    }
  }
  if (near.length) lookAt(st, b, near, tick);
  if (grew) (st.mapped ??= {})[key] = [...list, ...add].sort((x, y) => x - y);
  if (changed) {
    const all = { ...st.mapping, [key]: part };
    if (!Object.keys(part).length) delete all[key];
    if (Object.keys(all).length) st.mapping = all;
    else delete st.mapping;
  }
  return seen;
}

export const hardness = (distKm: number, radiusKm: number): number => bits(distKm / Math.max(1, radiusKm));
/**
 * Clear hours of one plain observatory a step takes: farther and smaller is harder; an orbit needs many positions, a
 * spectrum a long exposure. (Until BİLİM-2 every hour of the day counted and a step took four times the hardness.)
 */
const HOURS: Record<SkyStep, number> = { find: 1, orbit: 3, read: 4 };
export const stepCost = (step: SkyStep, hard: number): number => HOURS[step] * hard;
/** The next step of a body the state may take with what it knows (null: nothing more from afar). */
export function nextStep(st: Pick<PoliticalState, 'sky' | 'known' | 'research'>, b: Body): SkyStep | null {
  const lv = skyLevel(st, b);
  if (lv === 4) return null;
  if (lv < 2) return 'find';
  if (lv === 2) return hasTech(st, 'C_CELESTIAL') ? 'orbit' : null;
  return !st.sky![String(b.id)]!.read && hasTech(st, 'C_ASTRONOMY') ? 'read' : null;
}

/** Ticks until the positions of a body span enough days for an orbit (0: they do, or radar has measured the distance). */
export const arcLeft = (e: SkyEntry, ranged: boolean, tick: number): number => (e.since === undefined || e.ranged || ranged ? 0 : Math.max(0, e.since + ARC_TICKS - tick));

/** Relative uncertainty of what is known about the place of a body (permille). */
export function uncertainty(e: Pick<SkyEntry, 'level' | 'progress'>): number {
  if (e.level >= 3) return 5;
  if (e.level < 2) return 500;
  // Every hour of tracking makes the estimate better, down to 3 %; the last step is the measured orbit.
  return Math.max(30, Math.floor(2_400_000 / (8000 + e.progress)));
}

/** One-time worth of a step (points): by kind of body; a spectrum of a rocky world also teaches the other sciences. */
const WORTH: Record<Body['kind'], Record<SkyStep, number>> = {
  star: { find: 0, orbit: 0, read: 0 },
  planet: { find: 10, orbit: 20, read: 30 },
  moon: { find: 6, orbit: 12, read: 18 },
  asteroid: { find: 3, orbit: 6, read: 12 },
};
export function stepGain(b: Body, step: SkyStep): SciencePoints {
  const n = WORTH[b.kind][step];
  const out: SciencePoints = { bio: 0, tech: 0, space: n };
  if (step === 'read' && b.surfaceKind === 'rocky') {
    // Air or liquid is a question of life; bare rock one of minerals.
    const k = Math.floor(n / 3);
    out.space -= k;
    out[(b.climate?.pressureMbar ?? 0) > 0 || b.climate?.liquid ? 'bio' : 'tech'] += k;
  }
  return out;
}

/**
 * One observing hour of a state. Every observatory works on its own: on the body the player chose, else (as far as the
 * player lets it) on the cheapest next step among what it can see now; ties by id. Bodies whose way is known are looked up
 * on the side: their visible hemisphere is mapped by what resolves it. Returns a body that got attention, or null when
 * there was nothing to do at all (the observatories may rest).
 */
export function observeHour(state: GameState, st: PoliticalState, work: number | readonly Scope[], events: TickEvent[]): Id | null {
  if (!st.sky) return null;
  const home = state.bodies.find((b) => b.id === state.species[st.speciesIndex]?.homeBodyId);
  const scopes: readonly Scope[] = typeof work === 'number' ? (work > 0 && home ? [{ body: home, sector: null, all: work, tools: {} }] : []) : work;
  if (!scopes.length) return null;
  const plan = st.skyPlan;
  // Somebody went there meanwhile: nothing left to look for from afar.
  if (plan?.target !== undefined && state.bodies.some((b) => b.id === plan.target && skyLevel(st, b) === 4)) dropTarget(st);
  const t = timeAt(state.tick);
  const pos = bodyPositions(state.bodies, t);
  const star = state.bodies.find((b) => b.kind === 'star');
  const arrays = arraysOf(scopes);
  const own = new Set(scopes.map((s) => s.body.id));
  let first: Id | null = null;
  const sights = new Map<string, Sight>();
  const sightFrom = (from: Body, b: Body): Sight => {
    const k = `${from.id}:${b.id}`;
    let v = sights.get(k);
    if (!v) sights.set(k, (v = sightOf(pos, from, b, star, state.bodies)));
    return v;
  };
  for (const s of scopes) {
    const sky = s.sector === null ? null : siteSky(s.body, s.sector, state.tick);
    let best: { b: Body; e: SkyEntry; step: SkyStep; left: number; f: Effort; aim: boolean } | null = null;
    for (const b of state.bodies) {
      if (b.kind === 'star' || own.has(b.id)) continue;
      const lv = skyLevel(st, b);
      const aim = plan?.target === b.id;
      // The ground of a body whose way is known is looked at on the side, also where somebody has already been.
      if (lv >= 3 && (aim || plan?.track !== false) && image(state, st, s, sky, b, sightFrom(s.body, b), pos, star, arrays, t)) {
        if (lv === 3) st.sky[String(b.id)]!.seen = state.tick;
        first ??= b.id;
      }
      if (lv === 4) continue;
      const step = nextStep(st, b);
      const may = aim || (step === 'find' ? plan?.scan !== false : plan?.track !== false);
      if (!may) continue;
      const sight = sightFrom(s.body, b);
      const hard = hardness(sight.dist, b.radiusKm);
      if (!aboveHorizon(s, sight.back, t)) continue;
      if (!step) continue;
      const f = effortOf(s, sky, step, hard, sight, arrays);
      if (f.work <= 0) continue;
      const e = st.sky[String(b.id)] ?? { level: 0, progress: 0 };
      const left = stepCost(step, hard) * 1000 - e.progress;
      // Enough positions, only the arc is still short: the scopes look at something else until the days have passed.
      if (left <= 0 && s.sector !== null && arcLeft(e, f.ranged, state.tick) > 0) continue;
      if (!best || (aim && !best.aim) || (aim === best.aim && (left < best.left || (left === best.left && b.id < best.b.id)))) best = { b, e, step, left, f, aim };
    }
    if (!best) continue;
    const { b, e, step, left, f } = best;
    first = b.id;
    e.progress += f.work;
    if (e.level > 0 || step !== 'find') e.seen = state.tick;
    st.sky[String(b.id)] = e;
    if (step === 'orbit') {
      e.since ??= state.tick;
      if (f.ranged) e.ranged = true;
    }
    if (f.work < left || (step === 'orbit' && s.sector !== null && arcLeft(e, false, state.tick) > 0)) continue;
    e.progress = 0;
    e.seen = state.tick;
    delete e.since;
    delete e.ranged;
    // A hidden body is detected directly (level 0 -> 2): a silhouette is only the start view of home moons.
    if (step === 'read') e.read = true;
    else e.level = step === 'find' ? 2 : 3;
    const gain = stepGain(b, step);
    if (st.research) for (const p of ['bio', 'tech', 'space'] as const) {
      st.research.pool[p] += gain[p];
      st.research.produced[p] += gain[p];
    }
    events.push({ type: 'bodyDetected', stateId: st.id, bodyId: b.id, level: step === 'read' ? 4 : (e.level as 2 | 3), gain });
    // Nothing more to learn from here: the observatories go back to their own round.
    if (plan?.target === b.id && e.read) dropTarget(st);
  }
  return first;
}

function dropTarget(st: PoliticalState): void {
  const { target: _done, ...rest } = st.skyPlan!;
  if (Object.keys(rest).length) st.skyPlan = rest;
  else delete st.skyPlan;
}

/** What a scope sees of the ground of a body this hour goes on the map of the state. Whether it saw anything of it. */
function image(state: GameState, st: PoliticalState, s: Scope, sky: SiteSky | null, b: Body, sight: Sight, pos: Map<Id, { x: number; y: number }>, star: Body | undefined, arrays: number, t: number): boolean {
  const key = String(b.id);
  // On a body somebody has been to, the hour is spent only while tiles are missing; on the rest the look goes on.
  // Where others have built the look goes on as well.
  const lived = !!st.sites?.[key] || b.sectors.some((q) => q.owner !== null && q.owner !== st.id);
  if (!b.sectors.length || (!lived && key in (st.known ?? {}) && new Set([...(st.mapped?.[key] ?? []), ...st.known![key]!]).size >= b.sectors.length)) return false;
  const beams = beamsOf(s, sky, airOver(b), arrays);
  // From the ground a body is nearer than from the middle of the own one: at most one bit.
  const hard = hardness(sight.dist, b.radiusKm) - 1;
  if (!beams.some((q) => q.reach >= hard)) return false;
  return mapHour(st, b, beams, faceOf(pos, s, b, star, state.bodies, t, glareCos(s.body)), state.tick);
}

/** Rough, player-facing atmosphere class (level 2+): no composition, no exact pressure. */
export function roughAtmosphere(b: Body): string {
  const k = b.atmosphereKm;
  return k <= 1 ? 'atmosfer yok ya da çok ince' : k < 40 ? 'ince atmosfer' : k < 150 ? 'belirgin atmosfer' : 'yoğun atmosfer';
}

// ------------------------------------------------------------ from afar

/** What the light of a body tells without anybody going there: classes, never deposits, life or the ground itself. */
export interface RemoteReading {
  /** Rounded to 10 K. */
  tempK: number;
  /** One digit; 0: no air. */
  pressureMbar: number;
  liquid: string | null;
  ground: 'rocky' | 'gas';
  /** ASTEROİT-1: what the surface of a small body mostly is, by its colours; never which ore or how much. */
  rock?: RockClass;
}
export function remoteReading(b: Body): RemoteReading | null {
  if (!b.climate) return null;
  return { tempK: Math.round(b.climate.tempK / 10) * 10, pressureMbar: roundSig(b.climate.pressureMbar, 1), liquid: b.climate.liquid, ground: b.surfaceKind === 'gas' ? 'gas' : 'rocky', ...(b.kind === 'asteroid' && b.traits ? { rock: rockClass(b.traits) } : {}) };
}

// --------------------------------------------------------------- orders

export interface ObserveCommand {
  target?: Id | null;
  scan?: boolean;
  track?: boolean;
}
/** Why an order to the observatories is refused; a body the state does not know of answers exactly like a missing one. */
export function observeBlock(state: Pick<GameState, 'bodies'>, st: PoliticalState, c: ObserveCommand): string | null {
  if (!st.sky) return 'bu dünyada gökyüzü keşfi yok (klasik kip)';
  if (c.target === null) return st.skyPlan?.target === undefined ? 'seçili gözlem hedefi yok' : null;
  if (c.target !== undefined) {
    const b = state.bodies.find((x) => x.id === c.target);
    const lv = b ? skyLevel(st, b) : 0;
    if (!b || lv === 0) return `body ${c.target} does not exist`;
    if (lv === 4) return 'bu cisim zaten biliniyor';
    if (st.sky[String(b.id)]?.read) return 'bu cisimden uzaktan öğrenilecek bir şey kalmadı';
    return st.skyPlan?.target === c.target ? 'bu cisim zaten gözlem hedefi' : null;
  }
  const k = c.scan !== undefined ? 'scan' : 'track';
  return (st.skyPlan?.[k] !== false) === c[k] ? `${k === 'scan' ? 'gök taraması' : 'takip'} zaten ${c[k] ? 'açık' : 'kapalı'}` : null;
}
export function applyObserve(st: PoliticalState, c: ObserveCommand): void {
  const p = { ...st.skyPlan };
  if (c.target === null) delete p.target;
  else if (c.target !== undefined) p.target = c.target;
  for (const k of ['scan', 'track'] as const) {
    if (c[k] === true) delete p[k];
    else if (c[k] === false) p[k] = false;
  }
  if (Object.keys(p).length) st.skyPlan = p;
  else delete st.skyPlan;
}
