/**
 * UZAY-ARAÇ-1 D: orders for ways between bodies. The order carries the burns themselves, each at its moment of game time, so a
 * clock that ran on while the player looked changes nothing: the craft meets them where they were shown. The host flies them
 * in advance from where the craft really is and takes only what arrives, within the propellant that was agreed.
 */
import { TICK_SECONDS } from './constants';
import { isDead } from './craft';
import { colonyOf } from './life';
import { wellsOf, type Well, type Wells } from './gravity';
import { restPlace } from './landing';
import { flyUntil, MAX_AHEAD_S, MAX_NODES, settleMission, wellEnvironment, type Fly, type Goal, type Mission, type Trace } from './mission';
import { engineOf } from './orbitManeuver';
import type { OrbitCommand } from './orbitOrders';
import { findBody, timeAt } from './orbit';
import { preflight } from './probeFlight';
import { hasTech } from './researchState';
import { skyLevel } from './sky';
import { availableDeltaV, powerMode, type FlightResult, type Spaceflight } from './spaceflight';
import { groundIssue, parkingKm, planMission, type PlanResult, type Style } from './transfer';
import type { Body, GameState, Id, PoliticalState, Unit } from './types';
import { READY_MAX, takeBack } from './yard';

/** The system as a state can reckon with it: bodies whose orbit it has measured, and those they turn round. */
export function knownWells(state: GameState, st: PoliticalState | undefined): Wells {
  return wellsOf(state.bodies, (b) => skyLevel(st, b) >= 3);
}
/** Bodies a craft may be sent to: measured, not a star, with a hold on a craft. */
export function targets(state: GameState, st: PoliticalState | undefined): Body[] {
  const w = knownWells(state, st);
  return state.bodies.filter((b) => b.kind !== 'star' && w.by.has(b.id));
}
/** Whether a state has seen the ground of a sector: explored, or mapped from afar. */
export const groundSeen = (st: PoliticalState | undefined, body: Body, sector: number): boolean =>
  !st?.known || !!st.known[String(body.id)]?.includes(sector) || !!st.mapped?.[String(body.id)]?.includes(sector);

export function flyFor(state: GameState, st: PoliticalState | undefined, unit: Pick<Unit, 'bodyId' | 'spaceflight'>): Fly | null {
  const well = knownWells(state, st).by.get(unit.bodyId);
  return well && unit.spaceflight ? { well, t: timeAt(state.tick), s: unit.spaceflight } : null;
}

const flying = (s: Spaceflight): string | null =>
  s.impact ? 'araç yüzeye çarptı' : isDead(s) ? 'araç yaşamıyor: emir alamaz' : s.ascentS !== undefined ? 'araç hâlâ kalkışta' : powerMode(s) === 'flat' ? 'araç enerjisiz: emir alamaz' : null;

/** Works a way out for the screen (or the computer player); nothing changes in the world. */
export function planFor(state: GameState, issuer: Id, unitId: Id, ask: { body: Id; op: 'orbit' | 'land'; altitudeKm: number; sector?: number }, style: Style = 'economic'): PlanResult {
  const no = (reason: string): PlanResult => ({ ok: false, reason });
  const st = state.states.find((s) => s.id === issuer);
  const unit = state.units.find((u) => u.id === unitId && u.owner === issuer && u.spaceflight);
  if (!unit) return no('kumanda edilebilir araç yok');
  return planUnit(state, st, unit, ask, style);
}
/** The same for a craft that need not exist yet (missionFit.ts). */
export function planUnit(state: GameState, st: PoliticalState | undefined, unit: Pick<Unit, 'bodyId' | 'spaceflight'>, ask: { body: Id; op: 'orbit' | 'land'; altitudeKm: number; sector?: number }, style: Style = 'economic'): PlanResult {
  const no = (reason: string): PlanResult => ({ ok: false, reason });
  if (!st || !hasTech(st, 'C_ORBIT')) return no('Yörünge prensibi araştırması gerekli');
  const s = unit.spaceflight!;
  const why = flying(s) ?? (s.landed ? 'araç yerde duruyor: önce kalkış' : s.burn || s.plan || s.mission ? 'önce süren manevrayı iptal edin' : null);
  if (why) return no(why);
  const f = flyFor(state, st, unit);
  const to = knownWells(state, st).by.get(ask.body);
  if (!f || !to?.up) return no('hedefin yörüngesi ölçülmedi: gözlemevi veya yakın geçiş gerekir');
  const goal = goalOf(st, to.body, ask);
  return typeof goal === 'string' ? no(goal) : planMission(f, state.bodies, to, goal, style);
}
/** The goal with its place on the ground, or why it cannot be one. */
export function goalOf(st: PoliticalState | undefined, body: Body, ask: { op: 'orbit' | 'land'; altitudeKm: number; sector?: number }): Goal | string {
  const altitudeKm = Math.max(0, ask.altitudeKm);
  if (ask.op === 'orbit') return altitudeKm > body.atmosphereKm + 20 && altitudeKm <= 20_000 ? { body: body.id, op: 'orbit', altitudeKm } : `yörünge ${Math.ceil(body.atmosphereKm + 21)}–20.000 km arasında olmalı`;
  const sector = ask.sector;
  if (body.surfaceKind !== 'rocky') return 'bu gövdenin inilecek katı yüzeyi yok';
  if (sector === undefined || !body.sectors[sector]) return 'iniş karosu seçilmedi';
  if (!groundSeen(st, body, sector)) return 'bu karonun yüzeyi görülmedi: önce yörüngeden haritalanmalı';
  return { body: body.id, op: 'land', altitudeKm, sector, angle: restPlace(body, sector).angle };
}

