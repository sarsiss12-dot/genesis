/**
 * ENDÜSTRİ-2.1: how often a colony changes the recipe of a class. Natural AI colony, DAYS days; an hour's recipe of a
 * class is the one that made the most of it, a switch is a change against the last hour in which the class was made.
 * Usage: KIND=aquatic POP=500000 SEED=k1-flow DAYS=60 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/e21switch.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { lastStep } from '../src/sim/economy';
import { PROCESS } from '../src/sim/processes';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
it('switches', () => {
  const e = process.env;
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: e.SEED ?? 'k1-flow', species: KINDS[e.KIND ?? 'land']!, demoAssets: false, homeworld: 'fitted', startPopulation: Number(e.POP ?? 500000), mineralAbundance: Number(e.ABUNDANCE ?? 50) });
  const st = s.state.states[0]!;
  s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const col = st.life!.colonies[0]!;
  const last: Record<string, string> = {};
  const switches: Record<string, number> = {};
  const hours: Record<string, number> = {};
  const days = Number(e.DAYS ?? 60);
  for (let h = 0; h < days * 24; h++) {
    for (let k = 0; k < 60; k++) s.tick();
    const made: Record<string, Record<string, number>> = {};
    for (const fp of lastStep(col)?.plan?.facilities ?? []) for (const x of fp.batches) {
      const p = PROCESS.get(x.process)!;
      if (x.n > 0) (made[p.out] ??= {})[p.id] = (made[p.out]![p.id] ?? 0) + x.n * p.amount;
    }
    for (const [m, by] of Object.entries(made)) {
      const top = Object.entries(by).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0];
      if (last[m] && last[m] !== top) switches[m] = (switches[m] ?? 0) + 1;
      last[m] = top;
      hours[m] = (hours[m] ?? 0) + 1;
    }
  }
  writeFileSync(e.OUT!, JSON.stringify({ kind: e.KIND, pop: Number(e.POP), seed: e.SEED ?? 'k1-flow', days, total: Object.values(switches).reduce((a, v) => a + v, 0), switches, hours }, null, 1));
}, 1e9);
