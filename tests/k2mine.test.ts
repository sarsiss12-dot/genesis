/** KOMPLEKS-2 K2-3: mine targets, reach, shared ground ledger, conservation, authority, saves and projection. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { hashState, Session } from '../src/sim/session';
import { assay, assayDeep, buildPreview, layerAssayed, minableFor, planHour, type MinePlan } from '../src/sim/economy';
import { digsOf, MANUAL_STOCK, mineOptions, NEIGHBOUR_YIELD, planMines, targetBlock, type DigLedger } from '../src/sim/mining';
import { FORM } from '../src/sim/landform';
import { blockedReason, designOf } from '../src/sim/speciesRules';
import { colonyFlows, colonyOf } from '../src/sim/life';
import { buildVeins, VEIN_DEBIT_PER_SECTOR, veinOf } from '../src/sim/veins';
import { macroSlots, newComplex, newModule, project } from '../src/sim/macro';
import { validateCommand } from '../src/sim/commands';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { RESOURCES, type Resource, type Sector } from '../src/sim/types';
import type { Rooms } from '../src/sim/stores';
import { setOne, setStock } from './stock';

/** Species world, its first mine tile, all deposits of the body replaced by the test's own. */
const setup = (put: (at: number, n: number) => Record<number, Partial<Record<Resource, number>>>) => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k2-mine', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
  for (let k = 0; k < 61; k++) s.tick();
  const st = s.state.states[0]!;
  const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
  const col = colonyOf(st, body.id)!;
  const n = body.sectors.length;
  const own = (i: number) => body.sectors[(i + n) % n]!.owner === st.id;
  const sec = body.sectors.find((q) => q.owner === st.id && q.buildings.mine && own(q.index - 1) && own(q.index + 1))!;
  for (const q of body.sectors) q.surface = {};
  for (const [i, m] of Object.entries(put(sec.index, n))) body.sectors[(Number(i) + n) % n]!.surface = { ...m };
  buildVeins(s.state, body);
  for (const q of body.sectors) if (q.owner === st.id && q.index !== sec.index) delete q.buildings.mine;
  for (const q of body.sectors) if (q.owner === st.id && q.index !== sec.index) for (const c of q.macro ?? []) c.modules = c.modules.filter((m) => m.type !== 'mine');
  setStock(s.state, col, { silicate: 200, steel: 200, wire: 100 });
  const cx = sec.macro!.find((c) => c.modules.some((m) => m.type === 'mine'))!;
  const plan = () => planHour(s.state, st, col, colonyFlows(s.state, st, col), s.state.tick, false).mines.filter((m) => m.sector === sec.index);
  return { s, st, body, col, n, sec, cx, plan };
};
const secondMine = (w: ReturnType<typeof setup>) => {
  const { s, body, sec } = w;
  const slot = macroSlots(body, sec).findIndex((q, k) => q.usable && !(sec.macro ?? []).some((c) => k >= c.slot && k < c.slot + c.width));
  const at = slot >= 0 ? slot : 2;
  if (slot < 0) sec.macro = sec.macro!.filter((c) => c.id === w.cx.id);
  const free = slot >= 0 ? at : [0, 1, 2].find((k) => !(k >= w.cx.slot && k < w.cx.slot + w.cx.width))!;
  const c = newComplex(s.state, body, sec, 'mine', [free, 1], true);
  c.modules.push(newModule(body, sec, s.state.nextId++, 'mine', 's', 1));
  project(sec);
  return c;
};
const of = (p: MinePlan[], id: number) => p.find((m) => m.complex === id)!;

