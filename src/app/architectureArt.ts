/**
 * Procedural building forms (F4.0-08), presentation only. A building is drawn
 * from two independent parts:
 *  - the massing comes from the species' architecture style (shell domes,
 *    lattice frames, mineral strata, organic fibre bulbs);
 *  - the silhouette and adornments come from the building's function
 *    (height, chimney, headframe, panel, cooling tower, mast, cylinders…).
 * So the same function reads the same across styles, and two styles differ in
 * shape, not only colour. Construction progress (scaffold + partial fill),
 * demolition marks and damage (cracks, darkening, smoke) are layered on top.
 * Local frame: origin at the ground centre, +x along the surface, -y up.
 */
import { drawStalk } from './moduleArt';
import type { ArchStyle, BuildingType } from '../sim/types';
import { ART_VERSION, BASE_TONE, drawHall, hallOutline, HALL_TYPES, mix, type ArtBase } from './baseArt';

/** F6.3-06: the art profile of one drawn building (base element of its builder, seabed shell). */
export interface ArtOpts {
  base: ArtBase;
  sealed?: boolean;
  /** KOMPLEKS-3: a grown colony has stalks instead of lattice pylons. */
  craft?: 'organic' | undefined;
}
/** Hall proportion: halls are wider and lower than the F4.0 massing (same slot, same anchor). */
const HALL_W = 1.0;
const HALL_H = 0.72;

/** Height of a function relative to the slot width (silhouette). */
export const FUNC_HEIGHT: Record<BuildingType, number> = {
  housing: 1.0,
  admin: 1.35,
  farm: 0.32,
  pump: 0.5,
  mine: 0.85,
  refinery: 1.0,
  workshop: 0.7,
  storage: 0.55,
  solar: 0.45,
  geothermal: 0.9,
  battery: 0.6,
  pylon: 1.5,
  launchpad: 1.2,
  ranch: 0.45,
  tank: 0.7,
  biolab: 0.8,
  techlab: 0.85,
  observatory: 1.15,
  collector: 0.6,
  reactor: 1.05,
};

/** Stroke tint per style (the fill stays the function colour). */
export const STYLE_INK: Record<ArchStyle, string> = {
  shell: 'rgba(20,40,60,0.85)',
  lattice: 'rgba(30,30,30,0.9)',
  strata: 'rgba(50,30,20,0.85)',
  fiber: 'rgba(20,50,20,0.85)',
};

/** Massing path of a style (base body, width w, height h). */
export function massing(ctx: CanvasRenderingContext2D, style: ArchStyle, w: number, h: number): void {
  const hw = w / 2;
  ctx.beginPath();
  switch (style) {
    case 'shell':
      // Jointed shells: a dome on a short ring wall.
      ctx.moveTo(-hw, 0);
      ctx.lineTo(-hw, -h * 0.25);
      ctx.ellipse(0, -h * 0.25, hw, h * 0.75, 0, Math.PI, 0);
      ctx.lineTo(hw, 0);
      ctx.closePath();
      break;
    case 'lattice':
      // Tapered frame tower.
      ctx.moveTo(-hw, 0);
      ctx.lineTo(-hw * 0.55, -h);
      ctx.lineTo(hw * 0.55, -h);
      ctx.lineTo(hw, 0);
      ctx.closePath();
      break;
    case 'strata': {
      // Stacked mineral layers, each narrower, with a crystal cap.
      const layers = 3;
      const lh = (h * 0.8) / layers;
      ctx.moveTo(-hw, 0);
      for (let i = 0; i < layers; i++) {
        const x = hw * (1 - i * 0.18);
        ctx.lineTo(-x, -(i + 1) * lh);
        if (i < layers - 1) ctx.lineTo(-hw * (1 - (i + 1) * 0.18), -(i + 1) * lh);
      }
      ctx.lineTo(0, -h);
      for (let i = layers - 1; i >= 0; i--) {
        const x = hw * (1 - i * 0.18);
        if (i < layers - 1) ctx.lineTo(hw * (1 - (i + 1) * 0.18), -(i + 1) * lh);
        ctx.lineTo(x, -(i + 1) * lh);
      }
      ctx.lineTo(hw, 0);
      ctx.closePath();
      break;
    }
    case 'fiber':
      // Grown bulb on a narrow stem.
      ctx.moveTo(-hw * 0.35, 0);
      ctx.bezierCurveTo(-hw * 0.3, -h * 0.3, -hw * 1.1, -h * 0.45, -hw * 0.7, -h * 0.85);
      ctx.bezierCurveTo(-hw * 0.4, -h * 1.05, hw * 0.4, -h * 1.05, hw * 0.7, -h * 0.85);
      ctx.bezierCurveTo(hw * 1.1, -h * 0.45, hw * 0.3, -h * 0.3, hw * 0.35, 0);
      ctx.closePath();
      break;
  }
}

