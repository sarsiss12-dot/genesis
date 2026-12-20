// F1.0-02: organic planet art is deterministic, derived from (and faithful to)
// the simulated sectors, never reads hidden data, and is cached.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { isOcean } from '../src/sim/coords';
import { Session } from '../src/sim/session';
import { strikeSpec } from '../src/sim/meteor';
import { createSave, loadSave } from '../src/persist/save';
import type { Body, GameState } from '../src/sim/types';
import { testConfig } from './helpers';
import { hasClouds, rasterize, RIM_BAND, RIM_JITTER, sampleTerrain, starDistanceAu, T, terrainModel } from '../src/app/terrain';
import { knownEnv, lodSize, PlanetArt, QUALITY, type ArtCanvas } from '../src/app/planetArt';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';

const world = (seed: string) => createWorld({ ...DEFAULT_CONFIG, seed });
const home = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;
const modelOf = (s: GameState, b: Body) => terrainModel(b, s.config.seed, starDistanceAu(b, s.bodies), b.sectors.some((x) => x.population > 0));

function rasterHash(s: GameState, b: Body, size = 64): string {
  const out = new Uint8ClampedArray(size * size * 4);
  rasterize(modelOf(s, b), size, 0, size, out);
  return createHash('sha256').update(out).digest('hex');
}

const LIQUID: number[] = [T.DeepLiquid, T.ShallowLiquid];

