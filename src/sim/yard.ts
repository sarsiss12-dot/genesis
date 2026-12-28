/**
 * UZAY-ARAÇ-1: the space yard of a colony (DEC-0128). A craft is put together at a facility from what lies there; when it is
 * done it is a thing of its own standing in that sector: it can wait there without blocking anything, be brought to another
 * sector, be taken apart, or be given a launch order. A lost pad or workshop therefore never locks it.
 */
import { atan2Turns } from './dmath';
import { isOcean, sectorCenter } from './coords';
import { POWER_KW, powerAt, type GridResult } from './economy';
import { findBody, timeAt } from './orbit';
import { preflight, probeAtSite, probeEnvironment, PROBE_BATTERY_WH, PROBE_FUEL_T } from './probeFlight';
import { hasTech } from './researchState';
import { haulTicks, roadsOf } from './haul';
import { addTo, askAt, book, giveBack, lies, pairs, tileStore, useAt } from './stores';
import { KG_PER_TONNE, type Spaceflight } from './spaceflight';
import type { Body, Colony, GameState, Id, Material, MaterialMap, PoliticalState, Sector } from './types';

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
}
export interface ReadyCraft {
  id: Id;
  sector: number;
  fuelKg: number;
  launch?: true;
  wait?: string;
  /** Under way to another sector, there at this tick. */
  move?: { to: number; at: number };
}
export interface Yard {
  orders: YardOrder[];
  ready: ReadyCraft[];
}

