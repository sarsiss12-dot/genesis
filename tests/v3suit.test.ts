import { describe, expect, it } from 'vitest';
import { cargoText, fitText, statsLine } from '../src/app/designText';
import { advised, readyTemplates } from '../src/sim/design';
import { statsOn } from '../src/sim/vehicles';
import { world } from './v3flight.test';

const STYLES = ['mechanical', 'biological'] as const;

describe('AT3-B suitability shown to the player', () => {
  it('offers other ways into the air, and at least the standard one flies at home', () => {
    for (const st of STYLES) {
      const x = world(st, 't1-a-b');
      const list = readyTemplates(x.s.state, x.st, x.body, 'air', 'scout');
      const ids = list.map((t) => t.id);
      expect(ids).toEqual(expect.arrayContaining(['std', 'rotor', 'wide']));
      expect(ids.includes('jet')).toBe(st === 'mechanical');
      expect(list.find((t) => t.id === 'std')!.unfit).toBeFalsy();
    }
  });

  it('marks every wing and rotor unfit in a vacuum, says why, and still advises something', () => {
    for (const st of STYLES) {
      const x = world(st, 't1-a-b');
      x.body.climate!.pressureMbar = 0;
      const list = readyTemplates(x.s.state, x.st, x.body, 'air', 'scout');
      expect(list.every((t) => !!t.unfit)).toBe(true);
      const s = statsOn({ parts: list[0]!.parts, style: st, q: [1000, 1000, 1000, 1000], fig: 2 }, x.body);
      const f = fitText(s, 'air', x.body);
      expect(f.ok).toBe(false);
      expect(f.text).toMatch(/vakum/);
      expect(f.text).toMatch(/üretilmez/);
      expect(statsLine(s, 'air', null)).not.toMatch(/Hız/);
      expect(advised(list)).toBeTruthy();
    }
  });

  it('leaves land vehicles out of it', () => {
    const x = world('mechanical', 't1-a-b');
    x.body.climate!.pressureMbar = 0;
    expect(readyTemplates(x.s.state, x.st, x.body, 'land', 'scout').some((t) => t.unfit)).toBe(false);
  });

  it('names the load of a carrier with its unit', () => {
    expect(cargoText({})).toBe('');
    expect(cargoText({ cargo: { kind: 'battery', n: 3000 } })).toBe('Yük: 3 MWh batarya');
    expect(cargoText({ cargo: { kind: 'fuel', n: 2000 } })).toMatch(/^Yük: 2 t /);
  });
});
