/**
 * LOJİSTİK-1: the logistics tab. Totals and what lies where, why something does not arrive and what helps, the ways in use with
 * their estimated arrival. Nothing here has to be touched for goods to move: the choices are wishes on top of the automation.
 */
import { figuresOf } from '../sim/vehicles';
import { aboard, carriers, type CarrierAdvice, type HaulCommand } from '../sim/carriers';
import { carrierOffer, haulTotals, haulTroubles, lanes, localLine, peopleOn, placeAt, places, type HaulAct, type LaneFilter } from '../sim/haulView';
import { MATERIAL_GLYPH, MATERIAL_LABEL } from '../sim/economy';
import { findBody } from '../sim/orbit';
import { unitEtaH } from '../sim/assign';
import { readyName } from '../sim/finals';
import { pairs } from '../sim/stores';
import { MATERIALS, type Colony, type GameState, type HaulPolicy, type LoadFor, type Material, type PoliticalState } from '../sim/types';
import type { Envelope } from '../sim/commands';
import { actButton as gapButton } from './materialLink';

export interface HaulUi {
  filter: LaneFilter;
  /** The hand's own transport is open. */
  hand: boolean;
  m: Material | '';
  to: number | null;
  t: number;
  /** Tile whose stock is shown; null: the tile selected on the map, or the fullest depot. */
  sector: number | null;
}
export const newHaulUi = (): HaulUi => ({ filter: 'all', hand: false, m: '', to: null, t: 20, sector: null });

export const FOR_LABEL: Record<LoadFor, string> = { site: 'emir', plant: 'tesis', fuel: 'ikmal', clear: 'depoya', home: 'geri dönüş', manual: 'elle' };
const FILTERS: readonly [LaneFilter, string][] = [['all', 'Tümü'], ['move', 'Yolda'], ['wait', 'Bekleyen'], ['order', 'Emirler']];
const MODES: readonly [HaulPolicy['mode'] | 'auto', string, string][] = [
  ['auto', 'Otomatik', 'Taşımanın hepsi kendiliğinden yürür.'],
  ['semi', 'Yarı', 'Taşıma kendiliğinden yürür; kimin taşıyacağını ve neyin öne geçeceğini siz söylersiniz.'],
  ['manual', 'Elle', 'Yalnız ödenmiş emirlerin malzemesi ve ikmal kendiliğinden gider; gerisi sizin yüklerinizdir.'],
];
/** Lanes shown at once; the rest is one line. */
const LANES = 8;
/** Tiles offered at once. */
const PLACES = 8;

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
  b.title = why ?? aria;
  b.disabled = !!why;
  b.onclick = fn;
  return b;
};
const n = (v: number): string => v.toLocaleString('tr-TR');
const low = (m: Material): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');

