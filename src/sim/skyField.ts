/**
 * UZAY-ARAÇ-1.1 C (YERSEC-02): what an observatory on a tile could see now, as its owner knows it: the open sky over that very
 * tile, how far a chosen instrument reaches, and for every body the state knows of whether it could be looked at, which of its
 * tiles face the place, and which are on the map already. Read only, from the rules of the observing hour (sim/sky, sim/skyFace)
 * and from known positions: a body nobody has found is not named, not counted, and not betrayed by what it would hide — the
 * sky screen and this view reckon with known bodies only, so a hidden one in the way changes nothing here (DEC-0138).
 */
import { atan2Turns, cosTurns, sinTurns, wrapTurns } from './dmath';
import { sectorCenter } from './coords';
import { FIT, fitKnown } from './fits';
import { bodyPosition, bodyPositions, findBody, rotationAt, timeAt } from './orbit';
import { TECH } from './research';
import { faceOf } from './skyFace';
import { aboveHorizon, airOver, arraysOf, beamsOf, effortOf, glareCos, hardness, MAP_REACH, REACH, sightOf, siteSky, SKY_TOOLS, skyLevel, SPECTRUM_LOSS, tileWork, type Scope, type SiteSky, type SkyLevel, type SkyTool } from './sky';
import { skyReport, type SiteHalt, type SkyReport } from './skyReport';
import type { Body, GameState, Id, PoliticalState } from './types';

/** The plain sighting scope of every observatory, or an instrument built into it. */
export type SkyEye = 'eye' | SkyTool;
export const SKY_EYES: readonly SkyEye[] = ['eye', ...SKY_TOOLS];
export const EYE_NAME = 'Optik dürbün (temel)';
export interface EyeChoice {
  id: SkyEye;
  name: string;
  /** Built into the observatory (the plain scope always is). */
  here: boolean;
  /** Research it still needs (null: can be built). */
  lock: string | null;
}
/** Why a body cannot be looked at now (null: it can). */
export type FieldHold = 'horizon' | 'behind' | 'glare' | 'day' | 'weather' | 'far' | 'pair' | 'dark' | null;
export interface FieldTarget {
  id: Id;
  name: string | null;
  level: SkyLevel;
  /** World direction (turns) from the tile; only rough below a measured orbit. */
  dir: number;
  approx: boolean;
  /** Bits of distance / radius: what the reach of an instrument is measured in. */
  hard: number;
  distKm: number;
  hold: FieldHold;
  /** Tiles that this instrument could put on the map now (measured orbits only). */
  now: number[];
  mapped: number;
  total: number;
  seen: number | null;
}
export interface SkyField {
  bodyId: Id;
  sector: number;
  /** A standing observatory; false: a plan. */
  standing: boolean;
  /** What stops a standing one. */
  halt: SiteHalt;
  eye: SkyEye;
  eyes: EyeChoice[];
  sky: SiteSky;
  /** World angle (turns) of the zenith, and half the opening of the sky (turns). */
  up: number;
  half: number;
  /** Reach in bits for finding or following, and for a map (null: draws none). */
  see: number;
  map: number | null;
  targets: FieldTarget[];
}
/** acos(HORIZON) in turns. */
export const HALF_SKY = 0.22281;

type Point = { x: number; y: number };
/** Where the state believes the bodies it knows of to be; hidden ones are absent. */
export function knownPositions(state: GameState, st: PoliticalState): Map<Id, Point> {
  const pos = bodyPositions(state.bodies, timeAt(state.tick));
  const out = new Map<Id, Point>();
  for (const b of state.bodies) {
    const lv = skyLevel(st, b);
    if (!lv) continue;
    const e = st.sky?.[String(b.id)];
    out.set(b.id, lv === 2 && e?.seen !== undefined && e.seen !== state.tick ? bodyPosition(state, b.id, timeAt(e.seen)) : pos.get(b.id)!);
  }
  return out;
}
/** Bodies whose way is known: only these are reckoned with as something in the way. */
export const knownBlockers = (state: GameState, st: PoliticalState): Body[] => state.bodies.filter((b) => skyLevel(st, b) >= 3);

