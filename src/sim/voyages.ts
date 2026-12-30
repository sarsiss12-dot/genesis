/**
 * KOLONİ-1 (KOL-05, DEC-0152): one order for a whole trip that does not come back: settlers with their kit, an outpost, or supplies.
 * Once an hour it looks at where the craft really is and gives the next order the player could give (make what is missing, build,
 * move, pack, load, launch, fly, set up, clear the hold). It has no way of its own: what is refused is written down as the reason
 * it waits, and what is paid is paid by the colony.
 * KOLONİ-1.1 (K11-02, DEC-0154): probes go the same way: into an orbit there to map it, or down to its ground. A trip may be given a craft
 * that stands ready, a probe also one that is already up there, so that nothing is built a second time.
 */
import { CAMP_MOST, campFig, campsOf, kitPart, needOf, type CampSum } from './camps';
import { speciesEffects } from './species';
import { designOf } from './speciesRules';
import { lightOn, WEAR_DAY, WEAR_SERVICE } from './campWork';
import type { Command, Envelope } from './commands';
import { isSmall, parkedAt } from './approach';
import { deriveClimate } from './environment';
import type { TickEvent } from './events';
import { wellsOf } from './gravity';
import { habitatOf, siteLook, kitOfStyle, sites, targetIssue } from './habitat';
import { mouths, type Larder } from './craft';
import { MATERIAL_LABEL } from './economy';
import { cabinLiquidKg, cargoOk, larderKg, LIQUID_KG, solventT } from './hold';
import { colonyFlows, colonyOf, homeColony, reservedCrew } from './life';
import { abilityOf, type Ability } from './missionFit';
import { forecast, groundSeen, landingSite, planFor } from './missionOrders';
import { supplyOf, wantsOf } from './larders';
import { oreNeeds } from './oreSupply';
import { findBody, timeAt } from './orbit';
import { hasTech } from './researchState';
import { kitOf, sizesOf, spaceStats, spaceTemplates, type SpaceTemplate, type SpaceTemplateId } from './spaceDesign';
import { handOf, lies, pairs, placeOn, roomOf } from './stores';
import { surveys, tonnesIn, unsurveyed } from './spaceMining';
import { flightEnvironment, flightStatus, SAFE_SHARE } from './spaceflight';
import { groundIssue, parkingKm } from './transfer';
import { PRODUCTS, type Body, type Colony, type GameState, type Id, type MaterialMap, type PoliticalState, type Unit, type VehicleStyle } from './types';
import { PROCESSES, waysOf } from './processes';
import { biomassStop, latest } from './vehicles';
import { moveTicks, padIssue, propellantOf, shopIssue, spaceSites, type ReadyCraft } from './yard';

export type Job = 'settle' | 'post' | 'supply' | 'orbit' | 'land';
export const JOB_LABEL: Record<Job, string> = { settle: 'Yerleşim', post: 'Maden karakolu', supply: 'İkmal', orbit: 'Yörünge keşfi', land: 'Yüzeye iniş' };
/** Nobody aboard and nothing in the hold: it looks, and stays there. */
export const isProbe = (job: Job): job is 'orbit' | 'land' => job === 'orbit' || job === 'land';
export const VOYAGES_MAX = 4;
const RETRY_H = 6;
/** To another planet the sky changes slowly and the reckoning is long: asked again after an eighth of a long wait, and as often as for a moon in the last month. */
const SLOW_H = 12;
const NEAR_H = 30 * 24;
/** At the longest: the reckoning may name the next window but one while the next is still open. */
const FAR_H = 5 * 24;

export interface VoyageLoad extends Larder {
  folk: number;
  cargo: MaterialMap;
}
export interface Voyage extends VoyageLoad {
  id: Id;
  job: Job;
  from: Id;
  to: Id;
  /** The design it flies, and the craft: its number on the slip, in the yard or as a unit (absent: not begun). */
  bp: Id;
  craft?: Id;
  /** Tile it goes to (absent: the best one known when it gets there). */
  sector?: number;
  /** The way was reckoned with the load aboard: good to start. */
  sure?: true;
  /** It flew; it stands on the ground there and clears its hold. */
  away?: true;
  there?: true;
  note?: string;
  wait?: true;
  retry?: number;
}
export type VoyageCommand = { type: 'voyage' } & (
  | ({ op: 'start'; job: Job; from: Id; to: Id; bp: Id; /** A craft that is there already: ready in the yard, for a probe also in flight. */ craft?: Id; sector?: number; risk: true } & VoyageLoad)
  | { op: 'cancel'; voyage: Id }
);

const int = (v: unknown, hi = Number.MAX_SAFE_INTEGER): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= hi;
const JOBS: readonly unknown[] = ['settle', 'post', 'supply', 'orbit', 'land'];
const loadOk = (c: Record<string, unknown>): boolean => int(c.folk, 1000) && int(c.food, 1e7) && int(c.liquid, 1e7) && cargoOk(c.cargo);
export function voyageShape(c: Record<string, unknown>): string | null {
  if (c.op === 'cancel') return int(c.voyage) ? null : 'voyage.voyage must be an integer';
  return c.op === 'start' && JOBS.includes(c.job) && int(c.from) && int(c.to) && int(c.bp) && (c.craft === undefined || int(c.craft)) && (c.sector === undefined || int(c.sector)) && loadOk(c) ? (c.risk === true ? null : 'dönüşü olmayan yolculuk ayrıca onaylanmalı') : 'unknown voyage order';
}
export function voyageErrors(v: unknown, state: GameState, owner: Id): string[] {
  if (!Array.isArray(v) || !v.length || v.length > VOYAGES_MAX) return ['bad voyages'];
  const seen = new Set<unknown>();
  return v.flatMap((r: Record<string, unknown>) => {
    const flag = (x: unknown) => x === undefined || x === true;
    const good = typeof r === 'object' && r !== null && int(r.id) && r.id < state.nextId && !seen.has(r.id) && JOBS.includes(r.job) && int(r.bp) && [r.from, r.to].every((b) => state.bodies.some((x) => x.id === b))
      && [r.craft, r.sector, r.retry].every((x) => x === undefined || int(x)) && loadOk(r) && [r.sure, r.away, r.there, r.wait].every(flag) && (r.note === undefined || (typeof r.note === 'string' && r.note.length <= 300));
    seen.add(r?.id);
    return good ? [] : [`bad voyage of ${owner}`];
  });
}

/**
 * Whether supplies may go there: it has a settlement, or its settlers are on their way. Between planets a window opens once in a year or
 * so and the way takes months: whoever waits with the first supplies until the settlement stands sends them too late.
 */
