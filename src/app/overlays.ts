/**
 * F4.1-04 map overlays (pure: reads the state, no DOM). Derived once per sim
 * hour by the game and drawn by the renderer; only the viewer's own data and
 * sectors it knows are used (no foreign or unexplored information).
 */
import { depositKnowledge, RESOURCE_SYMBOL, UNKNOWN_SYMBOL } from '../sim/knowledge';
import { colonyFlows } from '../sim/life';
import { MATERIAL_LABEL, planHour, rangeSectors, ZONE_LABEL } from '../sim/economy';
import { RESOURCES, type GameState, type Id, type Resource, type ZoneKind } from '../sim/types';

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
  /** null: a signal whose mineral type is not analysed yet ('?'). */
  material: Resource | null;
  glyph: string;
  /** Measured value, an analysed estimate (~), or null before analysis. */
  amount: number | null;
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
      // F5.0-02: one knowledge contract. Unknown sectors show nothing; seen but unsampled ones only
      // an anonymous '?' signal; analysed ones the official symbol of the largest deposit (estimate).
      const k = depositKnowledge(state, viewer, body, sec, 'surface');
      if (k.level === 'unknown') continue;
      if (k.level === 'detected') {
        if (k.signal > 0) out.survey.push({ sector: sec.index, material: null, glyph: UNKNOWN_SYMBOL.repeat(k.signal), amount: null, exact: false });
        continue;
      }
      const top = k.items[0];
      if (!top) continue;
      out.survey.push({ sector: sec.index, material: top.resource, glyph: RESOURCE_SYMBOL[top.resource], amount: top.amount, exact: top.exact });
    }
  }
  return out;
}

/** Legend lines for the map panel. */
export function overlayLegend(flags: OverlayFlags): string[] {
  const l: string[] = [];
  if (flags.zones) l.push(`Bölgeler: ${Object.entries(ZONE_STYLE).map(([k, v]) => `${v.mark}=${ZONE_LABEL[k as ZoneKind]}`).join(' · ')}`);
  if (flags.grid) l.push(`Şebeke: ${Object.values(GRID_STYLE).map((v) => v.label).join(' · ')} (kesikli çizgi = sorun)`);
  if (flags.survey) l.push(`Kaynak: yalnız keşfedilmiş sektörler; ? = analiz edilmemiş belirti (? zayıf … ??? güçlü), ≈ = analiz tahmini, sembol = en büyük yatak. ${RESOURCES.slice(0, 8).map((r) => `${RESOURCE_SYMBOL[r]} ${MATERIAL_LABEL[r]}`).join(' · ')}`);
  return l;
}
