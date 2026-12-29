/**
 * KOLONİ-1 (DEC-0151): how a landed craft becomes a settlement. Settlers, rations and goods are packed at a yard, leave their
 * colony's books when the craft takes off, and are in the craft until they are ashore. A tile belongs to a state once its kit
 * stands there, after real work with real electricity; nothing comes with it but what was carried.
 *
 * All of it goes through one order, `settle`, for people and computer players alike.
 */
import { CAMP_MOST, HANDS_W, kitGround, campFig, kitPart, withoutKit } from './camps';
import type { TickEvent } from './events';
import { bookLife, cabinLiquidKg, cargoOk, holdKg, larderKg, LIQUID_KG, moveSolvent, RATION_KG, solventKg, stowOk, type Stow } from './hold';
import { aboardKg, lifeKg, mouths } from './craft';
import { colonyFlows, colonyOf, distributePopulation, newColony, reservedCrew } from './life';
import { markKnown } from './explore';
import { findBody } from './orbit';
import { spaceStats } from './spaceDesign';
import { keepWh } from './spaceMining';
import { batteryOf, KG_PER_TONNE } from './spaceflight';
import { lightOn } from './campWork';
import { designOf } from './speciesRules';
import { book, giveBack, groundId, lies, lose, openStore, pairs, tileStore, useAt } from './stores';
import { RESOURCES, type Body, type Colony, type GameState, type Id, type MaterialMap, type PoliticalState, type Resource, type Sector, type Unit } from './types';
import { ashore, clearRoom, landStores, packOk, type Pack } from './yard';

export type SettleCommand = { type: 'settle' } & (
  | ({ op: 'pack'; bodyId: Id; craft: Id } & Pack)
  | { op: 'found'; unitId: Id }
  | { op: 'halt'; unitId: Id }
  | ({ op: 'stow'; unitId: Id } & Stow)
  | { op: 'rig'; bodyId: Id; sector: number; res: Resource | null; on: boolean }
  | { op: 'leave'; bodyId: Id; sector: number }
);

export function settleShape(c: Record<string, unknown>): string | null {
  const id = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;
  switch (c.op) {
    case 'pack':
      return id(c.bodyId) && id(c.craft) && packOk(c) ? null : 'settle.folk, food and liquid must be whole and not negative';
    case 'found':
    case 'halt':
      return id(c.unitId) ? null : 'settle.unitId must be an integer';
    case 'stow':
      return id(c.unitId) && stowOk(c) && cargoOk(c.cargo) ? null : 'settle: whole tonnes, people and rations';
    case 'rig':
      return id(c.bodyId) && id(c.sector) && typeof c.on === 'boolean' && (c.res === null || (RESOURCES as readonly unknown[]).includes(c.res)) ? null : 'settle.rig needs a sector and a resource';
    case 'leave':
      return id(c.bodyId) && id(c.sector) ? null : 'settle.leave needs a sector';
    default:
      return 'unknown settlement order';
  }
}

/** Nobody boards for less than this share of the days a cabin can keep them. */
const BOARD_SHARE = 0.75;
/** Tonnes a standing craft is loaded or cleared of in an hour. */
export const STOW_T = 10;

interface Standing { st: PoliticalState; u: Unit; body: Body; sec: Sector }
function standing(state: GameState, issuer: Id, unitId: Id): Standing | string {
  const st = state.states.find((x) => x.id === issuer);
  const u = state.units.find((x) => x.id === unitId && x.owner === issuer && x.craft && x.spaceflight);
  if (!st?.life || !u) return 'kumanda edilebilir araç yok';
  const body = findBody(state, u.bodyId);
  const at = u.spaceflight!.landed;
  if (!body || !at) return 'araç yerde değil';
  return { st, u, body, sec: body.sectors[at.sector]! };
}
/** Why a kit cannot be set up on a tile (null: it can); the same for the preview, the order and the moment it is finished. */
export function siteIssue(state: GameState, st: PoliticalState, body: Body, sec: Sector, part: string): string | null {
  const f = campFig(part)!;
  if (body.surfaceKind !== 'rocky') return 'katı yüzey yok';
  if (sec.owner !== null && sec.owner !== st.id) return 'başka bir devletin toprağı';
  if (sec.camp && sec.camp.part !== part) return 'bu karoda başka tür bir kit duruyor: yanındaki karoyu seçin';
  if (sec.camp && sec.camp.n >= CAMP_MAX) return `bu karoda en çok ${CAMP_MAX} kit durur`;
  if (sec.damage > 500) return 'zemin ağır hasarlı';
  return kitGround(designOf(state, st.id), body, sec, f);
}
/** Kits of one kind that can stand on one tile. */
export const CAMP_MAX = CAMP_MOST;

