/**
 * UZAY-ARAÇ-1.1 E: what the observing hour costs with many observatories, and the hourly memory of foreign buildings in a world
 * of many states. Runs on UZAY-ARAÇ-1 (87fb7cd) as well. Declared: observatories with every instrument stand on all own tiles,
 * the ways of all bodies are measured (nothing on the maps yet).
 */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { newComplex, project } from '../src/sim/macro';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

export const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)]!;
export function load(stateCount: number, watch: boolean): Session {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'perf500k', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 500_000, stateCount, meteorsPerDay: 0 });
  s.tick();
  if (watch)
    for (const st of s.state.states) {
      if (!st.life || !st.sky) continue;
      for (const b of s.state.bodies) {
        if (b.kind !== 'star' && !st.life.colonies.some((c) => c.bodyId === b.id)) st.sky[String(b.id)] = { level: 3, progress: 0 };
        for (const sec of b.sectors) {
          if (sec.owner !== st.id || !(sec.macro ?? []).length) continue;
          const c = sec.macro!.find((x) => x.modules.length)! ?? newComplex(s.state, b, sec, 'science', [0, 1], true);
          c.modules.push({ id: s.state.nextId++, type: 'observatory', tier: 's', units: 4, seed: 1, fits: ['telescope', 'wideCam', 'spectrograph', 'infrared', 'radar', 'array'] } as never);
          project(sec);
        }
      }
    }
  return s;
}
it('observing hours', () => {
  const runs = [['1 state', 1, false], ['1 state, observatories', 1, true], ['4 states, observatories', 4, true]].map(([name, n, w]) => ({ name: name as string, s: load(n as number, w as boolean), hour: [] as number[], tick: [] as number[] }));
  for (let day = 0; day < 10; day++)
    for (const r of day % 2 ? [...runs].reverse() : runs)
      for (let k = 0; k < 1440; k++) {
        const t = performance.now();
        r.s.tick();
        (r.s.state.tick % 60 === 0 ? r.hour : r.tick).push(performance.now() - t);
      }
  const out = runs.map((r) => ({ name: r.name, tickP50: q(r.tick, 0.5), tickP95: q(r.tick, 0.95), hourP50: q(r.hour, 0.5), hourP95: q(r.hour, 0.95), hourMax: Math.max(...r.hour), observatories: r.s.state.bodies.flatMap((b) => b.sectors).reduce((a, x) => a + (x.buildings.observatory ?? 0), 0), mapped: Object.values(r.s.state.states[0]!.mapped ?? {}).reduce((a, l) => a + l.length, 0) }));
  if (process.env.UZ_OUT) writeFileSync(process.env.UZ_OUT, JSON.stringify(out, null, 1));
}, 600_000);
