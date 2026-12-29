/**
 * UZAY-ARAÇ-1: the space yard of a colony (DEC-0128). A craft is put together at a facility from what lies there; when it is
 * done it is a thing of its own standing in that sector: it can wait there without blocking anything, be brought to another
 * sector, be taken apart, or be given a launch order. A lost pad or workshop therefore never locks it.
 */
import { aboardKg, hasLife, lifeKg, mouths, type CraftData, type Larder } from './craft';
import { bookLife, cabinLiquidKg, holdKg, larderKg, larderOk, LIQUID_KG, moveSolvent, RATION_KG, solventKg } from './hold';
import { qualityMix } from './designCore';
import { atan2Turns } from './dmath';
import { isOcean, sectorCenter } from './coords';
import { POWER_KW, powerAt, type GridResult } from './economy';
import { distributePopulation, reservedCrew } from './life';
import { findBody, timeAt } from './orbit';
import { craftEnvironment, preflight, probeAtSite, PROBE_BATTERY_WH, PROBE_FUEL_T } from './probeFlight';
import { aim, isMethod, LAUNCHER, launcherIssue, hasLauncher, METHODS, pullOf, realKms, thrown, type LauncherDef, type LaunchMethod, type Shot } from './launchers';
import { kitOf, spaceStats } from './spaceDesign';
import { designIssues, facilityOf, latest, lookOf, retrofitCost, spaceDesigns } from './vehicles';
import { hasTech } from './researchState';
import { haulTicks, roadsOf } from './haul';
import { addTo, askAt, askMore, book, giveBack, lies, pairs, placeOn, roomOf, tileStore, useAt } from './stores';
import { KG_PER_TONNE, validKit, type CraftKit, type Spaceflight } from './spaceflight';
import { MATERIALS } from './types';
import type { Body, Colony, GameState, Id, Material, MaterialMap, PoliticalState, Sector, Unit, VehicleLook, VehicleStyle } from './types';

/** The first probe: a fixed design every people can build, the same as in YÖRÜNGE-1. */
export const PROBE_COST: MaterialMap = Object.freeze({ steel: 5, components: 1, fuel: PROBE_FUEL_T });
export const PROBE_WORK = 1200;
export const FIRST_PROBE = 'İlk sonda';
/** Orders and finished craft a colony can have at once. */
export const YARD_MAX = 4;
export const READY_MAX = 12;
/** Permille of the hull that comes back when a finished craft is taken apart; its propellant is pumped off whole. */
export const SCRAP_PERMILLE = 600;
/** A finished craft goes this much slower over land than a load. */
const HEAVY = 3;

export interface YardOrder {
  id: Id;
  sector: number;
  /** Worker-hours done and needed. */
  work: number;
  need: number;
  /** Worker-hours of the last hour (absent: it stood still). */
  rate?: number;
  wait?: string;
  /** A craft of the design book: what it will be, and its bill (absent: the first probe). */
  craft?: Omit<CraftData, 'cargo'>;
  cost?: MaterialMap;
  /** The finished craft that is being rebuilt; it is whole again if the order is cancelled. */
  refit?: ReadyCraft;
}
export interface ReadyCraft {
  id: Id;
  sector: number;
  fuelKg: number;
  launch?: true;
  /** Launcher it starts from (absent: the pad), the throw worked out for it, and the electricity stored for that (kWh). */
  via?: Exclude<LaunchMethod, 'pad'>;
  shot?: Shot;
  kwh?: number;
  wait?: string;
  /** Under way to another sector, there at this tick. */
  move?: { to: number; at: number };
  /** A craft of the design book, with its figures as it was built (absent: the first probe). */
  craft?: CraftData;
  kit?: CraftKit;
  dryKg?: number;
  /** Propellant asked for (t; absent: full, once a launch is ordered) and the hold asked for. */
  fill?: number;
  want?: MaterialMap;
  /** KOLONİ-1: who and what is to go aboard at the start: settlers, and rations and liquid for where they land. Nothing of it is booked before. */
  pack?: Pack;
}
export interface Pack extends Larder {
  folk: number;
}
export interface Yard {
  orders: YardOrder[];
  ready: ReadyCraft[];
  /** Launchers that recover from a throw, `method@sector`, until this tick. */
  rest?: Record<string, number>;
}

export type SpaceCommand = { type: 'space'; bodyId: Id } & (
  | { op: 'build'; sector: number; bp?: Id }
  | { op: 'refit'; craft: Id; bp: Id }
  | { op: 'load'; craft: Id; fuelT: number; cargo: MaterialMap }
  | { op: 'cancel'; order: Id }
  | { op: 'scrap' | 'hold'; craft: Id }
  | { op: 'launch'; craft: Id; via?: LaunchMethod }
  | { op: 'move'; craft: Id; sector: number }
);
/** Order form of YÖRÜNGE-1, by sector; kept for old logs and clients. */
export type ProbeCommand = { type: 'probe'; bodyId: Id; sector: number; op: 'assemble' | 'cancel' | 'launch' };

export function spaceShape(c: Record<string, unknown>): string | null {
  const id = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;
  if (!id(c.bodyId)) return 'space.bodyId must be an integer';
  switch (c.op) {
    case 'build':
      return id(c.sector) && (c.bp === undefined || id(c.bp)) ? null : 'space.sector and bp must be integers';
    case 'refit':
      return id(c.craft) && id(c.bp) ? null : 'space.craft and bp must be integers';
    case 'load':
      return id(c.craft) && id(c.fuelT) && cargoShape(c.cargo) ? null : 'space.fuelT and cargo must be whole tonnes';
    case 'cancel':
      return id(c.order) ? null : 'space.order must be an integer';
    case 'move':
      return id(c.craft) && id(c.sector) ? null : 'space.craft and space.sector must be integers';
    case 'launch':
      return id(c.craft) && (c.via === undefined || isMethod(c.via)) ? null : 'space.craft must be an integer, via a launch method';
    case 'scrap':
    case 'hold':
      return id(c.craft) ? null : 'space.craft must be an integer';
    default:
      return 'unknown space order';
  }
}

