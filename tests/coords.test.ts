import { describe, expect, it } from 'vitest';
import { altitudeRange, isValidAltitude, LAYER_FRAME, layerWorldAngle, sectorCenter, sectorOf, stepToward, surfaceToWorld, worldToSurface } from '../src/sim/coords';
import { turnDiff, wrapTurns } from '../src/sim/dmath';
import { bodyPositions, rotationAt } from '../src/sim/orbit';
import { Session } from '../src/sim/session';
import { createWorld } from '../src/sim/worldgen';
import type { Body } from '../src/sim/types';
import { testConfig } from './helpers';

const home = (): Body => {
  const w = createWorld(testConfig());
  return w.bodies.find((b) => b.id === w.homeBodyId)!;
};

describe('angular wrap', () => {
  it('sectorOf handles boundaries, negatives and values >= 1', () => {
    expect(sectorOf(0, 64)).toBe(0);
    expect(sectorOf(1, 64)).toBe(0);
    expect(sectorOf(-1e-12, 64)).toBe(63);
    expect(sectorOf(-1e-20, 64)).toBe(0); // rounds to exactly 0 turns
    expect(sectorOf(1 - 1e-12, 64)).toBe(63);
    expect(sectorOf(2.5, 64)).toBe(32);
    expect(sectorOf(-0.5, 64)).toBe(32);
    for (let i = 0; i < 64; i++) expect(sectorOf(sectorCenter(i, 64), 64)).toBe(i);
  });

  it('stepToward takes the short way across 0/1', () => {
    const r = stepToward(0.98, 0.02, 0.01);
    expect(r.angle).toBeCloseTo(0.99, 12);
    expect(r.arrived).toBe(false);
    const back = stepToward(0.02, 0.98, 0.01);
    expect(back.angle).toBeCloseTo(0.01, 12);
    const arrive = stepToward(0.995, 0.002, 0.01);
    expect(arrive).toEqual({ angle: 0.002, arrived: true });
  });

  it('a ground unit crosses the 0/1 seam and arrives', () => {
    const s = Session.fromConfig(testConfig());
    const b = s.state.bodies.find((x) => x.id === s.state.homeBodyId)!;
    const u = s.state.units.find((x) => x.kind === 'ground')!;
    // Make every sector land so the path is free, then place the unit just before the seam.
    for (const sec of b.sectors) sec.elevationM = b.seaLevelM + 10;
    u.angle = 0.99;
    s.submit({ issuer: u.owner, cmd: { type: 'moveUnit', unitId: u.id, targetAngle: 1.03 } });
    const ev = s.run(200);
    expect(ev.some((e) => e.type === 'unitArrived' && e.unitId === u.id)).toBe(true);
    expect(u.angle).toBeCloseTo(0.03, 12);
    expect(u.angle).toBeGreaterThanOrEqual(0);
  });
});

