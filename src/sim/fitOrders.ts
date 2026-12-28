/**
 * BİLİM-1 (DEC-0117): ordering equipment and rebuilding a laboratory. The same path as every other work order: preview,
 * validation and application read one plan, the bill is set aside in the stores, a crew works, the part does its work once
 * it stands. Nothing is fitted by a finished technology alone.
 */
import { razing } from './complexes';
import { addMat, basicShort, buildCostV2, BUILD_WORK, canonicalMats, depotCheck, estimate, has, lowMark, missing, placeOrder, storageCap, type Preview } from './economy';
import { colonyFlows, type ColonyFlows } from './life';
import { findComplex } from './macro';
import { findBody } from './orbit';
import { buildingLock, LAB_POOL, LAB_TYPES, TECH, wantsPool } from './research';
import { colonyRate, deepFitted, FIT, fitKnown, FITS, hasFit, parks, type FitDef } from './fits';
import { scaledCost, speciesEffects, type SpeciesDesign } from './species';
import { designOf } from './speciesRules';
import { handOf } from './stores';
import type { BuildingType, Colony, FitId, GameState, Id, Material, MaterialMap, PoliticalState, Sector } from './types';

/** Cost of an equipment for one module (or `units` underground plants). */
export function fitCost(d: SpeciesDesign, f: FitDef, units: number): MaterialMap {
  const p = speciesEffects(d).buildCost;
  const out: MaterialMap = {};
  for (const [m, v] of Object.entries(f.cost) as [Material, number][]) addMat(out, m, scaledCost(f.flat ? v : v * units, p));
  return canonicalMats(out);
}
export const fitWork = (f: FitDef, units: number): number => (f.flat ? f.work : f.work * units);

export interface FitTarget {
  sector: number;
  complex: Id | null;
  module: Id | null;
  building: BuildingType;
  units: number;
  cost: MaterialMap;
  work: number;
}
export interface FitPlan {
  ok: boolean;
  reason: string | null;
  fit: FitId;
  targets: FitTarget[];
  /** Modules (or underground plants) that already carry it, and all that could. */
  have: number;
  all: number;
  cost: MaterialMap;
  work: number;
  crew: number;
  hours: number | null;
}
/** Which plants: one module, a whole complex, the underground of a tile (complex null), or the whole colony (sector null). */
export interface FitWhere {
  sector: number | null;
  complex?: Id | null;
  module?: Id | null;
}
/** Orders one command places at most (a colony-wide wish is repeated as material comes in). */
export const FIT_ORDERS_MAX = 12;

const busy = (col: Pick<Colony, 'orders'>, m: Id, f: FitId): boolean => col.orders.some((o) => o.module === m && (o.kind !== 'fit' || o.fit === f));
const busyDeep = (col: Pick<Colony, 'orders'>, sec: number, f: FitId): boolean => col.orders.some((o) => o.kind === 'fit' && o.layer === 'underground' && o.sector === sec && o.fit === f);

