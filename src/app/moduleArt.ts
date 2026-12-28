/**
 * KOMPLEKS-3 K3-4/K3-5: the parts complexes are made of (presentation only, DEC-0076).
 *
 *  - `planUnits` turns the module list into volumes: equal modules stand together as one bank that grows in width and
 *    height with every module, in an order fixed by the catalogue, massed the way the builders' race mark says;
 *  - two geometry families draw the same function: MECH (panels, frames, derricks, reactors, pipes, dishes) and
 *    ORGANIC (pods, sacs, root drills, stomachs, membranes, optical organs). Neither is a recolour of the other;
 *  - the base element shapes the profile of every body in both families, the skin its surface, the solvent its conduits;
 *  - supports, core and roof motif come from the race mark, so two peoples of one chemistry differ in plain outline.
 * Local frame of a unit: root at the origin on the deck, growing toward -y, `w` x `h` px.
 */
import { FAMILY } from '../sim/macro';
import { readMark, type RaceMark } from '../sim/raceMark';
import type { BuildingType, FitId } from '../sim/types';
import { css, GLAZING, outerEdge, shade, vary, type ArtBase } from './baseArt';

type Ctx = CanvasRenderingContext2D;
type Col = readonly [number, number, number];
export const INK = 'rgba(12,12,12,0.85)';
const PLACES = 5;

/** The mark drawn for complexes whose builders are unknown (very old saves, nobody's land). */
export const PLAIN_MARK = 4;

export interface Unit {
  type: BuildingType;
  off: boolean;
  /** Built-in equipment (fitArt). */
  fits?: readonly FitId[];
  /** Centre, place width and drawn width and height in slots (deck top = 0). */
  x: number;
  w: number;
  draw: number;
  h: number;
  /** Lean outward (radians), radial peoples only. */
  tilt: number;
  /** Position in its bank and size of the bank. */
  i: number;
  n: number;
}
/** Height of one full-grown unit, in slots. */
const TALL: Record<BuildingType, number> = { housing: 0.36, admin: 0.42, farm: 0.21, ranch: 0.2, pump: 0.3, tank: 0.27, solar: 0.29, geothermal: 0.36, battery: 0.28, mine: 0.42, refinery: 0.41, workshop: 0.31, launchpad: 0.43, biolab: 0.3, techlab: 0.38, observatory: 0.36, storage: 0.33, pylon: 0.3, collector: 0.3, reactor: 0.4 };
const ORDER = Object.values(FAMILY).flatMap((f) => f.members);
/** A lone module stands low, a full bank of five high; larger banks still gain a little. */
const grown = (n: number) => (n >= 5 ? 1 + Math.min(10, n - 5) * 0.014 : [0, 0.6, 0.72, 0.83, 0.92][n]!);
/** Highest point of a unit above the deck, in slots. */
export const UNIT_TOP = 0.46;

/**
 * The volumes of a complex: one per finished module (up to its places). Pure: the same list and mark give the same
 * plan on every device; adding or removing one module changes its bank and shifts its neighbours, nothing else.
 */
export function planUnits(width: number, modules: readonly { type: BuildingType; off?: boolean; fits?: readonly FitId[] }[], mark: number, fill: number): Unit[] {
  const m = readMark(mark);
  const places = width * PLACES;
  const shown = modules.slice(0, places);
  // Peoples that build from one end keep that end free for their core.
  const ended = m.layout === 'chain' || m.layout === 'offset';
  const pitch = (width * fill) / (places + (ended ? 1.1 : 0.4));
  const banks = ORDER.filter((t, i) => ORDER.indexOf(t) === i).map((t) => ({ t, list: shown.filter((q) => q.type === t) })).filter((b) => b.list.length);
  // Axial and radial peoples build from the middle, segmented and lopsided ones from one end.
  const total = shown.length * pitch;
  const flip = m.seed % 2 ? -1 : 1;
  const half = (width * fill) / 2 - pitch * 0.2;
  let at = ended ? (flip > 0 ? half - pitch * 0.7 - total : -half + pitch * 0.7) : -total / 2;
  const out: Unit[] = [];
  const rise = m.rise === 'low' ? 0.82 : m.rise === 'tall' ? 1.16 : 1;
  for (const b of flip > 0 ? banks : [...banks].reverse())
    b.list.forEach((q, i) => {
      const x = at + pitch / 2;
      at += pitch;
      const t = Math.max(-1, Math.min(1, x / half));
      const env = m.layout === 'axial' ? 1.1 - 0.34 * Math.abs(t) : m.layout === 'radial' ? 1.04 - 0.2 * t * t : m.layout === 'chain' ? (i % 2 ? 0.86 : 1.02) : 0.78 + 0.17 * (1 + t * flip);
      // In a bank of three and more one unit of each group of five leads: larger, its fellows gather around it.
      const n = b.list.length;
      const g = Math.floor(i / PLACES);
      const lead = n >= 3 && i % PLACES === Math.floor(Math.min(PLACES, n - g * PLACES) / 2) && n - g * PLACES >= 3;
      const h = Math.min(UNIT_TOP, TALL[b.t] * grown(n) * env * rise * (lead ? 1.14 : n >= 3 ? 0.88 : 1) * (0.95 + vary(m.seed, 40 + i) * 0.1));
      out.push({ type: b.t, off: !!q.off, ...(q.fits?.length ? { fits: q.fits } : {}), x, w: pitch, draw: pitch * (lead ? 1.55 : n === 1 ? 1.3 : 1.08), h, tilt: m.layout === 'radial' ? t * 0.3 : 0, i, n: b.list.length });
    });
  return out;
}

/** Conduit and trim colour of a solvent. */
const TRIM: Record<RaceMark['solvent'], Col> = { water: [104, 186, 206], ammonia: [186, 196, 236], methane: [214, 150, 84], formamide: [206, 138, 172] };

export interface Pen {
  ctx: Ctx;
  base: ArtBase;
  mark: RaceMark;
  /** Material tone, function accent, light edge. */
  tone: Col;
  accent: string;
  light: string;
  sealed: boolean;
  /** Fine lines are worth drawing. */
  detail: boolean;
  /** Actual slot size for tonal edges; cards and older callers can omit it. */
  slotPx?: number;
  off?: boolean;
  seed: number;
}
export const trimOf = (m: RaceMark) => css(TRIM[m.solvent]);

