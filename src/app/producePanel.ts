/**
 * ENDÜSTRİ-2.1: the production summary: what is wanted, how far it is, what is missing and who decides. The end product is
 * named once; everything below it (process, grade, power, workers, intermediates, waste) is one tap away, not in the way.
 */
import { POWER_KW, lowMark, MATERIAL_GLYPH, MATERIAL_LABEL, targetOf, type EconomyPlan } from '../sim/economy';
import { findBody } from '../sim/orbit';
import { advised, readyTemplates } from '../sim/design';
import { FINAL_TONNES_MAX, FINAL_UNITS_MAX, finalBlock, finalCheck, finalTechs, finalView, PRIO_LABEL, readyName, served, type FinalCommand, type GapAct } from '../sim/finals';
import { energyKwh, labourH, MODE_LABEL, MODES, modeOf, PREFER, PREFER_LABEL, PROCESS } from '../sim/processes';
import { CLASS_LABEL, designs } from '../sim/vehicles';
import { PRODUCTS, VEHICLE_CLASSES, type Colony, type GameState, type Material, type MaterialMap, type PoliticalState, type VehicleClass, type VehicleRole } from '../sim/types';
import { BUILDING_JOBS, type ColonyFlows } from '../sim/life';
import type { Envelope } from '../sim/commands';
import { BUILDING_STYLE } from './render';

export interface ProduceUi {
  /** Chosen product: `r:<class>:<role>`, `d:<blueprint>` or `m:<material>`. */
  pick: string;
  count: number;
  prio: 0 | 1 | 2;
  more: boolean;
}
export const newProduceUi = (): ProduceUi => ({ pick: '', count: 1, prio: 1, more: false });

const el = <K extends keyof HTMLElementTagNameMap>(p: HTMLElement, tag: K, cls = '', text = '', role = ''): HTMLElementTagNameMap[K] => {
  const e = p.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
};
const button = (p: HTMLElement, text: string, aria: string, fn: () => void, role = '', why: string | null = null): HTMLButtonElement => {
  const b = el(p, 'button', '', text, role);
  b.setAttribute('aria-label', why ? `${aria}: ${why}` : aria);
  b.disabled = !!why;
  if (why) b.title = why;
  b.onclick = fn;
  return b;
};
const hoursText = (h: number): string => (h < 48 ? `~${h} sa` : `~${Math.round(h / 24)} gün`);
const mats = (m: MaterialMap): string => (Object.entries(m) as [Material, number][]).map(([k, v]) => `${v} ${MATERIAL_LABEL[k].toLocaleLowerCase('tr')}`).join(', ');

export interface Product { key: string; label: string; group: string; cmd: Omit<Extract<FinalCommand, { op: 'add' }>, 'count' | 'prio'>; unit: 'adet' | 't' }
/** Everything one order can name here: ready vehicles, own designs, processed classes. */
export function products(state: GameState, st: PoliticalState, col: Colony): Product[] {
  const out: Product[] = [];
  const add = (p: Product, o: Parameters<typeof finalBlock>[3]) => void (finalBlock(state, st, col, o) === null && out.push(p));
  const base = { type: 'final', op: 'add', bodyId: col.bodyId } as const;
  // One ready vehicle per class and role: the template that suits this world.
  const body = findBody(state, col.bodyId);
  for (const cls of VEHICLE_CLASSES) for (const role of ['scout', 'transport'] as VehicleRole[]) {
    const id = advised(readyTemplates(state, st, body, cls, role));
    const tpl = id === 'std' ? {} : { tpl: id };
    add({ key: `r:${cls}:${role}`, label: readyName(cls as VehicleClass, role, id), group: 'Hazır araçlar', cmd: { ...base, cls, role, ...tpl }, unit: 'adet' }, { kind: 'vehicle', cls, role, ...tpl });
  }
  // What this species can have soonest comes first (an aquatic one starts at sea).
  const wait = new Map(out.map((p) => [p, finalTechs(state, st, { kind: 'vehicle', cls: p.cmd.cls!, role: p.cmd.role!, ...(p.cmd.tpl ? { tpl: p.cmd.tpl } : {}) }).length]));
  out.sort((a, b) => wait.get(a)! - wait.get(b)!);
  for (const b of designs(st.vehicles)) add({ key: `d:${b.id}`, label: `${b.name} r${b.rev} (${CLASS_LABEL[b.cls]})`, group: 'Tasarımlarım', cmd: { ...base, bp: b.id }, unit: 'adet' }, { kind: 'vehicle', bp: b.id });
  for (const m of PRODUCTS) add({ key: `m:${m}`, label: MATERIAL_LABEL[m], group: 'İşlenmiş madde', cmd: { ...base, material: m }, unit: 't' }, { kind: 'stock', material: m });
  return out;
}

