/**
 * KOLONİ-1 (KOL-01, DEC-0150): what a state can say about living on another body before anybody goes there. It reads only what the
 * state has measured: the orbit (so the light), the spectrum from afar, the ground it has mapped, the rock it has read. What was
 * not measured is said to be unknown. The host decides an order by the real world (sim/settle).
 */
import { campFig, kitClimate, kitGround, kitPower, nightHours, openHab, openLife } from './camps';
import { isSmall } from './approach';
import { deriveClimate, type Climate } from './environment';
import { SOLVENT_LABEL } from './species';
import { FORM_LABEL } from './landform';
import { restPlace } from './landing';
import { groundSeen } from './missionOrders';
import { envOf } from './physics';
import { hasTech } from './researchState';
import { liveSight } from './sight';
import { skyLevel } from './sky';
import { lodesAt, oreSigns } from './spaceMining';
import { PART } from './vehicles';
import { designOf } from './speciesRules';
import type { Body, GameState, PoliticalState, Resource, VehicleStyle } from './types';

/** Live in the open; live under a closed roof; not with what there is today; not measured. */
export type Fit = 'open' | 'closed' | 'no' | 'unknown';
export const FIT_LABEL: Record<Fit, string> = { open: 'Doğal uyumlu', closed: 'Kapalı habitatla yaşanır', no: 'Bugünkü araçlarla uygun değil', unknown: 'Bilinmiyor' };
export interface Fact {
  k: string;
  v: string;
  /** Good, bad, or only to be told (null). */
  ok: boolean | null;
}
export interface Habitat {
  fit: Fit;
  facts: Fact[];
  /** Why it is not open (each a plain sentence), and what is still to be learnt or researched. */
  why: string[];
  need: string[];
}
export const kitOfStyle = (style: VehicleStyle, job: 'home' | 'post'): string => (style === 'biological' ? (job === 'home' ? 'o_seedkit' : 'o_rootkit') : job === 'home' ? 's_homekit' : 's_postkit');

/** The climate as far as it is known: exact where the state has been, by the spectrum from afar, else null. */
export function knownClimate(state: GameState, st: PoliticalState, body: Body): { climate: Climate; exact: boolean } | null {
  if (body.kind === 'star' || !body.climate) return null;
  if (skyLevel(st, body) >= 4 || !st.sky) return { climate: body.climate, exact: true };
  const read = st.sky[String(body.id)]?.read;
  if (!read) return null;
  // The light follows from the orbit, which was measured.
  const flux = skyLevel(st, body) >= 3 ? (deriveClimate(body, state.bodies)?.fluxPermille ?? 0) : 0;
  return { climate: { tempK: Math.round(body.climate.tempK / 10) * 10, pressureMbar: body.climate.pressureMbar && Number(body.climate.pressureMbar.toPrecision(1)), fluxPermille: flux, greenhouseK: 0, liquid: body.climate.liquid, life: null }, exact: false };
}
/** Ground nobody has seen counts as land and sea of both kinds. */
const ANY = Array.from({ length: 12 }, (_, i) => ({ elevationM: i % 2 ? 100 : -100 }));
const num = (x: number, d = 0): string => x.toLocaleString('tr-TR', { maximumFractionDigits: d });

