/**
 * K2-1: deposits drawn in the ground. An unanalysed signal is a hatched body with a `?` tile; an
 * identified resource a coloured seam with its square element tile. The simulation knows deposits per
 * tile and layer, so that is the honest resolution: a seam fills its tile, its outline is a
 * deterministic wave over the body angle, and it only runs into a neighbour tile when the viewer's own
 * analysis found the same resource there. Unknown continuations end exactly like real ends.
 */
import { hash32 } from '../sim/biosphere';
import { RESOURCES, type Resource } from '../sim/types';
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
  /** Canvas pixels per CSS px. */
  px: number;
  /** What the outlines depend on besides `r` and `n`: the body and its drawn ground profile. */
  shape: readonly unknown[];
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

/** Element tiles as small bitmaps: a far view shows dozens of them in every frame. */
const sprites = new Map<string, HTMLCanvasElement>();
function stampTile(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, symbol: string, color: string, unknown: boolean, px: number): void {
  const key = `${symbol}|${color}|${s}|${px}`;
  let c = sprites.get(key);
  const box = s + 4;
  if (!c) {
    if (sprites.size > 200) sprites.clear();
    c = document.createElement('canvas');
    c.width = c.height = Math.ceil(box * px);
    const g = c.getContext('2d')!;
    g.scale(px, px);
    drawElementTile(g, box / 2, box / 2, s, symbol, color, unknown);
    sprites.set(key, c);
  }
  ctx.drawImage(c, x - box / 2, y - box / 2, c.width / px, c.height / px);
}

/**
 * Seam outlines of the last frames in the body's own frame (centre 0, no rotation): a turning view only turns
 * them. Dropped when the size, ground or layer changes, so there is one body's worth at most.
 */
let cache: { shape: readonly unknown[]; paths: Map<string, Path2D> } = { shape: [], paths: new Map() };
/** Tiles narrower than this (px) are drawn together: one path per resource for the whole body, kept while nothing changes. */
const FAR_CELL = 60;
interface FarVeins {
  shape: readonly unknown[];
  seams: Map<Resource, Path2D>;
  /** Signals and their hatching. */
  signal: Path2D;
  hatch: Path2D;
  marks: { s: OverlaySurvey; mid: number; rad: number }[];
}
let far: FarVeins | null = null;
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, k) => x === b[k]);

