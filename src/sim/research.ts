/**
 * Research core (F5.0-04, BİLİM-1): a data-driven science catalogue in three main trees, three stored point pools that are
 * never exchanged for each other, teams that work on several projects side by side, a queue, branch priority, one-time site
 * rewards and per-species starting knowledge.
 *
 * The three trees (DEC-0116; `tree`, not the letter an old id begins with, says where a technology belongs):
 *   space   Uzay                      (mostly Uzaysal points)
 *   planet  Gezegen                   (mostly Teknik points)
 *   life    Yaşam ve İleri Bilimler   (mostly Biyolojik points; advanced physics is technical by nature)
 * No eras: the order is the player's choice.
 *
 * Points come only from real operation: staffed and powered laboratories (biolab -> bio, techlab -> tech, observatory ->
 * space) and a small open research trickle of every colony (so a colony without labs is never softlocked), plus one-time
 * sample/anomaly rewards from scout surveys. They are worked into a project by teams: the same laboratories, their people
 * and power bound how much an hour can take in (`capacity`), so knowledge does not appear the moment the points are there.
 *
 * No technology is a bonus (DEC-0117): each opens a real thing (building, equipment, recipe, vehicle part, resource,
 * medium, layer, measurement). The list of what it opens is read from the catalogues that use it (sim/unlocks), never
 * written here. What already stands is not improved by a finished technology; new equipment is ordered (sim/fits).
 *
 * Cancel policy: every invested point returns to the pool (the points were really produced; nothing is created or lost
 * twice). Pausing keeps the investment. Projects progress only on the simulation hour (pause, speed, save/replay give the
 * same result). `ResearchProject.paid` is the one progress account.
 *
 * Technologies flagged `future` are dependency ids for later packages (F7) and cannot be researched yet.
 */
import { hasTech } from './researchState';
import { designOf } from './speciesRules';
import { moves, speciesEffects } from './species';
import type { TickEvent } from './events';
import { SCIENCE_POOLS, type Body, type BuildingType, type FitId, type GameState, type Id, type PoliticalState, type ResearchFocus, type ResearchProject, type ResearchState, type SciencePoints, type SciencePool } from './types';

export { hasTech };

export type TechTree = ResearchFocus;
export const TREES: readonly TechTree[] = ['space', 'planet', 'life'];
export const TREE_LABEL: Record<TechTree, string> = { space: 'Uzay', planet: 'Gezegen', life: 'Yaşam ve İleri Bilimler' };
export const TREE_POOL: Record<TechTree, SciencePool> = { space: 'space', planet: 'tech', life: 'bio' };
/** Branches of the trees (specialisations; regions of the graph). */
export const BRANCHES = {
  sky: { tree: 'space', label: 'Gökbilim' },
  sense: { tree: 'space', label: 'Algılama' },
  flight: { tree: 'space', label: 'Uçuş ve fırlatma' },
  ground: { tree: 'planet', label: 'Yerbilim ve maden' },
  build: { tree: 'planet', label: 'İnşaat ve yerleşim' },
  industry: { tree: 'planet', label: 'Sanayi' },
  energy: { tree: 'planet', label: 'Enerji' },
  move: { tree: 'planet', label: 'Tarım ve ulaşım' },
  ecology: { tree: 'life', label: 'Biyoloji ve çevre' },
  adapt: { tree: 'life', label: 'Uyum ve yaşam desteği' },
  physics: { tree: 'life', label: 'İleri fizik ve kimya' },
} as const satisfies Record<string, { tree: TechTree; label: string }>;
export type Branch = keyof typeof BRANCHES;
export const POOL_LABEL: Record<SciencePool, string> = { bio: 'Biyolojik', tech: 'Teknik', space: 'Uzaysal' };
export const POOL_GLYPH: Record<SciencePool, string> = { bio: 'B', tech: 'T', space: 'U' };

export interface TechDef {
  id: string;
  tree: TechTree;
  branch: Branch;
  name: string;
  info: string;
  cost: Partial<SciencePoints>;
  /** Every id here must be done (AND). */
  req: string[];
  /** At least one of these must be done when non-empty (OR). */
  anyOf: string[];
  /** Dependency id for a later package: listed, never researchable here. */
  future?: 'F7';
  /** BİLİM-2: real equipment the work needs: goes on only while observatories on that many tiles carry it (sim/fits `rigShort`). */
  rig?: { fit: FitId; tiles: number };
  /** Why less than 60 % of the price is the tree's own science (needed when it is). */
  mixed?: string;
}

const T = (id: string, branch: Branch, name: string, info: string, cost: Partial<SciencePoints>, req: string[] = [], anyOf: string[] = [], more: Pick<TechDef, 'future' | 'mixed' | 'rig'> = {}): TechDef => ({ id, tree: BRANCHES[branch].tree, branch, name, info, cost, req, anyOf, ...more });

