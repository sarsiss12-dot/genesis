/**
 * Research core (F5.0-04): a data-driven science catalogue in three trees,
 * three shared point pools, projects with reserved (invested) points, a queue,
 * pause/cancel, one-time site rewards and per-species starting knowledge.
 *
 * Trees (sub-groups of the science tree; social/political trees come later):
 *   A  Yaşam ve Çevre                  (mostly Biological points)
 *   B  Madde, Enerji ve Mühendislik    (mostly Technical points)
 *   C  Uzay, Hareket ve Algılama       (mostly Spatial points)
 * No eras: the order is the player's choice.
 *
 * Points come only from real operation: staffed and powered laboratories
 * (biolab -> bio, techlab -> tech, observatory -> space) and a small open
 * research trickle of every colony (so a colony without labs is never
 * softlocked), plus one-time sample/anomaly rewards from scout surveys.
 *
 * Cancel policy: every invested point returns to the pool (the points were
 * really produced; nothing is created or lost twice). Pausing keeps the
 * investment. Projects progress only on the simulation hour (pause, speed,
 * save/replay give the same result).
 *
 * Every researchable technology changes a real rule read by the simulation
 * (gate or rate). Technologies flagged `future` are dependency ids for the
 * vehicle packages (F6/F7) and cannot be researched yet.
 */
import { hasTech } from './researchState';
import { designOf } from './speciesRules';
import { moves, speciesEffects } from './species';
import type { TickEvent } from './events';
import { SCIENCE_POOLS, type Body, type BuildingType, type GameState, type Id, type PoliticalState, type ResearchFocus, type ResearchState, type SciencePoints, type SciencePool } from './types';

export { hasTech };

export type TechTree = 'A' | 'B' | 'C';
export const TREE_LABEL: Record<TechTree, string> = { A: 'Yaşam ve Çevre', B: 'Madde, Enerji ve Mühendislik', C: 'Uzay, Hareket ve Algılama' };
export const POOL_LABEL: Record<SciencePool, string> = { bio: 'Biyolojik', tech: 'Teknik', space: 'Uzaysal' };
export const POOL_GLYPH: Record<SciencePool, string> = { bio: 'B', tech: 'T', space: 'U' };

/** Rule targets a technology can scale (permille bonus added to 1000). */
export type RateTarget = 'mine' | 'refine' | 'solar' | 'battery' | 'storage' | 'farm' | 'wild' | 'pump' | 'buildLand' | 'buildLiquid' | 'survey' | 'sci_bio' | 'sci_tech' | 'sci_space' | 'detect' | 'collect';
export type TechEffect =
  | { kind: 'building'; building: BuildingType }
  | { kind: 'recipe'; recipe: string }
  | { kind: 'rareMining' }
  /** ENDÜSTRİ-1: a refinery wins further components from the ore its mines dig. */
  | { kind: 'separation' }
  | { kind: 'excavate' }
  | { kind: 'crossHabitat'; medium: 'land' | 'liquid' }
  | { kind: 'rate'; target: RateTarget; permille: number }
  | { kind: 'sight'; medium: 'land' | 'liquid' }
  | { kind: 'knowledge'; what: 'measured' | 'deep' | 'deepest' | 'orbits' }
  | { kind: 'future'; text: string }
  /** F6.0: unlocks vehicle parts/classes (data: sim/vehicles). */
  | { kind: 'vehicle'; text: string };

export interface TechDef {
  id: string;
  tree: TechTree;
  name: string;
  info: string;
  cost: Partial<SciencePoints>;
  /** Every id here must be done (AND). */
  req: string[];
  /** At least one of these must be done when non-empty (OR). */
  anyOf: string[];
  effects: TechEffect[];
  /** Dependency id for a later package: listed, never researchable here. */
  future?: 'F6' | 'F7';
}

const T = (id: string, tree: TechTree, name: string, info: string, cost: Partial<SciencePoints>, req: string[], anyOf: string[], effects: TechEffect[], future?: 'F6' | 'F7'): TechDef => ({ id, tree, name, info, cost, req, anyOf, effects, ...(future ? { future } : {}) });

