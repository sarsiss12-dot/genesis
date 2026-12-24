// F3.0-01..08 (sim side): population ledger and local colonies, workforce,
// health/welfare/growth/crisis, ecology and harvest, weather, AI life loop,
// commands and authority, save v5 -> v6 (real F2.1 fixtures), projection.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { startPopulations } from '../src/sim/worldgen';
import { colonyFlows, colonyOf, LIFECYCLE_RULES, smoothJobs, targetJobs, unrestRisk, zeroJobs, DEFAULT_LABOR, CRISIS_COOLDOWN_TICKS } from '../src/sim/life';
import { faunaCap, NATIVE_ECO, weatherAt, wildFloraCap } from '../src/sim/ecology';
import { floraCap, isLiquidSector } from '../src/sim/biosphere';
import { aiCommands, AI_BUDGET, AI_OFFSET_TICKS, AI_PERIOD_TICKS, isAiState } from '../src/sim/ai';
import { validateCommand, validateShape, type Envelope } from '../src/sim/commands';
import { createSave, loadSave, SAVE_VERSION } from '../src/persist/save';
import { canonicalHash } from '../src/sim/canonical';
import { projectState } from '../src/net/view';
import type { Body, GameState, JobMap, LaborPolicy, PoliticalState } from '../src/sim/types';
import { strategicIdentity, identityTraits, IDENTITY_MAX } from '../src/sim/identity';
import { cleanName, generateName, nameConflicts, NameRegistry, normalizeName, uniqueName } from '../src/sim/names';
import { stripNewerFields, testConfig } from './helpers';

const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const game = (d: SpeciesDesign = sp(), pop = 50000, seed = 'f30') => Session.fromConfig(testConfig({ seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
const popOf = (s: GameState, id: number, bodyId?: number) => s.bodies.reduce((a, b) => (bodyId !== undefined && b.id !== bodyId ? a : a + b.sectors.reduce((c, x) => c + (x.owner === id ? x.population : 0), 0)), 0);
const run = (s: Session, ticks: number) => {
  const ev = [];
  for (let i = 0; i < ticks; i++) ev.push(...s.tick());
  return ev;
};
const DAY = 1440;
const home = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;

const REPRESENTATIVE: [string, SpeciesDesign][] = [
  ['karbon-su hepçil kara', sp({ name: 'Kara' })],
  ['silisyum-metan otçul su', sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } })],
  ['bor-amonyak etçil su', sp({ name: 'Amonyak', biochem: 'boron', solvent: 'ammonia', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, plan: 'radial', head: 'none', tail: 'none', eyes: 3, arms: 0, manipulator: 'mandibles', legs: 0, tentacles: 5 } })],
  ['hibrit-formamid fototrof', sp({ name: 'Işık', biochem: 'carbonSilicon', solvent: 'formamide', metabolism: 'phototroph', diet: null })],
  // Amphibious colonies once started on the deep sea floor and starved (fixed in worldgen).
  ['karbon-su amfibik yavaş', sp({ name: 'Kıyı', habitat: 'amphibious', lifecycle: 'slow', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } })],
];

