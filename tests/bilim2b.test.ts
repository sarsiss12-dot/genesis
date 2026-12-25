/** BİLİM-2 stage B: the observatory as a physical instrument, stages of knowledge, orders, isolation, old saves, no science farm. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command, type Envelope } from '../src/sim/commands';
import type { TickEvent } from '../src/sim/events';
import { hasFit } from '../src/sim/fits';
import { newComplex, newModule, project } from '../src/sim/macro';
import { bodyPositions, findBody, timeAt } from '../src/sim/orbit';
import { labReport } from '../src/sim/researchPlan';
import { rigShort } from '../src/sim/rigs';
import { newResearch, researchHour, suggestResearch, TECH, TECHS, teamsOf, zeroPoints } from '../src/sim/research';
import { hashState, Session } from '../src/sim/session';
import { arcLeft, ARC_TICKS, effortOf, hardness, nextStep, observeHour, reaches, remoteReading, sightOf, siteSky, skyLevel, stepCost, stepGain, uncertainty, type Scope, type SiteSky } from '../src/sim/sky';
import { skyReport } from '../src/sim/skyReport';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { layOut } from '../src/sim/stores';
import type { Body, FitId, Sector } from '../src/sim/types';
import { rigless } from '../src/sim/rigs';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { testConfig } from './helpers';

const world = (seed = 'gok-a', people = 50_000) => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: people }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = findBody(s.state, col.bodyId)!;
  return { s, st, col, body, own: () => body.sectors.filter((q) => q.owner === st.id) };
};
type W = ReturnType<typeof world>;
const why = (w: W, cmd: Command, issuer: Envelope['issuer'] = w.st.id): string | null => {
  const v = validateCommand(w.s.state, { issuer, cmd } as Envelope);
  return v.ok ? null : v.reason;
};
const send = (w: W, cmd: Command) => {
  const r = why(w, cmd);
  if (r === null) {
    w.s.submit({ issuer: w.st.id, cmd });
    w.s.tick();
  }
  return r;
};
/** Declared set-up: technologies that a test needs are known, and material lies in the stores. */
const know = (w: W, ...ids: string[]) => {
  w.st.research = newResearch(TECHS.filter((t) => !t.future && ids.includes(t.id)).map((t) => t.id), 'space');
};
const rich = (w: W, t = 4000) => {
  w.col.stores = [];
  (w.col as { stock: object }).stock = {};
  layOut(w.st, w.body, w.col, { stock: Object.fromEntries(['silicate', 'iron', 'copper', 'carbon', 'steel', 'wire', 'components', 'aluminum', 'alloy'].map((m) => [m, t])) });
};
/** Declared set-up: an observatory with its instruments stands on a tile (nothing else is given). */
const stand = (w: W, fits: FitId[], n = 1): Sector[] => {
  const at = w.own().filter((q) => (q.macro ?? []).length < 3).slice(0, n);
  for (const sec of at) {
    const used = (sec.macro ?? []).flatMap((c) => Array.from({ length: c.width }, (_, k) => c.slot + k));
    const slot = Array.from({ length: 6 }, (_, k) => k).find((k) => !used.includes(k))!;
    const c = newComplex(w.s.state, w.body, sec, 'science', [slot, 1], true);
    c.modules.push({ ...newModule(w.body, sec, w.s.state.nextId++, 'observatory', 's', 1), ...(fits.length ? { fits } : {}) });
    project(sec);
  }
  expect(at).toHaveLength(n);
  return at;
};
const dark: SiteSky = { light: 1000, infra: 1000, radio: 1000, sun: false, air: true, weather: 'clear' };
const seen = { visible: true, why: null };
const scope = (w: W, tools: Scope['tools'], sector: number | null = 0): Scope => ({ body: w.body, sector, all: 1000, tools });
const others = (w: W) => w.s.state.bodies.filter((b) => b.kind !== 'star' && b.id !== w.body.id);

