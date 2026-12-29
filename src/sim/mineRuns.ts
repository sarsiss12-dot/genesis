/**
 * ASTEROİT-1 D (DEC-0143): a standing order "fetch ore from there": one craft, one small body, one place to unload. Once an hour
 * it looks at where the craft really is and gives the next order the player could give (move, refit, launch, mission, lift-off,
 * scan, dig, recover). It has no way of its own: what is refused is written down as the reason it waits, what is paid is paid by
 * the colony. The trip counts when the hold has been emptied into a store at home, not when the craft is back in orbit.
 */
import { gripIssue, isSmall, parkedAt } from './approach';
import type { Command, Envelope } from './commands';
import { meanW } from './craft';
import type { TickEvent } from './events';
import { wellsOf } from './gravity';
import { colonyOf } from './life';
import { oreNeeds, plentyAtHome, type OreNeeds } from './oreSupply';
import { flyFor, forecast, groundSeen, homeSite, liftoffIssue, loadFor, planFor, recoverIssue, returnOf, softLoad } from './missionOrders';
import { restPlace } from './landing';
import { findBody, timeAt } from './orbit';
import { roadsOf } from './haul';
import { hasTech } from './researchState';
import { skyLevel } from './sky';
import { holdT, keepWh, lodesAt, mineIssue, nextScan, oreSigns, roomT, SCAN_H, tonnesIn, unsurveyed, type Lode } from './spaceMining';
import type { Spaceflight } from './spaceflight';
import { groundIssue, parkingKm, softKg } from './transfer';
import type { Body, Colony, GameState, Id, MaterialMap, PoliticalState, Resource, Unit, VehicleStyle } from './types';
import { RESOURCES } from './types';
import { handOf, lies, pairs } from './stores';
import { wantOf } from './economy';
import { clearRoom, moveTicks, padIssue, shopIssue, stageGone, type ReadyCraft } from './yard';

export const RUNS_MAX = 8;
/** Hours before a way that could not be worked out is asked for again. */
const RETRY_H = 6;
/** Propellant (kg) set aside for a hop from one tile of a small body to another. */
const HOP_KG = 650;
/** The same for setting down from the parking orbit and lifting off again. */
const DOWN_KG = 450;

export interface MineRun {
  id: Id;
  /** The craft: its number in the yard, or as a unit while it is away. */
  craft: Id;
  /** Colony it works for and the body it goes to. */
  from: Id;
  to: Id;
  /** Wanted ore (absent: what the colony lacks most among what was read there) and tile (absent: the best known one). */
  res?: Resource;
  sector?: number;
  /** Own sector to unload at (absent: the best ground for it). */
  site?: number;
  /** Tonnes below which it does not start back unless the deposit is empty. */
  minT: number;
  repeat?: true;
  /** The player agreed that the craft may not come back. */
  oneWay?: true;
  paused?: true;
  /** On the way home with what it has. */
  back?: true;
  /** Tonnes in the hold that touched down at home and are being unloaded. */
  aboard?: number;
  /** Most it can bring home with the propellant it has left (t), worked out once on the ground there. */
  cap?: number;
  /** Trips unloaded and tonnes delivered. */
  trips: number;
  t: number;
  /** The last trip came home empty: a second one in a row ends the run. */
  dry?: true;
  /** What it does or waits for, and when a refused way is tried again. */
  note?: string;
  wait?: true;
  retry?: number;
}
export type RunCommand = { type: 'run' } & (
  | { op: 'start'; craft: Id; from: Id; to: Id; res?: Resource; sector?: number; site?: number; minT: number; repeat?: true; oneWay?: true }
  | { op: 'pause' | 'resume' | 'cancel'; run: Id }
  | { op: 'repeat'; run: Id; on: boolean }
);

const int = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
export function runShape(c: Record<string, unknown>): string | null {
  if (c.op === 'start') return int(c.craft) && int(c.from) && int(c.to) && int(c.minT) && c.minT <= 1000 && [c.sector, c.site].every((v) => v === undefined || int(v)) && (c.res === undefined || (RESOURCES as readonly unknown[]).includes(c.res)) && [c.repeat, c.oneWay].every((v) => v === undefined || v === true) ? null : 'bad mining run';
  if (c.op === 'repeat') return int(c.run) && typeof c.on === 'boolean' ? null : 'run.run and run.on needed';
  return (c.op === 'pause' || c.op === 'resume' || c.op === 'cancel') && int(c.run) ? null : 'unknown run order';
}
export function runErrors(v: unknown, state: GameState, owner: Id): string[] {
  if (!Array.isArray(v) || !v.length || v.length > RUNS_MAX) return ['bad mining runs'];
  const seen = new Set<unknown>();
  return v.flatMap((r: Record<string, unknown>) => {
    const flag = (x: unknown) => x === undefined || x === true;
    const good = typeof r === 'object' && r !== null && int(r.id) && r.id < state.nextId && !seen.has(r.id) && int(r.craft) && [r.from, r.to].every((b) => state.bodies.some((x) => x.id === b)) && int(r.minT) && int(r.trips) && int(r.t)
      && [r.sector, r.site, r.aboard, r.retry].every((x) => x === undefined || int(x)) && (r.cap === undefined || int(r.cap)) && (r.res === undefined || (RESOURCES as readonly unknown[]).includes(r.res)) && [r.repeat, r.oneWay, r.paused, r.back, r.wait, r.dry].every(flag) && (r.note === undefined || (typeof r.note === 'string' && r.note.length <= 300));
    seen.add(r?.id);
    return good ? [] : [`bad mining run of ${owner}`];
  });
}

