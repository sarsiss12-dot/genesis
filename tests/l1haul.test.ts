/** LOJİSTİK-1 stage B: loads that go with vehicles (DEC-0110): the journey, its failures, the player's hand and the AI's. */
import { afterEach, describe, expect, it } from 'vitest';
import { activeOrders, CREW_LEAD_H } from '../src/sim/life';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { aboard, carrierAdvice, paysWithin, STRAIN_H, STRANDED_H, tripOf, type CarrierAdvice, type HaulCommand } from '../src/sim/carriers';
import { haulTroubles } from '../src/sim/haulView';
import { validateCommand, type Command } from '../src/sim/commands';
import { sectorCenter } from '../src/sim/coords';
import { awaited, newLoad, roadsOf, setAside } from '../src/sim/haul';
import { nextInt, seedRng } from '../src/sim/rng';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { addTo, draw, groundId, openStore, pairs, put, storeCap, storesAt, sumOf, watchBooks } from '../src/sim/stores';
import type { Body, Colony, GameState, MaterialMap, PoliticalState, Unit, VehicleClass, VehicleRole, WorldConfig } from '../src/sim/types';
import { classPass, docks, dockSpot, figuresOf, latest, mostLoad, newBook, newDesign, spawnVehicle, statsOf, template } from '../src/sim/vehicles';
import { readyTemplates } from '../src/sim/design';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { setStock } from './stock';

const aquatic = (): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4 } });
const world = (o: Partial<WorldConfig> = {}): Session => Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'l1', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000, ...o });
interface Mine {
  s: Session;
  st: PoliticalState;
  col: Colony;
  body: Body;
}
const my = (s: Session, i = 0): Mine => {
  const st = s.state.states[i]!;
  const col = st.life!.colonies[0]!;
  return { s, st, col, body: s.state.bodies.find((b) => b.id === col.bodyId)! };
};
/** The host refuses what does not hold in the state (submit alone only looks at the shape). */
const say = (w: Mine, cmd: Command) => {
  const v = validateCommand(w.s.state, { issuer: w.st.id, cmd });
  if (v.ok) w.s.submit({ issuer: w.st.id, cmd });
  return v;
};
const haul = (w: Mine, cmd: HaulCommand) => say(w, cmd).ok;
/** A finished vehicle with a full tank at a tile (declared set-up: nothing is paid for it). */
const vehicle = (w: Mine, cls: VehicleClass, sector: number, role: VehicleRole = 'transport', fuel = 1, tpl = 'std'): Unit => {
  const book = (w.st.vehicles ??= newBook('mechanical'));
  // Researched already: what the ready templates of the class are made of.
  w.st.research!.done = [...new Set([...w.st.research!.done, 'C_VEHICLES', 'C_FLIGHT'])].sort();
  const t = readyTemplates(w.s.state, w.st, w.body, cls, role).find((x) => x.id === tpl)!;
  const id = book.nextId++;
  book.blueprints.push(newDesign(w.s.state, w.st, { id, rev: 1, name: `${cls} ${role}`, cls, role, parts: role === 'transport' ? template(cls, role, book.style) : t.parts, ...(t.pieces ? { pieces: t.pieces } : {}) }));
  const u = spawnVehicle(w.s.state, w.st.id, w.body, latest(book, id)!, dockSpot(w.body, cls, sector) ?? sector, undefined, 2);
  const s = figuresOf(w.body, u.vehicle!);
  Object.assign(u.vehicle!, { fuel: Math.floor(s.fuelCap * fuel), power: 48 });
  return u;
};
/** Own depot tiles, the centre first. */
const depots = (w: Mine): number[] => w.body.sectors.filter((q) => q.owner === w.st.id && (q.buildings.storage ?? 0) > 0).sort((a, b) => Number(!!b.centre) - Number(!!a.centre) || a.index - b.index).map((q) => q.index);
/** The own tile nearest to the depot at `a` that has a store and that a class can go to and come back from. */
const place = (w: Mine, a: number, cls: VehicleClass): number | undefined => {
  const n = w.body.sectors.length;
  const off = (i: number) => Math.min((i - a + n) % n, (a - i + n) % n);
  return w.body.sectors.filter((q) => q.owner === w.st.id && q.index !== a && (q.macro ?? []).length && dockSpot(w.body, cls, q.index) !== null).sort((x, y) => off(x.index) - off(y.index) || x.index - y.index)[0]?.index;
};
/** A quiet colony that only carries what the test asks for: no zones, no orders; its depot and the nearest other tile with a store. */
const quiet = (o: Partial<WorldConfig> = {}, haulMode: Colony['haul'] = { mode: 'semi', by: 'vehicles' }, cls: VehicleClass = 'land'): Mine & { a: number; b: number } => {
  const w = my(world(o));
  w.col.orders = [];
  w.col.zones = [];
  delete w.col.loads;
  const a = depots(w)[0]!;
  const b = place(w, a, cls);
  if (haulMode) w.col.haul = haulMode;
  expect(b, 'a second place').toBeDefined();
  return { ...w, a, b: b! };
};
const tally = (w: Mine): MaterialMap => {
  const out: MaterialMap = {};
  const { col } = w;
  for (const x of [...col.stores, ...(col.loads ?? [])]) for (const [m, v] of pairs(x.stock)) addTo(out, m, v);
  for (const o of col.orders) for (const [m, v] of pairs(o.held)) addTo(out, m, v);
  for (const o of col.vehicleOrders ?? []) {
    for (const [m, v] of pairs(o.cost)) addTo(out, m, v);
    for (const [m, v] of [...pairs(o.lack), ...pairs(awaited(col, { vo: o.id }))]) addTo(out, m, -v);
  }
  for (const m of Object.values(col.lost ?? {})) for (const [k, v] of pairs(m)) addTo(out, k, v);
  return out;
};
/** Runs hour by hour with the books and the save rules checked in each; `f` sees every hour and ends the run with true. */
const watch = (w: Mine, hours: number, f: (h: number) => boolean | void): number => {
  const start = tally(w);
  watchBooks((col, _why, m, t) => {
    if (col === w.col) addTo(start, m, t);
  });
  for (let h = 0; h < hours; h++) {
    w.s.run(60);
    expect(tally(w), `books, hour ${h}`).toEqual(start);
    expect(validateState(w.s.state), `hour ${h}`).toEqual([]);
    if (f(h)) return h;
  }
  return -1;
};
afterEach(() => watchBooks(null));
/** A class and a tonnage nobody else touches. */
const cargo = (w: Mine, at: number, t: number): void => {
  put(w.col, openStore(w.col, groundId(at), at), 'iridium', t);
};
const lies = (w: Mine, at: number): number => storesAt(w.col, at).reduce((n, x) => n + (x.stock.iridium ?? 0), 0);
const mine = (w: Mine) => (w.col.loads ?? []).filter((l) => l.stock.iridium);

