/**
 * KOMPLEKS-2 K2-2: peaceful growth by one neighbouring tile. An outpost crew walks from the nearest depot
 * of the own land and works off an ordinary work order (reserved material, same crews, pause/cancel/refund);
 * the tile changes hands only when that work is finished and it is still nobody's. The outpost is a boundary
 * mark: it is no depot, no grid node and takes no building place. Two states may work on the same tile: the
 * first to finish gets it, the other order ends with its unused material returned.
 */
import { buildPreview, depotCheck, has, targetOf, missing, buildCostV2, canonicalMats, estimate, placeOrder, type Preview } from './economy';
import { colonyFlows, colonyOf, type ColonyFlows } from './life';
import { complexAtSlot, landformText, macroSlots } from './macro';
import { depositKnowledge } from './knowledge';
import { findBody } from './orbit';
import { isKnown } from './explore';
import { blockedReason, blockedText, designOf } from './speciesRules';
import { canCrossBuild } from './research';
import { isOcean } from './coords';
import type { Body, Colony, GameState, Id, MaterialMap, PoliticalState, Resource, Sector } from './types';

/** An outpost is a storage-sized camp with its own tools. */
export const CLAIM_WORK = 6000;
export const CLAIM_EXTRA: MaterialMap = { silicate: 60, steel: 20 };
/** AI: ticks between two claims of one colony, and the free building places it wants to keep at hand. */
export const AI_CLAIM_COOLDOWN = 3 * 1440;
export const AI_FREE_PLACES = 3;

export function claimCost(state: GameState, stId: Id): MaterialMap {
  const cost: MaterialMap = { ...buildCostV2(designOf(state, stId), 'storage') };
  for (const [m, v] of Object.entries(CLAIM_EXTRA) as [Resource, number][]) cost[m] = (cost[m] ?? 0) + v;
  return canonicalMats(cost);
}

/** The own claim under way on a tile. */
export const claimOn = (col: Pick<Colony, 'orders'> | undefined, sector: number) => col?.orders.find((o) => o.kind === 'claim' && o.sector === sector);

/** What the state would get: shown before the order, from what it knows (never the raw ground). */
function gain(state: GameState, stId: Id, body: Body, sec: Sector): string {
  const places = macroSlots(body, sec).filter((s) => s.usable).length;
  const k = depositKnowledge(state, stId, body, sec, 'surface');
  return [places ? `${places} yapı yeri` : `yapı yeri yok (${landformText(body, sec) ?? 'engebeli'})`, k.level === 'detected' && k.signal > 0 ? 'maden belirtisi' : k.items.length ? 'tanımlı yatak' : ''].filter(Boolean).join(' · ');
}

export function claimPreview(state: GameState, stId: Id, bodyId: Id, sector: number, flows?: ColonyFlows): Preview {
  const st = state.states.find((s) => s.id === stId)!;
  const body = findBody(state, bodyId)!;
  const sec = body.sectors[sector]!;
  const n = body.sectors.length;
  const col = colonyOf(st, bodyId);
  const cost = claimCost(state, stId);
  const known = isKnown(st, bodyId, sector);
  const f = col ? (flows ?? colonyFlows(state, st, col)) : null;
  const out: Preview = { ok: false, reason: null, cost, work: CLAIM_WORK, ...estimate(col, f, CLAIM_WORK, state.tick), powerKw: 0, slots: [0, 0], effect: known ? gain(state, stId, body, sec) : '' };
  const fail = (r: string) => ((out.reason = r), out);
  if (!col) return fail('bu gövdede koloniniz yok');
  if (body.surfaceKind !== 'rocky') return fail('katı yüzey yok');
  if (sec.owner === stId) return fail('karo zaten sizin');
  if (!known) return fail('önce keşfedilmeli');
  // Neighbours of own land are always in live sight, so this tells nothing the map does not show.
  if (![1, n - 1].some((k) => body.sectors[(sector + k) % n]!.owner === stId)) return fail('toprağınıza komşu değil');
  if (sec.owner !== null) return fail('başka bir devletin toprağı');
  if (claimOn(col, sector)) return fail('karakol zaten kuruluyor');
  const blocked = blockedReason(designOf(state, stId), body, sec);
  if (blocked !== null && !canCrossBuild(st, isOcean(body, sec) ? 'liquid' : 'land')) return fail(blockedText(blocked));
  const far = depotCheck(state, body, stId, sector, null, out);
  if (far) return fail(far);
  if (!has(col.stock, cost)) return fail(`malzeme yetersiz: ${missing(col.stock, cost)}`);
  out.ok = true;
  return out;
}

