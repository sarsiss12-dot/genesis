/**
 * KOMPLEKS-3.1 A4: exploration against analysis. The start team alone (automatic exploration with analysis), nothing
 * injected: hour of the first new element, tiles seen/analysed and sample points after 12 and 30 days.
 * Usage: KIND=land POP=50000 SEEDS=8 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/k31balance.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const kinds: Record<string, SpeciesDesign> = {
  land: structuredClone(DEFAULT_SPECIES),
  aquatic: { ...structuredClone(DEFAULT_SPECIES), biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon[0]!, habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
};
it('balance', () => {
  const kind = process.env.KIND ?? 'land';
  const pop = Number(process.env.POP ?? 50000);
  const out = [];
  for (let k = 0; k < Number(process.env.SEEDS ?? 8); k++) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: `k3-explore-${k}`, species: structuredClone(kinds[kind]!), demoAssets: false, homeworld: 'fitted', startPopulation: pop });
    const st = s.state.states[0]!;
    const key = String(s.state.homeBodyId);
    const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout')!;
    const start = new Set(Object.keys(st.found ?? {}));
    s.submit({ issuer: st.id, cmd: { type: 'explore', unitId: scout.id, survey: true } });
    let hour: number | null = null;
    let points = 0;
    const row: Record<string, number | null> = { seed: k };
    for (let h = 1; h <= 30 * 24; h++) {
      for (const e of s.run(60)) if (e.type === 'researchReward' && e.stateId === st.id) points += e.amount;
      if (hour === null && Object.keys(st.found ?? {}).some((r) => !start.has(r))) hour = h;
      if (h === 288 || h === 720) Object.assign(row, { [`known${h / 24}`]: st.known![key]!.length, [`assayed${h / 24}`]: st.assayed![key]!.length, [`points${h / 24}`]: points });
    }
    out.push({ ...row, hour });
  }
  writeFileSync(process.env.OUT!, JSON.stringify({ kind, pop, out }));
}, 1e9);