describe('K2-3 mine targets', () => {
  it('two complexes on one tile work on two chosen resources; automatic is the default', () => {
    const w = setup((i) => ({ [i]: { iron: 9000, titanium: 9000, copper: 9000 } }));
    const c2 = secondMine(w);
    expect(w.plan().map((m) => m.complex).sort()).toEqual([w.cx.id, c2.id].sort());
    w.cx.target = { res: 'titanium' };
    c2.target = { res: 'copper' };
    const p = w.plan();
    expect(of(p, w.cx.id)).toMatchObject({ res: 'titanium', reason: null });
    expect(of(p, c2.id)).toMatchObject({ res: 'copper', reason: null });
    expect(of(p, w.cx.id).amount).toBeGreaterThan(0);
  });

  it('a chosen target stops at its upper stock and when it runs out; it moves on only when allowed', () => {
    const w = setup((i) => ({ [i]: { iron: 9000, titanium: 30 } }));
    w.cx.target = { res: 'titanium' };
    expect(of(w.plan(), w.cx.id).res).toBe('titanium');
    setOne(w.s.state, w.col, 'titanium', MANUAL_STOCK);
    expect(of(w.plan(), w.cx.id)).toMatchObject({ res: null, amount: 0, reason: expect.stringMatching(/üst stok doldu: Titanyum/) });
    setOne(w.s.state, w.col, 'titanium', 0);
    delete w.sec.surface.titanium;
    expect(of(w.plan(), w.cx.id)).toMatchObject({ res: null, amount: 0, reason: expect.stringMatching(/hedef tükendi: Titanyum/) });
    w.cx.target = { res: 'titanium', fallback: true };
    expect(of(w.plan(), w.cx.id)).toMatchObject({ res: 'iron', fallback: true, reason: expect.stringMatching(/hedef tükendi/) });
  });

  it('automatic follows the larger shortage and the yield', () => {
    const w = setup((i, n) => ({ [i]: { iron: 9000 }, [(i + 1) % n]: { copper: 9000 } }));
    assay(w.st, w.body.id, (w.sec.index + 1) % w.n);
    expect(of(w.plan(), w.cx.id)).toMatchObject({ res: 'iron' });
    setOne(w.s.state, w.col, 'iron', 1400);
    expect(of(w.plan(), w.cx.id)).toMatchObject({ res: 'copper', from: (w.sec.index + 1) % w.n });
  });
});

describe('K2-3 reach and authority', () => {
  it('a deposit on the mountain next door is worked from the own tile at a lower yield; nothing stands on the slope', () => {
    const w = setup((i, n) => ({ [(i + 1) % n]: { titanium: 5000 } }));
    const side: Sector = w.body.sectors[(w.sec.index + 1) % w.n]!;
    w.st.assayed![String(w.body.id)] = w.st.assayed![String(w.body.id)]!.filter((x) => x !== side.index);
    // Unanalysed: no source, no option, and the order answers without naming anything.
    expect(digsOf(w.s.state, w.st, w.body, w.sec.index, 'surface')).toEqual([]);
    expect(targetBlock(w.s.state, w.st.id, w.body.id, w.sec.index, w.cx.id, 'titanium')).toMatch(/erişilebilir analizli yatak yok/);
    assay(w.st, w.body.id, side.index);
    const o = mineOptions(w.s.state, w.st, w.body, w.sec.index, 'surface');
    expect(o).toEqual([expect.objectContaining({ res: 'titanium', dist: 1, yield: NEIGHBOUR_YIELD, lock: null })]);
    setOne(w.s.state, w.col, 'titanium', 0);
    const p = of(w.plan(), w.cx.id);
    expect(p).toMatchObject({ res: 'titanium', from: side.index });
    side.surface = {};
    w.sec.surface = { titanium: 5000 };
    buildVeins(w.s.state, w.body);
    const full = of(w.plan(), w.cx.id);
    expect(p.rate).toBe(Math.floor((full.rate! * NEIGHBOUR_YIELD) / 1000));
  });

  it('a real mountain tile: no building on the slope, its vein is worked from the level tile beside it', () => {
    const w = setup(() => ({}));
    const { body, n, st } = w;
    const flat = (i: number) => macroSlots(body, body.sectors[(i + n) % n]!).some((q) => q.usable);
    const d = designOf(w.s.state, st.id);
    const hill = body.sectors.find((q) => q.form === FORM.mountain && q.owner !== w.s.state.states[1]!.id && macroSlots(body, q).every((x) => !x.usable) && blockedReason(d, body, q) === null && [1, -1].some((k) => flat(q.index + k) && !body.sectors[(q.index + k + n) % n]!.macro && blockedReason(d, body, body.sectors[(q.index + k + n) % n]!) === null))!;
    expect(hill).toBeDefined();
    const base = [1, -1].map((k) => body.sectors[(hill.index + k + n) % n]!).find((q) => flat(q.index) && !q.macro && blockedReason(d, body, q) === null)!;
    // Set-up: both tiles are own land, the mountain is analysed, a mine stands on the level tile.
    hill.owner = base.owner = st.id;
    hill.surface = { titanium: 5000 };
    buildVeins(w.s.state, body);
    assay(st, body.id, hill.index);
    expect(buildPreview(w.s.state, st.id, body.id, hill.index, 'mine')).toMatchObject({ ok: false, reason: expect.stringMatching(/yapı yeri yok.*engebeli/) });
    const c = newComplex(w.s.state, body, base, 'mine', [macroSlots(body, base).findIndex((q) => q.usable), 1], true);
    c.modules.push(newModule(body, base, w.s.state.nextId++, 'mine', 's', 1));
    project(base);
    expect(mineOptions(w.s.state, st, body, base.index, 'surface')).toEqual([expect.objectContaining({ res: 'titanium', dist: 1, yield: NEIGHBOUR_YIELD })]);
    expect(targetBlock(w.s.state, st.id, body.id, base.index, c.id, 'titanium')).toBeNull();
  });

  it('foreign, unclaimed, two tiles away or underground ground gives nothing', () => {
    const w = setup((i, n) => ({ [(i + 1) % n]: { gold: 5000 }, [(i + 3) % n]: { titanium: 5000 } }));
    const side = w.body.sectors[(w.sec.index + 1) % w.n]!;
    assay(w.st, w.body.id, side.index);
    assay(w.st, w.body.id, (w.sec.index + 3) % w.n);
    const names = () => digsOf(w.s.state, w.st, w.body, w.sec.index, 'surface').map((d) => d.res);
    expect(names()).toEqual(['gold']);
    side.owner = w.s.state.states[1]!.id;
    expect(names()).toEqual([]);
    side.owner = null;
    expect(names()).toEqual([]);
    side.owner = w.st.id;
    // The underground of the own tile stays closed to the surface mine and, unscanned, to a deep mine too.
    w.sec.underground = { uranium: 8000, titanium: 8000 };
    buildVeins(w.s.state, w.body);
    expect(digsOf(w.s.state, w.st, w.body, w.sec.index, 'surface').map((d) => d.res)).toEqual(['gold']);
    expect(layerAssayed(w.st, w.body.id, w.sec.index, 'underground')).toBe(false);
    w.sec.excavatedSlots = 1;
    w.sec.undergroundBuildings = { mine: 1 };
    const deep = () => w.plan().find((m) => m.layer === 'underground')!;
    expect(deep()).toMatchObject({ res: null, reason: expect.stringMatching(/yeraltı taranmadı/) });
    expect(targetBlock(w.s.state, w.st.id, w.body.id, w.sec.index, null, 'titanium')).toMatch(/erişilebilir analizli yatak yok/);
    assayDeep(w.st, w.body.id, w.sec.index);
    expect(targetBlock(w.s.state, w.st.id, w.body.id, w.sec.index, null, 'titanium')).toBeNull();
    // Strategic ore needs its technology even when seen.
    expect(minableFor(w.st)).not.toContain('uranium');
    expect(targetBlock(w.s.state, w.st.id, w.body.id, w.sec.index, null, 'uranium')).not.toBeNull();
  });
});

