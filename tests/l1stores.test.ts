/** LOJİSTİK-1 stage A: one ledger of material by place (DEC-0109), its accounting, its migration and its failure cases. */
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { migrateStores } from '../src/persist/storesMigration';
import { validateState } from '../src/persist/validate';
import type { Command } from '../src/sim/commands';
import { awaited, haulHour, setAside } from '../src/sim/haul';
import { nextInt, seedRng, type RngState } from '../src/sim/rng';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { addTo, groundId, onHand, openStore, pairs, put, storeCap, storeOf, storesAt, sumOf, watchBooks } from '../src/sim/stores';
import type { Body, Colony, GameState, MaterialMap, PoliticalState, WorldConfig } from '../src/sim/types';
import { refundVehicle } from '../src/sim/vehicles';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { setStock } from './stock';

const world = (o: Partial<WorldConfig> = {}): Session => Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'l1', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000, ...o });
const aquatic = (): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4 } });
const my = (s: { state: GameState }, i = 0): { st: PoliticalState; col: Colony; body: Body } => {
  const st = s.state.states[i]!;
  const col = st.life!.colonies[0]!;
  return { st, col, body: s.state.bodies.find((b) => b.id === col.bodyId)! };
};
/** Everything a colony has, counted where it lies: stores, loads, sites, vehicle orders. */
const tally = (col: Colony): MaterialMap => {
  const out: MaterialMap = {};
  for (const x of [...col.stores, ...(col.loads ?? [])]) for (const [m, v] of pairs(x.stock)) addTo(out, m, v);
  for (const o of col.orders) for (const [m, v] of pairs(o.held)) addTo(out, m, v);
  for (const o of col.vehicleOrders ?? []) {
    for (const [m, v] of pairs(o.cost)) addTo(out, m, v);
    for (const [m, v] of [...pairs(o.lack), ...pairs(awaited(col, { vo: o.id }))]) addTo(out, m, -v);
  }
  return out;
};
const plus = (a: MaterialMap, b: MaterialMap | undefined, k = 1): MaterialMap => {
  const out = { ...a };
  for (const [m, v] of pairs(b)) addTo(out, m, v * k);
  return out;
};
const lostOf = (col: Colony): MaterialMap => Object.values(col.lost ?? {}).reduce<MaterialMap>((a, m) => plus(a, m), {});
/** The books of a run: what was there, what came and went by reason. */
const audit = (cols: () => Colony[]) => {
  const start = new Map<Colony, MaterialMap>(cols().map((c) => [c, plus(tally(c), lostOf(c))]));
  const by: Record<string, number> = {};
  watchBooks((col, why, m, t) => {
    const s = start.get(col);
    if (s) addTo(s, m, t);
    by[t > 0 ? `+${why}` : `-${why}`] = (by[t > 0 ? `+${why}` : `-${why}`] ?? 0) + Math.abs(t);
  });
  return { by, check: () => cols().map((c) => [plus(tally(c), lostOf(c)), start.get(c)!] as const) };
};
afterEach(() => watchBooks(null));

/** A player's rough hands: builds, cancels, demolishes, orders and cancels vehicles, all through commands (seeded). */
const meddle = (s: Session, rng: RngState) => {
  const { st, col, body } = my(s);
  const own = body.sectors.filter((q) => q.owner === st.id);
  const q = own[nextInt(rng, 0, own.length - 1)]!;
  const send = (cmd: Command) => s.submit({ issuer: st.id, cmd });
  const pick = nextInt(rng, 0, 6);
  const c = q.macro?.[0];
  if (pick <= 1) send({ type: 'build', bodyId: body.id, sector: q.index, building: (['storage', 'workshop', 'refinery', 'housing'] as const)[nextInt(rng, 0, 3)]! });
  if (pick === 2 && col.orders.length) send({ type: 'order', op: 'cancel', bodyId: body.id, orderId: col.orders[nextInt(rng, 0, col.orders.length - 1)]!.id });
  if (pick === 3 && c?.modules.length && col.orders.length < 6) send({ type: 'demolish', bodyId: body.id, from: q.index, to: q.index, layer: 'surface', building: c.modules[0]!.type, count: 1, confirm: true });
  if (pick === 4) send({ type: 'final', op: 'add', bodyId: body.id, cls: st.vehicles!.blueprints[0]?.cls ?? 'land', role: 'scout', count: 2, prio: 1 });
  if (pick === 5 && col.finals?.length) send({ type: 'final', op: 'cancel', bodyId: body.id, orderId: col.finals[0]!.id });
  if (pick === 6) send({ type: 'claim', bodyId: body.id, sector: nextInt(rng, 0, body.sectors.length - 1) });
};

