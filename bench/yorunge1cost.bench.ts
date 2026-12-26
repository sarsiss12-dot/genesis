/** Same build and seed, with 200 typical local vehicles plus 50 circular legacy or physical satellites. */
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cosTurns, sinTurns } from '../src/sim/dmath';
import { bodyGm } from '../src/sim/physics';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Blueprint } from '../src/sim/types';
import { spawnVehicle, template } from '../src/sim/vehicles';
import { DEFAULT_CONFIG, keplerPeriod } from '../src/sim/worldgen';

function load(physical: boolean): Session {
  const s = Session.fromConfig({
    ...DEFAULT_CONFIG, seed: 'perf500k', species: structuredClone(DEFAULT_SPECIES), demoAssets: false,
    startPopulation: 500_000, stateCount: 1, meteorsPerDay: 0,
  });
  const owner = s.state.states[0]!.id;
  const b = s.state.bodies.find((x) => x.id === s.state.homeBodyId)!;
  const sectors = b.sectors.filter((q) => q.owner === owner && q.elevationM >= b.seaLevelM);
  const bp = { id: 990, rev: 1, name: 'Ölçüm', cls: 'land', role: 'scout', style: 'mechanical', parts: template('land', 'scout', 'mechanical'), seed: 1 } as Blueprint;
  for (let k = 0; k < 200; k++) spawnVehicle(s.state, owner, b, bp, sectors[k % sectors.length]!.index).vehicle!.task = { kind: 'explore', survey: true };
  const gm = bodyGm(b);
  for (let k = 0; k < 50; k++) {
    const angle = k / 50;
    const altitudeKm = Math.max(400, b.atmosphereKm + 50) + (k % 5) * 15;
    const r = b.radiusKm + altitudeKm;
    const dx = cosTurns(angle);
    const dy = sinTurns(angle);
    const tangential = Math.sqrt(gm / r);
    s.state.units.push({
      id: s.state.nextId++, owner, bodyId: b.id, kind: 'satellite', layer: 'orbit', angle, altitudeKm, speed: 0,
      orbitPeriodS: keplerPeriod(r, gm), targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1,
      ...(physical ? { spaceflight: { position: { x: r * dx, y: r * dy }, velocity: { x: -tangential * dy, y: tangential * dx }, dryKg: 6000, fuelKg: 3000, powerWh: 8000 } } : {}),
    });
  }
  return s;
}

function distribution(ms: number[]) {
  const sorted = [...ms].sort((a, b) => a - b);
  return { p50: sorted[Math.floor(sorted.length * 0.5)], p95: sorted[Math.floor(sorted.length * 0.95)] };
}

it('isolates the cost of propagating the 50 physical orbits', () => {
  const rows = [];
  const variants = { legacy: load(false), physical: load(true) };
  for (const s of Object.values(variants)) s.run(1200);
  for (let rep = 0; rep < 8; rep++) {
    const order = rep % 2 ? ['physical', 'legacy'] as const : ['legacy', 'physical'] as const;
    for (const mode of order) {
      const session = variants[mode];
      const ticks: number[] = [];
      for (let i = 0; i < 1200; i++) {
        const t = performance.now();
        session.tick();
        ticks.push(performance.now() - t);
      }
      rows.push({ rep, mode, ...distribution(ticks), mean: ticks.reduce((a, b) => a + b, 0) / ticks.length });
    }
    expect(variants.physical.state.tick).toBe(variants.legacy.state.tick);
  }
  const flight = variants.physical.state.units.filter((u) => u.spaceflight);
  expect(flight).toHaveLength(50);
  expect(flight.every((u) => u.spaceflight!.fuelKg === 3000)).toBe(true);
  if (process.env.YOR_OUT) writeFileSync(process.env.YOR_OUT, JSON.stringify(rows, null, 2));
}, 60_000);
