/**
 * KOMPLEKS-1: the one plan / validate / apply path of complexes (DEC-0060).
 *
 * The player's tile panel, the old single-building command, ready plans, zones
 * and AI states all go through the plans below: a plan checks authority, slots,
 * module places, habitat, research, depot range, grid and materials, prices the
 * whole group, and `applyPlan` queues exactly that (materials reserved at once,
 * slots reserved by the complex record itself, so a second order in the same
 * tick finds them taken).
 */
import { workOf } from './processes';
import { collectorBlock } from './collect';
import { addMat, buildCostV2, BUILD_WORK, canonicalMats, criticalLoss, DEMOLISH_WORK_PERMILLE, depotCheck, effectText, estimate, gridPlanFor, has, isPowerConsumer, powerUseOf, missing, placeOrder, POWER_KW, queueGridPlan, SCRAP_PERMILLE, type GridAccess, type GridPlan, type Preview } from './economy';
import { isOcean } from './coords';
import { barrenReach } from './mining';
import { BUILDING_JOBS, canRanch, colonyFlows, type ColonyFlows } from './life';
import { capacityOf, complexLabel, FAMILY, familyOf, findComplex, footBlock, footOf, freeModules, growFoot, HULL_COST, HULL_WORK, MACRO_SLOTS, MODULE_UNITS, MODULES_PER_SLOT, newComplex, pendingModules, project, roomyFoot, TOGGLE_TYPES, unitsOf, widthLock, WIDTH_LABEL, WIDTH_TECH, macroSlots } from './macro';
import { FIT } from './fits';
import { fitCost, fitWork } from './fitOrders';
import { findBody } from './orbit';
import { worldBlock } from './camps';
import { buildingLock, canCrossBuild } from './research';
import { scaledCost, speciesEffects, type SpeciesDesign } from './species';
import { canBuildIn, designOf } from './speciesRules';
import { siteArt } from './sites';
import type { Body, BuildingMap, BuildingType, Colony, ComplexFamily, GameState, Id, MacroComplex, MacroModule, Material, MaterialMap, ModuleTier, PoliticalState, PowerUse, Sector, WorkOrder } from './types';

/** Modules asked for in one order group. */
export interface ModulePick {
  type: BuildingType;
  tier?: ModuleTier;
  n: number;
}
export interface PlannedModule {
  type: BuildingType;
  tier: ModuleTier;
  units: number;
  cost: MaterialMap;
  work: number;
  effect: string;
}
export type ComplexOp = 'found' | 'module' | 'grow' | 'raise';
export interface ComplexPlan {
  ok: boolean;
  reason: string | null;
  op: ComplexOp;
  bodyId: Id;
  sector: number;
  /** Existing complex the plan works on (null: a new one). */
  complex: Id | null;
  /** 'raise': the module that is filled up. */
  module?: Id;
  family: ComplexFamily;
  /** Macro footprint the complex has once the plan is finished. */
  foot: [number, number] | null;
  hull: { cost: MaterialMap; work: number } | null;
  modules: PlannedModule[];
  /** Everything together, without the grid link. */
  cost: MaterialMap;
  work: number;
  hours: number | null;
  crew: number;
  powerKw: number;
  jobs: number;
  /** Module places of the complex after the plan [taken, capacity]. */
  places: [number, number];
  label: string;
  depot?: Preview['depot'];
  grid?: GridAccess;
  gridPlan?: GridPlan;
}
export interface PlanOpts {
  /** Colony flows of this hour, when the caller already has them. */
  f?: ColonyFlows;
}

const scale = (d: SpeciesDesign, m: MaterialMap): MaterialMap => {
  const p = speciesEffects(d).buildCost;
  return Object.fromEntries((Object.entries(m) as [Material, number][]).map(([k, v]) => [k, p === 1000 ? v : scaledCost(v, p)])) as MaterialMap;
};
const times = (m: MaterialMap, k: number): MaterialMap => Object.fromEntries((Object.entries(m) as [Material, number][]).map(([x, v]) => [x, v * k])) as MaterialMap;
/** Cost and work of the hull slots `from`+1 … `to` of a complex. */
export function hullOf(d: SpeciesDesign, from: number, to: number): { cost: MaterialMap; work: number } {
  const cost: MaterialMap = {};
  let work = 0;
  for (let k = from; k < to; k++) {
    for (const [m, v] of Object.entries(scale(d, HULL_COST[k]!)) as [Material, number][]) addMat(cost, m, v);
    work += HULL_WORK[k]!;
  }
  return { cost: canonicalMats(cost), work };
}
const moduleCost = (d: SpeciesDesign, t: BuildingType, units: number) => times(buildCostV2(d, t), units);

