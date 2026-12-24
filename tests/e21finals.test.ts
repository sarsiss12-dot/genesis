/** ENDÜSTRİ-2.1: final orders, the demand below them, automation modes, steady processes; saves and views. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { craftKey, lastStep, lowMark, planHour, reconcileAll, targetOf } from '../src/sim/economy';
import { demandOrder, FINALS_MAX, FINAL_AHEAD, finalNeed, finalsHour, finalView, techPath, wayOf } from '../src/sim/finals';
import { LINES, PROCESS, wishOf, type Line } from '../src/sim/processes';
import { colonyFlows, targetJobs, zeroJobs } from '../src/sim/life';
import { validateCommand, validateShape, type Command } from '../src/sim/commands';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import { newBook, spawnSector, usableTemplate, vehicleStats } from '../src/sim/vehicles';
import type { TickEvent } from '../src/sim/events';
import type { Body, FinalOrder, GameState, Material, MaterialMap, WorldConfig } from '../src/sim/types';
import { undesign, unstore } from './old';
import { setOne, setStock, stockAtPlants } from './stock';
import { onHand } from '../src/sim/stores';

const D = DEFAULT_SPECIES;
const AQUA: SpeciesDesign = { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, legs: 0, fins: 4 } };
const cfg = (o: Partial<WorldConfig> = {}): WorldConfig => ({ ...DEFAULT_CONFIG, seed: 'e21', species: structuredClone(D), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, ...o });
const home = (s: GameState): Body => s.bodies.find((b) => b.id === s.homeBodyId)!;
const sum = (m: MaterialMap) => Object.values(m).reduce((a, v) => a + v, 0);
/** A colony with the plants and technologies a test asks for on its first own tile (declared set-up). */
function works(o: { species?: SpeciesDesign; bio?: boolean; buildings?: Partial<Record<string, number>>; stock?: MaterialMap; techs?: string[]; cfg?: Partial<WorldConfig> } = {}) {
  const s = new Session(createWorld(cfg({ species: o.species ?? structuredClone(D), ...o.cfg })));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const b = home(s.state);
  const sec = b.sectors.find((q) => q.owner === st.id && (q.buildings.storage ?? 0) > 0)!;
  Object.assign(sec.buildings, { geothermal: 20, pylon: 1, refinery: 1, ...(o.bio ? { biolab: 1 } : {}), ...o.buildings });
  st.research!.done = [...new Set([...st.research!.done, 'C_VEHICLES', ...(o.bio ? ['A_BIOMASS', 'A_HUSBANDRY'] : []), ...(o.techs ?? [])])].sort();
  st.vehicles = newBook(o.bio ? 'biological' : 'mechanical');
  reconcileAll(s.state);
  if (o.stock) setStock(s.state, col, { ...o.stock });
  const send = (cmd: Command) => {
    const v = validateCommand(s.state, { issuer: st.id, cmd });
    if (v.ok) {
      s.submit({ issuer: st.id, cmd });
      s.tick();
    }
    return v;
  };
  const scout = (count = 1, prio: 0 | 1 | 2 = 1) => send({ type: 'final', op: 'add', bodyId: b.id, cls: o.species?.habitat === 'aquatic' ? 'sub' : 'land', role: 'scout', count, prio });
  const vehicles = () => s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id).length;
  const runTo = (hours: number, done: () => boolean) => {
    for (let h = 0; h < hours && !done(); h++) s.run(60);
    return done();
  };
  return { s, st, col, b, sec, send, scout, vehicles, runTo };
}
const hourOf = (w: ReturnType<typeof works>) => finalsHour(w.s.state, w.st, w.col, { facilities: [] }, []);

