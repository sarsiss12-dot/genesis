/**
 * F5.0-05 research, BİLİM-1 (DEC-0116): one full screen with the three trees in one graph. DOM only; every action is an
 * ordinary 'research' command and nothing is started without a tap. The bar on top holds the three sciences, the tabs move
 * the view to a tree, the panel on the right tells one technology (or the laboratories, or the plan), the strip below shows
 * the projects under way. The view (scroll, zoom, what is open) belongs to the player: an hour of the simulation changes
 * the figures in it, never where it stands.
 */
import { scienceTip } from '../sim/advice';
import type { Command, Envelope } from '../sim/commands';
import { widthNeed } from '../sim/complexes';
import { techPath } from '../sim/finals';
import { BUILDING_STYLE } from './render';
import { FIT } from '../sim/fits';
import { colonyFlows } from '../sim/life';
import { bottlenecks, idleTechs } from '../sim/researchNeeds';
import { rigless, rigShort } from '../sim/rigs';
import {
  BRANCHES,
  chainFor,
  costText,
  LAB_POOL,
  leftOf,
  OPEN_RATE,
  openPeriod,
  POOL_LABEL,
  priceOf,
  RESEARCH_QUEUE_MAX,
  startBlock,
  suggestResearch,
  TEAM_LABS,
  teamsOf,
  TECH,
  TECHS,
  techStatus,
  TREE_LABEL,
  TREE_POOL,
  TREES,
  type Branch,
  type ResearchOp,
  type TechDef,
  type TechStatus,
  type TechTree,
} from '../sim/research';
import { doneOf, forecast, labReport, limitOf, priceSum, type LabReport, type Limit } from '../sim/researchPlan';
import { skyLevel } from '../sim/sky';
import { newSkyUi, renderSky, skySig, type SkyUi } from './skyPanel';
import { SCIENCE_POOLS, type GameState, type Id, type PoliticalState, type ResearchState, type SciencePool } from '../sim/types';
import { unlocksOf, type Unlock } from '../sim/unlocks';
import { icon, type IconName } from './icons';
import { goTo, matsText } from './materialLink';
import { techPicture } from './techArt';

export const STATUS_LABEL: Record<TechStatus, string> = { done: 'Biliniyor', active: 'Araştırılıyor', paused: 'Duraklatıldı', queued: 'Kuyrukta', available: 'Araştırılabilir', locked: 'Kilitli', future: 'Planlanan' };
const STATUS_MARK: Record<TechStatus, string> = { done: '✓', active: '⧗', paused: '❚❚', queued: '…', available: '○', locked: '🔒', future: '◇' };
const POOL_ICON: Record<SciencePool, IconName> = { bio: 'species', tech: 'automation', space: 'focus' };

export type ResearchFilter = 'all' | 'open' | 'run' | 'done' | 'locked';
export type ResearchSide = 'tech' | 'plan' | 'labs';
export interface ResearchUi {
  tree: TechTree;
  open: string | null;
  /** What does not match is dimmed in the graph and left out of the list. */
  filter: ResearchFilter;
  /** One-shot target after the next rebuild: 'tree' moves to the region (or the open technology in it), 'tech' only shows a hidden one. */
  jump: 'tree' | 'tech' | null;
  /** Zoom of the graph (permille). */
  zoom?: number;
  find?: string;
  /** Compact list in place of the graph. */
  list?: boolean;
  /** Which card the right side shows; null: none (the graph has the whole width). */
  side?: ResearchSide | null;
  /** Where the screen was opened from ("Geri" goes there). */
  back?: { label: string; go: () => void } | null;
  /** BİLİM-2: the sky screen stands in place of the tree (its own view lives as long as the page). */
  sky?: SkyUi | null;
}

// ------------------------------------------------------------------ layout

export const CARD_W = 150;
export const CARD_H = 56;
const GAP_X = 34;
const GAP_Y = 12;
const LANE_H = 20;
const TREE_H = 26;
const LEFT = 12;
export interface Placed {
  id: string;
  col: number;
  x: number;
  y: number;
}
export interface GraphLayout {
  at: Map<string, Placed>;
  lanes: { branch: Branch; y: number; h: number }[];
  trees: { tree: TechTree; y: number; h: number }[];
  w: number;
  h: number;
}
/** Depth of a technology in its tree: its longest chain there; one that only needs other trees stands a column in. */
export function techDepth(t: TechDef, memo = new Map<string, number>()): number {
  const m = memo.get(t.id);
  if (m !== undefined) return m;
  let d = 0;
  for (const r of [...t.req, ...t.anyOf]) {
    const p = TECH.get(r);
    if (p) d = Math.max(d, p.tree === t.tree ? techDepth(p, memo) + 1 : 1);
  }
  memo.set(t.id, d);
  return d;
}
let kept: GraphLayout | null = null;
/** The one graph: three regions below each other, a lane per branch, columns by depth. The same for everyone. */
export function graphLayout(): GraphLayout {
  if (kept) return kept;
  const memo = new Map<string, number>();
  const at = new Map<string, Placed>();
  const lanes: GraphLayout['lanes'] = [];
  const trees: GraphLayout['trees'] = [];
  let y = 6;
  let cols = 0;
  for (const tree of TREES) {
    const from = y;
    y += TREE_H;
    for (const branch of Object.keys(BRANCHES) as Branch[]) {
      if (BRANCHES[branch].tree !== tree) continue;
      const list = TECHS.filter((t) => t.branch === branch);
      const taken = new Set<string>();
      const top = y;
      y += LANE_H;
      let rows = 0;
      // A technology alone (nothing in its tree before or after it) fills a free place instead of a row of its own.
      const alone = (t: TechDef) => !t.req.length && !t.anyOf.length && !TECHS.some((x) => x.tree === tree && [...x.req, ...x.anyOf].includes(t.id));
      for (const t of [...list.filter((t) => !alone(t)), ...list.filter(alone)]) {
        let col = techDepth(t, memo);
        let row = 0;
        if (alone(t)) while (taken.has(`${col}:0`)) col++;
        else while (taken.has(`${col}:${row}`)) row++;
        taken.add(`${col}:${row}`);
        rows = Math.max(rows, row + 1);
        cols = Math.max(cols, col + 1);
        at.set(t.id, { id: t.id, col, x: LEFT + col * (CARD_W + GAP_X), y: y + row * (CARD_H + GAP_Y) });
      }
      y += rows * (CARD_H + GAP_Y);
      lanes.push({ branch, y: top, h: y - top });
    }
    y += 10;
    trees.push({ tree, y: from, h: y - from });
  }
  return (kept = { at, lanes, trees, w: LEFT * 2 + cols * CARD_W + (cols - 1) * GAP_X, h: y });
}

