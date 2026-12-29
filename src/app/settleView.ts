/**
 * KOLONİ-1 (KOL-03/05): a settlement or an outpost in a few lines: who lives there, whether life support runs, how long the stores
 * last, power, depot, work, and the one thing it needs most. It only reads what the viewer's own state holds.
 */
import { LIQUID_KG, RATION_KG } from '../sim/hold';
import { campFig, campKeep, campsOf, openHab, UP_MIN, WORN } from '../sim/camps';
import { careOf, lightOn } from '../sim/campWork';
import { MATERIAL_LABEL } from '../sim/economy';
import { colonyFlows } from '../sim/life';
import { daysLeft, supplyOf, wantsOf } from '../sim/larders';
import { designOf } from '../sim/speciesRules';
import { pairs, roomOf, sumOf } from '../sim/stores';
import type { Body, Camp, Colony, GameState, MaterialMap, PoliticalState, Sector } from '../sim/types';
import { PART } from '../sim/vehicles';
import { JOB_LABEL } from '../sim/voyages';
import { BUILDING_STYLE } from './render';

export interface ColonyLine {
  k: string;
  v: string;
  bad: boolean;
}
export interface ColonyView {
  post: boolean;
  people: number;
  lines: ColonyLine[];
  /** What it needs most (null: nothing presses). */
  need: string | null;
}
const WAIT = { cap: 'sırada', depot: 'kuracak ekip bekliyor', hull: 'gövdeyi bekliyor', mats: 'malzeme bekliyor' } as const;
const num = (x: number, d = 0): string => x.toLocaleString('tr-TR', { maximumFractionDigits: d });
const low = (m: string): string => (MATERIAL_LABEL[m as keyof typeof MATERIAL_LABEL] ?? m).toLocaleLowerCase('tr');
/** KOLONİ-1.1: what something weighs: kilograms below a tonne, tonnes above. */
export const kgText = (kg: number): string => (Math.abs(kg) < 1000 ? `${num(kg)} kg` : `${num(kg / 1000, kg < 20_000 ? 2 : 0)} t`);
/** Rations and portions of a hold: their weight, and how long one person lives on them. */
export const larderText = (l: { food: number; liquid: number }): string =>
  [l.food ? `${num(l.food)} tayın (${kgText(l.food * RATION_KG)})` : '', l.liquid ? `${kgText(l.liquid * LIQUID_KG)} yaşam sıvısı (${num(l.liquid)} kişi-gün)` : ''].filter(Boolean).join(' · ');
export const loadText = (m: MaterialMap): string => pairs(m).map(([k, t]) => `${num(t)} t ${low(k)}`).join(', ');
const span = (d: number | null): string => (d === null ? 'tükenmiyor' : `~${num(Math.floor(d))} gün yeter`);

/** What a kit on a tile does now, in words. */
export function campText(c: Camp): string {
  if (c.off) return 'kazı durduruldu';
  return c.now && !c.wait ? `${low(c.now)} kazıyor${c.rate ? `, ~${num(c.rate)} kg/sa` : ''}` : `kazı: ${c.wait ?? 'hazırlanıyor'}`;
}
export const campName = (c: Camp): string => `${PART.get(c.part)?.name.replace(/ \(.*/, '') ?? 'Kit'}${c.n > 1 ? ` ×${c.n}` : ''}`;