export const supplied = (st: PoliticalState, to: Id): boolean => !!colonyOf(st, to) || !!st.voyages?.some((r) => r.to === to && r.job === 'settle');
/** Supplies for settlers who are not there yet may have to wait for them in orbit: speed change (km/s) kept to come down from it. */
const WAIT_KMS = 0.4;
const waitsInOrbit = (st: PoliticalState, to: Body, job: Job): boolean => job === 'supply' && !colonyOf(st, to.id) && to.atmosphereKm > 0;
/** What keeps such a ship at home (null: it can wait in a round orbit; how a way straight down would come out today says nothing). */
function aheadIssue(a: Ability): string | null {
  return a.orbit?.ok && !a.orbit.wide && a.orbit.leftKms >= WAIT_KMS ? null : 'yerleşimciler kurulana dek yörüngede bekleyip inecek itici kalmıyor: daha az yük veya daha büyük araç gerekir';
}
/** Why a craft that is there already cannot be given this trip (null: it can). */
export function craftIssue(state: GameState, st: PoliticalState, from: Id, job: Job, id: Id): string | null {
  const c = colonyOf(st, from)?.yard?.ready.find((x) => x.id === id);
  if (c) {
    if (!c.craft || !c.kit) return 'ilk sonda yalnız ev yörüngesine çıkar: iticisi başka bir gövdeye yetmez';
    return taken(st, id) || c.launch || c.move ? 'araç başka bir emirde' : crewIssue(job, c.craft.look, c.kit.crew);
  }
  const u = state.units.find((x) => x.id === id && x.owner === st.id);
  const s = u?.spaceflight;
  if (!u?.craft || !s?.kit) return 'böyle hazır bir araç yok';
  if (!isProbe(job)) return 'bu iş için araç evde yüklenmeli';
  if (s.impact || (s.kit.living && s.life?.health === 0)) return 'araç kayıp';
  if (taken(st, id) || s.ascentS !== undefined || s.mission || s.plan || s.burn || s.land || s.order) return 'araç başka bir emirde';
  return s.landed ? 'araç yerde duruyor: önce kalkmalı' : crewIssue(job, u.craft.look, s.kit.crew);
}
function crewIssue(job: Job, look: Parameters<typeof kitPart>[0], crew: number): string | null {
  const kind = campFig(kitPart(look) ?? undefined)?.kind ?? null;
  if (kind !== kitJob(job)) return kitJob(job) === 'home' ? 'araçta habitat kiti yok' : kitJob(job) === 'post' ? 'araçta karakol kiti yok' : 'araç bir kit taşıyor';
  return isProbe(job) && crew > 0 ? 'mürettebatlı araç dönüşsüz sonda görevine verilmez' : null;
}
const kitJob = (job: Job): 'home' | 'post' | null => (job === 'settle' ? 'home' : job === 'post' ? 'post' : null);
export function voyageIssue(state: GameState, issuer: Id, cmd: VoyageCommand): string | null {
  const st = state.states.find((x) => x.id === issuer);
  if (!st?.life || !st.vehicles) return 'yerleşim yalnız tür kipinde';
  if (cmd.op === 'cancel') return st.voyages?.some((r) => r.id === cmd.voyage) ? null : 'böyle bir sefer yok';
  if ((st.voyages?.length ?? 0) >= VOYAGES_MAX) return `en çok ${VOYAGES_MAX} sefer`;
  if (!hasTech(st, 'C_ORBIT')) return 'araştırma gerekli: Yörünge prensibi';
  const home = findBody(state, cmd.from);
  const to = findBody(state, cmd.to);
  const col = colonyOf(st, cmd.from);
  if (!home || !col) return 'kalkış yeri: size ait bir koloni gerekli';
  if (!to || to.id === home.id) return 'hedef gövde yok';
  const far = targetIssue(st, to, cmd.job);
  if (far) return far;
  if (cmd.sector !== undefined && !to.sectors[cmd.sector]) return 'hedef karo yok';
  if (cmd.job === 'supply' && !supplied(st, to.id)) return 'orada yerleşiminiz yok: önce kurun';
  if (isProbe(cmd.job)) {
    if (cmd.folk || cmd.food || cmd.liquid || tonnesIn(cmd.cargo)) return 'sonda yolcu ve yük taşımaz';
    if (st.voyages?.some((r) => r.to === to.id && r.job === cmd.job)) return 'bu hedefe aynı iş için bir sonda zaten gidiyor';
  }
  if (cmd.craft !== undefined) {
    const no = craftIssue(state, st, home.id, cmd.job, cmd.craft);
    if (no) return no;
  }
  const own = cmd.craft === undefined ? null : (col.yard?.ready.find((x) => x.id === cmd.craft)?.craft ?? state.units.find((x) => x.id === cmd.craft)?.craft ?? null);
  const bp = own?.look ?? latest(st.vehicles, cmd.bp);
  if (!bp || (!own && latest(st.vehicles, cmd.bp)!.cls !== 'space')) return 'böyle bir uzay aracı tasarımı yok';
  const q = spaceStats(bp);
  const kit = kitPart(bp);
  const want = kitJob(cmd.job);
  if (isProbe(cmd.job)) return kit || kitOf(bp).crew ? 'sonda insansız ve kitsiz olmalı' : null;
  if (want && campFig(kit ?? undefined)?.kind !== want) return want === 'home' ? 'tasarımda habitat kiti yok' : 'tasarımda karakol kiti yok';
  if (want === 'home' && !cmd.folk) return 'yerleşim için yolcu gerekli';
  if (want === 'home') {
    const h = habitatOf(state, st, to, bp.style);
    if (h.fit === 'no' || h.fit === 'unknown') return `${to.name} yerleşime ${h.fit === 'no' ? 'uygun değil' : 'uygun mu bilinmiyor'}: ${h.why[0] ?? h.need[0] ?? ''}`;
  }
  if (cmd.folk > (q.seats ?? 0)) return `araçta ${q.seats ?? 0} yolcu yeri var`;
  if (tonnesIn(cmd.cargo) * 1000 + larderKg(cmd) > q.cargoKg) return `yük bölmesi ${q.cargoKg / 1000} t alır`;
  if (cmd.job === 'supply' && !tonnesIn(cmd.cargo) && !cmd.food && !cmd.liquid && !cmd.folk) return 'ikmal yükü boş';
  return null;
}
export function applyVoyage(state: GameState, issuer: Id, cmd: VoyageCommand): void {
  if (voyageIssue(state, issuer, cmd)) return;
  const st = state.states.find((x) => x.id === issuer)!;
  if (cmd.op === 'start') {
    const { type: _t, op: _o, risk: _r, ...ask } = cmd;
    const up = state.units.some((u) => u.id === ask.craft);
    (st.voyages ??= []).push({ id: state.nextId++, ...ask, cargo: { ...ask.cargo }, ...(up ? { away: true as const } : {}) });
    return;
  }
  const r = st.voyages!.find((x) => x.id === cmd.voyage)!;
  // Still at home: whoever and whatever was to go stays; the craft stands ready for something else.
  const c = colonyOf(st, r.from)?.yard?.ready.find((x) => x.id === r.craft);
  if (c) {
    delete c.pack;
    delete c.launch;
    c.want = {};
  }
  drop(st, r);
}
const drop = (st: PoliticalState, r: Voyage): void => {
  st.voyages = st.voyages!.filter((x) => x !== r);
  if (!st.voyages.length) delete st.voyages;
};

/** Where a craft of this kind sets down there: the tile asked for, own ground for supplies, else the best site. */
export function voyageSite(state: GameState, st: PoliticalState, to: Body, job: Job, style: VehicleStyle, s: Parameters<typeof groundIssue>[0], sector?: number): number | null {
  const ok = (i: number) => groundSeen(st, to, i) && !groundIssue(s, to, i);
  if (sector !== undefined) return ok(sector) ? sector : null;
  if (job === 'land') return flattest(st, to, s);
  const want = kitJob(job);
  if (!want) return to.sectors.filter((q) => q.owner === st.id && ok(q.index)).sort((a, b) => Number(!!b.camp) - Number(!!a.camp) || a.index - b.index)[0]?.index ?? null;
  const col = homeColony(state, st);
  const wants = col ? oreNeeds(st, col, findBody(state, col.bodyId)!).missing : undefined;
  const good = sites(state, st, to, kitOfStyle(style, want), wants).filter((x) => ok(x.sector));
  if (want === 'post') return good[0]?.sector ?? null;
  const nest = nestOf(st, to, job);
  if (nest !== null && good.some((x) => x.sector === nest)) return sunShare(state, to, nest) >= 0.6 || (s.life && s.life.days < 10) ? nest : null;
  // People come down in the morning: the kit is set up and its battery filled before the first night. For ground with ore they wait in orbit.
  const rich = good.filter((x) => x.sign > 0 || x.ores.some((o) => !o.locked));
  const day = (l: typeof good) => l.find((x) => sunShare(state, to, x.sector) >= 0.6)?.sector ?? null;
  return rich.length && !(s.life && s.life.days < 10) ? day(rich) : day(good);
}
/** The flattest ground seen that this craft can stand on. */
function flattest(st: PoliticalState, to: Body, s: Parameters<typeof groundIssue>[0]): number | null {
  const best = landingSite(st, to);
  if (best !== null && !groundIssue(s, to, best)) return best;
  return to.sectors.find((q) => groundSeen(st, to, q.index) && !groundIssue(s, to, q.index))?.index ?? null;
}
/**
 * KOLONİ-1.1: one more habitat goes beside the one that stands: beds, yard and larder lie together there, and the neighbouring tile
 * is in reach of its depot. Null: none stands there, or the tile is full; whoever wants another tile names it.
 */
