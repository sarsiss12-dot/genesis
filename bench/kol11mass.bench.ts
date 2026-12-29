/**
 * KOLONİ-1.1: what every ready craft does from six start worlds to the nearest moon and to a planet, flown, with the size chosen for it.
 * Run in the tree before and after stores and people were weighed; a declared fixture (all researched, orbits measured, ground mapped).
 */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { nearTargets, offers, type Leg } from '../src/sim/missionFit';
import { spaceStats } from '../src/sim/spaceDesign';
import { spaceYard } from '../tests/spaceYard';

const leg = (l?: Leg) => (!l ? '-' : l.ok ? `${l.leftKms.toFixed(2)}${l.wide ? 'w' : ''}` : `x ${l.why.slice(0, 40)}`);
const out: Record<string, unknown> = {};
for (const seed of (process.env.K_SEEDS ?? 'c,k21,s2,l1-a,a,b').split(',')) for (const style of ['mechanical', 'biological'] as const) {
  it(`${seed} ${style}`, () => {
    const y = spaceYard({ style, seed });
    const S = y.s.state;
    for (const b of S.bodies) if (b.orbit && b.sectors.length) {
      y.st.sky![String(b.id)] = { level: 3, progress: 0 };
      (y.st.mapped ??= {})[String(b.id)] = b.sectors.map((q) => q.index);
    }
    const moon = nearTargets(S, y.st, y.body).find((b) => b.orbit!.parentId === y.body.id) ?? null;
    for (const o of offers(S, y.st, y.body, style, moon)) {
      const q = spaceStats({ ...o.t, style });
      const a = o.ability;
      out[`${seed} ${style.slice(0, 1)} ${o.t.id}`] = { size: o.size, dry: Math.round(q.dryKg), work: q.work, home: leg(a.home), orbit: leg(a.orbit), back: leg(a.orbitBack), land: leg(a.land), landBack: leg(a.landBack), lands: a.orbitBack?.ok ? a.orbitBack.lands : undefined };
    }
    writeFileSync(process.env.K_OUT!, JSON.stringify(out, null, 1));
  }, 600_000);
}