export function planFit(state: GameState, stId: Id, bodyId: Id, where: FitWhere, id: FitId, opts: { f?: ColonyFlows } = {}): FitPlan {
  const out: FitPlan = { ok: false, reason: null, fit: id, targets: [], have: 0, all: 0, cost: {}, work: 0, crew: 0, hours: null };
  const fail = (r: string) => ((out.reason = r), out);
  const st = state.states.find((s) => s.id === stId);
  const body = findBody(state, bodyId);
  const col = st?.life?.colonies.find((c) => c.bodyId === bodyId);
  const f = FIT.get(id);
  if (!st || !body || !col) return fail('bu gövdede koloniniz yok');
  if (!f) return fail('bilinmeyen donanım');
  if (where.sector !== null && body.sectors[where.sector]?.owner !== stId) return fail(`sektör ${String(where.sector)} sizin değil`);
  if (!fitKnown(st, f)) return fail(`araştırma gerekli: ${TECH.get(f.tech)!.name}`);
  const d = designOf(state, stId);
  let hurt = false;
  let waits = false;
  const deep = where.complex === null || where.sector === null;
  const top = where.complex !== null;
  for (const sec of where.sector === null ? body.sectors : [body.sectors[where.sector]!]) {
    if (sec.owner !== stId) continue;
    const bad = sec.damage > 500;
    if (top)
      for (const c of sec.macro ?? []) {
        if (where.complex !== undefined && c.id !== where.complex) continue;
        for (const m of c.modules) {
          if (!f.types.includes(m.type) || (where.module !== undefined && where.module !== null && m.id !== where.module)) continue;
          out.all++;
          if (hasFit(m, id)) out.have++;
          else if (bad) hurt = true;
          else if (busy(col, m.id, id) || razing(col, c.id)) waits = true;
          else out.targets.push({ sector: sec.index, complex: c.id, module: m.id, building: m.type, units: m.units, cost: fitCost(d, f, m.units), work: fitWork(f, m.units) });
        }
      }
    if (deep && !f.flat)
      for (const t of f.types) {
        const n = sec.undergroundBuildings[t] ?? 0;
        if (!n) continue;
        const has0 = deepFitted(sec, t, id);
        out.all += n;
        out.have += has0;
        if (n <= has0) continue;
        if (bad) hurt = true;
        else if (busyDeep(col, sec.index, id)) waits = true;
        else out.targets.push({ sector: sec.index, complex: null, module: null, building: t, units: n - has0, cost: fitCost(d, f, n - has0), work: fitWork(f, n - has0) });
      }
  }
  if (!out.all) return fail(`${f.name}: burada takılacak yapı yok`);
  if (!out.targets.length) return fail(waits ? `${f.name}: bu yapıda zaten iş var` : hurt ? 'sektör ağır hasarlı: önce onarım' : `${f.name} zaten takılı`);
  // As many as the stores can pay, in tile order; a single module says what is missing.
  const left: MaterialMap = { ...col.stock };
  const pay: FitTarget[] = [];
  let far: string | null = null;
  for (const t of out.targets) {
    if (pay.length >= FIT_ORDERS_MAX) break;
    const block = depotCheck(state, body, stId, t.sector, null, { hours: null } as Preview);
    if (block) {
      far = block;
      continue;
    }
    if (!has(left, t.cost)) continue;
    for (const [m, v] of Object.entries(t.cost) as [Material, number][]) left[m] = (left[m] ?? 0) - v;
    pay.push(t);
  }
  const list = pay.length ? pay : [out.targets[0]!];
  for (const t of list) {
    for (const [m, v] of Object.entries(t.cost) as [Material, number][]) addMat(out.cost, m, v);
    out.work += t.work;
  }
  out.cost = canonicalMats(out.cost);
  out.targets = list;
  const e = estimate(col, opts.f ?? colonyFlows(state, st, col), Math.max(...list.map((t) => t.work)), state.tick);
  out.crew = e.crew;
  out.hours = e.hours;
  if (!pay.length) return fail(far ?? `malzeme yetersiz: ${missing(col.stock, out.cost)}`);
  out.ok = true;
  return out;
}
export function applyFit(state: GameState, col: Colony, p: FitPlan, zone: Id | null = null): void {
  for (const t of p.targets)
    placeOrder(state, col, { kind: 'fit', sector: t.sector, layer: t.complex === null ? 'underground' : 'surface', building: t.building, work: t.work, cost: t.cost, zone, units: t.units, fit: p.fit, ...(t.complex === null ? {} : { complex: t.complex, module: t.module! }) });
}

// ------------------------------------------------------------- another science