const fs = (p: Pen, fill: string) => {
  p.ctx.fillStyle = fill;
  p.ctx.fill();
  p.ctx.stroke();
};
export const edgeOf = (p: Pen) => outerEdge(p.tone, p.slotPx ?? (p.detail ? 40 : 24));
const windowLight = (p: Pen) => p.off ? GLAZING[p.base].glass : GLAZING[p.base].light;
export const tone = (p: Pen, k = 1) => css(shade(p.tone, k));
/** A machine-made body: straight walls, the top cut the way its base element is worked. */
export function block(p: Pen, x: number, y: number, w: number, h: number, fill: string): void {
  const { ctx } = p;
  const l = x - w / 2;
  const r = x + w / 2;
  const c = Math.min(w, h) * 0.3;
  ctx.beginPath();
  ctx.moveTo(l, y);
  if (p.base === 'silicon') {
    ctx.lineTo(l, y - h + c * 0.6);
    ctx.lineTo(l + c * 0.6, y - h);
    ctx.lineTo(r - c * 1.3, y - h);
    ctx.lineTo(r, y - h + c * 1.3);
  } else if (p.base === 'boron') {
    ctx.lineTo(l, y - h + c);
    ctx.quadraticCurveTo(x, y - h - c, r, y - h + c);
  } else if (p.base === 'carbonSilicon') {
    ctx.lineTo(l, y - h + c);
    ctx.quadraticCurveTo(l, y - h, l + c, y - h);
    ctx.lineTo(r - c, y - h);
    ctx.lineTo(r, y - h + c);
  } else {
    ctx.lineTo(l, y - h + c);
    ctx.quadraticCurveTo(l, y - h, l + c, y - h);
    ctx.lineTo(r - c, y - h);
    ctx.quadraticCurveTo(r, y - h, r, y - h + c);
  }
  ctx.lineTo(r, y);
  ctx.closePath();
  fs(p, fill);
}
/** A grown body: no straight wall; swelling (carbon), budding in facets (silicon), lobed (boron) or both (hybrid). */
function podPath(p: Pen, x: number, y: number, w: number, h: number): void {
  const { ctx } = p;
  const b = w / 2;
  ctx.beginPath();
  ctx.moveTo(x - b * 0.55, y);
  if (p.base === 'silicon') {
    ctx.lineTo(x - b, y - h * 0.42);
    ctx.lineTo(x - b * 0.62, y - h * 0.8);
    ctx.lineTo(x + b * 0.08, y - h);
    ctx.lineTo(x + b * 0.72, y - h * 0.76);
    ctx.lineTo(x + b, y - h * 0.36);
    ctx.lineTo(x + b * 0.55, y);
  } else if (p.base === 'boron') {
    ctx.quadraticCurveTo(x - b * 1.25, y - h * 0.16, x - b * 0.82, y - h * 0.38);
    ctx.quadraticCurveTo(x - b * 1.12, y - h * 0.62, x - b * 0.56, y - h * 0.74);
    ctx.quadraticCurveTo(x - b * 0.4, y - h * 1.04, x, y - h * 0.98);
    ctx.quadraticCurveTo(x + b * 0.4, y - h * 1.04, x + b * 0.56, y - h * 0.74);
    ctx.quadraticCurveTo(x + b * 1.12, y - h * 0.62, x + b * 0.82, y - h * 0.38);
    ctx.quadraticCurveTo(x + b * 1.25, y - h * 0.16, x + b * 0.55, y);
  } else if (p.base === 'carbonSilicon') {
    ctx.bezierCurveTo(x - b * 1.35, y - h * 0.3, x - b * 0.9, y - h * 0.95, x - b * 0.05, y - h);
    ctx.lineTo(x + b * 0.66, y - h * 0.78);
    ctx.lineTo(x + b, y - h * 0.38);
    ctx.lineTo(x + b * 0.55, y);
  } else {
    ctx.bezierCurveTo(x - b * 1.4, y - h * 0.32, x - b * 0.85, y - h * 0.92, x, y - h);
    ctx.bezierCurveTo(x + b * 0.85, y - h * 0.92, x + b * 1.4, y - h * 0.32, x + b * 0.55, y);
  }
  ctx.closePath();
}
function pod(p: Pen, x: number, y: number, w: number, h: number, fill: string): void {
  podPath(p, x, y, w, h);
  fs(p, fill);
  if (!p.detail) return;
  const { ctx } = p;
  // The body covering of its people, on everything they grow.
  ctx.save();
  podPath(p, x, y, w, h);
  ctx.clip();
  skinLines(p, x, y, w, h);
  ctx.restore();
}
/** Surface after the body covering: scales, shell bands, plates, stretched membrane, or smooth. */
export function skinLines(p: Pen, x: number, y: number, w: number, h: number): void {
  const { ctx } = p;
  const s = p.mark.skin;
  if (s === 'smooth') return;
  const lw = ctx.lineWidth;
  ctx.lineWidth = lw * 0.6;
  const previous = ctx.strokeStyle;
  ctx.strokeStyle = css(shade(p.tone, 0.58), 0.35);
  ctx.beginPath();
  if (s === 'scales') {
    const q = Math.max(3, w / 4);
    for (let r = 0; r * q * 0.75 < h; r++)
      for (let k = -1; k < w / q + 1; k++) {
        const cx = x - w / 2 + (k + (r % 2) / 2) * q;
        ctx.moveTo(cx, y - r * q * 0.75);
        ctx.quadraticCurveTo(cx + q / 2, y - r * q * 0.75 + q * 0.6, cx + q, y - r * q * 0.75);
      }
  } else if (s === 'shell') {
    for (const f of [0.22, 0.42, 0.62, 0.8]) {
      ctx.moveTo(x - w * 0.7, y - h * f);
      ctx.quadraticCurveTo(x, y - h * (f + 0.18), x + w * 0.7, y - h * f);
    }
  } else if (s === 'plates') {
    for (const f of [0.3, 0.62]) {
      ctx.moveTo(x - w * 0.7, y - h * f);
      ctx.lineTo(x + w * 0.7, y - h * (f + 0.08));
    }
    ctx.moveTo(x - w * 0.12, y);
    ctx.lineTo(x, y - h * 0.34);
    ctx.lineTo(x + w * 0.16, y - h * 0.66);
  } else {
    for (const f of [-0.6, -0.2, 0.2, 0.6]) {
      ctx.moveTo(x + f * w * 0.3, y);
      ctx.quadraticCurveTo(x + f * w * 0.95, y - h * 0.5, x + f * w * 0.15, y - h);
    }
  }
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = previous;
}
export function line(p: Pen, pts: readonly (readonly [number, number])[], w: number, color: string): void {
  const { ctx } = p;
  const lw = ctx.lineWidth;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  const previous = ctx.strokeStyle;
  // Fitted equipment still uses its existing line profile.
  if (p.slotPx === undefined) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = w + lw * 1.4;
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.strokeStyle = previous;
  ctx.lineWidth = lw;
}
/** A bent tapering limb with a dark edge. */
export function limb(p: Pen, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w0: number, w1: number, fill: string): void {
  const { ctx } = p;
  const a0 = Math.atan2(cy - y0, cx - x0);
  const a1 = Math.atan2(y1 - cy, x1 - cx);
  const am = (a0 + a1) / 2;
  const wm = (w0 + w1) / 2;
  ctx.beginPath();
  ctx.moveTo(x0 - (Math.sin(a0) * w0) / 2, y0 + (Math.cos(a0) * w0) / 2);
  ctx.quadraticCurveTo(cx - (Math.sin(am) * wm) / 2, cy + (Math.cos(am) * wm) / 2, x1 - (Math.sin(a1) * w1) / 2, y1 + (Math.cos(a1) * w1) / 2);
  ctx.lineTo(x1 + (Math.sin(a1) * w1) / 2, y1 - (Math.cos(a1) * w1) / 2);
  ctx.quadraticCurveTo(cx + (Math.sin(am) * wm) / 2, cy - (Math.cos(am) * wm) / 2, x0 + (Math.sin(a0) * w0) / 2, y0 - (Math.cos(a0) * w0) / 2);
  ctx.closePath();
  fs(p, fill);
}
export const disc = (p: Pen, x: number, y: number, r: number, fill: string) => {
  p.ctx.beginPath();
  p.ctx.arc(x, y, r, 0, Math.PI * 2);
  fs(p, fill);
};
export const oval = (p: Pen, x: number, y: number, rx: number, ry: number, fill: string, a = 0) => {
  p.ctx.beginPath();
  p.ctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
  fs(p, fill);
};
export const bars = (p: Pen, x: number, y: number, w: number, h: number, n: number, fill: string) => {
  p.ctx.fillStyle = fill;
  for (let k = 0; k < n; k++) p.ctx.fillRect(x - w / 2, y - (h * (k + 0.75)) / n, w, (h * 0.42) / n);
};
const GLASS = 'rgba(178,220,214,0.62)';
const DARK = 'rgba(24,24,28,0.9)';
type Draw = (p: Pen, w: number, h: number, i: number) => void;