export function drawVeins(ctx: CanvasRenderingContext2D, o: OverlayData, v: VeinView, layer: 'surface' | 'underground'): void {
  if (v.r < 40) return;
  const cell = (TAU * v.r) / v.n;
  const unit = Math.min(26, Math.max(3, Math.min(cell * 0.09, v.r * 0.035)));
  const list = o.survey.filter((s) => s.layer === layer);
  if (!list.length) return;
  const labels: { s: OverlaySurvey; x: number; y: number; out: [number, number] }[] = [];
  const at = (turns: number, rad: number): [number, number] => {
    const a = (turns + v.rotation) * TAU;
    return [v.x + Math.cos(a) * rad, v.y + Math.sin(a) * rad];
  };
  const steps = Math.max(4, Math.min(20, Math.ceil(cell / 14)));
  const shape = [layer, v.r, v.n, ...v.shape];
  if (!same(cache.shape, shape)) cache = { shape, paths: new Map() };
  /** Outline of a seam in one tile at `top` px below the layer's reference radius (body frame); hatching goes to `hatch`. */
  const trace = (p: Path2D, s: OverlaySurvey, seed: number, top: number, thick: number, left: boolean, right: boolean, hatch?: Path2D): void => {
    const outer: [number, number][] = [];
    const inner: [number, number][] = [];
    const pt = (turns: number, rad: number): [number, number] => [Math.cos(turns * TAU) * rad, Math.sin(turns * TAU) * rad];
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const t = (s.sector + u) / v.n;
      const end = Math.min(left ? 1 : Math.min(1, u / 0.22), right ? 1 : Math.min(1, (1 - u) / 0.22));
      const body = end * (2 - end);
      const w = Math.sin((s.sector + u) * 5.3 + seed) * 0.28 + Math.sin((s.sector + u) * 11.9 + seed * 1.7) * 0.16;
      const base = (s.depthM === undefined ? v.ground(t) : v.depth(s.depthM)) - top - thick * 0.3 * w;
      outer.push(pt(t, base + (thick * body * (0.86 + w * 0.5)) / 2));
      inner.push(pt(t, base - (thick * body * (0.86 - w * 0.5)) / 2));
    }
    outer.forEach(([x, y], k) => (k ? p.lineTo(x, y) : p.moveTo(x, y)));
    for (let k = inner.length - 1; k >= 0; k--) p.lineTo(inner[k]![0], inner[k]![1]);
    p.closePath();
    if (hatch)
      for (let k = 1; k < outer.length; k++) {
        hatch.moveTo(outer[k - 1]![0], outer[k - 1]![1]);
        hatch.lineTo(inner[k]![0], inner[k]![1]);
      }
  };
  const seam = (s: OverlaySurvey, seed: number, top: number, thick: number, left: boolean, right: boolean): Path2D => {
    const key = `${s.sector}:${seed}:${top}:${thick}:${left ? 1 : 0}${right ? 1 : 0}`;
    const old = cache.paths.get(key);
    if (old) return old;
    const p = new Path2D();
    trace(p, s, seed, top, thick, left, right);
    // Known amounts change slowly; still, never let old outlines pile up.
    if (cache.paths.size > 2000) cache.paths.clear();
    cache.paths.set(key, p);
    return p;
  };
  const signalThick = (s: OverlaySurvey) => unit * (1.6 + s.signal * 0.7);
  const signalSeed = (s: OverlaySurvey) => hash32(o.bodyId, s.sector, layer === 'surface' ? 3 : 4) % 628;
  const itemThick = (amount: number) => unit * (0.9 + 1.7 * bulk(amount));
  const itemSeed = (res: Resource) => RESOURCES.indexOf(res) * 2.1;
  const label = (s: OverlaySurvey, mid: number, rad: number) => {
    const [x, y] = at(mid, rad);
    labels.push({ s, x, y, out: [-Math.cos((mid + v.rotation) * TAU), -Math.sin((mid + v.rotation) * TAU)] });
  };
  if (cell < FAR_CELL) {
    const farShape = [o.survey, ...shape];
    if (!far || !same(far.shape, farShape)) {
      far = { shape: farShape, seams: new Map(), signal: new Path2D(), hatch: new Path2D(), marks: [] };
      for (const s of list) {
        const mid = (s.sector + 0.5) / v.n;
        let deep = unit * 1.4;
        if (s.signal) {
          const thick = signalThick(s);
          trace(far.signal, s, signalSeed(s), deep + thick / 2, thick, false, false, far.hatch);
          deep += thick;
        } else
          for (const it of s.items) {
            const thick = itemThick(it.amount);
            let p = far.seams.get(it.res);
            if (!p) far.seams.set(it.res, (p = new Path2D()));
            trace(p, s, itemSeed(it.res), deep + thick / 2, thick, it.left, it.right);
            deep += thick + unit * 0.5;
          }
        far.marks.push({ s, mid, rad: (s.depthM === undefined ? v.ground(mid) : v.depth(s.depthM)) - (unit * 1.4 + deep) / 2 });
      }
    }
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.rotation * TAU);
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(224,204,158,0.14)';
    ctx.fill(far.signal);
    ctx.strokeStyle = 'rgba(224,204,158,0.6)';
    ctx.stroke(far.hatch);
    ctx.strokeStyle = 'rgba(224,204,158,0.75)';
    ctx.stroke(far.signal);
    ctx.globalAlpha = 0.82;
    for (const [res, p] of far.seams) {
      ctx.fillStyle = RESOURCE_COLOR[res];
      ctx.fill(p);
    }
    ctx.restore();
    if (v.r > 60) for (const m of far.marks) label(m.s, m.mid, m.rad);
  } else {
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.rotation * TAU);
    for (const s of list) {
      const mid = (s.sector + 0.5) / v.n;
      const g = s.depthM === undefined ? v.ground(mid) : v.depth(s.depthM);
      const [mx, my] = at(mid, g);
      const reach = cell + unit * 12;
      if (mx < -reach || my < -reach || mx > v.width + reach || my > v.height + reach) continue;
      let deep = unit * 1.4;
      if (s.signal) {
        const thick = signalThick(s);
        const p = seam(s, signalSeed(s), deep + thick / 2, thick, false, false);
        ctx.save();
        ctx.fillStyle = 'rgba(224,204,158,0.14)';
        ctx.fill(p);
        ctx.strokeStyle = 'rgba(224,204,158,0.75)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.stroke(p);
        ctx.setLineDash([]);
        ctx.clip(p);
        // Hatching on the screen's own diagonal, whatever way the body is turned.
        const [cx, cy] = at(mid, g - deep - thick / 2);
        ctx.rotate(-v.rotation * TAU);
        ctx.translate(-v.x, -v.y);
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
          const thick = itemThick(it.amount);
          const p = seam(s, itemSeed(it.res), deep + thick / 2, thick, it.left, it.right);
          ctx.globalAlpha = 0.82;
          ctx.fillStyle = RESOURCE_COLOR[it.res];
          ctx.fill(p);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = 'rgba(20,14,9,0.55)';
          ctx.lineWidth = 1;
          ctx.stroke(p);
          deep += thick + unit * 0.5;
        }
      label(s, mid, g - (unit * 1.4 + deep) / 2);
    }
    ctx.restore();
  }
  ctx.save();
  // Label LOD: the largest known deposits first, no tile over another or under the HUD.
  if (v.r > 60) {
    const size = Math.round(Math.min(28, Math.max(14, cell * 0.2)));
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
        stampTile(ctx, x, y, size, sym, it ? RESOURCE_COLOR[it.res] : '#e0cc9e', !it, v.px);
        marks.push({ sector: l.s.sector, layer, symbol: sym, x, y, size });
        if (it && size >= 24 && cell > 190) {
          ctx.font = '10px system-ui';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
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
