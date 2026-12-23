/** F6.3-CLOSE-04: tile-task refusals, research graph two-finger pan, activity (completed hour vs plan). */
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateCommand, type Command } from '../src/sim/commands';
import { assignCandidates } from '../src/sim/assign';
import { sectorOf } from '../src/sim/coords';
import { isAssayed, lastStep, planHour, type EconomyPlan } from '../src/sim/economy';
import { colonyFlows } from '../src/sim/life';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { classPass, route, spawnVehicle, template, vehicleStats, VEHICLE_TECH } from '../src/sim/vehicles';
import { computeActivity, figures } from '../src/app/activity';
import { pinchScroll, pinchZoom } from '../src/app/researchPanel';
import type { Blueprint } from '../src/sim/types';
import { testConfig } from './helpers';

const world = (seed = 'close04') => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  st.research!.done = [...new Set([...st.research!.done, VEHICLE_TECH, 'B_GEOLOGY', 'B_PROPELLANT'])].sort();
  const mk = (id: number, cls: 'land' | 'sea', sampler: boolean) => {
    const parts = { ...template(cls, 'scout', 'mechanical'), power: 'm_engine' };
    if (!sampler) delete (parts as Record<string, unknown>).sensor;
    const bp = { id, rev: 1, name: `B${id}`, cls, role: 'scout', style: 'mechanical', parts, seed: 1, catalog: 1, schema: 2, tick: 0 } as Blueprint;
    st.vehicles!.blueprints.push(bp);
    st.vehicles!.nextId = Math.max(st.vehicles!.nextId, id + 1);
    return bp;
  };
  const land = mk(901, 'land', true);
  const home = body.sectors.filter((q) => q.owner === st.id && q.elevationM >= body.seaLevelM).sort((a, b) => b.population - a.population)[0]!;
  // Only vehicles are candidates (the start scout is sent away for these checks).
  for (const u of s.state.units) if (u.owner === st.id && u.kind === 'scout') u.explore = true;
  return { s, st, col, body, land, mk, home, n: body.sectors.length };
};
type W = ReturnType<typeof world>;
const env = (x: W, cmd: Command) => ({ issuer: x.st.id, cmd });
/** The nearest tile (either way round) the given vehicle is offered for, for `task`; null: none. */
const reach = (x: W, id: number, task: 'explore' | 'survey', minRing = 1) => {
  const u = x.s.state.units.find((q) => q.id === id)!;
  const here = sectorOf(u.angle, x.n);
  for (let j = minRing; j < x.n / 2; j++)
    for (const i of [(here + j) % x.n, (here - j + x.n) % x.n])
      if (assignCandidates(x.s.state, x.st.id, x.body.id, i, task).candidates.some((c) => c.unitId === id)) return i;
  return null;
};

