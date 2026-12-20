/**
 * Versioned save format with a migration chain (F0-04, DEC-0009).
 * Saves are written canonically, so the same state always produces the same bytes.
 */
import { canonicalHash, canonicalize } from '../sim/canonical';
import type { LogEntry } from '../sim/session';
import type { GameState } from '../sim/types';
import { validateState } from './validate';
import { canonicalDesign, DEFAULT_SPECIES, isDesignV1, upgradeDesign } from '../sim/species';
import { initialFlora } from '../sim/biosphere';
import { targetTempK } from '../sim/environment';
import { assignClimates, fittedGreenhouse } from '../sim/worldgen';
import type { Body } from '../sim/types';

export const SAVE_FORMAT = 'genesis-save';
export const SAVE_VERSION = 5;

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
 * v3 -> v4 (F2.0-03/04): state schema 4 adds species (every state gets the
 * neutral default species, whose effects are all at their base value, so the
 * simulation continues exactly as before) and body climates, computed as for a
 * classic (non-pregame) world.
 * v4 -> v5 (F2.1-01/06): species designs move to the v2 body-plan model
 * (upgradeDesign keeps every v1 part's point cost), sectors get their native
 * flora cover (derived, no RNG), units an explore flag (off), and states the
 * food/life-liquid economy and exploration fog switched OFF (life and known
 * null): old worlds get no free stock, no starvation loop and no reset, and
 * continue exactly as before (tested with real F2.0 saves).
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
  3: (save) => {
    const state = save.state as { schema: number; homeBodyId: number; bodies: Body[]; states: Record<string, unknown>[]; species?: unknown };
    state.schema = 4;
    const home = state.bodies.find((b) => b.id === state.homeBodyId);
    if (!home || !home.orbit) throw new Error('v3 save without a valid home planet');
    assignClimates(state.bodies, home, DEFAULT_SPECIES, fittedGreenhouse(state.bodies, home, targetTempK(DEFAULT_SPECIES)), true);
    state.species = [{ origin: 'default', design: structuredClone(DEFAULT_SPECIES_V1), homeBodyId: home.id }];
    for (const x of state.states) x.speciesIndex = 0;
    return save;
  },
  4: (save) => {
    const state = save.state as { schema: number; config: { species?: unknown }; species: { design: unknown }[]; bodies: Body[]; states: Record<string, unknown>[]; units: Record<string, unknown>[] };
    state.schema = 5;
    if (state.config.species !== undefined) {
      if (!isDesignV1(state.config.species)) throw new Error('v4 config species is not a v1 design');
      state.config.species = canonicalDesign(upgradeDesign(state.config.species));
    }
    for (const sp of state.species) {
      if (!isDesignV1(sp.design)) throw new Error('v4 species design is not a v1 design');
      sp.design = canonicalDesign(upgradeDesign(sp.design));
    }
    for (const b of state.bodies) for (const sec of b.sectors) sec.flora = initialFlora(b, sec);
    for (const x of state.states) Object.assign(x, { life: null, known: null });
    for (const u of state.units) u.explore = false;
    return save;
  },
};

/** The neutral default species as schema 4 stored it (v1 design); migration 4 -> 5 converts it to DEFAULT_SPECIES. */
const DEFAULT_SPECIES_V1 = {
  name: 'Yerliler',
  color: '#4fc3f7',
  biochem: 'carbon',
  solvent: 'water',
  metabolism: 'heterotroph',
  habitat: 'terrestrial',
  anatomy: { body: 'bilateral', locomotion: 'legs', manipulator: 'hands', covering: 'skin', senses: 'eyes' },
  traits: [],
  pointBudget: true,
  fantasy: false,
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
    try {
      save = m(structuredClone(save));
    } catch (err) {
      throw new SaveError('invalid-state', `migration ${v} -> ${v + 1} failed: ${(err as Error).message}`);
    }
    save.version = v + 1;
  }

  if (opts.validate !== false) {
    const errors = validateState(save.state);
    if (errors.length) throw new SaveError('invalid-state', `invalid state: ${errors.slice(0, 5).join('; ')}`);
  }
  if (!Array.isArray(save.log)) throw new SaveError('invalid-state', 'log must be an array');
  return { state: save.state as GameState, log: save.log as LogEntry[], migratedFrom: version as number };
}