describe('LOJİSTİK-1 B: the journey', () => {
  it('set aside, fetched, aboard, delivered, home: the goods are at one place in every hour, and every step can be saved', () => {
    const w = quiet();
    const u = vehicle(w, 'land', w.b);
    cargo(w, w.a, 30);
    const pace = u.speed;
    expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 14 })).toBe(true);
    const seen: string[] = [];
    const end = watch(w, 60, () => {
      const l = mine(w)[0];
      const now = l ? `${l.step}${l.unit === u.id ? '+' : ''}${u.status === 'moving' ? '>' : ''}` : 'done';
      if (now !== seen.at(-1)) {
        seen.push(now);
        const again = loadSave(createSave(w.s.state, w.s.log));
        expect(again.state).toEqual(w.s.state);
        const p = new Session(structuredClone(w.s.state), w.s.log);
        const q = new Session(again.state, again.log);
        p.run(60 * 24);
        for (let i = 0; i < 24 * 60 / 45; i++) q.run(45);
        expect(hashState(q.state), now).toBe(hashState(p.state));
      }
      expect(lies(w, w.a) + lies(w, w.b) + mine(w).reduce((n, x) => n + sumOf(x.stock), 0)).toBe(30);
      expect(u.vehicle!.haulT ?? 0).toBe(l?.step === 'way' ? 14 : 0);
      if (l?.step === 'way') expect(u.speed).toBeLessThan(pace);
      return !l && u.status === 'idle' && u.vehicle!.task.kind === 'idle';
    });
    expect(end).toBeGreaterThan(0);
    expect(seen).toEqual(expect.arrayContaining(['ready+>', 'way+', 'way+>', 'done']));
    expect(lies(w, w.b)).toBe(14);
    expect(u.vehicle!.log!.hauled).toBe(14);
    expect(u.speed).toBe(pace);
  });
  it.each([
    ['land', undefined],
    ['sea', aquatic],
    ['sub', aquatic],
    ['air', undefined],
  ] as const)('a %s carrier goes only where its class goes, with what it can lift, on one tank', (cls, species) => {
    const w = quiet(species ? { species: species() } : {}, undefined, cls === 'sea' ? 'sub' : cls === 'air' ? 'land' : cls);
    const u = vehicle(w, cls, w.a);
    const cap = figuresOf(w.body, u.vehicle!).cargoT;
    cargo(w, w.a, 60);
    const trip = tripOf(w.body, u, w.a, w.b, 60);
    if (!trip) {
      // No dock or ground for it there: it is refused, and nothing moves.
      expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 1, unitId: u.id })).toBe(false);
      expect(cls).toBe('sea');
      return;
    }
    expect(trip.t).toBeLessThanOrEqual(cap);
    const fuel = u.vehicle!.fuel;
    expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: trip.t + 1, unitId: u.id })).toBe(false);
    expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: trip.t, unitId: u.id })).toBe(true);
    expect(trip.need).toBeGreaterThan(0);
    expect(trip.need).toBeLessThanOrEqual(fuel);
    expect(watch(w, 80, () => !mine(w).length)).toBeGreaterThan(0);
    expect(lies(w, w.b)).toBe(trip.t);
    expect(u.vehicle!.km).toBeGreaterThan(500);
    // The other medium: no way at all.
    if (cls === 'land') {
      const wet = w.body.sectors.map((_, i) => i).filter((i) => dockSpot(w.body, u.vehicle!, i) === null);
      for (const i of wet.slice(0, 3)) expect(tripOf(w.body, u, w.a, i, 1)).toBeNull();
    }
  });
  it('several vehicles share one heap; nothing is taken twice', () => {
    const w = quiet();
    const fleet = [vehicle(w, 'land', w.a), vehicle(w, 'land', w.a), vehicle(w, 'land', w.b)];
    cargo(w, w.a, 70);
    expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 70 })).toBe(true);
    let most = 0;
    expect(watch(w, 120, () => {
      const on = fleet.filter((u) => aboard(w.col, u.id).length).length;
      most = Math.max(most, on);
      const named = mine(w).filter((l) => l.unit !== undefined);
      expect(new Set(named.map((l) => l.id)).size).toBe(named.length);
      return !mine(w).length;
    })).toBeGreaterThan(0);
    expect(most).toBeGreaterThanOrEqual(2);
    expect(lies(w, w.b)).toBe(70);
  });
  it('a full destination takes what it has room for; the rest waits at the gate and is not lost', () => {
    const w = quiet();
    const u = vehicle(w, 'land', w.a);
    cargo(w, w.a, 20);
    expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 20, unitId: u.id })).toBe(true);
    let filled = false;
    watch(w, 40, () => {
      if (!filled && aboard(w.col, u.id).length) {
        filled = true;
        return true;
      }
      return false;
    });
    expect(filled).toBe(true);
    // The place fills up while it is on its way (declared set-up): room for 6 t beyond nothing.
    const l = aboard(w.col, u.id)[0]!;
    for (const y of [...storesAt(w.col, w.b)]) {
      const room = storeCap(w.st, w.body, y.id, w.b) - sumOf(y.stock) - (y.id === l.to ? 6 : 0);
      if (room > 0) put(w.col, y, 'silicate', room);
    }
    let gate = 0;
    watch(w, 30, () => {
      for (const x of mine(w)) if (x.step === 'gate') gate = Math.max(gate, sumOf(x.stock));
      return gate > 0;
    });
    expect(gate).toBeGreaterThan(0);
    expect(gate).toBeLessThanOrEqual(20);
    expect(u.vehicle!.haulT).toBeUndefined();
  });
});

