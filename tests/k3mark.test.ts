/** KOMPLEKS-3 K3-2: the stored visual identity (craft + race mark): deterministic, independent axes, saves v15 -> v16, views. */
import { plainOre } from '../src/sim/ores';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { MARK_MAX, raceMark, readMark } from '../src/sim/raceMark';
import { Session, hashState } from '../src/sim/session';
import { siteArt } from '../src/sim/sites';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import type { GameState, SiteArt } from '../src/sim/types';
import { testConfig } from './helpers';
import { unstore } from './old';

const sp = (over: Partial<SpeciesDesign> = {}, anatomy: Partial<SpeciesDesign['anatomy']> = {}): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over, anatomy: { ...DEFAULT_SPECIES.anatomy, ...anatomy } });
const arts = (s: Pick<GameState, 'bodies'>): { owner: number | null; art: SiteArt | undefined }[] => s.bodies.flatMap((b) => b.sectors.flatMap((sec) => (sec.macro ?? []).flatMap((c) => [c, ...c.modules].map((x) => ({ owner: sec.owner, art: x.art })))));
const file = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');

describe('K3-2 race mark', () => {
  it('is read off the anatomy, the same for the same species and different for another one of the same chemistry', () => {
    const a = sp({ biochem: 'boron' });
    expect(raceMark(a, 3)).toBe(raceMark(structuredClone(a), 3));
    const m = readMark(raceMark(a, 3));
    expect(m.solvent).toBe(a.solvent);
    const radial = readMark(raceMark(sp({ biochem: 'boron' }, { plan: 'radial', head: 'none', tail: 'none', eyes: 3, arms: 0, legs: 0, tentacles: 5 }), 3));
    expect([radial.layout, radial.support, radial.prongs >= 5]).toEqual(['radial', 'roots', true]);
    const worm = readMark(raceMark(sp({ biochem: 'boron' }, { plan: 'segmented', legs: 8 }), 3));
    expect([worm.layout, worm.support]).toEqual(['chain', 'legs']);
    // Same anatomy, another people: the seed differs.
    expect(raceMark(sp({ name: 'A' }), 3)).not.toBe(raceMark(sp({ name: 'B' }), 3));
  });

  it('every integer in range reads as something drawable', () => {
    for (let k = 0; k < 5000; k++) {
      const m = readMark(Math.floor((k * MARK_MAX) / 4999));
      expect(Object.values(m).every((v) => v !== undefined && !Number.isNaN(v))).toBe(true);
      expect(m.prongs).toBeGreaterThanOrEqual(2);
      expect(m.prongs).toBeLessThanOrEqual(5);
    }
  });

  it('craft is the production style, not the base element: two boron peoples, one of machines, one grown; the economy is the same', () => {
    const world = (vehicleStyle: 'mechanical' | 'biological') => Session.fromConfig(testConfig({ seed: 'k3-craft', species: sp({ biochem: 'boron', solvent: 'ammonia' }), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, vehicleStyle }));
    const m = world('mechanical');
    const o = world('biological');
    const me = m.state.states[0]!.id;
    expect([siteArt(m.state, me)!.base, siteArt(m.state, me)!.craft]).toEqual(['boron', undefined]);
    expect([siteArt(o.state, me)!.base, siteArt(o.state, me)!.craft]).toEqual(['boron', 'organic']);
    expect(siteArt(m.state, me)!.mark).toBe(siteArt(o.state, me)!.mark);
    for (const s of [m, o]) for (const x of arts(s.state)) expect(x.art).toEqual(siteArt(s.state, x.owner));
    // Forcing the other look on standing buildings changes nothing in the simulation.
    const twin = world('mechanical');
    for (const x of arts(twin.state)) if (x.art) x.art.craft = 'organic';
    for (let k = 0; k < 1440; k++) { m.tick(); twin.tick(); }
    const strip = (s: GameState) => JSON.stringify(s, (k, v) => (k === 'art' ? undefined : (v as unknown)));
    expect(strip(twin.state)).toBe(strip(m.state));
  });
});

describe('K3-2 saves and views', () => {
  it('a real KOMPLEKS-2.1 save (v15, built at 2ff1549) gets its builders identity and nothing else changes', () => {
    const text = file('save-v15-k21-species.json');
    const exp = JSON.parse(file('save-v15-k21-species.expected.json')) as { savedTick: number; stock: unknown };
    const old = (JSON.parse(text) as { state: GameState }).state;
    const a = loadSave(text);
    expect([a.migratedFrom, a.state.schema, a.state.tick]).toEqual([15, 23, exp.savedTick]);
    expect(a.state.states[0]!.life!.colonies[0]!.stock).toEqual(exp.stock);
    const all = arts(a.state);
    expect(all.length).toBeGreaterThan(5);
    for (const x of all) expect(x.art).toEqual(siteArt(a.state, x.owner));
    expect(all.some((x) => x.art!.craft === 'organic')).toBe(true);
    const plain = unstore(structuredClone(a.state));
    for (const x of arts(plain)) { delete x.art!.craft; delete x.art!.mark; }
    // ENDÜSTRİ-1: every vein says it is one plain component; its tonnes stand.
    for (const b of plain.bodies) for (const v of b.veins ?? []) { expect(v.ore).toEqual(plainOre(v.resource)); delete v.ore; }
    // … and since ENDÜSTRİ-2 rocky bodies carry their geological traits.
    for (const b of plain.bodies) { expect(!!b.traits).toBe(b.surfaceKind === 'rocky' && b.sectors.length > 0); delete b.traits; }
    expect({ ...plain, schema: 15 }).toEqual(old);
    expect(validateState(a.state)).toEqual([]);
    // Saved again and loaded: the same state and the same look.
    const b = loadSave(createSave(a.state, []));
    expect(hashState(b.state)).toBe(hashState(a.state));
    const run = () => { const s = new Session(loadSave(text).state); for (let k = 0; k < 1440; k++) s.tick(); return hashState(s.state); };
    expect(run()).toBe(run());
  });

  it('a tampered mark or craft is refused', () => {
    for (const bad of [{ mark: -1 }, { mark: MARK_MAX + 1 }, { mark: 1.5 }, { craft: 'gold' }]) {
      const s = loadSave(file('save-v15-k21-species.json')).state;
      Object.assign(arts(s)[0]!.art!, bad);
      expect(validateState(s).length, JSON.stringify(bad)).toBeGreaterThan(0);
    }
  });

  it('another player sees the builders look on what they see, not the production style of the state', () => {
    const s = Session.fromConfig(testConfig({ seed: 'k3-view', stateCount: 2, mapKnowledge: 'surface', species: sp({ biochem: 'boron', solvent: 'ammonia' }), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, vehicleStyle: 'biological' })).state;
    const [me, other] = s.states;
    const v = projectState(s, other!.id);
    expect(v.states.find((x) => x.id === me!.id)!.vehicles).toBeUndefined();
    for (const x of arts(v as unknown as GameState)) if (x.owner === me!.id && x.art) expect(x.art).toEqual(siteArt(s, me!.id));
    expect(arts(projectState(s, me!.id) as unknown as GameState).filter((x) => x.owner === me!.id).every((x) => x.art?.craft === 'organic')).toBe(true);
  });
});