/** The catalogue (stable ids; order = display order inside a tree). */
export const TECHS: readonly TechDef[] = [
  // A — Life and environment
  T('A_ECOLOGY', 'A', 'Ekoloji analizi', 'Yerli yaşamın döngülerini ölçer: yabani hasat verimi +%15.', { bio: 60 }, [], [], [{ kind: 'rate', target: 'wild', permille: 150 }]),
  T('A_HUSBANDRY', 'A', 'Sürdürülebilir besin', 'Ekim, kapalı yetiştirme ve su kafesleri planlaması: çiftlik/yetiştirme verimi +%10.', { bio: 80 }, [], [], [{ kind: 'rate', target: 'farm', permille: 100 }]),
  T('A_SOLVENT', 'A', 'Çözücü kimyası ve tolerans', 'Yaşam sıvısının saflaştırılması: pompa verimi +%20; çevre toplayıcı verimi +%20.', { bio: 80, tech: 20 }, ['A_ECOLOGY'], [], [{ kind: 'rate', target: 'collect', permille: 200 }, { kind: 'rate', target: 'pump', permille: 200 }]),
  T('A_LAND_LIFE', 'A', 'Kara yaşam desteği', 'Kapalı kara habitatları: kendi ortamı sıvı olan tür, sahip olduğu kara sektörlerinde inşa edebilir.', { bio: 150, tech: 60 }, ['A_ECOLOGY', 'B_LAND_BUILD'], [], [{ kind: 'crossHabitat', medium: 'land' }]),
  T('A_AQUA_LIFE', 'A', 'Sucul yaşam desteği', 'Basınçlı sualtı habitatları: kara türü sahip olduğu sıvı sektörlerin tabanında inşa edebilir.', { bio: 150, tech: 60 }, ['A_ECOLOGY', 'B_SUBSEA_BUILD'], [], [{ kind: 'crossHabitat', medium: 'liquid' }]),
  T('A_BIOMASS', 'A', 'Biyokütle prensibi', 'Organik kütlenin yönetimi: çiftlik/yetiştirme verimi +%10; biyo-organik üretim tarzında endüstriyel biyokütle (besin fazlası + çözücü + karbon) ve organik araç parçaları.', { bio: 160, tech: 40 }, ['A_HUSBANDRY'], [], [{ kind: 'rate', target: 'farm', permille: 100 }, { kind: 'vehicle', text: 'biyo-organik araç parçaları ve endüstriyel biyokütle' }]),
  T('A_EXOBIO', 'A', 'Deneysel biyoloji', 'Biyoloji laboratuvarı verimi +%25.', { bio: 220 }, [], ['A_BIOMASS', 'A_SOLVENT'], [{ kind: 'rate', target: 'sci_bio', permille: 250 }]),
  // B — Matter, energy and engineering
  T('B_GEOLOGY', 'B', 'Temel jeoloji', 'Numune alma yöntemi: kâşif yatak analizi %33 daha kısa.', { tech: 40 }, [], [], [{ kind: 'rate', target: 'survey', permille: 500 }]),
  T('B_GEO_SURVEY', 'B', 'İleri jeoloji (ölçüm)', 'Analiz edilen yataklar tahmin yerine ölçülmüş kesin değerle bilinir.', { tech: 140 }, ['B_GEOLOGY'], [], [{ kind: 'knowledge', what: 'measured' }]),
  T('B_LAND_BUILD', 'B', 'Kara inşaatı', 'Kara zemininde iş emirleri %15 daha hızlı.', { tech: 60 }, [], [], [{ kind: 'rate', target: 'buildLand', permille: 150 }]),
  T('B_SUBSEA_BUILD', 'B', 'Sualtı inşaatı', 'Sıvı sektör tabanında iş emirleri %15 daha hızlı.', { tech: 60 }, [], [], [{ kind: 'rate', target: 'buildLiquid', permille: 150 }]),
  T('B_UNDERGROUND', 'B', 'Yeraltı mühendisliği', 'Yeraltı kazı yuvası açma emri verilebilir; Sualtı inşaatı ile deniz tabanının altında da (sucul tür veya Sucul yaşam desteği).', { tech: 160 }, ['B_GEOLOGY'], ['B_LAND_BUILD', 'B_SUBSEA_BUILD'], [{ kind: 'excavate' }]),
  T('B_DEEP_SURVEY', 'B', 'Katmanlı sondaj', 'Keşif ekibi veya numune sondalı araç bir karonun yeraltını ayrı bir derin taramayla analiz edebilir.', { tech: 200 }, ['B_GEO_SURVEY', 'B_UNDERGROUND'], [], [{ kind: 'knowledge', what: 'deep' }]),
  T('B_EXTRACTION', 'B', 'Verimli çıkarım', 'Maden çıkarım hızı +%25; çevre toplayıcı verimi +%30.', { tech: 100 }, ['B_GEOLOGY'], [], [{ kind: 'rate', target: 'collect', permille: 300 }, { kind: 'rate', target: 'mine', permille: 250 }]),
  T('B_REFINING', 'B', 'Verimli rafinaj', 'Rafineri ve atölye parti hızı +%25; refrakter ve seramik/cam tarifleri.', { tech: 120 }, ['B_EXTRACTION'], [], [{ kind: 'rate', target: 'refine', permille: 250 }]),
  T('B_ALLOYS', 'B', 'Hafif alaşımlar', 'Rafineride hafif alaşım ve yüksek dayanımlı alaşım tarifleri açılır.', { tech: 150 }, ['B_REFINING'], [], [{ kind: 'recipe', recipe: 'alloy' }]),
  T('B_RARE', 'B', 'Nadir element çıkarımı', 'İridyum, platin, tungsten, altın, lityum, uranyum ve nadir toprak cevheri madenle çıkarılabilir; nükleer yakıt ve reaktör açılır.', { tech: 260 }, ['B_REFINING', 'B_GEO_SURVEY'], [], [{ kind: 'building', building: 'reactor' }, { kind: 'rareMining' }]),
  T('B_SEPARATION', 'B', 'Yan ürün ayrıştırma', 'Çalışan bir rafineri, madenlerin çıkardığı cevherden ölçülmüş yan bileşenleri de ayırır (rafineri işinden pay alır). Ayrılmayan bileşen artık yığınında kalır ve sonradan geri kazanılır.', { tech: 180 }, ['B_RARE'], [], [{ kind: 'separation' }]),
  T('B_SOLAR', 'B', 'Güneş toplayıcıları', 'Güneş toplayıcısı inşa edilebilir.', { tech: 50 }, [], [], [{ kind: 'building', building: 'solar' }]),
  T('B_GEOTHERMAL', 'B', 'Jeotermal ve hidrotermal enerji', 'Jeotermal santral / hidrotermal baca inşa edilebilir.', { tech: 60 }, [], [], [{ kind: 'building', building: 'geothermal' }]),
  T('B_STORAGE', 'B', 'Enerji depolama', 'Batarya kapasitesi +%50; batarya hücresi tarifleri.', { tech: 90 }, [], ['B_SOLAR', 'B_GEOTHERMAL'], [{ kind: 'rate', target: 'battery', permille: 500 }]),
  T('B_PHOTOVOLTAIC', 'B', 'Fotovoltaik verim', 'Güneş toplayıcı çıkışı +%20.', { tech: 110 }, ['B_SOLAR'], [], [{ kind: 'rate', target: 'solar', permille: 200 }]),
  T('B_LOGISTICS', 'B', 'Depo ve stok düzeni', 'Katı depo kapasitesi +%25.', { tech: 90, bio: 10 }, [], [], [{ kind: 'rate', target: 'storage', permille: 250 }]),
  T('B_MATERIALS', 'B', 'Malzeme fiziği', 'Teknik laboratuvar verimi +%25; yarı iletken, elektronik bileşen ve kompozit tarifleri.', { tech: 220 }, [], ['B_REFINING', 'B_PHOTOVOLTAIC'], [{ kind: 'rate', target: 'sci_tech', permille: 250 }]),
  T('B_PROPELLANT', 'B', 'Yerel yakıt hazırlama', 'Rafineride sentetik yakıt (3 karbon → 1 t; karbon kıtsa pahalı metan, amonyak veya su yolu) ve sentetik yakıt motoru. Uzay itici maddesi değildir (F7).', { tech: 300, bio: 60 }, ['B_REFINING', 'A_SOLVENT'], [], [{ kind: 'recipe', recipe: 'fuel' }, { kind: 'vehicle', text: 'sentetik yakıt motoru' }]),
  // C — Space, motion and sensing
  T('C_OBSERVATION', 'C', 'Gözlem', 'Gözlemevi inşa edilebilir (Uzaysal bilim ve gök taraması).', { space: 30 }, [], [], [{ kind: 'building', building: 'observatory' }]),
  T('C_OPTICS', 'C', 'Optik algılama', 'Karadaki birimlerin görüşü +1 sektör.', { space: 80, tech: 20 }, ['C_OBSERVATION'], [], [{ kind: 'sight', medium: 'land' }]),
  T('C_SONAR', 'C', 'Akustik algılama (sonar)', 'Sıvıdaki birimlerin algılaması +1 sektör.', { space: 60, bio: 30 }, [], ['C_OBSERVATION', 'A_ECOLOGY'], [{ kind: 'sight', medium: 'liquid' }]),
  T('C_CELESTIAL', 'C', 'Göksel ölçüm ve takip', 'Gözlemevleri gökcisimlerini iki kat hızlı tespit eder ve yörüngelerini ölçer.', { space: 150 }, ['C_OBSERVATION'], [], [{ kind: 'rate', target: 'detect', permille: 1000 }, { kind: 'knowledge', what: 'orbits' }]),
  T('C_INSTRUMENTS', 'C', 'Bilimsel aletler', 'Tüm laboratuvar ve gözlemevi verimi +%10. Derin tarama 1.200 m altındaki sinyalleri de ayırt edebilir (karo yeniden taranır).', { space: 60, tech: 60 }, ['C_OBSERVATION', 'B_GEOLOGY'], [], [{ kind: 'rate', target: 'sci_bio', permille: 100 }, { kind: 'rate', target: 'sci_tech', permille: 100 }, { kind: 'rate', target: 'sci_space', permille: 100 }, { kind: 'knowledge', what: 'deepest' }]),
  T('C_ASTRONOMY', 'C', 'Uzay bilimi', 'Gözlemevi verimi +%25.', { space: 220 }, ['C_CELESTIAL'], [], [{ kind: 'rate', target: 'sci_space', permille: 250 }]),
  T('C_VEHICLES', 'C', 'Yerel taşıtlar', 'Atölyede (mekanik) veya biyolaboratuvarda (biyo-organik) yerel araç üretimi: türün ortamında kara / su üstü / sualtı keşif ve taşıma araçları. Öteki ortam için yaşam desteği araştırması gerekir.', { tech: 90, space: 20 }, [], ['B_LAND_BUILD', 'B_SUBSEA_BUILD'], [{ kind: 'vehicle', text: 'yerel araç tasarımı ve üretimi' }]),
  T('C_FLIGHT', 'C', 'Atmosferik uçuş', 'Atmosferik uçak gövdesi, pervane/kanat (yeterli atmosferde). Yörüngeye çıkmaz.', { space: 200, tech: 150 }, ['C_OPTICS', 'B_MATERIALS', 'C_VEHICLES'], [], [{ kind: 'vehicle', text: 'atmosferik uçak sınıfı' }]),
  T('C_LAUNCH', 'C', 'Basit fırlatma araştırması', 'Gelecek araç paketi (F7): mekanik/organik fırlatma.', { space: 300, tech: 200 }, ['C_FLIGHT', 'B_PROPELLANT'], [], [{ kind: 'future', text: 'fırlatma F7 paketinde' }], 'F7'),
  T('C_ORBIT', 'C', 'Yörünge prensibi', 'Gelecek araç paketi (F7): park yörüngesi, manevra ve yakıt.', { space: 400 }, ['C_LAUNCH', 'C_CELESTIAL'], [], [{ kind: 'future', text: 'yörünge ve transfer F7 paketinde' }], 'F7'),
];
export const TECH: ReadonlyMap<string, TechDef> = new Map(TECHS.map((t) => [t.id, t]));