/** How this people would live on a body, by what the state knows of it. */
export function habitatOf(state: GameState, st: PoliticalState, body: Body, style: VehicleStyle): Habitat {
  const d = designOf(state, st.id);
  const facts: Fact[] = [];
  const need: string[] = [];
  const level = skyLevel(st, body);
  const told = (k: string, v: string | null, ok: boolean | null = null) => facts.push({ k, v: v ?? 'bilinmiyor', ok: v === null ? null : ok });
  if (level < 2) return { fit: 'unknown', facts: [], why: ['Bu cisim henüz yalnız bir ışık noktası.'], need: ['gözlemevi'] };
  const near = knownClimate(state, st, body);
  if (body.kind === 'star' || (near && body.surfaceKind === 'gas')) return { fit: 'no', facts: [{ k: 'Yüzey', v: body.kind === 'star' ? 'yıldız' : 'gaz: katı yüzey yok', ok: false }], why: ['Katı yüzey yok: üstüne kurulamaz.'], need: [] };
  told('Çekim', level >= 3 ? `${num(envOf(body).g, 1)} m/s²` : null);
  const home = campFig(kitOfStyle(style, 'home'))!;
  if (!near) {
    for (const k of ['Sıcaklık', 'Hava', 'Sıvı']) told(k, null);
    return { fit: 'unknown', facts, why: ['Sıcaklığı ve havası ölçülmedi.'], need: ['spektrograflı gözlemevi veya sonda'] };
  }
  const c = near.climate;
  const life = near.exact ? openLife(d, body, c) : openLife(d, { surfaceKind: 'rocky', radiusKm: body.radiusKm, seaLevelM: 0, sectors: ANY as never }, c);
  const about = near.exact ? '' : '~';
  told('Sıcaklık', `${about}${num(c.tempK)} K`, !life.blocking.some((x) => x.startsWith('sıcaklık')) && !life.risks.some((x) => /soğuk|sıcak/.test(x)));
  told('Hava', c.pressureMbar > 0 ? `${about}${num(c.pressureMbar)} mbar` : 'yok', c.pressureMbar >= 300);
  // Another liquid than its own is no drink.
  told('Sıvı', c.liquid ? `${SOLVENT_LABEL[c.liquid].toLocaleLowerCase('tr')}${c.liquid === d.solvent ? '' : `: türünüz ${SOLVENT_LABEL[d.solvent].toLocaleLowerCase('tr')} ister`}` : 'yüzeyde yok', c.liquid === d.solvent);
  told('Işık', level >= 3 ? `%${num(c.fluxPermille / 10)}` : null, c.fluxPermille >= 250);
  if (life.habitability > 0) return { fit: 'open', facts, why: life.risks, need };
  const why = life.blocking.filter((x) => !/yerli yaşam/.test(x));
  const hard = kitClimate(home, c);
  if (hard) return { fit: 'no', facts, why: [hard], need };
  // From afar the warmth is read to ten kelvin: so close to what the kit bears nobody is sent by that alone.
  const edge = near.exact ? null : kitClimate(home, { ...c, tempK: c.tempK + 5 }) ?? kitClimate(home, { ...c, tempK: c.tempK - 5 });
  if (edge) return { fit: 'unknown', facts, why: [`Uzaktan ölçüm ±5 K şaşar ve sıcaklık kitin sınırında: ${edge}.`], need: ['yakından ölçüm: sonda'] };
  const p = kitPower(home, c.fluxPermille, c.pressureMbar > 0);
  if (level < 3) return { fit: 'unknown', facts, why: ['Yörüngesi ölçülmedi: ışığı ve yolu bilinmiyor.'], need: ['gözlemevi'] };
  const [night, lasts] = [nightHours(body), home.wh / p.need];
  told('Gece', `~${num(night)} sa`, lasts >= night);
  if (p.got < p.need) return { fit: 'no', facts, why: [`ışık çok zayıf: kit ortalama ${num(p.got)} W toplar, yaşam desteği ${num(p.need)} W ister`], need };
  if (lasts < night) return { fit: 'no', facts, why: [`gece ~${num(night)} saat sürer, kitin bataryası yaşam desteğine ${num(lasts)} saat yeter`], need };
  const tech = PART.get(kitOfStyle(style, 'home'))?.tech;
  if (tech && !hasTech(st, tech)) need.push(tech);
  return { fit: 'closed', facts, why, need };
}

