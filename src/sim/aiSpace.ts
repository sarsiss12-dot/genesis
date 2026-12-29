/**
 * UZAY-ARAÇ-1 (DEC-0136): the first way of an AI into space. It answers with the player's own orders (design, build, space), pays the
 * same bills from the same stores and waits for the same work, propellant and power. One craft, only from plenty and only while
 * its people are fed: no strategy of fleets and other bodies yet.
 */
import { BUILD_COST_V2 } from './economy';
import type { Command } from './commands';
import { isOcean } from './coords';
import type { ColonyFlows } from './life';
import { kitPart } from './camps';
import { findBody } from './orbit';
import { hasTech } from './research';
import { promise } from './mineRuns';
import { abilityOf, LOAD_T } from './missionFit';
import { oreNeeds } from './oreSupply';
import { skyLevel } from './sky';
import { sizesOf, spaceStats, spaceTemplates } from './spaceDesign';
import { handOf } from './stores';
import type { Body, Colony, GameState, Material, MaterialMap, PoliticalState } from './types';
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
  // A miner in the yard has its own orders, and so has whatever goes to live elsewhere.
  const craft = col.yard?.ready.find((r) => !r.kit?.anchorN && !r.kit?.seats && !st.voyages?.some((v) => v.craft === r.id));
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
    const t = spaceTemplates(state, st, body, styleOf(st)).find((x) => x.id === 'sp_orbit');
    if (!t || t.issues.length) return [];
    return [{ type: 'vehicle', op: 'design', name: NAME, cls: 'space', role: 'scout', parts: { ...t.parts }, tpl: 'sp_orbit', ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) }];
  }
  return [...shops].sort((a, b) => Number(b === pad) - Number(a === pad)).map((q) => ({ ...at, op: 'build', sector: q.index, bp: plan.id }));
}

const MINER = 'Taş madencisi';
/** What the ready miner has with it, for judging a stone before one is built. */
const SCOUT_KIT = { drill: { kgH: 340 }, scanW: 1 };
/** Days between two tries to find a miner that brings something home; each flies one size of tanks there and back in advance. */
const TRY_DAYS = 2;
/** Stones caught by the home world that this state has found, the nearest first. */
const ownStones = (state: GameState, st: PoliticalState, home: Body): Body[] =>
  state.bodies.filter((b) => b.family === 'captured' && b.orbit?.parentId === home.id && skyLevel(st, b) >= 1).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm || a.id - b.id);
/** ASTEROİT-1: what an AI still has to learn before it can fetch ore from a measured stone at its door. */
export function stoneNeed(state: GameState, st: PoliticalState): string[] {
  if (!st.vehicles || !hasTech(st, 'C_LAUNCH') || (hasTech(st, 'C_ASTEROID') && hasTech(st, 'C_ORBIT'))) return [];
  return (st.life?.colonies ?? []).some((c) => ownStones(state, st, findBody(state, c.bodyId)!).some((b) => skyLevel(st, b) >= 3)) ? ['C_ORBIT', 'C_ASTEROID'] : [];
}
/**
 * ASTEROİT-1 D: ore from a stone at its door, by the player's own orders: measure it, design and build the ready miner, and set up one
 * repeating run. It sees what its observatory and its craft have seen, and pays, waits and loses like anyone.
 */
