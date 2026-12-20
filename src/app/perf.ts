/** Rolling performance statistics (F0-09). Measured values only. */
export class RollingStats {
  private buf: Float64Array;
  private n = 0;
  private i = 0;
  total = 0;

  constructor(readonly capacity = 600) {
    this.buf = new Float64Array(capacity);
  }

  add(v: number): void {
    this.buf[this.i] = v;
    this.i = (this.i + 1) % this.capacity;
    if (this.n < this.capacity) this.n++;
    this.total++;
  }

  get count(): number {
    return this.n;
  }

  values(): number[] {
    return Array.from(this.buf.subarray(0, this.n));
  }

  summary(): { n: number; mean: number; p50: number; p95: number; p99: number; max: number } {
    const v = this.values().sort((a, b) => a - b);
    if (!v.length) return { n: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0 };
    const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))]!;
    return { n: v.length, mean: v.reduce((a, x) => a + x, 0) / v.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: v[v.length - 1]! };
  }

  reset(): void {
    this.n = 0;
    this.i = 0;
  }
}

export class PerfMonitor {
  readonly frame = new RollingStats(1200);
  readonly render = new RollingStats(1200);
  readonly tick = new RollingStats(4000);
  readonly ticksPerFrame = new RollingStats(1200);

  reset(): void {
    this.frame.reset();
    this.render.reset();
    this.tick.reset();
    this.ticksPerFrame.reset();
  }

  report() {
    const f = this.frame.summary();
    return {
      fps: f.mean > 0 ? 1000 / f.mean : 0,
      frameMs: f,
      renderMs: this.render.summary(),
      tickMs: this.tick.summary(),
      ticksPerFrame: this.ticksPerFrame.summary(),
    };
  }
}