export interface SiteLook {
  sector: number;
  /** Why nothing can be set up here (null: it can, as far as is known). */
  no: string | null;
  facts: Fact[];
  /** Ore read here, the largest first, and tonnes known. */
  ores: { res: Resource; t: number; locked: boolean }[];
  /** How strong the sign of unread ore is (0: none seen). */
  sign: number;
}
/** What is known of a tile somebody might settle on. */
export function siteLook(state: GameState, st: PoliticalState, body: Body, sector: number, part: string, sight = liveSight(state, st)): SiteLook {
  const f = campFig(part)!;
  const q = body.sectors[sector]!;
  const facts: Fact[] = [];
  const seen = groundSeen(st, body, sector);
  if (!seen) return { sector, no: 'yüzeyi görülmedi: önce gözlem veya yörünge sondası haritalamalı', facts: [{ k: 'Yüzey', v: 'bilinmiyor', ok: null }], ores: [], sign: 0 };
  const rest = restPlace(body, sector);
  const wet = rest.liquid;
  facts.push({ k: 'Yüzey', v: q.form === undefined ? (wet ? 'sıvı' : 'kaya') : FORM_LABEL[q.form][wet ? 1 : 0], ok: null });
  facts.push({ k: 'Eğim', v: `%${num(100 * rest.slope, 1)}`, ok: rest.slope < 0.12 });
  // Whose ground it is shows only to somebody who looks at it now.
  const inSight = q.owner === st.id || !!sight.get(body.id)?.[sector];
  const owner = inSight ? q.owner : null;
  let no: string | null;
  if (owner !== null && owner !== st.id) no = 'başka bir devletin toprağı';
  // KOLONİ-1.1: out of sight, what was seen there last still counts (own records alone, sim/lastSeen).
  else if (!inSight && st.sites?.[String(body.id)]?.some((r) => r.sector === sector)) no = 'son görüldüğünde başka bir devletin yapısı duruyordu';
  else if (q.camp && q.owner === st.id && q.camp.part !== part) no = 'bu karoda başka tür bir kit duruyor';
  else no = kitGround(designOf(state, st.id), body, q, f);
  const lodes = lodesAt(state, st, body, sector).filter((l) => l.tonnes > 0);
  const ores = lodes.map((l) => ({ res: l.res, t: l.tonnes, locked: !!l.lock }));
  let sign = 0;
  if (!ores.length) {
    const s = oreSigns(state, st, body, sector);
    sign = Math.max(s.surface, s.below / 2);
    facts.push({ k: 'Cevher', v: s.surface || s.below ? 'belirti var, türü okunmadı' : 'bilinmiyor', ok: null });
  }
  return { sector, no, facts, ores, sign };
}
/**
 * KOLONİ-1.1: whether somebody of the state was ever near enough to see who lives there: walked on, a town on record, or a craft of its own
 * there now. A map drawn from home shows the ground, not its owner.
 */
export const seenClose = (state: GameState, st: PoliticalState, body: Body): boolean =>
  skyLevel(st, body) >= 4 || !!st.sites?.[String(body.id)] || state.units.some((u) => u.owner === st.id && u.bodyId === body.id);
/** The best known tiles for a settlement or an outpost, the best first: allowed ground, ore the kit can dig, flat. */
export function sites(state: GameState, st: PoliticalState, body: Body, part: string, wants: ReadonlySet<Resource> = new Set()): SiteLook[] {
  const post = campFig(part)!.kind === 'post';
  const open = !post && openHab(designOf(state, st.id), body) > 0;
  const mark = (s: SiteLook): number => {
    const ore = s.ores.filter((o) => !o.locked).reduce((a, o) => Math.max(a, (wants.has(o.res) ? 30 : post ? 10 : o.res === 'silicate' || o.res === 'iron' ? 6 : 4)), 0);
    return ore + 1.5 * s.sign - 20 * restPlace(body, s.sector).slope - (restPlace(body, s.sector).liquid && !open ? 50 : 0) - (beside(s.sector) ? 40 : 0) + (body.sectors[s.sector]!.owner === st.id ? 2 : 0);
  };
  const sight = liveSight(state, st);
  // Beside others the ground may be taken before a ship is there: such tiles come last.
  const theirs = new Set((st.sites?.[String(body.id)] ?? []).map((r) => r.sector));
  const n = body.sectors.length;
  const beside = (i: number): boolean => theirs.has((i + 1) % n) || theirs.has((i + n - 1) % n);
  return body.sectors.map((q) => siteLook(state, st, body, q.index, part, sight)).filter((s) => !s.no).map((s) => ({ s, m: mark(s) })).sort((a, b) => b.m - a.m || a.s.sector - b.s.sector).map((x) => x.s);
}
/** Whether a body can be a target at all: solid ground, its orbit measured; small ones only for outposts. */
export const targetIssue = (st: PoliticalState, body: Body, job: 'settle' | 'post' | 'supply' | 'orbit' | 'land'): string | null =>
  body.kind === 'star' ? 'yıldıza inilmez' : skyLevel(st, body) < 3 ? 'yörüngesi ölçülmedi: gözlemevi veya yakın geçiş gerekir' : body.surfaceKind === 'gas' && job !== 'orbit' ? 'katı yüzey yok' : job === 'settle' && isSmall(body) ? 'küçük gövdede insanlı yerleşim kurulmaz: karakol kiti kurun' : null;
