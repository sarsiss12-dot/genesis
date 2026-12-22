/**
 * KOMPLEKS-1: one wide, low building per macro complex (presentation only).
 *
 * The drawn width comes from the real footprint (76 % of its 1-3 slots), so two complexes never
 * overlap and a wider one is really wider. The parts, from the ground up:
 *  - a plinth down to the real ground line (piles on the seabed),
 *  - one continuous gallery over the whole width with five module bays per slot (lit: working,
 *    grey: switched off, dark: free place), shaped by the base element and the architecture family,
 *  - per slot a broad crown that tells the function: the species' hall (baseArt) or an array
 *    (glasshouses, collectors, cells, tanks, cooling cones, vessels).
 * Deterministic from the stored seed. Finished forms are blitted from a small sprite cache whose
 * size steps are coarse, so a zoom gesture does not redraw every form each frame.
 * Local frame: origin at the ground centre, +x along the surface, -y up; `u` is one slot in px.
 */
import type { ArchStyle, BuildingType, ComplexFamily } from '../sim/types';
import { ART_FAMILY, ART_VERSION, BASE_TONE, css, drawHall, HALL_TYPES, mix, shade, vary, type ArtBase } from './baseArt';

/** Share of its footprint a complex is drawn over. */
export const COMPLEX_FILL = 0.76;
/** Gallery height and the highest crown, in slots. */
const DECK_H = 0.15;
export const COMPLEX_TOP = 0.62;
const BAYS = 5;

export interface ComplexArt {
  style: ArchStyle;
  base: ArtBase;
  family: ComplexFamily;
  /** Slots. */
  width: number;
  /** Finished modules in place order. */
  modules: readonly { type: BuildingType; off?: boolean }[];
  seed: number;
  sealed: boolean;
  damage: number;
  color: (t: BuildingType) => string;
  /** One colour for everything (placement ghost). */
  tint?: string;
}
const FAMILY_FORM: Record<ComplexFamily, BuildingType> = { life: 'housing', food: 'farm', energy: 'battery', mine: 'mine', industry: 'refinery', science: 'biolab', logistics: 'storage' };
const INK = 'rgba(12,12,12,0.85)';

/** The function a slot's crown shows: the most common one of its five modules (else of the complex, else the family's). */
export function crownTypes(width: number, modules: ComplexArt['modules'], family: ComplexFamily): BuildingType[] {
  const top = (list: ComplexArt['modules']): BuildingType | null => {
    const n = new Map<BuildingType, number>();
    for (const m of list) n.set(m.type, (n.get(m.type) ?? 0) + 1);
    let best: BuildingType | null = null;
    for (const [t, c] of n) if (best === null || c > n.get(best)!) best = t;
    return best;
  };
  const all = top(modules) ?? FAMILY_FORM[family];
  return Array.from({ length: width }, (_, k) => top(modules.slice(k * BAYS, (k + 1) * BAYS)) ?? all);
}

/** Outline of the gallery: the base element decides the roof line, the family its ends. */
function deckPath(ctx: CanvasRenderingContext2D, a: Pick<ComplexArt, 'style' | 'base' | 'width'>, u: number, hw: number): void {
  const h = u * DECK_H;
  const fam = ART_FAMILY[a.style];
  const seg = (2 * hw) / a.width;
  const end = h * (fam === 'C' ? 1.1 : fam === 'B' ? 0.35 : 0.8);
  ctx.beginPath();
  ctx.moveTo(-hw, 0);
  switch (a.base) {
    case 'carbon':
      ctx.quadraticCurveTo(-hw - end * 0.35, -h * 0.9, -hw + end, -h);
      for (let k = 0; k < a.width; k++) {
        const x0 = k === 0 ? -hw + end : -hw + k * seg;
        const x1 = k === a.width - 1 ? hw - end : -hw + (k + 1) * seg;
        ctx.quadraticCurveTo((x0 + x1) / 2, -h * 1.3, x1, -h);
      }
      ctx.quadraticCurveTo(hw + end * 0.35, -h * 0.9, hw, 0);
      break;
    case 'silicon':
      ctx.lineTo(-hw - end * 0.15, -h * 0.55);
      ctx.lineTo(-hw + end, -h * 1.08);
      for (let k = 1; k < a.width; k++) {
        const x = -hw + k * seg;
        ctx.lineTo(x - h * 0.5, -h * 1.08);
        ctx.lineTo(x, -h * 0.82);
        ctx.lineTo(x + h * 0.5, -h * 1.08);
      }
      ctx.lineTo(hw - end, -h * 1.08);
      ctx.lineTo(hw + end * 0.15, -h * 0.55);
      ctx.lineTo(hw, 0);
      break;
    case 'boron': {
      const n = a.width * 3;
      ctx.lineTo(-hw, -h * 0.72);
      for (let k = 0; k < n; k++) ctx.quadraticCurveTo(-hw + ((k + 0.5) * 2 * hw) / n, -h * 1.42, -hw + ((k + 1) * 2 * hw) / n, -h * 0.72);
      ctx.lineTo(hw, 0);
      break;
    }
    case 'carbonSilicon':
      ctx.quadraticCurveTo(-hw - end * 0.35, -h * 0.9, -hw + end, -h);
      for (let k = 1; k < a.width; k++) {
        const x = -hw + k * seg;
        ctx.quadraticCurveTo(x - seg * 0.5, -h * 1.25, x - h * 0.3, -h);
        ctx.lineTo(x + h * 0.3, -h * 1.12);
      }
      ctx.lineTo(hw - end, -h * 1.12);
      ctx.lineTo(hw + end * 0.15, -h * 0.5);
      ctx.lineTo(hw, 0);
      break;
  }
  ctx.closePath();
}

