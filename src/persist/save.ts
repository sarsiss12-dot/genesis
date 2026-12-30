/**
 * Versioned save format with a migration chain (F0-04, DEC-0009).
 * Saves are written canonically, so the same state always produces the same bytes.
 */
import { HABIT } from '../sim/designCore';
import { LIQUID_KG, moveSolvent } from '../sim/hold';
import { canonicalHash, canonicalize } from '../sim/canonical';
import type { LogEntry } from '../sim/session';
import type { GameState } from '../sim/types';
import { validateState } from './validate';
import { syncAllSites } from '../sim/sites';
import { migrateMacro } from './macroMigration';
import { migrateK2 } from './k2Migration';
import { migrateStores } from './storesMigration';
import { stampIdentity } from '../sim/sites';
import { buildVeins } from '../sim/veins';
import { layTraits } from '../sim/geology';
import { plainOre } from '../sim/ores';
import { canonicalDesign, DEFAULT_SPECIES, isDesignV1, upgradeDesign, type SpeciesDesign } from '../sim/species';
import { initialFlora } from '../sim/biosphere';
import { initialFauna } from '../sim/ecology';
import { CAP_DAYS_PER_STORAGE, colonyFlows, newColony, newEconomy, LIFE_PERIOD_TICKS } from '../sim/life';
import { BUILDING_TYPES, SCIENCE_POOLS } from '../sim/types';
import { PROFILE_PERMILLE, TANK_T, tankProfile, type Fluid } from '../sim/fluids';
import { applyGeology, assay, distributeLegacyStock, grantStarterGrid, guaranteeStarter, hasLayerPort } from '../sim/economy';
import { closePrereqs, defaultFocus, newResearch, starterTechs, TECH } from '../sim/research';
import { addFit, equipAll, fitKnown, FITS, sortFits } from '../sim/fits';
import { aiStyle, defaultStyle } from '../sim/architecture';
import { targetTempK } from '../sim/environment';
import { assignClimates, fittedGreenhouse } from '../sim/worldgen';
import type { Body, Colony, PoliticalState, ResearchState, SciencePoints } from '../sim/types';

export const SAVE_FORMAT = 'genesis-save';
export const SAVE_VERSION = 32;

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  tick: number;
  /** SHA-256 of the canonical state, checked on load to detect corruption. */
  stateHash: string;
  state: GameState;
  log: LogEntry[];
}

/** Migration from version n to n + 1, keyed by n. Operates on raw JSON. */
export type Migration = (save: Record<string, unknown>) => Record<string, unknown>;

