/**
 * UZAY-ARAÇ-1.1 A: what a design can really do before anything is built. It is filled at a pad of the state, flown up, planned
 * to a target, set down there and back again with the very functions the orders use (preflight, planUnit, returnOf), and only
 * with what the state knows. Getting there, landing and coming back are three questions with three answers.
 */
import { sectorCenter } from './coords';
import { isSmall } from './approach';
import { aboardKg, hasLife } from './craft';
import { launchElevation } from './yard';
import { landingSite, loadFor, planUnit, returnOf, targets, type Return, softLoad } from './missionOrders';
import { timeAt } from './orbit';
import { craftEnvironment, preflight, probeAtSite } from './probeFlight';
import { climbFit, kitOf, sizesOf, spaceStats, spaceTemplates, type SpaceTemplate, type SpaceTemplateId } from './spaceDesign';
import { availableDeltaV, type Spaceflight } from './spaceflight';
import { parkingKm } from './transfer';
import type { Body, GameState, PoliticalState, VehicleStyle } from './types';
import type { Build } from './vehicles';

export type Leg = { ok: true; leftKg: number; leftKms: number; /** Only a long ellipse, not the low circle asked for. */ wide?: true; /** Comes down on own ground at home. */ lands?: true } | { ok: false; why: string };
export interface Ability {
  /** Up from its own ground into a parking orbit by its own engine. */
  home: Leg;
  /** Of a target (absent: none asked for): its orbit, back from there, its ground, back from there. */
  orbit?: Leg;
  orbitBack?: Leg;
  land?: Leg;
  landBack?: Leg;
  /** ASTEROİT-1: tonnes a miner brings home from a small body and sets down there (0: comes back empty or not at all). */
  loadT?: number;
  /** Hours to that orbit and home again, as flown in the trial. */
  outH?: number;
  /** Hours of it that pass in the parking orbit, waiting for the first burn. */
  waitH?: number;
  backH?: number;
}
type Spec = Pick<Build, 'parts' | 'style' | 'mats' | 'pieces'>;
const legOf = (s: Spaceflight): Leg => ({ ok: true, leftKg: s.fuelKg, leftKms: availableDeltaV(s.dryKg, s.fuelKg, s.kit?.exhaustKms ?? 5) });

