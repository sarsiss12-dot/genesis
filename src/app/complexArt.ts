/**
 * KOMPLEKS-1: one wide, low building per macro complex (presentation only).
 *
 * The drawn width comes from the real footprint (76 % of its 1-3 slots), so two complexes never
 * overlap and a wider one is really wider. The parts, from the ground up:
 *  - the supports of the builders' people down to the real ground line (piles on the seabed),
 *  - one continuous gallery over the whole width with five module bays per slot (lit: working,
 *    grey: switched off, dark: free place), shaped by the base element and the architecture family,
 *  - KOMPLEKS-3: on it one real volume per module (moduleArt.ts): equal modules stand together as a bank that
 *    grows with every module, in front of it the function's hall (machines) or a common mantle (grown), behind it
 *    the people's massing and core with its roof motif.
 * Deterministic from the stored seed. Finished forms are blitted from a small sprite cache whose
 * size steps are coarse, so a zoom gesture does not redraw every form each frame.
 * Local frame: origin at the ground centre, +x along the surface, -y up; `u` is one slot in px.
 */
import { FIT_IDS, type ArchStyle, type BuildingType, type ComplexFamily, type FitId } from '../sim/types';
import { readMark } from '../sim/raceMark';
import { ART_FAMILY, ART_VERSION, BASE_TONE, css, GLAZING, mix, outerEdge, shade, vary, type ArtBase } from './baseArt';
import { drawFits, FIT_PX } from './fitArt';
import { block, drawBed, drawCore, drawFree, drawSpan, drawSupports, drawUnit, edgeOf, INK, line, PLAIN_MARK, planUnits, skinLines, tone, trimOf, type Pen, type Unit } from './moduleArt';

/** Share of its footprint a complex is drawn over. */
/** Short names of equipment in the keys of sprites. */
const FIT_NO: ReadonlyMap<FitId, string> = new Map(FIT_IDS.map((f, i) => [f, i.toString(36)]));
export const COMPLEX_FILL = 0.76;
/** Gallery height and the highest crown, in slots. */
const DECK_H = 0.15;
export const COMPLEX_TOP = 0.62;
const BAYS = 5;

export interface ComplexArt {
  style: ArchStyle;
  base: ArtBase;
  /** Built of machines (default) or grown. */
  craft?: 'organic' | undefined;
  /** The builders' race mark (raceMark.ts). */
  mark?: number | undefined;
  /** The builders' chemistry is not this world's: it stands on a brought bed. */
  foreign?: boolean | undefined;
  family: ComplexFamily;
  /** Slots. */
  width: number;
  /** Finished modules in place order. */
  modules: readonly { type: BuildingType; off?: boolean; fits?: readonly FitId[] }[];
  seed: number;
  sealed: boolean;
  damage: number;
  color: (t: BuildingType) => string;
  /** One colour for everything (placement ghost). */
  tint?: string;
}
const FAMILY_FORM: Record<ComplexFamily, BuildingType> = { life: 'housing', food: 'farm', energy: 'battery', mine: 'mine', industry: 'refinery', science: 'biolab', logistics: 'storage' };
/** Living material of a base element (what machines are made of is BASE_TONE). */
const GROWN_TONE: Record<ArtBase, string> = { carbon: '#7c6a58', silicon: '#6f768c', boron: '#a38b6b', carbonSilicon: '#667576' };