describe('E2.1 the demand graph', () => {
  it('has no circle among the real recipes; a made-up one is refused', () => {
    const order = demandOrder(LINES);
    for (const l of LINES) for (const p of l.ways) for (const [m] of p.list) if (order.includes(m)) expect(order.indexOf(m), `${p.id}: ${m}`).toBeGreaterThan(order.indexOf(l.out));
    const way = (m: string) => ({ list: [[m, 1]] }) as unknown as Line['ways'][number];
    expect(() => demandOrder([{ out: 'steel', ways: [way('wire')] }, { out: 'wire', ways: [way('steel')] }])).toThrow(/circle/);
  });

  it('a class two products share is counted once, what is in stock is taken off once', () => {
    const w = works({ stock: { silicate: 2000, iron: 2000, carbon: 2000, copper: 2000 } });
    w.col.finals = [
      { id: 900, kind: 'stock', material: 'components', count: 10, made: 0, prio: 1, tick: 0 },
      { id: 901, kind: 'stock', material: 'steel', count: 20, made: 0, prio: 1, tick: 0 },
    ];
    const comp = wayOf(w.s.state, w.st, w.col, w.b, 'components')!;
    const per = Object.fromEntries(comp.list) as MaterialMap;
    const runs = Math.ceil(10 / comp.amount);
    const need = finalNeed(w.s.state, w.st, w.col);
    expect(need).toMatchObject({ components: 10, steel: 20 + runs * per.steel!, wire: runs * per.wire! });
    // With all of the steel there, no iron is asked for.
    setOne(w.s.state, w.col, 'steel', 500);
    setOne(w.s.state, w.col, 'wire', 500);
    w.col.finals.pop();
    expect(finalNeed(w.s.state, w.st, w.col).iron).toBeUndefined();
  });

  it('demand raises targets and marks, never above a target the player set to zero, and never in manual mode', () => {
    const w = works({ stock: { silicate: 2000 } });
    w.scout(5);
    const need = w.col.need!;
    const bill = vehicleStats(usableTemplate(w.s.state, w.st, 'land', 'scout', 'mechanical')).cost;
    for (const [m, v] of Object.entries(bill) as [Material, number][]) expect(need[m]!).toBeGreaterThanOrEqual(v * FINAL_AHEAD);
    w.col.targets.steel = 1;
    expect(targetOf(w.col, 'steel')).toBe(need.steel);
    expect(lowMark(w.col, 'steel')).toBe(need.steel);
    w.col.targets.steel = 0;
    expect([targetOf(w.col, 'steel'), lowMark(w.col, 'steel')]).toEqual([0, 0]);
    expect(w.send({ type: 'setMode', bodyId: w.b.id, mode: 'manual' }).ok).toBe(true);
    hourOf(w);
    expect(w.col.need).toBeUndefined();
    expect(w.col.finals).toHaveLength(1);
  });
});

