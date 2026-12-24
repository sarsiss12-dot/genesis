/** ARAÇ-TASARIM-3 B (DEC-0104, DEC-0105): physics of a body and the flight that comes out of it. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { flightOf, type Craft } from '../src/sim/flight';
import { bodyGm, envOf, expNeg, pressureAt, REFERENCE, rhoAt, type Env } from '../src/sim/physics';
import { designOn, designStats, gFactor, PART, statsOf, template, vehicleStats } from '../src/sim/vehicles';
import { loadSave } from '../src/persist/save';
import { createWorld } from '../src/sim/worldgen';
import type { Body, DesignPiece, VehicleParts } from '../src/sim/types';
import { testConfig } from './helpers';

/** A made-up body: radius (km), pressure (mbar), temperature (K), liquid. */
const ball = (radiusKm: number, pressureMbar: number, tempK: number, liquid: string | null = 'water', id = 3) => ({ id, radiusKm, surfaceKind: 'rocky', atmosphereKm: pressureMbar > 0 ? 100 : 0, climate: { tempK, pressureMbar, fluxPermille: 1000, greenhouseK: 0, liquid, life: null } }) as unknown as Body;
const HOME = ball(6371, 1000, 288);
const wing = (n: number, part = 'm_wing'): DesignPiece[] => Array.from({ length: n }, (_, i) => ({ n: i + 1, part, on: 'top', x: 0, y: 500, rot: 0, scale: 1000 }));
const on = (parts: VehicleParts, body: Body, loadT = 0, pieces?: DesignPiece[]) => designOn({ parts, ...(pieces ? { pieces } : {}) }, body, undefined, loadT);
const air = template('air', 'scout', 'mechanical');

describe('ARAÇ-TASARIM-3 B: physics of a body', () => {
  it('surface gravity is GM / R² of the mass the orbits use; for rock of one density it grows with the radius', () => {
    for (const r of [500, 1737, 3390, 6371, 9000]) {
      const b = ball(r, 0, 250, null);
      const e = envOf(b);
      expect(e.gm).toBe(bodyGm(b));
      expect(e.g).toBeCloseTo((e.gm / (r * r)) * 1000, 9);
      expect(e.g / r).toBeCloseTo(envOf(HOME).g / 6371, 9);
      expect(e.escapeKms).toBeCloseTo(Math.sqrt((2 * e.gm) / r), 9);
    }
    expect(envOf(HOME).g).toBeGreaterThan(9.5);
    expect(envOf(HOME).g).toBeLessThan(10);
  });

  it('density follows the ideal gas: twice the pressure is twice the air, twice the temperature half of it; it thins by e at the scale height', () => {
    const a = envOf(HOME);
    expect(envOf(ball(6371, 2000, 288)).rho / a.rho).toBeCloseTo(2, 6);
    expect(envOf(ball(6371, 1000, 576)).rho / a.rho).toBeCloseTo(0.5, 6);
    expect(a.rho).toBeCloseTo((1000 * 100 * a.molar) / 1000 / (8.314462618 * 288), 6);
    expect(rhoAt(a, a.scaleKm) / a.rho).toBeCloseTo(Math.exp(-1), 6);
    expect(pressureAt(a, a.scaleKm) / a.pMbar).toBeCloseTo(Math.exp(-1), 6);
    for (const x of [-0.001, -0.5, -3, -12]) expect(expNeg(x)).toBeCloseTo(Math.exp(x), 7);
    // A light body holds the same air higher up.
    expect(envOf(ball(3000, 1000, 288)).scaleKm).toBeGreaterThan(a.scaleKm);
  });

  it('nothing outside the real range gets through: broken numbers become the edge of it, a vacuum has no air', () => {
    for (const b of [ball(NaN, 1000, 288), ball(-5, 1e30, 288), ball(6371, NaN, NaN), ball(1e30, 1000, 1e9), ball(0, -3, -3)]) for (const v of Object.values(envOf(b))) if (v !== null) expect(Number.isFinite(v), JSON.stringify(b)).toBe(true);
    const v = envOf(ball(1737, 0, 250, null));
    expect([v.rho, v.molar, v.scaleKm, rhoAt(v, 0), rhoAt(v, 5)]).toEqual([0, 0, 0, 0, 0]);
  });

  it('is read from what a world has: the same for a seed every time, and for a save from the first version on', () => {
    const [a, b] = [0, 0].map(() => createWorld(testConfig({ seed: 'phys' })).bodies.map((x) => envOf(x)));
    expect(a).toEqual(b);
    for (const f of ['save-v1-f0', 'save-v8-f41-species', 'save-v11-f62-species', 'save-v14-k2-species', 'save-v21-v2-species']) {
      const text = readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url), 'utf8');
      const [x, y] = [loadSave(text), loadSave(text)];
      const env = x.state.bodies.map((q) => envOf(q));
      expect(env).toEqual(y.state.bodies.map((q) => envOf(q)));
      for (const e of env) expect(e.g).toBeGreaterThan(0);
    }
  });
});

