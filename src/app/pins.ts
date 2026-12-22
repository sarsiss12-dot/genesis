/**
 * HUD.1-03 quick-select favourites: pinned own units by stable unit id, kept
 * per world in local storage (presentation only, never in the save). Ids of
 * units that no longer exist or are no longer the player's are dropped.
 */
import type { GameState, Id, UnitKind } from '../sim/types';

const KEY = 'genesis.pins.v1';
export const MAX_PINS = 8;
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function worldKey(state: GameState): string {
  return `${state.config.seed}:${state.homeBodyId}`;
}

export function loadPins(store: Store, key: string): Id[] {
  try {
    const all = JSON.parse(store.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const v = all[key];
    return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)).slice(0, MAX_PINS) : [];
  } catch {
    return [];
  }
}

export function savePins(store: Store, key: string, ids: readonly Id[]): void {
  try {
    const all = JSON.parse(store.getItem(KEY) ?? '{}') as Record<string, Id[]>;
    if (ids.length) all[key] = [...ids];
    else delete all[key];
    store.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable: pins stay for this session */
  }
}

/** Keep only ids of the player's existing units (order kept). */
export function cleanPins(ids: readonly Id[], state: GameState, player: Id): Id[] {
  return ids.filter((id) => state.units.some((u) => u.id === id && u.owner === player));
}

export function togglePin(ids: readonly Id[], id: Id): Id[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-MAX_PINS);
}

/** Own units for the quick-select list: scouts first, then by id (stable). */
export const UNIT_ORDER: Record<UnitKind, number> = { scout: 0, vehicle: 1, ground: 2, aircraft: 3, satellite: 4 };
// F6.3-03: 'Yer birimi' (a movable land unit) is labelled apart from the automatic construction crews (work orders).
export const UNIT_LABEL: Record<UnitKind, string> = { scout: 'Kâşif', vehicle: 'Araç', ground: 'Yer birimi', aircraft: 'Hava', satellite: 'Uydu' };
export function ownUnits(state: GameState, player: Id) {
  return state.units.filter((u) => u.owner === player).sort((a, b) => UNIT_ORDER[a.kind] - UNIT_ORDER[b.kind] || a.id - b.id);
}