/** Gate of a building type (absent: buildable without research). */
export const BUILDING_TECH: Partial<Record<BuildingType, string>> = { reactor: 'B_RARE', solar: 'B_SOLAR', geothermal: 'B_GEOTHERMAL', observatory: 'C_OBSERVATION' };
/** Catalogue check: unknown ids, cycles and unreachable entries (used by tests and at start-up in dev). */
export function validateCatalog(techs: readonly TechDef[] = TECHS): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const t of techs) {
    if (ids.has(t.id)) errs.push(`${t.id}: duplicate id`);
    ids.add(t.id);
    if (!/^[ABC]_[A-Z0-9_]+$/.test(t.id) || t.id[0] !== t.tree) errs.push(`${t.id}: id must start with its tree letter`);
    if (!Object.values(t.cost).some((v) => (v ?? 0) > 0)) errs.push(`${t.id}: no cost`);
    if (!t.effects.length) errs.push(`${t.id}: no effect`);
    if (!t.future && t.effects.some((e) => e.kind === 'future')) errs.push(`${t.id}: future effect on a researchable technology`);
  }
  for (const t of techs) for (const r of [...t.req, ...t.anyOf]) if (!ids.has(r)) errs.push(`${t.id}: unknown prerequisite ${r}`);
  // Reachability from nothing (detects cycles too): AND needs all, OR one.
  const reach = new Set<string>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const t of techs) {
      if (reach.has(t.id)) continue;
      if (t.req.every((r) => reach.has(r)) && (!t.anyOf.length || t.anyOf.some((r) => reach.has(r)))) {
        reach.add(t.id);
        changed = true;
      }
    }
  }
  for (const t of techs) if (!reach.has(t.id)) errs.push(`${t.id}: unreachable (cycle or missing prerequisite)`);
  return errs;
}