/** Why the state's species cannot build in this sector at all (null: it can). */
export function habitatBlock(st: PoliticalState, d: SpeciesDesign, body: Body, sec: Sector): string | null {
  if (!canBuildIn(d, body, sec) && !(body.surfaceKind === 'rocky' && canCrossBuild(st, isOcean(body, sec) ? 'liquid' : 'land'))) return `sektör ${sec.index}: türünüzün yaşam alanı dışında (${isOcean(body, sec) ? 'sıvı; araştırma: Sucul yaşam desteği' : 'kara; araştırma: Kara yaşam desteği'})`;
  return null;
}
/** Why a function cannot stand in this sector for this state (independent of place and stock); null: it can. */
export function functionBlock(st: PoliticalState, d: SpeciesDesign, body: Body, sec: Sector, t: BuildingType): string | null {
  const home = habitatBlock(st, d, body, sec);
  if (home) return home;
  const world = worldBlock(d, body, t);
  if (world) return world;
  if (t === 'solar' && !(body.climate && body.climate.fluxPermille > 0)) return 'yıldız ışığı yok: güneş toplayıcı çalışmaz';
  const lock = buildingLock(st, t);
  if (lock) return lock;
  if (t === 'ranch' && !canRanch(d)) return 'kapalı yetiştirme yalnız etçil/hepçil türler için (otçul ve ototroflar tarla/bahçe kullanır)';
  return null;
}

interface Ctx {
  st: PoliticalState;
  body: Body;
  sec: Sector;
  col: Colony;
  d: SpeciesDesign;
}
/** Common authority checks: a real colony, the state's own, undestroyed sector. */
function context(state: GameState, stId: Id, bodyId: Id, sector: number): Ctx | string {
  const st = state.states.find((s) => s.id === stId);
  const body = findBody(state, bodyId);
  const sec = body?.sectors[sector];
  const col = st?.life?.colonies.find((c) => c.bodyId === bodyId);
  if (!st?.life) return 'kompleksler yalnız tür kipinde';
  if (!body || !sec || !col) return 'bu gövdede koloniniz yok';
  if (sec.owner !== stId) return `sektör ${sector} sizin değil`;
  if (sec.damage > 500) return `sektör ${sector} ağır hasarlı (‰${sec.damage}): önce onarım`;
  return { st, body, sec, col, d: designOf(state, stId) };
}
/** Whether a running order takes the whole complex down. */
export const razing = (col: Pick<Colony, 'orders'>, id: Id): boolean => col.orders.some((o) => o.kind === 'demolish' && o.complex === id && o.building === null);

const blank = (op: ComplexOp, bodyId: Id, sector: number, family: ComplexFamily): ComplexPlan => ({ ok: false, reason: null, op, bodyId, sector, complex: null, family, foot: null, hull: null, modules: [], cost: {}, work: 0, hours: null, crew: 0, powerKw: 0, jobs: 0, places: [0, 0], label: '' });

