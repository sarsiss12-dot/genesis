// ASTEROİT-1.1 B: what the ground of the home world gives in the days in which a miner makes its trips. The player's state is led by the AI,
// the setting is that of the `uiland` runs of ast1nat (same worlds), nothing is given. Per ore: tonnes that left own tiles of the home body, and mine modules built.
// Run: HM_CASES=mek-s11,... HM_DAYS=100 HM_OUT=<file> npx vitest run --config bench/vitest.config.ts bench/ast11home.bench.ts
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { Session } from '../src/sim/session';
import { homeOres } from '../src/sim/oreSupply';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { RESOURCES } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const days = Number(process.env.HM_DAYS ?? 100);
for (const name of (process.env.HM_CASES ?? 'mek-s11,mek-k7,biyo-k7,mek-c4').split(','))
  it(name, () => {
    const [style, seed] = name.split('-') as [string, string];
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', meteorsPerDay: 2, startPopulation: 500000, vehicleStyle: style === 'biyo' ? 'biological' : 'mechanical' });
    const st = s.state.states[0]!;
    st.controller = 'ai';
    const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const lies = () => body.sectors.map((q) => Object.fromEntries(RESOURCES.map((r) => [r, (q.surface[r] ?? 0) + (q.underground[r] ?? 0)])));
    const was = lies();
    let mineH = 0;
    for (let h = 0; h < days * 24; h++) {
      s.run(60);
      for (const q of body.sectors) if (q.owner === st.id) mineH += q.buildings.mine ?? 0;
    }
    const now = lies();
    const dug: Record<string, number> = {};
    body.sectors.forEach((q, i) => { if (q.owner === st.id) for (const r of RESOURCES) { const d = was[i]![r]! - now[i]![r]!; if (d > 0) dug[r] = (dug[r] ?? 0) + d; } });
    const line = { name, days, dug, mineModuleHours: mineH, runs: (st.runs ?? []).map((r) => ({ res: r.res, trips: r.trips, t: r.t })), known: homeOres(st, body) };
    if (process.env.HM_OUT) appendFileSync(process.env.HM_OUT, `${JSON.stringify(line)}\n`);
  }, 600000);