/** Array crowns of the functions without a hall; `cw` is the slot's drawn width, `n` of its five places in use. */
function drawArray(ctx: CanvasRenderingContext2D, a: ComplexArt, type: BuildingType, cw: number, u: number, n: number, color: string, tone: string, light: string): void {
  const y0 = -u * DECK_H * 0.85;
  const lw = ctx.lineWidth;
  ctx.fillStyle = tone;
  ctx.strokeStyle = INK;
  switch (type) {
    case 'farm': {
      // Three glasshouse vaults (angular for silicon), the middle one highest.
      for (const [f, w, h] of [[-0.31, 0.36, 0.2], [0.31, 0.36, 0.2], [0, 0.46, 0.29]] as const) {
        const x = f * cw;
        const hw = (w * cw) / 2;
        const top = y0 - h * u;
        const path = () => {
          ctx.beginPath();
          ctx.moveTo(x - hw, y0);
          if (a.base === 'silicon') {
            ctx.lineTo(x - hw * 0.8, top + h * u * 0.35);
            ctx.lineTo(x - hw * 0.1, top);
            ctx.lineTo(x + hw * 0.8, top + h * u * 0.35);
          } else ctx.bezierCurveTo(x - hw, top - h * u * 0.12, x + hw, top - h * u * 0.12, x + hw, y0);
          ctx.lineTo(x + hw, y0);
          ctx.closePath();
        };
        path();
        ctx.fillStyle = tone;
        ctx.fill();
        ctx.fillStyle = 'rgba(190,225,205,0.32)';
        ctx.fill();
        ctx.stroke();
        ctx.save();
        path();
        ctx.clip();
        // Planted rows behind the glass and the ribs.
        ctx.fillStyle = color;
        ctx.globalAlpha *= 0.75;
        ctx.fillRect(x - hw, y0 - h * u * 0.3, hw * 2, h * u * 0.3);
        ctx.globalAlpha /= 0.75;
        ctx.strokeStyle = light;
        ctx.lineWidth = Math.max(0.5, lw * 0.7);
        ctx.beginPath();
        for (const r of [-0.5, 0, 0.5]) {
          ctx.moveTo(x + r * hw * 1.5, y0);
          ctx.quadraticCurveTo(x + r * hw * 1.4, top + h * u * 0.2, x + r * hw * 0.4, top);
        }
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'solar': {
      // A canopy of tilted collectors on masts.
      for (let k = 0; k < BAYS; k++) {
        const x = (-0.4 + k * 0.2) * cw;
        const w = cw * 0.105;
        const y = y0 - u * (0.17 + 0.035 * Math.sin((k + vary(a.seed, 5)) * 2));
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y);
        ctx.lineWidth = Math.max(lw, u * 0.016);
        ctx.stroke();
        ctx.lineWidth = lw;
        ctx.fillStyle = k < n ? 'rgba(40,62,92,0.95)' : 'rgba(60,60,60,0.7)';
        ctx.beginPath();
        ctx.moveTo(x - w, y + u * 0.055);
        ctx.lineTo(x + w * 0.85, y - u * 0.075);
        ctx.lineTo(x + w, y - u * 0.05);
        ctx.lineTo(x - w * 0.85, y + u * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = k < n ? color : INK;
        ctx.stroke();
        ctx.strokeStyle = INK;
      }
      break;
    }
    case 'battery': {
      // Five cell stacks: charge-coloured caps on the installed ones.
      for (let k = 0; k < BAYS; k++) {
        const x = (-0.4 + k * 0.2) * cw;
        const w = cw * 0.15;
        const h = u * (k < n ? 0.2 : 0.07);
        ctx.fillStyle = tone;
        ctx.beginPath();
        if (a.base === 'silicon' || a.base === 'carbonSilicon') ctx.rect(x - w / 2, y0 - h, w, h);
        else {
          ctx.moveTo(x - w / 2, y0);
          ctx.lineTo(x - w / 2, y0 - h * 0.8);
          ctx.quadraticCurveTo(x, y0 - h * 1.25, x + w / 2, y0 - h * 0.8);
          ctx.lineTo(x + w / 2, y0);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        if (k >= n) continue;
        ctx.fillStyle = color;
        for (const f of [0.25, 0.48, 0.7]) ctx.fillRect(x - w * 0.32, y0 - h * f, w * 0.64, h * 0.12);
      }
      break;
    }
    case 'geothermal': {
      // Broad cooling cones with a steam mouth.
      for (const [f, s] of [[-0.24, 0.85], [0.2, 1]] as const) {
        const x = f * cw;
        const h = u * 0.34 * s;
        const w = cw * 0.2 * s;
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.moveTo(x - w, y0);
        ctx.quadraticCurveTo(x - w * 0.45, y0 - h * 0.6, x - w * 0.55, y0 - h);
        ctx.lineTo(x + w * 0.55, y0 - h);
        ctx.quadraticCurveTo(x + w * 0.45, y0 - h * 0.6, x + w, y0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillRect(x - w * 0.53, y0 - h, w * 1.06, h * 0.09);
        if (a.sealed) continue;
        ctx.fillStyle = 'rgba(225,225,220,0.35)';
        ctx.beginPath();
        ctx.arc(x + w * 0.15, y0 - h * 1.12, w * 0.36, 0, Math.PI * 2);
        ctx.arc(x + w * 0.6, y0 - h * 1.24, w * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'tank':
    case 'pump': {
      // Lying pressure vessels; a pump adds the riser and its ring main.
      const r = u * 0.085;
      for (const f of [-0.27, 0.27, 0]) {
        const x = f * cw;
        const y = y0 - r - (f === 0 ? r * 1.35 : 0);
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.ellipse(x, y, cw * 0.18, r, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillRect(x - cw * 0.02, y - r, cw * 0.04, r * 2);
      }
      if (type === 'pump') {
        ctx.strokeStyle = light;
        ctx.lineWidth = Math.max(lw, u * 0.022);
        ctx.beginPath();
        ctx.moveTo(-cw * 0.44, y0);
        ctx.lineTo(-cw * 0.44, y0 - u * 0.27);
        ctx.lineTo(cw * 0.38, y0 - u * 0.27);
        ctx.lineTo(cw * 0.38, y0);
        ctx.stroke();
        ctx.lineWidth = lw;
      }
      break;
    }
    default: {
      // Launch pad and anything new: a plain tower block.
      ctx.fillRect(-cw * 0.12, y0 - u * 0.36, cw * 0.24, u * 0.36);
      ctx.strokeRect(-cw * 0.12, y0 - u * 0.36, cw * 0.24, u * 0.36);
    }
  }
  ctx.lineWidth = lw;
}

/** Centre x of a module place (0 … width*5-1). */
export function bayX(width: number, u: number, k: number): number {
  const seg = u * COMPLEX_FILL;
  return -((width * seg) / 2) + (Math.floor(k / BAYS) + ((k % BAYS) + 0.75) / (BAYS + 0.5)) * seg;
}

/** Draw a finished complex in the local frame (`u`: slot width in the current units, `px`: in device pixels). */
export function drawComplexForm(ctx: CanvasRenderingContext2D, a: ComplexArt, u: number, px = u): void {
  const hw = (a.width * u * COMPLEX_FILL) / 2;
  const seg = (2 * hw) / a.width;
  const fam = ART_FAMILY[a.style];
  const crowns = crownTypes(a.width, a.modules, a.family);
  const col = (t: BuildingType) => a.tint ?? a.color(t);
  const lead = Math.min(a.width - 1, Math.floor(vary(a.seed, 7) * a.width));
  const lw = ctx.lineWidth;
  const light = css(mix(BASE_TONE[a.base], '#e8e2d0', 0.45));
  ctx.save();
  ctx.lineJoin = 'round';
  // Crowns: the lead slot a little higher, the others stepped down by the seed.
  crowns.forEach((t, k) => {
    const s = (k === lead ? 1.08 : 0.9 + vary(a.seed, 11 + k) * 0.1) * (fam === 'B' ? 0.94 : 1);
    const mods = a.modules.slice(k * BAYS, (k + 1) * BAYS);
    ctx.save();
    ctx.translate(-hw + (k + 0.5) * seg, 0);
    ctx.scale(k === lead ? 1 : 0.97, s);
    if (HALL_TYPES.has(t)) {
      ctx.translate(0, -u * DECK_H * 0.35);
      drawHall(ctx, a.style, a.base, t, seg * 0.8, u * 0.31, col(t), a.seed + k * 17, a.sealed, px * 0.7);
    } else {
      const tone = mix(BASE_TONE[a.base], col(t), 0.3);
      drawArray(ctx, a, t, seg * 0.94, u, mods.filter((m) => m.type === t).length || (mods.length ? 0 : BAYS), col(t), css(tone), light);
    }
    ctx.restore();
  });
  // The gallery in front ties the slots into one building.
  const h = u * DECK_H;
  const main = mix(BASE_TONE[a.base], col(crowns[lead]!), 0.22);
  if (fam === 'B') {
    // A heavy lower terrace.
    ctx.fillStyle = css(shade(main, 0.72));
    ctx.strokeStyle = INK;
    ctx.fillRect(-hw * 1.03, -h * 0.42, hw * 2.06, h * 0.42);
    ctx.strokeRect(-hw * 1.03, -h * 0.42, hw * 2.06, h * 0.42);
  }
  const g = ctx.createLinearGradient(0, -h * 1.2, 0, 0);
  g.addColorStop(0, css(shade(main, 1.28)));
  g.addColorStop(0.5, css(main));
  g.addColorStop(1, css(shade(main, 0.68)));
  ctx.fillStyle = g;
  ctx.strokeStyle = INK;
  deckPath(ctx, a, u, hw);
  ctx.fill();
  ctx.stroke();
  if (fam === 'C' || a.sealed) {
    // Pressure pods close both ends.
    for (const e of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(e * (hw - h * 0.45), -h * 0.62, h * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (px >= 26) {
    // Buttresses at the ends and between the slots.
    ctx.strokeStyle = light;
    ctx.lineWidth = Math.max(lw, u * 0.018);
    ctx.beginPath();
    for (let k = 0; k <= a.width; k++) {
      const x = -hw + k * seg;
      const d = k === 0 ? 1 : k === a.width ? -1 : 0;
      ctx.moveTo(x - d * h * 0.3, 0);
      if (a.base === 'silicon') ctx.lineTo(x + d * h * 0.35, -h * 1.02);
      else ctx.quadraticCurveTo(x - d * h * 0.1, -h * 0.7, x + d * h * 0.6, -h * 0.98);
    }
    ctx.stroke();
    ctx.lineWidth = lw;
  }
  // Module bays: five per slot.
  if (px >= 20) for (let k = 0; k < a.width * BAYS; k++) drawBay(ctx, a, u, k, a.modules[k], col);
  ctx.restore();
}

function bayPath(ctx: CanvasRenderingContext2D, a: Pick<ComplexArt, 'style' | 'base' | 'sealed' | 'width'>, u: number, k: number): void {
  const h = u * DECK_H;
  const w = ((u * COMPLEX_FILL) / (BAYS + 0.5)) * 0.62;
  const x = bayX(a.width, u, k);
  const y = -h * 0.48;
  ctx.beginPath();
  if (a.sealed || ART_FAMILY[a.style] === 'C') ctx.arc(x, y, Math.min(w * 0.5, h * 0.3), 0, Math.PI * 2);
  else if (a.base === 'silicon') {
    ctx.moveTo(x - w * 0.5, y + h * 0.24);
    ctx.lineTo(x - w * 0.34, y - h * 0.24);
    ctx.lineTo(x + w * 0.5, y - h * 0.24);
    ctx.lineTo(x + w * 0.34, y + h * 0.24);
    ctx.closePath();
  } else if (a.base === 'boron') {
    ctx.moveTo(x - w * 0.5, y + h * 0.24);
    ctx.lineTo(x - w * 0.5, y - h * 0.1);
    ctx.lineTo(x, y - h * 0.32);
    ctx.lineTo(x + w * 0.5, y - h * 0.1);
    ctx.lineTo(x + w * 0.5, y + h * 0.24);
    ctx.closePath();
  } else ctx.ellipse(x, y, w * 0.5, h * 0.24, 0, 0, Math.PI * 2);
}
function drawBay(ctx: CanvasRenderingContext2D, a: ComplexArt, u: number, k: number, m: ComplexArt['modules'][number] | undefined, col: (t: BuildingType) => string): void {
  bayPath(ctx, a, u, k);
  ctx.fillStyle = !m ? 'rgba(14,14,16,0.8)' : m.off ? 'rgba(105,105,105,0.95)' : col(m.type);
  ctx.fill();
  if (m && !m.off) {
    ctx.fillStyle = 'rgba(255,248,225,0.35)';
    ctx.fill();
  }
  ctx.strokeStyle = m ? INK : 'rgba(210,200,175,0.4)';
  ctx.stroke();
}

/** Work on a module place: an amber frame that fills with progress (permille). */
export function drawBayWork(ctx: CanvasRenderingContext2D, a: Pick<ComplexArt, 'style' | 'base' | 'sealed' | 'width'>, u: number, k: number, progress: number): void {
  ctx.save();
  bayPath(ctx, a, u, k);
  ctx.save();
  ctx.clip();
  const h = u * DECK_H;
  ctx.fillStyle = 'rgba(255,214,102,0.9)';
  ctx.fillRect(bayX(a.width, u, k) - u * 0.1, -h * 0.18 - (h * 0.6 * progress) / 1000, u * 0.2, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,102,0.95)';
  ctx.lineWidth = Math.max(1, u / 60);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- sprites

const SPRITES = new Map<string, HTMLCanvasElement>();
/**
 * Bounds of the cache. A built-up home world shows 100+ complexes at once: a smaller count limit would redraw every
 * one of them each frame (the oldest entry is always the next one needed), so the memory is bounded by pixels instead.
 */
const SPRITE_MAX = 512;
const SPRITE_PIXELS = 16e6;
let spritePixels = 0;
let spriteDraws = 0;
const SPRITE_PX = 420;
/** Drawn slot sizes: steps of 12 %, so a sprite is scaled by at most ~6 % either way. */
const stepOf = (px: number) => Math.min(SPRITE_PX, Math.max(6, Math.round(Math.exp(Math.round(Math.log(px) / 0.113) * 0.113))));
/** Entries, pixels held and forms rasterised so far (diagnostics and tests). */
export const complexSpriteStats = () => ({ count: SPRITES.size, pixels: spritePixels, draws: spriteDraws });

/** Damage over the drawn form only (offscreen): darkening, cracks and, when heavy, smoke. */
function damageForm(g: CanvasRenderingContext2D, a: ComplexArt, u: number): void {
  const hw = (a.width * u * COMPLEX_FILL) / 2;
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = `rgba(0,0,0,${Math.min(0.55, a.damage / 1500).toFixed(2)})`;
  g.fillRect(-hw * 1.2, -u, hw * 2.4, u * 1.1);
  g.strokeStyle = 'rgba(15,10,5,0.95)';
  g.lineWidth = Math.max(1, u / 70);
  g.beginPath();
  const n = a.width * Math.min(4, Math.ceil(a.damage / 250));
  for (let k = 0; k < n; k++) {
    const x = (vary(a.seed, 31 + k) - 0.5) * hw * 1.8;
    g.moveTo(x, 0);
    g.lineTo(x + u * 0.05, -u * 0.12);
    g.lineTo(x - u * 0.03, -u * 0.26);
  }
  g.stroke();
  g.restore();
  if (a.damage <= 500 || a.sealed) return;
  g.fillStyle = 'rgba(120,120,120,0.5)';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.arc((k - 1) * u * 0.1, -u * (0.5 + k * 0.1), u * (0.07 + k * 0.02), 0, Math.PI * 2);
    g.fill();
  }
}

/** drawComplexForm through the sprite cache (direct drawing without a DOM). */
export function drawComplexCached(ctx: CanvasRenderingContext2D, a: ComplexArt, u: number): void {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const scale = t ? Math.hypot(t.a, t.b) : 0;
  if (!t || typeof document === 'undefined' || !(scale > 0)) {
    ctx.lineWidth = Math.max(0.8, u / 90);
    drawComplexForm(ctx, a, u);
    return;
  }
  const px = stepOf(u * scale);
  const dmg = a.damage <= 0 ? 0 : Math.min(4, Math.ceil(a.damage / 250)) * 250;
  // Only what the form shows: its crowns and its bays (a legacy complex may hold hundreds of modules).
  const sig = `${crownTypes(a.width, a.modules, a.family).map((q) => q.slice(0, 3)).join('')}:${a.modules.slice(0, a.width * BAYS).map((m) => `${m.type.slice(0, 3)}${m.off ? '-' : ''}`).join('')}`;
  const key = `${a.style}|${a.base}|${a.family}|${a.width}|${px}|${sig}|${dmg}|${a.sealed ? 1 : 0}|${a.seed % 5}|${a.tint ?? ''}|${ART_VERSION}`;
  let c = SPRITES.get(key);
  if (c) {
    // Recently used last (the oldest goes first).
    SPRITES.delete(key);
    SPRITES.set(key, c);
  } else {
    c = document.createElement('canvas');
    c.width = Math.ceil(a.width * px * 0.9) + 6;
    c.height = Math.ceil(px * 0.8) + 4;
    const g = c.getContext('2d');
    if (!g) return;
    const art = { ...a, damage: dmg, seed: a.seed % 5 };
    g.translate(c.width / 2, c.height - 2);
    g.lineWidth = Math.max(0.8, px / 90);
    drawComplexForm(g, art, px);
    if (dmg) damageForm(g, art, px);
    spriteDraws++;
    spritePixels += c.width * c.height;
    for (const [k, old] of SPRITES) {
      if (SPRITES.size < SPRITE_MAX && spritePixels <= SPRITE_PIXELS) break;
      SPRITES.delete(k);
      spritePixels -= old.width * old.height;
    }
    SPRITES.set(key, c);
  }
  const k = u / px;
  ctx.save();
  ctx.scale(k, k);
  ctx.drawImage(c, -c.width / 2, -(c.height - 2));
  ctx.restore();
}

/**
 * A hull under construction: the form it will have, filled from the ground with progress inside an
 * amber scaffold with a gantry (`from`…: only the slots being added when a complex is enlarged).
 */
export function drawHullWork(ctx: CanvasRenderingContext2D, a: ComplexArt, u: number, progress: number): void {
  const hw = (a.width * u * COMPLEX_FILL) / 2;
  const top = u * 0.5;
  ctx.save();
  ctx.save();
  ctx.beginPath();
  ctx.rect(-hw * 1.1, -(top * Math.max(40, Math.min(1000, progress))) / 1000, hw * 2.2, top + 4);
  ctx.clip();
  ctx.globalAlpha *= 0.85;
  drawComplexCached(ctx, { ...a, modules: [] }, u);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,102,0.95)';
  ctx.lineWidth = Math.max(1, u / 70);
  ctx.setLineDash([Math.max(2, u * 0.06), Math.max(2, u * 0.04)]);
  deckPath(ctx, a, u, hw);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  const n = a.width * 2;
  for (let k = 0; k <= n; k++) {
    const x = -hw + (k * 2 * hw) / n;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, -top);
    if (k < n) ctx.lineTo(x + (2 * hw) / n, -top * 0.5);
  }
  ctx.moveTo(-hw, -top);
  ctx.lineTo(hw, -top);
  ctx.stroke();
  ctx.restore();
}

/** Whole-complex demolition: a red hatch that closes with progress. */
export function drawRazing(ctx: CanvasRenderingContext2D, width: number, u: number, progress: number): void {
  const hw = (width * u * COMPLEX_FILL) / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(230,60,60,0.95)';
  ctx.lineWidth = Math.max(1.5, u / 40);
  const n = Math.max(1, Math.round((width * 5 * (200 + progress * 0.8)) / 1000));
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const x = -hw + ((k + 0.5) * 2 * hw) / n;
    ctx.moveTo(x - u * 0.09, 0);
    ctx.lineTo(x + u * 0.09, -u * 0.36);
  }
  ctx.stroke();
  ctx.restore();
}
