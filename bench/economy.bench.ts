// F4.0-10 economy benchmarks (Node): tick cost of species worlds with the local
// economy (hourly life + economy step amortised over 60 ticks), with the start
// buildings and with 10,000 buildings added to the player's home sectors
// (mines/refineries/workshops/solar/pylons: grid, mining and recipes all run).
// Run: npx vitest run --config bench/vitest.config.ts bench/economy.bench.ts
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { Session } from '../src/sim/session';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { projectState, viewHash } from '../src/net/view';
import type { BuildingType } from '../src/sim/types';

function world(pop: number, buildings = 0) {
  const s = new Session(createWorld({ ...DEFAULT_CONFIG, seed: 'bench-econ', meteorsPerDay: 2, species: { ...structuredClone(DEFAULT_SPECIES), name: 'Bench' }, homeworld: 'fitted', startPopulation: pop, demoAssets: false }));
  if (buildings) {
    const st = s.state.states[0]!;
    const home = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
    const own = home.sectors.filter((x) => x.owner === st.id);
    const mix: BuildingType[] = ['housing', 'farm', 'storage', 'mine', 'refinery', 'workshop', 'solar', 'pylon', 'battery', 'pump'];
    for (let k = 0; k < buildings; k++) {
      const sec = own[k % own.length]!;
      const t = mix[k % mix.length]!;
      sec.buildings[t] = (sec.buildings[t] ?? 0) + 1;
    }
  }
  s.run(1440); // one day: steady state, orders/AI rounds running
  return s;
}

/** Mean tick cost over whole hours (so the hourly step is included once per 60 ticks), median of batches. */
function perTick(s: Session, hours = 12) {
  const samples: number[] = [];
  for (let h = 0; h < hours; h++) {
    const t0 = performance.now();
    for (let i = 0; i < 60; i++) s.tick();
    samples.push((performance.now() - t0) / 60);
  }
  samples.sort((a, b) => a - b);
  return { medianMs: +samples[Math.floor(samples.length / 2)]!.toFixed(4), p95Ms: +samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))]!.toFixed(4), hours };
}

it('economy benchmarks', () => {
  const wl = (s: Session) => {
    const st = s.state.states[0]!;
    const blds = s.state.bodies.reduce((a, b) => a + b.sectors.reduce((c, x) => c + (x.owner === st.id ? Object.values(x.buildings).reduce((p, v) => p + v, 0) : 0), 0), 0);
    const pop = s.state.bodies.reduce((a, b) => a + b.sectors.reduce((c, x) => c + (x.owner === st.id ? x.population : 0), 0), 0);
    return { states: s.state.states.length, playerBuildings: blds, playerPop: pop, orders: st.life?.colonies.reduce((a, c) => a + c.orders.length, 0) ?? 0, tick: s.state.tick };
  };
  const cases: [string, Session][] = [
    ['3k colony, start buildings', world(3000)],
    ['50k colony, start buildings', world(50000)],
    ['500k colony, start buildings', world(500000)],
    ['500k colony + 10,000 buildings', world(500000, 10000)],
  ];
  const results = cases.map(([name, s]) => ({ name: `tick (amortised hour): ${name}`, workload: wl(s), ...perTick(s) }));
  const big = cases[3]![1];
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) viewHash(projectState(big.state, big.state.states[0]!.id));
  results.push({ name: 'viewer projection + hash (500k + 10,000 buildings)', workload: wl(big), medianMs: +((performance.now() - t0) / 5).toFixed(4), p95Ms: 0, hours: 0 });
  const env = { when: new Date().toISOString(), node: process.version, platform: os.platform(), cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model ?? 'unknown' };
  writeFileSync('bench/economy-results.json', JSON.stringify({ env, results }, null, 2));
  for (const r of results) console.log(`${r.name.padEnd(62)} median ${r.medianMs} ms  p95 ${r.p95Ms} ms  ${JSON.stringify(r.workload)}`);
}, 600000);
