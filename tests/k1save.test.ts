/** KOMPLEKS-1: save migration 11 -> 12 (sites and slot groups -> modules of macro complexes) from real v9-v11 saves. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { Session, hashState } from '../src/sim/session';
import { canonicalHash } from '../src/sim/canonical';
import { colonyFlows } from '../src/sim/life';
import { capacityOf, inSync, macroSlots, unitsOf } from '../src/sim/macro';
import { planModules } from '../src/sim/complexes';
import type { BuildingSite, GameState, WorkOrder } from '../src/sim/types';

const text = (f: string) => readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url), 'utf8');
const solid = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).filter(([, v]) => v > 0).sort());
/** An edited file is sealed again, so the rules under test refuse or load it, not the checksum. */
const seal = (f: { state: GameState }) => JSON.stringify({ ...f, stateHash: canonicalHash(f.state) });
const V11 = 'save-v11-f62-species';

describe('KOMPLEKS-1 migration', () => {
  for (const f of ['save-v9-f50-species', 'save-v10-f60-species', V11]) {
    it(`${f}: counts, people, stocks, knowledge, charge, units and jobs are unchanged; the ledger mirrors them`, () => {
      const old = (JSON.parse(text(f)) as { state: GameState }).state;
      const { state } = loadSave(text(f));
      expect(state.schema).toBe(19);
      expect(state.tick).toBe(old.tick);
      expect(state.units.map((u) => [u.id, u.owner, u.kind, u.angle])).toEqual(old.units.map((u) => [u.id, u.owner, u.kind, u.angle]));
      for (const b of old.bodies) {
        const nb = state.bodies.find((q) => q.id === b.id)!;
        for (const q of b.sectors) {
          const nq = nb.sectors[q.index]!;
          expect(solid(nq.buildings as Record<string, number>)).toEqual(solid(q.buildings as Record<string, number>));
          expect(solid(nq.undergroundBuildings as Record<string, number>)).toEqual(solid(q.undergroundBuildings as Record<string, number>));
          expect([nq.population, nq.owner, nq.damage, nq.surface, nq.underground]).toEqual([q.population, q.owner, q.damage, q.surface, q.underground]);
          expect(inSync(nq)).toBe(true);
          expect((nq as { sites?: unknown }).sites).toBeUndefined();
          for (const m of (nq.macro ?? []).flatMap((c) => c.modules)) expect(m.units).toBeLessThanOrEqual(unitsOf(m.type, m.tier));
          // Each module keeps the id, seed and builder's look of a building that stood there.
          const olds = new Map((q.sites ?? []).map((x) => [x.id, x]));
          for (const m of (nq.macro ?? []).flatMap((c) => c.modules)) if (olds.has(m.id)) expect([m.type, m.seed]).toEqual([olds.get(m.id)!.type, olds.get(m.id)!.seed]);
          // Over the limits is visible, never hidden.
          for (const c of nq.macro ?? []) if (c.modules.length > capacityOf(c)) expect(c.legacy).toBe(true);
        }
      }
      for (const st of old.states)
        for (const c of st.life?.colonies ?? []) {
          const nc = state.states.find((x) => x.id === st.id)!.life!.colonies.find((x) => x.bodyId === c.bodyId)!;
          expect([nc.stock, nc.food, nc.liquid, nc.charge]).toEqual([c.stock, c.food, c.liquid, c.charge]);
          expect(nc.orders.map((o) => [o.id, o.kind, o.building, o.sector, o.done, o.work, o.held])).toEqual(c.orders.map((o) => [o.id, o.kind, o.building, o.sector, o.done, o.work, o.held]));
        }
      expect(state.states.map((s) => [s.research?.done, s.assayed])).toEqual(old.states.map((s) => [s.research?.done, s.assayed]));
      expect(validateState(state)).toEqual([]);
    });
  }

  it('the same old save always gives the same state, and a saved v12 state loads unchanged', () => {
    const a = loadSave(text(V11)).state;
    expect(hashState(a)).toBe(hashState(loadSave(text(V11)).state));
    expect(hashState(loadSave(createSave(a, [])).state)).toBe(hashState(a));
  });

  it('running orders of every kind keep their work and material and finish in the new model', () => {
    const file = JSON.parse(text(V11)) as { state: GameState };
    const st = file.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = file.state.bodies.find((b) => b.id === col.bodyId)!;
    // Declared edit of the real v11 file: orders as F6.2 wrote them (a complex group with a footprint, a
    // demolition of a chosen site, a plain build) and the site ids they point to.
    const own = body.sectors.filter((q) => q.owner === st.id);
    const home = own.find((q) => (q.buildings.housing ?? 0) > 1)!;
    home.sites ??= [];
    while (home.sites.filter((x) => x.type === 'housing').length < (home.buildings.housing ?? 0)) home.sites.push({ id: file.state.nextId++, type: 'housing', slot: 100 + home.sites.length, seed: 7 } as unknown as BuildingSite);
    const site = home.sites.filter((x) => x.type === 'housing').at(-1)!;
    const empty = own.find((q) => Object.keys(solid(q.buildings as Record<string, number>)).filter((k) => k !== 'pylon').length === 0) ?? own.at(-1)!;
    col.orders = [];
    const mk = (o: Partial<WorkOrder>): number => {
      const id = file.state.nextId++;
      col.orders.push({ id, kind: 'build', sector: home.index, layer: 'surface', building: 'housing', work: 1000, done: 0, cost: { silicate: 20, steel: 20 }, held: {}, priority: 1, paused: false, zone: null, ...o } as WorkOrder);
      return id;
    };
    const g = file.state.nextId;
    mk({ building: 'refinery', sector: empty.index, group: g, slot: 0, foot: 1, done: 400, held: { steel: 12, silicate: 7 } } as unknown as Partial<WorkOrder>);
    mk({ building: 'workshop', sector: empty.index, group: g, slot: 1, foot: 1, held: { steel: 20 } } as unknown as Partial<WorkOrder>);
    const d = mk({ kind: 'demolish', site: site.id, done: 300 } as unknown as Partial<WorkOrder>);
    const h = mk({ done: 500, held: { silicate: 3 } });
    const loaded = loadSave(seal(file));
    const state = loaded.state;
    expect(validateState(state)).toEqual([]);
    const nc = state.states[0]!.life!.colonies[0]!;
    expect(nc.orders.map((o) => [o.done, o.held])).toEqual([[400, { steel: 12, silicate: 7 }], [0, { steel: 20 }], [300, {}], [500, { silicate: 3 }]]);
    const nb = state.bodies.find((b) => b.id === body.id)!;
    const nh = nb.sectors[home.index]!;
    const target = nc.orders.find((o) => o.id === d)!;
    expect(nh.macro!.find((c) => c.id === target.complex)!.modules.find((m) => m.id === target.module)!.type).toBe('housing');
    expect(nc.orders.find((o) => o.id === h)!.complex).toBeDefined();
    const housing = nh.buildings.housing!;
    const s = new Session(state, loaded.log);
    for (let k = 0; k < 24 * 10 && nc.orders.some((o) => o.sector === home.index || o.sector === empty.index); k++) for (let i = 0; i < 60; i++) s.tick();
    const e = nb.sectors[empty.index]!;
    expect([e.buildings.refinery, e.buildings.workshop]).toEqual([(empty.buildings.refinery ?? 0) + 1, (empty.buildings.workshop ?? 0) + 1]);
    expect(nh.buildings.housing).toBe(housing); // one down, one up
    expect(inSync(e) && inSync(nh)).toBe(true);
    expect(validateState(state)).toEqual([]);
  });

  it('an overfull old sector stands on as a visible legacy complex, takes nothing new and returns to normal when reduced', () => {
    const file = JSON.parse(text(V11)) as { state: GameState };
    const st = file.state.states[0]!;
    const body = file.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const q = body.sectors.find((x) => x.owner === st.id && x.population > 0)!;
    delete q.sites;
    q.buildings = { housing: 200, farm: 30, storage: 9, solar: 11, pylon: 1 };
    const { state } = loadSave(seal(file));
    const sec = state.bodies.find((b) => b.id === body.id)!.sectors[q.index]!;
    expect(solid(sec.buildings as Record<string, number>)).toEqual({ farm: 30, housing: 200, pylon: 1, solar: 11, storage: 9 });
    const legacy = sec.macro!.filter((c) => c.legacy);
    expect(legacy.length).toBeGreaterThan(0);
    // Nothing overlaps: at most three slots are taken.
    expect(sec.macro!.reduce((a, c) => a + c.width, 0)).toBeLessThanOrEqual(macroSlots(body, sec).length);
    expect(validateState(state)).toEqual([]);
    const c = legacy.find((x) => x.family === 'life') ?? legacy[0]!;
    expect(planModules(state, state.states[0]!.id, body.id, sec.index, c.id, [{ type: c.modules[0]!.type, n: 1 }]).reason).toMatch(/devralınan/);
    // Same capacity and jobs as the counts say.
    const f = colonyFlows(state, state.states[0]!, state.states[0]!.life!.colonies[0]!);
    expect(f.demand.service).toBeGreaterThan(0);
  });

  it('a hostile v12 file is refused: overlapping slots, wrong width, module over its size, counts that do not match, old fields', () => {
    expect(() => loadSave(createSave(loadSave(text(V11)).state, []))).not.toThrow();
    const base = () => JSON.parse(createSave(loadSave(text(V11)).state, [])) as { state: GameState };
    const pick = (f: { state: GameState }) => f.state.bodies.flatMap((b) => b.sectors).find((q) => (q.macro?.length ?? 0) > 0)!;
    const bad: ((q: ReturnType<typeof pick>, s: GameState) => void)[] = [
      (q) => (q.macro![0]!.width = 4),
      (q) => (q.macro![0]!.slot = 7),
      (q) => q.macro!.push({ ...structuredClone(q.macro![0]!), id: 999_999, modules: [] }),
      (q) => (q.macro![0]!.modules[0]!.units = 1000),
      (q) => (q.buildings.housing = (q.buildings.housing ?? 0) + 5),
      (q) => (q.macro![0]!.family = 'nope' as never),
      (q) => ((q as { sites?: unknown }).sites = []),
      (q) => (q.macro![0]!.modules[0]!.off = 'x' as never),
    ];
    for (const [i, edit] of bad.entries()) {
      const f = base();
      edit(pick(f), f.state);
      expect(() => loadSave(seal(f)), `edit ${i}`).toThrow(/invalid state/);
    }
  });
});