describe('E2.1 one order from raw matter to vehicles', () => {
  for (const [name, species, bio, pop] of [['land 3k', D, false, 3000], ['land 50k', D, false, 50000], ['aquatic 50k', AQUA, false, 50000], ['bio 3k', D, true, 3000], ['bio 50k', D, true, 50000]] as const)
    it(`${name}: one command is enough with the plants standing`, () => {
      const w = works({ species: structuredClone(species), bio, cfg: { startPopulation: pop }, ...(pop < 5000 ? { buildings: { geothermal: 1 } } : {}) });
      expect(w.scout(2).ok).toBe(true);
      expect(w.runTo(24 * 14, () => !w.col.finals)).toBe(true);
      expect(w.vehicles()).toBe(2);
      expect(w.st.vehicles!.blueprints).toHaveLength(1);
      expect(validateState(w.s.state)).toEqual([]);
    });

  it('nothing is free: a unit costs its bill, and is not paid while one tonne of it is missing', () => {
    const bill = vehicleStats(usableTemplate(works().s.state, works().st, 'land', 'scout', 'mechanical')).cost;
    const w = works({ stock: { ...bill, steel: bill.steel! - 1 } });
    w.col.finals = [{ id: 900, kind: 'vehicle', cls: 'land', role: 'scout', count: 2, made: 0, prio: 1, tick: 0 }];
    hourOf(w);
    expect([w.col.finals[0]!.made, w.col.vehicleOrders ?? []]).toEqual([0, []]);
    setOne(w.s.state, w.col, 'steel', w.col.stock.steel! + 1);
    hourOf(w);
    expect(w.col.finals[0]!.made).toBe(1);
    expect(sum(w.col.stock)).toBe(0);
    expect(w.col.vehicleOrders![0]!.cost).toEqual(bill);
  });

  it('two orders never hold half of each other: the urgent one is paid first, the other waits whole', () => {
    const w = works();
    const bill = vehicleStats(usableTemplate(w.s.state, w.st, 'land', 'scout', 'mechanical')).cost;
    setStock(w.s.state, w.col, { ...bill });
    const o = (id: number, prio: 0 | 1 | 2): FinalOrder => ({ id, kind: 'vehicle', cls: 'land', role: 'scout', count: 1, made: 0, prio, tick: 0 });
    w.col.finals = [o(900, 1), o(901, 2)];
    hourOf(w);
    expect(w.col.vehicleOrders!.map((q) => q.final)).toEqual([901]);
    expect(w.col.finals.find((q) => q.id === 900)!.made).toBe(0);
  });

  it('a reserve of the player stays, and a low order takes only from what is not short', () => {
    const w = works();
    const bill = vehicleStats(usableTemplate(w.s.state, w.st, 'land', 'scout', 'mechanical')).cost;
    setStock(w.s.state, w.col, Object.fromEntries(Object.entries(bill).map(([m, v]) => [m, v + 5])) as MaterialMap);
    w.col.finals = [{ id: 900, kind: 'vehicle', cls: 'land', role: 'scout', count: 1, made: 0, prio: 0, tick: 0 }];
    hourOf(w);
    expect(w.col.finals[0]!.made).toBe(0);
    w.col.finals[0]!.prio = 2;
    w.col.reserves = { steel: 6 };
    hourOf(w);
    expect(w.col.finals[0]!.made).toBe(0);
    w.col.reserves = { steel: 5 };
    hourOf(w);
    expect(w.col.finals[0]!.made).toBe(1);
  });

  it('cancelling gives back what nobody has worked on; a begun vehicle stays in the queue', () => {
    const w = works();
    const bill = vehicleStats(usableTemplate(w.s.state, w.st, 'land', 'scout', 'mechanical')).cost;
    setStock(w.s.state, w.col, Object.fromEntries(Object.entries(bill).map(([m, v]) => [m, v * 2])) as MaterialMap);
    w.col.finals = [{ id: 900, kind: 'vehicle', cls: 'land', role: 'scout', count: 5, made: 0, prio: 1, tick: 0 }];
    hourOf(w);
    expect([w.col.finals[0]!.made, sum(w.col.stock)]).toEqual([2, 0]);
    w.col.vehicleOrders![0]!.done = 1;
    expect(w.send({ type: 'final', op: 'cancel', bodyId: w.b.id, orderId: 900 }).ok).toBe(true);
    expect(w.col.stock).toMatchObject(bill);
    expect(w.col.vehicleOrders).toHaveLength(1);
    expect(w.col.vehicleOrders![0]!.final).toBeUndefined();
    expect([w.col.finals, w.col.need]).toEqual([undefined, undefined]);
  });

  it('a stock order counts tonnes made, in parts, and says when it is done', () => {
    const w = works({ stock: { silicate: 2000, iron: 2000, carbon: 2000, copper: 2000, steel: 300, wire: 300 } });
    const done: TickEvent[] = [];
    w.send({ type: 'final', op: 'add', bodyId: w.b.id, material: 'components', count: 12 });
    let part = false;
    for (let h = 0; h < 24 * 10 && w.col.finals; h++) {
      for (let k = 0; k < 60; k++) done.push(...w.s.tick().filter((e) => e.type === 'finalDone'));
      part ||= !!w.col.finals && w.col.finals[0]!.made > 0 && w.col.finals[0]!.made < 12;
    }
    expect(part).toBe(true);
    expect(done).toMatchObject([{ kind: 'stock', material: 'components', count: 12 }]);
  });
});

