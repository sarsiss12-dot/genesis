/** Viewer-specific projection of the authoritative state (fog/security boundary). */
import { canonicalHash } from '../sim/canonical';
import type { GameState, Id } from '../sim/types';
import { depositKnowledge, projectedDeposits } from '../sim/knowledge';
import { FOG_SECTOR_FIELDS, HIDDEN_SECTOR_FIELDS, type SectorView, type ViewState } from './protocol';
import { isKnown } from '../sim/explore';
import { sectorOf } from '../sim/coords';
import { skyLevel } from '../sim/sky';

function skyStub(b: GameState['bodies'][number]): ViewState['bodies'][number] {
  return {
    ...b,
    name: '',
    climate: null,
    atmosphereKm: 0,
    craters: [],
    sectors: b.sectors.map((s) => ({ ...fogSector(hideSector({ ...s, known: true } as SectorView), b.seaLevelM), elevationM: null }) as unknown as SectorView),
  } as ViewState['bodies'][number];
}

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
  // F5.0-07: with celestial knowledge (new games) every body is fogged outside explored sectors.
  const fogged = (bodyId: Id) => !!me?.known && (!!me.sky || String(bodyId) in me.known);
  const visible = (bodyId: Id, sector: number) => !me || isKnown(me, bodyId, sector) || !fogged(bodyId);
  return {
    ...rest,
    viewer,
    units: units.filter((u) => {
      if (u.owner === viewer) return true;
      const b = bodies.find((x) => x.id === u.bodyId)!;
      if (u.kind === 'satellite') return skyLevel(me, b) >= 2;
      return visible(b.id, sectorOf(u.angle, b.sectors.length));
    }),
    species: species.map((sp, i) => (i === mine ? sp : null)),
    bodies: bodies.map((b) => {
      // F5.0-07: a body the viewer has not detected carries nothing but its id, kind and orbit slot;
      // a silhouette adds only its rough size. No name, climate, terrain, owners or deposits.
      const lv = skyLevel(me, b);
      if (lv < 2) return skyStub(b);
      const present = b.id === ownHome || b.sectors.some((s) => s.owner === viewer);
      const climate = b.climate && !present ? { ...b.climate, life: null } : b.climate;
      return {
        ...b,
        climate,
        sectors: b.sectors.map((s) => {
          const v = { ...s, known: true } as SectorView;
          if (s.owner !== viewer) hideSector(v);
          // F5.0-02: deposits follow the single knowledge contract (unanalysed: unknown; analysed: estimate; measured: exact).
          if (me?.assayed) {
            v.surface = projectedDeposits(depositKnowledge(state, viewer, b, s, 'surface'));
            if (v.underground) v.underground = projectedDeposits(depositKnowledge(state, viewer, b, s, 'underground'));
          }
          return visible(b.id, s.index) ? v : fogSector(v, b.seaLevelM);
        }),
      };
    }),
    states: states.map((s) => (s.id === viewer ? s : hideState(s))),
  };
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
    // F5.0-07: names, climate and terrain depend on the viewer's celestial knowledge; only the stub is common.
    bodies: rest.bodies.map((b) => (b.kind === 'star' ? b : skyStub(b as GameState['bodies'][number]))),
    states: rest.states.map((s) => hideState(s)),
    species: rest.species.map(() => null),
  };
}

export function viewHash(view: ViewState): string {
  return canonicalHash(view);
}

/** Another state's private knowledge and economy are hidden (F5.0: research and the start map too). */
function hideState<T extends { mapped?: unknown; sky?: unknown }>(s: T): Omit<T, 'mapped' | 'sky'> & { stock: null; life: null; known: null; assayed: null; research: null } {
  const { mapped: _mapped, sky: _sky, ...rest } = s;
  return { ...rest, stock: null, life: null, known: null, assayed: null, research: null };
}
