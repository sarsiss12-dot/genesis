/** LOJİSTİK-1.1: installed power, the plants' and the whole demand and the energy modules day by day (why a wider power complex is or is not ordered). OUT, SEED, POP, DAYS. */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { widthNeed } from '../src/sim/complexes';
import { lastStep, scienceRate } from '../src/sim/economy';
import { findBody } from '../src/sim/orbit';
import { suggestResearch } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
it('power', () => {
  const e = process.env;
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: e.SEED!, species: { ...structuredClone(DEFAULT_SPECIES), name: 'Kara' }, demoAssets: false, homeworld: 'fitted', startPopulation: Number(e.POP) });
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = findBody(s.state, col.bodyId)!;
  const own = () => body.sectors.filter((q) => q.owner === st.id);
  for (const q of own()) s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 } });
  const rows: string[] = [];
  for (let d = 1; d <= Number(e.DAYS ?? 30); d++) {
    const sug = suggestResearch(st.research!, st.research!.focus, scienceRate(s.state, st), new Set(widthNeed(s.state, st)));
    if (sug && !st.research!.projects.length) s.submit({ issuer: st.id, cmd: { type: 'research', op: 'start', tech: sug.id } });
    let [want, gen, short] = [0, 0, 0];
    for (let h = 0; h < 24; h++) {
      s.run(60);
      const g = lastStep(col)?.plan.grid.components ?? [];
      const [w, p] = [g.reduce((a, x) => a + x.demandKw, 0), g.reduce((a, x) => a + x.genKw, 0)];
      want = Math.max(want, w);
      gen = Math.max(gen, p);
      if (w > p) short++;
    }
    const n = (k: string) => own().reduce((a, q) => a + ((q.buildings as Record<string, number>)[k] ?? 0) + ((q.undergroundBuildings as Record<string, number>)[k] ?? 0), 0);
    rows.push(`g${d} üretim ${gen} istek ${want} kW kıt ${short} sa enerji ${n('solar')}+${n('geothermal')} raf ${n('refinery')} fab ${n('factory')} maden ${n('mine')}`);
  }
  appendFileSync(e.OUT!, `== ${e.LABEL} ${e.SEED} ${e.POP}\n${rows.join('\n')}\n`);
}, 1e9);
