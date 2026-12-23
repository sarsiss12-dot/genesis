/** KOMPLEKS-3 K3-4/K3-5: modules as volumes, two geometry families, a people's mark in the outline, footprint and determinism. */
import { describe, expect, it } from 'vitest';
import { COMPLEX_FILL, drawBayWork, drawComplexForm, type ComplexArt } from '../src/app/complexArt';
import { planUnits, UNIT_TOP } from '../src/app/moduleArt';
import { ART_BASES } from '../src/app/baseArt';
import { MARK_MAX, raceMark } from '../src/sim/raceMark';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { BUILDING_TYPES, type BuildingType } from '../src/sim/types';

const list = (t: BuildingType, n: number) => Array.from({ length: n }, () => ({ type: t }));
const TYPES = BUILDING_TYPES.filter((t) => t !== 'pylon');
const people = (over: Partial<SpeciesDesign>, anatomy: Partial<SpeciesDesign['anatomy']>) => raceMark({ ...DEFAULT_SPECIES, ...over, anatomy: { ...DEFAULT_SPECIES.anatomy, ...anatomy } }, 3);
const UPRIGHT = people({ name: 'U' }, { plan: 'bilateralUpright', legs: 2, arms: 2, head: 'crested' });
const RADIAL = people({ name: 'R' }, { plan: 'radial', head: 'none', tail: 'none', eyes: 3, arms: 0, legs: 0, tentacles: 5 });
const WORM = people({ name: 'W' }, { plan: 'segmented', legs: 8, manipulator: 'mandibles' });

