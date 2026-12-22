import { buildPreview } from '../src/sim/economy';
// F2.0-03..05: species model, species <-> homeworld compatibility, seeded AI
// species and their start bodies, gameplay effects, save/protocol isolation.
import { describe, expect, it } from 'vitest';
import { createWorld, validateConfig } from '../src/sim/worldgen';
import { Session, replay, hashState } from '../src/sim/session';
import {
  BIOCHEM_SOLVENTS,
  BIOCHEMS,
  comfortBand,
  DEFAULT_SPECIES,
  HABITATS,
  METABOLISMS,
  POINT_BUDGET,
  pointsUsed,
  SOLVENT_LIQUID_K,
  SOLVENTS,
  NEUTRAL_EFFECTS,
  speciesEffects,
  validateSpecies,
  type SpeciesDesign,
} from '../src/sim/species';
import { assess, deriveClimate, habitableSector, targetTempK } from '../src/sim/environment';
import { placeAiSpecies, randomSpecies, StartGenerationError } from '../src/sim/startgen';
import { blockedReason, blockedText, buildCost, excavateCost, populationLoss } from '../src/sim/speciesRules';
import { BUILD_COST, EXCAVATE_COST } from '../src/sim/constants';
import { validateCommand } from '../src/sim/commands';
import { seedRng } from '../src/sim/rng';
import { createSave, loadSave, SAVE_VERSION } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState, publicPart } from '../src/net/view';
import { canonicalHash } from '../src/sim/canonical';
import type { Body, GameState } from '../src/sim/types';
import { deleteTemplate, listTemplates, loadTemplate, parseTemplate, saveTemplate, serializeTemplate, TemplateError } from '../src/persist/speciesTemplate';
import { testConfig } from './helpers';

const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const fins = { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 2 };
const wings = { ...DEFAULT_SPECIES.anatomy, wings: 2 };
const homeOf = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;
const bodyOf = (s: GameState, stateIndex: number) => s.bodies.find((b) => b.id === s.species[s.states[stateIndex]!.speciesIndex]!.homeBodyId)!;

/** Every valid (biochem, solvent, habitat, metabolism) combination. */
function allCombos(): SpeciesDesign[] {
  const out: SpeciesDesign[] = [];
  for (const biochem of BIOCHEMS)
    for (const solvent of BIOCHEM_SOLVENTS[biochem])
      for (const habitat of HABITATS)
        for (const metabolism of METABOLISMS) {
          if (habitat === 'subterranean' && metabolism === 'phototroph') continue;
          out.push(sp({ biochem, solvent, habitat, metabolism, anatomy: habitat === 'aquatic' ? fins : { ...DEFAULT_SPECIES.anatomy, digger: habitat === 'subterranean' } }));
        }
  return out;
}