export function nestOf(st: PoliticalState, to: Body, job: Job): number | null {
  if (job !== 'settle') return null;
  return to.sectors.find((q) => q.owner === st.id && q.camp && q.camp.n < CAMP_MOST && campFig(q.camp.part)?.kind === 'home')?.index ?? null;
}
/** Tiles that do for the reckoning of a way down through air: which of them it will be is settled when the ship is there. */
function airTiles(state: GameState, st: PoliticalState, to: Body, job: Job, style: VehicleStyle, d: Parameters<typeof abilityOf>[3], sector?: number): { also?: number[] } {
  const want = kitJob(job);
  if (!(to.atmosphereKm > 0) || sector !== undefined || job === 'orbit') return {};
  // Before the settlers are there, supplies are reckoned to where they may come down.
  const own = want ? [] : to.sectors.filter((q) => q.owner === st.id).map((q) => q.index);
  const list = job === 'land' ? to.sectors.filter((q) => groundSeen(st, to, q.index)).map((q) => q.index) : want || !own.length ? sites(state, st, to, kitOfStyle(style, want ?? 'home')).map((x) => x.sector) : own;
  // What it stands on there: legs do not float.
  const s = { dryKg: spaceStats({ ...d, style }).dryKg + spaceStats({ ...d, style }).storesKg, fuelKg: 0, kit: kitOf({ ...d, style }) } as Parameters<typeof groundIssue>[0];
  const nest = nestOf(st, to, job);
  const good = list.filter((i) => !groundIssue(s, to, i));
  // Months of way: ground beside a town of others may be theirs by then, so it is only aimed at when there is no other.
  const theirs = new Set((st.sites?.[String(to.id)] ?? []).map((r) => r.sector));
  const n = to.sectors.length;
  const clear = want ? good.filter((i) => !theirs.has((i + 1) % n) && !theirs.has((i + n - 1) % n)) : good;
  const also = (clear.length ? clear : good).sort((a, b) => Number(b === nest) - Number(a === nest));
  return also.length ? { also } : {};
}
/** Share of the next two days of work (less on worlds that turn fast) a tile lies in the light. */
export function sunShare(state: GameState, to: Body, sector: number): number {
  const spin = Math.abs(to.rotationPeriodS ?? 0) / 3600;
  const span = Math.min(40, Math.max(4, spin ? spin * 0.45 : 40));
  let lit = 0;
  for (let k = 0; k < 8; k++) if (lightOn(state, to, sector, state.tick + Math.round((60 * span * (k + 0.5)) / 8)) > 0) lit++;
  return lit / 8;
}

/** A craft leaves the pad this long before its first burn (its tanks are filled then); for a longer wait it stays at home. */
const WINDOW_H = 96;
/** Days aboard: the way and what is left of the wait. */
const roadDays = (a: Pick<Ability, 'outH' | 'waitH'>): number => ((a.outH ?? 0) - Math.max(0, (a.waitH ?? 0) - WINDOW_H)) / 24;
/**
 * Whether it takes off now, and the days its people are aboard then: the window is near, or it is some two weeks off and they live by
 * far long enough to wait for it in orbit. The reckoning of a window sways from hour to hour (another way comes out a little better),
 * so a ship that wants the last days of it alone may never leave.
 */
const ORBIT_WAIT_H = 14 * 24;
export function leaves(a: Pick<Ability, 'outH' | 'waitH'>, lastsDays: number): number | null {
  const wait = a.waitH ?? 0;
  if (wait <= WINDOW_H) return roadDays(a);
  const days = (a.outH ?? 0) / 24;
  return wait <= ORBIT_WAIT_H && days <= 0.8 * lastsDays ? days : null;
}

/** Propellant (share of the tank) a ship to another planet should have left on the ground there by today's reckoning. */
const SPARE_SHARE = 0.04;
/** With less left (km/s) a way to another planet is none: the next hour's window costs a little more, and nobody fetches who is stranded. */
const LEAST_KMS = 0.1;
/** What a trip is ordered with: the ship is built for a window months away, and no two are alike. */
const ORDER_KMS = 0.3;
const thinText = (l: { leftKg: number; leftKms: number }): string => `itici payı çok az: inişte ${Math.round(l.leftKg)} kg (${l.leftKms.toFixed(2)} km/s) kalır; daha az yük veya daha büyük araç gerekir`;
export interface FerryFit {
  t: SpaceTemplate;
  size: number;
  /** Hours on the way, propellant (kg) left after landing. */
  hours: number;
  /** Hours it waits at home until the bodies stand right. */
  waitH: number;
  leftKg: number;
  /** Tile the way down was reckoned to (null: none; its ground has to be seen first, or it stays in orbit). */
  sector: number | null;
}
export const FERRY = { settle: 'sp_settle', post: 'sp_outpost', supply: 'sp_supply', orbit: 'sp_orbit', land: 'sp_land' } as const satisfies Record<Job, SpaceTemplateId>;
/** The ready craft for a trip there: to small bodies only one that can hold on. */
export const ferryOf = (job: Job, to: Body): SpaceTemplateId => (isProbe(job) && isSmall(to) ? 'sp_scan' : FERRY[job]);
/** Hours a crew has electricity on the way there and for a day after (Infinity: it makes what it needs). */
export function powerHours(state: GameState, q: { capWh: number; useW: number; sunW: number; coreW: number }, home: Body, to: Body): number {
  // Round a body half the way lies in its shadow; between the worlds the sun shines all the time, weakest at the farther one.
  const near = to.orbit?.parentId === home.id;
  // The light there follows from its orbit, which was measured.
  const flux = (b: Body) => deriveClimate(b, state.bodies)?.fluxPermille ?? 0;
  const light = near ? 0.5 * flux(home) : 0.95 * Math.min(flux(home), flux(to));
  const lack = q.useW + 10 - q.coreW - (q.sunW * light) / 1000;
  return lack <= 0 ? Infinity : (q.capWh * (1 - SAFE_SHARE)) / lack;
}
/** Life of a trip: the days its cabin and the rations packed for the settlement give, for as many as eat (a grown craft eats too). */
export const lifeDaysOf = (cabin: number, folk: number, l: Larder): number => cabin + (folk ? Math.min(Math.floor(l.food / folk), Math.floor(l.liquid / Math.max(1, Math.ceil(folk / 5)))) : 0);
/** The smallest ready craft that sets this load down there; else why none does. */
export function ferryFor(state: GameState, st: PoliticalState, home: Body, to: Body, job: Job, style: VehicleStyle, load: VoyageLoad, sector?: number, stands = false, plain = false): FerryFit | string {
  if (isProbe(job)) return probeFor(state, st, home, to, job, style, sector);
  const id = FERRY[job];
  const airy = to.atmosphereKm > 0;
  let why = 'uygun araç yok';
  // No two windows are alike: a ship that only just gets there today is passed over for a larger one if there is one. To a moon too: in a
  // natural run a supply ship that came down with 6 kg left found its way on one day in three and once stood on the pad for 200 days.
  const planet = to.orbit?.parentId !== home.id;
  // `stands`: reckoned for a day on which the settlement is there, whatever is there now.
  const ahead = !stands && waitsInOrbit(st, to, job);
  let tight: FerryFit | null = null;
  for (let size = 0; size < sizesOf(id, style); size++) {
    const t = spaceTemplates(state, st, home, style, { [id]: size }).find((x) => x.id === id)!;
    if (!!t.parts.protect !== airy || (plain && t.mats)) continue;
    // The lighter hull asks for research: it is flown all the same, and named only where it would do it.
    const study = t.mats && t.issues.length > 0 && t.issues.every((x) => /araştırma gerekli/.test(x)) ? t.issues[0]! : null;
    if (t.issues.length && !study) {
      why = t.issues[0]!;
      continue;
    }
    const q = spaceStats({ ...t, style });
    const cargoKg = tonnesIn(load.cargo) * 1000 + larderKg(load);
    if (cargoKg > q.cargoKg) {
      why = `yük bölmesi ${q.cargoKg / 1000} t alır`;
      continue;
    }
    // Any seen ground will do for the reckoning of the way; the craft looks for its tile when it is there.
    const air = airTiles(state, st, to, job, style, t, sector);
    const site = sector ?? air.also?.[0] ?? nestOf(st, to, job) ?? landingSite(st, to) ?? undefined;
    if (site === undefined) return 'yüzeyi görülmedi: önce gözlem veya yörünge sondası haritalamalı';
    const a = abilityOf(state, st, home, { ...t, style }, to, { cargoKg, folk: load.folk, site, ...air, oneWay: true });
    // The larger ship has no way at this hour, but will have one soon: the one that only just gets there is no answer to that.
    if (!planet && tight && a.home.ok && !(a.orbit?.ok && (ahead || a.land?.ok))) return `${to.name} için bu yükü rahat taşıyan geminin şu an yolu yok: birkaç saat sonra yeniden deneyin veya yükü azaltın`;
    if (!a.home.ok) why = a.home.why;
    else if (!a.orbit?.ok) why = a.orbit?.why ?? why;
    else if (ahead && aheadIssue(a)) why = aheadIssue(a)!;
    else if (!ahead && !a.land?.ok) why = a.land?.why ?? why;
    else {
      const days = roadDays(a);
      const eat = mouths({ crew: 0, folk: load.folk, living: q.living });
      const lasts = lifeDaysOf(q.lifeDays, eat, load);
      if (eat && days > 0.95 * lasts) return tight ?? `yol ~${Math.ceil(days)} gün, yaşam desteği ${lasts} gün: daha çok kumanya gerekir`;
      const awake = load.folk ? powerHours(state, q, home, to) : Infinity;
      if (awake < 24 * days + 12) {
        why = `yol ~${Math.ceil(days)} gün, araçta elektrik ${Math.floor(awake)} sa yeter: daha çok güneş kanadı veya ısı kaynağı gerekir`;
        continue;
      }
      if (study) {
        if (!tight) return `daha hafif gövde gerekir. ${study}`;
        continue;
      }
      const fit: FerryFit = { t, size, hours: 24 * days, waitH: Math.max(0, (a.waitH ?? 0) - WINDOW_H), leftKg: ahead || !a.land?.ok ? a.orbit.leftKg : a.land.leftKg, sector: site };
      if (planet ? fit.leftKg >= SPARE_SHARE * q.tankKg : ahead || !a.land?.ok || a.land.leftKms >= LEAST_KMS) return fit;
      if (planet && !ahead && a.land?.ok && a.land.leftKms < ORDER_KMS) {
        why = thinText(a.land);
        continue;
      }
      if (!tight || fit.leftKg > tight.leftKg) tight = fit;
    }
  }
  return tight ?? why;
}

