import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import type { WorldConfig } from '../src/sim/types';

export function testConfig(over: Partial<WorldConfig> = {}): WorldConfig {
  return { ...DEFAULT_CONFIG, seed: 'test-seed', ...over };
}

/**
 * Remove fields added after a schema so a state can be compared with what
 * older code produced: spin (schema 3, F2.0-01), climates and species
 * (schema 4, F2.0-03/04).
 */
export function stripNewerFields(state: unknown, toSchema: number): Record<string, unknown> {
  const s = structuredClone(state) as { schema: number; species?: unknown; bodies: Record<string, unknown>[]; states: Record<string, unknown>[] };
  s.schema = toSchema;
  for (const b of s.bodies) {
    if (toSchema < 3) delete b.spin;
    if (toSchema < 4) delete b.climate;
  }
  if (toSchema < 4) {
    delete s.species;
    for (const x of s.states) delete x.speciesIndex;
  }
  return s as unknown as Record<string, unknown>;
}