/** Built of machines: panels, frames, pressure vessels, derricks, dishes. */
const MECH: Record<BuildingType, Draw> = {
  collector: (p, w, h, i) => {
    // An open hopper on legs, fed by a rake arm that reaches down to the ground.
    const { ctx } = p;
    const s = i % 2 ? 1 : -1;
    line(p, [[-s * w * 0.1, -h * 0.62], [s * w * 0.34, -h * 0.98], [s * w * 0.5, -h * 0.06]], w * 0.08, p.light);
    for (const f of [-0.3, 0.12]) line(p, [[-s * w * f, 0], [-s * w * f, -h * 0.4]], w * 0.06, p.light);
    ctx.beginPath();
    ctx.moveTo(-s * w * 0.48, -h * 0.86);
    ctx.lineTo(s * w * 0.26, -h * 0.86);
    ctx.lineTo(s * w * 0.06, -h * 0.34);
    ctx.lineTo(-s * w * 0.28, -h * 0.34);
    ctx.closePath();
    fs(p, tone(p, 1.05));
    ctx.fillStyle = p.accent;
    ctx.fillRect(Math.min(-s * w * 0.4, s * w * 0.18), -h * 0.78, w * 0.58, h * 0.1);
    ctx.beginPath();
    for (const f of [-0.1, 0, 0.1]) { ctx.moveTo(s * w * 0.5, -h * 0.1); ctx.lineTo(s * w * (0.46 + f), 0); }
    ctx.stroke();
  },
  reactor: (p, w, h) => {
    // A domed containment with a warning band, vessel beside it.
    const { ctx } = p;
    const b = w * 0.42;
    block(p, w * 0.32, 0, w * 0.3, h * 0.46, tone(p, 0.85));
    ctx.beginPath();
    ctx.moveTo(-b, 0);
    ctx.lineTo(-b, -h * 0.58);
    ctx.bezierCurveTo(-b, -h * 1.12, b * 0.8, -h * 1.12, b * 0.8, -h * 0.58);
    ctx.lineTo(b * 0.8, 0);
    ctx.closePath();
    fs(p, tone(p, 1.18));
    ctx.fillStyle = p.accent;
    ctx.fillRect(-b, -h * 0.6, b * 1.8, h * 0.09);
    ctx.fillStyle = windowLight(p);
    ctx.fillRect(-b * 0.4, -h * 0.38, b * 0.6, h * 0.09);
  },
  housing: (p, w, h, i) => {
    // Stacked cabins, alternately stepped back.
    const n = 3;
    for (let k = 0; k < n; k++) {
      const q = h / n;
      const s = (k + i) % 2 ? 0.07 : -0.05;
      block(p, w * s, -k * q, w * (0.92 - k * 0.12), q * 1.04, tone(p, 0.95 + k * 0.12));
      const glass = GLAZING[p.base].glass;
      const y = -k * q - q * 0.66;
      p.ctx.fillStyle = glass;
      p.ctx.fillRect(w * (s - 0.28), y, w * 0.56, q * 0.19);
      p.ctx.fillStyle = windowLight(p);
      const split = (p.mark.seed + k) % 3 === 0;
      p.ctx.fillRect(w * (s - 0.23), y + q * 0.045, w * (split ? 0.19 : 0.46), q * 0.1);
      if (split) p.ctx.fillRect(w * (s + 0.04), y + q * 0.045, w * 0.19, q * 0.1);
    }
  },
  admin: (p, w, h) => {
    block(p, 0, 0, w * 0.9, h * 0.34, tone(p, 0.95));
    block(p, 0, -h * 0.3, w * 0.42, h * 0.5, tone(p, 1.15));
    block(p, 0, -h * 0.74, w * 0.82, h * 0.13, p.accent);
    line(p, [[0, -h * 0.86], [0, -h]], w * 0.05, p.light);
  },
  farm: (p, w, h) => {
    // A glasshouse vault on a tray of beds.
    const { ctx } = p;
    const b = w * 0.47;
    ctx.beginPath();
    ctx.moveTo(-b, 0);
    if (p.base === 'silicon') { ctx.lineTo(-b, -h * 0.55); ctx.lineTo(0, -h); ctx.lineTo(b, -h * 0.55); }
    else ctx.bezierCurveTo(-b, -h * 1.3, b, -h * 1.3, b, 0);
    ctx.lineTo(b, 0);
    ctx.closePath();
    fs(p, GLASS);
    ctx.fillStyle = p.accent;
    for (const f of [-0.3, 0, 0.3]) ctx.fillRect(f * w - w * 0.09, -h * (f ? 0.42 : 0.6), w * 0.18, h * (f ? 0.42 : 0.6));
    ctx.beginPath();
    for (const f of [-0.17, 0.17]) { ctx.moveTo(f * w, 0); ctx.lineTo(f * w * 0.8, -h * 0.84); }
    ctx.moveTo(-b, -h * 0.12);
    ctx.lineTo(b, -h * 0.12);
    ctx.stroke();
  },
  ranch: (p, w, h) => {
    // A ribbed barrel hall with a feed hopper.
    const { ctx } = p;
    const b = w * 0.47;
    block(p, b * 0.5, 0, w * 0.3, h, tone(p, 1.2));
    ctx.beginPath();
    ctx.moveTo(-b, 0);
    ctx.bezierCurveTo(-b, -h * 0.95, b, -h * 0.95, b, 0);
    ctx.closePath();
    fs(p, tone(p, 0.95));
    ctx.beginPath();
    for (const f of [-0.5, 0, 0.5]) { ctx.moveTo(f * b, 0); ctx.quadraticCurveTo(f * b * 1.1, -h * 0.4, f * b * 0.7, -h * 0.68); }
    ctx.stroke();
    ctx.fillStyle = p.accent;
    ctx.fillRect(-b * 0.4, -h * 0.22, b * 0.8, h * 0.22);
  },
  pump: (p, w, h, i) => {
    // Motor block, riser and a ring main bending to the next one.
    block(p, -w * 0.16, 0, w * 0.52, h * 0.5, tone(p));
    line(p, [[w * 0.24, 0], [w * 0.24, -h * 0.9], [i % 2 ? w * 0.5 : -w * 0.5, -h * 0.9]], w * 0.14, trimOf(p.mark));
    disc(p, w * 0.24, -h * 0.55, w * 0.17, p.accent);
    p.ctx.beginPath();
    p.ctx.moveTo(w * 0.1, -h * 0.55);
    p.ctx.lineTo(w * 0.38, -h * 0.55);
    p.ctx.moveTo(w * 0.24, -h * 0.55 - w * 0.14);
    p.ctx.lineTo(w * 0.24, -h * 0.55 + w * 0.14);
    p.ctx.stroke();
  },
  tank: (p, w, h) => {
    // A standing pressure cylinder in its frame.
    const { ctx } = p;
    const b = w * 0.36;
    line(p, [[-w * 0.46, 0], [-w * 0.46, -h * 0.72], [w * 0.46, -h * 0.72], [w * 0.46, 0]], w * 0.05, p.light);
    ctx.beginPath();
    ctx.moveTo(-b, -h * 0.08);
    ctx.lineTo(-b, -h * 0.82);
    ctx.quadraticCurveTo(0, -h * 1.12, b, -h * 0.82);
    ctx.lineTo(b, -h * 0.08);
    ctx.quadraticCurveTo(0, h * 0.06, -b, -h * 0.08);
    fs(p, tone(p, 1.1));
    ctx.fillStyle = p.accent;
    ctx.fillRect(-b, -h * 0.5, b * 2, h * 0.16);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-b * 0.7, -h * 0.8, b * 0.28, h * 0.66);
  },
  solar: (p, w, h, i) => {
    // A mast with tilted panel tables.
    line(p, [[0, 0], [0, -h * 0.92]], w * 0.08, p.light);
    const { ctx } = p;
    for (const [f, s] of [[0.5, 0.9], [0.92, 1]] as const) {
      const b = w * 0.52 * s;
      ctx.beginPath();
      ctx.moveTo(-b, -h * f + h * 0.14);
      ctx.lineTo(b * 0.9, -h * f - h * 0.12);
      ctx.lineTo(b, -h * f - h * 0.02);
      ctx.lineTo(-b * 0.9, -h * f + h * 0.24);
      ctx.closePath();
      fs(p, i % 2 ? 'rgba(48,74,112,0.96)' : 'rgba(40,62,96,0.96)');
      ctx.strokeStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(-b, -h * f + h * 0.14);
      ctx.lineTo(b * 0.9, -h * f - h * 0.12);
      ctx.stroke();
      ctx.strokeStyle = edgeOf(p);
    }
  },
  geothermal: (p, w, h) => {
    // A reactor drum under a waisted cooling tower.
    const { ctx } = p;
    const b = w * 0.46;
    ctx.beginPath();
    ctx.moveTo(-b, 0);
    ctx.quadraticCurveTo(-b * 0.35, -h * 0.55, -b * 0.62, -h * 0.92);
    ctx.lineTo(b * 0.62, -h * 0.92);
    ctx.quadraticCurveTo(b * 0.35, -h * 0.55, b, 0);
    ctx.closePath();
    fs(p, tone(p, 1.05));
    ctx.fillStyle = p.accent;
    ctx.fillRect(-b * 0.62, -h * 0.94, b * 1.24, h * 0.1);
    block(p, 0, 0, w * 0.5, h * 0.3, DARK);
    ctx.fillStyle = p.off ? GLAZING[p.base].glass : '#c99059';
    ctx.fillRect(-w * 0.16, -h * 0.2, w * 0.32, h * 0.08);
    if (!p.sealed && !p.off) {
      ctx.fillStyle = 'rgba(228,228,224,0.28)';
      ctx.beginPath();
      ctx.arc(w * 0.06, -h * 1.02, b * 0.42, 0, Math.PI * 2);
      ctx.arc(w * 0.24, -h * 1.12, b * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  battery: (p, w, h) => {
    // A rack of cells with terminals.
    line(p, [[-w * 0.18, -h * 0.9], [-w * 0.18, -h], [w * 0.18, -h], [w * 0.18, -h * 0.9]], w * 0.06, p.light);
    block(p, 0, 0, w * 0.86, h * 0.92, tone(p, 0.85));
    bars(p, 0, -h * 0.06, w * 0.6, h * 0.78, 4, p.accent);
  },
  mine: (p, w, h, i) => {
    // A lattice derrick over the shaft, with its drill string and an ore hopper.
    const { ctx } = p;
    line(p, [[0, 0], [0, -h * 0.9]], w * 0.09, p.light);
    ctx.save();
    ctx.lineWidth = Math.max(ctx.lineWidth * 1.7, w * 0.07);
    ctx.strokeStyle = tone(p, 1.25);
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, 0);
    ctx.lineTo(-w * 0.1, -h * 0.92);
    ctx.lineTo(w * 0.1, -h * 0.92);
    ctx.lineTo(w * 0.46, 0);
    if (p.detail) for (const [f, g] of [[0.05, 0.36], [0.36, 0.64], [0.64, 0.88]] as const) {
      const q = (z: number) => w * (0.46 - 0.36 * (z / 0.92));
      ctx.moveTo(-q(f), -h * f);
      ctx.lineTo(q(g), -h * g);
      ctx.moveTo(q(f), -h * f);
      ctx.lineTo(-q(g), -h * g);
    }
    ctx.stroke();
    ctx.restore();
    disc(p, 0, -h * 0.93, w * 0.16, p.accent);
    if (i % 2 === 0) block(p, w * 0.3, 0, w * 0.34, h * 0.24, p.accent);
  },
  refinery: (p, w, h, i) => {
    // Fractionating columns with ring platforms and a flare.
    const t = i % 2 ? 0.82 : 1;
    block(p, w * 0.22, 0, w * 0.36, h * 0.62, tone(p, 0.85));
    block(p, -w * 0.16, 0, w * 0.34, h * t, tone(p, 1.12));
    p.ctx.fillStyle = p.accent;
    for (const f of [0.3, 0.55, 0.8]) p.ctx.fillRect(-w * 0.4, -h * t * f, w * 0.48, h * 0.05);
    line(p, [[w * 0.22, -h * 0.62], [w * 0.22, -h * 0.76], [-w * 0.02, -h * 0.76]], w * 0.06, trimOf(p.mark));
  },
  workshop: (p, w, h, i) => {
    // A saw-tooth hall; every other bay carries the gantry crane.
    const { ctx } = p;
    const b = w * 0.5;
    ctx.beginPath();
    ctx.moveTo(-b, 0);
    ctx.lineTo(-b, -h * 0.82);
    ctx.lineTo(0, -h * 0.55);
    ctx.lineTo(0, -h * 0.82);
    ctx.lineTo(b, -h * 0.55);
    ctx.lineTo(b, 0);
    ctx.closePath();
    fs(p, tone(p));
    ctx.fillStyle = p.accent;
    ctx.fillRect(-b * 0.7, -h * 0.34, b * 1.4, h * 0.34);
    ctx.fillStyle = DARK;
    ctx.fillRect(-b * 0.5, -h * 0.26, b, h * 0.26);
    if (i % 2) line(p, [[-w * 0.4, -h * 0.76], [-w * 0.4, -h], [w * 0.44, -h], [w * 0.44, -h * 0.72]], w * 0.06, p.light);
  },
  launchpad: (p, w, h) => {
    const { ctx } = p;
    line(p, [[w * 0.36, 0], [w * 0.36, -h * 0.95], [w * 0.1, -h * 0.95]], w * 0.08, p.light);
    block(p, 0, 0, w * 0.92, h * 0.1, tone(p, 0.8));
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, -h * 0.1);
    ctx.lineTo(-w * 0.2, -h * 0.28);
    ctx.lineTo(-w * 0.2, -h * 0.68);
    ctx.quadraticCurveTo(-w * 0.16, -h * 0.9, -w * 0.05, -h);
    ctx.quadraticCurveTo(w * 0.06, -h * 0.9, w * 0.1, -h * 0.68);
    ctx.lineTo(w * 0.1, -h * 0.28);
    ctx.lineTo(w * 0.2, -h * 0.1);
    ctx.closePath();
    fs(p, tone(p, 1.3));
    ctx.fillStyle = p.accent;
    ctx.fillRect(-w * 0.2, -h * 0.6, w * 0.3, h * 0.1);
  },
  biolab: (p, w, h) => {
    // A culture dome on a lab block.
    const { ctx } = p;
    block(p, 0, 0, w * 0.92, h * 0.5, tone(p));
    ctx.fillStyle = p.accent;
    ctx.fillRect(-w * 0.34, -h * 0.34, w * 0.68, h * 0.14);
    ctx.beginPath();
    ctx.arc(0, -h * 0.5, Math.min(w * 0.4, h * 0.46), Math.PI, 0);
    ctx.closePath();
    fs(p, GLASS);
    line(p, [[0, -h * 0.5], [0, -h * 0.78]], w * 0.07, p.accent);
  },
  techlab: (p, w, h, i) => {
    // A dish or an antenna mast on an instrument block.
    const { ctx } = p;
    block(p, 0, 0, w * 0.88, h * 0.42, tone(p));
    bars(p, 0, -h * 0.08, w * 0.6, h * 0.28, 2, p.accent);
    line(p, [[0, -h * 0.42], [0, -h * 0.74]], w * 0.09, p.light);
    if (i % 2 === 0) {
      ctx.save();
      ctx.translate(0, -h * 0.76);
      ctx.rotate(-0.55);
      ctx.beginPath();
      ctx.arc(0, -h * 0.02, w * 0.4, 0.05, Math.PI - 0.05);
      ctx.closePath();
      fs(p, tone(p, 1.4));
      line(p, [[0, 0], [0, -h * 0.17]], w * 0.05, p.accent);
      ctx.restore();
    } else {
      line(p, [[0, -h * 0.7], [0, -h]], w * 0.05, p.light);
      for (const f of [0.74, 0.85, 0.95]) line(p, [[-w * (1.1 - f), -h * f], [w * (1.1 - f), -h * f]], w * 0.04, p.accent);
    }
  },
  observatory: (p, w, h) => {
    const { ctx } = p;
    const R = Math.min(w * 0.46, h * 0.5);
    block(p, 0, 0, w * 0.84, h * 0.5, tone(p));
    line(p, [[0, -h * 0.6], [w * 0.34, -h]], w * 0.16, p.accent);
    ctx.beginPath();
    ctx.arc(0, -h * 0.48, R, Math.PI, 0);
    ctx.closePath();
    fs(p, tone(p, 1.35));
    ctx.beginPath();
    ctx.moveTo(R * 0.1, -h * 0.48);
    ctx.quadraticCurveTo(R * 0.3, -h * 0.48 - R * 0.7, R * 0.55, -h * 0.48 - R * 0.82);
    ctx.stroke();
  },
  storage: (p, w, h, i) => {
    // Stacked containers in a rack; every third one a silo.
    if (i % 3 === 2) {
      block(p, 0, 0, w * 0.78, h, tone(p, 1.15));
      p.ctx.fillStyle = p.accent;
      p.ctx.fillRect(-w * 0.39, -h * 0.66, w * 0.78, h * 0.12);
      return;
    }
    for (let k = 0; k < 3; k++) {
      const s = ((k + i) % 2 ? 1 : -1) * w * 0.04;
      p.ctx.beginPath();
      p.ctx.rect(s - w * 0.44, -h * (0.31 * k + 0.29), w * 0.88, h * 0.28);
      fs(p, (k + i) % 2 ? p.accent : tone(p, 1.05));
      if (p.detail) {
        p.ctx.beginPath();
        for (const f of [-0.22, 0, 0.22]) { p.ctx.moveTo(s + f * w, -h * (0.31 * k + 0.27)); p.ctx.lineTo(s + f * w, -h * (0.31 * k + 0.05)); }
        p.ctx.stroke();
      }
    }
  },
  pylon: (p, w, h) => line(p, [[0, 0], [0, -h]], w * 0.1, p.light),
};