export function haulPanel(pane: HTMLElement, state: GameState, st: PoliticalState, col: Colony, picked: number | null, ui: HaulUi, send: (cmd: Envelope['cmd']) => void, rerender: () => void, check: (cmd: HaulCommand) => string | null): void {
  const body = findBody(state, col.bodyId)!;
  const people = peopleOn(body, st.id);
  const tot = haulTotals(st, body, col, people);
  const away = tot.road + tot.aboard + tot.gate;

  // ---- the planet
  el(pane, 'p', '', `${body.name} toplamı ${n(tot.total)} t (gösterge) · depolarda ${n(tot.lying)} · ayrılmış ${n(tot.ready)} · yolda ${n(away)}`, 'eh-total').title = 'Toplam yalnız göstergedir: harcanan malzeme karoların kendi depolarından çıkar ve oraya taşınır.';
  el(pane, 'p', 'hint', `Kapasite ${n(tot.lying)}/${n(tot.cap)} t · taşıma ekibi ${tot.teams.busy}/${tot.teams.max}${tot.aboard ? ` · araçta ${n(tot.aboard)} t` : ''}${tot.gate ? ` · dolu kapıda ${n(tot.gate)} t` : ''}`, 'eh-cap');
  // ---- what is in the way, and the way out
  const why = el(pane, 'div', '', '', 'eh-why');
  const troubles = haulTroubles(state, st, col);
  if (!troubles.length) el(why, 'p', 'hint', 'Taşımada darboğaz yok.');
  for (const t of troubles) {
    const row = el(why, 'div', 'lp-row ep-gap');
    row.dataset.why = t.id;
    el(row, 'span', 'warn', t.text);
    if (t.act) actButton(row, t.act, st, col, send);
  }
  // ---- does another carrier pay for itself (sim/freight; the AI asks the same)
  const offer = carrierOffer(state, st, col);
  const inv = el(pane, 'div', 'lp-row', '', 'eh-offer');
  el(inv, 'span', 'eh-grow', offer ? `Öneri: ${readyName(offer.cls, 'transport', offer.tpl as never)}, ${offerText(offer)}` : `Yeni taşıyıcı şu an kendini ödemez${troubles.some((t) => t.id === 'carrier' || t.id === 'route') ? '; otomasyon sipariş etmez' : ': ekipler ve eldeki araçlar yetiyor'}.`, 'eh-offer-text').title = 'Ekip saati, enerji/yakıt, aşınma, yükleme ve yol süresi ile aracın bedeli aynı ölçüyle karşılaştırılır.';
  if (offer && !troubles.some((t) => t.act?.kind === 'carrier')) actButton(inv, { kind: 'carrier', advice: offer }, st, col, send);
  const leave = button(inv, col.invest ? '✓ Kendiliğinden' : 'Kendiliğinden', col.invest ? 'Kendini ödeyen taşıyıcıyı otomasyon sipariş ediyor; kapat' : 'Kendini ödeyen taşıyıcıyı otomasyon günde bir kez sipariş etsin', () => send({ type: 'haul', op: 'invest', bodyId: body.id, on: !col.invest }), 'eh-invest');
  leave.classList.toggle('active', !!col.invest);
  leave.setAttribute('aria-pressed', String(!!col.invest));

  // ---- what lies where
  const all = places(st, body, col);
  const at = placeAt(st, body, col, ui.sector ?? -1) ?? placeAt(st, body, col, picked ?? -1) ?? [...all].sort((a, b) => b.used - a.used || a.sector - b.sector)[0];
  if (all.length > 1) {
    const row = el(pane, 'div', 'lp-row eh-places', '', 'eh-places');
    // The depots, then the fullest; any other tile is shown by selecting it on the map.
    const top = [...all].sort((a, b) => Number(b.depot) - Number(a.depot) || b.used - a.used || a.sector - b.sector).slice(0, PLACES);
    if (at && !top.some((p) => p.sector === at.sector)) top.splice(-1, 1, all.find((p) => p.sector === at.sector)!);
    for (const p of top.sort((a, b) => a.sector - b.sector)) {
      const share = Math.min(100, Math.round((p.used * 100) / Math.max(1, p.cap)));
      const b = button(row, `${p.depot ? '▣' : '▢'} s${p.sector} %${share}`, `Sektör ${p.sector} deposu: ${localLine(p)}`, () => ((ui.sector = p.sector), rerender()));
      b.dataset.sector = String(p.sector);
      b.classList.toggle('active', p.sector === at?.sector);
      b.classList.toggle('full', share >= 97);
      b.style.setProperty('--v', `${share}%`);
    }
  }
  if (all.length > PLACES) el(pane, 'p', 'hint', `+${all.length - PLACES} karo daha: haritada karoyu seçin.`);
  if (at) {
    const box = el(pane, 'div', 'eh-place', '', 'eh-place');
    box.dataset.sector = String(at.sector);
    const head = el(box, 'div', 'lp-row');
    el(head, 'strong', 'eh-grow', `Sektör ${at.sector} yerel stok: ${localLine(at)}`, 'eh-local');
    button(head, at.keep ? '🔒 Tutuluyor' : 'Tut', at.keep ? `Sektör ${at.sector} deposunu otomasyona aç` : `Sektör ${at.sector} deposundaki malzemeyi burada tut (yalnız ödenmiş emirler alır)`, () => send({ type: 'haul', op: 'keep', bodyId: body.id, sector: at.sector, on: !at.keep }), 'eh-keep');
    const list = pairs(at.mats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const short = pairs(at.want).filter(([m, w]) => (at.mats[m] ?? 0) < w);
    el(box, 'p', '', list.map(([m, v]) => `${MATERIAL_GLYPH[m]} ${low(m)} ${n(v)}`).join(' · ') || 'boş', 'eh-mats');
    if (short.length) el(box, 'p', 'hint', `Tesisler bekliyor: ${short.map(([m, w]) => `${low(m)} ${at.mats[m] ?? 0}/${w}`).join(' · ')}`, 'eh-want');
  }

  // ---- the ways in use
  const mode = col.haul?.mode ?? 'auto';
  const f = el(pane, 'div', 'lp-row', '', 'eh-filter');
  for (const [k, label] of FILTERS) button(f, label, `Taşıma listesi: ${label}`, () => ((ui.filter = k), rerender())).classList.toggle('active', ui.filter === k);
  const list = lanes(state, col, ui.filter);
  const box = el(pane, 'div', '', '', 'eh-lanes');
  if (!list.length) el(box, 'p', 'hint', 'Bu süzgeçte taşıma yok.');
  for (const w of list.slice(0, LANES)) {
    const row = el(box, 'div', 'lp-row eh-lane');
    row.dataset.lane = w.key;
    // The clock of a vehicle is its own leg; both are estimates.
    const hours = [w.eta, ...w.units.map((id) => {
      const u = state.units.find((x) => x.id === id);
      return u && aboard(col, id).length ? unitEtaH(state, u) : null;
    })].filter((x): x is number => x !== null);
    const who = [w.teams ? `${w.teams} ekip` : '', ...w.units.map((id) => `🚚#${id}`)].filter(Boolean).join(' ');
    el(row, 'span', 'eh-grow', `s${w.a} → s${w.b} · ${FOR_LABEL[w.for]} · ${n(w.t)} t ${w.top.slice(0, 2).map(low).join(', ')}${w.top.length > 2 ? ` +${w.top.length - 2}` : ''}${who ? ` · ${who}` : ''}`);
    el(row, 'span', 'ep-eta', hours.length ? `tahmini ~${Math.min(...hours)} sa` : w.gate ? 'kapıda bekliyor' : w.units.length ? 'araç yüke gidiyor' : `${w.age} saattir sırada`, 'eh-eta');
    if (w.free.length) button(row, '✕', `s${w.a} → s${w.b} taşımasını geri çağır (malzeme çıktığı yere döner)`, () => w.free.forEach((loadId) => send({ type: 'haul', op: 'cancel', bodyId: body.id, loadId })), 'eh-cancel');
  }
  if (list.length > LANES) el(box, 'p', 'hint', `+${list.length - LANES} yol daha (${n(list.slice(LANES).reduce((a, w) => a + w.t, 0))} t)`);

  // ---- who decides
  const mr = el(pane, 'div', 'lp-row', '', 'eh-mode');
  for (const [m, label, what] of MODES) {
    const b = button(mr, label, `Taşıma kipi: ${label}. ${what}`, () => send({ type: 'haul', op: 'mode', bodyId: body.id, mode: m }));
    b.dataset.mode = m;
    b.classList.toggle('active', m === mode);
    b.setAttribute('aria-pressed', String(m === mode));
  }
  if (mode === 'semi') {
    const { by, first } = col.haul!;
    const set = (x: { by?: 'teams' | 'vehicles' | undefined; first?: LoadFor | undefined }) => () => {
      const next = { by, first, ...x };
      send({ type: 'haul', op: 'mode', bodyId: body.id, mode: 'semi', ...(next.by ? { by: next.by } : {}), ...(next.first ? { first: next.first } : {}) });
    };
    const wr = el(pane, 'div', 'lp-row', '', 'eh-by');
    for (const [k, label] of [[undefined, 'Uygun olan'], ['teams', 'Ekipler'], ['vehicles', 'Araçlar']] as const) button(wr, label, `Taşıyan: ${label}`, set({ by: k })).classList.toggle('active', by === k);
    const pr = el(pane, 'div', 'lp-row', '', 'eh-first');
    for (const [k, label] of [[undefined, 'Sıra: dengeli'], ['site', 'Önce emir'], ['plant', 'Önce tesis'], ['clear', 'Önce depo']] as const) button(pr, label, `Öncelik: ${label}`, set({ first: k })).classList.toggle('active', first === k);
  }

  // ---- by hand: the carriers and single loads (closed unless opened)
  const d = el(pane, 'details', 'ep-detail', '', 'eh-hand');
  d.open = ui.hand;
  const fleet = carriers(state, st.id, body);
  el(d, 'summary', '', `Elle taşıma ve taşıyıcılar (${fleet.length})`).onclick = (e) => {
    e.preventDefault();
    ui.hand = !ui.hand;
    rerender();
  };
  if (!ui.hand) return;
  if (!fleet.length) el(d, 'p', 'hint', 'Yük bölmeli araç yok: yükleri taşıma ekipleri götürüyor.');
  for (const u of fleet.slice(0, 12)) {
    const v = u.vehicle!;
    const row = el(d, 'div', 'lp-row eh-unit');
    row.dataset.unit = String(u.id);
    if (v.legs) row.dataset.legs = v.legs.map(([s]) => s).join(',');
    el(row, 'span', 'eh-grow', `#${u.id} · ${figuresOf(body, v).cargoT} t${v.haulT ? ` · ${v.haulT} t yüklü` : ''}${v.run ? ` · rota s${v.run.a} → s${v.run.b}` : ''}${v.why ? ` · ${v.why}` : ''}`);
    button(row, v.lock ? '🔒 Benim' : 'Ayır', v.lock ? `#${u.id} aracını otomasyona geri ver` : `#${u.id} aracını kendime ayır (otomatik yük almaz)`, () => send({ type: 'haul', op: 'lock', unitIds: [u.id], on: !v.lock }), 'eh-lock');
    if (v.run) button(row, 'Rotayı bitir', `#${u.id} rotasını bitir`, () => send({ type: 'haul', op: 'route', unitId: u.id }), 'eh-route-end');
    else if (at && ui.to !== null) {
      const cmd: HaulCommand = { type: 'haul', op: 'route', unitId: u.id, a: at.sector, b: ui.to, ...(ui.m ? { m: ui.m } : {}) };
      button(row, 'Rota ver', `#${u.id} aracı s${at.sector} → s${ui.to} arasında sürekli taşısın`, () => send(cmd), 'eh-route', check(cmd));
    }
  }
  if (!at || all.length < 2) return;
  const have = MATERIALS.filter((m) => (at.mats[m] ?? 0) > 0);
  const row = el(d, 'div', 'lp-row', '', 'eh-send');
  el(row, 'span', '', `s${at.sector} →`);
  const pick = (id: string, aria: string, opts: [string, string][], now: string, set: (v: string) => void) => {
    const s = el(row, 'select');
    s.id = id;
    s.setAttribute('aria-label', aria);
    for (const [v, text] of opts) {
      const o = el(s, 'option', '', text);
      o.value = v;
      o.selected = v === now;
    }
    s.onchange = () => (set(s.value), rerender());
  };
  const goals = all.filter((p) => p.sector !== at.sector);
  if (ui.to === null || !goals.some((p) => p.sector === ui.to)) ui.to = goals[0]!.sector;
  if (!ui.m || !have.includes(ui.m)) ui.m = have[0] ?? '';
  pick('eh-to', 'Varış sektörü', goals.map((p) => [String(p.sector), `s${p.sector}`]), String(ui.to), (v) => (ui.to = Number(v)));
  pick('eh-m', 'Malzeme', have.map((m) => [m, `${MATERIAL_LABEL[m]} (${at.mats[m]})`]), ui.m, (v) => (ui.m = v as Material));
  button(row, '−', 'Miktarı azalt', () => ((ui.t = Math.max(5, ui.t - (ui.t > 20 ? 20 : 5))), rerender()));
  el(row, 'span', 'lp-share', `${ui.t} t`, 'eh-t');
  button(row, '+', 'Miktarı artır', () => ((ui.t = Math.min(2000, ui.t + (ui.t >= 20 ? 20 : 5))), rerender()));
  if (!ui.m) return;
  const cmd: HaulCommand = { type: 'haul', op: 'send', bodyId: body.id, a: at.sector, b: ui.to, m: ui.m, t: ui.t };
  const no = check(cmd);
  button(row, 'Taşı', `${ui.t} t ${low(ui.m)} s${at.sector} → s${ui.to}`, () => send(cmd), 'eh-send-go', no).classList.add('primary');
  if (no) el(d, 'p', 'hint', no, 'eh-send-why');
}

/** The figures behind a proposed carrier, in a line. */
const offerText = (a: CarrierAdvice): string => `${a.why}: günde ~${Math.round(a.tpd)} t${a.people ? `, ${a.people} kişiyi serbest bırakır` : ''}${a.days ? `, ~${a.days} günde bedelini çıkarır` : ''} (${a.have} taşıyıcı var)`;
function actButton(row: HTMLElement, a: HaulAct, st: PoliticalState, col: Colony, send: (cmd: Envelope['cmd']) => void): void {
  if (a.kind === 'carrier') {
    const { cls, tpl } = a.advice;
    const name = readyName(cls, 'transport', tpl as never);
    button(row, 'Üret: taşıyıcı', `${name} için nihai emir ver: ${offerText(a.advice)}`, () => send({ type: 'final', op: 'add', bodyId: col.bodyId, cls, role: 'transport', ...(tpl === 'std' ? {} : { tpl: tpl as never }), count: 1, prio: 2 }), 'eh-act-carrier');
  } else if (a.kind === 'free') button(row, 'Kilidi aç', `Sektör ${a.sector} deposunu otomasyona aç`, () => send({ type: 'haul', op: 'keep', bodyId: col.bodyId, sector: a.sector, on: false }), 'eh-act-free');
  else if (a.kind === 'auto') button(row, 'Otomatiğe al', 'Taşımayı otomatiğe al', () => send({ type: 'haul', op: 'mode', bodyId: col.bodyId, mode: 'auto' }), 'eh-act-auto');
  else gapButton(row, a, st, col, send);
}
