/**
 * KOLONİ-1 (KOL-05): life away from home on one screen: every settlement and outpost with its own figures, the voyages under way and
 * what each waits for, and a new one set up in the order it is thought: what, where, on which tile, with whom and what, flown in a
 * trial, then one order. The order is an ordinary design and an ordinary voyage; what is chosen stays chosen while the screen redraws.
 */
import { campFig, kitPart } from '../sim/camps';
import { validateCommand, type Command } from '../sim/commands';
import { aboardKg, mouths } from '../sim/craft';
import { cabinLiquidKg, FOLK_KG, holdKg, LIQUID_KG, RATION_KG, solventKg } from '../sim/hold';
import { TEMPLATE_LABEL } from '../sim/design';
import { MATERIAL_LABEL } from '../sim/economy';
import { FIT_LABEL, habitatOf, kitOfStyle, seenClose, siteLook, sites, targetIssue, type SiteLook } from '../sim/habitat';
import { colonyOf, homeColony } from '../sim/life';
import { findBody } from '../sim/orbit';
import { oreNeeds } from '../sim/oreSupply';
import { TECH } from '../sim/research';
import { hasTech } from '../sim/researchState';
import { groundSeen } from '../sim/missionOrders';
import { settleIssue } from '../sim/settle';
import { spaceStats } from '../sim/spaceDesign';
import { claimCost } from '../sim/claim';
import { handOf, pairs, sumOf } from '../sim/stores';
import type { Body, Colony, GameState, Id, Material, PoliticalState, Resource, Unit } from '../sim/types';
import { allDesigns, styleOf } from '../sim/vehicles';
import { padIssue, spaceSites } from '../sim/yard';
import { ferryFor, handsFor, isProbe, JOB_LABEL, lifeDaysOf, powerHours, usualLoad, supplied, usualTrip, VOYAGES_MAX, type FerryFit, type Hand, type Job, type Voyage, type VoyageLoad } from '../sim/voyages';
import { isSmall } from '../sim/approach';
import { lifelineOf, type Lifeline } from '../sim/lifeline';
import { wantsOf } from '../sim/larders';
import { JOB_SIGN, renderStages } from './errandPanel';
import { renderGrowth, renderLifeline } from './lifePlan';
import { costRow, goTo, techLink, techLinks } from './materialLink';
import { campName, campText, colonyView, kgText, larderText, loadText } from './settleView';
import { buildRow, type SpaceCtx } from './spacePanel';

export interface SettleUi {
  open: boolean;
  form: boolean;
  job: Job;
  to: Id | null;
  /** Tile chosen by hand (null: the craft takes the best it finds). */
  sector: number | null;
  /** Load changed by hand (null: the usual one for the trip). */
  load: VoyageLoad | null;
  risk: boolean;
  /** Came from a picked body: target and job are given, their lists stay folded away. */
  pinned: boolean;
  /** Craft that is there already and is to go (null: a new one; undefined: the best that can, chosen by the trial). */
  hand?: Id | null;
  /** Voyage somebody asked to see. */
  show: Id | null;
  /** More bodies than the nearest are listed. */
  all: boolean;
  msg: string | null;
  trial: { key: string; busy?: true; fit?: FerryFit; load?: VoyageLoad; why?: string; hands?: Hand[]; life?: Lifeline } | null;
  /** Settlement whose growth is laid open. */
  grow: number | null;
  /** The next supply window of a settlement, worked out by a tap (day it was, null: being worked out). */
  windows: Record<string, { day: number; life: Lifeline | null }>;
  /** Outpost whose abandoning waits for a second tap. */
  leave: string | null;
}
export const newSettleUi = (): SettleUi => ({ open: false, form: false, job: 'settle', to: null, sector: null, load: null, risk: false, pinned: false, show: null, all: false, msg: null, trial: null, grow: null, windows: {}, leave: null });

const el = <K extends keyof HTMLElementTagNameMap>(p: HTMLElement, tag: K, cls = '', text = '', role = ''): HTMLElementTagNameMap[K] => {
  const e = p.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
};
const button = (p: HTMLElement, text: string, aria: string, fn: () => void, role: string, why: string | null = null): HTMLButtonElement => {
  const b = el(p, 'button', '', text, role);
  b.type = 'button';
  b.setAttribute('aria-label', why ? `${aria}: ${why}` : aria);
  b.title = why ?? aria;
  b.disabled = !!why;
  b.onclick = fn;
  return b;
};
const num = (x: number, d = 0): string => x.toLocaleString('tr-TR', { maximumFractionDigits: d });
const low = (m: Material): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
const span = (h: number): string => (h < 48 ? `~${Math.max(1, Math.round(h))} sa` : `~${num(h / 24, h < 240 ? 1 : 0)} gün`);
const chosen = (b: HTMLButtonElement, on: boolean): void => {
  b.classList.toggle('active', on);
  b.setAttribute('aria-pressed', String(on));
};
const JOBS: readonly [Job, string][] = [['orbit', 'yüzünü haritalar'], ['land', 'zemini yerinde okur'], ['settle', 'halk yaşar'], ['post', 'insansız kazar'], ['supply', 'kolonine yük götürür']];

export function renderSettle(root: HTMLElement, c: SpaceCtx, st: PoliticalState, home: Body, col: Colony): void {
  const { state, viewer } = c;
  const ui = c.ui.settle;
  const bar = el(root, 'div', 'lp-row');
  button(bar, '‹ Uzay', 'Uzay aracı ekranına dön', () => {
    ui.open = false;
    c.rerender();
  }, 'settle-back');
  el(bar, 'b', '', 'Yerleşimler ve seferler');
  const send = (...cmds: Command[]): boolean => {
    // Of an order that needs its design first only the first can be judged here; the host judges both.
    const v = validateCommand(state, { issuer: viewer, cmd: cmds[0]! });
    ui.msg = v.ok ? null : v.reason;
    if (v.ok) for (const cmd of cmds) c.submit({ issuer: viewer, cmd });
    c.rerender();
    return v.ok;
  };
  if (ui.msg) el(root, 'p', 'hint vp-msg', `Reddedildi: ${ui.msg}`, 'settle-msg');
  const far = st.life!.colonies.filter((x) => x !== col);
  if (!ui.form) {
    for (const x of far) colony(root, c, st, x, send);
    for (const r of st.voyages ?? []) voyage(root, c, st, r, send);
    if (!far.length && !st.voyages?.length) el(root, 'p', 'hint', 'Ana gezegen dışında yerleşiminiz yok. Bir gemi insanları ve kiti fiziksel olarak götürür; kit kurulana kadar yerleşim sayılmaz.', 'settle-none');
    button(root, 'Yeni sefer…', 'Yerleşim, maden karakolu veya ikmal seferi kur', () => {
      ui.form = true;
      c.rerender();
    }, 'settle-new', (st.voyages?.length ?? 0) >= VOYAGES_MAX ? `en çok ${VOYAGES_MAX} sefer` : null);
    return;
  }
  form(el(root, 'section', 'sp-step', '', 'settle-form'), c, st, home, col, send);
}