// ---------------------------------------------------------------- gestures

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
const clampZoom = (z: number) => Math.max(GRAPH_ZOOM_MIN, Math.min(GRAPH_ZOOM_MAX, Math.round(z)));
const viewOf = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-role="rp-graph-view"]');
function sizeGraph(v: HTMLElement, z: number): void {
  const { w, h } = graphLayout();
  const svg = v.querySelector('svg');
  svg?.setAttribute('width', String(Math.round((w * z) / 1000)));
  svg?.setAttribute('height', String(Math.round((h * z) / 1000)));
}
/** Zoom about a point of the view (its middle when none is given), which stays where it is. */
function zoomTo(ui: ResearchUi, z: number, cx?: number, cy?: number): void {
  const v = viewOf();
  const old = clampZoom(ui.zoom ?? 1000);
  ui.zoom = clampZoom(z);
  if (!v) return;
  const x = cx ?? v.clientWidth / 2;
  const y = cy ?? v.clientHeight / 2;
  const p = pinchScroll(((v.scrollLeft + x) * 1000) / old, ((v.scrollTop + y) * 1000) / old, ui.zoom, x, y);
  sizeGraph(v, ui.zoom);
  v.scrollLeft = p.left;
  v.scrollTop = p.top;
}
/** Gesture state per panel UI (survives the hourly rebuild that swaps the handlers mid-gesture). */
const PINCH = new WeakMap<ResearchUi, { z0: number; d0: number; z: number; ux: number; uy: number }>();
/**
 * F6.3-05: two-finger pinch zooms the graph about the fingers' midpoint, moving the midpoint pans it; one finger keeps the
 * native scroll; ctrl/⌘ + wheel zooms, a drag with the mouse pans. A gesture only resizes the graph and moves the scroll
 * (no rebuild); the zoom is committed on release. Events stay inside the graph.
 */
function attachGraphGestures(view: HTMLElement, ui: ResearchUi, rerender: () => void): void {
  const live = () => viewOf() ?? view;
  const mid = (e: TouchEvent) => {
    const r = live().getBoundingClientRect();
    const a = e.touches[0]!;
    const b = e.touches[1]!;
    // The HUD scale (CSS zoom) stretches the page's pixels against the finger's.
    const k = r.width / Math.max(1, live().offsetWidth);
    return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: ((a.clientX + b.clientX) / 2 - r.left) / k, y: ((a.clientY + b.clientY) / 2 - r.top) / k };
  };
  const begin = (e: TouchEvent) => {
    const m = mid(e);
    const v = live();
    const z0 = clampZoom(PINCH.get(ui)?.z ?? ui.zoom ?? 1000);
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
    const v = live();
    sizeGraph(v, pinch.z);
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
    e.stopPropagation();
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const r = view.getBoundingClientRect();
    zoomTo(ui, pinchZoom(ui.zoom ?? 1000, 1000, e.deltaY < 0 ? 1100 : 910), e.clientX - r.left, e.clientY - r.top);
    rerender();
  };
  view.onpointerdown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const v = live();
    const at = { x: e.clientX, y: e.clientY, l: v.scrollLeft, t: v.scrollTop };
    const move = (m: PointerEvent) => {
      v.scrollLeft = at.l - (m.clientX - at.x);
      v.scrollTop = at.t - (m.clientY - at.y);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // The tab follows where the player scrolled to.
  view.onscroll = () => {
    const v = live();
    const y = ((v.scrollTop + v.clientHeight * 0.35) * 1000) / clampZoom(ui.zoom ?? 1000);
    const t = graphLayout().trees.find((r) => y < r.y + r.h)?.tree ?? 'life';
    if (t === ui.tree || PINCH.has(ui)) return;
    ui.tree = t;
    for (const b of document.querySelectorAll<HTMLElement>('#module-panel [data-tree]')) {
      b.classList.toggle('active', b.dataset.tree === t);
      b.setAttribute('aria-selected', String(b.dataset.tree === t));
    }
  };
}

/** Bring the open technology (or the start of the tree) into view, once, after a tap that asked for it. */
export function applyResearchJump(panel: HTMLElement, ui: ResearchUi): void {
  const jump = ui.jump;
  if (!jump) return;
  ui.jump = null;
  const z = clampZoom(ui.zoom ?? 1000) / 1000;
  const view = panel.querySelector<HTMLElement>('[data-role="rp-graph-view"]');
  if (!view) {
    if (ui.open) panel.querySelector(`[data-role="tree"] [data-tech="${ui.open}"]`)?.scrollIntoView({ block: 'nearest' });
    return;
  }
  const g = graphLayout();
  const p = ui.open ? g.at.get(ui.open) : undefined;
  if (p && jump === 'tech') {
    // The card on the right took a part of the width: a card behind it, or beyond an edge, comes just into view.
    const [l, r, top, b] = [(p.x - 8) * z, (p.x + CARD_W + 8) * z, (p.y - LANE_H) * z, (p.y + CARD_H + 8) * z];
    if (r > view.scrollLeft + view.clientWidth) view.scrollLeft = r - view.clientWidth;
    if (l < view.scrollLeft) view.scrollLeft = Math.max(0, l);
    if (b > view.scrollTop + view.clientHeight) view.scrollTop = b - view.clientHeight;
    if (top < view.scrollTop) view.scrollTop = Math.max(0, top);
  } else if (p && TECH.get(p.id)!.tree === ui.tree) {
    view.scrollLeft = Math.max(0, (p.x + CARD_W / 2) * z - view.clientWidth / 2);
    view.scrollTop = Math.max(0, (p.y + CARD_H / 2) * z - view.clientHeight / 2);
  } else {
    view.scrollLeft = 0;
    view.scrollTop = g.trees.find((t) => t.tree === ui.tree)!.y * z;
  }
}

// ------------------------------------------------------------------- texts

