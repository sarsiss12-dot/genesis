/**
 * LOJİSTİK-1.1 (DEC-0111): everything a player should know about one matter, read off the same books and rules the hour uses.
 * No state of its own and nothing here changes the simulation. The planet's total is a figure: what can be spent lies in the
 * stores of the tiles, and what is on the road or set aside is said as such.
 */
import { finalView, won, techPath, type Gap } from './finals';
import { findBody } from './orbit';
import { lockedReason, MATERIAL_LABEL, targetOf, wantOf, type EconomyPlan } from './economy';
import type { ColonyFlows } from './life';
import { energyKwh, labourH, FACILITY_RATE, modeOf, processLock, PROCESSES, PROCESS, waysOf, wishOf, type Process } from './processes';
import { sourcesOf, type Sources } from './sources';
import { handOf, moving } from './stores';
import { designOf } from './speciesRules';
import { RESOURCES, type Colony, type GameState, type Material, type PoliticalState } from './types';

/** Tonnes the reasons and the time of a matter are worked out for: a small order. */
export const PROBE_T = 50;
export interface WayView {
  p: Process;
  /** Why it cannot run here now; null: it could. `tech`: what has to be researched, in order. */
  why: string | null;
  tech: string[];
  /** Never here: another solvent, no living cover of carbon. */
  never: boolean;
  /** Hours of a batch in one fully staffed plant, energy and labour of a batch. */
  hours: number;
  kwh: number;
  labour: number;
  /** Batches finished in the hour of the plan. */
  runs: number;
}
export type Standing = 'making' | 'full' | 'locked' | 'closed' | 'stopped' | 'unwanted';
export interface MaterialView {
  m: Material;
  raw: boolean;
  /** In the stores of the tiles; set aside for orders; on the road or waiting to leave. Together: the planet's total. */
  lying: number;
  held: number;
  road: number;
  total: number;
  /** Tile by tile, the fullest first. */
  at: { sector: number; t: number }[];
  /** Tonnes per hour of the plan. */
  made: number;
  used: number;
  /** The stock the colony works toward, whether the player set it, and what orders ask for on top. */
  target: number;
  byHand: boolean;
  asked: number;
  standing: Standing;
  gaps: Gap[];
  /** Hours for PROBE_T more; null: it does not move now. */
  hours: number | null;
  ways: WayView[];
  sources: Sources;
  /** Processes that take it. */
  uses: Process[];
}
const raw = (m: Material): boolean => (RESOURCES as readonly string[]).includes(m);
const FLUID: Record<string, string> = { water: 'su', ammonia: 'amonyak', methane: 'metan', formamide: 'formamid' };

export function wayViews(state: GameState, st: PoliticalState, col: Colony, m: Material, plan: EconomyPlan, kw: Readonly<Record<string, number>>, crew: Readonly<Record<string, number>>): WayView[] {
  const body = findBody(state, col.bodyId)!;
  const solvent = designOf(state, st.id).solvent;
  const life = body.climate?.life;
  return waysOf(m).map((p) => {
    const lock = processLock(st, p);
    const other = p.fluid && p.fluid.kind !== solvent ? `koloninin çözücüsü ${FLUID[p.fluid.kind]} değil` : p.carbonLife && life !== 'carbon' && life !== 'carbonSilicon' ? 'yerli yaşam karbon temelli değil' : null;
    const miss = p.list.filter(([k, v]) => handOf(col, k) < v);
    return {
      p,
      why: other ?? lock ?? (miss.length ? `eksik girdi: ${miss.map(([k, v]) => `${MATERIAL_LABEL[k].toLocaleLowerCase('tr')} ${handOf(col, k)}/${v} t`).join(', ')}` : null),
      tech: !other && lock && p.tech ? techPath(st, [p.tech]) : [],
      never: !!other,
      hours: p.time / 1000 / FACILITY_RATE[p.facility],
      kwh: energyKwh(p, kw[p.facility]!),
      labour: labourH(p, crew[p.facility]!),
      runs: plan.facilities.reduce((a, q) => a + q.batches.reduce((x, b) => x + (b.process === p.id ? b.n : 0), 0), 0),
    };
  });
}

