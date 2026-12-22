// F6.3-CLOSE-05: map role pictograms (layout, grouping, projection, LOD, fog, HUD, picking).
import { describe, expect, it } from 'vitest';
import { Camera } from '../src/app/camera';
import { hitSymbol, layoutSymbols, SYMBOL_MIN_PX, symbolUnit, unitRole, type SymbolInput } from '../src/app/mapSymbols';
import { layoutSystem, unitViewPosition } from '../src/app/scale';
import { createWorld } from '../src/sim/worldgen';
import type { GameState, Id, Unit, VehicleClass } from '../src/sim/types';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';

const TAU = Math.PI * 2;

function world(): { s: GameState; me: Id; other: Id } {
  const s = createWorld(testConfig({ seed: 'close05', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted' }));
  s.units = [];
  const me = (s.states.find((x) => x.life?.colonies.length) ?? s.states[0]!).id;
  const other = s.states.find((x) => x.id !== me)?.id ?? me + 1;
  return { s, me, other };
}
let nextId = 9000;
function unit(s: GameState, owner: Id, angle: number, kind: Unit['kind'], cls?: VehicleClass): Unit {
  const u = {
    id: nextId++,
    owner,
    bodyId: s.homeBodyId,
    kind,
    layer: kind === 'aircraft' || cls === 'air' ? 'atmosphere' : 'surface',
    angle,
    altitudeKm: cls === 'sub' ? -0.2 : kind === 'aircraft' || cls === 'air' ? 2 : 0,
    targetAngle: null,
    status: 'idle',
    surveyEnd: -1,
    ...(kind === 'vehicle' ? { vehicle: { look: { cls, parts: [] }, task: { kind: 'idle' }, fuel: 1000, km: 0 } } : {}),
  } as unknown as Unit;
  s.units.push(u);
  return u;
}
function input(s: GameState, me: Id, over: Partial<SymbolInput> = {}): { inp: SymbolInput; cam: Camera; c: { x: number; y: number }; sr: number } {
  const cam = new Camera();
  cam.resize(1000, 600);
  const layout = layoutSystem(s, 0);
  const vis = layout.get(s.homeBodyId)!;
  cam.focus(vis, 200 / vis.r);
  const inp: SymbolInput = { state: s, cam, layout, viewer: me, layer: 'surface', selectedUnit: null, visible: (u) => u.owner === me, nearPx: () => 360, workerArcPx: 36, rects: [], width: 1000, height: 600, ...over };
  return { inp, cam, c: cam.worldToScreen(vis), sr: vis.r * cam.zoom };
}

describe('F6.3-CLOSE-05 role of a unit', () => {
  it('maps scout team, land, air, aquatic; orbit has no pictogram', () => {
    const { s, me } = world();
    expect(unitRole(unit(s, me, 0.1, 'scout'))).toBe('scout');
    expect(unitRole(unit(s, me, 0.1, 'vehicle', 'land'))).toBe('land');
    expect(unitRole(unit(s, me, 0.1, 'vehicle', 'air'))).toBe('air');
    expect(unitRole(unit(s, me, 0.1, 'vehicle', 'sub'))).toBe('sub');
    expect(unitRole(unit(s, me, 0.1, 'vehicle', 'sea'))).toBe('sub');
    expect(unitRole(unit(s, me, 0.1, 'aircraft'))).toBe('air');
    expect(unitRole(unit(s, me, 0.1, 'ground'))).toBe('worker');
    expect(unitRole({ kind: 'satellite', layer: 'orbit' } as Unit)).toBeNull();
  });
});

describe('F6.3-CLOSE-05 projection', () => {
  it('the disc sits on the outward ray of the real position; the leader ends at that position; no sector snap', () => {
    const { s, me } = world();
    const u = unit(s, me, 0.1234, 'vehicle', 'land');
    const { inp, cam, c, sr } = input(s, me);
    const m = layoutSymbols(inp).marks[0]!;
    const vis = inp.layout.get(s.homeBodyId)!;
    const real = cam.worldToScreen(unitViewPosition(s.bodies.find((b) => b.id === s.homeBodyId)!, vis, u, cam.zoom));
    expect(m.ax).toBeCloseTo(real.x, 6);
    expect(m.ay).toBeCloseTo(real.y, 6);
    // Collinear with the body centre, outside the surface.
    const cross = (m.ax - c.x) * (m.y - c.y) - (m.ay - c.y) * (m.x - c.x);
    expect(Math.abs(cross) / (Math.hypot(m.ax - c.x, m.ay - c.y) * Math.hypot(m.x - c.x, m.y - c.y))).toBeLessThan(1e-9);
    expect(Math.hypot(m.x - c.x, m.y - c.y)).toBeGreaterThan(sr + 10);
    // A move inside one sector (1/64 turn = 0.0156) moves the disc: it follows the unit, not the sector.
    u.angle += 0.004;
    const m2 = layoutSymbols(inp).marks[0]!;
    expect(Math.hypot(m2.x - m.x, m2.y - m.y)).toBeGreaterThan(1);
    expect(Math.atan2(m2.y - c.y, m2.x - c.x) - Math.atan2(m.y - c.y, m.x - c.x)).toBeCloseTo(0.004 * TAU, 3);
  });

  it('pan moves the disc with the planet; view rotation turns it about the planet centre', () => {
    const { s, me } = world();
    unit(s, me, 0.3, 'scout');
    const { inp, cam, c } = input(s, me);
    const m0 = layoutSymbols(inp).marks[0]!;
    cam.cx += 12 / cam.zoom;
    const c1 = cam.worldToScreen(inp.layout.get(s.homeBodyId)!);
    const m1 = layoutSymbols(inp).marks[0]!;
    expect(m1.x - m0.x).toBeCloseTo(c1.x - c.x, 6);
    expect(m1.y - m0.y).toBeCloseTo(c1.y - c.y, 6);
    cam.cx -= 12 / cam.zoom;
    cam.rot = 0.5;
    const c2 = cam.worldToScreen(inp.layout.get(s.homeBodyId)!);
    const m2 = layoutSymbols(inp).marks[0]!;
    const d = Math.atan2(m2.y - c2.y, m2.x - c2.x) - Math.atan2(m0.y - c.y, m0.x - c.x);
    expect(Math.cos(d - 0.5)).toBeGreaterThan(0.9999);
    // Text stays horizontal: the disc is a point; nothing in a mark carries a rotation.
    expect(Object.keys(m2)).not.toContain('rot');
  });
});

describe('F6.3-CLOSE-05 grouping and selection', () => {
  it('same owner and class close together share one disc with the real count; other classes stay apart', () => {
    const { s, me } = world();
    const a = unit(s, me, 0.2, 'vehicle', 'land');
    const b = unit(s, me, 0.2005, 'vehicle', 'land');
    const c3 = unit(s, me, 0.201, 'vehicle', 'land');
    const air = unit(s, me, 0.2, 'vehicle', 'air');
    const { inp } = input(s, me);
    const { marks } = layoutSymbols(inp);
    const land = marks.find((m) => m.role === 'land')!;
    expect(land.count).toBe(3);
    expect(land.ids).toEqual([a.id, b.id, c3.id]);
    const am = marks.find((m) => m.role === 'air')!;
    expect(am.count).toBe(1);
    expect(am.ids).toEqual([air.id]);
    // Discs do not overlap.
    expect(Math.hypot(land.x - am.x, land.y - am.y)).toBeGreaterThanOrEqual(land.r + am.r);
  });

  it('a selected member leads its group; repeated taps walk the real ids', () => {
    const { s, me } = world();
    const ids = [0.4, 0.4004, 0.4008].map((a) => unit(s, me, a, 'scout').id);
    const { inp } = input(s, me, { selectedUnit: ids[1]! });
    const m = layoutSymbols(inp).marks[0]!;
    expect(m.selected).toBe(true);
    expect(m.ids[0]).toBe(ids[1]);
    expect(m.count).toBe(3);
    expect(symbolUnit(m, null)).toBe(ids[1]);
    expect(symbolUnit(m, ids[1]!)).toBe(m.ids[1]);
    expect(symbolUnit(m, m.ids[2]!)).toBe(ids[1]);
    expect(hitSymbol([m], m.x + 3, m.y - 3)).toBe(m);
    expect(hitSymbol([m], m.x + m.r + 20, m.y)).toBeNull();
  });

  it('groups across the 0/360 screen seam', () => {
    const { s, me } = world();
    const { inp, cam } = input(s, me);
    const vis = inp.layout.get(s.homeBodyId)!;
    const a = 0.6;
    cam.rot = Math.PI - (a + vis.rotation) * TAU;
    unit(s, me, a - 0.0004, 'vehicle', 'sub');
    unit(s, me, a + 0.0004, 'vehicle', 'sub');
    const subs = layoutSymbols(inp).marks.filter((m) => m.role === 'sub');
    expect(subs.length).toBe(1);
    expect(subs[0]!.count).toBe(2);
  });

  it('different owners never merge', () => {
    const { s, me, other } = world();
    unit(s, me, 0.7, 'scout');
    unit(s, other, 0.7002, 'scout');
    const { inp } = input(s, me, { visible: () => true });
    expect(layoutSymbols(inp).marks.filter((m) => m.role === 'scout').length).toBe(2);
  });
});

describe('F6.3-CLOSE-05 LOD, fog, HUD, workers', () => {
  it('near zoom draws the real model (no disc); a tiny body draws none', () => {
    const { s, me } = world();
    unit(s, me, 0.1, 'vehicle', 'land');
    const { inp, sr } = input(s, me, { nearPx: () => 150 });
    expect(sr).toBeGreaterThan(150);
    expect(layoutSymbols(inp).marks.length).toBe(0);
    inp.cam.zoom *= (SYMBOL_MIN_PX - 5) / sr;
    expect(layoutSymbols({ ...inp, nearPx: () => 360 }).marks.length).toBe(0);
  });

  it('fog: units the sight rule hides get no disc (same rule as the units)', () => {
    const { s, me, other } = world();
    unit(s, other, 0.1, 'scout');
    const { inp } = input(s, me);
    expect(layoutSymbols(inp).marks.length).toBe(0);
  });

  it('a disc never lands under a HUD rectangle: it moves aside or hides; a selected one shows over labels', () => {
    const { s, me } = world();
    const u = unit(s, me, 0.15, 'scout');
    const { inp } = input(s, me);
    const m0 = layoutSymbols(inp).marks[0]!;
    const rect = { x0: m0.x - 20, y0: m0.y - 20, x1: m0.x + 20, y1: m0.y + 20 };
    const { marks, hidden } = layoutSymbols({ ...inp, rects: [rect] });
    for (const m of marks) expect(m.x + m.r < rect.x0 || m.x - m.r > rect.x1 || m.y + m.r < rect.y0 || m.y - m.r > rect.y1).toBe(true);
    expect(marks.length + hidden).toBe(1);
    const all = { x0: 0, y0: 0, x1: 1000, y1: 600 };
    expect(layoutSymbols({ ...inp, rects: [all] }).marks.length).toBe(0);
    expect(layoutSymbols({ ...inp, rects: [all], selectedUnit: u.id }).marks.length).toBe(0);
    // Labels (activity) everywhere: an unselected disc hides, the selected one is still drawn (on top).
    expect(layoutSymbols({ ...inp, obstacles: [all] }).marks.length).toBe(0);
    expect(layoutSymbols({ ...inp, obstacles: [all], selectedUnit: u.id }).marks.length).toBe(1);
  });

  it("worker crews: the viewer's working orders show a pickaxe disc per site; tap gives the sector", () => {
    const { s, me } = world();
    const st = s.states.find((x) => x.id === me)!;
    const col = st.life!.colonies[0]!;
    col.orders = [
      { id: 1, kind: 'build', building: 'housing', sector: 5, layer: 'surface', done: 10, work: 100, crew: 50 } as never,
      { id: 2, kind: 'build', building: 'housing', sector: 30, layer: 'surface', done: 0, work: 100, crew: 0, wait: 'crew' } as never,
    ];
    s.homeBodyId = col.bodyId;
    const { inp } = input(s, me);
    const w = layoutSymbols(inp).marks.filter((m) => m.role === 'worker');
    expect(w.length).toBe(1);
    expect(w[0]!.sector).toBe(5);
    expect(w[0]!.ids).toEqual([]);
    expect(symbolUnit(w[0]!, null)).toBeNull();
  });

  it('500 units lay out in a few ms with at most one disc per class group', () => {
    const { s, me } = world();
    const classes: VehicleClass[] = ['land', 'air', 'sub'];
    for (let k = 0; k < 500; k++) unit(s, me, (k * 0.618) % 1, 'vehicle', classes[k % 3]);
    const { inp } = input(s, me);
    layoutSymbols(inp);
    const t0 = performance.now();
    const { marks, hidden } = layoutSymbols(inp);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(25);
    expect(marks.reduce((n, m) => n + m.count, 0) + hidden).toBeGreaterThan(0);
    expect(marks.length).toBeLessThan(500 / 3);
  });
});
