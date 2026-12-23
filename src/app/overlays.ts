/**
 * F4.1-04 map overlays (pure: reads the state, no DOM). Derived once per sim
 * hour by the game and drawn by the renderer; only the viewer's own data and
 * sectors it knows are used (no foreign or unexplored information).
 */
import { depositKnowledge, RESOURCE_SYMBOL, UNKNOWN_SYMBOL } from '../sim/knowledge';
import { colonyFlows } from '../sim/life';
import { planHour, rangeSectors, ZONE_LABEL } from '../sim/economy';
import { type GameState, type Id, type Resource, type ZoneKind } from '../sim/types';

export interface OverlayFlags {
  zones: boolean;
  grid: boolean;
  survey: boolean;
}
export const NO_OVERLAYS: OverlayFlags = { zones: false, grid: false, survey: false };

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
  /** The neighbour tile's analysis shows the same resource (never says anything about unknown ground). */
  left: boolean;
  right: boolean;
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
  /** Underground only: depth of the scanned layer (m). */
  depthM?: number;
}
/** K2-1: colour of an identified resource on the map and its square label (always with its symbol). */
export const RESOURCE_COLOR: Readonly<Record<Resource, string>> = {
  water: '#6fb7d6',
  silicate: '#c8b68d',
  carbon: '#6d6a72',
  iron: '#c0644a',
  nickel: '#9fb08c',
  iridium: '#d7d3e6',
  platinum: '#cfd9e0',
  copper: '#d9843b',
  aluminum: '#a9bccb',
  titanium: '#7f95c9',
  tungsten: '#7d8b7a',
  gold: '#ecc14f',
  lithium: '#d38fb0',
  uranium: '#93c74d',
};
export interface OverlayData {
  bodyId: Id;
  zones: OverlayZone[];
  grid: Map<number, GridMark>;
  survey: OverlaySurvey[];
}

/** Overlay data of one body for the viewer (empty lists when a flag is off or nothing is known). */
export function buildOverlay(state: GameState, viewer: Id, bodyId: Id, flags: OverlayFlags, filter: Resource | null = null): OverlayData {
  const out: OverlayData = { bodyId, zones: [], grid: new Map(), survey: [] };
  const st = state.states.find((s) => s.id === viewer);
  const body = state.bodies.find((b) => b.id === bodyId);
  if (!st || !body) return out;
  const n = body.sectors.length;
  const col = st.life?.colonies.find((c) => c.bodyId === bodyId);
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
    // F5.0-02 / K2-1: one knowledge contract, per layer. Unknown ground shows nothing; seen but
    // unsampled ground only an anonymous '?' signal; analysed ground its resources.
    for (const layer of ['surface', 'underground'] as const) {
      const ks = body.sectors.map((sec) => depositKnowledge(state, viewer, body, sec, layer));
      const has = (i: number, r: Resource) => ks[(i + n) % n]!.items.some((x) => x.resource === r);
      ks.forEach((k, i) => {
        if (k.level === 'unknown') return;
        const depth = layer === 'underground' ? { depthM: body.sectors[i]!.undergroundDepthM } : {};
        if (k.level === 'detected') {
          if (k.signal > 0) out.survey.push({ sector: i, layer, material: null, glyph: UNKNOWN_SYMBOL, amount: null, exact: false, signal: k.signal, items: [], ...depth });
          return;
        }
        const list = filter ? k.items.filter((x) => x.resource === filter) : k.items;
        const top = list[0];
        if (!top) return;
        // Four names per tile: the largest, but an element first found right here always keeps its place.
        const firstHere = (r: Resource) => {
          const rec = st.found?.[r];
          return !!rec && rec.bodyId === bodyId && rec.sector === i && rec.layer === layer && rec.tick > 0;
        };
        const four = [...list.filter((x) => firstHere(x.resource)), ...list.filter((x) => !firstHere(x.resource))].slice(0, 4);
        const items = list.filter((x) => four.includes(x)).map((x) => ({ res: x.resource, amount: x.amount, left: has(i - 1, x.resource), right: has(i + 1, x.resource) }));
        out.survey.push({ sector: i, layer, material: top.resource, glyph: RESOURCE_SYMBOL[top.resource], amount: top.amount, exact: top.exact, signal: 0, items, ...depth });
      });
    }
  }
  return out;
}

/** Legend lines for the map panel. */
export function overlayLegend(flags: OverlayFlags): string[] {
  const l: string[] = [];
  if (flags.zones) l.push(`Bölgeler: ${Object.entries(ZONE_STYLE).map(([k, v]) => `${v.mark}=${ZONE_LABEL[k as ZoneKind]}`).join(' · ')}`);
  if (flags.grid) l.push(`Şebeke: ${Object.values(GRID_STYLE).map((v) => v.label).join(' · ')} (kesikli çizgi = sorun)`);
  if (flags.survey) l.push(`Kaynak: taralı ? = belirti, tür için analiz gerekir · renk + kare simge = tanımlandı · ≈ tahmini, ≈ yoksa ölçülmüş. Yeraltı ayrı taranır (Yeraltı görünümü).`);
  return l;
}