export const flesh = (p: Pen, k = 1) => css([p.tone[0] * k * 1.06, p.tone[1] * k * 0.95, p.tone[2] * k * 0.94]);
/** Pores: dark mouths with a soft lit rim. */
const pore = (p: Pen, x: number, y: number, r: number, lit = false) => oval(p, x, y, r, r * 1.25, lit ? p.accent : DARK);
function veins(p: Pen, w: number, h: number, color: string): void {
  if (!p.detail) return;
  const { ctx } = p;
  const lw = ctx.lineWidth;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(lw, w * 0.05);
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(s * w * 0.06, 0);
    ctx.bezierCurveTo(s * w * 0.4, -h * 0.25, s * w * 0.1, -h * 0.5, s * w * 0.24, -h * 0.78);
    ctx.moveTo(s * w * 0.24, -h * 0.34);
    ctx.quadraticCurveTo(s * w * 0.36, -h * 0.44, s * w * 0.36, -h * 0.58);
  }
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = edgeOf(p);
}

/** Grown: pods, sacs, root drills, stomachs, membranes, optical organs. */
const ORGANIC: Record<BuildingType, Draw> = {
  collector: (p, w, h, i) => {
    // A squat grazer: a wide lipped mouth over the ground and gathering feelers.
    const s = i % 2 ? 1 : -1;
    for (const f of [-0.5, -0.24, 0.46]) limb(p, f * w * 0.3, -h * 0.5, f * w * 1.1, -h * 0.72, f * w * 1.02, 0, w * 0.1, w * 0.03, flesh(p, 1.12));
    pod(p, 0, -h * 0.08, w * 0.86, h * 0.72, flesh(p, 0.95));
    oval(p, s * w * 0.1, -h * 0.24, w * 0.3, h * 0.13, DARK);
    disc(p, -s * w * 0.12, -h * 0.6, w * 0.11, p.accent);
    limb(p, -s * w * 0.1, -h * 0.72, -s * w * 0.2, -h * 0.9, s * w * 0.06, -h, w * 0.1, w * 0.05, p.light);
  },
  reactor: (p, w, h) => {
    // A shielded gland: thick shell halves around a glowing core.
    pod(p, 0, 0, w * 0.98, h * 0.94, flesh(p, 0.8));
    oval(p, 0, -h * 0.46, w * 0.27, h * 0.19, GLAZING[p.base].glass);
    oval(p, 0, -h * 0.46, w * 0.14, h * 0.065, windowLight(p));
    for (const s of [-1, 1]) limb(p, s * w * 0.4, -h * 0.1, s * w * 0.56, -h * 0.55, s * w * 0.12, -h * 0.98, w * 0.16, w * 0.08, flesh(p, 1.15));
  },
  housing: (p, w, h, i) => {
    // A cluster of nest pods on a common stem, pores lit from within.
    const s = i % 2 ? 1 : -1;
    limb(p, 0, 0, s * w * 0.12, -h * 0.4, 0, -h * 0.72, w * 0.42, w * 0.2, flesh(p, 0.75));
    pod(p, -s * w * 0.2, -h * 0.05, w * 0.62, h * 0.46, flesh(p, 0.95));
    pod(p, s * w * 0.2, -h * 0.28, w * 0.58, h * 0.42, flesh(p, 1.08));
    pod(p, -s * w * 0.06, -h * 0.56, w * 0.5, h * 0.44, flesh(p, 1.2));
    for (const [x, y, scale] of [[-s * 0.2, 0.24, 1], [s * 0.2, 0.46, 0.9], [-s * 0.06, 0.76, 0.8]] as const) {
      oval(p, x * w, -y * h, w * 0.17 * scale, h * 0.045, GLAZING[p.base].glass, s * 0.16);
      oval(p, x * w, -y * h, w * 0.11 * scale, h * 0.02, windowLight(p), s * 0.16);
    }
  },
  admin: (p, w, h) => {
    // A nerve stalk with a brain bulb and feelers.
    limb(p, 0, 0, w * 0.16, -h * 0.35, 0, -h * 0.66, w * 0.6, w * 0.22, flesh(p, 0.85));
    for (const s of [-1, 1]) limb(p, s * w * 0.1, -h * 0.78, s * w * 0.5, -h * 0.9, s * w * 0.42, -h, w * 0.08, w * 0.03, flesh(p, 1.1));
    pod(p, 0, -h * 0.56, w * 0.82, h * 0.4, p.accent);
    veins(p, w * 0.5, h * 0.5, 'rgba(60,30,30,0.5)');
  },
  farm: (p, w, h, i) => {
    // An open growth chamber: a stretched membrane over ribs, buds inside.
    const { ctx } = p;
    const s = i % 2 ? 1 : -1;
    podPath(p, 0, 0, w * 1.02, h);
    fs(p, 'rgba(196,222,150,0.45)');
    for (const [x, y, r] of [[-0.2, 0.22, 0.14], [0.16, 0.3, 0.16], [-0.04, 0.54, 0.15], [0.2, 0.62, 0.1]] as const) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(0, -h * y * 0.6, s * x * w, -h * y);
      ctx.stroke();
      disc(p, s * x * w, -h * y, w * r, p.accent);
    }
    ctx.save();
    ctx.strokeStyle = flesh(p, 1.15);
    ctx.lineWidth = Math.max(ctx.lineWidth * 1.4, w * 0.06);
    ctx.beginPath();
    for (const f of [-0.46, 0.46]) { ctx.moveTo(f * w * 0.7, 0); ctx.quadraticCurveTo(f * w * 1.25, -h * 0.55, 0, -h * 0.99); }
    ctx.stroke();
    ctx.restore();
  },
  ranch: (p, w, h) => {
    // A breeding belly: a heavy sac between ribs with a birth mouth.
    pod(p, 0, 0, w * 1.02, h * 0.92, flesh(p, 1.02));
    const { ctx } = p;
    ctx.save();
    ctx.strokeStyle = p.light;
    ctx.lineWidth = Math.max(ctx.lineWidth * 1.3, w * 0.07);
    ctx.beginPath();
    for (const f of [-0.34, 0, 0.34]) { ctx.moveTo(f * w * 0.5, -h * 0.04); ctx.quadraticCurveTo(f * w * 1.7, -h * 0.5, f * w * 0.5, -h * 0.98); }
    ctx.stroke();
    ctx.restore();
    oval(p, 0, -h * 0.24, w * 0.2, h * 0.13, p.accent);
  },
  pump: (p, w, h, i) => {
    // A swallowing trunk: bulges travel up to an open siphon.
    const s = i % 2 ? 1 : -1;
    for (const [f, r] of [[0.14, 0.4], [0.4, 0.31], [0.63, 0.25]] as const) oval(p, s * w * 0.1 * Math.sin(f * 6), -h * f, w * r, h * 0.17, f === 0.4 ? trimOf(p.mark) : flesh(p, 0.9 + f * 0.4));
    limb(p, 0, -h * 0.72, s * w * 0.04, -h * 0.98, s * w * 0.4, -h * 0.94, w * 0.3, w * 0.34, flesh(p, 1.15));
    oval(p, s * w * 0.42, -h * 0.94, w * 0.08, w * 0.17, p.accent);
  },
  tank: (p, w, h) => {
    // A full bladder hanging in a cradle of two arms.
    for (const s of [-1, 1]) limb(p, s * w * 0.32, 0, s * w * 0.62, -h * 0.5, s * w * 0.18, -h * 0.98, w * 0.16, w * 0.08, flesh(p, 0.8));
    pod(p, 0, -h * 0.1, w * 0.86, h * 0.78, trimOf(p.mark));
    veins(p, w * 0.8, h * 0.8, p.accent);
    p.ctx.fillStyle = 'rgba(255,255,255,0.35)';
    p.ctx.beginPath();
    p.ctx.ellipse(-w * 0.16, -h * 0.58, w * 0.07, h * 0.12, 0.4, 0, Math.PI * 2);
    p.ctx.fill();
  },
  solar: (p, w, h, i) => {
    // Broad light-drinking leaves on a stem.
    limb(p, 0, 0, w * 0.1, -h * 0.4, 0, -h * 0.8, w * 0.14, w * 0.06, flesh(p, 0.8));
    const { ctx } = p;
    const leaf = (a: number, y: number, l: number, fill: string) => {
      ctx.save();
      ctx.translate(0, -h * y);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-l * 0.42, -l * 0.35, -l * 0.3, -l * 0.95, 0, -l);
      ctx.bezierCurveTo(l * 0.3, -l * 0.95, l * 0.42, -l * 0.35, 0, 0);
      fs(p, fill);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -l * 0.9);
      ctx.stroke();
      ctx.restore();
    };
    const s = i % 2 ? 1 : -1;
    leaf(s * 1.25, 0.36, w * 0.62, 'rgba(52,96,72,0.96)');
    leaf(-s * 1.15, 0.5, w * 0.62, 'rgba(58,108,78,0.96)');
    leaf(s * 0.5, 0.64, h * 0.42, p.accent);
    leaf(-s * 0.42, 0.68, h * 0.36, 'rgba(66,118,84,0.96)');
  },
  geothermal: (p, w, h) => {
    // A heat gland: a vent polyp with a glowing throat.
    const { ctx } = p;
    const b = w * 0.5;
    ctx.beginPath();
    ctx.moveTo(-b, 0);
    ctx.bezierCurveTo(-b * 0.5, -h * 0.2, -b * 0.85, -h * 0.6, -b * 0.5, -h * 0.9);
    ctx.quadraticCurveTo(-b * 0.25, -h * 0.8, 0, -h * 0.94);
    ctx.quadraticCurveTo(b * 0.25, -h * 0.8, b * 0.5, -h * 0.9);
    ctx.bezierCurveTo(b * 0.85, -h * 0.6, b * 0.5, -h * 0.2, b, 0);
    ctx.closePath();
    fs(p, flesh(p, 1.02));
    oval(p, 0, -h * 0.42, w * 0.2, h * 0.17, 'rgba(255,150,60,0.95)');
    oval(p, 0, -h * 0.42, w * 0.09, h * 0.08, p.accent);
    for (const s of [-1, 1]) disc(p, s * w * 0.32, -h * 0.12, w * 0.12, p.accent);
    if (!p.sealed) {
      ctx.fillStyle = 'rgba(232,214,196,0.4)';
      ctx.beginPath();
      ctx.arc(0, -h * 1.02, w * 0.17, 0, Math.PI * 2);
      ctx.arc(-w * 0.15, -h * 1.12, w * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  battery: (p, w, h, i) => {
    // Energy sacs strung on a vein.
    limb(p, 0, 0, w * 0.12, -h * 0.5, 0, -h * 0.94, w * 0.16, w * 0.06, flesh(p, 0.75));
    const s = i % 2 ? 1 : -1;
    for (const [x, y, r] of [[-0.24, 0.2, 0.25], [0.24, 0.36, 0.24], [-0.2, 0.6, 0.21], [0.12, 0.82, 0.18]] as const) {
      disc(p, s * x * w, -h * y, w * r, p.accent);
      p.ctx.fillStyle = 'rgba(255,255,225,0.6)';
      p.ctx.beginPath();
      p.ctx.arc(s * x * w - w * 0.05, -h * y - w * 0.05, w * r * 0.4, 0, Math.PI * 2);
      p.ctx.fill();
    }
  },
  mine: (p, w, h, i) => {
    // A digging limb arched over its burrow, biting down, with a gut that takes the ore.
    const s = i % 2 ? 1 : -1;
    pod(p, -s * w * 0.26, 0, w * 0.5, h * 0.42, flesh(p, 0.9));
    limb(p, -s * w * 0.28, -h * 0.26, -s * w * 0.3, -h * 1.12, s * w * 0.14, -h * 0.84, w * 0.3, w * 0.22, flesh(p, 1.1));
    limb(p, s * w * 0.12, -h * 0.86, s * w * 0.52, -h * 0.66, s * w * 0.28, 0, w * 0.24, w * 0.03, p.light);
    disc(p, s * w * 0.12, -h * 0.85, w * 0.14, p.accent);
    pore(p, -s * w * 0.26, -h * 0.2, w * 0.1, true);
  },
  refinery: (p, w, h, i) => {
    // A stomach with a coiled gut and breathing chimneys.
    const s = i % 2 ? 1 : -1;
    limb(p, s * w * 0.22, -h * 0.4, s * w * 0.1, -h * 0.7, s * w * 0.3, -h, w * 0.18, w * 0.12, flesh(p, 1.15));
    limb(p, -s * w * 0.08, -h * 0.5, -s * w * 0.2, -h * 0.68, -s * w * 0.12, -h * 0.84, w * 0.15, w * 0.1, flesh(p, 1.15));
    pod(p, 0, 0, w * 0.98, h * 0.66, flesh(p, 0.95));
    const { ctx } = p;
    ctx.save();
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = Math.max(ctx.lineWidth * 1.5, w * 0.1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.24, -h * 0.12);
    ctx.bezierCurveTo(w * 0.5, -h * 0.1, w * 0.36, -h * 0.34, 0, -h * 0.28);
    ctx.bezierCurveTo(-w * 0.4, -h * 0.24, -w * 0.3, -h * 0.48, w * 0.12, -h * 0.46);
    ctx.stroke();
    ctx.restore();
  },
  workshop: (p, w, h) => {
    // A shaping gland: a tissue vat held by a ring of claws.
    pod(p, 0, 0, w * 0.74, h * 0.62, p.accent);
    for (const s of [-1, 1]) {
      limb(p, s * w * 0.36, 0, s * w * 0.72, -h * 0.62, s * w * 0.12, -h * 0.98, w * 0.2, w * 0.05, flesh(p, 1.08));
      limb(p, s * w * 0.4, -h * 0.02, s * w * 0.5, -h * 0.3, s * w * 0.18, -h * 0.44, w * 0.14, w * 0.04, flesh(p, 0.85));
    }
  },
  launchpad: (p, w, h) => {
    // A seed capsule on opened petals.
    const { ctx } = p;
    for (const s of [-1, 1]) for (const l of [1, 0.6]) limb(p, 0, 0, s * w * 0.5 * l, -h * 0.05, s * w * 0.48 * l, -h * 0.44 * (1.3 - l), w * 0.2, w * 0.04, flesh(p, 0.7 + l * 0.35));
    ctx.beginPath();
    ctx.moveTo(-w * 0.1, -h * 0.08);
    ctx.bezierCurveTo(-w * 0.4, -h * 0.4, -w * 0.24, -h * 0.8, 0, -h);
    ctx.bezierCurveTo(w * 0.24, -h * 0.8, w * 0.4, -h * 0.4, w * 0.1, -h * 0.08);
    ctx.closePath();
    fs(p, flesh(p, 1.3));
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.98);
    ctx.bezierCurveTo(-w * 0.18, -h * 0.7, w * 0.18, -h * 0.4, 0, -h * 0.1);
    ctx.strokeStyle = p.accent;
    ctx.stroke();
    ctx.strokeStyle = edgeOf(p);
  },
  biolab: (p, w, h) => {
    // An analysing bell: a clear mantle with tasting tendrils.
    const { ctx } = p;
    for (const f of [-0.34, -0.12, 0.12, 0.34]) limb(p, f * w, -h * 0.5, f * w * 1.5, -h * 0.24, f * w * 1.1, 0, w * 0.1, w * 0.05, flesh(p, 0.9));
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -h * 0.42);
    ctx.bezierCurveTo(-w * 0.52, -h * 1.12, w * 0.52, -h * 1.12, w * 0.5, -h * 0.42);
    ctx.quadraticCurveTo(w * 0.25, -h * 0.56, 0, -h * 0.42);
    ctx.quadraticCurveTo(-w * 0.25, -h * 0.56, -w * 0.5, -h * 0.42);
    fs(p, 'rgba(190,226,196,0.72)');
    disc(p, 0, -h * 0.68, w * 0.17, p.accent);
  },
  techlab: (p, w, h, i) => {
    // A nerve tree: branching feelers with sensing tips.
    const s = i % 2 ? 1 : -1;
    pod(p, 0, 0, w * 0.66, h * 0.34, flesh(p, 0.9));
    limb(p, 0, -h * 0.26, s * w * 0.1, -h * 0.5, 0, -h * 0.68, w * 0.2, w * 0.1, flesh(p, 1.05));
    for (const [x, y] of [[-0.44, 0.78], [-0.18, 0.96], [0.14, 0.9], [0.42, 0.74]] as const) {
      limb(p, 0, -h * 0.6, s * x * w * 0.4, -h * 0.72, s * x * w, -h * y, w * 0.1, w * 0.04, flesh(p, 1.05));
      disc(p, s * x * w, -h * y, w * 0.09, p.accent);
    }
  },
  observatory: (p, w, h, i) => {
    // A ribbed chitin hood and a dark aperture, aimed on a tendon cradle.
    const { ctx } = p;
    const dir = i % 2 ? -1 : 1;
    pod(p, 0, 0, w * 0.91, h * 0.52, flesh(p, 0.91));
    limb(p, -dir * w * 0.24, -h * 0.08, -dir * w * 0.32, -h * 0.49,
      dir * w * 0.04, -h * 0.72, w * 0.36, w * 0.2, flesh(p, 1.04));
    ctx.save();
    ctx.translate(dir * w * 0.01, -h * 0.64);
    ctx.rotate(-dir * 0.4);
    const r = Math.min(w * 0.34, h * 0.26);
    if (p.base === 'silicon' || p.base === 'carbonSilicon') {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3;
        const x = Math.cos(a) * r * 1.32;
        const y = Math.sin(a) * r * 1.12;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      fs(p, flesh(p, 1.2));
    } else oval(p, 0, 0, r * 1.34, r * 1.08, flesh(p, 1.18));
    oval(p, dir * r * 0.13, 0, r * 0.86, r * 0.69, '#263235');
    if (p.detail) {
      ctx.strokeStyle = p.off ? '#465155' : GLAZING[p.base].light;
      ctx.lineWidth = Math.max(0.4, ctx.lineWidth * 0.61);
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        ctx.moveTo(dir * r * 0.13 + Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.56);
        ctx.quadraticCurveTo(Math.cos(a + 0.5) * r * 0.39, Math.sin(a + 0.5) * r * 0.39,
          dir * r * 0.13 + Math.cos(a + 0.88) * r * 0.24, Math.sin(a + 0.88) * r * 0.24);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
  storage: (p, w, h, i) => {
    // A comb of sealed cells, growing in rows.
    const r = w * 0.255;
    const { ctx } = p;
    const rows = Math.max(2, Math.min(p.detail ? 5 : 3, Math.round(h / (r * 1.62))));
    const q = h / rows;
    for (let y = 0; y < rows; y++)
      for (const x of (y + i) % 2 ? [0] : [-1, 1]) {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          const px = x * r * 0.95 + Math.cos(a) * r * 1.12;
          const py = -q * (y + 0.5) + Math.sin(a) * q * 0.66;
          if (p.base === 'silicon' || p.base === 'carbonSilicon') { if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
          else if (k === 0) ctx.ellipse(x * r * 0.95, -q * (y + 0.5), r * 1.05, q * 0.62, 0, 0, Math.PI * 2);
        }
        ctx.closePath();
        fs(p, flesh(p, 0.95 + (y % 2) * 0.15));
        oval(p, x * r * 0.95, -q * (y + 0.5), r * 0.55, q * 0.3, p.accent);
      }
  },
  pylon: (p, w, h) => limb(p, 0, 0, w * 0.2, -h * 0.5, 0, -h, w * 0.16, w * 0.05, flesh(p)),
};

/** One module volume (`w` x `h` px, root at the origin). */
export function drawUnit(p: Pen, organic: boolean, type: BuildingType, w: number, h: number, i: number): void {
  const { ctx } = p;
  ctx.save();
  ctx.strokeStyle = edgeOf(p);
  if ((p.slotPx ?? 40) >= 36) ctx.lineWidth *= 0.74;
  (organic ? ORGANIC : MECH)[type](p, w, h, i);
  ctx.restore();
}

/** The roof motif of a people, standing at the origin, about `s` px high. Shared grammar, two workmanships. */
export function drawCap(p: Pen, organic: boolean, s: number): void {
  const { ctx } = p;
  const n = p.mark.prongs;
  const fill = p.light;
  switch (p.mark.cap) {
    case 'dome':
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, 0);
      if (organic) ctx.bezierCurveTo(-s * 0.95, -s * 0.9, s * 0.95, -s * 0.9, s * 0.7, 0);
      else ctx.arc(0, 0, s * 0.7, Math.PI, 0);
      ctx.closePath();
      fs(p, fill);
      break;
    case 'spire':
      if (organic) limb(p, 0, 0, s * 0.3, -s * 0.7, -s * 0.12, -s * 1.5, s * 0.42, s * 0.04, fill);
      else {
        ctx.beginPath();
        ctx.moveTo(-s * 0.24, 0);
        ctx.lineTo(0, -s * 1.5);
        ctx.lineTo(s * 0.24, 0);
        ctx.closePath();
        fs(p, fill);
      }
      break;
    case 'crest':
      // A row of blades from low to high, like the head crest.
      for (let k = 0; k < n + 1; k++) {
        const x = (k / n - 0.5) * s * 1.5;
        const t = s * (0.5 + 0.6 * Math.sin(((k + 0.7) / (n + 1)) * Math.PI));
        if (organic) limb(p, x, 0, x - s * 0.05, -t * 0.6, x + s * 0.28, -t, s * 0.26, s * 0.04, fill);
        else {
          ctx.beginPath();
          ctx.moveTo(x - s * 0.13, 0);
          ctx.lineTo(x + s * 0.2, -t);
          ctx.lineTo(x + s * 0.13, 0);
          ctx.closePath();
          fs(p, fill);
        }
      }
      break;
    case 'horns':
      for (const d of [-1, 1])
        if (organic) limb(p, d * s * 0.2, 0, d * s * 0.95, -s * 0.5, d * s * 0.34, -s * 1.25, s * 0.32, s * 0.05, fill);
        else line(p, [[d * s * 0.2, 0], [d * s * 0.75, -s * 0.5], [d * s * 0.45, -s * 1.2]], s * 0.15, fill);
      break;
    case 'crown':
      for (let k = 0; k <= n; k++) {
        const a = -Math.PI / 2 + (k / n - 0.5) * 2.1;
        const x = Math.cos(a) * s;
        const y = Math.sin(a) * s;
        if (organic) limb(p, 0, 0, x * 0.7, y * 0.3, x, y, s * 0.2, s * 0.06, fill);
        else line(p, [[0, 0], [x, y]], s * 0.09, fill);
        disc(p, x, y, s * 0.13, p.accent);
      }
      break;
    case 'sail':
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, 0);
      ctx.lineTo(-s * 0.05, -s * 1.4);
      if (organic) ctx.bezierCurveTo(s * 0.5, -s * 1.25, s * 1.1, -s * 0.6, s * 1.05, -s * 0.12);
      else ctx.lineTo(s * 1.05, -s * 0.25);
      ctx.lineTo(s * 0.1, 0);
      ctx.closePath();
      fs(p, fill);
      if (p.detail) {
        ctx.beginPath();
        for (let k = 1; k < n; k++) { ctx.moveTo(-s * 0.05, -s * 1.4); ctx.lineTo(s * 0.1 + (s * 0.95 * k) / n, -s * 0.1); }
        ctx.stroke();
      }
      break;
  }
}

