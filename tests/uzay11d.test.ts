/** UZAY-ARAÇ-1.1 D (YERSEC-04): buildings and units of others as last really seen; nothing of what became of them. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawTraces, hitTrace, traceLines, traceMarks, tracesOf } from '../src/app/traces';
import { Camera } from '../src/app/camera';
import { layoutSystem } from '../src/app/scale';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { wrapTurns } from '../src/sim/dmath';
import { knowsFn } from '../src/sim/knowledge';
import { capSites, lookAt, SITE_BITS, SITES_CAP } from '../src/sim/lastSeen';
import { newComplex, project } from '../src/sim/macro';
import { bodyPositions, timeAt } from '../src/sim/orbit';
import { hashState, Session } from '../src/sim/session';
import { sightFn, updateSeen } from '../src/sim/sight';
import { MAP_REACH, observeHour } from '../src/sim/sky';
import { faceOf, UNSEEN } from '../src/sim/skyFace';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { Body, GameState, PoliticalState, Unit } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

/** Two players on one world. Declared: the first one's scout stands next to the other's tile, on explored ground. */
function world() {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'c', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, stateCount: 2, meteorsPerDay: 0 });
  s.tick();
  const S = s.state;
  const [me, foe] = [S.states[0]!, S.states[1]!];
  // The AI species has its own home: the rival gets a tile with a complex on the player's world (declared).
  const home = S.bodies.find((b) => b.id === S.species[me.speciesIndex]!.homeBodyId)!;
  const n = home.sectors.length;
  const mine = home.sectors.filter((q) => q.owner === me.id).map((q) => q.index);
  const at = (mine[0]! + Math.floor(n / 2)) % n;
  const sec = home.sectors[at]!;
  sec.owner = foe.id;
  build(S, home, at, 2);
  const u = S.units.find((q) => q.owner === me.id && q.kind === 'scout')!;
  const go = (i: number) => {
    u.angle = wrapTurns((i + 0.5) / n);
    u.targetAngle = null;
    u.explore = false;
    u.status = 'idle';
    for (let k = -2; k <= 2; k++) know(me, home, (((i + k) % n) + n) % n);
  };
  return { s, S, me, foe, home, n, at, sec, u, go, away: mine[0]! };
}
type W = ReturnType<typeof world>;
function build(S: GameState, b: Body, i: number, width: number): void {
  const sec = b.sectors[i]!;
  const c = newComplex(S, b, sec, 'industry', [0, width], true);
  c.modules = [{ id: S.nextId++, type: 'workshop', units: 1 } as never];
  if (!(sec.macro ?? []).includes(c)) (sec.macro ??= []).push(c);
  project(sec);
}
function know(st: PoliticalState, b: Body, i: number): void {
  const k = String(b.id);
  st.known![k] = [...new Set([...(st.known![k] ?? []), i])].sort((x, y) => x - y);
}
const hour = (w: W) => {
  w.S.tick += 60;
  updateSeen(w.S);
};
const sites = (w: W, st = w.me) => st.sites?.[String(w.home.id)] ?? [];
const marks = (w: W) => tracesOf(w.S, w.me.id, sightFn(w.S, w.me.id), knowsFn(w.S, w.me.id));

