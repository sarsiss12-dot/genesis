/**
 * KOLONİ-1 (KOL-05, DEC-0152): when an AI sends people or machines to live elsewhere. It gives the player's own two orders (a design,
 * a voyage) and only from plenty: a fed colony of some size, a measured world whose ground it has seen, a ship it can build and
 * that gets there in a trial. Which it wants follows its strategy; nobody is made to go.
 */
import type { Command } from './commands';
import { campsOf } from './camps';
import { habitatOf, sites, targetIssue, kitOfStyle } from './habitat';
import { daysLeft, supplyOf } from './larders';
import { colonyOf, homeColony, type ColonyFlows } from './life';
import { landingSite } from './missionOrders';
import { oreNeeds } from './oreSupply';
import { LIQUID_KG, solventT } from './hold';
import { findBody } from './orbit';
import { hasTech } from './research';
import { skyLevel } from './sky';
import { spaceStats } from './spaceDesign';
import { handOf, pairs } from './stores';
import { usualTrip, type Job } from './voyages';
import type { Body, Colony, GameState, PoliticalState } from './types';
import { allDesigns, styleOf } from './vehicles';

/** People at home before anybody is sent away: eight of them are then no loss. */
export const SETTLE_FROM = 5000;
/** Days of supply under which a settlement is sent more, trip included. */
export const SUPPLY_AT = 150;
/** Days between two tries (each flies one trip in advance), and the stock it keeps as a multiple of the bill. */
const TRY_DAYS = 3;
const PLENTY = 2;
const NAME: Partial<Record<Job, string>> = { settle: 'Yerleşimci', post: 'Karakol gemisi', supply: 'İkmal gemisi' };

const crowd = (st: PoliticalState, b: Body): number => b.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0);
/** Measured worlds that could be lived on, the nearest first: moons of home, then other worlds; those of the open air before the rest. */
function worlds(state: GameState, st: PoliticalState, home: Body): Body[] {
  const near = (b: Body) => (b.orbit?.parentId === home.id ? 0 : 1);
  return state.bodies
    .filter((b) => (b.kind === 'moon' || b.kind === 'planet') && b.id !== home.id && b.orbit && !colonyOf(st, b.id) && !targetIssue(st, b, 'settle') && (near(b) === 0 || b.orbit.parentId === home.orbit?.parentId))
    .sort((a, b) => near(a) - near(b) || a.orbit!.radiusKm - b.orbit!.radiusKm || a.id - b.id);
}
const wantsPeople = (st: PoliticalState, strategy: string): boolean => strategy === 'growth' && !!st.life;

/** What an AI with room to spare still has to learn before it can go (empty: nothing, or nowhere to go). */
export function settleNeed(state: GameState, st: PoliticalState, strategy: string): string[] {
  if (!st.vehicles || !hasTech(st, 'C_LAUNCH') || !wantsPeople(st, strategy)) return [];
  const col = homeColony(state, st);
  const home = col && findBody(state, col.bodyId);
  if (!home || crowd(st, home) < SETTLE_FROM || (st.life!.colonies.length ?? 0) > 1) return [];
  const list = worlds(state, st, home);
  if (!list.length) return [];
  const out = ['C_ORBIT', 'A_EXOBIO'];
  if (list.every((b) => habitatOf(state, st, b, styleOf(st)).fit === 'unknown')) out.push('C_ASTRONOMY');
  return out.filter((t) => !hasTech(st, t));
}

