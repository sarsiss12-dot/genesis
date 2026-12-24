/** KOMPLEKS-2.1 K21-2: depth-bound knowledge, what the map may show, vein shapes, symbols and shared ground. */
import { describe, expect, it } from 'vitest';
import { buildOverlay, NO_OVERLAYS } from '../src/app/overlays';
import { pieceShape, signalShape, type Pt } from '../src/app/veinShape';
import { hitMark, markSize, MARK_HIT, symbolWidth, type VeinMark } from '../src/app/veins';
import { deepDepth } from '../src/app/labels';
import { DEEPEST_M, isDeepVein, SHALLOW_M } from '../src/sim/geology';
import { assay, assayDeep, fullDepth, surveyDone } from '../src/sim/economy';
import { depositKnowledge, depositText, RESOURCE_SYMBOL } from '../src/sim/knowledge';
import { planAuto } from '../src/sim/complexes';
import { barrenReach, digsOf, mineOptions, targetBlock } from '../src/sim/mining';
import { soloPlayer } from '../src/sim/ai';
import { aiClaim, oreAhead, thinOre } from '../src/sim/claim';
import { colonyFlows, colonyOf } from '../src/sim/life';
import { macroSlots, newComplex, newModule, project } from '../src/sim/macro';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { RESOURCES, VEIN_KINDS, type Body, type GameState, type PoliticalState, type Resource, type Vein } from '../src/sim/types';
import { setStock } from './stock';

const F = { ...NO_OVERLAYS, survey: true };
const world = (seed = 'k21-view') => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
  const st = s.state.states[0]!;
  const body = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
  return { s, st, body, key: String(body.id), n: body.sectors.length };
};
const learn = (st: PoliticalState, tech: string) => {
  // The list is kept sorted (binary search).
  if (!st.research!.done.includes(tech)) st.research!.done = [...st.research!.done, tech].sort();
};
const know = (st: PoliticalState, key: string, i: number) => {
  if (!st.known![key]!.includes(i)) st.known![key] = [...st.known![key]!, i].sort((a, b) => a - b);
};
const deepVein = (b: Body, deep: boolean, min = 1) => b.veins!.find((v) => v.layer === 'underground' && isDeepVein(v) === deep && v.sectors.length >= min && v.sectors.every((i) => b.veins!.filter((o) => o.layer === 'underground' && o.sectors.includes(i)).length === 1));
/** A world whose home has such a vein (natural ground, only the seed is chosen). */
const withVein = (deep: boolean, min = 1) => {
  for (let k = 0; k < 40; k++) {
    const w = world(`k21-view-${k}`);
    const v = deepVein(w.body, deep, min);
    if (v) return { ...w, v };
  }
  throw new Error('no such vein in 40 seeds');
};
const marks = (state: GameState, st: PoliticalState, b: Body, filter: Resource | null = null) => buildOverlay(state, st.id, b.id, F, filter).survey;