const cargoShape = (v: unknown): v is MaterialMap => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).length <= 12
  && Object.entries(v).every(([m, t]) => (MATERIALS as readonly string[]).includes(m) && Number.isSafeInteger(t) && (t as number) > 0 && (t as number) <= 1e5);

/** Machines are put together in a workshop, grown craft in a biolab. */
export const shopName = (style: VehicleStyle): string => (style === 'biological' ? 'biyolaboratuvar' : 'atölye');
/** Why nothing can be put together in a sector now (null: it can). */
export function shopIssue(st: PoliticalState, body: Body, sec: Sector | undefined, style: VehicleStyle = 'mechanical'): string | null {
  if (!hasTech(st, 'C_LAUNCH')) return 'araştırma gerekli: Basit fırlatma';
  if (!sec || body.surfaceKind !== 'rocky' || sec.owner !== st.id) return 'size ait bir sektör gerekli';
  if (!sec.buildings[facilityOf(style)]) return `bu sektörde ${shopName(style)} yok`;
  if (sec.damage > 250) return 'sektör hasarlı: onarım gerekli';
  return null;
}
/** Why nothing can start from a sector now (null: it can). */
export const padIssue = (st: PoliticalState, body: Body, sec: Sector | undefined): string | null => launcherIssue(st, body, sec, 'pad');
export const missingAt = (col: Colony, sector: number, bill: MaterialMap): [Material, number][] =>
  pairs(bill).map(([m, t]) => [m, t - lies(col, sector, m)] as [Material, number]).filter(([, t]) => t > 0);

export interface SpaceSite {
  sector: number;
  floating: boolean;
  shop: boolean;
  pad: boolean;
  /** What throws from here besides the pad. */
  launchers: LaunchMethod[];
  shopIssue: string | null;
  padIssue: string | null;
  /** What still has to be brought there for the craft. */
  missing: [Material, number][];
  /** Orders already at work there. */
  queue: number;
}
/** Every own sector where a craft can be put together or start, the readiest first. */
export function spaceSites(st: PoliticalState, body: Body, col: Colony, bill: MaterialMap = PROBE_COST, style: VehicleStyle = 'mechanical'): SpaceSite[] {
  const shop = facilityOf(style);
  const out: SpaceSite[] = [];
  for (const sec of body.sectors) {
    if (sec.owner !== st.id) continue;
    const launchers = METHODS.filter((m) => m !== 'pad' && hasLauncher(sec, m));
    if (!(sec.buildings[shop] || sec.buildings.launchpad || launchers.length)) continue;
    out.push({
      sector: sec.index, floating: isOcean(body, sec), shop: !!sec.buildings[shop], pad: !!sec.buildings.launchpad, launchers,
      shopIssue: shopIssue(st, body, sec, style), padIssue: padIssue(st, body, sec), missing: missingAt(col, sec.index, bill),
      queue: col.yard?.orders.filter((o) => o.sector === sec.index).length ?? 0,
    });
  }
  const t = (s: SpaceSite) => s.missing.reduce((a, [, v]) => a + v, 0);
  return out.sort((a, b) => Number(!!a.shopIssue) - Number(!!b.shopIssue) || Number(b.pad) - Number(a.pad) || a.queue - b.queue || t(a) - t(b) || a.sector - b.sector);
}

export const launchElevation = (body: Body, sec: Sector): number => Math.max(0, (isOcean(body, sec) ? body.seaLevelM : sec.elevationM) + 5);
export function craftAt(state: GameState, body: Body, sec: Sector, craft: ReadyCraft): Spaceflight {
  const at = { ...probeAtSite(body, sectorCenter(sec.index, body.sectors.length), launchElevation(body, sec), timeAt(state.tick)), fuelKg: craft.fuelKg };
  if (!craft.kit || !craft.craft) return at;
  return {
    ...at, dryKg: craft.dryKg! + holdKg(craft.craft) + (hasLife(craft.kit) ? aboardKg(craft.kit, craft.kit.lifeDays) : 0), powerWh: craft.kit.capWh, kit: craft.kit,
    ...(hasLife(craft.kit) ? { life: { days: craft.kit.lifeDays, health: 1000, mass: true as const } } : {}),
  };
}
const tonnes = (m: MaterialMap): number => pairs(m).reduce((a, [, t]) => a + t, 0);
/** What a craft burns, and how much of it (t) it is to start with. */
export const propellantOf = (c: Pick<ReadyCraft, 'craft'>): Material => (c.craft ? (spaceStats(c.craft.look).burns ?? 'fuel') : 'fuel');
export const fillOf = (c: ReadyCraft): number => (c.kit ? Math.min(c.fill ?? Infinity, Math.floor(c.kit.tankKg / KG_PER_TONNE)) : PROBE_FUEL_T);
/** The craft as it will stand when everything asked for is aboard. */
export const loaded = (c: ReadyCraft): ReadyCraft => (c.kit && c.craft ? boarded({ ...c, fuelKg: fillOf(c) * KG_PER_TONNE, craft: { ...c.craft, cargo: c.want ?? c.craft.cargo } }) : c);
/** The craft with its settlers and their stores aboard. */
export function boarded(c: ReadyCraft): ReadyCraft {
  if (!c.pack || !c.kit || !c.craft) return c;
  const { folk, food, liquid } = c.pack;
  const had = c.craft.larder ?? { food: 0, liquid: 0 };
  const larder = { food: had.food + food, liquid: had.liquid + liquid };
  return { ...c, craft: { ...c.craft, ...(larder.food || larder.liquid ? { larder } : {}) }, kit: folk ? { ...c.kit, folk } : c.kit };
}
/** Everything in the hold when what was asked for is in (kg). */
export const packedKg = (c: ReadyCraft): number => (c.craft ? holdKg(loaded(c).craft!) : 0);
/** What still has to be brought to the craft: propellant and load (t). */
export function lacks(c: ReadyCraft): MaterialMap {
  const out: MaterialMap = {};
  if (!c.kit || !c.craft) return out;
  if (c.launch || c.fill !== undefined) addTo(out, propellantOf(c), Math.max(0, fillOf(c) - Math.floor(c.fuelKg / KG_PER_TONNE)));
  for (const [m, t] of pairs(c.want ?? {})) if (t > (c.craft.cargo[m] ?? 0)) addTo(out, m, t - (c.craft.cargo[m] ?? 0));
  return Object.fromEntries(pairs(out).filter(([, t]) => t > 0));
}
/**
 * UZAY-ARAÇ-1.1: spacecraft that wait for a laboratory: one that grows, or one that fills up with biomass the colony does not
 * have. Its crew stays, as it does for grown vehicles (3,000 people under the sea: the laboratory stood empty for 1,400 hours
 * beside a hundred days of food, and a probe waited for 40 t).
 */