describe('ARAÇ-TASARIM-3 B: what flies where', () => {
  const craft = (parts: VehicleParts): Craft => ({ drive: PART.get(parts.drive!)!.air!, more: 0, kw: PART.get(parts.power!)!.kw! });
  const env = (over: Partial<Env>): Env => ({ ...REFERENCE, ...over });

  it('lift is density, wing and speed: the slowest speed grows with weight and g and falls with density and area', () => {
    const slow = (e: Env, t: number, more = 0) => flightOf({ ...craft(air), more }, e, t).slowKmh;
    const base = slow(REFERENCE, 10);
    expect(slow(REFERENCE, 10, 40)).toBeLessThan(base);
    expect(slow(env({ g: 7 }), 10)).toBeLessThan(base);
    expect(slow(env({ rho: 2 }), 10)).toBeLessThan(base);
    expect(slow(REFERENCE, 12)).toBeGreaterThan(base);
    expect(slow(env({ g: 4.905 }), 20)).toBe(base);
  });

  it('no wing, rotor or beat of any design leaves the ground in a vacuum or in 6 mbar, and the reason says what is missing', () => {
    for (const p of ['m_prop', 'm_wide', 'm_rotor', 'm_jet', 'b_wings', 'b_beat', 'b_skin']) for (const [body, why] of [[ball(1737, 0, 250, null), /vakum/], [ball(2400, 6, 210, null), /kaldırma|güç/]] as const) {
      const style = PART.get(p)!.style;
      const s = on({ ...template('air', 'scout', style), drive: p, ...(p === 'm_jet' ? { power: 'm_engine' } : {}) }, body);
      expect(s.flight?.ok, p).toBe(false);
      expect(s.flight?.why).toMatch(why);
      expect([s.speedKmh, s.rangeKm, s.burn100]).toEqual([0, 0, 0]);
    }
  });

  it('every ready aircraft of both families flies on an Earth-like world, and keeps near the speed and range it had', () => {
    for (const style of ['mechanical', 'biological'] as const) {
      const parts = template('air', 'scout', style);
      const [now, old] = [designStats({ parts }), vehicleStats(parts)];
      expect(now.flight?.ok).toBe(true);
      expect(Math.abs(now.speedKmh - old.speedKmh)).toBeLessThanOrEqual(1);
      expect(now.rangeKm).toBeGreaterThan(3000);
      expect(statsOf({ parts }).flight).toBeNull();
      const t = template('air', 'transport', style);
      const cargo = designStats({ parts: t }).cargoT;
      expect(cargo).toBeGreaterThan(0);
      expect(on(t, HOME, cargo).flight?.ok, `${style} full hold`).toBe(true);
    }
  });

  it('thin cold air and a light body: the propeller plane stays down, the rotor flies; a load costs range', () => {
    const mars = ball(2400, 100, 210, null);
    expect(on(air, mars).flight?.ok).toBe(false);
    expect(on(air, mars).flight?.why).toMatch(/kaldırma yetmiyor/);
    const rotor = on({ ...air, drive: 'm_rotor', tank: 'm_tank_s' }, mars);
    expect(rotor.flight?.ok).toBe(true);
    expect(rotor.rangeKm).toBeGreaterThan(on({ ...air, drive: 'm_rotor', tank: 'm_tank_s' }, HOME).rangeKm);
    const t = template('air', 'transport', 'mechanical');
    expect(on(t, HOME, 4).rangeKm).toBeLessThan(on(t, HOME).rangeKm);
    expect(on(t, HOME, 4).flight!.ceilKm).toBeLessThan(on(t, HOME).flight!.ceilKm);
  });

  it('a further wing lifts more and weighs more: it carries where the plain one cannot, and costs range where it can', () => {
    const hot = ball(6643, 1010, 520, null);
    const wide = { ...air, drive: 'm_prop' };
    expect(on(wide, hot, 0).flight!.ceilKm).toBeLessThan(on(wide, hot, 0, wing(2)).flight!.ceilKm);
    expect(on(wide, HOME, 0, wing(2)).rangeKm).toBeLessThan(on(wide, HOME).rangeKm);
    // The second further wing gives less than the first, and the size it is drawn at gives nothing.
    const slow = (n: number, scale = 1000) => on(wide, HOME, 0, wing(n).map((p) => ({ ...p, scale }))).flight!.slowKmh;
    expect(slow(0) - slow(1)).toBeGreaterThanOrEqual(slow(1) - slow(2));
    expect(slow(2, 1300)).toBe(slow(2, 700));
  });

  it('no drive wins everywhere: each is best at something and pays for it', () => {
    const s = Object.fromEntries(['m_prop', 'm_wide', 'm_rotor', 'm_jet'].map((d) => [d, on({ ...air, drive: d, power: 'm_engine' }, HOME)]));
    expect(s.m_jet!.speedKmh).toBeGreaterThan(s.m_prop!.speedKmh);
    expect(s.m_jet!.rangeKm).toBeLessThan(s.m_prop!.rangeKm);
    expect(s.m_rotor!.rangeKm).toBeLessThan(s.m_prop!.rangeKm);
    expect(s.m_rotor!.flight!.slowKmh).toBe(0);
    expect(s.m_wide!.flight!.ceilKm).toBeGreaterThan(s.m_prop!.flight!.ceilKm);
    expect(s.m_wide!.speedKmh).toBeLessThan(s.m_prop!.speedKmh);
  });
});

