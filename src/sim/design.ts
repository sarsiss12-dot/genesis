/**
 * ARAÇ-TASARIM-1: ready templates, role figures and the choice between them (DEC-0097).
 *
 * A template is parts and material classes, nothing else: whoever takes it gets exactly what an own design of the same
 * parts would be. Templates answer the world (climate), the solvent (what burns in it), the technology and the materials;
 * two peoples of one chemistry get the same figures and different bodies (vehicleArt.ts, off the race mark).
 * All functions are pure; the simple screen, final orders and the AI use the same ones.
 */
import { handOf } from './stores';
import { matOf, MATS, MAT_SLOTS, NOMINAL, qualityMix } from './designCore';
import { FLUID_SPEC, type Fluid } from './fluids';
import { waysOf } from './processes';
import { designOf } from './speciesRules';
import { CLASS_PACE } from './pace';
import { AUX_LOW_KWH, AUX_POWER_KWH, classLock, designIssues, designOn, designStats, harshFor, PART, styleOf, TEMPLATE_IDS, usableTemplate, wearOf, type Build, type TemplateId, type VehicleStats } from './vehicles';
import { putPart } from './pieces';
import { spaceTemplates } from './spaceDesign';
import type { DesignPiece, Blueprint, Body, Colony, GameState, Material, MaterialMap, PoliticalState, VehicleClass, VehicleMats, VehicleParts, VehicleRole, VehicleStyle } from './types';

export const TEMPLATE_LABEL: Record<TemplateId, string> = { std: 'Standart', env: 'İklim korumalı', light: 'Hafif', tough: 'Dayanıklı', range: 'Uzun menzil', solvent: 'Çözücü yakıtlı', rotor: 'Dikey kalkışlı', jet: 'Jet', wide: 'Geniş kanatlı', sp_probe: 'Uzay sondası', sp_cargo: 'Yük ve aktarma aracı', sp_lander: 'Mürettebatlı iniş aracı', sp_capsule: 'Fırlatma kapsülü', sp_orbit: 'Yörünge sondası', sp_land: 'İniş sondası', sp_return: 'Gidiş dönüş gemisi', sp_home: 'Eve inen gemi', sp_scan: 'Asteroit tarama sondası', sp_miner: 'Asteroit madencisi', sp_settle: 'Yerleşim gemisi', sp_outpost: 'Maden karakolu gemisi', sp_supply: 'İkmal gemisi' };
export interface ReadyTemplate {
  id: TemplateId;
  parts: VehicleParts;
  mats?: VehicleMats;
  /** Further pieces that belong to it (LOJİSTİK-1: the energy of a carrier whose tank slot is its hold). */
  pieces?: DesignPiece[];
  /** What it is for, in one line. */
  why: string;
  /** Why it cannot be built yet (empty: it can). */
  issues: string[];
  /** Role performance on this world against the standard template (1000). */
  score: number;
  /** ARAÇ-TASARIM-3: why it does not fly in the air of this world (null: it does, or it is no aircraft). */
  unfit: string | null;
}
/** Figures of a design where it will be used: with the g, the sea and the air of the body (none: the reference world). */
export const figuresAt = (d: Build, body: Body | null | undefined): VehicleStats => (body ? designOn(d, body) : designStats(d));

/** The people's own answer to a climate: hull plates for machines, a thick hide for grown bodies. */
const shieldOf = (style: VehicleStyle): string => (style === 'mechanical' ? 'm_thermal' : 'b_thick');
/** Every carrying part that is made of the family's own class, in another one. */
export function inClass(style: VehicleStyle, parts: VehicleParts, m: Material): VehicleMats | undefined {
  const out: VehicleMats = {};
  if (m !== MATS[style].own) for (const slot of MAT_SLOTS) if (PART.get(parts[slot] ?? '')?.cost[MATS[style].own]) out[slot] = m;
  return Object.keys(out).length ? out : undefined;
}

/**
 * Performance in a role on a world, integer and free of any seed. Scouts: pace of a whole trip with its time in the dock,
 * reach (as far as there is work: `needKm`), sight and analysis; transports: pace, reach and load. Wear counts for both: a vehicle in the dock maps and carries nothing.
 */
