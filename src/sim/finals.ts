/**
 * ENDÜSTRİ-2.1 (DEC-0093): final orders. The player names the end product once; what it is made of follows from it.
 *
 * - An order is a wish, not a stock: nothing is set aside while parts are still missing. When a whole unit can be paid,
 *   its materials move into the production queue in one step (the same `vehicleOrders` a direct order uses), so two
 *   orders can never hold half of each other's parts.
 * - The demand of all orders is one number per class (`col.need`, tonnes the stock should reach), counted from the end
 *   product down. A class several products ask for is summed once; what is in stock is taken off once. Plants, mines and
 *   zones read it through `targetOf` and `lowMark` and work by their own rules: no free stock, no other price, no speed-up.
 * - A target the player set to 0 stays shut, a locked process stays locked, a reserve stays untouched: the order waits
 *   and says so. In manual mode the orders raise no demand at all.
 * - A missing plant or technology is stated with a proposal. Building it stays the player's order (or their zone's).
 */
import { templateOf, templateOk, TEMPLATE_LABEL } from './design';
import { buildPreview, canonicalMats, count, INPUT_FLOOR, lockedReason, MATERIAL_LABEL, powerAt, targetOf, type EconomyPlan } from './economy';
import type { TickEvent } from './events';
import { ENV } from './environs';
import type { Command } from './commands';
import { reachOf, sourceGap } from './sources';
import { colonyOf, homeColony, type ColonyFlows, MAX_ACTIVE_ORDERS, orderCap } from './life';
import { bringH, comingH } from './haul';
import { findBody } from './orbit';
import { handOf, onHand } from './stores';
import { FACILITY_RATE, LINES, modeOf, PROCESS, processLock, waysOf, wishOf, type Line, type Process } from './processes';
import { buildingLock, LAB_POOL, LAB_TYPES, POOL_LABEL, TECH } from './research';
import { moves } from './species';
import { designOf } from './speciesRules';
import { bodyBlock, CLASS_LABEL, classLock, designFlaws, designIssues, designs, designStats, facilities, facilityOf, latest, newBook, newDesign, PART, placeVehicle, sameBuild, spawnSector, STYLE_LABEL, styleOf, usableTemplate, VEHICLE_QUEUE_MAX, type TemplateId, refundVehicle } from './vehicles';
import { MATERIALS, PRODUCTS, RESOURCES, VEHICLE_CLASSES, VEHICLE_SLOTS, type Blueprint, type Body, type BuildingType, type Colony, type FinalOrder, type Resource, type GameState, type Id, type Material, type MaterialMap, type PoliticalState, type VehicleClass, type VehicleMats, type VehiclePlaces, type DesignPiece, type VehicleParts, type VehicleRole, type VehicleStyle } from './types';
import { ORNAMENT } from './pieces';

/** Final orders of a colony at once, units and tonnes of one order. */
export const FINALS_MAX = 8;
export const FINAL_UNITS_MAX = 10;
export const FINAL_TONNES_MAX = 5000;
/** Units an order asks materials for in advance (a long order does not empty the ground for its last piece). */
export const FINAL_AHEAD = 2;
/** Vehicles a plant has in hand before the next one takes its materials. */
export const FINAL_BUFFER = 2;
/** LOJİSTİK-1.1: tonnes of a class with a target of the player's own that its ingredients are asked for in advance. */
export const AIM_AHEAD = 100;
/** What a colony without a refinery keeps back from a final order: a pylon and the way to its first refinery. */
export const RECOVERY: Readonly<MaterialMap> = { steel: 20, wire: 10 };
export const PRIO_LABEL = ['Düşük', 'Normal', 'Yüksek'] as const;

const RAW: ReadonlySet<string> = new Set(RESOURCES);
/** Classes with every consumer before what it consumes. Throws on a circle (tested; the recipe list has none). */
export function demandOrder(lines: readonly Pick<Line, 'out' | 'ways'>[]): Material[] {
  const by = new Map(lines.map((l) => [l.out, l]));
  const out: Material[] = [];
  const state = new Map<Material, 1 | 2>();
  const visit = (m: Material): void => {
    if (state.get(m) === 2 || !by.has(m)) return;
    if (state.get(m) === 1) throw new Error(`recipe circle at ${m}`);
    state.set(m, 1);
    for (const p of by.get(m)!.ways) for (const [k] of p.list) visit(k);
    state.set(m, 2);
    out.push(m);
  };
  for (const l of lines) visit(l.out);
  return out.reverse();
}
const ORDER: readonly Material[] = demandOrder(LINES).filter((m) => !RAW.has(m));

