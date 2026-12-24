/**
 * LOJİSTİK-1.1 (DEC-0111): one matter on one screen, the same from wherever it is opened: what it is, how much there is and
 * where, why none is made and what helps, how to ask for it (once, or as a stock to keep), and every recipe side by side.
 * The short view answers "what do I do now"; what is rarely needed is folded.
 */
import { BUILD_COST_V2, MATERIAL_GLYPH, MATERIAL_LABEL, POWER_KW, type EconomyPlan } from '../sim/economy';
import { REGIME_GLYPH } from '../sim/environs';
import { FINAL_TONNES_MAX, finalCheck, type FinalCommand } from '../sim/finals';
import { BUILDING_JOBS, type ColonyFlows } from '../sim/life';
import { findBody } from '../sim/orbit';
import { materialView, PROBE_T, type MaterialView, type Standing } from '../sim/supply';
import { PARTS } from '../sim/vehicles';
import type { Envelope } from '../sim/commands';
import type { BuildingType, Colony, GameState, Material, PoliticalState } from '../sim/types';
import { BUILDING_STYLE } from './render';
import { actButton, matLink, goTo } from './materialLink';
import { MATERIAL_WHAT } from './materialText';
import { recipeCard } from './recipeCard';

export interface MaterialUi {
  /** Tonnes of the next one-time order. */
  n: number;
  /** Folded sections that are open. */
  open: string[];
}
export const newMaterialUi = (): MaterialUi => ({ n: 50, open: [] });
export interface MaterialHost {
  /** The panel's title row: name, state and the way back go there. */
  head: HTMLElement;
  state: GameState;
  st: PoliticalState;
  col: Colony;
  f: ColonyFlows;
  plan: EconomyPlan;
  ui: MaterialUi;
  send(cmd: Envelope['cmd']): void;
  rerender(): void;
  back(): void;
}
const STEP = 100;
const nf = (v: number): string => Math.round(v).toLocaleString('tr-TR');
const low = (m: Material): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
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
export const STANDING: Record<Standing, string> = { making: 'üretiliyor', full: 'hedef stok dolu', locked: 'araştırma gerekli', closed: 'sizin kilidiniz', stopped: 'üretilmiyor', unwanted: 'hedef yok' };
/** One sentence: how things stand this hour. */
export function standingText(v: MaterialView): string {
  const t = v.target + v.asked;
  if (v.standing === 'making') return `Şu an saatte ${nf(v.made)} t ${v.raw ? 'çıkarılıyor' : 'üretiliyor'}${v.used ? `, ${nf(v.used)} t kullanılıyor` : ''}.`;
  if (v.standing === 'full') return `Hedef stok (${nf(t)} t) dolu: tesisler başka işe bakıyor. Daha fazlası için bir kez sipariş verin veya hedefi yükseltin.`;
  if (v.standing === 'closed') return 'Üretimi siz kapattınız (hedef 0).';
  if (v.standing === 'unwanted') return `Kendiliğinden ${v.raw ? 'çıkarılmaz' : 'üretilmez'}: hedefi 0. Bir kez sipariş verin veya sürekli hedef koyun.`;
  if (v.m === 'water') return 'Pompaların işi: Besin satırında izlenir.';
  if (v.standing === 'locked') return `Henüz ${v.raw ? 'çıkarılamaz' : 'üretilemez'}. Nedeni ve çözümü:`;
  return v.hours !== null ? `Bu saat biten parti yok, ama önü açık (ilk ${PROBE_T} t ~${v.hours} sa).` : `Şu an ${v.raw ? 'çıkarılmıyor' : 'üretilmiyor'}. Nedeni ve çözümü:`;
}
/** Buildings and vehicle parts that are paid with it. */
export function paidWith(m: Material): { buildings: BuildingType[]; parts: boolean } {
  return { buildings: (Object.keys(BUILD_COST_V2) as BuildingType[]).filter((b) => (BUILD_COST_V2[b][m] ?? 0) > 0), parts: PARTS.some((p) => (p.cost[m] ?? 0) > 0) };
}

