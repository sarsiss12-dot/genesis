/**
 * KOLONİ-1: what stands on a tile once a kit is set up: closed homes with their panels, or a drill with its bunker; grown shells and
 * roots for biological peoples. From afar one small mark. Drawn upright on the ground, x along the surface, y up is negative.
 */
import { campFig, UP_MIN, WORN } from '../sim/camps';
import type { Body, Id, Sector } from '../sim/types';

const TAU = Math.PI * 2;
export interface CampScene {
  x: number;
  y: number;
  r: number;
  rotation: number;
  ground: (i: number, f?: number) => number;
  visible: (i: number) => boolean;
  color: (owner: Id | null) => string;
  /** Lamp light: seconds of the frame (null: still). */
  time: number | null;
}

/** Kits of the visible tiles; returns how many were drawn. */
export function drawCamps(ctx: CanvasRenderingContext2D, b: Body, g: CampScene): number {
  let drawn = 0;
  const n = b.sectors.length;
  const arc = (TAU * g.r) / n;
  if (g.r < 40) return 0;
  for (const sec of b.sectors) {
    if (!sec.camp || !g.visible(sec.index)) continue;
    // The kit keeps to one side: complexes and craft of the same tile stand beside it.
    const f = sec.macro?.length ? 0.14 : 0.3;
    const a = ((sec.index + f) / n + g.rotation) * TAU;
    const rr = g.r * g.ground(sec.index, f);
    const u = Math.max(5, Math.min(46, arc * 0.16));
    ctx.save();
    ctx.translate(g.x + Math.cos(a) * rr, g.y + Math.sin(a) * rr);
    ctx.rotate(a + Math.PI / 2);
    if (u < 9) mark(ctx, sec, u, g.color(sec.owner));
    else kit(ctx, sec, u, g.color(sec.owner), g.time);
    ctx.restore();
    drawn++;
  }
  return drawn;
}

