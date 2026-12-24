/**
 * LOJİSTİK-1.1 B: what carrying really costs in natural colonies: tonnes a day by way and distance, people's hours, and for each
 * ready carrier what a trip on those ways takes, burns and wears. Usage: KIND=land,aquatic POP=50000 SEED=l1-a DAYS=40 AI=1 OUT=x
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { readyTemplates } from '../src/sim/design';
import { haulTicks, tileKm } from '../src/sim/haul';
import { colonyFlows } from '../src/sim/life';
import { findBody } from '../src/sim/orbit';
import { CLASS_PACE } from '../src/sim/pace';
import { VALUE } from '../src/sim/processes';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { VEHICLE_CLASSES, type Material } from '../src/sim/types';
import { asLook, classPass, designStats, dockSpot, figuresOf, fuelFor, route, statsOn, styleOf, tripBurn } from '../src/sim/vehicles';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
it('freight', () => {
  const e = process.env;
  for (const kind of (e.KIND ?? 'land').split(',')) for (const pop of (e.POP ?? '50000').split(',').map(Number)) for (const seed of (e.SEED ?? 'l1-a').split(',')) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: KINDS[kind]!, demoAssets: false, homeworld: 'fitted', startPopulation: pop });
    const st = s.state.states[Number(e.AI ?? 1)]!;
    const col = st.life!.colonies[0]!;
    const b = findBody(s.state, col.bodyId)!;
    const n = b.sectors.length;
    const ways = new Map<string, number>();
    const seen = new Set<string>();
    let ph = 0, byV = 0, idle = 0, open = 0;
    const days = Number(e.DAYS ?? 40);
    for (let h = 0; h < days * 24; h++) {
      s.run(60);
      for (const l of col.loads ?? []) {
        if (l.teams) ph += l.teams * 10;
        const k = `${l.id}`;
        if (l.step !== 'way' || l.a === l.b || seen.has(k)) continue;
        seen.add(k);
        const t = Object.values(l.stock).reduce((a, v) => a + v!, 0);
        ways.set(`${l.a}>${l.b}`, (ways.get(`${l.a}>${l.b}`) ?? 0) + t);
        if (l.unit !== undefined) byV += t;
      }
      const f = colonyFlows(s.state, st, col);
      idle += f.idle;
      open += Object.keys(f.demand).reduce((a, j) => a + Math.max(0, (f.demand as never)[j] - (f.jobs as never)[j]), 0);
    }
    const dist = (k: string) => { const [a, q] = k.split('>').map(Number) as [number, number]; return Math.min((a - q + n) % n, (q - a + n) % n); };
    const all = [...ways.values()].reduce((a, v) => a + v, 0);
    const out = [`== ${kind}/${pop}/${seed} ${n} karo ${Math.round(tileKm(b))} km, toplam ${all} t (araçla ${byV}), ${ph} kişi-sa = ${(ph / Math.max(1, all)).toFixed(2)}/t, boşta ort ${Math.round(idle / days / 24)}, dolmayan iş ort ${Math.round(open / days / 24)}, araç ${s.state.units.filter((u) => u.owner === st.id && u.vehicle?.look && figuresOf(b, u.vehicle).holdT > 0).length}`];
    for (const [k, t] of [...ways].sort((x, y) => y[1] - x[1]).slice(0, 7)) out.push(`  ${k} ${dist(k)} karo ${(t / days).toFixed(1)} t/gün, ekip gidiş ${haulTicks(b, dist(k)) / 60} sa`);
    const top = [...ways].sort((x, y) => y[1] * dist(y[0]) - x[1] * dist(x[0]))[0];
    if (top) for (const cls of VEHICLE_CLASSES) for (const t of readyTemplates(s.state, st, b, cls, 'transport')) {
      const look = asLook({ cls, style: styleOf(st), parts: t.parts, seed: 0, ...(t.mats ? { mats: t.mats } : {}), ...(t.pieces ? { pieces: t.pieces } : {}) });
      const f = statsOn(look, b);
      const full = statsOn(look, b, f.cargoT);
      const [a, q] = top[0].split('>').map(Number) as [number, number];
      const [p1, p2] = [dockSpot(b, look, a), dockSpot(b, look, q)];
      const r = p1 === null || p2 === null ? null : route(n, p1, p2, classPass(b, look));
      const cost = Object.entries(designStats({ cls, style: styleOf(st), parts: t.parts, ...(t.mats ? { mats: t.mats } : {}), ...(t.pieces ? { pieces: t.pieces } : {}) } as never).cost) as [Material, number][];
      const km = r ? r.dist * tileKm(b) : 0;
      out.push(`   ${cls}/${t.id} ${t.issues[0] ?? t.unfit ?? 'uygun'} | yük ${f.cargoT} t hız ${f.speedKmh}×${CLASS_PACE[cls]} dolu ${full.speedKmh} depo ${f.fuelCap} ${f.carrier} | bedel ${cost.map(([m, v]) => `${m} ${v}`).join(' ')} = ${cost.reduce((x, [m, v]) => x + VALUE[m] * v, 0)} puan | ${top[0]}: ${r ? `${r.dist} karo, gidiş dolu ${(km / full.speedKmh / CLASS_PACE[cls]).toFixed(1)} sa, dönüş ${(km / f.speedKmh / CLASS_PACE[cls]).toFixed(1)} sa, yakıt ${fuelFor(b, tripBurn(full), r.dist) + fuelFor(b, tripBurn(f), r.dist)}` : 'yol yok'}`);
    }
    appendFileSync(e.OUT!, out.join('\n') + '\n');
  }
}, 600000);
