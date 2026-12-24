import type { GameState, MaterialMap, PoliticalState, QualityMap } from '../src/sim/types';
/** States as they stood before ARAÇ-TASARIM-1: every blueprint must state its data version, and only that is taken off again. */
export function undesign(states: PoliticalState[]): GameState['states'] {
  const out = structuredClone(states);
  unfitStates(out);
  for (const st of out) for (const b of st.vehicles?.blueprints ?? []) {
    if (b.schema !== 3) throw new Error(`blueprint ${b.id} without its data version`);
    delete (b as { schema?: number }).schema;
  }
  return out;
}
/**
 * A migrated state with its ledger of stores (LOJİSTİK-1) put back into one stock per colony, for comparing an old save field by
 * field: tonnes, quality, opened tonnes and half-finished batches must be exactly those of the old file. Changes its input.
 */
export function unstore<T extends { states: PoliticalState[]; bodies?: { sectors: { centre?: true }[] }[] }>(state: T): T {
  unfitStates(state.states);
  for (const b of (state.bodies ?? []) as Pick<GameState, 'bodies'>['bodies']) for (const q of b.sectors ?? []) { delete q.deepFits; for (const c of q.macro ?? []) for (const m of c.modules) delete m.fits; }
  for (const b of state.bodies ?? []) for (const q of b.sectors) delete q.centre;
  for (const st of state.states) for (const c of st.life?.colonies ?? []) {
    const col = c as unknown as { stores?: { stock: MaterialMap; quality?: QualityMap; loose?: Record<string, number> }[]; stock: MaterialMap; quality?: Record<string, unknown>; looseFuel?: Record<string, number>; craft: Record<string, number> };
    const stock: Record<string, number> = {};
    for (const s of col.stores ?? []) {
      for (const [m, v] of Object.entries(s.stock) as [string, number][]) stock[m] = (stock[m] ?? 0) + v;
      for (const [m, q] of Object.entries(s.quality ?? {})) {
        const was = col.quality?.[m];
        if (was && JSON.stringify(was) !== JSON.stringify(q)) throw new Error(`${m} came apart in quality`);
        (col.quality ??= {})[m] = q;
      }
      if (s.loose) col.looseFuel = { ...s.loose };
    }
    for (const [m, v] of Object.entries(col.stock)) if (stock[m] !== v && v) throw new Error(`${m}: ${v} t on record, ${stock[m]} t in the stores`);
    delete col.stores;
    col.craft = Object.fromEntries(Object.entries(col.craft).map(([k, v]) => [k.replace(/@.*/, ''), v]));
  }
  return state;
}
/** BİLİM-1: what the step to version 25 adds to a state: equipment on orders, the gear handed out, the old price of running projects. */
function unfitStates(states: PoliticalState[]): void {
  for (const st of states) {
    if (st.research) {
      delete st.research.gear;
      for (const p of st.research.projects) delete p.cost;
    }
    for (const c of st.life?.colonies ?? []) for (const o of c.orders ?? []) delete o.fits;
  }
}
