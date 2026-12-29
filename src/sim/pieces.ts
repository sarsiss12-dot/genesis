/**
 * ARAÇ-TASARIM-2: the pieces of a design beyond its seven slots (DEC-0099..). A slot holds the part a function comes from;
 * a piece is one more body on the vehicle: a second tank, sensor or shield (it costs and gives what the part gives), or an
 * ornament (it costs and weighs, and gives nothing). A piece names its part, class, position, turn, size, the side of the
 * body it is fixed to and its symmetry group. `piecesOf` reads a whole design, slots included, as one list of that shape.
 *
 * Positions are permille of the body: x forward over its length, y up over its height, from the middle of the base line.
 * Integers only; the turn of a box comes from a table, so every machine reads the same answer. Nothing here is drawn.
 */
import { formsShape, mountOf, PLACE_SLOTS, placeTroubles, MAT_SLOTS, MATS, type Box } from './designCore';
import { sinTurns } from './dmath';
import { SPACE_WORK, spaceSkin } from './spaceParts';
import type { Biochem } from './species';
import type { DesignPiece, MaterialMap, MountSpot, PartPlace, VehicleClass, VehicleForms, VehicleMats, VehicleParts, VehiclePlaces, VehicleSlot, VehicleStyle } from './types';

export const SPOTS = ['top', 'side', 'belly', 'nose', 'tail'] as const satisfies readonly MountSpot[];
export const SPOT_LABEL: Record<MountSpot, string> = { top: 'üst', side: 'yan', belly: 'alt', nose: 'ön', tail: 'arka' };
/** Pieces of one design (measured: docs/reports/ARAC-TASARIM-2.md) and how many of them may do the work of one slot. */
export const PIECE_MAX = 24;
export const EXTRA_MAX: Readonly<Partial<Record<VehicleSlot, number>>> = { tank: 3, sensor: 2, protect: 2, drive: 2, power: 3 };
export const PIECE_LIM = { x: [-900, 900], y: [-900, 1900], rot: [-180, 180], work: [700, 1300], deco: [500, 1600] } as const;
/** Symmetry groups of the pieces themselves are 1..99; a twin of a slot's own part carries that slot's number. */
export const SLOT_GROUP: Readonly<Partial<Record<VehicleSlot, number>>> = { tank: 101, sensor: 102, protect: 103 };

/** Where a second working part may be fixed. A part that is not here is built into the body and has its slot only. */
const WORK: Readonly<Record<string, { slot: 'tank' | 'sensor' | 'protect' | 'drive' | 'power'; on: readonly MountSpot[] }>> = {
  m_tank_s: { slot: 'tank', on: ['top', 'side', 'belly', 'tail'] },
  m_tank_l: { slot: 'tank', on: ['top', 'side', 'belly', 'tail'] },
  m_cargo: { slot: 'tank', on: ['top', 'tail'] },
  m_camera: { slot: 'sensor', on: ['top', 'nose', 'tail'] },
  m_optic: { slot: 'sensor', on: ['top', 'nose'] },
  m_precise: { slot: 'sensor', on: ['top', 'nose'] },
  m_sonar: { slot: 'sensor', on: ['belly', 'nose'] },
  m_sampler: { slot: 'sensor', on: ['nose', 'tail'] },
  m_thermal: { slot: 'protect', on: ['side', 'belly', 'nose'] },
  m_tiles: { slot: 'protect', on: ['side', 'belly', 'nose'] },
  m_hold: { slot: 'tank', on: ['belly', 'top'] },
  m_wing: { slot: 'drive', on: ['top', 'side', 'belly', 'tail'] },
  b_winglet: { slot: 'drive', on: ['top', 'side', 'tail'] },
  b_pouch: { slot: 'tank', on: ['belly', 'top'] },
  b_fat: { slot: 'tank', on: ['top', 'side', 'belly', 'tail'] },
  b_crop: { slot: 'tank', on: ['top', 'belly', 'tail'] },
  b_eyes: { slot: 'sensor', on: ['top', 'nose', 'side'] },
  b_keen: { slot: 'sensor', on: ['top', 'nose'] },
  b_crystal: { slot: 'sensor', on: ['top', 'nose'] },
  b_probe: { slot: 'sensor', on: ['nose', 'tail'] },
  b_thick: { slot: 'protect', on: ['side', 'belly', 'nose'] },
  ...SPACE_WORK,
};
export const workOf = (part: string) => WORK[part];

