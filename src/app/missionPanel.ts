/**
 * UZAY-ARAÇ-1 D: the route part of the flight card. Pick a body, orbit or ground; the ways are worked out by really flying them in
 * advance; the burns can be changed one by one; the same check and the same order serve both.
 */
import type { Envelope } from '../sim/commands';
import { TICK_SECONDS } from '../sim/constants';
import { MAX_NODES, type FlightNode, type Goal } from '../sim/mission';
import { forecast, goalOf, landingSite, liftoffIssue, missionDecision, planFor, recoverIssue, returnOf, targets, type Forecast, type Return } from '../sim/missionOrders';
import { engineOf } from '../sim/orbitManeuver';
import { findBody, timeAt } from '../sim/orbit';
import { availableDeltaV, flightOrbit, powerReport, type Spaceflight } from '../sim/spaceflight';
import { parkingKm, type Plan, type Style } from '../sim/transfer';
import type { Body, GameState, Id, Unit } from '../sim/types';
import { isSmall } from '../sim/approach';
import { skyLevel } from '../sim/sky';
import { surveys, unsurveyed } from '../sim/spaceMining';
import { renderMineWork, signText } from './mineWork';
import { renderLanded } from './settlePanel';
import { showPreview } from './orbitRender';

type Way = { style: Style | 'own'; nodes: FlightNode[]; goal?: Goal; look: Forecast; back?: Return };
interface Ui {
  open: boolean;
  body: Id | null;
  op: 'orbit' | 'land';
  altitudeKm: number | null;
  sector: number | null;
  ways: Way[];
  chosen: number;
  msg: string;
  busy: boolean;
  edit: boolean;
  /** The player agreed that the people aboard have no way back (asked anew for every way). */
  risk: boolean;
  /** Slider: 0..1000 of the way. */
  slide: number;
  fleet: Set<Id>;
  fleetRows: { id: Id; name: string; text: string; cmd: Envelope['cmd'] | null }[] | null;
}
const UIS = new Map<Id, Ui>();
export const missionUi = (id: Id): Ui => {
  let u = UIS.get(id);
  if (!u) UIS.set(id, (u = { open: false, body: null, op: 'orbit', altitudeKm: null, sector: null, ways: [], chosen: 0, msg: '', busy: false, edit: false, risk: false, slide: 0, fleet: new Set(), fleetRows: null }));
  return u;
};

const fmt = (x: number, digits = 0): string => x.toLocaleString('tr-TR', { maximumFractionDigits: digits });
const kms = (x: number): string => `${x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km/s`;
export const spanText = (s: number): string => (s < 5400 ? `${fmt(s / 60)} dk` : s < 2 * 86_400 ? `${fmt(s / 3600, 1)} sa` : `${fmt(s / 86_400, 1)} gün`);
const dvLeft = (s: Spaceflight): number => availableDeltaV(s.dryKg, s.fuelKg, engineOf(s).exhaustKms);

function el<K extends keyof HTMLElementTagNameMap>(root: HTMLElement, tag: K, cls: string, text = '', role = ''): HTMLElementTagNameMap[K] {
  const e = root.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
}
function button(root: HTMLElement, role: string, label: string, act: () => void, why?: string | null, pressed?: boolean): HTMLButtonElement {
  const b = el(root, 'button', pressed ? 'active' : '', label, role);
  b.type = 'button';
  b.onclick = act;
  if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
  if (why) {
    b.disabled = true;
    b.title = why;
  }
  return b;
}

export interface MissionCtx {
  state: GameState;
  owner: Id;
  unit: Unit;
  submit: (env: Envelope) => void;
  name: (u: Unit) => string;
  /** Moves the map so that these bodies are in view. */
  showWay?: (bodies: Id[]) => void;
}

/** Where the craft is going, or what it is doing on the ground. */
export function renderMission(root: HTMLElement, c: MissionCtx): void {
  const box = el(root, 'div', 'mission', '', 'mission');
  const draw = () => {
    box.replaceChildren();
    fill(box, c, draw);
  };
  draw();
}