describe('BİLİM-2 B: instruments', () => {
  it('each instrument does something no other one does', () => {
    const w = world();
    const f = (tools: Scope['tools'], step: 'find' | 'orbit' | 'read', hard: number, sky = dark, sight: Parameters<typeof effortOf>[4] = seen, arrays = 1) => effortOf(scope(w, tools), sky, step, hard, sight, arrays).work;
    // Telescope: farther; camera: only for what is unknown; infrared: what is dark and cold; array: only with a partner.
    expect([f({}, 'orbit', 17), f({}, 'orbit', 18)]).toEqual([1000, 0]);
    expect(f({ telescope: 1000 }, 'orbit', 18)).toBe(1000);
    expect([f({ wideCam: 1000 }, 'find', 18), f({ wideCam: 1000 }, 'orbit', 18)]).toEqual([1000, 0]);
    expect([f({ telescope: 1000 }, 'find', 21), f({ infrared: 1000 }, 'find', 21)]).toEqual([0, 1000]);
    expect([f({ array: 1000 }, 'orbit', 25, dark, seen, 1), f({ array: 1000 }, 'orbit', 25, dark, seen, 2)]).toEqual([0, 1000]);
    // Spectrograph: only it reads, and only as far as its mirror gathers light.
    expect([f({ telescope: 1000 }, 'read', 12), f({ spectrograph: 1000 }, 'read', 16), f({ spectrograph: 1000 }, 'read', 18), f({ spectrograph: 1000, telescope: 1000 }, 'read', 18)]).toEqual([0, 1000, 0, 1000]);
    // By day under air only infrared (half) and radar go on; radar also through the glare, but not through a body.
    const day: SiteSky = { ...dark, light: 0, infra: 500, sun: true };
    expect([f({}, 'orbit', 14, day), f({ infrared: 1000 }, 'orbit', 14, day), f({ radar: 1000 }, 'orbit', 14, day)]).toEqual([0, 500, 2000]);
    expect([f({ radar: 1000 }, 'orbit', 14, day, { visible: false, why: 'glare' }), f({ radar: 1000 }, 'orbit', 14, day, { visible: false, why: 'behind' }), f({ radar: 1000 }, 'orbit', 16, day)]).toEqual([2000, 0, 0]);
    expect(reaches([scope(w, {})], 'find', 20)).toBe(false);
  });
  it('the sky over a tile: night, weather, height, a platform on the sea; without air the stars stand at noon too', () => {
    const w = world();
    const ticks = Array.from({ length: 96 }, (_, k) => k * 60);
    const land = w.body.sectors.find((q) => q.elevationM >= w.body.seaLevelM)!;
    const all = ticks.map((t) => siteSky(w.body, land.index, t));
    expect(all.some((x) => x.sun)).toBe(true);
    for (const x of all) if (x.sun) expect(x.light).toBe(0);
    expect(Math.max(...all.map((x) => x.light))).toBeGreaterThan(500);
    const sea = w.body.sectors.find((q) => q.elevationM < w.body.seaLevelM);
    if (sea) expect(Math.max(...ticks.map((t) => siteSky(w.body, sea.index, t).light))).toBeLessThanOrEqual(850);
    const bare: Body = { ...structuredClone(w.body), atmosphereKm: 0, climate: { ...w.body.climate!, pressureMbar: 0 } };
    for (const t of ticks) expect(siteSky(bare, land.index, t).light).toBe(1000);
  });
});