// ------------------------------------------------------------------ rules

export const RESEARCH_PARALLEL = 3;
export const RESEARCH_QUEUE_MAX = 8;
/** Points per hour of one fully staffed and powered laboratory / observatory (F5.1-05: 6 -> 8). */
export const LAB_RATE = 8;
/** Open research of every colony (people asking questions): points per pool on an open hour. */
export const OPEN_RATE = 1;
export const OPEN_RATE_MIN_POP = 100;
/**
 * F5.1-05 soft capacity of open research (DEC-0041): basic knowledge comes
 * from everyday life, deeper knowledge needs laboratories. Open research pays
 * every hour while fewer than OPEN_SOFT_STEP technologies were researched
 * (starting grants excluded), then every 2nd hour, every 3rd hour, ... It never
 * stops, so the starter path (laboratory, observation, observatory) is never
 * locked; laboratories and site rewards are not limited.
 */
export const OPEN_SOFT_STEP = 3;
/** One-time rewards (tonnes-independent; F5.1-05: 8/40 -> 12/60). */
export const SAMPLE_REWARD = 12;
export const ANOMALY_REWARD = 60;
export const LAB_POOL: Partial<Record<BuildingType, SciencePool>> = { biolab: 'bio', techlab: 'tech', observatory: 'space' };
export const LAB_TYPES: readonly BuildingType[] = ['biolab', 'techlab', 'observatory'];

export const zeroPoints = (): SciencePoints => ({ bio: 0, tech: 0, space: 0 });
/** Which science building a priority profile builds first (then the others). */
export const LAB_ORDER: Record<ResearchFocus, readonly BuildingType[]> = { planet: ['techlab', 'biolab', 'observatory'], space: ['observatory', 'techlab', 'biolab'], life: ['biolab', 'techlab', 'observatory'] };

