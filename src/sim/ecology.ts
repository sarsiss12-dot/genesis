/**
 * Native ecology and local weather (F3.0-04/05/06, DEC-0027).
 *
 * Biomes are derived from a sector's physical data (climate, liquid depth,
 * height, neighbours) and its soil state; they hold no extra state. Flora
 * (permille cover) is limited by the biome cap and the soil; fauna (permille
 * of its own cap) lives on the flora. Soil (permille, 1000 = intact) degrades
 * when cover is stripped and recovers slowly: desertification is real and
 * persistent. Native ecology always keeps its own chemistry (climate.life):
 * colonists never repaint it.
 *
 * Weather is a pure function of the body, sector and tick: a regional pattern
 * that changes every WEATHER_PERIOD_TICKS (6 h) from a hash of the body id,
 * region and period, plus a day/night temperature swing from the analytic
 * rotation and orbit. It needs no RNG stream and no stored state, so the
 * simulation stays deterministic and the save format does not grow. Airless
 * worlds have no clouds or precipitation; precipitation is the planet's own
 * liquid, never assumed to be water.
 *
 * All coefficients are game assumptions (speculative biochemistry), kept in
 * the central tables below with their rationale, pending playtests.
 */
import { floraCap, hash32, isLiquidSector } from './biosphere';
import { cosTurns, wrapTurns } from './dmath';
import { orbitAngleAt, rotationAt } from './orbit';
import { sectorCenter } from './coords';
import { timeAt } from './orbit';
import { SOLVENT_LABEL, type Biochem, type Habitat } from './species';
import type { Body, Sector } from './types';

// ---------------------------------------------------------------------------
// Central balance tables (F3.0-05). Each layer is independent: the native
// ecology uses the world's own chemistry (climate.life); the colonist species
// uses its own biochemistry and habitat. No value multiplies another layer's
// value of the same kind, so effects do not stack.

export interface NativeEcoProfile {
  /** Flora regrowth speed, permille of the reference. */
  regrowth: number;
  /** Food per unit of harvested cover, permille. */
  yield: number;
  /** Soil damage from stripped cover, permille. */
  fragility: number;
  /** Sensitivity of regrowth to weather, permille. */
  weather: number;
  /** Fauna capacity relative to flora cover, permille. */
  faunaShare: number;
  why: string;
}

export const NATIVE_ECO: Readonly<Record<Biochem, NativeEcoProfile>> = {
  carbon: { regrowth: 1300, yield: 1000, fragility: 1400, weather: 1200, faunaShare: 550, why: 'üretken, hızlı yenilenen biyokütle; aşırı kullanım ve hava baskısına duyarlı' },
  silicon: { regrowth: 600, yield: 900, fragility: 600, weather: 700, faunaShare: 400, why: 'sert mineral doku: yavaş yenilenir, bozulmaya dayanıklı' },
  carbonSilicon: { regrowth: 1000, yield: 900, fragility: 900, weather: 800, faunaShare: 500, why: 'melez doku: orta yenilenme, havaya uyumlu; besin değeri düşük' },
  boron: { regrowth: 900, yield: 1250, fragility: 1200, weather: 1400, faunaShare: 450, why: 'lifli biyokütle: uygun koşulda verimli, koşullara hassas' },
};

export interface SpeciesEcoProfile {
  /** Population growth speed, permille. */
  growth: number;
  /** Health lost under shortage and exposure, permille. */
  stress: number;
  /** Maintenance labour, permille. */
  upkeep: number;
  /** Cultivation yield, permille (boron: only inside its comfort band, see cultivationPermille). */
  cultivation: number;
  why: string;
}

export const SPECIES_ECO: Readonly<Record<Biochem, SpeciesEcoProfile>> = {
  carbon: { growth: 1150, stress: 1100, upkeep: 1000, cultivation: 1000, why: 'hızlı üreme ve toparlanma; kıtlık ve ısı stresine duyarlı' },
  silicon: { growth: 700, stress: 700, upkeep: 900, cultivation: 950, why: 'dayanıklı doku ve uzun ömür; yavaş üreme' },
  carbonSilicon: { growth: 1000, stress: 900, upkeep: 1250, cultivation: 1100, why: 'esnek üretim; iki kimyanın bakımı pahalı' },
  boron: { growth: 900, stress: 1100, upkeep: 1000, cultivation: 1200, why: 'uygun koşulda verimli tarım; koşul dışında verim düşer' },
};

export interface HabitatEcoProfile {
  /** Wild harvest in liquid sectors, permille. */
  liquidHarvest: number;
  /** Wild harvest on land, permille. */
  landHarvest: number;
  /** Fraction of outdoor work exposed to weather, permille. */
  exposure: number;
  why: string;
}

