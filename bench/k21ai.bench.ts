/**
 * KOMPLEKS-2.1: AI states on the sparse ground. Three computer states per world, DAYS days, nothing injected.
 * For each: tonnes dug, refined and made, tiles, people, and whether its mines stand where analysed ore is in reach.
 * The last count reads the AI's own knowledge (mineOptions), so it also runs on the ground before KOMPLEKS-2.1.
 * Usage: SEED=k21 ABUNDANCE=100 DAYS=30 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/k21ai.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { mineOptions } from '../src/sim/mining';
import { validateState } from '../src/persist/validate';
import { RESOURCES } from '../src/sim/types';

it('ai', () => {
  const DAYS = Number(process.env.DAYS ?? 30);
  const seed = process.env.SEED ?? 'k21';
  const abundance = Number(process.env.ABUNDANCE ?? 100);
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, stateCount: 4, ...(abundance === 100 ? {} : { mineralAbundance: abundance }) });
  const events: Record<string, number> = {};
  for (let k = 0; k < DAYS * 1440; k++) for (const e of s.tick()) if (/crisis|starv|famine|commandRejected/i.test(e.type)) events[e.type] = (events[e.type] ?? 0) + 1;
  const rows = s.state.states.map((st, k) => {
    const cols = st.life?.colonies ?? [];
    const mines = s.state.bodies.flatMap((b) => b.sectors.filter((q) => q.owner === st.id && q.buildings.mine).map((q) => ({ b, q })));
    return {
      ai: k > 0,
      mined: cols.reduce((a, c) => a + (c.gross?.mined ?? 0), 0),
      refined: cols.reduce((a, c) => a + (c.gross?.refined ?? 0), 0),
      made: cols.reduce((a, c) => a + (c.gross?.made ?? 0), 0),
      tiles: s.state.bodies.reduce((a, b) => a + b.sectors.filter((q) => q.owner === st.id).length, 0),
      people: s.state.bodies.reduce((a, b) => a + b.sectors.reduce((x, q) => x + (q.owner === st.id ? q.population : 0), 0), 0),
      mineTiles: mines.length,
      minesWithOre: mines.filter(({ b, q }) => mineOptions(s.state, st, b, q.index, 'surface').some((o) => !o.lock)).length,
      analysed: Object.values(st.assayed ?? {}).reduce((a, l) => a + l.length, 0),
      // KOMPLEKS-3: the way underground (scanned tiles, galleries, mines), technologies, stock, complexes by width.
      deep: Object.values(st.deep ?? {}).reduce((a, l) => a + l.length, 0),
      galleries: s.state.bodies.reduce((a, b) => a + b.sectors.reduce((x, q) => x + (q.owner === st.id ? q.excavatedSlots : 0), 0), 0),
      deepMines: s.state.bodies.reduce((a, b) => a + b.sectors.reduce((x, q) => x + (q.owner === st.id ? (q.undergroundBuildings.mine ?? 0) : 0), 0), 0),
      techs: ['B_UNDERGROUND', 'B_DEEP_SURVEY', 'C_INSTRUMENTS'].filter((t) => st.research?.done.includes(t)),
      stock: Object.fromEntries((['silicate', 'iron', 'copper', 'carbon'] as const).map((r) => [r, cols.reduce((a, c) => a + (c.stock[r] ?? 0), 0)])),
      widths: [1, 2, 3].map((w) => s.state.bodies.reduce((a, b) => a + b.sectors.reduce((x, q) => x + (q.owner === st.id ? (q.macro ?? []).filter((c) => c.width === w).length : 0), 0), 0)),
      negative: cols.reduce((a, c) => a + RESOURCES.filter((r) => (c.stock[r] ?? 0) < 0).length, 0),
    };
  });
  writeFileSync(process.env.OUT ?? 'bench/k21-ai.json', JSON.stringify({ seed, abundance, days: DAYS, events, invalid: validateState(s.state), rows }, null, 1));
}, 1e9);
