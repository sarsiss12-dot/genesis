/**
 * KOLONİ-1.1 (K11-03): a craft that only falls is found at one place, however the way there is cut into leaps. Before, the search for that
 * place left what it had found again and gave back wherever its last round stood: now and then kilometres away, and the same plan to
 * another planet read "arrives" in one hour and "is lost" three hours later. Supply ships were turned off good ways by that.
 */
import { describe, expect, it } from 'vitest';
import { coast, type Motion } from '../src/sim/kepler';

const gm = 397_612.763;
/** A plain generator: the same cases on every machine. */
function dice(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 48_271) % 2_147_483_647;
    return x / 2_147_483_647;
  };
}
const far = (a: Motion, b: Motion) => Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);

describe('free fall in leaps', () => {
  it('one long leap ends where many short ones end', () => {
    const roll = dice(7);
    let worst = 0;
    let bad = 0;
    for (let k = 0; k < 20_000; k++) {
      const r = 6600 + 900_000 * roll() * roll();
      const turn = 2 * Math.PI * roll();
      const head = 2 * Math.PI * roll();
      // From a slow fall to well over the speed of escape.
      const v = Math.sqrt((2 * gm) / r) * (0.4 + roll());
      const from: Motion = { position: { x: r * Math.cos(turn), y: r * Math.sin(turn) }, velocity: { x: v * Math.cos(head), y: v * Math.sin(head) } };
      const dt = 60 + 40_000 * roll();
      const whole = coast(from.position, from.velocity, gm, dt)!;
      let step: Motion = from;
      for (let i = 0; i < 4; i++) step = coast(step.position, step.velocity, gm, dt / 4)!;
      // A fall through the middle of the body is no way for a craft; next to it every rounding grows.
      const h = Math.abs(from.position.x * from.velocity.y - from.position.y * from.velocity.x);
      if ((h * h) / gm < 3000) continue;
      const off = far(whole, step);
      worst = Math.max(worst, off);
      if (off > 0.001) bad++;
    }
    expect(bad).toBe(0);
    expect(worst).toBeLessThan(0.001);
  });
  it('there and back again is the same place', () => {
    const roll = dice(11);
    for (let k = 0; k < 5000; k++) {
      const r = 7000 + 500_000 * roll();
      const v = Math.sqrt((2 * gm) / r) * (0.8 + 0.6 * roll());
      const from: Motion = { position: { x: r, y: 0 }, velocity: { x: 0.6 * v, y: 0.8 * v } };
      const there = coast(from.position, from.velocity, gm, 30_000 * roll())!;
      expect(Number.isFinite(there.position.x)).toBe(true);
      const dt = 5000 * roll();
      const on = coast(from.position, from.velocity, gm, dt)!;
      const back = coast(on.position, on.velocity, gm, -dt)!;
      expect(far(from, back)).toBeLessThan(0.001);
    }
  });
});
