/** LOJİSTİK-1.1 stage B: ways longer than one tank over own depots (DEC-0114), and what a carrier is worth (DEC-0113). */
import { afterEach, describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { Client } from '../src/net/client';
import { Host } from '../src/net/host';
import { LoopbackNetwork } from '../src/net/transport';
import { projectState } from '../src/net/view';
import { validateState } from '../src/persist/validate';
import { carrierAdvice, carrierOptions, tripOf, type HaulCommand } from '../src/sim/carriers';
import { validateCommand, type Command } from '../src/sim/commands';
import { targetOf } from '../src/sim/economy';
import { readyTemplates } from '../src/sim/design';
import { freightHour, freightOk, freightWays, MEMORY_D, noteWay, outlook, PAYS_DAYS, pricesOf, WAYS_MAX } from '../src/sim/freight';
import { carrierOffer, investDay } from '../src/sim/haulView';
import { dockHas, heldAt, LEGS_MAX, legsOf } from '../src/sim/legs';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { addTo, groundId, openStore, pairs, put, storesAt, sumOf, useAt, watchBooks } from '../src/sim/stores';
import { MATERIALS, type Body, type Colony, type Material, type MaterialMap, type PoliticalState, type Unit } from '../src/sim/types';
import { asLook, docks, figuresOf, latest, newBook, newDesign, rangeCheck, spawnVehicle, statsOn, template } from '../src/sim/vehicles';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { setStock } from './stock';

interface Mine { s: Session; st: PoliticalState; col: Colony; body: Body }
const world = (seed = 'l1'): Mine => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000 });
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  return { s, st, col, body: s.state.bodies.find((b) => b.id === col.bodyId)! };
};
const say = (w: Mine, cmd: Command) => {
  const v = validateCommand(w.s.state, { issuer: w.st.id, cmd });
  if (v.ok) w.s.submit({ issuer: w.st.id, cmd });
  return v;
};
const haul = (w: Mine, cmd: HaulCommand) => say(w, cmd).ok;

/**
 * A chain of depots `gap` tiles apart on dry ground, and a vehicle that burns what lies in them (declared set-up: tiles, depots,
 * stock and vehicle are given; what is tested is only the way).
 */
