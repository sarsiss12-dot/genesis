/**
 * Seeded world generation for the F0 technical demo. This is a minimal
 * generator for testing the foundation; the full procedural system is F1-01.
 */
import { layOut } from './stores';
import { siteArt } from './sites';
import { layStarter } from './starter';
import { hash32 } from './biosphere';
import { teamSpeed } from './pace';
import { POPULATION_MAX, POPULATION_MIN, TICK_SECONDS, GROUND_SPEED, AIRCRAFT_SPEED } from './constants';
import { TAU, sinTurns } from './dmath';
import { nextInt, nextRange, nextFloat, seedRng, type RngState } from './rng';
import { ARCH_STYLES, VEHICLE_STYLES, type Body, type GameState, type Id, type PoliticalState, type ResourceMap, type Sector, type SpeciesRecord, type Unit, type WorldConfig } from './types';
import { isOcean, sectorCenter } from './coords';
import { comfortBand, DEFAULT_SPECIES, speciesEffects, validateSpecies, type SpeciesDesign } from './species';
import { albedoOf, assess, deriveClimate, equilibriumK, GREENHOUSE_MAX, GREENHOUSE_MIN, habitableSector, luminosity, oceanFractionFor, targetTempK } from './environment';

import { aiCandidates, placeAiSpecies, StartGenerationError } from './startgen';
import { NameRegistry } from './names';
import { initialFlora } from './biosphere';
import { initialFauna, SHALLOW_MAX_DEPTH_M } from './ecology';
import { shapeRelief } from './landform';
import { initColonies, LIFE_PERIOD_TICKS } from './life';
import { complexAtSlot, macroSlots } from './macro';
import { revealAround } from './explore';
import { equipAll } from './fits';
import { defaultFocus, newResearch, starterTechs } from './research';
import { bodyGm } from './physics';
import { aiVehicleStyle, newBook } from './vehicles';
import { startSky } from './sky';
import { ABUNDANCE_STEPS, layBody, layGeology, layStarter2 } from './geology';
import { addSmallBodies } from './smallBodies';
import { MINE_REACH } from './mining';
import { blockedReason } from './speciesRules';
import { startFound, startSampled, assay, BATTERY_KWH, STARTER_PLANT_MIN_POP } from './economy';
import { START_SCOUT_CREW } from './teams';
import { aiStyle, defaultStyle } from './architecture';

/** KOMPLEKS-1: free macro slots a start colony keeps for growth where the body has the land (land is only assigned here). */
export const START_FREE_SLOTS = 9;

/** A 'random' homeworld never assesses below this (F4.0-01); 'challenge' has no floor. */
export const RANDOM_MIN_HABITABILITY = 50;

export const AU_KM = 1.495978707e8;
const SUN_GM = 1.32712440018e11; // km^3 s^-2

export const DEFAULT_CONFIG: WorldConfig = {
  seed: 'genesis',
  starCount: 1,
  planetCount: 5,
  maxMoonsPerPlanet: 2,
  asteroidCount: 6,
  nearAsteroids: true,
  richStones: true,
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
  if (c.nearAsteroids !== undefined && typeof c.nearAsteroids !== 'boolean') errors.push('nearAsteroids must be boolean');
  if (c.richStones !== undefined && typeof c.richStones !== 'boolean') errors.push('richStones must be boolean');
  if (typeof c.demoAssets !== 'boolean') errors.push('demoAssets must be boolean');
  if (c.species !== undefined) errors.push(...validateSpecies(c.species).errors.map((e) => `species: ${e}`));
  if (c.homeworld !== undefined && c.homeworld !== 'fitted' && c.homeworld !== 'random' && c.homeworld !== 'challenge') errors.push(`homeworld must be 'fitted', 'random' or 'challenge'`);
  if (c.depletion !== undefined && !['finite', 'long', 'infinite'].includes(c.depletion)) errors.push(`depletion must be 'finite', 'long' or 'infinite'`);
  if (c.mineralAbundance !== undefined && !ABUNDANCE_STEPS.includes(c.mineralAbundance)) errors.push(`mineralAbundance must be one of ${ABUNDANCE_STEPS.join(', ')} (percent)`);
  if (c.architecture !== undefined && !(ARCH_STYLES as readonly string[]).includes(c.architecture)) errors.push(`architecture must be one of ${ARCH_STYLES.join(', ')}`);
  if (c.vehicleStyle !== undefined && !(VEHICLE_STYLES as readonly string[]).includes(c.vehicleStyle)) errors.push(`vehicleStyle must be one of ${VEHICLE_STYLES.join(', ')}`);
  return errors;
}

