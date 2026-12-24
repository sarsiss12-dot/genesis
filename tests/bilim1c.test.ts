/** BİLİM-1 stage C: research over the net, twice sent orders, speed and save points, every old save, books of a natural run. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Client } from '../src/net/client';
import { Host } from '../src/net/host';
import { PROTOCOL_VERSION } from '../src/net/protocol';
import { LoopbackNetwork } from '../src/net/transport';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import type { Command } from '../src/sim/commands';
import { planHour } from '../src/sim/economy';
import { finalView, placeFor } from '../src/sim/finals';
import { colonyFlows } from '../src/sim/life';
import { labReport } from '../src/sim/researchPlan';
import { SCIENCE_POOLS, type SciencePoints } from '../src/sim/types';
import { priceOf, TECH, zeroPoints } from '../src/sim/research';
import { hashState, replay, Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { testConfig } from './helpers';

const world = (seed = 'bilim-c', states = 2) => Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50_000, stateCount: states }));
/** The way of a player in the first weeks: aim, precedence, a goal with its prerequisites, teams, a held team, a pause, zones. */
const script = (s: Session): Map<number, Command[]> => {
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const own = body.sectors.filter((q) => q.owner === st.id);
  return new Map<number, Command[]>([
    [1, own.map((q) => ({ type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 }) as unknown as Command)],
    [3, [{ type: 'research', op: 'focus', focus: 'planet' }, { type: 'research', op: 'chain', tech: 'B_ALLOYS' }, { type: 'research', op: 'start', tech: 'C_OBSERVATION' }]],
    [40, [{ type: 'research', op: 'prio', focus: 'planet' }, { type: 'research', op: 'start', tech: 'A_HUSBANDRY' }, { type: 'research', op: 'lock', tech: 'A_HUSBANDRY' }]],
    [90, [{ type: 'research', op: 'pause', tech: 'A_HUSBANDRY' }, { type: 'research', op: 'queue', tech: 'C_OPTICS' }, { type: 'research', op: 'up', tech: 'C_OPTICS' }]],
    [120, [{ type: 'research', op: 'resume', tech: 'A_HUSBANDRY' }]],
    [260, [{ type: 'fitAll', bodyId: body.id, fit: 'greenhouse' } as Command, { type: 'fitAll', bodyId: body.id, fit: 'drill' } as Command]],
  ]);
};
const DAYS = 14;
/** Runs the script; `step`: ticks at once (what a faster speed does); `cut`: save and load at these hours. */
function play(step: number, cut: number[] = []): Session {
  let s = world();
  const id = s.state.states[0]!.id;
  const say = script(s);
  for (let h = 0; h < DAYS * 24; h++) {
    if (cut.includes(h)) s = new Session(loadSave(createSave(s.state, [])).state, [...s.log]);
    for (const cmd of say.get(h) ?? []) s.submit({ issuer: id, cmd });
    for (let k = 0; k < 60; k += step) s.run(step);
  }
  return s;
}

describe('BİLİM-1 C: the same orders give the same world', () => {
  const plain = play(1);
  it('at every speed', () => {
    const st = plain.state.states[0]!;
    expect(st.research!.done).toEqual(expect.arrayContaining(['B_ALLOYS', 'A_HUSBANDRY', 'C_OPTICS']));
    expect(JSON.stringify(plain.state)).toMatch(/"greenhouse"/);
    for (const step of [5, 60]) expect(play(step).hash(), String(step)).toBe(plain.hash());
  });
  it('saved and loaded in the middle of running teams, equipment orders and a queue', () => {
    expect(play(60, [50, 100, 262, 300]).hash()).toBe(plain.hash());
    expect(validateState(plain.state)).toEqual([]);
  });
  it('replayed from the log', () => {
    expect(hashState(replay(plain.state.config, plain.log, plain.state.tick))).toBe(plain.hash());
  });
  it('the books of the three pools: made and brought = in stock + paid; every technology paid once', () => {
    const rs = plain.state.states[0]!.research!;
    const start = world().state.states[0]!.research!;
    const paid: SciencePoints = zeroPoints();
    for (const id of rs.done) if (!start.done.includes(id)) for (const p of SCIENCE_POOLS) paid[p] += TECH.get(id)!.cost[p] ?? 0;
    for (const x of rs.projects) for (const p of SCIENCE_POOLS) {
      paid[p] += x.paid[p];
      expect(x.paid[p]).toBeLessThanOrEqual(priceOf(x)[p] ?? 0);
    }
    for (const p of SCIENCE_POOLS) expect(rs.pool[p] + paid[p], p).toBe(start.pool[p] + rs.produced[p]);
    expect(new Set(rs.done).size).toBe(rs.done.length);
  });
});