describe('YERSEC-04 buildings of others', () => {
  it('nothing is remembered of what was never seen, nor of ground in sight that is not explored', () => {
    const w = world();
    hour(w);
    expect(w.me.sites).toBeUndefined();
    expect(marks(w).filter((t) => t.site)).toEqual([]);
    // Near it, but the tile itself is not on the map: no icon today, and no record either.
    w.go(w.at);
    const k = String(w.home.id);
    w.me.known![k] = w.me.known![k]!.filter((i) => i !== w.at);
    hour(w);
    expect(sites(w)).toEqual([]);
  });
  it('in sight the thing itself, out of sight its last known place, kind, owner and hour', () => {
    const w = world();
    w.go(w.at);
    hour(w);
    expect(sites(w)).toEqual([{ sector: w.at, slot: 0, width: 2, family: 'industry', owner: w.foe.id, tick: w.S.tick }]);
    expect(marks(w).filter((t) => t.site)).toEqual([]);
    const when = w.S.tick;
    w.go(w.away);
    for (let i = 0; i < 5; i++) hour(w);
    expect(sites(w)[0]!.tick).toBe(when);
    const [t] = marks(w).filter((q) => q.site);
    expect(t).toMatchObject({ bodyId: w.home.id, sector: w.at });
    const text = traceLines(w.S, t!).join(' ');
    expect(text).toMatch(/mevcut durum bilinmiyor/);
    expect(text).toMatch(/5 sa önce/);
    expect(text).toContain(w.foe.name);
    // Ground once explored stays explored; the rival remembers nothing of it.
    expect(w.me.known![String(w.home.id)]).toContain(w.at);
    expect(w.foe.sites?.[String(w.home.id)]?.some((r) => r.owner === w.foe.id) ?? false).toBe(false);
    expect(validateState(w.S).filter((e) => /sites|records of buildings/.test(e))).toEqual([]);
  });
  it('damage, a new owner, another building or its end out of sight change neither record nor view', () => {
    for (const change of [
      (w: W) => void (w.sec.damage = 900),
      (w: W) => void (w.sec.owner = null),
      (w: W) => void build(w.S, w.home, w.at, 1),
      (w: W) => {
        delete w.sec.macro;
        w.sec.buildings = {};
        w.sec.owner = null;
      },
    ]) {
      const w = world();
      w.go(w.at);
      hour(w);
      w.go(w.away);
      hour(w);
      const before = [structuredClone(w.me.sites), JSON.stringify(projectState(w.S, w.me.id).bodies.find((b) => b.id === w.home.id)!.sectors[w.at])];
      change(w);
      updateSeen(w.S);
      expect([w.me.sites, JSON.stringify(projectState(w.S, w.me.id).bodies.find((b) => b.id === w.home.id)!.sectors[w.at])]).toEqual(before);
      // What the text says comes from the record alone.
      expect(traceLines(w.S, marks(w).find((t) => t.site)!).join(' ')).not.toMatch(/900|Hasar|sahipsiz/i);
    }
  });
  it('another real look puts it right: grown, taken over, or gone', () => {
    const w = world();
    w.go(w.at);
    hour(w);
    w.go(w.away);
    hour(w);
    w.sec.macro = [];
    build(w.S, w.home, w.at, 3);
    hour(w);
    expect(sites(w)[0]!.width).toBe(2);
    w.go(w.at);
    hour(w);
    expect(sites(w)).toEqual([expect.objectContaining({ width: 3, tick: w.S.tick })]);
    w.go(w.away);
    delete w.sec.macro;
    w.sec.buildings = {};
    w.sec.owner = null;
    hour(w);
    expect(marks(w).filter((t) => t.site)).toHaveLength(1);
    w.go(w.at);
    hour(w);
    expect(w.me.sites).toBeUndefined();
    // Taken by the player: it is no memory any more.
    w.sec.owner = w.foe.id;
    build(w.S, w.home, w.at, 1);
    hour(w);
    expect(sites(w)).toHaveLength(1);
    w.sec.owner = w.me.id;
    hour(w);
    expect(w.me.sites).toBeUndefined();
  });
  it('belongs to one player: the other neither gets the records nor learns that there are any', () => {
    const w = world();
    w.go(w.at);
    hour(w);
    w.go(w.away);
    hour(w);
    const mine = projectState(w.S, w.me.id);
    expect(mine.states.find((q) => q.id === w.me.id)!.sites).toEqual(w.me.sites);
    const his = projectState(w.S, w.foe.id);
    expect(his.states.find((q) => q.id === w.me.id)).not.toHaveProperty('sites');
    const sec = mine.bodies.find((b) => b.id === w.home.id)!.sectors[w.at]!;
    expect([sec.owner, sec.buildings, sec.damage, (sec as { macro?: unknown }).macro]).toEqual([null, null, null, undefined]);
    // No id of the building travels with the record.
    expect(Object.keys(w.me.sites![String(w.home.id)]![0]!).sort()).toEqual(['family', 'owner', 'sector', 'slot', 'tick', 'width']);
  });
  it('survives a save, goes on the same, and refuses broken records', () => {
    const w = world();
    w.go(w.at);
    hour(w);
    w.go(w.away);
    hour(w);
    const a = structuredClone(w.S);
    // (Only the fields of this memory: the tile above was given, not founded.)
    expect(JSON.parse(createSave(a, [])).state.states[0].sites).toEqual(w.me.sites);
    const real = loadSave(readFileSync('tests/fixtures/save-v28-uza1-species.json', 'utf8')).state;
    const me = real.states[0]!;
    const foe = real.states[1]!;
    const body = real.bodies.find((b) => b.sectors.some((q) => q.owner === foe.id && q.macro?.length))!;
    const tile = body.sectors.find((q) => q.owner === foe.id && q.macro?.length)!.index;
    lookAt(me, body, [tile], real.tick);
    expect(me.sites![String(body.id)]!.length).toBeGreaterThan(0);
    expect(validateState(real)).toEqual([]);
    const x = new Session(structuredClone(real));
    const y = new Session(loadSave(createSave(real, [])).state);
    expect(y.hash()).toBe(x.hash());
    x.run(1440);
    y.run(1440);
    expect(y.hash()).toBe(x.hash());
    expect(x.state.states[0]!.sites).toEqual(me.sites);
    const k = String(body.id);
    for (const bad of [{ owner: me.id }, { owner: 99999 }, { sector: 9999 }, { slot: 3 }, { width: 0 }, { tick: real.tick + 1 }, { family: 'toString' }]) {
      const c = structuredClone(real);
      Object.assign(c.states[0]!.sites![k]![0]!, bad);
      expect(validateState(c).some((e) => /records of buildings/.test(e)), JSON.stringify(bad)).toBe(true);
    }
  });
  it('keeps to a bounded number, the oldest go first', () => {
    const w = world();
    w.me.sites = { [String(w.home.id)]: Array.from({ length: SITES_CAP + 20 }, (_, i) => ({ sector: Math.floor(i / 3), slot: i % 3, width: 1, family: 'mine' as const, owner: w.foe.id, tick: i })) };
    capSites(w.me);
    const left = sites(w);
    expect(left).toHaveLength(SITES_CAP);
    expect(Math.min(...left.map((r) => r.tick))).toBe(20);
  });
});

