/**
 * KOLONİ-1 (KOL-03): how long a settlement lives on what it has, counted the way the hour eats it (sim/life `metered`), and what a
 * supply trip should bring. It only reads.
 */
import type { Larder } from './craft';
import { campFig, campsOf, needOf, openHab } from './camps';
import { BUILD_COST_V2 } from './economy';
import { colonyFlows, type ColonyFlows } from './life';
import { careOf } from './campWork';
import { speciesEffects } from './species';
import { designOf } from './speciesRules';
import { handOf, pairs } from './stores';
import type { Body, Colony, GameState, Material, MaterialMap, PoliticalState } from './types';

/** Whether this people lives here only under a closed roof. */
export const sealed = (state: Pick<GameState, 'states' | 'species'>, st: PoliticalState, body: Body): boolean => openHab(designOf(state, st.id), body) <= 0;

export interface Supply {
  people: number;
  /** What is eaten and drunk in a day beyond what is made on the spot, and the days left (null: it is not used up). */
  food: { day: number; left: number | null };
  liquid: { day: number; left: number | null };
  /** Rations still aboard craft that stand on its ground. */
  aboard: Larder;
  /** Room of the larders. */
  room: Larder;
}
export function supplyOf(state: GameState, st: PoliticalState, body: Body, col: Colony, flows?: ColonyFlows): Supply {
  const f = flows ?? colonyFlows(state, st, col);
  const e = speciesEffects(designOf(state, st.id));
  const sum = campsOf(body, st.id);
  const [food, liquid] = sum ? needOf(sum, f.population, e.foodNeed, e.liquidNeed).map((x) => x / 1000) : [24 * f.foodUse, 24 * f.liquidUse];
  const aboard = { food: 0, liquid: 0 };
  for (const u of state.units) {
    const l = u.owner === st.id && u.bodyId === body.id && u.spaceflight?.landed && body.sectors[u.spaceflight.landed.sector]?.owner === st.id ? u.craft?.larder : undefined;
    aboard.food += l?.food ?? 0;
    aboard.liquid += l?.liquid ?? 0;
  }
  const line = (use: number, prod: number, have: number) => {
    const day = Math.max(0, use - 24 * prod);
    return { day, left: day > 0 ? have / day : null };
  };
  return { people: f.population, food: line(food!, f.foodProd, col.food + aboard.food), liquid: line(liquid!, f.liquidProd, col.liquid + aboard.liquid), aboard, room: { food: f.foodCap, liquid: f.liquidCap } };
}
/** The shorter of the two (null: nothing runs out). */
export const daysLeft = (s: Supply): number | null => [s.food.left, s.liquid.left].reduce((a, x) => (x === null ? a : a === null ? x : Math.min(a, x)), null);

/** Goods a settlement asks for: what its orders lack, spares for its kits. */
export function wantsOf(body: Body, col: Colony, owner: number): MaterialMap {
  const need: MaterialMap = {};
  const add = (m: Material, t: number) => (need[m] = (need[m] ?? 0) + t);
  for (const o of col.orders) if (!o.paused) for (const [m, t] of pairs(o.building ? BUILD_COST_V2[o.building] : {})) add(m, t);
  for (const q of body.sectors) if (q.owner === owner && q.camp && campFig(q.camp.part)) add(careOf(q.camp.part), 2 * q.camp.n);
  const out: MaterialMap = {};
  for (const [m, t] of pairs(need)) if (t > handOf(col, m)) out[m] = Math.ceil(t - handOf(col, m));
  return out;
}