/** The process a class would be made by for an order: the locked one, the one that ran last, else the first that fits here. */
export function wayOf(state: GameState, st: PoliticalState, col: Colony, body: Body, m: Material): Process | null {
  const wish = wishOf(col, m);
  const locked = wish === undefined ? undefined : PROCESS.get(wish);
  if (locked) return processLock(st, locked) ? null : locked;
  const solvent = designOf(state, st.id).solvent;
  const life = body.climate?.life;
  const open = waysOf(m).filter((p) => !processLock(st, p) && (!p.fluid || p.fluid.kind === solvent) && (!p.carbonLife || life === 'carbon' || life === 'carbonSilicon'));
  const ran = col.ways?.[m];
  const last = ran && open.find((p) => p.id === ran[0]);
  // Whatever is at hand comes first.
  const there = (p: Process) => p.list.every(([k, v]) => handOf(col, k) >= v + (RAW.has(k) ? INPUT_FLOOR : 0));
  if (last && there(last)) return last;
  const at = open.find((p) => !p.stopgap && there(p));
  if (at) return at;
  // LOJİSTİK-1.1: then the process whose ore the colony can get (before: the base process, ore or no ore, and the order stood still).
  const get = (p: Process) => Math.min(2, ...p.list.filter(([k, v]) => RAW.has(k) && handOf(col, k) < v + INPUT_FLOOR).map(([k]) => reachOf(state, st, body, k)));
  let best: Process | null = null;
  let top = -1;
  for (const p of last ? [last, ...open] : open) {
    if (p.stopgap || top === 2) continue;
    const g = get(p);
    if (g > top) [top, best] = [g, p];
  }
  return best ?? open[0] ?? null;
}

export interface FinalDesign {
  cls: VehicleClass;
  role: VehicleRole;
  parts: VehicleParts;
  mats?: VehicleMats;
  place?: VehiclePlaces;
  pieces?: readonly DesignPiece[];
  style: VehicleStyle;
  name: string;
  bp: Blueprint | null;
  tpl?: TemplateId;
}
/** The design an order builds now: the chosen one, or the ready template of its class, role and kind (for the home world). */
export function finalParts(state: GameState, st: PoliticalState, o: Pick<FinalOrder, 'bp' | 'cls' | 'role' | 'tpl'>): FinalDesign | null {
  const bp = o.bp !== undefined && st.vehicles ? (latest(st.vehicles, o.bp) ?? null) : null;
  if (bp) return { cls: bp.cls, role: bp.role, parts: bp.parts, ...(bp.mats ? { mats: bp.mats } : {}), ...(bp.place ? { place: bp.place } : {}), ...(bp.pieces ? { pieces: bp.pieces } : {}), style: bp.style, name: bp.name, bp };
  if (!o.cls || !o.role) return null;
  const home = o.tpl && o.tpl !== 'std' ? homeColony(state, st) : undefined;
  const t = home ? templateOf(state, st, findBody(state, home.bodyId), o.cls, o.role, o.tpl) : null;
  return { cls: o.cls, role: o.role, parts: t?.parts ?? usableTemplate(state, st, o.cls, o.role, styleOf(st)), ...(t?.mats ? { mats: t.mats } : {}), ...(t?.pieces ? { pieces: t.pieces } : {}), style: styleOf(st), name: readyName(o.cls, o.role, t?.id), bp: null, tpl: t?.id ?? 'std' };
}
export const readyName = (cls: VehicleClass, role: VehicleRole, tpl?: TemplateId): string => `${tpl && tpl !== 'std' ? `${TEMPLATE_LABEL[tpl]} ` : ''}${{ land: 'Kara', sea: 'Deniz', sub: 'Derin', air: 'Hava', space: 'Uzay' }[cls]} ${role === 'scout' ? 'kâşifi' : 'taşıyıcısı'}`;

/** Why no research, plant or stock can make the order work here (null: it can become possible). */
export function finalBlock(state: GameState, st: PoliticalState, col: Colony, o: Pick<FinalOrder, 'kind' | 'bp' | 'cls' | 'role' | 'tpl' | 'material'>): string | null {
  const body = findBody(state, col.bodyId)!;
  if (o.kind === 'stock') {
    if (!o.material) return 'madde yok';
    // LOJİSTİK-1.1: raw matter can be ordered once as well: counted as it is dug, gathered or separated.
    if (RAW.has(o.material)) return o.material === 'water' ? 'su kazılmaz: pompa çözücü tankını doldurur' : null;
    if (!waysOf(o.material).length) return 'tek seferlik emir verilemez: sürekli hedef stok verin';
    return waysOf(o.material).some((p) => (!p.fluid || p.fluid.kind === designOf(state, st.id).solvent)) ? null : 'bu kolonide uygun tarif yok';
  }
  const d = finalParts(state, st, o);
  if (!d) return 'tasarım yok';
  if (d.bp && d.bp.style !== styleOf(st)) return `üretim tarzınız ${STYLE_LABEL[styleOf(st)]}: bu tasarım üretilemez`;
  // ARAÇ-TASARIM-2: a draft with a fault no research mends says so instead of waiting for ever.
  const flaw = d.bp && designFlaws(state, st, d)[0];
  if (flaw) return `taslak: ${flaw}`;
  const bb = bodyBlock(body, d.cls);
  return bb ? `${CLASS_LABEL[d.cls]} bu gövdede çalışmaz: ${bb}` : null;
}