const chain = (gap = 5, stops = 4, kind: Material = 'fuel', t = 30): Mine & { at: number[]; u: Unit } => {
  const w = world();
  w.col.orders = [];
  w.col.zones = [];
  delete w.col.loads;
  w.col.haul = { mode: 'semi', by: 'vehicles' };
  const n = w.body.sectors.length;
  const home = w.body.sectors.find((q) => q.owner === w.st.id && q.centre)!.index;
  for (let i = 0; i <= gap * stops + 1; i++) {
    const q = w.body.sectors[(home + i) % n]!;
    q.elevationM = w.body.seaLevelM + 50;
    q.owner = null;
  }
  for (const q of w.body.sectors) if (q.owner === w.st.id && q.index !== home) q.owner = null;
  const at = Array.from({ length: stops + 1 }, (_, k) => (home + k * gap) % n);
  for (const i of at) {
    const q = w.body.sectors[i]!;
    q.owner = w.st.id;
    q.buildings = { ...q.buildings, storage: Math.max(1, q.buildings.storage ?? 0) };
    useAt(w.col, i, kind, storesAt(w.col, i).reduce((s, x) => s + (x.stock[kind] ?? 0), 0));
  }
  w.s.run(1);
  for (const i of at) put(w.col, storesAt(w.col, i)[0] ?? openStore(w.col, groundId(i), i), kind, t);
  const book = (w.st.vehicles ??= newBook('mechanical'));
  w.st.research!.done = [...new Set([...w.st.research!.done, 'C_VEHICLES'])].sort();
  const id = book.nextId++;
  const parts = { ...template('land', 'transport', book.style), power: 'm_engine' } as ReturnType<typeof template>;
  book.blueprints.push(newDesign(w.s.state, w.st, { id, rev: 1, name: 'Uzun yol', cls: 'land', role: 'transport', parts }));
  const u = spawnVehicle(w.s.state, w.st.id, w.body, latest(book, id)!, home, undefined, 2);
  Object.assign(u.vehicle!, { fuel: figuresOf(w.body, u.vehicle!).fuelCap, power: 48 });
  return { ...w, at, u };
};
const tally = (w: Mine): MaterialMap => {
  const out: MaterialMap = {};
  for (const x of [...w.col.stores, ...(w.col.loads ?? [])]) for (const [m, v] of pairs(x.stock)) addTo(out, m, v);
  for (const o of w.col.orders) for (const [m, v] of pairs(o.held)) addTo(out, m, v);
  for (const m of Object.values(w.col.lost ?? {})) for (const [k, v] of pairs(m)) addTo(out, k, v);
  return out;
};
/** Books and save rules in every hour. */
const watch = (w: Mine, hours: number, f: (h: number) => boolean | void): number => {
  const start = tally(w);
  watchBooks((col, _why, m, t) => void (col === w.col && addTo(start, m, t)));
  for (let h = 0; h < hours; h++) {
    w.s.run(60);
    expect(tally(w), `books, hour ${h}`).toEqual(start);
    expect(validateState(w.s.state), `hour ${h}`).toEqual([]);
    if (f(h)) return h;
  }
  return -1;
};
afterEach(() => watchBooks(null));
const cargo = (w: Mine, at: number, t: number) => put(w.col, openStore(w.col, groundId(at), at), 'iridium', t);
const lies = (w: Mine, at: number, m: Material = 'iridium') => storesAt(w.col, at).reduce((n, x) => n + (x.stock[m] ?? 0), 0);
/** The gap that needs a stop: the longest way on one tank is shorter than the whole chain. */
const far = (): ReturnType<typeof chain> => {
  for (const gap of [2, 3, 4, 5, 6, 8]) {
    const w = chain(gap, 4);
    const plan = legsOf(w.s.state, w.st, w.body, w.u, w.at[0]!, w.at[4]!, 10, w.u.vehicle!.fuel, true);
    if (plan && plan.stops.length >= 2) return w;
  }
  throw new Error('no chain that takes two stops');
};

