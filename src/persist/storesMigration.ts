/** LOJİSTİK-1: save version 22 -> 23, the colony stock becomes a ledger of stores (see MIGRATIONS[22]). */
import { craftKey, gridHour, plantNodes, plantWants, reactorKey } from '../sim/economy';
import { colonyFlows } from '../sim/life';
import { groundId, layOut, openStore, sumOf, tileStore } from '../sim/stores';
import type { Body, Colony, GameState, Id, Lot, MaterialMap, PoliticalState, QualityMap } from '../sim/types';

type Old = Colony & { stock: MaterialMap; quality?: QualityMap; looseFuel?: Record<string, number> };

/** Lay `all` out over the stores of a colony that has none, by what its plants use now (reactors keep a few days beside them). */
export function relay(state: GameState, st: PoliticalState, body: Body, col: Colony, all: Lot): { craft: Record<string, number> } {
  const hour = state.tick - (state.tick % 60);
  const f = colonyFlows(state, st, col);
  const grid = gridHour(state, body, st, col, hour, false, f.staffing, f.powerStaff);
  const wants = plantWants(state, st, col, f, hour, grid);
  // The half-finished batch and the tonne in the core go on where the first plant of their kind stands.
  const craft: Record<string, number> = {};
  for (const [k, v] of Object.entries(col.craft)) {
    const node = k === 'refinery' || k === 'workshop' ? plantNodes(body, st.id, k, grid)[0] : undefined;
    const core = k === 'reactor' ? body.sectors.find((s) => s.owner === st.id && s.buildings.reactor) : undefined;
    if (node) craft[craftKey(k, node.store)] = v;
    else if (core) craft[reactorKey(core.index)] = v;
    else if (k !== 'refinery' && k !== 'workshop' && k !== 'reactor') craft[k] = v;
  }
  for (const s of body.sectors) if (s.owner === st.id && s.buildings.reactor) {
    const id: Id = (s.macro ?? []).find((c) => c.modules.some((m) => m.type === 'reactor'))?.id ?? groundId(s.index);
    const w = wants.get(id) ?? { sector: s.index, mats: {} };
    w.mats.nuclearFuel = (w.mats.nuclearFuel ?? 0) + 2 * s.buildings.reactor;
    wants.set(id, w);
  }
  layOut(st, body, col, all, wants);
  return { craft };
}

export function migrateStores(state: GameState): void {
  for (const st of state.states) {
    if (!st.life) continue;
    for (const col of st.life.colonies as Old[]) {
      // A ledger is there already (an older step makes new colonies with an empty one and gives them their stock after it).
      if (col.stores && (col.stores.length || !sumOf(col.stock))) continue;
      const body = state.bodies.find((b) => b.id === col.bodyId);
      if (!body) continue;
      const all: Lot = { stock: { ...col.stock }, ...(col.quality ? { quality: col.quality } : {}) };
      delete col.quality;
      col.stores = [];
      col.craft = relay(state, st, body, col, all).craft;
      if (!col.stores.length) col.stock = all.stock;
      const centre = body.sectors.find((s) => s.owner === st.id && s.centre);
      if (col.looseFuel && centre) openStore(col, tileStore(st, body, col, centre.index).id, centre.index).loose = { ...col.looseFuel };
      delete col.looseFuel;
    }
  }
}