describe('population ledger (F3.0-01)', () => {
  it('starts with exactly the chosen population, also for AI states (state scope)', () => {
    for (const pop of [3000, 123457, 500000]) {
      const s = game(sp(), pop).state;
      for (const st of s.states) expect(popOf(s, st.id), `${pop} ${st.id}`).toBe(pop);
    }
  });

  it('planet scope splits the total among the states on that body and refuses a share below the minimum', () => {
    const a = { id: 1 } as Body;
    const b = { id: 2 } as Body;
    expect(startPopulations({ startPopulation: 10001, populationScope: 'planet' }, [a, a, b])).toEqual([5001, 5000, 10001]);
    expect(startPopulations({ startPopulation: 10001, populationScope: 'state' }, [a, a, b])).toEqual([10001, 10001, 10001]);
    expect(() => startPopulations({ startPopulation: 5000, populationScope: 'planet' }, [a, a])).toThrow(/en az 3000/);
    // Classic (non-strict) worlds never throw; the number is never changed silently either way.
    expect(startPopulations({ startPopulation: 5000, populationScope: 'planet' }, [a, a], false)).toEqual([2500, 2500]);
  });

  it('local stocks never teleport between colonies, and never go negative', () => {
    const s = game();
    const st = s.state.states[0]!;
    // A second colony on another body: a few people, no stock, no buildings.
    const other = s.state.bodies.find((b) => b.id !== s.state.homeBodyId && b.kind !== 'star' && b.sectors.some((x) => x.owner === null))!;
    const sec = other.sectors.find((x) => x.owner === null)!;
    sec.owner = st.id;
    sec.population = 500;
    run(s, 60);
    const cols = st.life!.colonies;
    expect(cols.map((c) => c.bodyId).sort()).toEqual([s.state.homeBodyId, other.id].sort());
    const outpost = colonyOf(st, other.id)!;
    const homeCol = colonyOf(st, s.state.homeBodyId)!;
    const homeFood = homeCol.food;
    run(s, 24 * 60);
    // The outpost starves on its own stock while the home colony keeps its food.
    expect(outpost.food).toBe(0);
    expect(outpost.health).toBeLessThan(1000);
    expect(homeCol.food).toBeGreaterThanOrEqual(Math.min(homeFood, colonyFlows(s.state, st, homeCol).foodCap) - 1);
    for (const c of cols) expect(c.food >= 0 && c.liquid >= 0).toBe(true);
    // Losing the land loses the colony and its local stock (reported, not moved).
    sec.owner = null;
    sec.population = 0;
    const ev = run(s, 60);
    expect(ev.some((e) => e.type === 'colonyLost' && e.bodyId === other.id)).toBe(true);
    // F4.0-02: the lost colony's material stock is reported (it stays behind, nothing teleports).
    expect(ev.find((e) => e.type === 'colonyLost' && e.bodyId === other.id)).toHaveProperty('materials');
    expect(colonyOf(st, other.id)).toBeUndefined();
  });

  it('zero population and a tiny cohort stay consistent (no NaN, no rounding loss)', () => {
    const s = game(sp(), 3000);
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const before = popOf(s.state, st.id);
    run(s, 10 * DAY);
    const after = popOf(s.state, st.id);
    expect(after).toBeGreaterThan(before); // small groups still grow (fractions are carried)
    for (const sec of home(s.state).sectors) if (sec.owner === st.id) sec.population = 0;
    const f = colonyFlows(s.state, st, col);
    expect([f.population, f.workforce, f.foodUse, f.liquidUse]).toEqual([0, 0, 0, 0]);
    expect(Number.isFinite(f.welfareTarget) && Number.isFinite(f.efficiency)).toBe(true);
    run(s, DAY);
    expect(popOf(s.state, st.id)).toBe(0);
  });
});

