// F2.1-01/05/06: species model v2, AI compatibility, agricultural start,
// food/life-liquid loop, flora, exploration knowledge, saves v3/v4 -> v5.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  BIOCHEM_EFFECTS,
  BODY_PLANS,
  COUNT_SLOTS,
  DEFAULT_SPECIES,
  HABITATS,
  isDesignV1,
  locomotion,
  PLAN_LIMITS,
  pointsUsed,
  SOLVENT_EFFECTS,
  SOLVENTS,
  speciesEffects,
  upgradeDesign,
  validateSpecies,
  type DesignV1,
  type SpeciesDesign,
} from '../src/sim/species';
import { placeAiSpecies, randomSpecies } from '../src/sim/startgen';
import { assess } from '../src/sim/environment';
import { createWorld } from '../src/sim/worldgen';
import { seedRng } from '../src/sim/rng';
import { Session } from '../src/sim/session';
import { validateCommand } from '../src/sim/commands';
import { lifeFlows } from '../src/sim/life';
import { floraCap } from '../src/sim/biosphere';
import { isKnown } from '../src/sim/explore';
import { createSave, loadSave, SAVE_VERSION } from '../src/persist/save';
import { parseTemplate } from '../src/persist/speciesTemplate';
import { projectState } from '../src/net/view';
import { canonicalHash } from '../src/sim/canonical';
import { sectorOf } from '../src/sim/coords';
import type { GameState } from '../src/sim/types';
import { stripNewerFields, testConfig } from './helpers';

const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const homeOf = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;
const species = (over: Partial<SpeciesDesign>) => testConfig({ seed: 'f21', species: sp(over), demoAssets: false, homeworld: 'fitted' });
const errs = (d: unknown) => validateSpecies(d).errors.join(' | ');

/** Representative species of the acceptance list (F2.1-06). */
const CARBON_WATER = sp({ name: 'Kara', habitat: 'terrestrial' });
const METHANE_AQUATIC = sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } });
const AMMONIA_AQUATIC = sp({ name: 'Amonyak', biochem: 'boron', solvent: 'ammonia', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, plan: 'radial', head: 'none', tail: 'none', eyes: 3, arms: 0, manipulator: 'mandibles', legs: 0, tentacles: 5 } });
const SILICON_DIGGER = sp({ name: 'Kazıcı', biochem: 'silicon', solvent: 'ammonia', habitat: 'subterranean', metabolism: 'chemotroph', anatomy: { ...DEFAULT_SPECIES.anatomy, plan: 'segmented', legs: 8, digger: true } });