/** How a design of this kind would come out as a probe there. */
function probeLook(state: GameState, st: PoliticalState, home: Body, to: Body, job: Job, d: Parameters<typeof abilityOf>[3], sector?: number, from?: number): { a: Ability; site: number | null } {
  const air = airTiles(state, st, to, job, d.style ?? 'mechanical', d, sector);
  const site = job === 'orbit' ? null : (sector ?? air.also?.[0] ?? landingSite(st, to));
  return { site, a: abilityOf(state, st, home, d, to, { ...(from === undefined ? {} : { sector: from }), ...(site === null ? { load: true as const } : { site, ...air }), oneWay: true }) };
}
/** What keeps a probe from its job (null: nothing); ground nobody has seen is looked at from orbit first. */
const probeLacks = (a: Ability, site: number | null): string | null => {
  const bad = (site === null ? [a.home, a.orbit] : [a.home, a.orbit, a.land]).find((l) => !l?.ok);
  return bad ? (bad.ok ? null : bad.why) : a.orbit ? null : 'hesaplanamadı';
};
/** The smallest ready probe that does it; one with next to nothing left only when no larger one does better. */
function probeFor(state: GameState, st: PoliticalState, home: Body, to: Body, job: Job, style: VehicleStyle, sector?: number): FerryFit | string {
  const id = ferryOf(job, to);
  let why = 'uygun sonda yok';
  let tight: FerryFit | null = null;
  for (let size = 0; size < sizesOf(id, style); size++) {
    const t = spaceTemplates(state, st, home, style, { [id]: size }).find((x) => x.id === id)!;
    if (t.issues.length) {
      why = t.issues[0]!;
      continue;
    }
    const { a, site } = probeLook(state, st, home, to, job, { ...t, style }, sector);
    const no = probeLacks(a, site);
    if (no) {
      why = no;
      continue;
    }
    const q = spaceStats({ ...t, style });
    const days = roadDays(a);
    if (q.living && days > 0.95 * q.lifeDays) {
      why = `yol ~${Math.ceil(days)} gün, canlı aracın besini ${q.lifeDays} gün: daha büyük yaşam deposu gerekir`;
      continue;
    }
    const end = site === null ? a.orbit : a.land;
    const fit: FerryFit = { t, size, hours: 24 * days, waitH: Math.max(0, (a.waitH ?? 0) - WINDOW_H), leftKg: end!.ok ? end!.leftKg : 0, sector: site };
    if (end!.ok && !end!.wide && (site === null || end!.leftKms >= 0.1)) return fit;
    tight ??= fit;
  }
  return tight ?? why;
}

export interface Hand {
  id: Id;
  name: string;
  /** Where it is: in the yard of home, or the body it flies at. */
  at: Id;
  up: boolean;
  /** Why it is not to be had for this trip (null: it does it). */
  no: string | null;
  hours?: number;
  waitH?: number;
  leftKg?: number;
}
/**
 * Craft of this state that may be given the trip, each really flown there: what stands ready at home with this load aboard, and for a
 * probe what is already up. Asked for by a tap, never by the clock. Those that can come first, the nearest to its end before others.
 */
export function handsFor(state: GameState, st: PoliticalState, home: Body, to: Body, job: Job, load: VoyageLoad, sector?: number): Hand[] {
  const out: Hand[] = [];
  for (const c of colonyOf(st, home.id)?.yard?.ready ?? []) {
    const h: Hand = { id: c.id, name: c.craft?.name ?? 'İlk sonda', at: home.id, up: false, no: craftIssue(state, st, home.id, job, c.id) };
    // A craft for something else altogether is not worth a line.
    if (h.no && /kit/.test(h.no)) continue;
    if (!h.no) {
      const look = c.craft!.look;
      const q = spaceStats(look);
      const cargoKg = tonnesIn(load.cargo) * 1000 + larderKg(load);
      const probe = isProbe(job);
      const { a, site } = probe ? probeLook(state, st, home, to, job, look as never, sector, c.sector) : loadedLook(state, st, home, to, job, look as never, cargoKg, load.folk, sector, c.sector);
      const eat = mouths({ ...c.kit!, crew: 0, folk: load.folk });
      const days = roadDays(a);
      const ahead = waitsInOrbit(st, to, job);
      h.no = !probe && (cargoKg > q.cargoKg || load.folk > (q.seats ?? 0)) ? `yük bölmesi ${q.cargoKg / 1000} t, ${q.seats ?? 0} yolcu alır`
        : !probe && site === null ? 'yüzeyi görülmedi'
          : ahead ? (a.home.ok ? aheadIssue(a) : a.home.why) : probeLacks(a, site);
      h.no ??= eat && days > 0.95 * lifeDaysOf(c.kit!.lifeDays, eat, load) ? `yol ~${Math.ceil(days)} gün: yaşam deposu yetmez` : null;
      const end = site === null || ahead ? a.orbit : a.land;
      if (!h.no) Object.assign(h, { hours: 24 * days, waitH: Math.max(0, (a.waitH ?? 0) - WINDOW_H), leftKg: end?.ok ? end.leftKg : 0 });
    }
    out.push(h);
  }
  if (isProbe(job)) for (const u of state.units) {
    if (u.owner !== st.id || !u.craft || !u.spaceflight?.kit || u.spaceflight.impact || u.spaceflight.kit.crew || kitPart(u.craft.look) || u.spaceflight.landed) continue;
    const h: Hand = { id: u.id, name: u.craft.name, at: u.bodyId, up: true, no: craftIssue(state, st, home.id, job, u.id) };
    if (!h.no && job === 'orbit' && u.bodyId === to.id) continue;
    if (!h.no) {
      const site = job === 'land' ? (sector ?? flattest(st, to, u.spaceflight)) : null;
      const p = planFor(state, st.id, u.id, { body: to.id, op: site === null ? 'orbit' : 'land', altitudeKm: parkingKm(to), ...(site === null ? {} : { sector: site }) });
      if (p.ok) Object.assign(h, { hours: p.totalS / 3600, waitH: 0, leftKg: p.end.s.fuelKg });
      else h.no = p.reason;
    }
    out.push(h);
  }
  return out.sort((a, b) => Number(!!a.no) - Number(!!b.no) || (a.hours ?? 0) + (a.waitH ?? 0) - (b.hours ?? 0) - (b.waitH ?? 0) || a.id - b.id);
}
/** The same for a craft with a load aboard. */
function loadedLook(state: GameState, st: PoliticalState, home: Body, to: Body, job: Job, look: Parameters<typeof abilityOf>[3], cargoKg: number, folk: number, sector: number | undefined, from: number): { a: Ability; site: number | null } {
  const air = airTiles(state, st, to, job, look.style ?? 'mechanical', look, sector);
  const site = sector ?? air.also?.[0] ?? landingSite(st, to);
  return { site, a: abilityOf(state, st, home, look, to, { cargoKg, folk, ...(site === null ? { load: true as const } : { site }), sector: from, ...air, oneWay: true }) };
}

