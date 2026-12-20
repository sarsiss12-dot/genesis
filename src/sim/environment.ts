/**
 * Simple planetary climate and species <-> world compatibility (F2.0-04,
 * GEN-WORLD-01/04, DEC-0021). APPROXIMATIONS, gameplay first (GEN-DESIGN-01):
 *  - star luminosity from radius, L = (R / Rsun)^4 (main-sequence-like),
 *    summed over the central stars; a distant third star is ignored;
 *  - equilibrium temperature T_eq = 278.6 K * L^(1/4) * (1 - A)^(1/4) / sqrt(d / AU);
 *  - surface temperature T = T_eq + greenhouse (negative = haze cooling);
 *  - a sea is liquid only if T lies in a solvent's liquid range.
 * Only sqrt and basic arithmetic are used, so results are identical on every engine.
 */
import type { Body } from './types';
import {
  BIOCHEM_LABEL,
  comfortBand,
  moves,
  speciesEffects,
  SOLVENT_LIQUID_K,
  SOLVENTS,
  SOLVENT_LABEL,
  type Biochem,
  type Solvent,
  type SpeciesDesign,
} from './species';

export const AU_KM_ENV = 1.495978707e8;
const SUN_RADIUS_KM = 696000;

export interface Climate {
  /** Mean surface temperature (K, integer). */
  tempK: number;
  /** Surface pressure (millibar, integer; 0 = airless). */
  pressureMbar: number;
  /** Starlight relative to Earth (permille). */
  fluxPermille: number;
  /** Greenhouse (+) or haze (-) contribution (K). */
  greenhouseK: number;
  /** Liquid filling the seas, or null when the seas are frozen/absent. */
  liquid: Solvent | null;
  /** Biochemistry of native life, or null for a lifeless world. */
  life: Biochem | null;
}

const fourthRoot = (x: number) => Math.sqrt(Math.sqrt(x));

/** Total luminosity (Lsun) of the stars at the system centre. */
export function luminosity(bodies: readonly Body[]): number {
  let l = 0;
  for (const b of bodies) {
    if (b.kind !== 'star' || (b.orbit && b.orbit.radiusKm > 10 * AU_KM_ENV)) continue;
    const r = b.radiusKm / SUN_RADIUS_KM;
    l += r * r * r * r;
  }
  return l;
}

/** Distance (AU) of a body's top-level ancestor from the system centre. */
export function centralDistanceAu(body: Body, bodies: readonly Body[]): number {
  let b: Body | undefined = body;
  for (let i = 0; i < 4 && b?.orbit?.parentId != null; i++) {
    const pid: number = b.orbit.parentId;
    b = bodies.find((x) => x.id === pid);
  }
  return Math.max(0.05, (b?.orbit?.radiusKm ?? AU_KM_ENV) / AU_KM_ENV);
}

export function equilibriumK(lum: number, distAu: number, albedo: number): number {
  return (278.6 * fourthRoot(lum) * fourthRoot(1 - albedo)) / Math.sqrt(distAu);
}

export function albedoOf(body: Pick<Body, 'atmosphereKm'>): number {
  return body.atmosphereKm > 0 ? 0.3 : 0.12;
}

/** Greenhouse range a generated atmosphere may have (K). */
export const GREENHOUSE_MIN = -40;
export const GREENHOUSE_MAX = 150;

/** Which solvent is liquid at temperature t (water first, then the others). */
export function liquidAt(t: number): Solvent | null {
  for (const s of SOLVENTS) {
    const [lo, hi] = SOLVENT_LIQUID_K[s];
    if (t >= lo && t <= hi) return s;
  }
  return null;
}

/** Climate of a body from its physical data; greenhouse defaults to the atmosphere's. */
export function deriveClimate(body: Body, bodies: readonly Body[], over: { greenhouseK?: number; liquid?: Solvent | null; life?: Biochem | null } = {}): Climate | null {
  if (body.kind === 'star') return null;
  const lum = luminosity(bodies);
  const d = centralDistanceAu(body, bodies);
  const teq = equilibriumK(lum, d, albedoOf(body));
  const g = over.greenhouseK ?? (body.atmosphereKm > 0 ? Math.round(body.atmosphereKm * 0.4) : 0);
  const tempK = Math.round(teq + g);
  const hasSea = body.surfaceKind === 'rocky' && body.seaLevelM > -1e8;
  const liquid = over.liquid !== undefined ? over.liquid : hasSea && body.atmosphereKm > 0 ? liquidAt(tempK) : null;
  return {
    tempK,
    pressureMbar: body.surfaceKind === 'gas' ? 0 : Math.round(body.atmosphereKm * 10),
    fluxPermille: Math.round((1000 * lum) / (d * d)),
    greenhouseK: g,
    liquid,
    life: over.life ?? null,
  };
}

/** Surface temperature target for a species' homeworld (K). */
export function targetTempK(d: SpeciesDesign): number {
  const [lo, hi] = comfortBand(d);
  return Math.round(lo + 0.4 * (hi - lo));
}

/** Liquid share of the home surface by habitat. */
export function oceanFractionFor(d: SpeciesDesign): number {
  return { terrestrial: 0.35, aquatic: 0.75, amphibious: 0.5, subterranean: 0.3 }[d.habitat];
}

export type Level = 'yüksek' | 'orta' | 'düşük';
export type Difficulty = 'kolay' | 'orta' | 'zor' | 'çok zor';

