/**
 * Species model v2 (F2.1-01; v1 was F2.0-03): base chemistry, solvent,
 * metabolism (with a diet for heterotrophs), habitat, a data-driven modular
 * body plan with limited part counts, and optional passive traits. Every
 * choice has a small, readable gameplay effect or is marked cosmetic.
 * Deterministic plain data (DEC-0021, DEC-0023).
 *
 * Source of the option lists: DESIGN_ADDENDUM_01 (GEN-BIO-01..04: four
 * biochemistries, four solvents, four habitats, wings are locomotion, no
 * synthetic starting species) and DESIGN_ADDENDUM_07 (GEN-BIO-05: passive
 * traits with a point budget and incompatible pairs). The metabolism list,
 * the diets, the biochemistry x solvent table and every number below are NOT
 * given by the design documents: they are documented, speculative game
 * assumptions (DEC-0021, DEC-0023), marked as such in the UI.
 */

export const BIOCHEMS = ['carbon', 'silicon', 'carbonSilicon', 'boron'] as const;
export type Biochem = (typeof BIOCHEMS)[number];
export const SOLVENTS = ['water', 'ammonia', 'methane', 'formamide'] as const;
export type Solvent = (typeof SOLVENTS)[number];
/** ASSUMPTION (DEC-0021): energy source classes; not listed in the design documents. */
export const METABOLISMS = ['phototroph', 'chemotroph', 'heterotroph'] as const;
export type Metabolism = (typeof METABOLISMS)[number];
/** ASSUMPTION (DEC-0023): what a heterotroph eats; decides its food path (F2.1-06). */
export const DIETS = ['herbivore', 'carnivore', 'omnivore'] as const;
export type Diet = (typeof DIETS)[number];
export const HABITATS = ['terrestrial', 'aquatic', 'amphibious', 'subterranean'] as const;
export type Habitat = (typeof HABITATS)[number];
/**
 * F5.0-02: habitats offered for a new game. 'subterranean' stays valid for old
 * saves and templates (legacy) but is no longer a starting habitat: underground
 * living is reached by research (Yeraltı mühendisliği) for every species.
 */
export const NEW_GAME_HABITATS = ['terrestrial', 'aquatic', 'amphibious'] as const satisfies readonly Habitat[];
/** A design ready for a new game: a legacy subterranean habitat becomes terrestrial (stated to the player). */
export function newGameDesign(d: SpeciesDesign): { design: SpeciesDesign; changed: boolean } {
  if (d.habitat !== 'subterranean') return { design: d, changed: false };
  return { design: { ...d, habitat: 'terrestrial', metabolism: d.metabolism }, changed: true };
}
/**
 * Life-cycle profile (F3.0-03): how fast the species reproduces and how much
 * of the population can work. Real effects in the life economy (growth rate,
 * working share, shortage stress); see LIFECYCLE_CHOICES.
 */
export const LIFECYCLES = ['slow', 'balanced', 'fast'] as const;
export type Lifecycle = (typeof LIFECYCLES)[number];

/** Only carbon life is established science; the other three are speculative (GEN-BIO-02..04). */
export const SPECULATIVE_BIOCHEMS: readonly Biochem[] = ['silicon', 'carbonSilicon', 'boron'];

/** Liquid range at about 1 bar (K): real physical data. */
export const SOLVENT_LIQUID_K: Record<Solvent, readonly [number, number]> = {
  water: [273, 373],
  ammonia: [195, 240],
  methane: [91, 112],
  formamide: [276, 483],
};

/**
 * Comfortable surface temperature for life in each solvent (K): the liquid
 * range kept away from freezing and boiling. Game assumption (DEC-0021).
 */
export const SOLVENT_LIFE_K: Record<Solvent, readonly [number, number]> = {
  water: [278, 318],
  ammonia: [200, 233],
  methane: [93, 110],
  formamide: [285, 400],
};

/**
 * Biochemistry x solvent combinations allowed at the start. GAME RULE with a
 * speculative basis (DEC-0021): silicon and boron compounds react with water
 * (hydrolysis), so those chemistries use cold non-aqueous solvents; carbon
 * works with every proposed solvent (methane is the speculative case).
 */
export const BIOCHEM_SOLVENTS: Record<Biochem, readonly Solvent[]> = {
  carbon: ['water', 'ammonia', 'formamide', 'methane'],
  silicon: ['methane', 'ammonia'],
  carbonSilicon: ['water', 'ammonia', 'formamide'],
  boron: ['ammonia', 'methane'],
};

/** Gameplay modifiers in permille / kelvin (integers keep the simulation exact). */
export interface Effects {
  /** Ground unit speed, permille of the base speed. */
  mobility: number;
  /** Permille of impact population losses avoided. */
  resilience: number;
  /** Construction and excavation cost, permille of the base cost. */
  buildCost: number;
  /** Extra comfortable temperature margin on both sides (K). */
  toleranceK: number;
  /** Food need, permille of normal. */
  foodNeed: number;
  /** Life-liquid (own solvent) need, permille of normal (F2.1-06). */
  liquidNeed: number;
  /** Exploration sight, permille of the base sight radius (F2.1-06). */
  perception: number;
  /** Excavation cost, permille, applied after buildCost. */
  digCost: number;
}

export type EffectDelta = Partial<Effects>;

export const NEUTRAL_EFFECTS: Readonly<Effects> = { mobility: 1000, resilience: 0, buildCost: 1000, toleranceK: 0, foodNeed: 1000, liquidNeed: 1000, perception: 1000, digCost: 1000 };

const EFFECT_RANGE: Record<keyof Effects, readonly [number, number]> = {
  mobility: [600, 1500],
  resilience: [-300, 400],
  buildCost: [700, 1300],
  toleranceK: [-15, 25],
  foodNeed: [600, 1400],
  liquidNeed: [600, 1500],
  perception: [600, 1500],
  digCost: [400, 1300],
};

