// F1.0-01: canvas sizing keeps circles circular; fullscreen control reports
// only observed outcomes (no false success).
import { describe, expect, it } from 'vitest';
import { anisotropy, canvasSize } from '../src/app/viewport';
import { fullscreenSupport, isStandaloneDisplay, toggleFullscreen, type FsDocument, type FsElement } from '../src/app/fullscreen';
import { Camera } from '../src/app/camera';

describe('canvas sizing (KI-0014)', () => {
  it('maps CSS units to the backing store exactly on both axes for many sizes and DPRs', () => {
    const sizes = [
      [1280, 720],
      [863, 360],
      [863, 304],
      [412, 915],
      [915, 412],
      [640, 360],
      [1919.5, 1007.25],
      [360, 863],
      [2560, 1080],
    ];
    for (const [w, h] of sizes) {
      for (const dpr of [1, 1.25, 1.5, 2, 2.625, 3, 3.5]) {
        for (const cap of [1, 1.5, 2, 3]) {
          const s = canvasSize(w!, h!, dpr, cap);
          // A circle of radius r CSS px becomes (r*sx, r*sy) backing px, shown in a
          // box of (w, h) CSS px holding (pxW, pxH) px: displayed radii must be equal.
          const rx = (10 * s.sx * w!) / s.pxW;
          const ry = (10 * s.sy * h!) / s.pxH;
          expect(Math.abs(rx - ry)).toBeLessThan(1e-9);
          expect(s.pxW).toBe(Math.round(w! * Math.min(cap, dpr)));
          expect(Math.max(s.sx, s.sy)).toBeLessThanOrEqual(cap + 1 / Math.min(w!, h!));
        }
      }
    }
  });

  it('documents the F0 failure mode: sizing from innerHeight under a 100vh box stretches circles', () => {
    // Pixel 7 landscape with a 56 px URL bar: 100vh box = 360 px, innerHeight = 304 px.
    expect(anisotropy(863, 360, 863, 304)).toBeCloseTo(0.8444, 3);
    // Sizing from the measured box (the F1.0 rule) is isotropic.
    const s = canvasSize(863, 360, 2.625, 2);
    expect(anisotropy(863, 360, s.cssW, s.cssH)).toBe(1);
  });

  it('resize keeps the camera centre and zoom, so a world point stays centred (portrait <-> landscape)', () => {
    const cam = new Camera();
    cam.resize(863, 360);
    cam.focus({ x: 120, y: -40 }, 3);
    const before = cam.screenToWorld({ x: 863 / 2, y: 180 });
    cam.resize(360, 863);
    const after = cam.screenToWorld({ x: 180, y: 863 / 2 });
    expect(after).toEqual(before);
    expect(cam.zoom).toBe(3);
    // Screen <-> world stays an isotropic similarity: equal scale on both axes.
    const a = cam.worldToScreen({ x: 0, y: 0 });
    const b = cam.worldToScreen({ x: 10, y: 10 });
    expect(b.x - a.x).toBeCloseTo(b.y - a.y, 12);
  });
});

function fakeDoc(opts: { enabled?: boolean; webkit?: boolean; deny?: boolean; noChange?: boolean }) {
  const doc: FsDocument = {
    fullscreenEnabled: opts.enabled && !opts.webkit,
    webkitFullscreenEnabled: opts.webkit,
    fullscreenElement: null,
    exitFullscreen: async () => {
      doc.fullscreenElement = null;
    },
  };
  const el: FsElement = {};
  const calls: string[] = [];
  if (opts.webkit) {
    el.webkitRequestFullscreen = () => {
      calls.push('webkit');
      doc.webkitFullscreenElement = el;
    };
    doc.webkitExitFullscreen = () => {
      doc.webkitFullscreenElement = null;
    };
    delete doc.exitFullscreen;
  } else if (opts.enabled !== undefined) {
    el.requestFullscreen = async () => {
      calls.push('standard');
      if (opts.deny) throw new Error('Permissions check failed');
      if (!opts.noChange) doc.fullscreenElement = el;
    };
  }
  return { doc, el, calls };
}

const noWait = () => Promise.resolve();

describe('fullscreen control', () => {
  it('detects support', () => {
    expect(fullscreenSupport(fakeDoc({ enabled: true }).doc, fakeDoc({ enabled: true }).el)).toBe('standard');
    const w = fakeDoc({ webkit: true });
    expect(fullscreenSupport(w.doc, w.el)).toBe('webkit');
    const n = fakeDoc({});
    expect(fullscreenSupport(n.doc, n.el)).toBe('none');
    const disabled = fakeDoc({ enabled: false });
    expect(fullscreenSupport(disabled.doc, disabled.el)).toBe('none');
  });

  it('enters and exits when supported', async () => {
    const f = fakeDoc({ enabled: true });
    expect(await toggleFullscreen(f.doc, f.el, noWait)).toEqual({ ok: true, state: 'entered' });
    expect(await toggleFullscreen(f.doc, f.el, noWait)).toEqual({ ok: true, state: 'exited' });
    expect(f.calls).toEqual(['standard']);
  });

  it('uses the prefixed API as a fallback', async () => {
    const f = fakeDoc({ webkit: true });
    expect(await toggleFullscreen(f.doc, f.el, noWait)).toEqual({ ok: true, state: 'entered' });
    expect(await toggleFullscreen(f.doc, f.el, noWait)).toEqual({ ok: true, state: 'exited' });
  });

  it('reports unsupported without calling any API', async () => {
    const f = fakeDoc({});
    expect(await toggleFullscreen(f.doc, f.el, noWait)).toEqual({ ok: false, reason: 'unsupported' });
    expect(f.calls).toEqual([]);
  });

  it('reports a denied request (rejected promise)', async () => {
    const f = fakeDoc({ enabled: true, deny: true });
    const r = await toggleFullscreen(f.doc, f.el, noWait);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.reason).toBe('denied');
  });

  it('never claims success when the state did not change', async () => {
    const f = fakeDoc({ enabled: true, noChange: true });
    const r = await toggleFullscreen(f.doc, f.el, noWait);
    expect(r).toEqual({ ok: false, reason: 'denied', detail: 'state did not change' });
  });

  it('detects installed display modes', () => {
    expect(isStandaloneDisplay(undefined)).toBe(false);
    expect(isStandaloneDisplay((q) => ({ matches: q.includes('standalone') }))).toBe(true);
    expect(isStandaloneDisplay(() => ({ matches: false }))).toBe(false);
  });
});
