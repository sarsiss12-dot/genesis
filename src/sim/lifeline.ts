/**
 * KOLONİ-1.1 (K11-03): whether the people of a settlement live until the next ship can be there. Another planet can be reached once
 * in a year or so; whoever plans the first trip has to know when the one after it may come, what will be in the larders by then and
 * what is short. Every way in here is really flown in advance (ferryFor), so it is asked for by a tap and never by the clock. It
 * only reads, and it is a reckoning: launches slip, so no day in it is a promise.
 */
import { campFig, campsOf, needOf, WORN, type CampSum } from './camps';
import type { Larder } from './craft';
import { kitOfStyle } from './habitat';
import { LIQUID_KG } from './hold';
import { colonyOf } from './life';
import { supplyOf } from './larders';
import { spaceStats } from './spaceDesign';
import { speciesEffects } from './species';
import { designOf } from './speciesRules';
import { careOf, WEAR_DAY, WEAR_SERVICE } from './campWork';
import { handOf } from './stores';
import type { Body, GameState, Material, PoliticalState, VehicleStyle } from './types';
import { coverDays, ferryFor, laneD, lighter, partsFor, roomyLoad, usualTrip, type FerryFit, type Job, type VoyageLoad } from './voyages';

/** Days the larders should last beyond the reckoned arrival of the next ship. */
export const SPARE_D = 30;

export interface Passage {
  /** Days from now: take-off and landing. */
  goD: number;
  arriveD: number;
  /** What one ship brings then. */
  load: Larder;
}
export interface Lifeline {
  people: number;
  /** Rations and portions used up in a day beyond what garden and loop win back, and without electricity for either. */
  day: Larder;
  dark: Larder;
  /** Days from now to the moment the stock is counted at: the settlers land, this supply lands, or now. */
  fromD: number;
  /** What is in the larders and aboard craft on the ground then. */
  stock: Larder;
  /** Of it: what other supply trips to the same place bring that are already ordered. */
  coming: Larder;
  /** Days the stock lasts from then on (null: it is not used up). */
  lasts: number | null;
  /** Days the present stock runs out before this trip lands (0: it does not). */
  early: number;
  /** What the larders of the settlement hold; the rest stays aboard the ships that brought it. */
  room: Larder;
  /** The first ship that can follow (null: none was found, `why` says it). */
  next: Passage | null;
  why: string | null;
  /** Days between the end of the stock and that arrival (negative: it ends before; null: nothing runs out, or no ship can follow). */
  gap: number | null;
  /** People once births have filled the beds that stand empty: `lack` is reckoned for them where a ship comes once a year. */
  full: number;
  /** What is short to live until then and SPARE_D longer. */
  lack: Larder;
  /** What one more ship beside this one brings: as much as this supply trip itself, else as much as the next (null: none can go). */
  each: Larder | null;
  /** The part the kits are kept up with: tonnes that will be there, and days from `fromD` until they stand still for want of the next. */
  care: { m: Material; have: number; days: number; /** Tonnes of it that are short until then, and what one more ship brings. */ lack: number; each: number };
}

/** The first supply ship that can leave a number of days from now, flown there with what it can carry. */
export function passageAfter(state: GameState, st: PoliticalState, home: Body, to: Body, style: VehicleStyle, afterD: number, want: Larder): Passage | string {
  // The same people and works, on another day of the sky.
  const then: GameState = { ...state, tick: state.tick + Math.round(afterD * 1440) };
  let why = '';
  for (const load of lighter(roomyLoad(want, style))) {
    const f = ferryFor(then, st, home, to, 'supply', style, load, undefined, true);
    if (typeof f !== 'string') return { goD: afterD + f.waitH / 24, arriveD: afterD + (f.waitH + f.hours) / 24, load: { food: load.food, liquid: load.liquid } };
    why ||= f;
  }
  return why;
}

/** Larders are read in person-days of a day's need. */
const lasting = (s: Larder, day: Larder): number | null => {
  const [a, b] = [day.food > 0 ? s.food / day.food : null, day.liquid > 0 ? s.liquid / day.liquid : null];
  return a === null ? b : b === null ? a : Math.min(a, b);
};

/**
 * The life of a settlement with this trip (null: as it stands now). The trip is what the trial found: its ship, its load, its way.
 */
