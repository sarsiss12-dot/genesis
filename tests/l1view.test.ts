/** LOJİSTİK-1 stage C: what the player is told and shown, what others are not, and that a command counts once (DEC-0109, DEC-0110). */
import { describe, expect, it } from 'vitest';
import { Camera } from '../src/app/camera';
import { CARGO_MAX, layoutSymbols } from '../src/app/mapSymbols';
import { buildOverlay, LANES_MAX, NO_OVERLAYS } from '../src/app/overlays';
import { layoutSystem } from '../src/app/scale';
import { Client } from '../src/net/client';
import { Host } from '../src/net/host';
import { PROTOCOL_VERSION } from '../src/net/protocol';
import { LoopbackNetwork } from '../src/net/transport';
import { projectState } from '../src/net/view';
import { strainHour } from '../src/sim/carriers';
import { newLoad } from '../src/sim/haul';
import { haulTotals, haulTroubles, lanes, loadAngle, peopleOn, placeAt, places } from '../src/sim/haulView';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { draw, groundId, lies, openStore, put, sumOf } from '../src/sim/stores';
import type { Body, Colony, Material, PoliticalState } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const world = (o = {}): Session => Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'l1v', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000, ...o });
interface Mine { s: Session; st: PoliticalState; col: Colony; body: Body }
const my = (s: Session, i = 0): Mine => {
  const st = s.state.states[i]!;
  const col = st.life!.colonies[0]!;
  return { s, st, col, body: s.state.bodies.find((b) => b.id === col.bodyId)! };
};
const own = (w: Mine): number[] => w.body.sectors.filter((q) => q.owner === w.st.id).map((q) => q.index);
/** So much of a class set aside at one tile for another (declared set-up). */
const load = (w: Mine, a: number, b: number, m: Material, t: number, more = {}) => {
  const s = openStore(w.col, groundId(a), a);
  put(w.col, s, m, t);
  const lot = { stock: {} };
  draw(w.col, s, m, t, lot);
  return newLoad(w.s.state, w.col, s, b, lot, { for: 'manual', prio: 1, ...more });
};
const why = (w: Mine) => haulTroubles(w.s.state, w.st, w.col, peopleOn(w.body, w.st.id));

describe('LOJİSTİK-1 C: what the player is told', () => {
  it('the total is a figure of what lies, waits and travels; it is the derived stock plus what is under way, in every hour', () => {
    const w = my(world());
    for (let h = 0; h < 72; h++) {
      w.s.run(60);
      const t = haulTotals(w.st, w.body, w.col, peopleOn(w.body, w.st.id));
      const all = [...w.col.stores, ...(w.col.loads ?? [])].reduce((a, x) => a + sumOf(x.stock), 0);
      expect(t.total).toBe(all);
      expect(places(w.st, w.body, w.col).reduce((a, p) => a + p.used, 0)).toBeLessThanOrEqual(t.lying);
      for (const p of places(w.st, w.body, w.col)) for (const [m, v] of Object.entries(p.mats)) expect(v).toBe(lies(w.col, p.sector, m as Material));
    }
    expect(placeAt(w.st, w.body, w.col, -1)).toBeNull();
  });
  it('loads of one way and purpose are one line; the filters part them; an arrival is only named for what is moving', () => {
    const w = my(world());
    const [a, b, c] = own(w) as [number, number, number];
    delete w.col.loads;
    load(w, a, b, 'iron', 20);
    load(w, a, b, 'copper', 5);
    load(w, b, c, 'iron', 7, { order: 99 });
    const go = load(w, a, c, 'iron', 9);
    Object.assign(go, { step: 'way', leave: 0, at: 300, teams: 1 });
    const list = lanes(w.s.state, w.col);
    expect(list.map((x) => [x.a, x.b, x.t, x.loads, x.eta])).toEqual([[a, c, 9, 1, 5], [a, b, 25, 2, null], [b, c, 7, 1, null]]);
    expect(lanes(w.s.state, w.col, 'move').map((x) => x.t)).toEqual([9]);
    expect(lanes(w.s.state, w.col, 'wait').map((x) => x.t)).toEqual([25, 7]);
    expect(lanes(w.s.state, w.col, 'order').map((x) => x.t)).toEqual([7]);
    // What is paid for cannot be called back from here.
    expect(list.find((x) => x.b === c && x.a === b)!.free).toEqual([]);
  });
  it('every obstacle has its own name and, where there is one, its way out; without any nothing is claimed', () => {
    const w = my(world());
    w.s.run(60);
    expect(why(w).filter((t) => t.id !== 'source')).toEqual([]);
    const [a, b] = own(w) as [number, number];
    // Carriers that do not keep up.
    load(w, a, b, 'iron', 400);
    w.col.strain = 20;
    const slow = why(w).find((t) => t.id === 'carrier')!;
    expect(slow.text).toMatch(/taşıyıcı yetişmiyor: \d+ t/);
    // Counted back when they do keep up.
    w.col.loads = [];
    for (let i = 0; i < 20; i++) strainHour(w.s.state, w.col, 5, 0);
    expect(w.col.strain).toBeUndefined();
    // A depot that is full, with the building that helps.
    for (const p of places(w.st, w.body, w.col)) if (p.depot) put(w.col, w.col.stores.find((s) => s.sector === p.sector)!, 'silicate', 40_000);
    const full = why(w).find((t) => t.id === 'full')!;
    expect(full.text).toMatch(/depo dolu: s\d+ \d+\/\d+ t/);
    expect(full.act).toMatchObject({ kind: 'build', building: 'storage' });
    // Nothing of a class anywhere; kept by the player; left to the player's hand.
    const x = my(world());
    x.s.run(60 * 6);
    const plant = x.col.stores.find((s) => s.want && Object.keys(s.want).length)!;
    const m = Object.keys(plant.want!)[0] as Material;
    x.col.loads = [];
    for (const s of x.col.stores) if (s.stock[m]) draw(x.col, s, m, s.stock[m], { stock: {} });
    expect(why(x).find((t) => t.id === 'source')!.text).toContain('kolonide hiç yok');
    const far = own(x).find((i) => i !== plant.sector)!;
    const at = openStore(x.col, groundId(far), far);
    put(x.col, at, m, 50);
    at.keep = true;
    expect(why(x).find((t) => t.id === 'kept')!.act).toEqual({ kind: 'free', sector: far });
    delete at.keep;
    x.col.haul = { mode: 'manual' };
    expect(why(x).find((t) => t.id === 'manual')!.act).toEqual({ kind: 'auto' });
  });
  it('reading it changes nothing', () => {
    const w = my(world());
    w.s.run(60 * 30);
    const h = hashState(w.s.state);
    haulTotals(w.st, w.body, w.col, 1);
    places(w.st, w.body, w.col);
    lanes(w.s.state, w.col);
    w.col.strain = 20;
    why(w);
    delete w.col.strain;
    expect(hashState(w.s.state)).toBe(h);
  });
});

