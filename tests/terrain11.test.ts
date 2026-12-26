/** KOMPLEKS-1.1 / TERRAIN-1: natural landforms, footprints judged in metres, old worlds unchanged, the anchor of swimmers. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { terrainAt } from '../src/sim/terrainQuery';
import { FORM } from '../src/sim/landform';
import { complexAtSlot, footBlock, footGround, freeFoot, macroSlots, nearestFoot } from '../src/sim/macro';
import { planFound } from '../src/sim/complexes';
import { isOcean } from '../src/sim/coords';
import { canonicalHash } from '../src/sim/canonical';
import { hashState, Session } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { gridTopology } from '../src/sim/economy';
import { habitableSector } from '../src/sim/environment';
import { projectState } from '../src/net/view';
import { Camera } from '../src/app/camera';
import { layoutSystem, speciesSwims, unitAnchor, unitSwims } from '../src/app/scale';
import { layoutSymbols, type SymbolInput } from '../src/app/mapSymbols';
import { pick } from '../src/app/pick';
import { placeFoot, siteGround } from '../src/app/render';
import { reliefScale, surfaceFactor } from '../src/app/relief';
import type { Body, GameState, Sector, Unit } from '../src/sim/types';

const sp = (o: Partial<SpeciesDesign>): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'S', ...o };
  if (!('diet' in o)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const SPEC: [string, SpeciesDesign][] = [
  ['karbon-kara', sp({ name: 'Kara' })],
  ['metan-sucul', sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } })],
  ['bor-amfibi', sp({ name: 'K', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } })],
  ['hibrit-yeralti', sp({ name: 'Derin', biochem: 'carbonSilicon', solvent: 'formamide', habitat: 'subterranean', metabolism: 'chemotroph', diet: null })],
];
const make = (k = 0, seed = 't11-a', pop = 50000): GameState => createWorld({ ...DEFAULT_CONFIG, seed, species: SPEC[k]![1], demoAssets: false, homeworld: 'fitted', startPopulation: pop });
const home = (s: GameState): Body => s.bodies.find((b) => b.id === s.homeBodyId)!;
const heights = (b: Body): (number | null)[] => Array.from({ length: 1024 }, (_, i) => terrainAt(b, i / 1024)).flatMap((p) => [p.solidM, p.liquidTopM]);
const SEEDS = ['t11-a', 't11-b', 't11-c', 'k1-flow'];

describe('TERRAIN-1 relief of new species worlds', () => {
  it('is deterministic, and different seeds give different ground', () => {
    expect(hashState(make())).toBe(hashState(make()));
    expect(canonicalHash(heights(home(make(0, 't11-a'))))).not.toBe(canonicalHash(heights(home(make(0, 't11-b')))));
  });

  it('every home has wide plains, mountains that block building, and no saw teeth on the plains', () => {
    for (const seed of SEEDS)
      for (let k = 0; k < SPEC.length; k++) {
        const b = home(make(k, seed));
        expect(b.relief).toBe(2);
        const plain = b.sectors.filter((q) => q.form === FORM.plain);
        const mount = b.sectors.filter((q) => q.form === FORM.mountain);
        expect(plain.length).toBeGreaterThan(b.sectors.length * 0.3);
        expect(mount.length).toBeGreaterThan(0);
        for (const q of mount) expect(macroSlots(b, q).some((v) => v.usable)).toBe(false);
        // Buildable plains, whole tiles of them (three adjacent slots as one place).
        const wide = plain.filter((q) => freeFoot(b, { ...q, macro: undefined } as unknown as Sector, 3) !== null).length;
        expect(wide).toBeGreaterThan(plain.length * 0.5);
        // At least one stretch of two whole neighbouring plains.
        const n = b.sectors.length;
        expect(plain.some((q) => b.sectors[(q.index + 1) % n]!.form === FORM.plain && [0, 1].every((d) => macroSlots(b, b.sectors[(q.index + d) % n]!).every((v) => v.usable)))).toBe(true);
        // The middle of a plain tile stays inside a few tens of metres (the old ground: up to 380 m everywhere).
        for (const q of plain) if (macroSlots(b, q)[1]!.usable) expect(footGround(b, q, 1, 1).reliefM).toBeLessThanOrEqual(160);
      }
  });

  it('the ground closes at the 0/360 seam and at every tile border', () => {
    for (let k = 0; k < SPEC.length; k++) {
      const b = home(make(k));
      const n = b.sectors.length;
      const e = 1e-7;
      for (let i = 0; i < n; i++) {
        const [l, r] = [terrainAt(b, (i / n + 1 - e) % 1), terrainAt(b, i / n + e)];
        // A coast is a step by nature (SHORE_M on both sides); land to land and sea to sea is continuous.
        if ((l.liquidTopM === null) === (r.liquidTopM === null)) expect(Math.abs(l.solidM! - r.solidM!)).toBeLessThan(5);
      }
      expect(terrainAt(b, 0).solidM).toBe(terrainAt(b, 1).solidM);
    }
  });

  it('gas bodies stay without ground, classic worlds and coasts keep their elevations', () => {
    const s = make();
    for (const b of s.bodies) if (b.surfaceKind !== 'rocky') {
      expect(b.relief).toBeUndefined();
      for (const q of b.sectors) expect(macroSlots(b, q).some((v) => v.usable)).toBe(false);
    }
    const classic = createWorld({ ...DEFAULT_CONFIG, seed: 't11-classic' });
    for (const b of classic.bodies) {
      expect(b.relief).toBeUndefined();
      expect(b.sectors.every((q) => q.form === undefined)).toBe(true);
    }
  });

  it('the form of an unexplored tile is hidden with its height', () => {
    const s = make();
    const v = projectState(s, s.states[0]!.id);
    let hidden = 0;
    for (const b of v.bodies) for (const q of b.sectors) if ((q.elevationM as number | null) === null) {
      hidden++;
      expect(q.form).toBeUndefined();
    }
    expect(hidden).toBeGreaterThan(0);
  });

  it('12 starts (4 habitats x 3k/50k/500k): legal, served by a grid, free ground left, no legacy overflow', () => {
    for (let k = 0; k < SPEC.length; k++)
      for (const pop of [3000, 50000, 500000]) {
        const s = make(k, 't11-start', pop);
        const st = s.states[0]!;
        const b = home(s);
        const own = b.sectors.filter((q) => q.owner === st.id && q.population > 0);
        for (const q of own) {
          expect(habitableSector(SPEC[k]![1], b, q.elevationM)).toBe(true);
          for (const c of q.macro ?? []) {
            expect(c.legacy ?? false).toBe(false);
            for (let i = c.slot; i < c.slot + c.width; i++) expect(macroSlots(b, q)[i]!.usable).toBe(true);
          }
        }
        expect(own.reduce((a, q) => a + macroSlots(b, q).filter((v, i) => v.usable && !complexAtSlot(q, i)).length, 0)).toBeGreaterThanOrEqual(8);
        expect(gridTopology(b, st.id, st.life!.colonies[0]!).unconnected).toEqual([]);
      }
  });
});

/** A copy of a world's home body with hand-made ground for one rule each. */
const flat = (s: GameState, from: number, count: number, set: (q: Sector, d: number) => void): Body => {
  const b = home(s);
  for (let d = 0; d < count; d++) {
    const q = b.sectors[(from + d) % b.sectors.length]!;
    delete q.macro;
    q.buildings = {};
    set(q, d);
  }
  return b;
};

