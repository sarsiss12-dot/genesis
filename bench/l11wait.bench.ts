/**
 * LOJİSTİK-1.1 B: where the hours of every vehicle order go in a natural AI colony (its own reason, the hands of industry, what
 * runs beside it). CASES="land:3000:f40-s ..." DAYS=60 OUT=x npx vitest run --config bench/vitest.config.ts bench/l11wait.bench.ts
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { colonyFlows } from '../src/sim/life';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
it('wait', () => {
  const e = process.env;
  for (const c of (e.CASES ?? 'land:3000:f40-s').split(' ')) {
    const [kind, pop, seed] = c.split(':') as [string, string, string];
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: KINDS[kind]!, demoAssets: false, homeworld: 'fitted', ...(process.env.STYLE ? { vehicleStyle: process.env.STYLE as 'biological' } : {}), startPopulation: Number(pop) });
    const st = s.state.states[0]!;
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    const col = st.life!.colonies[0]!;
    const info = new Map<number, { born: number; end: number; work: number; name: string; why: Record<string, number> }>();
    const days = Number(e.DAYS ?? 60);
    const trace: string[] = [];
    let ind = 0, want = 0, build = 0, haul = 0;
    for (let h = 1; h <= days * 24; h++) {
      s.run(60);
      const f = colonyFlows(s.state, st, col);
      ind += f.jobs.industry; want += f.demand.industry; build += f.jobs.build; haul += f.haulCrew;
      for (const o of col.vehicleOrders ?? []) {
        const bp = st.vehicles!.blueprints.find((b) => b.id === o.bp)!;
        const x = info.get(o.id) ?? { born: h, end: 0, work: o.work, name: `${o.kind === 'build' ? '' : 'yenileme '}${bp.name}/${bp.cls}`, why: {} };
        const w = o.wait ?? `iş (sanayi ${f.jobs.industry >= f.demand.industry ? 'tam' : 'eksik'})`;
        x.why[w] = (x.why[w] ?? 0) + 1;
        x.end = h;
        if (e.TRACE && o.wait === 'sanayi işçisi yok' && h % 6 === 0) trace.push(`   g${(h / 24).toFixed(1)} iş ${Object.entries(f.jobs).map(([j, v]) => `${j} ${v}/${(f.demand as unknown as Record<string, number>)[j]}`).join(' ')} boşta ${f.idle} ekip ${f.haulCrew} dinlenen ${JSON.stringify(col.rest ?? {})} emir ${col.orders.map((q) => q.building).join(',')}`);
        info.set(o.id, x);
      }
    }
    const H = days * 24;
    const list = [...info.values()].sort((a, b) => a.end - a.born - b.end + b.born);
    const out = [`== ${c}: ${list.length} emir, ortanca ${list.length ? list[list.length >> 1]!.end - list[list.length >> 1]!.born + 1 : 0} sa; sanayi ${Math.round(ind / H)}/${Math.round(want / H)}, inşa ${Math.round(build / H)} (taşıma ${Math.round(haul / H)}), nüfus ${col ? s.state.bodies.flatMap((b) => b.sectors).filter((q) => q.owner === st.id).reduce((a, q) => a + q.population, 0) : 0}`];
    for (const x of [...info.values()]) out.push(`  g${(x.born / 24).toFixed(1)} ${x.name} iş ${x.work}: ${x.end - x.born + 1} sa — ${Object.entries(x.why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
    if (e.TRACE) out.push(...trace.slice(0, Number(e.TRACE)));
    appendFileSync(e.OUT!, out.join('\n') + '\n');
  }
}, 600000);
