import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/sim/sha256';
import { canonicalHash, canonicalize } from '../src/sim/canonical';
import { nextFloat, nextInt, nextU32, seedRng } from '../src/sim/rng';

describe('sha256', () => {
  it('matches node:crypto for varied inputs', () => {
    const inputs = ['', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'ğüşıöç 🚀', 'x'.repeat(10000)];
    for (const s of inputs) expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
  });
});

describe('canonical serialization', () => {
  it('is independent of key insertion order', () => {
    expect(canonicalize({ b: 1, a: [1, { d: 2, c: 3 }] })).toBe(canonicalize({ a: [1, { c: 3, d: 2 }], b: 1 }));
  });
  it('normalises -0 and rejects non-finite numbers', () => {
    expect(canonicalize({ x: -0 })).toBe('{"x":0}');
    expect(() => canonicalize({ x: NaN })).toThrow(/non-finite/);
    expect(() => canonicalize([Infinity])).toThrow(/non-finite/);
  });
  it('skips undefined object fields, rejects undefined array slots', () => {
    expect(canonicalize({ a: undefined, b: 1 })).toBe('{"b":1}');
    expect(() => canonicalize([undefined])).toThrow();
  });
  it('hash differs for different values', () => {
    expect(canonicalHash({ a: 1 })).not.toBe(canonicalHash({ a: 2 }));
  });
});

describe('seeded rng', () => {
  it('same seed gives same sequence; different seeds differ', () => {
    const a = seedRng('s1');
    const b = seedRng('s1');
    const c = seedRng('s2');
    const sa = Array.from({ length: 100 }, () => nextU32(a));
    const sb = Array.from({ length: 100 }, () => nextU32(b));
    const sc = Array.from({ length: 100 }, () => nextU32(c));
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
  });
  it('state can be copied mid-stream and continues identically', () => {
    const a = seedRng('copy');
    for (let i = 0; i < 37; i++) nextU32(a);
    const b = [...a] as typeof a;
    expect(Array.from({ length: 50 }, () => nextU32(a))).toEqual(Array.from({ length: 50 }, () => nextU32(b)));
  });
  it('nextInt stays in range and nextFloat in [0,1)', () => {
    const r = seedRng('range');
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6000; i++) {
      const v = nextInt(r, 0, 5);
      counts[v]!++;
      const f = nextFloat(r);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
    for (const c of counts) expect(c).toBeGreaterThan(800);
    expect(() => nextInt(r, 3, 2)).toThrow();
  });
});
