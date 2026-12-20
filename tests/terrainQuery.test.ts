// F2.1-03: one terrain query for drawing, picking, anchoring and craters.
import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/sim/worldgen';
import { Session } from '../src/sim/session';
import { bodyToWorldAngle, hasSea, terrainAt, terrainAtWorld, worldToBodyAngle } from '../src/sim/terrainQuery';
import { isOcean, sectorOf } from '../src/sim/coords';
import { createSave, loadSave } from '../src/persist/save';
import { bodyProfile, heightFactor, surfaceFactor } from '../src/app/relief';
import type { Body, GameState } from '../src/sim/types';
import { testConfig } from './helpers';

const homeOf = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;

describe('terrain query (F2.1-03)', () => {
  const w = createWorld(testConfig({ seed: 'relief', meteorsPerDay: 0 }));
  const home = homeOf(w);

  it('never contradicts the simulation: liquid exactly where the sector is ocean, ground below the liquid there', () => {
    for (let k = 0; k < 4096; k++) {
      const q = terrainAt(home, k / 4096);
      const sec = home.sectors[q.sector]!;
      expect(q.sector).toBe(sectorOf(k / 4096, home.sectors.length));
      expect(q.liquid).toBe(isOcean(home, sec));
      if (q.liquid) {
        expect(q.solidM!).toBeLessThan(home.seaLevelM);
        expect(q.depthM).toBe(home.seaLevelM - q.solidM!);
        expect(q.liquidTopM).toBe(home.seaLevelM);
      } else {
        expect(q.solidM!).toBeGreaterThan(home.seaLevelM);
        expect([q.depthM, q.liquidTopM]).toEqual([0, null]);
      }
    }
  });

  it('has real relief: mountains, coasts and deep liquid differ by kilometres', () => {
    const qs = Array.from({ length: 2048 }, (_, k) => terrainAt(home, k / 2048));
    const land = qs.filter((q) => !q.liquid).map((q) => q.solidM!);
    const deep = qs.filter((q) => q.liquid).map((q) => q.depthM);
    expect(Math.max(...land) - home.seaLevelM).toBeGreaterThan(2000);
    expect(Math.max(...deep)).toBeGreaterThan(1500);
    // Jagged at close range: neighbouring samples are not all equal (micro-relief).
    const steps = new Set(land.slice(0, 200).map((v, i, a) => Math.sign(v - (a[i - 1] ?? v))));
    expect(steps.size).toBeGreaterThan(1);
  });

  it('is continuous across the 0/360 seam and identical for every caller', () => {
    const a = terrainAt(home, 0);
    const b = terrainAt(home, 1 - 1e-9);
    expect(Math.abs(a.solidM! - b.solidM!)).toBeLessThan(25);
    expect(terrainAt(home, 1.25)).toEqual(terrainAt(home, 0.25));
    expect(terrainAt(home, -0.25)).toEqual(terrainAt(home, 0.75));
  });

  it('world <-> body angles follow rotation and spin direction (both spins)', () => {
    for (const spin of [1, -1] as const) {
      const b: Body = { ...home, spin };
      for (const t of [0, 12345, 9.9e6]) {
        for (const wa of [0, 0.1, 0.5, 0.999]) {
          const ba = worldToBodyAngle(b, wa, t);
          expect(bodyToWorldAngle(b, ba, t)).toBeCloseTo(wa, 9);
          expect(terrainAtWorld(b, wa, t).sector).toBe(sectorOf(ba, b.sectors.length));
        }
      }
    }
  });

  it('gas giants have no solid ground (no fake surface)', () => {
    const gas = w.bodies.find((b) => b.surfaceKind === 'gas');
    if (gas) {
      const q = terrainAt(gas, 0.3);
      expect([q.solidM, q.liquidTopM, q.liquid]).toEqual([null, null, false]);
      expect(surfaceFactor(gas, 0.3)).toBe(1);
    }
    const star = w.bodies.find((b) => b.kind === 'star')!;
    expect(terrainAt(star, 0.1).solidM).toBeNull();
  });

  it('craters (also in liquid) are local, persistent and survive save/load', () => {
    const s = new Session(createWorld(testConfig({ seed: 'relief', meteorsPerDay: 0 })));
    const b = homeOf(s.state);
    const liquidSec = b.sectors.find((x) => isOcean(b, x))!;
    const angle = (liquidSec.index + 0.5) / b.sectors.length;
    const before = terrainAt(b, angle);
    b.craters.push({ id: 999999, meteorId: 0, tick: 0, angle, radiusKm: 400, depthM: 1200 });
    const after = terrainAt(b, angle);
    expect(after.solidM!).toBeLessThan(before.solidM!);
    expect(after.liquid).toBe(true);
    // Local: far away nothing changes.
    expect(terrainAt(b, angle + 0.5)).toEqual(terrainAt({ ...b, craters: [] }, angle + 0.5));
    const loaded = loadSave(createSave(s.state, s.log)).state;
    expect(terrainAt(homeOf(loaded), angle)).toEqual(after);
  });

  it('the visual profile is the terrain query with a bounded exaggeration (LOD-sampled, cached)', () => {
    const p = bodyProfile(home, 512);
    expect(bodyProfile(home, 512)).toBe(p);
    for (let k = 0; k < 512; k++) {
      const q = terrainAt(home, k / 512);
      expect(p.solid[k]).toBeCloseTo(heightFactor(home, q.solidM!), 5);
      expect(p.liquid[k]).toBe(q.liquid ? 1 : 0);
      expect(p.top[k]).toBeGreaterThanOrEqual(p.solid[k]! - 1e-6);
      expect(Math.abs(p.solid[k]! - 1)).toBeLessThanOrEqual(0.0394);
    }
    expect(hasSea(home)).toBe(true);
  });
});