export interface Forecast {
  /** Where the flight ends that was looked at; null: beyond what can be reckoned. */
  end: Fly | null;
  result: FlightResult | null;
  usedKg: number;
  /** The way, for the drawing. */
  trace: Trace[];
}
/** Flies burns in advance in the system as the state knows it, and on for a while (`onS`) after the last. */
export function forecast(state: GameState, st: PoliticalState | undefined, unit: Unit, mission: Pick<Mission, 'nodes' | 'goal'> | null, onS = 0, grain?: number): Forecast | null {
  const f = flyFor(state, st, unit);
  if (!f) return null;
  const trace: Trace[] = [];
  const s: Spaceflight = { ...f.s };
  delete s.result;
  if (mission) s.mission = { nodes: mission.nodes, ...(mission.goal ? { goal: mission.goal } : {}), tick: state.tick, fuelKg: f.s.fuelKg, nextId: 1, etaS: 0 };
  const last = mission?.nodes.at(-1)?.t ?? f.t;
  const o = { bodies: state.bodies, trace, ...(grain ? { grain } : {}) };
  let e = flyUntil({ ...f, s }, mission ? last + 3 * 86_400 : f.t + onS, o);
  let result: FlightResult | null = null;
  if (e?.s.mission) {
    e = { ...e, s: settleMission(e.s, e.well, Math.round(e.t / TICK_SECONDS)) };
    result = e.s.result!;
  }
  const usedKg = f.s.fuelKg - (e?.s.fuelKg ?? f.s.fuelKg);
  if (e && mission && onS > 0 && !e.s.impact && !e.s.landed) e = flyUntil(e, e.t + onS, o);
  return { end: e, result, usedKg, trace };
}

type Answer = { ok: false; reason: string } | { ok: true; unit: Unit };

