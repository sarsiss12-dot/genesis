/**
 * UZAY-ARAÇ-1 B: what a spacecraft made of modules can do (DEC-0130). Everything is worked out from the parts, their
 * material classes and the quality of the materials, the same for the screen, the host and the AI. A craft that has been
 * built carries its answer (`CraftKit`) with it, so later rules or revisions never change it in flight.
 */
import { matOf, MATS, MAT_SLOTS, NOMINAL } from './designCore';
import { mainPiece, putPart } from './pieces';
import { bodyGm } from './physics';
import { availableDeltaV, SAFE_SHARE, type CraftKit } from './spaceflight';
import { designIssues, designStats, PART, type Build, type PartDef } from './vehicles';
import type { SpaceFig } from './spaceParts';
import type { Body, DesignPiece, GameState, Material, MaterialMap, PoliticalState, Quality4, VehicleMats, VehicleParts, VehicleStyle } from './types';

/** Launch weight of the frame a machine's own class is rated for grows with its strength; bounded. */
const G0 = 9.80665;
export interface SpaceStats {
  dryKg: number;
  tankKg: number;
  /** What it burns, and the speed change of a full tank without and with a full hold (km/s). */
  burns: Material | null;
  dvKms: number;
  dvLoadedKms: number;
  exhaustKms: number;
  liftN: number;
  thrustN: number;
  cargoKg: number;
  ratedKg: number;
  capWh: number;
  useW: number;
  sunW: number;
  coreW: number;
  crew: number;
  lifeDays: number;
  legsKg: number;
  floats: boolean;
  chuteM2: number;
  shield: boolean;
  maxG: number;
  areaM2: number;
  living: boolean;
  /** Dry material (t) and worker-hours; the propellant is filled in at the pad. */
  cost: MaterialMap;
  work: number;
}
type Spec = Pick<Build, 'parts' | 'style' | 'mats' | 'pieces'>;
/** Every module of a design with the class it is made of. */
function modules(d: Spec): { p: PartDef; sp: SpaceFig; mat: Material | null }[] {
  const style: VehicleStyle = d.style ?? 'mechanical';
  const out: { p: PartDef; sp: SpaceFig; mat: Material | null }[] = [];
  const add = (id: string | undefined, mats: VehicleMats | undefined) => {
    const p = PART.get(id ?? '');
    if (!p?.sp) return;
    const own = MATS[p.style].own;
    out.push({ p, sp: p.sp, mat: (MAT_SLOTS as readonly string[]).includes(p.slot) && p.cost[own] ? matOf(style, mats, p.slot) : null });
  };
  for (const id of Object.values(d.parts)) add(id, d.mats);
  for (const x of d.pieces ?? []) {
    const slot = PART.get(x.part)?.slot;
    add(x.part, x.mat && slot ? { [slot]: x.mat } : undefined);
  }
  return out;
}

export function spaceStats(d: Spec, q: Quality4 = NOMINAL): SpaceStats {
  const list = modules(d);
  const style: VehicleStyle = d.style ?? 'mechanical';
  const s: SpaceStats = {
    dryKg: 0, tankKg: 0, burns: null, dvKms: 0, dvLoadedKms: 0, exhaustKms: 0, liftN: 0, thrustN: 0, cargoKg: 0, ratedKg: 0, capWh: 0, useW: 2, sunW: 0, coreW: 0,
    crew: 0, lifeDays: 0, legsKg: 0, floats: false, chuteM2: 0, shield: false, maxG: 0, areaM2: 0, living: style === 'biological', cost: {}, work: 0,
  };
  let strength = 1000;
  for (const { p, sp, mat } of list) {
    const def = mat ? MATS[p.style].classes[mat] : undefined;
    s.dryKg += sp.kg * (def ? def.mass / 1000 : 1);
    s.tankKg += sp.propKg ?? 0;
    s.cargoKg += sp.cargoKg ?? 0;
    s.capWh += sp.wh ?? 0;
    s.useW += sp.useW ?? 0;
    s.sunW += sp.sunW ?? 0;
    s.coreW += sp.coreW ?? 0;
    s.crew += sp.crew ?? 0;
    s.lifeDays = Math.max(s.lifeDays, sp.days ?? 0);
    if (sp.legsKg) s.legsKg += sp.legsKg;
    if (sp.floats) s.floats = true;
    s.chuteM2 += sp.chuteM2 ?? 0;
    if (sp.shield) s.shield = true;
    if (p.slot === 'hull') {
      s.ratedKg = sp.ratedKg!;
      s.maxG = sp.maxG!;
      s.areaM2 = sp.areaM2!;
      if (def) strength = def.strength;
    }
    if (sp.exhaustKms) {
      s.burns = sp.burns!;
      s.exhaustKms = sp.exhaustKms;
      s.liftN = sp.liftN!;
      s.thrustN = sp.thrustN!;
    }
  }
  // Quality: weight, strength of the frame, loss of what conducts.
  s.dryKg = Math.round((s.dryKg * q[0]) / 1000);
  const firm = Math.max(0.7, Math.min(1.8, (strength * q[1]) / 1e6));
  s.ratedKg = Math.round(s.ratedKg * Math.sqrt(firm));
  s.maxG = Math.round(s.maxG * firm);
  s.sunW = Math.round((s.sunW * 1000) / Math.max(500, q[3]));
  // Organs that keep a grown craft alive draw their own little share; nobody aboard means nobody fed but the craft.
  if (s.living) s.useW += 4;
  s.dvKms = availableDeltaV(s.dryKg, s.tankKg, s.exhaustKms);
  s.dvLoadedKms = availableDeltaV(s.dryKg + s.cargoKg, s.tankKg, s.exhaustKms);
  const bill = designStats(d);
  s.cost = bill.cost;
  s.work = bill.work;
  return s;
}
export function kitOf(d: Spec, q?: Quality4): CraftKit {
  const s = spaceStats(d, q);
  return {
    thrustN: s.thrustN, exhaustKms: s.exhaustKms, liftN: s.liftN, tankKg: s.tankKg, capWh: s.capWh, houseW: s.useW, activeW: s.useW + 280, sunW: s.sunW, coreW: s.coreW,
    areaM2: s.areaM2, chuteM2: s.chuteM2, legsKg: s.legsKg, maxG: s.maxG, crew: s.crew, lifeDays: s.lifeDays,
    ...(s.shield ? { shield: true as const } : {}), ...(s.floats ? { floats: true as const } : {}), ...(s.living ? { living: true as const } : {}), ...(s.liftN > 0 && s.legsKg > 0 ? { relaunch: true as const } : {}),
  };
}