/** Every yard has the same free room (what the rule for full depots is about is tested in l1stores). */
const wide = (room: number) => ({ of: () => room, fill: () => undefined }) as unknown as Rooms;
describe('K2-3 one ledger of the ground', () => {
  it('several mines on one vein share its hourly quota; both of two states together stay under it', () => {
    const w = setup((i) => ({ [i]: { titanium: 90000 } }));
    const c2 = secondMine(w);
    w.cx.modules.find((m) => m.type === 'mine')!.units = 40;
    c2.modules[0]!.units = 40;
    project(w.sec);
    const f = colonyFlows(w.s.state, w.st, w.col);
    f.staffing.mining = 1000;
    const grid = planHour(w.s.state, w.st, w.col, f, w.s.state.tick, false).grid;
    for (const c of grid.components) c.satisfaction.mine = 1000;
    const ledger: DigLedger = new Map();
    const run = () => planMines(w.s.state, w.st, w.body, w.col, f, { stock: { }, rooms: wide(1e6), sep: 0, grid, ledger }).filter((m) => m.sector === w.sec.index);
    const p = run();
    expect(p.reduce((a, m) => a + m.amount, 0)).toBe(VEIN_DEBIT_PER_SECTOR);
    expect(p.some((m) => /saatlik verimi/.test(m.reason ?? ''))).toBe(true);
    // Whoever comes second in the same hour finds the quota used (the ledger is the world's, not the colony's).
    expect(run().reduce((a, m) => a + m.amount, 0)).toBe(0);
    expect([...ledger.values()].reduce((a, b) => a + b, 0)).toBe(VEIN_DEBIT_PER_SECTOR);
  });

  it('no power, no workers or a full depot: nothing is dug, nothing is debited, and the card gets that reason', () => {
    const w = setup((i) => ({ [i]: { titanium: 90000 } }));
    const f = colonyFlows(w.s.state, w.st, w.col);
    f.staffing.mining = 1000;
    const grid = planHour(w.s.state, w.st, w.col, f, w.s.state.tick, false).grid;
    for (const c of grid.components) c.satisfaction.mine = 1000;
    const run = (room = 1e6) => {
      const ledger: DigLedger = new Map();
      const m = planMines(w.s.state, w.st, w.body, w.col, f, { stock: {}, rooms: wide(room), sep: 0, grid, ledger }).find((q) => q.complex === w.cx.id)!;
      return { amount: m.amount, reason: m.reason, debit: [...ledger.values()].reduce((a, b) => a + b, 0) };
    };
    expect(run().amount).toBeGreaterThan(0);
    expect(run(0)).toEqual({ amount: 0, reason: 'depo dolu', debit: 0 });
    f.staffing.mining = 0;
    expect(run()).toEqual({ amount: 0, reason: 'işçi yok (maden işi)', debit: 0 });
    f.staffing.mining = 1000;
    for (const c of grid.components) c.satisfaction.mine = 0;
    expect(run()).toMatchObject({ amount: 0, debit: 0, reason: expect.stringMatching(/enerji|şebeke/) });
  });

  it('every tonne in the stock left the ground (finite world), tile by tile, until it is empty; a preview changes nothing', () => {
    const w = setup((i, n) => ({ [i]: { titanium: 60, iron: 40 }, [(i + 1) % n]: { titanium: 50 } }));
    assay(w.st, w.body.id, (w.sec.index + 1) % w.n);
    w.s.state.config.depletion = 'finite';
    const v = veinOf(w.body, 'surface', 'titanium', w.sec.index)!;
    expect(v.sectors).toHaveLength(2);
    w.cx.target = { res: 'titanium', fallback: true };
    const ground = () => w.body.sectors.reduce((a, q) => a + (q.surface.titanium ?? 0) + (q.surface.iron ?? 0), 0);
    const h = hashState(w.s.state);
    w.plan();
    mineOptions(w.s.state, w.st, w.body, w.sec.index, 'surface');
    expect(hashState(w.s.state)).toBe(h);
    const g0 = ground();
    const mined0 = w.col.gross?.mined ?? 0;
    for (let k = 0; k < 60 * 60; k++) {
      w.s.tick();
      if (k % 60 === 0) expect(g0 - ground()).toBe((w.col.gross?.mined ?? 0) - mined0);
    }
    expect(ground()).toBe(0);
    expect(of(w.plan(), w.cx.id)).toMatchObject({ res: null, amount: 0 });
    for (const q of w.body.sectors) for (const r of RESOURCES) expect(q.surface[r] ?? 0).toBeGreaterThanOrEqual(0);
  });
});