/** Flies a full craft of this design from a sector of `from` (none: the first own one). `cargoKg` lies in its hold all the way. */
export function abilityOf(state: GameState, st: PoliticalState, from: Body, d: Spec, target: Body | null, o: { cargoKg?: number; /** Passengers, with their stores for the way. */ folk?: number; sector?: number; /** Tile to land on (absent: the flattest seen). */ site?: number; /** Only the load of a miner is asked for: the landing leg is left out. */ load?: true; /** Other tiles that do as well for a way down through the air. */ also?: readonly number[]; /** It stays there: the way home is not worked out. */ oneWay?: true } = {}): Ability {
  const q = spaceStats(d);
  const kit = { ...kitOf(d), ...(o.folk ? { folk: o.folk } : {}) };
  const sec = from.sectors[o.sector ?? from.sectors.find((x) => x.owner === st.id)?.index ?? 0]!;
  const cargoKg = o.cargoKg ?? 0;
  if (cargoKg > q.cargoKg) return { home: { ok: false, why: `yük bölmesi ${Math.floor(q.cargoKg / 1000)} t alır: daha büyük bölme gerekir` } };
  const s: Spaceflight = {
    ...probeAtSite(from, sectorCenter(sec.index, from.sectors.length), launchElevation(from, sec), timeAt(state.tick)),
    fuelKg: q.tankKg, dryKg: q.dryKg + cargoKg + (hasLife(kit) ? aboardKg(kit, kit.lifeDays) : 0), powerWh: kit.capWh, kit, ...(hasLife(kit) ? { life: { days: kit.lifeDays, health: 1000, mass: true as const } } : {}),
  };
  const up = preflight(s, craftEnvironment(from, s));
  if (!up.ok) return { home: { ok: false, why: climbFit(q, from, cargoKg + aboardKg({ crew: 0, folk: o.folk ?? 0 }, q.lifeDays)).why ?? up.reason } };
  const out: Ability = { home: legOf(up.parked) };
  if (!target || target.id === from.id) return out;
  const unit = { bodyId: from.id, spaceflight: up.parked };
  const altitudeKm = parkingKm(target);
  const back = (r: Return): Leg => {
    return r.ok ? { ok: true, leftKg: 0, leftKms: r.leftKms } : { ok: false, why: r.reason };
  };
  const go = planUnit(state, st, unit, { body: target.id, op: 'orbit', altitudeKm });
  if (!go.ok) return { ...out, orbit: { ok: false, why: go.reason } };
  out.orbit = { ...legOf(go.end.s), ...(go.wide ? { wide: true as const } : {}) };
  out.outH = go.totalS / 3600;
  out.waitH = go.waitS / 3600;
  // Whoever is kept alive aboard has to last the way (settlers and their holds are reckoned by the voyage itself).
  const lasts = hasLife(kit) && !o.oneWay ? kit.lifeDays * 24 : Infinity;
  if (out.outH > lasts) return { ...out, orbit: { ok: false, why: `yol ${Math.ceil(out.outH / 24)} gün, araçtaki yaşam deposu ${kit.lifeDays} gün: daha büyük depo gerekir` } };
  let home: Return = o.oneWay ? { ok: false, reason: 'dönüş hesaplanmadı' } : returnOf(state, st, go.end, from);
  if (home.ok && out.outH + home.hours > lasts) home = { ok: false, reason: `gidiş dönüş ${Math.ceil((out.outH + home.hours) / 24)} gün, araçtaki yaşam deposu ${kit.lifeDays} gün: daha büyük depo gerekir` };
  out.orbitBack = { ...back(home), ...(home.ok && home.lands !== undefined ? { lands: true as const } : {}) };
  if (home.ok) out.backH = home.hours;
  if (kit.drill && isSmall(target)) {
    const r = home;
    // The way down and up again takes some hundred kilograms, and so does a hop when the first tile holds nothing of use.
    out.loadT = r.ok && (r.lands !== undefined || from.atmosphereKm <= 0) ? loadFor({ ...go.end.s, fuelKg: Math.max(0, go.end.s.fuelKg - GROUND_KG) }, r.needKms, Math.min(Math.floor(q.cargoKg / 1000), from.atmosphereKm > 0 ? softLoad(st, go.end.s, go.end.s.dryKg, from) : Infinity)) : 0;
  }
  if (o.load) return out;
  const site = o.site ?? landingSite(st, target);
  if (target.surfaceKind === 'rocky' && site === null) return { ...out, land: { ok: false, why: 'yüzeyi görülmedi: önce bir yörünge sondası haritalamalı' } };
  const down = planUnit(state, st, unit, { body: target.id, op: 'land', altitudeKm, ...(site === null ? {} : { sector: site }), ...(o.also ? { also: o.also } : {}) });
  if (!down.ok) return { ...out, land: { ok: false, why: down.reason } };
  out.land = legOf(down.end.s);
  // Letting go of a small body takes little: the way home is the one from its orbit.
  out.landBack = isSmall(target) || o.oneWay ? out.orbitBack : back(returnOf(state, st, down.end, from));
  return out;
}

/** Propellant (kg) that work on a small body takes: setting down, one hop to another tile, lifting off (flown: 160–230 m/s a time). */
const GROUND_KG = 1100;

export type Job = 'orbit' | 'land' | 'return';
/** Whether a design does a job: the first thing that is missing, or null. Without a target the job is an orbit round home. */
export function lacksFor(a: Ability, job: Job, target: boolean): string | null {
  const legs = !target ? [a.home] : job === 'orbit' ? [a.home, a.orbit] : job === 'land' ? [a.home, a.orbit, a.land] : [a.home, a.orbit, a.orbitBack];
  for (const l of legs) if (!l || !l.ok) return l?.why ?? 'hesaplanamadı';
  return null;
}
/** Bodies an early probe may be meant for: measured ones that turn round the same body as home does, the nearest first. */
export const nearTargets = (state: GameState, st: PoliticalState, from: Body): Body[] =>
  targets(state, st).filter((b) => b.id !== from.id && b.orbit && !isSmall(b) && (b.orbit.parentId === from.id || (from.orbit && b.id === from.orbit.parentId) || (from.orbit && b.orbit.parentId === from.orbit.parentId)))
    .sort((a, b) => Number(b.orbit!.parentId === from.id) - Number(a.orbit!.parentId === from.id) || a.orbit!.radiusKm - b.orbit!.radiusKm || a.id - b.id);

