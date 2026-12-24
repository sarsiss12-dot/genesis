/**
 * ARAÇ-TASARIM-2: the drawn forms of the slot parts (designCore.FORMS) and the ornaments (sim/pieces.ts), in the strokes and
 * materials of vehicleArt.ts. Local frame of a vehicle: x forward, y down on the canvas; `X`/`Y` take permille of the body as
 * the design data does (y up). Nothing here is read by the simulation.
 */
import type { RaceMark } from '../sim/raceMark';
import type { SiteArt, VehicleLook } from '../sim/types';

/** What every stroke of one vehicle shares. */
export interface Pen {
  ctx: CanvasRenderingContext2D;
  h: number;
  L: number;
  H: number;
  baseY: number;
  light: string;
  dark: string;
  rim: string;
  detail: string;
  glass: string;
  line: string;
  accent: string;
  bio: boolean;
  mark: RaceMark | null;
  art: SiteArt | null;
  /** Phase of the running gear (0 while standing), and of the sensors (0 while neither moving nor working). */
  t: number;
  tw: number;
  /** Multiplier of a phase; whole numbers when the picture has to loop. */
  k: (m: number) => number;
}
export const TAU = Math.PI * 2;
const X = (p: Pen, v: number) => (p.L * v) / 1000;
const Y = (p: Pen, v: number) => p.baseY - (p.H * v) / 1000;

export function shade(ctx: CanvasRenderingContext2D, x0: number, y0: number, y1: number, light: string, dark: string): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x0, y1);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  return g;
}
export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  sub(ctx, x, y, w, h, k);
}
function sub(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number): void {
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}
const poly = (p: Pen, pts: readonly (readonly [number, number])[], close = true) => {
  pts.forEach(([x, y], i) => (i ? p.ctx.lineTo(X(p, x), Y(p, y)) : p.ctx.moveTo(X(p, x), Y(p, y))));
  if (close) p.ctx.closePath();
};
const oval = (p: Pen, x: number, y: number, rx: number, ry: number) => {
  p.ctx.moveTo(X(p, x + rx), Y(p, y));
  p.ctx.ellipse(X(p, x), Y(p, y), X(p, rx), (p.H * ry) / 1000, 0, 0, TAU);
  p.ctx.closePath();
};
const body = (p: Pen, y0: number, y1: number, light = p.light, dark = p.dark) => (p.ctx.fillStyle = shade(p.ctx, 0, Y(p, y1), Y(p, y0), light, dark));
const ink = (p: Pen) => {
  p.ctx.fill();
  p.ctx.stroke();
};
const curve = (p: Pen, a: readonly [number, number], c: readonly [number, number], b: readonly [number, number]) => {
  p.ctx.beginPath();
  p.ctx.moveTo(X(p, a[0]), Y(p, a[1]));
  p.ctx.quadraticCurveTo(X(p, c[0]), Y(p, c[1]), X(p, b[0]), Y(p, b[1]));
  p.ctx.stroke();
};

