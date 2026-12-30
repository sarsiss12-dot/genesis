/**
 * KOLONİ-1 (KOL-05): computer states on their own, nothing injected, the player idle: does one settle another world by itself?
 * AI_SEEDS=c3,k6 POP=500000 DAYS=150 OUT=x.jsonl npx vitest run --config bench/vitest.config.ts bench/kolai.bench.ts
 */
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { strategyOf } from '../src/sim/ai';
import { habitatOf } from '../src/sim/habitat';
import { hashState, Session } from '../src/sim/session';
import { skyLevel } from '../src/sim/sky';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { styleOf } from '../src/sim/vehicles';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { LIQUID_KG, solventKg } from '../src/sim/hold';
import { validateState } from '../src/persist/validate';

const e = process.env;
for (const seed of (e.AI_SEEDS ?? '').split(',').filter(Boolean))
  it(seed, () => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: Number(e.POP ?? 500_000) });
    const S = s.state;
    const all = S.states.filter((st) => st.controller === 'ai' && st.life);
    const rows = all.map((st) => ({ st: st.id, style: styleOf(st), strategy: strategyOf(st.id), home: S.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!.name, at: {} as Record<string, number>, notes: [] as string[], crises: 0 }));
    let slow = 0;
    const last: Record<number, string> = {};
    const days = Number(e.DAYS ?? 150);
    const t00 = performance.now();
    for (let h = 1; h <= 24 * days; h++) {
      const t0 = performance.now();
      const events = s.run(60);
      slow = Math.max(slow, performance.now() - t0);
      for (const x of events) {
        const r = 'stateId' in x ? rows.find((q) => q.st === x.stateId) : undefined;
        if (!r) continue;
        if (x.type === 'lifeCrisis' || x.type === 'colonyLost') r.crises++;
        if (x.type === 'settle' || x.type === 'voyage') r.notes.push(`${h}: * ${x.type} ${x.what} ${S.bodies.find((b) => b.id === x.body)?.name}${x.type === 'voyage' ? ` ${x.job}` : ''}`);
      }
      all.forEach((st, i) => {
        const r = rows[i]!;
        const mark = (k: string, ok: unknown) => { if (ok) r.at[k] ??= h; };
        for (const t of ['C_LAUNCH', 'C_ORBIT', 'A_EXOBIO', 'C_ASTRONOMY', 'C_ASTEROID']) mark(t, st.research?.done.includes(t));
        const home = S.bodies.find((b) => b.id === st.life?.colonies[0]?.bodyId);
        mark('pad', home?.sectors.some((q) => q.owner === st.id && q.buildings.launchpad));
        mark('moonMeasured', home && S.bodies.some((b) => b.kind === 'moon' && b.orbit?.parentId === home.id && skyLevel(st, b) >= 3));
        const v = st.voyages?.[0];
        const note = v ? `${v.job} ${S.bodies.find((b) => b.id === v.to)?.name}: ${v.note}` : '';
        if (note && note.replace(/[\d.,]+/g, '#') !== last[st.id]) { last[st.id] = note.replace(/[\d.,]+/g, '#'); r.notes.push(`${h}: ${note}`); }
      });
    }
    all.forEach((st, i) => {
      const r = rows[i]!;
      const home = S.bodies.find((b) => b.id === st.life?.colonies[0]?.bodyId);
      const far = (st.life?.colonies ?? []).slice(1).map((c) => { const b = S.bodies.find((q) => q.id === c.bodyId)!; return [b.name, b.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0), Math.round(c.food), Math.floor(solventKg(c) / LIQUID_KG), c.stock]; });
      const moons = home ? S.bodies.filter((b) => b.kind === 'moon' && b.orbit?.parentId === home.id).map((b) => `${b.name} L${skyLevel(st, b)} ${habitatOf(S, st, b, styleOf(st)).fit}`) : [];
      const line = { seed, days, ...r, notes: r.notes.slice(-60), moons, pop: home?.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0), far, slow: Math.round(slow), wall: Math.round(performance.now() - t00), errors: validateState(S).slice(0, 3), hash: hashState(S) };
      if (e.OUT) appendFileSync(e.OUT, `${JSON.stringify(line)}\n`);
    });
  }, 1_800_000);
