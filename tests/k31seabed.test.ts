/** KOMPLEKS-3.1 A2 (KI-0068): galleries under the sea bed: one rule for player and AI, real cost, no land needed. */
import { describe, expect, it } from 'vitest';
import { deepStep } from '../src/sim/aiDeep';
import { validateCommand } from '../src/sim/commands';
import { isOcean } from '../src/sim/coords';
import { digBlock, excavatePreview, EXCAVATE_WORK, SEABED_DIG_PERMILLE } from '../src/sim/economy';
import { colonyFlows } from '../src/sim/life';
import { findBody } from '../src/sim/orbit';
import { hasTech } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { designOf } from '../src/sim/speciesRules';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import type { Resource } from '../src/sim/types';

const AQUATIC = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign;
const start = (species: SpeciesDesign, seed = 'k31-sea') => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  return { s, st, col, b: findBody(s.state, col.bodyId)! };
};

describe('K3.1-A2 deep mining under the sea bed', () => {
  it('the rule: liquid habitat or crossing technology, plus underwater construction; dearer than on land', () => {
    const { s, st, b } = start(AQUATIC);
    const q = b.sectors.find((x) => x.owner === st.id && isOcean(b, x) && x.undergroundDepthM >= 500)!;
    const d = designOf(s.state, st.id);
    expect(hasTech(st, 'B_SUBSEA_BUILD')).toBe(true);
    expect(digBlock(st, d, b, q)).toBeNull();
    const cmd = { type: 'excavate', bodyId: b.id, sector: q.index } as const;
    const r = validateCommand(s.state, { issuer: st.id, cmd });
    expect(r.ok ? '' : r.reason).toMatch(/Yeraltı mühendisliği/);
    st.research!.done = [...new Set([...st.research!.done, 'B_GEOLOGY', 'B_UNDERGROUND'])].sort();
    expect(validateCommand(s.state, { issuer: st.id, cmd }).ok).toBe(true);
    const p = excavatePreview(s.state, st.id, b.id, q.index, 4);
    expect(p.work).toBe((EXCAVATE_WORK * SEABED_DIG_PERMILLE) / 1000);
    st.research!.done = st.research!.done.filter((x) => x !== 'B_SUBSEA_BUILD');
    expect(digBlock(st, d, b, q)).toMatch(/Sualtı inşaatı/);
    // A land species needs its crossing technology first.
    const land = start(structuredClone(DEFAULT_SPECIES));
    const wet = land.b.sectors.find((x) => isOcean(land.b, x) && x.undergroundDepthM >= 500);
    if (wet) expect(digBlock(land.st, designOf(land.s.state, land.st.id), land.b, wet)).toMatch(/Sucul yaşam desteği/);
  });

  /** Controlled scarcity, not a natural game: every surface deposit of the body is taken away. */
  it('controlled scarcity: an aquatic AI researches, scans, digs and mines below the sea bed by ordinary commands', () => {
    const { s, st, b } = start(AQUATIC);
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    for (const q of b.sectors) q.surface = {};
    b.veins = b.veins!.filter((v) => v.layer === 'underground');
    st.known![String(b.id)] = b.sectors.map((q) => q.index);
    st.assayed![String(b.id)] = b.sectors.map((q) => q.index);
    const rejected: string[] = [];
    const mines = () => b.sectors.filter((q) => q.owner === st.id && (q.undergroundBuildings.mine ?? 0) > 0);
    for (let h = 0; h < 90 * 24 && !mines().length; h++) for (const e of s.run(60)) if (e.type === 'commandRejected' && e.issuer === st.id) rejected.push(`${e.commandType}: ${e.reason}`);
    expect(rejected).toEqual([]);
    expect(mines().length).toBeGreaterThan(0);
    expect(mines().every((q) => isOcean(b, q))).toBe(true);
    const sum = () => b.sectors.reduce((a, q) => a + Object.values(q.underground).reduce((x, y) => x + y, 0), 0);
    const before = sum();
    s.run(4 * 1440);
    expect(sum()).toBeLessThan(before);
    expect(validateState(s.state)).toEqual([]);
    const back = loadSave(createSave(s.state, s.log));
    expect(back.state.bodies.find((x) => x.id === b.id)!.sectors.map((q) => q.excavatedSlots)).toEqual(b.sectors.map((q) => q.excavatedSlots));
  }, 60000);

  it('hidden ore below the sea bed changes no decision', () => {
    const { s, st, col, b } = start(AQUATIC);
    st.research!.done = [...new Set([...st.research!.done, 'B_GEOLOGY', 'B_GEO_SURVEY', 'B_UNDERGROUND', 'B_DEEP_SURVEY'])].sort();
    const short: Resource[] = ['iron'];
    const step = () => deepStep(s.state, st, col, colonyFlows(s.state, st, col), short);
    const a = step();
    expect(a?.cmd?.type).toBe('assign');
    for (const q of b.sectors) q.underground = { iron: 9e6 };
    expect(step()).toEqual(a);
  });
});
