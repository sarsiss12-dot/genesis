/**
 * F4.1-04 map overlays (pure: reads the state, no DOM). Derived once per sim
 * hour by the game and drawn by the renderer; only the viewer's own data and
 * sectors it knows are used (no foreign or unexplored information).
 */
import { lanes } from '../sim/haulView';
import { depositKnowledge, oreKnowledge, RESOURCE_SYMBOL, UNKNOWN_SYMBOL } from '../sim/knowledge';
import { colonyFlows } from '../sim/life';
import { envOffers, type EnvId, type EnvMatter, type Regime } from '../sim/environs';
import { lastStep, planHour, rangeSectors, ZONE_LABEL } from '../sim/economy';
import { DEEPEST_M, depthBand, kindFor, pieceSeed, SHALLOW_M } from '../sim/geology';
import { buriedRead, veinOf } from '../sim/veins';
import { hasTech } from '../sim/researchState';
import { hash32 } from '../sim/biosphere';
import { type GameState, type Id, type Resource, type Sector, type Vein, type VeinKind, type ZoneKind } from '../sim/types';

export interface OverlayFlags {
  zones: boolean;
  grid: boolean;
  survey: boolean;
  /** LOJİSTİK-1: the ways goods take now. */
  haul?: boolean;
}
export const NO_OVERLAYS: OverlayFlags = { zones: false, grid: false, survey: false, haul: false };

/** Zone colour + dash pattern + letter: never colour alone (colour-blind safe). */
export const ZONE_STYLE: Record<ZoneKind, { color: string; dash: number[]; mark: string }> = {
  housing: { color: '#efe7d7', dash: [], mark: 'K' },
  farm: { color: '#9aa35a', dash: [6, 3], mark: 'T' },
  mining: { color: '#7d9cc0', dash: [2, 3], mark: 'M' },
  industry: { color: '#d3a35d', dash: [8, 3, 2, 3], mark: 'S' },
  energy: { color: '#f0e08a', dash: [4, 4], mark: 'E' },
  protect: { color: '#e57f6b', dash: [1, 4], mark: 'P' },
  mixed: { color: '#b9a58a', dash: [10, 4], mark: 'X' },
};
export type GridMark = 'ok' | 'short' | 'off' | 'node';
export const GRID_STYLE: Record<GridMark, { color: string; dash: number[]; label: string }> = {
  node: { color: '#f0e08a', dash: [], label: 'düğüm' },
  ok: { color: '#7d9cc0', dash: [], label: 'bağlı' },
  short: { color: '#e57f6b', dash: [5, 3], label: 'güç açığı' },
  off: { color: '#e57f6b', dash: [1, 3], label: 'şebekesiz' },
};

