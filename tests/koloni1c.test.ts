/**
 * KOLONİ-1 (KOL-02/03): settlers, rations and goods leave the books of their colony once, fly, land, and become a settlement only
 * by a kit and work. Declared fixture (tests/koloniYard): technology, stores and the map of the near bodies are given.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { validateCommand, type Command } from '../src/sim/commands';
import { cloneState, Session } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { colonyFlows, colonyOf, reservedCrew } from '../src/sim/life';
import { campFig } from '../src/sim/camps';
import { holdKg } from '../src/sim/hold';
import { useAt } from '../src/sim/stores';
import { projectState } from '../src/net/view';
import type { GameState, VehicleStyle } from '../src/sim/types';
import { koloniYard } from './koloniYard';

const T = 240_000;
const people = (S: GameState, id: number) => S.bodies.flatMap((b) => b.sectors).filter((q) => q.owner === id).reduce((a, q) => a + q.population, 0);
const goods = (style: VehicleStyle) => (style === 'mechanical' ? 'components' : 'biomass');

function voyage(style: VehicleStyle) {
  const w = koloniYard({ style, population: 50_000 });
  const fit = w.fit('sp_settle', w.moon, 3000);
  if (!fit.t) throw new Error(fit.why!.join('|'));
  const craft = w.ship('sp_settle', fit.k);
  return { ...w, craft, style };
}
/** Handles into a copy of a world that goes its own way from here. */
function copy(from: ReturnType<typeof voyage>, state: GameState) {
  const s = new Session(cloneState(state));
  const S = s.state;
  const st = S.states[0]!;
  const judge = (cmd: Command, issuer = st.id) => validateCommand(S, { issuer, cmd });
  const must = (cmd: Command) => {
    expect(judge(cmd)).toEqual({ ok: true });
    s.submit({ issuer: st.id, cmd });
    s.tick();
  };
  const until = (done: () => boolean, hours = 600) => {
    for (let h = 0; h < hours && !done(); h++) s.run(60);
    return done();
  };
  const moon = S.bodies.find((b) => b.id === from.moon.id)!;
  return { s, S, st, judge, must, until, moon, u: () => S.units.find((x) => x.spaceflight?.kit)!, far: () => colonyOf(st, moon.id), sec: () => moon.sectors[S.units.find((x) => x.spaceflight?.kit)!.spaceflight!.landed!.sector]! };
}