describe('species model v2 (F2.1-01)', () => {
  it('base and solvent are real trade-offs, not free bonuses', () => {
    const c = speciesEffects(sp());
    const si = speciesEffects(sp({ biochem: 'silicon', solvent: 'methane' }));
    expect(si.resilience).toBeGreaterThan(c.resilience);
    expect(si.mobility).toBeLessThan(c.mobility);
    const form = speciesEffects(sp({ solvent: 'formamide' }));
    expect(form.toleranceK).toBeGreaterThan(c.toleranceK);
    expect(form.liquidNeed).toBe(1300);
    expect(speciesEffects(sp({ solvent: 'ammonia' })).liquidNeed).toBe(1200);
    // Every non-reference base/solvent has at least one gain and one cost.
    for (const ch of [...Object.values(BIOCHEM_EFFECTS), ...Object.values(SOLVENT_EFFECTS)]) {
      if (ch.id === 'carbon' || ch.id === 'water') continue;
      const v = Object.entries(ch.effects);
      const good = v.some(([k, x]) => (['resilience', 'toleranceK', 'mobility', 'perception'].includes(k) ? x > 0 : x < 0));
      const bad = v.some(([k, x]) => (['resilience', 'toleranceK', 'mobility', 'perception'].includes(k) ? x < 0 : x > 0));
      expect(good && bad, ch.id).toBe(true);
    }
  });

  it('heterotrophs choose a diet; other metabolisms must not', () => {
    expect(errs(sp({ diet: null }))).toMatch(/beslenme biçimi seçilmeli/);
    expect(errs(sp({ metabolism: 'phototroph', diet: 'herbivore' }))).toMatch(/yalnızca heterotroflar/);
    expect(validateSpecies(sp({ diet: 'carnivore' })).errors).toEqual([]);
  });

  it('body plans limit counts, symmetry, heads and tails', () => {
    const a = DEFAULT_SPECIES.anatomy;
    expect(errs(sp({ anatomy: { ...a, legs: 3 } }))).toMatch(/bacak sayısı 0\/2\/4\/6/);
    expect(errs(sp({ anatomy: { ...a, plan: 'radial' } }))).toMatch(/baş seçeneği|kuyruk seçeneği|sayısı/);
    expect(errs(sp({ anatomy: { ...a, plan: 'bilateralUpright', legs: 4 } }))).toMatch(/bacak sayısı 0\/2/);
    expect(errs(sp({ anatomy: { ...a, size: 'large', wings: 2 } }))).toMatch(/büyük gövde kanatla uçamaz/);
    expect(errs(sp({ anatomy: { ...a, eyes: 0 } }))).toMatch(/en az bir göz/);
    expect(errs(sp({ anatomy: { ...a, arms: 0 } }))).toMatch(/eller için kol/);
    expect(errs(sp({ anatomy: { ...a, legs: -2 } }))).toMatch(/negatif olmayan/);
    // Every plan's own limits are consistent: each allowed count passes on its own.
    for (const plan of BODY_PLANS) {
      const lim = PLAN_LIMITS[plan];
      for (const k of COUNT_SLOTS) expect(lim.counts[k][0]).toBe(0);
      if (plan.startsWith('bilateral') || plan === 'segmented') for (const k of ['arms', 'legs', 'fins', 'wings', 'tentacles'] as const) expect(lim.counts[k].every((v) => v % 2 === 0)).toBe(true);
    }
  });

  it('more limbs never stack stats (no limb-count exploit)', () => {
    const seg = (legs: number) => speciesEffects(sp({ anatomy: { ...DEFAULT_SPECIES.anatomy, plan: 'segmented', legs }, pointBudget: false }));
    expect(seg(8)).toEqual(seg(6));
    expect(seg(12)).toEqual(seg(6));
    const eyes = (n: number) => speciesEffects(sp({ anatomy: { ...DEFAULT_SPECIES.anatomy, plan: 'radial', head: 'none', tail: 'none', arms: 3, legs: 4, eyes: n }, pointBudget: false }));
    expect(eyes(8)).toEqual(eyes(4));
    const wings = (n: number) => speciesEffects(sp({ anatomy: { ...DEFAULT_SPECIES.anatomy, wings: n }, pointBudget: false }));
    expect(wings(4)).toEqual(wings(2));
  });

  it('habitat vs locomotion: terrestrial must walk, aquatic must swim, wings fly only in an atmosphere', () => {
    expect(errs(sp({ anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, wings: 2 } }))).toMatch(/karada yürüyebilmeli/);
    expect(errs(sp({ habitat: 'aquatic' }))).toMatch(/sucul bir tür yüzebilmeli/);
    expect(validateSpecies(sp({ habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 2 } })).warnings.join()).toMatch(/karaya çıkamaz/);
    expect(locomotion({ ...DEFAULT_SPECIES.anatomy, wings: 2 }).fly).toBe(true);
  });

  it('every v1 (F2.0) design converts to a valid v2 design with the same point cost', () => {
    const V1_COST: Record<string, number> = { bilateral: 0, radial: 1, segmented: 1, legs: 0, fins: 0, tentacles: 1, wings: 2, burrowing: 1, hands: 0, grasping: 1, mandibles: -1, skin: 0, scales: 1, shell: 1, mucus: -1, eyes: 0, echolocation: 1, chemoreception: 1 };
    let n = 0;
    for (const body of ['bilateral', 'radial', 'segmented'])
      for (const loco of ['legs', 'fins', 'tentacles', 'wings', 'burrowing'])
        for (const manipulator of ['hands', 'grasping', 'mandibles'])
          for (const covering of ['skin', 'scales', 'shell', 'mucus'])
            for (const senses of ['eyes', 'echolocation', 'chemoreception'])
              for (const habitat of HABITATS) {
                if ((habitat === 'terrestrial' || habitat === 'subterranean') && loco === 'fins') continue; // invalid in v1 too
                const v1: DesignV1 = { name: 'V1', color: '#112233', biochem: 'carbon', solvent: 'water', metabolism: 'heterotroph', habitat, anatomy: { body, locomotion: loco, manipulator, covering, senses }, traits: [], pointBudget: false, fantasy: false };
                expect(isDesignV1(v1)).toBe(true);
                const d = upgradeDesign(v1);
                expect(validateSpecies(d).errors, JSON.stringify(v1.anatomy) + habitat).toEqual([]);
                expect(pointsUsed(d)).toBe(V1_COST[body]! + V1_COST[loco]! + V1_COST[manipulator]! + V1_COST[covering]! + V1_COST[senses]!);
                n++;
              }
    expect(n).toBeGreaterThan(500);
    // The v1 neutral default becomes the v2 neutral default.
    const def = upgradeDesign({ ...DEFAULT_SPECIES, anatomy: { body: 'bilateral', locomotion: 'legs', manipulator: 'hands', covering: 'skin', senses: 'eyes' } } as unknown as DesignV1);
    expect(def).toEqual(DEFAULT_SPECIES);
  });

  it('v1 templates load as v2 designs; corrupted v1 templates are rejected', () => {
    const v1 = { format: 'genesis-species', version: 1, design: { name: 'Eski', color: '#a0b0c0', biochem: 'boron', solvent: 'ammonia', metabolism: 'chemotroph', habitat: 'amphibious', anatomy: { body: 'segmented', locomotion: 'tentacles', manipulator: 'grasping', covering: 'scales', senses: 'echolocation' }, traits: ['frugal'], pointBudget: true, fantasy: false } };
    const d = parseTemplate(JSON.stringify(v1));
    expect(d.anatomy.plan).toBe('segmented');
    expect(d.anatomy.tentacles).toBeGreaterThan(0);
    expect(d.diet).toBeNull();
    expect(d.color).toBe('#a0b0c0');
    expect(d.traits).toEqual(['frugal']);
    expect(() => parseTemplate(JSON.stringify({ ...v1, design: { ...v1.design, anatomy: { body: 'x' } } }))).toThrow(/bozuk/);
    expect(() => parseTemplate(JSON.stringify({ ...v1, design: { ...v1.design, extra: 1 } }))).toThrow(/bilinmeyen alan/);
  });

  it('the same movement rule applies to player and AI units through authoritative commands', () => {
    const w = createWorld(species(METHANE_AQUATIC));
    const home = homeOf(w);
    for (const st of w.states) {
      const u = w.units.find((x) => x.owner === st.id && x.kind === 'ground')!;
      const body = w.bodies.find((b) => b.id === u.bodyId)!;
      const d = w.species[st.speciesIndex]!.design;
      const land = body.sectors.find((s) => s.elevationM >= body.seaLevelM);
      if (d.habitat === 'aquatic' && land) {
        const v = validateCommand(w, { issuer: st.id, cmd: { type: 'moveUnit', unitId: u.id, targetAngle: (land.index + 0.5) / body.sectors.length } });
        expect(v.ok).toBe(false);
        if (!v.ok) expect(v.reason).toMatch(/sucul tür/);
      }
    }
    expect(home.climate!.liquid).toBe('methane');
  });
});

