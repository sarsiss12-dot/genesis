/**
 * Canvas 2D renderer prototype (F0-06, DEC-0004). Reads the simulation state
 * and draws it; never mutates it.
 */
import { bodyPositions } from '../sim/orbit';
import { isOcean } from '../sim/coords';
import type { Body, BuildingType, GameState, Id } from '../sim/types';
import type { Camera } from './camera';
import { atmosphereVisualRadius, layerVisualRadius, layoutSystem, meteorView, systemDistance, unitViewPosition, type VisualBody } from './scale';

const TAU = Math.PI * 2;

export const BUILDING_STYLE: Record<BuildingType, { color: string; label: string }> = {
  farm: { color: '#9ccc65', label: 'Çiftlik' },
  housing: { color: '#ffd54f', label: 'Konut' },
  workshop: { color: '#90a4ae', label: 'Atölye' },
  mine: { color: '#a1887f', label: 'Maden' },
  launchpad: { color: '#ef5350', label: 'Rampa' },
};

export interface Flash {
  x: number;
  y: number;
  bodyId: Id;
  angle: number;
  until: number;
  kind: string;
}

export interface RenderOptions {
  alpha: number;
  now: number;
  selectedUnit: Id | null;
  selectedSector: { bodyId: Id; index: number } | null;
  flashes: Flash[];
}

export interface RenderStats {
  bodiesDrawn: number;
  sectorsDrawn: number;
  buildingGroups: number;
  unitsDrawn: number;
  meteorsDrawn: number;
}

let starfield: { x: number; y: number; a: number }[] | null = null;

function terrainColor(body: Body, elevation: number, ocean: boolean): string {
  if (body.kind === 'moon' || body.kind === 'asteroid') {
    const v = Math.max(60, Math.min(170, 115 + elevation / 60));
    return `rgb(${v},${v},${v - 6})`;
  }
  if (body.surfaceKind === 'gas') return '#c9a46b';
  if (ocean) {
    const d = Math.max(0, Math.min(1, -(elevation - body.seaLevelM) / 4000));
    return `rgb(${20 - 10 * d},${70 - 30 * d},${130 - 40 * d})`;
  }
  const h = Math.max(0, Math.min(1, (elevation - body.seaLevelM) / 5000));
  if (h > 0.85) return 'rgb(215,218,222)'; // snow caps
  // lowland green -> upland brown
  return `rgb(${Math.round(64 + 90 * h)},${Math.round(118 - 10 * h)},${Math.round(58 + 12 * h)})`;
}

function bodyBaseColor(b: Body): string {
  if (b.kind === 'star') return '#ffd27a';
  if (b.surfaceKind === 'gas') return '#c9a46b';
  if (b.kind === 'planet') return '#3d6a5a';
  return '#9e9e9e';
}

