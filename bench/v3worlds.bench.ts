/**
 * ARAÇ-TASARIM-3: one errand on many worlds. The same ready designs on low and high g, thin and thick air and none: what they
 * do, what the errand takes and what cannot be done at all. Computed by the rules of the game, nothing is played.
 * Errands: a scout to ground 2,000 km away and back; a carrier with its full load 500 km out and empty back.
 * Usage: OUT=x.md npx vitest run --config bench/vitest.config.ts bench/v3worlds.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { envOf } from '../src/sim/physics';
import { VALUE } from '../src/sim/processes';
import { designOn, template, wearOf } from '../src/sim/vehicles';
import type { Body, Material, VehicleClass, VehicleParts, VehicleRole, VehicleStyle } from '../src/sim/types';

const ball = (radiusKm: number, pressureMbar: number, tempK = 288) => ({ id: 3, radiusKm, surfaceKind: 'rocky', atmosphereKm: pressureMbar > 0 ? 100 : 0, climate: { tempK, pressureMbar, fluxPermille: 1000, liquid: pressureMbar > 0 ? 'water' : null }, sectors: [] }) as unknown as Body;
const WORLDS: [string, Body][] = [
  ['ana gezegen boyu', ball(6371, 1000)],
  ['düşük g', ball(2500, 1000)],
  ['yüksek g', ball(9500, 1000)],
  ['ince hava', ball(6371, 300)],
  ['çok ince hava', ball(6371, 100)],
  ['yoğun hava', ball(6371, 5000)],
  ['düşük g, ince hava', ball(2500, 100)],
  ['yüksek g, yoğun hava', ball(9500, 5000)],
  ['vakum', ball(1737, 0, 250)],
];
const D: [string, VehicleClass, VehicleRole, VehicleStyle, Partial<VehicleParts>?][] = [
  ['mekanik kara', 'land', 'scout', 'mechanical'], ['mekanik sucul', 'sub', 'scout', 'mechanical'], ['mekanik sabit kanat', 'air', 'scout', 'mechanical'],
  ['mekanik rotor, yoğun hücre', 'air', 'scout', 'mechanical', { drive: 'm_rotor', power: 'm_cells_d' }], ['mekanik jet', 'air', 'scout', 'mechanical', { drive: 'm_jet', power: 'm_engine' }],
  ['biyoorganik kara', 'land', 'scout', 'biological'], ['biyoorganik sucul', 'sub', 'scout', 'biological'], ['biyoorganik kanat', 'air', 'scout', 'biological'], ['biyoorganik çırpan', 'air', 'scout', 'biological', { drive: 'b_beat' }],
  ['mekanik kara yük', 'land', 'transport', 'mechanical'], ['mekanik hava yük', 'air', 'transport', 'mechanical'], ['biyoorganik kara yük', 'land', 'transport', 'biological'], ['biyoorganik hava yük', 'air', 'transport', 'biological'],
];
const UNIT = { battery: 'kWh', solvent: 'kg sıvı', fuel: 'kg yakıt', biomass: 'kg biyokütle' } as Record<string, string>;
const n0 = (v: number) => Math.round(v).toLocaleString('tr-TR');

it('worlds', () => {
  const out = ['# Dünyalara göre görev ve menzil', '', 'Oyunun kurallarıyla hesaplandı, oynanmadı. Hazır tasarımlar, temel malzeme, tam depo.', '', '| Dünya | Yarıçap km | g m/s² | Basınç mbar | Hava kg/m³ |', '|---|---:|---:|---:|---:|'];
  for (const [n, b] of WORLDS) { const e = envOf(b); out.push(`| ${n} | ${n0(b.radiusKm)} | ${e.g.toFixed(1).replace('.', ',')} | ${n0(e.pMbar)} | ${e.rho.toFixed(2).replace('.', ',')} |`); }
  out.push('', '**Görev, keşif:** 2.000 km ötedeki yere gidip dönmek (4.000 km). **Görev, yük:** tam yükü 500 km öteye bırakıp boş dönmek.', '"Ara ikmal" yoldaki en az ikmal sayısıdır. Aşınma binde: 1.000 olunca araç tamamen yıpranmıştır.');
  for (const [n, cls, role, style, extra] of D) {
    const parts = { ...template(cls, role, style), ...extra };
    const bill = designOn({ parts, style }, WORLDS[0]![1]).cost;
    const cost = (Object.entries(bill) as [Material, number][]).reduce((a, [m, t]) => a + VALUE[m] * t, 0);
    out.push('', `### ${n} (göreli maliyet ${cost})`, '', '| Dünya | Hız km/sa | Menzil km | Tavan km | Görev süresi sa | Görev enerjisi | Ara ikmal | Aşınma ‰ | Yük t |', '|---|---:|---:|---:|---:|---|---:|---:|---:|');
    for (const [w, b] of WORLDS) {
      const s = designOn({ parts, style }, b);
      if (cls === 'sub' && !b.climate!.liquid) { out.push(`| ${w} | — | — | — | deniz yok | | | | |`); continue; }
      if (cls === 'air' && !s.flight?.ok) { out.push(`| ${w} | — | — | — | uçmaz: ${s.flight?.why ?? ''} | | | | |`); continue; }
      const km = role === 'transport' ? 1000 : 4000;
      const laden = role === 'transport' ? designOn({ parts, style }, b, undefined, s.cargoT) : s;
      // The way out with everything aboard, the way home without the load.
      const burn = ((laden.burn100 + s.burnDry) / 2) * (km / 100) + 2 * s.climb;
      const hours = role === 'transport' ? 500 / laden.speedKmh + 500 / s.speedKmh : km / s.speedKmh;
      out.push(`| ${w} | ${s.speedKmh} | ${n0(s.rangeKm)} | ${s.flight ? s.flight.ceilKm.toString().replace('.', ',') : '—'} | ${n0(hours)} | ${n0(burn)} ${UNIT[s.carrier ?? ''] ?? s.carrier} | ${Math.max(0, Math.ceil(km / Math.max(1, laden.rangeKm)) - 1)} | ${n0((wearOf(s, cls, b.climate!.tempK) * km) / 1000)} | ${s.cargoT || '—'} |`);
    }
  }
  writeFileSync(process.env.OUT ?? 'v3worlds.md', out.join('\n') + '\n');
});