/** Materials of one unit (vehicles) or none (a stock order is its own class). */
const billOf = (state: GameState, st: PoliticalState, o: FinalOrder): MaterialMap => {
  const d = o.kind === 'vehicle' ? finalParts(state, st, o) : null;
  return d ? designStats(d).cost : {};
};
/** Technologies missing for an order, in the order they can be researched. */
export function finalTechs(state: GameState, st: PoliticalState, o: Pick<FinalOrder, 'kind' | 'bp' | 'cls' | 'role' | 'tpl' | 'material'>): string[] {
  const want: string[] = [];
  if (o.kind === 'stock') {
    const ways = waysOf(o.material!);
    if (RAW.has(o.material!) && lockedReason(o.material as Resource, st)) want.push('B_RARE');
    else if (!RAW.has(o.material!) && ways.length && ways.every((p) => processLock(st, p))) want.push(ways[0]!.tech!);
  } else {
    const d = finalParts(state, st, o);
    if (d) {
      want.push('C_VEHICLES');
      if (styleOf(st) === 'biological') want.push('A_BIOMASS');
      const m = moves(designOf(state, st.id));
      if (d.cls === 'land' && !m.land) want.push('A_LAND_LIFE');
      if ((d.cls === 'sea' || d.cls === 'sub') && !m.liquid) want.push('A_AQUA_LIFE');
      if (d.cls === 'air') want.push('C_FLIGHT');
      for (const slot of VEHICLE_SLOTS) {
        const t = d.parts[slot] ? PART.get(d.parts[slot]!)?.tech : undefined;
        if (t) want.push(t);
        const m = d.mats?.[slot];
        if (m && classLock(st, m)) want.push(waysOf(m)[0]!.tech!);
      }
      for (const x of d.pieces ?? []) {
        const t = PART.get(x.part)?.tech ?? ORNAMENT.get(x.part)?.tech;
        if (t) want.push(t);
        if (x.mat && classLock(st, x.mat)) want.push(waysOf(x.mat)[0]!.tech!);
      }
    }
  }
  return techPath(st, want);
}
/** The missing technologies of a wish with everything before them, each after its prerequisites. */
/** Proposal to research these: only what is neither running nor queued yet, so a second tap adds nothing twice. */
export function researchAct(st: Pick<PoliticalState, 'research'>, techs: readonly string[]): GapAct {
  const rs = st.research;
  const busy = (t: string): boolean => !!rs && (rs.projects.some((p) => p.tech === t) || rs.queue.includes(t));
  return { kind: 'research', techs: techs.filter((t) => !busy(t)), running: techs.some(busy), ...(techs.length ? { goal: techs[techs.length - 1]! } : {}) };
}
export function techPath(st: Pick<PoliticalState, 'research'>, want: readonly string[]): string[] {
  const done = st.research?.done;
  if (!done) return [];
  const out: string[] = [];
  const add = (id: string, depth: number): void => {
    const t = TECH.get(id);
    if (!t || depth > 20 || done.includes(id) || out.includes(id)) return;
    for (const r of t.req) add(r, depth + 1);
    if (t.anyOf.length && !t.anyOf.some((r) => done.includes(r) || out.includes(r))) add(t.anyOf[0]!, depth + 1);
    out.push(id);
  };
  for (const id of want) add(id, 0);
  return out;
}

/** Orders in the order they are served: priority, then age. */
export const served = (col: Pick<Colony, 'finals'>): FinalOrder[] => [...(col.finals ?? [])].sort((a, b) => b.prio - a.prio || a.id - b.id);

/** Processed classes with a target of the player's own that is not reached: their ingredients are asked for as well. */
export const aimed = (col: Pick<Colony, 'targets' | 'stock' | 'loads'>, m: Material): number => (RAW.has(m) || !col.targets[m] ? 0 : Math.min(AIM_AHEAD, Math.max(0, col.targets[m]! - handOf(col, m))));
const aims = (col: Colony): Material[] => PRODUCTS.filter((m) => aimed(col, m) > 0 && waysOf(m).length > 0);
/** Whether the hour has to look at the demand of a colony at all. */
export const demands = (col: Colony): boolean => !!col.finals || !!col.need || aims(col).length > 0;

/**
 * Tonnes each class should reach so that the orders can be filled (`need`, kept as `col.need`), from the end product down.
 * `hold` is the part of it that something else is made of: what stands in the way of using a class up. A stock order
 * counts what is made, not what lies there, so what lies there is free (LOJİSTİK-1.1: before, an order for structural
 * alloy locked the alloy in stock away from the components ordered beside it, for good). Empty in manual mode, and for
 * orders that wait for a technology.
 */
export function finalDemand(state: GameState, st: PoliticalState, col: Colony): { need: MaterialMap; hold: MaterialMap } {
  const need: MaterialMap = {};
  const hold: MaterialMap = {};
  const own = aims(col);
  if (modeOf(col) === 'manual' || (!col.finals?.length && !own.length)) return { need, hold };
  const body = findBody(state, col.bodyId)!;
  const add = (m: Material, v: number) => {
    need[m] = (need[m] ?? 0) + v;
    hold[m] = (hold[m] ?? 0) + v;
  };
  // LOJİSTİK-1: what is on its way between the stores is there: nothing is made twice for it.
  const stock = onHand(col);
  /** Tonnes to make although the stock has them (a stock order counts what is made, not what lies there). */
  const extra: MaterialMap = {};
  for (const o of col.finals ?? []) {
    if (finalBlock(state, st, col, o) || finalTechs(state, st, o).length) continue;
    if (o.kind === 'stock') extra[o.material!] = (extra[o.material!] ?? 0) + (o.count - o.made);
    else for (const [m, v] of Object.entries(billOf(state, st, o)) as [Material, number][]) add(m, v * Math.min(FINAL_AHEAD, o.count - o.made));
  }
  for (const [m, v] of Object.entries(extra) as [Material, number][]) need[m] = Math.max(need[m] ?? 0, stock[m] ?? 0) + v;
  for (const m of ORDER) {
    const short = Math.max((need[m] ?? 0) - (stock[m] ?? 0), own.includes(m) ? aimed(col, m) : 0);
    if (short <= 0 || col.targets[m] === 0) continue;
    const p = wayOf(state, st, col, body, m);
    if (!p) continue;
    const batches = Math.ceil(short / p.amount);
    for (const [k, v] of p.list) add(k, v * batches);
  }
  // The refinery never draws raw matter below its floor: the ground has to give that much more.
  for (const m of RESOURCES) if (need[m]) need[m] = need[m]! + Math.max(INPUT_FLOOR, col.reserves?.[m] ?? 0);
  for (const m of PRODUCTS) if (need[m] && col.reserves?.[m]) need[m] = need[m]! + col.reserves[m]!;
  return { need: canonicalMats(need), hold };
}
export const finalNeed = (state: GameState, st: PoliticalState, col: Colony): MaterialMap => finalDemand(state, st, col).need;
/** What other work may not use up because orders are made of it. Without a stock order or a target that is the demand itself. */
export const holdOf = (state: GameState, st: PoliticalState, col: Colony): MaterialMap => (!col.need ? {} : col.finals?.every((o) => o.kind === 'vehicle') && !aims(col).length ? col.need : finalDemand(state, st, col).hold);

