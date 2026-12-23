/**
 * KOMPLEKS-3 K3-7: simulation time per tick, without a browser. Natural worlds, player idle or AI, the same number of
 * ticks for every build; run it in turn in two work trees and compare. env: OUT, REPS.
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

it('tick', () => {
  for (const [name, pop, ai, days] of [['player 500k', 500_000, false, 10], ['AI 500k', 500_000, true, 20], ['AI 50k', 50_000, true, 20], ['AI 3k', 3000, true, 20]] as const) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'perf500k', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: pop });
    if (ai) s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: s.state.states[0]!.id, controller: 'ai' } });
    const t0 = performance.now();
    for (let k = 0; k < days * 1440; k++) s.tick();
    appendFileSync(process.env.OUT!, `${process.env.TAG}\t${name}\t${((performance.now() - t0) / (days * 1440)).toFixed(4)}\n`);
  }
}, 1e9);
