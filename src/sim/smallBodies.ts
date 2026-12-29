/**
 * ASTEROİT-1 A (DEC-0140): small bodies near the planets, a natural variety of the same asteroids the belt is made of (no
 * second system: `kind: 'asteroid'`, real mass, orbit, spin, ground and finite reserves). Three families besides the belt:
 *
 *   captured — a small rock that a rocky planet caught: a wide, slightly oval orbit round it beyond its moons, days away for a light craft.
 *   near     — goes round the star beside a rocky planet: some share its year (they stay near it all the time), others drift.
 *   comet    — ice and dust on a long oval orbit: rare, cheap to reach only for a while.
 *
 * None of them is promised: many worlds have none near home, and what is in the ground comes from the same geology as
 * everywhere else. They are drawn from random streams of their own and get the last ids, so every body, deposit and id a
 * seed had before is as it was; a save made before keeps its sky. No asteroids asked for: none of these either.
 */
import { hash32 } from './biosphere';
import { TAU, sinTurns, wrapTurns } from './dmath';
import { sectorCenter } from './coords';
import { deriveClimate } from './environment';
import { pow25 } from './gravity';
import { bodyGm } from './physics';
import { nextFloat, nextInt, nextRange, seedRng, type RngState } from './rng';
import type { GeoProfile } from './ores';
import type { Body, GameState, Resource, SmallFamily } from './types';

const SUN_GM = 1.32712440018e11;
const AU_KM = 1.495978707e8;
/** Ground tiles of a near small body (the belt has 8). */
const TILES = 12;

export const FAMILY_LABEL: Readonly<Record<SmallFamily, string>> = { captured: 'yakalanmış asteroit', near: 'gezegen yakını asteroit', comet: 'kuyruklu yıldız' };
export const familyName = (b: Pick<Body, 'kind' | 'family'>): string => (b.kind !== 'asteroid' ? '' : b.family ? FAMILY_LABEL[b.family] : 'kuşak asteroiti');

/** What a small body is mostly made of. */
export type RockClass = 'rock' | 'metal' | 'carbon' | 'ice';
export const ROCK_LABEL: Readonly<Record<RockClass, string>> = { rock: 'kayalık (silikat)', metal: 'metalce zengin', carbon: 'karbonlu', ice: 'buzlu (uçucu)' };
export function rockClass(t: GeoProfile): RockClass {
  if (t.metal >= t.rock && t.metal >= t.ice && t.metal >= t.ocean) return 'metal';
  if (t.rock >= t.ice && t.rock >= t.ocean) return 'rock';
  return t.ice > 1.35 * t.ocean ? 'ice' : 'carbon';
}
/**
 * ASTEROİT-1.1 (DEC-0146): what a small body never melted into a crust, or the bare core of a broken one, may hold that no planet's ground
 * does: one lode at many times the usual grade. `share` (permille) of the stones of a class have one; which ore and how rich (parts per
 * million) is drawn per stone. Ice bodies have none, and nothing here looks at what home lacks: it is luck, as all geology.
 */
export const CORE_LODES: Readonly<Record<RockClass, { share: number; ores: readonly (readonly [res: Resource, weight: number, low: number, high: number])[] }>> = {
  metal: { share: 700, ores: [['nickel', 55, 90_000, 200_000], ['titanium', 25, 200_000, 340_000], ['tungsten', 20, 30_000, 80_000]] },
  rock: { share: 450, ores: [['titanium', 40, 180_000, 300_000], ['rareEarth', 30, 80_000, 180_000], ['lithium', 30, 40_000, 80_000]] },
  carbon: { share: 450, ores: [['nickel', 40, 50_000, 110_000], ['boron', 35, 280_000, 420_000], ['uranium', 25, 15_000, 35_000]] },
  ice: { share: 0, ores: [] },
};
/** The traits of a near small body: mostly one thing, a little of the others, never everything. */
function traitsFor(cls: RockClass, rng: RngState): GeoProfile {
  const high = () => nextInt(rng, 680, 980);
  const low = () => nextInt(rng, 30, 260);
  const t: GeoProfile = { rock: low(), metal: low(), volcanic: 0, ocean: low(), ice: low() };
  if (cls === 'rock' || cls === 'metal') t[cls] = high();
  // Hydrated rock with carbon and salts; or ice with a little dust.
  else if (cls === 'carbon') [t.ocean, t.ice] = [high(), nextInt(rng, 300, 500)];
  else [t.ice, t.ocean] = [high(), nextInt(rng, 100, 350)];
  return t;
}
const classFor = (family: SmallFamily, q: number): RockClass => (family === 'comet' ? 'ice' : q < 0.42 ? 'rock' : q < 0.65 ? 'metal' : q < 0.92 ? 'carbon' : 'ice');

/** Relief of a body a few kilometres wide: lumps in proportion to its size, no planet's mountains. */
function shapeLump(b: Body, rng: RngState): void {
  const top = 90 * Math.min(30, b.radiusKm);
  const waves = [2, 3, 5].map((k, i) => ({ k, amp: [0.5, 0.35, 0.15][i]! * top, phase: nextFloat(rng) }));
  for (let i = 0; i < TILES; i++) {
    let e = 0;
    for (const w of waves) e += w.amp * sinTurns(w.k * sectorCenter(i, TILES) + w.phase);
    b.sectors.push({ index: i, elevationM: Math.round(e), form: 0, owner: null, population: 0, buildings: {}, damage: 0, surface: {}, underground: {}, undergroundDepthM: 1000, excavatedSlots: 0, undergroundBuildings: {}, flora: 0, fauna: 0, soil: 1000 });
  }
  b.relief = 2;
}

