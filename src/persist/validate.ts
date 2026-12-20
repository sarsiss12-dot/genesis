/** Structural validation of a loaded GameState (untrusted save data). */
import { RESOURCES, BUILDING_TYPES, LAYERS, type GameState } from '../sim/types';
import { validateConfig } from '../sim/worldgen';
import { MAX_UNDERGROUND_SLOTS, UNDERGROUND_BUILDINGS } from '../sim/constants';
import { BIOCHEMS, SOLVENTS, validateSpecies } from '../sim/species';

export function validateState(s: unknown): string[] {
  const e: string[] = [];
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const isInt = (v: unknown, min = 0) => Number.isSafeInteger(v) && (v as number) >= min;
  const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (!isObj(s)) return ['state is not an object'];
  const st = s as unknown as GameState;
  if (st.schema !== 5) e.push(`unsupported state schema ${String(st.schema)}`);
  if (!isObj(st.config)) e.push('config missing');
  else e.push(...validateConfig(st.config).map((x) => `config: ${x}`));
  if (!isInt(st.tick)) e.push('tick must be a non-negative integer');
  if (!isInt(st.nextId, 1)) e.push('nextId must be a positive integer');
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
  });
  for (const x of st.states) if (!isInt(x.speciesIndex) || x.speciesIndex >= st.species.length) e.push(`state ${x.id}: speciesIndex out of range`);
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
    if (b.orbit && b.orbit.parentId !== null && !(b.orbit.parentId < b.id && bodyIds.has(b.orbit.parentId))) e.push(`body ${b.id}: parent must precede child`);
    if (!Array.isArray(b.sectors) || !Array.isArray(b.craters)) {
      e.push(`body ${b.id}: sectors/craters missing`);
      continue;
    }
    b.sectors.forEach((sec, i) => {
      const w = `body ${b.id} sector ${i}`;
      if (sec.index !== i) e.push(`${w}: index mismatch`);
      if (!isInt(sec.population)) e.push(`${w}: population must be a non-negative integer`);
      if (!isInt(sec.damage) || sec.damage > 1000) e.push(`${w}: damage out of range`);
      if (sec.owner !== null && !stateIds.has(sec.owner)) e.push(`${w}: unknown owner ${sec.owner}`);
      if (!Number.isSafeInteger(sec.elevationM)) e.push(`${w}: elevation must be an integer`);
      for (const [k, v] of Object.entries(sec.buildings ?? {})) if (!BUILDING_TYPES.includes(k as never) || !isInt(v)) e.push(`${w}: bad building entry ${k}`);
      resOk(sec.surface, `${w} surface`);
      resOk(sec.underground, `${w} underground`);
      if (!isInt(sec.flora) || sec.flora > 1000) e.push(`${w}: flora must be 0..1000`);
      if (!isInt(sec.undergroundDepthM)) e.push(`${w}: undergroundDepthM must be a non-negative integer`);
      if (!isInt(sec.excavatedSlots) || sec.excavatedSlots > MAX_UNDERGROUND_SLOTS) e.push(`${w}: excavatedSlots out of range`);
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
    resOk(x.stock, `state ${x.id} stock`);
    if (x.life !== null && (!isObj(x.life) || !isInt(x.life.food) || !isInt(x.life.liquid) || !isInt(x.life.health) || x.life.health > 1000)) e.push(`state ${x.id}: bad life stocks`);
    if (x.known !== null) {
      if (!isObj(x.known)) e.push(`state ${x.id}: known must be an object or null`);
      else
        for (const [k, list] of Object.entries(x.known)) {
          const b = st.bodies.find((y) => String(y.id) === k);
          if (!b || !Array.isArray(list) || !list.every((v, i) => isInt(v) && v < b.sectors.length && (i === 0 || v > list[i - 1]!))) e.push(`state ${x.id}: bad knowledge for body ${k}`);
        }
    }
  }
  for (const u of st.units) {
    if (!stateIds.has(u.owner)) e.push(`unit ${u.id}: unknown owner`);
    if (!bodyIds.has(u.bodyId)) e.push(`unit ${u.id}: unknown body`);
    if (!LAYERS.includes(u.layer)) e.push(`unit ${u.id}: unknown layer`);
    if (!isNum(u.angle) || u.angle < 0 || u.angle >= 1) e.push(`unit ${u.id}: angle must be in [0,1)`);
    if (!['ground', 'aircraft', 'satellite', 'scout'].includes(u.kind)) e.push(`unit ${u.id}: unknown kind`);
    if (typeof u.explore !== 'boolean') e.push(`unit ${u.id}: explore must be boolean`);
  }
  for (const m of st.meteors) {
    if (![m.x, m.y, m.vx, m.vy, m.radiusM].every(isNum) || !isInt(m.massT, 1)) e.push(`meteor ${m.id}: bad numbers`);
    resOk(m.composition, `meteor ${m.id} composition`);
  }
  return e;
}
