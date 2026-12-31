/**
 * LOJİSTİK-1.1: the way to one matter. Wherever a matter is named with an amount (top bar, stock list, price, what is missing,
 * inputs of a recipe) a tap opens the same detail. The widgets only say where to go; the game (app/game) goes there.
 */
import { MATERIAL_LABEL } from '../sim/economy';
import type { Envelope } from '../sim/commands';
import type { GapAct } from '../sim/finals';
import type { Colony, Material, MaterialMap, PoliticalState } from '../sim/types';
import { TECH } from '../sim/research';
import type { Job } from '../sim/voyages';
import { BUILDING_STYLE } from './render';

export type Goto = { to: 'material'; m: Material; fromCard?: boolean } | { to: 'panel'; panel: 'haul' | 'work' | 'grid' | 'queue' | 'research' | 'build'; fromDecision?: boolean } | { to: 'body'; bodyId: number } | { to: 'tech'; tech: string } | { to: 'space' } | { to: 'sky'; bodyId: number | null } | { to: 'mine'; bodyId?: number } | { to: 'settle'; bodyId?: number; sector?: number; job?: Job; /** One that is under way. */ voyage?: number } | { to: 'unit'; unitId: number } | { to: 'tile'; bodyId?: number; sector: number; layer: 'surface' | 'underground' };
export const goTo = (g: Goto): void => void document.dispatchEvent(new CustomEvent('genesis-goto', { detail: g }));

const low = (m: Material): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
export const matsText = (m: MaterialMap): string => (Object.entries(m) as [Material, number][]).map(([k, v]) => `${v} ${low(k)}`).join(', ');

export function matLink(p: HTMLElement, m: Material, text: string, short = false): HTMLButtonElement {
  const b = p.appendChild(document.createElement('button'));
  b.className = `mat-link${short ? ' short' : ''}`;
  b.textContent = text;
  b.dataset.mat = m;
  b.setAttribute('aria-label', `${MATERIAL_LABEL[m]} ayrıntısı (${text}${short ? ', eksik' : ''})`);
  b.onclick = (e) => {
    e.stopPropagation();
    goTo({ to: 'material', m, fromCard: !!b.closest('#card') });
  };
  return b;
}
/** BİLİM-1: from what is locked to the technology that opens it (its card offers the research; "Geri" returns here). */
export function techLink(p: HTMLElement, tech: string, text = ''): HTMLButtonElement {
  const b = p.appendChild(document.createElement('button'));
  const name = TECH.get(tech)!.name;
  b.className = 'tech-link';
  b.textContent = text || `⌬ ${name}`;
  b.dataset.role = 'tech-link';
  b.dataset.tech = tech;
  b.title = `${name} teknolojisini araştırma ağacında göster`;
  b.setAttribute('aria-label', b.title);
  b.onclick = (e) => {
    e.stopPropagation();
    goTo({ to: 'tech', tech });
  };
  return b;
}
/** Technologies a reason names ("araştırma gerekli: …") as links behind it. */
export function techLinks(p: HTMLElement, reason: string | null | undefined): void {
  if (!reason || !/araştırma/i.test(reason)) return;
  for (const t of TECH.values()) if (reason.includes(t.name)) techLink(p, t.id);
}
/** A price as links, what the stock does not cover first and marked with what is there. */
export function costRow(p: HTMLElement, label: string, cost: MaterialMap, stock: MaterialMap | undefined, role = '', after = ''): HTMLElement {
  const row = p.appendChild(document.createElement('p'));
  row.className = 'cost-row';
  if (role) row.dataset.role = role;
  row.append(`${label}: `);
  const all = (Object.entries(cost) as [Material, number][]).filter(([, v]) => v > 0);
  const lacks = ([m, v]: [Material, number]) => stock !== undefined && (stock[m] ?? 0) < v;
  if (!all.length) row.append('—');
  for (const [m, v] of [...all.filter(lacks), ...all.filter((x) => !lacks(x))]) matLink(row, m, lacks([m, v]) ? `${low(m)} ${Math.floor(stock![m] ?? 0)}/${v} t` : `${v} ${low(m)}`, lacks([m, v]));
  if (after) row.append(after);
  return row;
}

