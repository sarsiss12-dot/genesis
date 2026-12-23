/**
 * KOMPLEKS-1: macro slots, complexes and modules (DEC-0060).
 *
 * A rocky surface sector has three macro slots (thirds of its arc). A complex
 * covers 1, 2 or 3 adjacent slots and holds 5, 10 or 15 inner modules of its
 * family. In species worlds the modules are the one building ledger of the
 * surface: `Sector.buildings` (every type but pylons) is their projection, so
 * the life, grid, recipe, storage and vehicle rules keep reading the same
 * counts and nothing is stored or produced twice. Pylons stay external
 * infrastructure with a finite quota per sector; underground buildings keep
 * their excavated slots. Classic worlds (no species economy) never get
 * complexes.
 *
 * Every legal change goes through this module (and refreshes the projection).
 * `reconcile` is the safety net for anything that changes the counts directly
 * (start kits, migrations, debug tools).
 */
import { hash32 } from './biosphere';
import { hasTech, TECH } from './research';
import { MAX_BUILD_SLOPE } from './sites';
import { FORM, FORM_LABEL } from './landform';
import { isOcean } from './coords';
import { terrainAt, terrainSlope } from './terrainQuery';
import { BUILDING_TYPES, type Body, type BuildingMap, type BuildingType, type Colony, type ComplexFamily, type GameState, type Id, type MacroComplex, type MacroModule, type MaterialMap, type ModuleTier, type PoliticalState, type Sector, type SiteArt } from './types';

export const MACRO_SLOTS = 3;
export const MODULES_PER_SLOT = 5;

/** Families and the functions they hold (the one compatibility table). */
export const FAMILY: Record<ComplexFamily, { label: string; members: readonly BuildingType[] }> = {
  life: { label: 'Yaşam', members: ['housing', 'admin'] },
  food: { label: 'Besin ve sıvı', members: ['farm', 'ranch', 'pump', 'tank'] },
  energy: { label: 'Enerji', members: ['solar', 'geothermal', 'battery', 'reactor'] },
  mine: { label: 'Maden', members: ['mine', 'collector'] },
  industry: { label: 'Endüstri', members: ['refinery', 'workshop', 'launchpad'] },
  science: { label: 'Araştırma', members: ['biolab', 'techlab', 'observatory'] },
  logistics: { label: 'Lojistik', members: ['storage', 'tank'] },
};
const FAMILY_ORDER = Object.keys(FAMILY) as ComplexFamily[];
/** The family a function founds by default (tanks: food and liquids). */
export const familyOf = (t: BuildingType): ComplexFamily => FAMILY_ORDER.find((k) => FAMILY[k].members.includes(t)) ?? 'logistics';
export const WIDTH_LABEL = ['', 'Normal', 'Gelişmiş', 'Mega'] as const;
export const complexLabel = (c: Pick<MacroComplex, 'family' | 'width' | 'want'>): string => `${FAMILY[c.family].label} kompleksi${(c.want?.[1] ?? c.width) > 1 ? ` (${WIDTH_LABEL[c.want?.[1] ?? c.width]})` : ''}`;

/**
 * Module catalogue: building equivalents of one module. Cost, work, jobs, power
 * and output are all proportional to the units, so a size is never a multiplier.
 * Calibrated on the F6.3 start kits (bench/k1b0): a 3k colony needs 2 farms and
 * 1 pump, a 500k colony up to ~620 housing and ~870 farms in about ten sectors.
 */
export const MODULE_UNITS: Record<BuildingType, { s: number; l?: number }> = {
  housing: { s: 3, l: 15 },
  farm: { s: 2, l: 20 },
  ranch: { s: 2, l: 20 },
  pump: { s: 1, l: 10 },
  tank: { s: 1, l: 5 },
  solar: { s: 1, l: 5 },
  battery: { s: 1, l: 5 },
  storage: { s: 1 },
  admin: { s: 1 },
  mine: { s: 1 },
  refinery: { s: 1 },
  workshop: { s: 1 },
  geothermal: { s: 1 },
  launchpad: { s: 1 },
  biolab: { s: 1 },
  techlab: { s: 1 },
  observatory: { s: 1 },
  collector: { s: 1 },
  reactor: { s: 1 },
  pylon: { s: 1 },
};
export const unitsOf = (t: BuildingType, tier: ModuleTier): number => (tier === 'l' ? (MODULE_UNITS[t].l ?? MODULE_UNITS[t].s) : MODULE_UNITS[t].s);

