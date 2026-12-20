import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import type { WorldConfig } from '../src/sim/types';

export function testConfig(over: Partial<WorldConfig> = {}): WorldConfig {
  return { ...DEFAULT_CONFIG, seed: 'test-seed', ...over };
}
