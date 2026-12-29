/** UZAY-ARAÇ-1.1 C (YERSEC-02/03): the ground of another body is seen tile by tile, by real geometry, light, instruments and time. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawSky } from '../src/app/skyOverlay';
import { Camera } from '../src/app/camera';
import { layoutSystem } from '../src/app/scale';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { cosTurns, sinTurns, wrapTurns } from '../src/sim/dmath';
import { project } from '../src/sim/macro';
import { sectorCenter } from '../src/sim/coords';
import { bodyPositions, rotationAt, timeAt } from '../src/sim/orbit';
import { hashState, Session } from '../src/sim/session';
import { airOver, beamsOf, MAP_WORK, observeHour, tileWork, type Scope, type SiteSky, type SkyTool } from '../src/sim/sky';
import { faceOf, LIT, UNSEEN } from '../src/sim/skyFace';
import { plannedField, skyField, standingFields } from '../src/sim/skyField';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Body, GameState, PoliticalState } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const CLEAR: SiteSky = { light: 1000, infra: 1000, radio: 1000, sun: false, air: false, weather: 'none' };
/** A world with a moon round Home (seed c). Its orbit is measured (declared); no air over Home, so that night and weather do not decide. */
function world(o: { airless?: boolean; seed?: string } = {}) {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: o.seed ?? 'c', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
  s.tick();
  const S = s.state;
  const st = S.states[0]!;
  const home = S.bodies.find((b) => b.id === S.species[st.speciesIndex]!.homeBodyId)!;
  const moon = S.bodies.find((b) => b.orbit?.parentId === home.id)!;
  if (o.airless !== false) home.atmosphereKm = 0;
  for (const b of S.bodies) if (b.kind !== 'star' && b.id !== home.id) st.sky![String(b.id)] = { level: 3, progress: 0 };
  const star = S.bodies.find((b) => b.kind === 'star')!;
  return { s, S, st, home, moon, star, n: moon.sectors.length };
}
type W = ReturnType<typeof world>;
const scopeAt = (w: W, sector: number, tools: Partial<Record<SkyTool, number>> = {}): Scope => ({ body: w.home, sector, all: 1000, tools });
/** The tile of Home that has a body highest over it now. */
function under(w: W, b: Body = w.moon, tick = w.S.tick): number {
  const t = timeAt(tick);
  const pos = bodyPositions(w.S.bodies, t);
  const h = pos.get(w.home.id)!;
  const p = pos.get(b.id)!;
  const n = w.home.sectors.length;
  let best = 0;
  let most = -2;
  for (let i = 0; i < n; i++) {
    const a = wrapTurns(sectorCenter(i, n) + rotationAt(w.home, t));
    const c = (cosTurns(a) * (p.x - h.x) + sinTurns(a) * (p.y - h.y)) / Math.hypot(p.x - h.x, p.y - h.y);
    if (c > most) {
      most = c;
      best = i;
    }
  }
  return best;
}
const face = (w: W, sector: number | null, b: Body = w.moon, blockers: Body[] = w.S.bodies) => faceOf(bodyPositions(w.S.bodies, timeAt(w.S.tick)), { body: w.home, sector }, b, w.star, blockers, timeAt(w.S.tick), 0.9999);
const seenOf = (f: { hard: Uint8Array }) => [...f.hard].flatMap((h, i) => (h === UNSEEN ? [] : [i]));
const mapped = (st: PoliticalState, b: Body) => st.mapped?.[String(b.id)] ?? [];
/** Observing hours with one scope on a tile (or always under the body). */
function look(w: W, hours: number, at: number | (() => number), tools: Partial<Record<SkyTool, number>> = {}): void {
  for (let k = 0; k < hours; k++) {
    w.S.tick += 60;
    // (The economy stands still: only its clock goes along.)
    if (w.S.lifeNext !== null) w.S.lifeNext = Math.ceil(w.S.tick / 60) * 60;
    observeHour(w.S, w.st, [scopeAt(w, typeof at === 'number' ? at : at(), tools)], []);
  }
}