export function lifelineOf(state: GameState, st: PoliticalState, home: Body, to: Body, style: VehicleStyle, trip: { job: Job; fit: Pick<FerryFit, 't' | 'hours' | 'waitH'>; load: VoyageLoad } | null): Lifeline {
  const col = colonyOf(st, to.id);
  const e = speciesEffects(designOf(state, st.id));
  const now = col ? supplyOf(state, st, to, col) : null;
  const people = (now?.people ?? 0) + (trip?.load.folk ?? 0);
  const f = campFig(kitOfStyle(style, 'home'))!;
  const has = campsOf(to, st.id);
  const kit = trip?.job === 'settle' ? f.beds : 0;
  // One kit more: its beds win back what they do beside those that stand.
  const beds = (has?.beds ?? 0) + kit;
  const sum = beds ? { beds, garden: ((has?.beds ?? 0) * (has?.garden ?? 0) + kit * f.garden) / beds, loop: ((has?.beds ?? 0) * (has?.loop ?? 0) + kit * f.loop) / beds } : null;
  const per = (s: CampSum | null): Larder => {
    const [food, liquid] = needOf(s, people, e.foodNeed, e.liquidNeed);
    return { food: food / 1000, liquid: liquid / 1000 };
  };
  // Where the ground feeds them the balance of the colony itself is the truth.
  const day = !kit && now ? { food: now.food.day, liquid: now.liquid.day / LIQUID_KG } : per(sum as CampSum | null);
  const coming: Larder = { food: 0, liquid: 0 };
  for (const v of st.voyages ?? []) if (v.to === to.id && v.job === 'supply') {
    const u = state.units.find((x) => x.id === v.craft);
    if (u?.spaceflight?.landed && u.bodyId === to.id) continue;
    coming.food += v.food;
    coming.liquid += v.liquid;
  }
  const fromD = trip ? (trip.fit.waitH + trip.fit.hours) / 24 : 0;
  const have: Larder = { food: now?.food.have ?? 0, liquid: (now?.liquid.have ?? 0) / LIQUID_KG };
  const today = now ? { food: now.food.day, liquid: now.liquid.day / LIQUID_KG } : { food: 0, liquid: 0 };
  const lastsNow = lasting({ food: have.food + coming.food, liquid: have.liquid + coming.liquid }, today);
  const stock: Larder = { food: Math.max(0, have.food + coming.food - today.food * fromD), liquid: Math.max(0, have.liquid + coming.liquid - today.liquid * fromD) };
  if (trip) {
    stock.food += trip.load.food;
    stock.liquid += trip.load.liquid;
    if (trip.load.folk) {
      // What the cabin still holds at the end of the way goes ashore: a ration and a fifth of a portion for each day of a person.
      const q = spaceStats({ ...trip.fit.t, style });
      const left = Math.floor((q.lifeDays - trip.fit.hours / 24) * trip.load.folk);
      stock.food = Math.max(0, stock.food + left);
      stock.liquid = Math.max(0, stock.liquid + left / 5);
    }
  }
  const lasts = lasting(stock, day);
  const room = now && !kit ? now.room : { food: beds * f.larderD, liquid: Math.ceil((beds * f.larderD * (1000 - f.loop)) / 1000) + beds * 10 };
  // The ship after this one: between planets the next time the bodies stand right, to a moon a day later.
  const lane = laneD(home, to);
  const after = trip ? trip.fit.waitH / 24 + (lane.turn ? 0.35 * lane.turn : 1) : 0;
  const until = coverDays(home, to);
  const p = day.food > 0 || day.liquid > 0 || !trip ? passageAfter(state, st, home, to, style, after, { food: day.food * until, liquid: day.liquid * until }) : 'gerekmez';
  const next = typeof p === 'string' ? null : p;
  const span = next ? next.arriveD - fromD + SPARE_D : until;
  const full = lane.turn && people > 0 ? Math.max(people, beds) : people;
  const short = (need: number, got: number, unit: number) => Math.max(0, Math.ceil(((need * span * full) / Math.max(1, people) - got) / unit) * unit);
  // The kits: each service takes a tonne for each of them, and buys the days from there to the next one.
  const m = careOf(kitOfStyle(style, 'home'));
  const kits = to.sectors.flatMap((q) => (q.owner === st.id && q.camp ? [q.camp] : []));
  const n = kits.reduce((a, c) => a + c.n, 0) + (kit ? 1 : 0);
  const parts = (col ? handOf(col, m) : 0) + (trip?.load.cargo[m] ?? 0) + (st.voyages ?? []).reduce((a, v) => a + (v.to === to.id && v.job === 'supply' ? (v.cargo[m] ?? 0) : 0), 0);
  const worst = kits.reduce((a, c) => Math.max(a, c.wear), 0);
  const care = { m, have: parts, days: Math.max(0, (WORN - worst) / WEAR_DAY - (kits.length ? fromD : 0)) + (Math.floor(parts / Math.max(1, n)) * WEAR_SERVICE) / WEAR_DAY };
  // Beside settlers goes another ship, with less than one that follows a year later can take: what it takes in this window is tried out.
  const beside = trip?.job === 'settle' && next && lane.turn ? usualTrip(state, st, home, to, 'supply', style) : null;
  const mate = trip?.job === 'supply' ? trip.load : beside && typeof beside !== 'string' ? beside.load : null;
  return {
    people, full, care: { ...care, lack: next ? partsFor(Math.max(0, span - care.days)) * n : 0, each: mate?.cargo[m] ?? 0 }, day, dark: per(null), fromD, stock, coming, lasts,
    early: trip && lastsNow !== null && lastsNow < fromD ? fromD - lastsNow : 0,
    room, next, why: typeof p === 'string' && p !== 'gerekmez' ? p : null,
    gap: next && lasts !== null ? lasts - (next.arriveD - fromD) : null,
    lack: { food: short(day.food, stock.food, 50), liquid: short(day.liquid, stock.liquid, 10) },
    each: mate && mate.food > 0 && mate.liquid > 0 ? { food: mate.food, liquid: mate.liquid } : (next?.load ?? null),
  };
}
