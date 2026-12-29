/**
 * ASTEROİT-1 C: the card of a craft that holds on to a small body: what is known of the ground under it, what the hold carries,
 * and the ordinary orders (read the rock, drill, stop), each with the simulation's own reason when it cannot be given.
 */
import type { Envelope } from '../sim/commands';
import { MATERIAL_LABEL } from '../sim/economy';
import { findBody } from '../sim/orbit';
import { batteryOf } from '../sim/spaceflight';
import { DEEP_SCAN_H, holdT, keepWh, lodesAt, mineIssue, nextScan, oreSigns, SCAN_H, tonnesIn, type Lode, type MineCommand } from '../sim/spaceMining';
import type { MineRun } from '../sim/mineRuns';
import type { Body, GameState, Id, MaterialMap, PoliticalState, Unit } from '../sim/types';
import { goTo, techLinks } from './materialLink';
import { shareText } from '../sim/knowledge';

const el = <K extends keyof HTMLElementTagNameMap>(p: HTMLElement, tag: K, cls = '', text = '', role = ''): HTMLElementTagNameMap[K] => {
  const e = p.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
};
const button = (p: HTMLElement, text: string, aria: string, fn: () => void, role: string, why: string | null = null): HTMLButtonElement => {
  const b = el(p, 'button', '', text, role);
  b.type = 'button';
  b.setAttribute('aria-label', why ? `${aria}: ${why}` : aria);
  b.title = why ?? aria;
  b.disabled = !!why;
  b.onclick = fn;
  return b;
};
const num = (x: number, d = 0): string => x.toLocaleString('tr-TR', { maximumFractionDigits: d });
const low = (m: Lode['res']): string => MATERIAL_LABEL[m].toLocaleLowerCase('tr');
export const cargoText = (m: MaterialMap): string => (Object.entries(m) as [Lode['res'], number][]).filter(([, t]) => t > 0).map(([k, t]) => `${t} t ${low(k)}`).join(', ');

/** One deposit in words: how much, how rich, and what an hour of drilling gives. */
export function lodeText(l: Lode): string {
  const amount = l.exact ? `${num(l.tonnes)} t` : `≈ ${num(l.tonnes)} t`;
  return [`${MATERIAL_LABEL[l.res]} ${amount}`, l.layer === 'underground' ? 'derinde' : '', l.ore ? `tenör ${shareText(l.ore.g, l.ore.exact)}` : '', l.kgH ? `~${num(l.kgH)} kg/sa` : ''].filter(Boolean).join(' · ');
}
const STRONG = ['', 'zayıf', 'orta', 'güçlü'];
/** Tiles of a body whose ore only shows as a sign seen from orbit, the strongest first; what it is stays unknown until read on the spot. */
export function signText(state: GameState, st: PoliticalState, body: Body): string | null {
  const list = body.sectors.map((q) => ({ i: q.index, ...oreSigns(state, st, body, q.index) })).filter((x) => x.surface || x.below);
  if (!list.length) return null;
  list.sort((a, b) => b.surface - a.surface || b.below - a.below || a.i - b.i);
  const one = (x: (typeof list)[number]) => `s${x.i} ${[x.surface ? `yüzeyde ${STRONG[Math.min(3, x.surface)]}` : '', x.below ? `derinde ${STRONG[Math.min(3, x.below)]}` : ''].filter(Boolean).join(', ')}`;
  return `Yörüngeden belirti: ${list.slice(0, 4).map(one).join(' · ')}${list.length > 4 ? ` · +${list.length - 4} karo` : ''}. Türü ve miktarı yerinde okunur.`;
}
/** The run a craft works for, if any. */
export const runOf = (st: PoliticalState, craft: Id): MineRun | undefined => st.runs?.find((r) => r.craft === craft);

/** What of the work on the ground is worth drawing the card again for: its kind, whole tonnes, whole tenths, the reason it waits. */
export function mineKey(u: Unit, st: PoliticalState | undefined): string {
  const w = u.craft?.work;
  const run = st && runOf(st, u.id);
  return `${JSON.stringify(u.craft?.cargo ?? '')}${w ? `${w.op}${w.wait ?? ''}${w.op === 'scan' ? Math.floor(w.done) : w.op === 'dig' ? Math.floor(w.kg / 100) : w.op === 'found' ? Math.floor(w.done / 10) : ''}` : ''}${run ? `${run.note}${run.paused}` : ''}`;
}