describe('YERSEC-03 the face of a body', () => {
  it('only tiles turned towards the place are seen: never the far side, less than half', () => {
    const w = world();
    const f = face(w, under(w));
    const seen = seenOf(f);
    expect(f.n).toBe(seen.length);
    expect(seen.length).toBeGreaterThan(w.n / 4);
    expect(seen.length).toBeLessThan(w.n / 2);
    const t = timeAt(w.S.tick);
    const pos = bodyPositions(w.S.bodies, t);
    const h = pos.get(w.home.id)!;
    const m = pos.get(w.moon.id)!;
    for (let i = 0; i < w.n; i++) {
      const a = sectorCenter(i, w.n) + rotationAt(w.moon, t);
      const towards = (cosTurns(a) * (h.x - m.x) + sinTurns(a) * (h.y - m.y)) / Math.hypot(h.x - m.x, h.y - m.y);
      // (A little slack: the place stands on the surface of Home, not in its middle.)
      if (towards < 0.12) expect(f.hard[i]).toBe(UNSEEN);
      if (towards > 0.25) expect(f.hard[i]).not.toBe(UNSEEN);
    }
    // The rim is seen at a slant: harder to resolve than the middle.
    expect(Math.max(...seen.map((i) => f.hard[i]!))).toBeGreaterThan(Math.min(...seen.map((i) => f.hard[i]!)));
  });
  it('at the edge of the view only a part of the body is over the horizon', () => {
    const w = world();
    const whole = face(w, under(w)).n;
    // Close by, so that the body is wide in the sky (declared).
    w.moon.orbit!.radiusKm = w.home.radiusKm + 4 * w.moon.radiusKm;
    const counts = w.home.sectors.map((q) => face(w, q.index).n);
    const full = Math.max(...counts);
    expect(full).toBeGreaterThan(0);
    expect(counts.some((c) => c > 0 && c < full * 0.8)).toBe(true);
    expect(counts.some((c) => c === 0)).toBe(true);
    expect(whole).toBeGreaterThan(0);
  });
  it('a body in between hides what is behind it, and only that', () => {
    const w = world();
    const free = face(w, under(w));
    const pos = bodyPositions(w.S.bodies, timeAt(w.S.tick));
    const h = pos.get(w.home.id)!;
    const m = pos.get(w.moon.id)!;
    const cover = { ...w.moon, id: 9999, radiusKm: w.moon.radiusKm * 0.3 } as Body;
    const at = (side: number) => {
      const d = Math.hypot(m.x - h.x, m.y - h.y);
      const p = new Map(pos);
      p.set(9999, { x: h.x + (m.x - h.x) * 0.9 - ((m.y - h.y) / d) * side, y: h.y + (m.y - h.y) * 0.9 + ((m.x - h.x) / d) * side });
      return faceOf(p, { body: w.home, sector: under(w) }, w.moon, w.star, [...w.S.bodies, cover], timeAt(w.S.tick), 0.9999);
    };
    const part = at(0);
    expect(part.n).toBeLessThan(free.n);
    expect(part.n).toBeGreaterThan(0);
    expect(at(w.moon.radiusKm * 5).n).toBe(free.n);
  });
  it('instruments differ: the eye needs a lit and near ground, radar neither light nor clear air', () => {
    const w = world();
    const f = face(w, under(w));
    const dark = seenOf(f).filter((i) => !(f.light[i]! & LIT));
    const can = (tools: Partial<Record<SkyTool, number>>, sky = CLEAR, air = 1000, b = f) => seenOf(b).filter((i) => tileWork(beamsOf({ ...scopeAt(w, 0, tools), all: 0 }, sky, air, 2), b, i).work > 0);
    // Turn the light off for a part of the face (declared) if the moon happens to be full.
    if (!dark.length) for (const i of seenOf(f).slice(0, 3)) f.light[i] = 0;
    const night = seenOf(f).filter((i) => !(f.light[i]! & LIT));
    expect(can({ telescope: 1000 }).some((i) => night.includes(i))).toBe(false);
    expect(can({ radar: 1000 })).toEqual(seenOf(f));
    expect(can({ infrared: 1000 })).toEqual(seenOf(f));
    expect(can({ telescope: 1000 }, { ...CLEAR, light: 0 })).toEqual([]);
    expect(can({ radar: 1000 }, { ...CLEAR, light: 0 })).toEqual(seenOf(f));
    // A thick air shows only its clouds.
    expect(airOver({ ...w.moon, climate: { ...w.moon.climate!, pressureMbar: 90_000 } })).toBe(0);
    expect(can({ telescope: 1000 }, CLEAR, 0)).toEqual([]);
    expect(can({ radar: 1000 }, CLEAR, 0)).toEqual(seenOf(f));
    // Far away the plain scope resolves nothing, the telescope the middle before the rim.
    const far = { ...f, hard: f.hard.map((h) => (h === UNSEEN ? h : h + 6)) };
    const eyes = tileWork(beamsOf(scopeAt(w, 0), CLEAR, 1000, 0), far, seenOf(f)[5]!);
    expect(eyes).toEqual({ work: 0, margin: -1 });
  });
});

