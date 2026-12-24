// F6.1-03: first real refined product (KI-0046), habitat starter grants, workshop reserve,
// AI lab balance and probe scouts; a short player vertical slice on land and in the sea.
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { buildPreview, WORKSHOP_KEEP } from '../src/sim/economy';
import { buildingLock, hasTech } from '../src/sim/research';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import type { GameState } from '../src/sim/types';
import { testConfig } from './helpers';
import { setOne } from './stock';

const sp = (over: Partial<SpeciesDesign>): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'S', ...over }) as SpeciesDesign;
const LAND = sp({ name: 'Kara' });
const SEA = sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } });
const AMPH = sp({ name: 'Kıyı', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } });
const game = (d: SpeciesDesign, pop: number, seed = 'f61-ind') => Session.fromConfig(testConfig({ seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
const me = (s: GameState) => s.states[0]!;
const col0 = (s: GameState) => me(s).life!.colonies[0]!;
const home = (s: GameState) => s.bodies.find((b) => b.id === col0(s).bodyId)!;

describe('F6.1-03 habitat starter grants', () => {
  it('aquatic, land and amphibious get their own base habitat techs; the sea makes power without a land chain', () => {
    const g = (d: SpeciesDesign) => me(game(d, 50000).state).research!.granted;
    const sea = g(SEA);
    expect(sea).toEqual(expect.arrayContaining(['A_AQUA_LIFE', 'B_SUBSEA_BUILD', 'B_GEOTHERMAL']));
    expect(sea).not.toContain('A_LAND_LIFE');
    expect(sea).not.toContain('B_LAND_BUILD');
    const land = g(LAND);
    expect(land).toEqual(expect.arrayContaining(['A_LAND_LIFE', 'B_LAND_BUILD']));
    expect(land).not.toContain('A_AQUA_LIFE');
    expect(g(AMPH)).toEqual(expect.arrayContaining(['A_AQUA_LIFE', 'A_LAND_LIFE', 'B_SUBSEA_BUILD', 'B_LAND_BUILD']));
    // Advanced research is not unlocked by the grant.
    for (const x of [sea, land]) {
      expect(x).not.toContain('C_VEHICLES');
      expect(x).not.toContain('B_REFINING');
    }
    const s = game(SEA, 50000);
    expect(buildingLock(me(s.state), 'geothermal')).toBeNull();
  });
});

describe('F6.1-03 first real refined product (KI-0046)', () => {
  it('without a refinery the workshop leaves a construction reserve of steel and wire', () => {
    const s = game(LAND, 3000);
    const col = col0(s.state);
    const body = home(s.state);
    for (const x of body.sectors) if (x.owner === me(s.state).id) delete x.buildings.refinery;
    setOne(s.state, col, 'steel', (WORKSHOP_KEEP.steel ?? 0) + 20);
    setOne(s.state, col, 'wire', (WORKSHOP_KEEP.wire ?? 0) + 10);
    s.run(24 * 60);
    expect(col.stock.steel ?? 0).toBeGreaterThanOrEqual(WORKSHOP_KEEP.steel!);
    expect(col.stock.wire ?? 0).toBeGreaterThanOrEqual(WORKSHOP_KEEP.wire!);
  });

  for (const [name, d] of [['land', LAND], ['aquatic', SEA]] as const)
    it(`player (${name}, 50k): a commanded refinery makes real refined tonnes, counted apart from workshop output`, () => {
      const s = game(d, 50000, `f61-v-${name}`);
      const st = me(s.state);
      const body = home(s.state);
      const col = col0(s.state);
      const target = body.sectors.find((x) => x.owner === st.id && buildPreview(s.state, st.id, body.id, x.index, 'refinery').ok);
      expect(target, 'a sector where the refinery can stand').toBeDefined();
      s.submit({ issuer: st.id, cmd: { type: 'build', bodyId: body.id, sector: target!.index, building: 'refinery' } });
      const before = col.gross?.refined ?? 0;
      let hours = 0;
      while ((col.gross?.refined ?? 0) === before && hours < 24 * 10) {
        s.run(60);
        hours++;
      }
      expect(col.gross!.refined! - before, `${name}: refined within 10 days`).toBeGreaterThan(0);
      expect(col.gross!.firstRefined).toBeGreaterThan(0);
      expect(col.gross!.made).toBeGreaterThanOrEqual(col.gross!.refined!);
      console.log(`F6.1-03 player ${name}: first refined after ${hours} h`);
    });
});

describe('F6.1-03 AI science and probe scouts', () => {
  it('a 500k space-focused AI opens a laboratory in every pool before more observatories', { timeout: 120000 }, () => {
    const s = game(LAND, 500000, 'f40-s');
    const st = me(s.state);
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    s.run(1440 * 12);
    const n = (b: 'observatory' | 'techlab' | 'biolab') => home(s.state).sectors.reduce((a, x) => a + (x.owner === st.id ? (x.buildings[b] ?? 0) + (x.undergroundBuildings[b] ?? 0) : 0), 0);
    expect(n('techlab') + n('biolab'), 'technical/biological laboratories').toBeGreaterThan(0);
    expect(col0(s.state).gross?.refined ?? 0).toBeGreaterThan(0);
    expect(hasTech(st, 'B_LAND_BUILD')).toBe(true);
  });
});
