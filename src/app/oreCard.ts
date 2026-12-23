/**
 * ENDÜSTRİ-1: the rock of a deposit in a few short lines: ore, how it is worked, depth, grade, components and what
 * separating them takes. Only what the viewer has read (sim/knowledge `oreKnowledge`); what is not told apart yet
 * is named as such, without a hint of what or how much it is.
 */
import { RESOURCE_SYMBOL, shareText, type OreKnowledge } from '../sim/knowledge';
import { comesWith, methodOf, oreMass, oreName, type Method } from '../sim/ores';
import { canSeparate } from '../sim/research';
import { MATERIAL_LABEL } from '../sim/economy';
import type { Body, PoliticalState, Resource, Sector, Vein } from '../sim/types';
import { elementTile } from './discovery';

/** Tonnes, or kilograms below one tonne: one rule for every mass in these cards. */
export function massText(t: number, exact = true): string {
  const a = exact ? '' : '~';
  if (t <= 0) return '0 t';
  if (t < 1) return `${a}${Math.max(1, Math.round(t * 1000)).toLocaleString('tr-TR')} kg`;
  if (t < 10) return `${a}${(Math.round(t * 10) / 10).toLocaleString('tr-TR')} t`;
  return `${a}${Math.round(t).toLocaleString('tr-TR')} t`;
}
const round2 = (t: number) => {
  if (t < 100) return t;
  let p = 1;
  while (p * 100 <= t) p *= 10;
  return Math.round(t / p) * p;
};

/** One line for the tile card: grade and known components. */
export function oreShort(res: Resource, k: OreKnowledge): string {
  const parts = k.parts === null ? 'yan bileşen: ölçüm gerekir' : k.parts.length ? k.parts.map((p) => `+${RESOURCE_SYMBOL[p.resource]} ${shareText(p.share)}`).join(' ') : 'tek bileşenli';
  return `${RESOURCE_SYMBOL[res]} tenör ${shareText(k.g, k.exact)} · ${parts}`;
}
/** The method of a tile's deposit, for the tile card. */
export const oreMethod = (body: Body, sec: Sector, v: Vein): Method => methodOf(body, sec, v);

/** The block in a mine's card. `tonnes`: known tonnes of the main component in reach. */
export function oreCard(box: HTMLElement, me: PoliticalState, o: { res: Resource; tonnes: number; exact: boolean; method: Method; ore: OreKnowledge | null; depth: readonly [number, number] | null }): void {
  const el = (p: HTMLElement, tag: string, cls = '', text = '', role = ''): HTMLElement => {
    const e = p.appendChild(document.createElement(tag));
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (role) e.dataset.role = role;
    return e;
  };
  const d = el(box, 'div', 'ore-card', '', 'ore-card');
  el(d, 'p', '', `${oreName(o.res)} · ${o.method.label.toLowerCase()}${o.depth ? ` · ${o.depth[0].toLocaleString('tr-TR')}–${o.depth[1].toLocaleString('tr-TR')} m` : ''}`, 'ore-name');
  const k = o.ore;
  if (!k) return;
  const sure = o.exact && k.exact;
  const rock = oreMass(k, o.tonnes);
  el(d, 'p', 'hint', `Tenör ${shareText(k.g, k.exact)} · cevher ${massText(sure ? rock : round2(rock), sure)}`, 'ore-grade');
  if (k.parts === null) {
    el(d, 'p', 'hint', 'Yan bileşenler ayırt edilmedi: İleri jeoloji (ölçüm) araştırması gerekir', 'ore-unknown');
    return;
  }
  if (!k.parts.length) {
    el(d, 'p', 'hint', 'Yan bileşen yok', 'ore-plain');
    return;
  }
  const row = el(d, 'div', 'ore-parts', '', 'ore-parts');
  for (const p of k.parts) {
    const t = k.g > 0 ? (o.tonnes * p.share) / k.g : 0;
    const c = el(row, 'span', 'ore-part');
    c.dataset.res = p.resource;
    c.title = `${MATERIAL_LABEL[p.resource]}: ${shareText(p.share)}, kalan cevherde ${massText(t >= 1 ? comesWith(k, p.share, o.tonnes) : t, sure)}`;
    c.appendChild(elementTile(p.resource));
    el(c, 'small', '', `${shareText(p.share)} · ${massText(t >= 10 ? comesWith(k, p.share, o.tonnes) : t, sure)}`);
  }
  el(d, 'p', 'hint', canSeparate(me) ? 'Yan ürün: çalışan rafineri ayırır' : 'Yan ürün kilitli: Yan ürün ayrıştırma araştırması gerekir (şimdi artıkta kalır)', 'ore-lock');
}
