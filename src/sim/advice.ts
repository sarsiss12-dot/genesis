/**
 * KOMPLEKS-3.1: short advice for a state from what it knows itself. The player reads it and decides (every step is an
 * ordinary command); the AI may take the same step. Nothing here looks at hidden geology.
 */
import { assignCandidates } from './assign';
import type { Command } from './commands';
import { isOcean } from './coords';
import { deepScanLock, digBlock, isAssayed, surveyDone } from './economy';
import { isKnown } from './explore';
import { depositKnowledge } from './knowledge';
import type { ColonyFlows } from './life';
import { findBody } from './orbit';
import { canCrossBuild, hasTech, LAB_TYPES } from './research';
import { blockedReason, designOf } from './speciesRules';
import type { Body, Colony, GameState, PoliticalState, Sector, Unit } from './types';
import { styleOf, VEHICLE_TECH } from './vehicles';

export interface Tip {
  text: string;
  cmd?: Command;
  /** Label of the button that sends the command. */
  label?: string;
  /** The technology the advice points at. */
  tech?: string;
}

/** Laboratories short of people: a small colony mans its plants first and its science stands still (KI-0070). */
export const SCIENCE_LOW = 500;
export function scienceTip(state: GameState, st: PoliticalState, col: Colony, f: ColonyFlows): Tip | null {
  if (!st.research) return null;
  const body = findBody(state, col.bodyId)!;
  const labs = body.sectors.some((q) => q.owner === st.id && LAB_TYPES.some((t) => (q.buildings[t] ?? 0) > 0));
  const grown = styleOf(st) === 'biological' && (!hasTech(st, VEHICLE_TECH) || !hasTech(st, 'A_BIOMASS'));
  if (!labs) return grown ? { text: 'Laboratuvar yok: biyoorganik araçlar biyokütle ilkesini ve taşıt araştırmasını ister. Bir biyolaboratuvar kurup bilime işçi ayırın.' } : null;
  if (f.staffing.science >= SCIENCE_LOW) return null;
  const pct = Math.floor(f.staffing.science / 10);
  const why = `Laboratuvar kadrosu %${pct} (${f.jobs.science}/${f.demand.science} kişi): işçiler önce ${f.idle ? 'diğer işlere ayrılmış' : 'besin, hizmet ve üretimde'}.${grown ? ' Biyoorganik araçlar bilim ilerlemeden açılmaz.' : ''}`;
  if (f.foodProd < f.foodUse || f.liquidProd < f.liquidUse) return { text: `${why} Önce besin ve sıvı açığını kapatın.` };
  const boost = col.labor.boost && col.labor.boost.until > state.tick ? col.labor.boost.job : null;
  if (boost === 'science') return { text: `${why} Bilime geçici öncelik verildi.` };
  return { text: `${why} İsterseniz bilime geçici öncelik verin; diğer işler o süre daha az işçi alır.`, label: 'Bilime 24 sa öncelik', cmd: { type: 'boostLabor', bodyId: col.bodyId, job: 'science', hours: 24 } };
}

/** Own tiles whose underground can still be read (and later dug), nearest to `from` first. */
export function openDeep(state: GameState, st: PoliticalState, body: Body, from: number): Sector[] {
  const n = body.sectors.length;
  const ring = (i: number) => Math.min((i - from + n) % n, (from - i + n) % n);
  const d = designOf(state, st.id);
  return body.sectors.filter((q) => q.owner === st.id && digBlock(st, d, body, q) === null && !surveyDone(st, body, q.index, 'underground')).sort((a, b) => ring(a.index) - ring(b.index) || a.index - b.index);
}
/** A deep scan of own ground this idle unit (or, without one, the quickest idle unit) can do now. */
export function deepScanCmd(state: GameState, st: PoliticalState, body: Body, u?: Unit): Command | null {
  if (deepScanLock(st)) return null;
  const from = u ? Math.floor(u.angle * body.sectors.length) : (body.sectors.find((q) => q.owner === st.id)?.index ?? 0);
  for (const q of openDeep(state, st, body, from).slice(0, 4)) {
    const c = assignCandidates(state, st.id, body.id, q.index, 'deep').candidates.find((x) => !u || x.unitId === u.id);
    if (c) return { type: 'assign', bodyId: body.id, sector: q.index, task: 'deep', unitId: c.unitId };
  }
  return null;
}

/** Nothing new within reach on the surface: what opens the next ground, in the order it costs least. */
export function exploreTip(state: GameState, st: PoliticalState, body: Body): Tip | null {
  if (!st.known || !st.assayed || !st.research || body.surfaceKind !== 'rocky') return null;
  const own = body.sectors.filter((q) => q.owner === st.id);
  if (!own.length) return null;
  const open = openDeep(state, st, body, own[0]!.index).length;
  if (open && deepScanLock(st)) return { text: 'Yüzeyde erişilebilir yeni iz kalmadı. Toprağınızın altı hiç okunmadı: Katmanlı sondaj araştırması derin taramayı açar.', tech: 'B_DEEP_SURVEY' };
  if (open) {
    const cmd = deepScanCmd(state, st, body);
    return { text: `Yüzeyde erişilebilir yeni iz kalmadı. ${open} karonuzun altı taranmadı.`, ...(cmd ? { cmd, label: 'Derin tarama yap' } : {}) };
  }
  const d = designOf(state, st.id);
  // Seen but closed ground, or ground beyond it, needs the other medium.
  const shut = body.sectors.find((q) => blockedReason(d, body, q) !== null && isKnown(st, body.id, q.index) && !isAssayed(st, body.id, q.index));
  if (shut) {
    const medium = isOcean(body, shut) ? 'liquid' : 'land';
    if (!canCrossBuild(st, medium)) return { text: `Yüzeyde erişilebilir yeni iz kalmadı. ${medium === 'liquid' ? 'Sıvı' : 'Kara'} bölgeleri türünüze kapalı: ${medium === 'liquid' ? 'Sucul' : 'Kara'} yaşam desteği araştırması ve o ortamın araçları oraya ulaşır.`, tech: medium === 'liquid' ? 'A_AQUA_LIFE' : 'A_LAND_LIFE' };
    return { text: `Yüzeyde ekiplerin ulaşacağı yeni iz kalmadı. ${medium === 'liquid' ? 'Sıvı' : 'Kara'} bölgeleri için o ortamın numune sondalı aracını üretin.` };
  }
  if (!hasTech(st, 'C_INSTRUMENTS') && own.some((q) => depositKnowledge(state, st.id, body, q, 'underground').below)) return { text: 'Taramalar daha derinde adsız bir belirti gösteriyor: Bilimsel aletler araştırması 1.200 metrenin altını okur.', tech: 'C_INSTRUMENTS' };
  return { text: 'Bu gövdede bilinen yollarla okunacak yeni yer kalmadı. Yeni toprak için komşu karolara karakol kurun.' };
}
