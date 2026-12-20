/**
 * Local authoritative session: owns the state, queues commands for the next
 * tick and records the command log used for replay and saves.
 */
import { canonicalHash } from './canonical';
import { validateShape, type Envelope, type Validation } from './commands';
import type { TickEvent } from './events';
import { step } from './tick';
import type { GameState, WorldConfig } from './types';
import { createWorld } from './worldgen';

export interface LogEntry {
  tick: number;
  seq: number;
  env: Envelope;
}

export function hashState(state: GameState): string {
  return canonicalHash(state);
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export class Session {
  state: GameState;
  readonly log: LogEntry[];
  private pending: Envelope[] = [];
  private seq = 0;

  constructor(state: GameState, log: LogEntry[] = []) {
    this.state = state;
    this.log = log;
    this.seq = log.length ? log[log.length - 1]!.seq + 1 : 0;
  }

  static fromConfig(config: WorldConfig): Session {
    return new Session(createWorld(config));
  }

  /** Queue a command for the next tick. Malformed envelopes are rejected immediately. */
  submit(env: Envelope): Validation {
    const v = validateShape(env);
    if (!v.ok) return v;
    this.pending.push(structuredClone(env));
    return v;
  }

  /** Advance one tick, applying queued commands in submission order. */
  tick(): TickEvent[] {
    const cmds = this.pending;
    this.pending = [];
    for (const env of cmds) this.log.push({ tick: this.state.tick, seq: this.seq++, env });
    return step(this.state, cmds);
  }

  run(ticks: number): TickEvent[] {
    const all: TickEvent[] = [];
    for (let i = 0; i < ticks; i++) all.push(...this.tick());
    return all;
  }

  hash(): string {
    return hashState(this.state);
  }
}

/** Group a log by tick for replay. */
export function commandsByTick(log: readonly LogEntry[]): Map<number, Envelope[]> {
  const m = new Map<number, Envelope[]>();
  const sorted = [...log].sort((a, b) => a.tick - b.tick || a.seq - b.seq);
  for (const e of sorted) {
    const list = m.get(e.tick) ?? [];
    list.push(e.env);
    m.set(e.tick, list);
  }
  return m;
}

/** Re-run a world from its config and command log up to `toTick`. */
export function replay(config: WorldConfig, log: readonly LogEntry[], toTick: number): GameState {
  const state = createWorld(config);
  continueReplay(state, log, toTick);
  return state;
}

/** Continue an existing state from its current tick to `toTick` using the log. */
export function continueReplay(state: GameState, log: readonly LogEntry[], toTick: number): void {
  const byTick = commandsByTick(log);
  while (state.tick < toTick) step(state, byTick.get(state.tick) ?? []);
}