describe('LOJİSTİK-1.1 B: over several depots', () => {
  it('plans the fewest stops with the load, the margin and what really lies there; one tank gives no plan of stops', () => {
    const w = far();
    const [a, b] = [w.at[0]!, w.at[4]!];
    const plan = legsOf(w.s.state, w.st, w.body, w.u, a, b, 10, w.u.vehicle!.fuel, true)!;
    expect(plan.stops.length).toBeLessThanOrEqual(LEGS_MAX);
    expect(plan.burn).toBeGreaterThan(figuresOf(w.body, w.u.vehicle!).fuelCap / 1.2);
    expect(plan.first).toBeLessThanOrEqual(w.u.vehicle!.fuel);
    for (const [s] of plan.stops) expect(w.at).toContain(s);
    // Heavier: more fuel, and never fewer stops.
    const light = legsOf(w.s.state, w.st, w.body, w.u, a, b, 0, w.u.vehicle!.fuel, true)!;
    expect(light.burn).toBeLessThan(plan.burn);
    expect(light.stops.length).toBeLessThanOrEqual(plan.stops.length);
    expect(legsOf(w.s.state, w.st, w.body, w.u, a, w.at[1]!, 0, w.u.vehicle!.fuel, true)!.stops).toEqual([]);
    // The same trip for the dispatcher: not on one tank, over depots yes.
    expect(tripOf(w.body, w.u, a, b, 10)).toBeNull();
    const trip = tripOf(w.body, w.u, a, b, 10, { state: w.s.state, st: w.st })!;
    expect(trip.stops).toBe(plan.stops.length);
    expect(trip.burn).toBe(plan.burn);
  });
  it('ASTEROİT-1: what it has to have to set out is enough to come back laden, also where the trip is reckoned from a full tank', () => {
    const w = chain(8, 1);
    const [n, home, v, view] = [w.body.sectors.length, w.at[0]!, w.u.vehicle!, { state: w.s.state, st: w.st }];
    let met = 0;
    for (let k = 1; k <= 7; k++) for (let t = 1; t <= figuresOf(w.body, v).cargoT; t++) {
      const a = (home + k) % n;
      const trip = tripOf(w.body, w.u, a, home, t, view);
      if (!trip || trip.stops || tripOf(w.body, w.u, a, home, trip.t)?.t === trip.t) continue;
      met++;
      const out = legsOf(w.s.state, w.st, w.body, w.u, home, a, 0, v.fuel, true)!;
      // Tanks no fuller than what is asked for: over there it still has what the way back takes.
      expect(trip.need, `${k} tiles, ${t} t`).toBeLessThanOrEqual(figuresOf(w.body, v).fuelCap);
      expect(legsOf(w.s.state, w.st, w.body, w.u, a, home, trip.t, trip.need - out.burn, false), `${k} tiles, ${t} t`).not.toBeNull();
    }
    expect(met).toBeGreaterThan(0);
  });
  it('carries over the depots: every kilogram burnt came out of them, goods arrive once, each hour can be saved', () => {
    const w = far();
    const [a, b] = [w.at[0]!, w.at[4]!];
    cargo(w, a, 10);
    const cap = figuresOf(w.body, w.u.vehicle!).fuelCap;
    const fuel = () => w.col.stores.reduce((n, x) => n + (x.stock.fuel ?? 0) * 1000 + (x.loose?.fuel ?? 0), 0) + (w.col.loads ?? []).reduce((n, l) => n + (l.stock.fuel ?? 0) * 1000, 0) + w.u.vehicle!.fuel;
    let last = fuel();
    expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a, b, m: 'iridium', t: 10, unitId: w.u.id })).toBe(true);
    const docked = new Set<number>();
    let saved = 0;
    const end = watch(w, 24 * 25, (h) => {
      expect(w.u.vehicle!.fuel).toBeLessThanOrEqual(cap);
      expect(fuel(), `hour ${h}: fuel comes from nowhere`).toBeLessThanOrEqual(last);
      last = fuel();
      const v = w.u.vehicle!;
      if (v.legs) {
        // Set aside for it alone.
        for (const [s, kg] of v.legs) expect(heldAt(w.s.state, w.st.id, w.body, s, -1)).toBe(kg);
        if (v.task.kind === 'refuel') docked.add(v.task.dock);
        if (saved++ % 12 === 0) {
          const again = loadSave(createSave(w.s.state, w.s.log));
          expect(again.state).toEqual(w.s.state);
          const [p, q] = [new Session(structuredClone(w.s.state), w.s.log), new Session(again.state, again.log)];
          p.run(60 * 30);
          for (let i = 0; i < 40; i++) q.run(45);
          expect(hashState(q.state)).toBe(hashState(p.state));
        }
      }
      expect(lies(w, a) + lies(w, b) + (w.col.loads ?? []).reduce((n, l) => n + (l.stock.iridium ?? 0), 0)).toBe(10);
      return lies(w, b) === 10;
    });
    expect(end, JSON.stringify(w.u)).toBeGreaterThan(0);
    expect(docked.size).toBeGreaterThanOrEqual(2);
    expect(w.u.vehicle!.haulT).toBeUndefined();
    watch(w, 3, () => false);
    expect(w.u.vehicle!.legs).toBeUndefined();
  });
  it('what one has set aside at a stop is not there for the next', () => {
    const w = far();
    const v2 = structuredClone(w.u);
    v2.id = w.s.state.nextId++;
    w.s.state.units.push(v2);
    const s = figuresOf(w.body, v2.vehicle!);
    const all = dockHas(w.s.state, w.st, w.body, w.col, v2, s, w.at[1]!);
    expect(all).toBeGreaterThanOrEqual(30_000);
    w.u.vehicle!.legs = [[w.at[1]!, 800]];
    expect(dockHas(w.s.state, w.st, w.body, w.col, v2, s, w.at[1]!)).toBe(all - 800);
    expect(dockHas(w.s.state, w.st, w.body, w.col, w.u, s, w.at[1]!)).toBe(all);
  });
  it.each(['empty', 'lost'] as const)('a stop ahead that is %s: planned anew or it waits and says why, the goods are kept', (how) => {
    const w = far();
    const [a, b] = [w.at[0]!, w.at[4]!];
    cargo(w, a, 10);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a, b, m: 'iridium', t: 10, unitId: w.u.id });
    expect(watch(w, 60, () => !!w.u.vehicle!.legs && w.u.status === 'moving' && !!w.u.vehicle!.haulT)).toBeGreaterThanOrEqual(0);
    // Everything beyond the first stop runs dry or is lost while it is under way (declared intervention).
    watchBooks(null);
    const first = (w.u.vehicle!.task as { dock: number }).dock;
    for (const i of w.at.slice(1, 4)) if (i !== first) {
      if (how === 'lost') w.body.sectors[i]!.owner = null;
      else {
        useAt(w.col, i, 'fuel', lies(w, i, 'fuel'));
        for (const x of storesAt(w.col, i)) delete x.loose;
      }
    }
    const said = new Set<string>();
    watch(w, 24 * 6, () => {
      if (w.u.vehicle!.warn) said.add(w.u.vehicle!.warn);
      expect(w.u.status).not.toBe('stalled');
      const all = [...w.col.stores, ...(w.col.loads ?? [])].reduce((n, x) => n + (x.stock.iridium ?? 0), 0);
      expect(all).toBe(10);
    });
    expect([...said].join(' | ')).toContain('sonraki ikmal durağında yakıt yok veya yol kapandı');
    // After a day it no longer holds the vehicle: the goods went down in the depot where it stands …
    expect(w.u.vehicle!.haulT).toBeUndefined();
    // … from where the teams bring them on, once.
    expect(lies(w, b)).toBe(10);
    expect(w.col.orders).toEqual([]);
  });
  it('called back on its way: the goods go down in an own depot and nothing stays set aside', () => {
    const w = far();
    const [a, b] = [w.at[0]!, w.at[4]!];
    cargo(w, a, 10);
    haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a, b, m: 'iridium', t: 10, unitId: w.u.id });
    expect(watch(w, 60, () => !!w.u.vehicle!.legs && !!w.u.vehicle!.haulT)).toBeGreaterThanOrEqual(0);
    expect(say(w, { type: 'vehicle', op: 'order', unitIds: [w.u.id], task: 'return' }).ok).toBe(true);
    expect(watch(w, 24 * 8, () => !w.u.vehicle!.haulT)).toBeGreaterThanOrEqual(0);
    expect(w.u.vehicle!.legs).toBeUndefined();
    expect(sumOf({ iridium: w.at.reduce((n, i) => n + lies(w, i), 0) }) + (w.col.loads ?? []).reduce((n, l) => n + (l.stock.iridium ?? 0), 0)).toBe(10);
  });
  it('fuel is not carried for the carrier’s own tank, and forged stops are refused', () => {
    const w = far();
    useAt(w.col, w.at[4]!, 'fuel', lies(w, w.at[4]!, 'fuel'));
    delete w.col.haul;
    // One tonne would cost more than half a tonne of the same to bring: it is left to the teams.
    expect(haul(w, { type: 'haul', op: 'send', bodyId: w.body.id, a: w.at[0]!, b: w.at[4]!, m: 'fuel', t: 1 })).toBe(true);
    watch(w, 6, () => void expect((w.col.loads ?? []).every((l) => l.unit === undefined)).toBe(true));
    expect((w.col.loads ?? []).some((l) => l.stock.fuel)).toBe(true);
    watchBooks(null);
    w.u.vehicle!.legs = [[9999, 1]];
    expect(validateState(w.s.state).join()).toContain('bad stops');
  });
});