const has = (b: Body, owner: Id, f: BuildingType) => b.sectors.some((s) => s.owner === owner && count(s, f) > 0);
/** Tonnes of a class an order of this priority may not touch. */
export const floorOf = (body: Body, owner: Id, col: Colony, m: Material, prio: number): number => Math.max(col.reserves?.[m] ?? 0, prio === 0 ? Math.floor(targetOf(col, m, true) / 3) : 0, prio < 2 && !has(body, owner, 'refinery') ? (RECOVERY[m] ?? 0) : 0);

/** Raw matter an hour brings in: dug, separated, gathered and won back from the tailings (t). */
export function won(plan: Partial<Pick<EconomyPlan, 'mines' | 'collect' | 'rework'>>): Map<Material, number> {
  const out = new Map<Material, number>();
  const add = (m: Material, v: number) => v > 0 && out.set(m, (out.get(m) ?? 0) + v);
  for (const q of plan.mines ?? []) {
    if (q.res) add(q.res, q.amount);
    for (const [r, t] of q.by ?? []) add(r, t);
  }
  for (const c of plan.collect ?? []) if (c.src) add(ENV[c.src].res, c.amount);
  for (const w of plan.rework ?? []) for (const [r, t] of w.got) add(r, t);
  return out;
}
/** One hour of the final orders: count what was made, put units that can be paid into production, state the new demand. */
export function finalsHour(state: GameState, st: PoliticalState, col: Colony, plan: Pick<EconomyPlan, 'facilities'> & Partial<Pick<EconomyPlan, 'mines' | 'collect' | 'rework'>>, events: TickEvent[]): void {
  const body = findBody(state, col.bodyId)!;
  const made: MaterialMap = {};
  for (const f of plan.facilities) for (const b of f.batches) {
    const p = PROCESS.get(b.process)!;
    made[p.out] = (made[p.out] ?? 0) + p.amount * b.n;
  }
  if (col.finals?.some((o) => o.material && RAW.has(o.material))) for (const [m, v] of won(plan)) made[m] = (made[m] ?? 0) + v;
  for (const o of served(col)) {
    if (o.kind === 'stock') {
      const t = Math.min(o.count - o.made, made[o.material!] ?? 0);
      o.made += t;
      made[o.material!] = (made[o.material!] ?? 0) - t;
    } else payUnits(state, st, col, body, o);
    if (o.made < o.count || col.vehicleOrders?.some((q) => q.final === o.id)) continue;
    col.finals!.splice(col.finals!.indexOf(o), 1);
    events.push({ type: 'finalDone', stateId: st.id, bodyId: col.bodyId, orderId: o.id, kind: o.kind, count: o.count, ...(o.material ? { material: o.material } : {}) });
  }
  if (!col.finals?.length) delete col.finals;
  const need = finalNeed(state, st, col);
  if (Object.keys(need).length) col.need = need;
  else delete col.need;
}
/** Units of a vehicle order whose whole bill the stock can pay go into the queue of a plant with room. */
function payUnits(state: GameState, st: PoliticalState, col: Colony, body: Body, o: FinalOrder): void {
  const d = finalParts(state, st, o);
  if (!d) return;
  // The cheap questions first: most hours an order only waits for its material.
  const cost = Object.entries(designStats(d).cost) as [Material, number][];
  if (cost.some(([m, v]) => (col.stock[m] ?? 0) < v)) return;
  const works = facilities(body, st.id, styleOf(st), d.cls);
  if (!works.length || finalBlock(state, st, col, o) || designIssues(state, st, d.cls, styleOf(st), d.parts, d.mats, d.place, d.pieces).length) return;
  while (o.made < o.count) {
    const queue = col.vehicleOrders ?? [];
    if (queue.length >= VEHICLE_QUEUE_MAX || works.every((i) => queue.filter((q) => q.sector === i).length >= FINAL_BUFFER)) return;
    if (cost.some(([m, v]) => (col.stock[m] ?? 0) - v < floorOf(body, st.id, col, m, o.prio))) return;
    placeVehicle(state, st, col, body, d.bp ?? readyDesign(state, st, o, d), o.id);
    o.made++;
  }
}
/** The saved design of a ready template: an equal one that exists, else a new one with a free name. */
function readyDesign(state: GameState, st: PoliticalState, o: FinalOrder, d: FinalDesign): Blueprint {
  const book = (st.vehicles ??= newBook('mechanical'));
  const same = designs(book).find((b) => b.cls === d.cls && b.role === d.role && b.style === book.style && sameBuild(b, d));
  if (same) return same;
  const used = new Set(designs(book).map((b) => b.name.trim().toLowerCase()));
  let name = d.name;
  for (let k = 2; used.has(name.toLowerCase()); k++) name = `${d.name} ${k}`;
  const bp = newDesign(state, st, { id: book.nextId++, rev: 1, name, cls: d.cls, role: d.role, parts: d.parts, ...(d.mats ? { mats: d.mats } : {}), ...(d.pieces ? { pieces: d.pieces } : {}), ...(d.tpl ? { tpl: d.tpl } : {}) });
  book.blueprints.push(bp);
  return bp;
}

