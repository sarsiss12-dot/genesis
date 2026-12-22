/**
 * F6.3-06 / F6.3-ART (DEC-0053): base-element architectural grammar for hall
 * buildings. Presentation only. A hall is drawn from independent axes:
 *  - function (fixed sockets: entrance, lab sensor/antenna, headframe, stack…),
 *  - architecture family A/B/C (proportions, plinth, lobed pressure shells),
 *  - base element (roof profile, supports, panel seams and material light):
 *      carbon        flowing curved roof, curved Y ribs, matte composite, oval skylight;
 *      silicon       faceted planar roof, angled struts, sharp joints, glass panels;
 *      boron         light dome, thin triangular truss, fibrous ceramic lines;
 *      carbonSilicon curved core with a few angular plates and one glass slit;
 *  - habitat adapter (sealed seabed shell: collars, round hatch, sonar dome),
 *  - a stable seed for small secondary variation (never per frame).
 * Colour: `color` is the accent (function / owner tint); the material tone of
 * the base is mixed under it, so the same tint reads the same across bases
 * while silhouette, roof and supports differ.
 * Local frame: origin at the ground centre, +x along the surface, -y up.
 */
import type { Biochem } from '../sim/species';
import type { ArchStyle, BuildingType } from '../sim/types';

export type ArtBase = Biochem;
export const ART_BASES: readonly ArtBase[] = ['carbon', 'silicon', 'boron', 'carbonSilicon'];
/** Bumped when the drawing of a stored profile changes (cache key). */
export const ART_VERSION = 2;

/** Functions drawn as halls with the base grammar; the rest keep their F4.0 forms (with the material tone). */
export const HALL_TYPES: ReadonlySet<BuildingType> = new Set<BuildingType>(['housing', 'admin', 'biolab', 'techlab', 'observatory', 'mine', 'refinery', 'workshop', 'storage', 'ranch']);

/** Material tone of a base (mixed under the accent colour). */
export const BASE_TONE: Record<ArtBase, string> = {
  carbon: '#74766a',
  silicon: '#6c7179',
  boron: '#b3a684',
  carbonSilicon: '#5f6268',
};

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(f, 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [128, 128, 128];
}
export const css = (c: readonly number[], a = 1) => `rgba(${clamp255(c[0]!)},${clamp255(c[1]!)},${clamp255(c[2]!)},${a})`;
/** Mix of two hex colours (t = share of b). */
export function mix(a: string, b: string, t: number): [number, number, number] {
  const x = rgb(a);
  const y = rgb(b);
  return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
}
export const shade = (c: readonly number[], k: number): [number, number, number] => [c[0]! * k, c[1]! * k, c[2]! * k];

/** Deterministic small variation in [0, 1) from the seed and a channel. */
export const vary = (seed: number, ch: number) => ((((seed >>> 0) ^ (ch * 0x9e3779b1)) * 2654435761) >>> 0) / 4294967296;

type Family = 'A' | 'B' | 'C';
export const ART_FAMILY: Record<ArchStyle, Family> = { lattice: 'A', fiber: 'A', strata: 'B', shell: 'C' };

/** Geometry shared by the passes of one hall. */
interface Hall {
  hw: number;
  h: number;
  foot: number;
  wallTop: number;
  top: number;
  fam: Family;
  base: ArtBase;
  detail: boolean;
}