describe('AI species and homeworld compatibility (F2.1-05)', () => {
  it('AI species never start where their native food or chemistry is incompatible; native life is never changed', () => {
    for (let k = 0; k < 25; k++) {
      const player = [CARBON_WATER, METHANE_AQUATIC, SILICON_DIGGER, AMMONIA_AQUATIC][k % 4]!;
      const cfg = testConfig({ seed: `ai-${k}`, species: player, stateCount: 4, demoAssets: false });
      const before = createWorld({ ...cfg, stateCount: 1 });
      const w = createWorld(cfg);
      w.species.forEach((sp2, i) => {
        const body = w.bodies.find((b) => b.id === sp2.homeBodyId)!;
        expect(validateSpecies(sp2.design).errors).toEqual([]);
        expect(assess(sp2.design, body, body.climate).blocking, `${k}/${i}`).toEqual([]);
        if (sp2.design.metabolism === 'heterotroph') expect(body.climate!.life).toBe(sp2.design.biochem);
      });
      // Life that existed before the AI was placed (the home planet's) is unchanged.
      expect(homeOf(w).climate!.life).toBe(homeOf(before).climate!.life);
    }
  });

  it('the fallback uses an independent state of the player species, never an incompatible filler', () => {
    const w = createWorld(species(SILICON_DIGGER));
    const home = homeOf(w);
    const p = placeAiSpecies(seedRng('fb', 'ai-species'), [], { ...home, climate: { ...home.climate!, liquid: 'ammonia', life: 'silicon' } }, '#ff0000', SILICON_DIGGER);
    expect(assess(p.design, home, { ...home.climate!, life: 'silicon' }).blocking).toEqual([]);
    expect(p.fallback).toBe(true);
    // A heterotroph cannot eat alien native life.
    const alien = { ...home.climate!, liquid: 'water' as const, life: 'boron' as const };
    expect(assess(CARBON_WATER, home, alien).blocking.join()).toMatch(/sindiremez/);
    expect(assess(CARBON_WATER, home, { ...alien, life: null }).blocking.join()).toMatch(/yerli yaşam yok/);
    expect(assess(sp({ metabolism: 'chemotroph' }), home, { ...alien, life: null }).blocking.join()).not.toMatch(/yerli yaşam/);
  });

  it('random AI species always validate, for every solvent and habitat', () => {
    const rng = seedRng('rnd2', 'x');
    for (let k = 0; k < 400; k++) {
      const d = randomSpecies(rng, SOLVENTS[k % 4]!, '#123456', [HABITATS[k % 4]!]);
      expect(validateSpecies(d).errors, JSON.stringify(d)).toEqual([]);
    }
  });
});

