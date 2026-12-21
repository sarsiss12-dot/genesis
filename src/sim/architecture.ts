/**
 * Architectural languages (F4.0-08). A style is a visual code only (no
 * mechanical effect): the player picks one in the pregame or gets the one
 * that suits the species' chemistry; AI species get a different one,
 * deterministically from their state.
 */
import { hash32 } from './biosphere';
import type { SpeciesDesign } from './species';
import type { ArchStyle } from './types';

export const ARCH_LABEL: Record<ArchStyle, { name: string; text: string }> = {
  shell: { name: 'Eklemli kabuk', text: 'basınca dayanıklı, birbirine eklenmiş taşıyıcı kabuk modülleri' },
  lattice: { name: 'Kıvrımlı kafes', text: 'hafif, örülmüş kafes kuleler ve köprüler' },
  strata: { name: 'Katmanlı mineral', text: 'kristalleşmiş mineral katmanlarından yığma kompozit gövdeler' },
  fiber: { name: 'Organik lif', text: 'büyütülmüş lif demetleri, kubbeler ve sarmal destekler' },
};

/**
 * HUD.1-04 style registry: the three accepted families of
 * docs/DESIGN_BUILDING_TEMPLATES.md. Stored style ids do not change (saves stay
 * valid): lattice = A Organik Kafes, strata = B Mineral Kompozit, shell = C
 * Basınç Kabukları. The fourth F4.0 style (fiber) is kept as a legacy variant
 * of family A: old saves load and draw it, new choices offer the three
 * families only. The registry is open for more families without renaming ids.
 */
export type StyleFamily = 'A' | 'B' | 'C';
export interface FamilySpec {
  id: StyleFamily;
  style: ArchStyle;
  name: string;
  text: string;
  /** Habitats the family suits (AI choice and the pregame hint). */
  suits: readonly SpeciesDesign['habitat'][];
}
export const STYLE_FAMILIES: readonly FamilySpec[] = [
  { id: 'A', style: 'lattice', name: 'A — Organik Kafes', text: 'kemik/lif kaburgalar, gergin zar örtüler, açık kafesler', suits: ['terrestrial', 'amphibious'] },
  { id: 'B', style: 'strata', name: 'B — Mineral Kompozit', text: 'katmanlı taş/kompozit bloklar, kalın duvarlar, gömülü ışık', suits: ['terrestrial', 'subterranean'] },
  { id: 'C', style: 'shell', name: 'C — Basınç Kabukları', text: 'basınca dayanıklı kabuk modülleri, dairesel geçitler; sıvı ve derin habitatlar', suits: ['aquatic', 'amphibious', 'subterranean'] },
];
/** Legacy styles and the family they belong to. */
export const LEGACY_STYLES: Readonly<Partial<Record<ArchStyle, StyleFamily>>> = { fiber: 'A' };
export function familyOf(style: ArchStyle): FamilySpec {
  const id = LEGACY_STYLES[style] ?? STYLE_FAMILIES.find((f) => f.style === style)!.id;
  return STYLE_FAMILIES.find((f) => f.id === id)!;
}
/** Styles offered for new choices (legacy ones are not). */
export const OFFERED_STYLES: readonly ArchStyle[] = STYLE_FAMILIES.map((f) => f.style);

/** The style that suits a species by default (chemistry and habitat). */
export function defaultStyle(d: SpeciesDesign): ArchStyle {
  if (d.habitat === 'aquatic') return 'shell';
  if (d.biochem === 'silicon' || d.biochem === 'boron') return 'strata';
  // F4.0 gave carbon species the fourth style (fiber); new worlds use its family A.
  return 'lattice';
}

/**
 * AI species (HUD.1-04): a family that suits its habitat, different from the
 * player's family where another suitable one exists; chosen by state index
 * among the suitable ones (deterministic, no RNG draw).
 */
export function aiStyle(player: ArchStyle, stateIndex: number, d?: SpeciesDesign): ArchStyle {
  const mine = familyOf(player).id;
  const suit = STYLE_FAMILIES.filter((f) => !d || f.suits.includes(d.habitat));
  const other = suit.filter((f) => f.id !== mine);
  const pool = other.length ? other : suit.length ? suit : STYLE_FAMILIES.filter((f) => f.id !== mine);
  return pool[hash32(stateIndex, 31) % pool.length]!.style;
}