describe('LOJİSTİK-1.1 B: what a carrier is worth', () => {
  it('remembers what left each way, forgets it, and reckons with the lower of a long and a short memory', () => {
    const col = { bodyId: 1, stores: [] } as never as Colony;
    const day = (t: number) => { noteWay(col, { a: 1, b: 2, stock: { iron: t } }); for (let h = 0; h < 24; h++) freightHour(col); };
    for (let d = 0; d < 80; d++) day(100);
    const run = freightWays(col)[0]!.tpd;
    expect(run).toBeGreaterThan(65);
    expect(run).toBeLessThanOrEqual(105);
    // It ends: within a week nobody buys for it any more.
    for (let h = 0; h < 24 * 7; h++) freightHour(col);
    expect(freightWays(col)[0]!.tpd).toBeLessThan(5);
    for (let i = 0; i < 40; i++) noteWay(col, { a: 1, b: 10 + i, stock: { iron: 5 } });
    freightHour(col);
    expect(Object.keys(col.freight!).length).toBe(WAYS_MAX);
    expect(freightOk('1>2', [1, 0])).toBe(true);
    for (const bad of [['x', [1, 1]], ['1>2', [-1, 1]], ['1>2', 5], ['1>2', [0, 0]]] as const) expect(freightOk(bad[0], bad[1])).toBe(false);
    expect(MEMORY_D[0]).toBeGreaterThan(MEMORY_D[1]);
  });
  const market = (tpd: number) => {
    const w = world('l1-a');
    w.st.vehicles ??= newBook('mechanical');
    w.st.research!.done = [...new Set([...w.st.research!.done, 'C_VEHICLES'])].sort();
    const own = w.body.sectors.filter((q) => q.owner === w.st.id && (q.macro ?? []).length).map((q) => q.index);
    delete w.col.loads;
    // Material is plentiful (declared set-up): a vehicle's bill weighs half.
    setStock(w.s.state, w.col, { ...w.col.stock, steel: 300, components: 200, wire: 200, silicate: 400, copper: 200, lithium: 200 });
    w.col.freight = { [`${own[0]}>${own[1]}`]: [Math.round(tpd * 100 * MEMORY_D[0]), Math.round(tpd * 100 * MEMORY_D[1])] };
    return w;
  };
  it('heavy regular loads pay for one, small ones do not; people who have work are dearer than idle ones; no quota by population', () => {
    const big = market(300);
    const a = carrierAdvice(big.s.state, big.st, big.body, big.col)!;
    expect(a.days).toBeGreaterThan(0);
    expect(a.days).toBeLessThanOrEqual(PAYS_DAYS);
    const small = market(2);
    expect(carrierAdvice(small.s.state, small.st, small.body, small.col)).toBeNull();
    expect(pricesOf(big.col, 0, 1000).labour).toBeGreaterThan(pricesOf(big.col, 900, 1000).labour);
    // Ten times the people, the same goods: the same answer.
    for (const q of big.body.sectors) if (q.owner === big.st.id) q.population *= 10;
    expect(carrierAdvice(big.s.state, big.st, big.body, big.col)?.cls).toBe(a.cls);
  });
  it('traffic that only fills the depots does not count for long: with full stocks the same way pays for nothing', () => {
    const w = market(300);
    const { col } = w;
    const { freight } = col;
    w.s.run(60);
    col.freight = freight!;
    delete col.loads;
    // Hundredths of a tonne dug and used up within some twenty days, all that is wanted already there (declared set-up).
    const books = (dug: number, used: number) => {
      delete col.dug;
      freightHour(col);
      col.dug = [col.dug![0] - dug * 100, col.dug![1] - used * 100, 480];
    };
    const full = (k: number) => setStock(w.s.state, col, Object.fromEntries(MATERIALS.filter((m) => m !== 'water').map((m) => [m, Math.floor(targetOf(col, m) * k)])));
    full(0.5);
    books(4000, 400);
    const filling = outlook(col);
    expect(filling.after).toBeCloseTo(0.1);
    expect(filling.days).toBeGreaterThan(5);
    expect(filling.days).toBeLessThan(PAYS_DAYS);
    full(1);
    books(4000, 400);
    expect(outlook(col)).toEqual({ days: 0, after: 0.1 });
    const [k] = Object.keys(col.freight!) as [string];
    // 300 t a day until now, 30 t from now on; and 300 t for good where all that is dug is used up.
    const later = carrierOptions(w.s.state, w.st, w.body, col)!;
    books(4000, 4000);
    expect(outlook(col).days).toBe(PAYS_DAYS);
    const lasting = carrierOptions(w.s.state, w.st, w.body, col)!;
    for (const a of later) expect(a.days).toBeGreaterThanOrEqual(lasting.find((x) => x.tpl === a.tpl && x.cls === a.cls)!.days);
    expect(Math.max(...later.map((a) => a.tpd))).toBeLessThanOrEqual(30);
    expect(Math.max(...lasting.map((a) => a.tpd))).toBeGreaterThan(30);
    expect(col.freight![k]).toBeDefined();
    // Saved with the colony, and refused when it cannot be true.
    expect(loadSave(createSave(w.s.state, [])).state.states.find((x) => x.id === w.st.id)!.life!.colonies[0]!.dug).toEqual(col.dug);
    col.dug = [1, 2, -1];
    expect(validateState(w.s.state).join()).toContain('bad digging books');
  });
  it('figures kept for several loads are those of a fresh look, whatever was asked before, and go with what they were made of', () => {
    const w = world('l1-a');
    const parts = template('land', 'transport', 'mechanical');
    const look = () => asLook({ cls: 'land', style: 'mechanical', parts, seed: 0 });
    const asked = look();
    for (const t of [0, 20, 0, 7, ...Array.from({ length: 20 }, (_, i) => i), 0, 20]) expect(statsOn(asked, w.body, t)).toEqual(statsOn(look(), w.body, t));
    expect(statsOn(asked, w.body, 20)).toBe(statsOn(asked, w.body, 20));
    expect(statsOn(asked, w.body, 20).speedKmh).toBeLessThan(statsOn(asked, w.body).speedKmh);
    asked.q = [1300, 1300, 1300, 1300];
    expect(statsOn(asked, w.body)).toEqual(statsOn({ ...look(), q: asked.q }, w.body));
  });
  it('one that stands about is used before another is bought, and one is made at a time', () => {
    const w = market(300);
    const a = carrierAdvice(w.s.state, w.st, w.body, w.col)!;
    const t = readyTemplates(w.s.state, w.st, w.body, a.cls, 'transport').find((x) => x.id === a.tpl)!;
    const book = w.st.vehicles!;
    const id = book.nextId++;
    book.blueprints.push(newDesign(w.s.state, w.st, { id, rev: 1, name: 'x', cls: a.cls, role: 'transport', parts: t.parts }));
    const depot = w.body.sectors.find((q) => q.owner === w.st.id && q.centre)!.index;
    const u = spawnVehicle(w.s.state, w.st.id, w.body, latest(book, id)!, docks(w.body, w.st.id, a.cls, depot)[0]!.sector, undefined, 2);
    expect(carrierAdvice(w.s.state, w.st, w.body, w.col)).toBeNull();
    w.s.state.units.splice(w.s.state.units.indexOf(u), 1);
    expect(carrierAdvice(w.s.state, w.st, w.body, w.col)).not.toBeNull();
    w.col.vehicleOrders = [{ id: 1, kind: 'build', bp: id, rev: 1, sector: depot, work: 10, done: 0, cost: {} }];
    expect(carrierOptions(w.s.state, w.st, w.body, w.col)).toBeNull();
  });
  it('the player’s leave: off by default, once a day one final order like any other, not in the manual mode, and it is saved', () => {
    const w = market(300);
    expect(carrierOffer(w.s.state, w.st, w.col)).toEqual(carrierAdvice(w.s.state, w.st, w.body, w.col));
    investDay(w.s.state, w.st, w.col);
    expect(w.col.finals ?? []).toEqual([]);
    expect(haul(w, { type: 'haul', op: 'invest', bodyId: w.body.id, on: true })).toBe(true);
    w.s.run(1);
    expect(w.col.invest).toBe(true);
    expect(loadSave(createSave(w.s.state, w.s.log)).state).toEqual(w.s.state);
    w.col.haul = { mode: 'manual' };
    investDay(w.s.state, w.st, w.col);
    expect(w.col.finals ?? []).toEqual([]);
    delete w.col.haul;
    investDay(w.s.state, w.st, w.col);
    expect(w.col.finals).toHaveLength(1);
    expect(w.col.finals![0]).toMatchObject({ kind: 'vehicle', role: 'transport', count: 1 });
    investDay(w.s.state, w.st, w.col);
    expect(w.col.finals).toHaveLength(1);
    expect(haul(w, { type: 'haul', op: 'invest', bodyId: w.body.id, on: 1 } as never)).toBe(false);
    expect(haul(w, { type: 'haul', op: 'invest', bodyId: w.body.id, on: false })).toBe(true);
    w.s.run(1);
    expect(w.col.invest).toBeUndefined();
  });
  it('AI, natural run of 24 days: it buys because it pays, uses what it bought, and does not pile vehicles up', () => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'l1-a', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000 });
    const st = s.state.states[0]!;
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    s.run(1440 * 24);
    const fleet = s.state.units.filter((u) => u.owner === st.id && u.vehicle && figuresOf(s.state.bodies.find((b) => b.id === u.bodyId)!, u.vehicle).holdT > 0);
    expect(fleet.length).toBeGreaterThan(0);
    expect(fleet.length).toBeLessThanOrEqual(8);
    expect(fleet.reduce((a, u) => a + (u.vehicle!.log?.hauled ?? 0), 0)).toBeGreaterThan(200);
    expect(validateState(s.state)).toEqual([]);
  }, 30_000);
});

