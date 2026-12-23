/**
 * KOMPLEKS-3: hours until the first element that is neither in the start stock nor in the analysed start land, over
 * many worlds. One scout team, automatic exploration with analysis from hour 0, suggested research; nothing injected.
 * `signalled`: whether any surface tile the species can walk to holds such an element at all (the geology's answer).
 * Usage: KIND=aquatic POP=500000 SEEDS=12 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/k3explore.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { blockedReason } from '../src/sim/speciesRules';
import { RESOURCES } from '../src/sim/types';

const kinds: Record<string, SpeciesDesign> = {
  land: structuredClone(DEFAULT_SPECIES),
  aquatic: { ...structuredClone(DEFAULT_SPECIES), biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon[0]!, habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(DEFAULT_SPECIES), biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } } as SpeciesDesign,
};
it('explore', () => {
  const kind = process.env.KIND ?? 'land';
  const pop = Number(process.env.POP ?? 50000);
  const DAYS = Number(process.env.DAYS ?? 40);
  const out = [];
  for (let k = 0; k < Number(process.env.SEEDS ?? 12); k++) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: `k3-explore-${k}`, species: structuredClone(kinds[kind]!), demoAssets: false, homeworld: 'fitted', startPopulation: pop });
    const st = s.state.states[0]!;
    const body = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
    const n = body.sectors.length;
    const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout')!;
    const start = new Set(Object.keys(st.found ?? {}));
    const home = Math.floor(scout.angle * n);
    // Tiles on foot from the start, both ways, until the ground closes.
    const walk = new Map<number, number>([[home, 0]]);
    for (const d of [1, -1]) for (let i = 1; i < n; i++) {
      const q = (home + d * i + n) % n;
      if (blockedReason(kinds[kind]!, body, body.sectors[q]!)) break;
      walk.set(q, Math.min(walk.get(q) ?? n, i));
    }
    const fresh = [...walk].filter(([i]) => RESOURCES.some((r) => (body.sectors[i]!.surface[r] ?? 0) > 0 && !start.has(r))).map(([, d]) => d);
    s.submit({ issuer: st.id, cmd: { type: 'explore', unitId: scout.id, survey: true } });
    let hour: number | null = null;
    for (let h = 1; h <= DAYS * 24 && hour === null && fresh.length; h++) {
      for (let t = 0; t < 60; t++) s.tick();
      if (Object.keys(st.found ?? {}).some((r) => !start.has(r))) hour = h;
    }
    out.push({ seed: k, walkable: walk.size, signalled: fresh.length > 0, nearest: fresh.length ? Math.min(...fresh) : null, hour, known: st.known![String(body.id)]!.length });
  }
  writeFileSync(process.env.OUT!, JSON.stringify({ kind, pop, out }, null, 1));
}, 1e9);
