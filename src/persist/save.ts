/**
 * Versioned save format with a migration chain (F0-04, DEC-0009).
 * Saves are written canonically, so the same state always produces the same bytes.
 */
import { canonicalHash, canonicalize } from '../sim/canonical';
import type { LogEntry } from '../sim/session';
import type { GameState } from '../sim/types';
import { validateState } from './validate';

export const SAVE_FORMAT = 'genesis-save';
export const SAVE_VERSION = 3;

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  tick: number;
  /** SHA-256 of the canonical state, checked on load to detect corruption. */
  stateHash: string;
  state: GameState;
  log: LogEntry[];
}

/** Migration from version n to n + 1, keyed by n. Operates on raw JSON. */
export type Migration = (save: Record<string, unknown>) => Record<string, unknown>;

/**
 * Production migrations (DEC-0009, DEC-0015).
 * v1 -> v2 (F1.0-03): state schema 2 adds per-sector underground slots.
 * Old worlds start with no excavations, so the simulation continues exactly
 * as under v1 (tested against a real FOUNDATION.0 save fixture).
 * v2 -> v3 (F2.0-01): state schema 3 adds the body spin direction. Old worlds
 * all turned with +1, so they keep it and continue exactly as before.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: (save) => {
    const state = save.state as { schema: number; bodies: { sectors: Record<string, unknown>[] }[] };
    state.schema = 2;
    for (const b of state.bodies) for (const s of b.sectors) Object.assign(s, { excavatedSlots: 0, undergroundBuildings: {} });
    return save;
  },
  2: (save) => {
    const state = save.state as { schema: number; bodies: Record<string, unknown>[] };
    state.schema = 3;
    for (const b of state.bodies) b.spin = 1;
    return save;
  },
};

export class SaveError extends Error {
  constructor(
    readonly code: 'parse' | 'format' | 'version-newer' | 'version-invalid' | 'migration-missing' | 'integrity' | 'invalid-state',
    message: string,
  ) {
    super(message);
    this.name = 'SaveError';
  }
}

export function createSave(state: GameState, log: readonly LogEntry[]): string {
  const save: SaveFile = { format: SAVE_FORMAT, version: SAVE_VERSION, tick: state.tick, stateHash: canonicalHash(state), state, log: [...log] };
  return canonicalize(save);
}

export interface LoadOptions {
  currentVersion?: number;
  migrations?: Readonly<Record<number, Migration>>;
  /** Validate the state structure for the current version (default true). */
  validate?: boolean;
}

export function loadSave(text: string, opts: LoadOptions = {}): { state: GameState; log: LogEntry[]; migratedFrom: number } {
  const current = opts.currentVersion ?? SAVE_VERSION;
  const migrations = opts.migrations ?? MIGRATIONS;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new SaveError('parse', `save is not valid JSON: ${(err as Error).message}`);
  }
  if (typeof raw !== 'object' || raw === null || (raw as Record<string, unknown>).format !== SAVE_FORMAT) throw new SaveError('format', 'not a GENESIS save file');
  let save = raw as Record<string, unknown>;
  const version = save.version;
  if (!Number.isSafeInteger(version) || (version as number) < 1) throw new SaveError('version-invalid', `invalid save version ${String(version)}`);
  if ((version as number) > current) throw new SaveError('version-newer', `save version ${String(version)} is newer than supported version ${current}`);

  // Integrity check on the state exactly as stored, before any migration.
  if (typeof save.stateHash !== 'string' || canonicalHash(save.state) !== save.stateHash) throw new SaveError('integrity', 'state hash mismatch: save is corrupted or was modified');

  for (let v = version as number; v < current; v++) {
    const m = migrations[v];
    if (!m) throw new SaveError('migration-missing', `no migration from save version ${v} to ${v + 1}`);
    save = m(structuredClone(save));
    save.version = v + 1;
  }

  if (opts.validate !== false) {
    const errors = validateState(save.state);
    if (errors.length) throw new SaveError('invalid-state', `invalid state: ${errors.slice(0, 5).join('; ')}`);
  }
  if (!Array.isArray(save.log)) throw new SaveError('invalid-state', 'log must be an array');
  return { state: save.state as GameState, log: save.log as LogEntry[], migratedFrom: version as number };
}