describe('agricultural start and food/life-liquid loop (F2.1-06)', () => {
  it('a normal new game has no demo aircraft or satellite; it gets workers, a scout and a species-appropriate base', () => {
    const w = createWorld(species(CARBON_WATER));
    expect(w.units.some((u) => u.kind === 'aircraft' || u.kind === 'satellite')).toBe(false);
    const demo = createWorld({ ...species(CARBON_WATER), demoAssets: true });
    expect(demo.units.some((u) => u.kind === 'satellite')).toBe(true);
    for (const st of w.states) {
      expect(w.units.filter((u) => u.owner === st.id && u.kind === 'scout')).toHaveLength(1);
      expect(w.units.filter((u) => u.owner === st.id && u.kind === 'ground')).toHaveLength(2);
      const owned = w.bodies.flatMap((b) => b.sectors.filter((s) => s.owner === st.id));
      const count = (t: string) => owned.reduce((a, s) => a + ((s.buildings as Record<string, number>)[t] ?? 0), 0);
      for (const t of ['farm', 'housing', 'pump', 'storage', 'admin', 'mine']) expect(count(t), t).toBeGreaterThan(0);
      expect(st.stock.water).toBeUndefined(); // no free water; the life liquid is its own supply
      const f = lifeFlows(w, st);
      expect(f.population).toBeGreaterThanOrEqual(3000);
      expect(f.population).toBeLessThanOrEqual(500000);
      expect(f.foodProd).toBeGreaterThanOrEqual(f.foodUse);
      expect(f.liquidProd).toBeGreaterThanOrEqual(f.liquidUse);
      expect(st.life!.colonies[0]!.food).toBe(f.foodUse * 72);
      expect(st.life!.colonies[0]!.health).toBe(1000);
      // F3.0-01: the chosen start population is used exactly (no silent habitability cut).
      expect(f.population).toBe(50000);
    }
  });

  for (const d of [CARBON_WATER, METHANE_AQUATIC, AMMONIA_AQUATIC, SILICON_DIGGER]) {
    it(`${d.name} (${d.biochem}/${d.solvent}/${d.habitat}/${d.metabolism}${d.diet ? '/' + d.diet : ''}) feeds itself for 3 days without shortage`, () => {
      const s = new Session(createWorld(species(d)));
      const st = s.state.states[0]!;
      const pop0 = lifeFlows(s.state, st).population;
      const events = [];
      for (let t = 0; t < 3 * 1440; t++) events.push(...s.tick());
      // F3.0-03: health settles at the world's ceiling (800 + 2 x habitability), with no shortage.
      expect(st.life!.colonies[0]!.health).toBeGreaterThanOrEqual(900);
      expect(events.filter((e) => e.type === 'shortage' && e.stateId === st.id)).toEqual([]);
      expect(st.life!.colonies[0]!.food).toBeGreaterThan(0);
      expect(st.life!.colonies[0]!.liquid).toBeGreaterThan(0);
      expect(lifeFlows(s.state, st).population).toBeGreaterThanOrEqual(pop0);
    });
  }

  it('shortage lowers health and population; restored supply restores health (no negative stock)', () => {
    const s = new Session(createWorld(species(CARBON_WATER)));
    const st = s.state.states[0]!;
    const owned = s.state.bodies.flatMap((b) => b.sectors.filter((x) => x.owner === st.id));
    const farms = owned.map((x) => x.buildings.farm ?? 0);
    for (const x of owned) delete x.buildings.farm;
    const pop0 = lifeFlows(s.state, st).population;
    for (let t = 0; t < 8 * 1440; t++) s.tick();
    expect(st.life!.colonies[0]!.food).toBe(0);
    expect(st.life!.colonies[0]!.health).toBeLessThan(500);
    expect(lifeFlows(s.state, st).population).toBeLessThan(pop0);
    owned.forEach((x, i) => farms[i] && (x.buildings.farm = farms[i]! * 2));
    const low = st.life!.colonies[0]!.health;
    for (let t = 0; t < 2 * 1440; t++) s.tick();
    expect(st.life!.colonies[0]!.health).toBeGreaterThan(low);
    expect(st.life!.colonies[0]!.food).toBeGreaterThan(0);
  });

  it('pumps produce nothing where the species solvent is absent (no phantom liquid)', () => {
    const w = createWorld(species(CARBON_WATER));
    homeOf(w).climate!.liquid = 'methane';
    const f = lifeFlows(w, w.states[0]!);
    expect(f.liquidProd).toBe(0);
    expect(f.liquidNote).toMatch(/ulaşamıyor/);
  });

  it('herbivore farms harvest flora, which regrows toward its cap', () => {
    const herb = sp({ diet: 'herbivore' });
    const s = new Session(createWorld(species(herb)));
    const home = homeOf(s.state);
    const sec = home.sectors.find((x) => x.owner === s.state.states[0]!.id && (x.buildings.farm ?? 0) > 0)!;
    const f0 = sec.flora;
    sec.buildings.farm = 40;
    for (let t = 0; t < 600; t++) s.tick();
    expect(sec.flora).toBeLessThan(f0);
    delete sec.buildings.farm;
    const low = sec.flora;
    for (let t = 0; t < 1440; t++) s.tick();
    expect(sec.flora).toBeGreaterThan(low);
    expect(sec.flora).toBeLessThanOrEqual(floraCap(home, sec));
    // No flora on lifeless bodies.
    for (const b of s.state.bodies) if (!b.climate?.life) for (const x of b.sectors) expect(x.flora).toBe(0);
  });
});