/** A choice with a point cost and an effect; `cosmetic` marks choices with no gameplay effect. */
export interface Choice<T extends string = string> {
  id: T;
  label: string;
  /** Short plain-language explanation shown in the editor. */
  info: string;
  cost: number;
  effects: EffectDelta;
  cosmetic?: boolean;
}

/**
 * Base chemistry trade-offs (DEC-0023, speculative game assumption). The base
 * element is the chemistry of the body, not a mineral stock: it is never
 * consumed as a resource.
 */
export const BIOCHEM_EFFECTS: Record<Biochem, Choice<Biochem>> = {
  carbon: { id: 'carbon', label: 'Karbon', info: 'Esnek ve çok yönlü; tüm çözücülerle çalışır. Referans değerler.', cost: 0, effects: {} },
  silicon: {
    id: 'silicon',
    label: 'Silisyum',
    info: 'Mineral plakalı, dayanıklı ve sıcağa dirençli; yavaş metabolizma: az yer, yavaş hareket eder.',
    cost: 0,
    effects: { resilience: 150, toleranceK: 10, mobility: -100, foodNeed: -150, liquidNeed: -100 },
  },
  carbonSilicon: {
    id: 'carbonSilicon',
    label: 'Melez',
    info: 'Organik doku + mineral iskelet: biraz dayanıklı ve iyi inşacı, ama iki kimyayı beslemek pahalı.',
    cost: 0,
    effects: { resilience: 75, toleranceK: 5, buildCost: -50, foodNeed: 100 },
  },
  boron: {
    id: 'boron',
    label: 'Bor',
    info: 'Lifli/seramik doku: sağlam ve iyi inşacı; ağır ve enerji açısından pahalı.',
    cost: 0,
    effects: { resilience: 100, buildCost: -100, toleranceK: 5, mobility: -50, foodNeed: 150 },
  },
};

/**
 * Solvent trade-offs (DEC-0023). The solvent is the life liquid: it is
 * consumed by the population (liquidNeed) and must be supplied; it is not
 * fuel and gives no free resource (F2.1-06).
 */
export const SOLVENT_EFFECTS: Record<Solvent, Choice<Solvent>> = {
  water: { id: 'water', label: 'Su', info: 'Geniş sıvı aralığı, bol bulunur. Referans değerler.', cost: 0, effects: {} },
  ammonia: {
    id: 'ammonia',
    label: 'Amonyak',
    info: 'Akışkan ve hızlı kimya; dar sıvı aralığı ve uçucu: daha çok yaşam sıvısı gerekir.',
    cost: 0,
    effects: { mobility: 50, toleranceK: -5, foodNeed: -50, liquidNeed: 200 },
  },
  methane: {
    id: 'methane',
    label: 'Metan',
    info: 'Çok soğukta yavaş kimya: az besin ve sıvı ister, ama yavaş ve kırılgandır.',
    cost: 0,
    effects: { mobility: -100, resilience: -50, foodNeed: -200, liquidNeed: -150 },
  },
  formamide: {
    id: 'formamide',
    label: 'Formamid',
    info: 'Çok geniş sıcaklık aralığı; üretmesi zor: daha çok yaşam sıvısı ve pahalı yapılar.',
    cost: 0,
    effects: { toleranceK: 10, liquidNeed: 300, buildCost: 50 },
  },
};

export const METABOLISM_EFFECTS: Record<Metabolism, Choice<Metabolism>> = {
  phototroph: { id: 'phototroph', label: 'Fotosentez', info: 'Besini yıldız ışığından üretir; ışık zayıfsa üretim düşer. Yarı durağan: biraz yavaş.', cost: 0, effects: { mobility: -50 } },
  chemotroph: { id: 'chemotroph', label: 'Kemosentez', info: 'Besini mineral ve jeotermal kimyadan üretir; kazı ucuzlar. Bitki örtüsüne bağlı değildir.', cost: 0, effects: { digCost: -100 } },
  heterotroph: { id: 'heterotroph', label: 'Heterotrof', info: 'Başka canlılarla beslenir: beslenme biçimini seç.', cost: 0, effects: {} },
};

export const DIET_EFFECTS: Record<Diet, Choice<Diet>> = {
  herbivore: { id: 'herbivore', label: 'Otçul', info: 'Yerli bitki örtüsünü hasat eder; örtü azalırsa besin düşer.', cost: 0, effects: { foodNeed: -50 } },
  carnivore: { id: 'carnivore', label: 'Etçil', info: 'Yerli hayvan benzeri yaşamı avlar: hızlı ve dikkatli, ama daha çok besin ister.', cost: 0, effects: { mobility: 50, perception: 50, foodNeed: 100 } },
  omnivore: { id: 'omnivore', label: 'Hepçil', info: 'Bitki ve av: tek kaynağa bağlı değildir. Referans değerler.', cost: 0, effects: {} },
};

// ---------------------------------------------------------------------------
// Modular anatomy (F2.1-01): a body plan with limited, symmetric part counts.

export const BODY_PLANS = ['bilateralHorizontal', 'bilateralUpright', 'radial', 'segmented'] as const;
export type BodyPlan = (typeof BODY_PLANS)[number];
export const SIZES = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZES)[number];
export const COVERINGS = ['skin', 'scales', 'shell', 'mucus', 'plates'] as const;
export type Covering = (typeof COVERINGS)[number];
export const HEADS = ['none', 'compact', 'elongated', 'crested'] as const;
export type Head = (typeof HEADS)[number];
export const SENSES = ['eyes', 'echolocation', 'chemoreception'] as const;
export type Sense = (typeof SENSES)[number];
export const MANIPULATORS = ['none', 'hands', 'grasping', 'mandibles'] as const;
export type Manipulator = (typeof MANIPULATORS)[number];
export const TAILS = ['none', 'short', 'long', 'fluke'] as const;
export type Tail = (typeof TAILS)[number];
/** Count slots (number of parts). */
export const COUNT_SLOTS = ['eyes', 'arms', 'legs', 'fins', 'wings', 'tentacles'] as const;
export type CountSlot = (typeof COUNT_SLOTS)[number];

