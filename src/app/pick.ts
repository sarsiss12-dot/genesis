/** Screen-space picking of units, sectors and bodies (read-only). */
import { sectorOf } from '../sim/coords';
import { terrainAt } from '../sim/terrainQuery';
import type { GameState, Id } from '../sim/types';
import type { Camera, Point } from './camera';
import { unitViewPosition, type VisualBody } from './scale';
import { knowsFn } from './render';

export type PickResult = { kind: 'unit'; unitId: Id } | { kind: 'sector'; bodyId: Id; index: number } | { kind: 'body'; bodyId: Id } | null;

/** `viewer`: other states' units in sectors the viewer has not explored cannot be picked (F2.1-06). */
export function pick(state: GameState, cam: Camera, layout: Map<Id, VisualBody>, at: Point, viewer: Id | null = null): PickResult {
  const knows = knowsFn(state, viewer);
  // Units first (small targets), only when their body is drawn large enough.
  let bestUnit: { id: Id; d: number } | null = null;
  for (const u of state.units) {
    const b = state.bodies.find((x) => x.id === u.bodyId)!;
    const vis = layout.get(b.id)!;
    if (vis.r * cam.zoom < 12) continue;
    if (u.owner !== viewer && u.kind !== 'satellite' && !knows(b.id, sectorOf(u.angle, b.sectors.length))) continue;
    const sp = cam.worldToScreen(unitViewPosition(b, vis, u, cam.zoom));
    const d = Math.hypot(sp.x - at.x, sp.y - at.y);
    if (d <= 14 && (!bestUnit || d < bestUnit.d)) bestUnit = { id: u.id, d };
  }
  if (bestUnit) return { kind: 'unit', unitId: bestUnit.id };

  let best: { res: PickResult; score: number } | null = null;
  for (const b of state.bodies) {
    const vis = layout.get(b.id)!;
    const sp = cam.worldToScreen(vis);
    const sr = vis.r * cam.zoom;
    const d = Math.hypot(at.x - sp.x, at.y - sp.y);
    const reach = Math.max(sr, 8) * 1.25 + 6;
    if (d > reach) continue;
    const score = d / Math.max(sr, 8);
    let res: PickResult = { kind: 'body', bodyId: b.id };
    if (b.kind !== 'star' && sr > 10 && b.sectors.length) {
      let world = (Math.atan2(at.y - sp.y, at.x - sp.x) - cam.rot) / (2 * Math.PI);
      if (world < 0) world += 1;
      // F2.1-03: the same terrain query as drawing and anchoring (seam and spin handled there).
      res = { kind: 'sector', bodyId: b.id, index: terrainAt(b, world - vis.rotation).sector };
    }
    if (!best || score < best.score) best = { res, score };
  }
  return best ? best.res : null;
}
