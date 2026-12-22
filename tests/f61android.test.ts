import { describe, expect, it } from 'vitest';
import { HUD_SCALES, normalizeHudScale } from '../src/app/hudScale';
import { Camera, applyLock, makeLock } from '../src/app/camera';

describe('F6.1-01a HUD scale steps', () => {
  it('offers 70–120 % with 100 as the default', () => {
    expect([...HUD_SCALES]).toEqual([70, 80, 90, 100, 110, 120]);
    expect(normalizeHudScale(undefined)).toBe(100);
    expect(normalizeHudScale('x')).toBe(100);
    expect(normalizeHudScale(NaN)).toBe(100);
  });
  it('maps the pre-F6.1 stored values (90/100/115) and out-of-range values onto the steps', () => {
    expect(normalizeHudScale(90)).toBe(90);
    expect(normalizeHudScale(100)).toBe(100);
    expect(normalizeHudScale(115)).toBe(110);
    expect(normalizeHudScale(40)).toBe(70);
    expect(normalizeHudScale(300)).toBe(120);
  });
});

describe('F6.1-01c two-finger pan while following', () => {
  it('a pan applied under the lock is kept in the body frame as the body moves and turns', () => {
    const cam = new Camera();
    cam.zoom = 50;
    let vis = { x: 100, y: 0, rotation: 0.1 };
    cam.cx = vis.x;
    cam.cy = vis.y;
    let lock = makeLock(cam, 1, vis);
    applyLock(cam, lock, vis);
    // Two fingers move 120 px: the same call path as Game.onGesture('pinch') (pan, zoom, relock).
    cam.pan(120, 0);
    cam.zoomAt(1, { x: cam.width / 2, y: cam.height / 2 });
    lock = makeLock(cam, 1, vis);
    const off0 = Math.hypot(cam.cx - vis.x, cam.cy - vis.y);
    expect(off0 * cam.zoom).toBeCloseTo(120, 3);
    // The body orbits on and spins: the follow keeps the offset length, turned with the body.
    vis = { x: 80, y: 60, rotation: 0.35 };
    applyLock(cam, lock, vis);
    expect(Math.hypot(cam.cx - vis.x, cam.cy - vis.y)).toBeCloseTo(off0, 9);
    // On screen the body sits at the same place as right after the pan (the view turns with it).
    const s = cam.worldToScreen(vis);
    expect(Math.hypot(s.x - cam.width / 2, s.y - cam.height / 2)).toBeCloseTo(120, 3);
  });
});
