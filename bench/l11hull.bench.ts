/** LOJİSTİK-1.1: every power module and hull ordered or finished, by hour, with the complexes' fill at that moment (why the power complex is or is not widened). */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { widthNeed } from '../src/sim/complexes';
import { scienceRate } from '../src/sim/economy';
import { findBody } from '../src/sim/orbit';
import { suggestResearch } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
it('hull', () => {
  const e = process.env;
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: e.SEED!, species: { ...structuredClone(DEFAULT_SPECIES), name: 'Kara' }, demoAssets: false, homeworld: 'fitted', startPopulation: Number(e.POP) });
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = findBody(s.state, col.bodyId)!;
  const own = () => body.sectors.filter((q) => q.owner === st.id);
  for (const q of own()) s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 } });
  const seen = new Set<number>();
  const out: string[] = [];
  for (let h = 0; h < 24 * Number(e.DAYS ?? 24); h++) {
    if (h % 24 === 0) {
      const sug = suggestResearch(st.research!, st.research!.focus, scienceRate(s.state, st), new Set(widthNeed(s.state, st)));
      if (sug && !st.research!.projects.length) s.submit({ issuer: st.id, cmd: { type: 'research', op: 'start', tech: sug.id } });
    }
    s.run(60);
    for (const o of col.orders) {
      if (seen.has(o.id) || !(o.kind === 'hull' || o.building === 'solar' || o.building === 'battery' || o.building === 'geothermal')) continue;
      seen.add(o.id);
      const fill = own().flatMap((q) => (q.macro ?? []).filter((c) => c.family === 'energy').map((c) => `s${q.index}#${c.id} g${c.width} ${c.modules.length}+${col.orders.filter((x) => x.complex === c.id && x.kind === 'build').length}`)).join(' ');
      out.push(`sa ${h} ${o.kind} ${o.building ?? ''} s${o.sector} #${o.complex ?? '-'} | ${fill}`);
    }
  }
  appendFileSync(e.OUT!, `== ${e.LABEL} ${e.SEED} ${e.POP}\n${out.join('\n')}\n`);
}, 1e9);