/** An ornament: a bill, a weight, a place, and no figure of its own. */
export interface Ornament {
  id: string;
  name: string;
  /** null: both production families have it, each in its own class. */
  style: VehicleStyle | null;
  on: readonly MountSpot[];
  w: number;
  h: number;
  /** Tenths of a tonne on vehicles built before ARAÇ-TASARIM-3; since then `kg`. */
  mass: number;
  kg: number;
  cost: MaterialMap;
  work: number;
  classes?: readonly VehicleClass[];
  tech?: string;
  /** Peoples whose chemistry grows it. */
  base?: readonly Biochem[];
}
/** Weight of an ornament (kg): thin and hollow things are light, a keel or a spare wheel is not. */
const KG: Readonly<Record<string, number>> = {
  d_lamp: 15, d_antenna: 10, d_rail: 40, d_plate: 60, d_fin: 25, d_stack: 40, d_wheel: 80, d_crate: 60, d_port: 15, d_keel: 120, d_dome: 50,
  d_horn: 15, d_spines: 25, d_feelers: 10, d_tail: 60, d_plume: 10, d_scales: 30, d_glow: 10, d_jaws: 25, d_frill: 15, d_knob: 40,
  d_crest: 30, d_weave: 20, d_facet: 40, d_tuft: 10,
};
const O = (id: string, style: VehicleStyle | null, name: string, on: readonly MountSpot[], w: number, h: number, mass: number, cost: MaterialMap, work: number, extra: Partial<Ornament> = {}): Ornament => ({ id, style, name, on, w, h, mass, kg: KG[id]!, cost, work, ...extra });
export const ORNAMENTS: readonly Ornament[] = [
  O('d_lamp', 'mechanical', 'Far', ['nose', 'top', 'side'], 90, 230, 1, { components: 1 }, 10),
  O('d_antenna', 'mechanical', 'Anten', ['top', 'tail'], 50, 700, 1, { wire: 1 }, 10),
  O('d_rail', 'mechanical', 'Korkuluk', ['top'], 300, 170, 3, { steel: 1 }, 12),
  O('d_plate', 'mechanical', 'Yan panel', ['side'], 250, 300, 5, { steel: 1 }, 12),
  O('d_fin', 'mechanical', 'Kanatçık', ['top', 'tail', 'side', 'belly'], 170, 420, 2, { steel: 1 }, 12),
  O('d_stack', 'mechanical', 'Baca', ['top', 'tail'], 75, 480, 2, { steel: 1 }, 12),
  O('d_wheel', 'mechanical', 'Yedek teker', ['side', 'tail', 'top'], 150, 500, 3, { steel: 1 }, 12, { classes: ['land'] }),
  O('d_crate', 'mechanical', 'Alet sandığı', ['top', 'tail'], 190, 300, 3, { steel: 1 }, 12),
  O('d_port', 'mechanical', 'Lomboz', ['side'], 90, 280, 1, { components: 1 }, 10),
  O('d_keel', 'mechanical', 'Omurga', ['belly'], 280, 200, 4, { steel: 1 }, 12, { classes: ['sea', 'sub'] }),
  O('d_dome', 'mechanical', 'Seramik kubbe', ['top'], 210, 340, 2, { ceramic: 1 }, 14, { tech: 'B_MATERIALS' }),
  O('d_horn', 'biological', 'Boynuz', ['nose', 'top'], 150, 500, 1, { silicate: 1 }, 10),
  O('d_spines', 'biological', 'Sırt dikenleri', ['top'], 300, 280, 1, { biomass: 1 }, 10),
  O('d_feelers', 'biological', 'Duyarga', ['nose', 'top'], 190, 560, 1, { biomass: 1 }, 10),
  O('d_tail', 'biological', 'Kuyruk', ['tail'], 280, 340, 2, { biomass: 1 }, 12),
  O('d_plume', 'biological', 'Tüy yelpazesi', ['top', 'tail'], 210, 520, 1, { biomass: 1 }, 10),
  O('d_scales', 'biological', 'Pul yaması', ['side'], 240, 280, 2, { biomass: 1 }, 12),
  O('d_glow', 'biological', 'Işık organı', ['nose', 'top', 'side', 'tail'], 90, 280, 1, { biomass: 1 }, 10),
  O('d_jaws', 'biological', 'Çene', ['nose'], 160, 340, 1, { silicate: 1 }, 10),
  O('d_frill', 'biological', 'Yan yüzgeç', ['side', 'belly'], 220, 300, 1, { biomass: 1 }, 10, { classes: ['sea', 'sub'] }),
  O('d_knob', 'biological', 'Kabuk yumrusu', ['top', 'side'], 170, 280, 2, { silicate: 1 }, 10),
  O('d_crest', null, 'Soy tacı', ['top'], 200, 560, 2, { silicate: 1 }, 14),
  O('d_weave', null, 'Soy örgüsü', ['side'], 240, 300, 2, { silicate: 1 }, 14),
  O('d_facet', null, 'Kristal küme', ['top', 'side', 'tail'], 170, 380, 2, { silicate: 1 }, 14, { base: ['silicon', 'carbonSilicon'] }),
  O('d_tuft', null, 'Lif demeti', ['top', 'tail', 'nose'], 170, 380, 1, { carbon: 1 }, 14, { base: ['boron'] }),
];
export const ORNAMENT: ReadonlyMap<string, Ornament> = new Map(ORNAMENTS.map((o) => [o.id, o]));