/**
 * Production migrations (DEC-0009, DEC-0015).
 * v1 -> v2 (F1.0-03): state schema 2 adds per-sector underground slots.
 * Old worlds start with no excavations, so the simulation continues exactly
 * as under v1 (tested against a real FOUNDATION.0 save fixture).
 * v2 -> v3 (F2.0-01): state schema 3 adds the body spin direction. Old worlds
 * all turned with +1, so they keep it and continue exactly as before.
 * v3 -> v4 (F2.0-03/04): state schema 4 adds species (every state gets the
 * neutral default species, whose effects are all at their base value, so the
 * simulation continues exactly as before) and body climates, computed as for a
 * classic (non-pregame) world.
 * v4 -> v5 (F2.1-01/06): species designs move to the v2 body-plan model
 * (upgradeDesign keeps every v1 part's point cost), sectors get their native
 * flora cover (derived, no RNG), units an explore flag (off), and states the
 * food/life-liquid economy and exploration fog switched OFF (life and known
 * null): old worlds get no free stock, no starvation loop and no reset, and
 * continue exactly as before (tested with real F2.0 saves).
 * v5 -> v6 (F3.0-01/04/08): species designs get a life cycle ('balanced');
 * sectors get native fauna (derived, no RNG) and intact soil (1000); a state's
 * F2.1 global food/liquid/health becomes one colony per body it owns land on.
 * The stocks are split by population (largest remainder, so the totals are
 * kept exactly; bodies without people get nothing unless no body has people);
 * stock above the new local capacity is kept and decays slowly (honest
 * overflow), never deleted at load. Jobs start at their target. Classic worlds
 * (life null) only gain the inert fauna/soil fields and continue as before;
 * F2.1 species games switch to the F3.0 economy at load: an explicit
 * transition, their F2.1 replay hash is not claimed (DEC-0027).
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: (save) => {
    const state = save.state as { schema: number; bodies: { sectors: Record<string, unknown>[] }[] };
    state.schema = 2;
    for (const b of state.bodies) for (const s of b.sectors) Object.assign(s, { excavatedSlots: 0, undergroundBuildings: {} });
    return save;
  },
  2: (save) => {
    const state = save.state as { schema: number; bodies: Record<string, unknown>[] };
    state.schema = 3;
    for (const b of state.bodies) b.spin = 1;
    return save;
  },
  3: (save) => {
    const state = save.state as { schema: number; homeBodyId: number; bodies: Body[]; states: Record<string, unknown>[]; species?: unknown };
    state.schema = 4;
    const home = state.bodies.find((b) => b.id === state.homeBodyId);
    if (!home || !home.orbit) throw new Error('v3 save without a valid home planet');
    assignClimates(state.bodies, home, DEFAULT_SPECIES, fittedGreenhouse(state.bodies, home, targetTempK(DEFAULT_SPECIES)), true);
    state.species = [{ origin: 'default', design: structuredClone(DEFAULT_SPECIES_V1), homeBodyId: home.id }];
    for (const x of state.states) x.speciesIndex = 0;
    return save;
  },
  4: (save) => {
    const state = save.state as { schema: number; config: { species?: unknown }; species: { design: unknown }[]; bodies: Body[]; states: Record<string, unknown>[]; units: Record<string, unknown>[] };
    state.schema = 5;
    if (state.config.species !== undefined) {
      if (!isDesignV1(state.config.species)) throw new Error('v4 config species is not a v1 design');
      state.config.species = canonicalDesign(upgradeDesign(state.config.species));
    }
    for (const sp of state.species) {
      if (!isDesignV1(sp.design)) throw new Error('v4 species design is not a v1 design');
      sp.design = canonicalDesign(upgradeDesign(sp.design));
    }
    for (const b of state.bodies) for (const sec of b.sectors) sec.flora = initialFlora(b, sec);
    for (const x of state.states) Object.assign(x, { life: null, known: null });
    for (const u of state.units) u.explore = false;
    return save;
  },
  5: (save) => {
    const raw = save.state as { schema: number; config: { species?: Record<string, unknown> }; species: { design: Record<string, unknown> }[]; bodies: Body[]; states: { id: number; life: unknown }[] };
    const state = raw;
    state.schema = 6;
    if (state.config.species && !('lifecycle' in state.config.species)) state.config.species = { ...state.config.species, lifecycle: 'balanced' };
    for (const sp of state.species) if (!('lifecycle' in sp.design)) sp.design = canonicalDesign({ ...(sp.design as unknown as SpeciesDesign), lifecycle: 'balanced' }) as unknown as Record<string, unknown>;
    if (state.config.species) state.config.species = canonicalDesign(state.config.species as unknown as SpeciesDesign) as unknown as Record<string, unknown>;
    for (const b of state.bodies)
      for (const sec of b.sectors) {
        sec.soil = 1000;
        sec.fauna = initialFauna(b, sec);
      }
    for (const x of state.states) {
      const old = x.life as { food: number; liquid: number; health: number } | null;
      if (old === null) continue;
      if (typeof old !== 'object' || !Number.isSafeInteger(old.food) || !Number.isSafeInteger(old.liquid) || !Number.isSafeInteger(old.health)) throw new Error(`state ${x.id}: bad v5 life stocks`);
      x.life = migrateLife(state, x.id, old);
    }
    const full = raw as unknown as GameState;
    for (const x of full.states as PoliticalState[])
      for (const col of x.life?.colonies ?? []) {
        col.jobs = colonyFlows(full, x, col).targetJobs;
        const f = colonyFlows(full, x, col);
        col.jobs = f.targetJobs;
        col.welfare = f.welfareTarget;
      }
    return save;
  },
  /**
   * v6 -> v7 (F4.0): the life clock gets an explicit next hour boundary (a
   * boundary already reached but not yet processed is the current tick, so it
   * runs once on the next step), and control is a state field: F3.0 AI species
   * stay AI, everything else is human (KI-0026).
   */
  6: (save) => {
    const state = save.state as unknown as GameState;
    (state as { schema: number }).schema = 7;
    const t = state.tick;
    state.lifeNext = t === 0 ? LIFE_PERIOD_TICKS : Math.ceil(t / LIFE_PERIOD_TICKS) * LIFE_PERIOD_TICKS;
    for (const x of state.states) x.controller = state.species[x.speciesIndex]?.origin === 'ai' && x.life !== null ? 'ai' : 'human';
    // F4.0: units can survey, species have an architectural style (the player's suits its chemistry).
    for (const u of state.units) u.surveyEnd = -1;
    const playerStyle = defaultStyle(state.species[0]!.design);
    state.species.forEach((sp, i) => (sp.style = sp.origin === 'ai' ? aiStyle(playerStyle, i) : defaultStyle(sp.design)));
    const speciesWorld = state.states.some((x) => x.life !== null);
    if (speciesWorld) applyGeology(state);
    for (const x of state.states) {
      x.assayed = x.life ? {} : null;
      if (!x.life) continue;
      // F4.0-02: the global mineral stock moves into the colonies, totals kept exactly
      // (by population); without a colony it stays as a reported quarantine stock.
      const cols = x.life.colonies.map((col) => {
        Object.assign(col, newEconomy());
        const body = state.bodies.find((b) => b.id === col.bodyId)!;
        let pop = 0;
        let main: Body['sectors'][number] | null = null;
        for (const sec of body.sectors)
          if (sec.owner === x.id) {
            pop += sec.population;
            assay(x, body.id, sec.index);
            if (!main || sec.population > main.population) main = sec;
          }
        // Compatibility grant: the F3.0 colony gets the starter grid and starter deposits of a new F4.0 start.
        if (main) {
          grantStarterGrid(state.species[x.speciesIndex]!.design, body, main);
          guaranteeStarter(main);
        }
        return { col, pop };
      });
      if (distributeLegacyStock(x.stock, cols)) x.stock = {};
    }
    return save;
  },
  /**
   * v7 -> v8 (F4.1): solid depots stop holding the life liquid (KI-0034); the
   * liquid days each storage building gave become tanks of the same capacity
   * (rounded up) in the colony's sector with most storage, so no colony loses
   * stored liquid. Labour boosts, fuel reserves and zone templates are optional
   * fields (absent = none).
   */
  7: (save) => {
    const state = save.state as unknown as GameState;
    (state as { schema: number }).schema = 8;
    for (const x of state.states) {
      if (!x.life) continue;
      const design = state.species[x.speciesIndex]!.design;
      for (const col of x.life.colonies) {
        const body = state.bodies.find((b) => b.id === col.bodyId)!;
        let storages = 0;
        let main: Body['sectors'][number] | null = null;
        for (const sec of body.sectors) {
          if (sec.owner !== x.id) continue;
          const s = (sec.buildings.storage ?? 0) + (sec.undergroundBuildings.storage ?? 0);
          storages += s;
          if (s > 0 && (!main || s > (main.buildings.storage ?? 0) + (main.undergroundBuildings.storage ?? 0))) main = sec;
        }
        if (!storages || !main) continue;
        const use = colonyFlows(state, x, col).liquidUse;
        const perTank = Math.floor((TANK_T * PROFILE_PERMILLE[tankProfile(design.solvent as Fluid, body.climate?.tempK ?? 0)]) / 1000);
        const tanks = Math.ceil((use * 24 * CAP_DAYS_PER_STORAGE * storages) / perTank);
        if (tanks > 0) main.buildings.tank = (main.buildings.tank ?? 0) + tanks;
      }
    }
    return save;
  },
  /**
   * v8 -> v9 (F5.0): states get the research system (species worlds only).
   * Starting knowledge is the species' new-game set plus a legacy grant for
   * every gated thing the colony already has (built solar/geothermal plants,
   * excavated underground slots), with their prerequisites: nothing that ran
   * before stops. The alloy recipe and rare mining are not granted (they were
   * never gated content an F4.1 colony depended on; refineries keep making
   * steel/wire). Colonies' power order gets the new 'lab' group last, and an
   * underground power building without a vertical port gets a compatibility
   * pylon in its sector (KI-0040 port rule, DEC-0033).
   */
  8: (save) => {
    const state = save.state as unknown as GameState;
    (state as { schema: number }).schema = 9;
    for (const x of state.states) {
      x.research = null;
      if (!x.life) continue;
      const grants = new Set<string>();
      let sunny = false;
      for (const col of x.life.colonies) {
        if (!col.powerOrder.includes('lab')) col.powerOrder.push('lab');
        const body = state.bodies.find((b) => b.id === col.bodyId)!;
        for (const sec of body.sectors) {
          if (sec.owner !== x.id) continue;
          if (sec.buildings.solar) sunny = true;
          if (sec.buildings.geothermal || sec.undergroundBuildings.geothermal) grants.add('B_GEOTHERMAL');
          if (sec.excavatedSlots > 0) grants.add('B_UNDERGROUND');
          const ub = sec.undergroundBuildings;
          const powered = ['geothermal', 'battery', 'mine', 'refinery', 'workshop'].some((b) => (ub as Record<string, number>)[b]);
          if (powered && !hasLayerPort(sec)) sec.buildings.pylon = (sec.buildings.pylon ?? 0) + 1;
        }
      }
      const done = new Set([...starterTechs(state, x, sunny), ...grants]);
      x.research = newResearch(closePrereqs(done), defaultFocus(state, x));
    }
    return save;
  },
  /**
   * 9 -> 10 (F5.1/F6.0): species worlds get placed building sites mirroring
   * their counts and deposit veins linking their sectors (no tonne moves:
   * deposits stay in the sectors, so mass is conserved by construction).
   * Vehicle records start empty (F6.0); legacy scouts stay units.
   */
  9: (save) => {
    const state = save.state as unknown as GameState;
    (state as { schema: number }).schema = 10;
    if (state.states.some((x) => x.life)) {
      syncAllSites(state);
      for (const b of state.bodies) buildVeins(state, b);
    }
    // F5.1-05: starting grants counted apart from researched technologies. A v9 save did not store
    // them: the species' starter set (same rule as world generation) intersected with what is known.
    for (const x of state.states) {
      const rs = x.research as (ResearchState & { granted?: string[] }) | null;
      if (!rs || rs.granted) continue;
      const sunny = state.bodies.some((b) => b.sectors.some((sec) => sec.owner === x.id && (sec.buildings.solar ?? 0) > 0));
      const start = new Set(starterTechs(state, x, sunny));
      rs.granted = rs.done.filter((id) => start.has(id));
    }
    return save;
  },
  /**
   * 10 -> 11 (F6.1-02): six job categories. The old 'industry' workers are split by the
   * positions their buildings open now (mines → mining, power plants → service, labs and
   * observatories → science, refineries/workshops/launch pads stay industry; largest
   * remainder): every person keeps exactly one job, none is created. Priority lists put the
   * new categories where 'industry' stood; manual shares split the same way. Logged labour
   * commands are rewritten alike, so a replay validates.
   */
  10: (save) => {
    const state = save.state as unknown as GameState;
    (state as { schema: number }).schema = 11;
    type Old = { food: number; industry: number; build: number; service: number };
    const parts = ['mining', 'industry', 'service', 'science'] as const;
    const groupOf: Partial<Record<string, (typeof parts)[number]>> = { mine: 'mining', refinery: 'industry', workshop: 'industry', launchpad: 'industry', solar: 'service', geothermal: 'service', biolab: 'science', techlab: 'science', observatory: 'science' };
    const W: Record<string, number> = { mine: 200, refinery: 250, workshop: 200, launchpad: 200, solar: 20, geothermal: 60, biolab: 100, techlab: 100, observatory: 80 };
    const split = (n: number, w: Record<(typeof parts)[number], number>): Record<(typeof parts)[number], number> => {
      const tot = parts.reduce((a, k) => a + w[k], 0);
      const out = { mining: 0, industry: 0, service: 0, science: 0 };
      if (tot === 0) return { ...out, industry: n };
      let left = n;
      for (const k of parts) left -= out[k] = Math.floor((n * w[k]) / tot);
      const rem = [...parts].sort((a, b) => ((n * w[b]) % tot) - ((n * w[a]) % tot) || parts.indexOf(a) - parts.indexOf(b));
      for (let i = 0; left > 0; i = (i + 1) % rem.length, left--) out[rem[i]!]++;
      return out;
    };
    // Colonies made by an older migration with today's newColony already have six jobs: left as they are.
    const newPriority = (p: string[]) => (p.includes('mining') ? p : p.flatMap((j) => (j === 'industry' ? ['mining', 'industry', 'science'] : [j])));
    const weights = new Map<string, Record<(typeof parts)[number], number>>();
    for (const x of state.states) {
      if (!x.life) continue;
      for (const col of x.life.colonies) {
        const body = state.bodies.find((b) => b.id === col.bodyId)!;
        const w = { mining: 0, industry: 0, service: 0, science: 0 };
        for (const sec of body.sectors) {
          if (sec.owner !== x.id) continue;
          for (const map of [sec.buildings, sec.undergroundBuildings])
            for (const b of BUILDING_TYPES) {
              const g = groupOf[b];
              if (g) w[g] += (map[b] ?? 0) * W[b]!;
            }
        }
        weights.set(`${x.id}:${col.bodyId}`, w);
        col.labor.priority = newPriority(col.labor.priority as string[]) as never;
        if ('mining' in col.jobs) continue;
        const o = col.jobs as unknown as Old;
        const sp = split(o.industry, w);
        col.jobs = { food: o.food, service: o.service + sp.service, mining: sp.mining, industry: sp.industry, build: o.build, science: sp.science };
        const sh = col.labor.shares as unknown as Old;
        const ss = split(sh.industry, w);
        col.labor.shares = { food: sh.food, service: sh.service + ss.service, mining: ss.mining, industry: ss.industry, build: sh.build, science: ss.science };
      }
    }
    for (const e of (save.log as { env: { issuer: unknown; cmd: Record<string, unknown> } }[]) ?? []) {
      const c = e.env.cmd;
      if (c.type !== 'setLabor') continue;
      if (Array.isArray(c.priority)) c.priority = newPriority(c.priority as string[]);
      if (c.shares && !('mining' in (c.shares as object))) {
        const sh = c.shares as Old;
        const ss = split(sh.industry, weights.get(`${String(e.env.issuer)}:${String(c.bodyId)}`) ?? { mining: 0, industry: 0, service: 0, science: 0 });
        c.shares = { food: sh.food, service: sh.service + ss.service, mining: ss.mining, industry: ss.industry, build: sh.build, science: ss.science };
      }
    }
    return save;
  },
  /** 11 -> 12 (KOMPLEKS-1): placed sites become modules of macro complexes, counts unchanged (macroMigration.ts). */
  11: (save) => {
    const state = save.state as unknown as GameState;
    (state as { schema: number }).schema = 12;
    migrateMacro(state);
    return save;
  },
  /**
   * 12 -> 13 (TERRAIN-1): new worlds carry a relief version and landforms. An existing world gets neither:
   * its bodies stay on the old profile, so ground, coast, craters, veins and buildings are where they were.
   */
  12: (save) => {
    (save.state as { schema: number }).schema = 13;
    return save;
  },
  /** 13 -> 14 (KOMPLEKS-2): see persist/k2Migration. */
  13: (save) => {
    migrateK2(save.state as GameState);
    return save;
  },
  /**
   * 14 -> 15 (KOMPLEKS-2.1): new worlds carry a geology version, vein shapes and an abundance setting. An existing
   * world gets none of them: every tonne, vein, scan, discovery and order is exactly where it was.
   */
  14: (save) => {
    (save.state as { schema: number }).schema = 15;
    return save;
  },
  /**
   * 15 -> 16 (KOMPLEKS-3): standing complexes get their builders' craft and race mark (raceMark.ts). Land never changed
   * hands in older versions, so the owner is the builder. Nothing else changes: units without a side look east.
   */
  15: (save) => {
    const state = save.state as GameState;
    (state as { schema: number }).schema = 16;
    stampIdentity(state);
    return save;
  },
  /**
   * 16 -> 17 (ENDÜSTRİ-1): five resource ids are added (none renamed or removed) and every vein states its ore.
   * An existing deposit keeps its tonnes as the main component at the usual grade, without further components, so
   * its mines dig exactly what they did. A vein that already has an ore is left alone (running it twice changes nothing).
   */
  16: (save) => {
    const state = save.state as GameState;
    (state as { schema: number }).schema = 17;
    for (const b of state.bodies) for (const v of b.veins ?? []) v.ore ??= plainOre(v.resource);
    return save;
  },
  /**
   * 17 -> 18 (ENDÜSTRİ-2): the rocky bodies of species worlds carry their geological traits (from the seed, as new worlds
   * compute them), so that the surroundings of a tile can be read. Stock, queues, deposits and plants stay as they were;
   * a stock without a quality is of the base quality. A body that has traits is left alone.
   */
  17: (save) => {
    const state = save.state as GameState;
    (state as { schema: number }).schema = 18;
    if (state.states.some((s) => s.life)) layTraits(state);
    return save;
  },
  /**
   * 18 -> 19 (ENDÜSTRİ-2.1): final orders and automation modes. An older colony has none: it stays automatic, and every
   * target, reserve, locked process, wish and queued vehicle is exactly where it was.
   */
  18: (save) => {
    (save.state as { schema: number }).schema = 19;
    return save;
  },
  /**
   * 19 -> 20 (ARAÇ-TASARIM-1): the shared design data. An old design states its data version and nothing else changes: no
   * class, place or people is invented for it, and a built vehicle or a queued order carries no material quality, which
   * reads as the figures it always had (DEC-0095).
   */
  19: (save) => {
    const s = save.state as { schema: number; states: { vehicles?: { blueprints: { schema?: number }[] } }[] };
    for (const st of s.states) for (const b of st.vehicles?.blueprints ?? []) b.schema = 2;
    s.schema = 20;
    return save;
  },
  /**
   * 20 -> 21 (ARAÇ-TASARIM-2): pieces and forms. An older design has none and keeps its plain shape; its version is stated.
   * Places of parts that could not be moved then (they were kept but never drawn) are dropped, so nothing on screen moves
   * now that they can (DEC-0099).
   */
  20: (save) => {
    type Old = { schema?: number; parts: Record<string, string>; place?: Record<string, unknown> };
    const s = save.state as unknown as { schema: number; states: { vehicles?: { blueprints: Old[] } }[]; units: { vehicle?: { look: Old } }[] };
    const still = (d: Old) => {
      for (const k of Object.keys(d.place ?? {})) if (!HABIT.has(d.parts[k] ?? '')) delete d.place![k];
      if (d.place && !Object.keys(d.place).length) delete d.place;
    };
    for (const st of s.states)
      for (const b of st.vehicles?.blueprints ?? []) {
        b.schema = 3;
        still(b);
      }
    for (const u of s.units) if (u.vehicle) still(u.vehicle.look);
    s.schema = 21;
    return save;
  },
  /**
   * 21 -> 22 (ARAÇ-TASARIM-3): vehicles and paid orders may say by which rules their figures are read (`fig`). Those from
   * before say nothing and keep the old ones, so no vehicle changes under its owner (DEC-0103). Only the version moves.
   */
  21: (save) => {
    (save.state as unknown as { schema: number }).schema = 22;
    return save;
  },
  /**
   * 22 -> 23 (LOJİSTİK-1, DEC-0109): the one stock of a colony is laid out over its stores (sim/stores `layOut`): what the
   * plants use in a day beside them, the rest in the depots by their size; what is more than they hold lies at the centre,
   * marked, and is worked off first. Tonnes and quality per class are exactly those of the save; orders keep what they hold,
   * vehicles their loads and tanks. A colony that has stores is left alone, so a second run changes nothing.
   */
  22: (save) => {
    migrateStores(save.state as GameState);
    (save.state as unknown as { schema: number }).schema = 23;
    return save;
  },
  /**
   * 23 -> 24 (LOJİSTİK-1.1, DEC-0111 to 0114): stock orders may name raw matter, a colony counts the idle hours of its
   * plants (`rest`), what its ways carry a day (`freight`) and the leave to buy carriers (`invest`), a load may wait for a
   * vehicle (`ride`), a vehicle may hold a way over several fuel depots (`legs`). All of it is absent in an older save, which
   * means what it meant before: only the version moves.
   */
  23: (save) => {
    (save.state as unknown as { schema: number }).schema = 24;
    return save;
  },
  /**
   * BİLİM-1 (DEC-0117, DEC-0119): technologies no longer work everywhere at once; what they did is built into plants. An older
   * save keeps every gain it had: all its plants (standing and on order) carry the equipment of its finished technologies. A
   * running project is finished at the price it was begun at; points, projects, queue and orders stay as they are.
   */
  24: (save) => {
    const state = save.state as unknown as GameState;
    (state as unknown as { schema: number }).schema = 25;
    for (const st of state.states) {
      const rs = st.research;
      if (!rs) continue;
      for (const x of rs.projects) {
        const was = COST_V24[x.tech];
        if (was && SCIENCE_POOLS.some((p) => (was[p] ?? 0) !== (TECH.get(x.tech)!.cost[p] ?? 0))) x.cost = { ...was };
      }
      equipAll(state, st, (f) => !BILIM2_FITS.has(f.id));
      const known = FITS.filter((f) => !f.flat && !BILIM2_FITS.has(f.id) && fitKnown(st, f));
      for (const col of st.life?.colonies ?? [])
        for (const o of col.orders) {
          const fits = o.kind === 'build' && o.complex !== undefined && o.module === undefined ? known.filter((f) => f.types.includes(o.building!)).map((f) => f.id) : [];
          if (fits.length) o.fits = sortFits(fits);
        }
    }
    return save;
  },
  /**
   * v25 -> v26 (BİLİM-2, DEC-0123): observatories see with instruments. Until now any of them reached every body; a state
   * that knows optics keeps that reach: its standing observatories come with the telescope it can build. What was seen,
   * tracked and mapped, the points and the running projects stay as they are; no order is given.
   */
  25: (save) => {
    const state = save.state as unknown as GameState;
    (state as unknown as { schema: number }).schema = 26;
    for (const st of state.states) {
      const f = FITS.find((x) => x.id === 'telescope')!;
      if (!fitKnown(st, f)) continue;
      for (const b of state.bodies) for (const s of b.sectors) if (s.owner === st.id) for (const c of s.macro ?? []) for (const m of c.modules) if (m.type === 'observatory') addFit(m, f.id);
    }
    return save;
  },
  // Preserve all older satellites and ephemerides without inventing a physical craft or fuel.
  26: (save) => {
    (save.state as { schema: number }).schema = 27;
    return save;
  },
  /**
   * v27 -> v28 (UZAY-ARAÇ-1, DEC-0128): the one probe order of a colony becomes an order of its space yard, or a ready craft
   * when it was finished. Work done, propellant, place and launch order stay as they were; nothing is paid or given back.
   */
  27: (save) => {
    const state = save.state as unknown as GameState;
    (state as unknown as { schema: number }).schema = 28;
    for (const st of state.states)
      for (const col of (st.life?.colonies ?? []) as (Colony & { probeOrder?: { sector: number; work: number; launch?: true; wait?: string } })[]) {
        const o = col.probeOrder;
        if (!o) continue;
        delete col.probeOrder;
        const base = { id: state.nextId++, sector: o.sector, ...(o.wait ? { wait: o.wait } : {}) };
        col.yard = o.work < 1200 ? { orders: [{ ...base, work: o.work, need: 1200 }], ready: [] } : { orders: [], ready: [{ ...base, fuelKg: 67_000, ...(o.launch ? { launch: true as const } : {}) }] };
      }
    return save;
  },
  /**
   * v28 -> v29 (UZAY-ARAÇ-1.1, DEC-0138): the ground of other bodies is seen tile by tile (`mapping`: tiles still being looked
   * at). What was on the map stays there, also what the old rule had opened at once; nothing is opened anew or closed.
   */
  28: (save) => {
    (save.state as unknown as { schema: number }).schema = 29;
    return save;
  },
  /**
   * v29 -> v30 (ASTEROİT-1, DEC-0140/0143): small bodies near the planets, craft that hold on to them and mine, and orders for
   * whole mining trips. All of it is new and optional: a world made before has no such bodies and gets none, its asteroids,
   * deposits and craft stay as they are.
   */
  29: (save) => {
    (save.state as unknown as { schema: number }).schema = 30;
    return save;
  },
  /**
   * v30 -> v31 (KOLONİ-1, DEC-0150/0151): settlements on other bodies: the camp of a tile, people and rations in a craft or packed
   * at a yard, orders for a whole settlement. All of it is new and optional: a world made before has none and gets none; its
   * claims, stores, people, craft on their way and mining trips stay as they are.
   */
  30: (save) => {
    (save.state as unknown as { schema: number }).schema = 31;
    return save;
  },
  /**
   * v31 -> v32 (KOLONİ-1.1, DEC-0153): one weight for life liquid. Until v31 the number in the stores of a settlement that lives in
   * kits was days of a person (3 kg each: what holds brought, cisterns took and people drank), under the name of tonnes. Such a
   * stock becomes the kilograms it always stood for: it lasts exactly as many days as before. Where pumps or tanks work, and in every
   * ordinary colony, the number was and stays tonnes. Home had paid a tonne for each portion that left; that is not given back.
   * Holds keep their portions. Craft on their way had left without the weight of their people and cabin stores: they finish the trip
   * they were reckoned for as they are (no `mass`), and are weighed at their next start. A body measured by a craft while an observatory
   * was still watching it along its arc had kept that arc, and such a save was refused: it is dropped, as the observatory itself does.
   */
  31: (save) => {
    const state = save.state as unknown as GameState;
    (state as unknown as { schema: number }).schema = 32;
    for (const st of state.states) for (const e of Object.values(st.sky ?? {})) if (e.level === 3) {
      delete e.since;
      delete e.ranged;
    }
    for (const st of state.states)
      for (const col of st.life?.colonies ?? []) {
        const own = state.bodies.find((b) => b.id === col.bodyId)?.sectors.filter((s) => s.owner === st.id) ?? [];
        if (!own.some((s) => s.camp) || own.some((s) => [s.buildings, s.undergroundBuildings].some((b) => b.pump || b.tank))) continue;
        const portions = col.liquid;
        col.liquid = 0;
        moveSolvent(col, portions * LIQUID_KG);
      }
    return save;
  },
};
/** Equipment that came with BİLİM-2: no save from before could have it. */
const BILIM2_FITS: ReadonlySet<string> = new Set(['telescope', 'infrared', 'radar', 'array']);
/** Prices of save version 24 where they differ from today's (running projects keep them). */
const COST_V24: Readonly<Record<string, Partial<SciencePoints>>> = {
  A_HUSBANDRY: { bio: 80 },
  A_SOLVENT: { bio: 80, tech: 20 },
  A_EXOBIO: { bio: 220 },
  B_GEO_SURVEY: { tech: 140 },
  B_DEEP_SURVEY: { tech: 200 },
  B_REFINING: { tech: 120 },
  B_ALLOYS: { tech: 150 },
  B_RARE: { tech: 260 },
  B_SEPARATION: { tech: 180 },
  B_STORAGE: { tech: 90 },
  B_PHOTOVOLTAIC: { tech: 110 },
  B_LOGISTICS: { tech: 90, bio: 10 },
  B_MATERIALS: { tech: 220 },
  B_PROPELLANT: { tech: 300, bio: 60 },
  C_CELESTIAL: { space: 150 },
  C_INSTRUMENTS: { space: 60, tech: 60 },
  C_ASTRONOMY: { space: 220 },
  C_VEHICLES: { tech: 90, space: 20 },
  C_FLIGHT: { space: 200, tech: 150 },
};

