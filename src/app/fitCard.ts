/**
 * BİLİM-1: the equipment of a complex (or of the plants under a tile) in the right card: a picture of the part on its plant,
 * what it does, how many modules carry it, price and time, and the order. The verdicts are those of the shared plans
 * (sim/fitOrders). A part whose technology is missing names it and leads to it in the research panel.
 */
import { fitsFor, FIT, fitKnown, type FitDef } from '../sim/fits';
import { planFit, planRole } from '../sim/fitOrders';
import { LAB_TYPES, TECH } from '../sim/research';
import { isOcean } from '../sim/coords';
import type { Envelope } from '../sim/commands';
import type { Body, BuildingType, Colony, FitId, GameState, MacroComplex, MacroModule, PoliticalState, Sector } from '../sim/types';
import { BUILDING_STYLE, fittedPreview } from './render';
import { costRow, goTo, matsText } from './materialLink';

type Send = (cmd: Envelope['cmd']) => void;
const add = <K extends keyof HTMLElementTagNameMap>(p: HTMLElement, tag: K, cls = '', text = '', role = ''): HTMLElementTagNameMap[K] => {
  const e = p.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
};
/** The part on the plant it belongs to, in the builders' own architecture. */
export function fitPicture(state: GameState, st: PoliticalState, t: BuildingType, fits: readonly FitId[], sealed = false): HTMLCanvasElement {
  const cv = fittedPreview(state, st.id, t, fits, 46, 40, sealed);
  cv.className = 'tp-img';
  cv.dataset.role = 'fit-img';
  return cv;
}
/** Names of what a module carries (chips of a module row). */
export const fitNames = (m: Pick<MacroModule, 'fits'>): string => (m.fits ?? []).map((f) => FIT.get(f)!.name).join(', ');

/** Every kind of equipment that fits a complex (or the underground of a tile: `c` null), with how many carry it. */
export function fitList(sec: Sector, c: MacroComplex | null): FitDef[] {
  const kinds = c ? [...new Set(c.modules.map((m) => m.type))] : (Object.keys(sec.undergroundBuildings) as BuildingType[]).filter((t) => sec.undergroundBuildings[t]);
  return [...new Set(kinds.flatMap((t) => fitsFor(t)))].filter((f) => c !== null || !f.flat);
}
/** `[built in, places]` of a list, for the head of the fold. */
export function fitCount(sec: Sector, c: MacroComplex | null, list: readonly FitDef[]): [number, number] {
  if (!c) return [list.reduce((a, f) => a + Math.min(1, sec.deepFits?.[f.id] ?? 0), 0), list.length];
  return [list.filter((f) => c.modules.some((m) => m.fits?.includes(f.id))).length, list.length];
}

export function fitCard(box: HTMLElement, state: GameState, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex | null, send: Send): void {
  const list = fitList(sec, c);
  const at = { bodyId: body.id, sector: sec.index };
  // What can be built in now first, then what stands, then what a technology still keeps closed.
  const rank = (f: FitDef) => (!fitKnown(me, f) ? 2 : planOf(f).have === planOf(f).all && planOf(f).all ? 1 : 0);
  const plans = new Map<FitId, ReturnType<typeof planFit>>();
  const planOf = (f: FitDef) => {
    let p = plans.get(f.id);
    if (!p) plans.set(f.id, (p = planFit(state, me.id, body.id, { sector: sec.index, complex: c ? c.id : null }, f.id)));
    return p;
  };
  for (const f of [...list].sort((a, b) => rank(a) - rank(b))) {
    const type = f.types.find((t) => (c ? c.modules.some((m) => m.type === t) : sec.undergroundBuildings[t]))!;
    const known = fitKnown(me, f);
    const row = add(box, 'div', `fit-row${known ? '' : ' locked'}`, '', 'fit-row');
    row.dataset.fit = f.id;
    row.appendChild(fitPicture(state, me, type, [f.id], isOcean(body, sec)));
    const txt = add(row, 'div', 'fit-txt');
    const p = known ? planOf(f) : null;
    add(txt, 'strong', '', `${f.name}${p ? ` · ${p.have}/${p.all}` : ''}`);
    add(txt, 'small', 'hint', f.what);
    const orders = col.orders.filter((o) => o.kind === 'fit' && o.fit === f.id && o.sector === sec.index && (c ? o.complex === c.id : o.layer === 'underground')).length;
    if (orders) add(txt, 'small', 'hint', `${orders} iş sürüyor`, 'fit-running');
    if (!p) {
      const b = add(row, 'button', '', `🔒 ${TECH.get(f.tech)!.name}`, 'fit-tech');
      b.title = `${f.name} için araştırma gerekli: ${TECH.get(f.tech)!.name}`;
      b.setAttribute('aria-label', b.title);
      b.onclick = () => goTo({ to: 'tech', tech: f.tech });
      continue;
    }
    if (p.have >= p.all) {
      add(row, 'span', 'tp-chip', 'Takılı', 'fit-done');
      continue;
    }
    if (orders && !p.ok) continue;
    costRow(txt, `${p.targets.length > 1 ? `${p.targets.length} modül` : 'Bedel'}${p.hours !== null ? ` · ~${p.hours} sa` : ''}`, p.cost, col.stock, 'fit-cost');
    if (!p.ok && p.reason) add(txt, 'small', 'warn', p.reason, 'fit-why');
    const b = add(row, 'button', '', `Donat${p.targets.length > 1 ? ` ×${p.targets.length}` : ''}`, 'fit-go');
    b.title = p.ok ? `${f.name}: ${matsText(p.cost)}` : `Takılamaz: ${p.reason}`;
    b.setAttribute('aria-label', b.title);
    b.disabled = !p.ok;
    b.onclick = () => send({ type: 'complex', ...at, op: 'fit', complex: c ? c.id : null, fit: f.id });
  }
}

/** Another science for a laboratory module: a button per other kind, armed by a first tap that shows the price. */
export function roleButtons(row: HTMLElement, info: HTMLElement, state: GameState, me: PoliticalState, body: Body, sec: Sector, c: MacroComplex, m: MacroModule, armed: string | null, arm: (k: string | null) => void, send: Send): void {
  if (!LAB_TYPES.includes(m.type)) return;
  for (const to of LAB_TYPES) {
    if (to === m.type) continue;
    const p = planRole(state, me.id, body.id, sec.index, c.id, m.id, to);
    const key = `r${m.id}${to}`;
    const on = armed === key;
    const name = BUILDING_STYLE[to].label;
    const b = add(row, 'button', '', on ? 'Onayla' : `→ ${name}`, on ? 'role-confirm' : 'role-go');
    b.dataset.to = to;
    b.title = p.ok ? `${BUILDING_STYLE[m.type].label} → ${name}: ${matsText(p.cost)} · ~${p.hours ?? '?'} sa` : `Çevrilemez: ${p.reason}`;
    b.setAttribute('aria-label', b.title);
    b.disabled = !p.ok;
    b.onclick = () => {
      arm(on ? null : key);
      if (on) send({ type: 'complex', bodyId: body.id, sector: sec.index, op: 'role', complex: c.id, module: m.id, to });
    };
    if (on) add(info, 'p', 'hint', `${b.title}${p.lost.length ? ` · sökülür: ${p.lost.map((f) => FIT.get(f)!.name).join(', ')} (yarısı geri döner)` : ''}. Süre boyunca eski işini yapar.`, 'role-info');
  }
}