export const yardLab = (col: Pick<Colony, 'yard' | 'stock'>): boolean =>
  !!col.yard && (col.yard.orders.some((o) => o.craft?.look.style === 'biological') || col.yard.ready.some((c) => (lacks(c).biomass ?? 0) > (col.stock.biomass ?? 0)));
/** A launcher takes a craft up to a weight: unless the player set the tank, it is filled as far as that goes. */
export function filled(c: ReadyCraft, via: LaunchMethod): ReadyCraft {
  if (via === 'pad' || !c.kit || c.fill !== undefined) return c;
  const room = LAUNCHER[via].maxKg - c.dryKg! - packedKg(c) - aboardKg({ ...c.kit, folk: c.pack?.folk ?? c.kit.folk ?? 0 }, c.kit.lifeDays);
  return { ...c, fill: Math.max(0, Math.min(fillOf(c), Math.floor(room / KG_PER_TONNE))) };
}
export interface LaunchOption {
  def: LauncherDef;
  /** Own sector with this launcher in working order, that of the craft first; null: none. */
  sector: number | null;
  /** Why the launcher is not at hand, and why the craft could not use it. */
  issue: string | null;
  flaw: string | null;
  shot: Shot | null;
  /** Propellant aboard at the start (t) and left in the parking orbit (kg); hardest pull (m/s²). */
  fillT: number;
  leftKg: number;
  pull: number;
  /** Hours at full power until it can throw. */
  prepH: number;
}
/** The four ways up for one craft (built or only designed), judged by really flying each. */
export function launchOptions(state: GameState, st: PoliticalState, body: Body, craft: ReadyCraft): LaunchOption[] {
  return METHODS.map((m) => {
    const def = LAUNCHER[m];
    const own = body.sectors.filter((s) => s.owner === st.id);
    const here = body.sectors[craft.sector];
    const good = [...(here ? [here] : []), ...own].find((s) => launcherIssue(st, body, s, m) === null);
    const standing = own.find((s) => hasLauncher(s, m));
    const c = loaded(filled(craft, m));
    const flight = craftAt(state, body, body.sectors[good?.index ?? craft.sector]!, c);
    const base = { def, sector: good?.index ?? null, issue: good ? null : launcherIssue(st, body, standing ?? here ?? own[0], m), fillT: fillOf(c) };
    if (m === 'pad') {
      const r = preflight(flight, craftEnvironment(body, flight));
      return { ...base, flaw: r.ok ? null : r.reason, shot: null, leftKg: r.ok ? r.parked.fuelKg : 0, pull: 0, prepH: 1 };
    }
    const a = aim(def, body, flight);
    return { ...base, flaw: a.ok ? null : a.reason, shot: a.ok ? a.shot : null, leftKg: a.ok ? a.result.parked.fuelKg : 0, pull: a.ok ? pullOf(def, a.shot.kms) : 0, prepH: a.ok ? Math.ceil((def.feed ? def.kw : a.shot.kwh) / def.kw) : 0 };
  });
}
/** A design as it would stand finished in a sector (nothing is built). */
export function asBuilt(state: GameState, st: PoliticalState, bp: Id, sector: number): ReadyCraft {
  const o = orderFor(state, st, bp);
  return { id: 0, sector, fuelKg: 0, craft: { ...o.craft, cargo: {} }, kit: kitOf(o.craft.look), dryKg: spaceStats(o.craft.look).dryKg };
}
/** Why a craft cannot start from where it stands (null: it can). Costly: it flies the whole ascent. */
export function flightIssue(state: GameState, body: Body, craft: ReadyCraft, via: LaunchMethod = 'pad'): string | null {
  const flight = craftAt(state, body, body.sectors[craft.sector]!, loaded(filled(craft, via)));
  if (via !== 'pad') {
    const a = aim(LAUNCHER[via], body, flight);
    return a.ok ? null : a.reason;
  }
  const r = preflight(flight, craftEnvironment(body, flight));
  return r.ok ? null : r.reason;
}

/** Why a design cannot be put together in a sector now (null: it can). */
export function designWhy(state: GameState, st: PoliticalState, body: Body, bp: Id, sector: number): string | null {
  const d = st.vehicles && latest(st.vehicles, bp);
  if (!d || d.cls !== 'space') return 'böyle bir uzay aracı tasarımı yok';
  return designIssues(state, st, d.cls, d.style, d.parts, d.mats, d.place, d.pieces)[0] ?? shopIssue(st, body, body.sectors[sector], d.style);
}
/** The designs a people can put together now, first those without a fault. */
export const bookOf = (st: PoliticalState) => spaceDesigns(st.vehicles);
const orderFor = (state: GameState, st: PoliticalState, bp: Id): Required<Pick<YardOrder, 'craft' | 'cost' | 'need'>> => {
  const d = latest(st.vehicles!, bp)!;
  const s = spaceStats(d);
  return { craft: { name: d.name, bp: d.id, rev: d.rev, look: lookOf(d, undefined, undefined) }, cost: s.cost, need: Math.max(1, s.work) };
};
export const billOf = (o: Pick<YardOrder, 'cost'>): MaterialMap => o.cost ?? PROBE_COST;

type Found = { st: PoliticalState; body: Body; col: Colony };
function find(state: GameState, issuer: Id, bodyId: Id): Found | null {
  const st = state.states.find((x) => x.id === issuer);
  const body = findBody(state, bodyId);
  const col = st?.life?.colonies.find((x) => x.bodyId === bodyId);
  return st && body && col ? { st, body, col } : null;
}

export function moveTicks(state: GameState, st: PoliticalState, body: Body, from: number, to: number): number | null {
  const d = roadsOf(state, body, st.id)(from, to);
  return d === null || d === 0 ? null : haulTicks(body, d) * HEAVY;
}