export function roleScore(s: VehicleStats, role: VehicleRole, cls: VehicleClass, tempK: number | undefined, needKm = Infinity): number {
  const fit = Math.max(100, 1000 - 5 * wearOf(s, cls, tempK));
  const kmh = s.speedKmh * CLASS_PACE[cls];
  if (!kmh || !s.rangeKm) return 0;
  // One trip: as far as the tank and (scouts) the sensors' battery last, and the hours in the dock after it.
  const far = Math.max(1, Math.min(needKm, role === 'scout' ? Math.min(s.rangeKm, Math.floor((kmh * (AUX_POWER_KWH - AUX_LOW_KWH)) / s.aux)) : s.rangeKm));
  const dock = s.carrier === 'battery' ? (s.fuelCap * far) / s.rangeKm / DOCK_KW : DOCK_POUR_H;
  const pace = far / (far / kmh + dock);
  const use = role === 'transport' ? 10 + s.cargoT * 5 : 10 + s.sight * 3 + (s.sampler ? (4 * s.scan) / 1000 : 0);
  return Math.floor((pace * Math.sqrt(far) * use * fit) / 100);
}
/** Rough service times behind the score: a dock with charged batteries, and pumping a liquid or feeding (hours). */
export const DOCK_KW = 200;
const DOCK_POUR_H = 2;
const relative = (a: number, base: number) => (base > 0 ? Math.round((a * 1000) / base) : a > 0 ? 1000 : 0);

/** The ready templates of a class and role for a people on a world; the standard one first, always. */
export function readyTemplates(state: GameState, st: PoliticalState, body: Body | null | undefined, cls: VehicleClass, role: VehicleRole): ReadyTemplate[] {
  const style = styleOf(st);
  if (cls === 'space') return spaceTemplates(state, st, body, style).filter((t) => !t.retired);
  const std = usableTemplate(state, st, cls, role, style);
  const tempK = body?.climate?.tempK;
  const base = roleScore(figuresAt({ parts: std, style }, body), role, cls, tempK);
  const out: ReadyTemplate[] = [];
  const add = (id: TemplateId, parts: VehicleParts, mats: VehicleMats | undefined, why: string, pieces?: DesignPiece[]) => {
    const s = figuresAt({ parts, style, ...(mats ? { mats } : {}), ...(pieces ? { pieces } : {}) }, body);
    out.push({ id, parts, ...(mats ? { mats } : {}), ...(pieces ? { pieces } : {}), why, issues: designIssues(state, st, cls, style, parts, mats, undefined, pieces), score: relative(roleScore(s, role, cls, tempK), base), unfit: cls === 'air' ? (s.flight?.why ?? null) : null });
  };
  const harsh = harshFor(designStats({ parts: std, style }), tempK);
  add('std', std, undefined, harsh ? `en ucuzu; bu iklimde (${Math.round(tempK!)} K) korumasız aşınır` : 'en ucuzu; her işi görür');
  if (harsh && !std.protect) add('env', { ...std, protect: shieldOf(style) }, undefined, `${Math.round(tempK!)} K iklimde aşınmaz`);
  const light = style === 'mechanical' ? 'alloy' : 'composite';
  const tough = style === 'mechanical' ? 'highAlloy' : 'ceramic';
  add('light', std, inClass(style, std, light), 'daha hafif gövde: ağır yükte daha hızlı');
  add('tough', std, inClass(style, std, tough), 'gövdesi daha az aşınır, sıcağa daha dayanıklı');
  if (role === 'transport') {
    // LOJİSTİK-1: the hold sits where a scout has its tank; a further tank takes the same load over several tiles instead of one.
    const tank = style === 'mechanical' ? (cls === 'air' ? 'm_tank_s' : 'm_tank_l') : 'b_fat';
    const pieces = putPart({ parts: std, style }, tank);
    if (pieces) add('range', { ...std }, undefined, 'aynı yük, ek depoyla: birkaç karo öteye gidip döner', pieces);
  }
  if (style === 'mechanical') {
    if (std.tank === 'm_tank_s') add('range', { ...std, tank: 'm_tank_l' }, undefined, 'üç kat enerji: uzak sektörler ve az durak');
    const solvent = designOf(state, st.id).solvent;
    if (FLUID_SPEC[solvent as Fluid]?.fuel) add('solvent', { ...std, power: 'm_solvent' }, undefined, 'kendi çözücünüzü yakar: şebekeden enerji istemez');
  }
  if (cls === 'air') {
    // Other ways into the air: each with the plainest engine that carries it over the hills here (or as high as any does).
    const powers = style === 'mechanical' ? ['m_cells', 'm_cells_d', 'm_engine'] : ['b_metabolic'];
    const way = (id: TemplateId, drive: string, why: string) => {
      if (std.drive === drive) return;
      const tries = powers.map((power) => ({ ...std, drive, power })).map((parts) => ({ parts, ceil: figuresAt({ parts, style }, body).flight?.ceilKm ?? 0 }));
      const most = Math.min(3, Math.max(...tries.map((t) => t.ceil)));
      add(id, tries.find((t) => t.ceil >= most)!.parts, undefined, why);
    };
    if (style === 'mechanical') {
      way('rotor', 'm_rotor', 'her düzlüğe iner, ince havada da tutunur; menzili kısa');
      way('jet', 'm_jet', 'en hızlısı, yükseği ve ince havayı sever; çok yakar');
      way('wide', 'm_wide', 'yavaş, yük taşır, az yakar');
    } else {
      way('rotor', 'b_beat', 'çırpan kanatla dikey kalkar, her yere iner; menzili kısa');
      way('wide', 'b_skin', 'süzülür: yavaş, yük taşır, az yakar');
    }
  }
  return out;
}
/** One template by id; one that this world does not offer (a shield where none is needed) falls back to the standard. */
export function templateOf(state: GameState, st: PoliticalState, body: Body | null | undefined, cls: VehicleClass, role: VehicleRole, id: string | undefined): ReadyTemplate {
  const list = readyTemplates(state, st, body, cls, role);
  return list.find((t) => t.id === id) ?? list[0]!;
}
export const templateOk = (id: unknown): boolean => (TEMPLATE_IDS as readonly unknown[]).includes(id);