export interface Assessment {
  /** 0..100. */
  habitability: number;
  food: Level;
  /** Simple food categories available to the species here. */
  foodSources: string[];
  risks: string[];
  /** Reasons the species cannot live here at all (empty = compatible). */
  blocking: string[];
  difficulty: Difficulty;
}

/** Sectors this species can live and build in. */
export function habitableSector(d: SpeciesDesign, body: Body, elevationM: number): boolean {
  const ocean = elevationM < body.seaLevelM;
  if (d.habitat === 'aquatic') return ocean;
  if (d.habitat === 'amphibious') return true;
  return !ocean;
}

/**
 * How well a species fits a body (GEN-WORLD-01/08). The same rules are used
 * for the player's homeworld summary and for placing AI species.
 */
export function assess(d: SpeciesDesign, body: Body, climate: Climate | null): Assessment {
  const risks: string[] = [];
  const blocking: string[] = [];
  const foodSources: string[] = [];
  if (!climate || body.surfaceKind !== 'rocky') {
    return { habitability: 0, food: 'düşük', foodSources, risks, blocking: ['katı yüzey yok'], difficulty: 'çok zor' };
  }
  const [lo, hi] = comfortBand(d);
  const [liqLo, liqHi] = SOLVENT_LIQUID_K[d.solvent];
  let hab = 100;
  const t = climate.tempK;
  if (t < liqLo || t > liqHi) blocking.push(`sıcaklık ${t} K: ${SOLVENT_LABEL[d.solvent].toLowerCase()} burada sıvı değil (${liqLo}–${liqHi} K)`);
  else if (t < lo) {
    hab -= Math.min(60, 3 * (lo - t));
    risks.push(`soğuk: ${t} K (rahat aralık ${lo}–${hi} K)`);
  } else if (t > hi) {
    hab -= Math.min(60, 3 * (t - hi));
    risks.push(`sıcak: ${t} K (rahat aralık ${lo}–${hi} K)`);
  }
  if (climate.pressureMbar <= 0) blocking.push('atmosfer yok: sıvı çözücü tutunamaz');
  else if (climate.pressureMbar < 300) {
    hab -= 15;
    risks.push(`ince atmosfer (${climate.pressureMbar} mbar)`);
  }
  if (climate.liquid !== d.solvent) blocking.push(climate.liquid ? `denizler ${SOLVENT_LABEL[climate.liquid].toLowerCase()}, tür ${SOLVENT_LABEL[d.solvent].toLowerCase()} ister` : `sıvı ${SOLVENT_LABEL[d.solvent].toLowerCase()} yok`);
  let homeSectors = 0;
  for (const s of body.sectors) if (habitableSector(d, body, s.elevationM)) homeSectors++;
  if (homeSectors < 3) blocking.push(`yaşanabilir sektör çok az (${homeSectors})`);
  else if (homeSectors < body.sectors.length / 6) {
    hab -= 15;
    risks.push(`yaşam alanına uygun sektör az (${homeSectors}/${body.sectors.length})`);
  }
  const m = moves(d);
  if (m.fly && climate.pressureMbar < 300) risks.push('kanatlar bu ince atmosferde işe yaramaz');
  if (body.radiusKm < 2500) {
    hab -= 10;
    risks.push('düşük yerçekimi (küçük gövde)');
  }
  // Food (simple categories, F3-07 does the real food economy).
  const flux = climate.fluxPermille;
  let food: Level;
  if (d.metabolism === 'phototroph') {
    foodSources.push('yıldız ışığı', 'çözünmüş mineraller');
    food = flux >= 400 ? 'yüksek' : flux >= 80 ? 'orta' : 'düşük';
    if (food === 'düşük') risks.push('ışık çok zayıf: fotosentez yetersiz');
  } else if (d.metabolism === 'chemotroph') {
    foodSources.push('jeotermal kaynaklar', 'mineral tuzlar');
    food = body.radiusKm >= 5000 ? 'yüksek' : body.radiusKm >= 2500 ? 'orta' : 'düşük';
    if (food === 'düşük') risks.push('küçük gövde: jeotermal enerji az');
  } else {
    // F2.1-05: a heterotroph eats native life: it must exist and share the species' chemistry.
    if (climate.life === null) blocking.push('yerli yaşam yok: başka canlılarla beslenen tür besin bulamaz');
    else if (climate.life !== d.biochem) blocking.push(`yerli yaşam ${BIOCHEM_LABEL[climate.life].toLowerCase()} tabanlı: ${BIOCHEM_LABEL[d.biochem].toLowerCase()} tabanlı tür onu sindiremez`);
    const diet = d.diet ?? 'omnivore';
    if (diet !== 'carnivore') foodSources.push('yerli bitki örtüsü');
    if (diet !== 'herbivore') foodSources.push('yerli hayvan benzeri yaşam');
    food = flux >= 250 ? 'yüksek' : flux >= 40 ? 'orta' : 'düşük';
    if (food === 'düşük') risks.push('biyosfer zayıf: av ve bitki az');
  }
  if (speciesEffects(d).foodNeed > 1000 && food !== 'yüksek') risks.push('obur tür: besin baskısı');
  if (food === 'orta') hab -= 10;
  if (food === 'düşük') hab -= 25;
  hab = Math.max(0, Math.min(100, hab));
  if (blocking.length) hab = 0;
  const difficulty: Difficulty = blocking.length ? 'çok zor' : hab >= 85 ? 'kolay' : hab >= 65 ? 'orta' : hab >= 40 ? 'zor' : 'çok zor';
  return { habitability: hab, food, foodSources, risks, blocking, difficulty };
}