describe('species model (F2.0-03)', () => {
  it('the neutral default is valid and leaves every effect at its base value', () => {
    expect(validateSpecies(DEFAULT_SPECIES)).toEqual({ errors: [], warnings: [] });
    expect(speciesEffects(DEFAULT_SPECIES)).toEqual(NEUTRAL_EFFECTS);
    expect(pointsUsed(DEFAULT_SPECIES)).toBe(0);
  });

  it('rejects incompatible biochemistry x solvent, photosynthesis underground, fins on land, budget and trait conflicts, fantasy', () => {
    const errs = (d: unknown) => validateSpecies(d).errors.join(' | ');
    expect(errs(sp({ biochem: 'silicon', solvent: 'water' }))).toMatch(/uyumsuz/);
    expect(errs(sp({ biochem: 'boron', solvent: 'formamide' }))).toMatch(/uyumsuz/);
    expect(errs(sp({ metabolism: 'phototroph', habitat: 'subterranean' }))).toMatch(/ışıkla beslenemez/);
    expect(errs(sp({ anatomy: fins }))).toMatch(/karada yürüyebilmeli/);
    expect(errs(sp({ traits: ['hardy', 'nimble', 'industrious', 'adaptable'] }))).toMatch(/bütçesi aşıldı: 8\/6/);
    expect(validateSpecies(sp({ traits: ['hardy', 'nimble', 'industrious', 'adaptable'], pointBudget: false })).errors).toEqual([]);
    expect(validateSpecies(sp({ traits: ['hardy', 'nimble', 'industrious', 'adaptable'], pointBudget: false })).warnings.join()).toMatch(/dengesiz/);
    expect(errs(sp({ traits: ['hardy', 'fragile'] }))).toMatch(/birlikte seçilemez/);
    expect(errs(sp({ traits: ['hardy', 'hardy'] }))).toMatch(/iki kez/);
    expect(errs(sp({ traits: ['a', 'b', 'c', 'd', 'e'] }))).toMatch(/en fazla 4/);
    expect(errs({ ...sp(), fantasy: true })).toMatch(/fantastik/);
    expect(errs({ ...sp(), biochem: 'synthetic' })).toMatch(/bilinmeyen biyokimya/);
    expect(errs({ ...sp(), anatomy: { ...DEFAULT_SPECIES.anatomy, extra: 'x' } })).toMatch(/bilinmeyen anatomi alanı/);
    expect(errs({ ...sp(), color: 'red' })).toMatch(/renk/);
    expect(errs(null)).toMatch(/nesne/);
    // Negative points pay for positive ones within the budget.
    expect(validateSpecies(sp({ traits: ['hardy', 'nimble', 'industrious', 'sensitive'] })).errors).toEqual([]);
    expect(pointsUsed(sp({ traits: ['hardy', 'nimble', 'industrious', 'sensitive'] }))).toBe(POINT_BUDGET - 2);
  });

  it('speculative chemistries are allowed with a warning; wings are locomotion and do not change the habitat', () => {
    for (const b of ['silicon', 'carbonSilicon', 'boron'] as const) {
      const v = validateSpecies(sp({ biochem: b, solvent: 'ammonia' }));
      expect(v.errors).toEqual([]);
      expect(v.warnings.join()).toMatch(/spekülatif/);
    }
    const winged = sp({ anatomy: wings });
    expect(validateSpecies(winged).errors).toEqual([]);
    expect(winged.habitat).toBe('terrestrial');
  });

  it('effects add up from anatomy and traits and are clamped', () => {
    const radial = { ...DEFAULT_SPECIES.anatomy, plan: 'radial' as const, head: 'none' as const, tail: 'none' as const, eyes: 3, arms: 3, legs: 4 };
    const e = speciesEffects(sp({ anatomy: { ...radial, manipulator: 'grasping', covering: 'shell' }, traits: ['hardy', 'adaptable'] }));
    expect(e.resilience).toBe(100 + 150 + 150);
    expect(e.perception).toBe(850); // no head
    expect(e.mobility).toBe(1000 - 100 - 100);
    expect(e.buildCost).toBe(900);
    expect(e.toleranceK).toBe(15);
    const slow = speciesEffects(sp({ anatomy: { ...radial, legs: 0, tentacles: 4, covering: 'shell' }, traits: ['sluggish'], pointBudget: false }));
    expect(slow.mobility).toBe(600); // 1000-100-100-100-150 = 550, clamped
  });
});