describe('TERRAIN-1 footprint', () => {
  const sea = 0;
  const level = (form: 0 | 1 | 2 | 3, h: (d: number) => number) => (q: Sector, d: number) => {
    q.form = form;
    q.elevationM = sea + h(d);
  };

  it('allows 1, 2 and 3 slots on a plateau; refuses the same on a mountain and a steep slope, with the metres', () => {
    const s = make();
    const b = flat(s, 10, 5, level(FORM.plain, () => home(s).seaLevelM + 900));
    for (const w of [1, 2, 3]) expect(footBlock(b, b.sectors[12]!, 0, w)).toBeNull();
    const m = flat(make(), 10, 5, level(FORM.mountain, (d) => home(s).seaLevelM + (d === 2 ? 5200 : 2600)));
    const why = footBlock(m, m.sectors[12]!, 1, 1)!;
    expect(why).toMatch(/dağ: zemin fazla engebeli \(\d+ m fark, en çok \d+ m\)/);
    // A slope: plains at very different levels side by side; the rougher tile carries it.
    const h = flat(make(), 10, 5, level(FORM.hill, (d) => home(s).seaLevelM + 300 + d * 900));
    expect([0, 1, 2].some((k) => footBlock(h, h.sectors[12]!, k, 1) !== null)).toBe(true);
  });

  it('two separate free slots are not one place; a joint footprint is judged as a whole', () => {
    const s = make();
    const b = flat(s, 10, 5, level(FORM.plain, () => home(s).seaLevelM + 900));
    const q = b.sectors[12]!;
    q.macro = [{ id: 9001, family: 'life', slot: 1, width: 1, modules: [], seed: 1 }];
    expect(freeFoot(b, q, 1)).toBe(0);
    expect(freeFoot(b, q, 2)).toBeNull();
    // Each slot alone is fine, together they differ too much: on generated hills, for 2 and 3 slots.
    let joint = 0;
    for (const seed of SEEDS)
      for (let k = 0; k < SPEC.length; k++)
        for (const x of make(k, seed).bodies) {
          if (x.relief !== 2) continue;
          for (const y of x.sectors) {
            const bare = { ...y, macro: undefined } as unknown as Sector;
            for (const [at, w] of [[0, 2], [1, 2], [0, 3]] as const) {
              if (!macroSlots(x, bare).slice(at, at + w).every((v) => v.usable) || footBlock(x, bare, at, w) === null) continue;
              joint++;
              expect(footGround(x, bare, at, w).ok).toBe(false);
              expect(footBlock(x, bare, at, w)).toMatch(/engebeli/);
            }
          }
        }
    expect(joint).toBeGreaterThan(0);
  });

  it('coast, shallow and deep seabed: judged on the real floor', () => {
    const s = make(1);
    const lv = home(s).seaLevelM;
    const b = flat(s, 10, 5, level(FORM.plain, () => lv - 60));
    expect(isOcean(b, b.sectors[12]!)).toBe(true);
    expect(footBlock(b, b.sectors[12]!, 0, 3)).toBeNull();
    const deep = flat(make(1), 10, 5, level(FORM.plain, () => lv - 6000));
    expect(footBlock(deep, deep.sectors[12]!, 0, 3)).toBeNull();
    expect(footGround(deep, deep.sectors[12]!, 1, 1).highM).toBeLessThan(lv - 5000);
    // A shore drop inside the footprint is refused, the flat part of the coastal plain is not.
    const coast = flat(make(1), 10, 5, level(FORM.plain, (d) => (d < 2 ? lv + 700 : lv - 900)));
    expect([0, 1, 2].filter((k) => footBlock(coast, coast.sectors[12]!, k, 1) === null).length).toBeGreaterThan(0);
  });

  it('a small body has fewer slots; a new crater blocks the ground it breaks', () => {
    const s = make();
    const b = flat(s, 10, 5, level(FORM.plain, () => home(s).seaLevelM + 900));
    const small = structuredClone(b);
    small.radiusKm = (25 * small.sectors.length) / (2 * Math.PI);
    expect(macroSlots(small, small.sectors[12]!).filter((v) => v.usable).length).toBeLessThanOrEqual(2);
    expect(macroSlots(b, b.sectors[12]!).every((v) => v.usable)).toBe(true);
    b.craters.push({ id: 9002, meteorId: 1, tick: 0, angle: (12 + 0.5) / b.sectors.length, radiusKm: 60, depthM: 1800 });
    expect(footBlock(b, b.sectors[12]!, 1, 1)).toMatch(/engebeli/);
  });

  it('the seam tile and any rotation or zoom give the same verdict and the same place', () => {
    const s = make();
    const n = home(s).sectors.length;
    const b = flat(s, n - 2, 4, level(FORM.plain, () => home(s).seaLevelM + 900));
    for (const i of [n - 1, 0]) expect(footBlock(b, b.sectors[i]!, 0, 3)).toBeNull();
    const before = b.sectors.map((q) => macroSlots(b, q).map((v) => v.usable));
    for (const [r0, rot] of [[400, 0], [2400, 0.37], [2400, 0.9999]] as const) {
      const m = placeFoot(b, r0, rot, 0, 0, 3, siteGround(b, r0));
      // Upright: the building's up is the outward ray of its own middle.
      expect(Math.cos(m.rot - Math.PI / 2 - Math.atan2(m.y, m.x))).toBeCloseTo(1, 9);
      // The ground runs out within a small share of a slot (no wedge, no stilts).
      expect(Math.max(...m.ground.slice(1, -1).map((q) => q[1]))).toBeLessThan(m.u * 0.22);
    }
    expect(b.sectors.map((q) => macroSlots(b, q).map((v) => v.usable))).toEqual(before);
  });

  it('a locked tile leads to the nearest own place that the plan accepts', () => {
    const s = make();
    const st = s.states[0]!;
    const b = home(s);
    const own = b.sectors.filter((q) => q.owner === st.id);
    const at = nearestFoot(b, st.id, own[0]!.index, 1)!;
    expect(at).not.toBeNull();
    expect(planFound(s, st.id, b.id, at.sector, at.slot, 1, [{ type: 'housing', n: 1 }], 'life').foot).toEqual([at.slot, 1]);
    expect(nearestFoot(b, 99999, 0, 1)).toBeNull();
  });
});

