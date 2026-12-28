/**
 * UZAY-ARAÇ-1.1 B (YERSEC-01): what a mine on a tile reaches and could dig, as its owner knows it. The tiles, the deposits, their
 * yields, quotas and limits come from the mining rules themselves (mining.ts); nothing is reckoned a second time here.
 * Reading only: it opens no knowledge, spends nothing and orders nothing. The list of what could be dug and the one thing that is
 * dug stay apart: `items` are candidates, `active` is the target of the hour.
 */
import { colonyFlows, type ColonyFlows } from './life';
import { lastStep, MATERIAL_LABEL, planHour, powerAt, wantOf, type EconomyPlan, type MinePlan } from './economy';
import { depositKnowledge, RESOURCE_SYMBOL } from './knowledge';
import { closedTile, digsOf, fullRate, hourQuota, mineGroups, mineOptions, reachTiles } from './mining';
import type { Body, Colony, GameState, Id, PoliticalState, Resource } from './types';

export type MineLayer = 'surface' | 'underground';
/** An element is one symbol of the table; the rest are compounds or mixtures. */
const COMPOUNDS: readonly Resource[] = ['water', 'silicate', 'phosphate', 'rareEarth'];
export type MineItemKind = 'element' | 'compound' | 'unknown';
export const mineItemKind = (r: Resource | null): MineItemKind => (r === null ? 'unknown' : COMPOUNDS.includes(r) ? 'compound' : 'element');

export interface MineTileView {
  sector: number;
  dist: number;
  /** Why nothing of it can be dug from here (null: open). */
  closed: string | null;
}
export interface MineItem {
  /** Null: a signal nobody has analysed; only that something is there is known. */
  res: Resource | null;
  kind: MineItemKind;
  symbol: string;
  name: string;
  /** Tile it is reached on. */
  sector: number;
  /** Known tonnes in reach; null: not known. */
  tonnes: number | null;
  exact: boolean;
  /** Strength of an anonymous signal (1-3). */
  signal: 0 | 1 | 2 | 3;
  /** Tonnes an hour with today's workers and power, and with all of them; null: cannot be told. */
  now: number | null;
  full: number | null;
  /** Share of the ordinary yield (permille). */
  yield: number;
  /** A vein several tiles share: tonnes an hour it gives everybody, and how much of that others take now. */
  shared: { quota: number; used: number } | null;
  /** Stock at which the mine stops for it is reached. */
  stocked: boolean;
  /** Why it cannot be dug from here now (null: it can). */
  why: string | null;
}
export type MineState = 'planned' | 'working' | 'full' | 'power' | 'crew' | 'empty' | 'idle';
export const MINE_STATE_LABEL: Record<MineState, string> = { planned: 'plan', working: 'çalışıyor', full: 'stok veya depo dolu', power: 'enerji bekliyor', crew: 'işçi bekliyor', empty: 'yatak tükendi', idle: 'boşta' };
export interface MineView {
  bodyId: Id;
  sector: number;
  layer: MineLayer;
  complex: Id | null;
  units: number;
  tiles: MineTileView[];
  items: MineItem[];
  /** What is dug this hour (a planned mine: nothing yet). */
  active: { res: Resource; amount: number; from: number; chosen: boolean } | null;
  state: MineState;
  note: string | null;
}

/** What an hour's reason of the mining rules amounts to. */
export function stateOf(m: Pick<MinePlan, 'amount' | 'reason'>): MineState {
  if (m.amount > 0) return 'working';
  const r = m.reason ?? '';
  return /dolu|doldu/.test(r) && !/ortak damar/.test(r) ? 'full' : /enerji|şebeke/.test(r) ? 'power' : /işçi/.test(r) ? 'crew' : /tükendi/.test(r) ? 'empty' : 'idle';
}

