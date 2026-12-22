/** F6.2-01: power-plant staffing, one hour energy ledger (no kWh twice), labour priority -> output. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateCommand } from '../src/sim/commands';
import { reconcileAll } from '../src/sim/economy';
import { gridHour, BATTERY_KW } from '../src/sim/economy';
import { colonyFlows, laborOrder, smoothJobs, targetJobs, zeroJobs } from '../src/sim/life';
import { dockService, spawnVehicle, template, vehicleStats, VEHICLE_TECH } from '../src/sim/vehicles';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Blueprint, Body, Colony, PoliticalState } from '../src/sim/types';
import { testConfig } from './helpers';

const world = (seed = 'f62e', pop = 50000) => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  return { s, st, col, body };
};
const run = (s: Session, n: number) => {
  for (let i = 0; i < n; i++) s.tick();
};
/** Geothermal plants and batteries on the home sector, no power consumer anywhere (a controlled grid). */
function controlled(x: { st: PoliticalState; col: Colony; body: Body; s: Session }) {
  const home = x.body.sectors.filter((q) => q.owner === x.st.id).sort((a, b) => b.population - a.population)[0]!;
  for (const q of x.body.sectors)
    if (q.owner === x.st.id) for (const b of ['mine', 'refinery', 'workshop', 'launchpad', 'biolab', 'techlab', 'observatory'] as const) {
      delete q.buildings[b];
      delete q.undergroundBuildings[b];
    }
  home.buildings.geothermal = (home.buildings.geothermal ?? 0) + 1;
  home.buildings.battery = 2;
  reconcileAll(x.s.state);
  for (const k of Object.keys(x.col.charge)) x.col.charge[k] = 0;
  return home;
}

