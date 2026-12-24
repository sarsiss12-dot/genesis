/**
 * LOJİSTİK-1.1 A: a natural human start (nothing given): one order each for structural alloy, light alloy and components in the
 * first hour, the proposals of the orders followed (research, build) when FOLLOW=1, and what holds them up, day by day.
 * Usage: KIND=land,aquatic POP=3000,50000 SEED=a FOLLOW=1 DAYS=40 OUT=x.txt npx vitest run --config bench/vitest.config.ts bench/l11make.bench.ts
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { colonyFlows } from '../src/sim/life';
import { lastStep } from '../src/sim/economy';
import { finalView, served } from '../src/sim/finals';
import { findBody } from '../src/sim/orbit';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
it('make', () => {
  const e = process.env;
  for (const kind of (e.KIND ?? 'land').split(',')) for (const pop of (e.POP ?? '50000').split(',').map(Number)) for (const seed of (e.SEED ?? 'saha').split(',')) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: KINDS[kind]!, demoAssets: false, homeworld: 'fitted', ...(process.env.STYLE ? { vehicleStyle: process.env.STYLE as 'biological' } : {}), startPopulation: pop });
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const b = findBody(s.state, col.bodyId)!;
    const log: string[] = [`== ${kind}/${pop}/${seed} ctrl ${JSON.stringify((st as { controller?: unknown }).controller)}`];
    const build = () => { const n: Record<string, number> = {}; for (const q of b.sectors) if (q.owner === st.id) for (const src of [q.buildings, q.undergroundBuildings]) for (const [k, v] of Object.entries(src)) n[k] = (n[k] ?? 0) + (v as number); return n; };
    for (let k = 0; k < 60; k++) s.tick();
    log.push(`start ${JSON.stringify(build())} stock ${JSON.stringify(col.stock)}`);
    for (const [m, n] of [['steel', 100], ['alloy', 50], ['components', 50]] as const) s.submit({ issuer: st.id, cmd: { type: 'final', op: 'add', bodyId: col.bodyId, material: m, count: n } } as never);
    const done: Record<string, number> = {};
    const sent = new Set<string>();
    for (let h = 1; h <= Number(e.DAYS ?? 40) * 24; h++) {
      for (let k = 0; k < 60; k++) for (const x of s.tick()) if (x.type === 'finalDone') done[x.material ?? '?'] = h;
      const f = colonyFlows(s.state, st, col);
      const plan = lastStep(col)?.plan;
      const show = h === 2 || h % (24 * Number(e.STEP ?? 5)) === 0;
      if (show) log.push(`g${(h / 24).toFixed(1)} yapı ${JSON.stringify(build())} stok ${JSON.stringify(col.stock)}`, `   tesis ${plan?.facilities.map((q) => `${q.facility}:${q.reason ?? 'çalışıyor'}`).join(' | ')} maden ${plan?.mines.map((q) => `${q.res ?? '-'}:${q.amount || q.reason}`).join(',')}`);
      for (const o of served(col)) {
        const v = finalView(s.state, st, col, o, f, plan);
        if (show) log.push(`   ${v.name} ${o.made}/${o.count} ${v.hours} ${v.gaps.map((g) => `[${g.id}] ${g.text}${g.act ? ` → ${JSON.stringify(g.act).slice(0, 160)}` : ''}`).join(' ; ')}`);
        if (e.FOLLOW) for (const g of v.gaps) {
          if (g.act?.kind === 'research') { const idle = !st.research!.projects.length; g.act.techs.filter((t) => !sent.has(t)).forEach((t, k) => { sent.add(t); s.submit({ issuer: st.id, cmd: { type: 'research', op: idle && !k ? 'start' : 'queue', tech: t } } as never); }); }
          const a = g.act;
          const send = (cmd: object): unknown => s.submit({ issuer: st.id, cmd } as never);
          if (h % 6 !== 0 || !a) continue;
          if (a.kind === 'build' && a.ok && col.orders.length < 3) send({ type: 'build', bodyId: col.bodyId, sector: a.sector, building: a.building, ...(a.layer ? { layer: a.layer } : {}) });
          if (a.kind === 'claim' && a.ok && col.orders.length < 3) send({ type: 'claim', bodyId: col.bodyId, sector: a.sector });
          if (a.kind === 'explore' && a.cmd) send(a.cmd);
        }
      }
    }
    log.push(`bitti (saat): ${JSON.stringify(done)}  kalan ${col.finals?.map((o) => `${o.material} ${o.made}/${o.count}`).join(', ') ?? 'yok'}`);
    appendFileSync(e.OUT!, log.join('\n') + '\n');
  }
}, 600000);