export function missionDecision(state: GameState, issuer: Id, unit: Unit, cmd: OrbitCommand): Answer {
  const no = (reason: string): Answer => ({ ok: false, reason });
  const ok: Answer = { ok: true, unit };
  const st = state.states.find((s) => s.id === issuer)!;
  const s = unit.spaceflight!;
  if (!hasTech(st, 'C_ORBIT')) return no('Yörünge prensibi araştırması gerekli');
  const why = flying(s);
  if (cmd.op === 'cancel') return why ? no(why) : s.land ? no('iniş başladı: artık durdurulamaz') : s.mission ? ok : no('iptal edilebilir manevra yok');
  if (why) return no(why);
  if (cmd.op === 'recover') return recoverIssue(state, st, unit) === null ? ok : no(recoverIssue(state, st, unit)!);
  if (cmd.op === 'liftoff') {
    const r = liftoffIssue(state, unit);
    return r ? no(r) : ok;
  }
  if (cmd.op !== 'mission') return no('araç bir görev uçuyor: önce iptal edin veya düğümlerini değiştirin');
  if (s.landed) return no('araç yerde duruyor: önce kalkış');
  if (s.burn || s.plan || s.land) return no('motor çalışıyor: yanma bitince yeniden deneyin');
  const now = timeAt(state.tick);
  const { nodes } = cmd;
  if (nodes.length > MAX_NODES) return no(`en çok ${MAX_NODES} düğüm`);
  if (nodes[0]!.t < now) return no('ilk yanmanın zamanı geçti: yeniden hesaplayın');
  if (nodes.at(-1)!.t > now + MAX_AHEAD_S) return no('plan çok uzak bir zamana uzanıyor');
  if (nodes.some((n) => n.along === 0 && n.out === 0)) return no('boş düğüm: hız değişimi yok');
  const g = cmd.goal;
  if (g) {
    const body = findBody(state, g.body);
    if (!body || body.kind === 'star' || skyLevel(st, body) < 3) return no('hedefin yörüngesi ölçülmedi: gözlemevi veya yakın geçiş gerekir');
    const goal = goalOf(st, body, g);
    if (typeof goal === 'string') return no(goal);
    if (g.op === 'land') {
      if (g.angle !== goal.angle) return no('iniş yeri değişti: yeniden hesaplayın');
      const ground = groundIssue(s, body, g.sector!);
      if (ground) return no(ground);
    }
  }
  const p = forecast(state, st, unit, { nodes, ...(g ? { goal: g } : {}) });
  if (!p?.end || !p.result) return no('bu yol hesaplanamıyor');
  if (p.result.outcome === 'lost') return no('bu yol yüzeyde biter: araç çarpar');
  if (p.result.outcome === 'power') return no('yolda enerji biter: motor çalışmaz');
  if (p.result.outcome !== 'done') return no(g ? 'bu düğümler hedefe götürmüyor: yeniden hesaplayın' : 'bir yanma için itici yetmiyor');
  if (cmd.maxKg !== undefined && p.usedKg > cmd.maxKg) return no(`geçen sürede plan pahalandı (${Math.ceil(p.usedKg)} kg, onaylanan ${Math.floor(cmd.maxKg)} kg): yeniden onaylayın`);
  if (s.kit?.crew && !cmd.risk) {
    const home = findBody(state, unit.craft?.home ?? unit.bodyId);
    const r = home ? returnOf(state, st, p.end, home) : null;
    if (r && !r.ok) return no(`mürettebat için dönüş yolu yok (${r.reason}): ayrıca onaylanmalı`);
  }
  return ok;
}

export function applyMission(state: GameState, unit: Unit, cmd: OrbitCommand): void {
  const s = unit.spaceflight!;
  const st = state.states.find((x) => x.id === unit.owner)!;
  if (cmd.op === 'cancel') {
    // What was burnt stays burnt; the craft goes on where it is, on the way it is on.
    const free = { ...s };
    delete free.burn;
    const well = wellsOf(state.bodies).by.get(unit.bodyId)!;
    unit.spaceflight = settleMission(free, well, state.tick, 'cancelled');
  } else if (cmd.op === 'mission') {
    const p = forecast(state, st, unit, { nodes: cmd.nodes, ...(cmd.goal ? { goal: cmd.goal } : {}) });
    const next: Spaceflight = {
      ...s, mission: { nodes: structuredClone(cmd.nodes), ...(cmd.goal ? { goal: structuredClone(cmd.goal) } : {}), tick: state.tick, fuelKg: s.mission?.fuelKg ?? s.fuelKg, nextId: Math.max(...cmd.nodes.map((n) => n.id)) + 1, etaS: p?.end?.t ?? cmd.nodes.at(-1)!.t },
    };
    unit.spaceflight = next;
  } else if (cmd.op === 'liftoff') {
    const { landed: _l, ...rest } = s;
    unit.spaceflight = { ...rest, ascentS: 0 };
    unit.layer = 'orbit';
    unit.status = 'moving';
  } else if (cmd.op === 'recover') {
    const col = colonyOf(st, unit.bodyId)!;
    const n = unit.crew ?? 0;
    const home = findBody(state, unit.craft!.home ?? unit.bodyId);
    if (n && home && home.id !== unit.bodyId) {
      // They came to stay: from the books of the colony they left into those of this one.
      const from = home.sectors.filter((q) => q.owner === unit.owner).sort((a, b) => b.population - a.population || a.index - b.index)[0];
      if (from) from.population = Math.max(0, from.population - n);
      findBody(state, unit.bodyId)!.sectors[s.landed!.sector]!.population += n;
    }
    takeBack(col, unit);
    state.units = state.units.filter((u) => u !== unit);
  }
}

