/**
 * TERRAIN-1: starts and buildable ground of new species worlds, without a single tick.
 * 4 biochemistry/habitat examples x 3k/50k/500k starts x SEEDS seeds. Per start: tiles, usable slots,
 * free footprints of 1/2/3 slots, complexes, modules, legacy overflow, food margin, unserved tiles.
 * Usage: OUTF=bench/t1-start.json npx vitest run --config bench/vitest.config.ts bench/t1start.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { complexAtSlot, freeFoot, macroSlots } from '../src/sim/macro';
import { habitableSector } from '../src/sim/environment';
import { colonyFlows } from '../src/sim/life';
import { gridTopology } from '../src/sim/economy';
import { biomeOf } from '../src/sim/ecology';

const sp = (o: Partial<SpeciesDesign>): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'S', ...o };
  if (!('diet' in o)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
export const SPEC: [string, SpeciesDesign][] = [
  ['karbon-kara', sp({ name: 'Kara' })],
  ['metan-sucul', sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } })],
  ['bor-amfibi', sp({ name: 'K', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } })],
  ['hibrit-yeralti', sp({ name: 'Derin', biochem: 'carbonSilicon', solvent: 'formamide', habitat: 'subterranean', metabolism: 'chemotroph', diet: null })],
];
it('starts', () => {
  const out: Record<string, unknown>[] = [];
  for (const seed of (process.env.SEEDS ?? 'k1-flow,f40-s,t1-a,t1-b,t1-c').split(','))
    for (const [name, species] of SPEC)
      for (const pop of [3000, 50000, 500000]) {
        const s = createWorld({ ...DEFAULT_CONFIG, seed, species, demoAssets: false, homeworld: 'fitted', startPopulation: pop });
        for (const st of s.states) {
          const col = st.life!.colonies[0]!;
          const b = s.bodies.find((q) => q.id === col.bodyId)!;
          const own = b.sectors.filter((q) => q.owner === st.id);
          const lived = own.filter((q) => q.population > 0);
          const hab = b.sectors.filter((q) => habitableSector(s.species[st.speciesIndex]!.design, b, q.elevationM));
          const macro = own.flatMap((q) => q.macro ?? []);
          const usable = (list: typeof own) => list.reduce((a, q) => a + macroSlots(b, q).filter((v) => v.usable).length, 0);
          const f = colonyFlows(s, st, col);
          const biomes: Record<string, number> = {};
          for (const q of b.sectors) biomes[biomeOf(b, q)] = (biomes[biomeOf(b, q)] ?? 0) + 1;
          out.push({
            seed, name, pop, state: st.speciesIndex, own: own.length, lived: lived.length, livedUsable: usable(lived), habitable: hab.length, habUsable: usable(hab),
            free1: lived.reduce((a, q) => a + macroSlots(b, q).filter((v, k) => v.usable && !complexAtSlot(q, k)).length, 0),
            fits2: own.filter((q) => freeFoot(b, q, 2) !== null).length, fits3: own.filter((q) => freeFoot(b, q, 3) !== null).length,
            wide3Body: hab.filter((q) => freeFoot(b, { ...q, macro: undefined } as never, 3) !== null).length,
            complexes: macro.length, modules: macro.reduce((a, c) => a + c.modules.length, 0), legacy: macro.filter((c) => c.legacy).length,
            foodPermille: Math.round((f.foodProd * 1000) / Math.max(1, f.foodUse)), unconnected: gridTopology(b, st.id, col).unconnected.length, biomes,
          });
        }
      }
  writeFileSync(process.env.OUTF ?? 'bench/t1-start.json', JSON.stringify(out, null, 1));
  const sum = (rows: typeof out, k: string) => rows.reduce((a, r) => a + (r[k] as number), 0);
  for (const pop of [3000, 50000, 500000]) for (const [name] of SPEC) {
    const r = out.filter((q) => q.pop === pop && q.name === name && q.state === 0);
    console.log(pop, name, ['own', 'lived', 'livedUsable', 'habitable', 'habUsable', 'free1', 'fits2', 'fits3', 'wide3Body', 'complexes', 'modules', 'legacy', 'unconnected'].map((k) => `${k}=${(sum(r, k) / r.length).toFixed(1)}`).join(' '), 'food', Math.min(...r.map((q) => q.foodPermille as number)));
  }
  const ai = out.filter((q) => q.state !== 0);
  console.log('AI', ai.length, 'legacy', ai.filter((q) => (q.legacy as number) > 0).length, 'free1', sum(ai, 'free1') / ai.length, 'fits3', sum(ai, 'fits3') / ai.length, 'minfood', Math.min(...ai.map((q) => q.foodPermille as number)));
}, 1e9);