describe('climate and compatibility (F2.0-04)', () => {
  it('every valid species gets a homeworld in its comfort band with its own liquid and life of its biochemistry', () => {
    for (const d of allCombos()) {
      const w = createWorld(testConfig({ seed: `fit-${d.biochem}-${d.solvent}`, species: d }));
      const home = homeOf(w);
      const c = home.climate!;
      const [lo, hi] = comfortBand(d);
      expect(c.tempK, `${d.biochem}/${d.solvent}`).toBeGreaterThanOrEqual(lo);
      expect(c.tempK).toBeLessThanOrEqual(hi);
      expect(c.liquid).toBe(d.solvent);
      expect(c.life).toBe(d.biochem);
      const a = assess(d, home, c);
      expect(a.blocking, `${d.biochem}/${d.solvent}/${d.habitat}/${d.metabolism}`).toEqual([]);
      expect(a.habitability).toBeGreaterThan(0);
      // The player starts on livable sectors.
      const mine = home.sectors.filter((s) => s.owner === w.states[0]!.id && s.population > 0);
      expect(mine.length).toBeGreaterThan(0);
      for (const s of mine) expect(habitableSector(d, home, s.elevationM)).toBe(true);
    }
  });

  it('homeworlds differ: a methane species gets a cold world, a formamide species a hot one (not Earth for everyone)', () => {
    const temp = (solvent: 'water' | 'methane' | 'formamide' | 'ammonia', biochem: 'carbon' | 'silicon' = 'carbon') => homeOf(createWorld(testConfig({ seed: 'diff', species: sp({ solvent, biochem }) }))).climate!.tempK;
    const methane = temp('methane', 'silicon');
    const ammonia = temp('ammonia');
    const water = temp('water');
    const formamide = temp('formamide');
    expect(methane).toBeLessThan(ammonia);
    expect(ammonia).toBeLessThan(water);
    expect(water).toBeLessThan(formamide);
    expect(methane).toBeLessThanOrEqual(SOLVENT_LIQUID_K.methane[1]);
    expect(targetTempK(sp({ solvent: 'methane', biochem: 'silicon' }))).toBe(methane);
  });

  it('assessment explains incompatibility instead of silently allowing it', () => {
    const w = createWorld(testConfig({ seed: 'assess' }));
    const home = homeOf(w);
    const cold = sp({ biochem: 'silicon', solvent: 'methane' });
    const a = assess(cold, home, home.climate);
    expect(a.blocking.join()).toMatch(/sıvı değil|metan/);
    expect(a.habitability).toBe(0);
    expect(a.difficulty).toBe('çok zor');
    const airless = { ...home.climate!, pressureMbar: 0 };
    expect(assess(DEFAULT_SPECIES, home, airless).blocking.join()).toMatch(/atmosfer yok/);
    const gas = w.bodies.find((b) => b.surfaceKind === 'gas');
    if (gas) expect(assess(DEFAULT_SPECIES, gas, gas.climate).blocking).toEqual(['katı yüzey yok']);
    // Food depends on metabolism; risks are explained.
    const ok = assess(DEFAULT_SPECIES, home, home.climate);
    expect(ok.foodSources.length).toBeGreaterThan(0);
    expect(['kolay', 'orta', 'zor', 'çok zor']).toContain(ok.difficulty);
  });

  it("a 'challenge' homeworld is not fitted (explicit opt-in, F4.0-01); the world is still created", () => {
    const d = sp({ biochem: 'silicon', solvent: 'methane' });
    const w = createWorld(testConfig({ seed: 'rand-home', species: d, homeworld: 'challenge' }));
    const home = homeOf(w);
    const a = assess(d, home, home.climate);
    // An unfitted home for a methane species is almost surely hostile: the game starts anyway, with the minimum population, and the summary says why.
    expect(a.blocking.length).toBeGreaterThan(0);
    expect(w.states[0]!.id).toBeDefined();
    expect(home.sectors.some((s) => s.owner === w.states[0]!.id && s.population > 0)).toBe(true);
  });

  it('classic worlds (no pregame species) keep Earth-like water/carbon homes and default species for every state', () => {
    const w = createWorld(testConfig({ seed: 'classic', stateCount: 3 }));
    expect(w.species).toHaveLength(1);
    expect(w.species[0]!.origin).toBe('default');
    expect(w.states.map((s) => s.speciesIndex)).toEqual([0, 0, 0]);
    expect(homeOf(w).climate!.liquid).toBe('water');
    expect(homeOf(w).climate!.life).toBe('carbon');
    for (const b of w.bodies) {
      if (b.kind === 'star') expect(b.climate).toBeNull();
      else expect(b.climate).not.toBeNull();
      if (b.id !== w.homeBodyId) expect(b.climate?.life ?? null).toBeNull();
    }
  });

  it('a body with a sea but no atmosphere has no liquid', () => {
    const w = createWorld(testConfig({ seed: 'liq' }));
    const home = homeOf(w);
    const c = deriveClimate({ ...home, atmosphereKm: 0 }, w.bodies);
    expect(c!.liquid).toBeNull();
    expect(c!.pressureMbar).toBe(0);
  });
});

