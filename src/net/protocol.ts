/**
 * Command/snapshot boundary between an authoritative host and clients (F0-08).
 * All messages cross the transport as JSON strings, so no object is shared.
 */
import type { Envelope, Command } from '../sim/commands';
import type { Speed } from '../sim/constants';
import type { Body, GameState, Id, PoliticalState, Sector, SpeciesRecord } from '../sim/types';

/**
 * 2 since F1.0: schema-2 sectors and hidden underground fields.
 * 3 since F2.0-01: schema-3 bodies carry a spin direction.
 * 4 since F2.0-03: species (other states' designs hidden) and climates.
 * 5 since F2.1-01/06: schema-5 state (species v2, flora, life economy,
 * exploration); sectors carry `known` and unexplored sectors are fogged.
 * 6 since F3.0: schema-6 state (colony ledger, labour/harvest commands,
 * sector fauna and soil, fogged like flora).
 * 9 since F5.0: schema-9 state (research; other states' research hidden), one
 * knowledge contract for deposits (unanalysed deposits unknown, analysed ones
 * an estimate, exact only with measuring research).
 */
export const PROTOCOL_VERSION = 9;

export type Role = 'admin' | 'player';

/** A political state as seen by a viewer: other states' stocks are hidden. */
export type StateView = Omit<PoliticalState, 'stock' | 'life' | 'known' | 'assayed' | 'research'> & { stock: PoliticalState['stock'] | null; life: PoliticalState['life'] | null; known: PoliticalState['known'] | null; assayed: PoliticalState['assayed'] | null; research: PoliticalState['research'] | null };

/**
 * Sector fields only the sector's owner may see (F1.0-03 knowledge boundary):
 * buried deposits and their depth (discovery is F3-03) and underground
 * excavations/occupancy. For everyone else they are null ("unknown"), never
 * a fake value.
 */
export const HIDDEN_SECTOR_FIELDS = ['underground', 'undergroundDepthM', 'excavatedSlots', 'undergroundBuildings'] as const;
export type HiddenSectorField = (typeof HIDDEN_SECTOR_FIELDS)[number];
/**
 * Fields of a sector the viewer has not explored (F2.1-06, only for states
 * with a knowledge map): its resources, flora, occupants and buildings are
 * unknown (null; fauna and soil since F3.0); the depth of an unexplored seabed is unknown too
 * (elevationM null); land elevation stays visible from orbit.
 */
export const FOG_SECTOR_FIELDS = ['surface', 'flora', 'fauna', 'soil', 'owner', 'population', 'buildings', 'damage'] as const;
export type FogSectorField = (typeof FOG_SECTOR_FIELDS)[number];
export type SectorView = Omit<Sector, HiddenSectorField | FogSectorField | 'elevationM'> & { [K in HiddenSectorField | FogSectorField]: Sector[K] | null } & { elevationM: number | null; known: boolean };
export type BodyView = Omit<Body, 'sectors'> & { sectors: SectorView[] };

/** What a client may know. The RNG state is never sent (it would reveal future events). */
/**
 * Species of other states are unknown until contact (first contact is
 * GEN-DIP-01, later); so is the biochemistry of life on worlds where the
 * viewer has no presence. Physical climate data stays visible (KI-0016: no
 * astronomy fog yet).
 */
export type ViewState = Omit<GameState, 'states' | 'rng' | 'bodies' | 'species'> & { bodies: BodyView[]; states: StateView[]; species: (SpeciesRecord | null)[]; viewer: Id };

export interface Snapshot {
  tick: number;
  speed: Speed;
  /** SHA-256 of the canonical view, so the client can verify what it received. */
  viewHash: string;
  view: ViewState;
}

export type ClientMessage =
  | { t: 'hello'; protocol: number; stateId: Id }
  | { t: 'command'; clientSeq: number; cmd: Command }
  | { t: 'setSpeed'; clientSeq: number; speed: number }
  | { t: 'resync' };

export type HostMessage =
  | { t: 'welcome'; stateId: Id; role: Role; snapshot: Snapshot }
  | { t: 'snapshot'; snapshot: Snapshot }
  | { t: 'ack'; clientSeq: number; applyTick: number }
  | { t: 'applied'; clientSeq: number; tick: number }
  | { t: 'reject'; clientSeq: number | null; reason: string }
  | { t: 'speed'; speed: Speed; by: Id }
  | { t: 'error'; reason: string };

export type { Envelope };