/** Adds the near small bodies of a fresh species world, after everything else; their ground is laid by the caller. */
export function addSmallBodies(world: Pick<GameState, 'config' | 'bodies' | 'nextId'>): Body[] {
  const { config, bodies } = world;
  if (!config.nearAsteroids || config.asteroidCount === 0) return [];
  const rng = seedRng(config.seed, 'near-asteroids');
  const starGm = SUN_GM * Math.min(config.starCount, 2);
  const rocky = bodies.filter((b) => b.kind === 'planet' && b.surfaceKind === 'rocky');
  const out: Body[] = [];
  const period = (a: number, gm: number) => TAU * Math.sqrt((a * a * a) / gm);
  const add = (family: SmallFamily, radiusKm: number, orbit: NonNullable<Body['orbit']>) => {
    const id = world.nextId++;
    // A provisional name: it says nothing of how many there are.
    const h = hash32(id, Math.floor(orbit.radiusKm), 0x4e);
    const letter = (k: number) => 'ABCDEFGHJKLMNPRSTUVYZ'[(h >>> (5 * k)) % 21]!;
    const b: Body = {
      id, kind: 'asteroid', family, name: `${letter(0)}${letter(1)}-${100 + (h % 900)}`, surfaceKind: 'rocky', radiusKm, orbit,
      // Small bodies may turn fast, but none so fast that its ground would fly off (about 2.3 h at this density).
      rotationPeriodS: Math.round(nextRange(rng, 2.6, 16) * 3600), rotation0: nextFloat(rng), spin: nextFloat(rng) < 0.5 ? -1 : 1,
      climate: null, atmosphereKm: 0, airburstRadiusM: 0, seaLevelM: -1e9, sectors: [], craters: [],
    };
    b.traits = traitsFor(classFor(family, nextFloat(rng)), rng);
    shapeLump(b, rng);
    bodies.push(b);
    out.push(b);
  };
  for (const p of rocky) {
    if (nextFloat(rng) >= 0.34) continue;
    // Beyond the last moon and well inside the planet's own reach: nearer in, so small a body could hold no orbit round itself.
    const gm = bodyGm(p);
    const moons = bodies.filter((b) => b.kind === 'moon' && b.orbit!.parentId === p.id).map((b) => b.orbit!.radiusKm);
    const lo = Math.max(26 * p.radiusKm, 1.45 * Math.max(0, ...moons));
    const hi = Math.min(64 * p.radiusKm, 0.42 * p.orbit!.radiusKm * pow25(gm / starGm));
    if (hi <= lo) continue;
    const a = nextRange(rng, lo, hi);
    add('captured', nextInt(rng, 3, 22), { parentId: p.id, radiusKm: a, periodS: period(a, gm), phase0: nextFloat(rng), eccentricity: Math.round(nextRange(rng, 0, 70)) / 1000, apsis: nextFloat(rng) });
  }
  // One or two beside the planets of the inner system.
  const hosts = rocky.filter((p) => p.orbit!.radiusKm > 0.6 * AU_KM && p.orbit!.radiusKm < 2 * AU_KM);
  for (let k = 0; k < 2 && hosts.length; k++) {
    if (nextFloat(rng) >= (k ? 0.25 : 0.55)) continue;
    const o = hosts[nextInt(rng, 0, hosts.length - 1)]!.orbit!;
    const eccentricity = Math.round(nextRange(rng, 30, 110)) / 1000;
    const apsis = nextFloat(rng);
    if (nextFloat(rng) < 0.6) add('near', nextInt(rng, 1, 9), { parentId: null, radiusKm: o.radiusKm, periodS: o.periodS, phase0: wrapTurns(o.phase0 - apsis), eccentricity, apsis });
    else {
      const a = o.radiusKm * nextRange(rng, 0.86, 1.18);
      add('near', nextInt(rng, 1, 9), { parentId: null, radiusKm: a, periodS: period(a, starGm), phase0: nextFloat(rng), eccentricity, apsis });
    }
  }
  if (nextFloat(rng) < 0.18) {
    const a = nextRange(rng, 2.4, 3.4) * AU_KM;
    add('comet', nextInt(rng, 2, 12), { parentId: null, radiusKm: a, periodS: period(a, starGm), phase0: nextFloat(rng), eccentricity: Math.round(nextRange(rng, 620, 740)) / 1000, apsis: nextFloat(rng) });
  }
  for (const b of out) b.climate = deriveClimate(b, bodies);
  return out;
}
/** Whether a body is a comet close enough to the star to show a tail (public: anybody who sees it sees that). */
export const tailOf = (b: Pick<Body, 'family'>, starKm: number): number => (b.family === 'comet' ? Math.max(0, Math.min(1, (2.6 * AU_KM - starKm) / (1.8 * AU_KM))) : 0);