function fill(box: HTMLElement, c: MissionCtx, draw: () => void): void {
  const { state, unit, owner } = c;
  const s = unit.spaceflight!;
  const st = state.states.find((q) => q.id === owner)!;
  const ui = missionUi(unit.id);
  const here = findBody(state, unit.bodyId)!;
  const send = (cmd: Envelope['cmd']) => c.submit({ issuer: owner, cmd });
  const base = () => ({ type: 'orbit' as const, unitId: unit.id, atTick: state.tick });
  if (s.landed) {
    const small = isSmall(here);
    if (small) el(box, 'p', '', `${here.name} · s${s.landed.sector} zeminine tutunuyor · temas hızı ${fmt(s.landed.speedMs, 1)} m/s`, 'mission-landed');
    else el(box, 'p', '', `${here.name} · s${s.landed.sector} üzerinde duruyor${s.landed.liquid ? ' (yüzüyor)' : ''} · iniş hızı ${fmt(s.landed.speedMs, 1)} m/s`, 'mission-landed');
    if (!renderLanded(box, state, owner, unit, c.submit) && small) renderMineWork(box, state, owner, unit, c.submit);
    const up = liftoffIssue(state, unit);
    button(box, 'mission-liftoff', 'Yeniden kalk', () => send({ ...base(), op: 'liftoff' }), up);
    if (up) el(box, 'small', 'hint', `Kalkış: ${up}`, 'mission-liftoff-why');
    if (small) return;
    const rec = recoverIssue(state, st, unit);
    button(box, 'mission-recover', 'Tersaneye al ve yükü boşalt', () => send({ ...base(), op: 'recover' }), rec);
    if (rec) el(box, 'small', 'hint', `Boşaltma: ${rec}`, 'mission-recover-why');
    return;
  }
  if (surveys(unit, here)) {
    const left = unsurveyed(st, here).length;
    const signs = signText(state, st, here);
    el(box, 'p', left ? 'hint' : 'sp-ok', left ? `Yörüngeden tarıyor: ${here.sectors.length - left}/${here.sectors.length} karo` : `Yörünge taraması tamam: ${here.sectors.length} karo`, 'mission-survey');
    if (signs) el(box, 'small', 'hint', signs, 'mission-signs');
  }
  if (s.mission) {
    const g = s.mission.goal;
    const to = g && findBody(state, g.body);
    el(box, 'p', '', `${g ? `Görev: ${to?.name ?? '?'} ${g.op === 'land' ? `s${g.sector} inişi` : 'yörüngesi'}` : 'Görev: kendi düğümleri'} · ${s.land ? 'iniş sürüyor' : s.burn ? 'itki açık' : `${s.mission.nodes.length} yanma kaldı`} · varış ${spanText(Math.max(0, s.mission.etaS - timeAt(state.tick)))} sonra`, 'mission-status');
    s.mission.nodes.forEach((n, i) => el(box, 'small', 'hint mission-node-line', `${i + 1}. ${findBody(state, n.at)?.name ?? '?'} · ${spanText(Math.max(0, n.t - timeAt(state.tick)))} sonra · ${fmt(1000 * Math.hypot(n.along, n.out))} m/s`));
    button(box, 'orbit-cancel', 'Görevi iptal et', () => send({ ...base(), op: 'cancel' }), s.land ? 'iniş başladı: artık durdurulamaz' : null);
    if (!s.land && !s.burn) button(box, 'mission-edit-live', ui.edit ? 'Düzenlemeyi kapat' : 'Düğümleri düzenle', () => {
      ui.edit = !ui.edit;
      ui.open = ui.edit;
      ui.ways = [];
      if (ui.edit) look(c, ui, { style: 'own', nodes: structuredClone(s.mission!.nodes), ...(g ? { goal: g } : {}) });
      else showPreview(null);
      draw();
    });
    if (!ui.edit || s.land || s.burn) return;
  } else if (!s.burn && !s.plan) {
    button(box, 'mission-open', ui.open ? 'Rotayı kapat' : 'Rota: başka gövde / iniş', () => {
      ui.open = !ui.open;
      if (!ui.open) showPreview(null);
      draw();
    }, null, ui.open);
  } else return;
  if (!ui.open) return;
  if (!s.mission) choose(box, c, ui, draw);
  if (ui.msg) el(box, 'p', 'hint', ui.msg, 'mission-msg').setAttribute('aria-live', 'polite');
  const way = ui.ways[ui.chosen];
  if (!way) return;
  if (ui.ways.length > 1) {
    const row = el(box, 'div', 'mission-row');
    ui.ways.forEach((w, i) => button(row, `mission-way-${w.style}`, `${WAY[w.style]}: ${kms(usedKms(s, w.look.usedKg))} · ${spanText(w.look.end!.t - timeAt(state.tick))}`, () => {
      ui.chosen = i;
      show(c, ui);
      draw();
    }, null, i === ui.chosen));
  }
  if (c.showWay) button(box, 'mission-show', 'Rotayı haritada göster', () => c.showWay!([...new Set(way.look.trace.map((p) => p.well))]));
  summary(box, c, way);
  slider(box, c, ui, way);
  nodes(box, c, ui, way, draw);
  confirm(box, c, ui, way, draw, send);
  if (!s.mission) fleet(box, c, ui, way, draw, send);
}
const WAY = { economic: 'Ekonomik', fast: 'Hızlı', own: 'Kendi planım' } as const;
const usedKms = (s: Spaceflight, kg: number): number => (kg > 0 ? availableDeltaV(s.dryKg + s.fuelKg - kg, kg, engineOf(s).exhaustKms) : 0);

