/**
 * Canvas sizing (F1.0-01, KI-0014). The backing store must have the same
 * aspect ratio as the canvas's *actual* CSS box, otherwise the browser
 * stretches the bitmap and circles become ellipses. Mobile browsers make
 * `innerHeight`, `100vh` and the visible area disagree while the URL bar
 * shows/hides, so the size is always taken from the element's measured box.
 */
export interface CanvasSize {
  /** CSS pixels of the canvas box (camera units). */
  cssW: number;
  cssH: number;
  /** Backing-store pixels. */
  pxW: number;
  pxH: number;
  /** Context transform: backing pixels per CSS pixel, per axis. */
  sx: number;
  sy: number;
}

/** Largest device-pixel ratio used for the backing store (quality setting). */
export const DPR_CAPS = [1, 1.5, 2, 3] as const;

export function canvasSize(cssW: number, cssH: number, devicePixelRatio: number, dprCap: number): CanvasSize {
  const w = Math.max(1, cssW);
  const h = Math.max(1, cssH);
  const dpr = Math.max(0.5, Math.min(dprCap, devicePixelRatio || 1));
  const pxW = Math.max(1, Math.round(w * dpr));
  const pxH = Math.max(1, Math.round(h * dpr));
  // Per-axis scale makes the mapping exact despite integer rounding, so a
  // circle drawn in CSS units is a circle on screen (to < 1 backing pixel).
  return { cssW: w, cssH: h, pxW, pxH, sx: pxW / w, sy: pxH / h };
}

/**
 * On-screen anisotropy of a drawn circle: (CSS box aspect) / (camera aspect).
 * 1 means circles stay circles; the F0 bug gave ~0.85 with a visible URL bar.
 */
export function anisotropy(boxW: number, boxH: number, cameraW: number, cameraH: number): number {
  return boxW / boxH / (cameraW / cameraH);
}
