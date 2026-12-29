/**
 * UZAY-ARAÇ-1: the whole way of a spacecraft on one screen, in the order it is really gone: research, design, facility,
 * assembly, ready craft, launch order, flight. Every step says what is missing and leads there. The research card, the
 * tile card, the vehicle and unit lists all open this one screen. Only ordinary commands leave it.
 */
import { tripLink, tripOf } from './errandPanel';
import { newSettleUi, renderSettle, settleHint, type SettleUi } from './settlePanel';
import { validateCommand, type Command, type Envelope } from '../sim/commands';
import { isOcean } from '../sim/coords';
import { buildPreview, MATERIAL_LABEL } from '../sim/economy';
import { colonyFlows, homeColony } from '../sim/life';
import { findBody } from '../sim/orbit';
import { TECH } from '../sim/research';
import { hasTech } from '../sim/researchState';
import { asBuilt, billOf, fillOf, FIRST_PROBE, launchOptions, type LaunchOption, propellantOf, shopName, padIssue, PROBE_COST, PROBE_WORK, SCRAP_PERMILLE, spaceIssue, spaceSites, type ReadyCraft, type SpaceCommand, type SpaceSite, type YardOrder } from '../sim/yard';
import { LAUNCHER } from '../sim/launchers';
import { FIT, fitKnown } from '../sim/fits';
import { planFit } from '../sim/fitOrders';
import { fitPicture } from './fitCard';
import { spaceStats, spaceTemplates } from '../sim/spaceDesign';
import { best, lacksFor, nearTargets, offers, type Ability, type Job, type Leg, type Offer } from '../sim/missionFit';
import { TEMPLATE_LABEL } from '../sim/design';
import { allDesigns, latest, lookOf, newBook, spaceDesigns, styleOf } from '../sim/vehicles';
import type { Blueprint, Body, BuildingType, Colony, GameState, Id, Material, MaterialMap, PoliticalState, VehicleLook, VehicleStyle } from '../sim/types';
import { spaceText } from './designText';
import { costRow, goTo, matLink, techLink, techLinks } from './materialLink';
import { craftName, energyLine, lifeLine, probeStatus, resultText, workLine } from './orbitPanel';
import { orderEta } from './tilePanel';
import { newMineUi, renderMines, type MineUi } from './minePanel';