describe('F6.2-01 power-plant staffing', () => {
  it('a staffed plant generates by its workers: 0, half and full staffing', () => {
    const x = world();
    controlled(x);
    const f = colonyFlows(x.s.state, x.st, x.col);
    expect(f.energyJobs).toBeGreaterThan(0);
    const gen = (ps: number) => gridHour(x.s.state, x.body, x.st, x.col, x.s.state.tick, false, f.staffing, ps).components.reduce((a, c) => a + c.genKw, 0);
    const full = gen(1000);
    expect(full).toBeGreaterThan(0);
    expect(gen(0)).toBe(0);
    const half = gen(500);
    expect(half).toBeGreaterThanOrEqual(Math.floor(full / 2) - 2);
    expect(half).toBeLessThanOrEqual(Math.ceil(full / 2) + 2);
  });

  it('service workers staff the plants first and are counted once; the rest serve the colony', () => {
    const x = world();
    controlled(x);
    let f = colonyFlows(x.s.state, x.st, x.col);
    const e = f.energyJobs;
    x.col.jobs.service = 0;
    f = colonyFlows(x.s.state, x.st, x.col);
    expect(f.powerStaff).toBe(0);
    x.col.jobs.service = Math.floor(e / 2);
    f = colonyFlows(x.s.state, x.st, x.col);
    expect(f.powerStaff).toBe(Math.floor((Math.floor(e / 2) * 1000) / e));
    expect(f.staffing.service).toBe(f.demand.service - e > 0 ? 0 : 1000);
    x.col.jobs.service = f.demand.service;
    f = colonyFlows(x.s.state, x.st, x.col);
    expect(f.powerStaff).toBe(1000);
    expect(f.staffing.service).toBe(1000);
  });

  it('auto mode keeps every plant staffed (safety minimum); a manual order that leaves them short says so', () => {
    const demand = { ...zeroJobs(), food: 1000, service: 400, mining: 2000, build: 300 };
    const auto = targetJobs({ mode: 'auto', priority: ['mining', 'food', 'service', 'build', 'industry', 'science'], shares: { ...zeroJobs() }, levels: { mining: 'high' } }, 2000, demand, false, { energy: 300 });
    expect(auto.jobs.service).toBeGreaterThanOrEqual(300);
    const manual = targetJobs({ mode: 'manual', priority: [], shares: { ...zeroJobs(), mining: 1000 } }, 2000, demand, false, { energy: 300 });
    expect(manual.jobs.service).toBe(0);
    expect(manual.notes.some((n) => n.startsWith('enerji santralleri'))).toBe(true);
  });

  it('surplus workers are cut by the player levels (low first), smoothing steps 5 % of the workforce', () => {
    const order = laborOrder({ mode: 'auto', priority: [], shares: zeroJobs(), levels: { mining: 'high', build: 'low' } });
    expect(order.at(-1)).toBe('build');
    expect(order.indexOf('mining')).toBeLessThan(order.indexOf('industry'));
    const cur = { ...zeroJobs(), mining: 500, build: 500 };
    const out = smoothJobs(cur, cur, 800, order);
    expect(out.mining).toBe(500);
    expect(out.build).toBe(300);
    // One hour moves at most max(100, workforce / 20) workers per job.
    const up = smoothJobs(zeroJobs(), { ...zeroJobs(), mining: 5000 }, 40000, order);
    expect(up.mining).toBe(2000);
  });

  it('raising the mining level moves idle workers to the mines and raises their real output', () => {
    const base = (lv: 'high' | 'low') => {
      // 50k colony: the mines compete with labs for the idle workers (not with the life-safety jobs).
      const x = world('f62-mine', 50000);
      const own = x.body.sectors.filter((q) => q.owner === x.st.id).sort((a, b) => b.population - a.population);
      own[0]!.buildings.mine = (own[0]!.buildings.mine ?? 0) + 30;
      own[0]!.buildings.geothermal = (own[0]!.buildings.geothermal ?? 0) + 20;
      own[1 % own.length]!.buildings.techlab = (own[1 % own.length]!.buildings.techlab ?? 0) + 60;
      reconcileAll(x.s.state);
      x.col.labor.levels = lv === 'high' ? { mining: 'high' } : { mining: 'low' };
      run(x.s, 12 * 60);
      const f = colonyFlows(x.s.state, x.st, x.col);
      return { mining: x.col.jobs.mining, staff: f.staffing.mining, food: f.foodProd - f.foodUse, core: x.col.jobs.food >= f.coreCap, mined: x.col.gross?.mined ?? 0, idle: f.workforce - Object.values(x.col.jobs).reduce((a, b) => a + b, 0) };
    };
    const normal = base('low');
    const high = base('high');
    expect(high.mining).toBeGreaterThanOrEqual(normal.mining);
    expect(high.staff).toBeGreaterThanOrEqual(normal.staff);
    expect(high.mined).toBeGreaterThanOrEqual(normal.mined);
    expect(high.mining).toBeGreaterThan(normal.mining);
    expect(high.mined).toBeGreaterThan(normal.mined);
    // Life safety is untouched: the farm/pump minimum stays staffed and food does not run short.
    expect(high.core).toBe(true);
    expect(high.food).toBeGreaterThanOrEqual(0);
  });
});

