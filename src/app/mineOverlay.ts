/**
 * UZAY-ARAÇ-1.1 B: a mine's reach on the map. A planned one goes with the ghost whether "Faaliyet" is on or not; standing ones
 * belong to "Faaliyet". The band shows the tiles the mining rules let it work at, the marks what is known there: a square is an
 * element, a pill a compound, a dashed circle an unnamed signal. Only the thing that is really dug wears a ring.
 */
import { plannedMine, standingMines, MINE_STATE_LABEL, type MineItem, type MineState, type MineView } from '../sim/minePreview';
import type { Body, BuildingType, GameState, Id, PoliticalState } from '../sim/types';
import { num } from './effects';
import { RESOURCE_COLOR } from './overlays';
import { drawElementTile, markSize, symbolWidth } from './veins';

export interface MineGeo {
  x: number;
  y: number;
  r: number;
  rotation: number;
  body: Body;
  /** Height of the drawn ground (1 = mean radius) at a share of a tile. */
  ground(i: number, f?: number): number;
  hidden(x: number, y: number): boolean;
}
export interface MineBox { x0: number; y0: number; x1: number; y1: number }
export interface MineStats { tiles: number; marks: number; active: number }

const TAU = Math.PI * 2;
export const STATE_STYLE: Record<MineState, { color: string; glyph: string }> = {
  planned: { color: '#e8d08a', glyph: '…' },
  working: { color: '#9fd39a', glyph: '▶' },
  full: { color: '#e3b866', glyph: '▣' },
  power: { color: '#e57f6b', glyph: '⚡' },
  crew: { color: '#e57f6b', glyph: '☺' },
  empty: { color: '#a39c90', glyph: '∅' },
  idle: { color: '#bdb6a8', glyph: '‖' },
};
/** Tiles narrower than this (px): the marks of all tiles stand together over the mine. */
const NARROW = 34;
const ROW = 5;

/** Standing mines of a viewer on a body, once per game hour. */
const cache = new WeakMap<GameState, Map<string, MineView[]>>();
export function minesOf(state: GameState, viewer: Id | null | undefined, bodyId: Id): MineView[] {
  const st = viewer == null ? undefined : state.states.find((q) => q.id === viewer);
  if (!st?.life) return [];
  const body = state.bodies.find((b) => b.id === bodyId);
  const key = `${viewer}:${bodyId}:${Math.floor(state.tick / 60)}:${body?.sectors.reduce((a, q) => a + (q.owner === viewer ? (q.buildings.mine ?? 0) * 31 + (q.undergroundBuildings.mine ?? 0) : 0), 0)}`;
  let m = cache.get(state);
  if (!m) cache.set(state, (m = new Map()));
  let hit = m.get(key);
  if (!hit) {
    if (m.size > 16) m.clear();
    m.set(key, (hit = standingMines(state, st, bodyId)));
  }
  return hit;
}
/** The view of the mines a plan would bring to a tile (null: it brings none). */
export function plannedOf(state: GameState, st: PoliticalState | undefined, p: { bodyId: Id; sector: number; modules: readonly { type: BuildingType; units: number }[] }, layer: 'surface' | 'underground' = 'surface'): MineView | null {
  const units = p.modules.reduce((a, m) => a + (m.type === 'mine' ? m.units : 0), 0);
  return st?.life && units ? plannedMine(state, st, { bodyId: p.bodyId, sector: p.sector, layer, complex: null, units, rate: 1000 }) : null;
}

