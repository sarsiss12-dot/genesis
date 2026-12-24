/**
 * ARAÇ-TASARIM-3 (DEC-0105): level flight of a craft in the air of a body, from textbook relations and nothing simulated in
 * time. SI inside: weight N, area m², speed m/s, power W.
 *
 *  - lift: the slowest speed that carries the weight is v_s = sqrt(2 W / (rho S CLmax)); a wing flies from 1.25 v_s up;
 *  - drag: D = 1/2 rho v² S CD0 + K W² / (1/2 rho v² S); the power behind it is P = D v / eta;
 *  - hover: P = W^1.5 / sqrt(2 rho A) / FM (momentum theory), and about two thirds of it with the wind of the way.
 *
 * So a thin air, a high g or a load ask for more wing, more disc or more power, and none of it follows the size a part is
 * drawn at. What it costs is energy; the game burns vehicles at its own scale (`BURN_SCALE`), the same for every craft.
 */
import { rhoAt, type Env } from './physics';

export interface AirDrive {
  kind: 'wing' | 'hover';
  /** Wing area or swept disc (m²), best speed (m/s), and how much of the shaft's power moves the craft. */
  area: number;
  ms: number;
  eta: number;
  cd0: number;
  k: number;
  /** Power the drive brings of its own (kW): a jet is an engine too. */
  kw?: number;
}
export interface Craft {
  drive: AirDrive;
  /** Further wing area of extra pieces (m², losses taken off). */
  more: number;
  kw: number;
}
export interface Flight {
  kind: AirDrive['kind'];
  ok: boolean;
  /** Why it cannot leave the ground here (null: it can). */
  why: string | null;
  /** Speed (km/h), height it cruises at and the highest it holds with a full load (km above the reference surface). */
  kmh: number;
  cruiseKm: number;
  ceilKm: number;
  /** kWh per 100 km, power it takes and has (kW), slowest safe speed on the ground (km/h; 0: it hovers). */
  kwh100: number;
  needKw: number;
  haveKw: number;
  slowKmh: number;
  /** kWh to climb to cruise. */
  climbKwh: number;
}
export const CL_MAX = 1.5;
export const STALL_MARGIN = 1.25;
/** Game units of a battery (kWh) per real kWh of flight: vehicles of the game are frugal, aircraft in the same measure. */
export const BURN_SCALE = 0.15;
/** Least height over the ground (km), and the band a flight looks for its best height in. */
export const CLEAR_KM = 0.3;
const TOP_KM = 12;
const STEP_KM = 0.5;

interface Level {
  v: number;
  kw: number;
}
/** Level flight at one density: the fastest speed up to the drive's best that lift and power allow; a word if none. */
function level(c: Craft, weightN: number, rho: number): Level | 'air' | 'lift' | 'power' {
  if (rho <= 0) return 'air';
  const d = c.drive;
  const have = (c.kw + (d.kw ?? 0)) * 1000;
  if (d.kind === 'hover') {
    const hover = (weightN * Math.sqrt(weightN)) / Math.sqrt(2 * rho * d.area) / d.eta;
    if (hover > have) return 'power';
    // Forward: the disc works in fresh air, the body drags (3 m² of it).
    for (let v = d.ms; v > 5; v -= 2) {
      const p = 0.65 * hover + (0.5 * rho * v * v * v * 3) / 0.8;
      if (p <= have) return { v, kw: p / 1000 };
    }
    return 'power';
  }
  const s = d.area + c.more;
  const slow = STALL_MARGIN * Math.sqrt((2 * weightN) / (rho * s * CL_MAX));
  if (slow > d.ms) return 'lift';
  for (let k = 0; k <= 24; k++) {
    const v = d.ms - ((d.ms - slow) * k) / 24;
    const q = 0.5 * rho * v * v * s;
    const p = ((q * d.cd0 + (d.k * weightN * weightN) / q) * v) / d.eta;
    if (p <= have) return { v, kw: p / 1000 };
  }
  return 'power';
}
const WHY = {
  air: () => 'hava yok (vakum): kanat ve rotor taşımaz',
  lift: (c: Craft, w: number, rho: number) => `kaldırma yetmiyor: hava ${rho.toFixed(2).replace('.', ',')} kg/m³, güvenli en düşük hız ${Math.round(STALL_MARGIN * Math.sqrt((2 * w) / (rho * (c.drive.area + c.more) * CL_MAX)) * 3.6)} km/h, itki en çok ${Math.round(c.drive.ms * 3.6)} km/h (daha geniş kanat veya hafif yük gerekir)`,
  power: (c: Craft) => `güç yetmiyor: ${Math.round(c.kw + (c.drive.kw ?? 0))} kW bu ağırlığı bu havada taşıyamıyor (güçlü motor, hafif depo veya geniş kanat/rotor gerekir)`,
};
/** Flight of a craft of a mass (t, everything aboard) in the air of a body. */
export function flightOf(c: Craft, env: Env, massT: number): Flight {
  const w = massT * 1000 * env.g;
  const haveKw = Math.round(c.kw + (c.drive.kw ?? 0));
  const ground = level(c, w, env.rho);
  const none = (why: string): Flight => ({ kind: c.drive.kind, ok: false, why, kmh: 0, cruiseKm: 0, ceilKm: 0, kwh100: 0, needKw: 0, haveKw, slowKmh: 0, climbKwh: 0 });
  if (typeof ground === 'string') return none(WHY[ground](c, w, env.rho));
  // Up through the air while it still carries; the height with the least energy to a kilometre is the one it cruises at.
  let best = { h: 0, l: ground, e: ground.kw / ground.v };
  let ceilKm = 0;
  for (let h = STEP_KM; h <= TOP_KM; h += STEP_KM) {
    const l = level(c, w, rhoAt(env, h));
    if (typeof l === 'string') break;
    ceilKm = h;
    const e = l.kw / l.v;
    if (h <= 6 && (best.h === 0 || e < best.e * 0.995)) best = { h, l, e };
  }
  if (ceilKm < STEP_KM) {
    const thin = rhoAt(env, STEP_KM);
    const up = level(c, w, thin);
    return none(`${STEP_KM} km yükselemiyor: ${typeof up === 'string' ? WHY[up](c, w, thin) : 'hava çok ince'}`);
  }
  return {
    kind: c.drive.kind,
    ok: true,
    why: null,
    kmh: Math.round(best.l.v * 3.6),
    cruiseKm: best.h,
    ceilKm,
    // 100 km take 100000 / v seconds.
    kwh100: (best.l.kw * 100_000) / best.l.v / 3600,
    needKw: Math.round(best.l.kw),
    haveKw,
    slowKmh: c.drive.kind === 'hover' ? 0 : Math.round(STALL_MARGIN * Math.sqrt((2 * w) / (env.rho * (c.drive.area + c.more) * CL_MAX)) * 3.6),
    climbKwh: (w * best.h * 1000) / c.drive.eta / 3.6e6,
  };
}