export interface OverlayZone {
  id: number;
  name: string;
  kind: ZoneKind;
  layer: 'surface' | 'underground';
  sectors: number[];
  label: string;
}
/** One known deposit of a tile and layer, with where the viewer knows it goes on. */
export interface SeamItem {
  res: Resource;
  amount: number;
  /** The neighbour tile's analysis shows the same deposit (never says anything about unknown ground). */
  left: boolean;
  right: boolean;
  /** KOMPLEKS-2.1: shape of the deposit in this tile, and the numbers of the known neighbours it runs into. */
  kind: VeinKind;
  seed: number;
  joinL: number | null;
  joinR: number | null;
  /** Depth range (m) as finely as the viewer knows it. */
  d0: number;
  d1: number;
  /** Key of the deposit among the viewer's known ones: one label each. */
  vein: string;
  /** Known tonnes of the whole known part (thickness; same for all its tiles). */
  bulk: number;
  /** Several open deposits in one tile stand side by side: from which share of the tile to which. */
  lane?: [number, number];
  /** First found here: its label comes first. */
  first?: true;
  /** Mined out: an empty bed. */
  spent?: true;
}
export interface OverlaySurvey {
  sector: number;
  layer: 'surface' | 'underground';
  /** null: a signal whose mineral type is not analysed yet ('?'). */
  material: Resource | null;
  glyph: string;
  /** Measured value, an analysed estimate (~), or null before analysis. */
  amount: number | null;
  exact: boolean;
  /** Signal class 1-3 before analysis (hatching), 0 afterwards. */
  signal: 0 | 1 | 2 | 3;
  /** Known deposits, largest first (empty before analysis). */
  items: SeamItem[];
  /** Underground only: something below the reach of the scan answered (class 1-3, anonymous). */
  below?: 1 | 2 | 3;
}
/** K2-1: colour of an identified resource on the map and its square label (always with its symbol). Matt mineral tones. */
export const RESOURCE_COLOR: Readonly<Record<Resource, string>> = {
  water: '#6c9fb5',
  silicate: '#b3a27c',
  carbon: '#625e66',
  iron: '#a85f48',
  nickel: '#8d9b78',
  iridium: '#b9b5c9',
  platinum: '#b4bcc2',
  copper: '#5f9784',
  aluminum: '#94a5b1',
  titanium: '#7288ae',
  tungsten: '#74806f',
  gold: '#c9a24a',
  lithium: '#b37e99',
  uranium: '#8aa653',
  silicon: '#d3cbe0',
  magnesium: '#9fb58a',
  phosphate: '#c0b05a',
  boron: '#8a79b8',
  rareEarth: '#c4785f',
};
export interface OverlayData {
  bodyId: Id;
  /** Mineral layer on: bodies, hatched signals and symbols. Off: only what lies open on the ground. */
  minerals: boolean;
  /** Depth (m) down to which the viewer scanned the underground, by tile (absent: dark). */
  reach: Map<number, number>;
  zones: OverlayZone[];
  grid: Map<number, GridMark>;
  survey: OverlaySurvey[];
  /** ENDÜSTRİ-2: sources of the surroundings on the viewer's own tiles, richest first; `work`: a collector is on it. */
  env: OverlayEnv[];
  /** LOJİSTİK-1: the viewer's own ways in use, the busiest first, both directions as one line. */
  lanes?: OverlayLane[];
}
export interface OverlayLane { a: number; b: number; t: number; moving: boolean }
/** Ways drawn at once. */
export const LANES_MAX = 10;
export interface OverlayEnv {
  sector: number;
  items: { id: EnvId; res: EnvMatter; regime: Regime; grade: number; work: boolean }[];
}

