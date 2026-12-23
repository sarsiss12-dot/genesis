/**
 * F6.3-05 tile tasks: "Keşfe gönder" (go and map the tile) and "Analiz et" (go and run the
 * deposit analysis there). The candidate list holds the player's idle scout teams and idle
 * vehicles on that body that can really do it: a passable route for their medium, for a
 * vehicle the fuel for the leg plus the way back to a dock (with the safety margin), the
 * sampler for an analysis. They are ordered by the earliest safe finish (travel + work),
 * not by distance; ties by unit id (deterministic). Units on a task are never taken; a tile
 * already targeted by another unit of the player is refused (no duplicate).
 */
import { sectorOf } from './coords';
import { wrapTurns } from './dmath';
import { isAssayed, surveyTicks } from './economy';
import { findBody } from './orbit';
import { effectiveSpeed, etaTicks } from './pace';
import { blockedReason, designOf } from './speciesRules';
import { classPass, rangeCheck, route, vehicleStats } from './vehicles';
import type { GameState, Id, Unit } from './types';

export type AssignTask = 'explore' | 'survey';
export interface AssignCommand {
  type: 'assign';
  bodyId: Id;
  sector: number;
  task: AssignTask;
  /** A chosen candidate (absent: the earliest safe finish). */
  unitId?: Id;
}
export interface AssignCandidate {
  unitId: Id;
  kind: 'scout' | 'vehicle';
  /** Route length in sectors, travel and total hours to the finish. */
  dist: number;
  travelH: number;
  finishH: number;
  note: string;
}
export interface AssignResult {
  candidates: AssignCandidate[];
  /** Why there is no candidate (or what was left out), for the tile panel. */
  reason: string | null;
  skipped: string[];
}

/** K2-0: remaining game hours of a unit's current leg at its real speed (null: not on its way). */
export function unitEtaH(state: GameState, u: Unit): number | null {
  const body = findBody(state, u.bodyId);
  if (!body || u.status !== 'moving' || u.targetAngle === null) return null;
  let turns: number | undefined;
  if (u.kind === 'vehicle' && u.vehicle?.look) {
    const n = body.sectors.length;
    const r = route(n, sectorOf(u.angle, n), sectorOf(u.targetAngle, n), classPass(body, u.vehicle.look.cls));
    if (r && r.dist > 0) turns = r.dir > 0 ? wrapTurns(u.targetAngle - u.angle) : wrapTurns(u.angle - u.targetAngle);
  }
  const t = etaTicks(u, turns);
  return t === null ? null : Math.ceil(t / 60);
}
const ceilH = (ticks: number) => Math.max(0, Math.ceil(ticks / 60));

/** The sector a unit of this state already heads for or works on (manual move, task, analysis, pending analysis). */
function targetOf(state: GameState, u: Unit): number | null {
  const body = findBody(state, u.bodyId);
  if (!body) return null;
  const n = body.sectors.length;
  if (u.surveyAt !== undefined) return u.surveyAt;
  if (u.kind === 'vehicle' && u.vehicle && 'task' in u.vehicle && u.vehicle.task.kind === 'move') return u.vehicle.task.sector;
  if (u.kind === 'scout' && u.status === 'moving' && !u.explore && u.targetAngle !== null) return sectorOf(u.targetAngle, n);
  return null;
}

/** Scout route over passable sectors (shorter direction first); null when both are blocked. */
function scoutRoute(state: GameState, u: Unit, to: number): number | null {
  const body = findBody(state, u.bodyId)!;
  const n = body.sectors.length;
  const from = sectorOf(u.angle, n);
  const d = designOf(state, u.owner);
  const ok = (dir: 1 | -1) => {
    let k = 0;
    for (let i = from; i !== to; ) {
      i = (i + dir + n) % n;
      k++;
      if (blockedReason(d, body, body.sectors[i]!)) return null;
    }
    return k;
  };
  const a = ok(1);
  const b = ok(-1);
  return a === null ? b : b === null ? a : Math.min(a, b);
}

