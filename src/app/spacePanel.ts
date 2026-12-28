/**
 * UZAY-ARAÇ-1: the whole way of a spacecraft on one screen, in the order it is really gone: research, design, facility,
 * assembly, ready craft, launch order, flight. Every step says what is missing and leads there. The research card, the
 * tile card, the vehicle and unit lists all open this one screen. Only ordinary commands leave it.
 */
import { validateCommand, type Command, type Envelope } from '../sim/commands';
import { isOcean } from '../sim/coords';
import { buildPreview, MATERIAL_LABEL } from '../sim/economy';
import { colonyFlows } from '../sim/life';
import { findBody } from '../sim/orbit';
import { TECH } from '../sim/research';
import { hasTech } from '../sim/researchState';
import { flightIssue, FIRST_PROBE, padIssue, PROBE_COST, PROBE_WORK, SCRAP_PERMILLE, spaceIssue, spaceSites, type ReadyCraft, type SpaceCommand, type SpaceSite, type YardOrder } from '../sim/yard';
import type { Body, BuildingType, Colony, GameState, Id, Material, PoliticalState } from '../sim/types';
import { costRow, goTo, matLink, techLink } from './materialLink';
import { energyLine, probeStatus, resultText, workLine } from './orbitPanel';
import { orderEta } from './tilePanel';

export interface SpaceUi {
  /** Facility chosen by the player (null: the readiest one). */
  site: number | null;
  /** Craft that asks where to be brought. */
  moving: Id | null;
  msg: string | null;
}
export const newSpaceUi = (): SpaceUi => ({ site: null, moving: null, msg: null });

