// F2.1-02/05: procedural creature rig, materials, motions, sprite caches and
// close-zoom biota without knowledge leaks.
import { describe, expect, it } from 'vitest';
import { creatureLook, CreatureSprites, defaultMotion, drawCreature, fitScale, type CreatureLook, type Motion } from '../src/app/creature';
import { BiotaArt, faunaDesign } from '../src/app/biota';
import { ecologyOf } from '../src/app/flora';
import { render, BIOTA_MIN_PX } from '../src/app/render';
import { Camera } from '../src/app/camera';
import { layoutSystem } from '../src/app/scale';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { faunaProfiles } from '../src/sim/biosphere';
import { createWorld } from '../src/sim/worldgen';
import { testConfig } from './helpers';

/** A canvas context that records every call with rounded numeric arguments. */
function recordingCtx(): { ctx: CanvasRenderingContext2D; trace: string[] } {
  const trace: string[] = [];
  const gradient = { addColorStop() {} };
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k as string];
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => gradient;
      return (...args: unknown[]) => {
        trace.push(`${String(k)}(${args.map((a) => (typeof a === 'number' ? a.toFixed(1) : typeof a === 'string' ? a : '')).join(',')})`);
      };
    },
    set(t, k, v) {
      t[k as string] = v;
      if (k === 'fillStyle' || k === 'strokeStyle') trace.push(`${String(k)}=${String(v)}`);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, trace };
}

const fakeCanvas = (w: number, h: number) => ({ width: w, height: h, getContext: () => recordingCtx().ctx }) as unknown as HTMLCanvasElement;

const sp = (over: Omit<Partial<SpeciesDesign>, 'anatomy'> & { anatomy?: Partial<SpeciesDesign['anatomy']> }): SpeciesDesign => ({ ...DEFAULT_SPECIES, ...over, anatomy: { ...DEFAULT_SPECIES.anatomy, ...(over.anatomy ?? {}) } });

function draw(L: CreatureLook, yaw = 0.4, motion: Motion = 'idle', phase = 0.5, lod: 'full' | 'simple' = 'full') {
  const { ctx, trace } = recordingCtx();
  const anchors = drawCreature(ctx, L, { x: 200, y: 300, scale: fitScale(L, 300, 300), yaw, motion, phase, lod });
  return { trace: trace.join(';'), anchors, calls: trace.length };
}

const DESIGNS: Record<string, SpeciesDesign> = {
  carbonLand: sp({}),
  siliconUpright: sp({ biochem: 'silicon', anatomy: { plan: 'bilateralUpright', legs: 2, arms: 2, covering: 'plates' } }),
  methaneAquatic: sp({ solvent: 'methane', habitat: 'aquatic', anatomy: { legs: 0, arms: 0, fins: 4, tail: 'fluke' } }),
  ammoniaRadial: sp({ solvent: 'ammonia', habitat: 'aquatic', anatomy: { plan: 'radial', head: 'none', tail: 'none', legs: 0, arms: 0, eyes: 6, tentacles: 6 } }),
  boronSegmented: sp({ biochem: 'boron', anatomy: { plan: 'segmented', legs: 8, manipulator: 'mandibles', senses: 'chemoreception' } }),
  winged: sp({ biochem: 'carbonSilicon', anatomy: { size: 'small', wings: 2, legs: 2, arms: 0, manipulator: 'none' } }),
  digger: sp({ habitat: 'subterranean', anatomy: { digger: true, covering: 'shell', eyes: 0, senses: 'chemoreception' } }),
};

