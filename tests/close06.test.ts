/** F6.3-CLOSE-06: save compatibility of the CLOSE fields (optional, no version bump), no UI state in the save. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave, SAVE_VERSION } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { lastStep } from '../src/sim/economy';
import { computeActivity } from '../src/app/activity';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';
import { looseOf, setLoose } from './stock';

const world = () => {
  const s = Session.fromConfig(testConfig({ seed: 'close06', species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  return { s, st, col };
};

describe('F6.3-CLOSE-06 save compatibility', () => {
  it('the save version is 29 since UZAY-ARAÇ-1.1 (F6.3-CLOSE fields stay optional)', () => expect(SAVE_VERSION).toBe(29));

  for (const f of ['save-v9-f50-species', 'save-v10-f60-species', 'save-v11-f62-species']) {
    it(`${f}: loads valid without the new fields and runs a day`, () => {
      const back = loadSave(readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url), 'utf8'));
      expect(validateState(back.state)).toEqual([]);
      for (const st of back.state.states) for (const c of st.life?.colonies ?? []) {
        expect(c.reserves).toBeUndefined();
        expect(c.industryAt).toBeUndefined();
        expect(looseOf(c)).toEqual({});
      }
      const s = new Session(back.state, back.log);
      for (let k = 0; k < 1440; k++) s.tick();
      expect(validateState(s.state)).toEqual([]);
    });
  }

  it('reserves, industry cooldown and loose fuel round-trip mid-game and continue to the same hash', () => {
    const x = world();
    x.s.submit({ issuer: x.st.id, cmd: { type: 'setTarget', bodyId: x.col.bodyId, material: 'iron', amount: 400, reserve: 120 } });
    for (let k = 0; k < 3 * 1440; k++) x.s.tick();
    setLoose(x.col, { fuel: 350 });
    x.col.industryAt ??= x.s.state.tick - 10;
    expect(x.col.reserves?.iron).toBe(120);
    const text = createSave(x.s.state, x.s.log);
    const back = loadSave(text);
    expect(validateState(back.state)).toEqual([]);
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    const bc = back.state.states[0]!.life!.colonies[0]!;
    expect(bc.reserves?.iron).toBe(120);
    expect(looseOf(bc)).toEqual({ fuel: 350 });
    const y = new Session(back.state, back.log);
    for (let k = 0; k < 1440; k++) {
      x.s.tick();
      y.tick();
    }
    expect(hashState(y.state)).toBe(hashState(x.s.state));
  });

  it('bad values of the new fields are refused on load', () => {
    const x = world();
    const bad = (mut: (c: Record<string, unknown>) => void) => {
      const st = structuredClone(x.s.state);
      mut(st.states[0]!.life!.colonies[0]! as unknown as Record<string, unknown>);
      return validateState(st).join(' | ');
    };
    expect(bad((c) => (c.reserves = { iron: -1 }))).toMatch(/reserves/);
    expect(bad((c) => (c.reserves = { unobtanium: 5 }))).toMatch(/reserves/);
    expect(bad((c) => (c.industryAt = 1.5))).toMatch(/industryAt/);
    expect(bad((c) => ((c.stores as { loose?: unknown }[])[0]!.loose = { fuel: 1000 }))).toMatch(/loose/);
    expect(bad((c) => ((c.stores as { loose?: unknown }[])[0]!.loose = { nope: 5 }))).toMatch(/loose/);
    expect(bad((c) => ((c.stores as { loose?: unknown }[])[0]!.loose = { fuel: 999, solvent: 10 }))).toBe('');
  });

  it('view state stays out of the save: the activity memo and UI settings are not stored', () => {
    const x = world();
    for (let k = 0; k < 120; k++) x.s.tick();
    expect(lastStep(x.col)).toBeDefined();
    const before = hashState(x.s.state);
    computeActivity(x.s.state, x.st.id, x.col.bodyId, () => true);
    expect(hashState(x.s.state)).toBe(before);
    const text = createSave(x.s.state, x.s.log);
    expect(text).not.toMatch(/"symbols"|"activity"|lastStep|"hudScale"/);
    const back = loadSave(text);
    // After a load the last completed hour is not known yet: the activity shows the plan until one runs.
    const bc = back.state.states[0]!.life!.colonies[0]!;
    expect(lastStep(bc)).toBeUndefined();
    const items = computeActivity(back.state, back.state.states[0]!.id, bc.bodyId, () => true);
    expect(items.filter((i) => i.basis === 'done').length).toBe(0);
  });
});
