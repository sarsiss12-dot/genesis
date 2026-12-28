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
import { billOf, fillOf, flightIssue, FIRST_PROBE, propellantOf, shopName, padIssue, PROBE_COST, PROBE_WORK, SCRAP_PERMILLE, spaceIssue, spaceSites, type ReadyCraft, type SpaceCommand, type SpaceSite, type YardOrder } from '../sim/yard';
import { spaceStats, spaceTemplates } from '../sim/spaceDesign';
import { TEMPLATE_LABEL } from '../sim/design';
import { allDesigns, latest, lookOf, newBook, spaceDesigns, styleOf } from '../sim/vehicles';
import type { Blueprint, Body, BuildingType, Colony, GameState, Id, Material, MaterialMap, PoliticalState, VehicleLook, VehicleStyle } from '../sim/types';
import { spaceText } from './designText';
import { costRow, goTo, matLink, techLink, techLinks } from './materialLink';
import { craftName, energyLine, lifeLine, probeStatus, resultText, workLine } from './orbitPanel';
import { orderEta } from './tilePanel';

export interface SpaceUi {
  /** Facility chosen by the player (null: the readiest one). */
  site: number | null;
  /** Craft that asks where to be brought. */
  moving: Id | null;
  /** Design to build (null: the first probe), and the craft being loaded. */
  bp: Id | null;
  loading: Id | null;
  msg: string | null;
}
export const newSpaceUi = (): SpaceUi => ({ site: null, moving: null, bp: null, loading: null, msg: null });

