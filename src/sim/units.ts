/** Unit movement along body circumference, atmosphere rings and orbits (F0-05). */
import { TICK_SECONDS } from './constants';
import { sectorOf, stepToward } from './coords';
import { blockedReason, designOf } from './speciesRules';
import { atan2Turns, turnDiff, wrapTurns } from './dmath';
import { findBody, timeAt } from './orbit';
import { nearestUnknown, reservedSectors, retargetExplorer, revealAround, samplesSilent, sampleWorth } from './explore';
import { surveyTicks } from './economy';
import type { GameState, Unit } from './types';
import { arriveSurvey, face, moveVehicle } from './vehicles';
import type { TickEvent } from './events';
import { craftEnvironment, stepProbe } from './probeFlight';
import { alarms, loseCrew, madeW, stepLife, withPower } from './craft';
import { settleOrder } from './spaceflight';

/**
 * F5.0-06 automatic survey: an exploring scout with autoSurvey starts the
 * sample analysis where it stands when the sector is explored but not yet
 * analysed by its state (same time as the survey command); true if it did.
 */
export function autoSurveyHere(state: GameState, u: Unit): boolean {
  if (!u.autoSurvey || u.kind !== 'scout' || u.surveyEnd >= 0) return false;
  const st = state.states.find((x) => x.id === u.owner);
  const body = findBody(state, u.bodyId);
  if (!st?.assayed || !body || body.surfaceKind !== 'rocky') return false;
  const sec = Math.min(body.sectors.length - 1, Math.floor(u.angle * body.sectors.length));
  const worth = sampleWorth(st, body, sec);
  if (!worth) return false;
  if (worth === 'silent' && !samplesSilent(st, body, nearestUnknown(state, u))) return false;
  // K2-1: one team per sample: a second one moves on instead of repeating the same analysis.
  if (reservedSectors(state, u, body.sectors.length).has(sec)) return false;
  u.status = 'idle';
  u.targetAngle = null;
  delete u.surveyDeep;
  u.surveyEnd = state.tick + surveyTicks(st);
  return true;
}

export function updateUnits(state: GameState, events: TickEvent[]): void {
  for (const u of state.units) {
    if (u.kind === 'satellite') {
      if (u.spaceflight) {
        const body = findBody(state, u.bodyId);
        const was = u.spaceflight;
        const env = body && craftEnvironment(body, was);
        let next = env ? stepProbe(was, was.kit ? withPower(env, madeW(was.kit, state.bodies, body, was.position, timeAt(state.tick))) : env) : null;
        if (next?.kit) {
          next = stepLife(next);
          for (const alarm of alarms(was, next)) events.push({ type: 'craftAlarm', stateId: u.owner, unitId: u.id, alarm });
        }
        // An order is over when nothing of it is left to burn; what came of it is measured, a crash is no success.
        if (next?.order && env && (next.impact || (!next.plan && !next.burn))) {
          next = settleOrder(next, env, state.tick + 1);
          events.push({ type: 'flightResult', stateId: u.owner, unitId: u.id, outcome: next.result!.outcome, targetKm: next.result!.targetKm });
        }
        if (u.crew && u.craft && (!next || next.impact || next.life?.health === 0)) loseCrew(state, u);
        if (!next || next.impact) {
          const reason = next ? 'yüzey çarpışması' : 'yörünge durumu hesap sınırının dışında';
          if (u.stallReason !== reason) events.push({ type: 'unitStalled', unitId: u.id, reason });
          u.stallReason = reason;
          u.status = 'stalled';
        }
        if (body && next) {
          u.spaceflight = next;
          u.angle = atan2Turns(next.position.y, next.position.x);
          const { x, y } = next.position;
          u.altitudeKm = Math.max(0, Math.sqrt(x * x + y * y) - body.radiusKm);
        }
        continue;
      }
      // Inertial orbit; analytic circular period (APPROXIMATION).
      u.angle = wrapTurns(u.angle + TICK_SECONDS / u.orbitPeriodS);
      continue;
    }
    if (u.kind === 'vehicle') {
      moveVehicle(state, u, events);
      continue;
    }
    if (u.status !== 'moving' || u.targetAngle === null) continue;
    moveAlongSurface(state, u, events);
  }
}

function moveAlongSurface(state: GameState, u: Unit, events: TickEvent[]): void {
  const body = findBody(state, u.bodyId)!;
  const n = body.sectors.length;
  const next = stepToward(u.angle, u.targetAngle!, u.speed);
  const surface = u.kind === 'ground' || u.kind === 'scout';
  if (surface) {
    // Check every sector crossed on the way (handles wrap and multi-sector steps).
    const from = sectorOf(u.angle, n);
    const to = sectorOf(next.angle, n);
    const dir = turnDiff(next.angle, u.angle) >= 0 ? 1 : -1;
    for (let i = from; i !== to; ) {
      i = (i + dir + n) % n;
      const sec = body.sectors[i]!;
      const why = blockedReason(designOf(state, u.owner), body, sec);
      if (why) {
        if (u.status !== 'stalled') events.push({ type: 'unitStalled', unitId: u.id, reason: why });
        u.status = 'stalled';
        u.stallReason = why;
        if (u.explore) {
          u.explore = false;
          events.push({ type: 'exploreDone', unitId: u.id, reason: why });
        }
        return;
      }
    }
  }
  const st = surface ? state.states.find((x) => x.id === u.owner) : undefined;
  const before = st?.known ? sectorOf(u.angle, n) : -1;
  face(u, turnDiff(next.angle, u.angle));
  u.angle = next.angle;
  // F2.1-06: physical movement reveals sectors (only for states with a knowledge map).
  if (st?.known && (sectorOf(u.angle, n) !== before || next.arrived)) revealAround(state, st, body, sectorOf(u.angle, n));
  if (next.arrived) {
    u.status = 'idle';
    u.targetAngle = null;
    // F6.3-05: a tile analysis assigned from the map starts on arrival.
    if (u.kind === 'scout') arriveSurvey(state, u);
    events.push({ type: 'unitArrived', unitId: u.id });
    if (u.explore && !autoSurveyHere(state, u)) {
      const t = retargetExplorer(state, u);
      if (t.sector === null) {
        u.explore = false;
        events.push({ type: 'exploreDone', unitId: u.id, reason: t.reason });
      }
    }
  }
}