/** Outline of one hall body (walls + roof) centred at cx with half width hw. */
function bodyPath(ctx: CanvasRenderingContext2D, g: Hall, cx: number, hw: number): void {
  const { foot, wallTop, top } = g;
  const y0 = -foot;
  ctx.moveTo(cx - hw, y0);
  switch (g.base) {
    case 'carbon':
      ctx.lineTo(cx - hw, wallTop * 0.82);
      ctx.bezierCurveTo(cx - hw * 1.16, wallTop * 1.02, cx - hw * 0.95, top * 0.98, cx - hw * 0.3, top);
      ctx.bezierCurveTo(cx + hw * 0.25, top * 1.02, cx + hw * 0.9, top * 0.9, cx + hw * 1.12, wallTop * 1.04);
      ctx.quadraticCurveTo(cx + hw * 1.04, wallTop * 0.86, cx + hw, wallTop * 0.8);
      break;
    case 'carbonSilicon':
      ctx.lineTo(cx - hw, wallTop * 0.82);
      ctx.bezierCurveTo(cx - hw * 1.14, wallTop * 1.0, cx - hw * 0.9, top * 0.98, cx - hw * 0.25, top);
      ctx.lineTo(cx + hw * 0.35, top * 0.99);
      ctx.lineTo(cx + hw * 1.1, wallTop * 1.05);
      ctx.lineTo(cx + hw, wallTop * 0.8);
      break;
    case 'silicon':
      ctx.lineTo(cx - hw * 1.04, wallTop * 0.98);
      ctx.lineTo(cx - hw * 0.74, top * 0.9);
      ctx.lineTo(cx - hw * 0.12, top);
      ctx.lineTo(cx + hw * 0.55, top * 0.97);
      ctx.lineTo(cx + hw * 1.06, wallTop * 1.02);
      ctx.lineTo(cx + hw, wallTop * 0.7);
      break;
    case 'boron':
      ctx.lineTo(cx - hw, wallTop * 0.72);
      ctx.quadraticCurveTo(cx - hw * 1.02, top * 1.03, cx, top);
      ctx.quadraticCurveTo(cx + hw * 1.02, top * 1.03, cx + hw, wallTop * 0.72);
      break;
  }
  ctx.lineTo(cx + hw, y0);
  ctx.closePath();
}

/** Body lobes: C (pressure shells) is two lobes joined by a neck; A/B one hall. */
function lobes(g: Hall): [number, number][] {
  return g.fam === 'C' ? [[-g.hw * 0.48, g.hw * 0.52], [g.hw * 0.48, g.hw * 0.52]] : [[0, g.hw]];
}

function outline(ctx: CanvasRenderingContext2D, g: Hall): void {
  ctx.beginPath();
  for (const [cx, hw] of lobes(g)) bodyPath(ctx, g, cx, hw);
  if (g.fam === 'C') ctx.rect(-g.hw * 0.12, g.wallTop * 0.9, g.hw * 0.24, g.wallTop * -0.9 - g.foot);
}