export function foundIssue(state: GameState, issuer: Id, unitId: Id): string | null {
  const at = standing(state, issuer, unitId);
  if (typeof at === 'string') return at;
  const { st, u, body, sec } = at;
  const part = kitPart(u.craft!.look);
  if (!part) return 'araçta yerleşim veya karakol kiti yok';
  if (u.craft!.work?.op === 'found') return 'kit zaten kuruluyor';
  const f = campFig(part)!;
  if (f.kind === 'home' && !u.spaceflight!.kit!.folk && !sec.population) return 'yerleşecek kimse yok: habitat kiti yolcu ister';
  if (u.spaceflight!.kit!.folk && u.spaceflight!.life?.health === 0) return 'araçta yaşayan kalmadı';
  return siteIssue(state, st, body, sec, part);
}

export function settleIssue(state: GameState, issuer: Id, cmd: SettleCommand): string | null {
  const st = state.states.find((x) => x.id === issuer);
  if (!st?.life) return 'yerleşim yalnız tür kipinde';
  if (cmd.op === 'found') return foundIssue(state, issuer, cmd.unitId);
  if (cmd.op === 'halt') {
    const at = standing(state, issuer, cmd.unitId);
    return typeof at === 'string' ? at : at.u.craft!.work ? null : 'süren bir iş yok';
  }
  if (cmd.op === 'stow') {
    const at = standing(state, issuer, cmd.unitId);
    if (typeof at === 'string') return at;
    const { u, sec } = at;
    if (sec.owner !== issuer || !colonyOf(st, u.bodyId)) return 'araç kendi karonuzda durmuyor: önce kiti kurun';
    if (u.craft!.work?.op === 'found') return 'önce kit kurulumu bitmeli';
    const s = spaceStats(u.craft!.look);
    if (cmd.folk > (s.seats ?? 0)) return `araçta ${s.seats ?? 0} yolcu yeri var`;
    if (holdKg({ cargo: cmd.cargo, larder: cmd }) > s.cargoKg) return `yük bölmesi ${s.cargoKg / KG_PER_TONNE} t alır`;
    return null;
  }
  const body = findBody(state, cmd.bodyId);
  const col = colonyOf(st, cmd.bodyId);
  if (!body || !col) return 'bu gövdede koloniniz yok';
  if (cmd.op === 'pack') {
    const c = col.yard?.ready.find((x) => x.id === cmd.craft);
    if (!c) return 'böyle hazır bir araç yok';
    if (!c.kit || !c.craft) return 'ilk sondada yolcu ve kumanya yeri yok';
    const s = spaceStats(c.craft.look);
    if (cmd.folk > (s.seats ?? 0)) return `araçta ${s.seats ?? 0} yolcu yeri var`;
    if (holdKg({ ...c.craft, cargo: c.want ?? c.craft.cargo }) + larderKg(cmd) > s.cargoKg) return `yük bölmesi ${s.cargoKg / KG_PER_TONNE} t alır`;
    const free = body.sectors.reduce((a, q) => a + (q.owner === issuer ? q.population : 0), 0) - reservedCrew(state, st, col);
    return cmd.folk > free ? `boşta ${Math.max(0, free)} kişi var` : null;
  }
  const sec = body.sectors[cmd.sector];
  if (!sec || sec.owner !== issuer || !sec.camp) return 'bu karoda kurulu bir kitiniz yok';
  if (cmd.op === 'rig') return campFig(sec.camp.part)?.drill ? null : 'bu kitin matkabı yok';
  return sec.population > 0 ? 'karoda insan var: önce araca alın' : body.sectors.some((q) => q !== sec && q.owner === issuer && q.camp) || body.sectors.filter((q) => q.owner === issuer).length === 1 ? null : 'bu gövdede başka karonuz var: önce onları bırakın';
}

