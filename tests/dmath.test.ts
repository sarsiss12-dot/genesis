import { describe, expect, it } from 'vitest';
import { atan2Turns, cbrt, cosTurns, sinTurns, turnDiff, wrapTurns } from '../src/sim/dmath';

describe('deterministic math', () => {
  it('sin/cos match Math within 1e-14 over many turns', () => {
    for (let i = -2000; i <= 2000; i++) {
      const t = i / 997 + 0.000123 * i;
      expect(Math.abs(sinTurns(t) - Math.sin(t * 2 * Math.PI))).toBeLessThan(1e-14 * Math.max(1, Math.abs(t)));
      expect(Math.abs(cosTurns(t) - Math.cos(t * 2 * Math.PI))).toBeLessThan(1e-14 * Math.max(1, Math.abs(t)));
    }
  });
  it('exact values at quadrant boundaries', () => {
    expect(sinTurns(0)).toBe(0);
    expect(sinTurns(0.25)).toBe(1);
    expect(sinTurns(0.75)).toBe(-1);
    expect(cosTurns(0)).toBe(1);
  });
  it('atan2Turns matches Math.atan2 within 1e-14 turns', () => {
    for (let i = 0; i < 5000; i++) {
      const a = i / 5000;
      const x = Math.cos(a * 2 * Math.PI) * (1 + i);
      const y = Math.sin(a * 2 * Math.PI) * (1 + i);
      let expected = Math.atan2(y, x) / (2 * Math.PI);
      if (expected < 0) expected += 1;
      const got = atan2Turns(y, x);
      expect(Math.abs(turnDiff(got, expected))).toBeLessThan(1e-14);
    }
    expect(atan2Turns(0, 0)).toBe(0);
    expect(atan2Turns(0, -1)).toBe(0.5);
  });
  it('cbrt matches Math.cbrt within 1e-15 relative', () => {
    for (const x of [1e-300, 1e-9, 0.5, 1, 7.999, 8, 27, 1e16, 4e23, 1.7e308]) {
      expect(Math.abs(cbrt(x) - Math.cbrt(x)) / Math.cbrt(x)).toBeLessThan(1e-15);
    }
    expect(cbrt(0)).toBe(0);
    expect(cbrt(-27)).toBe(-3);
  });
  it('wrapTurns and turnDiff handle wrap-around', () => {
    expect(wrapTurns(1.25)).toBe(0.25);
    expect(wrapTurns(-0.25)).toBe(0.75);
    expect(wrapTurns(-1e-20)).toBeLessThan(1);
    expect(turnDiff(0.05, 0.95)).toBeCloseTo(0.1, 15);
    expect(turnDiff(0.95, 0.05)).toBeCloseTo(-0.1, 15);
  });
});
