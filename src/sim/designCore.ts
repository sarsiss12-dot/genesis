/**
 * ARAÇ-TASARIM-1: the shared, versioned design data (DEC-0095..0098). One schema for the simple screen of this package,
 * the ready templates, the AI and the manual editor: parts by slot, the material class of each carrying part, the place of
 * a part on its body and (ARAÇ-TASARIM-2) its drawn form and the further pieces of the vehicle (pieces.ts). Only what somebody chose is stored; cost, mass, strength, heat, energy, technology and
 * role figures are always computed from it by the simulation, so no client can state them.
 *
 * A built vehicle keeps a snapshot: its parts, classes, places, and `q`, the quality its materials really had on the day
 * they left the stock. A vehicle built before this package has no `q` and works exactly as before.
 */
import { spaceMount } from './spaceParts';
import { qualityOf, type Pool } from './processes';
import type { Material, MaterialMap, PartPlace, Quality4, VehicleForms, VehicleMats, VehiclePlaces, VehicleSlot, VehicleStyle } from './types';

/** Version of the design data (blueprints and looks). The part catalogue has a version of its own. */
export const DESIGN_SCHEMA = 3;
export const NOMINAL: Quality4 = [1000, 1000, 1000, 1000];

/** Slots whose part carries load and may be made of another class. */
export const MAT_SLOTS = ['hull', 'drive', 'tank', 'protect'] as const satisfies readonly VehicleSlot[];

export interface MatDef {
  /** Permille of the tonnes the part takes of its own class, and of the part's mass. */
  t: number;
  mass: number;
  /** Permille of the strength of the reference class (steel, or grown tissue). */
  strength: number;
  /** Shift of the hottest climate the body stands unprotected (K). */
  heatK: number;
}
/**
 * What each production family builds bodies of (game figures): `own` is the class of the catalogue part itself and stays the
 * cheapest; every other class costs more and buys something.
 */
export const MATS: Readonly<Record<VehicleStyle, { own: Material; classes: Readonly<Partial<Record<Material, MatDef>>> }>> = {
  mechanical: {
    own: 'steel',
    classes: {
      steel: { t: 1000, mass: 1000, strength: 1000, heatK: 0 },
      alloy: { t: 700, mass: 700, strength: 850, heatK: -15 },
      highAlloy: { t: 800, mass: 900, strength: 1600, heatK: 20 },
      composite: { t: 750, mass: 750, strength: 1300, heatK: -20 },
    },
  },
  biological: {
    own: 'biomass',
    classes: {
      biomass: { t: 1000, mass: 1000, strength: 1000, heatK: 0 },
      ceramic: { t: 800, mass: 1150, strength: 1250, heatK: 40 },
      composite: { t: 500, mass: 750, strength: 1300, heatK: -20 },
    },
  },
};

/** The class a slot is made of: the chosen one, else the family's own. */
export const matOf = (style: VehicleStyle, mats: VehicleMats | undefined, slot: VehicleSlot): Material => mats?.[slot] ?? MATS[style].own;

/** Bill of one part in a class: the carrying tonnes change, the rest (components, minerals) stays. */
export function billIn(style: VehicleStyle, cost: MaterialMap, m: Material | undefined): MaterialMap {
  const own = MATS[style].own;
  const def = m && m !== own ? MATS[style].classes[m] : undefined;
  const base = cost[own] ?? 0;
  if (!def || !base) return cost;
  const out: MaterialMap = { ...cost };
  delete out[own];
  out[m!] = (out[m!] ?? 0) + Math.max(1, Math.ceil((base * def.t) / 1000));
  return out;
}

const BODY: ReadonlySet<string> = new Set(['steel', 'alloy', 'highAlloy', 'composite', 'ceramic', 'refractory', 'biomass']);
const LOSSY: ReadonlySet<string> = new Set(['wire', 'components', 'cell', 'semiconductor']);
type Bill = readonly [number, number, number, number];
/** Tonnes of a bill each figure is read from: mass from everything, strength and heat from the body, loss from what conducts. */
const weightsOf = (cost: MaterialMap): Bill => {
  let [all, body, wires] = [0, 0, 0];
  for (const [m, v] of Object.entries(cost)) {
    all += v;
    if (BODY.has(m)) body += v;
    if (LOSSY.has(m)) wires += v;
  }
  return [all, body, body, wires];
};
/** Quality of a bill taken from a stock now, each figure over the tonnes it is read from. */
export function qualityMix(col: Pool | null, cost: MaterialMap): Quality4 {
  const sum = [0, 0, 0, 0];
  for (const [m, v] of Object.entries(cost) as [Material, number][]) {
    const q = col ? qualityOf(col, m) : null;
    sum[0]! += (q?.mass ?? 1000) * v;
    if (BODY.has(m)) {
      sum[1]! += (q?.strength ?? 1000) * v;
      sum[2]! += (q?.heat ?? 1000) * v;
    }
    if (LOSSY.has(m)) sum[3]! += (q?.loss ?? 1000) * v;
  }
  const t = weightsOf(cost);
  return sum.map((x, i) => (t[i]! > 0 ? Math.round(x / t[i]!) : 1000)) as unknown as Quality4;
}
/** A retrofit: what stayed on the vehicle (the bill of the whole less the new parts) and what is new, by weight. */
export function blend(old: Quality4, whole: MaterialMap, fresh: Quality4, bought: MaterialMap): Quality4 {
  const [w, b] = [weightsOf(whole), weightsOf(bought)];
  return old.map((q, i) => {
    const kept = Math.max(0, w[i]! - b[i]!);
    return kept + b[i]! > 0 ? Math.round((q * kept + fresh[i]! * b[i]!) / (kept + b[i]!)) : 1000;
  }) as unknown as Quality4;
}

