// F1.0-04: persistent impacts drawn exactly once, star-relative day/night,
// smooth camera transitions; presentation never touches the simulation.
import { describe, expect, it } from 'vitest';
import { CameraFlight, easeInOut } from '../src/app/camera';
import { nearestStarDir } from '../src/app/render';
import { layoutSystem, visualRadius } from '../src/app/scale';
import { starDistanceAu, terrainModel } from '../src/app/terrain';
import { createSave, loadSave } from '../src/persist/save';
import { hashState, Session } from '../src/sim/session';
import type { Body, GameState } from '../src/sim/types';
import { testConfig } from './helpers';

const modelOf = (s: GameState, b: Body) => terrainModel(b, s.config.seed, starDistanceAu(b, s.bodies), b.sectors.some((x) => x.population > 0));

describe('persistent impacts in the organic terrain (F1.0-04)', () => {
  it('every simulated crater is drawn exactly once, stays across frames and save/load, and drawing never changes the state', () => {
    const s = Session.fromConfig(testConfig({ seed: 'storm', meteorsPerDay: 400, maxMoonsPerPlanet: 2 }));
    s.run(4000);
    const withCraters = s.state.bodies.filter((b) => b.craters.length > 0);
    expect(withCraters.length).toBeGreaterThan(0);
    const before = s.hash();
    const loaded = loadSave(createSave(s.state, s.log)).state;
    for (const b of withCraters) {
      const m1 = modelOf(s.state, b);
      const m2 = modelOf(s.state, b);
      const m3 = modelOf(loaded, loaded.bodies.find((x) => x.id === b.id)!);
      // One drawn crater per simulated crater: no duplicates, none lost.
      expect(m1.craters.length).toBe(b.craters.length);
      expect(new Set(b.craters.map((c) => c.id)).size).toBe(b.craters.length);
      expect(m2.craters).toEqual(m1.craters);
      expect(m3.craters).toEqual(m1.craters);
      expect(m3.signature).toBe(m1.signature);
    }
    expect(s.hash()).toBe(before);
    // Further ticks without new impacts do not add craters (no repeated application).
    const counts = s.state.bodies.map((b) => b.craters.length);
    const impacts = s.state.impacts.length;
    s.run(50);
    if (s.state.impacts.length === impacts) expect(s.state.bodies.map((b) => b.craters.length)).toEqual(counts);
  }, 60000);
});

describe('star-relative day/night (F1.0-04)', () => {
  it('the lit hemisphere faces the star for every body at every time, and moves with the orbit', () => {
    const s = Session.fromConfig(testConfig({ seed: 'daynight' })).state;
    const stars = s.bodies.filter((b) => b.kind === 'star');
    const seen = new Set<string>();
    for (const t of [0, 3600 * 24 * 10, 3600 * 24 * 100]) {
      const layout = layoutSystem(s, t);
      for (const b of s.bodies.filter((x) => x.kind !== 'star')) {
        const vis = layout.get(b.id)!;
        const star = layout.get(stars[0]!.id)!;
        const light = nearestStarDir(vis, stars.map((x) => layout.get(x.id)!));
        // Lit side is -light; it must point at the star.
        const dx = star.x - vis.x;
        const dy = star.y - vis.y;
        const l = Math.hypot(dx, dy);
        expect(-(light.x * dx + light.y * dy) / l).toBeGreaterThan(0.999);
        if (b.id === s.homeBodyId) seen.add(`${light.x.toFixed(3)},${light.y.toFixed(3)}`);
      }
    }
    expect(seen.size).toBe(3);
  });
});

describe('smooth camera transitions (F1.0-04)', () => {
  it('easing is monotonic with fixed endpoints', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 12);
    let prev = -1;
    for (let i = 0; i <= 100; i++) {
      const v = easeInOut(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('a flight ends exactly on a moving target, zoom changes geometrically and monotonically', () => {
    const f = new CameraFlight({ cx: -500, cy: 200, zoom: 0.5 }, 50, 1000, 600);
    const target = (now: number) => ({ x: 100 + now * 0.01, y: -40 });
    let z = 0.5;
    for (let now = 1000; now <= 1600; now += 50) {
      const { view } = f.at(now, target(now));
      expect(view.zoom).toBeGreaterThanOrEqual(z);
      z = view.zoom;
    }
    expect(f.at(1300, target(1300)).view.zoom).toBeCloseTo(Math.sqrt(0.5 * 50), 9);
    const end = f.at(1600, target(1600));
    expect(end.done).toBe(true);
    expect(end.view).toEqual({ cx: target(1600).x, cy: -40, zoom: 50 });
    expect(f.at(1000, target(1000)).view).toEqual({ cx: -500, cy: 200, zoom: 0.5 });
  });

  it('zero duration (reduced motion) is an instant cut', () => {
    const f = new CameraFlight({ cx: 0, cy: 0, zoom: 1 }, 4, 0, 0);
    expect(f.at(0, { x: 7, y: 8 })).toEqual({ view: { cx: 7, cy: 8, zoom: 4 }, done: true });
  });
});

describe('visual and physical scale stay separate (F1.0-04)', () => {
  it('visual radii and orbits are presentation; simulated radii, orbits and hash are untouched by layout', () => {
    const s = Session.fromConfig(testConfig({ seed: 'scale' }));
    const h = hashState(s.state);
    const home = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
    const star = s.state.bodies.find((b) => b.kind === 'star')!;
    // Physical ratio star/planet radius is ~100; visual ratio is compressed for readability.
    expect(star.radiusKm / home.radiusKm).toBeGreaterThan(50);
    expect(visualRadius(star) / visualRadius(home)).toBeLessThan(star.radiusKm / home.radiusKm);
    for (let i = 0; i < 20; i++) layoutSystem(s.state, i * 1e5);
    expect(hashState(s.state)).toBe(h);
  });
});
