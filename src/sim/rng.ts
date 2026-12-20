/**
 * Seeded deterministic RNG (sfc32). The state is four uint32 values stored in
 * the game state so that save/load and replay continue the same sequence.
 */
import { sha256Words } from './sha256';

export type RngState = [number, number, number, number];

/** Derive an RNG state from an arbitrary seed string. */
export function seedRng(seed: string, stream = 'main'): RngState {
  const w = sha256Words(`${stream}:${seed}`);
  const s: RngState = [w[0]! >>> 0, w[1]! >>> 0, w[2]! >>> 0, w[3]! >>> 0];
  for (let i = 0; i < 12; i++) nextU32(s);
  return s;
}

/** Advance the generator and return a uint32. Mutates `s`. */
export function nextU32(s: RngState): number {
  let a = s[0] >>> 0;
  let b = s[1] >>> 0;
  let c = s[2] >>> 0;
  let d = s[3] >>> 0;
  let t = (a + b) | 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) | 0;
  c = (c << 21) | (c >>> 11);
  d = (d + 1) | 0;
  t = (t + d) | 0;
  c = (c + t) | 0;
  s[0] = a >>> 0;
  s[1] = b >>> 0;
  s[2] = c >>> 0;
  s[3] = d >>> 0;
  return t >>> 0;
}

/** Uniform float in [0, 1). */
export function nextFloat(s: RngState): number {
  return nextU32(s) / 4294967296;
}

/** Uniform float in [lo, hi). */
export function nextRange(s: RngState, lo: number, hi: number): number {
  return lo + (hi - lo) * nextFloat(s);
}

/** Uniform integer in [lo, hi] (inclusive), unbiased via rejection sampling. */
export function nextInt(s: RngState, lo: number, hi: number): number {
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo) throw new Error(`nextInt: bad range ${lo}..${hi}`);
  const n = hi - lo + 1;
  if (n > 4294967296) throw new Error('nextInt: range too large');
  const limit = 4294967296 - (4294967296 % n);
  let x = nextU32(s);
  while (x >= limit) x = nextU32(s);
  return lo + (x % n);
}