interface Say {
  give: (cmd: Command, note: string) => void;
  wait: (note: string, hours?: number) => void;
  busy: (note: string) => void;
  end: (what: 'done' | 'lost') => void;
}
/** The orders of this hour, at most one for each voyage; `check` is the common judge of orders. */
export function voyageCommands(state: GameState, check: (env: Envelope) => string | null, events: TickEvent[]): Envelope[] {
  const out: Envelope[] = [];
  for (const st of state.states) {
    for (const r of [...(st.voyages ?? [])]) {
      if ((state.tick + r.id) % 60) continue;
      if (r.retry !== undefined && state.tick < r.retry) continue;
      const put = (note: string, waits: boolean, hours = 0): void => {
        r.note = note.slice(0, 300);
        if (waits) r.wait = true;
        else delete r.wait;
        if (hours) r.retry = state.tick + Math.ceil(hours * 60);
        else delete r.retry;
      };
      const say: Say = {
        give: (cmd, note) => {
          const why = check({ issuer: st.id, cmd });
          if (why === null) out.push({ issuer: st.id, cmd });
          put(why ?? note, why !== null);
        },
        wait: (note, hours) => put(note, true, hours),
        busy: (note) => put(note, false),
        end: (what) => {
          events.push({ type: 'voyage', stateId: st.id, voyage: r.id, what, body: r.to, job: r.job });
          drop(st, r);
        },
      };
      const home = findBody(state, r.from);
      const to = findBody(state, r.to);
      const col = colonyOf(st, r.from);
      if (!home || !to || !st.life || !st.vehicles || (!col && !r.away)) {
        say.end('lost');
        continue;
      }
      if (!r.away) atHome(state, st, home, to, col!, r, say);
      else {
        const u = state.units.find((x) => x.id === r.craft && x.owner === st.id && x.craft && x.spaceflight?.kit);
        if (!u || u.spaceflight!.impact || (u.spaceflight!.kit!.living && u.spaceflight!.life?.health === 0) || (r.job === 'settle' && !r.there && !u.spaceflight!.kit!.folk && !ashore(st, to, u))) say.end('lost');
        else away(state, st, to, u, r, say);
      }
    }
  }
  return out;
}
/** It stands on own ground there: whoever was aboard may already have gone ashore. */
const ashore = (st: PoliticalState, to: Body, u: Unit): boolean => u.bodyId === to.id && !!u.spaceflight!.landed && to.sectors[u.spaceflight!.landed.sector]?.owner === st.id;
/** Whether a craft or an order on the slip already works for somebody. */
const taken = (st: PoliticalState, id: Id): boolean => !!st.runs?.some((x) => x.craft === id) || !!st.voyages?.some((x) => x.craft === id);

