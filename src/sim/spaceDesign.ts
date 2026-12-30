/**
 * UZAY-ARAÇ-1 B: what a spacecraft made of modules can do (DEC-0130). Everything is worked out from the parts, their
 * material classes and the quality of the materials, the same for the screen, the host and the AI. A craft that has been
 * built carries its answer (`CraftKit`) with it, so later rules or revisions never change it in flight.
 */
import { matOf, MATS, MAT_SLOTS, NOMINAL } from './designCore';
import { aboardKg, lightOf } from './craft';
import { isOcean } from './coords';
import { timeAt } from './orbit';
import { mainPiece, putPart } from './pieces';
import { bodyGm } from './physics';
import { hasTech } from './researchState';
import { availableDeltaV, SAFE_SHARE, type CraftKit } from './spaceflight';
import { designIssues, designStats, PART, type Build, type PartDef } from './vehicles';
import type { CampFig, SpaceFig } from './spaceParts';
import type { Body, DesignPiece, GameState, Material, MaterialMap, PoliticalState, Quality4, VehicleMats, VehicleParts, VehicleStyle } from './types';

/** Launch weight of the frame a machine's own class is rated for grows with its strength; bounded. */
const G0 = 9.80665;
export interface SpaceStats {
  dryKg: number;
  tankKg: number;
  /** What it burns, and the speed change of a full tank without and with a full hold (km/s). */
  burns: Material | null;
  dvKms: number;
  dvLoadedKms: number;
  exhaustKms: number;
  liftN: number;
  thrustN: number;
  cargoKg: number;
  ratedKg: number;
  capWh: number;
  useW: number;
  sunW: number;
  coreW: number;
  crew: number;
  lifeDays: number;
  legsKg: number;
  floats: boolean;
  chuteM2: number;
  shield: boolean;
  maxG: number;
  areaM2: number;
  living: boolean;
  /** A take-off belly: weight, propellant and engine of its own (both counted above). */
  boost?: NonNullable<CraftKit['boost']>;
  /** ASTEROİT-1: what it holds, drills and looks into the ground with (0 or absent: nothing). */
  anchorN: number;
  drill?: NonNullable<CraftKit['drill']>;
  scanW: number;
  /** KOLONİ-1: passengers it takes, and the settlement kits it carries (one craft, at most one). */
  seats: number;
  /** KOLONİ-1.1: weight (kg) of what the cabin is stocked with for its crew and for the craft itself, and of the passengers and theirs. */
  storesKg: number;
  folkKg: number;
  camp?: CampFig;
  camps: number;
  /** Dry material (t) and worker-hours; the propellant is filled in at the pad. */
  cost: MaterialMap;
  work: number;
}
type Spec = Pick<Build, 'parts' | 'style' | 'mats' | 'pieces'>;
/** Every module of a design with the class it is made of. */
function modules(d: Spec): { p: PartDef; sp: SpaceFig; mat: Material | null }[] {
  const style: VehicleStyle = d.style ?? 'mechanical';
  const out: { p: PartDef; sp: SpaceFig; mat: Material | null }[] = [];
  const add = (id: string | undefined, mats: VehicleMats | undefined) => {
    const p = PART.get(id ?? '');
    if (!p?.sp) return;
    const own = MATS[p.style].own;
    out.push({ p, sp: p.sp, mat: (MAT_SLOTS as readonly string[]).includes(p.slot) && p.cost[own] ? matOf(style, mats, p.slot) : null });
  };
  for (const id of Object.values(d.parts)) add(id, d.mats);
  for (const x of d.pieces ?? []) {
    const slot = PART.get(x.part)?.slot;
    add(x.part, x.mat && slot ? { [slot]: x.mat } : undefined);
  }
  return out;
}