/** Overlay data of one body for the viewer (empty lists when a flag is off or nothing is known). */
export function buildOverlay(state: GameState, viewer: Id, bodyId: Id, flags: OverlayFlags, filter: Resource | null = null): OverlayData {
  const out: OverlayData = { bodyId, minerals: flags.survey, reach: new Map(), zones: [], grid: new Map(), survey: [], env: [] };
  const st = state.states.find((s) => s.id === viewer);
  const body = state.bodies.find((b) => b.id === bodyId);
  if (!st || !body) return out;
  const n = body.sectors.length;
  const col = st.life?.colonies.find((c) => c.bodyId === bodyId);
  if (flags.haul && col) {
    const by = new Map<string, OverlayLane>();
    for (const w of lanes(state, col)) {
      const [a, b] = w.a < w.b ? [w.a, w.b] : [w.b, w.a];
      const e = by.get(`${a}-${b}`) ?? { a, b, t: 0, moving: false };
      by.set(`${a}-${b}`, { ...e, t: e.t + w.t, moving: e.moving || w.move > 0 });
    }
    out.lanes = [...by.values()].sort((x, y) => y.t - x.t || x.a - y.a || x.b - y.b).slice(0, LANES_MAX);
  }
  if (flags.zones && col)
    for (const z of col.zones) out.zones.push({ id: z.id, name: z.name, kind: z.kind, layer: z.layer, sectors: rangeSectors(z.from, z.to, n), label: `${ZONE_STYLE[z.kind].mark} ${ZONE_LABEL[z.kind]}` });
  if (flags.grid && col) {
    const f = colonyFlows(state, st, col);
    const g = planHour(state, st, col, f, state.tick, false).grid;
    for (const c of g.components) {
      for (const s of c.served) out.grid.set(s, c.servedKw < c.demandKw ? 'short' : 'ok');
      for (const s of c.nodes) out.grid.set(s, 'node');
    }
    for (const s of g.unconnected) out.grid.set(s, 'off');
  }
  if (flags.survey && body.surfaceKind === 'rocky') {
    // Surroundings need no survey: they follow from the world itself, which who lives there sees.
    const step = col ? lastStep(col) : undefined;
    for (const sec of body.sectors) {
      if (sec.owner !== viewer) continue;
      const busy = new Set<EnvId>([...(sec.macro ?? []).flatMap((c) => (c.collect && c.modules.some((m) => m.type === 'collector') ? [c.collect] : [])), ...(step?.plan.collect ?? []).flatMap((c) => (c.sector === sec.index && c.src && c.milli > 0 ? [c.src] : []))]);
      const items = envOffers(body, sec).filter((x) => !filter || x.src.res === filter).map((x) => ({ id: x.src.id, res: x.src.res, regime: x.src.regime, grade: x.grade, work: busy.has(x.src.id) }));
      if (items.length) out.env.push({ sector: sec.index, items });
    }
    // F5.0-02 / K2-1: one knowledge contract, per layer. Unknown ground shows nothing; seen but
    // unsampled ground only an anonymous '?' signal; analysed ground its resources.
    const fine = !st.assayed || hasTech(st, 'B_GEO_SURVEY');
    for (const layer of ['surface', 'underground'] as const) {
      const ks = body.sectors.map((sec) => depositKnowledge(state, viewer, body, sec, layer));
      const read = (i: number) => ks[i]!.level === 'analysed' || ks[i]!.level === 'measured';
      const amount = (i: number, r: Resource) => ks[i]!.items.find((x) => x.resource === r)?.amount ?? 0;
      const seeds = (v: Vein | undefined, r: Resource, i: number) => pieceSeed(bodyId, v, r, i);
      ks.forEach((k, i) => {
        if (k.level === 'unknown') return;
        if (layer === 'underground' && (st.assayed || body.sectors[i]!.owner === viewer)) out.reach.set(i, body.geology && st.assayed && !st.deepest?.[String(bodyId)]?.includes(i) ? SHALLOW_M : DEEPEST_M);
        if (k.level === 'detected') {
          if (k.signal > 0) out.survey.push({ sector: i, layer, material: null, glyph: UNKNOWN_SYMBOL, amount: null, exact: false, signal: k.signal, items: [] });
          return;
        }
        // ENDÜSTRİ-1: the filter also keeps ores the viewer knows to hold the chosen one as a component.
        const holds = (r: Resource) => {
          if (!filter || r === filter) return true;
          const v = veinOf(body, layer, r, i);
          return !!v && !!oreKnowledge(state, viewer, body, v)?.parts?.some((p) => p.resource === filter);
        };
        const list = filter ? k.items.filter((x) => holds(x.resource)) : k.items;
        const item = (res: Resource, t: number, v: Vein | undefined, rank: number): SeamItem => {
          const next = (d: number) => (i + d + n) % n;
          const goes = (d: number) => read(next(d)) && amount(next(d), res) > 0 && t > 0 && (v ? v.sectors.includes(next(d)) : !veinOf(body, layer, res, next(d)));
          const [left, right] = [goes(-1), goes(1)];
          const known = v ? v.sectors.filter((x) => read(x) && amount(x, res) > 0) : [i];
          // Old ground has no shapes: they follow from tile and resource, stacked around its one layer depth.
          const top = Math.min(body.sectors[i]!.undergroundDepthM, DEEPEST_M - 900) * 0.6 + 60 + rank * 130;
          const own = v?.form ?? (layer === 'surface' ? { d0: 0, d1: 40 + (hash32(i, rank, 7) % 60) } : { d0: Math.floor(top), d1: Math.floor(top) + 190 });
          const { d0, d1 } = fine ? own : depthBand(own);
          const rec = st.found?.[res];
          return {
            res, amount: t, left, right, kind: kindFor(v, res), seed: seeds(v, res, i), joinL: left ? seeds(v, res, next(-1)) : null, joinR: right ? seeds(v, res, next(1)) : null,
            d0, d1, vein: v ? `v${v.id}` : `${res}:${i}`, bulk: v ? known.reduce((a, x) => a + amount(x, res), 0) / Math.max(1, known.length) : t,
            ...(rec && rec.bodyId === bodyId && rec.sector === i && rec.layer === layer && rec.tick > 0 ? { first: true as const } : {}), ...(t > 0 ? {} : { spent: true as const }),
          };
        };
        const items = list.map((x, rank) => item(x.resource, x.amount, veinOf(body, layer, x.resource, i), rank));
        // A worked-out part of a deposit this viewer has read stays visible as an empty bed.
        for (const v of body.veins ?? []) if (v.layer === layer && v.sectors.includes(i) && holds(v.resource) && (map(body.sectors[i]!, layer)[v.resource] ?? 0) <= 0 && (layer === 'surface' || buriedRead(st, body, i, v.resource))) items.push(item(v.resource, 0, v, items.length));
        // Side by side at the surface: what runs in from the left first, what goes on to the right last.
        if (layer === 'surface') {
          const all = k.items.map((x) => item(x.resource, x.amount, veinOf(body, layer, x.resource, i), 0)).sort((a, b) => Number(b.left) - Number(a.left) || Number(a.right) - Number(b.right) || a.seed - b.seed);
          if (all.length > 1) for (const it of items) { const at = all.findIndex((x) => x.res === it.res); if (at >= 0) it.lane = [at / all.length, (at + 1) / all.length]; }
        }
        const top = list[0];
        if (!items.length && !k.below) return;
        out.survey.push({ sector: i, layer, material: top?.resource ?? null, glyph: top ? RESOURCE_SYMBOL[top.resource] : k.below ? UNKNOWN_SYMBOL : '', amount: top?.amount ?? null, exact: top?.exact ?? false, signal: 0, items, ...(k.below ? { below: k.below } : {}) });
      });
    }
  }
  return out;
}
/** ENDÜSTRİ-1: components the viewer knows in the ores of a body (filter choices beside what was found itself). */
export function knownParts(state: GameState, viewer: Id, bodyId: Id): Set<Resource> {
  const body = state.bodies.find((b) => b.id === bodyId);
  const out = new Set<Resource>();
  for (const v of body?.veins ?? []) for (const p of oreKnowledge(state, viewer, body!, v)?.parts ?? []) out.add(p.resource);
  return out;
}
const map = (sec: Sector, layer: Vein['layer']) => (layer === 'surface' ? sec.surface : sec.underground);

/** Legend lines for the map panel. */
export function overlayLegend(flags: OverlayFlags): string[] {
  const l: string[] = [];
  if (flags.zones) l.push(`Bölgeler: ${Object.entries(ZONE_STYLE).map(([k, v]) => `${v.mark}=${ZONE_LABEL[k as ZoneKind]}`).join(' · ')}`);
  if (flags.grid) l.push(`Şebeke: ${Object.values(GRID_STYLE).map((v) => v.label).join(' · ')} (kesikli çizgi = sorun)`);
  if (flags.haul) l.push('Lojistik: yay = kullanılan taşıma yolu (düz: yolda yük var, kesikli: sırada bekliyor) · kutu simgesi = ekiplerin taşıdığı yük; araçlar kendi simgeleriyle görünür');
  if (flags.survey) l.push(`Maden: taralı ? = belirti, tür için analiz gerekir · renk + simge = tanımlanmış damar (dokununca ayrıntı) · ◆ sonlu yatak; ∞ çevresel, ↻ yenilenebilir kaynak (seçili karoda ve çalışan toplayıcıda) · soluk boş hat = tükendi. Yeraltı ayrı taranır; karanlık = taranmadı.`);
  return l;
}