/** Permille multiplier of a rule for a state (1000 without research). */
export function techRate(st: Pick<PoliticalState, 'research'>, target: RateTarget): number {
  if (!st.research) return 1000;
  const done = st.research.done;
  let hit = rateCache.get(done);
  if (!hit || hit.n !== done.length || hit.last !== done[done.length - 1]) rateCache.set(done, (hit = { n: done.length, last: done[done.length - 1], v: new Map() }));
  let v = hit.v.get(target);
  if (v === undefined) {
    v = 1000;
    for (const id of done) for (const e of TECH.get(id)?.effects ?? []) if (e.kind === 'rate' && e.target === target) v += e.permille;
    hit.v.set(target, v);
  }
  return v;
}
/** Derived from the list of known technologies, which only ever grows (or is replaced as a whole). */
const rateCache = new WeakMap<readonly string[], { n: number; last: string | undefined; v: Map<RateTarget, number> }>();
export function hasEffect(st: Pick<PoliticalState, 'research'>, pred: (e: TechEffect) => boolean): boolean {
  if (!st.research) return true;
  return st.research.done.some((id) => TECH.get(id)?.effects.some(pred));
}
/** Why a building type is locked for the state (null = allowed). */
export function buildingLock(st: Pick<PoliticalState, 'research'>, b: BuildingType): string | null {
  const t = BUILDING_TECH[b];
  return t && !hasTech(st, t) ? `araştırma gerekli: ${TECH.get(t)!.name}` : null;
}
export const canSeparate = (st: Pick<PoliticalState, 'research'>) => hasTech(st, 'B_SEPARATION');
export const canMineRare = (st: Pick<PoliticalState, 'research'>) => hasTech(st, 'B_RARE');
export const canExcavate = (st: Pick<PoliticalState, 'research'>) => hasTech(st, 'B_UNDERGROUND');
export const canCrossBuild = (st: Pick<PoliticalState, 'research'>, medium: 'land' | 'liquid') => hasTech(st, medium === 'land' ? 'A_LAND_LIFE' : 'A_AQUA_LIFE');
/** Extra sight sectors of a unit in that medium. */
export const sightBonus = (st: Pick<PoliticalState, 'research'>, medium: 'land' | 'liquid') => (st.research && hasTech(st, medium === 'land' ? 'C_OPTICS' : 'C_SONAR') ? 1 : 0);

export type TechStatus = 'done' | 'active' | 'paused' | 'queued' | 'available' | 'locked' | 'future';
export function techStatus(rs: ResearchState, t: TechDef): TechStatus {
  if (rs.done.includes(t.id)) return 'done';
  const p = rs.projects.find((x) => x.tech === t.id);
  if (p) return p.paused ? 'paused' : 'active';
  if (rs.queue.includes(t.id)) return 'queued';
  if (t.future) return 'future';
  return prereqsMet(rs.done, t) ? 'available' : 'locked';
}
export function prereqsMet(done: readonly string[], t: TechDef): boolean {
  return t.req.every((r) => done.includes(r)) && (!t.anyOf.length || t.anyOf.some((r) => done.includes(r)));
}
/** Missing prerequisites, player-facing. */
export function missingText(done: readonly string[], t: TechDef): string {
  const and = t.req.filter((r) => !done.includes(r)).map((r) => TECH.get(r)!.name);
  const or = t.anyOf.length && !t.anyOf.some((r) => done.includes(r)) ? [`(${t.anyOf.map((r) => TECH.get(r)!.name).join(' veya ')})`] : [];
  return [...and, ...or].join(' + ');
}
export function remaining(t: TechDef, paid: SciencePoints): SciencePoints {
  const out = zeroPoints();
  for (const p of SCIENCE_POOLS) out[p] = Math.max(0, (t.cost[p] ?? 0) - paid[p]);
  return out;
}
export function costText(cost: Partial<SciencePoints>): string {
  return SCIENCE_POOLS.filter((p) => (cost[p] ?? 0) > 0)
    .map((p) => `${cost[p]} ${POOL_LABEL[p]}`)
    .join(' + ');
}

/** Why the state cannot start (or queue) a technology now; null when it can. */
export function startBlock(rs: ResearchState, techId: string, queue: boolean): string | null {
  const t = TECH.get(techId);
  if (!t) return `bilinmeyen teknoloji ${techId}`;
  if (t.future) return `${t.name}: gelecek araç paketi (${t.future}); şimdi araştırılamaz`;
  if (rs.done.includes(t.id)) return `${t.name} zaten biliniyor`;
  if (rs.projects.some((p) => p.tech === t.id)) return `${t.name} zaten araştırılıyor`;
  if (rs.queue.includes(t.id)) return `${t.name} zaten kuyrukta`;
  // A queued entry may depend on projects that are running or queued before it.
  const ahead = queue ? [...rs.done, ...rs.projects.map((p) => p.tech), ...rs.queue] : rs.done;
  if (!prereqsMet(ahead, t)) return `önkoşul eksik: ${missingText(ahead, t)}`;
  if (queue) return rs.queue.length >= RESEARCH_QUEUE_MAX ? `kuyruk dolu (en fazla ${RESEARCH_QUEUE_MAX})` : null;
  return rs.projects.length >= RESEARCH_PARALLEL ? `paralel proje sınırı dolu (${RESEARCH_PARALLEL}); kuyruğa ekleyin` : null;
}

