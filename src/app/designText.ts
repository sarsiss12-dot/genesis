/** Vehicle designs in words: shared by the simple screen, the advanced editor and the fleet list (no DOM). */
import { MATERIAL_LABEL } from '../sim/economy';
import { CLASS_PACE } from '../sim/pace';
import type { Body, Material, MaterialMap, Quality4, VehicleClass, VehicleData } from '../sim/types';
import { figuresAt } from '../sim/design';
import { CLEAR_KM } from '../sim/flight';
import { envOf } from '../sim/physics';
import { workOf } from '../sim/pieces';
import { CARRIER_LABEL, PART, topKm, type Build, type VehicleStats } from '../sim/vehicles';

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
const GAIN = ['fuelCap', 'cargoT', 'sight', 'sampler', 'pressure', 'thermal', 'lifeCap', 'strength', 'heatK', 'scan'] as const satisfies readonly (keyof VehicleStats)[];
/** Extra working parts that cost and weigh but better no figure (a second eye sees no further than the best one). */
export function idleText(d: Build, body: Body | null = null): string {
  const all = figuresAt(d, body);
  const idle = [...new Set((d.pieces ?? []).filter((p) => workOf(p.part)).map((p) => p.part))].filter((id) => {
    const at = d.pieces!.findIndex((p) => p.part === id);
    const less = figuresAt({ ...d, pieces: d.pieces!.filter((_, k) => k !== at) }, body);
    // More wing: what it lifts, how high, and how slow it may fly.
    const f = all.flight;
    const g = less.flight;
    return GAIN.every((x) => Number(all[x]) <= Number(less[x])) && !(f && g && (f.ceilKm > g.ceilKm || f.slowKmh < g.slowKmh || (f.ok && !g.ok)));
  });
  return idle.length ? `Değer katmayan ek parça: ${idle.map((id) => PART.get(id)!.name).join(', ')}. Bedeli ve kütlesi yine sayılır.` : '';
}
const num = (v: number, d = 1) => v.toLocaleString('tr-TR', { maximumFractionDigits: d });
const km = (v: number) => num(v);
/** ARAÇ-TASARIM-3: does the design work on this world, and by which of its physics. `ok` null: nothing worth a word. */
export function fitText(s: VehicleStats, cls: VehicleClass, body: Body | null): { ok: boolean | null; text: string } {
  if (!body) return { ok: null, text: '' };
  const e = envOf(body);
  if (cls !== 'air') return Math.abs(e.g - 9.81) < 0.5 ? { ok: null, text: '' } : { ok: true, text: `${body.name}: yerçekimi ${num(e.g)} m/s². ${cls === 'land' ? 'Ağırlık, hız ve yakıtı etkiler.' : 'Suda ağırlığı kaldırma kuvveti taşır.'}` };
  const air = `${body.name}: g ${num(e.g)} m/s², hava ${num(e.rho, 3)} kg/m³ (${num(e.pMbar, 0)} mbar, ${Math.round(e.tempK)} K)`;
  const f = s.flight;
  if (!f) return { ok: null, text: air };
  if (!f.ok) return { ok: false, text: `✗ Uçuşa uygun değil: ${f.why}. ${air}. Taslak olarak saklanır, burada üretilmez.` };
  const high = body.sectors.filter((_, i) => topKm(body, i) + CLEAR_KM > f.ceilKm).length;
  const less = s.cargoT < s.holdT ? ` Bölme ${s.holdT} t alır, bu havada ${s.cargoT ? `${s.cargoT} t kaldırır` : 'dolu depoyla yük kaldıramaz'}.` : '';
  return { ok: true, text: `✓ Uçuşa uygun. ${air}.${high ? ` ${high} sektörün üstünden geçemez (tavan ${km(f.ceilKm)} km).` : ''}${less}` };
}
/** What a supply vehicle has aboard for others. */
export const cargoText = (v: Pick<VehicleData, 'cargo'>): string => (v.cargo ? `Yük: ${num(v.cargo.n / 1000)} ${v.cargo.kind === 'battery' ? 'MWh batarya' : `t ${CARRIER_LABEL[v.cargo.kind]}`}` : '');
export function statsLine(s: VehicleStats, cls: VehicleClass, rel: number | null): string {
  const cost = Object.entries(s.cost)
    .map(([m, v]) => `${v} ${MATERIAL_LABEL[m as keyof typeof MATERIAL_LABEL] ?? m}`)
    .join(', ');
  return [
    rel === null ? null : `rol başarımı ${PCT(rel)}`,
    !s.speedKmh ? null : `Hız ${s.speedKmh * CLASS_PACE[cls]} km/oyun saati (Dünya boyu gövdede tam tur ~${(Math.round(10 * 40030 / (Math.max(1, s.speedKmh * CLASS_PACE[cls]) * 24)) / 10).toLocaleString('tr-TR')} gün)`,
    s.carrier ? `${CARRIER_LABEL[s.carrier]}: ${s.burn100}/100 km, depo ${s.fuelCap}` : 'itki yok',
    `menzil ${s.rangeKm} km`,
    s.cargoT ? `yük ${s.cargoT} t` : null,
    s.fuelT ? `dolu ${(s.massT + s.fuelT).toLocaleString('tr-TR')} t` : null,
    `görüş +${s.sight}${s.cover ? `, iki yanda ${s.cover} sektör daha` : ''}`,
    s.sampler ? `numune alır${s.scan === 1000 ? '' : ` (analiz hızı ${PCT(s.scan)})`}` : null,
    s.aux > 1 ? `algılayıcılar ${s.aux} kWh/saat` : null,
    s.lifeCap ? `yaşam desteği ${s.lifeCap} sa` : null,
    s.flight?.ok ? `uçuş: seyir ${km(s.flight.cruiseKm)} km, tavan ${km(s.flight.ceilKm)} km, ${s.flight.slowKmh ? `en düşük hız ${s.flight.slowKmh} km/h` : 'havada asılı kalır'}, güç ${s.flight.needKw}/${s.flight.haveKw} kW, kalkış ${s.climb} birim` : null,
    `kütle ${s.massT.toLocaleString('tr-TR')} t`,
    `dayanım ${PCT(s.strength)}`,
    s.thermal ? 'ısı kalkanı' : `ısı sınırı ${s.heatK} K`,
    `maliyet: ${cost || '—'}`,
    `iş ${s.work}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
