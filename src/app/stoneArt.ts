/**
 * ASTEROİT-1 A: small bodies on the map. Far away each known one is a small sign of its own, several on one spot are one sign
 * with their number; near by a few loose pebbles float round it. The pebbles are paint: nothing can be tapped, nothing is in
 * them, and they stand only round bodies the viewer knows, so they never tell of one that was not found.
 */
import { isSmall } from '../sim/approach';
import { hash32 } from '../sim/biosphere';
import { relativeOrbitPosition } from '../sim/orbit';
import { tailOf } from '../sim/smallBodies';
import type { Body, GameState, Id } from '../sim/types';
import type { HudRect } from './render';

const TAU = Math.PI * 2;
/** Under this radius on the screen (px) a small body is drawn as a sign. */
export const STONE_SIGN_PX = 7;
/** Signs nearer than this to each other (px) are one. */
const JOIN_PX = 20;
const PEBBLES_FROM_PX = 14;

export interface StoneSpot {
  body: Body;
  x: number;
  y: number;
  /** Radius on the screen. */
  r: number;
  /** 1 a shadow, 2 seen, 3 orbit measured, 4 known. */
  level: number;
  /** A comet near its star: length of the tail (0..1) and its direction on the screen. */
  tail?: { k: number; x: number; y: number };
}
/** The tail points away from the star, whichever way the comet flies. */
export function cometTail(b: Body, t: number, toStar: { x: number; y: number }, turn: number): Pick<StoneSpot, 'tail'> {
  if (b.family !== 'comet' || !b.orbit) return {};
  const p = relativeOrbitPosition(b.orbit, t);
  const k = tailOf(b, Math.hypot(p.x, p.y));
  const d = Math.hypot(toStar.x, toStar.y);
  if (!k || !d) return {};
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return { tail: { k, x: -(c * toStar.x - s * toStar.y) / d, y: -(s * toStar.x + c * toStar.y) / d } };
}
export interface StoneMark {
  x: number;
  y: number;
  ids: Id[];
  name: string | null;
  level: number;
  /** Own mining run there: at work, or waiting. */
  run: 'work' | 'wait' | null;
}
/** Joins signs that would lie on each other; the chosen body and those with a run stay readable. */
export function joinStones(spots: readonly StoneSpot[], runs: ReadonlyMap<Id, 'work' | 'wait'>, selected: Id | null): StoneMark[] {
  const rank = (s: StoneSpot) => (s.body.id === selected ? 0 : runs.has(s.body.id) ? 1 : s.body.family ? 2 : 3);
  const out: StoneMark[] = [];
  const cells = new Map<string, StoneMark[]>();
  const cell = (v: number) => Math.floor(v / JOIN_PX);
  for (const s of [...spots].sort((a, b) => rank(a) - rank(b) || a.body.id - b.body.id)) {
    let hit: StoneMark | undefined;
    for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) hit = cells.get(`${cell(s.x) + i}:${cell(s.y) + j}`)?.find((m) => Math.hypot(m.x - s.x, m.y - s.y) < JOIN_PX);
    if (hit) {
      hit.ids.push(s.body.id);
      hit.level = Math.max(hit.level, s.level);
      hit.run ??= runs.get(s.body.id) ?? null;
      continue;
    }
    const m: StoneMark = { x: s.x, y: s.y, ids: [s.body.id], name: s.level > 1 ? s.body.name : null, level: s.level, run: runs.get(s.body.id) ?? null };
    const k = `${cell(s.x)}:${cell(s.y)}`;
    cells.set(k, [...(cells.get(k) ?? []), m]);
    out.push(m);
  }
  return out;
}
const SHAPE = [0.95, 0.72, 1.05, 0.78, 0.92, 0.82, 1.0];
function lump(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number): void {
  ctx.beginPath();
  SHAPE.forEach((k, i) => {
    const a = turn + (i / SHAPE.length) * TAU;
    if (i) ctx.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
    else ctx.moveTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
  });
  ctx.closePath();
}
/** Crossed pick and drill: a run of the viewer works there. */
function pickSign(ctx: CanvasRenderingContext2D, x: number, y: number, state: 'work' | 'wait'): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(18,14,10,0.88)';
  ctx.strokeStyle = state === 'wait' ? '#e3b866' : '#9fd39a';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.lineTo(3, -3);
  ctx.moveTo(-0.5, -4.6);
  ctx.quadraticCurveTo(4.4, -4.4, 4.6, 0.5);
  ctx.stroke();
  ctx.restore();
}
export interface StoneStats {
  signs: number;
  joined: number;
  pebbles: number;
  runs: number;
  tails: number;
}
export function drawStones(ctx: CanvasRenderingContext2D, state: GameState, spots: readonly StoneSpot[], o: { viewer: Id | null; selected: Id | null; activity: boolean; width: number; height: number; hidden: (x: number, y: number) => boolean; boxes: HudRect[] }): StoneStats | null {
  if (!spots.length) return null;
  const stats: StoneStats = { signs: 0, joined: 0, pebbles: 0, runs: 0, tails: 0 };
  const runs = new Map<Id, 'work' | 'wait'>();
  if (o.activity) for (const r of state.states.find((s) => s.id === o.viewer)?.runs ?? []) runs.set(r.to, r.wait && !r.paused ? 'wait' : (runs.get(r.to) ?? 'work'));
  const on = (s: { x: number; y: number }, m = 30) => s.x > -m && s.y > -m && s.x < o.width + m && s.y < o.height + m;
  ctx.save();
  for (const s of spots) {
    if (!s.tail || !on(s)) continue;
    const long = (14 + 34 * s.tail.k) * Math.max(1, s.r / 8);
    const wide = Math.max(3, s.r * 0.9);
    const g = ctx.createLinearGradient(s.x, s.y, s.x + s.tail.x * long, s.y + s.tail.y * long);
    g.addColorStop(0, 'rgba(190,225,255,0.6)');
    g.addColorStop(1, 'rgba(190,225,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(s.x - s.tail.y * wide * 0.5, s.y + s.tail.x * wide * 0.5);
    ctx.lineTo(s.x + s.tail.x * long - s.tail.y * wide * 1.6, s.y + s.tail.y * long + s.tail.x * wide * 1.6);
    ctx.lineTo(s.x + s.tail.x * long + s.tail.y * wide * 1.6, s.y + s.tail.y * long - s.tail.x * wide * 1.6);
    ctx.lineTo(s.x + s.tail.y * wide * 0.5, s.y - s.tail.x * wide * 0.5);
    ctx.fill();
    stats.tails++;
  }
  const marks = joinStones(spots.filter((s) => s.r < STONE_SIGN_PX && on(s)), runs, o.selected);
  ctx.font = '10px system-ui';
  ctx.textAlign = 'center';
  for (const m of marks) {
    const own = m.ids.includes(o.selected ?? -1);
    ctx.fillStyle = m.level >= 3 ? '#8f7d66' : '#0b0d13';
    ctx.strokeStyle = own ? '#ffcf7a' : m.level >= 3 ? 'rgba(236,222,196,0.9)' : 'rgba(170,190,220,0.6)';
    ctx.lineWidth = own ? 2 : 1.1;
    if (m.level < 2) ctx.setLineDash([2, 2]);
    if (m.ids.length > 1) {
      lump(ctx, m.x + 3, m.y - 2.5, 4.2, 1);
      ctx.fill();
      ctx.stroke();
    }
    lump(ctx, m.x, m.y, 5, m.ids[0]! % 7);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    stats.signs++;
    stats.joined += m.ids.length - 1;
    if (m.run) {
      pickSign(ctx, m.x + 11, m.y - 10, m.run);
      stats.runs++;
    }
    const text = m.ids.length > 1 ? `${own || m.run ? `${m.name ?? '?'} ` : ''}×${m.ids.length}` : (m.name ?? '?');
    // A name only where there is room for it (its width reckoned, not measured): never on another label and never under the controls.
    const w = 2.9 * text.length + 2;
    const box = { x0: m.x - w, y0: m.y + 6, x1: m.x + w, y1: m.y + 19 };
    if (!own && (marks.length > 40 || o.hidden(m.x, m.y + 12) || o.boxes.some((q) => q.x0 < box.x1 && box.x0 < q.x1 && q.y0 < box.y1 && box.y0 < q.y1))) continue;
    o.boxes.push(box);
    ctx.fillStyle = own ? '#ffe2ab' : 'rgba(222,214,198,0.82)';
    ctx.fillText(text, m.x, m.y + 16);
  }
  for (const s of spots) {
    if (s.r < STONE_SIGN_PX || !on(s, s.r * 2.5)) continue;
    if (s.r >= PEBBLES_FROM_PX && s.level >= 3) for (let k = 0; k < 9; k++) {
      // They keep their place round the body: no ticking, no random in a frame.
      const h = hash32(s.body.id, k, 0x57);
      const a = ((h & 1023) / 1024) * TAU;
      const d = s.r * (1.55 + ((h >>> 10) & 255) / 300);
      const [x, y] = [s.x + Math.cos(a) * d, s.y + Math.sin(a) * d];
      if (!on({ x, y }, 4)) continue;
      ctx.fillStyle = `rgba(150,138,120,${0.28 + ((h >>> 18) & 15) / 60})`;
      lump(ctx, x, y, Math.max(0.8, Math.min(3.4, s.r * 0.006 * (1 + ((h >>> 22) & 3)))), a);
      ctx.fill();
      stats.pebbles++;
    }
    const run = runs.get(s.body.id);
    if (run) {
      pickSign(ctx, s.x, Math.max(14, s.y - s.r * 1.25 - 12), run);
      stats.runs++;
    }
  }
  ctx.restore();
  return stats;
}
/** Which bodies `drawStones` takes over from the plain drawing. */
export const asSign = (b: Body, r: number): boolean => isSmall(b) && r < STONE_SIGN_PX;