function choose(box: HTMLElement, c: MissionCtx, ui: Ui, draw: () => void): void {
  const { state, unit, owner } = c;
  const st = state.states.find((q) => q.id === owner)!;
  const list = targets(state, st);
  const change = () => {
    ui.ways = [];
    ui.msg = '';
    ui.fleetRows = null;
    showPreview(null);
    draw();
  };
  const pick = el(box, 'label', '', 'Hedef');
  const sel = el(pick, 'select', '', '', 'mission-target');
  // The moons of the present body first, then the rest.
  const near = (b: Body) => (b.id === unit.bodyId ? 0 : b.orbit?.parentId === unit.bodyId || findBody(state, unit.bodyId)?.orbit?.parentId === b.id ? 1 : 2);
  const sorted = [...list].sort((a, b) => near(a) - near(b) || a.id - b.id);
  if (ui.body === null || !list.some((b) => b.id === ui.body)) ui.body = (sorted.find((b) => b.id !== unit.bodyId) ?? sorted[0])?.id ?? null;
  for (const b of sorted) {
    const o = el(sel, 'option', '', `${b.name}${b.id === unit.bodyId ? ' (şimdiki)' : ''}`);
    o.value = String(b.id);
    o.selected = b.id === ui.body;
  }
  sel.onchange = () => {
    ui.body = Number(sel.value);
    ui.altitudeKm = null;
    ui.sector = null;
    change();
  };
  const unseen = state.bodies.filter((b) => b.kind !== 'star' && skyLevel(st, b) > 0 && !list.includes(b)).length;
  if (unseen) el(box, 'small', 'hint', 'Bilinen ama listede olmayan gövdenin yörüngesi ölçülmedi: gözlemevi veya yakın geçiş gerekir.', 'mission-unmeasured');
  const body = list.find((b) => b.id === ui.body);
  if (!body) return;
  const ops = el(box, 'div', 'mission-row');
  for (const op of ['orbit', 'land'] as const) button(ops, `mission-op-${op}`, op === 'orbit' ? 'Yörünge' : 'İniş', () => {
    ui.op = op;
    change();
  }, null, ui.op === op);
  if (ui.op === 'orbit') {
    const l = el(box, 'label', '', 'Yörünge yüksekliği (km)');
    const i = el(l, 'input', '', '', 'mission-altitude');
    i.type = 'number';
    i.min = String(Math.ceil(body.atmosphereKm + 21));
    i.max = '20000';
    i.value = String(ui.altitudeKm ?? parkingKm(body));
    i.onchange = () => {
      ui.altitudeKm = i.valueAsNumber;
      change();
    };
  } else {
    ui.sector ??= landingSite(st, body);
    const l = el(box, 'label', '', `İniş karosu (0–${Math.max(0, body.sectors.length - 1)})`);
    const i = el(l, 'input', '', '', 'mission-sector');
    i.type = 'number';
    i.min = '0';
    i.max = String(Math.max(0, body.sectors.length - 1));
    i.value = ui.sector === null ? '' : String(ui.sector);
    i.onchange = () => {
      ui.sector = Number.isFinite(i.valueAsNumber) ? Math.round(i.valueAsNumber) : null;
      change();
    };
    const why = goalOf(st, body, { op: 'land', altitudeKm: parkingKm(body), ...(ui.sector === null ? {} : { sector: ui.sector }) });
    if (typeof why === 'string') el(box, 'small', 'warn', ui.sector === null && body.sectors.length ? 'Bu gövdenin yüzeyi görülmedi: önce alçak yörüngeye gidip haritalayın.' : why, 'mission-sector-why');
  }
  button(box, 'mission-plan', ui.busy ? 'Hesaplanıyor…' : 'Rotayı hesapla', () => {
    ui.busy = true;
    ui.msg = 'Rota uçularak deneniyor…';
    draw();
    // After the screen has shown that it is working.
    setTimeout(() => {
      work(c, ui, body);
      ui.busy = false;
      if (box.isConnected) draw();
    }, 30);
  }, ui.busy ? 'hesap sürüyor' : null);
}