describe('LOJİSTİK-1 A: the books', () => {
  it.each([
    ['land', 50_000, undefined],
    ['aquatic', 50_000, aquatic],
    ['land', 3000, undefined],
  ] as const)('%s, %i people: what was there + what came - what was used - what was lost is what is there, every hour, while orders are cancelled and buildings razed', (_, startPopulation, species) => {
    const s = world({ startPopulation, seed: `l1-${startPopulation}`, stateCount: 2, ...(species ? { species: species() } : {}) });
    const { st, body } = my(s);
    for (const q of body.sectors) if (q.owner === st.id) s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 } });
    const a = audit(() => s.state.states.flatMap((x) => x.life!.colonies));
    const rng = seedRng('meddle');
    let moved = 0;
    for (let h = 0; h < 24 * 30; h++) {
      if (h % 5 === 0) meddle(s, rng);
      s.run(60);
      for (const [is, was] of a.check()) expect(is, `hour ${h}`).toEqual(was);
      for (const x of s.state.states) for (const c of x.life!.colonies) {
        moved += c.loads?.length ?? 0;
        for (const y of c.stores) for (const [m, v] of pairs(y.stock)) expect(v, `${m} in ${y.id}`).toBeGreaterThan(0);
        expect(pairs(c.stock).reduce((n, [, v]) => n + v, 0)).toBe(c.stores.reduce((n, y) => n + sumOf(y.stock), 0));
      }
      if (h % 48 === 0) expect(validateState(s.state)).toEqual([]);
    }
    expect(validateState(s.state)).toEqual([]);
    expect(moved).toBeGreaterThan(100);
    for (const k of ['+mine', '-process', '+process', '-build']) expect(a.by[k], k).toBeGreaterThan(0);
  });
  it('a hidden write would be noticed: the check is not empty', () => {
    const s = world();
    const { col } = my(s);
    const a = audit(() => [col]);
    put(col, col.stores[0]!, 'iron', 1);
    const [[is, was]] = a.check() as [readonly [MaterialMap, MaterialMap]];
    expect(is).not.toEqual(was);
  });
});

