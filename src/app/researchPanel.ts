/**
 * F5.0-05 research strategy panel (DOM only; every action is the 'research'
 * command). Pools with their rates, priority profile, the suggestion, active
 * projects (progress, ETA, pause/cancel), the queue and the three trees with
 * text status chips (colour never carries the meaning alone). One tap on a
 * technology shows its details and actions.
 */
import { scienceTip } from '../sim/advice';
import { scienceRate } from '../sim/economy';
import { colonyFlows } from '../sim/life';
import {
  costText,
  etaHours,
  FOCI,
  FOCUS_LABEL,
  LAB_RATE,
  missingText,
  OPEN_RATE,
  OPEN_SOFT_STEP,
  openPeriod,
  POOL_LABEL,
  researchedCount,
  remaining,
  RESEARCH_PARALLEL,
  startBlock,
  suggestResearch,
  TECH,
  TECHS,
  techStatus,
  TREE_LABEL,
  type TechDef,
  type TechStatus,
  type TechTree,
} from '../sim/research';
import { widthNeed } from '../sim/complexes';
import { SCIENCE_POOLS, type GameState, type Id, type PoliticalState } from '../sim/types';
import type { Envelope } from '../sim/commands';
import { SKY_LABEL, skyFn } from '../sim/sky';

export const STATUS_LABEL: Record<TechStatus, string> = { done: 'Biliniyor', active: 'Araştırılıyor', paused: 'Duraklatıldı', queued: 'Kuyrukta', available: 'Açılabilir', locked: 'Kilitli', future: 'Gelecek paket' };
const STATUS_MARK: Record<TechStatus, string> = { done: '✓', active: '▶', paused: '❚❚', queued: '…', available: '○', locked: '🔒', future: '◇' };

export type ResearchFilter = 'all' | 'open' | 'done' | 'locked';
export interface ResearchUi {
  tree: TechTree;
  open: string | null;
  /** F5.1-05: status filter of the tree list. */
  filter: ResearchFilter;
  /** One-shot scroll target after the next rebuild (navigation row). */
  jump: 'projects' | 'tree' | null;
  /** F6.2-04: zoom of the dependency graph (permille; the graph pans by scrolling / touch drag). */
  zoom?: number;
}

/** F6.2-04: lanes of the dependency graph (UI grouping only; the tech data has no lane field). */
export type TechLane = 'terrestrial' | 'aquatic' | 'underground' | 'common';
export const LANE_LABEL: Record<TechLane, string> = { terrestrial: 'Kara', aquatic: 'Sucul', underground: 'Yeraltı', common: 'Ortak' };
const LANES: readonly TechLane[] = ['terrestrial', 'aquatic', 'underground', 'common'];
const LANE_OF: Record<string, TechLane> = {
  A_LAND_LIFE: 'terrestrial',
  B_LAND_BUILD: 'terrestrial',
  A_AQUA_LIFE: 'aquatic',
  B_SUBSEA_BUILD: 'aquatic',
  C_SONAR: 'aquatic',
  B_GEOLOGY: 'underground',
  B_GEO_SURVEY: 'underground',
  B_UNDERGROUND: 'underground',
  B_DEEP_SURVEY: 'underground',
  B_EXTRACTION: 'underground',
  B_RARE: 'underground',
  B_GEOTHERMAL: 'underground',
};
export const techLane = (id: string): TechLane => LANE_OF[id] ?? 'common';
/** Depth of a tech in its tree: longest chain of same-tree prerequisites (AND and OR). */
export function techDepth(t: TechDef, memo = new Map<string, number>()): number {
  const m = memo.get(t.id);
  if (m !== undefined) return m;
  let d = 0;
  for (const r of [...t.req, ...t.anyOf]) {
    const p = TECH.get(r);
    if (p && p.tree === t.tree) d = Math.max(d, techDepth(p, memo) + 1);
  }
  memo.set(t.id, d);
  return d;
}
/** Graph layout of one tree: columns by depth, rows grouped by lane. */
export function treeLayout(tree: TechTree): { id: string; col: number; row: number; lane: TechLane }[] {
  const memo = new Map<string, number>();
  const techs = TECHS.filter((t) => t.tree === tree);
  const out: { id: string; col: number; row: number; lane: TechLane }[] = [];
  let row = 0;
  for (const lane of LANES) {
    const inLane = techs.filter((t) => techLane(t.id) === lane);
    if (!inLane.length) continue;
    const perCol = new Map<number, number>();
    let rows = 1;
    for (const t of inLane) {
      const c = techDepth(t, memo);
      const k = perCol.get(c) ?? 0;
      perCol.set(c, k + 1);
      rows = Math.max(rows, k + 1);
      out.push({ id: t.id, col: c, row: row + k, lane });
    }
    row += rows;
  }
  return out;
}
const SVG = 'http://www.w3.org/2000/svg';
const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
/** F6.2-04: the dependency graph of the open tree (AND edges solid, OR edges dashed; cross-tree prerequisites as a tag). */
/**
 * F6.3-05: two-finger pinch zooms the graph about the fingers' midpoint; F6.3-CLOSE-04: moving the
 * midpoint pans it (pinchScroll);
 * one finger keeps the native scroll; ctrl/⌘ + wheel zooms on desktop. The live gesture only
 * resizes the SVG and moves the scroll (no rebuild); the zoom is committed on release, so the
 * hourly refresh keeps it. Events stay inside the graph (no map/HUD leak).
 */
