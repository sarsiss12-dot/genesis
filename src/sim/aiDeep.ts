/**
 * KOMPLEKS-3 K3-1 (KI-0068): how an AI colony turns to the underground. It asks only what the state itself knows
 * (its analyses, its scans) and answers with the player's own commands and technologies, one step per decision:
 * a basic ore runs thin on its known surface -> technology for the deep scan -> a scan of own ground by an idle
 * team -> technology for galleries -> a gallery, a grid port and a mine on a deposit the scan has read. Where the
 * scans only gave a signal from below their reach, the better instruments are asked for and the tile is scanned again.
 */
import { mineOptions } from './mining';
import { assignCandidates } from './assign';
import { validateCommand, type Command } from './commands';
import { deepScanLock, industryLimit, lowMark, planHour, surveyDone, usedSlots } from './economy';
import type { ColonyFlows } from './life';
import { isOcean } from './coords';
import { depositKnowledge } from './knowledge';
import { maxUndergroundSlots } from './constants';
import { canExcavate, hasTech } from './research';
import { findBody } from './orbit';
import type { Body, Colony, GameState, PoliticalState, Resource, Sector } from './types';

export interface DeepStep {
  cmd?: Command;
  /** The technology the next step waits for. */
  tech?: string;
}

/** Own ground a gallery can be dug in at all (the excavate rule: solid land above its buried layer). */
const diggable = (body: Body, q: Sector) => !isOcean(body, q) && maxUndergroundSlots(q.undergroundDepthM) > 0;
const hasPort = (q: Sector) => (q.buildings.pylon ?? 0) + (q.undergroundBuildings.pylon ?? 0) > 0;

/** The next step toward an underground source of one of `short` (null: nothing to do, or it is under way). */
export function deepStep(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, short: readonly Resource[]): DeepStep | null {
  if (!st.assayed || !st.research || !short.length) return null;
  const body = findBody(state, col.bodyId)!;
  if (body.surfaceKind !== 'rocky') return null;
  const own = body.sectors.filter((q) => q.owner === st.id);
  const ground = own.filter((q) => diggable(body, q));
  if (!ground.length) return null;
  if (col.orders.some((o) => o.layer === 'underground' && !o.paused)) return null;
  // Nothing scanned yet: nothing below can be read, whatever the tile.
  const blind = !st.deep?.[String(body.id)]?.length;
  const read = new Map<number, ReturnType<typeof mineOptions>>();
  const under = (q: Sector) => {
    if (blind) return [];
    let v = read.get(q.index);
    if (!v) read.set(q.index, (v = mineOptions(state, st, body, q.index, 'underground').filter((o) => !o.lock && short.includes(o.res))));
    return v;
  };
  const served = new Set(own.filter((q) => (q.undergroundBuildings.mine ?? 0) > 0).flatMap((q) => under(q).map((o) => o.res)));
  const missing = short.filter((r) => !served.has(r));
  if (!missing.length) return null;
  const free = (q: Sector) => q.excavatedSlots - usedSlots(q.undergroundBuildings);
  const sources = ground
    .map((q) => ({ q, best: under(q).filter((o) => missing.includes(o.res)).sort((a, b) => a.dist - b.dist || b.tonnes - a.tonnes)[0] }))
    .filter((x) => x.best)
    .sort((a, b) => Number(free(b.q) > 0) - Number(free(a.q) > 0) || Number(hasPort(b.q)) - Number(hasPort(a.q)) || a.best!.dist - b.best!.dist || b.best!.tonnes - a.best!.tonnes || a.q.index - b.q.index);
  if (sources.length) {
    if (!canExcavate(st)) return { tech: 'B_UNDERGROUND' };
    const est = planHour(state, st, col, f, state.tick, false);
    for (const { q, best } of sources) {
      if (!industryLimit(state, st, col, f, est, 'mine', best!.res, true, 'underground').go) continue;
      const at = { bodyId: body.id, sector: q.index };
      const cmd: Command = free(q) <= 0 ? { type: 'excavate', ...at } : !hasPort(q) ? { type: 'build', ...at, building: 'pylon' } : { type: 'build', ...at, building: 'mine', layer: 'underground' };
      if (validateCommand(state, { issuer: st.id, cmd }).ok) return { cmd };
    }
    return null;
  }
  if (deepScanLock(st)) return { tech: 'B_DEEP_SURVEY' };
  // Unscanned own ground, or ground whose deeper signal today's instruments can now tell apart.
  const open = ground.filter((q) => !surveyDone(st, body, q.index, 'underground'));
  let best: { sector: number; unitId: number; finishH: number } | null = null;
  for (const q of open) {
    const c = assignCandidates(state, st.id, body.id, q.index, 'deep').candidates[0];
    if (c && (!best || c.finishH < best.finishH)) best = { sector: q.index, unitId: c.unitId, finishH: c.finishH };
  }
  if (best) return { cmd: { type: 'assign', bodyId: body.id, sector: best.sector, task: 'deep', unitId: best.unitId } };
  if (open.length) {
    // Every team is out. Only when the stock itself is low is one called back from its exploration.
    const hard = missing.some((r) => (col.stock[r] ?? 0) < lowMark(col, r));
    const team = hard && !state.units.some((u) => u.owner === st.id && u.surveyDeep) && state.units.find((u) => u.owner === st.id && u.bodyId === body.id && u.kind === 'scout' && u.explore && u.surveyEnd < 0);
    return team ? { cmd: { type: 'moveUnit', unitId: team.id, targetAngle: team.angle } } : null;
  }
  const below = ground.some((q) => depositKnowledge(state, st.id, body, q, 'underground').below);
  return below && !hasTech(st, 'C_INSTRUMENTS') ? { tech: 'C_INSTRUMENTS' } : null;
}
