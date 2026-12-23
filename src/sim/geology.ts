/**
 * KOMPLEKS-2.1: the geology of new species worlds (`Body.geology` 2).
 *
 * A body has a few ore provinces; its deposits gather in and around them and leave most of the ground empty.
 * Crust is rock, not a reserve: a tile holds something to dig only where a deposit lies. A deposit is one
 * vein (`Body.veins`) over one to four neighbouring tiles with a depth range and a shape; its tonnes stand in
 * the tiles' `surface` / `underground` maps, the one ledger mining debits.
 *
 * - Deterministic and free of the game's random streams: hashes of world seed, body, resource, layer, number.
 * - Abundance (start body only, percent) scales the total extractable reserve exactly; the number of deposits
 *   follows weakly (about 0.8x at 50, 1.3x at 200). The deposits of a lower setting are all there at a higher
 *   one, in the same place, so more abundance never moves or removes one.
 * - The first mine of every state gets real starter deposits with a floor that no setting undercuts.
 * - Worlds made before (no `geology`) are never touched: they keep their tonnes, and their pictures derive
 *   shapes from the tile and resource.
 */
import { hash32 } from './biosphere';
import { seedRng } from './rng';
import { RESOURCES, type Body, type GameState, type Id, type Resource, type Sector, type Vein, type VeinForm, type VeinKind } from './types';

type Layer = Vein['layer'];
export const VEIN_TILES = 4;

/** Start setting "Maden bolluğu" (percent of the normal extractable reserve). */
export const ABUNDANCE_MIN = 50;
export const ABUNDANCE_MAX = 200;
export const ABUNDANCE_STEP = 25;
export const ABUNDANCE_STEPS: readonly number[] = [50, 75, 100, 125, 150, 175, 200];
export const abundanceOf = (c: { mineralAbundance?: number }): number => c.mineralAbundance ?? 100;

/** Buried deposits above this depth are read by the first deep scan; deeper ones only show as a signal. */
export const SHALLOW_M = 1200;
export const DEEPEST_M = 3000;
/** Whether a buried vein lies below the reach of a normal deep scan. Veins without a form (old worlds) never do. */
export const isDeepVein = (v: Pick<Vein, 'form'> | undefined): boolean => (v?.form?.d0 ?? 0) >= SHALLOW_M;

/** A depth range as an estimate: whole 250 m bands. */
export const depthBand = (f: Pick<VeinForm, 'd0' | 'd1'>) => ({ d0: Math.floor(f.d0 / 250) * 250, d1: Math.max(Math.floor(f.d0 / 250) * 250 + 250, Math.ceil(f.d1 / 250) * 250) });

type Province = 'mafic' | 'hydrothermal' | 'weathered' | 'basin';
const PROVINCES: readonly Province[] = ['mafic', 'hydrothermal', 'weathered', 'basin'];
interface Spec {
  res: Resource;
  group: Province;
  kind: VeinKind;
  /** Mean reserve per tile of the body (t) and mean number of deposits per 64 tiles, by layer. */
  surface?: readonly [t: number, count: number];
  underground?: readonly [t: number, count: number];
}
const SPECS: readonly Spec[] = [
  { res: 'silicate', group: 'weathered', kind: 'lens', surface: [1100, 2.6], underground: [3000, 2.6] },
  { res: 'iron', group: 'mafic', kind: 'lens', surface: [480, 2.1], underground: [2500, 2.8] },
  { res: 'carbon', group: 'basin', kind: 'seam', surface: [230, 1.6], underground: [720, 2] },
  { res: 'copper', group: 'hydrothermal', kind: 'branch', surface: [230, 1.6], underground: [1000, 2.4] },
  { res: 'aluminum', group: 'weathered', kind: 'seam', surface: [230, 1.3], underground: [1250, 2] },
  { res: 'titanium', group: 'mafic', kind: 'dyke', surface: [36, 0.6], underground: [140, 1.2] },
  { res: 'nickel', group: 'mafic', kind: 'cluster', surface: [20, 0.4], underground: [260, 1.1] },
  { res: 'lithium', group: 'weathered', kind: 'dyke', surface: [9, 0.4], underground: [35, 0.7] },
  { res: 'gold', group: 'hydrothermal', kind: 'dyke', surface: [1, 0.35], underground: [4, 0.5] },
  { res: 'water', group: 'basin', kind: 'lens', underground: [1000, 1.8] },
  { res: 'tungsten', group: 'hydrothermal', kind: 'dyke', underground: [22, 0.6] },
  { res: 'uranium', group: 'basin', kind: 'cluster', underground: [9, 0.5] },
  { res: 'iridium', group: 'mafic', kind: 'cluster', underground: [0.7, 0.3] },
  { res: 'platinum', group: 'mafic', kind: 'cluster', underground: [0.9, 0.3] },
];
const kindOf = (r: Resource): VeinKind => SPECS.find((s) => s.res === r)!.kind;

