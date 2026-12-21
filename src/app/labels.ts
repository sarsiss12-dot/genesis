/** Player-facing Turkish labels for raw simulation enums (F5.0-02: no raw ids in cards). */
import type { BodyKind, BuildingType, GameState, Id, Layer, Unit } from '../sim/types';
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
  launchpad: 'gösterim rampası (F7)',
  storage: 'katı stok deposu',
  admin: 'yönetim ve hizmet',
  pump: 'yaşam sıvısı pompası',
  refinery: 'çelik/tel/alaşım rafinajı',
  solar: 'güneş enerjisi',
  geothermal: 'jeotermal/hidrotermal enerji',
  battery: 'enerji depolama',
  pylon: 'şebeke düğümü / katman portu',
  ranch: 'kapalı yetiştirme (besin)',
  tank: 'sıvı/gaz deposu',
  biolab: 'Biyolojik bilim üretimi',
  techlab: 'Teknik bilim üretimi',
  observatory: 'Uzaysal bilim ve gök taraması',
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