describe('LOJİSTİK-1.1 range on the way', () => {
  // A scout of the scarce aquatic world set out with enough, was called back one hour before its target because what it had driven
  // already was counted again in whole tiles, filled up and set out again: 2.1 million km in a year (bench/loj11/b).
  it('who sets out with exactly what is needed gets there and home again, at every distance', () => {
    const back: number[] = [];
    let tried = 0;
    for (const far of [1, 2, 3]) {
      const w = chain(8, 1, 'fuel', 0);
      const n = w.body.sectors.length;
      const target = (w.at[0]! + far) % n;
      const need = rangeCheck(w.s.state, w.u, target).need;
      const v = w.u.vehicle!;
      if (need > figuresOf(w.body, v).fuelCap) break;
      tried++;
      v.fuel = need;
      v.lock = true;
      expect(say(w, { type: 'vehicle', op: 'order', unitIds: [w.u.id], task: 'move', sector: target })).toEqual({ ok: true });
      let there = false;
      for (let h = 0; h < 200 && !there; h++) {
        w.s.run(60);
        if (v.task.kind === 'refuel') break;
        there = Math.floor(w.u.angle * n) === target && w.u.status !== 'moving';
      }
      if (!there || v.fuel < 0) back.push(far);
    }
    expect(tried).toBeGreaterThan(1);
    expect(back).toEqual([]);
  });
});

