/** Structural validation of a loaded GameState (untrusted save data). */
import { SITES_CAP } from '../sim/lastSeen';
import { MAP_WORK } from '../sim/sky';
import { DUG_H, freightOk, WAYS_MAX } from '../sim/freight';
import { legsOk } from '../sim/legs';
import { FIT } from '../sim/fits';
import { restOk } from '../sim/rest';
import { capacityOf, FAMILY, footOf, inSync, MACRO_SLOTS, TOGGLE_TYPES, unitsOf } from '../sim/macro';
import { MARK_MAX } from '../sim/raceMark';
import { FOCI, LAB_TYPES, TEAMS_MAX, RESEARCH_QUEUE_MAX, TECH } from '../sim/research';
import { SMALL_FAMILIES, FIT_IDS, type FitId, LOAD_FOR, LOSS_KINDS, SCIENCE_POOLS, PRODUCTS, RESOURCES, VEIN_KINDS, BUILDING_TYPES, COMPLEX_FAMILIES, LAYERS, JOBS, HARVEST_MODES, LABOR_MODES, MATERIALS, POWER_USES, ZONE_KINDS, ZONE_AUTO, ARCH_STYLES, VEHICLE_CLASSES, VEHICLE_SLOTS, VEHICLE_STYLES, type GameState, type MacroComplex, type VehicleLook, type VehicleStyle } from '../sim/types';
import { validateConfig } from '../sim/worldgen';
import { FIGURES, PART, statsOf } from '../sim/vehicles';
import { BRINE, ENV_IDS, type EnvId } from '../sim/environs';
import { TAILINGS } from '../sim/tailings';
import { KITS } from '../sim/kits';
import { PREFER, preferOk, PROCESS } from '../sim/processes';
import { DESIGN_SCHEMA, extrasShape } from '../sim/designCore';
import { fitShape } from '../sim/pieces';
import { templateOk } from '../sim/design';
import { FINALS_MAX, finalShape, prioOk } from '../sim/finals';
import { REACTOR_HOURS_PER_T } from '../sim/economy';
import { MAX_UNDERGROUND_SLOTS, UNDERGROUND_BUILDINGS } from '../sim/constants';
import { BIOCHEMS, SOLVENTS, validateSpecies } from '../sim/species';
import { MAX_BODY_ECCENTRICITY } from '../sim/orbit';
import { validSpaceflight } from '../sim/spaceflight';
import { validWork } from '../sim/spaceMining';
import { campErrors } from '../sim/camps';
import { voyageErrors } from '../sim/voyages';
import { larderOk } from '../sim/hold';
import { runErrors } from '../sim/mineRuns';
import { yardErrors } from '../sim/yard';

const TRAITS = ['rock', 'metal', 'volcanic', 'ocean', 'ice'] as const;
/** Carried work: a plant at most one batch ahead or one long batch behind; the hours left in the reactor; thousandths of a gathered tonne. */
const craftOk = (k: string, v: unknown): boolean =>
  Number.isSafeInteger(v) &&
  (/^(refinery|workshop)@-?\d+$/.test(k) ? (v as number) <= 999 && (v as number) >= -60_000 : (v as number) >= 0 && (/^reactor@\d+$/.test(k) ? (v as number) < REACTOR_HOURS_PER_T : k.startsWith('env:') && ENV_IDS.includes(k.slice(4) as never) && (v as number) <= 999));
