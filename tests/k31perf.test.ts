/** KOMPLEKS-3.1 A5: the fast paths give what the plain rules give. */
import { describe, expect, it } from 'vitest';
import { inSync, projection } from '../src/sim/macro';
import { techRate, TECHS } from '../src/sim/research';
import { DEFAULT_SPECIES, effectSources, speciesEffects } from '../src/sim/species';
import { BUILDING_TYPES, type PoliticalState } from '../src/sim/types';
import { Session } from '../src/sim/session';
import { testConfig } from './helpers';

describe('K3.1-A5 fast paths', () => {
  it('species effects follow a design that is edited in place', () => {
    const d = structuredClone(DEFAULT_SPECIES);
    const a = speciesEffects(d);
    expect(speciesEffects(d)).toBe(a);
    d.metabolism = 'chemotroph';
    expect(speciesEffects(d)).toEqual(speciesEffects(structuredClone(d)));
    d.anatomy.legs += 2;
    d.anatomy.size = 'large';
    expect(speciesEffects(d)).toEqual(speciesEffects(structuredClone(d)));
    expect(effectSources(d).length).toBeGreaterThan(0);
  });
  it('technology rates follow the list, grown in place or replaced', () => {
    const st = { research: { done: [] as string[] } } as unknown as PoliticalState;
    const plain = () => 1000 + TECHS.filter((t) => st.research!.done.includes(t.id)).flatMap((t) => t.effects).reduce((a, e) => a + (e.kind === 'rate' && e.target === 'survey' ? e.permille : 0), 0);
    expect(techRate(st, 'survey')).toBe(1000);
    for (const t of TECHS) {
      st.research!.done.push(t.id);
      st.research!.done.sort();
      expect(techRate(st, 'survey')).toBe(plain());
    }
    st.research!.done = ['B_GEOLOGY'];
    expect(techRate(st, 'survey')).toBe(plain());
  });
  it('the count check of a tile equals the comparison with its projection', () => {
    const s = Session.fromConfig(testConfig({ seed: 'k31-sync', species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
    const plain = (q: Parameters<typeof inSync>[0]) => BUILDING_TYPES.every((t) => t === 'pylon' || (projection(q)[t] ?? 0) === (q.buildings[t] ?? 0));
    let seen = 0;
    for (const b of s.state.bodies) for (const q of b.sectors) {
      expect(inSync(q)).toBe(plain(q));
      if (!q.macro?.length) continue;
      seen++;
      q.buildings.farm = (q.buildings.farm ?? 0) + 1;
      expect(inSync(q)).toBe(false);
      q.macro = [];
      expect(inSync(q)).toBe(plain(q));
    }
    expect(seen).toBeGreaterThan(0);
  });
});