/** The catalogue (stable ids; order = display order inside a tree). */
export const TECHS: readonly TechDef[] = [
  // Uzay
  T('C_OBSERVATION', 'sky', 'Gözlem', 'Gökyüzünü düzenli izlemenin yöntemi. Gözlemevi kurulabilir: Uzaysal bilim ve gök taraması.', { space: 30 }),
  T('C_CELESTIAL', 'sky', 'Göksel ölçüm ve takip', 'Cisimlerin hızı ve yolu ölçülür: gözlemevleri yörüngeleri belirleyebilir. Geniş alan kamerası kurulabilir.', { space: 200, tech: 50 }, ['C_OBSERVATION']),
  T('C_ASTRONOMY', 'sky', 'Uzay bilimi', 'Işığın bileşimi okunur: gözlemevine tayfölçer kurulabilir; yörüngesi bilinen cisimler uzaktan tanınır.', { space: 320, tech: 80 }, ['C_CELESTIAL']),
  T('C_INFRARED', 'sky', 'Kızılötesi gökbilim', 'Soğuk cisimlerin ısısı görülür: gözlemevine kızılötesi algılayıcı kurulabilir. Karanlık asteroitler böyle bulunur.', { space: 420, tech: 160 }, ['C_ASTRONOMY', 'B_MATERIALS'], [], { rig: { fit: 'telescope', tiles: 1 } }),
  T('C_RADIO', 'sky', 'Radyo ve radar gözlemi', 'Cisimler yankıyla ölçülür: gözlemevine radar çanağı kurulabilir. Gündüz ve kapalı havada da çalışır.', { space: 360, tech: 180 }, ['C_CELESTIAL', 'C_INSTRUMENTS'], [], { rig: { fit: 'gauges', tiles: 1 } }),
  T('C_ARRAY', 'sky', 'Girişimölçer dizisi', 'Birbirinden uzak gözlemevleri tek ayna gibi çalışır: en küçük cisimler bile seçilir ve uzaktan tanınır.', { space: 700, tech: 300 }, ['C_ASTRONOMY'], ['C_INFRARED', 'C_RADIO'], { rig: { fit: 'telescope', tiles: 2 } }),
  T('C_INSTRUMENTS', 'sky', 'Bilimsel aletler', 'Ayarlı aletler: derin tarama 1.200 m altındaki sinyalleri ayırt edebilir (karo yeniden taranır); laboratuvarlara hassas ölçüm takımı kurulabilir.', { space: 130, tech: 60 }, ['C_OBSERVATION', 'B_GEOLOGY']),
  T('C_OPTICS', 'sense', 'Optik algılama', 'Mercek ve ayna: araçlara optik algılayıcı takılır; donatım tezgâhı karadaki ekiplere optik takım verir.', { space: 80, tech: 20 }, ['C_OBSERVATION']),
  T('C_SONAR', 'sense', 'Akustik algılama (sonar)', 'Sesle görme: araçlara sonar takılır; donatım tezgâhı sıvıdaki ekiplere dinleme takımı verir.', { space: 60, bio: 30 }, [], ['C_OBSERVATION', 'A_ECOLOGY']),
  T('C_FLIGHT', 'flight', 'Atmosferik uçuş', 'Uçak sınıfı: gövde, kanat ve pervane ya da canlı süzülen gövde (yeterli atmosferde). Yörüngeye çıkmaz.', { space: 420, tech: 250 }, ['C_OPTICS', 'C_VEHICLES'], ['B_MATERIALS', 'A_BIOMASS']),
  T('C_LAUNCH', 'flight', 'Basit fırlatma araştırması', 'Kara ve yüzer rampalarda mürettebatsız sonda montajı ve park yörüngesine otomatik kalkış.', { space: 300, tech: 200 }, ['C_VEHICLES', 'C_OPTICS', 'B_PROPELLANT']),
  T('C_ORBIT', 'flight', 'Yörünge prensibi', 'Sondanın yakıt ve güvenlik sınırlarıyla yerel irtifa değişimi, daireselleştirme ve manevra düğümü.', { space: 400, tech: 100 }, ['C_LAUNCH', 'C_CELESTIAL']),
  T('C_ASTEROID', 'flight', 'Asteroit madenciliği', 'Küçük gövdelere tutunma kıskacı, zemin tarayıcı ve asteroit matkabı üretilebilir: insansız araç yörüngesi ölçülmüş bir asteroide iner, cevher çıkarır ve yükü kendi deponuza getirir.', { space: 340, tech: 220 }, ['C_ORBIT', 'B_EXTRACTION']),
  T('C_CAPSULE', 'flight', 'Basınçlı fırlatma', 'Atölyeye kapsül rampası kurulabilir: gaz basıncı küçük ve darbeye dayanıklı insansız kapsülü fırlatır; yörüngeyi kapsülün motoru tamamlar.', { space: 240, tech: 140 }, ['C_LAUNCH', 'B_ALLOYS']),
  T('C_DRIVER', 'flight', 'Elektromanyetik fırlatma', 'Rampaya elektromanyetik fırlatıcı kurulabilir: uzun ray ve enerji bankası, yükü iticiden önce elektrikle hızlandırır.', { space: 620, tech: 380 }, ['C_LAUNCH', 'B_MATERIALS', 'B_STORAGE']),
  // Gezegen
  T('B_GEOLOGY', 'ground', 'Temel jeoloji', 'Kayacı okuma ve numune alma yöntemi: numune tezgâhı kurulabilir, araçlara numune sondası takılır.', { tech: 40 }),
  T('B_GEO_SURVEY', 'ground', 'İleri jeoloji (ölçüm)', 'Analiz edilen yataklar tahmin yerine ölçülmüş kesin değerle bilinir.', { tech: 110, space: 30 }, ['B_GEOLOGY']),
  T('B_EXTRACTION', 'ground', 'Kaya kesme ve emiş', 'Derin sondaj başlığı ve basınçlı emiş kolu üretilebilir; madene ve toplayıcıya ayrı ayrı takılır.', { tech: 100 }, ['B_GEOLOGY']),
  T('B_UNDERGROUND', 'ground', 'Yeraltı mühendisliği', 'Yeraltı kazı yuvası açma emri verilebilir; Sualtı inşaatı ile deniz tabanının altında da (sucul tür veya Sucul yaşam desteği).', { tech: 200 }, ['B_GEOLOGY'], ['B_LAND_BUILD', 'B_SUBSEA_BUILD']),
  T('B_DEEP_SURVEY', 'ground', 'Katmanlı sondaj', 'Keşif ekibi veya numune sondalı araç bir karonun yeraltını ayrı bir derin taramayla analiz edebilir.', { tech: 280, space: 70 }, ['B_GEO_SURVEY', 'B_UNDERGROUND']),
  T('B_RARE', 'ground', 'Nadir element çıkarımı', 'İridyum, platin, tungsten, altın, lityum, uranyum ve nadir toprak cevheri madenle çıkarılabilir; nükleer yakıt ve reaktör açılır.', { tech: 400, space: 120 }, ['B_REFINING', 'B_GEO_SURVEY']),
  T('B_LAND_BUILD', 'build', 'Kara inşaatı', 'Kara iş makineleri parkı kurulabilir; parkın makineleri karadaki şantiyelere gider.', { tech: 60 }),
  T('B_SUBSEA_BUILD', 'build', 'Sualtı inşaatı', 'Dalgıç iş makineleri parkı kurulabilir; parkın makineleri sıvı tabanındaki şantiyelere gider.', { tech: 60 }),
  T('B_LOGISTICS', 'build', 'Depo ve stok düzeni', 'Depoya yüksek raf sistemi, sektöre iki yuvalı kompleks gövdesi kurulabilir.', { tech: 80, bio: 20 }),
  T('B_REFINING', 'industry', 'Fırın ve takım tezgâhı', 'Refrakter ve seramik/cam üretilebilir. Rafineriye ark fırını, atölyeye takım tezgâhı hattı kurulabilir.', { tech: 95, bio: 25 }, ['B_GEOLOGY'], ['B_EXTRACTION', 'A_SOLVENT']),
  T('B_ALLOYS', 'industry', 'Hafif alaşımlar', 'Rafineride hafif alaşım ve yüksek dayanımlı alaşım üretilebilir.', { tech: 130 }, ['B_REFINING']),
  T('B_SEPARATION', 'industry', 'Yan ürün ayrıştırma', 'Rafineriye ayırma modülü kurulabilir: modüllü rafineri, madenlerin çıkardığı cevherden ölçülmüş yan bileşenleri de ayırır (rafineri işinden pay alır). Ayrılmayan bileşen artık yığınında kalır ve sonradan geri kazanılır.', { tech: 140, bio: 40 }, ['B_RARE']),
  T('B_PROPELLANT', 'industry', 'Yerel yakıt hazırlama', 'Rafineride sentetik yakıt (3 karbon → 1 t; karbon kıtsa pahalı metan, amonyak veya su yolu) ve sentetik yakıt motoru. Sonda montajı bu yakıtı paketleyerek itici olarak kullanır.', { tech: 360, bio: 120 }, ['B_REFINING', 'A_SOLVENT']),
  T('B_SOLAR', 'energy', 'Güneş toplayıcıları', 'Güneş toplayıcısı kurulabilir.', { tech: 50 }),
  T('B_GEOTHERMAL', 'energy', 'Jeotermal ve hidrotermal enerji', 'Jeotermal santral / hidrotermal baca kurulabilir.', { tech: 60 }),
  T('B_STORAGE', 'energy', 'Enerji depolama', 'Batarya hücresi üretilebilir; bataryaya yoğun hücre rafı kurulabilir.', { tech: 70, bio: 20 }, [], ['B_SOLAR', 'B_GEOTHERMAL']),
  T('B_PHOTOVOLTAIC', 'energy', 'Fotovoltaik panel', 'Güneş toplayıcısına yarı iletken panel kurulabilir.', { tech: 140, space: 40 }, ['B_SOLAR']),
  T('A_HUSBANDRY', 'move', 'Kapalı yetiştirme', 'Çiftlik ve yetiştirme birimine kapalı sera (sıvıda kafes ve yosun rafı) kurulabilir.', { tech: 50, bio: 30 }),
  T('C_VEHICLES', 'move', 'Yerel taşıtlar', 'Atölyede (mekanik) veya biyolaboratuvarda (biyo-organik) yerel araç üretimi: türün ortamında kara / su üstü / sualtı keşif ve taşıma araçları. Öteki ortam için yaşam desteği araştırması gerekir.', { tech: 85, space: 25 }, [], ['B_LAND_BUILD', 'B_SUBSEA_BUILD']),
  // Yaşam ve İleri Bilimler
  T('A_ECOLOGY', 'ecology', 'Ekoloji analizi', 'Yerli yaşamın döngüleri ölçülür: ekoloji istasyonu kurulabilir.', { bio: 60 }),
  T('A_BIOMASS', 'ecology', 'Biyokütle prensibi', 'Organik kütlenin yönetimi: biyokültür tankı kurulabilir; biyo-organik üretimde endüstriyel biyokütle (besin fazlası + çözücü + karbon) ve organik araç parçaları açılır.', { bio: 160, tech: 40 }, ['A_HUSBANDRY']),
  T('A_EXOBIO', 'ecology', 'Deneysel biyoloji', 'Kontrollü deney yöntemi: biyoloji laboratuvarına kültür odası kurulabilir.', { bio: 300, tech: 90 }, [], ['A_BIOMASS', 'A_SOLVENT']),
  T('A_CATAPULT', 'ecology', 'Biyo-organik fırlatma', 'Biyolaboratuvara tendon mancınığı yetiştirilebilir: biyokütleyle gerilen canlı kas, spor kapsülünü fırlatır.', { bio: 340, space: 160 }, ['C_LAUNCH', 'A_BIOMASS']),
  T('A_LAND_LIFE', 'adapt', 'Kara yaşam desteği', 'Kapalı kara habitatları: kendi ortamı sıvı olan tür, sahip olduğu kara sektörlerinde inşa edebilir.', { bio: 150, tech: 60 }, ['A_ECOLOGY', 'B_LAND_BUILD']),
  T('A_AQUA_LIFE', 'adapt', 'Sucul yaşam desteği', 'Basınçlı sualtı habitatları: kara türü sahip olduğu sıvı sektörlerin tabanında inşa edebilir.', { bio: 150, tech: 60 }, ['A_ECOLOGY', 'B_SUBSEA_BUILD']),
  T('A_SOLVENT', 'physics', 'Çözücü kimyası', 'Yaşam sıvısının saflaştırılması: pompaya zar süzgeç, toplayıcıya soğurucu yatak kurulabilir; sıvıdaki çözünmüş tuzlar toplanabilir.', { bio: 75, tech: 25 }, ['A_ECOLOGY']),
  T('B_MATERIALS', 'physics', 'Malzeme fiziği', 'Yarı iletken, elektronik bileşen ve kompozit üretilebilir; teknik laboratuvara elektron mikroskobu, sektöre üç yuvalı kompleks gövdesi kurulabilir.', { tech: 230, bio: 105 }, [], ['B_REFINING', 'B_PHOTOVOLTAIC'], { mixed: 'İleri fizik doğası gereği teknik ağırlıklıdır' }),
];
export const TECH: ReadonlyMap<string, TechDef> = new Map(TECHS.map((t) => [t.id, t]));

