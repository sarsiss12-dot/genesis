/**
 * Single knowledge contract (F5.0-02). Every player-facing reader (sector
 * card, overlays, map fog, picking, network projection, AI scoring) asks this
 * module what a viewer knows instead of reading raw sector state.
 *
 * Levels of deposit knowledge for one sector and layer:
 * - unknown:  the sector is unexplored (or the body is not in the viewer's
 *             knowledge map at all): nothing, not even emptiness, is shown.
 * - detected: the surface has been seen but not sampled. Only an anonymous
 *             signal class ("?") exists; the mineral types stay hidden.
 * - analysed: a sample was analysed: types and an estimated reserve
 *             (two significant digits, "~").
 * - measured: precise geology (research `B_GEO_SURVEY`) or a classic world
 *             without fog: exact tonnes.
 *
 * K2-1: the two layers are separate knowledge. The surface sample (`assayed`) says nothing about the
 * underground; that layer is dark until its own scan (`deep`, technology B_DEEP_SURVEY + a probe).
 * KOMPLEKS-2.1: that scan reads down to SHALLOW_M; what lies deeper only gives an anonymous signal (`below`)
 * until the tile is scanned again with better instruments (C_INSTRUMENTS, `deepest`).
 *
 * Classic worlds (`known`/`assayed` null) keep their fog-free behaviour.
 */
import { isKnown } from './explore';
import { hasTech } from './researchState';
import { buriedRead } from './veins';
import { RESOURCES, type Body, type GameState, type Id, type PoliticalState, type Resource, type ResourceMap, type Sector, type Vein } from './types';

export type DepositLevel = 'unknown' | 'detected' | 'analysed' | 'measured';

export interface DepositItem {
  resource: Resource;
  /** Tonnes as the viewer knows them (rounded when not measured). */
  amount: number;
  exact: boolean;
}
export interface DepositKnowledge {
  level: DepositLevel;
  /** Detected only: 0 nothing visible, 1 trace, 2 moderate, 3 strong signal. */
  signal: 0 | 1 | 2 | 3;
  /** Analysed/measured only, largest first (ties: catalogue order). */
  items: DepositItem[];
  /** Scanned underground only: anonymous signal of what lies below the reach of the scan (absent: none). */
  below?: 1 | 2 | 3;
  /** Detected only: sounded from orbit (small bodies), not seen at the surface. */
  radar?: true;
}

/** Official chemical symbols (molecules as formulas; silicate rock mix as a labelled symbol). */
export const RESOURCE_SYMBOL: Record<Resource, string> = {
  water: 'H₂O',
  silicate: 'SiOₓ',
  carbon: 'C',
  iron: 'Fe',
  nickel: 'Ni',
  iridium: 'Ir',
  platinum: 'Pt',
  copper: 'Cu',
  aluminum: 'Al',
  titanium: 'Ti',
  tungsten: 'W',
  gold: 'Au',
  lithium: 'Li',
  uranium: 'U',
  silicon: 'Si',
  magnesium: 'Mg',
  phosphate: 'PO₄',
  boron: 'B',
  rareEarth: 'NT',
};
export const UNKNOWN_SYMBOL = '?';

function stateOf(state: Pick<GameState, 'states'>, viewer: Id | null | undefined): PoliticalState | undefined {
  return viewer == null ? undefined : state.states.find((x) => x.id === viewer);
}

/**
 * Whether the viewer knows a sector. A state with a knowledge map knows
 * nothing on a body missing from that map (same rule as `explore.isKnown`;
 * before F5.0 the renderer treated a missing body as fully known).
 */
export function knowsSector(state: Pick<GameState, 'states'>, viewer: Id | null | undefined, bodyId: Id, sector: number): boolean {
  const me = stateOf(state, viewer);
  if (!me?.known) return true;
  return isKnown(me, bodyId, sector);
}

/** Curried form for per-frame loops. */
export function knowsFn(state: Pick<GameState, 'states'>, viewer: Id | null | undefined): (bodyId: Id, sector: number) => boolean {
  const me = stateOf(state, viewer);
  if (!me?.known) return () => true;
  return (bodyId, sector) => isKnown(me, bodyId, sector);
}

