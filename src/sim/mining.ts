/**
 * KOMPLEKS-2 K2-3: what a mine works on, and how much it may take.
 *
 * - One mine complex (or the underground mines of a tile) has one target: automatic (default) or a resource
 *   the player chose. A chosen target that runs out or fills its store stops the mine; it only moves on by
 *   itself when the player allowed that (`fallback`).
 * - Reach (sector based, there is no finer ground model): the deposits of the own tile, and those of the two
 *   tiles beside it at a lower yield. Only ground the state owns, has analysed in that layer and whose medium
 *   its crews can work in. So a vein under a mountain is worked from the plateau next to it, nothing stands on
 *   the slope, and foreign, unclaimed or unanalysed ground gives nothing.
 * - A vein links tiles: every authorised member shares its reserve. Per member tile and hour at most
 *   VEIN_DEBIT_PER_SECTOR tonnes leave the ground, whoever digs (one ledger for the whole hour).
 * - What leaves the ground is what enters the stock; a preview uses its own ledger and changes nothing.
 */
import { crewShare } from './rest';
import { isOcean } from './coords';
import { depositKnowledge, oreKnowledge, type OreKnowledge } from './knowledge';
import { comesWith, gradeYield, methodOf, type Method } from './ores';
import { basicShort, layerAssayed, lockedReason, MATERIAL_LABEL, minableFor, MINE_RATE, powerAt, SIDE_RAW, targetOf, wantOf, type GridResult, type MinePlan } from './economy';
import { kitRate } from './kits';
import { heapRate } from './tailings';
import { deepGain, modulesGain } from './fits';
import { canCrossBuild } from './research';
import { blockedReason, blockedText, designOf } from './speciesRules';
import { buriedRead, VEIN_DEBIT_PER_SECTOR } from './veins';
import { depthBand } from './geology';
import { hasTech } from './researchState';
import { findComplex } from './macro';
import { findBody } from './orbit';
import { groundId, type Rooms } from './stores';
import { RESOURCES, type Body, type Colony, type GameState, type Id, type MineTarget, type OreBody, type PoliticalState, type Resource, type Sector, type Vein } from './types';
import type { ColonyFlows } from './life';

type Layer = 'surface' | 'underground';
/** Tiles beside the mine's own that it reaches, and the yield there (permille; own tile and own vein 1000). */
export const MINE_REACH = 1;
export const NEIGHBOUR_YIELD = 700;
/** Upper stock of a chosen target without a stock target of its own (t). */
export const MANUAL_STOCK = 1000;

/** One authorised source of a mine. */
export interface Dig {
  res: Resource;
  /** Nearest tile it is dug from, and how many tiles away that is. */
  sector: number;
  dist: number;
  /** permille */
  yield: number;
  vein?: Id;
  ore?: OreBody;
  /** Tonnes of the main component its vein gave so far. */
  dug?: number;
  /** Authorised tiles of the deposit, nearest first. */
  members: number[];
}
/** The hour's ledger: tonnes already taken per body, layer, resource and tile (all states together). */
export type DigLedger = Map<string, number>;
export const digKey = (body: Pick<Body, 'id'>, layer: Layer, res: Resource, i: number): string => `${body.id}:${layer}:${res}:${i}`;

const ring = (a: number, b: number, n: number) => Math.min((a - b + n) % n, (b - a + n) % n);
const raw = (body: Body, i: number, layer: Layer) => (layer === 'surface' ? body.sectors[i]!.surface : body.sectors[i]!.underground);