/** Gate of a building type (absent: buildable without research). */
export const BUILDING_TECH: Partial<Record<BuildingType, string>> = { reactor: 'B_RARE', solar: 'B_SOLAR', geothermal: 'B_GEOTHERMAL', observatory: 'C_OBSERVATION', launchpad: 'C_LAUNCH' };
/** Catalogue check: unknown ids, cycles and unreachable entries (used by tests and at start-up in dev). */
export function validateCatalog(techs: readonly TechDef[] = TECHS): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const t of techs) {
    if (ids.has(t.id)) errs.push(`${t.id}: duplicate id`);
    ids.add(t.id);
    if (!/^[ABC]_[A-Z0-9_]+$/.test(t.id)) errs.push(`${t.id}: malformed id`);
    if (BRANCHES[t.branch]?.tree !== t.tree) errs.push(`${t.id}: branch ${t.branch} is not of tree ${t.tree}`);
    if (Object.values(t.cost).some((v) => !Number.isSafeInteger(v) || (v ?? 0) < 0)) errs.push(`${t.id}: malformed cost`);
    const sum = Object.values(t.cost).reduce((a, v) => a + (v ?? 0), 0);
    if (!sum) errs.push(`${t.id}: no cost`);
    // DEC-0116: the tree's own science leads (60 % and more) unless the catalogue says why not.
    else if ((t.cost[TREE_POOL[t.tree]] ?? 0) * 10 < sum * 6 && !t.mixed) errs.push(`${t.id}: own science below 60 %`);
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

/** Projects every state can run side by side; one more for each TEAM_LABS working laboratories, TEAMS_MAX at most. */
export const RESEARCH_PARALLEL = 3;
export const TEAM_LABS = 4;
export const TEAMS_MAX = 6;
export const RESEARCH_QUEUE_MAX = 12;
/**
 * BİLİM-1 (DEC-0118): how much an hour can work into projects. A laboratory works LAB_WORK points in (three times what it
 * finds: it also evaluates stock and what the field brought); without any, people work CIVIL_WORK in. One team takes in
 * TEAM_WORK an hour, more in a larger establishment but ever less for each further laboratory (integer square root).
 */
export const LAB_WORK = 24;
export const CIVIL_WORK = 6;
export const TEAM_WORK = 12;
export const TEAM_WORK_MAX = 60;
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

/** Why a building type is locked for the state (null = allowed). */
export function buildingLock(st: Pick<PoliticalState, 'research'>, b: BuildingType): string | null {
  const t = BUILDING_TECH[b];
  return t && !hasTech(st, t) ? `araştırma gerekli: ${TECH.get(t)!.name}` : null;
}
export const canSeparate = (st: Pick<PoliticalState, 'research'>) => hasTech(st, 'B_SEPARATION');
export const canMineRare = (st: Pick<PoliticalState, 'research'>) => hasTech(st, 'B_RARE');
export const canExcavate = (st: Pick<PoliticalState, 'research'>) => hasTech(st, 'B_UNDERGROUND');
export const canCrossBuild = (st: Pick<PoliticalState, 'research'>, medium: 'land' | 'liquid') => hasTech(st, medium === 'land' ? 'A_LAND_LIFE' : 'A_AQUA_LIFE');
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
/** What a running project costs: today's price, or the one it was begun at in an older save. */
export const priceOf = (x: Pick<ResearchProject, 'tech' | 'cost'>): Partial<SciencePoints> => x.cost ?? TECH.get(x.tech)!.cost;
/** What a running project still needs. */
export function leftOf(x: ResearchProject): SciencePoints {
  const out = zeroPoints();
  const c = priceOf(x);
  for (const p of SCIENCE_POOLS) out[p] = Math.max(0, (c[p] ?? 0) - x.paid[p]);
  return out;
}
export const teamsOf = (rs: Pick<ResearchState, 'slots'>): number => rs.slots ?? RESEARCH_PARALLEL;
export function costText(cost: Partial<SciencePoints>): string {
  return SCIENCE_POOLS.filter((p) => (cost[p] ?? 0) > 0)
    .map((p) => `${cost[p]} ${POOL_LABEL[p]}`)
    .join(' + ');
}

/** Why the state cannot start (or queue) a technology now; null when it can. */
export function startBlock(rs: ResearchState, techId: string, queue: boolean): string | null {
  const t = TECH.get(techId);
  if (!t) return `bilinmeyen teknoloji ${techId}`;
  if (t.future) return `${t.name}: planlanan paket (${t.future}); şimdi araştırılamaz`;
  if (rs.done.includes(t.id)) return `${t.name} zaten biliniyor`;
  if (rs.projects.some((p) => p.tech === t.id)) return `${t.name} zaten araştırılıyor`;
  if (rs.queue.includes(t.id)) return `${t.name} zaten kuyrukta`;
  // A queued entry may depend on projects that are running or queued before it.
  const ahead = queue ? [...rs.done, ...rs.projects.map((p) => p.tech), ...rs.queue] : rs.done;
  if (!prereqsMet(ahead, t)) return `önkoşul eksik: ${missingText(ahead, t)}`;
  if (queue) return rs.queue.length >= RESEARCH_QUEUE_MAX ? `kuyruk dolu (en fazla ${RESEARCH_QUEUE_MAX})` : null;
  return rs.projects.length >= teamsOf(rs) ? `bütün ekipler dolu (${teamsOf(rs)}); kuyruğa ekleyin` : null;
}

/**
 * The way to a technology from what is known, running and queued: its missing prerequisites in an order that works, itself
 * last. Of alternatives the one with the least points still to pay. null: a prerequisite belongs to a later package.
 */
export function chainFor(rs: Pick<ResearchState, 'done' | 'projects' | 'queue'>, techId: string): string[] | null {
  const have = new Set([...rs.done, ...rs.projects.map((p) => p.tech), ...rs.queue]);
  const way = (id: string, have: ReadonlySet<string>, open: readonly string[]): string[] | null => {
    if (have.has(id)) return [];
    const t = TECH.get(id);
    if (!t || t.future || open.includes(id)) return null;
    const out: string[] = [];
    const sub = (r: string): string[] | null => way(r, new Set([...have, ...out]), [...open, id]);
    for (const r of t.req) {
      const w = sub(r);
      if (!w) return null;
      out.push(...w);
    }
    if (t.anyOf.length && !t.anyOf.some((r) => have.has(r) || out.includes(r))) {
      const price = (l: string[]) => l.reduce((a, x) => a + SCIENCE_POOLS.reduce((b, p) => b + (TECH.get(x)!.cost[p] ?? 0), 0), 0);
      const ways = t.anyOf.map(sub).filter((w): w is string[] => !!w);
      if (!ways.length) return null;
      out.push(...ways.reduce((a, w) => (price(w) < price(a) ? w : a)));
    }
    return [...out, id];
  };
  return way(techId, have, []);
}

/** 'chain': queue a technology with everything it still needs; 'up': to the front of the queue; 'prio': precedence for a tree (none: even). */
export type ResearchOp = 'start' | 'queue' | 'cancel' | 'pause' | 'resume' | 'focus' | 'lock' | 'unlock' | 'prio' | 'up' | 'chain';
export const RESEARCH_OPS: readonly ResearchOp[] = ['start', 'queue', 'cancel', 'pause', 'resume', 'focus', 'lock', 'unlock', 'prio', 'up', 'chain'];
export const FOCI: readonly ResearchFocus[] = ['planet', 'space', 'life'];
export const FOCUS_LABEL: Record<ResearchFocus, string> = { planet: 'Gezegensel gelişim', space: 'Gözlem ve uzaya hazırlık', life: 'Yaşam ve uyum' };

/** Validation of a research command against the state (shape checked by commands.ts). */
export function researchBlock(st: PoliticalState, op: ResearchOp, tech: string | undefined, focus: ResearchFocus | undefined): string | null {
  const rs = st.research;
  if (!rs) return 'bu dünyada araştırma sistemi yok (klasik kip)';
  if (op === 'focus') return focus && FOCI.includes(focus) ? null : 'geçersiz öncelik';
  if (op === 'prio') return focus === undefined || FOCI.includes(focus) ? null : 'geçersiz öncelik';
  if (!tech) return 'teknoloji belirtilmedi';
  if (op === 'chain') {
    if (!TECH.has(tech)) return `bilinmeyen teknoloji ${tech}`;
    const way = chainFor(rs, tech);
    if (!way) return `${TECH.get(tech)!.name}: planlanan pakete bağlı; şimdi araştırılamaz`;
    if (!way.length) return `${TECH.get(tech)!.name} zaten biliniyor, araştırılıyor veya kuyrukta`;
    return rs.queue.length + way.length > RESEARCH_QUEUE_MAX ? `kuyrukta ${way.length} yer gerekir (en fazla ${RESEARCH_QUEUE_MAX})` : null;
  }
  if (op === 'up') return rs.queue.indexOf(tech) > 0 ? null : 'bu teknoloji kuyrukta değil ya da zaten başta';
  if (op === 'start' || op === 'queue') return startBlock(rs, tech, op === 'queue');
  const p = rs.projects.find((x) => x.tech === tech);
  if (op === 'cancel') return p || rs.queue.includes(tech) ? null : 'bu teknoloji aktif ya da kuyrukta değil';
  if (!p) return 'bu teknoloji aktif değil';
  if (op === 'pause' && p.paused) return 'proje zaten duraklatıldı';
  if (op === 'resume' && !p.paused) return 'proje zaten ilerliyor';
  if (op === 'lock' && p.lock) return 'ekip zaten bu projeye kilitli';
  if (op === 'unlock' && !p.lock) return 'projede ekip kilidi yok';
  return null;
}
export function applyResearch(st: PoliticalState, op: ResearchOp, tech: string | undefined, focus: ResearchFocus | undefined): void {
  const rs = st.research!;
  if (op === 'focus') {
    rs.focus = focus!;
    return;
  }
  if (op === 'prio') {
    if (focus) rs.prio = focus;
    else delete rs.prio;
    return;
  }
  if (op === 'chain') {
    rs.queue.push(...chainFor(rs, tech!)!);
    return;
  }
  if (op === 'up') {
    rs.queue = orderQueue(rs, [tech!, ...rs.queue.filter((x) => x !== tech)]);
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
    if (op === 'lock') p.lock = true;
    else if (op === 'unlock') delete p.lock;
    else p.paused = op === 'pause';
  }
}
/** The queue in the wished order, an entry never ahead of one it depends on. */
function orderQueue(rs: ResearchState, wish: string[]): string[] {
  const out: string[] = [];
  const ahead = [...rs.done, ...rs.projects.map((p) => p.tech)];
  for (let left = wish; left.length; ) {
    const i = left.findIndex((id) => prereqsMet([...ahead, ...out], TECH.get(id)!));
    out.push(left[Math.max(0, i)]!);
    left = left.filter((_, k) => k !== Math.max(0, i));
  }
  return out;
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
  labs: {
    building: BuildingType;
    count: number;
    power: number;
    condition: number;
    /** BİLİM-1: what is built into them (sim/fits): data found, sky watched (permille); share of the crew that is there (sim/rest). */
    sci?: number;
    detect?: number;
    share?: number;
    /** BİLİM-2: observatories: their tile and how many of them carry each instrument. */
    sector?: number;
    tools?: Partial<Record<FitId, number>>;
  }[];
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
/**
 * Staffing (permille) of each laboratory entry. Enough people: all alike. Too few: the laboratories whose points something
 * running or queued still lacks come first (among them the tree with precedence), then the others; inside a class it is
 * even. The people are the same; only who sits where changes.
 */
export function labStaff(st: Pick<PoliticalState, 'research'>, inp: Pick<LabInput, 'labs' | 'staffing'>): number[] {
  const rs = st.research;
  if (!rs || inp.staffing >= 1000) return inp.labs.map(() => inp.staffing);
  const first = rs.prio ? TREE_POOL[rs.prio] : null;
  const rank = {} as Record<SciencePool, number>;
  for (const p of SCIENCE_POOLS) rank[p] = wantsPool(rs, p) ? (p === first ? 0 : 1) : 2;
  const of = (l: { building: BuildingType }): number => rank[LAB_POOL[l.building] ?? 'bio'];
  let people = inp.labs.reduce((a, l) => a + l.count, 0) * inp.staffing;
  const share = [0, 1, 2].map((r) => {
    const n = inp.labs.reduce((a, l) => a + (of(l) === r ? l.count : 0), 0);
    const each = n ? Math.min(1000, Math.floor(people / n)) : 0;
    people -= each * n;
    return each;
  });
  return inp.labs.map((l) => share[of(l)]!);
}
/** Laboratories at work (thousandths): staffed, powered, whole. */
export function labsAtWork(st: Pick<PoliticalState, 'research'>, inp: Pick<LabInput, 'labs' | 'staffing'>): number {
  const staff = labStaff(st, inp);
  return inp.labs.reduce((a, l, i) => a + Math.floor((l.count * staff[i]! * l.power * l.condition * (l.share ?? 1000)) / 1_000_000_000), 0);
}
export function labOutput(st: PoliticalState, inp: LabInput): SciencePoints {
  const out = zeroPoints();
  // Fractions are kept as thousandths and floored per pool (deterministic).
  const milli = zeroPoints();
  const staff = labStaff(st, inp);
  inp.labs.forEach((l, i) => {
    const pool = LAB_POOL[l.building];
    if (!pool) return;
    milli[pool] += Math.floor((Math.floor((l.count * LAB_RATE * staff[i]! * l.power * l.condition) / 1_000_000) * (l.sci ?? 1000) * (l.share ?? 1000)) / 1_000_000);
  });
  for (const p of SCIENCE_POOLS) {
    out[p] = Math.floor((milli[p] * (inp.kit ?? 1000)) / 1_000_000);
    if (inp.population >= OPEN_RATE_MIN_POP && Math.floor(inp.tick / 60) % openPeriod(st.research) === 0) out[p] += OPEN_RATE;
  }
  return out;
}

/** What an hour can take in: points into all projects, points into one, projects side by side. */
export interface Capacity {
  cap: number;
  team: number;
  slots: number;
}
export const NO_LIMIT: Capacity = { cap: Infinity, team: Infinity, slots: RESEARCH_PARALLEL };
/** Capacity of `labs` laboratories at work (thousandths) and of open research. */
export function capacityFor(labs: number, open: boolean): Capacity {
  const n = Math.floor(labs / 1000);
  let root = 1;
  while ((root + 1) * (root + 1) <= n) root++;
  return { cap: Math.floor((labs * LAB_WORK) / 1000) + (open ? CIVIL_WORK : 0), team: Math.min(TEAM_WORK_MAX, TEAM_WORK * root), slots: Math.min(TEAMS_MAX, RESEARCH_PARALLEL + Math.floor(n / TEAM_LABS)) };
}

/** Whether running or queued work (or the stock itself, up to POOL_RESERVE) still wants points of a pool. */
export const POOL_RESERVE = 800;
export function wantsPool(rs: Pick<ResearchState, 'pool' | 'projects' | 'queue'>, p: SciencePool): boolean {
  if (rs.pool[p] < POOL_RESERVE) return true;
  let need = 0;
  for (const x of rs.projects) if (!x.paused) need += leftOf(x)[p];
  for (const q of rs.queue) need += TECH.get(q)!.cost[p] ?? 0;
  return need > rs.pool[p];
}

const NOTHING: ReadonlySet<string> = new Set();
/** Add produced points and advance projects (one simulation hour of one state). `barred`: technologies whose equipment is missing. */
export function researchHour(st: PoliticalState, produced: SciencePoints, events: TickEvent[], c: Capacity = NO_LIMIT, barred: ReadonlySet<string> = NOTHING): void {
  const rs = st.research;
  if (!rs) return;
  for (const p of SCIENCE_POOLS) {
    rs.pool[p] += produced[p];
    rs.produced[p] += produced[p];
  }
  if (Number.isFinite(c.cap)) {
    rs.cap = c.cap;
    rs.team = c.team;
    rs.slots = c.slots;
  }
  // Teams held by the player first, then the preferred tree, then the others; inside a class every team
  // gets one point after the other, of the science it lacks most, so that a price of two sciences brings no second share.
  let cap = c.cap;
  const run = rs.projects.filter((x) => !x.paused && !barred.has(x.tech));
  const rank = (x: ResearchProject): number => (x.lock ? 0 : rs.prio && TECH.get(x.tech)!.tree !== rs.prio ? 2 : 1);
  const team = new Map(run.map((x) => [x, c.team]));
  for (const k of [0, 1, 2]) {
    const list = run.filter((x) => rank(x) === k).map((x) => ({ x, left: leftOf(x) }));
    for (let any = list.length > 0; any && cap > 0; ) {
      any = false;
      for (const { x, left } of list) {
        if (cap <= 0 || !team.get(x)) continue;
        let p: SciencePool | null = null;
        for (const q of SCIENCE_POOLS) if (left[q] && rs.pool[q] && (!p || left[q] > left[p])) p = q;
        if (!p) continue;
        x.paid[p]++;
        left[p]--;
        rs.pool[p]--;
        cap--;
        team.set(x, team.get(x)! - 1);
        any = true;
      }
    }
  }
  finishProjects(st, events, barred);
}
function finishProjects(st: PoliticalState, events: TickEvent[], barred: ReadonlySet<string>): void {
  const rs = st.research!;
  const finished = rs.projects.filter((x) => Object.values(leftOf(x)).every((v) => v === 0));
  for (const x of finished) {
    rs.done.push(x.tech);
    rs.used ??= zeroPoints();
    for (const p of SCIENCE_POOLS) rs.used[p] += x.paid[p];
    events.push({ type: 'researchDone', stateId: st.id, tech: x.tech });
  }
  if (finished.length) {
    rs.done.sort();
    rs.projects = rs.projects.filter((x) => !finished.includes(x));
  }
  // Start queued projects whose prerequisites are met. ENDÜSTRİ-2.1: also with nothing just finished; before, a technology
  // queued while no project ran waited for good.
  while (rs.projects.length < teamsOf(rs)) {
    const i = rs.queue.findIndex((id) => prereqsMet(rs.done, TECH.get(id)!) && !barred.has(id));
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
  return { pool: zeroPoints(), done: [...done].sort(), granted: [...done].sort(), projects: [], queue: [], claimed: [], focus, produced: zeroPoints(), used: zeroPoints() };
}

/** Default AI/suggestion focus from the species (planet builders, observers, life adapters). */
export function defaultFocus(state: GameState, st: PoliticalState): ResearchFocus {
  const d = designOf(state, st.id);
  if (d.metabolism === 'chemotroph' || d.habitat === 'subterranean') return 'planet';
  if (speciesEffects(d).perception >= 1150) return 'space';
  if (d.habitat === 'aquatic' || d.habitat === 'amphibious') return 'life';
  return st.id % 3 === 0 ? 'planet' : st.id % 3 === 1 ? 'life' : 'space';
}

const FOCUS_TREE: Record<ResearchFocus, TechTree[]> = { planet: ['planet', 'life', 'space'], space: ['space', 'planet', 'life'], life: ['life', 'planet', 'space'] };
/**
 * Suggested next technology: available entries ranked by the focus' tree
 * order, then by remaining cost against the current production (fastest
 * first), then catalogue order. `need` adds situational weight (e.g. energy).
 */
export function suggestResearch(rs: ResearchState, focus: ResearchFocus, rate: SciencePoints, need: ReadonlySet<string> = new Set(), idle: ReadonlySet<string> = new Set(), barred: ReadonlySet<string> = NOTHING): TechDef | null {
  let best: { t: TechDef; score: number } | null = null;
  for (const t of TECHS) {
    if (techStatus(rs, t) !== 'available' || barred.has(t.id)) continue;
    const tree = FOCUS_TREE[focus].indexOf(t.tree);
    let hours = 0;
    for (const p of SCIENCE_POOLS) {
      const c = Math.max(0, (t.cost[p] ?? 0) - rs.pool[p]);
      if (c > 0) hours = Math.max(hours, rate[p] > 0 ? Math.ceil(c / rate[p]) : 10_000);
    }
    // Pools already used by an active project weigh less (three pools progress side by side).
    const main = SCIENCE_POOLS.reduce((m, p) => ((t.cost[p] ?? 0) > (t.cost[m] ?? 0) ? p : m), 'bio' as SciencePool);
    const busy = rs.projects.some((x) => !x.paused && (TECH.get(x.tech)!.cost[main] ?? 0) > 0) ? 250_000 : 0;
    // BİLİM-1: what helps nothing here (researchNeeds.idleTechs) waits until nothing else is open.
    // BİLİM-2: a branch that asks for equipment of its own is an investment: it does not take the points of the first flight.
    const score = (need.has(t.id) ? 0 : t.rig ? 7 : 1 + tree) * 100_000 + (idle.has(t.id) && !need.has(t.id) ? 10_000_000 : 0) + busy + hours;
    if (!best || score < best.score) best = { t, score };
  }
  return best?.t ?? null;
}

/** Hours until a project completes at the given production per day (null: never at this rate). */
export function etaHours(rs: ResearchState, techId: string, rate: SciencePoints): number | null {
  const t = TECH.get(techId)!;
  const p = rs.projects.find((x) => x.tech === techId);
  const paid = p?.paid ?? zeroPoints();
  const price = p ? priceOf(p) : t.cost;
  const shares = rs.projects.filter((x) => !x.paused).length || 1;
  let h = 0;
  for (const pool of SCIENCE_POOLS) {
    const left = Math.max(0, (price[pool] ?? 0) - paid[pool] - rs.pool[pool]);
    if (!left) continue;
    if (rate[pool] <= 0) return null;
    h = Math.max(h, Math.ceil((left * shares * 24) / rate[pool]));
  }
  // BİLİM-1: what the teams can take in an hour bounds it too.
  const sum = SCIENCE_POOLS.reduce((a, pool) => a + Math.max(0, (price[pool] ?? 0) - paid[pool]), 0);
  if (rs.cap !== undefined) {
    const per = Math.min(rs.team ?? TEAM_WORK, Math.floor(rs.cap / shares));
    if (sum && per <= 0) return null;
    if (sum) h = Math.max(h, Math.ceil(sum / per));
  }
  return h;
}

export type { ResearchFocus, ResearchState, SciencePoints, SciencePool };