const FILTERS: readonly [ResearchFilter, string][] = [
  ['all', 'Tümü'],
  ['open', 'Araştırılabilir'],
  ['run', 'Sürüyor / kuyrukta'],
  ['done', 'Biliniyor'],
  ['locked', 'Kilitli'],
];
const FILTER_OK: Record<ResearchFilter, (s: TechStatus) => boolean> = {
  all: () => true,
  open: (s) => s === 'available',
  run: (s) => s === 'active' || s === 'paused' || s === 'queued',
  done: (s) => s === 'done',
  locked: (s) => s === 'locked' || s === 'future',
};
const UNLOCK_KIND: Record<Unlock['kind'], string> = { building: 'Bina', fit: 'Donanım', recipe: 'Üretim', part: 'Araç parçası', ore: 'Cevher', source: 'Kaynak', hull: 'Gövde', ability: 'Yeni iş' };
export const unlockName = (u: Unlock): string => (u.kind === 'building' ? BUILDING_STYLE[u.building].label : u.kind === 'ore' ? BUILDING_ORE[u.res] ?? u.res : u.name);
const BUILDING_ORE: Record<string, string> = { iridium: 'İridyum cevheri', platinum: 'Platin cevheri', tungsten: 'Tungsten cevheri', gold: 'Altın cevheri', lithium: 'Lityum cevheri', uranium: 'Uranyum cevheri', rareEarth: 'Nadir toprak cevheri' };
/** Whether a search text names a technology or anything it opens. */
export function matches(t: TechDef, find: string): boolean {
  const q = find.trim().toLocaleLowerCase('tr');
  return !q || [t.name, t.info, BRANCHES[t.branch].label, ...unlocksOf(t.id).map(unlockName)].some((s) => s.toLocaleLowerCase('tr').includes(q));
}
/** Prerequisites with a known/missing mark each (AND with +, OR in parentheses). */
export function depsText(done: readonly string[], t: TechDef): string {
  const mark = (id: string) => `${done.includes(id) ? '✓' : '✗'} ${TECH.get(id)!.name}`;
  const parts = t.req.map(mark);
  if (t.anyOf.length) parts.push(`(${t.anyOf.map(mark).join(' veya ')})`);
  return parts.join(' + ');
}
export const hoursText = (h: number | undefined): string => (h === undefined ? 'bugünkü üretimle bitmiyor' : h < 72 ? `${h} sa` : `${Math.floor(h / 24)} gün ${h % 24} sa`);
export function limitText(l: Limit, rep: LabReport): string {
  if (l.kind === 'paused') return 'duraklatıldı';
  if (l.kind === 'points') {
    const lab = Object.entries(LAB_POOL).find(([, p]) => p === l.pool)![0] as keyof typeof BUILDING_STYLE;
    return `${POOL_LABEL[l.pool].toLocaleLowerCase('tr')} bilim yetmiyor (+${perHour(rep.rate[l.pool])}/sa): ${BUILDING_STYLE[lab].label.toLocaleLowerCase('tr')} kurun ya da çevirin`;
  }
  if (l.kind === 'people') return `laboratuvar kadrosu eksik (${rep.jobs}/${rep.demand} bilim insanı)`;
  if (l.kind === 'power') return 'laboratuvarların enerjisi eksik';
  if (l.kind === 'labs') return 'laboratuvar yok: yalnız halkın açık araştırması ilerletiyor';
  if (l.kind === 'shared') return `laboratuvar işi ekiplere bölünüyor (${rep.cap ?? 0} iş/sa): ekip kilitleyin, başka projeyi durdurun ya da laboratuvar ekleyin`;
  return 'ekip tam hızda çalışıyor';
}
const perHour = (day: number): string => (day % 24 ? (day / 24).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : String(day / 24));

// --------------------------------------------------------------------- DOM

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const SVG = 'http://www.w3.org/2000/svg';
const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

/** Change signature: the panel is rebuilt only when this changes (once per sim hour at most). */
export function researchSig(state: GameState, st: PoliticalState, ui: ResearchUi): string {
  const rs = st.research;
  return rs ? `${skySig(st, ui.sky)}|${Math.floor(state.tick / 60)}|${ui.tree}|${ui.open}|${ui.filter}|${ui.zoom ?? 1000}|${ui.find ?? ''}|${ui.side ?? ''}|${!!ui.list}|${rs.done.length}|${rs.focus}|${rs.prio ?? ''}|${rs.projects.map((p) => `${p.tech}${p.paused ? 'p' : ''}${p.lock ? 'l' : ''}`).join(',')}|${rs.queue.join(',')}` : 'none';
}

/** Name in at most two lines of a card. */
export function twoLines(name: string, max = 12): [string, string] {
  const words = name.split(' ');
  let a = '';
  while (words.length && (!a || `${a} ${words[0]}`.length <= max)) a = a ? `${a} ${words.shift()}` : words.shift()!;
  const b = words.join(' ');
  return [a.length > max + 2 ? `${a.slice(0, max + 1)}…` : a, b.length > max + 4 ? `${b.slice(0, max + 3)}…` : b];
}

