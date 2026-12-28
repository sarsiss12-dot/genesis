import { describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { validateCommand, type Envelope } from '../src/sim/commands';
import { isOcean } from '../src/sim/coords';
import { newComplex, newModule, project } from '../src/sim/macro';
import { probeAtSite, preflight, probeEnvironment, stepProbe, PROBE_EXHAUST_KMS } from '../src/sim/probeFlight';
import { PROBE_COST, PROBE_WORK, type ProbeCommand } from '../src/sim/yard';
import { closePrereqs } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { availableDeltaV, flightOrbit, flightStatus } from '../src/sim/spaceflight';
import { put, tileStore } from '../src/sim/stores';
import type { Material } from '../src/sim/types';
import { testConfig } from './helpers';

const SEA: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };

describe('YOR1-02 physical launch', () => {
  it.each([[DEFAULT_SPECIES, 'k21'], [SEA, 's2']] as const)('checks staged ground/sea launch with %s fixture', (species, seed) => {
    const session = Session.fromConfig(testConfig({ species, seed, demoAssets: false, startPopulation: 50_000, stateCount: 1 }));
    const state = session.state;
    const player = state.states[0]!;
    const colony = player.life!.colonies[0]!;
    const body = state.bodies.find((b) => b.id === colony.bodyId)!;
    const pad = body.sectors.find((sec) => sec.owner === player.id && isOcean(body, sec) === (species.habitat === 'aquatic') && !sec.macro?.length)!;
    expect(pad).toBeDefined();
    const order = (op: ProbeCommand['op'], issuer = player.id): Envelope => ({ issuer, cmd: { type: 'probe', bodyId: body.id, sector: pad.index, op } });
    expect(validateCommand(state, order('assemble')).ok).toBe(false);
    const initial = probeAtSite(body, 0.18, (isOcean(body, pad) ? body.seaLevelM : pad.elevationM) + 5, 1200);
    const env = probeEnvironment(body);
    const result = preflight(initial, env);
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) throw new Error(result.reason);
    expect(result.ticks).toBeGreaterThan(1);
    expect(result.parked.fuelKg).toBeLessThan(initial.fuelKg);
    expect(availableDeltaV(initial.dryKg, result.parked.fuelKg, PROBE_EXHAUST_KMS)).toBeGreaterThan(0.05);
    expect(flightOrbit(result.parked, env.gm)!.periapsisKm).toBeGreaterThan(env.atmosphereTopKm + 25);
    let actual = initial;
    for (let i = 0; i < result.ticks; i++) actual = stepProbe(actual, env)!;
    expect(actual).toEqual(result.parked);
    expect(preflight(initial, { ...env, gm: env.gm * 50 })).toMatchObject({ ok: false, reason: expect.stringMatching(/itki/) });
  });

  it('charges a ready probe once and launches it through the ordinary hourly grid and authority', () => {
    // Declared fixture: technology, stores, grid and a pad are provided. The order and flight are real.
    const s = Session.fromConfig(testConfig({ species: structuredClone(DEFAULT_SPECIES), seed: 'k21', demoAssets: false, startPopulation: 500_000, stateCount: 1 }));
    const state = s.state;
    const player = state.states[0]!;
    player.research!.done = closePrereqs(new Set([...player.research!.done, 'C_LAUNCH']));
    player.research!.granted = [...player.research!.done];
    const colony = player.life!.colonies[0]!;
    const body = state.bodies.find((b) => b.id === colony.bodyId)!;
    const pad = body.sectors.find((q) => q.owner === player.id && !q.macro?.length && !isOcean(body, q))!;
    expect(pad).toBeDefined();
    const industry = newComplex(state, body, pad, 'industry', [0, 1], true);
    industry.modules.push(newModule(body, pad, state.nextId++, 'launchpad', 's', 1), newModule(body, pad, state.nextId++, 'workshop', 's', 1));
    const power = newComplex(state, body, pad, 'energy', [1, 1], true);
    power.modules.push(newModule(body, pad, state.nextId++, 'geothermal', 'l', 1), newModule(body, pad, state.nextId++, 'geothermal', 'l', 1));
    project(pad);
    const queue = (op: ProbeCommand['op']) => s.submit({ issuer: player.id, cmd: { type: 'probe', op, bodyId: body.id, sector: pad.index } });
    expect(queue('assemble').ok).toBe(true);
    expect(queue('assemble').ok).toBe(true); // accepted into the queue, rejected on the authoritative tick
    const events = s.tick();
    expect(events.filter((e) => e.type === 'commandApplied' && e.commandType === 'probe')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'commandRejected' && e.commandType === 'probe')).toHaveLength(1);
    expect(queue('launch').ok).toBe(true);
    expect(s.tick().some((e) => e.type === 'commandRejected' && e.commandType === 'probe')).toBe(true);
    const store = tileStore(player, body, colony, pad.index);
    for (const [m, amount] of Object.entries(PROBE_COST)) put(colony, store, m as Material, amount);
    for (let h = 0; h < 72 && !colony.yard?.ready.length; h++) s.run(60);
    expect(colony.yard?.ready[0]?.fuelKg, colony.yard?.orders[0]?.wait).toBe(67_000);
    expect(PROBE_WORK).toBe(1200);
    expect(store.stock.fuel ?? 0).toBeLessThan(PROBE_COST.fuel!);
    expect(queue('launch').ok).toBe(true);
    for (let h = 0; h < 24 && !state.units.some((u) => u.spaceflight); h++) s.run(60);
    const probe = state.units.find((u) => u.spaceflight)!;
    expect(probe?.owner).toBe(player.id);
    expect(colony.yard).toBeUndefined();
    expect(loadSave(createSave(state, [])).state.units.find((u) => u.id === probe.id)!.spaceflight).toEqual(probe.spaceflight);
    s.run(30);
    expect(flightStatus(probe.spaceflight!, probeEnvironment(body))).toBe('orbit');
  });
});