export interface Anatomy {
  plan: BodyPlan;
  size: Size;
  covering: Covering;
  /** Head / sense cluster shape. */
  head: Head;
  senses: Sense;
  eyes: number;
  manipulator: Manipulator;
  arms: number;
  legs: number;
  fins: number;
  wings: number;
  tentacles: number;
  /** Digging claws / mouthparts. */
  digger: boolean;
  tail: Tail;
}

export const ANATOMY_KEYS = ['plan', 'size', 'covering', 'head', 'senses', 'eyes', 'manipulator', 'arms', 'legs', 'fins', 'wings', 'tentacles', 'digger', 'tail'] as const;

export interface PlanLimits {
  label: string;
  info: string;
  /** Allowed values of each count slot (bilateral plans: even counts, symmetric pairs). */
  counts: Record<CountSlot, readonly number[]>;
  heads: readonly Head[];
  tails: readonly Tail[];
  cost: number;
  effects: EffectDelta;
}

/**
 * Per-plan limits (reported in docs/reports/F2.1.md). Bilateral plans use
 * symmetric pairs; radial plans use 3..8-fold symmetry and have no head or
 * tail; segmented plans carry many leg pairs.
 */
export const PLAN_LIMITS: Record<BodyPlan, PlanLimits> = {
  bilateralHorizontal: {
    label: 'İki yanlı, yatay',
    info: 'Dört ayaklı gibi yatay gövde. Referans değerler.',
    counts: { eyes: [0, 1, 2, 4], arms: [0, 2], legs: [0, 2, 4, 6], fins: [0, 2, 4], wings: [0, 2, 4], tentacles: [0, 2, 4] },
    heads: ['none', 'compact', 'elongated', 'crested'],
    tails: ['none', 'short', 'long', 'fluke'],
    cost: 0,
    effects: {},
  },
  bilateralUpright: {
    label: 'İki yanlı, dik',
    info: 'Dik duruş: daha geniş görüş.',
    counts: { eyes: [0, 1, 2, 4], arms: [0, 2, 4], legs: [0, 2], fins: [0, 2], wings: [0, 2], tentacles: [0, 2] },
    heads: ['none', 'compact', 'elongated', 'crested'],
    tails: ['none', 'short', 'long'],
    cost: 0,
    effects: { perception: 100 },
  },
  radial: {
    label: 'Işınsal',
    info: 'Merkezden dağılan uzuvlar: darbelere dayanıklı, yavaş. Baş ve kuyruk yok.',
    counts: { eyes: [0, 3, 4, 5, 6, 8], arms: [0, 3, 4, 5, 6], legs: [0, 3, 4, 5, 6, 8], fins: [0, 3, 4, 5, 6], wings: [0, 3, 4], tentacles: [0, 3, 4, 5, 6, 8] },
    heads: ['none'],
    tails: ['none'],
    cost: 1,
    effects: { resilience: 100, mobility: -100 },
  },
  segmented: {
    label: 'Halkalı',
    info: 'Esnek, hızlı ve iyi kazar; daha kırılgan.',
    counts: { eyes: [0, 1, 2, 4], arms: [0, 2], legs: [0, 2, 4, 6, 8, 10, 12], fins: [0, 2, 4, 6], wings: [0, 2, 4], tentacles: [0, 2] },
    heads: ['none', 'compact', 'elongated', 'crested'],
    tails: ['none', 'short', 'long', 'fluke'],
    cost: 1,
    effects: { mobility: 50, resilience: -50, digCost: -100 },
  },
};

