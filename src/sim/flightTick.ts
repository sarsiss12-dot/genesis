/** UZAY-ARAÇ-1 D: one game minute of every craft that really flies or stands: physics, supplies, plans, what it sees. */
import { TICK_SECONDS } from './constants';
import { alarms, isDead, lifeKg, loseCrew, madeW, MOUTH_KG, mouths, stepLife, withPower } from './craft';
import { sectorOf } from './coords';
import { atan2Turns, wrapTurns } from './dmath';
import type { TickEvent } from './events';
import { markKnown } from './explore';
import { settleFrame, wellsOf, type Well } from './gravity';
import { stand } from './landing';
import { flyMinute, missionOver, passTime, settleMission, wellEnvironment } from './mission';
import { findBody, rotationAt, timeAt } from './orbit';
import { craftEnvironment, stepProbe } from './probeFlight';
import { sightRadius } from './sight';
import { bookLife, larderKg, LIQUID_KG, RATION_KG } from './hold';
import { powerMode, settleOrder, type Spaceflight } from './spaceflight';
import { skyLevel } from './sky';
import { withoutBoost } from './spaceDesign';
import type { Body, GameState, PoliticalState, Unit } from './types';

/** Minutes between two pictures of the ground, and how far up a camera still maps (radii). */
const PICTURE_TICKS = 10;
const PICTURE_RADII = 4;

export function flyUnit(state: GameState, u: Unit, events: TickEvent[]): void {
  const was = u.spaceflight!;
  const body = findBody(state, u.bodyId);
  if (!body) return;
  const t = timeAt(state.tick);
  if (was.landed) return standing(state, u, body, events);
  const wells = wellsOf(state.bodies);
  let well: Well | undefined = wells.by.get(body.id);
  let next: Spaceflight | null;
  const made = was.kit ? madeW(was.kit, state.bodies, body, was.position, t) : 0;
  if (!well || was.ascentS !== undefined || was.plan || was.impact || was.order) {
    next = stepProbe(was, withPower(craftEnvironment(body, was), made));
    // The two-burn plan of the height planner belongs to one body: carried out of its reach, it is over.
    const moved = well && next && next.ascentS === undefined && !next.impact ? settleFrame(well, next, t + TICK_SECONDS) : null;
    if (moved && next) {
      next = { ...next, ...moved.motion };
      delete next.plan;
      well = moved.well;
    }
  } else {
    const f = flyMinute({ well, t, s: was }, wellEnvironment(well, was, made));
    next = f && f.s;
    if (f) well = f.well;
  }
  if (next?.kit) {
    const fed = stepLife(next);
    ate(u, next, fed);
    next = eatHold(u, fed);
    for (const alarm of alarms(was, next)) events.push({ type: 'craftAlarm', stateId: u.owner, unitId: u.id, alarm });
  }
  const at = well?.body ?? body;
  // An order is over when nothing of it is left to burn; what came of it is measured, a crash is no success.
  if (next?.order && (next.impact || (!next.plan && !next.burn))) next = settleOrder(next, craftEnvironment(at, next), state.tick + 1);
  else if (next?.mission && well && missionOver(next, well, t + TICK_SECONDS)) next = settleMission(next, well, state.tick + 1);
  const r = next?.result;
  if (r && r !== was.result) events.push({ type: 'flightResult', stateId: u.owner, unitId: u.id, outcome: r.outcome, targetKm: r.targetKm, op: r.op, ...(r.body !== undefined ? { body: r.body } : {}) });
  if (u.crew && u.craft && (!next || next.impact || next.life?.health === 0)) loseCrew(state, u);
  if (next?.kit?.folk && (next.impact || next.life?.health === 0)) next = loseFolk(u, next, events);
  if (!next || next.impact) {
    const reason = next ? 'yüzey çarpışması' : 'yörünge durumu hesap sınırının dışında';
    if (u.stallReason !== reason) events.push({ type: 'unitStalled', unitId: u.id, reason });
    u.stallReason = reason;
    u.status = 'stalled';
  }
  if (!next) return;
  // The belly fell away in orbit: the craft no longer has it, in its picture and in the books.
  if (was.kit?.boost && next.kit && !next.kit.boost && u.craft) u.craft = { ...u.craft, look: withoutBoost(u.craft.look) };
  u.spaceflight = next;
  if (at.id !== u.bodyId) {
    u.bodyId = at.id;
    events.push({ type: 'craftFrame', stateId: u.owner, unitId: u.id, body: at.id });
  }
  place(u, at, next);
  const st = state.states.find((s) => s.id === u.owner);
  if (!st || next.impact) return;
  if (next.landed) {
    settleDown(state, st, u, at);
    return;
  }
  if (state.tick % PICTURE_TICKS === u.id % PICTURE_TICKS && at.kind !== 'star' && next.ascentS === undefined && powerMode(next) === 'normal' && !isDead(next)) picture(state, st, u, at, next);
}

/** What went out of the cabin's stores between two moments, for the books. */
function ate(u: Unit, was: Spaceflight, now: Spaceflight): void {
  const kg = was.kit && was.life && now.life ? mouths(was.kit) * (was.life.days - now.life.days) : 0;
  bookLife('craft', u.id, 'used', -kg * RATION_KG, (-kg * LIQUID_KG) / 5);
}

/**
 * KOLONİ-1.1: what a ship has brought to people of its own is theirs. A grown ship that stands empty in their settlement lives on its own
 * stores and not on the hold: it ate more a day than the eight it had come to feed, and no reckoning of theirs knew of it.
 */
function given(state: GameState, u: Unit, body: Body, s: Spaceflight): boolean {
  const sec = s.landed ? body.sectors[s.landed.sector] : undefined;
  if (!sec || sec.owner !== u.owner || !sec.population || !s.kit || s.kit.folk || s.kit.crew) return false;
  return !state.states.find((x) => x.id === u.owner)?.runs?.some((r) => r.craft === u.id);
}