export function stoneSteps(state: GameState, st: PoliticalState, col: Colony, f: Pick<ColonyFlows, 'foodProd' | 'foodUse' | 'liquidProd' | 'liquidUse'>): Command[] {
  if (!st.vehicles || !hasTech(st, 'C_LAUNCH')) return [];
  if (col.hunger || f.foodProd < f.foodUse || f.liquidProd < f.liquidUse) return [];
  const home = findBody(state, col.bodyId)!;
  /** What is short of a bill is ordered to be made. */
  const short = (cost: MaterialMap): Command[] => (Object.entries(cost) as [Material, number][]).filter(([m, t]) => handOf(col, m) < t && !(col.finals ?? []).some((x) => x.material === m)).map(([m, t]) => ({ type: 'final', op: 'add', bodyId: home.id, material: m, count: t, prio: 1 }));
  // A miner on the slip, or a new stage for one: what others used up meanwhile is made again.
  const slip = col.yard?.orders.find((o) => o.wait && o.craft && !kitPart(o.craft.look) && spaceStats(o.craft.look).anchorN);
  if (slip) return short(slip.cost ?? {});
  if (st.runs?.length) {
    // ASTEROİT-1.1: a stone that only gives what a mine at home brings up in an hour is not worth another stage and full tanks.
    const run = st.runs.find((r) => r.repeat && r.from === home.id && promise(state, st, col, findBody(state, r.to)!, SCOUT_KIT) === 'plain');
    return run ? [{ type: 'run', op: 'repeat', run: run.id, on: false }] : [];
  }
  const stones = ownStones(state, st, home);
  if (!stones.length) return [];
  // A way is only reckoned past moons whose orbit is known, so those come first.
  const dim = [...state.bodies.filter((b) => b.kind === 'moon' && b.orbit?.parentId === home.id && [1, 2].includes(skyLevel(st, b))), ...stones.filter((b) => skyLevel(st, b) < 3)][0];
  const look: Command[] = dim && st.skyPlan?.target !== dim.id ? [{ type: 'observe', target: dim.id }] : [];
  const stone = stones.find((b) => skyLevel(st, b) >= 3);
  if (!stone || !hasTech(st, 'C_ASTEROID') || !hasTech(st, 'C_ORBIT')) return look;
  const own = home.sectors.filter((q) => q.owner === st.id);
  if (!own.some((q) => q.buildings.launchpad)) return look;
  // One was lost already, or is under way without a run: no second one is thrown after it.
  if (state.units.some((u) => u.owner === st.id && u.spaceflight?.kit?.drill && u.spaceflight.kit.anchorN)) return look;
  // Something it lacks at home is worth going for again and again; ground nobody has read, one trip; what a mine at home gives, none.
  const measured = stones.filter((b) => skyLevel(st, b) >= 3);
  const hopes = (kit: Parameters<typeof promise>[4]) => measured.map((b) => ({ b, is: promise(state, st, col, b, kit) }));
  const ready = col.yard?.ready.find((r) => r.kit?.anchorN && r.kit.drill);
  if (ready) {
    const all = hopes(ready.kit!);
    const go = all.find((x) => x.is === 'ore') ?? all.find((x) => x.is === 'look');
    return go ? [...look, { type: 'run', op: 'start', craft: ready.id, from: home.id, to: go.b.id, minT: 1, ...(go.is === 'ore' ? { repeat: true as const } : {}) }] : look;
  }
  const all = hopes(SCOUT_KIT);
  const sure = all.some((x) => x.is === 'ore');
  if (!sure && !all.some((x) => x.is === 'look')) return look;
  if (col.yard?.orders.length) return look;
  const style = styleOf(st);
  const plan = allDesigns(st.vehicles).find((b) => b.cls === 'space' && b.name === MINER);
  if (!plan) {
    const day = Math.floor(state.tick / 1440) + st.id;
    if (day % TRY_DAYS) return look;
    const at = (k: number) => spaceTemplates(state, st, home, style, { sp_miner: k }).find((x) => x.id === 'sp_miner');
    const sizes = Array.from({ length: sizesOf('sp_miner', style) }, (_, k) => k).filter((k) => at(k) && !at(k)!.issues.length);
    if (!sizes.length) return look;
    const k = sizes[(day / TRY_DAYS) % sizes.length]!;
    const t = at(k)!;
    // A good load; of the largest it can make, any: nothing else would bring more.
    const least = k === sizes[sizes.length - 1] ? 1 : LOAD_T;
    if ((abilityOf(state, st, home, { ...t, style }, stone, { load: true }).loadT ?? 0) < least) return look;
    return [...look, { type: 'vehicle', op: 'design', name: MINER, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: t.id, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) }];
  }
  // Paid from what lies there; what is short is ordered to be made first.
  const { cost } = spaceStats(plan);
  if ((Object.entries(cost) as [Material, number][]).some(([m, t]) => handOf(col, m) < t)) return [...look, ...short(cost)];
  // A look at unread ground while nothing at home is held up by a missing ore: only from plenty.
  if (!sure && !oreNeeds(st, col, home).missing.size && (Object.entries(cost) as [Material, number][]).some(([m, t]) => handOf(col, m) < PLENTY * t)) return look;
  return [...look, ...own.filter((q) => q.buildings[facilityOf(style)]).map((q) => ({ type: 'space' as const, bodyId: home.id, op: 'build' as const, sector: q.index, bp: plan.id }))];
}
