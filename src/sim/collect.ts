/**
 * ENDÜSTRİ-2A-2: collectors at work on the surroundings of their tile (sim/environs has what is there).
 *
 * A collector takes the crew and power of a mine and goes through as much matter, but thin matter: a tonne costs
 * several times (stone) to more than twenty times (carbon, boron) what a deposit asks. It needs no analysed vein,
 * only an owned tile. The planner lets mines come first: automatic collectors turn to what no mine of the colony
 * delivers, or what is really short. Whatever they win is booked as an open flow (`gross.env`), not as mined ore.
 */
import { crewShare } from './rest';
import { BRINE, brineLeft, COLLECT_PER_TILE, COLLECT_T, ENV, ENV_IDS, envGrade, envOffers, FLORA_T, floraSpare, type EnvId, type EnvMatter } from './environs';
import { fieldsOf, type ColonyFlows } from './life';
import { basicShort, lowMark, powerAt, SIDE_RAW, targetOf, wantOf, type GridResult, type MinePlan } from './economy';
import { kitRate } from './kits';
import { stockLimit } from './mining';
import { modulesGain } from './fits';
import { TECH } from './research';
import { hasTech } from './researchState';
import { designOf } from './speciesRules';
import { findComplex } from './macro';
import { findBody } from './orbit';
import { groundId, type Rooms } from './stores';
import type { Body, Colony, GameState, Id, PoliticalState, Sector } from './types';

export interface CollectPlan {
  sector: number;
  complex?: Id;
  units: number;
  src: EnvId | null;
  /** Whole tonnes this hour, and the exact rate in thousandths of a tonne. */
  amount: number;
  milli: number;
  grade: number;
  /** Flora (permille of the tile) it takes. */
  flora: number;
  reason: string | null;
}
export interface CollectHour {
  stock: Record<string, number>;
  rooms: Rooms;
  grid: GridResult;
  mines: readonly MinePlan[];
}
/** Why a source cannot be worked yet (null: it can). Only dissolved salts take a technology of their own. */
export function envLock(st: Pick<PoliticalState, 'research'>, id: EnvId): string | null {
  const t = BRINE[id]?.tech;
  return t && !hasTech(st, t) ? `araştırma gerekli: ${TECH.get(t)!.name}` : null;
}
export const carryKey = (id: EnvId): string => `env:${id}`;

/** Thousandths of a tonne per hour of `units` collectors at a grade with today's workers, power and technology. */
export function collectRate(f: Pick<ColonyFlows, 'staffing' | 'efficiency'>, units: number, grade: number, power: number, damage: number, fit = 1000): number {
  const run = Math.floor((units * COLLECT_T * grade * f.staffing.mining * power) / 1_000_000);
  return Math.floor((Math.floor((run * f.efficiency * (1000 - damage)) / 1_000_000) * fit) / 1000);
}

/** Stock up to which the automatic collectors gather a matter. Biomass: only where it can stand in for missing carbon. */
export function collectTarget(st: Pick<PoliticalState, 'research'>, col: Colony, body: Pick<Body, 'climate'>, res: EnvMatter): number {
  if (res !== 'biomass' || col.targets.biomass !== undefined) return wantOf(st, col, res);
  const life = body.climate?.life;
  return (life === 'carbon' || life === 'carbonSilicon') && (col.stock.carbon ?? 0) < lowMark(col, 'carbon') ? Math.floor((200 * (col.scale ?? 1000)) / 1000) : 0;
}

/** Collectors of a tile by complex, whole tile at most COLLECT_PER_TILE at work. */
function groupsOf(sec: Sector): { complex?: Id; units: number; rate: number; pick?: EnvId }[] {
  const out: ReturnType<typeof groupsOf> = [];
  let left = sec.buildings.collector ?? 0;
  for (const c of sec.macro ?? []) {
    const units = Math.min(left, c.modules.reduce((a, m) => a + (m.type === 'collector' && !m.off ? m.units : 0), 0));
    if (units > 0) out.push({ complex: c.id, units, rate: 1000 + modulesGain(c.modules, 'collector', 'collect'), ...(c.collect ? { pick: c.collect } : {}) });
    left -= units;
  }
  if (left > 0) out.push({ units: left, rate: 1000 });
  return out;
}