/** Kepler period (s) for a circular orbit of radius r (km) around a mass with parameter gm (km^3/s^2). */
export function keplerPeriod(radiusKm: number, gm: number): number {
  return TAU * Math.sqrt((radiusKm * radiusKm * radiusKm) / gm);
}

export { bodyGm } from './physics';

const STATE_NAMES = ['Aster', 'Borea', 'Cyra', 'Dorn'];
const STATE_COLORS = ['#4fc3f7', '#ffb74d', '#ba68c8', '#81c784'];
const GREEK = ['Alpha', 'Beta', 'Gamma'];

function emptySector(index: number): Sector {
  return { index, elevationM: 0, owner: null, population: 0, buildings: {}, damage: 0, surface: {}, underground: {}, undergroundDepthM: 1000, excavatedSlots: 0, undergroundBuildings: {}, flora: 0, fauna: 0, soil: 1000 };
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
/** Bounded rerolls of a 'random' homeworld (F4.0-01); then the fitted rule. */
export const RANDOM_REROLLS = 8;
/** TERRAIN-1: building tiles a start leaves free for each species that settles on the same body after it. */
const HEIR_TILES = 10;

export function createWorld(config: WorldConfig): GameState {
  const errors = validateConfig(config);
  if (errors.length) throw new Error(`Invalid world config: ${errors.join('; ')}`);
  if (config.species === undefined || config.homeworld !== 'random') return buildWorld(config, 0);
  // F4.0-01 (KI-0030): a random homeworld must be compatible and must place every
  // start. Each attempt draws from its own seed-derived stream, so the result is
  // reproducible; after RANDOM_REROLLS failures the fitted rule is used.
  for (let attempt = 0; attempt < RANDOM_REROLLS; attempt++) {
    let w: GameState;
    try {
      w = buildWorld(config, attempt);
    } catch {
      continue;
    }
    const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
    if (assess(config.species, home, home.climate).habitability >= RANDOM_MIN_HABITABILITY) return w;
  }
  return buildWorld(config, -1);
}

/** attempt >= 0: the random homeworld draw of that attempt; -1: the fitted rule ('random' fallback). */
function buildWorld(config: WorldConfig, attempt: number): GameState {
  const rng = seedRng(config.seed, 'worldgen');
  // Spin directions use their own stream so that adding them (F2.0-01) did
  // not change any other generated value.
  const spinRng = seedRng(config.seed, 'spin');
  const randomSpin = (): Body['spin'] => (nextFloat(spinRng) < 0.5 ? -1 : 1);
  let nextId: Id = 1;
  const id = () => nextId++;
  const bodies: Body[] = [];

  const mkBody = (p: Omit<Body, 'id' | 'sectors' | 'craters' | 'seaLevelM' | 'climate'>): Body => {
    const b: Body = { id: id(), sectors: [], craters: [], seaLevelM: -1e9, climate: null, ...p };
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
  // F2.0-04: a pregame species gets a homeworld whose distance and greenhouse suit it.
  const player: SpeciesDesign = config.species ?? DEFAULT_SPECIES;
  const speciesMode = config.species !== undefined;
  const mode = config.homeworld ?? 'fitted';
  // 'challenge' is the only unfitted start (explicit opt-in, F4.0-01 / KI-0030).
  const fitted = speciesMode && mode !== 'challenge';
  let homeTarget = targetTempK(player);
  if (speciesMode && mode === 'random' && attempt >= 0) {
    // F4.0-01: a random but compatible homeworld. Its own stream (bounded draws):
    // a target temperature inside the comfort band, then a random slot where a
    // greenhouse within the usual range reaches it (fallback: the fitted slot rule).
    const hr = seedRng(config.seed, attempt === 0 ? 'homeworld-random' : `homeworld-random-${attempt}`);
    const [lo, hi] = comfortBand(player);
    homeTarget = Math.round(lo + 2 + nextFloat(hr) * Math.max(0, hi - lo - 4));
    const lum = luminosity(bodies);
    const feasible = radii.map((_, i) => i).filter((i) => {
      const need = homeTarget - equilibriumK(lum, radii[i]! / AU_KM, 0.3);
      return need >= GREENHOUSE_MIN && need <= GREENHOUSE_MAX;
    });
    // BİLİM-2: a light eater draws among the slots that are bright enough, where there is one.
    const bright = feasible.filter((i) => slotFlux(radii[i]!, lum) >= lightNeed(player));
    if (bright.length) feasible.splice(0, feasible.length, ...bright);
    homeIndex = feasible.length ? feasible[Math.min(feasible.length - 1, Math.floor(nextFloat(hr) * feasible.length))]! : fitHomeSlot(radii, homeIndex, lum, homeTarget, lightNeed(player));
  } else if (fitted) homeIndex = fitHomeSlot(radii, homeIndex, luminosity(bodies), homeTarget, lightNeed(player));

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
    genTerrain(rng, planet, isHome ? config.sectorsPerPlanet : Math.max(16, config.sectorsPerPlanet / 2), isHome ? (speciesMode ? oceanFractionFor(player) : 0.35) : atmosphereKm > 0 && !gas ? 0.2 : 0);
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

  // TERRAIN-1: natural landforms (own random streams). Classic worlds keep the relief they always had.
  if (speciesMode) for (const b of bodies) shapeRelief(b, config.seed, b === homeBody);

  // Climates (F2.0-04): from physical data. The home planet's greenhouse is
  // chosen to suit its species (its own random stream keeps every other
  // generated value unchanged); 'random' homeworlds are not fitted.
  const home = homeBody;
  const climateRng = seedRng(config.seed, 'climate');
  const homeG = mode === 'challenge' && speciesMode ? Math.round(nextRange(climateRng, -20, 80)) : fittedGreenhouse(bodies, home, homeTarget);
  assignClimates(bodies, home, player, homeG, !speciesMode || fitted);

  // Species: the player's (or the neutral default), then AI species
  // co-generated with their start bodies (F2.0-05, GEN-WORLD-08).
  const playerStyle = config.architecture ?? defaultStyle(player);
  const species: SpeciesRecord[] = [{ origin: speciesMode ? 'player' : 'default', design: structuredClone(player), homeBodyId: home.id, style: playerStyle }];
  const startBody: Body[] = [home];
  if (speciesMode) {
    const aiRng = seedRng(config.seed, 'ai-species');
    const taken = new Set<Id>([home.id]);
    // F3.0-07: AI species never repeat a name (the player's included); deterministic suffix on a clash.
    const names = new NameRegistry();
    names.claim(player.name);
    for (let s = 1; s < config.stateCount; s++) {
      const p = placeAiSpecies(aiRng, aiCandidates(bodies, taken), home, STATE_COLORS[s]!, player);
      p.design.name = `${names.claim(p.design.name)} (${STATE_NAMES[s]})`;
      if (p.body !== home) {
        taken.add(p.body.id);
        // Co-generated native biosphere of a lifeless start body; existing life is never changed.
        if (p.body.climate!.life === null) p.body.climate!.life = p.design.biochem;
      }
      species.push({ origin: 'ai', design: p.design, homeBodyId: p.body.id, style: aiStyle(playerStyle, s, p.design) });
      startBody.push(p.body);
    }
  } else {
    // Classic start: every state on the home planet, as in F0/F1.0.
    for (let s = 1; s < config.stateCount; s++) startBody.push(home);
  }

  // Native flora (F2.1-05): derived from each body's climate and life, no RNG.
  for (const b of bodies)
    for (const sec of b.sectors) {
      sec.flora = initialFlora(b, sec);
      sec.fauna = initialFauna(b, sec);
    }

  // Political states, each on its species' start body.
  const states: PoliticalState[] = [];
  for (let s = 0; s < config.stateCount; s++) {
    // F2.1-06: species games run the food/life-liquid economy and exploration fog. No free water:
    // the life liquid is a separate supply (life.liquid), and other species do not need water.
    // F4.0-02: species worlds keep materials in colony stocks (filled below), the state stock stays empty.
    const stock: ResourceMap = speciesMode ? {} : { silicate: 2000, iron: 800, water: 1000, carbon: 200 };
    // F4.0-01: the player's state is human-controlled, AI species' states AI-controlled (the host may change it).
    states.push({ id: id(), name: STATE_NAMES[s]!, color: STATE_COLORS[s]!, stock, speciesIndex: speciesMode ? s : 0, life: speciesMode ? { colonies: [], crisis: 'prevent' } : null, known: speciesMode ? {} : null, assayed: speciesMode ? {} : null, research: null, controller: speciesMode && s > 0 ? 'ai' : 'human' });
  }
  const sharing = (s: number) => startBody.filter((b, k) => k <= s && b === startBody[s]).length - 1;
  // F3.0-01: the chosen start population is used exactly. 'planet' scope: the
  // total of each start body is shared by the states starting on it (remainder
  // to the first). Habitability affects growth, health and upkeep later, never
  // the chosen number. A share below the minimum is an explicit error.
  const perStatePop = startPopulations(config, startBody, speciesMode);
  const units: Unit[] = [];
  // Ids of the start modules while they are laid out (final ids follow once the world stands).
  const startIds = { nextId: 1 };
  states.forEach((st, s) => {
    const body = startBody[s]!;
    const design = species[st.speciesIndex]!.design;
    const n = body.sectors.length;
    const onBody = startBody.filter((b) => b === body).length;
    const span = Math.floor(n / (body === home ? config.stateCount : onBody));
    const start = (body === home ? s : sharing(s)) * span;
    // F3.0: amphibious species settle on land and shallow coastal water, not the deep sea floor
    // (their farms and housing need the coast; deep water remains reachable for units and harvest).
    // TERRAIN-1: people settle where something can be built; a mountain tile inside the land stays empty ground.
    const usable = (sec: Sector) => macroSlots(body, sec).filter((q) => q.usable).length;
    const habitable = (sec: Sector) => habitableSector(design, body, sec.elevationM) && (design.habitat !== 'amphibious' || !isOcean(body, sec) || sec.elevationM >= body.seaLevelM - SHALLOW_MAX_DEPTH_M);
    // A body too small for any slot (or without free ground) falls back to its habitable tiles, as before.
    const strict = body.relief === 2 && body.sectors.some((sec) => sec.owner === null && usable(sec) > 0 && habitable(sec));
    const livable = (sec: Sector) => (!strict || usable(sec) > 0) && habitable(sec);
    const wantLand = Math.max(3, Math.floor(n / ((body === home ? config.stateCount : onBody) * 3)));
    const owned: Sector[] = [];
    let land = 0;
    // TERRAIN-1: the settlers choose the place in their span with the most building ground (same rule for every state).
    let shift = 0;
    if (body.relief === 2) {
      let best = -1;
      for (let o = 0; o <= span >> 1; o++) {
        let got = 0;
        let sum = 0;
        for (let k = o; k < span && got < wantLand; k++) {
          const sec = body.sectors[(start + k) % n]!;
          if (sec.owner !== null || !livable(sec)) continue;
          got++;
          sum += usable(sec);
        }
        if (sum > best) {
          best = sum;
          shift = o;
        }
      }
    }
    // TERRAIN-1: ground is scarcer than tiles now, so a state never takes the last building land another
    // species needs that settles on this body after it and has none in its own span.
    const heirs = body.relief === 2 ? states.map((_, k) => k).filter((k) => k > s && startBody[k] === body).map((k) => species[k]!.design) : [];
const heirGround = (d: SpeciesDesign, sec: Sector) => sec.owner === null && usable(sec) > 0 && habitableSector(d, body, sec.elevationM);
    const spares = (claim: readonly number[]) => heirs.every((d) => !claim.some((i) => heirGround(d, body.sectors[i]!)) || body.sectors.filter((q) => heirGround(d, q) && !claim.includes(q.index)).length >= HEIR_TILES);
    for (let k = shift; k < span && land < wantLand; k++) {
      const sec = body.sectors[(start + k) % n]!;
      if (sec.owner !== null || !spares([sec.index])) continue;
      sec.owner = st.id;
      owned.push(sec);
      if (livable(sec)) land++;
    }
    let landSectors = owned.filter(livable);
    if (landSectors.length === 0) {
      // Guarantee at least one livable sector: claim the nearest unowned one.
      const cand = body.sectors.find((sec) => sec.owner === null && livable(sec));
      if (!cand) throw new Error('createWorld: no livable sector available for state');
      cand.owner = st.id;
      landSectors = [cand];
    }
    // The first depot, its power and the works stand on a tile with all three slots, where there is one.
    if (body.relief === 2) {
      const core = landSectors.find((sec) => usable(sec) === 3);
      if (core) landSectors = [core, ...landSectors.filter((sec) => sec !== core)];
    }
    const total = perStatePop[s]!;
    const settle = () => {
      const each = Math.floor(total / landSectors.length);
      let rem = total - each * landSectors.length;
      for (const sec of landSectors) {
        sec.population = each + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
        if (!speciesMode) sec.buildings = { farm: 1 + Math.floor(sec.population / 1500), housing: 1 + Math.floor(sec.population / 800) };
      }
    };
    settle();
    if (speciesMode) {
      // KOMPLEKS-1: the start settlement stands in legal complexes; a population its land cannot hold
      // claims the nearest free livable sectors (no overfull slot is ever granted). The spans of states
      // settled later on this body, and one livable sector for each of them, are left alone.
      const later = states.map((_, k) => k).filter((k) => k > s && startBody[k] === body);
      const promised = (i: number) => later.some((k) => (i - (body === home ? k : sharing(k)) * span + n) % n < span);
      const at = landSectors[0]!.index;
      const dist = (i: number) => Math.min((i - at + n) % n, (at - i + n) % n);
      const path = (i: number): number[] => {
        const dir = (i - at + n) % n <= n / 2 ? 1 : -1;
        const out: number[] = [];
        for (let k = at; k !== i; ) out.push((k = (k + dir + n) % n));
        return out;
      };
      for (;;) {
        const lack = layStarter(startIds, { config }, design, body, st.id, landSectors, total);
        const room = landSectors.reduce((a, sec) => a + macroSlots(body, sec).filter((q, k) => q.usable && !complexAtSlot(sec, k)).length, 0);
        if (lack === null && room >= START_FREE_SLOTS) break;
        const free = body.sectors.filter((sec) => sec.owner === null && livable(sec));
        const near = (open: (sec: Sector) => boolean) => free.filter((sec) => macroSlots(body, sec).some((q) => q.usable) && open(sec)).sort((a, b) => dist(a.index) - dist(b.index) || a.index - b.index)[0];
        // On relief-2 ground a large start may need more tiles (free slots included) than its span holds: then it may also take
        // land of a later span, as long as that species keeps its building tiles.
        const next = free.length <= later.length ? undefined : (near((sec) => !path(sec.index).some(promised) && spares(path(sec.index))) ?? (body.relief === 2 ? near((sec) => spares(path(sec.index))) : undefined));
        if (!next && lack === null) break;
        if (!next) {
          // A tiny habitat (few livable sectors on the whole body) cannot hold the population within the
          // limits: the rest stands as visible `legacy` complexes, which take nothing new until reduced.
          layStarter(startIds, { config }, design, body, st.id, landSectors, total, true);
          break;
        }
        // The ground up to the new sector is claimed too, so the grid can reach it.
        for (const k of path(next.index)) if (body.sectors[k]!.owner === null) body.sectors[k]!.owner = st.id;
        landSectors = [...landSectors, next];
        settle();
      }
    }
    const mobility = speciesEffects(design).mobility;
    // K2-0: species worlds move in km per game hour (sim/pace); classic worlds keep their angular speed.
    const groundSpeed = speciesMode ? teamSpeed(body, 'ground', mobility) : mobility === 1000 ? GROUND_SPEED : (GROUND_SPEED * mobility) / 1000;
    for (let u = 0; u < 2; u++) {
      const sec = landSectors[u % landSectors.length]!;
      units.push({ id: 0, owner: st.id, kind: 'ground', bodyId: body.id, layer: 'surface', angle: sectorCenter(sec.index, n), altitudeKm: 0, speed: groundSpeed, orbitPeriodS: 0, targetAngle: null, status: 'idle', stallReason: null, explore: false, surveyEnd: -1 });
    }
    if (speciesMode) {
      // F2.1-06: a habitat-appropriate local exploration unit (moves under the species' rules).
      const sec = landSectors[0]!;
      // F6.3-03: its crew is registered once in the personnel ledger (reserved from the workforce);
      // a small start (< 20k) keeps its scout outside the ledger: every worker is needed for life safety.
      const crew = perStatePop[s]! >= STARTER_PLANT_MIN_POP ? { crew: START_SCOUT_CREW } : {};
      units.push({ id: 0, owner: st.id, kind: 'scout', bodyId: body.id, layer: 'surface', angle: sectorCenter(sec.index, n), altitudeKm: 0, speed: teamSpeed(body, 'scout', mobility), orbitPeriodS: 0, targetAngle: null, status: 'idle', stallReason: null, explore: false, surveyEnd: -1, ...crew });
    }
    if (config.demoAssets && body.atmosphereKm > 0) {
      units.push({ id: 0, owner: st.id, kind: 'aircraft', bodyId: body.id, layer: 'atmosphere', angle: sectorCenter(landSectors[0]!.index, n), altitudeKm: 10, speed: AIRCRAFT_SPEED, orbitPeriodS: 0, targetAngle: null, status: 'idle', stallReason: null, explore: false, surveyEnd: -1 });
    }
    if (config.demoAssets && s === 0) {
      const alt = 400;
      units.push({ id: 0, owner: st.id, kind: 'satellite', bodyId: home.id, layer: 'orbit', angle: 0, altitudeKm: alt, speed: 0, orbitPeriodS: keplerPeriod(home.radiusKm + alt, bodyGm(home)), targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1 });
    }
  });
  for (const u of units) u.id = id();

  const world: GameState = {
    schema: 31,
    config: { ...config },
    tick: 0,
    lifeNext: LIFE_PERIOD_TICKS,
    nextId,
    rng: seedRng(config.seed, 'runtime'),
    homeBodyId: home.id,
    bodies,
    states,
    units,
    meteors: [],
    impacts: [],
    species,
  };
  if (speciesMode) {
    // Start: local colonies with 3 days of food and life liquid, jobs staffed; knowledge: own land and its surroundings.
    // KOMPLEKS-2.1: sparse, clustered deposits instead of a little of everything in every tile (no RNG draws).
    layGeology(world);
    for (const st of states) {
      initColonies(world, st);
      const body = startBody[states.indexOf(st)]!;
      for (const sec of body.sectors) if (sec.owner === st.id) revealAround(world, st, body, sec.index);
      // F5.0-02: start map profile (geography only): a quarter belt around the start or the whole surface.
      const profile = config.mapKnowledge ?? 'region';
      if (profile !== 'region') {
        const n = body.sectors.length;
        const home = body.sectors.find((sec) => sec.owner === st.id)!.index;
        const reach = profile === 'surface' ? n : Math.floor(n / 8);
        const list = body.sectors.filter((sec) => Math.min((sec.index - home + n) % n, (home - sec.index + n) % n) <= reach).map((sec) => sec.index);
        st.mapped = { [String(body.id)]: list };
      }
      // F4.0-02/03: the start land is analysed, its first sector holds the starter deposits, and
      // the colony gets the start materials (the former global stock plus a little refined stock).
      const first = body.sectors.find((sec) => sec.owner === st.id && (sec.buildings.mine ?? 0) > 0)!;
      const near = startSampled(body, st.id);
      const reach = near.filter((i) => Math.min((i - first.index + body.sectors.length) % body.sectors.length, (first.index - i + body.sectors.length) % body.sectors.length) <= MINE_REACH && blockedReason(species[st.speciesIndex]!.design, body, body.sectors[i]!) === null);
      layStarter2(world, body, first.index, reach);
      // K2-1: the settlers sampled the ground of their mines and next to it; the rest of the start land
      // only shows signals until a team analyses it (the first real discoveries lie close to home).
      for (const i of near) assay(st, body.id, i);
      const col = st.life!.colonies.find((c) => c.bodyId === body.id)!;
      startFound(st, body, near, START_STOCK);
      // F5.0-01: start batteries begin charged (KI-0038).
      for (const sec of body.sectors) if (sec.owner === st.id && sec.buildings.battery) col.charge[String(sec.index)] = sec.buildings.battery * BATTERY_KWH;
      // F5.0-04: species starting knowledge (own medium, starter energy source, identity bonuses).
      const sunny = body.sectors.some((sec) => sec.owner === st.id && (sec.buildings.solar ?? 0) > 0);
      st.research = newResearch(starterTechs(world, st, sunny), defaultFocus(world, st));
      // F6.0-03: the vehicle production style (the player's pregame choice; AI states by species).
      // BİLİM-1: the founders built their settlement with what they already knew.
      equipAll(world, st);
      st.vehicles = newBook(st.controller === 'human' ? (config.vehicleStyle ?? 'mechanical') : aiVehicleStyle(world, st));
      // F5.0-07: the star and the start world are known; its natural moons are dark silhouettes; nothing else.
      st.sky = startSky(world, body);
    }
  }
  // KOMPLEKS-1: final ids, seeds and the builders' art of the start complexes.
  for (const b of world.bodies)
    for (const sec of b.sectors) {
      const art = sec.macro ? siteArt(world, sec.owner) : undefined;
      for (const c of sec.macro ?? [])
        for (const x of [c, ...c.modules]) {
          x.id = world.nextId++;
          x.seed = hash32(b.id, sec.index, x.id);
          if (art) x.art = { ...art };
        }
    }
  // LOJİSTİK-1: the start materials lie in the depots, by their size; the founders' first tile is the colony centre.
  for (const st of world.states) for (const col of st.life?.colonies ?? []) layOut(st, world.bodies.find((b) => b.id === col.bodyId)!, col, { stock: START_STOCK });
  // ASTEROİT-1: small bodies near the planets come last, so nothing above has changed for any seed.
  if (speciesMode) for (const b of addSmallBodies(world)) layBody(world, b);
  return world;
}

/** F4.0-02: start materials of a species colony (raw from the former global stock plus starter refined goods). */
export const START_STOCK = { silicate: 2000, carbon: 200, iron: 800, copper: 100, steel: 150, wire: 60 } as const;

/**
 * Start population of every state (F3.0-01). 'state' scope: each state gets
 * the chosen number. 'planet' scope: the number is the total of each start
 * body, shared by the states starting there (remainder to the first of them).
 */
export function startPopulations(config: Pick<WorldConfig, 'startPopulation' | 'populationScope'>, startBody: readonly Body[], strict = true): number[] {
  return startBody.map((body, s) => {
    if (config.populationScope === 'state') return config.startPopulation;
    const here = startBody.filter((b) => b === body).length;
    const first = startBody.indexOf(body) === s;
    const base = Math.floor(config.startPopulation / here);
    const pop = first ? base + (config.startPopulation - base * here) : base;
    if (strict && pop < POPULATION_MIN)
      throw new StartGenerationError(`Gezegen toplamı ${config.startPopulation} nüfus ${here} devlet arasında bölününce devlet başına ${pop} kalıyor (en az ${POPULATION_MIN}). Nüfusu artırın, devlet sayısını azaltın veya "devlet başına" kapsamını seçin.`);
    return pop;
  });
}

export function fittedGreenhouse(bodies: readonly Body[], home: Body, targetK: number): number {
  const teq = equilibriumK(luminosity(bodies), home.orbit!.radiusKm / AU_KM, albedoOf(home));
  return Math.max(GREENHOUSE_MIN, Math.min(GREENHOUSE_MAX, targetK - Math.round(teq)));
}

/**
 * Set every body's climate. The home planet gets greenhouse `homeG`; with
 * `fitLiquid` its seas hold the species' solvent (the planet was generated for
 * it). Native life on the home planet shares the species' biochemistry.
 * Also used by the v3 -> v4 save migration (classic worlds).
 */
export function assignClimates(bodies: Body[], home: Body, species: SpeciesDesign, homeG: number, fitLiquid: boolean): void {
  for (const b of bodies) b.climate = deriveClimate(b, bodies, b === home ? { greenhouseK: homeG } : {});
  const hc = home.climate!;
  if (fitLiquid) hc.liquid = species.solvent;
  if (hc.liquid === species.solvent) hc.life = species.biochem;
}

/**
 * Index of the planet slot for a species' homeworld (F2.0-04). Keeps the
 * usual slot (nearest 1 AU) when a greenhouse within [GREENHOUSE_MIN,
 * GREENHOUSE_MAX] can reach the target temperature there; otherwise the
 * closest feasible slot. If no slot is feasible the conditions are fixed:
 * the chosen slot is moved to the distance that gives the target with an
 * Earth-like greenhouse (33 K).
 */
export function fitHomeSlot(radii: number[], usual: number, lum: number, targetK: number, light = 0): number {
  const need = (i: number) => targetK - equilibriumK(lum, radii[i]! / AU_KM, 0.3);
  const ok = (i: number) => need(i) >= GREENHOUSE_MIN && need(i) <= GREENHOUSE_MAX;
  const lit = (i: number) => slotFlux(radii[i]!, lum) >= light;
  if (ok(usual) && lit(usual)) return usual;
  let best = -1;
  // BİLİM-2: a light eater goes to a nearer slot that is bright enough and can still be made warm or cool enough.
  if (light) for (let i = 0; i < radii.length; i++) if (ok(i) && lit(i) && (best < 0 || Math.abs(need(i) - 33) < Math.abs(need(best) - 33))) best = i;
  if (best >= 0) return best;
  if (ok(usual)) return usual;
  for (let i = 0; i < radii.length; i++) if (ok(i) && (best < 0 || Math.abs(need(i) - 33) < Math.abs(need(best) - 33))) best = i;
  if (best >= 0) return best;
  // No slot works: move the closest slot to the right distance.
  const teqAt1 = equilibriumK(lum, 1, 0.3);
  const q = teqAt1 / Math.max(20, targetK - 33);
  const dAu = q * q;
  let idx = 0;
  for (let i = 1; i < radii.length; i++) if (Math.abs(radii[i]! / AU_KM - dAu) < Math.abs(radii[idx]! / AU_KM - dAu)) idx = i;
  radii[idx] = dAu * AU_KM;
  return idx;
}

/** Starlight (permille of Earth's) at an orbit radius. */
const slotFlux = (radiusKm: number, lum: number): number => (1000 * lum) / (radiusKm / AU_KM) ** 2;
/** Starlight a species needs to feed itself with its own workers (0: it does not live on light). */
const lightNeed = (d: SpeciesDesign): number => (d.metabolism === 'phototroph' ? 500 : 0);

/** Seconds per tick, re-exported for UI convenience. */
export const SECONDS_PER_TICK = TICK_SECONDS;