describe('exploration and knowledge (F2.1-06)', () => {
  it('the scout explores physically, sector by sector, and stops with a reason when nothing reachable is left', () => {
    const s = new Session(createWorld(species(CARBON_WATER)));
    const st = s.state.states[0]!;
    const home = homeOf(s.state);
    const known0 = st.known![String(home.id)]!.length;
    expect(known0).toBeLessThan(home.sectors.length);
    const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout')!;
    s.submit({ issuer: st.id, cmd: { type: 'explore', unitId: scout.id } });
    let prev = known0;
    let done = false;
    for (let t = 0; t < 40000 && !done; t++) {
      for (const e of s.tick()) if (e.type === 'exploreDone' && e.unitId === scout.id) done = true;
      const k = st.known![String(home.id)]!.length;
      expect(k).toBeGreaterThanOrEqual(prev);
      expect(k - prev).toBeLessThanOrEqual(3); // no teleport / full reveal
      prev = k;
      // The scout only ever stands on sectors it knows.
      expect(isKnown(st, home.id, sectorOf(scout.angle, home.sectors.length))).toBe(true);
    }
    expect(done).toBe(true);
    expect(prev).toBeGreaterThan(known0);
    expect(scout.explore).toBe(false);
    const again = validateCommand(s.state, { issuer: st.id, cmd: { type: 'explore', unitId: scout.id } });
    if (!again.ok) expect(again.reason).toMatch(/erişilebilir bilinmeyen alan yok/);
  });

  it('the projection fogs unexplored sectors: no resources, flora, seabed depth, occupants or foreign units leak', () => {
    const w = createWorld({ ...species(CARBON_WATER), stateCount: 2 });
    const st = w.states[0]!;
    const home = homeOf(w);
    const v = projectState(w, st.id);
    const vb = v.bodies.find((b) => b.id === home.id)!;
    let fogged = 0;
    vb.sectors.forEach((sec, i) => {
      if (isKnown(st, home.id, i)) return expect(sec.known).toBe(true);
      fogged++;
      expect([sec.known, sec.surface, sec.flora, sec.owner, sec.population, sec.buildings]).toEqual([false, null, null, null, null, null]);
      if (home.sectors[i]!.elevationM < home.seaLevelM) expect(sec.elevationM).toBeNull();
    });
    expect(fogged).toBeGreaterThan(0);
    for (const u of v.units) {
      if (u.owner === st.id || u.kind === 'satellite') continue;
      const b = w.bodies.find((x) => x.id === u.bodyId)!;
      if (String(b.id) in st.known!) expect(isKnown(st, b.id, sectorOf(u.angle, b.sectors.length))).toBe(true);
    }
    expect(v.states.find((x) => x.id !== st.id)!.life).toBeNull();
    expect(v.states.find((x) => x.id !== st.id)!.known).toBeNull();
  });
});

