import { describe, expect, it } from 'vitest';
import { Camera } from '../src/app/camera';
import { render, type RenderOptions } from '../src/app/render';
import { layoutSystem } from '../src/app/scale';
import { maxUndergroundSlots } from '../src/sim/constants';
import { isOcean } from '../src/sim/coords';
import { createWorld } from '../src/sim/worldgen';
import type { GameState } from '../src/sim/types';
import { hashState } from '../src/sim/session';
import { testConfig } from './helpers';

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

function view(state: GameState, radiusPx: number, extra: Partial<RenderOptions>) {
  const cam = new Camera();
  cam.resize(1280, 720);
  const vis = layoutSystem(state, 0).get(state.homeBodyId)!;
  cam.focus(vis, radiusPx / vis.r);
  return render(fakeCtx(), state, cam, { alpha: 0, now: 0, selectedUnit: null, selectedSector: null, flashes: [], ...extra });
}

describe('layer views (F1.0-03)', () => {
  const s = createWorld(testConfig({ seed: 'layers' }));
  const me = s.states[0]!.id;
  const home = s.bodies.find((b) => b.id === s.homeBodyId)!;
  const own = home.sectors.filter((x) => x.owner === me && !isOcean(home, x));
  const foreign = home.sectors.filter((x) => x.owner !== me);

  it('underground view shows slot cells only for the viewer\'s own land sectors; others are unknown', () => {
    expect(own.length).toBeGreaterThan(0);
    const st = view(s, 250, { viewLayer: 'underground', viewer: me });
    expect(st.undergroundCells).toBe(own.reduce((a, x) => a + maxUndergroundSlots(x.undergroundDepthM), 0));
    expect(st.undergroundUnknown).toBe(foreign.length);
    // A spectator (no viewer) learns nothing about anyone's underground.
    const spect = view(s, 250, { viewLayer: 'underground', viewer: null });
    expect(spect.undergroundCells).toBe(0);
    expect(spect.undergroundUnknown).toBe(home.sectors.length);
    // The surface view draws no underground cells.
    expect(view(s, 250, { viewer: me }).undergroundCells).toBe(0);
  });

  it('orbit view hides buildings and non-orbit units; surface view shows buildings', () => {
    const surf = view(s, 250, { viewer: me });
    const orb = view(s, 250, { viewLayer: 'orbit', viewer: me });
    expect(surf.buildingGroups).toBeGreaterThan(0);
    expect(orb.buildingGroups).toBe(0);
    expect(orb.unitsDrawn).toBeLessThanOrEqual(s.units.filter((u) => u.layer === 'orbit').length);
  });

  it('cutaway is drawn only on request', () => {
    expect(view(s, 250, { viewer: me }).cutaways).toBe(0);
    expect(view(s, 250, { viewer: me, cutaway: true, selectedSector: { bodyId: home.id, index: own[0]!.index } }).cutaways).toBe(1);
  });

  it('buildings are grouped: one marker per sector at medium zoom, one glyph per type up close, none far away', () => {
    const withB = home.sectors.filter((x) => Object.values(x.buildings).some((c) => c > 0));
    const types = withB.reduce((a, x) => a + Object.values(x.buildings).filter((c) => c > 0).length, 0);
    expect(view(s, 20, {}).buildingGroups).toBe(0);
    expect(view(s, 80, {}).buildingGroups).toBe(withB.length);
    // Up close, glyphs are only drawn when the sector arc has room (else aggregated).
    const close = view(s, 600, {}).buildingGroups;
    expect(close).toBe(types);
  });

  it('rendering any layer leaves the simulation state untouched', () => {
    const before = hashState(s);
    for (const viewLayer of ['surface', 'underground', 'orbit'] as const) view(s, 300, { viewLayer, viewer: me, cutaway: true });
    expect(hashState(s)).toBe(before);
  });
});
