/**
 * LOJİSTİK-1.1 (DEC-0111): where raw matter can come from, from what the state itself knows: its mines and collectors, analysed
 * deposits on own and on free ground, the surroundings of its tiles. Unanalysed and foreign ground is never read, so an answer
 * gives nothing away; when nothing is known the way on is to explore.
 */
import { buildPreview, count, lockedReason, MATERIAL_LABEL, type EconomyPlan } from './economy';
import { envLock } from './collect';
import { BRINE, COLLECT_PER_TILE, envOffers, type EnvSource } from './environs';
import { claimOn, claimPreview } from './claim';
import { autoExplore, autoExploreCommand } from './assign';
import { depositKnowledge } from './knowledge';
import { researchAct, techPath, type GapAct } from './finals';
import { MINE_REACH, mineOptions } from './mining';
import { findBody } from './orbit';
import { isKnown } from './explore';
import { RESOURCES, type Body, type Colony, type GameState, type Material, type MaterialMap, type PoliticalState, type Resource } from './types';

export interface Deposit {
  sector: number;
  layer: 'surface' | 'underground';
  tonnes: number;
  exact: boolean;
  own: boolean;
}
export interface EnvSpot {
  src: EnvSource;
  sector: number;
  /** permille */
  grade: number;
  lock: string | null;
}
export interface Sources {
  /** Known deposits, own ground first, then the richer one. */
  deposits: Deposit[];
  /** Best own tile of each source of the surroundings. */
  env: EnvSpot[];
  /** Own tiles whose standing mines reach it, or whose collectors can gather it. */
  works: number[];
  /** Why the state cannot dig it at all yet. */
  lock: string | null;
  /** Tiles of the body whose surface is not analysed yet. */
  unread: number;
}
const raw = (m: Material): m is Resource => (RESOURCES as readonly string[]).includes(m);

export function sourcesOf(state: GameState, st: PoliticalState, body: Body, m: Material): Sources {
  const out: Sources = { deposits: [], env: [], works: [], lock: raw(m) ? lockedReason(m, st) : null, unread: 0 };
  const best = new Map<string, EnvSpot>();
  for (const q of body.sectors) {
    const own = q.owner === st.id;
    if (raw(m) && (own || (q.owner === null && isKnown(st, body.id, q.index)))) {
      for (const layer of ['surface', 'underground'] as const) {
        const k = depositKnowledge(state, st.id, body, q, layer);
        if (layer === 'surface' && k.level !== 'analysed' && k.level !== 'measured') out.unread++;
        const it = k.items.find((x) => x.resource === m);
        if (it) out.deposits.push({ sector: q.index, layer, tonnes: it.amount, exact: it.exact, own });
      }
    } else if (raw(m) && !own) out.unread++;
    if (!own) continue;
    for (const o of envOffers(body, q)) {
      if (o.src.res !== m) continue;
      const was = best.get(o.src.id);
      if (!was || o.grade > was.grade) best.set(o.src.id, { src: o.src, sector: q.index, grade: o.grade, lock: envLock(st, o.src.id) });
      if ((q.buildings.collector ?? 0) > 0 && !envLock(st, o.src.id) && !out.works.includes(q.index)) out.works.push(q.index);
    }
    if (raw(m) && !out.lock) for (const layer of ['surface', 'underground'] as const) {
      const n = (layer === 'surface' ? q.buildings : q.undergroundBuildings).mine ?? 0;
      if (n > 0 && !out.works.includes(q.index) && mineOptions(state, st, body, q.index, layer).some((x) => x.res === m && !x.lock)) out.works.push(q.index);
    }
  }
  out.env = [...best.values()].sort((a, b) => Number(!!a.lock) - Number(!!b.lock) || b.grade - a.grade);
  out.deposits.sort((a, b) => Number(b.own) - Number(a.own) || b.tonnes - a.tonnes || a.sector - b.sector);
  return out;
}

/** 2: standing works bring it, 1: a mine or a collector could, 0: nothing known (planner: which recipe to supply). */
export function reachOf(state: GameState, st: PoliticalState, body: Body, m: Material): 0 | 1 | 2 {
  const s = sourcesOf(state, st, body, m);
  return s.works.length ? 2 : (!s.lock && s.deposits.some((d) => d.own)) || s.env.some((e) => !e.lock) ? 1 : 0;
}