export interface SpaceCtx {
  state: GameState;
  viewer: Id;
  ui: SpaceUi;
  submit: (env: Envelope) => void;
  rerender: () => void;
  focus: (unitId: Id) => void;
  /** Opens the design tab on a ready spacecraft or a saved one. */
  design: (from: string | Id) => void;
  preview: (p: HTMLElement, look: VehicleLook) => void;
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
  const chosen = ui.bp === null ? null : (latest(st.vehicles ?? newBook('mechanical'), ui.bp) ?? null);
  design(root, c, st, body, col, chosen, send);
  const plan: Plan = chosen ? { bp: chosen.id, name: chosen.name, style: chosen.style } : { name: FIRST_PROBE, style: 'mechanical' };
  const sites = spaceSites(st, body, col, chosen ? spaceStats(chosen).cost : PROBE_COST, plan.style);
  const site = sites.find((s) => s.sector === ui.site) ?? sites[0];
  facility(root, c, st, body, col, sites, site, known, plan, send);
  works(root, state, st, body, col, site, known, plan, send);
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
      el(row, 'b', '', craftName(u));
      el(row, 'span', '', `${at.name} · ${probeStatus(u, at)} · ${workLine(u)}`);
      el(row, 'small', 'hint', energyLine(u, state));
      const alive = lifeLine(u);
      if (alive) el(row, 'small', 'hint', alive);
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

interface Plan {
  bp?: Id;
  name: string;
  style: VehicleStyle;
}
/** The first probe, the saved spacecraft, and the ready ones that can be taken over as they are. */
function design(root: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, col: Colony, chosen: Blueprint | null, send: (c: Command) => void): void {
  const { state, ui } = c;
  const s = step(root, 2, 'Tasarım', true, 'space-design');
  const row = el(s, 'div', 'lp-row sp-designs');
  const pick = (id: Id | null, name: string) => {
    const b = button(row, name, `${name} tasarımını seç`, () => {
      ui.bp = id;
      ui.site = null;
      c.rerender();
    }, 'space-pick-design');
    b.dataset.bp = String(id ?? 0);
    b.classList.toggle('active', (chosen?.id ?? null) === id);
    b.setAttribute('aria-pressed', String((chosen?.id ?? null) === id));
  };
  pick(null, FIRST_PROBE);
  const mine = spaceDesigns(st.vehicles);
  for (const b of mine) pick(b.id, `${b.name} r${b.rev}`);
  const more = el(s, 'details', 'sp-templates', '', 'space-templates');
  more.open = ui.bp === null && !!st.life?.colonies.some((x) => x.yard?.ready.length || x.yard?.orders.length) && !mine.length;
  el(more, 'summary', '', 'Hazır uzay araçları ve kendi tasarımın');
  const style = styleOf(st);
  for (const t of spaceTemplates(state, st, body, style)) {
    const r = el(more, 'div', 'lp-row', '', 'space-template');
    r.dataset.tpl = t.id;
    const label = TEMPLATE_LABEL[t.id];
    el(r, 'b', '', label);
    el(r, 'small', 'hint', t.why);
    const taken = new Set(allDesigns(st.vehicles).map((b) => b.name.toLowerCase()));
    let name = label;
    for (let k = 2; taken.has(name.toLowerCase()); k++) name = `${label} ${k}`;
    const why = t.issues[0] ?? null;
    button(r, 'Bunu kullan', `${label}: hazır tasarımı kaydet ve seç`, () => {
      const id = state.states.find((x) => x.id === st.id)!.vehicles?.nextId ?? 1;
      send({ type: 'vehicle', op: 'design', name, cls: 'space', role: 'scout', parts: { ...t.parts }, tpl: t.id, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) });
      if (!ui.msg) ui.bp = id;
      c.rerender();
    }, 'space-use-template', why);
    button(r, 'Düzenle', `${label} şablonunu tasarım ekranında aç`, () => c.design(t.id), 'space-edit-template');
    if (why) techLinks(el(r, 'small', 'vp-warn'), why);
  }
  if (chosen) {
    c.preview(s, lookOf(chosen, undefined, undefined));
    const q = spaceText(state, chosen, body);
    if (q.fit) el(s, 'p', q.ok ? 'hint' : 'vp-warn', q.fit, 'space-fit');
    el(s, 'p', 'hint', q.line, 'space-figures');
    const more = el(s, 'details', 'sp-templates');
    el(more, 'summary', '', 'Ayrıntı');
    el(more, 'p', 'hint', q.more);
    const x = spaceStats(chosen);
    costRow(s, 'Malzeme', x.cost, col.stock, 'space-cost', ` · ${x.work} işçi-saat`);
    if (x.burns) costRow(s, 'İtici (rampada dolar)', { [x.burns]: Math.floor(x.tankKg / 1000) }, col.stock, 'space-fuel');
    button(s, 'Tasarımı düzenle', `${chosen.name} için yeni revizyon`, () => c.design(chosen.id), 'space-edit');
    return;
  }
  el(s, 'b', '', FIRST_PROBE);
  el(s, 'p', 'hint', 'Mürettebatsız, 6 t gövde + 67 t paketlenmiş itici. Kendi başına park yörüngesine çıkar; 8 kWh bataryası yaklaşık 3 ay yeter.');
  costRow(s, 'Malzeme', PROBE_COST, col.stock, 'space-cost', ` · ${PROBE_WORK} işçi-saat`);
}

