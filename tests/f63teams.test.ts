/** F6.3-03: normal scout teams (training, reservation, cancel, disband) and map progress data. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { colonyFlows, reservedCrew } from '../src/sim/life';
import { SCOUT_TEAM_DEFAULT, SCOUT_TRAIN_H, START_SCOUT_CREW, teamCost } from '../src/sim/teams';
import { orderProgress, unitProgress, type ProgressMemo } from '../src/app/progress';
import { sectorOf } from '../src/sim/coords';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { validateCommand, type Command } from '../src/sim/commands';
import type { WorkOrder } from '../src/sim/types';
import { testConfig } from './helpers';

const aquatic = (): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Su' };
  return Object.assign(d, { biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon.includes('methane' as never) ? 'methane' : BIOCHEM_SOLVENTS.silicon[0], habitat: 'aquatic', anatomy: { ...d.anatomy, fins: 2, legs: 0 } });
};
const world = (pop = 50000, species: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, seed = 'f63t') => {
  const s = Session.fromConfig(testConfig({ seed, species, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const home = body.sectors.filter((q) => q.owner === st.id).sort((a, b) => b.population - a.population)[0]!;
  return { s, st, col, body, home };
};
const send = (x: ReturnType<typeof world>, cmd: Command) => {
  const r = x.s.submit({ issuer: x.st.id, cmd });
  x.s.tick();
  return r;
};
const run = (x: ReturnType<typeof world>, n: number) => {
  for (let i = 0; i < n; i++) x.s.tick();
};
const teams = (x: ReturnType<typeof world>) => x.s.state.units.filter((u) => u.owner === x.st.id && u.kind === 'scout');

describe('F6.3-03 scout teams', () => {
  it('the start scout of a 50k colony is registered once in the personnel ledger; a 3k start keeps every worker', () => {
    const big = world(50000);
    expect(teams(big).map((u) => u.crew)).toEqual([START_SCOUT_CREW]);
    expect(reservedCrew(big.s.state, big.st, big.col)).toBe(START_SCOUT_CREW);
    const small = world(3000);
    expect(teams(small).every((u) => u.crew === undefined)).toBe(true);
    expect(reservedCrew(small.s.state, small.st, small.col)).toBe(0);
  });

  it('training reserves people and costs real food/liquid; no vehicle technology; the team appears after the training hours and explores', () => {
    const x = world();
    expect(x.st.research!.done.includes('C_VEHICLES')).toBe(false);
    const wf0 = colonyFlows(x.s.state, x.st, x.col).workforce;
    const food0 = x.col.food;
    const liq0 = x.col.liquid;
    expect(send(x, { type: 'scoutTeam', op: 'train', bodyId: x.body.id, sector: x.home.index })).toEqual({ ok: true });
    const c = teamCost(SCOUT_TEAM_DEFAULT);
    expect(x.col.training?.length).toBe(1);
    expect(x.col.food).toBeLessThanOrEqual(food0 - c.food + 1000); // consumption of the tick aside
    expect(x.col.liquid).toBeLessThan(liq0);
    expect(colonyFlows(x.s.state, x.st, x.col).workforce).toBeLessThan(wf0);
    expect(reservedCrew(x.s.state, x.st, x.col)).toBe(START_SCOUT_CREW + SCOUT_TEAM_DEFAULT);
    // Save/load during training.
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    expect(validateState(back.state)).toEqual([]);
    run(x, SCOUT_TRAIN_H * 60 + 60);
    expect(x.col.training).toBeUndefined();
    const t = teams(x).find((u) => u.crew === SCOUT_TEAM_DEFAULT)!;
    expect(t).toBeDefined();
    expect(t.autoSurvey).toBe(true);
    // Not counted twice: still the same reserved total.
    expect(reservedCrew(x.s.state, x.st, x.col)).toBe(START_SCOUT_CREW + SCOUT_TEAM_DEFAULT);
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('cancel refunds the cost and returns the people; disband at home returns the team to work', () => {
    const x = world();
    const food0 = x.col.food;
    send(x, { type: 'scoutTeam', op: 'train', bodyId: x.body.id, sector: x.home.index });
    const id = x.col.training![0]!.id;
    expect(send(x, { type: 'scoutTeam', op: 'cancel', bodyId: x.body.id, id })).toEqual({ ok: true });
    expect(x.col.training).toBeUndefined();
    expect(Math.abs(x.col.food - food0)).toBeLessThan(teamCost(SCOUT_TEAM_DEFAULT).food);
    expect(reservedCrew(x.s.state, x.st, x.col)).toBe(START_SCOUT_CREW);
    const start = teams(x)[0]!;
    expect(send(x, { type: 'scoutTeam', op: 'disband', unitId: start.id })).toEqual({ ok: true });
    expect(teams(x).length).toBe(0);
    expect(reservedCrew(x.s.state, x.st, x.col)).toBe(0);
  });

  it('limits: workforce share, food deficit safety and a team away from home cannot disband', () => {
    const small = world(3000);
    // A 3k colony has almost no idle workers: no team is trained from farm/plant/mine staff.
    const r50 = validateCommand(small.s.state, { issuer: small.st.id, cmd: { type: 'scoutTeam', op: 'train', bodyId: small.body.id, sector: small.home.index, people: 50 } });
    expect(r50.ok).toBe(false);
    const x = world();
    x.col.food = 0;
    expect(validateCommand(x.s.state, { issuer: x.st.id, cmd: { type: 'scoutTeam', op: 'train', bodyId: x.body.id, sector: x.home.index } }).ok).toBe(false);
    const u = teams(x)[0]!;
    const far = x.body.sectors.find((q) => q.owner !== x.st.id)!;
    u.angle = (far.index + 0.5) / x.body.sectors.length;
    expect(validateCommand(x.s.state, { issuer: x.st.id, cmd: { type: 'scoutTeam', op: 'disband', unitId: u.id } }).ok).toBe(false);
  });

  it('two exploring teams do not head to the same sector; an aquatic team trains and moves under its habitat rule', () => {
    const x = world(50000, aquatic());
    send(x, { type: 'scoutTeam', op: 'train', bodyId: x.body.id, sector: x.home.index });
    const start = teams(x)[0]!;
    send(x, { type: 'explore', unitId: start.id, survey: true });
    run(x, SCOUT_TRAIN_H * 60 + 60);
    const both = teams(x);
    expect(both.length).toBe(2);
    const n = x.body.sectors.length;
    const tg = both.filter((u) => u.status === 'moving' && u.targetAngle !== null).map((u) => sectorOf(u.targetAngle!, n));
    expect(new Set(tg).size).toBe(tg.length);
    run(x, 600);
    // Habitat rule: an aquatic team never stands on dry land outside its own territory.
    for (const u of teams(x)) {
      const sec = x.body.sectors[sectorOf(u.angle, n)]!;
      if (sec.owner !== x.st.id) expect(sec.elevationM < x.body.seaLevelM, `team ${u.id} at s${sec.index}`).toBe(true);
    }
  });
});

describe('F6.3-03 progress data', () => {
  const o = (over: Partial<WorkOrder>): WorkOrder => ({ id: 1, kind: 'build', sector: 0, layer: 'surface', building: 'mine', work: 1000, cost: {}, zone: null, done: 0, held: {}, paused: false, ...over }) as WorkOrder;
  it('orders: travel while the crew walks, work = done/work, paused/waiting frozen', () => {
    const memo: ProgressMemo = new Map();
    expect(orderProgress(o({ arrive: 200 }), 100, memo).state).toBe('travel');
    const p1 = orderProgress(o({ arrive: 200 }), 150, memo);
    expect(p1.permille).toBe(500);
    expect(orderProgress(o({ done: 250, crew: 40 }), 300, memo)).toMatchObject({ state: 'work', permille: 250 });
    expect(orderProgress(o({ done: 250, crew: 40, paused: true }), 400, memo)).toMatchObject({ state: 'wait', permille: 250 });
    expect(orderProgress(o({ done: 250, wait: 'depot' }), 500, memo)).toMatchObject({ state: 'wait', permille: 250 });
  });

  it('units: a moving leg only grows, analysis runs from its start to end tick, idle shows none', () => {
    const x = world();
    const memo: ProgressMemo = new Map();
    const u = teams(x)[0]!;
    expect(unitProgress(x.s.state, u, memo)).toBeNull();
    send(x, { type: 'explore', unitId: u.id });
    let last = -1;
    // One leg only: arrival starts the next one from zero.
    const goal = u.targetAngle;
    for (let i = 0; i < 120 && u.status === 'moving' && u.targetAngle === goal; i++) {
      const p = unitProgress(x.s.state, u, memo)!;
      expect(p.state).toBe('travel');
      expect(p.permille).toBeGreaterThanOrEqual(last);
      last = p.permille;
      x.s.tick();
    }
    u.status = 'idle';
    u.targetAngle = null;
    u.surveyEnd = x.s.state.tick + 100;
    const a = unitProgress(x.s.state, u, memo)!;
    expect(a.state).toBe('work');
    expect(a.permille).toBeGreaterThanOrEqual(0);
    expect(a.permille).toBeLessThan(1000);
  });
});