describe('BİLİM-2 B: stages', () => {
  it('nothing but the home is known at the start; found, tracked over days, then read from afar', () => {
    const w = world('gok-s');
    for (const b of others(w)) expect(skyLevel(w.st, b)).toBeLessThanOrEqual(1);
    know(w, 'C_OBSERVATION', 'C_OPTICS', 'C_CELESTIAL', 'C_ASTRONOMY');
    const tools = { telescope: 1000, wideCam: 1000, spectrograph: 1000 };
    const scopes = [scope(w, tools, w.own()[0]!.index)];
    const events: TickEvent[] = [];
    const steps = new Map<number, number[]>();
    let last = 1000;
    for (let h = 0; h < 24 * 90; h++) {
      w.s.state.tick += 60;
      observeHour(w.s.state, w.st, scopes, events);
      for (const e of events.splice(0)) if (e.type === 'bodyDetected') steps.set(e.bodyId, [...(steps.get(e.bodyId) ?? []), e.level]);
      const k = Object.entries(w.st.sky!).find(([, e]) => e.level === 2 && e.since !== undefined);
      if (k) {
        // The estimate gets better with every hour, and never better than the measured orbit.
        const u = uncertainty(k[1]);
        expect(u).toBeGreaterThanOrEqual(30);
        last = Math.min(last, u);
      }
    }
    expect(steps.size).toBeGreaterThan(2);
    for (const [, l] of steps) expect(l).toEqual([2, 3, 4].slice(0, l.length));
    expect([...steps.values()].some((l) => l.length === 3)).toBe(true);
    expect(last).toBeLessThan(300);
    expect(validateState(w.s.state).filter((x) => /sky|observing/.test(x))).toEqual([]);
  });
  it('without radar an orbit needs an arc of three days, with radar none', () => {
    const e = { level: 2 as const, progress: 99_000_000, since: 100 };
    expect(arcLeft(e, false, 100)).toBe(ARC_TICKS);
    expect([arcLeft(e, true, 100), arcLeft({ ...e, ranged: true }, false, 100), arcLeft(e, false, 100 + ARC_TICKS)]).toEqual([0, 0, 0]);
  });
  it('a body in front, or the glare of the star, hides the target', () => {
    const w = world();
    const star = w.s.state.bodies.find((b) => b.kind === 'star')!;
    const [t, c] = others(w).filter((b) => b.kind === 'planet') as [Body, Body];
    const pos = (x: number, y: number, cx: number, cy: number) => new Map([[w.body.id, { x: 0, y: 0 }], [t.id, { x, y }], [c.id, { x: cx, y: cy }], [star.id, { x: -1e8, y: 0 }]]);
    expect(sightOf(pos(1e8, 0, 0, 5e7), w.body, t, star, [c])).toMatchObject({ visible: true, why: null });
    expect(sightOf(pos(1e8, 0, 5e7, 0), w.body, t, star, [c])).toMatchObject({ visible: false, why: 'behind' });
    expect(sightOf(pos(-3e8, 1e6, 0, 5e7), w.body, t, star, [c])).toMatchObject({ visible: false, why: 'glare' });
  });
  it('far from its star a cold world sees the inner planets: the glare and the bright day shrink with the starlight', () => {
    const w = world();
    const star = w.s.state.bodies.find((b) => b.kind === 'star')!;
    const t = others(w).find((b) => b.kind === 'planet')!;
    // The target stands 3 degrees from the star.
    const pos = new Map([[w.body.id, { x: 0, y: 0 }], [t.id, { x: 2e9, y: 1.05e8 }], [star.id, { x: 3e9, y: 0 }]]);
    const cold = { ...w.body, climate: { ...w.body.climate!, fluxPermille: 3 } } as Body;
    expect(sightOf(pos, w.body, t, star, []).why).toBe('glare');
    expect(sightOf(pos, cold, t, star, []).visible).toBe(true);
    const land = w.body.sectors.find((q) => q.elevationM >= w.body.seaLevelM)!.index;
    const day = Array.from({ length: 60 }, (_, k) => k * 60).filter((k) => siteSky(w.body, land, k).sun);
    expect(day.length).toBeGreaterThan(0);
    expect(Math.max(...day.map((k) => siteSky(w.body, land, k).light))).toBe(0);
    const dim = Math.max(...day.map((k) => siteSky(cold, land, k).light));
    expect(dim).toBeGreaterThan(200);
    expect(dim).toBeLessThanOrEqual(500);
  });
  it('from afar only classes are read; what lies in the ground stays unknown', () => {
    const w = world();
    const b = others(w).find((x) => x.climate && x.sectors.length)!;
    w.st.sky![String(b.id)] = { level: 3, progress: 0, read: true, seen: 0 };
    const v = projectState(w.s.state, w.st.id).sky.find((x) => x.id === b.id)!;
    expect(v.read).toEqual(remoteReading(b));
    expect(Object.keys(v.read!).sort()).toEqual(['ground', 'liquid', 'pressureMbar', 'tempK']);
    expect(JSON.stringify(v)).not.toMatch(/deposits|veins|flora|fauna|elevationM/);
  });
});

