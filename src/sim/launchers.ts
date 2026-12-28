/**
 * UZAY-ARAÇ-1 C: four ways off the ground, one contract (DEC-0132). The pad gives nothing but a place to stand on: the craft
 * climbs on its own engine. The other three throw it: they save propellant and ask for a craft that stands the pull, and all
 * of them need an engine aboard that closes the orbit, or the load comes down again. Nothing here places a craft in orbit:
 * a throw is a starting speed, the way after it is flown by the same integrator through the same air.
 *
 * Figures are game figures in real units (km/s, km, kg, kWh), tuned by bench/uzay1; they are no plans of any device.
 */
import { hash32 } from './biosphere';
import { isOcean } from './coords';
import { cosTurns, sinTurns } from './dmath';
import { FIT, fittedUnits } from './fits';
import { craftEnvironment, preflight, type AscentResult } from './probeFlight';
import { hasTech } from './researchState';
import { KG_PER_TONNE, type CraftKit, type FlightEnvironment, type Spaceflight } from './spaceflight';
import { TECH } from './research';
import type { Body, BuildingType, FitId, Material, PoliticalState, Sector } from './types';

export const METHODS = ['pad', 'ramp', 'rail', 'cata'] as const;
export type LaunchMethod = (typeof METHODS)[number];
export interface LauncherDef {
  id: LaunchMethod;
  name: string;
  /** Equipment that makes it, and the plant it is built onto (pad: the plant itself). */
  fit: FitId | null;
  host: BuildingType;
  /** Greatest exit speed (km/s) and length of the way the craft is pushed along (km). */
  kms: number;
  trackKm: number;
  /** Heaviest craft it takes, tanks filled (kg). */
  maxKg: number;
  /** Motion got out of the energy put in (permille); energy of a tonne of what it burns (kWh), or null: electricity alone. */
  gain: number;
  feed: { m: Material; kwhPerT: number } | null;
  /** Electricity it draws while it is made ready (kW), and hours until it can throw again. */
  kw: number;
  restH: number;
  /** How far a throw misses its speed (permille, either way). */
  spread: number;
  /** Stands on a liquid too. */
  floats: boolean;
  what: string;
}
export const LAUNCHER: Readonly<Record<LaunchMethod, LauncherDef>> = {
  pad: { id: 'pad', name: 'Fırlatma rampası', fit: null, host: 'launchpad', kms: 0, trackKm: 0, maxKg: 2_000_000, gain: 1000, feed: null, kw: 100, restH: 0, spread: 0, floats: true, what: 'araç kendi motoruyla kalkar: en az tesis, en çok itici; ağır ve mürettebatlı araçlar için' },
  ramp: { id: 'ramp', name: 'Kapsül rampası', fit: 'capsuleRamp', host: 'workshop', kms: 2.8, trackKm: 4.5, maxKg: 14_000, gain: 250, feed: { m: 'fuel', kwhPerT: 11_000 }, kw: 60, restH: 12, spread: 10, floats: true, what: 'basınçlı gazla iter: ucuz tesis, küçük ve darbeye dayanıklı insansız yük; yörüngeyi aracın kendi motoru tamamlar' },
  rail: { id: 'rail', name: 'Elektromanyetik fırlatıcı', fit: 'massDriver', host: 'launchpad', kms: 4.5, trackKm: 30, maxKg: 60_000, gain: 700, feed: null, kw: 900, restH: 4, spread: 2, floats: false, what: 'uzun manyetik ray: pahalı tesis ve güçlü şebeke, az itici, daha büyük yük; düşük yerçekiminde ve ince havada en iyisi' },
  cata: { id: 'cata', name: 'Tendon mancınığı', fit: 'tendonCatapult', host: 'biolab', kms: 2, trackKm: 2, maxKg: 12_000, gain: 200, feed: { m: 'biomass', kwhPerT: 4_700 }, kw: 10, restH: 60, spread: 30, floats: true, what: 'büyütülmüş canlı tendon: neredeyse metalsiz, biyokütleyle gerilir; hafif spor kapsülü, seyrek ve az isabetli atış' },
};
export const isMethod = (v: unknown): v is LaunchMethod => (METHODS as readonly unknown[]).includes(v);

/** Whether a sector holds a working launcher of a kind. */
export const hasLauncher = (sec: Sector, m: LaunchMethod): boolean => (LAUNCHER[m].fit ? fittedUnits(sec, LAUNCHER[m].host, LAUNCHER[m].fit!) > 0 : !!sec.buildings.launchpad);
/** Why nothing can start from a sector with this launcher now (null: it can). */
export function launcherIssue(st: PoliticalState, body: Body, sec: Sector | undefined, m: LaunchMethod): string | null {
  const d = LAUNCHER[m];
  const tech = d.fit ? FIT.get(d.fit)!.tech : 'C_LAUNCH';
  if (!hasTech(st, tech)) return `araştırma gerekli: ${m === 'pad' ? 'Basit fırlatma' : TECH.get(tech)!.name}`;
  if (!sec || body.surfaceKind !== 'rocky' || sec.owner !== st.id) return 'size ait bir sektör gerekli';
  const name = d.name.toLocaleLowerCase('tr');
  if (!hasLauncher(sec, m)) return `bu sektörde ${name} yok`;
  if (!d.floats && isOcean(body, sec)) return `${name} ${d.trackKm} km sağlam zemin ister: sıvı üstünde kurulmaz`;
  if (sec.damage > 250) return `${name} hasarlı: onarım gerekli`;
  return null;
}

