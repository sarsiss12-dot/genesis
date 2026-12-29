/**
 * F5.1-01: live sensor sight, separate from the persistent map (DEC-0037).
 *
 * Three kinds of knowledge never mix:
 *   - the persistent map (`known` explored, `mapped` geography): terrain and
 *     deposits per the knowledge contract; it never shows what moves or lives
 *     there now;
 *   - live sight: sectors around the viewer's own colony sectors and units
 *     this hour. Only there are other states' units, owners, population and
 *     buildings visible;
 *   - last seen (`PoliticalState.seen`): where another state's unit was when
 *     it was last in live sight, with the tick; never updated out of sight.
 *
 * Render, pick, the host projection and the AI all use these functions.
 * Classic worlds (no knowledge map) see everything.
 */
import { sectorOf } from './coords';
import { rotationAt, timeAt } from './orbit';
import { wrapTurns } from './dmath';
import { skyLevel } from './sky';
import { isDead } from './craft';
import { capSites, lookAt } from './lastSeen';
import { powerMode } from './spaceflight';
import type { Body, GameState, Id, PoliticalState, SeenUnit, Unit } from './types';

/** Sight radius in sectors around an own colony sector / surface unit / satellite footprint. */
export const sightRadius = (n: number, from: 'colony' | 'unit' | 'satellite') => Math.max(1, Math.floor(n / (from === 'colony' ? 64 : from === 'unit' ? 32 : 16)));
/** At most this many last-seen records per state (oldest dropped first). */
export const SEEN_CAP = 64;

export type LiveSight = Map<Id, Uint8Array>;

function mark(arr: Uint8Array, c: number, r: number): void {
  const n = arr.length;
  if (2 * r + 1 >= n) {
    arr.fill(1);
    return;
  }
  for (let k = -r; k <= r; k++) arr[(((c + k) % n) + n) % n] = 1;
}

/** Sectors each body is seen live by `st` this tick (bodies with no sight are absent). */
export function liveSight(state: Pick<GameState, 'bodies' | 'units' | 'tick'>, st: Pick<PoliticalState, 'id'>): LiveSight {
  const out: LiveSight = new Map();
  const arrOf = (b: Body) => {
    let a = out.get(b.id);
    if (!a) out.set(b.id, (a = new Uint8Array(b.sectors.length)));
    return a;
  };
  for (const b of state.bodies) {
    const n = b.sectors.length;
    if (!n) continue;
    let a: Uint8Array | null = null;
    for (const s of b.sectors) if (s.owner === st.id) mark((a ??= arrOf(b)), s.index, sightRadius(n, 'colony'));
  }
  const t = timeAt(state.tick);
  for (const u of state.units) {
    if (u.owner !== st.id) continue;
    if (u.spaceflight?.impact || u.spaceflight?.ascentS !== undefined || (u.spaceflight && (powerMode(u.spaceflight) !== 'normal' || isDead(u.spaceflight)))) continue;
    const b = state.bodies.find((x) => x.id === u.bodyId);
    if (!b || !b.sectors.length) continue;
    const n = b.sectors.length;
    // A satellite looks down on the sector under its inertial angle.
    const surf = u.layer === 'orbit' ? wrapTurns(u.angle - rotationAt(b, t)) : u.angle;
    mark(arrOf(b), sectorOf(surf, n), sightRadius(n, u.kind === 'satellite' && u.layer === 'orbit' ? 'satellite' : 'unit'));
  }
  return out;
}

export interface SightRule {
  /** Whether a sector's live state (occupants, owner, buildings) is visible. */
  live: (bodyId: Id, sector: number) => boolean;
  /** Whether a unit is visible (own units always). */
  unit: (u: Unit) => boolean;
}

const ALL: SightRule = { live: () => true, unit: () => true };

