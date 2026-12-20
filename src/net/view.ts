/** Viewer-specific projection of the authoritative state (fog/security boundary). */
import { canonicalHash } from '../sim/canonical';
import type { GameState, Id } from '../sim/types';
import { HIDDEN_SECTOR_FIELDS, type SectorView, type ViewState } from './protocol';

function hideSector<T extends SectorView>(s: T): T {
  for (const k of HIDDEN_SECTOR_FIELDS) (s as Record<string, unknown>)[k] = null;
  return s;
}

export function projectState(state: GameState, viewer: Id): ViewState {
  const { rng: _rng, states, bodies, species, ...rest } = structuredClone(state);
  const mine = states.find((s) => s.id === viewer)?.speciesIndex ?? -1;
  const ownHome = species[mine]?.homeBodyId ?? -1;
  return {
    ...rest,
    viewer,
    species: species.map((sp, i) => (i === mine ? sp : null)),
    bodies: bodies.map((b) => {
      const present = b.id === ownHome || b.sectors.some((s) => s.owner === viewer);
      const climate = b.climate && !present ? { ...b.climate, life: null } : b.climate;
      return { ...b, climate, sectors: b.sectors.map((s) => (s.owner === viewer ? s : hideSector(s as SectorView))) };
    }),
    states: states.map((s) => ({ ...s, stock: s.id === viewer ? s.stock : null })),
  };
}

/** The part of a view that every viewer must agree on (private fields removed). */
export function publicPart(view: ViewState): Omit<ViewState, 'viewer'> {
  const { viewer: _viewer, ...rest } = structuredClone(view);
  return {
    ...rest,
    bodies: rest.bodies.map((b) => ({ ...b, climate: b.climate && { ...b.climate, life: null }, sectors: b.sectors.map((s) => hideSector(s)) })),
    states: rest.states.map((s) => ({ ...s, stock: null })),
    species: rest.species.map(() => null),
  };
}

export function viewHash(view: ViewState): string {
  return canonicalHash(view);
}