const stOf = (state: GameState, id: Id) => state.states.find((x) => x.id === id);
const readyOf = (col: Colony | undefined, id: Id): ReadyCraft | undefined => col?.yard?.ready.find((c) => c.id === id);
const unitOf = (state: GameState, owner: Id, id: Id): Unit | undefined => state.units.find((u) => u.id === id && u.owner === owner && u.craft && u.spaceflight?.kit);

export function runIssue(state: GameState, issuer: Id, cmd: RunCommand): string | null {
  const st = stOf(state, issuer);
  if (!st) return 'devlet yok';
  if (cmd.op !== 'start') return st.runs?.some((r) => r.id === cmd.run) ? null : 'böyle bir maden görevi yok';
  if (!hasTech(st, 'C_ASTEROID')) return 'araştırma gerekli: Asteroit madenciliği';
  if ((st.runs?.length ?? 0) >= RUNS_MAX) return `en çok ${RUNS_MAX} maden görevi`;
  if (st.runs?.some((r) => r.craft === cmd.craft)) return 'araç zaten bir maden görevinde';
  const col = colonyOf(st, cmd.from);
  const home = findBody(state, cmd.from);
  const to = findBody(state, cmd.to);
  if (!col || !home) return 'teslim yeri: size ait bir koloni gerekli';
  if (!to || skyLevel(st, to) < 3) return 'hedefin yörüngesi ölçülmedi: gözlemevi veya yakın geçiş gerekir';
  if (!isSmall(to)) return 'maden görevi yalnız asteroitlere gider';
  if (cmd.sector !== undefined && !to.sectors[cmd.sector]) return 'hedef karo yok';
  if (cmd.site !== undefined && home.sectors[cmd.site]?.owner !== issuer) return 'boşaltma karosu sizin değil';
  const craft = readyOf(col, cmd.craft) ?? unitOf(state, issuer, cmd.craft);
  const kit = craft && ('kind' in craft ? craft.spaceflight!.kit : craft.kit);
  if (!craft?.craft || !kit) return 'böyle hazır veya uçan bir araç yok';
  if (!kit.anchorN) return 'araçta asteroit kıskacı yok: zayıf çekimde tutunamaz';
  // KOLONİ-1: where an own post digs, a hold is enough.
  const digs = holdT(craft) > 0 && (!!kit.drill || to.sectors.some((q) => q.owner === issuer && q.camp));
  if (!digs && !kit.scanW) return 'araçta matkap ve yük bölmesi yok';
  if (digs && cmd.minT > holdT(craft)) return `yük bölmesi ${holdT(craft)} t alır`;
  if (!cmd.oneWay && !(kit.shield && kit.chuteM2 > 0 && kit.legsKg > 0)) return 'araç eve inemez (ısı kalkanı, paraşüt ve iniş ayağı gerekir): tek yön olduğu ayrıca onaylanmalı';
  return null;
}
export function applyRun(state: GameState, issuer: Id, cmd: RunCommand): void {
  if (runIssue(state, issuer, cmd)) return;
  const st = stOf(state, issuer)!;
  if (cmd.op === 'start') {
    const { type: _t, op: _o, ...ask } = cmd;
    (st.runs ??= []).push({ id: state.nextId++, ...ask, trips: 0, t: 0 });
    return;
  }
  const r = st.runs!.find((x) => x.id === cmd.run)!;
  if (cmd.op === 'cancel') drop(st, r);
  else if (cmd.op === 'pause') r.paused = true;
  else if (cmd.op === 'resume') {
    delete r.paused;
    delete r.retry;
  } else if (cmd.op === 'repeat' && cmd.on) r.repeat = true;
  else delete r.repeat;
}
const drop = (st: PoliticalState, r: MineRun): void => {
  st.runs = st.runs!.filter((x) => x !== r);
  if (!st.runs.length) delete st.runs;
};

