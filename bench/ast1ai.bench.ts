/**
 * ASTEROİT-1 D: computer states with a stone caught by their home world, nothing injected, the player idle: does one fetch ore by itself?
 * AI_LIST=1 lists the worlds. AI_SEEDS=c3,c4 POP=500000 DAYS=120 OUT=x.jsonl npx vitest run --config bench/vitest.config.ts bench/ast1ai.bench.ts
 */
import { appendFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { skyLevel } from '../src/sim/sky';
import { tonnesIn } from '../src/sim/spaceMining';
import { comesWith } from '../src/sim/ores';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const e = process.env;
const world = (seed: string) => Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), ...(e.AST_OLD ? { richStones: false } : {}), demoAssets: false, homeworld: 'fitted', startPopulation: Number(e.POP ?? 500_000), stateCount: 4 });
const homes = (s: Session) => s.state.states.filter((st) => st.controller === 'ai').map((st) => {
  const home = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
  return { st, home, stones: s.state.bodies.filter((b) => b.family === 'captured' && b.orbit?.parentId === home.id) };
});
if (e.AI_LIST)
  it('worlds', () => {
    for (const p of ['s', 'k', 'c', 'q', 'a']) for (let i = 0; i < 25; i++) {
      const hit = homes(world(`${p}${i}`)).filter((x) => x.stones.length);
      if (hit.length) console.log(`${p}${i}`, hit.map((x) => `st${x.st.id} ${x.st.vehicles?.style ?? ''} ${x.home.name} r${Math.round(x.home.radiusKm)} moons${s0(x)} stone ${x.stones.map((b) => Math.round(b.radiusKm)).join()}`).join(' | '));
    }
  }, 600_000);
const s0 = (x: ReturnType<typeof homes>[number]) => (x.home.atmosphereKm > 0 ? '+air' : '-air');
for (const seed of (e.AI_SEEDS ?? '').split(',').filter(Boolean))
  it(seed, () => {
    const s = world(seed);
    const all = homes(s).filter((x) => x.stones.length);
    const rows = all.map(({ st, home, stones }) => ({ st: st.id, style: st.vehicles?.style, home: home.name, stone: stones.map((b) => b.name), at: {} as Record<string, number>, trips: [] as [number, number][], got: {} as Record<string, number>, notes: [] as string[], waits: {} as Record<string, number> }));
    let slow = 0;
    const heavy: (string | number)[][] = [];
    let crises = 0;
    const total = (x: (typeof all)[number]) => x.stones.reduce((a, b) => a + b.sectors.reduce((q, z) => q + Object.values(z.surface).reduce((m, t) => m + t!, 0) + Object.values(z.underground).reduce((m, t) => m + t!, 0), 0), 0);
    /** What came up along with the ore (ENDÜSTRİ-1): counted beside it, not taken from the deposit. */
    const extra = (x: (typeof all)[number]) => x.stones.reduce((a, b) => a + (b.veins ?? []).reduce((q, v) => q + (v.ore?.with ?? []).reduce((m, [, part]) => m + comesWith(v.ore!, part, v.dug ?? 0), 0), 0), 0);
    const before = all.map(total);
    for (let h = 1; h <= 24 * Number(e.DAYS ?? 120); h++) {
      const t0 = performance.now();
      const events = s.run(60);
      const ms = performance.now() - t0;
      slow = Math.max(slow, ms);
      if (ms > 500) heavy.push([h, Math.round(ms), ...all.map((x) => x.st.runs?.[0]?.note ?? '-')]);
      for (const x of events) {
        if (x.type === 'mineRun') rows.find((r) => r.st === x.stateId)?.[x.what === 'delivered' ? 'trips' : 'trips'].push([h, x.what === 'delivered' ? x.t : -1]);
        if (x.type === 'lifeCrisis' || x.type === 'colonyLost') crises++;
      }
      all.forEach(({ st, stones }, i) => {
        const r = rows[i]!;
        const mark = (k: string, ok: unknown) => { if (ok) r.at[k] ??= h; };
        const col = st.life?.colonies[0];
        for (const t of ['C_LAUNCH', 'C_ORBIT', 'C_ASTEROID', 'B_DEEP_SURVEY']) mark(t, st.research!.done.includes(t));
        mark('observatory', s.state.bodies.some((b) => b.sectors.some((q) => q.owner === st.id && q.buildings.observatory)));
        mark('found', stones.some((b) => skyLevel(st, b) >= 1));
        mark('measured', stones.some((b) => skyLevel(st, b) >= 3));
        mark('pad', s.state.bodies.some((b) => b.sectors.some((q) => q.owner === st.id && q.buildings.launchpad)));
        mark('design', st.vehicles?.blueprints.some((b) => b.name === 'Taş madencisi'));
        mark('ready', col?.yard?.ready.some((c) => c.kit?.anchorN));
        const u = s.state.units.find((q) => q.owner === st.id && q.spaceflight?.kit?.anchorN);
        mark('launched', u);
        mark('anchored', u?.spaceflight?.landed && stones.some((b) => b.id === u.bodyId));
        mark('digging', u?.craft?.work?.op === 'dig');
        mark('lost', u?.spaceflight?.impact);
        for (const [k, t] of Object.entries(u?.craft?.cargo ?? {})) r.got[k] = Math.max(r.got[k] ?? 0, t);
        const run = st.runs?.[0];
        mark('run', run);
        if (run?.wait && run.note) r.waits[run.note] = (r.waits[run.note] ?? 0) + 1;
        const o = col?.yard?.orders[0];
        if (o?.wait) r.waits[`yard: ${o.wait}`] = (r.waits[`yard: ${o.wait}`] ?? 0) + 1;
      });
    }
    let sum = 0;
    all.forEach((x, i) => {
      const r = rows[i]!;
      // Only what lies in a miner: a ship for settlers (KOLONİ-1) carries goods of home.
      const hold = s.state.units.filter((u) => u.owner === x.st.id && u.spaceflight?.kit?.drill).reduce((a, u) => a + tonnesIn(u.craft?.cargo), 0) + (x.st.life?.colonies ?? []).reduce((a, c) => a + (c.yard?.ready ?? []).filter((y) => y.kit?.drill).reduce((q, y) => q + tonnesIn(y.craft?.cargo), 0), 0);
      const brought = r.trips.reduce((a, [, t]) => a + Math.max(0, t), 0);
      const line = { seed, ...r, waits: Object.fromEntries(Object.entries(r.waits).sort((a, b) => b[1] - a[1]).slice(0, 6)), dug: before[i]! - total(x), along: extra(x), hold, brought, pop: x.home.sectors.reduce((a, q) => a + (q.owner === x.st.id ? q.population : 0), 0), slow: Math.round(slow), heavy, crises, done: x.st.research!.done.length };
      if (e.OUT) appendFileSync(e.OUT, `${JSON.stringify(line)}\n`);
      sum += brought + hold;
    });
    // What left the stones of these homes is what their peoples got and hold.
    if (new Set(all.map((x) => x.home.id)).size === 1 && !rows.some((r) => r.at.lost)) {
      // What comes up beside the ore when the hold is full stays there, so of that at most `extra` was carried.
      expect(before[0]! - total(all[0]!)).toBeGreaterThanOrEqual(sum - extra(all[0]!));
      expect(before[0]! - total(all[0]!)).toBeLessThanOrEqual(sum);
    }
  }, 1_800_000);
