/**
 * ASTEROİT-1 C (DEC-0142): work on the ground of a small body by an uncrewed craft that holds on to it: reading the rock and
 * drilling. The deposits, their grade, components, shared reserve and hourly limit are those of every other mine (veins, ores,
 * tailings): a tonne leaves the ground when it is in the hold, once, whoever digs. Nothing here founds a colony or claims ground.
 *
 * The drill raises rock; what of it is the wanted metal follows from the grade. Tonnes are whole, as in every store: what has
 * been won of the next one is kept in kilograms with the craft and is not yet taken from the reserve.
 */
import { isSmall } from './approach';
import { digKey, type DigLedger } from './mining';
import { markKnown } from './explore';
import { parkingKm } from './transfer';
import { assay, assayDeep, isAssayed, isDeepAssayed, lockedReason, minableFor } from './economy';
import type { TickEvent } from './events';
import { depositKnowledge, oreKnowledge, type OreKnowledge } from './knowledge';
import { comesWith } from './ores';
import { findBody } from './orbit';
import { canSeparate } from './research';
import { hasTech } from './researchState';
import { holdKg, settleWorkOk, type SettleWork } from './hold';
import { spaceStats } from './spaceDesign';
import { batteryOf, KG_PER_TONNE, SAFE_SHARE, type Spaceflight } from './spaceflight';
import { heapMine } from './tailings';
import type { Body, GameState, Id, MaterialMap, PoliticalState, Resource, Unit, Vein } from './types';
import { RESOURCES } from './types';
import { buriedRead, debitVein, veinCap, veinReserve } from './veins';

/** Hours of full power it takes to read the surface rock of a tile, and the rock below it. */
export const SCAN_H = 6;
export const DEEP_SCAN_H = 18;

/** What a craft on the ground is doing. */
export type CraftWork = SettleWork | { op: 'scan'; done: number; deep?: true; wait?: string } | { op: 'dig'; res: Resource; kg: number; /** Tonnes in the hold at which it stops (absent: when the hold is full). */ most?: number; wait?: string; /** Kilograms won in the last hour. */ rate?: number };
export type MineCommand = { type: 'mine'; unitId: Id } & ({ op: 'scan' } | { op: 'dig'; res: Resource; most?: number } | { op: 'stop' });