// ------------------------------------------------------------------- what stands and what flies

function colony(root: HTMLElement, c: SpaceCtx, st: PoliticalState, x: Colony, send: (...cmds: Command[]) => boolean): void {
  const { state, viewer } = c;
  const ui = c.ui.settle;
  const body = findBody(state, x.bodyId);
  if (!body) return;
  const v = colonyView(state, st, body, x);
  const box = el(root, 'section', `sp-step colony-card${v.need ? ' need' : ' done'}`, '', 'colony-card');
  box.dataset.body = String(body.id);
  el(box, 'h4', '', `${v.post ? '⛏' : '⌂'} ${body.name}`);
  const most = el(box, 'p', v.need ? 'vp-warn' : 'sp-ok', v.need ? `En acil: ${v.need}` : 'Acil bir ihtiyacı yok', 'colony-need');
  most.setAttribute('aria-live', 'polite');
  const dl = el(box, 'dl', 'colony-facts');
  for (const l of v.lines) {
    el(dl, 'dt', '', l.k);
    el(dl, 'dd', l.bad ? 'vp-warn' : '', l.v).dataset.fact = l.k;
  }
  const row = el(box, 'div', 'lp-row');
  button(row, 'Karoya git ›', `${body.name} üzerindeki yerleşime git`, () => goTo({ to: 'tile', bodyId: body.id, sector: body.sectors.find((q) => q.owner === viewer && q.camp)?.index ?? body.sectors.find((q) => q.owner === viewer)!.index, layer: 'surface' }), 'colony-go');
  button(row, 'İkmal gönder…', `${body.name} için ikmal seferi kur`, () => {
    Object.assign(ui, newSettleUi(), { grow: ui.grow, windows: ui.windows, open: true, form: true, job: 'supply', to: body.id });
    c.rerender();
  }, 'colony-supply', (st.voyages?.length ?? 0) >= VOYAGES_MAX ? `en çok ${VOYAGES_MAX} sefer` : null);
  const home = homeColony(state, st);
  if (!v.post && home) {
    const w = ui.windows[body.id];
    button(row, w?.life === null ? 'Hesaplanıyor…' : w ? 'Pencereyi yenile' : 'Sonraki ikmal ne zaman?', `${body.name} için ilk mümkün ikmali kalkıştan varışa önceden uçur`, () => {
      ui.windows[body.id] = { day: Math.floor(state.tick / 1440), life: null };
      c.rerender();
      setTimeout(() => {
        ui.windows[body.id] = { day: Math.floor(state.tick / 1440), life: lifelineOf(state, st, findBody(state, home.bodyId)!, body, styleOf(st), null) };
        c.rerender();
      }, 40);
    }, 'colony-window', w?.life === null ? 'hesaplanıyor' : null);
    if (w?.life) {
      const old = Math.floor(state.tick / 1440) - w.day;
      renderLifeline(box, w.life, 'now');
      if (old > 0) el(box, 'small', 'hint', `Bu hesap ${num(old)} gün önce yapıldı`, 'life-old');
    }
    renderGrowth(box, state, st, body, x, ui, () => goTo({ to: 'settle', bodyId: body.id, job: 'settle' }), (cmd) => void send(cmd));
  }
  for (const q of body.sectors) if (q.owner === viewer && q.camp) kitRow(box, state, st, body, q.index, ui, () => c.rerender(), (cmd) => void send(cmd));
}

/** Orders to a kit that stands: what it digs, stop and go, and giving the tile up (asked twice). Used by the tile card too. */
export function kitRow(box: HTMLElement, state: GameState, st: PoliticalState, body: Body, sector: number, ui: Pick<SettleUi, 'leave'>, again: () => void, send: (cmd: Command) => void): void {
  const sec = body.sectors[sector]!;
  const camp = sec.camp!;
  const f = campFig(camp.part);
  const row = el(box, 'div', 'lp-row camp-row', '', 'camp-row');
  row.dataset.sector = String(sector);
  el(row, 'b', '', `${campName(camp)} · s${sector}`);
  const at = { type: 'settle' as const, bodyId: body.id, sector };
  if (f?.drill) {
    el(row, 'small', 'hint', campText(camp), 'camp-dig');
    const ores = siteLook(state, st, body, sector, camp.part).ores;
    if (ores.length > 1 || camp.dig) {
      const pick = el(row, 'select', '', '', 'camp-ore');
      pick.setAttribute('aria-label', 'Kazılacak cevher');
      for (const [v, t, off] of [['', 'Cevher: otomatik', false], ...ores.map((o) => [o.res, `${MATERIAL_LABEL[o.res]}${o.locked ? ' (kilitli)' : ''}`, o.locked] as const)] as [string, string, boolean][]) {
        const o = el(pick, 'option', '', t);
        o.value = v;
        o.disabled = off;
        o.selected = v === (camp.dig ?? '');
      }
      pick.onchange = () => send({ ...at, op: 'rig', res: (pick.value || null) as Resource | null, on: true });
    }
    button(row, camp.off ? 'Kazıyı başlat' : 'Kazıyı durdur', camp.off ? 'Matkabı çalıştır' : 'Matkabı durdur; kit ayakta kalır', () => send({ ...at, op: 'rig', res: camp.dig ?? null, on: !!camp.off }), 'camp-toggle');
  }
  const leave = { ...at, op: 'leave' as const };
  const no = settleIssue(state, st.id, leave);
  const key = `${body.id}:${sector}`;
  button(row, ui.leave === key ? 'Bırakmayı onayla' : 'Karoyu bırak', 'Kiti ve deposundakileri terk et: karo sahipsiz kalır, geri alınmaz', () => {
    if (ui.leave === key) {
      ui.leave = null;
      send(leave);
    } else ui.leave = key;
    again();
  }, 'camp-leave', no);
}