/** Outline of the gallery: the base element decides the roof line, the family its ends. */
function deckPath(ctx: CanvasRenderingContext2D, a: Pick<ComplexArt, 'style' | 'base' | 'width'>, u: number, hw: number): void {
  const h = u * DECK_H;
  const fam = ART_FAMILY[a.style];
  const seg = (2 * hw) / a.width;
  const end = h * (fam === 'C' ? 1.1 : fam === 'B' ? 0.35 : 0.8);
  ctx.beginPath();
  ctx.moveTo(-hw, 0);
  switch (a.base) {
    case 'carbon':
      ctx.quadraticCurveTo(-hw - end * 0.35, -h * 0.9, -hw + end, -h);
      for (let k = 0; k < a.width; k++) {
        const x0 = k === 0 ? -hw + end : -hw + k * seg;
        const x1 = k === a.width - 1 ? hw - end : -hw + (k + 1) * seg;
        ctx.quadraticCurveTo((x0 + x1) / 2, -h * 1.3, x1, -h);
      }
      ctx.quadraticCurveTo(hw + end * 0.35, -h * 0.9, hw, 0);
      break;
    case 'silicon':
      ctx.lineTo(-hw - end * 0.15, -h * 0.55);
      ctx.lineTo(-hw + end, -h * 1.08);
      for (let k = 1; k < a.width; k++) {
        const x = -hw + k * seg;
        ctx.lineTo(x - h * 0.5, -h * 1.08);
        ctx.lineTo(x, -h * 0.82);
        ctx.lineTo(x + h * 0.5, -h * 1.08);
      }
      ctx.lineTo(hw - end, -h * 1.08);
      ctx.lineTo(hw + end * 0.15, -h * 0.55);
      ctx.lineTo(hw, 0);
      break;
    case 'boron': {
      const n = a.width * 3;
      ctx.lineTo(-hw, -h * 0.72);
      for (let k = 0; k < n; k++) ctx.quadraticCurveTo(-hw + ((k + 0.5) * 2 * hw) / n, -h * 1.42, -hw + ((k + 1) * 2 * hw) / n, -h * 0.72);
      ctx.lineTo(hw, 0);
      break;
    }
    case 'carbonSilicon':
      ctx.quadraticCurveTo(-hw - end * 0.35, -h * 0.9, -hw + end, -h);
      for (let k = 1; k < a.width; k++) {
        const x = -hw + k * seg;
        ctx.quadraticCurveTo(x - seg * 0.5, -h * 1.25, x - h * 0.3, -h);
        ctx.lineTo(x + h * 0.3, -h * 1.12);
      }
      ctx.lineTo(hw - end, -h * 1.12);
      ctx.lineTo(hw + end * 0.15, -h * 0.5);
      ctx.lineTo(hw, 0);
      break;
  }
  ctx.closePath();
}

/** Outline of a grown gallery: a root body of swellings, no straight run (one per place, broader ones on wide complexes). */
function mantlePath(ctx: CanvasRenderingContext2D, base: ArtBase, x0: number, x1: number, h: number, n: number): void {
  const q = (x1 - x0) / n;
  ctx.beginPath();
  ctx.moveTo(x0, 0);
  if (base === 'silicon') {
    ctx.lineTo(x0 - h * 0.12, -h * 0.5);
    for (let k = 0; k < n; k++) {
      ctx.lineTo(x0 + (k + 0.3) * q, -h * 1.12);
      ctx.lineTo(x0 + (k + 0.72) * q, -h * (k % 2 ? 0.96 : 1.04));
      if (k < n - 1) ctx.lineTo(x0 + (k + 1) * q, -h * 0.74);
    }
    ctx.lineTo(x1 + h * 0.12, -h * 0.5);
  } else {
    // Boron: many small porous lobes; carbon: broad ones; the hybrid breaks every other lobe into a facet.
    const m = base === 'boron' ? n * 2 : n;
    const w = (x1 - x0) / m;
    ctx.quadraticCurveTo(x0 - h * 0.3, -h * 0.45, x0, -h * 0.74);
    for (let k = 0; k < m; k++) {
      const a = x0 + k * w;
      if (base === 'carbonSilicon' && k % 2) {
        ctx.lineTo(a + w * 0.35, -h * 1.12);
        ctx.lineTo(a + w, -h * 0.74);
      } else ctx.bezierCurveTo(a + w * 0.1, -h * 1.22, a + w * 0.9, -h * 1.22, a + w, -h * 0.74);
    }
    ctx.quadraticCurveTo(x1 + h * 0.3, -h * 0.45, x1, 0);
  }
  ctx.lineTo(x1, 0);
  ctx.closePath();
}

/** Centre x of a module place (0 … width*5-1). */
export function bayX(width: number, u: number, k: number): number {
  const seg = u * COMPLEX_FILL;
  return -((width * seg) / 2) + (Math.floor(k / BAYS) + ((k % BAYS) + 0.75) / (BAYS + 0.5)) * seg;
}

/** The gallery stands on legs with some peoples: its lift, in gallery heights. */
const liftOf = (mark: number) => (readMark(mark).support === 'legs' ? 0.3 : 0);
/** Move into the gallery's own frame (it keeps its height, less the lift). */
function onDeck(ctx: CanvasRenderingContext2D, a: Pick<ComplexArt, 'mark'>, u: number): void {
  const l = liftOf(a.mark ?? PLAIN_MARK);
  ctx.translate(0, -l * u * DECK_H);
  ctx.scale(1, 1 - l * 0.6);
}