function mark(ctx: CanvasRenderingContext2D, sec: Sector, u: number, color: string): void {
  const home = campFig(sec.camp!.part)?.kind === 'home';
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(12,14,20,0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (home) ctx.arc(0, 0, u * 0.7, Math.PI, 0);
  else {
    ctx.moveTo(-u * 0.6, 0);
    ctx.lineTo(0, -u * 1.3);
    ctx.lineTo(u * 0.6, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function kit(ctx: CanvasRenderingContext2D, sec: Sector, u: number, color: string, time: number | null): void {
  const c = sec.camp!;
  const bio = c.part.startsWith('o_');
  const home = campFig(c.part)?.kind === 'home';
  // Another player's kit carries no figures: it is drawn as it stands, lit.
  const lit = c.up === undefined || (home ? c.up >= UP_MIN : (c.wear ?? 0) < WORN);
  ctx.lineWidth = Math.max(1, u * 0.05);
  ctx.lineJoin = 'round';
  const dark = bio ? '#2c2119' : '#1c222b';
  const skin = bio ? '#8d7a55' : '#a7adb3';
  const shade = bio ? '#665538' : '#6d757d';
  const lamp = lit ? (bio ? '#b9f07c' : '#ffd88a') : '#3a3d42';
  // Levelled pad, so nothing floats over a slope.
  ctx.fillStyle = 'rgba(20,18,16,0.55)';
  ctx.beginPath();
  ctx.ellipse(0, u * 0.06, u * 1.55, u * 0.17, 0, 0, TAU);
  ctx.fill();
  sails(ctx, u, bio, dark);
  const count = Math.min(3, Math.max(1, c.n));
  if (home) for (let k = count - 1; k >= 0; k--) dome(ctx, (k - (count - 1) / 2) * u * 0.85, u * (k ? 0.82 : 1), bio, skin, shade, dark, lamp);
  else rig(ctx, u, bio, skin, shade, dark, lamp, !!c.now && !c.wait && !c.off && time !== null ? (time * 1.6) % 1 : 0);
  // Mast with the owner's colour.
  ctx.strokeStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-u * 1.3, 0);
  ctx.lineTo(-u * 1.3, -u * 1.15);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(-u * 1.3, -u * 1.15, u * 0.34, u * 0.2);
}

/** Panels (or leaves) on both sides: what the place lives on. */
function sails(ctx: CanvasRenderingContext2D, u: number, bio: boolean, dark: string): void {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * u * 0.98, -u * 0.3);
    ctx.scale(side, 1);
    ctx.strokeStyle = dark;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, u * 0.32);
    ctx.stroke();
    ctx.fillStyle = bio ? '#4f8a4a' : '#2f4f7e';
    ctx.beginPath();
    if (bio) {
      ctx.moveTo(-u * 0.3, u * 0.05);
      ctx.quadraticCurveTo(u * 0.05, -u * 0.5, u * 0.48, -u * 0.18);
      ctx.quadraticCurveTo(u * 0.15, u * 0.12, -u * 0.3, u * 0.05);
    } else {
      ctx.moveTo(-u * 0.3, u * 0.06);
      ctx.lineTo(-u * 0.2, -u * 0.24);
      ctx.lineTo(u * 0.44, -u * 0.12);
      ctx.lineTo(u * 0.34, u * 0.18);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function dome(ctx: CanvasRenderingContext2D, x: number, u: number, bio: boolean, skin: string, shade: string, dark: string, lamp: string): void {
  ctx.strokeStyle = dark;
  ctx.fillStyle = skin;
  ctx.beginPath();
  if (bio) {
    ctx.moveTo(x - u * 0.68, 0);
    ctx.bezierCurveTo(x - u * 0.85, -u * 0.6, x - u * 0.3, -u * 1.05, x + u * 0.05, -u * 0.95);
    ctx.bezierCurveTo(x + u * 0.5, -u * 0.85, x + u * 0.85, -u * 0.45, x + u * 0.66, 0);
  } else ctx.ellipse(x, 0, u * 0.66, u * 0.78, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Ribs: the shell is held from outside, the pressure is inside.
  ctx.strokeStyle = shade;
  for (const k of [-0.3, 0, 0.3]) {
    ctx.beginPath();
    ctx.ellipse(x, 0, Math.abs(k) * u * 1.2 + 0.5, u * 0.74, 0, Math.PI * (k < 0 ? 1 : 1.5), Math.PI * (k > 0 ? 2 : 1.5));
    ctx.stroke();
  }
  // Air lock and windows.
  ctx.fillStyle = shade;
  ctx.fillRect(x - u * 0.15, -u * 0.26, u * 0.3, u * 0.26);
  ctx.fillStyle = lamp;
  for (const k of [-0.36, 0.36]) {
    ctx.beginPath();
    ctx.arc(x + k * u, -u * 0.36, u * 0.07, 0, TAU);
    ctx.fill();
  }
}

function rig(ctx: CanvasRenderingContext2D, u: number, bio: boolean, skin: string, shade: string, dark: string, lamp: string, beat: number): void {
  ctx.strokeStyle = dark;
  const dip = u * 0.12 * Math.abs(2 * beat - 1);
  if (bio) {
    // A trunk that sends its roots down.
    ctx.strokeStyle = skin;
    ctx.lineWidth = u * 0.13;
    for (const k of [-0.55, -0.2, 0.22, 0.56]) {
      ctx.beginPath();
      ctx.moveTo(k * u * 0.3, -u * 0.75 + dip);
      ctx.quadraticCurveTo(k * u * 1.1, -u * 0.5, k * u, u * 0.05);
      ctx.stroke();
    }
    ctx.lineWidth = Math.max(1, u * 0.05);
    ctx.strokeStyle = dark;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, -u * 0.85 + dip, u * 0.34, u * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = shade;
    ctx.fillRect(u * 0.28, -u * 0.42, u * 0.5, u * 0.42);
    ctx.strokeRect(u * 0.28, -u * 0.42, u * 0.5, u * 0.42);
    // Tower and drill string.
    ctx.strokeStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-u * 0.5, 0);
    ctx.lineTo(-u * 0.12, -u * 1.25);
    ctx.lineTo(u * 0.26, 0);
    ctx.moveTo(-u * 0.38, -u * 0.4);
    ctx.lineTo(u * 0.14, -u * 0.4);
    ctx.moveTo(-u * 0.25, -u * 0.82);
    ctx.lineTo(u * 0.01, -u * 0.82);
    ctx.stroke();
    ctx.fillStyle = dark;
    ctx.fillRect(-u * 0.16, -u * 1.05 + dip, u * 0.08, u * 1.1);
  }
  ctx.fillStyle = lamp;
  ctx.beginPath();
  ctx.arc(bio ? 0 : -u * 0.12, bio ? -u * 0.86 + dip : -u * 1.3, u * 0.08, 0, TAU);
  ctx.fill();
}