/** What to offer first: the cheapest that does not wear itself out here. Materials that must be made are the player's choice. */
export function advised(list: readonly ReadyTemplate[]): TemplateId {
  const env = list.find((t) => t.id === 'env' && !t.unfit);
  // What the whole class still waits for (its research) is no reason against the shield.
  if (env?.issues.every((x) => list[0]!.issues.includes(x))) return 'env';
  if (!list[0]!.unfit) return 'std';
  // The standard aircraft does not fly here: the best of those that do, one that can be built before one that waits.
  const flies = list.filter((t) => !t.unfit).sort((a, b) => a.issues.length - b.issues.length || b.score - a.score);
  return flies[0]?.id ?? 'std';
}

/** Figures of a design at the quality this colony's stock has now, where it will be used: what it would become if it were paid this hour. */
export function estimate(col: Pick<Colony, 'stores'> | null, d: Build, body?: Body | null): VehicleStats {
  const q = col ? qualityMix(col, designStats(d).cost) : NOMINAL;
  return body ? designOn(d, body, q) : designStats(d, q);
}

/**
 * ARAÇ-TASARIM-2: a bill of processed classes in what is dug and grown for it, tenths of a tonne. Information only: read
 * off the base process of every class, so the colony's own ways, yields and wastes may differ, and nothing is ever paid by it.
 */
export function rawBill(cost: MaterialMap): MaterialMap {
  const out: MaterialMap = {};
  const dig = (m: Material, t: number, depth: number): void => {
    const p = waysOf(m)[0];
    // A class with no regular process (carbon from biomass is a way out of need) is raw itself.
    if (!p?.list.length || p.stopgap || depth > 6) out[m] = (out[m] ?? 0) + t;
    else for (const [k, v] of p.list) dig(k, (t * v) / p.amount, depth + 1);
  };
  for (const [m, t] of Object.entries(cost) as [Material, number][]) if (t > 0) dig(m, t, 0);
  for (const m of Object.keys(out) as Material[]) out[m] = Math.round(out[m]! * 10);
  return out;
}

// ---------------------------------------------------------------- the AI's hand