export function render(ctx: CanvasRenderingContext2D, state: GameState, cam: Camera, opts: RenderOptions): RenderStats {
  const stats: RenderStats = { bodiesDrawn: 0, sectorsDrawn: 0, buildingGroups: 0, unitsDrawn: 0, meteorsDrawn: 0 };
  const t = (state.tick + opts.alpha) * 60;
  const layout = layoutSystem(state, t);
  const { width, height } = cam;

  // The caller sets the device-pixel-ratio transform; everything here is in CSS pixels.
  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, width, height);
  drawStarfield(ctx, width, height);

  const stateColor = new Map(state.states.map((s) => [s.id, s.color]));
  const stars = state.bodies.filter((b) => b.kind === 'star');

  // Orbit lines.
  ctx.lineWidth = 1;
  for (const b of state.bodies) {
    if (!b.orbit || b.kind === 'star') continue;
    const parent = b.orbit.parentId === null ? { x: 0, y: 0, r: 0 } : layout.get(b.orbit.parentId)!;
    const dist = b.orbit.parentId === null ? systemDistance(b.orbit.radiusKm) : Math.hypot(layout.get(b.id)!.x - parent.x, layout.get(b.id)!.y - parent.y);
    const sp = cam.worldToScreen(parent);
    const sr = dist * cam.zoom;
    if (sr < 2 || sr > 20000) continue;
    ctx.strokeStyle = b.kind === 'asteroid' ? 'rgba(140,140,160,0.10)' : 'rgba(120,150,200,0.22)';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sr, 0, TAU);
    ctx.stroke();
  }

  for (const b of state.bodies) {
    const vis = layout.get(b.id)!;
    const sp = cam.worldToScreen(vis);
    const sr = vis.r * cam.zoom;
    const margin = sr * 2.2 + 40;
    if (sp.x < -margin || sp.y < -margin || sp.x > width + margin || sp.y > height + margin) continue;
    stats.bodiesDrawn++;
    if (b.kind === 'star') {
      drawStar(ctx, sp.x, sp.y, sr);
      continue;
    }
    const light = nearestStarDir(vis, stars.map((s) => layout.get(s.id)!));
    drawBody(ctx, b, vis, sp.x, sp.y, sr, light, stateColor, opts, stats);
  }

  // Units.
  for (const u of state.units) {
    const b = state.bodies.find((x) => x.id === u.bodyId)!;
    const vis = layout.get(b.id)!;
    const sr = vis.r * cam.zoom;
    if (sr < 12) continue;
    const worldAngle = u.layer === 'orbit' ? u.angle : u.angle + vis.rotation;
    const { x, y } = cam.worldToScreen(unitViewPosition(b, vis, u));
    ctx.fillStyle = stateColor.get(u.owner) ?? '#fff';
    ctx.strokeStyle = opts.selectedUnit === u.id ? '#ffffff' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = opts.selectedUnit === u.id ? 2 : 1;
    const s = Math.max(3, Math.min(7, sr / 25));
    ctx.beginPath();
    if (u.kind === 'ground') {
      const a = worldAngle * TAU;
      ctx.moveTo(x + Math.cos(a) * s * 1.4, y + Math.sin(a) * s * 1.4);
      ctx.lineTo(x + Math.cos(a + 2.4) * s, y + Math.sin(a + 2.4) * s);
      ctx.lineTo(x + Math.cos(a - 2.4) * s, y + Math.sin(a - 2.4) * s);
      ctx.closePath();
    } else if (u.kind === 'aircraft') {
      ctx.arc(x, y, s * 0.8, 0, TAU);
    } else {
      ctx.rect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6);
    }
    ctx.fill();
    ctx.stroke();
    if (u.status === 'stalled') {
      ctx.fillStyle = '#ff5252';
      ctx.font = 'bold 11px system-ui';
      ctx.fillText('!', x + s + 2, y - s);
    }
    stats.unitsDrawn++;
  }

  // Meteors.
  if (state.meteors.length) {
    const pos = bodyPositions(state.bodies, t);
    for (const m of state.meteors) {
      const p = { x: m.x + m.vx * opts.alpha * 60, y: m.y + m.vy * opts.alpha * 60 };
      const vp = meteorView(state, layout, pos, p);
      const sp = cam.worldToScreen(vp);
      if (sp.x < -20 || sp.y < -20 || sp.x > width + 20 || sp.y > height + 20) continue;
      const vlen = Math.hypot(m.vx, m.vy) || 1;
      ctx.strokeStyle = 'rgba(255,170,90,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - (m.vx / vlen) * 14, sp.y - (m.vy / vlen) * 14);
      ctx.stroke();
      ctx.fillStyle = '#ffe0b2';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.5, 0, TAU);
      ctx.fill();
      stats.meteorsDrawn++;
    }
  }

  // Impact flashes (presentation only).
  for (const f of opts.flashes) {
    if (f.until < opts.now) continue;
    const b = layout.get(f.bodyId);
    if (!b) continue;
    const a = (f.angle + b.rotation) * TAU;
    const sp = cam.worldToScreen({ x: b.x + b.r * Math.cos(a), y: b.y + b.r * Math.sin(a) });
    const k = (f.until - opts.now) / 1500;
    ctx.fillStyle = `rgba(255,${f.kind === 'airburst' ? 255 : 120},60,${0.8 * k})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 6 + 18 * (1 - k), 0, TAU);
    ctx.fill();
  }
  return stats;
}

function nearestStarDir(vis: VisualBody, stars: VisualBody[]): { x: number; y: number } {
  let best = stars[0] ?? { x: 0, y: 0 };
  let bd = Infinity;
  for (const s of stars) {
    const d = Math.hypot(vis.x - s.x, vis.y - s.y);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  const dx = vis.x - best.x;
  const dy = vis.y - best.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

function drawStarfield(ctx: CanvasRenderingContext2D, w: number, h: number) {
  if (!starfield) {
    // Presentation-only pseudo-random field (fixed LCG so it is stable between frames).
    let s = 12345;
    const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
    starfield = Array.from({ length: 220 }, () => ({ x: r(), y: r(), a: 0.2 + 0.6 * r() }));
  }
  for (const st of starfield) {
    ctx.fillStyle = `rgba(255,255,255,${st.a})`;
    ctx.fillRect(st.x * w, st.y * h, 1.2, 1.2);
  }
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 3);
  g.addColorStop(0, 'rgba(255,240,200,1)');
  g.addColorStop(0.3, 'rgba(255,200,110,0.6)');
  g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1.5, r), 0, TAU);
  ctx.fill();
}

function drawBody(
  ctx: CanvasRenderingContext2D,
  b: Body,
  vis: VisualBody,
  x: number,
  y: number,
  r: number,
  light: { x: number; y: number },
  stateColor: Map<Id, string>,
  opts: RenderOptions,
  stats: RenderStats,
) {
  if (r < 1.2) {
    ctx.fillStyle = bodyBaseColor(b);
    ctx.fillRect(x - 1, y - 1, 2, 2);
    return;
  }
  const n = b.sectors.length;
  // Atmosphere band.
  if (b.atmosphereKm > 0 && r > 6) {
    const ar = atmosphereVisualRadius(b, vis) * (r / vis.r);
    const g = ctx.createRadialGradient(x, y, r, x, y, ar);
    g.addColorStop(0, 'rgba(120,180,255,0.35)');
    g.addColorStop(1, 'rgba(120,180,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, ar, 0, TAU);
    ctx.fill();
  }
  // Rotating surface: sector wedges (polar view of the body).
  if (r > 10 && n > 0) {
    // Base fill hides anti-aliasing seams between wedges.
    ctx.fillStyle = bodyBaseColor(b);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    for (let i = 0; i < n; i++) {
      const sec = b.sectors[i]!;
      const a0 = (i / n + vis.rotation) * TAU;
      const a1 = ((i + 1) / n + vis.rotation) * TAU + 0.002;
      ctx.fillStyle = terrainColor(b, sec.elevationM, isOcean(b, sec));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, a0, a1);
      ctx.closePath();
      ctx.fill();
      if (sec.damage > 0) {
        ctx.fillStyle = `rgba(200,40,20,${Math.min(0.7, sec.damage / 1000 + 0.1)})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, r, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      stats.sectorsDrawn++;
    }
  } else {
    ctx.fillStyle = bodyBaseColor(b);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  // Spherical shading: highlight toward the star, terminator shadow away from it.
  const hl = ctx.createRadialGradient(x - light.x * r * 0.45, y - light.y * r * 0.45, r * 0.05, x, y, r * 1.05);
  hl.addColorStop(0, 'rgba(255,255,255,0.28)');
  hl.addColorStop(0.55, 'rgba(255,255,255,0.03)');
  hl.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  const term = ctx.createLinearGradient(x - light.x * r, y - light.y * r, x + light.x * r, y + light.y * r);
  term.addColorStop(0.45, 'rgba(0,0,10,0)');
  term.addColorStop(0.62, 'rgba(0,0,10,0.55)');
  term.addColorStop(1, 'rgba(0,0,10,0.75)');
  ctx.fillStyle = term;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();

  if (r <= 10) return;
  // Ownership rim.
  ctx.lineWidth = Math.max(2, r * 0.04);
  for (let i = 0; i < n; i++) {
    const sec = b.sectors[i]!;
    if (sec.owner === null) continue;
    ctx.strokeStyle = stateColor.get(sec.owner) ?? '#fff';
    ctx.beginPath();
    ctx.arc(x, y, r + ctx.lineWidth / 2, (i / n + vis.rotation) * TAU, ((i + 1) / n + vis.rotation) * TAU);
    ctx.stroke();
  }
  // Selected sector.
  if (opts.selectedSector && opts.selectedSector.bodyId === b.id) {
    const i = opts.selectedSector.index;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r + 4, (i / n + vis.rotation) * TAU, ((i + 1) / n + vis.rotation) * TAU);
    ctx.closePath();
    ctx.stroke();
  }
  // Craters as rim notches (minimum visible size).
  for (const c of b.craters) {
    const a = (c.angle + vis.rotation) * TAU;
    const cr = Math.max(2, (c.radiusKm / b.radiusKm) * r);
    ctx.fillStyle = 'rgba(30,20,15,0.9)';
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, cr, 0, TAU);
    ctx.fill();
  }
  // Symbolic grouped buildings along the circumference.
  if (r > 25) {
    const showLabels = r > 110;
    const size = Math.max(3, Math.min(8, r / 22));
    for (let i = 0; i < n; i++) {
      const sec = b.sectors[i]!;
      const entries = Object.entries(sec.buildings) as [BuildingType, number][];
      if (!entries.length) continue;
      const a = ((i + 0.5) / n + vis.rotation) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      entries.forEach(([type, count], k) => {
        const d = r + 8 + k * (size * 2.4);
        const bx = x + ca * d;
        const by = y + sa * d;
        ctx.fillStyle = BUILDING_STYLE[type].color;
        ctx.fillRect(bx - size / 2, by - size / 2, size, size);
        if (showLabels) {
          ctx.fillStyle = '#e8eef6';
          ctx.font = `${Math.round(size * 1.3)}px system-ui`;
          ctx.fillText(`×${count}`, bx + size * 0.8, by + size * 0.45);
        }
        stats.buildingGroups++;
      });
    }
  }
  // Orbit ring for satellites.
  if (r > 12) {
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(200,220,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, layerVisualRadius(b, vis, 'orbit', 400) * (r / vis.r), 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