// ---------------------------------------------------------------- places

export const PLACE_SLOTS = ['tank', 'sensor', 'protect'] as const satisfies readonly VehicleSlot[];
/** ARAÇ-TASARIM-2: slots whose part can be moved by hand; drive and power are built in and have no body to run into. */
export const MOVE_SLOTS = [...PLACE_SLOTS, 'drive', 'power'] as const satisfies readonly VehicleSlot[];
/** Limits of a place: offsets from the part's own mount (permille of body length and height), turn (degrees), size (permille). */
export const PLACE_MAX = { x: 600, y: 400, rot: 45, scale: [700, 1300] as const };
/** The running gear stays under the body. */
export const DRIVE_MAX = { x: 100, y: 100, rot: 10, scale: [800, 1200] as const };
export const placeMax = (slot: string): { x: number; y: number; rot: number; scale: readonly [number, number] } => (slot === 'drive' ? DRIVE_MAX : PLACE_MAX);
export const placeOk = (p: unknown, M: { x: number; y: number; rot: number; scale: readonly [number, number] } = PLACE_MAX): p is PartPlace => {
  if (typeof p !== 'object' || p === null || Array.isArray(p)) return false;
  const q = p as Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number) => Number.isSafeInteger(v) && (v as number) >= lo && (v as number) <= hi;
  return Object.keys(q).every((k) => ['x', 'y', 'rot', 'scale', 'mirror'].includes(k)) && int(q.x, -M.x, M.x) && int(q.y, -M.y, M.y) && int(q.rot, -M.rot, M.rot) && int(q.scale, ...M.scale) && (q.mirror === undefined || q.mirror === true);
};
/** Structure of the chosen classes and places of a design (state rules come after). */
export function extrasShape(style: VehicleStyle | null, mats: unknown, place: unknown): string | null {
  const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (mats !== undefined && (!obj(mats) || !Object.keys(mats).length || !Object.entries(mats).every(([k, v]) => (MAT_SLOTS as readonly string[]).includes(k) && typeof v === 'string' && (style ? [style] : (['mechanical', 'biological'] as const)).some((s) => v in MATS[s].classes && v !== MATS[s].own)))) return 'mats must map body slots to material classes';
  if (place !== undefined && (!obj(place) || !Object.keys(place).length || !Object.entries(place).every(([k, v]) => (MOVE_SLOTS as readonly string[]).includes(k) && placeOk(v, placeMax(k))))) return 'place must map slots to positions within the body';
  return null;
}

/**
 * Drawn forms of a part (1..; 0 is the plain one every older design has). They change nothing but the picture: bill, weight
 * and figures come from the part. A people picks its own from its race mark (`ownForms`); the editor picks any.
 */
