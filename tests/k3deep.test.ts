/** KOMPLEKS-3 K3-1 (KI-0068): an AI colony whose known surface ore runs out goes underground with the player's means. */
import { describe, expect, it } from 'vitest';
import { deepStep } from '../src/sim/aiDeep';
import { validateCommand } from '../src/sim/commands';
import { colonyFlows } from '../src/sim/life';
import { findBody } from '../src/sim/orbit';
import { hasTech } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { validateState } from '../src/persist/validate';
import { isOcean } from '../src/sim/coords';
import { RESOURCES, type Resource } from '../src/sim/types';

/**
 * Isolation, not a natural game: every surface deposit of the body is removed, so the colony has to look below. What
 * lies underground is the world's own geology; technology, scans, galleries and mines are left to the AI.
 */
const world = () => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k3-deep-2', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, stateCount: 2 });
  const st = s.state.states[0]!;
  s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const col = st.life!.colonies[0]!;
  const b = findBody(s.state, col.bodyId)!;
  for (const q of b.sectors) q.surface = {};
  b.veins = b.veins!.filter((v) => v.layer === 'underground');
  st.known![String(b.id)] = b.sectors.map((q) => q.index);
  st.assayed![String(b.id)] = b.sectors.map((q) => q.index);
  return { s, st, col, b };
};

describe('K3-1 AI underground mining', () => {
  it('research, scan, gallery and mine follow from the known shortage; every step is an ordinary command', () => {
    const { s, st, col, b } = world();
    const seen: string[] = [];
    let dug = 0;
    for (let d = 0; d < 60 && !dug; d++) {
      for (let k = 0; k < 1440; k++) {
        const events = s.tick();
        if (!seen.includes('tech') && hasTech(st, 'B_DEEP_SURVEY')) seen.push('tech');
        for (const e of events) {
          if (e.type === 'commandRejected' && e.issuer === st.id) seen.push(`REJECTED ${e.commandType}: ${e.reason}`);
          if (e.type === 'surveyDone' && e.stateId === st.id && e.layer === 'underground') seen.push('scan');
        }
      }
      dug = b.sectors.reduce((a, q) => a + (q.owner === st.id ? (q.undergroundBuildings.mine ?? 0) : 0), 0);
    }
    expect(seen.filter((x) => x.startsWith('REJECTED'))).toEqual([]);
    expect(seen.indexOf('tech')).toBeLessThan(seen.indexOf('scan'));
    expect(dug).toBeGreaterThan(0);
    // Each mine stands where the own scan has read ore, and it really digs there.
    const q = b.sectors.find((x) => x.owner === st.id && x.undergroundBuildings.mine)!;
    const sum = () => b.sectors.reduce((a, x) => a + RESOURCES.reduce((y, r) => y + (x.underground[r] ?? 0), 0), 0);
    expect(st.deep![String(b.id)]!.some((i) => Math.min(Math.abs(i - q.index), b.sectors.length - Math.abs(i - q.index)) <= 1)).toBe(true);
    const before = sum();
    s.run(3 * 1440);
    expect(sum()).toBeLessThan(before);
    void col;
    expect(validateState(s.state)).toEqual([]);
  }, 60000);

  it('hidden ore changes no decision, and a scan is asked for before anything is dug', () => {
    const { s, st, col, b } = world();
    st.research!.done = [...new Set([...st.research!.done, 'B_GEOLOGY', 'B_GEO_SURVEY', 'B_UNDERGROUND', 'B_DEEP_SURVEY'])].sort();
    const short: Resource[] = ['iron'];
    const step = () => deepStep(s.state, st, col, colonyFlows(s.state, st, col), short);
    const a = step();
    expect(a?.cmd?.type).toBe('assign');
    for (const q of b.sectors) q.underground = { iron: 9e6 };
    expect(step()).toEqual(a);
    for (const q of b.sectors) q.underground = {};
    expect(step()).toEqual(a);
    // Everything scanned and empty: nothing to dig, no command at all.
    st.deep = { [String(b.id)]: b.sectors.map((q) => q.index) };
    expect(step()).toBeNull();
    // Read ore: a gallery first, on own land, by the player's rules.
    const q = b.sectors.find((x) => x.owner === st.id && !isOcean(b, x) && x.undergroundDepthM >= 500)!;
    q.underground = { iron: 50000 };
    b.veins = [];
    const dig = step();
    expect(dig?.cmd?.type).toBe('excavate');
    expect(validateCommand(s.state, { issuer: st.id, cmd: dig!.cmd! }).ok).toBe(true);
  });
});
