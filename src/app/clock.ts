/**
 * Wall-clock pacing for the fixed-step simulation (REQ-F04, REQ-P02).
 * Converts real frame time into a whole number of ticks. The simulation
 * result depends only on which commands are applied at which tick, never on
 * frame timing, speed or pauses: those only change *when* ticks run.
 */
import { BASE_TICKS_PER_SECOND, SPEEDS, type Speed } from '../sim/constants';

export class FixedStepClock {
  speed: Speed = 1;
  /** Elapsed real time not yet converted into ticks, in microsecond-ticks (integer, no float drift). */
  private carryUs = 0;
  /** Ticks skipped because a frame needed more than maxTicksPerFrame (sim fell behind real time). */
  droppedTicks = 0;

  constructor(
    readonly maxTicksPerFrame = 40,
    readonly maxFrameMs = 250,
  ) {}

  setSpeed(speed: number): boolean {
    if (!(SPEEDS as readonly number[]).includes(speed)) return false;
    this.speed = speed as Speed;
    return true;
  }

  /** Fraction of the next tick already elapsed, in [0, 1); used for render interpolation. */
  get alpha(): number {
    return this.carryUs / 1_000_000;
  }

  get paused(): boolean {
    return this.speed === 0;
  }

  /** Returns the number of ticks to run for a frame that took `realDtMs`. */
  advance(realDtMs: number): number {
    if (this.speed === 0 || !(realDtMs > 0)) return 0;
    const dtUs = Math.round(Math.min(realDtMs, this.maxFrameMs) * 1000);
    this.carryUs += dtUs * BASE_TICKS_PER_SECOND * this.speed;
    let n = Math.floor(this.carryUs / 1_000_000);
    this.carryUs -= n * 1_000_000;
    if (n > this.maxTicksPerFrame) {
      this.droppedTicks += n - this.maxTicksPerFrame;
      n = this.maxTicksPerFrame;
    }
    return n;
  }
}