export const SIZE_CHOICES: readonly Choice<Size>[] = [
  { id: 'small', label: 'Küçük', info: 'Hızlı ve az yer; kırılgan.', cost: 0, effects: { mobility: 50, resilience: -100, foodNeed: -150 } },
  { id: 'medium', label: 'Orta', info: 'Referans değerler.', cost: 0, effects: {} },
  { id: 'large', label: 'Büyük', info: 'Dayanıklı; yavaş, çok yer ve kanatla uçamaz.', cost: 1, effects: { mobility: -50, resilience: 150, foodNeed: 200 } },
];
export const COVERING_CHOICES: readonly Choice<Covering>[] = [
  { id: 'skin', label: 'Deri', info: 'Etkisi yok.', cost: 0, effects: {} },
  { id: 'scales', label: 'Pullar', info: 'Sıcaklığa biraz daha dayanıklı (±5 K).', cost: 1, effects: { toleranceK: 5 } },
  { id: 'shell', label: 'Kabuk', info: 'Darbelere dayanıklı, yavaş.', cost: 1, effects: { resilience: 150, mobility: -100 } },
  { id: 'mucus', label: 'Mukus zar', info: 'Hafif; sıcaklık toleransı dar (−5 K).', cost: -1, effects: { toleranceK: -5 } },
  { id: 'plates', label: 'Plakalar', info: 'Sert plakalar: dayanıklı, ısıya dirençli, biraz yavaş.', cost: 1, effects: { resilience: 100, toleranceK: 5, mobility: -50 } },
];
export const HEAD_CHOICES: readonly Choice<Head>[] = [
  { id: 'none', label: 'Başsız', info: 'Duyular gövdeye dağılmış: görüş dar.', cost: 0, effects: { perception: -150 } },
  { id: 'compact', label: 'Kompakt', info: 'Referans değerler.', cost: 0, effects: {} },
  { id: 'elongated', label: 'Uzun', info: 'Yüksekte duyu kümesi: biraz daha geniş görüş.', cost: 0, effects: { perception: 50 } },
  { id: 'crested', label: 'İbikli', info: 'Yalnızca görünüş.', cost: 0, effects: {}, cosmetic: true },
];
export const SENSE_CHOICES: readonly Choice<Sense>[] = [
  { id: 'eyes', label: 'Görme', info: 'Referans değerler; göz gerekir.', cost: 0, effects: {} },
  { id: 'echolocation', label: 'Ekolokasyon', info: 'Karanlıkta ve sıvıda yön bulur: daha hızlı ve geniş algı.', cost: 1, effects: { mobility: 50, perception: 100 } },
  { id: 'chemoreception', label: 'Kimyasal algı', info: 'Besini kolay bulur: besin ihtiyacı azalır.', cost: 1, effects: { foodNeed: -100, perception: 50 } },
];
export const MANIPULATOR_CHOICES: readonly Choice<Manipulator>[] = [
  { id: 'none', label: 'Yok', info: 'Tutucu uzuv yok: inşa çok pahalı.', cost: -1, effects: { buildCost: 150 } },
  { id: 'hands', label: 'Eller', info: 'İnce iş; kol gerekir. Referans değerler.', cost: 0, effects: {} },
  { id: 'grasping', label: 'Kavrayıcı', info: 'Güçlü kavrama (kol veya dokunaç): inşa ucuzlar.', cost: 1, effects: { buildCost: -100 } },
  { id: 'mandibles', label: 'Çeneler', info: 'Kaba iş: inşa pahalılaşır.', cost: -1, effects: { buildCost: 100 } },
];
export const TAIL_CHOICES: readonly Choice<Tail>[] = [
  { id: 'none', label: 'Yok', info: 'Etkisi yok.', cost: 0, effects: {} },
  { id: 'short', label: 'Kısa', info: 'Yalnızca görünüş.', cost: 0, effects: {}, cosmetic: true },
  { id: 'long', label: 'Uzun', info: 'Yalnızca görünüş (denge animasyonu).', cost: 0, effects: {}, cosmetic: true },
  { id: 'fluke', label: 'Yüzgeçli kuyruk', info: 'Sıvıda yüzmeyi sağlar.', cost: 0, effects: {} },
];

export const COUNT_LABEL: Record<CountSlot, string> = { eyes: 'Göz', arms: 'Kol', legs: 'Bacak', fins: 'Yüzgeç', wings: 'Kanat', tentacles: 'Dokunaç' };

/**
 * Count effects, deliberately capped so that more limbs never stack stats
 * (no limb-count exploit): only thresholds matter, the rest is cosmetic.
 */
export function countEffects(a: Anatomy): { cost: number; effects: EffectDelta; notes: string[] } {
  const effects: EffectDelta = {};
  const notes: string[] = [];
  let cost = 0;
  const add = (k: keyof Effects, v: number) => (effects[k] = (effects[k] ?? 0) + v);
  if (a.legs >= 6) {
    cost += 1;
    add('mobility', 50);
    notes.push('6+ bacak: +%5 hız (daha fazlası yalnızca görünüş)');
  }
  if (a.wings >= 2) {
    cost += 2;
    add('mobility', 100);
    notes.push(a.wings > 2 ? 'kanat: uçuş, +%10 hız (2’den fazlası yalnızca görünüş)' : 'kanat: uçuş, +%10 hız');
  }
  if (a.tentacles >= 2) {
    cost += 1;
    if (a.legs === 0) {
      add('mobility', -100);
      notes.push('yalnızca dokunaçla sürünme: −%10 hız');
    }
  }
  if (a.eyes >= 4) {
    cost += 1;
    add('perception', 50);
    notes.push('4+ göz: +%5 algı (daha fazlası yalnızca görünüş)');
  }
  if (a.digger) {
    cost += 1;
    add('digCost', -300);
    notes.push('kazıcı: kazı %30 ucuz');
  }
  if (a.fins > 2) notes.push('2’den fazla yüzgeç yalnızca görünüş');
  return { cost, effects, notes };
}

export interface Trait {
  id: string;
  label: string;
  info: string;
  /** Points: positive traits cost points, negative traits give points (GEN-BIO-05). */
  cost: number;
  effects: EffectDelta;
}

/** Optional passive traits, separate from anatomy and biochemistry (GEN-BIO-05). */
export const TRAITS: readonly Trait[] = [
  { id: 'hardy', label: 'Dayanıklı', info: 'Çarpmalarda daha az nüfus kaybı.', cost: 2, effects: { resilience: 150 } },
  { id: 'nimble', label: 'Çevik', info: 'Kara birlikleri daha hızlı.', cost: 2, effects: { mobility: 150 } },
  { id: 'industrious', label: 'Çalışkan', info: 'İnşa ve kazı %10 ucuz.', cost: 2, effects: { buildCost: -100 } },
  { id: 'adaptable', label: 'Uyumlu', info: 'Sıcaklık toleransı ±15 K geniş.', cost: 2, effects: { toleranceK: 15 } },
  { id: 'frugal', label: 'Az tüketen', info: 'Besin ihtiyacı %20 az.', cost: 1, effects: { foodNeed: -200 } },
  { id: 'fragile', label: 'Kırılgan', info: 'Çarpmalarda daha çok nüfus kaybı.', cost: -2, effects: { resilience: -150 } },
  { id: 'sluggish', label: 'Ağır', info: 'Kara birlikleri daha yavaş.', cost: -2, effects: { mobility: -150 } },
  { id: 'sensitive', label: 'Hassas', info: 'Sıcaklık toleransı ±10 K dar.', cost: -2, effects: { toleranceK: -10 } },
  { id: 'voracious', label: 'Obur', info: 'Besin ihtiyacı %20 fazla.', cost: -1, effects: { foodNeed: 200 } },
];