describe('BİLİM-1 C: a laboratory the grid leaves in the dark', () => {
  it('the order says so and proposes a power plant; with it the laboratory works', () => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 't1-a-b', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000 });
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const send = (cmd: object) => s.submit({ issuer: st.id, cmd } as never);
    const f = () => colonyFlows(s.state, st, col);
    const view = () => finalView(s.state, st, col, col.finals!.find((o) => o.material === 'alloy')!, f(), planHour(s.state, st, col, f(), Math.floor(s.state.tick / 60), false));
    for (const [material, count] of [['steel', 100], ['alloy', 50], ['components', 50]]) send({ type: 'final', op: 'add', bodyId: col.bodyId, material, count });
    s.run(60);
    // The refinery for the steel stands first and takes the current; the grid serves plants before science.
    const first = placeFor(s.state, st, col, 'refinery');
    if (first.kind === 'build') send({ type: 'build', bodyId: col.bodyId, sector: first.sector, building: 'refinery' });
    s.run(12 * 60);
    send({ type: 'research', op: 'chain', tech: 'B_ALLOYS' });
    // Only what the order itself proposes is built.
    let dark = 0;
    for (let h = 0; h < 24 * 10; h++) {
      for (const g of col.finals!.length && col.finals!.some((o) => o.material === 'alloy') ? view().gaps : []) {
        if (g.id === 'lab' && g.text.includes('enerjisiz')) {
          dark ||= h;
          if (g.act) expect(g.act).toMatchObject({ kind: 'build', building: expect.stringMatching(/geothermal|solar/) });
        }
        if (g.act?.kind === 'build' && g.act.ok) send({ type: 'build', bodyId: col.bodyId, sector: g.act.sector, building: g.act.building });
      }
      s.run(60);
    }
    expect(dark).toBeGreaterThan(0);
    expect(labReport(s.state, st).lines.find((l) => l.building === 'techlab')).toMatchObject({ power: 1000 });
    expect(st.research!.done).toContain('B_REFINING');
    expect(s.state.bodies.find((b) => b.id === col.bodyId)!.sectors.reduce((a, q) => a + (q.owner === st.id ? (q.buildings.geothermal ?? 0) + (q.buildings.solar ?? 0) : 0), 0)).toBeLessThanOrEqual(5);
  }, 60_000);
});

describe('BİLİM-1 C: a small colony is not talked into a laboratory that stops its plants', () => {
  it('3000 people: refinery first, then the orders before it, then a laboratory only for a long way; 50,000: at once', () => {
    const start = (pop: number, seed: string) => {
      const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: pop });
      const st = s.state.states[0]!;
      const col = st.life!.colonies[0]!;
      const send = (cmd: object) => s.submit({ issuer: st.id, cmd } as never);
      for (const [material, count] of [['steel', 100], ['alloy', 50]]) send({ type: 'final', op: 'add', bodyId: col.bodyId, material, count });
      send({ type: 'research', op: 'chain', tech: 'B_ALLOYS' });
      s.run(60);
      const lab = () => {
        const f = colonyFlows(s.state, st, col);
        const o = col.finals!.find((q) => q.material === 'alloy')!;
        return finalView(s.state, st, col, o, f, planHour(s.state, st, col, f, Math.floor(s.state.tick / 60), false)).gaps.find((g) => g.id === 'lab');
      };
      return { s, st, col, send, lab };
    };
    expect(start(50_000, 'saha').lab()!.act).toMatchObject({ kind: 'build', building: 'techlab' });
    const { s, st, col, send, lab } = start(3000, 'saha');
    expect(lab()).toMatchObject({ text: expect.stringContaining('önce rafineri') });
    expect(lab()!.act).toBeUndefined();
    const first = placeFor(s.state, st, col, 'refinery');
    if (first.kind === 'build') send({ type: 'build', bodyId: col.bodyId, sector: first.sector, building: 'refinery' });
    const seen: string[] = [];
    for (let h = 0; h < 24 * 14 && !lab()?.act; h++) {
      const g = lab();
      if (g && seen[seen.length - 1] !== g.text.split(': ').at(-1)) seen.push(g.text.split(': ').at(-1)!);
      s.run(60);
    }
    expect(seen).toEqual(['önce rafineri kurulmalı', 'önce sıradaki öncelikli emir']);
    // The steel is made; the way to the alloy is still long enough for a laboratory.
    expect(col.finals!.some((q) => q.material === 'steel')).toBe(false);
    expect(lab()!.act).toMatchObject({ kind: 'build', building: 'techlab' });
    // The player may build it at any time: the advice is not a lock.
    expect(placeFor(start(3000, 'saha').s.state, st, col, 'techlab')).toMatchObject({ ok: true });
  }, 60_000);
});