const askOf = (ui: Ui, body: Body) => ({ body: body.id, op: ui.op, altitudeKm: ui.op === 'orbit' ? (ui.altitudeKm ?? parkingKm(body)) : parkingKm(body), ...(ui.op === 'land' && ui.sector !== null ? { sector: ui.sector } : {}) });
/** Works the ways out: the cheapest, and the fastest only where it really is another. */
function work(c: MissionCtx, ui: Ui, body: Body): void {
  const { state, owner, unit } = c;
  const ask = askOf(ui, body);
  ui.ways = [];
  ui.risk = false;
  ui.chosen = 0;
  ui.fleetRows = null;
  const eco = planFor(state, owner, unit.id, ask, 'economic');
  if (!eco.ok) {
    ui.msg = eco.reason;
    showPreview(null);
    return;
  }
  const quick = eco.legs.some((l) => l.kind === 'leave') ? planFor(state, owner, unit.id, ask, 'fast') : null;
  const other = quick?.ok && quick.totalS < 0.95 * eco.totalS ? quick : null;
  ui.msg = eco.wide ? 'İtici hedef yüksekliğe yetmiyor: uzun bir elips yörüngede kalır.' : '';
  if (!other && eco.legs.some((l) => l.kind === 'leave')) ui.msg = `${ui.msg}${ui.msg ? ' ' : ''}Bu iticiyle daha hızlı bir yol yok.`;
  for (const [style, p] of [['economic', eco], ['fast', other]] as const) if (p) look(c, ui, { style, nodes: p.nodes, goal: p.goal }, p);
  ui.chosen = 0;
  show(c, ui);
}
function look(c: MissionCtx, ui: Ui, w: { style: Way['style']; nodes: FlightNode[]; goal?: Goal }, plan?: Plan): void {
  const { state, owner, unit } = c;
  const st = state.states.find((q) => q.id === owner);
  const f = forecast(state, st, unit, w, w.goal ? 0 : 86_400);
  if (!f?.end) {
    ui.msg = 'Bu yol hesaplanamıyor.';
    return;
  }
  const home = findBody(state, unit.craft?.home ?? state.homeBodyId) ?? null;
  const way: Way = { ...w, look: f };
  if ((plan || unit.spaceflight!.kit?.crew) && home && !f.end.s.impact) way.back = returnOf(state, st, f.end, home);
  ui.ways.push(way);
  ui.chosen = ui.ways.length - 1;
  show(c, ui);
}
function show(c: MissionCtx, ui: Ui): void {
  const w = ui.ways[ui.chosen];
  if (!w) return showPreview(null);
  const now = timeAt(c.state.tick);
  showPreview({ unitId: c.unit.id, trace: w.look.trace, nodes: w.nodes, ...(w.goal ? { goal: w.goal } : {}), ...(ui.slide ? { at: now + ((w.look.end!.t - now) * ui.slide) / 1000 } : {}) });
}