export function spaceStats(d: Spec, q: Quality4 = NOMINAL): SpaceStats {
  const list = modules(d);
  const style: VehicleStyle = d.style ?? 'mechanical';
  const s: SpaceStats = {
    dryKg: 0, tankKg: 0, burns: null, dvKms: 0, dvLoadedKms: 0, exhaustKms: 0, liftN: 0, thrustN: 0, cargoKg: 0, ratedKg: 0, capWh: 0, useW: 2, sunW: 0, coreW: 0,
    crew: 0, lifeDays: 0, legsKg: 0, floats: false, chuteM2: 0, shield: false, maxG: 0, areaM2: 0, anchorN: 0, scanW: 0, seats: 0, storesKg: 0, folkKg: 0, camps: 0, living: style === 'biological', cost: {}, work: 0,
  };
  let strength = 1000;
  for (const { p, sp, mat } of list) {
    const def = mat ? MATS[p.style].classes[mat] : undefined;
    s.dryKg += sp.kg * (def ? def.mass / 1000 : 1);
    s.tankKg += sp.propKg ?? 0;
    s.cargoKg += sp.cargoKg ?? 0;
    // KOLONİ-1: the battery of a packed kit runs with those of the ship until it is set up.
    s.capWh += (sp.wh ?? 0) + (sp.camp?.wh ?? 0);
    s.useW += sp.useW ?? 0;
    s.sunW += sp.sunW ?? 0;
    s.coreW += sp.coreW ?? 0;
    s.crew += sp.crew ?? 0;
    s.seats += sp.seats ?? 0;
    if (sp.camp) {
      s.camp = sp.camp;
      s.camps++;
    }
    s.lifeDays = Math.max(s.lifeDays, sp.days ?? 0);
    if (sp.legsKg) s.legsKg += sp.legsKg;
    if (sp.floats) s.floats = true;
    s.chuteM2 += sp.chuteM2 ?? 0;
    if (sp.shield) s.shield = true;
    s.anchorN += sp.anchorN ?? 0;
    s.scanW = Math.max(s.scanW, sp.scanW ?? 0);
    if (sp.drill) s.drill = { kgH: (s.drill?.kgH ?? 0) + sp.drill.kgH, useW: (s.drill?.useW ?? 0) + sp.drill.useW };
    if (p.slot === 'hull') {
      s.ratedKg = sp.ratedKg!;
      s.maxG = sp.maxG!;
      s.areaM2 = sp.areaM2!;
      if (def) strength = def.strength;
    }
    if (sp.boost) s.boost = { kg: Math.round((sp.kg * (def ? def.mass / 1000 : 1) * q[0]) / 1000), tankKg: sp.propKg!, liftN: sp.liftN!, exhaustKms: sp.exhaustKms! };
    else if (sp.exhaustKms) {
      s.burns = sp.burns!;
      s.exhaustKms = sp.exhaustKms;
      s.liftN = sp.liftN!;
      s.thrustN = sp.thrustN!;
    }
  }
  // Quality: weight, strength of the frame, loss of what conducts.
  s.dryKg = Math.round((s.dryKg * q[0]) / 1000);
  const firm = Math.max(0.7, Math.min(1.8, (strength * q[1]) / 1e6));
  s.ratedKg = Math.round(s.ratedKg * Math.sqrt(firm));
  s.maxG = Math.round(s.maxG * firm);
  s.sunW = Math.round((s.sunW * 1000) / Math.max(500, q[3]));
  // Organs that keep a grown craft alive draw their own little share; nobody aboard means nobody fed but the craft.
  if (s.living) s.useW += 4;
  s.storesKg = Math.round(aboardKg({ crew: s.crew, living: s.living }, s.lifeDays));
  s.folkKg = Math.round(aboardKg({ crew: 0, folk: s.seats }, s.lifeDays));
  s.dvKms = dvFull(s, 0);
  s.dvLoadedKms = dvFull(s, s.cargoKg + s.folkKg);
  const bill = designStats(d);
  s.cost = bill.cost;
  s.work = bill.work;
  return s;
}
/** The picture of a craft whose take-off belly fell away. */
export function withoutBoost<T extends { pieces?: DesignPiece[] }>(look: T): T {
  const { pieces, ...rest } = look;
  const left = pieces?.filter((p) => !PART.get(p.part)?.sp?.boost);
  return { ...rest, ...(left?.length ? { pieces: left } : {}) } as T;
}
/** Speed change of a full tank; with a take-off belly, first its propellant and then, without its weight, the rest. */
export function dvFull(s: Pick<SpaceStats, 'dryKg' | 'tankKg' | 'exhaustKms' | 'boost' | 'storesKg'>, cargoKg: number): number {
  const b = s.boost;
  const dry = s.dryKg + s.storesKg + cargoKg;
  if (!b) return availableDeltaV(dry, s.tankKg, s.exhaustKms);
  const own = s.tankKg - b.tankKg;
  return availableDeltaV(dry + own, b.tankKg, b.exhaustKms) + availableDeltaV(dry - b.kg, own, s.exhaustKms);
}
export function kitOf(d: Spec, q?: Quality4): CraftKit {
  const s = spaceStats(d, q);
  return {
    thrustN: s.thrustN, exhaustKms: s.exhaustKms, liftN: s.liftN, tankKg: s.tankKg, capWh: s.capWh, houseW: s.useW, activeW: s.useW + 280, sunW: s.sunW, coreW: s.coreW,
    areaM2: s.areaM2, chuteM2: s.chuteM2, legsKg: s.legsKg, maxG: s.maxG, crew: s.crew, lifeDays: s.lifeDays,
    ...(s.boost ? { boost: s.boost } : {}), ...(s.shield ? { shield: true as const } : {}), ...(s.floats ? { floats: true as const } : {}), ...(s.living ? { living: true as const } : {}), ...(s.liftN > 0 && s.legsKg > 0 ? { relaunch: true as const } : {}),
    ...(s.anchorN ? { anchorN: s.anchorN } : {}), ...(s.drill ? { drill: s.drill } : {}), ...(s.scanW ? { scanW: s.scanW } : {}), ...(s.seats ? { seats: s.seats } : {}),
  };
}