export function renderMineWork(root: HTMLElement, state: GameState, owner: Id, unit: Unit, submit: (env: Envelope) => void): void {
  const st = state.states.find((x) => x.id === owner)!;
  const body = findBody(state, unit.bodyId)!;
  const s = unit.spaceflight!;
  const at = s.landed!.sector;
  const box = el(root, 'section', 'mine-work', '', 'mine-work');
  const send = (cmd: MineCommand) => submit({ issuer: owner, cmd });
  const base = { type: 'mine' as const, unitId: unit.id };
  const run = runOf(st, unit.id);
  if (run) {
    const row = el(box, 'div', 'lp-row');
    el(row, 'span', '', `Maden görevi: ${run.paused ? 'duraklatıldı' : (run.note ?? 'başlıyor')}`, 'mine-work-run');
    button(row, 'Görevi aç ›', 'Maden görevleri ekranını aç', () => goTo({ to: 'mine' }), 'mine-work-open');
  }
  const { craft } = unit;
  if (!craft) return;
  const work = craft.work;
  const hold = holdT(unit);
  if (hold) el(box, 'p', '', `Yük ${tonnesIn(craft.cargo)}/${hold} t${tonnesIn(craft.cargo) ? `: ${cargoText(craft.cargo)}` : ''}`, 'mine-work-hold');
  if (work && (work.op === 'scan' || work.op === 'dig')) {
    const what = work.op === 'scan' ? `${work.deep ? 'Derin tarama' : 'Zemin taraması'} %${num((100 * work.done) / (work.deep ? DEEP_SCAN_H : SCAN_H))}` : `Kazıyor: ${low(work.res)}${work.rate ? ` · son saatte ${num(work.rate)} kg` : ''} · sıradaki tonun ${num(work.kg)} kg'ı hazır`;
    el(box, 'p', work.wait ? 'warn' : 'hint', `${what}${work.wait ? ` — ${work.wait}` : ''}`, 'mine-work-now').setAttribute('aria-live', 'polite');
    button(box, work.op === 'scan' ? 'Taramayı durdur' : 'Kazıyı durdur', 'Süren işi durdur; bölmedeki yük kalır', () => send({ ...base, op: 'stop' }), 'mine-work-stop');
  }
  const next = nextScan(st, body, at);
  const spare = Math.max(0, (s.powerWh ?? 0) - keepWh(s));
  if (s.kit?.scanW && next && work?.op !== 'scan') button(box, next === 'surface' ? `Zemini tara (${SCAN_H} sa)` : `Derini tara (${DEEP_SCAN_H} sa)`, `${body.name} s${at} zeminini yerinde oku`, () => send({ ...base, op: 'scan' }), 'mine-work-scan', mineIssue(state, owner, { ...base, op: 'scan' }));
  const lodes = lodesAt(state, st, body, at, s.kit?.drill?.kgH ?? 0);
  if (next === 'surface') el(box, 'small', 'hint', 'Zemin okunmadı: hangi cevherin olduğu bilinmiyor.', 'mine-work-unread');
  else if (!lodes.length) el(box, 'small', 'hint', 'Okunan katmanlarda kazılacak yatak yok. Başka karoya geçilebilir.', 'mine-work-none');
  for (const l of lodes) {
    const row = el(box, 'div', 'lp-row mine-lode', '', 'mine-work-lode');
    row.dataset.res = l.res;
    el(row, 'span', '', lodeText(l));
    if (work?.op === 'dig' && work.res === l.res) el(row, 'small', 'sp-ok', 'kazılıyor');
    else if (hold && s.kit?.drill) {
      const why = mineIssue(state, owner, { ...base, op: 'dig', res: l.res });
      button(row, 'Kaz', `${MATERIAL_LABEL[l.res]} kaz`, () => send({ ...base, op: 'dig', res: l.res }), 'mine-work-dig', why);
      if (why) techLinks(el(row, 'small', 'hint', why), why);
    } else if (l.lock) techLinks(el(row, 'small', 'hint', l.lock), l.lock);
  }
  if (s.kit?.drill || s.kit?.scanW) el(box, 'small', 'hint', `İşe ayrılabilen enerji ${num(spare / 1000, 1)} kWh; ${num(keepWh(s) / 1000, 1)}/${num(batteryOf(s) / 1000, 1)} kWh dönüş ve komuta için saklanır.`, 'mine-work-power');
}
