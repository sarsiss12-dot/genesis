/**
 * ARAÇ-TASARIM-3 (DEC-0104): the physics of a body, read from what the world already stores (radius, kind of ground, climate,
 * air). Nothing is stored anew and nothing is random, so an old world gets the same numbers every time it is opened.
 *
 * Units are in the names: `g` m/s², pressure mbar (hPa), temperature K, molar mass g/mol, density kg/m³, heights km, speeds
 * km/s or m/s as said. Mass comes from the same density model the orbits use (worldgen `bodyGm`): g = GM / R².
 * The air is an ideal gas in rest: density = P M / (R T), and it thins with height as exp(-h / H), H = R T / (M g).
 * This is the surface end of the interface; `gm` and `escapeKms` are there for a later package on orbits (delta-v is not here).
 */
import { airOf, type Gas } from './environs';
import type { Solvent } from './species';
import type { Body } from './types';

/** Gravitational constant (km³ / kg / s²). */
export const G_KM3 = 6.674e-20;
/**
 * GM of a body (km³/s²): the one mass model of the game, 5500 kg/m³ of rock and 1300 kg/m³ of gas (in kg/km³ here). The orbits
 * have used it since F0; surface gravity is the same mass at the radius.
 */
export function bodyGm(body: Pick<Body, 'radiusKm' | 'surfaceKind'>): number {
  const densityKgKm3 = body.surfaceKind === 'gas' ? 1.3e12 : 5.5e12;
  const r = body.radiusKm;
  return G_KM3 * densityKgKm3 * (4 / 3) * 3.141592653589793 * r * r * r;
}

export const GAS_R = 8.314462618;
/** Molar mass (g/mol). */
export const MOLAR: Readonly<Record<Gas, number>> = { nitrogen: 28.014, co2: 44.01, methane: 16.043, ammonia: 17.031, oxygen: 31.998, water: 18.015, formamide: 45.041 };
/** Density of the liquid of the seas near its usual temperature (kg/m³). */
export const LIQUID_RHO: Readonly<Record<Solvent, number>> = { water: 1000, ammonia: 680, methane: 450, formamide: 1130 };

export interface Env {
  /** GM (km³/s²) and escape speed (km/s): for orbits, not used on the ground. */
  gm: number;
  escapeKms: number;
  g: number;
  pMbar: number;
  tempK: number;
  /** Mean molar mass of the air (0: no air), its density at the reference height, and its scale height. */
  molar: number;
  rho: number;
  scaleKm: number;
  /** Density of the seas (null: none). */
  liquidRho: number | null;
}
/** The world the figures of a part are written for: one g, air of one bar, water. */
export const REFERENCE: Env = Object.freeze({ gm: 398600, escapeKms: 11.19, g: 9.81, pMbar: 1000, tempK: 288, molar: 28.96, rho: 1.209, scaleKm: 8.43, liquidRho: 1000 });

/** What is taken as real; a value outside is brought to the edge, never to NaN or Infinity. */
export const LIMITS = { radiusKm: [1, 2_000_000], tempK: [3, 4000], pMbar: [0, 1_000_000], g: [0.0001, 1000] } as const;
const clamp = (v: number, [lo, hi]: readonly [number, number]) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
type Seen = Pick<Body, 'id' | 'radiusKm' | 'surfaceKind' | 'climate' | 'atmosphereKm'>;

/** e to the x for x <= 0, from basic arithmetic only (the same on every machine). */
export function expNeg(x: number): number {
  if (!(x < 0)) return 1;
  if (x < -40) return 0;
  // (1 + y + y²/2 + y³/6)^1024 with y = x / 1024: right to eight digits.
  const y = x / 1024;
  let v = 1 + y + (y * y) / 2 + (y * y * y) / 6;
  for (let k = 0; k < 10; k++) v *= v;
  return v;
}

function read(body: Seen): Env {
  const r = clamp(body.radiusKm, LIMITS.radiusKm);
  const gm = bodyGm({ radiusKm: r, surfaceKind: body.surfaceKind });
  const g = clamp((gm / (r * r)) * 1000, LIMITS.g);
  const c = body.climate;
  const tempK = clamp(c?.tempK ?? 3, LIMITS.tempK);
  const pMbar = c && body.atmosphereKm > 0 ? clamp(c.pressureMbar, LIMITS.pMbar) : 0;
  const gases = Object.entries(pMbar > 0 ? airOf(body) : {}) as [Gas, number][];
  // Shares are of the mass: the mean molar mass is the harmonic one.
  const parts = gases.reduce((a, [k, v]) => a + v / MOLAR[k], 0);
  const molar = parts > 0 ? gases.reduce((a, [, v]) => a + v, 0) / parts : 0;
  const rho = molar ? (pMbar * 100 * molar) / 1000 / (GAS_R * tempK) : 0;
  return Object.freeze({
    gm,
    escapeKms: Math.sqrt((2 * gm) / r),
    g,
    pMbar,
    tempK,
    molar,
    rho,
    scaleKm: molar ? (GAS_R * tempK) / ((molar / 1000) * g) / 1000 : 0,
    liquidRho: c?.liquid ? LIQUID_RHO[c.liquid] : null,
  });
}
const ENV = new WeakMap<object, { env: Env; r: number; t: number; p: number; l: unknown }>();
/** Physics of a body (read once, and again when its climate or size is another). */
export function envOf(body: Seen): Env {
  const c = body.climate;
  const had = ENV.get(body);
  if (had && had.r === body.radiusKm && had.t === c?.tempK && had.p === c?.pressureMbar && had.l === c?.liquid) return had.env;
  const env = read(body);
  ENV.set(body, { env, r: body.radiusKm, t: c?.tempK as number, p: c?.pressureMbar as number, l: c?.liquid });
  return env;
}
/** Density of the air at a height above the reference surface (kg/m³); below it the air is taken as there. */
export const rhoAt = (env: Env, hKm: number): number => (env.rho > 0 ? env.rho * expNeg(-Math.max(0, hKm) / Math.max(0.001, env.scaleKm)) : 0);
/** The same for pressure (mbar): in rest and at one temperature both thin alike. */
export const pressureAt = (env: Env, hKm: number): number => (env.pMbar > 0 ? env.pMbar * expNeg(-Math.max(0, hKm) / Math.max(0.001, env.scaleKm)) : 0);
