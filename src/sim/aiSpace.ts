/**
 * UZAY-ARAÇ-1 (DEC-0136): the first way of an AI into space. It answers with the player's own orders (design, build, space), pays the
 * same bills from the same stores and waits for the same work, propellant and power. One craft, only from plenty and only while
 * its people are fed: no strategy of fleets and other bodies yet.
 */
import { BUILD_COST_V2 } from './economy';
import type { Command } from './commands';
import { isOcean } from './coords';
import type { ColonyFlows } from './life';
import { findBody } from './orbit';
import { hasTech } from './research';
import { spaceTemplates } from './spaceDesign';
import { handOf } from './stores';
import type { Colony, GameState, Material, PoliticalState } from './types';
import { allDesigns, facilityOf, styleOf } from './vehicles';

/** Stock an AI keeps, as a multiple of what the pad takes. */
const PLENTY = 2;
const NAME = 'Öncü sonda';

/** What to try next, the best first (an order that is refused is no harm: the next one is tried). */
export function spaceSteps(state: GameState, st: PoliticalState, col: Colony, f: Pick<ColonyFlows, 'foodProd' | 'foodUse' | 'liquidProd' | 'liquidUse'>): Command[] {
  if (!st.vehicles || !hasTech(st, 'C_LAUNCH') || state.units.some((u) => u.owner === st.id && u.spaceflight)) return [];
  if (col.hunger || f.foodProd < f.foodUse || f.liquidProd < f.liquidUse) return [];
  const body = findBody(state, col.bodyId)!;
  const own = body.sectors.filter((q) => q.owner === st.id);
  const pad = own.find((q) => q.buildings.launchpad && q.damage <= 250);
  const at = { type: 'space' as const, bodyId: body.id };
  const craft = col.yard?.ready[0];
  if (craft && pad) {
    if (craft.launch || craft.move) return [];
    return craft.sector === pad.index ? [{ ...at, op: 'launch', craft: craft.id }] : [{ ...at, op: 'move', craft: craft.id, sector: pad.index }];
  }
  const works = facilityOf(styleOf(st));
  const shops = own.filter((q) => q.buildings[works]);
  if (!pad) {
    if (col.orders.some((o) => o.building === 'launchpad')) return [];
    const rich = Object.entries(BUILD_COST_V2.launchpad).every(([m, t]) => handOf(col, m as Material) >= PLENTY * t);
    // Beside the works if it has room there; dry ground before the open sea.
    const order = [...own].sort((a, b) => Number(!!b.buildings[works]) - Number(!!a.buildings[works]) || Number(isOcean(body, a)) - Number(isOcean(body, b)) || a.index - b.index);
    return rich ? order.map((q) => ({ type: 'build' as const, bodyId: body.id, sector: q.index, building: 'launchpad' as const })) : [];
  }
  if (craft || col.yard?.orders.length || !shops.length) return [];
  const plan = allDesigns(st.vehicles).find((b) => b.cls === 'space' && b.name === NAME);
  if (!plan) {
    const t = spaceTemplates(state, st, body, styleOf(st)).find((x) => x.id === 'sp_probe');
    if (!t || t.issues.length) return [];
    return [{ type: 'vehicle', op: 'design', name: NAME, cls: 'space', role: 'scout', parts: { ...t.parts }, tpl: 'sp_probe', ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) }];
  }
  return [...shops].sort((a, b) => Number(b === pad) - Number(a === pad)).map((q) => ({ ...at, op: 'build', sector: q.index, bp: plan.id }));
}
