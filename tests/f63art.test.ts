/**
 * F6.3-06 / F6.3-ART: base-element building grammar. The art profile is stored
 * per site at completion (presentation only), survives save/load and a change
 * of owner, is validated, never touches the economy; the renderer is
 * deterministic per seed and the four bases differ in structure, not only tone.
 */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { siteArt } from '../src/sim/sites';
import { reconcileAll } from '../src/sim/economy';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES } from '../src/sim/species';
import { drawArchBuilding } from '../src/app/architectureArt';
import { ART_BASES, drawHall, HALL_TYPES } from '../src/app/baseArt';
import type { GameState } from '../src/sim/types';
import { testConfig } from './helpers';
import { setStock } from './stock';

const world = (biochem: 'carbon' | 'silicon' | 'boron' | 'carbonSilicon' = 'silicon') => {
  const sp = { ...structuredClone(DEFAULT_SPECIES), name: 'T', biochem, solvent: BIOCHEM_SOLVENTS[biochem][0]! };
  const s = Session.fromConfig(testConfig({ seed: 'f63art', species: sp, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  st.research!.done = [...new Set([...st.research!.done, 'B_GEOLOGY', 'B_EXTRACTION', 'B_LOGISTICS', 'A_ECOLOGY', 'C_OPTICS', 'C_OBSERVATION', 'B_MATERIALS'])].sort();
  setStock(s.state, col, { ...col.stock, steel: 5000, wire: 5000, components: 5000, silicate: 5000, carbon: 5000, iron: 5000, copper: 5000 });
  const sec = body.sectors.filter((q) => q.owner === st.id).sort((a, b) => b.population - a.population)[0]!;
  for (const b of Object.keys(sec.buildings)) if (b !== 'housing') delete sec.buildings[b as keyof typeof sec.buildings];
  delete sec.macro;
  reconcileAll(s.state);
  return { s, st, col, body, sec };
};
const buildCampus = (x: ReturnType<typeof world>) => {
  expect(x.s.submit({ issuer: x.st.id, cmd: { type: 'buildComplex', bodyId: x.body.id, sector: x.sec.index, template: 'campus' } })).toEqual({ ok: true });
  x.s.tick();
  expect(x.col.orders.filter((o) => o.after !== undefined)).toHaveLength(3);
  for (let k = 0; k < 20 * 1440 && x.col.orders.some((o) => o.complex !== undefined); k += 60) for (let i = 0; i < 60; i++) x.s.tick();
  const labs = (x.sec.macro ?? []).flatMap((c) => c.modules).filter((q) => q.type === 'biolab' || q.type === 'techlab' || q.type === 'observatory');
  expect(labs).toHaveLength(3);
  return labs;
};
/** Everything but the presentation-only art fields. */
const withoutArt = (st: GameState) => JSON.stringify(st, (k, v) => (k === 'art' ? undefined : v));

/** A recording 2D context: every path command and its rounded arguments. */
function recorder() {
  const log: string[] = [];
  const grad = { addColorStop: () => undefined };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(t, k: string) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient') return () => grad;
      if (k === 'getTransform') return undefined;
      return (...a: unknown[]) => {
        log.push(`${k}(${a.map((v) => (typeof v === 'number' ? v.toFixed(2) : typeof v)).join(',')})`);
      };
    },
    set(t, k: string, v) {
      t[k] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, log };
}
const draw = (base: (typeof ART_BASES)[number], seed = 7, style: 'lattice' | 'strata' | 'shell' = 'lattice', sealed = false) => {
  const r = recorder();
  drawHall(r.ctx, style, base, 'techlab', 40, 30, '#9fa8b8', seed, sealed, 40);
  return r.log;
};
const shape = (log: string[]) => log.filter((l) => /^(lineTo|bezierCurveTo|quadraticCurveTo|ellipse|arc)\(/.test(l)).map((l) => l.split('(')[0]).join(' ');

describe('F6.3-ART base-element architecture', () => {
  it('a completed building stores the builder profile (family + base element); validated; save/load keeps it', () => {
    const x = world('silicon');
    const labs = buildCampus(x);
    expect(labs).toHaveLength(3);
    for (const q of labs) expect(q.art).toEqual({ mark: expect.any(Number), style: x.s.state.species[x.st.speciesIndex]!.style, base: 'silicon' });
    expect(validateState(x.s.state)).toEqual([]);
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    const sec = back.state.bodies.find((b) => b.id === x.body.id)!.sectors[x.sec.index]!;
    expect(sec.macro!.flatMap((c) => c.modules).find((q) => q.type === 'techlab')!.art).toEqual(labs[0]!.art);
    // A bad profile is rejected by the validator.
    const bad = structuredClone(x.s.state);
    bad.bodies.find((b) => b.id === x.body.id)!.sectors[x.sec.index]!.macro!.flatMap((c) => c.modules).find((q) => q.type === 'techlab')!.art = { style: 'lattice', base: 'iron' as never };
    expect(validateState(bad).some((e) => e.includes('bad module'))).toBe(true);
  });

  it('a change of owner does not rebuild the look; a new building takes the new owner profile', () => {
    const x = world('boron');
    const labs = buildCampus(x);
    const before = labs.map((q) => ({ ...q.art! }));
    const other = x.s.state.states.find((q) => q.id !== x.st.id && x.s.state.species[q.speciesIndex])!;
    x.sec.owner = other.id;
    for (let i = 0; i < 120; i++) x.s.tick();
    expect(labs.map((q) => q.art)).toEqual(before);
    expect(siteArt(x.s.state, other.id)).toEqual({ style: x.s.state.species[other.speciesIndex]!.style, base: x.s.state.species[other.speciesIndex]!.design.biochem, mark: expect.any(Number) });
  });

  it('art is presentation only: the same run without stored profiles has the same economy, footprint and population', () => {
    const a = world('carbonSilicon');
    const b = world('carbonSilicon');
    buildCampus(a);
    buildCampus(b);
    // Strip every stored profile from b, then run both a further day.
    for (const body of b.s.state.bodies) for (const sec of body.sectors) for (const c of sec.macro ?? []) for (const q of [c, ...c.modules]) delete q.art;
    for (let i = 0; i < 1440; i++) {
      a.s.tick();
      b.s.tick();
    }
    expect(withoutArt(b.s.state)).toBe(withoutArt(a.s.state));
  });

  it('the hall renderer is deterministic per seed and the four bases differ in structure (roof/support paths), not only colour', () => {
    expect(draw('silicon', 7)).toEqual(draw('silicon', 7));
    const shapes = ART_BASES.map((b) => shape(draw(b)));
    expect(new Set(shapes).size).toBe(4);
    // Families change the hall too (C: two pressure lobes), and the seabed adapter adds sealed parts.
    expect(shape(draw('carbon', 7, 'shell'))).not.toBe(shape(draw('carbon', 7, 'lattice')));
    expect(draw('carbon', 7, 'shell', true).length).toBeGreaterThan(draw('carbon', 7, 'shell', false).length - 20);
    expect(shape(draw('carbon', 7, 'shell', true))).not.toBe(shape(draw('carbon', 7, 'shell', false)));
  });

  it('drawArchBuilding routes hall functions through the grammar and keeps the other forms; a far LOD draws less', () => {
    const near = recorder();
    drawArchBuilding(near.ctx, 'lattice', 'observatory', 40, '#9fa8b8', 0, 3, { base: 'boron' }, 40);
    const far = recorder();
    drawArchBuilding(far.ctx, 'lattice', 'observatory', 40, '#9fa8b8', 0, 3, { base: 'boron' }, 10);
    expect(far.log.length).toBeLessThan(near.log.length);
    expect(HALL_TYPES.has('pylon')).toBe(false);
    const pylon = recorder();
    drawArchBuilding(pylon.ctx, 'lattice', 'pylon', 40, '#9fa8b8', 0, 3, { base: 'boron' }, 40);
    const legacy = recorder();
    drawArchBuilding(legacy.ctx, 'lattice', 'pylon', 40, '#9fa8b8', 0, 3);
    expect(shape(pylon.log)).toBe(shape(legacy.log));
  });
});