/** What a colony lacks of a resource, 0…1000 (nothing on hand: 1000), and how it compares deposits. */
const wish = (st: PoliticalState, col: Colony, l: Lode, n: OreNeeds): number => {
  if (l.lock || !(l.kgH ?? 0)) return 0;
  const want = Math.max(n.missing.has(l.res) ? MISSING_T : 1, wantOf(st, col, l.res));
  const lack = Math.max(0, want - handOf(col, l.res)) / want;
  // A trace that would take a year to fill the hold is worth less than a rich seam of something plainer; and what a mine at home
  // brings up in an hour is worth the least of all.
  return (0.05 + lack) * Math.min(60, l.kgH!) * (plentyAtHome(n, l.res) ? 0.1 : 1);
};
/** Stock (t) a run left to choose works toward of an ore the colony cannot do without and does not have. */
const MISSING_T = 60;
/** How the colony a run works for stands with ores, reckoned once for all tiles of a look. */
const needsOf = (state: GameState, st: PoliticalState, col: Colony): OreNeeds => oreNeeds(st, col, findBody(state, col.bodyId)!);
/** Kilograms an hour under which a run left to choose digs nothing (a tonne in five days), and under which it does not stay for more than it was asked. */
const TRACE_KGH = 8;
const SLOW_KGH = 20;
/** The deposit a run works on at a tile: the wanted one, else what the colony lacks most and the drill gets at. */
export function pickLode(state: GameState, st: PoliticalState, col: Colony, body: Body, sector: number, kgH: number, res?: Resource, needs = needsOf(state, st, col)): Lode | null {
  const list = lodesAt(state, st, body, sector, kgH).filter((l) => !l.lock && (res === undefined ? (l.kgH ?? 0) >= TRACE_KGH : l.res === res));
  return list.sort((a, b) => wish(st, col, b, needs) - wish(st, col, a, needs) || b.tonnes - a.tonnes || a.vein - b.vein)[0] ?? null;
}
/** Whether a run left to choose would only settle for this ore: a mine at home gives it anyway. */
const settles = (state: GameState, st: PoliticalState, col: Colony, r: Pick<MineRun, 'res'>, l: Lode): boolean => r.res === undefined && plentyAtHome(needsOf(state, st, col), l.res);
/** Mark from which on a tile promises something not known yet. */
const SIGN = 400;
/** What a tile is worth going to: a deposit the drill gets at, else ground not read yet, by the signs seen from orbit; under 0: nothing. */
function tileMark(state: GameState, st: PoliticalState, col: Colony, body: Body, i: number, kit: { drill?: { kgH: number }; scanW?: number }, res: Resource | undefined, needs: OreNeeds): number {
  const l = kit.drill ? pickLode(state, st, col, body, i, kit.drill.kgH, res, needs) : null;
  // Left to choose, it reads on where something shows before it settles for what a mine at home brings up in an hour.
  if (l && res === undefined && kit.scanW && plentyAtHome(needs, l.res)) {
    if (oreSigns(state, st, body, i).below && nextScan(st, body, i) === 'deep') return SIGN;
    return SIGN - 100 + Math.min(90, wish(st, col, l, needs));
  }
  if (l) return 1000 * wish(st, col, l, needs) + 1000;
  if (!kit.scanW) return -1;
  const next = nextScan(st, body, i);
  const sign = oreSigns(state, st, body, i);
  if (next === 'surface' && sign.surface) return 600 + 50 * sign.surface;
  if (next && sign.below && hasTech(st, 'B_DEEP_SURVEY')) return SIGN + 50 * sign.below;
  return next === 'surface' && !!st.known && !st.known[String(body.id)]?.includes(i) ? 200 : -1;
}
/** The tile of a small body to go to: asked for, else one with a known deposit, else seen ground not read yet; null: none worth it. */
export function pickTile(state: GameState, st: PoliticalState, col: Colony, body: Body, s: NonNullable<Unit['spaceflight']>, r: Pick<MineRun, 'res' | 'sector'>, above?: number): number | null {
  const ok = (i: number) => groundSeen(st, body, i) && !gripIssue(s.kit, s.dryKg + s.fuelKg, body, restPlace(body, i).slope);
  if (r.sector !== undefined) return ok(r.sector) ? r.sector : null;
  // KOLONİ-1: an own post with ore in its store comes before any ground that has to be dug.
  const posts = body.sectors.filter((q) => q.owner === st.id && q.camp && ok(q.index) && storedAt(st, body, q.index, r.res).length);
  if (posts.length && above === undefined) return posts.sort((a, b) => sum(storedAt(st, body, b.index, r.res)) - sum(storedAt(st, body, a.index, r.res)) || a.index - b.index)[0]!.index;
  const needs = needsOf(state, st, col);
  let best: { i: number; mark: number } | null = null;
  for (const q of body.sectors) {
    if (!ok(q.index) || (above !== undefined && q.index === s.landed?.sector)) continue;
    const plain = tileMark(state, st, col, body, q.index, s.kit ?? {}, r.res, needs);
    const mark = plain < 0 ? plain : plain - restPlace(body, q.index).slope;
    if (plain >= (above ?? 0) && (!best || mark > best.mark)) best = { i: q.index, mark };
  }
  return best && best.i;
}
const sum = (l: readonly (readonly [Resource, number])[]): number => l.reduce((a, [, t]) => a + t, 0);
/** KOLONİ-1: raw ore in the store of an own post (`res`: only that). */
function storedAt(st: PoliticalState, body: Body, sector: number, res?: Resource): [Resource, number][] {
  const far = body.sectors[sector]!.owner === st.id && body.sectors[sector]!.camp ? colonyOf(st, body.id) : undefined;
  return far ? RESOURCES.filter((m) => res === undefined || m === res).map((m): [Resource, number] => [m, Math.floor(lies(far, sector, m))]).filter(([, t]) => t > 0) : [];
}
/** What of it goes into a hold: what home lacks most first. */
function fromPost(state: GameState, st: PoliticalState, col: Colony, body: Body, sector: number, res: Resource | undefined, room: number): MaterialMap {
  const needs = needsOf(state, st, col);
  const out: MaterialMap = {};
  const worth = (m: Resource): number => (needs.missing.has(m) ? 2 : plentyAtHome(needs, m) ? 0 : 1);
  for (const [m, t] of storedAt(st, body, sector, res).sort((a, b) => worth(b[0]) - worth(a[0]) || b[1] - a[1] || RESOURCES.indexOf(a[0]) - RESOURCES.indexOf(b[0]))) {
    const go = Math.min(t, room);
    if (go > 0) out[m] = go;
    room -= go;
  }
  return out;
}
/** Most tonnes a craft standing there can bring home: the speed change home needs, flown empty, with what is in the tank. */
export function homeCap(state: GameState, st: PoliticalState, u: Unit, home: Body): { t: number; why: string | null } {
  const s = u.spaceflight!;
  const at = flyFor(state, st, u);
  if (!at) return { t: 0, why: 'yörünge hesaplanamıyor' };
  const r = returnOf(state, st, at, home);
  if (!r.ok) return { t: 0, why: r.reason };
  if (r.lands === undefined && home.atmosphereKm > 0) return { t: 0, why: 'eve iniş yolu yok' };
  const had = tonnesIn(u.craft!.cargo);
  const t = had + loadFor(s, r.needKms, roomT(u));
  // Heavier than this the parachute sets it down too hard on every own tile.
  const soft = home.atmosphereKm > 0 ? softLoad(st, s, s.dryKg - 1000 * had, home) : Infinity;
  return { t: Math.min(t, Math.max(soft, had)), why: t <= had ? 'kalan itici yüklü dönüşe yetmez' : soft <= had ? 'daha ağır yükle eve sert iner' : null };
}