/** Geography of a sector (relief, land/liquid): explored or coarsely mapped (F5.0-02 start map). */
export function mapsFn(state: Pick<GameState, 'states'>, viewer: Id | null | undefined): (bodyId: Id, sector: number) => boolean {
  const me = stateOf(state, viewer);
  if (!me?.known) return () => true;
  const mapped = me.mapped;
  return (bodyId, sector) => isKnown(me, bodyId, sector) || (!!mapped && (mapped[String(bodyId)]?.includes(sector) ?? false));
}

/** Whether a body is known to the viewer at all (any explored sector, or no fog). */
export function knowsBody(state: Pick<GameState, 'states'>, viewer: Id | null | undefined, bodyId: Id): boolean {
  const me = stateOf(state, viewer);
  if (!me?.known) return true;
  return (me.known[String(bodyId)]?.length ?? 0) > 0;
}

/** Two significant digits (an analysed estimate, never the hidden exact value unless it is that round). */
export function roughTonnes(v: number): number {
  if (v <= 0) return 0;
  if (v < 100) return Math.max(10, Math.round(v / 10) * 10);
  let p = 1;
  while (p * 100 <= v) p *= 10;
  return Math.round(v / p) * p;
}

function signalOf(m: ResourceMap): 0 | 1 | 2 | 3 {
  let t = 0;
  for (const r of RESOURCES) t += m[r] ?? 0;
  return t <= 0 ? 0 : t < 1000 ? 1 : t < 100_000 ? 2 : 3;
}

function analysed(st: PoliticalState, bodyId: Id, sector: number): boolean {
  return !st.assayed || (st.assayed[String(bodyId)]?.includes(sector) ?? false);
}

/** What the viewer knows about one sector's deposits on a layer. */
export function depositKnowledge(state: Pick<GameState, 'states'>, viewer: Id | null | undefined, body: Body, sec: Pick<Sector, 'index' | 'surface' | 'underground' | 'owner'>, layer: 'surface' | 'underground' = 'surface'): DepositKnowledge {
  const me = stateOf(state, viewer);
  const map = layer === 'surface' ? sec.surface : sec.underground;
  // Ice on a small body is seen at once and is no sign of an ore.
  const signal = (m: ResourceMap) => signalOf(body.kind === 'asteroid' ? { ...m, water: 0 } : m);
  const all = (exact: boolean): DepositItem[] =>
    RESOURCES.filter((r) => (map[r] ?? 0) > 0 && (layer === 'surface' || buriedRead(me!, body, sec.index, r)))
      .map((r) => ({ resource: r, amount: exact ? map[r]! : roughTonnes(map[r]!), exact }))
      .sort((a, b) => b.amount - a.amount || RESOURCES.indexOf(a.resource) - RESOURCES.indexOf(b.resource));
  if (!me) return { level: 'unknown', signal: 0, items: [] };
  // Classic fog-free world: everything is measured.
  if (!me.known && !me.assayed) return { level: 'measured', signal: 0, items: all(true) };
  if (me.known && !isKnown(me, body.id, sec.index)) return { level: 'unknown', signal: 0, items: [] };
  if (layer === 'underground') {
    if (!me.deep?.[String(body.id)]?.includes(sec.index)) return me.sounded?.[String(body.id)]?.includes(sec.index) ? { level: 'detected', signal: signal(map), items: [], radar: true } : { level: 'unknown', signal: 0, items: [] };
  } else if (!analysed(me, body.id, sec.index)) return { level: 'detected', signal: signal(map), items: [] };
  const precise = hasTech(me, 'B_GEO_SURVEY');
  const items = all(precise);
  if (layer === 'underground') {
    const below = signal(Object.fromEntries(RESOURCES.filter((r) => !items.some((i) => i.resource === r)).map((r) => [r, map[r] ?? 0])));
    if (below > 0) return { level: precise ? 'measured' : 'analysed', signal: 0, items, below: below as 1 | 2 | 3 };
  }
  return { level: precise ? 'measured' : 'analysed', signal: 0, items };
}