describe('E2.1 two complexes and the way between them', () => {
  /** A second workshop on an own tile away from every depot. */
  const second = () => {
    const w = works({ stock: { silicate: 5000, iron: 3000, carbon: 1000, copper: 1000, steel: 400, wire: 200, components: 100 } });
    const n = w.b.sectors.length;
    const depot = w.b.sectors.filter((q) => q.owner === w.st.id && ((q.buildings.storage ?? 0) > 0 || (q.buildings.admin ?? 0) > 0)).map((q) => q.index);
    const far = w.b.sectors.filter((q) => q.owner === w.st.id && !depot.includes(q.index) && spawnSector(w.b, 'land', q.index) !== null).sort((a, b) => Math.min(...depot.map((d) => Math.min((b.index - d + n) % n, (d - b.index + n) % n))) - Math.min(...depot.map((d) => Math.min((a.index - d + n) % n, (d - a.index + n) % n))))[0]!;
    for (const q of w.b.sectors) if (q.owner === w.st.id && q.index !== far.index) {
      if (q.index !== w.sec.index) {
        delete q.buildings.workshop;
        for (const c of q.macro ?? []) c.modules = c.modules.filter((m) => m.type !== 'workshop');
      }
    }
    w.sec.buildings.workshop = 1;
    far.buildings.workshop = 1;
    far.buildings.geothermal = 5;
    far.buildings.pylon = 1;
    reconcileAll(w.s.state);
    return { ...w, far };
  };

  it('units go to both workshops; the one away from the depot waits for its material to arrive', () => {
    const w = second();
    w.scout(4);
    w.s.run(60);
    const q = w.col.vehicleOrders!;
    expect(new Set(q.map((o) => o.sector))).toEqual(new Set([w.sec.index, w.far.index]));
    const here = q.find((o) => o.sector === w.sec.index)!;
    const there = q.find((o) => o.sector === w.far.index)!;
    // LOJİSTİK-1: the way of the material is a load on the road, not a waiting time of the order.
    const due = (o: typeof here) => (w.col.loads ?? []).filter((l) => l.vo === o.id);
    expect(due(there).length).toBeGreaterThan(0);
    expect(due(there).every((l) => l.b === w.far.index && l.a !== l.b)).toBe(true);
    expect(due(here).every((l) => l.b === w.sec.index)).toBe(true);
    expect([there.done, there.wait]).toEqual([0, 'malzeme depodan yolda']);
    expect(w.runTo(24 * 12, () => !w.col.finals)).toBe(true);
    expect(w.vehicles()).toBe(4);
  });

  it('what is on the way comes back when the order is cancelled, exactly once', () => {
    const w = second();
    const sumOf = () => sum(onHand(w.col)) + (w.col.vehicleOrders ?? []).reduce((a, o) => a + sum(o.cost), 0);
    w.col.finals = [{ id: 900, kind: 'vehicle', cls: 'land', role: 'scout', count: 4, made: 0, prio: 1, tick: 0 }];
    const before = sumOf();
    hourOf(w);
    expect(w.col.vehicleOrders!.length).toBe(4);
    expect(sumOf()).toBe(before);
    w.send({ type: 'final', op: 'cancel', bodyId: w.b.id, orderId: 900 });
    expect([w.col.vehicleOrders ?? [], sum(w.col.stock)]).toEqual([[], before]);
  });
});

