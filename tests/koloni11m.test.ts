/**
 * KOLONİ-1.1 (K11-01): v31 -> v32. The save was made by the code of KOLONİ-1 (74980d5): a home of 50,000, a settlement of eight on the
 * moon with its ship beside it, and a second ship with four settlers on its way. The expected rows are what that code itself said of
 * the settlement and how it lived on for thirty days (made in the declared yard of tests/koloniYard.ts, ordinary orders).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '../src/net/protocol';
import { canonicalHash } from '../src/sim/canonical';
import { createSave, loadSave, SAVE_VERSION } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { lifeKg } from '../src/sim/craft';
import { LIQUID_KG, solventKg } from '../src/sim/hold';
import { supplyOf } from '../src/sim/larders';
import { Session } from '../src/sim/session';
import type { GameState } from '../src/sim/types';

const file = (n: string) => readFileSync(`tests/fixtures/save-v31-kol1-settlement${n}.json`, 'utf8');
const text = file('');
const raw = () => JSON.parse(text) as { version: number; state: GameState };
const MOON = 7;
/** The save again after a declared change of its state: with the hash that belongs to it. */
const sealed = (x: ReturnType<typeof raw>) => JSON.stringify({ ...x, stateHash: canonicalHash(x.state) });
const at = (S: GameState, id = MOON) => S.states[0]!.life!.colonies.find((c) => c.bodyId === id)!;

describe('v31 -> v32', () => {
  it('a settlement in kits: its number was portions and becomes their weight; home, ships and everything else stay as they are', () => {
    const old = raw().state;
    const a = loadSave(text);
    expect([a.migratedFrom, a.state.schema, SAVE_VERSION, PROTOCOL_VERSION]).toEqual([31, 32, 32, 29]);
    expect(validateState(a.state)).toEqual([]);
    expect(at(old).liquid).toBe(368);
    expect(solventKg(at(a.state))).toBe(368 * LIQUID_KG);
    // Nothing is given back at home and nothing is taken: 228,700 t stay that, not a 333rd and not 333 times.
    expect(at(a.state, 6)).toEqual(at(old, 6));
    const same = structuredClone(a.state);
    (same as unknown as { schema: number }).schema = 31;
    const c = at(same);
    c.liquid = 368;
    delete c.liquidKg;
    expect(same).toEqual(old);
    expect(loadSave(text).state).toEqual(a.state);
  });

  it('a body measured while an observatory still followed it: the save that was refused for the left-over arc loads', () => {
    const x = raw();
    const sky = x.state.states[0]!.sky!;
    const key = Object.keys(sky).find((k) => sky[k]!.level === 3)!;
    Object.assign(sky[key]!, { since: 100, ranged: true });
    const a = loadSave(sealed(x)).state;
    expect(a.states[0]!.sky![key]).not.toHaveProperty('since');
    expect(a.states[0]!.sky![key]).not.toHaveProperty('ranged');
    expect(validateState(a)).toEqual([]);
  });

  it('it lives on as it would have: the same people, health, rations and days for thirty days', () => {
    const s = new Session(loadSave(text).state);
    const S = s.state;
    const moon = S.bodies.find((b) => b.id === MOON)!;
    const { rows } = JSON.parse(file('.expected')) as { rows: { day: number; food: number; portions: number; health: number; foodDays: number; liquidDays: number; people: number; larder: { food: number; liquid: number } | null }[] };
    for (const [i, r] of rows.entries()) {
      if (i) s.run(10 * 1440);
      const x = supplyOf(S, S.states[0]!, moon, at(S));
      expect([x.people, at(S).health]).toEqual([r.people, r.health]);
      expect(at(S).food).toBe(r.food);
      // The cistern is now read to the kilogram: a portion more or less of 400 is the rounding of its rim.
      expect(Math.abs(solventKg(at(S)) / LIQUID_KG - r.portions), `day ${r.day}`).toBeLessThanOrEqual(1);
      expect(x.food.left).toBeCloseTo(r.foodDays, 6);
      expect(Math.abs(x.liquid.left! - r.liquidDays)).toBeLessThanOrEqual(1);
    }
    expect(validateState(S)).toEqual([]);
  });

  it('a ship that left unweighed finishes its way as it was reckoned; saved again it is the same', () => {
    const a = loadSave(text).state;
    const u = a.units.find((x) => x.spaceflight?.kit?.folk)!;
    expect(u.spaceflight!.kit!.folk).toBe(4);
    expect(u.spaceflight!.life!.mass).toBeUndefined();
    expect(lifeKg(u.spaceflight!)).toBe(0);
    const dry = u.spaceflight!.dryKg;
    const s = new Session(a);
    s.run(2 * 1440);
    expect(u.spaceflight!.life!.days).toBeLessThan(199);
    expect(u.spaceflight!.dryKg).toBe(dry);
    const twin = new Session(loadSave(createSave(s.state, [])).state);
    expect(twin.hash()).toBe(s.hash());
    s.run(1440);
    twin.run(1440);
    expect(twin.hash()).toBe(s.hash());
  });

  it('where pumps or tanks work the number was tonnes and stays tonnes; a broken remainder is refused', () => {
    const x = raw();
    const tile = x.state.bodies.find((b) => b.id === MOON)!.sectors.find((q) => q.camp)!;
    tile.undergroundBuildings = { ...tile.undergroundBuildings, tank: 1 };
    tile.excavatedSlots = 1;
    const a = loadSave(sealed(x)).state;
    expect(solventKg(at(a))).toBe(368_000);
    for (const bad of [0, -1, 1000, 1.5, 'x']) {
      const S = structuredClone(loadSave(text).state);
      (at(S) as unknown as Record<string, unknown>).liquidKg = bad;
      expect(validateState(S).join(), String(bad)).toContain('kilograms of liquid');
    }
  });

  it('a save of a newer game is refused, one without far settlements only changes its number', () => {
    expect(() => loadSave(text.replace('"version":31', '"version":33'))).toThrow();
    const x = raw();
    x.state.units = x.state.units.filter((u) => u.bodyId !== MOON && !u.spaceflight?.kit?.folk);
    x.state.states[0]!.life!.colonies = x.state.states[0]!.life!.colonies.filter((c) => c.bodyId !== MOON);
    for (const q of x.state.bodies.find((b) => b.id === MOON)!.sectors) {
      delete q.camp;
      q.owner = null;
      q.population = 0;
    }
    expect(loadSave(sealed(x)).state).toEqual({ ...x.state, schema: 32 });
  });
});