describe('LOJİSTİK-1 B: when something goes wrong', () => {
  /** A vehicle on its way with 12 t for `b`. */
  const onTheWay = (to: Partial<Parameters<typeof setAside>[6]> = {}) => {
    const w = quiet();
    const u = vehicle(w, 'land', w.a);
    if ('order' in to || 'vo' in to) {
      cargo(w, w.a, 12);
      if ('vo' in to) w.col.vehicleOrders = [{ id: 7001, kind: 'build', bp: u.vehicle!.bp, rev: 1, sector: w.b, work: 1e6, done: 0, cost: { iridium: 12 } }];
      w.s.state.nextId = Math.max(w.s.state.nextId, 7002);
      setAside(w.s.state, w.st, w.body, w.col, w.b, { iridium: 12 }, { vo: 7001 }, 2, true);
    } else {
      cargo(w, w.a, 12);
      expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 12, unitId: u.id })).toBe(true);
    }
    expect(watch(w, 30, () => aboard(w.col, u.id).length > 0 && u.status === 'moving')).toBeGreaterThanOrEqual(0);
    return { ...w, u };
  };
  it('the destination is lost: back to an own depot with everything', () => {
    const w = onTheWay();
    w.body.sectors[w.b]!.owner = null;
    expect(watch(w, 60, () => !mine(w).length)).toBeGreaterThan(0);
    expect(w.col.stock.iridium).toBe(12);
    expect(w.u.vehicle!.haulT).toBeUndefined();
  });
  it('works lost with their material aboard: the order knows what never came, nothing is paid twice', () => {
    const w = onTheWay({ vo: 7001 });
    w.body.sectors[w.b]!.owner = null;
    expect(watch(w, 60, () => !mine(w).length)).toBeGreaterThan(0);
    expect(w.col.stock.iridium).toBe(12);
    expect(w.col.vehicleOrders?.[0]?.lack ?? { iridium: 12 }).toEqual({ iridium: 12 });
  });
  it('a vehicle that is gone takes its load with it, and exactly that is written down', () => {
    const w = onTheWay();
    w.s.state.units.splice(w.s.state.units.indexOf(w.u), 1);
    watch(w, 3, () => false);
    expect(w.col.lost).toEqual({ vehicle: { iridium: 12 } });
    expect(mine(w)).toEqual([]);
  });
  it('one that is gone before it fetched anything takes nothing with it: others fetch it', () => {
    const w = quiet();
    const u = vehicle(w, 'land', w.b);
    cargo(w, w.a, 12);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 12, unitId: u.id });
    w.s.run(60);
    w.s.state.units.splice(w.s.state.units.indexOf(u), 1);
    expect(watch(w, 80, () => lies(w, w.b) === 12)).toBeGreaterThan(0);
    expect(w.col.lost).toBeUndefined();
  });
  it('out of fuel on own land, and no help comes: the goods go down there and others bring them on, the vehicle stands empty', () => {
    const w = onTheWay({ vo: 7001 });
    delete w.col.haul;
    w.u.vehicle!.fuel = 0;
    let stood = 0;
    expect(watch(w, 24 * 6, () => {
      // Declared set-up: the depots have no charge to spare for a rescue.
      delete w.u.vehicle!.rescue;
      if (w.u.status === 'stalled') {
        stood++;
        expect(w.u.vehicle!.haulT).toBeUndefined();
      }
      return !awaited(w.col, { vo: 7001 }).iridium;
    })).toBeGreaterThan(0);
    expect(stood).toBeGreaterThan(0);
    expect(w.col.vehicleOrders![0]!.lack).toBeUndefined();
    expect(w.col.lost).toBeUndefined();
  });
  it('out of fuel where nobody of ours lives: the goods stay aboard, the order asks again after a day, and they come home with the vehicle', () => {
    const w = onTheWay({ vo: 7001 });
    const n = w.body.sectors.length;
    const at = Math.floor(w.u.angle * n) % n;
    const was = w.body.sectors[at]!.owner;
    w.body.sectors[at]!.owner = null;
    w.u.vehicle!.fuel = 0;
    const asked = watch(w, 60, () => {
      delete w.u.vehicle!.rescue;
      if (w.u.status === 'stalled') expect(w.u.vehicle!.haulT).toBe(12);
      return !!w.col.vehicleOrders![0]!.lack?.iridium;
    });
    expect(asked).toBeGreaterThanOrEqual(STRANDED_H - 1);
    expect(asked).toBeLessThanOrEqual(STRANDED_H + 3);
    expect(aboard(w.col, w.u.id)).toHaveLength(1);
    w.body.sectors[at]!.owner = was;
    expect(watch(w, 24 * 6, () => !w.u.vehicle!.haulT)).toBeGreaterThanOrEqual(0);
    // What lay in the yard of the tile that was given up is lost with it; nothing of the load is.
    for (const m of Object.values(w.col.lost ?? {})) expect(m.iridium).toBeUndefined();
  });
  it('a site whose material is still far away takes no people; two hours before it comes they are called together', () => {
    const load = (at: number | undefined, step: 'ready' | 'way' = 'way') => ({ id: 9, step, a: 1, b: 2, from: 1, born: 0, for: 'site', prio: 1, stock: { steel: 5 }, order: 1, at }) as unknown as NonNullable<Colony['loads']>[number];
    const col = (wait: 'mats' | undefined, loads: NonNullable<Colony['loads']>) => ({ orders: [{ id: 1, paused: false, wait }], loads }) as unknown as Colony;
    expect(activeOrders(col(undefined, []), 3, 600)).toBe(1);
    expect(activeOrders(col('mats', []), 3, 600)).toBe(0);
    expect(activeOrders(col('mats', [load(undefined, 'ready')]), 3, 600)).toBe(0);
    expect(activeOrders(col('mats', [load(600 + CREW_LEAD_H * 60 + 1)]), 3, 600)).toBe(0);
    expect(activeOrders(col('mats', [load(600 + CREW_LEAD_H * 60)]), 3, 600)).toBe(1);
    expect(activeOrders(col('mats', [load(660), load(undefined, 'ready')]), 3, 600)).toBe(0);
  });
  it('one that comes to where its goods go puts them down, also when it cannot get home from there', () => {
    const w = onTheWay({ vo: 7001 });
    const n = w.body.sectors.length;
    expect(watch(w, 60, () => {
      // Declared set-up: nearly dry on the last kilometres.
      if (Math.floor(w.u.angle * n) % n === w.b && w.u.vehicle!.haulT) w.u.vehicle!.fuel = Math.min(w.u.vehicle!.fuel, 300);
      delete w.u.vehicle!.rescue;
      return !awaited(w.col, { vo: 7001 }).iridium;
    })).toBeGreaterThan(0);
    expect(w.u.vehicle!.log!.hauled).toBe(12);
    expect(w.col.vehicleOrders![0]!.lack).toBeUndefined();
  });
  it('sent elsewhere by the player: the goods are put down at a depot of ours and go on from there', () => {
    const w = onTheWay();
    expect(say(w, { type: 'vehicle', op: 'order', unitIds: [w.u.id], task: 'return' }).ok).toBe(true);
    let put = false;
    expect(watch(w, 24 * 5, () => {
      if (!w.u.vehicle!.haulT) put = true;
      return !mine(w).length;
    })).toBeGreaterThan(0);
    expect(put).toBe(true);
    expect(w.col.stock.iridium).toBe(12);
  });
  it('an order cancelled while its material is aboard: it is put down at the tile, once', () => {
    const w = quiet();
    const u = vehicle(w, 'land', w.a, 'transport', 1, 'range');
    setStock(w.s.state, w.col, { iron: 400, silicate: 900, steel: 300, components: 90, alloy: 200, wire: 100 });
    const n = w.body.sectors.length;
    const site = [1, 2, 3].flatMap((d) => [(w.a + d) % n, (w.a - d + n) % n]).flatMap((sector) => (['storage', 'housing', 'solar'] as const).map((building) => ({ type: 'build' as const, bodyId: w.body.id, sector, building }))).find((c) => validateCommand(w.s.state, { issuer: w.st.id, cmd: c }).ok && tripOf(w.body, u, w.a, c.sector, 5))!;
    expect(say(w, site).ok).toBe(true);
    let done = false;
    watch(w, 60, () => {
      if (!done && aboard(w.col, u.id).some((l) => l.order !== undefined)) {
        done = true;
        for (const o of [...w.col.orders]) say(w, { type: 'order', op: 'cancel', bodyId: w.body.id, orderId: o.id });
      }
      return done && !(w.col.loads ?? []).some((l) => l.unit === u.id);
    });
    expect(done).toBe(true);
    expect(w.col.orders).toEqual([]);
  });
  it('a stranded scout is helped by one carrier; no vehicle on such an errand waits for another', () => {
    const w = quiet();
    const n = w.body.sectors.length;
    const u = vehicle(w, 'land', w.a, 'transport', 1, 'range');
    vehicle(w, 'land', w.a, 'transport', 1, 'range');
    const far = [4, 3, 2].flatMap((d) => [(w.a + d) % n, (w.a - d + n) % n]).find((i) => classPass(w.body, 'land')(i) && !docks(w.body, w.st.id, 'land', i).some((d) => d.dist === 0) && mostLoad(w.body, u.vehicle!, w.a, i) >= 500)!;
    expect(far).toBeDefined();
    const lost = vehicle(w, 'land', w.a, 'scout', 0);
    lost.angle = sectorCenter(far, w.body.sectors.length);
    let most = 0;
    const end = watch(w, 24 * 6, () => {
      const errands = w.s.state.units.filter((x) => x.vehicle?.task.kind === 'supply' || x.vehicle?.resume?.kind === 'supply');
      most = Math.max(most, errands.length);
      expect(errands.every((x) => x.id !== lost.id)).toBe(true);
      return lost.vehicle!.fuel > 0 && lost.status !== 'stalled';
    });
    expect(end).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(1);
  });
});

