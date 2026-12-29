/**
 * KOLONİ-1.1 (K11-02, DEC-0154): what can be done with a body somebody has picked. Six jobs, each only where it makes sense there; a job
 * that has to wait says the first thing in its way and what to open for it. Pure and only from what this state knows: a body whose orbit
 * nobody measured is told apart by nothing but that. The jobs themselves are the ordinary voyage, mining run and launch.
 */
import { isSmall } from './approach';
import { campsOf } from './camps';
import { habitatOf, targetIssue } from './habitat';
import { colonyOf, homeColony } from './life';
import { TECH } from './research';
import { hasTech } from './researchState';
import { skyLevel } from './sky';
import type { Body, GameState, Id, PoliticalState } from './types';
import { styleOf } from './vehicles';
import { supplied, VOYAGES_MAX, type Job } from './voyages';

/** `first`: the first probe up into the orbit of home; `mine`: a mining run to a small body and back. */
export type ErrandId = Job | 'first' | 'mine';
export interface Errand {
  id: ErrandId;
  label: string;
  /** What comes of it, in a few words. */
  hint: string;
  /** The first thing in its way (null: it can be planned now), and a technology or the sky screen to open for it. */
  lock: { why: string; tech?: string; sky?: true; list?: true } | null;
}
const need = (st: PoliticalState, ...techs: string[]): Errand['lock'] => {
  const t = techs.find((x) => !hasTech(st, x));
  return t ? { why: `${TECH.get(t)!.name} araştırılmalı`, tech: t } : null;
};

/** Craft of this state at a body, and what they do there: standing, in orbit. */
export const craftAtBody = (state: GameState, owner: Id, body: Body) => state.units.filter((u) => u.owner === owner && u.bodyId === body.id && u.spaceflight && !u.spaceflight.impact);

export function errandsFor(state: GameState, st: PoliticalState, body: Body): Errand[] {
  if (body.kind === 'star' || !st.life || !st.research || !st.sky) return [];
  const home = homeColony(state, st);
  if (!home) return [];
  if (home.bodyId === body.id) return [{ id: 'first', label: 'Sonda gönder', hint: 'ev yörüngesine: ilk sonda veya kendi tasarımın', lock: need(st, 'C_LAUNCH') }];
  const level = skyLevel(st, body);
  if (level < 3) {
    // Its orbit first: what the observatory still has to be able to do goes before the looking itself.
    const eye = need(st, 'C_OBSERVATION', ...(level === 2 ? ['C_CELESTIAL'] : []));
    return level < 1 ? [] : [{ id: 'orbit', label: 'Sonda gönder', hint: 'yolu hesaplamak için yörüngesi bilinmeli', lock: { ...(eye ?? {}), why: `yörüngesi ölçülmedi: ${eye ? eye.why : 'gözlemevi ölçmeli'}`, sky: true } }];
  }
  const full: Errand['lock'] = (st.voyages?.length ?? 0) >= VOYAGES_MAX ? { why: `en çok ${VOYAGES_MAX} sefer: biri bitmeli`, list: true } : null;
  const small = isSmall(body);
  const solid = body.surfaceKind === 'rocky' && body.sectors.length > 0;
  const seen = Math.max(st.mapped?.[String(body.id)]?.length ?? 0, st.known?.[String(body.id)]?.length ?? 0);
  const going = (job: Job): Errand['lock'] => (st.voyages?.some((r) => r.to === body.id && r.job === job) ? { why: 'bu iş için bir sonda zaten gidiyor', list: true } : null);
  const out: Errand[] = [];
  // Somebody who looks from up there already goes on by itself: a second one is no use, and the card says so.
  const eyes = craftAtBody(state, st.id, body).some((u) => !u.spaceflight!.landed && u.spaceflight!.ascentS === undefined && u.spaceflight!.powerWh !== 0);
  const probe = need(st, 'C_LAUNCH', 'C_ORBIT', ...(small ? ['C_ASTEROID'] : []));
  // One way there: before anybody has been it is sending a probe, later on it is looking on from orbit.
  out.push({
    id: 'orbit', label: seen || craftAtBody(state, st.id, body).length ? 'Yörünge keşfi' : 'Sonda gönder',
    hint: !solid ? 'yörüngeye girer, yakından ölçer' : seen >= body.sectors.length ? 'yüzü haritalandı: yörüngeden izler' : eyes ? `yörüngedeki aracınız haritalıyor (${seen}/${body.sectors.length} karo): yenisi gerekmez` : `yörüngeye girer, yüzünü haritalar (${seen}/${body.sectors.length} karo)`,
    lock: probe ?? going('orbit') ?? full,
  });
  if (solid) out.push({ id: 'land', label: 'Yüzeye iniş', hint: small ? 'tutunur, zemini yerinde okur; dönmez' : seen ? 'insansız iner, çevresini keşfeder; dönmez' : 'önce yörüngeden haritalar, sonra iner; dönmez', lock: probe ?? going('land') ?? full });
  if (solid && small) out.push({ id: 'mine', label: 'Cevher getir', hint: 'madenci gider, kazar, yükle eve döner', lock: probe });
  if (solid) {
    const kit = need(st, 'C_LAUNCH', 'C_ORBIT', 'A_EXOBIO');
    if (!targetIssue(st, body, 'settle')) {
      const h = kit ? null : habitatOf(state, st, body, styleOf(st));
      const no = h && (h.fit === 'no' || h.fit === 'unknown') ? { why: h.why[0] ?? (h.fit === 'no' ? 'halkınız orada yaşayamaz' : 'yaşanır mı bilinmiyor'), ...(h.need[0] && TECH.has(h.need[0]) ? { tech: h.need[0] } : h.fit === 'unknown' ? { sky: true as const } : {}) } : null;
      const there = !!campsOf(body, st.id)?.beds;
      out.push({ id: 'settle', label: there ? 'Ek habitat gönder' : 'Koloni kur', hint: there ? 'yeni yatak, bahçe ve depo getirir' : 'sekiz kişi, kit ve kumanya; gemi dönmez', lock: kit ?? no ?? full });
    }
    if (supplied(st, body.id)) out.push({ id: 'supply', label: 'İkmal gönder', hint: colonyOf(st, body.id) ? 'eksiğe göre yüklenir' : 'yoldaki yerleşimcilere; onlardan sonra kalkar', lock: need(st, 'C_LAUNCH', 'C_ORBIT') ?? full });
    out.push({ id: 'post', label: 'Maden karakolu kur', hint: 'insansız kazar, cevher orada birikir', lock: need(st, 'C_LAUNCH', 'C_ORBIT', 'A_EXOBIO', 'C_ASTEROID') ?? full });
  }
  return out;
}
