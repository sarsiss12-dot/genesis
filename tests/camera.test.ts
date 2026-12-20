import { describe, expect, it } from 'vitest';
import { angleDelta, applyLock, Camera, dragZone, makeLock, rotateLock, stableAngleRadius } from '../src/app/camera';
import { GestureTracker, LONG_PRESS_MS, type GestureAction } from '../src/app/gestures';
import { render } from '../src/app/render';
import { pick } from '../src/app/pick';
import { layoutSystem, renderTime } from '../src/app/scale';
import { Session } from '../src/sim/session';
import { createWorld } from '../src/sim/worldgen';
import type { Envelope } from '../src/sim/commands';
import { testConfig } from './helpers';

/** A do-nothing CanvasRenderingContext2D stand-in: every method is a no-op, every property settable. */
function fakeCtx(): CanvasRenderingContext2D {
  const gradient = { addColorStop() {} };
  const target: Record<string, unknown> = {};
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k as string];
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => gradient;
      return () => undefined;
    },
    set(t, k, v) {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

describe('camera', () => {
  it('screen <-> world are inverse; zoomAt keeps the anchor fixed; zoom is clamped', () => {
    const c = new Camera(0.1, 100);
    c.resize(1000, 500);
    c.focus({ x: 30, y: -20 }, 3);
    const p = { x: 123, y: 456 };
    const w = c.screenToWorld(p);
    const back = c.worldToScreen(w);
    expect(back.x).toBeCloseTo(p.x, 9);
    expect(back.y).toBeCloseTo(p.y, 9);
    c.zoomAt(2.5, p);
    const w2 = c.screenToWorld(p);
    expect(w2.x).toBeCloseTo(w.x, 9);
    expect(w2.y).toBeCloseTo(w.y, 9);
    c.zoomAt(1e9, p);
    expect(c.zoom).toBe(100);
    c.zoomAt(1e-9, p);
    expect(c.zoom).toBe(0.1);
    c.zoomAt(NaN, p);
    expect(c.zoom).toBe(0.1);
  });

  it('pan moves content with the finger', () => {
    const c = new Camera();
    c.resize(800, 400);
    c.focus({ x: 0, y: 0 }, 2);
    const before = c.worldToScreen({ x: 10, y: 10 });
    c.pan(50, -20);
    const after = c.worldToScreen({ x: 10, y: 10 });
    expect(after.x - before.x).toBeCloseTo(50, 9);
    expect(after.y - before.y).toBeCloseTo(-20, 9);
  });
});

describe('gestures', () => {
  const rec = () => {
    const out: GestureAction[] = [];
    return { out, g: new GestureTracker((a) => out.push(a)) };
  };

  it('one-finger drag pans after the slop distance; no tap or long press afterwards', () => {
    const { out, g } = rec();
    g.down(1, { x: 100, y: 100 }, 0);
    g.move(1, { x: 105, y: 100 }, 10); // within slop: nothing
    g.move(1, { x: 130, y: 110 }, 20);
    g.move(1, { x: 140, y: 120 }, 30);
    g.update(2000);
    g.up(1, 2000);
    expect(out.map((a) => a.type)).toEqual(['dragStart', 'pan', 'pan']);
    expect(out[0]).toEqual({ type: 'dragStart', start: { x: 100, y: 100 } });
    expect(out[2]).toEqual({ type: 'pan', dx: 10, dy: 10, at: { x: 140, y: 120 } });
  });

  it('two-finger pinch emits zoom factor and centre', () => {
    const { out, g } = rec();
    g.down(1, { x: 100, y: 100 }, 0);
    g.down(2, { x: 200, y: 100 }, 5);
    g.move(2, { x: 300, y: 100 }, 20);
    expect(out).toHaveLength(1);
    const a = out[0]!;
    expect(a.type).toBe('pinch');
    if (a.type === 'pinch') {
      expect(a.factor).toBeCloseTo(2, 12);
      expect(a.center).toEqual({ x: 200, y: 100 });
    }
    g.up(1, 30);
    g.up(2, 31);
    expect(out.filter((x) => x.type === 'tap')).toHaveLength(0);
  });

  it('long press fires once after 500 ms of holding still; moving cancels it', () => {
    const { out, g } = rec();
    g.down(1, { x: 50, y: 50 }, 0);
    g.update(LONG_PRESS_MS - 1);
    expect(out).toHaveLength(0);
    g.update(LONG_PRESS_MS);
    g.update(LONG_PRESS_MS + 100);
    expect(out).toEqual([{ type: 'longPress', at: { x: 50, y: 50 } }]);
    g.up(1, 700);
    expect(out).toHaveLength(1); // no tap after a long press
    const r2 = rec();
    r2.g.down(1, { x: 50, y: 50 }, 0);
    r2.g.move(1, { x: 80, y: 50 }, 100);
    r2.g.update(1000);
    expect(r2.out.some((a) => a.type === 'longPress')).toBe(false);
  });

  it('quick taps produce tap then doubleTap', () => {
    const { out, g } = rec();
    g.down(1, { x: 10, y: 10 }, 0);
    g.up(1, 80);
    g.down(1, { x: 12, y: 11 }, 150);
    g.up(1, 220);
    expect(out.map((a) => a.type)).toEqual(['tap', 'doubleTap']);
  });
});

describe('presentation never affects the simulation (camera/render independence)', () => {
  it('rendering, picking and camera moves between ticks leave the state hash identical to a headless run', () => {
    const cfg = testConfig({ seed: 'cam', meteorsPerDay: 100 });
    const headless = new Session(createWorld(cfg));
    const viewed = new Session(createWorld(cfg));
    const cam = new Camera();
    cam.resize(1280, 720);
    const ctx = fakeCtx();
    const air = headless.state.units.find((u) => u.kind === 'aircraft')!;
    const cmd: Envelope = { issuer: air.owner, cmd: { type: 'moveUnit', unitId: air.id, targetAngle: 0.7 } };
    let stats = null;
    for (let t = 0; t < 1500; t++) {
      if (t === 10) {
        headless.submit(cmd);
        viewed.submit(cmd);
      }
      headless.tick();
      viewed.tick();
      cam.zoomAt(t % 2 ? 1.3 : 0.8, { x: t % 1280, y: t % 720 });
      cam.pan(3, -2);
      const layout = layoutSystem(viewed.state, renderTime(viewed.state, 0.5));
      cam.focus(layout.get(viewed.state.homeBodyId)!, 20 + (t % 30));
      stats = render(ctx, viewed.state, cam, { alpha: (t % 10) / 10, now: t * 16, selectedUnit: air.id, selectedSector: { bodyId: viewed.state.homeBodyId, index: 3 }, flashes: [] });
      pick(viewed.state, cam, layout, { x: 640, y: 360 });
    }
    expect(viewed.hash()).toBe(headless.hash());
    expect(stats!.sectorsDrawn).toBeGreaterThan(0);
    expect(stats!.buildingGroups).toBeGreaterThan(0);
    expect(stats!.unitsDrawn).toBeGreaterThan(0);
  });

  it('picking the home planet centre-right returns a sector of that body', () => {
    const s = createWorld(testConfig());
    const cam = new Camera();
    cam.resize(1000, 600);
    const layout = layoutSystem(s, 0);
    const vis = layout.get(s.homeBodyId)!;
    cam.focus(vis, 200 / vis.r);
    const p = pick(s, cam, layout, { x: 500 + 150, y: 300 });
    expect(p).toMatchObject({ kind: 'sector', bodyId: s.homeBodyId });
  });
});

describe('F2.1-04 body-relative follow lock', () => {
  const TAU = Math.PI * 2;
  /** World position of a body-frame surface point (angle in turns, fraction of the radius). */
  const surf = (v: { x: number; y: number; r: number; rotation: number }, turns: number, f = 1) => {
    const a = (turns + v.rotation) * TAU;
    return { x: v.x + v.r * f * Math.cos(a), y: v.y + v.r * f * Math.sin(a) };
  };
  const world = createWorld(testConfig({ seed: 'lock' }));
  const moon = world.bodies.find((b) => b.kind === 'moon');
  it('test world has a moon', () => expect(moon).toBeDefined());

  for (const spin of [1, -1] as const) {
    for (const speed of [1, 5, 10]) {
      it(`keeps the followed surface still on screen (spin ${spin}, ${speed}x, planet and moon)`, () => {
        const s = structuredClone(world);
        for (const b of s.bodies) b.spin = spin;
        const ids = [s.homeBodyId, ...(moon ? [moon.id] : [])];
        for (const id of ids) {
          const cam = new Camera();
          cam.resize(1000, 600);
          const v0 = layoutSystem(s, 100).get(id)!;
          cam.focus(surf(v0, 0.2, 0.9), 300 / v0.r);
          cam.rot = 0.3;
          const before = JSON.stringify({ cx: cam.cx, cy: cam.cy, rot: cam.rot });
          const lock = makeLock(cam, id, v0);
          applyLock(cam, lock, v0);
          const after = { cx: cam.cx, cy: cam.cy, rot: cam.rot };
          // Locking causes no jump.
          const b0 = JSON.parse(before) as typeof after;
          expect(Math.abs(after.cx - b0.cx) + Math.abs(after.cy - b0.cy) + Math.abs(after.rot - b0.rot)).toBeLessThan(1e-9);
          const p0 = cam.worldToScreen(surf(v0, 0.2, 1));
          const c0 = cam.worldToScreen(v0);
          // At 60 FPS: 10 ticks/s per speed step -> speed/6 ticks per frame, 600 frames.
          for (let f = 1; f <= 600; f++) {
            const v = layoutSystem(s, 100 + (f * speed) / 6).get(id)!;
            applyLock(cam, lock, v);
            if (f % 100 !== 0) continue;
            const p = cam.worldToScreen(surf(v, 0.2, 1));
            const c = cam.worldToScreen(v);
            expect(Math.hypot(p.x - p0.x, p.y - p0.y)).toBeLessThan(1e-6);
            expect(Math.hypot(c.x - c0.x, c.y - c0.y)).toBeLessThan(1e-6);
          }
        }
      });
    }
  }

  it('near-zone rotation turns the surface around a fixed body centre; zones and stable radius', () => {
    const s = structuredClone(world);
    const cam = new Camera();
    cam.resize(1000, 600);
    const v = layoutSystem(s, 50).get(s.homeBodyId)!;
    cam.focus(v, 200 / v.r);
    const lock = makeLock(cam, v.id, v);
    const c0 = cam.worldToScreen(v);
    const p0 = cam.worldToScreen(surf(v, 0, 1));
    rotateLock(lock, 0.5);
    applyLock(cam, lock, v);
    const c1 = cam.worldToScreen(v);
    const p1 = cam.worldToScreen(surf(v, 0, 1));
    expect(Math.hypot(c1.x - c0.x, c1.y - c0.y)).toBeLessThan(1e-6);
    expect(angleDelta(Math.atan2(p0.y - c0.y, p0.x - c0.x), Math.atan2(p1.y - c1.y, p1.x - c1.x))).toBeCloseTo(0.5, 9);
    // Zone classification by on-screen distance relative to on-screen radius.
    const ctr = { x: 500, y: 300 };
    expect(dragZone({ x: 500 + 200, y: 300 }, ctr, 200)).toBe('near');
    expect(dragZone({ x: 500 + 250, y: 300 }, ctr, 200)).toBe('near');
    expect(dragZone({ x: 500 + 260, y: 300 }, ctr, 200)).toBe('far');
    expect(dragZone({ x: 500 + 30, y: 300 }, ctr, 4)).toBe('far');
    expect(stableAngleRadius(200)).toBe(24);
    expect(stableAngleRadius(20)).toBe(14);
    expect(angleDelta(3.1, -3.1)).toBeCloseTo(TAU - 6.2, 9);
  });
});