function voyage(root: HTMLElement, c: SpaceCtx, st: PoliticalState, r: Voyage, send: (...cmds: Command[]) => boolean): void {
  const { state } = c;
  const to = findBody(state, r.to);
  const box = el(root, 'section', 'sp-step voyage', '', 'voyage');
  box.dataset.voyage = String(r.id);
  box.classList.toggle('shown', c.ui.settle.show === r.id);
  el(box, 'h4', '', `${JOB_SIGN[r.job]} ${JOB_LABEL[r.job]} · ${to?.name ?? '?'}`);
  renderStages(box, state, st, r);
  const note = el(box, 'p', r.wait ? 'vp-warn' : 'hint', `${r.wait ? '⚠ Bekliyor' : '▸'} ${r.note ?? 'başlıyor'}`, 'voyage-note');
  note.setAttribute('aria-live', 'polite');
  if (r.wait) techLinks(note, r.note);
  el(box, 'small', 'hint', `${isProbe(r.job) ? 'insansız, yüksüz' : packText(r)}${r.job === 'orbit' ? '' : r.sector === undefined ? ' · yer: araç seçer' : ` · yer: s${r.sector}`}`, 'voyage-load');
  const row = el(box, 'div', 'lp-row');
  const unit = state.units.find((u) => u.id === r.craft && u.owner === st.id);
  button(row, 'Seferi bırak', r.away ? 'Seferi iptal et: araç ve yükü bulunduğu yerde size kalır' : 'Seferi iptal et: araç, insanlar ve yük evde kalır', () => void send({ type: 'voyage', op: 'cancel', voyage: r.id }), 'voyage-cancel');
  if (unit) button(row, 'Araca git ›', 'Uçuş kartı', () => c.focus(unit.id), 'voyage-craft');
  if (to && r.job === 'settle') button(row, 'İkmal hazırla…', `${to.name} yerleşimcileri için ikmal seferi kur`, () => goTo({ to: 'settle', bodyId: to.id, job: 'supply' }), 'voyage-supply', (st.voyages?.length ?? 0) >= VOYAGES_MAX ? `en çok ${VOYAGES_MAX} sefer` : null);
  if (to) button(row, 'Hedef ›', `${to.name} cismine git`, () => goTo({ to: 'body', bodyId: to.id }), 'voyage-body');
}
export const packText = (l: VoyageLoad): string =>
  [l.folk ? `${l.folk} yolcu` : 'yolcusuz', larderText(l), loadText(l.cargo)].filter(Boolean).join(' · ');

// ------------------------------------------------------------------- a new voyage

