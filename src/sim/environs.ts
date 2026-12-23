/**
 * ENDÜSTRİ-2A-2: the resources of the surroundings (DEC-0088).
 *
 * Raw matter comes under one of three regimes:
 *  - `ambient`: thin matter that rock, sediment, air and seas hold everywhere. On the scale of the game it does not run
 *    out, so there is no reserve to store and no number to write down (never Infinity); what limits it is the rate: grade,
 *    workers, power and a ceiling per tile;
 *  - `renewable`: a finite local stock that grows back (native flora: `Sector.flora`, the one ledger the wild harvest
 *    uses too; dissolved salts: `Sector.drawn`). Taking more than grows back lowers the yield;
 *  - `deposit`: the finite ore bodies of sim/geology, worked by mines. Only these follow the world's abundance setting.
 *
 * What a tile offers follows from the body itself: its geological traits (`Body.traits`, the same five the ore bodies were
 * laid out with), climate, air, liquid, native life and the tile's ground. It says nothing about deposits: a good ambient
 * grade is no sign of a vein, and nothing here reads one. The settlers' own base element changes none of it.
 * No rare element is ambient. A tonne of stone and a tonne of silicon are different tonnes: a collector works one
 * source at a time, and a tile's ceiling counts the rock moved for all of them together.
 */
import { floraCap, hash32, isLiquidSector } from './biosphere';
import { wildFloraCap } from './ecology';
import type { GeoProfile } from './ores';
import type { Biochem, Solvent } from './species';
import type { Body, Resource, Sector } from './types';

export type Regime = 'ambient' | 'renewable' | 'deposit';
export const REGIME_LABEL: Record<Regime, string> = { ambient: 'çevresel (tükenmez, düşük verim)', renewable: 'yenilenebilir (yerel stok)', deposit: 'sonlu yatak' };
/** Shape and letter, never colour alone. */
export const REGIME_GLYPH: Record<Regime, string> = { ambient: '∞', renewable: '↻', deposit: '◆' };

export const ENV_IDS = ['stone', 'sand', 'clay', 'rust', 'organic', 'borate', 'air', 'flora', 'brine', 'brineLi'] as const;
export type EnvId = (typeof ENV_IDS)[number];
export type EnvMatter = Resource | 'biomass';
export interface EnvSource {
  id: EnvId;
  res: EnvMatter;
  via: 'ground' | 'air' | 'liquid' | 'life';
  regime: Exclude<Regime, 'deposit'>;
  name: string;
  /** What is really picked up, and what is a game assumption. */
  note: string;
}
export const ENV: Readonly<Record<EnvId, EnvSource>> = {
  stone: { id: 'stone', res: 'silicate', via: 'ground', regime: 'ambient', name: 'Yüzey taşı', note: 'moloz ve çakıl; yapı taşı' },
  sand: { id: 'sand', res: 'silicon', via: 'ground', regime: 'ambient', name: 'Silisli kum', note: 'eleme ve indirgeme ile düşük tenörlü silisyum' },
  clay: { id: 'clay', res: 'aluminum', via: 'ground', regime: 'ambient', name: 'Alüminyumlu kil', note: 'boksitten çok daha pahalı' },
  rust: { id: 'rust', res: 'iron', via: 'ground', regime: 'ambient', name: 'Demirli kum', note: 'manyetik ayırma; düşük tenör' },
  organic: { id: 'organic', res: 'carbon', via: 'ground', regime: 'ambient', name: 'Organik çökel', note: 'yaşam veya soğuk hidrokarbon kimyası olan dünyalarda' },
  borate: { id: 'borate', res: 'boron', via: 'ground', regime: 'ambient', name: 'Borlu tuz kabuğu', note: 'yalnız volkanik ve sulu havzalarda' },
  air: { id: 'air', res: 'carbon', via: 'air', regime: 'ambient', name: 'Havadan karbon', note: 'karbondioksit veya metan ayrıştırma; hava karbonsuzsa yok' },
  flora: { id: 'flora', res: 'biomass', via: 'life', regime: 'renewable', name: 'Yabani biyokütle', note: 'yerli bitki örtüsü; besin hasadıyla aynı stok' },
  brine: { id: 'brine', res: 'magnesium', via: 'liquid', regime: 'renewable', name: 'Tuzdan magnezyum', note: 'denizde çözünmüş tuz; karonun suyu yavaş yenilenir' },
  brineLi: { id: 'brineLi', res: 'lithium', via: 'liquid', regime: 'renewable', name: 'Tuzdan lityum', note: 'yalnız volkanik denizlerde; çok küçük ve çok yavaş yenilenen stok' },
};