export function materialView(state: GameState, st: PoliticalState, col: Colony, m: Material, f: ColonyFlows, plan: EconomyPlan, kw: Readonly<Record<string, number>>, crew: Readonly<Record<string, number>>): MaterialView {
  const body = findBody(state, col.bodyId)!;
  const held = plan.reserved[m] ?? 0;
  const away = moving(col)[m] ?? 0;
  // What orders have paid for and is still on the road counts as set aside, not twice.
  const heldRoad = (col.loads ?? []).reduce((a, l) => a + (l.order !== undefined || l.vo !== undefined ? (l.stock[m] ?? 0) : 0), 0);
  const by = new Map<number, number>();
  for (const s of col.stores) if (s.stock[m]) by.set(s.sector, (by.get(s.sector) ?? 0) + s.stock[m]!);
  const lying = [...by.values()].reduce((a, v) => a + v, 0);
  const road = Math.max(0, away - heldRoad);
  let made = won(plan).get(m) ?? 0;
  let used = 0;
  for (const q of plan.facilities) for (const b of q.batches) {
    const p = PROCESS.get(b.process)!;
    if (p.out === m) made += p.amount * b.n;
    for (const [k, v] of p.list) if (k === m) used += v * b.n;
  }
  const own = targetOf(col, m, true);
  const want = wantOf(st, col, m);
  const have = handOf(col, m);
  const isRaw = raw(m);
  const ways = wayViews(state, st, col, m, plan, kw, crew);
  const shut = m === 'water' ? null : isRaw ? lockedReason(m, st) : ways.length && ways.every((w) => w.never || w.tech.length) ? (ways.find((w) => !w.never)?.why ?? ways[0]!.why) : null;
  const closed = col.targets[m] === 0;
  const gaps: Gap[] = [];
  let hours: number | null = null;
  if (closed) gaps.push({ id: 'locked', text: 'Hedefi 0: bu maddenin üretimini siz kapattınız', act: { kind: 'target', material: m } });
  if (!closed && m !== 'water' && (isRaw || ways.length)) {
    const v = finalView(state, st, col, { id: -1, kind: 'stock', material: m, count: PROBE_T, made: 0, prio: 1, tick: state.tick }, f, plan);
    hours = v.hours;
    gaps.push(...v.gaps);
  }
  if (m === 'biomass' && !closed) {
    const labs = body.sectors.some((q) => q.owner === st.id && (q.buildings.biolab ?? 0) > 0);
    if (st.vehicles?.style !== 'biological') gaps.push({ id: 'block', text: 'yalnız biyolojik üretim tarzında laboratuvarda büyütülür; başka türler yerli örtüden toplayabilir' });
    else if (!labs) gaps.push({ id: 'plant', text: 'biyokütle için biyolaboratuvar yok' });
  }
  if (m === 'water') gaps.push({ id: 'block', text: 'kazılmaz ve emredilmez: pompalar koloninin çözücüsünü tanka doldurur' });
  if (modeOf(col) === 'manual' && !isRaw && ways.length && !closed && wishOf(col, m) === undefined && ways.length > 1) gaps.push({ id: 'locked', text: 'elle kipte yalnız ilk tarif ve seçtiğiniz tarifler çalışır' });
  const standing: Standing = closed ? 'closed' : shut ? 'locked' : made > 0 ? 'making' : want <= 0 ? 'unwanted' : have >= want ? 'full' : 'stopped';
  return { m, raw: isRaw, lying, held, road, total: lying + held + road, at: [...by].map(([sector, t]) => ({ sector, t })).sort((a, b) => b.t - a.t || a.sector - b.sector), made, used, target: own, byHand: col.targets[m] !== undefined, asked: Math.max(0, want - own), standing, gaps, hours, ways, sources: sourcesOf(state, st, body, m), uses: PROCESSES.filter((p) => m in p.inputs) };
}
