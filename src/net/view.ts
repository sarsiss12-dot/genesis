/** Viewer-specific projection of the authoritative state (fog/security boundary). */
import { canonicalHash } from '../sim/canonical';
import type { GameState, Id, ResourceMap } from '../sim/types';
import { isAssayed, siteEstimate } from '../sim/economy';
import { FOG_SECTOR_FIELDS, HIDDEN_SECTOR_FIELDS, type SectorView, type ViewState } from './protocol';
import { isKnown } from '../sim/explore';
import { sectorOf } from '../sim/coords';

function hideSector(s: SectorView): SectorView {
  for (const k of HIDDEN_SECTOR_FIELDS) (s as Record<string, unknown>)[k] = null;
  return s;
}

function fogSector(s: SectorView, seaLevelM: number): SectorView {
  for (const k of FOG_SECTOR_FIELDS) (s as Record<string, unknown>)[k] = null;
  if (s.elevationM !== null && s.elevationM < seaLevelM) s.elevationM = null;
  s.known = false;
  return s;
}

export function projectState(state: GameState, viewer: Id): ViewState {
  const { rng: _rng, states, bodies, species, units, ...rest } = structuredClone(state);
  const me = states.find((s) => s.id === viewer);
  const mine = me?.speciesIndex ?? -1;
  const ownHome = species[mine]?.homeBodyId ?? -1;
  // F2.1-06: on bodies the viewer explores, unexplored sectors are fogged and other states' units there are hidden.
  const fogged = (bodyId: Id) => !!me?.known && String(bodyId) in me.known;
  const visible = (bodyId: Id, sector: number) => !me || isKnown(me, bodyId, sector) || !fogged(bodyId);
  return {
    ...rest,
    viewer,
    units: units.filter((u) => {
      if (u.owner === viewer || u.kind === 'satellite') return true;
      const b = bodies.find((x) => x.id === u.bodyId)!;
      return visible(b.id, sectorOf(u.angle, b.sectors.length));
    }),
    species: species.map((sp, i) => (i === mine ? sp : null)),
    bodies: bodies.map((b) => {
      const present = b.id === ownHome || b.sectors.some((s) => s.owner === viewer);
      const climate = b.climate && !present ? { ...b.climate, life: null } : b.climate;
      return {
        ...b,
        climate,
        sectors: b.sectors.map((s) => {
          const v = { ...s, known: true } as SectorView;
          if (s.owner !== viewer) hideSector(v);
          // F4.0-03: deposits that the viewer has not analysed show only a site estimate (order of magnitude).
          if (me?.assayed && !isAssayed(me, b.id, s.index)) {
            if (v.surface) v.surface = estimate(v.surface);
            if (v.underground) v.underground = estimate(v.underground);
          }
          return visible(b.id, s.index) ? v : fogSector(v, b.seaLevelM);
        }),
      };
    }),
    states: states.map((s) => (s.id === viewer ? s : { ...s, stock: null, life: null, known: null, assayed: null })),
  };
}

function estimate(m: ResourceMap): ResourceMap {
  const out: ResourceMap = {};
  for (const [k, v] of Object.entries(m) as [keyof ResourceMap, number][]) out[k] = siteEstimate(v);
  return out;
}

/**
 * The part of a view that every viewer must agree on (private and
 * viewer-dependent fields removed; unit visibility depends on exploration
 * since F2.1-06, so units are left out).
 */
export function publicPart(view: ViewState): Omit<ViewState, 'viewer'> {
  const { viewer: _viewer, ...rest } = structuredClone(view);
  return {
    ...rest,
    units: [],
    bodies: rest.bodies.map((b) => ({ ...b, climate: b.climate && { ...b.climate, life: null }, sectors: b.sectors.map((s) => fogSector(hideSector(s), b.seaLevelM)) })),
    states: rest.states.map((s) => ({ ...s, stock: null, life: null, known: null, assayed: null })),
    species: rest.species.map(() => null),
  };
}

export function viewHash(view: ViewState): string {
  return canonicalHash(view);
}
