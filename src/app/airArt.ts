/**
 * ARAÇ-TASARIM-3: what flies, drawn. Fixed wings, rotors and jets of machines; feathered, webbed and insect wings of grown
 * bodies; the bodies that go with them. The strokes are those of pieceArt.ts and the frame is the vehicle's own: x forward,
 * y up, permille of its length and height. Everything stands on nothing the rules read: how large a wing is drawn neither
 * lifts nor costs (its part does), and a people's mark, base element and solvent give it its shape, blades and colours.
 *
 * A drive is drawn in two passes, the side turned away behind the body and the near side over it.
 */
import type { HullForm, Pen } from './pieceArt';
import { rr, shade, TAU } from './pieceArt';

type P = readonly [number, number];
const X = (p: Pen, v: number) => (p.L * v) / 1000;
const Y = (p: Pen, v: number) => p.baseY - (p.H * v) / 1000;
const path = (p: Pen, pts: readonly P[]) => {
  p.ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? p.ctx.lineTo(X(p, x), Y(p, y)) : p.ctx.moveTo(X(p, x), Y(p, y))));
};
const fill = (p: Pen, lo: number, hi: number, light = p.light, dark = p.dark) => {
  p.ctx.fillStyle = shade(p.ctx, 0, Y(p, hi), Y(p, lo), light, dark);
};
const ink = (p: Pen) => {
  p.ctx.fill();
  p.ctx.stroke();
};
const thin = (p: Pen, w = 22) => (p.ctx.lineWidth = Math.max(0.8, p.h / w));
const mix = (a: P, b: P, f: number): P => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
/** Colour of a skin the light falls through: the people's solvent in it. */
const film = (p: Pen, alpha: number) => p.glass.replace(/[\d.]+\)$/, `${alpha})`);