function atHome(state: GameState, st: PoliticalState, home: Body, to: Body, col: Colony, r: Voyage, say: Say): void {
  const at = { type: 'space' as const, bodyId: home.id };
  if (r.craft === undefined) {
    const idle = col.yard?.ready.find((c) => c.craft?.bp === r.bp && !c.launch && !c.move && !taken(st, c.id) && kitMatches(c, r));
    const slip = idle ?? col.yard?.orders.find((o) => o.craft?.bp === r.bp && !o.refit && !taken(st, o.id));
    if (slip) r.craft = slip.id;
    else {
      const bp = latest(st.vehicles!, r.bp);
      if (!bp) return say.end('lost');
      const { cost } = spaceStats(bp);
      if (short(state, st, col, cost, home, say)) return;
      const sites = spaceSites(st, home, col, cost, bp.style);
      const site = sites.find((x) => !x.shopIssue);
      if (!site) return say.wait(`aracı yapacak çalışan tesis yok${sites[0]?.shopIssue ? `: ${sites[0].shopIssue}` : ''}`, RETRY_H);
      return say.give({ ...at, op: 'build', sector: site.sector, bp: r.bp }, 'araç yapımı başlıyor');
    }
  }
  const slip = col.yard?.orders.find((o) => o.id === r.craft);
  if (slip) {
    if (slip.wait && short(state, st, col, slip.cost ?? {}, home, say)) return;
    return slip.wait ? say.wait(`araç yapımı: ${slip.wait}`) : say.busy(`araç yapılıyor: %${Math.floor((100 * slip.work) / slip.need)}`);
  }
  const c = col.yard?.ready.find((x) => x.id === r.craft);
  if (!c) {
    // It left the ground since the last hour: from now on it is a unit with a number of its own.
    const u = state.units.find((x) => x.id === r.craft && x.owner === st.id && x.craft);
    if (!u) return say.end('lost');
    r.away = true;
    return say.busy('kalkışta');
  }
  if (c.move) return say.busy('rampaya taşınıyor');
  const cargoKg = tonnesIn(r.cargo) * 1000 + larderKg(r);
  const air = airTiles(state, st, to, r.job, c.craft!.look.style, c.craft!.look as never, r.sector);
  const probe = isProbe(r.job);
  const place = (): number | null => (r.job === 'orbit' ? null : (r.sector ?? air.also?.[0] ?? nestOf(st, to, r.job) ?? landingSite(st, to)));
  const look = (site: number | null) => abilityOf(state, st, home, c.craft!.look as never, to, { cargoKg, folk: r.folk, ...(site === null ? { load: true as const } : { site }), sector: c.sector, ...air, oneWay: true });
  const eat = mouths({ ...c.kit!, crew: 0, folk: r.folk });
  if (c.launch) {
    // Held up on the pad: the way it was meant to take may be gone, and another may be longer than its people live.
    if (c.wait && r.sure && state.tick % 720 < 60) {
      const site = place();
      const a = site === null && !probe ? null : look(site);
      if (a && (!(site === null || waitsInOrbit(st, to, r.job) ? a.orbit : a.land)?.ok || leaves(a, eat ? lifeDaysOf(c.kit!.lifeDays, eat, r) : Infinity) === null)) {
        delete r.sure;
        return say.give({ ...at, op: 'hold', craft: c.id }, 'pencere kaçtı: kalkış geri alındı');
      }
    }
    return c.wait ? say.wait(c.wait) : say.busy('dolum ve kalkış');
  }
  const pad = (i: number) => padIssue(st, home, home.sectors[i]) === null;
  if (!pad(c.sector)) {
    const go = home.sectors.filter((q) => q.owner === st.id && pad(q.index)).map((q) => ({ i: q.index, t: moveTicks(state, st, home, c.sector, q.index) })).filter((x) => x.t !== null).sort((a, b) => a.t! - b.t! || a.i - b.i)[0];
    return go ? say.give({ ...at, op: 'move', craft: c.id, sector: go.i }, 'rampaya taşınıyor') : say.wait('çalışan fırlatma rampası yok', RETRY_H);
  }
  const p = c.pack ?? { folk: 0, food: 0, liquid: 0 };
  if (p.folk !== r.folk || p.food !== r.food || p.liquid !== r.liquid) return say.give({ type: 'settle', op: 'pack', bodyId: home.id, craft: c.id, folk: r.folk, food: r.food, liquid: r.liquid }, 'yolcu ve kumanya ayrılıyor');
  const tank = Math.floor(c.kit!.tankKg / 1000);
  if (JSON.stringify(pairs(c.want ?? c.craft!.cargo)) !== JSON.stringify(pairs(r.cargo)) || c.fill !== tank) return say.give({ ...at, op: 'load', craft: c.id, fuelT: tank, cargo: { ...r.cargo } }, 'yük hazırlanıyor');
  if (short(state, st, col, r.cargo, home, say)) return;
  if (!r.sure) {
    const need = r.folk * (c.kit!.lifeDays ?? 0);
    const f = colonyFlows(state, st, col);
    // Whoever leaves takes nothing from the mouths of those who stay: two days of stock are left, or it is less than a hundredth of it.
    const heavy = (have: number, take: number, use: number) => have - take < 48 * use && take * 100 > have;
    if (r.folk && (heavy(col.food, need + r.food, f.foodUse) || heavy(solventT(col), (cabinLiquidKg(need) + r.liquid * LIQUID_KG) / 1000, f.liquidUse))) return say.wait('kumanya birikiyor: kalanlara iki günlük stok kalmalı', RETRY_H);
    const free = home.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0) - reservedCrew(state, st, col);
    if (r.folk * 4 > free) return say.wait('yolcu için boşta yeterli nüfus yok', RETRY_H);
    const site = place();
    if (site === null && !probe) return say.wait('yüzeyi görülmedi: önce gözlem veya yörünge sondası haritalamalı', RETRY_H);
    if (r.job === 'supply' && !colonyOf(st, to.id)) {
      if (!supplied(st, to.id)) return say.wait('orada yerleşim yok, yolda yerleşimci de yok', RETRY_H);
      if (!st.voyages!.some((x) => x.to === to.id && x.job === 'settle' && x.away)) return say.busy('hazır: yerleşimcilerin kalkışını bekliyor');
    }
    const a = look(site);
    const ahead = waitsInOrbit(st, to, r.job);
    const early = ahead && a.orbit?.ok ? aheadIssue(a) : null;
    if (early) return say.wait(early, RETRY_H);
    const bad = (ahead || site === null ? [a.home, a.orbit] : [a.home, a.orbit, a.land]).find((l) => !l || !l.ok);
    if (bad || (!a.land && !ahead && site !== null)) return say.wait(`yol: ${bad && !bad.ok ? bad.why : 'hesaplanamadı'}`, to.orbit?.parentId === home.id ? RETRY_H : SLOW_H);
    if (!probe && !ahead && to.orbit?.parentId !== home.id && a.land?.ok && a.land.leftKms < LEAST_KMS) return say.wait(`yol: ${thinText(a.land)}`, SLOW_H);
    const lasts = eat ? lifeDaysOf(c.kit!.lifeDays, eat, r) : Infinity;
    const days = leaves(a, lasts);
    if (days === null) return say.wait(`uygun yörünge penceresi bekleniyor: ~${Math.ceil((a.waitH! - WINDOW_H) / 24)} gün${c.fuelKg < tank * 1000 ? `; itici ${Math.floor(c.fuelKg / 1000)}/${tank} t${tankStop(state, st, home, col, c)}` : ''}`, a.waitH! < NEAR_H ? RETRY_H : Math.min(FAR_H, (a.waitH! - WINDOW_H) / 8));
    if (eat && days > 0.95 * lasts) return say.wait(`yol ~${Math.ceil(days)} gün: yaşam desteği yetmiyor`, RETRY_H);
    if (r.folk && powerHours(state, spaceStats(c.craft!.look), home, to) < 24 * days + 12) return say.wait(`yol ~${Math.ceil(days)} gün: araçtaki elektrik yetmiyor`, RETRY_H);
    // Only what stands ready takes off in time: the tank is full and the load aboard before the word is given.
    const fill = c.fuelKg < tank * 1000 ? `itici doluyor: ${Math.floor(c.fuelKg / 1000)}/${tank} t${tankStop(state, st, home, col, c)}` : null;
    // The yard counts the tonnes of the tank; why they do not come is known here.
    if (c.wait || fill) return say.wait(fill && (!c.wait || c.wait.startsWith('itici')) ? fill : c.wait!);
    r.sure = true;
  }
  say.give({ ...at, op: 'launch', craft: c.id }, 'dolum ve kalkış');
}
const kitMatches = (c: ReadyCraft, r: Voyage): boolean => (kitJob(r.job) === null) === (kitPart(c.craft!.look) === null);
/** Why the tank of a ship on the pad does not fill, in brackets (nothing: it does). A window was missed by ships that only said they waited for it. */
function tankStop(state: GameState, st: PoliticalState, home: Body, col: Colony, c: ReadyCraft): string {
  const m = propellantOf(c);
  const store = placeOn(st, home, c.sector);
  if (lies(col, c.sector, m) >= 1) return '';
  const why = (col.stock[m] ?? 0) >= 1 ? (roomOf(st, home, col, store, c.sector) < 1 ? 'rampa karosunun deposunda yer yok: oraya depo kurun veya stok azaltın' : null)
    : m === 'biomass' ? biomassStop(st, home, col, colonyFlows(state, st, col)) : `${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} stoğu bitti`;
  return why ? ` (${why})` : '';
}
/** Orders one missing material to be made; true when something is short. */
function short(state: GameState, st: PoliticalState, col: Colony, bill: MaterialMap, home: Body, say: Say): boolean {
  const miss = pairs(bill).filter(([m, t]) => handOf(col, m) < t);
  if (!miss.length) return false;
  const make = miss.find(([x]) => (PRODUCTS as readonly string[]).includes(x) && waysOf(x).length > 0 && !(col.finals ?? []).some((f) => f.material === x));
  if (make) say.give({ type: 'final', op: 'add', bodyId: home.id, material: make[0], count: Math.ceil(make[1] - handOf(col, make[0])) }, 'eksik malzeme üretime verildi');
  else {
    // A plant with a full store makes nothing, however long the ship waits for it (KOLONİ-1.1: a natural run waited 1.000 days).
    const by = new Set(PROCESSES.filter((p) => miss.some(([x]) => x === p.out)).map((p) => p.facility));
    const plants = home.sectors.filter((q) => q.owner === st.id && [...by].some((f) => q.buildings[f]));
    const full = plants.length > 0 && plants.every((q) => roomOf(st, home, col, placeOn(st, home, q.index), q.index) < 2);
    // Biomass is not ordered: a laboratory grows it out of food, liquid and carbon for the standing stock.
    const stop = miss.some(([x]) => x === 'biomass') ? biomassStop(st, home, col, colonyFlows(state, st, col)) : null;
    say.wait(`malzeme bekleniyor: ${miss.map(([x, v]) => `${Math.ceil(v - handOf(col, x))} t ${MATERIAL_LABEL[x].toLocaleLowerCase('tr')}`).join(', ')}${full ? ' (tesisin deposunda yer yok: depo kurun veya stok azaltın)' : stop ? ` (${stop})` : ''}`);
  }
  return true;
}

