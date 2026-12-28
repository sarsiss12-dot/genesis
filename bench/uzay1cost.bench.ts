/** Tick cost of N physical craft beside 200 local vehicles; runs unchanged on the YÖRÜNGE-1 base for comparison. */
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cosTurns, sinTurns } from '../src/sim/dmath';
import { bodyGm } from '../src/sim/physics';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Blueprint } from '../src/sim/types';
import { spawnVehicle, template } from '../src/sim/vehicles';
import { DEFAULT_CONFIG, keplerPeriod } from '../src/sim/worldgen';

function load(craft: number): Session {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'perf500k', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, startPopulation: 500_000, stateCount: 1, meteorsPerDay: 0 });
  const owner = s.state.states[0]!.id;
  const b = s.state.bodies.find((x) => x.id === s.state.homeBodyId)!;
  const sectors = b.sectors.filter((q) => q.owner === owner && q.elevationM >= b.seaLevelM);
  const bp = { id: 990, rev: 1, name: 'Ölçüm', cls: 'land', role: 'scout', style: 'mechanical', parts: template('land', 'scout', 'mechanical'), seed: 1 } as Blueprint;
  for (let k = 0; k < 200; k++) spawnVehicle(s.state, owner, b, bp, sectors[k % sectors.length]!.index).vehicle!.task = { kind: 'explore', survey: true };
  const gm = bodyGm(b);
  for (let k = 0; k < craft; k++) {
    const angle = k / craft;
    const altitudeKm = Math.max(400, b.atmosphereKm + 50) + (k % 5) * 15;
    const r = b.radiusKm + altitudeKm;
    const dx = cosTurns(angle), dy = sinTurns(angle);
    // Half of them a little eccentric.
    const v = Math.sqrt(gm / r) * (k % 2 ? 1.05 : 1);
    s.state.units.push({ id: s.state.nextId++, owner, bodyId: b.id, kind: 'satellite', layer: 'orbit', angle, altitudeKm, speed: 0, orbitPeriodS: keplerPeriod(r, gm), targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1, spaceflight: { position: { x: r * dx, y: r * dy }, velocity: { x: -v * dy, y: v * dx }, dryKg: 6000, fuelKg: 3000, powerWh: 8000 } });
  }
  return s;
}
const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)]!;

it('tick cost by number of craft', () => {
  const counts = [0, 50, 200];
  const runs = counts.map((n) => { const t = performance.now(); const s = load(n); const startMs = performance.now() - t; const first = performance.now(); s.tick(); return { n, s, startMs, firstTickMs: performance.now() - first, ticks: [] as number[], bursts: [] as number[] }; });
  for (const r of runs) r.s.run(600);
  for (let rep = 0; rep < 6; rep++)
    for (const r of rep % 2 ? [...runs].reverse() : runs)
      for (let i = 0; i < 100; i++) {
        // 10x: ten ticks in one burst.
        const b = performance.now();
        for (let k = 0; k < 10; k++) { const t = performance.now(); r.s.tick(); r.ticks.push(performance.now() - t); }
        r.bursts.push(performance.now() - b);
      }
  const out = runs.map((r) => ({ craft: r.n, startMs: r.startMs, firstTickMs: r.firstTickMs, p50: q(r.ticks, 0.5), p95: q(r.ticks, 0.95), mean: r.ticks.reduce((a, b) => a + b, 0) / r.ticks.length, burst10p50: q(r.bursts, 0.5), burst10p95: q(r.bursts, 0.95), ticks: r.ticks.length }));
  console.log(JSON.stringify(out));
  if (process.env.UZ_OUT) writeFileSync(process.env.UZ_OUT, JSON.stringify(out, null, 1));
  expect(runs[2]!.s.state.units.filter((u) => u.spaceflight && !u.spaceflight.impact)).toHaveLength(200);
}, 300_000);