describe('LOJİSTİK-1 A: stores', () => {
  /** A colony with a second tile 2 steps away that holds nothing (declared set-up). */
  const pair = () => {
    const s = world();
    const m = my(s);
    m.col.orders = [];
    const centre = m.body.sectors.find((q) => q.centre)!;
    const far = m.body.sectors.filter((q) => q.owner === m.st.id && q !== centre && (q.macro ?? []).length).at(-1)!;
    return { s, ...m, centre, far };
  };
  it('buildings of one complex share one store, and the centre exists exactly once', () => {
    const s = world({ stateCount: 3 });
    s.run(1440);
    for (let i = 0; i < 3; i++) {
      const { st, col, body } = my(s, i);
      expect(body.sectors.filter((q) => q.owner === st.id && q.centre).length).toBe(1);
      const ids = col.stores.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const x of col.stores) if (x.id > 0) expect(body.sectors[x.sector]!.macro!.some((c) => c.id === x.id)).toBe(true);
    }
  });
  it('two orders cannot have the same tonnes: the second gets what the first left', () => {
    const { s, st, col, body, far } = pair();
    setStock(s.state, col, { iron: 100 });
    const a = setAside(s.state, st, body, col, far.index, { iron: 80 }, { order: 901 }, 2, true)!;
    const b = setAside(s.state, st, body, col, far.index, { iron: 80 }, { order: 902 }, 2, true)!;
    expect(a.lot.stock.iron).toBe(80);
    expect(b.lot.stock.iron).toBe(20);
    expect(col.stock.iron ?? 0).toBe(0);
    // Whole or not at all, where no part is wanted.
    expect(setAside(s.state, st, body, col, far.index, { iron: 1 }, { order: 903 }, 2)).toBeNull();
  });
  it('cancelling frees what waits, lets the road finish its way, and nothing appears twice', () => {
    const { s, st, col, body, far } = pair();
    setStock(s.state, col, { iron: 400, silicate: 900, steel: 300, components: 90 });
    const before = tally(col);
    s.submit({ issuer: st.id, cmd: { type: 'build', bodyId: body.id, sector: far.index, building: 'storage' } });
    s.run(1);
    const o = col.orders.find((x) => x.building === 'storage')!;
    expect(tally(col)).toEqual(before);
    expect(sumOf(plus(o.held, awaited(col, { order: o.id })))).toBe(sumOf(o.cost));
    for (const x of [...col.orders]) s.submit({ issuer: st.id, cmd: { type: 'order', op: 'cancel', bodyId: body.id, orderId: x.id } });
    s.run(1);
    expect(col.orders).toEqual([]);
    expect(tally(col)).toEqual(before);
    expect((col.loads ?? []).every((l) => l.order === undefined)).toBe(true);
  });
  it('a store that is full stops its mine and takes nothing in; the mine works again when there is room', () => {
    const { s, st, col, body } = pair();
    s.run(1440 * 2);
    // Every store of the colony full to the brim with one class (declared set-up): nothing can be cleared.
    const all: { id: number; sector: number }[] = [];
    for (const q of body.sectors) if (q.owner === st.id) for (const id of [groundId(q.index), ...(q.macro ?? []).map((c) => c.id)]) if (storeCap(st, body, id, q.index) > 0) all.push({ id, sector: q.index });
    delete col.loads;
    for (const x of all) {
      const y = openStore(col, x.id, x.sector);
      const room = storeCap(st, body, x.id, x.sector) - sumOf(y.stock);
      if (room > 0) put(col, y, 'silicate', room);
    }
    const mined = col.gross!.mined;
    s.run(60 * 12);
    for (const y of col.stores) expect(sumOf(y.stock), `store ${y.id}`).toBeLessThanOrEqual(storeCap(st, body, y.id, y.sector) + 40);
    expect(col.gross!.mined - mined).toBeLessThan(120);
    expect(validateState(s.state)).toEqual([]);
    setStock(s.state, col, { silicate: 1000 });
    const again = col.gross!.mined;
    s.run(60 * 12);
    expect(col.gross!.mined).toBeGreaterThan(again);
  });
  it('a razed complex leaves its goods on the ground of its tile; they are fetched, not lost', () => {
    const { s, st, col, body, far } = pair();
    const c = far.macro![0]!;
    const y = openStore(col, c.id, far.index);
    put(col, y, 'copper', 300);
    const before = tally(col);
    far.macro = far.macro!.filter((x) => x !== c);
    haulHour(s.state, st, body, col, 0);
    expect(storeOf(col, c.id)).toBeUndefined();
    expect(storeOf(col, groundId(far.index))!.stock.copper).toBeGreaterThanOrEqual(1);
    expect(tally(col)).toEqual(before);
    expect(col.lost).toBeUndefined();
  });
  it('a tile that changes its owner takes its goods along, and exactly that is written down', () => {
    const { s, st, col, body, far } = pair();
    put(col, openStore(col, far.macro![0]!.id, far.index), 'copper', 300);
    const there = col.stores.filter((x) => x.sector === far.index).reduce<MaterialMap>((a, x) => plus(a, x.stock), {});
    const before = tally(col);
    far.owner = null;
    haulHour(s.state, st, body, col, 0);
    expect(col.lost).toEqual({ tile: there });
    expect(plus(tally(col), col.lost!.tile)).toEqual(before);
  });
  it('a works tile lost while its material is on the way: the load turns round and is not paid back a second time', () => {
    const { s, st, col, body, far } = pair();
    setStock(s.state, col, { steel: 200 });
    const cost = { steel: 60 };
    setAside(s.state, st, body, col, far.index, cost, { vo: 77 }, 2, true);
    col.vehicleOrders = [{ id: 77, kind: 'build', bp: 1, rev: 1, sector: far.index, work: 100, done: 0, cost }];
    for (const l of col.loads!) Object.assign(l, { step: 'way', leave: s.state.tick, at: s.state.tick, teams: 1 });
    const before = tally(col);
    far.owner = null;
    haulHour(s.state, st, body, col, 0);
    expect(plus(tally(col), lostOf(col))).toEqual(before);
    refundVehicle(s.state, st, body, col, col.vehicleOrders[0]!, 1000);
    col.vehicleOrders = [];
    expect(plus(tally(col), lostOf(col))).toEqual(before);
  });
  it('quality stays with its tonnes: a store that got none of the bad ones keeps its own', () => {
    const { s, col, body, st, far } = pair();
    setStock(s.state, col, {});
    const bad = openStore(col, groundId(far.index), far.index);
    const good = openStore(col, far.macro![0]!.id, far.index);
    put(col, good, 'steel', 50);
    bad.quality = { steel: [1100, 900, 900, 1100] };
    put(col, bad, 'steel', 50);
    const r = setAside(s.state, st, body, col, far.index, { steel: 100 }, { order: 1 }, 2)!;
    expect(r.lot.quality!.steel).toEqual([1050, 950, 950, 1050]);
  });
  it('demolishing gives its share back where the building stood', () => {
    const { s, st, col, body } = pair();
    s.run(60 * 30);
    const q = body.sectors.find((x) => x.owner === st.id && !x.centre && x.macro?.some((c) => c.modules.some((m) => m.type === 'housing')))!;
    const a = audit(() => [col]);
    s.submit({ issuer: st.id, cmd: { type: 'demolish', bodyId: body.id, from: q.index, to: q.index, layer: 'surface', building: 'housing', count: 1, confirm: true } });
    for (let h = 0; h < 200 && !a.by['+scrap']; h++) s.run(60);
    expect(a.by['+scrap']).toBeGreaterThan(0);
    expect(storesAt(col, q.index).reduce((n, x) => n + sumOf(x.stock), 0)).toBeGreaterThanOrEqual(a.by['+scrap']!);
    for (const [is, was] of a.check()) expect(is).toEqual(was);
  });
});