function away(state: GameState, st: PoliticalState, to: Body, u: Unit, r: Voyage, say: Say): void {
  const s = u.spaceflight!;
  const orbit = { type: 'orbit' as const, unitId: u.id, atTick: state.tick };
  if (s.ascentS !== undefined) return say.busy('kalkışta');
  // KOLONİ-1.1: round the target it is looked at every hour: a moon nobody knew of is seen only there, and it bends the way in. Before, eight
  // settlers burnt up on a plan nobody looked at again.
  if (s.mission?.goal && !s.burn && !s.land && (s.mission.goal.body === u.bodyId || state.tick % 720 < 60)) {
    const f = forecast(state, st, u, s.mission);
    if (f && f.result?.outcome !== 'done') return say.give({ ...orbit, op: 'cancel' }, 'yol bozuldu: yeniden hesaplanacak');
  }
  if (s.mission) {
    const h = Math.max(0, (s.mission.etaS - timeAt(state.tick)) / 3600);
    return say.busy(`${to.name} yolunda: varış ${h < 1 ? 'bir saatten az' : h < 48 ? `~${Math.round(h)} sa` : `~${Math.round(h / 24)} gün`}`);
  }
  if (s.plan || s.burn || s.land || s.order) return say.busy('manevrada');
  if (s.landed) {
    if (u.bodyId !== to.id) return say.wait('araç başka bir yerde duruyor');
    if (isProbe(r.job)) return say.end('done');
    const w = u.craft!.work;
    if (w?.op === 'found') return w.wait ? say.wait(`kurulum: ${w.wait}`) : say.busy(`kit kuruluyor: %${Math.min(99, Math.floor((100 * w.done) / (campFig(kitPart(u.craft!.look) ?? undefined)?.work ?? 1)))}`);
    const own = to.sectors[s.landed.sector]!.owner === st.id;
    if (!r.there && kitJob(r.job) && kitPart(u.craft!.look)) return say.give({ type: 'settle', op: 'found', unitId: u.id }, 'kit kuruluyor');
    if (!own) return say.wait('araç kendi karonuzda durmuyor');
    r.there = true;
    if (!u.craft!.work && (tonnesIn(u.craft!.cargo) || u.craft!.larder || s.kit!.folk)) return say.give({ type: 'settle', op: 'stow', unitId: u.id, cargo: {}, folk: 0, food: 0, liquid: 0 }, 'boşaltılıyor');
    // Emptied, or only rations the larder has no room for yet: they go ashore as it empties.
    if (!tonnesIn(u.craft!.cargo) && !s.kit!.folk) {
      return say.end('done');
    }
    return w && 'wait' in w && w.wait ? say.wait(w.wait) : say.busy('boşaltılıyor');
  }
  const altitudeKm = parkingKm(to);
  const want0 = kitJob(r.job);
  const probe = isProbe(r.job);
  // Any orbit it keeps will do to look from.
  if (r.job === 'orbit' && u.bodyId === to.id && flightStatus(s, flightEnvironment(to)) === 'orbit') return say.end('done');
  const parked = u.bodyId === to.id && parkedAt(s, wellsOf(state.bodies).by.get(to.id)!, altitudeKm);
  /** Supplies that came before the settlement stands. */
  const ahead = () => !to.sectors.some((q) => q.owner === st.id) && supplied(st, to.id);
  /** Off to the target, unless its people would not live to see it: then it stays where it is and says so. */
  const depart = (): void => {
    let p = planFor(state, st.id, u.id, { body: to.id, op: 'orbit', altitudeKm });
    // KOLONİ-1.1: a long ellipse round another world is no arrival for whoever has to come down there: no propellant is left for it.
    if (p.ok && p.wide && !probe && u.bodyId !== to.id) p = { ok: false, reason: `${to.name} çevresinde yalnız uzun bir elips: inecek itici kalmıyor` };
    if (!p.ok && s.kit?.shield && (want0 || r.job === 'land' || to.sectors.some((q) => q.owner === st.id))) {
      // No propellant for a round orbit there: the air brakes for nothing, on whichever of the good tiles the way comes down.
      const { also } = airTiles(state, st, to, r.job, u.craft!.look.style, u.craft!.look as never, r.sector);
      const list = (also ?? (r.sector === undefined ? [] : [r.sector])).filter((i) => !groundIssue(u.bodyId === to.id ? s : { ...s, fuelKg: 0 }, to, i));
      if (list.length) {
        const q = planFor(state, st.id, u.id, { body: to.id, op: 'land', altitudeKm, sector: list[0]!, also: list });
        if (q.ok) p = q;
      }
    }
    if (!p.ok && !want0 && !probe && u.bodyId === to.id && ahead()) return say.busy('yörüngede yerleşimin kurulmasını bekliyor');
    if (!p.ok) return say.wait(p.reason, RETRY_H);
    const eat = mouths(s.kit!);
    const lasts = eat && s.life ? lifeDaysOf(s.life.days, eat, u.craft!.larder ?? { food: 0, liquid: 0 }) : Infinity;
    const days = p.totalS / 86400;
    if (days < 0.97 * lasts) return say.give({ ...orbit, op: 'mission', nodes: p.nodes, goal: p.goal, risk: true }, `${to.name} yolunda`);
    say.wait(`yol ~${Math.ceil(days)} gün, yaşam desteği ${Math.floor(lasts)} gün: daha kısa bir yol bekleniyor`, RETRY_H);
  };
  if (want0) {
    // First into orbit: from there it reads the ground and waits for the morning.
    if (!parked) {
      return depart();
    }
    const left = r.sector === undefined && surveys(u, to) ? unsurveyed(st, to).length : 0;
    if (left && !(s.life && s.life.days < 10)) return say.busy(`yörüngeden zemini okuyor: ${to.sectors.length - left}/${to.sectors.length} karo`);
    if (r.sector !== undefined && r.job === 'settle' && sunShare(state, to, r.sector) < 0.6 && !(s.life && s.life.days < 5)) return say.busy(`s${r.sector} gecede: yörüngede sabahı bekliyor`);
  }
  if (r.job === 'orbit') return depart();
  const tile = voyageSite(state, st, to, r.job, u.craft!.look.style, s, r.sector);
  if (tile === null) {
    if (parked) {
      // Seen from close by, and no tile takes the kit: the reason, not a morning that never comes.
      const kit = want0 && kitOfStyle(u.craft!.look.style, want0);
      const looks = kit ? to.sectors.map((q) => siteLook(state, st, to, q.index, kit)) : [];
      const no = looks.length && looks.every((x) => x.no) ? looks.find((x) => !/görülmedi/.test(x.no!))?.no : null;
      if (no) return say.wait(`uygun karo yok: ${no}`, RETRY_H);
    }
    if (parked && r.job === 'land' && to.sectors.every((q) => groundSeen(st, to, q.index))) return say.wait('inilebilecek karo yok: zemin bu araca uygun değil', RETRY_H);
    if (parked && !want0 && !probe && !to.sectors.some((q) => q.owner === st.id)) return ahead() ? say.busy('yörüngede yerleşimin kurulmasını bekliyor') : say.wait('yörüngede: orada yerleşim yok, yolda yerleşimci de yok', RETRY_H);
    if (parked) return say.busy(r.sector !== undefined ? 'seçilen karo inişe uygun değil: yörüngede bekliyor' : r.job === 'settle' ? 'uygun karoda sabahı bekliyor' : 'yörüngeden zemin haritalanıyor');
    return depart();
  }
  const p = planFor(state, st.id, u.id, { body: to.id, op: 'land', altitudeKm, sector: tile });
  // Straight down does not always come out over own ground: from an orbit there it does.
  if (!p.ok) return parked ? say.wait(p.reason, RETRY_H) : depart();
  say.give({ ...orbit, op: 'mission', nodes: p.nodes, goal: p.goal, risk: true }, `${to.name} yolunda`);
}
/** Whether a facility could build it at all, for the screen. */
export const anyShop = (st: PoliticalState, home: Body, style: VehicleStyle): boolean => home.sectors.some((q) => q.owner === st.id && shopIssue(st, home, q, style) === null);

/** What a ship of this kind is loaded with unless somebody decides otherwise: settlers with rations for months, a first spare; supplies by what is short. */
/**
 * KOLONİ-1.1: days between two chances to go there (0: any day, a moon of home) and half a way round the star between the two orbits.
 * From the measured orbits alone: good enough for how much to pack, not for a date (lifeline.ts flies those).
 */
