/** KOLONİ-1: saves of version 30, and what may stand in a save of today. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { Session } from '../src/sim/session';
import type { Camp, GameState } from '../src/sim/types';

const text = readFileSync('tests/fixtures/save-v30-ast11-mining.json', 'utf8');
describe('v30 -> v31', () => {
  it('a real save of 1740488 in the middle of a mining trip: nothing is given, taken or changed but the number', () => {
    const a = loadSave(text);
    expect([a.migratedFrom, a.state.schema]).toEqual([30, 31]);
    expect(validateState(a.state)).toEqual([]);
    const old = (JSON.parse(text) as { state: GameState }).state;
    expect(a.state).toEqual({ ...old, schema: 31 });
    const u = a.state.units.find((x) => x.craft)!;
    expect(u.craft!.work).toMatchObject({ op: 'dig' });
    expect(a.state.states[0]!.runs).toHaveLength(1);
    expect(JSON.stringify(a.state)).not.toMatch(/"camp"|"larder"|"folk"|"sip"/);
  });
  it('goes on the same, saved again in between, and its trip still brings ore home', () => {
    const x = new Session(loadSave(text).state);
    const y = new Session(loadSave(text).state);
    x.run(3 * 1440);
    y.run(1440);
    const z = new Session(loadSave(createSave(y.state, [])).state);
    z.run(2 * 1440);
    expect(z.hash()).toBe(x.hash());
    expect(validateState(x.state)).toEqual([]);
    const run = () => x.state.states[0]!.runs?.[0] as { trips?: number; t?: number } | undefined;
    const got = () => JSON.stringify(run());
    const first = got();
    x.run(20 * 1440);
    expect(got()).not.toBe(first);
    expect(x.state.states[0]!.life!.colonies).toHaveLength(1);
  }, 120_000);
  it('bad camps, rations and settlers are refused', () => {
    const base = loadSave(text).state;
    const spoil = (f: (s: GameState) => void): string[] => {
      const s = structuredClone(base);
      f(s);
      return validateState(s);
    };
    const own = (s: GameState) => s.bodies.flatMap((b) => b.sectors).find((q) => q.owner === s.states[0]!.id)!;
    const none = (s: GameState) => s.bodies.flatMap((b) => b.sectors).find((q) => q.owner === null)!;
    const camp: Camp = { part: 's_postkit', n: 1, wh: 100, up: 1000, wear: 0, kg: 0, bench: 0 };
    expect(spoil((s) => (own(s).camp = { ...camp }))).toEqual([]);
    expect(spoil((s) => (none(s).camp = { ...camp }))).not.toEqual([]);
    for (const bad of [{ n: 0 }, { n: 99 }, { n: 1.5 }, { wh: NaN }, { wh: -1 }, { wh: 1e9 }, { up: 1001 }, { wear: -1 }, { kg: Infinity }, { bench: NaN }, { part: 's_tank' }, { dig: 'unobtanium' }, { off: false }])
      expect(spoil((s) => (own(s).camp = { ...camp, ...bad } as never)), JSON.stringify(bad)).not.toEqual([]);
    const u = (s: GameState) => s.units.find((x) => x.craft)!;
    expect(spoil((s) => (u(s).craft!.larder = { food: 5, liquid: 2 }))).toEqual([]);
    for (const l of [{ food: -1, liquid: 0 }, { food: 1.5, liquid: 0 }, { food: 1 }, { food: NaN, liquid: 0 }]) expect(spoil((s) => (u(s).craft!.larder = l as never))).not.toEqual([]);
    // More settlers than berths.
    for (const folk of [1, -1, 0.5]) expect(spoil((s) => (u(s).spaceflight!.kit = { ...u(s).spaceflight!.kit!, folk }))).not.toEqual([]);
    for (const work of [{ op: 'found', done: NaN }, { op: 'found', done: -1 }, { op: 'stow', cargo: { unobtanium: 1 }, folk: 0, food: 0, liquid: 0 }, { op: 'stow', cargo: {}, folk: -1, food: 0, liquid: 0 }]) expect(spoil((s) => (u(s).craft!.work = work as never))).not.toEqual([]);
    const col = (s: GameState) => s.states[0]!.life!.colonies[0]!;
    for (const sip of [[1], [1, -1], [24_000, 0], 'x']) expect(spoil((s) => (col(s).sip = sip as never))).not.toEqual([]);
    // Two books for one body.
    expect(spoil((s) => s.states[0]!.life!.colonies.push(structuredClone(col(s))))).not.toEqual([]);
  });
});