export function renderResearch(panel: HTMLElement, state: GameState, viewer: Id, ui: ResearchUi, submit: (env: Envelope) => void, rerender: () => void): void {
  const st = state.states.find((x) => x.id === viewer)!;
  const rs = st.research;
  const btn = (label: string, aria: string, fn: () => void, parent: HTMLElement, role = '', why: string | null = null) => {
    const b = parent.appendChild(el('button', undefined, label));
    b.setAttribute('aria-label', why ? `${aria}: ${why}` : aria);
    b.title = why ?? aria;
    b.disabled = !!why;
    if (role) b.dataset.role = role;
    b.onclick = fn;
    return b;
  };
  if (!rs) {
    panel.appendChild(el('p', 'hint', 'Bu dünyada araştırma sistemi yok (klasik kip).'));
    return;
  }
  const send = (cmd: Command) => submit({ issuer: viewer, cmd });
  const cmd = (op: ResearchOp, tech: string) => send({ type: 'research', op, tech } as Command);
  const rep = labReport(state, st);
  const openT = ui.open ? (TECH.get(ui.open) ?? null) : null;
  const wayAll = openT && !rs.done.includes(openT.id) ? chainFor(rs, openT.id) : null;
  const when = forecast(rs, rep.rate, wayAll ?? []);
  const show = (tech: string) => {
    const t = TECH.get(tech)!;
    Object.assign(ui, { open: t.id, side: 'tech', tree: t.tree, jump: 'tech' });
    rerender();
  };

  // ---- top: title, back, the three sciences, close
  const head = panel.querySelector<HTMLElement>('.lp-head')!;
  head.classList.add('rs-head');
  const title = head.querySelector('h3')!;
  title.textContent = 'ARAŞTIRMA';
  const close = head.querySelector('.close');
  if (ui.back) {
    const b = btn(`‹ ${ui.back.label}`, `${ui.back.label} ekranına dön`, () => ui.back?.go(), head, 'rp-back');
    head.insertBefore(b, title);
  }
  const pools = el('div', 'rs-pools');
  pools.dataset.role = 'pools';
  head.insertBefore(pools, close);
  for (const p of SCIENCE_POOLS) {
    const c = pools.appendChild(el('span', `rs-pool rs-${p}`));
    c.dataset.pool = p;
    c.title = `${POOL_LABEL[p]} bilim: stok ${rs.pool[p]}, günde +${rep.rate[p]}`;
    c.appendChild(icon(POOL_ICON[p], 18));
    const box = c.appendChild(el('span'));
    box.appendChild(el('small', undefined, POOL_LABEL[p]));
    const line = box.appendChild(el('span'));
    line.appendChild(el('b', undefined, String(rs.pool[p])));
    line.appendChild(el('i', undefined, ` +${perHour(rep.rate[p])}/sa`));
  }

  const openSky = (): void => {
    ui.sky = newSkyUi();
    rerender();
  };
  if (ui.sky) {
    const sky = ui.sky;
    renderSky(panel, state, st, sky, {
      btn,
      send: (c) => {
        send(c);
        rerender();
      },
      tech: (id) => {
        ui.sky = null;
        ui.back = { label: 'Gökyüzü', go: () => {
          Object.assign(ui, { sky, back: null });
          rerender();
        } };
        show(id);
      },
      tree: () => {
        Object.assign(ui, { sky: null, tree: 'space', jump: 'tree' });
        rerender();
      },
      rerender,
    });
    return;
  }

  // ---- tabs of the trees, search, filter, list
  const bar = panel.appendChild(el('div', 'rs-bar'));
  const tabs = bar.appendChild(el('div', 'rp-tabs'));
  tabs.dataset.role = 'rp-tree-head';
  tabs.setAttribute('role', 'tablist');
  for (const tr of TREES) {
    const all = TECHS.filter((t) => t.tree === tr);
    const count = all.filter((t) => rs.done.includes(t.id)).length;
    const b = btn(TREE_LABEL[tr], `${TREE_LABEL[tr]} ağacı (${count}/${all.length} biliniyor)`, () => {
      Object.assign(ui, { tree: tr, jump: 'tree', ...(openT && openT.tree !== tr ? { open: null, side: null } : {}) });
      rerender();
    }, tabs);
    b.appendChild(el('small', undefined, ` ${count}/${all.length}`));
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(ui.tree === tr));
    b.classList.toggle('active', ui.tree === tr);
    b.dataset.tree = tr;
  }
  const tools = bar.appendChild(el('div', 'rs-tools'));
  const find = tools.appendChild(el('input'));
  Object.assign(find, { type: 'search', placeholder: 'Ara', value: ui.find ?? '', maxLength: 30 });
  find.dataset.role = 'rp-find';
  find.setAttribute('aria-label', 'Teknoloji ya da açtığı şeyi ara');
  find.oninput = () => {
    ui.find = find.value;
    rerender();
  };
  const filt = tools.appendChild(el('select'));
  filt.dataset.role = 'rp-filter';
  filt.setAttribute('aria-label', 'Durum süzgeci');
  for (const [k, label] of FILTERS) {
    const o = filt.appendChild(el('option', undefined, label));
    o.value = k;
    o.selected = ui.filter === k;
  }
  filt.onchange = () => {
    ui.filter = filt.value as ResearchFilter;
    rerender();
  };
  if (st.sky) btn('Gökyüzü', 'Gözlem ekranı: bilinen cisimler, gözlemevleri, hedef', openSky, tools, 'rp-sky-open');
  btn(ui.list ? 'Ağaç' : 'Liste', ui.list ? 'Ağaç görünümü' : 'Sıkışık liste görünümü', () => {
    ui.list = !ui.list;
    ui.jump = 'tree';
    rerender();
  }, tools, 'rp-view');

  // ---- middle: the graph (or list) and the card beside it
  const main = panel.appendChild(el('div', 'rs-main'));
  const shown = (t: TechDef) => FILTER_OK[ui.filter](techStatus(rs, t)) && matches(t, ui.find ?? '');
  if (ui.list) renderList(main, state, viewer, rs, ui, shown, when, show);
  else renderGraph(main, state, viewer, rs, ui, shown, wayAll ?? [], show, rerender);
  const side = ui.side ?? (openT ? 'tech' : null);
  if (side) {
    const frame = main.appendChild(el('aside', 'rs-side'));
    frame.dataset.role = side === 'tech' ? 'rp-graph-detail' : `rp-${side}`;
    frame.dataset.key = 'side';
    const box = frame.appendChild(el('div', 'rs-scroll'));
    // Another card starts at its top; the same one keeps its place.
    box.dataset.key = `side-${side}-${side === 'tech' ? openT?.id : ''}`;
    btn('', 'Bu kartı kapat', () => {
      Object.assign(ui, { side: null, open: side === 'tech' ? null : ui.open });
      rerender();
    }, frame, 'rp-side-close').append(icon('close', 16));
    if (side === 'tech' && openT) techCard(box, state, viewer, openT, rs, rep, when, wayAll, { cmd, btn, show, sky: openSky });
    else if (side === 'plan') planCard(box, rs, rep, when, { cmd, btn, show, sky: openSky, send });
    else if (side === 'labs') labsCard(box, state, st, rs, rep, { btn, send, sky: openSky });
  }

  // ---- bottom: teams, projects, plan, zoom
  const foot = panel.appendChild(el('div', 'rs-foot'));
  const flip = (s: ResearchSide) => () => {
    ui.side = ui.side === s ? null : s;
    if (ui.side === null && ui.open) ui.open = null;
    rerender();
  };
  const slots = teamsOf(rs);
  const work = rs.projects.filter((p) => !p.paused).length;
  const teams = btn('', `Araştırma merkezi: ${work}/${slots} ekip çalışıyor`, flip('labs'), foot, 'rp-go-labs');
  teams.className = 'rs-teams';
  teams.append(icon('research', 20), el('span', undefined, 'Aktif '), el('b', undefined, `${work}/${slots}`));
  const act = foot.appendChild(el('div', 'rs-projects'));
  act.dataset.role = 'projects';
  // A free team: the suggestion for the chosen aim, started only by a tap.
  const wide = widthNeed(state, st);
  // What eases a shortage here, with its reason (the AI reads the same); a team is free only then.
  const why = new Map<string, string>();
  if (rs.projects.length < slots) for (const b of bottlenecks(state, st, (c) => colonyFlows(state, st, c))) for (const id of techPath(st, [b.tech])) if (!why.has(id)) why.set(id, b.why);
  const sug = rs.projects.length < slots || !rs.projects.length ? suggestResearch(rs, rs.focus, rep.rate, new Set([...wide, ...why.keys()]), idleTechs(state, st), rigless(state, st)) : null;
  if (sug) {
    const c = act.appendChild(el('div', 'rs-sug'));
    c.dataset.role = 'suggestion';
    c.dataset.key = 'suggestion';
    const n = btn('', `Boş ekip için öneri: ${sug.name} (${costText(sug.cost)})${why.has(sug.id) ? ` — ${why.get(sug.id)}` : wide.includes(sug.id) ? ' — dolu kompleks genişleyebilsin' : ''}`, () => show(sug.id), c, 'rp-sug-show');
    n.append(el('small', undefined, why.has(sug.id) ? `Öneri · ${why.get(sug.id)}` : 'Boş ekip · öneri'), el('span', undefined, sug.name));
    btn('Başlat', `${sug.name} başlat`, () => cmd('start', sug.id), c, 'start-suggested', startBlock(rs, sug.id, false));
  }
  for (const x of rs.projects) {
    const t = TECH.get(x.tech)!;
    const c = btn('', `${t.name}: %${Math.floor(doneOf(x) / 10)}, ${x.paused ? 'duraklatıldı' : hoursText(when.get(t.id))}`, () => show(t.id), act);
    c.className = `rp-proj rs-proj rs-${TREE_POOL[t.tree]}`;
    c.dataset.tech = t.id;
    c.dataset.key = t.id;
    const im = c.appendChild(el('img'));
    im.src = techPicture(state, viewer, t.id);
    im.alt = '';
    const tx = c.appendChild(el('span', 'rs-proj-txt'));
    tx.appendChild(el('span', undefined, `${x.lock ? '⚑ ' : ''}${t.name}`));
    const pr = tx.appendChild(el('span', 'rs-prog'));
    pr.appendChild(el('small', undefined, x.paused ? '❚❚' : `%${Math.floor(doneOf(x) / 10)}`));
    pr.appendChild(progress(doneOf(x)));
  }
  const plan = btn(`Kuyruk ${rs.queue.length}`, `Araştırma planı: kuyruk ve öncelik (${rs.queue.length} kayıt)`, flip('plan'), foot, 'rp-go-plan');
  plan.className = 'rs-plan';
  if (!ui.list) {
    const z = foot.appendChild(el('div', 'rs-zoom'));
    const zoom = clampZoom(ui.zoom ?? 1000);
    const step = (to: number) => () => {
      zoomTo(ui, to);
      rerender();
    };
    btn('−', 'Grafiği uzaklaştır', step(zoom - 100), z, 'rp-zoom-out');
    btn(`${Math.round(zoom / 10)}%`, 'Grafiği genişliğe sığdır', () => {
      const v = viewOf();
      if (!v) return;
      const fit = Math.floor((v.clientWidth * 1000) / graphLayout().w);
      zoomTo(ui, zoom === clampZoom(fit) ? 1000 : fit);
      rerender();
    }, z, 'rp-zoom-fit');
    btn('+', 'Grafiği yakınlaştır', step(zoom + 100), z, 'rp-zoom-in');
  }
}