describe('AI species and start bodies (F2.0-05)', () => {
  it('same seed -> same species, planet and AI starts; different seed -> different', () => {
    const cfg = testConfig({ seed: 'ai-det', stateCount: 4, species: sp({ biochem: 'carbon', solvent: 'ammonia' }) });
    const a = createWorld(cfg);
    const b = createWorld(structuredClone(cfg));
    expect(canonicalHash(a)).toBe(canonicalHash(b));
    expect(a.species).toEqual(b.species);
    const c = createWorld({ ...cfg, seed: 'ai-det-2' });
    expect(canonicalHash(c)).not.toBe(canonicalHash(a));
  });

  it('AI species are valid and never start on a body they cannot live on (many seeds)', () => {
    let fallbacks = 0;
    let offHome = 0;
    for (let i = 0; i < 40; i++) {
      const d = allCombos()[(i * 7) % allCombos().length]!;
      const w = createWorld(testConfig({ seed: `ai-${i}`, stateCount: 4, species: d, maxMoonsPerPlanet: 2 }));
      expect(w.species).toHaveLength(4);
      for (let s = 1; s < 4; s++) {
        const rec = w.species[w.states[s]!.speciesIndex]!;
        expect(rec.origin).toBe('ai');
        expect(validateSpecies(rec.design).errors).toEqual([]);
        const body = bodyOf(w, s);
        expect(assess(rec.design, body, body.climate).blocking, `seed ai-${i} state ${s}`).toEqual([]);
        expect(body.sectors.some((x) => x.owner === w.states[s]!.id && x.population > 0)).toBe(true);
        if (body.id === w.homeBodyId) fallbacks++;
        else {
          offHome++;
          expect(body.climate!.life).toBe(rec.design.biochem);
        }
      }
      expect(validateState(w)).toEqual([]);
    }
    expect(offHome).toBeGreaterThan(0);
    expect(fallbacks + offHome).toBe(120);
  });

  it('falls back to the home planet when no other body fits, and fails with an explicit error when nothing fits', () => {
    const w = createWorld(testConfig({ seed: 'fb', species: sp() }));
    const home = homeOf(w);
    const p = placeAiSpecies(seedRng('x', 'ai-species'), [], home, '#ff0000');
    expect(p.fallback).toBe(true);
    expect(p.body).toBe(home);
    expect(assess(p.design, home, home.climate).blocking).toEqual([]);
    const dead: Body = { ...home, climate: { ...home.climate!, liquid: null } };
    expect(() => placeAiSpecies(seedRng('x', 'ai-species'), [], dead, '#ff0000')).toThrow(StartGenerationError);
  });

  it('random species always validate', () => {
    const rng = seedRng('rs', 'ai-species');
    for (let i = 0; i < 300; i++) {
      const solvent = SOLVENTS[i % 4]!;
      expect(validateSpecies(randomSpecies(rng, solvent, '#123456')).errors).toEqual([]);
    }
  });

  it('config validation rejects an invalid species or homeworld option', () => {
    expect(validateConfig(testConfig({ species: sp({ biochem: 'silicon', solvent: 'water' }) })).join()).toMatch(/species: /);
    expect(validateConfig({ ...testConfig(), homeworld: 'earth' as never }).join()).toMatch(/homeworld/);
  });
});