describe('workforce (F3.0-02)', () => {
  it('buildings need workers: output scales with staffing, an unstaffed building produces nothing', () => {
    const s = game();
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const full = colonyFlows(s.state, st, col);
    expect(full.foodFarm).toBeGreaterThan(0);
    col.jobs = { ...col.jobs, food: 0 };
    const none = colonyFlows(s.state, st, col);
    expect(none.foodFarm).toBe(0);
    expect(none.liquidProd).toBe(0);
    expect(none.foodNotes.join(' ')).toMatch(/işçi eksik/);
    col.jobs = { ...col.jobs, food: Math.floor(full.jobs.food / 2) };
    const half = colonyFlows(s.state, st, col);
    expect(half.foodFarm).toBeGreaterThan(full.foodFarm / 4);
    expect(half.foodFarm).toBeLessThan(full.foodFarm);
  });

  it('automatic, priority and manual allocation', () => {
    const demand: JobMap = { food: 600, service: 300, mining: 0, industry: 300, build: 300, science: 0 };
    const auto = targetJobs(DEFAULT_LABOR as LaborPolicy, 1000, demand, false).jobs;
    // F4.1-02 life-safety minimum: farms/pumps, upkeep (all of build here), then half the services.
    expect(auto).toEqual({ food: 600, service: 100, mining: 0, build: 300, industry: 0, science: 0 });
    const prio: LaborPolicy = { ...DEFAULT_LABOR, mode: 'priority', priority: ['industry', 'mining', 'science', 'build', 'food', 'service'] };
    expect(targetJobs(prio, 1000, demand, false).jobs).toEqual({ industry: 300, mining: 0, science: 0, build: 300, food: 400, service: 0 });
    // Critical shortage puts food first even in priority mode.
    expect(targetJobs(prio, 1000, demand, true).jobs.food).toBe(600);
    const manual: LaborPolicy = { ...DEFAULT_LABOR, mode: 'manual', shares: { food: 200, service: 0, mining: 0, industry: 500, build: 100, science: 0 } };
    const m = targetJobs(manual, 1000, demand, false).jobs;
    expect(m).toEqual({ food: 200, service: 0, mining: 0, industry: 300, build: 100, science: 0 }); // clamped to need; the rest stays free
  });

  it('moves gradually toward the target without oscillating', () => {
    let cur = zeroJobs();
    const target: JobMap = { food: 30000, service: 8000, mining: 3000, industry: 2000, build: 2000, science: 0 };
    const dist = (a: JobMap) => Object.keys(target).reduce((x, k) => x + Math.abs(a[k as keyof JobMap] - target[k as keyof JobMap]), 0);
    let last = dist(cur);
    for (let i = 0; i < 60 && last > 0; i++) {
      cur = smoothJobs(cur, target, 50000, DEFAULT_LABOR.priority);
      const d = dist(cur);
      expect(d).toBeLessThan(last);
      last = d;
    }
    expect(cur).toEqual(target);
    // At the target it stays there.
    expect(smoothJobs(cur, target, 50000, DEFAULT_LABOR.priority)).toEqual(target);
  });

  it('labour, harvest and crisis commands are authoritative and validated', () => {
    const s = game();
    const [me, ai] = s.state.states as [PoliticalState, PoliticalState];
    const hb = s.state.homeBodyId;
    const ok = (env: Envelope) => validateShape(env).ok && validateCommand(s.state, env).ok;
    expect(ok({ issuer: me.id, cmd: { type: 'setLabor', bodyId: hb, mode: 'manual', shares: { food: 600, service: 100, mining: 50, industry: 50, build: 100, science: 0 } } })).toBe(true);
    // Malformed: shares over 1000 in total, missing order, unknown mode.
    expect(validateShape({ issuer: me.id, cmd: { type: 'setLabor', bodyId: hb, mode: 'manual', shares: { food: 900, service: 0, mining: 50, industry: 50, build: 100, science: 0 } } }).ok).toBe(false);
    expect(validateShape({ issuer: me.id, cmd: { type: 'setLabor', bodyId: hb, mode: 'priority' } }).ok).toBe(false);
    expect(validateShape({ issuer: me.id, cmd: { type: 'setLabor', bodyId: hb, mode: 'chaos' } } as unknown as Envelope).ok).toBe(false);
    // Unauthorized: the host, a body without my colony, another state's sector.
    expect(ok({ issuer: 'host', cmd: { type: 'setLabor', bodyId: hb, mode: 'auto' } })).toBe(false);
    const empty = s.state.bodies.find((b) => b.kind !== 'star' && !b.sectors.some((x) => x.owner === me.id))!;
    expect(ok({ issuer: me.id, cmd: { type: 'setLabor', bodyId: empty.id, mode: 'auto' } })).toBe(false);
    const theirs = s.state.bodies.flatMap((b) => b.sectors.filter((x) => x.owner === ai.id).map((x) => ({ b, x })))[0]!;
    expect(ok({ issuer: me.id, cmd: { type: 'setHarvest', bodyId: theirs.b.id, sector: theirs.x.index, mode: 'aggressive' } })).toBe(false);
    const mine = home(s.state).sectors.find((x) => x.owner === me.id)!;
    expect(ok({ issuer: me.id, cmd: { type: 'setHarvest', bodyId: hb, sector: mine.index, mode: 'protect' } })).toBe(true);
    expect(ok({ issuer: me.id, cmd: { type: 'setCrisisPolicy', policy: 'allow' } })).toBe(true);
    // Classic worlds have no ledger: life commands are refused.
    const classic = Session.fromConfig(testConfig({ seed: 'f30-classic' }));
    expect(validateCommand(classic.state, { issuer: classic.state.states[0]!.id, cmd: { type: 'setCrisisPolicy', policy: 'allow' } }).ok).toBe(false);
    // Applied through a tick.
    s.submit({ issuer: me.id, cmd: { type: 'setHarvest', bodyId: hb, sector: mine.index, mode: 'protect' } });
    s.submit({ issuer: me.id, cmd: { type: 'setLabor', bodyId: hb, mode: 'priority', priority: ['service', 'food', 'build', 'mining', 'industry', 'science'] } });
    s.tick();
    expect(colonyOf(me, hb)!.harvest[String(mine.index)]).toBe('protect');
    expect(colonyOf(me, hb)!.labor.mode).toBe('priority');
  });
});

