/**
 * UZAY-ARAÇ-1.1 D (YERSEC-04): the "?" of the map: what of others was really seen and is out of sight now, where it was then.
 * Drawn only from the viewer's own records (sim/lastSeen, sim/sight); the thing itself is never asked, so that nothing of
 * what became of it shows. In sight the ordinary picture stands there and no mark. A building an observatory makes out this
 * very hour carries a small house in place of the "?". No live target: a tap tells when it was seen and what is not known.
 */
import { sectorOf } from '../sim/coords';
import { FRESH_TICKS } from '../sim/lastSeen';
import { FAMILY } from '../sim/macro';
import type { SightRule } from '../sim/sight';
import type { Body, GameState, Id, SeenSite, SeenUnit, UnitKind } from '../sim/types';
import type { Camera } from './camera';
import { SYMBOL_MIN_PX } from './mapSymbols';
import { unitAnchor, type VisualBody } from './scale';

const TAU = Math.PI * 2;
const R = 9;
/** Marks nearer than this share one with a number. */
const NEAR = 22;

/** One remembered thing: its record and the key it is picked by. */
export type Trace = { key: string; bodyId: Id; sector: number } & ({ site: SeenSite; unit?: undefined } | { unit: SeenUnit; site?: undefined });
export interface TraceMark { x: number; y: number; bodyId: Id; owner: Id; fresh: boolean; list: Trace[] }

let drawn: TraceMark[] = [];
/** The marks of the last drawn frame (tap, tests). */
export const traceMarks = (): readonly TraceMark[] => drawn;

export const clearTraces = (): void => void (drawn = []);

/** Everything the viewer remembers of others and does not see now. */
export function tracesOf(state: GameState, viewer: Id | null | undefined, sight: SightRule, knows: (bodyId: Id, sector: number) => boolean): Trace[] {
  const st = viewer == null ? undefined : state.states.find((q) => q.id === viewer);
  if (!st?.known) return [];
  const out: Trace[] = [];
  for (const [k, list] of Object.entries(st.sites ?? {})) {
    const bodyId = Number(k);
    for (const r of list) if (!(knows(bodyId, r.sector) && sight.live(bodyId, r.sector))) out.push({ key: `s${k}:${r.sector}:${r.slot}`, bodyId, sector: r.sector, site: r });
  }
  for (const [k, r] of Object.entries(st.seen ?? {})) {
    const b = state.bodies.find((x) => x.id === r.bodyId);
    if (!b) continue;
    // The same unit in sight elsewhere: its record is brought up to date within the hour.
    const u = state.units.find((x) => x.id === Number(k));
    if (u && sight.unit(u)) continue;
    const sector = b.sectors.length ? sectorOf(r.angle, b.sectors.length) : 0;
    if (r.kind !== 'satellite' && knows(b.id, sector) && sight.live(b.id, sector)) continue;
    out.push({ key: `u${k}`, bodyId: b.id, sector, unit: r });
  }
  return out;
}