describe('species effects in the simulation (F2.0-03)', () => {
  it('aquatic units swim but cannot walk; winged units fly over seas with an atmosphere', () => {
    const w = createWorld(testConfig({ seed: 'eff' }));
    const home = homeOf(w);
    const ocean = home.sectors.find((s) => s.elevationM < home.seaLevelM)!;
    const land = home.sectors.find((s) => s.elevationM >= home.seaLevelM)!;
    const fish = sp({ habitat: 'aquatic', anatomy: fins });
    expect(blockedReason(fish, home, ocean)).toBeNull();
    expect(blockedReason(fish, home, land)).toMatch(/^shore at/);
    expect(blockedReason(DEFAULT_SPECIES, home, ocean)).toMatch(/^ocean at/);
    const bird = sp({ anatomy: wings });
    expect(blockedReason(bird, home, ocean)).toBeNull();
    expect(blockedReason(bird, { ...home, atmosphereKm: 0 }, ocean)).toMatch(/^ocean at/);
    // F2.1-01: amphibious needs a swimming body for liquid and a walking body for land.
    expect(blockedReason(sp({ habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, tail: 'fluke' } }), home, ocean)).toBeNull();
    expect(blockedReason(sp({ habitat: 'amphibious' }), home, ocean)).toMatch(/^swim at/);
    expect(blockedReason(sp({ habitat: 'amphibious', anatomy: fins }), home, land)).toMatch(/^land at/);
    expect(blockedText(blockedReason(sp({ habitat: 'amphibious', anatomy: fins }), home, land)!)).toMatch(/yalnızca yüzgeç yetmez/);
    // An aquatic species never leaves the liquid, even with legs and wings.
    const walkingFish = sp({ habitat: 'aquatic', anatomy: { ...fins, legs: 4, wings: 2 } });
    expect(validateSpecies(walkingFish).warnings.join()).toMatch(/karaya çıkamaz/);
    expect(blockedReason(walkingFish, home, land)).toMatch(/^shore at/);
  });

  it('an aquatic species lives, builds and moves in the sea in a real world', () => {
    const fish = sp({ habitat: 'aquatic', anatomy: fins });
    const w = createWorld(testConfig({ seed: 'sea', species: fish }));
    const home = homeOf(w);
    const me = w.states[0]!.id;
    const mine = home.sectors.filter((s) => s.owner === me && s.population > 0);
    expect(mine.length).toBeGreaterThan(0);
    for (const s of mine) expect(s.elevationM).toBeLessThan(home.seaLevelM);
    const sec = mine.find((q) => buildPreview(w, me, home.id, q.index, 'farm').plan?.op === 'module')!;
    expect(validateCommand(w, { issuer: me, cmd: { type: 'build', bodyId: home.id, sector: sec.index, building: 'farm' } })).toEqual({ ok: true });
    const landOwned = home.sectors.find((s) => s.owner === me && s.elevationM >= home.seaLevelM);
    if (landOwned) expect(validateCommand(w, { issuer: me, cmd: { type: 'build', bodyId: home.id, sector: landOwned.index, building: 'farm' } }).ok).toBe(false);
    // Its ground units stay in the sea.
    const u = w.units.find((x) => x.owner === me && x.kind === 'ground')!;
    const target = home.sectors.find((s) => s.elevationM >= home.seaLevelM)!;
    expect(validateCommand(w, { issuer: me, cmd: { type: 'moveUnit', unitId: u.id, targetAngle: (target.index + 0.5) / home.sectors.length } }).ok).toBe(false);
    const farms = sec.buildings.farm ?? 0;
    const s = new Session(w);
    s.submit({ issuer: me, cmd: { type: 'build', bodyId: home.id, sector: sec.index, building: 'farm' } });
    s.tick();
    // F4.0-06: a species world queues a work order; the farm stands once the work is done.
    const col = s.state.states[0]!.life!.colonies.find((c) => c.bodyId === home.id)!;
    expect(col.orders).toHaveLength(1);
    for (let i = 0; i < 5 * 1440 && col.orders.length; i++) s.tick();
    expect(col.orders).toHaveLength(0);
    expect(s.state.bodies.find((b) => b.id === home.id)!.sectors[sec.index]!.buildings.farm).toBe(farms + 2); // one standard module (KOMPLEKS-1)
  });

  it('build cost, excavation cost, impact losses and unit speed follow the species', () => {
    const cheap = sp({ anatomy: { ...DEFAULT_SPECIES.anatomy, manipulator: 'grasping' }, traits: ['industrious'] });
    for (const [res, v] of Object.entries(BUILD_COST.farm)) expect(buildCost(cheap, 'farm')[res as 'iron']).toBe(Math.ceil((v * 800) / 1000));
    expect(buildCost(DEFAULT_SPECIES, 'farm')).toBe(BUILD_COST.farm);
    const digger = sp({ habitat: 'subterranean' });
    for (const [res, v] of Object.entries(EXCAVATE_COST)) expect(excavateCost(digger)[res as 'iron']).toBe(Math.ceil((v * 500) / 1000));
    const claws = sp({ anatomy: { ...DEFAULT_SPECIES.anatomy, digger: true } });
    for (const [res, v] of Object.entries(EXCAVATE_COST)) expect(excavateCost(claws)[res as 'iron']).toBe(Math.ceil((v * 700) / 1000));
    expect(excavateCost(DEFAULT_SPECIES)).toBe(EXCAVATE_COST);
    expect(populationLoss(10000, 300, DEFAULT_SPECIES)).toBe(3000);
    expect(populationLoss(10000, 300, sp({ traits: ['hardy'] }))).toBe(2550);
    expect(populationLoss(10000, 300, sp({ traits: ['fragile'] }))).toBe(3450);
    const fast = createWorld(testConfig({ seed: 'spd', species: sp({ traits: ['nimble'] }) }));
    const base = createWorld(testConfig({ seed: 'spd', species: sp() }));
    const g = (s: GameState) => s.units.find((u) => u.owner === s.states[0]!.id && u.kind === 'ground')!.speed;
    expect(g(fast)).toBeCloseTo(g(base) * 1.15, 9);
  });

  it('species worlds replay and save/load hash-identically', () => {
    const cfg = testConfig({ seed: 'sp-replay', stateCount: 3, meteorsPerDay: 200, species: sp({ biochem: 'carbon', solvent: 'ammonia', traits: ['hardy', 'nimble'] }) });
    const s = new Session(createWorld(cfg));
    const me = s.state.states[0]!.id;
    const u = s.state.units.find((x) => x.owner === me && x.kind === 'ground')!;
    s.run(30);
    s.submit({ issuer: me, cmd: { type: 'moveUnit', unitId: u.id, targetAngle: u.angle + 0.05 } });
    s.run(200);
    const r = replay(cfg, s.log, s.state.tick);
    expect(hashState(r)).toBe(s.hash());
    const loaded = loadSave(createSave(s.state, s.log));
    expect(loaded.migratedFrom).toBe(SAVE_VERSION);
    expect(hashState(loaded.state)).toBe(s.hash());
    const cont = new Session(loaded.state, loaded.log);
    cont.run(100);
    s.run(100);
    expect(cont.hash()).toBe(s.hash());
  });

  it('save validation rejects a corrupted species or climate', () => {
    const w = createWorld(testConfig({ seed: 'bad', species: sp() }));
    const bad1 = structuredClone(w);
    (bad1.species[0]!.design as { biochem: string }).biochem = 'synthetic';
    expect(validateState(bad1).join()).toMatch(/species/);
    const bad2 = structuredClone(w);
    bad2.states[0]!.speciesIndex = 9;
    expect(validateState(bad2).length).toBeGreaterThan(0);
    const bad3 = structuredClone(w);
    (homeOf(bad3).climate as { liquid: string }).liquid = 'lava';
    expect(validateState(bad3).length).toBeGreaterThan(0);
  });
});

