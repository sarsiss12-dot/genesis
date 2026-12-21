/**
 * Command validation and application (F0-03). Commands are untrusted input
 * (they may arrive over a network), so every field is checked. A rejected
 * command never mutates state.
 */
import { blockedReason, blockedText, buildCost, canBuildIn, designOf, excavateCost } from './speciesRules';
import { EXCAVATE_MAX_DAMAGE, maxUndergroundSlots, UNDERGROUND_BUILDINGS } from './constants';
import { isOcean, sectorOf } from './coords';
import { wrapTurns } from './dmath';
import { findBody } from './orbit';
import { nearestUnknown, retargetExplorer } from './explore';
import { BUILDING_TYPES, HARVEST_MODES, JOBS, LABOR_MODES, RESOURCES, type BuildingType, type Controller, type GameState, type HarvestMode, type Id, type Job, type JobMap, type LaborMode, type Resource, type ResourceMap } from './types';
import { colonyFlows, colonyOf } from './life';
import { floraCap } from './biosphere';

export type Issuer = Id | 'host';

export type Command =
  | { type: 'moveUnit'; unitId: Id; targetAngle: number }
  | { type: 'explore'; unitId: Id }
  | { type: 'build'; bodyId: Id; sector: number; building: BuildingType; layer?: 'surface' | 'underground' }
  | { type: 'excavate'; bodyId: Id; sector: number }
  | { type: 'extract'; bodyId: Id; sector: number; resource: Resource; amount: number }
  | { type: 'spawnMeteor'; x: number; y: number; vx: number; vy: number; massT: number; radiusM: number; composition: ResourceMap }
  /** F3.0-02: labour mode of the issuer's colony on a body ('priority' needs every job once; 'manual' shares in permille, sum <= 1000). */
  | { type: 'setLabor'; bodyId: Id; mode: LaborMode; priority?: Job[]; shares?: JobMap }
  /** F3.0-04: wild-harvest policy of one of the issuer's sectors. */
  | { type: 'setHarvest'; bodyId: Id; sector: number; mode: HarvestMode }
  /** F3.0-03: predator food-crisis policy of the issuer. */
  | { type: 'setCrisisPolicy'; policy: 'prevent' | 'allow' }
  /** F4.0-01 (KI-0026): host only. Hands a state to a human client or to the AI. */
  | { type: 'setController'; stateId: Id; controller: Controller };

export interface Envelope {
  issuer: Issuer;
  cmd: Command;
}

export type Validation = { ok: true } | { ok: false; reason: string };

const ok: Validation = { ok: true };
const fail = (reason: string): Validation => ({ ok: false, reason });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isSafeInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);

