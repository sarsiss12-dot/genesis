/**
 * KOLONİ-1.1: what every size of the two asteroid craft brings from the two nearest measured stones, flown, before and after stores were
 * weighed. Declared fixture (all researched, orbits measured); nothing is built. K_GUT: another store in the place of the usual one.
 */
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { abilityOf } from '../src/sim/missionFit';
import { isSmall } from '../src/sim/approach';
import { sizesOf, spaceStats, spaceTemplates } from '../src/sim/spaceDesign';
import { spaceYard } from '../tests/spaceYard';

for (const seed of (process.env.K_SEEDS ?? 'c,k21,s2,l1-a,a,b').split(',')) for (const style of (process.env.K_STYLE ?? 'biological').split(',') as ('mechanical' | 'biological')[]) it(`${seed} ${style}`, () => {
  const y = spaceYard({ style, seed });
  const S = y.s.state;
  const stones = S.bodies.filter((b) => isSmall(b) && b.orbit?.parentId === y.body.id).concat(S.bodies.filter((b) => isSmall(b) && b.orbit && b.orbit.parentId !== y.body.id)).slice(0, 2);
  for (const b of stones) {
    y.st.sky![String(b.id)] = { level: 3, progress: 0 };
    (y.st.mapped ??= {})[String(b.id)] = b.sectors.map((q) => q.index);
  }
  for (const b of stones) for (const id of ['sp_scan', 'sp_miner'] as const) for (let k = 0; k < sizesOf(id, style); k++) {
    const t = spaceTemplates(S, y.st, y.body, style, { [id]: k }).find((x) => x.id === id)!;
    if (process.env.K_GUT && t.parts.life) t.parts = { ...t.parts, life: process.env.K_GUT };
    const d = { ...t, style };
    const a = abilityOf(S, y.st, y.body, d, b, { load: true });
    const q = spaceStats(d);
    appendFileSync(process.env.K_OUT!, `${seed} ${style.slice(0, 3)} ${b.orbit!.parentId === y.body.id ? 'near' : 'far'} ${id}${k} dry ${Math.round(q.dryKg)} days ${q.lifeDays} home ${a.home.ok ? a.home.leftKms.toFixed(2) : 'x'} orbit ${a.orbit?.ok ? a.orbit.leftKms.toFixed(2) : 'x'} back ${a.orbitBack?.ok ? a.orbitBack.leftKms.toFixed(2) : 'x'} load ${a.loadT ?? '-'} out ${Math.round(a.outH ?? 0)} h (wait ${Math.round(a.waitH ?? 0)}) back ${Math.round(a.backH ?? 0)} h\n`);
  }
}, 600_000);