export function applySettle(state: GameState, issuer: Id, cmd: SettleCommand): void {
  if (settleIssue(state, issuer, cmd)) return;
  const st = state.states.find((x) => x.id === issuer)!;
  if (cmd.op === 'found' || cmd.op === 'halt' || cmd.op === 'stow') {
    const u = state.units.find((x) => x.id === cmd.unitId)!;
    const { work: _w, ...rest } = u.craft!;
    if (cmd.op === 'halt') u.craft = rest;
    else if (cmd.op === 'found') u.craft = { ...rest, work: { op: 'found', done: 0 } };
    else u.craft = { ...rest, work: { op: 'stow', cargo: { ...cmd.cargo }, folk: cmd.folk, food: cmd.food, liquid: cmd.liquid } };
    return;
  }
  const col = colonyOf(st, cmd.bodyId)!;
  if (cmd.op === 'pack') {
    const c = col.yard!.ready.find((x) => x.id === cmd.craft)!;
    if (cmd.folk || cmd.food || cmd.liquid) c.pack = { folk: cmd.folk, food: cmd.food, liquid: cmd.liquid };
    else delete c.pack;
    // Another weight is another throw.
    delete c.shot;
    return;
  }
  const sec = findBody(state, cmd.bodyId)!.sectors[cmd.sector]!;
  const camp = sec.camp!;
  if (cmd.op === 'rig') {
    if (cmd.res && cmd.res !== camp.dig) camp.kg = 0;
    if (cmd.res) camp.dig = cmd.res;
    else delete camp.dig;
    if (cmd.on) delete camp.off;
    else camp.off = true;
    delete camp.wait;
    return;
  }
  // Left behind: the ground is nobody's again, and what lies there is written off.
  delete sec.camp;
  const gone: MaterialMap = {};
  for (const s of col.stores.filter((x) => x.sector === sec.index)) for (const [m, t] of pairs(s.stock)) {
    const got = useAt(col, sec.index, m, t);
    if (got) gone[m] = (gone[m] ?? 0) + got;
  }
  lose(col, 'tile', gone);
  sec.owner = null;
}

/** People and stores of a craft go ashore on a tile of its own state (`all`: whoever is aboard as a settler). */
export function landFolk(body: Body, sec: Sector, col: Colony, u: Unit): number {
  const s = u.spaceflight!;
  const n = s.kit?.folk ?? 0;
  if (!n) return 0;
  const { folk: _f, ...kit } = s.kit!;
  // What they had left of the way goes with them.
  const left = Math.floor((s.life?.days ?? 0) * n + 1e-6);
  landStores(col, left, Math.floor((left * LIQUID_KG) / 5));
  const here = body.sectors.reduce((a, q) => a + (q.owner === sec.owner ? q.population : 0), 0);
  col.health = Math.round((col.health * here + (s.life?.health ?? 1000) * n) / (here + n));
  sec.population += n;
  const { life, ...rest } = s;
  u.spaceflight = { ...rest, dryKg: s.dryKg - (lifeKg(s) - lifeKg({ ...s, kit })), kit, ...(kit.crew || kit.living ? { life: life! } : {}) };
  return n;
}

/** One hour of every craft that sets up its kit, loads or clears its hold. */
export function settleHour(state: GameState, events: TickEvent[]): void {
  for (const u of state.units) {
    const work = u.craft?.work;
    if (!work || (work.op !== 'found' && work.op !== 'stow')) continue;
    const at = standing(state, u.owner, u.id);
    const stop = () => {
      const { work: _w, ...rest } = u.craft!;
      u.craft = rest;
    };
    if (typeof at === 'string') stop();
    else if (work.op === 'found') found(state, at, work.done, events, stop);
    else stow(state, at, work, events, stop);
  }
}

