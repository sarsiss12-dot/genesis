/** UZAY-ARAÇ-1.1 B (YERSEC-01): the reach of a mine as its owner knows it — planned (ghost) and standing ("Faaliyet"). */
import { describe, expect, it } from 'vitest';
import { drawMine, itemText, minesOf, plannedOf, type MineStats } from '../src/app/mineOverlay';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { assay, assayDeep, planHour } from '../src/sim/economy';
import { colonyFlows, colonyOf } from '../src/sim/life';
import { macroSlots, newComplex, newModule, project } from '../src/sim/macro';
import { MINE_STATE_LABEL, mineItemKind, plannedMine, standingMines, stateOf, type MineView } from '../src/sim/minePreview';
import { MANUAL_STOCK, mineOptions, NEIGHBOUR_YIELD } from '../src/sim/mining';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Resource } from '../src/sim/types';
import { buildVeins, VEIN_DEBIT_PER_SECTOR } from '../src/sim/veins';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { setOne } from './stock';

type Ground = Partial<Record<Resource, number>>;
/** A species world whose deposits are the test's own (declared): offsets from the only mine of the player. */
function world(put: Record<number, Ground>, known: number[] = [0], deep: Record<number, Ground> = {}) {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k2-mine', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
  for (let k = 0; k < 61; k++) s.tick();
  const st = s.state.states[0]!;
  const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
  const col = colonyOf(st, body.id)!;
  const n = body.sectors.length;
  const at = (k: number) => body.sectors[(sec.index + k + n) % n]!;
  const own = (i: number) => body.sectors[(i + n) % n]!.owner === st.id;
  const sec = body.sectors.find((q) => q.owner === st.id && q.buildings.mine && own(q.index - 1) && own(q.index + 1))!;
  for (const q of body.sectors) {
    q.surface = {};
    q.underground = {};
    if (q.owner !== st.id || q === sec) continue;
    delete q.buildings.mine;
    for (const c of q.macro ?? []) c.modules = c.modules.filter((m) => m.type !== 'mine');
  }
  for (const [k, m] of Object.entries(put)) at(Number(k)).surface = { ...m };
  for (const [k, m] of Object.entries(deep)) at(Number(k)).underground = { ...m };
  buildVeins(s.state, body);
  st.assayed![String(body.id)] = [];
  for (const k of known) assay(st, body.id, at(k).index);
  const cx = sec.macro!.find((c) => c.modules.some((m) => m.type === 'mine'))!;
  const ask = (units = 2, layer: 'surface' | 'underground' = 'surface') => plannedMine(s.state, st, { bodyId: body.id, sector: sec.index, layer, complex: null, units, rate: 1000 })!;
  const mine = () => standingMines(s.state, st, body.id).find((v) => v.sector === sec.index && v.complex === cx.id)!;
  // The plan of the hour is asked anew: the last whole hour belongs to the ground before the test changed it.
  const fresh = () => {
    s.state.tick += 121;
    return mine();
  };
  return { s, st, body, col, sec, cx, at, ask, mine, fresh, n };
}
const of = (v: MineView, res: Resource | null) => v.items.find((x) => x.res === res)!;

