/**
 * BİLİM-1 (DEC-0117): equipment. A technology never improves what already stands: it opens a real part that is built into
 * a plant by a work order (materials, crew, time) and does its work only there. One module can carry several of them; each
 * once. What an equipment gives is a property of the plant it stands in, read here and nowhere else.
 *
 * Three reaches:
 *  - 'plant': the fitted units of a module (a mine with deep drill heads digs faster, its neighbour does not);
 *  - 'colony': machines the crews of the whole colony use (a machine park serves RIG_ORDERS building sites at once);
 *  - 'state': gear handed out to the teams of the state (`research.gear`, settled once an hour).
 */
import { hasTech } from './researchState';
import { UNDERGROUND_BUILDINGS } from './constants';
import type { BuildingType, FitId, GameState, Id, MacroModule, MaterialMap, PoliticalState, Sector } from './types';
import { FIT_IDS } from './types';

export type FitUse = 'mine' | 'collect' | 'refine' | 'solar' | 'battery' | 'storage' | 'farm' | 'wild' | 'pump' | 'landBuild' | 'seaBuild' | 'survey' | 'landSight' | 'seaSight' | 'science' | 'detect' | 'separate' | 'sky' | 'launch';
export type FitScope = 'plant' | 'colony' | 'state';
export interface FitDef {
  id: FitId;
  name: string;
  tech: string;
  types: readonly BuildingType[];
  use: FitUse;
  scope: FitScope;
  /** What a fitted unit gives above a plain one (permille; sight: sectors x 1000; 0: a function, no rate). */
  gain: number;
  /** Per unit of the module; with `flat` per module. */
  cost: MaterialMap;
  work: number;
  flat?: true;
  /** What it does, for the player. */
  what: string;
}
const F = (id: FitId, name: string, tech: string, types: BuildingType[], use: FitUse, scope: FitScope, gain: number, cost: MaterialMap, work: number, what: string): FitDef => ({ id, name, tech, types, use, scope, gain, cost, work, ...(scope === 'plant' ? {} : { flat: true as const }), what });