/** One mine: its band, and its marks (`full`), or only what it digs. Returns the boxes taken, for the labels that come after. */
export function drawMine(ctx: CanvasRenderingContext2D, v: MineView, g: MineGeo, full: boolean, stats: MineStats): MineBox[] {
  const n = g.body.sectors.length;
  const arc = (TAU * g.r) / n;
  const boxes: MineBox[] = [];
  if (g.r < 60) return boxes;
  const dir = v.layer === 'underground' ? -1 : 1;
  const planned = v.state === 'planned';
  const at = (i: number, f: number, lift: number): [number, number] => {
    const a = ((i + f) / n + g.rotation) * TAU;
    const d = g.r * g.ground(i, f) + dir * lift;
    return [g.x + Math.cos(a) * d, g.y + Math.sin(a) * d];
  };
  ctx.save();
  ctx.lineCap = 'butt';
  for (const t of v.tiles) {
    if (!full && t.dist > 0 && t.closed) continue;
    ctx.beginPath();
    const steps = Math.max(2, Math.min(12, Math.ceil(arc / 8)));
    for (let k = 0; k <= steps; k++) {
      const [px, py] = at(t.sector, 0.03 + (0.94 * k) / steps, 7);
      if (k) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.strokeStyle = t.closed ? 'rgba(170,160,150,0.75)' : planned ? 'rgba(232,208,138,0.95)' : STATE_STYLE[v.state].color;
    ctx.lineWidth = full ? 3 : 1.5;
    ctx.setLineDash(t.closed ? [2, 5] : planned ? [7, 4] : []);
    ctx.stroke();
    ctx.setLineDash([]);
    // The two ends of the reach on this tile.
    ctx.lineWidth = 1.5;
    for (const f of [0.03, 0.97]) {
      const [ax, ay] = at(t.sector, f, 2);
      const [bx, by] = at(t.sector, f, 12);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    stats.tiles++;
  }
  const s = markSize(ctx.canvas.clientWidth || ctx.canvas.width);
  const put = (it: MineItem | null, cx: number, cy: number, active: boolean, more = 0) => {
    const symbol = it?.symbol ?? `+${more}`;
    const w = Math.max(s, symbolWidth(s, symbol));
    if (g.hidden(cx, cy)) return;
    ctx.globalAlpha = it?.why ? 0.6 : 1;
    if (!it) {
      ctx.fillStyle = '#d9cbb0';
      ctx.font = '600 10px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, cx, cy);
    } else if (it.kind === 'element') drawElementTile(ctx, cx, cy, s, symbol, RESOURCE_COLOR[it.res!], false, active);
    else {
      ctx.fillStyle = 'rgba(18,17,16,0.88)';
      ctx.strokeStyle = it.res ? (active ? '#f0dcae' : RESOURCE_COLOR[it.res]) : '#cdbf9f';
      ctx.lineWidth = 1;
      ctx.setLineDash(it.res ? [] : [2, 2]);
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, cy - s / 2, w, s, s / 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = it.res ? '#efe6d3' : '#cdbf9f';
      ctx.font = `600 ${s >= 17 ? 11 : 10}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, cx, cy + 0.5);
    }
    // Not to be dug from here: struck out, whatever its colour.
    if (it?.why) {
      ctx.strokeStyle = '#e0a08e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - w / 2 + 1, cy + s / 2 - 1);
      ctx.lineTo(cx + w / 2 - 1, cy - s / 2 + 1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    boxes.push({ x0: cx - w / 2 - 2, y0: cy - s / 2 - 2, x1: cx + w / 2 + 2, y1: cy + s / 2 + 2 });
    stats.marks++;
  };
  const by = new Map<number, MineItem[]>();
  for (const it of full ? v.items : []) {
    const k = arc < NARROW ? v.sector : it.sector;
    by.set(k, [...(by.get(k) ?? []), it]);
  }
  for (const [sector, list] of by) {
    // What can be dug first; the rest of a long list is counted.
    const sorted = [...list].sort((a, b) => Number(!!a.why) - Number(!!b.why));
    const shown = sorted.slice(0, sorted.length > 2 * ROW ? 2 * ROW - 1 : 2 * ROW);
    const cols = Math.max(1, Math.min(ROW, Math.floor(Math.max(arc, 3 * NARROW) / (s * 1.4))));
    const place = (k: number) => {
      const row = Math.floor(k / cols);
      const inRow = Math.min(cols, shown.length + Number(shown.length < sorted.length) - row * cols);
      const [mx, my] = at(sector, 0.5, 24 + row * (s + 5));
      const a = ((sector + 0.5) / n + g.rotation) * TAU;
      const off = (k - row * cols - (inRow - 1) / 2) * (s * 1.35);
      return [mx - Math.sin(a) * off, my + Math.cos(a) * off] as const;
    };
    shown.forEach((it, k) => put(it, ...place(k), !!v.active && it.res === v.active.res && !it.why));
    if (shown.length < sorted.length) put(null, ...place(shown.length), false, sorted.length - shown.length);
  }
  // The one thing it works on (or why nothing), apart from the candidates.
  if (!planned && (full || arc >= 22)) {
    const target = v.active && v.items.find((x) => x.res === v.active!.res);
    const style = STATE_STYLE[v.state];
    const [cx, cy] = at(v.sector, 0.5, full && by.has(v.sector) ? 24 + Math.ceil(Math.min(by.get(v.sector)!.length, 2 * ROW) / Math.max(1, Math.min(ROW, Math.floor(Math.max(arc, 3 * NARROW) / (s * 1.4))))) * (s + 5) + 6 : 26);
    if (!g.hidden(cx, cy)) {
      if (target) put({ ...target, why: null }, cx, cy, true);
      ctx.strokeStyle = style.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.95, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = style.color;
      ctx.font = '700 11px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(style.glyph, target ? cx + s * 1.35 : cx, cy);
      boxes.push({ x0: cx - s, y0: cy - s, x1: cx + s * 1.8, y1: cy + s });
      if (target) stats.active++;
    }
  }
  ctx.restore();
  return boxes;
}

const flow = (it: MineItem): string => (it.now === null || it.full === null ? '' : it.now === it.full ? ` · ~${num(it.full)} t/sa` : ` · bugünkü işçi ve enerjiyle ~${num(it.now)}, tamamıyla ~${num(it.full)} t/sa`);
/** One candidate in words: what it is, how much is known to be there, what would come of it or why nothing. */
export const itemText = (it: MineItem): string =>
  `${it.name}${it.res ? '' : ` (${['', 'zayıf', 'orta', 'güçlü'][it.signal]})`} · s${it.sector}${it.tonnes === null ? ' · miktarı bilinmiyor' : ` · ${it.exact ? '' : '~'}${num(it.tonnes)} t ${it.exact ? 'ölçülmüş' : 'tahmini'}`}${it.why ? ` · ${it.why}` : flow(it)}${!it.why && it.shared ? ` · ortak damar: saatte ${num(it.shared.quota)} t, ${num(it.shared.used)} t'si kullanılıyor` : ''}${!it.why && it.stocked ? ' · hedef stok dolu' : ''}`;

/** The same as the map shows, in words: reach, candidates, and the target on its own line. */
export function mineList(box: HTMLElement, v: MineView, role: string): void {
  const el = (p: HTMLElement, tag: string, cls: string, text: string, r = ''): HTMLElement => {
    const e = p.appendChild(document.createElement(tag));
    e.className = cls;
    e.textContent = text;
    if (r) e.dataset.role = r;
    return e;
  };
  const d = el(box, 'div', 'mine-reach', '', role);
  el(d, 'p', 'hint', `Erişim: ${v.tiles.map((t) => `s${t.sector}${t.closed ? ` ✕ ${t.closed}` : ' ✓'}`).join(' · ')}`, 'mine-tiles');
  el(d, 'p', v.active ? '' : 'hint', v.active ? `Etkin hedef: ${v.items.find((x) => x.res === v.active!.res)?.name ?? ''} · son saat ${num(v.active.amount)} t${v.active.from === v.sector ? '' : ` (s${v.active.from})`}` : v.state === 'planned' ? 'Etkin hedef: yok; kurulunca en çok gereken seçilir, karodan değiştirilebilir.' : `Etkin hedef: yok (${MINE_STATE_LABEL[v.state]}${v.note ? `: ${v.note}` : ''})`, 'mine-active');
  if (!v.items.length) el(d, 'p', 'warn', v.note ?? 'erişimde bilinen maden yok', 'mine-none');
  for (const it of [...v.items].sort((a, b) => Number(!!a.why) - Number(!!b.why))) {
    const r = el(d, 'p', `mine-item${it.why ? ' off' : ''}`, '', 'mine-item');
    r.dataset.kind = it.kind;
    if (it.res) r.dataset.res = it.res;
    const m = el(r, 'span', `mi-mark mi-${it.kind}`, it.symbol);
    if (it.res) m.style.setProperty('--el', RESOURCE_COLOR[it.res]);
    el(r, 'span', '', itemText(it));
  }
}