export const FORMS: Readonly<Record<string, readonly string[]>> = {
  m_frame: ['Kutu gövde', 'Kafes iskelet', 'Basamaklı gövde'],
  m_light: ['Sırt kanatlı', 'Çift eğimli'],
  m_sealed: ['Damla gövde', 'Çift tüp gövde'],
  m_wheels: ['İri teker', 'Boji takımı', 'Dolu jant'],
  m_tracks: ['Üçgen palet', 'Yüksek palet'],
  m_screw: ['Halkalı pervane', 'İkiz pervane'],
  m_tank_s: ['Küre depo', 'İkiz tüp'],
  m_tank_l: ['Küre dizisi', 'İkiz tüp'],
  m_cargo: ['Kafes kasa', 'Tenteli kasa'],
  m_thermal: ['Pul levha'],
  m_camera: ['Taret kamera'],
  m_airframe: ['İğne gövde', 'Kabinli kuyruk kirişi'],
  m_prop: ['İtici pervane', 'Çift motor'],
  m_wide: ['Martı kanat', 'Çift kanat'],
  m_rotor: ['Tandem rotor', 'Dört rotor'],
  m_jet: ['Delta kanat', 'Çift motorlu'],
  m_engine: ['Kaburgalı blok'],
  m_solvent: ['Kaburgalı blok'],
  b_carapace: ['Böcek gövdesi', 'Kubbe kabuk', 'Kırkayak gövdesi'],
  b_lamina: ['Boyunlu hayvan', 'Kambur sırt'],
  b_mantle: ['Vatoz', 'Balık gövdesi', 'Kafadanbacaklı'],
  b_legs: ['Böcek bacağı', 'Memeli bacağı', 'Yengeç bacağı'],
  b_fins: ['Hilal kuyruk', 'Dalgalı yan yüzgeç'],
  b_fat: ['Kese dizisi'],
  b_crop: ['Sırt torbası'],
  b_eyes: ['Petek göz', 'Göz öbeği'],
  b_thick: ['Kemik plaka'],
  b_glider: ['Kuş gövdesi', 'Uçan böcek gövdesi'],
  b_wings: ['Tüylü kanat', 'Yarasa kanadı'],
  b_beat: ['Yusufçuk kanadı', 'Kın kanat'],
  b_skin: ['Vatoz kanat', 'Uçurtma zar'],
};
export function formsShape(v: unknown): string | null {
  if (v === undefined) return null;
  if (typeof v !== 'object' || v === null || Array.isArray(v) || !Object.keys(v).length) return 'forms must map slots to shapes';
  return Object.entries(v).every(([k, n]) => (FORM_SLOTS as readonly string[]).includes(k) && Number.isSafeInteger(n) && (n as number) >= 1 && (n as number) <= 9) ? null : 'forms must map slots to shapes';
}
const FORM_SLOTS = ['hull', 'drive', 'power', 'tank', 'sensor', 'protect', 'life'] as const satisfies readonly VehicleSlot[];
/** The forms a list of parts can really have; undefined when all are plain. */
export function formsFor(parts: Partial<Record<VehicleSlot, string>>, forms: VehicleForms | undefined): VehicleForms | undefined {
  const out: VehicleForms = {};
  for (const s of FORM_SLOTS) if (forms?.[s] && FORMS[parts[s] ?? '']?.[forms[s]! - 1]) out[s] = forms[s]!;
  return Object.keys(out).length ? out : undefined;
}
/** The forms a people builds by habit: read off its race mark, the same for every design of the race. */
export function ownForms(parts: Partial<Record<VehicleSlot, string>>, mark: number): VehicleForms | undefined {
  const out: VehicleForms = {};
  for (const [i, s] of FORM_SLOTS.entries()) {
    const n = FORMS[parts[s] ?? '']?.length;
    // The plain shell stands free of its legs: no people builds it so by habit (it can still be chosen).
    const least = parts[s] === 'b_carapace' ? 1 : 0;
    const k = n ? least + (Math.floor(mark / 5 ** (i + 1)) % (n + 1 - least)) : 0;
    if (k) out[s] = k;
  }
  return Object.keys(out).length ? out : undefined;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Parts a people puts in places of its own by habit (`autoPlace`), and whose place is always checked. */
export const HABIT: ReadonlySet<string> = new Set(['m_tank_s', 'm_tank_l', 'm_cargo', 'b_crop', 'b_fat', 'm_camera', 'm_precise', 'm_optic', 'b_eyes', 'b_crystal', 'b_keen', 'm_thermal', 'b_thick', 'm_tiles']);
/** Natural mount and size of a part (permille of the body, x forward, y up); null: it is not a body of its own. */
export function mountOf(part: string | undefined): Box | null {
  switch (part) {
    case 'm_tank_s':
      return { x: -350, y: 750, w: 220, h: 260 };
    case 'm_tank_l':
      return { x: -290, y: 750, w: 340, h: 260 };
    case 'm_cargo':
    case 'b_crop':
      return { x: -270, y: 760, w: 420, h: 380 };
    case 'm_hold':
      return { x: -60, y: -80, w: 380, h: 220 };
    case 'b_pouch':
      return { x: -60, y: -60, w: 340, h: 260 };
    case 'm_wing':
      return { x: -40, y: 560, w: 260, h: 90 };
    case 'b_winglet':
      return { x: -80, y: 560, w: 280, h: 130 };
    case 'b_fat':
      return { x: -320, y: 700, w: 240, h: 360 };
    case 'm_camera':
    case 'm_precise':
      return { x: 150, y: 1050, w: 90, h: 250 };
    case 'm_optic':
      return { x: 150, y: 1200, w: 90, h: 600 };
    case 'b_eyes':
    case 'b_crystal':
      return { x: 350, y: 800, w: 160, h: 240 };
    case 'b_keen':
      return { x: 350, y: 950, w: 160, h: 560 };
    case 'm_thermal':
    case 'b_thick':
    case 'm_tiles':
      return { x: 50, y: 90, w: 500, h: 120 };
    case 'm_sonar':
      return { x: 300, y: -100, w: 160, h: 240 };
    case 'm_sampler':
    case 'b_probe':
      return { x: 540, y: -50, w: 240, h: 700 };
    case 'm_wheels':
      return { x: 0, y: -370, w: 840, h: 640 };
    case 'm_tracks':
      return { x: 0, y: -290, w: 900, h: 480 };
    case 'b_legs':
      return { x: 0, y: -365, w: 760, h: 830 };
    case 'm_screw':
      return { x: -550, y: 300, w: 60, h: 800 };
    case 'b_fins':
      return { x: -565, y: 300, w: 240, h: 800 };
    case 'm_engine':
    case 'm_solvent':
      return { x: -480, y: 600, w: 80, h: 500 };
    case 'm_cells':
    case 'm_cells_d':
      return { x: -345, y: 50, w: 210, h: 140 };
    case 'b_metabolic':
      return { x: -50, y: 550, w: 75, h: 240 };
    default:
      return spaceMount(part);
  }
}
const boxAt = (part: string | undefined, p: PartPlace | undefined): Box | null => {
  const b = mountOf(part);
  if (!b || !p) return b;
  return { x: b.x + p.x, y: b.y + p.y, w: (b.w * p.scale) / 1000, h: (b.h * p.scale) / 1000 };
};
const hit = (a: Box, b: Box) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;
/** Placed parts that sit in each other or hang off the body: which slot, and why. */
export function placeTroubles(parts: Partial<Record<VehicleSlot, string>>, place: VehiclePlaces | undefined, label: (s: VehicleSlot) => string): { at: VehicleSlot; text: string }[] {
  if (!place) return [];
  const out: { at: VehicleSlot; text: string }[] = [];
  // A part without a habit of its own (an arm, a sonar) is where it was built in, until somebody moves it.
  const boxes = PLACE_SLOTS.map((s) => [s, HABIT.has(parts[s] ?? '') || place[s] ? boxAt(parts[s], place[s]) : null] as const);
  for (const [i, [s, a]] of boxes.entries()) {
    if (!a) continue;
    if (Math.abs(a.x) + a.w / 2 > (HABIT.has(parts[s]!) ? 620 : 740)) out.push({ at: s, text: `${label(s)}: gövdenin dışına taşıyor` });
    for (const [k, b] of boxes.slice(i + 1)) if (b && hit(a, b)) out.push({ at: s, text: `${label(s)} ile ${label(k)} üst üste geliyor` });
  }
  return out;
}
export const placeIssues = (parts: Partial<Record<VehicleSlot, string>>, place: VehiclePlaces | undefined, label: (s: VehicleSlot) => string): string[] => placeTroubles(parts, place, label).map((t) => t.text);
/**
 * Where a people puts its parts: read off the race mark (0..), the same for every design of the race. Tries its habits in a
 * fixed order and takes the first without a collision; looks only, no figure depends on it.
 */
export function autoPlace(parts: Partial<Record<VehicleSlot, string>>, mark: number): VehiclePlaces | undefined {
  const pick = (n: number, k: number) => Math.floor(mark / 7 ** k) % n;
  for (let turn = 0; turn < 4; turn++) {
    const f = turn < 3 ? 1 - turn * 0.4 : 0;
    const place: VehiclePlaces = {};
    for (const [i, s] of PLACE_SLOTS.entries()) {
      if (!HABIT.has(parts[s] ?? '')) continue;
      const p: PartPlace = {
        x: Math.round((s === 'sensor' ? [0, 90, -90, 180, -40][pick(5, i)]! : [0, 40, 80, -30][pick(4, i)]!) * f),
        y: Math.round((s === 'protect' ? 0 : [0, 60, -50][pick(3, i + 1)]!) * f),
        rot: Math.round((s === 'sensor' ? [0, 14, -14, 26, -8][pick(5, i + 2)]! : [0, 4, -4][pick(3, i + 2)]!) * f),
        scale: Math.round(1000 + ([0, 150, -150, 250, -80][pick(5, i + 1)]! * f)),
      };
      place[s] = p;
    }
    if (!Object.keys(place).length) return undefined;
    if (!placeIssues(parts, place, (s) => s).length) return place;
  }
  return undefined;
}
