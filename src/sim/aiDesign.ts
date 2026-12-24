/**
 * ARAÇ-TASARIM-3 (C): the AI at the drawing board. The same parts, places, rules and bill as the player's editor: a few
 * bounded candidates (further tanks, a further sensor, a shield, a further wing, the larger tank) are weighed by what they do
 * for the work that is left against what they cost over their life here, and the plain design stays unless one is clearly
 * better. Nothing here is asked every hour anew: the answer is kept by everything it is read from.
 */
import { handOf } from './stores';
import type { Body, Colony, DesignPiece, GameState, Material, PoliticalState, VehicleClass, VehicleMats, VehicleParts, VehicleRole } from './types';
import { FLUID_SPEC, type Fluid } from './fluids';
import { VALUE } from './processes';
import { pieceTroubles, seat, workOf } from './pieces';
import { arcKm, classPass, designIssues, docks, harshFor, PART, styleOf, route, SAFETY_PERMILLE, wearOf, type Build, type VehicleStats } from './vehicles';
import { figuresAt, REDESIGN, roleScore } from './design';
import { moves } from './species';
import { designOf } from './speciesRules';
import { isAssayed } from './economy';
import { isKnown } from './explore';

export interface AiChoice {
  parts: VehicleParts;
  mats?: VehicleMats;
  pieces?: DesignPiece[];
}
export interface AiAsk extends AiChoice {
  cls: VehicleClass;
  role: VehicleRole;
}

/** Where a further part may stand on this design: the first free place from the usual sides (null: no room). */
export function putPart(d: Build, part: string): DesignPiece[] | null {
  const work = workOf(part);
  if (!work) return null;
  const list = d.pieces ?? [];
  const n = list.reduce((a, p) => Math.max(a, p.n), 0) + 1;
  // From the tail forward, the belly first: what is heavy hangs low and leaves the back free for sensors.
  for (const y of [-200, 300, 1100])
    for (const x of [-420, -280, -140, 0, 140, 280, 420, 560, -560]) {
      const p = seat(d.parts.hull, { n, part, on: work.on[0]!, x, y, rot: 0, scale: 1000 });
      if (!p) continue;
      const pieces = [...list, p];
      if (!pieceTroubles({ parts: d.parts, mats: d.mats, pieces }, (q) => q).length) return pieces;
    }
  return null;
}

/** Kilometres one trip has to cover, there and back with the reserve, for the nearer half of the ground still to be mapped or sampled (0: none left). */
export function workReach(st: PoliticalState, body: Body, cls: VehicleClass): number {
  const n = body.sectors.length;
  const pass = classPass(body, cls);
  const far: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!pass(i) || (isKnown(st, body.id, i) && (!st.assayed || isAssayed(st, body.id, i)))) continue;
    const d = docks(body, st.id, cls, i)[0];
    if (d && route(n, d.sector, i, pass)) far.push(d.dist);
  }
  if (!far.length) return 0;
  far.sort((a, b) => a - b);
  return Math.ceil((2 * far[Math.floor((far.length - 1) / 2)]! * arcKm(body) * SAFETY_PERMILLE) / 1000);
}

/** Way a scout goes in its life, for the bill of it (km). */
export const LIFE_KM = 20_000;
/** A thousand kWh out of the grid, in the points of the material table. */
const MWH = 2;
/**
 * What a design costs over its life here, in the points of the material table: its bill with what is scarce at home counted
 * dearer, the hours of the works, what it burns and what its wear takes from the stock.
 */
export function lifeCost(s: VehicleStats, d: AiAsk, col: { stock: Partial<Record<Material, number>> } | undefined, tempK: number | undefined, solvent?: string): number {
  let sum = 0;
  for (const [m, t] of Object.entries(s.cost) as [Material, number][]) {
    const have = handOf(col, m);
    sum += VALUE[m] * t * (have >= t * REDESIGN.stock ? 1 : have >= t ? 1.5 : 3);
  }
  const tonnes = (s.burn100 * LIFE_KM) / 100_000;
  const fuel = s.carrier === 'battery' ? MWH : s.carrier === 'solvent' ? (FLUID_SPEC[solvent as Fluid] ? VALUE.water : 0) : s.carrier ? VALUE[s.carrier as Material] : 0;
  // One component puts back 50 permille.
  const repairs = ((wearOf(s, d.cls, tempK) * LIFE_KM) / 1000 / 50) * VALUE.components;
  return sum + s.work / 50 + tonnes * fuel + repairs;
}

/** Merit of a design: what it does for the work left, per point of its life cost. */
export function merit(d: AiAsk, body: Body, col: { stock: Partial<Record<Material, number>> } | undefined, style: Build['style'], needKm: number, solvent?: string): number {
  const s = figuresAt({ parts: d.parts, style: style!, ...(d.mats ? { mats: d.mats } : {}), ...(d.pieces?.length ? { pieces: d.pieces } : {}) }, body);
  const use = roleScore(s, d.role, d.cls, body.climate?.tempK, needKm || undefined);
  return use / lifeCost(s, d, col, body.climate?.tempK, solvent);
}

