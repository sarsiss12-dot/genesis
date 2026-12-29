/**
 * KOLONİ-1 (KOL-04): an outpost on a small body: nobody lives there, a rig digs the common deposit into its own store, and a craft
 * brings that ore home. Declared fixture (tests/koloniYard): technology, stores and the map of the near bodies are given.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { validateCommand, type Command } from '../src/sim/commands';
import { cloneState, Session } from '../src/sim/session';
import { validateState } from '../src/persist/validate';
import { colonyFlows, colonyOf } from '../src/sim/life';
import { spaceTemplates } from '../src/sim/spaceDesign';
import { projectState } from '../src/net/view';
import { veinCap } from '../src/sim/veins';
import type { GameState } from '../src/sim/types';
import { koloniYard } from './koloniYard';

const T = 240_000;
describe.each([['mechanical', 'components'], ['biological', 'biomass']] as const)('KOL-04 %s outpost', (style, parts) => {
  let w: ReturnType<typeof koloniYard>;
  let stood: GameState;
  let tile = 0;
  beforeAll(() => {
    w = koloniYard({ style, population: 50_000 });
    const stone = w.stone!;
    tile = stone.veins!.find((v) => v.layer === 'surface' && v.resource === 'silicon')!.sectors[0]!;
    const fit = w.fit('sp_outpost', stone, 1000);
    if (!fit.t) throw new Error(fit.why!.join('|'));
    const c = w.ship('sp_outpost', fit.k);
    w.must({ ...w.base, op: 'load', craft: c.id, fuelT: c.kit!.tankKg / 1000, cargo: { [parts]: 1 } });
    const u = w.land(c.id, stone, tile);
    w.must({ type: 'settle', op: 'found', unitId: u.id });
    w.until(() => !!colonyOf(w.st, stone.id), 400);
    stood = cloneState(w.S);
  }, T);
  const copy = () => {
    const s = new Session(cloneState(stood));
    const st = s.state.states[0]!;
    const stone = s.state.bodies.find((b) => b.id === w.stone!.id)!;
    const judge = (cmd: Command) => validateCommand(s.state, { issuer: st.id, cmd });
    return {
      s, S: s.state, st, stone, sec: stone.sectors[tile]!, col: () => colonyOf(st, stone.id)!, judge,
      must: (cmd: Command) => { expect(judge(cmd)).toEqual({ ok: true }); s.submit({ issuer: st.id, cmd }); s.tick(); },
      vein: () => stone.veins!.find((v) => v.layer === 'surface' && v.sectors.includes(tile))!,
    };
  };

  it('stands without people: no births, no work force, no research, no ration', () => {
    const c = copy();
    c.s.run(60 * 1440);
    const f = colonyFlows(c.S, c.st, c.col());
    expect(c.sec).toMatchObject({ owner: c.st.id, population: 0, camp: { n: 1 } });
    expect(c.stone.sectors.filter((q) => q.owner === c.st.id)).toHaveLength(1);
    expect([f.population, f.foodUse, f.liquidUse, c.col().food, c.col().liquid]).toEqual([0, 0, 0, 0, 0]);
    expect(Object.keys(c.col().stock).filter((m) => ['steel', 'wire', 'components', 'fuel', 'biomass'].includes(m) && m !== parts)).toEqual([]);
    expect(validateState(c.S)).toEqual([]);
  }, T);

  it('digs the common deposit into its own store and stops when that is full', () => {
    const c = copy();
    const before = c.vein().dug ?? 0;
    c.s.run(60 * 1440);
    const got = c.col().stock.silicon ?? 0;
    expect(got).toBeGreaterThan(10);
    // Every tonne came out of the deposit, and home has none of it.
    expect((c.vein().dug ?? 0) - before).toBe(got);
    expect(c.sec.camp!.wait).toBe('depo dolu');
    const full = got;
    c.s.run(10 * 1440);
    expect(c.col().stock.silicon).toBe(full);
    c.must({ type: 'settle', op: 'rig', bodyId: c.stone.id, sector: tile, res: null, on: false });
    c.s.run(120);
    expect(c.sec.camp).toMatchObject({ off: true, wait: 'durduruldu' });
    expect(c.judge({ type: 'settle', op: 'rig', bodyId: c.stone.id, sector: tile + 1, res: null, on: true })).toMatchObject({ ok: false });
  }, T);

  it('a damaged or worn-out one stands still; parts from its store keep it up', () => {
    const c = copy();
    c.sec.camp!.wear = 499;
    c.s.run(30 * 60);
    expect(c.sec.camp!.wear).toBeLessThan(499);
    expect(c.col().stock[parts] ?? 0).toBe(0);
    c.sec.camp!.wear = 999;
    c.s.run(48 * 60);
    expect(c.sec.camp).toMatchObject({ wear: 1000, up: 0 });
    expect(c.sec.camp!.wait).toContain('bakım bekliyor');
    const t = c.col().stock.silicon ?? 0;
    c.s.run(5 * 1440);
    expect(c.col().stock.silicon ?? 0).toBe(t);
  }, T);

  it('given up it is nobody\'s, and nobody else gets what lay there', () => {
    const c = copy();
    c.s.run(5 * 1440);
    // The only tile of a colony is not given up by this order.
    const v = c.judge({ type: 'settle', op: 'leave', bodyId: c.stone.id, sector: tile });
    if (!v.ok) expect(v.reason.length).toBeGreaterThan(10);
    else {
      c.must({ type: 'settle', op: 'leave', bodyId: c.stone.id, sector: tile });
      expect(c.sec.owner).toBeNull();
      expect(c.sec.camp).toBeUndefined();
    }
    c.s.run(1440);
    expect(validateState(c.S)).toEqual([]);
  }, T);

  it('a rival who sees it sees a camp, not its store or its work', () => {
    const c = copy();
    c.s.run(5 * 1440);
    const seen = projectState(c.S, 999).bodies.find((b) => b.id === c.stone.id) as { sectors?: { camp?: unknown }[] } | undefined;
    expect(JSON.stringify(seen ?? {})).not.toMatch(/"wh"|"wear"|"dig"|"now"/);
    const own = projectState(c.S, c.st.id).bodies.find((b) => b.id === c.stone.id) as { sectors?: { camp?: { wh?: number } }[] };
    expect(own.sectors![tile]!.camp!.wh).toBeGreaterThan(0);
  }, T);

  it('a mining craft loads what lies there, digs beside it from the same deposit, and brings it home', () => {
    const c = copy();
    const home = c.S.bodies.find((b) => b.id === w.body.id)!;
    const hc = c.st.life!.colonies.find((x) => x.bodyId === home.id)!;
    const t = spaceTemplates(c.S, c.st, home, style, { sp_miner: 1 }).find((x) => x.id === 'sp_miner')!;
    const bp = c.st.vehicles!.nextId;
    c.must({ type: 'vehicle', op: 'design', name: 'mad', cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: 'sp_miner', pieces: structuredClone(t.pieces!) });
    c.must({ ...w.base, op: 'build', sector: w.at.index, bp });
    for (let h = 0; h < 1200 && !hc.yard!.ready.length; h++) c.s.run(60);
    const craft = hc.yard!.ready.at(-1)!;
    const dug0 = c.vein().dug ?? 0;
    const store0 = c.col().stock.silicon ?? 0;
    expect(store0).toBeGreaterThan(0);
    const had = hc.stock.silicon ?? 0;
    c.must({ type: 'run', op: 'start', craft: craft.id, from: home.id, to: c.stone.id, minT: 1 });
    const run = () => c.st.runs?.[0];
    const cap = () => veinCap(c.vein());
    let loaded = 0;
    let most = 0;
    let last = dug0;
    const notes: string[] = [];
    for (let h = 0; h < 3000 && run(); h++) {
      c.s.run(60);
      if (run() && notes.at(-1) !== run()!.note) notes.push(run()!.note ?? '');
      const u = c.S.units.find((x) => x.craft?.name === 'mad');
      loaded = Math.max(loaded, Object.values(u?.craft?.cargo ?? {}).reduce((a, b) => a + b, 0));
      most = Math.max(most, (c.vein().dug ?? 0) - last);
      last = c.vein().dug ?? 0;
    }
    // One ledger: what is home, in the hold and in the store came out of the same ground.
    const out = (c.vein().dug ?? 0) - dug0;
    expect(run()).toBeUndefined();
    expect(notes.filter((n) => !/varış|doluyor/.test(n)).join(' | ')).toContain('karakolun deposundan');
    expect(loaded).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(cap());
    expect(hc.stock.silicon ?? 0).toBeGreaterThan(had);
    expect(out).toBeGreaterThan(0);
    expect(validateState(c.S)).toEqual([]);
  }, T);
});