/** Style detail lines inside the massing (seams, braces, layer lines, fibres). */
function styleLines(ctx: CanvasRenderingContext2D, style: ArchStyle, w: number, h: number): void {
  const hw = w / 2;
  ctx.beginPath();
  if (style === 'shell') {
    for (const f of [0.45, 0.75]) ctx.ellipse(0, -h * 0.25, hw * f, h * 0.75 * f, 0, Math.PI, 0);
  } else if (style === 'lattice') {
    ctx.moveTo(-hw, 0);
    ctx.lineTo(hw * 0.55, -h);
    ctx.moveTo(hw, 0);
    ctx.lineTo(-hw * 0.55, -h);
    ctx.moveTo(-hw * 0.78, -h * 0.5);
    ctx.lineTo(hw * 0.78, -h * 0.5);
  } else if (style === 'strata') {
    for (let i = 1; i < 3; i++) {
      const y = (-i * h * 0.8) / 3;
      ctx.moveTo(-hw * 0.9, y + h * 0.06);
      ctx.lineTo(hw * 0.9, y + h * 0.06);
    }
  } else {
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-hw * 0.4, -h * 0.4, hw * 0.4, -h * 0.6, 0, -h * 0.95);
    ctx.moveTo(-hw * 0.2, -h * 0.15);
    ctx.quadraticCurveTo(-hw * 0.7, -h * 0.6, -hw * 0.3, -h * 0.9);
  }
  ctx.stroke();
}

