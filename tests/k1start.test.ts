/** KOMPLEKS-1: the start settlement stands in legal complexes at every population; it is fed, powered, staffed and can grow. */
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { validateState } from '../src/persist/validate';
import { capacityOf, complexAtSlot, inSync, macroSlots, PYLON_QUOTA } from '../src/sim/macro';
import { colonyFlows } from '../src/sim/life';
import { depotRange, depotSectors, gridHour, suggestBuild } from '../src/sim/economy';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { testConfig } from './helpers';

const kinds: Record<string, () => SpeciesDesign> = {
  land: () => structuredClone(DEFAULT_SPECIES),
  aquatic: () => ({ ...structuredClone(DEFAULT_SPECIES), biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon[0]!, habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } }) as SpeciesDesign,
  amphibious: () => ({ ...structuredClone(DEFAULT_SPECIES), habitat: 'amphibious' }) as SpeciesDesign,
};
for (const [k, design] of Object.entries(kinds))
  for (const pop of [3000, 50000, 500000])
    describe(`KOMPLEKS-1 start ${k} ${pop}`, () => {
      const s = Session.fromConfig(testConfig({ seed: 'k1-start', species: { ...design(), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
      const st = s.state.states[0]!;
      const col = st.life!.colonies[0]!;
      const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
      const own = body.sectors.filter((q) => q.owner === st.id);
      it('every complex is within its slots and module places; free slots are left; nothing is legacy', () => {
        expect(validateState(s.state)).toEqual([]);
        for (const q of own) {
          expect(inSync(q)).toBe(true);
          expect(q.buildings.pylon ?? 0).toBeLessThanOrEqual(PYLON_QUOTA);
          for (const c of q.macro ?? []) {
            expect(c.legacy).toBeUndefined();
            expect(c.modules.length).toBeLessThanOrEqual(capacityOf(c));
            for (let i = c.slot; i < c.slot + c.width; i++) expect(macroSlots(body, q)[i]!.usable, `s${q.index} slot ${i}`).toBe(true);
          }
        }
        expect(own.reduce((a, q) => a + macroSlots(body, q).filter((v, i) => v.usable && !complexAtSlot(q, i)).length, 0)).toBeGreaterThan(0);
      });
      it('people keep their number, homes, food, life liquid, power and a depot; the next step is offered', () => {
        expect(own.reduce((a, q) => a + q.population, 0)).toBe(pop);
        const f = colonyFlows(s.state, st, col);
        expect(f.foodProd, 'food').toBeGreaterThanOrEqual(f.foodUse);
        expect(own.some((q) => (q.buildings.storage ?? 0) > 0) || pop < 20000).toBe(true);
        const g = gridHour(s.state, body, st, col, s.state.tick, false);
        expect(g.components.reduce((a, c) => a + c.genKw + c.capacity, 0)).toBeGreaterThan(0);
        expect(suggestBuild(s.state, st, col, f, own.map((q) => q.index), 'mixed')).toBeTruthy();
      });
      it('ten days without a player: no hunger crisis, the population does not collapse', () => {
        const p0 = own.reduce((a, q) => a + q.population, 0);
        for (let i = 0; i < 10 * 1440; i++) s.tick();
        expect(own.reduce((a, q) => a + q.population, 0)).toBeGreaterThan(p0 * 0.97);
        expect(validateState(s.state)).toEqual([]);
      });
    });

describe('KOMPLEKS-1 start on scattered land', () => {
  it('every lived-in tile of any start has a depot, or can be given a store, in range (nothing is unbuildable)', () => {
    let far = 0;
    for (let k = 0; k < 24; k++) {
      const s = Session.fromConfig(testConfig({ seed: `k1-far-${k}`, species: { ...kinds.land!(), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
      const st = s.state.states[0]!;
      const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
      const n = body.sectors.length;
      const lived = body.sectors.filter((q) => q.owner === st.id && q.population > 0);
      const depots = depotSectors(body, st.id);
      if (depots.length > 1) far++;
      for (const q of lived) expect(Math.min(...depots.map((d) => Math.min(Math.abs(d - q.index), n - Math.abs(d - q.index)))), `seed ${k} s${q.index}`).toBeLessThanOrEqual(2 * depotRange(n));
    }
    // The seeds do contain scattered starts.
    expect(far).toBeGreaterThan(0);
  });
});