export const FITS: readonly FitDef[] = [
  F('ecoStation', 'Ekoloji istasyonu', 'A_ECOLOGY', ['farm', 'ranch', 'biolab', 'admin'], 'wild', 'colony', 150, { silicate: 20, steel: 4 }, 2000, 'Yabani örtünün döngüsünü ölçer; toplayıcı ekipler aynı örtüden %15 fazla besin alır'),
  F('greenhouse', 'Kapalı yetiştirme serası', 'A_HUSBANDRY', ['farm', 'ranch'], 'farm', 'plant', 100, { silicate: 6, steel: 1 }, 500, 'Toprağa bağlı olmayan raflı yetiştirme (sıvıda kafes ve yosun rafı); takılı birim %10 fazla besin verir'),
  F('bioreactor', 'Biyokültür tankı', 'A_BIOMASS', ['farm', 'ranch'], 'farm', 'plant', 100, { silicate: 4, steel: 2 }, 600, 'Artığı besine çeviren kültür tankı; takılı birim %10 fazla besin verir'),
  F('membrane', 'Zar süzgeç kolonu', 'A_SOLVENT', ['pump'], 'pump', 'plant', 200, { silicate: 6, steel: 4 }, 1200, 'Yaşam sıvısını kirden ayırır; takılı pompa %20 fazla verir'),
  F('sorbent', 'Soğurucu yatak', 'A_SOLVENT', ['collector'], 'collect', 'plant', 200, { silicate: 8, steel: 3 }, 1500, 'Seyrek maddeyi tutan yatak; takılı toplayıcı %20 fazla toplar'),
  F('incubator', 'Kültür odası', 'A_EXOBIO', ['biolab'], 'science', 'plant', 250, { silicate: 10, steel: 6, wire: 4 }, 2000, 'Aynı anda çok sayıda deney; takılı biyoloji laboratuvarı %25 fazla veri üretir'),
  F('sampleDesk', 'Numune tezgâhı', 'B_GEOLOGY', ['admin', 'techlab', 'workshop'], 'survey', 'state', 500, { silicate: 15, steel: 5 }, 2000, 'Ekiplere saha numune seti verir: bir yatak analizi üçte bir kısalır'),
  F('landRig', 'Kara iş makineleri', 'B_LAND_BUILD', ['workshop', 'admin'], 'landBuild', 'colony', 150, { steel: 20, wire: 4 }, 2500, 'Makine parkı: karadaki şantiyeler %15 hızlanır (bir park aynı anda altı şantiye)'),
  F('seaRig', 'Dalgıç iş makineleri', 'B_SUBSEA_BUILD', ['workshop', 'admin'], 'seaBuild', 'colony', 150, { steel: 20, wire: 4 }, 2500, 'Makine parkı: sıvı tabanındaki şantiyeler %15 hızlanır (bir park aynı anda altı şantiye)'),
  F('drill', 'Derin sondaj başlığı', 'B_EXTRACTION', ['mine'], 'mine', 'plant', 250, { steel: 12, wire: 3 }, 2400, 'Sert kaya için kesici başlık; takılı maden %25 hızlı kazar'),
  F('intake', 'Basınçlı emiş kolu', 'B_EXTRACTION', ['collector'], 'collect', 'plant', 300, { steel: 5, wire: 2 }, 1800, 'Geniş alandan emiş; takılı toplayıcı %30 fazla toplar'),
  F('furnace', 'Ark fırını', 'B_REFINING', ['refinery'], 'refine', 'plant', 250, { silicate: 20, steel: 12 }, 3000, 'Elektrik arklı eritme; takılı rafineri partilerini %25 hızlı bitirir'),
  F('lathe', 'Takım tezgâhı hattı', 'B_REFINING', ['workshop'], 'refine', 'plant', 250, { steel: 14, wire: 4 }, 2500, 'Seri işleme hattı; takılı atölye partilerini %25 hızlı bitirir'),
  F('separator', 'Ayırma modülü', 'B_SEPARATION', ['refinery'], 'separate', 'plant', 0, { steel: 20, components: 4 }, 4000, 'Yeni işlev: takılı rafineri cevherin yan bileşenlerini ayırır ve artık yığınını işler'),
  F('racks', 'Yoğun hücre rafları', 'B_STORAGE', ['battery'], 'battery', 'plant', 500, { steel: 6, copper: 6 }, 1500, 'Aynı yerde daha çok hücre; takılı batarya %50 fazla enerji tutar'),
  F('panel', 'Fotovoltaik panel', 'B_PHOTOVOLTAIC', ['solar'], 'solar', 'plant', 200, { silicate: 6, wire: 2 }, 1200, 'Isı toplayıcı yerine yarı iletken yüzey; takılı güneş toplayıcı %20 fazla verir'),
  F('highRack', 'Yüksek raf sistemi', 'B_LOGISTICS', ['storage'], 'storage', 'plant', 250, { steel: 12 }, 1500, 'Yüksekliği kullanan raflar; takılı depo %25 fazla tutar'),
  F('microscope', 'Elektron mikroskobu', 'B_MATERIALS', ['techlab'], 'science', 'plant', 250, { steel: 4, components: 4 }, 2000, 'Malzemenin iç yapısını gösterir; takılı teknik laboratuvar %25 fazla veri üretir'),
  F('spyglass', 'Optik donatım tezgâhı', 'C_OPTICS', ['admin', 'observatory', 'storage'], 'landSight', 'state', 1000, { silicate: 6, components: 2 }, 1500, 'Karadaki ekiplere optik takım verir: bir karo daha uzağı görürler'),
  F('hydrophone', 'Sonar donatım tezgâhı', 'C_SONAR', ['admin', 'observatory', 'storage', 'biolab'], 'seaSight', 'state', 1000, { silicate: 6, components: 2 }, 1500, 'Sıvıdaki ekiplere dinleme takımı verir: bir karo daha uzağı algılarlar'),
  F('wideCam', 'Geniş alan kamerası', 'C_CELESTIAL', ['observatory'], 'detect', 'plant', 1000, { silicate: 6, components: 3 }, 1800, 'Göğün geniş parçasını bir kerede çeker: bilinmeyen cisimleri aramaya katılır, soluk uyduları da bulur'),
  F('gauges', 'Hassas ölçüm takımı', 'C_INSTRUMENTS', ['biolab', 'techlab', 'observatory'], 'science', 'plant', 100, { wire: 2, components: 2 }, 1200, 'Ayarlı terazi, sayaç ve kayıtçı; takılı laboratuvar veya gözlemevi %10 fazla veri üretir'),
  F('spectrograph', 'Tayfölçer', 'C_ASTRONOMY', ['observatory'], 'science', 'plant', 250, { silicate: 6, components: 4 }, 2200, 'Işığı bileşenlerine ayırır: yörüngesi ölçülmüş cismin sıcaklığı, atmosferi ve yüzey sıvısı uzaktan okunur; takılı gözlemevi %25 fazla veri üretir'),
  F('telescope', 'Optik teleskop', 'C_OPTICS', ['observatory'], 'sky', 'plant', 0, { silicate: 12, steel: 4, components: 2 }, 2000, 'Büyük ayna: soluk uydulara ulaşır, izlediği cisimden iki kat ışık toplar, yakın gezegenlerin yüzünü haritalar'),
  F('infrared', 'Kızılötesi algılayıcı', 'C_INFRARED', ['observatory'], 'sky', 'plant', 0, { copper: 6, components: 6 }, 2400, 'Isıyı görür: karanlık asteroitleri bulur, bulutun ve gündüzün altında da çalışır'),
  F('radar', 'Radar ve radyo çanağı', 'C_RADIO', ['observatory'], 'sky', 'plant', 0, { steel: 24, wire: 8, components: 4 }, 3000, 'Yakın cisme sinyal yollar ve yankısını dinler: gündüz, bulut ve yıldız parıltısı engellemez; uzaklığı doğrudan ölçer'),
  F('array', 'Girişimölçer ögesi', 'C_ARRAY', ['observatory'], 'sky', 'plant', 0, { silicate: 10, wire: 10, components: 6 }, 2800, 'İki ayrı karodaki gözlemevi tek dev ayna gibi çalışır: en küçük ve en uzak cisimler; tek başına işe yaramaz'),
  F('capsuleRamp', 'Kapsül rampası', 'C_CAPSULE', ['workshop'], 'launch', 'plant', 0, { silicate: 120, steel: 60, components: 4 }, 9000, 'Basınçlı gaz tüpü: 14 tona kadar darbeye dayanıklı insansız kapsülü fırlatır; yörüngeyi kapsülün kendi motoru tamamlar'),
  F('massDriver', 'Elektromanyetik fırlatıcı', 'C_DRIVER', ['launchpad'], 'launch', 'plant', 0, { silicate: 400, steel: 160, wire: 120, highAlloy: 30, components: 40, semiconductor: 12, cell: 16 }, 48000, '30 km manyetik ray ve enerji bankası: 60 tona kadar yükü az iticiyle fırlatır; büyük enerji ister, sağlam zemin gerekir'),
  F('tendonCatapult', 'Tendon mancınığı', 'A_CATAPULT', ['biolab'], 'launch', 'plant', 0, { biomass: 90, silicate: 60, carbon: 10 }, 14000, 'Büyütülmüş canlı tendon: biyokütleyle gerilir ve 12 tona kadar spor kapsülü atar; her atıştan sonra dinlenir, isabeti sınırlıdır'),
];
export const FIT: ReadonlyMap<FitId, FitDef> = new Map(FITS.map((f) => [f.id, f]));
/** Plain record of the hot lookups (every plant, every hour). */
const HOT = Object.fromEntries(FITS.map((f) => [f.id, f])) as Record<FitId, FitDef>;
const BY_TYPE = new Map<BuildingType, FitDef[]>();
for (const f of FITS) for (const t of f.types) BY_TYPE.set(t, [...(BY_TYPE.get(t) ?? []), f]);
export const fitsFor = (t: BuildingType): readonly FitDef[] => BY_TYPE.get(t) ?? [];
export const fitKnown = (st: Pick<PoliticalState, 'research'>, f: FitDef): boolean => hasTech(st, f.tech);
/** Building sites one machine park serves at once. */
export const RIG_ORDERS = 6;

