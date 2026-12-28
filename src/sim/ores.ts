/**
 * ENDÜSTRİ-1: the ore catalogue.
 *
 * - Fifteen economic ore families (`FAMILIES`) are what the ground of a new world is laid out with. A family is an
 *   ore, not a chemical element: `silicate` is building stone (common rock), `silicon` is high-purity quartz for
 *   industry. They are separate deposits with separate tonnes, so no rock is counted twice.
 * - Water, food, solvents, energy and fuel are not ores of this list. Gold, iridium and platinum stay valid
 *   resources (old worlds, meteors) and occur in new ground only as components of other ores.
 * - An ore body (`Vein.ore`) states what its rock is made of: the share of the main component (`g`) and of further
 *   ones (`with`), in parts per million of the ore mass; the rest is gangue. The tiles' ledger holds the tonnes of
 *   the main component; the ore mass and every other component follow from it, so there is no second reserve to
 *   keep in step, and digging one tonne takes the matching share of all of them out of the ground for good.
 * - Biology is another matter: a boron or silicon species lives on what its world's surroundings hold in solution
 *   and dust (climate, food web). That is not a deposit and never appears here. Its chemistry is fiction.
 */
import { hash32 } from './biosphere';
import type { Body, OreBody, Resource, Sector, Vein, VeinKind } from './types';

export type Family = Exclude<Resource, 'water' | 'gold' | 'iridium' | 'platinum'>;
/** Body traits the geology follows (0..1000 each, sim/geology `profileOf`). */
export interface GeoProfile {
  rock: number;
  metal: number;
  volcanic: number;
  ocean: number;
  ice: number;
}
export type Province = 'mafic' | 'hydrothermal' | 'weathered' | 'basin';

export interface FamilyDef {
  /** Player-facing ore name and what is won from it. */
  ore: string;
  element: string;
  /** Relative number of deposits: a game weight, neither a percentage nor a claim about real abundance. */
  weight: number;
  kind: VeinKind;
  group: Province;
  /** Share (permille) of its deposits that lie open. */
  open: number;
  /** Mean main-component tonnes of one deposit: open, buried. */
  size: readonly [open: number, buried: number];
  /** Usual grade (ppm of the ore mass). A mine's rate holds at this grade. */
  grade: number;
  /** Which traits favour it (weights). */
  likes: Partial<GeoProfile>;
  /** Possible further components: chance (permille) and mean amount per tonne of the main one (ppm). */
  with?: readonly (readonly [res: Resource, chance: number, per: number])[];
}