/** What is wrong with a set of modules as a spacecraft, whatever is researched. */
export function spaceFlaws(d: Spec): { at: 'hull' | 'drive' | 'power' | 'tank' | 'sensor' | 'life' | 'protect'; text: string }[] {
  const out: ReturnType<typeof spaceFlaws> = [];
  const { parts } = d;
  if (!parts.sensor) out.push({ at: 'sensor', text: 'Algılayıcı yuvası boş: kumanda ve radyo olmadan araç emir almaz' });
  if (!parts.hull || !parts.drive || !parts.tank) return out;
  const s = spaceStats(d);
  const start = s.dryKg + s.tankKg + s.cargoKg + s.storesKg + s.folkKg;
  if (!s.tankKg) out.push({ at: 'tank', text: 'itici deposu yok: motor yakacak bir şey bulamaz' });
  if (start > s.ratedKg) out.push({ at: 'hull', text: `gövde ${t(s.ratedKg)} t kalkış ağırlığına dayanır, tasarım ${t(start)} t: basınçlı gövde, daha sağlam sınıf veya daha küçük depo seçin` });
  if (modules(d).filter((m) => m.sp.boost).length > 1) out.push({ at: 'tank', text: 'bir araç tek kalkış karnı taşır' });
  if (d.style === 'biological' && !parts.life) out.push({ at: 'life', text: 'canlı araç besin döngüsü ister' });
  if (s.camps > 1) out.push({ at: 'tank', text: 'bir araç tek yerleşim veya karakol kiti taşır' });
  if ((s.crew || s.seats) && !modules(d).some((m) => m.sp.sealed)) out.push({ at: 'life', text: s.crew ? 'mürettebat için basınçlı gövde gerekir' : 'yolcular için basınçlı gövde gerekir' });
  if (d.pieces?.some((x) => PART.get(x.part)?.sp?.wh !== undefined) && !parts.power) out.push({ at: 'power', text: 'önce güç yuvasını doldurun' });
  return out;
}
const t = (kg: number): string => (kg / 1000).toLocaleString('tr', { maximumFractionDigits: kg < 20_000 ? 1 : 0 });

