/** BİLİM-2 stage C: what the sky screen may say and draw (rules only; taps, pinch and pixels: e2e/b2.e2e.mjs). */
import { describe, expect, it } from 'vitest';
import { chartOf, holdText, newSkyUi, SKY_K, zoomSky } from '../src/app/skyPanel';
import { knownLayout } from '../src/app/skySpot';
import { layoutSystem, renderTime } from '../src/app/scale';
import { projectState } from '../src/net/view';
import { newComplex, newModule, project } from '../src/sim/macro';
import { findBody } from '../src/sim/orbit';
import { newResearch, TECHS } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { skyLevel } from '../src/sim/sky';
import { skyReport, type SkyHold } from '../src/sim/skyReport';
import { DEFAULT_SPECIES } from '../src/sim/species';
import type { FitId } from '../src/sim/types';
import { testConfig } from './helpers';

const world = (seed = 'gok-a') => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50_000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = findBody(s.state, col.bodyId)!;
  // Declared set-up: the technologies are known; what the sky holds is set by each test.
  st.research = newResearch(TECHS.filter((t) => ['C_OBSERVATION', 'C_OPTICS', 'C_ASTRONOMY', 'C_CELESTIAL'].includes(t.id)).map((t) => t.id), 'space');
  st.sky = {};
  st.skyPlan = {};
  return { s, st, col, body };
};
type W = ReturnType<typeof world>;
/** Declared set-up: an observatory stands on a tile. */
const stand = (w: W, fits: FitId[] = []) => {
  const sec = w.body.sectors.find((q) => q.owner === w.st.id && (q.macro ?? []).length < 3)!;
  const used = (sec.macro ?? []).flatMap((c) => Array.from({ length: c.width }, (_, k) => c.slot + k));
  const c = newComplex(w.s.state, w.body, sec, 'science', [[0, 1, 2, 3, 4, 5].find((k) => !used.includes(k))!, 1], true);
  c.modules.push({ ...newModule(w.body, sec, w.s.state.nextId++, 'observatory', 's', 1), ...(fits.length ? { fits } : {}) });
  project(sec);
  return { sec, mod: c.modules[0]! };
};
const planet = (w: W) => w.s.state.bodies.find((b) => b.kind === 'planet' && b.id !== w.body.id)!;

describe('BİLİM-2 C: the chart', () => {
  it('bodies nobody has found are not there: no shape, no name, no number', () => {
    const w = world();
    const ids = () => chartOf(w.s.state, w.st).bodies.map((b) => b.id);
    const before = ids();
    for (const b of w.s.state.bodies) expect(before.includes(b.id), b.name).toBe(skyLevel(w.st, b) > 0);
    expect(before).not.toContain(planet(w).id);
    w.st.sky![String(planet(w).id)] = { level: 2, progress: 0, seen: w.s.state.tick };
    expect(ids()).toHaveLength(before.length + 1);
  });
  it('a suspected moon says neither its name nor its kind', () => {
    const w = world('gok-ay');
    const c = chartOf(w.s.state, w.st).bodies.filter((b) => b.level === 1);
    for (const b of c) {
      expect(b.kind).toBe('unknown');
      expect(b.name).toBe('Bilinmeyen uydu');
      expect(b.orbit).toBeNull();
    }
  });
  it('a found body has a rough place with a band and no orbit; a measured one its orbit and no band', () => {
    const w = world();
    const p = planet(w);
    w.st.sky![String(p.id)] = { level: 2, progress: 0, seen: w.s.state.tick };
    const two = chartOf(w.s.state, w.st).bodies.find((b) => b.id === p.id)!;
    expect(two.orbit).toBeNull();
    expect(two.blur!.dr).toBeGreaterThan(0);
    expect(two.read).toBe(false);
    expect(two.x % 8).toBeCloseTo(0);
    w.st.sky![String(p.id)] = { level: 3, progress: 0 };
    const three = chartOf(w.s.state, w.st).bodies.find((b) => b.id === p.id)!;
    expect(three.orbit!.r).toBeGreaterThan(0);
    expect(three.blur).toBeNull();
  });
  it('map and chart draw an unmeasured body where it was last seen, a measured one where it is', () => {
    const w = world();
    const p = planet(w);
    const t0 = w.s.state.tick;
    const old = layoutSystem(w.s.state, renderTime({ tick: t0 }, 0)).get(p.id)!;
    w.st.sky![String(p.id)] = { level: 2, progress: 0, seen: t0 };
    w.s.state.tick += 60 * 24 * 20;
    const now = layoutSystem(w.s.state, renderTime(w.s.state, 0));
    const drawn = knownLayout(w.s.state, w.st.id, now).get(p.id)!;
    expect(Math.hypot(now.get(p.id)!.x - old.x, now.get(p.id)!.y - old.y)).toBeGreaterThan(0.5);
    expect([drawn.x, drawn.y]).toEqual([old.x, old.y]);
    w.st.sky![String(p.id)] = { level: 3, progress: 0 };
    expect(knownLayout(w.s.state, w.st.id, now)).toBe(now);
    // Nobody looks (spectator tools): nothing is moved.
    expect(knownLayout(w.s.state, null, now)).toBe(now);
  });
  it('a zoom keeps the point under the fingers and stays within its limits', () => {
    const u = newSkyUi();
    zoomSky(u, 4, 100, -50);
    const at = [(100 - u.x) / u.k, (-50 - u.y) / u.k];
    zoomSky(u, 6, 100, -50);
    expect((100 - u.x) / u.k).toBeCloseTo(at[0]!);
    expect((-50 - u.y) / u.k).toBeCloseTo(at[1]!);
    zoomSky(u, 999);
    expect(u.k).toBe(SKY_K.max);
    zoomSky(u, 0);
    expect(u.k).toBe(SKY_K.min);
    expect(Math.abs(u.x)).toBeLessThanOrEqual(500);
  });
});

