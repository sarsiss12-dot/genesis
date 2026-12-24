/** F6.3-CLOSE-02: dock supply ledgers (fuel/biomass/charge), stranded start, feeding diversion, AI replanning. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { sectorOf } from '../src/sim/coords';
import { docks, dockService, hungry, LIFE_HOURS_PER_T, rangeCheck, spawnVehicle, template, vehicleStats, VEHICLE_TECH } from '../src/sim/vehicles';
import { classWork } from '../src/sim/ai';
import type { Blueprint, Colony, Unit } from '../src/sim/types';
import { testConfig } from './helpers';
import { looseOf, setLoose, setOne } from './stock';

const world = (style: 'mechanical' | 'biological' = 'mechanical', seed = 'close02') => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000, vehicleStyle: style }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  st.research!.done = [...new Set([...st.research!.done, VEHICLE_TECH, 'B_GEOLOGY', 'B_PROPELLANT'])].sort();
  const parts = style === 'mechanical' ? { ...template('land', 'scout', 'mechanical'), power: 'm_engine' } : template('land', 'scout', 'biological');
  const bp = { id: 901, rev: 1, name: 'Gözcü', cls: 'land', role: 'scout', style, parts, seed: 1, catalog: 1, schema: 3, tick: 0 } as Blueprint;
  st.vehicles!.blueprints.push(bp);
  st.vehicles!.nextId = Math.max(st.vehicles!.nextId, bp.id + 1);
  const n = body.sectors.length;
  // A dock of the land class and an own land sector away from every dock.
  const dock = docks(body, st.id, 'land', body.sectors.find((q) => q.owner === st.id)!.index)[0]!.sector;
  return { s, st, col, body, bp, dock, n };
};
/** Total of a carrier the colony holds, in kg: whole tonnes in stock plus the loose buffer. */
const held = (col: Colony, k: string) => (col.stock[k as keyof Colony['stock']] ?? 0) * 1000 + (looseOf(col)[k] ?? 0);

describe('F6.3-CLOSE-02 dock ledgers', () => {
  it('fuel: partial top-ups open whole tonnes; two vehicles at one dock in the same hour share the opened tonne; nothing created or lost', () => {
    const x = world();
    const a = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, x.dock);
    const b = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, x.dock);
    const s = vehicleStats(x.bp.parts);
    expect(s.carrier).toBe('fuel');
    a.vehicle!.fuel = s.fuelCap - 171;
    b.vehicle!.fuel = s.fuelCap - 300;
    setOne(x.s.state, x.col, 'fuel', 3);
    const before = held(x.col, 'fuel') + a.vehicle!.fuel + b.vehicle!.fuel;
    dockService(x.s.state, x.col, a, s);
    expect(a.vehicle!.fuel).toBe(s.fuelCap);
    expect(x.col.stock.fuel).toBe(2);
    expect(looseOf(x.col).fuel).toBe(829);
    dockService(x.s.state, x.col, b, s);
    // The second vehicle takes from the opened tonne first: no second tonne opened.
    expect(b.vehicle!.fuel).toBe(s.fuelCap);
    expect(x.col.stock.fuel).toBe(2);
    expect(looseOf(x.col).fuel).toBe(529);
    expect(held(x.col, 'fuel') + a.vehicle!.fuel + b.vehicle!.fuel).toBe(before);
  });

  it('fuel: an empty stock gives nothing (no free top-up), the stock never goes negative', () => {
    const x = world();
    const a = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, x.dock);
    const s = vehicleStats(x.bp.parts);
    a.vehicle!.fuel = 100;
    setOne(x.s.state, x.col, 'fuel', 0);
    setLoose(x.col, {});
    dockService(x.s.state, x.col, a, s);
    expect(a.vehicle!.fuel).toBe(100);
    expect(x.col.stock.fuel ?? 0).toBe(0);
    expect(looseOf(x.col)).toEqual({});
  });

  it('battery: no grid surplus and no stored charge (night / outage) charges nothing', () => {
    const x = world();
    const bp = { ...x.bp, id: 902, parts: template('land', 'scout', 'mechanical') } as Blueprint;
    x.st.vehicles!.blueprints.push(bp);
    const u = spawnVehicle(x.s.state, x.st.id, x.body, bp, x.dock);
    const s = vehicleStats(bp.parts);
    expect(s.carrier).toBe('battery');
    for (const k of Object.keys(x.col.charge ?? {})) x.col.charge![k] = 0;
    dockService(x.s.state, x.col, u, s, undefined);
    expect(u.vehicle!.fuel).toBe(0);
  });

  it('organic feed: one tonne of biomass per 100 life-hours, from the stock only; propulsion biomass is a separate tank', () => {
    const x = world('biological');
    const u = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, x.dock);
    const s = vehicleStats(x.bp.parts);
    expect(s.lifeCap).toBeGreaterThan(LIFE_HOURS_PER_T);
    expect(s.carrier).toBe('biomass');
    u.vehicle!.fuel = s.fuelCap;
    u.vehicle!.life = s.lifeCap - LIFE_HOURS_PER_T - 5;
    setOne(x.s.state, x.col, 'biomass', 4);
    setLoose(x.col, {});
    dockService(x.s.state, x.col, u, s);
    expect(u.vehicle!.life).toBe(s.lifeCap - 5);
    expect(x.col.stock.biomass).toBe(3);
    expect(u.vehicle!.fuel).toBe(s.fuelCap);
    // Empty stock: no feed.
    u.vehicle!.life = 0;
    setOne(x.s.state, x.col, 'biomass', 0);
    dockService(x.s.state, x.col, u, s);
    expect(u.vehicle!.life).toBe(0);
  });
});

