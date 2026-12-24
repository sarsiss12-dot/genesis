/**
 * LOJİSTİK-1.1: where the wider complexes of the twelve natural worlds stand: first full complex, the technology for the wider hull,
 * the order for it, the finished hull; and how many modules there are in all. The set-up is the one of tests/k3auto.test.ts. Runs on trees
 * before the package as well.
 * Usage: WORLDS="k21:50000 t1-b:100000" DAYS=70 OUT=x.txt npx vitest run --config bench/vitest.config.ts bench/l11widen.bench.ts
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { widthNeed } from '../src/sim/complexes';
import { scienceRate } from '../src/sim/economy';
import { capacityOf, footOf } from '../src/sim/macro';
import { findBody } from '../src/sim/orbit';
import { suggestResearch } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

it('widen', () => {
  const e = process.env;
  const days = Number(e.DAYS ?? 70);
  for (const w of e.WORLDS!.split(' ')) {
    const [seed, pop] = w.split(':') as [string, string];
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'Kara' }, demoAssets: false, homeworld: 'fitted', startPopulation: Number(pop) });
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = findBody(s.state, col.bodyId)!;
    const own = () => body.sectors.filter((q) => q.owner === st.id);
    for (const q of own()) s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 } });
    const at: Record<string, number> = {};
    const mark = (k: string, d: number, yes: boolean) => void (yes && (at[k] ??= d));
    const grown: string[] = [];
    for (let d = 1; d <= days; d++) {
      const sug = suggestResearch(st.research!, st.research!.focus, scienceRate(s.state, st), new Set(widthNeed(s.state, st)));
      if (sug && !st.research!.projects.length) s.submit({ issuer: st.id, cmd: { type: 'research', op: 'start', tech: sug.id } });
      s.run(1440);
      const all = own().flatMap((q) => q.macro ?? []);
      mark('dolu', d, all.some((c) => c.width > 0 && !c.legacy && c.modules.length >= capacityOf(c)));
      mark('teknik istendi', d, widthNeed(s.state, st).length > 0);
      mark('B_LOGISTICS', d, st.research!.done.includes('B_LOGISTICS'));
      for (const o of col.orders) if (o.kind === 'hull' && all.some((c) => c.id === o.complex && c.width > 0)) mark('gövde emri', d, true);
      mark('geniş', d, all.some((c) => footOf(c)[1] > 1));
      if (d % 35 === 0) grown.push(`g${d}: geniş ${all.filter((c) => footOf(c)[1] > 1).length}, kompleks ${all.length}, modül ${all.reduce((a, c) => a + c.modules.length, 0)}`);
    }
    const kinds = own().flatMap((q) => q.macro ?? []).filter((c) => footOf(c)[1] > 1).map((c) => c.family);
    appendFileSync(e.OUT!, `${e.LABEL ?? ''} ${seed} ${pop} ${JSON.stringify(at)} ${grown.join(' · ')} ${kinds.join(',')} üretilen ${col.gross?.made ?? 0}\n`);
  }
}, 1e9);