export type ResearchOp = 'start' | 'queue' | 'cancel' | 'pause' | 'resume' | 'focus';
export const RESEARCH_OPS: readonly ResearchOp[] = ['start', 'queue', 'cancel', 'pause', 'resume', 'focus'];
export const FOCI: readonly ResearchFocus[] = ['planet', 'space', 'life'];
export const FOCUS_LABEL: Record<ResearchFocus, string> = { planet: 'Gezegensel gelişim', space: 'Gözlem ve uzaya hazırlık', life: 'Yaşam ve uyum' };

/** Validation of a research command against the state (shape checked by commands.ts). */
export function researchBlock(st: PoliticalState, op: ResearchOp, tech: string | undefined, focus: ResearchFocus | undefined): string | null {
  const rs = st.research;
  if (!rs) return 'bu dünyada araştırma sistemi yok (klasik kip)';
  if (op === 'focus') return focus && FOCI.includes(focus) ? null : 'geçersiz öncelik';
  if (!tech) return 'teknoloji belirtilmedi';
  if (op === 'start' || op === 'queue') return startBlock(rs, tech, op === 'queue');
  const p = rs.projects.find((x) => x.tech === tech);
  if (op === 'cancel') return p || rs.queue.includes(tech) ? null : 'bu teknoloji aktif ya da kuyrukta değil';
  if (!p) return 'bu teknoloji aktif değil';
  if (op === 'pause' && p.paused) return 'proje zaten duraklatıldı';
  if (op === 'resume' && !p.paused) return 'proje zaten ilerliyor';
  return null;
}
export function applyResearch(st: PoliticalState, op: ResearchOp, tech: string | undefined, focus: ResearchFocus | undefined): void {
  const rs = st.research!;
  if (op === 'focus') {
    rs.focus = focus!;
    return;
  }
  if (op === 'start') rs.projects.push({ tech: tech!, paid: zeroPoints(), paused: false });
  else if (op === 'queue') rs.queue.push(tech!);
  else if (op === 'cancel') {
    const i = rs.projects.findIndex((x) => x.tech === tech);
    if (i >= 0) {
      // Full refund of the reserved points (documented cancel policy).
      for (const p of SCIENCE_POOLS) rs.pool[p] += rs.projects[i]!.paid[p];
      rs.projects.splice(i, 1);
    } else rs.queue = rs.queue.filter((x) => x !== tech);
    dropOrphans(rs);
  } else {
    const p = rs.projects.find((x) => x.tech === tech)!;
    p.paused = op === 'pause';
  }
}
/** Queue entries whose prerequisites can no longer arrive are dropped (no dead queue). */
function dropOrphans(rs: ResearchState): void {
  const ahead = [...rs.done, ...rs.projects.map((p) => p.tech)];
  const keep: string[] = [];
  for (const id of rs.queue) {
    if (prereqsMet([...ahead, ...keep], TECH.get(id)!)) keep.push(id);
  }
  rs.queue = keep;
}

// ------------------------------------------------------------------- hour

/**
 * Laboratory output of one colony for this hour: staffed, powered and
 * undamaged labs only. `power(sector, layer, building)` is the grid's permille.
 */
export interface LabInput {
  /** Count, power permille and condition of every lab entity. */
  labs: { building: BuildingType; count: number; power: number; condition: number }[];
  staffing: number;
  population: number;
  /** Tick of the economy hour (open research pays on every openPeriod-th hour). */
  tick: number;
  /** ENDÜSTRİ-2: rate of today's laboratory kit (permille). */
  kit?: number;
}
/** Technologies the state researched itself (done minus starting grants). */
export function researchedCount(rs: Pick<ResearchState, 'done' | 'granted'>): number {
  let n = 0;
  for (const id of rs.done) if (!rs.granted.includes(id)) n++;
  return n;
}
/** Hours between two open research payouts (1 = every hour). */
export function openPeriod(rs: Pick<ResearchState, 'done' | 'granted'> | null | undefined): number {
  return rs ? 1 + Math.floor(researchedCount(rs) / OPEN_SOFT_STEP) : 1;
}
export function labOutput(st: PoliticalState, inp: LabInput): SciencePoints {
  const out = zeroPoints();
  // Fractions are kept as thousandths and floored per pool (deterministic).
  const milli = zeroPoints();
  for (const l of inp.labs) {
    const pool = LAB_POOL[l.building];
    if (!pool) continue;
    milli[pool] += Math.floor((l.count * LAB_RATE * inp.staffing * l.power * l.condition) / 1_000_000);
  }
  for (const p of SCIENCE_POOLS) {
    const rate = Math.floor((techRate(st, `sci_${p}` as RateTarget) * (inp.kit ?? 1000)) / 1000);
    out[p] = Math.floor((milli[p] * rate) / 1_000_000);
    if (inp.population >= OPEN_RATE_MIN_POP && Math.floor(inp.tick / 60) % openPeriod(st.research) === 0) out[p] += OPEN_RATE;
  }
  return out;
}