describe('K21-2 depth and knowledge', () => {
  it('surface work and technology alone open no buried deposit; only the own scan of the tile does', () => {
    const { s, st, body, key, v } = withVein(false);
    const i = v.sectors[0]!;
    know(st, key, i);
    const dark = () => [marks(s.state, st, body).filter((m) => m.layer === 'underground' && m.sector === i), buildOverlay(s.state, st.id, body.id, F).reach.has(i)];
    expect(dark()).toEqual([[], false]);
    assay(st, body.id, i);
    for (const t of ['B_DEEP_SURVEY', 'B_GEO_SURVEY', 'C_INSTRUMENTS']) learn(st, t);
    expect(dark()).toEqual([[], false]);
    expect(depositKnowledge(s.state, st.id, body, body.sectors[i]!, 'underground').level).toBe('unknown');
    assayDeep(st, body.id, i, false);
    expect(marks(s.state, st, body).find((m) => m.layer === 'underground' && m.sector === i)!.items.map((x) => x.res)).toContain(v.resource);
  });

  it('a normal scan reads to 1200 m: a deeper vein is one anonymous signal, not minable, until a scan with better instruments', () => {
    const { s, st, body, key, v } = withVein(true);
    const i = v.sectors[0]!;
    const sec = body.sectors[i]!;
    know(st, key, i);
    learn(st, 'B_GEO_SURVEY');
    sec.owner = st.id;
    assayDeep(st, body.id, i, false);
    const k = depositKnowledge(s.state, st.id, body, sec, 'underground');
    expect([k.items, k.below! > 0]).toEqual([[], true]);
    expect(depositText(k)).toMatch(/daha derinde .* sinyal \(\?\)/);
    const o = buildOverlay(s.state, st.id, body.id, F);
    expect(o.reach.get(i)).toBe(SHALLOW_M);
    const m = o.survey.find((x) => x.sector === i && x.layer === 'underground')!;
    expect([m.material, m.amount, m.items, m.glyph]).toEqual([null, null, [], '?']);
    expect(JSON.stringify(m)).not.toContain(v.resource);
    expect(digsOf(s.state, st, body, i, 'underground')).toEqual([]);
    expect(mineOptions(s.state, st, body, i, 'underground')).toEqual([]);
    sec.undergroundBuildings.mine = 1;
    // Refused with the answer unknown ground gives: naming the right element is no way to find it.
    const other = RESOURCES.find((r) => r !== v.resource && r !== 'water')!;
    const strip = (r: Resource) => targetBlock(s.state, st.id, body.id, i, null, r)!.replace(/^[^:]+/, '');
    expect(strip(v.resource)).toBe(strip(other));
    // The technology alone changes nothing; it only makes another scan of this tile worthwhile.
    expect(surveyDone(st, body, i, 'underground')).toBe(true);
    learn(st, 'C_INSTRUMENTS');
    expect(fullDepth(st)).toBe(true);
    expect(depositKnowledge(s.state, st.id, body, sec, 'underground').items).toEqual([]);
    expect(surveyDone(st, body, i, 'underground')).toBe(false);
    assayDeep(st, body.id, i, true);
    expect(surveyDone(st, body, i, 'underground')).toBe(true);
    expect(depositKnowledge(s.state, st.id, body, sec, 'underground').items.map((x) => x.resource)).toEqual([v.resource]);
    expect(buildOverlay(s.state, st.id, body.id, F).reach.get(i)).toBe(DEEPEST_M);
    expect(digsOf(s.state, st, body, i, 'underground').map((d) => d.vein)).toContain(v.id);
    expect(deepDepth(body, sec, depositKnowledge(s.state, st.id, body, sec, 'underground'))).toBe(`${RESOURCE_SYMBOL[v.resource]} ${v.form!.d0}–${v.form!.d1} m`);
  });

  it('a deposit running into unread ground looks exactly like one that ends there', () => {
    const { s, st, body, key, n } = withVein(false, 2);
    const v = body.veins!.find((x) => x.layer === 'underground' && x.sectors.length >= 2 && !isDeepVein(x))!;
    // The end tile is read, its neighbour in the vein is not.
    const i = v.sectors.find((x) => v.sectors.includes((x + 1) % n) !== v.sectors.includes((x + n - 1) % n))!;
    const next = v.sectors.includes((i + 1) % n) ? (i + 1) % n : (i + n - 1) % n;
    for (const x of [i, next]) know(st, key, x);
    assayDeep(st, body.id, i, false);
    const shown = () => JSON.stringify(marks(s.state, st, body).filter((m) => m.layer === 'underground'));
    const real = shown();
    const kept = structuredClone({ map: body.sectors[next]!.underground, sectors: v.sectors, s: v.form!.s });
    body.sectors[next]!.underground = {};
    v.form!.s = v.form!.s.filter((_, k) => v.sectors[k] !== next);
    v.sectors = v.sectors.filter((x) => x !== next);
    expect(shown()).toBe(real);
    Object.assign(v, { sectors: kept.sectors });
    v.form!.s = kept.s;
    body.sectors[next]!.underground = kept.map;
    // Both read: they meet in one joint, and nothing about the tiles beyond is said.
    assayDeep(st, body.id, next, false);
    const pair = marks(s.state, st, body).filter((m) => m.layer === 'underground' && [i, next].includes(m.sector)).map((m) => m.items.find((x) => x.res === v.resource)!);
    expect(pair).toHaveLength(2);
    expect(pair[0]!.vein).toBe(pair[1]!.vein);
    expect(pair.every((x) => x.left || x.right)).toBe(true);
  });

  it('the map is the same from the full state and from the viewer\'s network projection', () => {
    for (const seed of ['k21-view', 'k1-ui']) {
      const { s, st, body, key } = world(seed);
      for (const v of body.veins!.filter((x) => x.layer === 'underground').slice(0, 6)) {
        for (const i of v.sectors) know(st, key, i);
        assayDeep(st, body.id, v.sectors[0]!, false);
      }
      const known = (state: GameState, b: Body) => marks(state, st, b).filter((m) => m.items.length).map((m) => [m.sector, m.layer, m.items.filter((x) => !x.spent)]);
      const p = projectState(s.state, st.id) as unknown as GameState;
      const b = p.bodies.find((x) => x.id === body.id)!;
      // Unread ground is null in a projection; the reader sees it as empty.
      for (const q of b.sectors) Object.assign(q, { surface: q.surface ?? {}, underground: q.underground ?? {} });
      expect(known(p, b)).toEqual(known(s.state, body));
      expect(known(s.state, body).length).toBeGreaterThan(3);
    }
  });

  it('pictures are the same after a reload; mining changes no outline; a worked-out deposit is an empty bed without tonnes', () => {
    const { s, st, body } = world();
    const back = loadSave(createSave(s.state, [])).state;
    const b2 = back.bodies.find((b) => b.id === body.id)!;
    expect(marks(back, back.states[0]!, b2)).toEqual(marks(s.state, st, body));
    const m = marks(s.state, st, body).find((x) => x.layer === 'surface' && x.items.length)!;
    const it0 = m.items[0]!;
    const shape = (x: typeof it0) => [x.seed, x.kind, x.joinL, x.joinR, x.d0, x.d1, x.vein];
    const sec = body.sectors[m.sector]!;
    sec.surface[it0.res] = Math.floor(sec.surface[it0.res]! / 2);
    expect(shape(marks(s.state, st, body).find((x) => x.sector === m.sector)!.items.find((x) => x.res === it0.res)!)).toEqual(shape(it0));
    delete sec.surface[it0.res];
    const gone = marks(s.state, st, body).find((x) => x.sector === m.sector && x.layer === 'surface')!.items.find((x) => x.res === it0.res)!;
    expect([gone.spent, gone.amount]).toEqual([true, 0]);
  });
});