export interface MineAsk {
  bodyId: Id;
  sector: number;
  layer: MineLayer;
  complex: Id | null;
  units: number;
  /** Work rate of its units with what is built into them (permille). */
  rate: number;
}
/** The candidates of one mine, standing or planned. */
function itemsOf(state: GameState, st: PoliticalState, col: Colony, body: Body, q: MineAsk, f: ColonyFlows, plan: EconomyPlan, tiles: readonly MineTileView[], planned = false): MineItem[] {
  const sec = body.sectors[q.sector]!;
  const out: MineItem[] = [];
  const digs = digsOf(state, st, body, q.sector, q.layer);
  // A planned mine has no line yet (it comes with the order): its flow is told for full power and today's workers.
  const power = planned ? 1000 : powerAt(plan.grid, q.sector, 'mine', q.layer);
  const best = { staffing: { ...f.staffing, mining: 1000 }, efficiency: f.efficiency };
  const options = mineOptions(state, st, body, q.sector, q.layer);
  for (const o of options) {
    const veins = digs.filter((d) => d.res === o.res);
    const near = veins[0]!;
    const quota = veins.reduce((a, d) => a + hourQuota(d), 0);
    const ids = new Set(veins.flatMap((d) => (d.vein === undefined ? [] : [d.vein])));
    const used = plan.mines.reduce((a, m) => a + (m.vein !== undefined && ids.has(m.vein) && !(m.sector === q.sector && m.layer === q.layer && (m.complex ?? null) === q.complex) ? m.amount : 0), 0);
    const most = Math.min(o.tonnes, Math.max(0, quota - used));
    out.push({
      res: o.res, kind: mineItemKind(o.res), symbol: RESOURCE_SYMBOL[o.res], name: MATERIAL_LABEL[o.res], sector: near.sector, tonnes: o.tonnes, exact: o.exact, signal: 0,
      now: o.lock ? 0 : Math.min(most, fullRate(col, sec, f, q.units, power, o.yield, q.rate)), full: o.lock ? 0 : Math.min(most, fullRate(col, sec, best, q.units, 1000, o.yield, q.rate)),
      yield: o.yield, shared: ids.size && Number.isFinite(quota) && near.members.length > 1 ? { quota, used } : null,
      stocked: !o.lock && (col.stock[o.res] ?? 0) >= wantOf(st, col, o.res), why: o.lock ?? (most <= 0 ? (o.tonnes <= 0 ? 'yatak tükendi' : 'damarın saatlik verimi dolu (ortak damar)') : null),
    });
  }
  // What else the state knows of the ground around: tiles that are closed to it, signals without a name, the other layer.
  const say = (r: Resource | null, sector: number, tonnes: number | null, exact: boolean, signal: 0 | 1 | 2 | 3, why: string) =>
    void out.push({ res: r, kind: mineItemKind(r), symbol: r ? RESOURCE_SYMBOL[r] : '?', name: r ? MATERIAL_LABEL[r] : 'Bilinmeyen belirti', sector, tonnes, exact, signal, now: null, full: null, yield: 0, shared: null, stocked: false, why });
  for (const t of tiles) {
    const other = q.layer === 'surface' ? 'underground' : 'surface';
    const tile = body.sectors[t.sector]!;
    const k = depositKnowledge(state, st.id, body, tile, q.layer);
    if (k.level === 'detected' && k.signal > 0) say(null, t.sector, null, false, k.signal, t.closed ?? 'türü ve miktarı için analiz gerekir');
    if (k.below) say(null, t.sector, null, false, k.below, 'taramanın altında: daha derin tarama gerekir');
    if (t.closed && k.level !== 'detected') for (const x of k.items) if (!options.some((o) => o.res === x.resource)) say(x.resource, t.sector, x.amount, x.exact, 0, t.closed);
    if (t.dist > 0 || (tile.owner !== st.id && st.assayed)) continue;
    const deep = depositKnowledge(state, st.id, body, tile, other);
    for (const x of deep.items) if (!out.some((o) => o.res === x.resource)) say(x.resource, t.sector, x.amount, x.exact, 0, other === 'underground' ? 'yeraltında: yeraltı madeni gerekir' : 'yüzeyde: yüzey madeni gerekir');
  }
  return out;
}

const tilesOf = (state: GameState, st: PoliticalState, body: Body, q: Pick<MineAsk, 'sector' | 'layer'>): MineTileView[] => reachTiles(body, q.sector).map((t) => ({ ...t, closed: closedTile(state, st, body, t.sector, t.dist, q.layer) }));

/** A mine that does not stand yet (or that many units more), on a tile of the state's own. */
export function plannedMine(state: GameState, st: PoliticalState, q: MineAsk): MineView | null {
  const body = state.bodies.find((b) => b.id === q.bodyId);
  const col = st.life?.colonies.find((c) => c.bodyId === q.bodyId);
  if (!body?.sectors[q.sector] || !col || q.units <= 0) return null;
  const f = colonyFlows(state, st, col);
  const plan = planHour(state, st, col, f, state.tick, false);
  const tiles = tilesOf(state, st, body, q);
  const items = itemsOf(state, st, col, body, q, f, plan, tiles, true);
  const open = items.some((x) => !x.why);
  return { bodyId: q.bodyId, sector: q.sector, layer: q.layer, complex: q.complex, units: q.units, tiles, items, active: null, state: 'planned', note: open ? null : tiles[0]!.closed ?? 'erişimde kazılabilecek bilinen yatak yok' };
}

/** The standing mines of a state on a body: what they reach, could dig and dig. The last whole hour if there is one, else the plan. */
export function standingMines(state: GameState, st: PoliticalState, bodyId: Id): MineView[] {
  const body = state.bodies.find((b) => b.id === bodyId);
  const col = st.life?.colonies.find((c) => c.bodyId === bodyId);
  if (!body || !col) return [];
  const f = colonyFlows(state, st, col);
  const plan = planHour(state, st, col, f, state.tick, false);
  const ls = lastStep(col);
  const hour = ls && state.tick - ls.tick <= 60 ? ls.plan : plan;
  const out: MineView[] = [];
  for (const sec of body.sectors) {
    if (sec.owner !== st.id || !((sec.buildings.mine ?? 0) + (sec.undergroundBuildings.mine ?? 0))) continue;
    for (const g of mineGroups(sec)) {
      const q: MineAsk = { bodyId, sector: sec.index, layer: g.layer, complex: g.complex ?? null, units: g.units, rate: g.rate };
      const tiles = tilesOf(state, st, body, q);
      const m = hour.mines.find((x) => x.sector === sec.index && x.layer === g.layer && (x.complex ?? null) === q.complex);
      out.push({
        ...q, tiles, items: itemsOf(state, st, col, body, q, f, plan, tiles),
        active: m?.res && m.amount > 0 ? { res: m.res, amount: m.amount, from: m.from ?? sec.index, chosen: g.target?.res === m.res } : null,
        state: m ? stateOf(m) : 'idle', note: m?.reason ?? null,
      });
    }
  }
  return out;
}
