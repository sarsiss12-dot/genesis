/**
 * Deposits drawn in the ground (K2-1, redrawn in KOMPLEKS-2.1).
 *
 * - The normal scene shows only what lies open: a few loose rocks at an outcrop, in the ore's own matt tone once
 *   it is analysed, plain stone before. No symbols.
 * - The mineral layer and the underground view add the bodies themselves (app/veinShape), hatched patches with a
 *   small `?` for signals, and one small square symbol per known deposit. Tonnes stand in the tile card only.
 * - Everything comes from the viewer's overlay (knowledge contract); unread ground is dark and gives no outline.
 *
 * Shapes are kept in the body's own frame at radius 1 and only turned and scaled per frame: panning, turning and
 * zooming build nothing (surface bodies have a size in pixels, so they are rebuilt in coarse zoom steps).
 */
import { hash32 } from '../sim/biosphere';
import { RESOURCES, type Resource } from '../sim/types';
import { REGIME_GLYPH } from '../sim/environs';
import { SHALLOW_M } from '../sim/geology';
import { RESOURCE_COLOR, type OverlayData, type OverlaySurvey, type SeamItem } from './overlays';
import { RESOURCE_SYMBOL } from '../sim/knowledge';
import { outcropStones, pieceShape, signalShape, type Piece, type Pt } from './veinShape';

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
  /** What the outlines depend on besides zoom and `n`: the body and its drawn ground profile. */
  shape: readonly unknown[];
  /** Tile the player selected on this body: its deposits are named first. */
  selected?: number;
}
export interface VeinMark {
  sector: number;
  layer: 'surface' | 'underground';
  symbol: string;
  x: number;
  y: number;
  size: number;
  /** Tiles of the deposit the viewer knows. */
  vein?: string;
}
/** Symbols drawn in the last frame (tap targets; e2e and screenshots). */
let marks: VeinMark[] = [];
export const veinMarks = (): readonly VeinMark[] => marks;
export const clearVeinMarks = (): void => void (marks = []);
/** Finger target around a small symbol (px): `on` the symbol itself, `near` it when nothing else is there. */
export const MARK_HIT = { on: 11, near: 22 } as const;
/** The symbol under a finger: the nearest one within `reach`. */
export function hitMark(x: number, y: number, reach: number, list: readonly VeinMark[] = marks): VeinMark | null {
  let best: VeinMark | null = null;
  let d = reach;
  for (const m of list) {
    const q = Math.hypot(m.x - x, m.y - y);
    if (q <= d) {
      d = q;
      best = m;
    }
  }
  return best;
}

/** Symbol height (CSS px), the same at every zoom. */
export const markSize = (width: number) => (width < 700 ? 16 : 17);
/** Tiles narrower than this (px): one path per resource, and only the largest deposit of each is named. */
const FAR_CELL = 60;
/** Thickness share by known amount per tile, in steps (a slow change of the reserve redraws nothing). */
const bulkStep = (t: number) => Math.max(0, Math.min(5, Math.round((Math.log10(Math.max(100, t)) - 2) * 1.8)));