describe('E2.1 over the network', () => {
  it('a client orders through the host; the host refuses what is not its own, and two runs end the same', () => {
    const run = () => {
      const session = new Session(createWorld(cfg({ stateCount: 2 })));
      const [a, b] = session.state.states;
      const net = new LoopbackNetwork(20, 0, 'e21-net');
      const host = new Host(session, net, { adminStateId: a!.id, snapshotEvery: 30 });
      const [ca, cb] = [new Client('A', net), new Client('B', net)];
      ca.join(a!.id);
      cb.join(b!.id);
      net.advance(2000);
      const col = b!.life!.colonies[0]!;
      cb.command({ type: 'final', op: 'add', bodyId: col.bodyId, material: 'components', count: 40 });
      cb.command({ type: 'final', op: 'cancel', bodyId: col.bodyId, orderId: 99999 });
      cb.command({ type: 'final', op: 'add', bodyId: col.bodyId, material: 'components', count: 40, made: 39 });
      for (let k = 0; k < 600; k++) {
        net.advance(50);
        host.tick();
      }
      net.advance(5000);
      const foreign = JSON.stringify(ca.view!.states.find((q) => q.id === b!.id));
      return { hash: hashState(session.state), finals: structuredClone(col.finals), other: a!.life!.colonies[0]!.finals, own: cb.view!.states.find((q) => q.id === b!.id)!.life!.colonies[0]!.finals, foreign };
    };
    const x = run();
    // The second one claimed 39 of 40 as made: the host counts itself, the claim is not even read.
    expect(x.finals).toMatchObject([{ material: 'components', count: 40 }, { material: 'components', count: 40, made: 0 }]);
    expect(x.other).toBeUndefined();
    expect(x.own).toBeDefined();
    expect(x.foreign).not.toContain('finals');
    expect(run().hash).toBe(x.hash);
  });
});

describe('E2.1 what is missing is said, not built', () => {
  it('names technologies and plants with a proposal the build command accepts, and builds nothing by itself', () => {
    const w = works({ bio: true, buildings: { biolab: 0 } });
    delete w.sec.buildings.biolab;
    for (const c of w.sec.macro ?? []) c.modules = c.modules.filter((m) => m.type !== 'biolab');
    reconcileAll(w.s.state);
    w.st.research!.done = w.st.research!.done.filter((t) => t !== 'C_VEHICLES');
    w.scout();
    const view = () => finalView(w.s.state, w.st, w.col, w.col.finals![0]!, colonyFlows(w.s.state, w.st, w.col), planHour(w.s.state, w.st, w.col, colonyFlows(w.s.state, w.st, w.col), w.s.state.tick, false));
    const v = view();
    expect(v.gaps.find((g) => g.id === 'tech')!.act).toMatchObject({ kind: 'research', techs: ['C_VEHICLES'] });
    const plant = v.gaps.find((g) => g.id === 'plant')!.act!;
    expect(plant).toMatchObject({ kind: 'build', building: 'biolab', ok: true });
    expect(v.hours).toBeNull();
    w.s.run(600);
    expect(w.col.orders).toHaveLength(0);
    if (plant.kind === 'build') expect(w.send({ type: 'build', bodyId: w.b.id, sector: plant.sector, building: plant.building }).ok).toBe(true);
    expect(view().gaps.find((g) => g.id === 'plant')!.text).toMatch(/kuruluyor/);
  });

  it('scarcity: with the iron gone an order makes what it can, names what is missing, and goes on when it comes', () => {
    const w = works({ stock: { silicate: 2000, iron: 0, carbon: 300, copper: 60, steel: 12, wire: 40, components: 12 } });
    for (const q of w.b.sectors) for (const m of [q.surface, q.underground]) for (const r of ['iron', 'nickel', 'aluminum', 'silicon'] as const) delete m[r];
    // The surroundings give a little iron sand: nobody gathers it here (no collector, no zone).
    w.scout(3);
    w.s.run(60 * 24 * 6);
    const o = w.col.finals![0]!;
    const done = o.made;
    expect(done).toBeLessThan(3);
    for (const v of Object.values(w.col.stock)) expect(v).toBeGreaterThanOrEqual(0);
    const v = finalView(w.s.state, w.st, w.col, o, colonyFlows(w.s.state, w.st, w.col), planHour(w.s.state, w.st, w.col, colonyFlows(w.s.state, w.st, w.col), w.s.state.tick, false));
    expect(v.gaps.map((g) => g.text).join(' | ')).toMatch(/demir|Demir/);
    expect(v.hours).toBeNull();
    setOne(w.s.state, w.col, 'iron', 1500);
    setOne(w.s.state, w.col, 'carbon', 600);
    setOne(w.s.state, w.col, 'copper', 300);
    expect(w.runTo(24 * 12, () => !w.col.finals)).toBe(true);
    expect(w.vehicles()).toBe(3);
  });

  it('a full-auto zone builds the missing plant from its own budget; without a zone nobody does', () => {
    const w = works({ bio: true });
    delete w.sec.buildings.biolab;
    for (const c of w.sec.macro ?? []) c.modules = c.modules.filter((m) => m.type !== 'biolab');
    reconcileAll(w.s.state);
    setStock(w.s.state, w.col, { silicate: 5000, iron: 3000, carbon: 1000, copper: 1000, steel: 1000, wire: 500 });
    const own = w.b.sectors.filter((q) => q.owner === w.st.id).map((q) => q.index);
    expect(w.send({ type: 'zone', bodyId: w.b.id, op: 'add', from: own[0]!, to: own[own.length - 1]!, kind: 'industry', auto: 'full', budget: 5000 }).ok).toBe(true);
    w.scout();
    expect(w.runTo(24 * 5, () => w.col.orders.some((q) => q.building === 'biolab') || w.b.sectors.some((q) => (q.buildings.biolab ?? 0) > 0))).toBe(true);
  });

  it('a technology queued while nothing is researched starts by itself (before, it waited for good)', () => {
    const w = works();
    w.st.research!.projects = [];
    w.st.research!.queue = [];
    expect(w.send({ type: 'research', op: 'queue', tech: 'A_BIOMASS' }).ok || w.send({ type: 'research', op: 'queue', tech: 'B_GEOLOGY' }).ok).toBe(true);
    w.s.run(120);
    expect([w.st.research!.projects.length, w.st.research!.queue.length]).toEqual([1, 0]);
  });

  it('research paths come with every prerequisite before what needs it', () => {
    const p = techPath({ research: { done: [] } } as never, ['A_BIOMASS', 'C_VEHICLES']);
    expect(new Set(p).size).toBe(p.length);
    expect(p).toContain('C_VEHICLES');
    expect(techPath({ research: { done: p } } as never, ['A_BIOMASS', 'C_VEHICLES'])).toEqual([]);
  });
});