export const FAMILIES: Readonly<Record<Family, FamilyDef>> = {
  silicate: { ore: 'Taş (silikat)', element: 'silikat kayaç', weight: 100, kind: 'lens', group: 'weathered', open: 500, size: [27000, 72000], grade: 900_000, likes: { rock: 3, volcanic: 1 }, with: [['magnesium', 250, 50_000]] },
  iron: { ore: 'Demir cevheri', element: 'Fe', weight: 85, kind: 'lens', group: 'mafic', open: 430, size: [15000, 57000], grade: 500_000, likes: { metal: 3, rock: 1 }, with: [['titanium', 350, 40_000], ['copper', 200, 8000], ['rareEarth', 120, 8000]] },
  silicon: { ore: 'Silisyum cevheri (yüksek saflıkta kuvars)', element: 'Si', weight: 80, kind: 'dyke', group: 'weathered', open: 430, size: [18000, 48000], grade: 700_000, likes: { rock: 3, ocean: 1 }, with: [['aluminum', 350, 50_000], ['lithium', 200, 5000]] },
  aluminum: { ore: 'Boksit', element: 'Al', weight: 60, kind: 'seam', group: 'weathered', open: 480, size: [11500, 40000], grade: 260_000, likes: { rock: 2, ocean: 1 }, with: [['titanium', 300, 30_000], ['iron', 400, 150_000], ['rareEarth', 150, 4000]] },
  carbon: { ore: 'Karbon yatağı', element: 'C', weight: 45, kind: 'seam', group: 'basin', open: 420, size: [11000, 30000], grade: 700_000, likes: { ocean: 2, ice: 1, rock: 1 }, with: [['rareEarth', 100, 1500], ['uranium', 80, 300]] },
  magnesium: { ore: 'Magnezyum tuzu (manyezit)', element: 'Mg', weight: 35, kind: 'seam', group: 'basin', open: 400, size: [10000, 28000], grade: 240_000, likes: { ocean: 3, volcanic: 1 }, with: [['boron', 350, 30_000], ['lithium', 300, 6000]] },
  phosphate: { ore: 'Fosfat kayası', element: 'P', weight: 30, kind: 'seam', group: 'basin', open: 500, size: [11000, 28000], grade: 250_000, likes: { ocean: 3, rock: 1 }, with: [['rareEarth', 400, 12_000], ['uranium', 300, 1500]] },
  copper: { ore: 'Bakır cevheri', element: 'Cu', weight: 25, kind: 'branch', group: 'hydrothermal', open: 350, size: [10000, 30000], grade: 12_000, likes: { volcanic: 3, metal: 1 }, with: [['gold', 400, 3000], ['nickel', 150, 80_000], ['platinum', 100, 400]] },
  nickel: { ore: 'Nikel cevheri', element: 'Ni', weight: 18, kind: 'cluster', group: 'mafic', open: 260, size: [4000, 18000], grade: 16_000, likes: { metal: 3, volcanic: 1 }, with: [['copper', 600, 300_000], ['platinum', 350, 1500], ['iridium', 200, 400]] },
  titanium: { ore: 'Titanyum cevheri (ilmenit)', element: 'Ti', weight: 15, kind: 'dyke', group: 'mafic', open: 350, size: [5000, 11000], grade: 60_000, likes: { metal: 2, volcanic: 2, rock: 1 }, with: [['iron', 800, 900_000]] },
  boron: { ore: 'Bor tuzu (borat)', element: 'B', weight: 12, kind: 'lens', group: 'basin', open: 450, size: [4000, 9000], grade: 150_000, likes: { volcanic: 2, ocean: 2 }, with: [['lithium', 500, 15_000], ['magnesium', 400, 200_000]] },
  lithium: { ore: 'Lityum cevheri', element: 'Li', weight: 8, kind: 'dyke', group: 'weathered', open: 350, size: [1500, 3300], grade: 13_000, likes: { rock: 2, volcanic: 2 }, with: [['boron', 300, 100_000], ['tungsten', 150, 20_000]] },
  rareEarth: { ore: 'Nadir toprak cevheri', element: 'nadir toprak elementleri', weight: 6, kind: 'branch', group: 'hydrothermal', open: 250, size: [1300, 3000], grade: 30_000, likes: { volcanic: 3, rock: 1 }, with: [['phosphate', 300, 500_000], ['iron', 300, 800_000], ['uranium', 300, 15_000]] },
  tungsten: { ore: 'Volfram cevheri', element: 'W', weight: 4, kind: 'dyke', group: 'hydrothermal', open: 100, size: [900, 2500], grade: 6000, likes: { volcanic: 2, rock: 2 }, with: [['copper', 300, 200_000], ['gold', 200, 4000]] },
  uranium: { ore: 'Uranyum cevheri', element: 'U', weight: 2, kind: 'cluster', group: 'basin', open: 150, size: [500, 1250], grade: 3000, likes: { rock: 3, ocean: 1 }, with: [['copper', 400, 500_000], ['gold', 250, 4000]] },
};
export const FAMILY_IDS = Object.keys(FAMILIES) as Family[];
export const TOTAL_WEIGHT = FAMILY_IDS.reduce((a, f) => a + FAMILIES[f].weight, 0);
export const isFamily = (r: Resource): r is Family => r in FAMILIES;

/** Resources outside the fifteen families, and why they stay. */
export const KEPT: Readonly<Record<Exclude<Resource, Family>, string>> = {
  water: 'yaşam ve sanayi sıvısı; cevher değildir (pompa/tank)',
  gold: 'eski dünyalar ve göktaşları; yeni zeminde yalnız cevher bileşeni',
  iridium: 'eski dünyalar ve göktaşları; yeni zeminde yalnız cevher bileşeni',
  platinum: 'eski dünyalar ve göktaşları; yeni zeminde yalnız cevher bileşeni',
};
export const oreName = (r: Resource): string => (isFamily(r) ? FAMILIES[r].ore : r === 'water' ? 'Yeraltı suyu' : 'Değerli metal');

/** Usual grade (ppm) of any resource's deposit. */
export const usualGrade = (r: Resource): number => (isFamily(r) ? FAMILIES[r].grade : r === 'water' ? 950_000 : 1000);
/** The ore of a deposit nothing more is known about: one component at the usual grade, so it is mined as before. */
export const plainOre = (r: Resource): OreBody => ({ g: usualGrade(r) });

/** A natural ore body: grade and components from the deposit's own hash; `fit` (permille) is how well its world suits it. */
export function layOre(res: Resource, h: number, fit = 1000): OreBody {
  if (!isFamily(res)) return plainOre(res);
  const u = (k: number) => hash32(h, k, 41) / 4294967296;
  const f = FAMILIES[res];
  // Independent of the reserve; a world that suits the family is a little richer on average.
  const g = Math.min(940_000, Math.round(f.grade * (0.5 + 0.55 * u(0) + 0.45 * u(1)) * (0.9 + Math.min(2000, fit) / 10_000)));
  const out: [Resource, number][] = [];
  let free = 980_000 - g;
  (f.with ?? []).forEach(([r, chance, per], k) => {
    if (u(10 + k) * 1000 >= chance) return;
    const share = Math.min(free, Math.round((g / 1e6) * per * (0.4 + 1.2 * u(20 + k))));
    if (share < 1) return;
    out.push([r, share]);
    free -= share;
  });
  return out.length ? { g, with: out } : { g };
}

