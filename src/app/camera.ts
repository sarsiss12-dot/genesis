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