describe('YERSEC-03 the map grows with the hours', () => {
  it('one hour is not enough; then what faces the place is on the map, and nothing else', () => {
    const w = world();
    for (const b of w.S.bodies) if (b.id !== w.moon.id) delete w.st.sky![String(b.id)];
    w.moon.climate!.pressureMbar = 0;
    look(w, 1, () => under(w), { radar: 200 });
    expect(mapped(w.st, w.moon)).toEqual([]);
    const part = w.st.mapping![String(w.moon.id)]!;
    expect(Object.keys(part).length).toBeGreaterThan(5);
    expect(Object.values(part).every((v) => v > 0 && v < MAP_WORK)).toBe(true);
    look(w, 9, () => under(w), { radar: 1000 });
    const now = mapped(w.st, w.moon);
    expect(now.length).toBeGreaterThan(w.n / 4);
    expect(now.length).toBeLessThan(w.n * 0.6);
    expect(validateState(w.S)).toEqual([]);
  });
  it('a moon that keeps one side to Home never shows the other to it; a craft or another place does', () => {
    const w = world();
    w.moon.rotationPeriodS = w.moon.orbit!.periodS;
    w.moon.spin = 1;
    look(w, 24 * 40, () => under(w), { radar: 1000 });
    const near = mapped(w.st, w.moon);
    expect(near.length).toBeLessThan(w.n * 0.55);
    // From the other side of the moon's way (a place without a horizon, declared) the rest opens.
    const other = w.S.bodies.find((b) => b.kind === 'planet' && b.id !== w.home.id)!;
    const f = faceOf(bodyPositions(w.S.bodies, timeAt(w.S.tick)), { body: other, sector: null }, w.moon, w.star, [], timeAt(w.S.tick), 2);
    let extra = new Set(near).size;
    for (let k = 0; k < 40; k++) {
      w.S.tick += 1440;
      const g = faceOf(bodyPositions(w.S.bodies, timeAt(w.S.tick)), { body: other, sector: null }, w.moon, w.star, [], timeAt(w.S.tick), 2);
      extra = new Set([...near, ...seenOf(g)]).size;
      if (extra > near.length) break;
    }
    expect(f.n + extra).toBeGreaterThan(near.length);
    expect(extra).toBeGreaterThan(near.length);
  });
  it('a body that turns shows new tiles with time, on the side its spin brings up', () => {
    const run = (spin: 1 | -1) => {
      const w = world();
      w.moon.rotationPeriodS = 86_400 * 4;
      w.moon.spin = spin;
      look(w, 4, () => under(w), { radar: 1000 });
      const first = mapped(w.st, w.moon);
      look(w, 12, () => under(w), { radar: 1000 });
      const then = mapped(w.st, w.moon);
      look(w, 24 * 6, () => under(w), { radar: 1000 });
      const fresh = then.filter((i) => !first.includes(i));
      // New tiles border on the known run: before its start or after its end.
      const has = new Set(first);
      const start = first.find((i) => !has.has((i - 1 + w.n) % w.n))!;
      const before = fresh.filter((i) => (start - i + w.n) % w.n <= w.n / 2).length;
      return { first: first.length, then: then.length, all: mapped(w.st, w.moon).length, n: w.n, before: before > fresh.length / 2 };
    };
    const a = run(1);
    const b = run(-1);
    for (const r of [a, b]) {
      expect(r.first).toBeGreaterThan(0);
      expect(r.then).toBeGreaterThan(r.first);
      expect(r.then).toBeLessThan(r.n);
      expect(r.all).toBe(r.n);
    }
    expect(a.before).not.toBe(b.before);
  });
  it('several observatories add up on the same tile; without people, power or walls there is no scope at all', () => {
    const w = world();
    const v = world();
    for (const q of [w, v]) q.moon.climate!.pressureMbar = 0;
    const at = under(w);
    w.S.tick += 60;
    v.S.tick += 60;
    observeHour(w.S, w.st, [{ ...scopeAt(w, at, { radar: 200 }), all: 0 }], []);
    observeHour(v.S, v.st, [1, 2].map(() => ({ ...scopeAt(v, at, { radar: 200 }), all: 0 })), []);
    const k = String(w.moon.id);
    const [i, one] = Object.entries(w.st.mapping![k]!)[0]!;
    expect(v.st.mapping![k]![i]).toBe(2 * one);
    const x = world();
    observeHour(x.S, x.st, [], []);
    expect(x.st.mapping).toBeUndefined();
  });
  it('a body one has been to is still seen from afar where nobody was; a finished one is left alone', () => {
    const w = world();
    const k = String(w.moon.id);
    w.st.known![k] = [0];
    delete w.st.sky![k];
    look(w, 10, () => under(w), { radar: 1000 });
    expect(mapped(w.st, w.moon).length).toBeGreaterThan(5);
    expect(mapped(w.st, w.moon)).not.toContain(0);
    w.st.mapped![k] = w.moon.sectors.slice(1).map((q) => q.index);
    delete w.st.mapping;
    look(w, 2, () => under(w), { radar: 1000 });
    expect(w.st.mapping?.[k]).toBeUndefined();
  });
});

