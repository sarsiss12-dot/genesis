/**
 * UZAY-ARAÇ-1: the space yard of a colony (DEC-0128). A craft is put together at a facility from what lies there; when it is
 * done it is a thing of its own standing in that sector: it can wait there without blocking anything, be brought to another
 * sector, be taken apart, or be given a launch order. A lost pad or workshop therefore never locks it.
 */
import { hasLife, mouths, type CraftData } from './craft';
import { qualityMix } from './designCore';
import { atan2Turns } from './dmath';
import { isOcean, sectorCenter } from './coords';
import { POWER_KW, powerAt, type GridResult } from './economy';
import { findBody, timeAt } from './orbit';
import { craftEnvironment, preflight, probeAtSite, PROBE_BATTERY_WH, PROBE_FUEL_T } from './probeFlight';
import { kitOf, spaceStats } from './spaceDesign';
import { designIssues, facilityOf, latest, lookOf, retrofitCost, spaceDesigns } from './vehicles';
import { hasTech } from './researchState';
import { haulTicks, roadsOf } from './haul';
import { addTo, askAt, book, giveBack, lies, pairs, tileStore, useAt } from './stores';
import { KG_PER_TONNE, validKit, type CraftKit, type Spaceflight } from './spaceflight';
import { MATERIALS } from './types';
import type { Body, Colony, GameState, Id, Material, MaterialMap, PoliticalState, Sector, VehicleLook, VehicleStyle } from './types';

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
}
export interface Yard {
  orders: YardOrder[];
  ready: ReadyCraft[];
}

