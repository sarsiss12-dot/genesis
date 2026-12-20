/**
 * Seeded world generation for the F0 technical demo. This is a minimal
 * generator for testing the foundation; the full procedural system is F1-01.
 */
import { POPULATION_MAX, POPULATION_MIN, TICK_SECONDS, GROUND_SPEED, AIRCRAFT_SPEED } from './constants';
import { TAU, sinTurns } from './dmath';
import { nextInt, nextRange, nextFloat, seedRng, type RngState } from './rng';
import type { Body, GameState, Id, PoliticalState, ResourceMap, Sector, Unit, WorldConfig } from './types';
import { sectorCenter, isOcean } from './coords';

export const AU_KM = 1.495978707e8;
const G_KM3 = 6.674e-20; // km^3 kg^-1 s^-2
const SUN_GM = 1.32712440018e11; // km^3 s^-2

export const DEFAULT_CONFIG: WorldConfig = {
  seed: 'genesis',
  starCount: 1,
  planetCount: 5,
  maxMoonsPerPlanet: 2,
  asteroidCount: 6,
  stateCount: 2,
  startPopulation: 50000,
  populationScope: 'state',
  sectorsPerPlanet: 64,
  meteorsPerDay: 0,
  demoAssets: true,
};

/** Returns a list of human-readable config errors (empty = valid). */
export function validateConfig(c: WorldConfig): string[] {
  const errors: string[] = [];
  const intIn = (name: string, v: number, lo: number, hi: number) => {
    if (!Number.isInteger(v) || v < lo || v > hi) errors.push(`${name} must be an integer in [${lo}, ${hi}], got ${v}`);
  };
  if (typeof c.seed !== 'string' || c.seed.length === 0 || c.seed.length > 128) errors.push('seed must be a non-empty string of at most 128 chars');
  if (![1, 2, 3].includes(c.starCount)) errors.push(`starCount must be 1, 2 or 3, got ${c.starCount}`);
  intIn('planetCount', c.planetCount, 1, 10);
  intIn('maxMoonsPerPlanet', c.maxMoonsPerPlanet, 0, 6);
  intIn('asteroidCount', c.asteroidCount, 0, 200);
  intIn('stateCount', c.stateCount, 1, 4);
  intIn('startPopulation', c.startPopulation, POPULATION_MIN, POPULATION_MAX);
  if (c.populationScope !== 'state' && c.populationScope !== 'planet') errors.push(`populationScope must be 'state' or 'planet'`);
  intIn('sectorsPerPlanet', c.sectorsPerPlanet, 16, 256);
  if (!Number.isFinite(c.meteorsPerDay) || c.meteorsPerDay < 0 || c.meteorsPerDay > 1000) errors.push('meteorsPerDay must be in [0, 1000]');
  if (typeof c.demoAssets !== 'boolean') errors.push('demoAssets must be boolean');
  return errors;
}

/** Kepler period (s) for a circular orbit of radius r (km) around a mass with parameter gm (km^3/s^2). */
export function keplerPeriod(radiusKm: number, gm: number): number {
  return TAU * Math.sqrt((radiusKm * radiusKm * radiusKm) / gm);
}

export function bodyGm(body: Pick<Body, 'radiusKm' | 'surfaceKind'>): number {
  const densityKgKm3 = body.surfaceKind === 'gas' ? 1.3e12 : 5.5e12;
  const r = body.radiusKm;
  return G_KM3 * densityKgKm3 * (4 / 3) * 3.141592653589793 * r * r * r;
}

const STATE_NAMES = ['Aster', 'Borea', 'Cyra', 'Dorn'];
const STATE_COLORS = ['#4fc3f7', '#ffb74d', '#ba68c8', '#81c784'];
const GREEK = ['Alpha', 'Beta', 'Gamma'];

function emptySector(index: number): Sector {
  return { index, elevationM: 0, owner: null, population: 0, buildings: {}, damage: 0, surface: {}, underground: {}, undergroundDepthM: 1000, excavatedSlots: 0, undergroundBuildings: {} };
}

function genTerrain(rng: RngState, body: Body, count: number, oceanFraction: number) {
  const harmonics = [1, 2, 3, 5].map((k, i) => ({ k, amp: [3000, 1500, 800, 400][i]!, phase: nextFloat(rng) }));
  for (let i = 0; i < count; i++) {
    const s = emptySector(i);
    const a = sectorCenter(i, count);
    let e = 0;
    for (const h of harmonics) e += h.amp * sinTurns(h.k * a + h.phase);
    s.elevationM = Math.floor(e + nextRange(rng, -300, 300));
    s.undergroundDepthM = nextInt(rng, 200, 3000);
    const ug: ResourceMap = { silicate: nextInt(rng, 1000, 10000), iron: nextInt(rng, 0, 5000), nickel: nextInt(rng, 0, 500), carbon: nextInt(rng, 0, 800), water: nextInt(rng, 0, 2000) };
    if (nextFloat(rng) < 0.05) ug.iridium = nextInt(rng, 1, 20);
    if (nextFloat(rng) < 0.05) ug.platinum = nextInt(rng, 1, 30);
    s.underground = ug;
    s.surface = { silicate: nextInt(rng, 500, 3000), iron: nextInt(rng, 0, 200) };
    body.sectors.push(s);
  }
  if (oceanFraction > 0) {
    const sorted = body.sectors.map((s) => s.elevationM).sort((x, y) => x - y);
    body.seaLevelM = sorted[Math.floor(count * oceanFraction)]!;
  } else {
    body.seaLevelM = -1e9;
  }
}