const ORDER = new Map(FIT_IDS.map((k, i) => [k, i]));
export const sortFits = (l: readonly FitId[]): FitId[] => [...new Set(l)].sort((a, b) => ORDER.get(a)! - ORDER.get(b)!);
export const hasFit = (m: Pick<MacroModule, 'fits'>, f: FitId): boolean => !!m.fits && m.fits.includes(f);
export function addFit(m: MacroModule, f: FitId): void {
  m.fits = sortFits([...(m.fits ?? []), f]);
}
/** Underground units of a type in a tile that carry an equipment (never more than stand there). */
export const deepFitted = (sec: Pick<Sector, 'deepFits' | 'undergroundBuildings'>, t: BuildingType, f: FitId): number => (FIT.get(f)!.types.includes(t) ? Math.min(sec.deepFits?.[f] ?? 0, sec.undergroundBuildings[t] ?? 0) : 0);

/** What the equipment of one use gives a set of modules on average over their working units (permille above 0). */
export function modulesGain(mods: readonly MacroModule[], t: BuildingType, use: FitUse): number {
  let units = 0;
  let sum = 0;
  for (const m of mods) {
    if (m.type !== t || m.off) continue;
    units += m.units;
    if (m.fits) for (const f of m.fits) if (FIT.get(f)!.use === use) sum += m.units * FIT.get(f)!.gain;
  }
  return units ? Math.floor(sum / units) : 0;
}
export function deepGain(sec: Pick<Sector, 'deepFits' | 'undergroundBuildings'>, t: BuildingType, use: FitUse): number {
  const n = sec.undergroundBuildings[t] ?? 0;
  if (!n || !sec.deepFits) return 0;
  let sum = 0;
  for (const f of fitsFor(t)) if (f.use === use) sum += deepFitted(sec, t, f.id) * f.gain;
  return Math.floor(sum / n);
}
/** Rate (permille, 1000: plain) of the plants of a type on one layer of a tile. */
export function tileRate(sec: Pick<Sector, 'macro' | 'deepFits' | 'undergroundBuildings'>, t: BuildingType, use: FitUse, layer: 'surface' | 'underground' = 'surface'): number {
  if (layer === 'underground') return 1000 + deepGain(sec, t, use);
  if (!sec.macro) return 1000;
  let units = 0;
  let sum = 0;
  for (const c of sec.macro)
    for (const m of c.modules) {
      if (m.type !== t || m.off) continue;
      units += m.units;
      if (m.fits) for (const f of m.fits) if (HOT[f].use === use) sum += m.units * HOT[f].gain;
    }
  return sum ? 1000 + Math.floor(sum / units) : 1000;
}
/** Working units of a type with an equipment on one layer of a tile. */
export function fittedUnits(sec: Pick<Sector, 'macro' | 'deepFits' | 'undergroundBuildings'>, t: BuildingType, f: FitId, layer: 'surface' | 'underground' = 'surface'): number {
  if (layer === 'underground') return deepFitted(sec, t, f);
  let n = 0;
  for (const c of sec.macro ?? []) for (const m of c.modules) if (m.type === t && !m.off && hasFit(m, f)) n += m.units;
  return n;
}
/** Modules on the given tiles that carry equipment of a use ('colony' and 'state' reach). */
export function parks(sectors: readonly Pick<Sector, 'macro' | 'owner'>[], owner: Id, use: FitUse): number {
  let n = 0;
  for (const s of sectors) {
    if (s.owner !== owner || !s.macro) continue;
    for (const c of s.macro) for (const m of c.modules) {
      if (!m.fits || m.off) continue;
      for (const f of m.fits) if (HOT[f].use === use) {
        n++;
        break;
      }
    }
  }
  return n;
}
const BONUS: Partial<Record<FitUse, number>> = Object.fromEntries(FITS.filter((f) => f.scope !== 'plant').map((f) => [f.use, f.gain]));
/** Rate of a colony-wide equipment for `jobs` pieces of work at once (permille). */
export function colonyRate(sectors: readonly Pick<Sector, 'macro' | 'owner'>[], owner: Id, use: FitUse, jobs = 1): number {
  const n = parks(sectors, owner, use);
  return n ? 1000 + Math.floor((BONUS[use]! * Math.min(jobs, n * RIG_ORDERS)) / Math.max(1, jobs)) : 1000;
}
type Gear = 'survey' | 'landSight' | 'seaSight';
const GEAR: readonly Gear[] = ['survey', 'landSight', 'seaSight'];
/** The gear the state's benches hand out now (settled hourly; part of the saved state, so a load changes nothing). */
export function settleGear(state: Pick<GameState, 'bodies'>, st: PoliticalState): void {
  if (!st.research) return;
  const seen = new Set<FitUse>();
  for (const b of state.bodies)
    for (const s of b.sectors) {
      if (s.owner !== st.id || !s.macro) continue;
      for (const c of s.macro) for (const m of c.modules) if (m.fits && !m.off) for (const f of m.fits) if (HOT[f].scope === 'state') seen.add(HOT[f].use);
    }
  const gear = GEAR.filter((u) => seen.has(u));
  if (gear.length) st.research.gear = gear;
  else delete st.research.gear;
}
export const hasGear = (st: Pick<PoliticalState, 'research'>, use: Gear): boolean => !!st.research?.gear?.includes(use);
export const gearRate = (st: Pick<PoliticalState, 'research'>, use: Gear): number => 1000 + (hasGear(st, use) ? BONUS[use]! : 0);