export function spaceIssue(state: GameState, issuer: Id, cmd: SpaceCommand): string | null {
  const at = find(state, issuer, cmd.bodyId);
  if (!at) return 'size ait uzay tesisi yok';
  const { st, body, col } = at;
  if (cmd.op === 'build') {
    const why = cmd.bp === undefined ? shopIssue(st, body, body.sectors[cmd.sector]) : designWhy(state, st, body, cmd.bp, cmd.sector);
    if (why) return why;
    if ((col.yard?.orders.length ?? 0) >= YARD_MAX) return `montaj sırası dolu (${YARD_MAX})`;
    return (col.yard?.ready.length ?? 0) >= READY_MAX ? `bekleyen araç yeri dolu (${READY_MAX}): birini fırlatın veya sökün` : null;
  }
  if (cmd.op === 'cancel') return col.yard?.orders.some((o) => o.id === cmd.order) ? null : 'böyle bir montaj emri yok';
  const craft = col.yard?.ready.find((c) => c.id === cmd.craft);
  if (!craft) return 'böyle hazır bir araç yok';
  if (cmd.op === 'hold') return craft.launch ? null : 'kalkış emri verilmemiş';
  if (craft.move) return 'araç taşınıyor';
  const held = craft.craft ? tonnes(craft.craft.cargo) : 0;
  const crowded = (cmd.op === 'scrap' || cmd.op === 'refit') && held > 0 && !craft.move && held > clearRoom(st, body, col, craft.sector) ? 'depoda yer yok: önce yük boşaltılmalı' : null;
  if (cmd.op === 'scrap') return craft.launch ? 'önce kalkış emrini durdurun' : crowded;
  if (cmd.op === 'refit') {
    if (craft.launch) return 'önce kalkış emrini durdurun';
    if (!craft.craft) return 'ilk sonda sabit bir tasarımdır, yenilenemez';
    if ((col.yard?.orders.length ?? 0) >= YARD_MAX) return `montaj sırası dolu (${YARD_MAX})`;
    const bp = latest(st.vehicles!, cmd.bp);
    if (bp && bp.id === craft.craft.bp && bp.rev === craft.craft.rev && !stageGone(st, craft)) return 'araç zaten bu revizyonda';
    return crowded ?? designWhy(state, st, body, cmd.bp, craft.sector);
  }
  if (cmd.op === 'load') {
    if (!craft.kit) return 'ilk sondanın iticisi paketlidir ve yük bölmesi yoktur';
    if (cmd.fuelT * KG_PER_TONNE > craft.kit.tankKg) return `depo ${Math.floor(craft.kit.tankKg / KG_PER_TONNE)} t alır`;
    const hold = spaceStats(craft.craft!.look).cargoKg;
    return tonnes(cmd.cargo) * KG_PER_TONNE + larderKg(craft.craft!.larder) + larderKg(craft.pack) > hold ? `yük bölmesi ${hold / KG_PER_TONNE} t alır` : null;
  }
  if (cmd.op === 'move') {
    if (craft.launch) return 'önce kalkış emrini durdurun';
    const sec = body.sectors[cmd.sector];
    if (!sec || sec.owner !== st.id) return 'hedef sektör sizin değil';
    if (sec.index === craft.sector) return 'araç zaten bu sektörde';
    return moveTicks(state, st, body, craft.sector, cmd.sector) === null ? 'bu sektöre taşıma yolu yok (arada geçilemeyen sektörler var)' : null;
  }
  if (craft.launch) return 'kalkış emri zaten verildi';
  if (cmd.op !== 'launch') return 'bilinmeyen emir';
  const via = cmd.via ?? 'pad';
  return launcherIssue(st, body, body.sectors[craft.sector], via) ?? flightIssue(state, body, craft, via);
}

/** Whether a craft came back without the take-off stage its plan has: a new one is built on, and paid for, as a rebuild. */
export const stageGone = (st: PoliticalState, c: Pick<ReadyCraft, 'craft' | 'kit'>): boolean => {
  const bp = c.craft && !c.kit?.boost ? latest(st.vehicles!, c.craft.bp) : undefined;
  return !!bp && !!spaceStats(bp).boost;
};
/** Room (t) where the hold of a craft would be cleared to. */
/** Tonnes the store a craft on this sector unloads into still takes. */
export const clearRoom = (st: PoliticalState, body: Body, col: Colony, sector: number): number => Math.max(0, roomOf(st, body, col, placeOn(st, body, sector), sector));

/** Pumps a craft dry and clears its hold onto its sector. */
function empty(st: PoliticalState, body: Body, col: Colony, c: ReadyCraft): void {
  if (!c.craft) return;
  const back: MaterialMap = { ...c.craft.cargo };
  addTo(back, propellantOf(c), Math.floor(c.fuelKg / KG_PER_TONNE));
  c.fuelKg = 0;
  c.craft = { ...c.craft, cargo: {} };
  delete c.fill;
  delete c.want;
  delete c.pack;
  // KOLONİ-1: rations that were still aboard go back to the larders.
  if (c.craft.larder) landStores(col, c.craft.larder.food, c.craft.larder.liquid * LIQUID_KG);
  delete c.craft.larder;
  if (body.sectors[c.sector]!.owner !== st.id) return;
  giveBack(col, tileStore(st, body, col, c.sector), back);
  book(col, 'probe', back);
}

/** Takes the launch order off a craft; what a launcher had stored for it is let go. */
function calm(c: ReadyCraft): void {
  delete c.launch;
  delete c.via;
  delete c.shot;
  delete c.kwh;
}

const tidy = (col: Colony): void => {
  if (col.yard && !col.yard.orders.length && !col.yard.ready.length && !col.yard.rest) delete col.yard;
};