/** Expand picks into modules with cost, work, jobs and power; the reason a pick is not allowed. */
function addPicks(state: GameState, c: Ctx, out: ComplexPlan, picks: readonly ModulePick[]): string | null {
  for (const p of picks) {
    if (!FAMILY[out.family].members.includes(p.type)) return `${FAMILY[out.family].label} kompleksi bu modülü almaz (${p.type})`;
    const tier = p.tier ?? 's';
    if (tier === 'l' && MODULE_UNITS[p.type].l === undefined) return `bu modülün geniş boyu yok (${p.type})`;
    const why = functionBlock(c.st, c.d, c.body, c.sec, p.type);
    if (why) return why;
    const thin = p.type === 'collector' ? collectorBlock(c.body, c.sec, p.n - 1 + c.col.orders.filter((o) => o.kind === 'build' && o.building === 'collector' && o.sector === c.sec.index).length) : null;
    if (thin) return thin;
    const barren = p.type === 'mine' ? barrenReach(state, c.st, c.body, c.sec.index) : null;
    if (barren) return barren;
    const units = unitsOf(p.type, tier);
    for (let k = 0; k < p.n; k++) out.modules.push({ type: p.type, tier, units, cost: moduleCost(c.d, p.type, units), work: BUILD_WORK[p.type] * units, effect: effectText(state, c.st, c.body, c.sec, p.type) });
  }
  return null;
}
/** Totals, depot range, grid access and stock (the last checks of every plan). */
function finish(state: GameState, c: Ctx, out: ComplexPlan, opts: PlanOpts): ComplexPlan {
  const cost: MaterialMap = {};
  const all = [...(out.hull ? [out.hull] : []), ...out.modules];
  for (const x of all) {
    out.work += x.work;
    for (const [m, v] of Object.entries(x.cost) as [Material, number][]) addMat(cost, m, v);
  }
  out.cost = canonicalMats(cost);
  out.work = Math.ceil((out.work * workOf(c.col, out.cost)) / 1000);
  for (const m of out.modules) {
    out.jobs += BUILDING_JOBS[m.type][1] * m.units;
    const use: PowerUse | null = isPowerConsumer(m.type) ? powerUseOf(m.type) : null;
    if (use) out.powerKw += POWER_KW[use] * m.units;
  }
  const e = estimate(c.col, opts.f ?? colonyFlows(state, c.st, c.col), out.work, state.tick);
  out.crew = e.crew;
  out.hours = e.hours;
  const dep: Pick<Preview, 'hours' | 'depot'> = { hours: out.hours };
  const far = depotCheck(state, c.body, c.st.id, c.sec.index, out.modules.some((m) => m.type === 'storage') ? 'storage' : null, dep as Preview);
  if (dep.depot) out.depot = dep.depot;
  out.hours = dep.hours;
  const fail = (r: string) => ((out.reason = r), out);
  if (far) return fail(far);
  const total = { ...out.cost };
  let line = '';
  if (out.modules.some((m) => isPowerConsumer(m.type))) {
    const g = gridPlanFor(state, c.st, c.col, c.body, c.sec.index);
    out.grid = g.access;
    if (g.reason) return fail(g.reason);
    if (g.plan) {
      out.gridPlan = g.plan;
      for (const [m, v] of Object.entries(g.plan.cost) as [Material, number][]) addMat(total, m, v);
      line = ' (şebeke hattı dahil)';
    }
  }
  if (!has(c.col.stock, total)) return fail(`malzeme yetersiz${line}: ${missing(c.col.stock, total)}`);
  out.ok = true;
  return out;
}

/** Found a complex of `width` adjacent slots with its first modules. Slot null: the first place that fits. */
export function planFound(state: GameState, stId: Id, bodyId: Id, sector: number, slot: number | null, width: number, picks: readonly ModulePick[], family?: ComplexFamily, opts: PlanOpts = {}): ComplexPlan {
  const fam = family ?? familyOf(picks[0]?.type ?? 'storage');
  const out = blank('found', bodyId, sector, fam);
  const fail = (r: string) => ((out.reason = r), out);
  const c = context(state, stId, bodyId, sector);
  if (typeof c === 'string') return fail(c);
  if (width < 1 || width > MACRO_SLOTS) return fail(`kompleks 1–${MACRO_SLOTS} yuva kaplar`);
  out.label = complexLabel({ family: fam, width });
  const n = picks.reduce((a, p) => a + p.n, 0);
  out.places = [n, width * MODULES_PER_SLOT];
  if (n < 1) return fail('kuruluş için en az bir modül seçin');
  const why = addPicks(state, c, out, picks);
  if (why) return fail(why);
  const s = slot ?? roomyFoot(c.body, c.sec, width);
  // Ground nothing can stand on names the ground, not a full tile.
  const ground = s === null ? macroSlots(c.body, c.sec) : [];
  if (s === null && ground.every((q) => !q.usable)) return fail(`burada yapı yeri yok: ${ground[0]!.reason}`);
  if (s === null) return fail(width === 1 ? `sektör dolu: boş uygun yuva yok (${MACRO_SLOTS} yuva)` : `${width} bitişik boş uygun yuva yok`);
  const b = footBlock(c.body, c.sec, s, width);
  if (b) return fail(b);
  out.foot = [s, width];
  if (n > width * MODULES_PER_SLOT) return fail(`modül yeri yetersiz: ${WIDTH_LABEL[width]} kompleks ${width * MODULES_PER_SLOT} modül alır`);
  const lock = widthLock(c.st, width);
  if (lock) return fail(lock);
  out.hull = hullOf(c.d, 0, width);
  return finish(state, c, out, opts);
}

