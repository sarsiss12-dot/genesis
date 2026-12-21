/**
 * F4.1-04 map overlays (pure: reads the state, no DOM). Derived once per sim
 * hour by the game and drawn by the renderer; only the viewer's own data and
 * sectors it knows are used (no foreign or unexplored information).
 */
import { colonyFlows } from '../sim/life';
import { isAssayed, MATERIAL_GLYPH, MATERIAL_LABEL, planHour, rangeSectors, siteEstimate, ZONE_LABEL } from '../sim/economy';
import { RESOURCES, type GameState, type Id, type Resource, type ZoneKind } from '../sim/types';
import { isKnown } from '../sim/explore';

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
export interface OverlaySurvey {
  sector: number;
  material: Resource;
  glyph: string;
  /** Exact value after an assay, otherwise an order-of-magnitude estimate. */
  amount: number;
  exact: boolean;
}
export interface OverlayData {
  bodyId: Id;
  zones: OverlayZone[];
  grid: Map<number, GridMark>;
  survey: OverlaySurvey[];
}

/** Overlay data of one body for the viewer (empty lists when a flag is off or nothing is known). */
export function buildOverlay(state: GameState, viewer: Id, bodyId: Id, flags: OverlayFlags): OverlayData {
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
    for (const sec of body.sectors) {
      // Strict: a body outside the knowledge map shows nothing (no deposit leak).
      if (st.known && !isKnown(st, bodyId, sec.index)) continue;
      // Largest known surface deposit (the one a mine would reach first).
      let best: Resource | null = null;
      let v = 0;
      for (const r of RESOURCES)
        if ((sec.surface[r] ?? 0) > v) {
          best = r;
          v = sec.surface[r]!;
        }
      if (!best) continue;
      const exact = isAssayed(st, bodyId, sec.index);
      out.survey.push({ sector: sec.index, material: best, glyph: MATERIAL_GLYPH[best], amount: exact ? v : siteEstimate(v), exact });
    }
  }
  return out;
}

/** Legend lines for the map panel. */
export function overlayLegend(flags: OverlayFlags): string[] {
  const l: string[] = [];
  if (flags.zones) l.push(`Bölgeler: ${Object.entries(ZONE_STYLE).map(([k, v]) => `${v.mark}=${ZONE_LABEL[k as ZoneKind]}`).join(' · ')}`);
  if (flags.grid) l.push(`Şebeke: ${Object.values(GRID_STYLE).map((v) => v.label).join(' · ')} (kesikli çizgi = sorun)`);
  if (flags.survey) l.push(`Kaynak: yalnız keşfedilmiş sektörler; ≈ değer = tahmin (analiz yok). ${RESOURCES.slice(0, 6).map((r) => `${MATERIAL_GLYPH[r]} ${MATERIAL_LABEL[r]}`).join(' · ')}`);
  return l;
}