export function applySpace(state: GameState, issuer: Id, cmd: SpaceCommand): void {
  const { st, body, col } = find(state, issuer, cmd.bodyId)!;
  const yard = (col.yard ??= { orders: [], ready: [] });
  if (cmd.op === 'build') yard.orders.push({ id: state.nextId++, sector: cmd.sector, work: 0, need: PROBE_WORK, ...(cmd.bp !== undefined ? orderFor(state, st, cmd.bp) : {}) });
  else if (cmd.op === 'cancel') {
    const o = yard.orders.find((x) => x.id === cmd.order)!;
    yard.orders = yard.orders.filter((x) => x !== o);
    // What stood on the bench goes back to where it stood, whole: nothing of the rebuild was paid yet.
    if (o.refit) yard.ready.push(o.refit);
  } else {
    const craft = yard.ready.find((c) => c.id === cmd.craft)!;
    if (cmd.op === 'launch') {
      craft.launch = true;
      if (cmd.via && cmd.via !== 'pad') {
        craft.via = cmd.via;
        const fill = filled(craft, cmd.via).fill;
        if (fill !== undefined) craft.fill = fill;
      }
    }
    else if (cmd.op === 'hold') {
      calm(craft);
      delete craft.wait;
    } else if (cmd.op === 'load') {
      craft.fill = cmd.fuelT;
      craft.want = { ...cmd.cargo };
      // Another weight is another throw.
      delete craft.shot;
    } else if (cmd.op === 'refit') {
      const next = orderFor(state, st, cmd.bp);
      const r = retrofitCost(craft.craft!.look, next.craft.look);
      empty(st, body, col, craft);
      yard.ready = yard.ready.filter((c) => c !== craft);
      yard.orders.push({ id: craft.id, sector: craft.sector, work: 0, need: Math.max(1, r.work), craft: next.craft, cost: r.cost, refit: craft });
    } else if (cmd.op === 'move') {
      craft.move = { to: cmd.sector, at: state.tick + moveTicks(state, st, body, craft.sector, cmd.sector)! };
      // What it waited for was there; the new place is looked at when it stands on it.
      delete craft.wait;
    }
    else {
      yard.ready = yard.ready.filter((c) => c !== craft);
      // What comes back lies where it was taken apart; the rest is spent work. Nothing is left on ground that was lost.
      const back: MaterialMap = {};
      if (craft.craft) {
        empty(st, body, col, craft);
        for (const [m, t] of pairs(spaceStats(craft.craft.look).cost)) addTo(back, m, Math.floor((t * SCRAP_PERMILLE) / 1000));
      } else for (const [m, t] of pairs(PROBE_COST)) addTo(back, m, m === 'fuel' ? Math.floor(craft.fuelKg / KG_PER_TONNE) : Math.floor((t * SCRAP_PERMILLE) / 1000));
      if (body.sectors[craft.sector]!.owner === st.id) {
        giveBack(col, tileStore(st, body, col, craft.sector), back);
        book(col, 'probe', back);
      }
    }
  }
  tidy(col);
}

/** YÖRÜNGE-1's order by sector, as the same steps of the yard. One probe at a time, as it was. */
export function probeCommand(state: GameState, issuer: Id, cmd: ProbeCommand): SpaceCommand | string {
  const at = find(state, issuer, cmd.bodyId);
  const sec = at?.body.sectors[cmd.sector];
  if (!at || !sec || sec.owner !== issuer) return 'size ait sonda tesisi yok';
  const { st, body, col } = at;
  const base = { type: 'space' as const, bodyId: cmd.bodyId };
  if (cmd.op === 'assemble') {
    const why = padIssue(st, body, sec);
    if (why) return why;
    return col.yard?.orders.length || col.yard?.ready.some((c) => !c.launch || c.sector === cmd.sector) ? 'kolonide bir sonda zaten hazırlanıyor' : { ...base, op: 'build', sector: cmd.sector };
  }
  if (cmd.op === 'cancel') {
    const o = col.yard?.orders.find((x) => x.sector === cmd.sector);
    return o ? { ...base, op: 'cancel', order: o.id } : 'bu sektörde iptal edilebilir montaj yok';
  }
  const c = col.yard?.ready.find((x) => x.sector === cmd.sector && !x.move);
  return c ? { ...base, op: 'launch', craft: c.id } : 'atölyedeki sonda henüz tamamlanmadı';
}
export function probeIssue(state: GameState, issuer: Id, cmd: ProbeCommand): string | null {
  const c = probeCommand(state, issuer, cmd);
  return typeof c === 'string' ? c : spaceIssue(state, issuer, c);
}

/** Tonnes the orders of a colony still have to find (raises what its mines and plants work toward). */
export function yardNeed(col: Colony, m: Material): number {
  let t = 0;
  for (const o of col.yard?.orders ?? []) t += billOf(o)[m] ?? 0;
  for (const c of col.yard?.ready ?? []) if (c.kit) t += lacks(c)[m] ?? 0;
  return t;
}
export interface YardStaff {
  industry: number;
  science: number;
}
/** Whether something is about to start from a sector: only then does its pad draw power. */
export const padBusy = (col: Colony, sector: number): boolean => !!col.yard?.ready.some((c) => c.sector === sector && c.launch && !c.via && !c.move);
/** Electricity a sector's launchers draw to be made ready (kW): one craft at a time on each. */
export function throwKw(col: Colony, sector: number): number {
  let kw = 0;
  if (col.yard) for (const m of METHODS) if (m !== 'pad' && col.yard.ready.some((c) => c.sector === sector && c.launch && c.via === m && c.shot)) kw += LAUNCHER[m].kw;
  return kw;
}

export function yardHour(state: GameState, st: PoliticalState, body: Body, col: Colony, staff: YardStaff, grid: GridResult, caps?: LarderCaps): void {
  const yard = col.yard;
  if (!yard) return;
  if (yard.rest) {
    for (const [k, t] of Object.entries(yard.rest)) if (t <= state.tick) delete yard.rest[k];
    if (!Object.keys(yard.rest).length) delete yard.rest;
  }
  const busy = new Set<number>();
  for (const o of [...yard.orders]) {
    // One craft at a time per yard: the next order of a sector waits for the one before.
    if (busy.has(o.sector)) {
      o.wait = 'bu sektörde önceki montajı bekliyor';
      delete o.rate;
      continue;
    }
    busy.add(o.sector);
    assemble(state, st, body, col, o, staff, grid);
  }
  for (const c of [...yard.ready]) {
    if (c.move) {
      if (state.tick >= c.move.at) {
        c.sector = c.move.to;
        delete c.move;
      }
      continue;
    }
    if (caps && c.craft?.larder) ashore(col, c.craft, caps);
    const full = c.kit ? loadHour(st, body, col, c) : true;
    if (c.launch && c.via) throwHour(state, st, body, col, c, LAUNCHER[c.via], staff, grid, full);
    else if (c.launch) launchHour(state, st, body, col, c, staff.industry, grid, full);
  }
  tidy(col);
}