/** Hull (foundation, shared service core) of the k-th slot of a complex: cost and work. No output of its own. */
export const HULL_COST: readonly MaterialMap[] = [{ silicate: 80 }, { silicate: 120, steel: 40, wire: 10 }, { silicate: 180, steel: 80, wire: 20 }];
export const HULL_WORK: readonly number[] = [6000, 12000, 18000];
/** Existing technologies that open the wider complexes (no new research tree in KOMPLEKS-1). */
export const WIDTH_TECH: Readonly<Record<number, string>> = { 2: 'B_LOGISTICS', 3: 'B_MATERIALS' };
export function widthLock(st: Pick<PoliticalState, 'research'>, width: number): string | null {
  for (let w = 2; w <= width; w++) if (!hasTech(st, WIDTH_TECH[w]!)) return `${WIDTH_LABEL[w]} kompleks (${w} yuva) için araştırma gerekli: ${TECH.get(WIDTH_TECH[w]!)!.name}`;
  return null;
}
/** Pylons (built and ordered) a sector may hold: external infrastructure, but not unlimited. */
export const PYLON_QUOTA = 3;
/** Functions that can be switched off (never a store, a home or an administration: their content would be lost). */
export const TOGGLE_TYPES: readonly BuildingType[] = ['farm', 'ranch', 'pump', 'mine', 'collector', 'refinery', 'workshop', 'solar', 'geothermal', 'reactor', 'biolab', 'techlab', 'observatory'];

// ------------------------------------------------------------------ slots

export interface SlotState {
  usable: boolean;
  reason: string | null;
}
const slotCache = new WeakMap<Sector, { key: string; v: SlotState[] }>();
/** Ground samples per macro slot; at least this share (permille) must be flat enough. */
const SLOPE_SAMPLES = 8;
const FLAT_PERMILLE = 625;
/**
 * TERRAIN-1: the most ground relief (highest minus lowest point, m) a hull of 1, 2 or 3 slots levels with its
 * own small base, and its steepest mean grade. Physical metres of the terrain query: never a matter of zoom,
 * rotation or drawing. On the ~200 km slots of a homeworld the height decides, on small bodies the grade.
 */
export const PAD_RELIEF_M: readonly number[] = [0, 160, 220, 280];
export const PAD_GRADE = 0.035;
/** Ground samples per slot of a footprint. */
const PAD_SAMPLES = 9;
export interface FootGround {
  /** Lowest and highest solid ground under the footprint (m, body datum). */
  lowM: number;
  highM: number;
  reliefM: number;
  limitM: number;
  ok: boolean;
}
/** The ground under a whole footprint of adjacent slots (the seabed under liquid). */
export function footGround(body: Body, sec: Pick<Sector, 'index'>, slot: number, width: number): FootGround {
  const n = body.sectors.length;
  let lowM = Infinity;
  let highM = -Infinity;
  const steps = PAD_SAMPLES * width;
  for (let q = 0; q <= steps; q++) {
    // Just inside the outer edges: a coast or scarp of the next slot is not this footprint's ground.
    const f = Math.min(0.999, Math.max(0.001, q / steps));
    const m = terrainAt(body, (sec.index + (slot + f * width) / MACRO_SLOTS) / n).solidM ?? 0;
    lowM = Math.min(lowM, m);
    highM = Math.max(highM, m);
  }
  const spanM = (width * 2 * Math.PI * body.radiusKm * 1000) / (n * MACRO_SLOTS);
  const limitM = Math.round(Math.min(PAD_RELIEF_M[width]!, PAD_GRADE * spanM));
  return { lowM, highM, reliefM: highM - lowM, limitM, ok: highM - lowM <= limitM };
}
const groundReason = (body: Body, sec: Sector, g: FootGround): string => {
  const sea = isOcean(body, sec);
  const kind = sec.form === FORM.mountain || sec.form === FORM.canyon ? `${FORM_LABEL[sec.form][sea ? 1 : 0]}: ` : '';
  return `${kind}zemin fazla engebeli (${g.reliefM} m fark, en çok ${g.limitM} m)`;
};
/** The landform of a tile in words; null in worlds without landforms. */
export const landformText = (body: Body, sec: Sector): string | null => (sec.form === undefined ? null : FORM_LABEL[sec.form][isOcean(body, sec) ? 1 : 0]);
/**
 * The three macro slots of a sector and why one cannot be built on: the arc of a
 * small body (a slot needs ~10 km), a cliff toward a neighbour sector, or ground
 * steeper than MAX_BUILD_SLOPE over too much of the slot (the seabed under liquid).
 */