function progress(permille: number): HTMLElement {
  const b = el('span', 'rs-meter');
  b.setAttribute('role', 'progressbar');
  b.setAttribute('aria-valuenow', String(Math.floor(permille / 10)));
  const i = b.appendChild(el('i'));
  i.style.width = `${permille / 10}%`;
  return b;
}

function renderGraph(parent: HTMLElement, state: GameState, viewer: Id, rs: ResearchState, ui: ResearchUi, shown: (t: TechDef) => boolean, way: readonly string[], show: (id: string) => void, rerender: () => void): void {
  const g = graphLayout();
  const zoom = clampZoom(ui.zoom ?? 1000);
  const view = parent.appendChild(el('div', 'rs-graph'));
  view.dataset.role = 'rp-graph-view';
  view.dataset.key = 'graph';
  const svg = svgEl('svg', { width: Math.round((g.w * zoom) / 1000), height: Math.round((g.h * zoom) / 1000), viewBox: `0 0 ${g.w} ${g.h}`, role: 'img', 'aria-label': 'Araştırma ağacı: Uzay, Gezegen, Yaşam ve İleri Bilimler' });
  view.appendChild(svg);
  attachGraphGestures(view, ui, rerender);
  for (const t of g.trees) {
    const e = svgEl('g', { class: `rs-region rs-${TREE_POOL[t.tree]}` });
    e.appendChild(svgEl('line', { x1: LEFT, x2: g.w - LEFT, y1: t.y + 20, y2: t.y + 20 }));
    const tx = svgEl('text', { x: LEFT, y: t.y + 15 });
    tx.textContent = TREE_LABEL[t.tree].toLocaleUpperCase('tr');
    e.appendChild(tx);
    svg.appendChild(e);
  }
  for (const l of g.lanes) {
    const e = svgEl('g', { class: `rp-lane rs-lane rs-${TREE_POOL[BRANCHES[l.branch].tree]}` });
    e.dataset.branch = l.branch;
    const tx = svgEl('text', { x: LEFT + 2, y: l.y + 14 });
    tx.textContent = BRANCHES[l.branch].label.toLocaleUpperCase('tr');
    e.appendChild(tx);
    svg.appendChild(e);
  }
  // Lines first (under the cards): solid = needed, dashed = one of these is enough, dotted across trees.
  const open = ui.open;
  const chain = new Set(open ? [open, ...way] : []);
  // Lines between trees lie under the others; their ends show only for the open technology.
  const far = svg.appendChild(svgEl('g', {}));
  const near = svg.appendChild(svgEl('g', {}));
  for (const t of TECHS) {
    const p = g.at.get(t.id)!;
    for (const [ids, or] of [[t.req, false], [t.anyOf, true]] as const)
      for (const r of ids) {
        const q = g.at.get(r)!;
        const away = TECH.get(r)!.tree !== t.tree;
        const hot = open !== null && ((chain.has(t.id) && (chain.has(r) || (t.id === open && rs.done.includes(r)))) || r === open);
        const [x1, y1, x2, y2] = [q.x + CARD_W, q.y + CARD_H / 2, p.x, p.y + CARD_H / 2];
        const bend = x2 - x1 >= GAP_X - 1 ? Math.min(GAP_X / 2, (x2 - x1) / 2) : 26;
        const d = away || x2 - x1 < GAP_X - 1 ? `M${x1},${y1} C${x1 + 26},${y1} ${x2 - 26},${y2} ${x2},${y2}` : `M${x1},${y1} H${x2 - 2 * bend} C${x2 - bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`;
        const path = svgEl('path', { d, class: `rp-edge${or ? ' rp-edge-or' : ''}${away ? ' rs-far' : ''}${rs.done.includes(r) ? ' rp-edge-met' : ''}${hot ? ' rs-hot' : ''}` });
        path.dataset.from = r;
        path.dataset.to = t.id;
        (away ? far : near).appendChild(path);
        if (!away || hot) for (const [x, y] of [[x1, y1], [x2, y2]] as const) near.appendChild(svgEl('circle', { cx: x, cy: y, r: 2.4, class: `rs-dot${hot ? ' rs-hot' : ''}` }));
      }
  }
  for (const t of TECHS) {
    const p = g.at.get(t.id)!;
    const s = techStatus(rs, t);
    const x = rs.projects.find((q) => q.tech === t.id);
    const cls = ['rp-node', `rp-node-${s}`, `rs-${TREE_POOL[t.tree]}`, open === t.id ? 'rp-node-open' : '', chain.has(t.id) && open !== t.id ? 'rs-way' : '', shown(t) ? '' : 'rs-dim'].filter(Boolean).join(' ');
    const e = svgEl('g', { transform: `translate(${p.x},${p.y})`, class: cls, tabindex: 0, role: 'button', 'aria-label': `${t.name}: ${STATUS_LABEL[s]}${x ? ` %${Math.floor(doneOf(x) / 10)}` : ''}` });
    e.dataset.tech = t.id;
    e.dataset.status = s;
    e.appendChild(svgEl('rect', { width: CARD_W, height: CARD_H, rx: 7 }));
    e.appendChild(svgEl('image', { x: 2, y: 2, width: 62, height: CARD_H - 4, preserveAspectRatio: 'xMidYMid slice', href: techPicture(state, viewer, t.id) }));
    const [a, b] = twoLines(t.name);
    for (const [i, line] of [a, b].entries()) {
      if (!line) continue;
      const tx = svgEl('text', { x: 69, y: b ? 15 + i * 12 : 20, class: 'rp-node-name' });
      tx.textContent = line;
      e.appendChild(tx);
    }
    const mark = svgEl('text', { x: CARD_W - 7, y: 14, class: 'rs-mark', 'text-anchor': 'end' });
    mark.textContent = STATUS_MARK[s];
    e.appendChild(mark);
    if (x) {
      const done = doneOf(x);
      const pc = svgEl('text', { x: 69, y: 40, class: 'rp-node-sub' });
      pc.textContent = `%${Math.floor(done / 10)}${x.lock ? ' ⚑' : ''}`;
      e.append(pc, svgEl('rect', { x: 69, y: 45, width: CARD_W - 77, height: 5, rx: 2.5, class: 'rs-track' }), svgEl('rect', { x: 69, y: 45, width: Math.round(((CARD_W - 77) * done) / 1000), height: 5, rx: 2.5, class: 'rs-fill' }));
    } else {
      // The price: a dot and a number per science; the leading one first.
      let cx = 69;
      const lead = TREE_POOL[t.tree];
      for (const q of [lead, ...SCIENCE_POOLS.filter((k) => k !== lead)]) {
        const n = t.cost[q] ?? 0;
        if (!n || s === 'done') continue;
        e.appendChild(svgEl('circle', { cx: cx + 3, cy: 45, r: 2.8, class: `rs-sci rs-${q}` }));
        const tx = svgEl('text', { x: cx + 8, y: 48.5, class: 'rp-node-sub' });
        tx.textContent = String(n);
        e.appendChild(tx);
        cx += 14 + String(n).length * 6;
      }
    }
    const tip = svgEl('title', {});
    tip.textContent = `${t.name} — ${STATUS_LABEL[s]}${t.req.length || t.anyOf.length ? ` · önkoşul: ${depsText(rs.done, t)}` : ''}`;
    e.appendChild(tip);
    // Handler properties (not listeners): the HUD's DOM patcher carries them over.
    e.onclick = () => show(t.id);
    e.onkeydown = (k) => {
      if (k.key === 'Enter' || k.key === ' ') show(t.id);
    };
    svg.appendChild(e);
  }
}