/** Rations and liquid (kg) that come ashore, in the books of the colony. */
export function landStores(col: Colony, food: number, liquidKg: number): void {
  col.food += food;
  moveSolvent(col, liquidKg);
  bookLife('colony', col.bodyId, 'ashore', food * RATION_KG, liquidKg);
}
/** Room of the larders (rations) and cisterns (kg) of a colony. */
export interface LarderCaps { food: number; liquidKg: number }
/** Rations and liquid in a hold go into the larders of the colony as far as those have room; the rest keeps aboard. */
export function ashore(col: Colony, c: CraftData, caps: LarderCaps): void {
  const l = c.larder!;
  const food = Math.max(0, Math.min(l.food, caps.food - col.food));
  // Whole portions, as many as the cisterns still take.
  const liquid = Math.max(0, Math.min(l.liquid, Math.floor((caps.liquidKg - solventKg(col)) / LIQUID_KG)));
  landStores(col, food, liquid * LIQUID_KG);
  const left = { food: l.food - food, liquid: l.liquid - liquid };
  if (left.food || left.liquid) c.larder = left;
  else delete c.larder;
}

/** Brings what lies in the sector aboard, tonne by tonne; true: everything asked for is in. */
function loadHour(st: PoliticalState, body: Body, col: Colony, c: ReadyCraft): boolean {
  const sec = body.sectors[c.sector]!;
  if (!c.craft || sec.owner !== st.id) return false;
  const fuel = propellantOf(c);
  const cargo = { ...c.craft.cargo };
  const back: MaterialMap = {};
  if (c.fill !== undefined) {
    const over = Math.floor(c.fuelKg / KG_PER_TONNE) - fillOf(c);
    if (over > 0) {
      c.fuelKg -= over * KG_PER_TONNE;
      addTo(back, fuel, over);
    }
  }
  // ASTEROİT-1: a hold is cleared only as far as the store there has room; the rest waits aboard.
  let room = c.want && tonnes(cargo) ? clearRoom(st, body, col, c.sector) : 0;
  let stuck = false;
  if (c.want) for (const [m, t] of pairs(cargo)) {
    const over = Math.min(room, t - (c.want[m] ?? 0));
    if (t > (c.want[m] ?? 0) && over < t - (c.want[m] ?? 0)) stuck = true;
    if (over <= 0) continue;
    room -= over;
    addTo(back, m, over);
    cargo[m] = t - over;
    if (!cargo[m]) delete cargo[m];
  }
  if (tonnes(back)) {
    giveBack(col, tileStore(st, body, col, c.sector), back);
    book(col, 'probe', back);
  }
  c.craft = { ...c.craft, cargo };
  for (const [m, t] of pairs(lacks(c))) {
    const got = useAt(col, c.sector, m, Math.min(t, Math.floor(lies(col, c.sector, m))));
    if (got) book(col, 'probe', { [m]: got }, -1);
    // The tank first: the same stuff may be asked for as a load too.
    const tank = m === fuel ? Math.min(got, Math.max(0, fillOf(c) - Math.floor(c.fuelKg / KG_PER_TONNE))) : 0;
    c.fuelKg += tank * KG_PER_TONNE;
    if (got > tank) cargo[m] = (cargo[m] ?? 0) + got - tank;
    if (t > got) askAt(st, body, col, c.sector, m, t - got);
  }
  const left = pairs(lacks(c));
  if (stuck) c.wait = 'depoda yer yok: yük araçta bekliyor';
  else if (left.length) c.wait = left[0]![0] === fuel ? `itici doluyor: ${Math.floor(c.fuelKg / KG_PER_TONNE)}/${fillOf(c)} t` : 'yük bekleniyor';
  else delete c.wait;
  return !left.length && !stuck;
}

function assemble(state: GameState, st: PoliticalState, body: Body, col: Colony, o: YardOrder, staff: YardStaff, grid: GridResult): void {
  const sec = body.sectors[o.sector]!;
  const style = o.craft?.look.style ?? 'mechanical';
  const bill = billOf(o);
  // A biolab grows on science workers and the laboratory's power, as it does for the other grown vehicles.
  const staffing = style === 'biological' ? staff.science : staff.industry;
  const power = powerAt(grid, sec.index, style === 'biological' ? 'lab' : 'workshop');
  const missing = missingAt(col, sec.index, bill);
  const shop = shopIssue(st, body, sec, style);
  const wait = shop ?? (staffing < 50 ? 'montaj işçi bekliyor' : power < 100 ? `${shopName(style)} enerji bekliyor` : null);
  if (missing.length && !shop) for (const [m, t] of missing) askMore(st, body, col, sec.index, m, t);
  if (wait || missing.length) {
    o.wait = wait ?? `malzeme bekliyor: ${missing.length} kalem eksik`;
    delete o.rate;
    return;
  }
  delete o.wait;
  o.rate = Math.max(1, Math.floor((200 * staffing * power * (1000 - sec.damage)) / 1e9));
  o.work = Math.min(o.need, o.work + o.rate);
  if (o.work < o.need) return;
  const q = o.craft ? qualityMix(col, bill) : undefined;
  for (const [m, t] of pairs(bill)) useAt(col, sec.index, m, t);
  // The hull and its packaged propellant become one physical craft. Both were debited from stores.
  book(col, 'probe', bill, -1);
  const yard = col.yard!;
  yard.orders = yard.orders.filter((x) => x !== o);
  if (!o.craft) return void yard.ready.push({ id: o.id, sector: o.sector, fuelKg: PROBE_FUEL_T * KG_PER_TONNE });
  // The quality of what it was made of is settled now; a rebuilt craft keeps that of its first building for what stayed.
  const look: VehicleLook = { ...o.craft.look, ...(o.refit?.craft?.look.q ?? q ? { q: o.refit?.craft?.look.q ?? q! } : {}) };
  yard.ready.push({ id: o.id, sector: o.sector, fuelKg: 0, craft: { ...o.craft, look, cargo: {} }, kit: kitOf(look, look.q), dryKg: spaceStats(look, look.q).dryKg });
}

