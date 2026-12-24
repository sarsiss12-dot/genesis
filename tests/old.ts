import type { GameState, PoliticalState } from '../src/sim/types';
/** States as they stood before ARAÇ-TASARIM-1: every blueprint must state its data version, and only that is taken off again. */
export function undesign(states: PoliticalState[]): GameState['states'] {
  const out = structuredClone(states);
  for (const st of out) for (const b of st.vehicles?.blueprints ?? []) {
    if (b.schema !== 3) throw new Error(`blueprint ${b.id} without its data version`);
    delete (b as { schema?: number }).schema;
  }
  return out;
}
