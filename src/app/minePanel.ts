/**
 * ASTEROİT-1 D: the runs that fetch ore from small bodies, on one screen: which are under way and what each waits for, and a new
 * one set up in the order it is thought: where to, what is known there, with which craft, which ore, unloaded where. The trial
 * flies the way there and back beforehand; the order itself is one ordinary command.
 */
import { isSmall } from '../sim/approach';
import { validateCommand, type Command } from '../sim/commands';
import { TEMPLATE_LABEL } from '../sim/design';
import { MATERIAL_LABEL } from '../sim/economy';
import { abilityOf, forStones, LOAD_T, offers, type Offer } from '../sim/missionFit';
import { loadFor, planFor, returnOf, softLoad, targets } from '../sim/missionOrders';
import { pickLode, runIssue, RUNS_MAX, type MineRun, type RunCommand } from '../sim/mineRuns';
import { findBody } from '../sim/orbit';
import { oreNeeds, plentyAtHome } from '../sim/oreSupply';
import { hasTech } from '../sim/researchState';
import { skyLevel } from '../sim/sky';
import { familyName } from '../sim/smallBodies';
import { spaceStats, spaceTemplates } from '../sim/spaceDesign';
import { holdT, lodesAt, nextScan, tonnesIn, type Lode } from '../sim/spaceMining';
import { parkingKm } from '../sim/transfer';
import { drillPower, tripCost } from '../sim/tripCost';
import { RESOURCES, type Body, type Colony, type GameState, type Id, type PoliticalState, type Resource, type VehicleLook } from '../sim/types';
import { allDesigns, spaceDesigns, styleOf } from '../sim/vehicles';
import { clearRoom, type ReadyCraft } from '../sim/yard';
import { AU_KM } from '../sim/worldgen';
import { goTo, techLink, techLinks } from './materialLink';
import { againLine, costLine, homeLine, thereLine } from './mineCompare';
import { cargoText, lodeText, signText } from './mineWork';
import { craftName } from './orbitPanel';
import type { SpaceCtx } from './spacePanel';

export interface MineUi {
  open: boolean;
  /** The form of a new run is open. */
  form: boolean;
  to: Id | null;
  craft: Id | null;
  /** Wanted ore (null: what is lacked most), tile to unload at (null: the best), least load (t). */
  res: Resource | null;
  site: number | null;
  minT: number;
  repeat: boolean;
  oneWay: boolean;
  msg: string | null;
  /** The ready craft tried for the body, and the chosen craft's own trial. */
  tried: { key: string; list: Offer[] } | null;
  check: { key: string; ok: boolean; text: string; /** What the trial flight would bring home (t). */ loadT?: number } | null;
}
export const newMineUi = (): MineUi => ({ open: false, form: false, to: null, craft: null, res: null, site: null, minT: 1, repeat: true, oneWay: false, msg: null, tried: null, check: null });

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
const low = (m: Resource): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
const days = (h: number): string => (h < 48 ? `~${Math.max(1, Math.round(h))} sa` : `~${num(h / 24, 1)} gün`);

/** How far a small body is, in the words of its orbit. */
export function placeText(state: GameState, b: Body, home: Body): string {
  const up = b.orbit?.parentId;
  if (up == null) return `yıldızdan ${num(b.orbit!.radiusKm / AU_KM, 2)} AB`;
  return up === home.id ? `yanı başınızda: ${num(b.orbit!.radiusKm)} km` : `${findBody(state, up)?.name ?? '?'} çevresinde`;
}
/** What was read there: tiles and the ore found, the largest first. */
function known(state: GameState, st: PoliticalState, b: Body): { read: number; lodes: Lode[] } {
  const by = new Map<Id, Lode>();
  let read = 0;
  for (const q of b.sectors) {
    if (nextScan(st, b, q.index) === 'surface') continue;
    read++;
    for (const l of lodesAt(state, st, b, q.index)) if (!by.has(l.vein)) by.set(l.vein, l);
  }
  return { read, lodes: [...by.values()].sort((a, c) => Number(!!a.lock) - Number(!!c.lock) || c.tonnes - a.tonnes) };
}