function button(p: HTMLElement, text: string, aria: string, fn: () => void, role: string, why: string | null = null): HTMLButtonElement {
  const b = p.appendChild(document.createElement('button'));
  b.textContent = text;
  b.dataset.role = role;
  b.setAttribute('aria-label', why ? `${aria}: ${why}` : aria);
  b.disabled = !!why;
  if (why) b.title = why;
  b.onclick = fn;
  return b;
}
const PANEL_WORD = { haul: 'Lojistiği göster', work: 'İşgücünü göster', grid: 'Enerjiyi göster', queue: 'Kuyruğu göster' } as const;
/** The button of a proposal. It gives an ordinary order, or leads to the place; nothing happens without the tap. */
export function actButton(row: HTMLElement, a: GapAct, st: PoliticalState, col: Colony, send: (cmd: Envelope['cmd']) => void): void {
  if (a.kind === 'research') {
    if (!a.techs.length) {
      Object.assign(row.appendChild(document.createElement('span')), { className: 'hint', textContent: 'araştırılıyor' });
      if (a.goal) techLink(row, a.goal, 'Ağaçta gör');
      return;
    }
    button(row, `Araştır${a.techs.length > 1 ? ` (${a.techs.length})` : ''}`, `${a.techs.length} teknolojiyi araştırma sırasına al`, () => {
      const idle = !st.research!.projects.length;
      a.techs.forEach((tech, k) => send({ type: 'research', op: idle && !k ? 'start' : 'queue', tech }));
    }, 'ep-act-research');
    if (a.goal) techLink(row, a.goal, 'Ağaçta gör');
  } else if (a.kind === 'build') {
    const label = BUILDING_STYLE[a.building].label;
    button(row, `Kur: ${label}`, `${label} kur (s${a.sector}${a.layer ? ' yeraltı' : ''}; ${matsText(a.cost)})`, () => send({ type: 'build', bodyId: col.bodyId, sector: a.sector, building: a.building, ...(a.layer ? { layer: a.layer } : {}) }), 'ep-act-build', a.ok ? null : a.reason);
    if (!a.ok && a.reason?.startsWith('malzeme')) for (const [m, v] of Object.entries(a.cost) as [Material, number][]) if ((col.stock[m] ?? 0) < v) matLink(row, m, `${low(m)} ${Math.floor(col.stock[m] ?? 0)}/${v} t`, true);
  } else if (a.kind === 'claim') button(row, `Karakol kur (s${a.sector})`, `Sektör ${a.sector} için karakol siparişi ver (${matsText(a.cost)})`, () => send({ type: 'claim', bodyId: col.bodyId, sector: a.sector }), 'ep-act-claim', a.ok ? null : a.reason);
  else if (a.kind === 'explore') button(row, 'Keşfe çıkar', 'Boştaki birimi bilinmeyen karoları keşif ve analize gönder', () => a.cmd && send(a.cmd), 'ep-act-explore', a.cmd ? null : (a.reason ?? 'boşta birim yok'));
  else if (a.kind === 'show') button(row, 'Madeni göster', `Sektör ${a.sector} karosuna git`, () => goTo({ to: 'tile', sector: a.sector, layer: a.layer }), 'ep-act-show');
  else if (a.kind === 'open') button(row, PANEL_WORD[a.panel], PANEL_WORD[a.panel], () => goTo({ to: 'panel', panel: a.panel }), 'ep-act-open');
  else if (a.kind === 'material') button(row, `${MATERIAL_LABEL[a.material]} ›`, `${MATERIAL_LABEL[a.material]} ayrıntısını aç`, () => goTo({ to: 'material', m: a.material }), 'ep-act-material');
  else button(row, 'Otomatiğe al', `${MATERIAL_LABEL[a.material]}: üretim kilidini kaldır, hedefi otomatiğe döndür`, () => send({ type: 'setTarget', bodyId: col.bodyId, material: a.material, amount: null }), 'ep-act-target');
}