/** Generate a fresh, deterministic world from a validated config. */
export function createWorld(config: WorldConfig): GameState {
  const errors = validateConfig(config);
  if (errors.length) throw new Error(`Invalid world config: ${errors.join('; ')}`);
  const rng = seedRng(config.seed, 'worldgen');
  // Spin directions use their own stream so that adding them (F2.0-01) did
  // not change any other generated value.
  const spinRng = seedRng(config.seed, 'spin');
  const randomSpin = (): Body['spin'] => (nextFloat(spinRng) < 0.5 ? -1 : 1);
  let nextId: Id = 1;
  const id = () => nextId++;
  const bodies: Body[] = [];

  const mkBody = (p: Omit<Body, 'id' | 'sectors' | 'craters' | 'seaLevelM'>): Body => {
    const b: Body = { id: id(), sectors: [], craters: [], seaLevelM: -1e9, ...p };
    bodies.push(b);
    return b;
  };

  // Stars (REQ-P03: single, binary or multiple; analytic approximation).
  const pairSepKm = 0.1 * AU_KM;
  const pairPeriod = keplerPeriod(pairSepKm, SUN_GM * 2);
  for (let i = 0; i < config.starCount; i++) {
    const radiusKm = Math.floor(nextRange(rng, 0.6, 1.3) * 696000);
    let orbit: Body['orbit'] = null;
    if (config.starCount >= 2 && i < 2) orbit = { parentId: null, radiusKm: pairSepKm / 2, periodS: pairPeriod, phase0: i * 0.5 };
    if (i === 2) orbit = { parentId: null, radiusKm: 60 * AU_KM, periodS: keplerPeriod(60 * AU_KM, SUN_GM * 3), phase0: nextFloat(rng) };
    mkBody({ kind: 'star', name: `Star ${GREEK[i]}`, surfaceKind: 'stellar', radiusKm, orbit, rotationPeriodS: 25 * 86400, rotation0: 0, spin: 1, atmosphereKm: 0, airburstRadiusM: 0 });
  }
  const starGm = SUN_GM * Math.min(config.starCount, 2);

  // Planets.
  const a0 = (config.starCount >= 2 ? 0.45 : 0.39) * AU_KM;
  const radii: number[] = [];
  let r = a0;
  for (let i = 0; i < config.planetCount; i++) {
    radii.push(r);
    r *= 1.6;
  }
  let homeIndex = 0;
  for (let i = 1; i < radii.length; i++) if (Math.abs(radii[i]! - AU_KM) < Math.abs(radii[homeIndex]! - AU_KM)) homeIndex = i;

  let homeBody: Body | null = null;
  for (let i = 0; i < config.planetCount; i++) {
    const isHome = i === homeIndex;
    const gas = !isHome && radii[i]! > 2.5 * AU_KM;
    const radiusKm = isHome ? 6371 : gas ? Math.floor(nextRange(rng, 20000, 70000)) : Math.floor(nextRange(rng, 2000, 7000));
    const atmosphereKm = isHome ? 100 : gas ? 2000 : nextFloat(rng) < 0.5 ? nextInt(rng, 20, 150) : 0;
    const planet = mkBody({
      kind: 'planet',
      name: isHome ? 'Home' : `Planet ${i + 1}`,
      surfaceKind: gas ? 'gas' : 'rocky',
      radiusKm,
      orbit: { parentId: null, radiusKm: radii[i]!, periodS: keplerPeriod(radii[i]!, starGm), phase0: nextFloat(rng) },
      rotationPeriodS: isHome ? 86400 : Math.floor(nextRange(rng, 10, 40) * 3600),
      rotation0: nextFloat(rng),
      spin: randomSpin(),
      atmosphereKm,
      airburstRadiusM: atmosphereKm > 0 ? 25 : 0,
    });
    genTerrain(rng, planet, isHome ? config.sectorsPerPlanet : Math.max(16, config.sectorsPerPlanet / 2), isHome ? 0.35 : atmosphereKm > 0 && !gas ? 0.2 : 0);
    if (isHome) homeBody = planet;

    const moonCount = nextInt(rng, 0, config.maxMoonsPerPlanet);
    const gm = bodyGm(planet);
    for (let m = 0; m < moonCount; m++) {
      const orbitR = radiusKm * (8 + 12 * m + nextRange(rng, 0, 6));
      const period = keplerPeriod(orbitR, gm);
      const moon = mkBody({
        kind: 'moon',
        name: `${planet.name} ${['I', 'II', 'III', 'IV', 'V', 'VI'][m]}`,
        surfaceKind: 'rocky',
        radiusKm: Math.floor(nextRange(rng, 200, 1800)),
        orbit: { parentId: planet.id, radiusKm: orbitR, periodS: period, phase0: nextFloat(rng) },
        // APPROXIMATION: moons are tidally locked (rotation period = orbital period).
        rotationPeriodS: period,
        rotation0: nextFloat(rng),
        // Locked to its (prograde) orbit, whatever the planet's own spin.
        spin: 1,
        atmosphereKm: 0,
        airburstRadiusM: 0,
      });
      genTerrain(rng, moon, 32, 0);
    }
  }
  if (!homeBody) throw new Error('createWorld: no home planet');

  // Asteroids in a belt between ~2.2 and 3.2 AU.
  for (let i = 0; i < config.asteroidCount; i++) {
    const orbitR = nextRange(rng, 2.2, 3.2) * AU_KM;
    const ast = mkBody({
      kind: 'asteroid',
      name: `Asteroid ${i + 1}`,
      surfaceKind: 'rocky',
      radiusKm: Math.floor(nextRange(rng, 1, 400)),
      orbit: { parentId: null, radiusKm: orbitR, periodS: keplerPeriod(orbitR, starGm), phase0: nextFloat(rng) },
      rotationPeriodS: Math.floor(nextRange(rng, 3, 20) * 3600),
      rotation0: nextFloat(rng),
      spin: randomSpin(),
      atmosphereKm: 0,
      airburstRadiusM: 0,
    });
    genTerrain(rng, ast, 8, 0);
  }

  // Political states on the home planet.
  const states: PoliticalState[] = [];
  for (let s = 0; s < config.stateCount; s++) {
    states.push({ id: id(), name: STATE_NAMES[s]!, color: STATE_COLORS[s]!, stock: { silicate: 2000, iron: 800, water: 1000, carbon: 200 } });
  }
  const home = homeBody;
  const n = home.sectors.length;
  const span = Math.floor(n / config.stateCount);
  const wantLand = Math.max(3, Math.floor(n / (config.stateCount * 3)));
  const perStatePop: number[] = states.map((_, s) => {
    if (config.populationScope === 'state') return config.startPopulation;
    const base = Math.floor(config.startPopulation / config.stateCount);
    return s === 0 ? base + (config.startPopulation - base * config.stateCount) : base;
  });

  const units: Unit[] = [];
  states.forEach((st, s) => {
    const start = s * span;
    const owned: Sector[] = [];
    let land = 0;
    for (let k = 0; k < span && land < wantLand; k++) {
      const sec = home.sectors[(start + k) % n]!;
      sec.owner = st.id;
      owned.push(sec);
      if (!isOcean(home, sec)) land++;
    }
    let landSectors = owned.filter((sec) => !isOcean(home, sec));
    if (landSectors.length === 0) {
      // Guarantee at least one land sector: claim the nearest unowned land sector.
      const cand = home.sectors.find((sec) => sec.owner === null && !isOcean(home, sec));
      if (!cand) throw new Error('createWorld: no land available for state');
      cand.owner = st.id;
      landSectors = [cand];
    }
    const total = perStatePop[s]!;
    const each = Math.floor(total / landSectors.length);
    let rem = total - each * landSectors.length;
    for (const sec of landSectors) {
      sec.population = each + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
      sec.buildings = { farm: 1 + Math.floor(sec.population / 1500), housing: 1 + Math.floor(sec.population / 800) };
    }
    for (let u = 0; u < 2; u++) {
      const sec = landSectors[u % landSectors.length]!;
      units.push({ id: 0, owner: st.id, kind: 'ground', bodyId: home.id, layer: 'surface', angle: sectorCenter(sec.index, n), altitudeKm: 0, speed: GROUND_SPEED, orbitPeriodS: 0, targetAngle: null, status: 'idle', stallReason: null });
    }
    if (config.demoAssets) {
      units.push({ id: 0, owner: st.id, kind: 'aircraft', bodyId: home.id, layer: 'atmosphere', angle: sectorCenter(landSectors[0]!.index, n), altitudeKm: 10, speed: AIRCRAFT_SPEED, orbitPeriodS: 0, targetAngle: null, status: 'idle', stallReason: null });
      if (s === 0) {
        const alt = 400;
        units.push({ id: 0, owner: st.id, kind: 'satellite', bodyId: home.id, layer: 'orbit', angle: 0, altitudeKm: alt, speed: 0, orbitPeriodS: keplerPeriod(home.radiusKm + alt, bodyGm(home)), targetAngle: null, status: 'moving', stallReason: null });
      }
    }
  });
  for (const u of units) u.id = id();

  return {
    schema: 3,
    config: { ...config },
    tick: 0,
    nextId,
    rng: seedRng(config.seed, 'runtime'),
    homeBodyId: home.id,
    bodies,
    states,
    units,
    meteors: [],
    impacts: [],
  };
}

/** Seconds per tick, re-exported for UI convenience. */
export const SECONDS_PER_TICK = TICK_SECONDS;