describe('YERSEC-04 units of others', () => {
  const foeUnit = (w: W): Unit => {
    const u = { ...structuredClone(w.u), id: w.S.nextId++, owner: w.foe.id } as Unit;
    w.S.units.push(u);
    return u;
  };
  it('stay where they were last seen while they move on or are lost; seen elsewhere it is one record', () => {
    const w = world();
    const u = foeUnit(w);
    u.angle = wrapTurns((w.at + 0.5) / w.n);
    w.go(w.at);
    hour(w);
    const seen = structuredClone(w.me.seen![String(u.id)]!);
    w.go(w.away);
    u.angle = wrapTurns((w.at + 20.5) / w.n);
    hour(w);
    expect(w.me.seen![String(u.id)]).toEqual(seen);
    expect(marks(w).filter((t) => t.unit)).toHaveLength(1);
    expect(marks(w).find((t) => t.unit)!.sector).toBe(w.at);
    // Found again elsewhere: the old mark goes, no second one.
    w.go((w.at + 20) % w.n);
    hour(w);
    expect(Object.keys(w.me.seen!)).toEqual([String(u.id)]);
    expect(marks(w).filter((t) => t.unit)).toEqual([]);
    w.go(w.away);
    w.S.units = w.S.units.filter((q) => q.id !== u.id);
    hour(w);
    expect(marks(w).filter((t) => t.unit)).toHaveLength(1);
    w.go((w.at + 20) % w.n);
    hour(w);
    expect(w.me.seen?.[String(u.id)]).toBeUndefined();
  });
});