export interface SpaceCtx {
  state: GameState;
  viewer: Id;
  ui: SpaceUi;
  submit: (env: Envelope) => void;
  rerender: () => void;
  focus: (unitId: Id) => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(p: HTMLElement, tag: K, cls = '', text = '', role = ''): HTMLElementTagNameMap[K] => {
  const e = p.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
};
const button = (p: HTMLElement, text: string, aria: string, fn: () => void, role: string, why: string | null = null): HTMLButtonElement => {
  const b = el(p, 'button', '', text, role);
  b.setAttribute('aria-label', why ? `${aria}: ${why}` : aria);
  b.title = why ?? aria;
  b.disabled = !!why;
  b.onclick = fn;
  return b;
};
const hours = (h: number): string => (h < 48 ? `~${Math.max(1, Math.ceil(h))} sa` : `~${Math.round(h / 24)} gün`);

function step(p: HTMLElement, n: number, title: string, done: boolean, role: string): HTMLElement {
  const s = el(p, 'section', `sp-step${done ? ' done' : ''}`, '', role);
  el(s, 'h4', '', `${done ? '✓' : n} · ${title}`);
  return s;
}

export function renderSpace(panel: HTMLElement, c: SpaceCtx): void {
  const { state, viewer, ui } = c;
  const st = state.states.find((x) => x.id === viewer)!;
  const root = el(panel, 'div', 'sp-flow', '', 'space-flow');
  const col = st.life?.colonies.find((x) => x.yard) ?? st.life?.colonies[0];
  const body = col && findBody(state, col.bodyId);
  if (!col || !body) return void el(root, 'p', 'hint', 'Uzay aracı için bir koloni gerekir.');
  const send = (cmd: Command): void => {
    const v = validateCommand(state, { issuer: viewer, cmd });
    ui.msg = v.ok ? null : v.reason;
    if (v.ok) c.submit({ issuer: viewer, cmd });
    c.rerender();
  };
  if (ui.msg) el(root, 'p', 'hint vp-msg', `Reddedildi: ${ui.msg}`, 'space-msg');
  const known = hasTech(st, 'C_LAUNCH');
  const flights = state.units.filter((u) => u.owner === viewer && u.spaceflight);
  research(root, st, known);
  design(root, col);
  const sites = spaceSites(st, body, col);
  const site = sites.find((s) => s.sector === ui.site) ?? sites[0];
  facility(root, c, st, body, col, sites, site, known, send);
  works(root, state, st, body, col, site, known, send);
  if (col.yard?.ready.length) {
    const s = step(root, 5, `Hazır araçlar (${col.yard.ready.length})`, false, 'space-ready');
    for (const r of col.yard.ready) ready(s, c, st, body, col, r, send);
  }
  if (flights.length) {
    const s = step(root, 6, `Uçuşta (${flights.filter((u) => !u.spaceflight!.impact).length})`, false, 'space-flights');
    for (const u of flights.slice(0, 40)) {
      const at = findBody(state, u.bodyId);
      if (!at) continue;
      const row = el(s, 'div', 'lp-row sp-craft', '', 'space-flight');
      el(row, 'b', '', `Sonda #${u.id}`);
      el(row, 'span', '', `${at.name} · ${probeStatus(u, at)} · ${workLine(u)}`);
      el(row, 'small', 'hint', energyLine(u));
      if (u.spaceflight!.result) el(row, 'small', 'hint', resultText(u.spaceflight!.result));
      button(row, 'Uçuş kartı ›', `Sonda ${u.id}: konum, yakıt, enerji ve manevra`, () => c.focus(u.id), 'space-open');
    }
  }
}

function research(root: HTMLElement, st: PoliticalState, known: boolean): void {
  const s = step(root, 1, 'Araştırma', known, 'space-research');
  const row = el(s, 'div', 'lp-row');
  if (known) el(row, 'span', '', `${TECH.get('C_LAUNCH')!.name} biliniyor.`);
  else {
    el(row, 'span', 'vp-warn', 'Sonda kilitli: önce fırlatma araştırması gerekir.');
    techLink(row, 'C_LAUNCH', 'Araştırmaya git ›').dataset.role = 'space-to-research';
  }
  if (known && !hasTech(st, 'C_ORBIT')) {
    el(row, 'small', 'hint', 'Yörüngede manevra ayrı bir araştırmadır:');
    techLink(row, 'C_ORBIT');
  }
}

function design(root: HTMLElement, col: Colony): void {
  const s = step(root, 2, 'Tasarım', true, 'space-design');
  el(s, 'b', '', FIRST_PROBE);
  el(s, 'p', 'hint', 'Mürettebatsız, 6 t gövde + 67 t paketlenmiş itici. Kendi başına park yörüngesine çıkar; 8 kWh bataryası yaklaşık 3 ay yeter.');
  costRow(s, 'Malzeme', PROBE_COST, col.stock, 'space-cost', ` · ${PROBE_WORK} işçi-saat`);
}

const chips = (p: HTMLElement, s: SpaceSite): void => {
  el(p, 'span', s.shop ? 'sp-ok' : 'sp-no', s.shop ? '✓ atölye' : '✗ atölye');
  el(p, 'span', s.pad ? 'sp-ok' : 'sp-no', s.pad ? `✓ ${s.floating ? 'yüzer rampa' : 'rampa'}` : '✗ rampa');
};
/** The first own sector an ordinary building order would be taken for; one with a workshop first. */
function placeFor(state: GameState, st: PoliticalState, body: Body, building: BuildingType, near: number | undefined): number | null {
  const own = body.sectors.filter((q) => q.owner === st.id).map((q) => q.index);
  const rank = (i: number) => (i === near ? 0 : body.sectors[i]!.buildings.workshop ? 1 : 2);
  own.sort((a, b) => rank(a) - rank(b) || a - b);
  return own.slice(0, 24).find((i) => validateCommand(state, { issuer: st.id, cmd: { type: 'build', bodyId: body.id, sector: i, building } }).ok) ?? null;
}
const NEED: Partial<Record<BuildingType, string>> = { launchpad: 'Rampa', workshop: 'Atölye' };
function buildRow(p: HTMLElement, state: GameState, st: PoliticalState, body: Body, col: Colony, building: 'launchpad' | 'workshop', near: number | undefined, send: (c: Command) => void): void {
  const row = el(p, 'div', 'lp-row', '', `space-build-${building}`);
  const under = col.orders.find((o) => o.building === building && o.kind === 'build');
  if (under) {
    const f = colonyFlows(state, st, col);
    el(row, 'span', '', `${NEED[building]} kuruluyor (s${under.sector}): ${orderEta(under, state.tick, f.efficiency)}`);
    button(row, 'Yapı kuyruğu ›', 'Yapı kuyruğunu aç', () => goTo({ to: 'panel', panel: 'queue' }), 'space-to-queue');
    return;
  }
  const at = placeFor(state, st, body, building, near);
  const ask = at ?? near ?? body.sectors.find((q) => q.owner === st.id)!.index;
  const pre = buildPreview(state, st.id, body.id, ask, building);
  const why = at === null ? (pre.reason ?? 'uygun karo yok') : null;
  button(row, `${NEED[building]} kur (s${ask})`, `${NEED[building]} için sıradan yapı emri ver`, () => send({ type: 'build', bodyId: body.id, sector: ask, building }), `space-build-${building}-go`, why);
  if (why) el(row, 'small', 'vp-warn', why);
  else el(row, 'small', 'hint', isOcean(body, body.sectors[ask]!) ? 'sıvı üstünde yüzer olarak kurulur' : '');
  costRow(p, 'Yapı', pre.cost, col.stock, '', pre.hours !== null ? ` · ${hours(pre.hours)}` : '');
}

function facility(root: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, col: Colony, sites: SpaceSite[], site: SpaceSite | undefined, known: boolean, send: (c: Command) => void): void {
  const good = !!site && !site.shopIssue;
  const s = step(root, 3, 'Tesis', good && sites.some((x) => x.pad), 'space-facility');
  for (const x of sites.slice(0, 8)) {
    const row = el(s, 'div', `lp-row sp-site${x === site ? ' active' : ''}`, '', 'space-site');
    row.dataset.sector = String(x.sector);
    const pick = button(row, `s${x.sector}`, `Sektör ${x.sector} tesisini seç`, () => {
      c.ui.site = x.sector;
      c.rerender();
    }, 'space-pick');
    pick.classList.toggle('active', x === site);
    pick.setAttribute('aria-pressed', String(x === site));
    chips(row, x);
    if (x.shop && known) el(row, 'small', 'hint', x.missing.length ? `${x.missing.length} kalem getirilecek` : 'malzeme yerinde');
    if (x.shop && x.shopIssue && known) el(row, 'small', 'vp-warn', x.shopIssue);
    button(row, 'Haritada', `Sektör ${x.sector} karosuna git`, () => goTo({ to: 'tile', sector: x.sector, layer: 'surface' }), 'space-to-tile');
  }
  if (!sites.length) el(s, 'p', 'vp-warn', 'Atölyesi veya rampası olan bir sektörünüz yok.');
  if (!sites.some((x) => x.shop)) buildRow(s, c.state, st, body, col, 'workshop', undefined, send);
  if (!known) el(s, 'p', 'hint', 'Rampa, fırlatma araştırmasından sonra kurulur.');
  else if (!sites.some((x) => x.pad)) buildRow(s, c.state, st, body, col, 'launchpad', site?.sector, send);
}

function works(root: HTMLElement, state: GameState, st: PoliticalState, body: Body, col: Colony, site: SpaceSite | undefined, known: boolean, send: (c: Command) => void): void {
  const list = col.yard?.orders ?? [];
  const s = step(root, 4, 'Üretim', !!col.yard?.ready.length || state.units.some((u) => u.owner === st.id && u.spaceflight), 'space-works');
  const cmd: SpaceCommand = { type: 'space', op: 'build', bodyId: body.id, sector: site?.sector ?? 0 };
  const why = !known ? 'önce Basit fırlatma araştırması' : site ? spaceIssue(state, st.id, cmd) : 'uygun tesis yok';
  const row = el(s, 'div', 'lp-row');
  button(row, site ? `Üret (s${site.sector})` : 'Üret', `${FIRST_PROBE} için montaj emri ver`, () => send(cmd), 'space-build', why);
  if (why) el(row, 'small', 'vp-warn', why, 'space-build-why');
  for (const o of list) order(s, body, col, o, send);
}
const short = (m: Material, t: number): string => `${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} ${t} t`;
function order(s: HTMLElement, body: Body, col: Colony, o: YardOrder, send: (c: Command) => void): void {
  const row = el(s, 'div', 'lp-row sp-craft', '', 'space-order');
  el(row, 'b', '', `${FIRST_PROBE} · s${o.sector}`);
  const bar = el(row, 'progress');
  bar.max = o.need;
  bar.value = o.work;
  el(row, 'span', '', `Montaj %${Math.floor((100 * o.work) / o.need)}${o.rate ? ` · ${hours((o.need - o.work) / o.rate)}` : ''}`);
  if (o.wait) {
    el(row, 'small', 'vp-warn', `Bekliyor: ${o.wait}`, 'space-wait');
    if (o.wait.startsWith('malzeme')) for (const [m, t] of missingOf(col, o)) matLink(row, m, short(m, t), true);
    if (/işçi/.test(o.wait)) button(row, 'İşgücü ›', 'İşgücü dağılımını aç', () => goTo({ to: 'panel', panel: 'work' }), 'space-to-work');
    if (/enerji/.test(o.wait)) button(row, 'Enerji ›', 'Enerji ağını aç', () => goTo({ to: 'panel', panel: 'grid' }), 'space-to-grid');
  }
  button(row, 'İptal', 'Montajı iptal et: malzeme henüz stoktan alınmadı', () => send({ type: 'space', op: 'cancel', bodyId: body.id, order: o.id }), 'space-cancel');
}
const missingOf = (col: Colony, o: YardOrder): [Material, number][] =>
  (Object.entries(PROBE_COST) as [Material, number][]).map(([m, t]) => [m, t - col.stores.reduce((a, q) => a + (q.sector === o.sector ? (q.stock[m] ?? 0) : 0), 0)] as [Material, number]).filter(([, t]) => t > 0);

const CHECKED = new Map<string, string | null>();
/** The ascent check flies the whole way up: asked once per craft, place and hour. */
function launchWhy(state: GameState, st: PoliticalState, body: Body, r: ReadyCraft): string | null {
  const pad = padIssue(st, body, body.sectors[r.sector]);
  if (pad || r.launch || r.move) return pad;
  const key = `${r.id}|${r.sector}|${Math.floor(state.tick / 60)}|${r.fuelKg}`;
  if (!CHECKED.has(key)) {
    if (CHECKED.size > 60) CHECKED.clear();
    CHECKED.set(key, flightIssue(state, body, r));
  }
  return CHECKED.get(key)!;
}
function ready(s: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, col: Colony, r: ReadyCraft, send: (c: Command) => void): void {
  const { state, ui } = c;
  const row = el(s, 'div', 'lp-row sp-craft', '', 'space-craft');
  const at = { type: 'space' as const, bodyId: body.id, craft: r.id };
  el(row, 'b', '', `${FIRST_PROBE} #${r.id}`);
  if (r.move) {
    el(row, 'span', '', `s${r.move.to} sektörüne taşınıyor: ${hours((r.move.at - state.tick) / 60)}`);
    return;
  }
  el(row, 'span', '', r.launch ? `s${r.sector} · kalkış emri verildi` : `s${r.sector} · hazır, bekliyor (sırayı tutmaz)`);
  if (r.wait) el(row, 'small', 'vp-warn', r.wait, 'space-wait');
  if (r.launch) {
    button(row, 'Kalkışı durdur', 'Kalkış emrini geri al: araç rampada kalır', () => send({ ...at, op: 'hold' }), 'space-hold');
    return;
  }
  const why = launchWhy(state, st, body, r);
  button(row, 'Fırlat', 'Park yörüngesine kalkış emri ver', () => send({ ...at, op: 'launch' }), 'space-launch', why);
  if (why) el(row, 'small', 'vp-warn', why, 'space-launch-why');
  const others = body.sectors.filter((q) => q.owner === st.id && q.index !== r.sector);
  const pads = others.filter((q) => q.buildings.launchpad);
  if (ui.moving === r.id) {
    const pick = el(el(row, 'label', '', 'Nereye: '), 'select', '', '', 'space-move-to');
    for (const q of [...pads, ...others.filter((x) => !pads.includes(x))]) {
      const o = el(pick, 'option', '', `s${q.index}${q.buildings.launchpad ? ' (rampa)' : ''}`);
      o.value = String(q.index);
    }
    button(row, 'Taşı', 'Aracı seçilen sektöre taşı', () => {
      ui.moving = null;
      send({ ...at, op: 'move', sector: Number(pick.value) });
    }, 'space-move-go');
  } else button(row, 'Taşı…', 'Aracı başka bir sektöre taşı', () => {
    ui.moving = r.id;
    c.rerender();
  }, 'space-move', others.length ? null : 'başka sektörünüz yok');
  button(row, 'Sök', `Aracı sök: gövdenin %${SCRAP_PERMILLE / 10} kadarı ve iticinin tamamı bu sektöre döner`, () => send({ ...at, op: 'scrap' }), 'space-scrap');
}
