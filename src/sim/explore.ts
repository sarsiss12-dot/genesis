/**
 * Exploration and per-state knowledge (F2.1-06). A state with a knowledge
 * map (`known`, new pregame games) only knows the sectors its surface units
 * have physically reached or seen; movement reveals sectors within the
 * species' sight. No teleport, no full reveal. States with `known: null`
 * (classic worlds, older saves) have no exploration fog.
 */
import { sectorCenter, sectorOf } from './coords';
import { blockedReason, blockedText, designOf } from './speciesRules';
import { speciesEffects } from './species';
import { findBody } from './orbit';
import { hasGear } from './fits';
import type { Body, GameState, Id, PoliticalState, Unit } from './types';

export function isKnown(st: Pick<PoliticalState, 'known'>, bodyId: Id, sector: number): boolean {
  if (!st.known) return true;
  const list = st.known[String(bodyId)];
  if (!list) return false;
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = list[mid]!;
    if (v === sector) return true;
    if (v < sector) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

/**
 * KOMPLEKS-3: what a surface sample of a tile is good for. `trace`: the tile is seen and shows a trace, so the sample
 * names an ore. `silent`: seen ground without any trace is known to be empty; its sample still earns its research
 * points, but no automatic team does it before the traces and the unknown ground. Null: unseen or already analysed.
 * It reads only what the map shows the owner (knowledge.ts, signal 0).
 */
export function sampleWorth(st: PoliticalState, body: Body, sector: number): 'trace' | 'silent' | null {
  if (!st.assayed || !isKnown(st, body.id, sector) || st.assayed[String(body.id)]?.includes(sector)) return null;
  return Object.values(body.sectors[sector]!.surface).some((v) => v > 0) ? 'trace' : 'silent';
}

/**
 * KOMPLEKS-3.1: whether an automatic team standing on silent ground samples it before it goes on to `next`. Until the
 * state has found its first new element the traces and the unknown ground come first (K3). After that, or once half of
 * the body is seen, it samples in passing while no visible trace waits: walking back for the points later costs days.
 */
export function samplesSilent(st: PoliticalState, body: Body, next: { sector: number | null; silent?: true }): boolean {
  if (next.sector === null || next.silent) return true;
  if (sampleWorth(st, body, next.sector) === 'trace') return false;
  return (st.known?.[String(body.id)]?.length ?? 0) * 2 >= body.sectors.length || Object.values(st.found ?? {}).some((f) => f.tick > 0);
}

/** Add sectors to a state's knowledge (kept sorted and unique). */
export function markKnown(st: PoliticalState, bodyId: Id, sectors: readonly number[]): void {
  if (!st.known) return;
  const key = String(bodyId);
  const set = new Set(st.known[key] ?? []);
  const before = set.size;
  for (const s of sectors) set.add(s);
  if (set.size !== before || !st.known[key]) st.known[key] = [...set].sort((a, b) => a - b);
}

/** Sectors seen on each side of a unit: 1, or 2 with high perception. */
export function sightSectors(state: GameState, owner: Id, medium?: 'land' | 'liquid'): number {
  const base = speciesEffects(designOf(state, owner)).perception >= 1150 ? 2 : 1;
  // BİLİM-1: optics or sonar gear from an outfitting bench adds one sector in that medium.
  const st = medium ? state.states.find((s) => s.id === owner) : undefined;
  return base + (st && medium && hasGear(st, medium === 'land' ? 'landSight' : 'seaSight') ? 1 : 0);
}

export function revealAround(state: GameState, st: PoliticalState, body: Body, sector: number): void {
  const n = body.sectors.length;
  const r = sightSectors(state, st.id, body.sectors[sector] && body.sectors[sector]!.elevationM < body.seaLevelM ? 'liquid' : 'land');
  const out: number[] = [];
  for (let k = -r; k <= r; k++) out.push((sector + k + n) % n);
  markKnown(st, body.id, out);
}

/**
 * Sectors other units of the owner already head for or work on (one search party per place, K2-1:
 * teams and vehicles together).
 */
export function reservedSectors(state: GameState, u: Unit, n: number): Set<number> {
  const out = new Set<number>();
  for (const o of state.units) {
    if (o === u || o.owner !== u.owner || o.bodyId !== u.bodyId) continue;
    if (o.surveyAt !== undefined) out.add(o.surveyAt);
    const busy = o.kind === 'vehicle' ? o.vehicle?.task?.kind === 'explore' : o.explore && (o.kind === 'scout' || o.kind === 'ground');
    if (!busy) continue;
    if (o.status === 'moving' && o.targetAngle !== null) out.add(sectorOf(o.targetAngle, n));
    if (o.surveyEnd >= 0) out.add(sectorOf(o.angle, n));
  }
  return out;
}

export interface ExploreTarget {
  sector: number | null;
  /** Why each direction is closed (player-facing), when nothing is reachable. */
  reason: string;
  /** Nothing but silent ground is left to sample. */
  silent?: true;
}

/**
 * Nearest unknown sector the unit can physically reach along the surface,
 * searching both directions until the route is blocked.
 */
export function nearestUnknown(state: GameState, u: Unit): ExploreTarget {
  const st = state.states.find((s) => s.id === u.owner)!;
  const body = findBody(state, u.bodyId)!;
  const n = body.sectors.length;
  const d = designOf(state, u.owner);
  const start = sectorOf(u.angle, n);
  const why: string[] = [];
  // F6.3-03: sectors another exploring team of the owner is already heading to (or analysing) are reserved.
  const taken = reservedSectors(state, u, n);
  // A team with automatic analysis also goes to seen ground with a trace. KOMPLEKS-3: whichever is nearer comes
  // first, so the traces along the way are read in passing instead of on a second lap; silent ground comes last.
  const survey = !!u.autoSurvey && !!st.assayed && body.surfaceKind === 'rocky';
  let best: { sector: number; dist: number } | null = null;
  let sample: { sector: number; dist: number } | null = null;
  let silent: { sector: number; dist: number } | null = null;
  for (const dir of [1, -1]) {
    for (let k = 1; k < n; k++) {
      const i = (start + dir * k + n * n) % n;
      const block = blockedReason(d, body, body.sectors[i]!);
      if (block) {
        why.push(`${dir > 0 ? 'doğu' : 'batı'} yönü kapalı (${blockedText(block)})`);
        break;
      }
      if (taken.has(i)) continue;
      if (!isKnown(st, body.id, i)) {
        if (!best || k < best.dist) best = { sector: i, dist: k };
        break;
      }
      const worth = survey ? sampleWorth(st, body, i) : null;
      if (worth === 'trace' && (!sample || k < sample.dist)) sample = { sector: i, dist: k };
      if (worth === 'silent' && (!silent || k < silent.dist)) silent = { sector: i, dist: k };
      if (k === n - 1) why.push(`${dir > 0 ? 'doğu' : 'batı'} yönünde bilinmeyen alan kalmadı`);
    }
  }
  const pick = sample && (!best || sample.dist <= best.dist) ? sample : (best ?? silent);
  return pick ? { sector: pick.sector, reason: '', ...(pick === silent ? { silent: true as const } : {}) } : { sector: null, reason: why.length ? why.join('; ') : taken.size ? 'kalan hedeflere diğer ekipler gidiyor' : 'erişilebilir bilinmeyen alan yok' };
}

/** Point an exploring unit at its next target; false when exploration has to stop. */
export function retargetExplorer(state: GameState, u: Unit): ExploreTarget {
  const t = nearestUnknown(state, u);
  if (t.sector === null) return t;
  const n = findBody(state, u.bodyId)!.sectors.length;
  u.targetAngle = sectorCenter(t.sector, n);
  u.status = 'moving';
  u.stallReason = null;
  return t;
}
