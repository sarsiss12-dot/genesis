/** BİLİM-2 A (KI-0080): a computer state only starts where its people can grow their own food; the player may still choose hunger, but is told. */
import { describe, expect, it } from 'vitest';
import { FOOD_LABOUR_MAX, foodLabour } from '../src/sim/life';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import type { GameState, PoliticalState } from '../src/sim/types';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';

const SEA = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign;
const LIGHT = (d: SpeciesDesign) => ({ ...structuredClone(d), metabolism: 'phototroph', diet: null }) as SpeciesDesign;
const world = (seed: string, d: SpeciesDesign, pop = 50000, stateCount = 4) => createWorld({ ...DEFAULT_CONFIG, seed, species: structuredClone(d), demoAssets: false, homeworld: 'fitted', startPopulation: pop, stateCount });
const work = (w: GameState, st: PoliticalState) => {
  const sp = w.species[st.speciesIndex]!;
  return foodLabour(sp.design, w.bodies.find((b) => b.id === sp.homeBodyId)!);
};
const people = (w: GameState, id: number) => w.bodies.reduce((a, b) => a + b.sectors.reduce((q, s) => q + (s.owner === id ? s.population : 0), 0), 0);

describe('BİLİM-2 A: starts that can feed themselves', () => {
  it('no computer state starts where food takes more workers than it can spare (worlds that had such states before)', () => {
    for (const [seed, d] of [['s2', SEA], ['l1-a', SEA], ['w0', SEA], ['w7', SEA], ['w32', SEA], ['w32', DEFAULT_SPECIES], ['w37', DEFAULT_SPECIES], ['w29', DEFAULT_SPECIES]] as const) {
      const w = world(seed, d);
      expect(w.states).toHaveLength(4);
      for (const st of w.states.slice(1)) expect(work(w, st), `${seed} ${st.id}`).toBeLessThanOrEqual(FOOD_LABOUR_MAX);
    }
  });

  it('the estimate is the work the start settlement really needs', () => {
    for (const [seed, d] of [['s2', SEA], ['k1-flow', DEFAULT_SPECIES], ['t1-b', DEFAULT_SPECIES]] as const) {
      const w = world(seed, d);
      for (const st of w.states) {
        const n = w.bodies.reduce((a, b) => a + b.sectors.reduce((q, s) => q + (s.owner === st.id ? (s.buildings.farm ?? 0) + (s.buildings.ranch ?? 0) : 0), 0), 0);
        // Farms are laid out for 115 % of the need, plus weather; the estimate is what the need itself takes.
        const real = (n * 300 * 1000) / (50000 * 0.6);
        expect(real / work(w, st), `${seed} ${st.id}`).toBeGreaterThan(0.75);
        expect(real / work(w, st), `${seed} ${st.id}`).toBeLessThan(1.6);
      }
    }
  });

  it('worlds whose states could always feed themselves are the same as before', () => {
    const w = world('k1-flow', DEFAULT_SPECIES);
    expect(w.species.map((s) => `${s.design.biochem}/${s.design.solvent}/${s.design.metabolism}/${s.design.habitat}@${w.bodies.find((b) => b.id === s.homeBodyId)!.name}`)).toEqual([
      'carbon/water/heterotroph/terrestrial@Home',
      'carbonSilicon/formamide/phototroph/aquatic@Planet 1',
      'carbon/water/phototroph/terrestrial@Home',
      'carbonSilicon/water/chemotroph/amphibious@Home',
    ]);
  });

  it('nothing is given: the state that used to die out grows from its own farms', () => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 's2', species: structuredClone(SEA), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, stateCount: 4 });
    const st = s.state.states[3]!;
    const food = st.life!.colonies[0]!.food;
    for (let k = 0; k < 12 * 1440; k++) s.tick();
    expect(people(s.state, st.id)).toBeGreaterThan(50000);
    // The start buffer is the one every state gets (three days); after twelve days it eats what it grows.
    expect(food).toBeLessThanOrEqual(3 * 1300 * 50);
    expect(st.life!.colonies[0]!.hunger).toBe(0);
  });

  it('a player who lives on light gets a bright enough start world where the system has one', () => {
    let better = 0;
    for (const seed of ['w37', 'w22', 'w8', 'w32', 'k1-flow', 's1']) {
      const w = world(seed, LIGHT(DEFAULT_SPECIES), 50000, 1);
      const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
      const old = world(seed, DEFAULT_SPECIES, 50000, 1);
      const was = old.bodies.find((b) => b.id === old.homeBodyId)!.climate!.fluxPermille;
      expect(home.climate!.fluxPermille).toBeGreaterThanOrEqual(Math.min(was, 500));
      if (was < 500 && home.climate!.fluxPermille >= 500) better++;
      if (was >= 500) expect(home.climate!.fluxPermille).toBe(was);
    }
    expect(better).toBeGreaterThan(0);
  });

  it('a hungry start stays possible for the player, and it is really hungry', () => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 's2', species: LIGHT(SEA), demoAssets: false, homeworld: 'fitted', startPopulation: 3000, stateCount: 1 });
    const st = s.state.states[0]!;
    expect(work(s.state, st)).toBeGreaterThan(1000);
    expect(people(s.state, st.id)).toBe(3000);
    for (let k = 0; k < 25 * 1440; k++) s.tick();
    expect(people(s.state, st.id)).toBeLessThan(2900);
  });
});
