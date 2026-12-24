/**
 * ENDÜSTRİ-2A: what a collector works on. Every source of the tile is one square choice with its regime mark
 * (∞ ambient, ↻ renewable); a deposit is ◆. Yield, suitability, cost against a mine and renewal are the
 * simulation's own numbers; an endless flow is named so, never written as a number.
 */
import { modulesGain } from '../sim/fits';
import { collectRate, envLock, type CollectPlan } from '../sim/collect';
import { BRINE, brineLeft, COLLECT_PER_TILE, COLLECT_T, ENV, ENV_IDS, envGrade, envOffers, floraSpare, REGIME_GLYPH, REGIME_LABEL, type EnvId, type EnvMatter } from '../sim/environs';
import { lastStep, MATERIAL_LABEL, MINE_RATE, planHour, POWER_KW, powerAt } from '../sim/economy';
import { RESOURCE_SYMBOL } from '../sim/knowledge';
import { fieldsOf, type ColonyFlows } from '../sim/life';
import { designOf } from '../sim/speciesRules';
import type { Envelope } from '../sim/commands';
import type { Body, Colony, GameState, MacroComplex, PoliticalState, Sector } from '../sim/types';
import { elementTile } from './discovery';
import { icon } from './icons';
import { num } from './effects';

export const envSymbol = (res: EnvMatter): string => (res === 'biomass' ? 'Bio' : RESOURCE_SYMBOL[res]);
/** Thousandths of a tonne as "0,8" or "12". */
export const tonnes = (milli: number): string => (milli <= 0 ? '0' : milli < 100 ? '<0,1' : (milli >= 10_000 ? Math.round(milli / 1000) : Math.floor(milli / 100) / 10).toLocaleString('tr-TR'));
/** Ore a mine lifts with the same crew and power, against this source. */
export const timesMine = (grade: number): string => (Math.round((MINE_RATE * 10) / ((COLLECT_T * grade) / 1000)) / 10).toLocaleString('tr-TR');
const word = (grade: number) => (grade >= 200 ? 'çok uygun' : grade >= 60 ? 'uygun' : grade >= 15 ? 'zayıf' : 'çok zayıf');
export const suitWord = word;

export function matterTile(res: EnvMatter): HTMLElement {
  if (res !== 'biomass') return elementTile(res);
  const e = document.createElement('span');
  e.className = 'el-tile';
  e.style.setProperty('--el', '#7fa35a');
  e.title = MATERIAL_LABEL.biomass;
  e.appendChild(icon('species', 15));
  return e;
}

