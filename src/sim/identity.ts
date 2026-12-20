/**
 * Strategic identity of a species (F3.0-05, GEN-BIO-01..04): its strongest
 * advantages and costs, read from the same central tables the simulation
 * uses (speciesEffects, SPECIES_ECO, HABITAT_ECO, LIFECYCLE_RULES and the
 * home world's NATIVE_ECO). Nothing here changes a value: it only ranks the
 * real deviations from the reference, so the pregame summary can never
 * promise a bonus the game does not apply. Each table contributes each value
 * once (effects are summed and clamped in speciesEffects, never stacked here).
 */
import { HABITAT_ECO, NATIVE_ECO, SPECIES_ECO } from './ecology';
import { LIFECYCLE_RULES } from './life';
import { BIOCHEM_LABEL, HABITAT_LABEL, LIFECYCLE_LABEL, SOLVENT_LABEL, speciesEffects, type SpeciesDesign } from './species';
import type { Body } from './types';

export interface IdentityTrait {
  /** Stable key (for tests and UI roles). */
  key: string;
  /** Player-facing text with the real value. */
  text: string;
  /** Where it comes from (base, solvent, habitat, life cycle, home ecology, anatomy...). */
  source: string;
  /** Size of the deviation, permille of the reference (ranking only). */
  weight: number;
}

export interface Identity {
  strengths: IdentityTrait[];
  weaknesses: IdentityTrait[];
}

export const IDENTITY_MAX = 3;
/** Deviations smaller than this (permille) are not worth showing. */
const MIN_WEIGHT = 50;

const pct = (permille: number) => `%${Math.round(Math.abs(permille) / 10)}`;

/** All real deviations of a design (and its home world's native ecology), signed: positive = advantage. */
export function identityTraits(d: SpeciesDesign, home?: Body | null): { trait: IdentityTrait; good: boolean }[] {
  const out: { trait: IdentityTrait; good: boolean }[] = [];
  const add = (key: string, source: string, delta: number, better: string, worse: string, higherIsGood = true) => {
    if (Math.abs(delta) < MIN_WEIGHT) return;
    const good = higherIsGood ? delta > 0 : delta < 0;
    out.push({ trait: { key, source, weight: Math.abs(delta), text: `${good ? better : worse} ${pct(delta)}` }, good });
  };
  const e = speciesEffects(d);
  const src = `${BIOCHEM_LABEL[d.biochem]} + ${SOLVENT_LABEL[d.solvent]} + anatomi`;
  add('mobility', src, e.mobility - 1000, 'hızlı hareket', 'yavaş hareket');
  add('resilience', src, e.resilience, 'çarpmalara dayanıklı', 'çarpmalara hassas');
  add('buildCost', src, e.buildCost - 1000, 'ucuz inşa', 'pahalı inşa', false);
  add('foodNeed', src, e.foodNeed - 1000, 'az besin ihtiyacı', 'çok besin ihtiyacı', false);
  add('liquidNeed', src, e.liquidNeed - 1000, 'az yaşam sıvısı ihtiyacı', 'çok yaşam sıvısı ihtiyacı', false);
  add('perception', src, e.perception - 1000, 'keskin algı', 'zayıf algı');
  add('digCost', src, e.digCost - 1000, 'ucuz kazı', 'pahalı kazı', false);
  if (Math.abs(e.toleranceK) >= 3) out.push({ trait: { key: 'toleranceK', source: src, weight: Math.abs(e.toleranceK) * 20, text: e.toleranceK > 0 ? `geniş sıcaklık toleransı +${e.toleranceK} K` : `dar sıcaklık toleransı ${e.toleranceK} K` }, good: e.toleranceK > 0 });
  const se = SPECIES_ECO[d.biochem];
  const base = BIOCHEM_LABEL[d.biochem];
  add('growth', base, se.growth - 1000, 'hızlı nüfus artışı', 'yavaş nüfus artışı');
  add('stress', base, se.stress - 1000, 'kıtlığa dayanıklı', 'kıtlıkta çabuk zayıflar', false);
  add('upkeep', base, se.upkeep - 1000, 'ucuz bakım', 'pahalı bakım (daha çok bakım işçisi)', false);
  add('cultivation', base, se.cultivation - 1000, 'verimli tarım', 'zayıf tarım');
  const he = HABITAT_ECO[d.habitat];
  const hab = HABITAT_LABEL[d.habitat];
  add('exposure', hab, he.exposure - 1000, 'havaya az maruz', 'havaya çok maruz', false);
  add('liquidHarvest', hab, he.liquidHarvest > 0 ? he.liquidHarvest - 1000 : 0, 'sıvıda bol av/hasat', 'sıvıda zayıf hasat');
  if (he.landHarvest === 0) out.push({ trait: { key: 'landHarvest', source: hab, weight: 300, text: 'karada yabani hasat yok' }, good: false });
  if (he.liquidHarvest === 0 && d.habitat !== 'subterranean') out.push({ trait: { key: 'liquidHarvestNone', source: hab, weight: 150, text: 'denizden hasat yok' }, good: false });
  const lc = LIFECYCLE_RULES[d.lifecycle];
  const ref = LIFECYCLE_RULES.balanced;
  const lcs = LIFECYCLE_LABEL[d.lifecycle];
  add('lcGrowth', lcs, Math.round(((lc.growth10k - ref.growth10k) * 1000) / ref.growth10k), 'hızlı üreme', 'yavaş üreme');
  add('lcWork', lcs, Math.round(((lc.work - ref.work) * 1000) / ref.work), 'yüksek çalışan oranı', 'düşük çalışan oranı (çok bağımlı)');
  add('lcStress', lcs, lc.stress - ref.stress, 'kıtlığa sabırlı', 'kıtlık sert vurur', false);
  const life = home?.climate?.life;
  if (life) {
    const n = NATIVE_ECO[life];
    const src2 = `yerli ${BIOCHEM_LABEL[life].toLowerCase()} ekolojisi`;
    add('nativeRegrowth', src2, n.regrowth - 1000, 'hızlı yenilenen doğa', 'yavaş yenilenen doğa');
    add('nativeYield', src2, n.yield - 1000, 'besleyici yabani besin', 'besin değeri düşük yabani yaşam');
    add('nativeFragility', src2, n.fragility - 1000, 'dayanıklı toprak', 'kolay çölleşen toprak', false);
  }
  return out;
}

/** At most three strengths and three weaknesses, strongest first (ties by key; deterministic). */
export function strategicIdentity(d: SpeciesDesign, home?: Body | null): Identity {
  const all = identityTraits(d, home);
  const pick = (good: boolean) =>
    all
      .filter((x) => x.good === good)
      .map((x) => x.trait)
      .sort((a, b) => b.weight - a.weight || (a.key < b.key ? -1 : 1))
      .slice(0, IDENTITY_MAX);
  return { strengths: pick(true), weaknesses: pick(false) };
}
