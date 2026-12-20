/**
 * Species model (F2.0-03): biochemistry, solvent, metabolism, habitat,
 * modular anatomy and optional passive traits, with a small number of
 * readable gameplay effects. Deterministic plain data (DEC-0021).
 *
 * Source of the option lists: DESIGN_ADDENDUM_01 (GEN-BIO-01..04: four
 * biochemistries, four solvents, four habitats, wings are locomotion, no
 * synthetic starting species) and DESIGN_ADDENDUM_07 (GEN-BIO-05: passive
 * traits with a point budget and incompatible pairs). The metabolism list and
 * the biochemistry x solvent table are NOT given by the design documents:
 * they are documented game assumptions (DEC-0021), marked as such in the UI.
 */

export const BIOCHEMS = ['carbon', 'silicon', 'carbonSilicon', 'boron'] as const;
export type Biochem = (typeof BIOCHEMS)[number];
export const SOLVENTS = ['water', 'ammonia', 'methane', 'formamide'] as const;
export type Solvent = (typeof SOLVENTS)[number];
/** ASSUMPTION (DEC-0021): energy source classes; not listed in the design documents. */
export const METABOLISMS = ['phototroph', 'chemotroph', 'heterotroph'] as const;
export type Metabolism = (typeof METABOLISMS)[number];
export const HABITATS = ['terrestrial', 'aquatic', 'amphibious', 'subterranean'] as const;
export type Habitat = (typeof HABITATS)[number];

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
}

type Partial0 = Partial<Effects>;

export interface Component {
  id: string;
  label: string;
  /** Short plain-language explanation shown in the editor. */
  info: string;
  cost: number;
  effects: Partial0;
  /** Movement abilities granted. Wings fly; they do not change the habitat. */
  moves?: readonly ('land' | 'liquid' | 'fly')[];
}

export interface Slot {
  id: SlotId;
  label: string;
  options: readonly Component[];
}

export const SLOT_IDS = ['body', 'locomotion', 'manipulator', 'covering', 'senses'] as const;
export type SlotId = (typeof SLOT_IDS)[number];

/** Modular anatomy: a few components per slot, each with limited effects (F2-01, partial). */
export const ANATOMY: readonly Slot[] = [
  {
    id: 'body',
    label: 'Gövde planı',
    options: [
      { id: 'bilateral', label: 'İki yanlı simetrik', info: 'Dengeli; etkisi yok.', cost: 0, effects: {} },
      { id: 'radial', label: 'Işınsal', info: 'Darbelere dayanıklı, yavaş.', cost: 1, effects: { resilience: 100, mobility: -100 } },
      { id: 'segmented', label: 'Halkalı', info: 'Esnek ve hızlı, daha kırılgan.', cost: 1, effects: { mobility: 100, resilience: -50 } },
    ],
  },
  {
    id: 'locomotion',
    label: 'Hareket',
    options: [
      { id: 'legs', label: 'Bacaklar', info: 'Karada yürür.', cost: 0, effects: {}, moves: ['land'] },
      { id: 'fins', label: 'Yüzgeçler', info: 'Sıvıda yüzer; karada hareket edemez.', cost: 0, effects: {}, moves: ['liquid'] },
      { id: 'tentacles', label: 'Dokunaçlar', info: 'Hem karada hem sıvıda, ama yavaş.', cost: 1, effects: { mobility: -100 }, moves: ['land', 'liquid'] },
      { id: 'wings', label: 'Kanatlar', info: 'Uçar: atmosferli dünyada sıvı ve engelleri aşar. Yaşam alanını değiştirmez.', cost: 2, effects: { mobility: 100 }, moves: ['land', 'fly'] },
      { id: 'burrowing', label: 'Kazıcı pençeler', info: 'Karada yürür; kazı ucuzlar.', cost: 1, effects: { buildCost: -50 }, moves: ['land'] },
    ],
  },
  {
    id: 'manipulator',
    label: 'Tutucu uzuv',
    options: [
      { id: 'hands', label: 'Eller', info: 'İnce iş; etkisi yok.', cost: 0, effects: {} },
      { id: 'grasping', label: 'Kavrayıcı dokunaçlar', info: 'Güçlü kavrama; inşa ucuzlar.', cost: 1, effects: { buildCost: -100 } },
      { id: 'mandibles', label: 'Çeneler', info: 'Kaba iş; inşa pahalılaşır.', cost: -1, effects: { buildCost: 100 } },
    ],
  },
  {
    id: 'covering',
    label: 'Örtü',
    options: [
      { id: 'skin', label: 'Deri', info: 'Etkisi yok.', cost: 0, effects: {} },
      { id: 'scales', label: 'Pullar', info: 'Sıcaklığa biraz daha dayanıklı.', cost: 1, effects: { toleranceK: 5 } },
      { id: 'shell', label: 'Kabuk', info: 'Darbelere dayanıklı, yavaş.', cost: 1, effects: { resilience: 150, mobility: -100 } },
      { id: 'mucus', label: 'Mukus zar', info: 'Hafif; sıcaklık toleransı dar.', cost: -1, effects: { toleranceK: -5 } },
    ],
  },
  {
    id: 'senses',
    label: 'Duyular',
    options: [
      { id: 'eyes', label: 'Gözler', info: 'Etkisi yok.', cost: 0, effects: {} },
      { id: 'echolocation', label: 'Ekolokasyon', info: 'Karanlıkta ve sıvıda yön bulur; biraz daha hızlı.', cost: 1, effects: { mobility: 50 } },
      { id: 'chemoreception', label: 'Kimyasal algı', info: 'Besini kolay bulur; besin ihtiyacı azalır.', cost: 1, effects: { foodNeed: -100 } },
    ],
  },
];

