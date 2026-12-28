/**
 * BİLİM-1: the picture of a technology is what it opens: the building, the equipment on its plant, the vehicle with the part,
 * the wider hull or the matter, drawn by the same art as the map in the own people's architecture. What is no thing (an order,
 * a measurement) is shown at its work. Pictures are made once per technology and state and kept as images.
 */
import { FIT } from '../sim/fits';
import { familyOf } from '../sim/macro';
import { TECH } from '../sim/research';
import { designOf } from '../sim/speciesRules';
import type { BuildingType, GameState, Id, Material, VehicleClass, VehicleParts } from '../sim/types';
import { unlocksOf, type Unlock } from '../sim/unlocks';
import { asLook, PART, styleOf, usableTemplate, VEHICLE_TECH } from '../sim/vehicles';
import { cardPreview, fittedPreview } from './render';
import { drawVehicleLocal, reachOf } from './vehicleArt';

export type Scene = 'land' | 'sea' | 'deep' | 'sky';
/** Where the work of a technology happens. */
const SCENE: Record<string, Scene> = {
  C_OBSERVATION: 'sky', C_CELESTIAL: 'sky', C_ASTRONOMY: 'sky', C_INFRARED: 'sky', C_RADIO: 'sky', C_ARRAY: 'sky', C_INSTRUMENTS: 'deep', C_SONAR: 'sea', C_FLIGHT: 'sky', C_LAUNCH: 'sky', C_ORBIT: 'sky', C_ASTEROID: 'sky',
  B_GEOLOGY: 'deep', B_GEO_SURVEY: 'deep', B_EXTRACTION: 'deep', B_UNDERGROUND: 'deep', B_DEEP_SURVEY: 'deep', B_RARE: 'deep', B_GEOTHERMAL: 'deep',
  B_SUBSEA_BUILD: 'sea', A_AQUA_LIFE: 'sea',
};
export const sceneOf = (tech: string): Scene => SCENE[tech] ?? 'land';
/** The one unlock a picture shows: the most concrete first. */
export function showpiece(tech: string): Unlock | null {
  const l = unlocksOf(tech);
  const order: Unlock['kind'][] = tech === VEHICLE_TECH ? ['part', 'ability'] : ['building', 'fit', 'part', 'hull', 'recipe', 'ability', 'ore', 'source'];
  for (const k of order) {
    const u = l.find((x) => x.kind === k);
    if (u) return u;
  }
  return l[0] ?? null;
}

export const PIC_W = 128;
export const PIC_H = 80;
const TOP: Record<Scene, [string, string]> = { land: ['#1b1a20', '#4a3a26'], sea: ['#04161d', '#0f4a52'], deep: ['#17121f', '#352a44'], sky: ['#060812', '#232048'] };
const FLOOR: Record<Scene, string> = { land: '#33291d', sea: '#123239', deep: '#241d2e', sky: '#1c1a2c' };