describe('E2.1 modes and steady processes', () => {
  it('a class wish beats the colony wish; only semi mode has one', () => {
    const w = works();
    expect(wishOf({ wish: 'light' }, 'steel')).toBeUndefined();
    expect(wishOf({ mode: 'semi', wish: 'light', prefer: { steel: 'steel.nickel' } }, 'steel')).toBe('steel.nickel');
    expect(wishOf({ mode: 'semi', wish: 'light', prefer: { steel: 'steel.nickel' } }, 'wire')).toBe('light');
    expect(w.send({ type: 'setMode', bodyId: w.b.id, mode: 'semi', wish: 'local' }).ok).toBe(true);
    expect([w.col.mode, w.col.wish]).toEqual(['semi', 'local']);
    expect(w.send({ type: 'setMode', bodyId: w.b.id, mode: 'full' }).ok).toBe(true);
    expect(w.col.mode).toBeUndefined();
  });

  it('a locked process stays locked in every mode; manual mode takes the base process only', () => {
    for (const mode of ['full', 'semi', 'manual'] as const) {
      const w = works({ stock: { silicate: 9000, iron: 9000, carbon: 9000, copper: 9000, nickel: 9000 } });
      w.col.prefer = { steel: 'steel.nickel' };
      w.send({ type: 'setMode', bodyId: w.b.id, mode, ...(mode === 'semi' ? { wish: 'cheap' } : {}) });
      const used = new Set<string>();
      for (let h = 0; h < 48; h++) {
        w.s.run(60);
        for (const f of lastStep(w.col)!.plan.facilities) for (const b of f.batches) used.add(b.process);
      }
      const steel = [...used].filter((p) => PROCESS.get(p)!.out === 'steel');
      expect(steel).toEqual(['steel.nickel']);
      if (mode === 'manual') for (const p of used) if (!p.startsWith('steel')) expect(LINES.find((l) => l.out === PROCESS.get(p)!.out)!.ways[0]!.id).toBe(p);
    }
  });

  it('the automatic choice holds for a day while it hurts nobody', () => {
    const w = works({ stock: { silicate: 9000, iron: 9000, carbon: 9000, nickel: 9000, copper: 9000 } });
    const RICH = { silicate: 9000, iron: 9000, carbon: 9000, nickel: 9000, copper: 9000 };
    stockAtPlants(w.s.state, w.col, RICH);
    w.col.ways = { steel: ['steel.nickel', w.s.state.tick] };
    const first = () => planHour(w.s.state, w.st, w.col, { ...colonyFlows(w.s.state, w.st, w.col) }, w.s.state.tick, false).facilities.flatMap((f) => f.batches).find((b) => b.process.startsWith('steel'))?.process;
    for (const c of w.b.sectors.flatMap((q) => q.macro ?? [])) w.col.craft[craftKey('refinery', c.id)] = 5000;
    expect(first()).toBe('steel.nickel');
    w.col.ways.steel![1] -= 25 * 60;
    expect(first()).not.toBe('steel.nickel');
    // Short of its input it gives way at once.
    w.col.ways.steel![1] += 25 * 60;
    stockAtPlants(w.s.state, w.col, { ...RICH, nickel: 0 });
    expect(first()).not.toBe('steel.nickel');
  });

  it('the biolab of a waiting order is staffed before the store is filled, only in automatic allocation', () => {
    const demand = { ...zeroJobs(), mining: 300, industry: 300, science: 300 };
    const policy = structuredClone(works().col.labor);
    expect(targetJobs(policy, 300, demand, false).jobs.science).toBe(0);
    expect(targetJobs(policy, 300, demand, false, { lab: 100 }).jobs).toMatchObject({ science: 100, mining: 200 });
    expect(targetJobs({ ...policy, mode: 'priority' }, 300, demand, false, { lab: 100 }).jobs.science).toBe(0);
    expect(targetJobs({ ...policy, levels: { science: 'low' } }, 300, demand, false, { lab: 100 }).jobs.science).toBe(0);
  });
});

