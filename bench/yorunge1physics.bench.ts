import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { TICK_SECONDS } from '../src/sim/constants';
import { aimedMeteor, processMeteors } from '../src/sim/meteor';
import { automaticManeuver, stepManeuver } from '../src/sim/orbitManeuver';
import { bodyGm } from '../src/sim/physics';
import { availableDeltaV, scheduleBurn, stepFlight, type FlightEnvironment, type Spaceflight } from '../src/sim/spaceflight';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG, keplerPeriod } from '../src/sim/worldgen';

function coast(s: Spaceflight, env: FlightEnvironment, seconds: number): Spaceflight {
  let craft = s;
  for (let left = seconds; left > 0; left -= TICK_SECONDS) craft = stepFlight(craft, env, Math.min(left, TICK_SECONDS))!;
  return craft;
}

it('orbital integrator against analytic two-body results', () => {
  const results = [];
  for (const surfaceKm of [2400, 4700, 6371, 8500]) {
    const gm = bodyGm({ radiusKm: surfaceKm, surfaceKind: 'rocky' });
    const env = { gm, surfaceKm, atmosphereTopKm: surfaceKm + 100 };
    const r = surfaceKm + 400;
    const start = { position: { x: r, y: 0 }, velocity: { x: 0, y: Math.sqrt(gm / r) }, dryKg: 6000, fuelKg: 4500 };
    const closed = coast(start, env, keplerPeriod(r, gm) * 20);
    const circularPosM = 1000 * Math.hypot(closed.position.x - r, closed.position.y);
    const circularVelMs = 1000 * Math.hypot(closed.velocity.x, closed.velocity.y - start.velocity.y);
    const e = 0.25;
    const a = r / (1 - e);
    const v = (distance: number) => Math.sqrt(gm * (2 / distance - 1 / a));
    const elliptical = coast({ ...start, velocity: { x: 0, y: v(r) } }, env, keplerPeriod(a, gm) / 2);
    const apo = a * (1 + e);
    const ellipticalPosM = 1000 * Math.hypot(elliptical.position.x + apo, elliptical.position.y);
    const ellipticalVelMs = 1000 * Math.hypot(elliptical.velocity.x, elliptical.velocity.y + v(apo));
    const plan = automaticManeuver(start, env, 700);
    expect(plan.ok).toBe(true);
    if (!plan.ok) throw new Error(plan.reason);
    let live = plan.flight;
    let elapsedS = 0;
    while ((live.plan || live.burn) && elapsedS < 14400) {
      live = stepManeuver(live, env)!;
      elapsedS += TICK_SECONDS;
    }
    expect(live).toEqual(plan.arrived);
    expect(circularPosM).toBeLessThan(10);
    expect(ellipticalPosM).toBeLessThan(10);
    results.push({ surfaceKm, gm, circularPosM, circularVelMs, ellipticalPosM, ellipticalVelMs, fuelKg: live.fuelKg, planDvKms: plan.requiredKms, finishTickS: elapsedS, estimateS: plan.totalS });
  }

  const env = { gm: 1e-14, surfaceKm: 1, atmosphereTopKm: 1 };
  const state = { position: { x: 6771, y: 0 }, velocity: { x: 0, y: 0 }, dryKg: 1000, fuelKg: 10 };
  const burn = scheduleBurn(state, { x: 0, y: 1 }, 900, 3, 10 / 0.3)!;
  const end = stepFlight(burn, env)!;
  const expected = 3 * Math.log1p(10 / 1000);
  const thrustErrorMs = 1000 * Math.abs(end.velocity.y - expected);
  expect(thrustErrorMs).toBeLessThan(0.01);
  const out = { results, thrustErrorMs, rocketEquationErrorMs: 1000 * Math.abs(availableDeltaV(1000, 10, 3) - expected) };
  if (process.env.YOR_OUT) writeFileSync(process.env.YOR_OUT, JSON.stringify(out, null, 2));
});

it.each([1, 2, 3] as const)('isolates unknown bodies and sweeps a collision on an eccentric path with %i stars', (starCount) => {
  const w = createWorld({ ...DEFAULT_CONFIG, seed: 'yorunge-orbit-hazards', species: structuredClone(DEFAULT_SPECIES), starCount, stateCount: 2, meteorsPerDay: 0 });
  const viewer = w.states[0]!;
  const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
  const unknown = w.bodies.find((b) => b.kind === 'planet' && b.id !== home.id && !viewer.sky?.[String(b.id)])!;
  home.orbit = { ...home.orbit!, eccentricity: 0.45, apsis: 0.2 };
  unknown.orbit = { ...unknown.orbit!, eccentricity: 0.71 };
  const view = projectState(w, viewer.id);
  expect(view.bodies.some((b) => b.id === unknown.id)).toBe(false);
  expect(view.sky.some((b) => b.id === unknown.id)).toBe(false);
  const meteor = aimedMeteor(w, home.id, { distanceKm: 3 * home.radiusKm, speedKmS: (8 * home.radiusKm) / TICK_SECONDS, approach: 0.26, offsetKm: 0, massT: 1000, type: 'iron' });
  w.meteors.push({ ...meteor, id: w.nextId++, spawnTick: w.tick });
  processMeteors(w, []);
  expect(w.meteors).toHaveLength(0);
  expect(w.impacts.find((i) => i.bodyId === home.id)).toBeDefined();
});