/** What a colony without any supply of a raw matter can do next; every act is an ordinary order the player gives. */
export function sourceGap(state: GameState, st: PoliticalState, col: Colony, m: Material, need: string, plan?: EconomyPlan): { text: string; act?: GapAct } {
  const body = findBody(state, col.bodyId)!;
  const s = sourcesOf(state, st, body, m);
  const name = MATERIAL_LABEL[m];
  const n = body.sectors.length;
  const coming = (b: 'mine' | 'collector' | 'biolab') => col.orders.find((o) => o.kind === 'build' && o.building === b);
  if (s.works.length) {
    const at = s.works[0]!;
    const q = plan?.mines.find((x) => x.sector === at) ?? plan?.collect.find((x) => x.sector === at);
    const now = q && 'res' in q && q.res && q.amount ? `şu an ${MATERIAL_LABEL[q.res].toLocaleLowerCase('tr')} kazıyor, sırası gelecek` : (q?.reason ?? 'bu saat çıkarmıyor');
    return { text: `${name} eksik (${need}): s${at} karosundaki tesis çıkarabilir (${now})`, act: { kind: 'show', sector: at, layer: 'surface' } };
  }
  if (s.lock) return { text: `${name}: ${s.lock}`, act: researchAct(st, techPath(st, ['B_RARE'])) };
  // The own ground first: a mine on the tile or right beside it.
  let near: GapAct | null = null;
  for (const d of s.deposits) {
    if (!d.own) continue;
    if (coming('mine')) return { text: `${name} eksik (${need}): maden kuruluyor (s${coming('mine')!.sector})` };
    for (let k = 0; k <= 2 * MINE_REACH; k++) {
      const i = (d.sector + (k % 2 ? 1 : -1) * Math.ceil(k / 2) + n) % n;
      if (body.sectors[i]!.owner !== st.id) continue;
      const p = buildPreview(state, st.id, body.id, i, 'mine', d.layer);
      const act: GapAct = { kind: 'build', building: 'mine', sector: i, ok: p.ok, reason: p.reason, cost: p.cost, ...(d.layer === 'underground' ? { layer: d.layer } : {}) };
      if (p.ok) return { text: `${name} eksik (${need}): s${d.sector} karonuzda bilinen yatak var, maden yok`, act };
      near ??= act;
    }
  }
  const env = s.env.filter((e) => !e.lock);
  if (env.length) {
    if (coming('collector')) return { text: `${name} eksik (${need}): toplayıcı kuruluyor (s${coming('collector')!.sector})` };
    const spot = collectorPlace(state, st, body, m);
    if (spot) return { text: `${name} eksik (${need}): bilinen yatak ${near ? 'için yer yok' : 'yok'}, çevreden toplanabilir (${env[0]!.src.name.toLocaleLowerCase('tr')})`, act: spot };
  }
  if (near) return { text: `${name} eksik (${need}): bilinen yatak var, maden kurulamıyor`, act: near };
  const free = s.deposits.find((d) => !d.own && d.layer === 'surface');
  if (free) {
    if (claimOn(col, free.sector)) return { text: `${name} eksik (${need}): s${free.sector} yatağı için karakol kuruluyor` };
    const p = claimPreview(state, st.id, body.id, free.sector);
    return { text: `${name} eksik (${need}): en yakın bilinen yatak sahipsiz s${free.sector} karosunda`, act: { kind: 'claim', sector: free.sector, ok: p.ok, reason: p.reason, cost: p.cost } };
  }
  const shut = s.env.find((e) => e.lock);
  if (shut) return { text: `${name} eksik (${need}): ${shut.src.name.toLocaleLowerCase('tr')} ile alınabilir, ${shut.lock}`, act: researchAct(st, techPath(st, [BRINE[shut.src.id]!.tech])) };
  if (m === 'water') return { text: 'su kazılmaz: pompa çözücü tankını doldurur' };
  const go = autoExplore(state, st.id, body.id);
  return { text: `${name} eksik (${need}): bilinen kaynak yok${s.unread ? `, ${s.unread} karo henüz analiz edilmedi` : ' ve bütün karolar analiz edildi'}`, ...(s.unread ? { act: { kind: 'explore' as const, cmd: go.pick ? autoExploreCommand(go.pick) : null, reason: go.pick ? null : go.reason } } : {}) };
}
/** The own tile with room where the surroundings hold most of it. */
function collectorPlace(state: GameState, st: PoliticalState, body: Body, m: Material): GapAct | null {
  const spots = body.sectors
    .filter((q) => q.owner === st.id && count(q, 'collector') < COLLECT_PER_TILE)
    .flatMap((q) => envOffers(body, q).filter((o) => o.src.res === m && !envLock(st, o.src.id)).map((o) => ({ i: q.index, g: o.grade })))
    .sort((a, b) => b.g - a.g || a.i - b.i);
  let first: { i: number; reason: string | null; cost: MaterialMap } | null = null;
  for (const x of spots) {
    const p = buildPreview(state, st.id, body.id, x.i, 'collector');
    if (p.ok) return { kind: 'build', building: 'collector', sector: x.i, ok: true, reason: null, cost: p.cost };
    if (!first || p.reason?.startsWith('malzeme')) first = { i: x.i, reason: p.reason, cost: p.cost };
  }
  return first ? { kind: 'build', building: 'collector', sector: first.i, ok: false, reason: first.reason, cost: first.cost } : null;
}