export interface TracePlace {
  cam: Camera;
  layout: Map<Id, VisualBody>;
  /** Drawn height of the ground (1 = mean radius) at a part of a tile. */
  ground(b: Body, angle: number, r: number): number;
  hidden(x: number, y: number): boolean;
}
function markOf(state: GameState, t: Trace, w: TracePlace): { x: number; y: number } | null {
  const b = state.bodies.find((x) => x.id === t.bodyId)!;
  const vis = w.layout.get(t.bodyId);
  const r = (vis?.r ?? 0) * w.cam.zoom;
  if (!vis || r < SYMBOL_MIN_PX) return null;
  if (t.unit?.kind === 'satellite') return w.cam.worldToScreen(unitAnchor(state, b, vis, { layer: 'orbit', angle: t.unit.angle, altitudeKm: 0, kind: 'satellite', owner: t.unit.owner }, w.cam.zoom));
  const at = t.site ? (t.sector + (t.site.slot + t.site.width / 2) / 3) / b.sectors.length : t.unit.angle;
  const c = w.cam.worldToScreen(vis);
  const a = (at + vis.rotation) * TAU + w.cam.rot;
  const d = r * w.ground(b, at, r) + R + 5;
  return { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
}
/** Places, groups and draws the marks; how many things they stand for. */
export function drawTraces(ctx: CanvasRenderingContext2D, state: GameState, list: readonly Trace[], color: ReadonlyMap<Id, string>, w: TracePlace): { marks: number; things: number } {
  drawn = [];
  let things = 0;
  for (const t of list) {
    const p = markOf(state, t, w);
    if (!p || p.x < -R || p.y < -R || p.x > w.cam.width + R || p.y > w.cam.height + R) continue;
    if (w.hidden(p.x, p.y)) continue;
    const r = t.site ?? t.unit;
    const fresh = !!t.site && state.tick - r.tick < FRESH_TICKS;
    things++;
    const with_ = drawn.find((m) => m.bodyId === t.bodyId && m.owner === r.owner && m.fresh === fresh && Math.hypot(m.x - p.x, m.y - p.y) < NEAR);
    if (with_) with_.list.push(t);
    else drawn.push({ ...p, bodyId: t.bodyId, owner: r.owner, fresh, list: [t] });
  }
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const m of drawn) {
    ctx.globalAlpha = m.fresh ? 0.95 : 0.62;
    ctx.fillStyle = 'rgba(14,16,21,0.85)';
    ctx.strokeStyle = color.get(m.owner) ?? '#c8c0b0';
    ctx.lineWidth = 1.2;
    ctx.setLineDash(m.fresh ? [] : [3, 2.5]);
    ctx.beginPath();
    ctx.arc(m.x, m.y, R, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#e8dcc0';
    if (m.fresh) {
      ctx.beginPath();
      ctx.moveTo(m.x - 5, m.y);
      ctx.lineTo(m.x, m.y - 5);
      ctx.lineTo(m.x + 5, m.y);
      ctx.lineTo(m.x + 3.4, m.y);
      ctx.lineTo(m.x + 3.4, m.y + 4);
      ctx.lineTo(m.x - 3.4, m.y + 4);
      ctx.lineTo(m.x - 3.4, m.y);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.font = '700 12px system-ui';
      ctx.fillText('?', m.x, m.y + 0.5);
    }
    if (m.list.length > 1) {
      ctx.font = '700 9px system-ui';
      ctx.fillText(String(m.list.length), m.x + R + 4, m.y - R + 2);
    }
  }
  ctx.restore();
  return { marks: drawn.length, things };
}
/** The mark under a finger. */
export function hitTrace(at: { x: number; y: number }, reach = 16): TraceMark | null {
  let best: { m: TraceMark; d: number } | null = null;
  for (const m of drawn) {
    const d = Math.hypot(m.x - at.x, m.y - at.y);
    if (d <= reach && (!best || d < best.d)) best = { m, d };
  }
  return best?.m ?? null;
}

// ---------------------------------------------------------------- in words

const UNIT_WORD: Record<UnitKind, string> = { ground: 'İşçi birimi', aircraft: 'Hava aracı', satellite: 'Uydu', scout: 'Kâşif', vehicle: 'Araç' };
export function traceTitle(t: Trace): string {
  return t.site ? `${FAMILY[t.site.family].label} yapısı` : UNIT_WORD[t.unit.kind];
}
/** Game time of a look, and how long ago. */
export function traceWhen(tick: number, now: number): string {
  const clock = `Gün ${Math.floor(tick / 1440) + 1} · ${String(Math.floor((tick % 1440) / 60)).padStart(2, '0')}:${String(tick % 60).padStart(2, '0')}`;
  const h = Math.max(0, Math.floor((now - tick) / 60));
  return `${clock} (${h < 48 ? `${h} sa` : `${Math.floor(h / 24)} gün`} önce)`;
}
/** Only what was read off at the last look; the rest is said to be unknown. */
export function traceLines(state: GameState, t: Trace): string[] {
  const r = t.site ?? t.unit;
  const b = state.bodies.find((x) => x.id === t.bodyId)!;
  const fresh = !!t.site && state.tick - r.tick < FRESH_TICKS;
  return [
    `Sahibi: ${state.states.find((x) => x.id === r.owner)?.name ?? '?'} (o sırada)`,
    `Yer: ${b.name} · s${t.sector}${t.unit ? ' · son görüldüğü nokta' : ''}`,
    `Son gözlem: ${traceWhen(r.tick, state.tick)}`,
    fresh ? 'Gözlemevi bu saat uzaktan seçti; iç durumu bilinmiyor.' : `Görüş dışında: mevcut durum bilinmiyor${t.unit ? '; başka yere gitmiş olabilir' : ''}.`,
  ];
}