/** Structure of a sector's complexes. */
/** K2-3: a chosen mining target. */
/** ENDÜSTRİ-1: components are distinct, never the main one, and with it at most the whole rock. */
function oreOk(res: unknown, o: { g?: unknown; with?: unknown } | undefined): boolean {
  if (!o || typeof o !== 'object' || !whole(o.g)) return false;
  if (o.with === undefined) return o.g <= 1_000_000;
  if (!Array.isArray(o.with) || !o.with.length) return false;
  let sum = o.g;
  const seen = new Set<unknown>([res]);
  for (const p of o.with as unknown[]) {
    if (!Array.isArray(p) || p.length !== 2 || seen.has(p[0]) || !RESOURCES.includes(p[0] as never) || !whole(p[1])) return false;
    seen.add(p[0]);
    sum += p[1];
  }
  return sum <= 1_000_000;
}
/** BİLİM-1: equipment of a module or a pending order: known, once each, in catalogue order. */
const fitsOk = (l: unknown): boolean => l === undefined || (Array.isArray(l) && l.length > 0 && l.every((f, i) => FIT_IDS.indexOf(f as FitId) > (i ? FIT_IDS.indexOf(l[i - 1] as FitId) : -1)));
const whole = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 1;
const targetOk = (t: unknown): boolean => typeof t === 'object' && t !== null && RESOURCES.includes((t as { res?: never }).res!) && [undefined, true].includes((t as { fallback?: true }).fallback);
function macroErrors(v: unknown, nextId: number): string[] {
  const e: string[] = [];
  const int = (x: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(x) && (x as number) >= min && (x as number) <= max;
  const art = (a: unknown) => a === undefined || (typeof a === 'object' && a !== null && (ARCH_STYLES as readonly unknown[]).includes((a as { style?: unknown }).style) && (BIOCHEMS as readonly unknown[]).includes((a as { base?: unknown }).base) && [undefined, 'organic'].includes((a as { craft?: 'organic' }).craft) && ((a as { mark?: unknown }).mark === undefined || int((a as { mark?: unknown }).mark, 0, MARK_MAX)));
  if (!Array.isArray(v) || !v.length || v.length > MACRO_SLOTS) return ['macro must be a list of 1-3 complexes'];
  const ids = new Set<number>();
  const taken = new Set<number>();
  for (const c of v as MacroComplex[]) {
    const w = `complex ${String(c?.id)}`;
    if (typeof c !== 'object' || c === null || !int(c.id, 1, nextId - 1) || ids.has(c.id) || !COMPLEX_FAMILIES.includes(c.family) || !int(c.slot, 0, MACRO_SLOTS - 1) || !int(c.width, 0, MACRO_SLOTS) || !int(c.seed, 0, 0xffffffff) || !art(c.art) || !Array.isArray(c.modules) || (c.legacy !== undefined && c.legacy !== true)) {
      e.push(`bad ${w}`);
      continue;
    }
    ids.add(c.id);
    if (c.want !== undefined && !(Array.isArray(c.want) && c.want.length === 2 && int(c.want[0], 0, MACRO_SLOTS - 1) && int(c.want[1], 1, MACRO_SLOTS))) {
      e.push(`${w}: bad reserved footprint`);
      continue;
    }
    if (c.target !== undefined && !targetOk(c.target)) e.push(`${w}: bad mining target`);
    if (c.collect !== undefined && !ENV_IDS.includes(c.collect)) e.push(`${w}: bad collector source`);
    if (c.width === 0 && !c.want) e.push(`${w}: no footprint`);
    if (c.width === 0 && c.modules.length) e.push(`${w}: modules without a hull`);
    const [s, n] = footOf(c);
    if (c.want && c.width > 0 && !(s <= c.slot && s + n >= c.slot + c.width)) e.push(`${w}: reserved footprint leaves the standing one`);
    if (s + n > MACRO_SLOTS) e.push(`${w}: footprint outside the sector`);
    for (let k = s; k < s + n; k++) {
      if (taken.has(k)) e.push(`${w}: overlaps another complex`);
      taken.add(k);
    }
    for (const m of c.modules) {
      if (typeof m !== 'object' || m === null || !int(m.id, 1, nextId - 1) || ids.has(m.id) || !BUILDING_TYPES.includes(m.type) || m.type === 'pylon' || (m.tier !== 's' && m.tier !== 'l') || !int(m.units, 1, unitsOf(m.type, m.tier)) || !int(m.seed, 0, 0xffffffff) || !art(m.art) || (m.off !== undefined && !(m.off === true && TOGGLE_TYPES.includes(m.type))) || !fitsOk(m.fits)) e.push(`${w}: bad module ${String(m?.id)}`);
      else ids.add(m.id);
    }
    const over = c.modules.length > capacityOf({ width: Math.max(c.width, c.want?.[1] ?? 0) }) || c.modules.some((m) => !FAMILY[c.family].members.includes(m.type));
    if (over !== (c.legacy === true)) e.push(`${w}: ${over ? 'above its limits without the legacy mark' : 'legacy mark without cause'}`);
  }
  return e;
}

export function validateState(s: unknown): string[] {
  const e: string[] = [];
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const isInt = (v: unknown, min = 0) => Number.isSafeInteger(v) && (v as number) >= min;
  const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (!isObj(s)) return ['state is not an object'];
  const st = s as unknown as GameState;
  if (st.schema !== 32) e.push(`unsupported state schema ${String(st.schema)}`);
  if (!isObj(st.config)) e.push('config missing');
  else e.push(...validateConfig(st.config).map((x) => `config: ${x}`));
  if (!isInt(st.tick)) e.push('tick must be a non-negative integer');
  if (!isInt(st.nextId, 1)) e.push('nextId must be a positive integer');
  // F4.0-01: the next life hour is an hour boundary that has not been processed yet.
  if (!isInt(st.lifeNext, 60) || st.lifeNext % 60 !== 0 || st.lifeNext < st.tick) e.push('lifeNext must be an unprocessed hour boundary (>= tick, multiple of 60)');
  if (!Array.isArray(st.rng) || st.rng.length !== 4 || !st.rng.every((x) => isInt(x) && x <= 0xffffffff)) e.push('rng must be four uint32 values');
  for (const key of ['bodies', 'states', 'units', 'meteors', 'impacts'] as const) {
    const arr = st[key] as unknown;
    if (!Array.isArray(arr)) {
      e.push(`${key} must be an array`);
      continue;
    }
    let prev = 0;
    for (const item of arr as { id?: unknown }[]) {
      if (!isObj(item) || !isInt(item.id, 1)) {
        e.push(`${key}: entry without valid id`);
        break;
      }
      if ((item.id as number) <= prev) e.push(`${key}: ids not strictly increasing at ${String(item.id)}`);
      if ((item.id as number) >= st.nextId) e.push(`${key}: id ${String(item.id)} >= nextId`);
      prev = item.id as number;
    }
  }
  if (!Array.isArray(st.species) || st.species.length === 0) e.push('species must be a non-empty array');
  if (e.length) return e;
  st.species.forEach((sp, i) => {
    if (!isObj(sp) || !['player', 'ai', 'default'].includes(sp.origin)) return e.push(`species ${i}: bad record`);
    for (const x of validateSpecies(sp.design).errors) e.push(`species ${i}: ${x}`);
    if (!st.bodies.some((b) => b.id === sp.homeBodyId)) e.push(`species ${i}: unknown home body`);
    if (!ARCH_STYLES.includes(sp.style)) e.push(`species ${i}: unknown architectural style`);
  });
  for (const x of st.states) {
    if (!isInt(x.speciesIndex) || x.speciesIndex >= st.species.length) e.push(`state ${x.id}: speciesIndex out of range`);
    if (x.controller !== 'human' && x.controller !== 'ai') e.push(`state ${x.id}: controller must be 'human' or 'ai'`);
    if (x.autoGrid !== undefined && x.autoGrid !== false) e.push(`state ${x.id}: autoGrid must be absent or false`);
  }
  const resOk = (m: unknown, where: string) => {
    if (!isObj(m)) return e.push(`${where}: not a resource map`);
    for (const [k, v] of Object.entries(m)) {
      if (!RESOURCES.includes(k as never)) e.push(`${where}: unknown resource ${k}`);
      if (!isInt(v)) e.push(`${where}: ${k} must be a non-negative integer`);
    }
  };
  const bodyIds = new Set(st.bodies.map((b) => b.id));
  const stateIds = new Set(st.states.map((x) => x.id));
  if (!bodyIds.has(st.homeBodyId)) e.push('homeBodyId does not reference a body');
  for (const b of st.bodies) {
    if (!isNum(b.radiusKm) || b.radiusKm <= 0) e.push(`body ${b.id}: bad radius`);
    if (b.spin !== 1 && b.spin !== -1) e.push(`body ${b.id}: spin must be 1 or -1`);
    if (b.kind === 'moon' && b.spin !== 1) e.push(`body ${b.id}: a tidally locked moon spins with its orbit (+1)`);
    if (b.kind === 'star' ? b.climate !== null : !isObj(b.climate)) e.push(`body ${b.id}: climate missing or not allowed`);
    else if (b.climate) {
      const c = b.climate;
      if (!isInt(c.tempK) || !isInt(c.pressureMbar) || !isInt(c.fluxPermille) || !Number.isSafeInteger(c.greenhouseK)) e.push(`body ${b.id}: bad climate numbers`);
      if (c.liquid !== null && !SOLVENTS.includes(c.liquid)) e.push(`body ${b.id}: unknown liquid`);
      if (c.life !== null && !BIOCHEMS.includes(c.life)) e.push(`body ${b.id}: unknown life`);
    }
    if (b.orbit !== null) {
      const o = b.orbit;
      if (!isObj(o) || !isNum(o.radiusKm) || o.radiusKm <= 0 || !isNum(o.periodS) || o.periodS <= 0 || !isNum(o.phase0)
        || (o.eccentricity !== undefined && (!isNum(o.eccentricity) || o.eccentricity < 0 || o.eccentricity > MAX_BODY_ECCENTRICITY))
        || (o.apsis !== undefined && (!isNum(o.apsis) || o.apsis < 0 || o.apsis >= 1))
        || (o.direction !== undefined && o.direction !== 1 && o.direction !== -1)) e.push(`body ${b.id}: bad orbit elements`);
      else if (o.parentId !== null && !(o.parentId < b.id && bodyIds.has(o.parentId))) e.push(`body ${b.id}: parent must precede child`);
    }
    if (!Array.isArray(b.sectors) || !Array.isArray(b.craters)) {
      e.push(`body ${b.id}: sectors/craters missing`);
      continue;
    }
    // F5.1-04: veins: unique ids, valid resource/layer, ascending member sectors, a sector in at most one vein per resource and layer.
    if (b.relief !== undefined && (b.relief !== 2 || b.surfaceKind !== 'rocky')) e.push(`body ${b.id}: unknown relief version ${String(b.relief)}`);
    if (b.traits !== undefined && (!isObj(b.traits) || TRAITS.some((k) => !isInt((b.traits as never)[k]) || (b.traits as never)[k] < 0 || (b.traits as never)[k] > 1000))) e.push(`body ${b.id}: bad geological traits`);
    if (b.family !== undefined && (b.kind !== 'asteroid' || !SMALL_FAMILIES.includes(b.family))) e.push(`body ${b.id}: unknown small-body family`);
    if (b.geology !== undefined && (![2, 3].includes(b.geology) || b.surfaceKind !== 'rocky')) e.push(`body ${b.id}: unknown geology version ${String(b.geology)}`);
    if (b.veins !== undefined) {
      const seen = new Set<string>();
      const vids = new Set<number>();
      if (!Array.isArray(b.veins)) e.push(`body ${b.id}: veins must be an array`);
      else
        for (const v of b.veins) {
          const okS = isObj(v) && Array.isArray(v.sectors) && v.sectors.length > 0 && v.sectors.length <= 4 && v.sectors.every((x: unknown, k: number) => isInt(x) && (x as number) < b.sectors.length && (k === 0 || (x as number) > (v.sectors as number[])[k - 1]!));
          if (!okS || !isInt(v.id) || vids.has(v.id as number) || (v.id as number) >= st.nextId || !RESOURCES.includes(v.resource as never) || (v.layer !== 'surface' && v.layer !== 'underground')) {
            e.push(`body ${b.id}: bad vein ${String(isObj(v) ? v.id : v)}`);
            continue;
          }
          const f = v.form;
          if (b.geology ? !isObj(f) || !VEIN_KINDS.includes(f.kind as never) || !isInt(f.d0) || !isInt(f.d1) || (f.d1 as number) <= (f.d0 as number) || !Array.isArray(f.s) || f.s.length !== (v.sectors as number[]).length || !f.s.every((x: unknown) => isInt(x)) : f !== undefined) e.push(`body ${b.id}: vein ${String(v.id)} has a bad shape`);
          if (!oreOk(v.resource, v.ore)) e.push(`body ${b.id}: vein ${String(v.id)} has a bad ore`);
          if (v.dug !== undefined && !isInt(v.dug, 1)) e.push(`body ${b.id}: vein ${String(v.id)} has bad dug tonnes`);
          vids.add(v.id as number);
          for (const x of v.sectors as number[]) {
            const k = `${String(v.layer)}:${String(v.resource)}:${x}`;
            if (seen.has(k)) e.push(`body ${b.id}: sector ${x} in two ${String(v.resource)} veins`);
            seen.add(k);
          }
        }
    }
    b.sectors.forEach((sec, i) => {
      const w = `body ${b.id} sector ${i}`;
      if (sec.index !== i) e.push(`${w}: index mismatch`);
      if (!isInt(sec.population)) e.push(`${w}: population must be a non-negative integer`);
      if (!isInt(sec.damage) || sec.damage > 1000) e.push(`${w}: damage out of range`);
      if (sec.owner !== null && !stateIds.has(sec.owner)) e.push(`${w}: unknown owner ${sec.owner}`);
      if (sec.centre !== undefined && sec.centre !== true) e.push(`${w}: bad centre mark`);
      if (sec.outpost !== undefined && (sec.outpost !== true || sec.owner === null)) e.push(`${w}: an outpost needs an owner`);
      if (sec.camp !== undefined) e.push(...campErrors(sec.camp, sec.owner !== null).map((x) => `${w}: ${x}`));
      if (!Number.isSafeInteger(sec.elevationM)) e.push(`${w}: elevation must be an integer`);
      if (b.relief === 2 ? ![0, 1, 2, 3].includes(sec.form as number) : sec.form !== undefined) e.push(`${w}: landform does not match the relief version`);
      for (const [k, v] of Object.entries(sec.buildings ?? {})) if (!BUILDING_TYPES.includes(k as never) || !isInt(v)) e.push(`${w}: bad building entry ${k}`);
      resOk(sec.surface, `${w} surface`);
      resOk(sec.underground, `${w} underground`);
      if (!isInt(sec.flora) || sec.flora > 1000) e.push(`${w}: flora must be 0..1000`);
      if (!isInt(sec.fauna) || sec.fauna > 1000) e.push(`${w}: fauna must be 0..1000`);
      if (!isInt(sec.soil) || sec.soil > 1000) e.push(`${w}: soil must be 0..1000`);
      if (!isInt(sec.undergroundDepthM)) e.push(`${w}: undergroundDepthM must be a non-negative integer`);
      if (!isInt(sec.excavatedSlots) || sec.excavatedSlots > MAX_UNDERGROUND_SLOTS) e.push(`${w}: excavatedSlots out of range`);
      // KOMPLEKS-1: complexes hold the counts; unique ids, footprints inside the sector and apart, limits kept.
      if ('sites' in sec || 'complexes' in sec) e.push(`${w}: placed sites belong to saves before version 12`);
      if (sec.heap !== undefined) {
        const h = sec.heap;
        const parts = Object.entries(h?.parts ?? {});
        if (!isInt(h?.t) || (h.back !== undefined && !isInt(h.back, 1)) || (h.parts !== undefined && !parts.length) || parts.some(([k, v]) => !RESOURCES.includes(k as never) || !isInt(v, 1)) || parts.reduce((a, [, v]) => a + (v as number), 0) > h.t) e.push(`${w}: bad tailings heap`);
      }
      if (sec.drawn !== undefined && (!Object.keys(sec.drawn).length || Object.entries(sec.drawn).some(([k, v]) => !BRINE[k as EnvId] || !isInt(v, 1) || (v as number) > BRINE[k as EnvId]!.cap))) e.push(`${w}: bad dissolved stock`);
      if (sec.deepFits !== undefined && !(isObjV(sec.deepFits) && Object.entries(sec.deepFits).every(([k, n]) => FIT.has(k as FitId) && !FIT.get(k as FitId)!.flat && isIntV(n, 1) && (n as number) <= FIT.get(k as FitId)!.types.reduce((a, t) => a + (((sec.undergroundBuildings as Record<string, number>) ?? {})[t] ?? 0), 0)))) e.push(`${w}: bad underground equipment`);
      if (sec.deepTarget !== undefined && !targetOk(sec.deepTarget)) e.push(`${w}: bad mining target`);
      if (sec.macro !== undefined) e.push(...macroErrors(sec.macro, st.nextId).map((x) => `${w}: ${x}`));
      if (sec.macro !== undefined || st.states?.some?.((x) => x.life)) {
        if (b.surfaceKind === 'rocky' && !e.length && !inSync(sec)) e.push(`${w}: modules do not match the building counts`);
      }
      if (!isObj(sec.undergroundBuildings)) e.push(`${w}: undergroundBuildings missing`);
      else {
        let used = 0;
        for (const [k, v] of Object.entries(sec.undergroundBuildings)) {
          if (!UNDERGROUND_BUILDINGS.includes(k as never) || !isInt(v)) e.push(`${w}: bad underground building entry ${k}`);
          else used += v;
        }
        if (isInt(sec.excavatedSlots) && used > sec.excavatedSlots) e.push(`${w}: more underground buildings than excavated slots`);
      }
    });
  }
  for (const x of st.states) {
    matOk(x.stock, `state ${x.id} stock`, e);
    if (x.life !== null) validateLife(x.life, `state ${x.id}`, (bodyId) => st.bodies.find((b) => b.id === bodyId), e, st.nextId);
    for (const key of ['known', 'assayed', 'mapped', 'deep', 'deepest', 'sounded'] as const) {
      const m = x[key];
      if (m === null || m === undefined) {
        if (m === undefined && key !== 'mapped' && key !== 'deep' && key !== 'deepest' && key !== 'sounded') e.push(`state ${x.id}: ${key} missing`);
        continue;
      }
      if (!isObj(m)) e.push(`state ${x.id}: ${key} must be an object or null`);
      else
        for (const [k, list] of Object.entries(m)) {
          const b = st.bodies.find((y) => String(y.id) === k);
          if (!b || !Array.isArray(list) || !list.every((v, i) => isInt(v) && v < b.sectors.length && (i === 0 || v > list[i - 1]!))) e.push(`state ${x.id}: bad ${key} for body ${k}`);
        }
    }
    // UZAY-ARAÇ-1.1 C: tiles that are being looked at from afar: not on the map yet, and not long enough for it.
    if (x.mapping !== undefined) {
      if (!isObj(x.mapping) || x.sky === undefined || !Object.keys(x.mapping).length) e.push(`state ${x.id}: mapping must be an object, only with a sky`);
      else
        for (const [k, m] of Object.entries(x.mapping)) {
          const b = st.bodies.find((y) => String(y.id) === k);
          if (!b || !isObj(m) || !Object.keys(m).length || !Object.entries(m).every(([i, v]) => /^\d+$/.test(i) && Number(i) < b.sectors.length && isInt(v, 1) && (v as number) < MAP_WORK)) e.push(`state ${x.id}: bad mapping for body ${k}`);
        }
    }
    if ((x.deep !== undefined || x.deepest !== undefined || x.sounded !== undefined) && x.assayed === null) e.push(`state ${x.id}: deep knowledge only in species worlds`);
    // K2-1: discovery registry (known resources, existing places, never in the future).
    if (x.found !== undefined) {
      if (!isObj(x.found) || x.life === null) e.push(`state ${x.id}: found must be an object, only in species worlds`);
      else
        for (const [k, v] of Object.entries(x.found)) {
          const b = isObj(v) ? st.bodies.find((y) => y.id === v.bodyId) : undefined;
          if (!RESOURCES.includes(k as never) || !isObj(v) || !b || !isInt(v.sector) || (v.sector as number) >= b.sectors.length || !isInt(v.tick, -1) || (v.tick as number) > st.tick || (v.layer !== 'surface' && v.layer !== 'underground')) e.push(`state ${x.id}: bad discovery ${k}`);
        }
    }
    if ((x.life === null) !== (x.assayed === null)) e.push(`state ${x.id}: assayed must exist exactly in species worlds`);
    if ((x.life === null) !== (x.research === null)) e.push(`state ${x.id}: research must exist exactly in species worlds`);
    if (x.research) validateResearch(x.research, `state ${x.id} research`, st.bodies, e);
    if (x.vehicles !== undefined) {
      if (x.life === null) e.push(`state ${x.id}: vehicles only in species worlds`);
      validateBook(x.vehicles, `state ${x.id} vehicles`, new Set(st.units.filter((u) => u.owner === x.id && u.kind === 'vehicle').map((u) => u.id)), e);
    }
    if (x.sky !== undefined) {
      if (!isObj(x.sky) || x.life === null) e.push(`state ${x.id}: sky must be an object, only in species worlds`);
      else
        for (const [k, v] of Object.entries(x.sky)) {
          const b = st.bodies.find((y) => String(y.id) === k);
          if (!b || b.kind === 'star' || !isObj(v) || ![0, 1, 2, 3].includes(v.level as number) || !isInt(v.progress)) e.push(`state ${x.id}: bad sky entry for body ${k}`);
          else if (['seen', 'since'].some((q) => v[q] !== undefined && (!isInt(v[q]) || (v[q] as number) > st.tick)) || (v.since !== undefined && v.level !== 2) || (v.ranged !== undefined && (v.ranged !== true || v.since === undefined)) || (v.read !== undefined && (v.read !== true || v.level !== 3))) e.push(`state ${x.id}: bad sky record of body ${k}`);
        }
    }
    if (x.voyages !== undefined) e.push(...voyageErrors(x.voyages, st, x.id).map((w) => `state ${x.id}: ${w}`));
    if (x.runs !== undefined) e.push(...runErrors(x.runs, st, x.id).map((w) => `state ${x.id}: ${w}`));
    if (x.skyPlan !== undefined) {
      const p = x.skyPlan as unknown as Record<string, unknown>;
      const ok = isObj(p) && x.sky !== undefined && Object.keys(p).length > 0 && Object.keys(p).every((k) => ['target', 'scan', 'track'].includes(k)) && [p.scan, p.track].every((v) => v === undefined || v === false);
      // A body the state does not know of cannot be aimed at.
      if (!ok || (p.target !== undefined && !st.bodies.some((b) => b.id === p.target && b.kind !== 'star' && (x.sky?.[String(b.id)]?.level ?? 0) > 0))) e.push(`state ${x.id}: bad observing plan`);
    }
    // UZAY-ARAÇ-1.1 D: buildings of others as last seen; one record a place, in order, no more than the cap.
    if (x.sites !== undefined) {
      const lists = isObj(x.sites) ? Object.entries(x.sites) : [];
      if (!lists.length || x.known === null || lists.reduce((a, [, l]) => a + (Array.isArray(l) ? l.length : 0), 0) > SITES_CAP) e.push(`state ${x.id}: sites must be a small object, only with a knowledge map`);
      for (const [k, l] of lists) {
        const n = st.bodies.find((b) => String(b.id) === k)?.sectors.length ?? 0;
        let last = -1;
        const ok = Array.isArray(l) && l.length > 0 && l.every((r) => {
          if (!isObj(r) || ![r.sector, r.slot, r.tick].every((v) => isInt(v)) || !isInt(r.width, 1)) return false;
          const at = (r.sector as number) * MACRO_SLOTS + (r.slot as number);
          const fine = (r.sector as number) < n && (r.slot as number) + (r.width as number) <= MACRO_SLOTS && at > last && (r.tick as number) <= st.tick && typeof r.family === 'string' && Object.hasOwn(FAMILY, r.family) && stateIds.has(r.owner as number) && r.owner !== x.id;
          last = at;
          return fine;
        });
        if (!ok) e.push(`state ${x.id}: bad records of buildings on body ${k}`);
      }
    }
    // F5.1-01: last-seen records (species worlds only; at most 64; tick never in the future).
    if (x.seen !== undefined) {
      if (!isObj(x.seen) || x.known === null || Object.keys(x.seen).length > 64) e.push(`state ${x.id}: seen must be a small object, only with a knowledge map`);
      else
        for (const [k, v] of Object.entries(x.seen)) {
          if (!isObj(v) || !stateIds.has(v.owner as number) || v.owner === x.id || !bodyIds.has(v.bodyId as number) || !['ground', 'aircraft', 'satellite', 'scout', 'vehicle'].includes(v.kind as string) || typeof v.angle !== 'number' || !(v.angle >= 0 && v.angle < 1) || !isInt(v.tick) || (v.tick as number) > st.tick) e.push(`state ${x.id}: bad seen record ${k}`);
        }
    }
  }
  for (const u of st.units) {
    if (!stateIds.has(u.owner)) e.push(`unit ${u.id}: unknown owner`);
    if (!bodyIds.has(u.bodyId)) e.push(`unit ${u.id}: unknown body`);
    if (!LAYERS.includes(u.layer)) e.push(`unit ${u.id}: unknown layer`);
    if (!isNum(u.angle) || u.angle < 0 || u.angle >= 1) e.push(`unit ${u.id}: angle must be in [0,1)`);
    if (!['ground', 'aircraft', 'satellite', 'scout', 'vehicle'].includes(u.kind)) e.push(`unit ${u.id}: unknown kind`);
    if (u.spaceflight !== undefined && (u.kind !== 'satellite' || u.layer !== (u.spaceflight.landed ? 'surface' : 'orbit') || !validSpaceflight(u.spaceflight) || (u.spaceflight.landed && !(u.spaceflight.landed.sector < (st.bodies.find((b) => b.id === u.bodyId)?.sectors.length ?? 0))) || (u.spaceflight.mission?.goal && !bodyIds.has(u.spaceflight.mission.goal.body)))) e.push(`unit ${u.id}: invalid physical flight`);
    if (u.craft !== undefined && (u.spaceflight?.kit === undefined || !shipOk(u.craft) || (u.craft.larder !== undefined && !larderOk(u.craft.larder)) || (u.craft.home !== undefined && !isIntV(u.craft.home)) || (u.craft.work !== undefined && (!u.spaceflight.landed || !validWork(u.craft.work))))) e.push(`unit ${u.id}: invalid craft`);
    if ((u.kind === 'vehicle') !== (u.vehicle !== undefined)) e.push(`unit ${u.id}: vehicle data exactly for vehicles`);
    else if (u.vehicle) validateVehicleUnit(u.vehicle, `unit ${u.id}`, st.states.find((x) => x.id === u.owner)?.vehicles, st.bodies.find((b) => b.id === u.bodyId)?.sectors.length ?? 0, e);
    // LOJİSTİK-1: what a vehicle weighs is what the loads aboard it weigh, to the tonne.
    if (u.vehicle) {
      const on = (st.states.find((x) => x.id === u.owner)?.life?.colonies.find((c) => c.bodyId === u.bodyId)?.loads ?? []).filter((l) => l?.unit === u.id && l.step === 'way');
      const t = on.reduce((a, l) => a + Object.values(l.stock ?? {}).reduce((x, v) => x + Number(v), 0), 0);
      if (t !== (u.vehicle.haulT ?? 0)) e.push(`unit ${u.id}: ${u.vehicle.haulT ?? 0} t aboard on record, ${t} t in its loads`);
    }
    if (typeof u.explore !== 'boolean') e.push(`unit ${u.id}: explore must be boolean`);
    if (!isInt(u.surveyEnd, -1)) e.push(`unit ${u.id}: surveyEnd must be an integer >= -1`);
    if (u.autoSurvey !== undefined && u.autoSurvey !== true) e.push(`unit ${u.id}: autoSurvey must be true or absent`);
    if (u.surveyAt !== undefined && (!Number.isSafeInteger(u.surveyAt) || u.surveyAt < 0 || (u.kind !== 'scout' && u.kind !== 'vehicle'))) e.push(`unit ${u.id}: surveyAt must be a sector index on a scout or vehicle`);
    if (u.surveyDeep !== undefined && (u.surveyDeep !== true || (u.surveyEnd < 0 && u.surveyAt === undefined))) e.push(`unit ${u.id}: surveyDeep only with an analysis`);
    if (u.west !== undefined && u.west !== true) e.push(`unit ${u.id}: west must be true or absent`);
    if (u.crew !== undefined && (!Number.isSafeInteger(u.crew) || u.crew < 1 || u.crew > 1000 || u.kind !== 'scout')) e.push(`unit ${u.id}: crew must be a positive integer on a scout team`);
  }
  for (const m of st.meteors) {
    if (![m.x, m.y, m.vx, m.vy, m.radiusM].every(isNum) || !isInt(m.massT, 1)) e.push(`meteor ${m.id}: bad numbers`);
    resOk(m.composition, `meteor ${m.id} composition`);
  }
  return e;
}

const isObjV = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isIntV = (v: unknown, min = 0) => Number.isSafeInteger(v) && (v as number) >= min;

/** Material maps (F4.0): known materials, non-negative integers, at most 1e12 t (no overflow games). */
function matOk(m: unknown, where: string, e: string[]): void {
  if (!isObjV(m)) {
    e.push(`${where}: not a material map`);
    return;
  }
  for (const [k, v] of Object.entries(m)) {
    if (!MATERIALS.includes(k as never)) e.push(`${where}: unknown material ${k}`);
    if (!isIntV(v) || (v as number) > 1e12) e.push(`${where}: ${k} must be an integer 0..1e12`);
  }
}

const qualityOk = (q: unknown): boolean => q === undefined || (isObjV(q) && Object.keys(q).length > 0 && Object.entries(q).every(([k, v]) => PRODUCTS.includes(k as never) && Array.isArray(v) && v.length === 4 && v.every((x) => isIntV(x, 1) && (x as number) <= 5000)));
/** LOJİSTİK-1: the stores and loads of a colony; the stock on record is exactly what the stores hold together. */
function validateStores(c: Record<string, unknown>, w: string, sectorOk: (v: unknown) => boolean, e: string[], nextId: number): void {
  if (!Array.isArray(c.stores)) {
    e.push(`${w}: stores must be an array`);
    return;
  }
  const sum: Record<string, number> = {};
  let last: Record<string, unknown> | null = null;
  for (const s of c.stores as Record<string, unknown>[]) {
    const sw = `${w} store ${String(s?.id)}`;
    if (!isObjV(s) || !sectorOk(s.sector) || !Number.isSafeInteger(s.id) || (s.id as number) >= nextId || ((s.id as number) <= 0 && s.id !== -((s.sector as number) + 1))) {
      e.push(`${sw}: bad store`);
      continue;
    }
    if (last && ((last.sector as number) > (s.sector as number) || (last.sector === s.sector && (last.id as number) >= (s.id as number)))) e.push(`${w}: stores must be sorted by tile and id and unique`);
    last = s;
    matOk(s.stock, `${sw} stock`, e);
    if (isObjV(s.stock)) for (const [k, v] of Object.entries(s.stock)) sum[k] = (sum[k] ?? 0) + (v as number);
    for (const k of ['want', 'call'] as const) if (s[k] !== undefined) matOk(s[k], `${sw} ${k}`, e);
    if (!qualityOk(s.quality)) e.push(`${sw}: bad quality`);
    for (const k of ['old', 'keep'] as const) if (s[k] !== undefined && s[k] !== true) e.push(`${sw}: bad mark`);
    // F6.3-CLOSE-02: opened tonnes of a dock carrier, in kg (always below one tonne).
    if (s.loose !== undefined && (!isObjV(s.loose) || Object.entries(s.loose).some(([k, v]) => (k !== 'solvent' && !MATERIALS.includes(k as never)) || !isIntV(v) || (v as number) >= 1000))) e.push(`${sw} loose: known carriers with 0..999 kg`);
  }
  const stock = isObjV(c.stock) ? (c.stock as Record<string, number>) : {};
  for (const m of MATERIALS) if ((stock[m] ?? 0) !== (sum[m] ?? 0)) e.push(`${w} stock: ${m} ${stock[m] ?? 0} t on record, ${sum[m] ?? 0} t in the stores`);
  if (c.lost !== undefined) {
    if (!isObjV(c.lost)) e.push(`${w}: bad losses`);
    else for (const [k, v] of Object.entries(c.lost)) if (!(LOSS_KINDS as readonly string[]).includes(k)) e.push(`${w}: unknown loss ${k}`);
    else matOk(v, `${w} lost ${k}`, e);
  }
  if (c.strain !== undefined && (!isIntV(c.strain, 1) || (c.strain as number) > 72)) e.push(`${w}: bad transport strain`);
  if (c.haul !== undefined && (!isObjV(c.haul) || !['semi', 'manual'].includes(c.haul.mode as string) || (c.haul.by !== undefined && c.haul.by !== 'teams' && c.haul.by !== 'vehicles') || (c.haul.first !== undefined && !(LOAD_FOR as readonly unknown[]).includes(c.haul.first)))) e.push(`${w}: bad transport policy`);
  if (c.dug !== undefined && !(Array.isArray(c.dug) && c.dug.length === 3 && c.dug.every((x) => Number.isSafeInteger(x)) && c.dug[2]! >= 0 && c.dug[2]! <= DUG_H)) e.push(`${w}: bad digging books`);
  if (c.freight !== undefined && (!isObjV(c.freight) || !Object.keys(c.freight).length || Object.keys(c.freight).length > WAYS_MAX + 256 || Object.entries(c.freight).some(([k, v]) => !freightOk(k, v)))) e.push(`${w}: bad ways`);
  if (c.invest !== undefined && c.invest !== true) e.push(`${w}: invest must be true or absent`);
  if (c.loads === undefined) return;
  if (!Array.isArray(c.loads) || !c.loads.length) {
    e.push(`${w}: bad loads`);
    return;
  }
  const seen = new Set<unknown>();
  for (const l of c.loads as Record<string, unknown>[]) {
    const lw = `${w} load ${String(l?.id)}`;
    if (!isObjV(l) || !isIntV(l.id, 1) || (l.id as number) >= nextId || seen.has(l.id) || !['ready', 'way', 'gate', 'back'].includes(l.step as string) || !sectorOk(l.a) || !sectorOk(l.b) || !Number.isSafeInteger(l.from) || !(LOAD_FOR as readonly unknown[]).includes(l.for) || !isIntV(l.prio) || (l.prio as number) > 3 || !isIntV(l.born)) {
      e.push(`${lw}: bad load`);
      continue;
    }
    seen.add(l.id);
    matOk(l.stock, `${lw} stock`, e);
    if (!qualityOk(l.quality)) e.push(`${lw}: bad quality`);
    if (isObjV(l.stock) && (l.step === 'back') !== (Object.keys(l.stock).length === 0)) e.push(`${lw}: carriers on the way back are empty, all others are not`);
    // A load with a vehicle arrives when the vehicle does: only what is fetched or aboard names one.
    if (l.unit !== undefined && (!isIntV(l.unit, 1) || (l.step !== 'ready' && l.step !== 'way') || l.teams !== undefined)) e.push(`${lw}: bad vehicle`);
    if (l.hold !== undefined && !isIntV(l.hold)) e.push(`${lw}: bad hold`);
    if (l.ride !== undefined && (l.ride !== true || l.step !== 'ready')) e.push(`${lw}: bad ride`);
    if (l.step !== 'ready' && l.unit === undefined && !isIntV(l.at)) e.push(`${lw}: no time of arrival`);
    if ((l.step === 'way' || l.step === 'back') && (!isIntV(l.leave) || (l.unit === undefined && (l.at as number) < (l.leave as number)))) e.push(`${lw}: bad times`);
    if (l.teams !== undefined && !isIntV(l.teams, 1)) e.push(`${lw}: bad teams`);
    for (const k of ['to', 'order', 'vo'] as const) if (l[k] !== undefined && !Number.isSafeInteger(l[k])) e.push(`${lw}: bad ${k}`);
  }
}

/** F4.0 colony economy: stock, targets, work orders, zones, battery charge, production carry, power order. */
function validateEconomy(c: Record<string, unknown>, w: string, b: { sectors: unknown[] } | undefined, e: string[], nextId: number): void {
  matOk(c.stock, `${w} stock`, e);
  matOk(c.targets, `${w} targets`, e);
  if (c.reserves !== undefined) matOk(c.reserves, `${w} reserves`, e);
  if (c.claimAt !== undefined && !isIntV(c.claimAt)) e.push(`${w} claimAt must be a non-negative integer`);
  if (c.scale !== undefined && (!isIntV(c.scale) || Number(c.scale) <= 1000)) e.push(`${w} scale must be an integer above 1000`);
  if (c.industryAt !== undefined && !isIntV(c.industryAt)) e.push(`${w} industryAt must be a non-negative integer`);
  const n = b?.sectors.length ?? 0;
  const sectorOk = (v: unknown) => isIntV(v) && (v as number) < n;
  const ids = new Set<number>();
  validateStores(c, w, sectorOk, e, nextId);
  if (!Array.isArray(c.orders)) e.push(`${w}: orders must be an array`);
  else
    for (const o of c.orders as Record<string, unknown>[]) {
      const ow = `${w} order ${String(o?.id)}`;
      if (!isObjV(o) || !isIntV(o.id, 1) || (o.id as number) >= nextId || ids.has(o.id as number)) {
        e.push(`${ow}: bad id`);
        continue;
      }
      ids.add(o.id as number);
      if (!['build', 'excavate', 'demolish', 'hull', 'claim', 'fit', 'role'].includes(o.kind as string)) e.push(`${ow}: bad kind`);
      if (!sectorOk(o.sector)) e.push(`${ow}: bad sector`);
      if (o.layer !== 'surface' && o.layer !== 'underground') e.push(`${ow}: bad layer`);
      if (o.building !== null && !BUILDING_TYPES.includes(o.building as never)) e.push(`${ow}: bad building`);
      const whole = o.kind === 'excavate' || o.kind === 'claim' || o.kind === 'hull' || (o.kind === 'demolish' && o.complex !== undefined && o.module === undefined);
      if (whole !== (o.building === null)) e.push(`${ow}: building must be set except for excavation, outposts, hulls and whole complexes`);
      // KOMPLEKS-1: orders of a complex name an existing one; surface buildings but pylons always do.
      const cx = o.complex === undefined ? undefined : ((b?.sectors[o.sector as number] as { macro?: MacroComplex[] } | undefined)?.macro ?? []).find((x) => x.id === o.complex);
      if (o.complex !== undefined && (!cx || o.layer !== 'surface')) e.push(`${ow}: unknown complex`);
      if (o.complex === undefined && (o.kind === 'hull' || (o.layer === 'surface' && o.building !== null && o.building !== 'pylon'))) e.push(`${ow}: surface work needs a complex`);
      if (cx && o.kind === 'hull' && !cx.want) e.push(`${ow}: hull without a reserved footprint`);
      if (o.module !== undefined && (!isIntV(o.module, 1) || !cx)) e.push(`${ow}: bad module`);
      if (cx && o.building !== null && !isIntV(o.units, 1)) e.push(`${ow}: units must be positive`);
      if ((o.kind === 'fit') !== (o.fit !== undefined) || (o.fit !== undefined && !(FIT.get(o.fit as FitId)?.types as string[] | undefined)?.includes(o.building as string)) || !fitsOk(o.fits) || (o.fits !== undefined && o.kind !== 'build')) e.push(`${ow}: bad equipment`);
      if ((o.kind === 'fit' && o.layer === 'surface' && o.module === undefined) || (o.kind === 'role' && (o.module === undefined || !LAB_TYPES.includes(o.building as never)))) e.push(`${ow}: names no module`);
      if (o.tier !== undefined && o.tier !== 's' && o.tier !== 'l') e.push(`${ow}: bad tier`);
      if (o.after !== undefined && !(c.orders as Record<string, unknown>[]).some((x) => x.id === o.after && x.kind === 'hull' && x.complex === o.complex)) e.push(`${ow}: waits for a missing hull`);
      if ('slot' in o || 'foot' in o || 'site' in o) e.push(`${ow}: slot fields belong to saves before version 12`);
      if (!isIntV(o.work, 1) || !isIntV(o.done) || (o.done as number) > (o.work as number)) e.push(`${ow}: bad progress`);
      matOk(o.cost, `${ow} cost`, e);
      matOk(o.held, `${ow} held`, e);
      if (isObjV(o.cost) && isObjV(o.held)) for (const [k, v] of Object.entries(o.held)) if ((v as number) > ((o.cost[k] as number) ?? 0)) e.push(`${ow}: holds more ${k} than it costs`);
      if (typeof o.paused !== 'boolean') e.push(`${ow}: paused must be boolean`);
      if (o.arrive !== undefined && !isIntV(o.arrive)) e.push(`${ow}: arrive must be a non-negative integer`);
      if (o.group !== undefined && !isIntV(o.group)) e.push(`${ow}: group must be a non-negative integer`);
      if (o.gridFor !== undefined && !isIntV(o.gridFor)) e.push(`${ow}: gridFor must be a non-negative integer`);
      if (o.depot !== undefined && !(isIntV(o.depot) && (o.depot as number) < n)) e.push(`${ow}: bad depot sector`);
      if (o.crew !== undefined && !isIntV(o.crew, 1)) e.push(`${ow}: crew must be a positive integer`);
      if (o.q !== undefined && !qOk(o.q)) e.push(`${w}: vehicle order ${String(o.id)}: bad material quality`);
    if (o.wait !== undefined && o.wait !== 'cap' && o.wait !== 'depot' && o.wait !== 'hull' && o.wait !== 'mats') e.push(`${ow}: bad wait reason`);
      if (o.zone !== null && !isIntV(o.zone, 1)) e.push(`${ow}: bad zone`);
    }
  if (!Array.isArray(c.zones)) e.push(`${w}: zones must be an array`);
  else
    for (const z of c.zones as Record<string, unknown>[]) {
      const zw = `${w} zone ${String(z?.id)}`;
      if (!isObjV(z) || !isIntV(z.id, 1) || (z.id as number) >= nextId || ids.has(z.id as number)) {
        e.push(`${zw}: bad id`);
        continue;
      }
      ids.add(z.id as number);
      if (typeof z.name !== 'string' || z.name.length < 1 || z.name.length > 24) e.push(`${zw}: bad name`);
      if (!sectorOk(z.from) || !sectorOk(z.to)) e.push(`${zw}: bad range`);
      if (z.layer !== 'surface' && z.layer !== 'underground') e.push(`${zw}: bad layer`);
      if (!ZONE_KINDS.includes(z.kind as never) || !ZONE_AUTO.includes(z.auto as never)) e.push(`${zw}: bad kind/automation`);
      if (!isIntV(z.budget) || !isIntV(z.spent)) e.push(`${zw}: bad budget`);
      if (!isObjV(z.plan) || Object.entries(z.plan).some(([k, v]) => !BUILDING_TYPES.includes(k as never) || !isIntV(v))) e.push(`${zw}: bad plan`);
    }
  if (!isObjV(c.charge) || Object.entries(c.charge).some(([k, v]) => !/^u?\d+$/.test(k) || Number(k.replace('u', '')) >= n || !isIntV(v))) e.push(`${w}: bad battery charge`);
  if (!isObjV(c.craft) || Object.entries(c.craft).some(([k, v]) => !craftOk(k, v))) e.push(`${w}: bad production carry`);
  if (c.rest !== undefined && (!isObjV(c.rest) || !Object.keys(c.rest).length || Object.entries(c.rest).some(([k, v]) => !restOk(k, v) || Number(k.split(':')[1]) >= n))) e.push(`${w}: bad idle hours`);
  if (c.mode !== undefined && c.mode !== 'semi' && c.mode !== 'manual') e.push(`${w}: bad mode`);
  if (c.wish !== undefined && !(PREFER as readonly unknown[]).includes(c.wish)) e.push(`${w}: bad wish`);
  if (c.need !== undefined) matOk(c.need, `${w} need`, e);
  if (c.ways !== undefined && (!isObjV(c.ways) || !Object.keys(c.ways).length || Object.entries(c.ways).some(([k, v]) => !Array.isArray(v) || v.length !== 2 || PROCESS.get(v[0] as string)?.out !== k || !isIntV(v[1])))) e.push(`${w}: bad process memory`);
  if (c.finals !== undefined) {
    const fs = c.finals as Record<string, unknown>[];
    if (!Array.isArray(fs) || !fs.length || fs.length > FINALS_MAX) e.push(`${w}: bad final orders`);
    else for (const o of fs) {
      const add = isObjV(o) && { op: 'add', bodyId: 1, count: o.count, prio: o.prio, ...(o.bp !== undefined ? { bp: o.bp } : {}), ...(o.cls !== undefined ? { cls: o.cls } : {}), ...(o.role !== undefined ? { role: o.role } : {}), ...(o.tpl !== undefined ? { tpl: o.tpl } : {}), ...(o.material !== undefined ? { material: o.material } : {}) };
      if (!add || !isIntV(o.id, 1) || (o.id as number) >= nextId || !prioOk(o.prio) || finalShape(add) || o.kind !== (o.material !== undefined ? 'stock' : 'vehicle') || !isIntV(o.made) || (o.made as number) > (o.count as number) || !isIntV(o.tick)) e.push(`${w}: bad final order ${String(o?.id)}`);
    }
  }
  if (c.prefer !== undefined && (!isObjV(c.prefer) || !Object.keys(c.prefer).length || Object.entries(c.prefer).some(([k, v]) => !preferOk(k as never, v)))) e.push(`${w}: bad recipe preference`);
  if (c.kits !== undefined && (!isObjV(c.kits) || Object.entries(c.kits).some(([k, v]) => !KITS.some((x) => x.m === k) || !isIntV(v) || (v as number) > 1000))) e.push(`${w}: bad material kits`);
  const po = c.powerOrder;
  if (!Array.isArray(po) || po.length !== POWER_USES.length || !POWER_USES.every((u) => po.includes(u))) e.push(`${w}: bad power order`);
  if (c.powerAlert !== undefined && c.powerAlert !== true) e.push(`${w}: bad power alert`);
  if (c.powerAlertOff !== undefined && (!Number.isSafeInteger(c.powerAlertOff) || (c.powerAlertOff as number) < 0)) e.push(`${w}: bad power alert time`);
  if (c.tailings !== undefined && !TAILINGS.includes(c.tailings as never)) e.push(`${w}: bad way with tailings`);
  if (c.gross !== undefined) {
    const g = c.gross as Record<string, unknown>;
    if (!isObjV(g) || !['mined', 'made'].every((k) => isIntV(g[k])) || !['firstMined', 'firstMade'].every((k) => Number.isSafeInteger(g[k]) && (g[k] as number) >= -1) || (g.refined !== undefined && !isIntV(g.refined)) || (g.rework !== undefined && !isIntV(g.rework)) || (g.env !== undefined && (!isObjV(g.env) || Object.entries(g.env).some(([k, v]) => !ENV_IDS.includes(k as never) || !isIntV(v)))) || (g.firstRefined !== undefined && !(Number.isSafeInteger(g.firstRefined) && (g.firstRefined as number) >= 0))) e.push(`${w}: bad gross ledger`);
  }
  if (c.fuelReserve !== undefined && (!isIntV(c.fuelReserve) || (c.fuelReserve as number) > 1_000_000_000)) e.push(`${w}: bad fuel reserve`);
}

/** Schema-6 life ledger (F3.0-01/08): colonies with local stocks, labour policy and harvest modes. */
function validateLife(life: unknown, where: string, body: (id: number) => { sectors: unknown[] } | undefined, e: string[], nextId: number): void {
  if (!isObjV(life) || !Array.isArray(life.colonies) || (life.crisis !== 'prevent' && life.crisis !== 'allow')) {
    e.push(`${where}: bad life ledger`);
    return;
  }
  if (life.templates !== undefined) {
    if (!Array.isArray(life.templates) || life.templates.length > 16) e.push(`${where}: bad zone templates`);
    else
      for (const x of life.templates as unknown[]) {
        if (!isObjV(x) || !isIntV(x.id) || (x.id as number) >= nextId || typeof x.name !== 'string' || x.name.length < 1 || x.name.length > 24) e.push(`${where}: bad zone template`);
        else if (!isIntV(x.span) || (x.span as number) < 1 || (x.layer !== 'surface' && x.layer !== 'underground') || !ZONE_KINDS.includes(x.kind as never) || !ZONE_AUTO.includes(x.auto as never) || !isIntV(x.budget)) e.push(`${where}: bad zone template ${String(x.id)}`);
        else if (!isObjV(x.plan) || Object.entries(x.plan).some(([k, v]) => !BUILDING_TYPES.includes(k as never) || !isIntV(v))) e.push(`${where}: bad zone template plan`);
      }
  }
  let prev = -1;
  for (const c of life.colonies as unknown[]) {
    if (!isObjV(c) || !isIntV(c.bodyId, 1)) {
      e.push(`${where}: bad colony`);
      return;
    }
    const w = `${where} colony ${String(c.bodyId)}`;
    const b = body(c.bodyId as number);
    if (!b) e.push(`${w}: unknown body`);
    if ((c.bodyId as number) <= prev) e.push(`${w}: colonies must be sorted by body and unique`);
    prev = c.bodyId as number;
    for (const k of ['food', 'liquid', 'carry', 'hunger'] as const) if (!Number.isSafeInteger(c[k]) || (k !== 'carry' && (c[k] as number) < 0)) e.push(`${w}: ${k} must be an integer${k === 'carry' ? '' : ' >= 0'}`);
    for (const k of ['health', 'welfare'] as const) if (!isIntV(c[k]) || (c[k] as number) > 1000) e.push(`${w}: ${k} must be 0..1000`);
    for (const k of ['crisisTick', 'warnTick'] as const) if (!isIntV(c[k], -1)) e.push(`${w}: ${k} must be an integer >= -1`);
    const jobs = c.jobs;
    if (!isObjV(jobs) || Object.keys(jobs).length !== JOBS.length || !JOBS.every((j) => isIntV(jobs[j]))) e.push(`${w}: bad jobs`);
    const l = c.labor;
    if (!isObjV(l) || !LABOR_MODES.includes(l.mode as never) || !Array.isArray(l.priority) || l.priority.length !== JOBS.length || !JOBS.every((j) => (l.priority as unknown[]).includes(j))) e.push(`${w}: bad labour policy`);
    else {
      const sh = l.shares;
      if (!isObjV(sh) || !JOBS.every((j) => isIntV(sh[j]) && (sh[j] as number) <= 1000) || JOBS.reduce((a, j) => a + (sh[j] as number), 0) > 1000) e.push(`${w}: bad labour shares`);
      const bo = l.boost;
      if (bo !== undefined && (!isObjV(bo) || !JOBS.includes(bo.job as never) || !isIntV(bo.until))) e.push(`${w}: bad labour boost`);
      const lv = l.levels;
      if (lv !== undefined && (!isObjV(lv) || Object.entries(lv).some(([k, v]) => !JOBS.includes(k as never) || (v !== 'high' && v !== 'low')))) e.push(`${w}: bad labour levels`);
    }
    if (c.liquidKg !== undefined && !(isIntV(c.liquidKg, 1) && (c.liquidKg as number) < 1000)) e.push(`${w}: bad kilograms of liquid`);
    if (c.sip !== undefined && !(Array.isArray(c.sip) && c.sip.length === 2 && c.sip.every((x) => isIntV(x) && (x as number) < 24_000))) e.push(`${w}: bad ration rest`);
    validateEconomy(c, w, b, e, nextId);
    if (c.vehicleOrders !== undefined) validateVehicleOrders(c.vehicleOrders, w, b?.sectors.length ?? 0, e);
    if (!yardLooksOk(c.yard)) e.push(`${w}: bad craft in the yard`);
    if (c.yard !== undefined) e.push(...yardErrors(c.yard, b?.sectors.length ?? 0, nextId).map((x) => `${w}: ${x}`));
    if (c.training !== undefined) {
      const tr = c.training as unknown;
      if (!Array.isArray(tr) || !tr.length || tr.length > 4) e.push(`${w}: bad training list`);
      else for (const t of tr as Record<string, unknown>[]) if (!isObjV(t) || !(['id', 'people', 'sector', 'done', 'food', 'liquid'] as const).every((k) => isIntV(t[k])) || (t.sector as number) >= (b?.sectors.length ?? 0) || (t.people as number) < 1) e.push(`${w}: bad training entry`);
    }
    if (!isObjV(c.harvest)) e.push(`${w}: harvest must be an object`);
    else
      for (const [k, v] of Object.entries(c.harvest)) {
        if (!/^\d+$/.test(k) || (b && Number(k) >= b.sectors.length)) e.push(`${w}: bad harvest sector ${k}`);
        if (!HARVEST_MODES.includes(v as never) || v === 'sustainable') e.push(`${w}: bad harvest mode ${String(v)}`);
      }
  }
}

/** F5.0-04 research state: known ids, sorted unique lists, non-negative integer points, consistent projects. */
function validateResearch(r: unknown, w: string, bodies: readonly { id: number; sectors: unknown[] }[], e: string[]): void {
  if (!isObjV(r)) {
    e.push(`${w}: must be an object`);
    return;
  }
  const pts = (p: unknown, name: string) => {
    if (!isObjV(p) || Object.keys(p).length !== SCIENCE_POOLS.length || !SCIENCE_POOLS.every((k) => isIntV(p[k]))) e.push(`${w}: bad ${name} points`);
  };
  pts(r.pool, 'pool');
  pts(r.produced, 'produced');
  if (r.used !== undefined) pts(r.used, 'used');
  if (r.prio !== undefined && !FOCI.includes(r.prio as never)) e.push(`${w}: bad branch priority`);
  for (const k of ['cap', 'team', 'slots'] as const) if (r[k] !== undefined && !isIntV(r[k])) e.push(`${w}: bad ${k}`);
  if (r.gear !== undefined && !(Array.isArray(r.gear) && r.gear.length > 0 && r.gear.every((g, i) => ['survey', 'landSight', 'seaSight'].indexOf(g as string) > (i ? ['survey', 'landSight', 'seaSight'].indexOf((r.gear as string[])[i - 1]!) : -1)))) e.push(`${w}: bad gear`);
  const ids = (v: unknown, name: string): string[] => {
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && TECH.has(x))) {
      e.push(`${w}: ${name} must list known technology ids`);
      return [];
    }
    return v as string[];
  };
  const done = ids(r.done, 'done');
  if (!done.every((x, i) => i === 0 || x > done[i - 1]!)) e.push(`${w}: done must be sorted and unique`);
  const granted = ids(r.granted, 'granted');
  if (!granted.every((x, i) => (i === 0 || x > granted[i - 1]!) && done.includes(x))) e.push(`${w}: granted must be a sorted unique subset of done`);
  const queue = ids(r.queue, 'queue');
  if (!FOCI.includes(r.focus as never)) e.push(`${w}: bad focus`);
  if (!Array.isArray(r.projects) || r.projects.length > TEAMS_MAX) e.push(`${w}: projects must be an array of at most ${TEAMS_MAX}`);
  else
    for (const p of r.projects as unknown[]) {
      if (!isObjV(p) || typeof p.tech !== 'string' || !TECH.has(p.tech) || typeof p.paused !== 'boolean' || (p.lock !== undefined && p.lock !== true) || (p.cost !== undefined && !(isObjV(p.cost) && Object.entries(p.cost).every(([k, v]) => SCIENCE_POOLS.includes(k as never) && isIntV(v))))) {
        e.push(`${w}: bad project`);
        continue;
      }
      pts(p.paid, `project ${p.tech} paid`);
      const t = TECH.get(p.tech)!;
      if (done.includes(t.id) || t.future) e.push(`${w}: project ${t.id} is done or not researchable`);
      if (isObjV(p.paid) && SCIENCE_POOLS.some((k) => (p.paid as Record<string, number>)[k]! > ((p.cost as Partial<Record<string, number>> | undefined ?? t.cost)[k] ?? 0))) e.push(`${w}: project ${t.id} paid more than its cost`);
    }
  const active = Array.isArray(r.projects) ? (r.projects as { tech?: unknown }[]).map((p) => p.tech) : [];
  if (new Set([...done, ...queue, ...active]).size !== done.length + queue.length + active.length) e.push(`${w}: a technology is listed twice`);
  if (queue.length > RESEARCH_QUEUE_MAX) e.push(`${w}: queue too long`);
  if (!Array.isArray(r.claimed) || !r.claimed.every((k, i) => typeof k === 'string' && /^\d+:\d+$/.test(k) && bodies.some((b) => String(b.id) === k.split(':')[0] && Number(k.split(':')[1]) < b.sectors.length) && (i === 0 || k > (r.claimed as string[])[i - 1]!))) e.push(`${w}: bad claimed list`);
}