/** A small square symbol: thin frame, dark ground; a compound's formula makes it a little wider. */
export function drawElementTile(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, symbol: string, color: string, unknown: boolean, strong = false): void {
  const w = symbolWidth(s, symbol);
  ctx.fillStyle = 'rgba(18,17,16,0.88)';
  ctx.fillRect(x - w / 2, y - s / 2, w, s);
  ctx.strokeStyle = strong ? '#f0dcae' : color;
  ctx.lineWidth = 1;
  ctx.setLineDash(unknown ? [2, 2] : []);
  ctx.strokeRect(x - w / 2 + 0.5, y - s / 2 + 0.5, w - 1, s - 1);
  ctx.setLineDash([]);
  ctx.fillStyle = unknown ? '#cdbf9f' : '#efe6d3';
  ctx.font = `600 ${s >= 17 ? 11 : 10}px system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, x, y + 0.5);
}
export const symbolWidth = (s: number, symbol: string) => (symbol.length > 2 ? Math.round(s * 1.55) : s);

/** Symbols as small bitmaps. */
const sprites = new Map<string, HTMLCanvasElement>();
function stampTile(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, symbol: string, color: string, unknown: boolean, strong: boolean, px: number): void {
  const key = `${symbol}|${color}|${s}|${px}|${strong ? 1 : 0}`;
  let c = sprites.get(key);
  const w = symbolWidth(s, symbol) + 2;
  if (!c) {
    if (sprites.size > 200) sprites.clear();
    c = document.createElement('canvas');
    c.width = Math.ceil(w * px);
    c.height = Math.ceil((s + 2) * px);
    const g = c.getContext('2d')!;
    g.scale(px, px);
    drawElementTile(g, w / 2, s / 2 + 1, s, symbol, color, unknown, strong);
    sprites.set(key, c);
  }
  // On whole pixels: thin frames and small letters stay sharp.
  const at = (q: number) => Math.round(q * px) / px;
  ctx.drawImage(c, at(x - w / 2), at(y - (s + 2) / 2), c.width / px, c.height / px);
}

interface Drawn {
  body: Path2D;
  rim: Path2D;
  lines: Path2D;
  /** Middle of the piece: body angle (turns) and radius (1 = mean radius). */
  mid: number;
  rad: number;
}
/** Shapes of one body, layer and zoom step; dropped together. */
let cache: { shape: readonly unknown[]; pieces: Map<string, Drawn>; far: { survey: OverlaySurvey[]; bodies: Map<Resource, Path2D>; spent: Path2D; signal: Path2D } | null; stones: { survey: OverlaySurvey[]; by: Map<string, Path2D> } | null } = { shape: [], pieces: new Map(), far: null, stones: null };
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, k) => x === b[k]);
/** Zoom in steps of an eighth: what has a size in pixels is at most 6 % off between two of them. */
const zoomStep = (r: number) => Math.pow(1.125, Math.round(Math.log(r) / Math.log(1.125)));
const STONE = '#a3947a';

const line = (p: Path2D, pts: readonly [number, number][], close: boolean) => {
  pts.forEach(([x, y], k) => (k ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (close) p.closePath();
};

export function drawVeins(ctx: CanvasRenderingContext2D, o: OverlayData, v: VeinView, layer: 'surface' | 'underground'): void {
  if (v.r < 40) return;
  const minerals = o.minerals || layer === 'underground';
  const cell = (TAU * v.r) / v.n;
  const list = o.survey.filter((s) => s.layer === layer);
  if (!list.length || (!minerals && cell < FAR_CELL)) return;
  // Buried shapes scale with the body; what lies at the surface has a size in pixels.
  const zoom = layer === 'surface' ? zoomStep(v.r) : 1;
  const shape = [layer, v.n, zoom, ...v.shape];
  if (!same(cache.shape, shape)) cache = { shape, pieces: new Map(), far: null, stones: null };
  const c1 = (TAU * zoom) / v.n;
  const polar = (turns: number, rad: number): [number, number] => [Math.cos(turns * TAU) * rad, Math.sin(turns * TAU) * rad];
  /** Radius (1 = mean radius) at share `d` of a surface body's thickness, or at a depth. */
  const surfaceT = Math.max(7, Math.min(30, c1 * 0.17)) / zoom;
  const ground = (t: number) => v.ground(t) / v.r;
  const depth = (m: number) => v.depth(m) / v.r;

  const build = (sector: number, q: Pick<Piece, 'parts' | 'cracks'> & Partial<Piece>, rad: (t: number, w: number) => number, lane: readonly [number, number] = [0, 1]): Drawn => {
    const at = ([u, w]: Pt): [number, number] => {
      const t = (sector + lane[0] + (lane[1] - lane[0]) * Math.min(1.004, Math.max(-0.004, u))) / v.n;
      return polar(t, rad(t, w));
    };
    const body = new Path2D();
    const lines = new Path2D();
    let su = 0;
    let sw = 0;
    let k = 0;
    for (const p of q.parts) {
      line(body, p.map(at), true);
      for (const [u, w] of p) {
        su += u;
        sw += w;
        k++;
      }
    }
    for (const p of q.cracks) line(lines, p.map(at), false);
    let rim = body;
    if (q.rims) {
      rim = new Path2D();
      for (const e of q.rims) line(rim, e.pts.map(at), e.closed);
    }
    const mid = (sector + lane[0] + ((lane[1] - lane[0]) * su) / k) / v.n;
    return { body, rim, lines, mid, rad: rad(mid, sw / k) };
  };
  const pieceOf = (s: OverlaySurvey, it: SeamItem): Drawn => {
    const b = bulkStep(it.spent ? 1000 : it.bulk);
    const key = `${s.sector}:${it.seed}:${it.kind}:${it.joinL}:${it.joinR}:${it.d0}:${it.d1}:${b}:${it.lane?.[0] ?? 0}:${it.lane?.[1] ?? 1}`;
    let d = cache.pieces.get(key);
    if (!d) {
      if (cache.pieces.size > 1500) cache.pieces.clear();
      const q = pieceShape(it.kind, it.seed, it.joinL, it.joinR);
      const share = 0.6 + b * 0.08;
      d = build(s.sector, q, layer === 'surface' ? (t, w) => ground(t) - surfaceT * (0.12 + w * share) : (_t, w) => depth(it.d0 + (it.d1 - it.d0) * (0.5 + (w - 0.5) * share)), it.lane);
      cache.pieces.set(key, d);
    }
    return d;
  };
  /** A signal: patch and hatching follow tile, layer and strength only. */
  const signalOf = (sector: number, strength: number, deep: boolean): Drawn => {
    const key = `?${sector}:${strength}:${deep}`;
    let d = cache.pieces.get(key);
    if (!d) {
      const pts = signalShape(hash32(o.bodyId, sector, layer === 'surface' ? 3 : 4), strength);
      const us = pts.map((p) => p[0]);
      const [a, b] = [Math.min(...us), Math.max(...us)];
      const hatch: Pt[][] = [];
      for (let k = 0; k <= 9; k++) {
        const u = a + ((b - a) * (k - 1.5)) / 7;
        hatch.push([[u, 1], [u + (b - a) * 0.3, 0]]);
      }
      d = build(sector, { parts: [pts], cracks: hatch }, deep ? (_t, w) => depth(SHALLOW_M + 90 + w * 420) : (t, w) => ground(t) - surfaceT * (0.1 + w * 0.95));
      cache.pieces.set(key, d);
    }
    return d;
  };

  const turned = (draw: () => void) => {
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.rotation * TAU);
    ctx.scale(v.r, v.r);
    ctx.lineWidth = 1 / v.r;
    ctx.lineJoin = 'round';
    draw();
    ctx.restore();
  };
  const screen = (mid: number, rad: number): [number, number] => {
    const a = (mid + v.rotation) * TAU;
    return [v.x + Math.cos(a) * rad * v.r, v.y + Math.sin(a) * rad * v.r];
  };
  interface Label {
    s: OverlaySurvey;
    it: SeamItem | null;
    x: number;
    y: number;
    mid: number;
    order: number;
  }
  const labels: Label[] = [];
  const mark = (s: OverlaySurvey, it: SeamItem | null, d: Drawn) => {
    // At the surface the symbol sits just under the ground line, clear of what stands on it.
    const [x, y] = screen(d.mid, layer === 'surface' ? Math.min(d.rad, ground(d.mid) - 14 / v.r) : d.rad);
    labels.push({ s, it, x, y, mid: d.mid, order: (s.sector === v.selected ? 1e12 : 0) + (it?.first ? 1e11 : 0) + (it ? it.amount : s.signal) });
  };

  if (minerals && cell < FAR_CELL) {
    if (cache.far?.survey !== o.survey) {
      const far = { survey: o.survey, bodies: new Map<Resource, Path2D>(), spent: new Path2D(), signal: new Path2D() };
      for (const s of list) {
        if (s.signal) far.signal.addPath(signalOf(s.sector, s.signal, false).body);
        if (s.below) far.signal.addPath(signalOf(s.sector, s.below, true).body);
        for (const it of s.items) {
          const d = pieceOf(s, it);
          if (it.spent) {
            far.spent.addPath(d.body);
            continue;
          }
          let p = far.bodies.get(it.res);
          if (!p) far.bodies.set(it.res, (p = new Path2D()));
          p.addPath(d.body);
        }
      }
      cache.far = far;
    }
    const far = cache.far!;
    turned(() => {
      ctx.fillStyle = 'rgba(205,191,159,0.2)';
      ctx.fill(far.signal);
      ctx.strokeStyle = 'rgba(205,191,159,0.55)';
      ctx.stroke(far.signal);
      ctx.strokeStyle = 'rgba(190,180,165,0.3)';
      ctx.stroke(far.spent);
      for (const [res, p] of far.bodies) {
        ctx.fillStyle = RESOURCE_COLOR[res];
        ctx.fill(p);
      }
    });
    if (v.r > 60) {
      // Far away only the largest known deposit of each resource is named (and whatever lies in the selected tile).
      const best = new Map<string, { s: OverlaySurvey; it: SeamItem }>();
      for (const s of list)
        for (const it of s.items) {
          if (it.spent) continue;
          const key = s.sector === v.selected ? `sel:${it.res}` : it.res;
          const old = best.get(key);
          if (!old || it.bulk > old.it.bulk) best.set(key, { s, it });
        }
      for (const { s, it } of best.values()) mark(s, it, pieceOf(s, it));
    }
  } else if (minerals) {
    const reach = cell * 1.2 + 40;
    const seen: { s: OverlaySurvey; it: SeamItem | null; d: Drawn; deep?: boolean }[] = [];
    for (const s of list) {
      const add = (it: SeamItem | null, d: Drawn) => {
        const [x, y] = screen(d.mid, d.rad);
        if (x > -reach && y > -reach && x < v.width + reach && y < v.height + reach) seen.push({ s, it, d });
      };
      if (s.signal) add(null, signalOf(s.sector, s.signal, false));
      if (s.below) add(null, signalOf(s.sector, s.below, true));
      for (const it of s.items) add(it, pieceOf(s, it));
    }
    turned(() => {
      for (const { s, it, d } of seen) {
        const chosen = s.sector === v.selected;
        if (!it) {
          ctx.fillStyle = 'rgba(205,191,159,0.08)';
          ctx.fill(d.body);
          ctx.strokeStyle = 'rgba(205,191,159,0.6)';
          ctx.setLineDash([4 / v.r, 3 / v.r]);
          ctx.stroke(d.body);
          ctx.setLineDash([]);
          ctx.save();
          ctx.clip(d.body);
          ctx.strokeStyle = 'rgba(205,191,159,0.32)';
          ctx.stroke(d.lines);
          ctx.restore();
          continue;
        }
        if (it.spent) {
          ctx.strokeStyle = 'rgba(190,180,165,0.38)';
          ctx.setLineDash([3 / v.r, 4 / v.r]);
          ctx.stroke(d.body);
          ctx.setLineDash([]);
          continue;
        }
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = RESOURCE_COLOR[it.res];
        ctx.fill(d.body);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(24,18,13,0.42)';
        ctx.stroke(d.lines);
        ctx.strokeStyle = chosen ? 'rgba(240,220,174,0.95)' : 'rgba(236,224,200,0.3)';
        ctx.stroke(d.rim);
      }
    });
    // One name per deposit: the piece in view with the most of it.
    const best = new Map<string, (typeof seen)[number]>();
    for (const q of seen) {
      if (q.it?.spent) continue;
      const key = q.it ? q.it.vein : `?${q.s.sector}:${q.d.rad}`;
      const old = best.get(key);
      const on = (e: typeof q) => {
        const [x, y] = screen(e.d.mid, e.d.rad);
        return (e.s.sector === v.selected ? 2e12 : 0) + (x > 0 && y > 0 && x < v.width && y < v.height && !v.hidden(x, y) ? 1e12 : 0) + (e.it?.first ? 1e11 : 0) + (e.it?.amount ?? 0);
      };
      if (!old || on(q) > on(old)) best.set(key, q);
    }
    for (const q of best.values()) mark(q.s, q.it, q.d);
  }

  // What lies open on the ground: a few loose rocks. Not from far away: there they are single pixels around the
  // whole ring, unseen, and filling them cost a fifth of the frame rate (bench/k21-ab/first-*).
  if (layer === 'surface' && cell >= FAR_CELL) {
    if (cache.stones?.survey !== o.survey) {
      const by = new Map<string, Path2D>();
      const unit = Math.max(2.2, Math.min(9, c1 * 0.05)) / zoom;
      for (const s of list) {
        const open = s.signal ? [{ color: STONE, seed: hash32(o.bodyId, s.sector, 3), lane: undefined }] : s.items.filter((it) => !it.spent).map((it) => ({ color: RESOURCE_COLOR[it.res], seed: it.seed, lane: it.lane }));
        for (const q of open) {
          let p = by.get(q.color);
          if (!p) by.set(q.color, (p = new Path2D()));
          for (const st of outcropStones(q.seed)) {
            const t = (s.sector + (q.lane ? q.lane[0] + (q.lane[1] - q.lane[0]) * st.u : st.u)) / v.n;
            const size = unit * st.size;
            const g = ground(t) - size * 0.12;
            line(p, st.pts.map(([a, b]) => polar(t + (a * size) / TAU, g + b * size)), true);
          }
        }
      }
      cache.stones = { survey: o.survey, by };
    }
    const stones = cache.stones!.by;
    turned(() => {
      ctx.globalAlpha = minerals ? 0.95 : 0.82;
      ctx.strokeStyle = 'rgba(28,22,16,0.55)';
      for (const [color, p] of stones) {
        ctx.fillStyle = color;
        ctx.fill(p);
        ctx.stroke(p);
      }
    });
  }

  if (!labels.length) return;
  ctx.save();
  const size = markSize(v.width);
  const boxes: [number, number, number][] = [];
  const gap = cell < FAR_CELL ? 14 : 3;
  labels.sort((a, b) => b.order - a.order || a.s.sector - b.s.sector || (a.it && b.it ? RESOURCES.indexOf(a.it.res) - RESOURCES.indexOf(b.it.res) : 0));
  for (const l of labels) {
    const symbol = l.it ? RESOURCE_SYMBOL[l.it.res] : '?';
    const w = symbolWidth(size, symbol);
    const a = (l.mid + v.rotation) * TAU;
    // Where it lies, or a step deeper when another symbol stands there.
    for (const step of [0, size + 4]) {
      const x = l.x - Math.cos(a) * step;
      const y = l.y - Math.sin(a) * step;
      if (x < w / 2 || y < size / 2 || x > v.width - w / 2 || y > v.height - size / 2 || v.hidden(x, y) || boxes.some(([bx, by, bw]) => Math.abs(bx - x) < (bw + w) / 2 + gap && Math.abs(by - y) < size + gap)) continue;
      boxes.push([x, y, w]);
      stampTile(ctx, x, y, size, symbol, l.it ? RESOURCE_COLOR[l.it.res] : '#cdbf9f', !l.it, l.s.sector === v.selected, v.px);
      marks.push({ sector: l.s.sector, layer, symbol, x, y, size, ...(l.it ? { vein: l.it.vein } : {}) });
      break;
    }
  }
  ctx.restore();
}

/** ENDÜSTRİ-2: marks of the surroundings drawn in the last frame (e2e). */
let envDrawn: { sector: number; id: string; text: string; x: number; y: number }[] = [];
export const envMarks = (): typeof envDrawn => envDrawn;
export const clearEnvMarks = (): void => void (envDrawn = []);
/**
 * Sources of the surroundings above the ground: round marks (a deposit's is square), with ∞ or ↻ before the symbol.
 * All of the selected tile's in a row; of the others only what a collector works on.
 */
export function drawEnv(ctx: CanvasRenderingContext2D, o: OverlayData, v: VeinView): void {
  if (!o.minerals || v.r < 40) return;
  const cell = (TAU * v.r) / v.n;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 11px system-ui';
  for (const e of o.env) {
    const own = e.sector === v.selected;
    if (!own && cell < 24) continue;
    // One mark per matter: its richest source here, and whatever is worked.
    const items = e.items.filter((x, k) => x.work || (own && e.items.findIndex((y) => y.res === x.res) === k));
    const t = (e.sector + 0.5) / v.n;
    const a = (t + v.rotation) * TAU;
    let row = 0;
    for (const it of items) {
      const text = `${REGIME_GLYPH[it.regime]} ${it.res === 'biomass' ? 'Bio' : RESOURCE_SYMBOL[it.res]}`;
      const w = 14 + text.length * 6.6;
      // Pairs one above the other, clear of the tile's buildings and plants.
      const rad = v.ground(t) + 58 + (row >> 1) * 21;
      const side = items.length === 1 ? 0 : (row % 2 ? 1 : -1) * 28;
      const x = v.x + Math.cos(a) * rad - Math.sin(a) * side;
      const y = v.y + Math.sin(a) * rad + Math.cos(a) * side;
      row++;
      if (x < w / 2 || y < 10 || x > v.width - w / 2 || y > v.height - 10 || v.hidden(x, y)) continue;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 9, w, 18, 9);
      ctx.fillStyle = it.work ? 'rgba(66,52,26,0.94)' : 'rgba(18,17,16,0.82)';
      ctx.fill();
      ctx.strokeStyle = it.regime === 'renewable' ? '#8fbf6a' : it.work ? '#f0dcae' : '#a89a78';
      ctx.lineWidth = it.work ? 1.6 : 1;
      ctx.stroke();
      ctx.fillStyle = '#efe6d3';
      ctx.fillText(text, x, y + 0.5);
      envDrawn.push({ sector: e.sector, id: it.id, text, x, y });
    }
  }
  ctx.restore();
}

/** The scanned rock of the underground view: everything else stays dark. */
let scan: { key: readonly unknown[]; rock: Path2D; beds: Path2D; grain: Path2D } | null = null;
export function drawScanned(ctx: CanvasRenderingContext2D, o: OverlayData, v: Pick<VeinView, 'x' | 'y' | 'r' | 'n' | 'rotation'>, depth: (m: number) => number): void {
  if (!o.reach.size) return;
  const key = [o.survey, o.bodyId, v.n, o.reach.size];
  if (!scan || !same(scan.key, key)) {
    const rock = new Path2D();
    const beds = new Path2D();
    const grain = new Path2D();
    const n = v.n;
    const noise = (i: number, k: number) => hash32(o.bodyId * 97 + (((i % n) + n) % n), k, 0x5c) / 4294967296 - 0.5;
    const at = (u: number, m: number): [number, number] => [Math.cos((u / n) * TAU) * depth(m), Math.sin((u / n) * TAU) * depth(m)];
    // The limit of a scan is uneven, and the same number on both sides of a tile border.
    const edge = (i: number, k: number, reach: number) => reach * (1 + noise(i * 4 + k, 1) * 0.16);
    for (const [i, reach] of o.reach) {
      const top = Array.from({ length: 5 }, (_, k) => at(i + k / 4, 0));
      const low = Array.from({ length: 5 }, (_, k) => at(i + k / 4, k === 4 ? edge(i + 1, 0, reach) : edge(i, k, reach))).reverse();
      line(rock, [...top, ...low], true);
      // Bedding: smooth thin layers whose height at a tile border is shared by both tiles.
      for (const [m, w] of [[70, 16], [190, 48], [390, 22], [640, 60], [930, 26], [1650, 110], [2350, 70]] as const) {
        if (m + w * 2 > reach * 0.9) continue;
        const y = (u: number) => m + (noise(i, m) + (noise(i + 1, m) - noise(i, m)) * u * u * (3 - 2 * u)) * Math.min(170, m * 0.7);
        const us = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
        line(beds, [...us.map((u) => at(i + u, y(u))), ...us.map((u) => at(i + u, y(u) + w * (1 + noise(i + (u === 1 ? 1 : 0), m + 1) * (u === 0 || u === 1 ? 0.8 : 0.4)))).reverse()], true);
      }
      // Loose grain of the read rock.
      for (let k = 0; k < 26; k++) {
        const q = (x: number) => hash32(o.bodyId * 97 + i, k * 4 + x, 0x61) / 4294967296;
        const u = i + 0.03 + q(1) * 0.92;
        const m = 40 + q(2) * q(2) * (reach * 0.85 - 40);
        grain.moveTo(...at(u, m));
        grain.lineTo(...at(u + 0.012 + q(3) * 0.03, m + (q(0) - 0.5) * 24));
      }
    }
    scan = { key, rock, beds, grain };
  }
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.rotation * TAU);
  ctx.scale(v.r, v.r);
  ctx.lineWidth = 1 / v.r;
  ctx.fillStyle = '#43352b';
  ctx.strokeStyle = '#43352b';
  ctx.fill(scan.rock);
  ctx.stroke(scan.rock);
  ctx.fillStyle = 'rgba(150,120,92,0.2)';
  ctx.fill(scan.beds);
  if (v.r > 500) {
    ctx.strokeStyle = 'rgba(178,150,120,0.26)';
    ctx.lineWidth = 1.2 / v.r;
    ctx.stroke(scan.grain);
  }
  ctx.restore();
}
