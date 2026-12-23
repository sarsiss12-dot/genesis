/**
 * ARAÇ-TASARIM-1: the shared, versioned design data (DEC-0095..0098). One schema for the simple screen of this package,
 * the ready templates, the AI and the manual editor to come: parts by slot, the material class of each carrying part, and
 * the place of a part on its body. Only what somebody chose is stored; cost, mass, strength, heat, energy, technology and
 * role figures are always computed from it by the simulation, so no client can state them.
 *
 * A built vehicle keeps a snapshot: its parts, classes, places, and `q`, the quality its materials really had on the day
 * they left the stock. A vehicle built before this package has no `q` and works exactly as before.
 */
import { qualityOf } from './processes';
import type { Colony, Material, MaterialMap, PartPlace, Quality4, VehicleMats, VehiclePlaces, VehicleSlot, VehicleStyle } from './types';

/** Version of the design data (blueprints and looks). The part catalogue has a version of its own. */
export const DESIGN_SCHEMA = 2;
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
export function qualityMix(col: Pick<Colony, 'quality'> | null, cost: MaterialMap): Quality4 {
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
/** Limits of a place: offsets from the part's own mount (permille of body length and height), turn (degrees), size (permille). */
export const PLACE_MAX = { x: 600, y: 400, rot: 45, scale: [700, 1300] as const };
export const placeOk = (p: unknown): p is PartPlace => {
  if (typeof p !== 'object' || p === null || Array.isArray(p)) return false;
  const q = p as Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number) => Number.isSafeInteger(v) && (v as number) >= lo && (v as number) <= hi;
  return Object.keys(q).every((k) => ['x', 'y', 'rot', 'scale', 'mirror'].includes(k)) && int(q.x, -PLACE_MAX.x, PLACE_MAX.x) && int(q.y, -PLACE_MAX.y, PLACE_MAX.y) && int(q.rot, -PLACE_MAX.rot, PLACE_MAX.rot) && int(q.scale, ...PLACE_MAX.scale) && (q.mirror === undefined || q.mirror === true);
};
/** Structure of the chosen classes and places of a design (state rules come after). */
export function extrasShape(style: VehicleStyle | null, mats: unknown, place: unknown): string | null {
  const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (mats !== undefined && (!obj(mats) || !Object.keys(mats).length || !Object.entries(mats).every(([k, v]) => (MAT_SLOTS as readonly string[]).includes(k) && typeof v === 'string' && (style ? [style] : (['mechanical', 'biological'] as const)).some((s) => v in MATS[s].classes && v !== MATS[s].own)))) return 'mats must map body slots to material classes';
  if (place !== undefined && (!obj(place) || !Object.keys(place).length || !Object.entries(place).every(([k, v]) => (PLACE_SLOTS as readonly string[]).includes(k) && placeOk(v)))) return 'place must map slots to positions within the body';
  return null;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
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
    default:
      return null;
  }
}
const boxAt = (part: string | undefined, p: PartPlace | undefined): Box | null => {
  const b = mountOf(part);
  if (!b || !p) return b;
  return { x: b.x + p.x, y: b.y + p.y, w: (b.w * p.scale) / 1000, h: (b.h * p.scale) / 1000 };
};
const hit = (a: Box, b: Box) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;
/** Placed parts that sit in each other or hang off the body. */
export function placeIssues(parts: Partial<Record<VehicleSlot, string>>, place: VehiclePlaces | undefined, label: (s: VehicleSlot) => string): string[] {
  if (!place) return [];
  const out: string[] = [];
  const boxes = PLACE_SLOTS.map((s) => [s, boxAt(parts[s], place[s])] as const);
  for (const [i, [s, a]] of boxes.entries()) {
    if (!a) continue;
    if (Math.abs(a.x) + a.w / 2 > 620) out.push(`${label(s)}: gövdenin dışına taşıyor`);
    for (const [k, b] of boxes.slice(i + 1)) if (b && hit(a, b)) out.push(`${label(s)} ile ${label(k)} üst üste geliyor`);
  }
  return out;
}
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
      if (!mountOf(parts[s])) continue;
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