describe('health, welfare, growth, crisis (F3.0-03)', () => {
  it('representative species start sustainably for 30 days with bounded growth', () => {
    for (const [label, d] of REPRESENTATIVE) {
      const s = game(d);
      const st = s.state.states[0]!;
      const col = st.life!.colonies[0]!;
      const p0 = popOf(s.state, st.id);
      const ev = run(s, 30 * DAY);
      const p30 = popOf(s.state, st.id);
      const f = colonyFlows(s.state, st, col);
      expect(col.health, label).toBeGreaterThanOrEqual(900);
      expect(ev.filter((e) => e.type === 'shortage' && e.stateId === st.id).length, label).toBe(0);
      expect(p30, label).toBeGreaterThanOrEqual(p0);
      // Bounded: never above the life cycle's best daily rate (x1.25 for the base) nor housing.
      const best = LIFECYCLE_RULES[d.lifecycle].growth10k * 1.25;
      expect(p30, label).toBeLessThanOrEqual(Math.ceil(p0 * (1 + best / 10000) ** 30));
      expect(p30, label).toBeLessThanOrEqual(f.housing);
      expect(col.welfare, label).toBeGreaterThanOrEqual(400);
    }
  });

  it('life cycles differ in growth and working share', () => {
    const grow = (lifecycle: SpeciesDesign['lifecycle']) => {
      const s = game(sp({ lifecycle }));
      const st = s.state.states[0]!;
      const p0 = popOf(s.state, st.id);
      const w = colonyFlows(s.state, st, st.life!.colonies[0]!).workforce;
      run(s, 15 * DAY);
      return { g: popOf(s.state, st.id) - p0, w };
    };
    const slow = grow('slow');
    const fast = grow('fast');
    expect(fast.g).toBeGreaterThan(slow.g);
    expect(slow.w).toBeGreaterThan(fast.w);
  });

  it('neglect has real consequences: shortage lowers health, welfare and then population', () => {
    const s = game();
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    for (const sec of home(s.state).sectors) if (sec.owner === st.id) sec.buildings = {};
    col.food = 0;
    col.liquid = 0;
    const p0 = popOf(s.state, st.id);
    const ev = run(s, 5 * DAY);
    expect(ev.some((e) => e.type === 'shortage')).toBe(true);
    expect(col.health).toBeLessThan(700);
    expect(popOf(s.state, st.id)).toBeLessThan(p0);
    expect(unrestRisk(col)).toBeGreaterThan(0);
  });

  it('predator food crisis is rare, has a cooldown, and can be prevented (default)', () => {
    const setup = (policy: 'prevent' | 'allow') => {
      const s = game(sp({ diet: 'carnivore' }));
      const st = s.state.states[0]!;
      st.life!.crisis = policy;
      const col = st.life!.colonies[0]!;
      for (const sec of home(s.state).sectors)
        if (sec.owner === st.id) {
          sec.buildings = { pump: sec.buildings.pump ?? 0 };
          sec.fauna = 0;
        }
      col.food = 0;
      return { s, st, col };
    };
    const a = setup('allow');
    const p0 = popOf(a.s.state, a.st.id);
    const evA = run(a.s, 8 * DAY).filter((e) => e.type === 'lifeCrisis');
    expect(evA.length).toBe(2); // after 48 hungry hours, then once more after the 5-day cooldown
    expect(evA.every((e) => e.type === 'lifeCrisis' && e.kind === 'violence' && e.lost > 0)).toBe(true);
    expect(popOf(a.s.state, a.st.id)).toBeLessThan(p0);
    const p = setup('prevent');
    expect(p.st.life!.crisis).toBe('prevent');
    const evP = run(p.s, 8 * DAY).filter((e) => e.type === 'lifeCrisis');
    expect(evP.length).toBe(2);
    expect(evP.every((e) => e.type === 'lifeCrisis' && e.kind === 'prevented' && e.lost === 0)).toBe(true);
    expect(CRISIS_COOLDOWN_TICKS).toBe(5 * DAY);
    // Herbivores never enter this crisis.
    const h = setup('allow');
    const hs = game(sp({ diet: 'herbivore' }));
    hs.state.states[0]!.life!.colonies[0]!.food = 0;
    for (const sec of home(hs.state).sectors) if (sec.owner === hs.state.states[0]!.id) sec.buildings = {};
    expect(run(hs, 3 * DAY).some((e) => e.type === 'lifeCrisis')).toBe(false);
    expect(h.st.life!.crisis).toBe('allow');
  });
});

