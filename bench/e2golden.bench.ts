/**
 * ENDÜSTRİ-2A-1: state hashes of natural flows. The recipe data moved to the Process model: the same seed must give
 * the same state as the code before (ENDÜSTRİ-1). Usage: OUT=x.json npx vitest run --config bench/vitest.config.ts bench/e2golden.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { canonicalHash } from '../src/sim/canonical';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const sp = (over: Partial<SpeciesDesign>): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), ...over });
const RUNS: [string, SpeciesDesign, number][] = [
  ['g-land', sp({}), 3000],
  ['g-aqua', sp({ biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } }), 50_000],
  ['g-boron', sp({ biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } }), 50_000],
  ['g-big', sp({}), 500_000],
];
it('golden', () => {
  const out = RUNS.map(([seed, species, pop]) => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species, demoAssets: false, homeworld: 'fitted', startPopulation: pop, stateCount: 3 });
    const days = [10, 40].map((d, k) => (s.run((d - (k ? 10 : 0)) * 1440), canonicalHash(s.state)));
    return { seed, pop, days, made: s.state.states.map((st) => st.life!.colonies.map((c) => c.gross)) };
  });
  writeFileSync(process.env.OUT ?? 'bench/e2/golden.json', JSON.stringify(out, null, 1));
}, 1e9);
