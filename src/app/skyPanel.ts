/**
 * BİLİM-2 C (DEC-0121): the sky screen inside the research panel. Left: the system as far as this state knows it (measured
 * orbits, places where something was last seen with their uncertainty, dark silhouettes; nothing at all about bodies nobody
 * has found, not even their number). Right: the observatories and what they do, or the chosen body with its three steps and
 * the reason why the next one waits. Pan and pinch move the chart; the hour of the simulation never does. DOM only: every
 * action is an ordinary 'observe', 'fitAll' or research command.
 */
import type { Command } from '../sim/commands';
import type { WeatherKind } from '../sim/ecology';
import { homeColony } from '../sim/life';
import { fitKnown, FIT } from '../sim/fits';
import { bodyPositions, timeAt } from '../sim/orbit';
import { POOL_LABEL, TECH } from '../sim/research';
import { remoteReading, roughAtmosphere, SKY_LABEL, skyLevel, uncertainty, type SkyStep } from '../sim/sky';
import { skyReport, type SiteLine, type SkyHold, type SkyReport, type TargetLine } from '../sim/skyReport';
import { roundSig } from '../sim/knowledge';
import { SOLVENT_LABEL } from '../sim/species';
import { SCIENCE_POOLS, type Body, type GameState, type Id, type PoliticalState } from '../sim/types';
import { icon } from './icons';
import { isSmall } from '../sim/approach';
import { familyName, ROCK_LABEL } from '../sim/smallBodies';
import { BODY_KIND_LABEL } from './labels';
import { goTo } from './materialLink';
import { layoutSystem, renderTime } from './scale';
import { knownLayout } from './skySpot';

export interface SkyUi {
  /** The body whose card is open. */
  sel: Id | null;
  /** View of the chart: shift in chart units and zoom (1 = the whole known system). */
  x: number;
  y: number;
  k: number;
}
export const newSkyUi = (sel: Id | null = null): SkyUi => ({ sel, x: 0, y: 0, k: 1 });
export const SKY_K = { min: 1, max: 14 } as const;
/** Half the width of the chart, chart units. */
const HALF = 500;

interface Acts {
  btn: (label: string, aria: string, fn: () => void, parent: HTMLElement, role?: string, why?: string | null) => HTMLButtonElement;
  send: (cmd: Command) => void;
  tech: (id: string) => void;
  tree: () => void;
  rerender: () => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const NS = 'http://www.w3.org/2000/svg';
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, at: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
  return e;
};

/** The visible bodies of the chart: id, place (chart units), radius, and what may be said of them. */
export interface ChartBody {
  id: Id;
  x: number;
  y: number;
  r: number;
  kind: Body['kind'] | 'unknown';
  name: string;
  level: 1 | 2 | 3 | 4;
  /** Measured orbit: centre and radius. */
  orbit: { x: number; y: number; r: number } | null;
  /** Estimated place: distance from the star, half width of the band, half angle (rad). */
  blur: { r: number; dr: number; a: number; da: number } | null;
  read: boolean;
  gas: boolean;
}
export function chartOf(state: GameState, st: PoliticalState): { bodies: ChartBody[]; scale: number } {
  const layout = knownLayout(state, st.id, layoutSystem(state, renderTime(state, 0)));
  const seen = state.bodies.filter((b) => skyLevel(st, b) > 0);
  const far = Math.max(60, ...seen.map((b) => Math.hypot(layout.get(b.id)!.x, layout.get(b.id)!.y)));
  const scale = (HALF * 0.9) / far;
  const out: ChartBody[] = [];
  for (const b of seen) {
    const lv = skyLevel(st, b) as 1 | 2 | 3 | 4;
    const v = layout.get(b.id)!;
    const e = st.sky?.[String(b.id)];
    const p = b.orbit?.parentId == null ? null : layout.get(b.orbit.parentId)!;
    const c = { x: (p?.x ?? 0) * scale, y: (p?.y ?? 0) * scale };
    // Below a measured orbit a place is only roughly known: also what stands in the page is rounded.
    const q = lv < 3 && !p ? 8 : 0.01;
    const at = { x: Math.round((v.x * scale) / q) * q, y: Math.round((v.y * scale) / q) * q };
    const r = Math.hypot(at.x - c.x, at.y - c.y);
    const u = e && e.level === 2 ? uncertainty(e) / 1000 : 0;
    out.push({
      id: b.id,
      ...at,
      r: Math.max(3, Math.min(20, v.r * scale * 0.9)),
      kind: lv === 1 ? 'unknown' : b.kind,
      name: lv === 1 ? 'Bilinmeyen uydu' : b.name,
      level: b.kind === 'star' ? 4 : lv,
      orbit: lv >= 3 && b.orbit && b.kind !== 'star' ? { ...c, r } : null,
      blur: lv === 2 && !p ? { r, dr: Math.max(4, r * u * 0.5), a: Math.atan2(at.y, at.x), da: Math.max(0.04, u * 0.9) } : null,
      read: !!e?.read || lv === 4,
      gas: lv >= 2 && b.surfaceKind === 'gas',
    });
  }
  return { bodies: out, scale };
}