/** Sine of whole degrees, permille. */
const SIN = Array.from({ length: 91 }, (_, d) => Math.round(sinTurns(d / 360) * 1000));
/** Length of a body over its height, tenths (drawn vehicles: 2.8 to 4.6): turns are taken in real proportions. */
const LONG = 33;
/** Natural size of a piece (permille of the body); null: the part cannot be a piece. */
export function sizeOf(part: string): { w: number; h: number } | null {
  const o = ORNAMENT.get(part);
  if (o) return { w: o.w, h: o.h };
  return WORK[part] ? mountOf(part) : null;
}
/** Upright box round a turned piece. */
export function pieceBox(p: Pick<DesignPiece, 'part' | 'x' | 'y' | 'rot' | 'scale'>): Box {
  const s = sizeOf(p.part) ?? { w: 0, h: 0 };
  const w = (s.w * p.scale) / 1000;
  const h = (s.h * p.scale) / 1000;
  const a = Math.abs(p.rot);
  const d = a > 90 ? 180 - a : a;
  const [sin, cos] = [SIN[d]!, SIN[90 - d]!];
  return { x: p.x, y: p.y, w: Math.round((w * cos + (h * sin * 10) / LONG) / 1000), h: Math.round(((w * sin * LONG) / 10 + h * cos) / 1000) };
}
const hits = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;

