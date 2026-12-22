/**
 * F6.3-03 normal scout teams ("Keşif ekibi hazırla"): a team of the colony's own people trained
 * in a few hours, no vehicle technology. Its members stay in the population but leave the
 * assignable workforce while they train and serve (reservation, never counted twice); cancelling
 * the training refunds its cost, disbanding a team at home returns its people to work.
 * The team walks/swims under the species' habitat rules like the start scout (no teleport).
 */
import { GROUND_SPEED } from './constants';
import { sectorCenter, sectorOf } from './coords';
import { retargetExplorer } from './explore';
import { colonyFlows, colonyOf, reservedCrew } from './life';
export { reservedCrew } from './life';
import { findBody } from './orbit';
import { speciesEffects } from './species';
import { designOf } from './speciesRules';
import type { Colony, GameState, Id, PoliticalState, Unit } from './types';
import type { TickEvent } from './events';

export const SCOUT_TEAM_DEFAULT = 30;
export const SCOUT_TEAM_MIN = 20;
export const SCOUT_TEAM_MAX = 50;
/** Training time (game hours). */
export const SCOUT_TRAIN_H = 8;
/** Food rations per member (two days of provisions) and life liquid (t) per 10 members. */
export const SCOUT_FOOD_PER = 2;
export const SCOUT_LIQUID_PER10 = 1;
/** Teams in training at once, and serving teams per colony (start scout included). */
export const SCOUT_TRAINING_MAX = 2;
export const SCOUT_TEAMS_MAX = 4;
/** Crew of the start scout of a new world (registered once in the personnel ledger). */
export const START_SCOUT_CREW = 20;
/** A team may take at most this share (permille) of the colony's workforce (life safety of small colonies). */
export const SCOUT_WORKFORCE_PERMILLE = 60;

export type TeamCommand =
  | { type: 'scoutTeam'; op: 'train'; bodyId: Id; sector: number; people?: number }
  | { type: 'scoutTeam'; op: 'cancel'; bodyId: Id; id: Id }
  | { type: 'scoutTeam'; op: 'disband'; unitId: Id };

export const teamCost = (people: number) => ({ food: people * SCOUT_FOOD_PER, liquid: Math.ceil((people * SCOUT_LIQUID_PER10) / 10) });

const teamsOf = (state: GameState, st: PoliticalState, col: Colony) => state.units.filter((u) => u.owner === st.id && u.bodyId === col.bodyId && u.kind === 'scout').length + (col.training?.length ?? 0);

export function teamShape(c: Record<string, unknown>): string | null {
  const int = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
  if (c.op === 'train') {
    if (!int(c.bodyId) || !int(c.sector)) return 'scoutTeam.train needs bodyId and sector';
    if (c.people !== undefined && (!int(c.people) || (c.people as number) < SCOUT_TEAM_MIN || (c.people as number) > SCOUT_TEAM_MAX)) return `scoutTeam.people must be ${SCOUT_TEAM_MIN}..${SCOUT_TEAM_MAX}`;
    return null;
  }
  if (c.op === 'cancel') return int(c.bodyId) && int(c.id) ? null : 'scoutTeam.cancel needs bodyId and id';
  if (c.op === 'disband') return int(c.unitId) ? null : 'scoutTeam.disband needs unitId';
  return 'scoutTeam.op must be train, cancel or disband';
}

