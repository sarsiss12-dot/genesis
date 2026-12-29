/**
 * KOLONİ-1: a declared fixture: the yard of spaceYard.ts (technology, stores and facilities given) in a world whose near bodies
 * are said to be measured, read and mapped. Every order and every hour after that is ordinary play.
 */
import { validateCommand, type Command } from '../src/sim/commands';
import { landingSite, planFor } from '../src/sim/missionOrders';
import { abilityOf } from '../src/sim/missionFit';
import { sizesOf, spaceTemplates, type SpaceTemplateId } from '../src/sim/spaceDesign';
import { put, tileStore } from '../src/sim/stores';
import { parkingKm } from '../src/sim/transfer';
import type { Body, Material, VehicleStyle } from '../src/sim/types';
import { spaceYard } from './spaceYard';

type Tpl = Extract<SpaceTemplateId, 'sp_settle' | 'sp_outpost' | 'sp_supply'>;
export function koloniYard(o: { seed?: string; style?: VehicleStyle; population?: number } = {}) {
  const style = o.style ?? 'mechanical';
  const w = spaceYard({ seed: o.seed ?? 'k6', style, ...(o.population ? { population: o.population } : {}) });
  const S = w.s.state;
  for (const b of S.bodies) if (b.kind !== 'star') {
    w.st.sky![String(b.id)] = { ...w.st.sky![String(b.id)], level: 3, progress: 0, read: true };
    (w.st.mapped ??= {})[String(b.id)] = b.sectors.map((q) => q.index);
  }
  const store = tileStore(w.st, w.body, w.col, w.at.index);
  for (const m of ['fuel', 'biomass'] as Material[]) put(w.col, store, m, 2000);
  const moon = S.bodies.filter((b) => b.kind === 'moon' && b.orbit!.parentId === w.body.id && b.surfaceKind === 'rocky').sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0]!;
  const stone = S.bodies.find((b) => b.family === 'captured' && b.orbit!.parentId === w.body.id);
  /** The first size of a ready ship that sets a load down there. */
  const fit = (id: Tpl, to: Body, cargoKg: number) => {
    const why: string[] = [];
    for (let k = 0; k < sizesOf(id, style); k++) {
      const t = spaceTemplates(S, w.st, w.body, style, { [id]: k }).find((x) => x.id === id)!;
      const a = abilityOf(S, w.st, w.body, { ...t, style }, to, { cargoKg, ...(id === 'sp_settle' ? { folk: 8 } : {}) });
      if (a.land?.ok) return { k, t, a };
      why.push(`${k}: ${!a.home.ok ? a.home.why : !a.orbit?.ok ? a.orbit?.why : a.land && !a.land.ok ? a.land.why : '?'}`);
    }
    return { k: -1, t: null, a: null, why };
  };
  /** Builds a ship of a ready design and returns it standing. */
  const ship = (id: Tpl, size: number) => {
    const t = spaceTemplates(S, w.st, w.body, style, { [id]: size }).find((x) => x.id === id)!;
    const bp = w.st.vehicles?.nextId ?? 1;
    const d = w.send({ type: 'vehicle', op: 'design', name: `${id}${size}`, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: id, pieces: structuredClone(t.pieces!) });
    if (!d.ok) throw new Error(d.reason);
    w.s.tick();
    const b = w.send({ ...w.base, op: 'build', sector: w.at.index, bp });
    if (!b.ok) throw new Error(b.reason);
    w.s.tick();
    const had = w.col.yard!.ready.length;
    w.until(() => w.col.yard!.ready.length > had || !w.col.yard!.orders.length, 1200);
    return w.col.yard!.ready.at(-1)!;
  };
  const must = (cmd: Command) => {
    const v = validateCommand(S, { issuer: w.st.id, cmd });
    if (!v.ok) throw new Error(`${JSON.stringify(cmd).slice(0, 90)}: ${v.reason}`);
    w.s.submit({ issuer: w.st.id, cmd });
    w.s.tick();
  };
  const unit = () => w.flying().at(-1)!;
  /** Launches the craft and flies it down on a body. */
  const land = (craft: number, to: Body, sector?: number) => {
    must({ ...w.base, op: 'launch', craft });
    const n = w.flying().length;
    if (!w.until(() => w.flying().length > n, 300)) throw new Error(`kalkmadı: ${w.col.yard?.ready.find((c) => c.id === craft)?.wait}`);
    const u = unit();
    w.until(() => S.units.find((x) => x.id === u.id)!.spaceflight!.ascentS === undefined, 10);
    const plan = () => planFor(S, w.st.id, u.id, { body: to.id, op: 'land', altitudeKm: parkingKm(to), sector: sector ?? landingSite(w.st, to)! });
    let p = plan();
    // Like a voyage order: it waits in orbit for a way its propellant is enough for.
    for (let k = 0; !p.ok && k < 60; k++) {
      w.s.run(12 * 60);
      p = plan();
    }
    if (!p.ok) throw new Error(`plan: ${p.reason}`);
    must({ type: 'orbit', unitId: u.id, atTick: S.tick, op: 'mission', nodes: p.nodes, goal: p.goal, risk: true } as Command);
    w.until(() => !!u.spaceflight!.landed || !!u.spaceflight!.impact, Math.ceil(p.totalS / 3600) + 200);
    return u;
  };
  return { ...w, S, moon, stone, fit, ship, must, land, unit };
}