/** Craft made to hold on to small bodies: no use anywhere else. */
export const forStones = (id: SpaceTemplateId): boolean => id === 'sp_scan' || id === 'sp_miner';
/** Craft whose work is on the ground there. */
const LANDERS: ReadonlySet<SpaceTemplateId> = new Set(['sp_land', 'sp_settle', 'sp_outpost', 'sp_supply']);
/** A miner whose tanks bring home this much (t) is not given bigger ones. */
export const LOAD_T = 3;
/** A lander that would set down with less than this left (km/s) is tried with bigger tanks: the way of another day asks for a little more. */
const SPARE_KMS = 0.1;
export interface Offer {
  t: SpaceTemplate;
  size: number;
  ability: Ability;
  /** What keeps a lighter size from being tried here (a technique, a material nobody makes yet); absent: all were. */
  locked?: string;
}
/** Every ready craft with its tanks chosen for the target and what it then does, flown. The offer itself is `best`. */
export function offers(state: GameState, st: PoliticalState, from: Body, style: VehicleStyle, target: Body | null, o: { cargoKg?: number; sector?: number } = {}): Offer[] {
  const jobOf = (id: SpaceTemplateId): Job => (LANDERS.has(id) ? 'land' : id === 'sp_return' || id === 'sp_home' ? 'return' : 'orbit');
  const stone = !!target && isSmall(target);
  return spaceTemplates(state, st, from, style).filter((t) => !t.retired && (!forStones(t.id) || !target || stone)).map((plain) => {
    let hit: Offer | null = null;
    let locked: string | undefined;
    const cargoKg = Math.min(o.cargoKg ?? 0, spaceStats({ ...plain, style }).cargoKg);
    for (let size = 0; size < sizesOf(plain.id, style); size++) {
      const t = spaceTemplates(state, st, from, style, { [plain.id]: size }).find((x) => x.id === plain.id)!;
      // A size that asks for a material nobody makes here yet is none.
      if (hit && t.issues.length > (hit as Offer).t.issues.length) {
        locked ??= t.issues.find((x) => !(hit as Offer).t.issues.includes(x));
        continue;
      }
      const ability = abilityOf(state, st, from, { ...t, style }, target, { ...o, cargoKg });
      // The first that does its job well, else the first that does it at all, else the first that gets up.
      const rank = (a: Ability) => (!a.home.ok ? 0 : lacksFor(a, jobOf(t.id), !!target) ? 1 : (a.orbit?.ok && a.orbit.wide) || (LANDERS.has(t.id) && a.land?.ok && a.land.leftKms < SPARE_KMS) || (a.loadT !== undefined && a.loadT < LOAD_T) ? 2 : 3);
      if (!hit || rank(ability) > rank(hit.ability) || (rank(ability) === rank(hit.ability) && (ability.loadT ?? 0) > (hit.ability.loadT ?? 0))) hit = { t, size, ability };
      if (rank(ability) === 3) break;
    }
    return locked ? { ...hit!, locked } : hit!;
  });
}
/** The cheapest ready craft (work, then material) that does the job and can be built; null: none does. */
export function best(list: readonly Offer[], job: Job, target: boolean, cargoKg = 0): Offer | null {
  const cost = (x: Offer) => spaceStats({ ...x.t, style: styleOfTemplate(x.t) }).work;
  const fit = list.filter((x) => !x.t.issues.length && spaceStats({ ...x.t, style: styleOfTemplate(x.t) }).cargoKg >= cargoKg && !lacksFor(x.ability, job, target));
  return fit.sort((a, b) => cost(a) - cost(b))[0] ?? null;
}
const styleOfTemplate = (t: SpaceTemplate): VehicleStyle => (t.parts.hull?.startsWith('s_') ? 'mechanical' : 'biological');