describe('BİLİM-2 B: physical work', () => {
  it('no power or no people: no observation; both back: it goes on', () => {
    const w = world('gok-p');
    know(w, 'C_OBSERVATION', 'C_OPTICS', 'C_CELESTIAL');
    rich(w);
    stand(w, ['telescope', 'wideCam']);
    const rep = () => skyReport(w.s.state, w.st);
    expect(rep().sites).toHaveLength(1);
    const run = (h: number) => {
      const before = JSON.stringify(w.st.sky);
      w.s.run(60 * h);
      return JSON.stringify(w.st.sky) !== before;
    };
    // The start plant cannot carry it or can: measured, not assumed.
    const off = (v: boolean) => {
      for (const q of w.own()) for (const c of q.macro ?? []) for (const m of c.modules) if (m.type === 'observatory') { if (v) m.off = true; else delete m.off; }
      for (const q of w.own()) project(q);
    };
    off(true);
    expect(rep().sites[0]).toMatchObject({ halt: 'off', staff: 0 });
    expect(rep().scopes).toEqual([]);
    expect(run(72)).toBe(false);
    off(false);
    w.s.run(60);
    expect(run(24 * 12)).toBe(true);
    // Nobody at the scope (declared: the science places given no share by hand): it stands still and says so.
    for (const j of ['food', 'service', 'mining', 'industry', 'build', 'science'] as const) w.col.labor.shares[j] = j === 'food' ? 600 : j === 'service' ? 300 : 0;
    w.col.labor.mode = 'manual';
    w.s.run(60);
    const idle = rep();
    expect(idle.sites[0]).toMatchObject({ halt: 'crew', staff: 0 });
    expect(idle.scopes).toEqual([]);
    expect(run(72)).toBe(false);
  });
  it('crew and power scale the work of a scope to nothing', () => {
    const w = world('gok-p');
    know(w, 'C_OBSERVATION', 'C_OPTICS');
    stand(w, ['telescope']);
    const r = skyReport(w.s.state, w.st);
    for (const s of r.sites) expect(s.halt === null).toBe(r.scopes.length > 0);
    // No plant left that gives power (declared): the scope stands still and says why.
    for (const q of w.own()) for (const c of q.macro ?? []) for (const m of c.modules) if (!['observatory', 'housing'].includes(m.type)) m.off = true;
    for (const q of w.own()) project(q);
    w.col.charge = {};
    const dead = skyReport(w.s.state, w.st);
    expect(dead.scopes).toEqual([]);
    expect(dead.sites[0]!.halt).toBe('power');
    expect(dead.targets.every((t) => t.now === 0)).toBe(true);
  });
  it('a technology with an experiment waits for its equipment: cannot be started, may be queued, stands still without it', () => {
    const w = world('gok-r');
    know(w, 'C_OBSERVATION', 'C_OPTICS', 'C_CELESTIAL', 'B_GEO_SURVEY', 'B_GEOLOGY', 'C_INSTRUMENTS', 'B_REFINING');
    const t = TECH.get('C_RADIO')!;
    expect(rigShort(w.s.state, w.st, t)).toMatch(/düzene/);
    expect(why(w, { type: 'research', op: 'start', tech: 'C_RADIO' })).toMatch(/deney düzeneği/);
    expect(why(w, { type: 'research', op: 'queue', tech: 'C_RADIO' })).toBeNull();
    const rs = w.st.research!;
    rs.pool = { bio: 500, tech: 500, space: 500 };
    expect(suggestResearch(rs, 'space', zeroPoints(), new Set(['C_RADIO']), new Set(), rigless(w.s.state, w.st))?.id).not.toBe('C_RADIO');
    rs.projects = [{ tech: 'C_RADIO', paid: zeroPoints(), cost: { ...t.cost }, paused: false }];
    const paid = () => Object.values(rs.projects.find((p) => p.tech === 'C_RADIO')!.paid).reduce((a, b) => a + b, 0);
    researchHour(w.st, zeroPoints(), [], undefined, rigless(w.s.state, w.st));
    expect(paid()).toBe(0);
    stand(w, ['gauges']);
    expect(rigShort(w.s.state, w.st, t)).toBeNull();
    researchHour(w.st, zeroPoints(), [], undefined, rigless(w.s.state, w.st));
    expect(rs.done).toContain('C_RADIO');
    // The array needs two places, not two modules on one.
    expect(rigShort(w.s.state, w.st, TECH.get('C_ARRAY')!)).toMatch(/2 ayrı karoda/);
  });
  it('an advice of the space tree reaches flight before the branches that ask for equipment', () => {
    const rs = newResearch([], 'space');
    const order: string[] = [];
    for (let t = suggestResearch(rs, 'space', { bio: 5, tech: 5, space: 5 }); t; t = suggestResearch(rs, 'space', { bio: 5, tech: 5, space: 5 })) {
      order.push(t.id);
      rs.done = [...rs.done, t.id].sort();
    }
    for (const id of ['C_INFRARED', 'C_RADIO', 'C_ARRAY']) expect(order.indexOf(id), id).toBeGreaterThan(order.indexOf('C_FLIGHT'));
    // Whoever needs it gets it at once.
    const rs2 = newResearch(TECHS.filter((t) => !t.future && !t.rig).map((t) => t.id), 'space');
    expect(suggestResearch(rs2, 'space', zeroPoints(), new Set(['C_RADIO']))?.id).toBe('C_RADIO');
  });
});

