/** Vehicle designs in words: shared by the simple screen, the advanced editor and the fleet list (no DOM). */
import { MATERIAL_LABEL } from '../sim/economy';
import { CLASS_PACE } from '../sim/pace';
import type { Material, MaterialMap, Quality4, VehicleClass } from '../sim/types';
import { CARRIER_LABEL, type VehicleStats } from '../sim/vehicles';

export const PCT = (v: number) => `%${Math.round(v / 10)}`;
/** What the quality of the materials did to a build, in the words of the four figures (empty at base quality). */
export function qualityText(q: Quality4 | undefined): string {
  if (!q) return '';
  return (['kütle', 'dayanım', 'ısı', 'kayıp'] as const).map((n, i) => (q[i] === 1000 ? '' : `${n} ${PCT(q[i]!)}`)).filter(Boolean).join(', ');
}
/** Ore, sand and biomass behind a bill; an estimate from the base recipes, never charged by itself. */
export function rawText(raw: MaterialMap): string {
  const list = (Object.entries(raw) as [Material, number][]).sort((a, b) => b[1] - a[1]).map(([m, v]) => `${(v / 10).toLocaleString('tr-TR')} ${MATERIAL_LABEL[m]}`);
  return list.length ? `Ham madde eşdeğeri (temel tariflerle tahmin, ayrıca ödenmez): ${list.join(', ')}` : '';
}
export function statsLine(s: VehicleStats, cls: VehicleClass, rel: number | null): string {
  const cost = Object.entries(s.cost)
    .map(([m, v]) => `${v} ${MATERIAL_LABEL[m as keyof typeof MATERIAL_LABEL] ?? m}`)
    .join(', ');
  return [
    rel === null ? null : `rol başarımı ${PCT(rel)}`,
    `Hız ${s.speedKmh * CLASS_PACE[cls]} km/oyun saati (Dünya boyu gövdede tam tur ~${(Math.round(10 * 40030 / (Math.max(1, s.speedKmh * CLASS_PACE[cls]) * 24)) / 10).toLocaleString('tr-TR')} gün)`,
    s.carrier ? `${CARRIER_LABEL[s.carrier]}: ${s.burn100}/100 km, depo ${s.fuelCap}` : 'itki yok',
    `menzil ${s.rangeKm} km`,
    s.cargoT ? `yük ${s.cargoT} t` : null,
    `görüş +${s.sight}`,
    s.sampler ? 'numune alır' : null,
    s.lifeCap ? `yaşam desteği ${s.lifeCap} sa` : null,
    `kütle ${s.massT.toLocaleString('tr-TR')} t`,
    `dayanım ${PCT(s.strength)}`,
    s.thermal ? 'ısı kalkanı' : `ısı sınırı ${s.heatK} K`,
    `maliyet: ${cost || '—'}`,
    `iş ${s.work}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