describe('LOJİSTİK-1 B: whose word counts', () => {
  it('automatic from the start: goods that wait go with a vehicle without any order of the player', () => {
    const w = my(world({ startPopulation: 200_000 }));
    for (let i = 0; i < 3; i++) vehicle(w, 'land', depots(w)[0]!);
    for (const q of w.body.sectors) if (q.owner === w.st.id) say(w, { type: 'zone', bodyId: w.body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 });
    watch(w, 24 * 8, () => false);
    const t = w.s.state.units.reduce((n, u) => n + (u.vehicle?.log?.hauled ?? 0), 0);
    expect(t).toBeGreaterThan(100);
  });
  it('a held vehicle is left alone, a freed one works again; a stop holds it', () => {
    const w = quiet();
    const u = vehicle(w, 'land', w.a);
    expect(haul(w, { type: 'haul', op: 'lock', unitIds: [u.id], on: true })).toBe(true);
    w.s.run(1);
    cargo(w, w.a, 20);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 20 });
    watch(w, 5, () => expect(u.vehicle!.task.kind).toBe('idle') as never);
    haul(w, { type: 'haul', op: 'lock', unitIds: [u.id], on: false });
    cargo(w, w.a, 20);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 20 });
    expect(watch(w, 10, () => u.vehicle!.task.kind === 'haul')).toBeGreaterThanOrEqual(0);
    say(w, { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'stop' });
    w.s.run(1);
    expect(u.vehicle!.lock).toBe(true);
    expect((w.col.loads ?? []).some((l) => l.unit === u.id && l.step === 'ready')).toBe(false);
  });
  it('by hand: nothing for plants or clearing is planned, what orders need still comes, and a store kept is not emptied', () => {
    const w = my(world({ startPopulation: 200_000 }));
    for (const q of w.body.sectors) if (q.owner === w.st.id) say(w, { type: 'zone', bodyId: w.body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 });
    haul(w, { type: 'haul', op: 'mode', bodyId: w.body.id, mode: 'manual' });
    const kinds = new Set<string>();
    watch(w, 24 * 6, () => void (w.col.loads ?? []).forEach((l) => kinds.add(l.for)));
    expect([...kinds]).toContain('site');
    expect([...kinds]).not.toContain('plant');
    expect([...kinds]).not.toContain('clear');
    haul(w, { type: 'haul', op: 'mode', bodyId: w.body.id, mode: 'auto' });
    const at = depots(w)[0]!;
    expect(haul(w, { type: 'haul', op: 'keep', bodyId: w.body.id, sector: at, on: true })).toBe(true);
    w.s.run(1);
    delete w.col.loads;
    watch(w, 24 * 4, () => {
      for (const l of w.col.loads ?? []) if (l.for === 'plant' || l.for === 'clear') expect(l.from === groundId(at) || w.body.sectors[at]!.macro!.some((c) => c.id === l.from)).toBe(false);
    });
  });
  it('a route goes on by itself: load after load until the player ends it', () => {
    const w = quiet();
    const u = vehicle(w, 'land', w.a);
    cargo(w, w.a, 60);
    expect(haul(w, { type: 'haul', op: 'route', unitId: u.id, a: w.a, b: w.b, m: 'iridium' })).toBe(true);
    let trips = 0;
    let was = 0;
    watch(w, 24 * 10, () => {
      const now = u.vehicle!.log?.hauled ?? 0;
      if (now > was) trips++;
      was = now;
      return lies(w, w.a) < 5;
    });
    expect(trips).toBeGreaterThanOrEqual(2);
    expect(haul(w, { type: 'haul', op: 'route', unitId: u.id })).toBe(true);
    w.s.run(1);
    expect(u.vehicle!.run).toBeUndefined();
  });
  it('a load of the player can be called back, one that is paid for cannot', () => {
    const w = quiet({}, { mode: 'semi', by: 'teams' });
    cargo(w, w.a, 40);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 40 });
    expect(watch(w, 20, () => mine(w).some((l) => l.step === 'way'))).toBeGreaterThanOrEqual(0);
    for (const l of mine(w)) if (l.step !== 'gate') expect(haul(w, { type: 'haul', op: 'cancel', bodyId: w.body.id, loadId: l.id })).toBe(true);
    expect(watch(w, 60, () => !mine(w).length)).toBeGreaterThanOrEqual(0);
    expect(lies(w, w.a)).toBe(40);
    setAside(w.s.state, w.st, w.body, w.col, w.b, { iridium: 5 }, { order: 99 }, 2, true);
    expect(haul(w, { type: 'haul', op: 'cancel', bodyId: w.body.id, loadId: mine(w)[0]!.id })).toBe(false);
  });
  it('refuses what is not ours, what is not there, and what no vehicle can do; the same command twice has no second effect', () => {
    const w = quiet({ stateCount: 2 });
    const u = vehicle(w, 'land', w.a);
    const scout = vehicle(w, 'land', w.a, 'scout');
    const other = w.s.state.states[1]!.id;
    const no = (cmd: HaulCommand, issuer = w.st.id) => expect(validateCommand(w.s.state, { issuer, cmd }).ok, JSON.stringify(cmd)).toBe(false);
    no({ type: 'haul', op: 'lock', unitIds: [u.id], on: true }, other);
    no({ type: 'haul', op: 'route', unitId: u.id, a: w.a, b: w.b }, other);
    no({ type: 'haul', op: 'lock', unitIds: [scout.id], on: true });
    no({ type: 'haul', op: 'route', unitId: u.id, a: w.a, b: w.a });
    no({ type: 'haul', op: 'route', unitId: u.id });
    no({ type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 1 });
    no({ type: 'haul', op: 'cancel', bodyId: w.body.id, loadId: 1 });
    no({ type: 'haul', op: 'mode', bodyId: w.body.id, mode: 'fast' as never });
    no({ type: 'haul', op: 'keep', bodyId: w.body.id, sector: w.body.sectors.find((q) => q.owner !== w.st.id)!.index, on: true });
    const lock: HaulCommand = { type: 'haul', op: 'lock', unitIds: [u.id], on: true };
    haul(w, lock);
    w.s.run(1);
    const one = JSON.stringify(u.vehicle);
    haul(w, lock);
    w.s.run(1);
    expect(JSON.stringify(u.vehicle)).toBe(one);
  });
});

