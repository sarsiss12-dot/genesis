import { beforeAll, describe, expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import type { Command } from '../src/sim/commands';
import { METHODS, methodOf } from '../src/sim/ores';
import { cloneState, hashState, Session } from '../src/sim/session';
import { DEEP_SCAN_H, holdT, lodesAt, roomT, SCAN_H, tonnesIn } from '../src/sim/spaceMining';
import { spaceStats } from '../src/sim/spaceDesign';
import { tileStore } from '../src/sim/stores';
import type { GameState, Resource, Unit } from '../src/sim/types';
import { at, stoneYard, type Yard } from './stoneYard';

let yard: Yard;
/** Down on the stone, ground read, the drill about to start. */
let down: GameState;
let id: number;
const here = () => at(down, id);
const left = (h: ReturnType<typeof here>, r: Resource) => h.stone.sectors.reduce((a, q) => a + (q.surface[r] ?? 0) + (q.underground[r] ?? 0), 0);
beforeAll(() => {
  yard = stoneYard();
  id = yard.stone.id;
  const w = at(yard.s.state, id);
  expect(w.send({ type: 'run', op: 'start', craft: yard.craft.id, from: w.body.id, to: id, minT: 1, repeat: true })).toEqual({ ok: true });
  w.s.tick();
  expect(w.until(() => w.u()?.craft?.work?.op === 'dig')).toBe(true);
  down = cloneState(w.s.state);
}, 60_000);

/** Looked at every minute: some steps of a run take less than an hour. */
const minutes = (h: ReturnType<typeof here>, done: () => boolean, most = 40_000) => {
  for (let k = 0; k < most && !done(); k++) h.s.tick();
  return done();
};
const drilling = () => {
  const h = here();
  h.send({ type: 'run', op: 'cancel', run: h.run()!.id });
  h.send({ type: 'mine', unitId: h.u().id, op: 'stop' });
  h.s.tick();
  return h;
};
const best = (h: ReturnType<typeof here>) => lodesAt(h.s.state, h.st, h.stone, h.u().spaceflight!.landed!.sector, 420).find((l) => !l.lock)!;

describe('AST-03 / IND2-12 ore from a real deposit', () => {
  it('the method table is ready for stones and says how: no colony, no second accounting', () => {
    expect(METHODS.find((m) => m.id === 'asteroid')).toMatchObject({ ready: true });
    expect(methodOf(yard.stone, yard.stone.sectors[0]!, { layer: 'surface' }).id).toBe('asteroid');
    const h = here();
    expect(h.stone.sectors.every((q) => q.owner === null && q.population === 0)).toBe(true);
    expect(h.st.life!.colonies).toHaveLength(1);
  });
  it('it hangs on by its anchor on airless ground and stays there', () => {
    const h = here();
    const s = h.u().spaceflight!;
    expect(s.landed).toMatchObject({ held: true });
    expect(s.landed!.speedMs).toBeLessThan(2);
    h.s.run(600);
    expect(h.u().spaceflight!.landed!.sector).toBe(s.landed!.sector);
    expect(h.u().spaceflight!.impact).toBeUndefined();
  });
  it('every tonne in the hold left the ground once; the craft grows heavier by it; by-products count too', () => {
    const h = drilling();
    const l = best(h);
    const before = left(h, l.res);
    const dry = h.u().spaceflight!.dryKg;
    expect(h.send({ type: 'mine', unitId: h.u().id, op: 'dig', res: l.res })).toEqual({ ok: true });
    h.s.run(60 * 3);
    expect(h.u().craft!.work).toMatchObject({ op: 'dig' });
    expect(h.until(() => !h.u().craft!.work, 2000)).toBe(true);
    const got = h.u().craft!.cargo;
    expect(tonnesIn(got)).toBe(holdT(h.u()));
    expect(before - left(h, l.res)).toBe(got[l.res]);
    expect(h.u().spaceflight!.dryKg - dry).toBe(1000 * tonnesIn(got));
    expect(h.judge({ type: 'mine', unitId: h.u().id, op: 'dig', res: l.res })).toMatchObject({ ok: false, reason: expect.stringMatching(/dolu/) });
    expect(validateState(h.s.state)).toEqual([]);
  });
  it('an hour gives what grade and electricity allow; no light and no battery: it waits', () => {
    const h = drilling();
    const l = best(h);
    h.send({ type: 'mine', unitId: h.u().id, op: 'dig', res: l.res });
    h.s.run(61);
    const w = h.u().craft!.work as { rate: number };
    expect(w.rate).toBeLessThanOrEqual(h.u().spaceflight!.kit!.drill!.kgH * (l.ore!.g / 1e6) * 1.35);
    expect(w.rate).toBeGreaterThan(0);
    const u = h.u();
    u.spaceflight = { ...u.spaceflight!, powerWh: 900, kit: { ...u.spaceflight!.kit!, sunW: 0 } };
    h.s.run(60);
    expect(h.u().craft!.work).toMatchObject({ wait: 'batarya doluyor', rate: 0 });
  });
  it('two miners on one vein share its reserve and its hourly limit, whoever they belong to', () => {
    const h = drilling();
    const l = best(h);
    const v = h.stone.veins!.find((x) => x.id === l.vein)!;
    const sector = h.u().spaceflight!.landed!.sector;
    for (const i of v.sectors) h.stone.sectors[i]![v.layer][l.res] = i === sector ? 3 : 0;
    const twin = (n: number): Unit => ({ ...structuredClone(h.u()), id: h.s.state.nextId++, craft: { ...structuredClone(h.u().craft!), name: `T${n}` } });
    h.s.state.units.push(twin(1), twin(2));
    const all = h.s.state.units.filter((x) => x.spaceflight?.kit);
    for (const u of all) {
      u.craft = { ...u.craft!, work: { op: 'dig', res: l.res, kg: 990 } };
      u.spaceflight = { ...u.spaceflight!, kit: { ...u.spaceflight!.kit!, drill: { kgH: 9_000_000, useW: 1 } } };
    }
    h.s.run(180);
    const sum = h.s.state.units.reduce((a, u) => a + (u.craft?.cargo[l.res] ?? 0), 0);
    expect(sum).toBe(3);
    expect(left(h, l.res)).toBe(h.stone.veins!.filter((x) => x !== v && x.resource === l.res).flatMap((x) => x.sectors.map((i) => h.stone.sectors[i]![x.layer][l.res] ?? 0)).reduce((a, b) => a + b, 0));
    // The vein is empty: they stop by themselves.
    expect(h.s.state.units.filter((u) => u.craft).every((u) => !u.craft!.work)).toBe(true);
  });
  it('locked, unknown, unread, wrong tool, wrong place, foreign craft: each refused with its reason', () => {
    const h = drilling();
    const u = h.u();
    const dig = (res: Resource, over: object = {}): Command => ({ type: 'mine', unitId: u.id, op: 'dig', res, ...over });
    const why = (c: Command, issuer?: number) => {
      const v = h.judge(c, issuer);
      return v.ok ? null : v.reason;
    };
    const l = best(h);
    expect(why(dig(l.res))).toBeNull();
    const none = (['iron', 'gold', 'copper', 'uranium'] as Resource[]).find((r) => !lodesAt(h.s.state, h.st, h.stone, u.spaceflight!.landed!.sector).some((x) => x.res === r))!;
    expect(why(dig(none))).toMatch(/bilinmiyor/);
    expect(why(dig(l.res), h.st.id + 999)).not.toBeNull();
    for (const bad of [{ res: 'gold!' }, { most: -1 }, { most: 1.5 }, { most: NaN }, { unitId: 1.5 }]) expect(why(dig(l.res, bad))).not.toBeNull();
    const ice = h.stone.veins!.find((v) => v.resource === 'water');
    if (ice) {
      u.spaceflight = { ...u.spaceflight!, landed: { ...u.spaceflight!.landed!, sector: ice.sectors[0]! } };
      h.st.assayed![String(id)] = [...new Set([...(h.st.assayed![String(id)] ?? []), ice.sectors[0]!])].sort((a, b) => a - b);
      expect(why(dig('water'))).toMatch(/yalnız okunur/);
    }
    const unread = h.stone.sectors.find((q) => !h.st.assayed![String(id)]!.includes(q.index))!.index;
    u.spaceflight = { ...u.spaceflight!, landed: { ...u.spaceflight!.landed!, sector: unread } };
    expect(why(dig(l.res))).toMatch(/okunmadı/);
    const { drill: _d, ...kit } = u.spaceflight!.kit!;
    u.spaceflight = { ...u.spaceflight!, kit };
    expect(why(dig(l.res))).toMatch(/matkabı/);
  });
  it('reading the rock takes hours of electricity: the surface first, what lies below only after', () => {
    const h = drilling();
    const u = h.u();
    const s = u.spaceflight!;
    const unread = h.stone.sectors.find((q) => !h.st.assayed![String(id)]!.includes(q.index))!.index;
    u.spaceflight = { ...s, landed: { ...s.landed!, sector: unread }, powerWh: 5000 };
    expect(lodesAt(h.s.state, h.st, h.stone, unread)).toEqual([]);
    h.send({ type: 'mine', unitId: u.id, op: 'scan' });
    h.s.run(60 * (SCAN_H - 1));
    expect(h.st.assayed![String(id)]).not.toContain(unread);
    h.s.run(61);
    expect(h.st.assayed![String(id)]).toContain(unread);
    expect(h.st.deep?.[String(id)] ?? []).not.toContain(unread);
    h.send({ type: 'mine', unitId: u.id, op: 'scan' });
    expect(h.until(() => !!h.st.deep?.[String(id)]?.includes(unread), DEEP_SCAN_H * 6)).toBe(true);
    // A rival learns nothing of it, nor of the hold and the work.
    const other = projectState(h.s.state, h.st.id + 999);
    expect(JSON.stringify(other.units)).not.toMatch(/"work"|"cargo"|"bp"/);
  });
});

describe('AST-04 the whole way: out, dig, home, into the store, and again', () => {
  it('a run delivers what it dug: the ledger of ground, hold and store closes; a second trip needs a new stage and propellant', () => {
    const h = here();
    const res = (h.u().craft!.work as { res: Resource }).res;
    const ground = left(h, res);
    // Not digging at home meanwhile: the store shows only what the craft brings.
    const had = h.col.stock[res] ?? 0;
    expect(minutes(h, () => h.run()?.aboard !== undefined && !h.u())).toBe(true);
    const c = h.col.yard!.ready.find((x) => x.id === h.run()!.craft)!;
    const cargo = { ...c.craft!.cargo };
    const t = tonnesIn(cargo);
    expect(t).toBe(h.run()!.aboard);
    expect(ground - left(h, res)).toBe(cargo[res]);
    expect(h.s.state.units.some((u) => u.spaceflight?.kit)).toBe(false);
    // The orbit was no delivery, nor is the touch-down: only the emptied hold.
    expect(h.run()!.t).toBe(0);
    expect(minutes(h, () => h.run()!.t > 0, 40 * 60)).toBe(true);
    expect(h.run()).toMatchObject({ trips: 1, t });
    // Nothing at home digs or uses this ore: what is there now came out of the hold.
    expect((h.col.stock[res] ?? 0) - had).toBe(cargo[res]);
    // Repeat: the take-off stage is gone and has to be built again; the propellant comes from the stores.
    const steel = h.col.stock.steel ?? 0;
    expect(h.until(() => !!h.col.yard!.orders.find((o) => o.refit?.id === h.run()!.craft), 120)).toBe(true);
    expect(h.col.stock.steel ?? 0).toBeLessThanOrEqual(steel);
    expect(h.until(() => h.run()?.trips === 2, 900)).toBe(true);
    expect(validateState(h.s.state)).toEqual([]);
  }, 60_000);
  it('saved in the middle of the dig and of the way home it goes on the same', () => {
    const a = here();
    const b = new Session(loadSave(createSave(cloneState(down), [])).state);
    expect(b.hash()).toBe(hashState(down));
    a.s.run(3000);
    b.run(1500);
    const c = new Session(loadSave(createSave(b.state, [])).state);
    c.run(1500);
    expect(c.hash()).toBe(a.s.hash());
    for (const bad of [{ craft: -1 }, { minT: NaN }, { trips: 1.5 }, { res: 'cheese' }, { to: 99_999 }]) {
      const s = cloneState(down);
      Object.assign(s.states[0]!.runs![0]!, bad);
      expect(validateState(s).length, JSON.stringify(bad)).toBeGreaterThan(0);
    }
    const s = cloneState(down);
    s.states[0]!.runs!.push(structuredClone(s.states[0]!.runs![0]!));
    expect(validateState(s).length).toBeGreaterThan(0);
  }, 30_000);
  it('a full store takes what fits and the rest waits in the hold; room lets it go on; nothing is lost', () => {
    const h = here();
    expect(minutes(h, () => h.run()?.aboard !== undefined && !h.u())).toBe(true);
    const c = () => h.col.yard!.ready.find((x) => x.id === h.run()!.craft)!;
    const [res, t] = Object.entries(c().craft!.cargo)[0]! as [Resource, number];
    // Fixture: the player named this place for the load, and every store of the colony is made full of this ore.
    h.run()!.site = c().sector;
    tileStore(h.st, h.body, h.col, c().sector);
    const store = h.col.stores!;
    for (const x of store) x.stock[res] = (x.stock[res] ?? 0) + 100_000;
    h.s.run(240);
    expect(c().craft!.cargo[res] ?? 0).toBe(t);
    expect(h.run()).toMatchObject({ wait: true, note: expect.stringMatching(/yer yok/) });
    for (const x of store) x.stock[res] = 0;
    expect(h.until(() => h.run()?.trips === 1, 40)).toBe(true);
    expect(h.run()!.t).toBe(t);
  }, 30_000);
  it('without a named place a load that finds a full store is hauled to own ground with room, and counted there', () => {
    const h = here();
    expect(minutes(h, () => h.run()?.aboard !== undefined && !h.u())).toBe(true);
    const c = () => h.col.yard!.ready.find((x) => x.id === h.run()!.craft)!;
    const [res, t] = Object.entries(c().craft!.cargo)[0]! as [Resource, number];
    const full = c().sector;
    tileStore(h.st, h.body, h.col, full).stock[res] = 1_000_000;
    expect(h.until(() => c().move !== undefined, 12)).toBe(true);
    // On the way it is still in the hold, and nothing is counted as delivered.
    expect(c().craft!.cargo[res]).toBe(t);
    expect(h.run()).toMatchObject({ trips: 0, t: 0 });
    expect(h.until(() => h.run()!.trips === 1, 200)).toBe(true);
    expect(c().sector).not.toBe(full);
    expect(h.run()!.t).toBe(t);
  }, 30_000);
  it('paused it asks for nothing, resumed it goes on; cancelled the craft stays where it is, with its hold', () => {
    const h = here();
    const r = h.run()!.id;
    expect(h.send({ type: 'run', op: 'pause', run: r })).toEqual({ ok: true });
    expect(h.until(() => !h.u().craft!.work, 600)).toBe(true);
    h.s.run(1440);
    expect(h.u().spaceflight!.landed).toBeDefined();
    h.send({ type: 'run', op: 'resume', run: r });
    h.s.run(180);
    expect(h.u().spaceflight!.landed).toBeUndefined();
    const t = tonnesIn(h.u().craft!.cargo);
    h.send({ type: 'run', op: 'cancel', run: r });
    h.s.run(120);
    expect(h.st.runs).toBeUndefined();
    expect(tonnesIn(h.u().craft!.cargo)).toBe(t);
    expect(h.judge({ type: 'run', op: 'cancel', run: r }).ok).toBe(false);
  });
  it('a craft lost on the way loses its load: nothing arrives, the run ends and says so', () => {
    const h = here();
    expect(h.until(() => !!h.run()?.back && !h.u().spaceflight!.landed)).toBe(true);
    const events: string[] = [];
    const u = h.u();
    u.spaceflight = { ...u.spaceflight!, impact: true };
    for (let k = 0; k < 61; k++) for (const e of h.s.tick()) if (e.type === 'mineRun') events.push(e.what);
    expect(events).toEqual(['lost']);
    expect(h.st.runs).toBeUndefined();
  });
  it('orders that make no sense are refused: twice the same craft, no anchor, more than the hold, no way back without a word', () => {
    const w = at(yard.s.state, id);
    const start = (over: object = {}): Command => ({ type: 'run', op: 'start', craft: yard.craft.id, from: w.body.id, to: id, minT: 1, ...over });
    const why = (over: object) => {
      const v = w.judge(start(over));
      return v.ok ? null : v.reason;
    };
    expect(why({})).toBeNull();
    expect(why({ minT: 999 })).toMatch(/yük bölmesi/);
    expect(why({ to: w.body.id })).not.toBeNull();
    expect(why({ craft: 123_456 })).toMatch(/araç yok/);
    expect(why({ res: 'nothing' })).not.toBeNull();
    expect(why({ minT: -1 })).not.toBeNull();
    expect(why({ site: w.body.sectors.find((q) => q.owner === null)!.index })).toMatch(/sizin değil/);
    const kit = w.col.yard!.ready[0]!.kit!;
    const { shield: _s, ...bare } = kit;
    w.col.yard!.ready[0]!.kit = bare;
    expect(why({})).toMatch(/tek yön/);
    expect(why({ oneWay: true })).toBeNull();
    const { anchorN: _a, ...loose } = kit;
    w.col.yard!.ready[0]!.kit = loose;
    expect(why({})).toMatch(/kıskacı/);
    w.col.yard!.ready[0]!.kit = kit;
    const e = w.st.sky![String(id)]!;
    w.st.sky![String(id)] = { ...e, level: 2 };
    expect(why({})).toMatch(/ölçülmedi/);
    w.st.sky![String(id)] = e;
    w.send(start());
    w.s.tick();
    expect(why({})).toMatch(/zaten/);
  });
  it('the miner is a craft like others: all parts are there, its hold and tanks weigh what they weigh', () => {
    const look = here().u().craft!.look;
    const q = spaceStats(look);
    expect(q.cargoKg).toBe(6000);
    expect(roomT(here().u())).toBe(6);
    const parts = yard.t.pieces!.map((p) => p.part);
    for (const p of ['s_legs', 's_bay', 's_anchor', 's_drill', 's_scan', 's_stage_l']) expect(parts).toContain(p);
    expect(parts.filter((p) => p === 's_chute')).toHaveLength(2);
    // The stage fell away in orbit.
    expect(look.pieces!.some((p) => p.part === 's_stage_l')).toBe(false);
  });
});