describe('TERRAIN-1 old saves', () => {
  const text = readFileSync(new URL('./fixtures/save-v12-k1-species.json', import.meta.url), 'utf8');
  const exp = JSON.parse(readFileSync(new URL('./fixtures/save-v12-k1-species.expected.json', import.meta.url), 'utf8')) as { savedTick: number; terrain: [number, string][]; macro: string; orders: unknown[] };

  it('a real v12 save keeps its ground, complexes and orders to the metre and id', () => {
    const { state } = loadSave(text);
    expect(state.schema).toBe(27);
    expect(state.tick).toBe(exp.savedTick);
    expect(state.bodies.every((b) => b.relief === undefined)).toBe(true);
    expect(state.bodies.filter((b) => b.surfaceKind === 'rocky').map((b) => [b.id, canonicalHash(heights(b))])).toEqual(exp.terrain);
    expect(canonicalHash(state.bodies.map((b) => b.sectors.map((q) => (q.macro ? (JSON.parse(JSON.stringify(q.macro, (k, v) => (k === 'mark' || k === 'craft' || k === 'fits' ? undefined : (v as unknown)))) as unknown) : null))))).toBe(exp.macro);
    expect(state.states[0]!.life!.colonies[0]!.orders.map((o) => [o.id, o.kind, o.building, o.sector, o.done])).toEqual(exp.orders);
    const again = loadSave(createSave(state, [])).state;
    expect(hashState(again)).toBe(hashState(state));
  });

  it('it plays on: nothing standing is removed, and running orders finish on their own ground', () => {
    const { state } = loadSave(text);
    const ids = state.bodies.flatMap((b) => b.sectors.flatMap((q) => (q.macro ?? []).map((c) => c.id)));
    const s = new Session(state);
    for (let t = 0; t < 1440; t++) s.tick();
    expect(validateState(s.state)).toEqual([]);
    const now = new Set(s.state.bodies.flatMap((b) => b.sectors.flatMap((q) => (q.macro ?? []).map((c) => c.id))));
    for (const id of ids) expect(now.has(id)).toBe(true);
  });

  it('a relief version without its landforms is refused', () => {
    const s = make();
    delete home(s).sectors[3]!.form;
    expect(validateState(s).join()).toMatch(/landform/);
  });
});