/** Structural validation of an untrusted envelope (no state access). */
export function validateShape(env: unknown): Validation {
  if (!isObj(env)) return fail('envelope must be an object');
  const issuer = env.issuer;
  if (issuer !== 'host' && !isSafeInt(issuer)) return fail('issuer must be a state id or "host"');
  const c = env.cmd;
  if (!isObj(c)) return fail('cmd must be an object');
  switch (c.type) {
    case 'moveUnit':
      if (!isSafeInt(c.unitId)) return fail('moveUnit.unitId must be an integer');
      if (!isFiniteNum(c.targetAngle)) return fail('moveUnit.targetAngle must be a finite number');
      return ok;
    case 'explore':
      if (!isSafeInt(c.unitId)) return fail('explore.unitId must be an integer');
      return ok;
    case 'build':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector)) return fail('build.bodyId/sector must be integers');
      if (!BUILDING_TYPES.includes(c.building as BuildingType)) return fail(`build.building must be one of ${BUILDING_TYPES.join(', ')}`);
      if ('layer' in c && c.layer !== 'surface' && c.layer !== 'underground') return fail('build.layer must be "surface" or "underground"');
      return ok;
    case 'excavate':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector)) return fail('excavate.bodyId/sector must be integers');
      return ok;
    case 'extract':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector)) return fail('extract.bodyId/sector must be integers');
      if (!RESOURCES.includes(c.resource as Resource)) return fail('extract.resource unknown');
      if (!isSafeInt(c.amount) || (c.amount as number) <= 0) return fail('extract.amount must be a positive integer');
      return ok;
    case 'spawnMeteor': {
      for (const k of ['x', 'y', 'vx', 'vy', 'radiusM'] as const) if (!isFiniteNum(c[k])) return fail(`spawnMeteor.${k} must be finite`);
      if (!isSafeInt(c.massT) || (c.massT as number) <= 0) return fail('spawnMeteor.massT must be a positive integer');
      if ((c.radiusM as number) <= 0) return fail('spawnMeteor.radiusM must be positive');
      if (!isObj(c.composition)) return fail('spawnMeteor.composition must be an object');
      let sum = 0;
      for (const [k, v] of Object.entries(c.composition)) {
        if (!RESOURCES.includes(k as Resource)) return fail(`spawnMeteor.composition has unknown resource ${k}`);
        if (!isSafeInt(v) || (v as number) < 0) return fail('spawnMeteor.composition values must be non-negative integers (ppm)');
        sum += v as number;
      }
      if (sum > 1_000_000) return fail('spawnMeteor.composition exceeds 1,000,000 ppm');
      return ok;
    }
    case 'setLabor': {
      if (!isSafeInt(c.bodyId)) return fail('setLabor.bodyId must be an integer');
      if (!LABOR_MODES.includes(c.mode as LaborMode)) return fail(`setLabor.mode must be one of ${LABOR_MODES.join(', ')}`);
      if (c.priority !== undefined) {
        const p = c.priority;
        if (!Array.isArray(p) || p.length !== JOBS.length || !JOBS.every((j) => p.includes(j))) return fail(`setLabor.priority must list every job once: ${JOBS.join(', ')}`);
      }
      if (c.shares !== undefined) {
        const sh = c.shares;
        if (!isObj(sh) || Object.keys(sh).some((k) => !JOBS.includes(k as Job)) || !JOBS.every((j) => isSafeInt(sh[j]) && (sh[j] as number) >= 0 && (sh[j] as number) <= 1000)) return fail('setLabor.shares must give every job a permille 0..1000');
        if (JOBS.reduce((a, j) => a + (sh[j] as number), 0) > 1000) return fail('setLabor.shares must not exceed 1000 permille in total');
      }
      if (c.mode === 'priority' && c.priority === undefined) return fail('setLabor: priority mode needs a priority order');
      if (c.mode === 'manual' && c.shares === undefined) return fail('setLabor: manual mode needs shares');
      return ok;
    }
    case 'setHarvest':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector)) return fail('setHarvest.bodyId/sector must be integers');
      if (!HARVEST_MODES.includes(c.mode as HarvestMode)) return fail(`setHarvest.mode must be one of ${HARVEST_MODES.join(', ')}`);
      return ok;
    case 'setCrisisPolicy':
      if (c.policy !== 'prevent' && c.policy !== 'allow') return fail("setCrisisPolicy.policy must be 'prevent' or 'allow'");
      return ok;
    case 'setController':
      if (!isSafeInt(c.stateId)) return fail('setController.stateId must be an integer');
      if (c.controller !== 'human' && c.controller !== 'ai') return fail("setController.controller must be 'human' or 'ai'");
      return ok;
    default:
      return fail(`unknown command type ${String(c.type)}`);
  }
}

/** F3.0-02: a life-economy state needs staffed workers of this job on the body (classic worlds are unaffected). */
function laborBlock(state: GameState, issuer: Id, bodyId: Id, job: Job, what: string): string | null {
  const st = state.states.find((s) => s.id === issuer)!;
  if (!st.life) return null;
  const col = colonyOf(st, bodyId);
  if (!col || col.jobs[job] > 0) return null;
  const f = colonyFlows(state, st, col);
  return f.demand[job] === 0 && f.workforce > 0 ? null : `işçi eksik: ${what} için çalışan yok (iş gücü ${f.workforce})`;
}