export function colonyView(state: GameState, st: PoliticalState, body: Body, col: Colony): ColonyView {
  const f = colonyFlows(state, st, col);
  const own = body.sectors.filter((q) => q.owner === st.id);
  const camps = own.filter((q): q is Sector & { camp: Camp } => !!q.camp);
  const sum = campsOf(body, st.id);
  const open = openHab(designOf(state, st.id), body) > 0;
  const people = f.population;
  const post = !people && !sum?.room;
  const lines: ColonyLine[] = [];
  const say = (k: string, v: string, bad = false) => void lines.push({ k, v, bad });
  const press: [number, string][] = [];
  const want = (n: number, what: string) => void press.push([n, what]);

  if (post) say('Kişi', 'yok: insansız karakol');
  else {
    say('Kişi', `${num(people)} · iş gücü ${num(f.workforce)}${sum && !open ? ` · ${num(sum.room)} kapalı yer` : ''}`, !open && !!sum && people > sum.room);
    const up = camps.filter((q) => q.population > 0 && campFig(q.camp.part)?.beds).reduce((a, q) => Math.min(a, q.camp.up), 1000);
    if (open) say('Yaşam', `açık hava · sağlık %${num(col.health / 10)}`, col.health < 500);
    else say('Yaşam', `${up >= 1000 ? 'kapalı habitat çalışıyor' : up >= UP_MIN ? `yaşam desteği kısık: %${num(up / 10)}` : 'YAŞAM DESTEĞİ DURDU: batarya boş'} · sağlık %${num(col.health / 10)}`, up < 1000 || col.health < 500);
    if (!open && up < UP_MIN) want(0, 'enerji: kapalı habitatın bataryası boş');
    const s = supplyOf(state, st, body, col, f);
    const short = (d: number | null) => d !== null && d < 30;
    say('Besin', `${kgText(s.food.have * RATION_KG)} (${num(s.food.have)} tayın) · ${span(s.food.left)}`, short(s.food.left));
    say('Sıvı', `${kgText(s.liquid.have)} · ${span(s.liquid.left)}`, short(s.liquid.left));
    const left = daysLeft(s);
    if (left !== null && left < 60) want(left < 10 ? 1 : 3, `ikmal: stok ~${num(Math.floor(left))} gün yeter`);
  }
  if (camps.length) {
    const cap = camps.reduce((a, q) => a + campFig(q.camp.part)!.wh * q.camp.n, 0);
    const wh = camps.reduce((a, q) => a + q.camp.wh, 0);
    const light = Math.max(...camps.map((q) => lightOn(state, body, q.index)));
    const thin = camps.some((q) => q.population > 0 && light <= 0 && q.camp.wh < 0.25 * campKeep(q.camp, campFig(q.camp.part)!, q.population, body));
    say('Enerji', `batarya ${num(wh / 1000, 1)}/${num(cap / 1000, 1)} kWh · ${light > 0 ? 'güneşte doluyor' : 'gece'}`, thin);
    const worn = Math.max(...camps.map((q) => q.camp.wear));
    if (worn >= WORN) want(1, `bakım: kit durdu, 1 t ${low(careOf(camps[0]!.camp.part))} gerekli`);
    else if (worn >= 700) want(4, `bakım: yakında 1 t ${low(careOf(camps[0]!.camp.part))} gerekecek`);
    say('Bakım', worn >= WORN ? 'aşınma dolu: kit durdu' : `aşınma %${num(worn / 10)}`, worn >= 700);
  }
  const have = col.stores.reduce((a, x) => a + sumOf(x.stock), 0);
  const room = col.stores.reduce((a, x) => a + Math.max(0, roomOf(st, body, col, x.id, x.sector)), 0);
  const top = pairs(col.stock).sort((a, b) => b[1] - a[1]).slice(0, 4);
  say('Depo', `${num(have)}/${num(have + room)} t${top.length ? ` · ${top.map(([m, t]) => `${num(t)} ${low(m)}`).join(', ')}` : ''}`, room < 1);
  if (room < 1) want(post ? 2 : 5, 'depo dolu: yük alın veya depo kurun');
  for (const q of camps) if (campFig(q.camp.part)?.drill) say(`Kazı s${q.index}`, campText(q.camp), !!q.camp.wait && !/doluyor|okunuyor|hedef stoklar|durduruldu/.test(q.camp.wait));
  const o = col.orders.find((x) => !x.paused);
  if (o) say('İnşaat', `${o.building ? BUILDING_STYLE[o.building].label : 'iş'} s${o.sector}${o.wait ? ` · ${WAIT[o.wait]}` : ''}${col.orders.length > 1 ? ` · +${col.orders.length - 1} iş` : ''}`, !!o.wait);
  else if (!post) say('İnşaat', 'iş yok');
  const lacks = wantsOf(body, col, st.id);
  // Spare parts are worth a line; they press only when work stands still for want of something.
  if (pairs(lacks).length) {
    say('Eksik', loadText(lacks));
    if (col.orders.some((x) => x.wait === 'mats')) want(4, `malzeme: ${loadText(lacks)}`);
  }
  const road = st.voyages?.find((v) => v.to === body.id);
  say('Rota', road ? `${JOB_LABEL[road.job]}: ${road.note ?? 'hazırlanıyor'}` : 'yolda araç yok', !!road?.wait);
  press.sort((a, b) => a[0] - b[0]);
  return { post, people, lines, need: press[0]?.[1] ?? null };
}