function form(s: HTMLElement, c: SpaceCtx, st: PoliticalState, home: Body, col: Colony, send: (...cmds: Command[]) => boolean): void {
  const { state } = c;
  const ui = c.ui.settle;
  const again = () => c.rerender();
  const style = styleOf(st);
  let step0 = 0;
  const head = (text: string, done: boolean) => el(s, 'h4', '', `${done ? '✓' : ++step0} · ${text}`);
  const probe = isProbe(ui.job);

  const aim = ui.pinned ? findBody(state, ui.to ?? -1) : null;
  if (aim) {
    const bar = el(s, 'div', 'lp-row task-head', '', 'task-head');
    el(bar, 'b', '', `${JOB_SIGN[ui.job]} ${JOB_LABEL[ui.job]} · ${aim.name}`, 'task-title');
    button(bar, 'Hedefe dön ›', `${aim.name} kartına dön`, () => goTo({ to: 'body', bodyId: aim.id }), 'task-target');
    button(bar, 'Değiştir', 'Başka bir iş veya hedef seç', () => {
      ui.pinned = false;
      again();
    }, 'task-change');
  }
  // 1: what.
  if (!aim) head('Ne için', true);
  const jobs = aim ? null : el(s, 'div', 'lp-row');
  if (jobs) for (const [j, what] of JOBS) {
    const b = button(jobs, `${JOB_LABEL[j]}: ${what}`, `${JOB_LABEL[j]} seferi`, () => {
      if (ui.job !== j) Object.assign(ui, { job: j, to: null, sector: null, load: null, trial: null, hand: undefined });
      again();
    }, 'settle-job', j === 'supply' && !state.bodies.some((b) => b.id !== col.bodyId && supplied(st, b.id)) ? 'önce bir yerleşim veya karakol gerekir' : null);
    b.dataset.job = j;
    chosen(b, ui.job === j);
  }
  const kit = ui.job === 'supply' || probe ? null : kitOfStyle(style, ui.job === 'settle' ? 'home' : 'post');
  for (const t of new Set(['C_LAUNCH', 'C_ORBIT', ...(ui.job === 'supply' || probe ? [] : ['A_EXOBIO']), ...(ui.job === 'post' || (probe && aim && isSmall(aim)) ? ['C_ASTEROID'] : [])])) if (!hasTech(st, t)) {
    const p = el(s, 'p', 'vp-warn', `Kilitli: ${TECH.get(t)!.name} araştırılmalı. `, 'settle-locked');
    techLink(p, t);
  }

  // What builds and what launches it, only when one is missing.
  const own = home.sectors.filter((q) => q.owner === st.id);
  const shop = style === 'biological' ? ('biolab' as const) : ('workshop' as const);
  for (const b of [shop, 'launchpad' as const]) if (hasTech(st, 'C_LAUNCH') && !own.some((q) => q.buildings[b])) buildRow(s, state, st, home, col, b, own.find((q) => q.buildings[shop])?.index, (cmd) => void send(cmd));

  // 2: where to. Nothing is said of a body that was not measured or read.
  const near = (b: Body) => (b.orbit?.parentId === home.id ? 0 : b.orbit?.parentId === home.orbit?.parentId ? 1 : 2);
  const all = state.bodies.filter((b) => b.id !== home.id && !targetIssue(st, b, ui.job) && (ui.job === 'supply' ? supplied(st, b.id) && b.id !== col.bodyId : true))
    .sort((a, b) => near(a) - near(b) || a.orbit!.radiusKm - b.orbit!.radiusKm || a.id - b.id);
  if (ui.to !== null && !all.some((b) => b.id === ui.to)) ui.to = null;
  if (!aim || ui.to === null) head('Hedef', ui.to !== null);
  if (!all.length) el(s, 'p', 'vp-warn', ui.job === 'supply' ? 'İkmal edilecek bir yerleşiminiz yok.' : 'Yörüngesi ölçülmüş katı bir cisim yok. Gözlemevi bulur ve yörüngesini ölçer; ışığını okumak Uzay bilimi ister.', 'settle-no-target');
  const chips = aim && ui.to !== null ? document.createElement('div') : el(s, 'div', 'lp-row');
  const list = ui.all ? all : all.filter((b, i) => i < 6 || b.id === ui.to);
  for (const b of list) {
    const fit = ui.job === 'settle' ? FIT_LABEL[habitatOf(state, st, b, style).fit] : '';
    const k = button(chips, b.name, `${b.name}${fit ? `: ${fit}` : ''}`, () => {
      Object.assign(ui, { to: b.id, sector: null, load: null, trial: null, hand: undefined });
      again();
    }, 'settle-target');
    k.dataset.body = String(b.id);
    chosen(k, ui.to === b.id);
  }
  if (all.length > list.length) button(chips, `+${all.length - list.length} cisim`, 'Bütün hedefleri göster', () => {
    ui.all = true;
    again();
  }, 'settle-more');
  button(chips, 'Gökyüzü ›', 'Bilinen cisimler ve gözlemevleri', () => goTo({ to: 'sky', bodyId: ui.to }), 'settle-sky');
  const to = all.find((b) => b.id === ui.to);
  if (!to) return close(s, ui, again);
  const where = near(to) === 0 ? `uydunuz · ${num(to.orbit!.radiusKm)} km` : near(to) === 1 ? 'başka bir gezegen' : 'uzak bir cisim';
  let bad = false;
  if (ui.job === 'settle') {
    const h = habitatOf(state, st, to, style);
    bad = h.fit === 'no' || h.fit === 'unknown';
    el(s, 'p', bad ? 'vp-warn' : 'sp-ok', `${FIT_LABEL[h.fit]} · ${where}`, 'settle-fit').dataset.fit = h.fit;
    for (const w of h.why) el(s, 'p', bad ? 'vp-warn' : 'hint', w, 'settle-why');
    const dl = el(s, 'dl', 'colony-facts', '', 'settle-facts');
    for (const f of h.facts) {
      el(dl, 'dt', '', f.k);
      el(dl, 'dd', f.ok === false ? 'vp-warn' : f.ok ? 'sp-ok' : '', f.v);
    }
    if (h.need.length) {
      const p = el(s, 'p', 'hint', 'Gereken: ', 'settle-needs');
      for (const n of h.need) if (TECH.has(n)) techLink(p, n);
      else p.append(`${n} `);
    }
  } else el(s, 'p', 'hint', where, 'settle-where');

  // 3: the tile.
  if (kit) {
    const wants = ui.job === 'post' ? oreNeeds(st, col, home).missing : undefined;
    const best = sites(state, st, to, kit, wants).slice(0, 5);
    const hand = ui.sector === null || best.some((x) => x.sector === ui.sector) ? null : siteLook(state, st, to, ui.sector, kit);
    head('Yer', true);
    const row = el(s, 'div', 'lp-row');
    chosen(button(row, 'Araç seçsin', 'Araç yörüngeden bakar, bildiği en iyi karoya iner', () => {
      Object.assign(ui, { sector: null, trial: null });
      again();
    }, 'settle-auto'), ui.sector === null);
    for (const x of [...best, ...(hand ? [hand] : [])]) {
      const b = button(row, `s${x.sector}${oreText(x) ? ` · ${oreText(x)}` : ''}`, `s${x.sector}: ${x.facts.map((f) => `${f.k} ${f.v}`).join(', ')}`, () => {
        Object.assign(ui, { sector: x.sector, trial: null });
        again();
      }, 'settle-site', x.no);
      b.dataset.sector = String(x.sector);
      chosen(b, ui.sector === x.sector);
    }
    if (!best.length) el(s, 'p', 'vp-warn', 'Bilinen uygun karo yok: yüzeyi görülmemiş olabilir. Önce bir yörünge sondası haritalar.', 'settle-no-site');
    const look = ui.sector === null ? null : (best.find((x) => x.sector === ui.sector) ?? hand);
    if (look) el(s, 'p', look.no ? 'vp-warn' : 'hint', look.no ?? look.facts.map((f) => `${f.k}: ${f.v}`).join(' · '), 'settle-site-line');
    else if (best.length) el(s, 'p', 'hint', `Bugün bilinen en iyi: s${best[0]!.sector}${oreText(best[0]!) ? ` (${oreText(best[0]!)})` : ''}. Tarayıcısı olan araç inmeden önce bütün zemini okur, yerleşimci sabahı bekler.`, 'settle-site-line');
  }

  if (ui.job === 'land') {
    const seen = to.sectors.filter((q) => groundSeen(st, to, q.index)).length;
    el(s, 'p', 'hint', ui.sector !== null ? `Yer: s${ui.sector}` : seen ? `Yer: görülen ${seen}/${to.sectors.length} karo içinden aracın durabileceği en düz zemin` : 'Yüzeyi henüz görülmedi: sonda önce yörüngeden haritalar, uygun zemin bulursa iner.', 'settle-site-line');
  }

  // 4: who and what goes.
  const base = ui.load ?? ui.trial?.load ?? usualLoad(state, st, to, ui.job, style, style === 'biological' ? 10_000 : 12_000, home);
  if (!probe) head('Yolcu ve yük', true);
  const set = (l: Partial<VoyageLoad>) => () => {
    ui.load = { ...base, cargo: { ...base.cargo }, ...l };
    ui.trial = null;
    again();
  };
  const step = (label: string, v: string, role: string, less: (() => void) | null, more: (() => void) | null) => {
    const l = el(s, 'div', 'lp-row mine-pick', label);
    button(l, '−', `${label} azalt`, less ?? again, `${role}-less`, less ? null : 'en az bu kadar');
    el(l, 'b', '', v, role);
    button(l, '+', `${label} artır`, more ?? again, `${role}-more`, more ? null : 'en çok bu kadar');
  };
  if (ui.job === 'settle') step('Yolcu', `${base.folk} kişi`, 'settle-folk', base.folk > 1 ? set({ folk: base.folk - 1 }) : null, base.folk < 8 ? set({ folk: base.folk + 1 }) : null);
  if (ui.job !== 'post' && !probe) {
    step('Kumanya', `${num(base.food)} tayın = ${kgText(base.food * RATION_KG)} · ${kgText(col.food * RATION_KG)} evde`, 'settle-food', base.food > 0 ? set({ food: Math.max(0, base.food - 100) }) : null, base.food + 100 <= col.food ? set({ food: base.food + 100 }) : null);
    step('Yaşam sıvısı', `${kgText(base.liquid * LIQUID_KG)} = ${num(base.liquid)} kişi-gün · ${kgText(solventKg(col))} evde`, 'settle-liquid', base.liquid > 0 ? set({ liquid: Math.max(0, base.liquid - 50) }) : null, (base.liquid + 50) * LIQUID_KG <= solventKg(col) ? set({ liquid: base.liquid + 50 }) : null);
  }
  const cargo = (m: Material, t: number) => {
    const next = { ...base.cargo, [m]: t };
    if (!t) delete next[m];
    return set({ cargo: next });
  };
  for (const [m, t] of pairs(base.cargo)) step(MATERIAL_LABEL[m], `${num(t)} t · ${num(handOf(col, m))} t evde`, `settle-cargo-${m}`, cargo(m, t - 1), t < 12 ? cargo(m, t + 1) : null);
  // What work stands still for there, one tap each.
  const colThere = ui.job === 'supply' ? colonyOf(st, to.id) : undefined;
  const lacks = colThere ? pairs(wantsOf(to, colThere, st.id)).filter(([m, t]) => (base.cargo[m] ?? 0) < Math.min(12, t)) : [];
  if (lacks.length) {
    const row = el(s, 'div', 'lp-row', 'Orada eksik: ', 'supply-lacks');
    for (const [m, t] of lacks.slice(0, 5)) button(row, `+ ${num(t)} t ${low(m)}`, `Yüke ${low(m)} ekle`, cargo(m, Math.min(12, t)), 'supply-lack', handOf(col, m) < 1 ? 'evde yok' : null).dataset.mat = m;
  }
  if (!probe) {
    const add = el(s, 'select', '', '', 'settle-add');
    add.setAttribute('aria-label', 'Yüke malzeme ekle');
    el(add, 'option', '', 'Malzeme ekle…').value = '';
    for (const [m, t] of pairs(col.stock).filter(([m, t]) => t >= 1 && !base.cargo[m])) el(add, 'option', '', `${MATERIAL_LABEL[m]} (${num(t)} t)`).value = m;
    add.onchange = () => add.value && cargo(add.value as Material, 1)();
  }

  // 5: flown beforehand.
  const key = `${ui.job}|${to.id}|${ui.sector}|${JSON.stringify(ui.load)}|${Math.floor(state.tick / 720)}|${st.research?.done.length}`;
  const go = el(s, 'div', 'lp-row');
  button(go, 'Yolu dene', 'Eldeki araçları ve bu işi gören en küçük yeni aracı kalkıştan varışa kadar önceden uçur', () => {
    ui.trial = { key, busy: true };
    again();
    setTimeout(() => {
      if (ui.trial?.key !== key) return;
      const t = ui.load ? { fit: ferryFor(state, st, home, to, ui.job, style, ui.load, ui.sector ?? undefined), load: ui.load } : usualTrip(state, st, home, to, ui.job, style, ui.sector ?? undefined);
      ui.trial = typeof t === 'string' ? { key, why: t } : typeof t.fit === 'string' ? { key, why: t.fit } : { key, fit: t.fit, load: t.load };
      // What is there already goes before what would have to be built.
      const load = typeof t === 'string' ? base : t.load;
      const hands = handsFor(state, st, home, to, ui.job, load, ui.sector ?? undefined);
      if (hands.length) Object.assign(ui.trial, { hands, load });
      ui.hand = hands.find((h) => !h.no)?.id ?? null;
      // Whether those people live until the ship after this one.
      const first = ui.trial.fit ?? null;
      const ship = first ?? (ui.hand === null ? null : handShip(state, st, home, hands.find((h) => h.id === ui.hand)!));
      if (ship && !isProbe(ui.job) && ui.job !== 'post' && (ui.job === 'settle' || colonyOf(st, to.id) || st.voyages?.some((r) => r.to === to.id && r.job === 'settle'))) ui.trial.life = lifelineOf(state, st, home, to, style, { job: ui.job, fit: ship, load });
      ui.risk = false;
      again();
    }, 40);
  }, 'settle-try', bad ? 'bu hedefe yerleşilemez' : !hasTech(st, 'C_ORBIT') ? 'Yörünge prensibi araştırılmalı' : ui.trial?.busy ? 'deneniyor' : null);
  // An older trial stays readable; the hour it was flown in does not change the choice.
  const t = ui.trial;
  if (t?.busy) el(s, 'p', 'hint', 'Yol uçularak deneniyor…', 'settle-trial').setAttribute('aria-live', 'polite');
  const able = t?.hands?.filter((h) => !h.no) ?? [];
  const hand = able.find((h) => h.id === ui.hand);
  if (t?.why && !hand) techLinks(el(s, 'p', 'vp-warn', `✗ ${t.why}`, 'settle-trial'), t.why);
  if (t?.hands?.length) {
    head('Araç', !!hand || !!t.fit);
    const row = el(s, 'div', 'lp-row', '', 'settle-hands');
    const pick = (id: Id | null, text: string, aria: string, why: string | null = null) => {
      const b = button(row, text, aria, () => {
        ui.hand = id;
        ui.risk = false;
        again();
      }, 'settle-hand', why);
      b.dataset.craft = String(id ?? 'new');
      chosen(b, (hand?.id ?? null) === id);
    };
    for (const h of able) pick(h.id, `${h.name} #${h.id} · ${h.up ? (h.at === to.id ? 'orada' : 'uçuşta') : 'hazır'}`, `${h.name}: ${h.up ? 'uçuştaki araç' : 'hazır bekleyen araç'}`);
    pick(null, 'Yeni araç yap', 'Bu iş için yeni araç yap', t.fit ? null : (t.why ?? 'uygun tasarım yok'));
    const no = t.hands.filter((h) => h.no);
    for (const h of no.slice(0, 3)) el(s, 'small', 'hint', `${h.name} #${h.id} gidemez: ${h.no}`, 'settle-hand-no');
    if (no.length > 3) el(s, 'small', 'hint', `+${no.length - 3} araç daha gidemez`);
  }
  if (t?.life) {
    const l = t.life;
    renderLifeline(s, l, ui.job === 'settle' ? 'settle' : 'supply');
    const fuller = { food: Math.min(Math.ceil((t.load!.food + l.lack.food) / 100) * 100, Math.floor(col.food)), liquid: Math.min(Math.ceil((t.load!.liquid + l.lack.liquid) / 50) * 50, Math.floor(solventKg(col) / LIQUID_KG)) };
    if (ui.job === 'supply' && (l.lack.food || l.lack.liquid)) button(el(s, 'div', 'lp-row'), 'Eksiği bu gemiye yüklemeyi dene', 'Kumanya ve sıvıyı ihtiyaca çıkar; gemi kaldıramazsa deneme söyler', set(fuller), 'life-fill', fuller.food <= t.load!.food && fuller.liquid <= t.load!.liquid ? 'evde bu kadar yok' : null);
  }
  if (hand && t?.load) handPlan(s, c, st, home, col, to, hand, t.load, send);
  else if (t?.fit && t.load) plan(s, c, st, home, col, to, t.fit, t.load, send);
  close(s, ui, again);
}
const oreText = (x: SiteLook): string => (x.ores.length ? x.ores.slice(0, 2).map((o) => `${low(o.res)}${o.locked ? ' (kilitli)' : ''}`).join(', ') : x.sign ? 'cevher belirtisi' : '');

