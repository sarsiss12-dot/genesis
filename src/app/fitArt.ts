/**
 * BİLİM-1: the built-in equipment of a module, seen on the module itself (presentation only). Every part has its own shape and
 * its own place on the volume it serves; the two workmanships of a people draw it differently: machines get frames, pipes and
 * panels, grown buildings get limbs, sacs and membranes. The colours are those of the builders (tone, trim, accent), so a part
 * never hides whose building it is. Far away nothing is drawn: a form below FIT_PX device pixels per slot stands plain.
 * Local frame as in moduleArt: root of the unit at the origin, growing toward -y, `w` x `h` px.
 */
import type { FitId } from '../sim/types';
import { bars, block, disc, flesh, limb, line, oval, tone, trimOf, type Pen } from './moduleArt';

/** Device pixels per slot from which built-in equipment is drawn. */
export const FIT_PX = 30;
const GLASS = 'rgba(178,220,214,0.72)';
const DARK = 'rgba(24,24,28,0.9)';
const CELL = 'rgba(34,58,104,0.95)';
const GLOW = '#ffd98a';

type Part = (p: Pen, w: number, h: number, organic: boolean) => void;
/** A rod of the workmanship: a strut or a tapering limb. */
const rod = (p: Pen, o: boolean, x0: number, y0: number, x1: number, y1: number, t: number, bend = 0) => (o ? limb(p, x0, y0, (x0 + x1) / 2 + bend, (y0 + y1) / 2, x1, y1, t * 1.5, t * 0.7, flesh(p)) : line(p, [[x0, y0], [x1, y1]], t, p.light));
/** A closed vessel of the workmanship, foot at (x, y). */
const vessel = (p: Pen, o: boolean, x: number, y: number, w: number, h: number, fill: string) => (o ? oval(p, x, y - h / 2, w / 2, h / 2, fill) : block(p, x, y, w, h, fill));

