// F6.3-CLOSE-01: near view geometry helpers (window of visible samples, anchor on the drawn outline).
import { describe, expect, it } from 'vitest';
import { nearWindow, smoothedAt, surfacePoint } from '../src/app/render';
import type { Profile } from '../src/app/relief';

const TAU = Math.PI * 2;
function profile(n: number, f: (k: number) => number, liquid: (k: number) => boolean = () => false): Profile {
  const solid = new Float32Array(n);
  const top = new Float32Array(n);
  const liq = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    solid[k] = f(k);
    liq[k] = liquid(k) ? 1 : 0;
    top[k] = liq[k] ? Math.max(1, solid[k]!) : solid[k]!;
  }
  let maxTop = 0;
  let minTop = Infinity;
  let maxDepth = 0;
  for (let k = 0; k < n; k++) {
    maxTop = Math.max(maxTop, top[k]!);
    minTop = Math.min(minTop, top[k]!);
    maxDepth = Math.max(maxDepth, top[k]! - solid[k]!);
  }
  return { n, solid, top, liquid: liq, maxTop, span: maxTop - minTop, maxDepth } as Profile;
}

describe('F6.3-CLOSE-01 surfacePoint (anchor on the drawn smoothed outline)', () => {
  it('on a circle: point on the rim, normal radial', () => {
    const p = profile(256, () => 1);
    for (const turns of [0, 0.1, 0.37, 0.5, 0.999]) {
      const q = surfacePoint(p, turns, 'top', 100, 50, 1000, 0.2);
      expect(Math.hypot(q.x - 100, q.y - 50)).toBeCloseTo(1000, 0);
      const radial = (turns + 0.2) * TAU;
      expect(Math.cos(q.a - radial)).toBeGreaterThan(0.9999);
      expect(q.up).toBeCloseTo(radial, 9);
    }
  });
  it('at a sample it sits on the smoothed value (what the quadratic chain passes through), not the raw sample', () => {
    // A sharp single-sample peak: the raw sample is 1.02, the drawn curve passes (1 + 6*1.02 + 1)/8.
    const p = profile(512, (k) => (k === 100 ? 1.02 : 1));
    const r = 2000;
    const q = surfacePoint(p, 100 / 512, 'top', 0, 0, r, 0);
    expect(Math.hypot(q.x, q.y) / r).toBeCloseTo(smoothedAt(p.top, 100), 4);
    expect(Math.hypot(q.x, q.y) / r).toBeLessThan(1.02 - 0.004);
  });
  it('is continuous between samples and the normal follows the slope', () => {
    const n = 512;
    const p = profile(n, (k) => 1 + 0.01 * Math.sin((TAU * 8 * k) / n));
    const r = 3000;
    let prev = surfacePoint(p, 0, 'top', 0, 0, r, 0);
    let maxStep = 0;
    for (let i = 1; i <= 400; i++) {
      const q = surfacePoint(p, i / 400 / 8, 'top', 0, 0, r, 0);
      maxStep = Math.max(maxStep, Math.hypot(q.x - prev.x, q.y - prev.y));
      prev = q;
    }
    // 1/8 turn over 400 steps: about 5.9 px each; no jump at sample boundaries.
    expect(maxStep).toBeLessThan(8);
    // On a rising flank (radius grows with angle) the normal leans back against the direction of travel.
    const q = surfacePoint(p, 0.5 / n, 'top', 0, 0, r, 0);
    expect(Math.sin(q.a - q.up)).toBeLessThan(-0.05);
  });
  it('reports the depth of liquid from the smoothed top and seabed', () => {
    const p = profile(256, (k) => (k > 50 && k < 90 ? 0.99 : 1.001), (k) => k > 50 && k < 90);
    const q = surfacePoint(p, 70 / 256, 'solid', 0, 0, 1000, 0);
    expect(q.liquid).toBe(true);
    expect(q.depthPx).toBeCloseTo(1000 * (smoothedAt(p.top, 70) - smoothedAt(p.solid, 70)), 6);
  });
});

describe('F6.3-CLOSE-01 nearWindow (samples that can reach the view)', () => {
  it('is null when the body centre is in the view (every sample may show)', () => {
    expect(nearWindow(512, 400, 200, 0, 800, 400, 64)).toBeNull();
  });
  it('keeps the arc facing the view and drops the far side', () => {
    // Body centre 3000 px below a 800x400 view: the arc at the top of the body (screen angle -90°) shows.
    const n = 1536;
    const near = nearWindow(n, 400, 3200, 0, 800, 400, 64)!;
    const at = (deg: number) => Math.round((((deg / 360) % 1) + 1) % 1 * n) % n;
    expect(near(at(-90))).toBe(true);
    expect(near(at(-85))).toBe(true);
    expect(near(at(90))).toBe(false);
    expect(near(at(0))).toBe(false);
    const kept = Array.from({ length: n }, (_, k) => near(k)).filter(Boolean).length;
    expect(kept).toBeGreaterThan(10);
    expect(kept).toBeLessThan(n / 8);
  });
  it('follows the body rotation and covers every sample whose outline point is on screen', () => {
    const n = 1024;
    const x = 400;
    const y = 2600;
    const r = 2400;
    for (const rot of [0, 0.13, 0.5, 0.77]) {
      const near = nearWindow(n, x, y, rot, 800, 400, 0)!;
      for (let k = 0; k < n; k++) {
        const a = (k / n + rot) * TAU;
        const px = x + r * Math.cos(a);
        const py = y + r * Math.sin(a);
        if (px >= 0 && px <= 800 && py >= 0 && py <= 400) expect(near(k)).toBe(true);
      }
    }
  });
});