/** Tiles a mine on this one works at, the own one first, then those beside it. */
export function reachTiles(body: Body, sector: number): { sector: number; dist: number }[] {
  const n = body.sectors.length;
  const out: { sector: number; dist: number }[] = [];
  for (let d = 0; d <= Math.min(MINE_REACH, Math.floor(n / 2)); d++) for (const i of new Set([(sector + d) % n, (sector - d + n) % n])) out.push({ sector: i, dist: d });
  return out;
}
/** Why a tile gives a mine beside (or on) it nothing whatever lies there (null: open to it). The state's own knowledge only. */
export function closedTile(state: GameState, st: PoliticalState, body: Body, i: number, dist: number, layer: Layer): string | null {
  const q = body.sectors[i]!;
  if (q.owner !== st.id) return 'karo sizin değil';
  if (!layerAssayed(st, body.id, i, layer)) return layer === 'surface' ? 'yüzeyi analiz edilmedi' : 'yeraltı taranmadı';
  if (dist > 0 && !canCrossBuild(st, isOcean(body, q) ? 'liquid' : 'land')) {
    const why = blockedReason(designOf(state, st.id), body, q);
    return why && blockedText(why);
  }
  return null;
}
/** Everything a mine on this tile may dig in one layer (ground truth, for the simulation; never shown as is). */
export function digsOf(state: GameState, st: PoliticalState, body: Body, sector: number, layer: Layer): Dig[] {
  const n = body.sectors.length;
  const mine = (i: number) => body.sectors[i]!.owner === st.id && layerAssayed(st, body.id, i, layer);
  const out: Dig[] = [];
  const seen = new Set<string>();
  const near = (l: number[]) => l.sort((a, b) => ring(a, sector, n) - ring(b, sector, n) || a - b);
  for (const { sector: i, dist: d } of reachTiles(body, sector)) {
    if (closedTile(state, st, body, i, d, layer) !== null) continue;
    const map = raw(body, i, layer);
    const here = body.veins?.filter((x) => x.layer === layer && x.sectors.includes(i));
    for (const res of RESOURCES) {
      const v = here?.find((x) => x.resource === res);
      if (!((map[res] ?? 0) > 0) && !v) continue;
      // KOMPLEKS-2.1: a vein below the reach of the tile's scan is not known, so nobody can work on it.
      if (layer === 'underground' && !buriedRead(st, body, i, res)) continue;
      const id = v ? `v${v.id}` : `${res}:${i}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ res, sector: i, dist: d, yield: Math.floor(((d ? NEIGHBOUR_YIELD : 1000) * gradeYield(v)) / 1000), ...(v ? { vein: v.id, ...(v.ore ? { ore: v.ore } : {}), dug: v.dug ?? 0 } : {}), members: near(v ? v.sectors.filter((x) => mine(x) && (layer === 'surface' || buriedRead(st, body, x, res))) : [i]) });
    }
  }
  return out;
}

/** Mines of a tile that work on one target each: complexes on the surface, all underground mines together. */
export interface MineGroup {
  complex?: Id;
  layer: Layer;
  units: number;
  /** BİLİM-1: work rate of its units with what is built into them (permille, 1000: plain). */
  rate: number;
  target?: MineTarget;
}
export function mineGroups(sec: Sector): MineGroup[] {
  const out: MineGroup[] = [];
  let left = sec.buildings.mine ?? 0;
  for (const c of sec.macro ?? []) {
    const units = Math.min(left, c.modules.reduce((a, m) => a + (m.type === 'mine' && !m.off ? m.units : 0), 0));
    if (units > 0) out.push({ complex: c.id, layer: 'surface', units, rate: 1000 + modulesGain(c.modules, 'mine', 'mine'), ...(c.target ? { target: c.target } : {}) });
    left -= units;
  }
  if (left > 0) out.push({ layer: 'surface', units: left, rate: 1000 });
  const deep = sec.undergroundBuildings.mine ?? 0;
  if (deep > 0) out.push({ layer: 'underground', units: deep, rate: 1000 + deepGain(sec, 'mine', 'mine'), ...(sec.deepTarget ? { target: sec.deepTarget } : {}) });
  return out;
}

/** Stock at which a target counts as full: the stock target; for a chosen resource without one, MANUAL_STOCK. */
export const stockLimit = (col: Colony, r: Resource, manual: boolean): number => (manual && col.targets[r] === undefined ? Math.max(targetOf(col, r), MANUAL_STOCK) : targetOf(col, r));

/** Stock (t) up to which a by-product is kept: its own target, else a store that suits the colony's size. */
export const sideStock = (col: Colony, r: Resource): number => (col.targets[r] !== undefined ? targetOf(col, r) : Math.max(targetOf(col, r), 50, Math.floor((400 * (col.scale ?? 1000)) / 1000)));

interface HourInput {
  /** Working copy of the stock (raised by what is dug). */
  stock: Record<string, number>;
  /** Free room of every store: a mine puts what it digs in the yard of its own complex (LOJİSTİK-1). */
  rooms: Rooms;
  grid: GridResult;
  /** Tonnes of by-products the refineries can still separate this hour (ENDÜSTRİ-1; 0: none). */
  sep: number;
  /** Shared ledger of the hour. */
  ledger: DigLedger;
}

/** Tonnes per hour of `units` mines with today's workers, power and technology (before ground and stock limits). */
export function mineRate(f: Pick<ColonyFlows, 'staffing' | 'efficiency'>, units: number, power: number, damage: number, yieldP = 1000, fit = 1000): number {
  const base = Math.floor((Math.floor((units * MINE_RATE * f.staffing.mining * power * f.efficiency * (1000 - damage)) / 1_000_000_000_000) * fit) / 1000);
  return Math.floor((base * yieldP) / 1000);
}

/** The same with everything of its colony and tile that slows it or helps: what the hour of a mine is reckoned with. */
export function fullRate(col: Colony, sec: Sector, f: Pick<ColonyFlows, 'staffing' | 'efficiency'>, units: number, power: number, yieldP: number, fit: number, crew = 1000): number {
  return Math.floor((mineRate(f, units, power, sec.damage, yieldP, fit) * kitRate(col, 'mine') * heapRate(col, sec.heap) * crew) / 1_000_000_000);
}
/** Tonnes a deposit gives in one hour whoever digs: shared veins have a limit per authorised tile. */
export const hourQuota = (d: Pick<Dig, 'vein' | 'members'>): number => (d.vein === undefined ? Infinity : VEIN_DEBIT_PER_SECTOR * d.members.length);

/** The hour of every mine of a colony, in tile order; `hour.stock`, `hour.rooms` and `hour.ledger` move along. */
export function planMines(state: GameState, st: PoliticalState, body: Body, col: Colony, f: ColonyFlows, hour: HourInput): MinePlan[] {
  const out: MinePlan[] = [];
  const minable = minableFor(st);
  /** Taken from a tile by this plan only: not yet debited from the ground. */
  const taken: DigLedger = new Map();
  const risen = new Map<Id, number>();
  const short = basicShort(col, hour.stock);
  const get = (m: DigLedger, k: string) => m.get(k) ?? 0;
  for (const sec of body.sectors) {
    if (sec.owner !== st.id || !((sec.buildings.mine ?? 0) + (sec.undergroundBuildings.mine ?? 0))) continue;
    for (const g of mineGroups(sec)) {
      const { layer } = g;
      const plan: MinePlan = { sector: sec.index, layer, res: null, amount: 0, reason: null, units: g.units, ...(g.complex !== undefined ? { complex: g.complex } : {}) };
      out.push(plan);
      const digs = digsOf(state, st, body, sec.index, layer);
      const left = (d: Dig, i: number) => Math.max(0, (raw(body, i, layer)[d.res] ?? 0) - get(taken, digKey(body, layer, d.res, i)));
      const quota = (d: Dig) => (d.vein === undefined ? Infinity : Math.max(0, hourQuota(d) - d.members.reduce((a, i) => a + get(hour.ledger, digKey(body, layer, d.res, i)), 0)));
      const reserve = (d: Dig) => d.members.reduce((a, i) => a + left(d, i), 0);
      const avail = (d: Dig) => Math.min(reserve(d), quota(d));
      const own = layerAssayed(st, body.id, sec.index, layer);
      if (!digs.some((d) => reserve(d) > 0)) {
        plan.reason = own ? 'rezerv tükendi (bu katmanda kazılabilir kaynak yok)' : layer === 'underground' ? 'yeraltı taranmadı (derin tarama gerekir)' : 'damar analiz edilmedi (keşif birimiyle numune alın)';
        continue;
      }
      const power = powerAt(hour.grid, sec.index, 'mine', layer);
      const yard = g.complex ?? groundId(sec.index);
      const room = () => hour.rooms.of(yard, sec.index);
      const crew = crewShare(col, 'mine', sec.index);
      const rateOf = (y: number) => fullRate(col, sec, f, g.units, power, y, g.rate, crew);
      const gapOf = (r: Resource, manual: boolean) => Math.max(0, (manual ? stockLimit(col, r, true) : wantOf(st, col, r)) - (hour.stock[r] ?? 0));

      let pick: Dig | null = null;
      let gap = 0;
      const manual = g.target;
      if (manual) {
        const name = MATERIAL_LABEL[manual.res];
        const mine = digs.filter((d) => d.res === manual.res && reserve(d) > 0);
        gap = gapOf(manual.res, true);
        if (!minable.includes(manual.res)) plan.reason = `${name}: ${lockedReason(manual.res, st) ?? 'araştırma gerekir'}`;
        else if (!mine.length) plan.reason = `hedef tükendi: ${name}`;
        else if (gap <= 0) plan.reason = `üst stok doldu: ${name} (${stockLimit(col, manual.res, true)} t)`;
        else {
          for (const d of mine) if (avail(d) > 0 && (!pick || Math.min(rateOf(d.yield), avail(d)) > Math.min(rateOf(pick.yield), avail(pick)))) pick = d;
          if (!pick) plan.reason = 'damarın saatlik verimi bu saat doldu (ortak damar)';
        }
        if (!pick && !manual.fallback) continue;
        if (!pick) plan.fallback = true;
      }
      if (!pick) {
        // Automatic: the most needed resource first, weighted by the yield and by how much of an hour's work it can take.
        let best = 0;
        for (const r of minable) {
          for (const d of digs) {
            if (d.res !== r || avail(d) <= 0) continue;
            const g0 = gapOf(r, false);
            if (g0 <= 0) continue;
            const need = Math.floor((g0 * (SIDE_RAW.has(r) && short ? 200 : 1000)) / wantOf(st, col, r)) + ((hour.stock[r] ?? 0) < (col.reserves?.[r] ?? 0) ? 1000 : 0);
            const full = Math.max(1, rateOf(d.yield));
            const score = Math.floor((need * d.yield * Math.min(full, avail(d))) / full);
            if (score > best) {
              best = score;
              pick = d;
              gap = g0;
            }
          }
        }
        if (!pick) {
          const some = digs.filter((d) => minable.includes(d.res) && reserve(d) > 0);
          plan.reason = (plan.reason ? `${plan.reason}; ` : '') + (some.length ? (some.some((d) => avail(d) > 0) ? 'hedef stoklar dolu' : 'damarın saatlik verimi bu saat doldu (ortak damar)') : 'bu katmandaki kaynaklar kilitli (araştırma gerekir)');
          delete plan.fallback;
          continue;
        }
      }
      const why = plan.reason;
      if (power === 0) {
        plan.reason = (layer === 'surface' ? hour.grid.sectorComp : hour.grid.undergroundComp).has(sec.index) ? 'enerji yetersiz' : layer === 'underground' ? 'şebeke bağlantısı yok (yeraltı için sektörde direk/port gerekli)' : 'şebeke bağlantısı yok';
        continue;
      }
      if (f.staffing.mining === 0) {
        plan.reason = 'işçi yok (maden işi)';
        continue;
      }
      if (sec.damage >= 900) {
        plan.reason = 'tesis ağır hasarlı';
        continue;
      }
      plan.rate = rateOf(pick.yield);
      const amt = Math.min(plan.rate, avail(pick), gap, room());
      if (amt <= 0) {
        plan.reason = room() <= 0 ? 'depo dolu' : 'verim çok düşük (işçi/enerji)';
        continue;
      }
      plan.res = pick.res;
      plan.amount = amt;
      if (pick.vein !== undefined) plan.vein = pick.vein;
      if (pick.dist > 0) plan.from = pick.sector;
      // The share of every tile, nearest first: exactly what applyPlan debits.
      plan.take = [];
      let rest = amt;
      for (const i of pick.members) {
        const t = Math.min(rest, left(pick, i));
        if (t <= 0) continue;
        plan.take.push([i, t]);
        const k = digKey(body, layer, pick.res, i);
        taken.set(k, get(taken, k) + t);
        hour.ledger.set(k, get(hour.ledger, k) + t);
        rest -= t;
        if (rest <= 0) break;
      }
      plan.reason = power < 1000 ? `enerji kısıtı %${Math.floor(power / 10)}` : why;
      hour.rooms.fill(yard, sec.index, amt);
      hour.stock[pick.res] = (hour.stock[pick.res] ?? 0) + amt;
      // ENDÜSTRİ-1: what came up with it. A refinery with the technology keeps it; the rest goes to the tailings.
      if (pick.vein !== undefined) {
        const before = (pick.dug ?? 0) + (risen.get(pick.vein) ?? 0);
        risen.set(pick.vein, amt + before - (pick.dug ?? 0));
        for (const [r, share] of hour.sep > 0 && pick.ore?.with ? pick.ore.with : []) {
          const up = comesWith(pick.ore!, share, before + amt) - comesWith(pick.ore!, share, before);
          const t = Math.min(up, hour.sep, room(), Math.max(0, sideStock(col, r) - (hour.stock[r] ?? 0)));
          if (t <= 0) continue;
          (plan.by ??= []).push([r, t]);
          hour.sep -= t;
          hour.rooms.fill(yard, sec.index, t);
          hour.stock[r] = (hour.stock[r] ?? 0) + t;
        }
      }
    }
  }
  return out;
}

/** One line of the target list: only what the state knows, never the raw ground. */
export interface MineOption {
  res: Resource;
  /** Known tonnes in reach; `exact` false: estimate. */
  tonnes: number;
  exact: boolean;
  dist: number;
  yield: number;
  members: number;
  /** Why it cannot be dug today (technology), or null. */
  lock: string | null;
  /** ENDÜSTRİ-1: how the nearest deposit is worked, and what the state knows of its rock. */
  method: Method;
  ore: OreKnowledge | null;
  /** Depth range (m) as finely as the state knows it; null: old ground without shapes. */
  depth: readonly [number, number] | null;
}
export function mineOptions(state: GameState, st: PoliticalState, body: Body, sector: number, layer: Layer): MineOption[] {
  const minable = minableFor(st);
  const by = new Map<Resource, MineOption>();
  for (const d of digsOf(state, st, body, sector, layer)) {
    let tonnes = 0;
    let exact = true;
    for (const i of d.members) {
      const it = depositKnowledge(state, st.id, body, body.sectors[i]!, layer).items.find((x) => x.resource === d.res);
      if (!it) continue;
      tonnes += it.amount;
      exact &&= it.exact;
    }
    if (tonnes <= 0) continue;
    const o = by.get(d.res);
    if (o) {
      o.tonnes += tonnes;
      o.exact &&= exact;
      o.members += d.members.length;
    } else {
      const v = body.veins?.find((x) => x.id === d.vein) ?? ({ id: 0, resource: d.res, layer, sectors: d.members } as Vein);
      const f = v.form && (!st.assayed || hasTech(st, 'B_GEO_SURVEY') ? v.form : depthBand(v.form));
      by.set(d.res, { res: d.res, tonnes, exact, dist: d.dist, yield: d.yield, members: d.members.length, lock: minable.includes(d.res) ? null : (lockedReason(d.res, st) ?? 'maden değil'), method: methodOf(body, body.sectors[d.sector]!, v), ore: oreKnowledge(state, st.id, body, v), depth: f ? [f.d0, f.d1] : null });
    }
  }
  return [...by.values()].sort((a, b) => Number(!!a.lock) - Number(!!b.lock) || a.dist - b.dist || b.tonnes - a.tonnes || RESOURCES.indexOf(a.res) - RESOURCES.indexOf(b.res));
}

/**
 * KOMPLEKS-2.1: most ground holds nothing now. A mine where the state itself has analysed the tile and both
 * beside it, and found nothing, would stand idle for good: refused, with the reason. Unanalysed ground is not
 * judged (null), so the answer gives nothing away.
 */
export function barrenReach(state: GameState, st: PoliticalState, body: Body, sector: number): string | null {
  const n = body.sectors.length;
  // The own tile first: it settles most cases.
  for (const d of Array.from({ length: 2 * MINE_REACH + 1 }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil(k / 2))) {
    const k = depositKnowledge(state, st.id, body, body.sectors[(sector + d + n) % n]!, 'surface');
    if (k.items.length || (k.level !== 'analysed' && k.level !== 'measured')) return null;
  }
  return `sektör ${sector}: erişimde maden yok (bu karo ve yanındakiler analiz edildi, boş)`;
}

/** Why a target cannot be set (null: it can). `complex` null: the underground mines of the tile. */
export function targetBlock(state: GameState, stId: Id, bodyId: Id, sector: number, complex: Id | null, res: Resource | null): string | null {
  const st = state.states.find((s) => s.id === stId)!;
  const body = findBody(state, bodyId);
  const sec = body?.sectors[sector];
  if (!body || !sec || sec.owner !== stId) return 'karo sizin değil';
  if (!st.life) return 'maden hedefi yalnız tür kipinde';
  const layer: Layer = complex === null ? 'underground' : 'surface';
  if (complex !== null) {
    const c = findComplex(sec, complex);
    if (!c) return 'kompleks yok';
    if (!c.modules.some((m) => m.type === 'mine')) return 'bu komplekste maden modülü yok';
  } else if (!(sec.undergroundBuildings.mine ?? 0)) return 'bu karoda yeraltı madeni yok';
  if (res === null) return null;
  const o = mineOptions(state, st, body, sector, layer).find((x) => x.res === res);
  // Unknown, foreign and unanalysed ground all answer alike: nothing is given away.
  if (!o) return `${MATERIAL_LABEL[res]}: erişilebilir analizli yatak yok`;
  return o.lock ? `${MATERIAL_LABEL[res]}: ${o.lock}` : null;
}
export function applyTarget(state: GameState, bodyId: Id, sector: number, complex: Id | null, res: Resource | null, fallback: boolean): void {
  const sec = findBody(state, bodyId)!.sectors[sector]!;
  const t: MineTarget | undefined = res === null ? undefined : { res, ...(fallback ? { fallback: true as const } : {}) };
  if (complex === null) {
    if (t) sec.deepTarget = t;
    else delete sec.deepTarget;
    return;
  }
  const c = findComplex(sec, complex)!;
  if (t) c.target = t;
  else delete c.target;
}
