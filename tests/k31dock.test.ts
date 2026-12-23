/** KOMPLEKS-3.1 A3 (KI-0070): a docked battery vehicle with a task gets a bounded, real share of a short grid. */
import { describe, expect, it } from 'vitest';
import { DOCK_SHARE_PERMILLE, gridHour, reconcileAll } from '../src/sim/economy';
import { colonyFlows } from '../src/sim/life';
import { DOCK_CHARGE_KW, dockService, spawnVehicle, template, VEHICLE_TECH, vehicleStats } from '../src/sim/vehicles';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { Session } from '../src/sim/session';
import type { Blueprint } from '../src/sim/types';
import { testConfig } from './helpers';

/** Controlled grid (not a natural game): one plant, no battery, far more refineries than it can feed. */
const world = () => {
  const s = Session.fromConfig(testConfig({ seed: 'k31-dock', species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const home = body.sectors.filter((q) => q.owner === st.id).sort((a, b) => b.population - a.population)[0]!;
  for (const q of body.sectors) if (q.owner === st.id) for (const b of ['solar', 'geothermal', 'battery'] as const) delete q.buildings[b];
  home.buildings.geothermal = 1;
  home.buildings.refinery = 9;
  home.buildings.pylon = 1;
  reconcileAll(s.state);
  col.charge = {};
  st.research!.done = [...new Set([...st.research!.done, VEHICLE_TECH, 'B_GEOLOGY'])].sort();
  const bp = { id: 990, rev: 1, name: 'b', cls: 'land', role: 'scout', style: 'mechanical', parts: template('land', 'scout', 'mechanical'), seed: 1 } as Blueprint;
  const stats = vehicleStats(bp.parts);
  const add = (task: 'refuel' | 'idle') => {
    const u = spawnVehicle(s.state, st.id, body, bp, home.index);
    u.vehicle!.fuel = 0;
    u.vehicle!.power = 0;
    u.vehicle!.task = task === 'refuel' ? { kind: 'refuel', dock: home.index } : { kind: 'idle' };
    if (task === 'refuel') u.vehicle!.resume = { kind: 'explore', survey: true };
    return u;
  };
  const hour = () => {
    const f = colonyFlows(s.state, st, col);
    const g = gridHour(s.state, body, st, col, s.state.tick, false, 1000, 1000);
    void f;
    return g.components[g.sectorComp.get(home.index)!]!;
  };
  return { s, st, col, body, home, stats, add, hour };
};

describe('K3.1-A3 dock charging share', () => {
  it('a short grid books at most the share, taken from the industry, and the hour stays balanced', () => {
    const w = world();
    const before = w.hour();
    expect(before.servedKw).toBeLessThan(before.demandKw);
    expect(before.dockKw).toBe(0);
    const u = w.add('refuel');
    const g = w.hour();
    expect(g.dockKw).toBeGreaterThan(0);
    expect(g.dockKw).toBeLessThanOrEqual(Math.min(DOCK_CHARGE_KW, Math.floor((g.genKw * DOCK_SHARE_PERMILLE) / 1000)));
    expect(g.genKw).toBe(before.genKw);
    expect(g.servedKw).toBeLessThanOrEqual(g.genKw);
    expect(g.satisfaction.refinery).toBeLessThan(before.satisfaction.refinery);
    const booked = g.dockKw;
    dockService(w.s.state, w.col, u, w.stats, g);
    expect(u.vehicle!.fuel + u.vehicle!.power).toBe(booked);
    expect(g.dockKw).toBe(0);
  });

  it('many vehicles share the same booked power; a parked one without a task takes nothing from the industry', () => {
    const w = world();
    const parked = w.add('idle');
    expect(w.hour().dockKw).toBe(0);
    const us = [w.add('refuel'), w.add('refuel'), w.add('refuel')];
    const g = w.hour();
    const booked = g.dockKw;
    expect(booked).toBeLessThanOrEqual(Math.floor((g.genKw * DOCK_SHARE_PERMILLE) / 1000));
    for (const u of [parked, ...us]) dockService(w.s.state, w.col, u, w.stats, g);
    expect(parked.vehicle!.fuel + parked.vehicle!.power).toBe(0);
    expect(us.reduce((a, u) => a + u.vehicle!.fuel + u.vehicle!.power, 0)).toBe(booked);
  });
});
