/**
 * Architectural languages (F4.0-08). A style is a visual code only (no
 * mechanical effect): the player picks one in the pregame or gets the one
 * that suits the species' chemistry; AI species get a different one,
 * deterministically from their state.
 */
import { hash32 } from './biosphere';
import type { SpeciesDesign } from './species';
import { ARCH_STYLES, type ArchStyle } from './types';

export const ARCH_LABEL: Record<ArchStyle, { name: string; text: string }> = {
  shell: { name: 'Eklemli kabuk', text: 'basınca dayanıklı, birbirine eklenmiş taşıyıcı kabuk modülleri' },
  lattice: { name: 'Kıvrımlı kafes', text: 'hafif, örülmüş kafes kuleler ve köprüler' },
  strata: { name: 'Katmanlı mineral', text: 'kristalleşmiş mineral katmanlarından yığma kompozit gövdeler' },
  fiber: { name: 'Organik lif', text: 'büyütülmüş lif demetleri, kubbeler ve sarmal destekler' },
};

/** The style that suits a species by default (chemistry and habitat). */
export function defaultStyle(d: SpeciesDesign): ArchStyle {
  if (d.habitat === 'aquatic') return 'shell';
  if (d.biochem === 'silicon' || d.biochem === 'boron') return 'strata';
  if (d.biochem === 'carbonSilicon') return 'lattice';
  return 'fiber';
}

/** AI species: a style different from the player's, chosen by state index. */
export function aiStyle(player: ArchStyle, stateIndex: number): ArchStyle {
  const i = ARCH_STYLES.indexOf(player);
  return ARCH_STYLES[(i + 1 + (hash32(stateIndex, 31) % 3)) % ARCH_STYLES.length]!;
}