describe('YERSEC-04 from afar', () => {
  const far = () => {
    const w = world();
    w.home.atmosphereKm = 0;
    const moon = w.S.bodies.find((b) => b.orbit?.parentId === w.home.id)!;
    moon.climate!.pressureMbar = 0;
    for (const b of w.S.bodies) if (b.kind !== 'star' && b.id !== w.home.id) w.me.sky![String(b.id)] = { level: 3, progress: 0 };
    const star = w.S.bodies.find((b) => b.kind === 'star')!;
    const face = (i: number) => faceOf(bodyPositions(w.S.bodies, timeAt(w.S.tick)), { body: w.home, sector: i }, moon, star, w.S.bodies, timeAt(w.S.tick), 0.9999);
    const from = w.home.sectors.map((q) => q.index).sort((a, b) => face(b).n - face(a).n)[0]!;
    const f = face(from);
    // The hardest tile still in view and one that is not, both with a building of the rival (declared).
    const inView = f.hard.indexOf(Math.min(...[...f.hard]));
    const hidden = f.hard.indexOf(UNSEEN);
    for (const i of [inView, hidden]) {
      moon.sectors[i]!.owner = w.foe.id;
      build(w.S, moon, i, 1);
    }
    return { ...w, moon, from, f, inView, hidden };
  };
  it('a map of the ground is no list of buildings: only an instrument that resolves far more makes one out, and only where it looks', () => {
    const w = far();
    const k = String(w.moon.id);
    const hard = w.f.hard[w.inView]!;
    expect(MAP_REACH.eye - hard).toBeLessThan(SITE_BITS);
    expect(MAP_REACH.radar - hard).toBeGreaterThanOrEqual(SITE_BITS);
    for (let i = 0; i < 6; i++) observeHour(w.S, w.me, [{ body: w.home, sector: w.from, all: 1000, tools: {} }], []);
    expect(w.me.sites?.[k]).toBeUndefined();
    observeHour(w.S, w.me, [{ body: w.home, sector: w.from, all: 0, tools: { radar: 1000 } }], []);
    expect(w.me.sites![k]!.map((r) => r.sector)).toEqual([w.inView]);
    // This hour it is a sight from afar, later a memory; the body itself stays one nobody has been to.
    const list = marks(w).filter((t) => t.site);
    expect(traceLines(w.S, list[0]!).join(' ')).toMatch(/uzaktan seçti/);
    w.S.tick += 120;
    expect(traceLines(w.S, marks(w).find((t) => t.site)!).join(' ')).toMatch(/mevcut durum bilinmiyor/);
    expect(projectState(w.S, w.me.id).bodies.some((b) => b.id === w.moon.id)).toBe(false);
    expect(JSON.stringify(projectState(w.S, w.me.id).sky)).not.toMatch(/industry|workshop/);
  });
  it('the next look from afar finds it gone', () => {
    const w = far();
    const look = () => observeHour(w.S, w.me, [{ body: w.home, sector: w.from, all: 0, tools: { radar: 1000 } }], []);
    look();
    expect(w.me.sites).toBeDefined();
    delete w.moon.sectors[w.inView]!.macro;
    w.moon.sectors[w.inView]!.buildings = {};
    w.moon.sectors[w.inView]!.owner = null;
    expect(w.me.sites).toBeDefined();
    look();
    expect(w.me.sites?.[String(w.moon.id)]).toBeUndefined();
  });
});

describe('YERSEC-04 on the map', () => {
  it('marks stand at the remembered place, share one when crowded, vanish far off, and are found by a finger', () => {
    const w = world();
    build(w.S, w.home, w.at, 1);
    w.go(w.at);
    hour(w);
    w.go(w.away);
    hour(w);
    const list = marks(w);
    expect(list.filter((t) => t.site).length).toBe(2);
    const ctx = new Proxy({} as Record<string, unknown>, { get: (t, k: string) => (k in t ? t[k] : () => undefined), set: (t, k: string, v) => ((t[k] = v), true) }) as unknown as CanvasRenderingContext2D;
    const cam = new Camera();
    cam.resize(863, 360);
    const layout = layoutSystem(w.S, timeAt(w.S.tick));
    const h = layout.get(w.home.id)!;
    cam.cx = h.x;
    cam.cy = h.y;
    const at = (r: number) => {
      cam.zoom = r / h.r;
      return drawTraces(ctx, w.S, list, new Map(), { cam, layout, ground: () => 1, hidden: () => false });
    };
    const mid = at(120);
    expect(mid.things).toBe(list.length);
    expect(mid.marks).toBeLessThan(mid.things);
    const m = traceMarks()[0]!;
    expect(hitTrace({ x: m.x + 8, y: m.y })!.list.length).toBe(m.list.length);
    expect(at(20)).toEqual({ marks: 0, things: 0 });
    expect(hitTrace({ x: m.x, y: m.y })).toBeNull();
    const before = hashState(w.S);
    at(120);
    expect(hashState(w.S)).toBe(before);
  });
});