/** The single visibility rule for a viewer (null viewer or classic world: everything). */
export function sightFn(state: Pick<GameState, 'bodies' | 'units' | 'tick' | 'states'>, viewer: Id | null | undefined, given?: LiveSight): SightRule {
  const me = viewer == null ? undefined : state.states.find((s) => s.id === viewer);
  if (!me?.known) return ALL;
  const sight = given ?? liveSight(state, me);
  const live = (bodyId: Id, sector: number) => (sight.get(bodyId)?.[sector] ?? 0) === 1;
  return {
    live,
    unit: (u) => {
      if (u.owner === me.id) return true;
      const b = state.bodies.find((x) => x.id === u.bodyId);
      if (!b) return false;
      // A satellite around a body whose orbit is measured can be tracked; nothing on unknown bodies.
      // Between the bodies there is nothing to track a craft by; one that landed is seen like anything on the ground.
      if (u.kind === 'satellite' && u.layer === 'orbit') return b.kind !== 'star' && skyLevel(me, b) >= 3;
      if (skyLevel(me, b) < 4) return false;
      return live(b.id, sectorOf(u.angle, b.sectors.length));
    },
  };
}

/**
 * Hourly last-seen memory of every state with a knowledge map: foreign units
 * in live sight are recorded with the tick; a record whose spot is in sight
 * while the unit is not is dropped (it moved away). Nothing changes out of
 * sight (a destroyed unit far away stays "last seen").
 */
export function updateSeen(state: GameState): void {
  for (const st of state.states) {
    if (!st.known) continue;
    const sight = liveSight(state, st);
    // UZAY-ARAÇ-1.1 D: buildings of others on explored ground in sight are remembered, or found gone.
    for (const [bodyId, arr] of sight) {
      // KOLONİ-1.1: ground mapped from an orbit counts like explored ground: who looked down on a town once does not land settlers on it.
      const mine = new Set([...(st.known[String(bodyId)] ?? []), ...(st.mapped?.[String(bodyId)] ?? [])]);
      if (mine.size) lookAt(st, state.bodies.find((b) => b.id === bodyId)!, [...mine].filter((i) => arr[i] === 1), state.tick);
    }
    capSites(st);
    const rule = sightFn(state, st.id, sight);
    const now = new Set<Id>();
    for (const u of state.units) {
      if (u.owner === st.id || !rule.unit(u)) continue;
      if (u.kind === 'satellite' && u.layer !== 'orbit') continue;
      now.add(u.id);
      st.seen ??= {};
      const rec: SeenUnit = { owner: u.owner, kind: u.kind, bodyId: u.bodyId, angle: u.angle, tick: state.tick };
      st.seen[String(u.id)] = rec;
    }
    if (!st.seen) continue;
    for (const [k, r] of Object.entries(st.seen)) {
      if (now.has(Number(k))) continue;
      const b = state.bodies.find((x) => x.id === r.bodyId);
      if (!b || (r.kind !== 'satellite' && rule.live(b.id, sectorOf(r.angle, b.sectors.length)))) delete st.seen[k];
    }
    const keys = Object.keys(st.seen);
    if (keys.length > SEEN_CAP) {
      keys.sort((a, c) => st.seen![a]!.tick - st.seen![c]!.tick || Number(a) - Number(c));
      for (const k of keys.slice(0, keys.length - SEEN_CAP)) delete st.seen[k];
    }
    if (!Object.keys(st.seen).length) delete st.seen;
  }
}

let cache: { state: object; tick: number; viewer: Id | null | undefined; units: number; rule: SightRule } | null = null;
/** Per-frame form for render/pick: one rule per state object, tick and viewer (units and colonies only change on ticks). */
export function frameSightFn(state: Pick<GameState, 'bodies' | 'units' | 'tick' | 'states'>, viewer: Id | null | undefined): SightRule {
  if (cache && cache.state === state && cache.tick === state.tick && cache.viewer === viewer && cache.units === state.units.length) return cache.rule;
  const rule = sightFn(state, viewer);
  cache = { state, tick: state.tick, viewer, units: state.units.length, rule };
  return rule;
}
