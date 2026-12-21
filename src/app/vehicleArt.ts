/**
 * F6.0-02 procedural 2.5D vehicle art (no assets). A vehicle is drawn from its
 * look (class, style, part ids) and its blueprint seed: the same design always
 * looks the same (after a reload too), different designs differ in controlled
 * ways (proportions, hue, part variants). Parts are drawn as simple volumes with
 * a light gradient; drives animate with a shared phase (wheels turn, legs step,
 * wings and fins beat, propellers spin). Local frame: x forward, y up (away
 * from the ground); the caller rotates it onto the planet.
 */
import type { VehicleLook } from '../sim/types';

/** Deterministic 0..1 values from a seed (no RNG state). */
function rnd(seed: number, k: number): number {
  let h = (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface VehicleArtOpts {
  /** Owner colour (accent stripe / markings). */
  accent: string;
  /** Animation phase (0.. any; e.g. ms / 120); moving = true animates the drive. */
  phase: number;
  moving: boolean;
}

function shade(ctx: CanvasRenderingContext2D, x0: number, y0: number, y1: number, light: string, dark: string): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x0, y1);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  return g;
}
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

/**
 * Draw a vehicle centred at (0,0) with height `h` px (length about 2h), facing +x.
 * The caller translates/rotates the context.
 */
