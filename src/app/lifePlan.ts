/**
 * KOLONİ-1.1 (K11-03): what keeps a settlement alive between two ships, in lines a player can act on, and what its first growth
 * takes, in the order it can be had. The reckoning is lifeline.ts; nothing is ordered here without a tap.
 */
import { CAMP_MOST, campFig, campRoom, campsOf } from '../sim/camps';
import { claimCost, claimPreview } from '../sim/claim';
import { validateCommand, type Command } from '../sim/commands';
import { kitOfStyle } from '../sim/habitat';
import { LIQUID_KG, RATION_KG } from '../sim/hold';
import type { Larder } from '../sim/craft';
import type { Lifeline } from '../sim/lifeline';
import { lodesAt } from '../sim/spaceMining';
import { isAssayed, MATERIAL_LABEL } from '../sim/economy';
import { handOf, pairs, roomOf, sumOf } from '../sim/stores';
import type { Body, Colony, GameState, Material, PoliticalState, Resource } from '../sim/types';
import { styleOf } from '../sim/vehicles';
import { kgText, loadText } from './settleView';

const low = (m: Material): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
const num = (x: number, d = 0): string => x.toLocaleString('tr-TR', { maximumFractionDigits: d });
const days = (d: number): string => (d < 2 ? `~${num(Math.max(1, Math.round(24 * d)))} saat` : `~${num(Math.round(d))} gün`);
const small = (kg: number): string => `${num(kg, kg < 10 ? 1 : 0)} kg`;
const both = (l: Larder): string => `${kgText(Math.round(l.food * RATION_KG))} besin, ${kgText(Math.round(l.liquid * LIQUID_KG))} sıvı`;
const line = (p: HTMLElement, cls: string, text: string, role: string): HTMLElement => {
  const e = p.appendChild(document.createElement('small'));
  e.className = cls;
  e.textContent = text;
  e.dataset.role = role;
  return e;
};
/** Ships that it takes to bring what is short, each with what one can carry in that window. */
export const shipsFor = (l: Lifeline): number => (l.each ? Math.max(1, Math.ceil(Math.max(l.lack.food / Math.max(1, l.each.food), l.lack.liquid / Math.max(1, l.each.liquid), l.care.lack / Math.max(1, l.care.each)))) : 0);