/** Add modules to a standing complex. */
export function planModules(state: GameState, stId: Id, bodyId: Id, sector: number, complex: Id, picks: readonly ModulePick[], opts: PlanOpts = {}): ComplexPlan {
  const out = blank('module', bodyId, sector, 'life');
  const fail = (r: string) => ((out.reason = r), out);
  const c = context(state, stId, bodyId, sector);
  if (typeof c === 'string') return fail(c);
  const x = findComplex(c.sec, complex);
  if (!x) return fail(`kompleks ${complex} bu sektörde yok`);
  out.complex = x.id;
  out.family = x.family;
  out.foot = footOf(x);
  out.label = complexLabel(x);
  const n = picks.reduce((a, p) => a + p.n, 0);
  const taken = x.modules.length + pendingModules(c.col, x.id, false);
  out.places = [taken + n, capacityOf(x)];
  if (n < 1) return fail('en az bir modül seçin');
  const why = addPicks(state, c, out, picks);
  if (why) return fail(why);
  if (x.width === 0) return fail('kompleks gövdesi henüz inşaatta');
  if (razing(c.col, x.id)) return fail('kompleks yıkım sırasında');
  if (x.legacy) return fail(x.modules.length > capacityOf(x) ? `eski (devralınan) kompleks sınırın üstünde: ${x.modules.length}/${capacityOf(x)} modül; büyütün veya azaltın` : 'eski (devralınan) karma kompleks yeni modül almaz: başka tür modülleri söküp yalınlaştırın');
  if (taken + n > capacityOf(x)) return fail(`modül yeri dolu (${taken}/${capacityOf(x)}): kompleksi büyütün veya yeni kompleks kurun`);
  return finish(state, c, out, opts);
}

/** Enlarge a complex by one adjacent slot, optionally with modules that wait for the new hull. */
export function planGrow(state: GameState, stId: Id, bodyId: Id, sector: number, complex: Id, picks: readonly ModulePick[] = [], opts: PlanOpts = {}): ComplexPlan {
  const out = blank('grow', bodyId, sector, 'life');
  const fail = (r: string) => ((out.reason = r), out);
  const c = context(state, stId, bodyId, sector);
  if (typeof c === 'string') return fail(c);
  const x = findComplex(c.sec, complex);
  if (!x) return fail(`kompleks ${complex} bu sektörde yok`);
  out.complex = x.id;
  out.family = x.family;
  out.label = complexLabel({ family: x.family, width: x.width + 1 });
  const n = picks.reduce((a, p) => a + p.n, 0);
  const taken = x.modules.length + pendingModules(c.col, x.id, true);
  out.places = [taken + n, (x.width + 1) * MODULES_PER_SLOT];
  if (x.width === 0) return fail('kompleks gövdesi henüz inşaatta');
  if (razing(c.col, x.id)) return fail('kompleks yıkım sırasında');
  const why = habitatBlock(c.st, c.d, c.body, c.sec) ?? addPicks(state, c, out, picks);
  if (why) return fail(why);
  const g = growFoot(c.body, c.sec, x);
  if ('reason' in g) return fail(g.reason);
  out.foot = g.foot;
  const lock = widthLock(c.st, x.width + 1);
  if (lock) return fail(lock);
  if (n && taken + n > (x.width + 1) * MODULES_PER_SLOT) return fail(`modül yeri yetersiz: büyüyen kompleks ${(x.width + 1) * MODULES_PER_SLOT} modül alır`);
  out.hull = hullOf(c.d, x.width, x.width + 1);
  return finish(state, c, out, opts);
}