describe('LOJİSTİK-1 A: old saves', () => {
  const files = readdirSync('tests/fixtures').filter((f) => /^save-v\d+-.*(?<!expected)\.json$/.test(f)).sort();
  it.each(files)('%s: every tonne is laid out exactly once, the same way every time, and the world runs on', (f) => {
    const text = readFileSync(`tests/fixtures/${f}`, 'utf8');
    const a = loadSave(text);
    expect(a.state.states.length).toBeGreaterThan(0);
    expect(hashState(loadSave(text).state)).toBe(hashState(a.state));
    // Once more changes nothing.
    const twice = structuredClone(a.state);
    migrateStores(twice);
    expect(twice).toEqual(a.state);
    expect(validateState(a.state)).toEqual([]);
    const s = new Session(a.state, a.log);
    const start = s.state.states.flatMap((x) => x.life?.colonies ?? []);
    const books = audit(() => start);
    for (let h = 0; h < 72; h++) {
      s.run(60);
      for (const [is, was] of books.check()) expect(is, `hour ${h}`).toEqual(was);
    }
    expect(validateState(s.state)).toEqual([]);
  });
  it('v22 (a natural game of ARAÇ-TASARIM-3, code a4fa8be): stock, quality, paid orders, half batches and vehicles are those of the file', () => {
    const text = readFileSync('tests/fixtures/save-v22-v3-species.json', 'utf8');
    const raw = JSON.parse(text) as { version: number; state: { states: { life: { colonies: { stock: MaterialMap; quality?: Record<string, number[]>; orders: { held: MaterialMap }[]; vehicleOrders?: { cost: MaterialMap }[] }[] } }[]; units: unknown[] } };
    expect(raw.version).toBe(22);
    const { state } = loadSave(text);
    expect(state.units).toEqual(raw.state.units);
    raw.state.states.forEach((x, i) => {
      const was = x.life.colonies[0]!;
      const { col, st, body } = my({ state }, i);
      expect(onHand(col)).toEqual(was.stock);
      expect(col.loads).toBeUndefined();
      expect(col.orders.map((o) => o.held)).toEqual(was.orders.map((o) => o.held));
      expect((col.vehicleOrders ?? []).map((o) => [o.cost, o.lack])).toEqual((was.vehicleOrders ?? []).map((o) => [o.cost, undefined]));
      for (const y of col.stores) {
        for (const [m, q] of Object.entries(y.quality ?? {})) expect(q, m).toEqual(was.quality![m]);
        // Only the centre may hold more than its room, and says so.
        if (sumOf(y.stock) > storeCap(st, body, y.id, y.sector)) expect([body.sectors[y.sector]!.centre, y.old]).toEqual([true, true]);
      }
    });
    // The orders of the player run on and end.
    const s = new Session(state);
    const made = my(s).col.finals![0]!.made;
    s.run(1440 * 3);
    const left = my(s).col.finals?.[0];
    expect(!left || left.made > made).toBe(true);
    expect(my(s).col.orders.length).toBeLessThan(6);
  });
  it('more than the depots hold is kept at the centre, marked, worked off and never lost', () => {
    // The migration's own layout rule on a stock that no old depot could hold (declared set-up).
    const s = new Session(loadSave(readFileSync('tests/fixtures/save-v22-v3-species.json', 'utf8')).state);
    const { col, st, body } = my(s);
    const all = { ...col.stock, iron: 200_000 };
    setStock(s.state, col, all);
    expect(col.stock).toEqual(all);
    const c = storeOf(col, groundId(body.sectors.find((q) => q.owner === st.id && q.centre)!.index))!;
    expect(c.old).toBe(true);
    expect(sumOf(c.stock)).toBeGreaterThan(storeCap(st, body, c.id, c.sector));
    expect(validateState(s.state)).toEqual([]);
    const a = audit(() => [col]);
    s.run(1440 * 3);
    for (const [is, was] of a.check()) expect(is).toEqual(was);
    expect(col.lost).toBeUndefined();
  });
  it('save and load at every step of a load give the same future', () => {
    const s = world({ startPopulation: 200_000, seed: 'l1-steps' });
    const { st, body } = my(s);
    for (const q of body.sectors) if (q.owner === st.id) s.submit({ issuer: st.id, cmd: { type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 } });
    const seen = new Set<string>();
    for (let h = 0; h < 24 * 12; h++) {
      s.run(60);
      const steps = new Set((my(s).col.loads ?? []).map((l) => l.step));
      const fresh = [...steps].filter((x) => !seen.has(x));
      if (!fresh.length) continue;
      fresh.forEach((x) => seen.add(x));
      const again = loadSave(createSave(s.state, s.log));
      expect(again.state).toEqual(s.state);
      const b = new Session(again.state, again.log);
      const a = new Session(structuredClone(s.state), s.log);
      a.run(60 * 40);
      // Another pace, the same world.
      for (let i = 0; i < 40 * 4; i++) b.run(15);
      expect(hashState(b.state)).toBe(hashState(a.state));
    }
    for (const x of ['ready', 'way', 'back']) expect([...seen], x).toContain(x);
  });
  it('refuses a ledger that does not add up', () => {
    const bad = (f: (col: Colony, st: PoliticalState) => void): string => {
      const s = world();
      s.run(1440 * 2 + 60);
      const { col, st } = my(s);
      f(col, st);
      return validateState(s.state).join('; ');
    };
    expect(bad(() => undefined)).toBe('');
    expect(bad((c) => void ((c.stock as MaterialMap).iron = 1))).toContain('stock');
    expect(bad((c) => void c.stores.push({ ...c.stores[0]! }))).not.toBe('');
    expect(bad((c) => void (c.stores[0]!.stock.iron = -5))).not.toBe('');
    expect(bad((c) => void (c.loads = [{ id: 1e6, step: 'way', a: 0, b: 1, from: 0, for: 'site', prio: 2, born: 0, stock: { iron: 3 } }]))).not.toBe('');
    expect(bad((c) => void (c.lost = { theft: { iron: 1 } } as never))).not.toBe('');
  });
});
