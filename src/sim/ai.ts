/**
 * Early AI life loop (F3.0-07, GEN-AI-01 partial, KI-0024). AI states (species
 * origin 'ai') take small, sparse, budgeted decisions with exactly the
 * player's tools: every decision is an ordinary command envelope that goes
 * through validateCommand/applyCommand in the tick. The AI reads only its own
 * colonies, its own sectors and what it knows; it gets no free resources and
 * no impossible habitat moves (the command validation enforces both).
 *
 * Each decision round (every AI_PERIOD_TICKS, offset from the life hour) a
 * state may: fix labour back to automatic, switch wild harvest between
 * sustainable/aggressive/restore by its personality, build one food, liquid
 * or housing building it can afford where it is useful, and send an idle
 * scout to explore. F4.0-09: building goes through the shared economic
 * planner (suggestBuild: food, liquid, housing, energy, mining, refining,
 * storage) as work orders; scouts analyse deposits. Personality is derived from the state id (no RNG draw):
 * 'bold' harvests aggressively in a crisis, 'cautious' protects the ground
 * and builds instead. Full strategic AI (expansion, diplomacy, war) is F6/F9.
 */
import { hash32 } from './biosphere';
import { validateCommand, type Envelope } from './commands';
import { colonyFlows, fieldsOf, MAX_ACTIVE_ORDERS, ORDER_CREW, type ColonyFlows } from './life';
import { designOf } from './speciesRules';
import { wildFloraCap } from './ecology';
import { findBody } from './orbit';
import { isAssayed, suggestBuild } from './economy';
import { JOBS, type GameState, type Id, type JobMap, type PoliticalState } from './types';

export const AI_PERIOD_TICKS = 360;
/** Decisions happen 30 ticks after the life hour, so they act on fresh flows. */
export const AI_OFFSET_TICKS = 30;
/** At most this many commands per AI state per round. */
export const AI_BUDGET = 4;

export type Personality = 'bold' | 'cautious';
export function personalityOf(stateId: Id): Personality {
  return hash32(stateId, 11) % 2 === 0 ? 'bold' : 'cautious';
}

/** F4.0-01 (KI-0026): the state's current controller decides, not the species' origin. */
export function isAiState(_state: GameState, st: PoliticalState): boolean {
  return st.controller === 'ai' && st.life !== null;
}

/**
 * AI labour plan while work orders wait (F4.0-09): farms and pumps first, then
 * upkeep plus a construction crew, then services, then wild harvest only as
 * far as food is short, then industry; the rest forages. Permille shares of
 * the workforce for the 'manual' policy (the same command a player uses).
 */
export function buildFirstShares(f: ColonyFlows, crew: number): JobMap {
  const wf = f.workforce;
  let left = wf;
  const give = (want: number) => {
    const v = Math.max(0, Math.min(left, want));
    left -= v;
    return v;
  };
  const wild = f.demand.food - f.coreFood;
  const food0 = give(f.coreFood);
  const build = give(f.upkeep + crew);
  const service = give(f.demand.service);
  const short = f.foodProd < f.foodUse ? wild : 0;
  const food1 = give(short);
  const industry = give(f.demand.industry);
  const food2 = give(wild - short);
  const pm = (v: number) => Math.floor((v * 1000) / wf);
  return { food: pm(food0 + food1 + food2), industry: pm(industry), build: pm(build), service: pm(service) };
}