describe('saves v3/v4 -> v5 (F2.1-01/06, real F2.0 fixtures)', () => {
  it('a real v3 (F2.0-01) save migrates and continues exactly like the F2.0-01 code', () => {
    const text = readFileSync('tests/fixtures/save-v3-f20.json', 'utf8');
    const exp = JSON.parse(readFileSync('tests/fixtures/save-v3-f20.expected.json', 'utf8')) as { hashAfter300: string };
    const { state, log, migratedFrom } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([3, 17]);
    expect(state.states.every((x) => x.life === null && x.known === null)).toBe(true);
    const s = new Session(state, log);
    for (let i = 0; i < 300; i++) s.tick();
    expect(canonicalHash(stripNewerFields(s.state, 3))).toBe(exp.hashAfter300);
  });

  it('a real v4 (F2.0) species save migrates its design and continues exactly like the F2.0 code', () => {
    const text = readFileSync('tests/fixtures/save-v4-f20.json', 'utf8');
    const exp = JSON.parse(readFileSync('tests/fixtures/save-v4-f20.expected.json', 'utf8')) as { hashAfter300: string };
    const original = JSON.parse(text) as { state: GameState };
    const { state, log, migratedFrom } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([4, 17]);
    expect(state.species[0]!.design.anatomy.plan).toBe('bilateralHorizontal');
    expect(state.species[0]!.design.anatomy.tentacles).toBe(4);
    // No free resources and no reset: stocks and population are exactly as saved.
    expect(state.states.map((x) => x.stock)).toEqual(original.state.states.map((x) => x.stock));
    expect(state.states.every((x) => x.life === null)).toBe(true);
    const s = new Session(state, log);
    for (let i = 0; i < 300; i++) s.tick();
    const v4 = stripNewerFields(s.state, 4) as unknown as GameState;
    v4.species.forEach((x, i) => (x.design = original.state.species[i]!.design));
    v4.config.species = original.state.config.species!;
    expect(canonicalHash(v4)).toBe(exp.hashAfter300);
    // Re-saving writes v5 and loads back identically.
    const again = loadSave(createSave(s.state, s.log));
    expect([again.migratedFrom, canonicalHash(again.state)]).toEqual([SAVE_VERSION, canonicalHash(s.state)]);
  });
});
