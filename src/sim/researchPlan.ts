/**
 * BİLİM-1 (DEC-0118): what stands behind the research screen: the laboratories with their people and power, what holds a
 * project up, and when it would be finished as things are. Read only; the hour itself is in sim/research and sim/economy.
 */
import { gridHour, labInput, POWER_KW, scienceRate } from './economy';
import { colonyFlows } from './life';
import { findBody } from './orbit';
import { labStaff, LAB_POOL, LAB_TYPES, leftOf, priceOf, researchHour, TEAM_WORK, teamsOf, TECH, zeroPoints } from './research';
import { SCIENCE_POOLS, type BuildingType, type GameState, type Id, type PoliticalState, type ResearchProject, type ResearchState, type SciencePoints, type SciencePool } from './types';

export interface LabLine {
  building: BuildingType;
  pool: SciencePool;
  count: number;
  /** Permille, over all of them. */
  staff: number;
  power: number;
  condition: number;
}
export interface LabReport {
  lines: LabLine[];
  count: number;
  /** People in science now, and the places there. */
  jobs: number;
  demand: number;
  /** What the laboratories draw with their present crews (kW). */
  kw: number;
  /** Points a day. */
  rate: SciencePoints;
  /** Points an hour that can be worked in, by one project at most, and projects side by side (last hour). */
  cap: number | null;
  team: number;
  slots: number;
  /** Colony whose laboratories they are (first with one), for orders. */
  bodyId: Id | null;
}
export function labReport(state: GameState, st: PoliticalState): LabReport {
  const rs = st.research!;
  const at = new Map<BuildingType, { n: number; staff: number; power: number; condition: number }>();
  const out: LabReport = { lines: [], count: 0, jobs: 0, demand: 0, kw: 0, rate: scienceRate(state, st), cap: rs.cap ?? null, team: rs.team ?? TEAM_WORK, slots: teamsOf(rs), bodyId: null };
  for (const col of st.life?.colonies ?? []) {
    const body = findBody(state, col.bodyId)!;
    const f = colonyFlows(state, st, col);
    out.jobs += f.jobs.science;
    out.demand += f.demand.science;
    const inp = labInput(body, st, col, gridHour(state, body, st, col, state.tick, false, f.staffing, f.powerStaff), f, state.tick);
    const staff = labStaff(st, inp);
    inp.labs.forEach((l, i) => {
      const a = at.get(l.building) ?? { n: 0, staff: 0, power: 0, condition: 0 };
      a.n += l.count;
      a.staff += Math.floor((l.count * staff[i]! * (l.share ?? 1000)) / 1000);
      a.power += l.count * l.power;
      a.condition += l.count * l.condition;
      at.set(l.building, a);
      out.kw += Math.floor((l.count * POWER_KW.lab * staff[i]!) / 1000);
    });
    if (inp.labs.length) out.bodyId ??= col.bodyId;
  }
  for (const b of LAB_TYPES) {
    const a = at.get(b);
    if (!a) continue;
    out.count += a.n;
    out.lines.push({ building: b, pool: LAB_POOL[b]!, count: a.n, staff: Math.floor(a.staff / a.n), power: Math.floor(a.power / a.n), condition: Math.floor(a.condition / a.n) });
  }
  return out;
}

/** What keeps a running project from going faster. `points`: that science runs short; `labs`: none works. */
export type Limit = { kind: 'paused' } | { kind: 'points'; pool: SciencePool } | { kind: 'people' } | { kind: 'power' } | { kind: 'labs' } | { kind: 'shared' } | { kind: 'team' };
export function limitOf(rs: ResearchState, x: ResearchProject, rep: LabReport): Limit {
  if (x.paused) return { kind: 'paused' };
  const left = leftOf(x);
  const run = rs.projects.filter((p) => !p.paused);
  // A science the stock does not hold for this project, and that comes in more slowly than the team works.
  const short = SCIENCE_POOLS.filter((p) => left[p] > rs.pool[p]).sort((a, b) => (left[b] - rs.pool[b]) * Math.max(1, rep.rate[a]) - (left[a] - rs.pool[a]) * Math.max(1, rep.rate[b]))[0];
  const pace = Math.min(rep.team, Math.floor((rep.cap ?? rep.team) / Math.max(1, run.length)));
  const weak = (): Limit | null => {
    if (!rep.count) return { kind: 'labs' };
    if (rep.lines.some((l) => l.power < 700)) return { kind: 'power' };
    return rep.lines.some((l) => l.staff < 700) ? { kind: 'people' } : null;
  };
  if (short && rep.rate[short] < pace * 24) return weak() && rep.count && !rep.lines.some((l) => l.pool === short && l.staff >= 700 && l.power >= 700) && rep.lines.some((l) => l.pool === short) ? weak()! : { kind: 'points', pool: short };
  if (pace >= rep.team) return { kind: 'team' };
  return weak() ?? { kind: 'shared' };
}

/** How far a project is (permille of its price). */
export function doneOf(x: Pick<ResearchProject, 'tech' | 'cost' | 'paid'>): number {
  const c = priceOf(x);
  const all = SCIENCE_POOLS.reduce((a, p) => a + (c[p] ?? 0), 0);
  return all ? Math.floor((SCIENCE_POOLS.reduce((a, p) => a + Math.min(c[p] ?? 0, x.paid[p]), 0) * 1000) / all) : 0;
}

export const FORECAST_H = 6000;
/**
 * Hours until each running and queued project, and the `extra` ones queued behind them, would be finished with today's
 * laboratories and stock: the research hour itself, run ahead on a copy. What does not end within FORECAST_H is missing.
 */
export function forecast(rs: ResearchState, rate: SciencePoints, extra: readonly string[] = []): Map<string, number> {
  const out = new Map<string, number>();
  const sim: ResearchState = structuredClone(rs);
  sim.claimed = [];
  sim.queue.push(...extra.filter((t) => !sim.queue.includes(t) && !sim.done.includes(t) && !sim.projects.some((p) => p.tech === t)));
  const st = { research: sim } as PoliticalState;
  const cap = { cap: rs.cap ?? Infinity, team: rs.team ?? Infinity, slots: teamsOf(rs) };
  const run = () => sim.projects.some((p) => !p.paused) || sim.queue.length > 0;
  const before = new Set(sim.done);
  let known = sim.done.length;
  for (let h = 1; h <= FORECAST_H && run(); h++) {
    const got = zeroPoints();
    for (const p of SCIENCE_POOLS) got[p] = Math.floor((rate[p] * h) / 24) - Math.floor((rate[p] * (h - 1)) / 24);
    researchHour(st, got, [], cap);
    if (sim.done.length > known) {
      known = sim.done.length;
      for (const t of sim.done) if (!before.has(t) && !out.has(t)) out.set(t, h);
    } else if (h % 240 === 0 && !SCIENCE_POOLS.some((p) => rate[p] > 0)) break;
  }
  return out;
}
/** Everything (points per science) a list of technologies costs. */
export function priceSum(techs: readonly string[]): SciencePoints {
  const out = zeroPoints();
  for (const t of techs) for (const p of SCIENCE_POOLS) out[p] += TECH.get(t)!.cost[p] ?? 0;
  return out;
}