/** Function adornments (style-independent silhouette features). */
function adorn(ctx: CanvasRenderingContext2D, type: BuildingType, w: number, h: number): void {
  const hw = w / 2;
  ctx.beginPath();
  switch (type) {
    case 'refinery':
      ctx.rect(hw * 0.45, -h * 1.45, w * 0.14, h * 1.45);
      break;
    case 'mine':
      ctx.moveTo(-hw * 0.6, 0);
      ctx.lineTo(0, -h * 1.25);
      ctx.lineTo(hw * 0.6, 0);
      ctx.moveTo(w * 0.12, -h * 1.25);
      ctx.arc(0, -h * 1.25, w * 0.12, 0, Math.PI * 2);
      break;
    case 'collector':
      ctx.moveTo(-hw * 0.9, -h * 1.2);
      ctx.lineTo(-hw * 0.2, -h * 0.7);
      ctx.lineTo(hw * 0.2, -h * 0.7);
      ctx.lineTo(hw * 0.9, -h * 1.2);
      break;
    case 'reactor':
      ctx.moveTo(hw * 0.5, -h);
      ctx.arc(0, -h, hw * 0.5, 0, Math.PI, true);
      break;
    case 'solar':
      ctx.moveTo(-hw * 1.1, -h * 0.9);
      ctx.lineTo(hw * 1.1, -h * 1.35);
      ctx.lineTo(hw * 1.1, -h * 1.2);
      ctx.lineTo(-hw * 1.1, -h * 0.75);
      ctx.closePath();
      break;
    case 'geothermal':
      ctx.moveTo(-hw * 0.5, -h);
      ctx.quadraticCurveTo(-hw * 0.2, -h * 1.15, -hw * 0.35, -h * 1.35);
      ctx.lineTo(hw * 0.35, -h * 1.35);
      ctx.quadraticCurveTo(hw * 0.2, -h * 1.15, hw * 0.5, -h);
      break;
    case 'pylon':
      ctx.moveTo(-hw * 0.8, -h * 0.85);
      ctx.lineTo(hw * 0.8, -h * 0.85);
      ctx.moveTo(-hw * 0.6, -h * 0.65);
      ctx.lineTo(hw * 0.6, -h * 0.65);
      break;
    case 'battery':
      for (const f of [-0.5, 0, 0.5]) ctx.rect(f * w * 0.6 - w * 0.1, -h * 0.95, w * 0.2, h * 0.95);
      break;
    case 'pump':
      ctx.moveTo(hw, -h * 0.3);
      ctx.lineTo(hw * 1.4, -h * 0.3);
      ctx.lineTo(hw * 1.4, 0);
      break;
    case 'admin':
      ctx.moveTo(-w * 0.06, -h);
      ctx.lineTo(0, -h * 1.4);
      ctx.lineTo(w * 0.06, -h);
      break;
    case 'housing':
      for (const fx of [-0.25, 0.25]) for (const fy of [0.35, 0.6]) ctx.rect(fx * w - w * 0.05, -h * fy - h * 0.05, w * 0.1, h * 0.1);
      break;
    case 'farm':
      for (const f of [-0.6, -0.2, 0.2, 0.6]) {
        ctx.moveTo(f * hw * 1.6, 0);
        ctx.lineTo(f * hw * 1.6, -h * 0.5);
      }
      break;
    case 'tank':
      // Vessel bands (liquid/gas tank).
      for (const f of [0.3, 0.6]) {
        ctx.moveTo(-hw * 0.7, -h * f);
        ctx.lineTo(hw * 0.7, -h * f);
      }
      break;
    case 'ranch':
      // Enclosure: a low pen roof and fence posts (closed husbandry / aquaculture pen).
      ctx.moveTo(-hw * 1.2, -h * 0.3);
      ctx.lineTo(hw * 1.2, -h * 0.3);
      for (const f of [-0.9, -0.3, 0.3, 0.9]) {
        ctx.moveTo(f * hw * 1.2, 0);
        ctx.lineTo(f * hw * 1.2, -h * 0.3);
      }
      break;
    case 'storage':
      ctx.moveTo(-hw * 0.8, -h * 0.4);
      ctx.lineTo(hw * 0.8, -h * 0.4);
      break;
    case 'workshop':
      ctx.moveTo(-hw * 0.7, -h * 0.85);
      ctx.lineTo(-hw * 0.4, -h * 1.1);
      ctx.lineTo(-hw * 0.1, -h * 0.85);
      ctx.lineTo(hw * 0.2, -h * 1.1);
      ctx.lineTo(hw * 0.5, -h * 0.85);
      break;
    case 'launchpad':
      ctx.moveTo(-w * 0.08, -h);
      ctx.lineTo(0, -h * 1.35);
      ctx.lineTo(w * 0.08, -h);
      break;
  }
  ctx.stroke();
}

/** Massing width/height for a function in a slot of width w. */
export function formSize(type: BuildingType, w: number): { w: number; h: number } {
  const narrow = type === 'pylon' ? 0.35 : type === 'farm' ? 1 : type === 'solar' ? 0.45 : 0.8;
  return { w: w * narrow, h: w * FUNC_HEIGHT[type] * 0.8 };
}

/**
 * A finished building. damage (permille, the sector's) darkens the form, adds
 * cracks and, above 500, smoke; seed varies crack placement (deterministic).
 */