function renderList(parent: HTMLElement, state: GameState, viewer: Id, rs: ResearchState, ui: ResearchUi, shown: (t: TechDef) => boolean, when: ReadonlyMap<string, number>, show: (id: string) => void): void {
  const list = parent.appendChild(el('div', 'rs-list'));
  list.dataset.role = 'tree';
  list.dataset.key = 'list';
  // A search looks through all trees.
  const all = TECHS.filter((t) => (ui.find?.trim() ? true : t.tree === ui.tree) && shown(t));
  if (!all.length) list.appendChild(el('p', 'hint', 'Bu süzgeçte teknoloji yok.'));
  let lane: Branch | null = null;
  for (const t of all) {
    if (t.branch !== lane) list.appendChild(el('h4', `rs-${TREE_POOL[t.tree]}`, `${BRANCHES[t.branch].label}`));
    lane = t.branch;
    const s = techStatus(rs, t);
    const row = list.appendChild(el('div', `rp-tech rs-row rp-${s}${ui.open === t.id ? ' sel' : ''}`));
    row.dataset.tech = t.id;
    row.dataset.status = s;
    row.dataset.key = t.id;
    const b = row.appendChild(el('button', 'rp-name'));
    b.onclick = () => show(t.id);
    b.setAttribute('aria-label', `${t.name}: ${STATUS_LABEL[s]}`);
    const im = b.appendChild(el('img'));
    im.src = techPicture(state, viewer, t.id);
    im.alt = '';
    const tx = b.appendChild(el('span'));
    tx.appendChild(el('b', undefined, `${STATUS_MARK[s]} ${t.name}`));
    const x = rs.projects.find((p) => p.tech === t.id);
    const sub = tx.appendChild(el('small', 'rp-deps', x ? `%${Math.floor(doneOf(x) / 10)} · ${x.paused ? 'duraklatıldı' : hoursText(when.get(t.id))}` : s === 'done' ? unlocksOf(t.id).map(unlockName).slice(0, 3).join(', ') : `${costText(t.cost)}${t.req.length || t.anyOf.length ? ` · ← ${depsText(rs.done, t)}` : ''}`));
    sub.dataset.role = 'deps';
  }
}

type Btn = (label: string, aria: string, fn: () => void, parent: HTMLElement, role?: string, why?: string | null) => HTMLButtonElement;
interface Acts {
  cmd: (op: ResearchOp, tech: string) => void;
  btn: Btn;
  show: (id: string) => void;
  sky: () => void;
}
const row = (box: HTMLElement, name: IconName, label: string, role: string): HTMLElement => {
  const r = box.appendChild(el('div', 'rs-line'));
  r.dataset.role = role;
  r.appendChild(icon(name, 15));
  const t = r.appendChild(el('div'));
  t.appendChild(el('small', undefined, `${label}: `));
  return t;
};