const bodyFill = (c: ChartBody): string => (c.kind === 'star' ? '#ffd98a' : c.level < 3 ? '#0a0c12' : c.kind === 'planet' ? (c.gas ? '#c79a62' : '#6d9a86') : c.kind === 'moon' ? '#9aa0ab' : '#8b7a66');

/** One body as its kind looks: a disc, a banded giant, a cratered moon, a stone; dark while only its shadow is known. */
function drawBody(g: SVGElement, c: ChartBody, x: number, y: number, r: number): void {
  const known = c.level >= 3;
  const line = c.level === 1 ? 'rgba(150,160,180,.7)' : known ? '#e8dcc4' : 'rgba(190,206,232,.85)';
  const base = { fill: bodyFill(c), stroke: line, 'stroke-width': Math.max(0.6, r * 0.12), ...(c.level === 1 ? { 'stroke-dasharray': `${r * 0.5} ${r * 0.4}` } : {}) };
  if (c.kind === 'star') {
    g.appendChild(svg('circle', { cx: x, cy: y, r: r * 1.7, fill: 'rgba(255,205,110,.22)' }));
    g.appendChild(svg('circle', { cx: x, cy: y, r, fill: '#ffd98a' }));
    return;
  }
  if (c.kind === 'asteroid') {
    const p = [0.95, 0.7, 1.05, 0.75, 0.9, 0.8, 1.0].map((k, i) => `${x + Math.cos((i / 7) * 6.283) * r * k},${y + Math.sin((i / 7) * 6.283) * r * k}`).join(' ');
    g.appendChild(svg('polygon', { points: p, ...base }));
    return;
  }
  g.appendChild(svg('circle', { cx: x, cy: y, r, ...base }));
  if (c.level === 1) {
    const t = svg('text', { x, y: y + r * 0.45, 'text-anchor': 'middle', 'font-size': r * 1.3, fill: '#c9d2e4' });
    t.textContent = '?';
    g.appendChild(t);
  }
  if (!known || !c.read) return;
  if (c.gas) for (const k of [-0.35, 0.1, 0.45]) g.appendChild(svg('line', { x1: x - r * Math.sqrt(1 - k * k) * 0.92, x2: x + r * Math.sqrt(1 - k * k) * 0.92, y1: y + r * k, y2: y + r * k, stroke: 'rgba(80,50,25,.55)', 'stroke-width': r * 0.14 }));
  else for (const [dx, dy, k] of [[-0.3, -0.25, 0.22], [0.35, 0.1, 0.16], [-0.05, 0.42, 0.18]] as const) g.appendChild(svg('circle', { cx: x + dx * r, cy: y + dy * r, r: k * r, fill: 'rgba(20,24,26,.35)' }));
}

const clampK = (k: number) => Math.min(SKY_K.max, Math.max(SKY_K.min, k));
/** Keep the chart in reach: it can be pushed by half its own size at most. */
const clampAt = (v: number, k: number) => Math.min(HALF * k, Math.max(-HALF * k, v));
const transform = (u: SkyUi) => `translate(${u.x} ${u.y}) scale(${u.k})`;
export function zoomSky(u: SkyUi, to: number, px = 0, py = 0): void {
  const k = clampK(to);
  // The point under the fingers stays there.
  u.x = clampAt(px - ((px - u.x) * k) / u.k, k);
  u.y = clampAt(py - ((py - u.y) * k) / u.k, k);
  u.k = k;
}

