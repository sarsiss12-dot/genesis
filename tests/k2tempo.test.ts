/** KOMPLEKS-2 K2-0: central tempo (km per game hour), distance ledger, ETA and the v13 -> v14 speed migration. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { circumferenceKm, effectiveSpeed, etaTicks, lapDays, teamSpeed, turnsOf, vehicleSpeed } from '../src/sim/pace';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { AUX_LOW_KWH, moveVehicle, spawnVehicle, template, vehicleHour, vehicleStats } from '../src/sim/vehicles';
import { sectorCenter } from '../src/sim/coords';
import { unitEtaH } from '../src/sim/assign';
import { coreSector, CREW_KMH } from '../src/sim/economy';
import { GROUND_SPEED } from '../src/sim/constants';
import { testConfig } from './helpers';
import type { Blueprint, GameState, VehicleClass, VehicleStyle } from '../src/sim/types';

const EARTH = { radiusKm: 6371 };
const world = () => Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k2-tempo', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
const bp = (cls: VehicleClass, style: VehicleStyle = 'mechanical'): Blueprint => ({ id: 1, rev: 1, name: 't', cls, role: 'scout', style, parts: template(cls, 'scout', style), seed: 1, catalog: 1, schema: 3, tick: 0 });

describe('K2-0 tempo', () => {
  it('Earth-sized laps: foot 6-10 days at every mobility, land/sea/sub 3-6, air 1-2', () => {
    for (const m of [600, 1000, 1500]) {
      const d = lapDays(teamSpeed(EARTH, 'scout', m))!;
      expect(d).toBeGreaterThanOrEqual(6);
      expect(d).toBeLessThanOrEqual(10.1);
    }
    const lap = (cls: VehicleClass, style: VehicleStyle) => lapDays(vehicleSpeed(EARTH, cls, vehicleStats(template(cls, 'scout', style)).speedKmh))!;
    for (const style of ['mechanical', 'biological'] as const) {
      for (const cls of ['land', 'sea', 'sub'] as const) {
        expect(lap(cls, style)).toBeGreaterThanOrEqual(3);
        expect(lap(cls, style)).toBeLessThanOrEqual(5.6);
      }
      expect(lap('air', style)).toBeGreaterThanOrEqual(1);
      expect(lap('air', style)).toBeLessThanOrEqual(2);
    }
    // Vehicles are a real upgrade over walking; aircraft over both.
    expect(lap('land', 'biological')).toBeLessThan(lapDays(teamSpeed(EARTH, 'scout', 1000))!);
  });
  it('the way is physical: half the radius, half the lap; crews near home keep their own speed', () => {
    expect(lapDays(turnsOf({ radiusKm: 3185.5 }, 208))! * 2).toBeCloseTo(lapDays(turnsOf(EARTH, 208))!, 6);
    expect(CREW_KMH).toBe(600);
  });
  it('a new species world uses it, a classic world keeps the old angular speed', () => {
    const s = world();
    const u = s.state.units.find((x) => x.kind === 'scout')!;
    const body = s.state.bodies.find((b) => b.id === u.bodyId)!;
    expect(u.speed * 60 * circumferenceKm(body)).toBeGreaterThan(160);
    expect(u.speed * 60 * circumferenceKm(body)).toBeLessThan(275);
    const c = Session.fromConfig(testConfig());
    expect(c.state.units.filter((x) => x.kind === 'ground').every((x) => x.speed === GROUND_SPEED)).toBe(true);
  });

  it('fuel per km is exact whatever the tick length; a parked vehicle burns nothing', () => {
    const s = world();
    const st = s.state.states[0]!;
    const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    st.vehicles!.blueprints.push(bp('air'));
    const n = body.sectors.length;
    const home = coreSector(body, st.id);
    const u = spawnVehicle(s.state, st.id, body, bp('air'), home);
    const v = u.vehicle!;
    v.fuel = 3000;
    // Short enough that the way home never becomes a question.
    const far = Math.floor(n / 16);
    u.targetAngle = sectorCenter((home + far) % n, n);
    u.status = 'moving';
    const eta = etaTicks(u)!;
    let t = 0;
    for (; u.status === 'moving' && t < 10000; t++) moveVehicle(s.state, u, []);
    expect(u.status).toBe('idle');
    // Wear slows it by under two percent on the way.
    expect(Math.abs(t - eta)).toBeLessThanOrEqual(Math.ceil(eta * 0.03) + 1);
    const km = (circumferenceKm(body) * far) / n;
    expect(Math.abs(v.km - km)).toBeLessThanOrEqual(1);
    expect(Math.abs(3000 - v.fuel - (km * vehicleStats(v.look.parts).burn100) / 100)).toBeLessThanOrEqual(1);
    expect(v.condition).toBeLessThan(1000);
    const f = v.fuel;
    for (let k = 0; k < 500; k++) moveVehicle(s.state, u, []);
    expect(v.fuel).toBe(f);
    expect(effectiveSpeed(u)).toBeLessThan(u.speed);
  });

  it('an exploring vehicle whose sensors run low goes to a dock to charge instead of driving blind', () => {
    const s = world();
    const st = s.state.states[0]!;
    const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    st.vehicles!.blueprints.push(bp('air'));
    const u = spawnVehicle(s.state, st.id, body, bp('air'), Math.floor(body.sectors.length / 2));
    u.vehicle!.fuel = 3000;
    u.vehicle!.power = AUX_LOW_KWH;
    u.vehicle!.task = { kind: 'explore', survey: false };
    vehicleHour(s.state, st, []);
    expect(u.vehicle!.task.kind).toBe('refuel');
    expect(u.vehicle!.resume).toEqual({ kind: 'explore', survey: false });
    expect(unitEtaH(s.state, u)).toBeGreaterThan(0);
  });

  it('a real v13 save: the scout keeps its place and target, moves on at the new tempo and arrives', () => {
    const text = readFileSync(new URL('./fixtures/save-v13-t1-species.json', import.meta.url), 'utf8');
    const exp = JSON.parse(readFileSync(new URL('./fixtures/save-v13-t1-species.expected.json', import.meta.url), 'utf8')) as { scout: [number, number, number, number]; known: unknown; assayed: unknown; stock: unknown; orders: unknown[]; savedTick: number };
    const old = (JSON.parse(text) as { state: GameState }).state;
    const a = loadSave(text);
    expect([a.migratedFrom, a.state.schema, a.state.tick]).toEqual([13, 23, exp.savedTick]);
    const st = a.state.states[0]!;
    const u = a.state.units.find((x) => x.id === exp.scout[0])!;
    expect([u.angle, u.targetAngle, u.status]).toEqual([exp.scout[1], exp.scout[2], 'moving']);
    expect(u.speed).toBeLessThan(exp.scout[3]);
    expect([st.known, st.assayed, st.life!.colonies[0]!.stock]).toEqual([exp.known, exp.assayed, exp.stock]);
    expect(st.life!.colonies[0]!.orders.map((o) => [o.id, o.kind, o.building, o.sector, o.done])).toEqual(exp.orders);
    expect(a.state.bodies.map((b) => [b.relief, b.sectors.map((q) => [q.elevationM, q.form, q.surface, q.underground])])).toEqual(old.bodies.map((b) => [b.relief, b.sectors.map((q) => [q.elevationM, q.form, q.surface, q.underground])]));
    expect(validateState(a.state)).toEqual([]);
    const h = hashState(a.state);
    expect(hashState(loadSave(createSave(a.state, [])).state)).toBe(h);
    const run = (x: GameState) => {
      const s = new Session(x);
      for (let k = 0; k < 1440; k++) s.tick();
      return hashState(s.state);
    };
    expect(run(loadSave(text).state)).toBe(run(loadSave(text).state));
  });
});