describe('YERSEC-02 the view over a tile', () => {
  it('is read only, says what holds each body up, and the plan is no working observatory', () => {
    const w = world({ airless: false });
    const before = hashState(w.S);
    const f = plannedField(w.S, w.st, w.home.id, under(w))!;
    expect(f).toMatchObject({ standing: false, halt: null, eye: 'eye' });
    const m = f.targets.find((x) => x.id === w.moon.id)!;
    expect(m.total).toBe(w.n);
    expect(m.now.length).toBeLessThan(w.n / 2);
    if (f.sky.sun) expect(m.hold).toBe('day');
    const down = plannedField(w.S, w.st, w.home.id, (under(w) + Math.floor(w.home.sectors.length / 2)) % w.home.sectors.length)!;
    expect(down.targets.find((x) => x.id === w.moon.id)!.hold).toBe('horizon');
    // Instruments nobody has researched are there, locked.
    expect(f.eyes.find((x) => x.id === 'radar')).toMatchObject({ here: false, lock: expect.any(String) });
    expect(f.eyes.find((x) => x.id === 'eye')).toMatchObject({ here: true, lock: null });
    expect(hashState(w.S)).toBe(before);
  });
  it('the opening turns with the planet, and the tiles said to be seen are those the hour puts on the map', () => {
    const w = world();
    const at = under(w);
    const a = plannedField(w.S, w.st, w.home.id, at, 'radar')!;
    const b = plannedField({ ...w.S, tick: w.S.tick + 120 }, w.st, w.home.id, at, 'radar')!;
    expect(a.up).not.toBe(b.up);
    const w2 = world();
    w2.S.tick = w.S.tick;
    observeHour(w2.S, w2.st, [{ body: w2.home, sector: at, all: 0, tools: { radar: 1000 } }], []);
    const k = String(w.moon.id);
    const did = [...Object.keys(w2.st.mapping?.[k] ?? {}).map(Number), ...mapped(w2.st, w2.moon)].sort((x, y) => x - y);
    expect(did.length).toBeGreaterThan(0);
    expect(a.targets.find((x) => x.id === w.moon.id)!.now).toEqual(did);
  });
  it('a hidden body is neither named nor betrayed: the view is the same with and without it, even when it covers the moon', () => {
    const w = world();
    const at = under(w);
    const pos = bodyPositions(w.S.bodies, timeAt(w.S.tick));
    const with_ = plannedField(w.S, w.st, w.home.id, at, 'radar')!;
    // A second moon of the same way, nearer and large: nobody has found it (declared).
    const hider = { ...structuredClone(w.moon), id: 7777, name: 'Gizli', radiusKm: w.moon.radiusKm, orbit: { ...w.moon.orbit!, radiusKm: w.moon.orbit!.radiusKm * 0.6 } } as Body;
    const S2: GameState = { ...w.S, bodies: [...w.S.bodies, hider] };
    expect(pos.size).toBe(w.S.bodies.length);
    expect(plannedField(S2, w.st, w.home.id, at, 'radar')).toEqual(with_);
    expect(JSON.stringify(plannedField(S2, w.st, w.home.id, at, 'radar'))).not.toMatch(/7777|Gizli/);
    // What is really seen is another matter: behind it nothing of the moon goes on the map.
    const st2 = structuredClone(w.st);
    observeHour(S2, st2, [{ body: w.home, sector: at, all: 0, tools: { radar: 1000 } }], []);
    expect(st2.mapping?.[String(w.moon.id)]).toBeUndefined();
    expect(mapped(st2, w.moon)).toEqual([]);
    expect(JSON.stringify(projectState({ ...S2, states: [st2, ...w.S.states.slice(1)] }, w.st.id))).not.toMatch(/7777|Gizli/);
  });
  it('below a measured orbit only a rough direction is told, and no tiles', () => {
    const w = world();
    const k = String(w.moon.id);
    w.st.sky![k] = { level: 1, progress: 0 };
    const f = skyField(w.S, w.st, { bodyId: w.home.id, sector: under(w), eye: 'telescope', standing: true })!;
    expect(f.targets.find((x) => x.id === w.moon.id)).toMatchObject({ name: null, approx: true, total: 0, now: [], mapped: 0 });
  });
  it('is drawn small when nothing is chosen, in full for the plan, and marks only tiles of a known way', () => {
    const w = world();
    const f = plannedField(w.S, w.st, w.home.id, under(w), 'radar')!;
    const ctx = new Proxy({} as Record<string, unknown>, { get: (t, k: string) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 30 }) : () => undefined), set: (t, k: string, v) => ((t[k] = v), true) }) as unknown as CanvasRenderingContext2D;
    const cam = new Camera();
    cam.resize(863, 360);
    const layout = layoutSystem(w.S, timeAt(w.S.tick));
    const h = layout.get(w.home.id)!;
    cam.cx = h.x;
    cam.cy = h.y;
    cam.zoom = 120 / h.r;
    const place = { cam, layout, ground: () => 1, hidden: () => false };
    const got = drawSky(ctx, w.S, place, { plan: f, activity: false, viewer: w.st.id, selected: null })!;
    expect(got.fans).toBe(1);
    expect(got.targets).toBeGreaterThan(0);
    expect(drawSky(ctx, w.S, place, { plan: null, activity: false, viewer: w.st.id, selected: null })).toBeNull();
    expect(standingFields(w.S, w.st, w.home.id, null)).toEqual([]);
  });
});