/** Path commands with their numbers through the transforms used here (translate, scale, rotate), without any colour. */
function outline(a: Partial<ComplexArt>, u = 100): { trace: string; kinds: string; minX: number; maxX: number; minY: number; maxY: number } {
  const out: string[] = [];
  let m = [1, 0, 0, 1, 0, 0];
  const st: [number[], boolean][] = [];
  // Surface lines are clipped to the body they are on: only what is outside a clip can reach out.
  let clipped = false;
  const box = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9 };
  const at = (x: number, y: number) => {
    const X = m[0]! * x + m[2]! * y + m[4]!;
    const Y = m[1]! * x + m[3]! * y + m[5]!;
    expect(Number.isFinite(X) && Number.isFinite(Y)).toBe(true);
    if (!clipped) { box.minX = Math.min(box.minX, X); box.maxX = Math.max(box.maxX, X); box.minY = Math.min(box.minY, Y); box.maxY = Math.max(box.maxY, Y); }
    return `${X.toFixed(1)},${Y.toFixed(1)}`;
  };
  const mul = (b: number[]) => { m = [m[0]! * b[0]! + m[2]! * b[1]!, m[1]! * b[0]! + m[3]! * b[1]!, m[0]! * b[2]! + m[2]! * b[3]!, m[1]! * b[2]! + m[3]! * b[3]!, m[0]! * b[4]! + m[2]! * b[5]! + m[4]!, m[1]! * b[4]! + m[3]! * b[5]! + m[5]!]; };
  const add = (k: string, ...p: [number, number][]) => out.push(`${k}(${p.map(([x, y]) => at(x, y)).join(' ')})`);
  const fn: Record<string, (...v: number[]) => void> = {
    save: () => st.push([[...m], clipped]), restore: () => ([m, clipped] = st.pop()!), clip: () => (clipped = true), translate: (x, y) => mul([1, 0, 0, 1, x!, y!]), scale: (x, y) => mul([x!, 0, 0, y!, 0, 0]), rotate: (r) => mul([Math.cos(r!), Math.sin(r!), -Math.sin(r!), Math.cos(r!), 0, 0]),
    moveTo: (x, y) => add('M', [x!, y!]), lineTo: (x, y) => add('L', [x!, y!]), quadraticCurveTo: (a1, b1, x, y) => { out.push(`c${(a1! + b1!).toFixed(1)}`); add('Q', [x!, y!]); }, bezierCurveTo: (a1, b1, a2, b2, x, y) => { out.push(`c${(a1! + b1! + a2! + b2!).toFixed(1)}`); add('C', [x!, y!]); },
    arc: (x, y, r) => add('A', [x! - r!, y! - r!], [x! + r!, y!]), ellipse: (x, y, r, q) => add('E', [x! - r!, y! - q!], [x! + r!, y!]), rect: (x, y, w, h) => add('R', [x!, y!], [x! + w!, y! + h!]), fillRect: (x, y, w, h) => add('r', [x!, y!], [x! + w!, y! + h!]), strokeRect: () => undefined,
  };
  const ctx = new Proxy({ lineWidth: 1 } as Record<string, unknown>, {
    get: (o, k) => (k in o ? o[k as string] : (fn[k as string] ?? ((..._: unknown[]) => (String(k).startsWith('create') ? { addColorStop() {} } : undefined)))),
    set: (o, k, v) => ((o[k as string] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  drawComplexForm(ctx, { style: 'lattice', base: 'boron', family: 'life', width: 1, modules: [], seed: 3, sealed: false, damage: 0, color: () => '#888888', mark: UPRIGHT, ...a }, u, u);
  expect(st.length).toBe(0);
  return { trace: out.join(';'), kinds: out.map((x) => x[0]).join(''), ...box };
}

describe('K3-5 modules are volumes', () => {
  it('one volume per module inside the footprint, in the same order on every device', () => {
    for (const mark of [UPRIGHT, RADIAL, WORM, 0, MARK_MAX])
      for (const w of [1, 2, 3])
        for (const n of [0, 1, 3, 5, w * 5, w * 5 + 40]) {
          const mods = Array.from({ length: n }, (_, k) => ({ type: TYPES[(k * 7) % TYPES.length]! }));
          const p = planUnits(w, mods, mark, COMPLEX_FILL);
          expect(p.length).toBe(Math.min(n, w * 5));
          expect(planUnits(w, mods, mark, COMPLEX_FILL)).toEqual(p);
          for (const q of p) {
            expect(Math.abs(q.x) + q.w / 2).toBeLessThanOrEqual((w * COMPLEX_FILL) / 2 + 1e-9);
            expect(q.h).toBeGreaterThan(0);
            expect(q.h).toBeLessThanOrEqual(UNIT_TOP);
          }
          const xs = p.map((q) => q.x).sort((a, b) => a - b);
          for (let k = 1; k < xs.length; k++) expect(xs[k]! - xs[k - 1]!).toBeGreaterThan(p[0]!.w * 0.99);
        }
  });

  it('equal modules stand together and every module more adds width and height; removing it gives the old form back', () => {
    const mixed = planUnits(2, [{ type: 'solar' }, { type: 'battery' }, { type: 'solar' }, { type: 'geothermal' }, { type: 'battery' }, { type: 'solar' }], UPRIGHT, COMPLEX_FILL);
    const order = [...mixed].sort((a, b) => a.x - b.x).map((q) => q.type);
    expect(order.filter((t, i) => i > 0 && t !== order[i - 1]).length).toBe(2);
    for (const t of TYPES) {
      const size = [1, 2, 3, 4, 5].map((n) => {
        const p = planUnits(1, list(t, n), UPRIGHT, COMPLEX_FILL);
        return { w: p.reduce((a, q) => a + q.w, 0), h: Math.max(...p.map((q) => q.h)), area: p.reduce((a, q) => a + q.draw * q.h, 0) };
      });
      for (let k = 1; k < size.length; k++) {
        expect(size[k]!.w, t).toBeGreaterThan(size[k - 1]!.w * 1.15);
        expect(size[k]!.area, t).toBeGreaterThan(size[k - 1]!.area * 1.1);
      }
      expect(size[4]!.h, t).toBeGreaterThan(size[0]!.h * 1.3);
    }
    const five = outline({ modules: list('storage', 5) }).trace;
    expect(outline({ modules: list('storage', 4) }).trace).not.toBe(five);
    expect(outline({ modules: [...list('storage', 4), { type: 'storage' }] }).trace).toBe(five);
    // One switched off keeps its place and its volume.
    expect(planUnits(1, [{ type: 'mine', off: true }, { type: 'mine' }], UPRIGHT, COMPLEX_FILL).map((q) => q.off)).toEqual([true, false]);
  });

  it('nothing is drawn below the ground or into the next slot, for any people, craft and function', () => {
    const u = 100;
    for (const craft of [undefined, 'organic'] as const)
      for (const mark of [UPRIGHT, RADIAL, WORM, 0, MARK_MAX, 123456, 9876543])
        for (const t of TYPES) {
          const o = outline({ craft, mark, modules: list(t, 5) }, u);
          expect(o.maxY, `${craft} ${mark} ${t}`).toBeLessThanOrEqual(5);
          expect(o.minY, `${craft} ${mark} ${t}`).toBeGreaterThan(-u * 0.8);
          expect(Math.max(-o.minX, o.maxX), `${craft} ${mark} ${t}`).toBeLessThanOrEqual(u * 0.5);
        }
  });
});

describe('K3-4 architecture of a people', () => {
  it('machines and grown buildings are two geometries, not one in two colours, for every function and base element', () => {
    for (const base of ART_BASES) for (const t of TYPES) {
      const a = outline({ base, modules: list(t, 3) });
      const b = outline({ base, modules: list(t, 3), craft: 'organic' });
      expect(a.kinds, `${base} ${t}`).not.toBe(b.kinds);
    }
  });
  it('functions stay apart inside each craft, and the base element shapes both', () => {
    for (const craft of [undefined, 'organic'] as const) {
      expect(new Set(TYPES.map((t) => outline({ craft, modules: list(t, 5) }).trace)).size).toBe(TYPES.length);
      expect(new Set(ART_BASES.map((base) => outline({ craft, base, modules: list('housing', 5) }).kinds)).size).toBe(4);
    }
  });
  it('two peoples of one base element, solvent and craft differ in plain outline; the same people never varies', () => {
    for (const craft of [undefined, 'organic'] as const) {
      const f = [UPRIGHT, RADIAL, WORM].map((mark) => outline({ craft, mark, modules: list('housing', 4) }));
      expect(new Set(f.map((x) => x.kinds)).size).toBe(3);
      expect(outline({ craft, mark: RADIAL, modules: list('housing', 4) }).trace).toBe(f[1]!.trace);
    }
  });
  it('a colony from elsewhere keeps its own form and only gains a bed under it', () => {
    for (const craft of [undefined, 'organic'] as const) {
      const own = outline({ craft, modules: list('housing', 4) });
      const far = outline({ craft, modules: list('housing', 4), foreign: true });
      expect(far.trace.startsWith(own.trace)).toBe(true);
      expect(far.trace.length).toBeGreaterThan(own.trace.length);
      expect(Math.max(-far.minX, far.maxX)).toBeLessThanOrEqual(50);
    }
  });
  it('the work frame of a place follows a gallery that stands on legs', () => {
    const calls: number[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, { get: (o, k) => (k in o ? o[k as string] : (...a: number[]) => { if (k === 'translate') calls.push(a[1]!); }), set: (o, k, v) => ((o[k as string] = v), true) }) as unknown as CanvasRenderingContext2D;
    for (const mark of [WORM, UPRIGHT]) drawBayWork(ctx, { style: 'lattice', base: 'boron', mark, sealed: false, width: 1 }, 100, 0, 500);
    expect(calls[0]).toBeLessThan(-2);
    expect(calls[1]! + 0).toBe(0);
  });
});