export function placeClaim(state: GameState, st: PoliticalState, bodyId: Id, sector: number): void {
  const col = colonyOf(st, bodyId)!;
  const p = claimPreview(state, st.id, bodyId, sector);
  placeOrder(state, col, { kind: 'claim', sector, layer: 'surface', building: null, work: p.work, cost: p.cost, zone: null });
  col.claimAt = state.tick;
}

/** Free building places left on the own land of a body. */
export const freePlaces = (body: Body, owner: Id): number => body.sectors.reduce((a, q) => a + (q.owner === owner ? macroSlots(body, q).filter((s, k) => s.usable && !complexAtSlot(q, k)).length : 0), 0);

/** What the state knows of a resource at the surface of its own ground (t). */
const ownReserve = (state: GameState, st: PoliticalState, body: Body, r: Resource): number =>
  body.sectors.reduce((a, q) => a + (q.owner === st.id && (q.surface[r] ?? 0) > 0 ? (depositKnowledge(state, st.id, body, q, 'surface').items.find((x) => x.resource === r)?.amount ?? 0) : 0), 0);

/** KOMPLEKS-2.1: every colony lives on these; how far (tiles) an AI follows a known deposit of one. */
const BASIC_ORE: readonly Resource[] = ['silicate', 'iron', 'copper', 'carbon'];
export const AI_ORE_REACH = 10;
/** Basic materials of which less than one full stock is left in the own ground: time to look for the next deposit. */
export const thinOre = (state: GameState, st: PoliticalState, col: Colony): Resource[] => {
  const body = findBody(state, col.bodyId)!;
  return st.known ? BASIC_ORE.filter((r) => ownReserve(state, st, body, r) < targetOf(col, r)) : [];
};
/**
 * KOMPLEKS-2.1: on sparse ground the next deposit is seldom next door: the nearest analysed free tile with one
 * of these resources that own outposts can reach over free, known ground. Null: none known.
 */
export function oreAhead(state: GameState, st: PoliticalState, col: Colony, short: readonly Resource[]): number | null {
  const body = findBody(state, col.bodyId)!;
  const n = body.sectors.length;
  if (!short.length) return null;
  const rich = new Map<number, boolean>();
  const holds = (q: Sector): boolean => {
    let v = rich.get(q.index);
    if (v === undefined) rich.set(q.index, (v = depositKnowledge(state, st.id, body, q, 'surface').items.some((x) => short.includes(x.resource))));
    return v;
  };
  // One walk per own tile and side, dropped at the first tile that is taken or unknown (nearest first, then tile order).
  let walks = body.sectors.flatMap((q) => (q.owner === st.id ? [{ from: q.index, side: 1 }, { from: q.index, side: n - 1 }] : []));
  for (let d = 1; d <= Math.min(AI_ORE_REACH, n - 1) && walks.length; d++) {
    const at = (w: { from: number; side: number }) => body.sectors[(w.from + w.side * d) % n]!;
    walks = walks.filter((w) => at(w).owner === null && isKnown(st, body.id, at(w).index));
    for (const w of walks) if (holds(at(w))) return at(w).index;
  }
  return null;
}

/**
 * The tile an AI claims next, or null. Only for a reason: building places run out, an analysed
 * neighbouring deposit holds a material the colony lacks and has nowhere on its own ground, or the way
 * to unexplored ground needs a depot further out (`toward`). One claim at a time, with a pause between.
 */