describe('BİLİM-2 B: orders', () => {
  it('a chosen body is worked on first; orders that say nothing new are refused; a hidden body answers like a missing one', () => {
    const w = world('gok-o');
    know(w, 'C_OBSERVATION', 'C_OPTICS', 'C_CELESTIAL', 'C_ASTRONOMY');
    const [a, b, hidden] = others(w).filter((x) => x.kind === 'planet' || x.kind === 'moon') as [Body, Body, Body];
    w.st.sky = { [a.id]: { level: 2, progress: 0, seen: 0 }, [b.id]: { level: 2, progress: 0, seen: 0 }, [hidden.id]: { level: 0, progress: 5000 } };
    const missing = why(w, { type: 'observe', target: 9999 })!;
    expect(why(w, { type: 'observe', target: hidden.id })).toBe(missing.replace('9999', String(hidden.id)));
    expect(why(w, { type: 'observe', target: w.body.id })).toMatch(/zaten biliniyor/);
    expect(why(w, { type: 'observe', target: null })).toMatch(/hedefi yok/);
    expect(why(w, { type: 'observe' })).toMatch(/exactly one/);
    expect(why(w, { type: 'observe', target: a.id, scan: false })).toMatch(/exactly one/);
    expect(why(w, { type: 'observe', target: 'x' as never })).toMatch(/malformed/);
    expect(why(w, { type: 'observe', scan: true })).toMatch(/zaten açık/);
    expect(why(w, { type: 'observe', target: a.id }, 'host')).toMatch(/issued by a state/);
    expect(send(w, { type: 'observe', target: b.id })).toBeNull();
    expect(w.st.skyPlan).toEqual({ target: b.id });
    expect(why(w, { type: 'observe', target: b.id })).toMatch(/zaten gözlem hedefi/);
    // The easier body waits while the chosen one can be seen.
    const before = w.st.sky[String(a.id)]!.progress;
    for (let h = 0; h < 5; h++) observeHour(w.s.state, w.st, 1000, []);
    expect(w.st.sky[String(b.id)]!.progress).toBeGreaterThan(0);
    expect(w.st.sky[String(a.id)]!.progress).toBe(before);
    for (const c of [{ scan: false }, { track: false }] as const) expect(send(w, { type: 'observe', ...c })).toBeNull();
    expect(w.st.skyPlan).toEqual({ target: b.id, scan: false, track: false });
    expect(validateState(w.s.state).filter((x) => /observing|sky/.test(x))).toEqual([]);
    // The order ends with the last thing to learn; then nothing is done at all: both rounds are off.
    for (let h = 0; h < 400; h++) observeHour(w.s.state, w.st, 1000, []);
    expect(w.st.sky[String(b.id)]).toMatchObject({ level: 3, read: true });
    expect(w.st.skyPlan).toEqual({ scan: false, track: false });
    const still = JSON.stringify(w.st.sky);
    expect(observeHour(w.s.state, w.st, 1000, [])).toBeNull();
    expect(JSON.stringify(w.st.sky)).toBe(still);
    expect(send(w, { type: 'observe', scan: true })).toBeNull();
    expect(send(w, { type: 'observe', track: true })).toBeNull();
    expect(w.st.skyPlan).toBeUndefined();
  });
  it('a plan aimed at an unknown body, broken marks and wrong stages are refused on load', () => {
    const w = world('gok-v');
    const b = others(w).find((x) => skyLevel(w.st, x) === 0)!;
    const bad = (f: () => void) => {
      const keep = structuredClone({ sky: w.st.sky, plan: w.st.skyPlan });
      f();
      const n = validateState(w.s.state).filter((x) => /sky|observing/.test(x)).length;
      w.st.sky = keep.sky!;
      if (keep.plan) w.st.skyPlan = keep.plan;
      else delete w.st.skyPlan;
      return n;
    };
    expect(bad(() => { w.st.skyPlan = { target: b.id }; })).toBeGreaterThan(0);
    expect(bad(() => { w.st.skyPlan = {}; })).toBeGreaterThan(0);
    expect(bad(() => { w.st.sky![String(b.id)] = { level: 2, progress: 0, read: true }; })).toBeGreaterThan(0);
    expect(bad(() => { w.st.sky![String(b.id)] = { level: 2, progress: 0, seen: 999_999 }; })).toBeGreaterThan(0);
    expect(bad(() => { w.st.sky![String(b.id)] = { level: 2, progress: 0, ranged: true }; })).toBeGreaterThan(0);
    expect(bad(() => { w.st.sky![String(b.id)] = { level: 2, progress: 10, seen: 0, since: 0, ranged: true }; })).toBe(0);
  });
});

