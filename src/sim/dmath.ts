/**
 * Deterministic math for the simulation.
 *
 * ECMAScript does not require Math.sin/cos/atan2/pow/cbrt to return identical
 * results on every engine. The simulation therefore uses only IEEE-754
 * correctly rounded operations (+ - * / sqrt floor abs) and the polynomial
 * implementations below, which give bit-identical results everywhere.
 *
 * Angles are expressed in turns (1 turn = 360 degrees = 2*pi radians).
 */

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
const HALF_PI = 1.5707963267948966;
const QUARTER_PI = 0.7853981633974483;
const SQRT3 = 1.7320508075688772;
const TAN_PI_12 = 0.2679491924311227;

/** Wrap an angle in turns to [0, 1). */
export function wrapTurns(t: number): number {
  const w = t - Math.floor(t);
  // Guard against w === 1 caused by rounding of tiny negative inputs.
  return w >= 1 ? 0 : w;
}

/** Shortest signed difference a - b in turns, in [-0.5, 0.5). */
export function turnDiff(a: number, b: number): number {
  return wrapTurns(a - b + 0.5) - 0.5;
}

// Taylor polynomials, valid for |x| <= pi/4 with error below 1e-16.
function sinPoly(x: number): number {
  const x2 = x * x;
  return x * (1 - (x2 / 6) * (1 - (x2 / 20) * (1 - (x2 / 42) * (1 - (x2 / 72) * (1 - (x2 / 110) * (1 - (x2 / 156) * (1 - x2 / 210)))))));
}

function cosPoly(x: number): number {
  const x2 = x * x;
  return 1 - (x2 / 2) * (1 - (x2 / 12) * (1 - (x2 / 30) * (1 - (x2 / 56) * (1 - (x2 / 90) * (1 - (x2 / 132) * (1 - x2 / 182))))));
}

/** sin(a) for a in [0, pi/2]. */
function sinQuarter(a: number): number {
  return a <= QUARTER_PI ? sinPoly(a) : cosPoly(HALF_PI - a);
}

/** Deterministic sine of an angle given in turns. */
export function sinTurns(t: number): number {
  const r = wrapTurns(t) * 4;
  const q = Math.floor(r);
  const a = (r - q) * HALF_PI;
  switch (q) {
    case 0:
      return sinQuarter(a);
    case 1:
      return sinQuarter(HALF_PI - a);
    case 2:
      return -sinQuarter(a);
    default:
      return -sinQuarter(HALF_PI - a);
  }
}

/** Deterministic cosine of an angle given in turns. */
export function cosTurns(t: number): number {
  return sinTurns(t + 0.25);
}

/** atan(u) for 0 <= u <= 1, radians. */
function atanUnit(u: number): number {
  let offset = 0;
  let v = u;
  if (v > TAN_PI_12) {
    // atan(u) = pi/6 + atan((u*sqrt3 - 1) / (u + sqrt3))
    offset = PI / 6;
    v = (v * SQRT3 - 1) / (v + SQRT3);
  }
  // Series for |v| <= tan(pi/12) ~ 0.268; 16 terms gives < 1e-17 truncation.
  const v2 = v * v;
  let sum = 0;
  for (let k = 31; k >= 1; k -= 2) {
    sum = 1 / k - v2 * sum;
  }
  return offset + v * sum;
}

/** Deterministic atan2 returning an angle in turns in [0, 1). atan2(0,0) = 0. */
export function atan2Turns(y: number, x: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax === 0 && ay === 0) return 0;
  let a = ay <= ax ? atanUnit(ay / ax) : HALF_PI - atanUnit(ax / ay);
  if (x < 0) a = PI - a;
  if (y < 0) a = -a;
  return wrapTurns(a / TAU);
}

/** Deterministic cube root for x >= 0 (negative inputs are mirrored). */
export function cbrt(x: number): number {
  if (x === 0) return 0;
  if (x < 0) return -cbrt(-x);
  if (!Number.isFinite(x)) return x;
  // Range-reduce into [1, 8) using exact powers of two.
  let y = x;
  let scale = 1;
  while (y >= 8) {
    y /= 8;
    scale *= 2;
  }
  while (y < 1) {
    y *= 8;
    scale /= 2;
  }
  let g = 1 + (y - 1) / 3.5;
  for (let i = 0; i < 8; i++) {
    g = (2 * g + y / (g * g)) / 3;
  }
  return g * scale;
}