/** The orders of a colony with what holds them up and the way out of it; shared with the vehicle screen. */
export function finalList(pane: HTMLElement, state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, plan: EconomyPlan, send: (cmd: Envelope['cmd']) => void): void {
  const list = el(pane, 'div', 'ep-finals', '', 'ep-finals');
  if (!col.finals?.length) el(list, 'p', 'hint', 'Bekleyen nihai emir yok: ürünü ve sayıyı seçip emir verin, gerekenler kendiliğinden üretilir.');
  for (const o of served(col)) {
    const v = finalView(state, st, col, o, f, plan);
    const box = el(list, 'div', 'ep-final');
    box.dataset.order = String(o.id);
    const row = el(box, 'div', 'lp-row');
    const done = o.kind === 'vehicle' ? o.made - v.running : o.made;
    const what = el(row, 'span', 'ep-final-name', `${v.name} · ${done}/${o.count}${o.kind === 'stock' ? ' t' : ''}${v.running ? ` (${v.running} montajda)` : ''}`);
    what.title = Object.keys(v.cost).length ? `birim: ${mats(v.cost)}` : '';
    el(row, 'span', 'ep-eta', v.hours === null ? 'bekliyor' : `${o.kind === 'vehicle' && o.count - done > 1 ? 'sıradaki ' : ''}${hoursText(v.hours)}`, 'ep-eta');
    button(row, PRIO_LABEL[o.prio], `${v.name}: öncelik ${PRIO_LABEL[o.prio]}, değiştir`, () => send({ type: 'final', op: 'set', bodyId: col.bodyId, orderId: o.id, prio: ((o.prio + 1) % 3) as 0 | 1 | 2 }), 'ep-prio');
    button(row, '✕', `${v.name} emrini iptal et (başlanmamış araçların malzemesi iade)`, () => send({ type: 'final', op: 'cancel', bodyId: col.bodyId, orderId: o.id }), 'ep-final-cancel');
    if (v.lack.length && o.kind === 'vehicle') el(box, 'p', 'hint', `Sıradaki için: ${v.lack.map((q) => `${MATERIAL_LABEL[q.m].toLocaleLowerCase('tr')} ${q.have}/${q.want} t`).join(' · ')}`, 'ep-lack');
    for (const g of v.gaps) {
      const line = el(box, 'div', 'lp-row ep-gap');
      line.dataset.gap = g.id;
      el(line, 'span', 'warn', g.text);
      if (g.act) gapButton(line, g.act, st, col, send);
    }
  }
}
function gapButton(row: HTMLElement, a: GapAct, st: PoliticalState, col: Colony, send: (cmd: Envelope['cmd']) => void): void {
  if (a.kind === 'research') {
    if (!a.techs.length) return void el(row, 'span', 'hint', 'araştırılıyor');
    button(row, `Araştır${a.techs.length > 1 ? ` (${a.techs.length})` : ''}`, `${a.techs.length} teknolojiyi araştırma sırasına al`, () => {
      const idle = !st.research!.projects.length;
      a.techs.forEach((tech, k) => send({ type: 'research', op: idle && !k ? 'start' : 'queue', tech }));
    }, 'ep-act-research');
    return;
  }
  const label = BUILDING_STYLE[a.building].label;
  button(row, `Kur: ${label}`, `${label} kur (s${a.sector}; ${mats(a.cost)})`, () => send({ type: 'build', bodyId: col.bodyId, sector: a.sector, building: a.building }), 'ep-act-build', a.ok ? null : a.reason);
}