export type SpaceCommand = { type: 'space'; bodyId: Id } & (
  | { op: 'build'; sector: number; bp?: Id }
  | { op: 'refit'; craft: Id; bp: Id }
  | { op: 'load'; craft: Id; fuelT: number; cargo: MaterialMap }
  | { op: 'cancel'; order: Id }
  | { op: 'scrap' | 'launch' | 'hold'; craft: Id }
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
    case 'scrap':
    case 'launch':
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
export function padIssue(st: PoliticalState, body: Body, sec: Sector | undefined): string | null {
  if (!hasTech(st, 'C_LAUNCH')) return 'araştırma gerekli: Basit fırlatma';
  if (!sec || body.surfaceKind !== 'rocky' || sec.owner !== st.id) return 'size ait bir sektör gerekli';
  if (!sec.buildings.launchpad) return 'bu sektörde fırlatma rampası yok';
  if (sec.damage > 250) return 'fırlatma rampası hasarlı: onarım gerekli';
  return null;
}
export const missingAt = (col: Colony, sector: number, bill: MaterialMap): [Material, number][] =>
  pairs(bill).map(([m, t]) => [m, t - lies(col, sector, m)] as [Material, number]).filter(([, t]) => t > 0);

export interface SpaceSite {
  sector: number;
  floating: boolean;
  shop: boolean;
  pad: boolean;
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
    if (sec.owner !== st.id || !(sec.buildings[shop] || sec.buildings.launchpad)) continue;
    out.push({
      sector: sec.index, floating: isOcean(body, sec), shop: !!sec.buildings[shop], pad: !!sec.buildings.launchpad,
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
    ...at, dryKg: craft.dryKg! + tonnes(craft.craft.cargo) * KG_PER_TONNE, powerWh: craft.kit.capWh, kit: craft.kit,
    ...(hasLife(craft.kit) ? { life: { days: craft.kit.lifeDays, health: 1000 } } : {}),
  };
}
const tonnes = (m: MaterialMap): number => pairs(m).reduce((a, [, t]) => a + t, 0);
/** What a craft burns, and how much of it (t) it is to start with. */
export const propellantOf = (c: Pick<ReadyCraft, 'craft'>): Material => (c.craft ? (spaceStats(c.craft.look).burns ?? 'fuel') : 'fuel');
export const fillOf = (c: ReadyCraft): number => (c.kit ? Math.min(c.fill ?? Infinity, Math.floor(c.kit.tankKg / KG_PER_TONNE)) : PROBE_FUEL_T);
/** The craft as it will stand when everything asked for is aboard. */
export const loaded = (c: ReadyCraft): ReadyCraft => (c.kit && c.craft ? { ...c, fuelKg: fillOf(c) * KG_PER_TONNE, craft: { ...c.craft, cargo: c.want ?? c.craft.cargo } } : c);
/** What still has to be brought to the craft: propellant and load (t). */
export function lacks(c: ReadyCraft): MaterialMap {
  const out: MaterialMap = {};
  if (!c.kit || !c.craft) return out;
  if (c.launch || c.fill !== undefined) addTo(out, propellantOf(c), Math.max(0, fillOf(c) - Math.floor(c.fuelKg / KG_PER_TONNE)));
  for (const [m, t] of pairs(c.want ?? {})) if (t > (c.craft.cargo[m] ?? 0)) addTo(out, m, t - (c.craft.cargo[m] ?? 0));
  return Object.fromEntries(pairs(out).filter(([, t]) => t > 0));
}
/** Why a craft cannot start from where it stands (null: it can). Costly: it flies the whole ascent. */
export function flightIssue(state: GameState, body: Body, craft: ReadyCraft): string | null {
  const flight = craftAt(state, body, body.sectors[craft.sector]!, loaded(craft));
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
  if (cmd.op === 'scrap') return craft.launch ? 'önce kalkış emrini durdurun' : null;
  if (cmd.op === 'refit') {
    if (craft.launch) return 'önce kalkış emrini durdurun';
    if (!craft.craft) return 'ilk sonda sabit bir tasarımdır, yenilenemez';
    if ((col.yard?.orders.length ?? 0) >= YARD_MAX) return `montaj sırası dolu (${YARD_MAX})`;
    const bp = latest(st.vehicles!, cmd.bp);
    if (bp && bp.id === craft.craft.bp && bp.rev === craft.craft.rev) return 'araç zaten bu revizyonda';
    return designWhy(state, st, body, cmd.bp, craft.sector);
  }
  if (cmd.op === 'load') {
    if (!craft.kit) return 'ilk sondanın iticisi paketlidir ve yük bölmesi yoktur';
    if (cmd.fuelT * KG_PER_TONNE > craft.kit.tankKg) return `depo ${Math.floor(craft.kit.tankKg / KG_PER_TONNE)} t alır`;
    const hold = spaceStats(craft.craft!.look).cargoKg;
    return tonnes(cmd.cargo) * KG_PER_TONNE > hold ? `yük bölmesi ${hold / KG_PER_TONNE} t alır` : null;
  }
  if (cmd.op === 'move') {
    if (craft.launch) return 'önce kalkış emrini durdurun';
    const sec = body.sectors[cmd.sector];
    if (!sec || sec.owner !== st.id) return 'hedef sektör sizin değil';
    if (sec.index === craft.sector) return 'araç zaten bu sektörde';
    return moveTicks(state, st, body, craft.sector, cmd.sector) === null ? 'bu sektöre taşıma yolu yok (arada geçilemeyen sektörler var)' : null;
  }
  if (craft.launch) return 'kalkış emri zaten verildi';
  return padIssue(st, body, body.sectors[craft.sector]) ?? flightIssue(state, body, craft);
}

/** Pumps a craft dry and clears its hold onto its sector. */
function empty(st: PoliticalState, body: Body, col: Colony, c: ReadyCraft): void {
  if (!c.craft) return;
  const back: MaterialMap = { ...c.craft.cargo };
  addTo(back, propellantOf(c), Math.floor(c.fuelKg / KG_PER_TONNE));
  c.fuelKg = 0;
  c.craft = { ...c.craft, cargo: {} };
  delete c.fill;
  delete c.want;
  if (body.sectors[c.sector]!.owner !== st.id) return;
  giveBack(col, tileStore(st, body, col, c.sector), back);
  book(col, 'probe', back);
}

const tidy = (col: Colony): void => {
  if (col.yard && !col.yard.orders.length && !col.yard.ready.length) delete col.yard;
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
    if (cmd.op === 'launch') craft.launch = true;
    else if (cmd.op === 'hold') {
      delete craft.launch;
      delete craft.wait;
    } else if (cmd.op === 'load') {
      craft.fill = cmd.fuelT;
      craft.want = { ...cmd.cargo };
    } else if (cmd.op === 'refit') {
      const next = orderFor(state, st, cmd.bp);
      const r = retrofitCost(craft.craft!.look, next.craft.look);
      empty(st, body, col, craft);
      yard.ready = yard.ready.filter((c) => c !== craft);
      yard.orders.push({ id: craft.id, sector: craft.sector, work: 0, need: Math.max(1, r.work), craft: next.craft, cost: r.cost, refit: craft });
    } else if (cmd.op === 'move') craft.move = { to: cmd.sector, at: state.tick + moveTicks(state, st, body, craft.sector, cmd.sector)! };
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
export const padBusy = (col: Colony, sector: number): boolean => !!col.yard?.ready.some((c) => c.sector === sector && c.launch && !c.move);

export function yardHour(state: GameState, st: PoliticalState, body: Body, col: Colony, staff: YardStaff, grid: GridResult): void {
  const yard = col.yard;
  if (!yard) return;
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
    const full = c.kit ? loadHour(st, body, col, c) : true;
    if (c.launch) launchHour(state, st, body, col, c, staff.industry, grid, full);
  }
  tidy(col);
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
  if (c.want) for (const [m, t] of pairs(cargo)) {
    const over = t - (c.want[m] ?? 0);
    if (over <= 0) continue;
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
  if (left.length) c.wait = left[0]![0] === fuel ? `itici doluyor: ${Math.floor(c.fuelKg / KG_PER_TONNE)}/${fillOf(c)} t` : 'yük bekleniyor';
  else delete c.wait;
  return !left.length;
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
  if (missing.length && !shop) for (const [m, t] of missing) askAt(st, body, col, sec.index, m, t);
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

function launchHour(state: GameState, st: PoliticalState, body: Body, col: Colony, craft: ReadyCraft, staffing: number, grid: GridResult, full: boolean): void {
  const sec = body.sectors[craft.sector]!;
  const power = powerAt(grid, sec.index, 'launchpad');
  const wh = Math.floor((POWER_KW.launchpad * staffing * power) / 1000);
  if (!full && !padIssue(st, body, sec)) return;
  const kit = craft.kit;
  const food = kit ? mouths(kit) * kit.lifeDays : 0;
  const wait = padIssue(st, body, sec) ?? (kit && food > Math.min(col.food, col.liquid) / 4 ? 'kumanya bekleniyor: koloninin besini veya sıvısı az' : staffing < 50 ? 'rampa işçi bekliyor' : power < 100 ? 'rampa enerji bekliyor' : wh < (kit?.capWh ?? PROBE_BATTERY_WH) ? 'sonda bataryası için yeterli şebeke enerjisi bekleniyor' : null);
  if (wait) {
    craft.wait = wait;
    return;
  }
  const flight = craftAt(state, body, sec, craft);
  const result = preflight(flight, craftEnvironment(body, flight));
  if (!result.ok) {
    craft.wait = result.reason;
    delete craft.launch;
    return;
  }
  col.food -= food;
  col.liquid -= food;
  state.units.push({
    ...(craft.craft ? { craft: { ...craft.craft, home: body.id } } : {}), ...(kit?.crew ? { crew: kit.crew } : {}),
    id: state.nextId++, owner: st.id, kind: 'satellite', bodyId: body.id, layer: 'orbit', speed: 0,
    orbitPeriodS: 0, targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1,
    angle: atan2Turns(flight.position.y, flight.position.x), altitudeKm: launchElevation(body, sec) / 1000, spaceflight: flight,
  });
  col.yard!.ready = col.yard!.ready.filter((c) => c !== craft);
}

/** What is wrong with a stored yard (empty: nothing). */
export function yardErrors(v: unknown, sectors: number, nextId: number): string[] {
  const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
  const int = (x: unknown, lo: number, hi: number): boolean => Number.isSafeInteger(x) && (x as number) >= lo && (x as number) <= hi;
  const text = (x: unknown) => x === undefined || (typeof x === 'string' && x.length <= 200);
  if (!obj(v) || !Array.isArray(v.orders) || !Array.isArray(v.ready) || !v.orders.length && !v.ready.length || v.orders.length > YARD_MAX || v.ready.length > READY_MAX + YARD_MAX) return ['bad space yard'];
  const out: string[] = [];
  const craftOk = (c: Record<string, unknown>): boolean => (c.craft === undefined
    ? c.kit === undefined && c.dryKg === undefined && c.fill === undefined && c.want === undefined
    : obj(c.craft) && cargoShape(c.craft.cargo) && validKit(c.kit) && typeof c.dryKg === 'number' && c.dryKg > 0 && c.dryKg < 1e7 && (c.fill === undefined || int(c.fill, 0, 1e6)) && (c.want === undefined || cargoShape(c.want)));
  const ids = new Set<unknown>();
  for (const o of v.orders as unknown[]) {
    if (!obj(o) || !int(o.id, 1, nextId - 1) || ids.has(o.id) || !int(o.sector, 0, sectors - 1) || !int(o.need, 1, 1e7) || !int(o.work, 0, (o.need as number) - 1) || (o.rate !== undefined && !int(o.rate, 1, 1e6)) || !text(o.wait)
      || (o.craft === undefined) !== (o.cost === undefined) || (o.cost !== undefined && !cargoShape(o.cost)) || (o.refit !== undefined && (!obj(o.refit) || o.refit.id !== o.id || o.refit.launch !== undefined || !craftOk(o.refit) || !o.refit.craft))) out.push('bad spacecraft order');
    else ids.add(o.id);
  }
  for (const c of v.ready as unknown[]) {
    const m = obj(c) ? c.move : undefined;
    if (!obj(c) || !craftOk(c) || !int(c.id, 1, nextId - 1) || ids.has(c.id) || !int(c.sector, 0, sectors - 1) || typeof c.fuelKg !== 'number' || !(c.fuelKg >= 0 && c.fuelKg <= 1e9) || (c.launch !== undefined && c.launch !== true) || !text(c.wait)
      || (m !== undefined && (!obj(m) || !int(m.to, 0, sectors - 1) || !int(m.at, 0, 1e12)))) out.push('bad ready craft');
    else ids.add(c.id);
  }
  return out;
}
