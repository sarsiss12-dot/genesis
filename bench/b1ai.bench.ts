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
  /** BİLİM-2: the same per state: what happened to it, and its people, food and hunger day by day. */
  const by: Record<string, Record<string, number>> = {};
  const daily: Record<string, [number, number, number][]> = {};
  /** UZAY-ARAÇ-1: hour of each AI's own steps into space, and where its craft is at the end. */
  const space: Record<string, Record<string, number>> = {};
  const days = Number(e.DAYS ?? 120);
  for (let h = 1; h <= days * 24; h++) {
    for (let k = 0; k < 60; k++) for (const x of s.tick()) {
      if (x.type === 'lifeCrisis' || x.type === 'shortage' || x.type === 'colonyLost') {
        const k = x.type === 'lifeCrisis' ? x.kind : x.type;
        crises[k] = (crises[k] ?? 0) + 1;
        const b = (by[String((x as { stateId?: number }).stateId)] ??= {});
        b[k] = (b[k] ?? 0) + 1;
      }
      if (x.type === 'commandRejected' && x.commandType === 'research') rejected++;
    }
    ai.forEach((st, i) => {
      for (const t of st.research!.done) if (!seen[i]!.has(t)) {
        seen[i]!.add(t);
        order[i]!.push(`${t}:${h}`);
      }
      for (const c of st.life?.colonies ?? []) if (c.food < 0 || c.liquid < 0 || Object.values(c.stock).some((v) => (v ?? 0) < 0)) negative++;
    });
    for (const st of ai) {
      const at = (space[String(st.id)] ??= {});
      if (st.life?.colonies.some((c) => c.orders.some((o) => o.building === 'launchpad'))) at.padOrder ??= h;
      if (s.state.bodies.some((b) => b.sectors.some((q) => q.owner === st.id && q.buildings.launchpad))) at.pad ??= h;
      if (st.life?.colonies.some((c) => c.yard?.ready.length)) at.built ??= h;
      const u = s.state.units.find((q) => q.owner === st.id && q.spaceflight);
      if (u) at.launched ??= h;
      if (u?.spaceflight!.impact) at.crashed ??= h;
      else if (u && u.spaceflight!.ascentS === undefined) at.orbit ??= h;
    }
    if (h % 24 === 0) for (const st of ai) (daily[String(st.id)] ??= []).push([s.state.bodies.reduce((a, b) => a + b.sectors.reduce((q, x) => q + (x.owner === st.id ? x.population : 0), 0), 0), (st.life?.colonies ?? []).reduce((a, c) => a + c.food, 0), Math.max(0, ...(st.life?.colonies ?? []).map((c) => c.hunger))]);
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
  writeFileSync(e.OUT!, JSON.stringify({ seed: e.SEED, pop: e.POP, kind: e.KIND ?? 'land', negative, crises, rejected, space, invalid: validateState(s.state)?.length ?? 0, order, rows, by, daily, who: ai.map((st) => { const d = s.state.species[st.speciesIndex]!; return { id: st.id, body: s.state.bodies.find((b) => b.id === d.homeBodyId)!.name, biochem: d.design.biochem, solvent: d.design.solvent, eats: d.design.metabolism, habitat: d.design.habitat }; }) }));
}, 3_600_000);