/** One technology: what it is and opens, why it is locked, what it takes, how it goes, what holds it up. */
function techCard(box: HTMLElement, state: GameState, viewer: Id, t: TechDef, rs: ResearchState, rep: LabReport, when: ReadonlyMap<string, number>, way: string[] | null, a: Acts): void {
  const s = techStatus(rs, t);
  const x = rs.projects.find((p) => p.tech === t.id);
  const card = box.appendChild(el('div', `rp-detail rs-${TREE_POOL[t.tree]}`));
  card.dataset.role = 'tech-detail';
  card.dataset.tech = t.id;
  const im = card.appendChild(el('img', 'rs-pic'));
  im.src = techPicture(state, viewer, t.id);
  im.alt = unlocksOf(t.id).map(unlockName)[0] ?? t.name;
  card.appendChild(el('h4', undefined, t.name));
  card.appendChild(el('p', 'rs-state', `${STATUS_MARK[s]} ${STATUS_LABEL[s]} · ${TREE_LABEL[t.tree]} › ${BRANCHES[t.branch].label}`)).dataset.role = 'tech-state';
  // The button first: on a phone it is in reach without scrolling.
  const acts = card.appendChild(el('div', 'rs-acts'));
  // BİLİM-2: an experiment needs its equipment first; it may wait in the queue.
  const rig = s === 'done' || s === 'future' ? null : rigShort(state, state.states.find((q) => q.id === viewer)!, t);
  const full = startBlock(rs, t.id, false) ?? rig;
  if (s === 'available') {
    const wait = startBlock(rs, t.id, true);
    if (full && !wait) a.btn('Kuyruğa ekle', `${t.name} kuyruğa ekle (${rig ?? 'bütün ekipler dolu'})`, () => a.cmd('queue', t.id), acts, 'queue').classList.add('go');
    else {
      a.btn('Araştır', `${t.name} araştır`, () => a.cmd('start', t.id), acts, 'start', full).classList.add('go');
      a.btn('Kuyruğa ekle', `${t.name} kuyruğa ekle`, () => a.cmd('queue', t.id), acts, 'queue', wait);
    }
  } else if (s === 'locked' && way) {
    const room = rs.queue.length + way.length <= RESEARCH_QUEUE_MAX ? null : `kuyrukta ${way.length} yer gerekir (en fazla ${RESEARCH_QUEUE_MAX})`;
    a.btn(`Önkoşulları sırala (${way.length})`, `${way.map((id) => TECH.get(id)!.name).join(' → ')} sırasını kuyruğa al`, () => a.cmd('chain', t.id), acts, 'chain', room).classList.add('go');
  } else if (x) {
    a.btn(x.paused ? 'Sürdür' : 'Duraklat', `${t.name} ${x.paused ? 'sürdür' : 'duraklat'}`, () => a.cmd(x.paused ? 'resume' : 'pause', t.id), acts, 'pause').classList.add('go');
    a.btn(x.lock ? 'Kilidi aç' : 'Ekibi kilitle', x.lock ? 'Ekip payını otomatiğe bırak' : 'Bu ekip bilimden ve laboratuvar işinden payını önce alsın', () => a.cmd(x.lock ? 'unlock' : 'lock', t.id), acts, 'lock');
    a.btn('İptal', `${t.name} iptal (yatırılan puan stoğa döner)`, () => a.cmd('cancel', t.id), acts, 'cancel');
  } else if (s === 'queued') {
    a.btn('Öne al', `${t.name} kuyrukta öne al`, () => a.cmd('up', t.id), acts, 'up', rs.queue[0] === t.id ? 'zaten başta' : null);
    a.btn('Kuyruktan çıkar', `${t.name} kuyruktan çıkar`, () => a.cmd('cancel', t.id), acts, 'cancel');
  }
  if (t.branch === 'sky') a.btn('Gökyüzü ekranı ›', 'Gözlemevleri ve bilinen cisimler', a.sky, acts, 'tech-sky');
  if (t.branch === 'flight' && t.id !== 'C_FLIGHT') a.btn('Uzay araçları ›', 'Sondanın tasarımı, tesisi, üretimi ve kalkışı', () => goTo({ to: 'space' }), acts, 'tech-space');
  if (t.rig) row(card, rig ? 'lock' : 'pin', 'Deney düzeneği', 'rig').appendChild(el('span', undefined, rig ? `✗ ${rig.replace('deney düzeneği: ', '')}` : `${FIT.get(t.rig.fit)!.name}${t.rig.tiles > 1 ? ` · ${t.rig.tiles} ayrı karoda gözlemevi` : ' takılı gözlemevi'}${s === 'done' ? '' : ' ✓'}`));
  // What it opens: the reason to research it.
  const list = unlocksOf(t.id);
  if (s === 'future') card.appendChild(el('p', 'hint', `Planlanan paket (${t.future}): mekaniği henüz yok, bu yüzden araştırılamaz.`)).dataset.role = 'future';
  else {
    const u = row(card, 'build', 'Açar', 'unlocks');
    const ul = u.appendChild(el('ul', 'rs-opens'));
    for (const q of list) {
      const li = ul.appendChild(el('li', undefined, unlockName(q)));
      li.title = UNLOCK_KIND[q.kind];
      li.dataset.kind = q.kind;
      li.appendChild(el('small', undefined, ` ${UNLOCK_KIND[q.kind].toLocaleLowerCase('tr')}${q.kind === 'fit' ? ` · ${BUILDING_STYLE[FIT.get(q.fit)!.types[0]!].label} · ${matsText(FIT.get(q.fit)!.cost)}` : ''}`));
      if (q.kind === 'fit') li.appendChild(el('small', 'rs-what', FIT.get(q.fit)!.what));
    }
    card.appendChild(el('p', undefined, t.info));
  }
  if (t.req.length || t.anyOf.length) {
    const r = row(card, s === 'locked' ? 'lock' : 'pin', 'Önkoşul', 'prereq');
    const link = (id: string) => {
      const b = a.btn(`${rs.done.includes(id) ? '✓' : '✗'} ${TECH.get(id)!.name}`, `${TECH.get(id)!.name} kartını aç`, () => a.show(id), r);
      b.className = `rs-link${rs.done.includes(id) ? '' : ' miss'}`;
      b.dataset.to = id;
    };
    t.req.forEach(link);
    if (t.anyOf.length) {
      r.appendChild(el('small', undefined, t.req.length ? ' ve biri yeter: ' : 'biri yeter: '));
      t.anyOf.forEach(link);
    }
    if (s === 'locked' && way && way.length > 2) row(card, 'more', 'Bütün yol', 'way').appendChild(el('span', undefined, way.map((id) => TECH.get(id)!.name).join(' → ')));
  }
  const c = row(card, 'materials', 'Maliyet', 'cost');
  const price = x ? priceOf(x) : t.cost;
  const left = x ? leftOf(x) : null;
  for (const p of [TREE_POOL[t.tree], ...SCIENCE_POOLS.filter((q) => q !== TREE_POOL[t.tree])]) {
    const n = price[p] ?? 0;
    if (!n) continue;
    const e = c.appendChild(el('span', `rs-cost rs-${p}`, `${n} ${POOL_LABEL[p]}`));
    e.dataset.pool = p;
    e.appendChild(el('small', undefined, left ? ` (kalan ${left[p]})` : s === 'done' ? '' : ` (stok ${rs.pool[p]})`));
  }
  if (x) {
    const p = row(card, 'clock', 'İlerleme', 'progress');
    p.append(el('b', undefined, `%${Math.floor(doneOf(x) / 10)}`), progress(doneOf(x)));
    const l = limitOf(rs, x, rep);
    row(card, 'focus', 'Hızı belirleyen', 'limit').appendChild(el('span', undefined, limitText(l, rep))).dataset.kind = l.kind;
  }
  if (s !== 'done' && s !== 'future') {
    const h = when.get(t.id);
    const sum = way && way.length > 1 ? ` · önkoşullarla ${costText(priceSum(way))}` : '';
    row(card, 'clock', x ? 'Kalan' : s === 'queued' ? 'Biter' : 'Başlarsa biter', 'eta').appendChild(el('span', undefined, x?.paused ? 'duraklatıldı' : `${h === undefined ? '' : '≈ '}${hoursText(h)}${sum}`));
    row(card, 'people', 'Laboratuvar', 'capacity').appendChild(el('span', undefined, `${rep.jobs}/${rep.demand} bilim insanı · ${rep.kw} kW · ${rep.cap ?? 0} iş/sa, bir ekip en çok ${rep.team}`));
  }
  const next = TECHS.filter((q) => q.req.includes(t.id) || q.anyOf.includes(t.id));
  if (next.length) {
    const r = row(card, 'grid', 'Sonrası', 'next');
    for (const q of next) {
      const b = a.btn(`${rs.done.includes(q.id) ? '✓ ' : ''}${q.name}`, `${q.name} kartını aç`, () => a.show(q.id), r);
      b.className = 'rs-link';
      b.dataset.to = q.id;
    }
  }
}