type Ctx = CanvasRenderingContext2D;
function backdrop(ctx: Ctx, w: number, h: number, s: Scene): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, TOP[s][0]);
  g.addColorStop(1, TOP[s][1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const dot = (i: number) => [((i * 61) % 97) / 97, ((i * 37) % 53) / 53] as const;
  if (s === 'sky') {
    ctx.fillStyle = 'rgba(235,230,255,0.75)';
    for (let i = 1; i < 22; i++) ctx.fillRect(dot(i)[0] * w, dot(i)[1] * h * 0.7, i % 4 ? 0.8 : 1.4, i % 4 ? 0.8 : 1.4);
  } else if (s === 'sea') {
    ctx.fillStyle = 'rgba(120,220,215,0.10)';
    for (const x of [0.15, 0.48, 0.8]) {
      ctx.beginPath();
      ctx.moveTo(w * x, 0);
      ctx.lineTo(w * (x + 0.1), 0);
      ctx.lineTo(w * (x + 0.02), h);
      ctx.lineTo(w * (x - 0.16), h);
      ctx.fill();
    }
  } else if (s === 'deep') {
    ctx.strokeStyle = 'rgba(190,160,230,0.16)';
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (h * i) / 6);
      ctx.bezierCurveTo(w * 0.3, (h * i) / 6 - 5, w * 0.6, (h * i) / 6 + 6, w, (h * i) / 6 - 1);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = 'rgba(20,16,14,0.55)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    for (const [x, y] of [[0.16, 0.46], [0.3, 0.6], [0.5, 0.4], [0.7, 0.62], [0.86, 0.5], [1, 0.66]] as const) ctx.lineTo(w * x, h * y);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  }
  ctx.fillStyle = FLOOR[s];
  ctx.fillRect(0, h - 8, w, 8);
}
/** Paste a picture made on its own ground, that ground left out. */
function paste(ctx: Ctx, cv: HTMLCanvasElement, x: number, y: number, w: number, h: number): void {
  if (cv.width && cv.height) ctx.drawImage(cv, x, y, w, h);
}

function vehicle(ctx: Ctx, state: GameState, owner: Id, part: string | null, w: number, h: number): void {
  const st = state.states.find((s) => s.id === owner)!;
  const style = part ? PART.get(part)!.style : styleOf(st);
  const p = part ? PART.get(part)! : null;
  const wet = designOf(state, owner).habitat === 'aquatic';
  const own: VehicleClass = wet ? 'sub' : 'land';
  const cls: VehicleClass = !p || p.classes.includes(own) ? own : p.classes[0]!;
  const base = usableTemplate(state, { ...st, research: st.research ? { ...st.research, done: [...TECH.keys()] } : null }, cls, 'scout', style);
  const parts: VehicleParts = p && !p.extra ? { ...base, [p.slot]: p.id } : base;
  const look = asLook({ cls, style, parts, seed: 7 + owner });
  const r = reachOf(look, 100, true);
  const k = Math.min((w - 6) / (r.side * 2), (h - 10) / (r.up + r.down));
  ctx.save();
  ctx.translate(w / 2, cls === 'air' || cls === 'sub' ? h / 2 + ((r.up - r.down) * k) / 2 : h - 6 - r.down * k);
  const base2 = state.species[st.speciesIndex]?.design.biochem;
  drawVehicleLocal(ctx, look, 100 * k, { accent: st.color, phase: 2, moving: false, ...(base2 ? { base: base2 } : {}) });
  ctx.restore();
}

/** What a made matter looks like in a heap: bars, coils, blocks, cells. */
const HEAP: Partial<Record<Material, { form: 'bar' | 'coil' | 'block' | 'cell' | 'drum' | 'chip'; tone: string }>> = {
  refractory: { form: 'block', tone: '#c08a5e' },
  ceramic: { form: 'block', tone: '#cfd8d2' },
  alloy: { form: 'bar', tone: '#b8cbd8' },
  highAlloy: { form: 'bar', tone: '#8d9ec9' },
  semiconductor: { form: 'chip', tone: '#7f86c9' },
  components: { form: 'chip', tone: '#5fb08a' },
  composite: { form: 'coil', tone: '#59606b' },
  cell: { form: 'cell', tone: '#7dbb6e' },
  fuel: { form: 'drum', tone: '#d08a3e' },
  nuclearFuel: { form: 'drum', tone: '#9ed36a' },
  biomass: { form: 'drum', tone: '#7ea655' },
};
function heap(ctx: Ctx, m: Material, x: number, y: number, s: number): void {
  const { form, tone } = HEAP[m] ?? { form: 'block', tone: '#a99c88' };
  ctx.strokeStyle = 'rgba(10,8,6,0.8)';
  ctx.lineWidth = 0.7;
  for (const [i, j] of [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]] as const) {
    const px = x + i * s * 1.15 + (form === 'bar' ? j * 1.5 : 0);
    const py = y - (j + 1) * s * 0.72;
    ctx.fillStyle = tone;
    ctx.beginPath();
    if (form === 'coil') ctx.arc(px + s / 2, py + s * 0.36, s * 0.42, 0, 7);
    else if (form === 'drum' || form === 'cell') ctx.roundRect(px + s * 0.18, py - s * 0.1, s * 0.62, s * 0.82, 2);
    else if (form === 'bar') {
      ctx.moveTo(px, py + s * 0.68);
      ctx.lineTo(px + s * 0.18, py + s * 0.12);
      ctx.lineTo(px + s * 0.9, py + s * 0.12);
      ctx.lineTo(px + s * 1.08, py + s * 0.68);
      ctx.closePath();
    } else ctx.rect(px, py + s * 0.04, s * 1.05, s * 0.64);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    if (form === 'coil') {
      ctx.beginPath();
      ctx.arc(px + s / 2, py + s * 0.36, s * 0.14, 0, 7);
      ctx.fill();
    } else if (form === 'chip') for (const a of [0.2, 0.5, 0.8]) ctx.fillRect(px + s * a, py + s * 0.12, 1, s * 0.48);
    else if (form === 'cell') ctx.fillRect(px + s * 0.36, py - s * 0.18, s * 0.26, s * 0.1);
    else ctx.fillRect(px + s * 0.24, py + s * 0.16, s * 0.6, 1);
  }
}