describe('F6.3-CLOSE-04 tile task refusals (each case on its own)', () => {
  it('unauthorised: the host, and another state naming our vehicle, are refused', () => {
    const x = world();
    const v = spawnVehicle(x.s.state, x.st.id, x.body, x.land, x.home.index);
    v.vehicle!.fuel = vehicleStats(x.land.parts).fuelCap;
    const t = reach(x, v.id, 'explore')!;
    expect(t).not.toBeNull();
    expect(validateCommand(x.s.state, { issuer: 'host', cmd: { type: 'assign', bodyId: x.body.id, sector: t, task: 'explore', unitId: v.id } }).ok).toBe(false);
    const other = x.s.state.states.find((q) => q.id !== x.st.id)!;
    const r = validateCommand(x.s.state, { issuer: other.id, cmd: { type: 'assign', bodyId: x.body.id, sector: t, task: 'explore', unitId: v.id } });
    expect(r.ok).toBe(false);
  });

  it('busy: a vehicle already on a task is not a candidate and cannot be named', () => {
    const x = world();
    const v = spawnVehicle(x.s.state, x.st.id, x.body, x.land, x.home.index);
    v.vehicle!.fuel = vehicleStats(x.land.parts).fuelCap;
    const t = reach(x, v.id, 'explore')!;
    expect(t).not.toBeNull();
    v.vehicle!.task = { kind: 'move', sector: (t + 1) % x.n };
    const r = assignCandidates(x.s.state, x.st.id, x.body.id, t, 'explore');
    expect(r.candidates.some((c) => c.unitId === v.id)).toBe(false);
    expect(r.skipped.join(' ')).toMatch(new RegExp(`araç ${v.id}: görevde`));
    const c = validateCommand(x.s.state, env(x, { type: 'assign', bodyId: x.body.id, sector: t, task: 'explore', unitId: v.id }));
    expect(c.ok).toBe(false);
  });

  it('duplicate: a tile already assigned is refused for a second unit (no two units to one target)', () => {
    const x = world();
    const a = spawnVehicle(x.s.state, x.st.id, x.body, x.land, x.home.index);
    const b = spawnVehicle(x.s.state, x.st.id, x.body, x.land, x.home.index);
    a.vehicle!.fuel = b.vehicle!.fuel = vehicleStats(x.land.parts).fuelCap;
    const task = reach(x, a.id, 'survey') !== null ? 'survey' : 'explore';
    const t = reach(x, a.id, task)!;
    expect(t).not.toBeNull();
    expect(assignCandidates(x.s.state, x.st.id, x.body.id, t, task).candidates.some((c) => c.unitId === b.id)).toBe(true);
    expect(x.s.submit(env(x, { type: 'assign', bodyId: x.body.id, sector: t, task, unitId: a.id }))).toEqual({ ok: true });
    x.s.tick();
    const again = validateCommand(x.s.state, env(x, { type: 'assign', bodyId: x.body.id, sector: t, task, unitId: b.id }));
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.reason).toMatch(/zaten birim/);
  });

  it('incompatible: no sampler for an analysis, and no route for the class, are named', () => {
    const x = world();
    const bare = x.mk(902, 'land', false);
    const v = spawnVehicle(x.s.state, x.st.id, x.body, bare, x.home.index);
    v.vehicle!.fuel = vehicleStats(bare.parts).fuelCap;
    v.vehicle!.fuel = vehicleStats(bare.parts).fuelCap;
    const t = reach(x, v.id, 'explore')!;
    expect(t).not.toBeNull();
    expect(vehicleStats(bare.parts).sampler).toBe(false);
    {
      // A known tile not analysed yet on a land route (range is checked after the sampler).
      const here = sectorOf(v.angle, x.n);
      const open = x.body.sectors.find((q) => (x.st.known?.[String(x.body.id)] ?? []).includes(q.index) && !isAssayed(x.st, x.body.id, q.index) && route(x.n, here, q.index, classPass(x.body, 'land')));
      expect(open).toBeDefined();
      const r = assignCandidates(x.s.state, x.st.id, x.body.id, open!.index, 'survey');
      expect(r.candidates.some((c) => c.unitId === v.id)).toBe(false);
      expect(r.skipped.join(' ')).toMatch(/numune sondası yok/);
    }
    // A land vehicle and a tile no land route reaches (open sea between), if this world has one.
    const sea = x.body.sectors.find((q) => !route(x.n, sectorOf(v.angle, x.n), q.index, classPass(x.body, 'land')));
    if (sea) {
      const r = assignCandidates(x.s.state, x.st.id, x.body.id, sea.index, 'explore');
      expect(r.candidates.some((c) => c.unitId === v.id)).toBe(false);
      expect(r.skipped.join(' ')).toMatch(/ortam uyumsuz/);
    }
  });

  it('insufficient range: an empty tank is skipped with the range reason; refuelled, the same vehicle is offered', () => {
    const x = world();
    const v = spawnVehicle(x.s.state, x.st.id, x.body, x.land, x.home.index);
    v.vehicle!.fuel = vehicleStats(x.land.parts).fuelCap;
    const t = reach(x, v.id, 'explore')!;
    expect(t).not.toBeNull();
    v.vehicle!.fuel = 0;
    const r = assignCandidates(x.s.state, x.st.id, x.body.id, t, 'explore');
    expect(r.candidates.some((c) => c.unitId === v.id)).toBe(false);
    expect(r.reason ?? '').toMatch(/uygun birim yok/);
    v.vehicle!.fuel = vehicleStats(x.land.parts).fuelCap;
    expect(assignCandidates(x.s.state, x.st.id, x.body.id, t, 'explore').candidates.some((c) => c.unitId === v.id)).toBe(true);
  });
});

