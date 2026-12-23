/** ENDÜSTRİ-1: what the ground of many worlds holds. Pure generation, no play. env: SEEDS (count), OUT. */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { FAMILIES, FAMILY_IDS, comesWith } from '../src/sim/ores';
import type { Body, GameState, Resource } from '../src/sim/types';

const N = Number(process.env.SEEDS ?? 200);
const q = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]! : 0);
interface Row { worlds: number; with: number; veins: number; tiles: number; tonnes: number; t: number[]; g: number[]; d: number[]; open: number; deep: number; side: number }
const blank = (): Row => ({ worlds: 0, with: 0, veins: 0, tiles: 0, tonnes: 0, t: [], g: [], d: [], open: 0, deep: 0, side: 0 });

it('geology', () => {
  const sets: Record<string, Record<string, Row>> = {};
  const add = (set: string, b: Body) => {
    const m = (sets[set] ??= Object.fromEntries([...FAMILY_IDS, 'gold', 'iridium', 'platinum'].map((f) => [f, blank()])));
    for (const f of Object.keys(m) as Resource[]) {
      const r = m[f]!;
      r.worlds++;
      r.tiles += b.sectors.length;
      const vs = (b.veins ?? []).filter((v) => v.resource === f);
      if (vs.length) r.with++;
      for (const v of vs) {
        const t = v.sectors.reduce((a, i) => a + ((v.layer === 'surface' ? b.sectors[i]!.surface : b.sectors[i]!.underground)[f] ?? 0), 0);
        r.veins++;
        r.tonnes += t;
        r.t.push(t);
        r.g.push(v.ore!.g);
        if (v.layer === 'surface') r.open++;
        else { r.d.push(v.form!.d0); if (v.form!.d0 >= 1200) r.deep++; }
        for (const [o, share] of v.ore!.with ?? []) if (m[o]) m[o]!.side += comesWith(v.ore!, share, t);
      }
    }
  };
  const home = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;
  for (let k = 0; k < N; k++)
    for (const a of [50, 100, 200]) {
      const s = createWorld({ ...DEFAULT_CONFIG, seed: `geo-${k}`, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, mineralAbundance: a });
      add(`home ${a}`, home(s));
      if (a === 100) for (const b of s.bodies) if (b.surfaceKind === 'rocky' && b.sectors.length && b.id !== s.homeBodyId) add(b.kind === 'asteroid' ? 'asteroids' : 'other bodies', b);
    }
  const out = Object.fromEntries(Object.entries(sets).map(([set, m]) => [set, Object.fromEntries(Object.entries(m).map(([f, r]) => [f, {
    weight: FAMILIES[f as keyof typeof FAMILIES]?.weight ?? 0, worlds: r.worlds, absentPct: Math.round(1000 * (1 - r.with / r.worlds)) / 10, veinsPer64: Math.round((6400 * r.veins) / r.tiles) / 100,
    tonnesPerTile: Math.round((10 * r.tonnes) / r.tiles) / 10, veinT: [q(r.t, 0.1), q(r.t, 0.5), q(r.t, 0.9)], gradePct: [0.1, 0.5, 0.9].map((p) => q(r.g, p) / 10000), depthM: [0.1, 0.5, 0.9].map((p) => q(r.d, p)),
    openPct: Math.round((100 * r.open) / Math.max(1, r.veins)), deepPct: Math.round((100 * r.deep) / Math.max(1, r.veins)), asPartPerTile: Math.round((100 * r.side) / r.tiles) / 100,
  }]))]));
  writeFileSync(process.env.OUT ?? 'bench/e1/geology.json', JSON.stringify({ seeds: N, sets: out }, null, 1));
  for (const [set, m] of Object.entries(out)) {
    process.stderr.write(`\n${set}\n`);
    for (const [f, r] of Object.entries(m)) process.stderr.write(`${f.padEnd(10)} w${String(r.weight).padStart(4)} absent ${String(r.absentPct).padStart(5)}% veins/64 ${r.veinsPer64} t/tile ${r.tonnesPerTile} vein ${r.veinT} grade ${r.gradePct} d ${r.depthM} open ${r.openPct} deep ${r.deepPct} part ${r.asPartPerTile}\n`);
  }
}, 1e9);