describe('terrain model (F1.0-02)', () => {
  it('is deterministic: same world and body give identical pixels; another seed differs', () => {
    const a = world('alpha');
    const b = world('alpha');
    expect(rasterHash(a, home(a))).toBe(rasterHash(b, home(b)));
    expect(modelOf(a, home(a)).signature).toBe(modelOf(b, home(b)).signature);
    const c = world('beta');
    expect(rasterHash(c, home(c))).not.toBe(rasterHash(a, home(a)));
    // Chunked rasterization equals one pass (time-sliced generation is exact).
    const m = modelOf(a, home(a));
    const one = new Uint8ClampedArray(64 * 64 * 4);
    rasterize(m, 64, 0, 64, one);
    const parts = new Uint8ClampedArray(64 * 64 * 4);
    for (let y = 0; y < 64; y += 7) rasterize(m, 64, y, Math.min(64, y + 7), parts);
    expect(Buffer.from(parts).equals(Buffer.from(one))).toBe(true);
  });

  it('rim band matches the simulated land/liquid class of every sector core', () => {
    let checked = 0;
    for (const seed of ['alpha', 'beta', 'gamma', 'delta', 'e2e', 'genesis']) {
      const s = world(seed);
      for (const b of s.bodies.filter((x) => x.surfaceKind === 'rocky' && x.seaLevelM > -1e8)) {
        const m = modelOf(s, b);
        const n = b.sectors.length;
        for (let i = 0; i < n; i++) {
          const ocean = isOcean(b, b.sectors[i]!);
          for (const rho of [RIM_BAND, 0.95, 0.999]) {
            for (const f of [RIM_JITTER + 0.01, 0.4, 0.5, 0.6, 1 - RIM_JITTER - 0.01]) {
              const a = ((i + f) / n) * Math.PI * 2;
              const smp = sampleTerrain(m, rho * Math.cos(a), rho * Math.sin(a));
              expect(smp.sector).toBe(i);
              expect(LIQUID.includes(smp.cls), `${seed} body ${b.id} sector ${i} rho ${rho} f ${f}`).toBe(ocean);
              checked++;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('uses type palettes: gas giants have no solid terrain, airless bodies no liquid, clouds or life', () => {
    const s = world('alpha');
    const gas = s.bodies.find((b) => b.surfaceKind === 'gas')!;
    const moon = s.bodies.find((b) => b.kind === 'moon')!;
    const gm = modelOf(s, gas);
    const mm = modelOf(s, moon);
    expect(gm.kind).toBe('gas');
    expect(mm.kind).toBe('airless');
    expect(hasClouds(mm)).toBe(false);
    for (let k = 0; k < 500; k++) {
      const a = k * 2.399963;
      const rho = Math.sqrt((k + 0.5) / 500);
      const x = rho * Math.cos(a);
      const y = rho * Math.sin(a);
      expect(sampleTerrain(gm, x, y).cls).toBe(T.GasBand);
      expect([T.Regolith, T.Mare, T.Crater]).toContain(sampleTerrain(mm, x, y).cls);
    }
    // Uninhabited worlds with an atmosphere are 'barren': no invented biosphere.
    const barren = s.bodies.find((b) => b.kind === 'planet' && b.surfaceKind === 'rocky' && b.atmosphereKm > 0 && b.id !== s.homeBodyId);
    if (barren) expect(modelOf(s, barren).kind).toBe('barren');
    expect(modelOf(s, home(s)).kind).toBe('living');
  });

  it('never reads hidden data: underground deposits, buried depth, owners and stocks do not change the picture', () => {
    const s = world('alpha');
    const b = home(s);
    const before = rasterHash(s, b);
    const sig = modelOf(s, b).signature;
    for (const sec of b.sectors) {
      sec.underground = { iridium: 999, platinum: 999 };
      sec.undergroundDepthM = 1;
      sec.surface = { iron: 123456 };
      sec.owner = null;
      sec.population = sec.population > 0 ? 1 : 0;
    }
    for (const st of s.states) st.stock = { iridium: 1e6 };
    expect(rasterHash(s, b)).toBe(before);
    expect(modelOf(s, b).signature).toBe(sig);
  });

  it('impact craters appear as persistent local geometry and survive save/load', () => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'crater-art', meteorsPerDay: 0 });
    const b0 = home(s.state);
    const target = (b0.sectors.findIndex((x) => x.owner !== null) + 0.5) / b0.sectors.length;
    const sigBefore = modelOf(s.state, b0).signature;
    const far = (target + 0.5) % 1;
    const farSample = (st: GameState) => {
      const m = modelOf(st, home(st));
      const a = far * Math.PI * 2;
      return sampleTerrain(m, 0.97 * Math.cos(a), 0.97 * Math.sin(a));
    };
    const farBefore = farSample(s.state);
    s.submit({ issuer: 'host', cmd: { type: 'spawnMeteor', ...strikeSpec(s.state, s.state.homeBodyId, target, { massT: 2e10, speedKmS: 20, type: 'iron' }) } });
    for (let i = 0; i < 40 && home(s.state).craters.length === 0; i++) s.tick();
    const b = home(s.state);
    expect(b.craters.length).toBe(1);
    const m = modelOf(s.state, b);
    expect(m.signature).not.toBe(sigBefore);
    const c = m.craters[0]!;
    expect(sampleTerrain(m, c.x, c.y).cls).toBe(T.Crater);
    // Local: the opposite side of the planet is unchanged.
    expect(farSample(s.state)).toEqual(farBefore);
    // Persistent across save/load: identical model and pixels.
    const { state } = loadSave(createSave(s.state, s.log));
    expect(modelOf(state, home(state)).signature).toBe(m.signature);
    expect(rasterHash(state, home(state))).toBe(rasterHash(s.state, b));
  });
});

describe('planet texture cache (F1.0-02)', () => {
  const fakeCanvas = (w: number, h: number): ArtCanvas => ({ width: w, height: h, getContext: () => ({ putImageData: () => undefined }) });
  const makeArt = () => new PlanetArt(fakeCanvas, () => 0, (d, w, h) => ({ data: d, width: w, height: h }) as unknown as ImageData);

  it('chooses LOD sizes as powers of two within the quality ceiling', () => {
    expect(lodSize(10, 512)).toBe(32);
    expect(lodSize(33, 512)).toBe(64);
    expect(lodSize(500, 512)).toBe(512);
    expect(lodSize(5000, QUALITY.low.maxTex)).toBe(128);
  });

  it('generates once, serves from cache, regenerates only on terrain change, keeping the old texture meanwhile', () => {
    const s = world('alpha');
    const b = home(s);
    const art = makeArt();
    const first = art.texture(b, s, 200)!;
    expect(first.width).toBe(32); // synchronous smallest LOD on first sight
    for (let i = 0; i < 1000 && art.stats.queued + (i === 0 ? 1 : 0) > 0; i++) art.pump(1e9);
    art.pump(1e9);
    const full = art.texture(b, s, 200)!;
    expect(full.width).toBe(256);
    const gen = art.stats.generatedPx;
    for (let i = 0; i < 20; i++) {
      expect(art.texture(b, s, 200)).toBe(full);
      art.pump(1e9);
    }
    expect(art.stats.generatedPx).toBe(gen);
    // A terrain change (damage) invalidates; until the new texture is ready the old one is shown.
    // The change is local, so the same canvas is patched instead of regenerated (KI-0020).
    b.sectors[0]!.damage = 500;
    expect(art.texture(b, s, 200)).toBe(full);
    art.pump(1e9);
    const fresh = art.texture(b, s, 200)!;
    expect(fresh).toBe(full);
    expect(fresh.width).toBe(256);
    expect(art.stats.patches).toBeGreaterThan(0);
    expect(art.stats.generatedPx).toBe(gen);
  });

  it('low quality caps texture size and disables clouds', () => {
    const s = world('alpha');
    const b = home(s);
    const art = makeArt();
    art.quality = 'low';
    art.texture(b, s, 2000);
    art.pump(1e9);
    expect(art.texture(b, s, 2000)!.width).toBe(128);
    expect(art.clouds(b, s, 2000)).toBeNull();
    art.quality = 'high';
    expect(art.clouds(b, s, 2000)).toBeNull(); // queued, not ready yet
    art.pump(1e9);
    expect(art.clouds(b, s, 2000)!.width).toBe(256);
  });

  it('sprite cache redraws only when its version or size changes, and evicts unused sprites (F1.0-05)', () => {
    const ctx2d = new Proxy({}, { get: () => () => undefined, set: () => true });
    const art = new PlanetArt((w, h) => ({ width: w, height: h, getContext: () => ctx2d as never }), () => 0, (d, w, h) => ({ data: d, width: w, height: h }) as unknown as ImageData);
    let draws = 0;
    const draw = () => void draws++;
    const a = art.sprite('light:1', '100:30', 202, 202, draw);
    expect(art.sprite('light:1', '100:30', 202, 202, draw)).toBe(a);
    expect(draws).toBe(1);
    art.sprite('light:1', '100:31', 202, 202, draw); // light turned 1 degree
    expect(draws).toBe(2);
    const b = art.sprite('light:1', '120:31', 242, 242, draw); // zoom changed size
    expect(draws).toBe(3);
    expect(b.width).toBe(242);
    for (let i = 0; i < 130; i++) art.pump(0);
    expect(art.stats.sprites).toBe(0);
    expect(art.stats.spriteRedraws).toBe(3);
  });
});

describe('local texture patches after impacts (F2.0-02, KI-0020)', () => {
  /** Canvas double that keeps its pixels, honouring putImageData's dirty rectangle. */
  function pixelCanvas(w: number, h: number) {
    const px = new Uint8ClampedArray(w * h * 4);
    const ctx = {
      putImageData(d: ImageData, x: number, y: number, dx = 0, dy = 0, dw = d.width, dh = d.height) {
        for (let yy = dy; yy < dy + dh; yy++) {
          for (let xx = dx; xx < dx + dw; xx++) {
            const si = (yy * d.width + xx) * 4;
            const di = ((yy + y) * w + xx + x) * 4;
            for (let k = 0; k < 4; k++) px[di + k] = d.data[si + k]!;
          }
        }
      },
    };
    return { width: w, height: h, px, getContext: () => ctx };
  }
  const makeArt = () => new PlanetArt((w, h) => pixelCanvas(w, h), () => 0, (d, w, h) => ({ data: d, width: w, height: h }) as unknown as ImageData);
  const settle = (art: PlanetArt) => {
    for (let i = 0; i < 10000 && (i === 0 || art.stats.queued > 0); i++) art.pump(1e9);
  };
  const fullRaster = (s: GameState, b: Body, size: number) => {
    const out = new Uint8ClampedArray(size * size * 4);
    rasterize(modelOf(s, b), size, 0, size, out);
    return out;
  };

  it('patched textures are pixel-identical to a full regeneration across real impacts', () => {
    const s = Session.fromConfig(testConfig({ seed: 'storm', meteorsPerDay: 400, maxMoonsPerPlanet: 2 }));
    const art = makeArt();
    const sizes = [64, 128];
    const watched = s.state.bodies.filter((b) => b.surfaceKind === 'rocky').slice(0, 6);
    for (const b of watched) for (const size of sizes) art.texture(b, s.state, size);
    settle(art);
    let checked = 0;
    let patchedChecks = 0;
    for (let step = 0; step < 20; step++) {
      s.run(200);
      const before = art.stats.patches;
      for (const b of watched) for (const size of sizes) art.texture(b, s.state, size);
      settle(art);
      if (art.stats.patches > before) patchedChecks++;
      for (const b of watched) {
        for (const size of sizes) {
          const c = art.texture(b, s.state, size) as unknown as ReturnType<typeof pixelCanvas>;
          expect(c.width).toBe(size);
          expect(Buffer.from(c.px).equals(Buffer.from(fullRaster(s.state, b, size))), `body ${b.id} size ${size} tick ${s.state.tick}`).toBe(true);
          checked++;
        }
      }
    }
    expect(s.state.impacts.length).toBeGreaterThan(5);
    expect(patchedChecks).toBeGreaterThan(3);
    expect(art.stats.patches).toBeGreaterThan(5);
    expect(checked).toBeGreaterThan(0);
  }, 30_000);

  it('a patch rasterizes only a small part of the texture; clouds are not regenerated by impacts', () => {
    const s = world('alpha');
    const b = home(s);
    const art = makeArt();
    art.texture(b, s, 1000);
    art.clouds(b, s, 1000);
    settle(art);
    art.clouds(b, s, 1000);
    settle(art);
    const gen = art.stats.generatedPx;
    expect(art.clouds(b, s, 1000)).not.toBeNull();
    // A crater, damage and a small elevation change, as one impact does.
    const land = b.sectors.findIndex((x) => x.elevationM > b.seaLevelM + 500);
    b.craters.push({ id: 999, meteorId: 1, tick: 1, angle: (land + 0.5) / b.sectors.length, radiusKm: 20, depthM: 300 });
    b.sectors[land]!.damage += 200;
    b.sectors[land]!.elevationM -= 3;
    art.texture(b, s, 1000);
    art.clouds(b, s, 1000);
    settle(art);
    expect(art.stats.generatedPx).toBe(gen); // no full texture or cloud regeneration
    expect(art.stats.patches).toBe(1);
    expect(art.stats.patchedPx).toBeGreaterThan(0);
    expect(art.stats.patchedPx).toBeLessThan(0.15 * 1024 * 1024);
    const c = art.texture(b, s, 1000) as unknown as ReturnType<typeof pixelCanvas>;
    expect(Buffer.from(c.px).equals(Buffer.from(fullRaster(s, b, 1024)))).toBe(true);
  });

  it('a coastline change (sector crosses sea level) falls back to a full regeneration', () => {
    const s = world('alpha');
    const b = home(s);
    const art = makeArt();
    art.texture(b, s, 200);
    settle(art);
    const gen = art.stats.generatedPx;
    const land = b.sectors.findIndex((x) => x.elevationM > b.seaLevelM);
    b.sectors[land]!.elevationM = b.seaLevelM - 50;
    art.texture(b, s, 200);
    settle(art);
    expect(art.stats.patches).toBe(0);
    expect(art.stats.generatedPx).toBeGreaterThan(gen);
    const c = art.texture(b, s, 200) as unknown as ReturnType<typeof pixelCanvas>;
    expect(Buffer.from(c.px).equals(Buffer.from(fullRaster(s, b, 256)))).toBe(true);
  });

  it('generation is sliced into small steps so a frame stays near its budget', () => {
    const s = world('alpha');
    const b = home(s);
    let t = 0;
    const art = new PlanetArt((w, h) => pixelCanvas(w, h), () => t, (d, w, h) => ({ data: d, width: w, height: h }) as unknown as ImageData);
    // Every clock read costs 1 ms: with a 4 ms budget at most a few steps run per pump.
    const clock = art as unknown as { now: () => number };
    clock.now = () => t++;
    art.texture(b, s, 1000);
    art.pump(4);
    expect(art.stats.queued).toBeGreaterThan(0);
    // 1024x1024 cannot have completed; progress is bounded by a few 1k-pixel steps.
    expect(art.stats.generatedPx).toBeLessThanOrEqual(32 * 32);
  });
});

describe('climate-driven planet colours without knowledge leaks (F2.0-04)', () => {
  const sp = (over: Partial<SpeciesDesign>): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'T', ...over });

  it('a classic home planet looks exactly as in F1.0 (water seas, carbon vegetation)', () => {
    const w = world('classic-look');
    const h = home(w);
    const env = knownEnv(h, w, w.states[0]!.id)!;
    expect(env).toEqual({ liquid: 'water', life: 'carbon' });
    const withEnv = terrainModel(h, w.config.seed, starDistanceAu(h, w.bodies), true, env);
    const without = modelOf(w, h);
    expect(withEnv.kind).toBe(without.kind);
    expect(withEnv.palette).toEqual(without.palette);
  });

  it('seas take the colour of their liquid; native life takes its biochemistry colour; frozen seas look icy', () => {
    const w = createWorld(testConfig({ seed: 'meth-look', species: sp({ biochem: 'silicon', solvent: 'methane' }) }));
    const h = home(w);
    const env = knownEnv(h, w, w.states[0]!.id)!;
    expect(env).toEqual({ liquid: 'methane', life: 'silicon' });
    const m = terrainModel(h, w.config.seed, starDistanceAu(h, w.bodies), true, env);
    const water = modelOf(world('meth-look'), home(world('meth-look')));
    expect(m.palette.deep).not.toEqual(water.palette.deep);
    expect(m.palette.low).toEqual([146, 136, 168]);
    const frozen = terrainModel(h, w.config.seed, starDistanceAu(h, w.bodies), false, { liquid: null, life: null });
    expect(frozen.kind).toBe('barren');
    expect(frozen.palette.deep[0]).toBeGreaterThan(150);
  });

  it("life on another species' world is not drawn for a viewer who is not there", () => {
    let checked = 0;
    for (let i = 0; i < 12 && checked < 2; i++) {
      const w = createWorld(testConfig({ seed: `leak-${i}`, stateCount: 3, species: sp({}) }));
      for (let s = 1; s < 3; s++) {
        const rec = w.species[w.states[s]!.speciesIndex]!;
        if (rec.homeBodyId === w.homeBodyId) continue;
        const b = w.bodies.find((x) => x.id === rec.homeBodyId)!;
        expect(knownEnv(b, w, w.states[0]!.id)!.life).toBeNull();
        expect(knownEnv(b, w, w.states[s]!.id)!.life).toBe(rec.design.biochem);
        // The player's art of that body is the same as for a lifeless body: no hint of the hidden life.
        const art = new PlanetArt(() => null as never, () => 0, (d, wd, ht) => ({ data: d, width: wd, height: ht }) as unknown as ImageData);
        art.viewer = w.states[0]!.id;
        const seen = art.model(b, w);
        const lifeless = structuredClone(b);
        lifeless.climate!.life = null;
        for (const sec of lifeless.sectors) sec.population = 0;
        expect(seen.palette).toEqual(terrainModel(lifeless, w.config.seed, starDistanceAu(b, w.bodies), false, knownEnv(lifeless, w, w.states[0]!.id)).palette);
        expect(seen.kind).toBe('barren');
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
