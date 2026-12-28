/**
 * KOMPLEKS-2 K2-3/K2-4: what a mine works on. One active target; every choice is a square element tile with
 * the tonnes the state knows to be in reach. What was really dug last hour and what the mine could dig are
 * told apart, and so are measured and estimated reserves. Locked elements say what they need.
 */
import { MATERIAL_LABEL, lastStep, planHour, powerAt } from '../sim/economy';
import { modulesGain, tileRate } from '../sim/fits';
import { fullRate, mineOptions, type MineOption } from '../sim/mining';
import type { ColonyFlows } from '../sim/life';
import type { Envelope } from '../sim/commands';
import type { Body, Colony, GameState, MacroComplex, PoliticalState, Resource, Sector } from '../sim/types';
import { elementTile } from './discovery';
import { num } from './effects';
import { oreCard } from './oreCard';
import { mineList, minesOf } from './mineOverlay';
import { heapLines } from './heapCard';

/** Whether the player keeps the reach of the mines open. */
let openReach = false;
const short = (t: number) => (t >= 10_000 ? `${Math.floor(t / 1000)}k` : String(t));
const reserve = (o: MineOption) => `${o.exact ? '' : '~'}${num(o.tonnes)} t kalan (${o.exact ? 'ölçülmüş' : 'tahmini'})`;