describe('ARAÇ-TASARIM-3 B: ground and sea', () => {
  it('g changes what a land vehicle burns, within bounds, and not at all on a world like home; the sea is thicker or thinner', () => {
    const land = template('land', 'scout', 'mechanical');
    const [light, home, heavy] = [ball(3000, 500, 250, null), HOME, ball(9500, 1000, 288)].map((b) => on(land, b));
    expect(home).toEqual(designStats({ parts: land }));
    expect(light!.burn100).toBeLessThan(home!.burn100);
    expect(heavy!.burn100).toBeGreaterThan(home!.burn100);
    expect(heavy!.burn100 / light!.burn100).toBeLessThan(2.2);
    expect([gFactor(envOf(ball(300, 0, 200, null))), gFactor(envOf(ball(60000, 0, 200, null)))]).toEqual([0.6, 1.5]);
    const sub = template('sub', 'scout', 'mechanical');
    expect(on(sub, ball(6371, 1000, 110, 'methane')).burn100).toBeLessThan(on(sub, HOME).burn100);
    expect(on(sub, ball(9500, 1000, 288)).speedKmh).toBe(on(sub, HOME).speedKmh);
  });

  it('a vehicle from before has the same figures on every body', () => {
    for (const cls of ['land', 'sea', 'sub', 'air'] as const) {
      const parts = template(cls, 'scout', 'mechanical');
      expect(statsOf({ parts }).flight).toBeNull();
    }
  });
});
