/**
 * F6.3-04 "Faaliyet" tile activity layer: per sector, what the buildings did in the last completed
 * hour (F6.3-CLOSE-04; the current plan only as a labelled estimate), from
 * authorised simulation data only. Own sectors: the hour plan (mine output t/h by resource,
 * grid power served to consumers, plant capacity with the plant staffing share, facility batch
 * status, lab power). Other states' sectors in live sight: building names only, no numbers
 * (no production or vein leak). Computed at most once per game hour per body (cache).
 */
import { campFig } from '../sim/camps';
import { campName, campText } from './settleView';
import { colonyFlows, colonyOf } from '../sim/life';
import { GEO_KW, geoPotential, lastStep, MATERIAL_LABEL, planHour, POWER_KW, powerAt, SOLAR_KW, type EconomyPlan } from '../sim/economy';
import { complexLabel } from '../sim/macro';
import { BUILDING_STYLE } from './render';
import type { Body, BuildingType, GameState, Id, Resource, Sector } from '../sim/types';

export interface ActivityItem {
  sector: number;
  title: string;
  /** Short net figures or status words (one line on the map, full list in the card). */
  parts: string[];
  state: 'active' | 'idle' | 'wait';
  own: boolean;
  /**
   * F6.3-CLOSE-04: what `parts` shows: 'done' = the last completed hour (applied), 'plan' = only the
   * current hour's plan exists (estimate; e.g. just after a load), 'none' = no figures (foreign tile).
   */
  basis: 'done' | 'plan' | 'none';
  /** The current plan's figures when they differ from the completed hour's (card only). */
  plan: string[];
}
const ORDER: BuildingType[] = ['mine', 'collector', 'refinery', 'workshop', 'reactor', 'geothermal', 'solar', 'biolab', 'techlab', 'observatory', 'launchpad', 'farm', 'ranch', 'tank', 'storage', 'battery', 'pylon', 'housing'];
const cache = new WeakMap<GameState, Map<string, ActivityItem[]>>();

/** Activity items of a body for a viewer (own sectors with figures, visible foreign sectors with names). */
export function bodyActivity(state: GameState, viewer: Id | null | undefined, bodyId: Id, visible: (sector: number) => boolean): ActivityItem[] {
  const hour = Math.floor(state.tick / 60);
  const key = `${viewer ?? '-'}:${bodyId}:${hour}`;
  let m = cache.get(state);
  if (!m) cache.set(state, (m = new Map()));
  const hit = m.get(key);
  if (hit) return hit;
  if (m.size > 32) m.clear();
  const out = computeActivity(state, viewer, bodyId, visible);
  m.set(key, out);
  return out;
}

export function computeActivity(state: GameState, viewer: Id | null | undefined, bodyId: Id, visible: (sector: number) => boolean): ActivityItem[] {
  const body = state.bodies.find((b) => b.id === bodyId);
  if (!body) return [];
  const st = viewer == null ? undefined : state.states.find((x) => x.id === viewer);
  const col = st ? colonyOf(st, bodyId) : undefined;
  let plan: EconomyPlan | null = null;
  let powerStaff = 1000;
  // F6.3-CLOSE-04: the last completed hour (what was really mined, refined and served) when it is the
  // hour just past; the current plan stays a separate, labelled estimate.
  let done: { plan: EconomyPlan; powerStaff: number } | null = null;
  if (st && col) {
    const f = colonyFlows(state, st, col);
    plan = planHour(state, st, col, f, state.tick, false);
    powerStaff = f.powerStaff;
    const ls = lastStep(col);
    if (ls && state.tick - ls.tick <= 60) done = ls;
  }
  const out: ActivityItem[] = [];
  for (const sec of body.sectors) {
    const types = ORDER.filter((t) => (sec.buildings[t] ?? 0) + (sec.undergroundBuildings[t] ?? 0) > 0);
    if (!types.length && !sec.camp) continue;
    const own = !!st && sec.owner === st.id;
    if (!own && !visible(sec.index)) continue;
    // KOLONİ-1: a kit is told by what it does now; of someone else's only that it stands there.
    if (!types.length) {
      const c = sec.camp!;
      const digs = own && !!campFig(c.part)?.drill;
      out.push({ sector: sec.index, title: own ? campName(c) : 'Yerleşim kiti', parts: own ? [digs ? campText(c) : `${sec.population} kişi`, `${Math.round(c.wh / 100) / 10} kWh`] : [], state: digs && (c.wait || c.off) ? 'wait' : own ? 'active' : 'idle', own, basis: own ? 'done' : 'none', plan: [] });
      continue;
    }
    // KOMPLEKS-1: a tile with one complex carries its name; several are counted.
    const cxs = (sec.macro ?? []).filter((c) => c.width > 0);
    const title = cxs.length === 1 ? complexLabel(cxs[0]!) : cxs.length > 1 ? `${complexLabel(cxs[0]!)} +${cxs.length - 1}` : `${BUILDING_STYLE[types[0]!].label}${types.length > 1 ? ` +${types.length - 1} işlev` : ''}`;
    if (!own || !plan) {
      out.push({ sector: sec.index, title, parts: [], state: 'idle', own: false, basis: 'none', plan: [] });
      continue;
    }
    const est = figures(state, body, sec, plan, powerStaff);
    if (!done) {
      out.push({ sector: sec.index, title, parts: est.parts.length ? est.parts : [names(sec, types)], state: est.state, own: true, basis: 'plan', plan: est.parts });
      continue;
    }
    const real = figures(state, body, sec, done.plan, done.powerStaff);
    out.push({ sector: sec.index, title, parts: real.parts.length ? real.parts : [names(sec, types)], state: real.state, own: true, basis: 'done', plan: est.parts.join('|') === real.parts.join('|') ? [] : est.parts });
  }
  return out;
}