// ------------------------------------------------------------------- the air

export const GASES = ['nitrogen', 'co2', 'methane', 'ammonia', 'oxygen', 'water', 'formamide'] as const;
export type Gas = (typeof GASES)[number];
export const GAS_LABEL: Record<Gas, string> = { nitrogen: 'azot', co2: 'karbondioksit', methane: 'metan', ammonia: 'amonyak', oxygen: 'oksijen', water: 'su buharı', formamide: 'formamid buharı' };
/** Vapour of the body's own seas in its air (permille). */
const VAPOUR: Record<Solvent, number> = { water: 12, ammonia: 90, methane: 60, formamide: 8 };
const CARBON_LIFE: ReadonlySet<Biochem> = new Set<Biochem>(['carbon', 'carbonSilicon']);

/**
 * Air of a body (permille of its mass; empty without air). A simple reading of its climate: carbon dioxide follows the
 * greenhouse and freezes out in the cold, methane belongs to cold worlds, free oxygen to lit worlds with carbon life.
 */
export function airOf(body: Pick<Body, 'id' | 'climate' | 'atmosphereKm'>): Partial<Record<Gas, number>> {
  const c = body.climate;
  if (!c || c.pressureMbar <= 0 || body.atmosphereKm <= 0) return {};
  const vary = 750 + (hash32(body.id, 0x41, 7) % 501);
  const out: Partial<Record<Gas, number>> = {};
  const put = (g: Gas, v: number) => {
    const x = Math.floor((v * vary) / 1000);
    if (x > 0) out[g] = (out[g] ?? 0) + x;
  };
  if (c.tempK >= 195) put('co2', (c.liquid ? 25 : 420) + 2 * Math.max(0, c.greenhouseK));
  if (c.tempK < 260) put('methane', c.tempK < 130 ? 40 : 25);
  if (c.liquid) put(c.liquid, VAPOUR[c.liquid]);
  if (c.life && CARBON_LIFE.has(c.life) && c.liquid === 'water' && c.fluxPermille >= 80) put('oxygen', 180);
  out.nitrogen = Math.max(0, 1000 - Object.values(out).reduce((a, v) => a + v, 0));
  return out;
}

// ----------------------------------------------------------- what a tile offers

/** Matter one fully working collector goes through per hour (t); the grade says what is left of it. */
export const COLLECT_T = 20;
/** Collectors whose reach one tile holds: more of them find nothing more. */
export const COLLECT_PER_TILE = 3;
/** Tonnes of raw biomass in one permille of a tile's flora. */
export const FLORA_T = 1;

/**
 * Best grade of carbon from air. Whatever is burnt was already burnt once (carbon dioxide) or lacks its oxygen (methane):
 * at this grade the collectors alone spend more electricity on the carbon of a tonne of fuel than the fuel gives back
 * (processes.FUEL_WORK_KWH), with every technology.
 */
export const AIR_CARBON_MAX = 3;

/** ENDÜSTRİ-2B: dissolved salts one tile's liquid holds (kg), the part that comes back per day (permille), and the technology. */
export const BRINE: Readonly<Partial<Record<EnvId, { cap: number; renew: number; tech: string }>>> = {
  brine: { cap: 300_000, renew: 20, tech: 'A_SOLVENT' },
  brineLi: { cap: 12_000, renew: 10, tech: 'B_RARE' },
};
/** Salts still in the tile's liquid (kg). */
export const brineLeft = (sec: Pick<Sector, 'drawn'>, id: EnvId): number => Math.max(0, (BRINE[id]?.cap ?? 0) - (sec.drawn?.[id] ?? 0));
export function brineDraw(sec: Pick<Sector, 'drawn'>, id: EnvId, kg: number): void {
  const d = { ...sec.drawn, [id]: (sec.drawn?.[id] ?? 0) + kg };
  sec.drawn = Object.fromEntries(ENV_IDS.filter((k) => d[k]).map((k) => [k, d[k]!]));
}
/** One day of renewal. */
export function brineDay(sec: Pick<Sector, 'drawn'>): void {
  if (!sec.drawn) return;
  for (const [id, v] of Object.entries(sec.drawn) as [EnvId, number][]) {
    const left = v - Math.floor((BRINE[id]!.cap * BRINE[id]!.renew) / 1000);
    if (left > 0) sec.drawn[id] = left;
    else delete sec.drawn[id];
  }
  if (!Object.keys(sec.drawn).length) delete sec.drawn;
}
/** Tile on or at the liquid (the shore has its own pans). */
const atSea = (body: Body, sec: Sector): boolean => {
  const n = body.sectors.length;
  return [0, 1, n - 1].some((d) => isLiquidSector(body, body.sectors[(sec.index + d) % n]!));
};