const stores = (kit: CraftKit | undefined): number => (kit ? mouths(kit) * kit.lifeDays : 0);
/** Rations and liquid (kg) a craft takes at its start: for the way, and for those it lands. */
interface Provisions { food: number; liquidKg: number }
const provisions = (c: ReadyCraft): Provisions => {
  const days = stores(c.kit) + (c.pack?.folk ?? 0) * (c.kit?.lifeDays ?? 0);
  return { food: Math.ceil(days) + (c.pack?.food ?? 0), liquidKg: cabinLiquidKg(days) + (c.pack?.liquid ?? 0) * LIQUID_KG };
};
const hungry = (col: Colony, p: Provisions): boolean => p.food > col.food / 4 || p.liquidKg > solventKg(col) / 4;
/** KOLONİ-1: settlers leave a colony only if it has them to spare (those of a craft or in training are already elsewhere). */
const folkWait = (state: GameState, st: PoliticalState, body: Body, col: Colony, c: ReadyCraft): string | null => {
  const free = body.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0) - reservedCrew(state, st, col);
  return (c.pack?.folk ?? 0) > free ? `yolcu bekleniyor: ${c.pack!.folk} kişi gerekli, boşta ${Math.max(0, free)}` : null;
};
const HUNGRY = 'kumanya bekleniyor: koloninin besini veya sıvısı az';

/** An hour of a craft on a launcher: it is loaded, the launcher is fed and charged from the grid, then it throws once. */
function throwHour(state: GameState, st: PoliticalState, body: Body, col: Colony, craft: ReadyCraft, d: LauncherDef, staff: YardStaff, grid: GridResult, full: boolean): void {
  const sec = body.sectors[craft.sector]!;
  const yard = col.yard!;
  const key = `${d.id}@${sec.index}`;
  const name = d.name.toLocaleLowerCase('tr');
  const issue = launcherIssue(st, body, sec, d.id);
  const rest = yard.rest?.[key] ?? 0;
  const first = yard.ready.find((c) => c.launch && c.via === d.id && c.sector === sec.index && !c.move);
  const wait = issue ?? (first !== craft ? `${name} için sırada: önce #${first!.id}` : rest > state.tick ? `${name} atıştan sonra toparlanıyor: ~${Math.ceil((rest - state.tick) / 60)} sa` : null);
  if (wait) return void (craft.wait = wait);
  if (!full) return;
  const stand = craftAt(state, body, sec, boarded(craft));
  if (!craft.shot) {
    const a = aim(d, body, stand);
    if (!a.ok) {
      craft.wait = a.reason;
      return calm(craft);
    }
    craft.shot = a.shot;
    craft.kwh = 0;
  }
  const shot = craft.shot;
  const staffing = d.id === 'cata' ? staff.science : staff.industry;
  const power = powerAt(grid, sec.index, 'launchpad');
  // What burns or contracts gives the push itself; the grid then only runs pumps and valves for an hour.
  const need = d.feed ? d.kw : shot.kwh;
  craft.kwh = Math.min(need, (craft.kwh ?? 0) + Math.floor((d.kw * staffing * power) / 1e6));
  const lies0 = d.feed ? Math.floor(lies(col, sec.index, d.feed.m)) : 0;
  if (d.feed && lies0 < shot.feed) askMore(st, body, col, sec.index, d.feed.m, shot.feed - lies0);
  const food = provisions(craft);
  const slow = folkWait(state, st, body, col, craft) ?? (hungry(col, food) ? HUNGRY : staffing < 50 ? `${name} işçi bekliyor` : power < 100 ? `${name} enerji bekliyor`
    : d.feed && lies0 < shot.feed ? `${name} dolumu bekliyor: ${lies0}/${shot.feed} t` : craft.kwh < need ? `enerji bankası doluyor: %${Math.floor((100 * craft.kwh) / need)}` : null);
  if (slow) return void (craft.wait = slow);
  const flight = thrown(stand, body, realKms(d, shot, craft.id), shot.up);
  const result = preflight(flight, craftEnvironment(body, flight));
  if (!result.ok) {
    craft.wait = result.reason;
    return calm(craft);
  }
  if (d.feed) {
    useAt(col, sec.index, d.feed.m, shot.feed);
    book(col, 'probe', { [d.feed.m]: shot.feed }, -1);
  }
  if (d.restH) (yard.rest ??= {})[key] = state.tick + d.restH * 60;
  depart(state, st, body, col, craft, flight, food);
}

function launchHour(state: GameState, st: PoliticalState, body: Body, col: Colony, craft: ReadyCraft, staffing: number, grid: GridResult, full: boolean): void {
  const sec = body.sectors[craft.sector]!;
  const power = powerAt(grid, sec.index, 'launchpad');
  const wh = Math.floor((POWER_KW.launchpad * staffing * power) / 1000);
  if (!full && !padIssue(st, body, sec)) return;
  const kit = craft.kit;
  const food = provisions(craft);
  // A kit starts with its batteries charged, like the craft that carries it.
  const charge = kit?.capWh ?? PROBE_BATTERY_WH;
  const wait = padIssue(st, body, sec) ?? folkWait(state, st, body, col, craft) ?? (hungry(col, food) ? HUNGRY : staffing < 50 ? 'rampa işçi bekliyor' : power < 100 ? 'rampa enerji bekliyor' : wh < charge ? 'sonda bataryası için yeterli şebeke enerjisi bekleniyor' : null);
  if (wait) {
    craft.wait = wait;
    return;
  }
  const flight = craftAt(state, body, sec, boarded(craft));
  const result = preflight(flight, craftEnvironment(body, flight));
  if (!result.ok) {
    craft.wait = result.reason;
    calm(craft);
    return;
  }
  depart(state, st, body, col, craft, flight, food);
}
function depart(state: GameState, st: PoliticalState, body: Body, col: Colony, craft: ReadyCraft, flight: Spaceflight, food: Provisions): void {
  const kit = craft.kit;
  // KOLONİ-1: here, once, the settlers and their stores leave the books of the colony.
  if (craft.pack?.folk) distributePopulation(body, st.id, -craft.pack.folk);
  const aboard = boarded(craft).craft;
  // Its mining order follows it: in flight it is a unit with a number of its own.
  const run = st.runs?.find((r) => r.craft === craft.id);
  if (run) run.craft = state.nextId;
  const voyage = st.voyages?.find((r) => r.craft === craft.id);
  if (voyage) voyage.craft = state.nextId;
  col.food -= food.food;
  moveSolvent(col, -food.liquidKg);
  bookLife('colony', col.bodyId, 'aboard', -food.food * RATION_KG, -food.liquidKg);
  state.units.push({
    ...(aboard ? { craft: { ...aboard, home: body.id } } : {}), ...(kit?.crew ? { crew: kit.crew } : {}),
    id: state.nextId++, owner: st.id, kind: 'satellite', bodyId: body.id, layer: 'orbit', speed: 0,
    orbitPeriodS: 0, targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1,
    angle: atan2Turns(flight.position.y, flight.position.x), altitudeKm: launchElevation(body, body.sectors[craft.sector]!) / 1000, spaceflight: flight,
  });
  col.yard!.ready = col.yard!.ready.filter((c) => c !== craft);
}