export function mineShape(c: Record<string, unknown>): string | null {
  if (!Number.isSafeInteger(c.unitId)) return 'mine.unitId must be an integer';
  if (c.op === 'dig') return !(RESOURCES as readonly unknown[]).includes(c.res) ? 'mine.res must be a resource' : c.most === undefined || (Number.isSafeInteger(c.most) && (c.most as number) >= 1 && (c.most as number) <= 1000) ? null : 'mine.most must be tonnes';
  return c.op === 'scan' || c.op === 'stop' ? null : 'unknown mine order';
}
export const validWork = (w: unknown): boolean => {
  const o = w as Record<string, unknown> | null;
  if (typeof o !== 'object' || o === null) return false;
  const num = (v: unknown, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= hi;
  if (o.wait !== undefined && !(typeof o.wait === 'string' && o.wait.length <= 200)) return false;
  if (o.op === 'found' || o.op === 'stow') return settleWorkOk(o);
  return o.op === 'scan' ? num(o.done, 100) && (o.deep === undefined || o.deep === true) : o.op === 'dig' && (RESOURCES as readonly unknown[]).includes(o.res) && num(o.kg, KG_PER_TONNE) && (o.most === undefined || (Number.isSafeInteger(o.most) && num(o.most, 1000))) && (o.rate === undefined || num(o.rate, 1e7));
};

export const tonnesIn = (m: MaterialMap | undefined): number => Object.values(m ?? {}).reduce((a, t) => a + t, 0);
/** Room (t) of a craft's hold, whole and free. */
export const holdT = (u: Pick<Unit, 'craft'>): number => (u.craft ? Math.floor(spaceStats(u.craft.look).cargoKg / KG_PER_TONNE) : 0);
export const roomT = (u: Pick<Unit, 'craft'>): number => (u.craft ? Math.max(0, Math.floor(spaceStats(u.craft.look).cargoKg / KG_PER_TONNE - holdKg(u.craft) / KG_PER_TONNE)) : 0);

/** One deposit under a craft, as its state knows it. */
export interface Lode {
  res: Resource;
  vein: Id;
  layer: Vein['layer'];
  /** Known tonnes the craft can draw on; `exact` false: an estimate. */
  tonnes: number;
  exact: boolean;
  ore: OreKnowledge | null;
  /** Kilograms of it an hour of full power gives (null: the grade is not known). */
  kgH: number | null;
  /** Why it cannot be dug now (null: it can). */
  lock: string | null;
}
const reads = (st: PoliticalState, body: Body, v: Vein) => (i: number): boolean =>
  (body.sectors[i]!.owner === null || body.sectors[i]!.owner === st.id) && (v.layer === 'surface' ? isAssayed(st, body.id, i) : isDeepAssayed(st, body.id, i) && buriedRead(st, body, i, v.resource));
/** Deposits of a tile that a state has read, the largest first. Never tells of what was not read. */
export function lodesAt(state: GameState, st: PoliticalState, body: Body, sector: number, kgH = 0): Lode[] {
  const out: Lode[] = [];
  const minable = minableFor(st);
  for (const v of body.veins ?? []) {
    if (!v.sectors.includes(sector) || !reads(st, body, v)(sector)) continue;
    const ore = oreKnowledge(state, st.id, body, v);
    let tonnes = 0;
    let exact = true;
    for (const i of v.sectors) {
      if (!reads(st, body, v)(i)) continue;
      const k = depositKnowledge(state, st.id, body, body.sectors[i]!, v.layer).items.find((x) => x.resource === v.resource);
      tonnes += k?.amount ?? 0;
      exact &&= k?.exact ?? true;
    }
    out.push({ res: v.resource, vein: v.id, layer: v.layer, tonnes, exact, ore, kgH: ore && kgH ? (kgH * ore.g) / 1e6 : null, lock: v.resource === 'water' ? 'buz şimdilik yalnız okunur: kapalı su döngüsü ileride' : minable.includes(v.resource) ? (tonnes > 0 ? null : 'tükendi') : (lockedReason(v.resource, st) ?? 'araştırma gerekir') });
  }
  return out.sort((a, b) => Number(!!a.lock) - Number(!!b.lock) || b.tonnes - a.tonnes || a.vein - b.vein);
}

/** What a craft can do where it stands; the reasons are for its owner. */
export function mineIssue(state: GameState, issuer: Id, cmd: MineCommand): string | null {
  const st = state.states.find((x) => x.id === issuer);
  const u = state.units.find((x) => x.id === cmd.unitId && x.owner === issuer && x.craft && x.spaceflight);
  if (!st || !u) return 'kumanda edilebilir araç yok';
  const body = findBody(state, u.bodyId);
  const s = u.spaceflight!;
  if (cmd.op === 'stop') return u.craft!.work ? null : 'süren bir iş yok';
  if (!body || !isSmall(body) || !s.landed) return 'araç bir asteroide tutunmuş olmalı';
  if (!s.kit?.living || (s.life?.health ?? 0) > 0) { /* alive, or a machine */ } else return 'araç yaşamıyor';
  if (cmd.op === 'scan') {
    if (!s.kit?.scanW) return 'araçta zemin tarayıcı yok';
    return nextScan(st, body, s.landed.sector) ? null : 'bu karonun zemini zaten okundu';
  }
  if (!s.kit?.drill) return 'araçta asteroit matkabı yok';
  if (!holdT(u)) return 'araçta yük bölmesi yok';
  if (!isAssayed(st, body.id, s.landed.sector)) return 'zemin okunmadı: önce tarama';
  const here = lodesAt(state, st, body, s.landed.sector).filter((l) => l.res === cmd.res);
  if (!here.length) return 'bu karoda böyle bir cevher bilinmiyor';
  if (here.every((l) => l.lock)) return here[0]!.lock;
  if (!roomT(u)) return 'yük bölmesi dolu';
  return cmd.most !== undefined && tonnesIn(u.craft!.cargo) >= cmd.most ? 'istenen yük zaten bölmede' : null;
}
/** What of a tile is still to be read with today's knowledge: its surface, then what lies below. */
export function nextScan(st: PoliticalState, body: Body, sector: number): 'surface' | 'deep' | null {
  if (!isAssayed(st, body.id, sector)) return 'surface';
  if (!hasTech(st, 'B_DEEP_SURVEY')) return null;
  return !isDeepAssayed(st, body.id, sector) || (hasTech(st, 'C_INSTRUMENTS') && !!body.geology && !!st.assayed && !st.deepest?.[String(body.id)]?.includes(sector)) ? 'deep' : null;
}
/**
 * What a ground scanner tells from a low orbit of a small body, a tile an hour: where ore shows at the surface and, with layered
 * drilling known, where the radar meets something below. Neither kind nor amount: that takes a craft on the ground.
 */
export function unsurveyed(st: PoliticalState, body: Body): number[] {
  const key = String(body.id);
  const deep = hasTech(st, 'B_DEEP_SURVEY') && !!st.assayed;
  return !st.known ? [] : body.sectors.map((q) => q.index).filter((i) => !st.known![key]?.includes(i) || (deep && !st.sounded?.[key]?.includes(i) && !isDeepAssayed(st, body.id, i)));
}
/** Bodies whose bare ground shows its ore to a scanner in a low orbit: small ones, and (KOLONİ-1) moons without air. */
export const bareGround = (body: Body): boolean => isSmall(body) || (body.kind === 'moon' && body.surfaceKind === 'rocky' && body.atmosphereKm <= 0);
export const surveys = (u: Unit, body: Body): boolean => bareGround(body) && !!u.spaceflight?.kit?.scanW && !u.spaceflight.landed && !u.spaceflight.impact && !u.spaceflight.burn && u.altitudeKm <= 2 * parkingKm(body);
function survey(st: PoliticalState, u: Unit, body: Body): boolean {
  const todo = unsurveyed(st, body);
  const s = u.spaceflight!;
  if (!todo.length || spare(u) < s.kit!.scanW! || (s.kit!.living && s.life?.health === 0)) return false;
  u.spaceflight = { ...s, powerWh: (s.powerWh ?? 0) - s.kit!.scanW! };
  markKnown(st, body.id, [todo[0]!]);
  if (hasTech(st, 'B_DEEP_SURVEY') && st.assayed) {
    const key = String(body.id);
    (st.sounded ??= {})[key] = [...new Set([...(st.sounded[key] ?? []), todo[0]!])].sort((a, b) => a - b);
  }
  return todo.length === 1;
}
/** Strength of the anonymous sign of ore in a tile nobody has read yet: at the surface, and below it. */
export function oreSigns(state: GameState, st: PoliticalState, body: Body, sector: number): { surface: number; below: number } {
  const q = body.sectors[sector]!;
  const at = (layer: 'surface' | 'underground') => {
    const k = depositKnowledge(state, st.id, body, q, layer);
    return k.level === 'detected' ? k.signal : (k.below ?? 0);
  };
  return { surface: at('surface'), below: at('underground') };
}
export function applyMine(state: GameState, issuer: Id, cmd: MineCommand): void {
  if (mineIssue(state, issuer, cmd)) return;
  const u = state.units.find((x) => x.id === cmd.unitId)!;
  const st = state.states.find((x) => x.id === issuer)!;
  const { work: _w, ...rest } = u.craft!;
  if (cmd.op === 'stop') u.craft = rest;
  else if (cmd.op === 'scan') u.craft = { ...rest, work: { op: 'scan', done: 0, ...(nextScan(st, findBody(state, u.bodyId)!, u.spaceflight!.landed!.sector) === 'deep' ? { deep: true as const } : {}) } };
  else u.craft = { ...rest, work: { op: 'dig', res: cmd.res, ...(cmd.most === undefined ? {} : { most: cmd.most }), kg: u.craft!.work?.op === 'dig' && u.craft!.work.res === cmd.res ? u.craft!.work.kg : 0 } };
}

/** Electricity (Wh) a craft on the ground can spend on work: its battery keeps what it needs to answer and to leave. */
export const keepWh = (s: Spaceflight): number => Math.max(0.35, SAFE_SHARE) * batteryOf(s);
const spare = (u: Unit): number => Math.max(0, (u.spaceflight!.powerWh ?? 0) - keepWh(u.spaceflight!));

/** Deposit of a kind under a tile that a state can draw on, that with the most left; null: none. */
export function lodeOf(st: PoliticalState, body: Body, sector: number, res: Resource): { v: Vein; t: number } | null {
  const l = (body.veins ?? []).filter((x) => x.resource === res && x.sectors.includes(sector) && reads(st, body, x)(sector))
    .map((v) => ({ v, t: veinReserve(body, v, reads(st, body, v)) })).sort((a, b) => b.t - a.t || a.v.id - b.v.id)[0];
  return l && l.t > 0 ? l : null;
}
/** Tonnes a deposit still gives this hour, whoever has dug there already. */
export const lodeFree = (st: PoliticalState, body: Body, v: Vein, ledger: DigLedger): number =>
  Math.max(0, veinCap(v, reads(st, body, v)) - v.sectors.reduce((a, i) => a + (ledger.get(digKey(body, v.layer, v.resource, i)) ?? 0), 0));
/**
 * KOLONİ-1: a drill on its tile, a craft's or an outpost's: whole tonnes from the kilograms won, out of the common reserve, with
 * what is told apart from the rock. `into` receives them; `room` and `free` are what the store and the deposit still allow.
 */
export function raise(st: PoliticalState, body: Body, sector: number, v: Vein, kg: number, room: number, free: number, into: MaterialMap, ledger: DigLedger): { kg: number; room: number } {
  const ore = v.ore ?? { g: 1_000_000 };
  let up = 0;
  while (kg >= KG_PER_TONNE - 1e-9 && up < free && room > 0) {
    if (!debitVein(body, v, sector, 1, reads(st, body, v))) break;
    kg = Math.max(0, kg - KG_PER_TONNE);
    up++;
    room--;
    into[v.resource] = (into[v.resource] ?? 0) + 1;
    const before = v.dug ?? 0;
    const by: [Resource, number][] = [];
    if (canSeparate(st)) for (const [r, part] of ore.with ?? []) {
      const t = Math.min(room, comesWith(ore, part, before + 1) - comesWith(ore, part, before));
      if (t <= 0) continue;
      by.push([r, t]);
      into[r] = (into[r] ?? 0) + t;
      room -= t;
    }
    v.dug = before + 1;
    heapMine(body.sectors[sector]!, ore, before, 1, by);
  }
  const k = digKey(body, v.layer, v.resource, sector);
  if (up) ledger.set(k, (ledger.get(k) ?? 0) + up);
  // A full store keeps nothing back for a next tonne.
  return { kg: Math.min(kg, KG_PER_TONNE - 1), room };
}

/** One hour of every craft that works on the ground of a small body. `ledger` holds what the ground gave this hour. */
export function craftHour(state: GameState, events: TickEvent[], ledger: DigLedger = new Map()): void {
  for (const u of state.units) {
    const work = u.craft?.work;
    if (!work && u.spaceflight?.kit?.scanW) {
      const b = findBody(state, u.bodyId);
      const by = state.states.find((x) => x.id === u.owner);
      if (b && by && surveys(u, b) && survey(by, u, b)) events.push({ type: 'craftWork', stateId: u.owner, unitId: u.id, what: 'surveyed', body: b.id });
    }
    // KOLONİ-1: loading and setting up a kit is the business of sim/settle.
    if (!work || (work.op !== 'scan' && work.op !== 'dig')) continue;
    const s = u.spaceflight!;
    const body = findBody(state, u.bodyId);
    const st = state.states.find((x) => x.id === u.owner);
    const say = (what: Extract<TickEvent, { type: 'craftWork' }>['what'], extra: { res?: Resource } = {}) => events.push({ type: 'craftWork', stateId: u.owner, unitId: u.id, what, body: u.bodyId, ...extra });
    if (!st || !body || !isSmall(body) || !s.landed || !s.kit) {
      delete u.craft!.work;
      continue;
    }
    const useW = work.op === 'scan' ? s.kit.scanW! : s.kit.drill!.useW;
    const share = Math.min(1, spare(u) / useW);
    const spend = (part: number) => void (u.spaceflight = { ...u.spaceflight!, powerWh: (s.powerWh ?? 0) - useW * part });
    const { wait: _w, ...now } = work;
    if (share < 0.02 && !(s.kit.living && s.life?.health === 0)) {
      u.craft = { ...u.craft!, work: { ...now, ...(now.op === 'dig' ? { rate: 0 } : {}), wait: 'batarya doluyor' } };
      continue;
    }
    if (now.op === 'scan') {
      const need = now.deep ? DEEP_SCAN_H : SCAN_H;
      const part = Math.min(share, need - now.done);
      spend(part);
      const done = now.done + part;
      const sector = s.landed.sector;
      if (done < need - 1e-9) {
        u.craft = { ...u.craft!, work: { ...now, done } };
        continue;
      }
      if (now.deep) assayDeep(st, body.id, sector, hasTech(st, 'C_INSTRUMENTS'));
      else assay(st, body.id, sector);
      const { work: _done, ...rest } = u.craft!;
      u.craft = rest;
      say('scanned');
      continue;
    }
    // The deposit it stands on: that with the most left among those of the wanted kind.
    const sector = s.landed.sector;
    const lode = lodeOf(st, body, sector, now.res);
    const end = (what: 'full' | 'exhausted') => {
      const { work: _done, ...rest } = u.craft!;
      u.craft = rest;
      say(what, { res: now.res });
    };
    if (!lode) {
      end('exhausted');
      continue;
    }
    const room = Math.min(roomT(u), (now.most ?? Infinity) - tonnesIn(u.craft!.cargo));
    if (room <= 0) {
      end('full');
      continue;
    }
    const free = lodeFree(st, body, lode.v, ledger);
    if (!free) {
      u.craft = { ...u.craft!, work: { ...now, rate: 0, wait: 'damarın saatlik verimi doldu (ortak damar)' } };
      continue;
    }
    const got = (s.kit.drill!.kgH * share * (lode.v.ore?.g ?? 1_000_000)) / 1e6;
    spend(share);
    const cargo: MaterialMap = { ...u.craft!.cargo };
    const r = raise(st, body, sector, lode.v, now.kg + got, room, free, cargo, ledger);
    const more = tonnesIn(cargo) - tonnesIn(u.craft!.cargo);
    u.craft = { ...u.craft!, cargo, work: { ...now, kg: r.kg, rate: got } };
    if (more) u.spaceflight = { ...u.spaceflight!, dryKg: u.spaceflight!.dryKg + more * KG_PER_TONNE };
    if (r.room <= 0) end('full');
  }
}
