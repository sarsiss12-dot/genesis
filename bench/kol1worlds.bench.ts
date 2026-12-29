/** KOLONİ-1 A: which bodies a people could live on beside its home, by the rules in force (raw generation; nothing is played). */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { assess } from '../src/sim/environment';
import { bodyGm } from '../src/sim/physics';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const sea: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };
const coast: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
const P = { land: DEFAULT_SPECIES, sea, coast };
it('worlds', () => {
  const out: string[] = [];
  const seeds = (process.env.SEEDS ?? 'c,s2,k6,q38,k7,s11').split(',');
  for (const seed of seeds) for (const [name, sp] of Object.entries(P)) {
    const S = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(sp), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, stateCount: 1, meteorsPerDay: 0 }).state;
    const home = S.bodies.find((b) => b.id === S.homeBodyId)!;
    for (const b of S.bodies) {
      if (b.kind === 'star' || (b.kind === 'asteroid' && b.family !== 'captured')) continue;
      const a = assess(sp, b, b.climate);
      const c = b.climate;
      out.push([seed, name, b.id === home.id ? 'HOME' : b.orbit?.parentId === home.id ? 'moon' : b.kind, b.name, b.surfaceKind, `r${Math.round(b.radiusKm)}`, `g${((1000 * bodyGm(b)) / b.radiusKm ** 2).toFixed(2)}`, `atm${Math.round(b.atmosphereKm)}`, `T${c?.tempK}`, `flux${c?.fluxPermille}`, `liq:${c?.liquid ?? '-'}`, `life:${c?.life ?? '-'}`, `sec${b.sectors.length}`, `hab${a.habitability}`, a.blocking.join(' / ')].join('\t'));
    }
  }
  writeFileSync(process.env.OUT ?? 'bench/koloni1/worlds.tsv', out.join('\n') + '\n');
}, 600_000);
