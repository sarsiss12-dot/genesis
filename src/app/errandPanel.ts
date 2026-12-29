/**
 * KOLONİ-1.1 (K11-02): a picked body and what can be done with it, the same list wherever the body is looked at: on the sky card, on its
 * card on the map and on the card of its tiles. What already goes there and what already is there stands first, so that nothing is sent
 * twice by mistake. A tap opens the task card with target and job filled in (app/settlePanel); a locked job says why and opens the cure.
 */
import { SAFE_SHARE } from '../sim/spaceflight';
import { craftAtBody, errandsFor, type Errand, type ErrandId } from '../sim/errands';
import { skyLevel } from '../sim/sky';
import type { Body, GameState, Id, PoliticalState, Unit } from '../sim/types';
import { JOB_LABEL, type Job, type Voyage } from '../sim/voyages';
import { goTo, techLink } from './materialLink';

const el = <K extends keyof HTMLElementTagNameMap>(p: HTMLElement, tag: K, cls = '', text = '', role = ''): HTMLElementTagNameMap[K] => {
  const e = p.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
};
export const JOB_SIGN: Record<ErrandId, string> = { first: '◉', orbit: '◉', land: '⤓', settle: '⌂', supply: '⇪', post: '⛏', mine: '⛏' };

/** Where a craft stands in its day, in two words. */
export const craftDoing = (u: Unit): string => {
  const s = u.spaceflight!;
  if (s.landed) return `yüzeyde, s${s.landed.sector}`;
  if (s.powerWh === 0) return 'enerjisi bitti';
  return s.ascentS !== undefined ? 'kalkışta' : s.mission || s.plan || s.burn ? 'manevrada' : s.kit && (s.powerWh ?? 0) < s.kit.capWh * SAFE_SHARE ? 'yörüngede, enerjisi az' : 'yörüngede';
};

const STEP = { build: 'Yapım', ready: 'Hazırlık', up: 'Kalkış', way: 'Yol', orbit: 'Yörünge', land: 'İniş', found: 'Kurulum', stow: 'Boşaltma' } as const;
type Step = keyof typeof STEP;
const STEPS: Record<Job, readonly Step[]> = {
  orbit: ['build', 'ready', 'up', 'way', 'orbit'], land: ['build', 'ready', 'up', 'way', 'land'], supply: ['build', 'ready', 'up', 'way', 'land', 'stow'],
  settle: ['build', 'ready', 'up', 'way', 'land', 'found'], post: ['build', 'ready', 'up', 'way', 'land', 'found'],
};
/** The steps of a trip and which of them runs. */
export function stagesOf(state: GameState, st: PoliticalState, r: Voyage): { label: string; is: 'done' | 'now' | 'todo' }[] {
  const steps = STEPS[r.job];
  const yard = st.life?.colonies.find((c) => c.bodyId === r.from)?.yard;
  const u = state.units.find((x) => x.id === r.craft && x.owner === st.id);
  const c = yard?.ready.find((x) => x.id === r.craft);
  const s = u?.spaceflight;
  const at: Step = s ? (s.landed && u.bodyId === r.to ? steps.at(-1)! : s.ascentS !== undefined ? 'up' : u.bodyId !== r.to || s.mission?.goal?.op === 'orbit' ? 'way' : steps[4]!) : c ? (c.launch ? 'up' : 'ready') : 'build';
  const k = steps.indexOf(at);
  return steps.map((x, i) => ({ label: STEP[x], is: i < k ? 'done' : i === k ? 'now' : 'todo' }));
}
export function renderStages(p: HTMLElement, state: GameState, st: PoliticalState, r: Voyage): void {
  const list = el(p, 'ol', 'trip-steps', '', 'voyage-steps');
  for (const x of stagesOf(state, st, r)) {
    const li = el(list, 'li', x.is, `${x.is === 'done' ? '✓ ' : ''}${x.label}`);
    if (x.is === 'now') li.setAttribute('aria-current', 'step');
  }
}

/** The trip a craft or an order on the slip works for; in its first hour a trip has not named its craft yet, only the design it ordered. */
export const tripOf = (st: PoliticalState, craft: Id, bp?: Id): Voyage | undefined => st.voyages?.find((r) => r.craft === craft) ?? (bp === undefined ? undefined : st.voyages?.find((r) => r.craft === undefined && r.bp === bp));
export function tripLink(p: HTMLElement, state: GameState, r: Voyage): void {
  const to = state.bodies.find((b) => b.id === r.to)?.name ?? '?';
  const b = el(p, 'button', '', `${JOB_SIGN[r.job]} ${JOB_LABEL[r.job]} · ${to} ›`, 'trip-link');
  b.type = 'button';
  b.setAttribute('aria-label', `Görev kartını aç: ${JOB_LABEL[r.job]}, ${to}`);
  b.onclick = () => goTo({ to: 'settle', voyage: r.id });
}