export interface SpaceUi {
  /** Facility chosen by the player (null: the readiest one). */
  site: number | null;
  /** Craft that asks where to be brought. */
  moving: Id | null;
  /** Design to build (null: the first probe), and the craft being loaded. */
  bp: Id | null;
  loading: Id | null;
  /** The comparison of the launch methods is unfolded. */
  ways: boolean;
  msg: string | null;
  /** What the ready craft are tried for, and how they did (worked out on request, once a day of game time). */
  target: Id | null;
  job: Job;
  cargoT: number;
  tried: { key: string; list: Offer[] } | null;
  /** The list of ready craft as the player left it (null: as it suits the state of the works). */
  more: boolean | null;
  mine: MineUi;
  settle: SettleUi;
}
export const newSpaceUi = (): SpaceUi => ({ site: null, moving: null, bp: null, loading: null, ways: false, msg: null, target: null, job: 'orbit', cargoT: 0, tried: null, more: null, mine: newMineUi(), settle: newSettleUi() });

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
  const col = homeColony(state, st);
  const body = col && findBody(state, col.bodyId);
  if (!col || !body) return void el(root, 'p', 'hint', 'Uzay aracı için bir koloni gerekir.');
  const send = (cmd: Command): void => {
    const v = validateCommand(state, { issuer: viewer, cmd });
    ui.msg = v.ok ? null : v.reason;
    if (v.ok) c.submit({ issuer: viewer, cmd });
    c.rerender();
  };
  if (ui.mine.open) return renderMines(root, c, st, body, col);
  if (ui.settle.open) return renderSettle(root, c, st, body, col);
  if (ui.msg) el(root, 'p', 'hint vp-msg', `Reddedildi: ${ui.msg}`, 'space-msg');
  const known = hasTech(st, 'C_LAUNCH');
  const flights = state.units.filter((u) => u.owner === viewer && u.spaceflight);
  const waits = st.runs?.filter((r) => r.wait && !r.paused).length ?? 0;
  if (known) button(el(root, 'div', 'lp-row'), `⛏ Asteroit maden görevleri${st.runs?.length ? ` (${st.runs.length}${waits ? `, ${waits} bekliyor` : ''})` : ''} ›`, 'Asteroitten cevher getirme görevleri', () => {
    ui.mine.open = true;
    c.rerender();
  }, 'space-to-mines');
  const places = settleHint(state, st);
  if (known) button(el(root, 'div', 'lp-row'), `⌂ Yerleşimler ve seferler${places ? ` (${places})` : ''} ›`, 'Başka gövdede yerleşim, maden karakolu ve ikmal', () => {
    ui.settle.open = true;
    c.rerender();
  }, 'space-to-settle');
  research(root, st, known);
  const chosen = ui.bp === null ? null : (latest(st.vehicles ?? newBook('mechanical'), ui.bp) ?? null);
  design(root, c, st, body, col, chosen, send);
  const plan: Plan = chosen ? { bp: chosen.id, name: chosen.name, style: chosen.style } : { name: FIRST_PROBE, style: 'mechanical' };
  const sites = spaceSites(st, body, col, chosen ? spaceStats(chosen).cost : PROBE_COST, plan.style);
  const site = sites.find((s) => s.sector === ui.site) ?? sites[0];
  facility(root, c, st, body, col, sites, site, known, plan, send);
  if (chosen && known) ways(el(root, 'section', 'sp-step', '', 'space-ways-plan'), c, st, body, col, asBuilt(state, st, chosen.id, site?.sector ?? body.sectors.find((q) => q.owner === st.id)!.index), null, send);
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
      trip(row, state, st, u.id);
      el(row, 'span', '', `${at.name} · ${probeStatus(u, at)} · ${workLine(u)}`);
      el(row, 'small', 'hint', energyLine(u, state));
      const alive = lifeLine(u);
      if (alive) el(row, 'small', 'hint', alive);
      if (u.spaceflight!.result) el(row, 'small', 'hint', resultText(u.spaceflight!.result, state));
      button(row, 'Uçuş kartı ›', `Sonda ${u.id}: konum, yakıt, enerji ve manevra`, () => c.focus(u.id), 'space-open');
    }
  }
}

