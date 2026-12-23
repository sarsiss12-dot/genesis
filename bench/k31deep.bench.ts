/**
 * KOMPLEKS-3.1 A2: natural long games (nothing injected): does an AI colony reach the ore below its ground once the
 * known surface runs thin? Per colony: day of the first thin material, technologies, scan, gallery and mine, tonnes
 * taken from below, hours of an empty basic stock, crises, rejected commands.
 * Usage: KIND=aquatic POP=50000 SEED=k21 ABUNDANCE=50 DAYS=240 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/k31deep.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { thinOre } from '../src/sim/claim';
import { isOcean } from '../src/sim/coords';
import { colonyFlows } from '../src/sim/life';
import { findBody } from '../src/sim/orbit';
import { hasTech } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { validateState } from '../src/persist/validate';

const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(DEFAULT_SPECIES),
  aquatic: { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
};
it('deep', () => {
  const e = process.env;
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: e.SEED ?? 'k21', species: KINDS[e.KIND ?? 'aquatic']!, demoAssets: false, homeworld: 'fitted', startPopulation: Number(e.POP ?? 50000), mineralAbundance: Number(e.ABUNDANCE ?? 100) });
  const st = s.state.states[0]!;
  s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const col = st.life!.colonies[0]!;
  const b = findBody(s.state, col.bodyId)!;
  const first: Record<string, number> = {};
  const mark = (k: string, d: number) => (first[k] ??= d);
  const buried0 = b.sectors.reduce((a, q) => a + Object.values(q.underground).reduce((x, y) => x + y, 0), 0);
  let empty = 0;
  let crises = 0;
  const rejected: Record<string, number> = {};
  const DAYS = Number(e.DAYS ?? 240);
  for (let h = 1; h <= DAYS * 24; h++) {
    const d = Math.ceil(h / 24);
    for (const x of s.run(60)) {
      if (x.type === 'surveyDone' && x.stateId === st.id && x.layer === 'underground') mark('scan', d);
      if (x.type === 'commandRejected' && x.issuer === st.id) rejected[x.commandType] = (rejected[x.commandType] ?? 0) + 1;
      if (/crisis|famine/i.test(x.type)) crises++;
    }
    if ((['silicate', 'iron', 'copper', 'carbon'] as const).some((r) => !(col.stock[r] ?? 0))) empty++;
    if (h % 24) continue;
    if (thinOre(s.state, st, col).length) mark('thin', d);
    for (const t of ['B_DEEP_SURVEY', 'B_UNDERGROUND', 'C_INSTRUMENTS']) if (hasTech(st, t)) mark(t, d);
    const own = b.sectors.filter((q) => q.owner === st.id);
    if (own.some((q) => q.excavatedSlots > 0)) mark('gallery', d);
    if (own.some((q) => (q.undergroundBuildings.mine ?? 0) > 0)) mark('mine', d);
  }
  const buried = b.sectors.reduce((a, q) => a + Object.values(q.underground).reduce((x, y) => x + y, 0), 0);
  const deep = b.sectors.filter((q) => q.owner === st.id && (q.undergroundBuildings.mine ?? 0) > 0);
  writeFileSync(e.OUT!, JSON.stringify({ kind: e.KIND, pop: e.POP, seed: e.SEED, abundance: e.ABUNDANCE ?? '100', days: DAYS, first, deepMines: deep.length, underSea: deep.filter((q) => isOcean(b, q)).length, own: b.sectors.filter((q) => q.owner === st.id).length, ownSea: b.sectors.filter((q) => q.owner === st.id && isOcean(b, q)).length, minedBelow: buried0 - buried, emptyHours: empty, crises, rejected, people: colonyFlows(s.state, st, col).population, stock: col.stock, thin: thinOre(s.state, st, col), errors: validateState(s.state).slice(0, 3) }, null, 1));
}, 1e9);