describe('LOJİSTİK-1 C: the map', () => {
  const marks = (w: Mine, viewer: number | null) => {
    const layout = layoutSystem(w.s.state, w.s.state.tick);
    const cam = new Camera(900, 600);
    const v = layout.get(w.body.id)!;
    cam.zoom = 200 / v.r;
    const p = cam.worldToScreen(v);
    cam.pan(450 - p.x, 300 - p.y);
    return layoutSymbols({ state: w.s.state, cam, layout, viewer, layer: 'surface', selectedUnit: null, visible: () => false, nearPx: () => Infinity, workerArcPx: 0, rects: [], width: 900, height: 600 }).marks.filter((m) => m.role === 'cargo');
  };
  it('a load of the teams is on its way at its real place, from one tile to the other, the way its hours say', () => {
    const w = my(world());
    const n = w.body.sectors.length;
    const l = { a: 2, b: 5, leave: 0, at: 60 * 5 };
    const seen = [0, 60, 150, 300].map((tick) => loadAngle({ ...w.s.state, tick }, w.body, l) * n);
    expect(seen[0]).toBeCloseTo(2.5);
    expect(seen[2]).toBeCloseTo(4);
    expect(seen[3]).toBeCloseTo(5.5);
    expect(seen).toEqual([...seen].sort((p, q) => p - q));
    // Over the seam, and the long way round when that is the road.
    expect(loadAngle({ ...w.s.state, tick: 150 }, w.body, { a: 0, b: n - 3, leave: 0, at: 300 }) * n).toBeCloseTo(n - 1);
    const long = loadAngle({ ...w.s.state, tick: 60 }, w.body, { a: 0, b: n - 3, leave: 0, at: 60 * 90 }) * n;
    expect(long).toBeGreaterThan(0.5);
    expect(long).toBeLessThan(3);
  });
  it('shows them in bulk to their owner alone, and the ways as a few lines', () => {
    const w = my(world());
    const n = w.body.sectors.length;
    w.col.loads = [];
    for (let i = 0; i < 40; i++) Object.assign(load(w, i % n, (i * 7 + 3) % n, 'iron', 5), { step: 'way', leave: 0, at: 600, teams: 1 });
    w.s.state.tick = 200;
    const mine = marks(w, w.st.id);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThanOrEqual(CARGO_MAX);
    expect(marks(w, w.s.state.states[1]!.id)).toEqual([]);
    expect(marks(w, null)).toEqual([]);
    const o = buildOverlay(w.s.state, w.st.id, w.body.id, { ...NO_OVERLAYS, haul: true });
    expect(o.lanes!.length).toBeLessThanOrEqual(LANES_MAX);
    expect(o.lanes!.length).toBeGreaterThan(0);
    expect(buildOverlay(w.s.state, w.st.id, w.body.id, NO_OVERLAYS).lanes).toBeUndefined();
    expect(buildOverlay(w.s.state, w.s.state.states[1]!.id, w.body.id, { ...NO_OVERLAYS, haul: true }).lanes ?? []).toEqual([]);
  });
});