describe('BİLİM-2 C: why a step waits', () => {
  it('names what is missing: no observatory, switched off, equipment, the plan', () => {
    const w = world();
    const p = planet(w);
    w.st.sky![String(p.id)] = { level: 2, progress: 0, seen: w.s.state.tick };
    const hold = () => skyReport(w.s.state, w.st).targets.find((t) => t.id === p.id)!.hold;
    expect(skyReport(w.s.state, w.st).sites).toHaveLength(0);
    expect(hold()).toEqual({ kind: 'none' });
    const { sec, mod } = stand(w);
    mod.off = true;
    project(sec);
    expect(skyReport(w.s.state, w.st).sites.map((s) => s.halt)).toEqual(['off']);
    expect(hold()).toEqual({ kind: 'halt', halt: 'off' });
    delete mod.off;
    project(sec);
    // A small far stone is beyond the bare observatory.
    const stone = w.s.state.bodies.filter((b) => b.kind === 'asteroid').sort((a, b) => a.radiusKm - b.radiusKm)[0]!;
    w.st.sky![String(stone.id)] = { level: 2, progress: 0, seen: w.s.state.tick };
    const r = skyReport(w.s.state, w.st);
    if (r.scopes.length) expect(r.targets.find((t) => t.id === stone.id)!.hold!.kind).toBe('tool');
    else expect(r.targets.find((t) => t.id === stone.id)!.hold!.kind).toBe('halt');
    w.st.skyPlan = { track: false };
    if (r.scopes.length) expect(hold()).toEqual({ kind: 'off' });
  });
  it('without the technology of observing the technology is named; the report tells only of known bodies', () => {
    const w = world();
    const p = planet(w);
    w.st.research = newResearch([], 'space');
    w.st.sky![String(p.id)] = { level: 2, progress: 0, seen: 0 };
    const r = skyReport(w.s.state, w.st);
    for (const t of r.targets) expect(skyLevel(w.st, findBody(w.s.state, t.id)!)).toBeGreaterThan(0);
    expect(r.targets.find((t) => t.id === p.id)!.hold!.kind).toMatch(/tech|none/);
  });
  it('every reason has its own plain words', () => {
    const all: Exclude<SkyHold, null>[] = [{ kind: 'tech', tech: 'C_ASTRONOMY' }, { kind: 'none' }, { kind: 'halt', halt: 'crew' }, { kind: 'halt', halt: 'power' }, { kind: 'halt', halt: 'broken' }, { kind: 'halt', halt: 'off' }, { kind: 'tool', tool: 'telescope' }, { kind: 'glare' }, { kind: 'behind' }, { kind: 'day' }, { kind: 'weather' }, { kind: 'horizon' }, { kind: 'off' }, { kind: 'arc', hours: 5 }];
    const words = all.map((h) => holdText(h));
    expect(new Set(words).size).toBe(all.length);
    for (const t of words) expect(t.length).toBeGreaterThan(8);
  });
});

describe('BİLİM-2 C: what goes over the net', () => {
  it('a moon found before its planet does not say the id of the planet', () => {
    let tried = 0;
    for (const seed of ['gok-a', 'gok-b', 'gok-c', 'gok-d']) {
      const w = world(seed);
      const moon = w.s.state.bodies.find((b) => b.kind === 'moon' && b.orbit?.parentId !== w.body.id);
      if (!moon) continue;
      tried++;
      const parent = moon.orbit!.parentId!;
      for (const level of [2, 3] as const) {
        w.st.sky = { [String(moon.id)]: { level, progress: 0, seen: w.s.state.tick } };
        const v = projectState(w.s.state, w.st.id);
        const seen = v.sky.find((b) => b.id === moon.id)!;
        expect(v.sky.some((b) => b.id === parent)).toBe(false);
        expect(seen.parentId).toBeNull();
        expect(seen.orbit?.parentId ?? null).toBeNull();
        w.st.sky[String(parent)] = { level: 2, progress: 0, seen: w.s.state.tick };
        expect(projectState(w.s.state, w.st.id).sky.find((b) => b.id === moon.id)!.parentId).toBe(parent);
      }
    }
    expect(tried).toBeGreaterThan(0);
  });
});