describe('knowledge isolation (F2.0-05, GEN-KNOW)', () => {
  it("a viewer sees only its own species and life on bodies where it is present; the public part is viewer-independent", () => {
    const w = createWorld(testConfig({ seed: 'iso', stateCount: 3, species: sp() }));
    const v0 = projectState(w, w.states[0]!.id);
    const v1 = projectState(w, w.states[1]!.id);
    expect(v0.species[0]).not.toBeNull();
    expect(v0.species.filter((x) => x !== null)).toHaveLength(1);
    expect(v1.species[0]).toBeNull();
    expect(v1.species[w.states[1]!.speciesIndex]).not.toBeNull();
    const aiHome = bodyOf(w, 1);
    if (aiHome.id !== w.homeBodyId) {
      // F5.0-07: an undetected body has no climate in the projection at all (was: climate without life).
      // F5.1-01: an unexplored body is not in `bodies` at all (only a level-limited sky entry, if detected).
      expect(v0.bodies.find((b) => b.id === aiHome.id)).toBeUndefined();
      expect(v1.bodies.find((b) => b.id === aiHome.id)!.climate!.life).toBe(w.species[1]!.design.biochem);
    }
    expect(canonicalHash(publicPart(v0))).toBe(canonicalHash(publicPart(v1)));
  });
});