const chips = (p: HTMLElement, s: SpaceSite, style: VehicleStyle): void => {
  el(p, 'span', s.shop ? 'sp-ok' : 'sp-no', `${s.shop ? '✓' : '✗'} ${shopName(style)}`);
  el(p, 'span', s.pad ? 'sp-ok' : 'sp-no', s.pad ? `✓ ${s.floating ? 'yüzer rampa' : 'rampa'}` : '✗ rampa');
};
/** The first own sector an ordinary building order would be taken for; one with a workshop first. */
function placeFor(state: GameState, st: PoliticalState, body: Body, building: BuildingType, near: number | undefined): number | null {
  const own = body.sectors.filter((q) => q.owner === st.id).map((q) => q.index);
  const rank = (i: number) => (i === near ? 0 : body.sectors[i]!.buildings.workshop ? 1 : 2);
  own.sort((a, b) => rank(a) - rank(b) || a - b);
  return own.slice(0, 24).find((i) => validateCommand(state, { issuer: st.id, cmd: { type: 'build', bodyId: body.id, sector: i, building } }).ok) ?? null;
}
const NEED: Partial<Record<BuildingType, string>> = { launchpad: 'Rampa', workshop: 'Atölye', biolab: 'Biyolaboratuvar' };
function buildRow(p: HTMLElement, state: GameState, st: PoliticalState, body: Body, col: Colony, building: 'launchpad' | 'workshop' | 'biolab', near: number | undefined, send: (c: Command) => void): void {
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

function facility(root: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, col: Colony, sites: SpaceSite[], site: SpaceSite | undefined, known: boolean, plan: Plan, send: (c: Command) => void): void {
  const shop = plan.style === 'biological' ? 'biolab' : 'workshop';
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
    chips(row, x, plan.style);
    if (x.shop && known) el(row, 'small', 'hint', x.missing.length ? `${x.missing.length} kalem getirilecek` : 'malzeme yerinde');
    if (x.shop && x.shopIssue && known) el(row, 'small', 'vp-warn', x.shopIssue);
    button(row, 'Haritada', `Sektör ${x.sector} karosuna git`, () => goTo({ to: 'tile', sector: x.sector, layer: 'surface' }), 'space-to-tile');
  }
  if (!sites.length) el(s, 'p', 'vp-warn', `${NEED[shop]} veya rampası olan bir sektörünüz yok.`);
  if (!sites.some((x) => x.shop)) buildRow(s, c.state, st, body, col, shop, undefined, send);
  if (!known) el(s, 'p', 'hint', 'Rampa, fırlatma araştırmasından sonra kurulur.');
  else if (!sites.some((x) => x.pad)) buildRow(s, c.state, st, body, col, 'launchpad', site?.sector, send);
}