function found(state: GameState, { st, u, body, sec }: Standing, done: number, events: TickEvent[], stop: () => void): void {
  const part = kitPart(u.craft!.look)!;
  const f = campFig(part)!;
  const why = foundIssueNow(state, st, body, sec, u, part);
  const wait = (w: string) => void (u.craft = { ...u.craft!, work: { op: 'found', done, wait: w } });
  if (why) return wait(why);
  // The panels of the kit are unfolded first: from the first quarter of the work on they feed it.
  const sun = f.sunW * Math.min(1, (4 * done) / f.work) * lightOn(state, body, sec.index);
  const s = { ...u.spaceflight!, powerWh: Math.min(batteryOf(u.spaceflight!), (u.spaceflight!.powerWh ?? 0) + sun) };
  u.spaceflight = s;
  // Its robots work on the electricity of the craft, whoever is there works with them.
  const useW = (HANDS_W * f.hands) / 30;
  const share = Math.min(1, Math.max(0, (s.powerWh ?? 0) - keepWh(s)) / useW);
  const people = (s.kit!.folk ?? 0) + s.kit!.crew + Math.min(sec.population, 30);
  const rate = people + f.hands * share;
  if (rate < 0.5) return wait('batarya doluyor');
  if (share > 0) u.spaceflight = { ...s, powerWh: s.powerWh! - useW * share };
  const next = done + rate;
  if (next < f.work) return void (u.craft = { ...u.craft!, work: { op: 'found', done: next } });
  stop();
  // From here on it stands. The tile is taken now, by what is on it.
  const fresh = !colonyOf(st, body.id);
  if (fresh) {
    st.life!.colonies.push(newColony(body.id));
    st.life!.colonies.sort((a, b) => a.bodyId - b.bodyId);
  }
  const col = colonyOf(st, body.id)!;
  sec.owner = st.id;
  // Its battery goes with it, as full as it is now.
  const wh = Math.min(f.wh, u.spaceflight!.powerWh ?? 0);
  u.spaceflight = { ...u.spaceflight!, powerWh: (u.spaceflight!.powerWh ?? 0) - wh, kit: { ...u.spaceflight!.kit!, capWh: u.spaceflight!.kit!.capWh - f.wh } };
  if (sec.camp) sec.camp = { ...sec.camp, n: sec.camp.n + 1, wh: sec.camp.wh + wh };
  else sec.camp = { part, n: 1, wh, up: 1000, wear: 0, kg: 0, bench: 0 };
  markKnown(st, body.id, [sec.index]);
  openStore(col, groundId(sec.index), sec.index);
  const kg = spaceStats(u.craft!.look, u.craft!.look.q).dryKg;
  const look = withoutKit(u.craft!.look);
  u.spaceflight = { ...u.spaceflight!, dryKg: u.spaceflight!.dryKg - (kg - spaceStats(look, look.q).dryKg) };
  u.craft = { ...u.craft!, look };
  const people2 = landFolk(body, sec, col, u);
  events.push({ type: 'settle', stateId: st.id, what: 'founded', body: body.id, sector: sec.index, unitId: u.id, people: people2, kind: f.kind });
  // What it carried for the place goes ashore as fast as it has room.
  u.craft = { ...u.craft, work: { op: 'stow', cargo: {}, folk: 0, food: 0, liquid: 0 } };
}
const foundIssueNow = (state: GameState, st: PoliticalState, body: Body, sec: Sector, u: Unit, part: string): string | null =>
  (campFig(part)!.kind === 'home' && !u.spaceflight!.kit!.folk && !sec.population ? 'araçta yaşayan yolcu kalmadı' : siteIssue(state, st, body, sec, part));