export const INCOMPATIBLE_TRAITS: readonly (readonly [string, string])[] = [
  ['hardy', 'fragile'],
  ['nimble', 'sluggish'],
  ['adaptable', 'sensitive'],
  ['frugal', 'voracious'],
];

/** Point budget of the optional balanced point system (F2-04). */
export const POINT_BUDGET = 6;
export const MAX_TRAITS = 4;

export interface SpeciesDesign {
  name: string;
  /** Display colour (#rrggbb), part of the appearance template. */
  color: string;
  biochem: Biochem;
  solvent: Solvent;
  metabolism: Metabolism;
  /** Heterotrophs only (null otherwise). */
  diet: Diet | null;
  habitat: Habitat;
  anatomy: Anatomy;
  /** Life-cycle profile (F3.0-03; designs made before F3.0 load as 'balanced'). */
  lifecycle: Lifecycle;
  traits: string[];
  /** Balanced point system on (default) or off (F2-04). */
  pointBudget: boolean;
  /** Fantasy options: none exist in this version, so this must be false (F2-04). */
  fantasy: false;
}

export const DESIGN_KEYS = ['name', 'color', 'biochem', 'solvent', 'metabolism', 'diet', 'habitat', 'anatomy', 'lifecycle', 'traits', 'pointBudget', 'fantasy'] as const;

/** Neutral default: every effect at its base value (used for classic worlds and worlds made before F2.0). */
export const DEFAULT_SPECIES: SpeciesDesign = {
  name: 'Yerliler',
  color: '#4fc3f7',
  biochem: 'carbon',
  solvent: 'water',
  metabolism: 'heterotroph',
  diet: 'omnivore',
  habitat: 'terrestrial',
  anatomy: { plan: 'bilateralHorizontal', size: 'medium', covering: 'skin', head: 'compact', senses: 'eyes', eyes: 2, manipulator: 'hands', arms: 2, legs: 4, fins: 0, wings: 0, tentacles: 0, digger: false, tail: 'short' },
  lifecycle: 'balanced',
  traits: [],
  pointBudget: true,
  fantasy: false,
};

const find = <T extends string>(list: readonly Choice<T>[], id: T): Choice<T> | undefined => list.find((c) => c.id === id);

export function trait(id: string): Trait | undefined {
  return TRAITS.find((t) => t.id === id);
}

export interface EffectSource {
  source: string;
  cost: number;
  effects: EffectDelta;
}

/** Every source of points and effects, for the editor's breakdown and the report. Call on validated designs. */
export function effectSources(d: SpeciesDesign): EffectSource[] {
  const a = d.anatomy;
  const out: EffectSource[] = [];
  const push = (source: string, c: { cost: number; effects: EffectDelta } | undefined) => {
    if (c) out.push({ source, cost: c.cost, effects: c.effects });
  };
  push(`baz: ${BIOCHEM_LABEL[d.biochem]}`, BIOCHEM_EFFECTS[d.biochem]);
  push(`çözücü: ${SOLVENT_LABEL[d.solvent]}`, SOLVENT_EFFECTS[d.solvent]);
  push(`metabolizma: ${METABOLISM_EFFECTS[d.metabolism].label}`, METABOLISM_EFFECTS[d.metabolism]);
  if (d.metabolism === 'heterotroph' && d.diet) push(`beslenme: ${DIET_EFFECTS[d.diet].label}`, DIET_EFFECTS[d.diet]);
  push(`gövde: ${PLAN_LIMITS[a.plan].label}`, PLAN_LIMITS[a.plan]);
  push(`boyut: ${find(SIZE_CHOICES, a.size)?.label ?? '?'}`, find(SIZE_CHOICES, a.size));
  push(`örtü: ${find(COVERING_CHOICES, a.covering)?.label ?? '?'}`, find(COVERING_CHOICES, a.covering));
  push(`baş: ${find(HEAD_CHOICES, a.head)?.label ?? '?'}`, find(HEAD_CHOICES, a.head));
  push(`duyu: ${find(SENSE_CHOICES, a.senses)?.label ?? '?'}`, find(SENSE_CHOICES, a.senses));
  push(`tutucu: ${find(MANIPULATOR_CHOICES, a.manipulator)?.label ?? '?'}`, find(MANIPULATOR_CHOICES, a.manipulator));
  push(`kuyruk: ${find(TAIL_CHOICES, a.tail)?.label ?? '?'}`, find(TAIL_CHOICES, a.tail));
  push('uzuv sayıları', countEffects(a));
  for (const t of d.traits) push(`özellik: ${trait(t)?.label ?? t}`, trait(t));
  return out;
}