/** The bounded list: never more than a dozen, each a design the player could draw. */
export function candidates(state: GameState, st: PoliticalState, body: Body, d: AiAsk): AiChoice[] {
  const style = styleOf(st);
  const plain: AiChoice = { parts: d.parts, ...(d.mats ? { mats: d.mats } : {}) };
  const out: AiChoice[] = [plain];
  const with_ = (from: AiChoice | null, part: string | undefined): AiChoice | null => {
    if (!from || !part || !workOf(part)) return null;
    const pieces = putPart({ style, ...from }, part);
    if (!pieces || designIssues(state, st, d.cls, style, from.parts, from.mats, undefined, pieces).length) return null;
    const r = { ...from, pieces };
    out.push(r);
    return r;
  };
  const tank = d.parts.tank && !PART.get(d.parts.tank)?.cargoT ? d.parts.tank : undefined;
  const t1 = with_(plain, tank);
  const t2 = with_(t1, tank);
  with_(t2, tank);
  const s1 = with_(plain, d.parts.sensor);
  with_(s1, tank);
  if (harshFor(figuresAt({ style, ...plain }, body), body.climate?.tempK)) with_(plain, style === 'mechanical' ? 'm_thermal' : 'b_thick');
  if (d.cls === 'air') with_(with_(plain, style === 'mechanical' ? 'm_wing' : 'b_winglet'), tank);
  if (d.parts.tank === 'm_tank_s') {
    const parts = { ...d.parts, tank: 'm_tank_l' };
    if (!designIssues(state, st, d.cls, style, parts, d.mats).length) {
      const large = { ...plain, parts };
      out.push(large);
      // The large one with a further one in one step: not two revisions, each with its way back to the works.
      with_(large, 'm_tank_l');
    }
  }
  return out;
}

/** What vehicles are built of, and the steps their stock is read in. */
const BUILT_OF = [...new Set([...PART.values()].flatMap((p) => Object.keys(p.cost) as Material[]))].concat(['alloy', 'highAlloy', 'composite', 'ceramic']);
const STEPS = [0, 2, 5, 10, 20, 40, 80, 160];
const memory = new Map<string, AiChoice | null>();
/** Measurements: questions asked, and how many had to be thought through. */
export const aiDesignStats = { asked: 0, worked: 0 };
/**
 * The best of the candidates for the work left, or null: the design stays as it is. It has to be better by REDESIGN.gain, and
 * the stock must hold its bill several times. `must`: only what covers `needKm` counts (nothing is in reach any more): then the
 * best of those is taken without the margin.
 */
export function improve(state: GameState, st: PoliticalState, col: Colony | undefined, body: Body, d: AiAsk, needKm: number, must = false): AiChoice | null {
  aiDesignStats.asked++;
  if (needKm <= 0) return null;
  const style = styleOf(st);
  // The way in steps of a few sectors: the last kilometre does not redraw a vehicle.
  const step = arcKm(body) * 4;
  const need = Math.ceil(needKm / step) * step;
  // The stock in coarse steps, and only these are read below: the same question always has the same answer (host, replay, load).
  const stock: Partial<Record<Material, number>> = {};
  for (const m of BUILT_OF) stock[m] = Math.max(...STEPS.filter((x) => x <= handOf(col, m)));
  const home = { stock };
  const level = (m: Material, t: number) => ((stock[m] ?? 0) >= t * REDESIGN.stock ? 2 : (stock[m] ?? 0) >= t ? 1 : 0);
  const kin = designOf(state, st.id);
  const go = moves(kin);
  const key = [d.cls, d.role, style, JSON.stringify([d.parts, d.mats, d.pieces?.map((p) => p.part)]), body.radiusKm, body.climate?.tempK, body.climate?.pressureMbar, need, must, st.research?.done.join() ?? '', kin.solvent, kin.biochem, go.land, go.liquid, BUILT_OF.map((m) => stock[m]).join()].join('|');
  const known = memory.get(key);
  if (known !== undefined) return known;
  aiDesignStats.worked++;
  const solvent = kin.solvent;
  const base = merit(d, body, home, style, need, solvent);
  const had = figuresAt({ parts: d.parts, style, ...(d.mats ? { mats: d.mats } : {}), ...(d.pieces?.length ? { pieces: d.pieces } : {}) }, body).rangeKm;
  let best: { c: AiChoice; v: number } | null = null;
  const same = (c: AiChoice) => JSON.stringify([c.parts, c.pieces?.map((p) => p.part) ?? []]) === JSON.stringify([d.parts, d.pieces?.map((p) => p.part) ?? []]);
  // Drawn far enough already: the vehicles only wait for their conversion.
  for (const c of must && had >= need ? [] : candidates(state, st, body, d)) {
    if (same(c)) continue;
    const s = figuresAt({ ...c, style }, body);
    if (s.flight && !s.flight.ok) continue;
    // Reach is not given up again: what was bolted on for a far field stays.
    if (s.rangeKm < (must ? need : had)) continue;
    if ((Object.entries(s.cost) as [Material, number][]).some(([m, t]) => level(m, t) < (must ? 1 : 2))) continue;
    const v = merit({ ...d, ...c, ...(c.pieces ? {} : { pieces: [] }) }, body, home, style, need, solvent);
    if ((must || v * 1000 >= base * REDESIGN.gain) && (!best || v > best.v)) best = { c, v };
  }
  const r = best?.c ?? null;
  if (memory.size > 500) memory.clear();
  memory.set(key, r);
  return r;
}