/** Fill an incomplete module up (damage, migrated remainder) or rebuild it to its large size in place. */
export function planRaise(state: GameState, stId: Id, bodyId: Id, sector: number, complex: Id, module: Id, tier?: ModuleTier, opts: PlanOpts = {}): ComplexPlan {
  const out = blank('raise', bodyId, sector, 'life');
  const fail = (r: string) => ((out.reason = r), out);
  const c = context(state, stId, bodyId, sector);
  if (typeof c === 'string') return fail(c);
  const x = findComplex(c.sec, complex);
  const m = x?.modules.find((q) => q.id === module);
  if (!x || !m) return fail('modül bulunamadı');
  out.complex = x.id;
  out.module = m.id;
  out.family = x.family;
  out.foot = footOf(x);
  out.label = complexLabel(x);
  out.places = [x.modules.length + pendingModules(c.col, x.id, false), capacityOf(x)];
  if (c.col.orders.some((o) => o.module === m.id)) return fail('bu modülde zaten iş var');
  if (razing(c.col, x.id)) return fail('kompleks yıkım sırasında');
  const to = tier ?? m.tier;
  if (to === 'l' && MODULE_UNITS[m.type].l === undefined) return fail('bu modülün geniş boyu yok');
  const lack = unitsOf(m.type, to) - m.units;
  if (lack <= 0) return fail('modül zaten tam');
  const why = functionBlock(c.st, c.d, c.body, c.sec, m.type);
  if (why) return fail(why);
  // BİLİM-1: the added units get the equipment the module already carries.
  const own = (m.fits ?? []).map((q) => FIT.get(q)!).filter((q) => !q.flat);
  const cost = moduleCost(c.d, m.type, lack);
  for (const q of own) for (const [k, v] of Object.entries(fitCost(c.d, q, lack)) as [Material, number][]) addMat(cost, k, v);
  out.modules.push({ type: m.type, tier: to, units: lack, cost: canonicalMats(cost), work: BUILD_WORK[m.type] * lack + own.reduce((a, q) => a + fitWork(q, lack), 0), effect: effectText(state, c.st, c.body, c.sec, m.type) });
  return finish(state, c, out, opts);
}

/**
 * Where one more module of a function goes in a sector, in the order of the design standard: a free
 * place in a compatible complex, then enlarging one, then a new complex. With a slot, only there.
 * When nothing works the most telling reason is returned.
 */
export function planAuto(state: GameState, stId: Id, bodyId: Id, sector: number, t: BuildingType, tier: ModuleTier = 's', slot: number | null = null, opts: PlanOpts = {}): ComplexPlan {
  const picks: ModulePick[] = [{ type: t, tier, n: 1 }];
  const c = context(state, stId, bodyId, sector);
  if (typeof c === 'string') return planFound(state, stId, bodyId, sector, slot, 1, picks, undefined, opts);
  const why = functionBlock(c.st, c.d, c.body, c.sec, t);
  if (why) return planFound(state, stId, bodyId, sector, slot, 1, picks, undefined, opts);
  const fits = (c.sec.macro ?? []).filter((x) => FAMILY[x.family].members.includes(t) && !x.legacy && x.width > 0 && !razing(c.col, x.id) && (slot === null || (slot >= footOf(x)[0] && slot < footOf(x)[0] + footOf(x)[1])));
  const room = fits.find((x) => freeModules(c.col, x) > 0);
  if (room) return planModules(state, stId, bodyId, sector, room.id, picks, opts);
  let near: ComplexPlan | null = null;
  for (const x of fits) {
    const g = planGrow(state, stId, bodyId, sector, x.id, picks, opts);
    if (g.ok) return g;
    if (!near && g.foot && g.reason?.startsWith('malzeme')) near = g;
  }
  const f = planFound(state, stId, bodyId, sector, slot, 1, picks, undefined, opts);
  // No slot for a new complex: a compatible one that only lacks material (or research) says why.
  if (!f.ok && !f.foot && fits.length) return near ?? planGrow(state, stId, bodyId, sector, fits[0]!.id, picks, opts);
  return f;
}

/**
 * KOMPLEKS-3: technologies that stand between a full complex and its next slot: a complex of the state's own land has no
 * free place left, the ground beside it is free, only the width is locked. Order: the narrower width first.
 */