export function renderMines(root: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, col: Colony): void {
  const { state, viewer } = c;
  const ui = c.ui.mine;
  const bar = el(root, 'div', 'lp-row');
  button(bar, '‹ Uzay', 'Uzay aracı ekranına dön', () => {
    ui.open = false;
    c.rerender();
  }, 'mines-back');
  el(bar, 'b', '', 'Asteroit maden görevleri');
  const send = (cmd: RunCommand): boolean => {
    const v = validateCommand(state, { issuer: viewer, cmd });
    ui.msg = v.ok ? null : v.reason;
    if (v.ok) c.submit({ issuer: viewer, cmd });
    c.rerender();
    return v.ok;
  };
  if (ui.msg) el(root, 'p', 'hint vp-msg', `Reddedildi: ${ui.msg}`, 'mines-msg');
  if (!hasTech(st, 'C_ASTEROID')) {
    const p = el(root, 'p', 'vp-warn', 'Kilitli: küçük bir gövdede tutunup kazmak ayrı bir araştırmadır. ', 'mines-locked');
    techLink(p, 'C_ASTEROID');
  }
  for (const r of st.runs ?? []) run(root, c, st, r, send);
  if (!st.runs?.length && !ui.form) el(root, 'p', 'hint', 'Süren görev yok. Araç asteroide gider, zemini okur, kazar, yükle döner ve cevheri kendi deponuza boşaltır; teslim ancak o zaman sayılır.', 'mines-none');
  if (!ui.form) {
    button(root, 'Yeni maden görevi…', 'Yeni görev kur', () => {
      ui.form = true;
      c.rerender();
    }, 'mines-new', (st.runs?.length ?? 0) >= RUNS_MAX ? `en çok ${RUNS_MAX} görev` : null);
    return;
  }
  form(el(root, 'section', 'sp-step', '', 'mines-form'), c, st, body, col, send);
}