export interface Trait {
  id: string;
  label: string;
  info: string;
  /** Points: positive traits cost points, negative traits give points (GEN-BIO-05). */
  cost: number;
  effects: Partial0;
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
  habitat: Habitat;
  anatomy: Record<SlotId, string>;
  traits: string[];
  /** Balanced point system on (default) or off (F2-04). */
  pointBudget: boolean;
  /** Fantasy options: none exist in this version, so this must be false (F2-04). */
  fantasy: false;
}

/** Neutral default: every effect at its base value (used for worlds made before F2.0). */
export const DEFAULT_SPECIES: SpeciesDesign = {
  name: 'Yerliler',
  color: '#4fc3f7',
  biochem: 'carbon',
  solvent: 'water',
  metabolism: 'heterotroph',
  habitat: 'terrestrial',
  anatomy: { body: 'bilateral', locomotion: 'legs', manipulator: 'hands', covering: 'skin', senses: 'eyes' },
  traits: [],
  pointBudget: true,
  fantasy: false,
};

export function component(slot: SlotId, id: string): Component | undefined {
  return ANATOMY.find((s) => s.id === slot)?.options.find((o) => o.id === id);
}

export function trait(id: string): Trait | undefined {
  return TRAITS.find((t) => t.id === id);
}

/** Points spent (anatomy + traits). */
export function pointsUsed(d: SpeciesDesign): number {
  let p = 0;
  for (const slot of SLOT_IDS) p += component(slot, d.anatomy[slot])?.cost ?? 0;
  for (const t of d.traits) p += trait(t)?.cost ?? 0;
  return p;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Effects of a (valid) design. Neutral design -> mobility/buildCost/foodNeed 1000, the rest 0. */
export function speciesEffects(d: SpeciesDesign): Effects {
  const e: Effects = { mobility: 1000, resilience: 0, buildCost: 1000, toleranceK: 0, foodNeed: 1000 };
  const add = (x: Partial0) => {
    for (const k of Object.keys(x) as (keyof Effects)[]) e[k] += x[k]!;
  };
  for (const slot of SLOT_IDS) add(component(slot, d.anatomy[slot])?.effects ?? {});
  for (const t of d.traits) add(trait(t)?.effects ?? {});
  // Subterranean species dig for a living: excavation and buildings are cheaper underground (see excavateCost).
  e.mobility = clamp(e.mobility, 600, 1500);
  e.resilience = clamp(e.resilience, -300, 400);
  e.buildCost = clamp(e.buildCost, 700, 1300);
  e.toleranceK = clamp(e.toleranceK, -15, 25);
  e.foodNeed = clamp(e.foodNeed, 600, 1400);
  return e;
}

/** Movement abilities: from the habitat and the locomotion component. */
export function moves(d: SpeciesDesign): { land: boolean; liquid: boolean; fly: boolean } {
  const m = new Set(component('locomotion', d.anatomy.locomotion)?.moves ?? []);
  if (d.habitat === 'aquatic' || d.habitat === 'amphibious') m.add('liquid');
  return { land: m.has('land'), liquid: m.has('liquid'), fly: m.has('fly') };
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

/**
 * Validate an untrusted design (pregame, templates, saves, network). Errors
 * make the design unusable; warnings are shown to the player.
 */
export function validateSpecies(raw: unknown): Validation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { errors: ['tür verisi bir nesne değil'], warnings };
  const d = raw as Record<string, unknown>;
  if (typeof d.name !== 'string' || d.name.trim().length === 0 || d.name.length > 32) errors.push('ad 1–32 karakter olmalı');
  if (typeof d.color !== 'string' || !HEX.test(d.color)) errors.push('renk #rrggbb biçiminde olmalı');
  if (!BIOCHEMS.includes(d.biochem as Biochem)) errors.push(`bilinmeyen biyokimya: ${String(d.biochem)}`);
  if (!SOLVENTS.includes(d.solvent as Solvent)) errors.push(`bilinmeyen çözücü: ${String(d.solvent)}`);
  if (!METABOLISMS.includes(d.metabolism as Metabolism)) errors.push(`bilinmeyen metabolizma: ${String(d.metabolism)}`);
  if (!HABITATS.includes(d.habitat as Habitat)) errors.push(`bilinmeyen yaşam alanı: ${String(d.habitat)}`);
  if (typeof d.pointBudget !== 'boolean') errors.push('puan sistemi açık/kapalı olmalı');
  if (d.fantasy !== false) errors.push('fantastik seçenekler bu sürümde yok; kapalı olmalı');
  const anatomy = d.anatomy as Record<string, unknown> | undefined;
  if (typeof anatomy !== 'object' || anatomy === null || Array.isArray(anatomy)) errors.push('anatomi eksik');
  else {
    for (const k of Object.keys(anatomy)) if (!SLOT_IDS.includes(k as SlotId)) errors.push(`bilinmeyen anatomi yuvası: ${k}`);
    for (const slot of SLOT_IDS) if (typeof anatomy[slot] !== 'string' || !component(slot, anatomy[slot])) errors.push(`${slot} yuvası için geçersiz parça: ${String(anatomy[slot])}`);
  }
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
  const m = moves(s);
  if (s.habitat === 'terrestrial' && !m.land) errors.push('karasal bir tür karada hareket edebilmeli (yüzgeç tek başına yetmez)');
  if (s.habitat === 'subterranean' && !m.land) errors.push('yer altında yaşayan bir tür karada hareket edebilmeli');
  if (s.pointBudget && pointsUsed(s) > POINT_BUDGET) errors.push(`puan bütçesi aşıldı: ${pointsUsed(s)}/${POINT_BUDGET}`);
  if (SPECULATIVE_BIOCHEMS.includes(s.biochem)) warnings.push(`${BIOCHEM_LABEL[s.biochem]} biyokimya spekülatiftir (bilimsel olarak kanıtlanmamış).`);
  if (s.biochem === 'carbon' && s.solvent === 'methane') warnings.push('Metanda karbon yaşamı spekülatiftir.');
  if (!s.pointBudget) warnings.push('Puan sistemi kapalı: tür dengesiz olabilir.');
  return { errors, warnings };
}

export const BIOCHEM_LABEL: Record<Biochem, string> = { carbon: 'Karbon', silicon: 'Silisyum', carbonSilicon: 'Karbon-silisyum melez', boron: 'Bor' };
export const SOLVENT_LABEL: Record<Solvent, string> = { water: 'Su', ammonia: 'Amonyak', methane: 'Metan', formamide: 'Formamid' };
export const METABOLISM_LABEL: Record<Metabolism, string> = { phototroph: 'Işıkla beslenen (fotosentez)', chemotroph: 'Kimyasal enerjiyle beslenen (kemosentez)', heterotroph: 'Başka canlılarla beslenen' };
export const HABITAT_LABEL: Record<Habitat, string> = { terrestrial: 'Karasal', aquatic: 'Sucul (sıvıda yaşar)', amphibious: 'Amfibik', subterranean: 'Yer altı' };

/** Integer cost after the species' build-cost modifier (rounded up; neutral 1000 keeps it exact). */
export function scaledCost(base: number, permille: number): number {
  return Math.ceil((base * permille) / 1000);
}