describe('F6.3-CLOSE-02 stranded start and feeding', () => {
  it('a new vehicle away from its class dock with an empty tank is not left idle: it calls the depot rescue, pays from stock and reaches the dock', () => {
    const x = world();
    // An own land sector next to the dock (a facility one sector off the dock).
    const off = [1, -1].map((d) => (x.dock + d + x.n) % x.n).find((i) => x.body.sectors[i]!.owner === x.st.id && docks(x.body, x.st.id, 'land', i)[0]?.sector !== i);
    if (off === undefined) return; // no such sector on this seed
    const u = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, off);
    setOne(x.s.state, x.col, 'fuel', 5);
    const before = held(x.col, 'fuel');
    for (let h = 0; h < 48 && sectorOf(u.angle, x.n) !== x.dock; h++) for (let m = 0; m < 60; m++) x.s.tick();
    expect(sectorOf(u.angle, x.n)).toBe(x.dock);
    expect(u.vehicle!.km).toBeGreaterThan(0);
    expect(held(x.col, 'fuel')).toBeLessThan(before);
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('an organic vehicle low on life reserve heads to a dock to feed instead of starving in place', () => {
    const x = world('biological');
    const off = [2, -2, 1, -1].map((d) => (x.dock + d + x.n) % x.n).find((i) => docks(x.body, x.st.id, 'land', i)[0]?.sector !== i && x.body.sectors[i]!.elevationM >= x.body.seaLevelM);
    if (off === undefined) return;
    const u = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, off);
    const s = vehicleStats(x.bp.parts);
    u.vehicle!.fuel = s.fuelCap;
    u.vehicle!.life = Math.floor(s.lifeCap / 4) - 1;
    expect(hungry(u.vehicle!, s)).toBe(true);
    setOne(x.s.state, x.col, 'biomass', 10);
    for (let m = 0; m < 60; m++) x.s.tick();
    expect(u.vehicle!.task.kind).toBe('refuel');
    for (let h = 0; h < 72 && u.vehicle!.life < s.lifeCap / 2; h++) for (let m = 0; m < 60; m++) x.s.tick();
    expect(u.vehicle!.life).toBeGreaterThan(s.lifeCap / 2);
    expect(x.col.stock.biomass).toBeLessThan(10);
  });

  it('save in the middle of a refuel trip with an opened tonne: load continues to the same hash', () => {
    const x = world();
    const off = [3, -3, 2, -2].map((d) => (x.dock + d + x.n) % x.n).find((i) => x.body.sectors[i]!.elevationM >= x.body.seaLevelM);
    if (off === undefined) return;
    const u: Unit = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, off);
    const s = vehicleStats(x.bp.parts);
    u.vehicle!.fuel = s.fuelCap;
    setOne(x.s.state, x.col, 'fuel', 4);
    setLoose(x.col, { fuel: 300 });
    x.s.submit({ issuer: x.st.id, cmd: { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'move', sector: x.dock } });
    for (let m = 0; m < 90; m++) x.s.tick();
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    expect(validateState(back.state)).toEqual([]);
    const y = new Session(back.state, back.log);
    for (let m = 0; m < 1440; m++) {
      x.s.tick();
      y.tick();
    }
    expect(hashState(y.state)).toBe(hashState(x.s.state));
  });
});

