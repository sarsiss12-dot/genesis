/**
 * UZAY-ARAÇ-1: procedural drawing of spacecraft (DEC-0130), in the strokes and materials of vehicleArt.ts. The craft lies
 * along +x with its nose forward; every module stands in the box its design data gives it, so what is dragged in the editor,
 * what the panel shows and what flies on the map are one picture. Machines are plates, seams and lattice; grown craft are
 * shells, sacs and membranes. Nothing here is read by the simulation.
 */
import { mountOf } from '../sim/designCore';
import type { DesignPiece, PartPlace, VehicleLook } from '../sim/types';
import { minerModule } from './minerArt';
import { crest, rr, shade, TAU, type Pen } from './pieceArt';

export interface SpaceArtOpts {
  /** The engine burns. */
  burning?: boolean;
  /** The parachute is open. */
  chute?: boolean;
}

export function drawSpacecraft(p: Pen, look: VehicleLook, o: SpaceArtOpts = {}): void {
  const { ctx } = p;
  const parts = look.parts;
  const at = (part: string | undefined, place: PartPlace | undefined): void => {
    const m = part ? mountOf(part) : null;
    if (!part || !m) return;
    box(p, m.x + (place?.x ?? 0), m.y + (place?.y ?? 0), place, () => module(p, part, (p.L * m.w) / 1000, (p.H * m.h) / 1000));
  };
  const pieces = (list: readonly DesignPiece[] | undefined, far: boolean) => {
    for (const x of list ?? []) {
      const m = mountOf(x.part);
      if (!m || !!x.far !== far) continue;
      box(p, x.x, x.y, x, () => module(p, x.part, (p.L * m.w) / 1000, (p.H * m.h) / 1000));
    }
  };
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.translate(-p.H * 0.05, -p.H * 0.12);
  pieces(look.pieces, true);
  ctx.restore();
  // Wings and cells lie behind the body, tanks under it.
  at(parts.power, look.place?.power);
  at(parts.tank, look.place?.tank);
  engine(p, parts.drive ?? '', !!o.burning);
  hull(p, parts.hull ?? '', !!parts.life && (parts.life === 's_cabin' || parts.life === 'o_nest'));
  at(parts.protect, look.place?.protect);
  at(parts.sensor, look.place?.sensor);
  pieces(look.pieces, false);
  if (o.chute) canopy(p);
}

/** Runs a drawing in the frame of a module: middle at (0,0). */
function box(p: Pen, x: number, y: number, place: Pick<PartPlace, 'rot' | 'scale' | 'mirror'> | undefined, draw: () => void): void {
  const { ctx } = p;
  ctx.save();
  ctx.translate((p.L * x) / 1000, p.baseY - (p.H * y) / 1000);
  if (place) {
    ctx.rotate((-place.rot * Math.PI) / 180);
    ctx.scale((place.scale / 1000) * (place.mirror ? -1 : 1), place.scale / 1000);
  }
  ctx.lineWidth = Math.max(0.8, p.h / 22);
  ctx.strokeStyle = p.line;
  draw();
  ctx.restore();
}