function decideColony(state: GameState, st: PoliticalState, f: ColonyFlows, out: Envelope[]): void {
  const issuer = st.id;
  const body = findBody(state, f.bodyId)!;
  const col = st.life!.colonies.find((c) => c.bodyId === f.bodyId)!;
  const d = designOf(state, st.id);
  const persona = personalityOf(st.id);
  const push = (env: Envelope) => {
    if (out.length < AI_BUDGET && validateCommand(state, env).ok) out.push(env);
  };
  // F4.0-09: with work orders waiting, construction comes right after food (small colonies
  // otherwise never free a crew); without orders, back to automatic allocation.
  const wantBuild = col.orders.some((o) => !o.paused);
  if (wantBuild && f.workforce > 0) {
    const shares = buildFirstShares(f, MAX_ACTIVE_ORDERS * ORDER_CREW);
    const cur = col.labor.shares;
    if (col.labor.mode !== 'manual' || JOBS.some((j) => Math.abs(cur[j] - shares[j]) > 25)) push({ issuer, cmd: { type: 'setLabor', bodyId: f.bodyId, mode: 'manual', shares } });
  } else if (!wantBuild && col.labor.mode !== 'auto') push({ issuer, cmd: { type: 'setLabor', bodyId: f.bodyId, mode: 'auto' } });

  // Wild harvest policy.
  const lowFood = f.foodProd < f.foodUse && col.food < f.foodUse * 48;
  for (const sec of body.sectors) {
    if (sec.owner !== issuer || d.metabolism !== 'heterotroph') continue;
    const mode = col.harvest[String(sec.index)] ?? 'sustainable';
    const wcap = wildFloraCap(body, sec, fieldsOf(d, sec));
    if (wcap === 0) continue;
    if (mode === 'aggressive' && (!lowFood || sec.soil < 700)) push({ issuer, cmd: { type: 'setHarvest', bodyId: body.id, sector: sec.index, mode: 'sustainable' } });
    else if (mode === 'sustainable' && sec.soil < 600 && f.staffing.build >= 900) push({ issuer, cmd: { type: 'setHarvest', bodyId: body.id, sector: sec.index, mode: 'restore' } });
    else if (mode === 'restore' && sec.soil >= 900) push({ issuer, cmd: { type: 'setHarvest', bodyId: body.id, sector: sec.index, mode: 'sustainable' } });
    else if (mode === 'sustainable' && lowFood && persona === 'bold' && sec.soil >= 800 && sec.flora * 10 >= wcap * 7) push({ issuer, cmd: { type: 'setHarvest', bodyId: body.id, sector: sec.index, mode: 'aggressive' } });
  }

  // F4.0-09: one building per round through the shared planner (same preview/validation as the
  // player's zones), never while two orders wait: food/liquid, housing, energy, raw materials, refining.
  // F4.1-01: a colony short of food or liquid may keep a third order waiting (food first).
  const short = f.foodProd < f.foodUse || f.liquidProd < f.liquidUse;
  if (col.orders.length < (short ? MAX_ACTIVE_ORDERS : 2)) {
    const sug = suggestBuild(state, st, col, f, body.sectors.filter((s) => s.owner === issuer).map((s) => s.index), 'ai');
    if (!('none' in sug)) push({ issuer, cmd: { type: 'build', bodyId: body.id, sector: sug.sector, building: sug.building, layer: sug.layer } });
  }
  // Strategy (deterministic per state): technical production raises refined targets once; conservation keeps raw reserves.
  const strat = strategyOf(st.id);
  if (Object.keys(col.targets).length === 0) {
    if (strat === 'industry') push({ issuer, cmd: { type: 'setTarget', bodyId: body.id, material: 'components', amount: 300 } });
    else if (strat === 'conserve') push({ issuer, cmd: { type: 'setTarget', bodyId: body.id, material: 'iron', amount: 3000 } });
    else push({ issuer, cmd: { type: 'setTarget', bodyId: body.id, material: 'silicate', amount: 5000 } });
  }
  void d;
}

/** F4.0-09: limited economic personalities (fast growth / conservation / technical production). */
export type Strategy = 'growth' | 'conserve' | 'industry';
export function strategyOf(stateId: Id): Strategy {
  return (['growth', 'conserve', 'industry'] as const)[hash32(stateId, 17) % 3]!;
}

/** Commands the AI states issue this tick (empty except on decision ticks). */
export function aiCommands(state: GameState): Envelope[] {
  // F4.0-01: the first round follows the first processed life hours (never before an hour has elapsed).
  if (state.tick % AI_PERIOD_TICKS !== AI_OFFSET_TICKS || state.tick < AI_PERIOD_TICKS) return [];
  const out: Envelope[] = [];
  for (const st of state.states) {
    if (!isAiState(state, st)) continue;
    const mine: Envelope[] = [];
    for (const col of st.life!.colonies) decideColony(state, st, colonyFlows(state, st, col), mine);
    for (const u of state.units) {
      if (mine.length >= AI_BUDGET) break;
      if (u.owner === st.id && u.kind === 'scout' && !u.explore && u.status !== 'moving' && u.surveyEnd < 0) {
        // F4.0-03: analyse the deposits where the scout stands if unknown, else explore further.
        const body = findBody(state, u.bodyId)!;
        const sec = Math.min(body.sectors.length - 1, Math.floor(u.angle * body.sectors.length));
        const survey: Envelope = { issuer: st.id, cmd: { type: 'survey', unitId: u.id } };
        const env: Envelope = !isAssayed(st, body.id, sec) && validateCommand(state, survey).ok ? survey : { issuer: st.id, cmd: { type: 'explore', unitId: u.id } };
        if (validateCommand(state, env).ok) mine.push(env);
      }
    }
    out.push(...mine);
  }
  return out;
}
