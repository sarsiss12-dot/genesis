/** Viewer-specific projection of the authoritative state (fog/security boundary). */
import { canonicalHash } from '../sim/canonical';
import type { GameState, Id } from '../sim/types';
import type { ViewState } from './protocol';

export function projectState(state: GameState, viewer: Id): ViewState {
  const { rng: _rng, states, ...rest } = structuredClone(state);
  return { ...rest, viewer, states: states.map((s) => ({ ...s, stock: s.id === viewer ? s.stock : null })) };
}

/** The part of a view that every viewer must agree on (private fields removed). */
export function publicPart(view: ViewState): Omit<ViewState, 'viewer'> {
  const { viewer: _viewer, ...rest } = structuredClone(view);
  return { ...rest, states: rest.states.map((s) => ({ ...s, stock: null })) };
}

export function viewHash(view: ViewState): string {
  return canonicalHash(view);
}