/** The agreement to a costly trip, and the one button that starts it. */
function agree(s: HTMLElement, box: HTMLElement, c: SpaceCtx, to: Body, start: () => boolean, no: string | null): void {
  const ui = c.ui.settle;
  const l = el(box, 'label', 'mine-check');
  const i = el(l, 'input', '', '', 'settle-risk');
  i.type = 'checkbox';
  i.checked = ui.risk;
  l.append(' Dönüşü olmayan yolu ve kayıp riskini onaylıyorum');
  i.onchange = () => {
    ui.risk = i.checked;
    c.rerender();
  };
  const go = el(s, 'div', 'lp-row');
  button(go, 'Seferi başlat', `${to.name} seferini başlat`, () => {
    // Once per tap: the form is gone before a second one can land.
    if (!start()) return;
    Object.assign(ui, newSettleUi(), { grow: ui.grow, windows: ui.windows, open: true });
    c.rerender();
  }, 'settle-start', no ?? (ui.risk ? null : 'önce riski onaylayın'));
}
/** How a probe gets on there: it stays, and its light. */
function probeLines(p: (text: string, role?: string, cls?: string) => void, state: GameState, job: Job, q: { capWh: number; useW: number; sunW: number; coreW: number }, home: Body, to: Body, days: number): void {
  const h = powerHours(state, q, home, to);
  p(`Elektrik: ${num(q.capWh)} Wh pil${q.sunW ? `, güneşte ${num(q.sunW)} W` : ''}${q.coreW ? `, çekirdekten ${num(q.coreW)} W` : ''}, kullanım ${num(q.useW)} W: ${h === Infinity ? 'yolda kendini besler' : `yolda en çok ${span(h)} (yol ${num(days, 1)} gün)`}`, 'settle-power', h !== Infinity && h < 24 * days + 12 ? 'vp-warn' : 'hint');
  p(job === 'orbit' ? 'Tek yön: sonda orada yörüngede kalır.' : 'Tek yön: sonda indiği yerde kalır.', 'settle-oneway', 'vp-warn');
}
/** A trip with a craft that is there: nothing is built, only what it still lacks is brought. */
function handPlan(s: HTMLElement, c: SpaceCtx, st: PoliticalState, home: Body, col: Colony, to: Body, h: Hand, load: VoyageLoad, send: (...cmds: Command[]) => boolean): void {
  const { state } = c;
  const ui = c.ui.settle;
  const yard = col.yard?.ready.find((x) => x.id === h.id);
  const unit = state.units.find((x) => x.id === h.id);
  const craft = yard?.craft ?? unit?.craft;
  if (!craft) return;
  const q = spaceStats(craft.look, craft.look.q);
  const box = el(s, 'section', 'mine-compare', '', 'settle-plan');
  const p = (text: string, role = '', cls = 'hint') => void el(box, 'small', cls, text, role);
  p(`✓ ${h.name} #${h.id} · yol ${span(h.hours ?? 0)}${h.waitH ? ` · uygun pencere ${span(h.waitH)} sonra` : ''} · sonunda ${num(h.leftKg ?? 0)} kg itici kalır`, 'settle-trial', 'sp-ok');
  p(h.up ? `Yeni araç yapılmaz: ${findBody(state, h.at)?.name ?? '?'} yörüngesindeki araç gider.` : `Yeni araç yapılmaz: s${yard!.sector} sektöründe hazır bekleyen araç gider.`, 'settle-reuse', 'sp-ok');
  if (isProbe(ui.job)) probeLines(p, state, ui.job, q, home, to, (h.hours ?? 0) / 24);
  else {
    p('Tek yön: bu araç geri dönmez.', 'settle-oneway', 'vp-warn');
    p(`Evden: ${packText(load)}`, 'settle-from');
  }
  if (yard) {
    const lack = Math.max(0, Math.floor(q.tankKg / 1000) - Math.floor(yard.fuelKg / 1000));
    if (q.burns) costRow(box, 'Depoya doldurulacak itici', lack ? { [q.burns]: lack } : {}, col.stock, 'settle-fuel');
    padLine(p, st, home, yard.sector);
  }
  agree(s, box, c, to, () => send({ type: 'voyage', op: 'start', job: ui.job, from: home.id, to: to.id, bp: craft.bp, craft: h.id, ...(ui.sector === null || ui.job === 'orbit' ? {} : { sector: ui.sector }), folk: load.folk, food: load.food, liquid: load.liquid, cargo: { ...load.cargo }, risk: true }), null);
}
/** The ship behind a craft that is there, as the reckoning of its passengers' life wants it. */
function handShip(state: GameState, st: PoliticalState, home: Body, h: Hand): Pick<FerryFit, 't' | 'hours' | 'waitH'> | null {
  const look = colonyOf(st, home.id)?.yard?.ready.find((x) => x.id === h.id)?.craft?.look;
  return look ? { t: look as unknown as FerryFit['t'], hours: h.hours ?? 0, waitH: h.waitH ?? 0 } : null;
}
function padLine(p: (text: string, role?: string, cls?: string) => void, st: PoliticalState, home: Body, at?: number): void {
  const pads = home.sectors.filter((q) => q.owner === st.id && q.buildings.launchpad);
  const good = pads.find((q) => q.index === at && !padIssue(st, home, q)) ?? pads.find((q) => !padIssue(st, home, q));
  p(good ? `Kalkış: s${good.index} rampası${at !== undefined && at !== good.index ? ' (araç oraya taşınır)' : ''}` : pads.length ? `Kalkış: rampa çalışmıyor: ${padIssue(st, home, pads[0]!)}` : 'Kalkış: rampa yok', 'settle-pad', good ? 'hint' : 'vp-warn');
}