/**
 * The orders of this hour, at most one for each run. `check` is the common judge of orders: what it refuses is not sent, its
 * reason is written down. What the run keeps in mind changes here; everything else only through the orders.
 */
export function runCommands(state: GameState, check: (env: Envelope) => string | null, events: TickEvent[]): Envelope[] {
  const out: Envelope[] = [];
  for (const st of state.states) {
    for (const r of [...(st.runs ?? [])]) {
      // Every run has its own minute of the hour: several ways are never reckoned in one step.
      if (r.paused || (state.tick + r.id) % 60) continue;
      const give = (cmd: Command, note: string): void => {
        const why = check({ issuer: st.id, cmd });
        if (why === null) {
          out.push({ issuer: st.id, cmd });
          r.note = note;
          delete r.wait;
          delete r.retry;
        } else {
          r.note = why.slice(0, 300);
          r.wait = true;
        }
      };
      const wait = (note: string, hours = 0): void => {
        r.note = note.slice(0, 300);
        r.wait = true;
        if (hours) r.retry = state.tick + hours * 60;
        else delete r.retry;
      };
      const busy = (note: string): void => {
        r.note = note.slice(0, 300);
        delete r.wait;
        delete r.retry;
      };
      if (r.retry !== undefined && state.tick < r.retry) continue;
      const col = colonyOf(st, r.from);
      const home = findBody(state, r.from);
      const to = findBody(state, r.to);
      const end = (what: 'done' | 'lost') => {
        events.push({ type: 'mineRun', stateId: st.id, run: r.id, what, body: r.to, t: r.t });
        drop(st, r);
      };
      if (!col || !home || !to) {
        end('lost');
        continue;
      }
      const c = readyOf(col, r.craft);
      if (c) {
        inYard(state, st, home, col, c, r, { give, wait, busy, end, events });
        continue;
      }
      const refit = col.yard?.orders.find((o) => o.refit?.id === r.craft);
      if (refit) {
        if (refit.wait) wait(`kademe yenileniyor: ${refit.wait}`);
        else busy('kalkış kademesi yenileniyor');
        continue;
      }
      const u = unitOf(state, st.id, r.craft);
      if (!u || u.spaceflight!.impact || (u.spaceflight!.kit!.living && u.spaceflight!.life?.health === 0)) {
        end('lost');
        continue;
      }
      inFlight(state, st, home, to, col, u, r, { give, wait, busy, end, events });
    }
  }
  return out;
}
interface Say {
  give: (cmd: Command, note: string) => void;
  wait: (note: string, hours?: number) => void;
  busy: (note: string) => void;
  end: (what: 'done' | 'lost') => void;
  events: TickEvent[];
}

/** Whether a body has ground worth a trip at all: a deposit the drill gets at, or seen ground nobody has read yet. */
export function worthIt(state: GameState, st: PoliticalState, col: Colony, body: Body, kit: { drill?: { kgH: number }; scanW?: number }, r: Pick<MineRun, 'res' | 'sector'>): boolean {
  const needs = needsOf(state, st, col);
  return body.sectors.some((q) => (r.sector === undefined || r.sector === q.index) && tileMark(state, st, col, body, q.index, kit, r.res, needs) >= 0);
}
/**
 * What a stone promises a colony, by what was read there: `ore` something without which a known material cannot be made at all and that home
 * does not give; `look` ground with a sign nobody has read yet; `plain` only what home gives or can do without, or what the trip itself burns
 * by the hundred tonnes (carbon, for fuel); null: nothing. The AI invests by this; a player is told and decides.
 */