export function macroSlots(body: Body, sec: Sector): SlotState[] {
  const n = body.sectors.length;
  const left = body.sectors[(sec.index + n - 1) % n]!;
  const right = body.sectors[(sec.index + 1) % n]!;
  const key = `${left.elevationM}|${sec.elevationM}|${right.elevationM}|${body.sectors[(sec.index + n - 2) % n]!.elevationM}|${body.sectors[(sec.index + 2) % n]!.elevationM}|${body.craters.length}`;
  const hit = slotCache.get(sec);
  if (hit && hit.key === key) return hit.v;
  const v: SlotState[] = [];
  const arcKm = (2 * Math.PI * body.radiusKm) / n;
  const fit = body.surfaceKind !== 'rocky' ? 0 : arcKm >= 30 ? 3 : arcKm >= 20 ? 2 : arcKm >= 5 ? 1 : 0;
  for (let k = 0; k < MACRO_SLOTS; k++) {
    let reason: string | null = null;
    // One slot of a small body sits in the middle.
    const inFit = fit === 1 ? k === 1 : k < fit;
    const cliff = k === 0 ? Math.abs(left.elevationM - sec.elevationM) : k === 2 ? Math.abs(right.elevationM - sec.elevationM) : Math.max(Math.abs(left.elevationM - sec.elevationM), Math.abs(right.elevationM - sec.elevationM)) - 2500;
    if (!inFit) reason = body.surfaceKind !== 'rocky' ? 'katı yüzey yok' : `gövde küçük: sektör yayı ~${Math.round(arcKm)} km`;
    else if (body.relief === 2) {
      const g = footGround(body, sec, k, 1);
      if (!g.ok) reason = groundReason(body, sec, g);
    } else if (cliff > 2500) reason = 'komşu sektöre sarp yamaç';
    else {
      let flat = 0;
      const span = 1 / (n * MACRO_SLOTS * SLOPE_SAMPLES);
      for (let q = 0; q < SLOPE_SAMPLES; q++) if (Math.abs(terrainSlope(body, (sec.index + (k + (q + 0.5) / SLOPE_SAMPLES) / MACRO_SLOTS) / n, span / 2)) <= MAX_BUILD_SLOPE) flat++;
      if (flat * 1000 < FLAT_PERMILLE * SLOPE_SAMPLES) reason = 'zemin çok eğimli';
    }
    v.push({ usable: reason === null, reason });
  }
  slotCache.set(sec, { key, v });
  return v;
}

/** The footprint a complex occupies: finished, or reserved by its running hull order. */
export const footOf = (c: Pick<MacroComplex, 'slot' | 'width' | 'want'>): [number, number] => (c.want ? [c.want[0], c.want[1]] : [c.slot, c.width]);
export const complexAtSlot = (sec: Pick<Sector, 'macro'>, slot: number): MacroComplex | undefined =>
  sec.macro?.find((c) => {
    const [s, w] = footOf(c);
    return slot >= s && slot < s + w;
  });
export const findComplex = (sec: Pick<Sector, 'macro'> | undefined, id: Id | undefined): MacroComplex | undefined => (id === undefined ? undefined : sec?.macro?.find((c) => c.id === id));