interface Plan {
  /** Leading and trailing edge at the body and at the tip, the bend between them (gull wings). */
  root: readonly [number, number];
  y: number;
  tip: readonly [number, number];
  /** How far the tip stands from the root, permille of the height; the near wing goes down, the far one up. */
  span: number;
  knee?: number;
}
/** One stiff wing. Its tip follows the race mark: rounded, pointed, turned up or cut. */
function plane(p: Pen, w: Plan, near: boolean): void {
  const { ctx } = p;
  const d = near ? -1 : 1;
  const s = w.span * (near ? 1 : 0.88);
  const [a, b]: [P, P] = [[w.root[0], w.y], [w.root[1], w.y]];
  const [c, e]: [P, P] = [[w.tip[0], w.y + d * s], [w.tip[1], w.y + d * s * 0.96]];
  const bend = (q: P, r: P): P => (w.knee ? [mix(q, r, 0.45)[0], mix(q, r, 0.45)[1] - d * w.knee + (near ? 0 : w.knee * 0.2)] : mix(q, r, 0.5));
  const [k1, k2] = [bend(a, c), bend(b, e)];
  const cap = p.mark?.cap ?? 'dome';
  if (!near) ctx.globalAlpha = 0.72;
  fill(p, w.y - s, w.y + s);
  ctx.beginPath();
  ctx.moveTo(X(p, a[0]), Y(p, a[1]));
  ctx.lineTo(X(p, k1[0]), Y(p, k1[1]));
  ctx.lineTo(X(p, c[0]), Y(p, c[1]));
  const mid = mix(c, e, 0.5);
  if (cap === 'spire' || cap === 'horns') ctx.lineTo(X(p, mid[0] - 40), Y(p, mid[1] + d * 110));
  else if (cap === 'dome' || cap === 'crown') ctx.quadraticCurveTo(X(p, mid[0]), Y(p, mid[1] + d * 100), X(p, e[0]), Y(p, e[1]));
  ctx.lineTo(X(p, e[0]), Y(p, e[1]));
  ctx.lineTo(X(p, k2[0]), Y(p, k2[1]));
  ctx.lineTo(X(p, b[0]), Y(p, b[1]));
  ctx.closePath();
  ink(p);
  if (cap === 'sail' || cap === 'crest') {
    // The tip turned up.
    path(p, [c, [c[0] - 50, c[1] + 230], [e[0] - 40, e[1] + 230], e]);
    ctx.closePath();
    ink(p);
  }
  if (p.h > 12) {
    // Spar and flap, and the owner's band near the tip.
    ctx.strokeStyle = p.detail;
    for (const f of [0.3, 0.72]) {
      path(p, [mix(a, b, f), mix(k1, k2, f), mix(c, e, f)]);
      ctx.stroke();
    }
    ctx.strokeStyle = p.line;
    ctx.fillStyle = p.accent;
    path(p, [mix(k1, c, 0.72), mix(k1, c, 0.86), mix(k2, e, 0.86), mix(k2, e, 0.72)]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
/** A propeller seen from the side: a line that turns, in a faint disc. */
function prop(p: Pen, x: number, y: number, r: number, step = 0): void {
  const { ctx } = p;
  if (p.t) {
    ctx.fillStyle = 'rgba(210,225,235,0.22)';
    ctx.beginPath();
    ctx.ellipse(X(p, x), Y(p, y), Math.max(1, p.L * 0.014), (p.H * r) / 1000, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#2b2e31';
  ctx.lineWidth = Math.max(1, p.h / 13);
  const a = Math.cos(p.t * p.k(4) + step) * r;
  path(p, [[x, y - a], [x, y + a]]);
  ctx.stroke();
  thin(p);
  ctx.strokeStyle = p.line;
}
const pod = (p: Pen, x: number, y: number, w: number, h: number) => {
  fill(p, y - h / 2, y + h / 2);
  rr(p.ctx, X(p, x - w / 2), Y(p, y + h / 2), X(p, w), (p.H * h) / 1000, (p.H * h) / 2200);
  ink(p);
};
const fin = (p: Pen, pts: readonly P[]) => {
  fill(p, pts.reduce((m, q) => Math.min(m, q[1]), 9999), pts.reduce((m, q) => Math.max(m, q[1]), -9999));
  path(p, pts);
  p.ctx.closePath();
  ink(p);
};
/** A lifting disc seen from the side: its blades (as many as the race counts by) sweep an ellipse. */
function disc(p: Pen, x: number, y: number, r: number, n: number, dir = 1): void {
  const { ctx } = p;
  const flat = (r * p.L) / p.H / 9;
  if (p.t) {
    ctx.fillStyle = 'rgba(205,220,230,0.2)';
    ctx.beginPath();
    ctx.ellipse(X(p, x), Y(p, y), X(p, r), (p.H * flat) / 1000, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#2f3438';
  ctx.lineWidth = Math.max(1, p.h / 15);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = dir * p.t * p.k(1) + (i * TAU) / n + 0.3;
    ctx.moveTo(X(p, x), Y(p, y));
    ctx.lineTo(X(p, x + Math.cos(a) * r), Y(p, y + Math.sin(a) * flat));
  }
  ctx.stroke();
  thin(p);
  ctx.strokeStyle = p.line;
}
const mast = (p: Pen, x: number, y0: number, y1: number) => {
  p.ctx.strokeStyle = '#4a5157';
  p.ctx.lineWidth = Math.max(1.2, p.h / 10);
  path(p, [[x, y0], [x, y1]]);
  p.ctx.stroke();
  thin(p);
  p.ctx.strokeStyle = p.line;
};
const flame = (p: Pen, x: number, y: number) => {
  if (!p.t) return;
  const { ctx } = p;
  ctx.fillStyle = 'rgba(255,196,110,0.75)';
  ctx.beginPath();
  ctx.ellipse(X(p, x - 60 - Math.abs(Math.sin(p.t * p.k(3))) * 40), Y(p, y), X(p, 80), p.H * 0.06, 0, 0, TAU);
  ctx.fill();
};
/** A grown wing between a leading bone and the body: `ribs` fingers, the skin between them hanging a little. */
function web(p: Pen, sh: P, tip: P, root: P, ribs: number, near: boolean, alpha = 0.72): void {
  const { ctx } = p;
  const edge = Array.from({ length: ribs }, (_, i) => mix(tip, root, (i + 1) / (ribs + 1)));
  const lead: P = [(sh[0] + tip[0]) / 2 + 60, (sh[1] + tip[1]) / 2 + (near ? 200 : 120)];
  ctx.globalAlpha = near ? 1 : 0.6;
  ctx.fillStyle = near ? p.light.replace('hsl(', 'hsla(').replace(')', ` / ${alpha})`) : p.dark;
  ctx.beginPath();
  ctx.moveTo(X(p, sh[0]), Y(p, sh[1]));
  ctx.quadraticCurveTo(X(p, lead[0]), Y(p, lead[1]), X(p, tip[0]), Y(p, tip[1]));
  let last = tip;
  for (const q of [...edge, root]) {
    const m = mix(last, q, 0.5);
    ctx.quadraticCurveTo(X(p, m[0] + (sh[0] - m[0]) * 0.12), Y(p, m[1] + (sh[1] - m[1]) * 0.12), X(p, q[0]), Y(p, q[1]));
    last = q;
  }
  ctx.closePath();
  ink(p);
  if (near) {
    ctx.fillStyle = film(p, 0.25);
    ctx.fill();
  }
  ctx.strokeStyle = p.dark;
  for (const q of edge) {
    path(p, [sh, q]);
    ctx.stroke();
  }
  ctx.lineWidth = Math.max(1, p.h / 13);
  ctx.beginPath();
  ctx.moveTo(X(p, sh[0]), Y(p, sh[1]));
  ctx.quadraticCurveTo(X(p, lead[0]), Y(p, lead[1]), X(p, tip[0]), Y(p, tip[1]));
  ctx.stroke();
  thin(p);
  ctx.strokeStyle = p.line;
  ctx.globalAlpha = 1;
}
/** Feathers fanned from an arm. */
function plumes(p: Pen, sh: P, tip: P, n: number, near: boolean): void {
  const { ctx } = p;
  ctx.globalAlpha = near ? 1 : 0.6;
  const wrist = mix(sh, tip, 0.55);
  for (let i = n; i >= 0; i--) {
    const f = i / n;
    const from = f < 0.5 ? mix(sh, wrist, f * 2) : wrist;
    const to: P = f < 0.5 ? [from[0] - 210, from[1] + (tip[1] - sh[1]) * 0.12 - 60] : [wrist[0] - 230 + (tip[0] - wrist[0] + 230) * (f * 2 - 1), wrist[1] + (tip[1] - wrist[1]) * (f * 1.6 - 0.6)];
    ctx.fillStyle = i % 2 ? p.light : p.dark;
    const m = mix(from, to, 0.55);
    ctx.beginPath();
    ctx.moveTo(X(p, from[0]), Y(p, from[1]));
    ctx.quadraticCurveTo(X(p, m[0] + 45), Y(p, m[1] + 60), X(p, to[0]), Y(p, to[1]));
    ctx.quadraticCurveTo(X(p, m[0] - 45), Y(p, m[1] - 60), X(p, from[0]), Y(p, from[1]));
    ink(p);
  }
  ctx.strokeStyle = p.dark;
  ctx.lineWidth = Math.max(1.2, p.h / 9);
  path(p, [sh, wrist]);
  ctx.stroke();
  thin(p);
  ctx.strokeStyle = p.line;
  ctx.globalAlpha = 1;
}
/** A glassy insect wing with its veins. */
function pane(p: Pen, at: P, tip: P, wide: number, near: boolean): void {
  const { ctx } = p;
  const [dx, dy] = [tip[0] - at[0], tip[1] - at[1]];
  const k = p.L / p.H;
  const len = Math.hypot(dx * k, dy) || 1;
  // Across the wing, in the same measure along both axes.
  const [nx, ny] = [(-dy / len / k) * wide, ((dx * k) / len) * wide];
  const m = mix(at, tip, 0.62);
  ctx.globalAlpha = near ? 0.92 : 0.5;
  ctx.fillStyle = film(p, 0.42);
  ctx.beginPath();
  ctx.moveTo(X(p, at[0]), Y(p, at[1]));
  ctx.quadraticCurveTo(X(p, m[0] + nx), Y(p, m[1] + ny), X(p, tip[0]), Y(p, tip[1]));
  ctx.quadraticCurveTo(X(p, m[0] - nx), Y(p, m[1] - ny), X(p, at[0]), Y(p, at[1]));
  ink(p);
  if (near && p.h > 12) {
    ctx.strokeStyle = p.dark;
    for (const f of [-0.35, 0, 0.35]) {
      path(p, [at, [m[0] + nx * f, m[1] + ny * f], mix(m, tip, 0.8)]);
      ctx.stroke();
    }
    ctx.strokeStyle = p.line;
  }
  ctx.globalAlpha = 1;
}

/** Drives this file draws in their plain form too (the older ones keep their old picture). */
export const AIR_DRIVES: ReadonlySet<string> = new Set(['m_wide', 'm_rotor', 'm_jet', 'b_beat', 'b_skin']);
/** Whether a drive in a form is drawn here. */
export const airDrawn = (drive: string, form: number): boolean => AIR_DRIVES.has(drive) || (form > 0 && (drive === 'm_prop' || drive === 'b_wings'));

/** One pass of a flying drive: the far side (behind the body) or the near one. */
export function airDrive(p: Pen, drive: string, form: number, near: boolean): void {
  const { ctx } = p;
  const n = p.mark ? p.mark.prongs : 3;
  const sweep = p.mark ? { axial: 0, radial: 30, chain: -20, offset: 60 }[p.mark.layout] : 0;
  const beat = (m: number, q = 0) => Math.sin(p.t * p.k(m) + q);
  thin(p);
  ctx.strokeStyle = p.line;
  const tail = (x = -500) => {
    if (near) fin(p, [[x + 110, 380], [x - 10, 940], [x - 80, 920], [x, 330]]);
    if (near) fin(p, [[x + 80, 330], [x - 110, 240], [x - 100, 180], [x + 40, 250]]);
  };
  switch (`${drive}${form}`) {
    case 'm_prop1':
      // A pusher with a small wing at the nose.
      plane(p, { root: [-40, -270], y: 250, tip: [-240 - sweep, -350 - sweep], span: 700 }, near);
      plane(p, { root: [430, 340], y: 260, tip: [370, 310], span: 330 }, near);
      if (near) {
        fin(p, [[-330, 380], [-430, 860], [-490, 850], [-470, 330]]);
        prop(p, -560, 200, 380);
      }
      return;
    case 'm_prop2':
      if (!near) prop(p, 210, 560, 230, 1);
      plane(p, { root: [150, -110], y: 300, tip: [20 - sweep, -100 - sweep], span: 760 }, near);
      if (near) {
        pod(p, 90, -60, 210, 170);
        prop(p, 210, -60, 250);
        tail();
      } else pod(p, 90, 560, 190, 140);
      return;
    case 'm_wide0':
    case 'm_wide1': {
      const y = 430;
      const knee = form ? 210 : 0;
      if (!near) prop(p, 250, y + 420 + knee * 0.3, 240, 1);
      plane(p, { root: [210, -130], y, tip: [120 - sweep, -60 - sweep], span: near ? 1080 : 1000, ...(knee ? { knee } : {}) }, near);
      if (near) {
        pod(p, 130, y - 420 + knee, 230, 180);
        prop(p, 260, y - 420 + knee, 270);
        tail(-520);
      }
      return;
    }
    case 'm_wide2':
      // Two wings one above the other, struts between them.
      plane(p, { root: [170, -90], y: 30, tip: [90 - sweep, -110 - sweep], span: 620 }, near);
      if (near) {
        ctx.strokeStyle = '#3d4347';
        for (const f of [0.35, 0.8]) {
          path(p, [[120 - f * 90, 30 - f * 620], [120 - f * 90, 640 - f * 620]]);
          ctx.stroke();
        }
        ctx.strokeStyle = p.line;
      }
      plane(p, { root: [190, -70], y: 640, tip: [110 - sweep, -90 - sweep], span: 700 }, near);
      if (near) {
        tail(-520);
        prop(p, 545, 170, 400);
      }
      return;
    case 'm_rotor0':
      if (!near) {
        // Tail boom and its small rotor, skids.
        fin(p, [[-330, 300], [-760, 330], [-790, 560], [-830, 560], [-810, 250], [-330, 100]]);
        ctx.strokeStyle = '#4a5157';
        path(p, [[-250, -330], [280, -330], [340, -270]]);
        ctx.stroke();
        path(p, [[-150, -100], [-170, -330]]);
        ctx.stroke();
        path(p, [[180, -100], [200, -330]]);
        ctx.stroke();
        ctx.strokeStyle = p.line;
        return;
      }
      mast(p, 20, 420, 800);
      pod(p, 0, 520, 260, 170);
      disc(p, 20, 820, 760, Math.max(2, n));
      prop(p, -800, 420, 190);
      return;
    case 'm_rotor1':
      if (!near) return;
      for (const [x, y] of [[-340, 780], [340, 640]] as const) {
        mast(p, x, 250, y);
        pod(p, x, y - 130, 130, 130);
        disc(p, x, y, 430, Math.max(2, n - 1), x < 0 ? -1 : 1);
      }
      return;
    case 'm_rotor2':
      // Four on arms: two behind, two before.
      for (const x of [-430, 430]) {
        const y = near ? 230 : 640;
        ctx.strokeStyle = '#4a5157';
        ctx.lineWidth = Math.max(1.2, p.h / 12);
        path(p, [[x * 0.4, 260], [x, y - 90]]);
        ctx.stroke();
        thin(p);
        ctx.strokeStyle = p.line;
        pod(p, x, y - 90, 80, 150);
        disc(p, x, y, 300, 2, x < 0 ? -1 : 1);
      }
      return;
    case 'm_jet0':
    case 'm_jet1':
    case 'm_jet2': {
      const delta = form === 1;
      if (delta) plane(p, { root: [260, -440], y: 180, tip: [-360 - sweep, -450 - sweep], span: 640 }, near);
      else plane(p, { root: [140, -110], y: 200, tip: [-220 - sweep, -320 - sweep], span: 760 }, near);
      if (!near) return;
      if (form === 2) for (const y of [330, 60]) {
        flame(p, -500, y);
        pod(p, -350, y, 290, 190);
      }
      else {
        flame(p, -520, 160);
        pod(p, delta ? -330 : -180, delta ? 330 : 0, 330, 200);
        ctx.fillStyle = '#15181b';
        ctx.beginPath();
        ctx.ellipse(X(p, delta ? -170 : -20), Y(p, delta ? 330 : 0), X(p, 14), p.H * 0.085, 0, 0, TAU);
        ctx.fill();
      }
      fin(p, [[-300, 380], [-520, 1000], [-600, 1000], [-520, 300]]);
      if (!delta) fin(p, [[-420, 260], [-620, 130], [-660, 130], [-540, 250]]);
      return;
    }
    case 'b_wings1': {
      const b = beat(2.2) * 420;
      plumes(p, [130, 520], [-160, 1250 + b * (near ? 1 : 0.9) + (near ? 0 : 120)], 4 + n, near);
      if (near) for (let i = 0; i < n; i++) fin(p, [[-430, 520], [-680 + i * 14, 640 - i * 90], [-660 + i * 14, 590 - i * 90]]);
      return;
    }
    case 'b_wings2': {
      const b = beat(2.2) * 440;
      web(p, [150, 540], [-60, 1330 + b + (near ? 0 : 140)], [-360, 480], 1 + n, near);
      if (near) fin(p, [[-450, 520], [-640, 440], [-600, 380]]);
      return;
    }
    case 'b_beat0':
      pane(p, [90, 660], [-240, 1330 + beat(5) * 330 + (near ? 0 : 140)], 210, near);
      pane(p, [40, 640], [-420, 1000 + beat(5, 0.7) * 260 + (near ? 0 : 110)], 150, near);
      if (near) stalks(p);
      return;
    case 'b_beat1':
      // Two long narrow pairs, the hind one half a beat behind.
      pane(p, [190, 660], [260 - sweep, 1560 + beat(5) * 260 + (near ? 0 : 120)], 130, near);
      pane(p, [-20, 660], [-210 - sweep, 1480 + beat(5, Math.PI) * 260 + (near ? 0 : 120)], 140, near);
      if (near) {
        ctx.strokeStyle = p.dark;
        ctx.lineWidth = Math.max(1.4, p.h / 8);
        path(p, [[-420, 520], [-790, 560]]);
        ctx.stroke();
        thin(p);
        ctx.strokeStyle = p.line;
        stalks(p);
      }
      return;
    case 'b_beat2': {
      // Hard covers held up, the soft pair works under them.
      pane(p, [60, 640], [-400, 1100 + beat(5) * 340 + (near ? 0 : 110)], 220, near);
      ctx.globalAlpha = near ? 1 : 0.65;
      fill(p, 600, 1400);
      ctx.beginPath();
      ctx.moveTo(X(p, 150), Y(p, 650));
      ctx.quadraticCurveTo(X(p, 130), Y(p, near ? 1330 : 1420), X(p, -190), Y(p, near ? 1400 : 1500));
      ctx.quadraticCurveTo(X(p, -40), Y(p, 1040), X(p, 60), Y(p, 640));
      ctx.closePath();
      ink(p);
      ctx.globalAlpha = 1;
      if (near) stalks(p);
      return;
    }
    case 'b_skin0':
    case 'b_skin2': {
      // One long finger carries the skin from the shoulder to the hip; or a kite of many ribs.
      const b = beat(0.8) * 90;
      const kite = form === 2;
      web(p, [260, 520], kite ? [-60, near ? -520 - b : 1500 + b] : [-330, near ? -640 - b : 1560 + b], [-430, 480], kite ? 3 + n : 2, near, 0.8);
      if (near) fin(p, [[-440, 540], [-690, 620], [-650, 430]]);
      return;
    }
    case 'b_skin1': {
      // A ray: the body runs out into its wings, a wave goes through them.
      const b = beat(1) * 130;
      ctx.globalAlpha = near ? 1 : 0.65;
      fill(p, near ? -600 : 500, near ? 600 : 1500);
      ctx.beginPath();
      ctx.moveTo(X(p, 420), Y(p, 480));
      ctx.quadraticCurveTo(X(p, 200), Y(p, near ? 180 : 860), X(p, -120), Y(p, near ? -620 - b : 1500 + b));
      ctx.quadraticCurveTo(X(p, -180), Y(p, near ? 120 : 900), X(p, -470), Y(p, 480));
      ctx.closePath();
      ink(p);
      ctx.globalAlpha = 1;
      if (near) {
        ctx.fillStyle = film(p, 0.8);
        for (let i = 0; i < n; i++) {
          ctx.beginPath();
          ctx.arc(X(p, 130 - i * 110), Y(p, 330 - i * 60), p.H * 0.045, 0, TAU);
          ctx.fill();
        }
        ctx.strokeStyle = p.dark;
        ctx.lineWidth = Math.max(1, p.h / 15);
        ctx.beginPath();
        ctx.moveTo(X(p, -450), Y(p, 490));
        ctx.quadraticCurveTo(X(p, -620), Y(p, 520 + b * 0.7), X(p, -800), Y(p, 420));
        ctx.stroke();
        thin(p);
        ctx.strokeStyle = p.line;
      }
      return;
    }
  }
}
/** Legs drawn up under a flying body. */
function stalks(p: Pen): void {
  p.ctx.strokeStyle = p.dark;
  for (let i = 0; i < 3; i++) {
    path(p, [[150 - i * 130, 400], [100 - i * 130, 190], [20 - i * 130, 90 + (i % 2) * 50]]);
    p.ctx.stroke();
  }
  p.ctx.strokeStyle = p.line;
}

/** Bodies of aircraft in other silhouettes, about the skin of the plain ones. */
export function airHull(p: Pen, hull: string, form: number): HullForm | null {
  const { ctx } = p;
  const canopy = (x: number, y: number, rx: number, ry: number) => {
    ctx.fillStyle = p.glass;
    ctx.beginPath();
    ctx.ellipse(X(p, x), Y(p, y), X(p, rx), (p.H * ry) / 1000, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
  };
  const eye = (x: number, y: number, r: number) => {
    ctx.fillStyle = '#f2f0d8';
    ctx.beginPath();
    ctx.arc(X(p, x), Y(p, y), (p.H * r) / 1000, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(X(p, x + 6), Y(p, y), (p.H * r) / 2200, 0, TAU);
    ctx.fill();
  };
  switch (`${hull}${form}`) {
    case 'm_airframe1':
      // A needle: long nose, thin tail.
      return {
        outline: () => {
          ctx.moveTo(X(p, 620), Y(p, 160));
          ctx.quadraticCurveTo(X(p, 300), Y(p, 470), X(p, -40), Y(p, 440));
          ctx.quadraticCurveTo(X(p, -330), Y(p, 400), X(p, -560), Y(p, 290));
          ctx.lineTo(X(p, -560), Y(p, 190));
          ctx.quadraticCurveTo(X(p, -200), Y(p, -90), X(p, 100), Y(p, -100));
          ctx.quadraticCurveTo(X(p, 380), Y(p, -60), X(p, 620), Y(p, 160));
          ctx.closePath();
        },
        over: () => canopy(280, 330, 100, 90),
      };
    case 'm_airframe2':
      // A cabin on a boom.
      return {
        outline: () => {
          ctx.moveTo(X(p, 490), Y(p, 170));
          ctx.bezierCurveTo(X(p, 470), Y(p, 520), X(p, 120), Y(p, 500), X(p, -60), Y(p, 440));
          ctx.lineTo(X(p, -540), Y(p, 320));
          ctx.lineTo(X(p, -540), Y(p, 230));
          ctx.lineTo(X(p, -140), Y(p, 90));
          ctx.bezierCurveTo(X(p, 0), Y(p, -170), X(p, 430), Y(p, -170), X(p, 490), Y(p, 170));
          ctx.closePath();
        },
        over: () => {
          ctx.fillStyle = p.glass;
          path(p, [[180, 440], [330, 400], [455, 200], [190, 170]]);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        },
      };
    case 'b_glider1':
      // A bird: breast, neck, beak.
      return {
        outline: () => {
          ctx.moveTo(X(p, -480), Y(p, 520));
          ctx.quadraticCurveTo(X(p, -160), Y(p, 760), X(p, 180), Y(p, 680));
          ctx.quadraticCurveTo(X(p, 300), Y(p, 820), X(p, 410), Y(p, 780));
          ctx.quadraticCurveTo(X(p, 480), Y(p, 740), X(p, 470), Y(p, 660));
          ctx.quadraticCurveTo(X(p, 330), Y(p, 330), X(p, 40), Y(p, 270));
          ctx.quadraticCurveTo(X(p, -280), Y(p, 330), X(p, -480), Y(p, 520));
          ctx.closePath();
        },
        over: () => {
          ctx.fillStyle = p.accent;
          path(p, [[455, 760], [590, 660], [465, 650]]);
          ctx.closePath();
          ink(p);
          eye(410, 710, 60);
        },
      };
    case 'b_glider2':
      // An insect: head, chest, a long belly.
      return {
        outline: () => {
          for (const [x, y, a, b] of [[-270, 470, 230, 150], [90, 530, 170, 210], [340, 520, 110, 160]] as const) {
            ctx.moveTo(X(p, x + a), Y(p, y));
            ctx.ellipse(X(p, x), Y(p, y), X(p, a), (p.H * b) / 1000, 0, 0, TAU);
          }
        },
        over: () => {
          eye(380, 570, 110);
          ctx.strokeStyle = p.dark;
          path(p, [[400, 660], [480, 880], [570, 900]]);
          ctx.stroke();
          ctx.strokeStyle = p.detail;
          for (let i = 0; i < 3; i++) {
            path(p, [[-190 - i * 90, 600], [-205 - i * 90, 350]]);
            ctx.stroke();
          }
          ctx.strokeStyle = p.line;
        },
      };
    default:
      return null;
  }
}

/** Stub wings and holds under the belly, as slot parts and as further pieces (each on its own mount, designCore `mountOf`). */
export function airPiece(p: Pen, part: string): boolean {
  const { ctx } = p;
  const box = (x: number, y: number, w: number, h: number, r: number) => rr(ctx, X(p, x - w / 2), Y(p, y + h / 2), X(p, w), (p.H * h) / 1000, (p.H * r) / 1000);
  switch (part) {
    case 'm_hold':
      fill(p, -190, 30);
      box(-60, -80, 380, 220, 90);
      ink(p);
      ctx.strokeStyle = p.detail;
      for (const x of [-150, -60, 30]) {
        path(p, [[x, 10], [x, -170]]);
        ctx.stroke();
      }
      ctx.strokeStyle = p.line;
      ctx.fillStyle = p.accent;
      box(-60, -80, 300, 30, 8);
      ctx.fill();
      return true;
    case 'b_pouch':
      ctx.fillStyle = shade(ctx, 0, Y(p, 70), Y(p, -190), 'rgba(240,214,140,0.9)', p.dark);
      ctx.beginPath();
      ctx.moveTo(X(p, -230), Y(p, 40));
      ctx.quadraticCurveTo(X(p, -170), Y(p, -240 + Math.sin(p.t * p.k(0.6)) * 25), X(p, -20), Y(p, -180));
      ctx.quadraticCurveTo(X(p, 90), Y(p, -140), X(p, 110), Y(p, 60));
      ctx.closePath();
      ink(p);
      return true;
    case 'm_wing':
      fill(p, 500, 620);
      path(p, [[90, 540], [40, 605], [-130, 605], [-170, 515]]);
      ctx.closePath();
      ink(p);
      ctx.fillStyle = p.accent;
      path(p, [[-130, 605], [-170, 515], [-140, 515], [-100, 605]]);
      ctx.closePath();
      ctx.fill();
      return true;
    case 'b_winglet':
      ctx.fillStyle = film(p, 0.55);
      ctx.beginPath();
      ctx.moveTo(X(p, 60), Y(p, 520));
      ctx.quadraticCurveTo(X(p, -40), Y(p, 660), X(p, -220), Y(p, 620 + Math.sin(p.t * p.k(2)) * 30));
      ctx.quadraticCurveTo(X(p, -120), Y(p, 500), X(p, 60), Y(p, 520));
      ctx.closePath();
      ink(p);
      return true;
    default:
      return false;
  }
}
