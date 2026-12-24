/**
 * LOJİSTİK-1.1 (DEC-0113): what every carrier of a natural AI colony was bought for and what it really brought back. For each:
 * the advice on the day of its order, then its tonnes, kilometres, people's hours saved, what it burnt, and the days its price
 * takes at that rate. Also tonnes and tonne-kilometres by teams and by vehicles, their cost, waiting and delivery.
 * Usage: KIND=land POP=50000 SEED=l1-a DAYS=60 OUT=x.txt npx vitest run --config bench/vitest.config.ts bench/l11pay.bench.ts
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { carrierOptions } from '../src/sim/carriers';
import { billOf, footH, LABOUR_MP, pricesOf, tripCost } from '../src/sim/freight';
import { roadsOf, tileKm } from '../src/sim/haul';
import { colonyFlows } from '../src/sim/life';
import { findBody } from '../src/sim/orbit';
import { VALUE } from '../src/sim/processes';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import type { Material } from '../src/sim/types';
import { figuresOf, statsOn } from '../src/sim/vehicles';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
const sum = (m?: object) => Object.values(m ?? {}).reduce((a: number, v) => a + (v as number), 0);
it('pay', () => {
  const e = process.env;
  const [kind, pop, seed, days] = [e.KIND ?? 'land', Number(e.POP ?? 50000), e.SEED ?? 'l1-a', Number(e.DAYS ?? 60)];
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: KINDS[kind]!, demoAssets: false, homeworld: 'fitted', ...(process.env.STYLE ? { vehicleStyle: process.env.STYLE as 'biological' } : {}), startPopulation: pop });
  const st = s.state.states[0]!;
  s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const col = st.life!.colonies[0]!;
  const b = findBody(s.state, col.bodyId)!;
  interface One { born: number; cls: string; advice: string; t: number; ph: number; cut: number; last: number; cost: number; km: number; burn: number; ways: Record<string, number> }
  const fleet = new Map<number, One>();
  const asked: { day: number; text: string }[] = [];
  const seen = new Set<number>();
  const gone = new Set<number>();
  const sums = { teamT: 0, teamTkm: 0, vehT: 0, vehTkm: 0, crewH: 0, energyMp: 0 };
  const waits: number[] = [];
  let finals = 0;
  for (let h = 1; h <= days * 24; h++) {
    const before = carrierOptions(s.state, st, b, col)?.sort((x, y) => x.days - y.days) ?? [];
    const known = new Set((col.finals ?? []).map((f) => f.id));
    s.run(60);
    for (const f of col.finals ?? []) if (!known.has(f.id) && f.role === 'transport') {
      finals++;
      const o = before.find((x) => x.cls === f.cls) ?? before[0];
      asked.push({ day: h / 24, text: `gün ${(h / 24).toFixed(1)} emir ${f.cls}: ${o ? `${o.tpl} ${o.tpd} t/gün ${o.people} kişi ${o.days} gün, var ${o.have} (${o.why})` : 'hesap yok'}` });
    }
    const f = colonyFlows(s.state, st, col);
    const p = pricesOf(col, f.idle, f.workforce);
    for (const u of s.state.units) if (u.owner === st.id && u.vehicle?.look && figuresOf(b, u.vehicle).holdT > 0 && !fleet.has(u.id)) fleet.set(u.id, { born: h, cls: u.vehicle.look.cls, advice: asked.shift()?.text ?? 'taşıma emri yok', t: 0, ph: 0, cut: 0, last: h, cost: billOf(p, statsOn(u.vehicle.look, b).cost), km: u.vehicle.km, burn: 0, ways: {} });
    for (const [id, o] of fleet) {
      const u = s.state.units.find((x) => x.id === id);
      if (!u) { gone.add(id); continue; }
      const st0 = statsOn(u.vehicle!.look, b);
      const km = u.vehicle!.km - o.km;
      if (km > 0) {
        const need = (km / tileKm(b)) * ((st0.burn100 * tileKm(b)) / 100);
        const c = tripCost(p, st0, u.vehicle!.look.cls, need, km, b.climate?.tempK);
        o.burn += c;
        sums.energyMp += c;
      }
      o.km = u.vehicle!.km;
    }
    const roads = roadsOf(s.state, b, st.id);
    for (const l of col.loads ?? []) {
      if (l.teams) sums.crewH += l.teams * 10;
      if (l.leave === undefined || l.step !== 'way' || l.a === l.b || seen.has(l.id)) continue;
      seen.add(l.id);
      const t = sum(l.stock);
      waits.push((l.leave - l.born) / 60);
      const d = roads(l.a, l.b);
      const n = b.sectors.length;
      const km = Math.min((l.a - l.b + n) % n, (l.b - l.a + n) % n) * tileKm(b);
      if (l.unit === undefined) { sums.teamT += t; sums.teamTkm += t * km; continue; }
      sums.vehT += t;
      sums.vehTkm += t * km;
      const o = fleet.get(l.unit);
      if (!o) continue;
      o.t += t;
      o.last = h;
      o.ways[`${l.a}>${l.b}${d === null ? '!' : ''}`] = (o.ways[`${l.a}>${l.b}${d === null ? '!' : ''}`] ?? 0) + t;
      if (d === null) o.cut += t;
      else o.ph += t * footH(b, d)!;
    }
  }
  waits.sort((x, y) => x - y);
  const q = (x: number) => (waits.length ? Math.round(waits[Math.min(waits.length - 1, Math.floor(waits.length * x))]! * 10) / 10 : null);
  const lost = Object.values(col.lost ?? {}).reduce((a, m) => a + sum(m as object), 0);
  const road = (col.loads ?? []).reduce((a, l) => a + (l.a !== l.b ? sum(l.stock) : 0), 0);
  const out = [`== ${kind}/${pop}/${seed} ${days} gün, karo ${Math.round(tileKm(b))} km · ekip ${sums.teamT} t, ${Math.round(sums.teamTkm / 1000)} bin ton-km, ${sums.crewH} kişi-saat · araç ${sums.vehT} t, ${Math.round(sums.vehTkm / 1000)} bin ton-km, yakıt ve aşınma ${Math.round(sums.energyMp / 1000)} puan (= ${Math.round(sums.energyMp / LABOUR_MP)} kişi-saat) · bekleme p50 ${q(0.5)} p95 ${q(0.95)} sa · yolda ${road} t, kayıp ${lost} t · taşıyıcı emri ${finals}, taşıyıcı ${fleet.size}`];
  for (const [id, o] of [...fleet].sort((x, y) => x[1].born - y[1].born)) {
    const age = Math.max(1, (days * 24 - o.born) / 24);
    const save = (o.ph * LABOUR_MP + o.cut * 1000 * VALUE['components' as Material] - o.burn) / age;
    out.push(`  #${id} ${o.cls} gün ${(o.born / 24).toFixed(1)}: ${Math.round(o.t)} t (${(o.t / age).toFixed(1)}/gün, ekibin geçemediği ${o.cut} t), ${o.km} km, ${Math.round(o.ph)} kişi-saat kurtardı, işletme ${Math.round(o.burn / 1000)} puan, bedel ${Math.round(o.cost / 1000)} puan → gerçekte ${save > 0 ? Math.round(o.cost / save) : '∞'} gün${gone.has(id) ? ', kayıp' : ''}, son yük gün ${(o.last / 24).toFixed(0)} | ${o.advice} | ${Object.entries(o.ways).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  }
  appendFileSync(e.OUT!, out.join('\n') + '\n');
}, 1e9);