export function promise(state: GameState, st: PoliticalState, col: Colony, body: Body, kit: { drill?: { kgH: number }; scanW?: number }): 'ore' | 'look' | 'plain' | null {
  const needs = needsOf(state, st, col);
  const mark = Math.max(-1, ...body.sectors.map((q) => tileMark(state, st, col, body, q.index, kit, undefined, needs)));
  const kgH = kit.drill?.kgH ?? 0;
  const burnt: Resource | null = st.vehicles?.style === 'biological' ? null : 'carbon';
  if (kgH && body.sectors.some((q) => groundSeen(st, body, q.index) && lodesAt(state, st, body, q.index, kgH).some((l) => !l.lock && l.res !== burnt && (l.kgH ?? 0) >= TRACE_KGH && needs.missing.has(l.res)))) return 'ore';
  return mark >= 1000 ? 'plain' : mark >= SIGN || (mark >= 0 && unsurveyed(st, body).length > 0) ? 'look' : mark >= 0 ? 'plain' : null;
}
function inYard(state: GameState, st: PoliticalState, home: Body, col: Colony, c: ReadyCraft, r: MineRun, say: Say): void {
  const at = { type: 'space' as const, bodyId: home.id };
  if (c.move) return say.busy(r.aboard !== undefined ? 'yük depoya taşınıyor' : 'kalkış yerine taşınıyor');
  const own = home.sectors.filter((q) => q.owner === st.id);
  const nearest = (ok: (i: number) => boolean): number | null =>
    own.filter((q) => q.index !== c.sector && ok(q.index)).map((q) => ({ i: q.index, t: moveTicks(state, st, home, c.sector, q.index) })).filter((x) => x.t !== null).sort((a, b) => a.t! - b.t! || a.i - b.i)[0]?.i ?? null;
  if (r.aboard !== undefined) {
    const load = tonnesIn(c.craft?.cargo);
    if (load) {
      // Full here: hauled to the nearest own ground whose store takes the rest, unless the player named the place.
      if (c.wait && r.site === undefined) {
        const to = nearest((i) => clearRoom(st, home, col, i) >= load);
        if (to !== null) return say.give({ ...at, op: 'move', craft: c.id, sector: to }, 'depo dolu: yük yer olan karoya taşınıyor');
      }
      return c.wait ? say.wait(c.wait) : say.busy('yük depoya boşaltılıyor');
    }
    const got = r.aboard;
    if (got) {
      r.t += got;
      r.trips++;
      say.events.push({ type: 'mineRun', stateId: st.id, run: r.id, what: 'delivered', body: r.to, t: got });
    }
    delete r.aboard;
    delete r.back;
    delete r.cap;
    // One that came home empty has read some ground: it goes once more where there is a deposit or ground still to read.
    if (!r.repeat || (!got && (r.dry || !worthIt(state, st, col, findBody(state, r.to)!, c.kit ?? {}, r)))) return say.end('done');
    if (got) delete r.dry;
    else r.dry = true;
  }
  if (c.launch) return c.wait ? say.wait(c.wait) : say.busy('kalkışa hazırlanıyor');
  const go = (ok: (i: number) => boolean, none: string, note: string): void => {
    const to = nearest(ok);
    if (to !== null) say.give({ ...at, op: 'move', craft: c.id, sector: to }, note);
    else say.wait(none);
  };
  if (stageGone(st, c)) {
    const style = c.craft!.look.style;
    const shop = (i: number) => shopIssue(st, home, home.sectors[i], style) === null;
    if (!shop(c.sector)) return go(shop, 'kalkış kademesi yenilenecek tesis yok', 'kademe yenilemeye taşınıyor');
    return say.give({ ...at, op: 'refit', craft: c.id, bp: c.craft!.bp }, 'kalkış kademesi yenileniyor');
  }
  const pad = (i: number) => padIssue(st, home, home.sectors[i]) === null;
  if (!pad(c.sector)) return go(pad, 'çalışan fırlatma rampası yok', 'rampaya taşınıyor');
  say.give({ ...at, op: 'launch', craft: c.id }, 'dolum ve kalkış');
}

/** Own tiles from which a craft can be hauled to a facility of its kind, or null where that leaves none out (or there is no such facility). */
export function nearShop(state: GameState, st: PoliticalState, home: Body, style: VehicleStyle): ReadonlySet<number> | null {
  const own = home.sectors.filter((q) => q.owner === st.id).map((q) => q.index);
  const shops = own.filter((i) => shopIssue(st, home, home.sectors[i], style) === null);
  const roads = roadsOf(state, home, st.id);
  const near = own.filter((i) => shops.some((x) => roads(i, x) !== null));
  return near.length && near.length < own.length ? new Set(near) : null;
}