/** Add produced points and advance projects (one simulation hour of one state). */
export function researchHour(st: PoliticalState, produced: SciencePoints, events: TickEvent[]): void {
  const rs = st.research;
  if (!rs) return;
  for (const p of SCIENCE_POOLS) {
    rs.pool[p] += produced[p];
    rs.produced[p] += produced[p];
  }
  // Each pool is shared evenly between the active projects that still need it (remainder: earliest first).
  for (const p of SCIENCE_POOLS) {
    let left = rs.pool[p];
    for (let guard = 0; guard < 4 && left > 0; guard++) {
      const need = rs.projects.filter((x) => !x.paused && remaining(TECH.get(x.tech)!, x.paid)[p] > 0);
      if (!need.length) break;
      const share = Math.floor(left / need.length);
      let rem = left - share * need.length;
      for (const x of need) {
        const want = remaining(TECH.get(x.tech)!, x.paid)[p];
        const give = Math.min(want, share + (rem > 0 ? 1 : 0));
        if (rem > 0) rem--;
        x.paid[p] += give;
        left -= give;
      }
    }
    rs.pool[p] = left;
  }
  finishProjects(st, events);
}
function finishProjects(st: PoliticalState, events: TickEvent[]): void {
  const rs = st.research!;
  const finished = rs.projects.filter((x) => SCIENCE_POOLS.every((p) => remaining(TECH.get(x.tech)!, x.paid)[p] === 0));
  for (const x of finished) {
    rs.done.push(x.tech);
    events.push({ type: 'researchDone', stateId: st.id, tech: x.tech });
  }
  if (finished.length) {
    rs.done.sort();
    rs.projects = rs.projects.filter((x) => !finished.includes(x));
  }
  // Start queued projects whose prerequisites are met. ENDÜSTRİ-2.1: also with nothing just finished; before, a technology
  // queued while no project ran waited for good.
  while (rs.projects.length < RESEARCH_PARALLEL) {
    const i = rs.queue.findIndex((id) => prereqsMet(rs.done, TECH.get(id)!));
    if (i < 0) break;
    rs.projects.push({ tech: rs.queue[i]!, paid: zeroPoints(), paused: false });
    rs.queue.splice(i, 1);
  }
}