describe('K21-2 shapes and symbols', () => {
  const span = (pts: Pt[], k: 0 | 1) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))];
  it('every kind is deterministic, varied, broken and irregular, and stays near its tile and depth range', () => {
    for (const kind of VEIN_KINDS) {
      const all = Array.from({ length: 60 }, (_, k) => pieceShape(kind, 1000 + k * 77));
      expect(pieceShape(kind, 1000)).toEqual(all[0]);
      expect(new Set(all.map((x) => JSON.stringify(x.parts))).size).toBe(60);
      for (const q of all) {
        const pts = q.parts.flat();
        const [u0, u1] = span(pts, 0);
        const [v0, v1] = span(pts, 1);
        expect(u0).toBeGreaterThan(-0.2);
        expect(u1).toBeLessThan(1.2);
        expect(v0).toBeGreaterThan(-0.55);
        expect(v1).toBeLessThan(1.55);
        expect(pts.every((p) => p.every(Number.isFinite))).toBe(true);
        // No mirror image of itself: the old even lens is gone.
        const c = pts.reduce((a, p) => a + p[0], 0) / pts.length;
        const mirrored = pts.map(([u, v]) => [2 * c - u, v]);
        expect(pts.some((p) => mirrored.every((m) => Math.hypot(m[0]! - p[0], m[1]! - p[1]) > 0.02))).toBe(true);
      }
    }
  });
  it('two known neighbours end on the same joint', () => {
    for (const kind of ['lens', 'seam', 'branch'] as const)
      for (let k = 0; k < 20; k++) {
        const a = pieceShape(kind, 500 + k, null, 900 + k).parts[0]!.filter((p) => p[0] > 1).map((p) => p[1]).sort();
        const b = pieceShape(kind, 900 + k, 500 + k, null).parts[0]!.filter((p) => p[0] < 0).map((p) => p[1]).sort();
        expect(a).toHaveLength(2);
        expect(b).toEqual(a);
      }
  });
  it('a signal patch depends on the tile and strength only', () => {
    expect(signalShape(7, 2)).toEqual(signalShape(7, 2));
    expect(signalShape(8, 2)).not.toEqual(signalShape(7, 2));
  });
  it('symbols are 16-18 px at every zoom; a finger target is 44 px wide and the nearest symbol wins', () => {
    for (const w of [640, 863, 1280]) expect([16, 17, 18]).toContain(markSize(w));
    expect(symbolWidth(17, 'Fe')).toBe(17);
    expect(symbolWidth(17, 'SiOₓ')).toBeGreaterThan(17);
    expect(MARK_HIT.near * 2).toBe(44);
    const m = (sector: number, x: number): VeinMark => ({ sector, layer: 'surface', symbol: 'Fe', x, y: 100, size: 17 });
    const l = [m(1, 100), m(2, 130)];
    expect(hitMark(112, 100, MARK_HIT.near, l)!.sector).toBe(1);
    expect(hitMark(118, 100, MARK_HIT.near, l)!.sector).toBe(2);
    expect(hitMark(100, 125, MARK_HIT.near, l)).toBeNull();
  });
});