// ---------------------------------------------------------------- what an order still needs (read only)

/** What helps, offered as a button: an ordinary order of the player, or the place to look at. Nothing happens without the tap. */
export type GapAct =
  | { kind: 'build'; building: BuildingType; sector: number; ok: boolean; reason: string | null; cost: MaterialMap; layer?: 'underground' }
  | { kind: 'research'; techs: string[]; running: boolean; goal?: string }
  /** An outpost on free ground with a known deposit. */
  | { kind: 'claim'; sector: number; ok: boolean; reason: string | null; cost: MaterialMap }
  | { kind: 'explore'; cmd: Command | null; reason: string | null }
  | { kind: 'show'; sector: number; layer: 'surface' | 'underground' }
  | { kind: 'open'; panel: 'haul' | 'work' | 'grid' | 'queue' }
  /** The detail of a matter it is made of. */
  | { kind: 'material'; material: Material }
  /** Give a class its automatic target back (opens a lock of 0). */
  | { kind: 'target'; material: Material };
/** Points missing for the way to an order that make a laboratory worth its price (open research alone: four days). */
const LAB_WORTH = 100;
/** The same where the few builders of a small colony need some five days for a laboratory and leave the plants meanwhile: ten days. */
const LAB_WORTH_SMALL = 240;
export interface Gap {
  id: 'tech' | 'lab' | 'plant' | 'refinery' | 'power' | 'crew' | 'locked' | 'raw' | 'input' | 'haul' | 'full' | 'block' | 'dock';
  text: string;
  act?: GapAct;
}
export interface FinalView {
  name: string;
  /** Unit bill, and per class what the units still to pay ask for and what lies in the stock. */
  cost: MaterialMap;
  lack: { m: Material; want: number; have: number }[];
  gaps: Gap[];
  /** Hours until the next unit (or the rest of a stock order) is done; null: it does not move now. */
  hours: number | null;
  /** Units of this order in production. */
  running: number;
}
/** The best own tile for a plant: with room and on the grid; the proposal is an ordinary build order. */
export function placeFor(state: GameState, st: PoliticalState, col: Colony, building: BuildingType, fits: (i: number) => boolean = () => true): GapAct {
  const body = findBody(state, col.bodyId)!;
  const own = body.sectors.filter((s) => s.owner === st.id && fits(s.index));
  const stores = (i: number) => (count(body.sectors[i]!, 'storage') > 0 ? 0 : 1);
  let first: { i: number; reason: string | null; cost: MaterialMap } | null = null;
  for (const s of own.sort((a, b) => stores(a.index) - stores(b.index) || b.population - a.population || a.index - b.index)) {
    const p = buildPreview(state, st.id, body.id, s.index, building);
    if (p.ok) return { kind: 'build', building, sector: s.index, ok: true, reason: null, cost: p.cost };
    // A lack of material is the nearer reason: the tile itself would do.
    if (!first || (p.reason?.startsWith('malzeme') && !first.reason?.startsWith('malzeme'))) first = { i: s.index, reason: p.reason, cost: p.cost };
  }
  return { kind: 'build', building, sector: first?.i ?? -1, ok: false, reason: first?.reason ?? 'uygun karo yok', cost: first?.cost ?? {} };
}