export function drawArchBuilding(ctx: CanvasRenderingContext2D, style: ArchStyle, type: BuildingType, slotW: number, color: string, damage: number, seed: number, art?: ArtOpts, slotPx = slotW): void {
  const size = formSize(type, slotW);
  const w = size.w;
  // Seeded proportion variety (±10 %), so neighbouring copies of one function are not clones.
  const h = (size.h * (90 + (((seed >>> 0) * 2654435761) >>> 0) % 21)) / 100;
  if (type === 'pylon' && art?.craft === 'organic') {
    drawStalk(ctx, w, h, color);
    return;
  }
  if (art && HALL_TYPES.has(type)) {
    // F6.3-06: base-element grammar (roof, supports, panels, material light) on the family's hall.
    const hw = w * HALL_W;
    const hh = h * HALL_H;
    drawHall(ctx, style, art.base, type, hw, hh, color, seed, art.sealed === true, slotPx);
    if (damage > 0) hallDamage(ctx, style, art.base, hw, hh, damage, seed);
    return;
  }
  if (art) {
    // Other functions keep their F4.0 form with the base material under the accent colour.
    const m = mix(BASE_TONE[art.base], color, 0.6);
    color = `rgb(${Math.round(m[0])},${Math.round(m[1])},${Math.round(m[2])})`;
  }
  // 2.5D: an offset side/shadow face under the front face.
  ctx.save();
  ctx.translate(w * 0.12, -h * 0.04);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  massing(ctx, style, w, h);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = color;
  ctx.strokeStyle = STYLE_INK[style];
  massing(ctx, style, w, h);
  ctx.fill();
  ctx.stroke();
  styleLines(ctx, style, w, h);
  // Function features: dark outline, then the function colour on top (readable on any ground).
  const lw = ctx.lineWidth;
  ctx.lineWidth = lw + 1.5;
  adorn(ctx, type, w, h);
  ctx.lineWidth = lw;
  ctx.strokeStyle = color;
  adorn(ctx, type, w, h);
  if (damage > 0) damageMarks(ctx, style, w, h, damage, seed);
}

/** Bounded sprite cache for finished forms (close zoom draws the same few forms every frame). */
const SPRITES = new Map<string, HTMLCanvasElement>();
const SPRITE_MAX = 160;
const SPRITE_MAX_PX = 160;
const SPRITE_PAD = 3;

/**
 * drawArchBuilding through the sprite cache: the form is rasterised once per
 * style/function/device-pixel size/colour/damage step/height variant and then
 * blitted with the current rotation. Damage is quantised to 250‰ steps and the
 * seeded height to three variants; falls back to direct drawing without a DOM.
 */
export function drawArchBuildingCached(ctx: CanvasRenderingContext2D, style: ArchStyle, type: BuildingType, slotW: number, color: string, damage: number, seed: number, art?: ArtOpts): void {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const scale = t ? Math.hypot(t.a, t.b) : 0;
  const px = Math.round(slotW * scale);
  if (!t || typeof document === 'undefined' || px < 4 || px > SPRITE_MAX_PX) {
    drawArchBuilding(ctx, style, type, slotW, color, damage, seed, art, px || slotW);
    return;
  }
  const dmg = damage <= 0 ? 0 : Math.min(4, Math.ceil(damage / 250)) * 250;
  const variant = (seed >>> 0) % 3;
  const lw = Math.round(ctx.lineWidth * scale * 4) / 4;
  const key = `${style}|${type}|${px}|${color}|${dmg}|${variant}|${lw}|${art ? `${art.base}|${art.sealed ? 1 : 0}|${art.craft ?? ''}|${ART_VERSION}` : '-'}`;
  let c = SPRITES.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.ceil(px * 1.8) + 2 * SPRITE_PAD;
    c.height = Math.ceil(px * 2.5) + 2 * SPRITE_PAD;
    const g = c.getContext('2d');
    if (!g) {
      drawArchBuilding(ctx, style, type, slotW, color, damage, seed, art, px);
      return;
    }
    g.translate(c.width / 2, c.height - SPRITE_PAD);
    g.lineWidth = lw;
    drawArchBuilding(g, style, type, px, color, dmg, variant, art, px);
    if (SPRITES.size >= SPRITE_MAX) SPRITES.delete(SPRITES.keys().next().value!);
    SPRITES.set(key, c);
  }
  ctx.save();
  ctx.scale(1 / scale, 1 / scale);
  ctx.drawImage(c, -c.width / 2, -(c.height - SPRITE_PAD));
  ctx.restore();
}

