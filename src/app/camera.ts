/**
 * 2D camera in view units. Purely presentational: it never touches the
 * simulation state (REQ-A06).
 */
export interface Point {
  x: number;
  y: number;
}

export class Camera {
  /** View-space point at the centre of the screen. */
  cx = 0;
  cy = 0;
  /** Screen pixels per view unit. */
  zoom = 1;
  width = 800;
  height = 450;

  constructor(
    readonly minZoom = 0.05,
    readonly maxZoom = 400,
  ) {}

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  worldToScreen(p: Point): Point {
    return { x: (p.x - this.cx) * this.zoom + this.width / 2, y: (p.y - this.cy) * this.zoom + this.height / 2 };
  }

  screenToWorld(p: Point): Point {
    return { x: (p.x - this.width / 2) / this.zoom + this.cx, y: (p.y - this.height / 2) / this.zoom + this.cy };
  }

  /** Move the view so content follows a finger/mouse drag of (dx, dy) pixels. */
  pan(dxPx: number, dyPx: number): void {
    this.cx -= dxPx / this.zoom;
    this.cy -= dyPx / this.zoom;
  }

  /** Multiply zoom by `factor`, keeping the view point under the screen anchor fixed. */
  zoomAt(factor: number, anchor: Point): void {
    if (!(factor > 0) || !Number.isFinite(factor)) return;
    const before = this.screenToWorld(anchor);
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor));
    const after = this.screenToWorld(anchor);
    this.cx += before.x - after.x;
    this.cy += before.y - after.y;
  }

  focus(p: Point, zoom?: number): void {
    this.cx = p.x;
    this.cy = p.y;
    if (zoom !== undefined) this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, zoom));
  }
}

export interface CameraView {
  cx: number;
  cy: number;
  zoom: number;
}

/** Smooth ease-in-out (cubic), 0 → 0, 1 → 1, zero slope at both ends. */
export function easeInOut(s: number): number {
  const t = Math.min(1, Math.max(0, s));
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/**
 * A camera transition towards a (possibly moving) target point. Position is
 * blended towards the target's *current* position each frame, so a flight
 * to an orbiting planet ends exactly on it; zoom is blended geometrically so
 * zooming across orders of magnitude feels uniform. Presentation only.
 */
export class CameraFlight {
  constructor(
    readonly from: CameraView,
    readonly toZoom: number,
    readonly t0: number,
    readonly durationMs: number,
  ) {}

  progress(now: number): number {
    return this.durationMs <= 0 ? 1 : Math.min(1, Math.max(0, (now - this.t0) / this.durationMs));
  }

  at(now: number, target: Point): { view: CameraView; done: boolean } {
    const s = this.progress(now);
    const e = easeInOut(s);
    const view = {
      cx: this.from.cx + (target.x - this.from.cx) * e,
      cy: this.from.cy + (target.y - this.from.cy) * e,
      zoom: this.from.zoom * (this.toZoom / this.from.zoom) ** e,
    };
    if (s >= 1) view.zoom = this.toZoom;
    return { view, done: s >= 1 };
  }
}
