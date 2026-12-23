/** KOMPLEKS-3 K3-1: automatic scouts use the traces the map already shows. */
import { describe, expect, it } from 'vitest';
import { nearestUnknown, sampleWorth } from '../src/sim/explore';
import { depositKnowledge } from '../src/sim/knowledge';
import { findBody } from '../src/sim/orbit';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { sectorCenter } from '../src/sim/coords';
import { autoSurveyHere } from '../src/sim/units';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { validateCommand } from '../src/sim/commands';

const setup = () => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k3-explore', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
  const g = s.state;
  const st = g.states[0]!;
  const b = findBody(g, g.homeBodyId)!;
  const u = g.units.find((x) => x.kind === 'scout' && x.owner === st.id)!;
  for (const q of b.sectors) {
    q.elevationM = b.seaLevelM + 100;
    q.surface = {};
  }
  const key = String(b.id);
  st.known![key] = Array.from({ length: 20 }, (_, i) => i);
  st.assayed![key] = [];
  u.angle = sectorCenter(10, b.sectors.length);
  u.autoSurvey = true;
  u.explore = true;
  g.units = [u];
  return { g, st, b, u, key };
};

describe('K3-1 automatic sampling', () => {
  it('a trace is sampled on the way, silent ground only when nothing else is left; the rule equals what the map shows', () => {
    const { g, st, b, u, key } = setup();
    b.sectors[11]!.surface = { gold: 500 };
    for (const i of [10, 11, 40]) {
      const k = depositKnowledge(g, st.id, b, b.sectors[i]!);
      expect(sampleWorth(st, b, i)).toBe(k.level !== 'detected' ? null : k.signal > 0 ? 'trace' : 'silent');
    }
    expect(autoSurveyHere(g, u)).toBe(false);
    u.angle = sectorCenter(11, b.sectors.length);
    expect(autoSurveyHere(g, u)).toBe(true);
    u.surveyEnd = -1;
    st.assayed![key] = [11];
    expect(autoSurveyHere(g, u)).toBe(false);
    // All seen and read but the silent tiles: now they are worth the visit (each sample earns its research points once).
    st.known![key] = b.sectors.map((q) => q.index);
    expect(nearestUnknown(g, u)).toMatchObject({ silent: true });
    u.angle = sectorCenter(10, b.sectors.length);
    expect(autoSurveyHere(g, u)).toBe(true);
    u.surveyEnd = -1;
    // The player may still order the analysis of silent ground by hand.
    u.angle = sectorCenter(10, b.sectors.length);
    u.explore = false;
    expect(validateCommand(g, { issuer: st.id, cmd: { type: 'survey', unitId: u.id } }).ok).toBe(true);
  });

  it('a trace nearer than the next unknown tile comes first, a farther one after it; unseen ore attracts nobody', () => {
    const { g, b, u } = setup();
    b.sectors[13]!.surface = { gold: 500 };
    expect(nearestUnknown(g, u).sector).toBe(13);
    b.sectors[13]!.surface = {};
    u.angle = sectorCenter(17, b.sectors.length);
    b.sectors[4]!.surface = { gold: 500 };
    expect(nearestUnknown(g, u).sector).toBe(20);
    // Ore on unseen ground must not steer the team (the nearest unknown tile is the same with and without it).
    b.sectors[60]!.surface = { gold: 1e6 };
    expect(nearestUnknown(g, u).sector).toBe(20);
  });
});