/** What is wrong with a set of modules as a spacecraft, whatever is researched. */
export function spaceFlaws(d: Spec): { at: 'hull' | 'drive' | 'power' | 'tank' | 'sensor' | 'life' | 'protect'; text: string }[] {
  const out: ReturnType<typeof spaceFlaws> = [];
  const { parts } = d;
  if (!parts.sensor) out.push({ at: 'sensor', text: 'Algılayıcı yuvası boş: kumanda ve radyo olmadan araç emir almaz' });
  if (!parts.hull || !parts.drive || !parts.tank) return out;
  const s = spaceStats(d);
  const start = s.dryKg + s.tankKg + s.cargoKg;
  if (!s.tankKg) out.push({ at: 'tank', text: 'itici deposu yok: motor yakacak bir şey bulamaz' });
  if (start > s.ratedKg) out.push({ at: 'hull', text: `gövde ${t(s.ratedKg)} t kalkış ağırlığına dayanır, tasarım ${t(start)} t: basınçlı gövde, daha sağlam sınıf veya daha küçük depo seçin` });
  if (d.style === 'biological' && !parts.life) out.push({ at: 'life', text: 'canlı araç besin döngüsü ister' });
  if (s.crew && !modules(d).some((m) => m.sp.sealed)) out.push({ at: 'life', text: 'mürettebat için basınçlı gövde gerekir' });
  if (d.pieces?.some((x) => PART.get(x.part)?.sp?.wh !== undefined) && !parts.power) out.push({ at: 'power', text: 'önce güç yuvasını doldurun' });
  return out;
}
const t = (kg: number): string => (kg / 1000).toLocaleString('tr', { maximumFractionDigits: kg < 20_000 ? 1 : 0 });

export interface PlanetFit {
  /** Speed change up to a parking orbit of this body (km/s, with the usual losses). */
  needKms: number;
  /** Thrust over weight at the start. */
  lift: number;
  ok: boolean;
  why: string | null;
}
/** Whether a full craft gets from the ground of a body into a parking orbit on its own engine. An estimate; the pad flies it through. */
export function climbFit(s: Pick<SpaceStats, 'dryKg' | 'tankKg' | 'liftN' | 'exhaustKms'>, body: Body, cargoKg = 0): PlanetFit {
  const gm = bodyGm(body);
  const g = (1000 * gm) / (body.radiusKm * body.radiusKm);
  const r = body.radiusKm + Math.max(20, body.atmosphereKm) + 100;
  const needKms = Math.sqrt(gm / r) * 1.06 + (body.atmosphereKm > 0 ? 1.1 : 0.15) * Math.sqrt(g / G0);
  const m0 = s.dryKg + s.tankKg + cargoKg;
  const lift = s.liftN / (m0 * g);
  const dv = availableDeltaV(s.dryKg + cargoKg, s.tankKg, s.exhaustKms);
  const why = lift <= 1.3 ? (s.liftN ? `kalkış itkisi az (ağırlığının ${lift.toFixed(1)} katı, 1,3 gerekir)` : 'motoru yerden kalkamaz: kapsül rampası veya elektromanyetik fırlatıcı gerekir') : dv < needKms ? `yörüngeye ${needKms.toFixed(1)} km/s gerekir, ${dv.toFixed(1)} var` : null;
  return { needKms, lift, ok: why === null, why };
}

