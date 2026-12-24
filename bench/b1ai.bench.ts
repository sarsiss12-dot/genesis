/**
 * BİLİM-1 C: the computer states of one world (the player's own does nothing), nothing injected: what they research, in which order, what they build for it,
 * and whether the basic needs hold. Usage: SEED=k21 POP=50000 DAYS=120 KIND=land OUT=x.json npx vitest run --config bench/vitest.config.ts bench/b1ai.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { validateState } from '../src/persist/validate';
import { BRANCHES, TECH } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const SEA = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign;
it('ai', () => {
  const e = process.env;
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: e.SEED ?? 'k21', species: structuredClone(e.KIND === 'aquatic' ? SEA : DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: Number(e.POP ?? 50000), stateCount: 4 });
  const ai = s.state.states.filter((st) => st.controller === 'ai');
  const seen = ai.map((st) => new Set(st.research!.done));
  const order: string[][] = ai.map(() => []);
  const rows: object[] = [];
  let negative = 0;
  let rejected = 0;
  const crises: Record<string, number> = {};
  const days = Number(e.DAYS ?? 120);
  for (let h = 1; h <= days * 24; h++) {
    for (let k = 0; k < 60; k++) for (const x of s.tick()) {
      if (x.type === 'lifeCrisis' || x.type === 'shortage' || x.type === 'colonyLost') crises[x.type === 'lifeCrisis' ? x.kind : x.type] = (crises[x.type === 'lifeCrisis' ? x.kind : x.type] ?? 0) + 1;
      if (x.type === 'commandRejected' && x.commandType === 'research') rejected++;
    }
    ai.forEach((st, i) => {
      for (const t of st.research!.done) if (!seen[i]!.has(t)) {
        seen[i]!.add(t);
        order[i]!.push(`${t}:${h}`);
      }
      for (const c of st.life?.colonies ?? []) if (c.food < 0 || c.liquid < 0 || Object.values(c.stock).some((v) => (v ?? 0) < 0)) negative++;
    });
    if (![10, 20, 40, 80, 120].includes(h / 24)) continue;
    for (const st of ai) {
      const branch: Record<string, number> = {};
      for (const t of st.research!.done) if (!st.research!.granted.includes(t)) branch[BRANCHES[TECH.get(t)!.branch].label] = (branch[BRANCHES[TECH.get(t)!.branch].label] ?? 0) + 1;
      const own = s.state.bodies.flatMap((b) => b.sectors.filter((q) => q.owner === st.id));
      const n = (t: string): number => own.reduce((a, q) => a + ((q.buildings as Record<string, number>)[t] ?? 0) + ((q.undergroundBuildings as Record<string, number>)[t] ?? 0), 0);
      const fits: Record<string, number> = {};
      for (const q of own) for (const c of q.macro ?? []) for (const m of c.modules) for (const f of m.fits ?? []) fits[f] = (fits[f] ?? 0) + 1;
      rows.push({ day: h / 24, id: st.id, focus: st.research!.focus, techs: st.research!.done.length, branch, made: st.research!.produced, pool: st.research!.pool, labs: [n('biolab'), n('techlab'), n('observatory')], refinery: n('refinery'), mine: n('mine'), farm: n('farm') + n('ranch'), tiles: own.length, people: (st.life?.colonies ?? []).reduce((a, c) => a + s.state.bodies.find((b) => b.id === c.bodyId)!.sectors.reduce((x, q) => x + (q.owner === st.id ? q.population : 0), 0), 0), fits });
    }
  }
  writeFileSync(e.OUT!, JSON.stringify({ seed: e.SEED, pop: e.POP, kind: e.KIND ?? 'land', negative, crises, rejected, invalid: validateState(s.state)?.length ?? 0, order, rows }));
}, 3_600_000);