export const FIT_ART: Record<FitId, Part> = {
  // A weather mast with cups and a sample box: measures the living cover.
  ecoStation: (p, w, h, o) => {
    rod(p, o, w * 0.34, 0, w * 0.34, -h * 1.3, w * 0.05, w * 0.06);
    for (const k of [-1, 1]) disc(p, w * (0.34 + k * 0.13), -h * 1.28, w * 0.055, GLOW);
    vessel(p, o, w * 0.34, -h * 0.46, w * 0.2, h * 0.22, trimOf(p.mark));
  },
  // A glazed vault over the beds.
  greenhouse: (p, w, h) => {
    const { ctx } = p;
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, -h * 0.3);
    ctx.bezierCurveTo(-w * 0.4, -h * 1.12, w * 0.26, -h * 1.12, w * 0.28, -h * 0.3);
    ctx.closePath();
    ctx.fillStyle = GLASS;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    for (const x of [-0.24, -0.07, 0.1]) { ctx.moveTo(w * x, -h * 0.3); ctx.lineTo(w * x, -h * 0.86); }
    ctx.stroke();
  },
  // A culture tank with a level mark.
  bioreactor: (p, w, h, o) => {
    vessel(p, o, w * 0.42, 0, w * 0.24, h * 0.86, p.accent);
    bars(p, w * 0.42, -h * 0.12, w * 0.1, h * 0.5, 3, GLOW);
  },
  // Three slender filter columns.
  membrane: (p, w, h, o) => {
    for (const k of [0, 1, 2]) vessel(p, o, w * (0.2 + k * 0.14), 0, w * 0.1, h * (0.62 + k * 0.1), trimOf(p.mark));
  },
  // A flat bed of beads at the foot.
  sorbent: (p, w, h) => {
    for (const k of [0, 1, 2, 3]) disc(p, w * (-0.42 + k * 0.14), -h * 0.08, w * 0.07, trimOf(p.mark));
  },
  // A row of lit culture cells on the wall.
  incubator: (p, w, h, o) => {
    for (const k of [0, 1, 2]) if (o) oval(p, w * (-0.26 + k * 0.2), -h * 0.34, w * 0.08, h * 0.1, GLOW); else block(p, w * (-0.26 + k * 0.2), -h * 0.24, w * 0.14, h * 0.2, GLOW);
  },
  // A table with three cores of rock beside the wall.
  sampleDesk: (p, w, h, o) => {
    vessel(p, o, -w * 0.42, 0, w * 0.3, h * 0.18, tone(p, 0.8));
    for (const k of [0, 1, 2]) line(p, [[w * (-0.52 + k * 0.1), -h * 0.18], [w * (-0.52 + k * 0.1), -h * 0.38]], w * 0.05, ['#a88a60', '#7f8b92', '#b9b2a0'][k]!);
  },
  // An excavator arm.
  landRig: (p, w, h, o) => {
    vessel(p, o, -w * 0.44, 0, w * 0.2, h * 0.24, '#d9a33a');
    rod(p, o, -w * 0.44, -h * 0.2, -w * 0.66, -h * 0.66, w * 0.05);
    rod(p, o, -w * 0.66, -h * 0.66, -w * 0.82, -h * 0.12, w * 0.045);
    disc(p, -w * 0.82, -h * 0.1, w * 0.06, '#d9a33a');
  },
  // A diving bell on a cable.
  seaRig: (p, w, h, o) => {
    rod(p, o, w * 0.3, -h * 0.9, w * 0.66, -h * 0.98, w * 0.05);
    line(p, [[w * 0.64, -h * 0.98], [w * 0.64, -h * 0.4]], w * 0.02, p.light);
    disc(p, w * 0.64, -h * 0.3, w * 0.11, '#5fb0c4');
    disc(p, w * 0.64, -h * 0.3, w * 0.04, DARK);
  },
  // A toothed cone below a heavy collar.
  drill: (p, w, h, o) => {
    const { ctx } = p;
    vessel(p, o, w * 0.3, -h * 0.34, w * 0.24, h * 0.18, p.accent);
    ctx.beginPath();
    ctx.moveTo(w * 0.17, -h * 0.34);
    ctx.lineTo(w * 0.43, -h * 0.34);
    ctx.lineTo(w * 0.3, h * 0.04);
    ctx.closePath();
    ctx.fillStyle = o ? '#d8cdb4' : '#c7ccd0';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    for (const f of [0.26, 0.14]) { ctx.moveTo(w * (0.3 - f * 0.4), -h * f); ctx.lineTo(w * (0.3 + f * 0.36), -h * (f + 0.05)); }
    ctx.stroke();
  },
  // A wide intake mouth on a hose.
  intake: (p, w, h, o) => {
    rod(p, o, w * 0.1, -h * 0.5, w * 0.56, -h * 0.34, w * 0.09, 0);
    const { ctx } = p;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, -h * 0.46);
    ctx.lineTo(w * 0.74, -h * 0.6);
    ctx.lineTo(w * 0.74, -h * 0.02);
    ctx.lineTo(w * 0.5, -h * 0.2);
    ctx.closePath();
    ctx.fillStyle = p.accent;
    ctx.fill();
    ctx.stroke();
  },
  // Three electrodes over a glowing pot.
  furnace: (p, w, h, o) => {
    vessel(p, o, -w * 0.36, 0, w * 0.32, h * 0.4, tone(p, 0.7));
    oval(p, -w * 0.36, -h * 0.4, w * 0.15, h * 0.06, '#ff9a3c');
    for (const k of [-1, 0, 1]) line(p, [[w * (-0.36 + k * 0.08), -h * 0.42], [w * (-0.36 + k * 0.08), -h * 0.78]], w * 0.045, o ? '#5a4a44' : '#4a4d55');
  },
  // A bed with a chuck and a tool rail.
  lathe: (p, w, h, o) => {
    vessel(p, o, w * 0.34, 0, w * 0.42, h * 0.16, tone(p, 0.76));
    disc(p, w * 0.22, -h * 0.28, w * 0.09, p.light);
    line(p, [[w * 0.28, -h * 0.28], [w * 0.52, -h * 0.28]], w * 0.05, p.accent);
  },
  // Two linked columns with outlets of different colours.
  separator: (p, w, h, o) => {
    for (const k of [0, 1]) vessel(p, o, w * (0.3 + k * 0.18), 0, w * 0.13, h * (1 - k * 0.24), tone(p, 1.15));
    for (const [k, c] of ['#d8b24a', '#9fc4d6', '#b98a6a'].entries()) disc(p, w * 0.6, -h * (0.14 + k * 0.18), w * 0.05, c);
    line(p, [[w * 0.3, -h * 0.94], [w * 0.48, -h * 0.72]], w * 0.03, p.light);
  },
  // A rack of cells beside the block.
  racks: (p, w, h, o) => {
    vessel(p, o, w * 0.44, 0, w * 0.24, h * 0.8, DARK);
    bars(p, w * 0.44, -h * 0.04, w * 0.16, h * 0.7, 5, '#7fd8a0');
  },
  // Dark, gridded panels over the collector.
  panel: (p, w, h) => {
    const { ctx } = p;
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(k * w * 0.05, -h * 0.98);
      ctx.lineTo(k * w * 0.5, -h * 0.72);
      ctx.lineTo(k * w * 0.46, -h * 0.5);
      ctx.lineTo(k * w * 0.04, -h * 0.74);
      ctx.closePath();
      ctx.fillStyle = CELL;
      ctx.fill();
      ctx.stroke();
      line(p, [[k * w * 0.26, -h * 0.86], [k * w * 0.24, -h * 0.62]], w * 0.02, '#9db8e6');
    }
  },
  // Open shelves above the roof.
  highRack: (p, w, h, o) => {
    for (const x of [-0.3, 0.3]) rod(p, o, w * x, -h * 0.8, w * x, -h * 1.34, w * 0.05);
    for (const y of [0.98, 1.16, 1.32]) line(p, [[-w * 0.32, -h * y], [w * 0.32, -h * y]], w * 0.035, p.light);
    for (const [k, y] of [0.99, 1.17].entries()) block(p, w * (k ? 0.1 : -0.12), -h * y, w * 0.22, h * 0.12, p.accent);
  },
  // A standing column with an eyepiece.
  microscope: (p, w, h, o) => {
    vessel(p, o, -w * 0.4, 0, w * 0.22, h * 0.14, tone(p, 0.76));
    rod(p, o, -w * 0.4, -h * 0.12, -w * 0.4, -h * 0.66, w * 0.11);
    disc(p, -w * 0.4, -h * 0.7, w * 0.08, GLOW);
  },
  // A field glass on a tripod.
  spyglass: (p, w, h, o) => {
    for (const x of [-0.12, 0, 0.12]) rod(p, o, -w * 0.46, -h * 0.4, w * (-0.46 + x), 0, w * 0.025);
    line(p, [[-w * 0.6, -h * 0.36], [-w * 0.3, -h * 0.58]], w * 0.09, p.accent);
    disc(p, -w * 0.29, -h * 0.59, w * 0.055, GLASS);
  },
  // A listening ball with rings.
  hydrophone: (p, w, h, o) => {
    rod(p, o, w * 0.46, 0, w * 0.46, -h * 0.4, w * 0.04);
    disc(p, w * 0.46, -h * 0.46, w * 0.09, '#5fb0c4');
    const { ctx } = p;
    for (const r of [0.15, 0.21]) { ctx.beginPath(); ctx.arc(w * 0.46, -h * 0.46, w * r, -0.9, 0.9); ctx.stroke(); }
  },
  // A short wide camera beside the dish.
  wideCam: (p, w, h, o) => {
    rod(p, o, -w * 0.38, 0, -w * 0.38, -h * 0.5, w * 0.05);
    vessel(p, o, -w * 0.38, -h * 0.48, w * 0.3, h * 0.24, tone(p, 0.8));
    disc(p, -w * 0.28, -h * 0.6, w * 0.08, GLASS);
  },
  // Two dials on the wall.
  gauges: (p, w, h) => {
    for (const x of [-0.1, 0.12]) {
      disc(p, w * x, -h * 0.62, w * 0.075, '#efe8d4');
      line(p, [[w * x, -h * 0.62], [w * (x + 0.04), -h * 0.68]], w * 0.02, DARK);
    }
  },
  // A prism box that throws a spectrum.
  spectrograph: (p, w, h, o) => {
    vessel(p, o, w * 0.38, -h * 0.02, w * 0.2, h * 0.26, tone(p, 0.8));
    for (const [k, c] of ['#d85a5a', '#e0c04a', '#5ab87a', '#5a86d8'].entries()) line(p, [[w * 0.46, -h * 0.2], [w * 0.74, -h * (0.02 + k * 0.1)]], w * 0.03, c);
  },
  // BİLİM-2: a long tube on a fork, aimed at the sky.
  telescope: (p, w, h, o) => {
    rod(p, o, w * 0.08, -h * 0.78, w * 0.08, -h * 1.0, w * 0.07);
    line(p, [[-w * 0.12, -h * 0.94], [w * 0.36, -h * 1.34]], w * 0.17, tone(p, 0.62));
    line(p, [[-w * 0.12, -h * 0.94], [w * 0.36, -h * 1.34]], w * 0.09, p.light);
    disc(p, w * 0.38, -h * 1.36, w * 0.085, GLASS);
  },
  // A cold can with a red eye.
  infrared: (p, w, h, o) => {
    vessel(p, o, w * 0.62, 0, w * 0.2, h * 0.34, tone(p, 0.9));
    disc(p, w * 0.62, -h * 0.4, w * 0.075, '#e0634a');
  },
  // A wide dish on a mast with its feed.
  radar: (p, w, h, o) => {
    rod(p, o, -w * 0.62, 0, -w * 0.62, -h * 0.62, w * 0.07);
    const { ctx } = p;
    ctx.beginPath();
    ctx.ellipse(-w * 0.62, -h * 0.82, w * 0.3, w * 0.12, -0.7, 0, Math.PI * 2);
    ctx.fillStyle = p.light;
    ctx.fill();
    ctx.stroke();
    line(p, [[-w * 0.62, -h * 0.82], [-w * 0.82, -h * 1.06]], w * 0.025, DARK);
  },
  // Two small mirrors joined by a rail.
  array: (p, w, h, o) => {
    line(p, [[-w * 0.3, -h * 0.06], [w * 0.3, -h * 0.06]], w * 0.04, DARK);
    for (const x of [-0.26, 0.26]) {
      rod(p, o, w * x, -h * 0.06, w * x, -h * 0.26, w * 0.04);
      disc(p, w * x, -h * 0.31, w * 0.07, GLASS);
    }
  },
  // UZAY-ARAÇ-1: a slanted tube between two trestles with a breech and its gas bottles.
  capsuleRamp: (p, w, h, o) => {
    for (const [x, y] of [[-0.1, 0.42], [0.44, 0.98]] as const) for (const k of [-0.06, 0.06]) rod(p, o, w * (x + k), 0, w * x, -h * y, w * 0.03);
    line(p, [[-w * 0.5, -h * 0.12], [w * 0.74, -h * 1.34]], w * 0.17, DARK);
    line(p, [[-w * 0.5, -h * 0.12], [w * 0.74, -h * 1.34]], w * 0.1, tone(p, 1.1));
    vessel(p, o, -w * 0.56, 0, w * 0.22, h * 0.3, p.accent);
    for (const k of [0, 1]) disc(p, w * (-0.72 - k * 0.12), -h * 0.1, w * 0.06, '#d9a33a');
    disc(p, w * 0.74, -h * 1.34, w * 0.05, GLOW);
  },
  // A long rail rising out of the pad, hung with coils.
  massDriver: (p, w, h) => {
    const at = (f: number): [number, number] => [w * (-0.86 + 1.75 * f), -h * (0.04 + 1.3 * f * f)];
    for (const f of [0.35, 0.6, 0.85]) line(p, [[at(f)[0], 0], at(f)], w * 0.03, DARK);
    line(p, [0, 0.2, 0.4, 0.6, 0.8, 1].map(at), w * 0.09, tone(p, 0.7));
    line(p, [0, 0.2, 0.4, 0.6, 0.8, 1].map(at), w * 0.03, p.light);
    for (let k = 1; k < 9; k++) {
      const [x, y] = at(k / 9);
      line(p, [[x - w * 0.02, y + h * 0.1], [x + w * 0.02, y - h * 0.12]], w * 0.055, k % 2 ? '#c98a4a' : '#58b6d8');
    }
    block(p, -w * 0.72, 0, w * 0.28, h * 0.22, CELL);
  },
  // A bent living limb drawn back over a heel, with the sling at its end.
  tendonCatapult: (p, w, h) => {
    limb(p, -w * 0.2, 0, -w * 0.02, -h * 0.5, w * 0.12, -h * 0.72, w * 0.2, w * 0.12, flesh(p));
    limb(p, w * 0.12, -h * 0.72, w * 0.4, -h * 1.2, w * 0.76, -h * 1.12, w * 0.14, w * 0.05, flesh(p));
    limb(p, -w * 0.64, 0, -w * 0.3, -h * 0.62, w * 0.12, -h * 0.72, w * 0.1, w * 0.05, '#c96f5e');
    oval(p, w * 0.8, -h * 1.12, w * 0.09, h * 0.09, '#d9b36a');
    oval(p, -w * 0.62, -h * 0.05, w * 0.13, h * 0.1, trimOf(p.mark));
  },
};
/** The parts of one unit, drawn over its volume. */
export function drawFits(p: Pen, organic: boolean, fits: readonly FitId[], w: number, h: number): void {
  for (const f of fits) FIT_ART[f]?.(p, w, h, organic);
}