export const HABITAT_ECO: Readonly<Record<Habitat, HabitatEcoProfile>> = {
  terrestrial: { liquidHarvest: 0, landHarvest: 1000, exposure: 1000, why: 'karada tam erişim; sıvı kaynaklara uzanamaz' },
  aquatic: { liquidHarvest: 1250, landHarvest: 0, exposure: 500, why: 'korunaklı sualtı hasadı; kuru karada iş ve keşif yok' },
  amphibious: { liquidHarvest: 900, landHarvest: 900, exposure: 800, why: 'iki ortamda da çalışır; hiçbirinde uzman değil' },
  subterranean: { liquidHarvest: 0, landHarvest: 850, exposure: 0, why: 'havadan ve iklim stresinden korunur; yüzey hasadı zayıf' },
};

// ---------------------------------------------------------------------------
// Biomes (F3.0-04).

export const BIOMES = ['barren', 'arid', 'cover', 'dense', 'highland', 'coast', 'shallow', 'deep'] as const;
export type Biome = (typeof BIOMES)[number];
export const BIOME_LABEL: Record<Biome, string> = {
  barren: 'Çorak',
  arid: 'Kurak / çölleşmiş',
  cover: 'Örtülü düzlük',
  dense: 'Yoğun orman / koloni',
  highland: 'Yüksek zemin',
  coast: 'Kıyı',
  shallow: 'Sığ sıvı',
  deep: 'Derin sıvı',
};

export const SHALLOW_MAX_DEPTH_M = 1500;
export const HIGHLAND_MIN_M = 3000;
/** Soil below this (permille) turns a vegetated sector arid (desertified). */
export const ARID_SOIL = 400;

function neighbourLiquid(body: Body, sec: Sector): boolean {
  const n = body.sectors.length;
  return isLiquidSector(body, body.sectors[(sec.index + 1) % n]!) || isLiquidSector(body, body.sectors[(sec.index - 1 + n) % n]!);
}

export function biomeOf(body: Body, sec: Sector): Biome {
  const cap = floraCap(body, sec);
  if (cap === 0) return 'barren';
  if (isLiquidSector(body, sec)) return body.seaLevelM - sec.elevationM <= SHALLOW_MAX_DEPTH_M ? 'shallow' : 'deep';
  if (sec.soil < ARID_SOIL) return 'arid';
  if (sec.elevationM - body.seaLevelM >= HIGHLAND_MIN_M) return 'highland';
  if (neighbourLiquid(body, sec) && sec.elevationM - body.seaLevelM < 400) return 'coast';
  if (cap >= 850 && (body.climate?.fluxPermille ?? 0) >= 150) return 'dense';
  return 'cover';
}

/** Flora cap after soil damage (permille cover). */
export function floraCapEff(body: Body, sec: Sector): number {
  return Math.floor((floraCap(body, sec) * sec.soil) / 1000);
}

/** Wild flora cap left after cultivated fields take part of the ground (heterotroph farms). */
export function wildFloraCap(body: Body, sec: Sector, fields: number): number {
  return Math.floor((floraCapEff(body, sec) * (1000 - Math.min(600, fields * 40))) / 1000);
}

/** Fauna capacity (permille) of a sector: what its flora can feed. Liquid sectors carry more. */
export function faunaCap(body: Body, sec: Sector): number {
  const life = body.climate?.life;
  if (!life) return 0;
  const share = isLiquidSector(body, sec) ? 700 : NATIVE_ECO[life].faunaShare;
  return Math.floor((floraCapEff(body, sec) * share) / 1000);
}

/** Initial fauna (no RNG): the cap with a small deterministic per-sector variation. */
export function initialFauna(body: Body, sec: Sector): number {
  const cap = faunaCap(body, sec);
  return cap === 0 ? 0 : Math.floor((cap * (800 + (hash32(body.id, sec.index, 4) % 201))) / 1000);
}

// ---------------------------------------------------------------------------
// Weather (F3.0-06).

export const WEATHER_PERIOD_TICKS = 360;
/** Sectors sharing one weather pattern (a front). */
export const WEATHER_REGION = 4;

export const WEATHER_KINDS = ['none', 'clear', 'cloud', 'rain', 'storm', 'fog', 'dust'] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];

export interface Weather {
  kind: WeatherKind;
  /** Local temperature now (K): climate mean, height, day/night and weather. */
  tempK: number;
  /** Starlight reaching the ground, permille. */
  light: number;
  /** Flora regrowth modifier, permille (before the native sensitivity). */
  regrowth: number;
  /** Outdoor work modifier, permille (before the species' exposure). */
  work: number;
  /** Daylight now, -1000 (midnight) .. 1000 (noon). */
  sun: number;
  label: string;
}

