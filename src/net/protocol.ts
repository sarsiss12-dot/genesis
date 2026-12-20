/**
 * Command/snapshot boundary between an authoritative host and clients (F0-08).
 * All messages cross the transport as JSON strings, so no object is shared.
 */
import type { Envelope, Command } from '../sim/commands';
import type { Speed } from '../sim/constants';
import type { GameState, Id, PoliticalState, ResourceMap } from '../sim/types';

export const PROTOCOL_VERSION = 1;

export type Role = 'admin' | 'player';

/** A political state as seen by a viewer: other states' stocks are hidden. */
export type StateView = Omit<PoliticalState, 'stock'> & { stock: ResourceMap | null };

/** What a client may know. The RNG state is never sent (it would reveal future events). */
export type ViewState = Omit<GameState, 'states' | 'rng'> & { states: StateView[]; viewer: Id };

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