/** The stock, how fast it goes, when the ship after this one can be there at the earliest, and whether that is in time. */
export function renderLifeline(box: HTMLElement, l: Lifeline, on: 'settle' | 'supply' | 'now'): void {
  const s = box.appendChild(document.createElement('section'));
  s.className = 'life-plan';
  s.dataset.role = 'life-plan';
  const h = s.appendChild(document.createElement('b'));
  h.textContent = 'Yaşam hattı';
  const when = on === 'settle' ? 'İnişte depoda' : on === 'supply' ? 'Bu ikmal inince depoda' : 'Bugün depoda';
  line(s, 'hint', `${when} ${both(l.stock)}${l.coming.food || l.coming.liquid ? ' (emri verilmiş ikmaller dahil)' : ''}: ${l.lasts === null ? 'orada üretilen yetiyor' : `${num(l.people)} kişiye ${days(l.lasts)} yeter`}`, 'life-stock');
  if (l.people > 0 && l.lasts !== null) line(s, 'hint', `Günde ${small(l.day.food * RATION_KG)} besin, ${small(l.day.liquid * LIQUID_KG)} sıvı (kişi başına ${num((l.day.food * RATION_KG) / l.people, 2)} ve ${num((l.day.liquid * LIQUID_KG) / l.people, 2)} kg). Elektrik kesilirse bahçe ve geri kazanım durur: günde ${small(l.dark.food * RATION_KG)} besin, ${small(l.dark.liquid * LIQUID_KG)} sıvı`, 'life-use');
  line(s, 'hint', `Kiler ${both(l.room)} alır; fazlası getiren gemide durur ve oradan yenir`, 'life-room');
  if (l.early > 0) line(s, 'vp-warn', `⚠ Bu ikmal inmeden ${days(l.early)} önce stok biter`, 'life-early');
  const until = l.next ? l.next.arriveD - l.fromD : 0;
  line(s, l.care.days < until ? 'vp-warn' : 'hint', `${l.care.days < until ? '⚠ ' : ''}Kit bakımı: ${num(l.care.have)} t ${low(l.care.m)} ile kit ${days(l.care.days)} çalışır${l.care.days < until ? `; sonraki ikmalden önce durur, yüke en az ${num(Math.max(1, l.care.lack))} t ekleyin` : ''}`, 'life-care');
  if (l.lasts === null) return;
  if (l.next) {
    line(s, 'hint', `${on === 'now' ? 'Şimdi hazırlanan bir ikmal' : 'Bundan sonraki ikmal'} en erken ${days(l.next.goD)} sonra kalkar, ${days(l.next.arriveD)} sonra varır (bugünkü hesap, söz değildir)`, 'life-next');
    if (l.gap! < 0) line(s, 'vp-warn', `⚠ Stok ondan ${days(-l.gap!)} önce biter. Köprü için ${both(l.lack)} daha gerekir: ${on === 'now' ? '' : 'aynı pencereye '}~${shipsFor(l)} ikmal gemisi${on === 'settle' ? '. Yerleşimcilerle birlikte hazırlayın' : ''}`, 'life-gap');
    else {
      line(s, 'sp-ok', `✓ Stok ona yeter: ${days(l.gap!)} pay kalır`, 'life-gap');
      if (l.full > l.people && (l.lack.food || l.lack.liquid)) line(s, 'hint', `Doğumlarla boş yataklar dolarsa (${num(l.full)} kişi) o güne kadar ${both(l.lack)} daha gerekir`, 'life-full');
    }
  } else line(s, 'vp-warn', `⚠ Bundan sonra oraya ikmal yolu bulunamadı: ${l.why ?? 'bilinmiyor'}. Orada üretilmeyen besin ve sıvı bitince insanlar yaşayamaz.`, 'life-none');
}