/** KOLONİ-1: with the stores of the cabin gone, people aboard and a grown craft live on what lies in the hold for the settlement: a day at a time, most of the liquid won back. */
function eatHold(u: Unit, s: Spaceflight): Spaceflight {
  const l = u.craft?.larder;
  const n = s.kit ? mouths(s.kit) : 0;
  if (!l || !n || !s.life || s.life.days > 0 || s.life.health === 0) return s;
  const drink = Math.ceil(n / 5);
  if (l.food < n || l.liquid < drink) return s;
  const before = larderKg(l);
  const left = { food: l.food - n, liquid: l.liquid - drink };
  const { larder: _l, ...craft } = u.craft!;
  u.craft = { ...craft, ...(left.food || left.liquid ? { larder: left } : {}) };
  bookLife('craft', u.id, 'spilt', 0, (n * LIQUID_KG) / 5 - drink * LIQUID_KG);
  // Out of the hold and into the cabin, where the day uses it up; the odd kilograms of a portion broken for few are spilled.
  return { ...s, dryKg: s.dryKg - (before - larderKg(left)) + (s.life.mass ? n * MOUTH_KG : 0), life: { ...s.life, days: 1 } };
}

/** KOLONİ-1: settlers who did not live to land. They had left the books of their colony when they set out. */
function loseFolk(u: Unit, s: Spaceflight, events: TickEvent[]): Spaceflight {
  const { folk, ...kit } = s.kit!;
  // Given to space or to the ground, and what was stored for them with them.
  const gone = { ...s, kit };
  const kg = lifeKg(s) - lifeKg(gone);
  bookLife('craft', u.id, 'lost', -folk! * (s.life?.days ?? 0) * RATION_KG, (-folk! * (s.life?.days ?? 0) * LIQUID_KG) / 5);
  events.push({ type: 'settle', stateId: u.owner, what: 'lost', body: u.bodyId, unitId: u.id, people: folk! });
  return { ...gone, dryKg: s.dryKg - kg };
}

/** Where the unit is on the map: seen from the stars in flight, fixed to the ground when it stands. */
function place(u: Unit, body: Body, s: Spaceflight): void {
  if (s.landed) {
    u.layer = 'surface';
    u.angle = wrapTurns(s.landed.angle);
    u.altitudeKm = 0;
    u.status = 'idle';
    return;
  }
  const { x, y } = s.position;
  u.layer = 'orbit';
  u.angle = atan2Turns(y, x);
  u.altitudeKm = Math.max(0, Math.sqrt(x * x + y * y) - body.radiusKm);
}

/** Touchdown: what stands on a body has seen it; the ground around is explored as far as a craft looks. */
function settleDown(state: GameState, st: PoliticalState, u: Unit, body: Body): void {
  if (!st.known) return;
  const n = body.sectors.length;
  const at = u.spaceflight!.landed!.sector;
  const r = sightRadius(n, 'unit');
  const out: number[] = [];
  for (let k = -r; k <= r; k++) out.push((at + k + n) % n);
  markKnown(st, body.id, out);
}

/** A craft that passes near a body measures it, and its camera maps the ground below (relief only, no deposits). */
function picture(state: GameState, st: PoliticalState, u: Unit, body: Body, s: Spaceflight): void {
  if (!st.sky || !st.known) return;
  const key = String(body.id);
  // The arc an observatory was watching it along ends here: a measured body has none (a save with one was refused).
  const measured = (b: Body) => {
    const { since: _since, ranged: _ranged, ...e } = st.sky![String(b.id)] ?? { level: 0, progress: 0 };
    st.sky![String(b.id)] = { ...e, level: 3, progress: 0 };
  };
  if (skyLevel(st, body) < 3) measured(body);
  // KOLONİ-1.1 (DEC-0156): inside the pull of another planet it sees that planet's moons as well: its way there leads among them. Those of a
  // body people of its own look up from are found with an observatory, as before.
  if (!st.life?.colonies.some((c) => c.bodyId === body.id)) for (const b of state.bodies) if (b.kind === 'moon' && b.orbit?.parentId === body.id && skyLevel(st, b) < 3) measured(b);
  const n = body.sectors.length;
  if (!n || body.surfaceKind !== 'rocky' || u.altitudeKm > PICTURE_RADII * body.radiusKm) return;
  const at = sectorOf(wrapTurns(atan2Turns(s.position.y, s.position.x) - rotationAt(body, timeAt(state.tick + 1))), n);
  const r = sightRadius(n, 'satellite');
  const had = st.mapped?.[key] ?? [];
  const set = new Set(had);
  for (let k = -r; k <= r; k++) set.add((at + k + n) % n);
  if (set.size !== had.length) (st.mapped ??= {})[key] = [...set].sort((a, b) => a - b);
}

function standing(state: GameState, u: Unit, body: Body, events: TickEvent[]): void {
  const was = u.spaceflight!;
  const t = timeAt(state.tick + 1);
  const made = was.kit ? madeW(was.kit, state.bodies, body, was.position, timeAt(state.tick)) : 0;
  const fed = stand(passTime(was, made, 1), body, t);
  ate(u, was, fed);
  let next = given(state, u, body, fed) ? fed : eatHold(u, fed);
  for (const alarm of alarms(was, next)) events.push({ type: 'craftAlarm', stateId: u.owner, unitId: u.id, alarm });
  if (u.crew && u.craft && next.life?.health === 0) loseCrew(state, u);
  if (next.kit?.folk && next.life?.health === 0) next = loseFolk(u, next, events);
  u.spaceflight = next;
  place(u, body, next);
}
