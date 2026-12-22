import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { sectorCapacity } from '../src/sim/economy';
import { slotSlope, slotCount } from '../src/sim/sites';
import { isOcean } from '../src/sim/coords';
const sp = (o: Partial<SpeciesDesign>): SpeciesDesign => { const d = { ...structuredClone(DEFAULT_SPECIES), name: 'S', ...o }; if (!('diet' in o)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null; return d; };
const SPEC: [string, SpeciesDesign][] = [
  ['karbon', sp({ name: 'Kara' })],
  ['metan', sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } })],
  ['bor', sp({ name: 'K', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } })],
  ['hibrit', sp({ name: 'Derin', biochem: 'carbonSilicon', solvent: 'formamide', habitat: 'subterranean', metabolism: 'chemotroph', diet: null })],
];
it('b0', () => {
  const out: unknown[] = [];
  for (const [name, d] of SPEC) for (const p of [3000, 50000, 500000]) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'f40-s', species: d, demoAssets: false, homeworld: 'fitted', startPopulation: p });
    for (const st of s.state.states) {
      const b = s.state.bodies.find((q) => q.id === st.life!.colonies[0]!.bodyId)!;
      const own = b.sectors.filter((q) => q.owner === st.id);
      const tot: Record<string, number> = {};
      for (const q of own) for (const [k, v] of Object.entries(q.buildings)) tot[k] = (tot[k] ?? 0) + (v as number);
      out.push({ name, p, st: st.id, n: b.sectors.length, r: Math.round(b.radiusKm), own: own.length, pop: own.filter((q) => q.population > 0).length, tot,
        sec: own.map((q) => ({ i: q.index, o: isOcean(b, q) ? 1 : 0, cap: sectorCapacity(b, q), p: q.population, steep: Array.from({ length: slotCount(b, q) }, (_, k) => Math.abs(slotSlope(b, q, k)) > 0.035 ? 1 : 0).reduce((a: number, c) => a + c, 0), b: q.buildings })) });
    }
  }
  writeFileSync(process.env.OUTF!, JSON.stringify(out));
}, 1e9);