/** Everything the player should know about an order, from the same rules the hour uses. */
export function finalView(state: GameState, st: PoliticalState, col: Colony, o: FinalOrder, f: Pick<ColonyFlows, 'staffing' | 'efficiency'>, plan?: EconomyPlan): FinalView {
  const body = findBody(state, col.bodyId)!;
  const d = o.kind === 'vehicle' ? finalParts(state, st, o) : null;
  const cost = d ? designStats(d).cost : {};
  const running = (col.vehicleOrders ?? []).filter((q) => q.final === o.id).length;
  const out: FinalView = { name: d?.name ?? (o.material ? MATERIAL_LABEL[o.material] : '?'), cost, lack: [], gaps: [], hours: null, running };
  const block = finalBlock(state, st, col, o);
  if (block) {
    out.gaps.push({ id: 'block', text: block });
    return out;
  }
  // More power is the one thing that helps a plant without any; which plant of the grid suits the tile is the build rules' say.
  const morePower = (): GapAct => {
    const own = placeFor(state, st, col, 'geothermal');
    return own.kind === 'build' && own.ok ? own : placeFor(state, st, col, 'solar');
  };
  const plantGap = (b: BuildingType, why: string, id: Gap['id'], fits?: (i: number) => boolean) => {
    const queued = col.orders.find((q) => q.kind === 'build' && q.building === b);
    if (queued) out.gaps.push({ id, text: `${why}: kuruluyor (s${queued.sector})` });
    else out.gaps.push({ id, text: why, act: placeFor(state, st, col, b, fits) });
  };
  const techs = finalTechs(state, st, o);
  if (techs.length) {
    out.gaps.push({ id: 'tech', text: `araştırma gerekli: ${techs.map((t) => TECH.get(t)!.name).join(' → ')}`, act: researchAct(st, techs) });
    // BİLİM-1: a long way on open research alone: the laboratory of the science that is short, the greatest lack first.
    const rs = st.research!;
    const less = LAB_TYPES.filter((b) => !buildingLock(st, b)).map((b) => {
      const p = LAB_POOL[b]!;
      return { b, p, miss: techs.reduce((a, t) => a + (TECH.get(t)!.cost[p] ?? 0) - (rs.projects.find((x) => x.tech === t)?.paid[p] ?? 0), -rs.pool[p]) };
    }).sort((a, b) => b.miss - a.miss)[0];
    const small = orderCap(body.sectors.reduce((a, s) => a + (s.owner === st.id ? s.population : 0), 0)) === MAX_ACTIVE_ORDERS;
    if (less && less.miss >= LAB_WORTH) {
      if (!st.life!.colonies.some((c) => has(findBody(state, c.bodyId)!, st.id, less.b))) {
        const why = `araştırma yavaş: ${less.miss} ${POOL_LABEL[less.p]} puan eksik, laboratuvarı yok`;
        // At a small colony the refinery comes first, everything ordered waits for it; then a laboratory only for a long way.
        const own = col.orders.some((q) => q.building === less.b);
        if (small && !own && !has(body, st.id, 'refinery')) out.gaps.push({ id: 'lab', text: `${why}: önce rafineri kurulmalı` });
        else if (small && !own && served(col).slice(0, served(col).findIndex((q) => q.id === o.id)).some((q) => !finalTechs(state, st, q).length)) out.gaps.push({ id: 'lab', text: `${why}: önce sıradaki öncelikli emir` });
        else if (small && !own && less.miss < LAB_WORTH_SMALL) out.gaps.push({ id: 'lab', text: `${why}: yolu kısa, açık araştırma yeter` });
        else plantGap(less.b, why, 'lab');
      } else if (plan) {
        // It stands, but the grid feeds the plants first and leaves it little or nothing: one more power plant.
        let n = 0;
        let sum = 0;
        for (const s of body.sectors) if (s.owner === st.id) for (const layer of ['surface', 'underground'] as const) {
          const k = (layer === 'surface' ? s.buildings : s.undergroundBuildings)[less.b] ?? 0;
          n += k;
          sum += k * powerAt(plan.grid, s.index, 'lab', layer);
        }
        if (n && sum < n * 500) {
          const why = `araştırma yavaş: ${less.miss} ${POOL_LABEL[less.p]} puan eksik, laboratuvarı enerjisiz (%${Math.floor(sum / n / 10)})`;
          const on = col.orders.find((q) => q.kind === 'build' && (q.building === 'geothermal' || q.building === 'solar' || q.building === 'reactor'));
          out.gaps.push(on ? { id: 'lab', text: `${why}: santral kuruluyor (s${on.sector})` } : { id: 'lab', text: why, act: morePower() });
        }
      }
    }
  }
  if (d) {
    const fac = facilityOf(styleOf(st));
    if (!facilities(body, st.id, styleOf(st), d.cls).length) plantGap(fac, fac === 'workshop' ? 'bu araca uygun atölye yok' : 'bu araca uygun biyolaboratuvar yok', 'plant', (i) => spawnSector(body, d.cls, i) !== null);
  }
  // The chain below the order: what is short, and why it is not made.
  const left = o.count - o.made;
  const bill: MaterialMap = d ? { ...cost } : { [o.material!]: left + handOf(col, o.material!) };
  const need: MaterialMap = { ...bill };
  if (left > 0)
    for (const [m, v] of Object.entries(bill) as [Material, number][]) {
      const have = Math.max(0, handOf(col, m) - (d ? floorOf(body, st.id, col, m, o.prio) : 0));
      if (have < v) out.lack.push({ m, want: d ? v : left, have: d ? have : 0 });
    }
  const work: Record<'refinery' | 'workshop', number> = { refinery: 0, workshop: 0 };
  let stuck = false;
  const manual = modeOf(col) === 'manual';
  for (const m of ORDER) {
    const short = (need[m] ?? 0) - Math.max(0, handOf(col, m) - (d && bill[m] ? floorOf(body, st.id, col, m, o.prio) : 0));
    if (short <= 0 || left <= 0) continue;
    if (col.targets[m] === 0) {
      out.gaps.push({ id: 'locked', text: `${MATERIAL_LABEL[m]}: üretimi elle kapalı (hedef 0)`, act: { kind: 'target', material: m } });
      stuck = true;
      continue;
    }
    if (!waysOf(m).length) {
      // Biomass is grown in the biological laboratory, not made by a recipe.
      if (m === 'biomass' && !has(body, st.id, 'biolab') && !out.gaps.some((g) => g.id === 'plant')) plantGap('biolab', 'biyokütle için biyolaboratuvar yok', 'plant');
      continue;
    }
    const p = wayOf(state, st, col, body, m);
    if (!p) {
      const lock = processLock(st, PROCESS.get(wishOf(col, m) ?? '') ?? waysOf(m)[0]!);
      if (lock && !out.gaps.some((g) => g.id === 'tech')) out.gaps.push({ id: 'tech', text: `${MATERIAL_LABEL[m]}: ${lock}`, act: researchAct(st, techPath(st, [(PROCESS.get(wishOf(col, m) ?? '') ?? waysOf(m)[0]!).tech!])) });
      stuck = true;
      continue;
    }
    if (manual && targetOf(col, m) <= handOf(col, m)) {
      out.gaps.push({ id: 'locked', text: `${MATERIAL_LABEL[m]}: elle kipte hedef stoku yükseltin (${targetOf(col, m)} t)` });
      stuck = true;
    }
    const batches = Math.ceil(short / p.amount);
    work[p.facility] += batches * p.time;
    for (const [k, v] of p.list) need[k] = (need[k] ?? 0) + v * batches;
    if (!has(body, st.id, p.facility) && !out.gaps.some((g) => g.act?.kind === 'build' && g.act.building === p.facility) && !out.gaps.some((g) => g.id === 'refinery')) plantGap(p.facility, p.facility === 'refinery' ? `rafineri yok: ${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} üretilemiyor` : 'atölye yok: bileşen üretilemiyor', p.facility === 'refinery' ? 'refinery' : 'plant');
  }
  let raw = 0;
  const flows = plan ? won(plan) : new Map<Material, number>();
  for (const m of RESOURCES) {
    const short = (need[m] ?? 0) - Math.max(0, handOf(col, m) - (RAW.has(m) && !bill[m] ? INPUT_FLOOR : 0));
    if (short <= 0) continue;
    const flow = flows.get(m) ?? 0;
    if (flow > 0) raw = Math.max(raw, Math.ceil(short / flow));
    else {
      out.gaps.push({ id: 'raw', ...sourceGap(state, st, col, m, `${short} t`, plan) });
      stuck = true;
    }
  }
  // Plants without power or crew.
  for (const q of plan?.facilities ?? []) if (work[q.facility] && q.reason && /enerji|işçi/.test(q.reason)) {
    out.gaps.push({ id: /enerji/.test(q.reason) ? 'power' : 'crew', text: `${q.facility === 'refinery' ? 'rafineri' : 'atölye'}: ${q.reason}`, act: /enerji/.test(q.reason) ? morePower() : { kind: 'open', panel: 'work' } });
    stuck = true;
  } else if (work[q.facility] && q.reason && /taşınması bekleniyor|depo dolu/.test(q.reason)) {
    out.gaps.push({ id: /depo dolu/.test(q.reason) ? 'full' : 'haul', text: `${q.facility === 'refinery' ? 'rafineri' : 'atölye'}: ${q.reason.split('; ').filter((x) => /taşınması bekleniyor|depo dolu/.test(x)).join('; ')}`, act: { kind: 'open', panel: 'haul' } });
  }
  if (d && styleOf(st) === 'biological' && f.staffing.science === 0 && has(body, st.id, 'biolab')) {
    out.gaps.push({ id: 'crew', text: 'biyolaboratuvar: bilim işçisi yok', act: { kind: 'open', panel: 'work' } });
    stuck = true;
  }
  if (out.gaps.some((g) => g.id === 'tech' || g.id === 'plant' || g.id === 'refinery')) stuck = true;
  // What is being built can stand still too: its own reason, not an expected time.
  const halted = running ? (col.vehicleOrders ?? []).filter((q) => q.final === o.id && q.wait && !q.wait.startsWith('tesis meşgul')).map((q) => q.wait!)[0] : undefined;
  if (halted) out.gaps.push({ id: /enerji/.test(halted) ? 'power' : /işçi/.test(halted) ? 'crew' : 'plant', text: `montaj: ${halted}`, ...(/enerji/.test(halted) ? { act: morePower() } : {}) });
  if ((stuck && !running) || (halted && !halted.includes('yolda'))) return out;
  const rate = (fac: 'refinery' | 'workshop') => {
    const got = plan?.facilities.find((q) => q.facility === fac);
    return Math.max(1, got && got.rate > 0 ? got.rate : Math.floor(FACILITY_RATE[fac] * f.staffing.industry * 0.5));
  };
  let hours = stuck || left <= 0 ? 0 : raw + Math.ceil(work.refinery / rate('refinery')) + Math.ceil(work.workshop / rate('workshop'));
  if (d) {
    const staff = styleOf(st) === 'mechanical' ? f.staffing.industry : f.staffing.science;
    const ahead = (col.vehicleOrders ?? []).filter((q) => q.final === o.id)[0];
    const step = Math.max(1, Math.floor((60 * staff) / 1000));
    // LOJİSTİK-1: the way of the material counts too, before and while it is on the road.
    const at = facilities(body, st.id, styleOf(st), d.cls);
    hours = ahead ? comingH(state, st, body, col, ahead.id) + Math.ceil((ahead.work - ahead.done) / step) : hours + (at.length ? Math.min(...at.map((i) => bringH(state, st, body, col, i, cost))) : 0) + Math.ceil(designStats(d).work / step);
  }
  out.hours = Math.max(1, hours);
  return out;
}

