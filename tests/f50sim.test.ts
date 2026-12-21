// F5.0 focused tests: start energy buffer (KI-0038), layer link contract (KI-0040),
// gross production ledger (KI-0039), research, knowledge and discovery.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { colonyFlows, DAY_TICKS } from '../src/sim/life';
import { BATTERY_KWH, gridHour, gridTopology, hasLayerPort, START_BATTERIES } from '../src/sim/economy';
import type { GameState, Sector } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';
import { testConfig } from './helpers';

export const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
export const game = (d: SpeciesDesign = sp(), pop = 50000, seed = 'f40') => Session.fromConfig(testConfig({ seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
export const run = (s: Session, ticks: number) => {
  const ev: TickEvent[] = [];
  for (let i = 0; i < ticks; i++) ev.push(...s.tick());
  return ev;
};
const me = (s: GameState) => s.states[0]!;
const myCol = (s: GameState) => me(s).life!.colonies[0]!;
const homeOf = (s: GameState) => s.bodies.find((b) => b.id === myCol(s).bodyId)!;
const owned = (s: GameState) => homeOf(s).sectors.filter((x) => x.owner === me(s).id);

describe('F5.0-01 economy closure', () => {
  it('KI-0038: a sunlit start has charged batteries and serves its industry through the first nights', () => {
    for (const pop of [3000, 50000]) {
      const s = game(sp(), pop);
      const col = myCol(s.state);
      const bat = owned(s.state).reduce((a, x) => a + (x.buildings.battery ?? 0), 0);
      expect(bat).toBe(START_BATTERIES);
      expect(Object.values(col.charge).reduce((a, v) => a + v, 0)).toBe(bat * BATTERY_KWH);
      let short = 0;
      let night = 0;
      for (let h = 0; h < 72; h++) {
        run(s, 60);
        const st = me(s.state);
        const f = colonyFlows(s.state, st, col);
        const g = gridHour(s.state, homeOf(s.state), st, col, s.state.tick, false, f.staffing.industry);
        for (const c of g.components) {
          if (c.genKw < c.demandKw) night++;
          if (c.servedKw < c.demandKw) short++;
        }
      }
      expect(night, `pop ${pop}: hours with generation below demand`).toBeGreaterThan(0);
      expect(short, `pop ${pop}: hours with unserved demand`).toBe(0);
    }
  });

  it('KI-0040: underground power needs a port (pylon) in its sector; same sector alone gives nothing', () => {
    const s = game(sp(), 50000);
    const st = me(s.state);
    const col = myCol(s.state);
    const body = homeOf(s.state);
    const node = owned(s.state).find((x) => (x.buildings.solar ?? 0) + (x.buildings.geothermal ?? 0) > 0)!;
    // An underground mine in a sector next to the grid node, no pylon there.
    const sec = body.sectors[(node.index + 1) % body.sectors.length]! as Sector;
    sec.owner = st.id;
    delete sec.buildings.pylon;
    delete sec.undergroundBuildings.pylon;
    sec.undergroundBuildings.mine = 1;
    let topo = gridTopology(body, st.id, col);
    expect(hasLayerPort(sec)).toBe(false);
    expect(topo.unconnected).toContain(sec.index);
    expect(topo.undergroundComp.has(sec.index)).toBe(false);
    // A surface mine there is served directly (within reach of the node).
    sec.buildings.mine = 1;
    topo = gridTopology(body, st.id, col);
    expect(topo.sectorComp.has(sec.index)).toBe(true);
    expect(topo.undergroundComp.has(sec.index)).toBe(false);
    // Port: a pylon in the sector carries the surface grid down the shaft.
    sec.undergroundBuildings.pylon = 1;
    topo = gridTopology(body, st.id, col);
    expect(topo.undergroundComp.get(sec.index)).toBe(topo.sectorComp.get(sec.index));
    expect(topo.unconnected).not.toContain(sec.index);
    // An underground island: its own geothermal serves it without a port, but does not feed the surface.
    delete sec.undergroundBuildings.pylon;
    delete sec.buildings.mine;
    sec.undergroundBuildings.geothermal = 1;
    topo = gridTopology(body, st.id, col);
    const ci = topo.undergroundComp.get(sec.index)!;
    expect(ci).toBeDefined();
    expect(topo.comps[ci]!.ent.every((e) => e.layer === 'underground')).toBe(true);
  });

  it('KI-0039: gross production ledger counts extraction and recipe output, independent of the net stock', () => {
    const s = game(sp(), 3000);
    const col = myCol(s.state);
    run(s, 2 * DAY_TICKS);
    const g = col.gross;
    expect(g, 'a mine works from day 1').toBeDefined();
    expect(g!.mined).toBeGreaterThan(0);
    expect(g!.firstMined).toBeGreaterThan(0);
    expect(g!.firstMined).toBeLessThanOrEqual(2 * DAY_TICKS);
  });
});
