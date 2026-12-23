/**
 * KOMPLEKS-2 K2-4: short numeric effects with an icon ("+6.000 t depo"), from the simulation's own numbers
 * (economy `effectFacts`). The build list, the module picker and the complex card all draw them with this.
 */
import type { EffectFact } from '../sim/economy';
import { icon, type IconName } from './icons';

const ICON: Record<EffectFact['kind'], IconName> = {
  food: 'food',
  liquid: 'drop',
  people: 'people',
  solid: 'materials',
  fluid: 'drop',
  mine: 'mine',
  batch: 'economy',
  power: 'energy',
  charge: 'charge',
  bio: 'species',
  tech: 'research',
  space: 'focus',
  reach: 'grid',
  service: 'home',
};
export interface Tile {
  icon: IconName;
  value: string;
  label: string;
  warn?: boolean;
}
export const num = (v: number): string => v.toLocaleString('tr-TR');
export const factValue = (f: EffectFact): string => `${f.role === 'use' ? '−' : f.value > 0 && f.kind !== 'reach' ? '+' : ''}${num(f.value)}`;
export const factTile = (f: EffectFact): Tile => ({ icon: ICON[f.kind], value: factValue(f), label: f.unit });
/** One line of text, e.g. "+6.000 t depo · −50 kW". */
export const factLine = (l: readonly EffectFact[]): string => l.map((f) => `${factValue(f)} ${f.unit}`).join(' · ');

/** Equal effects of several modules added up. */
export function addFacts(l: readonly EffectFact[]): EffectFact[] {
  const by = new Map<string, EffectFact>();
  for (const f of l) {
    const k = `${f.kind}|${f.role}|${f.unit}`;
    const o = by.get(k);
    if (o) o.value += f.kind === 'reach' ? 0 : f.value;
    else by.set(k, { ...f });
  }
  return [...by.values()].sort((a, b) => Number(a.role === 'use') - Number(b.role === 'use'));
}

/** A row of small tiles: icon, number, unit in words. */
export function tiles(parent: HTMLElement, list: readonly Tile[], role: string): HTMLElement {
  const box = parent.appendChild(document.createElement('div'));
  box.className = 'fx';
  box.dataset.role = role;
  for (const t of list) {
    const e = box.appendChild(document.createElement('span'));
    e.className = `fx-tile${t.warn ? ' fx-warn' : ''}`;
    e.appendChild(icon(t.icon, 14));
    e.appendChild(document.createElement('b')).textContent = t.value;
    e.appendChild(document.createElement('small')).textContent = t.label;
  }
  return box;
}
