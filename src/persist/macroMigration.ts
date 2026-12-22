/**
 * KOMPLEKS-1 save migration 11 -> 12 (DEC-0060): placed sites become modules of macro complexes.
 *
 * Deterministic and lossless: the building counts of every sector (so capacity, jobs, output,
 * population and stocks), charge, research and running work with its reserved material are exactly
 * those of the old save. Buildings of one type are gathered into catalogue modules (large, standard,
 * then one with its exact remainder); a module takes the id, seed and builder's art of its oldest
 * site. What no longer fits three slots of five modules stands on as a visible `legacy` complex that
 * takes nothing new until it is within its limits.
 */
import { siteArt, stampLegacyArt } from '../sim/sites';
import { FAMILY, familyOf, findComplex, freeFoot, freeModules, newComplex, placeExisting, project, splitUnits, tidy, unitsOf } from '../sim/macro';
import type { Body, BuildingSite, BuildingType, Colony, ComplexFamily, GameState, MacroModule, Sector } from '../sim/types';

export function migrateMacro(state: GameState): void {
  if (!state.states.some((x) => x.life)) return;
  stampLegacyArt(state);
  for (const body of state.bodies)
    for (const sec of body.sectors) {
      const cols = state.states.flatMap((x) => x.life?.colonies ?? []).filter((c) => c.bodyId === body.id);
      const moduleOf = gather(state, body, sec);
      for (const col of cols) for (const o of col.orders) if (o.sector === sec.index) bindOrder(state, body, sec, col, o.id, moduleOf);
      delete sec.sites;
      delete sec.complexes;
    }
}

/** Counts of a sector as modules in complexes. Returns the module each old site went into. */
function gather(state: GameState, body: Body, sec: Sector): Map<number, number> {
  const moduleOf = new Map<number, number>();
  const art = siteArt(state, sec.owner);
  const byFamily = new Map<ComplexFamily, MacroModule[]>();
  for (const [t, n] of Object.entries(sec.buildings) as [BuildingType, number][]) {
    if (t === 'pylon' || n <= 0) continue;
    const sites = (sec.sites ?? []).filter((x) => x.type === t).sort((a, b) => a.id - b.id);
    let at = 0;
    for (const q of splitUnits(t, n)) {
      const own: BuildingSite[] = sites.slice(at, at + q.units);
      at += q.units;
      const first = own[0];
      const id = first?.id ?? state.nextId++;
      const a = first?.art ?? art;
      const m: MacroModule = { id, type: t, tier: q.tier, units: q.units, seed: first?.seed ?? 0, ...(a ? { art: { ...a } } : {}) };
      for (const x of own) moduleOf.set(x.id, id);
      const f = familyOf(t);
      byFamily.set(f, [...(byFamily.get(f) ?? []), m]);
    }
  }
  // The largest families take the three slots; each gets one complex before any takes a second.
  const order = Object.keys(FAMILY) as ComplexFamily[];
  const rows = [...byFamily].sort((a, b) => b[1].length - a[1].length || order.indexOf(a[0]) - order.indexOf(b[0]));
  for (const [, mods] of rows) for (const m of mods.splice(0, 5)) placeExisting(state, body, sec, m, art);
  for (const [, mods] of rows) for (const m of mods) placeExisting(state, body, sec, m, art);
  tidy(sec);
  if (sec.macro) project(sec);
  return moduleOf;
}

/** A running surface order keeps its work and material and is bound to a module place. */
function bindOrder(state: GameState, body: Body, sec: Sector, col: Colony, id: number, moduleOf: Map<number, number>): void {
  const o = col.orders.find((x) => x.id === id)!;
  const site = o.site;
  delete o.slot;
  delete o.foot;
  delete o.site;
  const t = o.building;
  if (o.layer !== 'surface' || t === null || t === 'pylon') return;
  const all = (sec.macro ?? []).flatMap((c) => c.modules.map((m) => ({ c, m })));
  o.units = 1;
  if (o.kind === 'demolish') {
    const taken = (mid: number) => col.orders.filter((x) => x !== o && x.kind === 'demolish' && x.module === mid).reduce((a, x) => a + (x.units ?? 1), 0);
    const own = site === undefined ? undefined : all.find((x) => x.m.id === moduleOf.get(site));
    const hit = own ?? all.filter((x) => x.m.type === t && taken(x.m.id) < x.m.units).sort((a, b) => b.m.id - a.m.id)[0];
    if (hit) {
      o.complex = hit.c.id;
      o.module = hit.m.id;
    } else {
      // Nothing left to take down: the order would have ended without effect; its work is dropped.
      col.orders.splice(col.orders.indexOf(o), 1);
    }
    return;
  }
  o.tier = 's';
  // An incomplete module of the type is filled up first (no new place needed).
  const promised = (mid: number) => col.orders.filter((x) => x !== o && x.kind === 'build' && x.module === mid).reduce((a, x) => a + (x.units ?? 1), 0);
  const gap = all.find((x) => x.m.type === t && x.m.units + promised(x.m.id) < unitsOf(t, x.m.tier));
  if (gap) {
    o.complex = gap.c.id;
    o.module = gap.m.id;
    o.tier = gap.m.tier;
    return;
  }
  const list = sec.macro ?? [];
  const room = list.find((c) => FAMILY[c.family].members.includes(t) && c.width > 0 && freeModules(col, c) > 0) ?? list.find((c) => c.width === 0 && FAMILY[c.family].members.includes(t) && col.orders.filter((x) => x.complex === c.id).length < 5);
  if (room) {
    o.complex = room.id;
    return;
  }
  const s = freeFoot(body, sec, 1);
  if (s !== null) {
    o.complex = newComplex(state, body, sec, familyOf(t), [s, 1], false, siteArt(state, sec.owner)).id;
    return;
  }
  // The place was granted by the old rules: it joins a full complex, which then shows as legacy.
  const least = [...list].sort((a, b) => Number(FAMILY[b.family].members.includes(t)) - Number(FAMILY[a.family].members.includes(t)) || a.modules.length - b.modules.length || a.id - b.id)[0];
  if (least) o.complex = findComplex(sec, least.id)!.id;
}