export function collectCard(box: HTMLElement, s: GameState, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex, f: ColonyFlows, send: (cmd: Envelope['cmd']) => void): void {
  const el = (p: HTMLElement, tag: string, cls = '', text = '', role = ''): HTMLElement => {
    const e = p.appendChild(document.createElement(tag));
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (role) e.dataset.role = role;
    return e;
  };
  const units = Math.min(COLLECT_PER_TILE, c.modules.reduce((a, m) => a + (m.type === 'collector' && !m.off ? m.units : 0), 0));
  const plan = planHour(s, me, col, f, s.tick, false);
  const find = (l: readonly CollectPlan[]) => l.find((q) => q.sector === sec.index && q.complex === c.id);
  const now = find(plan.collect);
  const ls = lastStep(col);
  const done = ls && s.tick - ls.tick <= 60 ? find(ls.plan.collect) : undefined;
  const cur: EnvId | null = c.collect ?? (done?.milli ? done.src : null) ?? now?.src ?? null;
  const power = powerAt(plan.grid, sec.index, 'mine');
  const rate = (id: EnvId) => collectRate(f, units, envGrade(body, sec, id), power, sec.damage, 1000 + modulesGain(c.modules, 'collector', 'collect'));

  const d = el(box, 'div', 'mine-card', '', 'collect-card');
  const top = el(d, 'div', 'mine-top');
  if (cur) top.appendChild(matterTile(ENV[cur].res));
  const name = el(top, 'span', 'mine-name');
  el(name, 'strong', '', cur ? `${REGIME_GLYPH[ENV[cur].regime]} ${ENV[cur].name}` : 'Kaynak yok', 'collect-name');
  el(name, 'small', '', `${c.collect ? 'seçtiğiniz kaynak' : 'otomatik seçim'}${cur ? ` · ${MATERIAL_LABEL[ENV[cur].res]}` : ''}`);
  const out = el(top, 'span', 'mine-out', '', 'collect-real');
  el(out, 'b', '', `${tonnes(done?.milli ?? 0)} t/sa`);
  el(out, 'small', '', done ? 'son saat' : 'henüz saat dolmadı');
  if (cur) {
    const g = envGrade(body, sec, cur);
    const src = ENV[cur];
    if (g > 0) {
      const mw = rate(cur);
      el(d, 'p', 'hint', `Verim %${(g / 10).toLocaleString('tr-TR')} (${word(g)}) · en çok ${tonnes(mw)} t/sa${mw > 0 ? ` · ${num(Math.round((units * POWER_KW.mine * 1000) / mw))} kWh/t` : ''} · yatağın ${timesMine(g)} katı emek ve enerji`, 'collect-info');
    }
    const salt = BRINE[cur];
    const spare = salt ? Math.floor(brineLeft(sec, cur) / 1000) : src.regime === 'renewable' ? floraSpare(body, sec, fieldsOf(designOf(s, me.id), sec)) : 0;
    el(d, 'p', 'hint', salt ? `${REGIME_GLYPH.renewable} Yenilenebilir: karonun suyunda ${num(spare)}/${num(salt.cap / 1000)} t çözünmüş; günde ${(salt.cap * salt.renew / 1e6).toLocaleString('tr-TR')} t yenilenir, azaldıkça verim düşer` : src.regime === 'renewable' ? `${REGIME_GLYPH.renewable} Yenilenebilir: şimdi ${num(spare)} t alınabilir; örtünün en az %60'ı kalır ve büyür` : `${REGIME_GLYPH.ambient} Çevresel: tükenmez açık akış, yatak rezervinden düşmez`, 'collect-regime');
    el(d, 'p', 'hint', src.note[0]!.toLocaleUpperCase('tr') + src.note.slice(1), 'collect-note');
  }
  if (now?.reason) el(d, 'p', now.milli > 0 ? 'hint' : 'warn', now.reason, 'collect-why');
  const offers = envOffers(body, sec);
  if (!offers.length) return void el(d, 'p', 'warn', 'Bu karoda toplanacak çevre kaynağı yok', 'collect-none');
  const row = el(d, 'div', 'mine-list', '', 'collect-list');
  const pick = (id: EnvId | null) => send({ type: 'complex', op: 'collect', bodyId: body.id, sector: sec.index, complex: c.id, src: id });
  const choice = (on: boolean, aria: string, role: string, fn: () => void) => {
    const b = el(row, 'button', on ? 'active' : '', '', role) as HTMLButtonElement;
    b.setAttribute('aria-label', aria);
    b.setAttribute('aria-pressed', String(on));
    b.title = aria;
    b.onclick = fn;
    return b;
  };
  const auto = choice(!c.collect, 'Otomatik: madenin sağlamadığı ve en çok gereken kaynağı toplar', 'collect-auto', () => pick(null));
  el(auto, 'span', 'el-tile mine-a', 'A');
  el(auto, 'small', '', 'otomatik');
  for (const o of offers) {
    const { id, res, regime } = o.src;
    const b = choice(c.collect === id, `${o.src.name} (${REGIME_LABEL[regime]}): ${MATERIAL_LABEL[res]}, verim %${(o.grade / 10).toLocaleString('tr-TR')}, ${word(o.grade)}`, 'collect-pick', () => pick(id));
    b.dataset.src = id;
    const lock = envLock(me, id);
    b.disabled = !!lock;
    b.appendChild(matterTile(res));
    el(b, 'small', '', lock ? 'kilitli' : `${REGIME_GLYPH[regime]} ${tonnes(rate(id))}`);
  }
  const locked = offers.filter((o) => envLock(me, o.src.id));
  if (locked.length) el(d, 'p', 'hint', locked.map((o) => `${o.src.name}: ${envLock(me, o.src.id)}`).join(' · '), 'collect-lock');
  const none = ENV_IDS.filter((id) => !offers.some((o) => o.src.id === id));
  if (none.length) el(d, 'p', 'hint', `Bu karoda yok: ${none.map((id) => ENV[id].name).join(', ')}`, 'collect-missing');
}

/** One line for the module picker: what a collector would find here. */
export function collectLine(body: Body, sec: Sector): string {
  const l = envOffers(body, sec);
  return l.length ? `Çevrede: ${l.map((o) => `${REGIME_GLYPH[o.src.regime]}${envSymbol(o.src.res)} %${(o.grade / 10).toLocaleString('tr-TR')}`).join(' · ')}` : 'Çevrede toplanacak kaynak yok';
}