/** The hour of all collectors of a colony; `hour.stock` and `hour.rooms` move along. Returns the plans and the new carries. */
export function planCollect(state: GameState, st: PoliticalState, body: Body, col: Colony, f: ColonyFlows, hour: CollectHour): { plans: CollectPlan[]; carry: Record<string, number> } {
  const plans: CollectPlan[] = [];
  const carry: Record<string, number> = {};
  if (!body.sectors.some((s) => s.buildings.collector && s.owner === st.id)) return { plans, carry };
  const kit = kitRate(col, 'mine');
  const dug = new Set(hour.mines.flatMap((m) => (m.res && m.amount > 0 ? [m.res as string] : [])));
  for (const sec of body.sectors) {
    if (sec.owner !== st.id || !(sec.buildings.collector ?? 0)) continue;
    let reach = COLLECT_PER_TILE;
    for (const g of groupsOf(sec)) {
      const plan: CollectPlan = { sector: sec.index, units: g.units, src: null, amount: 0, milli: 0, grade: 0, flora: 0, reason: null, ...(g.complex !== undefined ? { complex: g.complex } : {}) };
      plans.push(plan);
      const units = Math.min(g.units, reach);
      if (units <= 0) {
        plan.reason = `karonun toplama tavanı dolu (en çok ${COLLECT_PER_TILE} toplayıcı)`;
        continue;
      }
      /** Whole tonnes a renewable source gives now. */
      const spare = (id: EnvId) => (BRINE[id] ? Math.floor(brineLeft(sec, id) / 1000) : floraSpare(body, sec, fieldsOf(designOf(state, st.id), sec)) * FLORA_T);
      const closed = (id: EnvId): string | null => {
        const lock = envLock(st, id);
        if (lock || ENV[id].regime !== 'renewable') return lock;
        if (BRINE[id]) return spare(id) < 1 ? 'çözünmüş tuz yenileniyor' : null;
        if (f.foodProd < f.foodUse) return 'besin açığı: yabani örtü besine bırakıldı';
        return spare(id) < 1 ? 'örtü yenileniyor (sürdürülebilir sınır)' : null;
      };
      let pick: EnvId | null = null;
      if (g.pick) {
        const { res } = ENV[g.pick];
        const limit = res === 'biomass' ? Math.max(200, targetOf(col, res)) : stockLimit(col, res, true);
        plan.reason = envGrade(body, sec, g.pick) <= 0 ? `${ENV[g.pick].name}: bu karoda yok` : (hour.stock[res] ?? 0) >= limit ? `üst stok doldu (${limit} t)` : closed(g.pick);
        if (plan.reason) continue;
        pick = g.pick;
      } else {
        let best = 0;
        let why = 'hedef stoklar dolu veya maden daha ucuza sağlıyor';
        for (const id of ENV_IDS) {
          const { res } = ENV[id];
          const target = collectTarget(st, col, body, res);
          const have = hour.stock[res] ?? 0;
          if (have >= target || (dug.has(res) && have >= lowMark(col, res))) continue;
          const grade = envGrade(body, sec, id);
          if (grade <= 0) continue;
          const shut = closed(id);
          if (shut) {
            why = shut;
            continue;
          }
          // The emptier the store, the more; a source ten times as rich outweighs a store twice as empty.
          const score = Math.floor(((target - have) * (SIDE_RAW.has(res) && basicShort(col, hour.stock) ? 200 : 1000)) / target) * (100 + grade);
          if (score > best) {
            best = score;
            pick = id;
          }
        }
        if (!pick) {
          plan.reason = why;
          continue;
        }
      }
      const src = ENV[pick];
      const yard = g.complex ?? groundId(sec.index);
      const room = hour.rooms.of(yard, sec.index);
      const power = powerAt(hour.grid, sec.index, 'mine');
      plan.src = pick;
      plan.grade = envGrade(body, sec, pick);
      if (power === 0) plan.reason = hour.grid.sectorComp.has(sec.index) ? 'enerji yetersiz' : 'şebeke bağlantısı yok';
      else if (f.staffing.mining === 0) plan.reason = 'işçi yok (maden işi)';
      else if (room <= 0) plan.reason = 'depo dolu';
      if (plan.reason) continue;
      reach -= units;
      plan.milli = Math.floor((collectRate(f, units, plan.grade, power, sec.damage, g.rate) * kit * crewShare(col, 'collector', sec.index)) / 1_000_000);
      if (src.regime === 'renewable') plan.milli = Math.min(plan.milli, spare(pick) * 1000);
      const k = carryKey(pick);
      const sum = (carry[k] ?? col.craft[k] ?? 0) + plan.milli;
      plan.amount = Math.min(Math.floor(sum / 1000), room);
      carry[k] = sum % 1000;
      if (src.regime === 'renewable') plan.flora = pick === 'flora' ? Math.ceil(plan.amount / FLORA_T) : 0;
      plan.reason = plan.milli <= 0 ? 'verim çok düşük (işçi/enerji)' : power < 1000 ? `enerji kısıtı %${Math.floor(power / 10)}` : units < g.units ? `karonun toplama tavanı: ${g.units - units} toplayıcı boşta` : null;
      hour.stock[src.res] = (hour.stock[src.res] ?? 0) + plan.amount;
      hour.rooms.fill(yard, sec.index, plan.amount);
    }
  }
  return { plans, carry };
}