const names = (sec: Sector, types: BuildingType[]) => types.map((t) => `${BUILDING_STYLE[t].label} ×${(sec.buildings[t] ?? 0) + (sec.undergroundBuildings[t] ?? 0)}`).slice(0, 2).join(' · ');

/** Net figures of one own sector under one economy hour (applied or planned). */
export function figures(state: GameState, body: Body, sec: Sector, plan: EconomyPlan, powerStaff: number): { parts: string[]; state: ActivityItem['state']; why: string | null } {
  const parts: string[] = [];
  let active = false;
  let waiting = false;
  /** K2-4: the first reason something waits, for the one visible line. */
  let why: string | null = null;
  // Mines: output of the hour (t/h by resource), else its reason (the amount already reflects power and staff).
  // K2-3: several complexes dig on their own targets; equal resources are summed, an equal reason is told once.
  const dug = new Map<Resource, number>();
  const idle = new Set<string>();
  for (const mp of plan.mines.filter((x) => x.sector === sec.index && (x.complex === undefined ? x.layer === 'surface' || !!sec.undergroundBuildings.mine : !sec.macro || sec.macro.some((c) => c.id === x.complex)))) {
    for (const [r, t] of mp.by ?? []) dug.set(r, (dug.get(r) ?? 0) + t);
    if (mp.amount > 0 && mp.res) dug.set(mp.res, (dug.get(mp.res) ?? 0) + mp.amount);
    else if (mp.reason) idle.add(mp.reason);
  }
  for (const [r, t] of dug) parts.push(`${MATERIAL_LABEL[r]} +${t} t/sa`);
  for (const r of idle) parts.push(`maden: ${r}`);
  active ||= dug.size > 0;
  waiting ||= idle.size > 0;
  why ??= [...idle][0] ?? null;
  // Plants: geothermal with the plant staffing share; solar as capacity only (no sunlight claim).
  const geo = sec.buildings.geothermal ?? 0;
  if (geo) {
    const kw = Math.floor((Math.floor((geo * GEO_KW * geoPotential(state, body, sec)) / 1000) * powerStaff) / 1000);
    parts.push(`+${kw} kW (jeotermal)`);
    active ||= kw > 0;
  }
  if (sec.buildings.solar) parts.push(`+≤${SOLAR_KW * sec.buildings.solar} kW (güneş kapasitesi)`);
  // Consumers: nominal draw at the satisfaction the grid gave them (a short grid shows less, not full).
  let used = 0;
  for (const use of ['mine', 'refinery', 'workshop', 'launchpad', 'lab'] as const) {
    const k = use === 'lab' ? (sec.buildings.biolab ?? 0) + (sec.buildings.techlab ?? 0) + (sec.buildings.observatory ?? 0) : (sec.buildings[use] ?? 0);
    if (k) used += (POWER_KW[use] * k * powerAt(plan.grid, sec.index, use)) / 1000;
  }
  if (used > 0) parts.push(`−${Math.round(used)} kW`);
  for (const fac of ['refinery', 'workshop'] as const) {
    if (!sec.buildings[fac]) continue;
    const fp = plan.facilities.find((x) => x.facility === fac);
    const n = fp?.batches.reduce((a, b) => a + b.n, 0) ?? 0;
    if (n > 0) {
      parts.push(`${BUILDING_STYLE[fac].label}: ${n} parti/sa (koloni)`);
      active = true;
    } else {
      parts.push(`${BUILDING_STYLE[fac].label}: ${fp?.reason ?? 'boşta'}`);
      why ??= fp?.reason ?? null;
      waiting = true;
    }
  }
  for (const lab of ['biolab', 'techlab', 'observatory'] as const) {
    if (!sec.buildings[lab]) continue;
    const sat = powerAt(plan.grid, sec.index, 'lab');
    parts.push(`${BUILDING_STYLE[lab].label}: ${sat <= 0 ? 'enerjisiz' : sat < 1000 ? `kısmi (%${Math.floor(sat / 10)} enerji)` : 'çalışıyor'}`);
    if (sat > 0) active = true;
    if (sat < 1000) waiting = true;
    if (sat < 1000) why ??= sat <= 0 ? 'enerji yok' : `enerji yalnız %${Math.floor(sat / 10)}`;
  }
  return { parts, state: active ? 'active' : waiting ? 'wait' : 'idle', why };
}