export interface HullForm {
  /** Path of the silhouette (no beginPath): filled, stroked, and the clip of the material layer. */
  outline: () => void;
  /** Glass, head and limbs over it. */
  over?: () => void;
  /** Behind it. */
  under?: () => void;
}
/** Another silhouette of a hull with about the same skin as the plain one (parts and pieces sit on both). */
export function hullForm(p: Pen, hull: string, form: number): HullForm | null {
  const { ctx } = p;
  const pane = (pts: readonly (readonly [number, number])[]) => {
    ctx.fillStyle = p.glass;
    ctx.beginPath();
    poly(p, pts);
    ctx.fill();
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
    case 'm_frame1':
      return { outline: () => poly(p, [[-500, -100], [-500, 620], [-70, 650], [-10, 960], [350, 1000], [460, 620], [500, 300], [500, -100]]), over: () => pane([[230, 900], [345, 920], [440, 620], [230, 620]]) };
    case 'm_frame2':
      return {
        outline: () => {
          poly(p, [[-500, -100], [-500, 260], [500, 260], [500, -100]]);
          poly(p, [[90, 200], [90, 760], [190, 900], [350, 900], [470, 560], [470, 200]]);
          poly(p, [[-500, 200], [-500, 650], [-440, 650], [-440, 200]]);
        },
        under: () => {
          ctx.lineWidth = Math.max(1, p.h / 14);
          ctx.strokeStyle = p.dark;
          ctx.beginPath();
          poly(p, [[-470, 640], [110, 640]], false);
          for (let k = 0; k < 4; k++) poly(p, [[-440 + k * 135, 200], [-372 + k * 135, 640], [-305 + k * 135, 200]], false);
          ctx.stroke();
          ctx.lineWidth = Math.max(0.8, p.h / 22);
          ctx.strokeStyle = p.line;
        },
        over: () => pane([[250, 820], [340, 820], [430, 560], [250, 560]]),
      };
    case 'm_frame3':
      return { outline: () => poly(p, [[-500, -100], [-500, 520], [-290, 520], [-290, 660], [-10, 660], [-10, 840], [270, 840], [370, 560], [500, 470], [500, -100]]), over: () => pane([[90, 780], [250, 780], [330, 560], [90, 560]]) };
    case 'm_light1':
      return {
        outline: () => {
          poly(p, [[-500, 500], [-280, 780], [160, 880], [500, 280], [420, -100], [-460, -100]]);
          poly(p, [[-400, 640], [-470, 1120], [-390, 1120], [-190, 790]]);
        },
        over: () => pane([[140, 800], [360, 440], [80, 500]]),
      };
    case 'm_light2':
      return { outline: () => poly(p, [[-500, 330], [-330, 780], [120, 860], [380, 660], [500, 300], [400, -100], [-400, -100]]), over: () => pane([[60, 780], [130, 790], [340, 620], [380, 470], [60, 520]]) };
    case 'm_sealed1':
      return {
        outline: () => {
          ctx.moveTo(X(p, 500), Y(p, 240));
          ctx.bezierCurveTo(X(p, 500), Y(p, 640), X(p, 200), Y(p, 690), X(p, -20), Y(p, 620));
          ctx.quadraticCurveTo(X(p, -330), Y(p, 500), X(p, -500), Y(p, 270));
          ctx.quadraticCurveTo(X(p, -330), Y(p, -40), X(p, -20), Y(p, -150));
          ctx.bezierCurveTo(X(p, 200), Y(p, -210), X(p, 500), Y(p, -160), X(p, 500), Y(p, 240));
          ctx.closePath();
        },
        over: () => {
          ctx.fillStyle = p.glass;
          ctx.beginPath();
          ctx.ellipse(X(p, 350), Y(p, 330), X(p, 90), p.H * 0.16, 0, 0, TAU);
          ctx.fill();
          ctx.stroke();
        },
      };
    case 'm_sealed2':
      return {
        outline: () => {
          sub(ctx, X(p, -140), Y(p, 780), X(p, 270), p.H * 0.4, p.H * 0.1);
          oval(p, -30, 430, 470, 220);
          oval(p, 30, 20, 470, 200);
        },
        over: () => {
          for (const y of [450, 30]) {
            ctx.fillStyle = p.glass;
            ctx.beginPath();
            ctx.ellipse(X(p, 350), Y(p, y), X(p, 45), p.H * 0.08, 0, 0, TAU);
            ctx.fill();
          }
        },
      };
    case 'b_carapace1':
      return {
        outline: () => {
          oval(p, -250, 480, 250, 460);
          oval(p, 120, 440, 160, 380);
          oval(p, 370, 400, 120, 280);
        },
        over: () => {
          ctx.strokeStyle = p.dark;
          ctx.lineWidth = Math.max(1, p.h / 14);
          curve(p, [450, 330], [540, 280], [510, 160]);
          curve(p, [440, 260], [500, 200], [470, 110]);
          ctx.lineWidth = Math.max(0.8, p.h / 22);
          ctx.strokeStyle = p.line;
          eye(425, 500, 80);
        },
      };
    case 'b_carapace2':
      return {
        outline: () => {
          ctx.moveTo(X(p, -480), Y(p, 170));
          ctx.bezierCurveTo(X(p, -470), Y(p, 1160), X(p, 390), Y(p, 1160), X(p, 420), Y(p, 170));
          ctx.closePath();
          oval(p, 455, 270, 90, 190);
          sub(ctx, X(p, -440), Y(p, 190), X(p, 830), p.H * 0.2, p.H * 0.1);
        },
        over: () => {
          ctx.strokeStyle = p.detail;
          for (let k = 0; k < 3; k++) curve(p, [-430 + k * 270, 210], [-300 + k * 270, 820 - Math.abs(k - 1) * 130], [-170 + k * 270, 210]);
          ctx.strokeStyle = p.line;
          eye(490, 330, 60);
        },
      };
    case 'b_carapace3':
      return {
        outline: () => {
          for (let i = 0; i < 6; i++) oval(p, -430 + i * 165, 440 + (i % 2) * 40, 105, 420 - Math.abs(i - 2) * 28);
        },
        over: () => eye(440, 520, 70),
      };
    case 'b_lamina1':
      return {
        outline: () => {
          ctx.moveTo(X(p, -500), Y(p, 380));
          ctx.bezierCurveTo(X(p, -440), Y(p, 860), X(p, -80), Y(p, 780), X(p, 190), Y(p, 790));
          ctx.quadraticCurveTo(X(p, 300), Y(p, 860), X(p, 350), Y(p, 1160));
          ctx.quadraticCurveTo(X(p, 480), Y(p, 1290), X(p, 610), Y(p, 1010));
          ctx.quadraticCurveTo(X(p, 520), Y(p, 930), X(p, 460), Y(p, 940));
          ctx.quadraticCurveTo(X(p, 440), Y(p, 480), X(p, 330), Y(p, 60));
          ctx.quadraticCurveTo(X(p, -40), Y(p, -90), X(p, -380), Y(p, 40));
          ctx.closePath();
        },
        under: () => {
          ctx.strokeStyle = p.dark;
          ctx.lineWidth = Math.max(1.2, p.h / 9);
          curve(p, [-470, 420], [-590, 460 + Math.sin(p.t * p.k(1)) * 60], [-620, 160]);
          ctx.lineWidth = Math.max(0.8, p.h / 22);
          ctx.strokeStyle = p.line;
        },
        over: () => eye(460, 1130, 60),
      };
    case 'b_lamina2':
      return {
        outline: () => {
          ctx.moveTo(X(p, -490), Y(p, 20));
          ctx.bezierCurveTo(X(p, -520), Y(p, 980), X(p, -140), Y(p, 1100), X(p, 60), Y(p, 760));
          ctx.quadraticCurveTo(X(p, 300), Y(p, 760), X(p, 470), Y(p, 420));
          ctx.quadraticCurveTo(X(p, 520), Y(p, 180), X(p, 400), Y(p, 0));
          ctx.quadraticCurveTo(X(p, 0), Y(p, -90), X(p, -490), Y(p, 20));
          ctx.closePath();
        },
        over: () => eye(420, 380, 60),
      };
    case 'b_mantle1':
      return {
        outline: () => {
          const w = Math.sin(p.t * p.k(0.8)) * 70;
          ctx.moveTo(X(p, 500), Y(p, 300));
          ctx.quadraticCurveTo(X(p, 260), Y(p, 700), X(p, -40), Y(p, 640));
          ctx.quadraticCurveTo(X(p, -300), Y(p, 560), X(p, -500), Y(p, 320));
          ctx.quadraticCurveTo(X(p, -260), Y(p, 200), X(p, -150), Y(p, -120 - w));
          ctx.quadraticCurveTo(X(p, 120), Y(p, 40), X(p, 500), Y(p, 300));
          ctx.closePath();
        },
        under: () => {
          ctx.strokeStyle = p.dark;
          ctx.lineWidth = Math.max(1, p.h / 16);
          curve(p, [-460, 320], [-640, 340 + Math.sin(p.t * p.k(1)) * 90], [-800, 250]);
          ctx.lineWidth = Math.max(0.8, p.h / 22);
          ctx.strokeStyle = p.line;
        },
        over: () => eye(370, 400, 60),
      };
    case 'b_mantle2':
      return {
        outline: () => {
          oval(p, 20, 310, 480, 350);
          ctx.moveTo(X(p, -180), Y(p, 600));
          ctx.quadraticCurveTo(X(p, -60), Y(p, 1040), X(p, -240), Y(p, 1060));
          ctx.lineTo(X(p, 120), Y(p, 640));
          ctx.closePath();
        },
        over: () => {
          ctx.strokeStyle = p.detail;
          for (const x of [250, 210]) curve(p, [x, 560], [x - 60, 320], [x, 80]);
          ctx.strokeStyle = p.line;
          eye(370, 400, 80);
        },
      };
    case 'b_mantle3':
      return {
        outline: () => {
          ctx.moveTo(X(p, -500), Y(p, 330));
          ctx.quadraticCurveTo(X(p, -240), Y(p, 740), X(p, 150), Y(p, 640));
          ctx.quadraticCurveTo(X(p, 230), Y(p, 320), X(p, 150), Y(p, 10));
          ctx.quadraticCurveTo(X(p, -240), Y(p, -80), X(p, -500), Y(p, 330));
          ctx.closePath();
          oval(p, 260, 320, 130, 230);
        },
        over: () => {
          ctx.strokeStyle = p.dark;
          ctx.lineWidth = Math.max(1, p.h / 13);
          for (let k = 0; k < 4; k++) curve(p, [350, 430 - k * 75], [480, 470 - k * 100 + Math.sin(p.t * p.k(1) + k) * 60], [600 + (k % 2) * 60, 400 - k * 130]);
          ctx.lineWidth = Math.max(0.8, p.h / 22);
          ctx.strokeStyle = p.line;
          eye(280, 400, 70);
        },
      };
    default:
      return null;
  }
}

