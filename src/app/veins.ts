/**
 * K2-1: deposits drawn in the ground. An unanalysed signal is a hatched body with a `?` tile; an
 * identified resource a coloured seam with its square element tile. The simulation knows deposits per
 * tile and layer, so that is the honest resolution: a seam fills its tile, its outline is a
 * deterministic wave over the body angle, and it only runs into a neighbour tile when the viewer's own
 * analysis found the same resource there. Unknown continuations end exactly like real ends.
 */
import { hash32 } from '../sim/biosphere';
import { RESOURCES } from '../sim/types';
import { RESOURCE_COLOR, type OverlayData, type OverlaySurvey } from './overlays';
import { RESOURCE_SYMBOL } from '../sim/knowledge';

const TAU = Math.PI * 2;
export interface VeinView {
  x: number;
  y: number;
  /** Mean radius on screen (px), sector count and total rotation (turns, camera included). */
  r: number;
  n: number;
  rotation: number;
  width: number;
  height: number;
  /** Radius (px) of the solid ground at a body angle (surface layer) . */
  ground: (turns: number) => number;
  /** Radius (px) of a depth in the underground view. */
  depth: (m: number) => number;
  hidden: (x: number, y: number) => boolean;
}
export interface VeinMark {
  sector: number;
  layer: 'surface' | 'underground';
  symbol: string;
  x: number;
  y: number;
  size: number;
}
/** Tiles drawn in the last frame (read-only; e2e and screenshots). */
let marks: VeinMark[] = [];
export const veinMarks = (): readonly VeinMark[] => marks;
export const clearVeinMarks = (): void => void (marks = []);

const fmt = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} Mt` : v >= 1000 ? `${(v / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} kt` : `${v} t`);
/** Seam thickness share by known amount: 100 t thin, 100 kt and more full. */
const bulk = (t: number) => Math.max(0.35, Math.min(1, (Math.log10(Math.max(10, t)) - 1) / 4));

/** A square element tile: symbol on the resource's dark tone; `?` tiles are dashed and grey. */
export function drawElementTile(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, symbol: string, color: string, unknown: boolean): void {
  ctx.fillStyle = 'rgba(18,15,11,0.9)';
  ctx.fillRect(x - s / 2, y - s / 2, s, s);
  if (!unknown) {
    ctx.globalAlpha *= 0.3;
    ctx.fillStyle = color;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
    ctx.globalAlpha /= 0.3;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, s / 14);
  ctx.setLineDash(unknown ? [3, 2] : []);
  ctx.strokeRect(x - s / 2, y - s / 2, s, s);
  ctx.setLineDash([]);
  ctx.fillStyle = unknown ? '#e2d3b2' : '#fff6e2';
  ctx.font = `600 ${Math.round(s * (symbol.length > 3 ? 0.36 : symbol.length > 2 ? 0.44 : 0.56))}px system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, x, y + s * 0.03);
}