/** Deterministic anomaly sites: about one sector in nine of a rocky body. */
export function isAnomalySite(seed: number, bodyId: Id, sector: number): boolean {
  let h = (seed ^ Math.imul(bodyId + 1, 0x9e3779b1) ^ Math.imul(sector + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) % 9 === 0;
}
/**
 * One-time reward of a finished survey (sample analysis): technical points for
 * the sample, more for an anomaly site (pool by the site's nature). A sector
 * pays once per state; surveying again gives nothing.
 */
export function claimSite(st: PoliticalState, seed: number, body: Body, sector: number, events: TickEvent[]): number {
  const rs = st.research;
  if (!rs) return 0;
  const key = `${body.id}:${sector}`;
  if (rs.claimed.includes(key)) return 0;
  rs.claimed.push(key);
  rs.claimed.sort();
  const sec = body.sectors[sector]!;
  let pool: SciencePool = 'tech';
  let amount = SAMPLE_REWARD;
  if (isAnomalySite(seed, body.id, sector)) {
    amount = ANOMALY_REWARD;
    pool = sec.flora > 0 || sec.fauna > 0 ? 'bio' : sec.elevationM > body.seaLevelM + 3000 ? 'space' : 'tech';
  }
  rs.pool[pool] += amount;
  rs.produced[pool] += amount;
  events.push({ type: 'researchReward', stateId: st.id, bodyId: body.id, sector, pool, amount, anomaly: amount === ANOMALY_REWARD });
  return amount;
}

// --------------------------------------------------------- start / legacy

/**
 * Starting knowledge from the species identity (sandbox asymmetry, DEC-0032):
 * every species knows how to build in its own medium; the energy source of its
 * starter grid; chemotrophs read rocks (geology); strong perception gives
 * basic observation; a non-water solvent knows its own chemistry. Subterranean
 * is a legacy habitat (old saves) and keeps excavation.
 */
export function starterTechs(state: GameState, st: PoliticalState, sunny: boolean): string[] {
  const d = designOf(state, st.id);
  const m = moves(d);
  const out = new Set<string>();
  if (m.land || d.habitat !== 'aquatic') out.add('B_LAND_BUILD');
  if (m.liquid || d.habitat === 'aquatic' || d.habitat === 'amphibious') out.add('B_SUBSEA_BUILD');
  // Native life support (amphibious knows both media).
  if (d.habitat === 'aquatic') out.add('A_AQUA_LIFE');
  else if (d.habitat === 'amphibious') {
    out.add('A_AQUA_LIFE');
    out.add('A_LAND_LIFE');
  } else out.add('A_LAND_LIFE');
  out.add(sunny ? 'B_SOLAR' : 'B_GEOTHERMAL');
  if (d.habitat === 'aquatic') out.add('B_GEOTHERMAL');
  if (d.metabolism === 'chemotroph') out.add('B_GEOLOGY');
  if (d.metabolism === 'phototroph') out.add('B_SOLAR');
  if (d.solvent !== 'water') out.add('A_SOLVENT');
  if (speciesEffects(d).perception >= 1150) out.add('C_OBSERVATION');
  if (d.habitat === 'subterranean') {
    out.add('B_GEOLOGY');
    out.add('B_UNDERGROUND');
  }
  return closePrereqs(out);
}

/** Add the prerequisites of granted entries (a known technology never has an unknown parent); sorted. */
export function closePrereqs(out: Set<string>): string[] {
  for (let changed = true; changed; ) {
    changed = false;
    for (const id of [...out]) {
      const t = TECH.get(id)!;
      for (const r of t.req)
        if (!out.has(r)) {
          out.add(r);
          changed = true;
        }
      if (t.anyOf.length && !t.anyOf.some((r) => out.has(r))) {
        out.add(t.anyOf[0]!);
        changed = true;
      }
    }
  }
  return [...out].sort();
}

export function newResearch(done: string[], focus: ResearchFocus): ResearchState {
  return { pool: zeroPoints(), done: [...done].sort(), granted: [...done].sort(), projects: [], queue: [], claimed: [], focus, produced: zeroPoints() };
}

/** Default AI/suggestion focus from the species (planet builders, observers, life adapters). */
export function defaultFocus(state: GameState, st: PoliticalState): ResearchFocus {
  const d = designOf(state, st.id);
  if (d.metabolism === 'chemotroph' || d.habitat === 'subterranean') return 'planet';
  if (speciesEffects(d).perception >= 1150) return 'space';
  if (d.habitat === 'aquatic' || d.habitat === 'amphibious') return 'life';
  return st.id % 3 === 0 ? 'planet' : st.id % 3 === 1 ? 'life' : 'space';
}

const FOCUS_TREE: Record<ResearchFocus, TechTree[]> = { planet: ['B', 'A', 'C'], space: ['C', 'B', 'A'], life: ['A', 'B', 'C'] };
/**
 * Suggested next technology: available entries ranked by the focus' tree
 * order, then by remaining cost against the current production (fastest
 * first), then catalogue order. `need` adds situational weight (e.g. energy).
 */
export function suggestResearch(rs: ResearchState, focus: ResearchFocus, rate: SciencePoints, need: ReadonlySet<string> = new Set()): TechDef | null {
  let best: { t: TechDef; score: number } | null = null;
  for (const t of TECHS) {
    if (techStatus(rs, t) !== 'available') continue;
    const tree = FOCUS_TREE[focus].indexOf(t.tree);
    let hours = 0;
    for (const p of SCIENCE_POOLS) {
      const c = Math.max(0, (t.cost[p] ?? 0) - rs.pool[p]);
      if (c > 0) hours = Math.max(hours, rate[p] > 0 ? Math.ceil(c / rate[p]) : 10_000);
    }
    // Pools already used by an active project weigh less (three pools progress side by side).
    const main = SCIENCE_POOLS.reduce((m, p) => ((t.cost[p] ?? 0) > (t.cost[m] ?? 0) ? p : m), 'bio' as SciencePool);
    const busy = rs.projects.some((x) => !x.paused && (TECH.get(x.tech)!.cost[main] ?? 0) > 0) ? 250_000 : 0;
    const score = (need.has(t.id) ? 0 : 1 + tree) * 100_000 + busy + hours;
    if (!best || score < best.score) best = { t, score };
  }
  return best?.t ?? null;
}

/** Hours until a project completes at the given production per day (null: never at this rate). */
export function etaHours(rs: ResearchState, techId: string, rate: SciencePoints): number | null {
  const t = TECH.get(techId)!;
  const p = rs.projects.find((x) => x.tech === techId);
  const paid = p?.paid ?? zeroPoints();
  const shares = rs.projects.filter((x) => !x.paused).length || 1;
  let h = 0;
  for (const pool of SCIENCE_POOLS) {
    const left = Math.max(0, (t.cost[pool] ?? 0) - paid[pool] - (p ? 0 : rs.pool[pool]));
    if (!left) continue;
    if (rate[pool] <= 0) return null;
    h = Math.max(h, Math.ceil((left * shares * 24) / rate[pool]));
  }
  return h;
}

export type { ResearchFocus, ResearchState, SciencePoints, SciencePool };
