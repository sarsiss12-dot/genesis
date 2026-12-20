/**
 * In-memory network for tests: messages are JSON strings delivered after a
 * configurable latency (in virtual milliseconds) with optional seeded jitter,
 * which can reorder messages. No real sockets (KI-0002).
 */
import { nextFloat, seedRng, type RngState } from '../sim/rng';

interface InFlight {
  deliverAt: number;
  order: number;
  to: string;
  from: string;
  data: string;
}

export type Handler = (from: string, data: string) => void;

export class LoopbackNetwork {
  now = 0;
  private queue: InFlight[] = [];
  private handlers = new Map<string, Handler>();
  private order = 0;
  private rng: RngState;
  delivered = 0;

  constructor(
    public latencyMs = 0,
    public jitterMs = 0,
    seed = 'net',
  ) {
    this.rng = seedRng(seed, 'network');
  }

  attach(address: string, handler: Handler): void {
    this.handlers.set(address, handler);
  }

  detach(address: string): void {
    this.handlers.delete(address);
    this.queue = this.queue.filter((m) => m.to !== address && m.from !== address);
  }

  isAttached(address: string): boolean {
    return this.handlers.has(address);
  }

  send(from: string, to: string, data: string): void {
    if (!this.handlers.has(from) || !this.handlers.has(to)) return; // disconnected endpoints drop messages
    const jitter = this.jitterMs > 0 ? nextFloat(this.rng) * this.jitterMs : 0;
    this.queue.push({ deliverAt: this.now + this.latencyMs + jitter, order: this.order++, to, from, data });
  }

  /**
   * Advance virtual time by `ms`, delivering messages in delivery-time order.
   * Event-driven: replies sent during delivery that fall due before the end
   * of the interval are delivered in the same call.
   */
  advance(ms: number): void {
    const target = this.now + ms;
    for (;;) {
      let next: InFlight | null = null;
      for (const m of this.queue) {
        if (m.deliverAt > target) continue;
        if (!next || m.deliverAt < next.deliverAt || (m.deliverAt === next.deliverAt && m.order < next.order)) next = m;
      }
      if (!next) break;
      this.queue.splice(this.queue.indexOf(next), 1);
      this.now = Math.max(this.now, next.deliverAt);
      const h = this.handlers.get(next.to);
      if (h) {
        this.delivered++;
        h(next.from, next.data);
      }
    }
    this.now = target;
  }

  get inFlight(): number {
    return this.queue.length;
  }
}