describe('LOJİSTİK-1.1 several players', () => {
  it('a rival sees neither the traffic, the leave to invest, the resting plants nor the stops of a carrier; only the owner gives the leave', () => {
    const w = chain(6, 2);
    const rival = w.s.state.states[1]!;
    w.col.freight = { '1>2': [500, 400] };
    w.col.rest = { 1: 3 } as never;
    w.col.finals = [];
    w.u.vehicle!.legs = [[w.at[1]!, 900]];
    w.u.vehicle!.why = `duraklı yol: s${w.at[1]!} (900 kg)`;
    expect(haul(w, { type: 'haul', op: 'invest', bodyId: w.body.id, on: true })).toBe(true);
    w.s.run(1);
    expect(w.col.invest).toBe(true);
    const seen = projectState(w.s.state, rival.id);
    const text = JSON.stringify([seen.bodies, seen.units.filter((x) => x.owner === w.st.id), seen.states.find((x) => x.id === w.st.id)]);
    expect(text).not.toMatch(/"(freight|dug|invest|rest|legs|ride|why|finals|stores|loads)":/);
    expect(projectState(w.s.state, w.st.id).states.find((x) => x.id === w.st.id)!.life!.colonies[0]!.invest).toBe(true);
    // Over the wire: the rival's word about our colony is refused by the host, ours is carried out once.
    const net = new LoopbackNetwork(0, 0, 'l11');
    const host = new Host(w.s, net, { adminStateId: w.st.id, snapshotEvery: 60 });
    const [us, them] = [new Client('A', net), new Client('B', net)];
    us.join(w.st.id);
    them.join(rival.id);
    net.advance(100);
    const off = { type: 'haul', op: 'invest', bodyId: w.body.id, on: false } as const;
    them.command(off);
    net.advance(100);
    host.tick();
    expect(w.col.invest).toBe(true);
    us.command(off);
    net.advance(100);
    host.tick();
    expect(w.col.invest ?? false).toBe(false);
  });
});
