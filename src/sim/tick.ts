/**
 * Fixed-step simulation tick (F0-03). Pure function of (state, commands):
 * no wall clock, no ambient randomness, stable iteration order.
 */
import { applyCommand, validateCommand, type Envelope } from './commands';
import type { TickEvent } from './events';
import { processMeteors, spawnRandomMeteors } from './meteor';
import type { GameState } from './types';
import { updateUnits } from './units';
import { updateLife } from './life';
import { aiCommands } from './ai';

export function step(state: GameState, commands: readonly Envelope[] = []): TickEvent[] {
  const events: TickEvent[] = [];
  // F3.0-07: AI states decide with the same commands, after the submitted ones (deterministic order).
  const ai = aiCommands(state);
  for (const env of ai.length ? [...commands, ...ai] : commands) {
    // Envelopes are untrusted: validateCommand checks shape before touching state.
    const v = validateCommand(state, env);
    const raw = env as unknown as { issuer?: unknown; cmd?: { type?: unknown } } | null;
    const commandType = typeof raw?.cmd?.type === 'string' ? raw.cmd.type : 'invalid';
    const issuer = raw?.issuer === 'host' || Number.isSafeInteger(raw?.issuer) ? (raw!.issuer as number | 'host') : null;
    if (!v.ok) {
      events.push({ type: 'commandRejected', issuer, commandType, reason: v.reason });
      continue;
    }
    applyCommand(state, env);
    events.push({ type: 'commandApplied', issuer: env.issuer, commandType });
  }
  updateUnits(state, events);
  spawnRandomMeteors(state, events);
  processMeteors(state, events);
  updateLife(state, events);
  state.tick++;
  return events;
}