/** Gain (permille) a changed design must bring, stock (times the bill) it takes, and days before it is looked at again. */
export const REDESIGN = { gain: 1100, stock: 3, days: 10, /** Days between two designs for a longer reach. */ wait: 4 } as const;
const chosen = new Map<string, { parts: VehicleParts; mats?: VehicleMats; tpl?: TemplateId } | null>();
/**
 * The next revision of a scout design, or null: it stays. Asked every AI round, answered from a memory keyed by what can
 * change the answer (technology, climate, solvent, whether a class is plentiful), so nothing is designed anew until one of
 * them really changes; and no revision follows another within REDESIGN.days.
 */
export function revise(state: GameState, st: PoliticalState, col: Colony | undefined, body: Body | undefined, bp: Pick<Blueprint, 'cls' | 'role' | 'parts' | 'mats' | 'tick'>): { parts: VehicleParts; mats?: VehicleMats; tpl?: TemplateId } | null {
  const style = styleOf(st);
  const tempK = body?.climate?.tempK;
  const bill = designStats({ parts: bp.parts, style }).cost[MATS[style].own] ?? 0;
  const classes = (Object.keys(MATS[style].classes) as Material[]).filter((m) => m !== MATS[style].own && !classLock(st, m));
  const have = classes.map((m) => (handOf(col, m) >= bill * REDESIGN.stock ? 2 : handOf(col, m) >= bill ? 1 : 0));
  const fresh = state.tick - bp.tick < REDESIGN.days * 1440;
  const std = usableTemplate(state, st, bp.cls, bp.role, style);
  const key = [style, bp.cls, bp.role, tempK ?? '', Object.entries(bp.parts).join(), Object.entries(bp.mats ?? {}).join(), Object.values(std).join(), body ? [body.radiusKm, body.climate?.pressureMbar ?? 0].join() : '', classes.join(), have.join(''), fresh].join('|');
  const known = chosen.get(key);
  if (known !== undefined) return known;
  const find = (): { parts: VehicleParts; mats?: VehicleMats; tpl?: TemplateId } | null => {
    const ok = (parts: VehicleParts, mats?: VehicleMats) => !designIssues(state, st, bp.cls, style, parts, mats).length;
    const now = designStats({ parts: bp.parts, style });
    // The probe first, as before: without it no deposit is ever read.
    if (!now.sampler && designStats({ parts: std, style }).sampler) {
      const parts: VehicleParts = { ...std, ...(bp.parts.protect ? { protect: bp.parts.protect } : {}) };
      return ok(parts, bp.mats) ? { parts, ...(bp.mats ? { mats: bp.mats } : {}) } : ok(std) ? { parts: std, tpl: 'std' } : null;
    }
    if (fresh) return null;
    // A class that ran out makes way for the family's own, or production would stand still.
    if (bp.mats && MAT_SLOTS.some((s) => bp.mats![s] && have[classes.indexOf(matOf(style, bp.mats, s))] === 0)) return ok(bp.parts) ? { parts: { ...bp.parts } } : null;
    if (harshFor(designStats({ parts: bp.parts, style, ...(bp.mats ? { mats: bp.mats } : {}) }), tempK) && !bp.parts.protect) {
      const parts = { ...bp.parts, protect: shieldOf(style) };
      if (ok(parts, bp.mats)) return { parts, ...(bp.mats ? { mats: bp.mats } : {}), tpl: 'env' };
    }
    if (bp.mats) return null;
    const base = roleScore(figuresAt({ parts: bp.parts, style }, body), bp.role, bp.cls, tempK);
    let best: { score: number; mats: VehicleMats; m: Material } | null = null;
    for (const [i, m] of classes.entries()) {
      const mats = have[i] === 2 ? inClass(style, bp.parts, m) : undefined;
      if (!mats || !ok(bp.parts, mats)) continue;
      const score = relative(roleScore(figuresAt({ parts: bp.parts, style, mats }, body), bp.role, bp.cls, tempK), base);
      if (score >= REDESIGN.gain && (!best || score > best.score)) best = { score, mats, m };
    }
    return best ? { parts: { ...bp.parts }, mats: best.mats, tpl: best.m === 'highAlloy' || best.m === 'ceramic' ? 'tough' : 'light' } : null;
  };
  const r = find();
  if (chosen.size > 500) chosen.clear();
  chosen.set(key, r);
  return r;
}
