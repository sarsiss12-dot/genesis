/** F6.3-08: a real v11 save written by the F6.2 code (627248b, 4 AI days, sites without art) loads in F6.3. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import type { GameState } from '../src/sim/types';

const text = readFileSync('tests/fixtures/save-v11-f62-species.json', 'utf8');
const exp = JSON.parse(readFileSync('tests/fixtures/save-v11-f62-species.expected.json', 'utf8')) as { savedTick: number; pop: number; jobs: Record<string, number>; units: number; orders: number };
const popOf = (s: GameState) => s.bodies.reduce((a, b) => a + b.sectors.reduce((c, x) => c + (x.owner === s.states[0]!.id ? x.population : 0), 0), 0);

describe('F6.3-08 save v11 (real F6.2 save) → F6.3', () => {
  it('loads as v11 (no migration step): same tick, people, jobs, units and orders; valid; every owned site gets the owner profile once', () => {
    const raw = JSON.parse(text) as { state: GameState };
    expect(raw.state.bodies.flatMap((b) => b.sectors.flatMap((q) => q.sites ?? [])).some((x) => x.art)).toBe(false);
    const a = loadSave(text);
    expect(a.migratedFrom).toBe(11); // same version: no step ran (the loader reports the file's version)
    expect(a.state.schema).toBe(11);
    expect(a.state.tick).toBe(exp.savedTick);
    expect(popOf(a.state)).toBe(exp.pop);
    expect(a.state.states[0]!.life!.colonies[0]!.jobs).toEqual(exp.jobs);
    expect(a.state.units).toHaveLength(exp.units);
    expect(a.state.states[0]!.life!.colonies[0]!.orders).toHaveLength(exp.orders);
    expect(validateState(a.state)).toEqual([]);
    const owned = a.state.bodies.flatMap((b) => b.sectors.filter((q) => q.owner !== null).flatMap((q) => q.sites ?? []));
    expect(owned.length).toBeGreaterThan(10);
    expect(owned.every((x) => x.art)).toBe(true);
  });
  it('a second save/load is a no-op; two loads run one day to the same hash with no person lost to the load', () => {
    const a = loadSave(text);
    const h = hashState(a.state);
    expect(hashState(loadSave(createSave(a.state, a.log)).state)).toBe(h);
    const sa = new Session(a.state, a.log);
    const b = loadSave(text);
    const sb = new Session(b.state, b.log);
    for (let i = 0; i < 1440; i++) {
      sa.tick();
      sb.tick();
    }
    expect(hashState(sa.state)).toBe(hashState(sb.state));
    expect(validateState(sa.state)).toEqual([]);
    expect(popOf(sa.state)).toBeGreaterThan(exp.pop * 0.95);
  });
});