/** What carries the deck: `hw` half width, `d` deck height, `u` slot px; draws outside and under the deck only. */
export function drawSupports(p: Pen, organic: boolean, hw: number, d: number, u: number, width: number): void {
  const n = p.mark.prongs * width;
  const fill = organic ? flesh(p, 0.72) : tone(p, 0.75);
  const { ctx } = p;
  switch (p.mark.support) {
    case 'plinth':
      if (organic) {
        ctx.beginPath();
        ctx.moveTo(-hw * 1.02 - u * 0.05, 0);
        ctx.quadraticCurveTo(-hw - u * 0.03, -d * 0.6, -hw * 0.92, -d * 0.55);
        ctx.lineTo(hw * 0.92, -d * 0.55);
        ctx.quadraticCurveTo(hw + u * 0.03, -d * 0.6, hw * 1.02 + u * 0.05, 0);
        ctx.closePath();
        fs(p, fill);
      } else for (const [f, h] of [[1, 0.26], [0.7, 0.5]] as const) {
        ctx.beginPath();
        ctx.rect(-hw - u * 0.055 * f, -d * h, 2 * hw + u * 0.11 * f, d * h);
        fs(p, fill);
      }
      break;
    case 'legs':
      for (let k = 0; k <= n; k++) {
        const x = -hw * 0.94 + (k * 2 * hw * 0.94) / n;
        const o = Math.sign(k / n - 0.5) * u * 0.04;
        if (organic) limb(p, x, -d * 0.6, x + o * 1.8, -d * 0.45, x + o * 0.9, 0, u * 0.045, u * 0.02, fill);
        else {
          line(p, [[x, -d * 0.6], [x + o, 0]], u * 0.022, p.light);
          ctx.beginPath();
          ctx.rect(x + o - u * 0.025, -u * 0.012, u * 0.05, u * 0.014);
          fs(p, fill);
        }
      }
      break;
    case 'roots':
      for (const s of [-1, 1])
        for (let k = 0; k < p.mark.prongs; k++) {
          const x = s * (hw - k * u * 0.05);
          if (organic) limb(p, x - s * u * 0.05, -d * (0.75 - k * 0.1), x + s * u * 0.045, -d * 0.6, x + s * u * (0.06 - k * 0.012), 0, u * 0.05, u * 0.012, fill);
          else line(p, [[x - s * u * 0.04, -d * (0.95 - k * 0.12)], [x + s * u * (0.06 - k * 0.012), 0]], u * 0.014, p.light);
        }
      break;
    case 'skirt':
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * hw * 0.9, -d * 0.98);
        if (organic) ctx.bezierCurveTo(s * (hw + u * 0.02), -d * 0.9, s * (hw - u * 0.01), -d * 0.2, s * (hw + u * 0.065), 0);
        else ctx.lineTo(s * (hw + u * 0.06), 0);
        ctx.lineTo(s * hw * 0.9, 0);
        ctx.closePath();
        fs(p, fill);
      }
      break;
  }
}