describe('ecology and harvest (F3.0-04)', () => {
  const landSector = (s: GameState, id: number) => {
    const b = home(s);
    return b.sectors.filter((x) => x.owner === id && floraCap(b, x) > 0 && !isLiquidSector(b, x)).sort((a, c) => floraCap(b, c) - floraCap(b, a))[0]!;
  };

  it('aggressive harvest strips cover and desertifies; restoration (with labour) rebuilds slowly', () => {
    const s = game(sp({ diet: 'herbivore' }));
    const st = s.state.states[0]!;
    const b = home(s.state);
    const sec = landSector(s.state, st.id);
    const soil0 = sec.soil;
    s.submit({ issuer: st.id, cmd: { type: 'setHarvest', bodyId: b.id, sector: sec.index, mode: 'aggressive' } });
    // Make the colony hungry enough to keep harvesting wild food.
    for (const x of b.sectors) if (x.owner === st.id) x.buildings = { ...x.buildings, farm: 0 };
    const ev = run(s, 8 * DAY);
    expect(sec.flora * 4).toBeLessThan(wildFloraCap(b, sec, 0));
    expect(sec.soil).toBeLessThan(soil0);
    expect(ev.some((e) => e.type === 'ecologyWarning')).toBe(true);
    const degraded = sec.soil;
    s.submit({ issuer: st.id, cmd: { type: 'setHarvest', bodyId: b.id, sector: sec.index, mode: 'restore' } });
    run(s, 8 * DAY);
    expect(sec.soil).toBeGreaterThan(degraded);
    expect(sec.soil).toBeLessThanOrEqual(1000);
  });

  it('hunting lowers fauna; protection lets it recover', () => {
    const s = game(sp({ diet: 'carnivore' }));
    const st = s.state.states[0]!;
    const b = home(s.state);
    const secs = b.sectors.filter((x) => x.owner === st.id && faunaCap(b, x) > 0);
    const total = () => secs.reduce((a, x) => a + x.fauna, 0);
    const f0 = total();
    for (const x of secs) s.submit({ issuer: st.id, cmd: { type: 'setHarvest', bodyId: b.id, sector: x.index, mode: 'aggressive' } });
    for (const x of b.sectors) if (x.owner === st.id) x.buildings = { ...x.buildings, farm: 0 };
    run(s, 3 * DAY);
    const hunted = total();
    expect(hunted).toBeLessThan(f0);
    for (const x of secs) s.submit({ issuer: st.id, cmd: { type: 'setHarvest', bodyId: b.id, sector: x.index, mode: 'protect' } });
    run(s, 4 * DAY);
    expect(total()).toBeGreaterThan(hunted);
  });

  it('native ecology profiles of the four bases each have a strength and a cost', () => {
    const keys = ['regrowth', 'yield', 'fragility'] as const;
    for (const [base, p] of Object.entries(NATIVE_ECO)) {
      const good = p.regrowth > 1000 || p.yield > 1000 || p.fragility < 1000;
      const bad = p.regrowth < 1000 || p.yield < 1000 || p.fragility > 1000;
      expect(good && bad, base).toBe(true);
      for (const k of keys) expect(p[k]).toBeGreaterThan(0);
      expect(p.why.length).toBeGreaterThan(10);
    }
  });
});