export function assignCandidates(state: GameState, stId: Id, bodyId: Id, sector: number, task: AssignTask): AssignResult {
  const out: AssignResult = { candidates: [], reason: null, skipped: [] };
  const st = state.states.find((s) => s.id === stId);
  const body = findBody(state, bodyId);
  if (!st || !body || sector < 0 || sector >= body.sectors.length) return ((out.reason = 'karo yok'), out);
  const n = body.sectors.length;
  if (task === 'survey') {
    if (!st.assayed) return ((out.reason = 'bu dünyada damar analizi yok (klasik kip)'), out);
    if (isAssayed(st, bodyId, sector)) return ((out.reason = 'bu karo zaten analiz edildi'), out);
  }
  const own = state.units.filter((u) => u.owner === stId && u.bodyId === bodyId);
  const busy = own.find((u) => targetOf(state, u) === sector || (u.surveyEnd >= 0 && sectorOf(u.angle, n) === sector));
  if (busy) return ((out.reason = `bu karoya zaten birim ${busy.id} atanmış`), out);
  const work = task === 'survey' ? surveyTicks(st) : 0;
  for (const u of own) {
    if (u.kind === 'scout') {
      if (u.surveyEnd >= 0 || u.status === 'moving' || u.explore || u.surveyAt !== undefined) {
        out.skipped.push(`ekip ${u.id}: görevde`);
        continue;
      }
      const dist = scoutRoute(state, u, sector);
      if (dist === null) {
        out.skipped.push(`ekip ${u.id}: yol yok (ortam/erişim)`);
        continue;
      }
      const ticks = u.speed > 0 ? dist / n / u.speed : Infinity;
      if (!Number.isFinite(ticks)) continue;
      out.candidates.push({ unitId: u.id, kind: 'scout', dist, travelH: ceilH(ticks), finishH: ceilH(ticks + work), note: u.crew ? `${u.crew} kişilik ekip` : 'keşif birimi' });
    } else if (u.kind === 'vehicle' && u.vehicle && 'task' in u.vehicle) {
      const v = u.vehicle;
      if (v.task.kind !== 'idle' || v.retrofit || v.rescue || u.surveyEnd >= 0 || u.surveyAt !== undefined) {
        out.skipped.push(`araç ${u.id}: görevde`);
        continue;
      }
      const s = vehicleStats(v.look.parts);
      if (task === 'survey' && !s.sampler) {
        out.skipped.push(`araç ${u.id}: numune sondası yok`);
        continue;
      }
      const here = sectorOf(u.angle, n);
      const r = route(n, here, sector, classPass(body, v.look.cls));
      if (!r) {
        out.skipped.push(`araç ${u.id}: ortam uyumsuz, rota yok`);
        continue;
      }
      const rc = rangeCheck(state, u, sector);
      if (!rc.ok) {
        out.skipped.push(`araç ${u.id}: ${rc.reason}`);
        continue;
      }
      const tpt = effectiveSpeed(u);
      const ticks = tpt > 0 ? r.dist / n / tpt : Infinity;
      if (!Number.isFinite(ticks)) continue;
      out.candidates.push({ unitId: u.id, kind: 'vehicle', dist: r.dist, travelH: ceilH(ticks), finishH: ceilH(ticks + work), note: `yakıt ${v.fuel}/${rc.need} gerekli` });
    }
  }
  out.candidates.sort((a, b) => a.finishH - b.finishH || a.unitId - b.unitId);
  if (!out.candidates.length) out.reason = out.skipped.length ? `uygun birim yok: ${out.skipped.slice(0, 3).join('; ')}` : 'bu gövdede boşta ekip veya araç yok (Keşif ekibi hazırla / Araçlar)';
  return out;
}

export function assignShape(c: Record<string, unknown>): string | null {
  const int = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v);
  if (!int(c.bodyId) || !int(c.sector)) return 'assign.bodyId/sector must be integers';
  if (c.task !== 'explore' && c.task !== 'survey') return 'assign.task must be explore or survey';
  if (c.unitId !== undefined && !int(c.unitId)) return 'assign.unitId must be an integer';
  return null;
}

export function assignCheck(state: GameState, issuer: Id | 'host', cmd: AssignCommand): string | null {
  if (issuer === 'host') return 'assign must be issued by a state';
  const r = assignCandidates(state, issuer, cmd.bodyId, cmd.sector, cmd.task);
  if (!r.candidates.length) return r.reason;
  if (cmd.unitId !== undefined && !r.candidates.some((c) => c.unitId === cmd.unitId)) return `birim ${cmd.unitId} bu görev için uygun değil`;
  return null;
}

/** Apply after assignCheck: the chosen (or best) candidate moves there; an analysis starts on arrival. */
export function applyAssign(state: GameState, issuer: Id, cmd: AssignCommand): void {
  const r = assignCandidates(state, issuer, cmd.bodyId, cmd.sector, cmd.task);
  const pick = r.candidates.find((c) => c.unitId === cmd.unitId) ?? r.candidates[0]!;
  const u = state.units.find((x) => x.id === pick.unitId)!;
  const body = findBody(state, u.bodyId)!;
  const n = body.sectors.length;
  const here = sectorOf(u.angle, n);
  if (cmd.task === 'survey') u.surveyAt = cmd.sector;
  if (u.kind === 'scout') {
    if (here === cmd.sector) {
      if (cmd.task === 'survey') {
        delete u.surveyAt;
        u.surveyEnd = state.tick + surveyTicks(state.states.find((x) => x.id === issuer)!);
      }
      return;
    }
    u.targetAngle = (cmd.sector + 0.5) / n;
    u.status = 'moving';
    u.stallReason = null;
    u.explore = false;
    return;
  }
  const v = u.vehicle!;
  if (!('task' in v)) return;
  delete v.why;
  if (u.status === 'stalled' && u.stallReason !== 'yakıt bitti') u.status = 'idle';
  if (here === cmd.sector && cmd.task === 'survey') {
    delete u.surveyAt;
    u.surveyEnd = state.tick + surveyTicks(state.states.find((x) => x.id === issuer)!);
    return;
  }
  v.task = { kind: 'move', sector: cmd.sector };
}

export { arriveSurvey } from './vehicles';