/**
 * Equip everything a state owns with what its technologies open: the founders' settlement (they brought what they knew) and,
 * once, the plants of a save from before BİLİM-1, whose technologies then worked everywhere at once. Nothing else calls it.
 */
export function equipAll(state: Pick<GameState, 'bodies'>, st: PoliticalState, only: (f: FitDef) => boolean = () => true): void {
  if (!st.research) return;
  const known = FITS.filter((f) => fitKnown(st, f) && only(f));
  for (const b of state.bodies) {
    const land = b.sectors.filter((s) => s.owner === st.id);
    for (const s of land) {
      for (const c of s.macro ?? []) for (const m of c.modules) for (const f of known) if (f.types.includes(m.type)) addFit(m, f.id);
      for (const f of known) {
        if (f.scope !== 'plant') continue;
        const n = f.types.reduce((a, t) => a + (UNDERGROUND_BUILDINGS.includes(t) ? (s.undergroundBuildings[t] ?? 0) : 0), 0);
        if (n) setDeepFit(s, f.id, n);
      }
    }
    // A colony without a fitting plant for its machines and gear keeps them where it can.
    for (const f of known) {
      if (f.scope === 'plant' || parks(land, st.id, f.use)) continue;
      const m = land.flatMap((s) => (s.macro ?? []).flatMap((c) => c.modules)).find((x) => !x.off);
      if (m) addFit(m, f.id);
    }
  }
  settleGear(state, st);
}
export function setDeepFit(sec: Sector, f: FitId, n: number): void {
  const d = { ...sec.deepFits, [f]: n };
  const l = FIT_IDS.filter((k) => (d[k] ?? 0) > 0);
  if (l.length) sec.deepFits = Object.fromEntries(l.map((k) => [k, d[k]!]));
  else delete sec.deepFits;
}
/** Underground equipment is lost with the plants that carried it. */
export function clampDeep(sec: Sector): [FitId, number][] {
  const lost: [FitId, number][] = [];
  if (!sec.deepFits) return lost;
  for (const f of Object.keys(sec.deepFits) as FitId[]) {
    const n = FIT.get(f)!.types.reduce((a, t) => a + (sec.undergroundBuildings[t] ?? 0), 0);
    if (sec.deepFits?.[f] && sec.deepFits[f]! > n) {
      lost.push([f, sec.deepFits[f]! - n]);
      setDeepFit(sec, f, n);
    }
  }
  return lost;
}

/** BİLİM-2: tiles of a state on which a plant of a type with this equipment stands and is switched on. */
export function riggedTiles(state: Pick<GameState, 'bodies'>, owner: Id, t: BuildingType, f: FitId): number {
  let n = 0;
  for (const b of state.bodies) for (const s of b.sectors) if (s.owner === owner && (s.buildings[t] ?? 0) > 0 && fittedUnits(s, t, f) > 0) n++;
  return n;
}