/** Upper and lower edge of a body at a place along it (permille of its height), as it is drawn. */
export function skinOf(hull: string | undefined, x: number): { lo: number; hi: number } {
  const u = Math.max(-480, Math.min(480, x));
  const craft = spaceSkin(hull, u);
  if (craft) return craft;
  const arc = Math.round(1000 * Math.sqrt(1 - (u / 500) ** 2));
  const round = (mid: number, up: number, down: number) => ({ lo: Math.round(mid - (down * arc) / 1000), hi: Math.round(mid + (up * arc) / 1000) });
  switch (hull) {
    case 'm_sealed':
      return round(240, 400, 400);
    case 'm_airframe':
      return round(165, 275, 275);
    case 'm_light':
      return { lo: -100, hi: Math.round(u < -280 ? 500 + ((u + 500) * 280) / 220 : u < 160 ? 780 + ((u + 280) * 100) / 440 : 880 - ((u - 160) * 600) / 340) };
    case 'b_carapace':
      return round(450, 550, 400);
    case 'b_glider':
      return round(450, 275, 100);
    case 'b_mantle':
      return round(320, 330, 330);
    case 'b_lamina':
      return round(0, 800, 50);
    default:
      return { lo: -100, hi: 650 };
  }
}
/** The side a place on the body belongs to, read from where it lies. */
export function spotAt(hull: string | undefined, x: number, y: number): MountSpot {
  if (x > 440) return 'nose';
  if (x < -440) return 'tail';
  const s = skinOf(hull, x);
  return y > s.hi - 60 ? 'top' : y < s.lo + 60 ? 'belly' : 'side';
}
/** Whether a piece sits on the side it names: it has to touch the body there and may stand out only so far. */
export function sits(hull: string | undefined, p: Pick<DesignPiece, 'part' | 'x' | 'y' | 'rot' | 'scale' | 'on'>): boolean {
  const b = pieceBox(p);
  if (p.on === 'nose' || p.on === 'tail') {
    const out = p.on === 'nose' ? p.x : -p.x;
    const s = skinOf(hull, p.on === 'nose' ? 480 : -480);
    return out >= 330 && out - b.w / 2 <= 520 && b.y - b.h / 2 <= s.hi + 150 && b.y + b.h / 2 >= s.lo - 150;
  }
  if (Math.abs(p.x) > 480) return false;
  const s = skinOf(hull, p.x);
  const [low, high] = [b.y - b.h / 2, b.y + b.h / 2];
  if (p.on === 'top') return low <= s.hi + 40 && high >= s.hi;
  if (p.on === 'belly') return high >= s.lo - 40 && low <= s.lo;
  return b.y <= s.hi && b.y >= s.lo;
}
/** The nearest seat for a piece on one of its sides (null: none of them takes it). Used by the editor, checked by the host. */
export function seat(hull: string | undefined, p: DesignPiece, reach = Infinity): DesignPiece | null {
  const sides = ORNAMENT.get(p.part)?.on ?? WORK[p.part]?.on ?? [];
  let best: DesignPiece | null = null;
  let far = Infinity;
  const b = pieceBox(p);
  for (const on of [...sides].sort((a, c) => Number(c === p.on) - Number(a === p.on))) {
    const q = { ...p, on };
    if (on === 'nose' || on === 'tail') {
      const k = on === 'nose' ? 1 : -1;
      const s = skinOf(hull, 480 * k);
      q.x = k * Math.round(Math.max(330, Math.min(Math.max(330, 500 + b.w / 2), k * p.x)));
      q.y = Math.round(Math.max(s.lo - 100 - b.h / 2, Math.min(s.hi + 100 + b.h / 2, p.y)));
    } else {
      q.x = Math.max(-480, Math.min(480, p.x));
      const s = skinOf(hull, q.x);
      if (on === 'top') q.y = Math.round(Math.max(s.hi - b.h / 2 + 10, Math.min(s.hi + b.h / 2 + 10, p.y)));
      else if (on === 'belly') q.y = Math.round(Math.max(s.lo - b.h / 2 - 10, Math.min(s.lo + b.h / 2 - 10, p.y)));
      else q.y = Math.max(s.lo + 10, Math.min(s.hi - 10, p.y));
    }
    const d = Math.abs(q.x - p.x) * 3.3 + Math.abs(q.y - p.y);
    if (d < far && d <= reach && sits(hull, q)) {
      best = q;
      far = d;
    }
  }
  return best;
}