const KIND_EFFECT: Record<WeatherKind, { light: number; regrowth: number; work: number }> = {
  none: { light: 1000, regrowth: 1000, work: 1000 },
  clear: { light: 1000, regrowth: 1000, work: 1000 },
  cloud: { light: 850, regrowth: 1000, work: 1000 },
  rain: { light: 700, regrowth: 1250, work: 950 },
  storm: { light: 500, regrowth: 1100, work: 800 },
  fog: { light: 800, regrowth: 1000, work: 950 },
  dust: { light: 750, regrowth: 800, work: 900 },
};

/** Day/night temperature amplitude (K): large on airless or thin-air worlds, small under thick air. */
export function dayNightAmplitudeK(body: Body): number {
  const p = body.climate?.pressureMbar ?? 0;
  if (p <= 0 || body.atmosphereKm <= 0) return 80;
  return Math.max(2, Math.min(60, Math.round(12000 / (p + 200))));
}

/** Weather pattern of a region in a period (no temperature). */
export function weatherKind(body: Body, sector: number, tick: number): WeatherKind {
  const c = body.climate;
  if (!c || body.surfaceKind !== 'rocky') return 'none';
  if (c.pressureMbar <= 0 || body.atmosphereKm <= 0) return 'none';
  const period = Math.floor(tick / WEATHER_PERIOD_TICKS);
  const region = Math.floor(sector / WEATHER_REGION);
  const r = hash32(body.id * 977 + region, period, 7) % 1000;
  const sec = body.sectors[sector]!;
  const wetSite = isLiquidSector(body, sec) || neighbourLiquid(body, sec);
  if (c.liquid) {
    // A liquid cycle: rain and storms of the planet's own liquid, fog near it.
    if (r < 60) return 'storm';
    if (r < (wetSite ? 330 : 220)) return 'rain';
    if (r < (wetSite ? 450 : 280)) return 'fog';
    if (r < 520) return 'cloud';
    return 'clear';
  }
  // Dry or frozen world: no precipitation; wind-blown dust on thin air.
  if (r < (c.pressureMbar < 300 ? 200 : 100)) return 'dust';
  if (r < 260) return 'cloud';
  return 'clear';
}

/** Daylight at a sector now (-1000..1000) from the analytic rotation and orbit; sunlight from the system centre. */
export function sunlight(body: Body, sector: number, tick: number): number {
  const t = timeAt(tick);
  // Direction to the system centre: opposite the (top-level) orbit angle; moons use their planet's orbit.
  const orbiting = body.orbit && body.orbit.parentId !== null ? null : body;
  const ang = orbiting ? orbitAngleAt(orbiting, t) : 0;
  const sunDir = wrapTurns(ang + 0.5);
  const local = wrapTurns(sectorCenter(sector, body.sectors.length) + rotationAt(body, t));
  return Math.round(cosTurns(local - sunDir) * 1000);
}

export function weatherAt(body: Body, sector: number, tick: number): Weather {
  const c = body.climate;
  const kind = weatherKind(body, sector, tick);
  const e = KIND_EFFECT[kind];
  if (!c || body.surfaceKind !== 'rocky') return { kind: 'none', tempK: c?.tempK ?? 0, light: 1000, regrowth: 1000, work: 1000, sun: 0, label: 'yüzey yok' };
  const sec = body.sectors[sector]!;
  const sun = sunlight(body, sector, tick);
  const amp = dayNightAmplitudeK(body);
  const height = Math.max(0, sec.elevationM - body.seaLevelM);
  const lapse = c.pressureMbar > 0 ? Math.floor((height * 65) / 10000) : 0;
  const cover = kind === 'cloud' || kind === 'rain' || kind === 'storm' || kind === 'fog' ? 2 : 1;
  const tempK = c.tempK - lapse + Math.round((sun * amp) / (1000 * cover));
  const liquid = c.liquid ? SOLVENT_LABEL[c.liquid].toLowerCase() : null;
  const label = {
    none: 'atmosfer yok: hava olayı yok',
    clear: 'açık',
    cloud: 'bulutlu',
    rain: `${liquid ?? 'sıvı'} yağışı`,
    storm: `${liquid ?? 'sıvı'} fırtınası`,
    fog: `${liquid ?? 'sıvı'} sisi`,
    dust: 'toz rüzgârı',
  }[kind];
  return { kind, tempK, light: e.light, regrowth: e.regrowth, work: e.work, sun, label };
}