describe.each(['mechanical', 'biological'] as const)('KOL-02/03 %s: from the yard to a living settlement', (style) => {
  let w: ReturnType<typeof voyage>;
  let landed: GameState;
  let settled: GameState;
  const load = { folk: 8, food: 600, liquid: 200 };
  beforeAll(() => {
    w = voyage(style);
    w.must({ type: 'settle', op: 'pack', bodyId: w.body.id, craft: w.craft.id, ...load });
    w.must({ ...w.base, op: 'load', craft: w.craft.id, fuelT: w.craft.kit!.tankKg / 1000, cargo: { [goods(style)]: 2 } });
    w.land(w.craft.id, w.moon);
    landed = cloneState(w.S);
    const c = copy(w, landed);
    c.must({ type: 'settle', op: 'found', unitId: c.u().id });
    c.until(() => !!c.far(), 200);
    settled = cloneState(c.S);
  }, T);

  it('settlers and their stores are in the craft and nowhere else; a landing alone founds nothing', () => {
    const c = copy(w, landed);
    const u = c.u();
    expect(u.spaceflight!.landed).toBeDefined();
    expect(u.spaceflight!.kit!.folk).toBe(8);
    expect(u.craft!.larder).toEqual({ food: 600, liquid: 200 });
    // The hold weighs what lies in it.
    expect(holdKg(u.craft!)).toBe(2000 + 600 + 600);
    expect(c.st.life!.colonies).toHaveLength(1);
    expect(c.sec().owner).toBeNull();
    c.s.run(24 * 60);
    expect(c.st.life!.colonies).toHaveLength(1);
    expect(validateState(c.S)).toEqual([]);
  });

  it('leaving takes the people from the colony once, in the minute of the launch', () => {
    const x = koloniYard({ style, population: 50_000 });
    const c = x.ship('sp_settle', 0);
    const order = { type: 'settle', op: 'pack', bodyId: x.body.id, craft: c.id, ...load } as const;
    x.must(order);
    x.must(order);
    expect(x.col.yard!.ready.at(-1)!.pack).toEqual(load);
    x.must({ ...x.base, op: 'launch', craft: c.id });
    let last = people(x.S, x.st.id);
    let food = x.col.food;
    for (let h = 0; h < 200 && !x.flying().length; h++) for (let m = 0; m < 60 && !x.flying().length; m++) {
      last = people(x.S, x.st.id);
      food = x.col.food;
      x.s.tick();
    }
    expect(x.flying()).toHaveLength(1);
    // The same minute may also hold a birth or a death of a colony of 50,000; settlers are eight.
    expect(Math.abs(last - people(x.S, x.st.id) - 8)).toBeLessThanOrEqual(45);
    // Rations for 200 days of eight people and 600 to land; what the colony eats or grows that hour stays well below.
    expect(food - x.col.food).toBeGreaterThan(1600 + 600 - 3000);
    expect(x.flying()[0]!.spaceflight!.kit!.folk).toBe(8);
    expect(x.flying()[0]!.craft!.larder).toEqual({ food: 600, liquid: 200 });
  }, T);

  it('what cannot be packed is refused with its reason', () => {
    const x = copy(w, w.S);
    const y = koloniYard({ style, population: 50_000 });
    const c = y.ship('sp_supply', 0);
    const no = (cmd: Command) => { const v = validateCommand(y.S, { issuer: y.st.id, cmd }); return v.ok ? 'ok' : v.reason; };
    const pack = { type: 'settle', op: 'pack', bodyId: y.body.id, craft: c.id, folk: 0, food: 100, liquid: 0 } as const;
    expect(no(pack)).toBe('ok');
    expect(no({ ...pack, folk: 1 })).toContain('0 yolcu yeri');
    expect(no({ ...pack, food: 9e6 })).toContain('yük bölmesi');
    for (const bad of [-1, 0.5, NaN, Infinity]) expect(no({ ...pack, food: bad })).not.toBe('ok');
    expect(no({ ...pack, craft: 1 })).toContain('araç yok');
    // Another state has no say over it.
    expect(x.judge({ type: 'settle', op: 'found', unitId: 1 })).toMatchObject({ ok: false });
  }, T);

  it('the kit stands after real work with real electricity; the tile and the people change hands once', () => {
    const c = copy(w, landed);
    const u = c.u();
    const dry = u.spaceflight!.dryKg;
    const f = campFig(style === 'mechanical' ? 's_homekit' : 'o_seedkit')!;
    c.must({ type: 'settle', op: 'found', unitId: u.id });
    expect(c.judge({ type: 'settle', op: 'found', unitId: u.id })).toEqual({ ok: false, reason: 'kit zaten kuruluyor' });
    let hours = 0;
    while (!c.far() && hours < 200) {
      expect(c.sec().owner).toBeNull();
      expect(c.sec().population).toBe(0);
      c.s.run(60);
      hours++;
    }
    // Eight people and all robots at full power need work / (8 + hands) hours at least.
    expect(hours).toBeGreaterThanOrEqual(Math.floor(f.work / (8 + f.hands)));
    const col = c.far()!;
    expect(c.sec()).toMatchObject({ owner: c.st.id, population: 8, camp: { n: 1 } });
    expect(c.sec().buildings).toEqual({});
    expect(col.stock).toEqual({});
    // Left over from the way: under two hundred days for each, and a fifth of that in liquid.
    expect(col.food).toBeGreaterThan(8 * 190);
    expect(col.food).toBeLessThanOrEqual(1600);
    expect(col.liquid).toBeLessThanOrEqual(320);
    expect(u.spaceflight!.kit!.folk).toBeUndefined();
    expect(u.spaceflight!.dryKg).toBeLessThan(dry - 1500);
    expect(c.judge({ type: 'settle', op: 'found', unitId: u.id })).toMatchObject({ ok: false });
    // Only the tile the kit stands on is taken.
    expect(c.moon.sectors.filter((q) => q.owner === c.st.id)).toHaveLength(1);
    expect(validateState(c.S)).toEqual([]);
    // The hold empties into the store of that tile, tonne by tonne: nothing appears twice.
    const t = goods(style);
    expect(c.until(() => (col.stock[t] ?? 0) + (u.craft!.cargo[t] ?? 0) === 2 && !u.craft!.cargo[t], 10)).toBe(true);
    expect(col.stock).toEqual({ [t]: 2 });
    expect(validateState(c.S)).toEqual([]);
  });

  it('a set-up that is stopped leaves tile, people and goods as they were; without power it waits', () => {
    const c = copy(w, landed);
    const u = c.u();
    c.must({ type: 'settle', op: 'found', unitId: u.id });
    c.s.run(120);
    c.must({ type: 'settle', op: 'halt', unitId: u.id });
    c.s.run(24 * 60);
    expect(c.st.life!.colonies).toHaveLength(1);
    expect(c.sec().owner).toBeNull();
    expect(u.spaceflight!.kit!.folk).toBe(8);
    expect(u.craft!.cargo).toEqual({ [goods(style)]: 2 });
  });

  it('nobody settles without settlers, on foreign ground, or from orbit', () => {
    const c = copy(w, landed);
    const u = c.u();
    const go = { type: 'settle', op: 'found', unitId: u.id } as const;
    expect(c.judge(go, 999)).toMatchObject({ ok: false });
    c.sec().owner = 77;
    expect(c.judge(go)).toEqual({ ok: false, reason: 'başka bir devletin toprağı' });
    c.sec().owner = null;
    // Taken by somebody else while the robots work: it waits, and nothing changes hands.
    c.must(go);
    c.sec().owner = 77;
    c.s.run(48 * 60);
    expect(c.far()).toBeUndefined();
    expect(u.craft!.work).toMatchObject({ op: 'found', wait: 'başka bir devletin toprağı' });
    c.sec().owner = null;
    const { folk: _f, ...kit } = u.spaceflight!.kit!;
    const { work: _w, ...rest } = u.craft!;
    u.craft = rest;
    u.spaceflight = { ...u.spaceflight!, kit };
    expect(c.judge(go)).toEqual({ ok: false, reason: 'yerleşecek kimse yok: habitat kiti yolcu ister' });
    const { landed: _l, ...up } = u.spaceflight!;
    u.spaceflight = up;
    expect(c.judge(go)).toEqual({ ok: false, reason: 'araç yerde değil' });
  });

  it('forty days on: alive under its roof, no births beyond its beds, no gifts from home', () => {
    const c = copy(w, settled);
    const home = c.st.life!.colonies.find((x) => x.bodyId === w.body.id)!;
    const col = c.far()!;
    c.s.run(40 * 1440);
    const f = colonyFlows(c.S, c.st, col);
    expect(c.sec().population).toBe(8);
    expect(col.health).toBeGreaterThan(800);
    expect(col.food).toBeLessThanOrEqual(f.foodCap);
    expect(home.stock).not.toBe(col.stock);
    expect(Object.keys(col.stock).every((m) => [goods(style), 'silicate', 'steel', 'wire', 'iron', 'carbon', 'copper', 'aluminum'].includes(m) || (col.stock as Record<string, number>)[m]! < 100)).toBe(true);
    expect(validateState(c.S)).toEqual([]);
  }, T);

  it('without electricity the reserve runs out, people fall ill and die by the common rules', () => {
    const c = copy(w, settled);
    const col = c.far()!;
    // Declared: a hit on the ground of the camp.
    c.sec().damage = 1000;
    c.s.run(60);
    expect(c.sec().camp!.up).toBe(0);
    const h0 = col.health;
    c.s.run(24 * 60);
    expect(col.health).toBeLessThan(h0);
    expect(c.sec().population).toBeGreaterThan(0);
    c.s.run(60 * 1440);
    expect(c.sec().population).toBeLessThan(8);
    expect(col.food).toBeLessThanOrEqual(2000);
    expect(validateState(c.S)).toEqual([]);
  }, T);

  it('saved in the middle of the set-up it goes on to the same hour; a rival sees no settlement order', () => {
    const c = copy(w, landed);
    c.must({ type: 'settle', op: 'found', unitId: c.u().id });
    c.s.run(180);
    const back = new Session(loadSave(createSave(c.S, [])).state);
    c.s.run(5 * 1440);
    back.run(2 * 1440);
    const again = new Session(loadSave(createSave(back.state, [])).state);
    again.run(3 * 1440);
    expect(again.hash()).toBe(c.s.hash());
    const seen = projectState(c.S, 999);
    const text = JSON.stringify(seen.units);
    for (const word of ['larder', 'folk', '"work"', 'lifeDays']) expect(text).not.toContain(word);
    expect(JSON.stringify(seen.bodies)).not.toContain('"wh"');
  }, T);

  it('the same people are never counted twice: free hands of the colony know who is packed', () => {
    const c = copy(w, settled);
    const col = c.far()!;
    expect(reservedCrew(c.S, c.st, col)).toBe(0);
    const u = c.u();
    c.until(() => !u.craft!.work, 200);
    // All of them may go back aboard; the camp is then empty and still theirs.
    c.must({ type: 'settle', op: 'stow', unitId: u.id, cargo: {}, folk: 8, food: 0, liquid: 0 });
    if (!c.until(() => u.spaceflight!.kit!.folk === 8, 300)) throw new Error(JSON.stringify([u.craft!.work, col.food, col.liquid]));
    expect(c.sec().population).toBe(0);
    expect(c.sec().owner).toBe(c.st.id);
    expect(validateState(c.S)).toEqual([]);
    // Nobody comes into being in an empty camp.
    c.s.run(20 * 1440);
    expect(c.sec().population).toBe(0);
    expect(useAt(col, c.sec().index, 'steel', 0)).toBe(0);
  }, T);
});