describe('K21-3 one ground for all', () => {
  it('two complexes on one natural vein take from one reserve; every tonne is accounted for until it is empty', () => {
    const { s, st, body } = world();
    const col = colonyOf(st, body.id)!;
    const sec = body.sectors.find((q) => q.owner === st.id && q.buildings.mine)!;
    const v: Vein = body.veins!.find((x) => x.layer === 'surface' && x.resource === 'iron' && x.sectors.includes(sec.index))!;
    expect(v.form).toBeDefined();
    // Set-up: a second mine complex on the tile, both aimed at iron; the natural vein keeps 400 t so that it runs out here.
    const cx = sec.macro!.find((c) => c.modules.some((m) => m.type === 'mine'))!;
    const slot = macroSlots(body, sec).findIndex((q, k) => q.usable && !sec.macro!.some((c) => k >= c.slot && k < c.slot + c.width));
    if (slot < 0) sec.macro = [cx];
    const at = slot >= 0 ? slot : [0, 1, 2].find((k) => !(k >= cx.slot && k < cx.slot + cx.width))!;
    const c2 = newComplex(s.state, body, sec, 'mine', [at, 1], true);
    c2.modules.push(newModule(body, sec, s.state.nextId++, 'mine', 's', 1));
    project(sec);
    for (const c of [cx, c2]) c.target = { res: 'iron' };
    for (const i of v.sectors) body.sectors[i]!.surface.iron = i === sec.index ? 400 : 0;
    const total = () => v.sectors.reduce((a, i) => a + (body.sectors[i]!.surface.iron ?? 0), 0);
    // Everything else in the ground (a neighbouring iron deposit in reach is worked too): nothing may appear or vanish.
    const ground = () => RESOURCES.reduce((a, r) => a + body.sectors.reduce((x, q) => x + (q.surface[r] ?? 0) + (q.underground[r] ?? 0), 0), 0);
    const start = ground();
    const mined0 = col.gross?.mined ?? 0;
    let last = total();
    for (let h = 0; h < 24 * 12 && total() > 0; h++) {
      for (let k = 0; k < 60; k++) s.tick();
      expect(total()).toBeLessThanOrEqual(last);
      expect(total()).toBeGreaterThanOrEqual(0);
      expect((col.gross?.mined ?? 0) - mined0).toBe(start - ground());
      last = total();
    }
    expect(total()).toBe(0);
    for (let k = 0; k < 600; k++) s.tick();
    expect(total()).toBe(0);
    expect(start - ground()).toBeGreaterThanOrEqual(400);
    expect((col.gross?.mined ?? 0) - mined0).toBe(start - ground());
    expect(validateState(s.state)).toEqual([]);
  });
});

