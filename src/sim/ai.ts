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
 * scout to explore. Personality is derived from the state id (no RNG draw):
 * 'bold' harvests aggressively in a crisis, 'cautious' protects the ground
 * and builds instead. Full strategic AI (expansion, diplomacy, war) is F6/F9.
 */
import { hash32 } from './biosphere';
import { validateCommand, type Envelope } from './commands';
import { colonyFlows, farmFactor, fieldsOf, pumpYield, type ColonyFlows } from './life';
import { canBuildIn, designOf } from './speciesRules';
import { wildFloraCap } from './ecology';
import { findBody } from './orbit';
import type { BuildingType, GameState, Id, PoliticalState, Sector } from './types';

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

function bestSector(state: GameState, st: PoliticalState, bodyId: Id, score: (sec: Sector) => number): Sector | null {
  const body = findBody(state, bodyId)!;
  const d = designOf(state, st.id);
  let best: Sector | null = null;
  let bestScore = 0;
  for (const sec of body.sectors) {
    if (sec.owner !== st.id || !canBuildIn(d, body, sec)) continue;
    const v = score(sec);
    if (v > bestScore) {
      best = sec;
      bestScore = v;
    }
  }
  return best;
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
  if (col.labor.mode !== 'auto') push({ issuer, cmd: { type: 'setLabor', bodyId: f.bodyId, mode: 'auto' } });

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

  // One building per round, only if useful and affordable (validation checks cost and labour).
  let want: BuildingType | null = null;
  let site: Sector | null = null;
  if (f.liquidProd < f.liquidUse) {
    want = 'pump';
    site = bestSector(state, st, f.bodyId, (sec) => pumpYield(d, body, sec));
  } else if (f.foodProd * 100 < f.foodUse * 105) {
    want = 'farm';
    site = bestSector(state, st, f.bodyId, (sec) => farmFactor(d, body, sec));
  } else if (f.population * 100 >= f.housing * 95) {
    want = 'housing';
    site = bestSector(state, st, f.bodyId, (sec) => 1 + sec.population);
  }
  if (want && site) push({ issuer, cmd: { type: 'build', bodyId: body.id, sector: site.index, building: want } });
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
      if (u.owner === st.id && u.kind === 'scout' && !u.explore && u.status !== 'moving') {
        const env: Envelope = { issuer: st.id, cmd: { type: 'explore', unitId: u.id } };
        if (validateCommand(state, env).ok) mine.push(env);
      }
    }
    out.push(...mine);
  }
  return out;
}
