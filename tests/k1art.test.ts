// KOMPLEKS-1: the complex sprite cache holds a whole built-up world (108 slots) and stays within its memory bound.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { complexSpriteStats, drawComplexCached, type ComplexArt } from '../src/app/complexArt';
import type { BuildingType } from '../src/sim/types';

/** A 2D context that accepts everything; `getTransform` as given, so the sprite path runs. */
function fakeCtx(scale: number): CanvasRenderingContext2D {
  const grad = { addColorStop() {} };
  return new Proxy({} as Record<string, unknown>, {
    get: (o, k) => (k === 'getTransform' ? () => ({ a: scale, b: 0 }) : k in o ? o[k as string] : (...a: unknown[]) => (String(k).startsWith('create') ? grad : k === 'measureText' ? { width: String(a[0]).length } : undefined)),
    set: (o, k, v) => ((o[k as string] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}
const TYPES: BuildingType[] = ['housing', 'farm', 'pump', 'solar', 'mine', 'storage'];
const art = (i: number, extra = 0): ComplexArt => ({ style: 'lattice', base: 'carbon', family: 'life', width: 1, modules: [...Array.from({ length: 5 }, (_, k) => ({ type: TYPES[Math.floor(i / 6 ** k) % 6]! })), ...Array.from({ length: extra }, () => ({ type: 'housing' as BuildingType }))], seed: 0, sealed: false, damage: 0, color: () => '#888' });

describe('KOMPLEKS-1 complex sprites', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('108 different complexes are rasterised once, not every frame; many sizes stay within the pixel bound', () => {
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx(1) }) });
    const ctx = fakeCtx(1);
    const frame = () => { for (let i = 0; i < 108; i++) drawComplexCached(ctx, art(i), 40); };
    frame();
    const first = complexSpriteStats();
    expect(first.count).toBe(108);
    frame();
    frame();
    expect(complexSpriteStats().draws).toBe(first.draws);
    // Modules beyond the drawn bays (a legacy complex) do not make another sprite when the crown stays the same.
    drawComplexCached(ctx, art(0, 1), 40);
    drawComplexCached(ctx, art(0, 200), 40);
    expect(complexSpriteStats().draws).toBe(first.draws);
    for (let i = 0; i < 400; i++) drawComplexCached(ctx, art(i), 400);
    const s = complexSpriteStats();
    expect(s.pixels).toBeLessThanOrEqual(16e6);
    expect(s.count).toBeLessThanOrEqual(512);
  });
});