export function materialCard(pane: HTMLElement, h: MaterialHost, m: Material): void {
  const { state, st, col, ui } = h;
  const body = findBody(state, col.bodyId)!;
  const crew = Object.fromEntries((Object.entries(BUILDING_JOBS) as [BuildingType, readonly [string, number]][]).map(([b, [, n]]) => [b, n]));
  const v = materialView(state, st, col, m, h.f, h.plan, POWER_KW as Record<string, number>, crew);
  const box = el(pane, 'div', 'mat-card', '', 'ep-material');
  box.dataset.material = m;
  const { head } = h;
  button(head, '‹ Geri', 'Bir önceki listeye veya ayrıntıya dön', () => h.back(), 'mat-back');
  el(head, 'strong', 'mat-name', `${MATERIAL_GLYPH[m]} ${MATERIAL_LABEL[m]}`, 'mat-name');
  el(head, 'span', `mat-state ${v.standing}`, STANDING[v.standing], 'mat-state');

  // ---- why, and what helps
  el(box, 'p', v.standing === 'making' || v.standing === 'full' ? '' : 'warn', standingText(v), 'mat-standing');
  // A full store has no trouble to tell of; what would stop the next order is still worth a look.
  const gaps = v.standing === 'making' ? v.gaps.filter((g) => g.id !== 'raw') : v.gaps;
  for (const g of gaps) {
    const line = el(box, 'div', 'lp-row ep-gap', '', 'mat-gap');
    line.dataset.gap = g.id;
    line.dataset.key = `gap:${g.id}:${g.text.replace(/[\d.,/]+/g, '#')}`;
    el(line, 'span', v.standing === 'full' ? 'hint' : 'warn', v.standing === 'full' ? `Yeni sipariş için: ${g.text}` : g.text);
    if (g.act) actButton(line, g.act, st, col, h.send);
  }

  if (m !== 'water') {
    const nums = el(box, 'div', 'mat-nums', '', 'mat-nums');
    const num = (label: string, value: string, title: string, role: string) => {
      const c = el(nums, 'span', '', '', role);
      c.title = title;
      el(c, 'b', '', value);
      c.append(` ${label}`);
    };
    num('depolarda', `${nf(v.lying)} t`, 'Karo depolarında duran, kullanılabilir miktar', 'mat-lying');
    num('ayrılmış', `${nf(v.held)} t`, 'Siparişlere ödenmiş: başka işe kullanılamaz', 'mat-held');
    num('yolda', `${nf(v.road)} t`, 'Karolar arasında taşınan veya yola çıkmayı bekleyen', 'mat-road');
    num('toplam', `${nf(v.total)} t`, 'Gezegendeki toplam, üçünün toplamı: bir gösterge, ayrı bir stok değil', 'mat-total');
    num('t/sa', `+${nf(v.made)} −${nf(v.used)}`, 'Bu saatin üretimi ve tesis tüketimi', 'mat-rate');
    if (v.at.length) {
      const line = el(box, 'p', 'hint cost-row', '', 'mat-at');
      line.append('Durduğu karolar: ');
      for (const a of v.at.slice(0, 4)) button(line, `s${a.sector} ${nf(a.t)} t`, `Sektör ${a.sector} karosunu göster`, () => goTo({ to: 'tile', sector: a.sector, layer: 'surface' })).className = 'mat-link';
      if (v.at.length > 4) line.append(`ve ${v.at.length - 4} karo daha`);
    }
  }
  el(box, 'p', 'hint', MATERIAL_WHAT[m], 'mat-what');

  // ---- ask for it: once, or a stock to keep
  if (m !== 'water') {
    const order = (c: number): FinalCommand => ({ type: 'final', op: 'add', bodyId: col.bodyId, material: m, count: c, prio: 1 });
    const row = el(box, 'div', 'lp-row mat-order', '', 'mat-order');
    el(row, 'span', 'mat-lab', 'Bir kez');
    const n = Math.max(10, Math.min(FINAL_TONNES_MAX, ui.n));
    const step = n >= 200 ? 100 : n >= 50 ? 50 : 10;
    const set = (x: number) => () => ((ui.n = Math.max(10, Math.min(FINAL_TONNES_MAX, x))), h.rerender());
    button(row, '−', 'Sipariş miktarını azalt', set(n - (n > 200 ? 100 : n > 50 ? 50 : 10)), 'mat-less').disabled = n <= 10;
    el(row, 'span', 'lp-share', `${n} t`, 'mat-n');
    button(row, '+', 'Sipariş miktarını artır', set(n + step), 'mat-more').disabled = n >= FINAL_TONNES_MAX;
    button(row, v.raw ? 'Bir kez çıkar' : 'Bir kez üret', `${n} t ${MATERIAL_LABEL[m]} için bir kez sipariş ver`, () => h.send(order(n)), 'mat-go', v.standing === 'closed' ? 'önce üretim kilidini açın' : finalCheck(state, st.id, order(n))).classList.add('primary');
    for (const o of (col.finals ?? []).filter((x) => x.material === m)) {
      const line = el(box, 'div', 'lp-row', '', 'mat-pending');
      el(line, 'span', '', `Sipariş: ${nf(o.made)}/${nf(o.count)} t ${v.raw ? 'çıkarıldı' : 'üretildi'}`);
      button(line, 'İptal', `${MATERIAL_LABEL[m]} siparişini iptal et (üretilen kalır)`, () => h.send({ type: 'final', op: 'cancel', bodyId: col.bodyId, orderId: o.id }), 'mat-cancel');
    }
    const t = v.target;
    const target = (x: number | null) => h.send({ type: 'setTarget', bodyId: col.bodyId, material: m, amount: x });
    const tr = el(box, 'div', 'lp-row mat-target', '', 'mat-target');
    el(tr, 'span', 'mat-lab', 'Sürekli stok');
    button(tr, '−', `${MATERIAL_LABEL[m]} hedefini azalt`, () => target(Math.max(0, t - STEP)), 'mat-t-less').disabled = t <= 0;
    el(tr, 'span', 'lp-share', `${nf(t)} t`, 'mat-t');
    const shut = v.raw && v.standing === 'locked' ? 'önce araştırma' : null;
    button(tr, '+', `${MATERIAL_LABEL[m]} hedefini artır`, () => target(t + STEP), 'mat-t-more', shut);
    button(tr, 'Otomatik', `${MATERIAL_LABEL[m]} hedefini otomatiğe döndür`, () => target(null), 'mat-auto').disabled = !v.byHand;
    button(tr, 'Kapat', `${MATERIAL_LABEL[m]} üretimini kapat (hedef 0)`, () => target(0), 'mat-shut').disabled = col.targets[m] === 0;
    el(box, 'p', 'hint', `${v.byHand ? 'Hedefi siz verdiniz' : 'Otomatik hedef, nüfusa göre'}${v.asked ? `; siparişler ${nf(v.asked)} t fazlasını istiyor` : ''}. Stok hedefin altına inince üretim kendiliğinden başlar.`, 'mat-target-note');
  }

  // ---- recipes, or where raw matter comes from
  if (v.ways.length) {
    el(box, 'h4', '', `Tarifler (${v.ways.length})`, 'mat-ways-head');
    recipeCard(box, state, st, col, body, m, v.ways, h.send);
  }
  if (v.raw && m !== 'water' || m === 'biomass') {
    el(box, 'h4', '', 'Nereden gelir', 'mat-from-head');
    const s = v.sources;
    if (m !== 'biomass') {
      const line = el(box, 'p', 'cost-row', '', 'mat-deposits');
      line.append(`${REGIME_GLYPH.deposit} Bilinen yataklar: `);
      for (const d of s.deposits.slice(0, 4)) button(line, `s${d.sector}${d.layer === 'underground' ? ' derin' : ''} ${d.exact ? '' : '~'}${nf(d.tonnes)} t${d.own ? '' : ' (sahipsiz)'}`, `Sektör ${d.sector} yatağını haritada göster`, () => goTo({ to: 'tile', sector: d.sector, layer: d.layer }), 'mat-deposit').className = 'mat-link';
      if (!s.deposits.length) line.append('henüz yok');
      else if (s.deposits.length > 4) line.append(`ve ${s.deposits.length - 4} tane daha`);
      if (s.unread) el(box, 'p', 'hint', `${s.unread} karo analiz edilmedi: oralarda ne olduğu bilinmiyor.`, 'mat-unread');
    }
    for (const e of s.env) el(box, 'p', 'hint', `${REGIME_GLYPH[e.src.regime]} ${e.src.name}: en iyi s${e.sector}, verim %${Math.round(e.grade / 10)} (toplayıcı)${e.lock ? ` · ${e.lock}` : ''}`, 'mat-env');
    if (s.works.length) el(box, 'p', 'hint', `Çalışabilecek tesisleriniz: ${s.works.slice(0, 6).map((i) => `s${i}`).join(', ')}`, 'mat-works');
  }

  // ---- folded: uses, reserve
  const fold = (key: string, title: string): HTMLElement | null => {
    const d = el(box, 'details', 'ep-detail', '', `mat-fold-${key}`);
    d.open = ui.open.includes(key);
    el(d, 'summary', '', title).onclick = (e) => {
      e.preventDefault();
      ui.open = ui.open.includes(key) ? ui.open.filter((x) => x !== key) : [...ui.open, key];
      h.rerender();
    };
    return d.open ? d : null;
  };
  const uses = fold('uses', 'Nerede kullanılır');
  if (uses) {
    const outs = [...new Set(v.uses.map((p) => p.out))];
    if (outs.length) {
      const line = el(uses, 'p', 'cost-row', '', 'ep-uses');
      line.append('Tariflerde: ');
      for (const o of outs) matLink(line, o, low(o));
    }
    const paid = paidWith(m);
    if (paid.buildings.length) el(uses, 'p', '', `Yapılarda: ${paid.buildings.map((b) => BUILDING_STYLE[b].label).join(', ')}`, 'mat-buildings');
    if (paid.parts) el(uses, 'p', '', 'Araçlarda: gövde veya parça malzemesi', 'mat-parts');
    if (!outs.length && !paid.buildings.length && !paid.parts && m !== 'nuclearFuel') el(uses, 'p', 'hint', 'Bugün onu isteyen tarif, yapı veya araç yok.', 'mat-unused');
    if (m === 'nuclearFuel') el(uses, 'p', '', 'Yapılarda: nükleer santralin yakıtı (isteğe bağlı)');
  }
  if (m !== 'water') {
    const keep = fold('keep', 'Dokunulmaz rezerv');
    if (keep) {
      const r = col.reserves?.[m] ?? 0;
      const row = el(keep, 'div', 'lp-row', '', 'ep-reserve');
      const set = (x: number) => h.send({ type: 'setTarget', bodyId: col.bodyId, material: m, amount: col.targets[m] ?? null, reserve: x > 0 ? x : null });
      button(row, '−', `${MATERIAL_LABEL[m]} asgari rezervini azalt`, () => set(Math.max(0, r - STEP))).disabled = r <= 0;
      el(row, 'span', 'lp-share', `asgari rezerv ${r} t`);
      button(row, '+', `${MATERIAL_LABEL[m]} asgari rezervini artır`, () => set(r + STEP));
      el(keep, 'p', 'hint', 'Tesisler ve siparişler bu miktarın altına inmez.');
    }
  }
  // Lines that come and go must not replace the button under the finger (morph): what is there once is matched by its role.
  for (const c of Array.from(box.children) as HTMLElement[]) if (c.dataset.role && !c.dataset.key && box.querySelectorAll(`:scope > [data-role="${c.dataset.role}"]`).length === 1) c.dataset.key = c.dataset.role;
}