describe('TERRAIN-1 anchor of swimmers', () => {
  const unit = (s: GameState, kind: Unit['kind'], angle: number, cls?: 'sea' | 'sub' | 'air' | 'land'): Unit => {
    const u = { id: s.nextId++, owner: s.states[0]!.id, kind, bodyId: s.homeBodyId, layer: kind === 'aircraft' || cls === 'air' ? 'atmosphere' : 'surface', angle, altitudeKm: cls === 'sub' ? -0.2 : kind === 'aircraft' || cls === 'air' ? 2 : 0, targetAngle: null, status: 'idle', surveyEnd: -1, ...(cls ? { vehicle: { look: { cls, parts: [] }, task: { kind: 'idle' }, fuel: 1000, km: 0 } } : {}) } as unknown as Unit;
    s.units.push(u);
    return u;
  };
  const column = (s: GameState, u: Unit, zoomR: number) => {
    const b = home(s);
    const vis = layoutSystem(s, 0).get(b.id)!;
    const zoom = zoomR / vis.r;
    const at = unitAnchor(s, b, vis, u, zoom);
    const rr = Math.hypot(at.x - vis.x, at.y - vis.y) / vis.r;
    const sc = reliefScale(zoomR);
    return { rr, solid: surfaceFactor(b, u.angle, 'solid', sc), top: surfaceFactor(b, u.angle, 'top', sc) };
  };
  const wetAngle = (s: GameState) => (home(s).sectors.filter((q) => isOcean(home(s), q) && q.elevationM < home(s).seaLevelM - 800)[0]!.index + 0.5) / home(s).sectors.length;

  it('aquatic and amphibious crews and scouts are between the bed and the surface at every zoom', () => {
    for (const k of [1, 2]) {
      const s = make(k);
      const a = wetAngle(s);
      expect(speciesSwims(SPEC[k]![1])).toBe(true);
      for (const kind of ['scout', 'ground'] as const)
        for (const r of [90, 400, 2400, 6000]) {
          const c = column(s, unit(s, kind, a), r);
          expect(c.rr).toBeGreaterThan(c.solid);
          expect(c.rr).toBeLessThan(c.top);
        }
    }
  });

  it('land species cross above the water; ships stay on it, submarines in the middle, aircraft above', () => {
    const s = make(0);
    const a = wetAngle(s);
    const scout = unit(s, 'scout', a);
    expect(unitSwims(s, scout)).toBe(false);
    expect(column(s, scout, 2400).rr).toBeGreaterThan(column(s, scout, 2400).top);
    const w = make(1);
    const wa = wetAngle(w);
    const ship = column(w, unit(w, 'vehicle', wa, 'sea'), 2400);
    expect(ship.rr).toBeGreaterThanOrEqual(ship.top);
    const sub = column(w, unit(w, 'vehicle', wa, 'sub'), 2400);
    expect(sub.rr).toBeCloseTo((sub.top + sub.solid) / 2, 9);
    expect(column(w, unit(w, 'aircraft', wa), 2400).rr).toBeGreaterThan(sub.top);
  });

  it('an amphibious scout on dry ground stands on it', () => {
    const s = make(2);
    const dry = home(s).sectors.find((q) => !isOcean(home(s), q))!;
    const c = column(s, unit(s, 'scout', (dry.index + 0.5) / home(s).sectors.length), 2400);
    expect(c.rr).toBeGreaterThan(c.solid);
  });

  it('the tap and the pictogram use the same place as the drawing', () => {
    const s = make(1);
    s.units.length = 0;
    const me = s.states[0]!.id;
    const own = home(s).sectors.find((q) => q.owner === me && q.population > 0)!;
    const u = unit(s, 'scout', (own.index + 0.5) / home(s).sectors.length);
    const cam = new Camera();
    cam.resize(1000, 600);
    const layout = layoutSystem(s, 0);
    const vis = layout.get(s.homeBodyId)!;
    for (const [r, symbols] of [[2400, false], [200, true]] as const) {
      const zoom = r / vis.r;
      const w = unitAnchor(s, home(s), vis, u, zoom);
      cam.focus(w, zoom);
      const p = cam.worldToScreen(w);
      expect(pick(s, cam, layout, p, me)).toEqual({ kind: 'unit', unitId: u.id });
      if (!symbols) continue;
      const inp: SymbolInput = { state: s, cam, layout, viewer: me, layer: 'surface', selectedUnit: null, visible: (q) => q.owner === me, nearPx: () => 360, workerArcPx: 36, rects: [], width: 1000, height: 600 };
      const m = layoutSymbols(inp).marks.find((q) => q.ids?.includes(u.id))!;
      expect(m.ax).toBeCloseTo(p.x, 6);
      expect(m.ay).toBeCloseTo(p.y, 6);
    }
  });
});