/** What the trial found: the ship, the way, the reserve, the real price and what each end is left with; then the order itself. */
function plan(s: HTMLElement, c: SpaceCtx, st: PoliticalState, home: Body, col: Colony, to: Body, fit: FerryFit, load: VoyageLoad, send: (...cmds: Command[]) => boolean): void {
  const { state } = c;
  const ui = c.ui.settle;
  const style = styleOf(st);
  const look = { ...fit.t, style };
  const q = spaceStats(look);
  const box = el(s, 'section', 'mine-compare', '', 'settle-plan');
  const p = (text: string, role = '', cls = 'hint') => el(box, 'small', cls, text, role);
  const probe = isProbe(ui.job);
  p(`✓ ${TEMPLATE_LABEL[fit.t.id]} · yol ${span(fit.hours)}${fit.waitH > 0 ? ` · uygun pencere ${span(fit.waitH)} sonra: araç o zamana kadar evde bekler` : ''} · ${ui.job === 'orbit' ? 'yörüngede' : 'inişten sonra'} ${num(fit.leftKg)} kg itici kalır`, 'settle-trial', 'sp-ok');
  if (probe) probeLines(p, state, ui.job, q, home, to, fit.hours / 24);
  else p('Tek yön: bu gemi geri dönmez.', 'settle-oneway', 'vp-warn');
  if (load.folk) {
    const days = lifeDaysOf(q.lifeDays, mouths({ crew: 0, folk: load.folk, living: q.living }), load);
    p(`Yaşam desteği ${num(days)} gün, yol ${num(fit.hours / 24, 1)} gün: yedek ${num(days - fit.hours / 24)} gün`, 'settle-life');
    const all = mouths({ crew: 0, folk: load.folk, living: q.living }) * q.lifeDays;
    p(`Evden: ${load.folk} kişi · kabin için ${kgText(all * RATION_KG)} besin ve ${kgText(cabinLiquidKg(all))} sıvı (${num(all)} kişi-gün; döngü sıvının beşte dördünü geri kazanır)${q.living ? ', canlı gemininki içinde' : ''} · ambara ${[larderText(load), loadText(load.cargo)].filter(Boolean).join(' · ') || 'yük yok'}`, 'settle-from');
  } else if (!probe) p(`Evden: ${packText(load)}${q.living ? ` · canlı geminin kendisi için ${kgText(q.storesKg)} besin ve sıvı` : ''}`, 'settle-from');
  const people = aboardKg({ crew: 0, folk: load.folk, living: q.living }, q.lifeDays);
  p(`Kalkışta ağırlık: gemi ${kgText(q.dryKg)} · itici ${kgText(q.tankKg)} · ${load.folk ? `${load.folk} yolcu ${kgText(load.folk * FOLK_KG)} · ` : ''}${people ? `kabin kumanyası ${kgText(people - load.folk * FOLK_KG)} · ` : ''}ambar ${kgText(holdKg({ cargo: load.cargo, larder: { food: load.food, liquid: load.liquid } }))}`, 'settle-mass');
  const there = colonyOf(st, to.id);
  if (!probe) p(there ? `Orada bugün: ${kgText(there.food * RATION_KG)} besin, ${kgText(solventKg(there))} sıvı${pairs(load.cargo).map(([m]) => `, ${num(handOf(there, m))} t ${low(m)}`).join('')}` : 'Orada bugün: hiçbir şey yok', 'settle-there');
  if (!there && ui.job === 'supply') p('Yerleşimciler henüz yolda: bu araç onlardan sonra kalkar, erken varırsa yörüngede bekler.', 'settle-ahead');
  else if (load.folk && to.orbit?.parentId !== home.id) p('Başka gezegene pencere seyrek açılır: ilk ikmali sefer başlar başlamaz, aynı pencere için hazırlayın.', 'settle-ahead', 'vp-warn');
  if (load.folk && !there && to.orbit?.parentId !== home.id && !seenClose(state, st, to)) {
    p(`${to.name} yalnız uzaktan haritalandı: karoların sahibi bilinmiyor. Başkasının karosuna inen kit kurulamaz ve yolcular orada kalır. Önce yörünge sondası gönderin.`, 'settle-blind', 'vp-warn');
    button(el(s, 'div', 'lp-row'), 'Önce sonda gönder…', `${to.name} için yörünge sondası seferi kur`, () => {
      Object.assign(ui, { job: 'orbit', to: to.id, sector: null, load: null, trial: null, hand: undefined, risk: false });
      c.rerender();
    }, 'settle-scout');
  }
  const f = campFig(kitPart(look) ?? undefined);
  if (f?.beds) p(there ? `Bu kit ${f.beds} yatak ve ${f.roomT} t depo ekler: doğuma ve komşu karoya yer açar.` : `İlk kit ${f.beds} yatak ve ${f.roomT} t depo verir; bu ${f.beds} kişiyle doludur. Doğum ve komşu karo (${num(sumOf(claimCost(state, st.id)))} t malzeme) için sonra ikinci bir habitat seferi gerekir.`, 'settle-grow');
  if (f) p(`Kurulum: ${num(f.work)} iş-saat; robotlar${load.folk ? ` ve ${load.folk} kişi` : ''} ile en az ${span(f.work / (f.hands + load.folk))}, enerji azsa daha uzun`, 'settle-setup');
  const shops = spaceSites(st, home, col, q.cost, style);
  const shop = shops.find((x) => !x.shopIssue);
  p(shop ? `Yapım: s${shop.sector} tesisi` : `Yapım: ${shops[0]?.shopIssue ?? 'tesis yok'}`, 'settle-shop', shop ? 'hint' : 'vp-warn');
  padLine(p, st, home);
  costRow(box, `${probe ? 'Sonda' : 'Gemi'} (${num(q.work)} iş-saat, ${num(q.tankKg / 1000)} t itici)`, q.cost, col.stock, 'settle-cost');
  const name = `${JOB_LABEL[ui.job]} ${probe ? 'sondası' : 'gemisi'} ${fit.size + 1}`;
  const same = allDesigns(st.vehicles!).find((b) => b.cls === 'space' && b.tpl === fit.t.id && b.style === style && JSON.stringify([b.parts, b.pieces?.map((x) => x.part)]) === JSON.stringify([fit.t.parts, fit.t.pieces?.map((x) => x.part)]));
  agree(s, box, c, to, () => {
    const taken = new Set(allDesigns(st.vehicles!).map((b) => b.name.toLowerCase()));
    let label = name;
    for (let k = 2; taken.has(label.toLowerCase()); k++) label = `${name} · ${k}`;
    const design: Command = { type: 'vehicle', op: 'design', name: label, cls: 'space', role: 'scout', parts: { ...fit.t.parts }, ...(fit.t.mats ? { mats: { ...fit.t.mats } } : {}), tpl: fit.t.id, ...(fit.t.pieces ? { pieces: structuredClone(fit.t.pieces) } : {}) } as Command;
    const start: Command = { type: 'voyage', op: 'start', job: ui.job, from: home.id, to: to.id, bp: same?.id ?? st.vehicles!.nextId, ...(ui.sector === null || ui.job === 'orbit' ? {} : { sector: ui.sector }), folk: load.folk, food: load.food, liquid: load.liquid, cargo: { ...load.cargo }, risk: true };
    return send(...(same ? [start] : [design, start]));
  }, ui.job === 'supply' && !load.folk && !load.food && !load.liquid && !pairs(load.cargo).length ? 'yük boş: orada her şey dolu, isterseniz yükü elle artırın' : null);
}
function close(s: HTMLElement, ui: SettleUi, again: () => void): void {
  button(s, 'Vazgeç', 'Formu kapat', () => {
    Object.assign(ui, newSettleUi(), { grow: ui.grow, windows: ui.windows, open: true });
    again();
  }, 'settle-close');
}
/** What the outer screen shows on the way in: how many places, how many voyages wait. */
export function settleHint(state: GameState, st: PoliticalState): string {
  const far = st.life!.colonies.filter((x) => x !== homeColony(state, st)).length;
  const n = st.voyages?.length ?? 0;
  const waits = st.voyages?.filter((r) => r.wait).length ?? 0;
  return [far ? `${far} yer` : '', n ? `${n} sefer` : '', waits ? `${waits} bekliyor` : ''].filter(Boolean).join(', ');
}