/** Split an F2.1 global life stock into per-body colonies, keeping the totals exactly (largest remainder by population). */
export function migrateLife(state: Pick<GameState, 'bodies'>, stateId: number, old: { food: number; liquid: number; health: number }): { colonies: Colony[]; crisis: 'prevent' } {
  const pops: { bodyId: number; pop: number }[] = [];
  for (const b of state.bodies) {
    let pop = 0;
    let owned = false;
    for (const sec of b.sectors)
      if (sec.owner === stateId) {
        owned = true;
        pop += sec.population;
      }
    if (owned) pops.push({ bodyId: b.id, pop });
  }
  const colonies = pops.map((p) => ({ ...newColony(p.bodyId), health: Math.max(0, Math.min(1000, old.health)) }));
  if (colonies.length === 0) return { colonies, crisis: 'prevent' };
  const total = pops.reduce((a, p) => a + p.pop, 0);
  const weights = total === 0 ? pops.map((_, i) => (i === 0 ? 1 : 0)) : pops.map((p) => p.pop);
  const wsum = weights.reduce((a, w) => a + w, 0);
  for (const key of ['food', 'liquid'] as const) {
    const amount = Math.max(0, old[key]);
    const parts = weights.map((w, i) => ({ i, base: Math.floor((amount * w) / wsum), rem: (amount * w) % wsum }));
    let left = amount - parts.reduce((a, p) => a + p.base, 0);
    for (const p of [...parts].sort((a, b) => b.rem - a.rem || a.i - b.i)) {
      if (left <= 0) break;
      p.base++;
      left--;
    }
    for (const p of parts) colonies[p.i]![key] = p.base;
  }
  return { colonies, crisis: 'prevent' };
}

