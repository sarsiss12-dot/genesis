/**
 * ASTEROİT-1 B: the parts of a mining craft: take-off stage, anchor, ground scanner, drill, large battery. Same strokes and
 * materials as the other modules (pieceArt.ts); each is drawn in its box, middle at (0,0). Machines: clamps, tracks, a helix
 * drill. Grown craft: gripping limbs, a feeler comb, a rasping proboscis. False: not one of these.
 */
import { rr, shade, TAU, type Pen } from './pieceArt';

export function minerModule(p: Pen, id: string, w: number, h: number): boolean {
  const { ctx } = p;
  const fill = (a: string, b: string) => (ctx.fillStyle = shade(ctx, 0, -h / 2, h / 2, a, b));
  const wave = Math.sin(p.t * p.k(0.8));
  switch (id) {
    case 's_stage':
    case 's_stage_l': {
      // A belly tank with its own two bells: it falls away in orbit.
      fill('#c9c3b2', '#5f5a4e');
      rr(ctx, -w / 2, -h * 0.42, w * 0.9, h * 0.84, h * 0.2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.accent;
      ctx.fillRect(w * 0.24, -h * 0.42, w * 0.05, h * 0.84);
      ctx.beginPath();
      for (const k of id === 's_stage' ? [0] : [-0.2, 0.08]) {
        ctx.moveTo(w * k, -h * 0.42);
        ctx.lineTo(w * k, h * 0.42);
      }
      ctx.stroke();
      fill('#8b9097', '#2d3136');
      for (const y of [-0.2, 0.2]) {
        ctx.beginPath();
        ctx.moveTo(-w * 0.5, h * (y - 0.07));
        ctx.lineTo(-w * 0.58, h * (y - 0.16));
        ctx.lineTo(-w * 0.58, h * (y + 0.16));
        ctx.lineTo(-w * 0.5, h * (y + 0.07));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      return true;
    }
    case 'o_stage_l':
      for (const k of [-0.36, -0.12, 0.12, 0.36]) {
        fill('rgba(240,214,140,0.95)', 'rgba(150,110,60,0.95)');
        ctx.beginPath();
        ctx.ellipse(w * k, 0, w * 0.17, (h / 2) * (1 + 0.04 * Math.sin(p.t * p.k(0.7) + k * 6)), 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      return true;
    case 's_anchor':
      // Three jointed claws round a plate: they bite when it touches.
      fill('#9aa1a8', '#3b4046');
      rr(ctx, -w * 0.36, -h * 0.5, w * 0.72, h * 0.18, h * 0.04);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = Math.max(1, p.h / 16);
      ctx.strokeStyle = p.dark;
      for (const s of [-1, 0, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * w * 0.24, -h * 0.32);
        ctx.lineTo(s * w * 0.5, h * 0.06);
        ctx.lineTo(s * w * 0.3, h * 0.48);
        ctx.stroke();
      }
      return true;
    case 'o_grip':
      ctx.lineCap = 'round';
      for (const s of [-1, -0.35, 0.35, 1]) {
        ctx.lineWidth = Math.max(1.2, p.h / 11);
        ctx.strokeStyle = p.dark;
        ctx.beginPath();
        ctx.moveTo(s * w * 0.14, -h * 0.5);
        ctx.bezierCurveTo(s * w * 0.6, -h * 0.2, s * w * 0.62, h * 0.2, s * w * (0.34 + 0.04 * wave), h * 0.46);
        ctx.stroke();
        ctx.fillStyle = '#e9d3a8';
        ctx.beginPath();
        ctx.arc(s * w * (0.34 + 0.04 * wave), h * 0.46, Math.max(0.8, h * 0.04), 0, TAU);
        ctx.fill();
      }
      ctx.lineCap = 'butt';
      return true;
    case 's_scan':
      // A slotted antenna that is turned to the ground.
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.5);
      ctx.lineTo(0, h * 0.1);
      ctx.stroke();
      fill('#dfe6ec', '#6b747e');
      rr(ctx, -w * 0.5, h * 0.06, w, h * 0.26, h * 0.04);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,210,235,0.9)';
      ctx.beginPath();
      for (const k of [-0.3, 0, 0.3]) {
        ctx.moveTo(w * k, h * 0.11);
        ctx.lineTo(w * k, h * 0.27);
      }
      ctx.stroke();
      return true;
    case 'o_feel':
      ctx.lineWidth = Math.max(0.8, p.h / 26);
      for (const k of [-0.4, -0.15, 0.1, 0.35]) {
        ctx.beginPath();
        ctx.moveTo(w * k * 0.4, -h * 0.5);
        ctx.quadraticCurveTo(w * (k + 0.1 * wave), 0, w * k, h * 0.46);
        ctx.stroke();
        ctx.fillStyle = '#bfe6ee';
        ctx.beginPath();
        ctx.arc(w * k, h * 0.46, Math.max(0.8, h * 0.05), 0, TAU);
        ctx.fill();
      }
      return true;
    case 's_drill': {
      fill('#c98a3c', '#5b3a12');
      rr(ctx, -w * 0.4, -h * 0.5, w * 0.8, h * 0.34, h * 0.05);
      ctx.fill();
      ctx.stroke();
      fill('#dfe3e6', '#5a6066');
      ctx.beginPath();
      ctx.moveTo(-w * 0.28, -h * 0.16);
      ctx.lineTo(w * 0.28, -h * 0.16);
      ctx.lineTo(w * 0.05, h * 0.5);
      ctx.lineTo(-w * 0.05, h * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (const k of [0, 1, 2]) {
        const y = h * (-0.1 + 0.17 * k + 0.02 * wave);
        const s = w * (0.25 - 0.065 * k);
        ctx.moveTo(-s, y);
        ctx.lineTo(s, y + h * 0.07);
      }
      ctx.stroke();
      return true;
    }
    case 'o_borer':
      fill('#caa07a', '#5b3423');
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, -h * 0.5);
      ctx.bezierCurveTo(-w * 0.5, -h * 0.05, -w * 0.16, h * 0.1, 0, h * 0.5);
      ctx.bezierCurveTo(w * 0.16, h * 0.1, w * 0.5, -h * 0.05, w * 0.42, -h * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Rings of teeth that work one after the other.
      ctx.beginPath();
      for (const k of [0, 1, 2]) {
        const y = h * (-0.28 + 0.2 * k);
        const s = w * (0.4 - 0.1 * k) * (1 + 0.06 * Math.sin(p.t * p.k(1) + k));
        ctx.moveTo(-s, y);
        ctx.quadraticCurveTo(0, y + h * 0.09, s, y);
      }
      ctx.stroke();
      return true;
    case 's_bank':
      fill('#7f8b96', '#2f363d');
      rr(ctx, -w / 2, -h / 2, w, h, h * 0.07);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d8a14a';
      for (const k of [-0.32, -0.08, 0.16]) ctx.fillRect(-w * 0.34, h * k, w * 0.68, h * 0.12);
      return true;
    case 'o_fat_l':
      for (const k of [-0.24, 0.24]) {
        fill('#e3c98a', '#8a6a35');
        ctx.beginPath();
        ctx.ellipse(0, h * k, w / 2, h * 0.29, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      return true;
    default:
      return false;
  }
}