function stateExists(state: GameState, id: Id): boolean {
  return state.states.some((s) => s.id === id);
}

/** Full validation against the current state, including authorisation. */
export function validateCommand(state: GameState, env: Envelope): Validation {
  const shape = validateShape(env);
  if (!shape.ok) return shape;
  const { issuer, cmd } = env;
  if (issuer !== 'host' && !stateExists(state, issuer)) return fail(`unknown issuer state ${issuer}`);
  switch (cmd.type) {
    case 'moveUnit': {
      const u = state.units.find((x) => x.id === cmd.unitId);
      if (!u) return fail(`unit ${cmd.unitId} does not exist`);
      if (issuer !== 'host' && u.owner !== issuer) return fail(`unit ${u.id} is not owned by state ${issuer}`);
      if (u.kind === 'satellite') return fail('satellites follow their orbit; orbital transfers are not available in F0 (F5-07)');
      if (u.kind === 'ground' || u.kind === 'scout') {
        const body = findBody(state, u.bodyId)!;
        const target = body.sectors[sectorOf(cmd.targetAngle, body.sectors.length)]!;
        const why = blockedReason(designOf(state, u.owner), body, target);
        if (why) return fail(`hedef ${blockedText(why)}`);
      }
      return ok;
    }
    case 'explore': {
      const u = state.units.find((x) => x.id === cmd.unitId);
      if (!u) return fail(`unit ${cmd.unitId} does not exist`);
      if (issuer !== 'host' && u.owner !== issuer) return fail(`unit ${u.id} is not owned by state ${issuer}`);
      if (u.kind !== 'ground' && u.kind !== 'scout') return fail('yalnızca yüzey birimleri keşfe çıkabilir');
      if (!state.states.find((s) => s.id === u.owner)!.known) return fail('bu dünyada keşif sisi yok: her yer zaten biliniyor');
      const t = nearestUnknown(state, u);
      if (t.sector === null) return fail(`keşfedilecek erişilebilir bilinmeyen alan yok: ${t.reason}`);
      return ok;
    }
    case 'build': {
      if (issuer === 'host') return fail('build must be issued by a state');
      const body = findBody(state, cmd.bodyId);
      if (!body) return fail(`body ${cmd.bodyId} does not exist`);
      const sec = body.sectors[cmd.sector];
      if (!sec) return fail(`sector ${cmd.sector} does not exist on body ${body.id}`);
      if (sec.owner !== issuer) return fail(`sector ${sec.index} is not owned by state ${issuer}`);
      const design = designOf(state, issuer);
      if (cmd.layer === 'underground' ? body.surfaceKind !== 'rocky' || isOcean(body, sec) : !canBuildIn(design, body, sec)) return fail(`sector ${sec.index} is not buildable land`);
      if (cmd.layer === 'underground') {
        if (!UNDERGROUND_BUILDINGS.includes(cmd.building)) return fail(`${cmd.building} cannot be built underground`);
        const used = Object.values(sec.undergroundBuildings).reduce((a, b) => a + b, 0);
        if (used >= sec.excavatedSlots) return fail(`no free excavated slot in sector ${sec.index} (${used}/${sec.excavatedSlots} used)`);
      }
      const st = state.states.find((s) => s.id === issuer)!;
      for (const [res, cost] of Object.entries(buildCost(design, cmd.building)) as [Resource, number][]) {
        if ((st.stock[res] ?? 0) < cost) return fail(`insufficient ${res}: need ${cost}, have ${st.stock[res] ?? 0}`);
      }
      const lb = laborBlock(state, issuer, body.id, 'build', 'inşa');
      if (lb) return fail(lb);
      return ok;
    }
    case 'excavate': {
      if (issuer === 'host') return fail('excavate must be issued by a state');
      const body = findBody(state, cmd.bodyId);
      if (!body) return fail(`body ${cmd.bodyId} does not exist`);
      const sec = body.sectors[cmd.sector];
      if (!sec) return fail(`sector ${cmd.sector} does not exist on body ${body.id}`);
      if (sec.owner !== issuer) return fail(`sector ${sec.index} is not owned by state ${issuer}`);
      if (body.surfaceKind !== 'rocky' || isOcean(body, sec)) return fail(`sector ${sec.index} is not diggable land`);
      if (sec.damage > EXCAVATE_MAX_DAMAGE) return fail(`sector ${sec.index} is too damaged to dig safely (${sec.damage}‰ > ${EXCAVATE_MAX_DAMAGE}‰)`);
      const max = maxUndergroundSlots(sec.undergroundDepthM);
      if (sec.excavatedSlots >= max) return fail(`sector ${sec.index} allows ${max} slot(s) above its buried layer; all are dug`);
      const st = state.states.find((s) => s.id === issuer)!;
      for (const [res, cost] of Object.entries(excavateCost(designOf(state, issuer))) as [Resource, number][]) {
        if ((st.stock[res] ?? 0) < cost) return fail(`insufficient ${res}: need ${cost}, have ${st.stock[res] ?? 0}`);
      }
      return ok;
    }
    case 'extract': {
      if (issuer === 'host') return fail('extract must be issued by a state');
      const body = findBody(state, cmd.bodyId);
      if (!body) return fail(`body ${cmd.bodyId} does not exist`);
      const sec = body.sectors[cmd.sector];
      if (!sec) return fail(`sector ${cmd.sector} does not exist on body ${body.id}`);
      if (sec.owner !== issuer) return fail(`sector ${sec.index} is not owned by state ${issuer}`);
      const have = sec.surface[cmd.resource] ?? 0;
      if (have < cmd.amount) return fail(`only ${have} t of ${cmd.resource} is surface-accessible in sector ${sec.index}`);
      const lb = laborBlock(state, issuer, body.id, 'industry', 'çıkarım');
      if (lb) return fail(lb);
      return ok;
    }
    case 'spawnMeteor':
      if (issuer !== 'host') return fail('spawnMeteor is a host/scenario command');
      return ok;
    case 'setLabor': {
      if (issuer === 'host') return fail('setLabor must be issued by a state');
      const st = state.states.find((s) => s.id === issuer)!;
      if (!st.life) return fail('bu dünyada nüfus ekonomisi yok (klasik başlangıç)');
      if (!colonyOf(st, cmd.bodyId)) return fail(`state ${issuer} has no colony on body ${cmd.bodyId}`);
      return ok;
    }
    case 'setHarvest': {
      if (issuer === 'host') return fail('setHarvest must be issued by a state');
      const st = state.states.find((s) => s.id === issuer)!;
      if (!st.life) return fail('bu dünyada nüfus ekonomisi yok (klasik başlangıç)');
      const body = findBody(state, cmd.bodyId);
      if (!body) return fail(`body ${cmd.bodyId} does not exist`);
      const sec = body.sectors[cmd.sector];
      if (!sec) return fail(`sector ${cmd.sector} does not exist on body ${body.id}`);
      if (sec.owner !== issuer) return fail(`sector ${sec.index} is not owned by state ${issuer}`);
      if (floraCap(body, sec) === 0) return fail(`sektör ${sec.index}: yerli yaşam yok, hasat ayarı anlamsız`);
      return ok;
    }
    case 'setController': {
      if (issuer !== 'host') return fail('setController is a host command (control is assigned by the host)');
      if (!stateExists(state, cmd.stateId)) return fail(`state ${cmd.stateId} does not exist`);
      return ok;
    }
    case 'setCrisisPolicy': {
      if (issuer === 'host') return fail('setCrisisPolicy must be issued by a state');
      if (!state.states.find((s) => s.id === issuer)!.life) return fail('bu dünyada nüfus ekonomisi yok (klasik başlangıç)');
      return ok;
    }
  }
}

