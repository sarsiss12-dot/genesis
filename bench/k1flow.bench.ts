/**
 * KOMPLEKS-1 natural flow: the 3k / 50k / 500k starts of a land and an aquatic species run 40 days with one
 * full-automation zone over the start land (the only commands: the zone and the suggested research). No state
 * is edited. Recorded every ten days: people, crises, complexes, modules, the slot and module limits, stock.
 * Usage: POP=50000 npx vitest run --config bench/vitest.config.ts bench/k1flow.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { hashState, Session } from '../src/sim/session';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { capacityOf, complexAtSlot, inSync, macroSlots } from '../src/sim/macro';
import { colonyFlows } from '../src/sim/life';
import { scienceRate } from '../src/sim/economy';
import { suggestResearch } from '../src/sim/research';
import { validateState } from '../src/persist/validate';

const pop = Number(process.env.POP ?? 50000);
const DAYS = 40;
const KINDS: [string, SpeciesDesign][] = [
  ['land', { ...structuredClone(DEFAULT_SPECIES), name: 'Kara' }],
  ['aquatic', { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon[0]!, habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign],
];

it(`natural flow ${pop}`, () => {
  const out = [];
  for (const [kind, species] of KINDS) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k1-flow', species, demoAssets: false, homeworld: 'fitted', startPopulation: pop });
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
    const own = () => body.sectors.filter((q) => q.owner === st.id);
    const lived = own().filter((q) => q.population > 0).map((q) => q.index);
    const snap = (day: number) => {
      const macro = own().flatMap((q) => q.macro ?? []);
      const f = colonyFlows(s.state, st, col);
      return {
        day,
        people: own().reduce((a, q) => a + q.population, 0),
        food: [f.foodProd, f.foodUse],
        complexes: macro.length,
        widths: [0, 1, 2, 3].map((w) => macro.filter((c) => c.width === w).length),
        modules: macro.reduce((a, c) => a + c.modules.length, 0),
        overLimit: macro.filter((c) => c.modules.length > Math.max(capacityOf(c), 0) || c.legacy).length,
        outOfSync: own().filter((q) => !inSync(q)).length,
        freeSlots: own().reduce((a, q) => a + macroSlots(body, q).filter((v, i) => v.usable && !complexAtSlot(q, i)).length, 0),
        orders: col.orders.length,
        stock: col.stock,
      };
    };
    const rows = [snap(0)];
    s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: lived[0]!, to: lived[0]!, kind: 'mixed', auto: 'full', budget: 2000 } });
    for (const i of lived.slice(1, 6)) s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: i, to: i, kind: 'mixed', auto: 'full', budget: 2000 } });
    const seen: Record<string, number> = {};
    const t0 = performance.now();
    for (let d = 1; d <= DAYS; d++) {
      const sug = suggestResearch(st.research!, st.research!.focus, scienceRate(s.state, st));
      if (sug && !st.research!.projects.length) s.submit({ issuer: st.id, cmd: { type: 'research', op: 'start', tech: sug.id } });
      for (let k = 0; k < 1440; k++) for (const e of s.tick()) if (/order|crisis|starv|famine/i.test(e.type) || e.type === 'commandRejected') seen[e.type] = (seen[e.type] ?? 0) + 1;
      if (d % 10 === 0) rows.push(snap(d));
    }
    const ms = performance.now() - t0;
    out.push({ kind, pop, tiles: own().length, lived: lived.length, rows, events: seen, invalid: validateState(s.state), hash: hashState(s.state), ticksPerSecond: Math.round((DAYS * 1440 * 1000) / ms) });
  }
  writeFileSync(`bench/${process.env.OUT ?? 'k1'}-flow-${pop}.json`, JSON.stringify(out, null, 2));
}, 1e9);