/** Points spent (anatomy + traits; chemistry, solvent and diet are free choices with trade-offs). */
export function pointsUsed(d: SpeciesDesign): number {
  let p = 0;
  for (const s of effectSources(d)) p += s.cost;
  return p;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Effects of a (valid) design. The neutral default gives NEUTRAL_EFFECTS exactly. */
export function speciesEffects(d: SpeciesDesign): Readonly<Effects> {
  const hit = effectCache.get(d);
  if (hit && sameDesign(hit.of, d)) return hit.e;
  const e = Object.freeze(computeEffects(d));
  effectCache.set(d, { of: { ...d, anatomy: { ...d.anatomy }, traits: [...d.traits] }, e });
  return e;
}
/** Asked for in nearly every rule of the hour; the editor changes designs in place, so the inputs are compared. */
const effectCache = new WeakMap<SpeciesDesign, { of: SpeciesDesign; e: Readonly<Effects> }>();
function sameDesign(a: SpeciesDesign, b: SpeciesDesign): boolean {
  if (a.biochem !== b.biochem || a.solvent !== b.solvent || a.metabolism !== b.metabolism || a.diet !== b.diet || a.traits.length !== b.traits.length) return false;
  for (const k in b.anatomy) if (a.anatomy[k as keyof Anatomy] !== b.anatomy[k as keyof Anatomy]) return false;
  for (let i = 0; i < b.traits.length; i++) if (a.traits[i] !== b.traits[i]) return false;
  return true;
}
function computeEffects(d: SpeciesDesign): Effects {
  const e: Effects = { ...NEUTRAL_EFFECTS };
  for (const s of effectSources(d)) for (const k of Object.keys(s.effects) as (keyof Effects)[]) e[k] += s.effects[k]!;
  for (const k of Object.keys(EFFECT_RANGE) as (keyof Effects)[]) e[k] = clamp(e[k], EFFECT_RANGE[k][0], EFFECT_RANGE[k][1]);
  return e;
}

/** What the body can do physically (independent of where the species can live). */
export function locomotion(a: Anatomy): { walk: boolean; swim: boolean; fly: boolean } {
  const minLegs = a.plan === 'radial' ? 3 : 2;
  return {
    walk: a.legs >= minLegs || a.tentacles >= 2,
    swim: a.fins >= 2 || a.tentacles >= 2 || a.tail === 'fluke',
    fly: a.wings >= 2 && a.size !== 'large',
  };
}

/**
 * Where a species' surface units may go (F2.1-01): habitat says where it can
 * live, locomotion says how it moves. Wings are locomotion within an
 * atmosphere and never change the habitat; an aquatic species never leaves
 * the liquid, even with legs or wings.
 */
export function moves(d: SpeciesDesign): { land: boolean; liquid: boolean; fly: boolean } {
  const l = locomotion(d.anatomy);
  return {
    land: d.habitat !== 'aquatic' && l.walk,
    liquid: (d.habitat === 'aquatic' || d.habitat === 'amphibious') && l.swim,
    fly: d.habitat !== 'aquatic' && l.fly,
  };
}

/** Comfortable surface temperature band (K) of the species. */
export function comfortBand(d: SpeciesDesign): [number, number] {
  const [lo, hi] = SOLVENT_LIFE_K[d.solvent];
  const t = speciesEffects(d).toleranceK;
  const liq = SOLVENT_LIQUID_K[d.solvent];
  return [Math.max(liq[0], lo - t), Math.min(liq[1], hi + t)];
}

export interface Validation {
  errors: string[];
  warnings: string[];
}

const HEX = /^#[0-9a-f]{6}$/;

function validateAnatomy(raw: unknown, errors: string[]): void {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    errors.push('anatomi eksik');
    return;
  }
  const a = raw as Record<string, unknown>;
  const before = errors.length;
  for (const k of Object.keys(a)) if (!(ANATOMY_KEYS as readonly string[]).includes(k)) errors.push(`bilinmeyen anatomi alanı: ${k}`);
  const oneOf = (k: string, list: readonly string[]) => {
    if (!list.includes(a[k] as string)) errors.push(`${k} için geçersiz değer: ${String(a[k])}`);
  };
  oneOf('plan', BODY_PLANS);
  oneOf('size', SIZES);
  oneOf('covering', COVERINGS);
  oneOf('head', HEADS);
  oneOf('senses', SENSES);
  oneOf('manipulator', MANIPULATORS);
  oneOf('tail', TAILS);
  if (typeof a.digger !== 'boolean') errors.push('kazıcı açık/kapalı olmalı');
  for (const k of COUNT_SLOTS) if (!Number.isSafeInteger(a[k]) || (a[k] as number) < 0) errors.push(`${COUNT_LABEL[k]} sayısı negatif olmayan bir tam sayı olmalı`);
  if (errors.length > before) return;
  const an = a as unknown as Anatomy;
  const lim = PLAN_LIMITS[an.plan];
  for (const k of COUNT_SLOTS) if (!lim.counts[k].includes(an[k])) errors.push(`${lim.label} gövdede ${COUNT_LABEL[k].toLowerCase()} sayısı ${lim.counts[k].join('/')} olabilir (seçilen ${an[k]})`);
  if (!lim.heads.includes(an.head)) errors.push(`${lim.label} gövdede baş seçeneği: ${lim.heads.join('/')}`);
  if (!lim.tails.includes(an.tail)) errors.push(`${lim.label} gövdede kuyruk seçeneği: ${lim.tails.join('/')}`);
  if (an.senses === 'eyes' && an.eyes === 0) errors.push('görme duyusu için en az bir göz gerekir');
  if (an.manipulator === 'hands' && an.arms === 0) errors.push('eller için kol gerekir');
  if (an.manipulator === 'grasping' && an.arms === 0 && an.tentacles === 0) errors.push('kavrayıcı tutucu için kol veya dokunaç gerekir');
  if (an.manipulator === 'mandibles' && an.head === 'none' && an.plan !== 'radial') errors.push('çeneler için baş gerekir');
  if (an.wings > 0 && an.size === 'large') errors.push('büyük gövde kanatla uçamaz: kanatları kaldır veya boyutu küçült');
  const l = locomotion(an);
  if (!l.walk && !l.swim && !l.fly) errors.push('tür hiçbir şekilde hareket edemiyor: bacak, yüzgeç, dokunaç veya kanat ekle');
}

/**
 * Validate an untrusted design (pregame, templates, saves, network). Errors
 * make the design unusable; warnings are shown to the player.
 */