describe('YERSEC-01 what a planned mine could reach', () => {
  it('shows the three tiles, the deposits next door at their own yield, and names no target yet', () => {
    const w = world({ 0: { iron: 9000 }, 1: { copper: 7000 }, [-1]: { silicate: 5000 } }, [0, 1, -1]);
    const v = w.ask();
    expect(v.tiles.map((t) => [t.sector, t.dist, t.closed]).sort()).toEqual([[w.sec.index, 0, null], [w.at(1).index, 1, null], [w.at(-1).index, 1, null]].sort());
    expect(v.items.map((x) => [x.res, x.sector, x.yield, x.why]).sort()).toEqual([['copper', w.at(1).index, NEIGHBOUR_YIELD, null], ['iron', w.sec.index, 1000, null], ['silicate', w.at(-1).index, NEIGHBOUR_YIELD, null]]);
    expect(v).toMatchObject({ active: null, state: 'planned', note: null });
    // The same numbers as the mining rules: options, and the rate of an hour.
    for (const o of mineOptions(w.s.state, w.st, w.body, w.sec.index, 'surface')) expect(of(v, o.res)).toMatchObject({ tonnes: o.tonnes, exact: o.exact, yield: o.yield });
    expect(of(v, 'iron').full).toBeGreaterThan(0);
    expect(of(v, 'iron').now!).toBeLessThanOrEqual(of(v, 'iron').full!);
    expect(of(v, 'copper').full!).toBeLessThan(of(v, 'iron').full!);
    expect([of(v, 'iron').kind, of(v, 'silicate').kind, mineItemKind(null)]).toEqual(['element', 'compound', 'unknown']);
  });
  it('the rate said for a mine is the rate it digs with', () => {
    const w = world({ 0: { titanium: 90_000 } });
    setOne(w.s.state, w.col, 'titanium', 0);
    const v = w.fresh();
    const dug = planHour(w.s.state, w.st, w.col, colonyFlows(w.s.state, w.st, w.col), w.s.state.tick, false).mines.find((m) => m.complex === w.cx.id)!;
    expect(dug.amount).toBeGreaterThan(0);
    expect(v.active).toMatchObject({ res: 'titanium', amount: dug.amount });
    expect(of(v, 'titanium').now).toBe(dug.amount);
  });
  it('an unknown tile, a signal and a foreign tile are told as such: no name, no amount', () => {
    const w = world({ 0: { iron: 9000 }, 1: { titanium: 8000 }, [-1]: { gold: 8000 } }, [0]);
    w.at(-1).owner = w.s.state.states[1]!.id;
    const v = w.ask();
    expect(v.tiles.find((t) => t.sector === w.at(1).index)!.closed).toMatch(/analiz edilmedi/);
    expect(v.tiles.find((t) => t.sector === w.at(-1).index)!.closed).toMatch(/sizin değil/);
    expect(v.items.filter((x) => x.res).map((x) => x.res)).toEqual(['iron']);
    for (const x of v.items.filter((q) => q.res === null)) expect(x).toMatchObject({ kind: 'unknown', symbol: '?', tonnes: null, now: null, full: null });
    // The truth below unknown ground changes nothing of what is shown but the strength of a signal seen from above.
    const text = JSON.stringify(v);
    expect(text).not.toMatch(/titanium|gold|Titanyum|Altın|8000/);
    assay(w.st, w.body.id, w.at(1).index);
    expect(of(w.ask(), 'titanium')).toMatchObject({ tonnes: expect.any(Number), why: null });
  });
  it('the wrong layer is told with the mine it needs', () => {
    const w = world({ 0: { iron: 9000 } }, [0], { 0: { titanium: 6000 } });
    expect(w.ask().items.some((x) => x.res === 'titanium')).toBe(false);
    assayDeep(w.st, w.body.id, w.sec.index);
    expect(of(w.ask(), 'titanium').why).toMatch(/yeraltı madeni gerekir/);
    const deep = w.ask(1, 'underground');
    expect(of(deep, 'titanium').why).toBeNull();
    expect(of(deep, 'iron').why).toMatch(/yüzey madeni gerekir/);
  });
  it('nothing in reach: the plan says so', () => {
    const v = world({}).ask();
    expect(v.items).toEqual([]);
    expect(v.note).toMatch(/bilinen yatak yok/);
  });
  it('a vein others work on has its quota told; what it gives nobody more is not promised', () => {
    const w = world({ 0: { titanium: 90_000 }, 1: { titanium: 90_000 } }, [0, 1]);
    setOne(w.s.state, w.col, 'titanium', 0);
    w.cx.modules.find((m) => m.type === 'mine')!.units = 400;
    project(w.sec);
    w.s.state.tick += 121;
    const it = of(w.ask(), 'titanium');
    expect(it.shared).toMatchObject({ quota: expect.any(Number) });
    expect(it.shared!.quota % VEIN_DEBIT_PER_SECTOR).toBe(0);
    expect(it.shared!.used).toBeGreaterThan(0);
    expect(it.full!).toBeLessThanOrEqual(it.shared!.quota - it.shared!.used);
    expect(itemText(it)).toMatch(/ortak damar: saatte/);
  });
  it('asking spends nothing, orders nothing and learns nothing', () => {
    const w = world({ 0: { iron: 9000 }, 1: { titanium: 8000 } });
    const before = hashState(w.s.state);
    w.ask();
    w.mine();
    minesOf(w.s.state, w.st.id, w.body.id);
    plannedOf(w.s.state, w.st, { bodyId: w.body.id, sector: w.sec.index, modules: [{ type: 'mine', units: 2 }] });
    expect(plannedOf(w.s.state, w.st, { bodyId: w.body.id, sector: w.sec.index, modules: [{ type: 'farm', units: 2 }] })).toBeNull();
    expect(hashState(w.s.state)).toBe(before);
  });
});

