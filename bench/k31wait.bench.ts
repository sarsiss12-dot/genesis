/**
 * KOMPLEKS-3.1 A3: why vehicles wait. The worlds of scenario M1 (4 chemistries x 3k/50k/500k) and M7 (bio-organic),
 * the first state under the AI controller, DAYS days, nothing injected. Every vehicle-hour is booked under one state
 * read from the public unit data, so the same file measures any build.
 * Usage: SEED=f40-s SET=M1 DAYS=30 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/k31wait.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { colonyFlows } from '../src/sim/life';
import { planHour } from '../src/sim/economy';
import { isDocked, vehicleStats } from '../src/sim/vehicles';
import type { Unit } from '../src/sim/types';

const sp = (over: Partial<SpeciesDesign>): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'S', diet: 'omnivore', ...over }) as SpeciesDesign;
const A = DEFAULT_SPECIES.anatomy;
const LIST: [string, SpeciesDesign][] = [
  ['carbon-land', sp({})],
  ['silicon-aquatic', sp({ biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...A, legs: 0, fins: 4, tail: 'fluke' } })],
  ['boron-amphibious', sp({ biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...A, fins: 2 } })],
  ['hybrid-deep', sp({ biochem: 'carbonSilicon', solvent: 'formamide', habitat: 'subterranean', metabolism: 'chemotroph', diet: null })],
];
/** One word for what a vehicle does this hour. `wait:` are hours the task would go on but for something missing. */
function stateOf(u: Unit, docked: boolean): string {
  const v = u.vehicle!;
  const s = vehicleStats(v.look.parts);
  if (v.retrofit) return 'retrofit';
  if (v.rescue) return 'wait:rescue under way';
  if (u.status === 'stalled') return `wait:stranded (${u.stallReason ?? '?'})`;
  if (u.status === 'moving') return v.task.kind === 'refuel' ? 'drive to dock' : 'drive';
  if (u.surveyEnd >= 0) return 'survey';
  if (v.task.kind === 'refuel' && docked) {
    if (v.warn?.includes('stoku yok')) return `wait:dock without ${s.carrier === 'battery' ? 'charge' : 'fuel'}`;
    if (v.warn?.includes('şebeke yok')) return 'wait:dock off the grid';
    return s.carrier === 'battery' ? 'dock: charging' : v.fuel >= s.fuelCap ? 'dock: sensors charging' : 'dock: filling';
  }
  if (v.task.kind !== 'idle') return v.warn ? `wait:task held (${v.warn.split(':')[0]})` : 'between legs';
  return v.warn ? `wait:parked (${v.warn.split(':')[0]})` : v.why ? `idle:${v.why.split(':')[0]!.replace(/s\d+/g, 's#')}` : 'idle';
}
it('waits', () => {
  const DAYS = Number(process.env.DAYS ?? 30);
  const seed = process.env.SEED ?? 'f40-s';
  const bio = process.env.SET === 'M7';
  const out = [];
  for (const [name, d] of bio ? [LIST[1]!, LIST[2]!] : LIST)
    for (const pop of bio ? [3000, 50000] : [3000, 50000, 500000]) {
      if (process.env.ONLY && process.env.ONLY !== `${name}:${pop}`) continue;
      const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop, ...(bio ? { vehicleStyle: 'biological' as const } : {}) });
      const st = s.state.states[0]!;
      s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
      const col = st.life!.colonies[0]!;
      const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
      const k = String(body.id);
      const by: Record<string, number> = {};
      const grid = { short: 0, spare: 0, charge: 0, cap: 0, n: 0 };
      let crises = 0;
      for (let h = 1; h <= DAYS * 24; h++) {
        for (const e of s.run(60)) if (e.type === 'lifeCrisis' && e.stateId === st.id) crises++;
        for (const u of s.state.units) if (u.kind === 'vehicle' && u.owner === st.id && u.vehicle) {
          const x = stateOf(u, isDocked(s.state, u));
          by[x] = (by[x] ?? 0) + 1;
        }
        if (h % 24 === 0) {
          const p = planHour(s.state, st, col, colonyFlows(s.state, st, col), s.state.lifeNext, false).grid;
          grid.n++;
          for (const c of p.components) {
            grid.short += Math.max(0, c.demandKw - c.servedKw);
            grid.spare += c.spareKw;
            grid.charge += c.charge;
          }
        }
      }
      const mine = s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id && u.vehicle);
      out.push({ name, pop, seed, vehicles: mine.length, carrier: mine.map((u) => vehicleStats(u.vehicle!.look.parts).carrier), km: mine.reduce((a, u) => a + u.vehicle!.km, 0), trips: mine.reduce((a, u) => a + (u.vehicle!.log?.trips ?? 0), 0), wait: Object.entries(by).filter(([x]) => x.startsWith('wait:')).reduce((a, [, v]) => a + v, 0), docked: Object.entries(by).filter(([x]) => x.startsWith('dock:')).reduce((a, [, v]) => a + v, 0), hours: Object.values(by).reduce((a, v) => a + v, 0), by, known: st.known?.[k]?.length ?? 0, assayed: st.assayed?.[k]?.length ?? 0, mined: col.gross?.mined ?? 0, refined: col.gross?.refined ?? 0, made: col.gross?.made ?? 0, science: { ...st.research!.produced }, crises, people: body.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0), grid: { shortKw: Math.round(grid.short / grid.n), spareKw: Math.round(grid.spare / grid.n), chargeKwh: Math.round(grid.charge / grid.n) } });
    }
  writeFileSync(process.env.OUT!, JSON.stringify(out, null, 1));
}, 1e9);