const DONE = { done: 'hedefe varır', missed: 'hedefe varmaz', cancelled: 'iptal', power: 'enerji biter', lost: 'yüzeye çarpar' } as const;
function summary(box: HTMLElement, c: MissionCtx, w: Way): void {
  const { state, unit } = c;
  const s = unit.spaceflight!;
  const now = timeAt(state.tick);
  const end = w.look.end!;
  const r = w.look.result;
  const need = usedKms(s, w.look.usedKg);
  const list = el(box, 'div', 'mission-sum', '', 'mission-summary');
  const row = (name: string, text: string, warn = false, role = '') => {
    const p = el(list, 'p', warn ? 'warn' : '', '', role);
    el(p, 'b', '', `${name} `);
    p.append(text);
  };
  const o = !end.s.landed && !end.s.impact ? flightOrbit(end.s, end.well.gm) : null;
  const where = end.s.landed ? `${end.well.body.name} s${end.s.landed.sector}, ${fmt(end.s.landed.speedMs, 1)} m/s ile` : o?.apoapsisKm != null && end.well.up ? `${end.well.body.name} ${fmt(o.periapsisKm - end.well.body.radiusKm)} × ${fmt(o.apoapsisKm - end.well.body.radiusKm)} km` : end.well.up ? `${end.well.body.name} yakınından geçer` : 'gezegenler arası uzay';
  row('Sonuç', `${r ? DONE[r.outcome] : 'süzülür'}: ${where}`, !!r && r.outcome !== 'done', 'mission-outcome');
  row('Pencere', w.nodes.length ? `${spanText(Math.max(0, w.nodes[0]!.t - now))} sonra ilk yanma · varış ${spanText(end.t - now)} sonra` : '—', false, 'mission-eta');
  row('Δv', `gereken ${kms(need)} · eldeki ${kms(dvLeft(s))} · varışta kalan ${kms(dvLeft(end.s))}`, false, 'mission-dv');
  const bat = powerReport(end.s, 0);
  row('İtici', `${fmt(w.look.usedKg)} kg harcanır, ${fmt(end.s.fuelKg)} kg kalır${bat ? ` · batarya varışta %${fmt((100 * bat.wh) / bat.capWh)}` : ''}`, bat?.mode === 'flat', 'mission-fuel');
  if (end.s.life) row('Yaşam', end.s.life.health === 0 ? 'ekip varışa kadar yaşamaz' : `varışta ${fmt(end.s.life.days, 1)} günlük kumanya, sağlık %${fmt(end.s.life.health / 10)}`, end.s.life.health < 1000, 'mission-life');
  if (w.back) row('Dönüş', w.back.ok && w.back.hours === 0 ? 'araç kendi dünyasında' : w.back.ok ? `mümkün: ${kms(w.back.needKms)} gerekir, ${kms(w.back.leftKms)} artar (${spanText(3600 * w.back.hours)})` : w.back.reason, !w.back.ok && !!s.kit?.crew, 'mission-return');
}