// ---------------------------------------------------------------- F6.0 vehicles

const partsOk = (p: unknown, style?: unknown): boolean =>
  isObjV(p) && Object.entries(p).every(([k, v]) => (VEHICLE_SLOTS as readonly string[]).includes(k) && typeof v === 'string' && PART.get(v)?.slot === k && (style === undefined || PART.get(v)!.style === style));
/** ARAÇ-TASARIM-1: quality of the materials of a vehicle or an order. */
const qOk = (q: unknown): boolean => Array.isArray(q) && q.length === 4 && q.every((v) => isIntV(v, 1) && (v as number) <= 5000);
const artOk = (a: unknown): boolean => isObjV(a) && ARCH_STYLES.includes(a.style as never) && BIOCHEMS.includes(a.base as never) && (a.craft === undefined || a.craft === 'organic') && (a.mark === undefined || (isIntV(a.mark) && (a.mark as number) <= MARK_MAX));
/** Classes, places and people of a design or a look (absent on those from older saves). */
const dressOk = (x: Record<string, unknown>): boolean => !extrasShape(x.style as VehicleStyle, x.mats, x.place) && !fitShape(x.style as VehicleStyle, x.pieces, x.forms) && (x.art === undefined || artOk(x.art)) && Object.keys((x.mats as object) ?? {}).every((k) => (x.parts as Record<string, unknown>)[k] !== undefined);
const lookOk = (l: unknown): boolean => isObjV(l) && dressOk(l) && (l.q === undefined || qOk(l.q)) && (l.fig === undefined || l.fig === FIGURES) && (l.cls === 'space' || VEHICLE_CLASSES.includes(l.cls as never)) && VEHICLE_STYLES.includes(l.style as never) && partsOk(l.parts, l.style) && isIntV(l.seed);
/** Every craft standing or being made in a yard. */
function yardLooksOk(y: unknown): boolean {
  if (!isObjV(y) || !Array.isArray(y.orders) || !Array.isArray(y.ready)) return true;
  const all = [...(y.orders as unknown[]), ...(y.orders as unknown[]).map((o) => (isObjV(o) ? o.refit : undefined)), ...(y.ready as unknown[])];
  return all.every((x) => !isObjV(x) || x.craft === undefined || (isObjV(x.craft) && shipOk({ cargo: {}, ...x.craft })));
}
/** UZAY-ARAÇ-1: a craft of the design book: which one it is and how it looks. */
const shipOk = (c: unknown): boolean => isObjV(c) && typeof c.name === 'string' && c.name.length > 0 && c.name.length <= 40 && isIntV(c.bp, 1) && isIntV(c.rev, 1) && lookOk(c.look) && (c.look as { cls: string }).cls === 'space'
  && isObjV(c.cargo) && Object.values(c.cargo).every((t) => isIntV(t, 1) && (t as number) <= 1e5);