describe('LOJİSTİK-1 C: several players', () => {
  it('a rival sees neither stores nor loads nor wishes, and of a carrier only what it looks like', () => {
    const s = world({ seed: 'l1mp', startPopulation: 3000 });
    for (const st of s.state.states) s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    const w = my(s);
    let laden = 0;
    for (let h = 0; h < 24 * 30 && laden < 5; h++) {
      s.run(60);
      const u = s.state.units.find((x) => x.owner === w.st.id && x.vehicle?.haulT);
      if (!u) continue;
      laden++;
      w.col.haul = { mode: 'semi', first: 'site' };
      u.vehicle!.run = { a: 1, b: 2 };
      const seen = projectState(s.state, s.state.states[1]!.id);
      const them = seen.states.find((x) => x.id === w.st.id)!;
      expect([them.life, them.stock]).toEqual([null, null]);
      const v = seen.units.find((x) => x.id === u.id)?.vehicle;
      if (v) expect(Object.keys(v)).toEqual(['look']);
      // Everything the rival is sent but what is the rival's own.
      const text = JSON.stringify([seen.bodies, seen.units.filter((x) => x.owner === w.st.id), them]);
      expect(text).not.toMatch(/"(stores|loads|strain|haulT|haulAt|hauled|lock|run|keep)":/);
      // The own view has it all.
      const me = projectState(s.state, w.st.id);
      expect(me.states.find((x) => x.id === w.st.id)!.life!.colonies[0]!.loads).toEqual(w.col.loads);
      delete w.col.haul;
      delete u.vehicle!.run;
    }
    expect(laden, 'a laden carrier was looked at').toBeGreaterThan(0);
  });
  it('a command that arrives twice is carried out once and answered twice; another protocol is told so', () => {
    const net = new LoopbackNetwork(0, 0, 'l1');
    const s = world();
    const w = my(s);
    const host = new Host(s, net, { adminStateId: w.st.id, snapshotEvery: 60 });
    const c = new Client('A', net);
    c.join(w.st.id);
    net.advance(100);
    const [a, b] = own(w) as [number, number];
    put(w.col, openStore(w.col, groundId(a), a), 'iridium', 40);
    const cmd = { type: 'haul', op: 'send', bodyId: w.body.id, a, b, m: 'iridium', t: 10 } as const;
    const seq = c.command(cmd);
    const raw = JSON.stringify({ t: 'command', clientSeq: seq, cmd });
    for (let i = 0; i < 3; i++) net.send('A', host.address, raw);
    net.advance(100);
    host.tick();
    const sent = () => (w.col.loads ?? []).filter((l) => l.stock.iridium).length;
    expect(sent()).toBe(1);
    expect(c.acks.has(seq)).toBe(true);
    // Hours later it still counts once; the same words under a new number are a new order.
    for (let i = 0; i < 30; i++) host.tick();
    net.send('A', host.address, raw);
    net.advance(100);
    host.tick();
    expect(s.log.filter((l) => (l.env.cmd as { type: string }).type === 'haul')).toHaveLength(1);
    c.command(cmd);
    net.advance(100);
    host.tick();
    expect(s.log.filter((l) => (l.env.cmd as { type: string }).type === 'haul')).toHaveLength(2);
    // Not ours to order: the host asks whose tile it is, whatever the client says.
    const n0 = c.rejects.length;
    const free = w.body.sectors.find((q) => q.owner !== w.st.id)!.index;
    c.command({ ...cmd, b: free });
    net.advance(100);
    expect(c.rejects.length).toBe(n0 + 1);
    expect(PROTOCOL_VERSION).toBe(20);
    const old = new Client('B', net);
    old.join(s.state.states[1]!.id, PROTOCOL_VERSION - 1);
    net.advance(100);
    expect(host.bindingOf('B')).toBeUndefined();
  });
});