function renderChart(main: HTMLElement, state: GameState, st: PoliticalState, u: SkyUi, a: Acts): void {
  const box = main.appendChild(el('div', 'sky-chart'));
  box.dataset.role = 'sky-chart';
  box.dataset.key = 'sky-chart';
  const { bodies } = chartOf(state, st);
  const s = svg('svg', { viewBox: `${-HALF} ${-HALF} ${2 * HALF} ${2 * HALF}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': `Bilinen gökyüzü: ${bodies.length} cisim` });
  const g = svg('g', { transform: transform(u) });
  g.dataset.role = 'sky-view';
  for (const c of bodies) {
    if (c.orbit) g.appendChild(svg('circle', { cx: c.orbit.x, cy: c.orbit.y, r: c.orbit.r, class: 'sky-orbit' }));
    if (c.blur) {
      const { r, dr, a: at, da } = c.blur;
      const p = (q: number, w: number) => `${Math.cos(w) * q} ${Math.sin(w) * q}`;
      const [i, o] = [Math.max(1, r - dr), r + dr];
      g.appendChild(svg('path', { d: `M${p(i, at - da)} A${i} ${i} 0 0 1 ${p(i, at + da)} L${p(o, at + da)} A${o} ${o} 0 0 0 ${p(o, at - da)} Z`, class: 'sky-blur' }));
    }
  }
  // Shapes and letters keep their size on the screen however near the chart is.
  const z = 1 / Math.sqrt(u.k);
  const named: { x: number; y: number; w: number }[] = [];
  // The names are about 11 px high on a phone: letters of 42 chart units, 21 wide.
  const wide = (n: string) => n.length * 10.5 + 8;
  // The chosen one, the star and the planets are named first.
  const rank = (c: ChartBody) => (c.id === u.sel ? 0 : c.kind === 'star' ? 1 : c.kind === 'planet' ? 2 : c.kind === 'moon' ? 3 : 4);
  for (const c of [...bodies].sort((p, q) => rank(p) - rank(q) || p.id - q.id)) {
    const node = svg('g', { class: `sky-body${u.sel === c.id ? ' sel' : ''}${st.skyPlan?.target === c.id ? ' aim' : ''}` });
    node.dataset.body = String(c.id);
    node.dataset.level = String(c.level);
    const r = c.r * z * 1.3;
    drawBody(node, c, c.x, c.y, r);
    if (st.skyPlan?.target === c.id) for (const w of [0, 1, 2, 3]) node.appendChild(svg('path', { d: `M${c.x + Math.cos((w * Math.PI) / 2) * r * 1.5} ${c.y + Math.sin((w * Math.PI) / 2) * r * 1.5} L${c.x + Math.cos((w * Math.PI) / 2) * r * 2.3} ${c.y + Math.sin((w * Math.PI) / 2) * r * 2.3}`, stroke: '#ffcf7a', 'stroke-width': 3 * z * z }));
    if (u.sel === c.id) node.appendChild(svg('circle', { cx: c.x, cy: c.y, r: r * 1.9, class: 'sky-sel', 'stroke-width': 3 * z * z }));
    // A name only where it does not lie on another one.
    if (c.level > 1 && (u.sel === c.id || !named.some((q) => Math.abs(q.x - c.x) * u.k < q.w + wide(c.name) && Math.abs(q.y - c.y) * u.k < 46))) {
      named.push({ x: c.x, y: c.y, w: wide(c.name) });
      const t = svg('text', { x: c.x, y: c.y - r - 10 / u.k, 'text-anchor': 'middle', 'font-size': 42 / u.k });
      t.textContent = c.name;
      node.appendChild(t);
    }
    g.appendChild(node);
  }
  s.appendChild(g);
  box.appendChild(s);
  wire(box, u, bodies, a);
  const z2 = box.appendChild(el('div', 'rs-zoom sky-zoom'));
  const step = (k: number) => () => {
    zoomSky(u, u.k * k);
    a.rerender();
  };
  a.btn('−', 'Gök haritasını uzaklaştır', step(1 / 1.6), z2, 'sky-out');
  a.btn('⌂', 'Bilinen sistemin tamamı', () => {
    Object.assign(u, { x: 0, y: 0, k: 1 });
    a.rerender();
  }, z2, 'sky-fit');
  a.btn('+', 'Gök haritasını yakınlaştır', step(1.6), z2, 'sky-in');
}

/** Fingers on the chart: one moves it, two pinch it, a tap opens the nearest body. The element outlives a rebuild (morph). */
const TOUCH = new Map<number, { x: number; y: number; x0: number; y0: number }>();
let moved = false;
function wire(box: HTMLElement, u: SkyUi, bodies: readonly ChartBody[], a: Acts): void {
  const live = () => document.querySelector<HTMLElement>('#module-panel [data-role="sky-chart"]') ?? box;
  /** Screen → chart units, before the shift and zoom of the view. */
  const at = (x: number, y: number) => {
    const r = live().querySelector('svg')!.getBoundingClientRect();
    const k = (2 * HALF) / Math.min(r.width, r.height);
    return { x: (x - r.left - r.width / 2) * k, y: (y - r.top - r.height / 2) * k, k };
  };
  const paint = () => live().querySelector('[data-role="sky-view"]')?.setAttribute('transform', transform(u));
  box.onpointerdown = (e: PointerEvent) => {
    if ((e.target as Element).closest('button')) return;
    if (e.isPrimary) TOUCH.clear();
    if (!TOUCH.size) moved = false;
    TOUCH.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    if (TOUCH.size > 1) moved = true;
    try {
      live().setPointerCapture(e.pointerId);
    } catch {
      // A finger already gone.
    }
  };
  box.onpointermove = (e: PointerEvent) => {
    const p = TOUCH.get(e.pointerId);
    if (!p) return;
    const rest = [...TOUCH].filter(([id]) => id !== e.pointerId).map(([, q]) => q);
    const k = at(0, 0).k;
    if (!rest.length) {
      if (!moved && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 8) return;
      moved = true;
      u.x = clampAt(u.x + (e.clientX - p.x) * k, u.k);
      u.y = clampAt(u.y + (e.clientY - p.y) * k, u.k);
    } else {
      const q = rest[0]!;
      const d0 = Math.hypot(p.x - q.x, p.y - q.y);
      const d1 = Math.hypot(e.clientX - q.x, e.clientY - q.y);
      const m = at((e.clientX + q.x) / 2, (e.clientY + q.y) / 2);
      zoomSky(u, u.k * (d0 > 4 ? d1 / d0 : 1), m.x, m.y);
      u.x = clampAt(u.x + ((e.clientX - p.x) / 2) * k, u.k);
      u.y = clampAt(u.y + ((e.clientY - p.y) / 2) * k, u.k);
    }
    p.x = e.clientX;
    p.y = e.clientY;
    paint();
  };
  const up = (e: PointerEvent) => {
    const had = TOUCH.delete(e.pointerId);
    if (!had || TOUCH.size) return;
    if (moved) return a.rerender();
    if (e.type !== 'pointerup') return;
    const p = at(e.clientX, e.clientY);
    let best: { id: Id; d: number } | null = null;
    for (const c of bodies) {
      if (c.kind === 'star') continue;
      const d = Math.hypot(c.x * u.k + u.x - p.x, c.y * u.k + u.y - p.y) / p.k;
      if (d < 26 && (!best || d < best.d)) best = { id: c.id, d };
    }
    u.sel = best?.id ?? null;
    a.rerender();
  };
  box.onpointerup = up;
  box.onpointercancel = up;
  box.onwheel = (e: WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const p = at(e.clientX, e.clientY);
    zoomSky(u, u.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15), p.x, p.y);
    a.rerender();
  };
}

// ------------------------------------------------------------------ texts

const SKY_WEATHER: Record<WeatherKind, string> = { none: 'açık', clear: 'açık', cloud: 'bulutlu', rain: 'yağışlı', storm: 'fırtına', fog: 'sisli', dust: 'tozlu' };
const STEP: Record<SkyStep, string> = { find: 'Tespit', orbit: 'Yörünge', read: 'Uzaktan tanıma' };
const HALT: Record<Exclude<SiteLine['halt'], null>, string> = { crew: 'kadro yok', power: 'enerji yok', broken: 'onarım bekliyor', off: 'kapalı' };
export function holdText(h: SkyHold): string {
  if (!h) return 'Şimdi gözleniyor.';
  switch (h.kind) {
    case 'tech': return `${TECH.get(h.tech)!.name} araştırılmalı.`;
    case 'none': return 'Gözlemevi yok.';
    case 'halt': return `Gözlemevi çalışmıyor: ${HALT[h.halt]}.`;
    case 'tool': return `Bu uzaklık için donanım gerekir: ${FIT.get(h.tool)!.name.toLocaleLowerCase('tr')}${h.tool === 'array' ? ' (iki ayrı karoda)' : ''}.`;
    case 'glare': return 'Yıldızın parıltısında; yörüngede ilerleyince açılır.';
    case 'behind': return 'Başka bir cismin arkasında.';
    case 'day': return 'Gözlemevinde gündüz; gece sürer.';
    case 'weather': return 'Gözlemevinin üstü kapalı; hava açılınca sürer.';
    case 'horizon': return 'Şu an ufkun altında; gezegen dönünce sürer.';
    case 'off': return 'Otomatik gözlem kapalı.';
    case 'arc': return `Konumlar toplandı; yörünge için ${h.hours} saat daha geçmeli (radar beklemez).`;
  }
}
const gainText = (g: TargetLine['gain']): string => (g ? SCIENCE_POOLS.filter((p) => g[p] > 0).map((p) => `+${g[p]} ${POOL_LABEL[p].toLocaleLowerCase('tr')}`).join(', ') : '');
const ago = (h: number): string => (h < 1 ? 'şimdi' : h < 48 ? `${h} sa önce` : `${Math.floor(h / 24)} gün önce`);
const permille = (t: TargetLine): number => (t.need ? Math.min(1000, Math.floor((t.done * 1000) / t.need)) : 0);
const meter = (v: number): HTMLElement => {
  const b = el('span', 'rs-meter');
  b.setAttribute('role', 'progressbar');
  b.setAttribute('aria-valuenow', String(Math.floor(v / 10)));
  b.appendChild(el('i')).style.width = `${v / 10}%`;
  return b;
};

/** What the player can do about a step that waits (null: only time helps). */
function remedy(box: HTMLElement, st: PoliticalState, rep: SkyReport, h: SkyHold, a: Acts): void {
  if (!h) return;
  const site = rep.sites[0];
  if (h.kind === 'tech') a.btn(`${TECH.get(h.tech)!.name} ›`, `Bilim ağacında ${TECH.get(h.tech)!.name} kartını aç`, () => a.tech(h.tech), box, 'sky-tech');
  else if (h.kind === 'none') a.btn('İnşa et', 'İnşa › Bilim: gözlemevi', () => goTo({ to: 'panel', panel: 'build' }), box, 'sky-build');
  else if (h.kind === 'halt' && site) {
    if (h.halt === 'power') a.btn('Enerjiye bak', 'Enerji ekranını aç', () => goTo({ to: 'panel', panel: 'grid' }), box, 'sky-power');
    else if (h.halt === 'crew') a.btn('İşgücüne bak', 'İşgücü ekranını aç', () => goTo({ to: 'panel', panel: 'work' }), box, 'sky-crew');
    else a.btn('Karoya git', `Karo ${site.sector}`, () => goTo({ to: 'tile', sector: site.sector, layer: 'surface' }), box, 'sky-tile');
  } else if (h.kind === 'tool') {
    const f = FIT.get(h.tool)!;
    if (!fitKnown(st, f)) a.btn(`${TECH.get(f.tech)!.name} ›`, `Bilim ağacında ${TECH.get(f.tech)!.name} kartını aç`, () => a.tech(f.tech), box, 'sky-tech');
    else if (site) a.btn(`${f.name} tak`, `Gözlemevlerine ${f.name.toLocaleLowerCase('tr')} tak (malzeme ve iş ister)`, () => a.send({ type: 'fitAll', bodyId: site.bodyId, fit: f.id }), box, 'sky-fit-tool');
  } else if (h.kind === 'off') a.btn('Otomatiği aç', 'Otomatik arama ve takibi aç', () => {
    if (rep.plan.scan === false) a.send({ type: 'observe', scan: true });
    if (rep.plan.track === false) a.send({ type: 'observe', track: true });
  }, box, 'sky-auto-on');
}

// ------------------------------------------------------------------- cards

function targetCard(box: HTMLElement, state: GameState, st: PoliticalState, b: Body, rep: SkyReport, a: Acts): void {
  const lv = skyLevel(st, b);
  const t = rep.targets.find((x) => x.id === b.id) ?? null;
  const card = box.appendChild(el('div', 'sky-card'));
  card.dataset.role = 'sky-card';
  card.dataset.body = String(b.id);
  const pic = card.appendChild(svg('svg', { viewBox: '-50 -30 100 60', class: 'sky-pic', 'aria-hidden': 'true' }));
  const c = chartOf(state, st).bodies.find((x) => x.id === b.id)!;
  drawBody(pic, c, 0, 0, 20);
  card.appendChild(el('h4', undefined, lv === 1 ? 'Bilinmeyen uydu' : b.name));
  card.appendChild(el('p', 'rs-state', `${lv === 1 ? 'Karanlık silüet' : lv >= 3 && isSmall(b) ? familyName(b) : BODY_KIND_LABEL[b.kind]} · ${t?.read ? 'uzaktan tanındı' : SKY_LABEL[lv]}`)).dataset.role = 'sky-state';
  if (!t) card.appendChild(el('p', undefined, 'Yerinde biliniyor: uzaktan gözlem yeni bir şey öğretmez.'));
  else {
    const acts = card.appendChild(el('div', 'rs-acts'));
    const aim = rep.plan.target === b.id;
    if (aim) a.btn('Hedefi bırak', `${lv === 1 ? 'Bu cismi' : b.name} öncelikten çıkar; gözlemevleri kendi sırasına döner`, () => a.send({ type: 'observe', target: null }), acts, 'sky-drop').classList.add('go');
    else a.btn('Önce bunu gözle', 'Gözlemevleri bu cisim görünür oldukça onu gözler', () => a.send({ type: 'observe', target: b.id }), acts, 'sky-aim', t.read ? 'uzaktan öğrenilecek bir şey kalmadı' : null).classList.add('go');
    // The three steps: done, running, still to come.
    const at = lv < 2 ? 0 : lv === 2 ? 1 : t.read ? 3 : 2;
    const list = card.appendChild(el('ol', 'sky-steps'));
    (['find', 'orbit', 'read'] as const).forEach((s, i) => {
      const li = list.appendChild(el('li', i < at ? 'done' : i === at ? 'now' : ''));
      li.dataset.step = s;
      li.append(el('span', undefined, `${i < at ? '✓ ' : ''}${STEP[s]}`));
      if (i === at) {
        li.appendChild(el('small', undefined, `%${Math.floor(permille(t) / 10)}`));
        li.appendChild(meter(permille(t)));
      }
    });
    if (t.step || t.hold) {
      const w = card.appendChild(el('p', `sky-hold${t.hold ? '' : ' ok'}`, holdText(t.hold)));
      w.dataset.role = 'sky-hold';
      w.dataset.kind = t.hold?.kind ?? 'run';
      if (t.hours !== null && !t.hold) w.append(` Açık gökte ~${t.hours} sa kaldı.`);
      remedy(card, st, rep, t.hold, a);
    }
    if (t.gain) card.appendChild(el('p', 'hint', `Bu adım bir kez verir: ${gainText(t.gain)} bilim.`)).dataset.role = 'sky-gain';
  }
  // What is known, and what no telescope can tell.
  const dl = card.appendChild(el('dl', 'sky-facts'));
  dl.dataset.role = 'sky-facts';
  const fact = (k: string, v: string) => dl.append(el('dt', undefined, k), el('dd', undefined, v));
  const e = st.sky?.[String(b.id)];
  if (t) {
    fact('Son gözlem', e?.seen === undefined ? 'kayıt yok' : ago(Math.floor((state.tick - e.seen) / 60)));
    fact('Konum belirsizliği', t.level >= 3 ? 'ölçülmüş yörünge' : `± %${(t.uncertainty / 10).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`);
  }
  if (lv === 2) {
    fact('Yarıçap', `≈ ${roundSig(b.radiusKm, 1).toLocaleString('tr-TR')} km`);
    const p = e?.seen === undefined || b.orbit?.parentId != null ? null : bodyPositions([...state.bodies], timeAt(e.seen)).get(b.id)!;
    if (p) fact('Yıldıza uzaklık', `≈ ${roundSig(Math.hypot(p.x, p.y) / 1e6, e?.since === undefined ? 1 : 2).toLocaleString('tr-TR')} milyon km`);
    if (b.surfaceKind === 'rocky') fact('Görünüm', roughAtmosphere(b));
  }
  if (lv >= 3) {
    fact('Yarıçap', `${b.radiusKm.toLocaleString('tr-TR')} km`);
    if (b.orbit) {
      const far = b.orbit.radiusKm >= 1e6 ? `${roundSig(b.orbit.radiusKm / 1e6, 3).toLocaleString('tr-TR')} milyon km` : `${roundSig(b.orbit.radiusKm, 3).toLocaleString('tr-TR')} km`;
      fact('Yörünge', `${far} · ${roundSig(b.orbit.periodS / 86400, 3).toLocaleString('tr-TR')} gün`);
    }
    const mapped = st.mapped?.[String(b.id)]?.length ?? 0;
    if (lv === 3) fact('Yüz haritası', b.sectors.length ? `${mapped}/${b.sectors.length} karo (kaba)` : 'katı yüzeyi yok');
    const r = t?.read ? remoteReading(b) : null;
    if (r) {
      fact('Sıcaklık', `≈ ${r.tempK} K (${r.tempK - 273} °C)`);
      fact('Atmosfer', r.pressureMbar > 0 ? `≈ ${r.pressureMbar.toLocaleString('tr-TR')} mbar` : 'yok');
      if (r.rock) fact('Yapı', ROCK_LABEL[r.rock]);
      fact('Yüzey', r.ground === 'gas' ? 'gaz' : r.liquid ? `kaya · sıvı: ${(SOLVENT_LABEL as Record<string, string>)[r.liquid] ?? r.liquid}` : 'kaya · sıvı yok');
    }
  }
  if (t) card.appendChild(el('p', 'hint', isSmall(b) ? 'Yapısı ancak sınıf olarak okunur: hangi karoda ne kadar cevher olduğunu yerinde tarama söyler.' : 'Yatak, canlı ve arazi buradan okunamaz: yerinde numune gerekir.')).dataset.role = 'sky-limit';
  if (lv >= 3 && b.kind !== 'star') a.btn('Haritada göster', `${b.name} cismine git`, () => goTo({ to: 'body', bodyId: b.id }), card, 'sky-map');
  if (lv >= 3 && b.kind !== 'star' && st.life && homeColony(state, st)?.bodyId !== b.id) a.btn('Yerleşim ›', `${b.name}: yaşanır mı, sefer hazırla`, () => goTo({ to: 'settle', bodyId: b.id }), card, 'sky-settle');
  if (lv >= 3 && isSmall(b)) a.btn('Maden görevi ›', `${b.name} için maden görevi kur`, () => goTo({ to: 'mine', bodyId: b.id }), card, 'sky-mine');
}

function sitesCard(box: HTMLElement, state: GameState, st: PoliticalState, u: SkyUi, rep: SkyReport, a: Acts): void {
  box.appendChild(el('h4', undefined, 'Gözlemevleri'));
  const scan = rep.plan.scan !== false;
  const track = rep.plan.track !== false;
  const acts = box.appendChild(el('div', 'rs-acts sky-auto'));
  const flip = (k: 'scan' | 'track', on: boolean, label: string, what: string) => {
    const b = a.btn(`${label}: ${on ? 'otomatik' : 'kapalı'}`, `${what} ${on ? 'kapat' : 'aç'}`, () => a.send({ type: 'observe', [k]: !on } as Command), acts, `sky-${k}`);
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('active', on);
  };
  flip('scan', scan, 'Arama', 'Yeni cisim aramayı');
  flip('track', track, 'Takip', 'Bilinen cisimlerin takibini');
  if (!rep.sites.length) {
    const none: SkyHold = TECH.has('C_OBSERVATION') && !st.research?.done.includes('C_OBSERVATION') ? { kind: 'tech', tech: 'C_OBSERVATION' } : { kind: 'none' };
    const p = box.appendChild(el('p', 'sky-hold', holdText(none)));
    p.dataset.role = 'sky-hold';
    p.dataset.kind = none!.kind;
    remedy(box, st, rep, none, a);
  }
  for (const s of rep.sites) {
    const r = box.appendChild(el('div', `rs-line sky-site${s.halt ? ' bad' : ''}`));
    r.dataset.role = 'sky-site';
    r.dataset.halt = s.halt ?? '';
    r.appendChild(icon(s.halt === 'power' ? 'energy' : s.halt === 'crew' ? 'people' : 'focus', 18));
    const d = r.appendChild(el('div'));
    d.appendChild(el('small', undefined, `Karo ${s.sector}${s.sea ? ' · yüzer platform' : ''} · ${s.count} gözlemevi`));
    const now = s.halt ? HALT[s.halt] : s.sky.air && s.sky.sun && s.sky.light === 0 ? (s.tools.includes('radar') || s.tools.includes('infrared') ? 'gündüz: radar ve kızılötesi çalışır' : 'gündüz: gece başlar') : s.sky.light <= 0 ? `${SKY_WEATHER[s.sky.weather]}: gök kapalı` : s.sky.air ? `${s.sky.sun ? 'sönük gündüz' : 'gece'}, ${SKY_WEATHER[s.sky.weather]} · ışığın %${Math.floor(s.sky.light / 10)}'i geçiyor` : 'havasız gök: her saat açık';
    d.appendChild(el('span', undefined, now));
    d.appendChild(el('small', undefined, s.tools.length ? s.tools.map((x) => FIT.get(x)!.name).join(', ') : 'donanımsız: yalnız yakın gezegen ve büyük uydular'));
    if (s.halt) {
      const n = d.appendChild(el('div', 'rs-acts'));
      remedy(n, st, { ...rep, sites: [s] }, { kind: 'halt', halt: s.halt }, a);
    }
  }
  box.appendChild(el('h5', undefined, 'Bilinen cisimler'));
  if (!rep.targets.length) box.appendChild(el('p', 'hint', 'Yıldız ve kendi gövdeniz dışında bir şey bilinmiyor. Ne olduğunu ve kaç cisim olduğunu yalnız gözlem söyler.')).dataset.role = 'sky-empty';
  const list = box.appendChild(el('div', 'sky-list'));
  for (const t of [...rep.targets].sort((x, y) => Number(y.id === rep.plan.target) - Number(x.id === rep.plan.target) || Number(x.read) - Number(y.read) || x.id - y.id)) {
    const b = state.bodies.find((q) => q.id === t.id)!;
    const name = t.level === 1 ? 'Bilinmeyen uydu' : b.name;
    const q = a.btn('', `${name}: ${t.read ? 'uzaktan tanındı' : SKY_LABEL[t.level]}`, () => {
      u.sel = t.id;
      a.rerender();
    }, list, 'sky-pick');
    q.dataset.body = String(t.id);
    q.dataset.key = `sky-${t.id}`;
    q.append(el('b', undefined, `${rep.plan.target === t.id ? '⌖ ' : ''}${name}`), el('small', undefined, t.read ? 'uzaktan tanındı' : `${t.step ? STEP[t.step] : SKY_LABEL[t.level]} %${Math.floor(permille(t) / 10)}`));
    if (!t.read) q.appendChild(meter(permille(t)));
  }
  if (scan && rep.scopes.length) box.appendChild(el('p', 'hint', 'Gökyüzü aranıyor; bulunan cisim burada görünür.')).dataset.role = 'sky-scan-note';
}

/** What decides whether the screen has to be drawn anew within an hour. */
export const skySig = (st: PoliticalState, u: SkyUi | null | undefined): string => (u ? `${u.sel}|${JSON.stringify(st.skyPlan ?? null)}` : '');

export function renderSky(panel: HTMLElement, state: GameState, st: PoliticalState, u: SkyUi, a: Acts): void {
  const bar = panel.appendChild(el('div', 'rs-bar sky-bar'));
  a.btn('‹ Bilim ağacı', 'Bilim ağacına dön', a.tree, bar, 'sky-tree');
  bar.appendChild(el('b', undefined, 'Gökyüzü'));
  if (!st.sky) {
    panel.appendChild(el('p', 'hint', 'Bu dünyada gökyüzü keşfi yok (klasik kip).'));
    return;
  }
  const rep = skyReport(state, st);
  if (u.sel !== null && !state.bodies.some((b) => b.id === u.sel && skyLevel(st, b) > 0)) u.sel = null;
  const main = panel.appendChild(el('div', 'rs-main'));
  renderChart(main, state, st, u, a);
  const side = main.appendChild(el('aside', 'rs-side rs-space'));
  side.dataset.role = 'sky-side';
  side.dataset.key = 'sky-side';
  const box = side.appendChild(el('div', 'rs-scroll'));
  box.dataset.key = `sky-${u.sel ?? 'all'}`;
  const b = u.sel === null ? null : state.bodies.find((x) => x.id === u.sel)!;
  if (b) {
    targetCard(box, state, st, b, rep, a);
    const x = a.btn('', 'Cisim kartını kapat, gözlemevlerine dön', () => {
      u.sel = null;
      a.rerender();
    }, side, 'rp-side-close');
    x.append(icon('close', 16));
  } else sitesCard(box, state, st, u, rep, a);
}