describe('BİLİM-2 B: knowledge of one state only', () => {
  it('what one state finds the other neither has nor hears of; plans and running searches do not leak', () => {
    const w = world('gok-iki');
    const st2 = w.s.state.states[1]!;
    const [a, b] = others(w).filter((x) => x.kind === 'planet' && x.id !== findBody(w.s.state, st2.life!.colonies[0]!.bodyId)!.id) as [Body, Body];
    const b2 = JSON.stringify(st2.sky);
    w.st.sky = { [a.id]: { level: 2, progress: 100, seen: 0, since: 0 }, [b.id]: { level: 0, progress: 700 } };
    w.st.skyPlan = { target: a.id };
    expect(JSON.stringify(st2.sky)).toBe(b2);
    const mine = projectState(w.s.state, w.st.id);
    const theirs = projectState(w.s.state, st2.id);
    expect(mine.sky.map((x) => x.id)).toContain(a.id);
    // Their own view: no entry of ours, no plan of ours.
    const us = theirs.states.find((x) => x.id === w.st.id)!;
    expect(us).not.toHaveProperty('skyPlan');
    expect(us).not.toHaveProperty('sky');
    if (skyLevel(st2, a) === 0) expect(theirs.sky.some((x) => x.id === a.id)).toBe(false);
    // Our own copy does not name the body that is only being searched for.
    const me = mine.states.find((x) => x.id === w.st.id)! as { sky?: object };
    expect(Object.keys(me.sky!)).toEqual([String(a.id)]);
    expect(mine.sky.some((x) => x.id === b.id) || mine.bodies.some((x) => x.id === b.id)).toBe(false);
  });
  it('a body whose orbit is not measured is shown where it was last seen', () => {
    const w = world('gok-iki');
    const a = others(w).find((x) => x.kind === 'planet')!;
    w.st.sky = { [a.id]: { level: 2, progress: 100, seen: 0, since: 0 } };
    w.s.state.tick = 1440 * 30;
    const v = projectState(w.s.state, w.st.id).sky.find((x) => x.id === a.id)!;
    const was = bodyPositions(w.s.state.bodies, timeAt(0)).get(a.id)!;
    const now = bodyPositions(w.s.state.bodies, timeAt(w.s.state.tick)).get(a.id)!;
    expect(Math.hypot(v.x - was.x, v.y - was.y)).toBeLessThan(Math.hypot(v.x - now.x, v.y - now.y));
    expect(v.orbit).toBeNull();
    expect(v.uncertainty).toBeGreaterThan(200);
  });
});

