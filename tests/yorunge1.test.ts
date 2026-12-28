import { describe, expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { Session } from '../src/sim/session';
import { bodyGm } from '../src/sim/physics';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { cosTurns, sinTurns, TAU, turnDiff, wrapTurns } from '../src/sim/dmath';
import { bodyEphemerides, bodyPositions, eccentricAnomaly, orbitalApsides, orbitAngleAt, rotationAt } from '../src/sim/orbit';
import { availableDeltaV, flightOrbit, flightStatus, scheduleBurn, stepFlight, type FlightEnvironment, type Spaceflight } from '../src/sim/spaceflight';
import { createWorld, keplerPeriod } from '../src/sim/worldgen';
import { testConfig } from './helpers';

describe('YOR1-01 body ephemerides', () => {
  it.each([1, 2, 3] as const)('preserves legacy circular positions bit for bit with %i stars', (starCount) => {
    const { bodies } = createWorld(testConfig({ starCount, maxMoonsPerPlanet: 3 }));
    for (const t of [0, 60, 1_800_000.5, 5e8]) {
      const newPositions = bodyPositions(bodies, t);
      const oldPositions = new Map<number, { x: number; y: number }>();
      for (const b of bodies) {
        const orbit = b.orbit;
        const parent = orbit?.parentId == null ? { x: 0, y: 0 } : oldPositions.get(orbit.parentId)!;
        const angle = orbit ? wrapTurns(orbit.phase0 + t / orbit.periodS) : 0;
        const r = orbit?.radiusKm ?? 0;
        oldPositions.set(b.id, { x: parent.x + r * cosTurns(angle), y: parent.y + r * sinTurns(angle) });
        expect(orbitAngleAt(b, t)).toBe(angle);
      }
      expect(newPositions).toEqual(oldPositions);
    }
  });

  it('matches Kepler apsides and vis-viva with an inclined apsis direction in the simulation plane', () => {
    const { bodies, homeBodyId } = createWorld(testConfig());
    const b = bodies.find((x) => x.id === homeBodyId)!;
    const mu = 398600;
    const a = 20000;
    const periodS = keplerPeriod(a, mu);
    b.orbit = { parentId: null, radiusKm: a, phase0: 0, periodS, apsis: 0.125, eccentricity: 0.61, direction: -1 };
    const { periapsisKm, apoapsisKm } = orbitalApsides(b.orbit);
    for (const [offset, distance] of [[0, periapsisKm], [0.5, apoapsisKm], [1, periapsisKm]] as const) {
      const { position: p, velocity: v } = bodyEphemerides(bodies, offset * periodS).get(b.id)!;
      expect(Math.hypot(p.x, p.y)).toBeCloseTo(distance, 8);
      expect(Math.hypot(v.x, v.y)).toBeCloseTo(Math.sqrt(mu * (2 / distance - 1 / a)), 11);
      expect(p.x * v.y - p.y * v.x).toBeLessThan(0);
    }
    expect(turnDiff(orbitAngleAt(b, periodS / 4), orbitAngleAt(b, 0))).toBeLessThan(0);
    expect(turnDiff(rotationAt(b, b.rotationPeriodS / 4), rotationAt(b, 0))).toBe(b.spin / 4);
  });

  it('solves Kepler across the allowed eccentricity range and includes a moving parent in the velocity', () => {
    let largestResidual = 0;
    for (const e of [0, 0.1, 0.4, 0.8]) {
      for (let n = 0; n < 360; n++) {
        const m = n / 360;
        const angle = eccentricAnomaly(m, e);
        largestResidual = Math.max(largestResidual, Math.abs(angle - e * Math.sin(TAU * angle) / TAU - m));
      }
    }
    expect(largestResidual).toBeLessThan(5e-15);
    const { bodies } = createWorld(testConfig({ starCount: 3, maxMoonsPerPlanet: 3 }));
    const child = bodies.find((x) => x.orbit?.parentId != null)!;
    child.orbit = { ...child.orbit!, eccentricity: 0.55, apsis: 0.29 };
    const t = 123456;
    const h = 2;
    const center = bodyEphemerides(bodies, t).get(child.id)!;
    const before = bodyPositions(bodies, t - h).get(child.id)!;
    const after = bodyPositions(bodies, t + h).get(child.id)!;
    expect(center.velocity.x).toBeCloseTo((after.x - before.x) / (2 * h), 6);
    expect(center.velocity.y).toBeCloseTo((after.y - before.y) / (2 * h), 6);
    expect(rotationAt(child, t + child.rotationPeriodS)).toBeCloseTo(rotationAt(child, t), 14);
  });

  it('round-trips valid elements and rejects malformed or numerically unsupported sets', () => {
    const w = createWorld(testConfig());
    const b = w.bodies.find((x) => x.id === w.homeBodyId)!;
    b.orbit = { ...b.orbit!, direction: -1, eccentricity: 0.4, apsis: 0.2 };
    expect(loadSave(createSave(w, [])).state).toEqual(w);
    const valid = b.orbit;
    for (const bad of [{ direction: 0 }, { apsis: NaN }, { eccentricity: 0.81 }, { periodS: 0 }, { radiusKm: -4 }]) {
      Object.assign(b, { orbit: { ...valid, ...bad } });
      expect(validateState(w)).toContain(`body ${b.id}: bad orbit elements`);
    }
  });
});

const earth: FlightEnvironment = { gm: 398600, surfaceKm: 6371, atmosphereTopKm: 6471 };
const radius = 6771;
const circular = (fuelKg = 240): Spaceflight => ({
  position: { x: radius, y: 0 }, velocity: { x: 0, y: Math.sqrt(earth.gm / radius) }, dryKg: 1000, fuelKg,
});

describe('YOR1-01 local flight physics', () => {
  it('coasts without propellant and closes a circular orbit within 10 m after twenty revolutions', () => {
    let craft = circular();
    const dt = keplerPeriod(radius, earth.gm) * 20;
    const loops = Math.floor(dt / 60);
    for (let i = 0; i < loops; i++) craft = stepFlight(craft, earth)!;
    craft = stepFlight(craft, earth, dt - 60 * loops)!;
    expect(craft.fuelKg).toBe(240);
    expect(Math.hypot(craft.position.x - radius, craft.position.y)).toBeLessThan(0.01);
    expect(flightStatus(craft, earth)).toBe('orbit');
    const orbit = flightOrbit(craft, earth.gm)!;
    expect(orbit.periapsisKm).toBeCloseTo(radius, 2);
    expect(orbit.apoapsisKm).toBeCloseTo(radius, 2);
  });

  it('matches the rocket equation within 0.01 m/s, including the end of a burn inside a tick', () => {
    const env = { gm: 1e-14, surfaceKm: 1, atmosphereTopKm: 1 };
    const start = { ...circular(10), velocity: { x: 0, y: 0 } };
    const firing = scheduleBurn(start, { x: 0, y: 2 }, 900, 3, 10 / 0.3)!;
    const end = stepFlight(firing, env)!;
    const reference = 3 * Math.log1p(10 / 1000);
    expect(availableDeltaV(1000, 10, 3)).toBeCloseTo(reference, 14);
    expect(Math.abs(end.velocity.y - reference)).toBeLessThan(0.00001);
    expect(end.position.y).toBeGreaterThan(1);
    expect(end.fuelKg).toBeCloseTo(0, 11);
    expect(end.burn).toBeUndefined();
    const after = stepFlight(end, env)!;
    expect(after.position.y).toBeGreaterThan(end.position.y);
    expect(after.velocity.y).toBeCloseTo(end.velocity.y, 10);
  });

  it('distinguishes prograde, retrograde and radial thrust, and rejects invalid or underfuelled burns', () => {
    const start = circular();
    const orbit = (direction: { x: number; y: number }) => flightOrbit(stepFlight(scheduleBurn(start, direction, 4000, 3, 20)!, earth)!, earth.gm)!;
    expect(orbit({ x: 0, y: 1 }).apoapsisKm).toBeGreaterThan(radius + 200);
    expect(orbit({ x: 0, y: -1 }).periapsisKm).toBeLessThan(radius - 200);
    expect(orbit({ x: 1, y: 0 }).eccentricity).toBeGreaterThan(0.005);
    expect(scheduleBurn(start, { x: 0, y: 0 }, 4000, 3, 20)).toBeNull();
    expect(scheduleBurn(start, { x: 1, y: 0 }, 4000, 3, NaN)).toBeNull();
    expect(scheduleBurn(start, { x: 1, y: 0 }, 4000, 3, -20)).toBeNull();
    expect(scheduleBurn(circular(0), { x: 1, y: 0 }, 4000, 3, 20)).toBeNull();
    expect(start.fuelKg).toBe(240);
  });

  it('cuts thrust at an electrical outage and continues on the remaining physical state', () => {
    const vehicle = { ...circular(), powerWh: 0.8 };
    const burn = scheduleBurn(vehicle, { x: 0, y: 1 }, 4000, 5, 40)!;
    const end = stepFlight(burn, earth)!;
    expect(end.powerWh).toBe(0);
    expect(end.burn).toBeUndefined();
    expect(end.fuelKg).toBeCloseTo(vehicle.fuelKg - 8, 10);
    const coast = stepFlight(end, earth)!;
    expect(coast.position).not.toEqual(end.position);
    expect(coast.velocity).not.toEqual(end.velocity);
    expect(coast.fuelKg).toBe(end.fuelKg);
    expect(scheduleBurn(end, { x: 0, y: 1 }, 4000, 5, 2)).toBeNull();
  });

  it('propagates escape and catches a crossing with both tick endpoints beyond an airless body', () => {
    const escaping = { ...circular(0), velocity: { x: 0.1, y: 12 } };
    expect(flightStatus(escaping, earth)).toBe('escape');
    const later = stepFlight(escaping, earth)!;
    expect(later.position.y).toBeGreaterThan(600);
    expect(later.fuelKg).toBe(0);
    const env = { gm: 1, surfaceKm: 20, atmosphereTopKm: 20 };
    const crossing = { ...escaping, position: { x: 45, y: 0 }, velocity: { x: -2, y: 0 } };
    const impact = stepFlight(crossing, env)!;
    expect(impact.impact).toBe(true);
    expect(impact.position).toEqual({ x: 20, y: 0 });
    expect(stepFlight(impact, env)).toEqual(impact);
    expect(stepFlight({ ...crossing, velocity: { x: NaN, y: 0 } }, env)).toBeNull();
  });
});

describe('YOR1-01 physical satellite integration', () => {
  it('loads a v26 demo satellite and preserves its original motion and fields', () => {
    const config = testConfig({ demoAssets: true });
    const old = { ...createWorld(config), schema: 26 };
    const text = createSave(old as never, []).replace(/"version":29/, '"version":26');
    const { state, migratedFrom } = loadSave(text);
    expect(migratedFrom).toBe(26);
    const satellite = state.units.find((u) => u.kind === 'satellite')!;
    expect(satellite.spaceflight).toBeUndefined();
    const expected = wrapTurns(satellite.angle + 60 / satellite.orbitPeriodS);
    new Session(state).tick();
    expect(satellite.angle).toBe(expected);
    expect(() => loadSave(text.replace(/"version":26/, '"version":99'))).toThrow(/newer|version/i);
  });

  it('replays identically after a save during both finite thrust and coast, with owner-only telemetry', () => {
    const s = Session.fromConfig(testConfig({ demoAssets: true, stateCount: 2 }));
    const u = s.state.units.find((it) => it.kind === 'satellite')!;
    const b = s.state.bodies.find((it) => it.id === u.bodyId)!;
    const localRadius = b.radiusKm + u.altitudeKm;
    const initial = { ...circular(), position: { x: localRadius, y: 0 }, velocity: { x: 0, y: Math.sqrt(bodyGm(b) / localRadius) } };
    u.spaceflight = scheduleBurn(initial, { x: 0, y: 1 }, 2000, 5, 130)!;
    s.tick();
    expect(u.spaceflight!.burn?.remainingS).toBe(70);
    expect(projectState(s.state, u.owner).units.find((it) => it.id === u.id)!.spaceflight).toEqual(u.spaceflight);
    const other = s.state.states.find((it) => it.id !== u.owner)!;
    expect(projectState(s.state, other.id).units.find((it) => it.id === u.id)?.spaceflight).toBeUndefined();
    for (const ticks of [4, 60]) {
      const loaded = new Session(loadSave(createSave(s.state, [])).state);
      loaded.run(ticks);
      s.run(ticks);
      expect(loaded.hash()).toBe(s.hash());
      expect(u.spaceflight!.burn).toBeUndefined();
    }
  });
});