export interface PlanetFit {
  /** Speed change up to a parking orbit of this body (km/s, with the usual losses). */
  needKms: number;
  /** Thrust over weight at the start. */
  lift: number;
  ok: boolean;
  why: string | null;
}
/** Whether a full craft gets from the ground of a body into a parking orbit on its own engine. An estimate; the pad flies it through. */
export function climbFit(s: Pick<SpaceStats, 'dryKg' | 'tankKg' | 'liftN' | 'exhaustKms' | 'boost' | 'storesKg'>, body: Body, cargoKg = 0): PlanetFit {
  const gm = bodyGm(body);
  const g = (1000 * gm) / (body.radiusKm * body.radiusKm);
  const r = body.radiusKm + Math.max(20, body.atmosphereKm) + 100;
  // The ground carries a craft along, or it has to be made up for where the world turns the other way (KOLONİ-1.1: 0,9 km/s between two homes).
  const turn = body.rotationPeriodS ? (body.spin * 2 * Math.PI * body.radiusKm) / body.rotationPeriodS : 0;
  const needKms = Math.sqrt(gm / r) * 1.06 + (body.atmosphereKm > 0 ? 2.1 : 0.15) * Math.sqrt(g / G0) - turn;
  const m0 = s.dryKg + s.tankKg + s.storesKg + cargoKg;
  const liftN = s.boost?.liftN ?? s.liftN;
  const lift = liftN / (m0 * g);
  const dv = dvFull(s, cargoKg);
  const why = lift <= 1.3 ? (liftN ? `kalkış itkisi az (ağırlığının ${lift.toFixed(1)} katı, 1,3 gerekir)` : 'motoru yerden kalkamaz: kapsül rampası veya elektromanyetik fırlatıcı gerekir') : dv < needKms ? `yörüngeye ${needKms.toFixed(1)} km/s gerekir, ${dv.toFixed(1)} var` : null;
  return { needKms, lift, ok: why === null, why };
}

// ---------------------------------------------------------------- templates