describe('strategic identity (F3.0-05)', () => {
  it('shows at most 3 strengths and 3 weaknesses, from real table values, and differs by base/habitat', () => {
    const seen = new Set<string>();
    for (const [label, d] of REPRESENTATIVE) {
      const s = game(d).state;
      const id = strategicIdentity(s.species[0]!.design, home(s));
      expect(id.strengths.length, label).toBeGreaterThan(0);
      expect(id.weaknesses.length, label).toBeGreaterThan(0);
      expect(id.strengths.length).toBeLessThanOrEqual(IDENTITY_MAX);
      expect(id.weaknesses.length).toBeLessThanOrEqual(IDENTITY_MAX);
      // Sorted by weight, no key twice (no stacking).
      const keys = [...id.strengths, ...id.weaknesses].map((t) => t.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const l of [id.strengths, id.weaknesses]) for (let i = 1; i < l.length; i++) expect(l[i - 1]!.weight).toBeGreaterThanOrEqual(l[i]!.weight);
      seen.add(JSON.stringify([id.strengths.map((t) => t.key), id.weaknesses.map((t) => t.key)]));
    }
    expect(seen.size).toBe(REPRESENTATIVE.length);
    // The neutral reference has no species-effect traits at all, only base/habitat/home ones.
    const neutral = identityTraits(sp());
    expect(neutral.some((x) => ['mobility', 'buildCost', 'foodNeed', 'liquidNeed'].includes(x.trait.key))).toBe(false);
    // A real value: the fast life cycle's growth shows exactly as its table difference (+100%).
    const fast = identityTraits(sp({ lifecycle: 'fast' })).find((x) => x.trait.key === 'lcGrowth')!;
    expect(fast.good).toBe(true);
    expect(fast.trait.text).toMatch(/%100/);
  });
});

describe('weather (F3.0-06)', () => {
  it('is deterministic, regional and absent on airless bodies', () => {
    const s = game().state;
    const airless = s.bodies.find((b) => b.kind !== 'star' && b.atmosphereKm === 0);
    if (airless) for (let t = 0; t < 5 * DAY; t += 360) expect(weatherAt(airless, 0, t).kind).toBe('none');
    const hb = home(s);
    const a = Array.from({ length: 40 }, (_, i) => weatherAt(hb, i % hb.sectors.length, i * 360));
    const b = Array.from({ length: 40 }, (_, i) => weatherAt(hb, i % hb.sectors.length, i * 360));
    expect(a).toEqual(b);
    expect(new Set(a.map((w) => w.kind)).size).toBeGreaterThan(1);
    for (const w of a) {
      expect(w.light).toBeGreaterThanOrEqual(0);
      expect(w.regrowth).toBeGreaterThan(0);
    }
  });

  it('precipitation is labelled with the world\u2019s own liquid', () => {
    const s = game(sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } })).state;
    const hb = home(s);
    expect(hb.climate!.liquid).toBe('methane');
    const labels = new Set<string>();
    for (let t = 0; t < 30 * DAY && labels.size < 50; t += 360) for (let i = 0; i < hb.sectors.length; i += 4) {
      const w = weatherAt(hb, i, t);
      if (w.kind === 'rain' || w.kind === 'storm') labels.add(w.label);
    }
    expect(labels.size).toBeGreaterThan(0);
    for (const l of labels) expect(l.toLowerCase()).toMatch(/metan/);
  });
});

