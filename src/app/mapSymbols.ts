/**
 * F6.3-CLOSE-05: map role pictograms (docs/design/unit-map-symbols.png).
 *
 * At far/mid zoom a unit is shown as a small black/gold HUD disc with a role pictogram
 * (binoculars = scout team, tracked vehicle = land, airframe = air, submarine = aquatic,
 * pickaxe = an active worker crew). The disc sits on the outward radial projection of the
 * unit's real, current position (no snap to a sector centre) and a short leader line points
 * back at that position (a submarine's depth stays visible). Same-class units of one owner
 * that are close on the rim share a disc with the real count. At near zoom the real model
 * is drawn instead (the caller decides the LOD per class).
 *
 * Render-only: nothing here touches the simulation; visibility comes from the caller's sight
 * rule (the same one the units obey), so fog is unchanged.
 */
import type { Body, GameState, Id, Unit, WorkOrder } from '../sim/types';
import { isOcean } from '../sim/coords';
import { loadAngle } from '../sim/haulView';
import type { Camera } from './camera';
import { PROFILE_MIN_PX, reliefScale, surfaceFactor } from './relief';
import type { VisualBody } from './scale';
import { unitAnchor } from './scale';

export type RoleIcon = 'scout' | 'land' | 'air' | 'sub' | 'worker' | 'cargo';
export const ROLE_LABEL: Record<RoleIcon, string> = { scout: 'Keşif', land: 'Kara', air: 'Hava', sub: 'Sucul', worker: 'İşçi', cargo: 'Yük' };
/** Cargo discs of one body at once: transport is seen in bulk, not load by load. */
export const CARGO_MAX = 6;

/** Body radius (px) below which no pictograms are drawn (the body is a dot). */
export const SYMBOL_MIN_PX = 40;
/** Disc radius (px) and the selected disc radius. */
export const SYMBOL_R = 11;
export const SYMBOL_R_SEL = 13;
/** Gap between the surface (or the unit, if higher) and the disc's inner edge. */
export const SYMBOL_GAP = 16;