/** Rebuilding a laboratory for another science in place: share (permille) of a new one's price and work. */
export const ROLE_COST = 600;
export const ROLE_WORK = 500;
export interface RolePlan {
  ok: boolean;
  reason: string | null;
  from: BuildingType;
  to: BuildingType;
  units: number;
  /** Equipment that does not fit the new science (half its material comes back). */
  lost: FitId[];
  cost: MaterialMap;
  work: number;
  crew: number;
  hours: number | null;
}
export function planRole(state: GameState, stId: Id, bodyId: Id, sector: number, complex: Id, module: Id, to: BuildingType, opts: { f?: ColonyFlows } = {}): RolePlan {
  const out: RolePlan = { ok: false, reason: null, from: to, to, units: 0, lost: [], cost: {}, work: 0, crew: 0, hours: null };
  const fail = (r: string) => ((out.reason = r), out);
  const st = state.states.find((s) => s.id === stId);
  const body = findBody(state, bodyId);
  const sec = body?.sectors[sector];
  const col = st?.life?.colonies.find((c) => c.bodyId === bodyId);
  if (!st || !body || !sec || !col) return fail('bu gövdede koloniniz yok');
  if (sec.owner !== stId) return fail(`sektör ${sector} sizin değil`);
  if (sec.damage > 500) return fail('sektör ağır hasarlı: önce onarım');
  const m = findComplex(sec, complex)?.modules.find((q) => q.id === module);
  if (!m) return fail('modül bulunamadı');
  if (!LAB_TYPES.includes(m.type) || !LAB_TYPES.includes(to)) return fail('yalnız laboratuvar ve gözlemevi başka bilime çevrilebilir');
  if (m.type === to) return fail('modül zaten bu bilimde');
  const lock = buildingLock(st, to);
  if (lock) return fail(lock);
  if (col.orders.some((o) => o.module === m.id) || razing(col, complex)) return fail('bu modülde zaten iş var');
  if (m.type === 'biolab' && col.vehicleOrders?.some((o) => o.sector === sector)) return fail('biyolaboratuvarda araç yetişiyor');
  out.from = m.type;
  out.units = m.units;
  out.lost = (m.fits ?? []).filter((x) => !FIT.get(x)!.types.includes(to));
  for (const [k, v] of Object.entries(buildCostV2(designOf(state, stId), to)) as [Material, number][]) addMat(out.cost, k, Math.ceil((v * m.units * ROLE_COST) / 1000));
  out.cost = canonicalMats(out.cost);
  out.work = Math.ceil((BUILD_WORK[to] * m.units * ROLE_WORK) / 1000);
  const e = estimate(col, opts.f ?? colonyFlows(state, st, col), out.work, state.tick);
  out.crew = e.crew;
  out.hours = e.hours;
  const far = depotCheck(state, body, stId, sector, null, { hours: null } as Preview);
  if (far) return fail(far);
  if (!has(col.stock, out.cost)) return fail(`malzeme yetersiz: ${missing(col.stock, out.cost)}`);
  out.ok = true;
  return out;
}
export function applyRole(state: GameState, col: Colony, sector: number, complex: Id, module: Id, p: RolePlan): void {
  placeOrder(state, col, { kind: 'role', sector, layer: 'surface', building: p.to, work: p.work, cost: p.cost, zone: null, complex, module, units: p.units });
}

// ------------------------------------------------------------------ automation

/** Material left in the stores after an automatic fitting, as a multiple of its bill. */
const SPARE = 2;
export interface FitSuggestion {
  fit: FitId;
  where: FitWhere;
  why: string;
}
/**
 * What the colony's automation fits next: the equipment for its tightest bottleneck, one order at a time, only from what
 * the stores can spare. `tiles`: the land it may touch. AI states and full-automation zones ask the same question.
 */
