/** F6.3-04: whole-complex demolition, the "Faaliyet" activity data, foundations. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command } from '../src/sim/commands';
import { planHour, reconcileAll } from '../src/sim/economy';
import { demolishComplexPreview } from '../src/sim/complexes';
import { colonyFlows } from '../src/sim/life';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { computeActivity } from '../src/app/activity';
import { placeFoot } from '../src/app/render';
import { testConfig } from './helpers';
import { setStock } from './stock';

const world = (seed = 'f63c') => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  st.research!.done = [...new Set([...st.research!.done, 'B_GEOLOGY', 'B_EXTRACTION', 'B_LOGISTICS', 'A_ECOLOGY', 'C_OPTICS', 'C_OBSERVATION', 'B_MATERIALS'])].sort();
  setStock(s.state, col, { ...col.stock, steel: 5000, wire: 5000, components: 5000, silicate: 5000, carbon: 5000, iron: 5000, copper: 5000 });
  const sec = body.sectors.filter((q) => q.owner === st.id).sort((a, b) => b.population - a.population)[0]!;
  for (const b of Object.keys(sec.buildings)) if (b !== 'housing') delete sec.buildings[b as keyof typeof sec.buildings];
  delete sec.macro;
  reconcileAll(s.state);
  return { s, st, col, body, sec };
};
const env = (x: ReturnType<typeof world>, cmd: Command) => ({ issuer: x.st.id, cmd });
const run = (s: Session, n: number) => {
  for (let i = 0; i < n; i++) s.tick();
};
const buildCampus = (x: ReturnType<typeof world>) => {
  expect(x.s.submit(env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'campus' }))).toEqual({ ok: true });
  x.s.tick();
  for (let k = 0; k < 30 * 1440 && x.col.orders.some((o) => o.complex !== undefined); k += 60) run(x.s, 60);
  const cx = x.sec.macro!.find((c) => c.modules.some((m) => m.type === 'techlab'))!.id;
  return cx;
};

describe('F6.3-04 whole-complex demolition', () => {
  it('one command queues one order for the whole complex; done removes exactly its modules, frees the slot and refunds scrap', () => {
    const x = world();
    const cx = buildCampus(x);
    const c = x.sec.macro!.find((q) => q.id === cx)!;
    const members = c.modules.map((q) => q.id);
    expect(members.length).toBe(3);
    const housing = x.sec.buildings.housing ?? 0;
    const p = demolishComplexPreview(x.s.state, x.st.id, x.body.id, x.sec.index, cx);
    expect(p.ok, p.reason ?? '').toBe(true);
    expect(p.label).toBe('Araştırma kompleksi');
    expect(p.members.map((m) => m.module).sort()).toEqual([...members].sort());
    expect(Object.keys(p.scrap).length).toBeGreaterThan(0);
    expect(x.s.submit(env(x, { type: 'demolishComplex', bodyId: x.body.id, sector: x.sec.index, complex: cx, confirm: true }))).toEqual({ ok: true });
    x.s.tick();
    const g = x.col.orders.filter((o) => o.kind === 'demolish');
    expect(g.length).toBe(1);
    expect([g[0]!.complex, g[0]!.building]).toEqual([cx, null]);
    // The complex works until it is down.
    expect(x.sec.buildings.techlab).toBe(1);
    // A second command for the same complex is refused while queued (no double count).
    expect(validateCommand(x.s.state, env(x, { type: 'demolishComplex', bodyId: x.body.id, sector: x.sec.index, complex: cx, confirm: true })).ok).toBe(false);
    for (let k = 0; k < 20 * 1440 && x.col.orders.some((o) => o.kind === 'demolish'); k += 60) run(x.s, 60);
    expect(x.col.orders.some((o) => o.kind === 'demolish')).toBe(false);
    expect((x.sec.macro ?? []).some((q) => q.id === cx)).toBe(false);
    expect(x.sec.buildings.techlab ?? 0).toBe(0);
    expect(x.sec.buildings.housing ?? 0).toBe(housing);
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('a cancelled demolition leaves the complex whole; save/load keeps it; host and foreign refused', () => {
    const x = world('f63c2');
    const cx = buildCampus(x);
    x.s.submit(env(x, { type: 'demolishComplex', bodyId: x.body.id, sector: x.sec.index, complex: cx, confirm: true }));
    x.s.tick();
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    expect(validateState(back.state)).toEqual([]);
    const g = x.col.orders.filter((o) => o.kind === 'demolish');
    x.s.submit(env(x, { type: 'order', bodyId: x.body.id, orderId: g[0]!.id, op: 'cancel' }));
    x.s.tick();
    expect(x.col.orders.some((o) => o.kind === 'demolish')).toBe(false);
    expect(x.sec.macro!.find((q) => q.id === cx)!.modules.length).toBe(3);
    expect(validateCommand(x.s.state, { issuer: 'host', cmd: { type: 'demolishComplex', bodyId: x.body.id, sector: x.sec.index, complex: cx, confirm: true } }).ok).toBe(false);
    const other = x.s.state.states[1]!;
    expect(validateCommand(x.s.state, { issuer: other.id, cmd: { type: 'demolishComplex', bodyId: x.body.id, sector: x.sec.index, complex: cx, confirm: true } }).ok).toBe(false);
    expect(validateCommand(x.s.state, env(x, { type: 'demolishComplex', bodyId: x.body.id, sector: x.sec.index, complex: 999999, confirm: true })).ok).toBe(false);
  });
});

describe('F6.3-04 activity layer data', () => {
  it('own mines show the hour plan output; foreign tiles show names only; no figure without production', () => {
    const x = world('f63a');
    run(x.s, 120);
    const items = computeActivity(x.s.state, x.st.id, x.body.id, () => true);
    const f = colonyFlows(x.s.state, x.st, x.col);
    const plan = planHour(x.s.state, x.st, x.col, f, x.s.state.tick, false);
    for (const mp of plan.mines) {
      const it = items.find((i) => i.sector === mp.sector)!;
      expect(it.own).toBe(true);
      if (mp.amount > 0) expect(it.parts.join(' ')).toContain(`+${mp.amount} t/sa`);
    }
    // A sector without a mine never carries a "t/sa" mine figure.
    for (const it of items) if (!plan.mines.some((m) => m.sector === it.sector)) expect(it.parts.join(' ')).not.toMatch(/t\/sa/);
    // Another state's view of the same body: no numbers for our sectors.
    const other = x.s.state.states[1]!;
    const seen = computeActivity(x.s.state, other.id, x.body.id, () => true).filter((i) => x.body.sectors[i.sector]!.owner === x.st.id);
    for (const it of seen) {
      expect(it.own).toBe(false);
      expect(it.parts).toEqual([]);
    }
    // Not visible: not listed at all.
    expect(computeActivity(x.s.state, other.id, x.body.id, () => false).filter((i) => x.body.sectors[i.sector]!.owner === x.st.id)).toEqual([]);
  });

  it('foundations: a complex stands upright on its highest ground with a small cut, never on stilts', () => {
    const x = world();
    const r0 = 2400;
    const n = x.body.sectors.length;
    // Ground rising / falling by `slope` along the footprint (body angle in turns).
    const mid = (3 + 0.5) / n;
    const on = (slope: number) => placeFoot(x.body, r0, 0, 3, 0, 3, { at: (a) => 1 + slope * (a - mid) * Math.PI * 2 });
    const flat = mid * Math.PI * 2 + Math.PI / 2;
    for (const slope of [0, 0.03, 0.15, -0.15]) {
      const m = on(slope);
      // The local normal, whatever the slope (KOMPLEKS-1.1).
      expect(m.rot).toBeCloseTo(flat, 9);
      const under = m.ground.slice(1, -1).map((q) => q[1]);
      // The floor (y = 0) cuts at most 5 % of a slot into the high side.
      expect(Math.min(...under)).toBeLessThanOrEqual(1e-6);
      expect(Math.min(...under)).toBeGreaterThanOrEqual(-m.u * 0.05 - 1e-6);
      expect(m.hw * 2).toBeCloseTo(m.u * 3 * 0.76, 6);
    }
    // The broken ground of an older world: cut in, the floor never more than a quarter slot above the middle.
    const steep = on(0.6);
    expect(Math.hypot(steep.x, steep.y)).toBeCloseTo(r0 + steep.u * 0.25, 6);
  });
});