describe('AI life loop (F3.0-07)', () => {
  it('uses the same validated commands, sparsely, within its budget, deterministically', () => {
    const a = game(sp(), 50000, 'f30-ai');
    const b = game(sp(), 50000, 'f30-ai');
    const aiStates = a.state.states.filter((x) => isAiState(a.state, x));
    expect(aiStates.length).toBeGreaterThan(0);
    let issued = 0;
    for (let i = 0; i < 6 * DAY; i++) {
      // At decision ticks, every command it would issue is valid and within budget.
      if (a.state.tick % AI_PERIOD_TICKS === AI_OFFSET_TICKS) {
        const cmds = aiCommands(a.state);
        for (const st of aiStates) expect(cmds.filter((c) => c.issuer === st.id).length).toBeLessThanOrEqual(AI_BUDGET);
        for (const c of cmds) expect(validateCommand(a.state, c).ok).toBe(true);
        issued += cmds.length;
      }
      const ea = a.tick();
      b.tick();
      expect(ea.some((e) => e.type === 'commandRejected' && e.issuer !== 'host' && aiStates.some((x) => x.id === e.issuer))).toBe(false);
    }
    expect(issued).toBeGreaterThan(0);
    expect(canonicalHash(a.state)).toBe(canonicalHash(b.state));
    // The player's state is never driven by the AI.
    expect(isAiState(a.state, a.state.states[0]!)).toBe(false);
    for (const st of aiStates) expect(st.life!.colonies[0]!.health).toBeGreaterThanOrEqual(900);
  });
});

describe('names (F3.0-07)', () => {
  it('normalizes, resolves clashes deterministically and never repeats AI names', () => {
    expect(normalizeName('  Işık ')).toBe(normalizeName('ISIK'));
    expect(normalizeName('Ünal-Çay')).toBe('unalcay');
    expect(cleanName('  a\u0007  b  ')).toBe('a b');
    expect(cleanName('x'.repeat(50)).length).toBe(32);
    const taken = new Set(['vel', 'velii']);
    expect(uniqueName('Vel', taken)).toBe('Vel III');
    expect(uniqueName('Orun', taken)).toBe('Orun');
    const r = new NameRegistry();
    expect([r.claim('Vel'), r.claim('vel'), r.claim('VEL')]).toEqual(['Vel', 'vel II', 'VEL III']);
    // The dice uses whatever random source the UI gives it; same source, same name.
    let k = 0;
    const seq = () => [0.1, 0.7, 0.3, 0.9, 0.5, 0.2, 0.8][k++ % 7]!;
    const a = generateName(seq);
    k = 0;
    expect(generateName(seq)).toBe(a);
    expect(a).toMatch(/^[A-Z][a-z]+$/);
    // World generation: AI species names are unique, also against the player's name.
    for (const seed of ['n1', 'n2', 'n3', 'n4']) {
      const s = Session.fromConfig(testConfig({ seed, species: sp({ name: 'Vel' }), demoAssets: false, homeworld: 'fitted', stateCount: 4 })).state;
      const bases = s.species.map((x) => normalizeName(x.design.name.replace(/ \(.*\)$/, '')));
      expect(new Set(bases).size).toBe(bases.length);
      expect(nameConflicts(s)).toEqual([]);
    }
  });

  it('reports old-save name clashes without renaming anything', () => {
    const s = game().state;
    const clone = structuredClone(s);
    clone.species[1]!.design.name = clone.species[0]!.design.name.toUpperCase();
    const before = clone.species.map((x) => x.design.name);
    expect(nameConflicts(clone).length).toBe(1);
    expect(clone.species.map((x) => x.design.name)).toEqual(before);
  });
});