/** Surface tiles hold at most one natural deposit, buried layers two at different depths. */
const PER_TILE: Readonly<Record<Layer, number>> = { surface: 1, underground: 2 };
/** However rich, this share (permille) of a body's tiles stays without a natural deposit in a layer. */
const EMPTY_FLOOR: Readonly<Record<Layer, number>> = { surface: 600, underground: 450 };
/** Number of deposits relative to the normal setting (permille), by abundance step. */
const countShare = (a: number) => (a <= 100 ? 800 + (a - 50) * 4 : 1000 + (a - 100) * 3);

/** Asteroid families: what a small body is made of (permille per group; the rest 1000). */
const FAMILY: readonly Partial<Record<Province, number>>[] = [
  { basin: 2600, mafic: 350, hydrothermal: 350 },
  { weathered: 1500, mafic: 900 },
  { mafic: 3200, hydrothermal: 1400, weathered: 350, basin: 150 },
];

const map = (sec: Sector, layer: Layer) => (layer === 'surface' ? sec.surface : sec.underground);
/** Catalogue order, no empty entries. */
function tidy(sec: Sector, layer: Layer): void {
  const m = map(sec, layer);
  const out: Partial<Record<Resource, number>> = {};
  for (const r of RESOURCES) if (m[r]) out[r] = m[r];
  if (layer === 'surface') sec.surface = out;
  else sec.underground = out;
}

interface Lode {
  spec: Spec;
  layer: Layer;
  tiles: number[];
  /** Tonnes at the normal setting, before the abundance scale. */
  base: number;
  weights: number[];
  form: VeinForm;
  /** Lowest abundance step at which it exists. */
  from: number;
}

/** Depth range (m) of a deposit. */
function depthRange(kind: VeinKind, layer: Layer, u: (k: number) => number, deep: boolean): [number, number] {
  if (layer === 'surface') return [0, 25 + Math.floor(u(1) * 95)];
  const thick = kind === 'dyke' ? 300 + Math.floor(u(1) * 400) : kind === 'branch' ? 250 + Math.floor(u(1) * 300) : 90 + Math.floor(u(1) * 220);
  const lo = deep ? SHALLOW_M : 150;
  const hi = (deep ? DEEPEST_M : SHALLOW_M - 50) - thick;
  const top = Math.floor((lo + u(2) * Math.max(0, hi - lo)) / 10) * 10;
  return [top, top + thick];
}