export function aiClaim(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, short: readonly Resource[], toward: number | null = null): { sector: number; why: 'place' | 'deposit' | 'route' } | null {
  if (!st.known || col.orders.some((o) => o.kind === 'claim')) return null;
  if (col.claimAt !== undefined && state.tick - col.claimAt < AI_CLAIM_COOLDOWN) return null;
  const body = findBody(state, col.bodyId)!;
  const n = body.sectors.length;
  const ring = (a: number, b: number) => Math.min((a - b + n) % n, (b - a + n) % n);
  const edge = body.sectors.filter((q) => q.owner === null && [1, n - 1].some((k) => body.sectors[(q.index + k) % n]!.owner === st.id) && isKnown(st, body.id, q.index));
  if (!edge.length) return null;
  const items = (q: Sector) => depositKnowledge(state, st.id, body, q, 'surface').items;
  const lack = short.filter((r) => ownReserve(state, st, body, r) < Math.max(1, targetOf(col, r)));
  const crowded = freePlaces(body, st.id) < AI_FREE_PLACES;
  let best: { sector: number; why: 'place' | 'deposit' | 'route'; score: number } | null = null;
  for (const q of edge) {
    const places = macroSlots(body, q).filter((s) => s.usable).length;
    const hits = items(q).filter((x) => lack.includes(x.resource)).length;
    const nearer = toward !== null && body.sectors.every((o) => o.owner !== st.id || ring(o.index, toward) > ring(q.index, toward));
    const why = hits ? 'deposit' : crowded && places ? 'place' : nearer ? 'route' : null;
    if (!why) continue;
    const score = hits * 100 + (crowded ? places * 10 : 0) + (nearer ? 5 : 0);
    if (best && score <= best.score) continue;
    if (claimPreview(state, st.id, body.id, q.index, f).ok) best = { sector: q.index, why, score };
  }
  return best && { sector: best.sector, why: best.why };
}

/**
 * KOMPLEKS-3.1: the outposts toward a known deposit stop where the depots end; before, the colony waited there for good.
 * The own tile nearest that end where a storage can be ordered now; undefined: the way is open (an outpost or a depot is
 * on order, or a claim only waits for its pause or its materials); null: closed, look elsewhere.
 */
export function routeDepot(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, toward: number): number | null | undefined {
  const body = findBody(state, col.bodyId)!;
  const n = body.sectors.length;
  const ring = (a: number, b: number) => Math.min((a - b + n) % n, (b - a + n) % n);
  if (col.orders.some((o) => o.kind === 'claim' || o.building === 'storage')) return undefined;
  const own = body.sectors.filter((q) => q.owner === st.id).sort((a, b) => ring(a.index, toward) - ring(b.index, toward) || a.index - b.index);
  const last = own[0];
  if (!last || ring(last.index, toward) === 0) return undefined;
  const next = [1, n - 1].map((k) => (last.index + k) % n).sort((a, b) => ring(a, toward) - ring(b, toward))[0]!;
  const p = claimPreview(state, st.id, body.id, next, f);
  if (p.ok || p.reason?.startsWith('malzeme')) return undefined;
  if (!p.reason?.startsWith('depo hizmet menzili dışında')) return null;
  for (const q of own) {
    if (ring(q.index, next) > (p.depot?.range ?? 1)) break;
    const b = buildPreview(state, st.id, body.id, q.index, 'storage', 'surface', null, { f });
    if (b.ok) return q.index;
    if (b.reason?.startsWith('malzeme')) return undefined;
  }
  return null;
}
/** Whether a known surface deposit of one of these is still within the colony's way (for the choice of technologies). */
export function surfaceWay(state: GameState, st: PoliticalState, col: Colony, short: readonly Resource[], f: ColonyFlows): boolean {
  const ahead = oreAhead(state, st, col, short);
  return ahead !== null && routeDepot(state, st, col, f, ahead) !== null;
}