// ---------------------------------------------------------------- symmetry

const FLIP: Record<MountSpot, MountSpot> = { top: 'top', side: 'side', belly: 'belly', nose: 'tail', tail: 'nose' };
export type Mirror = 'across' | 'along';
/** The other of a pair: on the far side of the body (`across`), or front to back (`along`: turned and facing the other way). */
export function mirrored(p: DesignPiece, how: Mirror, n: number, sym: number): DesignPiece {
  const { far, mirror, ...q } = p;
  if (how === 'across') return { ...q, n, sym, ...(mirror ? { mirror } : {}), ...(far ? {} : { far: true as const }) };
  return { ...q, n, sym, x: q.x === 0 ? 0 : -q.x, rot: q.rot === 0 || Math.abs(q.rot) === 180 ? q.rot : -q.rot, on: FLIP[q.on], ...(mirror ? {} : { mirror: true as const }), ...(far ? { far } : {}) };
}
type Like = Pick<DesignPiece, 'part' | 'mat' | 'x' | 'y' | 'rot' | 'scale' | 'mirror' | 'far'>;
/** How two pieces mirror each other (null: they do not). */
export function pairKind(a: Like, b: Like): Mirror | null {
  if (a.part !== b.part || a.mat !== b.mat || a.scale !== b.scale || a.y !== b.y) return null;
  if (a.x === b.x && a.rot === b.rot && a.mirror === b.mirror && a.far !== b.far) return 'across';
  return a.x === -b.x && (a.rot === -b.rot || (Math.abs(a.rot) === 180 && Math.abs(b.rot) === 180)) && a.mirror !== b.mirror && a.far === b.far ? 'along' : null;
}

// ---------------------------------------------------------------- the whole design as one list

/** Everything of a design a rule or a figure is read from. */
export interface Body {
  parts: VehicleParts;
  mats?: VehicleMats | undefined;
  place?: VehiclePlaces | undefined;
  forms?: VehicleForms | undefined;
  pieces?: readonly DesignPiece[] | undefined;
}
/** A slot's own part as a piece: where it stands on the body (null: built in). */
export function mainPiece(d: Body, slot: VehicleSlot): DesignPiece | null {
  const part = d.parts[slot];
  const m = mountOf(part);
  if (!part || !m) return null;
  const p: PartPlace = d.place?.[slot] ?? { x: 0, y: 0, rot: 0, scale: 1000 };
  const [x, y] = [m.x + p.x, m.y + p.y];
  const mat = d.mats?.[slot];
  return { n: 0, part, on: spotAt(d.parts.hull, x, y), x, y, rot: p.rot, scale: p.scale, ...(mat ? { mat } : {}), ...(p.mirror ? { mirror: true as const } : {}) };
}
export interface Row extends DesignPiece {
  /** The slot it fills (absent: a piece of its own). */
  slot?: VehicleSlot;
  /** What it does; null: an ornament. */
  job: VehicleSlot | null;
}
/** The canonical reading of a design: every part with its job, class, place, turn, size, side and symmetry group. */
export function piecesOf(d: Body, slots: readonly VehicleSlot[]): Row[] {
  const out: Row[] = [];
  for (const slot of slots) {
    const part = d.parts[slot];
    if (!part) continue;
    const group = SLOT_GROUP[slot];
    const twin = group !== undefined && d.pieces?.some((q) => q.sym === group);
    const p = mainPiece(d, slot) ?? { n: 0, part, on: 'side' as const, x: 0, y: 300, rot: 0, scale: 1000, ...(d.mats?.[slot] ? { mat: d.mats[slot]! } : {}) };
    out.push({ ...p, slot, job: slot, ...(twin ? { sym: group } : {}) });
  }
  for (const p of d.pieces ?? []) out.push({ ...p, job: WORK[p.part]?.slot ?? null });
  return out;
}
const TEXT = new WeakMap<readonly DesignPiece[], string>();
/** What the figures of a list are read from: parts and classes. Lists are never changed in place. */
export function pieceKey(list: readonly DesignPiece[] | undefined): string {
  if (!list?.length) return '';
  let k = TEXT.get(list);
  if (k === undefined) TEXT.set(list, (k = list.map((p) => `${p.part}:${p.mat ?? ''}`).sort().join()));
  return k;
}