/** The neutral default species as schema 4 stored it (v1 design); migration 4 -> 5 converts it to DEFAULT_SPECIES. */
const DEFAULT_SPECIES_V1 = {
  name: 'Yerliler',
  color: '#4fc3f7',
  biochem: 'carbon',
  solvent: 'water',
  metabolism: 'heterotroph',
  habitat: 'terrestrial',
  anatomy: { body: 'bilateral', locomotion: 'legs', manipulator: 'hands', covering: 'skin', senses: 'eyes' },
  traits: [],
  pointBudget: true,
  fantasy: false,
};

export class SaveError extends Error {
  constructor(
    readonly code: 'parse' | 'format' | 'version-newer' | 'version-invalid' | 'migration-missing' | 'integrity' | 'invalid-state',
    message: string,
  ) {
    super(message);
    this.name = 'SaveError';
  }
}

export function createSave(state: GameState, log: readonly LogEntry[]): string {
  const save: SaveFile = { format: SAVE_FORMAT, version: SAVE_VERSION, tick: state.tick, stateHash: canonicalHash(state), state, log: [...log] };
  return canonicalize(save);
}

export interface LoadOptions {
  currentVersion?: number;
  migrations?: Readonly<Record<number, Migration>>;
  /** Validate the state structure for the current version (default true). */
  validate?: boolean;
}