export const GRAPH_ZOOM_MIN = 500;
export const GRAPH_ZOOM_MAX = 1600;
export function pinchZoom(start: number, d0: number, d1: number): number {
  return Math.round(Math.max(GRAPH_ZOOM_MIN, Math.min(GRAPH_ZOOM_MAX, (start * d1) / Math.max(1, d0))));
}
/**
 * F6.3-CLOSE-04: scroll position of a two-finger gesture: the graph point that was under the fingers'
 * midpoint at the start (`ux`, `uy`, unscaled graph units) is kept under the current midpoint (`mx`,
 * `my`, view-relative) at zoom `z`: moving both fingers pans, spreading them zooms about that point.
 */
export function pinchScroll(ux: number, uy: number, z: number, mx: number, my: number): { left: number; top: number } {
  return { left: Math.max(0, (ux * z) / 1000 - mx), top: Math.max(0, (uy * z) / 1000 - my) };
}
/** Gesture state per panel UI (survives the hourly rebuild that swaps the handlers mid-gesture). */
const PINCH = new WeakMap<ResearchUi, { z0: number; d0: number; z: number; ux: number; uy: number }>();
function attachGraphGestures(view: HTMLElement, svg: SVGSVGElement, W: number, H: number, ui: ResearchUi, rerender: () => void): void {
  const live = () => (view.isConnected ? view : document.querySelector<HTMLElement>('[data-role="rp-graph-view"]')) ?? view;
  const size = (z: number) => {
    const sv = live().querySelector('svg') ?? svg;
    sv.setAttribute('width', String(Math.round((W * z) / 1000)));
    sv.setAttribute('height', String(Math.round((H * z) / 1000)));
  };
  const apply = (z: number, cx: number, cy: number) => {
    // Keep the content point under (cx, cy) (view-relative) in place (wheel zoom).
    const v = live();
    const sv = v.querySelector('svg') ?? svg;
    const old = Number(sv.getAttribute('width')) / W;
    const k = z / 1000 / Math.max(0.01, old);
    const px = v.scrollLeft + cx;
    const py = v.scrollTop + cy;
    size(z);
    v.scrollLeft = px * k - cx;
    v.scrollTop = py * k - cy;
  };
  const mid = (e: TouchEvent) => {
    const r = live().getBoundingClientRect();
    const a = e.touches[0]!;
    const b = e.touches[1]!;
    return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
  };
  const begin = (e: TouchEvent) => {
    const m = mid(e);
    const v = live();
    const z0 = Math.max(GRAPH_ZOOM_MIN, Math.min(GRAPH_ZOOM_MAX, PINCH.get(ui)?.z ?? ui.zoom ?? 1000));
    PINCH.set(ui, { z0, d0: m.d, z: z0, ux: ((v.scrollLeft + m.x) * 1000) / z0, uy: ((v.scrollTop + m.y) * 1000) / z0 });
  };
  const end = () => {
    const pinch = PINCH.get(ui);
    if (!pinch) return;
    ui.zoom = pinch.z;
    PINCH.delete(ui);
    rerender();
  };
  view.ontouchstart = (e: TouchEvent) => {
    e.stopPropagation();
    // 1 → 2 fingers starts a gesture; a third finger restarts it about the first two.
    if (e.touches.length >= 2) begin(e);
  };
  view.ontouchmove = (e: TouchEvent) => {
    e.stopPropagation();
    const pinch = PINCH.get(ui);
    if (!pinch || e.touches.length < 2) return;
    e.preventDefault();
    const m = mid(e);
    pinch.z = pinchZoom(pinch.z0, pinch.d0, m.d);
    size(pinch.z);
    const v = live();
    const p = pinchScroll(pinch.ux, pinch.uy, pinch.z, m.x, m.y);
    v.scrollLeft = p.left;
    v.scrollTop = p.top;
  };
  view.ontouchend = (e: TouchEvent) => {
    e.stopPropagation();
    // 2 → 1 finger commits the zoom (the last finger then scrolls natively); 3 → 2 re-anchors.
    if (e.touches.length >= 2) begin(e);
    else end();
  };
  // A cancelled gesture (system swipe, incoming call) commits what was shown instead of hanging.
  view.ontouchcancel = (e: TouchEvent) => {
    e.stopPropagation();
    end();
  };
  view.onwheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    const r = view.getBoundingClientRect();
    const z = pinchZoom(ui.zoom ?? 1000, 1000, e.deltaY < 0 ? 1100 : 910);
    apply(z, e.clientX - r.left, e.clientY - r.top);
    ui.zoom = z;
    rerender();
  };
}