/** The natural deposits of a body, before the abundance scale (empty list: a barren body). */
function lodesOf(seed: number, body: Body, home: boolean, abundance: number): Lode[] {
  const n = body.sectors.length;
  const g = hash32(seed, body.id, 0x21);
  const frac = (a: number, b: number, c = 0) => hash32(hash32(g, a, b), c, 5) / 4294967296;
  const provinces = Array.from({ length: Math.max(1, Math.round(n / 16)) }, (_, k, count = Math.max(1, Math.round(n / 16))) => ({
    // One province per stretch of the ring, so they never pile up, at a free place inside it.
    at: Math.floor(((k + 0.15 + 0.7 * frac(1, k)) * n) / count) % n,
    kind: PROVINCES[Math.floor(frac(2, k) * PROVINCES.length)]!,
  }));
  const family = body.kind === 'asteroid' ? FAMILY[hash32(g, 3) % FAMILY.length]! : {};
  const out: Lode[] = [];
  const want: { spec: Spec; layer: Layer; j: number; from: number; size: number }[] = [];
  SPECS.forEach((spec, k) => {
    // The start body is an ordinary world; others are poor in one thing and rich in another.
    const rich = home ? 0.8 + 0.5 * frac(10, k) : 0.25 + 1.9 * frac(10, k) * (0.6 + 0.4 * frac(10, k));
    const bias = (family[spec.group] ?? 1000) / 1000;
    for (const layer of ['surface', 'underground'] as const) {
      const q = spec[layer];
      if (!q) continue;
      const mean = (q[1] * n * Math.sqrt(bias)) / 64;
      const roll = frac(11, k, layer === 'surface' ? 1 : 2);
      const at = (a: number) => Math.floor((mean * countShare(a)) / 1000 + roll);
      const size = ((q[0] * 64) / q[1]) * rich * Math.sqrt(bias);
      for (let j = 0; j < at(ABUNDANCE_MAX); j++) want.push({ spec, layer, j, from: ABUNDANCE_STEPS.find((a) => at(a) > j)!, size });
    }
  });
  // Lower settings first: what they place is where it is at every higher one. Rare things before common rock.
  want.sort((a, b) => a.from - b.from || SPECS.indexOf(b.spec) - SPECS.indexOf(a.spec) || a.layer.localeCompare(b.layer) || a.j - b.j);
  const used: Record<Layer, Map<number, Lode[]>> = { surface: new Map(), underground: new Map() };
  for (const w of want) {
    if (w.from > abundance) break;
    const h = hash32(hash32(g, SPECS.indexOf(w.spec), w.layer === 'surface' ? 1 : 2), w.j, 12);
    const u = (k: number) => hash32(h, k, 13) / 4294967296;
    const deep = w.layer === 'underground' && u(3) < 0.42;
    const long = w.layer === 'surface' ? (u(4) < 0.62 ? 1 : u(4) < 0.94 ? 2 : 3) : 1 + Math.floor(u(4) * Math.sqrt(u(4)) * VEIN_TILES);
    const len = Math.min(long, Math.max(1, Math.floor(n / 4)));
    const mine = provinces.filter((p) => p.kind === w.spec.group);
    const home0 = u(5) < 0.8 ? (mine.length && u(6) < 0.75 ? mine : provinces) : null;
    const centre = home0 ? home0[Math.floor(u(7) * home0.length)]!.at : Math.floor(u(7) * n);
    const [d0, d1] = depthRange(w.spec.kind, w.layer, (k) => u(20 + k), deep);
    const cells = used[w.layer];
    const limit = Math.floor((n * (1000 - EMPTY_FLOOR[w.layer])) / 1000);
    const fits = (tiles: number[]) =>
      tiles.every((i) => {
        const here = cells.get(i) ?? [];
        // Not on top of its own kind, nor touching it: two deposits stay two.
        const kin = [i, (i + 1) % n, (i + n - 1) % n].some((x) => (cells.get(x) ?? []).some((l) => l.spec === w.spec));
        return here.length < PER_TILE[w.layer] && !kin && here.every((l) => d1 + 60 < l.form.d0 || d0 > l.form.d1 + 60);
      }) && new Set([...cells.keys(), ...tiles]).size <= limit;
    // A few places around the centre, wider each time; a deposit without room does not exist at any setting.
    for (let k = 0; k < 14; k++) {
      const spread = 2 + k * 0.7;
      const at = (((centre + Math.round((u(30 + k) + u(50 + k) - 1) * spread) - (len >> 1)) % n) + n) % n;
      const tiles = Array.from({ length: len }, (_, x) => (at + x) % n);
      if (!fits(tiles)) continue;
      const lode: Lode = {
        spec: w.spec, layer: w.layer, tiles, from: w.from,
        base: w.size * (0.4 + 1.8 * u(8) * u(8)),
        weights: tiles.map((_, x) => 0.5 + u(70 + x)),
        form: { kind: w.spec.kind, d0, d1, s: tiles.map((i) => hash32(h, i, 14) & 0xffff) },
      };
      out.push(lode);
      for (const i of tiles) cells.set(i, [...(cells.get(i) ?? []), lode]);
      break;
    }
  }
  return out;
}

function addVein(state: Pick<GameState, 'nextId'>, body: Body, res: Resource, layer: Layer, tiles: readonly number[], form: VeinForm): Vein {
  const order = tiles.map((i, k) => [i, form.s[k]!] as const).sort((a, b) => a[0] - b[0]);
  const v: Vein = { id: state.nextId++, resource: res, layer, sectors: order.map((x) => x[0]), form: { ...form, s: order.map((x) => x[1]) } };
  (body.veins ??= []).push(v);
  return v;
}