/** A standing craft starts by itself: one rule for the order, and for the forecast of a way back. */
function restart(well: Well, s: Spaceflight): { ok: true; ticks: number; parked: Spaceflight } | { ok: false; reason: string } {
  if (!s.kit?.relaunch) return { ok: false, reason: 'yerden kendi kalkamaz: kalkış motoru ve iniş ayağı gerekir' };
  if (s.landed!.liquid) return { ok: false, reason: 'sıvı üstünden motorla kalkamaz: yüzer rampa gerekir' };
  const { landed: _l, mission: _m, result: _r, ...rest } = s;
  const r = preflight({ ...rest, ascentS: 0 }, wellEnvironment(well, s));
  return r.ok ? r : { ok: false, reason: `${r.reason} (kalan itici ${(s.fuelKg / 1000).toFixed(1)} t)` };
}
/** Why a standing craft cannot start by itself (null: it can). */
export function liftoffIssue(state: GameState, unit: Unit): string | null {
  const s = unit.spaceflight!;
  if (!s.landed) return 'araç yerde değil';
  const r = restart(wellsOf(state.bodies).by.get(unit.bodyId)!, s);
  return r.ok ? null : r.reason;
}
/** Why a standing craft cannot go back to a yard here (null: it can). */
export function recoverIssue(state: GameState, st: PoliticalState, unit: Unit): string | null {
  const at = unit.spaceflight!.landed;
  if (!at) return 'araç yerde değil';
  if (!unit.craft) return 'ilk sonda geri alınamaz';
  const sec = findBody(state, unit.bodyId)?.sectors[at.sector];
  const col = colonyOf(st, unit.bodyId);
  if (!col || sec?.owner !== st.id) return 'araç kendi karonuzda durmuyor: yük ve ekip yalnız kendi deponuza alınır';
  if ((col.yard?.ready.length ?? 0) >= READY_MAX) return `tersanede ${READY_MAX} araç bekliyor: yer yok`;
  return null;
}

export type Return = { ok: true; needKms: number; leftKms: number; hours: number } | { ok: false; reason: string };
/** Whether a craft that has arrived could come back to an orbit round `home` with what is left in its tank: flown, not guessed. */
export function returnOf(state: GameState, st: PoliticalState | undefined, end: Fly, home: Body): Return {
  const no = (reason: string): Return => ({ ok: false, reason });
  const wells = knownWells(state, st);
  const to = wells.by.get(home.id);
  if (!to) return no('dönüş gövdesi ölçülmedi');
  // Down on its own world it is home, whether it can start again or not.
  if (end.well === to && end.s.landed) return { ok: true, needKms: 0, leftKms: spentKms(end.s, end.s.fuelKg), hours: 0 };
  let f = end;
  const had = end.s.fuelKg;
  if (end.s.landed) {
    const up = restart(end.well, end.s);
    if (!up.ok) return no(`tek yön: ${up.reason}`);
    f = { well: end.well, t: end.t + up.ticks * TICK_SECONDS, s: up.parked };
  }
  if (f.well === to) return { ok: true, needKms: spentKms(end.s, had - f.s.fuelKg), leftKms: spentKms(f.s, f.s.fuelKg), hours: (f.t - end.t) / 3600 };
  const back = planMission(f, state.bodies, to, { body: home.id, op: 'orbit', altitudeKm: parkingKm(home) });
  if (!back.ok) return no('tek yön: kalan itici dönüşe yetmiyor');
  const { s } = back.end;
  return { ok: true, needKms: spentKms(end.s, had - s.fuelKg), leftKms: spentKms(s, s.fuelKg), hours: (back.end.t - end.t) / 3600 };
}
const spentKms = (s: Spaceflight, kg: number): number => (kg > 0 ? availableDeltaV(s.dryKg + s.fuelKg - kg, kg, engineOf(s).exhaustKms) : 0);

/** The flattest seen sector of a body for a landing, solid ground first (null: none seen). */
export function landingSite(st: PoliticalState | undefined, body: Body): number | null {
  let best: { sector: number; slope: number } | null = null;
  for (const q of body.sectors) {
    if (!groundSeen(st, body, q.index)) continue;
    const p = restPlace(body, q.index);
    const slope = p.slope + (p.liquid ? 100 : 0);
    if (!best || slope < best.slope) best = { sector: q.index, slope };
  }
  return best && best.sector;
}