function renderGraph(parent: HTMLElement, rs: NonNullable<PoliticalState['research']>, ui: ResearchUi, rerender: () => void): void {
  const NW = 150;
  const NH = 40;
  const GX = 40;
  const GY = 14;
  const LW = 56;
  const lay = treeLayout(ui.tree);
  const at = new Map(lay.map((x) => [x.id, x]));
  const cols = Math.max(...lay.map((x) => x.col)) + 1;
  const rows = Math.max(...lay.map((x) => x.row)) + 1;
  const W = LW + cols * (NW + GX);
  const H = rows * (NH + GY) + GY;
  const zoom = Math.max(GRAPH_ZOOM_MIN, Math.min(GRAPH_ZOOM_MAX, ui.zoom ?? 1000));
  const wrap = parent.appendChild(el('div', 'rp-graph-wrap'));
  wrap.dataset.role = 'rp-graph';
  const bar = wrap.appendChild(el('div', 'lp-row rp-graph-bar'));
  const zb = (label: string, aria: string, z: number) => {
    const b = bar.appendChild(el('button', undefined, label));
    b.setAttribute('aria-label', aria);
    b.title = aria;
    b.dataset.role = `rp-zoom-${label === '+' ? 'in' : label === '−' ? 'out' : 'fit'}`;
    b.onclick = () => {
      ui.zoom = z;
      rerender();
    };
  };
  zb('−', 'Grafiği uzaklaştır', zoom - 200);
  zb('+', 'Grafiği yakınlaştır', zoom + 200);
  zb('1:1', 'Grafik ölçeğini sıfırla', 1000);
  bar.appendChild(el('span', 'hint', 'Düz çizgi: gerekli (VE) · kesikli: biri yeter (VEYA) · kaydırarak gezin, iki parmakla yakınlaştırın'));
  const view = wrap.appendChild(el('div', 'rp-graph'));
  view.dataset.role = 'rp-graph-view';
  const svg = svgEl('svg', { width: Math.round((W * zoom) / 1000), height: Math.round((H * zoom) / 1000), viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${ui.tree} araştırma ağacı bağımlılık grafiği` });
  view.appendChild(svg);
  attachGraphGestures(view, svg, W, H, ui, rerender);
  // Lane bands.
  let laneStart = -1;
  let lane: TechLane | null = null;
  const band = (from: number, to: number, l: TechLane) => {
    svg.appendChild(svgEl('rect', { x: 0, y: from * (NH + GY) + GY / 2, width: W, height: (to - from) * (NH + GY), class: `rp-lane rp-lane-${l}` }));
    const tx = svgEl('text', { x: 4, y: from * (NH + GY) + GY + 14, class: 'rp-lane-label' });
    tx.textContent = LANE_LABEL[l];
    svg.appendChild(tx);
  };
  const byRow = [...lay].sort((a, b) => a.row - b.row);
  for (const x of byRow) {
    if (x.lane !== lane) {
      if (lane !== null) band(laneStart, x.row, lane);
      lane = x.lane;
      laneStart = x.row;
    }
  }
  if (lane !== null) band(laneStart, rows, lane);
  const pos = (x: { col: number; row: number }) => ({ x: LW + x.col * (NW + GX), y: x.row * (NH + GY) + GY });
  // Edges first (under the nodes).
  for (const x of lay) {
    const t = TECH.get(x.id)!;
    const p = pos(x);
    for (const [ids, or] of [[t.req, false], [t.anyOf, true]] as const)
      for (const r of ids) {
        const from = at.get(r);
        if (!from) continue;
        const q = pos(from);
        const x1 = q.x + NW;
        const y1 = q.y + NH / 2;
        const x2 = p.x;
        const y2 = p.y + NH / 2;
        const path = svgEl('path', { d: `M${x1},${y1} C${x1 + GX / 2},${y1} ${x2 - GX / 2},${y2} ${x2},${y2}`, class: `rp-edge${or ? ' rp-edge-or' : ''}${rs.done.includes(r) ? ' rp-edge-met' : ''}` });
        path.dataset.from = r;
        path.dataset.to = t.id;
        svg.appendChild(path);
      }
  }
  for (const x of lay) {
    const t = TECH.get(x.id)!;
    const s = techStatus(rs, t);
    const p = pos(x);
    const g = svgEl('g', { transform: `translate(${p.x},${p.y})`, class: `rp-node rp-node-${s}${ui.open === t.id ? ' rp-node-open' : ''}`, tabindex: 0, role: 'button', 'aria-label': `${t.name}: ${STATUS_LABEL[s]}` });
    g.dataset.tech = t.id;
    g.dataset.status = s;
    g.appendChild(svgEl('rect', { width: NW, height: NH, rx: 6 }));
    const name = svgEl('text', { x: 8, y: 16, class: 'rp-node-name' });
    name.textContent = `${STATUS_MARK[s]} ${t.name.length > 20 ? `${t.name.slice(0, 19)}…` : t.name}`;
    g.appendChild(name);
    const cross = [...t.req, ...t.anyOf].filter((r) => TECH.get(r)?.tree !== t.tree);
    const sub = svgEl('text', { x: 8, y: 32, class: 'rp-node-sub' });
    sub.textContent = `${costText(t.cost)}${cross.length ? ` · ← ${cross.map((r) => TECH.get(r)!.tree).join('')}` : ''}`;
    g.appendChild(sub);
    const title = svgEl('title', {});
    title.textContent = `${t.name} — ${STATUS_LABEL[s]}${t.req.length || t.anyOf.length ? ` · önkoşul: ${depsText(rs.done, t)}` : ''}`;
    g.appendChild(title);
    const open = () => {
      ui.open = ui.open === t.id ? null : t.id;
      rerender();
    };
    // Handler properties (not listeners): the HUD's DOM patcher carries them over.
    g.onclick = open;
    g.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') open();
    };
    svg.appendChild(g);
  }
}
const FILTERS: readonly [ResearchFilter, string][] = [
  ['all', 'Tümü'],
  ['open', 'Açılabilir'],
  ['done', 'Bilinen'],
  ['locked', 'Kilitli'],
];
const FILTER_OK: Record<ResearchFilter, (s: TechStatus) => boolean> = {
  all: () => true,
  open: (s) => s === 'available' || s === 'active' || s === 'paused' || s === 'queued',
  done: (s) => s === 'done',
  locked: (s) => s === 'locked' || s === 'future',
};
/** Prerequisites with a known/missing mark each (AND with +, OR in parentheses). */
export function depsText(done: readonly string[], t: TechDef): string {
  const mark = (id: string) => `${done.includes(id) ? '✓' : '✗'} ${TECH.get(id)!.name}`;
  const parts = t.req.map(mark);
  if (t.anyOf.length) parts.push(`(${t.anyOf.map(mark).join(' veya ')})`);
  return parts.join(' + ');
}

/** Scroll to the navigation target of the last tap (after the panel was rebuilt and its scroll restored). */
export function applyResearchJump(panel: HTMLElement, ui: ResearchUi): void {
  if (!ui.jump) return;
  const target = panel.querySelector<HTMLElement>(ui.jump === 'projects' ? '[data-role="projects-head"]' : '[data-role="rp-tree-head"]');
  ui.jump = null;
  if (!target) return;
  const sticky = panel.querySelector<HTMLElement>('.rp-sticky');
  panel.scrollTop = Math.max(0, panel.scrollTop + target.getBoundingClientRect().top - panel.getBoundingClientRect().top - (sticky?.offsetHeight ?? 0) - 4);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Change signature: the panel is rebuilt only when this changes (once per sim hour at most). */
export function researchSig(state: GameState, st: PoliticalState, ui: ResearchUi): string {
  const rs = st.research;
  return rs ? `${Math.floor(state.tick / 60)}|${ui.tree}|${ui.open}|${ui.filter}|${ui.zoom ?? 1000}|${rs.done.length}|${rs.focus}|${rs.projects.map((p) => `${p.tech}${p.paused ? 'p' : ''}`).join(',')}|${rs.queue.join(',')}` : 'none';
}

export function renderResearch(panel: HTMLElement, state: GameState, viewer: Id, ui: ResearchUi, submit: (env: Envelope) => void, rerender: () => void): void {
  const st = state.states.find((x) => x.id === viewer)!;
  const rs = st.research;
  const btn = (label: string, aria: string, fn: () => void, parent: HTMLElement) => {
    const b = el('button', undefined, label);
    b.setAttribute('aria-label', aria);
    b.title = aria;
    b.onclick = fn;
    parent.appendChild(b);
    return b;
  };
  if (!rs) {
    panel.appendChild(el('p', 'hint', 'Bu dünyada araştırma sistemi yok (klasik kip).'));
    return;
  }
  const cmd = (op: 'start' | 'queue' | 'cancel' | 'pause' | 'resume', tech: string) => submit({ issuer: viewer, cmd: { type: 'research', op, tech } });
  const rate = scienceRate(state, st);
  // F5.1-05: sticky block = the panel head (title + close) and the navigation (projects, three trees).
  const head = panel.querySelector('.lp-head');
  const sticky = el('div', 'rp-sticky');
  sticky.dataset.role = 'rp-sticky';
  panel.insertBefore(sticky, head);
  if (head) sticky.appendChild(head);
  const nav = sticky.appendChild(el('div', 'lp-row rp-tabs'));
  nav.setAttribute('role', 'tablist');
  const jump = (to: 'projects' | 'tree', tree?: TechTree) => {
    if (tree) ui.tree = tree;
    if (tree) ui.open = null;
    ui.jump = to;
    rerender();
  };
  btn(`Projeler ${rs.projects.length}/${RESEARCH_PARALLEL}`, 'Aktif projelere git', () => jump('projects'), nav).dataset.role = 'rp-go-projects';
  for (const tr of ['A', 'B', 'C'] as const) {
    const all = TECHS.filter((t) => t.tree === tr);
    const count = all.filter((t) => rs.done.includes(t.id)).length;
    const b = btn(`${tr} ${count}/${all.length}`, `${tr}: ${TREE_LABEL[tr]} ağacı (${count}/${all.length} biliniyor)`, () => jump('tree', tr), nav);
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(ui.tree === tr));
    b.classList.toggle('active', ui.tree === tr);
    b.dataset.tree = tr;
  }
  // Pools (per day: open research pays only on some hours, F5.1-05).
  const pools = panel.appendChild(el('div', 'rp-pools'));
  pools.dataset.role = 'pools';
  for (const p of SCIENCE_POOLS) pools.appendChild(el('span', 'rp-pool', `${POOL_LABEL[p]}: ${rs.pool[p]} (+${rate[p]}/gün)`));
  // KOMPLEKS-3.1: laboratories without people (same advice and command as the workforce tab).
  for (const col of st.life?.colonies ?? []) {
    const tip = scienceTip(state, st, col, colonyFlows(state, st, col));
    if (!tip) continue;
    const row = panel.appendChild(el('div', 'lp-row lp-tip'));
    row.dataset.role = 'science-tip';
    row.appendChild(el('small', 'hint', tip.text));
    const go = tip.cmd;
    if (go) btn(tip.label!, tip.text, () => submit({ issuer: viewer, cmd: go }), row).dataset.role = 'science-tip-go';
  }
  // Knowledge counts: starting grants, researched, future-locked, still open.
  const researched = researchedCount(rs);
  const future = TECHS.filter((t) => t.future && !rs.done.includes(t.id)).length;
  const counts = panel.appendChild(el('p', 'hint rp-counts', `Bilinen ${rs.done.length}/${TECHS.length}: başlangıç ${rs.granted.length} · araştırılan ${researched} · gelecek pakete kilitli ${future} · kalan ${TECHS.length - rs.done.length - future}`));
  counts.dataset.role = 'rp-counts';
  const period = openPeriod(rs);
  const labs = rate.bio + rate.tech + rate.space > 3 * 24;
  const open = panel.appendChild(el('p', 'hint', `Açık araştırma +${OPEN_RATE}/${period === 1 ? 'sa' : `${period} sa`} (her ${OPEN_SOFT_STEP} araştırmada seyrekleşir)${labs ? '' : ` · laboratuvar +${LAB_RATE}/sa, sınırsız`}`));
  open.dataset.role = 'rp-open';
  open.title = 'Açık araştırma temel bilgiyi besler; koloni başına her havuza. Laboratuvar ve gözlemevi personel ve enerjiyle çalışır.';
  // Priority profile (also the AI's; for the player only the suggestion): one compact row.
  const focus = panel.appendChild(el('div', 'lp-row rp-focus'));
  const lab = focus.appendChild(el('label', 'hint', 'Öncelik '));
  const sel = lab.appendChild(el('select'));
  sel.dataset.role = 'rp-focus';
  sel.setAttribute('aria-label', 'Araştırma önceliği');
  for (const f of FOCI) {
    const o = sel.appendChild(el('option', undefined, FOCUS_LABEL[f]));
    o.value = f;
    o.selected = rs.focus === f;
  }
  sel.onchange = () => submit({ issuer: viewer, cmd: { type: 'research', op: 'focus', focus: sel.value as (typeof FOCI)[number] } });
  // KOMPLEKS-3: a full complex that only the width technology keeps from growing makes it the suggestion.
  const wide = widthNeed(state, st);
  const sug = suggestResearch(rs, rs.focus, rate, new Set(wide));
  if (sug) {
    const row = panel.appendChild(el('div', 'lp-row rp-sug'));
    row.dataset.role = 'suggestion';
    const eta = etaHours(rs, sug.id, rate);
    row.appendChild(el('span', undefined, `Önerilen: ${sug.name} (${costText(sug.cost)}${eta !== null ? `, ≈ ${eta} sa` : ''})${wide.includes(sug.id) ? ' — dolu kompleks genişleyebilsin' : ''}`));
    const can = startBlock(rs, sug.id, false);
    btn(can ? 'Kuyruğa ekle' : 'Başlat', `${sug.name} ${can ? 'kuyruğa ekle' : 'başlat'}`, () => cmd(can ? 'queue' : 'start', sug.id), row).dataset.role = 'start-suggested';
  }
  // Active projects.
  panel.appendChild(el('h4', undefined, `Aktif projeler (${rs.projects.length}/${RESEARCH_PARALLEL})`)).dataset.role = 'projects-head';
  const act = panel.appendChild(el('div', 'ep-pane'));
  act.dataset.role = 'projects';
  if (!rs.projects.length) act.appendChild(el('p', 'hint', 'Aktif proje yok: puanlar havuzda birikir.'));
  for (const x of rs.projects) {
    const t = TECH.get(x.tech)!;
    const r = act.appendChild(el('div', 'lp-job rp-proj'));
    r.dataset.tech = t.id;
    const left = remaining(t, x.paid);
    const tot = SCIENCE_POOLS.reduce((a, p) => a + (t.cost[p] ?? 0), 0);
    const done = tot - SCIENCE_POOLS.reduce((a, p) => a + left[p], 0);
    const eta = etaHours(rs, t.id, rate);
    r.appendChild(el('span', undefined, `${t.name} · %${Math.floor((done * 100) / Math.max(1, tot))} · ${x.paused ? 'duraklatıldı' : eta === null ? 'puan üretimi yok' : `≈ ${eta} sa`}`));
    btn(x.paused ? 'Sürdür' : 'Duraklat', `${t.name} ${x.paused ? 'sürdür' : 'duraklat'}`, () => cmd(x.paused ? 'resume' : 'pause', t.id), r).dataset.role = 'pause';
    btn('İptal', `${t.name} iptal (yatırılan puan havuza döner)`, () => cmd('cancel', t.id), r).dataset.role = 'cancel';
  }
  if (rs.queue.length) {
    panel.appendChild(el('h4', undefined, `Kuyruk (${rs.queue.length})`));
    const q = panel.appendChild(el('div', 'ep-pane'));
    q.dataset.role = 'queue';
    rs.queue.forEach((id, i) => {
      const r = q.appendChild(el('div', 'lp-job'));
      r.appendChild(el('span', undefined, `${i + 1}. ${TECH.get(id)!.name}`));
      btn('Çıkar', `${TECH.get(id)!.name} kuyruktan çıkar`, () => cmd('cancel', id), r);
    });
  }
  // Tree list with a status filter and readable dependencies.
  panel.appendChild(el('h4', 'rp-tree-head', `${ui.tree}: ${TREE_LABEL[ui.tree]}`)).dataset.role = 'rp-tree-head';
  const filt = panel.appendChild(el('div', 'lp-row rp-filter'));
  filt.dataset.role = 'rp-filter';
  for (const [k, label] of FILTERS) {
    const b = btn(label, `Filtre: ${label}`, () => {
      ui.filter = k;
      rerender();
    }, filt);
    b.classList.toggle('active', ui.filter === k);
    b.setAttribute('aria-pressed', String(ui.filter === k));
  }
  // F6.2-04: the dependency graph of the tree; the selected node's detail opens right below it.
  renderGraph(panel, rs, ui, rerender);
  const openT = ui.open ? TECH.get(ui.open) : undefined;
  if (openT && openT.tree === ui.tree) {
    const dp = panel.appendChild(el('div', 'ep-pane rp-graph-detail'));
    dp.dataset.role = 'rp-graph-detail';
    const s0 = techStatus(rs, openT);
    dp.appendChild(el('h4', undefined, `${STATUS_MARK[s0]} ${openT.name} — ${STATUS_LABEL[s0]}`));
    techDetail(dp, openT, s0, rs, rate, cmd, btn);
    if (s0 === 'active' || s0 === 'paused') {
      const acts = dp.appendChild(el('div', 'lp-row'));
      btn(s0 === 'paused' ? 'Sürdür' : 'Duraklat', `${openT.name} ${s0 === 'paused' ? 'sürdür' : 'duraklat'}`, () => cmd(s0 === 'paused' ? 'resume' : 'pause', openT.id), acts).dataset.role = 'pause';
      btn('İptal', `${openT.name} iptal`, () => cmd('cancel', openT.id), acts).dataset.role = 'cancel';
    }
    if (s0 === 'queued') btn('Kuyruktan çıkar', `${openT.name} kuyruktan çıkar`, () => cmd('cancel', openT.id), dp).dataset.role = 'cancel';
  }
  const list = panel.appendChild(el('div', 'ep-pane rp-list'));
  list.dataset.role = 'tree';
  list.appendChild(el('p', 'hint', 'Liste görünümü (filtreli):'));
  const shown = TECHS.filter((x) => x.tree === ui.tree && FILTER_OK[ui.filter](techStatus(rs, x)));
  if (!shown.length) list.appendChild(el('p', 'hint', 'Bu filtrede teknoloji yok.'));
  for (const t of shown) {
    const s = techStatus(rs, t);
    const row = list.appendChild(el('div', `lp-job rp-tech rp-${s}`));
    row.dataset.tech = t.id;
    row.dataset.status = s;
    const name = btn(`${STATUS_MARK[s]} ${t.name} — ${STATUS_LABEL[s]}`, `${t.name}: ${STATUS_LABEL[s]}`, () => {
      ui.open = ui.open === t.id ? null : t.id;
      rerender();
    }, row);
    name.classList.add('rp-name');
    name.setAttribute('aria-expanded', String(ui.open === t.id));
    if (s === 'locked' && ui.open !== t.id) row.appendChild(el('span', 'hint rp-deps', `← ${depsText(rs.done, t)}`)).dataset.role = 'deps';
    // F6.2-04: the detail of the selected tech is shown once, under the graph.
  }
  // F5.0-07: sky knowledge (tree C): what the observatories found, and what they are doing.
  if (ui.tree === 'C' && st.sky) {
    const sky = panel.appendChild(el('div', 'ep-pane rp-sky'));
    sky.dataset.role = 'sky';
    sky.appendChild(el('h4', undefined, 'Gökyüzü'));
    const lvOf = skyFn(state, viewer);
    const seen = state.bodies.filter((b) => b.kind !== 'star' && lvOf(b) >= 1 && lvOf(b) <= 3);
    for (const b of seen) {
      const lv = lvOf(b);
      const e = st.sky[String(b.id)];
      const prog = e && e.progress > 0 ? ` · gözlem ${Math.floor(e.progress / 1000)} sa` : '';
      sky.appendChild(el('p', undefined, `${lv === 1 ? 'Bilinmeyen uydu' : b.name}: ${SKY_LABEL[lv]}${prog}`)).dataset.body = String(b.id);
    }
    const scanning = Object.entries(st.sky).some(([k, e]) => e.level === 0 && e.progress > 0 && state.bodies.some((b) => String(b.id) === k));
    if (scanning) sky.appendChild(el('p', 'hint', 'Gök taraması sürüyor: yeni bir sinyal izleniyor.'));
    sky.appendChild(el('p', 'hint', rs.done.includes('C_OBSERVATION') ? 'Personelli ve enerjili gözlemevleri her saat gökyüzünü tarar; en kolay hedef önce. Yörünge ölçümü ve görünen yüzün haritası için Göksel ölçüm gerekir.' : 'Gözlem araştırması gözlemevini açar; gözlemevi gökcisimlerini tespit eder.'));
  }
}

function techDetail(
  row: HTMLElement,
  t: TechDef,
  s: TechStatus,
  rs: NonNullable<PoliticalState['research']>,
  rate: Record<'bio' | 'tech' | 'space', number>,
  cmd: (op: 'start' | 'queue' | 'cancel' | 'pause' | 'resume', tech: string) => void,
  btn: (label: string, aria: string, fn: () => void, parent: HTMLElement) => HTMLButtonElement,
): void {
  const box = row.appendChild(el('div', 'rp-detail'));
  box.dataset.role = 'tech-detail';
  box.appendChild(el('p', undefined, t.info));
  box.appendChild(el('p', 'hint', `Maliyet: ${costText(t.cost)}`));
  if (t.req.length || t.anyOf.length) box.appendChild(el('p', 'hint', `Önkoşul: ${depsText(rs.done, t)}`)).dataset.role = 'prereq';
  const opens = TECHS.filter((x) => x.req.includes(t.id) || x.anyOf.includes(t.id));
  if (opens.length) box.appendChild(el('p', 'hint', `Açtığı: ${opens.map((x) => `${x.tree}·${x.name}`).join(', ')}`)).dataset.role = 'unlocks';
  if (s === 'locked') box.appendChild(el('p', 'warn', `Eksik: ${missingText(rs.done, t)}`));
  if (s === 'future') box.appendChild(el('p', 'hint', `Gelecek araç paketi (${t.future}): şimdi araştırılamaz; bağımlılık kimliği olarak listelenir.`));
  if (s === 'available' || s === 'locked') {
    const eta = s === 'available' ? etaHours(rs, t.id, rate) : null;
    if (eta !== null) box.appendChild(el('p', 'hint', `Tahmini süre (bugünkü üretimle): ≈ ${eta} sa`));
    const why = startBlock(rs, t.id, false);
    const whyQ = startBlock(rs, t.id, true);
    const acts = box.appendChild(el('div', 'lp-row'));
    const b = btn('Başlat', `${t.name} başlat`, () => cmd('start', t.id), acts);
    b.disabled = !!why;
    b.dataset.role = 'start';
    const q = btn('Kuyruğa ekle', `${t.name} kuyruğa ekle`, () => cmd('queue', t.id), acts);
    q.disabled = !!whyQ;
    q.dataset.role = 'queue';
    if (why && whyQ) box.appendChild(el('p', 'hint', why));
  }
}