export function drawVeins(ctx: CanvasRenderingContext2D, o: OverlayData, v: VeinView, layer: 'surface' | 'underground'): void {
  const list = o.survey.filter((s) => s.layer === layer);
  if (!list.length || v.r < 40) return;
  const cell = (TAU * v.r) / v.n;
  const unit = Math.min(26, Math.max(3, Math.min(cell * 0.09, v.r * 0.035)));
  ctx.save();
  const labels: { s: OverlaySurvey; x: number; y: number; out: [number, number] }[] = [];
  const at = (turns: number, rad: number): [number, number] => {
    const a = (turns + v.rotation) * TAU;
    return [v.x + Math.cos(a) * rad, v.y + Math.sin(a) * rad];
  };
  const steps = Math.max(4, Math.min(20, Math.ceil(cell / 14)));
  /** Outline of a seam in one tile at `top` px below the layer's reference radius. */
  const seam = (s: OverlaySurvey, seed: number, top: number, thick: number, left: boolean, right: boolean) => {
    const inner: [number, number][] = [];
    ctx.beginPath();
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const t = (s.sector + u) / v.n;
      const end = Math.min(left ? 1 : Math.min(1, u / 0.22), right ? 1 : Math.min(1, (1 - u) / 0.22));
      const body = end * (2 - end);
      const w = Math.sin((s.sector + u) * 5.3 + seed) * 0.28 + Math.sin((s.sector + u) * 11.9 + seed * 1.7) * 0.16;
      const base = (s.depthM === undefined ? v.ground(t) : v.depth(s.depthM)) - top - thick * 0.3 * w;
      const [x, y] = at(t, base + (thick * body * (0.86 + w * 0.5)) / 2);
      inner.push(at(t, base - (thick * body * (0.86 - w * 0.5)) / 2));
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    for (let k = inner.length - 1; k >= 0; k--) ctx.lineTo(inner[k]![0], inner[k]![1]);
    ctx.closePath();
  };
  for (const s of list) {
    const mid = (s.sector + 0.5) / v.n;
    const g = s.depthM === undefined ? v.ground(mid) : v.depth(s.depthM);
    const [mx, my] = at(mid, g);
    const reach = cell + unit * 12;
    if (mx < -reach || my < -reach || mx > v.width + reach || my > v.height + reach) continue;
    let deep = unit * 1.4;
    if (s.signal) {
      const thick = unit * (1.6 + s.signal * 0.7);
      const seed = hash32(o.bodyId, s.sector, layer === 'surface' ? 3 : 4) % 628;
      seam(s, seed, deep + thick / 2, thick, false, false);
      ctx.save();
      ctx.fillStyle = 'rgba(224,204,158,0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(224,204,158,0.75)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.clip();
      const [cx, cy] = at(mid, g - deep - thick / 2);
      const span = cell * 0.75 + thick;
      const gap = Math.max(5, unit * 0.8);
      ctx.strokeStyle = `rgba(224,204,158,${0.35 + s.signal * 0.13})`;
      ctx.beginPath();
      for (let d = -span * 2; d <= span * 2; d += gap) {
        ctx.moveTo(cx + d - span, cy - span);
        ctx.lineTo(cx + d + span, cy + span);
      }
      ctx.stroke();
      ctx.restore();
      deep += thick;
    } else
      for (const it of s.items) {
        const thick = unit * (0.9 + 1.7 * bulk(it.amount));
        seam(s, RESOURCES.indexOf(it.res) * 2.1, deep + thick / 2, thick, it.left, it.right);
        ctx.globalAlpha = 0.82;
        ctx.fillStyle = RESOURCE_COLOR[it.res];
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(20,14,9,0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
        deep += thick + unit * 0.5;
      }
    const [x, y] = at(mid, g - (unit * 1.4 + deep) / 2);
    const c = Math.cos((mid + v.rotation) * TAU);
    const sn = Math.sin((mid + v.rotation) * TAU);
    labels.push({ s, x, y, out: [-c, -sn] });
  }
  // Label LOD: the largest known deposits first, no tile over another or under the HUD.
  if (v.r > 60) {
    const size = Math.min(28, Math.max(14, cell * 0.2));
    const boxes: [number, number, number][] = [];
    labels.sort((a, b) => Number(!!a.s.signal) - Number(!!b.s.signal) || (b.s.amount ?? b.s.signal) - (a.s.amount ?? a.s.signal) || a.s.sector - b.s.sector);
    const put = (x: number, y: number, need: number): boolean => {
      if (x < 0 || y < 0 || x > v.width || y > v.height || v.hidden(x, y) || boxes.some(([bx, by, bw]) => Math.abs(bx - x) < (bw + need) / 2 && Math.abs(by - y) < (size + size) / 2 + 2)) return false;
      boxes.push([x, y, need]);
      return true;
    };
    for (const l of labels) {
      const cx = l.x;
      const cy = l.y;
      const items = l.s.signal ? [null] : l.s.items;
      const fit = Math.max(1, Math.min(items.length, Math.floor((cell * 0.95) / (size * 1.12))));
      const need = fit * size * 1.12;
      if (!put(cx, cy, need)) continue;
      // Along the ground: tiles side by side on the local horizon.
      const tx = -l.out[1];
      const ty = l.out[0];
      for (let k = 0; k < fit; k++) {
        const it = items[k] ?? null;
        const o2 = (k - (fit - 1) / 2) * size * 1.12;
        const x = cx + tx * o2;
        const y = cy + ty * o2;
        const sym = it ? RESOURCE_SYMBOL[it.res] : '?';
        drawElementTile(ctx, x, y, size, sym, it ? RESOURCE_COLOR[it.res] : '#e0cc9e', !it);
        marks.push({ sector: l.s.sector, layer, symbol: sym, x, y, size });
        if (it && size >= 24 && cell > 190) {
          ctx.font = '10px system-ui';
          ctx.fillStyle = 'rgba(16,13,10,0.72)';
          const t = `${l.s.exact ? '' : '≈'}${fmt(it.amount)}`;
          const w = ctx.measureText(t).width + 6;
          const px = x + l.out[0] * size * 0.86;
          const py = y + l.out[1] * size * 0.86;
          ctx.fillRect(px - w / 2, py - 7, w, 14);
          ctx.fillStyle = '#e8dcc2';
          ctx.fillText(t, px, py + 0.5);
        }
      }
    }
  }
  ctx.restore();
}
