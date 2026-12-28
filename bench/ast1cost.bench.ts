/** ASTEROİT-1: tick cost with 6, 100 and 200 asteroids (their orbits known) beside 200 craft in orbit and 200 local vehicles. Runs unchanged on the UZAY-ARAÇ-1.1 base. */
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cosTurns, sinTurns } from '../src/sim/dmath';
import { bodyGm } from '../src/sim/physics';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Blueprint } from '../src/sim/types';
import { spawnVehicle, template } from '../src/sim/vehicles';
import { DEFAULT_CONFIG, keplerPeriod } from '../src/sim/worldgen';

function load(stones: number): Session {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'perf500k', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, startPopulation: 500_000, stateCount: 1, meteorsPerDay: 0, asteroidCount: stones });
  const st = s.state.states[0]!;
  const b = s.state.bodies.find((x) => x.id === s.state.homeBodyId)!;
  for (const x of s.state.bodies) if (x.kind !== 'star' && x.id !== b.id) (st.sky ??= {})[String(x.id)] = { level: 3, progress: 0 };
  const sectors = b.sectors.filter((q) => q.owner === st.id && q.elevationM >= b.seaLevelM);
  const bp = { id: 990, rev: 1, name: 'Ölçüm', cls: 'land', role: 'scout', style: 'mechanical', parts: template('land', 'scout', 'mechanical'), seed: 1 } as Blueprint;
  for (let k = 0; k < 200; k++) spawnVehicle(s.state, st.id, b, bp, sectors[k % sectors.length]!.index).vehicle!.task = { kind: 'explore', survey: true };
  const gm = bodyGm(b);
  for (let k = 0; k < 200; k++) {
    const angle = k / 200;
    const altitudeKm = Math.max(400, b.atmosphereKm + 50) + (k % 5) * 15;
    const r = b.radiusKm + altitudeKm;
    const dx = cosTurns(angle), dy = sinTurns(angle);
    const v = Math.sqrt(gm / r) * (k % 2 ? 1.05 : 1);
    s.state.units.push({ id: s.state.nextId++, owner: st.id, bodyId: b.id, kind: 'satellite', layer: 'orbit', angle, altitudeKm, speed: 0, orbitPeriodS: keplerPeriod(r, gm), targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1, spaceflight: { position: { x: r * dx, y: r * dy }, velocity: { x: -v * dy, y: v * dx }, dryKg: 6000, fuelKg: 3000, powerWh: 8000 } });
  }
  return s;
}
const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)]!;

it('tick cost by number of asteroids', () => {
  const runs = [6, 100, 200].map((n) => ({ n, s: load(n), ticks: [] as number[], hours: [] as number[], bursts: [] as number[] }));
  for (const r of runs) r.s.run(600);
  for (let rep = 0; rep < 6; rep++)
    for (const r of rep % 2 ? [...runs].reverse() : runs)
      for (let i = 0; i < 100; i++) {
        const b = performance.now();
        for (let k = 0; k < 10; k++) { const on = r.s.state.tick % 60 === 0; const t = performance.now(); r.s.tick(); (on ? r.hours : r.ticks).push(performance.now() - t); }
        r.bursts.push(performance.now() - b);
      }
  const out = runs.map((r) => ({ asteroids: r.n, bodies: r.s.state.bodies.length, p50: q(r.ticks, 0.5), p95: q(r.ticks, 0.95), hour50: q(r.hours, 0.5), hour95: q(r.hours, 0.95), burst10p50: q(r.bursts, 0.5), burst10p95: q(r.bursts, 0.95), save: JSON.stringify(r.s.state).length, heapMb: process.memoryUsage().heapUsed / 1e6 }));
  console.log(JSON.stringify(out));
  if (process.env.UZ_OUT) writeFileSync(process.env.UZ_OUT, JSON.stringify(out, null, 1));
  expect(out).toHaveLength(3);
}, 300_000);
