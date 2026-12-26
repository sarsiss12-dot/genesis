import { describe, expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateCommand, type Envelope } from '../src/sim/commands';
import { TICK_SECONDS } from '../src/sim/constants';
import { automaticManeuver, futureManeuver, stepManeuver } from '../src/sim/orbitManeuver';
import { type OrbitCommand } from '../src/sim/orbitOrders';
import { probeEnvironment } from '../src/sim/probeFlight';
import { closePrereqs } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { flightOrbit, type FlightEnvironment, type Spaceflight } from '../src/sim/spaceflight';
import { testConfig } from './helpers';

const earth: FlightEnvironment = { gm: 398600, surfaceKm: 6371, atmosphereTopKm: 6471 };
const parkedAt = (env: FlightEnvironment, h = 400): Spaceflight => {
  const r = env.surfaceKm + h;
  return { position: { x: r, y: 0 }, velocity: { x: 0, y: Math.sqrt(env.gm / r) }, dryKg: 6000, fuelKg: 4500 };
};

describe('YOR1-03 local orbital maneuver', () => {
  it.each([250, 800])('predicts and executes a finite two-burn approach to %i km', (target) => {
    const start = parkedAt(earth);
    const plan = automaticManeuver(start, earth, target);
    expect(plan.ok, plan.ok ? undefined : plan.reason).toBe(true);
    if (!plan.ok) return;
    expect(plan.usedKg).toBeGreaterThan(0);
    expect(plan.waitS).toBeGreaterThan(1000);
    const ended = flightOrbit(plan.arrived, earth.gm)!;
    expect(Math.abs((ended.apoapsisKm! + ended.periapsisKm) / 2 - earth.surfaceKm - target)).toBeLessThan(35);
    expect(ended.eccentricity).toBeLessThan(0.02);
    let live = plan.flight;
    for (let i = 0; i < Math.ceil(plan.totalS / TICK_SECONDS); i++) live = stepManeuver(live, earth)!;
    expect(live).toEqual(plan.arrived);
    expect(start.fuelKg).toBe(4500);
  });

  it('waits then burns a radial/tangential node, rejects unsafe and unaffordable targets', () => {
    const start = parkedAt(earth);
    const plan = futureManeuver(start, earth, 0.03, -0.02, 8);
    expect(plan.ok, plan.ok ? undefined : plan.reason).toBe(true);
    if (!plan.ok) return;
    let live = plan.flight;
    for (let i = 0; i < 8; i++) live = stepManeuver(live, earth)!;
    expect(live.fuelKg).toBe(start.fuelKg);
    expect(live.plan?.waitS).toBe(0);
    live = stepManeuver(live, earth)!;
    expect(live.fuelKg).toBeLessThan(start.fuelKg);
    expect(live.plan).toBeUndefined();
    expect(futureManeuver(start, earth, -1, 0, 0)).toMatchObject({ ok: false });
    expect(automaticManeuver(start, earth, 80)).toMatchObject({ ok: false });
    expect(automaticManeuver({ ...start, fuelKg: 0.1 }, earth, 1100)).toMatchObject({ ok: false });
  });

  it('rejects hidden, stale, NaN, double and unauthorized orders and saves during the transfer', () => {
    const session = Session.fromConfig(testConfig({ species: structuredClone(DEFAULT_SPECIES), stateCount: 2, seed: 'k21', demoAssets: true }));
    const s = session.state;
    const u = s.units.find((x) => x.kind === 'satellite')!;
    const owner = s.states.find((x) => x.id === u.owner)!;
    const rival = s.states.find((x) => x.id !== u.owner)!;
    const b = s.bodies.find((x) => x.id === u.bodyId)!;
    const env = probeEnvironment(b);
    u.spaceflight = parkedAt(env);
    owner.research!.done = closePrereqs(new Set([...owner.research!.done, 'C_ORBIT']));
    owner.research!.granted = [...owner.research!.done];
    const cmd = { type: 'orbit', op: 'altitude', unitId: u.id, altitudeKm: 750, atTick: s.tick } satisfies OrbitCommand;
    const check = (issuer: Envelope['issuer'], c: OrbitCommand) => validateCommand(s, { issuer, cmd: c });
    expect(check(rival.id, cmd)).toEqual(check(rival.id, { ...cmd, unitId: 999999 }));
    expect(check(owner.id, { ...cmd, atTick: s.tick + 1 }).ok).toBe(false);
    expect(check(owner.id, { ...cmd, altitudeKm: NaN }).ok).toBe(false);
    expect(check(owner.id, { ...cmd, altitudeKm: -1 }).ok).toBe(false);
    expect(check('host', cmd).ok).toBe(false);
    expect(check(owner.id, cmd).ok).toBe(true);
    session.submit({ issuer: owner.id, cmd });
    session.submit({ issuer: owner.id, cmd });
    const events = session.tick().filter((e) => e.type === 'commandApplied' || e.type === 'commandRejected');
    expect(events.map((e) => e.type)).toEqual(['commandApplied', 'commandRejected']);
    expect(u.spaceflight!.plan).toBeTruthy();
    expect(projectState(s, rival.id).units.find((x) => x.id === u.id)?.spaceflight).toBeUndefined();
    const copy = new Session(loadSave(createSave(s, session.log)).state);
    copy.run(12);
    session.run(12);
    expect(copy.hash()).toBe(session.hash());
    const before = u.spaceflight!.fuelKg;
    session.submit({ issuer: owner.id, cmd: { type: 'orbit', op: 'cancel', unitId: u.id, atTick: s.tick } });
    session.tick();
    expect(u.spaceflight!.plan).toBeUndefined();
    expect(u.spaceflight!.fuelKg).toBe(before);
  });
});
