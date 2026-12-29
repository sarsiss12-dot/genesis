/**
 * ASTEROİT-1.1 C: home against the stone, in a few lines on the mining form: what is known of the ore on own ground, what is known of it
 * there, and what a trip takes. Only from what the state has read; estimates say so, and there is no score and no price.
 */
import { MATERIAL_LABEL } from '../sim/economy';
import { homeOres, HOME_T, plentyAtHome, unreadOwn, type OreNeeds } from '../sim/oreSupply';
import type { Lode } from '../sim/spaceMining';
import type { TripCost } from '../sim/tripCost';
import type { Body, Material, MaterialMap, PoliticalState, Resource } from '../sim/types';

const num = (x: number, d = 0): string => x.toLocaleString('tr-TR', { maximumFractionDigits: d });
const low = (m: Material): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
const span = (h: number): string => (h < 48 ? `${Math.max(1, Math.round(h))} sa` : `${num(h / 24, 1)} gün`);

/** An ore on own ground, as far as it was read. */
export function homeLine(st: PoliticalState, home: Body, res: Resource): string {
  const o = homeOres(st, home)[res];
  const dark = unreadOwn(st, home);
  const rest = dark ? `; ${dark} karonuz tam okunmadı` : '';
  if ((o?.own ?? 0) >= HOME_T) return `Evde: ${low(res)} okundu, ~${num(o!.own)} t kendi karonuzda. Gezegen madeni saatte tonlarla kazar: bu cevher için asteroit pahalı yoldur.`;
  if (o?.own) return `Evde: ${low(res)} az (~${num(o.own)} t)${rest}.`;
  if (o?.free) return `Evde: ${low(res)} kendi karonuzda yok, sahipsiz karoda ~${num(o.free)} t okundu: önce oraya yerleşmek daha ucuz olabilir${rest}.`;
  return dark ? `Evde: okunan yerde ${low(res)} yok, ama ${dark} karonuz tam okunmadı: evde olup olmadığı belirsiz.` : `Evde: ${low(res)} okunan hiçbir karoda yok.`;
}
/** The same ore on the stone; with a load, how long the drill works for it. */
export function thereLine(l: Lode | null, res: Resource | null, kgH: number, loadT: number, read: number, power: { share: number; hours: number } = { share: 1, hours: 0 }): string {
  if (!l) return res && read ? `Orada: ${low(res)} okunan karolarda görülmedi; sefer keşif sayılır.` : 'Orada: cevher henüz belirsiz; ilk sefer keşiftir ve boş dönebilir.';
  const { share } = power;
  const full = l.ore ? (kgH * l.ore.g) / 1e6 : 0;
  const rate = full * share;
  // On so little light the battery it brought is all there is to dig with: no span would be true.
  const dim = share < 0.02 && full > 0 ? `; ışık yok denecek kadar az: araç yalnız bataryasıyla ~${power.hours} sa, en çok ~${num((power.hours * full) / 1000, 1)} t kazar` : '';
  const dig = dim || (rate > 0 ? `; ${loadT} t için ~${span((1000 * loadT) / rate)} kazı${share < 0.95 ? ` (ışık matkabı zamanın %${num(100 * share)} kadarında besler)` : ''}` : '');
  return `Orada: ${low(l.res)} ${l.exact ? '' : '≈ '}${num(l.tonnes)} t${l.ore ? `, tenör %${num(l.ore.g / 10_000, 1)}` : ''}${dig}.`;
}
const bill = (m: MaterialMap): string => (Object.entries(m) as [Material, number][]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, t]) => `${num(t)} t ${low(k)}`).join(', ');
/** What a trip takes from the stores, to the tonne brought home when the trial has told the load. */
export function costLine(k: TripCost, loadT: number | null): string {
  const each = loadT ? ` → eve gelen ton başına ~${num(k.propT / loadT)} t itici` : '';
  return `Bir sefer (tahmin): ${num(k.propT)} t ${low(k.propellant)}${Object.keys(k.stage).length ? ` + yeni kalkış kademesi (${bill(k.stage)}; ${num(k.stageWork)} iş)` : ''}${each}. Rampa kalkışta 100 kW ister; kazının elektriği araçtandır.`;
}
/** Whether sending it again and again makes sense, in one line. */
export function againLine(n: OreNeeds, l: Lode | null, loadT: number | null): string | null {
  if (!l) return 'Tekrar: zemin okunana kadar tek sefer önerilir.';
  if (loadT !== null && loadT < 1) return null;
  if (plentyAtHome(n, l.res)) return 'Tekrar: önerilmez; bu cevher evde var.';
  const trips = loadT ? Math.floor(l.tonnes / loadT) : 0;
  return `Tekrar: ${n.missing.has(l.res) ? 'uygun; bu cevher olmadan bazı malzemeler hiç yapılamıyor' : 'mümkün'}${trips > 1 ? `, yatak ~${num(trips)} sefere yeter` : ''}.`;
}