function slider(box: HTMLElement, c: MissionCtx, ui: Ui, w: Way): void {
  const l = el(box, 'label', 'mission-slide', 'Gelecek');
  const i = el(l, 'input', '', '', 'mission-future');
  i.type = 'range';
  i.min = '0';
  i.max = '1000';
  i.value = String(ui.slide);
  const out = el(box, 'small', 'hint', '', 'mission-future-text');
  const say = () => {
    const now = timeAt(c.state.tick);
    const at = now + ((w.look.end!.t - now) * ui.slide) / 1000;
    let p = w.look.trace[0]!;
    for (const q of w.look.trace) if (q.t <= at) p = q;
    const b = findBody(c.state, p.well)!;
    out.textContent = `+${spanText(at - now)}: ${b.kind === 'star' ? `yıldızdan ${fmt(Math.hypot(p.x, p.y) / 1e6, 1)} milyon km` : `${b.name}, ${fmt(Math.max(0, Math.hypot(p.x, p.y) - b.radiusKm))} km yükseklik`} (tahmin; oyun saati değişmez)`;
  };
  i.oninput = () => {
    ui.slide = i.valueAsNumber;
    show(c, ui);
    say();
  };
  say();
}

function nodes(box: HTMLElement, c: MissionCtx, ui: Ui, w: Way, draw: () => void): void {
  const { state, unit } = c;
  const now = timeAt(state.tick);
  const head = el(box, 'div', 'mission-row');
  button(head, 'mission-nodes-open', ui.edit ? 'Düğümleri gizle' : `Düğümler (${w.nodes.length}) ›`, () => {
    if (!unit.spaceflight!.mission) ui.edit = !ui.edit;
    draw();
  });
  if (!ui.edit) return;
  // A change makes it the player's own way; what was worked out stays beside it.
  const own = (list: FlightNode[]) => {
    list.sort((a, b) => a.t - b.t || a.id - b.id);
    ui.ways = ui.ways.filter((x) => x.style !== 'own');
    ui.msg = '';
    look(c, ui, { style: 'own', nodes: list, ...(w.goal ? { goal: w.goal } : {}) });
    draw();
  };
  const at = (t: number): Id => {
    let p = w.look.trace[0]!;
    for (const q of w.look.trace) if (q.t <= t) p = q;
    return p.well;
  };
  for (const [k, n] of w.nodes.entries()) {
    const row = el(box, 'div', 'mission-node', '', 'mission-node');
    row.dataset.node = String(n.id);
    el(row, 'b', '', `${k + 1}. ${findBody(state, n.at)?.name ?? '?'}`);
    const field = (label: string, role: string, value: number, step: number, set: (v: number) => FlightNode) => {
      const l = el(row, 'label', '', label);
      const i = el(l, 'input', '', '', role);
      i.type = 'number';
      i.step = String(step);
      i.value = String(value);
      i.onchange = () => {
        if (!Number.isFinite(i.valueAsNumber)) return;
        own(w.nodes.map((q) => (q.id === n.id ? set(i.valueAsNumber) : q)));
      };
    };
    field('dakika sonra', 'mission-node-t', Math.round((n.t - now) / 60), 1, (v) => {
      const t = now + Math.max(1, v) * TICK_SECONDS;
      return { ...n, t, at: at(t) };
    });
    field('ileri m/s', 'mission-node-along', Math.round(1000 * n.along * 100) / 100, 5, (v) => ({ ...n, along: v / 1000 }));
    field('dışa m/s', 'mission-node-out', Math.round(1000 * n.out * 100) / 100, 5, (v) => ({ ...n, out: v / 1000 }));
    button(row, 'mission-node-delete', 'Sil', () => own(w.nodes.filter((q) => q.id !== n.id)), w.nodes.length < 2 ? 'son düğüm silinemez: görevi iptal edin' : null);
  }
  button(box, 'mission-node-add', 'Düğüm ekle (seçili anda)', () => {
    const t = Math.ceil((now + Math.max(300, ((w.look.end!.t - now) * ui.slide) / 1000)) / TICK_SECONDS) * TICK_SECONDS;
    own([...w.nodes, { id: Math.max(0, ...w.nodes.map((q) => q.id)) + 1, t, along: 0.01, out: 0, at: at(t) }]);
  }, w.nodes.length >= MAX_NODES ? `en çok ${MAX_NODES} düğüm` : null);
}