function wheel(p: Pen, x: number, y: number, r: number, disc = false): void {
  const { ctx } = p;
  ctx.fillStyle = shade(ctx, x, y - r, y + r, '#55595e', '#1c1e21');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ink(p);
  const a0 = p.t * p.k(0.9);
  if (disc) {
    ctx.fillStyle = shade(ctx, x, y - r, y + r, p.light, p.dark);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.66, 0, TAU);
    ink(p);
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a0) * r * 0.42, y + Math.sin(a0) * r * 0.42, r * 0.14, 0, TAU);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = a0 + (k * TAU) / 3;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
  }
  ctx.stroke();
}
interface Gait {
  pairs: number;
  /** Knee and foot from the hip (permille), size of the step, thickness (of the height). */
  knee: readonly [number, number];
  foot: readonly [number, number];
  thick: number;
  spread?: boolean;
}
function legs(p: Pen, g: Gait): void {
  const { ctx, H, L } = p;
  const thick = Math.max(1, (p.h * g.thick) / 100);
  for (const side of [1, 0]) {
    ctx.strokeStyle = p.dark;
    ctx.globalAlpha = side ? 1 : 0.55;
    for (let i = 0; i < g.pairs; i++) {
      const u = g.pairs > 1 ? i / (g.pairs - 1) : 0.5;
      const out = g.spread ? (u < 0.5 ? -1 : 1) : 1;
      const x = -L * 0.32 + u * L * 0.62 + (side ? 0 : L * 0.05);
      const ph = p.t * p.k(1.4) + (i + side) * Math.PI;
      const swing = Math.sin(ph) * H * 0.22;
      const lift = Math.max(0, Math.cos(ph)) * H * 0.16 * (p.t ? 1 : 0);
      const hip = Y(p, 90);
      const knee = { x: x + X(p, g.knee[0]) * out + swing * 0.5, y: Y(p, g.knee[1]) - lift * 0.7 };
      const foot = { x: x + X(p, g.foot[0]) * out + swing, y: Y(p, g.foot[1]) - lift };
      ctx.lineWidth = thick * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, hip);
      ctx.lineTo(knee.x, knee.y);
      ctx.stroke();
      ctx.lineWidth = thick * 0.75;
      ctx.beginPath();
      ctx.moveTo(knee.x, knee.y);
      ctx.lineTo(foot.x, foot.y);
      ctx.stroke();
      ctx.fillStyle = side ? p.light : p.dark;
      ctx.beginPath();
      ctx.arc(knee.x, knee.y, thick * 0.7, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(foot.x + thick * 0.3, foot.y, thick * 0.9, thick * 0.4, 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = Math.max(0.8, p.h / 22);
  ctx.strokeStyle = p.line;
}
/** Forms of the slot parts other than the hull, drawn where the plain ones are. False: there is no such form. */
export function partForm(p: Pen, part: string, form: number): boolean {
  const { ctx, L, H, h } = p;
  const n = p.mark ? p.mark.prongs : 3;
  const r = (v: number) => (H * v) / 1000;
  switch (`${part}${form}`) {
    case 'm_wheels1': {
      const k = Math.min(3, Math.max(2, n - 1));
      for (let i = 0; i < k; i++) wheel(p, -L * 0.33 + (i * L * 0.66) / (k - 1), Y(p, -270), r(420));
      return true;
    }
    case 'm_wheels2':
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = Math.max(1, h / 12);
      ctx.beginPath();
      poly(p, [[-400, -460], [-280, -110], [-130, -300], [-20, -460]], false);
      poly(p, [[-130, -300], [130, -90], [370, -460]], false);
      ctx.stroke();
      ctx.lineWidth = Math.max(0.8, h / 22);
      ctx.strokeStyle = p.line;
      for (const x of [-400, -20, 370]) wheel(p, X(p, x), Y(p, -460), r(230));
      return true;
    case 'm_wheels3': {
      const k = Math.min(4, Math.max(2, n));
      for (let i = 0; i < k; i++) wheel(p, -L * 0.33 + (i * L * 0.66) / (k - 1), Y(p, -370), r(k > 3 ? 280 : 320), true);
      return true;
    }
    case 'm_tracks1':
      for (const x of [-270, 270]) {
        ctx.fillStyle = '#23272b';
        ctx.beginPath();
        poly(p, [[x, 30], [x + 190, -430], [x + 150, -550], [x - 150, -550], [x - 190, -430]]);
        ink(p);
        wheel(p, X(p, x), Y(p, -150), r(130));
        for (const d of [-110, 0, 110]) wheel(p, X(p, x + d), Y(p, -430), r(100));
      }
      return true;
    case 'm_tracks2':
      ctx.fillStyle = '#23272b';
      rr(ctx, X(p, -500), Y(p, 170), L, r(720), r(300));
      ink(p);
      for (let i = 0; i < 2 + n; i++) wheel(p, X(p, -360 + (i * 720) / (1 + n)), Y(p, -360), r(150));
      ctx.strokeStyle = p.accent;
      ctx.beginPath();
      poly(p, [[-330, 40], [330, 40]], false);
      ctx.stroke();
      ctx.strokeStyle = p.line;
      return true;
    case 'm_screw1':
    case 'm_screw2': {
      const a = Math.cos(p.t * p.k(4));
      for (const y of form === 1 ? [300] : [560, 60]) {
        const R = form === 1 ? 380 : 210;
        ctx.strokeStyle = '#2b2e31';
        ctx.lineWidth = Math.max(1, h / 11);
        ctx.beginPath();
        poly(p, [[-550, y - a * R], [-550, y + a * R]], false);
        ctx.stroke();
        ctx.lineWidth = Math.max(0.8, h / 22);
        ctx.strokeStyle = p.line;
        body(p, y - R, y + R);
        for (const s of [1, -1]) {
          rr(ctx, X(p, -610), Y(p, y + s * R) - r(45), X(p, 130), r(90), r(40));
          ink(p);
        }
      }
      return true;
    }
    case 'b_legs1':
      legs(p, { pairs: 3, knee: [40, 330], foot: [130, -720], thick: 9 });
      return true;
    case 'b_legs2':
      legs(p, { pairs: 2, knee: [-30, -300], foot: [0, -740], thick: 17 });
      return true;
    case 'b_legs3':
      legs(p, { pairs: 4, knee: [150, 120], foot: [90, -720], thick: 10, spread: true });
      return true;
    case 'b_fins1': {
      const f = Math.sin(p.t * p.k(2)) * 120;
      body(p, -200, 800);
      ctx.beginPath();
      ctx.moveTo(X(p, -440), Y(p, 330));
      ctx.quadraticCurveTo(X(p, -560), Y(p, 420), X(p, -680), Y(p, 900 + f));
      ctx.quadraticCurveTo(X(p, -590), Y(p, 310), X(p, -680), Y(p, -280 + f));
      ctx.quadraticCurveTo(X(p, -560), Y(p, 200), X(p, -440), Y(p, 290));
      ctx.closePath();
      ink(p);
      return true;
    }
    case 'b_fins2':
      body(p, -350, 200);
      ctx.beginPath();
      ctx.moveTo(X(p, 330), Y(p, 160));
      for (let i = 1; i <= 6; i++) ctx.lineTo(X(p, 330 - i * 115), Y(p, (i % 2 ? -260 : -120) + Math.sin(p.t * p.k(2) + i) * 90));
      ctx.lineTo(X(p, -430), Y(p, 220));
      ctx.closePath();
      ink(p);
      ctx.beginPath();
      poly(p, [[-440, 330], [-620, 620], [-570, 310], [-620, 20]]);
      ink(p);
      return true;
    case 'm_tank_s1':
    case 'm_tank_l1':
      for (const x of part === 'm_tank_s' ? [-350] : [-385, -290, -195]) {
        ctx.fillStyle = shade(ctx, 0, Y(p, 900), Y(p, 600), '#d9d3c4', '#7a7466');
        ctx.beginPath();
        ctx.arc(X(p, x), Y(p, 750), r(part === 'm_tank_s' ? 190 : 160), 0, TAU);
        ink(p);
      }
      return true;
    case 'm_tank_s2':
    case 'm_tank_l2': {
      const [x, w] = part === 'm_tank_s' ? [-460, 220] : [-460, 340];
      for (const y of [890, 740]) {
        ctx.fillStyle = shade(ctx, 0, Y(p, y), Y(p, y - 140), '#d9d3c4', '#7a7466');
        rr(ctx, X(p, x), Y(p, y), X(p, w), r(135), r(67));
        ink(p);
      }
      ctx.fillStyle = p.dark;
      for (const k of [0.25, 0.75]) ctx.fillRect(X(p, x + w * k) - r(20), Y(p, 900), r(40), r(310));
      return true;
    }
    case 'm_cargo1':
      ctx.fillStyle = 'rgba(138,122,85,0.35)';
      ctx.beginPath();
      poly(p, [[-480, 570], [-480, 950], [-60, 950], [-60, 570]]);
      ink(p);
      ctx.beginPath();
      for (let k = 0; k < 4; k++) poly(p, [[-480 + k * 105, 570], [-375 + k * 105, 950]], false);
      for (let k = 0; k < 4; k++) poly(p, [[-375 + k * 105, 570], [-480 + k * 105, 950]], false);
      ctx.stroke();
      return true;
    case 'm_cargo2':
      ctx.fillStyle = shade(ctx, 0, Y(p, 1000), Y(p, 570), '#b8a67a', '#6d5f41');
      ctx.beginPath();
      ctx.moveTo(X(p, -480), Y(p, 570));
      ctx.quadraticCurveTo(X(p, -480), Y(p, 990), X(p, -270), Y(p, 990));
      ctx.quadraticCurveTo(X(p, -60), Y(p, 990), X(p, -60), Y(p, 570));
      ctx.closePath();
      ink(p);
      for (const x of [-370, -270, -170]) curve(p, [x, 570], [x, 760], [x, 960]);
      return true;
    case 'b_fat1':
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = 'rgba(240,214,140,0.9)';
        ctx.beginPath();
        ctx.ellipse(X(p, -420 + k * 66), Y(p, 720 + (k % 2) * 60), X(p, 46), r(130 - k * 14) * (1 + Math.sin(p.t * p.k(0.6) + k) * 0.05), 0, 0, TAU);
        ink(p);
      }
      return true;
    case 'b_crop1':
      body(p, 570, 950);
      ctx.beginPath();
      ctx.moveTo(X(p, -470), Y(p, 900));
      ctx.bezierCurveTo(X(p, -490), Y(p, 480), X(p, -320), Y(p, 520), X(p, -270), Y(p, 700));
      ctx.bezierCurveTo(X(p, -210), Y(p, 480), X(p, -50), Y(p, 520), X(p, -70), Y(p, 900));
      ctx.quadraticCurveTo(X(p, -270), Y(p, 1010), X(p, -470), Y(p, 900));
      ctx.closePath();
      ink(p);
      return true;
    case 'm_thermal1':
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = k % 2 ? 'rgba(226,198,110,0.9)' : 'rgba(196,164,76,0.9)';
        ctx.beginPath();
        ctx.moveTo(X(p, -200 + k * 80), Y(p, 160));
        ctx.lineTo(X(p, -110 + k * 80), Y(p, 160));
        ctx.quadraticCurveTo(X(p, -120 + k * 80), Y(p, 40), X(p, -155 + k * 80), Y(p, 20));
        ctx.quadraticCurveTo(X(p, -195 + k * 80), Y(p, 50), X(p, -200 + k * 80), Y(p, 160));
        ctx.fill();
      }
      return true;
    case 'b_thick1':
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = '#d8ccb0';
        rr(ctx, X(p, -200 + k * 101), Y(p, 160 - (k % 2) * 20), X(p, 84), r(120), r(50));
        ink(p);
      }
      return true;
    case 'm_camera1':
      ctx.fillStyle = shade(ctx, 0, Y(p, 1130), Y(p, 900), p.light, p.dark);
      ctx.beginPath();
      ctx.ellipse(X(p, 150), Y(p, 930), X(p, 62), r(180), 0, Math.PI, 0);
      ctx.closePath();
      ink(p);
      ctx.fillStyle = '#1b1d1f';
      ctx.beginPath();
      ctx.arc(X(p, 185 + Math.sin(p.tw * p.k(0.5)) * 18), Y(p, 1010), r(62), 0, TAU);
      ink(p);
      return true;
    case 'm_engine1':
    case 'm_solvent1':
      ctx.fillStyle = shade(ctx, 0, Y(p, 850), Y(p, 350), '#5a5f65', '#26292c');
      for (let k = 0; k < 4; k++) {
        rr(ctx, X(p, -525), Y(p, 850 - k * 125), X(p, 95), r(105), r(35));
        ink(p);
      }
      if (p.t) {
        ctx.fillStyle = part === 'm_engine' ? 'rgba(255,170,60,0.7)' : 'rgba(170,200,255,0.6)';
        ctx.beginPath();
        ctx.ellipse(X(p, -590 - Math.abs(Math.sin(p.t * p.k(3))) * 40), Y(p, 600), X(p, 60), r(90), 0, 0, TAU);
        ctx.fill();
      }
      return true;
    case 'b_eyes1':
      ctx.fillStyle = shade(ctx, 0, Y(p, 950), Y(p, 680), '#c94f5f', '#4d1626');
      ctx.beginPath();
      ctx.ellipse(X(p, 360), Y(p, 800), X(p, 62), r(140), 0.25, 0, TAU);
      ink(p);
      ctx.strokeStyle = 'rgba(255,220,225,0.5)';
      for (const d of [-30, 0, 30]) curve(p, [330 + d, 880], [370 + d, 800], [340 + d, 720]);
      ctx.strokeStyle = p.line;
      return true;
    case 'b_eyes2':
      for (const [x, y, s] of [[310, 760, 60], [370, 830, 85], [430, 750, 60], [360, 700, 45]] as const) {
        ctx.fillStyle = '#f2f0d8';
        ctx.beginPath();
        ctx.arc(X(p, x), Y(p, y), r(s), 0, TAU);
        ink(p);
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(X(p, x) + r(s * 0.35), Y(p, y), r(s * 0.45), 0, TAU);
        ctx.fill();
      }
      return true;
    default:
      return false;
  }
}

