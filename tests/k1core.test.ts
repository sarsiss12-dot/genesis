/** KOMPLEKS-1: macro slots, complexes of 1-3 slots with 5/10/15 modules, one plan for preview, validation and apply. */
import { describe, expect, it } from 'vitest';
import { Session, hashState, replay } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command } from '../src/sim/commands';
import { BATTERY_KWH, buildCostV2, buildPreview, BUILD_WORK, damageOrders, gridHour, reconcileAll, total } from '../src/sim/economy';
import { BUILDING_JOBS, colonyFlows } from '../src/sim/life';
import { applyPlan, demolishComplexPreview, hullOf, planAuto, planFound, planGrow, planModules, planRaise } from '../src/sim/complexes';
import { capacityOf, HULL_COST, HULL_WORK, inSync, macroSlots, MODULE_UNITS, PYLON_QUOTA, unitsOf, WIDTH_TECH } from '../src/sim/macro';
import { designOf } from '../src/sim/speciesRules';
import { projectState } from '../src/net/view';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { MacroComplex, MaterialMap } from '../src/sim/types';
import { onlyCoreDepot, testConfig } from './helpers';
import { setStock } from './stock';

const TECHS = ['B_GEOLOGY', 'B_EXTRACTION', 'B_LOGISTICS', 'B_MATERIALS', 'A_ECOLOGY', 'C_OPTICS', 'C_OBSERVATION'];
const world = (o: { seed?: string; techs?: string[] } = {}) => {
  const s = Session.fromConfig(testConfig({ seed: o.seed ?? 'k1', species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  // Declared test setup: known technologies, a full stock and one empty own sector.
  st.research!.done = [...new Set([...st.research!.done, ...(o.techs ?? TECHS)])].sort();
  setStock(s.state, col, { ...col.stock, steel: 5000, wire: 5000, components: 5000, silicate: 9000, carbon: 5000, iron: 5000, copper: 5000 });
  const sec = body.sectors.find((q) => q.owner === st.id && q.population > 0 && !q.macro?.length && macroSlots(body, q).every((v) => v.usable))!;
  // Declared: a depot in the sector before it brings it into service range.
  const near = body.sectors[(sec.index + body.sectors.length - 1) % body.sectors.length]!;
  near.buildings.storage = (near.buildings.storage ?? 0) + 1;
  reconcileAll(s.state);
  return { s, st, col, body, sec };
};
type W = ReturnType<typeof world>;
const env = (x: W, cmd: Command) => ({ issuer: x.st.id, cmd });
const at = (x: W) => ({ type: 'complex' as const, bodyId: x.body.id, sector: x.sec.index });
const run = (s: Session, n: number) => {
  const ev = [];
  for (let i = 0; i < n; i++) ev.push(...s.tick());
  return ev;
};
/** Declared shortcut: a standing complex with finished modules (the build itself is tested separately). */
const stand = (x: W, slot: number, width: number, family: MacroComplex['family'], mods: MacroComplex['modules'][number]['type'][] = [], tier: 's' | 'l' = 's') => {
  const id = x.s.state.nextId++;
  const c: MacroComplex = { id, family, slot, width, modules: mods.map((type) => ({ id: x.s.state.nextId++, type, tier, units: unitsOf(type, tier), seed: 1 })), seed: 1 };
  x.sec.macro = [...(x.sec.macro ?? []), c].sort((a, b) => a.slot - b.slot);
  for (const m of c.modules) x.sec.buildings[m.type] = (x.sec.buildings[m.type] ?? 0) + m.units;
  return c;
};
const sum = (m: MaterialMap) => total(m);
const found = (x: W, slot: number, width: number, n = 1) => planFound(x.s.state, x.st.id, x.body.id, x.sec.index, slot, width, [{ type: 'storage', n }]);

describe('KOMPLEKS-1 slots and widths', () => {
  it('a sector holds 3x1, 2+1 or one mega complex; separate empty slots are not one place', () => {
    for (const widths of [[1, 1, 1], [2, 1], [1, 2], [3]]) {
      const x = world();
      let slot = 0;
      for (const w of widths) {
        const p = found(x, slot, w);
        expect(p.ok, `${widths} @${slot}: ${p.reason}`).toBe(true);
        applyPlan(x.s.state, x.st, x.col, p);
        slot += w;
      }
      expect(x.sec.macro!.map((c) => c.want)).toEqual(widths.map((w, i) => [widths.slice(0, i).reduce((a, b) => a + b, 0), w]));
      expect(found(x, 0, 1).reason).toMatch(/dolu/);
      expect(planFound(x.s.state, x.st.id, x.body.id, x.sec.index, null, 1, [{ type: 'storage', n: 1 }]).reason).toMatch(/sektör dolu/);
      expect(validateState(x.s.state)).toEqual([]);
    }
    const x = world();
    stand(x, 1, 1, 'logistics', ['storage']);
    expect(planFound(x.s.state, x.st.id, x.body.id, x.sec.index, null, 2, [{ type: 'storage', n: 1 }]).reason).toMatch(/bitişik boş/);
    expect(found(x, 0, 2).reason).toMatch(/yuva 2 dolu/);
    expect(found(x, 2, 2).reason).toMatch(/sektör dışında/);
    expect(found(x, 0, 4).ok).toBe(false);
  });

  it('the 6th, 11th and 16th module are refused with the reason', () => {
    for (const w of [1, 2, 3]) {
      const x = world();
      expect(capacityOf({ width: w })).toBe(w * 5);
      expect(found(x, 0, w, w * 5).ok).toBe(true);
      expect(found(x, 0, w, w * 5 + 1).reason).toMatch(/modül yeri yetersiz/);
      const c = stand(x, 0, w, 'logistics', Array.from({ length: w * 5 }, () => 'storage' as const));
      const p = planModules(x.s.state, x.st.id, x.body.id, x.sec.index, c.id, [{ type: 'storage', n: 1 }]);
      expect(p.reason).toMatch(new RegExp(`modül yeri dolu \\(${w * 5}/${w * 5}\\)`));
      expect(validateCommand(x.s.state, env(x, { ...at(x), op: 'module', complex: c.id, modules: [{ type: 'storage', n: 1 }] })).ok).toBe(false);
    }
  });

  it('wider complexes need their existing technologies; foreign, damaged, foreign-family and unknown targets are refused', () => {
    const x = world({ techs: [] });
    x.st.research!.done = x.st.research!.done.filter((t) => !Object.values(WIDTH_TECH).includes(t));
    expect(found(x, 0, 1).ok).toBe(true);
    expect(found(x, 0, 2).reason).toMatch(/araştırma gerekli/);
    x.st.research!.done = [...x.st.research!.done, WIDTH_TECH[2]!].sort();
    expect(found(x, 0, 2).ok).toBe(true);
    expect(found(x, 0, 3).reason).toMatch(/araştırma gerekli/);
    const c = stand(x, 0, 1, 'logistics', ['storage']);
    expect(planModules(x.s.state, x.st.id, x.body.id, x.sec.index, c.id, [{ type: 'housing', n: 1 }]).reason).toMatch(/almaz/);
    expect(planModules(x.s.state, x.st.id, x.body.id, x.sec.index, 999999, [{ type: 'storage', n: 1 }]).reason).toMatch(/yok/);
    const other = x.s.state.states[1]!;
    expect(validateCommand(x.s.state, { issuer: other.id, cmd: { ...at(x), op: 'module', complex: c.id, modules: [{ type: 'storage', n: 1 }] } }).ok).toBe(false);
    expect(validateCommand(x.s.state, { issuer: 'host', cmd: { ...at(x), op: 'module', complex: c.id, modules: [{ type: 'storage', n: 1 }] } }).ok).toBe(false);
    x.sec.damage = 600;
    expect(planModules(x.s.state, x.st.id, x.body.id, x.sec.index, c.id, [{ type: 'storage', n: 1 }]).reason).toMatch(/hasarlı/);
    x.sec.damage = 0;
    // Shape errors never reach the state.
    for (const bad of [{ op: 'found', slot: 0, width: 1, family: 'nope', modules: [{ type: 'storage', n: 1 }] }, { op: 'found', slot: 0, width: 1, family: 'mine', modules: [] }, { op: 'module', complex: c.id, modules: [{ type: 'storage', n: 0 }] }, { op: 'module', complex: c.id, modules: [{ type: 'storage', n: 1e9 }] }, { op: 'toggle', complex: c.id, module: 1 }, { op: 'x', complex: c.id }])
      expect(validateCommand(x.s.state, { issuer: x.st.id, cmd: { ...at(x), ...bad } as unknown as Command }).ok, JSON.stringify(bad)).toBe(false);
  });

  it('two orders for one place in the same tick: one wins, the other is refused; nothing is paid twice', () => {
    const x = world();
    const p = found(x, 0, 1, 5);
    const before = total(x.col.stock);
    const cmd: Command = { ...at(x), op: 'found', slot: 0, width: 1, family: 'logistics', modules: [{ type: 'storage', n: 5 }] };
    x.s.submit(env(x, cmd));
    x.s.submit(env(x, cmd));
    const ev = x.s.tick();
    expect(ev.filter((e) => e.type === 'commandRejected')).toHaveLength(1);
    expect(before - total(x.col.stock)).toBe(sum(p.cost));
    expect(x.sec.macro).toHaveLength(1);
    // Last free module place: the same.
    const y = world();
    const c = stand(y, 0, 1, 'logistics', ['storage', 'storage', 'storage', 'storage']);
    const add: Command = { ...at(y), op: 'module', complex: c.id, modules: [{ type: 'storage', n: 1 }] };
    y.s.submit(env(y, add));
    y.s.submit(env(y, add));
    expect(y.s.tick().filter((e) => e.type === 'commandRejected')).toHaveLength(1);
    expect(y.col.orders.filter((o) => o.complex === c.id)).toHaveLength(1);
  });
});

describe('KOMPLEKS-1 cost, building, growth, cancel', () => {
  it('the catalogue is proportional: large modules cost, work and employ exactly their units', () => {
    const x = world();
    const d = designOf(x.s.state, x.st.id);
    for (const t of ['housing', 'farm', 'pump', 'tank', 'battery'] as const) {
      const p = planFound(x.s.state, x.st.id, x.body.id, x.sec.index, 0, 1, [{ type: t, tier: 'l', n: 1 }]);
      const u = MODULE_UNITS[t].l!;
      const m = p.modules[0]!;
      expect(m.units).toBe(u);
      expect(sum(m.cost)).toBe(u * sum(buildCostV2(d, t)));
      expect(m.work).toBe(u * BUILD_WORK[t]);
      expect(p.jobs).toBe(u * BUILDING_JOBS[t][1]);
      expect(p.work).toBe(m.work + HULL_WORK[0]!);
      expect(sum(p.cost)).toBe(sum(m.cost) + sum(hullOf(d, 0, 1).cost));
    }
  });

  it('a founded complex is paid once, takes real time, holds nothing until its hull stands, then works; preview = result', () => {
    const x = world();
    const p = found(x, 1, 1, 2);
    const cap0 = x.sec.buildings.storage ?? 0;
    x.s.submit(env(x, { ...at(x), op: 'found', slot: 1, width: 1, family: 'logistics', modules: [{ type: 'storage', n: 2 }] }));
    run(x.s, 60);
    const c = x.sec.macro![0]!;
    expect([c.width, c.want, c.modules.length]).toEqual([0, [1, 1], 0]);
    expect(x.sec.buildings.storage ?? 0).toBe(cap0);
    expect(x.col.orders.filter((o) => o.complex === c.id).map((o) => [o.kind, o.wait ?? null])).toEqual([['hull', null], ['build', 'hull'], ['build', 'hull']]);
    const early = x.s.state.tick;
    for (let h = 0; h < 24 * 20 && x.col.orders.length; h++) run(x.s, 60);
    expect(x.s.state.tick - early).toBeGreaterThan(600);
    expect([c.slot, c.width, c.want, c.modules.map((m) => m.units)]).toEqual([1, 1, undefined, [1, 1]]);
    expect(x.sec.buildings.storage).toBe(cap0 + 2);
    expect(p.places).toEqual([2, 5]);
    expect(inSync(x.sec)).toBe(true);
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('growing keeps the running modules, adds places only when the new hull stands, and takes the adjacent slot', () => {
    const x = world();
    const c = stand(x, 1, 1, 'logistics', ['storage', 'storage', 'storage', 'storage', 'storage']);
    const other = stand(x, 2, 1, 'mine', ['mine']);
    const g = planGrow(x.s.state, x.st.id, x.body.id, x.sec.index, c.id, [{ type: 'storage', n: 1 }]);
    expect(g.ok, g.reason ?? '').toBe(true);
    expect(g.foot).toEqual([0, 2]);
    expect(g.hull!.work).toBe(HULL_WORK[1]);
    x.s.submit(env(x, { ...at(x), op: 'grow', complex: c.id, modules: [{ type: 'storage', n: 1 }] }));
    x.s.tick();
    expect([c.slot, c.width, c.want]).toEqual([1, 1, [0, 2]]);
    expect(x.sec.buildings.storage).toBe(5);
    expect(planModules(x.s.state, x.st.id, x.body.id, x.sec.index, c.id, [{ type: 'storage', n: 1 }]).reason).toMatch(/modül yeri dolu/);
    expect(planGrow(x.s.state, x.st.id, x.body.id, x.sec.index, c.id).ok).toBe(false);
    for (let h = 0; h < 24 * 30 && x.col.orders.length; h++) run(x.s, 60);
    expect([c.slot, c.width, c.want, c.modules.length]).toEqual([0, 2, undefined, 6]);
    expect(planGrow(x.s.state, x.st.id, x.body.id, x.sec.index, c.id).reason).toMatch(/bitişik boş yuva yok.*dolu/);
    expect(planGrow(x.s.state, x.st.id, x.body.id, x.sec.index, other.id).reason).toMatch(/bitişik boş yuva yok/);
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('cancelling a growth refunds what is held, gives the slot back and leaves the standing complex as it was', () => {
    const x = world();
    const c = stand(x, 0, 1, 'logistics', ['storage']);
    const was = JSON.stringify(c);
    const before = { ...x.col.stock };
    x.s.submit(env(x, { ...at(x), op: 'grow', complex: c.id, modules: [{ type: 'storage', n: 2 }] }));
    x.s.tick();
    const hull = x.col.orders.find((o) => o.kind === 'hull')!;
    x.s.submit(env(x, { type: 'order', bodyId: x.body.id, orderId: hull.id, op: 'cancel' }));
    x.s.tick();
    expect(x.col.orders.filter((o) => o.complex === c.id)).toHaveLength(0);
    expect(JSON.stringify(c)).toBe(was);
    expect(x.col.stock.steel).toBe(before.steel);
    expect(found(x, 1, 2).ok).toBe(true);
  });

  it('damage: a meteor hit on work costs material again, lost units leave the modules; the gap can be filled up for the missing units only', () => {
    const x = world();
    const c = stand(x, 0, 1, 'life', ['housing'], 'l');
    c.modules[0]!.units = 9;
    x.sec.buildings.housing = 9;
    expect(validateState(x.s.state)).toEqual([]);
    const p = planRaise(x.s.state, x.st.id, x.body.id, x.sec.index, c.id, c.modules[0]!.id);
    expect(p.ok, p.reason ?? '').toBe(true);
    expect([p.modules[0]!.units, p.hull]).toEqual([6, null]);
    x.s.submit(env(x, { ...at(x), op: 'raise', complex: c.id, module: c.modules[0]!.id }));
    run(x.s, 600);
    const o = x.col.orders.find((q) => q.module === c.modules[0]!.id)!;
    // LOJİSTİK-1: work starts when the material has come.
    for (let h = 0; h < 24 && !o.done; h++) run(x.s, 60);
    const done = o.done;
    damageOrders(x.s.state, x.body, x.sec.index, 500);
    expect(o.done).toBeLessThan(done);
    for (let h = 0; h < 24 * 40 && x.col.orders.length; h++) run(x.s, 60);
    expect([c.modules[0]!.units, x.sec.buildings.housing]).toEqual([15, 15]);
  });

  it('switching a module off takes its output, staff and power out and back; stores and homes cannot be switched off', () => {
    const x = world();
    const c = stand(x, 0, 1, 'mine', ['mine']);
    const f0 = colonyFlows(x.s.state, x.st, x.col).demand.mining;
    x.s.submit(env(x, { ...at(x), op: 'toggle', complex: c.id, module: c.modules[0]!.id, on: false }));
    x.s.tick();
    expect(x.sec.buildings.mine ?? 0).toBe(0);
    expect(colonyFlows(x.s.state, x.st, x.col).demand.mining).toBe(f0 - BUILDING_JOBS.mine[1]);
    run(x.s, 120); // the hourly safety net keeps it off
    expect(x.sec.buildings.mine ?? 0).toBe(0);
    expect(validateState(x.s.state)).toEqual([]);
    x.s.submit(env(x, { ...at(x), op: 'toggle', complex: c.id, module: c.modules[0]!.id, on: true }));
    x.s.tick();
    expect(x.sec.buildings.mine).toBe(1);
    const l = stand(x, 1, 1, 'logistics', ['storage']);
    expect(validateCommand(x.s.state, env(x, { ...at(x), op: 'toggle', complex: l.id, module: l.modules[0]!.id, on: false })).ok).toBe(false);
  });

  it('a removed module returns half its material and frees its place; a critical one needs confirmation', () => {
    const x = world();
    const c = stand(x, 0, 1, 'science', ['techlab', 'biolab']);
    const p = demolishComplexPreview(x.s.state, x.st.id, x.body.id, x.sec.index, c.id, c.modules[0]!.id);
    expect(p.members).toHaveLength(1);
    x.s.submit(env(x, { ...at(x), op: 'remove', complex: c.id, module: c.modules[0]!.id, confirm: true }));
    x.col.targets = {};
    const done = [];
    for (let h = 0; h < 24 * 10 && (h === 0 || x.col.orders.length); h++) done.push(...run(x.s, 60));
    const ev = done.find((e) => e.type === 'orderDone' && e.kind === 'demolish');
    expect(ev).toBeDefined();
    expect(c.modules.map((m) => m.type)).toEqual(['biolab']);
    expect(x.sec.buildings.techlab ?? 0).toBe(0);
    expect(p.scrap).toEqual(Object.fromEntries(Object.entries(buildCostV2(designOf(x.s.state, x.st.id), 'techlab')).map(([m, v]) => [m, Math.floor(v! / 2)]).filter(([, v]) => (v as number) > 0)));
    onlyCoreDepot(x.s.state, x.body, x.st.id); // declared: only the start depot is left, so it is critical
    const cap = x.body.sectors.find((q) => q.owner === x.st.id && (q.buildings.storage ?? 0) > 0 && q !== x.sec)!;
    const store = cap.macro!.find((q) => q.modules.some((m) => m.type === 'storage'))!;
    const cmd = { type: 'complex' as const, bodyId: x.body.id, sector: cap.index, op: 'remove' as const, complex: store.id, module: store.modules.find((m) => m.type === 'storage')!.id };
    expect(validateCommand(x.s.state, env(x, { ...cmd, confirm: false })).ok).toBe(false);
    expect(validateCommand(x.s.state, env(x, { ...cmd, confirm: true })).ok).toBe(true);
  });
});

describe('KOMPLEKS-1 one path, no bypass', () => {
  it('five batteries are a valid complex: real storage, no generation, no staff', () => {
    const x = world();
    const gen = (w: W) => gridHour(w.s.state, w.body, w.st, w.col, w.s.state.tick, false).components.reduce((a, c) => a + c.genKw, 0);
    const cap = (w: W) => gridHour(w.s.state, w.body, w.st, w.col, w.s.state.tick, false).components.reduce((a, c) => a + c.capacity, 0);
    const [g0, c0] = [gen(x), cap(x)];
    const p = planFound(x.s.state, x.st.id, x.body.id, x.sec.index, 0, 1, [{ type: 'battery', n: 5 }]);
    expect(p.ok, p.reason ?? '').toBe(true);
    expect([p.jobs, p.powerKw]).toEqual([5 * BUILDING_JOBS.battery[1], 0]);
    stand(x, 0, 1, 'energy', Array.from({ length: 5 }, () => 'battery' as const));
    expect(gen(x)).toBe(g0);
    expect(cap(x) - c0).toBe(5 * BATTERY_KWH);
  });

  it('the old single-building command is a module of a complex and obeys the same limits; pylons have a quota', () => {
    const x = world();
    const cmd: Command = { type: 'build', bodyId: x.body.id, sector: x.sec.index, building: 'storage' };
    for (let k = 0; k < 20; k++) {
      x.s.submit(env(x, cmd));
      x.s.tick();
    }
    const orders = x.col.orders.filter((o) => o.sector === x.sec.index);
    // Three one-slot hulls at most (a complex under construction takes no further single orders).
    expect(orders.filter((o) => o.kind === 'hull').length).toBeLessThanOrEqual(3);
    expect(x.sec.macro!.length).toBeLessThanOrEqual(3);
    expect(buildPreview(x.s.state, x.st.id, x.body.id, x.sec.index, 'storage').ok).toBe(false);
    for (let k = 0; k < 6; k++) x.s.submit(env(x, { type: 'build', bodyId: x.body.id, sector: x.sec.index, building: 'pylon' }));
    x.s.tick();
    expect((x.sec.buildings.pylon ?? 0) + x.col.orders.filter((o) => o.building === 'pylon' && o.sector === x.sec.index).length).toBe(PYLON_QUOTA);
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('planAuto: a free place first, then a larger complex, then a new one', () => {
    const x = world();
    const auto = () => planAuto(x.s.state, x.st.id, x.body.id, x.sec.index, 'storage');
    expect(auto().op).toBe('found');
    const c = stand(x, 0, 1, 'logistics', ['storage']);
    expect([auto().op, auto().complex]).toEqual(['module', c.id]);
    for (let k = 0; k < 4; k++) c.modules.push({ id: x.s.state.nextId++, type: 'storage', tier: 's', units: 1, seed: 1 });
    x.sec.buildings.storage = 5;
    expect(auto().op).toBe('grow');
    x.st.research!.done = x.st.research!.done.filter((t) => t !== WIDTH_TECH[2]);
    expect(auto().op).toBe('found');
  });

  it('automation and AI stay inside the limits for 20 days: no overfull complex, no free building', () => {
    const s = Session.fromConfig(testConfig({ seed: 'k1-ai', species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: s.state.states[0]!.id, controller: 'ai' } });
    const units = () => s.state.bodies.reduce((a, b) => a + b.sectors.reduce((q, x) => q + (x.macro ?? []).reduce((r, c) => r + c.modules.reduce((t, m) => t + m.units, 0), 0), 0), 0);
    let built = 0;
    const u0 = units();
    for (let d = 0; d < 20; d++) {
      for (const e of run(s, 1440)) if (e.type === 'orderDone' && e.kind === 'build' && e.building !== 'pylon') built++;
      for (const b of s.state.bodies) for (const q of b.sectors) for (const c of q.macro ?? []) if (!c.legacy) expect(c.modules.length).toBeLessThanOrEqual(capacityOf(c));
    }
    expect(built).toBeGreaterThan(3);
    // Every new unit came from a finished module order.
    expect(units() - u0).toBeGreaterThanOrEqual(built);
    expect(validateState(s.state)).toEqual([]);
  });

  it('counts changed directly are taken into the ledger; a classic world never gets complexes', () => {
    const x = world();
    x.sec.buildings.mine = 2;
    expect(validateState(x.s.state).length).toBeGreaterThan(0);
    reconcileAll(x.s.state);
    expect(inSync(x.sec)).toBe(true);
    expect(validateState(x.s.state)).toEqual([]);
    const classic = Session.fromConfig(testConfig({ seed: 'k1-classic' }));
    run(classic, 300);
    expect(classic.state.bodies.every((b) => b.sectors.every((q) => q.macro === undefined))).toBe(true);
  });

  it('save/load mid-founding and mid-growth and a replay give the same hash; foreign states see complexes only where they see buildings', () => {
    const s = Session.fromConfig(testConfig({ seed: 'k1-replay', species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
    const st = s.state.states[0]!;
    const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const sec = body.sectors.find((q) => q.owner === st.id && planFound(s.state, st.id, body.id, q.index, null, 1, [{ type: 'storage', n: 1 }]).ok)!;
    const slot = planFound(s.state, st.id, body.id, sec.index, null, 1, [{ type: 'storage', n: 1 }]).foot![0];
    s.submit({ issuer: st.id, cmd: { type: 'complex', bodyId: body.id, sector: sec.index, op: 'found', slot, width: 1, family: 'logistics', modules: [{ type: 'storage', n: 1 }] } });
    run(s, 700);
    const back = loadSave(createSave(s.state, s.log));
    expect(hashState(back.state)).toBe(hashState(s.state));
    const y = new Session(back.state, back.log);
    run(s, 1500);
    run(y, 1500);
    expect(hashState(y.state)).toBe(hashState(s.state));
    expect(hashState(replay(s.state.config, s.log, s.state.tick))).toBe(hashState(s.state));
    for (const o of s.state.states.slice(1)) {
      const v = projectState(s.state, o.id).bodies.find((b) => b.id === body.id);
      for (const q of v?.sectors ?? []) if (q.buildings === null || q.owner === null) expect(q.macro).toBeUndefined();
    }
    const mine = projectState(s.state, st.id).bodies.find((b) => b.id === body.id)!;
    expect(mine.sectors[sec.index]!.macro).toEqual(sec.macro);
  });

  it('hull costs are the published ones', () => expect(HULL_COST.map((c) => total(c))).toEqual([80, 170, 280]));
});
