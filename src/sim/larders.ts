/**
 * KOLONİ-1 (KOL-03): how long a settlement lives on what it has, counted the way the hour eats it (sim/life `metered`), and what a
 * supply trip should bring. It only reads.
 */
import type { Larder } from './craft';
import { campFig, campsOf, needOf, openHab } from './camps';
import { BUILD_COST_V2 } from './economy';
import { colonyFlows, type ColonyFlows } from './life';
import { careOf } from './campWork';
import { LIQUID_KG, solventKg } from './hold';
import { speciesEffects } from './species';
import { designOf } from './speciesRules';
import { handOf, pairs } from './stores';
import type { Body, Colony, GameState, Material, MaterialMap, PoliticalState } from './types';

/** Whether this people lives here only under a closed roof. */
export const sealed = (state: Pick<GameState, 'states' | 'species'>, st: PoliticalState, body: Body): boolean => openHab(designOf(state, st.id), body) <= 0;

/** Used in a day beyond what is made there, what there is, and the days it lasts (null: it is not used up). */
export interface Line {
  day: number;
  have: number;
  left: number | null;
}
export interface Supply {
  people: number;
  /** What is eaten and drunk in a day beyond what is made on the spot, and the days left (null: it is not used up). */
  food: Line;
  /** The same in kilograms. */
  liquid: Line;
  /** Rations and portions still aboard craft that stand on its ground. */
  aboard: Larder;
  /** Room of the larders: rations, and portions of liquid. */
  room: Larder;
}
export function supplyOf(state: GameState, st: PoliticalState, body: Body, col: Colony, flows?: ColonyFlows): Supply {
  const f = flows ?? colonyFlows(state, st, col);
  const e = speciesEffects(designOf(state, st.id));
  const sum = campsOf(body, st.id);
  const [food, liquid] = sum ? needOf(sum, f.population, e.foodNeed, e.liquidNeed).map((x, k) => (x * (k ? LIQUID_KG : 1)) / 1000) : [24 * f.foodUse, 24_000 * f.liquidUse];
  const aboard = { food: 0, liquid: 0 };
  for (const u of state.units) {
    const l = u.owner === st.id && u.bodyId === body.id && u.spaceflight?.landed && body.sectors[u.spaceflight.landed.sector]?.owner === st.id ? u.craft?.larder : undefined;
    aboard.food += l?.food ?? 0;
    aboard.liquid += l?.liquid ?? 0;
  }
  const line = (use: number, prod: number, have: number) => {
    const day = Math.max(0, use - 24 * prod);
    return { day, have, left: day > 0 ? have / day : null };
  };
  return { people: f.population, food: line(food!, f.foodProd, col.food + aboard.food), liquid: line(liquid!, 1000 * f.liquidProd, solventKg(col) + aboard.liquid * LIQUID_KG), aboard, room: { food: f.foodCap, liquid: Math.floor((f.liquidCap * 1000) / LIQUID_KG + 1e-6) } };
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
