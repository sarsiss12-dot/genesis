/**
 * F5.0-05 research strategy panel (DOM only; every action is the 'research'
 * command). Pools with their rates, priority profile, the suggestion, active
 * projects (progress, ETA, pause/cancel), the queue and the three trees with
 * text status chips (colour never carries the meaning alone). One tap on a
 * technology shows its details and actions.
 */
import { scienceRate } from '../sim/economy';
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
  return rs ? `${Math.floor(state.tick / 60)}|${ui.tree}|${ui.open}|${ui.filter}|${rs.done.length}|${rs.focus}|${rs.projects.map((p) => `${p.tech}${p.paused ? 'p' : ''}`).join(',')}|${rs.queue.join(',')}` : 'none';
}

export function renderResearch(panel: HTMLElement, state: GameState, viewer: Id, ui: ResearchUi, submit: (env: Envelope) => void, rerender: () => void): void {
  const st = state.states.find((x) => x.id === viewer)!;
  const rs = st.research;
  const btn = (label: string, aria: string, fn: () => void, parent: HTMLElement) => {
    const b = el('button', undefined, label);
    b.setAttribute('aria-label', aria);
    b.title = aria;
    b.addEventListener('click', fn);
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
  sel.addEventListener('change', () => submit({ issuer: viewer, cmd: { type: 'research', op: 'focus', focus: sel.value as (typeof FOCI)[number] } }));
  const sug = suggestResearch(rs, rs.focus, rate);
  if (sug) {
    const row = panel.appendChild(el('div', 'lp-row rp-sug'));
    row.dataset.role = 'suggestion';
    const eta = etaHours(rs, sug.id, rate);
    row.appendChild(el('span', undefined, `Önerilen: ${sug.name} (${costText(sug.cost)}${eta !== null ? `, ≈ ${eta} sa` : ''})`));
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
  const list = panel.appendChild(el('div', 'ep-pane rp-list'));
  list.dataset.role = 'tree';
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
    if (ui.open === t.id) techDetail(row, t, s, rs, rate, cmd, btn);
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