/** The core behind the modules: one stem per people's plan, higher as the complex fills, ending in the roof motif. */
export function drawCore(p: Pen, organic: boolean, x: number, w: number, h: number): void {
  if (organic) limb(p, x - w * 0.1, -h * 0.32, x + w * (vary(p.mark.seed, 3) - 0.5) * 0.9, -h * 0.55, x, -h, w * 1.1, w * 0.5, flesh(p, 0.82));
  else {
    block(p, x, 0, w, h * 0.62, tone(p, 0.85));
    block(p, x, -h * 0.6, w * 0.62, h * 0.4, tone(p, 1));
  }
  p.ctx.save();
  p.ctx.translate(x, -h);
  drawCap(p, organic, w * 0.82);
  p.ctx.restore();
}

/** A power stalk of a grown colony (root at the origin, `h` high): the counterpart of the lattice pylon. */
export function drawStalk(ctx: Ctx, w: number, h: number, color: string): void {
  const p: Pen = { ctx, base: 'carbon', mark: readMark(PLAIN_MARK), tone: [134, 112, 90], accent: color, light: '#cbbfa6', sealed: false, detail: false, seed: 0 };
  for (const s of [-1, 1]) limb(p, 0, -h * 0.1, s * w * 0.3, -h * 0.12, s * w * 0.42, 0, w * 0.16, w * 0.05, flesh(p, 0.85));
  limb(p, 0, -h * 0.03, w * 0.3, -h * 0.5, 0, -h * 0.92, w * 0.26, w * 0.1, flesh(p));
  for (const s of [-1, 1]) {
    limb(p, 0, -h * 0.74, s * w * 0.36, -h * 0.92, s * w * 0.5, -h * 0.72, w * 0.12, w * 0.05, flesh(p, 1.1));
    disc(p, s * w * 0.5, -h * 0.7, w * 0.11, color);
  }
  disc(p, 0, -h * 0.94, w * 0.14, color);
}
/**
 * The bed of a colony that came from elsewhere: a pale ready-made sheet between building and native soil, pinned at both
 * ends. Its builders keep their own look; the world keeps its own growth.
 */