/** Goods, rations and people between a standing craft and the tile it stands on, both ways, no more than there is and than fits. */
function stow(state: GameState, { st, u, body, sec }: Standing, w: Stow & { op: 'stow'; wait?: string }, events: TickEvent[], stop: () => void): void {
  const col = colonyOf(st, body.id);
  if (!col || sec.owner !== st.id) return stop();
  const before = holdKg(u.craft!);
  let left = STOW_T;
  const cargo = { ...u.craft!.cargo };
  let wait: string | undefined;
  // Ashore first: that makes room in the hold.
  let room = clearRoom(st, body, col, sec.index);
  const back: MaterialMap = {};
  for (const [m, t] of pairs(cargo)) {
    const over = t - (w.cargo[m] ?? 0);
    if (over <= 0) continue;
    const go = Math.min(over, left, room);
    if (go < over && room <= go) wait = 'depoda yer yok: yük araçta bekliyor';
    if (!go) continue;
    back[m] = go;
    left -= go;
    room -= go;
    if (t === go) delete cargo[m];
    else cargo[m] = t - go;
  }
  if (pairs(back).length) {
    giveBack(col, tileStore(st, body, col, sec.index), back);
    book(col, 'settle', back);
  }
  const f = colonyFlows(state, st, col);
  const larder = { ...(u.craft!.larder ?? { food: 0, liquid: 0 }) };
  const craft = { ...u.craft!, cargo, larder: { food: Math.max(0, larder.food - w.food), liquid: Math.max(0, larder.liquid - w.liquid) } };
  const kept = { food: larder.food - craft.larder.food, liquid: larder.liquid - craft.larder.liquid };
  ashore(col, craft, { food: f.foodCap, liquidKg: Math.round(f.liquidCap * 1000) });
  if (craft.larder) wait ??= 'kiler dolu: kumanya araçta bekliyor';
  const now = { food: kept.food + (craft.larder?.food ?? 0), liquid: kept.liquid + (craft.larder?.liquid ?? 0) };
  // Then aboard. A colony is never left without a few days for those who stay.
  let missing = false;
  const cap = spaceStats(craft.look).cargoKg;
  const roomKg = () => cap - holdKg({ cargo, larder: now });
  for (const [m, t] of pairs(w.cargo)) {
    const want = t - (cargo[m] ?? 0);
    if (want <= 0) continue;
    const go = Math.max(0, Math.min(want, left, Math.floor(lies(col, sec.index, m)), Math.floor(roomKg() / KG_PER_TONNE)));
    if (go) {
      const got = useAt(col, sec.index, m, go);
      book(col, 'settle', { [m]: got }, -1);
      cargo[m] = (cargo[m] ?? 0) + got;
      left -= got;
    }
    if (go < want) missing = true;
    if (go < want && left > 0) wait ??= 'depoda beklenen yük eksik';
  }
  const spare = { food: Math.max(0, col.food - f.foodUse * 24 * 5), liquid: Math.max(0, Math.floor((solventKg(col) - Math.round(f.liquidUse * 24 * 5 * 1000)) / LIQUID_KG)) };
  for (const [k, kg] of [['food', RATION_KG], ['liquid', LIQUID_KG]] as const) {
    const go = Math.max(0, Math.min(w[k] - now[k], spare[k], Math.floor(roomKg() / kg)));
    if (k === 'food') col.food -= go;
    else moveSolvent(col, -go * kg);
    bookLife('colony', col.bodyId, 'aboard', k === 'food' ? -go * kg : 0, k === 'food' ? 0 : -go * kg);
    now[k] += go;
    if (now[k] < w[k]) missing = true;
    if (now[k] < w[k]) wait ??= 'kiler: kalanlara yetecek kadarı bırakılır';
  }
  // People last, whole, when the rest is done.
  const s = u.spaceflight!;
  const aboard = s.kit!.folk ?? 0;
  let folk = aboard;
  const next: NonNullable<Unit['craft']> = { ...craft, cargo };
  if (now.food || now.liquid) next.larder = now;
  else delete next.larder;
  u.craft = next;
  u.spaceflight = { ...s, dryKg: s.dryKg + holdKg(next) - before };
  if (w.folk < aboard) {
    landFolk(body, sec, col, u);
    folk = 0;
  }
  // What finds no room ashore stays aboard and keeps nobody waiting.
  if (w.folk > folk && !missing) {
    const free = body.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0) - reservedCrew(state, st, col);
    const go = Math.min(w.folk - folk, Math.max(0, free));
    const full = spaceStats(next.look).lifeDays;
    // The cabin is filled up for everybody aboard, for those who were there before as well: to the last day, or as far as the stores go.
    const had = u.spaceflight.life;
    const kit = { ...u.spaceflight.kit!, folk: folk + go };
    const there = mouths(u.spaceflight.kit!) * (had?.days ?? 0);
    const stores = Math.min(col.food, Math.floor((solventKg(col) * 5) / LIQUID_KG));
    const days = Math.max(full * BOARD_SHARE, Math.min(full, Math.floor((stores + there) / Math.max(1, mouths(kit)))));
    const need = Math.max(0, Math.ceil(mouths(kit) * days - there - 1e-6));
    if (go && col.food >= need && solventKg(col) >= cabinLiquidKg(need)) {
      distributePopulation(body, st.id, -go);
      col.food -= need;
      moveSolvent(col, -cabinLiquidKg(need));
      bookLife('colony', col.bodyId, 'aboard', -need * RATION_KG, -cabinLiquidKg(need));
      u.spaceflight = { ...u.spaceflight, dryKg: u.spaceflight.dryKg - lifeKg(u.spaceflight) + aboardKg(kit, days), kit, life: { days, health: Math.min(had?.health ?? 1000, col.health), mass: true } };
      folk += go;
    }
    if (folk < w.folk) wait = go < w.folk - folk && !go ? 'binecek kimse yok' : `yol için ${need} günlük kumanya bekleniyor`;
  }
  const same = pairs(cargo).every(([m, t]) => t === (w.cargo[m] ?? 0)) && pairs(w.cargo).every(([m, t]) => t === (cargo[m] ?? 0));
  if (same && !wait && folk === w.folk && now.food === w.food && now.liquid === w.liquid) {
    stop();
    events.push({ type: 'settle', stateId: st.id, what: 'stowed', body: body.id, sector: sec.index, unitId: u.id });
    return;
  }
  const { wait: _old, ...order } = w;
  u.craft = { ...u.craft, work: { ...order, ...(wait ? { wait } : {}) } };
}