/** Why a footprint cannot be taken (null: free, usable, inside the sector). `own`: a complex that may already stand there. */
export function footBlock(body: Body, sec: Sector, slot: number, width: number, own?: Id): string | null {
  if (!Number.isInteger(slot) || !Number.isInteger(width) || width < 1 || width > MACRO_SLOTS || slot < 0 || slot + width > MACRO_SLOTS) return `yuva ${slot + 1}–${slot + width} sektör dışında (${MACRO_SLOTS} yuva)`;
  const sl = macroSlots(body, sec);
  for (let k = slot; k < slot + width; k++) {
    const c = complexAtSlot(sec, k);
    if (c && c.id !== own) return `yuva ${k + 1} dolu (${complexLabel(c)})`;
    if (!c && !sl[k]!.usable) return `yuva ${k + 1} kilitli: ${sl[k]!.reason}`;
  }
  // TERRAIN-1: a wide hull stands on one common level; slots that pass alone may still lie at different heights.
  if (width > 1 && body.relief === 2) {
    const g = footGround(body, sec, slot, width);
    if (!g.ok) return `yuva ${slot + 1}–${slot + width}: ${groundReason(body, sec, g)}`;
  }
  return null;
}
/** First free footprint of adjacent slots (null: none; two separate empty slots are not one place). */
export function freeFoot(body: Body, sec: Sector, width: number): number | null {
  for (let s = 0; s + width <= MACRO_SLOTS; s++) if (footBlock(body, sec, s, width) === null) return s;
  return null;
}
/** Whether a complex that could still be enlarged loses its last adjacent slot to this footprint. */
export function crowds(body: Body, sec: Sector, foot: readonly [number, number]): boolean {
  const [s, w] = foot;
  return (sec.macro ?? []).some((c) => {
    if (c.want || c.width === 0 || c.width >= MACRO_SLOTS || (c.slot + c.width !== s && s + w !== c.slot)) return false;
    const ways = [c.slot, c.slot - 1].filter((q) => footBlock(body, sec, q, c.width + 1, c.id) === null).map((q) => (q === c.slot ? c.slot + c.width : c.slot - 1));
    return ways.length > 0 && ways.every((k) => k >= s && k < s + w);
  });
}
/** KOMPLEKS-3: the free footprint that leaves the standing complexes room to grow; else the first free one. */
export function roomyFoot(body: Body, sec: Sector, width: number): number | null {
  const all = [];
  for (let s = 0; s + width <= MACRO_SLOTS; s++) if (footBlock(body, sec, s, width) === null) all.push(s);
  const beside = (s: number) => Number(s > 0 && !!complexAtSlot(sec, s - 1)) + Number(s + width < MACRO_SLOTS && !!complexAtSlot(sec, s + width));
  return all.sort((a, b) => Number(crowds(body, sec, [a, width])) - Number(crowds(body, sec, [b, width])) || beside(a) - beside(b) || a - b)[0] ?? null;
}
/** The nearest tile of an owner (by ring distance, then index) with free ground for `width` slots: where to build instead. */
export function nearestFoot(body: Body, owner: Id | null, from: number, width: number, ok: (sec: Sector) => boolean = () => true): { sector: number; slot: number } | null {
  const n = body.sectors.length;
  for (let d = 0; d <= n >> 1; d++)
    for (const i of d === 0 || d * 2 === n ? [from + d] : [from + d, from - d + n]) {
      const sec = body.sectors[i % n]!;
      const slot = sec.owner === owner && ok(sec) ? freeFoot(body, sec, width) : null;
      if (slot !== null) return { sector: sec.index, slot };
    }
  return null;
}
/** Footprint after enlarging a complex by one slot (right first, then left), or the reason it cannot. */
export function growFoot(body: Body, sec: Sector, c: MacroComplex): { foot: [number, number] } | { reason: string } {
  if (c.want) return { reason: 'büyütme/kuruluş zaten sürüyor' };
  if (c.width >= MACRO_SLOTS) return { reason: 'kompleks en büyük boyutta (mega)' };
  let why = '';
  for (const s of [c.slot, c.slot - 1]) {
    const b = footBlock(body, sec, s, c.width + 1, c.id);
    if (b === null) return { foot: [s, c.width + 1] };
    if (!why || !b.includes('sektör dışında')) why = b;
  }
  return { reason: `bitişik boş yuva yok: ${why}` };
}

// ---------------------------------------------------------------- capacity

export const capacityOf = (c: Pick<MacroComplex, 'width'>): number => c.width * MODULES_PER_SLOT;
/** Module places taken by running orders of a complex; with `waiting`, also those waiting for its hull. */
export function pendingModules(col: Pick<Colony, 'orders'> | undefined, id: Id, waiting: boolean): number {
  let n = 0;
  for (const o of col?.orders ?? []) if (o.kind === 'build' && o.complex === id && o.module === undefined && (waiting || o.after === undefined)) n++;
  return n;
}
/** Free module places now (pending ones taken; a legacy complex above its limits has none). */
export function freeModules(col: Pick<Colony, 'orders'> | undefined, c: MacroComplex): number {
  return c.legacy ? 0 : Math.max(0, capacityOf(c) - c.modules.length - pendingModules(col, c.id, false));
}
/** Taken and existing module places of a sector (existing: usable or occupied slots). */
export function sectorModules(body: Body, sec: Sector, col?: Pick<Colony, 'orders'>): { used: number; cap: number } {
  let used = 0;
  for (const c of sec.macro ?? []) used += c.modules.length + pendingModules(col, c.id, true);
  const cap = macroSlots(body, sec).filter((q, k) => q.usable || complexAtSlot(sec, k)).length * MODULES_PER_SLOT;
  return { used, cap };
}

