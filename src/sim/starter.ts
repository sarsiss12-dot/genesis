/**
 * KOMPLEKS-1: the start settlement of a species colony, laid out in legal complexes.
 *
 * Sizes follow the F4.1 start rules (115 % food, two days of tanks, 110 % homes, the F6.3 grid
 * cover); every building stands as a catalogue module inside a macro slot of a livable sector,
 * exactly as a player could build it (one-slot complexes: the wider ones need research). Nothing
 * exceeds a slot or module limit: when the land is too small `layStarter` returns the function that
 * did not fit and world generation claims one more sector; with `overflow` (no livable sector is left on
 * the body) the rest is placed in visible `legacy` complexes.
 */
import { depotRange, grantStarterGrid, starterGridCover } from './economy';
import { weatherAt, HABITAT_ECO } from './ecology';
import { PROFILE_PERMILLE, TANK_T, tankProfile, type Fluid } from './fluids';
import { canRanch, FARM_YIELD, farmFactor, pastureCapacity, PEOPLE_PER_HOUSING, PUMP_YIELD, pumpYield, RANCH_FACTOR, RANCH_LIQUID, ranchUnits } from './life';
import { FAMILY, freeFoot, freeModules, MODULE_UNITS, newModule, placeExisting, placeLegal, project, unitsOf } from './macro';
import { speciesEffects, type SpeciesDesign } from './species';
import type { Body, BuildingType, GameState, Id, ModuleTier, Sector } from './types';

/** F4.1-01: start food buffer (permille of need) and the start efficiency (800 + welfare 600 / 5). */
export const START_FOOD_MARGIN = 1150;
export const START_EFFICIENCY = 920;

type Ids = Pick<GameState, 'nextId'>;

/** A standing food complex with a free module place. */
const foodRoom = (q: Sector): boolean => (q.macro ?? []).some((c) => c.family === 'food' && freeModules(undefined, c) > 0);
/** Whether one more module of a function has a legal place in a sector. */
const fits = (body: Body, sec: Sector, t: BuildingType, overflow: boolean): boolean => overflow || (sec.macro ?? []).some((c) => FAMILY[c.family].members.includes(t) && freeModules(undefined, c) > 0) || freeFoot(body, sec, 1) !== null;