describe('YERSEC-03 records', () => {
  it('belong to one player, survive a save in the middle of the work, and go on the same', () => {
    const w = world();
    w.moon.climate!.pressureMbar = 0;
    look(w, 1, () => under(w), { radar: 300 });
    const [me, rival] = [w.S.states[0]!, w.S.states[1]!];
    expect(me.mapping).toBeDefined();
    expect(rival.mapping).toBeUndefined();
    const foreign = projectState(w.S, rival.id);
    expect(foreign.states.find((q) => q.id === me.id)).not.toHaveProperty('mapping');
    expect(projectState(w.S, me.id).states.find((q) => q.id === me.id)).toHaveProperty('mapping');
    const back = loadSave(createSave(w.S, []));
    expect(hashState(back.state)).toBe(hashState(w.S));
    const v: W = { ...w, S: back.state, st: back.state.states[0]!, home: back.state.bodies.find((b) => b.id === w.home.id)!, moon: back.state.bodies.find((b) => b.id === w.moon.id)! };
    for (const q of [w, v]) look(q, 6, () => under(q), { radar: 700 });
    expect(hashState(v.S)).toBe(hashState(w.S));
  });
});

describe('UZA1.1 a real save of UZAY-ARAÇ-1 (v28, 27 natural days of two AI states, 87fb7cd)', () => {
  const text = readFileSync('tests/fixtures/save-v28-uza1-species.json', 'utf8');
  it('keeps everything on the map, opens nothing, and two loads go on the same; new tiles then need their hours', () => {
    const old = JSON.parse(text) as { version: number; state: GameState };
    expect(old.version).toBe(28);
    const a = loadSave(text);
    expect([a.migratedFrom, a.state.schema]).toEqual([28, 31]);
    expect(validateState(a.state)).toEqual([]);
    a.state.states.forEach((st, i) => {
      expect(st.mapped).toEqual(old.state.states[i]!.mapped);
      expect(st.mapping).toBeUndefined();
      expect(st.sky).toEqual(old.state.states[i]!.sky);
      expect(st.life).toEqual(old.state.states[i]!.life);
    });
    const [x, y] = [new Session(a.state), new Session(loadSave(text).state)];
    x.run(3 * 1440);
    y.run(1440);
    const z = new Session(loadSave(createSave(y.state, [])).state);
    z.run(2 * 1440);
    expect(z.hash()).toBe(x.hash());
    x.state.states.forEach((st, i) => {
      for (const [k, list] of Object.entries(old.state.states[i]!.mapped ?? {})) expect(st.mapped![k]).toEqual(expect.arrayContaining(list));
    });
  });
  it('switched off, broken or without power it sees nothing: the way it could look stays told, the map stands still', () => {
    const site = (S: GameState) => {
      const st = S.states[0]!;
      const col = st.life!.colonies[0]!;
      const all = standingFields(S, st, col.bodyId, null);
      return { st, f: all[0]!, secs: all.map((f) => S.bodies.find((b) => b.id === f.bodyId)!.sectors[f.sector]!), halts: [...new Set(all.map((f) => f.halt))] };
    };
    const count = (st: PoliticalState) => Object.values(st.mapped ?? {}).reduce((a, l) => a + l.length, 0) * MAP_WORK + Object.values(st.mapping ?? {}).reduce((a, m) => a + Object.values(m).reduce((x, y) => x + y, 0), 0);
    // Declared: what the moon's map holds is taken away, so that there is something to see again; days pass so that nights come.
    const run = (stop?: (sec: ReturnType<typeof site>['secs'][number]) => void) => {
      const s = new Session(loadSave(text).state);
      const { st, secs } = site(s.state);
      const own = String(st.life!.colonies[0]!.bodyId);
      st.mapped = Object.fromEntries(Object.entries(st.mapped!).filter(([k]) => k === own));
      const stopAll = () => secs.forEach((q) => stop?.(q));
      stopAll();
      const c0 = count(st);
      let halt: (string | null)[] = [];
      for (let h = 0; h < 72; h++) {
        stopAll();
        s.run(60);
        halt = site(s.state).halts;
      }
      return { gain: count(st) - c0, halt, eyes: site(s.state).f.eyes.length };
    };
    expect(run().gain).toBeGreaterThan(0);
    const off = run((sec) => {
      for (const c of sec.macro!) for (const m of c.modules) if (m.type === 'observatory') m.off = true;
      project(sec);
    });
    expect(off).toMatchObject({ gain: 0, halt: ['off'] });
    const broken = run((sec) => void (sec.damage = 1000));
    expect(broken).toMatchObject({ gain: 0, halt: ['broken'] });
    expect(broken.eyes).toBeGreaterThan(1);
  }, 60_000);
});