describe('BİLİM-2 B: no endless science from the sky', () => {
  it('every step pays once; when all is known more hours give nothing; the whole sky is worth less than a tenth of the tree', () => {
    const w = world('gok-n');
    know(w, 'C_OBSERVATION', 'C_OPTICS', 'C_CELESTIAL', 'C_ASTRONOMY');
    for (let h = 0; h < 6000; h++) {
      w.s.state.tick += 60;
      observeHour(w.s.state, w.st, 4000, []);
    }
    const total = () => Object.values(w.st.research!.produced).reduce((a, b) => a + b, 0);
    const bodies = others(w);
    const worth = bodies.flatMap((b) => (['find', 'orbit', 'read'] as const).map((s) => Object.values(stepGain(b, s)).reduce((x, y) => x + y, 0))).reduce((a, b) => a + b, 0);
    expect(bodies.every((b) => nextStep(w.st, b) === null)).toBe(true);
    expect(total()).toBe(worth);
    const tree = TECHS.filter((t) => !t.future).flatMap((t) => Object.values(t.cost)).reduce((a, b) => a! + b!, 0)!;
    expect(worth).toBeLessThan(tree / 10);
    const sky = JSON.stringify(Object.values(w.st.sky!).map((e) => [e.level, e.read]));
    for (let h = 0; h < 500; h++) observeHour(w.s.state, w.st, 4000, []);
    expect(total()).toBe(worth);
    expect(JSON.stringify(Object.values(w.st.sky!).map((e) => [e.level, e.read]))).toBe(sky);
  });
  it('laboratories with enough on record and no project stop piling points up', () => {
    const run = (pool: number, scopes: 0 | 1 = 1) => {
      const w = world('gok-y');
      know(w, 'C_OBSERVATION');
      rich(w);
      if (scopes) stand(w, []);
      // Only the laboratories' own output is compared: no body is looked for meanwhile.
      w.st.skyPlan = { scan: false, track: false };
      w.st.research!.pool = { bio: pool, tech: pool, space: pool };
      const before = w.st.research!.produced.space;
      w.s.run(1440 * 4);
      return w.st.research!.produced.space - before;
    };
    const full = run(5000);
    expect(run(0)).toBeGreaterThan(full);
    // What is left is the open research of the people, with or without an observatory.
    expect(full).toBe(run(5000, 0));
  });
  it('harder bodies cost more; a spectrum of a body with air teaches life, of a bare one minerals', () => {
    expect(stepCost('find', 20)).toBeGreaterThan(stepCost('find', 10));
    expect(hardness(1e8, 1000)).toBeGreaterThan(hardness(1e6, 1000));
    const w = world();
    for (const b of others(w)) {
      const g = stepGain(b, 'read');
      if (b.surfaceKind !== 'rocky') expect([g.bio, g.tech]).toEqual([0, 0]);
      else expect((g.bio > 0) !== (g.tech > 0)).toBe(true);
    }
  });
});