describe('F6.3-CLOSE-02 AI replanning (natural play, bench seed, no edits)', () => {
  it('M7 boron-ammonia 50k biological: a scout of a class with work left drives, refuels and assays within 30 days', () => {
    const coast = { ...structuredClone(DEFAULT_SPECIES), name: 'Kıyı', biochem: 'boron' as const, solvent: 'ammonia' as const, habitat: 'amphibious' as const, metabolism: 'heterotroph' as const, diet: 'carnivore' as const, anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'f40-s', species: coast, demoAssets: false, homeworld: 'fitted', startPopulation: 50000, vehicleStyle: 'biological' });
    const st = s.state.states[0]!;
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const assay0 = st.assayed?.[String(body.id)]?.length ?? 0;
    s.run(1440 * 30);
    const vs = s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id);
    expect(vs.length).toBeGreaterThan(0);
    expect(Math.max(...vs.map((u) => u.vehicle!.km))).toBeGreaterThan(1000);
    expect(vs.reduce((a, u) => a + (u.vehicle!.log?.trips ?? 0), 0)).toBeGreaterThan(0);
    expect(st.assayed![String(body.id)]!.length).toBeGreaterThan(assay0);
    // No vehicle starved to a wreck while biomass sat in the stock.
    for (const u of vs) expect(u.vehicle!.condition).toBeGreaterThan(500);
    // Every idle scout states why (no silent idling).
    for (const u of vs) if (u.vehicle!.task.kind === 'idle' && u.status === 'idle') expect(u.vehicle!.why ?? u.vehicle!.warn ?? '').not.toBe('');
    expect(classWork(s.state, st, body, vs[0]!.vehicle!.look.cls, 'biological')).toBeTypeOf('boolean');
    expect(validateState(s.state)).toEqual([]);
  }, 60000);
});

describe('F6.3-CLOSE-06 direct move beyond the range', () => {
  it('a docked vehicle with a full tank stops with the reason instead of alternating move/refuel; a reachable move departs', () => {
    const x = world('mechanical', 'c4c');
    const u = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, x.dock);
    const s = vehicleStats(x.bp.parts);
    u.vehicle!.fuel = s.fuelCap;
    setOne(x.s.state, x.col, 'fuel', 20);
    // A sector the land class can drive to but the tank cannot make the round trip to.
    const far = [...Array(x.n).keys()].find((i) => {
      const c = rangeCheck(x.s.state, u, i);
      return !c.ok && !c.reason?.startsWith('rota yok') && c.need > 0;
    });
    expect(far).toBeDefined();
    x.s.submit({ issuer: x.st.id, cmd: { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'move', sector: far! } });
    x.s.tick();
    expect(u.vehicle!.task.kind).toBe('move');
    const kinds = new Set<string>();
    for (let k = 0; k < 4 * 60; k++) {
      x.s.tick();
      kinds.add(u.vehicle!.task.kind);
    }
    expect(u.status).not.toBe('moving');
    expect(u.vehicle!.task.kind).toBe('idle');
    expect(kinds.has('refuel')).toBe(false);
    expect(u.vehicle!.warn ?? '').toMatch(/menzil/);
    const near = [...Array(x.n).keys()].find((i) => i !== x.dock && rangeCheck(x.s.state, u, i).ok);
    expect(near).toBeDefined();
    x.s.submit({ issuer: x.st.id, cmd: { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'move', sector: near! } });
    for (let k = 0; k < 61 && u.status !== 'moving'; k++) x.s.tick();
    expect(u.status).toBe('moving');
  });
});