export function loadSave(text: string, opts: LoadOptions = {}): { state: GameState; log: LogEntry[]; migratedFrom: number } {
  const current = opts.currentVersion ?? SAVE_VERSION;
  const migrations = opts.migrations ?? MIGRATIONS;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new SaveError('parse', `save is not valid JSON: ${(err as Error).message}`);
  }
  if (typeof raw !== 'object' || raw === null || (raw as Record<string, unknown>).format !== SAVE_FORMAT) throw new SaveError('format', 'not a GENESIS save file');
  let save = raw as Record<string, unknown>;
  const version = save.version;
  if (!Number.isSafeInteger(version) || (version as number) < 1) throw new SaveError('version-invalid', `invalid save version ${String(version)}`);
  if ((version as number) > current) throw new SaveError('version-newer', `save version ${String(version)} is newer than supported version ${current}`);

  // Integrity check on the state exactly as stored, before any migration.
  if (typeof save.stateHash !== 'string' || canonicalHash(save.state) !== save.stateHash) throw new SaveError('integrity', 'state hash mismatch: save is corrupted or was modified');

  for (let v = version as number; v < current; v++) {
    const m = migrations[v];
    if (!m) throw new SaveError('migration-missing', `no migration from save version ${v} to ${v + 1}`);
    try {
      save = m(structuredClone(save));
    } catch (err) {
      throw new SaveError('invalid-state', `migration ${v} -> ${v + 1} failed: ${(err as Error).message}`);
    }
    save.version = v + 1;
  }

  if (opts.validate !== false) {
    const errors = validateState(save.state);
    if (errors.length) throw new SaveError('invalid-state', `invalid state: ${errors.slice(0, 5).join('; ')}`);
  }
  if (!Array.isArray(save.log)) throw new SaveError('invalid-state', 'log must be an array');
  return { state: save.state as GameState, log: save.log as LogEntry[], migratedFrom: version as number };
}