export function drawBed(p: Pen, organic: boolean, hw: number, u: number): void {
  const { ctx } = p;
  const b = hw + u * 0.075;
  const t = u * 0.034;
  const fill = css(shade([226, 222, 210], organic ? 0.92 : 1));
  ctx.beginPath();
  if (organic) {
    ctx.moveTo(-b, 0);
    ctx.quadraticCurveTo(-b, -t * 1.6, -b + t * 2, -t);
    ctx.lineTo(b - t * 2, -t);
    ctx.quadraticCurveTo(b, -t * 1.6, b, 0);
  } else {
    ctx.moveTo(-b, 0);
    ctx.lineTo(-b + t, -t);
    ctx.lineTo(b - t, -t);
    ctx.lineTo(b, 0);
  }
  ctx.closePath();
  fs(p, fill);
  for (const s of [-1, 1]) line(p, [[s * (b - t * 1.6), -t * 2.4], [s * (b - t * 1.6), 0]], u * 0.014, p.accent);
  ctx.fillStyle = 'rgba(30,30,34,0.75)';
  const n = Math.round((2 * hw) / (u * 0.09));
  for (let k = 0; k < n; k += 2) ctx.fillRect(-hw + (k * 2 * hw) / n, -t * 0.55, (hw * 2) / n, t * 0.32);
}
/** Closed bud or bare socket: a free place on the deck. */
export function drawFree(p: Pen, organic: boolean, x: number, w: number, u: number): void {
  if (organic) {
    p.ctx.beginPath();
    p.ctx.moveTo(x - w * 0.24, 0);
    p.ctx.quadraticCurveTo(x, -u * 0.06, x + w * 0.24, 0);
    fs(p, flesh(p, 0.7));
  } else {
    p.ctx.beginPath();
    p.ctx.rect(x - w * 0.34, -u * 0.014, w * 0.68, u * 0.016);
    fs(p, tone(p, 0.6));
  }
}
/** A span between two slots of a wide complex: truss bridge or vessel arch, behind the modules. */
export function drawSpan(p: Pen, organic: boolean, x0: number, x1: number, h: number, u: number): void {
  if (organic) {
    limb(p, x0, -u * 0.08, (x0 + x1) / 2, -h * 1.9, x1, -u * 0.08, u * 0.05, u * 0.05, trimOf(p.mark));
    return;
  }
  const n = 4;
  line(p, [[x0, -h * 0.72], [x1, -h * 0.72]], u * 0.014, p.light);
  line(p, [[x0, -h], [x1, -h]], u * 0.014, p.light);
  line(p, Array.from({ length: n * 2 + 1 }, (_, k): [number, number] => [x0 + ((x1 - x0) * k) / (n * 2), k % 2 ? -h : -h * 0.72]), u * 0.008, p.light);
  for (const x of [x0, x1]) line(p, [[x, 0], [x, -h]], u * 0.02, p.light);
}
