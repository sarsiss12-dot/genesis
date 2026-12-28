/** ASTEROİT-1: tick cost of 0, 20 and 50 miners at work (half dig on a run, half look for ore from orbit), all of them flown there by one real run and then copied. */
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cloneState } from '../src/sim/session';
import type { GameState } from '../src/sim/types';
import { at, stoneYard } from '../tests/stoneYard';

const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)]!;
it('tick cost by number of miners', () => {
  const yard = stoneYard();
  const w = at(yard.s.state, yard.stone.id);
  w.send({ type: 'run', op: 'start', craft: yard.craft.id, from: w.body.id, to: yard.stone.id, minT: 1, repeat: true });
  w.s.tick();
  let orbit: GameState | null = null;
  w.until(() => { if (!orbit && w.u()?.bodyId === yard.stone.id && !w.u().spaceflight!.landed) orbit = cloneState(w.s.state); return w.u()?.craft?.work?.op === 'dig'; });
  const down = w.s.state;
  const one = down.units.find((u) => u.spaceflight?.kit)!;
  const over = orbit!.units.find((u) => u.spaceflight?.kit)!;
  if (process.env.AST_FIX) writeFileSync(process.env.AST_FIX, JSON.stringify({ down: one, over }));
  const load = (n: number) => {
    const h = at(down, yard.stone.id);
    const S = h.s.state;
    const st = S.states[0]!;
    if (!n) { S.units = S.units.filter((u) => !u.spaceflight?.kit); delete st.runs; }
    for (let k = 1; k < n; k++) {
      const u = { ...structuredClone(k % 2 ? over : one), id: S.nextId++ };
      S.units.push(u);
      if (!(k % 2)) st.runs!.push({ ...structuredClone(st.runs![0]!), id: S.nextId++, craft: u.id });
    }
    return { n, s: h.s, ticks: [] as number[], hours: [] as number[], worst: 0 };
  };
  const runs = [0, 20, 50].map(load);
  for (const r of runs) r.s.run(60);
  for (let rep = 0; rep < 6; rep++)
    for (const r of rep % 2 ? [...runs].reverse() : runs)
      for (let i = 0; i < 24 * 60; i++) { const on = r.s.state.tick % 60 === 0; const t = performance.now(); r.s.tick(); const ms = performance.now() - t; (on ? r.hours : r.ticks).push(ms); r.worst = Math.max(r.worst, ms); }
  const out = runs.map((r) => ({ miners: r.n, atStone: r.s.state.units.filter((u) => u.bodyId === yard.stone.id).length, p50: q(r.ticks, 0.5), p95: q(r.ticks, 0.95), hour50: q(r.hours, 0.5), hour95: q(r.hours, 0.95), worst: r.worst, ticks: r.ticks.length }));
  console.log(JSON.stringify(out));
  if (process.env.UZ_OUT) writeFileSync(process.env.UZ_OUT, JSON.stringify(out, null, 1));
  expect(out).toHaveLength(3);
}, 600_000);