const scaled = (base: number, trait: number, from: number) => (trait < from ? 0 : (base * trait) / 500);
const suit2 = (a: number, b: number) => Math.min(a, b);

/** Tonnes won per thousand tonnes gone through (permille); 0: the source does not exist here. Pure and public. */
export function envGrade(body: Body, sec: Sector, id: EnvId): number {
  const t: GeoProfile | undefined = body.traits;
  if (body.surfaceKind !== 'rocky' || !t) return 0;
  const sea = isLiquidSector(body, sec);
  // A tile differs from its neighbour by up to 30 %; the seabed is worked through its liquid.
  const local = (700 + (hash32(body.id * 4096 + sec.index, ENV_IDS.indexOf(id), 0x45) % 601)) * (sea ? 0.8 : 1);
  const at = (base: number) => Math.floor((base * local) / 1000);
  const c = body.climate;
  switch (id) {
    case 'stone':
      return at(350);
    case 'sand':
      return at(scaled(120, t.rock, 300));
    case 'clay':
      return at(scaled(70, suit2(t.rock, 200 + t.ocean), 300));
    case 'rust':
      return at(scaled(90, t.metal, 280));
    case 'borate':
      return at(scaled(25, suit2(t.volcanic, t.ocean), 420));
    case 'organic':
      // Remains of carbon life, or the tar of a cold methane world; ice bodies hold a little.
      return at(c?.life && CARBON_LIFE.has(c.life) ? (floraCap(body, sec) > 0 ? 60 : 25) : c?.liquid === 'methane' ? 70 : c && !c.liquid && t.ice >= 650 ? 20 : 0);
    case 'air': {
      const a = airOf(body);
      const gas = Math.round((a.co2 ?? 0) * 0.27 + (a.methane ?? 0) * 0.75);
      return gas < 4 ? 0 : Math.min(AIR_CARBON_MAX, Math.floor((4 + gas / 8) * Math.min(1200, c!.pressureMbar) / 1000 / 2));
    }
    case 'brine':
    case 'brineLi': {
      // Salt dissolves in water and in ammonia, not in methane; it has to be washed out of the right rock.
      if ((c?.liquid !== 'water' && c?.liquid !== 'ammonia') || !atSea(body, sec)) return 0;
      const base = id === 'brine' ? scaled(16, suit2(t.rock, t.ocean), 400) : scaled(3, suit2(t.volcanic, t.ocean), 500);
      return Math.floor((at(base) * (sea ? 1.25 : 0.5) * brineLeft(sec, id)) / BRINE[id]!.cap);
    }
    case 'flora': {
      const cap = floraCap(body, sec);
      return cap <= 0 ? 0 : Math.floor((150 * Math.max(0, sec.flora)) / cap);
    }
  }
}
/** Flora (permille of the ground) a tile can still give this hour: never below 60 % of what it can carry. */
export const floraSpare = (body: Body, sec: Sector, fields: number): number => Math.max(0, sec.flora - Math.ceil((wildFloraCap(body, sec, fields) * 6) / 10));

export interface EnvOffer {
  src: EnvSource;
  grade: number;
}
/** Everything the surroundings of a tile offer, best first. */
export function envOffers(body: Body, sec: Sector): EnvOffer[] {
  return ENV_IDS.map((id) => ({ src: ENV[id], grade: envGrade(body, sec, id) }))
    .filter((x) => x.grade > 0)
    .sort((a, b) => b.grade - a.grade);
}
