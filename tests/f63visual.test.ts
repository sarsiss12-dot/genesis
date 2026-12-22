/** F6.3-06/07: legacy art pinning (KI-0062), vehicle material by base, smoothed silhouette. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { stampLegacyArt } from '../src/sim/sites';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';
import { vehicleMaterial } from '../src/app/vehicleArt';
import { smoothedAt } from '../src/app/render';
import { bodyProfile, profileSamples, reliefScale } from '../src/app/relief';

const world = (seed = 'f63a') => Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));

describe('F6.3-06 KI-0062 legacy site art', () => {
  it('fresh worlds store the builder profile on every owned site; a load is a no-op for them', () => {
    const s = world();
    const owned = s.state.bodies.flatMap((b) => b.sectors.filter((q) => q.owner !== null).flatMap((q) => q.sites ?? []));
    expect(owned.length).toBeGreaterThan(0);
    expect(owned.every((x) => x.art)).toBe(true);
    const h = hashState(s.state);
    const back = loadSave(createSave(s.state, s.log)).state;
    expect(hashState(back)).toBe(h);
  });
  it('pre-F6.3 sites (no art) get the owner = builder profile at load, so a later owner change keeps their look', () => {
    const s = world('f63a2');
    const ref = new Map<number, string>();
    for (const b of s.state.bodies)
      for (const q of b.sectors)
        for (const x of q.sites ?? []) {
          if (q.owner !== null) ref.set(x.id, JSON.stringify(x.art));
          delete x.art;
        }
    const back = loadSave(createSave(s.state, s.log)).state;
    let n = 0;
    for (const b of back.bodies)
      for (const q of b.sectors)
        for (const x of q.sites ?? [])
          if (ref.has(x.id)) {
            expect(JSON.stringify(x.art)).toBe(ref.get(x.id));
            n++;
          }
    expect(n).toBe(ref.size);
    // Simulated later capture: the stored profile is what the renderer draws, not the new owner's.
    const body = back.bodies.find((b) => b.sectors.some((q) => q.owner !== null && q.sites?.length))!;
    const sec = body.sectors.find((q) => q.owner !== null && q.sites?.length)!;
    const before = JSON.stringify(sec.sites!.map((x) => x.art));
    sec.owner = null;
    expect(stampLegacyArt(back)).toBe(0);
    expect(JSON.stringify(sec.sites!.map((x) => x.art))).toBe(before);
    // Determinism: two loads of the same legacy save hash the same.
    const text = createSave(s.state, s.log);
    expect(hashState(loadSave(text).state)).toBe(hashState(loadSave(text).state));
  });
});

describe('F6.3-06/07 vehicle material, smoothed silhouette', () => {
  it('base element picks a distinct material family; same inputs give the same palette', () => {
    for (const bio of [false, true]) {
      const pal = (['carbon', 'silicon', 'boron'] as const).map((b) => JSON.stringify(vehicleMaterial(bio, b, 200)));
      expect(new Set(pal).size).toBe(3);
      expect(JSON.stringify(vehicleMaterial(bio, 'silicon', 200))).toBe(pal[1]);
    }
    // No base (older callers) = carbon.
    expect(vehicleMaterial(false, undefined, 210)).toEqual(vehicleMaterial(false, 'carbon', 210));
  });
  it('the smoothed silhouette stays within 1/8 of the local second difference of the sampled terrain', () => {
    const s = world('f63a3');
    const body = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
    const r = 60000;
    const p = bodyProfile(body, profileSamples(r), reliefScale(r));
    let worst = 0;
    for (let k = 0; k < p.n; k++) worst = Math.max(worst, Math.abs(smoothedAt(p.solid, k) - p.solid[k]!) * r);
    const n = p.n;
    let bound = 0;
    for (let k = 0; k < n; k++) bound = Math.max(bound, (Math.abs(p.solid[(k + n - 1) % n]! - 2 * p.solid[k]! + p.solid[(k + 1) % n]!) * r) / 8);
    expect(worst).toBeLessThanOrEqual(bound + 1e-6);
  });
});
