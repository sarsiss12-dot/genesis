/**
 * KOMPLEKS-3.1 A5: simulation time per tick, median and p95 of the hourly blocks (60 ticks, the hour's economy
 * included), without a browser. Run it in turn in two work trees and compare. env: OUT, TAG, ONLY.
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { spawnVehicle, template } from '../src/sim/vehicles';
import type { Blueprint } from '../src/sim/types';

it('tick', () => {
  for (const [name, pop, ai, days, states] of [['player 500k', 500_000, 0, 10, 1], ['AI 500k', 500_000, 1, 20, 1], ['AI 50k', 50_000, 1, 20, 1], ['AI 3k', 3000, 1, 20, 1], ['4 AI 500k', 500_000, 4, 8, 4], ['200 vehicles', 500_000, 0, 6, 1], ['200 designs of 24 pieces', 500_000, 0, 6, 1]] as const) {
    if (process.env.ONLY && process.env.ONLY !== name) continue;
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'perf500k', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: pop, stateCount: states });
    for (let k = 0; k < ai; k++) s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: s.state.states[k]!.id, controller: 'ai' } });
    if (name.startsWith('200')) {
      // Placed by the bench, not produced: a load test.
      const st = s.state.states[0]!;
      const b = s.state.bodies.find((x) => x.id === st.life!.colonies[0]!.bodyId)!;
      const own = b.sectors.filter((q) => q.owner === st.id && q.elevationM >= b.seaLevelM);
      const bp = { id: 990, rev: 1, name: 'b', cls: 'land', role: 'scout', style: 'mechanical', parts: template('land', 'scout', 'mechanical'), seed: 1 } as Blueprint;
      // ARAÇ-TASARIM-2: every vehicle its own design; an older build does not know pieces and runs the plain vehicle.
      const own24 = (k: number) => (name === '200 vehicles' ? bp : ({ ...bp, id: 1000 + k, seed: k, pieces: Array.from({ length: 24 }, (_, i) => ({ n: i + 1, part: i < 3 ? 'm_tank_s' : ['d_fin', 'd_plate', 'd_lamp'][(i + k) % 3]!, on: 'side', x: i * 30 - 400, y: 400, rot: 0, scale: 1000 })) } as Blueprint));
      for (let k = 0; k < 200; k++) spawnVehicle(s.state, st.id, b, own24(k), own[k % own.length]!.index).vehicle!.task = { kind: 'explore', survey: true };
    }
    const t: number[] = [];
    for (let h = 0; h < days * 24; h++) {
      const t0 = performance.now();
      s.run(60);
      t.push((performance.now() - t0) / 60);
    }
    t.sort((a, b) => a - b);
    const mean = t.reduce((a, b) => a + b, 0) / t.length;
    appendFileSync(process.env.OUT!, `${process.env.TAG}\t${name}\t${mean.toFixed(4)}\t${t[t.length >> 1]!.toFixed(4)}\t${t[Math.floor(t.length * 0.95)]!.toFixed(4)}\n`);
  }
}, 1e9);