export function producePanel(pane: HTMLElement, state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows, plan: EconomyPlan, ui: ProduceUi, send: (cmd: Envelope['cmd']) => void, rerender: () => void): void {
  const mode = modeOf(col);
  // ---- one order
  const all = products(state, st, col);
  const pick = all.find((p) => p.key === ui.pick) ?? all[0];
  if (pick) {
    const row = el(pane, 'div', 'lp-row', '', 'ep-order');
    const sel = el(row, 'select');
    sel.id = 'ep-product';
    sel.setAttribute('aria-label', 'Nihai ürün');
    for (const g of [...new Set(all.map((p) => p.group))]) {
      const og = el(sel, 'optgroup');
      og.label = g;
      for (const p of all.filter((q) => q.group === g)) {
        const o = el(og, 'option', '', p.label);
        o.value = p.key;
        o.selected = p === pick;
      }
    }
    sel.onchange = () => {
      ui.pick = sel.value;
      ui.count = sel.value.startsWith('m:') ? 100 : 1;
      rerender();
    };
    const step = pick.unit === 't' ? 50 : 1;
    const max = pick.unit === 't' ? FINAL_TONNES_MAX : FINAL_UNITS_MAX;
    const count = Math.max(1, Math.min(max, ui.count));
    const set = (n: number) => () => ((ui.count = Math.max(pick.unit === 't' ? step : 1, Math.min(max, n))), rerender());
    button(row, '−', 'Miktarı azalt', set(count - step)).disabled = count <= (pick.unit === 't' ? step : 1);
    el(row, 'span', 'lp-share', `${count} ${pick.unit}`, 'ep-count');
    button(row, '+', 'Miktarı artır', set(count + step), 'ep-more').disabled = count >= max;
    button(row, PRIO_LABEL[ui.prio], `Yeni emrin önceliği: ${PRIO_LABEL[ui.prio]}, değiştir`, () => ((ui.prio = ((ui.prio + 1) % 3) as 0 | 1 | 2), rerender()), 'ep-new-prio');
    const cmd: FinalCommand = { ...pick.cmd, count, prio: ui.prio };
    button(row, 'Emir ver', `${count} ${pick.unit} ${pick.label} için nihai emir ver`, () => send(cmd), 'ep-order-go', finalCheck(state, st.id, cmd)).classList.add('primary');
  }
  finalList(pane, state, st, col, f, plan, send);

  // ---- now
  const made = new Map<Material, number>();
  for (const q of plan.facilities) for (const b of q.batches) {
    const p = PROCESS.get(b.process)!;
    made.set(p.out, (made.get(p.out) ?? 0) + p.amount * b.n);
  }
  const queue = col.vehicleOrders ?? [];
  const free = queue.filter((q) => q.final === undefined).length;
  el(pane, 'p', '', `Şu an: ${[...made].map(([m, v]) => `${MATERIAL_GLYPH[m]} ${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} ${v} t/sa`).join(' · ') || 'tesisler bu saat parti bitirmiyor'}${queue.length ? ` · montajda ${queue.length} araç${free ? ` (${free} doğrudan emir)` : ''}` : ''}`, 'ep-now');
  // A shortage nobody is refilling is said here whatever the filters of the stock table are.
  const short = (['silicate', 'iron', 'carbon', 'copper', 'steel', 'wire', 'components'] as Material[]).filter((m) => (col.stock[m] ?? 0) < Math.min(lowMark(col, m), 100) && (plan.delta[m] ?? 0) <= 0 && targetOf(col, m) > 0);
  if (short.length) el(pane, 'p', 'warn', `Kritik eksik: ${short.map((m) => `${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} ${col.stock[m] ?? 0} t`).join(' · ')}`, 'ep-short');
  const stop = plan.facilities.filter((q) => q.reason && /enerji|işçi/.test(q.reason)).map((q) => `${q.facility === 'refinery' ? 'rafineri' : 'atölye'}: ${q.reason}`);
  if (stop.length) el(pane, 'p', 'warn', stop.join(' · '), 'ep-stop');

  // ---- who decides
  const mr = el(pane, 'div', 'lp-row', '', 'ep-mode');
  for (const m of MODES) {
    const b = button(mr, MODE_LABEL[m], `Üretim kipi: ${MODE_LABEL[m]}`, () => send({ type: 'setMode', bodyId: col.bodyId, mode: m }));
    b.dataset.mode = m;
    if (m === mode) b.classList.add('active');
    b.setAttribute('aria-pressed', String(m === mode));
  }
  if (mode === 'semi') {
    const wr = el(pane, 'div', 'lp-row', '', 'ep-wish');
    for (const w of [null, ...PREFER]) {
      const b = button(wr, w ? PREFER_LABEL[w] : 'Dengeli', `Tarif tercihi: ${w ? PREFER_LABEL[w] : 'dengeli'}`, () => send({ type: 'setMode', bodyId: col.bodyId, mode: 'semi', wish: w }));
      if ((col.wish ?? null) === w) b.classList.add('active');
    }
  }
  el(pane, 'p', 'hint', { full: 'Tarif ve ara maddeler emirden çözülür. Elle verdiğiniz hedef, rezerv ve tarif kilitleri korunur.', semi: 'Ara maddeler kendiliğinden; tarifler seçtiğiniz tercihe göre.', manual: 'Ara madde hedeflerini ve tarifleri siz verirsiniz (Kaynak sekmesi); emir yalnız malzeme hazır olunca başlar.' }[mode], 'ep-mode-hint');

  // ---- everything below the end product
  const d = el(pane, 'details', 'ep-detail', '', 'ep-more-box');
  d.open = ui.more;
  // Opened by the tap itself: the toggle event comes later and could miss a panel redrawn in between.
  el(d, 'summary', '', 'Ayrıntı: tarif, tenör, enerji, emek, ara madde, atık').onclick = (e) => {
    e.preventDefault();
    ui.more = !ui.more;
    rerender();
  };
  if (!ui.more) return;
  const run = plan.facilities.flatMap((q) => q.batches);
  if (!run.length) el(d, 'p', 'hint', 'Bu saat biten parti yok.');
  for (const b of run) {
    const p = PROCESS.get(b.process)!;
    el(d, 'p', '', `${p.name}: ${p.list.map(([m, v]) => `${v * b.n} ${MATERIAL_LABEL[m].toLocaleLowerCase('tr')}`).join(' + ')} → ${p.amount * b.n} t · ${Math.round(energyKwh(p, POWER_KW[p.facility]) * b.n)} kWh · ${Math.round(labourH(p, BUILDING_JOBS[p.facility][1]) * b.n)} işçi-saat${col.prefer?.[p.out] ? ' · elle seçili' : ''}`);
  }
  if (col.need) el(d, 'p', '', `Emirlerin istediği stok: ${(Object.entries(col.need) as [Material, number][]).map(([m, v]) => `${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} ${col.stock[m] ?? 0}/${v}`).join(' · ')}`, 'ep-need');
  const dug = plan.mines.filter((m) => m.amount);
  if (dug.length) el(d, 'p', '', `Maden: ${dug.map((m) => `${MATERIAL_LABEL[m.res!].toLocaleLowerCase('tr')} ${m.amount} t/sa`).join(' · ')}`);
  el(d, 'p', 'hint', 'Tenör, yan ürün ve atık Kaynak sekmesindeki Akış bölümünde. Atığın geri kazanımı teknoloji ve boş ayırma kapasitesi varken kendiliğinden, en son sırada çalışır; depo dolunca durur.');
}
