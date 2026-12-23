/**
 * KOMPLEKS-3 K3-2: the persistent visual identity of a species' buildings (DEC-0074).
 *
 * Independent axes, none of which decides another:
 *  - function: module and complex templates (macro.ts),
 *  - craft: `mechanical` or `organic`, the species' production style (the pregame choice, vehicles.ts); simulation,
 *    capacity, jobs and costs know nothing of it,
 *  - base element and architecture family (species.ts, architecture.ts),
 *  - the race mark below: massing, supports, roof motif, skin and solvent read off the anatomy, plus a race seed.
 * The mark is one integer, stored with the building when it is founded (SiteArt), so a colony keeps its builders' look
 * under any later owner, after loading and on another device, and a remote viewer needs no species record to draw it.
 * Presentation only. The same tuple can later dress vehicles, stations or cities.
 */
import { hash32 } from './biosphere';
import { SOLVENTS, type Solvent, type SpeciesDesign } from './species';
import type { ArchCraft, PoliticalState } from './types';

/** Massing of a complex: a tall middle, a fan around a centre, equal segments in a row, or steps rising to one side. */
export const LAYOUTS = ['axial', 'radial', 'chain', 'offset'] as const;
export const RISES = ['low', 'mid', 'tall'] as const;
/** What carries the building: a solid plinth, legs, spreading roots, or a sloped skirt. */
export const SUPPORTS = ['plinth', 'legs', 'roots', 'skirt'] as const;
/** The motif that ends its roofs. */
export const CAPS = ['dome', 'spire', 'crest', 'horns', 'crown', 'sail'] as const;
/** The surface, after the body covering. */
export const SKINS = ['smooth', 'scales', 'shell', 'membrane', 'plates'] as const;

export interface RaceMark {
  layout: (typeof LAYOUTS)[number];
  rise: (typeof RISES)[number];
  support: (typeof SUPPORTS)[number];
  /** Repetition of supports and motifs (2-5), after the limb pairs. */
  prongs: number;
  cap: (typeof CAPS)[number];
  skin: (typeof SKINS)[number];
  solvent: Solvent;
  /** 0-255: keeps two species of one anatomy apart. */
  seed: number;
}

/** Bits per field, lowest first. */
const FIELDS = [['layout', 2], ['rise', 2], ['support', 2], ['prongs', 2], ['cap', 3], ['skin', 3], ['solvent', 2], ['seed', 8]] as const;
export const MARK_MAX = 2 ** FIELDS.reduce((a, [, b]) => a + b, 0) - 1;

const pack = (v: Record<(typeof FIELDS)[number][0], number>): number => {
  let out = 0;
  let at = 0;
  for (const [k, bits] of FIELDS) {
    out += v[k] * 2 ** at;
    at += bits;
  }
  return out;
};
const cache = new Map<number, RaceMark>();
/** The fields of a stored mark (every integer in 0…MARK_MAX reads as something drawable). */
export function readMark(mark: number): RaceMark {
  let m = cache.get(mark);
  if (m) return m;
  const v: Record<string, number> = {};
  let rest = mark;
  for (const [k, bits] of FIELDS) {
    v[k] = rest % 2 ** bits;
    rest = Math.floor(rest / 2 ** bits);
  }
  const of = <T>(list: readonly T[], i: number) => list[i % list.length]!;
  m = { layout: of(LAYOUTS, v.layout!), rise: of(RISES, v.rise!), support: of(SUPPORTS, v.support!), prongs: 2 + v.prongs!, cap: of(CAPS, v.cap!), skin: of(SKINS, v.skin!), solvent: of(SOLVENTS, v.solvent!), seed: v.seed! };
  if (cache.size > 256) cache.clear();
  cache.set(mark, m);
  return m;
}

const textHash = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
};
const marks = new WeakMap<SpeciesDesign, { key: string; mark: number }>();
/**
 * The mark of a species: anatomy first (body plan → massing, limbs → supports, head and jaws → roof motif, covering →
 * skin, habitat → height), then what the anatomy leaves open from a seed over the whole design and its home body.
 */
export function raceMark(d: SpeciesDesign, homeBodyId: number): number {
  const a = d.anatomy;
  const key = `${homeBodyId}|${d.name}|${d.biochem}|${d.solvent}|${d.habitat}|${Object.entries(a).sort(([x], [y]) => (x < y ? -1 : 1)).join()}`;
  const hit = marks.get(d);
  if (hit?.key === key) return hit.mark;
  const seed = hash32(textHash(key), homeBodyId, 47) & 255;
  const low = d.habitat === 'aquatic' || d.habitat === 'subterranean' || a.digger;
  const layout = a.plan === 'radial' ? 1 : a.plan === 'segmented' ? 2 : a.plan === 'bilateralUpright' ? 0 : a.tail === 'long' || a.tail === 'fluke' || seed % 3 === 0 ? 3 : seed % 3 === 1 ? 2 : 0;
  const height = (a.plan === 'bilateralUpright' ? 2 : 1) + (a.wings > 0 ? 1 : 0) + (a.size === 'small' ? 1 : a.size === 'large' ? -1 : 0) - (low ? 1 : 0) + (Math.floor(seed / 4) % 3) - 1;
  const support = a.tentacles > 0 ? 2 : low && a.fins > 0 ? 3 : a.legs >= 4 ? 1 : a.digger ? 0 : a.fins > 0 ? 3 : a.legs > 0 ? (seed % 2 ? 1 : 0) : 2;
  const limbs = Math.max(a.legs, a.tentacles, a.fins, a.arms);
  const prongs = Math.max(0, Math.min(3, (a.plan === 'radial' ? limbs : limbs / 2) - 1 + (seed % 5 === 0 ? 1 : 0)));
  const cap = a.manipulator === 'mandibles' ? 3 : a.wings > 0 ? 5 : a.head === 'crested' ? 2 : a.head === 'elongated' ? 1 : a.plan === 'radial' ? 4 : [0, 1, 0, 3, 2, 4][seed % 6]!;
  const mark = pack({ layout, rise: Math.max(0, Math.min(2, height)), support, prongs: Math.floor(prongs), cap, skin: ['skin', 'scales', 'shell', 'mucus', 'plates'].indexOf(a.covering), solvent: SOLVENTS.indexOf(d.solvent), seed });
  marks.set(d, { key, mark });
  return mark;
}

/** Mechanical or bio-organic building: the species' own production style, whatever its base element is. */
export const craftOf = (st: Pick<PoliticalState, 'vehicles'>): ArchCraft => (st.vehicles?.style === 'biological' ? 'organic' : 'mechanical');