// ---------------------------------------------------------------- commands

export type FinalCommand =
  | { type: 'final'; op: 'add'; bodyId: Id; bp?: Id; cls?: VehicleClass; role?: VehicleRole; tpl?: string; material?: Material; count: number; prio?: 0 | 1 | 2 }
  | { type: 'final'; op: 'set'; bodyId: Id; orderId: Id; prio: 0 | 1 | 2 }
  | { type: 'final'; op: 'cancel'; bodyId: Id; orderId: Id };

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
export const prioOk = (v: unknown): v is 0 | 1 | 2 => v === 0 || v === 1 || v === 2;
/** Structure of a command (no state). */
export function finalShape(c: Record<string, unknown>): string | null {
  if (!isInt(c.bodyId)) return 'final.bodyId must be an integer';
  if (c.op === 'cancel') return isInt(c.orderId) ? null : 'final.orderId must be an integer';
  if (c.op === 'set') return isInt(c.orderId) && prioOk(c.prio) ? null : 'final.set needs orderId and a priority 0-2';
  if (c.op !== 'add') return 'final.op must be add, set or cancel';
  if (c.prio !== undefined && !prioOk(c.prio)) return 'final.prio must be 0, 1 or 2';
  const kinds = Number(c.bp !== undefined) + Number(c.cls !== undefined || c.role !== undefined) + Number(c.material !== undefined);
  if (kinds !== 1) return 'final.add needs one product: bp, cls and role, or material';
  if (c.bp !== undefined && !isInt(c.bp)) return 'final.bp must be an integer';
  if (c.bp === undefined && c.material === undefined && (!VEHICLE_CLASSES.includes(c.cls as VehicleClass) || !['scout', 'transport'].includes(c.role as string))) return 'final.cls or role unknown';
  if (c.tpl !== undefined && (c.cls === undefined || !templateOk(c.tpl))) return 'final.tpl unknown';
  if (c.material !== undefined && !(MATERIALS as readonly string[]).includes(c.material as string)) return 'final.material unknown';
  if (!isInt(c.count) || c.count < 1 || c.count > (c.material !== undefined ? FINAL_TONNES_MAX : FINAL_UNITS_MAX)) return `final.count must be 1-${c.material !== undefined ? FINAL_TONNES_MAX : FINAL_UNITS_MAX}`;
  return null;
}
export function finalCheck(state: GameState, issuer: Id, c: FinalCommand): string | null {
  const st = state.states.find((x) => x.id === issuer);
  const col = st?.life ? colonyOf(st, c.bodyId) : undefined;
  if (!st || !col) return 'bu gövdede koloniniz yok';
  if (c.op !== 'add') return col.finals?.some((o) => o.id === c.orderId) ? null : `nihai emir ${c.orderId} yok`;
  if ((col.finals?.length ?? 0) >= FINALS_MAX) return `en çok ${FINALS_MAX} nihai emir`;
  if (c.bp !== undefined && !(st.vehicles && latest(st.vehicles, c.bp))) return `tasarım ${c.bp} yok`;
  return finalBlock(state, st, col, { ...c, kind: c.material ? 'stock' : 'vehicle' });
}
export function applyFinal(state: GameState, issuer: Id, c: FinalCommand): void {
  const st = state.states.find((x) => x.id === issuer)!;
  const col = colonyOf(st, c.bodyId)!;
  if (c.op === 'add') {
    (col.finals ??= []).push({ id: state.nextId++, kind: c.material ? 'stock' : 'vehicle', ...(c.bp !== undefined ? { bp: c.bp } : {}), ...(c.cls && c.role ? { cls: c.cls, role: c.role } : {}), ...(c.tpl && c.tpl !== 'std' ? { tpl: c.tpl } : {}), ...(c.material ? { material: c.material } : {}), count: c.count, made: 0, prio: c.prio ?? 1, tick: state.tick });
  } else if (c.op === 'set') col.finals!.find((o) => o.id === c.orderId)!.prio = c.prio;
  else {
    // Units nobody has worked on yet give everything back; begun ones stay in the queue, to be cancelled there.
    for (const q of [...(col.vehicleOrders ?? [])]) if (q.final === c.orderId) {
      if (q.done === 0) {
        refundVehicle(state, st, findBody(state, col.bodyId)!, col, q, 1000);
        col.vehicleOrders!.splice(col.vehicleOrders!.indexOf(q), 1);
      } else delete q.final;
    }
    col.finals = col.finals!.filter((o) => o.id !== c.orderId);
    if (!col.finals.length) delete col.finals;
  }
  const need = finalNeed(state, st, col);
  if (Object.keys(need).length) col.need = need;
  else delete col.need;
}
/** The plant a waiting vehicle order lacks (zones with the player's leave to build see it as a need of the colony). */
export function plantWanted(state: GameState, st: PoliticalState, col: Colony): { building: BuildingType; cls: VehicleClass; name: string } | null {
  if (modeOf(col) === 'manual') return null;
  const body = findBody(state, col.bodyId)!;
  for (const o of served(col)) {
    if (o.kind !== 'vehicle' || finalBlock(state, st, col, o) || finalTechs(state, st, o).length) continue;
    const d = finalParts(state, st, o)!;
    if (!facilities(body, st.id, styleOf(st), d.cls).length) return { building: facilityOf(styleOf(st)), cls: d.cls, name: d.name };
  }
  return null;
}