function run(root: HTMLElement, c: SpaceCtx, st: PoliticalState, r: MineRun, send: (cmd: RunCommand) => boolean): void {
  const { state } = c;
  const to = findBody(state, r.to);
  const unit = state.units.find((u) => u.id === r.craft && u.owner === st.id);
  const ready = st.life?.colonies.flatMap((x) => x.yard?.ready ?? []).find((x) => x.id === r.craft);
  const box = el(root, 'section', 'sp-step mine-run', '', 'mine-run');
  box.dataset.run = String(r.id);
  el(box, 'h4', '', `${to?.name ?? '?'} · ${unit ? craftName(unit) : ready?.craft ? `${ready.craft.name} #${ready.id}` : `araç #${r.craft}`}`);
  const bad = !!r.wait && !r.paused;
  const note = el(box, 'p', bad ? 'vp-warn' : 'hint', `${r.paused ? '❚❚ Duraklatıldı' : bad ? '⚠ Bekliyor' : '▸'}${r.paused && !r.note ? '' : ` ${r.paused ? '· ' : ''}${r.note ?? 'başlıyor'}`}`, 'mine-run-note');
  note.setAttribute('aria-live', 'polite');
  if (bad) techLinks(note, r.note);
  const cargo = unit?.craft?.cargo ?? ready?.craft?.cargo ?? {};
  const facts = [
    r.res ? `cevher: ${low(r.res)}` : 'cevher: en çok eksik olan',
    tonnesIn(cargo) ? `bölmede ${cargoText(cargo)}` : null,
    r.cap !== undefined ? `dönüşte en çok ${r.cap} t` : null,
    `asgari ${r.minT} t`,
    r.site === undefined ? 'boşaltma: yer olan karo' : `boşaltma: s${r.site}`,
    r.repeat ? 'tekrarlı' : 'tek sefer',
    r.oneWay ? 'TEK YÖN' : null,
  ];
  el(box, 'p', '', facts.filter(Boolean).join(' · '), 'mine-run-facts');
  el(box, 'p', '', `Depoya giren: ${r.trips} sefer, ${num(r.t)} t`, 'mine-run-sum');
  const row = el(box, 'div', 'lp-row');
  if (r.paused) button(row, 'Sürdür', 'Görevi sürdür', () => void send({ type: 'run', op: 'resume', run: r.id }), 'mine-run-resume');
  else button(row, 'Duraklat', 'Görevi duraklat: araç bulunduğu yerde ve süren emrinde kalır', () => void send({ type: 'run', op: 'pause', run: r.id }), 'mine-run-pause');
  const again = button(row, r.repeat ? 'Tekrar: açık' : 'Tekrar: kapalı', r.repeat ? 'Bu seferden sonra bitir' : 'Sefer bitince yeniden gönder', () => void send({ type: 'run', op: 'repeat', run: r.id, on: !r.repeat }), 'mine-run-repeat');
  again.setAttribute('aria-pressed', String(!!r.repeat));
  again.classList.toggle('active', !!r.repeat);
  button(row, 'Görevi bırak', 'Görevi iptal et: araç ve yükü bulunduğu yerde size kalır', () => void send({ type: 'run', op: 'cancel', run: r.id }), 'mine-run-cancel');
  if (unit) button(row, 'Araca git ›', `${craftName(unit)} uçuş kartı`, () => c.focus(unit.id), 'mine-run-craft');
  if (to) button(row, 'Asteroit ›', `${to.name} cismine git`, () => goTo({ to: 'body', bodyId: to.id }), 'mine-run-body');
  if (bad && /rampa|kademe|itici|malzeme|tesis/.test(r.note ?? '')) button(row, 'Tersane ›', 'Rampa, atölye ve hazır araçlar', () => {
    c.ui.mine.open = false;
    c.rerender();
  }, 'mine-run-yard');
}

/** Craft that could be sent: they hold on, and carry a drill or a scanner; those in the yard first, then those in flight. */
interface Sendable {
  id: Id;
  name: string;
  hold: number;
  digs: boolean;
  where: string;
  ready?: ReadyCraft;
}
function sendable(state: GameState, st: PoliticalState, col: Colony): Sendable[] {
  const free = (id: Id) => !st.runs?.some((r) => r.craft === id);
  const out: Sendable[] = [];
  for (const r of col.yard?.ready ?? []) if (r.craft && r.kit?.anchorN && (r.kit.drill || r.kit.scanW) && free(r.id)) out.push({ id: r.id, name: `${r.craft.name} #${r.id}`, hold: holdT({ craft: r.craft }), digs: !!r.kit.drill, where: `s${r.sector} · hazır`, ready: r });
  for (const u of state.units) {
    const kit = u.spaceflight?.kit;
    if (u.owner !== st.id || !u.craft || !kit?.anchorN || !(kit.drill || kit.scanW) || u.spaceflight!.impact || !free(u.id)) continue;
    out.push({ id: u.id, name: craftName(u), hold: holdT(u), digs: !!kit.drill, where: `${findBody(state, u.bodyId)?.name ?? '?'} · uçuşta` });
  }
  return out;
}

function form(s: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, col: Colony, send: (cmd: RunCommand) => boolean): void {
  const { state, viewer } = c;
  const ui = c.ui.mine;
  const again = () => c.rerender();
  const head = (n: number, text: string, done: boolean) => el(s, 'h4', '', `${done ? '✓' : n} · ${text}`);

  // 1: where to. Only bodies whose orbit this state has measured; of the others it only knows that something is there.
  const near = (b: Body) => (b.orbit?.parentId === body.id ? 0 : b.orbit?.parentId == null ? 1 : 2);
  const list = targets(state, st).filter(isSmall).sort((a, b) => near(a) - near(b) || a.orbit!.radiusKm - b.orbit!.radiusKm || a.id - b.id);
  if (ui.to !== null && !list.some((b) => b.id === ui.to)) ui.to = null;
  head(1, 'Hedef asteroit', ui.to !== null);
  const loose = state.bodies.filter((b) => isSmall(b) && [1, 2].includes(skyLevel(st, b))).length;
  if (!list.length) el(s, 'p', 'vp-warn', loose ? `${loose} asteroit görüldü ama yörüngesi henüz ölçülmedi: gözlemevi ölçünce gidilebilir.` : 'Bilinen bir asteroit yok. Gözlemevi bulur ve yörüngesini ölçer; yakında hiç olmayabilir.', 'mines-no-target');
  const row = el(s, 'div', 'lp-row');
  for (const b of list.slice(0, 12)) {
    const k = button(row, b.name, `${b.name}: ${familyName(b)}, ${placeText(state, b, body)}`, () => {
      ui.to = b.id;
      ui.res = null;
      ui.check = null;
      again();
    }, 'mines-target');
    k.dataset.body = String(b.id);
    k.classList.toggle('active', ui.to === b.id);
    k.setAttribute('aria-pressed', String(ui.to === b.id));
  }
  button(row, 'Gökyüzü ›', 'Bilinen cisimler ve gözlemevleri', () => goTo({ to: 'sky', bodyId: ui.to }), 'mines-sky');
  const to = list.find((b) => b.id === ui.to);
  if (!to) return close(s, ui, again);
  const seen = known(state, st, to);
  el(s, 'p', '', `${familyName(to)} · yarıçap ${num(to.radiusKm, 1)} km · ${placeText(state, to, body)}`, 'mines-about');
  if (!seen.read) el(s, 'p', 'hint', 'Zemini okunmadı: cevheri belirsiz. Giden araç önce yörüngeden tarar, belirti olan karoya tutunur, yerinde okur, sonra kazar.', 'mines-unread');
  else {
    el(s, 'p', 'hint', `${seen.read}/${to.sectors.length} karo okundu${seen.lodes.length ? ':' : ': yatak bulunmadı.'}`, 'mines-read');
    for (const l of seen.lodes.slice(0, 5)) {
      const p = el(s, 'small', l.lock ? 'hint mine-lode' : 'mine-lode', `${lodeText(l)}${l.lock ? ` — ${l.lock}` : ''}`, 'mines-lode');
      techLinks(p, l.lock);
    }
  }
  const signs = signText(state, st, to);
  if (signs) el(s, 'p', 'hint', signs, 'mines-signs');

  // 2: with what.
  const crafts = sendable(state, st, col);
  if (!crafts.some((x) => x.id === ui.craft)) ui.craft = crafts[0]?.id ?? null;
  const craft = crafts.find((x) => x.id === ui.craft);
  head(2, 'Araç', !!craft);
  const cr = el(s, 'div', 'lp-row');
  for (const x of crafts) {
    const k = button(cr, x.name, `${x.name}: ${x.where}${x.digs ? `, ${x.hold} t bölme` : ', yalnız tarar'}`, () => {
      ui.craft = x.id;
      ui.check = null;
      again();
    }, 'mines-craft');
    k.dataset.craft = String(x.id);
    k.classList.toggle('active', x.id === ui.craft);
    k.setAttribute('aria-pressed', String(x.id === ui.craft));
  }
  if (craft) el(s, 'p', 'hint', `${craft.where} · ${craft.digs ? `kazar, ${craft.hold} t taşır` : 'zemini okur, cevher taşımaz'}`, 'mines-craft-line');
  advise(s, c, st, body, to, !craft);
  if (!craft) return close(s, ui, again);

  // 3: what, where, how much.
  head(3, craft.digs ? 'Cevher ve teslim' : 'Tarama', true);
  const pick = <T extends string>(label: string, role: string, opts: [T, string, boolean?][], now: T, set: (v: T) => void) => {
    const l = el(s, 'label', 'mine-pick', label);
    const q = el(l, 'select', '', '', role);
    for (const [v, text, off] of opts) {
      const o = el(q, 'option', '', text);
      o.value = v;
      o.selected = v === now;
      o.disabled = !!off;
    }
    q.onchange = () => {
      set(q.value as T);
      again();
    };
  };
  if (craft.digs) {
    const locked = new Map(seen.lodes.map((l) => [l.res, l.lock] as const));
    const there = [...new Set(seen.lodes.map((l) => l.res))];
    if (ui.res && locked.get(ui.res)) ui.res = null;
    pick('Cevher', 'mines-res', [
      ['', 'Otomatik: kolonide en çok eksik olan'],
      ...there.map((r): [string, string, boolean] => [r, `${MATERIAL_LABEL[r]}${locked.get(r) ? ' (kilitli)' : ' · okundu'}`, !!locked.get(r)]),
      ...(seen.read < to.sectors.length ? RESOURCES.filter((r) => r !== 'water' && !there.includes(r)).map((r): [string, string] => [r, `${MATERIAL_LABEL[r]} · orada görülmedi`]) : []),
    ], ui.res ?? '', (v) => (ui.res = (v || null) as Resource | null));
    const own = body.sectors.filter((q) => q.owner === st.id).map((q) => ({ i: q.index, room: clearRoom(st, body, col, q.index) })).sort((a, b) => b.room - a.room || a.i - b.i);
    if (ui.site !== null && !own.some((q) => q.i === ui.site)) ui.site = null;
    pick('Boşaltma', 'mines-site', [['', 'Otomatik: deposunda yer olan karo'], ...own.map((q): [string, string] => [String(q.i), `s${q.i} · ${num(q.room)} t yer`])], ui.site === null ? '' : String(ui.site), (v) => (ui.site = v ? Number(v) : null));
    ui.minT = Math.max(1, Math.min(craft.hold, ui.minT));
    const l = el(s, 'div', 'lp-row mine-pick', 'Asgari yük');
    const shift = (d: number) => () => {
      ui.minT += d;
      again();
    };
    button(l, '−', 'Asgari yükü azalt', shift(-1), 'mines-min-less', ui.minT <= 1 ? 'en az 1 t' : null);
    el(l, 'b', '', `${ui.minT} t`, 'mines-min');
    button(l, '+', 'Asgari yükü artır', shift(1), 'mines-min-more', ui.minT >= craft.hold ? 'bölme bu kadar' : null);
  }
  const box = (text: string, role: string, on: boolean, set: (v: boolean) => void) => {
    const l = el(s, 'label', 'mine-check');
    const i = el(l, 'input', '', '', role);
    i.type = 'checkbox';
    i.checked = on;
    l.append(` ${text}`);
    i.onchange = () => {
      set(i.checked);
      again();
    };
  };
  if (craft.digs) box('Tekrarla: her teslimden sonra yeniden gönder (kademe ve itici yeniden ödenir)', 'mines-repeat', ui.repeat, (v) => (ui.repeat = v));
  box('Tek yön: araç dönmeyebilir, bunu onaylıyorum', 'mines-oneway', ui.oneWay, (v) => (ui.oneWay = v));

  // 4: flown beforehand.
  const oneWay = ui.oneWay;
  const key = `${craft.id}|${to.id}|${oneWay}|${Math.floor(state.tick / 720)}`;
  const look = craft.ready?.craft?.look ?? state.units.find((u) => u.id === craft.id)?.craft?.look;
  if (craft.digs && look) compare(s, state, st, body, col, to, look, ui.res, ui.check?.key === key ? (ui.check.loadT ?? null) : null, craft.hold, seen);
  const cmd: RunCommand = { type: 'run', op: 'start', craft: craft.id, from: body.id, to: to.id, minT: craft.digs ? ui.minT : 0, ...(craft.digs && ui.res ? { res: ui.res } : {}), ...(craft.digs && ui.site !== null ? { site: ui.site } : {}), ...(ui.repeat && craft.digs ? { repeat: true as const } : {}), ...(oneWay ? { oneWay: true as const } : {}) };
  const go = el(s, 'div', 'lp-row');
  button(go, 'Yolu dene', 'Gidişi, dönüşü ve yükü önceden uçur (birkaç saniye sürebilir)', () => {
    ui.check = { key, ok: false, text: 'Rota uçularak deneniyor…' };
    again();
    setTimeout(() => {
      ui.check = { key, ...trial(c, st, body, to, craft, oneWay, ui.minT) };
      again();
    }, 40);
  }, 'mines-check', hasTech(st, 'C_ORBIT') ? null : 'Yörünge prensibi araştırılmalı');
  const why = runIssue(state, viewer, cmd);
  button(go, 'Görevi başlat', `${to.name} maden görevini başlat`, () => {
    if (send(cmd)) Object.assign(ui, newMineUi(), { open: true });
    again();
  }, 'mines-start', why);
  if (why) techLinks(el(s, 'small', 'vp-warn', why, 'mines-start-why'), why);
  if (ui.check?.key === key) el(s, 'p', ui.check.ok ? 'sp-ok' : 'vp-warn', ui.check.text, 'mines-check-text').setAttribute('aria-live', 'polite');
  close(s, ui, again);
}
/** ASTEROİT-1.1: home against the stone, before anything is spent. Left to choose, it speaks of the ore the run itself would choose. */
function compare(s: HTMLElement, state: GameState, st: PoliticalState, home: Body, col: Colony, to: Body, look: VehicleLook, res: Resource | null, loadT: number | null, hold: number, seen: ReturnType<typeof known>): void {
  const needs = oreNeeds(st, col, home);
  const kgH = spaceStats(look).drill?.kgH ?? 0;
  const best = to.sectors.map((q) => pickLode(state, st, col, to, q.index, kgH, res ?? undefined, needs)).filter((l) => l !== null)
    .sort((a, b) => Number(plentyAtHome(needs, a.res)) - Number(plentyAtHome(needs, b.res)) || Number(needs.missing.has(b.res)) - Number(needs.missing.has(a.res)) || (b.kgH ?? 0) - (a.kgH ?? 0) || a.vein - b.vein)[0] ?? null;
  const ore = res ?? best?.res ?? null;
  const cost = tripCost(look);
  const lines = [ore && homeLine(st, home, ore), thereLine(best, res, kgH, Math.max(1, loadT ?? hold), seen.read, drillPower(state, to, look)), costLine(cost, loadT), againLine(needs, best, loadT)].filter((x) => x !== null);
  const box = el(s, 'section', 'mine-compare', '', 'mines-compare');
  if (ore) box.dataset.res = ore;
  for (const t of lines) el(box, 'small', 'hint', t);
}
function close(s: HTMLElement, ui: MineUi, again: () => void): void {
  button(s, 'Vazgeç', 'Formu kapat', () => {
    Object.assign(ui, { form: false, check: null, msg: null });
    again();
  }, 'mines-close');
}

/** The way there and back of one craft, flown with the planners of the orders: hours, load, and what is missing. */
function trial(c: SpaceCtx, st: PoliticalState, home: Body, to: Body, craft: Sendable, oneWay: boolean, minT: number): { ok: boolean; text: string; loadT?: number } {
  const { state } = c;
  let outH: number;
  let backH: number | undefined;
  let loadT: number | undefined;
  let stuck = '';
  if (craft.ready) {
    const a = abilityOf(state, st, home, craft.ready.craft!.look, to);
    if (!a.home.ok) return { ok: false, text: `Kalkamaz: ${a.home.why}` };
    if (!a.orbit?.ok) return { ok: false, text: `Gidemez: ${a.orbit?.why ?? 'hesaplanamadı'}` };
    [outH, backH, loadT] = [a.outH ?? 0, a.backH, a.loadT];
    if (a.orbitBack && !a.orbitBack.ok) stuck = a.orbitBack.why;
  } else {
    const p = planFor(state, st.id, craft.id, { body: to.id, op: 'orbit', altitudeKm: parkingKm(to) });
    if (!p.ok) return { ok: false, text: `Gidemez: ${p.reason}` };
    outH = p.totalS / 3600;
    const empty = p.end.s.dryKg - 1000 * tonnesIn(state.units.find((u) => u.id === craft.id)?.craft?.cargo);
    const r = returnOf(state, st, p.end, home);
    if (r.ok) [backH, loadT] = [r.hours, Math.min(loadFor(p.end.s, r.needKms, craft.hold), home.atmosphereKm > 0 ? softLoad(st, p.end.s, empty, home) : Infinity)];
    else stuck = r.reason;
  }
  const parts = [`varış ${days(outH)}`];
  if (backH === undefined) parts.push(stuck || 'dönüş yok');
  else parts.push(`dönüş ${days(backH)}`);
  if (craft.digs) parts.push(backH === undefined ? 'eve yük getirmez' : `eve en çok ${loadT ?? 0} t getirir`);
  const ok = oneWay || !craft.digs || (loadT ?? 0) >= Math.max(1, minT);
  if (!ok && backH !== undefined) parts.push(`${(loadT ?? 0) > 0 ? `asgari ${minT} t için yetmez; ` : ''}şu anki konumların hesabıdır: görev, yükle dönülebilen bir saati yerinde bekler`);
  return { ...(craft.digs && backH !== undefined ? { loadT: loadT ?? 0 } : {}), ok, text: `${ok ? '✓' : '✗'} ${parts.join(' · ')}${craft.digs ? '. Kazı süresi tenöre ve enerjiye bağlıdır.' : ''}` };
}

/** Ready designs for this body, tried beforehand; the way to build one goes on in the yard. */
function advise(s: HTMLElement, c: SpaceCtx, st: PoliticalState, body: Body, to: Body, none: boolean): void {
  const { state } = c;
  const ui = c.ui.mine;
  const box = el(s, 'details', 'sp-templates', '', 'mines-advice');
  box.open = none;
  el(box, 'summary', '', none ? 'Uygun araç yok: hazır tasarımlar' : 'Başka araç üret');
  if (none) el(box, 'p', 'hint', 'Kıskaçlı bir araç gerekir: madenci (matkap + yük bölmesi) ya da tarama sondası.');
  const key = `${to.id}|${Math.floor(state.tick / 1440)}|${st.research?.done.length}`;
  const style = styleOf(st);
  const mine = spaceDesigns(st.vehicles).filter((b) => spaceStats(b).anchorN && (spaceStats(b).drill || spaceStats(b).scanW));
  const use = (bp: Id) => {
    c.ui.bp = bp;
    c.ui.site = null;
    ui.open = false;
    c.rerender();
  };
  for (const b of mine) button(box, `${b.name} r${b.rev}: üretime geç ›`, `${b.name} tasarımını tersanede üret`, () => use(b.id), 'mines-own').dataset.bp = String(b.id);
  button(box, 'Bu hedef için dene', 'Hazır madenci ve tarayıcıyı bu asteroide önceden uçur', () => {
    ui.tried = { key, list: offers(state, st, body, style, to).filter((o) => forStones(o.t.id)) };
    c.rerender();
  }, 'mines-try');
  const tried = ui.tried?.key === key ? ui.tried.list : null;
  for (const plain of spaceTemplates(state, st, body, style).filter((t) => forStones(t.id))) {
    const o = tried?.find((x) => x.t.id === plain.id);
    const t = o?.t ?? plain;
    const label = TEMPLATE_LABEL[t.id];
    const r = el(box, 'div', 'lp-row', '', 'mines-offer');
    r.dataset.tpl = t.id;
    el(r, 'b', '', label);
    if (o) {
      const a = o.ability;
      const bad = !a.home.ok ? a.home.why : a.orbit && !a.orbit.ok ? a.orbit.why : null;
      el(r, 'small', bad ? 'vp-warn' : 'hint', bad ? `✗ ${bad}` : t.id === 'sp_scan' ? `✓ varış ${days(a.outH ?? 0)}; tek yön` : a.loadT ? `✓ varış ${days(a.outH ?? 0)} · dönüş ${days(a.backH ?? 0)} · eve ${a.loadT} t` : `✗ ${a.orbitBack && !a.orbitBack.ok ? a.orbitBack.why : 'yükle dönemez'}`, 'mines-offer-line');
      // A light load, and a lighter craft that cannot be made yet: said here, with the way to it.
      if (o.locked && t.id === 'sp_miner' && !bad && (a.loadT ?? 0) < LOAD_T) techLinks(el(r, 'small', 'hint', `Kompozit gövde ve depo daha hafiftir, daha çok yük bırakabilir (henüz denenmedi): ${o.locked}`, 'mines-offer-light'), o.locked);
    }
    const taken = new Set(allDesigns(st.vehicles).map((b) => b.name.toLowerCase()));
    let name = label;
    for (let k = 2; taken.has(name.toLowerCase()); k++) name = `${label} ${k}`;
    const why = t.issues[0] ?? null;
    button(r, 'Bunu kullan ›', `${label}: tasarımı kaydet ve üretime geç`, () => {
      const id = st.vehicles?.nextId ?? 1;
      const cmd: Command = { type: 'vehicle', op: 'design', name, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: t.id, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) };
      const v = validateCommand(state, { issuer: st.id, cmd });
      ui.msg = v.ok ? null : v.reason;
      if (!v.ok) return c.rerender();
      c.submit({ issuer: st.id, cmd });
      use(id);
    }, 'mines-use', why);
    if (why) techLinks(el(r, 'small', 'vp-warn', why), why);
  }
}