/** Replace the uniform ground of a fresh species world by sparse deposits. Never called for a loaded world. */
export function layGeology(state: Pick<GameState, 'config' | 'bodies' | 'nextId' | 'homeBodyId'>): void {
  const seed = seedRng(state.config.seed, 'geology')[0];
  for (const body of state.bodies) {
    if (body.surfaceKind !== 'rocky' || !body.sectors.length) continue;
    const home = body.id === state.homeBodyId;
    const abundance = home ? abundanceOf(state.config) : 100;
    body.geology = 2;
    delete body.veins;
    for (const sec of body.sectors) {
      sec.surface = {};
      sec.underground = {};
    }
    const lodes = lodesOf(seed, body, home, abundance);
    const normal = abundance <= 100 ? lodesOf(seed, body, home, 100) : lodes.filter((l) => l.from <= 100);
    for (const spec of SPECS)
      for (const layer of ['surface', 'underground'] as const) {
        const here = lodes.filter((l) => l.spec === spec && l.layer === layer);
        const sum = (list: Lode[]) => list.reduce((a, l) => a + l.base, 0);
        // The setting scales the body's reserve of a resource, however it is shared among the deposits.
        const scale = here.length ? (sum(normal.filter((l) => l.spec === spec && l.layer === layer)) || sum(here)) * (abundance / 100) / sum(here) : 0;
        for (const l of here) {
          const all = l.weights.reduce((a, w) => a + w, 0);
          l.tiles.forEach((i, k) => (map(body.sectors[i]!, layer)[spec.res] = Math.max(1, Math.round((l.base * scale * l.weights[k]!) / all))));
          addVein(state, body, spec.res, layer, l.tiles, l.form);
        }
      }
    for (const sec of body.sectors) for (const layer of ['surface', 'underground'] as const) tidy(sec, layer);
  }
}

/** Starter reserves (t) by resource: the floor of every setting, and what the normal setting gives. */
export const STARTER_FLOOR: Readonly<Partial<Record<Resource, readonly [floor: number, normal: number]>>> = { silicate: [6000, 7500], iron: [4000, 5000], carbon: [2200, 2800], copper: [2600, 3200] };

/**
 * The deposits a state's first mine opens: silicate and iron under it, carbon and copper beside it (on tiles its
 * crews can work, `reach`; else under the mine too). Real reserves in the common ledger, never stock.
 */
export function layStarter2(state: Pick<GameState, 'config' | 'homeBodyId' | 'nextId'>, body: Body, mine: number, reach: readonly number[]): void {
  const n = body.sectors.length;
  const a = body.id === state.homeBodyId ? abundanceOf(state.config) : 100;
  const side = reach.filter((i) => i !== mine);
  const put = (res: Resource, tile: number, salt: number) => {
    const [floor, normal] = STARTER_FLOOR[res]!;
    const amount = Math.max(floor, Math.floor((normal * a) / 100));
    const sec = body.sectors[tile]!;
    const have = sec.surface[res] ?? 0;
    if (have >= amount) return;
    sec.surface[res] = amount;
    tidy(sec, 'surface');
    if (body.veins?.some((v) => v.layer === 'surface' && v.resource === res && v.sectors.includes(tile))) return;
    const h = hash32(hash32(body.id, tile, 0x57), salt, n);
    addVein(state, body, res, 'surface', [tile], { kind: kindOf(res), d0: 0, d1: 40 + (h % 70), s: [h & 0xffff] });
  };
  put('silicate', mine, 1);
  put('iron', mine, 2);
  put('copper', side[0] ?? mine, 3);
  put('carbon', side[1] ?? side[0] ?? mine, 4);
}

/** The shape number of a tile's deposit: from its vein, or (old worlds, exposed ore) from tile and resource alone. */
export function pieceSeed(bodyId: Id, v: Vein | undefined, res: Resource, sector: number): number {
  const k = v?.form ? v.sectors.indexOf(sector) : -1;
  return k >= 0 ? v!.form!.s[k]! : hash32(bodyId * 31 + RESOURCES.indexOf(res), sector, 17) & 0xffff;
}
export const kindFor = (v: Vein | undefined, res: Resource): VeinKind => v?.form?.kind ?? kindOf(res);