function works(root: HTMLElement, state: GameState, st: PoliticalState, body: Body, col: Colony, site: SpaceSite | undefined, known: boolean, plan: Plan, send: (c: Command) => void): void {
  const list = col.yard?.orders ?? [];
  const s = step(root, 4, 'Üretim', !!col.yard?.ready.length || state.units.some((u) => u.owner === st.id && u.spaceflight), 'space-works');
  const cmd: SpaceCommand = { type: 'space', op: 'build', bodyId: body.id, sector: site?.sector ?? 0, ...(plan.bp !== undefined ? { bp: plan.bp } : {}) };
  const why = !known ? 'önce Basit fırlatma araştırması' : site ? spaceIssue(state, st.id, cmd) : 'uygun tesis yok';
  const row = el(s, 'div', 'lp-row');
  button(row, site ? `Üret (s${site.sector})` : 'Üret', `${plan.name} için montaj emri ver`, () => send(cmd), 'space-build', why);
  if (why) el(row, 'small', 'vp-warn', why, 'space-build-why');
  for (const o of list) order(s, body, col, o, send);
}
const short = (m: Material, t: number): string => `${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} ${t} t`;
function order(s: HTMLElement, body: Body, col: Colony, o: YardOrder, send: (c: Command) => void): void {
  const row = el(s, 'div', 'lp-row sp-craft', '', 'space-order');
  el(row, 'b', '', `${o.craft ? `${o.craft.name} r${o.craft.rev}` : FIRST_PROBE}${o.refit ? ' · yenileme' : ''} · s${o.sector}`);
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
  (Object.entries(billOf(o)) as [Material, number][]).map(([m, t]) => [m, t - col.stores.reduce((a, q) => a + (q.sector === o.sector ? (q.stock[m] ?? 0) : 0), 0)] as [Material, number]).filter(([, t]) => t > 0);

const CHECKED = new Map<string, string | null>();
/** The ascent check flies the whole way up: asked once per craft, place and hour. */
function launchWhy(state: GameState, st: PoliticalState, body: Body, r: ReadyCraft): string | null {
  const pad = padIssue(st, body, body.sectors[r.sector]);
  if (pad || r.launch || r.move) return pad;
  const key = `${r.id}|${r.sector}|${Math.floor(state.tick / 60)}|${r.fuelKg}|${r.fill ?? ''}|${JSON.stringify(r.want ?? '')}`;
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
  el(row, 'b', '', `${r.craft ? `${r.craft.name} r${r.craft.rev}` : FIRST_PROBE} #${r.id}`);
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
  if (r.craft && r.kit) loadBox(row, c, st, r, at, send);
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
  button(row, 'Sök', `Aracı sök: malzemesinin %${SCRAP_PERMILLE / 10} kadarı ve iticinin tamamı bu sektöre döner`, () => send({ ...at, op: 'scrap' }), 'space-scrap');
}

/** What goes aboard: propellant (full by itself) and the hold; and the rebuild to a later revision or another design. */
function loadBox(row: HTMLElement, c: SpaceCtx, st: PoliticalState, r: ReadyCraft, at: { type: 'space'; bodyId: Id; craft: Id }, send: (c: Command) => void): void {
  const { ui } = c;
  const s = spaceStats(r.craft!.look, r.craft!.look.q);
  const cargo = Object.entries(r.craft!.cargo) as [Material, number][];
  const fuel = propellantOf(r);
  el(row, 'small', 'hint', `${MATERIAL_LABEL[fuel]} ${Math.floor(r.fuelKg / 1000)}/${fillOf(r)} t${s.cargoKg ? ` · yük ${cargo.length ? cargo.map(([m, t]) => short(m, t)).join(', ') : 'boş'} (en çok ${s.cargoKg / 1000} t)` : ''}`, 'space-load-line');
  const newer = st.vehicles && latest(st.vehicles, r.craft!.bp);
  if (newer && newer.rev > r.craft!.rev) button(row, `r${newer.rev} yap`, `Aracı r${newer.rev} revizyonuna yenile: yalnız değişen modüller ödenir`, () => send({ ...at, op: 'refit', bp: newer.id }), 'space-refit');
  if (ui.loading !== r.id) {
    button(row, 'Yükle…', 'İtici ve yük miktarını belirle', () => {
      ui.loading = r.id;
      c.rerender();
    }, 'space-load');
    return;
  }
  const f = el(row, 'div', 'lp-row sp-load');
  const num = (label: string, role: string, v: number, max: number) => {
    const i = el(el(f, 'label', '', label), 'input', '', '', role);
    i.type = 'number';
    i.min = '0';
    i.max = String(max);
    i.value = String(v);
    return i;
  };
  const tank = Math.floor(r.kit!.tankKg / 1000);
  const ft = num(`${MATERIAL_LABEL[fuel]} (t)`, 'space-load-fuel', fillOf(r), tank);
  let mat: HTMLSelectElement | null = null;
  let mt: HTMLInputElement | null = null;
  if (s.cargoKg) {
    mat = el(el(f, 'label', '', 'Yük'), 'select', '', '', 'space-load-mat');
    const col = st.life!.colonies.find((x) => x.bodyId === at.bodyId)!;
    const first = Object.entries(r.want ?? r.craft!.cargo)[0] as [Material, number] | undefined;
    for (const m of (Object.keys(col.stock) as Material[]).filter((x) => (col.stock[x] ?? 0) >= 1 || x === first?.[0]).sort((a, b) => MATERIAL_LABEL[a].localeCompare(MATERIAL_LABEL[b], 'tr'))) {
      const o = el(mat, 'option', '', MATERIAL_LABEL[m]);
      o.value = m;
      o.selected = m === first?.[0];
    }
    mt = num('t', 'space-load-t', first?.[1] ?? 0, s.cargoKg / 1000);
  }
  button(f, 'Uygula', 'Yüklemeyi başlat: malzeme bu sektördeki depodan fiziksel olarak alınır', () => {
    ui.loading = null;
    const load: MaterialMap = mat && mt && mt.valueAsNumber > 0 ? { [mat.value]: Math.floor(mt.valueAsNumber) } : {};
    send({ ...at, op: 'load', fuelT: Math.floor(ft.valueAsNumber || 0), cargo: load });
  }, 'space-load-go');
}