describe('K2-3 command, saves, projection', () => {
  it('sets, saves, replays and hides the target', () => {
    const w = setup((i) => ({ [i]: { iron: 9000, titanium: 9000 } }));
    const cmd = (res: Resource | null, issuer = w.st.id) => ({ issuer, cmd: { type: 'complex' as const, op: 'target' as const, bodyId: w.body.id, sector: w.sec.index, complex: w.cx.id, res, fallback: true } });
    expect(validateCommand(w.s.state, cmd('gold')).ok).toBe(false);
    expect(validateCommand(w.s.state, cmd('iron', w.s.state.states[1]!.id)).ok).toBe(false);
    w.s.submit(cmd('titanium'));
    w.s.tick();
    expect(w.cx.target).toEqual({ res: 'titanium', fallback: true });
    expect(validateState(w.s.state)).toEqual([]);
    const again = loadSave(createSave(w.s.state, [])).state;
    expect(hashState(again)).toBe(hashState(w.s.state));
    const other = w.s.state.states[1]!;
    (other.known ??= {})[String(w.body.id)] = w.body.sectors.map((q) => q.index);
    expect(JSON.stringify(projectState(w.s.state, other.id))).not.toMatch(/"target":\{"res"/);
    expect(JSON.stringify(projectState(w.s.state, w.st.id))).toMatch(/"target":\{"fallback":true,"res":"titanium"\}|"target":\{"res":"titanium","fallback":true\}/);
    w.s.submit(cmd(null));
    w.s.tick();
    expect(w.cx.target).toBeUndefined();
    (w.cx as { target?: unknown }).target = { res: 'cheese' };
    expect(validateState(w.s.state).join()).toMatch(/bad mining target/);
  });
});