describe('K21-3 AI on sparse ground', () => {
  it('a colony whose own silicate runs low follows the nearest analysed free deposit, tile by tile; unknown or foreign ground stops it', () => {
    const { s, st, body, key, n } = world();
    for (let k = 0; k < 61; k++) s.tick();
    const col = colonyOf(st, body.id)!;
    expect(thinOre(s.state, st, col)).not.toContain('silicate');
    // Set-up: the own silicate is dug down to 900 t; three tiles past the border lies the next, analysed.
    const own = body.sectors.filter((q) => q.owner === st.id).map((q) => q.index);
    for (const q of body.sectors) delete q.surface.silicate;
    body.sectors[own.find((i) => st.assayed![key]!.includes(i))!]!.surface.silicate = 900;
    const side = own.flatMap((i) => [1, n - 1].map((d) => ({ i, d }))).find(({ i, d }) => [1, 2, 3].every((k) => body.sectors[(i + d * k) % n]!.owner === null))!;
    const way = [1, 2, 3].map((k) => (side.i + side.d * k) % n);
    body.sectors[way[2]!]!.surface.silicate = 5000;
    for (const i of way) know(st, key, i);
    expect(thinOre(s.state, st, col)).toContain('silicate');
    // Not analysed: nobody goes there on a hunch.
    st.assayed![key] = st.assayed![key]!.filter((i) => i !== way[2]);
    expect(oreAhead(s.state, st, col, ['silicate'])).toBeNull();
    assay(st, body.id, way[2]!);
    expect(oreAhead(s.state, st, col, ['silicate'])).toBe(way[2]);
    setStock(s.state, col, { silicate: 3000, steel: 500, wire: 200 });
    delete col.claimAt;
    const next = aiClaim(s.state, st, col, colonyFlows(s.state, st, col), ['silicate'], way[2]!);
    // The first step of the way.
    expect(next).toEqual({ sector: way[0], why: 'route' });
    body.sectors[way[1]!]!.owner = 999;
    expect(oreAhead(s.state, st, col, ['silicate'])).toBeNull();
  });
});

describe('K21-3 a mine on empty ground', () => {
  it('is refused only where the own analyses show nothing in reach; unanalysed ground gives no hint', () => {
    const { s, st, body, n } = world();
    const i = body.sectors.find((q) => q.owner === st.id && q.buildings.mine)!.index;
    const three = [i, (i + 1) % n, (i - 1 + n) % n];
    expect(barrenReach(s.state, st, body, i)).toBeNull();
    // Set-up: the ore of the three tiles is taken away, one of them not analysed.
    for (const q of three) body.sectors[q]!.surface = {};
    const key = String(body.id);
    for (const q of three) {
      if (!st.known![key]!.includes(q)) know(st, key, q);
      assay(st, body.id, q);
    }
    st.assayed![key] = st.assayed![key]!.filter((q) => q !== three[1]);
    const guess = barrenReach(s.state, st, body, i);
    body.sectors[three[1]!]!.surface = { gold: 40 };
    // The same answer with and without hidden ore.
    expect(guess).toBeNull();
    expect(barrenReach(s.state, st, body, i)).toBeNull();
    body.sectors[three[1]!]!.surface = {};
    assay(st, body.id, three[1]!);
    expect(barrenReach(s.state, st, body, i)).toMatch(/erişimde maden yok/);
    const p = planAuto(s.state, st.id, body.id, i, 'mine');
    expect(p.ok).toBe(false);
    expect(p.reason).toMatch(/erişimde maden yok/);
    expect(planAuto(s.state, st.id, body.id, i, 'storage').reason ?? '').not.toMatch(/maden yok/);
  });
});

describe('the player of a loaded world', () => {
  it('is the state no AI runs, whatever its id; the first state when a save does not say', () => {
    expect(soloPlayer({ states: [{ id: 8, controller: 'ai' }, { id: 7, controller: 'human' }] } as never)).toBe(7);
    expect(soloPlayer({ states: [{ id: 16, controller: 'ai' }, { id: 17, controller: 'ai' }] } as never)).toBe(16);
  });
});