/** Role of a unit on the map, or null where no pictogram exists (orbit: no space class yet). */
export function unitRole(u: Pick<Unit, 'kind' | 'layer' | 'vehicle'>): RoleIcon | null {
  if (u.layer === 'orbit' || u.kind === 'satellite') return null;
  if (u.kind === 'scout') return 'scout';
  // The 'ground' unit is the worker crew ("işçi"): the pickaxe, like a crew working on a site.
  if (u.kind === 'ground') return 'worker';
  if (u.kind === 'aircraft') return 'air';
  if (u.kind === 'vehicle' && u.vehicle) {
    const c = u.vehicle.look.cls;
    return c === 'air' ? 'air' : c === 'sub' || c === 'sea' ? 'sub' : 'land';
  }
  return null;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface SymbolMark {
  role: RoleIcon;
  owner: Id;
  bodyId: Id;
  /** Member unit ids (representative first). Empty for worker crews. */
  ids: Id[];
  /** Worker crews: the sector of the representative order. */
  sector: number | null;
  count: number;
  /** Screen position of the representative's real position (leader end). */
  ax: number;
  ay: number;
  /** Disc centre and radius. */
  x: number;
  y: number;
  r: number;
  selected: boolean;
}

export interface SymbolInput {
  state: GameState;
  cam: Camera;
  layout: Map<Id, VisualBody>;
  viewer: Id | null;
  layer: 'surface' | 'underground' | 'orbit';
  selectedUnit: Id | null;
  /** The renderer's live-sight rule for units. */
  visible: (u: Unit) => boolean;
  /** Per role: body radius (px) from which the real model is drawn instead of a pictogram. */
  nearPx: (role: RoleIcon) => number;
  /** Sector arc (px) from which worker crews are drawn as figures at their sites. */
  workerArcPx: number;
  /** HUD rectangles and other labels (activity) a disc must not cover. */
  rects: readonly Box[];
  obstacles?: readonly Box[];
  width: number;
  height: number;
}

const TAU = Math.PI * 2;

interface Entry {
  role: RoleIcon;
  owner: Id;
  id: Id | null;
  sector: number | null;
  ax: number;
  ay: number;
  th: number;
  dist: number;
  selected: boolean;
}

/** Active (working) orders: crew present, arrived, not paused or waiting. */
function working(o: WorkOrder, tick: number): boolean {
  return o.layer === 'surface' && !!o.crew && !o.paused && !o.wait && !(o.arrive !== undefined && o.arrive > tick);
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Lay out the pictograms of every drawn body (pure: same input, same marks). */
export function layoutSymbols(inp: SymbolInput): { marks: SymbolMark[]; hidden: number } {
  const { state, cam, layout } = inp;
  if (inp.layer === 'orbit') return { marks: [], hidden: 0 };
  const perBody = new Map<Id, Entry[]>();
  const add = (b: Body, e: Entry) => {
    const l = perBody.get(b.id);
    if (l) l.push(e);
    else perBody.set(b.id, [e]);
  };
  const bodyOf = new Map(state.bodies.map((b) => [b.id, b]));
  for (const u of state.units) {
    const role = unitRole(u);
    if (!role) continue;
    if (inp.layer === 'underground' && role === 'air') continue;
    const b = bodyOf.get(u.bodyId);
    const vis = b && layout.get(b.id);
    if (!b || !vis) continue;
    const sr = vis.r * cam.zoom;
    if (sr < SYMBOL_MIN_PX || sr >= inp.nearPx(role)) continue;
    if (!inp.visible(u)) continue;
    const c = cam.worldToScreen(vis);
    const p = cam.worldToScreen(unitAnchor(state, b, vis, u, cam.zoom));
    add(b, { role, owner: u.owner, id: u.id, sector: null, ax: p.x, ay: p.y, th: Math.atan2(p.y - c.y, p.x - c.x), dist: Math.hypot(p.x - c.x, p.y - c.y), selected: inp.selectedUnit === u.id });
  }
  // Worker crews: the viewer's own active orders (others' orders are not known to the viewer).
  const me = inp.viewer == null ? undefined : state.states.find((s) => s.id === inp.viewer);
  for (const col of me?.life?.colonies ?? []) {
    const b = bodyOf.get(col.bodyId);
    const vis = b && layout.get(b.id);
    if (!b || !vis || !b.sectors.length) continue;
    const sr = vis.r * cam.zoom;
    const n = b.sectors.length;
    if (sr < SYMBOL_MIN_PX || (TAU * sr) / n >= inp.workerArcPx) continue;
    const c = cam.worldToScreen(vis);
    for (const o of col.orders) {
      if (!working(o, state.tick)) continue;
      const th = ((o.sector + 0.5) / n + vis.rotation) * TAU + cam.rot;
      // The work itself: on the ground, or on the seabed under liquid.
      const gr = sr < PROFILE_MIN_PX ? sr : sr * surfaceFactor(b, (o.sector + 0.5) / n, isOcean(b, b.sectors[o.sector]!) ? 'solid' : 'top', reliefScale(sr));
      add(b, { role: 'worker', owner: me!.id, id: null, sector: o.sector, ax: c.x + Math.cos(th) * gr, ay: c.y + Math.sin(th) * gr, th: Math.atan2(Math.sin(th), Math.cos(th)), dist: gr, selected: false });
    }
  }
  // LOJİSTİK-1: what the viewer's own carrier teams have on the road, at its real place on its way (the vehicles show themselves).
  for (const col of inp.layer === 'surface' ? (me?.life?.colonies ?? []) : []) {
    const b = bodyOf.get(col.bodyId);
    const vis = b && layout.get(b.id);
    if (!b || !vis || !b.sectors.length || !col.loads) continue;
    const sr = vis.r * cam.zoom;
    if (sr < SYMBOL_MIN_PX) continue;
    const c = cam.worldToScreen(vis);
    for (const l of col.loads) {
      if (l.step !== 'way' || l.unit !== undefined || l.a === l.b) continue;
      const at = loadAngle(state, b, l);
      const th = (at + vis.rotation) * TAU + cam.rot;
      const q = b.sectors[Math.floor(at * b.sectors.length)]!;
      const gr = sr < PROFILE_MIN_PX ? sr : sr * surfaceFactor(b, at, isOcean(b, q) ? 'solid' : 'top', reliefScale(sr));
      add(b, { role: 'cargo', owner: me!.id, id: null, sector: l.a, ax: c.x + Math.cos(th) * gr, ay: c.y + Math.sin(th) * gr, th: Math.atan2(Math.sin(th), Math.cos(th)), dist: gr, selected: false });
    }
  }
  const marks: SymbolMark[] = [];
  let hidden = 0;
  const placed: Box[] = [...(inp.obstacles ?? [])];
  for (const [bodyId, list] of perBody) {
    const vis = layout.get(bodyId)!;
    const sr = vis.r * cam.zoom;
    const c = cam.worldToScreen(vis);
    const ring = sr + SYMBOL_GAP + SYMBOL_R;
    // Group: same owner and role, neighbours closer than two discs along the ring (seam handled).
    const byKey = new Map<string, Entry[]>();
    for (const e of list) {
      const k = `${e.owner}|${e.role}`;
      const l = byKey.get(k);
      if (l) l.push(e);
      else byKey.set(k, [e]);
    }
    const groups: Entry[][] = [];
    const near = (SYMBOL_R * 2.4) / ring;
    for (const l of byKey.values()) {
      l.sort((p, q) => p.th - q.th || (p.id ?? p.sector ?? 0) - (q.id ?? q.sector ?? 0));
      const gs: Entry[][] = [];
      for (const e of l) {
        const g = gs[gs.length - 1];
        if (g && e.th - g[g.length - 1]!.th < near) g.push(e);
        else gs.push([e]);
      }
      // 0/360 seam: the last group continues into the first.
      if (gs.length > 1 && gs[0]![0]!.th + TAU - gs[gs.length - 1]![gs[gs.length - 1]!.length - 1]!.th < near) gs[0] = [...gs.pop()!, ...gs[0]!];
      groups.push(...gs);
    }
    // Priority: selected, then own, then bigger groups; each takes the first free place.
    const own = (g: Entry[]) => g[0]!.owner === inp.viewer;
    // Loads never take a place from a unit or a crew.
    const load = (g: Entry[]) => Number(g[0]!.role === 'cargo');
    let cargo = 0;
    groups.sort((p, q) => load(p) - load(q) || Number(q.some((e) => e.selected)) - Number(p.some((e) => e.selected)) || Number(own(q)) - Number(own(p)) || q.length - p.length || p[0]!.th - q[0]!.th);
    for (const g of groups) {
      if (load(g) && ++cargo > CARGO_MAX) {
        hidden++;
        continue;
      }
      const sel = g.find((e) => e.selected);
      const rep = sel ?? [...g].sort((p, q) => (p.id ?? Infinity) - (q.id ?? Infinity) || (p.sector ?? 0) - (q.sector ?? 0))[0]!;
      let sx = 0;
      let sy = 0;
      for (const e of g) {
        sx += Math.cos(e.th);
        sy += Math.sin(e.th);
      }
      const th = Math.atan2(sy, sx);
      const r = sel ? SYMBOL_R_SEL : SYMBOL_R;
      const base = Math.max(sr, ...g.map((e) => e.dist)) + SYMBOL_GAP + r;
      let fit: { x: number; y: number } | null = null;
      const step = (r * 2.3) / base;
      // Candidates: on the ray first, then one disc further out, then one/two disc steps along the ring.
      const tries: [number, number][] = [[0, 0], [r * 2.3, 0]];
      for (const k of [1, -1, 2, -2]) tries.push([0, k * step], [r * 2.3, k * step]);
      tries.push([r * 4.6, 0], [r * 4.6, step], [r * 4.6, -step]);
      for (const [dr, dth] of tries) {
        const x = c.x + Math.cos(th + dth) * (base + dr);
        const y = c.y + Math.sin(th + dth) * (base + dr);
        const box = { x0: x - r - 2, y0: y - r - 2, x1: x + r + 2 + (g.length > 1 ? 18 : 0), y1: y + r + 2 };
        if (box.x0 < 0 || box.y0 < 0 || box.x1 > inp.width || box.y1 > inp.height) continue;
        if (inp.rects.some((q) => overlaps(q, box)) || placed.some((q) => overlaps(q, box))) continue;
        fit = { x, y };
        placed.push(box);
        break;
      }
      // The selected unit shows even over other discs or labels (drawn on top), but never under the HUD
      // (a disc there could not be tapped); others hide where nothing fits.
      if (!fit && sel)
        for (const [dr, dth] of tries) {
          const x = c.x + Math.cos(th + dth) * (base + dr);
          const y = c.y + Math.sin(th + dth) * (base + dr);
          const box = { x0: x - r - 2, y0: y - r - 2, x1: x + r + 2, y1: y + r + 2 };
          if (box.x0 < 0 || box.y0 < 0 || box.x1 > inp.width || box.y1 > inp.height || inp.rects.some((q) => overlaps(q, box))) continue;
          fit = { x, y };
          break;
        }
      if (!fit) {
        hidden++;
        continue;
      }
      const ids = rep.id === null ? [] : [rep.id, ...g.filter((e) => e !== rep && e.id !== null).map((e) => e.id!)];
      marks.push({ role: rep.role, owner: rep.owner, bodyId, ids, sector: rep.sector, count: g.length, ax: rep.ax, ay: rep.ay, x: fit.x, y: fit.y, r, selected: !!sel });
    }
  }
  // Draw order: the selected disc last (on top).
  marks.sort((p, q) => Number(p.selected) - Number(q.selected));
  return { marks, hidden };
}

/** The disc under a tap (nearest within its radius + a touch margin), topmost first. */
export function hitSymbol(marks: readonly SymbolMark[], x: number, y: number, pad = 6): SymbolMark | null {
  let best: { m: SymbolMark; d: number } | null = null;
  for (let k = marks.length - 1; k >= 0; k--) {
    const m = marks[k]!;
    const d = Math.hypot(m.x - x, m.y - y);
    if (d <= m.r + pad && (!best || d < best.d)) best = { m, d };
  }
  return best?.m ?? null;
}

/**
 * The unit a tap on a disc selects: the representative, or with the group's member already
 * selected, the next member (a second tap walks through the real ids of the group).
 */
export function symbolUnit(m: SymbolMark, selected: Id | null): Id | null {
  if (!m.ids.length) return null;
  const k = selected === null ? -1 : m.ids.indexOf(selected);
  return m.ids[k < 0 ? 0 : (k + 1) % m.ids.length]!;
}

// ------------------------------------------------------------ drawing

/** Pictogram path in a unit box ([-1,1]²), stroked by the caller. */
export function pictogram(ctx: CanvasRenderingContext2D, role: RoleIcon, s: number): void {
  const P = (x: number, y: number) => [x * s, y * s] as const;
  const m = (x: number, y: number) => ctx.moveTo(...P(x, y));
  const l = (x: number, y: number) => ctx.lineTo(...P(x, y));
  ctx.beginPath();
  switch (role) {
    case 'scout': // binoculars
      for (const cx of [-0.42, 0.42]) {
        m(cx + 0.3, 0.22);
        ctx.arc(cx * s, 0.22 * s, 0.3 * s, 0, TAU);
      }
      m(-0.62, 0.02);
      l(-0.46, -0.5);
      l(-0.18, -0.5);
      l(-0.14, 0.0);
      m(0.62, 0.02);
      l(0.46, -0.5);
      l(0.18, -0.5);
      l(0.14, 0.0);
      m(-0.14, -0.18);
      l(0.14, -0.18);
      break;
    case 'land': // tracked ground vehicle
      m(-0.62, 0.0);
      l(0.62, 0.0);
      ctx.arc(0.62 * s, 0.2 * s, 0.2 * s, -Math.PI / 2, Math.PI / 2);
      l(-0.62, 0.4);
      ctx.arc(-0.62 * s, 0.2 * s, 0.2 * s, Math.PI / 2, Math.PI * 1.5);
      for (const wx of [-0.4, -0.13, 0.13, 0.4]) {
        m(wx + 0.09, 0.2);
        ctx.arc(wx * s, 0.2 * s, 0.09 * s, 0, TAU);
      }
      m(-0.42, 0.0);
      l(-0.28, -0.36);
      l(0.28, -0.36);
      l(0.44, 0.0);
      m(-0.1, -0.36);
      l(-0.1, -0.56);
      l(0.2, -0.56);
      break;
    case 'air': // airframe, nose up
      m(0, -0.78);
      l(0, 0.72);
      m(-0.78, 0.12);
      l(0, -0.16);
      l(0.78, 0.12);
      m(-0.32, 0.7);
      l(0, 0.52);
      l(0.32, 0.7);
      break;
    case 'sub': // submarine
      ctx.ellipse(0, 0.16 * s, 0.68 * s, 0.24 * s, 0, 0, TAU);
      m(-0.2, -0.08);
      l(-0.14, -0.36);
      l(0.16, -0.36);
      l(0.2, -0.08);
      m(0.04, -0.36);
      l(0.04, -0.56);
      l(0.2, -0.56);
      m(0.68, 0.16);
      l(0.84, -0.02);
      m(0.68, 0.16);
      l(0.84, 0.34);
      break;
    case 'cargo': // crate with a band
      m(-0.56, -0.44);
      l(0.56, -0.44);
      l(0.56, 0.56);
      l(-0.56, 0.56);
      ctx.closePath();
      m(-0.56, -0.12);
      l(0.56, -0.12);
      m(0, -0.44);
      l(0, 0.16);
      break;
    case 'worker': // pickaxe
      m(-0.56, 0.62);
      l(0.32, -0.26);
      m(-0.18, -0.58);
      ctx.quadraticCurveTo(0.5 * s, -0.56 * s, 0.62 * s, 0.12 * s);
      break;
  }
  ctx.stroke();
}

const SPRITES = new Map<string, HTMLCanvasElement>();
const SPRITE_MAX = 96;
export const symbolCache = { hits: 0, misses: 0, size: () => SPRITES.size };

function drawDisc(ctx: CanvasRenderingContext2D, role: RoleIcon, r: number, accent: string, selected: boolean): void {
  ctx.fillStyle = 'rgba(12,14,18,0.92)';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.lineWidth = selected ? 1.8 : 1.2;
  ctx.strokeStyle = selected ? '#f3dd9e' : '#c9a45c';
  ctx.stroke();
  // Thin state-colour accent: the lower third of the rim.
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r + 1.6, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
  ctx.strokeStyle = '#efe2c0';
  ctx.lineWidth = Math.max(1.1, r * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  pictogram(ctx, role, r * 0.62);
}

/** One disc (cached sprite per role/size/accent/selection/pixel ratio; direct path without a DOM). */
export function drawSymbolDisc(ctx: CanvasRenderingContext2D, role: RoleIcon, x: number, y: number, r: number, accent: string, selected: boolean): void {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const k = t ? Math.hypot(t.a, t.b) : 1;
  if (!t || typeof document === 'undefined') {
    ctx.save();
    ctx.translate(x, y);
    drawDisc(ctx, role, r, accent, selected);
    ctx.restore();
    return;
  }
  const key = `${role}|${r}|${accent}|${selected ? 1 : 0}|${Math.round(k * 4)}`;
  let c = SPRITES.get(key);
  if (c) symbolCache.hits++;
  else {
    symbolCache.misses++;
    const side = Math.ceil((r + 4) * 2 * k);
    c = document.createElement('canvas');
    c.width = side;
    c.height = side;
    const g = c.getContext('2d');
    if (!g) {
      ctx.save();
      ctx.translate(x, y);
      drawDisc(ctx, role, r, accent, selected);
      ctx.restore();
      return;
    }
    g.scale(k, k);
    g.translate(r + 4, r + 4);
    drawDisc(g, role, r, accent, selected);
    if (SPRITES.size >= SPRITE_MAX) SPRITES.delete(SPRITES.keys().next().value!);
    SPRITES.set(key, c);
  }
  ctx.drawImage(c, x - r - 4, y - r - 4, (r + 4) * 2, (r + 4) * 2);
}

/**
 * Draw the marks: leaders (one path per call), discs (sprites), horizontal "×N" counts and,
 * for a single own unit with a task, a thin progress arc on the rim.
 */
export function drawSymbols(ctx: CanvasRenderingContext2D, marks: readonly SymbolMark[], colorOf: (owner: Id) => string, progressOf: (m: SymbolMark) => number | null): void {
  if (!marks.length) return;
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(214,190,130,0.75)';
  ctx.beginPath();
  for (const m of marks) {
    const d = Math.hypot(m.x - m.ax, m.y - m.ay);
    if (d <= m.r + 2) continue;
    ctx.moveTo(m.x + ((m.ax - m.x) * m.r) / d, m.y + ((m.ay - m.y) * m.r) / d);
    ctx.lineTo(m.ax, m.ay);
  }
  ctx.stroke();
  // The real position: a small dot at the leader's end.
  ctx.fillStyle = 'rgba(239,226,192,0.95)';
  for (const m of marks) {
    ctx.beginPath();
    ctx.arc(m.ax, m.ay, 1.8, 0, TAU);
    ctx.fill();
  }
  ctx.font = 'bold 10px system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const m of marks) {
    drawSymbolDisc(ctx, m.role, m.x, m.y, m.r, colorOf(m.owner), m.selected);
    const p = progressOf(m);
    if (p !== null) {
      ctx.strokeStyle = '#9fd39a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + 1, -Math.PI / 2, -Math.PI / 2 + (TAU * Math.max(0, Math.min(1000, p))) / 1000);
      ctx.stroke();
    }
    if (m.count > 1) {
      ctx.fillStyle = '#efe2c0';
      ctx.fillText(`×${m.count}`, m.x + m.r + 3, m.y + m.r * 0.55);
    }
  }
  ctx.restore();
}

/** The marks of the last drawn frame (what a tap is matched against). */
let lastMarks: readonly SymbolMark[] = [];
export function setDrawnSymbols(m: readonly SymbolMark[]): void {
  lastMarks = m;
}
export function drawnSymbols(): readonly SymbolMark[] {
  return lastMarks;
}