export function mineCard(box: HTMLElement, s: GameState, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex | null, f: ColonyFlows, send: (cmd: Envelope['cmd']) => void): void {
  const layer = c ? 'surface' : 'underground';
  const el = (p: HTMLElement, tag: string, cls = '', text = '', role = ''): HTMLElement => {
    const e = p.appendChild(document.createElement(tag));
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (role) e.dataset.role = role;
    return e;
  };
  const units = c ? c.modules.reduce((a, m) => a + (m.type === 'mine' && !m.off ? m.units : 0), 0) : (sec.undergroundBuildings.mine ?? 0);
  const target = c ? c.target : sec.deepTarget;
  const d = el(box, 'div', 'mine-card', '', c ? 'mine-target' : 'mine-target-deep');
  const list = mineOptions(s, me, body, sec.index, layer);
  // This hour's plan (read only) for the reason and the potential; the last completed hour for what was dug.
  const plan = planHour(s, me, col, f, s.tick, false);
  const find = (p: typeof plan) => p.mines.find((m) => m.sector === sec.index && m.layer === layer && (c ? m.complex === c.id : true));
  const now = find(plan);
  const ls = lastStep(col);
  const done = ls && s.tick - ls.tick <= 60 ? find(ls.plan) : undefined;
  const real = done && done.amount > 0 && done.res ? done : null;
  // Automatic work changes from hour to hour: the card names what was really dug, then what comes now.
  let res: Resource | null = target ? (now?.res ?? target.res) : now?.res ?? null;
  if (!target && real?.res) res = real.res;
  const o = list.find((x) => x.res === res);
  const power = powerAt(plan.grid, sec.index, 'mine', layer);
  const rate = o && !o.lock ? fullRate(col, sec, f, units, power, o.yield, c ? 1000 + modulesGain(c.modules, 'mine', 'mine') : tileRate(sec, 'mine', 'mine', layer)) : 0;

  const top = el(d, 'div', 'mine-top');
  if (res) top.appendChild(elementTile(res));
  const name = el(top, 'span', 'mine-name');
  el(name, 'strong', '', res ? MATERIAL_LABEL[res] : 'Hedef yok', 'mine-name');
  el(name, 'small', '', target && !now?.fallback ? 'seçtiğiniz hedef' : target ? 'geçici: otomatik' : 'otomatik seçim');
  const out = el(top, 'span', 'mine-out', '', 'mine-real');
  el(out, 'b', '', `${real ? real.amount : 0} t/sa`);
  el(out, 'small', '', real && real.res !== res ? `son saat ${MATERIAL_LABEL[real.res!]}` : done ? 'son saat' : 'henüz saat dolmadı');
  if (o) el(d, 'p', 'hint', `◆ sonlu yatak · ${reserve(o)} · en çok ${rate} t/sa${o.dist > 0 ? ' · komşu karodan' : ''}${o.yield !== 1000 ? ` · verim %${Math.round(o.yield / 10)}` : ''}`, 'mine-info');
  // ENDÜSTRİ-1: what the rock holds, and what a refinery won from it in the last hour.
  if (o && res !== 'water') oreCard(d, me, o);
  if (real?.by?.length) el(d, 'p', 'hint', `Yan ürün (son saat): ${real.by.map(([r, t]) => `${MATERIAL_LABEL[r]} +${t} t`).join(', ')}`, 'mine-by');
  heapLines(d, me, col, sec);
  if (now?.res && now.res !== res) el(d, 'p', 'hint', `Bu saat sıra: ${MATERIAL_LABEL[now.res]}`, 'mine-next');
  if (now?.reason) el(d, 'p', now.amount > 0 ? 'hint' : 'warn', now.reason, 'mine-why');
  // What it reaches and why a neighbour gives nothing: the same as "Faaliyet" shows on the map.
  const reach = () => {
    const view = minesOf(s, me.id, body.id).find((v) => v.sector === sec.index && v.layer === layer && (v.complex ?? null) === (c?.id ?? null));
    if (!view) return;
    const more = el(d, 'details', 'mine-more', '', 'mine-more') as HTMLDetailsElement;
    el(more, 'summary', '', 'Erişim alanı ve adaylar');
    more.open = openReach;
    more.ontoggle = () => {
      if (more.isConnected) openReach = more.open;
    };
    mineList(more, view, 'mine-reach');
  };
  if (!list.length) {
    if (!now?.reason) el(d, 'p', 'warn', 'erişilebilir analizli yatak yok', 'mine-why');
    return reach();
  }
  const row = el(d, 'div', 'mine-list', '', 'mine-list');
  const at = { bodyId: body.id, sector: sec.index };
  const pick = (r: Resource | null, fallback = !!target?.fallback) => send({ type: 'complex', ...at, op: 'target', complex: c ? c.id : null, res: r, ...(fallback && r ? { fallback: true } : {}) });
  const choice = (on: boolean, aria: string, role: string, fn: () => void) => {
    const b = el(row, 'button', on ? 'active' : '', '', role) as HTMLButtonElement;
    b.setAttribute('aria-label', aria);
    b.setAttribute('aria-pressed', String(on));
    b.title = aria;
    b.onclick = fn;
    return b;
  };
  const auto = choice(!target, 'Otomatik: en çok gereken elementi çıkarır', 'mine-auto', () => pick(null));
  el(auto, 'span', 'el-tile mine-a', 'A');
  el(auto, 'small', '', 'otomatik');
  for (const x of list) {
    const b = choice(target?.res === x.res, `${MATERIAL_LABEL[x.res]}: ${x.lock ?? reserve(x)}`, 'mine-pick', () => pick(x.res));
    b.dataset.res = x.res;
    b.disabled = !!x.lock;
    b.appendChild(elementTile(x.res));
    el(b, 'small', '', x.lock ? 'kilitli' : `${x.exact ? '' : '~'}${short(x.tonnes)} t`);
  }
  const lock = list.filter((x) => x.lock);
  if (lock.length) el(d, 'p', 'hint', lock.map((x) => `${MATERIAL_LABEL[x.res]}: ${x.lock}`).join(' · '), 'mine-lock');
  if (target) {
    const b = el(d, 'button', target.fallback ? 'active' : '', `${target.fallback ? '☑' : '☐'} Bitince otomatiğe geç`, 'mine-fallback') as HTMLButtonElement;
    b.setAttribute('aria-pressed', String(!!target.fallback));
    b.onclick = () => pick(target.res, !target.fallback);
  }
  reach();
}