export function validateSpecies(raw: unknown): Validation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { errors: ['tür verisi bir nesne değil'], warnings };
  const d = raw as Record<string, unknown>;
  for (const k of Object.keys(d)) if (!(DESIGN_KEYS as readonly string[]).includes(k)) errors.push(`bilinmeyen alan: ${k}`);
  if (typeof d.name !== 'string' || d.name.trim().length === 0 || d.name.length > 32) errors.push('ad 1–32 karakter olmalı');
  if (typeof d.color !== 'string' || !HEX.test(d.color)) errors.push('renk #rrggbb biçiminde olmalı');
  if (!BIOCHEMS.includes(d.biochem as Biochem)) errors.push(`bilinmeyen biyokimya: ${String(d.biochem)}`);
  if (!SOLVENTS.includes(d.solvent as Solvent)) errors.push(`bilinmeyen çözücü: ${String(d.solvent)}`);
  if (!METABOLISMS.includes(d.metabolism as Metabolism)) errors.push(`bilinmeyen metabolizma: ${String(d.metabolism)}`);
  if (d.metabolism === 'heterotroph' ? !DIETS.includes(d.diet as Diet) : d.diet !== null)
    errors.push(d.metabolism === 'heterotroph' ? 'heterotrof için beslenme biçimi seçilmeli (otçul/etçil/hepçil)' : 'beslenme biçimi yalnızca heterotroflar için seçilir');
  if (!HABITATS.includes(d.habitat as Habitat)) errors.push(`bilinmeyen yaşam alanı: ${String(d.habitat)}`);
  if (!LIFECYCLES.includes(d.lifecycle as Lifecycle)) errors.push(`bilinmeyen yaşam döngüsü: ${String(d.lifecycle)}`);
  if (typeof d.pointBudget !== 'boolean') errors.push('puan sistemi açık/kapalı olmalı');
  if (d.fantasy !== false) errors.push('fantastik seçenekler bu sürümde yok; kapalı olmalı');
  validateAnatomy(d.anatomy, errors);
  const traits = d.traits;
  if (!Array.isArray(traits) || !traits.every((t) => typeof t === 'string')) errors.push('özellikler bir metin listesi olmalı');
  else {
    if (new Set(traits).size !== traits.length) errors.push('aynı özellik iki kez seçilmiş');
    if (traits.length > MAX_TRAITS) errors.push(`en fazla ${MAX_TRAITS} özellik seçilebilir`);
    for (const t of traits) if (!trait(t)) errors.push(`bilinmeyen özellik: ${t}`);
    for (const [a, b] of INCOMPATIBLE_TRAITS) if (traits.includes(a) && traits.includes(b)) errors.push(`${trait(a)!.label} ve ${trait(b)!.label} birlikte seçilemez`);
  }
  if (errors.length) return { errors, warnings };
  const s = raw as SpeciesDesign;
  if (!BIOCHEM_SOLVENTS[s.biochem].includes(s.solvent)) errors.push(`${BIOCHEM_LABEL[s.biochem]} biyokimya ${SOLVENT_LABEL[s.solvent]} çözücüsüyle uyumsuz (oyun kuralı)`);
  if (s.metabolism === 'phototroph' && s.habitat === 'subterranean') errors.push('yer altında yaşayan bir tür ışıkla beslenemez (fotosentez)');
  const l = locomotion(s.anatomy);
  if (s.habitat === 'terrestrial' && !l.walk) errors.push('karasal bir tür karada yürüyebilmeli: bacak veya dokunaç ekle (yüzgeç ve kanat tek başına yetmez)');
  if (s.habitat === 'subterranean' && !l.walk) errors.push('yer altında yaşayan bir tür yürüyebilmeli');
  if (s.habitat === 'aquatic' && !l.swim) errors.push('sucul bir tür yüzebilmeli: yüzgeç, dokunaç veya yüzgeçli kuyruk ekle');
  if (s.habitat === 'amphibious' && !l.swim && !l.walk) errors.push('amfibik bir tür yüzebilmeli veya yürüyebilmeli');
  if (s.pointBudget && pointsUsed(s) > POINT_BUDGET) errors.push(`puan bütçesi aşıldı: ${pointsUsed(s)}/${POINT_BUDGET}`);
  if (errors.length) return { errors, warnings };
  if (s.habitat === 'amphibious' && !l.walk) warnings.push('Amfibik tür yürüyemiyor: karaya çıkamaz (yalnızca sıvıda hareket eder).');
  if (s.habitat === 'amphibious' && !l.swim) warnings.push('Amfibik tür yüzemiyor: sıvıya giremez.');
  if (s.habitat === 'subterranean' && !s.anatomy.digger) warnings.push('Kazıcı uzuv yok: yer altı kazısı daha yavaş ve pahalı ilerler.');
  if (s.habitat === 'aquatic' && (s.anatomy.legs > 0 || s.anatomy.wings > 0)) warnings.push('Sucul tür bacak veya kanatla da karaya çıkamaz.');
  if (SPECULATIVE_BIOCHEMS.includes(s.biochem)) warnings.push(`${BIOCHEM_LABEL[s.biochem]} biyokimya spekülatiftir (bilimsel olarak kanıtlanmamış).`);
  if (s.biochem === 'carbon' && s.solvent === 'methane') warnings.push('Metanda karbon yaşamı spekülatiftir.');
  if (!s.pointBudget) warnings.push('Puan sistemi kapalı: tür dengesiz olabilir.');
  return { errors, warnings };
}

// ---------------------------------------------------------------------------
// v1 (F2.0) designs: slot-based anatomy. Converted on template load and by the
// save v4 -> v5 migration (F2.1-01). The conversion keeps the v1 point cost
// of every part (tested); new parts get neutral defaults.