function hull(p: Pen, id: string, cabin: boolean): void {
  const { ctx, L, H, baseY } = p;
  const mid = baseY - H * 0.4;
  const r = H * 0.4;
  const x0 = -L * 0.5;
  const nose = L * 0.51;
  const shoulder = L * 0.28;
  ctx.strokeStyle = p.line;
  ctx.fillStyle = shade(ctx, 0, mid - r, mid + r, p.light, p.dark);
  ctx.beginPath();
  if (p.bio) {
    // A living body: fuller in front, drawn in at the tail.
    ctx.moveTo(x0, mid - r * 0.55);
    ctx.bezierCurveTo(-L * 0.2, mid - r * 1.15, shoulder, mid - r * 1.05, nose, mid);
    ctx.bezierCurveTo(shoulder, mid + r * 1.05, -L * 0.2, mid + r * 1.15, x0, mid + r * 0.55);
  } else {
    ctx.moveTo(x0, mid - r);
    ctx.lineTo(shoulder, mid - r);
    if (id === 's_tough') {
      ctx.lineTo(nose, mid - r * 0.45);
      ctx.lineTo(nose, mid + r * 0.45);
      ctx.lineTo(shoulder, mid + r);
    } else {
      ctx.quadraticCurveTo(nose, mid - r * 0.9, nose, mid);
      ctx.quadraticCurveTo(nose, mid + r * 0.9, shoulder, mid + r);
    }
    ctx.lineTo(x0, mid + r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (p.h < 11) return;
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = p.detail;
  ctx.lineWidth = Math.max(0.7, p.h / 34);
  ctx.beginPath();
  if (id === 's_frame' || id === 's_truss') for (let k = 0; k < 5; k++) {
    const x = x0 + (k * (shoulder - x0)) / 5;
    const w = (shoulder - x0) / 5;
    ctx.moveTo(x, mid - r);
    ctx.lineTo(x + w, mid + r);
    ctx.moveTo(x, mid + r);
    ctx.lineTo(x + w, mid - r);
  }
  else if (p.bio) for (let k = 0; k < 5; k++) {
    const x = x0 + L * (0.12 + k * 0.17);
    ctx.moveTo(x, mid - r * 1.1);
    ctx.quadraticCurveTo(x + L * 0.07, mid, x, mid + r * 1.1);
  }
  else for (const k of [0.22, 0.46, 0.7]) {
    ctx.moveTo(x0 + L * k, mid - r);
    ctx.lineTo(x0 + L * k, mid + r);
  }
  ctx.stroke();
  // The owner's band, and the light along the back.
  ctx.fillStyle = p.accent;
  ctx.fillRect(-L * 0.06, mid - r * 1.1, L * 0.05, r * 2.2);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x0, mid - r * 0.82, L, r * 0.26);
  ctx.restore();
  if (p.mark) crest(ctx, p.mark, L * 0.09, mid + r * 0.1, r * 0.7, r * 0.7);
  if (cabin) for (const x of [0.2, 0.28, 0.36]) {
    ctx.fillStyle = p.glass;
    ctx.strokeStyle = p.line;
    ctx.beginPath();
    ctx.arc(L * x, mid - r * 0.36, r * 0.17, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
}

function engine(p: Pen, id: string, burning: boolean): void {
  const { ctx, L, H, baseY } = p;
  if (!id) return;
  const mid = baseY - H * 0.4;
  const x = -L * 0.5;
  const big = id.endsWith('_l');
  const small = id === 's_kick' || id === 'o_siphon';
  const bells = big ? [-0.26, 0.26] : [0];
  const w = L * (small ? 0.06 : 0.11);
  const hh = H * (small ? 0.13 : big ? 0.2 : 0.26);
  for (const dy of bells) {
    const y = mid + H * dy;
    if (burning) {
      const flick = 1 + 0.18 * Math.sin(p.t * p.k(3) + dy * 9);
      const g = ctx.createLinearGradient(x - w, y, x - w - L * 0.42 * flick, y);
      g.addColorStop(0, p.bio ? 'rgba(220,255,170,0.95)' : 'rgba(255,240,190,0.95)');
      g.addColorStop(1, p.bio ? 'rgba(110,220,120,0)' : 'rgba(255,120,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w, y - hh * 0.9);
      ctx.quadraticCurveTo(x - w - L * 0.2, y - hh * 0.6, x - w - L * 0.42 * flick, y);
      ctx.quadraticCurveTo(x - w - L * 0.2, y + hh * 0.6, x - w, y + hh * 0.9);
      ctx.fill();
    }
    ctx.fillStyle = p.bio ? shade(ctx, 0, y - hh, y + hh, p.light, p.dark) : shade(ctx, 0, y - hh, y + hh, '#8b9097', '#2d3136');
    ctx.strokeStyle = p.line;
    ctx.beginPath();
    ctx.moveTo(x + L * 0.02, y - hh * 0.4);
    if (p.bio) ctx.bezierCurveTo(x - w * 0.4, y - hh * 0.5, x - w, y - hh * 0.6, x - w, y - hh);
    else ctx.lineTo(x - w, y - hh);
    ctx.lineTo(x - w, y + hh);
    if (p.bio) ctx.bezierCurveTo(x - w, y + hh * 0.6, x - w * 0.4, y + hh * 0.5, x + L * 0.02, y + hh * 0.4);
    else ctx.lineTo(x + L * 0.02, y + hh * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/** One module, middle at (0,0), in a box of w × h pixels. */
function module(p: Pen, id: string, w: number, h: number): void {
  const { ctx } = p;
  const fill = (a: string, b: string) => (ctx.fillStyle = shade(ctx, 0, -h / 2, h / 2, a, b));
  switch (id) {
    case 's_tank':
    case 's_tank_l':
      fill('#d9d3c4', '#7a7466');
      rr(ctx, -w / 2, -h / 2, w, h, h / 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = p.detail;
      ctx.beginPath();
      for (const k of id === 's_tank' ? [0] : [-0.18, 0.18]) {
        ctx.moveTo(w * k, -h / 2);
        ctx.lineTo(w * k, h / 2);
      }
      ctx.stroke();
      return;
    case 'o_sac':
    case 'o_sac_l':
    case 'o_stage':
      for (const k of id === 'o_sac' ? [-0.22, 0.22] : [-0.32, 0, 0.32]) {
        fill('rgba(240,214,140,0.95)', 'rgba(150,110,60,0.95)');
        ctx.beginPath();
        ctx.ellipse(w * k, 0, w * 0.24, (h / 2) * (1 + 0.04 * Math.sin(p.t * p.k(0.7) + k * 6)), 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      return;
    case 's_bay':
      ctx.fillStyle = '#8a7a55';
      rr(ctx, -w / 2, -h / 2, w, h, h * 0.1);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h * 0.1);
      ctx.lineTo(w / 2, -h * 0.1);
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(0, h / 2);
      ctx.stroke();
      return;
    case 'o_pouch':
      fill(p.light, p.dark);
      ctx.beginPath();
      ctx.moveTo(-w / 2, h / 2);
      ctx.bezierCurveTo(-w * 0.6, -h * 0.7, w * 0.6, -h * 0.7, w / 2, h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    case 's_solar':
    case 's_solar_d':
    case 's_array':
      // A wing seen from above on its arm, cells in rows.
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.75);
      ctx.lineTo(0, h * 0.75);
      ctx.stroke();
      for (const s of [-1, 1]) {
        const y = s < 0 ? -h * 1.02 : h * 0.4;
        fill(id === 's_solar_d' ? '#3d4a86' : '#3f6f9e', id === 's_solar_d' ? '#161c40' : '#183450');
        rr(ctx, -w / 2, y, w, h * 0.62, h * 0.03);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(190,220,255,0.55)';
        ctx.lineWidth = Math.max(0.5, p.h / 50);
        ctx.beginPath();
        for (const k of [0.25, 0.5, 0.75]) {
          ctx.moveTo(-w / 2, y + h * 0.62 * k);
          ctx.lineTo(w / 2, y + h * 0.62 * k);
        }
        ctx.moveTo(0, y);
        ctx.lineTo(0, y + h * 0.62);
        ctx.stroke();
        ctx.strokeStyle = p.line;
        ctx.lineWidth = Math.max(0.8, p.h / 22);
      }
      return;
    case 'o_leaf':
    case 'o_frond':
      for (const s of [-1, 1]) {
        fill('#8fbf5a', '#3e6b2c');
        ctx.beginPath();
        ctx.moveTo(0, s * h * 0.3);
        ctx.bezierCurveTo(-w * 0.8, s * h * 0.6, -w * 0.5, s * h * 1.05, 0, s * h * 1.15);
        ctx.bezierCurveTo(w * 0.5, s * h * 1.05, w * 0.8, s * h * 0.6, 0, s * h * 0.3);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, s * h * 0.3);
        ctx.lineTo(0, s * h * 1.05);
        ctx.stroke();
      }
      return;
    case 's_cells':
    case 's_core':
      fill(id === 's_core' ? '#c9a15a' : '#7f8b96', id === 's_core' ? '#5e4015' : '#343b42');
      rr(ctx, -w / 2, -h / 2, w, h, h * 0.12);
      ctx.fill();
      ctx.stroke();
      if (id === 's_core') {
        ctx.beginPath();
        for (const k of [-0.3, 0, 0.3]) {
          ctx.moveTo(w * k, -h * 0.75);
          ctx.lineTo(w * k, h * 0.75);
        }
        ctx.stroke();
      }
      return;
    case 'o_fat':
    case 'o_chemo':
      fill(id === 'o_chemo' ? '#d79a6a' : '#e3c98a', id === 'o_chemo' ? '#6a2f1c' : '#8a6a35');
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      return;
    case 's_eye':
    case 's_scope': {
      const long = id === 's_scope';
      ctx.beginPath();
      ctx.moveTo(-w * 0.2, h / 2);
      ctx.lineTo(-w * 0.2, -h * 0.1);
      ctx.stroke();
      fill('#d5dbe2', '#6b747e');
      ctx.beginPath();
      // A dish, and the tube of a telescope before it.
      ctx.ellipse(-w * 0.2, -h * 0.2, w * 0.14, h * 0.3, -0.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
      rr(ctx, -w * 0.1, long ? -h * 0.02 : h * 0.1, w * (long ? 0.7 : 0.5), h * (long ? 0.3 : 0.26), h * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.glass;
      ctx.beginPath();
      ctx.ellipse(w * (long ? 0.6 : 0.4), long ? h * 0.13 : h * 0.23, w * 0.05, h * 0.13, 0, 0, TAU);
      ctx.fill();
      return;
    }
    case 'o_eyes':
    case 'o_keen': {
      const n = id === 'o_keen' ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const x = n === 1 ? 0 : (k - 0.5) * w * 0.7;
        const r = n === 1 ? w * 0.42 : w * 0.3;
        ctx.beginPath();
        ctx.moveTo(x * 0.6, h * 0.95);
        ctx.lineTo(x, 0);
        ctx.stroke();
        ctx.fillStyle = id === 'o_keen' ? '#bfe6ee' : '#f2f0d8';
        ctx.beginPath();
        ctx.arc(x, -h * 0.05, r, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#14181c';
        ctx.beginPath();
        ctx.arc(x + r * 0.3, -h * 0.05, r * 0.45, 0, TAU);
        ctx.fill();
      }
      return;
    }
    case 's_shield':
    case 's_plate':
    case 'o_char':
      fill(id === 's_shield' ? '#6b5a50' : id === 's_plate' ? '#9aa3ab' : '#5b4636', '#1d1714');
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h * 0.46);
      ctx.quadraticCurveTo(w * 1.1, 0, -w / 2, h * 0.46);
      ctx.quadraticCurveTo(w * 0.1, 0, -w / 2, -h * 0.46);
      ctx.fill();
      ctx.stroke();
      return;
    case 's_chute':
    case 'o_veil':
      fill(id === 's_chute' ? '#e08a4a' : '#d9b8c4', id === 's_chute' ? '#8a3f16' : '#7d4f60');
      ctx.beginPath();
      ctx.moveTo(-w / 2, h / 2);
      ctx.quadraticCurveTo(0, -h * 0.8, w / 2, h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    case 's_legs':
    case 'o_limbs':
      // Two struts splayed behind the engine; it stands on its tail.
      ctx.lineWidth = Math.max(1, p.h / 13);
      ctx.strokeStyle = p.dark;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(w * 0.7, s * h * 0.2);
        if (id === 'o_limbs') ctx.quadraticCurveTo(w * 0.1, s * h * 0.62, -w * 0.5, s * h * 0.46);
        else ctx.lineTo(-w * 0.5, s * h * 0.46);
        ctx.moveTo(-w * 0.5, s * h * 0.36);
        ctx.lineTo(-w * 0.5, s * h * 0.55);
        ctx.stroke();
      }
      return;
    case 's_floats':
    case 'o_bladder':
      for (const s of [-1, 1]) {
        fill(p.bio ? '#e0c0a0' : '#d8a14a', p.bio ? '#7c553c' : '#7a4d14');
        ctx.beginPath();
        ctx.ellipse(0, s * h * 0.36, w * 0.75, h * 0.11, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      return;
    default:
      minerModule(p, id, w, h);
  }
}

function canopy(p: Pen): void {
  const { ctx, L, H, baseY } = p;
  const mid = baseY - H * 0.4;
  const x = L * 1.5;
  ctx.strokeStyle = p.line;
  ctx.lineWidth = Math.max(0.6, p.h / 40);
  ctx.beginPath();
  for (const k of [-1, -0.4, 0.4, 1]) {
    ctx.moveTo(L * 0.5, mid);
    ctx.lineTo(x, mid + H * 1.1 * k);
  }
  ctx.stroke();
  ctx.fillStyle = p.bio ? 'rgba(217,184,196,0.9)' : 'rgba(224,138,74,0.92)';
  ctx.beginPath();
  ctx.moveTo(x, mid - H * 1.15);
  ctx.quadraticCurveTo(x + L * 0.75, mid, x, mid + H * 1.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
/** The first probe has no page in the design book; it is drawn as the plain machine it is. */
export const FIRST_LOOK: VehicleLook = Object.freeze({ cls: 'space', style: 'mechanical', parts: { hull: 's_frame', drive: 's_engine', power: 's_cells', tank: 's_tank', sensor: 's_eye' }, seed: 7 });