function confirm(box: HTMLElement, c: MissionCtx, ui: Ui, w: Way, draw: () => void, send: (cmd: Envelope['cmd']) => void): void {
  const { state, owner, unit } = c;
  const crew = unit.spaceflight!.kit?.crew ?? 0;
  const stuck = crew > 0 && !!w.back && !w.back.ok;
  if (stuck) {
    const l = el(box, 'label', 'warn', '', 'mission-risk-row');
    const i = el(l, 'input', '', '', 'mission-risk');
    i.type = 'checkbox';
    i.checked = ui.risk;
    l.append(` ${crew} kişilik ekibin dönüş yolu yok. Bu görevi yine de onaylıyorum.`);
    i.onchange = () => {
      ui.risk = i.checked;
      ui.fleetRows = null;
      draw();
    };
  } else if (w.back && !w.back.ok) el(box, 'p', 'hint', 'Tek yönlü insansız görev: araç geri gelmeyecek.', 'mission-oneway');
  const agreed = w.look.usedKg + Math.max(5, 0.05 * w.look.usedKg);
  const cmdOf = (x: Way) => ({ type: 'orbit' as const, op: 'mission' as const, unitId: unit.id, atTick: state.tick, maxKg: agreed, nodes: x.nodes, ...(x.goal ? { goal: x.goal } : {}), ...(ui.risk && x.back && !x.back.ok ? { risk: true as const } : {}) });
  button(box, 'mission-apply', unit.spaceflight!.mission ? 'Yeni planı onayla' : 'Görevi onayla', () => {
    let use = w;
    // The clock may have run past the first burn: worked out anew; only a clearly dearer way is asked again.
    if (w.nodes[0]!.t < timeAt(state.tick) + 2 * TICK_SECONDS) {
      const body = w.goal && findBody(state, w.goal.body);
      if (w.style === 'own' || !body) {
        ui.msg = 'İlk yanmanın zamanı geçti: düğümün zamanını ileri alın.';
        return draw();
      }
      const fast = w.style === 'fast';
      const { risk } = ui;
      work(c, ui, body);
      // The same goal by the same kind of way, later: what was agreed for the people aboard holds.
      ui.risk = risk;
      const again = ui.ways.find((x) => x.style === (fast ? 'fast' : 'economic')) ?? ui.ways[0];
      if (!again) return draw();
      if (again.look.usedKg > agreed) {
        ui.msg = `Pencere geçti; yeni yol ${fmt(again.look.usedKg)} kg ister. Yeniden onaylayın.`;
        return draw();
      }
      use = again;
    }
    const v = missionDecision(state, owner, unit, cmdOf(use));
    if (!v.ok) {
      ui.msg = v.reason;
      return draw();
    }
    send(cmdOf(use));
    UIS.delete(unit.id);
    showPreview(null);
  }, w.look.result?.outcome === 'done' || (!w.goal && !w.look.end!.s.impact) ? (stuck && !ui.risk ? 'ekibin dönüşü yok: önce yukarıdaki kutuyu onaylayın' : null) : 'bu düğümler hedefe götürmüyor');
}