/** Add (or subtract) an integer amount; zero entries are removed to keep maps canonical. */
export function addRes(map: ResourceMap, res: Resource, amount: number) {
  const v = (map[res] ?? 0) + amount;
  if (v === 0) delete map[res];
  else map[res] = v;
}

/** Apply a command that has already passed validateCommand. */
export function applyCommand(state: GameState, env: Envelope): void {
  const { issuer, cmd } = env;
  switch (cmd.type) {
    case 'moveUnit': {
      const u = state.units.find((x) => x.id === cmd.unitId)!;
      u.targetAngle = wrapTurns(cmd.targetAngle);
      u.status = 'moving';
      u.stallReason = null;
      u.explore = false;
      return;
    }
    case 'explore': {
      const u = state.units.find((x) => x.id === cmd.unitId)!;
      u.explore = true;
      retargetExplorer(state, u);
      return;
    }
    case 'build': {
      const body = findBody(state, cmd.bodyId)!;
      const sec = body.sectors[cmd.sector]!;
      const st = state.states.find((s) => s.id === issuer)!;
      for (const [res, cost] of Object.entries(buildCost(designOf(state, issuer as Id), cmd.building)) as [Resource, number][]) addRes(st.stock, res, -cost);
      const map = cmd.layer === 'underground' ? sec.undergroundBuildings : sec.buildings;
      map[cmd.building] = (map[cmd.building] ?? 0) + 1;
      return;
    }
    case 'excavate': {
      const body = findBody(state, cmd.bodyId)!;
      const sec = body.sectors[cmd.sector]!;
      const st = state.states.find((s) => s.id === issuer)!;
      for (const [res, cost] of Object.entries(excavateCost(designOf(state, issuer as Id))) as [Resource, number][]) addRes(st.stock, res, -cost);
      sec.excavatedSlots += 1;
      return;
    }
    case 'extract': {
      const body = findBody(state, cmd.bodyId)!;
      const sec = body.sectors[cmd.sector]!;
      const st = state.states.find((s) => s.id === issuer)!;
      addRes(sec.surface, cmd.resource, -cmd.amount);
      addRes(st.stock, cmd.resource, cmd.amount);
      return;
    }
    case 'setLabor': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      col.labor.mode = cmd.mode;
      if (cmd.priority) col.labor.priority = [...cmd.priority];
      if (cmd.shares) col.labor.shares = { food: cmd.shares.food, industry: cmd.shares.industry, build: cmd.shares.build, service: cmd.shares.service };
      return;
    }
    case 'setHarvest': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      if (cmd.mode === 'sustainable') delete col.harvest[String(cmd.sector)];
      else col.harvest[String(cmd.sector)] = cmd.mode;
      // Keep the map in canonical key order.
      col.harvest = Object.fromEntries(Object.entries(col.harvest).sort((a, b) => Number(a[0]) - Number(b[0])));
      return;
    }
    case 'setCrisisPolicy':
      state.states.find((s) => s.id === issuer)!.life!.crisis = cmd.policy;
      return;
    case 'setController':
      state.states.find((s) => s.id === cmd.stateId)!.controller = cmd.controller;
      return;
    case 'spawnMeteor': {
      const composition: ResourceMap = {};
      for (const r of RESOURCES) if (cmd.composition[r]) composition[r] = cmd.composition[r];
      state.meteors.push({ id: state.nextId++, spawnTick: state.tick, x: cmd.x, y: cmd.y, vx: cmd.vx, vy: cmd.vy, massT: cmd.massT, radiusM: cmd.radiusM, composition });
      return;
    }
  }
}