/** Lay the start settlement out on `land` (claim order). Returns null, or the function that found no place. */
export function layStarter(ids: Ids, state: Pick<GameState, 'config'>, design: SpeciesDesign, body: Body, ownerId: Id, land: readonly Sector[], pop: number, overflow = false): BuildingType | null {
  for (const sec of body.sectors)
    if (sec.owner === ownerId) {
      sec.buildings = {};
      delete sec.macro;
    }
  const put = (sec: Sector, t: BuildingType, tier: ModuleTier = 's'): boolean => {
    const m = newModule(body, sec, ids.nextId++, t, tier, unitsOf(t, tier));
    if (overflow) placeExisting(ids, body, sec, m);
    else if (!placeLegal(ids, body, sec, m)) return false;
    project(sec);
    return true;
  };
  const cap = land[0]!;
  const others = [...land.slice(1), cap];
  const anywhere = (t: BuildingType, tier: ModuleTier = 's', order: readonly Sector[] = others) => order.some((sec) => put(sec, t, tier));

  // The first sector: power, stores and the vehicle works.
  const kit = { buildings: {} } as Sector;
  grantStarterGrid(design, body, Object.assign(kit, { elevationM: cap.elevationM, index: cap.index }));
  for (const t of ['solar', 'battery', 'geothermal'] as const) for (let k = 0; k < (kit.buildings[t] ?? 0); k++) if (!put(cap, t)) return t;
  cap.buildings.pylon = kit.buildings.pylon ?? 0;
  if (!put(cap, 'storage')) return 'storage';
  // The vehicle works stand at the depot: a new vehicle leaves it with an empty tank and fills up there.
  // On broken ground whose three slots the power and the stores fill, the works go to the next tile.
  if (!put(cap, 'workshop') && (body.relief !== 2 || !anywhere('workshop'))) return 'workshop';
  if (!anywhere('admin')) return 'admin';
  // The mine opens the starter deposits (guaranteed in its sector by world generation).
  if (!anywhere('mine')) return 'mine';
  // The rest of the grid: pylon chain, local nodes and plants for the first planned load.
  let lost = false;
  starterGridCover(state, body, ownerId, land, pop, (sec) => put(sec, 'geothermal') || anywhere('geothermal') || !(lost = true));
  if (lost) return 'geothermal';

  // Homes: large modules once the need is large, spread evenly over the land.
  const big = (t: BuildingType, left: number) => MODULE_UNITS[t].l !== undefined && left >= MODULE_UNITS[t].l!;
  const spread = (t: BuildingType, units: number, order: readonly Sector[]): boolean => {
    let left = units;
    for (let k = 0; left > 0; k++) {
      const tier: ModuleTier = big(t, left) ? 'l' : 's';
      let done = false;
      for (let q = 0; q < order.length && !done; q++) done = put(order[(k + q) % order.length]!, t, tier);
      if (!done) return false;
      left -= unitsOf(t, tier);
    }
    return true;
  };
  // One life complex per sector first, so food complexes keep their slots.
  if (!spread('housing', Math.ceil((pop * 11) / (PEOPLE_PER_HOUSING * 10)), others)) return 'housing';

  const e = speciesEffects(design);
  const use = (pop * e.foodNeed) / 24_000;
  const liquid = (pop * e.liquidNeed) / 24_000;
  // Pumps where the solvent is nearest; a poorer site needs more of them.
  const sites = land.filter((sec) => pumpYield(design, body, sec) > 0).sort((a, b) => pumpYield(design, body, b) - pumpYield(design, body, a) || a.index - b.index);
  const pumps = (needT: number): boolean => {
    let left = needT;
    if (!sites.length) return left <= 0 || anywhere('pump');
    while (left > 0) {
      const at = sites.filter((sec) => fits(body, sec, 'pump', overflow));
      const y = at.length ? pumpYield(design, body, at[0]!) : 0;
      // Among the best sites one with a food complex that has room (no slot is broken up for a lone pump).
      const sec = at.filter((q) => pumpYield(design, body, q) === y).sort((a, b) => Number(foodRoom(b)) - Number(foodRoom(a)) || a.index - b.index)[0];
      if (!sec) return false;
      const tier: ModuleTier = big('pump', Math.ceil(left / y)) ? 'l' : 's';
      if (!put(sec, 'pump', tier)) return false;
      left -= y * unitsOf('pump', tier);
    }
    return true;
  };
  if (!pumps(Math.max(PUMP_YIELD / 2, liquid * 1.2))) return 'pump';

  // F3.0-01 / F4.1-01: food modules where they yield most per building at the start efficiency and a
  // day of weather; land pastures of meat eaters stop at their sustainable capacity (KI-0036).
  const he = HABITAT_ECO[design.habitat];
  const farmEq = (sec: Sector, b: 'farm' | 'ranch') => {
    let sum = 0;
    for (let h = 0; h < 6; h++) {
      const w = weatherAt(body, sec.index, h * 240);
      const wf = 1000 - Math.floor(((1000 - w.work) * he.exposure) / 1000);
      const f = b === 'ranch' ? RANCH_FACTOR : Math.max(100, farmFactor(design, body, { ...sec, buildings: { ...sec.buildings, farm: 1 } }, w));
      sum += Math.floor((f * wf) / 1000);
    }
    return Math.max(1, Math.floor((Math.floor(sum / 6) * START_EFFICIENCY) / 1000));
  };
  const want = (use * START_FOOD_MARGIN) / 1000;
  const floorNeed = (use * 1050) / 1000;
  const rows = land.map((sec) => ({ sec, farm: farmEq(sec, 'farm'), ranch: canRanch(design) ? farmEq(sec, 'ranch') : 0, pasture: pastureCapacity(design, body, sec) }));
  let made = 0;
  let ranches = 0;
  for (;;) {
    if (made >= floorNeed && made >= want - (FARM_YIELD * 500) / 1000) break;
    let best: { sec: Sector; b: 'farm' | 'ranch'; tier: ModuleTier; out: number; per: number } | null = null;
    for (const r of rows) {
      if (!fits(body, r.sec, 'farm', overflow)) continue;
      const farms = r.sec.buildings.farm ?? 0;
      const herd = r.sec.buildings.ranch ?? 0;
      for (const b of ['farm', 'ranch'] as const) {
        if (b === 'ranch' && !r.ranch) continue;
        for (const tier of ['l', 's'] as const) {
          const u = unitsOf(b, tier);
          // Past the sustainable pasture a meat eater's extra herd adds nothing (omnivore crops keep 70 %).
          const full = b === 'farm' ? Math.max(0, Math.min(u, r.pasture - farms)) : 0;
          const eq = b === 'farm' ? full * r.farm + (design.diet === 'carnivore' ? 0 : Math.floor(((u - full) * r.farm * 7) / 10)) : Math.floor(((ranchUnits(herd + u) - ranchUnits(herd)) * r.ranch) / 1000);
          const out = (FARM_YIELD * eq) / 1000;
          // A large module only where most of it is needed.
          if (out <= 0 || (tier === 'l' && out > (want - made) * 1.1)) continue;
          // Above the limits the load is spread by how full each sector already is.
          const crowd = overflow ? 1 + (r.sec.macro ?? []).reduce((x, c) => x + c.modules.length, 0) : 1;
          const per = Math.floor((out * 1000) / (u * crowd)) + (tier === 'l' ? 1 : 0);
          if (!best || per > best.per) best = { sec: r.sec, b, tier, out, per };
        }
      }
    }
    if (!best || !put(best.sec, best.b, best.tier)) {
      // No room or no more yield on this land: more land, unless what stands feeds the colony.
      if (made >= floorNeed || overflow) break;
      return 'farm';
    }
    made += best.out;
    if (best.b === 'ranch') ranches += unitsOf('ranch', best.tier);
  }
  if (!land.some((sec) => (sec.buildings.farm ?? 0) + (sec.buildings.ranch ?? 0) > 0) && !anywhere('farm')) return 'farm';
  if (ranches && !pumps(ranches * RANCH_LIQUID * 1.2)) return 'pump';
  // F4.1-03: two more days of the solvent in tanks (cisterns hold two).
  const perTank = Math.floor((TANK_T * PROFILE_PERMILLE[tankProfile(design.solvent as Fluid, body.climate?.tempK ?? 0)]) / 1000);
  if (!spread('tank', Math.max(1, Math.ceil(((liquid + ranches * RANCH_LIQUID) * 48) / perTank)), [cap, ...land.slice(1).sort((a, b) => Number(foodRoom(b)) - Number(foodRoom(a)))])) return 'tank';
  // Lived-in tiles too far from the first depot even for a new store (twice the range; scattered livable land)
  // get a store of their own: the player could build nothing at all there. Nearer ones stay the player's own
  // next step. Best effort: a full tile is served by its neighbour.
  const n = body.sectors.length;
  const ring = (a: number, b: number) => Math.min(Math.abs(a - b), n - Math.abs(a - b));
  const served = (q: Sector) => q === cap || land.some((d) => (d === cap || (d.buildings.storage ?? 0) > 0) && ring(d.index, q.index) <= 2 * depotRange(n));
  for (const sec of land) if (!served(sec) && !put(sec, 'storage')) land.some((d) => ring(d.index, sec.index) <= 2 * depotRange(n) && put(d, 'storage'));
  return null;
}