// ------------------------------------------------------------------ ledger

/** Counts the finished, switched-on modules stand for (everything but pylons). */
export function projection(sec: Pick<Sector, 'macro'>): BuildingMap {
  const out: BuildingMap = {};
  for (const c of sec.macro ?? []) for (const m of c.modules) if (!m.off) out[m.type] = (out[m.type] ?? 0) + m.units;
  return out;
}
/** Write the projection into the sector's counts (pylons untouched). */
export function project(sec: Sector): void {
  const p = projection(sec);
  const out: BuildingMap = {};
  for (const t of BUILDING_TYPES) {
    const v = t === 'pylon' ? sec.buildings.pylon : p[t];
    if (v) out[t] = v;
  }
  sec.buildings = out;
}
/** Scratch counts of inSync (checked for every tile every hour: no allocation). */
const tally: Record<BuildingType, number> = Object.fromEntries(BUILDING_TYPES.map((t) => [t, 0])) as Record<BuildingType, number>;
export function inSync(sec: Sector): boolean {
  const b = sec.buildings;
  if (!sec.macro?.length) {
    for (const t in b) if (t !== 'pylon' && b[t as BuildingType]) return false;
    return true;
  }
  for (const t of BUILDING_TYPES) tally[t] = 0;
  for (const c of sec.macro) for (const m of c.modules) if (!m.off) tally[m.type] += m.units;
  for (const t of BUILDING_TYPES) if (t !== 'pylon' && tally[t] !== (b[t] ?? 0)) return false;
  return true;
}
/** Keep the canonical shape: complexes by slot, empty list absent, legacy flag only while above the limits. */
export function tidy(sec: Sector): void {
  for (const c of sec.macro ?? []) {
    const over = c.modules.length > capacityOf({ width: Math.max(c.width, c.want?.[1] ?? 0) }) || c.modules.some((m) => !FAMILY[c.family].members.includes(m.type));
    if (over) c.legacy = true;
    else delete c.legacy;
  }
  if (!sec.macro?.length) delete sec.macro;
  else sec.macro.sort((a, b) => footOf(a)[0] - footOf(b)[0] || a.id - b.id);
}

type Ids = Pick<GameState, 'nextId'>;
const seedFor = (body: Pick<Body, 'id'>, sec: Pick<Sector, 'index'>, id: Id) => hash32(body.id, sec.index, id);

export function newComplex(state: Ids, body: Body, sec: Sector, family: ComplexFamily, foot: [number, number], built: boolean, art?: SiteArt): MacroComplex {
  const id = state.nextId++;
  const c: MacroComplex = { id, family, slot: foot[0], width: built ? foot[1] : 0, ...(built ? {} : { want: foot }), modules: [], seed: seedFor(body, sec, id), ...(art ? { art: { ...art } } : {}) };
  sec.macro = [...(sec.macro ?? []), c];
  tidy(sec);
  return c;
}
export function newModule(body: Body, sec: Sector, id: Id, type: BuildingType, tier: ModuleTier, units: number, art?: SiteArt): MacroModule {
  return { id, type, tier, units, seed: seedFor(body, sec, id), ...(art ? { art: { ...art } } : {}) };
}

/**
 * Put a finished module where it is legal: a compatible complex with a free place, else a new
 * one-slot complex on a free slot. Returns false when the sector has no legal place.
 */
