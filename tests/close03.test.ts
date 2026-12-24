/** F6.3-CLOSE-03: seabed complex templates V1, mine/refinery automation limits with reasons. */
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command } from '../src/sim/commands';
import { buildPreview, industryLimit, lowMark, planHour, suggestBuild, total, type EconomyPlan } from '../src/sim/economy';
import { colonyFlows } from '../src/sim/life';
import { isOcean } from '../src/sim/coords';
import { isAssayed } from '../src/sim/economy';
import { COMPLEX_TEMPLATES, hullOf, planTemplate } from '../src/sim/complexes';
import { freeFoot } from '../src/sim/macro';
import { designOf } from '../src/sim/speciesRules';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { testConfig } from './helpers';
import { setOne, setStock } from './stock';

const species = (habitat: SpeciesDesign['habitat']): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'T', habitat, anatomy: { ...DEFAULT_SPECIES.anatomy, fins: habitat === 'terrestrial' ? 0 : 2 } });
const world = (habitat: SpeciesDesign['habitat'] = 'terrestrial', pop = 50000, seed = 'close03') => {
  const s = Session.fromConfig(testConfig({ seed, species: species(habitat), demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  return { s, st, col, body };
};
type W = ReturnType<typeof world>;
const env = (x: W, cmd: Command) => ({ issuer: x.st.id, cmd });
const flows = (x: W) => {
  const f = colonyFlows(x.s.state, x.st, x.col);
  return { f, est: planHour(x.s.state, x.st, x.col, f, x.s.state.tick, false) };
};
/** A plan with ample power, no flow toward targets: only the limit under test can stop automation. */
const calm = (est: EconomyPlan): EconomyPlan => ({ ...est, delta: {}, reserved: {}, cap: 1_000_000, grid: { ...est.grid, components: est.grid.components.map((c) => ({ ...c, servedKw: Math.max(c.servedKw, c.demandKw) })) } });
/** Plenty of free workers (the colony's own flows, workforce raised). */
const staffed = (f: ReturnType<typeof colonyFlows>) => ({ ...f, workforce: f.workforce + 100_000 });
const minable = (x: W) => (['silicate', 'iron', 'copper', 'carbon'] as const).find((m) => x.body.sectors.some((q) => q.owner === x.st.id && isAssayed(x.st, x.body.id, q.index) && (q.surface[m] ?? 0) > 0))!;

describe('F6.3-CLOSE-03 seabed complex templates', () => {
  it('an aquatic species builds the seabed life and research complexes in its liquid sectors; a land sector is refused with the reason', () => {
    const x = world('aquatic');
    const sea = x.body.sectors.find((q) => q.owner === x.st.id && isOcean(x.body, q) && freeFoot(x.body, q, 1) !== null)!;
    const land = x.body.sectors.find((q) => q.owner === x.st.id && !isOcean(x.body, q));
    for (const t of ['reefHabitat', 'reefLab'] as const) {
      const p = planTemplate(x.s.state, x.st.id, x.body.id, sea.index, t, null);
      expect(p.ok, p.reason ?? '').toBe(true);
      expect(p.modules.map((m) => m.type)).toEqual(COMPLEX_TEMPLATES[t].picks.flatMap((q) => Array.from({ length: q.n }, () => q.type)));
      // One cost: the hull and the modules' own costs (nothing added, nothing counted twice).
      const sum: Record<string, number> = {};
      for (const m of [hullOf(designOf(x.s.state, x.st.id), 0, 1), ...p.modules]) for (const [k, v] of Object.entries(m.cost)) sum[k] = (sum[k] ?? 0) + (v ?? 0);
      expect(p.cost).toEqual(sum);
      if (land) expect(planTemplate(x.s.state, x.st.id, x.body.id, land.index, t, null).reason).toMatch(/sıvı sektörüne/);
    }
  });

  it('one command queues one group; the stock pays the previewed cost once; save/load keeps the group', () => {
    const x = world('aquatic');
    setStock(x.s.state, x.col, { ...x.col.stock, silicate: 5000, steel: 2000, wire: 2000, components: 500 });
    const sea = x.body.sectors.find((q) => q.owner === x.st.id && isOcean(x.body, q) && freeFoot(x.body, q, 1) !== null)!;
    const p = planTemplate(x.s.state, x.st.id, x.body.id, sea.index, 'reefHabitat', null);
    const before = total(x.col.stock);
    expect(x.s.submit(env(x, { type: 'buildComplex', bodyId: x.body.id, sector: sea.index, template: 'reefHabitat' }))).toEqual({ ok: true });
    x.s.tick();
    const g = x.col.orders.filter((o) => o.complex !== undefined);
    expect(g.map((o) => o.kind)).toEqual(['hull', 'build', 'build']);
    expect(new Set(g.map((o) => o.complex)).size).toBe(1);
    expect(before - total(x.col.stock)).toBe(total(p.cost));
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(validateState(back.state)).toEqual([]);
    expect(back.state.states[0]!.life!.colonies[0]!.orders.filter((o) => o.complex !== undefined).length).toBe(3);
  });

  it('a non-aquatic species is refused in a liquid sector without the aquatic life-support research, and passes that check with it', () => {
    const x = world('terrestrial');
    const sea = x.body.sectors.find((q) => isOcean(x.body, q))!;
    // Test setup (declared): the sector is given to the state so only the habitat rule is under test.
    sea.owner = x.st.id;
    const without = planTemplate(x.s.state, x.st.id, x.body.id, sea.index, 'reefLab', null);
    expect(without.ok).toBe(false);
    expect(without.reason).toMatch(/yaşam alanı dışında.*Sucul yaşam desteği/);
    x.st.research!.done = [...new Set([...x.st.research!.done, 'A_AQUA_LIFE'])].sort();
    const withTech = planTemplate(x.s.state, x.st.id, x.body.id, sea.index, 'reefLab', null);
    expect(withTech.reason ?? '').not.toMatch(/yaşam alanı dışında/);
  });
});

describe('F6.3-CLOSE-03 mine/refinery automation limits', () => {
  it('demand: a short material with known reserve, workers, power and no flow lets one more mine through', () => {
    const x = world();
    const m = minable(x);
    setOne(x.s.state, x.col, m, 0);
    const { f, est } = flows(x);
    const g = industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'mine', m);
    expect(g.go, g.reason).toBe(true);
  });

  it('stock at the target (or above the reserve) stops; a minimum reserve raises the low mark', () => {
    const x = world();
    const m = minable(x);
    const { f, est } = flows(x);
    setOne(x.s.state, x.col, m, lowMark(x.col, m));
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'mine', m).reason).toMatch(/stoku yeterli/);
    expect(x.s.submit(env(x, { type: 'setTarget', bodyId: x.body.id, material: m, amount: 3000, reserve: 2500 }))).toEqual({ ok: true });
    x.s.tick();
    expect(x.col.reserves?.[m]).toBe(2500);
    expect(lowMark(x.col, m)).toBe(2500);
    setOne(x.s.state, x.col, m, 2000);
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'mine', m).go).toBe(true);
    expect(validateCommand(x.s.state, env(x, { type: 'setTarget', bodyId: x.body.id, material: m, amount: 10, reserve: -1 })).ok).toBe(false);
  });

  it('storage buffer full stops with the reason', () => {
    const x = world();
    const m = minable(x);
    setOne(x.s.state, x.col, m, 0);
    const { f, est } = flows(x);
    const full = { ...calm(est), cap: total(x.col.stock) };
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), full, 'mine', m).reason).toMatch(/depo dolu/);
  });

  it('ore exhausted: no assayed reserve of the material in own sectors stops with the reason', () => {
    const x = world();
    const m = minable(x);
    setOne(x.s.state, x.col, m, 0);
    for (const q of x.body.sectors) if (q.owner === x.st.id) q.surface[m] = 0;
    const { f, est } = flows(x);
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'mine', m).reason).toMatch(/bilinen rezerv yok/);
  });

  it('no free workforce stops with the reason', () => {
    const x = world();
    const m = minable(x);
    setOne(x.s.state, x.col, m, 0);
    const { f, est } = flows(x);
    expect(industryLimit(x.s.state, x.st, x.col, { ...f, workforce: 0 }, calm(est), 'mine', m).reason).toMatch(/boşta işgücü yok/);
  });

  it('energy short stops with the reason', () => {
    const x = world();
    const m = minable(x);
    setOne(x.s.state, x.col, m, 0);
    const { f, est } = flows(x);
    const dark = { ...calm(est), grid: { ...est.grid, components: [{ ...(est.grid.components[0] ?? ({ nodes: [] } as never)), demandKw: 500, servedKw: 100 }] } } as EconomyPlan;
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), dark, 'mine', m).reason).toMatch(/enerji açığı/);
  });

  it('a pending mine order stops a second one', () => {
    const x = world();
    const m = minable(x);
    const site = x.body.sectors.find((q) => q.owner === x.st.id && buildPreview(x.s.state, x.st.id, x.body.id, q.index, 'mine').ok);
    expect(site).toBeDefined();
    if (!site) return;
    expect(x.s.submit(env(x, { type: 'build', bodyId: x.body.id, sector: site.index, building: 'mine', layer: 'surface' }))).toEqual({ ok: true });
    x.s.tick();
    setOne(x.s.state, x.col, m, 0);
    const { f, est } = flows(x);
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'mine', m).reason).toMatch(/zaten bekliyor/);
    expect(x.col.industryAt).toBeGreaterThanOrEqual(0);
  });

  it('refinery input short stops with the reason; inputs for a day let it through', () => {
    const x = world();
    const { f, est } = flows(x);
    Object.assign(x.col.stock, { steel: 0, iron: 0, carbon: 0, nickel: 0 });
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'refinery', 'steel').reason).toMatch(/girdisi yetersiz/);
    Object.assign(x.col.stock, { iron: 2000, carbon: 1000 });
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'refinery', 'steel').go).toBe(true);
  });

  it('current flow reaching the target within the horizon stops (capacity adequate)', () => {
    const x = world();
    const m = minable(x);
    setOne(x.s.state, x.col, m, 0);
    const { f, est } = flows(x);
    const fast = { ...calm(est), delta: { [m]: 1000 } };
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), fast, 'mine', m).reason).toMatch(/kapasitesi yeterli/);
  });

  it('AI cooldown: the same limits plus a wait after the last industry order', () => {
    const x = world();
    const m = minable(x);
    setOne(x.s.state, x.col, m, 0);
    const { f, est } = flows(x);
    x.col.industryAt = x.s.state.tick;
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'mine', m, false).go).toBe(true);
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'mine', m, true).reason).toMatch(/bekleme süresi/);
  });

  it('manual bypass: a player may build a mine the automation holds back', () => {
    const x = world();
    const m = minable(x);
    setOne(x.s.state, x.col, m, lowMark(x.col, m) + 100);
    const { f, est } = flows(x);
    expect(industryLimit(x.s.state, x.st, x.col, staffed(f), calm(est), 'mine', m).go).toBe(false);
    const site = x.body.sectors.find((q) => q.owner === x.st.id && buildPreview(x.s.state, x.st.id, x.body.id, q.index, 'mine').ok);
    expect(site).toBeDefined();
    if (!site) return;
    expect(x.s.submit(env(x, { type: 'build', bodyId: x.body.id, sector: site.index, building: 'mine', layer: 'surface' }))).toEqual({ ok: true });
  });

  it('a stopped automation says why (zone suggestion), and load: a 500k colony with a full-auto mining zone stays bounded for 10 days', () => {
    const x = world('terrestrial', 500_000);
    const owned = x.body.sectors.filter((q) => q.owner === x.st.id).map((q) => q.index).sort((a, b) => a - b);
    for (const m of ['silicate', 'iron', 'copper', 'carbon'] as const) setOne(x.s.state, x.col, m, lowMark(x.col, m) + 50);
    const { f } = flows(x);
    const sg = suggestBuild(x.s.state, x.st, x.col, f, owned, 'mining');
    expect('none' in sg && sg.none).toMatch(/.{6,}/);
    expect(x.s.submit(env(x, { type: 'zone', bodyId: x.body.id, op: 'add', from: owned[0]!, to: owned[owned.length - 1]!, kind: 'mining', auto: 'full', budget: 5000 }))).toEqual({ ok: true });
    const t0 = performance.now();
    let maxMines = 0;
    for (let d = 0; d < 10; d++) {
      x.s.run(1440);
      maxMines = Math.max(maxMines, x.col.orders.filter((o) => o.kind === 'build' && o.building === 'mine').length);
    }
    const ms = performance.now() - t0;
    expect(maxMines).toBeLessThanOrEqual(1);
    expect(validateState(x.s.state)).toEqual([]);
    expect(ms).toBeLessThan(60_000);
  }, 120_000);
});