describe('species templates (F2.0-06)', () => {
  class MemStore {
    m = new Map<string, string>();
    getItem(k: string) {
      return this.m.get(k) ?? null;
    }
    setItem(k: string, v: string) {
      this.m.set(k, v);
    }
    removeItem(k: string) {
      this.m.delete(k);
    }
    get length() {
      return this.m.size;
    }
    key(i: number) {
      return [...this.m.keys()][i] ?? null;
    }
  }

  it('round-trips a design (biology, anatomy, traits, appearance) byte-identically', () => {
    const d = sp({ name: 'Kum', color: '#a0b0c0', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', metabolism: 'chemotroph', anatomy: { plan: 'segmented', size: 'small', covering: 'scales', head: 'elongated', senses: 'echolocation', eyes: 2, manipulator: 'grasping', arms: 0, legs: 4, fins: 0, wings: 0, tentacles: 2, digger: false, tail: 'long' }, traits: ['frugal'] });
    const text = serializeTemplate(d);
    expect(parseTemplate(text)).toEqual(d);
    expect(serializeTemplate(parseTemplate(text))).toBe(text);
    const store = new MemStore();
    store.setItem('genesis.save.x', 'unrelated');
    saveTemplate(store, 'Kum', d);
    saveTemplate(store, 'Alfa', DEFAULT_SPECIES);
    expect(listTemplates(store)).toEqual(['Alfa', 'Kum']);
    expect(loadTemplate(store, 'Kum')).toEqual(d);
    deleteTemplate(store, 'Kum');
    expect(listTemplates(store)).toEqual(['Alfa']);
    // A loaded template starts the same world as the original design.
    expect(canonicalHash(createWorld(testConfig({ seed: 'tpl', species: parseTemplate(text) })))).toBe(canonicalHash(createWorld(testConfig({ seed: 'tpl', species: d }))));
  });

  it('rejects corrupt, foreign, newer, invalid or tampered templates with a reason', () => {
    const good = JSON.parse(serializeTemplate(DEFAULT_SPECIES)) as Record<string, unknown>;
    const code = (text: string) => {
      try {
        parseTemplate(text);
        return 'ok';
      } catch (e) {
        expect(e).toBeInstanceOf(TemplateError);
        return (e as TemplateError).code;
      }
    };
    expect(code('{not json')).toBe('parse');
    expect(code(JSON.stringify({ ...good, format: 'genesis-save' }))).toBe('format');
    expect(code(JSON.stringify({ ...good, version: 4 }))).toBe('version-newer');
    expect(code(JSON.stringify({ ...good, version: 0 }))).toBe('version-invalid');
    expect(code(JSON.stringify({ ...good, design: null }))).toBe('invalid');
    const d = good.design as Record<string, unknown>;
    expect(code(JSON.stringify({ ...good, design: { ...d, biochem: 'silicon', solvent: 'water' } }))).toBe('invalid');
    expect(code(JSON.stringify({ ...good, design: { ...d, traits: ['hardy', 'nimble', 'industrious', 'adaptable'] } }))).toBe('invalid');
    expect(code(JSON.stringify({ ...good, design: { ...d, fantasy: true } }))).toBe('invalid');
    expect(code(JSON.stringify({ ...good, design: { ...d, evil: 1 } }))).toBe('invalid');
    const { anatomy: _a, ...noAnatomy } = d;
    expect(code(JSON.stringify({ ...good, design: noAnatomy }))).toBe('invalid');
    expect(code(JSON.stringify(good))).toBe('ok');
    expect(() => serializeTemplate(sp({ biochem: 'silicon', solvent: 'water' }))).toThrow(TemplateError);
    const store = new MemStore();
    store.setItem('genesis.species.bozuk', '{"format":"genesis-species","version":1,"design":{"name":""}}');
    expect(() => loadTemplate(store, 'bozuk')).toThrow(TemplateError);
    expect(() => loadTemplate(store, 'yok')).toThrow(/bulunamadı/);
    expect(() => saveTemplate(store, '  ', DEFAULT_SPECIES)).toThrow(TemplateError);
  });
});
