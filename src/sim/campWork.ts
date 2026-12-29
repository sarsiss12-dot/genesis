/**
 * KOLONİ-1 (DEC-0151): an hour of the kits that stand: their cells and batteries, the closed roof, the rig, the bench and wear.
 * Everything here is drawn from what is there: light of the star on that tile now, ore of the common deposit, parts from the store.
 */
import { campFig, campKeep, HANDS_W, openHab, UP_MIN, WORN } from './camps';
import { clearRoom } from './yard';
import { sectorCenter } from './coords';
import { lightAt } from './craft';
import { cosTurns, sinTurns, wrapTurns } from './dmath';
import { weatherAt } from './ecology';
import { assay, isAssayed, type GridResult } from './economy';
import type { TickEvent } from './events';
import { nextScan, lodeFree, lodeOf, lodesAt, raise, SCAN_H } from './spaceMining';
import type { DigLedger } from './mining';
import { rotationAt, timeAt } from './orbit';
import { PROCESSES } from './processes';
import { designOf } from './speciesRules';
import { book, giveBack, lies, pairs, tileStore, useAt } from './stores';
import { PART } from './vehicles';
import type { Body, Camp, Colony, GameState, Material, MaterialMap, PoliticalState, Resource, Sector } from './types';

/** Starlight on the ground of a tile now (1: one Sun at one Earth distance), through its air. */
export function lightOn(state: GameState, body: Body, sector: number, tick = state.tick): number {
  const t = timeAt(tick);
  const a = wrapTurns(sectorCenter(sector, body.sectors.length) + rotationAt(body, t));
  const l = lightAt(state.bodies, body, { x: body.radiusKm * cosTurns(a), y: body.radiusKm * sinTurns(a) }, t);
  return body.atmosphereKm > 0 && l > 0 ? (l * weatherAt(body, sector, tick).light) / 1000 : l;
}

/** Permille a set-up kit wears in 24 hours: new parts are due about once a year. */
export const WEAR_DAY = 3;
/** From here on it takes a tonne of parts when there is one. */
export const WEAR_SERVICE = 500;
/** Electricity (Wh) the bench needs for a batch, and what it draws at most (W): the refinery's work, small. */
export const BENCH_WH = 25_000;
export const BENCH_W = 3000;
/** What a settlement keeps ready of what the bench makes, and of what its rig raises while nobody chose (t). */
const BENCH_KEEP: Partial<Record<Material, number>> = { steel: 40, wire: 20 };
const RIG_KEEP: Partial<Record<Resource, number>> = { silicate: 90, iron: 40, carbon: 20, copper: 20, aluminum: 20 };

/** The parts a kit is kept up with. */
export const careOf = (part: string): Material => (PART.get(part)?.style === 'biological' ? 'biomass' : 'components');

/** What a rig works on: the player's word, else what the settlement is shortest of; an outpost takes the largest deposit. */
export function rigTarget(state: GameState, st: PoliticalState, body: Body, col: Colony, sec: Sector): Resource | null {
  const camp = sec.camp!;
  if (camp.dig) return camp.dig;
  const open = lodesAt(state, st, body, sec.index).filter((l) => !l.lock && l.tonnes > 0);
  if (!open.length) return null;
  if (campFig(camp.part)!.kind === 'post') return open[0]!.res;
  const need = open.map((l) => ({ l, part: lies(col, sec.index, l.res) / (RIG_KEEP[l.res] ?? 5) })).sort((a, b) => a.part - b.part || a.l.vein - b.l.vein)[0]!;
  return need.part < 1 ? need.l.res : null;
}

export function campHour(state: GameState, st: PoliticalState, body: Body, col: Colony, ledger: DigLedger, events: TickEvent[]): void {
  for (const sec of body.sectors) {
    const camp = sec.owner === st.id ? sec.camp : undefined;
    const f = camp && campFig(camp.part);
    if (!camp || !f) continue;
    const n = camp.n;
    const cap = f.wh * n;
    const whole = sec.damage >= 900 || camp.wear >= WORN ? 0 : (1000 - sec.damage) / 1000;
    if ((state.tick / 60) % 24 === 0) care(st, body, col, sec, camp, events);
    camp.wh = Math.min(cap, camp.wh + f.sunW * n * whole * lightOn(state, body, sec.index));
    // Life before everything else.
    const need = f.baseW * n + f.perW * Math.min(sec.population, f.beds * n);
    const was = camp.up;
    const up = whole ? Math.min(1, camp.wh / need) : 0;
    camp.up = Math.floor(1000 * up);
    camp.wh = Math.max(0, camp.wh - need * up);
    if (f.beds && was >= UP_MIN && camp.up < UP_MIN && sec.population > 0 && !openHab(designOf(state, st.id), body)) events.push({ type: 'settle', stateId: st.id, what: 'dark', body: body.id, sector: sec.index });
    delete camp.rate;
    // Where people live, what they need until the sun is back comes before the rig and the bench.
    const keep = campKeep(camp, f, sec.population, body);
    const spend = (w: number): number => {
      const share = Math.max(0, Math.min(1, (camp.wh - keep) / w));
      if (share < 0.02) return 0;
      camp.wh -= w * share;
      return share;
    };
    const idle = !whole ? (camp.wear >= WORN ? `bakım bekliyor: 1 t ${careOf(camp.part) === 'biomass' ? 'biyokütle' : 'bileşen'} gerekli` : 'tesis ağır hasarlı') : !f.auto && !sec.population ? 'kullanacak kimse yok' : null;
    // Robots draw their share only while there is something to build.
    if (!idle && col.orders.some((o) => !o.paused)) spend((HANDS_W * f.hands * n) / 30);
    if (f.drill) rig(state, st, body, col, sec, camp, f.drill, n, idle, ledger, events, spend);
    if (!idle && f.kind === 'home') bench(col, sec, camp, n, spend, clearRoom(st, body, col, sec.index), (mats) => giveBack(col, tileStore(st, body, col, sec.index), mats));
  }
}

