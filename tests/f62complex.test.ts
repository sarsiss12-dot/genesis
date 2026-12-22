/** F6.2-02: complex templates over a real multi-slot footprint, group cancel/refund, depots. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command } from '../src/sim/commands';
import { complexPreview, depotOptions, crewPass, BUILD_WORK } from '../src/sim/economy';
import { COMPLEX_TEMPLATES, COMPLEX_WORK_PERMILLE, slotCount, syncAllSites } from '../src/sim/sites';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';

const world = (seed = 'f62c') => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  st.research!.done = [...new Set([...st.research!.done, 'B_GEOLOGY', 'B_EXTRACTION', 'B_LOGISTICS', 'A_ECOLOGY', 'C_OPTICS', 'C_OBSERVATION', 'B_MATERIALS'])].sort();
  Object.assign(col.stock, { steel: 5000, wire: 5000, components: 5000, silicate: 5000, carbon: 5000, iron: 5000, copper: 5000 });
  // A sector of the colony with room for a 3-slot footprint.
  const sec = body.sectors.filter((q) => q.owner === st.id).sort((a, b) => b.population - a.population)[0]!;
  for (const b of Object.keys(sec.buildings)) if (b !== 'housing') delete sec.buildings[b as keyof typeof sec.buildings];
  syncAllSites(s.state);
  return { s, st, col, body, sec };
};
const env = (x: ReturnType<typeof world>, cmd: Command) => ({ issuer: x.st.id, cmd });
const run = (s: Session, n: number) => {
  for (let i = 0; i < n; i++) s.tick();
};

describe('F6.2-02 complex templates', () => {
  it('a habitat complex reserves three adjacent slots, builds its members and forms one complex (no extra capacity)', () => {
    const x = world();
    const p = complexPreview(x.s.state, x.st.id, x.body.id, x.sec.index, 'habitat');
    expect(p.ok, p.reason ?? '').toBe(true);
    const [start, w] = p.foot!;
    expect(w).toBe(3);
    expect(p.work).toBe(BUILD_WORK.housing + 2 * Math.floor((BUILD_WORK.housing * COMPLEX_WORK_PERMILLE) / 1000));
    const housing0 = x.sec.buildings.housing ?? 0;
    expect(x.s.submit(env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'habitat' }))).toEqual({ ok: true });
    x.s.tick();
    const orders = x.col.orders.filter((o) => o.group !== undefined);
    expect(orders.map((o) => o.slot)).toEqual([start, start + 1, start + 2]);
    expect(new Set(orders.map((o) => o.group)).size).toBe(1);
    // While queued, the footprint is reserved: another template over it is refused.
    const again = validateCommand(x.s.state, env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'habitat', slot: start + 1 }));
    expect(again.ok).toBe(false);
    for (let k = 0; k < 20 * 1440 && x.col.orders.some((o) => o.group !== undefined); k += 60) run(x.s, 60);
    expect(x.col.orders.some((o) => o.group !== undefined)).toBe(false);
    expect(x.sec.buildings.housing).toBe(housing0 + 3);
    const sites = (x.sec.sites ?? []).filter((q) => q.slot >= start && q.slot < start + 3);
    expect(sites.map((q) => q.type)).toEqual(['housing', 'housing', 'housing']);
    expect(new Set(sites.map((q) => q.complex)).size).toBe(1);
    expect(x.sec.complexes?.[String(sites[0]!.complex)]).toBe('civic');
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('a footprint may not cross the sector border, overlap a site or use an unknown template', () => {
    const x = world();
    const slots = slotCount(x.body, x.sec);
    const border = complexPreview(x.s.state, x.st.id, x.body.id, x.sec.index, 'works', slots - 2);
    expect(border.ok).toBe(false);
    expect(border.reason).toMatch(/sınırını aşamaz/);
    const taken = (x.sec.sites ?? [])[0];
    if (taken) {
      const over = complexPreview(x.s.state, x.st.id, x.body.id, x.sec.index, 'works', Math.max(0, Math.min(taken.slot, slots - 3)));
      expect(over.ok).toBe(false);
    }
    expect(validateCommand(x.s.state, env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'nope' as never })).ok).toBe(false);
    expect(validateCommand(x.s.state, { issuer: 'host', cmd: { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'campus' } }).ok).toBe(false);
  });

  it('cancelling one member cancels the whole group and refunds every reserved tonne', () => {
    const x = world();
    const before = JSON.stringify(x.col.stock);
    expect(x.s.submit(env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'works' }))).toEqual({ ok: true });
    x.s.tick();
    const g = x.col.orders.filter((o) => o.group !== undefined);
    expect(g.length).toBe(COMPLEX_TEMPLATES.works.members.length);
    expect(JSON.stringify(x.col.stock)).not.toBe(before);
    // Cancel before any work is done (the crew is still walking or just started: held = cost).
    expect(x.s.submit(env(x, { type: 'order', bodyId: x.body.id, orderId: g[1]!.id, op: 'cancel' }))).toEqual({ ok: true });
    x.s.tick();
    expect(x.col.orders.some((o) => o.group !== undefined)).toBe(false);
    for (const [m, v] of Object.entries(JSON.parse(before) as Record<string, number>)) expect(x.col.stock[m as keyof typeof x.col.stock] ?? 0, m).toBeGreaterThanOrEqual(v - 1);
  });

  it('save/load mid-construction keeps the group and footprint; replay hash equal', () => {
    const x = world();
    x.s.submit(env(x, { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'campus' }));
    run(x.s, 90);
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    const o = back.state.states[0]!.life!.colonies[0]!.orders.find((q) => q.group !== undefined);
    expect(o?.foot?.[1]).toBe(3);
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
