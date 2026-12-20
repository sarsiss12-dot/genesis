/**
 * Command/snapshot boundary between an authoritative host and clients (F0-08).
 * All messages cross the transport as JSON strings, so no object is shared.
 */
import type { Envelope, Command } from '../sim/commands';
import type { Speed } from '../sim/constants';
import type { Body, GameState, Id, PoliticalState, ResourceMap, Sector, SpeciesRecord } from '../sim/types';

/**
 * 2 since F1.0: schema-2 sectors and hidden underground fields.
 * 3 since F2.0-01: schema-3 bodies carry a spin direction.
 * 4 since F2.0-03: species (other states' designs hidden) and climates.
 */
export const PROTOCOL_VERSION = 4;

export type Role = 'admin' | 'player';

/** A political state as seen by a viewer: other states' stocks are hidden. */
export type StateView = Omit<PoliticalState, 'stock'> & { stock: ResourceMap | null };

/**
 * Sector fields only the sector's owner may see (F1.0-03 knowledge boundary):
 * buried deposits and their depth (discovery is F3-03) and underground
 * excavations/occupancy. For everyone else they are null ("unknown"), never
 * a fake value.
 */
export const HIDDEN_SECTOR_FIELDS = ['underground', 'undergroundDepthM', 'excavatedSlots', 'undergroundBuildings'] as const;
export type HiddenSectorField = (typeof HIDDEN_SECTOR_FIELDS)[number];
export type SectorView = Omit<Sector, HiddenSectorField> & { [K in HiddenSectorField]: Sector[K] | null };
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
