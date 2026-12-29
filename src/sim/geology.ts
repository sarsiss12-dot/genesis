/**
 * KOMPLEKS-2.1: the geology of new species worlds; ENDÜSTRİ-1: with fifteen ore families, body traits and ore bodies
 * of several components (`Body.geology` 3; worlds with 2 keep their ground).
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
 * - Which families a world holds is chance leaning on its traits (`profileOf`): no world has everything, and one in
 *   ten is rich in something rare. Number, size, depth and grade of deposits are drawn separately.
 * - The first mine of every state gets real starter deposits with a floor that no setting undercuts.
 * - Worlds made before (no `geology`) are never touched: they keep their tonnes, and their pictures derive
 *   shapes from the tile and resource.
 */
import { hash32 } from './biosphere';
import { FAMILIES, FAMILY_IDS, layOre, plainOre, TOTAL_WEIGHT, type Family, type GeoProfile, type Province } from './ores';
import { seedRng } from './rng';
import { CORE_LODES, rockClass } from './smallBodies';
import { RESOURCES, type Body, type GameState, type Id, type OreBody, type Resource, type Sector, type Vein, type VeinForm, type VeinKind } from './types';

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

/** A depth range as an estimate: whole 100 m, never narrower than it is. */
export const depthBand = (f: Pick<VeinForm, 'd0' | 'd1'>) => ({ d0: Math.floor(f.d0 / 100) * 100, d1: Math.ceil(f.d1 / 100) * 100 });

const PROVINCES: readonly Province[] = ['mafic', 'hydrothermal', 'weathered', 'basin'];
interface Spec {
  res: Resource;
  group: Province;
  kind: VeinKind;
  likes: Partial<GeoProfile>;
  rare: boolean;
  /** Mean tonnes of one deposit and mean number of deposits per 64 tiles, by layer. */
  surface?: readonly [t: number, count: number];
  underground?: readonly [t: number, count: number];
}
/**
 * ENDÜSTRİ-1 (geology 3): the number of deposits follows the family weights, their size the family's own mean
 * (sim/ores). DEPOSITS is the mean number per 64 tiles of all families together, about what geology 2 had.
 */
const DEPOSITS = 27;
const SPECS: readonly Spec[] = [
  ...FAMILY_IDS.map((res): Spec => {
    const f = FAMILIES[res];
    const count = (DEPOSITS * f.weight) / TOTAL_WEIGHT;
    return { res, group: f.group, kind: f.kind, likes: f.likes, rare: f.weight <= 15, surface: [f.size[0], (count * f.open) / 1000], underground: [f.size[1], (count * (1000 - f.open)) / 1000] };
  }),
  { res: 'water', group: 'basin', kind: 'lens', likes: { ice: 1, ocean: 1 }, rare: false, underground: [35_000, 1.8] },
];
/** Ice at the open surface of the small bodies near the planets, where their kind has any. */
const BARE_ICE = [24_000, 6] as const;
const OLD_KIND: Partial<Record<Resource, VeinKind>> = { silicon: 'lens', gold: 'dyke', iridium: 'cluster', platinum: 'cluster' };
const kindOf = (r: Resource): VeinKind => SPECS.find((s) => s.res === r)?.kind ?? OLD_KIND[r]!;

/**
 * ENDÜSTRİ-1: five continuous traits of a body (0..1000), from the seed and from what the body is: its sea, its
 * temperature, whether it is a small body. The start body stays near the middle, others reach the ends.
 */
export function profileOf(seed: number, body: Pick<Body, 'id' | 'kind' | 'climate' | 'seaLevelM' | 'sectors'>, home: boolean): GeoProfile {
  const g = hash32(seed, body.id, 0x31);
  const u = (k: number) => hash32(g, k, 3) / 4294967296;
  const small = body.kind === 'asteroid';
  const n = Math.max(1, body.sectors.length);
  const wet = body.sectors.filter((q) => q.elevationM < body.seaLevelM).length / n;
  const cold = small ? 0.3 : Math.max(0, Math.min(1, (270 - (body.climate?.tempK ?? 200)) / 170));
  const mix = (roll: number, known: number, share: number) => Math.round(1000 * (home ? 0.3 + 0.4 * roll : roll) * (1 - share) + 1000 * known * share);
  // A small body is mostly one thing: metal, rock or ice with carbon.
  const kind = small ? hash32(g, 9) % 3 : -1;
  const lean = (k: number, roll: number) => (small ? (kind === k ? 0.7 + 0.3 * roll : 0.25 * roll) : roll);
  return { rock: mix(lean(0, u(1)), 0.5, 0.2), metal: mix(lean(1, u(2)), 0.5, 0), volcanic: small ? 0 : mix(u(3), 0.5, 0), ocean: mix(small ? lean(2, u(4)) * 0.5 : u(4), Math.min(1, wet * 1.6), small ? 0 : 0.6), ice: mix(lean(2, u(5)), cold, small ? 0 : 0.7) };
}
/** How well a body suits a family (permille; 1000: an ordinary world). */
export function suits(p: GeoProfile, likes: Partial<GeoProfile>): number {
  let a = 0;
  let w = 0;
  for (const [k, v] of Object.entries(likes) as [keyof GeoProfile, number][]) {
    a += p[k] * v;
    w += v;
  }
  return Math.round((2 * a) / Math.max(1, w));
}