describe('YERSEC-01 what a standing mine does', () => {
  it('many candidates, one target; the chosen one is the ringed one', () => {
    const w = world({ 0: { iron: 9000, titanium: 9000 }, 1: { copper: 9000 } }, [0, 1]);
    w.cx.target = { res: 'copper' };
    setOne(w.s.state, w.col, 'copper', 0);
    const v = w.fresh();
    expect(v.items.filter((x) => !x.why)).toHaveLength(3);
    expect(v.active).toMatchObject({ res: 'copper', from: w.at(1).index, chosen: true });
    expect(v.state).toBe('working');
  });
  it('a full stock, no workers, no power and an empty deposit each have their own state', () => {
    const w = world({ 0: { titanium: 9000 } });
    w.cx.target = { res: 'titanium' };
    setOne(w.s.state, w.col, 'titanium', MANUAL_STOCK);
    expect(w.fresh()).toMatchObject({ state: 'full', active: null });
    setOne(w.s.state, w.col, 'titanium', 0);
    w.sec.surface = {};
    buildVeins(w.s.state, w.body);
    expect(w.fresh()).toMatchObject({ state: 'empty', active: null });
    expect(stateOf({ amount: 0, reason: 'enerji yok' })).toBe('power');
    expect(stateOf({ amount: 0, reason: 'işçi yok' })).toBe('crew');
    expect(new Set(Object.values(MINE_STATE_LABEL)).size).toBe(7);
  });
  it('another player gets none of it, and the host says no more than the owner knows', () => {
    const w = world({ 0: { iron: 9000 }, 1: { titanium: 8000 } });
    const rival = w.s.state.states[1]!;
    expect(minesOf(w.s.state, rival.id, w.body.id).some((v) => v.sector === w.sec.index)).toBe(false);
    const seen = projectState(w.s.state, w.st.id);
    const text = JSON.stringify(seen.bodies.find((b) => b.id === w.body.id)!.sectors[w.at(1).index]);
    expect(text).not.toMatch(/8000/);
    // What the rival is sent of these tiles has no mine target and no deposit.
    const foreign = projectState(w.s.state, rival.id);
    expect(JSON.stringify(foreign.bodies.find((b) => b.id === w.body.id)!.sectors[w.sec.index])).not.toMatch(/9000|"target"/);
  });
  it('is the same after saving and loading', () => {
    const w = world({ 0: { iron: 9000 }, 1: { copper: 7000 } }, [0, 1]);
    for (let k = 0; k < 60; k++) w.s.tick();
    const back = loadSave(createSave(w.s.state, [])).state;
    // The figures of the last hour are not saved: both tell the same from the next whole hour on.
    const twin = new Session(back);
    for (let k = 0; k < 60; k++) {
      w.s.tick();
      twin.tick();
    }
    expect(standingMines(back, back.states[0]!, w.body.id)).toEqual(standingMines(w.s.state, w.st, w.body.id));
  });
});

describe('YERSEC-01 on the map', () => {
  /** Counts what is drawn. */
  const pen = () => {
    const calls: string[] = [];
    const ctx = new Proxy({ canvas: { clientWidth: 863, width: 863 } } as Record<string, unknown>, {
      get: (t, k: string) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 8 }) : (...a: unknown[]) => void calls.push(k === 'fillText' ? `text:${String(a[0])}` : k)),
      set: (t, k: string, v) => ((t[k] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    return { ctx, calls };
  };
  const draw = (v: MineView, w: ReturnType<typeof world>, r: number, full = true) => {
    const { ctx, calls } = pen();
    const stats: MineStats = { tiles: 0, marks: 0, active: 0 };
    const boxes = drawMine(ctx, v, { x: 0, y: 0, r, rotation: 0, body: w.body, ground: () => 1, hidden: () => false }, full, stats);
    return { stats, calls, boxes };
  };
  it('a planned mine draws its tiles and candidates and no target; a working one draws one', () => {
    const w = world({ 0: { iron: 9000 }, 1: { copper: 7000 } }, [0, 1]);
    const v = w.ask();
    expect(draw(v, w, 3000).stats).toEqual({ tiles: 3, marks: v.items.length, active: 0 });
    const m = w.fresh();
    expect(m.active).not.toBeNull();
    expect(draw(m, w, 3000).stats).toMatchObject({ tiles: 3, active: 1 });
    // Not the chosen tile: only what is open and what it digs. Far away: nothing at all.
    expect(draw(m, w, 3000, false).stats).toEqual({ tiles: 2, marks: 1, active: 1 });
    expect(draw(m, w, 40).stats).toEqual({ tiles: 0, marks: 0, active: 0 });
  });
  it('a second complex on the tile keeps its own target', () => {
    const w = world({ 0: { iron: 9000, titanium: 9000 } });
    const k = macroSlots(w.body, w.sec).findIndex((q, i) => q.usable && !(w.sec.macro ?? []).some((c) => i >= c.slot && i < c.slot + c.width));
    if (k < 0) w.sec.macro = [w.cx];
    const c = newComplex(w.s.state, w.body, w.sec, 'mine', [k >= 0 ? k : [0, 1, 2].find((i) => i < w.cx.slot || i >= w.cx.slot + w.cx.width)!, 1], true);
    c.modules.push(newModule(w.body, w.sec, w.s.state.nextId++, 'mine', 's', 1));
    project(w.sec);
    w.cx.target = { res: 'iron' };
    c.target = { res: 'titanium' };
    for (const r of ['iron', 'titanium'] as const) setOne(w.s.state, w.col, r, 0);
    w.s.state.tick += 121;
    expect(standingMines(w.s.state, w.st, w.body.id).filter((v) => v.sector === w.sec.index).map((v) => v.active?.res).sort()).toEqual(['iron', 'titanium']);
  });
});