/** Air this dense and faster than this burns a craft without a shield or a hull made for it. */
const HOT_KMS = 2.2;
const HOT_AIR = 0.1;
const TOUGH = 500;
/** Under this share of its speed a launcher is of no use: the craft is too soft for it. */
const SOFT_SHARE = 0.35;

/** Pull on the way out (m/s²) at an exit speed. */
export const pullOf = (d: LauncherDef, kms: number): number => (kms * kms * 500) / d.trackKm;
/** Fastest throw the craft stands (km/s). */
export const throwKms = (d: LauncherDef, maxG: number): number => Math.min(d.kms, Math.sqrt((d.trackKm * maxG) / 500));
/** The same through the air of a body: a craft that would burn is thrown more slowly. */
const airKms = (d: LauncherDef, kit: CraftKit, env: FlightEnvironment): number => {
  const kms = throwKms(d, kit.maxG);
  return !kit.shield && kit.maxG < TOUGH && (env.drag?.densityAt(0) ?? 0) > HOT_AIR ? Math.min(kms, HOT_KMS) : kms;
};
/** Energy for one throw (kWh), and what is burnt for it (t). */
export const shotKwh = (d: LauncherDef, kg: number, kms: number): number => Math.ceil((((kg * kms * kms * 500_000) / 3.6e6) * 1000) / d.gain);
export const feedT = (d: LauncherDef, kg: number, kms: number): number => (d.feed ? Math.max(1, Math.ceil(shotKwh(d, kg, kms) / d.feed.kwhPerT)) : 0);

export interface Shot {
  kms: number;
  /** Elevation of the track (turns above the horizon). */
  up: number;
  kwh: number;
  feed: number;
}
/** What speaks against a craft on this launcher before anything is flown; null: nothing. */
export function shotFlaw(d: LauncherDef, craft: Spaceflight): string | null {
  const kit = craft.kit;
  const kg = craft.dryKg + craft.fuelKg;
  if (!kit) return 'ilk sonda yalnız rampadan kalkar: kapsül gövdeli bir tasarım gerekir';
  if (kg > d.maxKg) return `en çok ${d.maxKg / KG_PER_TONNE} t atar, araç ${(kg / KG_PER_TONNE).toFixed(1)} t: itici veya yükü azaltın`;
  const kms = throwKms(d, kit.maxG);
  if (kms < d.kms * SOFT_SHARE) return `${kit.crew ? 'mürettebat ve ' : ''}gövde ${Math.round(kit.maxG)} m/s² ivmeye dayanır, bu fırlatıcı ${Math.round(pullOf(d, d.kms))} m/s² uygular: darbeye dayanıklı kapsül gerekir`;
  return null;
}
const UPS = [1 / 18, 1 / 12, 1 / 9, 1 / 7.2, 1 / 6, 1 / 5] as const;
const SPEEDS = [1, 0.8] as const;
/** Faster than this share of the orbital speed at the ground a throw only flies too far. */
const ENOUGH = 1.15;
/** The craft as it leaves the track: the speed of the turning ground and that of the throw, along the turn of the body. */
export function thrown(stand: Spaceflight, body: Pick<Body, 'spin'>, kms: number, up: number): Spaceflight {
  const { x, y } = stand.position;
  const r = Math.sqrt(x * x + y * y);
  const side = kms * cosTurns(up) * (body.spin < 0 ? -1 : 1);
  const rise = kms * sinTurns(up);
  return { ...stand, velocity: { x: stand.velocity.x + (x * rise - y * side) / r, y: stand.velocity.y + (y * rise + x * side) / r }, shot: true };
}
/** Tries the launcher at a few speeds and slopes by really flying each, and keeps the one that leaves most propellant. */
export function aim(d: LauncherDef, body: Body, stand: Spaceflight): { ok: true; shot: Shot; result: Extract<AscentResult, { ok: true }> } | { ok: false; reason: string } {
  const env = craftEnvironment(body, stand);
  const flaw = shotFlaw(d, stand);
  if (flaw) return { ok: false, reason: flaw };
  const top = Math.min(airKms(d, stand.kit!, env), ENOUGH * Math.sqrt(env.gm / env.surfaceKm));
  const kg = stand.dryKg + stand.fuelKg;
  let best: { shot: Shot; result: Extract<AscentResult, { ok: true }> } | null = null;
  for (const share of SPEEDS) {
    const kms = top * share;
    for (const up of UPS) {
      // The worst throw counts: too slow by what it may miss.
      const result = preflight(thrown(stand, body, kms * (1 - d.spread / 1000), up), env);
      if (result.ok && (!best || result.parked.fuelKg > best.result.parked.fuelKg + 1)) best = { shot: { kms, up, kwh: shotKwh(d, kg, kms), feed: feedT(d, kg, kms) }, result };
    }
    // A slower throw is only looked at when the fast one overshoots (small bodies).
    if (best) break;
  }
  return best ? { ok: true, ...best } : { ok: false, reason: stand.fuelKg < 1 ? 'yörüngeyi tamamlayacak itici yok: araç geri düşer' : 'aracın kendi motoru yörüngeyi tamamlayamıyor: geri düşer (daha çok itici, daha hafif gövde veya daha güçlü fırlatıcı gerekir)' };
}
/** The speed a throw really gets: within the spread, settled by the craft's own number. */
export const realKms = (d: LauncherDef, shot: Shot, seed: number): number => shot.kms * (1 + ((hash32(seed, 7919, 5) % 2001) / 1000 - 1) * (d.spread / 1000));