/** Changes when the list has to be drawn again (the hour is counted by the caller). */
export const errandKey = (state: GameState, st: PoliticalState | undefined, body: Body | undefined): string =>
  st && body ? `${skyLevel(st, body)}:${st.research?.done.length}:${st.voyages?.filter((r) => r.to === body.id).map((r) => `${r.id}${r.note}`).join()}:${craftAtBody(state, st.id, body).map((u) => u.id + craftDoing(u)).join()}` : '';

function open(body: Body, e: Errand, sector?: number): void {
  if (e.id === 'first') return goTo({ to: 'space' });
  if (e.id === 'mine') return goTo({ to: 'mine', bodyId: body.id });
  goTo({ to: 'settle', bodyId: body.id, job: e.id, ...(sector !== undefined && (e.id === 'settle' || e.id === 'post' || e.id === 'land') ? { sector } : {}) });
}
/** The list. Returns whether it drew anything. `sky`: it stands on the sky card already, no way there is offered. */
export function renderErrands(p: HTMLElement, state: GameState, st: PoliticalState, body: Body, o: { sector?: number; sky?: true } = {}): boolean {
  const list = errandsFor(state, st, body);
  const trips = st.voyages?.filter((r) => r.to === body.id) ?? [];
  const there = body.id === st.life?.colonies[0]?.bodyId ? [] : craftAtBody(state, st.id, body).filter((u) => !tripOf(st, u.id));
  if (!list.length && !trips.length && !there.length) return false;
  const box = el(p, 'section', 'errands', '', 'errands');
  box.dataset.body = String(body.id);
  for (const r of trips) {
    const row = el(box, 'div', 'errand-now', '', 'errand-trip');
    tripLink(row, state, r);
    el(row, 'small', r.wait ? 'vp-warn' : 'hint', `${r.wait ? '⚠ ' : '▸ '}${r.note ?? 'başlıyor'}`);
  }
  for (const u of there.slice(0, 3)) {
    const row = el(box, 'div', 'errand-now', '', 'errand-craft');
    const b = el(row, 'button', '', `${u.craft?.name ?? 'İlk sonda'} ›`);
    b.type = 'button';
    b.setAttribute('aria-label', `Araca git: ${u.craft?.name ?? 'İlk sonda'} #${u.id}`);
    b.onclick = () => goTo({ to: 'unit', unitId: u.id });
    el(row, 'small', 'hint', craftDoing(u));
  }
  if (there.length > 3) el(box, 'small', 'hint', `+${there.length - 3} araç daha burada`);
  const grid = el(box, 'div', 'errand-list');
  for (const e of list) {
    const row = el(grid, 'div', `errand${e.lock ? ' locked' : ''}`, '', 'errand-row');
    const b = el(row, 'button', '', `${JOB_SIGN[e.id]} ${e.label}`, 'errand');
    b.type = 'button';
    b.dataset.job = e.id;
    b.setAttribute('aria-label', `${body.name}: ${e.label}. ${e.lock ? `Kilitli: ${e.lock.why}` : e.hint}`);
    // A locked job still opens its card (what it would take is written there); not when nothing can be reckoned at all.
    b.disabled = body.id !== st.life?.colonies[0]?.bodyId && skyLevel(st, body) < 3;
    b.onclick = () => open(body, e, o.sector);
    const why = el(row, 'small', e.lock ? 'vp-warn' : 'hint', e.lock ? `🔒 ${e.lock.why} ` : e.hint, 'errand-why');
    if (e.lock?.tech) techLink(why, e.lock.tech, 'Araştır ›');
    if (e.lock?.sky && !o.sky) {
      const s = el(why, 'button', 'tech-link', 'Gözle ›', 'errand-sky');
      s.type = 'button';
      s.setAttribute('aria-label', 'Gökyüzü ekranında bu cismi göster');
      s.onclick = () => goTo({ to: 'sky', bodyId: body.id });
    }
    if (e.lock?.list) {
      const s = el(why, 'button', 'tech-link', 'Seferler ›', 'errand-trips');
      s.type = 'button';
      s.setAttribute('aria-label', 'Süren seferleri göster');
      s.onclick = () => goTo({ to: 'settle' });
    }
  }
  return true;
}