/** Something a state may do from then on, shown at its work. */
function deed(ctx: Ctx, id: string, state: GameState, owner: Id, w: number, h: number): void {
  const mid = w / 2;
  const line = (pts: readonly (readonly [number, number])[], color: string, lw = 1.2, dash: number[] = []) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash(dash);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.stroke();
    ctx.setLineDash([]);
  };
  if (id === 'dig' || id === 'seaDig') {
    ctx.fillStyle = '#4a3f5c';
    ctx.fillRect(0, h * 0.3, w, h);
    ctx.fillStyle = '#0d0a13';
    ctx.beginPath();
    ctx.roundRect(mid - 5, h * 0.26, 10, h * 0.36, 2);
    ctx.roundRect(w * 0.16, h * 0.56, w * 0.68, h * 0.28, 9);
    ctx.fill();
    ctx.fillStyle = '#f0b45c';
    for (const x of [0.26, 0.42, 0.58, 0.74]) ctx.fillRect(w * x, h * 0.6, 3, 2);
    line([[0.3, 0.84], [0.36, 0.66], [0.44, 0.74], [0.5, 0.7]], '#c9a25c', 2.2);
    ctx.fillStyle = '#c9a25c';
    ctx.fillRect(w * 0.24, h * 0.76, w * 0.12, h * 0.08);
  } else if (id === 'deepScan' || id === 'fullDepth') {
    ctx.fillStyle = '#d8c28e';
    ctx.fillRect(mid - 4, h * 0.08, 8, h * 0.12);
    const to = id === 'fullDepth' ? 0.98 : 0.8;
    for (let i = 1; i < (id === 'fullDepth' ? 6 : 4); i++) {
      ctx.strokeStyle = `rgba(242,190,110,${0.95 - i * 0.14})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mid, h * 0.2, h * 0.14 * i, Math.PI * 0.18, Math.PI * 0.82);
      ctx.stroke();
    }
    line([[0.5, 0.2], [0.5, to]], '#8fe0d8', 1.4, [3, 3]);
    ctx.fillStyle = '#8fe0d8';
    for (const [x, y] of [[0.34, 0.72], [0.62, 0.62], [0.7, 0.86]] as const) ctx.fillRect(w * x, h * y, 5, 4);
  } else if (id === 'measure') {
    const tones = ['#7a5a46', '#a88457', '#5a6a72', '#c9a24a', '#4c4456'];
    tones.forEach((t, i) => {
      ctx.fillStyle = t;
      ctx.fillRect(w * 0.18, h * (0.1 + i * 0.15), w * 0.2, h * 0.14);
    });
    line([[0.46, 0.1], [0.46, 0.84]], '#e8dcc0', 1);
    for (let i = 0; i < 6; i++) line([[0.46, 0.1 + i * 0.148], [0.5, 0.1 + i * 0.148]], '#e8dcc0', 1);
    [0.36, 0.2, 0.28, 0.12].forEach((v, i) => {
      ctx.fillStyle = tones[i + 1]!;
      ctx.fillRect(w * 0.56, h * (0.2 + i * 0.16), w * v, h * 0.09);
    });
  } else if (id === 'orbits') {
    ctx.fillStyle = '#c98a4a';
    ctx.beginPath();
    ctx.arc(mid, h * 0.48, 9, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,180,255,0.9)';
    for (const [a, b] of [[24, 9], [40, 15], [56, 22]] as const) {
      ctx.setLineDash(a === 56 ? [4, 3] : []);
      ctx.beginPath();
      ctx.ellipse(mid, h * 0.48, a, b, -0.2, 0, 7);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = '#9fd0e8';
    for (const [x, y] of [[0.78, 0.32], [0.24, 0.62], [0.9, 0.42]] as const) {
      ctx.beginPath();
      ctx.arc(w * x, h * y, 3, 0, 7);
      ctx.fill();
    }
  } else if (id === 'landLife' || id === 'aquaLife') {
    const sealed = id === 'aquaLife';
    paste(ctx, cardPreview(state, owner, { family: 'life', width: 1, modules: [{ id: 1, type: 'housing', units: 2, hp: 1000 }, { id: 2, type: 'pump', units: 1, hp: 1000 }] as never }, { sealed }), -w * 0.18, h * 0.12, w * 1.36, h * 0.82);
    ctx.strokeStyle = sealed ? '#8fe0d8' : '#e2c98e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(mid, h * 0.9, w * 0.4, h * 0.74, 0, Math.PI, 0);
    ctx.stroke();
  }
}

/** Plans of a later package: a sketch, not a thing. */
function sketch(ctx: Ctx, tech: string, w: number, h: number): void {
  ctx.strokeStyle = 'rgba(190,180,230,0.75)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  if (tech === 'C_LAUNCH') {
    ctx.moveTo(w * 0.5, h * 0.1);
    ctx.quadraticCurveTo(w * 0.6, h * 0.3, w * 0.57, h * 0.72);
    ctx.lineTo(w * 0.43, h * 0.72);
    ctx.quadraticCurveTo(w * 0.4, h * 0.3, w * 0.5, h * 0.1);
    ctx.moveTo(w * 0.57, h * 0.58);
    ctx.lineTo(w * 0.65, h * 0.8);
    ctx.moveTo(w * 0.43, h * 0.58);
    ctx.lineTo(w * 0.35, h * 0.8);
  } else if (tech === 'C_ASTEROID') {
    // A lumpy small body, and a craft that holds on to it.
    [[0.16, 0.86], [0.2, 0.6], [0.36, 0.5], [0.52, 0.56], [0.7, 0.48], [0.84, 0.66], [0.8, 0.9]].forEach(([x, y], i) => (i ? ctx.lineTo(w * x!, h * y!) : ctx.moveTo(w * x!, h * y!)));
    ctx.closePath();
    ctx.moveTo(w * 0.44, h * 0.55);
    ctx.lineTo(w * 0.47, h * 0.36);
    ctx.lineTo(w * 0.57, h * 0.36);
    ctx.lineTo(w * 0.6, h * 0.53);
    ctx.rect(w * 0.46, h * 0.14, w * 0.12, h * 0.22);
  } else {
    ctx.arc(w * 0.5, h * 1.05, h * 0.5, Math.PI, 0);
    ctx.moveTo(w * 0.92, h * 0.6);
    ctx.ellipse(w * 0.5, h * 0.6, w * 0.42, h * 0.3, 0, 0, 7);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawTech(ctx: Ctx, state: GameState, owner: Id, tech: string, w = PIC_W, h = PIC_H): void {
  const u = showpiece(tech);
  const s = sceneOf(tech);
  const sealed = s === 'sea' || designOf(state, owner).habitat === 'aquatic';
  backdrop(ctx, w, h, s);
  const module = (type: BuildingType, fits: Parameters<typeof fittedPreview>[3] = []) => paste(ctx, fittedPreview(state, owner, type, fits, w, h, sealed, true), 0, 0, w, h);
  // An anchor is no part a picture of the craft shows: it would be the same as that of the technology before.
  if (!u || tech === 'C_ASTEROID') return sketch(ctx, tech, w, h);
  if (u.kind === 'building') module(u.building);
  else if (u.kind === 'fit') module(FIT.get(u.fit)!.types[0]!, [u.fit]);
  else if (u.kind === 'part') vehicle(ctx, state, owner, tech === VEHICLE_TECH ? null : partFor(tech, state, owner), w, h);
  else if (u.kind === 'hull') paste(ctx, cardPreview(state, owner, { family: familyOf('storage'), width: u.width, modules: [] }, { sealed }), 0, 0, w, h);
  else if (u.kind === 'recipe') {
    module('refinery');
    const l = unlocksOf(tech).flatMap((x) => (x.kind === 'recipe' ? [x.out] : []));
    heap(ctx, l[0]!, w * 0.06, h - 6, 11);
    const second = l.find((m) => m !== l[0]);
    if (second) heap(ctx, second, w * 0.66, h - 6, 11);
  } else if (u.kind === 'ability') deed(ctx, u.id, state, owner, w, h);
}
/** The part of a technology the own craft uses. */
function partFor(tech: string, state: GameState, owner: Id): string | null {
  const style = styleOf(state.states.find((s) => s.id === owner)!);
  const l = unlocksOf(tech).flatMap((u) => (u.kind === 'part' ? [u] : [])).filter((u) => PART.has(u.part));
  return (l.find((u) => u.style === style) ?? l[0])?.part ?? null;
}

const KEPT = new Map<string, string>();
/** The picture as an image address (kept; the art does not change with time). */
export function techPicture(state: GameState, owner: Id, tech: string): string {
  const st = state.states.find((s) => s.id === owner)!;
  const key = `${state.config.seed}|${owner}|${st.speciesIndex}|${st.vehicles?.style ?? ''}|${tech}`;
  let url = KEPT.get(key);
  if (url === undefined) {
    const cv = document.createElement('canvas');
    cv.width = PIC_W * 2;
    cv.height = PIC_H * 2;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.scale(2, 2);
      drawTech(ctx, state, owner, tech);
    }
    url = ctx ? cv.toDataURL('image/webp', 0.86) : '';
    if (KEPT.size > 200) KEPT.clear();
    KEPT.set(key, url);
  }
  return url;
}