describe('save v6 and projection (F3.0-08)', () => {
  it('a real F2.1 v5 species save migrates to colonies with exactly the same totals', () => {
    const text = readFileSync('tests/fixtures/save-v5-f21-species.json', 'utf8');
    const exp = JSON.parse(readFileSync('tests/fixtures/save-v5-f21-species.expected.json', 'utf8')) as { totals: { id: number; life: { food: number; liquid: number; health: number }; pop: number }[] };
    const { state, log, migratedFrom } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([5, 24]);
    for (const t of exp.totals) {
      const st = state.states.find((x) => x.id === t.id)!;
      const cols = st.life!.colonies;
      expect(cols.reduce((a, c) => a + c.food, 0)).toBe(t.life.food);
      expect(cols.reduce((a, c) => a + c.liquid, 0)).toBe(t.life.liquid);
      expect(cols.every((c) => c.health === t.life.health)).toBe(true);
      expect(popOf(state, st.id)).toBe(t.pop);
    }
    for (const b of state.bodies) for (const sec of b.sectors) expect(sec.soil).toBe(1000);
    expect(state.species.every((x) => x.design.lifecycle === 'balanced')).toBe(true);
    // Continues deterministically (two loads, same result) and re-saves as v6.
    const s1 = new Session(state, log);
    const s2 = new Session(loadSave(text).state, loadSave(text).log);
    run(s1, 600);
    run(s2, 600);
    expect(canonicalHash(s1.state)).toBe(canonicalHash(s2.state));
    const again = loadSave(createSave(s1.state, s1.log));
    expect([again.migratedFrom, canonicalHash(again.state)]).toEqual([SAVE_VERSION, canonicalHash(s1.state)]);
  });

  it('a real F2.1 v5 classic save (life null) continues exactly like the F2.1 code', () => {
    const text = readFileSync('tests/fixtures/save-v5-f21-classic.json', 'utf8');
    const exp = JSON.parse(readFileSync('tests/fixtures/save-v5-f21-classic.expected.json', 'utf8')) as { hashAfter300: string };
    const { state, log, migratedFrom } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([5, 24]);
    expect(state.states.every((x) => x.life === null)).toBe(true);
    const s = new Session(state, log);
    run(s, 300);
    expect(canonicalHash(stripNewerFields(s.state, 5))).toBe(exp.hashAfter300);
  });

  it('a corrupt v6 ledger is rejected with a clear error', () => {
    const s = game();
    const save = JSON.parse(createSave(s.state, s.log)) as { state: GameState };
    save.state.states[0]!.life!.colonies[0]!.food = -5;
    expect(() => loadSave(JSON.stringify(save))).toThrow();
    const save2 = JSON.parse(createSave(s.state, s.log)) as { state: GameState };
    save2.state.states[0]!.life!.colonies[0]!.labor.shares = { food: 900, service: 0, mining: 0, industry: 900, build: 0, science: 0 };
    expect(() => loadSave(JSON.stringify(save2))).toThrow();
  });

  it('projection hides other states\u2019 ledgers and unknown sectors\u2019 ecology', () => {
    const s = game();
    const me = s.state.states[0]!;
    const v = projectState(s.state, me.id);
    expect(v.states.find((x) => x.id === me.id)!.life).not.toBeNull();
    for (const x of v.states) if (x.id !== me.id) expect(x.life).toBeNull();
    const hb = v.bodies.find((b) => b.id === s.state.homeBodyId)!;
    const unknown = hb.sectors.filter((x) => !x.known);
    expect(unknown.length).toBeGreaterThan(0);
    for (const x of unknown) expect([x.fauna, x.soil, x.flora]).toEqual([null, null, null]);
    const known = hb.sectors.find((x) => x.known && x.owner === me.id)!;
    expect(known.fauna).not.toBeNull();
  });
});