/** The plan on one screen: precedence, the teams with their share, the queue in its order. */
function planCard(box: HTMLElement, rs: ResearchState, rep: LabReport, when: ReadonlyMap<string, number>, a: Acts & { send: (c: Command) => void }): void {
  box.appendChild(el('h4', undefined, 'Araştırma planı'));
  const pr = box.appendChild(el('div', 'rs-prio'));
  pr.dataset.role = 'rp-prio';
  pr.appendChild(el('small', undefined, 'Ekip ve bilim insanı payı'));
  for (const [k, label] of [[null, 'Otomatik: eşit'], ...TREES.map((t) => [t, `Önce ${TREE_LABEL[t]}`] as const)] as [TechTree | null, string][]) {
    const on = (rs.prio ?? null) === k;
    const b = a.btn(label, k ? `${TREE_LABEL[k]} projeleri ve laboratuvarları payını önce alsın` : 'Bütün projeler eşit pay alır', () => a.send({ type: 'research', op: 'prio', ...(k ? { focus: k } : {}) } as Command), pr);
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
    b.dataset.prio = k ?? 'even';
  }
  const aim = box.appendChild(el('label', 'rs-aim', 'Öneriler için amaç '));
  const sel = aim.appendChild(el('select'));
  sel.dataset.role = 'rp-focus';
  for (const f of TREES) {
    const o = sel.appendChild(el('option', undefined, TREE_LABEL[f]));
    o.value = f;
    o.selected = rs.focus === f;
  }
  sel.onchange = () => a.send({ type: 'research', op: 'focus', focus: sel.value as TechTree } as Command);
  box.appendChild(el('h5', undefined, `Ekipler (${rs.projects.length}/${teamsOf(rs)})`));
  if (!rs.projects.length) box.appendChild(el('p', 'hint', 'Çalışan proje yok: bilim stokta birikir.'));
  const line = (id: string, text: string, key: string) => {
    const r = box.appendChild(el('div', 'rs-item'));
    r.dataset.key = `${key}-${id}`;
    r.dataset.tech = id;
    const n = a.btn('', `${TECH.get(id)!.name} kartını aç`, () => a.show(id), r);
    n.className = `rs-link rs-${TREE_POOL[TECH.get(id)!.tree]}`;
    n.append(el('span', undefined, TECH.get(id)!.name), el('small', undefined, text));
    return r;
  };
  for (const x of rs.projects) {
    const r = line(x.tech, `%${Math.floor(doneOf(x) / 10)} · ${x.paused ? 'duraklatıldı' : `${hoursText(when.get(x.tech))} · ${limitText(limitOf(rs, x, rep), rep).split(':')[0]}`}`, 'run');
    a.btn(x.lock ? '⚑' : '⚐', x.lock ? 'Ekip kilidini aç (otomatik pay)' : 'Ekibi kilitle: payını önce alsın', () => a.cmd(x.lock ? 'unlock' : 'lock', x.tech), r, 'lock').setAttribute('aria-pressed', String(!!x.lock));
    a.btn(x.paused ? '▶' : '❚❚', `${TECH.get(x.tech)!.name} ${x.paused ? 'sürdür' : 'duraklat'}`, () => a.cmd(x.paused ? 'resume' : 'pause', x.tech), r, 'pause');
    a.btn('✕', `${TECH.get(x.tech)!.name} iptal (yatırılan puan stoğa döner)`, () => a.cmd('cancel', x.tech), r, 'cancel');
  }
  box.appendChild(el('h5', undefined, `Kuyruk (${rs.queue.length}/${RESEARCH_QUEUE_MAX})`));
  const q = box.appendChild(el('div'));
  q.dataset.role = 'queue';
  if (!rs.queue.length) q.appendChild(el('p', 'hint', 'Kuyruk boş: bir teknolojinin kartından ekleyin.'));
  rs.queue.forEach((id, i) => {
    const r = line(id, `${i + 1}. sırada · ${hoursText(when.get(id))}`, 'queue');
    q.appendChild(r);
    a.btn('▲', `${TECH.get(id)!.name} öne al`, () => a.cmd('up', id), r, 'up', i ? null : 'zaten başta');
    a.btn('✕', `${TECH.get(id)!.name} kuyruktan çıkar`, () => a.cmd('cancel', id), r, 'cancel');
  });
}

/** The laboratories: who works there, with what power, what it comes to, and what the sky gave. */
function labsCard(box: HTMLElement, state: GameState, st: PoliticalState, rs: ResearchState, rep: LabReport, a: { btn: Btn; send: (c: Command) => void; sky: () => void }): void {
  box.appendChild(el('h4', undefined, 'Araştırma merkezi'));
  const p = box.appendChild(el('p', undefined, `${rep.count ? `${rep.count} laboratuvar · ` : 'Laboratuvar yok · '}${rep.jobs}/${rep.demand} bilim insanı · ${rep.kw} kW`));
  p.dataset.role = 'labs-sum';
  for (const l of rep.lines) {
    const r = box.appendChild(el('div', `rs-lab rs-${l.pool}`));
    r.dataset.lab = l.building;
    r.appendChild(el('b', undefined, `${l.count} × ${BUILDING_STYLE[l.building].label}`));
    r.appendChild(el('small', undefined, `${POOL_LABEL[l.pool]} · kadro %${Math.floor(l.staff / 10)} · enerji %${Math.floor(l.power / 10)}${l.condition < 1000 ? ` · sağlamlık %${Math.floor(l.condition / 10)}` : ''}`));
  }
  if (!rep.count) box.appendChild(el('p', 'hint', 'İnşa › Bilim: biyoloji laboratuvarı Biyolojik, teknik laboratuvar Teknik, gözlemevi (Gözlem araştırması) Uzaysal bilim üretir. Laboratuvar başka role çevrilebilir.'));
  box.appendChild(el('p', undefined, `Saatte ${rep.cap ?? 0} puanlık iş yapılabilir; bir ekip en çok ${rep.team}. ${rep.slots} ekip yan yana çalışır (her ${TEAM_LABS} çalışan laboratuvar bir ekip daha).`)).dataset.role = 'labs-cap';
  const period = openPeriod(rs);
  box.appendChild(el('p', 'hint', `Halkın açık araştırması: her bilimden +${OPEN_RATE}/${period === 1 ? 'sa' : `${period} sa`}; araştırdıkça seyrekleşir. Numune ve anomali ödülü her karoda bir kez verilir.`)).dataset.role = 'rp-open';
  for (const col of st.life?.colonies ?? []) {
    const tip = scienceTip(state, st, col, colonyFlows(state, st, col));
    if (!tip) continue;
    const r = box.appendChild(el('div', 'lp-tip'));
    r.dataset.role = 'science-tip';
    r.appendChild(el('small', 'hint', tip.text));
    const go = tip.cmd;
    if (go) a.btn(tip.label!, tip.text, () => a.send(go), r, 'science-tip-go');
  }
  if (!st.sky) return;
  // BİLİM-2: the sky has its own screen; here only the way to it.
  const seen = state.bodies.filter((q) => q.kind !== 'star' && skyLevel(st, q) >= 1 && skyLevel(st, q) <= 3).length;
  const sky = row(box, 'focus', 'Gökyüzü', 'sky');
  sky.appendChild(el('span', undefined, seen ? `${seen} cisim izleniyor ` : 'henüz başka cisim bilinmiyor '));
  a.btn('Gözlem ekranı ›', 'Gözlemevleri, bilinen cisimler, hedef', a.sky, sky, 'labs-sky');
}
