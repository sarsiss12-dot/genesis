/** F6.3-05: habitat research paths — each habitat reaches its own energy/sensing/vehicle line without the other medium's chain. */
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { prereqsMet, TECH, TECHS, validateCatalog } from '../src/sim/research';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { testConfig } from './helpers';

type Kind = 'land' | 'aquatic' | 'amphibious';
const design = (k: Kind): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'T' };
  if (k === 'aquatic') Object.assign(d, { biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon[0], habitat: 'aquatic', anatomy: { ...d.anatomy, fins: 2, legs: 0 } });
  if (k === 'amphibious') d.habitat = 'amphibious';
  return d;
};
/** Everything researchable from `done` while never taking the banned entries. */
const closure = (done: readonly string[], banned: ReadonlySet<string>) => {
  const have = new Set(done);
  for (let changed = true; changed; ) {
    changed = false;
    for (const t of TECHS) if (!t.future && !have.has(t.id) && !banned.has(t.id) && prereqsMet([...have], t)) {
      have.add(t.id);
      changed = true;
    }
  }
  return have;
};

describe('F6.3-05 habitat research paths', () => {
  it('catalogue is a DAG with known ids (no cycles)', () => {
    expect(validateCatalog()).toEqual([]);
  });

  it('an aquatic species reaches every non-land technology without the land building chain', () => {
    const s = Session.fromConfig(testConfig({ seed: 'f63t', species: design('aquatic'), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
    const done = s.state.states[0]!.research!.done;
    expect(done).not.toContain('B_LAND_BUILD');
    const got = closure(done, new Set(['B_LAND_BUILD']));
    const missing = TECHS.filter((t) => !t.future && !got.has(t.id) && t.id !== 'B_LAND_BUILD' && t.id !== 'A_LAND_LIFE').map((t) => t.id);
    expect(missing).toEqual([]);
    // Its own energy and sensing: hydrothermal plant, storage, sonar, vehicles and flight (via sonar).
    for (const id of ['B_GEOTHERMAL', 'B_STORAGE', 'C_SONAR', 'C_VEHICLES', 'C_FLIGHT', 'B_UNDERGROUND']) expect(got.has(id), id).toBe(true);
  });

  it('a land species reaches every non-liquid technology without the subsea chain; crossing needs the life-support tech', () => {
    const s = Session.fromConfig(testConfig({ seed: 'f63t', species: design('land'), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
    const done = s.state.states[0]!.research!.done;
    const got = closure(done, new Set(['B_SUBSEA_BUILD']));
    const missing = TECHS.filter((t) => !t.future && !got.has(t.id) && t.id !== 'B_SUBSEA_BUILD' && t.id !== 'A_AQUA_LIFE').map((t) => t.id);
    expect(missing).toEqual([]);
    expect(TECH.get('A_AQUA_LIFE')!.req).toContain('B_SUBSEA_BUILD');
    expect(TECH.get('A_LAND_LIFE')!.req).toContain('B_LAND_BUILD');
    // Underground works from either medium (OR), never only the land one.
    expect(TECH.get('B_UNDERGROUND')!.anyOf.sort()).toEqual(['B_LAND_BUILD', 'B_SUBSEA_BUILD']);
  });
});