const hoursTo = (state: GameState, etaS: number): string => {
  const h = Math.max(0, (etaS - timeAt(state.tick)) / 3600);
  return h < 1 ? 'bir saatten az' : h < 48 ? `~${Math.round(h)} sa` : `~${Math.round(h / 24)} gün`;
};
function inFlight(state: GameState, st: PoliticalState, home: Body, to: Body, col: Colony, u: Unit, r: MineRun, say: Say): void {
  const s = u.spaceflight!;
  const mine = { type: 'mine' as const, unitId: u.id };
  const orbit = { type: 'orbit' as const, unitId: u.id, atTick: state.tick };
  if (s.ascentS !== undefined) return say.busy('kalkışta');
  if (s.mission && !s.burn && !s.land && state.tick % 720 === 30 && s.mission.goal && s.mission.goal.body !== u.bodyId) {
    // Twice a day: does the way still lead there? A body nobody had measured may have bent it.
    const f = forecast(state, st, u, s.mission);
    if (f && f.result?.outcome !== 'done') return say.give({ ...orbit, op: 'cancel' }, 'yol bozuldu: yeniden hesaplanacak');
  }
  if (s.mission) return say.busy(`${r.back ? 'eve dönüyor' : `${to.name} yolunda`}: varış ${hoursTo(state, s.mission.etaS)}`);
  if (s.plan || s.burn || s.land || s.order) return say.busy('manevrada');
  if (s.landed) {
    if (u.bodyId === home.id && (r.back || tonnesIn(u.craft!.cargo) > 0)) {
      const why = recoverIssue(state, st, u);
      if (why) return say.wait(why);
      r.aboard = tonnesIn(u.craft!.cargo);
      return say.give({ ...orbit, op: 'recover' }, 'yük boşaltmaya alınıyor');
    }
    if (u.bodyId !== to.id) return liftoffIssue(state, u) ? say.wait('araç başka bir yerde duruyor') : say.give({ ...orbit, op: 'liftoff' }, 'kalkıyor');
    return onGround(state, st, home, to, col, u, r, say, mine, orbit);
  }
  // Free in an orbit: home with a load, or out to the body.
  if (r.back) {
    // Any own ground will do that has room for the load; where none has, any at all.
    const load = tonnesIn(u.craft!.cargo);
    const fits = (i: number) => clearRoom(st, home, col, i) >= load;
    const soft = (i: number) => softKg(s, home, i) >= s.dryKg;
    const down = (only?: ReadonlySet<number>) => {
      const site = r.site !== undefined && !groundIssue(s, home, r.site) ? r.site : homeSite(st, s, home, load, only);
      if (site === null) return null;
      const also = home.sectors.filter((q) => q.owner === st.id && (!only || only.has(q.index)) && (fits(q.index) || !fits(site)) && (soft(q.index) || !soft(site))).map((q) => q.index);
      return planFor(state, st.id, u.id, { body: home.id, op: 'land', altitudeKm: parkingKm(home), sector: site, ...(r.site === undefined ? { also } : {}) });
    };
    // ASTEROİT-1.1: first ground from which it can be hauled to a facility that renews its stage. One that came down on own ground cut
    // off by a neighbour waited there for good. Where no such ground can be reached, any own ground, as before.
    const near = r.site === undefined ? nearShop(state, st, home, u.craft!.look.style) : null;
    const first = near && down(near);
    const p = first?.ok ? first : down();
    if (!p) return say.wait(r.site !== undefined ? (groundIssue(s, home, r.site) ?? 'eve iniş yeri yok') : 'eve iniş yeri yok: ısı kalkanı, paraşüt, ayak ve uygun kendi karonuz gerekir', RETRY_H);
    if (!p.ok) return say.wait(`dönüş: ${p.reason}`, RETRY_H);
    return say.give({ ...orbit, op: 'mission', nodes: p.nodes, goal: p.goal }, 'eve dönüyor');
  }
  // Off the ground there with too little left to work: home, before it is a wreck.
  if (u.bodyId === to.id && !r.oneWay && s.kit!.drill && dimFor(state, to, s) && !worksDark(s)) {
    r.back = true;
    return say.busy('enerji kazıya yetmez: dönüyor');
  }
  const altitudeKm = parkingKm(to);
  const found = pickTile(state, st, col, to, s, r);
  // Its scanner first reads from orbit where anything shows; only then it goes down. Known ore, or a tile the player named, needs no such look.
  const known = found === null ? null : pickLode(state, st, col, to, found, s.kit!.drill?.kgH ?? 0, r.res);
  const post = found !== null && storedAt(st, to, found, r.res).length > 0;
  const todo = !post && r.sector === undefined && s.kit!.scanW && !(known && !settles(state, st, col, r, known)) && !(dimFor(state, to, s) && (s.powerWh ?? 0) - keepWh(s) < s.kit!.scanW) ? unsurveyed(st, to).length : 0;
  const tile = todo ? null : found;
  if (tile === null) {
    if (u.bodyId === to.id && parkedAt(s, wellsOf(state.bodies).by.get(to.id)!, altitudeKm)) {
      if (todo) return say.busy(`yörüngeden taranıyor: ${to.sectors.length - todo}/${to.sectors.length} karo`);
      if (r.sector !== undefined || unsurveyed(st, to).length) return say.busy('yörüngeden zemin haritalanıyor');
      // Looked at all of it: nothing to dig for. What was learnt stays.
      if (r.oneWay || !s.kit!.drill) return say.end('done');
      r.back = true;
      return say.busy('kazılacak yatak belirtisi yok: boş dönüyor');
    }
    const p = planFor(state, st.id, u.id, { body: to.id, op: 'orbit', altitudeKm });
    return p.ok ? sure(state, st, home, p.end, r, say, () => say.give({ ...orbit, op: 'mission', nodes: p.nodes, goal: p.goal }, `${to.name} yolunda`)) : say.wait(p.reason, RETRY_H);
  }
  const p = planFor(state, st.id, u.id, { body: to.id, op: 'land', altitudeKm, sector: tile });
  if (!p.ok) return say.wait(p.reason, RETRY_H);
  sure(state, st, home, p.end, r, say, () => say.give({ ...orbit, op: 'mission', nodes: p.nodes, goal: p.goal }, `${to.name} yolunda`));
}
/** Before it leaves home: could it come back from there? Only an agreed one-way craft goes without. */
function sure(state: GameState, st: PoliticalState, home: Body, end: Parameters<typeof returnOf>[2], r: MineRun, say: Say, go: () => void): void {
  // A moon it knows of but has not measured is in no reckoning, and would bend the way.
  const loose = state.bodies.find((b) => b.kind === 'moon' && b.orbit?.parentId === home.id && [1, 2].includes(skyLevel(st, b)));
  if (loose) return say.wait(`${loose.name} uydusunun yörüngesi ölçülmedi: yol hesabı güvenilir olmaz (gözlemevi ölçer)`, RETRY_H);
  if (!r.oneWay) {
    const b = returnOf(state, st, end, home);
    if (!b.ok) return say.wait(b.reason, RETRY_H);
    if (b.lands === undefined) return say.wait('dönüşte eve inecek yer yok', RETRY_H);
    const least = Math.max(1, r.minT);
    const to = findBody(state, r.to)!;
    const k = end.s.kit;
    if (home.atmosphereKm > 0 && softLoad(st, end.s, end.s.dryKg, home) < least) return say.wait(`${least} t yükle hiçbir kendi karonuza yumuşak inemez: daha çok paraşüt veya daha az asgari yük gerekir`, RETRY_H);
    if (k?.drill && dimFor(state, to, end.s) && !worksDark(end.s)) return say.wait('orada ışık yok denecek kadar az ve batarya kazıya yetmez: daha çok batarya veya üreteç gerekir', RETRY_H);
    if (end.s.kit?.drill && loadFor(end.s.landed ? end.s : { ...end.s, fuelKg: Math.max(0, end.s.fuelKg - DOWN_KG) }, b.needKms, least) < least) return say.wait(`dönüşte ${least} t yük için itici kalmıyor: daha büyük depo veya daha az asgari yük gerekir`, RETRY_H);
  }
  go();
}

