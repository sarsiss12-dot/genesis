/**
 * ENDÜSTRİ-2A: the processes of a class side by side: what goes in, what is lost, energy and labour per tonne, what the
 * product is like, and why one cannot run now. The player chooses a wish (cheap, light, strong) or one process; the
 * numbers are the planner's own (sim/processes), so the comparison is what the next hour pays.
 */
import { INPUT_FLOOR, lastStep, MATERIAL_LABEL, POWER_KW } from '../sim/economy';
import { BUILDING_JOBS } from '../sim/life';
import { KITS, kitGain } from '../sim/kits';
import { costOf, energyKwh, labourH, PREFER, PREFER_LABEL, PROCESS, PROCESSES, processLock, qualityOf, waysOf, type Process, type Quality } from '../sim/processes';
import { envOffers, REGIME_GLYPH } from '../sim/environs';
import { designOf } from '../sim/speciesRules';
import type { Envelope } from '../sim/commands';
import { RESOURCES, type Body, type Colony, type GameState, type Material, type PoliticalState } from '../sim/types';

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
/** Why a process does not run now (null: it could). */
export function wayBlock(s: GameState, me: PoliticalState, col: Colony, body: Body, p: Process): string | null {
  const lock = processLock(me, p);
  if (lock) return lock;
  const solvent = designOf(s, me.id).solvent;
  if (p.fluid && p.fluid.kind !== solvent) return `koloninin çözücüsü ${FLUID[p.fluid.kind]} değil`;
  if (p.carbonLife && body.climate?.life !== 'carbon' && body.climate?.life !== 'carbonSilicon') return 'yerli yaşam karbon temelli değil';
  const miss = p.list.filter(([m, v]) => (col.stock[m] ?? 0) - v < Math.max(col.reserves?.[m] ?? 0, (RESOURCES as readonly string[]).includes(m) ? INPUT_FLOOR : 0));
  return miss.length ? `eksik girdi: ${miss.map(([m]) => `${low(m)} (${Math.floor(col.stock[m] ?? 0)} t)`).join(', ')}` : null;
}

export function recipeCard(box: HTMLElement, s: GameState, me: PoliticalState, col: Colony, body: Body, m: Material, send: (cmd: Envelope['cmd']) => void): void {
  const el = (p: HTMLElement, tag: string, cls = '', text = '', role = ''): HTMLElement => {
    const e = p.appendChild(document.createElement(tag));
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (role) e.dataset.role = role;
    return e;
  };
  // Where raw matter comes from: deposits, surroundings (with the regime marks of the map).
  if ((RESOURCES as readonly string[]).includes(m) && m !== 'water' || m === 'biomass') {
    const env = new Map<string, string>();
    for (const q of body.sectors) if (q.owner === me.id) for (const o of envOffers(body, q)) if (o.src.res === m) env.set(o.src.id, `${REGIME_GLYPH[o.src.regime]} ${o.src.name}`);
    el(box, 'p', 'hint', `Kaynak: ${[...(m === 'biomass' ? [] : [`${REGIME_GLYPH.deposit} yatak (maden, sonlu)`]), ...env.values()].join(' · ') || 'bu gezegende yok'}`, 'ep-sources');
  }
  const kit = KITS.find((k) => k.m === m);
  if (kit) el(box, 'p', 'hint', `Kullanım: her gün donatım, ${kit.what} +%${kitGain(kit, qualityOf(col, m)) / 10}${col.kits?.[kit.m] ? ' (bugün etkin)' : ' (bugün donatılmadı)'}; yokluğu hiçbir tesisi durdurmaz`, 'ep-kit');
  if (m === 'nuclearFuel') el(box, 'p', 'hint', 'Kullanım: nükleer santral (isteğe bağlı)', 'ep-kit');
  const q = qualityText(qualityOf(col, m));
  if (q && (col.stock[m] ?? 0) > 0) el(box, 'p', 'hint', `Stok niteliği (ağırlıklı ortalama): ${q}`, 'ep-quality');
  const ways = waysOf(m);
  if (ways.length) {
    const ls = lastStep(col);
    const made = new Map<string, number>();
    if (ls && s.tick - ls.tick <= 60) for (const fac of ls.plan.facilities) for (const b of fac.batches) made.set(b.process, (made.get(b.process) ?? 0) + b.n);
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
    const fac = ways[0]!.facility;
    if (!body.sectors.some((q) => q.owner === me.id && (q.buildings[fac] ?? 0) + (q.undergroundBuildings[fac] ?? 0) > 0)) el(box, 'p', 'warn', `Bu kolonide ${fac === 'refinery' ? 'rafineri' : 'atölye'} yok: önce kurulmalı`, 'ep-no-plant');
    const list = el(box, 'div', 'way-list', '', 'ep-ways');
    for (const p of ways) {
      const why = wayBlock(s, me, col, body, p);
      const n = made.get(p.id) ?? 0;
      const b = el(list, 'button', `way${want === p.id ? ' active' : ''}${why ? ' blocked' : ''}`) as HTMLButtonElement;
      b.dataset.way = p.id;
      b.setAttribute('aria-pressed', String(want === p.id));
      b.title = want === p.id ? 'Seçimi kaldır (otomatik)' : 'Yalnız bu tarifle üret';
      b.onclick = () => set(want === p.id ? null : p.id);
      const crew = BUILDING_JOBS[p.facility]?.[1] ?? 0;
      el(b, 'strong', '', `${p.name}${n ? ` · son saat ${n * p.amount} t` : ''}`);
      el(b, 'span', '', `${inputsText(p)} → ${p.amount} t${p.waste ? ` + ${p.waste} t artık` : ''}`);
      el(b, 'small', '', `${nf(energyKwh(p, POWER_KW[p.facility]) / p.amount)} kWh/t · ${nf(labourH(p, crew) / p.amount)} kişi-sa/t · maliyet ${nf(costOf(p))}`);
      const t = qualityText(p.quality);
      if (t) el(b, 'small', 'way-q', t);
      if (p.stopgap) el(b, 'small', '', 'yalnız darlıkta (pahalı çıkış yolu)');
      if (why) el(b, 'small', 'warn', why);
    }
    if (want && PROCESS.has(want)) el(box, 'p', 'hint', 'Seçili tarifin girdisi biterse bu sınıf durur; diğerleri sürer.', 'ep-way-note');
  }
  const uses = PROCESSES.filter((p) => m in p.inputs);
  if (uses.length) el(box, 'p', 'hint', `Kullanan tarifler: ${uses.map((p) => `${p.name} (${low(p.out)})`).join(', ')}`, 'ep-uses');
}