export function suggestFit(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, tiles: ReadonlySet<number>): FitSuggestion | null {
  if (!st.research) return null;
  const running = col.orders.filter((o) => o.kind === 'fit' || o.kind === 'role').length;
  if (running >= 1 + Math.min(3, Math.floor((col.scale ?? 1000) / 2000)) || col.orders.filter((o) => o.after === undefined).length >= f.orderCap) return null;
  // Basic needs come first: no equipment while food, liquid or a basic raw material is short.
  if (f.foodProd < f.foodUse || f.liquidProd < f.liquidUse) return null;
  const body = findBody(state, col.bodyId)!;
  const raw = basicShort(col, col.stock as Record<string, number>);
  const dark = !!col.powerAlert || (col.powerAlertOff !== undefined && state.tick - col.powerAlertOff < 2880);
  const full = total(col.stock) * 100 >= storageCap(body, st.id) * 70;
  const rs = st.research;
  const lab = (t: BuildingType) => wantsPool(rs, LAB_POOL[t]!) && rs.projects.length > 0;
  const land = body.sectors.filter((s) => s.owner === st.id);
  const need = (x: FitDef): [number, string] => {
    switch (x.use) {
      case 'solar':
      case 'battery':
        return dark ? [90, 'enerji açığı'] : [35, 'enerji payı'];
      case 'mine':
      case 'collect':
        return raw ? [85, 'ham madde açığı'] : [40, 'çıkarım'];
      case 'storage':
        return full ? [80, 'depo dolmak üzere'] : [0, ''];
      case 'farm':
      case 'wild':
        return f.foodProd * 100 < f.foodUse * 115 ? [75, 'besin payı az'] : [10, 'besin payı'];
      case 'pump':
        return f.liquidProd * 100 < f.liquidUse * 115 ? [75, 'yaşam sıvısı payı az'] : [8, 'yaşam sıvısı payı'];
      case 'separate':
        return [60, 'yan ürün kazanımı'];
      case 'refine':
        return [col.need ? 70 : 45, 'işleme hızı'];
      case 'landBuild':
      case 'seaBuild':
        return col.orders.length >= 2 ? [50, 'şantiye kuyruğu'] : [20, 'şantiye hızı'];
      case 'science':
        return x.types.some(lab) ? [55, 'araştırma verisi'] : [5, 'araştırma verisi'];
      case 'survey':
        return [30, 'saha analizi'];
      case 'landSight':
      case 'seaSight':
        return [30, 'keşif menzili'];
      case 'launch':
        // Never by itself: what goes to space, and how, is the player's plan.
        return [0, ''];
      case 'detect':
        return [25, 'gök taraması'];
      case 'sky':
        // One element of an array alone resolves nothing: two tiles with an observatory are needed.
        if (x.id === 'array' && land.filter((s) => (s.buildings.observatory ?? 0) > 0).length < 2) return [0, ''];
        return [x.id === 'telescope' ? 32 : 24, 'gözlem menzili'];
    }
  };
  const list = FITS.filter((x) => fitKnown(st, x))
    .map((x) => ({ x, n: need(x) }))
    .filter(({ n }) => n[0] > 0)
    .sort((a, b) => b.n[0] - a.n[0]);
  for (const { x, n } of list) {
    // One bench hands out the gear; machine parks as the sites need them.
    if (x.scope === 'state' && state.bodies.some((b) => parks(b.sectors, st.id, x.use))) continue;
    if (x.scope === 'colony' && (parks(land, st.id, x.use) && colonyRate(land, st.id, x.use, x.use === 'wild' ? 1 : Math.max(1, Math.min(f.orderCap, col.orders.length))) >= 1000 + x.gain)) continue;
    if (x.use === 'landBuild' && !land.some((s) => s.elevationM >= body.seaLevelM)) continue;
    if (x.use === 'seaBuild' && !land.some((s) => s.elevationM < body.seaLevelM)) continue;
    const t = firstBare(col, land, tiles, x);
    if (!t) continue;
    const cost = fitCost(designOf(state, st.id), x, t.units);
    if ((Object.entries(cost) as [Material, number][]).some(([m, v]) => handOf(col, m) < v * SPARE + (x.use === 'separate' ? 0 : Math.floor(lowMark(col, m) / 2)))) continue;
    if (x.scope !== 'plant' && col.orders.some((o) => o.kind === 'fit' && o.fit === x.id)) continue;
    const where: FitWhere = { sector: t.sector, complex: t.complex, ...(t.module !== null ? { module: t.module } : {}) };
    if (planFit(state, st.id, col.bodyId, where, x.id, { f }).ok) return { fit: x.id, where, why: n[1] };
  }
  return null;
}
const total = (m: MaterialMap): number => Object.values(m).reduce((a, v) => a + (v ?? 0), 0);
function firstBare(col: Colony, land: readonly Sector[], tiles: ReadonlySet<number>, x: FitDef): { sector: number; complex: Id | null; module: Id | null; units: number } | null {
  for (const s of land) {
    if (!tiles.has(s.index) || s.damage > 500) continue;
    for (const c of s.macro ?? []) for (const m of c.modules) if (!m.off && x.types.includes(m.type) && !hasFit(m, x.id) && !busy(col, m.id, x.id)) return { sector: s.index, complex: c.id, module: m.id, units: m.units };
    if (!x.flat && !busyDeep(col, s.index, x.id))
      for (const t of x.types) {
        const n = (s.undergroundBuildings[t] ?? 0) - deepFitted(s, t, x.id);
        if (n > 0) return { sector: s.index, complex: null, module: null, units: n };
      }
  }
  return null;
}