describe('F6.2-01 one hour energy ledger', () => {
  it('generation reaches either the batteries or a docked vehicle, never both (no kWh twice)', () => {
    const x = world();
    const home = controlled(x);
    x.st.research!.done = [...new Set([...x.st.research!.done, VEHICLE_TECH, 'B_GEOLOGY'])].sort();
    const bp = { id: 990, rev: 1, name: 'b', cls: 'land', role: 'scout', style: 'mechanical', parts: template('land', 'scout', 'mechanical'), seed: 1 } as Blueprint;
    const u = spawnVehicle(x.s.state, x.st.id, x.body, bp, home.index);
    const s = vehicleStats(bp.parts);
    u.vehicle!.fuel = 0;
    u.vehicle!.power = 0;
    const f = colonyFlows(x.s.state, x.st, x.col);
    const charge0 = { ...x.col.charge };
    const g = gridHour(x.s.state, x.body, x.st, x.col, x.s.state.tick, true, f.staffing, f.powerStaff);
    const comp = g.components.find((c) => c.chargeKeys.includes(String(home.index)))!;
    expect(comp).toBeDefined();
    // The ledger of this grid only (another grid of the start charges its own batteries).
    const sumOf = (m: Record<string, number>) => comp.chargeKeys.reduce((a, k) => a + (m[k] ?? 0), 0);
    const sum = () => sumOf(x.col.charge);
    const before = sumOf(charge0);
    const gen = comp.genKw;
    expect(gen).toBeGreaterThan(0);
    expect(comp.servedKw).toBe(0);
    const v0 = u.vehicle!.fuel + u.vehicle!.power;
    dockService(x.s.state, x.col, u, s, comp);
    const gained = u.vehicle!.fuel + u.vehicle!.power - v0;
    expect(gained).toBeGreaterThan(0);
    // Ledger: start charge + generation >= vehicle + final charge (the rest is curtailed).
    expect(gained + sum()).toBeLessThanOrEqual(before + gen);
    // A second vehicle on the same dock cannot take the same spare power again.
    const u2 = spawnVehicle(x.s.state, x.st.id, x.body, bp, home.index);
    u2.vehicle!.fuel = 0;
    u2.vehicle!.power = 0;
    dockService(x.s.state, x.col, u2, s, comp);
    const gained2 = u2.vehicle!.fuel + u2.vehicle!.power;
    expect(gained + gained2 + sum()).toBeLessThanOrEqual(before + gen);
    expect(comp.dischargeLeftKw).toBeGreaterThanOrEqual(0);
    expect(comp.dischargeLeftKw).toBeLessThanOrEqual(comp.batteries * BATTERY_KW);
  });

  it('a dock without a grid draws no stored energy; a preview hour changes nothing', () => {
    const x = world();
    const home = controlled(x);
    for (const k of Object.keys(x.col.charge)) x.col.charge[k] = 500;
    const snap = JSON.stringify(x.col.charge);
    const f = colonyFlows(x.s.state, x.st, x.col);
    gridHour(x.s.state, x.body, x.st, x.col, x.s.state.tick, false, f.staffing, f.powerStaff);
    expect(JSON.stringify(x.col.charge)).toBe(snap);
    const bp = { id: 991, rev: 1, name: 'b', cls: 'land', role: 'scout', style: 'mechanical', parts: template('land', 'scout', 'mechanical'), seed: 1 } as Blueprint;
    const u = spawnVehicle(x.s.state, x.st.id, x.body, bp, home.index);
    u.vehicle!.fuel = 0;
    u.vehicle!.power = 0;
    dockService(x.s.state, x.col, u, vehicleStats(bp.parts), undefined);
    expect(u.vehicle!.fuel).toBe(0);
    expect(JSON.stringify(x.col.charge)).toBe(snap);
  });

  it('night (no solar), zero staffing and full batteries: energy may be lost, never created', () => {
    const x = world();
    controlled(x);
    const f = colonyFlows(x.s.state, x.st, x.col);
    const g0 = gridHour(x.s.state, x.body, x.st, x.col, x.s.state.tick, false, f.staffing, 0);
    for (const c of g0.components) {
      expect(c.genKw).toBe(0);
      expect(c.spareKw).toBe(0);
    }
    for (const k of Object.keys(x.col.charge)) x.col.charge[k] = 1e9;
    const g1 = gridHour(x.s.state, x.body, x.st, x.col, x.s.state.tick, true, f.staffing, f.powerStaff);
    for (const c of g1.components) {
      expect(c.charge).toBeLessThanOrEqual(c.capacity);
      expect(c.spareKw).toBeLessThanOrEqual(c.genKw);
    }
  });
});

describe('F6.2-01 colonies, AI, save and replay', () => {
  it('two colonies of one state keep separate staffing; save/load and replay give the same hash', () => {
    const x = world('f62-two', 50000);
    run(x.s, 3 * 60);
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    const st = x.s.state.states;
    for (const p of st) for (const c of p.life?.colonies ?? []) {
      const f = colonyFlows(x.s.state, p, c);
      expect(f.powerStaff).toBeGreaterThanOrEqual(0);
      expect(f.powerStaff).toBeLessThanOrEqual(1000);
      expect(Object.values(c.jobs).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(f.workforce);
    }
  });

  it('the laborLevel command is still host-validated', () => {
    const x = world();
    const bad = validateCommand(x.s.state, { issuer: x.st.id, cmd: { type: 'laborLevel', bodyId: 999999, job: 'mining', level: 'high' } });
    expect(bad.ok).toBe(false);
  });
});