/** Why one more collector on a tile is refused (null: it may stand there). */
export function collectorBlock(body: Body, sec: Sector, waiting: number): string | null {
  if (!envOffers(body, sec).length) return `sektör ${sec.index}: çevrede toplanacak kaynak yok`;
  return (sec.buildings.collector ?? 0) + waiting >= COLLECT_PER_TILE ? `sektör ${sec.index}: toplama tavanı dolu (karo başına en çok ${COLLECT_PER_TILE} toplayıcı)` : null;
}

/** Why a source cannot be chosen for a complex (null: it can). */
export function collectBlock(state: GameState, stId: Id, bodyId: Id, sector: number, complex: Id, src: EnvId | null): string | null {
  const body = findBody(state, bodyId);
  const sec = body?.sectors[sector];
  if (!body || !sec || sec.owner !== stId) return 'karo sizin değil';
  const c = findComplex(sec, complex);
  if (!c) return 'kompleks yok';
  if (!c.modules.some((m) => m.type === 'collector')) return 'bu komplekste çevre toplayıcı yok';
  if (src === null) return null;
  const st = state.states.find((s) => s.id === stId)!;
  return envGrade(body, sec, src) <= 0 ? `${ENV[src].name}: bu karoda yok` : envLock(st, src);
}
export function applyCollect(state: GameState, bodyId: Id, sector: number, complex: Id, src: EnvId | null): void {
  const c = findComplex(findBody(state, bodyId)!.sectors[sector]!, complex)!;
  if (src) c.collect = src;
  else delete c.collect;
}

/**
 * The raw matter automation wants a collector for: short, not coming in, and no known deposit on the own land to dig it from.
 * Copper has no thin source: aluminium (from clay) stands in for it in the conductor. Order: what everything else waits for.
 */
export function collectNeed(st: PoliticalState, col: Colony, body: Body, delta: Partial<Record<string, number>>, known: (res: EnvMatter) => boolean): EnvId | null {
  const own = body.sectors.filter((s) => s.owner === st.id);
  const best = (res: EnvMatter): EnvId | null => {
    let out: EnvId | null = null;
    let top = 0;
    for (const id of ENV_IDS) if (ENV[id].res === res) for (const s of own) {
      const g = (s.buildings.collector ?? 0) < COLLECT_PER_TILE ? envGrade(body, s, id) : 0;
      if (g > top) [top, out] = [g, id];
    }
    return out;
  };
  const short = (m: 'silicate' | 'iron' | 'carbon' | 'copper' | 'aluminum') => (col.stock[m] ?? 0) < lowMark(col, m) && (delta[m] ?? 0) <= 0 && !known(m);
  for (const m of ['silicate', 'iron', 'carbon'] as const) if (short(m)) {
    const id = best(m);
    if (id) return id;
  }
  if (short('copper') && short('aluminum')) return best('aluminum');
  return null;
}