// ---------------------------------------------------------------- shape and rules

const KEYS: ReadonlySet<string> = new Set(['n', 'part', 'mat', 'on', 'x', 'y', 'rot', 'scale', 'mirror', 'far', 'sym']);
const int = (v: unknown, lo: number, hi: number): boolean => Number.isSafeInteger(v) && !Object.is(v, -0) && (v as number) >= lo && (v as number) <= hi;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Structure of a list of pieces, whoever sent it: known parts, whole finite numbers inside the limits, no other field. */
export function piecesShape(style: VehicleStyle | null, v: unknown): string | null {
  if (v === undefined) return null;
  if (!Array.isArray(v) || !v.length) return 'pieces must be a list of parts';
  if (v.length > PIECE_MAX) return `pieces: at most ${PIECE_MAX}`;
  const seen = new Set<number>();
  for (const p of v as unknown[]) {
    if (!isObj(p) || !Object.keys(p).every((k) => KEYS.has(k))) return 'pieces: unknown field';
    const deco = typeof p.part === 'string' ? ORNAMENT.get(p.part) : undefined;
    if (!deco && !(typeof p.part === 'string' && Object.hasOwn(WORK, p.part))) return 'pieces: unknown part';
    if (!int(p.n, 1, 999) || seen.has(p.n as number)) return 'pieces: numbers must be 1-999 and differ';
    seen.add(p.n as number);
    const size: readonly [number, number] = deco ? PIECE_LIM.deco : PIECE_LIM.work;
    if (!int(p.x, ...PIECE_LIM.x) || !int(p.y, ...PIECE_LIM.y) || !int(p.rot, ...PIECE_LIM.rot) || !int(p.scale, ...size)) return 'pieces: position, turn or size out of range';
    if (!(SPOTS as readonly unknown[]).includes(p.on)) return 'pieces: unknown side';
    if ((p.mirror !== undefined && p.mirror !== true) || (p.far !== undefined && p.far !== true)) return 'pieces: mirror and far are true or absent';
    if (p.sym !== undefined && !int(p.sym, 1, 99) && !Object.values(SLOT_GROUP).includes(p.sym as number)) return 'pieces: unknown symmetry group';
    if (p.mat !== undefined) {
      const slot = WORK[p.part as string]?.slot;
      const styles = style ? [style] : (['mechanical', 'biological'] as const);
      if (!slot || !(MAT_SLOTS as readonly string[]).includes(slot) || !styles.some((s) => Object.hasOwn(MATS[s].classes, p.mat as string) && p.mat !== MATS[s].own)) return 'pieces: unknown material class';
    }
  }
  return null;
}
export const fitShape = (style: VehicleStyle | null, pieces: unknown, forms: unknown): string | null => piecesShape(style, pieces) ?? formsShape(forms);