describe('procedural creatures (F2.1-02)', () => {
  it('same design -> same drawing; every representative design has its own silhouette', () => {
    const traces = new Map<string, string>();
    for (const [k, d] of Object.entries(DESIGNS)) {
      const a = draw(creatureLook(d));
      const b = draw(creatureLook(structuredClone(d)));
      expect(a.trace).toBe(b.trace);
      expect(a.calls).toBeGreaterThan(60);
      traces.set(k, a.trace);
    }
    expect(new Set(traces.values()).size).toBe(traces.size);
  });

  it('base chemistry changes geometry/material; solvent and habitat change pigment; renaming does not', () => {
    const base = creatureLook(DESIGNS.carbonLand!);
    for (const biochem of ['silicon', 'carbonSilicon', 'boron'] as const) expect(draw(creatureLook({ ...DESIGNS.carbonLand!, biochem })).trace).not.toBe(draw(base).trace);
    const ammonia = creatureLook({ ...DESIGNS.carbonLand!, solvent: 'ammonia' });
    expect(ammonia.skin).not.toEqual(base.skin);
    const cave = creatureLook({ ...DESIGNS.carbonLand!, habitat: 'subterranean', anatomy: { ...DESIGNS.carbonLand!.anatomy, digger: true } });
    expect(cave.skin[1]).toBeLessThan(base.skin[1]);
    expect(creatureLook({ ...DESIGNS.carbonLand!, name: 'Başka ad' }).key).toBe(base.key);
    // Organ count changes the shape at once.
    expect(draw(creatureLook(sp({ anatomy: { legs: 6 } }))).trace).not.toBe(draw(base).trace);
  });

  it('motions follow locomotion; the preview turns (yaw) and animates (phase); anchors exist', () => {
    const land = creatureLook(DESIGNS.carbonLand!);
    const fish = creatureLook(DESIGNS.methaneAquatic!);
    const bird = creatureLook(DESIGNS.winged!);
    expect(land.motions).toEqual(['idle', 'walk']);
    expect(fish.motions).toContain('swim');
    expect(fish.motions).not.toContain('walk');
    expect(bird.motions).toContain('fly');
    expect(defaultMotion(fish)).toBe('swim');
    expect(defaultMotion(land)).toBe('walk');
    expect(draw(land, 0.4).trace).not.toBe(draw(land, 1.6).trace);
    expect(draw(land, 0.4, 'walk', 0).trace).not.toBe(draw(land, 0.4, 'walk', 1.5).trace);
    expect(draw(bird, 0.4, 'fly', 0).trace).not.toBe(draw(bird, 0.4, 'fly', 1.2).trace);
    const up = draw(creatureLook(DESIGNS.siliconUpright!)).anchors;
    for (const k of ['head', 'mouth', 'handL', 'handR', 'back', 'ground'] as const) expect(up[k]).toBeDefined();
    // Simple LOD draws much less than the full preview.
    expect(draw(land, 0.4, 'idle', 0, 'simple').calls).toBeLessThan(draw(land).calls / 2);
  });

  it('sprite caches are bounded LRU maps and reuse frames', () => {
    const sprites = new CreatureSprites(fakeCanvas, 6, 8);
    const L = creatureLook(DESIGNS.carbonLand!);
    for (let f = 0; f < 20; f++) sprites.sprite(L, 'walk', f, 24);
    expect(sprites.size).toBeLessThanOrEqual(6);
    const before = sprites.misses;
    sprites.sprite(L, 'walk', 19, 24);
    expect(sprites.misses).toBe(before);
    const biota = new BiotaArt(fakeCanvas, 10);
    const eco = ecologyOf({ id: 3, climate: { tempK: 290, pressureMbar: 1000, fluxPermille: 1000, greenhouseK: 0, liquid: 'water', life: 'carbon' } })!;
    for (let v = 0; v < 40; v++) biota.floraSprite(eco, 'branch', v, 20 + v * 8, 1);
    expect(biota.floraCached).toBeLessThanOrEqual(10);
  });
});

describe('close-zoom biota without knowledge leaks (F2.1-05)', () => {
  const world = createWorld(testConfig({ seed: 'f21', species: DESIGNS.carbonLand!, demoAssets: false, homeworld: 'fitted' }));
  const home = world.bodies.find((b) => b.id === world.homeBodyId)!;

  function frame(state: typeof world, viewer: number) {
    const cam = new Camera();
    cam.resize(1200, 700);
    const vis = layoutSystem(state, state.tick).get(home.id)!;
    cam.focus(vis, (BIOTA_MIN_PX * 3) / vis.r);
    // Look at the rim (screen centre on the surface), full circle of sectors in turn.
    let flora = 0;
    let fauna = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      cam.cx = vis.x + Math.cos(a) * vis.r;
      cam.cy = vis.y + Math.sin(a) * vis.r;
      const st = render(recordingCtx().ctx, state, cam, { alpha: 0, now: 0, selectedUnit: null, selectedSector: null, flashes: [], viewer, biota: new BiotaArt(fakeCanvas) });
      flora += st.flora;
      fauna += st.fauna;
    }
    return { flora, fauna };
  }

  it('the home biosphere shows flora and fauna on known sectors only', () => {
    expect(faunaProfiles(home).length).toBeGreaterThan(0);
    const me = world.states[0]!;
    const seen = frame(world, me.id);
    expect(seen.flora).toBeGreaterThan(0);
    // Forget every sector of the home body: nothing of its biota is drawn.
    const blind = structuredClone(world);
    blind.states[0]!.known![String(home.id)] = [];
    expect(frame(blind, me.id)).toEqual({ flora: 0, fauna: 0 });
  });

  it('native fauna use the same procedural rig: fliers fly, swimmers swim', () => {
    for (const p of faunaProfiles(home)) {
      const L = creatureLook(faunaDesign(home, p));
      if (p.medium === 'air') expect(L.motions).toContain('fly');
      if (p.medium === 'liquid') expect(L.motions).toContain('swim');
      if (p.medium === 'land') expect(L.motions).toContain('walk');
    }
  });
});