/** ENDÜSTRİ-1: what the viewer knows about the rock of a deposit. */
export interface OreKnowledge {
  /** Share of the main component (ppm of the ore mass); `exact` false: a rough estimate. */
  g: number;
  exact: boolean;
  /** Further components by share, largest first; null: not told apart yet (takes B_GEO_SURVEY). */
  parts: { resource: Resource; share: number }[] | null;
}
export const roughGrade = (g: number): number => roundSig(g, 1);
/**
 * The ore of a vein for a viewer: nothing without an analysed tile of it; an analysis tells the rough grade, the
 * precise survey the exact one and the other components. The one reader for cards, AI and the network view.
 */
export function oreKnowledge(state: Pick<GameState, 'states'>, viewer: Id | null | undefined, body: Body, v: Vein): OreKnowledge | null {
  const me = stateOf(state, viewer);
  if (!me || !v.ore) return null;
  const read = v.sectors.some((i) => {
    if (me.known && !isKnown(me, body.id, i)) return false;
    return v.layer === 'surface' ? analysed(me, body.id, i) : buriedRead(me, body, i, v.resource);
  });
  if (!read) return null;
  if (me.assayed && !hasTech(me, 'B_GEO_SURVEY')) return { g: roughGrade(v.ore.g), exact: false, parts: null };
  return { g: v.ore.g, exact: true, parts: (v.ore.with ?? []).map(([resource, share]) => ({ resource, share })).sort((a, b) => b.share - a.share) };
}
/** Share of the ore mass as text: percent, or grams per tonne for traces. */
export function shareText(ppm: number, exact = true): string {
  const p = ppm / 10_000;
  return (exact ? '' : '~') + (ppm < 1000 ? `${ppm} g/t` : `%${(p >= 10 ? Math.round(p) : Math.round(p * 10) / 10).toLocaleString('tr-TR')}`);
}

/** Player-facing text of a deposit reading. */
export function depositText(k: DepositKnowledge): string {
  if (k.level === 'unknown') return 'bilinmiyor';
  if (k.level === 'detected') return [k.radar ? 'radarda belirti yok' : 'yüzeyde belirti yok', '? zayıf belirti', '? orta belirti', '? güçlü belirti'][k.signal]! + (k.radar ? ' (yörünge radarı; tür için derin tarama gerekir)' : ' (tür için numune analizi gerekir)');
  const below = k.below ? `daha derinde ${['', 'zayıf', 'orta', 'güçlü'][k.below]} sinyal (?)` : '';
  if (!k.items.length) return below || 'boş';
  return k.items.map((i) => `${RESOURCE_SYMBOL[i.resource]} ${i.exact ? '' : '~'}${i.amount.toLocaleString('tr-TR')} t`).join(', ') + (below ? ` · ${below}` : '');
}

/** The value the viewer may use for a resource in planning (0 when not analysed). */
export function knownAmount(k: DepositKnowledge, r: Resource): number {
  return k.items.find((i) => i.resource === r)?.amount ?? 0;
}

/** Projected deposit map for the network view (same contract; null = unknown). */
export function projectedDeposits(k: DepositKnowledge): ResourceMap | null {
  if (k.level === 'unknown' || k.level === 'detected') return null;
  const out: ResourceMap = {};
  for (const i of k.items) out[i.resource] = i.amount;
  return out;
}

/** Round to `digits` significant digits (sign kept; 0 stays 0): rough positions and sizes (F5.1-01). */
export function roundSig(v: number, digits: number): number {
  if (v === 0 || !Number.isFinite(v)) return 0;
  const a = Math.abs(v);
  let p = 1;
  while (p * 10 ** digits <= a) p *= 10;
  while (p > 1e-9 && a < p * 10 ** (digits - 1)) p /= 10;
  return Math.sign(v) * Math.round(a / p) * p;
}

/** F5.1-04: what the viewer knows of a buried layer's depth: unknown, a 250 m band (analysed) or exact (measured). */
export function depthText(level: DepositKnowledge['level'], depthM: number): string {
  if (level === 'unknown' || level === 'detected') return 'derinlik bilinmiyor';
  if (level === 'measured') return `derinlik ${depthM} m`;
  const lo = Math.floor(depthM / 250) * 250;
  return `derinlik ${lo}–${lo + 250} m`;
}
