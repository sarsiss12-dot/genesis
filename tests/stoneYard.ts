/**
 * ASTEROİT-1: a declared fixture for the mining tests: the yard of spaceYard.ts (technology, stores and facilities given) in a
 * world with a stone near home whose orbit is said to be measured. Every order and every hour after that is ordinary play.
 */
import { cloneState, Session } from '../src/sim/session';
import { spaceTemplates } from '../src/sim/spaceDesign';
import { validateCommand, type Command } from '../src/sim/commands';
import type { VehicleStyle } from '../src/sim/types';
import { spaceYard } from './spaceYard';

export function stoneYard(o: { seed?: string; style?: VehicleStyle; size?: number; tpl?: 'sp_miner' | 'sp_scan' } = {}) {
  const style = o.style ?? 'mechanical';
  const tpl = o.tpl ?? 'sp_miner';
  const w = spaceYard({ seed: o.seed ?? 'k6', style });
  const S = w.s.state;
  const stone = S.bodies.find((b) => b.family === 'captured' && b.orbit!.parentId === w.body.id)!;
  for (const b of S.bodies) if (b.orbit?.parentId === w.body.id) w.st.sky![String(b.id)] = { ...w.st.sky![String(b.id)], level: 3, progress: 0 };
  const t = spaceTemplates(S, w.st, w.body, style, { sp_miner: o.size ?? 1 }).find((x) => x.id === tpl)!;
  const bp = w.st.vehicles?.nextId ?? 1;
  w.send({ type: 'vehicle', op: 'design', name: tpl, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl, pieces: structuredClone(t.pieces!) });
  w.s.tick();
  w.send({ ...w.base, op: 'build', sector: w.at.index, bp });
  w.s.tick();
  w.until(() => !!w.col.yard?.ready.length);
  return { ...w, stone, t, craft: w.col.yard!.ready[0]! };
}
export type Yard = ReturnType<typeof stoneYard>;
/** Handles into a state that goes its own way from here. */
export function at(state: Session['state'], stoneId: number) {
  const s = new Session(cloneState(state));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const stone = s.state.bodies.find((b) => b.id === stoneId)!;
  const u = () => s.state.units.find((x) => x.owner === st.id && x.spaceflight?.kit)!;
  const judge = (cmd: Command, issuer = st.id) => validateCommand(s.state, { issuer, cmd });
  const send = (cmd: Command) => {
    const v = judge(cmd);
    if (v.ok) s.submit({ issuer: st.id, cmd });
    return v;
  };
  const until = (done: () => boolean, hours = 600) => {
    for (let h = 0; h < hours && !done(); h++) s.run(60);
    return done();
  };
  return { s, st, col, body, stone, u, judge, send, until, run: () => st.runs?.[0] };
}
export type Here = ReturnType<typeof at>;