export function placeLegal(state: Ids, body: Body, sec: Sector, m: MacroModule, col?: Pick<Colony, 'orders'>, art?: SiteArt): boolean {
  const c = (sec.macro ?? []).find((x) => x.width > 0 && FAMILY[x.family].members.includes(m.type) && freeModules(col, x) > 0);
  if (c) {
    c.modules.push(m);
    return true;
  }
  const s = roomyFoot(body, sec, 1);
  if (s === null) return false;
  newComplex(state, body, sec, familyOf(m.type), [s, 1], true, art).modules.push(m);
  return true;
}
/** Grandfathered place for existing buildings that no longer fit (visible as `legacy`; never for new ones). */
function placeLegacy(state: Ids, body: Body, sec: Sector, m: MacroModule, art?: SiteArt): void {
  const list = (sec.macro ?? []).filter((x) => x.width > 0);
  const least = (a: MacroComplex, b: MacroComplex) => a.modules.length - b.modules.length || a.id - b.id;
  const c = list.filter((x) => FAMILY[x.family].members.includes(m.type)).sort(least)[0] ?? list.sort(least)[0];
  if (c) c.modules.push(m);
  else {
    // No free legal slot and nothing standing: the first slot not reserved, whatever its ground.
    const k = [1, 0, 2].find((q) => !complexAtSlot(sec, q)) ?? 1;
    newComplex(state, body, sec, familyOf(m.type), [k, 1], true, art).modules.push(m);
  }
  tidy(sec);
}
/** Split a count into catalogue modules (large, standard, then a remainder with its exact units). */
export function splitUnits(t: BuildingType, units: number): { tier: ModuleTier; units: number }[] {
  const out: { tier: ModuleTier; units: number }[] = [];
  const { s, l } = MODULE_UNITS[t];
  let left = units;
  if (l) for (; left >= l; left -= l) out.push({ tier: 'l', units: l });
  for (; left >= s; left -= s) out.push({ tier: 's', units: s });
  if (left > 0) out.push({ tier: 's', units: left });
  return out;
}
/** Take existing buildings into the ledger: fill incomplete modules of the type, then place new ones. */
export function adopt(state: Ids, body: Body, sec: Sector, t: BuildingType, units: number, col?: Pick<Colony, 'orders'>, art?: SiteArt): void {
  let left = units;
  for (const c of sec.macro ?? [])
    for (const m of c.modules) {
      if (left <= 0) break;
      if (m.type !== t || m.off) continue;
      const add = Math.min(left, unitsOf(t, m.tier) - m.units);
      if (add > 0) {
        m.units += add;
        left -= add;
      }
    }
  for (const q of splitUnits(t, left)) {
    const m = newModule(body, sec, state.nextId++, t, q.tier, q.units, art);
    if (!placeLegal(state, body, sec, m, col, art)) placeLegacy(state, body, sec, m, art);
  }
  tidy(sec);
}
/** Existing modules given as they are (migration): legal places first, the rest grandfathered. */
export function placeExisting(state: Ids, body: Body, sec: Sector, m: MacroModule, art?: SiteArt): void {
  if (!placeLegal(state, body, sec, m, undefined, art)) placeLegacy(state, body, sec, m, art);
}
/** Remove units of a type, newest module first (switched-off ones before, unless left out). Empty modules go. */
export function removeUnits(sec: Sector, t: BuildingType, units: number, includeOff = true): void {
  let left = units;
  const list = (sec.macro ?? []).flatMap((c) => c.modules.filter((m) => m.type === t && (includeOff || !m.off)).map((m) => ({ c, m }))).sort((a, b) => Number(!!b.m.off) - Number(!!a.m.off) || b.m.id - a.m.id);
  for (const { c, m } of list) {
    if (left <= 0) break;
    const k = Math.min(left, m.units);
    m.units -= k;
    left -= k;
    if (m.units === 0) c.modules.splice(c.modules.indexOf(m), 1);
  }
  tidy(sec);
}
/** Units of a type in a sector's modules, switched-off ones included. */
export const unitsIn = (sec: Pick<Sector, 'macro'>, t: BuildingType): number => (sec.macro ?? []).reduce((a, c) => a + c.modules.reduce((b, m) => b + (m.type === t ? m.units : 0), 0), 0);

/** Restore the invariant counts === projection after a direct change of the counts (deterministic). */
export function reconcile(state: Ids, body: Body, sec: Sector, col?: Pick<Colony, 'orders'>, art?: SiteArt): void {
  const p = projection(sec);
  // Types in family order, so one family fills one complex before the next takes a slot.
  const types = [...new Set(FAMILY_ORDER.flatMap((k) => [...FAMILY[k].members]))];
  for (const t of types) {
    const d = (sec.buildings[t] ?? 0) - (p[t] ?? 0);
    if (d > 0) adopt(state, body, sec, t, d, col, art);
    else if (d < 0) removeUnits(sec, t, -d, false);
  }
  tidy(sec);
  project(sec);
}
