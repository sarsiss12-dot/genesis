/**
 * ENDÜSTRİ-2A: the processes of a class side by side: what goes in, what is lost, energy and labour per tonne, what the
 * product is like, and why one cannot run now. The player chooses a wish (cheap, light, strong) or one process; the
 * numbers are the planner's own (sim/processes), so the comparison is what the next hour pays.
 */
import { MATERIAL_LABEL } from '../sim/economy';
import { KITS, kitGain } from '../sim/kits';
import { costOf, PREFER, PREFER_LABEL, PROCESS, processLock, qualityOf, waysOf, type Process, type Quality } from '../sim/processes';
import { researchAct } from '../sim/finals';
import { handOf } from '../sim/stores';
import type { WayView } from '../sim/supply';
import type { Envelope } from '../sim/commands';
import type { Body, Colony, GameState, Material, PoliticalState } from '../sim/types';
import { actButton, matLink } from './materialLink';

const low = (m: Material) => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
const FLUID: Record<string, string> = { water: 'su', ammonia: 'amonyak', methane: 'metan', formamide: 'formamid' };
const nf = (v: number) => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('tr-TR');
export const inputsText = (p: Process): string => [...p.list.map(([m, v]) => `${v} ${low(m)}`), ...(p.fluid ? [`${p.fluid.t} ${FLUID[p.fluid.kind]}`] : [])].join(' + ');
/** What a class of this quality is like against the base, in words and percent; empty for the base. */
export function qualityText(q: Quality): string {
  const pct = (v: number) => `%${Math.round(v / 10)}`;
  return [q.mass !== 1000 ? `kütle ${pct(q.mass)}` : '', q.strength !== 1000 ? `dayanım ${pct(q.strength)}` : '', q.heat !== 1000 ? `ısı ${pct(q.heat)}` : '', q.loss !== 1000 ? `kayıp ${pct(q.loss)}` : ''].filter(Boolean).join(' · ');
}
/** The ways a colony of this solvent can make fuel, or the technology that opens them. */
export function fuelWays(me: Pick<PoliticalState, 'research'>, solvent: string): string {
  const ways = waysOf('fuel').filter((p) => !p.fluid || p.fluid.kind === solvent);
  const names = ways.map((p) => p.name.toLocaleLowerCase('tr')).join(' veya ');
  return processLock(me, ways[0]!) ? `kilitli (${names}; ${processLock(me, ways[0]!)})` : `rafineride: ${names}`;
}
export function recipeCard(box: HTMLElement, s: GameState, me: PoliticalState, col: Colony, body: Body, m: Material, ways: readonly WayView[], send: (cmd: Envelope['cmd']) => void): void {
  const el = (p: HTMLElement, tag: string, cls = '', text = '', role = ''): HTMLElement => {
    const e = p.appendChild(document.createElement(tag));
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (role) e.dataset.role = role;
    return e;
  };
  const kit = KITS.find((k) => k.m === m);
  if (kit) el(box, 'p', 'hint', `Kullanım: her gün donatım, ${kit.what} +%${kitGain(kit, qualityOf(col, m)) / 10}${col.kits?.[kit.m] ? ' (bugün etkin)' : ' (bugün donatılmadı)'}; yokluğu hiçbir tesisi durdurmaz`, 'ep-kit');
  if (m === 'nuclearFuel') el(box, 'p', 'hint', 'Kullanım: nükleer santral (isteğe bağlı)', 'ep-kit');
  const q = qualityText(qualityOf(col, m));
  if (q && (col.stock[m] ?? 0) > 0) el(box, 'p', 'hint', `Stok niteliği (ağırlıklı ortalama): ${q}`, 'ep-quality');
  if (ways.length) {
    const want = col.prefer?.[m] ?? null;
    const set = (way: string | null) => send({ type: 'setRecipe', bodyId: body.id, material: m, way });
    const head = el(box, 'div', 'lp-row', '', 'ep-prefer');
    const chip = (key: string | null, text: string, aria: string) => {
      const b = el(head, 'button', want === key ? 'active' : '', text) as HTMLButtonElement;
      b.dataset.prefer = key ?? 'auto';
      b.setAttribute('aria-label', aria);
      b.setAttribute('aria-pressed', String(want === key));
      b.onclick = () => set(key);
    };
    if (ways.length > 1) {
      chip(null, 'Otomatik', `${MATERIAL_LABEL[m]}: tarif otomatik (kıt olanı tüketmeyen ilk tarif)`);
      for (const k of PREFER) chip(k, PREFER_LABEL[k], `${MATERIAL_LABEL[m]}: ${PREFER_LABEL[k].toLocaleLowerCase('tr')} tarifi yeğle`);
    }
    const fac = ways[0]!.p.facility;
    if (!body.sectors.some((q) => q.owner === me.id && (q.buildings[fac] ?? 0) + (q.undergroundBuildings[fac] ?? 0) > 0)) el(box, 'p', 'warn', `Bu kolonide ${fac === 'refinery' ? 'rafineri' : 'atölye'} yok: önce kurulmalı`, 'ep-no-plant');
    const list = el(box, 'div', 'way-list', '', 'ep-ways');
    for (const w of ways) {
      const p = w.p;
      const b = el(list, 'div', `way${want === p.id ? ' active' : ''}${w.why ? ' blocked' : ''}`);
      b.dataset.way = p.id;
      el(b, 'strong', '', `${p.name}${w.runs ? ` · son saat ${w.runs * p.amount} t` : ''}`);
      const io = el(b, 'p', 'cost-row', '', 'way-io');
      p.list.forEach(([k, v], i) => {
        if (i) io.append(' + ');
        matLink(io, k, `${v} ${low(k)}`, handOf(col, k) < v);
      });
      io.append(`${p.fluid ? `${p.list.length ? ' + ' : ''}${p.fluid.t} ${FLUID[p.fluid.kind]}` : ''} → ${p.amount} t${p.waste ? ` + ${p.waste} t artık` : ''}`);
      el(b, 'small', '', `${p.facility === 'refinery' ? 'Rafineri' : 'Atölye'} · tesis başına ${nf(w.hours * 60)} dk/parti · ${nf(w.kwh / p.amount)} kWh/t · ${nf(w.labour / p.amount)} kişi-sa/t · maliyet ${nf(costOf(p))}`, 'way-need');
      const t = qualityText(p.quality);
      if (t) el(b, 'small', 'way-q', t);
      if (p.stopgap) el(b, 'small', '', 'yalnız darlıkta (pahalı çıkış yolu)');
      if (w.why) el(b, 'small', 'warn', w.why, 'way-why');
      const act = el(b, 'div', 'lp-row');
      if (w.tech.length) actButton(act, researchAct(me, w.tech), me, col, send);
      if (ways.length > 1 && !w.never) {
        const c = el(act, 'button', want === p.id ? 'active' : '', want === p.id ? 'Seçili: bırak' : 'Yalnız bunu kullan', 'way-pick') as HTMLButtonElement;
        c.setAttribute('aria-pressed', String(want === p.id));
        c.setAttribute('aria-label', want === p.id ? `${p.name} seçimini kaldır (otomatik)` : `${MATERIAL_LABEL[m]} yalnız ${p.name} ile üretilsin`);
        c.onclick = () => set(want === p.id ? null : p.id);
      }
    }
    if (want && PROCESS.has(want)) el(box, 'p', 'hint', 'Seçili tarifin girdisi biterse bu sınıf durur; diğerleri sürer.', 'ep-way-note');
  }
}
