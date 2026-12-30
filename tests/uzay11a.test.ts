/**
 * UZAY-ARAÇ-1.1 A: one craft for one job. What a ready craft is said to do is what it does when it is flown; reaching a body,
 * landing on it and coming back are asked apart; people without a way back are agreed to by themselves.
 */
import { describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { readyTemplates } from '../src/sim/design';
import { lifeKg } from '../src/sim/craft';
import { abilityOf, best, lacksFor, nearTargets, offers } from '../src/sim/missionFit';
import { homeSite, liftoffIssue, planFor, returnOf, landingSite } from '../src/sim/missionOrders';
import { hashState, Session } from '../src/sim/session';
import { dropBoost, validKit, validSpaceflight } from '../src/sim/spaceflight';
import { climbFit, kitOf, spaceStats, spaceTemplates, withoutBoost, SPACE_TEMPLATES } from '../src/sim/spaceDesign';
import { parkingKm } from '../src/sim/transfer';
import { askMore, tileStore } from '../src/sim/stores';
import { yardLab } from '../src/sim/yard';
import type { Body, Material, MaterialMap, VehicleStyle } from '../src/sim/types';
import { spaceYard } from './spaceYard';

const STYLES = ['mechanical', 'biological'] as const;
/** A yard on a world with a moon; its orbit is measured and its ground mapped unless told otherwise (declared fixture). */
function world(style: VehicleStyle = 'mechanical', o: { mapped?: boolean; seed?: string } = {}) {
  const y = spaceYard({ style, seed: o.seed ?? 'c' });
  const S = y.s.state;
  const moon = S.bodies.find((b) => b.orbit?.parentId === y.body.id)!;
  if (moon) {
    y.st.sky![String(moon.id)] = { level: 3, progress: 0 };
    if (o.mapped !== false) (y.st.mapped ??= {})[String(moon.id)] = moon.sectors.map((q) => q.index);
  }
  return { ...y, S, moon };
}
type W = ReturnType<typeof world>;
const launch = (y: W, tpl: 'sp_orbit' | 'sp_land' | 'sp_lander' | 'sp_return' | 'sp_home') => {
  const { bp, r, t } = y.design(tpl);
  expect(r).toMatchObject({ ok: true });
  // Declared: its bill and its propellant lie at the yard, whatever the small store of the fixture holds.
  const s = spaceStats({ ...t, style: y.style });
  const store = tileStore(y.st, y.body, y.col, y.at.index);
  for (const [m, n] of [...Object.entries(s.cost), [s.burns!, s.tankKg / 1000]] as [Material, number][]) {
    (store.stock as MaterialMap)[m] = (store.stock[m] ?? 0) + 3 * n;
    (y.col.stock as MaterialMap)[m] = (y.col.stock[m] ?? 0) + 3 * n;
  }
  expect(y.send({ ...y.base, op: 'build', sector: y.at.index, bp })).toMatchObject({ ok: true });
  expect(y.until(() => !!y.col.yard?.ready.length), y.col.yard?.orders[0]?.wait).toBe(true);
  expect(y.send({ ...y.base, op: 'launch', craft: y.col.yard!.ready[0]!.id })).toMatchObject({ ok: true });
  expect(y.until(() => y.flying().some((u) => u.spaceflight!.ascentS === undefined)), y.col.yard?.ready[0]?.wait).toBe(true);
  return () => y.S.units.find((u) => u.spaceflight)!;
};

describe('UZA1.1 ready craft for one job each', () => {
  it.each(STYLES)('%s: the offers are flown, and each does what is written on it', (style) => {
    const y = world(style);
    const list = offers(y.S, y.st, y.body, style, y.moon);
    const of = (id: string) => list.find((x) => x.t.id === id)!;
    // Its orbit, no ground: it has no legs and says so.
    const orbit = of('sp_orbit').ability;
    expect(orbit.orbit).toMatchObject({ ok: true });
    expect(orbit.land).toMatchObject({ ok: false, why: expect.stringMatching(/iniş ayağı/) });
    // Down, and one way.
    const land = of('sp_land').ability;
    expect(land.land).toMatchObject({ ok: true });
    expect(land.landBack).toMatchObject({ ok: false, why: expect.stringMatching(/tek yön/) });
    expect(of('sp_return').ability.orbitBack).toMatchObject({ ok: true });
    expect(of('sp_capsule').ability.home).toMatchObject({ ok: false, why: expect.stringMatching(/kapsül rampası/) });
    expect(best(list, 'orbit', true)!.t.id).toBe('sp_orbit');
    expect(best(list, 'land', true)!.t.id).toBe('sp_land');
    expect(best(list, 'return', true)).not.toBeNull();
  });
  it('a return from the ground of a moon is a job of its own: only the big light machine does it here', () => {
    const y = world();
    const list = offers(y.S, y.st, y.body, 'mechanical', y.moon);
    expect(list.filter((x) => x.ability.landBack?.ok).map((x) => x.t.id)).toEqual(['sp_return']);
  });
  it('the orbit probe is cheap: less material, work and propellant than the old one of the same people', () => {
    for (const style of STYLES) {
      const y = world(style);
      const of = (id: string) => spaceStats({ ...spaceTemplates(y.S, y.st, y.body, style).find((x) => x.id === id)!, style });
      const [small, old] = [of('sp_orbit'), of('sp_probe')];
      const sum = (c: object) => Object.values(c).reduce((a: number, b) => a + (b as number), 0);
      expect(sum(small.cost)).toBeLessThan(sum(old.cost));
      expect(small.work).toBeLessThan(old.work);
      expect(small.tankKg).toBe(40_000);
      expect(old.tankKg).toBe(100_000);
    }
  });
  it('the estimate of the design screen and the flight agree from every start world', () => {
    for (const seed of ['c', 'k21', 's2', 'l1-a', 'a', 'b']) for (const style of STYLES) {
      const y = world(style, { seed });
      const t = spaceTemplates(y.S, y.st, y.body, style).find((x) => x.id === 'sp_orbit')!;
      expect(climbFit(spaceStats({ ...t, style }), y.body).ok, seed).toBe(true);
      expect(abilityOf(y.S, y.st, y.body, { ...t, style }, null).home, `${seed} ${style}`).toMatchObject({ ok: true });
    }
  });
  it('says what is missing: a map, a measured target, a hold, a research', () => {
    const y = world('mechanical', { mapped: false });
    const probe = spaceTemplates(y.S, y.st, y.body, 'mechanical').find((x) => x.id === 'sp_land')!;
    const spec = { ...probe, style: 'mechanical' as const };
    expect(abilityOf(y.S, y.st, y.body, spec, y.moon).land).toMatchObject({ ok: false, why: expect.stringMatching(/görülmedi/) });
    expect(abilityOf(y.S, y.st, y.body, spec, null, { cargoKg: 3000 }).home).toMatchObject({ ok: false, why: expect.stringMatching(/yük bölmesi/) });
    y.st.sky![String(y.moon.id)]!.level = 1;
    expect(nearTargets(y.S, y.st, y.body)).toEqual([]);
    expect(lacksFor(abilityOf(y.S, y.st, y.body, spec, y.moon), 'orbit', true)).toMatch(/ölçülmedi/);
    y.st.research!.done = y.st.research!.done.filter((t) => t !== 'B_ALLOYS' && t !== 'B_MATERIALS');
    expect(spaceTemplates(y.S, y.st, y.body, 'mechanical').find((x) => x.id === 'sp_return')!.issues.join()).toMatch(/araştırma/);
  });
  it('the first probe is offered no more, but what was made of it goes on', () => {
    const y = world();
    expect(readyTemplates(y.S, y.st, y.body, 'space', 'scout').map((t) => t.id)).toEqual(SPACE_TEMPLATES.filter((x) => x !== 'sp_probe'));
    const { bp, r } = y.design('sp_probe', 'Eski sonda');
    expect(r).toMatchObject({ ok: true });
    expect(y.send({ ...y.base, op: 'build', sector: y.at.index, bp })).toMatchObject({ ok: true });
    y.s.run(60);
    const again = loadSave(createSave(y.S, []));
    expect(hashState(again.state)).toBe(y.s.hash());
    expect(y.until(() => !!y.col.yard?.ready.length)).toBe(true);
    expect(y.col.yard!.ready[0]!.kit).toMatchObject({ tankKg: 100_000, relaunch: true });
    expect(y.col.yard!.ready[0]!.kit!.boost).toBeUndefined();
  });
});

describe('UZA1.1 the take-off belly', () => {
  // The small belly by name: since KOLONİ-1.1 a grown lander without a known target is offered with the large one.
  const kit = (y: W) => kitOf({ ...spaceTemplates(y.S, y.st, y.body, 'biological', { sp_land: 0 }).find((x) => x.id === 'sp_land')!, style: 'biological' });
  it('lifts the craft and is let go in orbit: its weight and tank go, what does not fit falls with it', () => {
    const y = world('biological');
    const k = kit(y);
    expect(k.boost).toMatchObject({ tankKg: 100_000 });
    expect(validKit(k)).toBe(true);
    for (const boost of [{ ...k.boost!, kg: 0 }, { ...k.boost!, tankKg: 1e9 }, { ...k.boost!, more: 1 }, 5]) expect(validKit({ ...k, boost })).toBe(false);
    const s = { position: { x: 1, y: 0 }, velocity: { x: 0, y: 1 }, dryKg: 5020, fuelKg: 20_000, kit: k };
    const d = dropBoost(s);
    expect(d).toMatchObject({ dryKg: 5020 - k.boost!.kg, fuelKg: 12_000, kit: { tankKg: 12_000 } });
    expect(d.kit!.boost).toBeUndefined();
    expect(dropBoost(d)).toBe(d);
    expect(validSpaceflight(d)).toBe(true);
  });
  it('natural orders: grown, launched, lighter in orbit, and down on the moon; the same after a save on the way up', () => {
    const y = world('biological');
    const whole = spaceStats({ ...spaceTemplates(y.S, y.st, y.body, 'biological').find((x) => x.id === 'sp_land')!, style: 'biological' });
    const me = launch(y, 'sp_land');
    expect(me().spaceflight!.kit!.boost).toBeUndefined();
    // Stores of the grown craft are weighed since KOLONİ-1.1: without them it is lighter by its belly.
    expect(me().spaceflight!.dryKg - lifeKg(me().spaceflight!)).toBeLessThan(whole.dryKg - 2000);
    expect(me().craft!.look.pieces!.some((p) => p.part === 'o_stage')).toBe(false);
    expect(withoutBoost(me().craft!.look)).toEqual(me().craft!.look);
    const p = planFor(y.S, y.st.id, me().id, { body: y.moon.id, op: 'land', altitudeKm: parkingKm(y.moon), sector: landingSite(y.st, y.moon)! });
    if (!p.ok) throw new Error(p.reason);
    expect(y.send({ type: 'orbit', op: 'mission', unitId: me().id, atTick: y.S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal })).toMatchObject({ ok: true });
    y.s.tick();
    const twin = new Session(loadSave(createSave(y.S, [])).state);
    expect(y.until(() => !!me().spaceflight!.landed, 80)).toBe(true);
    twin.run(y.S.tick - twin.state.tick);
    expect(twin.hash()).toBe(y.s.hash());
    expect(me()).toMatchObject({ bodyId: y.moon.id, spaceflight: { result: { outcome: 'done' } } });
    // The craft had told beforehand that it is a way without return, in the words of the order.
    const back = returnOf(y.S, y.st, p.end, y.body);
    expect(back.ok).toBe(false);
    expect(liftoffIssue(y.S, me())).toBe(back.ok ? null : back.reason.replace('tek yön: ', ''));
  });
});

describe('ASTEROİT-1 a craft that comes home to the ground', () => {
  it.each(STYLES)('%s: to the orbit of the moon and down on an own tile, by ordinary orders', (style) => {
    const y = world(style);
    const me = launch(y, 'sp_home');
    const fly = (body: Body, op: 'orbit' | 'land', sector?: number) => {
      const p = planFor(y.S, y.st.id, me().id, { body: body.id, op, altitudeKm: parkingKm(body), ...(sector === undefined ? {} : { sector }) });
      if (!p.ok) throw new Error(p.reason);
      expect(y.send({ type: 'orbit', op: 'mission', unitId: me().id, atTick: y.S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal })).toMatchObject({ ok: true });
      y.s.tick();
      expect(y.until(() => !me().spaceflight!.mission && !me().spaceflight!.burn, 1200)).toBe(true);
    };
    fly(y.moon, 'orbit');
    expect(me()).toMatchObject({ bodyId: y.moon.id });
    const site = homeSite(y.st, me().spaceflight!, y.body)!;
    fly(y.body, 'land', site);
    expect(me()).toMatchObject({ bodyId: y.body.id, spaceflight: { landed: { sector: site }, result: { outcome: 'done' } } });
    expect(y.body.sectors[site]!.owner).toBe(y.st.id);
  });
  it('is offered only where there is air, and asks for no composite', () => {
    const y = world();
    const t = spaceTemplates(y.S, y.st, y.body, 'mechanical').find((x) => x.id === 'sp_home')!;
    expect(spaceStats({ ...t, style: 'mechanical' }).cost).not.toHaveProperty('composite');
    expect(spaceTemplates(y.S, y.st, { ...y.body, atmosphereKm: 0 }, 'mechanical').some((x) => x.id === 'sp_home')).toBe(false);
  });
});

describe('UZA1.1 the forecast and the order know the same', () => {
  it('a craft that comes down on a liquid is told that it cannot start again, before it goes', () => {
    const y = world();
    const me = launch(y, 'sp_return');
    const p = planFor(y.S, y.st.id, me().id, { body: y.moon.id, op: 'land', altitudeKm: parkingKm(y.moon), sector: landingSite(y.st, y.moon)! });
    if (!p.ok) throw new Error(p.reason);
    expect(returnOf(y.S, y.st, p.end, y.body)).toMatchObject({ ok: true });
    // The same craft with the same tank, afloat (declared: this moon is dry).
    const afloat = { ...p.end, s: { ...p.end.s, landed: { ...p.end.s.landed!, liquid: true as const } } };
    const told = returnOf(y.S, y.st, afloat, y.body);
    expect(told).toMatchObject({ ok: false, reason: expect.stringMatching(/yüzer rampa/) });
    const u = { ...me(), bodyId: y.moon.id, spaceflight: afloat.s };
    expect(told.ok ? '' : told.reason).toBe(`tek yön: ${liftoffIssue(y.S, u)}`);
  });
  it('people without a way back need a word of their own; machines do not', () => {
    const y = world();
    const me = launch(y, 'sp_lander');
    const p = planFor(y.S, y.st.id, me().id, { body: y.moon.id, op: 'land', altitudeKm: parkingKm(y.moon), sector: landingSite(y.st, y.moon)! });
    if (!p.ok) throw new Error(p.reason);
    expect(returnOf(y.S, y.st, p.end, y.body).ok).toBe(false);
    const cmd = { type: 'orbit' as const, op: 'mission' as const, unitId: me().id, atTick: y.S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal };
    expect(y.send(cmd)).toMatchObject({ ok: false, reason: expect.stringMatching(/dönüş yolu yok/) });
    expect(y.send({ ...cmd, risk: 1 as never }).ok).toBe(false);
    expect(y.send({ ...cmd, risk: true })).toMatchObject({ ok: true });
  });
});

describe('UZA1.1 what held the first craft of small colonies back', () => {
  it('a part of a bill at the yard does not stop the rest from coming', () => {
    const y = world('biological');
    const store = tileStore(y.st, y.body, y.col, y.at.index);
    // Declared: 2 of 4 t lie there. What is asked for is all that has to lie there, so 2 t more are brought.
    (store.stock as MaterialMap).carbon = 2;
    askMore(y.st, y.body, y.col, y.at.index, 'carbon', 2);
    expect(store.call).toMatchObject({ carbon: 4 });
    askMore(y.st, y.body, y.col, y.at.index, 'iron', 0);
    expect(store.call!.iron).toBeUndefined();
  });
  it('a laboratory keeps a crew while a grown craft is built or fills up, and only then', () => {
    const y = world('biological');
    const lab = () => yardLab(y.col);
    expect(lab()).toBe(false);
    const { bp } = y.design('sp_orbit');
    expect(y.send({ ...y.base, op: 'build', sector: y.at.index, bp })).toMatchObject({ ok: true });
    y.s.tick();
    expect(lab()).toBe(true);
    const m = world('mechanical');
    const d = m.design('sp_orbit');
    m.send({ ...m.base, op: 'build', sector: m.at.index, bp: d.bp });
    m.s.tick();
    expect(yardLab(m.col)).toBe(false);
  });
});