// ------------------------------------------------------------------- the same orders where the player stands: craft and tile

/** A landed craft that brought a kit, settlers or stores: set it up, or bring what is aboard ashore. Returns whether it drew anything. */
export function renderLanded(box: HTMLElement, state: GameState, owner: Id, u: Unit, submit: SpaceCtx['submit']): boolean {
  const st = state.states.find((x) => x.id === owner)!;
  const s = u.spaceflight;
  if (!s?.landed || !u.craft || !st.life) return false;
  const body = findBody(state, u.bodyId)!;
  const part = kitPart(u.craft.look);
  const mine = body.sectors[s.landed.sector]?.owner === owner && !!colonyOf(st, body.id);
  const { work } = u.craft;
  const aboard = { folk: s.kit?.folk ?? 0, food: u.craft.larder?.food ?? 0, liquid: u.craft.larder?.liquid ?? 0, cargo: u.craft.cargo ?? {} };
  const full = aboard.folk > 0 || aboard.food > 0 || aboard.liquid > 0 || pairs(aboard.cargo).length > 0;
  if (!part && !(mine && full) && work?.op !== 'stow') return false;
  const sec = el(box, 'section', 'mine-work', '', 'landed-kit');
  const send = (cmd: Command) => submit({ issuer: owner, cmd });
  if (full) el(sec, 'p', '', `Araçta: ${packText(aboard)}`, 'landed-aboard');
  if (st.voyages?.some((r) => r.craft === u.id)) {
    el(sec, 'small', 'hint', 'Bu aracı sefer emri yürütüyor.', 'landed-run');
    button(sec, 'Seferi aç ›', 'Yerleşimler ve seferler', () => goTo({ to: 'settle' }), 'landed-open');
  }
  if (work?.op === 'found') {
    const f = campFig(part ?? undefined);
    const p = el(sec, 'p', work.wait ? 'vp-warn' : 'hint', `Kit kuruluyor · %${f ? num((100 * work.done) / f.work) : '0'}${work.wait ? ` — ${work.wait}` : ''}`, 'landed-found');
    p.setAttribute('aria-live', 'polite');
    if (f) {
      const bar = el(sec, 'progress');
      bar.max = f.work;
      bar.value = work.done;
    }
    button(sec, 'Kurulumu durdur', 'Kurulumu durdur; insanlar ve kit araçta kalır', () => send({ type: 'settle', op: 'halt', unitId: u.id }), 'landed-halt');
  } else if (part) {
    const cmd: Command = { type: 'settle', op: 'found', unitId: u.id };
    const why = settleIssue(state, owner, cmd);
    button(sec, campFig(part)?.kind === 'home' ? 'Yerleşimi kur' : 'Karakolu kur', 'Kiti bu karoda kurmaya başla: gerçek iş ve elektrik ister', () => send(cmd), 'landed-go', why);
    if (why) techLinks(el(sec, 'small', 'vp-warn', why, 'landed-why'), why);
  }
  if (work?.op === 'stow') el(sec, 'p', work.wait ? 'vp-warn' : 'hint', `Yük boşaltılıyor${work.wait ? ` — ${work.wait}` : ''}`, 'landed-stow-now').setAttribute('aria-live', 'polite');
  else if (mine && full && work?.op !== 'found') {
    const cmd: Command = { type: 'settle', op: 'stow', unitId: u.id, folk: 0, food: 0, liquid: 0, cargo: {} };
    button(sec, 'İndir ve boşalt', 'Yolcuları ve yükü yerleşime indir', () => send(cmd), 'landed-stow', settleIssue(state, owner, cmd));
  }
  return !!part || work?.op === 'found' || work?.op === 'stow';
}

/** The tile card: how this people would do here, and the way to a voyage; on an own tile with a kit, its orders. */
export function tileSettle(state: GameState, st: PoliticalState, body: Body, sector: number): { text: string; no: string | null } | null {
  if (!st.life || body.kind === 'star' || homeColony(state, st)?.bodyId === body.id) return null;
  const x = siteLook(state, st, body, sector, kitOfStyle(styleOf(st), 'home'));
  return { text: [`${FIT_LABEL[habitatOf(state, st, body, styleOf(st)).fit]}`, ...x.facts.map((f) => `${f.k}: ${f.v}`), ...(x.no ? [x.no] : [])].join('\n'), no: x.no };
}
