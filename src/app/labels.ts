/** Player-facing Turkish labels for raw simulation enums (F5.0-02: no raw ids in cards). */
import type { Body, BodyKind, BuildingType, GameState, Id, Layer, Sector, Unit } from '../sim/types';
import { depthText, RESOURCE_SYMBOL, type DepositKnowledge } from '../sim/knowledge';
import { DEEPEST_M, depthBand, SHALLOW_M } from '../sim/geology';
import { veinOf } from '../sim/veins';
import { skyFn } from '../sim/sky';

export const UNIT_STATUS_LABEL: Record<Unit['status'], string> = { idle: 'beklemede', moving: 'hareket halinde', stalled: 'takıldı' };
export const LAYER_LABEL: Record<Layer, string> = { underground: 'yeraltı', ocean: 'sıvı', surface: 'yüzey', upper: 'üst katman', atmosphere: 'atmosfer', orbit: 'yörünge' };
export const BODY_KIND_LABEL: Record<BodyKind, string> = { star: 'yıldız', planet: 'gezegen', moon: 'uydu', asteroid: 'asteroit' };

/** Function of a building type (one line). */
export const BUILDING_FUNCTION: Record<BuildingType, string> = {
  farm: 'besin üretimi',
  housing: 'barınma (nüfus kapasitesi)',
  workshop: 'bileşen üretimi',
  mine: 'maden çıkarımı',
  launchpad: 'sonda montajı ve kalkış',
  storage: 'katı stok deposu',
  admin: 'yönetim ve hizmet',
  pump: 'yaşam sıvısı pompası',
  refinery: 'yapısal alaşım, iletken tel ve öbür işlenmiş malzeme',
  solar: 'güneş enerjisi',
  geothermal: 'jeotermal/hidrotermal enerji',
  battery: 'enerji depolama',
  pylon: 'şebeke düğümü / katman portu',
  ranch: 'kapalı yetiştirme (besin)',
  tank: 'sıvı/gaz deposu',
  biolab: 'Biyolojik bilim üretimi',
  techlab: 'Teknik bilim üretimi',
  observatory: 'Uzaysal bilim ve gök taraması',
  collector: 'çevresel ve yenilenebilir kaynak toplama',
  reactor: 'nükleer enerji',
};

/** K2-4: what a building is for, in one short plain sentence (card and module picker). */
export const BUILDING_WHAT: Record<BuildingType, string> = {
  farm: 'Halkı besler',
  housing: 'Halka barınak ve büyüme yeri',
  workshop: 'Metali bileşene ve araca çevirir',
  mine: 'Yataktan element çıkarır',
  launchpad: 'Sonda rampası; atölye, sanayi işçisi ve şebeke gerekir',
  storage: 'Katı stoku saklar; inşa ekipleri buradan çıkar',
  admin: 'Yönetim hizmeti: refahı artırır',
  pump: 'Yaşam sıvısını çeker',
  refinery: 'Cevheri alaşıma, tele ve öbür malzemeye çevirir',
  solar: 'Gündüz elektrik üretir',
  geothermal: 'Gece gündüz elektrik üretir',
  battery: 'Elektriği saklar, kendisi üretmez',
  pylon: 'Elektriği komşu karolara dağıtır',
  ranch: 'Kapalı yetiştirme: besin üretir',
  tank: 'Sıvı ve gaz saklar',
  biolab: 'Biyolojik bilim üretir',
  techlab: 'Teknik bilim üretir',
  observatory: 'Uzaysal bilim üretir, gökyüzünü tarar',
  collector: 'Çevreden seyrek ham madde toplar; yatak gerekmez',
  reactor: 'Nükleer yakıtla gece gündüz elektrik üretir',
};

/** A unit's state in words: moving/idle/stalled plus exploring or surveying. */
export function unitStateText(u: Pick<Unit, 'status' | 'explore' | 'surveyEnd'>): string {
  if (u.surveyEnd >= 0) return 'numune analizi sürüyor';
  if (u.explore) return u.status === 'stalled' ? 'otomatik keşif: takıldı' : 'otomatik keşif';
  return UNIT_STATUS_LABEL[u.status];
}

/** F5.0-07: a body's player-facing name; undetected bodies stay anonymous (no leak through notes). */
export function bodyLabel(state: GameState, viewer: Id | null, bodyId: Id): string {
  const b = state.bodies.find((x) => x.id === bodyId);
  if (!b) return `#${bodyId}`;
  return skyFn(state, viewer)(b) < 2 ? 'bilinmeyen gövde' : b.name;
}

/** KOMPLEKS-2.1: how deep the read deposits of a tile lie: each by its own vein, else the tile's one layer depth (old worlds). */
export function deepDepth(b: Body, sec: Sector, k: DepositKnowledge): string {
  if (!b.geology) return depthText(k.level, sec.undergroundDepthM);
  if (!k.items.length) return `${(k.below ? SHALLOW_M : DEEPEST_M).toLocaleString('tr-TR')} m derinliğe kadar okundu`;
  return k.items
    .map((it) => {
      const f = veinOf(b, 'underground', it.resource, sec.index)?.form;
      const d = f && (k.level === 'measured' ? f : depthBand(f));
      return d ? `${RESOURCE_SYMBOL[it.resource]} ${d.d0}–${d.d1} m` : '';
    })
    .filter(Boolean)
    .join(', ');
}