/** Mining rate (permille) by grade: poorer rock means more rock per tonne won. */
export function gradeYield(v: Pick<Vein, 'ore' | 'resource'> | undefined): number {
  if (!v?.ore) return 1000;
  return Math.max(700, Math.min(1300, Math.round((v.ore.g * 1000) / usualGrade(v.resource))));
}
/** Ore mass (t) that holds `t` tonnes of the main component. */
export const oreMass = (ore: Pick<OreBody, 'g'>, t: number): number => Math.round((t * 1e6) / ore.g);
/** Tonnes of a component that came up with the first `t` tonnes of the main one (whole tonnes, cumulative). */
export const comesWith = (ore: Pick<OreBody, 'g'>, share: number, t: number): number => Math.floor((t * share) / ore.g);

// ------------------------------------------------------------- extraction methods

export type MethodId = 'openPit' | 'underground' | 'deepBore' | 'seabed' | 'brine' | 'biological' | 'asteroid';
export interface Method {
  id: MethodId;
  label: string;
  /** Where it works: ground, sea bed, liquid, living matter, a small body without ground crews. */
  site: 'land' | 'seabed' | 'liquid' | 'life' | 'smallBody';
  layer: Vein['layer'] | null;
  /** Depth range (m) of what it reaches. */
  depth: readonly [number, number];
  module: 'mine' | 'collector' | null;
  /** Technologies it takes today. */
  tech: readonly string[];
  /** Open today, or the package that brings it. */
  ready: boolean;
  note: string;
}
/** One table for every way to win raw matter: a later way (asteroids) is a new row, not a new system. */
export const METHODS: readonly Method[] = [
  { id: 'openPit', label: 'Açık ocak', site: 'land', layer: 'surface', depth: [0, 150], module: 'mine', tech: [], ready: true, note: 'yüzeyde maden modülü' },
  { id: 'seabed', label: 'Deniz tabanı madeni', site: 'seabed', layer: 'surface', depth: [0, 150], module: 'mine', tech: [], ready: true, note: 'sıvı tabanında maden modülü (sucul tür veya Sucul yaşam desteği)' },
  { id: 'underground', label: 'Yeraltı madeni', site: 'land', layer: 'underground', depth: [150, 1200], module: 'mine', tech: ['B_UNDERGROUND', 'B_DEEP_SURVEY'], ready: true, note: 'kazı yuvasında maden; önce derin tarama' },
  { id: 'deepBore', label: 'Derin sondaj', site: 'land', layer: 'underground', depth: [1200, 3000], module: 'mine', tech: ['B_UNDERGROUND', 'B_DEEP_SURVEY', 'C_INSTRUMENTS'], ready: true, note: '1.200 m altı; Bilimsel aletlerle yeniden taranmış karo' },
  { id: 'brine', label: 'Sıvıdan ayrıştırma', site: 'liquid', layer: null, depth: [0, 0], module: 'collector', tech: ['A_SOLVENT'], ready: true, note: 'denizde veya kıyıda çevre toplayıcı; karonun çözünmüş tuzu yavaş yenilenir, lityum için Nadir element çıkarımı' },
  { id: 'biological', label: 'Biyolojik toplama', site: 'life', layer: null, depth: [0, 0], module: 'collector', tech: [], ready: true, note: 'çevre toplayıcı; yerli bitki örtüsünden endüstriyel biyokütle' },
  { id: 'asteroid', label: 'Asteroit madeni', site: 'smallBody', layer: 'surface', depth: [0, 3000], module: null, tech: ['C_ASTEROID'], ready: true, note: 'tutunan insansız madenci: önce yerinde tarama, sonra matkap ve yük bölmesi' },
];
const METHOD = new Map(METHODS.map((m) => [m.id, m]));
/** How a deposit of a tile is worked. */
export function methodOf(body: Pick<Body, 'seaLevelM'> & Partial<Pick<Body, 'kind'>>, sec: Pick<Sector, 'elevationM'>, v: Pick<Vein, 'layer' | 'form'>): Method {
  if (body.kind === 'asteroid') return METHOD.get('asteroid')!;
  if (v.layer === 'surface') return METHOD.get(sec.elevationM < body.seaLevelM ? 'seabed' : 'openPit')!;
  return METHOD.get((v.form?.d0 ?? 0) >= 1200 ? 'deepBore' : 'underground')!;
}