describe('BİLİM-2 B: a real BİLİM-1 save (version 25, written by that code)', () => {
  const text = readFileSync('tests/fixtures/save-v25-bilim1-species.json', 'utf8');
  it('keeps sky, points and projects; standing observatories come with the telescope their state can build', () => {
    const old = JSON.parse(text) as { version: number; state: W['s']['state'] };
    expect(old.version).toBe(25);
    const { state, migratedFrom } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([25, 26]);
    expect(validateState(state)).toEqual([]);
    let n = 0;
    state.states.forEach((st, i) => {
      const was = old.state.states[i]!;
      expect(st.sky).toEqual(was.sky);
      expect(st.mapped).toEqual(was.mapped);
      expect(st.research).toEqual(was.research);
      expect(st.skyPlan).toBeUndefined();
      expect(st.life!.colonies.map((c) => [c.stores, c.orders])).toEqual(was.life!.colonies.map((c) => [c.stores, c.orders]));
    });
    state.bodies.forEach((b, i) =>
      b.sectors.forEach((s, k) =>
        (s.macro ?? []).forEach((c, j) =>
          c.modules.forEach((m, l) => {
            const was = old.state.bodies[i]!.sectors[k]!.macro![j]!.modules[l]!;
            if (m.type !== 'observatory') return expect(m).toEqual(was);
            n++;
            expect(hasFit(m, 'telescope')).toBe(true);
            expect((m.fits ?? []).filter((f) => f !== 'telescope')).toEqual(was.fits ?? []);
          }),
        ),
      ),
    );
    expect(n).toBeGreaterThan(0);
  });
  it('plays on, twice the same, and through a save in between', () => {
    const run = (cut: boolean) => {
      const { state, log } = loadSave(text);
      let s = new Session(state, log);
      s.run(1440 * 3);
      if (cut) {
        const back = loadSave(createSave(s.state, s.log));
        s = new Session(back.state, back.log);
      }
      s.run(1440 * 3);
      return hashState(s.state);
    };
    const a = run(false);
    expect(run(false)).toBe(a);
    expect(run(true)).toBe(a);
  }, 60_000);
});

describe('BİLİM-2 B: natural flow, nothing given', () => {
  it('builds an observatory from its own stock, fits the telescope it learnt, finds and tracks a body', () => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 's1', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000, stateCount: 1 });
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = findBody(s.state, col.bodyId)!;
    const go = (cmd: Command) => s.submit({ issuer: st.id, cmd });
    go({ type: 'research', op: 'focus', focus: 'space' });
    const at: Record<string, number> = {};
    for (let h = 1; h <= 24 * 24 && !at.orbit; h++) {
      const rs = st.research!;
      if (h % 24 === 1) for (const q of body.sectors) if (q.owner === st.id && !col.zones.some((z) => z.from === q.index)) go({ type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 });
      if (h % 3 === 1 && rs.projects.length < teamsOf(rs)) {
        // This player wants the sky: radar as soon as it can be had (the advice alone keeps it for after flight).
        const t = suggestResearch(rs, rs.focus, labReport(s.state, st).rate, new Set(['C_RADIO']), undefined, rigless(s.state, st));
        if (t) go({ type: 'research', op: 'start', tech: t.id });
      }
      for (let k = 0; k < 60; k++) for (const e of s.tick()) if (e.type === 'bodyDetected' && e.stateId === st.id) at[e.level === 2 ? 'find' : 'orbit'] ??= h;
      const mods = body.sectors.flatMap((q) => (q.owner === st.id ? (q.macro ?? []) : [])).flatMap((c) => c.modules).filter((m) => m.type === 'observatory');
      if (mods.length) at.built ??= h;
      if (mods.some((m) => hasFit(m, 'telescope'))) at.fitted ??= h;
    }
    expect(at.built).toBeLessThan(at.fitted!);
    expect(at.fitted).toBeLessThan(at.find!);
    expect(at.find).toBeLessThan(at.orbit!);
    expect(at.orbit).toBeLessThanOrEqual(24 * 24);
    expect(validateState(s.state)).toEqual([]);
  }, 60_000);
});
