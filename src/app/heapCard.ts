/**
 * ENDÜSTRİ-2B: tailings and the flow of production, in the numbers of the last completed hour.
 */
import { lastStep, MATERIAL_LABEL, type EconomyPlan } from '../sim/economy';
import { ENV, REGIME_GLYPH } from '../sim/environs';
import { PROCESS } from '../sim/processes';
import { canSeparate } from '../sim/research';
import { FILL_COST, filling, haulRate, HEAP_FREE_T, heapView, TAILINGS, TAILINGS_LABEL } from '../sim/tailings';
import type { Envelope } from '../sim/commands';
import type { Body, Colony, GameState, Material, PoliticalState, Resource, Sector } from '../sim/types';
import { RESOURCE_SYMBOL } from '../sim/knowledge';
import { massText } from './oreCard';

const el = (p: HTMLElement, tag: string, cls = '', text = '', role = ''): HTMLElement => {
  const e = p.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
};
const partsText = (parts: Partial<Record<Resource, number>> | undefined): string => (Object.entries(parts ?? {}) as [Resource, number][]).sort((a, b) => b[1] - a[1]).map(([r, v]) => `${RESOURCE_SYMBOL[r]} ${massText(v)}`).join(' · ');

/** One heap in a few lines (null: none yet). */
export function heapText(me: PoliticalState, col: Pick<Colony, 'tailings'>, sec: Sector): string[] {
  if (!sec.heap) return [];
  const v = heapView(me, sec.heap);
  const slow = 1000 - haulRate(sec.heap);
  const fill = filling(col, sec.heap);
  return [
    `Artık yığını: ${massText(v.t)}${v.back ? ` · geri doldurulan ${massText(v.back)}` : ''}`,
    v.unread ? 'İçindeki bileşenler ayırt edilmedi: İleri jeoloji (ölçüm) gerekir' : v.parts ? `İçinde ayrılmamış: ${partsText(v.parts)}${canSeparate(me) ? '' : ' (Yan ürün ayrıştırma ile geri kazanılır)'}` : 'İçinde ayrılabilir bileşen yok',
    fill ? `Kaya ocağa geri dolduruluyor: maden işi −%${FILL_COST / 10}` : slow > 0 ? `Yığın ${massText(HEAP_FREE_T)} üstünde: taşıma maden işini −%${slow / 10} yavaşlatıyor` : '',
  ].filter(Boolean);
}
export function heapLines(box: HTMLElement, me: PoliticalState, col: Colony, sec: Sector): void {
  const l = heapText(me, col, sec);
  if (!l.length) return;
  const d = el(box, 'div', 'ore-card', '', 'heap-card');
  l.forEach((t, k) => el(d, 'p', k ? 'hint' : '', t));
}

/** Tailings of the whole colony and the way with them. */
export function tailingsPanel(pane: HTMLElement, me: PoliticalState, col: Colony, body: Body, send: (cmd: Envelope['cmd']) => void): void {
  const heaps = body.sectors.filter((q) => q.owner === me.id && q.heap);
  if (!heaps.length) return;
  const box = el(pane, 'div', 'ep-detail', '', 'ep-tailings');
  const sum: Partial<Record<Resource, number>> = {};
  let t = 0;
  let unread = false;
  for (const q of heaps) {
    const v = heapView(me, q.heap!);
    t += v.t;
    unread ||= !!v.unread;
    for (const [r, x] of Object.entries(v.parts ?? {}) as [Resource, number][]) sum[r] = (sum[r] ?? 0) + x;
  }
  const parts = partsText(sum);
  el(box, 'p', '', `Artık yığınları: ${heaps.length} karoda ${massText(t)}${col.gross?.rework ? ` · geri kazanılan ${massText(col.gross.rework)}` : ''}`);
  el(box, 'p', 'hint', unread ? 'Bileşenler ayırt edilmedi: İleri jeoloji (ölçüm) gerekir' : parts ? `Ayrılmamış: ${parts}` : 'Ayrılabilir bileşen yok');
  const row = el(box, 'div', 'lp-row', '', 'ep-tailings-way');
  for (const k of ['auto', ...TAILINGS] as const) {
    const on = (col.tailings ?? 'auto') === k;
    const b = el(row, 'button', on ? 'active' : '', TAILINGS_LABEL[k]) as HTMLButtonElement;
    b.dataset.tail = k;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', `Artık yönetimi: ${TAILINGS_LABEL[k]}`);
    b.onclick = () => send({ type: 'setTailings', bodyId: body.id, mode: k === 'auto' ? null : k });
  }
  el(box, 'p', 'hint', col.tailings === 'keep' ? 'Yığınlar olduğu gibi kalır; geri kazanım durur.' : col.tailings === 'fill' ? `Kaya hemen geri doldurulur (maden işi −%${FILL_COST / 10}); boş kalan rafineri işi bileşenleri geri kazanır.` : 'Boş kalan rafineri işi bileşenleri geri kazanır; yığın madeni yavaşlatınca kaya geri doldurulur.');
}

