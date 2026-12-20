import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../src/app/clock';
import { Session } from '../src/sim/session';
import { createWorld } from '../src/sim/worldgen';
import type { Envelope } from '../src/sim/commands';
import { testConfig } from './helpers';

/** Run the session to `targetTick` driven by a frame schedule, injecting commands at fixed ticks. */
function runWithFrames(frames: () => number, speeds: (frame: number) => number, targetTick: number): string {
  const s = new Session(createWorld(testConfig({ seed: 'clock', meteorsPerDay: 20 })));
  const clock = new FixedStepClock(1000, 1000);
  const air = s.state.units.find((u) => u.kind === 'aircraft')!;
  const cmdAt = new Map<number, Envelope>([
    [37, { issuer: air.owner, cmd: { type: 'moveUnit', unitId: air.id, targetAngle: 0.3 } }],
    [401, { issuer: air.owner, cmd: { type: 'moveUnit', unitId: air.id, targetAngle: 0.9 } }],
  ]);
  let frame = 0;
  while (s.state.tick < targetTick) {
    clock.setSpeed(speeds(frame++));
    let n = clock.advance(frames());
    while (n-- > 0 && s.state.tick < targetTick) {
      const c = cmdAt.get(s.state.tick);
      if (c) s.submit(c);
      s.tick();
    }
    if (frame > 1_000_000) throw new Error('no progress');
  }
  return s.hash();
}

describe('fixed-step clock: frame rate, pause and speed independence', () => {
  it('different frame rates and speed/pause schedules yield the same state at the same tick', () => {
    const a = runWithFrames(() => 16.67, () => 1, 900);
    const b = runWithFrames(() => 33.3, () => 10, 900);
    let i = 0;
    const jitter = [3, 50, 7, 120, 16, 0, 999];
    const c = runWithFrames(() => jitter[i++ % jitter.length]!, (f) => [0, 1, 2, 0, 5, 10][f % 6]!, 900);
    expect(b).toBe(a);
    expect(c).toBe(a);
  });

  it('paused clock never produces ticks', () => {
    const c = new FixedStepClock();
    c.setSpeed(0);
    expect(c.paused).toBe(true);
    let total = 0;
    for (let i = 0; i < 1000; i++) total += c.advance(16);
    expect(total).toBe(0);
  });

  it('1x speed produces 10 ticks per real second; 5x produces 50', () => {
    const c = new FixedStepClock();
    let total = 0;
    for (let i = 0; i < 100; i++) total += c.advance(10);
    expect(total).toBe(10);
    c.setSpeed(5);
    total = 0;
    for (let i = 0; i < 100; i++) total += c.advance(10);
    expect(total).toBe(50);
  });

  it('rejects unknown speeds and caps work per frame, counting dropped ticks', () => {
    const c = new FixedStepClock(5, 1000);
    expect(c.setSpeed(3)).toBe(false);
    c.setSpeed(10);
    expect(c.advance(1000)).toBe(5);
    expect(c.droppedTicks).toBe(95);
  });
});