describe('E2.1 commands, saves and views', () => {
  it('a target of 0 stops a class and stays after a save (before, the default came back)', () => {
    const w = works({ stock: { silicate: 3000, iron: 3000, carbon: 3000, copper: 3000 } });
    expect(w.send({ type: 'setTarget', bodyId: w.b.id, material: 'steel', amount: 0 }).ok).toBe(true);
    w.scout();
    w.s.run(60 * 24);
    expect(w.col.stock.steel ?? 0).toBe(0);
    expect(loadSave(createSave(w.s.state, [])).state.states[0]!.life!.colonies[0]!.targets).toEqual({ steel: 0 });
    const f = colonyFlows(w.s.state, w.st, w.col);
    expect(finalView(w.s.state, w.st, w.col, w.col.finals![0]!, f).gaps.find((g) => g.id === 'locked')!.text).toMatch(/elle kapalı/);
    expect(w.send({ type: 'setTarget', bodyId: w.b.id, material: 'steel', amount: null }).ok).toBe(true);
    expect(w.runTo(24 * 10, () => !w.col.finals)).toBe(true);
  });

  it('refuses what cannot be an order', () => {
    const w = works();
    const env = (cmd: unknown) => ({ issuer: w.st.id, cmd });
    for (const c of [{ count: 1 }, { cls: 'land', role: 'scout', count: 0 }, { cls: 'land', role: 'scout', count: 11 }, { cls: 'land', role: 'scout', material: 'steel', count: 1 }, { material: 'mud', count: 5 }, { material: 'steel', count: 1.5 }, { cls: 'land', count: 1 }, { bp: 'x', count: 1 }, { material: 'steel', count: 5, prio: 3 }]) expect(validateShape(env({ type: 'final', op: 'add', bodyId: w.b.id, ...c })).ok, JSON.stringify(c)).toBe(false);
    expect(validateShape(env({ type: 'setMode', bodyId: w.b.id, mode: 'auto' })).ok).toBe(false);
    expect(validateShape(env({ type: 'setMode', bodyId: w.b.id, mode: 'semi', wish: 'steel.nickel' })).ok).toBe(false);
    // LOJİSTİK-1.1: raw matter may be ordered once (counted as it is won), the solvent and what no recipe makes may not.
    for (const material of ['water', 'biomass'] as const) expect(w.send({ type: 'final', op: 'add', bodyId: w.b.id, material, count: 5 }).ok, material).toBe(false);
    expect(w.send({ type: 'final', op: 'add', bodyId: w.b.id, bp: 77, count: 1 }).ok).toBe(false);
    expect(w.send({ type: 'final', op: 'cancel', bodyId: w.b.id, orderId: 77 }).ok).toBe(false);
    for (let k = 0; k < FINALS_MAX; k++) expect(w.send({ type: 'final', op: 'add', bodyId: w.b.id, material: 'steel', count: 5000 }).ok).toBe(true);
    expect(w.send({ type: 'final', op: 'add', bodyId: w.b.id, material: 'steel', count: 1 }).ok).toBe(false);
  });

  it('a save in the middle of an order goes on to the same state', () => {
    const w = works();
    w.scout(4);
    w.send({ type: 'setMode', bodyId: w.b.id, mode: 'semi', wish: 'light' });
    w.s.run(1500);
    expect(w.col.finals).toHaveLength(1);
    const b = new Session(loadSave(createSave(w.s.state, [])).state);
    w.s.run(3000);
    b.run(3000);
    expect(hashState(b.state)).toBe(hashState(w.s.state));
  });

  it('a real ENDÜSTRİ-2 save keeps every setting and queued vehicle, has no order, and plays on', () => {
    const text = readFileSync('tests/fixtures/save-v18-e2-species.json', 'utf8');
    const old = JSON.parse(text).state as GameState;
    const { state, migratedFrom } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([18, 25]);
    const plain = unstore(structuredClone(state));
    expect({ ...plain, schema: 18, states: undesign(plain.states) }).toEqual(old);
    const col = state.states[0]!.life!.colonies[0]!;
    expect([col.prefer, col.targets.steel, col.reserves?.steel]).toEqual([{ wire: 'wire', steel: 'light' }, 700, 40]);
    expect([col.mode, col.finals, col.need, col.vehicleOrders!.length]).toEqual([undefined, undefined, undefined, 2]);
    const s = new Session(state);
    s.run(60 * 24 * 5);
    expect(validateState(s.state)).toEqual([]);
    expect(s.state.units.filter((u) => u.kind === 'vehicle').length).toBeGreaterThanOrEqual(3);
  });

  it('damaged orders are refused on load', () => {
    const w = works();
    w.scout(2);
    const bad = (f: (c: typeof w.col) => void) => {
      const s = structuredClone(w.s.state);
      f(s.states[0]!.life!.colonies[0]!);
      return validateState(s).length > 0;
    };
    expect(bad(() => undefined)).toBe(false);
    expect(bad((c) => (c.finals![0]!.made = 3))).toBe(true);
    expect(bad((c) => (c.finals![0]!.count = 99))).toBe(true);
    expect(bad((c) => (c.finals![0]!.kind = 'stock'))).toBe(true);
    expect(bad((c) => (c.finals = []))).toBe(true);
    expect(bad((c) => (c.mode = 'auto' as never))).toBe(true);
    expect(bad((c) => (c.wish = 'x'))).toBe(true);
    expect(bad((c) => (c.need = { steel: -1 }))).toBe(true);
    expect(bad((c) => (c.ways = { steel: ['wire', 0] }))).toBe(true);
  });

  it('nobody else sees what a colony wants, needs or how it makes it', () => {
    const w = works({ cfg: { stateCount: 2 } as Partial<WorldConfig> });
    w.scout(3);
    w.s.run(120);
    const seen = JSON.stringify(projectState(w.s.state, w.s.state.states[1]!.id).states.find((x) => x.id === w.st.id));
    for (const k of ['"finals"', '"need"', '"ways"', '"wish"']) expect(seen).not.toContain(k);
    expect(JSON.stringify(projectState(w.s.state, w.st.id))).toContain('"finals"');
  });
});