/** Supports drawn over the body (the structural language of the base). */
function supports(ctx: CanvasRenderingContext2D, g: Hall, ink: string, light: string, seed: number): void {
  const { hw, foot, wallTop, top } = g;
  const y0 = -foot;
  const lw = ctx.lineWidth;
  ctx.save();
  ctx.lineCap = 'round';
  switch (g.base) {
    case 'carbon':
    case 'carbonSilicon': {
      // Curved Y ribs: a root at the foot splitting into two arms under the eave.
      // Family C has a neck in the middle: no middle rib there.
      const xs = g.base === 'carbon' && g.fam !== 'C' ? [-0.78, 0.05 + (vary(seed, 1) - 0.5) * 0.1, 0.8] : [-0.8, 0.8];
      ctx.strokeStyle = light;
      ctx.lineWidth = Math.max(lw, hw * 0.085);
      ctx.beginPath();
      for (const f of xs) {
        const x = f * hw;
        ctx.moveTo(x, y0);
        ctx.quadraticCurveTo(x, wallTop * 0.5, x - hw * 0.2, wallTop * 1.02);
        ctx.moveTo(x, wallTop * 0.35);
        ctx.quadraticCurveTo(x + hw * 0.02, wallTop * 0.7, x + hw * 0.2, wallTop * 1.02);
      }
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(0.5, lw * 0.5);
      ctx.stroke();
      break;
    }
    case 'silicon': {
      // Angled straight struts leaning out from the walls, and a chamfered middle pillar.
      ctx.strokeStyle = light;
      ctx.lineWidth = Math.max(lw, hw * 0.085);
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(-hw * 1.08, y0);
      ctx.lineTo(-hw * 0.7, top * 0.88);
      ctx.moveTo(hw * 1.1, y0);
      ctx.lineTo(hw * 0.62, top * 0.92);
      if (g.fam !== 'C') {
        ctx.moveTo(hw * 0.05, y0);
        ctx.lineTo(hw * 0.05, wallTop);
      }
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(0.5, lw * 0.5);
      ctx.stroke();
      break;
    }
    case 'boron': {
      // Thin triangular truss along the wall: tension and support visible.
      const n = 4 + (vary(seed, 2) < 0.5 ? 0 : 1);
      ctx.strokeStyle = light;
      ctx.lineWidth = Math.max(0.6, hw * 0.035);
      ctx.beginPath();
      ctx.moveTo(-hw, y0);
      for (let k = 0; k <= n * 2; k++) {
        const x = -hw + (k * 2 * hw) / (n * 2);
        ctx.lineTo(x, k % 2 ? wallTop * 0.75 : y0);
      }
      ctx.moveTo(-hw, wallTop * 0.75);
      ctx.lineTo(hw, wallTop * 0.75);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/** Panel seams, glazing and material light (the surface layer). */
function surface(ctx: CanvasRenderingContext2D, g: Hall, ink: string, seed: number): void {
  const { hw, wallTop, top } = g;
  ctx.save();
  outline(ctx, g);
  ctx.clip();
  ctx.lineWidth = Math.max(0.4, ctx.lineWidth * 0.5);
  switch (g.base) {
    case 'carbon': {
      // One flowing seam under the roof and an oval skylight.
      ctx.strokeStyle = 'rgba(20,22,18,0.45)';
      ctx.beginPath();
      ctx.moveTo(-hw * 1.1, wallTop * 1.08);
      ctx.bezierCurveTo(-hw * 0.6, top * 0.8, hw * 0.4, top * 0.82, hw * 1.1, wallTop * 1.12);
      ctx.stroke();
      if (g.detail) {
        ctx.fillStyle = 'rgba(25,30,28,0.7)';
        ctx.beginPath();
        ctx.ellipse(-hw * 0.2 + (vary(seed, 3) - 0.5) * hw * 0.2, top * 0.84, hw * 0.26, Math.abs(top) * 0.06, -0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'silicon': {
      // Facet edges down from the roof vertices, a lit edge and two glass panels.
      ctx.strokeStyle = 'rgba(15,18,22,0.55)';
      ctx.beginPath();
      for (const f of [-0.74, -0.12, 0.55]) {
        ctx.moveTo(f * hw, f === -0.12 ? top : top * 0.9);
        ctx.lineTo(f * hw * 1.1, wallTop);
      }
      ctx.moveTo(-hw * 1.1, wallTop);
      ctx.lineTo(hw * 1.1, wallTop);
      ctx.stroke();
      ctx.fillStyle = 'rgba(170,215,225,0.55)';
      ctx.beginPath();
      ctx.moveTo(hw * 0.05, top * 0.97);
      ctx.lineTo(hw * 0.45, top * 0.95);
      ctx.lineTo(hw * 0.62, wallTop * 1.15);
      ctx.lineTo(hw * 0.2, wallTop * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.74, top * 0.9);
      ctx.lineTo(-hw * 0.12, top);
      ctx.lineTo(hw * 0.55, top * 0.97);
      ctx.stroke();
      break;
    }
    case 'boron': {
      // Geodesic ribs over the dome and fibre lines on the ceramic shell.
      ctx.strokeStyle = 'rgba(70,60,40,0.55)';
      ctx.beginPath();
      for (const f of [-0.55, 0, 0.55]) {
        ctx.moveTo(f * hw * 1.6, wallTop * 0.7);
        ctx.quadraticCurveTo(f * hw * 0.9, top * 0.95, 0, top);
      }
      ctx.moveTo(-hw, wallTop * 1.2);
      ctx.quadraticCurveTo(0, top * 0.98, hw, wallTop * 1.2);
      ctx.stroke();
      if (g.detail) {
        ctx.strokeStyle = 'rgba(255,245,220,0.18)';
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const x = -hw + (k + 0.5) * (hw / 3);
          ctx.moveTo(x, wallTop * 0.8);
          ctx.lineTo(x + hw * 0.25, top);
        }
        ctx.stroke();
      }
      break;
    }
    case 'carbonSilicon': {
      // Angular mineral plates over the curved core, one glass slit, an organic seam.
      ctx.fillStyle = 'rgba(30,32,36,0.45)';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.6, top * 0.98);
      ctx.lineTo(hw * 0.1, top * 0.99);
      ctx.lineTo(hw * 0.35, wallTop * 1.12);
      ctx.lineTo(-hw * 0.35, wallTop * 1.12);
      ctx.closePath();
      ctx.moveTo(hw * 0.45, top * 0.9);
      ctx.lineTo(hw * 1.1, wallTop * 1.05);
      ctx.lineTo(hw * 0.7, wallTop * 0.98);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(165,205,220,0.5)';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.45, top * 0.9);
      ctx.lineTo(-hw * 0.05, top * 0.92);
      ctx.lineTo(-hw * 0.1, top * 0.8);
      ctx.lineTo(-hw * 0.5, top * 0.8);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
  // Family B: a heavy composite plinth band; all: a dark ground shadow line.
  if (g.fam === 'B') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(-hw * 1.2, -g.foot - Math.abs(wallTop) * 0.3, hw * 2.4, Math.abs(wallTop) * 0.3);
  }
  ctx.strokeStyle = ink;
  ctx.restore();
}

/** Wall glazing: a lab/window band (A/B) or round portholes (C, sealed). */
function glazing(ctx: CanvasRenderingContext2D, g: Hall, type: BuildingType, sealed: boolean, accent: string): void {
  if (!g.detail) return;
  const { hw, foot, wallTop } = g;
  const y1 = wallTop * 0.88;
  const y2 = -foot - Math.abs(wallTop) * 0.12;
  ctx.save();
  if (g.fam === 'C' || sealed) {
    for (const [cx, lhw] of lobes(g)) {
      const n = lhw > hw * 0.6 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const x = cx - lhw * 0.5 + (k * lhw) / Math.max(1, n - 1) / 1;
        ctx.fillStyle = 'rgba(20,28,32,0.85)';
        ctx.beginPath();
        ctx.arc(x, (y1 + y2) / 2, Math.abs(wallTop) * 0.13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(230,225,210,0.55)';
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }
  const lab = type === 'biolab' || type === 'techlab' || type === 'observatory';
  ctx.fillStyle = lab ? 'rgba(28,36,38,0.9)' : 'rgba(30,30,32,0.85)';
  const x0 = -hw * 0.82;
  const x1 = type === 'housing' ? hw * 0.82 : hw * 0.15;
  ctx.fillRect(x0, y1, x1 - x0, y2 - y1);
  // Mullions and a lit interior line (the accent).
  ctx.strokeStyle = 'rgba(200,205,195,0.45)';
  ctx.beginPath();
  const n = type === 'housing' ? 5 : 3;
  for (let k = 1; k < n; k++) {
    const x = x0 + ((x1 - x0) * k) / n;
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y2);
  }
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(x0, y2 - (y2 - y1) * 0.3);
  ctx.lineTo(x1, y2 - (y2 - y1) * 0.3);
  ctx.stroke();
  ctx.restore();
}

/** Entrance socket: an octagonal frame (land) or a round sealed hatch (seabed / C). */
function entrance(ctx: CanvasRenderingContext2D, g: Hall, x: number, sealed: boolean, accent: string, frame: string, scale = 1): void {
  const { foot, wallTop } = g;
  const hh = Math.abs(wallTop) * 0.78 * scale;
  const ww = hh * 0.62;
  const y0 = -foot;
  ctx.save();
  if (sealed || g.fam === 'C') {
    const r = hh * 0.42;
    ctx.fillStyle = frame;
    ctx.beginPath();
    ctx.arc(x, y0 - r * 1.1, r * 1.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(35,38,40,0.95)';
    ctx.beginPath();
    ctx.arc(x, y0 - r * 1.1, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.stroke();
  } else {
    const c = ww * 0.22;
    ctx.fillStyle = frame;
    ctx.beginPath();
    ctx.moveTo(x - ww / 2, y0);
    ctx.lineTo(x - ww / 2, y0 - hh + c);
    ctx.lineTo(x - ww / 2 + c, y0 - hh);
    ctx.lineTo(x + ww / 2 - c, y0 - hh);
    ctx.lineTo(x + ww / 2, y0 - hh + c);
    ctx.lineTo(x + ww / 2, y0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(40,42,44,0.95)';
    ctx.fillRect(x - ww * 0.32, y0 - hh * 0.78, ww * 0.64, hh * 0.78);
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.moveTo(x, y0 - hh * 0.78);
    ctx.lineTo(x, y0);
    ctx.stroke();
  }
  ctx.restore();
}

/** Function sockets on the roof (the silhouette that tells what the hall does). */
function functionParts(ctx: CanvasRenderingContext2D, g: Hall, type: BuildingType, sealed: boolean, accent: string, frame: string, ink: string): void {
  const { hw, top, wallTop } = g;
  const lw = ctx.lineWidth;
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.fillStyle = frame;
  const mast = (x: number, y: number, len: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - len);
    ctx.stroke();
  };
  switch (type) {
    case 'biolab':
    case 'techlab':
    case 'observatory': {
      // Lab sensor socket on the right: pedestal + dish (land) or sonar dome (sealed).
      const x = hw * 0.62;
      const y = top * (g.base === 'boron' ? 0.82 : 0.9);
      const ped = Math.abs(top) * (type === 'observatory' ? 0.32 : 0.2);
      ctx.fillRect(x - hw * 0.07, y - ped, hw * 0.14, ped);
      ctx.strokeRect(x - hw * 0.07, y - ped, hw * 0.14, ped);
      if (sealed) {
        ctx.beginPath();
        ctx.arc(x, y - ped, hw * 0.18, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const r = hw * (type === 'observatory' ? 0.3 : type === 'techlab' ? 0.2 : 0.14);
        ctx.save();
        ctx.translate(x, y - ped - r * 0.3);
        ctx.rotate(-0.6);
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.45, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r * 0.7);
        ctx.stroke();
        ctx.restore();
        // Masts: techlab two, biolab a vent pair, observatory one tall.
        ctx.lineWidth = Math.max(0.6, lw * 0.8);
        mast(x + hw * 0.25, wallTop, Math.abs(top) * 0.85);
        if (type !== 'observatory') mast(-hw * 0.45, top * 0.95, Math.abs(top) * 0.25);
        if (type === 'biolab') {
          ctx.fillRect(-hw * 0.05, top * 1.02 - Math.abs(top) * 0.08, hw * 0.12, Math.abs(top) * 0.08);
        }
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(0.6, lw * 0.8);
      mast(x + hw * 0.25, wallTop - Math.abs(top) * 0.85 + Math.abs(top) * 0.12, Math.abs(top) * 0.12);
      break;
    }
    case 'admin': {
      const tw = hw * 0.32;
      ctx.fillRect(-tw / 2, top * 1.55, tw, Math.abs(top) * 0.6);
      ctx.strokeRect(-tw / 2, top * 1.55, tw, Math.abs(top) * 0.6);
      ctx.strokeStyle = accent;
      mast(0, top * 1.55, Math.abs(top) * 0.35);
      break;
    }
    case 'mine': {
      // Headframe over the shaft with a wheel (sealed: a closed hoist housing).
      const x = hw * 0.55;
      ctx.lineWidth = Math.max(lw, hw * 0.05);
      ctx.beginPath();
      ctx.moveTo(x - hw * 0.3, wallTop);
      ctx.lineTo(x, top * 1.45);
      ctx.lineTo(x + hw * 0.3, wallTop);
      ctx.stroke();
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(x, top * 1.45, hw * 0.12, 0, Math.PI * 2);
      if (sealed) ctx.fill();
      ctx.stroke();
      break;
    }
    case 'refinery': {
      const x = hw * 0.6;
      ctx.fillRect(x - hw * 0.08, top * 1.6, hw * 0.16, Math.abs(top) * 0.75);
      ctx.strokeRect(x - hw * 0.08, top * 1.6, hw * 0.16, Math.abs(top) * 0.75);
      ctx.fillRect(x - hw * 0.4, top * 1.25, hw * 0.12, Math.abs(top) * 0.4);
      ctx.strokeStyle = accent;
      mast(x, top * 1.6, Math.abs(top) * 0.08);
      break;
    }
    case 'workshop': {
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const x = -hw * 0.6 + k * hw * 0.45;
        ctx.moveTo(x, top * 0.92);
        ctx.lineTo(x + hw * 0.22, top * 1.15);
        ctx.lineTo(x + hw * 0.22, top * 0.92);
      }
      ctx.stroke();
      break;
    }
    case 'storage': {
      // Sealed stores beside the hall.
      for (const f of [0.55, 0.85]) {
        ctx.beginPath();
        ctx.ellipse(f * hw, wallTop * 0.5, hw * 0.13, Math.abs(wallTop) * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'housing': {
      ctx.lineWidth = Math.max(0.6, lw * 0.8);
      mast(hw * 0.4, top * 0.95, Math.abs(top) * 0.2);
      break;
    }
    case 'ranch': {
      ctx.beginPath();
      for (const f of [-1.2, -0.95]) {
        ctx.moveTo(f * hw, 0);
        ctx.lineTo(f * hw, wallTop * 0.6);
      }
      ctx.moveTo(-hw * 1.25, wallTop * 0.5);
      ctx.lineTo(-hw, wallTop * 0.5);
      ctx.stroke();
      break;
    }
  }
  if (sealed) {
    // Pressure collars on the walls.
    ctx.strokeStyle = 'rgba(220,215,200,0.6)';
    ctx.lineWidth = Math.max(0.6, lw);
    ctx.beginPath();
    for (const [cx, lhw] of lobes(g)) {
      ctx.moveTo(cx - lhw * 0.98, wallTop * 0.4);
      ctx.lineTo(cx + lhw * 0.98, wallTop * 0.4);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Feet / foundation pads: the contact with the ground (or the seabed). */
function feet(ctx: CanvasRenderingContext2D, g: Hall, frame: string, ink: string, sealed: boolean): void {
  const { hw, foot } = g;
  const xs = g.base === 'boron' ? [-1, -0.5, 0, 0.5, 1] : g.base === 'silicon' ? [-1.05, 0.05, 1.08] : [-0.78, 0.05, 0.8];
  ctx.save();
  ctx.fillStyle = frame;
  ctx.strokeStyle = ink;
  ctx.beginPath();
  for (const f of xs) {
    const x = f * hw;
    const pw = hw * (sealed ? 0.16 : 0.1);
    ctx.moveTo(x - pw, 0);
    ctx.lineTo(x - pw * 0.55, -foot * 1.05);
    ctx.lineTo(x + pw * 0.55, -foot * 1.05);
    ctx.lineTo(x + pw, 0);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * A hall building with the base grammar. w/h: massing width/height (formSize),
 * slotPx: the drawn slot width in device pixels (detail LOD), color: accent.
 */
export function drawHall(ctx: CanvasRenderingContext2D, style: ArchStyle, base: ArtBase, type: BuildingType, w: number, h: number, color: string, seed: number, sealed: boolean, slotPx: number): void {
  const fam = ART_FAMILY[style];
  const hFam = fam === 'B' ? 0.9 : 1;
  const top = -h * hFam;
  const g: Hall = {
    hw: w / 2,
    h,
    foot: h * 0.1,
    wallTop: -h * (fam === 'B' ? 0.6 : fam === 'C' ? 0.5 : 0.52),
    top,
    fam,
    base,
    detail: slotPx >= 18,
  };
  const body = mix(BASE_TONE[base], color, 0.3);
  const ink = 'rgba(12,12,12,0.85)';
  const frame = css(shade(mix(BASE_TONE[base], '#d8d2c2', 0.35), 1));
  const light = css(shade(mix(BASE_TONE[base], '#e8e2d0', 0.45), 1));
  // 2.5D side/shadow face.
  ctx.save();
  ctx.translate(g.hw * 0.18, -h * 0.03);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  outline(ctx, g);
  ctx.fill();
  ctx.restore();
  feet(ctx, g, frame, ink, sealed);
  // Body with the material light (top lit, foot in shade; silicon has the hardest contrast).
  const grad = ctx.createLinearGradient(0, top, 0, 0);
  const k = base === 'silicon' ? 0.38 : base === 'boron' ? 0.22 : base === 'carbonSilicon' ? 0.3 : 0.16;
  grad.addColorStop(0, css(shade(body, 1 + k)));
  grad.addColorStop(0.55, css(body));
  grad.addColorStop(1, css(shade(body, 1 - k)));
  ctx.fillStyle = grad;
  ctx.strokeStyle = ink;
  outline(ctx, g);
  ctx.fill();
  ctx.stroke();
  surface(ctx, g, ink, seed);
  glazing(ctx, g, type, sealed, color);
  supports(ctx, g, ink, light, seed);
  if (g.detail || slotPx >= 12) entrance(ctx, g, fam === 'C' ? 0 : -g.hw * 0.62 + (vary(seed, 4) - 0.5) * g.hw * 0.08, sealed, color, frame, 0.72);
  functionParts(ctx, g, type, sealed, color, frame, ink);
}

/** Outline only (damage overlay and scaffold fill share the silhouette). */
export function hallOutline(ctx: CanvasRenderingContext2D, style: ArchStyle, base: ArtBase, w: number, h: number): void {
  const fam = ART_FAMILY[style];
  outline(ctx, { hw: w / 2, h, foot: h * 0.1, wallTop: -h * (fam === 'B' ? 0.6 : fam === 'C' ? 0.5 : 0.52), top: -h * (fam === 'B' ? 0.9 : 1), fam, base, detail: false });
}

/**
 * The connector of two neighbouring members of one complex: a low corridor
 * with the shared entrance module (as in the approved reference). len: gap to
 * bridge, h: the members' wall height scale.
 */
export function drawComplexLink(ctx: CanvasRenderingContext2D, style: ArchStyle, base: ArtBase, len: number, h: number, color: string, sealed: boolean, detail = true): void {
  const fam = ART_FAMILY[style];
  const g: Hall = { hw: len / 2, h, foot: h * 0.1, wallTop: -h * 0.5, top: -h * 0.6, fam, base, detail: true };
  const tone = mix(BASE_TONE[base], color, 0.3);
  const frame = css(mix(BASE_TONE[base], '#d8d2c2', 0.35));
  ctx.save();
  ctx.fillStyle = css(shade(tone, 0.9));
  ctx.strokeStyle = 'rgba(12,12,12,0.85)';
  ctx.beginPath();
  if (base === 'silicon') {
    ctx.moveTo(-g.hw, -g.foot);
    ctx.lineTo(-g.hw, g.top * 0.9);
    ctx.lineTo(g.hw, g.top * 0.9);
    ctx.lineTo(g.hw, -g.foot);
  } else {
    ctx.moveTo(-g.hw, -g.foot);
    ctx.lineTo(-g.hw, g.top * 0.8);
    ctx.quadraticCurveTo(0, g.top * 1.05, g.hw, g.top * 0.8);
    ctx.lineTo(g.hw, -g.foot);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = Math.max(0.6, ctx.lineWidth);
  // The shared entrance only where it can be read; a plain corridor otherwise.
  if (detail) entrance(ctx, { ...g, wallTop: g.top * 0.95 }, 0, sealed, color, frame);
  ctx.restore();
}
