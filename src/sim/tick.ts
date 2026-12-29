/**
 * Fixed-step simulation tick (F0-03). Pure function of (state, commands):
 * no wall clock, no ambient randomness, stable iteration order.
 */
import { settleHour } from './settle';
import { updateSeen } from './sight';
import { applyCommand, validateCommand, type Envelope } from './commands';
import type { TickEvent } from './events';
import { processMeteors, spawnRandomMeteors } from './meteor';
import type { GameState } from './types';
import { updateUnits } from './units';
import { updateLife } from './life';
import { updateEconomy } from './economy';
import { aiCommands } from './ai';
import { voyageCommands } from './voyages';
import { runCommands } from './mineRuns';
import { craftHour } from './spaceMining';

export function step(state: GameState, commands: readonly Envelope[] = []): TickEvent[] {
  const events: TickEvent[] = [];
  const run = (list: readonly Envelope[]) => {
    for (const env of list) {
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
  };
  run(commands);
  // F3.0-07 / F4.0-01: AI-controlled states decide with the same commands, after the
  // submitted ones (a host takeover in this tick already stops them; deterministic order).
  const ai = aiCommands(state);
  if (ai.length) run(ai);
  // ASTEROİT-1: standing mining orders give the same commands, once an hour, after everybody's own.
  const trips = runCommands(state, (env) => {
    const v = validateCommand(state, env);
    return v.ok ? null : v.reason;
  }, events);
  if (trips.length) run(trips);
  // KOLONİ-1: so do the orders for settlements, outposts and supplies.
  const ways = voyageCommands(state, (env) => {
    const v = validateCommand(state, env);
    return v.ok ? null : v.reason;
  }, events);
  if (ways.length) run(ways);
  updateUnits(state, events);
  spawnRandomMeteors(state, events);
  processMeteors(state, events);
  state.tick++;
  // F4.0-01: life/economy hours are processed once the hour has elapsed (never at tick 0).
  const hour = updateLife(state, events);
  // F4.0-02..07: then the local economy of that hour (orders, grid, mining, recipes, zones).
  if (hour >= 0) {
    const ledger = updateEconomy(state, hour, events);
    craftHour(state, events, ledger);
    settleHour(state, events);
  }
  // F5.1-01: last-seen memory of other states' units, from live sight only.
  if (hour >= 0) updateSeen(state);
  return events;
}