export type SpaceCommand = { type: 'space'; bodyId: Id } & (
  | { op: 'build'; sector: number }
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
      return id(c.sector) ? null : 'space.sector must be an integer';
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

export const shopName = 'atölye';
/** Why nothing can be put together in a sector now (null: it can). */
export function shopIssue(st: PoliticalState, body: Body, sec: Sector | undefined): string | null {
  if (!hasTech(st, 'C_LAUNCH')) return 'araştırma gerekli: Basit fırlatma';
  if (!sec || body.surfaceKind !== 'rocky' || sec.owner !== st.id) return 'size ait bir sektör gerekli';
  if (!sec.buildings.workshop) return `bu sektörde ${shopName} yok`;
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
export function spaceSites(st: PoliticalState, body: Body, col: Colony, bill: MaterialMap = PROBE_COST): SpaceSite[] {
  const out: SpaceSite[] = [];
  for (const sec of body.sectors) {
    if (sec.owner !== st.id || !(sec.buildings.workshop || sec.buildings.launchpad)) continue;
    out.push({
      sector: sec.index, floating: isOcean(body, sec), shop: !!sec.buildings.workshop, pad: !!sec.buildings.launchpad,
      shopIssue: shopIssue(st, body, sec), padIssue: padIssue(st, body, sec), missing: missingAt(col, sec.index, bill),
      queue: col.yard?.orders.filter((o) => o.sector === sec.index).length ?? 0,
    });
  }
  const t = (s: SpaceSite) => s.missing.reduce((a, [, v]) => a + v, 0);
  return out.sort((a, b) => Number(!!a.shopIssue) - Number(!!b.shopIssue) || Number(b.pad) - Number(a.pad) || a.queue - b.queue || t(a) - t(b) || a.sector - b.sector);
}

export const launchElevation = (body: Body, sec: Sector): number => Math.max(0, (isOcean(body, sec) ? body.seaLevelM : sec.elevationM) + 5);
export function craftAt(state: GameState, body: Body, sec: Sector, craft: ReadyCraft): Spaceflight {
  return { ...probeAtSite(body, sectorCenter(sec.index, body.sectors.length), launchElevation(body, sec), timeAt(state.tick)), fuelKg: craft.fuelKg };
}
/** Why a craft cannot start from where it stands (null: it can). Costly: it flies the whole ascent. */
export function flightIssue(state: GameState, body: Body, craft: ReadyCraft): string | null {
  const r = preflight(craftAt(state, body, body.sectors[craft.sector]!, craft), probeEnvironment(body));
  return r.ok ? null : r.reason;
}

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
    const why = shopIssue(st, body, body.sectors[cmd.sector]);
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

const tidy = (col: Colony): void => {
  if (col.yard && !col.yard.orders.length && !col.yard.ready.length) delete col.yard;
};

export function applySpace(state: GameState, issuer: Id, cmd: SpaceCommand): void {
  const { st, body, col } = find(state, issuer, cmd.bodyId)!;
  const yard = (col.yard ??= { orders: [], ready: [] });
  if (cmd.op === 'build') yard.orders.push({ id: state.nextId++, sector: cmd.sector, work: 0, need: PROBE_WORK });
  else if (cmd.op === 'cancel') yard.orders = yard.orders.filter((o) => o.id !== cmd.order);
  else {
    const craft = yard.ready.find((c) => c.id === cmd.craft)!;
    if (cmd.op === 'launch') craft.launch = true;
    else if (cmd.op === 'hold') {
      delete craft.launch;
      delete craft.wait;
    } else if (cmd.op === 'move') craft.move = { to: cmd.sector, at: state.tick + moveTicks(state, st, body, craft.sector, cmd.sector)! };
    else {
      yard.ready = yard.ready.filter((c) => c !== craft);
      // What comes back lies where it was taken apart; the rest is spent work. Nothing is left on ground that was lost.
      const back: MaterialMap = {};
      for (const [m, t] of pairs(PROBE_COST)) addTo(back, m, m === 'fuel' ? Math.floor(craft.fuelKg / KG_PER_TONNE) : Math.floor((t * SCRAP_PERMILLE) / 1000));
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
  return (col.yard?.orders.length ?? 0) * (PROBE_COST[m] ?? 0);
}
/** Whether something is about to start from a sector: only then does its pad draw power. */
export const padBusy = (col: Colony, sector: number): boolean => !!col.yard?.ready.some((c) => c.sector === sector && c.launch && !c.move);

export function yardHour(state: GameState, st: PoliticalState, body: Body, col: Colony, staffing: number, grid: GridResult): void {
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
    assemble(state, st, body, col, o, staffing, grid);
  }
  for (const c of [...yard.ready]) {
    if (c.move) {
      if (state.tick >= c.move.at) {
        c.sector = c.move.to;
        delete c.move;
      }
      continue;
    }
    if (c.launch) launchHour(state, st, body, col, c, staffing, grid);
  }
  tidy(col);
}

function assemble(state: GameState, st: PoliticalState, body: Body, col: Colony, o: YardOrder, staffing: number, grid: GridResult): void {
  const sec = body.sectors[o.sector]!;
  const power = powerAt(grid, sec.index, 'workshop');
  const missing = missingAt(col, sec.index, PROBE_COST);
  const wait = shopIssue(st, body, sec) ?? (staffing < 50 ? 'montaj işçi bekliyor' : power < 100 ? 'atölye enerji bekliyor' : null);
  if (missing.length && !shopIssue(st, body, sec)) for (const [m, t] of missing) askAt(st, body, col, sec.index, m, t);
  if (wait || missing.length) {
    o.wait = wait ?? `malzeme bekliyor: ${missing.length} kalem eksik`;
    delete o.rate;
    return;
  }
  delete o.wait;
  o.rate = Math.max(1, Math.floor((200 * staffing * power * (1000 - sec.damage)) / 1e9));
  o.work = Math.min(o.need, o.work + o.rate);
  if (o.work < o.need) return;
  for (const [m, t] of pairs(PROBE_COST)) useAt(col, sec.index, m, t);
  // The hull and its packaged propellant become one physical craft. Both were debited from stores.
  book(col, 'probe', PROBE_COST, -1);
  const yard = col.yard!;
  yard.orders = yard.orders.filter((x) => x !== o);
  yard.ready.push({ id: o.id, sector: o.sector, fuelKg: PROBE_FUEL_T * KG_PER_TONNE });
}

function launchHour(state: GameState, st: PoliticalState, body: Body, col: Colony, craft: ReadyCraft, staffing: number, grid: GridResult): void {
  const sec = body.sectors[craft.sector]!;
  const power = powerAt(grid, sec.index, 'launchpad');
  const wh = Math.floor((POWER_KW.launchpad * staffing * power) / 1000);
  const wait = padIssue(st, body, sec) ?? (staffing < 50 ? 'rampa işçi bekliyor' : power < 100 ? 'rampa enerji bekliyor' : wh < PROBE_BATTERY_WH ? 'sonda bataryası için yeterli şebeke enerjisi bekleniyor' : null);
  if (wait) {
    craft.wait = wait;
    return;
  }
  const flight = craftAt(state, body, sec, craft);
  const result = preflight(flight, probeEnvironment(body));
  if (!result.ok) {
    craft.wait = result.reason;
    delete craft.launch;
    return;
  }
  state.units.push({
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
  const ids = new Set<unknown>();
  for (const o of v.orders as unknown[]) {
    if (!obj(o) || !int(o.id, 1, nextId - 1) || ids.has(o.id) || !int(o.sector, 0, sectors - 1) || !int(o.need, 1, 1e7) || !int(o.work, 0, (o.need as number) - 1) || (o.rate !== undefined && !int(o.rate, 1, 1e6)) || !text(o.wait)) out.push('bad spacecraft order');
    else ids.add(o.id);
  }
  for (const c of v.ready as unknown[]) {
    const m = obj(c) ? c.move : undefined;
    if (!obj(c) || !int(c.id, 1, nextId - 1) || ids.has(c.id) || !int(c.sector, 0, sectors - 1) || typeof c.fuelKg !== 'number' || !(c.fuelKg >= 0 && c.fuelKg <= 1e9) || (c.launch !== undefined && c.launch !== true) || !text(c.wait)
      || (m !== undefined && (!obj(m) || !int(m.to, 0, sectors - 1) || !int(m.at, 0, 1e12)))) out.push('bad ready craft');
    else ids.add(c.id);
  }
  return out;
}