/** Damage on a hall: darkening over its own silhouette and cracks (same seed, no reroll). */
function hallDamage(ctx: CanvasRenderingContext2D, style: ArchStyle, base: ArtBase, w: number, h: number, damage: number, seed: number): void {
  ctx.save();
  hallOutline(ctx, style, base, w, h);
  ctx.fillStyle = `rgba(0,0,0,${Math.min(0.55, damage / 1500).toFixed(2)})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(15,10,5,0.95)';
  ctx.beginPath();
  const cracks = Math.min(4, Math.ceil(damage / 250));
  for (let k = 0; k < cracks; k++) {
    const r = ((seed * 7919 + k * 104729) >>> 0) % 1000;
    const x0 = (r / 1000 - 0.5) * w * 0.7;
    ctx.moveTo(x0, -h * 0.15);
    ctx.lineTo(x0 + w * 0.08, -h * 0.45);
    ctx.lineTo(x0 - w * 0.04, -h * 0.7);
  }
  ctx.stroke();
  ctx.restore();
}

function damageMarks(ctx: CanvasRenderingContext2D, style: ArchStyle, w: number, h: number, damage: number, seed: number): void {
  ctx.save();
  massing(ctx, style, w, h);
  ctx.fillStyle = `rgba(0,0,0,${Math.min(0.55, damage / 1500).toFixed(2)})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(15,10,5,0.95)';
  ctx.beginPath();
  const cracks = Math.min(4, Math.ceil(damage / 250));
  for (let k = 0; k < cracks; k++) {
    const r = ((seed * 7919 + k * 104729) >>> 0) % 1000;
    const x0 = (r / 1000 - 0.5) * w * 0.7;
    ctx.moveTo(x0, -h * 0.1);
    ctx.lineTo(x0 + w * 0.12, -h * 0.4);
    ctx.lineTo(x0 - w * 0.05, -h * 0.65);
  }
  ctx.stroke();
  if (damage > 500) {
    ctx.fillStyle = 'rgba(120,120,120,0.55)';
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc((k - 1) * w * 0.15, -h * (1.1 + k * 0.25), w * (0.12 + k * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Work in progress: the style's massing as a dashed scaffold, filled from the
 * ground up to the progress (permille), plus a crane arm. Demolition shows the
 * standing form with a red cross that grows with progress.
 */
export function drawWorkOrder(ctx: CanvasRenderingContext2D, style: ArchStyle, type: BuildingType | null, slotW: number, color: string, progress: number, kind: 'build' | 'excavate' | 'demolish'): void {
  const t = type ?? 'storage';
  const { w, h } = formSize(t, slotW);
  ctx.save();
  if (kind === 'demolish') {
    drawArchBuilding(ctx, style, t, slotW, color, 0, 0);
    ctx.strokeStyle = 'rgba(230,60,60,0.95)';
    ctx.lineWidth = Math.max(1.5, w * 0.08);
    const f = 0.3 + (0.7 * progress) / 1000;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5 * f, -h * (0.5 - 0.5 * f));
    ctx.lineTo(w * 0.5 * f, -h * (0.5 + 0.5 * f));
    ctx.moveTo(w * 0.5 * f, -h * (0.5 - 0.5 * f));
    ctx.lineTo(-w * 0.5 * f, -h * (0.5 + 0.5 * f));
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Partial fill.
  const ph = (h * 1.5 * Math.max(0, Math.min(1000, progress))) / 1000;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w, -ph, w * 2, ph);
  ctx.clip();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = color;
  massing(ctx, style, w, h);
  ctx.fill();
  ctx.restore();
  // Scaffold outline + crane.
  ctx.setLineDash([Math.max(2, w * 0.12), Math.max(2, w * 0.08)]);
  ctx.strokeStyle = 'rgba(255,214,102,0.95)';
  massing(ctx, style, w, h);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(w * 0.6, 0);
  ctx.lineTo(w * 0.6, -h * 1.3);
  ctx.lineTo(-w * 0.2, -h * 1.3);
  ctx.moveTo(-w * 0.1, -h * 1.3);
  ctx.lineTo(-w * 0.1, -h * 1.05);
  ctx.stroke();
  ctx.restore();
}

/** Power outage marker above a sector whose industry has no grid connection. */
export function drawOutage(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(255,193,7,0.95)';
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.beginPath();
  ctx.moveTo(size * 0.1, -size);
  ctx.lineTo(-size * 0.35, -size * 0.1);
  ctx.lineTo(0, -size * 0.1);
  ctx.lineTo(-size * 0.1, size * 0.6);
  ctx.lineTo(size * 0.35, -size * 0.3);
  ctx.lineTo(0, -size * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(230,60,60,0.95)';
  ctx.lineWidth = Math.max(1.5, size * 0.15);
  ctx.beginPath();
  ctx.moveTo(-size * 0.5, -size * 0.9);
  ctx.lineTo(size * 0.5, size * 0.5);
  ctx.stroke();
  ctx.restore();
}

/** F6.2-05: a small picture of one building for the build cards (data URL, cached per style/type/colour). */
const ICONS = new Map<string, string>();
export function buildingIcon(style: ArchStyle, type: BuildingType, color: string, seed = 0, art?: ArtOpts): string {
  const key = `${style}|${type}|${color}|${seed % 3}|${art ? `${art.base}|${art.sealed ? 1 : 0}|${ART_VERSION}` : '-'}`;
  const hit = ICONS.get(key);
  if (hit !== undefined) return hit;
  let url = '';
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const g = c.getContext('2d');
    if (g) {
      g.translate(24, 44);
      g.lineWidth = 1.2;
      drawArchBuilding(g, style, type, 26, color, 0, seed % 3, art, 26);
      try {
        url = c.toDataURL('image/png');
      } catch {
        url = '';
      }
    }
  }
  ICONS.set(key, url);
  return url;
}

/** K2-2: the outpost of a claimed tile: a small tent and a boundary pole with a pennant (a lamp under water). */
export function drawOutpost(ctx: CanvasRenderingContext2D, h: number, sealed: boolean): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(0.8, h / 16);
  ctx.strokeStyle = 'rgba(20,16,11,0.9)';
  ctx.fillStyle = '#6d5a41';
  ctx.beginPath();
  if (sealed) ctx.arc(-h * 0.34, 0, h * 0.26, Math.PI, 0);
  else {
    ctx.moveTo(-h * 0.66, 0);
    ctx.lineTo(-h * 0.34, -h * 0.42);
    ctx.lineTo(-h * 0.02, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b9b0a0';
  ctx.fillRect(h * 0.14, -h, Math.max(1, h * 0.07), h);
  ctx.fillStyle = '#d3a35d';
  ctx.beginPath();
  if (sealed) ctx.arc(h * 0.18, -h, h * 0.12, 0, Math.PI * 2);
  else {
    ctx.moveTo(h * 0.2, -h);
    ctx.lineTo(h * 0.62, -h * 0.84);
    ctx.lineTo(h * 0.2, -h * 0.68);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