describe('BİLİM-1 C: over the net', () => {
  const net = () => {
    const n = new LoopbackNetwork(50, 30, 'bilim');
    const s = world('bilim-net', 3);
    const [s1, s2] = s.state.states;
    const host = new Host(s, n, { adminStateId: s1!.id, snapshotEvery: 20 });
    const a = new Client('A', n);
    const b = new Client('B', n);
    a.join(s1!.id);
    b.join(s2!.id);
    n.advance(2000);
    const run = (k: number) => {
      for (let i = 0; i < k; i++) {
        n.advance(100);
        host.tick();
      }
      n.advance(2000);
      host.broadcastSnapshots();
      n.advance(2000);
    };
    return { n, s, s1: s1!, s2: s2!, host, a, b, run };
  };
  it('the host decides: an order sent twice counts once, a rival sees no research and no progress', () => {
    const w = net();
    for (let k = 0; k < 3; k++) w.a.command({ type: 'research', op: 'start', tech: 'C_OBSERVATION' });
    w.a.command({ type: 'research', op: 'chain', tech: 'B_ALLOYS' });
    w.a.command({ type: 'research', op: 'chain', tech: 'B_ALLOYS' });
    w.b.command({ type: 'research', op: 'prio', focus: 'space' });
    w.run(180);
    const rs = w.s1.research!;
    const all = [...rs.projects.map((p) => p.tech), ...rs.queue, ...rs.done];
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter((t) => t === 'C_OBSERVATION')).toHaveLength(1);
    expect(all).toContain('B_ALLOYS');
    expect(rs.projects.reduce((x, p) => x + p.paid.bio + p.paid.tech + p.paid.space, 0)).toBeGreaterThan(0);
    // What B's client holds about A, whatever it looks for.
    const seen = w.b.view!.states.find((x) => x.id === w.s1.id)!;
    expect((seen as { research?: unknown }).research).toBeNull();
    expect(JSON.stringify(seen)).not.toMatch(/B_ALLOYS|C_OBSERVATION/);
    expect(w.a.view!.states.find((x) => x.id === w.s1.id)).toMatchObject({ research: { projects: rs.projects } });
    expect(w.s2.research!.prio).toBe('space');
    expect(rs.prio).toBeUndefined();
  });
  it('nonsense and orders for others are refused by the host and change nothing', () => {
    const w = net();
    const before = JSON.stringify(w.s1.research);
    w.b.command({ type: 'research', op: 'start', tech: 'C_ORBIT' });
    w.b.command({ type: 'research', op: 'start', tech: 'X' });
    w.b.command({ type: 'research', op: 'prio', focus: 'war' });
    w.b.command({ type: 'research', op: 'start', tech: 'B_ALLOYS' });
    w.b.command({ type: 'research', op: 'cancel', tech: 'B_GEOLOGY' });
    w.b.command({ type: 'fitAll', bodyId: w.s1.life!.colonies[0]!.bodyId, fit: 'nothing' });
    w.n.advance(2000);
    expect(w.b.rejects.length + w.host.rejectedLog.length).toBeGreaterThanOrEqual(6);
    expect(JSON.stringify(w.s1.research)).toBe(before);
    expect(w.s2.research!.projects).toEqual([]);
  });
  it('another version of the game is told so', () => {
    const w = net();
    const c = new Client('C', w.n);
    c.join(w.s.state.states[2]!.id, PROTOCOL_VERSION - 1);
    w.n.advance(2000);
    expect(c.view).toBeNull();
    expect(c.errors.join()).toMatch(new RegExp(`protocol ${PROTOCOL_VERSION - 1} not supported \\(host speaks ${PROTOCOL_VERSION}\\)`));
  });
});

describe('BİLİM-1 C: every old save', () => {
  const files = readdirSync('tests/fixtures').filter((f) => /^save-v\d+-.*\.json$/.test(f) && !f.includes('expected'));
  it('there is one of every version from 1 to 24', () => {
    expect([...new Set(files.map((f) => Number(/v(\d+)/.exec(f)![1])))].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });
  for (const f of files)
    it(`${f}: loads twice the same, keeps its technologies and points, plays on without a negative stock`, () => {
      const raw = readFileSync(`tests/fixtures/${f}`, 'utf8');
      const a = loadSave(raw).state;
      expect(hashState(loadSave(raw).state)).toBe(hashState(a));
      expect(validateState(a)).toEqual([]);
      const old = (JSON.parse(raw) as { state: { states: { id: number; research?: { done: string[]; pool: SciencePoints } | null }[] } }).state.states;
      for (const o of old) {
        if (!o.research) continue;
        const n = a.states.find((x) => x.id === o.id)!.research!;
        expect(n.done, String(o.id)).toEqual(expect.arrayContaining(o.research.done));
        for (const p of SCIENCE_POOLS) expect(n.pool[p]).toBeGreaterThanOrEqual(o.research.pool[p]);
      }
      const s = new Session(a);
      s.run(24 * 60);
      expect(validateState(s.state)).toEqual([]);
      for (const st of s.state.states) for (const c of st.life?.colonies ?? []) {
        for (const [m, v] of Object.entries(c.stock)) expect(v, m).toBeGreaterThanOrEqual(0);
        expect(colonyFlows(s.state, st, c).population).toBeGreaterThan(0);
      }
      expect(hashState(loadSave(createSave(s.state, [])).state)).toBe(s.hash());
    });
});