export function widthNeed(state: GameState, st: PoliticalState): string[] {
  for (const col of st.life?.colonies ?? []) {
    const body = findBody(state, col.bodyId)!;
    for (const sec of body.sectors) {
      if (sec.owner !== st.id) continue;
      for (const x of sec.macro ?? []) if (x.width > 0 && x.width < MACRO_SLOTS && !x.legacy && freeModules(col, x) === 0 && widthLock(st, x.width + 1) && !('reason' in growFoot(body, sec, x))) return x.width === 1 ? [WIDTH_TECH[2]!] : [WIDTH_TECH[2]!, WIDTH_TECH[3]!];
    }
  }
  return [];
}
/** Queue a valid plan: link pylons, hull, modules. Returns the first order (hull or module). */
export function applyPlan(state: GameState, st: PoliticalState, col: Colony, p: ComplexPlan, zone: Id | null = null): WorkOrder {
  const body = findBody(state, p.bodyId)!;
  const sec = body.sectors[p.sector]!;
  const links = p.gridPlan ? queueGridPlan(state, col, p.gridPlan) : [];
  const x: MacroComplex = p.op === 'found' ? newComplex(state, body, sec, p.family, p.foot!, false, siteArt(state, st.id)) : findComplex(sec, p.complex!)!;
  let hull: WorkOrder | null = null;
  if (p.hull) {
    if (p.op === 'grow') x.want = p.foot!;
    hull = placeOrder(state, col, { kind: 'hull', sector: sec.index, layer: 'surface', building: null, work: p.hull.work, cost: p.hull.cost, zone, complex: x.id });
  }
  const mods = p.modules.map((m) => placeOrder(state, col, { kind: 'build', sector: sec.index, layer: 'surface', building: m.type, work: m.work, cost: m.cost, zone, complex: x.id, units: m.units, tier: m.tier, ...(p.module !== undefined ? { module: p.module } : {}), ...(hull ? { after: hull.id } : {}) }));
  const first = hull ?? mods[0]!;
  for (const l of links) l.gridFor = first.id;
  return first;
}

// ------------------------------------------------------------- demolition

export interface ComplexDemolishPreview {
  ok: boolean;
  reason: string | null;
  label: string;
  members: { module: Id; building: BuildingType; units: number }[];
  scrap: MaterialMap;
  critical: string[];
  work: number;
}
const scrapInto = (map: MaterialMap, cost: MaterialMap) => {
  for (const [m, v] of Object.entries(cost) as [Material, number][]) addMat(map, m, Math.floor((v * SCRAP_PERMILLE) / 1000));
};
/** Scrap of one module (half its materials and those of its equipment, rounded down). */
export function moduleScrap(d: SpeciesDesign, m: Pick<MacroModule, 'type' | 'units' | 'fits'>): MaterialMap {
  const out: MaterialMap = {};
  scrapInto(out, moduleCost(d, m.type, m.units));
  for (const f of m.fits ?? []) scrapInto(out, fitCost(d, FIT.get(f)!, m.units));
  return out;
}
/** Preview of taking a whole complex down, or one of its modules (`module` set). */
export function demolishComplexPreview(state: GameState, stId: Id, bodyId: Id, sector: number, complex: Id, module?: Id): ComplexDemolishPreview {
  const out: ComplexDemolishPreview = { ok: false, reason: null, label: 'Kompleks', members: [], scrap: {}, critical: [], work: 0 };
  const fail = (r: string) => ((out.reason = r), out);
  const st = state.states.find((s) => s.id === stId);
  const body = findBody(state, bodyId);
  const sec = body?.sectors[sector];
  const col = st?.life?.colonies.find((c) => c.bodyId === bodyId);
  if (!st || !body || !sec || !col) return fail('bu gövdede koloniniz yok');
  if (sec.owner !== stId) return fail('sektör sizin değil');
  const x = findComplex(sec, complex);
  if (!x) return fail('kompleks bulunamadı');
  out.label = complexLabel(x);
  if (razing(col, x.id)) return fail('bu kompleks zaten yıkım sırasında');
  const d = designOf(state, stId);
  const list = module === undefined ? x.modules : x.modules.filter((m) => m.id === module);
  if (module !== undefined && !list.length) return fail('modül bulunamadı');
  if (module === undefined && col.orders.some((o) => o.complex === x.id)) return fail('bu komplekste bekleyen iş var: önce iptal edin veya bitmesini bekleyin');
  if (module !== undefined && col.orders.some((o) => o.module === module)) return fail('bu modülde zaten iş var');
  out.members = list.map((m) => ({ module: m.id, building: m.type, units: m.units }));
  const lost: BuildingMap = {};
  let work = 0;
  for (const m of list) {
    if (!m.off) lost[m.type] = (lost[m.type] ?? 0) + m.units;
    work += BUILD_WORK[m.type] * m.units;
    for (const [k, v] of Object.entries(moduleScrap(d, m)) as [Material, number][]) addMat(out.scrap, k, v);
  }
  if (module === undefined) {
    const h = hullOf(d, 0, x.width);
    work += h.work;
    scrapInto(out.scrap, h.cost);
  }
  out.scrap = canonicalMats(out.scrap);
  out.work = Math.max(1, Math.floor((work * DEMOLISH_WORK_PERMILLE) / 1000));
  out.critical = criticalLoss(state, st, col, lost);
  out.ok = true;
  return out;
}
export function applyDemolish(state: GameState, col: Colony, sector: number, complex: Id, p: ComplexDemolishPreview, module?: Id): void {
  const m = module === undefined ? undefined : p.members[0]!;
  placeOrder(state, col, { kind: 'demolish', sector, layer: 'surface', building: m ? m.building : null, work: p.work, cost: {}, zone: null, complex, ...(m ? { module: m.module, units: m.units } : {}) });
}

