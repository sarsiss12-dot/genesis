// F6.1-02 (KI-0027): six job categories, real positions, high/normal/low levels, life-safety
// minimum first, gradual moves, immediate cap when a workplace closes, save v10 -> v11.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave, SAVE_VERSION } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, validateShape } from '../src/sim/commands';
import { BUILDING_JOBS, DEFAULT_LABOR, JOB_LABEL, colonyFlows, targetJobs } from '../src/sim/life';
import { JOBS, type GameState, type JobMap, type LaborPolicy } from '../src/sim/types';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';

const game = (pop: number, seed = 'f61-lab') => Session.fromConfig(testConfig({ seed, species: DEFAULT_SPECIES, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
const run = (s: Session, n: number) => {
  for (let i = 0; i < n; i++) s.tick();
};
const me = (s: GameState) => s.states[0]!;
const col0 = (s: GameState) => me(s).life!.colonies[0]!;
const sum = (m: JobMap) => JOBS.reduce((a, j) => a + m[j], 0);

/** One table row per category: positions, filled, staffing and level. */
function table(s: Session) {
  const st = me(s.state);
  const col = col0(s.state);
  const f = colonyFlows(s.state, st, col);
  const assigned = sum(col.jobs);
  return {
    population: f.population,
    workforce: f.workforce,
    assigned,
    idle: f.workforce - assigned,
    positions: sum(f.demand),
    free: Math.max(0, sum(f.demand) - assigned),
    rows: JOBS.map((j) => ({ job: JOB_LABEL[j], cap: f.demand[j], filled: col.jobs[j], staffing: f.staffing[j], level: col.labor.levels?.[j] ?? 'normal' })),
    f,
  };
}

describe('F6.1-02 workforce ledger (KI-0027)', () => {
  it('every building opens positions in exactly one of the six categories', () => {
    const cats = new Set(Object.values(BUILDING_JOBS).map(([j]) => j));
    for (const c of cats) expect(JOBS).toContain(c);
    expect(BUILDING_JOBS.mine[0]).toBe('mining');
    expect(BUILDING_JOBS.solar[0]).toBe('service');
    expect(BUILDING_JOBS.techlab[0]).toBe('science');
    expect(BUILDING_JOBS.refinery[0]).toBe('industry');
  });

  it('3k / 50k / 500k / >1M: nobody counted twice, no job above its positions, safety minimum filled', () => {
    for (const pop of [3000, 50000, 500000, 1_250_000]) {
      const s = game(Math.min(pop, 500000), `f61-lab-${pop}`);
      if (pop > 500000) for (const sec of s.state.bodies.flatMap((b) => b.sectors)) if (sec.owner === me(s.state).id) sec.population = Math.floor((sec.population * pop) / 500000);
      run(s, 1439);
      // LOJİSTİK-1: the carriers of an hour are asked for by the loads of the hour before; the hour's own orders and loads change the next one.
      const asked = colonyFlows(s.state, me(s.state), col0(s.state)).demand;
      run(s, 1);
      const t = table(s);
      const col = col0(s.state);
      expect(t.assigned, `pop ${pop}`).toBeLessThanOrEqual(t.workforce);
      for (const j of JOBS) expect(col.jobs[j], `${pop} ${j}`).toBeLessThanOrEqual(j === 'build' ? Math.max(asked[j], t.f.demand[j]) : t.f.demand[j]);
      // Life-safety minimum: food workers to the core cap, every power-plant position staffed.
      // (jobs follow the previous hour's target: the core cap moves a little with the stock each hour)
      expect(col.jobs.food, `pop ${pop} food`).toBeGreaterThanOrEqual(Math.floor(Math.min(t.f.demand.food, t.f.coreCap) * 0.98));
      expect(t.idle).toBe(t.workforce - t.assigned);
      if (pop === 50000 || pop === 500000) console.log(`F6.1-02 table pop ${pop}:`, JSON.stringify({ ...t, f: undefined }));
      expect(validateState(s.state)).toEqual([]);
    }
  });

  it('allocation cost is O(buildings), not O(population)', () => {
    const s = game(50000);
    run(s, 60);
    const st = me(s.state);
    const col = col0(s.state);
    const time = () => {
      const t0 = performance.now();
      for (let i = 0; i < 300; i++) colonyFlows(s.state, st, col);
      return performance.now() - t0;
    };
    time();
    const small = Math.min(time(), time());
    for (const sec of s.state.bodies.flatMap((b) => b.sectors)) if (sec.owner === st.id) sec.population *= 100;
    const big = Math.min(time(), time());
    expect(big).toBeLessThan(small * 3 + 5);
  });

  it('high/normal/low levels reorder the categories after the life-safety minimum; boost still first', () => {
    const demand: JobMap = { food: 500, service: 200, mining: 400, industry: 400, build: 200, science: 300 };
    const o = { coreFood: 500, coreCap: 500, upkeep: 100, energy: 80 };
    const base = targetJobs(DEFAULT_LABOR as LaborPolicy, 1500, demand, false, o).jobs;
    // Safety: food 500, upkeep 100 (build), services: all 80 energy + half of the other 120 = 140.
    expect(base.food).toBe(500);
    expect(base.service).toBeGreaterThanOrEqual(140);
    expect(base.science).toBe(0);
    const hi: LaborPolicy = { ...(DEFAULT_LABOR as LaborPolicy), levels: { science: 'high', mining: 'low' } };
    const t = targetJobs(hi, 1500, demand, false, o).jobs;
    expect(t.science).toBe(300);
    expect(t.mining).toBeLessThan(base.mining);
    expect(t.food).toBe(500);
    expect(sum(t)).toBeLessThanOrEqual(1500);
    // A temporary boost of industry still comes before a 'high' science.
    const b = targetJobs(hi, 1500, demand, false, { ...o, boost: 'industry' }).jobs;
    expect(b.industry).toBe(400);
  });

  it('laborLevel is a validated host command, saved with the colony', () => {
    const s = game(50000);
    const st = me(s.state);
    const ai = s.state.states[1]!;
    const body = col0(s.state).bodyId;
    const env = (cmd: object, issuer: number | 'host' = st.id) => ({ issuer, cmd }) as never;
    expect(validateShape(env({ type: 'laborLevel', bodyId: body, job: 'science', level: 'top' })).ok).toBe(false);
    expect(validateShape(env({ type: 'laborLevel', bodyId: body, job: 'magic', level: 'high' })).ok).toBe(false);
    expect(validateCommand(s.state, env({ type: 'laborLevel', bodyId: body, job: 'science', level: 'high' }, 'host')).ok).toBe(false);
    // Another state's colony is not this state's to manage.
    const other = ai.life?.colonies[0]?.bodyId;
    if (other !== undefined && other !== body) expect(validateCommand(s.state, env({ type: 'laborLevel', bodyId: other, job: 'science', level: 'high' })).ok).toBe(false);
    s.submit(env({ type: 'laborLevel', bodyId: body, job: 'science', level: 'high' }));
    s.submit(env({ type: 'laborLevel', bodyId: body, job: 'mining', level: 'low' }));
    s.tick();
    expect(col0(s.state).labor.levels).toEqual({ science: 'high', mining: 'low' });
    const back = loadSave(createSave(s.state, s.log));
    expect(back.migratedFrom).toBe(SAVE_VERSION);
    expect(col0(back.state).labor.levels).toEqual({ science: 'high', mining: 'low' });
    expect(hashState(back.state)).toBe(hashState(s.state));
    s.submit(env({ type: 'laborLevel', bodyId: body, job: 'science', level: 'normal' }));
    s.submit(env({ type: 'laborLevel', bodyId: body, job: 'mining', level: 'normal' }));
    s.tick();
    expect(col0(s.state).labor.levels).toBeUndefined();
  });

  it('closing a workplace frees its workers at once; reassignment otherwise moves gradually', () => {
    const s = game(50000);
    run(s, 1440 * 2);
    const st = me(s.state);
    const body = s.state.bodies.find((b) => b.id === col0(s.state).bodyId)!;
    const before = { ...col0(s.state).jobs };
    expect(before.build).toBeGreaterThan(0);
    // Every farm of the colony closes (pumps and ranches stay).
    const keep = new Map<number, number>();
    for (const sec of body.sectors) {
      if (sec.owner !== st.id) continue;
      keep.set(sec.index, sec.buildings.farm ?? 0);
      sec.buildings.farm = 0;
    }
    run(s, 60); // the ledger updates once per game hour
    const f = colonyFlows(s.state, st, col0(s.state));
    expect(col0(s.state).jobs.food).toBeLessThanOrEqual(f.demand.food);
    for (const j of JOBS) expect(col0(s.state).jobs[j]).toBeLessThanOrEqual(f.demand[j]);
    // Re-opened: workers come back step by step (max(100, workforce/20) per hour), not at once.
    for (const sec of body.sectors) if (keep.has(sec.index)) sec.buildings.farm = keep.get(sec.index)!;
    const j0 = col0(s.state).jobs.food;
    run(s, 60);
    const j1 = col0(s.state).jobs.food;
    expect(j1 - j0).toBeLessThanOrEqual(Math.max(100, Math.floor(f.workforce / 20)));
  });
});

describe('F6.1-02 save v10 -> v11 (real F6.0 save built at b1b2ba2)', () => {
  const text = readFileSync('tests/fixtures/save-v10-f60-species.json', 'utf8');
  const exp = JSON.parse(readFileSync('tests/fixtures/save-v10-f60-species.expected.json', 'utf8')) as { savedTick: number; jobs: Record<string, number> };
  it('splits the old industry workers by today\u2019s positions: no person created or lost', () => {
    const raw = JSON.parse(text) as { state: GameState };
    const a = loadSave(text);
    expect(a.migratedFrom).toBe(10);
    expect(a.state.schema).toBe(23);
    expect(a.state.tick).toBe(exp.savedTick);
    for (const [i, x] of raw.state.states.entries()) {
      if (!x.life) continue;
      for (const [k, c] of x.life.colonies.entries()) {
        const old = c.jobs as unknown as Record<string, number>;
        const nu = a.state.states[i]!.life!.colonies[k]!;
        expect(sum(nu.jobs)).toBe(Object.values(old).reduce((p, v) => p + v, 0));
        expect(nu.jobs.food).toBe(old.food);
        expect(nu.jobs.build).toBe(old.build);
        expect(nu.labor.priority).toHaveLength(JOBS.length);
        expect(sum(nu.labor.shares)).toBe(Object.values(c.labor.shares as unknown as Record<string, number>).reduce((p, v) => p + v, 0));
      }
    }
    const mine = col0(a.state).jobs;
    expect(mine.mining + mine.industry + mine.science + mine.service).toBe(exp.jobs.industry! + exp.jobs.service!);
    // The logged manual command is rewritten to six categories with the same total.
    const cmd = a.log.map((e) => e.env.cmd).find((c) => c.type === 'setLabor' && c.mode === 'manual') as { shares: JobMap } | undefined;
    expect(cmd).toBeDefined();
    expect(Object.keys(cmd!.shares).sort()).toEqual([...JOBS].sort());
    expect(sum(cmd!.shares)).toBe(1000);
    expect(validateState(a.state)).toEqual([]);
  });

  it('plays on deterministically after the migration; a v11 round trip keeps the hash', () => {
    const a = loadSave(text);
    const b = loadSave(text);
    // Conservation: population is not touched by the migration.
    const pop = (st: GameState) => st.bodies.reduce((p, x) => p + x.sectors.reduce((q, y) => q + y.population, 0), 0);
    expect(pop(a.state)).toBe(pop((JSON.parse(text) as { state: GameState }).state));
    const sa = new Session(a.state, a.log);
    const sb = new Session(b.state, b.log);
    run(sa, 1440);
    run(sb, 1440);
    expect(hashState(sa.state)).toBe(hashState(sb.state));
    expect(validateState(sa.state)).toEqual([]);
    const back = loadSave(createSave(sa.state, sa.log));
    expect(hashState(back.state)).toBe(hashState(sa.state));
  });
});
