/** ASTEROİT-1: how often a new world has a small body near home, over 200 seeds (stars, planets and asteroids as a new game has them). */
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { rockClass } from '../src/sim/smallBodies';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

it('small bodies by world', () => {
  const n = 200;
  const out = { worlds: n, caughtByHome: 0, beside: 0, comet: 0, none: 0, rock: {} as Record<string, number>, homeOres: {} as Record<string, number> };
  for (let k = 0; k < n; k++) {
    const { state } = Session.fromConfig({ ...DEFAULT_CONFIG, seed: `w${k}`, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, startPopulation: 50_000, stateCount: 1 });
    const near = state.bodies.filter((b) => b.family);
    const home = near.filter((b) => b.family === 'captured' && b.orbit!.parentId === state.homeBodyId);
    if (home.length) out.caughtByHome++;
    if (near.some((b) => b.family === 'near')) out.beside++;
    if (near.some((b) => b.family === 'comet')) out.comet++;
    if (!near.length) out.none++;
    for (const b of near) { const c = rockClass(b.traits!); out.rock[c] = (out.rock[c] ?? 0) + 1; }
    for (const r of new Set(home.flatMap((b) => (b.veins ?? []).map((v) => v.resource)))) out.homeOres[r] = (out.homeOres[r] ?? 0) + 1;
  }
  console.log(JSON.stringify(out));
  if (process.env.UZ_OUT) writeFileSync(process.env.UZ_OUT, JSON.stringify(out, null, 1));
  expect(out.worlds).toBe(n);
}, 600_000);