/** Why a module cannot be switched (null: it can). */
export function toggleBlock(state: GameState, stId: Id, bodyId: Id, sector: number, complex: Id, module: Id, on: boolean): string | null {
  const c = context(state, stId, bodyId, sector);
  if (typeof c === 'string' && !c.includes('ağır hasarlı')) return c;
  const m = findComplex(findBody(state, bodyId)!.sectors[sector]!, complex)?.modules.find((q) => q.id === module);
  if (!m) return 'modül bulunamadı';
  if (!TOGGLE_TYPES.includes(m.type)) return 'konut, yönetim, depo, tank ve batarya kapatılamaz (içeriği kaybolur); yıkım kullanın';
  if (!!m.off === !on) return on ? 'modül zaten açık' : 'modül zaten kapalı';
  return null;
}
export function applyToggle(state: GameState, bodyId: Id, sector: number, complex: Id, module: Id, on: boolean): void {
  const sec = findBody(state, bodyId)!.sectors[sector]!;
  const m = findComplex(sec, complex)!.modules.find((q) => q.id === module)!;
  if (on) delete m.off;
  else m.off = true;
  project(sec);
}

// ---------------------------------------------------------------- ready plans

/** Ready plans: a founding with its modules in one order group (editable in the tile panel). */
export const COMPLEX_TEMPLATES = {
  habitat: { label: 'Yaşam kompleksi', family: 'life', picks: [{ type: 'housing', n: 2 }] },
  campus: { label: 'Bilim kompleksi', family: 'science', picks: [{ type: 'biolab', n: 1 }, { type: 'techlab', n: 1 }, { type: 'observatory', n: 1 }] },
  works: { label: 'Endüstri kompleksi', family: 'industry', picks: [{ type: 'refinery', n: 1 }, { type: 'workshop', n: 1 }] },
  power: { label: 'Batarya parkı', family: 'energy', picks: [{ type: 'battery', n: 5 }] },
  reefHabitat: { label: 'Sualtı yaşam kompleksi', family: 'life', picks: [{ type: 'housing', n: 2 }], medium: 'liquid' },
  reefLab: { label: 'Sualtı araştırma kompleksi', family: 'science', picks: [{ type: 'biolab', n: 2 }, { type: 'techlab', n: 1 }], medium: 'liquid' },
} as const satisfies Record<string, { label: string; family: ComplexFamily; picks: readonly ModulePick[]; medium?: 'liquid' }>;
export type ComplexTemplate = keyof typeof COMPLEX_TEMPLATES;
export const COMPLEX_TEMPLATE_IDS = Object.keys(COMPLEX_TEMPLATES) as ComplexTemplate[];
/** The medium a ready plan is restricted to (undefined: any sector its modules allow). */
export const templateMedium = (t: ComplexTemplate): 'liquid' | undefined => (COMPLEX_TEMPLATES[t] as { medium?: 'liquid' }).medium;
export function planTemplate(state: GameState, stId: Id, bodyId: Id, sector: number, t: ComplexTemplate, slot: number | null): ComplexPlan {
  const p = COMPLEX_TEMPLATES[t];
  const body = findBody(state, bodyId);
  if (templateMedium(t) === 'liquid' && body?.sectors[sector] && !isOcean(body, body.sectors[sector]!)) return { ...blank('found', bodyId, sector, p.family), label: p.label, reason: 'sualtı kompleksi yalnız sıvı sektörüne (deniz tabanı) kurulur' };
  return planFound(state, stId, bodyId, sector, slot, 1, p.picks, p.family);
}
