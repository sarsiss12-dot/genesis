/**
 * LOJİSTİK-1.1: what a colony of the AI spends steel and components on (root cause of the "33 % less production" of the scarce
 * aquatic world). Runs on trees before the package as well: only orders, vehicles and their distance are read.
 * Usage: KIND=aquatic POP=500000 SEED=t1-b SCARCE=200 DAYS=365 OUT=x.txt npx vitest run --config bench/vitest.config.ts bench/l11use.bench.ts
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { findBody } from '../src/sim/orbit';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { RESOURCES } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = { land: structuredClone(D), aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign };
it('use', () => {
  const e = process.env;
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: e.SEED ?? 't1-b', species: KINDS[e.KIND ?? 'aquatic']!, demoAssets: false, homeworld: 'fitted', startPopulation: Number(e.POP ?? 500000), mineralAbundance: Number(e.ABUNDANCE ?? 50), ...(e.STATES ? { stateCount: Number(e.STATES) } : {}) });
  // STATES=4 IDX=2: the third people of a world of four, as in bench/k21ai (the first is nobody's then).
  const st = s.state.states[Number(e.IDX ?? 0)]!;
  if (!e.IDX) s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const col = st.life!.colonies[0]!;
  const b = findBody(s.state, col.bodyId)!;
  const scarce = Number(e.SCARCE ?? 1000);
  if (scarce !== 1000) for (const q of b.sectors) for (const m of [q.surface, q.underground]) for (const r of RESOURCES) if (r !== 'water' && m[r]) m[r] = Math.max(1, Math.round((m[r]! * scarce) / 1000));
  const seen = new Set<string>();
  const paid: Record<string, { n: number; steel: number; components: number }> = {};
  const wear = new Map<number, number>();
  let mended = 0;
  const out: string[] = [];
  const days = Number(e.DAYS ?? 365);
  const mine = () => s.state.units.filter((u) => u.owner === st.id && u.vehicle);
  for (let h = 1; h <= days * 24; h++) {
    s.run(60);
    for (const [k, l] of [['bina', col.orders], ['araç', col.vehicleOrders ?? []]] as const) for (const o of l as { id: number; kind: string; cost?: Record<string, number>; held?: Record<string, number> }[]) {
      const id = `${k}${o.id}`;
      const c = o.cost ?? o.held;
      if (seen.has(id) || !c) continue;
      seen.add(id);
      const p = (paid[`${k}:${o.kind}`] ??= { n: 0, steel: 0, components: 0 });
      p.n++;
      p.steel += c.steel ?? 0;
      p.components += c.components ?? 0;
    }
    for (const u of mine()) {
      const c = u.vehicle!.condition;
      const was = wear.get(u.id);
      if (was !== undefined && c > was) mended += Math.ceil((c - was) / 50);
      wear.set(u.id, c);
    }
    if (h % (24 * 60) === 0) out.push(`  gün ${h / 24}: araç ${mine().length}, toplam km ${mine().reduce((a, u) => a + u.vehicle!.km, 0)}, onarım ${mended} bileşen, görev ${JSON.stringify(mine().reduce<Record<string, number>>((a, u) => ((a[u.vehicle!.task.kind] = (a[u.vehicle!.task.kind] ?? 0) + 1), a), {}))}`);
  }
  appendFileSync(e.OUT!, [`== ${e.LABEL ?? ''} ${e.KIND} ${e.POP} ${e.SEED} kıtlık ${scarce}, ${days} gün, karo ${b.sectors.filter((q) => q.owner === st.id).length}, üretilen ${JSON.stringify(col.gross)}`, `  ödenen ${JSON.stringify(paid)}`, ...out, ''].join('\n'));
}, 1e9);