describe('F6.3-CLOSE-04 research graph two-finger gesture', () => {
  it('moving the midpoint pans: x and y offsets follow the fingers at the same zoom', () => {
    const z = 1000;
    const start = { left: 300, top: 120 };
    const m0 = { x: 200, y: 100 };
    const ux = ((start.left + m0.x) * 1000) / z;
    const uy = ((start.top + m0.y) * 1000) / z;
    const moved = pinchScroll(ux, uy, z, m0.x + 40, m0.y - 25);
    expect(moved.left).toBe(start.left - 40);
    expect(moved.top).toBe(start.top + 25);
  });

  it('pinch 1000→1600 keeps the graph point under the fingers (zoom anchored), clamped to the zoom range', () => {
    expect(pinchZoom(1000, 100, 160)).toBe(1600);
    expect(pinchZoom(1000, 100, 400)).toBe(1600);
    expect(pinchZoom(1000, 100, 10)).toBe(500);
    const m = { x: 180, y: 90 };
    const ux = ((400 + m.x) * 1000) / 1000;
    const uy = ((50 + m.y) * 1000) / 1000;
    const p = pinchScroll(ux, uy, 1600, m.x, m.y);
    // The same graph point (ux, uy) is under the midpoint at 1.6x.
    expect(((p.left + m.x) * 1000) / 1600).toBeCloseTo(ux, 6);
    expect(((p.top + m.y) * 1000) / 1600).toBeCloseTo(uy, 6);
  });
});

describe('F6.3-CLOSE-04 activity: completed hour vs plan', () => {
  it('after an hour the figures are the applied hour (numbers equal the applied plan), labelled done', () => {
    const x = world();
    x.s.run(180);
    const ls = lastStep(x.col)!;
    expect(ls).toBeDefined();
    const items = computeActivity(x.s.state, x.st.id, x.body.id, () => true).filter((i) => i.own);
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) expect(it.basis).toBe('done');
    for (const mp of ls.plan.mines) {
      const it = items.find((i) => i.sector === mp.sector)!;
      if (mp.amount > 0 && mp.res) expect(it.parts.join(' ')).toContain(`+${mp.amount} t/sa`);
    }
  });

  it('only the plan exists (a freshly loaded game): figures are labelled plan/estimate', () => {
    const x = world();
    x.s.run(120);
    const back = loadSave(createSave(x.s.state, x.s.log));
    const st = back.state.states[0]!;
    const items = computeActivity(back.state, st.id, x.body.id, () => true).filter((i) => i.own);
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) expect(it.basis).toBe('plan');
  });

  it('short energy never shows full production: consumers draw less, labs read partial or unpowered', () => {
    const x = world();
    x.s.run(120);
    const f = colonyFlows(x.s.state, x.st, x.col);
    const plan = planHour(x.s.state, x.st, x.col, f, x.s.state.tick, false);
    const sec = x.body.sectors.find((q) => q.owner === x.st.id && plan.grid.sectorComp.has(q.index))!;
    expect(sec).toBeDefined();
    sec.buildings.biolab = (sec.buildings.biolab ?? 0) + 1;
    const ci = plan.grid.sectorComp.get(sec.index)!;
    const at = (sat: number): EconomyPlan => ({ ...plan, grid: { ...plan.grid, components: plan.grid.components.map((c, i) => (i === ci ? { ...c, satisfaction: { ...c.satisfaction, lab: sat } } : c)) } });
    const full = figures(x.s.state, x.body, sec, at(1000), f.powerStaff).parts.join(' | ');
    const half = figures(x.s.state, x.body, sec, at(400), f.powerStaff);
    const none = figures(x.s.state, x.body, sec, at(0), f.powerStaff);
    expect(full).toMatch(/: çalışıyor/);
    expect(half.parts.join(' | ')).toMatch(/kısmi \(%40 enerji\)/);
    expect(half.state).not.toBe('idle');
    expect(none.parts.join(' | ')).toMatch(/enerjisiz/);
    const kw = (s: string) => Number(/−(\d+) kW/.exec(s)?.[1] ?? 0);
    expect(kw(half.parts.join(' '))).toBeLessThan(kw(full));
  });

  it('no fog leak: another state sees names only (no figures, no plan), and nothing out of sight', () => {
    const x = world();
    x.s.run(120);
    const other = x.s.state.states.find((q) => q.id !== x.st.id)!;
    const seen = computeActivity(x.s.state, other.id, x.body.id, () => true).filter((i) => x.body.sectors[i.sector]!.owner === x.st.id);
    expect(seen.length).toBeGreaterThan(0);
    for (const it of seen) {
      expect(it.parts).toEqual([]);
      expect(it.plan).toEqual([]);
      expect(it.basis).toBe('none');
    }
    expect(computeActivity(x.s.state, other.id, x.body.id, () => false).filter((i) => x.body.sectors[i.sector]!.owner === x.st.id)).toEqual([]);
  });
});