/** State validation (Turkish player-facing reason, or null). */
export function teamCheck(state: GameState, issuer: Id | 'host', cmd: TeamCommand): string | null {
  if (issuer === 'host') return 'keşif ekibi bir devlet tarafından hazırlanır';
  const st = state.states.find((x) => x.id === issuer);
  if (!st?.life) return 'yaşam ekonomisi yok';
  if (cmd.op === 'disband') {
    const u = state.units.find((x) => x.id === cmd.unitId);
    if (!u || u.owner !== issuer || u.kind !== 'scout') return 'keşif ekibi bulunamadı';
    if (!u.crew) return 'bu birimin kayıtlı ekibi yok (eski kayıt)';
    const body = findBody(state, u.bodyId);
    const col = colonyOf(st, u.bodyId);
    if (!body || !col) return 'ekip koloninin gövdesinde değil';
    if (body.sectors[sectorOf(u.angle, body.sectors.length)]?.owner !== issuer) return 'ekip önce kendi sektörünüze dönmeli';
    if (u.status === 'moving' || u.surveyEnd >= 0) return 'ekip görevde: önce durdurun';
    return null;
  }
  const col = colonyOf(st, cmd.bodyId);
  if (!col) return 'bu gövdede koloniniz yok';
  if (cmd.op === 'cancel') return col.training?.some((t) => t.id === cmd.id) ? null : 'eğitim bulunamadı';
  const body = findBody(state, cmd.bodyId)!;
  const sec = body.sectors[cmd.sector];
  if (!sec || sec.owner !== issuer || sec.population <= 0) return 'ekip yalnız yerleşik kendi sektörünüzde hazırlanır';
  if ((col.training?.length ?? 0) >= SCOUT_TRAINING_MAX) return `aynı anda en fazla ${SCOUT_TRAINING_MAX} ekip eğitilir`;
  if (teamsOf(state, st, col) >= SCOUT_TEAMS_MAX) return `en fazla ${SCOUT_TEAMS_MAX} keşif ekibi`;
  const people = cmd.people ?? SCOUT_TEAM_DEFAULT;
  const f = colonyFlows(state, st, col);
  // Only idle workers join (no farm/plant/mine is emptied: life safety of small colonies), and at
  // most a small share of the workforce serves in teams.
  if (people > f.idle) return `boşta iş gücü yetersiz (${f.idle} kişi boşta, ${people} gerekir)`;
  const reserved = reservedCrew(state, st, col);
  if ((reserved + people) * 1000 > (f.workforce + reserved) * SCOUT_WORKFORCE_PERMILLE) return `iş gücü sınırı: ekipler en fazla iş gücünün %${SCOUT_WORKFORCE_PERMILLE / 10} kadarını alabilir`;
  if (f.foodProd < f.foodUse || col.hunger > 0) return 'besin açığı varken ekip hazırlanmaz (yaşam güvenliği)';
  const c = teamCost(people);
  if (col.food < c.food) return `besin yetersiz (${c.food} tayın gerekir)`;
  if (col.liquid < c.liquid) return `yaşam sıvısı yetersiz (${c.liquid} t gerekir)`;
  return null;
}

export function applyTeam(state: GameState, issuer: Id, cmd: TeamCommand, events: TickEvent[]): void {
  const st = state.states.find((x) => x.id === issuer)!;
  if (cmd.op === 'disband') {
    const i = state.units.findIndex((x) => x.id === cmd.unitId);
    const u = state.units[i]!;
    events.push({ type: 'scoutTeam', stateId: issuer, op: 'disband', people: u.crew ?? 0, unitId: u.id });
    state.units.splice(i, 1);
    return;
  }
  const col = colonyOf(st, cmd.bodyId)!;
  if (cmd.op === 'cancel') {
    const t = col.training!.find((x) => x.id === cmd.id)!;
    col.food += t.food;
    col.liquid += t.liquid;
    col.training = col.training!.filter((x) => x.id !== cmd.id);
    if (!col.training.length) delete col.training;
    events.push({ type: 'scoutTeam', stateId: issuer, op: 'cancel', people: t.people });
    return;
  }
  const people = cmd.people ?? SCOUT_TEAM_DEFAULT;
  const c = teamCost(people);
  col.food -= c.food;
  col.liquid -= c.liquid;
  (col.training ??= []).push({ id: state.nextId++, people, sector: cmd.sector, done: state.tick + SCOUT_TRAIN_H * 60, food: c.food, liquid: c.liquid });
  events.push({ type: 'scoutTeam', stateId: issuer, op: 'train', people });
}

/** Spawn a scout team unit (habitat speed of the species), exploring and analysing by default. */
export function spawnTeam(state: GameState, st: PoliticalState, bodyId: Id, sector: number, crew: number): Unit {
  const body = findBody(state, bodyId)!;
  const mobility = speciesEffects(designOf(state, st.id)).mobility;
  const speed = ((mobility === 1000 ? GROUND_SPEED : (GROUND_SPEED * mobility) / 1000) * 3) / 2;
  const u: Unit = { id: state.nextId++, owner: st.id, kind: 'scout', bodyId, layer: 'surface', angle: sectorCenter(sector, body.sectors.length), altitudeKm: 0, speed, orbitPeriodS: 0, targetAngle: null, status: 'idle', stallReason: null, explore: false, surveyEnd: -1, crew };
  state.units.push(u);
  return u;
}

/** Hourly: finished trainings become teams (auto explore + analysis on, the player may stop them). */
export function trainingHour(state: GameState, st: PoliticalState, col: Colony, events: TickEvent[]): void {
  if (!col.training?.length) return;
  const ready = col.training.filter((t) => t.done <= state.tick);
  if (!ready.length) return;
  col.training = col.training.filter((t) => t.done > state.tick);
  if (!col.training.length) delete col.training;
  for (const t of ready) {
    const u = spawnTeam(state, st, col.bodyId, t.sector, t.people);
    if (st.known) {
      u.autoSurvey = true;
      u.explore = retargetExplorer(state, u).sector !== null;
    }
    events.push({ type: 'scoutTeam', stateId: st.id, op: 'ready', people: t.people, unitId: u.id });
  }
}