export function drawVehicleLocal(ctx: CanvasRenderingContext2D, look: VehicleLook, h: number, o: VehicleArtOpts): void {
  const p = look.parts;
  const sd = look.seed >>> 0;
  const L = h * (1.7 + rnd(sd, 1) * 0.5);
  const H = h * (0.5 + rnd(sd, 2) * 0.15);
  const variant = Math.floor(rnd(sd, 3) * 3);
  const t = o.moving ? o.phase : 0;
  const bio = look.style === 'biological';
  const hue = bio ? Math.floor(20 + rnd(sd, 4) * 140) : Math.floor(190 + rnd(sd, 4) * 40);
  const light = bio ? `hsl(${hue} 45% 58%)` : `hsl(${hue} 12% 72%)`;
  const dark = bio ? `hsl(${hue} 50% 26%)` : `hsl(${hue} 18% 30%)`;
  const line = 'rgba(10,12,14,0.75)';
  ctx.lineWidth = Math.max(0.8, h / 22);
  ctx.lineJoin = 'round';
  const cls = look.cls;
  const baseY = cls === 'land' ? H * 0.35 : 0;

  // Ground shadow (land/sea only).
  if (cls === 'land' || cls === 'sea') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, baseY + H * 0.55, L * 0.55, H * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- drive under/behind the hull
  const drive = p.drive ?? '';
  ctx.strokeStyle = line;
  if (drive === 'm_wheels' || drive === 'm_tracks') {
    const n = drive === 'm_wheels' ? 2 + (variant === 2 ? 1 : 0) : 4;
    const r = drive === 'm_wheels' ? H * 0.32 : H * 0.2;
    if (drive === 'm_tracks') {
      ctx.fillStyle = '#23272b';
      rr(ctx, -L * 0.45, baseY + H * 0.05, L * 0.9, r * 2.4, r * 1.2);
      ctx.fill();
      ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      const x = -L * 0.32 + (i * L * 0.64) / (n - 1);
      const y = baseY + H * 0.05 + r * (drive === 'm_tracks' ? 1.2 : 1);
      ctx.fillStyle = shade(ctx, x, y - r, y + r, '#55595e', '#1c1e21');
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Spokes turn with the phase.
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = t * 0.9 + (k * Math.PI * 2) / 3;
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      }
      ctx.stroke();
    }
  } else if (drive === 'b_legs') {
    const pairs = 3;
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(1, h / 9);
    for (let i = 0; i < pairs; i++) {
      const x = -L * 0.3 + (i * L * 0.6) / (pairs - 1);
      const step = Math.sin(t * 1.4 + i * 2.1) * H * 0.25;
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.lineTo(x + step + H * 0.15, baseY + H * 0.35);
      ctx.lineTo(x + step, baseY + H * 0.75);
      ctx.stroke();
    }
    ctx.lineWidth = Math.max(0.8, h / 22);
  }

  // ---- hull
  const hull = p.hull ?? '';
  const top = baseY - H;
  if (hull === 'm_frame') {
    ctx.fillStyle = shade(ctx, 0, top, baseY + H * 0.1, light, dark);
    rr(ctx, -L * 0.5, top + H * 0.35, L, H * 0.75, H * 0.12);
    ctx.fill();
    ctx.stroke();
    // Cab (front, variant height).
    ctx.fillStyle = shade(ctx, 0, top, top + H * 0.4, light, dark);
    rr(ctx, L * (0.05 + variant * 0.05), top - H * (0.05 + variant * 0.08), L * 0.38, H * 0.48, H * 0.1);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(160,210,255,0.8)';
    rr(ctx, L * (0.22 + variant * 0.05), top + H * 0.02 - variant * H * 0.08, L * 0.17, H * 0.22, H * 0.05);
    ctx.fill();
  } else if (hull === 'm_sealed' || hull === 'm_airframe') {
    const air = hull === 'm_airframe';
    const hh = air ? H * 0.55 : H * 0.8;
    ctx.fillStyle = shade(ctx, 0, -hh / 2, hh / 2, light, dark);
    ctx.beginPath();
    ctx.ellipse(0, baseY - hh * 0.3, L * 0.5, hh / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!air) {
      // Conning tower (sub) / deck house (sea).
      ctx.fillStyle = shade(ctx, 0, -hh, 0, light, dark);
      rr(ctx, -L * 0.05 - variant * L * 0.04, baseY - hh * 1.05, L * 0.2, hh * 0.45, hh * 0.1);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(160,210,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(L * 0.33, baseY - hh * 0.38, L * 0.07, hh * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (hull === 'b_carapace' || hull === 'b_glider') {
    ctx.fillStyle = shade(ctx, 0, top, baseY, light, dark);
    const segs = 3 + variant;
    for (let i = segs - 1; i >= 0; i--) {
      const x = -L * 0.35 + (i * L * 0.6) / Math.max(1, segs - 1);
      const pulse = 1 + Math.sin(t * 0.7 + i) * 0.03;
      ctx.beginPath();
      ctx.ellipse(x, baseY - H * 0.45, (L / segs) * 0.75, H * 0.55 * pulse * (hull === 'b_glider' ? 0.5 : 1), 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (hull === 'b_mantle') {
    ctx.fillStyle = shade(ctx, 0, -H, H * 0.3, light, dark);
    const pulse = 1 + Math.sin(t * 0.8) * 0.06;
    ctx.beginPath();
    ctx.moveTo(L * 0.5, baseY - H * 0.3);
    ctx.quadraticCurveTo(L * 0.2, baseY - H * 1.0 * pulse, -L * 0.45, baseY - H * 0.35);
    ctx.quadraticCurveTo(L * 0.1, baseY + H * 0.35 * pulse, L * 0.5, baseY - H * 0.3);
    ctx.fill();
    ctx.stroke();
    // Trailing tentacles.
    ctx.strokeStyle = dark;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.42, baseY - H * 0.35 + k * H * 0.1);
      ctx.quadraticCurveTo(-L * 0.6, baseY - H * 0.3 + k * H * 0.1 + Math.sin(t + k) * H * 0.15, -L * 0.75, baseY - H * 0.25 + k * H * 0.12);
      ctx.stroke();
    }
    ctx.strokeStyle = line;
  }

  // ---- accent stripe (owner)
  ctx.strokeStyle = o.accent;
  ctx.lineWidth = Math.max(1, h / 12);
  ctx.beginPath();
  ctx.moveTo(-L * 0.38, baseY - H * 0.25);
  ctx.lineTo(L * 0.05, baseY - H * 0.25);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, h / 22);
  ctx.strokeStyle = line;

  // ---- tank / cargo / power
  const tank = p.tank ?? '';
  if (tank === 'm_cargo' || tank === 'b_crop') {
    ctx.fillStyle = bio ? shade(ctx, 0, top, baseY, light, dark) : '#8a7a55';
    rr(ctx, -L * 0.48, top + H * 0.05, L * 0.42, H * 0.38, H * 0.06);
    ctx.fill();
    ctx.stroke();
  } else if (tank === 'm_tank_s' || tank === 'm_tank_l') {
    const w = tank === 'm_tank_l' ? L * 0.34 : L * 0.22;
    ctx.fillStyle = shade(ctx, 0, top + H * 0.1, top + H * 0.4, '#d9d3c4', '#7a7466');
    rr(ctx, -L * 0.46, top + H * 0.12, w, H * 0.26, H * 0.13);
    ctx.fill();
    ctx.stroke();
  } else if (tank === 'b_fat') {
    ctx.fillStyle = 'rgba(240,214,140,0.85)';
    ctx.beginPath();
    ctx.ellipse(-L * 0.32, top + H * 0.3, L * 0.12, H * 0.18 * (1 + Math.sin(t * 0.6) * 0.05), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  const power = p.power ?? '';
  if (power === 'm_engine' || power === 'm_solvent') {
    ctx.fillStyle = '#3a3d41';
    rr(ctx, -L * 0.52, top + H * 0.15, L * 0.08, H * 0.5, H * 0.03);
    ctx.fill();
    ctx.stroke();
    if (o.moving) {
      ctx.fillStyle = power === 'm_engine' ? 'rgba(255,170,60,0.7)' : 'rgba(170,200,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(-L * 0.6 - Math.abs(Math.sin(t * 3)) * L * 0.05, top + H * 0.4, L * 0.07, H * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (power === 'b_metabolic') {
    ctx.fillStyle = `rgba(220,90,110,${0.45 + Math.sin(t * 2) * 0.15})`;
    ctx.beginPath();
    ctx.arc(-L * 0.05, baseY - H * 0.55, H * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- other drives drawn over the hull
  if (drive === 'm_screw' || drive === 'm_prop') {
    const x = drive === 'm_prop' ? L * 0.55 : -L * 0.55;
    const y = baseY - H * 0.3;
    ctx.strokeStyle = '#2b2e31';
    ctx.lineWidth = Math.max(1, h / 10);
    const a = t * 4;
    ctx.beginPath();
    ctx.moveTo(x, y - Math.cos(a) * H * 0.4);
    ctx.lineTo(x, y + Math.cos(a) * H * 0.4);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.8, h / 22);
    ctx.strokeStyle = line;
  }
  if (drive === 'm_prop' || drive === 'b_wings') {
    // Wings: fixed for the plane, beating for the organic flier.
    const beat = drive === 'b_wings' ? Math.sin(t * 2.2) * H * 0.6 : 0;
    ctx.fillStyle = drive === 'b_wings' ? 'rgba(230,220,200,0.75)' : shade(ctx, 0, -H, 0, light, dark);
    ctx.beginPath();
    ctx.moveTo(L * 0.1, baseY - H * 0.35);
    ctx.lineTo(-L * 0.25, baseY - H * 0.35 - H * 0.9 - beat);
    ctx.lineTo(-L * 0.3, baseY - H * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Tail.
    ctx.beginPath();
    ctx.moveTo(-L * 0.42, baseY - H * 0.4);
    ctx.lineTo(-L * 0.55, baseY - H * 0.95);
    ctx.lineTo(-L * 0.5, baseY - H * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (drive === 'b_fins') {
    ctx.fillStyle = dark;
    const f = Math.sin(t * 2) * H * 0.25;
    ctx.beginPath();
    ctx.moveTo(-L * 0.45, baseY - H * 0.3);
    ctx.lineTo(-L * 0.68, baseY - H * 0.7 + f);
    ctx.lineTo(-L * 0.62, baseY - H * 0.3);
    ctx.lineTo(-L * 0.68, baseY + H * 0.1 - f);
    ctx.closePath();
    ctx.fill();
  }

  // ---- protection
  if (p.protect === 'm_pressure') {
    ctx.strokeStyle = 'rgba(30,30,30,0.6)';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(k * L * 0.18, baseY - H * 0.65);
      ctx.lineTo(k * L * 0.18, baseY + H * 0.05);
      ctx.stroke();
    }
    ctx.strokeStyle = line;
  } else if (p.protect === 'm_thermal' || p.protect === 'b_thick') {
    ctx.fillStyle = p.protect === 'm_thermal' ? 'rgba(220,190,90,0.7)' : 'rgba(120,90,60,0.5)';
    rr(ctx, -L * 0.2, baseY - H * 0.15, L * 0.5, H * 0.12, H * 0.05);
    ctx.fill();
  }

  // ---- sensors
  const sensor = p.sensor ?? '';
  ctx.fillStyle = '#1b1d1f';
  if (sensor === 'm_camera' || sensor === 'm_optic') {
    const mast = sensor === 'm_optic' ? H * 0.5 : H * 0.15;
    ctx.beginPath();
    ctx.moveTo(L * 0.15, top + H * 0.1);
    ctx.lineTo(L * 0.15, top - mast);
    ctx.stroke();
    ctx.fillStyle = sensor === 'm_optic' ? 'rgba(120,200,255,0.95)' : '#444';
    ctx.beginPath();
    ctx.arc(L * 0.15, top - mast, H * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (sensor === 'm_sonar') {
    ctx.fillStyle = '#5e6a72';
    ctx.beginPath();
    ctx.ellipse(L * 0.3, baseY + H * 0.1, L * 0.08, H * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (sensor === 'm_sampler' || sensor === 'b_probe') {
    // Sampling arm / proboscis reaching to the ground at the front.
    ctx.strokeStyle = sensor === 'b_probe' ? dark : '#3b3f44';
    ctx.lineWidth = Math.max(1, h / 12);
    const dip = Math.sin(t * 0.8) * H * 0.1;
    ctx.beginPath();
    ctx.moveTo(L * 0.42, baseY - H * 0.3);
    ctx.lineTo(L * 0.62, baseY - H * 0.1);
    ctx.lineTo(L * 0.66, baseY + H * 0.4 + dip);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.8, h / 22);
    ctx.strokeStyle = line;
  } else if (sensor === 'b_eyes' || sensor === 'b_keen') {
    const stalk = sensor === 'b_keen' ? H * 0.45 : H * 0.1;
    ctx.strokeStyle = dark;
    for (let k = 0; k < 2; k++) {
      const x = L * (0.3 + k * 0.08);
      ctx.beginPath();
      ctx.moveTo(x, baseY - H * 0.7);
      ctx.lineTo(x + H * 0.05, baseY - H * 0.7 - stalk);
      ctx.stroke();
      ctx.fillStyle = '#f2f0d8';
      ctx.beginPath();
      ctx.arc(x + H * 0.05, baseY - H * 0.7 - stalk, H * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(x + H * 0.08, baseY - H * 0.7 - stalk, H * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = line;
  } else if (sensor === 'b_lateral') {
    ctx.strokeStyle = 'rgba(250,240,200,0.8)';
    ctx.setLineDash([H * 0.08, H * 0.08]);
    ctx.beginPath();
    ctx.moveTo(-L * 0.35, baseY - H * 0.45);
    ctx.lineTo(L * 0.4, baseY - H * 0.45);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = line;
  }
}

/** A compact map icon by class (far zoom): chevron (land), boat (sea), lens (sub), delta (air). */
export function drawVehicleIcon(ctx: CanvasRenderingContext2D, cls: VehicleLook['cls'], s: number): void {
  ctx.beginPath();
  if (cls === 'land') {
    ctx.moveTo(s * 1.3, 0);
    ctx.lineTo(-s, -s);
    ctx.lineTo(-s * 0.4, 0);
    ctx.lineTo(-s, s);
  } else if (cls === 'sea') {
    ctx.moveTo(s * 1.3, 0);
    ctx.lineTo(s * 0.6, -s * 0.8);
    ctx.lineTo(-s, -s * 0.8);
    ctx.lineTo(-s, s * 0.8);
    ctx.lineTo(s * 0.6, s * 0.8);
  } else if (cls === 'sub') {
    ctx.ellipse(0, 0, s * 1.3, s * 0.65, 0, 0, Math.PI * 2);
  } else {
    ctx.moveTo(s * 1.4, 0);
    ctx.lineTo(-s, -s * 1.2);
    ctx.lineTo(-s * 0.5, 0);
    ctx.lineTo(-s, s * 1.2);
  }
  ctx.closePath();
}