function care(st: PoliticalState, body: Body, col: Colony, sec: Sector, camp: Camp, events: TickEvent[]): void {
  const was = camp.wear;
  camp.wear = Math.min(WORN, was + WEAR_DAY);
  if (camp.wear < WEAR_SERVICE) return;
  const m = careOf(camp.part);
  if (lies(col, sec.index, m) >= camp.n) {
    book(col, 'settle', { [m]: useAt(col, sec.index, m, camp.n) }, -1);
    camp.wear = 0;
  } else if ((was < WEAR_SERVICE && camp.wear >= WEAR_SERVICE) || (was < WORN && camp.wear >= WORN)) events.push({ type: 'settle', stateId: st.id, what: camp.wear >= WORN ? 'worn' : 'wearing', body: body.id, sector: sec.index });
}

function rig(state: GameState, st: PoliticalState, body: Body, col: Colony, sec: Sector, camp: Camp, drill: { kgH: number; useW: number }, n: number, idle: string | null, ledger: DigLedger, events: TickEvent[], spend: (w: number) => number): void {
  const wait = (w: string): void => {
    if (w === 'rezerv tükendi' && camp.wait !== w) events.push({ type: 'settle', stateId: st.id, what: 'empty', body: body.id, sector: sec.index });
    camp.wait = w;
  };
  if (camp.off) return wait('durduruldu');
  if (idle) return wait(idle);
  // It reads the ground it stands on before it digs.
  if (!isAssayed(st, body.id, sec.index) && nextScan(st, body, sec.index) === 'surface') {
    camp.kg += 1000 / SCAN_H * spend(drill.useW * n);
    if (camp.kg < 999.5) return wait('zemin okunuyor');
    camp.kg = 0;
    assay(st, body.id, sec.index);
  }
  const res = rigTarget(state, st, body, col, sec);
  if (!res) return wait(lodesAt(state, st, body, sec.index).some((l) => !l.lock) ? 'hedef stoklar dolu' : 'bu karoda kazılacak cevher yok');
  if (camp.now !== res) camp.kg = 0;
  camp.now = res;
  const lode = lodeOf(st, body, sec.index, res);
  if (!lode) return wait('rezerv tükendi');
  if (lodesAt(state, st, body, sec.index).filter((l) => l.res === res).every((l) => l.lock)) return wait('araştırma gerekli');
  const room = clearRoom(st, body, col, sec.index);
  if (room <= 0) return wait('depo dolu');
  const free = lodeFree(st, body, lode.v, ledger);
  if (free <= 0) return wait('damarın saatlik verimi doldu (ortak damar)');
  const share = spend(drill.useW * n);
  if (!share) return wait('batarya doluyor');
  const got = (drill.kgH * n * share * (lode.v.ore?.g ?? 1_000_000)) / 1e6;
  const into: MaterialMap = {};
  camp.kg = raise(st, body, sec.index, lode.v, camp.kg + got, room, free, into, ledger).kg;
  camp.rate = got;
  delete camp.wait;
  if (pairs(into).length) {
    giveBack(col, tileStore(st, body, col, sec.index), into);
    book(col, 'mine', into);
  }
}

/** The bench makes steel and wire by the refinery's own plain processes, a batch at a time, from what lies on the tile. */
function bench(col: Colony, sec: Sector, camp: Camp, n: number, spend: (w: number) => number, room: number, put: (m: MaterialMap) => void): void {
  const open = PROCESSES.filter((p) => p.facility === 'refinery' && !p.tech && !p.fluid && !p.stopgap && BENCH_KEEP[p.out] !== undefined && p.list.every(([m, t]) => lies(col, sec.index, m) >= t))
    .map((p) => ({ p, part: lies(col, sec.index, p.out) / BENCH_KEEP[p.out]! })).filter((x) => x.part < 1).sort((a, b) => a.part - b.part || a.p.time - b.p.time)[0];
  if (!open || room <= 0) return;
  camp.bench += BENCH_W * n * spend(BENCH_W * n);
  const need = (BENCH_WH * open.p.time) / 1000;
  if (camp.bench < need) return;
  camp.bench -= need;
  for (const [m, t] of open.p.list) book(col, 'settle', { [m]: useAt(col, sec.index, m, t) }, -1);
  put({ [open.p.out]: open.p.amount });
  book(col, 'settle', { [open.p.out]: open.p.amount });
}

/** What the grid of a settlement has to spare goes into the batteries of its kits. */
export function campCharge(st: PoliticalState, body: Body, grid: GridResult): void {
  for (const sec of body.sectors) {
    const f = sec.camp && sec.owner === st.id ? campFig(sec.camp.part) : undefined;
    const c = f && grid.components[grid.sectorComp.get(sec.index) ?? -1];
    if (!f || !c || c.spareKw <= 0) continue;
    const take = Math.min(f.wh * sec.camp!.n - sec.camp!.wh, c.spareKw * 1000);
    if (take > 0) sec.camp!.wh += take;
  }
}
/** Whether a state has kits standing on a body. */
export const hasCamp = (st: Pick<PoliticalState, 'id'>, body: Body): boolean => body.sectors.some((q) => q.camp && q.owner === st.id);