/** The end motif of a people's roofs, worn small on the back of the hull. */
export function crest(ctx: CanvasRenderingContext2D, m: RaceMark, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  if (m.cap === 'dome') ctx.ellipse(x, y, w * 0.5, h * 0.7, 0, Math.PI, 0);
  else if (m.cap === 'sail') {
    ctx.moveTo(x - w * 0.6, y);
    ctx.quadraticCurveTo(x - w * 0.5, y - h * 1.5, x + w * 0.1, y - h * 1.5);
    ctx.lineTo(x + w * 0.5, y);
  } else {
    const n = m.cap === 'spire' ? 1 : m.cap === 'horns' ? 2 : m.prongs;
    for (let k = 0; k < n; k++) {
      const c = n === 1 ? x : x - w * 0.5 + (k * w) / (n - 1);
      const tall = m.cap === 'spire' ? 1.6 : m.cap === 'crest' ? 0.6 + (0.8 * k) / n : 1;
      const lean = m.cap === 'horns' ? (k ? 0.35 : -0.35) * w : m.cap === 'crown' ? 0 : -w * 0.15;
      const r = Math.min(w * 0.16, w / (n * 2));
      ctx.moveTo(c - r, y);
      ctx.lineTo(c + lean, y - h * tall);
      ctx.lineTo(c + r, y);
    }
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** An ornament in its own box: middle at (0,0), `w` x `h` pixels, x forward. */
export function drawOrnament(p: Pen, id: string, w: number, h: number): void {
  const { ctx } = p;
  const [l, t, r, b] = [-w / 2, -h / 2, w / 2, h / 2];
  const grad = (light = p.light, dark = p.dark) => (ctx.fillStyle = shade(ctx, 0, t, b, light, dark));
  const path = (...pts: number[]) => {
    ctx.moveTo(pts[0]! * w, pts[1]! * h);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]! * w, pts[i + 1]! * h);
  };
  const sway = (m: number, a: number) => Math.sin(p.t * p.k(m)) * a;
  ctx.strokeStyle = p.line;
  ctx.lineWidth = Math.max(0.7, p.h / 36);
  switch (id) {
    case 'd_lamp':
      ctx.fillStyle = '#33373b';
      rr(ctx, l, t, w * 0.6, h, w * 0.2);
      ink(p);
      ctx.fillStyle = 'rgba(255,240,180,0.95)';
      ctx.beginPath();
      ctx.ellipse(w * 0.15, 0, w * 0.35, h * 0.42, 0, 0, TAU);
      ink(p);
      return;
    case 'd_antenna':
      ctx.beginPath();
      path(0, 0.5, 0, -0.42);
      path(-0.5, -0.12, 0.5, -0.12);
      path(-0.35, -0.26, 0.35, -0.26);
      ctx.stroke();
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(0, t * 0.88, h * 0.06, 0, TAU);
      ink(p);
      return;
    case 'd_rail':
      ctx.strokeStyle = p.rim;
      ctx.lineWidth = Math.max(1, p.h / 18);
      ctx.beginPath();
      path(-0.5, 0.5, -0.5, -0.4, 0.5, -0.4, 0.5, 0.5);
      for (const x of [-0.25, 0, 0.25]) path(x, 0.5, x, -0.4);
      path(-0.5, 0.05, 0.5, 0.05);
      ctx.stroke();
      return;
    case 'd_plate':
      grad();
      rr(ctx, l, t, w, h, h * 0.12);
      ink(p);
      ctx.fillStyle = p.detail;
      for (const x of [-0.38, 0.38]) for (const y of [-0.32, 0.32]) ctx.fillRect(x * w - h * 0.04, y * h - h * 0.04, h * 0.08, h * 0.08);
      ctx.fillStyle = p.accent;
      ctx.fillRect(l + w * 0.2, -h * 0.06, w * 0.6, h * 0.12);
      return;
    case 'd_fin':
      grad();
      ctx.beginPath();
      path(-0.5, 0.5, -0.36, -0.5, -0.02, -0.46, 0.5, 0.5);
      ctx.closePath();
      ink(p);
      ctx.strokeStyle = p.accent;
      ctx.beginPath();
      path(-0.3, -0.22, 0.08, -0.22);
      ctx.stroke();
      return;
    case 'd_stack':
      ctx.fillStyle = shade(ctx, 0, t, b, '#6b7076', '#26292c');
      rr(ctx, l + w * 0.1, t, w * 0.8, h, w * 0.15);
      ink(p);
      rr(ctx, l, t, w, h * 0.14, w * 0.1);
      ink(p);
      if (p.t) {
        ctx.fillStyle = 'rgba(200,200,200,0.35)';
        for (let k = 0; k < 2; k++) {
          const u = (p.t / TAU + k / 2) % 1;
          ctx.beginPath();
          ctx.arc(-u * w * 2, t - h * (0.1 + u * 0.35), w * (0.3 + u * 0.5), 0, TAU);
          ctx.fill();
        }
      }
      return;
    case 'd_wheel':
      wheel({ ...p, t: 0 }, 0, 0, Math.min(w, h) / 2, true);
      return;
    case 'd_crate':
      ctx.fillStyle = shade(ctx, 0, t, b, '#a08c60', '#5c4f36');
      rr(ctx, l, t, w, h, h * 0.08);
      ink(p);
      ctx.beginPath();
      path(-0.5, -0.12, 0.5, -0.12);
      path(-0.12, -0.12, -0.12, 0.12, 0.12, 0.12, 0.12, -0.12);
      ctx.stroke();
      return;
    case 'd_port':
      ctx.fillStyle = p.dark;
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU);
      ink(p);
      ctx.fillStyle = p.glass;
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.32, h * 0.32, 0, 0, TAU);
      ctx.fill();
      return;
    case 'd_keel':
      grad(p.dark, '#15181b');
      ctx.beginPath();
      path(-0.5, -0.5, -0.36, 0.5, 0.2, 0.5, 0.5, -0.5);
      ctx.closePath();
      ink(p);
      return;
    case 'd_dome':
      ctx.fillStyle = p.glass;
      ctx.beginPath();
      ctx.ellipse(0, b * 0.8, w / 2, h * 0.85, 0, Math.PI, 0);
      ctx.closePath();
      ink(p);
      ctx.strokeStyle = p.rim;
      ctx.beginPath();
      ctx.ellipse(0, b * 0.8, w * 0.25, h * 0.85, 0, Math.PI, 0);
      ctx.stroke();
      return;
    case 'd_horn':
      ctx.fillStyle = shade(ctx, 0, t, b, '#f3ead2', '#9a8b67');
      ctx.beginPath();
      ctx.moveTo(l, b);
      ctx.quadraticCurveTo(l + w * 0.2, -h * 0.1, r, t);
      ctx.quadraticCurveTo(w * 0.3, h * 0.05, w * 0.1, b);
      ctx.closePath();
      ink(p);
      return;
    case 'd_spines':
      grad();
      for (let k = 0; k < 5; k++) {
        const x = -0.42 + k * 0.21;
        ctx.beginPath();
        path(x - 0.09, 0.5, x - 0.1, -0.5 + Math.abs(k - 2) * 0.16, x + 0.09, 0.5);
        ctx.closePath();
        ink(p);
      }
      return;
    case 'd_feelers':
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = Math.max(1, p.h / 16);
      for (const k of [0, 1]) {
        const x = r - k * w * 0.35 + sway(1, w * 0.08);
        ctx.beginPath();
        ctx.moveTo(l + k * w * 0.2, b);
        ctx.quadraticCurveTo(l + w * (0.15 + k * 0.1), t + h * 0.1, x, t + h * (0.08 + k * 0.05));
        ctx.stroke();
        ctx.fillStyle = p.accent;
        ctx.beginPath();
        ctx.arc(x, t + h * (0.08 + k * 0.05), h * 0.05, 0, TAU);
        ctx.fill();
      }
      return;
    case 'd_tail':
      grad();
      ctx.beginPath();
      ctx.moveTo(r, b * 0.7);
      ctx.quadraticCurveTo(0, b * 1.1, l, t + sway(1, h * 0.12));
      ctx.quadraticCurveTo(-w * 0.1, h * 0.05, r, -h * 0.25);
      ctx.closePath();
      ink(p);
      return;
    case 'd_plume':
      for (let k = 0; k < 5; k++) {
        const a = -0.9 + k * 0.45 + sway(1, 0.06);
        ctx.save();
        ctx.translate(0, b);
        ctx.rotate(a * 0.6);
        ctx.fillStyle = k % 2 ? p.accent : p.light;
        ctx.beginPath();
        ctx.ellipse(0, -h * 0.55, w * 0.13, h * 0.42, 0, 0, TAU);
        ink(p);
        ctx.restore();
      }
      return;
    case 'd_scales':
      for (let y = 0; y < 3; y++)
        for (let k = 0; k < 4 - (y % 2); k++) {
          ctx.fillStyle = (k + y) % 2 ? p.light : p.dark;
          ctx.beginPath();
          ctx.arc(l + w * (0.125 + (y % 2) * 0.125 + k * 0.25), t + h * (0.1 + y * 0.28), w * 0.14, 0, Math.PI);
          ctx.closePath();
          ink(p);
        }
      return;
    case 'd_glow':
      ctx.fillStyle = 'rgba(160,255,220,0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, h * 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,255,235,0.95)';
      ctx.beginPath();
      ctx.arc(0, 0, h * 0.24, 0, TAU);
      ink(p);
      return;
    case 'd_jaws':
      ctx.fillStyle = shade(ctx, 0, t, b, '#f3ead2', '#8a7b58');
      for (const s of [1, -1]) {
        const o = sway(1, 0.05) + 0.12;
        ctx.beginPath();
        ctx.moveTo(l, s * h * 0.05);
        ctx.quadraticCurveTo(0, s * h * (0.55 + o * 0.4), r, s * h * o);
        ctx.quadraticCurveTo(0, s * h * 0.25, l, s * h * 0.25);
        ctx.closePath();
        ink(p);
      }
      return;
    case 'd_frill':
      grad();
      ctx.beginPath();
      ctx.moveTo(r, t);
      ctx.lineTo(l, t + h * 0.1);
      for (let k = 0; k < 4; k++) ctx.quadraticCurveTo(l + w * (0.06 + k * 0.25), b + sway(2, h * 0.08), l + w * (0.25 + k * 0.25), t + h * (0.62 - k * 0.2));
      ctx.closePath();
      ink(p);
      return;
    case 'd_knob':
      grad();
      ctx.beginPath();
      ctx.ellipse(0, b * 0.6, w / 2, h * 0.75, 0, Math.PI, 0);
      ctx.closePath();
      ink(p);
      ctx.strokeStyle = p.rim;
      ctx.beginPath();
      ctx.ellipse(0, b * 0.6, w * 0.28, h * 0.45, 0, Math.PI * 1.1, Math.PI * 1.7);
      ctx.stroke();
      return;
    case 'd_crest':
      ctx.fillStyle = p.light;
      if (p.mark) crest(ctx, p.mark, 0, b, w * 0.9, p.mark.cap === 'dome' ? h * 1.2 : h * 0.62);
      else {
        ctx.beginPath();
        path(-0.5, 0.5, 0, -0.5, 0.5, 0.5);
        ctx.closePath();
        ink(p);
      }
      return;
    case 'd_weave':
      grad();
      rr(ctx, l, t, w, h, h * 0.2);
      ink(p);
      ctx.save();
      rr(ctx, l, t, w, h, h * 0.2);
      ctx.clip();
      ctx.strokeStyle = p.accent;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const x = -0.5 + k * 0.25;
        const s = p.art?.style ?? 'lattice';
        if (s === 'lattice') {
          path(x, 0.5, x + 0.25, -0.5);
          path(x + 0.25, 0.5, x, -0.5);
        } else if (s === 'strata') path(-0.5, -0.3 + k * 0.2, 0.5, -0.3 + k * 0.2);
        else if (s === 'fiber') {
          ctx.moveTo(x * w, b);
          ctx.quadraticCurveTo((x + 0.05) * w, -h * 0.2, (x + 0.35) * w, t);
        } else {
          ctx.moveTo((x + 0.25) * w, h * 0.2);
          ctx.arc((x + 0.125) * w, h * 0.2, w * 0.125, 0, Math.PI, true);
        }
      }
      ctx.stroke();
      ctx.restore();
      return;
    case 'd_facet':
      for (const [x, s, a] of [[-0.25, 0.75, -0.3], [0.22, 0.7, 0.35], [0, 1, 0]] as const) {
        ctx.save();
        ctx.translate(x * w, b);
        ctx.rotate(a);
        ctx.fillStyle = shade(ctx, 0, -h * s, 0, 'rgba(225,250,255,0.95)', 'rgba(90,150,190,0.9)');
        ctx.beginPath();
        path(-0.14, 0, -0.17, -0.65 * s, 0, -s, 0.17, -0.65 * s, 0.14, 0);
        ctx.closePath();
        ink(p);
        ctx.restore();
      }
      return;
    case 'd_tuft':
      ctx.lineWidth = Math.max(1, p.h / 20);
      for (let k = 0; k < 7; k++) {
        ctx.strokeStyle = k % 2 ? p.light : p.dark;
        ctx.beginPath();
        ctx.moveTo((-0.12 + k * 0.04) * w, b);
        ctx.quadraticCurveTo((-0.25 + k * 0.08) * w, 0, (-0.5 + k / 6) * w + sway(1, w * 0.05), t + Math.abs(k - 3) * h * 0.09);
        ctx.stroke();
      }
  }
}
/** The look a piece is drawn from (kept here so that the editor's icons share it). */
export type PieceLook = Pick<VehicleLook, 'cls' | 'style' | 'seed' | 'art'>;