/** UZAY-ARAÇ-1 D: a craft that stands in a sector of its own state goes back to the yard there: hold unloaded, tank as it is. */
export function takeBack(col: Colony, u: Unit): void {
  const s = u.spaceflight!;
  const cargo = u.craft!.cargo;
  const { folk: _folk, ...kit } = s.kit!;
  const { home: _home, work: _work, ...craft } = u.craft!;
  // What the cabin did not use up goes back to the larders (of a craft that started before stores were weighed nothing is known of it).
  if (s.life?.mass) {
    const left = mouths(s.kit!) * s.life.days;
    landStores(col, Math.floor(left + 1e-6), Math.floor((left * LIQUID_KG) / 5 + 1e-6));
  }
  (col.yard ??= { orders: [], ready: [] }).ready.push({ id: u.id, sector: s.landed!.sector, fuelKg: Math.floor(s.fuelKg), craft: { ...craft, cargo }, kit, dryKg: Math.round((s.dryKg - holdKg(craft) - lifeKg(s)) * 1000) / 1000, want: {} });
}

export const packOk = (p: unknown): p is Pack => larderOk(p) && Number.isSafeInteger((p as Pack).folk) && (p as Pack).folk >= 0 && (p as Pack).folk <= 1000;

/** What is wrong with a stored yard (empty: nothing). */
export function yardErrors(v: unknown, sectors: number, nextId: number): string[] {
  const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
  const int = (x: unknown, lo: number, hi: number): boolean => Number.isSafeInteger(x) && (x as number) >= lo && (x as number) <= hi;
  const text = (x: unknown) => x === undefined || (typeof x === 'string' && x.length <= 200);
  if (!obj(v) || !Array.isArray(v.orders) || !Array.isArray(v.ready) || !v.orders.length && !v.ready.length && !v.rest || v.orders.length > YARD_MAX || v.ready.length > READY_MAX + YARD_MAX) return ['bad space yard'];
  const out: string[] = [];
  const craftOk = (c: Record<string, unknown>): boolean => (c.craft === undefined
    ? c.kit === undefined && c.dryKg === undefined && c.fill === undefined && c.want === undefined && c.pack === undefined
    : obj(c.craft) && cargoShape(c.craft.cargo) && validKit(c.kit) && typeof c.dryKg === 'number' && c.dryKg > 0 && c.dryKg < 1e7 && (c.fill === undefined || int(c.fill, 0, 1e6)) && (c.want === undefined || cargoShape(c.want)) && (c.craft.larder === undefined || larderOk(c.craft.larder)) && (c.pack === undefined || packOk(c.pack)));
  if (v.rest !== undefined && !(obj(v.rest) && Object.keys(v.rest).length > 0 && Object.entries(v.rest).every(([k, t]) => /^(ramp|rail|cata)@\d{1,4}$/.test(k) && Number(k.split('@')[1]) < sectors && int(t, 0, 1e12)))) out.push('bad launcher rest');
  const shotOk = (c: Record<string, unknown>): boolean => (c.via === undefined ? c.shot === undefined && c.kwh === undefined : c.via !== 'pad' && isMethod(c.via) && c.launch === true && c.kit !== undefined && (c.kwh === undefined || int(c.kwh, 0, 1e9))
    && (c.shot === undefined || (obj(c.shot) && [c.shot.kms, c.shot.up].every((x) => typeof x === 'number' && x > 0 && x < 100) && int(c.shot.kwh, 0, 1e9) && int(c.shot.feed, 0, 1e6))));
  const ids = new Set<unknown>();
  for (const o of v.orders as unknown[]) {
    if (!obj(o) || !int(o.id, 1, nextId - 1) || ids.has(o.id) || !int(o.sector, 0, sectors - 1) || !int(o.need, 1, 1e7) || !int(o.work, 0, (o.need as number) - 1) || (o.rate !== undefined && !int(o.rate, 1, 1e6)) || !text(o.wait)
      || (o.craft === undefined) !== (o.cost === undefined) || (o.cost !== undefined && !cargoShape(o.cost)) || (o.refit !== undefined && (!obj(o.refit) || o.refit.id !== o.id || o.refit.launch !== undefined || !craftOk(o.refit) || !o.refit.craft))) out.push('bad spacecraft order');
    else ids.add(o.id);
  }
  for (const c of v.ready as unknown[]) {
    const m = obj(c) ? c.move : undefined;
    if (!obj(c) || !craftOk(c) || !shotOk(c) || !int(c.id, 1, nextId - 1) || ids.has(c.id) || !int(c.sector, 0, sectors - 1) || typeof c.fuelKg !== 'number' || !(c.fuelKg >= 0 && c.fuelKg <= 1e9) || (c.launch !== undefined && c.launch !== true) || !text(c.wait)
      || (m !== undefined && (!obj(m) || !int(m.to, 0, sectors - 1) || !int(m.at, 0, 1e12)))) out.push('bad ready craft');
    else ids.add(c.id);
  }
  return out;
}