/** The same goal for other craft: each has its own way; the one with least to spare limits them all. */
function fleet(box: HTMLElement, c: MissionCtx, ui: Ui, w: Way, draw: () => void, send: (cmd: Envelope['cmd']) => void): void {
  const { state, owner, unit } = c;
  const body = w.goal && findBody(state, w.goal.body);
  const free = state.units.filter((u) => u.owner === owner && u.id !== unit.id && u.bodyId === unit.bodyId && u.spaceflight && !u.spaceflight.impact && !u.spaceflight.landed && !u.spaceflight.mission && u.spaceflight.ascentS === undefined);
  if (!body || !free.length || w.style === 'own') return;
  const row = el(box, 'div', 'mission-fleet', '', 'mission-fleet');
  el(row, 'b', '', 'Filo: aynı hedefe giden diğer araçlar');
  for (const u of free.slice(0, 12)) {
    const l = el(row, 'label', '', '');
    const i = el(l, 'input', '', '', 'mission-fleet-member');
    i.type = 'checkbox';
    i.dataset.unit = String(u.id);
    i.checked = ui.fleet.has(u.id);
    l.append(c.name(u));
    i.onchange = () => {
      if (i.checked) ui.fleet.add(u.id);
      else ui.fleet.delete(u.id);
      ui.fleetRows = null;
      draw();
    };
  }
  const members = free.filter((u) => ui.fleet.has(u.id));
  if (!members.length) return;
  button(row, 'mission-fleet-plan', `Filo rotasını hesapla (${members.length + 1})`, () => {
    ui.msg = 'Filo rotası hesaplanıyor…';
    draw();
    setTimeout(() => {
      const ask = askOf(ui, body);
      const rows: (NonNullable<Ui['fleetRows']>[number] & { left: number })[] = [];
      for (const u of [unit, ...members]) {
        const way = planFor(state, owner, u.id, ask, w.style as Style);
        // People without a way back are sent from their own card, where that is asked.
        const home = way.ok && u.spaceflight!.kit?.crew ? findBody(state, u.craft?.home ?? u.bodyId) : undefined;
        const back = home && way.ok ? returnOf(state, state.states.find((q) => q.id === owner), way.end, home) : null;
        const alone = !!back && !back.ok;
        const p = alone && !(u.id === unit.id && ui.risk) ? { ok: false as const, reason: 'ekibin dönüş yolu yok: kendi kartından ayrıca onaylayın' } : way;
        rows.push({
          id: u.id, name: c.name(u), left: p.ok ? dvLeft(p.end.s) : -1,
          text: p.ok ? `${kms(p.dvKms)} · varış ${spanText(p.totalS)} · kalan ${kms(dvLeft(p.end.s))}` : `gidemez: ${p.reason}`,
          cmd: p.ok ? { type: 'orbit', op: 'mission', unitId: u.id, atTick: state.tick, maxKg: p.usedKg + Math.max(5, 0.05 * p.usedKg), nodes: p.nodes, goal: p.goal, ...(alone ? { risk: true as const } : {}) } : null,
        });
      }
      const worst = rows.reduce((a, b) => (b.left < a.left ? b : a));
      const cannot = rows.filter((r) => !r.cmd).length;
      ui.fleetRows = rows;
      ui.msg = cannot ? `${cannot} araç bu hedefe gidemez; sınırlayan: ${worst.name}.` : `Filonun tamamı gidebilir; en az payı olan: ${worst.name} (${kms(worst.left)}).`;
      if (box.isConnected) draw();
    }, 30);
  });
  const rows = ui.fleetRows;
  if (!rows) return;
  for (const r of rows) el(row, 'small', r.cmd ? 'hint' : 'warn', `${r.name}: ${r.text}`, 'mission-fleet-row');
  const go = rows.filter((r) => r.cmd);
  button(row, 'mission-fleet-apply', `Gidebilen ${go.length} aracı gönder`, () => {
    for (const r of go) send(r.cmd!);
    UIS.delete(unit.id);
    showPreview(null);
  }, go.length ? null : 'hiçbiri gidemez');
}
