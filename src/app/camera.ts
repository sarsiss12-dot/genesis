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
  /**
   * View rotation (radians, F2.1-04): the screen shows the world turned by
   * `rot` around the screen centre. A body-relative follow lock turns it with
   * the body's spin so the followed surface stays still on screen. Drawing,
   * picking and panning all go through worldToScreen/screenToWorld/pan.
   */
  rot = 0;
  width = 800;
  height = 450;

  constructor(
    readonly minZoom = 0.05,
    readonly maxZoom = 2400,
  ) {}

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  worldToScreen(p: Point): Point {
    const dx = (p.x - this.cx) * this.zoom;
    const dy = (p.y - this.cy) * this.zoom;
    if (this.rot === 0) return { x: dx + this.width / 2, y: dy + this.height / 2 };
    const c = Math.cos(this.rot);
    const s = Math.sin(this.rot);
    return { x: c * dx - s * dy + this.width / 2, y: s * dx + c * dy + this.height / 2 };
  }

  screenToWorld(p: Point): Point {
    const dx = (p.x - this.width / 2) / this.zoom;
    const dy = (p.y - this.height / 2) / this.zoom;
    if (this.rot === 0) return { x: dx + this.cx, y: dy + this.cy };
    const c = Math.cos(this.rot);
    const s = Math.sin(this.rot);
    return { x: c * dx + s * dy + this.cx, y: -s * dx + c * dy + this.cy };
  }

  /** Move the view so content follows a finger/mouse drag of (dx, dy) pixels. */
  pan(dxPx: number, dyPx: number): void {
    const c = Math.cos(this.rot);
    const s = Math.sin(this.rot);
    this.cx -= (c * dxPx + s * dyPx) / this.zoom;
    this.cy -= (-s * dxPx + c * dyPx) / this.zoom;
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

/**
 * Body-relative follow lock (F2.1-04). `dist`/`phi`: the screen centre's
 * distance from the body centre and its angle in the body frame (turns);
 * `k`: body rotation + view rotation (turns), kept constant so the body's
 * surface stays still on screen while it orbits and spins (either direction).
 */
export interface FollowLock {
  bodyId: number;
  dist: number;
  phi: number;
  k: number;
}

const TAU = Math.PI * 2;

/** Lock onto a body from the current view: same centre, zoom and visible surface angle (no jump). */
export function makeLock(cam: Camera, bodyId: number, vis: { x: number; y: number; rotation: number }): FollowLock {
  const dx = cam.cx - vis.x;
  const dy = cam.cy - vis.y;
  return { bodyId, dist: Math.hypot(dx, dy), phi: Math.atan2(dy, dx) / TAU - vis.rotation, k: vis.rotation + cam.rot / TAU };
}

/** Place the camera for a lock at the body's current position and rotation. */
export function applyLock(cam: Camera, lock: FollowLock, vis: { x: number; y: number; rotation: number }): void {
  cam.rot = (lock.k - vis.rotation) * TAU;
  const a = (lock.phi + vis.rotation) * TAU;
  cam.cx = vis.x + lock.dist * Math.cos(a);
  cam.cy = vis.y + lock.dist * Math.sin(a);
}

/** Turn the locked view around the body centre by `rad` (near-zone drag); the lock stays on. */
export function rotateLock(lock: FollowLock, rad: number): void {
  lock.k += rad / TAU;
  lock.phi -= rad / TAU;
}

/** Signed smallest angle difference b - a in (-PI, PI]. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d <= -Math.PI) d += TAU;
  if (d > Math.PI) d -= TAU;
  return d;
}

/**
 * Drag zone at pointer-down (F2.1-04): 'near' within the followed body's
 * on-screen disk (plus a margin scaled with its radius), else 'far'.
 */
export function dragZone(start: Point, center: Point, radiusPx: number): 'near' | 'far' {
  return Math.hypot(start.x - center.x, start.y - center.y) <= radiusPx * 1.15 + 24 ? 'near' : 'far';
}

/** Near-zone pointers closer than this to the centre do not change the angle (no jump near the centre). */
export function stableAngleRadius(radiusPx: number): number {
  return Math.max(14, radiusPx * 0.12);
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
