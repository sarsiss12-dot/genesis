/** KOMPLEKS-3.1 A3/A4: advice from the state's own knowledge; it never acts by itself and never leaks hidden ore. */
import { describe, expect, it } from 'vitest';
import { deepScanCmd, exploreTip, scienceTip } from '../src/sim/advice';
import { aiCommands } from '../src/sim/ai';
import { autoExplore } from '../src/sim/assign';
import { validateCommand } from '../src/sim/commands';
import { samplesSilent } from '../src/sim/explore';
import { colonyFlows } from '../src/sim/life';
import { findBody } from '../src/sim/orbit';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const world = (pop = 50000, biological = false) => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k31-tip', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: pop, ...(biological ? { vehicleStyle: 'biological' as const } : {}) });
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  return { s, st, col, b: findBody(s.state, col.bodyId)! };
};
const readAll = (w: ReturnType<typeof world>) => {
  const all = w.b.sectors.map((q) => q.index);
  w.st.known![String(w.b.id)] = all;
  w.st.assayed![String(w.b.id)] = [...all];
};

describe('K3.1 advice', () => {
  it('science: no laboratory, short staff (with the ordinary command), a food gap first; nothing changes on its own', () => {
    const w = world(3000, true);
    const flows = () => colonyFlows(w.s.state, w.st, w.col);
    for (const q of w.b.sectors) for (const t of ['biolab', 'techlab', 'observatory'] as const) delete q.buildings[t];
    expect(scienceTip(w.s.state, w.st, w.col, flows())?.text).toMatch(/Laboratuvar yok/);
    w.b.sectors.find((q) => q.owner === w.st.id)!.buildings.biolab = 1;
    const f = { ...flows(), foodProd: 10, foodUse: 5, liquidProd: 10, liquidUse: 5 };
    const low = { ...f, staffing: { ...f.staffing, science: 0 } };
    const before = JSON.stringify(w.col.labor);
    const t = scienceTip(w.s.state, w.st, w.col, low)!;
    expect(t.cmd).toEqual({ type: 'boostLabor', bodyId: w.b.id, job: 'science', hours: 24 });
    expect(validateCommand(w.s.state, { issuer: w.st.id, cmd: t.cmd! }).ok).toBe(true);
    expect(JSON.stringify(w.col.labor)).toBe(before);
    expect(scienceTip(w.s.state, w.st, w.col, { ...low, foodProd: 1 })).toMatchObject({ text: expect.stringContaining('besin ve sıvı açığını') });
    expect(scienceTip(w.s.state, w.st, w.col, { ...low, foodProd: 1 })!.cmd).toBeUndefined();
    expect(scienceTip(w.s.state, w.st, w.col, { ...f, staffing: { ...f.staffing, science: 900 } })).toBeNull();
  });

  it('exploration: with the surface read, research, then a deep scan, and the same answer whatever lies hidden below', () => {
    const w = world();
    readAll(w);
    w.st.research!.done = w.st.research!.done.filter((t) => t !== 'B_DEEP_SURVEY');
    expect(autoExplore(w.s.state, w.st.id, w.b.id).spent).toBe(true);
    expect(exploreTip(w.s.state, w.st, w.b)?.tech).toBe('B_DEEP_SURVEY');
    w.st.research!.done = [...new Set([...w.st.research!.done, 'B_GEOLOGY', 'B_GEO_SURVEY', 'B_DEEP_SURVEY'])].sort();
    const tip = exploreTip(w.s.state, w.st, w.b)!;
    expect(tip.cmd).toMatchObject({ type: 'assign', task: 'deep' });
    expect(validateCommand(w.s.state, { issuer: w.st.id, cmd: tip.cmd! }).ok).toBe(true);
    for (const q of w.b.sectors) q.underground = { gold: 1e6 };
    expect(exploreTip(w.s.state, w.st, w.b)).toEqual(tip);
    // Nothing left below either: other ways, no empty command.
    w.st.deep = { [String(w.b.id)]: w.b.sectors.map((q) => q.index) };
    expect(deepScanCmd(w.s.state, w.st, w.b)).toBeNull();
    expect(exploreTip(w.s.state, w.st, w.b)?.cmd).toBeUndefined();
  });

  it('an AI team with nothing left to walk to scans below; a running scan is never thrown away', () => {
    const w = world();
    readAll(w);
    w.st.research!.done = [...new Set([...w.st.research!.done, 'B_GEOLOGY', 'B_GEO_SURVEY', 'B_DEEP_SURVEY'])].sort();
    w.s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: w.st.id, controller: 'ai' } });
    let done = 0;
    for (let h = 0; h < 6 * 24; h++) for (const e of w.s.run(60)) if (e.type === 'surveyDone' && e.stateId === w.st.id && e.layer === 'underground') done++;
    expect(done).toBeGreaterThan(3);
    expect(aiCommands(w.s.state)).toEqual(aiCommands(w.s.state));
  });

  it('silent ground is sampled in passing only after the first new element or half the body, and never before a visible trace', () => {
    const w = world();
    const key = String(w.b.id);
    const n = w.b.sectors.length;
    w.st.known![key] = Array.from({ length: Math.floor(n / 4) }, (_, i) => i);
    w.st.assayed![key] = [];
    w.b.sectors[3]!.surface = {};
    w.b.sectors[5]!.surface = { gold: 5 };
    expect(samplesSilent(w.st, w.b, { sector: n - 1 })).toBe(false);
    w.st.found = { ...w.st.found, gold: { tick: 60, bodyId: w.b.id, sector: 5, layer: 'surface' } };
    expect(samplesSilent(w.st, w.b, { sector: n - 1 })).toBe(true);
    expect(samplesSilent(w.st, w.b, { sector: 5 })).toBe(false);
    expect(samplesSilent(w.st, w.b, { sector: null })).toBe(true);
  });
});
