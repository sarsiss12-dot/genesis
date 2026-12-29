/**
 * ASTEROİT-1.1 B: what the ground of home and of the stones near it holds, over many seeds. Ground truth of new worlds, never shown to a
 * player: tonnes and best grade by ore in the tiles of the first colony and three beyond, on the whole home body, and on each stone caught by home,
 * with the kilograms an hour both drills win there. AW_FROM/AW_TO: range of seeds; AW_OLD: stones as ASTEROİT-1 laid them; AW_OUT: a line a world.
 */
import { appendFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { FAMILY_IDS, usualGrade } from '../src/sim/ores';
import { Session } from '../src/sim/session';
import { rockClass } from '../src/sim/smallBodies';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Body, Resource } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const DRILL = { mek: 420, biyo: 340 };
const from = Number(process.env.AW_FROM ?? 0), to = Number(process.env.AW_TO ?? 20);
const prefix = process.env.AW_PREFIX ?? 'w';
it('ground of home and stones', () => {
  for (let k = from; k < to; k++) {
    const { state } = Session.fromConfig({ ...DEFAULT_CONFIG, ...(process.env.AW_OLD ? { richStones: false } : {}), seed: `${prefix}${k}`, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000, stateCount: 1 } as typeof DEFAULT_CONFIG);
    const home = state.bodies.find((b) => b.id === state.homeBodyId)!;
    const n = home.sectors.length;
    const own = home.sectors.filter((q) => q.owner === state.states[0]!.id).map((q) => q.index);
    const near = new Set(own.flatMap((i) => [-3, -2, -1, 0, 1, 2, 3].map((d) => (i + d + n) % n)));
    const holds = (b: Body, ok: (i: number) => boolean) => {
      const out: Partial<Record<Resource, { t: number; g: number }>> = {};
      for (const v of b.veins ?? []) {
        const t = v.sectors.filter(ok).reduce((a, i) => a + ((v.layer === 'surface' ? b.sectors[i]!.surface : b.sectors[i]!.underground)[v.resource] ?? 0), 0);
        if (!t) continue;
        const o = (out[v.resource] ??= { t: 0, g: 0 });
        o.t += t;
        o.g = Math.max(o.g, (v.ore?.g ?? usualGrade(v.resource)) / usualGrade(v.resource));
      }
      return Object.fromEntries(Object.entries(out).map(([r, x]) => [r, [x!.t, +x!.g.toFixed(2)]]));
    };
    const stones = state.bodies.filter((b) => b.kind === 'asteroid').map((b) => ({
      at: b.family === 'captured' ? (b.orbit!.parentId === home.id ? 'home' : 'other') : (b.family ?? 'belt'), rock: b.traits ? rockClass(b.traits) : null, r: b.radiusKm,
      ores: Object.fromEntries((b.veins ?? []).map((v) => [`${v.resource}#${v.id}`, { t: v.sectors.reduce((a, i) => a + ((v.layer === 'surface' ? b.sectors[i]!.surface : b.sectors[i]!.underground)[v.resource] ?? 0), 0), g: v.ore?.g ?? 0, layer: v.layer, mek: Math.round((DRILL.mek * (v.ore?.g ?? 0)) / 1e5) / 10, biyo: Math.round((DRILL.biyo * (v.ore?.g ?? 0)) / 1e5) / 10 }])),
    }));
    const line = { seed: `${prefix}${k}`, tiles: n, near: holds(home, (i) => near.has(i)), home: holds(home, () => true), stones };
    if (process.env.AW_OUT) appendFileSync(process.env.AW_OUT, `${JSON.stringify(line)}\n`);
    expect(FAMILY_IDS.length).toBe(15);
  }
}, 600_000);