export function settleSteps(state: GameState, st: PoliticalState, col: Colony, f: Pick<ColonyFlows, 'foodProd' | 'foodUse' | 'liquidProd' | 'liquidUse'>, strategy: string): Command[] {
  if (!st.vehicles || !hasTech(st, 'C_LAUNCH') || !hasTech(st, 'C_ORBIT') || st.voyages?.length) return [];
  if (col !== homeColony(state, st)) return [];
  const home = findBody(state, col.bodyId)!;
  const own = home.sectors.filter((q) => q.owner === st.id);
  if (!own.some((q) => q.buildings.launchpad) || col.yard?.orders.length || (state.units.some((u) => u.owner === st.id && u.spaceflight && !u.spaceflight.landed && u.spaceflight.kit?.seats))) return [];
  const style = styleOf(st);
  // A settlement that runs low comes before a new one. A home that is short itself still gives what is less than a hundredth of its stock.
  const spares = (l: { food: number; liquid: number }) => (col.food >= 48 * f.foodUse || col.food >= 100 * l.food) && (solventT(col) >= 48 * f.liquidUse || solventT(col) >= (100 * l.liquid * LIQUID_KG) / 1000);
  for (const c of st.life!.colonies) {
    if (c === col) continue;
    const body = findBody(state, c.bodyId)!;
    if (!campsOf(body, st.id)?.room || !crowd(st, body)) continue;
    const left = daysLeft(supplyOf(state, st, body, c));
    if (left === null || left > SUPPLY_AT) continue;
    return tryTrip(state, st, col, home, body, 'supply', style, spares);
  }
  // New ground only while home feeds itself.
  if (col.hunger || f.foodProd < f.foodUse || f.liquidProd < f.liquidUse) return [];
  const day = Math.floor(state.tick / 1440) + st.id;
  if (day % TRY_DAYS) return [];
  const turn = Math.floor(day / TRY_DAYS);
  if (hasTech(st, 'A_EXOBIO') && wantsPeople(st, strategy) && st.life!.colonies.length < 2 && crowd(st, home) >= SETTLE_FROM) {
    const list = worlds(state, st, home).filter((b) => ['open', 'closed'].includes(habitatOf(state, st, b, style).fit) && landingSite(st, b) !== null);
    if (list.length) return tryTrip(state, st, col, home, list[turn % list.length]!, 'settle', style);
  }
  // Machines only for an ore that home does not give and that was read there.
  if (hasTech(st, 'C_ASTEROID')) {
    const { missing } = oreNeeds(st, col, home);
    if (!missing.size) return [];
    const list = state.bodies.filter((b) => (b.kind === 'moon' || b.family === 'captured') && b.orbit?.parentId === home.id && skyLevel(st, b) >= 3 && !b.sectors.some((q) => q.owner === st.id));
    const goal = list.find((b) => sites(state, st, b, kitOfStyle(style, 'post'), missing)[0]?.ores.some((o) => !o.locked && missing.has(o.res)));
    if (goal) return tryTrip(state, st, col, home, goal, 'post', style);
  }
  return [];
}
/** The design if there is none yet, else the voyage once the bill is there from plenty (what is short is ordered to be made). */
function tryTrip(state: GameState, st: PoliticalState, col: Colony, home: Body, to: Body, job: Job, style: ReturnType<typeof styleOf>, spares?: (l: { food: number; liquid: number }) => boolean): Command[] {
  const trip = usualTrip(state, st, home, to, job, style);
  if (typeof trip === 'string') return [];
  const { fit, load } = trip;
  if (job === 'supply' && !load.food && !load.liquid && !pairs(load.cargo).length) return [];
  if (spares && !spares(load)) return [];
  const name = `${NAME[job]} ${fit.size + 1}`;
  const plan = allDesigns(st.vehicles!).find((b) => b.cls === 'space' && b.name === name);
  if (!plan) {
    const { t } = fit;
    return [{ type: 'vehicle', op: 'design', name, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: t.id, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) }];
  }
  const { cost } = spaceStats(plan);
  const poor = pairs(cost).filter(([m, t]) => handOf(col, m) < (job === 'supply' ? 1 : PLENTY) * t && !(col.finals ?? []).some((x) => x.material === m));
  if (poor.length) return poor.map(([m, t]) => ({ type: 'final', op: 'add', bodyId: home.id, material: m, count: Math.ceil(PLENTY * t - handOf(col, m)) }));
  if (pairs(cost).some(([m, t]) => handOf(col, m) < t)) return [];
  return [{ type: 'voyage', op: 'start', job, from: home.id, to: to.id, bp: plan.id, ...load, risk: true }];
}
