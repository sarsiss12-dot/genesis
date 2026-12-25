/**
 * BİLİM-2 (DEC-0121): where the map and the sky screen draw a body whose orbit has not been measured: where it was last
 * seen, not where it is now (the host projection answers the same, net/view). Presentation only.
 */
import { renderTime, layoutSystem, type VisualBody } from './scale';
import { skyLevel } from '../sim/sky';
import type { GameState, Id } from '../sim/types';

const cache = new WeakMap<GameState, Map<number, Map<Id, VisualBody>>>();
function layoutAt(state: GameState, tick: number): Map<Id, VisualBody> {
  let m = cache.get(state);
  if (!m) cache.set(state, (m = new Map()));
  let l = m.get(tick);
  if (!l) {
    if (m.size > 40) m.clear();
    m.set(tick, (l = layoutSystem(state, renderTime({ tick }, 0))));
  }
  return l;
}
/** The layout as the viewer may know it. The same object when there is nothing to correct. */
export function knownLayout(state: GameState, viewer: Id | null | undefined, layout: Map<Id, VisualBody>): Map<Id, VisualBody> {
  const st = viewer == null ? undefined : state.states.find((s) => s.id === viewer);
  if (!st?.sky) return layout;
  let out = layout;
  for (const b of state.bodies) {
    const e = st.sky[String(b.id)];
    if (e?.level !== 2 || e.seen === undefined || e.seen === state.tick || skyLevel(st, b) !== 2) continue;
    const old = layoutAt(state, e.seen);
    const was = old.get(b.id)!;
    const now = layout.get(b.id)!;
    let { x, y } = was;
    // A moon seen beside a planet whose way is known goes along with it.
    const p = b.orbit?.parentId == null ? undefined : state.bodies.find((q) => q.id === b.orbit!.parentId);
    if (p && skyLevel(st, p) >= 3) {
      x += layout.get(p.id)!.x - old.get(p.id)!.x;
      y += layout.get(p.id)!.y - old.get(p.id)!.y;
    }
    if (out === layout) out = new Map(layout);
    out.set(b.id, { ...now, x, y });
  }
  return out;
}