/** Surface tiles hold at most one natural deposit, buried layers two at different depths. */
const PER_TILE: Readonly<Record<Layer, number>> = { surface: 1, underground: 2 };
/** However rich, this share (permille) of a body's tiles stays without a natural deposit in a layer. */
const EMPTY_FLOOR: Readonly<Record<Layer, number>> = { surface: 600, underground: 450 };
/** Number of deposits relative to the normal setting (permille), by abundance step. */
const countShare = (a: number) => (a <= 100 ? 800 + (a - 50) * 4 : 1000 + (a - 100) * 3);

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
  ore: OreBody;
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
  // A small body near a planet has its own kind (sim/smallBodies); everything else is read from the seed.
  const profile = body.family ? body.traits! : profileOf(seed, body, home);
  const out: Lode[] = [];
  const want: { spec: Spec; layer: Layer; j: number; from: number; size: number; fit: number }[] = [];
  SPECS.forEach((spec, k) => {
    // How often a family occurs and how large its deposits are: two separate draws, both leaning on the traits.
    const fit = suits(profile, spec.likes) / 1000;
    const lean = home ? 0.5 + 0.5 * fit : fit ** 1.5;
    // Now and then a world is rich in something rare.
    const rich = spec.rare && frac(12, k) < 0.1 ? 3 : 1;
    const bulk = (home ? 0.8 + 0.4 * frac(10, k) : 0.4 + 1.2 * frac(10, k)) * (0.75 + 0.25 * fit) * (rich > 1 ? 1.4 : 1);
    for (const layer of ['surface', 'underground'] as const) {
      const q = spec[layer] ?? (body.family && spec.res === 'water' && layer === 'surface' ? BARE_ICE : undefined);
      if (!q) continue;
      const mean = (q[1] * n * lean * rich) / 64;
      const roll = frac(11, k, layer === 'surface' ? 1 : 2);
      const at = (a: number) => Math.floor((mean * countShare(a)) / 1000 + roll);
      const size = q[0] * bulk;
      for (let j = 0; j < at(ABUNDANCE_MAX); j++) want.push({ spec, layer, j, from: ABUNDANCE_STEPS.find((a) => at(a) > j)!, size, fit: Math.round(fit * 1000) });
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
        ore: layOre(w.spec.res, h, w.fit),
        form: { kind: w.spec.kind, d0, d1, s: tiles.map((i) => hash32(h, i, 14) & 0xffff) },
      };
      out.push(lode);
      for (const i of tiles) cells.set(i, [...(cells.get(i) ?? []), lode]);
      break;
    }
  }
  return out;
}

/** ASTEROİT-1.1: the one rich lode of a small body, if it has one: on ground where nothing else lies in its layer (null: none, or no room). */
function coreLode(seed: number, body: Body, lodes: readonly Lode[]): Lode | null {
  const { share, ores } = CORE_LODES[rockClass(body.traits!)];
  const h = hash32(hash32(seed, body.id, 0x5c), 0, 21);
  const u = (k: number) => hash32(h, k, 23) / 4294967296;
  if (u(0) * 1000 >= share) return null;
  let roll = u(1) * ores.reduce((a, o) => a + o[1], 0);
  const [res, , low, high] = ores.find((o) => (roll -= o[1]) < 0) ?? ores[ores.length - 1]!;
  const spec = SPECS.find((s) => s.res === res)!;
  const n = body.sectors.length;
  // Mostly bare rock at the surface; the rest below, within reach of a plain deep scan.
  for (const layer of u(2) < 0.75 ? (['surface', 'underground'] as const) : (['underground', 'surface'] as const)) {
    const taken = new Set(lodes.filter((l) => l.layer === layer || l.spec === spec).flatMap((l) => l.tiles));
    const start = Math.floor(u(3) * n);
    const at = Array.from({ length: n }, (_, k) => (start + k) % n).find((i) => !taken.has(i));
    if (at === undefined) continue;
    const tiles = u(4) < 0.5 && !taken.has((at + 1) % n) ? [at, (at + 1) % n] : [at];
    const [d0, d1] = depthRange(spec.kind, layer, (k) => u(20 + k), false);
    return {
      spec, layer, tiles, from: 100, base: FAMILIES[res as Family].size[0] * (0.25 + 0.45 * u(5)), weights: tiles.map((_, k) => 0.5 + u(70 + k)),
      form: { kind: spec.kind, d0, d1, s: tiles.map((i) => hash32(h, i, 14) & 0xffff) }, ore: { g: Math.round(low + (high - low) * u(6)) },
    };
  }
  return null;
}

