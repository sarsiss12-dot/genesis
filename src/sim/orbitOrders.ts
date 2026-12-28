import { automaticManeuver, futureManeuver, type ManeuverPreview } from './orbitManeuver';
import { isDead, meanW, withPower } from './craft';
import { findBody, timeAt } from './orbit';
import { craftEnvironment } from './probeFlight';
import { hasTech } from './researchState';
import { flightOrbit, settleOrder, type FlightEnvironment, type Spaceflight } from './spaceflight';
import type { Body, GameState, Id, Unit } from './types';

/**
 * `atTick`: the tick the plan was worked out at; `maxKg`: propellant the player agreed to. The host always works the plan out
 * anew from where the craft really is: a running clock costs no confirmation while it stays within what was agreed.
 */
type Base = { type: 'orbit'; unitId: Id; atTick: number; maxKg?: number };
export type OrbitCommand = Base & (
  { op: 'altitude'; altitudeKm: number } |
  { op: 'node'; alongKms: number; radialKms: number; delayTicks: number } |
  { op: 'cancel' }
);

export const MAX_NODE_DELAY_TICKS = 120;
/** A plan older than this is no longer what the player looked at. */
export const PLAN_LIFE_TICKS = 120;

export function orbitShape(c: Record<string, unknown>): boolean {
  const whole = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
  const limit = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1;
  if (!whole(c.unitId) || !whole(c.atTick) || (c.maxKg !== undefined && !(typeof c.maxKg === 'number' && c.maxKg >= 0 && c.maxKg <= 1e9))) return false;
  if (c.op === 'altitude') return typeof c.altitudeKm === 'number' && c.altitudeKm > 0 && c.altitudeKm <= 2500;
  if (c.op === 'node') return limit(c.alongKms) && limit(c.radialKms) && whole(c.delayTicks) && (c.delayTicks as number) <= MAX_NODE_DELAY_TICKS;
  return c.op === 'cancel';
}

/** The surroundings a plan is worked out in: with the electricity the craft makes on average. */
export function planEnvironment(state: GameState, body: Body, craft: Spaceflight): FlightEnvironment {
  const { x, y } = craft.position;
  return withPower(craftEnvironment(body, craft), meanW(craft.kit, state.bodies, body, Math.sqrt(x * x + y * y), timeAt(state.tick)));
}

type Decision = { ok: false; reason: string } | { ok: true; unit: Unit; preview?: Extract<ManeuverPreview, { ok: true }> };

export function orbitDecision(state: GameState, issuer: Id, cmd: OrbitCommand): Decision {
  const rejected = (reason: string) => ({ ok: false as const, reason });
  // Absent, foreign and non-controllable units give the same answer.
  const unit = state.units.find((u) => u.id === cmd.unitId && u.owner === issuer && u.spaceflight);
  if (!unit) return rejected('kumanda edilebilir sonda yok');
  if (cmd.atTick > state.tick || (cmd.op !== 'cancel' && state.tick - cmd.atTick > (cmd.maxKg === undefined ? 0 : PLAN_LIFE_TICKS))) return rejected('planın saati değişti, güncel konumdan yeniden hesaplayın');
  const player = state.states.find((s) => s.id === issuer);
  if (!player || !hasTech(player, 'C_ORBIT')) return rejected('Yörünge prensibi araştırması gerekli');
  const body = findBody(state, unit.bodyId);
  if (!body) return rejected('sondanın bağlı olduğu gövde bulunamadı');
  const craft = unit.spaceflight!;
  if (cmd.op === 'cancel') return craft.ascentS !== undefined || !(craft.plan || craft.burn) ? rejected('iptal edilebilir manevra yok') : { ok: true, unit };
  const env = planEnvironment(state, body, craft);
  if (isDead(craft)) return rejected('araç yaşamıyor: emir alamaz');
  const preview = cmd.op === 'altitude'
    ? automaticManeuver(craft, env, cmd.altitudeKm)
    : futureManeuver(craft, env, cmd.alongKms, cmd.radialKms, cmd.delayTicks);
  if (preview.ok && cmd.maxKg !== undefined && preview.usedKg > cmd.maxKg) return rejected(`geçen sürede plan pahalandı (${Math.ceil(preview.usedKg)} kg, onaylanan ${Math.floor(cmd.maxKg)} kg): yeniden onaylayın`);
  return preview.ok ? { ok: true, unit, preview } : preview;
}

export function applyOrbit(state: GameState, issuer: Id, cmd: OrbitCommand): void {
  const result = orbitDecision(state, issuer, cmd);
  if (!result.ok) return;
  const { unit, preview } = result;
  const craft = unit.spaceflight!;
  if (preview) {
    const env = craftEnvironment(findBody(state, unit.bodyId)!, craft);
    const orbit = flightOrbit(preview.arrived, env.gm)!;
    const targetKm = cmd.op === 'altitude' ? cmd.altitudeKm : (orbit.periapsisKm + orbit.apoapsisKm!) / 2 - env.surfaceKm;
    unit.spaceflight = { ...preview.flight, order: { op: cmd.op === 'altitude' ? 'altitude' : 'node', targetKm, tick: state.tick, fuelKg: craft.fuelKg } };
    return;
  }
  // What was burnt stays burnt; the craft goes on where it is.
  const free = { ...craft };
  delete free.plan;
  delete free.burn;
  unit.spaceflight = settleOrder(free, craftEnvironment(findBody(state, unit.bodyId)!, craft), state.tick, 'cancelled');
}
