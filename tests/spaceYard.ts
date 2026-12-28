/**
 * UZAY-ARAÇ-1: a declared fixture for the space tests: technology, stores, power and facilities are given; every order and
 * hour after it is ordinary play. The natural runs (bench/uzaynat, e2e uzanat) use nothing of this.
 */
import { validateCommand, type Command } from '../src/sim/commands';
import { isOcean } from '../src/sim/coords';
import { newComplex, newModule, project } from '../src/sim/macro';
import { closePrereqs, TECHS } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { spaceTemplates, type SpaceTemplateId } from '../src/sim/spaceDesign';
import { put, tileStore } from '../src/sim/stores';
import type { BuildingType, Material, VehicleStyle } from '../src/sim/types';
import { testConfig } from './helpers';

export const RICH: Partial<Record<Material, number>> = { steel: 80, components: 60, wire: 20, fuel: 900, biomass: 900, highAlloy: 30, composite: 20, refractory: 10, semiconductor: 10, cell: 10, ceramic: 10, carbon: 40, silicate: 60, nuclearFuel: 4 };
export interface YardOpts {
  style?: VehicleStyle;
  tech?: string[] | 'all';
  stock?: Partial<Record<Material, number>>;
  extra?: BuildingType[];
  population?: number;
  seed?: string;
  starCount?: 1 | 2 | 3;
}
export function spaceYard(o: YardOpts = {}) {
  const s = Session.fromConfig(testConfig({ species: structuredClone(DEFAULT_SPECIES), seed: o.seed ?? 'k21', demoAssets: false, startPopulation: o.population ?? 500_000, stateCount: 1, ...(o.starCount ? { starCount: o.starCount } : {}) }));
  const st = s.state.states[0]!;
  st.research!.done = o.tech === 'all' || !o.tech ? TECHS.map((t) => t.id).sort() : closePrereqs(new Set([...st.research!.done, ...o.tech]));
  st.research!.granted = [...st.research!.done];
  if (o.style) st.vehicles = { style: o.style, blueprints: [], groups: [], nextId: 1 };
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const own = body.sectors.filter((q) => q.owner === st.id && !isOcean(body, q));
  const at = own.find((q) => !q.macro?.length)!;
  const add = (kind: Parameters<typeof newComplex>[3], span: Parameters<typeof newComplex>[4], list: BuildingType[], size: 's' | 'l' = 's') => {
    const x = newComplex(s.state, body, at, kind, span, true);
    for (const b of list) x.modules.push(newModule(body, at, s.state.nextId++, b, size, 1));
  };
  add('industry', [0, 1], ['workshop', 'launchpad', ...(o.extra ?? [])]);
  if (o.style === 'biological') add('science', [1, 1], ['biolab']);
  add('energy', [2, 1], ['geothermal', 'geothermal'], 'l');
  project(at);
  const store = tileStore(st, body, col, at.index);
  for (const [m, t] of Object.entries(o.stock ?? RICH)) put(col, store, m as Material, t);
  /** Judged now, as the screen does, and sent when it passes. */
  const send = (cmd: Command) => {
    const v = validateCommand(s.state, { issuer: st.id, cmd });
    if (v.ok) s.submit({ issuer: st.id, cmd });
    return v;
  };
  const base = { type: 'space' as const, bodyId: body.id };
  const style = o.style ?? 'mechanical';
  /** Saves a ready spacecraft in the book and returns its id. */
  const design = (id: SpaceTemplateId, name: string = id) => {
    const t = spaceTemplates(s.state, st, body, style).find((x) => x.id === id)!;
    const bp = st.vehicles?.nextId ?? 1;
    const r = send({ type: 'vehicle', op: 'design', name, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: id, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) });
    s.tick();
    return { bp, r, t };
  };
  const until = (done: () => boolean, hours = 400) => {
    for (let h = 0; h < hours && !done(); h++) s.run(60);
    return done();
  };
  const flying = () => s.state.units.filter((u) => u.owner === st.id && u.spaceflight);
  return { s, st, col, body, at, other: own.find((q) => q.index !== at.index)!, send, base, design, until, flying, style };
}
