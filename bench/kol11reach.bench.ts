/**
 * KOLONİ-1.1 (K11-03): which other planets a ready ship reaches on the first day of an ordinary world (sky and ground declared as seen,
 * techs declared): eight settlers without extra load, and a supply ship with 300 rations and 100 portions. K_CASES: habitat-style-seed,
 * K_ALL: with B_MATERIALS (composite hull), K_OUT: a line per planet, with the tiles others own there.
 */
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { habitatOf, targetIssue } from '../src/sim/habitat';
import { closePrereqs } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { ferryFor, usualTrip } from '../src/sim/voyages';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
const say = (x: string) => appendFileSync(process.env.K_OUT!, x + '\n');
for (const c of process.env.K_CASES!.split(',')) it(c, () => {
  const [hab, kind, seed] = c.split('-') as [string, string, string];
  const style = kind === 'mek' ? 'mechanical' as const : 'biological' as const;
  const species = { ...structuredClone(DEFAULT_SPECIES), habitat: hab === 'sea' ? 'aquatic' as const : 'terrestrial' as const, anatomy: { ...DEFAULT_SPECIES.anatomy, fins: hab === 'sea' ? 2 : 0 } };
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species, demoAssets: false, homeworld: 'fitted', startPopulation: 500000, vehicleStyle: style });
  const S = s.state, st = S.states[0]!, col = st.life!.colonies[0]!, body = S.bodies.find((b) => b.id === col.bodyId)!;
  st.research!.done = closePrereqs(new Set([...st.research!.done, style === 'mechanical' ? 'B_SOLAR' : 'A_BIOMASS', 'C_ORBIT', 'A_EXOBIO', 'C_ASTRONOMY', ...(process.env.K_ALL ? ['B_MATERIALS'] : [])]));
  for (const b of S.bodies) if (b.kind !== 'star') { (st.sky ??= {})[String(b.id)] = { level: 3, progress: 0, read: true } as never; (st.mapped ??= {})[String(b.id)] = b.sectors.map((_, i) => i); }
  for (const to of S.bodies.filter((b) => b.kind === 'planet' && b.id !== body.id && !targetIssue(st, b, 'settle') && ['open', 'closed'].includes(habitatOf(S, st, b, style).fit))) {
    const head = `${c} ${to.name} air${to.atmosphereKm} ${habitatOf(S, st, to, style).fit}`;
    const res: string[] = [];
    for (const folk of [8]) {
      const f = ferryFor(S, st, body, to, 'settle', style, { folk, food: 0, liquid: 0, cargo: {} });
      res.push(`f${folk}:${typeof f === 'string' ? f.slice(0, 90) : `OK s${f.size} left${f.leftKg | 0} ${(f.hours / 24) | 0}g wait${(f.waitH / 24) | 0}`}`);
      if (typeof f !== 'string') break;
    }
    const u = ferryFor(S, st, body, to, 'supply', style, { folk: 0, food: 300, liquid: 100, cargo: {} });
    res.push(`sup:${typeof u === 'string' ? u.slice(0, 90) : `OK s${u.size} left${u.leftKg | 0}`}`);
    for (const job of ['settle', 'supply'] as const) {
      const u = usualTrip(S, st, body, to, job, style);
      res.push(`${job}: ${typeof u === 'string' ? u.slice(0, 90) : `s${u.fit.size} ${u.load.food}+${u.load.liquid} left${u.fit.leftKg | 0}`}`);
    }
    const taken = to.sectors.filter((q) => q.owner !== null).length;
    say(`${head} taken${taken}/${to.sectors.length} | ${res.join(' | ')}`);
  }
}, 600000);
