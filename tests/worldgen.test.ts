import { describe, expect, it } from 'vitest';
import { createWorld, validateConfig } from '../src/sim/worldgen';
import { hashState } from '../src/sim/session';
import { isOcean } from '../src/sim/coords';
import { testConfig } from './helpers';

describe('world generation', () => {
  it('same seed -> identical canonical hash; different seed -> different', () => {
    const a = hashState(createWorld(testConfig()));
    const b = hashState(createWorld(testConfig()));
    const c = hashState(createWorld(testConfig({ seed: 'other' })));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('validates population range 3,000..500,000', () => {
    expect(validateConfig(testConfig({ startPopulation: 2999 }))).not.toEqual([]);
    expect(validateConfig(testConfig({ startPopulation: 3000 }))).toEqual([]);
    expect(validateConfig(testConfig({ startPopulation: 500000 }))).toEqual([]);
    expect(validateConfig(testConfig({ startPopulation: 500001 }))).not.toEqual([]);
    expect(validateConfig(testConfig({ startPopulation: 3000.5 }))).not.toEqual([]);
    expect(() => createWorld(testConfig({ startPopulation: 100 }))).toThrow(/startPopulation/);
  });

  it.each([
    ['state', 3000],
    ['state', 500000],
    ['planet', 3001],
    ['planet', 499999],
  ] as const)('population scope %s with %i distributes exactly', (scope, pop) => {
    for (const stateCount of [1, 2, 3, 4]) {
      const w = createWorld(testConfig({ populationScope: scope, startPopulation: pop, stateCount }));
      const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
      const total = home.sectors.reduce((s, x) => s + x.population, 0);
      expect(total).toBe(scope === 'state' ? pop * stateCount : pop);
      for (const st of w.states) {
        const owned = home.sectors.filter((s) => s.owner === st.id);
        expect(owned.some((s) => !isOcean(home, s) && s.population > 0)).toBe(true);
        // population only on land
        for (const s of owned) if (isOcean(home, s)) expect(s.population).toBe(0);
      }
    }
  });

  it.each([1, 2, 3] as const)('generates %i star(s); ids unique, sorted, parents first', (starCount) => {
    const w = createWorld(testConfig({ starCount, planetCount: 6, maxMoonsPerPlanet: 3 }));
    expect(w.bodies.filter((b) => b.kind === 'star')).toHaveLength(starCount);
    const ids = [...w.bodies.map((b) => b.id), ...w.states.map((s) => s.id), ...w.units.map((u) => u.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.max(...ids)).toBeLessThan(w.nextId);
    const seen = new Set<number>();
    for (const b of w.bodies) {
      if (b.orbit?.parentId != null) expect(seen.has(b.orbit.parentId)).toBe(true);
      seen.add(b.id);
    }
    for (let i = 1; i < w.bodies.length; i++) expect(w.bodies[i]!.id).toBeGreaterThan(w.bodies[i - 1]!.id);
    for (let i = 1; i < w.units.length; i++) expect(w.units[i]!.id).toBeGreaterThan(w.units[i - 1]!.id);
  });

  it('starts as an agricultural settled civilisation (farms + housing, no launch infrastructure)', () => {
    const w = createWorld(testConfig());
    const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
    const populated = home.sectors.filter((s) => s.population > 0);
    expect(populated.length).toBeGreaterThan(0);
    for (const s of populated) {
      expect(s.buildings.farm).toBeGreaterThan(0);
      expect(s.buildings.launchpad ?? 0).toBe(0);
    }
  });
});