export const SPACE_TEMPLATES = ['sp_orbit', 'sp_land', 'sp_return', 'sp_home', 'sp_cargo', 'sp_scan', 'sp_miner', 'sp_lander', 'sp_capsule', 'sp_settle', 'sp_outpost', 'sp_supply', 'sp_probe'] as const;
export type SpaceTemplateId = (typeof SPACE_TEMPLATES)[number];
export interface SpaceTemplate {
  id: SpaceTemplateId;
  parts: VehicleParts;
  mats?: VehicleMats;
  pieces?: DesignPiece[];
  why: string;
  issues: string[];
  score: number;
  unfit: string | null;
  /** The first probe with legs: designs, orders and craft made of it go on, it is offered no more (sp_orbit and sp_land do its two jobs). */
  retired?: true;
}
const FAMILY = {
  mechanical: { frame: 's_frame', truss: 's_truss', tough: 's_tough', kick: 's_kick', sealed: 's_sealed', small: 's_engine', big: ['s_engine_l', 's_engine'], sun: ['s_solar', 's_cells'], cell: 's_cells', bank: ['s_bank', 's_cells'], tankS: 's_tank_s', tank: 's_tank', tankL: 's_tank_l', bay: 's_bay', eye: 's_eye', chute: 's_chute', legs: 's_legs', shield: ['s_shield', 's_plate'], cabin: 's_cabin', life: undefined, stage: 's_stage', stageL: 's_stage_l', floats: 's_floats', ark: 's_ark', stageH: 's_stage_h', berth: 's_berth', array: 's_array', homeKit: 's_homekit', postKit: 's_postkit', anchor: 's_anchor', scan: 's_scan', drill: 's_drill' },
  biological: { frame: 'o_shell', truss: 'o_rib', tough: 'o_spore', kick: 'o_siphon', sealed: 'o_womb', small: 'o_jet', big: ['o_jet_l', 'o_jet'], sun: ['o_leaf', 'o_fat'], cell: 'o_fat', bank: ['o_fat_l', 'o_fat'], tankS: 'o_sac_s', tank: 'o_sac', tankL: 'o_sac_l', bay: 'o_pouch', eye: 'o_eyes', chute: 'o_veil', legs: 'o_limbs', shield: ['o_char'], cabin: 'o_nest', life: 'o_gut', stage: 'o_stage', stageL: 'o_stage_l', floats: 'o_bladder', ark: 'o_ark', stageH: 'o_stage_h', berth: 'o_brood', array: 'o_frond', homeKit: 'o_seedkit', postKit: 'o_rootkit', anchor: 'o_grip', scan: 'o_feel', drill: 'o_borer' },
} as const;
/** Tanks of the two probes from small to large: the target decides (missionFit.ts flies them), else the smallest that gets up. */
type Sized = 'sp_orbit' | 'sp_land' | 'sp_return' | 'sp_home' | 'sp_cargo' | 'sp_miner' | 'sp_settle' | 'sp_outpost' | 'sp_supply';
/** Starlight (one Sun at one Earth distance: 1) under which a wing does not feed a drill. */
const DARK = 0.05;
/** Hull and tanks of composite: lighter, but the material has to be made. */
const LIGHT = 'light';
/** ASTEROİT-1.1: one parachute instead of two: enough for the small load of a grown craft, and the way home is flown with less. */
const ONE_CHUTE = 'one';
/** KOLONİ-1: for a target with air: a heat shield and two parachutes more. */
const AIR = 'air';
/** KOLONİ-1: stage, kit and hold take the three extra places for tanks, so only the main tank of a ferry grows. The settlers' hull and its heavy stage under a load the lighter one cannot lift. */
const HEAVY = 'heavy';
/** KOLONİ-1: a crew that travels for months lives on a large array. */
const FAR = 'far';
const withAir = (l: readonly (readonly string[])[]): readonly (readonly string[])[] => [...l, ...l.map((x) => [...x, AIR])];
/** KOLONİ-1.1: a grown craft carries 1,4 t of its own food and liquid at the start; the sizes at the end of its rows exist because the plain ones no longer do their job with it on heavier worlds (bench/koloni1-1/mass). */
const TANKS: Readonly<Record<VehicleStyle, Record<Sized, readonly (readonly string[])[]>>> = {
  mechanical: { sp_orbit: [['s_tank'], ['s_tank', 's_tank_s'], ['s_tank', 's_tank'], ['s_tank_l']], sp_land: [['s_tank_l'], ['s_tank_l', 's_tank_s', 's_tank_s']], sp_return: [['s_tank_l', 's_tank_l', 's_tank', LIGHT]], sp_home: [['s_tank', 's_stage_l', 's_tank']], sp_cargo: [['s_tank_l', 's_tank_l']], sp_miner: [['s_tank_s', 's_stage'], ['s_tank_s', 's_stage_l', 's_tank_s'], ['s_tank', 's_stage_l', 's_tank'], ['s_tank', 's_stage_l', 's_tank', LIGHT]], sp_settle: [['s_tank'], ['s_tank_l'], ['s_tank_l', FAR], ['s_tank', FAR, AIR], ['s_tank_l', FAR, AIR], ['s_tank_l', FAR, LIGHT], ['s_tank_l', FAR, AIR, LIGHT]], sp_outpost: [['s_tank_s'], ['s_tank'], ['s_tank', HEAVY], ['s_tank_l', HEAVY]], sp_supply: [...withAir([['s_tank_s'], ['s_tank'], ['s_tank', HEAVY], ['s_tank_l', HEAVY]]), ['s_tank_l', HEAVY, LIGHT], ['s_tank_l', HEAVY, AIR, LIGHT]] },
  biological: { sp_orbit: [['o_sac'], ['o_sac', 'o_sac_s'], ['o_sac', 'o_sac'], ['o_sac_l'], ['o_sac_s', 'o_stage'], ['o_sac_s', 'o_stage', 'o_sac_s']], sp_land: [['o_sac_s', 'o_stage'], ['o_sac_s', 'o_stage', 'o_sac_s'], ['o_sac_s', 'o_stage_l'], ['o_sac', 'o_stage_l']], sp_return: [['o_sac_l', 'o_sac_l', 'o_sac', LIGHT], ['o_sac', 'o_stage_l', 'o_sac', LIGHT], ['o_sac_l', 'o_stage_l', LIGHT]], sp_home: [['o_sac', 'o_stage_l', 'o_sac'], ['o_sac_l', 'o_stage_l', ONE_CHUTE], ['o_sac', 'o_stage_l', 'o_sac', LIGHT, ONE_CHUTE], ['o_sac_l', 'o_stage_l', LIGHT, ONE_CHUTE]], sp_cargo: [['o_sac_l', 'o_sac_l'], ['o_sac_l', 'o_sac_l', 'o_sac']], sp_miner: [['o_sac_s', 'o_stage'], ['o_sac', 'o_stage_l'], ['o_sac', 'o_stage_l', 'o_sac'], ['o_sac_l', 'o_stage_l', ONE_CHUTE], ['o_sac', 'o_stage_l', 'o_sac', LIGHT], ['o_sac_l', 'o_stage_l', LIGHT, ONE_CHUTE]], sp_settle: [['o_sac'], ['o_sac_l'], ['o_sac_l', FAR], ['o_sac', FAR, AIR], ['o_sac_l', FAR, AIR], ['o_sac_l', FAR, LIGHT], ['o_sac', FAR, AIR, LIGHT], ['o_sac_l', FAR, AIR, LIGHT]], sp_outpost: [['o_sac_s'], ['o_sac'], ['o_sac', HEAVY], ['o_sac_l', HEAVY]], sp_supply: [...withAir([['o_sac_s'], ['o_sac'], ['o_sac', HEAVY], ['o_sac_l', HEAVY]]), ['o_sac_l', HEAVY, LIGHT], ['o_sac_l', HEAVY, AIR, LIGHT]] },
};
/**
 * Where a row is begun while no target is known (KOLONİ-1.1): a grown lander or returner of the plain size gets up, but with its stores
 * aboard it cannot do on a moon what it is made for; a design drawn before that moon is measured has to be able to all the same.
 */