/** KOLONİ-1.1: what works for a trip leads to the card of that trip. */
function trip(row: HTMLElement, state: GameState, st: PoliticalState, craft: Id, bp?: Id): void {
  const r = tripOf(st, craft, bp);
  if (r) tripLink(row, state, r);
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
  more.open = ui.more ?? (ui.bp === null && !!st.life?.colonies.some((x) => x.yard?.ready.length || x.yard?.orders.length) && !mine.length);
  // It stays as the player left it while a target is chosen and the craft are tried.
  more.ontoggle = () => {
    if (more.isConnected) ui.more = more.open;
  };
  el(more, 'summary', '', 'Hazır uzay araçları ve kendi tasarımın');
  const style = styleOf(st);
  const tried = trial(more, c, st, body, style);
  const pickOf = tried && best(tried, ui.job, ui.target !== null, 1000 * ui.cargoT);
  if (tried) advice(more, state, tried, pickOf, ui);
  for (const plain of spaceTemplates(state, st, body, style).filter((x) => !x.retired)) {
    const offer = tried?.find((x) => x.t.id === plain.id);
    const t = offer?.t ?? plain;
    const r = el(more, 'div', `lp-row${offer && offer === pickOf ? ' active' : ''}`, '', 'space-template');
    r.dataset.tpl = t.id;
    const label = TEMPLATE_LABEL[t.id];
    el(r, 'b', '', label);
    el(r, 'small', 'hint', t.why);
    if (offer) abilityLine(r, offer.ability);
    const taken = new Set(allDesigns(st.vehicles).map((b) => b.name.toLowerCase()));
    let name = label;
    for (let k = 2; taken.has(name.toLowerCase()); k++) name = `${label} ${k}`;
    const why = t.issues[0] ?? null;
    button(r, 'Bunu kullan', `${label}: hazır tasarımı kaydet ve seç`, () => {
      const id = state.states.find((x) => x.id === st.id)!.vehicles?.nextId ?? 1;
      send({ type: 'vehicle', op: 'design', name, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: t.id, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) });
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

const JOB: Record<Job, string> = { orbit: 'Yörünge', land: 'İniş', return: 'Gidip dönme' };
/** What the ready craft are wanted for; each is flown there in advance when asked. Null: not tried yet. */
function trial(p: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, style: VehicleStyle): Offer[] | null {
  const { state, ui } = c;
  const near = nearTargets(state, st, body);
  if (!near.some((b) => b.id === ui.target)) ui.target = null;
  if (ui.target === null) ui.job = 'orbit';
  const box = el(p, 'div', 'lp-row sp-job', '', 'space-job');
  const label = el(box, 'label', '', 'Hedef ');
  const sel = el(label, 'select', '', '', 'space-job-target');
  for (const [id, name] of [['', `${body.name} yörüngesi`], ...near.map((b) => [String(b.id), b.name] as const)] as const) {
    const o = el(sel, 'option', '', name);
    o.value = id;
    o.selected = id === String(ui.target ?? '');
  }
  sel.onchange = () => {
    ui.target = sel.value ? Number(sel.value) : null;
    c.rerender();
  };
  if (ui.target !== null) for (const j of Object.keys(JOB) as Job[]) {
    const b = button(box, JOB[j], `Görev: ${JOB[j]}`, () => {
      ui.job = j;
      c.rerender();
    }, `space-job-${j}`);
    b.classList.toggle('active', ui.job === j);
    b.setAttribute('aria-pressed', String(ui.job === j));
  }
  const load = el(el(box, 'label', '', 'Yük (t) '), 'input', '', '', 'space-job-cargo');
  load.type = 'number';
  load.min = '0';
  load.max = '12';
  load.value = String(ui.cargoT);
  load.onchange = () => {
    ui.cargoT = Number.isFinite(load.valueAsNumber) ? Math.max(0, Math.min(12, Math.round(load.valueAsNumber))) : 0;
    c.rerender();
  };
  const moon = state.bodies.find((b) => b.id === ui.target);
  const key = JSON.stringify([ui.target, ui.cargoT, Math.floor(state.tick / 1440), st.research?.done.length, moon && st.mapped?.[String(moon.id)]?.length, moon && st.known?.[String(moon.id)]?.length]);
  button(box, 'Hazır araçları dene', 'Hazır araçları bu görev için önceden uçur', () => {
    ui.tried = { key, list: offers(state, st, body, style, moon ?? null, { cargoKg: 1000 * ui.cargoT }) };
    c.rerender();
  }, 'space-job-try');
  if (!near.length) el(p, 'small', 'hint', 'Yörüngesi ölçülmüş yakın bir gövde yok: gözlemevi bir uyduyu ölçünce hedef olarak seçilir.', 'space-job-none');
  return ui.tried?.key === key ? ui.tried.list : null;
}
function advice(p: HTMLElement, state: GameState, tried: Offer[], pick: Offer | null, ui: SpaceUi): void {
  const to = findBody(state, ui.target ?? -1);
  const what = to ? `${to.name}: ${JOB[ui.job].toLocaleLowerCase('tr')}` : 'ev yörüngesi';
  if (pick) return void el(p, 'p', 'hint', `Öneri (${what}): ${TEMPLATE_LABEL[pick.t.id]}. Yapılabilenler içinde en az işle bu görevi başaran.`, 'space-job-advice');
  // The one that comes nearest says what is missing: a research, a module or propellant.
  const able = tried.find((x) => !lacksFor(x.ability, ui.job, !!to));
  const near = able ?? tried.find((x) => x.t.id === (ui.job === 'land' ? 'sp_land' : ui.job !== 'return' ? 'sp_orbit' : tried.some((y) => y.t.id === 'sp_home') ? 'sp_home' : 'sp_return'))!;
  el(p, 'p', 'vp-warn', `Bu görevi (${what}${ui.cargoT ? `, ${ui.cargoT} t yük` : ''}) şimdi yapabilecek hazır araç yok. ${TEMPLATE_LABEL[near.t.id]}: ${lacksFor(near.ability, ui.job, !!to) ?? near.t.issues[0] ?? 'yük bölmesi bu yükü almaz'}.`, 'space-job-advice');
}
function abilityLine(p: HTMLElement, a: Ability): void {
  const say = (name: string, l: Leg | undefined): string | null => (l ? `${l.ok ? '✓' : '✗'} ${name}${l.ok ? (l.wide ? ' (uzun elips)' : '') : `: ${l.why}`}` : null);
  const back = a.landBack?.ok ? '✓ iner ve döner' : a.orbitBack?.ok ? `✓ yörüngeden döner${a.orbitBack.lands ? ', kendi karonuza iner' : ''}${a.land?.ok ? '; inerse tek yön' : ''}` : a.orbit?.ok ? '→ tek yön: geri dönmez' : null;
  el(p, 'small', a.home.ok ? 'hint' : 'vp-warn', [say('ev yörüngesi', a.home), say('hedef yörüngesi', a.orbit), say('iniş', a.land), back].filter(Boolean).join(' · '), 'space-ability');
}

const chips = (p: HTMLElement, s: SpaceSite, style: VehicleStyle): void => {
  el(p, 'span', s.shop ? 'sp-ok' : 'sp-no', `${s.shop ? '✓' : '✗'} ${shopName(style)}`);
  for (const m of s.launchers) el(p, 'span', 'sp-ok', `✓ ${LAUNCHER[m].name.toLocaleLowerCase('tr')}`);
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
export function buildRow(p: HTMLElement, state: GameState, st: PoliticalState, body: Body, col: Colony, building: 'launchpad' | 'workshop' | 'biolab', near: number | undefined, send: (c: Command) => void): void {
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
  for (const o of list) order(s, state, st, body, col, o, send);
}
const short = (m: Material, t: number): string => `${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} ${t} t`;
function order(s: HTMLElement, state: GameState, st: PoliticalState, body: Body, col: Colony, o: YardOrder, send: (c: Command) => void): void {
  const row = el(s, 'div', 'lp-row sp-craft', '', 'space-order');
  trip(row, state, st, o.id, o.craft?.bp);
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

const CHECKED = new Map<string, LaunchOption[]>();
/** Every way up flies the whole ascent: asked once per craft, place, launchers and hour. */
function optionsOf(state: GameState, st: PoliticalState, body: Body, r: ReadyCraft): LaunchOption[] {
  const works = body.sectors.filter((q) => q.owner === st.id && (q.buildings.launchpad || q.buildings.workshop || q.buildings.biolab)).map((q) => `${q.index}:${q.damage}:${(q.macro ?? []).flatMap((x) => x.modules).filter((m) => m.fits && !m.off).map((m) => m.fits!.join()).join()}:${q.buildings.launchpad ?? 0}`).join();
  const key = `${st.id}|${r.id}|${r.sector}|${r.craft?.bp}|${r.craft?.rev}|${Math.floor(state.tick / 60)}|${r.fuelKg}|${r.fill ?? ''}|${JSON.stringify(r.want ?? '')}|${works}|${st.research?.done.length}`;
  let l = CHECKED.get(key);
  if (!l) {
    if (CHECKED.size > 60) CHECKED.clear();
    CHECKED.set(key, (l = launchOptions(state, st, body, r)));
  }
  return l;
}
const launchWhy = (state: GameState, st: PoliticalState, body: Body, r: ReadyCraft): string | null =>
  padIssue(st, body, body.sectors[r.sector]) ?? (r.launch || r.move ? null : optionsOf(state, st, body, r)[0]!.flaw);

const mwh = (k: number): string => (k >= 1000 ? `${(k / 1000).toLocaleString('tr', { maximumFractionDigits: 1 })} MWh` : `${k} kWh`);
/** The four ways up side by side for one craft: what each asks for, what it saves, and why it does not fit. */
function ways(p: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, col: Colony, craft: ReadyCraft, r: ReadyCraft | null, send: (c: Command) => void): void {
  const { state } = c;
  const list = optionsOf(state, st, body, craft);
  const box = el(p, 'details', 'sp-ways', '', 'space-ways');
  const fit = list.filter((o) => !o.flaw);
  box.open = c.ui.ways;
  box.ontoggle = () => (c.ui.ways = box.open);
  el(box, 'summary', '', `Fırlatma yolları: ${fit.length ? fit.map((o) => o.def.name).join(', ') : 'hiçbiri uygun değil'}`);
  const burns = craft.craft ? MATERIAL_LABEL[propellantOf(craft)].toLocaleLowerCase('tr') : 'itici';
  for (const o of list) {
    const d = o.def;
    const row = el(box, 'div', `lp-row sp-way${o.flaw ? ' off' : ''}`, '', 'space-way');
    row.dataset.way = d.id;
    const f = d.fit ? FIT.get(d.fit)! : null;
    row.appendChild(fitPicture(state, st, d.host, d.fit ? [d.fit] : []));
    el(row, 'b', '', d.name);
    el(row, 'span', o.flaw ? 'sp-no' : 'sp-ok', o.flaw ? '✗ uygun değil' : '✓ uygun');
    if (o.flaw) el(row, 'small', 'vp-warn', o.flaw, 'space-way-flaw');
    else {
      const parts = [
        `${o.fillT} t ${burns}`,
        o.shot ? `${o.shot.kms.toLocaleString('tr', { maximumFractionDigits: 1 })} km/s ile atar, ivme ${Math.round(o.pull)} m/s²` : 'kendi motoruyla kalkar',
        d.feed && o.shot ? `atış başına ${o.shot.feed} t ${MATERIAL_LABEL[d.feed.m].toLocaleLowerCase('tr')}` : null,
        d.id === 'rail' && o.shot ? `atış başına ${mwh(o.shot.kwh)} (tam güçte ${hours(o.prepH)})` : null,
        d.restH ? `atıştan sonra ${d.restH} sa toparlanır` : null,
        d.spread >= 10 ? `isabet ±%${d.spread / 10}` : null,
        `yörüngede kalan itici ${(o.leftKg / 1000).toLocaleString('tr', { maximumFractionDigits: 1 })} t`,
      ];
      el(row, 'small', 'hint', parts.filter(Boolean).join(' · '), 'space-way-figures');
    }
    if (o.sector !== null) {
      if (!r) el(row, 'small', 'hint', `kurulu: s${o.sector}`);
      else if (o.sector === r.sector) {
        if (d.id !== 'pad') button(row, 'Bununla fırlat', `${d.name} ile fırlatma emri ver`, () => send({ type: 'space', bodyId: body.id, craft: r.id, op: 'launch', via: d.id }), 'space-throw', o.flaw);
      } else button(row, `s${o.sector} sektörüne taşı`, `Aracı ${d.name.toLocaleLowerCase('tr')} olan sektöre taşı`, () => send({ type: 'space', bodyId: body.id, craft: r.id, op: 'move', sector: o.sector! }), 'space-way-move', o.flaw);
      continue;
    }
    if (!f) {
      if (o.issue) el(row, 'small', 'vp-warn', o.issue);
      continue;
    }
    if (!fitKnown(st, f)) {
      el(row, 'small', 'hint', 'Araştırma gerekli:');
      techLink(row, f.tech);
      continue;
    }
    const works = col.orders.find((x) => x.kind === 'fit' && x.fit === f.id);
    if (works) {
      el(row, 'small', 'hint', `kuruluyor (s${works.sector}): ${orderEta(works, state.tick, colonyFlows(state, st, col).efficiency)}`);
      continue;
    }
    const host = placeOf(state, st, body, d.host, d.floats, craft.sector);
    if (!host) {
      el(row, 'small', 'vp-warn', `${NEED[d.host]} gerekir${d.floats ? '' : ' (karada)'}`);
      continue;
    }
    const plan = planFit(state, st.id, body.id, host, f.id);
    button(row, `Kur (s${host.sector})`, `${d.name} için sıradan donanım emri ver`, () => send({ type: 'complex', op: 'fit', bodyId: body.id, sector: host.sector, complex: host.complex, module: host.module, fit: f.id }), 'space-way-build', plan.ok ? null : plan.reason);
    costRow(row, 'Yatırım', plan.cost, col.stock, '', plan.hours !== null ? ` · ${hours(plan.hours)}` : '');
  }
}
/** The plant a launcher would be built onto: in the craft's sector if there is one. */
function placeOf(state: GameState, st: PoliticalState, body: Body, host: BuildingType, floats: boolean, near: number): { sector: number; complex: Id; module: Id } | null {
  const own = body.sectors.filter((q) => q.owner === st.id && q.buildings[host] && q.damage <= 500 && (floats || !isOcean(body, q))).sort((a, b) => Number(b.index === near) - Number(a.index === near) || a.index - b.index);
  for (const q of own) for (const x of q.macro ?? []) for (const m of x.modules) if (m.type === host && !m.off) return { sector: q.index, complex: x.id, module: m.id };
  return null;
}
function ready(s: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, col: Colony, r: ReadyCraft, send: (c: Command) => void): void {
  const { state, ui } = c;
  const row = el(s, 'div', 'lp-row sp-craft', '', 'space-craft');
  const at = { type: 'space' as const, bodyId: body.id, craft: r.id };
  el(row, 'b', '', `${r.craft ? `${r.craft.name} r${r.craft.rev}` : FIRST_PROBE} #${r.id}`);
  trip(row, state, st, r.id);
  if (r.move) {
    el(row, 'span', '', `s${r.move.to} sektörüne taşınıyor: ${hours((r.move.at - state.tick) / 60)}`);
    return;
  }
  el(row, 'span', '', r.launch ? `s${r.sector} · ${r.via ? `${LAUNCHER[r.via].name.toLocaleLowerCase('tr')} ile ` : ''}kalkış emri verildi` : `s${r.sector} · hazır, bekliyor (sırayı tutmaz)`);
  if (r.wait) el(row, 'small', 'vp-warn', r.wait, 'space-wait');
  if (r.launch) {
    button(row, 'Kalkışı durdur', 'Kalkış emrini geri al: araç rampada kalır', () => send({ ...at, op: 'hold' }), 'space-hold');
    return;
  }
  if (r.craft && r.kit) loadBox(row, c, st, r, at, send);
  const why = launchWhy(state, st, body, r);
  button(row, 'Fırlat', 'Park yörüngesine kalkış emri ver', () => send({ ...at, op: 'launch' }), 'space-launch', why);
  if (why) el(row, 'small', 'vp-warn', why, 'space-launch-why');
  if (r.craft) ways(row, c, st, body, col, r, r, send);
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