/** What stands between a settlement and its first growth: beds, room, material, ground; each with the order that is due. */
export function renderGrowth(box: HTMLElement, state: GameState, st: PoliticalState, body: Body, col: Colony, ui: { grow: number | null }, more: () => void, send: (cmd: Command) => void): void {
  const sum = campsOf(body, st.id);
  if (!sum?.room) return;
  const kit = campFig(kitOfStyle(styleOf(st), 'home'))!;
  const people = body.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0);
  const d = box.appendChild(document.createElement('details'));
  d.className = 'colony-grow';
  d.dataset.role = 'colony-grow';
  d.open = ui.grow === body.id;
  d.ontoggle = () => {
    if (d.isConnected) ui.grow = d.open ? body.id : ui.grow === body.id ? null : ui.grow;
  };
  d.appendChild(document.createElement('summary')).textContent = 'Büyüme: sıradaki adımlar';
  const step = (done: boolean, text: string, role: string) => line(d, done ? 'sp-ok' : 'hint', `${done ? '✓' : '○'} ${text}`, role);
  const go = (label: string, aria: string, role: string, fn: () => void, why: string | null) => {
    const b = d.appendChild(document.createElement('button'));
    b.type = 'button';
    b.textContent = label;
    b.dataset.role = role;
    b.title = why ?? aria;
    b.setAttribute('aria-label', why ? `${aria}: ${why}` : aria);
    b.disabled = !!why;
    b.onclick = fn;
    if (why) line(d, 'vp-warn', why, `${role}-why`);
  };
  const cost = claimCost(state, st.id);
  const need = sumOf(cost);
  const have = col.stores.reduce((a, x) => a + sumOf(x.stock), 0);
  const all = have + col.stores.reduce((a, x) => a + Math.max(0, roomOf(st, body, col, x.id, x.sector)), 0);
  const camp = body.sectors.find((q) => q.owner === st.id && q.camp && campFig(q.camp.part)?.beds);
  step(people < sum.room, `Yatak ${num(people)}/${num(sum.room)}: ${people < sum.room ? 'doğum için yer var' : 'dolu, doğum olmaz. Ek habitat +' + kit.beds + ' yatak getirir'}`, 'grow-beds');
  step(all >= need, `Depo ${num(all)} t${camp ? ` (kit ${num(campRoom(camp.camp!))} t)` : ''}: komşu karo için ${num(need)} t bir arada durmalı${all >= need ? '' : `. Ek habitat +${kit.roomT} t, depo binası da yer açar`}`, 'grow-room');
  if (people >= sum.room || all < need) go('Ek habitat gönder…', `${body.name} için ikinci habitat seferi kur: ilk kitin yanına iner`, 'grow-kit', more, camp && camp.camp!.n >= CAMP_MOST ? `bu karoda en çok ${CAMP_MOST} kit durur: seferde başka karo seçin` : null);
  if (all < need && camp && !camp.buildings.storage && !col.orders.some((o) => o.building === 'storage')) {
    const cmd: Command = { type: 'build', bodyId: body.id, sector: camp.index, building: 'storage' };
    const v = validateCommand(state, { issuer: st.id, cmd });
    go('Depo binası kur', `s${camp.index} karosunda depo kur`, 'grow-depot', () => send(cmd), v.ok ? null : v.reason);
  }
  const lacks = pairs(cost).filter(([m, t]) => handOf(col, m) < t).map(([m, t]) => [m, Math.ceil(t - handOf(col, m))] as const);
  step(!lacks.length, `Malzeme ${loadText(cost)}${lacks.length ? `: eksik ${loadText(Object.fromEntries(lacks))}. Kit kazar, tezgâhı demir ve karbondan çelik yapar; gerisini ikmal getirir` : ''}`, 'grow-goods');
  // What the ground there gives is dug; what it does not give comes by ship, or the next kit goes where it lies.
  if (camp && isAssayed(st, body.id, camp.index)) {
    const lodes = lodesAt(state, st, body, camp.index).filter((l) => !l.lock && l.tonnes > 0).map((l) => l.res);
    for (const [m, t] of lacks) {
      const r = lodes.find((x) => x === m) as Resource | undefined;
      if (r && camp.camp!.dig !== r) go(`${low(m)} kaz`, `s${camp.index} matkabını ${low(m)} yatağına ayarla: depo dolana dek kazar`, `grow-dig-${m}`, () => send({ type: 'settle', bodyId: body.id, sector: camp.index, op: 'rig', res: r, on: true } as Command), null);
      else if (!r && !(m === 'steel' && lodes.includes('iron') && lodes.includes('carbon'))) line(d, 'hint', `Bu karoda ${low(m)} yok: ${num(t)} t gemiyle ~${Math.ceil(t / 10)} sefer. İkinci habitatı ${low(m)} bulunan başka bir karoya göndermek o karoyu da size katar.`, `grow-ship-${m}`);
    }
  }
  // The neighbours of what it owns; the one that can be had first.
  const n = body.sectors.length;
  const sides = [...new Set(body.sectors.filter((q) => q.owner === st.id).flatMap((q) => [(q.index + 1) % n, (q.index + n - 1) % n]))].filter((i) => body.sectors[i]!.owner !== st.id);
  const looks = sides.map((i) => ({ i, p: claimPreview(state, st.id, body.id, i) })).sort((a, b) => Number(b.p.ok) - Number(a.p.ok) || a.i - b.i);
  const best = looks[0];
  if (!best) return;
  step(false, `Komşu karo s${best.i}${best.p.effect ? `: ${best.p.effect}` : ''}`, 'grow-tile');
  go('Komşu karoyu al', `s${best.i} karosunda karakol kur`, 'grow-claim', () => send({ type: 'claim', bodyId: body.id, sector: best.i }), best.p.ok ? null : best.p.reason);
}