describe('rotating surface', () => {
  it('surface <-> world conversion is an inverse pair at any time', () => {
    const b = home();
    for (const t of [0, 1234.5, 86400 * 3.7, 1e9]) {
      for (const a of [0, 0.1, 0.5, 0.999]) {
        expect(Math.abs(turnDiff(worldToSurface(b, surfaceToWorld(b, a, t), t), a))).toBeLessThan(1e-12);
      }
    }
  });

  it('a fixed surface point rotates with the planet: +0.25 turn after a quarter day, same after a full day', () => {
    const b = home();
    expect(b.rotationPeriodS).toBe(86400);
    const w0 = surfaceToWorld(b, 0.3, 0);
    expect(turnDiff(surfaceToWorld(b, 0.3, 21600), w0)).toBeCloseTo(0.25, 12);
    expect(Math.abs(turnDiff(surfaceToWorld(b, 0.3, 86400), w0))).toBeLessThan(1e-12);
    expect(rotationAt(b, 0)).toBeCloseTo(wrapTurns(b.rotation0), 15);
  });

  it('co-rotating layers follow the rotation; the orbit layer is inertial', () => {
    const b = home();
    expect(LAYER_FRAME.atmosphere).toBe('corotating');
    expect(LAYER_FRAME.surface).toBe('corotating');
    expect(LAYER_FRAME.orbit).toBe('inertial');
    const t1 = 10000;
    expect(layerWorldAngle(b, 'orbit', 0.4, 0)).toBe(layerWorldAngle(b, 'orbit', 0.4, t1));
    expect(layerWorldAngle(b, 'atmosphere', 0.4, 0)).not.toBe(layerWorldAngle(b, 'atmosphere', 0.4, t1));
  });

  it('atmosphere and orbit altitude bands are disjoint; airless bodies have no atmosphere band', () => {
    const b = home();
    const [, atmTop] = altitudeRange(b, 'atmosphere');
    const [orbitLow] = altitudeRange(b, 'orbit');
    expect(atmTop).toBe(100);
    expect(orbitLow).toBeGreaterThan(atmTop);
    expect(isValidAltitude(b, 'atmosphere', 10)).toBe(true);
    expect(isValidAltitude(b, 'orbit', 10)).toBe(false);
    expect(isValidAltitude(b, 'orbit', 400)).toBe(true);
    expect(isValidAltitude(b, 'atmosphere', 400)).toBe(false);
    const airless = { ...b, atmosphereKm: 0 };
    for (const alt of [0, 1, 5, 50]) expect(isValidAltitude(airless, 'atmosphere', alt)).toBe(false);
  });

  it('initial units sit in valid layers/altitudes', () => {
    const w = createWorld(testConfig());
    for (const u of w.units) {
      const b = w.bodies.find((x) => x.id === u.bodyId)!;
      expect(isValidAltitude(b, u.layer, u.altitudeKm), `${u.kind} ${u.layer} ${u.altitudeKm}`).toBe(true);
    }
  });
});

describe('analytic circular orbits (APPROXIMATION)', () => {
  it.each([1, 2, 3] as const)('bodies keep constant distance to parent and return after one period (%i stars)', (starCount) => {
    const w = createWorld(testConfig({ starCount, maxMoonsPerPlanet: 3 }));
    for (const t of [0, 5e5, 3.3e7]) {
      const pos = bodyPositions(w.bodies, t);
      for (const b of w.bodies) {
        if (!b.orbit) continue;
        const p = pos.get(b.id)!;
        const parent = b.orbit.parentId === null ? { x: 0, y: 0 } : pos.get(b.orbit.parentId)!;
        expect(Math.hypot(p.x - parent.x, p.y - parent.y) / b.orbit.radiusKm).toBeCloseTo(1, 10);
        const later = bodyPositions(w.bodies, t + b.orbit.periodS).get(b.id)!;
        const relLater = b.orbit.parentId === null ? later : { x: later.x - bodyPositions(w.bodies, t + b.orbit.periodS).get(b.orbit.parentId)!.x, y: later.y - bodyPositions(w.bodies, t + b.orbit.periodS).get(b.orbit.parentId)!.y };
        const rel = { x: p.x - parent.x, y: p.y - parent.y };
        expect(Math.hypot(relLater.x - rel.x, relLater.y - rel.y) / b.orbit.radiusKm).toBeLessThan(1e-6);
      }
    }
  });

  it('binary stars stay on opposite sides of the barycentre', () => {
    const w = createWorld(testConfig({ starCount: 2 }));
    const [a, b] = w.bodies.filter((x) => x.kind === 'star');
    for (const t of [0, 1e5, 7.7e6]) {
      const pos = bodyPositions(w.bodies, t);
      const pa = pos.get(a!.id)!;
      const pb = pos.get(b!.id)!;
      expect(Math.abs(pa.x + pb.x)).toBeLessThan(1e-3);
      expect(Math.abs(pa.y + pb.y)).toBeLessThan(1e-3);
    }
  });
});