/** Whether a craft there has no electricity left for work and the light brings none back. */
function flatFor(state: GameState, body: Body, s: Spaceflight): boolean {
  return dimFor(state, body, s) && (s.powerWh ?? 0) < 1.03 * keepWh(s);
}
/** Electricity for one more tile without any light: reading it and a few hours of drilling. */
const worksDark = (s: Spaceflight): boolean => (s.powerWh ?? 0) - keepWh(s) >= SCAN_H * (s.kit!.scanW ?? 0) + 4 * (s.kit!.drill?.useW ?? 0);
const dimFor = (state: GameState, body: Body, s: Spaceflight): boolean => !!s.kit && meanW(s.kit, state.bodies, body, body.radiusKm, timeAt(state.tick)) < 1.3 * s.kit.houseW;
function onGround(state: GameState, st: PoliticalState, home: Body, to: Body, col: Colony, u: Unit, r: MineRun, say: Say, mine: { type: 'mine'; unitId: Id }, orbit: { type: 'orbit'; unitId: Id; atTick: number }): void {
  const s = u.spaceflight!;
  const at = s.landed!.sector;
  const kit = s.kit!;
  const work = u.craft!.work;
  // In the dark nothing fills the battery again: what it brought is what there is to dig with.
  const flat = flatFor(state, to, s);
  if (work && flat && work.wait) return say.give({ ...mine, op: 'stop' }, 'enerji bitti: kazı durdu');
  // Slow ground: what was asked for is enough.
  if (work?.op === 'dig' && !r.oneWay && tonnesIn(u.craft!.cargo) >= r.minT && r.minT > 0 && (lodesAt(state, st, to, at, kit.drill?.kgH ?? 0).find((l) => l.res === work.res)?.kgH ?? Infinity) < SLOW_KGH) {
    r.back = true;
    return say.give({ ...mine, op: 'stop' }, 'asgari yük hazır, kazı yavaş: dönüyor');
  }
  // What was asked for from a post's store went to something else meanwhile.
  if (work?.op === 'stow' && work.wait) return say.give({ type: 'settle', op: 'halt', unitId: u.id }, 'yükleme bitti');
  if (work?.op === 'stow') return say.busy(`karakolun deposundan yükleniyor: ${tonnesIn(u.craft!.cargo)}/${tonnesIn(work.cargo)} t`);
  if (work) return work.wait ? say.wait(work.wait) : say.busy(work.op === 'scan' ? 'zemin okunuyor' : `kazıyor: ${tonnesIn(u.craft!.cargo)}/${r.cap ?? holdT(u)} t`);
  const load = tonnesIn(u.craft!.cargo);
  if (r.back) return say.give({ ...orbit, op: 'liftoff' }, 'yükle kalkıyor');
  // KOLONİ-1: its own post there has dug already: that ore is loaded; an own drill works the same deposit beside the rig.
  if (to.sectors[at]!.owner === st.id && to.sectors[at]!.camp && holdT(u) && !r.oneWay) {
    if (r.cap === undefined) {
      const c = homeCap(state, st, u, home);
      if (c.t < 1) return say.wait(c.why ?? 'dönüş yolu yok', RETRY_H);
      r.cap = c.t;
    }
    const most = Math.min(holdT(u), r.cap);
    const more = fromPost(state, st, col, to, at, r.res, Math.max(0, most - load));
    if (load < most && pairs(more).length) {
      const cargo = { ...u.craft!.cargo };
      for (const [m, t] of pairs(more)) cargo[m] = (cargo[m] ?? 0) + t;
      const l = u.craft!.larder ?? { food: 0, liquid: 0 };
      return say.give({ type: 'settle', op: 'stow', unitId: u.id, cargo, folk: kit.folk ?? 0, food: l.food, liquid: l.liquid }, 'karakolun deposundan yükleniyor');
    }
    if (load >= Math.max(1, Math.min(r.minT, most))) {
      r.back = true;
      return say.give({ ...orbit, op: 'liftoff' }, 'yükle kalkıyor');
    }
    if (!kit.drill) return say.wait('karakolun deposunda yük birikiyor');
  }
  const next = nextScan(st, to, at);
  // Ground that holds only what a mine at home brings up in an hour is read on, and left for a better sign if the propellant allows it.
  const seen = kit.drill ? pickLode(state, st, col, to, at, kit.drill.kgH, r.res) : null;
  const plain = !!seen && settles(state, st, col, r, seen);
  // Reading the depths takes three times as much: in the dark that electricity is kept for the drill.
  if (next && !flat && kit.scanW && (next === 'surface' || (!load && !(kit.drill && (dimFor(state, to, s) || (seen && !plain))) && (!st.sounded?.[String(to.id)]?.includes(at) || oreSigns(state, st, to, at).below > 0)))) return say.give({ ...mine, op: 'scan' }, 'zemin okunuyor');
  if (next === 'surface') return say.wait('zemin okunmadı: tarayıcılı bir araç veya sonda gerekir', RETRY_H);
  if (!kit.drill || !holdT(u)) {
    // A scanner goes on to the next tile it has not read, as long as it can still set down there.
    const tile = r.sector === undefined ? pickTile(state, st, col, to, s, r) : null;
    if (tile === null || s.fuelKg < 0.08 * kit.tankKg) return say.end('done');
    return say.give({ ...orbit, op: 'liftoff' }, 'sonraki karoya geçiyor');
  }
  if (r.cap === undefined && !r.oneWay) {
    const c = homeCap(state, st, u, home);
    if (c.t < 1) return say.wait(c.why ?? 'dönüş yolu yok', RETRY_H);
    r.cap = c.t;
  }
  const cap = Math.min(holdT(u), r.cap ?? Infinity);
  const lode = flat ? null : seen;
  // Every hop costs propellant: what it can bring home is worked out anew where it comes down.
  const hopLeaves = () => r.oneWay || homeCap(state, st, { ...u, spaceflight: { ...s, fuelKg: Math.max(0, s.fuelKg - HOP_KG) } }, home).t >= Math.max(1, r.minT);
  if (plain && !flat && !load && r.sector === undefined && !dimFor(state, to, s) && pickTile(state, st, col, to, s, r, SIGN) !== null && hopLeaves()) {
    delete r.cap;
    return say.give({ ...orbit, op: 'liftoff' }, 'burada yalnız evde de bulunan cevher var: işaret veren karoya geçiyor');
  }
  if (load < cap && roomT(u) > 0 && lode && mineIssue(state, st.id, { ...mine, op: 'dig', res: lode.res }) === null) return say.give({ ...mine, op: 'dig', res: lode.res, ...(cap < holdT(u) ? { most: cap } : {}) }, 'kazıyor');
  if (load >= Math.max(1, Math.min(r.minT, cap)) || (load > 0 && !lode)) {
    if (r.oneWay) return say.busy('tek yön: yük yerinde bekliyor');
    r.back = true;
    return say.give({ ...orbit, op: 'liftoff' }, 'yükle kalkıyor');
  }
  // Nothing of use here: another tile that is known or can be read, as long as what the hop burns leaves enough for the way home.
  const hop = !flat && (!dimFor(state, to, s) || worksDark(s)) && r.sector === undefined && pickTile(state, st, col, to, s, r) !== null;
  if (hop && hopLeaves()) {
    delete r.cap;
    return say.give({ ...orbit, op: 'liftoff' }, 'başka karoya geçiyor');
  }
  // Better home with an empty hold than out of propellant there.
  if (!r.oneWay && !load && returnOf(state, st, flyFor(state, st, u)!, home).ok) {
    r.back = true;
    return say.give({ ...orbit, op: 'liftoff' }, flat ? 'enerji bitti: boş dönüyor' : hop ? 'başka karoya itici kalmadı: boş dönüyor' : 'kazılacak cevher yok: boş dönüyor');
  }
  say.wait(r.res ? 'aranan cevher bilinen karolarda yok ya da kilitli' : 'bilinen kazılabilir cevher yok', RETRY_H);
}