/** What went where in the last hour, or will in this one: sources, by-products, processes, waste. */
export function flowPanel(pane: HTMLElement, s: GameState, col: Colony, ahead: EconomyPlan, open: boolean, toggle: (open: boolean) => void): void {
  // A client of a shared game does not compute the hours itself: it shows what this hour is planned to do.
  const done = lastStep(col);
  const past = !!done && s.tick - done.tick <= 60;
  const d = pane.appendChild(document.createElement('details'));
  d.dataset.role = 'ep-flow';
  d.open = open;
  // The tap itself, not the later toggle event: a panel redrawn in between would lose it.
  el(d, 'summary', '', `Üretim akışı (${past ? 'son saat' : 'bu saatin planı'})`).onclick = (e) => {
    e.preventDefault();
    toggle(!open);
  };
  if (!open) return;
  const plan = past ? done.plan : ahead;
  const low = (m: Material) => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
  const add = (map: Map<string, number>, k: string, v: number) => map.set(k, (map.get(k) ?? 0) + v);
  const line = (head: string, map: Map<string, number>, role: string) => {
    if (map.size) el(d, 'p', '', `${head}: ${[...map].map(([k, v]) => `${k} +${v} t`).join(', ')}`, role);
  };
  const mined = new Map<string, number>();
  const by = new Map<string, number>();
  const env = new Map<string, number>();
  const re = new Map<string, number>();
  for (const m of plan.mines) {
    if (m.res && m.amount) add(mined, low(m.res), m.amount);
    for (const [r, t] of m.by ?? []) add(by, low(r), t);
  }
  for (const c of plan.collect) if (c.src && c.amount) add(env, `${REGIME_GLYPH[ENV[c.src].regime]} ${low(ENV[c.src].res)}`, c.amount);
  for (const w of plan.rework) for (const [r, t] of w.got) add(re, low(r), t);
  line(`${REGIME_GLYPH.deposit} Maden`, mined, 'flow-mine');
  line('Çevre', env, 'flow-env');
  line('Yan ürün', by, 'flow-by');
  line('Artıktan', re, 'flow-rework');
  let any = mined.size + env.size + by.size + re.size > 0;
  for (const f of plan.facilities) for (const b of f.batches) {
    const p = PROCESS.get(b.process)!;
    any = true;
    el(d, 'p', '', `${f.facility === 'refinery' ? 'Rafineri' : 'Atölye'} · ${p.name}: ${p.list.map(([m, v]) => `−${v * b.n} ${low(m)}`).join(', ')} → +${p.amount * b.n} ${low(p.out)}${p.waste ? ` (${p.waste * b.n} t artık)` : ''}`, 'flow-process');
  }
  if (!any) el(d, 'p', 'hint', 'Bu saat üretim yok');
}
