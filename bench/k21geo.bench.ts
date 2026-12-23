/**
 * KOMPLEKS-2.1: numbers of the new geology without a tick: seeds x abundance settings. Per start body: empty tiles,
 * tiles with exposed / buried deposits, veins, tonnes by resource, the first mine's reach and the nearest
 * unanalysed surface deposit outside the start knowledge.
 * Usage: OUTF=bench/k21-geology.json npx vitest run --config bench/vitest.config.ts bench/k21geo.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { ABUNDANCE_STEPS } from '../src/sim/geology';
import { mineOptions } from '../src/sim/mining';
import { RESOURCES } from '../src/sim/types';
import { SPEC } from './t1start.bench';

it('geology', () => {
  const rows: Record<string, unknown>[] = [];
  for (const seed of ['k1-flow', 'f40-s', 't1-a', 't1-b', 't1-c', 'k21-a', 'k21-b', 'k21-c'])
    for (const [name, species] of SPEC)
      for (const a of name === SPEC[0]![0] ? ABUNDANCE_STEPS : [50, 100, 200]) {
        const w = createWorld({ ...DEFAULT_CONFIG, seed, species, demoAssets: false, homeworld: 'fitted', startPopulation: 50000, mineralAbundance: a });
        const b = w.bodies.find((x) => x.id === w.homeBodyId)!;
        const st = w.states[0]!;
        const n = b.sectors.length;
        const sum = (l: 'surface' | 'underground') => Object.fromEntries(RESOURCES.map((r) => [r, b.sectors.reduce((x, q) => x + (q[l][r] ?? 0), 0)]));
        const mine = b.sectors.find((q) => q.owner === st.id && (q.buildings.mine ?? 0) > 0)!;
        const ring = (i: number, k: number) => Math.min((i - k + n) % n, (k - i + n) % n);
        const known = st.assayed![String(b.id)]!;
        const next = b.sectors.filter((q) => !known.includes(q.index) && Object.keys(q.surface).length).map((q) => ring(q.index, mine.index)).sort((x, y) => x - y);
        const surface = sum('surface');
        const deep = sum('underground');
        rows.push({
          seed, name, a, n, veins: b.veins!.length,
          surfTiles: b.sectors.filter((q) => Object.keys(q.surface).length).length,
          deepTiles: b.sectors.filter((q) => Object.keys(q.underground).length).length,
          empty: b.sectors.filter((q) => !Object.keys(q.surface).length && !Object.keys(q.underground).length).length,
          total: Object.values(surface).reduce((x, y) => x + y, 0) + Object.values(deep).reduce((x, y) => x + y, 0),
          surface, deep, next: next.slice(0, 3),
          mine: mineOptions(w, st, b, mine.index, 'surface').map((o) => `${o.res}:${o.tonnes}@${o.dist}`),
        });
      }
  writeFileSync(process.env.OUTF ?? 'bench/k21-geology.json', JSON.stringify(rows, null, 1));
  const other = createWorld({ ...DEFAULT_CONFIG, seed: 'k1-flow', species: SPEC[0]![1], demoAssets: false, homeworld: 'fitted' });
  writeFileSync('bench/k21-bodies.json', JSON.stringify(other.bodies.filter((b) => b.surfaceKind === 'rocky').map((b) => [b.kind, b.sectors.length, (b.veins ?? []).length, [...new Set((b.veins ?? []).map((v) => v.resource))].join(' ')])));
}, 1e9);