/** The massing behind the modules: what the people's body plan makes of a building. */
function drawMass(p: Pen, organic: boolean, hw: number, u: number, share: number, fill: string): void {
  const { ctx, mark } = p;
  const y = -u * DECK_H * 0.7;
  const dir = mark.seed % 2 ? -1 : 1;
  const k = (mark.rise === 'tall' ? 1.25 : mark.rise === 'low' ? 0.8 : 1) * u * (0.55 + 0.45 * share);
  ctx.beginPath();
  if (mark.layout === 'radial') {
    ctx.moveTo(-hw * 0.96, y);
    if (organic) ctx.bezierCurveTo(-hw * 0.7, y - k * 0.3, hw * 0.7, y - k * 0.3, hw * 0.96, y);
    else {
      const n = 3 + mark.prongs;
      for (let q = 1; q < n; q++) ctx.lineTo(-Math.cos((q / n) * Math.PI) * hw * 0.92, y - Math.sin((q / n) * Math.PI) * k * 0.23);
      ctx.lineTo(hw * 0.96, y);
    }
  } else if (mark.layout === 'offset') {
    ctx.moveTo(-dir * hw * 0.95, y);
    const n = 2 + (mark.prongs % 3);
    if (organic) ctx.bezierCurveTo(-dir * hw * 0.2, y - k * 0.02, dir * hw * 0.35, y - k * 0.3, dir * hw * 0.96, y - k * 0.25);
    else for (let q = 0; q <= n; q++) {
      const x0 = -hw * 0.95 + (2 * hw * 0.95 * q) / (n + 1);
      ctx.lineTo(dir * x0, y - k * 0.24 * ((q + 0.4) / (n + 0.4)));
      ctx.lineTo(dir * (x0 + (2 * hw * 0.95) / (n + 1)), y - k * 0.24 * ((q + 0.4) / (n + 0.4)));
    }
    ctx.lineTo(dir * hw * 0.96, y);
  } else if (mark.layout === 'chain') {
    // Equal rings in a row, like body segments.
    const n = Math.max(3, Math.round((hw * 2) / (u * 0.19)));
    const w = (2 * hw * 0.98) / n;
    ctx.moveTo(-hw * 0.98, y);
    for (let q = 0; q < n; q++) {
      const x = -hw * 0.98 + q * w;
      if (organic) ctx.bezierCurveTo(x, y - k * 0.2, x + w, y - k * 0.2, x + w, y - k * 0.01);
      else {
        ctx.lineTo(x + w * 0.12, y - k * 0.12);
        ctx.lineTo(x + w * 0.88, y - k * 0.12);
        ctx.lineTo(x + w, y - k * 0.01);
      }
    }
    ctx.lineTo(hw * 0.98, y);
  } else {
    ctx.moveTo(-hw * 0.62, y);
    if (organic) {
      ctx.bezierCurveTo(-hw * 0.4, y - k * 0.05, -hw * 0.42, y - k * 0.3, 0, y - k * 0.3);
      ctx.bezierCurveTo(hw * 0.42, y - k * 0.3, hw * 0.4, y - k * 0.05, hw * 0.62, y);
    } else {
      ctx.lineTo(-hw * 0.5, y - k * 0.13);
      ctx.lineTo(-hw * 0.28, y - k * 0.13);
      ctx.lineTo(-hw * 0.22, y - k * 0.26);
      ctx.lineTo(hw * 0.22, y - k * 0.26);
      ctx.lineTo(hw * 0.28, y - k * 0.13);
      ctx.lineTo(hw * 0.5, y - k * 0.13);
      ctx.lineTo(hw * 0.62, y);
    }
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

/** Draw a finished complex in the local frame (`u`: slot width in the current units, `px`: in device pixels). */
export function drawComplexForm(ctx: CanvasRenderingContext2D, a: ComplexArt, u: number, px = u): void {
  const hw = (a.width * u * COMPLEX_FILL) / 2;
  const seg = (2 * hw) / a.width;
  const fam = ART_FAMILY[a.style];
  const code = a.mark ?? PLAIN_MARK;
  const mark = readMark(code);
  const organic = a.craft === 'organic';
  const material = organic ? GROWN_TONE[a.base] : BASE_TONE[a.base];
  const units = planUnits(a.width, a.modules, code, COMPLEX_FILL);
  const col = (t: BuildingType) => a.tint ?? a.color(t);
  const lw = ctx.lineWidth;
  const light = css(mix(material, '#e8e2d0', 0.38));
  const moduleBanks = banks(units);
  const head = moduleBanks.reduce((best, b) => b.n > best.n ? b : best, { type: FAMILY_FORM[a.family], n: 0 }).type;
  const pen = (t: BuildingType, off = false): Pen => ({
    ctx, base: a.base, mark,
    tone: mix(material, off ? '#3c3c40' : col(t), off ? 0.45 : a.tint ? 0.48 : 0.18),
    accent: off ? '#626769' : css(mix(col(t), material, 0.45)),
    light: off ? '#8b8b88' : light,
    sealed: a.sealed, detail: px >= 36, slotPx: px, off, seed: a.seed,
  });
  const own: Pen = { ...pen(head), tone: mix(material, col(head), 0.14) };
  const h = u * DECK_H;
  const lift = liftOf(code) * h;
  const deckTop = -lift - h * (1 - liftOf(code) * 0.6);
  const share = Math.min(1, a.modules.length / (a.width * BAYS));
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edgeOf(own);
  if (px >= 16) {
    ctx.fillStyle = 'rgba(18,20,23,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, -u * 0.013, hw * 0.98, u * 0.017, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawSupports(own, organic, hw, h, u, a.width);
  ctx.save();
  ctx.translate(0, -lift);
  for (let k = 1; k < a.width; k++) drawSpan(own, organic, -hw + (k - 0.5) * seg, -hw + (k + 0.5) * seg, u * (0.24 + 0.1 * share), u);
  drawMass(own, organic, hw, u, share, css(shade(own.tone, 0.8)));
  // The core rises as the complex fills: over the middle, or at the end the people build from.
  const end = (mark.seed % 2 ? -1 : 1) * (hw - u * 0.1);
  const ch = u * Math.min(0.5, (0.27 + 0.17 * share + 0.03 * (a.width - 1)) * (mark.rise === 'low' ? 0.86 : mark.rise === 'tall' ? 1.14 : 1));
  if (mark.layout === 'chain') drawCore(own, organic, -end, u * 0.075, ch * 0.72);
  drawCore(own, organic, mark.layout === 'axial' || mark.layout === 'radial' ? 0 : end, u * 0.1, ch);
  ctx.restore();
  // One volume per module; the tall ones behind.
  ctx.save();
  ctx.translate(0, deckTop * 0.9);
  const thin = Math.max(0.5, lw * 0.8);
  ctx.lineWidth = thin;
  // The occupied bank becomes a continuous pressure/utility volume behind its machinery.
  ctx.save();
  ctx.beginPath();
  ctx.rect(-hw, -u * 0.62, 2 * hw, u * 0.66);
  ctx.clip();
  for (const bank of moduleBanks) {
    if (bank.n < 2) continue;
    const p = pen(bank.type, bank.off);
    const w = bank.w * u * 0.94;
    const y = Math.min(u * 0.18, bank.h * u * (0.43 + Math.min(bank.n, 10) * 0.034));
    const x = bank.x * u;
    ctx.strokeStyle = edgeOf(p);
    if (organic) {
      mantlePath(ctx, a.base, x - w / 2, x + w / 2, y, Math.ceil(bank.n / 3));
      ctx.fillStyle = tone(p, 1.05);
      ctx.fill();
      ctx.stroke();
    } else {
      block(p, x, 0, w, y, tone(p, 1.12));
      if (px >= 30) line(p, [[x - w * 0.43, -y * 0.5], [x + w * 0.43, -y * 0.5]],
        Math.min(y * 0.12, u * 0.014), bank.off ? '#6e7271' : trimOf(mark));
    }
  }
  for (const q of [...units].sort((p, r) => r.h - p.h)) {
    ctx.save();
    ctx.translate(q.x * u, 0);
    if (q.tilt) ctx.rotate(q.tilt);
    const width = Math.min(q.draw * 1.1, q.w * (q.n === 1 ? 1.5 : q.i % 5 === 2 ? 1.68 : 1.18));
    drawUnit(pen(q.type, q.off), organic, q.type, width * u, q.h * u, q.i);
    ctx.restore();
  }
  ctx.restore();
  // Built-in equipment stands in front of all volumes and never smaller than a quarter of a slot: it must be told apart.
  if (px >= FIT_PX) for (const q of units) if (q.fits) {
    ctx.save();
    ctx.translate(q.x * u, 0);
    if (q.tilt) ctx.rotate(q.tilt);
    ctx.strokeStyle = INK;
    const fitPen: Pen = {
      ctx, base: a.base, mark, seed: a.seed, sealed: a.sealed, detail: px >= 34,
      tone: q.off ? shade(mix(material, '#3c3c40', 0.55), 0.9) : mix(material, col(q.type), organic ? 0.24 : 0.3),
      accent: q.off ? '#6a6a6a' : col(q.type), light: q.off ? '#8b8b88' : css(mix(material, '#e8e2d0', 0.5)),
    };
    drawFits(fitPen, organic, q.fits, Math.max(q.draw, FIT_MIN) * u, Math.max(q.h, FIT_MIN) * u);
    ctx.restore();
  }
  ctx.lineWidth = lw;
  // Free places stay visible as sockets or closed buds.
  const pitch = units[0]?.w ?? (a.width * COMPLEX_FILL) / (a.width * BAYS + 0.4);
  if (px >= 26) for (let k = 0; k < a.width * BAYS; k++) {
    const x = (k - (a.width * BAYS - 1) / 2) * pitch;
    if (!units.some((q) => Math.abs(q.x - x) < pitch * 0.55)) drawFree(own, organic, x * u, pitch * u, u);
  }
  ctx.restore();
  // The gallery in front ties the slots into one building.
  ctx.save();
  onDeck(ctx, a, u);
  const main = mix(material, col(head), 0.22);
  if (fam === 'B' && !organic) {
    // A heavy lower terrace.
    ctx.fillStyle = css(shade(main, 0.72));
    ctx.fillRect(-hw * 1.03, -h * 0.42, hw * 2.06, h * 0.42);
    ctx.strokeRect(-hw * 1.03, -h * 0.42, hw * 2.06, h * 0.42);
  }
  const g = ctx.createLinearGradient(0, -h * 1.2, 0, 0);
  g.addColorStop(0, css(shade(main, 1.28)));
  g.addColorStop(0.5, css(main));
  g.addColorStop(1, css(shade(main, 0.68)));
  ctx.fillStyle = g;
  ctx.strokeStyle = outerEdge(main, px);
  const deck = () => (organic ? mantlePath(ctx, a.base, -hw, hw, h, a.width * 3) : deckPath(ctx, a, u, hw));
  deck();
  ctx.fill();
  ctx.stroke();
  if (px >= 26) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-hw - h * 0.2, -h * 1.4, 2 * hw + h * 0.4, h * 0.66);
    ctx.clip();
    deck();
    ctx.strokeStyle = css(mix(material, '#e8e4dc', 0.38), px >= 36 ? 0.42 : 0.28);
    ctx.lineWidth = lw * 0.72;
    ctx.stroke();
    ctx.restore();
  }
  if (px >= 40) {
    // Skin of the people and one conduit in the colour of their solvent.
    ctx.save();
    deck();
    ctx.clip();
    for (let k = 0; k < a.width * 2; k++) skinLines(own, -hw + (k + 0.5) * (seg / 2), 0, seg / 2, h);
    ctx.strokeStyle = trimOf(mark);
    ctx.lineWidth = Math.max(lw, u * 0.012);
    ctx.beginPath();
    ctx.moveTo(-hw, -h * 0.16);
    if (organic) for (let k = 0; k < a.width * 4; k++) ctx.quadraticCurveTo(-hw + (k + 0.5) * (seg / 4), -h * (k % 2 ? 0.02 : 0.3), -hw + (k + 1) * (seg / 4), -h * 0.16);
    else ctx.lineTo(hw, -h * 0.16);
    ctx.stroke();
    ctx.restore();
  }
  if (!organic && (fam === 'C' || a.sealed)) {
    // Pressure pods close both ends.
    ctx.fillStyle = g;
    for (const e of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(e * (hw - h * 0.45), -h * 0.62, h * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (!organic && px >= 26) {
    // Buttresses at the ends and between the slots.
    ctx.strokeStyle = light;
    ctx.lineWidth = Math.max(lw, u * 0.018);
    ctx.beginPath();
    for (let k = 0; k <= a.width; k++) {
      const x = -hw + k * seg;
      const d = k === 0 ? 1 : k === a.width ? -1 : 0;
      ctx.moveTo(x - d * h * 0.3, 0);
      if (a.base === 'silicon') ctx.lineTo(x + d * h * 0.35, -h * 1.02);
      else ctx.quadraticCurveTo(x - d * h * 0.1, -h * 0.7, x + d * h * 0.6, -h * 0.98);
    }
    ctx.stroke();
    ctx.lineWidth = lw;
  }
  // Module bays: five per slot, in the order of the list.
  if (px >= 20) for (let k = 0; k < a.width * BAYS; k++) drawBay(ctx, a, u, k, a.modules[k], mark, col);
  ctx.restore();
  if (a.foreign) drawBed(own, organic, hw, u);
  ctx.restore();
}

/** Smallest box (slots) equipment is drawn in. */
const FIT_MIN = 0.25;
/** One module volume with its equipment, large, in the builders' own architecture (cards). Root at the origin. */
export function drawFitted(ctx: CanvasRenderingContext2D, a: Pick<ComplexArt, 'base' | 'craft' | 'mark' | 'color' | 'sealed'>, type: BuildingType, fits: readonly FitId[], w: number, h: number): void {
  const organic = a.craft === 'organic';
  const material = organic ? GROWN_TONE[a.base] : BASE_TONE[a.base];
  const p: Pen = { ctx, base: a.base, mark: readMark(a.mark ?? PLAIN_MARK), tone: mix(material, a.color(type), organic ? 0.24 : 0.3), accent: a.color(type), light: css(mix(material, '#e8e2d0', 0.5)), sealed: a.sealed, detail: true, seed: 1 };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edgeOf(p);
  drawUnit({ ...p, slotPx: 40 }, organic, type, w, h, 0);
  ctx.strokeStyle = INK;
  drawFits(p, organic, fits, w, h);
  ctx.restore();
}

/** Extent of each bank (slots) from its units. */
function banks(units: readonly Unit[]): { type: BuildingType; n: number; x: number; w: number; h: number; off: boolean }[] {
  const out: ReturnType<typeof banks> = [];
  for (const q of units) {
    const b = out.find((r) => r.type === q.type);
    if (!b) out.push({ type: q.type, n: q.n, x: q.x, w: q.w, h: q.h, off: q.off });
    else {
      b.x += q.w / 2;
      b.w += q.w;
      b.h = Math.min(b.h, q.h);
      b.off &&= q.off;
    }
  }
  return out;
}

type BayArt = Pick<ComplexArt, 'style' | 'base' | 'craft' | 'mark' | 'sealed' | 'width'>;
function bayPath(ctx: CanvasRenderingContext2D, a: BayArt, u: number, k: number, mark = readMark(a.mark ?? PLAIN_MARK)): void {
  const h = u * DECK_H;
  const centre = bayX(a.width, u, k);
  const y = -h * 0.48;
  const paired = mark.layout === 'chain' || (mark.layout === 'axial' && (mark.seed + k) % 4 === 0);
  const w = ((u * COMPLEX_FILL) / (BAYS + 0.5)) * (paired ? 0.25 : 0.58);
  ctx.beginPath();
  for (const shift of paired ? [-w * 0.66, w * 0.66] : [0]) {
    const x = centre + shift;
    const b = w / 2;
    const rise = h * (a.sealed ? 0.19 : 0.14);
    if (a.base === 'silicon' || a.base === 'carbonSilicon' || mark.layout === 'offset') {
      const bevel = b * 0.34;
      ctx.moveTo(x - b, y + rise);
      ctx.lineTo(x - b + bevel, y - rise);
      ctx.lineTo(x + b, y - rise);
      ctx.lineTo(x + b - bevel, y + rise);
      ctx.closePath();
    } else if (a.base === 'boron') {
      ctx.moveTo(x - b, y + rise);
      ctx.lineTo(x - b * 0.8, y - rise * 0.15);
      ctx.lineTo(x, y - rise);
      ctx.lineTo(x + b * 0.8, y - rise * 0.15);
      ctx.lineTo(x + b, y + rise);
      ctx.closePath();
    } else ctx.roundRect(x - b, y - rise, 2 * b, 2 * rise, rise * (a.craft === 'organic' ? 0.95 : 0.54));
  }
}
function drawBay(ctx: CanvasRenderingContext2D, a: ComplexArt, u: number, k: number, m: ComplexArt['modules'][number] | undefined, mark: ReturnType<typeof readMark>, col: (t: BuildingType) => string): void {
  const palette = GLAZING[a.base];
  bayPath(ctx, a, u, k, mark);
  const bronze = a.base === 'carbonSilicon' && (k + mark.seed) % 3 === 0;
  ctx.fillStyle = !m ? palette.glass : m.off ? '#52595b'
    : css(mix(bronze ? '#c8a26e' : palette.light, col(m.type), a.tint ? 0.66 : 0.12), 0.86);
  ctx.fill();
}

/** Work on a module place: an amber frame that fills with progress (permille). */
export function drawBayWork(ctx: CanvasRenderingContext2D, a: BayArt, u: number, k: number, progress: number): void {
  ctx.save();
  onDeck(ctx, a, u);
  bayPath(ctx, a, u, k);
  ctx.save();
  ctx.clip();
  const h = u * DECK_H;
  ctx.fillStyle = 'rgba(255,214,102,0.9)';
  ctx.fillRect(bayX(a.width, u, k) - u * 0.1, -h * 0.18 - (h * 0.6 * progress) / 1000, u * 0.2, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,102,0.95)';
  ctx.lineWidth = Math.max(1, u / 60);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- sprites

const SPRITES = new Map<string, HTMLCanvasElement>();
/**
 * Bounds of the cache. A built-up home world shows 100+ complexes at once: a smaller count limit would redraw every
 * one of them each frame (the oldest entry is always the next one needed), so the memory is bounded by pixels instead.
 */
const SPRITE_MAX = 512;
const SPRITE_PIXELS = 16e6;
let spritePixels = 0;
let spriteDraws = 0;
const SPRITE_PX = 420;
/** Drawn slot sizes: steps of 12 %, so a sprite is scaled by at most ~6 % either way. */
const stepOf = (px: number) => Math.min(SPRITE_PX, Math.max(6, Math.round(Math.exp(Math.round(Math.log(px) / 0.113) * 0.113))));
/** Entries, pixels held and forms rasterised so far (diagnostics and tests). */
export const complexSpriteStats = () => ({ count: SPRITES.size, pixels: spritePixels, draws: spriteDraws });

/** Damage over the drawn form only (offscreen): darkening, cracks and, when heavy, smoke. */
function damageForm(g: CanvasRenderingContext2D, a: ComplexArt, u: number): void {
  const hw = (a.width * u * COMPLEX_FILL) / 2;
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = `rgba(0,0,0,${Math.min(0.55, a.damage / 1500).toFixed(2)})`;
  g.fillRect(-hw * 1.2, -u, hw * 2.4, u * 1.1);
  g.strokeStyle = 'rgba(15,10,5,0.95)';
  g.lineWidth = Math.max(1, u / 70);
  g.beginPath();
  const n = a.width * Math.min(4, Math.ceil(a.damage / 250));
  for (let k = 0; k < n; k++) {
    const x = (vary(a.seed, 31 + k) - 0.5) * hw * 1.8;
    g.moveTo(x, 0);
    g.lineTo(x + u * 0.05, -u * 0.12);
    g.lineTo(x - u * 0.03, -u * 0.26);
  }
  g.stroke();
  g.restore();
  if (a.damage <= 500 || a.sealed) return;
  g.fillStyle = 'rgba(120,120,120,0.5)';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.arc((k - 1) * u * 0.1, -u * (0.5 + k * 0.1), u * (0.07 + k * 0.02), 0, Math.PI * 2);
    g.fill();
  }
}

/** drawComplexForm through the sprite cache (direct drawing without a DOM). */
export function drawComplexCached(ctx: CanvasRenderingContext2D, a: ComplexArt, u: number): void {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const scale = t ? Math.hypot(t.a, t.b) : 0;
  if (!t || typeof document === 'undefined' || !(scale > 0)) {
    ctx.lineWidth = Math.max(0.8, u / 90);
    drawComplexForm(ctx, a, u);
    return;
  }
  const px = stepOf(u * scale);
  const dmg = a.damage <= 0 ? 0 : Math.min(4, Math.ceil(a.damage / 250)) * 250;
  // Only what the form shows: one volume and bay per place (a legacy complex may hold hundreds of modules).
  const sig = `${a.modules.slice(0, a.width * BAYS).map((m) => `${m.type.slice(0, 3)}${m.off ? '-' : ''}${m.fits?.length && px >= FIT_PX ? `+${m.fits.map((f) => FIT_NO.get(f)).join('.')}` : ''}`).join('')}${a.modules.length ? '' : a.family}`;
  const key = `${a.style}|${a.base}|${a.craft ?? 'm'}${a.foreign ? 'f' : ''}|${a.mark ?? ''}|${a.width}|${px}|${sig}|${dmg}|${a.sealed ? 1 : 0}|${a.seed % 5}|${a.tint ?? ''}|${ART_VERSION}`;
  let c = SPRITES.get(key);
  if (c) {
    // Recently used last (the oldest goes first).
    SPRITES.delete(key);
    SPRITES.set(key, c);
  } else {
    c = document.createElement('canvas');
    c.width = Math.ceil((a.width * COMPLEX_FILL + 0.24) * px) + 6;
    c.height = Math.ceil(px * 0.8) + 4;
    const g = c.getContext('2d');
    if (!g) return;
    const art = { ...a, damage: dmg, seed: a.seed % 5 };
    g.translate(c.width / 2, c.height - 2);
    g.lineWidth = Math.max(0.8, px / 90);
    drawComplexForm(g, art, px);
    if (dmg) damageForm(g, art, px);
    spriteDraws++;
    spritePixels += c.width * c.height;
    for (const [k, old] of SPRITES) {
      if (SPRITES.size < SPRITE_MAX && spritePixels <= SPRITE_PIXELS) break;
      SPRITES.delete(k);
      spritePixels -= old.width * old.height;
    }
    SPRITES.set(key, c);
  }
  const k = u / px;
  ctx.save();
  ctx.scale(k, k);
  ctx.drawImage(c, -c.width / 2, -(c.height - 2));
  ctx.restore();
}

/**
 * A hull under construction: the form it will have, filled from the ground with progress inside an
 * amber scaffold with a gantry (`from`…: only the slots being added when a complex is enlarged).
 */
export function drawHullWork(ctx: CanvasRenderingContext2D, a: ComplexArt, u: number, progress: number): void {
  const hw = (a.width * u * COMPLEX_FILL) / 2;
  const top = u * 0.5;
  ctx.save();
  ctx.save();
  ctx.beginPath();
  ctx.rect(-hw * 1.1, -(top * Math.max(40, Math.min(1000, progress))) / 1000, hw * 2.2, top + 4);
  ctx.clip();
  ctx.globalAlpha *= 0.85;
  drawComplexCached(ctx, { ...a, modules: [] }, u);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,102,0.95)';
  ctx.lineWidth = Math.max(1, u / 70);
  ctx.setLineDash([Math.max(2, u * 0.06), Math.max(2, u * 0.04)]);
  if (a.craft === 'organic') mantlePath(ctx, a.base, -hw, hw, u * DECK_H, a.width * 3);
  else deckPath(ctx, a, u, hw);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  const n = a.width * 2;
  for (let k = 0; k <= n; k++) {
    const x = -hw + (k * 2 * hw) / n;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, -top);
    if (k < n) ctx.lineTo(x + (2 * hw) / n, -top * 0.5);
  }
  ctx.moveTo(-hw, -top);
  ctx.lineTo(hw, -top);
  ctx.stroke();
  ctx.restore();
}

/** Whole-complex demolition: a red hatch that closes with progress. */
export function drawRazing(ctx: CanvasRenderingContext2D, width: number, u: number, progress: number): void {
  const hw = (width * u * COMPLEX_FILL) / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(230,60,60,0.95)';
  ctx.lineWidth = Math.max(1.5, u / 40);
  const n = Math.max(1, Math.round((width * 5 * (200 + progress * 0.8)) / 1000));
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const x = -hw + ((k + 0.5) * 2 * hw) / n;
    ctx.moveTo(x - u * 0.09, 0);
    ctx.lineTo(x + u * 0.09, -u * 0.36);
  }
  ctx.stroke();
  ctx.restore();
}
