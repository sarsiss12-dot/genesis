// Simulation benchmarks (Node). Run: npm run bench  -> writes bench/results.json
// Manual timing loop (batches of iterations, median/p95 of per-iteration time).
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { Session } from '../src/sim/session';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { projectState, viewHash } from '../src/net/view';
import { rasterize, rasterizeClouds, starDistanceAu, terrainModel } from '../src/app/terrain';

function world(meteorsPerDay: number, extra: Partial<typeof DEFAULT_CONFIG> = {}) {
  const s = new Session(createWorld({ ...DEFAULT_CONFIG, seed: 'bench', meteorsPerDay, ...extra }));
  s.run(3000); // steady state with meteors in flight
  return s;
}

function measure(fn: () => void, batches = 30, perBatch = 20) {
  for (let i = 0; i < perBatch * 3; i++) fn(); // warm-up
  const samples: number[] = [];
  for (let b = 0; b < batches; b++) {
    const t0 = performance.now();
    for (let i = 0; i < perBatch; i++) fn();
    samples.push((performance.now() - t0) / perBatch);
  }
  samples.sort((a, b) => a - b);
  const q = (p: number) => samples[Math.min(samples.length - 1, Math.floor(p * samples.length))]!;
  return { medianMs: q(0.5), p95Ms: q(0.95), minMs: samples[0]!, iterations: batches * perBatch };
}

function texBench(s: Session) {
  const st = s.state;
  const home = st.bodies.find((b) => b.id === st.homeBodyId)!;
  const model = () => terrainModel(home, st.config.seed, starDistanceAu(home, st.bodies), true);
  const m = model();
  const wl = { body: home.name, sectors: home.sectors.length, craters: home.craters.length };
  const ras = (size: number) => {
    const out = new Uint8ClampedArray(size * size * 4);
    return () => rasterize(m, size, 0, size, out);
  };
  const cl = new Uint8ClampedArray(256 * 256 * 4);
  return [
    { name: 'terrain model build (home planet)', workload: wl, ...measure(() => void model(), 10, 5) },
    { name: 'texture rasterize 256 px (home planet)', workload: wl, ...measure(ras(256), 10, 2) },
    { name: 'texture rasterize 1024 px (home planet, high quality max LOD)', workload: wl, ...measure(ras(1024), 5, 1) },
    { name: 'texture rasterize 128 px (low quality max LOD)', workload: wl, ...measure(ras(128), 10, 5) },
    { name: 'cloud layer rasterize 256 px', workload: wl, ...measure(() => rasterizeClouds(m, 256, cl), 10, 2) },
  ];
}

it('simulation benchmarks', () => {
  const quiet = world(2);
  const storm = world(200);
  const big = world(200, { planetCount: 10, maxMoonsPerPlanet: 6, asteroidCount: 200, sectorsPerPlanet: 256 });
  const wl = (s: Session) => ({ bodies: s.state.bodies.length, sectors: s.state.bodies.reduce((a, b) => a + b.sectors.length, 0), units: s.state.units.length, meteorsInFlight: s.state.meteors.length, impacts: s.state.impacts.length, tick: s.state.tick });
  const results = [
    { name: 'tick: default system, 2 meteors/day', workload: wl(quiet), ...measure(() => void quiet.tick(), 30, 100) },
    { name: 'tick: default system, 200 meteors/day', workload: wl(storm), ...measure(() => void storm.tick(), 30, 100) },
    { name: 'tick: max system (10 planets, <=6 moons, 200 asteroids, 256 sectors), 200 meteors/day', workload: wl(big), ...measure(() => void big.tick(), 30, 50) },
    { name: 'canonical state hash (default, 200/day)', workload: wl(storm), ...measure(() => void storm.hash(), 20, 5) },
    { name: 'createSave + loadSave (default, 200/day)', workload: wl(storm), ...measure(() => void loadSave(createSave(storm.state, storm.log)), 10, 3) },
    { name: 'viewer snapshot project + hash (default, 200/day)', workload: wl(storm), ...measure(() => void viewHash(projectState(storm.state, storm.state.states[0]!.id)), 20, 5) },
    { name: 'canonical state hash (max system)', workload: wl(big), ...measure(() => void big.hash(), 10, 3) },
    // F1.0-05: presentation-side texture cost (runs once per terrain change, time-sliced in the browser).
    ...texBench(storm),
  ];
  const env = { when: new Date().toISOString(), node: process.version, platform: os.platform(), release: os.release(), cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model ?? 'unknown', memGB: Math.round(os.totalmem() / 2 ** 30) };
  writeFileSync('bench/results.json', JSON.stringify({ env, results }, null, 2));
  for (const r of results) console.log(`${r.name.padEnd(90)} median ${r.medianMs.toFixed(4)} ms  p95 ${r.p95Ms.toFixed(4)} ms  (${JSON.stringify(r.workload)})`);
}, 300000);
