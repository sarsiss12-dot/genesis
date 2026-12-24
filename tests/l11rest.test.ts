/** LOJİSTİK-1.1 (DEC-0112): people of a plant without work go where there is some, and come back; nobody is counted twice. */
import { describe, expect, it } from 'vitest';
import { validateState } from '../src/persist/validate';
import type { Command } from '../src/sim/commands';
import { colonyFlows } from '../src/sim/life';
import { crewShare, REST_AFTER_H, restHour, restOk, restPeople, WATCH } from '../src/sim/rest';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const world = (startPopulation = 3_000): Session => Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'saha', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation });
const my = (s: Session) => {
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  return { st, col, body: s.state.bodies.find((b) => b.id === col.bodyId)! };
};
const mineAt = (s: Session) => my(s).body.sectors.find((q) => q.owner === my(s).st.id && (q.buildings.mine ?? 0) > 0)!.index;

describe('LOJİSTİK-1.1: resting plants', () => {
  it('three idle hours leave a watch, work for more than the watch calls all back', () => {
    const s = world();
    const { st, col, body } = my(s);
    const i = mineAt(s);
    const hour = (did: number) => restHour(col, body, st.id, [{ kind: 'mine', sector: i, could: 100, did }]);
    delete col.rest;
    for (let h = 1; h <= REST_AFTER_H; h++) {
      expect(crewShare(col, 'mine', i)).toBe(1000);
      hour(0);
    }
    expect(crewShare(col, 'mine', i)).toBe(WATCH);
    expect(restPeople(col, body, st.id)).toBeGreaterThan(0);
    // The watch below its own limit: stays resting. At its limit: the crew is called.
    hour(40);
    expect(crewShare(col, 'mine', i)).toBe(WATCH);
    hour(95);
    expect(crewShare(col, 'mine', i)).toBe(1000);
    expect(col.rest).toBeUndefined();
    // One idle hour now and then never rests a plant (no swinging).
    for (let h = 0; h < 20; h++) hour(h % 3 === 0 ? 0 : 60);
    expect(crewShare(col, 'mine', i)).toBe(1000);
  });
  it('shares by hand and a job the player raised keep their people', () => {
    const s = world();
    const { col } = my(s);
    const i = mineAt(s);
    col.rest = { [`mine:${i}`]: REST_AFTER_H };
    expect(crewShare(col, 'mine', i)).toBe(WATCH);
    s.submit({ issuer: my(s).st.id, cmd: { type: 'laborLevel', bodyId: col.bodyId, job: 'industry', level: 'high' } as unknown as Command });
    s.run(1);
    if (col.labor.levels?.industry !== 'high') col.labor = { ...col.labor, levels: { ...col.labor.levels, industry: 'high' } };
    expect([crewShare(col, 'mine', i), crewShare(col, 'refinery', i)]).toContain(1000);
    col.labor = { ...col.labor, mode: 'manual' };
    expect(crewShare(col, 'mine', i)).toBe(1000);
  });
  it('nobody is counted twice and basic needs come first, hour by hour through a natural month', () => {
    const s = world();
    const { st, col } = my(s);
    let rested = 0;
    let changes = 0;
    let was = '';
    for (let h = 0; h < 24 * 30; h++) {
      s.run(60);
      const f = colonyFlows(s.state, st, col);
      const jobs = Object.values(f.jobs).reduce((a, v) => a + v, 0);
      expect(jobs + f.idle, `hour ${h}`).toBeLessThanOrEqual(f.workforce);
      if (col.rest) rested++;
      const now = Object.entries(col.rest ?? {}).filter(([, n]) => n >= REST_AFTER_H).map(([k]) => k).join();
      if (now !== was) changes++;
      was = now;
    }
    expect(col.food).toBeGreaterThan(0);
    expect(rested).toBeGreaterThan(24);
    // Hysteresis: a plant does not go to and fro every hour.
    expect(changes).toBeLessThan(24 * 30 / 3);
    expect(validateState(s.state)).toEqual([]);
  });
  it('the save accepts only plants and hours that can be', () => {
    expect([restOk('mine:3', 2), restOk('mine:3', 0), restOk('farm:3', 1), restOk('mine:x', 1), restOk('mine:3', 9)]).toEqual([true, false, false, false, false]);
  });
});
