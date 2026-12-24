/** KOMPLEKS-2.1 K21-1: sparse deterministic geology, abundance setting, starter floor, saves and views. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ABUNDANCE_STEPS, abundanceOf, isDeepVein, SHALLOW_M, STARTER_FLOOR } from '../src/sim/geology';
import { plainOre } from '../src/sim/ores';
import { mineOptions } from '../src/sim/mining';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG, validateConfig } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { attachSediment, veinOf } from '../src/sim/veins';
import { hasTech } from '../src/sim/researchState';
import { RESOURCES, type Body, type GameState, type Resource, type WorldConfig } from '../src/sim/types';
import { undesign, unstore } from './old';

const sp = (o: Partial<SpeciesDesign> = {}): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), ...o });
const AQUA = sp({ name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4 } });
const DEEP = sp({ name: 'Derin', biochem: 'carbonSilicon', solvent: 'formamide', habitat: 'subterranean', metabolism: 'chemotroph', diet: null });
const AMPHI = sp({ name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } });
const cfg = (o: Partial<WorldConfig> = {}): WorldConfig => ({ ...DEFAULT_CONFIG, seed: 'k21', species: sp(), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, ...o });
const home = (s: GameState): Body => s.bodies.find((b) => b.id === s.homeBodyId)!;
const ground = (b: Body) => b.sectors.map((q) => [q.surface, q.underground]);
const sum = (b: Body, r?: Resource, layers: readonly ('surface' | 'underground')[] = ['surface', 'underground']) => b.sectors.reduce((a, q) => a + layers.reduce((x, l) => x + RESOURCES.filter((k) => !r || k === r).reduce((y, k) => y + (q[l][k] ?? 0), 0), 0), 0);
const SEEDS = ['k21', 'k1-flow', 'f40-s', 't1-a', 't1-b', 't1-c'];

describe('K21-1 natural distribution', () => {
  it('the same seed and setting give the same ground; seeds differ', () => {
    const a = createWorld(cfg());
    expect(hashState(createWorld(cfg()))).toBe(hashState(a));
    expect(ground(home(createWorld(cfg({ seed: 'other' }))))).not.toEqual(ground(home(a)));
  });

  it('most tiles show no ore, a real part of the body has none at all, and deposits gather', () => {
    for (const seed of SEEDS) {
      const b = home(createWorld(cfg({ seed })));
      const n = b.sectors.length;
      const open = b.sectors.filter((q) => Object.keys(q.surface).length);
      const buried = b.sectors.filter((q) => Object.keys(q.underground).length);
      const none = b.sectors.filter((q) => !Object.keys(q.surface).length && !Object.keys(q.underground).length);
      expect(open.length).toBeLessThanOrEqual(n * 0.45);
      expect(none.length).toBeGreaterThanOrEqual(n * 0.25);
      expect(sum(b, undefined, ['underground'])).toBeGreaterThan(sum(b, undefined, ['surface']));
      expect(buried.length).toBeGreaterThan(open.length * 0.7);
      // Clustered: far fewer runs of buried ore than single tiles thrown at random would make.
      const runs = b.sectors.filter((q, i) => Object.keys(q.underground).length && !Object.keys(b.sectors[(i + n - 1) % n]!.underground).length).length;
      expect(runs).toBeLessThan(buried.length * (1 - buried.length / n) * 1.05);
      // More than two buried kinds never share a tile.
      expect(Math.max(...b.sectors.map((q) => Object.keys(q.underground).length))).toBeLessThanOrEqual(2);
    }
  });

  it('every deposit is one vein with a shape and a depth range; the tonnes stand in the tiles only', () => {
    for (const seed of SEEDS) {
      const s = createWorld(cfg({ seed }));
      expect(validateState(s)).toEqual([]);
      for (const b of s.bodies.filter((x) => x.geology === 2)) {
        for (const l of ['surface', 'underground'] as const) for (const q of b.sectors) for (const r of RESOURCES) expect(!!veinOf(b, l, r, q.index)).toBe((q[l][r] ?? 0) > 0);
        for (const v of b.veins ?? []) {
          expect(v.form!.s).toHaveLength(v.sectors.length);
          if (v.layer === 'surface') expect([v.form!.d0, v.form!.d1 <= 120]).toEqual([0, true]);
          else expect(v.form!.d0).toBeGreaterThanOrEqual(150);
          if (v.layer === 'underground' && !isDeepVein(v)) expect(v.form!.d1).toBeLessThan(SHALLOW_M);
        }
      }
    }
    // A vein over several tiles exists, one across the 0/360 seam is allowed by the format.
    expect(home(createWorld(cfg())).veins!.some((v) => v.sectors.length >= 2)).toBe(true);
  });

  it('rare elements are found in some worlds and missing in others', () => {
    const has = (r: Resource) => SEEDS.map((seed) => sum(home(createWorld(cfg({ seed }))), r) > 0);
    const rare = (['iridium', 'platinum', 'gold', 'uranium', 'tungsten', 'lithium'] as const).map(has);
    expect(rare.flat()).toContain(true);
    expect(rare.flat()).toContain(false);
  });

  it('classic worlds keep their ground: no geology version, no veins', () => {
    const s = createWorld({ ...DEFAULT_CONFIG, seed: 'k21' });
    expect(s.bodies.some((b) => b.geology !== undefined || b.veins !== undefined)).toBe(false);
    expect(home(s).sectors.every((q) => (q.surface.silicate ?? 0) >= 500)).toBe(true);
  });
});

describe('K21-1 abundance setting', () => {
  it('validates 50-200 in steps of 25 and defaults to 100', () => {
    for (const a of ABUNDANCE_STEPS) expect(validateConfig(cfg({ mineralAbundance: a }))).toEqual([]);
    for (const a of [0, 25, 60, 225, 100.5, NaN, '100']) expect(validateConfig(cfg({ mineralAbundance: a as number }))).toHaveLength(1);
    expect(abundanceOf({})).toBe(100);
    expect(ground(home(createWorld(cfg({ mineralAbundance: 100 }))))).toEqual(ground(home(createWorld(cfg()))));
  });

  it('scales the reserve of the start body: about half, normal, about double; more never means less; tiles stay empty', () => {
    for (const seed of SEEDS) {
      const at = new Map(ABUNDANCE_STEPS.map((a) => [a, home(createWorld(cfg({ seed, mineralAbundance: a })))]));
      const t = ABUNDANCE_STEPS.map((a) => sum(at.get(a)!));
      for (let k = 1; k < t.length; k++) expect(t[k]!).toBeGreaterThan(t[k - 1]!);
      expect(t[0]! / t[2]!).toBeGreaterThan(0.45);
      expect(t[0]! / t[2]!).toBeLessThan(0.6);
      expect(t[6]! / t[2]!).toBeGreaterThan(1.9);
      expect(t[6]! / t[2]!).toBeLessThan(2.1);
      const full = at.get(200)!;
      expect(full.sectors.filter((q) => !Object.keys(q.surface).length).length).toBeGreaterThanOrEqual(full.sectors.length * 0.5);
      expect(full.sectors.filter((q) => !Object.keys(q.surface).length && !Object.keys(q.underground).length).length).toBeGreaterThanOrEqual(full.sectors.length * 0.2);
      // What a poor world has is there, at the same place and depth, in a richer one.
      // (A starter deposit can lie inside a wider natural one there: ENDÜSTRİ-1, seed t1-c.)
      const rich = full.veins!;
      for (const v of at.get(50)!.veins!) expect(rich.some((x) => x.layer === v.layer && x.resource === v.resource && x.form!.d0 === v.form!.d0 && v.sectors.every((i) => x.sectors.includes(i)))).toBe(true);
    }
  });

  it('only the start body follows the setting: every other body is the same physical world', () => {
    const [a, b] = [50, 200].map((x) => createWorld(cfg({ mineralAbundance: x, stateCount: 3 })));
    for (const x of a!.bodies) {
      if (x.id === a!.homeBodyId || x.surfaceKind !== 'rocky') continue;
      // Starter deposits of species settled there are the same too: the setting is not theirs.
      expect(ground(b!.bodies.find((y) => y.id === x.id)!)).toEqual(ground(x));
    }
    expect(ground(home(a!))).not.toEqual(ground(home(b!)));
  });
});

describe('K21-1 starter reserve', () => {
  it('every habitat and population starts with a real, analysed iron/copper/silicate/carbon chain at the lowest setting', () => {
    for (const species of [sp(), AQUA, AMPHI, DEEP])
      for (const startPopulation of [3000, 500000])
        for (const seed of ['k21', 't1-b']) {
          const s = createWorld(cfg({ seed, species, startPopulation, mineralAbundance: 50, stateCount: 3 }));
          for (const st of s.states) {
            const body = s.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
            const mine = body.sectors.find((q) => q.owner === st.id && q.buildings.mine)!;
            const got = mineOptions(s, st, body, mine.index, 'surface');
            for (const [r, [floor]] of Object.entries(STARTER_FLOOR) as [Resource, [number, number]][]) {
              const o = got.find((x) => x.res === r);
              expect(o, `${species.name} ${seed} ${r}`).toBeDefined();
              expect(o!.lock).toBeNull();
              expect(body.sectors.some((q) => (q.surface[r] ?? 0) >= floor)).toBe(true);
            }
            // Paid in ground, not in gifts.
            expect(Object.values(st.life!.colonies[0]!.stock).reduce((a, b) => a + (b ?? 0), 0)).toBe(3310);
          }
        }
  });

  it('states sharing the start body share one ground: the deposits are laid once', () => {
    const s = createWorld(cfg({ stateCount: 3 }));
    const b = home(s);
    const ids = b.veins!.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    const seen = new Set<string>();
    for (const v of b.veins!) for (const i of v.sectors) {
      const k = `${v.layer}:${v.resource}:${i}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
    }
  });
});

describe('K21-1 saves and views', () => {
  it('a new world survives save and load unchanged, shapes included, and plays on identically', () => {
    const s = Session.fromConfig(cfg({ mineralAbundance: 75 }));
    for (let k = 0; k < 600; k++) s.tick();
    const back = loadSave(createSave(s.state, []));
    expect(back.state.bodies.map((b) => [b.geology, b.veins])).toEqual(s.state.bodies.map((b) => [b.geology, b.veins]));
    expect(back.state.config.mineralAbundance).toBe(75);
    const other = new Session(back.state);
    for (let k = 0; k < 600; k++) {
      s.tick();
      other.tick();
    }
    expect(hashState(other.state)).toBe(hashState(s.state));
  });

  it('a real KOMPLEKS-2 save (v14, built at 4dffe84) keeps ground, veins, scans, discoveries, target and stock to the tonne', () => {
    const text = readFileSync(new URL('./fixtures/save-v14-k2-species.json', import.meta.url), 'utf8');
    const exp = JSON.parse(readFileSync(new URL('./fixtures/save-v14-k2-species.expected.json', import.meta.url), 'utf8')) as Record<string, unknown> & { tile: number; complex: number; savedTick: number };
    const old = (JSON.parse(text) as { state: GameState }).state;
    const a = loadSave(text);
    expect([a.migratedFrom, a.state.schema, a.state.tick]).toEqual([14, 25, exp.savedTick]);
    expect(a.state.bodies.map((b) => [ground(b), b.veins?.map(({ ore: _o, ...v }) => v)])).toEqual(old.bodies.map((b) => [ground(b), b.veins]));
    expect(a.state.bodies.every((b) => b.geology === undefined)).toBe(true);
    const st = a.state.states[0]!;
    expect([st.known, st.assayed, st.deep, st.deepest, st.found, st.life!.colonies[0]!.stock]).toEqual([exp.known, exp.assayed, exp.deep, undefined, exp.found, exp.stock]);
    expect(home(a.state).sectors[exp.tile]!.macro!.find((c) => c.id === exp.complex)!.target).toEqual(exp.target);
    expect(validateState(a.state)).toEqual([]);
    // Only the schema number and the builders' identity (KOMPLEKS-3) differ from the old state.
    const plain = unstore(structuredClone(a.state));
    for (const b of plain.bodies) for (const sec of b.sectors) for (const c of sec.macro ?? []) for (const m of [c, ...c.modules]) { delete m.art?.mark; delete m.art?.craft; }
    // … and since ENDÜSTRİ-1 every vein says it is one plain component.
    for (const b of plain.bodies) for (const v of b.veins ?? []) { expect(v.ore).toEqual(plainOre(v.resource)); delete v.ore; }
    // … and since ENDÜSTRİ-2 rocky bodies carry their geological traits.
    for (const b of plain.bodies) { expect(!!b.traits).toBe(b.surfaceKind === 'rocky' && b.sectors.length > 0); delete b.traits; }
    expect({ ...plain, schema: 14, states: undesign(plain.states) }).toEqual(old);
    const run = () => {
      const s = new Session(loadSave(text).state);
      for (let k = 0; k < 1440; k++) s.tick();
      return hashState(s.state);
    };
    expect(run()).toBe(run());
  });

  it('a foreign or ignorant viewer receives no seed, no unread vein, member, shape or depth', () => {
    const s = createWorld(cfg({ stateCount: 3 }));
    for (const viewer of s.states) {
      const v = projectState(s, viewer.id);
      expect(v.config.seed).toBe('');
      expect(v.states.filter((x) => x.id !== viewer.id).some((x) => 'deep' in x || 'deepest' in x)).toBe(false);
      for (const b of v.bodies) {
        const real = s.bodies.find((x) => x.id === b.id)!;
        const read = viewer.assayed![String(b.id)] ?? [];
        for (const q of b.sectors) if (!read.includes(q.index)) expect(q.surface).toBeNull();
        for (const x of b.veins ?? []) {
          expect(x.layer).toBe('surface');
          expect(x.sectors.every((i) => read.includes(i))).toBe(true);
          expect(x.form!.s).toHaveLength(x.sectors.length);
          const whole = real.veins!.find((y) => y.id === x.id)!;
          if (!hasTech(viewer, 'B_GEO_SURVEY')) expect([x.form!.d0 % 100, x.form!.d1 % 100, x.form!.d1 > whole.form!.d0]).toEqual([0, 0, true]);
        }
      }
    }
  });

  it('meteor sediment keeps shapes and members in step', () => {
    const s = createWorld(cfg());
    const b = home(s);
    const v = b.veins!.find((x) => x.layer === 'surface' && x.sectors.length === 1)!;
    const at = (v.sectors[0]! + 1) % b.sectors.length;
    b.sectors[at]!.surface[v.resource] = 50;
    attachSediment(s, b, at, v.resource);
    expect(validateState(s).filter((e) => /vein/.test(e))).toEqual([]);
    expect(veinOf(b, 'surface', v.resource, at)!.form!.s.length).toBe(veinOf(b, 'surface', v.resource, at)!.sectors.length);
  });
});