// ---------------------------------------------------------------- templates

export const SPACE_TEMPLATES = ['sp_probe', 'sp_cargo', 'sp_lander', 'sp_capsule'] as const;
export type SpaceTemplateId = (typeof SPACE_TEMPLATES)[number];
export interface SpaceTemplate {
  id: SpaceTemplateId;
  parts: VehicleParts;
  pieces?: DesignPiece[];
  why: string;
  issues: string[];
  score: number;
  unfit: string | null;
}
const FAMILY = {
  mechanical: { frame: 's_frame', tough: 's_tough', kick: 's_kick', sealed: 's_sealed', small: 's_engine', big: ['s_engine_l', 's_engine'], sun: ['s_solar', 's_cells'], cell: 's_cells', tankS: 's_tank_s', tankL: 's_tank_l', bay: 's_bay', eye: 's_eye', chute: 's_chute', legs: 's_legs', shield: ['s_shield', 's_plate'], cabin: 's_cabin', life: undefined },
  biological: { frame: 'o_shell', tough: 'o_spore', kick: 'o_siphon', sealed: 'o_womb', small: 'o_jet', big: ['o_jet_l', 'o_jet'], sun: ['o_leaf', 'o_fat'], cell: 'o_fat', tankS: 'o_sac_s', tankL: 'o_sac_l', bay: 'o_pouch', eye: 'o_eyes', chute: 'o_veil', legs: 'o_limbs', shield: ['o_char'], cabin: 'o_nest', life: 'o_gut' },
} as const;
/** The ready spacecraft of a people: a probe, a carrier, a crewed lander. Parts it cannot make yet fall back to plainer ones. */
export function spaceTemplates(state: GameState, st: PoliticalState, body: Body | null | undefined, style: VehicleStyle): SpaceTemplate[] {
  const f = FAMILY[style];
  const known = (ids: readonly string[]) => ids.find((id) => !PART.get(id)!.tech || st.research?.done.includes(PART.get(id)!.tech!)) ?? ids[ids.length - 1]!;
  const sun = known(f.sun);
  const life = f.life ? { life: f.life } : {};
  const make = (id: SpaceTemplateId, why: string, parts: VehicleParts, extra: string[]): SpaceTemplate => {
    let pieces: DesignPiece[] = [];
    for (const part of extra) pieces = putPart({ parts, style, pieces }, part) ?? pieces;
    const d = { parts, style, ...(pieces.length ? { pieces } : {}) };
    const fit = body ? climbFit(spaceStats(d), body) : null;
    return { id, parts, ...(pieces.length ? { pieces } : {}), why, issues: designIssues(state, st, 'space', style, parts, undefined, undefined, pieces.length ? pieces : undefined), score: 1000, unfit: fit?.why ?? null };
  };
  const air = (body?.atmosphereKm ?? 0) > 0;
  return [
    make('sp_probe', 'ayaklı insansız sonda: kendi yıldızından enerji alır, bir uyduya gidip inecek itkisi kalır', { hull: f.frame, drive: f.small, power: sun, tank: f.tankL, sensor: f.eye, ...life }, [f.legs]),
    make('sp_cargo', 'yük bölmeli aktarma aracı: boş çıkar veya yükle yakın yörüngeye taşır', { hull: f.sealed, drive: known(f.big), power: sun, tank: f.tankL, sensor: f.eye, ...life }, [f.legs, f.tankL, f.bay]),
    make('sp_lander', `iki kişilik iniş aracı: kabin, ayaklar${air ? ', ısı kalkanı ve paraşüt' : ''}`, { hull: f.sealed, drive: known(f.big), power: sun, tank: f.tankL, sensor: f.eye, protect: known(f.shield), life: f.cabin }, [f.legs, f.tankL, f.chute, sun]),
    make('sp_capsule', 'küçük kapsül: yerden kendisi kalkamaz, kapsül rampası, mancınık veya elektromanyetik fırlatıcı atar; motoru yalnız yörüngeyi tamamlar', { hull: f.tough, drive: f.kick, power: sun, tank: f.tankS, sensor: f.eye, ...life }, []),
  ];
}
/** Whether the main power module makes electricity by itself. */
export const makesPower = (s: Pick<SpaceStats, 'sunW' | 'coreW'>): boolean => s.sunW > 0 || s.coreW > 0;
/** Days the battery alone lasts, asleep at the end. */
export const batteryDays = (s: Pick<SpaceStats, 'capWh' | 'useW'>): number => (s.capWh * (1 - SAFE_SHARE)) / s.useW / 24 + (3 * s.capWh * SAFE_SHARE) / s.useW / 24;
export const mainMount = mainPiece;