function addVein(state: Pick<GameState, 'nextId'>, body: Body, res: Resource, layer: Layer, tiles: readonly number[], form: VeinForm, ore: OreBody): Vein {
  const order = tiles.map((i, k) => [i, form.s[k]!] as const).sort((a, b) => a[0] - b[0]);
  const v: Vein = { id: state.nextId++, resource: res, layer, sectors: order.map((x) => x[0]), form: { ...form, s: order.map((x) => x[1]) }, ore };
  (body.veins ??= []).push(v);
  return v;
}

/** Write the geological traits into the rocky bodies of a species world (new worlds, and older ones when loaded). */
export function layTraits(state: Pick<GameState, 'config' | 'bodies' | 'homeBodyId'>): void {
  const seed = seedRng(state.config.seed, 'geology')[0];
  for (const b of state.bodies) if (b.surfaceKind === 'rocky' && b.sectors.length && b.kind !== 'star') b.traits ??= profileOf(seed, b, b.id === state.homeBodyId);
}

/** Replace the uniform ground of a fresh species world by sparse deposits. Never called for a loaded world. */
export function layGeology(state: Pick<GameState, 'config' | 'bodies' | 'nextId' | 'homeBodyId'>): void {
  layTraits(state);
  for (const body of state.bodies) layBody(state, body);
}
/** The deposits of one body. */
export function layBody(state: Pick<GameState, 'config' | 'nextId' | 'homeBodyId'>, body: Body): void {
  const seed = seedRng(state.config.seed, 'geology')[0];
  if (body.surfaceKind !== 'rocky' || !body.sectors.length) return;
  const home = body.id === state.homeBodyId;
  const abundance = home ? abundanceOf(state.config) : 100;
  body.geology = 3;
  delete body.veins;
  for (const sec of body.sectors) {
    sec.surface = {};
    sec.underground = {};
  }
  const lodes = lodesOf(seed, body, home, abundance);
  const core = state.config.richStones && body.family ? coreLode(seed, body, lodes) : null;
  const normal = abundance <= 100 ? lodesOf(seed, body, home, 100) : lodes.filter((l) => l.from <= 100);
  for (const spec of SPECS)
    for (const layer of ['surface', 'underground'] as const) {
      const here = lodes.filter((l) => l.spec === spec && l.layer === layer);
      const sum = (list: Lode[]) => list.reduce((a, l) => a + l.base, 0);
      // The setting scales the body's reserve of a resource, however it is shared among the deposits.
      // What only a rich setting has comes in its own size: it adds to the reserve, it does not double.
      const usual = sum(normal.filter((l) => l.spec === spec && l.layer === layer));
      const scale = !here.length ? 0 : usual ? (usual * (abundance / 100)) / sum(here) : 1;
      for (const l of here) {
        const all = l.weights.reduce((a, w) => a + w, 0);
        l.tiles.forEach((i, k) => (map(body.sectors[i]!, layer)[spec.res] = Math.max(1, Math.round((l.base * scale * l.weights[k]!) / all))));
        addVein(state, body, spec.res, layer, l.tiles, l.form, l.ore);
      }
    }
  // Last: every other deposit of the stone has the tonnes, place and number it had without it.
  if (core) {
    const all = core.weights.reduce((a, w) => a + w, 0);
    core.tiles.forEach((i, k) => {
      const m = map(body.sectors[i]!, core.layer);
      m[core.spec.res] = (m[core.spec.res] ?? 0) + Math.max(1, Math.round((core.base * core.weights[k]!) / all));
    });
    addVein(state, body, core.spec.res, core.layer, core.tiles, core.form, core.ore);
  }
  for (const sec of body.sectors) for (const layer of ['surface', 'underground'] as const) tidy(sec, layer);
}

/** Starter reserves (t) by resource: the floor of every setting, and what the normal setting gives. */
export const STARTER_FLOOR: Readonly<Partial<Record<Resource, readonly [floor: number, normal: number]>>> = { silicate: [9000, 15000], iron: [4000, 5000], carbon: [2200, 2800], copper: [2600, 3200] };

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
    addVein(state, body, res, 'surface', [tile], { kind: kindOf(res), d0: 0, d1: 40 + (h % 70), s: [h & 0xffff] }, plainOre(res));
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
