/**
 * BİLİM-1 (DEC-0116): which technology helps a state now. Two readings of what stands there and of the world around it, with no
 * fixed order of technologies: `bottlenecks` names what would ease a shortage that really exists, `idleTechs` what would
 * open only things this state has no use for (a fitting for a plant it does not own, life support for a ground its world does
 * not have, parts of the other way of building). The AI and the proposal on the research screen read the same.
 */
import { sealed } from './larders';
import type { ColonyFlows } from './life';
import { basicShort, storageCap } from './economy';
import { FIT } from './fits';
import { isOcean } from './coords';
import { findBody } from './orbit';
import { techPath } from './finals';
import { TECHS } from './research';
import { hasTech } from './researchState';
import { moves } from './species';
import { designOf } from './speciesRules';
import { bodyBlock, PART, styleOf } from './vehicles';
import { ORNAMENT } from './pieces';
import { unlocksOf, type Unlock } from './unlocks';
import type { Body, BuildingType, GameState, PoliticalState } from './types';

interface Ground {
  bodies: Body[];
  plants: Set<BuildingType>;
  land: boolean;
  liquid: boolean;
}
function groundOf(state: GameState, st: PoliticalState): Ground {
  const g: Ground = { bodies: [], plants: new Set(), land: false, liquid: false };
  for (const col of st.life?.colonies ?? []) {
    const body = findBody(state, col.bodyId)!;
    g.bodies.push(body);
    for (const sec of body.sectors) {
      if (isOcean(body, sec)) g.liquid = true;
      else g.land = true;
      if (sec.owner !== st.id) continue;
      for (const map of [sec.buildings, sec.undergroundBuildings]) for (const [t, n] of Object.entries(map)) if (n) g.plants.add(t as BuildingType);
    }
  }
  return g;
}
/** Whether what a technology opens has something to stand on or to be used for in this state's world. */
function useful(state: GameState, st: PoliticalState, g: Ground, u: Unlock): boolean {
  const m = moves(designOf(state, st.id));
  switch (u.kind) {
    case 'fit': {
      const f = FIT.get(u.fit)!;
      if (!f.types.some((t) => g.plants.has(t)) || (f.use === 'launch' && !hasTech(st, 'C_LAUNCH'))) return false;
      return f.use === 'landBuild' || f.use === 'landSight' ? g.land && (m.land || hasTech(st, 'A_LAND_LIFE')) : f.use === 'seaBuild' || f.use === 'seaSight' ? g.liquid && (m.liquid || hasTech(st, 'A_AQUA_LIFE')) : true;
    }
    case 'part': {
      const p = PART.get(u.part);
      // A spacecraft module is of use to whoever can build and launch spacecraft.
      if (p?.sp && !hasTech(st, 'C_LAUNCH')) return false;
      // An ornament alone is no reason to research anything.
      if (!p) return ORNAMENT.get(u.part) === undefined;
      if (u.style && u.style !== styleOf(st)) return false;
      return !!p.sp || p.classes.some((c) => g.bodies.some((b) => bodyBlock(b, c) === null) && (c === 'sea' || c === 'sub' ? m.liquid : m.land));
    }
    case 'ability':
      if (u.id === 'landLife') return !m.land && g.land;
      if (u.id === 'aquaLife') return !m.liquid && g.liquid;
      if (u.id === 'seaDig') return g.liquid && (m.liquid || hasTech(st, 'A_AQUA_LIFE'));
      if (u.id === 'spectra') return g.plants.has('observatory');
      if (u.id === 'grown') return styleOf(st) === 'biological';
      if (u.id === 'aircraft') return m.land && g.bodies.some((b) => bodyBlock(b, 'air') === null);
      return true;
    default:
      return true;
  }
}
/** Open technologies that help nothing here and lead to none that does. */
export function idleTechs(state: GameState, st: PoliticalState): Set<string> {
  const g = groundOf(state, st);
  const wanted = new Set<string>();
  for (const t of TECHS) if (!t.future && !hasTech(st, t.id) && unlocksOf(t.id).some((u) => useful(state, st, g, u))) wanted.add(t.id);
  // What stands on the way to something useful is not idle: the ways that must be walked, not every alternative.
  const out = new Set<string>();
  const way = new Set<string>();
  for (const x of techPath(st, [...wanted])) way.add(x);
  for (const t of TECHS) if (!t.future && !hasTech(st, t.id) && !wanted.has(t.id) && !way.has(t.id)) out.add(t.id);
  return out;
}

export interface Bottleneck {
  /** The technology that opens the remedy (its prerequisites come first). */
  tech: string;
  why: string;
}
/** Remedies for what is short now, the most pressing first; each only where its technology is still missing and useful. */
export function bottlenecks(state: GameState, st: PoliticalState, flowsOf: (col: NonNullable<PoliticalState['life']>['colonies'][number]) => ColonyFlows): Bottleneck[] {
  const out: Bottleneck[] = [];
  const g = groundOf(state, st);
  const put = (why: string, ...techs: string[]): void => {
    // The first of the remedies that is still unknown: the next one waits until this one stands and was not enough.
    const t = techs.find((id) => !hasTech(st, id) && unlocksOf(id).some((u) => useful(state, st, g, u)));
    if (t && !out.some((b) => b.tech === t)) out.push({ tech: t, why });
  };
  for (const col of st.life?.colonies ?? []) {
    const f = flowsOf(col);
    const body = findBody(state, col.bodyId)!;
    // KOLONİ-1: under a closed roof no farm and no pump can stand: such a place lives on its garden and on supplies.
    if (sealed(state, st, body)) continue;
    if (f.foodProd < f.foodUse) put('besin açığı', 'A_HUSBANDRY', 'A_ECOLOGY', 'A_BIOMASS');
    if (f.liquidProd < f.liquidUse) put('yaşam sıvısı açığı', 'A_SOLVENT');
    if (col.powerAlert) put('enerji açığı', 'B_SOLAR', 'B_GEOTHERMAL', 'B_PHOTOVOLTAIC', 'B_STORAGE');
    if (basicShort(col, col.stock as Record<string, number>)) put('ham madde açığı', 'B_EXTRACTION', 'A_SOLVENT');
    let held = 0;
    for (const v of Object.values(col.stock)) held += v ?? 0;
    if (held * 100 >= storageCap(body, st.id) * 85) put('depo dolmak üzere', 'B_LOGISTICS');
    if (col.orders.filter((o) => !o.paused).length > f.orderCap) {
      const own = moves(designOf(state, st.id));
      put('şantiye kuyruğu', own.liquid && !own.land ? 'B_SUBSEA_BUILD' : 'B_LAND_BUILD');
    }
  }
  return out;
}