function taskOk(t: unknown, n: number): boolean {
  if (!isObjV(t)) return false;
  const sec = (v: unknown) => isIntV(v) && (v as number) < n;
  switch (t.kind) {
    case 'idle':
    case 'return':
    case 'haul':
      return true;
    case 'move':
      return sec(t.sector);
    case 'patrol':
      return sec(t.a) && sec(t.b) && (t.leg === 0 || t.leg === 1);
    case 'explore':
      return typeof t.survey === 'boolean';
    case 'refuel':
      return sec(t.dock);
    case 'supply':
      return isIntV(t.to);
    default:
      return false;
  }
}
/** Vehicle book: every revision is kept (unique id+rev, contiguous from 1); groups hold existing vehicles of one class. */
function validateBook(b: unknown, w: string, vehicles: ReadonlySet<number>, e: string[]): void {
  if (!isObjV(b) || !VEHICLE_STYLES.includes(b.style as never) || !Array.isArray(b.blueprints) || !Array.isArray(b.groups) || !isIntV(b.nextId, 1)) {
    e.push(`${w}: bad vehicle book`);
    return;
  }
  const nextId = b.nextId as number;
  const revs = new Map<number, number>();
  for (const x of b.blueprints as unknown[]) {
    if (!isObjV(x) || !isIntV(x.id, 1) || (x.id as number) >= nextId || !isIntV(x.rev, 1) || typeof x.name !== 'string' || x.name.length < 1 || x.name.length > 40) {
      e.push(`${w}: bad blueprint`);
      continue;
    }
    const bw = `${w} blueprint ${String(x.id)} r${String(x.rev)}`;
    if ((revs.get(x.id as number) ?? 0) + 1 !== x.rev) e.push(`${bw}: revisions must be unique and in order`);
    revs.set(x.id as number, x.rev as number);
    if ((x.cls !== 'space' && !VEHICLE_CLASSES.includes(x.cls as never)) || (x.role !== 'scout' && x.role !== 'transport') || x.style !== b.style || x.catalog !== 1 || x.schema !== DESIGN_SCHEMA || (x.tpl !== undefined && !templateOk(x.tpl)) || !isIntV(x.seed) || !isIntV(x.tick)) e.push(`${bw}: bad fields`);
    if (!partsOk(x.parts, x.style)) e.push(`${bw}: unknown or misplaced parts`);
    else if (!dressOk(x)) e.push(`${bw}: bad material classes, places or people`);
  }
  const seen = new Set<number>();
  for (const g of b.groups as unknown[]) {
    if (!isObjV(g) || !isIntV(g.id, 1) || (g.id as number) >= nextId || typeof g.name !== 'string' || g.name.length < 1 || g.name.length > 40 || !VEHICLE_CLASSES.includes(g.cls as never) || !Array.isArray(g.members) || !g.members.length) {
      e.push(`${w}: bad vehicle group`);
      continue;
    }
    for (const [i, m] of (g.members as unknown[]).entries()) {
      if (!isIntV(m) || !vehicles.has(m as number) || seen.has(m as number) || (i > 0 && (m as number) <= ((g.members as number[])[i - 1] as number))) e.push(`${w}: group ${String(g.id)} member ${String(m)} unknown, repeated or unsorted`);
      seen.add(m as number);
    }
  }
}
function validateVehicleUnit(v: unknown, w: string, book: { blueprints: { id: number; rev: number; cls: string }[] } | undefined, n: number, e: string[]): void {
  if (!isObjV(v) || !isIntV(v.bp, 1) || !isIntV(v.rev, 1) || !lookOk(v.look) || !isIntV(v.km)) {
    e.push(`${w}: bad vehicle data`);
    return;
  }
  for (const k of ['fuel', 'power', 'life'] as const) if (!isIntV(v[k])) e.push(`${w}: vehicle ${k} must be an integer >= 0`);
  if (!isIntV(v.condition) || (v.condition as number) > 1000) e.push(`${w}: vehicle condition must be 0..1000`);
  if (!taskOk(v.task, n) || (v.resume !== undefined && !taskOk(v.resume, n))) e.push(`${w}: bad vehicle task`);
  if (v.retrofit !== undefined && v.retrofit !== true) e.push(`${w}: retrofit must be true or absent`);
  if (v.warn !== undefined && (typeof v.warn !== 'string' || v.warn.length > 120)) e.push(`${w}: bad warning`);
  if (v.why !== undefined && (typeof v.why !== 'string' || v.why.length > 160)) e.push(`${w}: bad idle reason`);
  if (v.log !== undefined && (!isObjV(v.log) || !(['mapped', 'assayed', 'trips', 'stuckH'] as const).every((k) => isIntV((v.log as Record<string, unknown>)[k])))) e.push(`${w}: bad vehicle log`);
  if (v.rest !== undefined && (!Array.isArray(v.rest) || v.rest.length !== 3 || !v.rest.every((x) => isIntV(x) && x < 1_000_000))) e.push(`${w}: bad distance remainders`);
  if (v.rescue !== undefined && (!isObjV(v.rescue) || !isIntV(v.rescue.at) || !isIntV(v.rescue.fuel))) e.push(`${w}: bad rescue`);
  if (v.haulT !== undefined && !isIntV(v.haulT, 1)) e.push(`${w}: bad load`);
  if (v.haulAt !== undefined && !isIntV(v.haulAt)) e.push(`${w}: bad pause`);
  if (v.legs !== undefined && !legsOk(v.legs, n)) e.push(`${w}: bad stops`);
  if (v.lock !== undefined && v.lock !== true) e.push(`${w}: lock must be true or absent`);
  if (v.run !== undefined && (!isObjV(v.run) || !isIntV(v.run.a) || !isIntV(v.run.b) || v.run.a === v.run.b || (v.run.a as number) >= n || (v.run.b as number) >= n || (v.run.m !== undefined && !MATERIALS.includes(v.run.m as never)))) e.push(`${w}: bad route`);
  if (isObjV(v.log) && v.log.hauled !== undefined && !isIntV(v.log.hauled)) e.push(`${w}: bad vehicle log`);
  if (v.cargo !== undefined && (!isObjV(v.cargo) || !isIntV(v.cargo.n, 1) || !['fuel', 'solvent', 'battery', 'biomass'].includes(v.cargo.kind as string) || (v.cargo.n as number) > 1000 * statsOf(v.look as VehicleLook).holdT)) e.push(`${w}: bad cargo`);
  const bp = book?.blueprints.find((x) => x.id === v.bp && x.rev === v.rev);
  if (!bp) e.push(`${w}: blueprint ${String(v.bp)} r${String(v.rev)} missing from the owner's book`);
  else if (bp.cls !== (v.look as Record<string, unknown>).cls) e.push(`${w}: class differs from its blueprint`);
}
function validateVehicleOrders(list: unknown, w: string, n: number, e: string[]): void {
  if (!Array.isArray(list) || list.length > 64) {
    e.push(`${w}: bad vehicle orders`);
    return;
  }
  for (const o of list as unknown[]) {
    if (!isObjV(o) || !isIntV(o.id, 1) || (o.kind !== 'build' && o.kind !== 'retrofit') || !isIntV(o.bp, 1) || !isIntV(o.rev, 1) || !isIntV(o.sector) || (o.sector as number) >= n || !isIntV(o.work, 1) || !isIntV(o.done) || (o.done as number) > (o.work as number)) {
      e.push(`${w}: bad vehicle order`);
      continue;
    }
    matOk(o.cost, `${w} vehicle order ${String(o.id)} cost`, e);
    if ((o.kind === 'retrofit') !== isIntV(o.unitId, 1)) e.push(`${w}: vehicle order ${String(o.id)}: unitId exactly for retrofits`);
    if ((o.final !== undefined && !isIntV(o.final, 1)) || (o.arrive !== undefined && !isIntV(o.arrive))) e.push(`${w}: vehicle order ${String(o.id)}: bad final order or arrival`);
    if (o.q !== undefined && !qOk(o.q)) e.push(`${w}: vehicle order ${String(o.id)}: bad material quality`);
    if (o.lack !== undefined) matOk(o.lack, `${w} vehicle order ${String(o.id)} lack`, e);
    if (o.fig !== undefined && o.fig !== FIGURES) e.push(`${w}: vehicle order ${String(o.id)}: unknown rules`);
    if (o.wait !== undefined && (typeof o.wait !== 'string' || o.wait.length > 120)) e.push(`${w}: vehicle order ${String(o.id)}: bad wait`);
  }
}