export interface Trouble {
  /** The slot or the piece it is about. */
  at: VehicleSlot | number;
  text: string;
}
const nameOf = (p: DesignPiece, label: (part: string) => string) => `${label(p.part)} (${SPOT_LABEL[p.on]})`;
/** What is wrong with where the pieces stand: loose, in each other (working parts only), too many of a kind, a broken pair. */
export function pieceTroubles(d: Body, label: (part: string) => string): Trouble[] {
  const out: Trouble[] = [];
  const list = d.pieces ?? [];
  if (!list.length) return out;
  const hull = d.parts.hull;
  const solid: { at: VehicleSlot | number; name: string; box: Box; far: boolean }[] = [];
  for (const s of PLACE_SLOTS) {
    const p = mainPiece(d, s);
    if (p) solid.push({ at: s, name: label(p.part), box: { ...pieceBox({ ...p, rot: 0 }) }, far: false });
  }
  const own = solid.length;
  const count: Partial<Record<VehicleSlot, number>> = {};
  for (const p of list) {
    const work = WORK[p.part];
    const sides = work?.on ?? ORNAMENT.get(p.part)?.on ?? [];
    if (!sides.includes(p.on)) out.push({ at: p.n, text: `${label(p.part)}: gövdenin ${SPOT_LABEL[p.on]} tarafına bağlanamaz (${sides.map((s) => SPOT_LABEL[s]).join(', ')})` });
    else if (!sits(hull, p)) out.push({ at: p.n, text: `${nameOf(p, label)}: gövdeye değmiyor` });
    if (work) {
      count[work.slot] = (count[work.slot] ?? 0) + 1;
      if (count[work.slot] === EXTRA_MAX[work.slot]! + 1) out.push({ at: p.n, text: `${label(p.part)}: bu işten en çok ${EXTRA_MAX[work.slot]} ek parça takılır` });
      solid.push({ at: p.n, name: nameOf(p, label), box: pieceBox(p), far: !!p.far });
    }
  }
  for (let i = 0; i < solid.length; i++) for (let k = Math.max(i + 1, own); k < solid.length; k++) if (solid[i]!.far === solid[k]!.far && hits(solid[i]!.box, solid[k]!.box)) out.push({ at: solid[k]!.at, text: `${solid[k]!.name} ile ${solid[i]!.name} üst üste geliyor` });
  const groups = new Map<number, DesignPiece[]>();
  for (const p of list) if (p.sym !== undefined) groups.set(p.sym, [...(groups.get(p.sym) ?? []), p]);
  for (const [g, ps] of groups) {
    const slot = PLACE_SLOTS.find((s) => SLOT_GROUP[s] === g);
    const main = slot && mainPiece(d, slot);
    const pair = slot ? (main ? [main, ...ps] : ps) : ps;
    if (pair.length !== 2 || !pairKind(pair[0]!, pair[1]!)) out.push({ at: ps[0]!.n, text: `${label(ps[0]!.part)}: simetri eşi bozuk` });
  }
  return out;
}
/** Every trouble of where things stand, slots first (as before) and then pieces. */
export const standTroubles = (d: Body, slotName: (s: VehicleSlot) => string, label: (part: string) => string): Trouble[] => [...placeTroubles(d.parts, d.place, slotName), ...pieceTroubles(d, label)];
/** Where a further part may stand on this design: the first free place from the usual sides (null: no room). */
export function putPart(d: Body & { style?: VehicleStyle }, part: string, tight = false): DesignPiece[] | null {
  const work = workOf(part);
  if (!work) return null;
  const list = d.pieces ?? [];
  const n = list.reduce((a, p) => Math.max(a, p.n), 0) + 1;
  // From the tail forward, the belly first: what is heavy hangs low and leaves the back free for sensors.
  // Landing gear of a spacecraft stands round its engine.
  // `tight` looks closer, for ready craft with much aboard.
  const gear = SPACE_WORK[part]?.on[0] === 'tail';
  for (const on of tight ? work.on : [work.on[0]!]) for (const y of tight ? [-300, -100, 100, 300, 500, 700, 900, 1100] : gear ? [400, -200] : [-200, 300, 1100])
    for (const x of tight ? [-560, -490, -420, -350, -280, -210, -140, -70, 0, 70, 140, 210, 280, 350, 420, 490, 560] : [-420, -280, -140, 0, 140, 280, 420, 560, -560]) {
      const p = seat(d.parts.hull, { n, part, on, x, y, rot: 0, scale: 1000 });
      if (!p) continue;
      const pieces = [...list, p];
      if (!pieceTroubles({ parts: d.parts, mats: d.mats, pieces }, (q) => q).length) return pieces;
    }
  return null;
}