export interface FieldAsk {
  bodyId: Id;
  sector: number;
  eye: SkyEye;
  standing: boolean;
  halt?: SiteHalt;
  /** Instruments that are there (or planned). */
  tools?: readonly SkyTool[];
  /** Tiles with an array element, this one aside. */
  arrays?: number;
}
export function skyField(state: GameState, st: PoliticalState, q: FieldAsk): SkyField | null {
  const body = findBody(state, q.bodyId);
  if (!body?.sectors[q.sector] || !st.sky) return null;
  const t = timeAt(state.tick);
  const sky = siteSky(body, q.sector, state.tick);
  const eye = q.eye;
  // One whole observatory with that one instrument.
  const scope: Scope = { body, sector: q.sector, all: eye === 'eye' ? 1000 : 0, tools: eye === 'eye' ? {} : { [eye]: 1000, ...(eye === 'spectrograph' && q.tools?.includes('telescope') ? { telescope: 1000 } : {}) } };
  const arrays = (q.arrays ?? 0) + (eye === 'array' ? 1 : 0);
  const see = eye === 'spectrograph' ? (q.tools?.includes('telescope') ? REACH.telescope : REACH.eye) - SPECTRUM_LOSS : REACH[eye];
  const map = eye in MAP_REACH ? MAP_REACH[eye as keyof typeof MAP_REACH] : null;
  const pos = knownPositions(state, st);
  const star = state.bodies.find((b) => b.kind === 'star');
  const block = knownBlockers(state, st);
  const up = wrapTurns(sectorCenter(q.sector, body.sectors.length) + rotationAt(body, t));
  const at = pos.get(body.id)!;
  const ox = at.x + cosTurns(up) * body.radiusKm;
  const oy = at.y + sinTurns(up) * body.radiusKm;
  const own = new Set((st.life?.colonies ?? []).map((c) => c.bodyId));
  const targets: FieldTarget[] = [];
  for (const b of state.bodies) {
    const lv = skyLevel(st, b);
    if (!lv || b.kind === 'star' || b.id === body.id || own.has(b.id)) continue;
    const p = pos.get(b.id)!;
    const sight = sightOf(pos, body, b, star, block);
    const hard = hardness(sight.dist, b.radiusKm);
    const key = String(b.id);
    const line: FieldTarget = {
      id: b.id, name: lv >= 2 ? b.name : null, level: lv, dir: atan2Turns(p.y - oy, p.x - ox), approx: lv < 3, hard, distKm: Math.round(sight.dist), hold: null,
      now: [], mapped: 0, total: lv >= 3 ? b.sectors.length : 0, seen: st.sky[key]?.seen ?? null,
    };
    if (line.total) line.mapped = new Set([...(st.mapped?.[key] ?? []), ...(st.known?.[key] ?? [])]).size;
    let inLine = aboveHorizon(scope, sight.back, t);
    let faced = 0;
    if (lv >= 3 && line.total && map !== null && hard - 1 <= map) {
      const face = faceOf(pos, scope, b, star, block, t, glareCos(body));
      const beams = beamsOf(scope, sky, airOver(b), arrays);
      faced = face.n;
      inLine ||= face.n > 0;
      for (let i = 0; i < line.total; i++) if (tileWork(beams, face, i).work > 0) line.now.push(i);
    }
    const work = effortOf(scope, sky, eye === 'spectrograph' ? 'read' : eye === 'wideCam' ? 'find' : 'orbit', hard, sight, arrays).work;
    line.hold = !inLine ? 'horizon'
      : hard > see ? 'far'
      : eye === 'array' && arrays < 2 ? 'pair'
      : line.now.length ? null
      : work <= 0 ? (sight.why === 'behind' ? 'behind' : sight.why === 'glare' && eye !== 'radar' ? 'glare' : sky.sun && sky.air ? 'day' : 'weather')
      : faced && hard <= map! ? 'dark' : null;
    targets.push(line);
  }
  // What can be seen now first, then the nearest.
  targets.sort((a, b) => Number(!!a.hold) - Number(!!b.hold) || a.hard - b.hard || a.id - b.id);
  return {
    bodyId: body.id, sector: q.sector, standing: q.standing, halt: q.halt ?? null, eye, sky, up, half: HALF_SKY, see, map, targets,
    eyes: SKY_EYES.map((id) => {
      const f = id === 'eye' ? null : FIT.get(id)!;
      return { id, name: f ? f.name : EYE_NAME, here: !f || !!q.tools?.includes(id as SkyTool), lock: f && !fitKnown(st, f) ? (TECH.get(f.tech)?.name ?? f.tech) : null };
    }),
  };
}

/** The sky over a tile where an observatory is being planned. */
export const plannedField = (state: GameState, st: PoliticalState, bodyId: Id, sector: number, eye: SkyEye = 'eye'): SkyField | null =>
  skyField(state, st, { bodyId, sector, eye, standing: false, arrays: eye === 'array' ? arraysOf(skyReport(state, st).scopes) : 0 });

/** The instrument a standing observatory maps with, best first. */
const BEST: readonly SkyEye[] = ['array', 'telescope', 'infrared', 'radar', 'eye'];
export function standingFields(state: GameState, st: PoliticalState, bodyId: Id, want: SkyEye | null, rep: SkyReport = skyReport(state, st)): SkyField[] {
  const arrays = arraysOf(rep.scopes);
  const out: SkyField[] = [];
  for (const s of rep.sites) {
    if (s.bodyId !== bodyId) continue;
    const others = arrays - Number(s.tools.includes('array') && !s.halt);
    const eye = want && (want === 'eye' || s.tools.includes(want)) ? want : BEST.find((e) => (e === 'array' ? others > 0 && s.tools.includes('array') : e === 'eye' || s.tools.includes(e)))!;
    const f = skyField(state, st, { bodyId, sector: s.sector, eye, standing: true, halt: s.halt, tools: s.tools, arrays: others });
    if (f) out.push(f);
  }
  return out;
}
