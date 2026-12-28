/** Screen-space picking of units, buildings, sectors and bodies (read-only). */
import { terrainAt } from '../sim/terrainQuery';
import type { BuildingType, GameState, Id, WorkOrder } from '../sim/types';
import type { Camera, Point } from './camera';
import { unitAnchor, type VisualBody } from './scale';
import { knowsFn, layoutBuildings, layoutComplexes, mainType, onComplex, siteGround } from './render';
import { isOcean } from '../sim/coords';
import { skyFn } from '../sim/sky';
import { frameSightFn } from '../sim/sight';
import { PROFILE_MIN_PX, reliefScale, surfaceFactor } from './relief';

export type PickResult =
  | { kind: 'unit'; unitId: Id }
  | { kind: 'building'; bodyId: Id; sector: number; building: BuildingType | null; owner: Id | null; complex?: Id }
  /** YERSEC-04: things seen here once, by key (app/traces). */
  | { kind: 'trace'; bodyId: Id; sector: number; keys: string[] }
  | { kind: 'sector'; bodyId: Id; index: number; frac?: number }
  | { kind: 'body'; bodyId: Id }
  | null;

const TAU = Math.PI * 2;

/**
 * `viewer`: other states' units and buildings in sectors the viewer has not
 * explored cannot be picked (F2.1-06, F5.0-02). Buildings use the renderer's
 * own placement (layoutBuildings) at the same zoom, rotation and ground, so a
 * tap hits exactly what is drawn (0/360 seam and spin included).
 */
export function pick(state: GameState, cam: Camera, layout: Map<Id, VisualBody>, at: Point, viewer: Id | null = null): PickResult {
  const knows = knowsFn(state, viewer);
  // F5.0-07: hidden bodies cannot be picked; silhouettes and detected bodies only as a whole body.
  const sky = skyFn(state, viewer);
  const sight = frameSightFn(state, viewer);
  // Units first (small targets), only when their body is drawn large enough.
  let bestUnit: { id: Id; d: number } | null = null;
  for (const u of state.units) {
    const b = state.bodies.find((x) => x.id === u.bodyId)!;
    const vis = layout.get(b.id)!;
    if (vis.r * cam.zoom < 12 && !(b.kind === 'star' && u.spaceflight)) continue;
    // F5.1-01: the same rule as the renderer and the host projection (live sight, sim/sight).
    if (!sight.unit(u)) continue;
    const sp = cam.worldToScreen(unitAnchor(state, b, vis, u, cam.zoom));
    const d = Math.hypot(sp.x - at.x, sp.y - at.y);
    if (d <= 14 && (!bestUnit || d < bestUnit.d)) bestUnit = { id: u.id, d };
  }
  if (bestUnit) return { kind: 'unit', unitId: bestUnit.id };

  // Buildings next: the drawn symbol under the finger.
  const me = viewer == null ? undefined : state.states.find((q) => q.id === viewer);
  let bestB: { res: PickResult; d: number } | null = null;
  for (const b of state.bodies) {
    if (b.kind === 'star' || !b.sectors.length || sky(b) < 3) continue;
    const vis = layout.get(b.id)!;
    const sr = vis.r * cam.zoom;
    if (sr <= 25) continue;
    const sp = cam.worldToScreen(vis);
    if (Math.hypot(at.x - sp.x, at.y - sp.y) > sr * 1.6 + 30) continue;
    const n = b.sectors.length;
    // F5.1-02: the same ground as the renderer: the seabed in liquid sectors.
    const ground = b.surfaceKind === 'rocky' && sr >= PROFILE_MIN_PX ? (i: number, f = 0.5) => surfaceFactor(b, (i + f) / n, isOcean(b, b.sectors[i]!) ? 'solid' : 'top', reliefScale(sr)) : () => 1;
    const orders = new Map<number, WorkOrder[]>();
    for (const o of me?.life?.colonies.find((c) => c.bodyId === b.id)?.orders ?? []) if (o.layer === 'surface') orders.set(o.sector, [...(orders.get(o.sector) ?? []), o]);
    const seen = (i: number) => b.sectors[i]!.owner === viewer || (knows(b.id, i) && sight.live(b.id, i));
    const rot = vis.rotation + cam.rot / TAU;
    // KOMPLEKS-1: the drawn building of a complex, over its whole width.
    for (const m of layoutComplexes(b, sr, rot, seen, siteGround(b, sr))) {
      const d = Math.hypot(at.x - (sp.x + m.x), at.y - (sp.y + m.y)) / m.width;
      if (!onComplex(m, at.x - sp.x, at.y - sp.y) || (bestB && bestB.d <= d)) continue;
      const sec = b.sectors[m.sector]!;
      bestB = { res: { kind: 'building', bodyId: b.id, sector: m.sector, building: mainType(sec.macro!.find((c) => c.id === m.id)!), owner: sec.owner, complex: m.id }, d };
    }
    const marks = layoutBuildings(b, sr, rot, seen, ground, orders);
    for (const m of marks) {
      const d = Math.hypot(at.x - (sp.x + m.x), at.y - (sp.y + m.y));
      if (d <= m.hit && (!bestB || d < bestB.d)) bestB = { res: { kind: 'building', bodyId: b.id, sector: m.sector, building: m.type, owner: b.sectors[m.sector]!.owner, ...(m.complex !== undefined ? { complex: m.complex } : {}) }, d };
    }
  }
  if (bestB) return bestB.res;
  return pickGround(state, cam, layout, at, viewer);
}

/** The body or the tile of its surface under a point, whatever stands there (placement on the map). */
export function pickGround(state: GameState, cam: Camera, layout: Map<Id, VisualBody>, at: Point, viewer: Id | null = null): PickResult {
  const sky = skyFn(state, viewer);
  let best: { res: PickResult; score: number } | null = null;
  for (const b of state.bodies) {
    const lv = sky(b);
    if (lv === 0) continue;
    const vis = layout.get(b.id)!;
    const sp = cam.worldToScreen(vis);
    const sr = vis.r * cam.zoom;
    const d = Math.hypot(at.x - sp.x, at.y - sp.y);
    const reach = Math.max(sr, 8) * 1.25 + 6;
    if (d > reach) continue;
    const score = d / Math.max(sr, 8);
    let res: PickResult = { kind: 'body', bodyId: b.id };
    if (b.kind !== 'star' && lv >= 3 && sr > 10 && b.sectors.length) {
      let world = (Math.atan2(at.y - sp.y, at.x - sp.x) - cam.rot) / (2 * Math.PI);
      if (world < 0) world += 1;
      // F2.1-03: the same terrain query as drawing and anchoring (seam and spin handled there).
      const tq = terrainAt(b, world - vis.rotation);
      // F5.1-02: where in the sector the tap fell (0..1), for placing a ghost building.
      res = { kind: 'sector', bodyId: b.id, index: tq.sector, frac: Math.min(0.999999, Math.max(0, tq.bodyAngle * b.sectors.length - tq.sector)) };
    }
    if (!best || score < best.score) best = { res, score };
  }
  return best ? best.res : null;
}