export interface DesignV1 {
  name: string;
  color: string;
  biochem: Biochem;
  solvent: Solvent;
  metabolism: Metabolism;
  habitat: Habitat;
  anatomy: { body: string; locomotion: string; manipulator: string; covering: string; senses: string };
  traits: string[];
  pointBudget: boolean;
  fantasy: false;
}

export function isDesignV1(raw: unknown): raw is DesignV1 {
  if (typeof raw !== 'object' || raw === null || 'diet' in raw) return false;
  const a = (raw as { anatomy?: unknown }).anatomy;
  return typeof a === 'object' && a !== null && typeof (a as { body?: unknown }).body === 'string';
}

/** Convert a v1 design (shape-checked by the caller; unknown parts become defaults and the result is validated by the caller). */
export function upgradeDesign(v1: DesignV1): SpeciesDesign {
  const o = v1.anatomy;
  const radial = o.body === 'radial';
  const plan: BodyPlan = radial ? 'radial' : o.body === 'segmented' ? 'segmented' : 'bilateralHorizontal';
  const a: Anatomy = { ...DEFAULT_SPECIES.anatomy, plan, head: radial ? 'none' : 'compact', tail: radial ? 'none' : 'short', eyes: radial ? 3 : 2, legs: 4, arms: radial ? 3 : 2 };
  if (o.locomotion === 'fins') {
    a.legs = 0;
    a.fins = radial ? 4 : 2;
  } else if (o.locomotion === 'tentacles') {
    a.legs = 0;
    a.tentacles = plan === 'segmented' ? 2 : 4;
  } else if (o.locomotion === 'wings') a.wings = radial ? 4 : 2;
  else if (o.locomotion === 'burrowing') a.digger = true;
  a.manipulator = o.manipulator === 'grasping' ? 'grasping' : o.manipulator === 'mandibles' ? 'mandibles' : 'hands';
  if (a.manipulator === 'mandibles') a.arms = 0;
  a.covering = (COVERINGS as readonly string[]).includes(o.covering) ? (o.covering as Covering) : 'skin';
  a.senses = (SENSES as readonly string[]).includes(o.senses) ? (o.senses as Sense) : 'eyes';
  // v1 'aquatic'/'amphibious' could swim with any locomotion: keep that with a fluke tail (or fins on radial bodies).
  if ((v1.habitat === 'aquatic' || v1.habitat === 'amphibious') && !locomotion(a).swim) {
    if (radial) a.fins = 3;
    else a.tail = 'fluke';
  }
  return {
    name: v1.name,
    color: v1.color,
    biochem: v1.biochem,
    solvent: v1.solvent,
    metabolism: v1.metabolism,
    diet: v1.metabolism === 'heterotroph' ? 'omnivore' : null,
    habitat: v1.habitat,
    anatomy: a,
    lifecycle: 'balanced',
    traits: [...v1.traits],
    pointBudget: v1.pointBudget,
    fantasy: false,
  };
}

/** Canonical key order of a design (templates and saves). */
export function canonicalDesign(d: SpeciesDesign): SpeciesDesign {
  const anatomy = Object.fromEntries(ANATOMY_KEYS.map((k) => [k, d.anatomy[k]])) as unknown as Anatomy;
  return { ...(Object.fromEntries(DESIGN_KEYS.map((k) => [k, d[k]])) as unknown as SpeciesDesign), anatomy, traits: [...d.traits] };
}

export const BIOCHEM_LABEL: Record<Biochem, string> = { carbon: 'Karbon', silicon: 'Silisyum', carbonSilicon: 'Karbon-silisyum melez', boron: 'Bor' };
export const SOLVENT_LABEL: Record<Solvent, string> = { water: 'Su', ammonia: 'Amonyak', methane: 'Metan', formamide: 'Formamid' };
export const METABOLISM_LABEL: Record<Metabolism, string> = { phototroph: 'Işıkla beslenen (fotosentez)', chemotroph: 'Kimyasal enerjiyle beslenen (kemosentez)', heterotroph: 'Başka canlılarla beslenen' };
export const DIET_LABEL: Record<Diet, string> = { herbivore: 'Otçul', carnivore: 'Etçil', omnivore: 'Hepçil' };
/**
 * Life-cycle choices (F3.0-03). Values are game assumptions in the central
 * life table (life.ts LIFECYCLE_RULES); listed here for the editor.
 */
export const LIFECYCLE_CHOICES: readonly { id: Lifecycle; label: string; info: string }[] = [
  { id: 'slow', label: 'Yavaş, uzun yaşam', info: 'Az yavru, uzun ömür: nüfusun çoğu çalışabilir ve kıtlığa dayanıklı; nüfus yavaş büyür.' },
  { id: 'balanced', label: 'Dengeli', info: 'Orta büyüme ve orta çalışan oranı. Referans değerler.' },
  { id: 'fast', label: 'Hızlı üreme', info: 'Çok yavru: nüfus hızlı büyür ve kayıpları çabuk telafi eder; bakmakla yükümlü kesim büyük, kıtlık daha sert vurur.' },
];
export const LIFECYCLE_LABEL: Record<Lifecycle, string> = { slow: 'Yavaş, uzun yaşam', balanced: 'Dengeli', fast: 'Hızlı üreme' };

export const HABITAT_LABEL: Record<Habitat, string> = { terrestrial: 'Karasal', aquatic: 'Sucul (sıvıda yaşar)', amphibious: 'Amfibik', subterranean: 'Yer altı' };

/** Integer cost after the species' build-cost modifier (rounded up; neutral 1000 keeps it exact). */
export function scaledCost(base: number, permille: number): number {
  return Math.ceil((base * permille) / 1000);
}
