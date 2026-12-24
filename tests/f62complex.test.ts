/** F6.2-02 / KOMPLEKS-1: ready plans found a complex on a macro slot with its modules; cancel/refund, depots. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command } from '../src/sim/commands';
import { depotOptions, crewPass, BUILD_WORK, reconcileAll } from '../src/sim/economy';
import { planTemplate } from '../src/sim/complexes';
import { HULL_WORK } from '../src/sim/macro';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';
import { setStock } from './stock';

const world = (seed = 'f62c') => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  st.research!.done = [...new Set([...st.research!.done, 'B_GEOLOGY', 'B_EXTRACTION', 'B_LOGISTICS', 'A_ECOLOGY', 'C_OPTICS', 'C_OBSERVATION', 'B_MATERIALS'])].sort();
  setStock(s.state, col, { ...col.stock, steel: 5000, wire: 5000, components: 5000, silicate: 5000, carbon: 5000, iron: 5000, copper: 5000 });
  // A sector of the colony with free macro slots.
  const sec = body.sectors.filter((q) => q.owner === st.id && (q.buildings.housing ?? 0) > 0).sort((a, b) => b.population - a.population)[0]!;
  for (const b of Object.keys(sec.buildings)) if (b !== 'housing') delete sec.buildings[b as keyof typeof sec.buildings];
  delete sec.macro;
  reconcileAll(s.state);
  return { s, st, col, body, sec };
};
const env = (x: ReturnType<typeof world>, cmd: Command) => ({ issuer: x.st.id, cmd });
const run = (s: Session, n: number) => {
  for (let i = 0; i < n; i++) s.tick();
};

describe('F6.2-02 complex templates', () => {
  it('a habitat plan reserves its macro slot, raises the hull, then its modules (no extra capacity)', () => {
    const x = world();
    const p = planTemplate(x.s.state, x.st.id, x.body.id, x.sec.index, 'habitat', null);
    expect(p.ok, p.reason ?? '').toBe(true);
    const [start, w] = p.foot!;
    expect(w).toBe(1);
    expect(p.work).toBe(HULL_WORK[0]! + 2 * 3 * BUILD_WORK.housing);
    const housing0 = x.sec.buildings.housing ?? 0;
    expect(x.s.submit(env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'habitat' }))).toEqual({ ok: true });
    x.s.tick();
    const orders = x.col.orders.filter((o) => o.complex !== undefined);
    expect(orders.map((o) => o.kind)).toEqual(['hull', 'build', 'build']);
    expect(orders.slice(1).every((o) => o.after === orders[0]!.id)).toBe(true);
    // While queued, the footprint is reserved: another plan over it is refused.
    const again = validateCommand(x.s.state, env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'habitat', slot: start }));
    expect(again.ok).toBe(false);
    for (let k = 0; k < 20 * 1440 && x.col.orders.some((o) => o.complex !== undefined); k += 60) run(x.s, 60);
    expect(x.col.orders.some((o) => o.complex !== undefined)).toBe(false);
    expect(x.sec.buildings.housing).toBe(housing0 + 6);
    const cx = x.sec.macro!.find((c) => c.id === orders[0]!.complex)!;
    expect([cx.family, cx.slot, cx.width, cx.modules.map((m) => m.type)]).toEqual(['life', start, 1, ['housing', 'housing']]);
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('a footprint may not leave the sector, overlap a complex or use an unknown plan', () => {
    const x = world();
    const border = planTemplate(x.s.state, x.st.id, x.body.id, x.sec.index, 'works', 3);
    expect(border.ok).toBe(false);
    expect(border.reason).toMatch(/sektör dışında/);
    const over = planTemplate(x.s.state, x.st.id, x.body.id, x.sec.index, 'works', x.sec.macro![0]!.slot);
    expect(over.ok).toBe(false);
    expect(over.reason).toMatch(/dolu/);
    expect(validateCommand(x.s.state, env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'nope' as never })).ok).toBe(false);
    expect(validateCommand(x.s.state, { issuer: 'host', cmd: { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'campus' } }).ok).toBe(false);
  });

  it('cancelling the hull cancels the whole group, frees the slot and refunds every reserved tonne', () => {
    const x = world();
    const before = JSON.stringify(x.col.stock);
    const macro = JSON.stringify(x.sec.macro);
    expect(x.s.submit(env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'works' }))).toEqual({ ok: true });
    x.s.tick();
    const g = x.col.orders.filter((o) => o.complex !== undefined);
    expect(g.length).toBe(3);
    expect(JSON.stringify(x.col.stock)).not.toBe(before);
    expect(x.s.submit(env(x, { type: 'order', bodyId: x.body.id, orderId: g[0]!.id, op: 'cancel' }))).toEqual({ ok: true });
    x.s.tick();
    expect(x.col.orders.some((o) => o.complex !== undefined)).toBe(false);
    expect(JSON.stringify(x.sec.macro)).toBe(macro);
    for (const [m, v] of Object.entries(JSON.parse(before) as Record<string, number>)) expect(x.col.stock[m as keyof typeof x.col.stock] ?? 0, m).toBeGreaterThanOrEqual(v - 1);
  });

  it('save/load mid-construction keeps the group and footprint; replay hash equal', () => {
    const x = world();
    x.s.submit(env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'campus' }));
    run(x.s, 90);
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    const o = back.state.states[0]!.life!.colonies[0]!.orders.find((q) => q.kind === 'hull')!;
    expect(back.state.bodies.find((b) => b.id === x.body.id)!.sectors[x.sec.index]!.macro!.find((c) => c.id === o.complex)!.want?.[1]).toBe(1);
    expect(validateState(back.state)).toEqual([]);
  });

  it('depots that can reach a site are listed nearest walk first', () => {
    const x = world();
    const n = x.body.sectors.length;
    const other = x.body.sectors.find((q) => q.owner === x.st.id && q.index !== x.sec.index);
    if (other) other.buildings.storage = (other.buildings.storage ?? 0) + 1;
    const opts = depotOptions(x.body, x.st.id, x.sec.index, crewPass(x.s.state, x.st.id, x.body));
    expect(opts.length).toBeGreaterThan(0);
    for (let i = 1; i < opts.length; i++) expect(opts[i]!.dist).toBeGreaterThanOrEqual(opts[i - 1]!.dist);
    for (const o of opts) expect(o.dist).toBeLessThanOrEqual(n);
  });
});
