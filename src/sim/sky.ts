/**
 * F5.0-07: celestial discovery. Per state, every body other than the star and
 * the bodies the state has explored has a knowledge level:
 *   0 hidden     — not drawn, not selectable, nothing projected.
 *   1 silhouette — natural moons of the start world: a dark disc at its rough
 *                  position; surface, name and geology unknown.
 *   2 detected   — an observatory found it: position, name, size and rough
 *                  atmosphere; no surface data.
 *   3 tracked    — orbit measured (needs C_CELESTIAL); while tracked, every
 *                  observing hour maps the hemisphere facing the observer's
 *                  world (geography only, never deposits or colonies).
 *   4 known      — the star, explored bodies, and every body in classic
 *                  worlds / older saves (`sky` absent).
 * Observation is an analytic model (DEC-0035): integer costs from the
 * distance/radius ratio, a solar glare cone and (F5.1-01) occlusion by any
 * body disc crossing the line of sight; no ray casting.
 */
import { atan2Turns, wrapTurns } from './dmath';
import { bodyPositions, rotationAt, timeAt } from './orbit';
import { hasTech } from './researchState';
import { labStaff, type LabInput } from './research';
import type { Body, GameState, Id, PoliticalState, SkyEntry } from './types';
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

/** Integer floor(log2(x)) + 1 for x >= 1 (bit length): engine-independent. */
const bits = (x: number) => (x < 1 ? 1 : 32 - Math.clz32(Math.min(0x7fffffff, Math.floor(x))));
/** Observatory-hours to reach the next level: farther and smaller is harder. */
export function observeCost(distKm: number, radiusKm: number): number {
  return 4 * bits(distKm / Math.max(1, radiusKm));
}
/** Within this cosine of the star's direction a body is lost in glare (about 10°). */
export const GLARE_COS = 0.985;

interface Sight {
  dist: number;
  visible: boolean;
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
  if (star && visible) {
    const s = pos.get(star.id)!;
    const sx = s.x - a.x;
    const sy = s.y - a.y;
    const sd = Math.sqrt(sx * sx + sy * sy);
    // Lost in the star's glare (and the star itself blocks a body right behind it).
    if (sd > 0 && (dx * sx + dy * sy) / (dist * sd) > GLARE_COS) visible = false;
  }
  // F5.1-01: analytic occlusion: another body whose disc crosses the line of sight hides the target.
  if (visible && blockers) {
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
        break;
      }
    }
  }
  return { dist, visible, back: atan2Turns(-dy, -dx) };
}

/**
 * One observing hour of a state. All observation goes to one target: the
 * cheapest body still below the reachable level (2, or 3 with C_CELESTIAL)
 * that is not in the glare; ties by id. Tracked bodies in view are mapped on
 * their facing hemisphere. Returns the observed body id or null.
 */
export function observeHour(state: GameState, st: PoliticalState, milli: number, events: TickEvent[]): Id | null {
  if (!st.sky || milli <= 0) return null;
  const home = state.bodies.find((b) => b.id === state.species[st.speciesIndex]?.homeBodyId);
  if (!home) return null;
  const pos = bodyPositions(state.bodies, timeAt(state.tick));
  const star = state.bodies.find((b) => b.kind === 'star');
  const cap = hasTech(st, 'C_CELESTIAL') ? 3 : 2;
  const power = milli;
  let best: { b: Body; left: number; e: SkyEntry } | null = null;
  for (const b of state.bodies) {
    if (b.id === home.id || b.kind === 'star') continue;
    const lv = skyLevel(st, b);
    const sight = sightOf(pos, home, b, star, state.bodies);
    if (lv === 3 && sight.visible) mapFacing(st, b, sight.back, state.tick);
    if (lv >= cap || !sight.visible) continue;
    const e = st.sky[String(b.id)] ?? { level: 0, progress: 0 };
    const left = observeCost(sight.dist, b.radiusKm) * 1000 - e.progress;
    if (!best || left < best.left || (left === best.left && b.id < best.b.id)) best = { b, left, e };
  }
  if (!best) return null;
  const e = best.e;
  e.progress += power;
  st.sky[String(best.b.id)] = e;
  if (power >= best.left) {
    // A hidden body is detected directly (level 0 -> 2): a silhouette is only the start view of home moons.
    e.level = e.level === 0 ? 2 : ((e.level + 1) as SkyEntry['level']);
    e.progress = 0;
    events.push({ type: 'bodyDetected', stateId: st.id, bodyId: best.b.id, level: e.level as 1 | 2 | 3 });
  }
  return best.b.id;
}

/** Hemisphere facing the observer (±1/8 turn around the sub-observer point) becomes mapped geography. */
function mapFacing(st: PoliticalState, b: Body, backTurns: number, tick: number): void {
  const n = b.sectors.length;
  if (!n) return;
  const surf = wrapTurns(backTurns - rotationAt(b, timeAt(tick)));
  const c = Math.min(n - 1, Math.floor(surf * n));
  const r = Math.max(1, Math.floor(n / 8));
  const key = String(b.id);
  st.mapped ??= {};
  const set = new Set(st.mapped[key] ?? []);
  const before = set.size;
  for (let k = -r; k <= r; k++) set.add((c + k + n) % n);
  if (set.size !== before || !st.mapped[key]) st.mapped[key] = [...set].sort((x, y) => x - y);
}

/** Rough, player-facing atmosphere class (level 2+): no composition, no exact pressure. */
export function roughAtmosphere(b: Body): string {
  const k = b.atmosphereKm;
  return k <= 1 ? 'atmosfer yok ya da çok ince' : k < 40 ? 'ince atmosfer' : k < 150 ? 'belirgin atmosfer' : 'yoğun atmosfer';
}