const FIRST: Readonly<Record<VehicleStyle, Partial<Record<Sized, number>>>> = { mechanical: {}, biological: { sp_land: 3, sp_return: 1, sp_home: 1 } };
const FERRIES: ReadonlySet<string> = new Set(['sp_settle', 'sp_outpost', 'sp_supply']);
export const sizesOf = (id: SpaceTemplateId, style: VehicleStyle): number => (id in TANKS[style] ? TANKS[style][id as Sized].length : 1);
/** The ready spacecraft of a people, each for one job. Parts it cannot make yet fall back to plainer ones. */
export function spaceTemplates(state: GameState, st: PoliticalState, body: Body | null | undefined, style: VehicleStyle, sizes: Partial<Record<SpaceTemplateId, number>> = {}): SpaceTemplate[] {
  const f = FAMILY[style];
  const known = (ids: readonly string[]) => ids.find((id) => !PART.get(id)!.tech || st.research?.done.includes(PART.get(id)!.tech!)) ?? ids[ids.length - 1]!;
  const sun = known(f.sun);
  // Where the star gives next to nothing, what works on the ground of a stone lives on the electricity it brings.
  const dark = body ? lightOf(state.bodies, body, timeAt(state.tick)) < DARK : false;
  const store = dark ? known(f.bank) : sun;
  const life = f.life ? { life: f.life } : {};
  // Weeks, not months: thrown capsules and the trips to stones of the own sky (days each way) take the small store of a grown craft.
  const brief = f.life ? { life: 'o_gut_s' } : {};
  const make = (id: SpaceTemplateId, why: string, parts: VehicleParts, extra: readonly string[], mats?: VehicleMats): SpaceTemplate => {
    let pieces: DesignPiece[] = [];
    for (const part of extra) pieces = putPart({ parts, style, pieces }, part) ?? (FERRIES.has(id) ? putPart({ parts, style, pieces }, part, true) : null) ?? pieces;
    if (mats?.tank) pieces = pieces.map((p) => (PART.get(p.part)?.sp?.propKg ? { ...p, mat: mats.tank! } : p));
    const d = { parts, style, ...(mats ? { mats } : {}), ...(pieces.length ? { pieces } : {}) };
    const fit = body ? climbFit(spaceStats(d), body) : null;
    return { id, parts, ...(mats ? { mats } : {}), ...(pieces.length ? { pieces } : {}), why, issues: designIssues(state, st, 'space', style, parts, mats, undefined, pieces.length ? pieces : undefined), score: 1000, unfit: fit?.why ?? null };
  };
  const probe = (id: Sized, why: string, drive: string, extra: string[], protect?: string): SpaceTemplate => {
    const list = TANKS[style][id];
    const has = (k: number, x: string) => list[k]!.includes(x);
    // A stage lifts by itself: what stays is the small engine of space, and the hull that bears a large stage.
    const hull = (k: number) => (id === 'sp_miner' ? (k > 0 ? f.truss : f.frame) : has(k, f.stageL) ? f.truss : id === 'sp_return' || id === 'sp_cargo' ? f.sealed : f.frame);
    const at = (k: number) => make(id, why, { hull: hull(k), drive: has(k, f.stage) || has(k, f.stageL) ? f.kick : drive, power: id === 'sp_miner' ? store : sun, tank: list[k]![0]!, sensor: f.eye, ...(protect ? { protect } : {}), ...(id === 'sp_miner' ? brief : life) }, [extra[0]!, ...list[k]!.slice(1).filter((x) => x !== LIGHT && x !== ONE_CHUTE), ...extra.slice(1, has(k, ONE_CHUTE) ? -1 : undefined)].filter(Boolean), has(k, LIGHT) ? { hull: 'composite', tank: 'composite' } : undefined);
    if (sizes[id] !== undefined) return at(Math.min(list.length - 1, sizes[id]!));
    const first = FIRST[style][id] ?? 0;
    const row = list.map((_, k) => (first + k) % list.length);
    for (const k of row) {
      const t = at(k);
      if (!t.unfit) return t;
    }
    return at(first);
  };
  // Who has water of its own comes home to the water: the floats bear dry ground as well.
  const own = body?.sectors.filter((q) => q.owner === st.id) ?? [];
  const feet = body && own.some((q) => isOcean(body, q)) ? f.floats : f.legs;
  /** KOLONİ-1: one-way ships of settlers and goods, by the tanks and by whether there is air to come down through. */
  const ferry = (id: Extract<Sized, 'sp_settle' | 'sp_outpost' | 'sp_supply'>, why: string, extra: readonly string[], aboard: VehicleParts = {}): SpaceTemplate => {
    const list = TANKS[style][id]!;
    const at = (k: number) => {
      const tanks = list[k]!.filter((x) => x !== AIR && x !== HEAVY && x !== FAR && x !== LIGHT);
      const falls = list[k]!.includes(AIR);
      const big = id === 'sp_settle' || list[k]!.includes(HEAVY);
      return make(id, why, { hull: big ? f.ark : f.truss, drive: f.kick, power: list[k]!.includes(FAR) ? f.array : sun, tank: tanks[0]!, sensor: f.eye, ...(falls ? { protect: known(f.shield) } : {}), ...life, ...aboard }, [falls ? feet : f.legs, big ? f.stageH : f.stageL, ...extra, ...tanks.slice(1), ...(falls ? [f.chute, f.chute] : [])], list[k]!.includes(LIGHT) ? { hull: 'composite', tank: 'composite' } : undefined);
    };
    return at(Math.min(list.length - 1, sizes[id] ?? 0));
  };
  const air = (body?.atmosphereKm ?? 0) > 0;
  // Whoever knows how reads the ground from orbit before choosing where to stay.
  const eye = hasTech(st, 'C_ASTEROID') ? [f.scan] : [];
  const bio = style === 'biological';
  return [
    probe('sp_orbit', 'ucuz insansız sonda: yörüngeye çıkar, bakar, haritalar; ayağı yoktur, inmez ve geri getirilmez', f.small, []),
    probe('sp_land', bio ? 'ayaklı insansız sonda: kalkış karnı yörüngede kopar, hafif gövde bir uyduya iner; tek yönlüdür' : 'ayaklı insansız sonda: bir uyduya gidip inecek itkisi kalır; tek yönlüdür', bio ? f.kick : f.small, [f.legs]),
    probe('sp_return', 'gidip dönen büyük insansız gemi: hafif kompozit gövde, büyük motor veya kalkış kademesi; bir uydunun yörüngesinden geri döner, küçük uydulara inip dönebilir', known(f.big), [f.legs]),
    // ASTEROİT-1: sp_return comes back to an orbit only. This one comes down on own ground by shield and veil, and what lifts it stays in orbit: no composite, no high alloy.
    ...(air ? [probe('sp_home', 'gidip eve inen insansız gemi: kalkış kademesi yörüngede kopar; bir uydunun yörüngesine gider, döner, ısı kalkanı ve paraşütle kendi karonuza iner', f.kick, [feet, f.chute, f.chute], known(f.shield))] : []),
    probe('sp_cargo', 'yük bölmeli aktarma aracı: boş çıkar veya yükle yakın yörüngeye taşır', known(f.big), [f.legs, f.bay]),
    make('sp_scan', 'asteroit tarama sondası: kalkış kademesi yörüngede kopar; küçük gövdeye tutunur, zemini yerinde okur, komşu karolara sıçrar; tek yönlüdür', { hull: f.frame, drive: f.kick, power: store, tank: f.tankS, sensor: f.eye, ...brief }, [f.stage, f.anchor, f.scan]),
    probe('sp_miner', `insansız hafif madenci: asteroide tutunur, kazar, ${air ? 'yükle geri gelip ısı kalkanı ve paraşütle kendi karonuza iner' : 'yükle yörüngeye döner'}; kalkış kademesi her seferde yenilenir`, f.kick, [feet, f.bay, f.anchor, f.drill, f.scan, f.chute, f.chute], known(f.shield)),
    make('sp_lander', `iki kişilik iniş aracı: kabin, ayaklar${air ? ', ısı kalkanı ve paraşüt' : ''}`, { hull: f.sealed, drive: known(f.big), power: sun, tank: f.tankL, sensor: f.eye, protect: known(f.shield), life: f.cabin }, [f.legs, f.tankL, f.chute, sun]),
    make('sp_capsule', 'küçük kapsül: yerden kendisi kalkamaz, kapsül rampası, mancınık veya elektromanyetik fırlatıcı atar; motoru yalnız yörüngeyi tamamlar', { hull: f.tough, drive: f.kick, power: sun, tank: f.tankS, sensor: f.eye, ...brief }, []),
    ferry('sp_settle', 'yerleşim gemisi: sekiz yolcu, kapalı habitat kiti ve yük bölmesi; ağır kalkış kademesi yörüngede kopar; tek yönlüdür, kiti inince kurulur', [f.homeKit, f.bay, ...eye], { life: f.berth }),
    ferry('sp_outpost', 'insansız karakol gemisi: kıskaçla tutunur veya ayaklarıyla iner, otonom maden kitini kurar; tek yönlüdür', [f.anchor, f.postKit, f.bay, ...eye]),
    ferry('sp_supply', 'ikmal gemisi: iki yük bölmesiyle koloniye malzeme ve kumanya indirir', [f.bay, f.bay]),
    { ...make('sp_probe', 'ayaklı ilk sonda', { hull: f.frame, drive: f.small, power: sun, tank: f.tankL, sensor: f.eye, ...life }, [f.legs]), retired: true },
  ];
}
/** Whether the main power module makes electricity by itself. */
export const makesPower = (s: Pick<SpaceStats, 'sunW' | 'coreW'>): boolean => s.sunW > 0 || s.coreW > 0;
/** Days the battery alone lasts, asleep at the end. */
export const batteryDays = (s: Pick<SpaceStats, 'capWh' | 'useW'>): number => (s.capWh * (1 - SAFE_SHARE)) / s.useW / 24 + (3 * s.capWh * SAFE_SHARE) / s.useW / 24;
export const mainMount = mainPiece;