export function laneD(home: Body, to: Body): { turn: number; way: number } {
  const [a, b] = [home.orbit, to.orbit];
  if (!a || !b || to.id === home.id || b.parentId === home.id) return { turn: 0, way: 0 };
  // A moon of another world goes with its world.
  if (b.parentId !== a.parentId) return { turn: 365, way: 150 };
  const mean = (a.radiusKm + b.radiusKm) / 2 / a.radiusKm;
  return { turn: Math.min(1100, 1 / Math.max(1e-9, Math.abs(1 / a.periodS - 1 / b.periodS)) / 86_400), way: (a.periodS * mean * Math.sqrt(mean)) / 2 / 86_400 };
}
/** Parts (t) that keep one kit running for so many days. */
export const partsFor = (days: number): number => Math.ceil((days * WEAR_DAY) / WEAR_SERVICE);
/** Days a grown supply ship may be late on a long way: so much of its own food goes along (what it does not need is left with them). */
const LATE_D = 30;
/** Days a supply trip should last: until the one after it, and a month. */
export const coverDays = (home: Body, to: Body): number => Math.max(180, Math.ceil(laneD(home, to).turn) + 30);
/** A hold with so much to live on, at most what a supply ship of this kind takes. */
export function roomyLoad(want: Larder, style: VehicleStyle): VoyageLoad {
  const hold = style === 'biological' ? 10_000 : 12_000;
  const food = Math.max(100, Math.min(Math.ceil(want.food / 50) * 50, Math.floor(hold / 400) * 100));
  return { folk: 0, food, liquid: Math.max(50, Math.min(Math.ceil(want.liquid / 50) * 50, Math.floor(hold / 1200) * 100)), cargo: {} };
}
export function usualLoad(state: GameState, st: PoliticalState, to: Body, job: Job, style: VehicleStyle, holdKg: number, from?: Body, waitD = 0): VoyageLoad {
  if (isProbe(job)) return { folk: 0, food: 0, liquid: 0, cargo: {} };
  const spare = style === 'biological' ? 'biomass' : 'components';
  if (job === 'post') return { folk: 0, food: 0, liquid: 0, cargo: { [spare]: 1 } };
  if (job === 'settle') {
    // Its cabin holds 200 days: to a moon of home most of that comes ashore; to another world it is half eaten on the way.
    const moon = to.kind === 'moon' && to.orbit?.parentId != null && !!colonyOf(st, to.orbit.parentId);
    return moon ? { folk: 8, food: 200, liquid: 100, cargo: { [spare]: 3 } } : { folk: 8, food: 800, liquid: 200, cargo: { [spare]: 1 } };
  }
  const col = colonyOf(st, to.id);
  if (!col) {
    // For settlers still on their way: what eight of them use up until the ship after this one beside what their kit wins back, and a spare part.
    const f = campFig(kitOfStyle(style, 'home'))!;
    const e = speciesEffects(designOf(state, st.id));
    const [food, liquid] = needOf({ beds: 8, garden: f.garden, loop: f.loop } as CampSum, 8, e.foodNeed, e.liquidNeed);
    const days = from ? coverDays(from, to) : 180;
    return { ...roomyLoad({ food: (days * food) / 1000, liquid: (days * liquid) / 1000 }, style), cargo: { [spare]: from && laneD(from, to).turn ? partsFor(days) : 1 } };
  }
  const s = supplyOf(state, st, to, col);
  const lane = from ? laneD(from, to) : { turn: 0, way: 0 };
  // Where a ship comes once a year the larders alone do not bridge the time: the rest stays aboard what brought it.
  // Beds that stand empty fill up by births before then, and a kit wears on: two parts, as to a moon, did not last (a natural run died of that).
  // A ship ordered months ahead stands on the pad until its window: they eat then too (`waitD`).
  const span = lane.turn && from ? coverDays(from, to) + lane.way + waitD : 0;
  const camps = campsOf(to, st.id);
  const grow = s.people > 0 ? Math.max(1, (camps?.beds ?? 0) / s.people) : 1;
  const last = (day: number) => day * grow * span;
  // To a moon a ship goes when it is worth a hundred; once a year the last fifty that are short go along.
  const gap = (room: number, have: number) => Math.max(0, span ? Math.ceil((room - have) / 50) * 50 : Math.floor((room - have) / 100) * 100);
  let left = holdKg;
  const cargo: MaterialMap = {};
  // Life first, at most half the hold; then goods; then the rest of the rations.
  const food = Math.min(gap(Math.max(s.room.food, last(s.food.day)), col.food + s.aboard.food), Math.floor(left / 400) * 100);
  const liquid = Math.min(gap(Math.max(s.room.liquid, last(s.liquid.day / LIQUID_KG)), Math.ceil(s.liquid.have / LIQUID_KG)), Math.floor(left / 1200) * 100);
  left -= larderKg({ food, liquid });
  const wants = wantsOf(to, col, st.id);
  const parts = span ? partsFor(span) * (camps?.n ?? 0) - handOf(col, spare) : 0;
  if (parts > (wants[spare] ?? 0)) wants[spare] = parts;
  for (const [m, t] of pairs(wants)) {
    const n = Math.min(t, Math.floor(left / 1000));
    if (n > 0 && Object.keys(cargo).length < 4) {
      cargo[m] = n;
      left -= 1000 * n;
    }
  }
  // A way that has to be reckoned anew under way may take a month more, and a grown ship out of its own stores eats what it brings.
  const own = span && style === 'biological' && (food || liquid || tonnesIn(cargo)) ? mouths({ crew: 0, living: true }) * LATE_D : 0;
  if (own && left >= larderKg({ food: own, liquid: Math.ceil(own / 5) })) return { folk: 0, food: food + own, liquid: liquid + Math.ceil(own / 5), cargo };
  return { folk: 0, food, liquid, cargo };
}
/** Lighter loads to try when the usual one does not get there, the last with nothing but the people or the machine. */
export function lighter(load: VoyageLoad): VoyageLoad[] {
  const some = load.folk ? { ...load, food: Math.min(load.food, 400), liquid: Math.min(load.liquid, 100), cargo: {} } : null;
  const none = { ...load, food: 0, liquid: 0, cargo: {} };
  // The part its kit is kept up with goes along as long as it can: without it the kit stands still within a year.
  const spare = pairs(load.cargo)[0]?.[0];
  return load.folk ? [load, ...(spare ? [{ ...some!, cargo: { [spare]: 1 } }] : []), some!, none] : [load, ...(tonnesIn(load.cargo) > 1 || load.food ? [part(load, 0.75), part(load, 0.5), part(load, 0.3)] : [])];
}
const part = (l: VoyageLoad, x: number): VoyageLoad => ({ folk: l.folk, food: Math.floor(l.food * x), liquid: Math.floor(l.liquid * x), cargo: Object.fromEntries(pairs(l.cargo).map(([m, t]) => [m, Math.floor(t * x)] as const).filter(([, t]) => t > 0)) });
/** The usual trip there, lighter if need be: what the screen and an AI start from. */
export function usualTrip(state: GameState, st: PoliticalState, home: Body, to: Body, job: Job, style: VehicleStyle, sector?: number): { fit: FerryFit; load: VoyageLoad } | string {
  if (isProbe(job)) {
    const fit = probeFor(state, st, home, to, job, style, sector);
    return typeof fit === 'string' ? fit : { fit, load: usualLoad(state, st, to, job, style, 0) };
  }
  const look = (waitD: number): { fit: FerryFit; load: VoyageLoad } | string => {
    let why = '';
    const loads = lighter(usualLoad(state, st, to, job, style, job === 'supply' ? (style === 'biological' ? 10_000 : 12_000) : 5000, home, waitD));
    // To a moon of home the next ship goes tomorrow: less in an ordinary hull comes before a full hold in a dear one.
    for (const plain of to.orbit?.parentId === home.id ? [true, false] : [false]) for (const load of loads) {
      const fit = ferryFor(state, st, home, to, job, style, load, sector, false, plain);
      if (typeof fit !== 'string') return { fit, load };
      why ||= fit;
    }
    return why;
  };
  const first = look(0);
  // How long it waits for its window is known only now: with that it is packed once more.
  if (typeof first === 'string' || job !== 'supply' || !laneD(home, to).turn || first.fit.waitH < 5 * 24 || !colonyOf(st, to.id)) return first;
  const packed = look(first.fit.waitH / 24);
  return typeof packed === 'string' ? first : packed;
}
