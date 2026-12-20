/**
 * Pointer gesture recogniser (touch + mouse), independent of the DOM so it can
 * be unit-tested. Long press is detected by polling `update(now)` each frame
 * rather than timers. Emits high-level actions for the camera and UI.
 */
import type { Point } from './camera';

export type GestureAction =
  | { type: 'dragStart'; start: Point }
  | { type: 'pan'; dx: number; dy: number; at: Point }
  | { type: 'pinch'; factor: number; center: Point; dx: number; dy: number }
  | { type: 'tap'; at: Point }
  | { type: 'doubleTap'; at: Point }
  | { type: 'longPress'; at: Point };

export const LONG_PRESS_MS = 500;
export const TAP_SLOP_PX = 10;
const DOUBLE_TAP_MS = 300;

interface Track {
  id: number;
  start: Point;
  last: Point;
  startTime: number;
}

export class GestureTracker {
  private tracks = new Map<number, Track>();
  private moved = false;
  private multi = false;
  private longPressFired = false;
  private lastTapTime = -Infinity;
  private lastTapAt: Point = { x: 0, y: 0 };

  constructor(private emit: (a: GestureAction) => void) {}

  get activePointers(): number {
    return this.tracks.size;
  }

  down(id: number, p: Point, now: number): void {
    if (this.tracks.size === 0) {
      this.moved = false;
      this.multi = false;
      this.longPressFired = false;
    }
    this.tracks.set(id, { id, start: p, last: p, startTime: now });
    if (this.tracks.size > 1) this.multi = true;
  }

  move(id: number, p: Point, _now: number): void {
    const t = this.tracks.get(id);
    if (!t) return;
    if (this.tracks.size === 1) {
      if (!this.moved && Math.hypot(p.x - t.start.x, p.y - t.start.y) > TAP_SLOP_PX) {
        this.moved = true;
        // The drag is classified by where the pointer went down (F2.1-04); a second finger cancels it.
        if (!this.multi && !this.longPressFired) this.emit({ type: 'dragStart', start: t.start });
      }
      if (this.moved && !this.longPressFired && !this.multi) this.emit({ type: 'pan', dx: p.x - t.last.x, dy: p.y - t.last.y, at: p });
      t.last = p;
      return;
    }
    if (this.tracks.size >= 2) {
      const [a, b] = [...this.tracks.values()];
      const prevA = a!.last;
      const prevB = b!.last;
      t.last = p;
      const nowA = a!.last;
      const nowB = b!.last;
      const d0 = Math.hypot(prevA.x - prevB.x, prevA.y - prevB.y);
      const d1 = Math.hypot(nowA.x - nowB.x, nowA.y - nowB.y);
      const c0 = { x: (prevA.x + prevB.x) / 2, y: (prevA.y + prevB.y) / 2 };
      const c1 = { x: (nowA.x + nowB.x) / 2, y: (nowA.y + nowB.y) / 2 };
      this.moved = true;
      if (d0 > 0 && d1 > 0) this.emit({ type: 'pinch', factor: d1 / d0, center: c1, dx: c1.x - c0.x, dy: c1.y - c0.y });
    }
  }

  up(id: number, now: number): void {
    const t = this.tracks.get(id);
    if (!t) return;
    this.tracks.delete(id);
    if (this.tracks.size > 0) return;
    if (this.moved || this.multi || this.longPressFired) return;
    if (now - this.lastTapTime < DOUBLE_TAP_MS && Math.hypot(t.last.x - this.lastTapAt.x, t.last.y - this.lastTapAt.y) < TAP_SLOP_PX * 3) {
      this.lastTapTime = -Infinity;
      this.emit({ type: 'doubleTap', at: t.last });
      return;
    }
    this.lastTapTime = now;
    this.lastTapAt = t.last;
    this.emit({ type: 'tap', at: t.last });
  }

  cancel(id: number): void {
    this.tracks.delete(id);
    this.moved = true;
  }

  /** Call every frame; fires a long press once a single pointer has been held still long enough. */
  update(now: number): void {
    if (this.tracks.size !== 1 || this.moved || this.multi || this.longPressFired) return;
    const t = [...this.tracks.values()][0]!;
    if (now - t.startTime >= LONG_PRESS_MS) {
      this.longPressFired = true;
      this.emit({ type: 'longPress', at: t.last });
    }
  }
}