describe('LOJİSTİK-1 B: nobody starves, nobody is locked out', () => {
  it('what waits long goes before new urgent goods: a stream of them never starves it', () => {
    const w = quiet();
    // Two hands only and one vehicle: more urgent goods every hour than both can carry (declared set-up).
    vehicle(w, 'land', w.a);
    cargo(w, w.a, 6);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 6 });
    w.s.run(1);
    const old = mine(w)[0]!;
    old.prio = 0;
    const c = place(w, w.b, 'land')!;
    let gone = -1;
    for (let h = 0; h < 24 * 6 && gone < 0; h++) {
      put(w.col, openStore(w.col, groundId(w.a), w.a), 'gold', 40);
      const lot = { stock: {} };
      draw(w.col, openStore(w.col, groundId(w.a), w.a), 'gold', 40, lot);
      newLoad(w.s.state, w.col, openStore(w.col, groundId(w.a), w.a), c === w.a ? w.b : c, lot, { for: 'site', prio: 2 });
      w.s.run(60);
      if (lies(w, w.b) === 6) gone = h;
    }
    expect(gone).toBeGreaterThanOrEqual(0);
  });
  it('ASTEROİT-1: ore that lies about in lots under one load still comes to the plant that asks for it, once a day', () => {
    const w = my(world({ startPopulation: 500_000 }));
    for (const q of w.body.sectors) if (q.owner === w.st.id && !w.col.zones.some((z) => z.from === q.index)) say(w, { type: 'zone', op: 'add', bodyId: w.body.id, from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 });
    watch(w, 40 * 24, () => w.body.sectors.some((q) => q.owner === w.st.id && q.buildings.refinery) && (w.col.stock.steel ?? 0) > 50);
    w.st.research!.done = [...new Set([...w.st.research!.done, 'B_ALLOYS'])].sort();
    w.col.finals = [{ id: 1, kind: 'stock', material: 'highAlloy', count: 40, made: 0, prio: 1, tick: 0 }];
    const plants = w.body.sectors.filter((q) => q.owner === w.st.id && q.buildings.refinery).map((q) => q.index);
    // As a mining craft leaves it: three tonnes in each of two stores away from any refinery.
    const far = w.col.stores.filter((x) => !plants.includes(x.sector)).slice(0, 2);
    expect([plants.length > 0, far.length]).toEqual([true, 2]);
    for (const x of far) put(w.col, x, 'titanium', 3);
    watch(w, 96, () => w.col.finals?.[0]?.made === 12);
    expect([w.col.stock.titanium ?? 0, w.col.finals?.[0]?.made]).toEqual([0, 12]);
  });
  it('without a single vehicle a colony still builds its first carrier from one final order', () => {
    const w = my(world({ startPopulation: 50_000 }));
    // Researched already (declared set-up); works, material and the carriers' teams are the colony's own.
    w.st.research!.done = [...new Set([...w.st.research!.done, 'C_VEHICLES'])].sort();
    for (const q of w.body.sectors) if (q.owner === w.st.id) say(w, { type: 'zone', bodyId: w.body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 });
    setStock(w.s.state, w.col, { steel: 200, alloy: 100, wire: 60, components: 60, silicate: 400, iron: 200, copper: 60, lithium: 40 });
    expect(say(w, { type: 'final', op: 'add', bodyId: w.body.id, cls: 'land', role: 'transport', count: 1, prio: 2 }).ok).toBe(true);
    const made = () => w.s.state.units.some((u) => u.owner === w.st.id && u.vehicle && statsOf(u.vehicle.look).holdT > 0);
    expect(made()).toBe(false);
    let h = 0;
    for (; h < 24 * 40 && !made(); h++) w.s.run(60);
    expect(made(), JSON.stringify(w.col.finals)).toBe(true);
  });
  it('a carrier is offered where the teams do not keep up, none where they do or enough are there', () => {
    const w = quiet({}, { mode: 'manual' });
    expect(carrierAdvice(w.s.state, w.st, w.body, w.col)).toBeNull();
    cargo(w, w.a, 300);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 300 });
    w.s.run(1);
    w.col.strain = STRAIN_H + 1;
    w.st.research!.done = [...new Set([...w.st.research!.done, 'C_VEHICLES'])].sort();
    // LOJİSTİK-1.1: 300 t once are no work for a vehicle that costs 200 points; the same every day, with no end in sight, are (declared set-up).
    expect(carrierAdvice(w.s.state, w.st, w.body, w.col)).toBeNull();
    // The player is told so, with the days it would take, and may order it all the same; not that there is no vehicle.
    const told = haulTroubles(w.s.state, w.st, w.col).find((t) => t.id === 'carrier')!;
    const slow = (told.act as { advice: CarrierAdvice }).advice;
    expect(slow.days).toBeGreaterThan(paysWithin(slow));
    expect(told.text).toContain(`~${slow.days} günde çıkarır (otomasyonun sınırı ${paysWithin(slow)})`);
    // They have lain there for hours: the longer time to pay for itself is for the way that needs it (1.1 C).
    delete w.col.dug;
    for (const l of w.col.loads!) l.born -= 300;
    w.col.freight = { [`${w.a}>${w.b}`]: [300 * 2000, 300 * 200] };
    const a = carrierAdvice(w.s.state, w.st, w.body, w.col)!;
    expect(['land', 'sea', 'sub']).toContain(a.cls);
    expect(a.tpd).toBeGreaterThan(0);
    expect(a.days).toBeGreaterThan(0);
    w.col.freight = { [`${w.a}>${w.b}`]: [100 * 2000, 100 * 200] };
    for (let i = 0; i < 6; i++) vehicle(w, 'land', w.a);
    expect(carrierAdvice(w.s.state, w.st, w.body, w.col)).toBeNull();
  });
  it('an aircraft is offered only where flight is researched and it moves clearly more than the best way on the ground', () => {
    const w = quiet({}, { mode: 'manual' });
    w.st.vehicles ??= newBook('mechanical');
    const know = (t: string[]) => (w.st.research!.done = [...new Set([...w.st.research!.done.filter((x) => x !== 'C_FLIGHT'), ...t])].sort());
    know(['C_VEHICLES']);
    cargo(w, w.a, 200);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.a, b: w.b, m: 'iridium', t: 200 });
    w.s.run(1);
    w.col.strain = STRAIN_H + 1;
    // Goods for this way every day (declared set-up): the model asks what a day saves, not how long 200 t waited once.
    // They have lain there for hours: the longer time to pay for itself is for the way that needs it (1.1 C).
    delete w.col.dug;
    for (const l of w.col.loads!) l.born -= 300;
    w.col.freight = { [`${w.a}>${w.b}`]: [300 * 2000, 300 * 200] };
    const ask = () => carrierAdvice(w.s.state, w.st, w.body, w.col);
    const ground = ask()!;
    expect(ground.cls).toBe('land');
    know(['C_VEHICLES', 'C_FLIGHT']);
    expect(ask()).toEqual(ground);
    // Water between them now (declared set-up): nothing on the ground gets there, an aircraft does.
    const l = w.col.loads!.find((x) => x.stock.iridium)!;
    const n = w.body.sectors.length;
    for (const d of [1, -1]) for (let i = (l.a + d + n) % n, k = 0; i !== l.b && k < n; i = (i + d + n) % n, k++) if (k % 7 === 0) Object.assign(w.body.sectors[i]!, { elevationM: w.body.seaLevelM - 900, owner: null });
    // LOJİSTİK-1.1: nor does anybody on foot (one who does is always cheaper than flying).
    const roads = roadsOf(w.s.state, w.body, w.st.id);
    const far = w.body.sectors.filter((q) => q.owner === w.st.id && (q.macro ?? []).length).map((q) => q.index).find((i) => roads(l.a, i) === null && !tripOf(w.body, vehicle(w, 'land', l.a), l.a, i, 1) && Math.abs(i - l.a) > 1);
    expect(far, 'an own complex no land vehicle reaches').toBeDefined();
    l.b = far!;
    w.col.freight = { [`${l.a}>${l.b}`]: [60 * 2000, 60 * 200] };
    w.s.state.units = w.s.state.units.filter((u) => !u.vehicle);
    expect(ask()?.cls).toBe('air');
    know(['C_VEHICLES']);
    expect(ask()?.cls).not.toBe('air');
  });
  it('thirty days of a rough player with five vehicles: every tonne is accounted for in every hour', () => {
    const w = my(world({ startPopulation: 120_000, seed: 'l1-rough' }));
    const home = depots(w)[0]!;
    const fleet = [0, 1, 2, 3].map(() => vehicle(w, 'land', home)).concat(vehicle(w, 'air', home));
    for (const q of w.body.sectors) if (q.owner === w.st.id) say(w, { type: 'zone', bodyId: w.body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 });
    const rng = seedRng('rough');
    const pick = <T>(l: readonly T[]): T => l[nextInt(rng, 0, l.length - 1)]!;
    watch(w, 24 * 30, (h) => {
      if (h % 4) return;
      const own = w.body.sectors.filter((q) => q.owner === w.st.id).map((q) => q.index);
      const u = pick(fleet);
      const k = nextInt(rng, 0, 8);
      if (k === 0) say(w, { type: 'vehicle', op: 'order', unitIds: [u.id], task: pick(['stop', 'return', 'refuel'] as const) });
      if (k === 1) say(w, { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'move', sector: pick(own) });
      if (k === 2) haul(w, { type: 'haul', op: 'lock', unitIds: [u.id], on: false });
      if (k === 3) haul(w, { type: 'haul', op: 'route', unitId: u.id, a: pick(own), b: pick(own) });
      if (k === 4 && u.vehicle!.run) haul(w, { type: 'haul', op: 'route', unitId: u.id });
      if (k === 5 && w.col.loads?.length) haul(w, { type: 'haul', op: 'cancel', bodyId: w.body.id, loadId: pick(w.col.loads).id });
      if (k === 6 && w.col.orders.length) say(w, { type: 'order', op: 'cancel', bodyId: w.body.id, orderId: pick(w.col.orders).id });
      if (k === 7) haul(w, { type: 'haul', op: 'mode', bodyId: w.body.id, mode: pick(['auto', 'semi', 'manual'] as const), by: pick(['teams', 'vehicles'] as const) });
      if (k === 8) {
        const a = pick(own);
        const m = pairs(storesAt(w.col, a).reduce<MaterialMap>((x, y) => (pairs(y.stock).forEach(([c, v]) => addTo(x, c, v)), x), {}))[0];
        if (m) haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a, b: pick(own), m: m[0], t: Math.min(m[1], nextInt(rng, 1, 30)) });
      }
    });
    expect(fleet.reduce((n, u) => n + (u.vehicle!.log?.hauled ?? 0), 0)).toBeGreaterThan(50);
  });
});
export type { GameState };
