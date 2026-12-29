/**
 * Command validation and application (F0-03). Commands are untrusted input
 * (they may arrive over a network), so every field is checked. A rejected
 * command never mutates state.
 */
import { applySettle, settleIssue, settleShape, type SettleCommand } from './settle';
import { applyHaul, haulCheck, haulShape, type HaulCommand } from './carriers';
import { applyCollect, collectBlock } from './collect';
import { ENV_IDS, type EnvId } from './environs';
import { TAILINGS, type Tailings } from './tailings';
import { MODES, PREFER, preferOk, type Mode } from './processes';
import { applyFinal, finalCheck, finalShape, type FinalCommand } from './finals';
import { autoSurveyHere } from './units';
import { applyAssign, assignCheck, assignShape, type AssignCommand } from './assign';
import { claimPreview, placeClaim } from './claim';
import { applyTarget, targetBlock } from './mining';
import { blockedReason, blockedText, buildCost, canBuildIn, designOf, excavateCost } from './speciesRules';
import { CLASSIC_BUILDINGS, EXCAVATE_MAX_DAMAGE, maxUndergroundSlots, UNDERGROUND_BUILDINGS } from './constants';
import { applyResearch, FOCI, RESEARCH_OPS, researchBlock, TECH, type ResearchOp } from './research';
import { buildPreview, deepScanLock, unitSurveyTicks, cancelOrder, canonicalMats, demolishPreview, excavatePreview, lockedReason, placeOrder, rangeSectors, MAX_TEMPLATES, templatePreview, zoneName, zoneOverlaps, BUILD_WORK, DEMOLISH_WORK_PERMILLE } from './economy';
import { applyDemolish, applyPlan, applyToggle, COMPLEX_TEMPLATE_IDS, demolishComplexPreview, planFound, planGrow, planModules, planRaise, planTemplate, toggleBlock, type ComplexPlan, type ComplexTemplate, type ModulePick } from './complexes';
import { MACRO_SLOTS, MODULES_PER_SLOT } from './macro';
import { isOcean, sectorOf } from './coords';
import { FIT_IDS, type FitId } from './types';
import { applyFit, applyRole, planFit, planRole } from './fitOrders';
import { wrapTurns } from './dmath';
import { findBody } from './orbit';
import { rigShort } from './rigs';
import { applyObserve, observeBlock, skyLevel } from './sky';
import { sightFn } from './sight';
import { mapsFn } from './knowledge';
import { nearestUnknown, retargetExplorer } from './explore';
import { BUILDING_TYPES, COMPLEX_FAMILIES, HARVEST_MODES, JOBS, JOB_LEVELS, LABOR_MODES, MATERIALS, POWER_USES, RESOURCES, ZONE_AUTO, ZONE_KINDS, type BuildingMap, type BuildingType, type ComplexFamily, type Controller, type GameState, type Material, type PowerUse, type ZoneAuto, type ZoneKind, type HarvestMode, type ResearchFocus, type Id, type Job, type JobLevel, type JobMap, type LaborMode, type ModuleTier, type Resource, type ResourceMap, type Unit } from './types';
import { colonyFlows, colonyOf } from './life';
import { FLUID_SPEC, type Fluid } from './fluids';
import { floraCap } from './biosphere';
import { applyVehicle, vehicleCheck, vehicleShape, type VehicleCommand } from './vehicles';
import { applyTeam, teamCheck, teamShape, type TeamCommand } from './teams';
import { applySpace, probeCommand, probeIssue, spaceIssue, spaceShape, type ProbeCommand, type SpaceCommand } from './yard';
import { applyMine, mineIssue, mineShape, type MineCommand } from './spaceMining';
import { applyVoyage, voyageIssue, voyageShape, type VoyageCommand } from './voyages';
import { applyRun, runIssue, runShape, type RunCommand } from './mineRuns';
import { applyOrbit, orbitDecision, orbitShape, type OrbitCommand } from './orbitOrders';

export type Issuer = Id | 'host';

/**
 * KOMPLEKS-1: complexes of one sector. found: 1-3 adjacent macro slots with the first modules; module:
 * more modules in free places; grow: one more adjacent slot (modules given wait for it); raise: fill an
 * incomplete module up or rebuild it large; remove: take one module down; toggle: switch one off or on.
 */
export type ComplexCommand = { type: 'complex'; bodyId: Id; sector: number } & (
  | { op: 'found'; slot: number; width: number; family: ComplexFamily; modules: ModulePick[] }
  | { op: 'module'; complex: Id; modules: ModulePick[] }
  | { op: 'grow'; complex: Id; modules?: ModulePick[] }
  | { op: 'raise'; complex: Id; module: Id; tier?: ModuleTier }
  | { op: 'remove'; complex: Id; module: Id; confirm: boolean }
  | { op: 'toggle'; complex: Id; module: Id; on: boolean }
  /** K2-3: what its mines work on (null: automatic); complex null: the underground mines of the tile. */
  | { op: 'target'; complex: Id | null; res: Resource | null; fallback?: boolean }
  /** ENDÜSTRİ-2: what its collectors gather (null: automatic). */
  | { op: 'collect'; complex: Id; src: EnvId | null }
  /** BİLİM-1: build equipment into a module, every module of a complex (no `module`) or the underground plants (complex null). */
  | { op: 'fit'; complex: Id | null; module?: Id; fit: FitId }
  /** BİLİM-1: rebuild a laboratory for another science. */
  | { op: 'role'; complex: Id; module: Id; to: BuildingType }
);

export type Command =
  | { type: 'moveUnit'; unitId: Id; targetAngle: number }
  | ProbeCommand
  | SpaceCommand
  | OrbitCommand
  /** ASTEROİT-1: scan, drill or stop on a small body; standing orders for whole trips. */
  | MineCommand
  | RunCommand
  | VoyageCommand
  | { type: 'explore'; unitId: Id; survey?: boolean }
  | { type: 'build'; bodyId: Id; sector: number; building: BuildingType; layer?: 'surface' | 'underground'; slot?: number; tier?: ModuleTier }
  /** F6.2-02 / KOMPLEKS-1: a ready plan: found a complex with its modules (macro slot given, or the first that fits). */
  | { type: 'buildComplex'; bodyId: Id; sector: number; template: ComplexTemplate; slot?: number }
  | { type: 'excavate'; bodyId: Id; sector: number }
  /** K2-2: build an outpost on a neighbouring free tile (owned when the work is done). */
  | { type: 'claim'; bodyId: Id; sector: number }
  | { type: 'extract'; bodyId: Id; sector: number; resource: Resource; amount: number }
  | { type: 'spawnMeteor'; x: number; y: number; vx: number; vy: number; massT: number; radiusM: number; composition: ResourceMap }
  /** F3.0-02: labour mode of the issuer's colony on a body ('priority' needs every job once; 'manual' shares in permille, sum <= 1000). */
  | { type: 'setLabor'; bodyId: Id; mode: LaborMode; priority?: Job[]; shares?: JobMap }
  /** F4.1-04: zone plan templates: save a zone's shape and plan, apply it elsewhere, delete. */
  | { type: 'zoneTemplate'; op: 'save' | 'apply' | 'delete'; bodyId?: Id; zoneId?: Id; templateId?: Id; from?: number; name?: string }
  /** F4.1-03: reserve a fuel share (t) of the colony's solvent stock (fuel-capable solvents only). */
  /** KOLONİ-1: settlers, kits, loading and outposts (sim/settle). */
  | SettleCommand
  | { type: 'setFuelReserve'; bodyId: Id; amount: number }
  /** F4.1-02: temporary labour priority for some hours (job null clears it). */
  | { type: 'boostLabor'; bodyId: Id; job: Job | null; hours: number }
  /** F6.1-02: high/normal/low level of one job category in the automatic allocation. */
  | { type: 'laborLevel'; bodyId: Id; job: Job; level: JobLevel }
  /** F3.0-04: wild-harvest policy of one of the issuer's sectors. */
  | { type: 'setHarvest'; bodyId: Id; sector: number; mode: HarvestMode }
  /** F3.0-03: predator food-crisis policy of the issuer. */
  | { type: 'setCrisisPolicy'; policy: 'prevent' | 'allow' }
  | { type: 'setAutoGrid'; on: boolean }
  /** ENDÜSTRİ-2: how a processed class is made: a general wish, one process, or null (automatic). */
  | { type: 'setRecipe'; bodyId: Id; material: Material; way: string | null }
  /** ENDÜSTRİ-2.1: who decides how things are made; `wish`: the colony's own in semi-automatic mode (null: none). */
  | { type: 'setMode'; bodyId: Id; mode: Mode; wish?: string | null }
  | FinalCommand
  /** LOJİSTİK-1: the player's own word on transport (sim/carriers); none is ever needed. */
  | HaulCommand
  | { type: 'setTailings'; bodyId: Id; mode: Tailings | null }
  /** F4.0-01 (KI-0026): host only. Hands a state to a human client or to the AI. */
  | { type: 'setController'; stateId: Id; controller: Controller }
  /** F4.0-07: bulk demolition orders over a sector range (0/360 wrap); critical losses need confirm. */
  | { type: 'demolish'; bodyId: Id; from: number; to: number; layer: 'surface' | 'underground'; building: BuildingType | null; count: number; confirm: boolean }
  | { type: 'demolishComplex'; bodyId: Id; sector: number; complex: Id; confirm: boolean }
  | ComplexCommand
  /** BİLİM-1: equipment for every plant of the colony that lacks it, as far as the stores reach. */
  | { type: 'fitAll'; bodyId: Id; fit: FitId }
  | AssignCommand
  /** F4.0-06: work order control. */
  | { type: 'order'; bodyId: Id; orderId: Id; op: 'pause' | 'resume' | 'cancel' | 'top' }
  /** F4.0-03: a scout samples and analyses the deposits of its sector (takes SURVEY_TICKS). */
  | { type: 'survey'; unitId: Id; layer?: 'surface' | 'underground' }
  /** F4.0-03/04: target (minimum) stock of a material in a colony; null restores the default. */
  | { type: 'setTarget'; bodyId: Id; material: Material; amount: number | null; reserve?: number | null }
  /** F4.0-05: power priority of the colony's industrial consumers. */
  | { type: 'setPowerOrder'; bodyId: Id; order: PowerUse[] }
  /** F4.0-07: create, change or remove a zone. */
  /** F5.0-04: research projects (start/queue/cancel/pause/resume a technology) and the priority profile. */
  | { type: 'research'; op: ResearchOp; tech?: string; focus?: ResearchFocus }
  /** BİLİM-2: orders to the observatories: a body to work on first (null: none), their own search and tracking on or off. */
  | { type: 'observe'; target?: Id | null; scan?: boolean; track?: boolean }
  /** F6.0: vehicle design, production, retrofit, orders and groups (see vehicles.ts). */
  | VehicleCommand
  | TeamCommand
  | { type: 'zone'; bodyId: Id; op: 'add' | 'set' | 'remove'; zoneId?: Id; from?: number; to?: number; layer?: 'surface' | 'underground'; kind?: ZoneKind; auto?: ZoneAuto; budget?: number; name?: string; plan?: BuildingMap };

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
/** Longest temporary labour priority (one week). */
export const BOOST_MAX_HOURS = 168;

export function validateShape(env: unknown): Validation {
  if (!isObj(env)) return fail('envelope must be an object');
  const issuer = env.issuer;
  if (issuer !== 'host' && !isSafeInt(issuer)) return fail('issuer must be a state id or "host"');
  const c = env.cmd;
  if (!isObj(c)) return fail('cmd must be an object');
  switch (c.type) {
    case 'orbit':
      return orbitShape(c) ? ok : fail('geçersiz yörünge emri');
    case 'settle': {
      const why = settleShape(c);
      return why ? fail(why) : ok;
    }
    case 'voyage':
    case 'mine':
    case 'run': {
      const why = c.type === 'mine' ? mineShape(c) : c.type === 'voyage' ? voyageShape(c) : runShape(c);
      return why ? fail(why) : ok;
    }
    case 'probe':
      return isSafeInt(c.bodyId) && isSafeInt(c.sector) && (c.sector as number) >= 0
        && (c.op === 'assemble' || c.op === 'cancel' || c.op === 'launch') ? ok : fail('geçersiz sonda emri');
    case 'space': {
      const why = spaceShape(c);
      return why ? fail(why) : ok;
    }
    case 'moveUnit':
      if (!isSafeInt(c.unitId)) return fail('moveUnit.unitId must be an integer');
      if (!isFiniteNum(c.targetAngle)) return fail('moveUnit.targetAngle must be a finite number');
      return ok;
    case 'explore':
      if (!isSafeInt(c.unitId)) return fail('explore.unitId must be an integer');
      if (c.survey !== undefined && typeof c.survey !== 'boolean') return fail('explore.survey must be boolean');
      return ok;
    case 'build':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector)) return fail('build.bodyId/sector must be integers');
      if (!BUILDING_TYPES.includes(c.building as BuildingType)) return fail(`build.building must be one of ${BUILDING_TYPES.join(', ')}`);
      if ('layer' in c && c.layer !== 'surface' && c.layer !== 'underground') return fail('build.layer must be "surface" or "underground"');
      if ('slot' in c && c.slot !== undefined && (!isSafeInt(c.slot) || (c.slot as number) < 0)) return fail('build.slot must be a non-negative integer');
      if (c.tier !== undefined && c.tier !== 's' && c.tier !== 'l') return fail('build.tier must be "s" or "l"');
      return ok;
    case 'buildComplex':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector)) return fail('buildComplex.bodyId/sector must be integers');
      if (!COMPLEX_TEMPLATE_IDS.includes(c.template as ComplexTemplate)) return fail(`buildComplex.template must be one of ${COMPLEX_TEMPLATE_IDS.join(', ')}`);
      if ('slot' in c && c.slot !== undefined && (!isSafeInt(c.slot) || (c.slot as number) < 0)) return fail('buildComplex.slot must be a non-negative integer');
      return ok;
    case 'complex': {
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector)) return fail('complex.bodyId/sector must be integers');
      const picks = (v: unknown, min: number): boolean =>
        Array.isArray(v) && v.length >= min && v.length <= MACRO_SLOTS * MODULES_PER_SLOT && v.every((p) => isObj(p) && BUILDING_TYPES.includes(p.type as BuildingType) && (p.tier === undefined || p.tier === 's' || p.tier === 'l') && isSafeInt(p.n) && (p.n as number) >= 1 && (p.n as number) <= MACRO_SLOTS * MODULES_PER_SLOT);
      if (c.op === 'found') return isSafeInt(c.slot) && isSafeInt(c.width) && COMPLEX_FAMILIES.includes(c.family as ComplexFamily) && picks(c.modules, 1) ? ok : fail('complex found needs slot, width, family and modules');
      if (c.op === 'target') return (c.complex === null || isSafeInt(c.complex)) && (c.res === null || RESOURCES.includes(c.res as Resource)) && (c.fallback === undefined || typeof c.fallback === 'boolean') ? ok : fail('complex target needs a complex (or null) and a resource (or null)');
      if (c.op === 'fit') return (c.complex === null || isSafeInt(c.complex)) && (c.module === undefined || isSafeInt(c.module)) && FIT_IDS.includes(c.fit as FitId) ? ok : fail('complex fit needs a complex (or null) and an equipment');
      if (!isSafeInt(c.complex)) return fail('complex.complex must be an integer');
      if (c.op === 'module') return picks(c.modules, 1) ? ok : fail('complex module needs modules');
      if (c.op === 'grow') return c.modules === undefined || picks(c.modules, 0) ? ok : fail('complex grow: bad modules');
      if (c.op === 'collect') return c.src === null || ENV_IDS.includes(c.src as EnvId) ? ok : fail('complex collect needs a source (or null)');
      if (!isSafeInt(c.module)) return fail('complex.module must be an integer');
      if (c.op === 'raise') return c.tier === undefined || c.tier === 's' || c.tier === 'l' ? ok : fail('complex raise: bad tier');
      if (c.op === 'remove') return typeof c.confirm === 'boolean' ? ok : fail('complex remove needs confirm');
      if (c.op === 'toggle') return typeof c.on === 'boolean' ? ok : fail('complex toggle needs on');
      if (c.op === 'role') return BUILDING_TYPES.includes(c.to as BuildingType) ? ok : fail('complex role needs a building type');
      return fail('complex.op must be found, module, grow, raise, remove, toggle, target, collect, fit or role');
    }
    case 'fitAll':
      return isSafeInt(c.bodyId) && FIT_IDS.includes(c.fit as FitId) ? ok : fail('fitAll needs a body and an equipment');
    case 'excavate':
    case 'claim':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector)) return fail(`${c.type}.bodyId/sector must be integers`);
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
    case 'zoneTemplate':
      if (!['save', 'apply', 'delete'].includes(c.op as string)) return fail('zoneTemplate.op must be save, apply or delete');
      if (c.op === 'save' && (!isSafeInt(c.bodyId) || !isSafeInt(c.zoneId))) return fail('zoneTemplate save needs bodyId and zoneId');
      if (c.op === 'apply' && (!isSafeInt(c.bodyId) || !isSafeInt(c.templateId) || !isSafeInt(c.from) || (c.from as number) < 0)) return fail('zoneTemplate apply needs bodyId, templateId and from');
      if (c.op === 'delete' && !isSafeInt(c.templateId)) return fail('zoneTemplate delete needs templateId');
      if (c.name !== undefined && (typeof c.name !== 'string' || c.name.trim().length < 1 || c.name.length > 24)) return fail('zoneTemplate.name must be 1..24 characters');
      return ok;
    case 'setFuelReserve':
      if (!isSafeInt(c.bodyId)) return fail('setFuelReserve.bodyId must be an integer');
      if (!isSafeInt(c.amount) || (c.amount as number) < 0 || (c.amount as number) > 1_000_000_000) return fail('setFuelReserve.amount must be 0..1e9 t');
      return ok;
    case 'laborLevel':
      if (!isSafeInt(c.bodyId)) return fail('laborLevel.bodyId must be an integer');
      if (!JOBS.includes(c.job as Job)) return fail(`laborLevel.job must be one of ${JOBS.join(', ')}`);
      if (!JOB_LEVELS.includes(c.level as JobLevel)) return fail(`laborLevel.level must be one of ${JOB_LEVELS.join(', ')}`);
      return ok;
    case 'boostLabor':
      if (!isSafeInt(c.bodyId)) return fail('boostLabor.bodyId must be an integer');
      if (c.job !== null && !JOBS.includes(c.job as Job)) return fail(`boostLabor.job must be null or one of ${JOBS.join(', ')}`);
      if (!isSafeInt(c.hours) || (c.hours as number) < 1 || (c.hours as number) > BOOST_MAX_HOURS) return fail(`boostLabor.hours must be 1..${BOOST_MAX_HOURS}`);
      return ok;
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
    case 'setAutoGrid':
      if (typeof c.on !== 'boolean') return fail('setAutoGrid.on must be a boolean');
      return ok;
    case 'setController':
      if (!isSafeInt(c.stateId)) return fail('setController.stateId must be an integer');
      if (c.controller !== 'human' && c.controller !== 'ai') return fail("setController.controller must be 'human' or 'ai'");
      return ok;
    case 'assign': {
      const why = assignShape(c);
      return why ? fail(why) : ok;
    }
    case 'demolishComplex':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.sector) || !isSafeInt(c.complex) || typeof c.confirm !== 'boolean') return fail('demolishComplex needs bodyId, sector, complex and confirm');
      return ok;
    case 'demolish':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.from) || !isSafeInt(c.to) || (c.from as number) < 0 || (c.to as number) < 0) return fail('demolish.bodyId/from/to must be non-negative integers');
      if (c.layer !== 'surface' && c.layer !== 'underground') return fail('demolish.layer must be "surface" or "underground"');
      if (c.building !== null && !BUILDING_TYPES.includes(c.building as BuildingType)) return fail('demolish.building must be a building type or null');
      if (!isSafeInt(c.count) || (c.count as number) < 1 || (c.count as number) > 10000) return fail('demolish.count must be 1..10000');
      if (typeof c.confirm !== 'boolean') return fail('demolish.confirm must be boolean');
      return ok;
    case 'order':
      if (!isSafeInt(c.bodyId) || !isSafeInt(c.orderId)) return fail('order.bodyId/orderId must be integers');
      if (!['pause', 'resume', 'cancel', 'top'].includes(c.op as string)) return fail('order.op must be pause, resume, cancel or top');
      return ok;
    case 'survey':
      if (!isSafeInt(c.unitId)) return fail('survey.unitId must be an integer');
      return ok;
    case 'vehicle': {
      const why = vehicleShape(c);
      return why ? fail(why) : ok;
    }
    case 'scoutTeam': {
      const why = teamShape(c);
      return why ? fail(why) : ok;
    }
    case 'research':
      if (!RESEARCH_OPS.includes(c.op as ResearchOp)) return fail(`research.op must be one of ${RESEARCH_OPS.join(', ')}`);
      if (c.op === 'prio') return c.focus === undefined || FOCI.includes(c.focus as ResearchFocus) ? ok : fail(`research.focus must be one of ${FOCI.join(', ')}`);
      if (c.op === 'focus' ? !FOCI.includes(c.focus as ResearchFocus) : typeof c.tech !== 'string' || c.tech.length > 32) return fail(c.op === 'focus' ? `research.focus must be one of ${FOCI.join(', ')}` : 'research.tech must be a technology id');
      return ok;
    case 'observe': {
      const keys = (['target', 'scan', 'track'] as const).filter((k) => c[k] !== undefined);
      if (keys.length !== 1) return fail('observe needs exactly one of target, scan, track');
      if (keys[0] === 'target' ? c.target !== null && !isSafeInt(c.target) : typeof c[keys[0]!] !== 'boolean') return fail(`observe.${keys[0]!} malformed`);
      return ok;
    }
    case 'setTarget':
      if (!isSafeInt(c.bodyId)) return fail('setTarget.bodyId must be an integer');
      if (!MATERIALS.includes(c.material as Material)) return fail('setTarget.material unknown');
      if (c.amount !== null && (!isSafeInt(c.amount) || (c.amount as number) < 0 || (c.amount as number) > 1_000_000)) return fail('setTarget.amount must be 0..1000000 or null');
      if (c.reserve !== undefined && c.reserve !== null && (!isSafeInt(c.reserve) || (c.reserve as number) < 0 || (c.reserve as number) > 1_000_000)) return fail('setTarget.reserve must be 0..1000000 or null');
      return ok;
    case 'haul': {
      const why = haulShape(c);
      return why ? fail(why) : ok;
    }
    case 'final': {
      const why = finalShape(c);
      return why ? fail(why) : ok;
    }
    case 'setMode':
      if (!isSafeInt(c.bodyId)) return fail('setMode.bodyId must be an integer');
      if (!MODES.includes(c.mode as Mode)) return fail(`setMode.mode must be one of ${MODES.join(', ')}`);
      return c.wish === undefined || c.wish === null || (PREFER as readonly string[]).includes(c.wish as string) ? ok : fail(`setMode.wish must be null or one of ${PREFER.join(', ')}`);
    case 'setTailings':
      if (!isSafeInt(c.bodyId)) return fail('setTailings.bodyId must be an integer');
      return c.mode === null || TAILINGS.includes(c.mode as Tailings) ? ok : fail(`setTailings.mode must be null or one of ${TAILINGS.join(', ')}`);
    case 'setRecipe':
      if (!isSafeInt(c.bodyId)) return fail('setRecipe.bodyId must be an integer');
      if (!MATERIALS.includes(c.material as Material)) return fail('setRecipe.material unknown');
      if (c.way !== null && !preferOk(c.material as Material, c.way)) return fail('setRecipe.way must be a wish or a process of the class');
      return ok;
    case 'setPowerOrder': {
      const o = c.order;
      if (!isSafeInt(c.bodyId)) return fail('setPowerOrder.bodyId must be an integer');
      if (!Array.isArray(o) || o.length !== POWER_USES.length || !POWER_USES.every((u) => o.includes(u))) return fail(`setPowerOrder.order must list ${POWER_USES.join(', ')} once`);
      return ok;
    }
    case 'zone': {
      if (!isSafeInt(c.bodyId)) return fail('zone.bodyId must be an integer');
      if (!['add', 'set', 'remove'].includes(c.op as string)) return fail('zone.op must be add, set or remove');
      if (c.op !== 'add' && !isSafeInt(c.zoneId)) return fail('zone.zoneId must be an integer');
      for (const k of ['from', 'to'] as const) if (c[k] !== undefined && (!isSafeInt(c[k]) || (c[k] as number) < 0)) return fail(`zone.${k} must be a non-negative integer`);
      if (c.op === 'add' && (c.from === undefined || c.to === undefined || c.kind === undefined)) return fail('zone add needs from, to and kind');
      if (c.layer !== undefined && c.layer !== 'surface' && c.layer !== 'underground') return fail('zone.layer must be "surface" or "underground"');
      if (c.kind !== undefined && !ZONE_KINDS.includes(c.kind as ZoneKind)) return fail(`zone.kind must be one of ${ZONE_KINDS.join(', ')}`);
      if (c.auto !== undefined && !ZONE_AUTO.includes(c.auto as ZoneAuto)) return fail(`zone.auto must be one of ${ZONE_AUTO.join(', ')}`);
      if (c.budget !== undefined && (!isSafeInt(c.budget) || (c.budget as number) < 0 || (c.budget as number) > 1_000_000)) return fail('zone.budget must be 0..1000000');
      if (c.name !== undefined && (typeof c.name !== 'string' || c.name.trim().length < 1 || c.name.length > 24)) return fail('zone.name must be 1..24 characters');
      if (c.plan !== undefined) {
        if (!isObj(c.plan)) return fail('zone.plan must be an object');
        for (const [k, v] of Object.entries(c.plan)) if (!BUILDING_TYPES.includes(k as BuildingType) || !isSafeInt(v) || (v as number) < 0 || (v as number) > 1000) return fail('zone.plan: building -> count 0..1000');
      }
      return ok;
    }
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

/** KOMPLEKS-1: the plan behind a building complex command (preview, validation and application share it). */
export function complexPlan(state: GameState, stId: Id, cmd: Extract<ComplexCommand, { op: 'found' | 'module' | 'grow' | 'raise' }>): ComplexPlan {
  if (cmd.op === 'found') return planFound(state, stId, cmd.bodyId, cmd.sector, cmd.slot, cmd.width, cmd.modules, cmd.family);
  if (cmd.op === 'module') return planModules(state, stId, cmd.bodyId, cmd.sector, cmd.complex, cmd.modules);
  if (cmd.op === 'grow') return planGrow(state, stId, cmd.bodyId, cmd.sector, cmd.complex, cmd.modules ?? []);
  return planRaise(state, stId, cmd.bodyId, cmd.sector, cmd.complex, cmd.module, cmd.tier);
}

/** Full validation against the current state, including authorisation. */
/** F5.1-01: a foreign unit the issuer cannot see answers exactly like a missing one. */
function foreignUnit(state: GameState, issuer: Id, u: Unit): string {
  return sightFn(state, issuer).unit(u) ? `unit ${u.id} is not owned by state ${issuer}` : `unit ${u.id} does not exist`;
}

export function validateCommand(state: GameState, env: Envelope): Validation {
  const shape = validateShape(env);
  if (!shape.ok) return shape;
  const { issuer, cmd } = env;
  if (issuer !== 'host' && !stateExists(state, issuer)) return fail(`unknown issuer state ${issuer}`);
  // F5.1-01: a body the issuer has not explored answers exactly like a missing one (no existence leak).
  if (issuer !== 'host' && 'bodyId' in cmd && typeof cmd.bodyId === 'number') {
    const st = state.states.find((x) => x.id === issuer)!;
    const b = findBody(state, cmd.bodyId);
    if (!b || (st.sky && skyLevel(st, b) < 4)) return fail(`body ${cmd.bodyId} does not exist`);
  }
  switch (cmd.type) {
    case 'orbit': {
      if (issuer === 'host') return fail('yörünge emrini sondanın devleti verir');
      const result = orbitDecision(state, issuer, cmd);
      return result.ok ? ok : fail(result.reason);
    }
    case 'settle': {
      if (issuer === 'host') return fail('yerleşim emrini koloninin devleti verir');
      const reason = settleIssue(state, issuer, cmd);
      return reason ? fail(reason) : ok;
    }
    case 'voyage': {
      if (issuer === 'host') return fail('sefer emrini koloninin devleti verir');
      const reason = voyageIssue(state, issuer, cmd);
      return reason ? fail(reason) : ok;
    }
    case 'mine':
    case 'run': {
      if (issuer === 'host') return fail('maden emrini aracın devleti verir');
      const reason = cmd.type === 'mine' ? mineIssue(state, issuer, cmd) : runIssue(state, issuer, cmd);
      return reason ? fail(reason) : ok;
    }
    case 'probe': {
      if (issuer === 'host') return fail('sonda emrini koloninin devleti verir');
      const reason = probeIssue(state, issuer, cmd);
      return reason ? fail(reason) : ok;
    }
    case 'space': {
      if (issuer === 'host') return fail('uzay aracı emrini koloninin devleti verir');
      const reason = spaceIssue(state, issuer, cmd);
      return reason ? fail(reason) : ok;
    }
    case 'moveUnit': {
      const u = state.units.find((x) => x.id === cmd.unitId);
      if (!u) return fail(`unit ${cmd.unitId} does not exist`);
      if (issuer !== 'host' && u.owner !== issuer) return fail(foreignUnit(state, issuer, u));
      if (u.kind === 'satellite') return fail('satellites follow their orbit; orbital transfers are not available in F0 (F5-07)');
      if (u.kind === 'vehicle') return fail('araçlara araç emri verilir (Araçlar modülü)');
      if (u.kind === 'ground' || u.kind === 'scout') {
        const body = findBody(state, u.bodyId)!;
        const target = body.sectors[sectorOf(cmd.targetAngle, body.sectors.length)]!;
        const why = blockedReason(designOf(state, u.owner), body, target);
        // F5.1-01: the terrain of an unmapped target is not named (it would leak geography).
        if (why) return fail(issuer === 'host' || mapsFn(state, issuer)(body.id, target.index) ? `hedef ${blockedText(why)}` : 'hedef bilinmeyen bölgede ve bu birim oraya ulaşamıyor');
      }
      return ok;
    }
    case 'explore': {
      const u = state.units.find((x) => x.id === cmd.unitId);
      if (!u) return fail(`unit ${cmd.unitId} does not exist`);
      if (issuer !== 'host' && u.owner !== issuer) return fail(foreignUnit(state, issuer, u));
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
      if (state.states.find((s) => s.id === issuer)!.life) {
        // F4.0-06: species worlds queue a work order (same check as the preview).
        const p = buildPreview(state, issuer, body.id, sec.index, cmd.building, cmd.layer ?? 'surface', cmd.slot ?? null, { tier: cmd.tier ?? 's' });
        return p.ok ? ok : fail(p.reason!);
      }
      if (!CLASSIC_BUILDINGS.includes(cmd.building)) return fail(`${cmd.building} klasik kipte yok (F4.0 binaları yalnızca tür kipinde)`);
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
    case 'buildComplex': {
      if (issuer === 'host') return fail('buildComplex must be issued by a state');
      const body = findBody(state, cmd.bodyId);
      if (!body) return fail(`body ${cmd.bodyId} does not exist`);
      const sec = body.sectors[cmd.sector];
      if (!sec) return fail(`sector ${cmd.sector} does not exist on body ${body.id}`);
      if (sec.owner !== issuer) return fail(`sector ${sec.index} is not owned by state ${issuer}`);
      if (!state.states.find((s) => s.id === issuer)!.life) return fail('kompleks şablonu yalnız tür kipinde');
      const p = planTemplate(state, issuer, body.id, sec.index, cmd.template, cmd.slot ?? null);
      return p.ok ? ok : fail(p.reason!);
    }
    case 'claim': {
      if (issuer === 'host') return fail('claim must be issued by a state');
      const body = findBody(state, cmd.bodyId);
      if (!body?.sectors[cmd.sector]) return fail(`sector ${cmd.sector} does not exist on body ${cmd.bodyId}`);
      const me = state.states.find((s) => s.id === issuer)!;
      if (!me.life || !me.known) return fail('karakol yalnız tür kipinde');
      const p = claimPreview(state, issuer, body.id, cmd.sector);
      return p.ok ? ok : fail(p.reason!);
    }
    case 'excavate': {
      if (issuer === 'host') return fail('excavate must be issued by a state');
      const body = findBody(state, cmd.bodyId);
      if (!body) return fail(`body ${cmd.bodyId} does not exist`);
      const sec = body.sectors[cmd.sector];
      if (!sec) return fail(`sector ${cmd.sector} does not exist on body ${body.id}`);
      if (sec.owner !== issuer) return fail(`sector ${sec.index} is not owned by state ${issuer}`);
      const species = !!state.states.find((s) => s.id === issuer)!.life;
      if (body.surfaceKind !== 'rocky' || (!species && isOcean(body, sec))) return fail(`sector ${sec.index} is not diggable land`);
      if (sec.damage > EXCAVATE_MAX_DAMAGE) return fail(`sector ${sec.index} is too damaged to dig safely (${sec.damage}‰ > ${EXCAVATE_MAX_DAMAGE}‰)`);
      const max = maxUndergroundSlots(sec.undergroundDepthM);
      if (sec.excavatedSlots >= max) return fail(`sector ${sec.index} allows ${max} slot(s) above its buried layer; all are dug`);
      if (species) {
        const p = excavatePreview(state, issuer, body.id, sec.index, max);
        return p.ok ? ok : fail(p.reason!);
      }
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
      if (state.states.find((s) => s.id === issuer)!.life) return fail('tür kipinde anında çıkarım yok: maden tesisi kurun (süre, işçi, enerji ve depo gerekir)');
      const have = sec.surface[cmd.resource] ?? 0;
      if (have < cmd.amount) return fail(`only ${have} t of ${cmd.resource} is surface-accessible in sector ${sec.index}`);
      const lb = laborBlock(state, issuer, body.id, 'mining', 'çıkarım');
      if (lb) return fail(lb);
      return ok;
    }
    case 'spawnMeteor':
      if (issuer !== 'host') return fail('spawnMeteor is a host/scenario command');
      return ok;
    case 'zoneTemplate': {
      if (issuer === 'host') return fail('zoneTemplate must be issued by a state');
      const st = state.states.find((s) => s.id === issuer)!;
      if (!st.life) return fail('bu dünyada nüfus ekonomisi yok (klasik başlangıç)');
      const tpls = st.life.templates ?? [];
      if (cmd.op === 'save') {
        const col = colonyOf(st, cmd.bodyId!);
        if (!col) return fail(`state ${issuer} has no colony on body ${cmd.bodyId}`);
        if (!col.zones.some((z) => z.id === cmd.zoneId)) return fail(`zone ${cmd.zoneId} does not exist`);
        if (tpls.length >= MAX_TEMPLATES) return fail(`en fazla ${MAX_TEMPLATES} şablon`);
        if (cmd.name !== undefined && tpls.some((x) => x.name.toLocaleLowerCase('tr') === cmd.name!.trim().toLocaleLowerCase('tr'))) return fail('bu şablon adı kullanılıyor');
        return ok;
      }
      const tpl = tpls.find((x) => x.id === cmd.templateId);
      if (!tpl) return fail(`template ${cmd.templateId} does not exist`);
      if (cmd.op === 'delete') return ok;
      const p = templatePreview(state, issuer, cmd.bodyId!, tpl, cmd.from!);
      return p.ok ? ok : fail(p.reason!);
    }
    case 'setFuelReserve': {
      if (issuer === 'host') return fail('setFuelReserve must be issued by a state');
      const st = state.states.find((s) => s.id === issuer)!;
      if (!st.life) return fail('bu dünyada nüfus ekonomisi yok (klasik başlangıç)');
      if (!colonyOf(st, cmd.bodyId)) return fail(`state ${issuer} has no colony on body ${cmd.bodyId}`);
      const solvent = designOf(state, issuer).solvent as Fluid;
      if (!FLUID_SPEC[solvent].fuel) return fail(`${FLUID_SPEC[solvent].label} yakıt olarak kullanılamaz; rezerv ayrılamaz`);
      return ok;
    }
    case 'boostLabor':
    case 'laborLevel':
    case 'setLabor': {
      if (issuer === 'host') return fail(`${cmd.type} must be issued by a state`);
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
    case 'assign': {
      const why = assignCheck(state, issuer, cmd);
      return why ? fail(why) : ok;
    }
    case 'complex': {
      if (issuer === 'host') return fail('complex must be issued by a state');
      if (cmd.op === 'target') {
        const why = targetBlock(state, issuer, cmd.bodyId, cmd.sector, cmd.complex, cmd.res);
        return why ? fail(why) : ok;
      }
      if (cmd.op === 'collect') {
        const why = collectBlock(state, issuer, cmd.bodyId, cmd.sector, cmd.complex, cmd.src);
        return why ? fail(why) : ok;
      }
      if (cmd.op === 'toggle') {
        const why = toggleBlock(state, issuer, cmd.bodyId, cmd.sector, cmd.complex, cmd.module, cmd.on);
        return why ? fail(why) : ok;
      }
      if (cmd.op === 'remove') {
        const p = demolishComplexPreview(state, issuer, cmd.bodyId, cmd.sector, cmd.complex, cmd.module);
        if (!p.ok) return fail(p.reason!);
        if (p.critical.length && !cmd.confirm) return fail(`kritik bina: ${p.critical.join('; ')} (onay gerekir)`);
        return ok;
      }
      if (cmd.op === 'fit') {
        const p = planFit(state, issuer, cmd.bodyId, { sector: cmd.sector, complex: cmd.complex, module: cmd.module ?? null }, cmd.fit);
        return p.ok ? ok : fail(p.reason!);
      }
      if (cmd.op === 'role') {
        const p = planRole(state, issuer, cmd.bodyId, cmd.sector, cmd.complex, cmd.module, cmd.to);
        return p.ok ? ok : fail(p.reason!);
      }
      const p = complexPlan(state, issuer, cmd);
      return p.ok ? ok : fail(p.reason!);
    }
    case 'fitAll': {
      if (issuer === 'host') return fail('fitAll must be issued by a state');
      const p = planFit(state, issuer, cmd.bodyId, { sector: null }, cmd.fit);
      return p.ok ? ok : fail(p.reason!);
    }
    case 'demolishComplex': {
      if (issuer === 'host') return fail('demolishComplex must be issued by a state');
      const p = demolishComplexPreview(state, issuer, cmd.bodyId, cmd.sector, cmd.complex);
      if (!p.ok) return fail(p.reason!);
      if (p.critical.length && !cmd.confirm) return fail(`kritik bina: ${p.critical.join('; ')} (onay gerekir)`);
      return ok;
    }
    case 'demolish': {
      if (issuer === 'host') return fail('demolish must be issued by a state');
      const body = findBody(state, cmd.bodyId);
      if (!body) return fail(`body ${cmd.bodyId} does not exist`);
      if (cmd.from >= body.sectors.length || cmd.to >= body.sectors.length) return fail('demolish range outside the body');
      if (!state.states.find((s) => s.id === issuer)!.life) return fail('toplu yıkım yalnızca tür kipinde');
      const p = demolishPreview(state, issuer, body.id, cmd.from, cmd.to, cmd.layer, cmd.building, cmd.count);
      if (!p.ok) return fail(p.reason!);
      if (p.critical.length && !cmd.confirm) return fail(`kritik bina: ${p.critical.join('; ')} (onay gerekir)`);
      return ok;
    }
    case 'order': {
      if (issuer === 'host') return fail('order must be issued by a state');
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId);
      if (!col) return fail(`state ${issuer} has no colony on body ${cmd.bodyId}`);
      if (!col.orders.some((o) => o.id === cmd.orderId)) return fail(`order ${cmd.orderId} does not exist`);
      return ok;
    }
    case 'survey': {
      const u = state.units.find((x) => x.id === cmd.unitId);
      if (!u) return fail(`unit ${cmd.unitId} does not exist`);
      if (issuer !== 'host' && u.owner !== issuer) return fail(foreignUnit(state, issuer, u));
      if (u.kind !== 'scout') return fail('yalnızca keşif birimi numune alıp analiz edebilir');
      const st = state.states.find((s) => s.id === u.owner)!;
      if (!st.assayed) return fail('bu dünyada damar analizi yok (klasik kip)');
      if (cmd.layer === 'underground') {
        const lock = deepScanLock(st);
        if (lock) return fail(lock);
      }
      if (u.status === 'moving') return fail('birim hareket halinde: önce durması gerekir');
      if (u.surveyEnd >= 0) return fail('analiz zaten sürüyor');
      return ok;
    }
    case 'scoutTeam': {
      const why = teamCheck(state, issuer, cmd);
      return why ? fail(why) : ok;
    }
    case 'vehicle': {
      if (issuer === 'host') return fail('vehicle commands must be issued by a state');
      const why = vehicleCheck(state, issuer, cmd);
      return why ? fail(why) : ok;
    }
    case 'research': {
      if (issuer === 'host') return fail('research must be issued by a state');
      const st = state.states.find((s) => s.id === issuer)!;
      // BİLİM-2: started only where its equipment stands; it may wait in the queue until then.
      const why = researchBlock(st, cmd.op, cmd.tech, cmd.focus) ?? (cmd.op === 'start' ? rigShort(state, st, TECH.get(cmd.tech!)!) : null);
      return why ? fail(why) : ok;
    }
    case 'observe': {
      if (issuer === 'host') return fail('observe must be issued by a state');
      const why = observeBlock(state, state.states.find((s) => s.id === issuer)!, cmd);
      return why ? fail(why) : ok;
    }
    case 'haul': {
      if (issuer === 'host') return fail('haul must be issued by a state');
      const why = haulCheck(state, issuer, cmd);
      return why ? fail(why) : ok;
    }
    case 'final': {
      if (issuer === 'host') return fail('final must be issued by a state');
      const why = finalCheck(state, issuer, cmd);
      return why ? fail(why) : ok;
    }
    case 'setMode':
    case 'setTailings':
    case 'setRecipe':
    case 'setTarget':
    case 'setPowerOrder': {
      if (issuer === 'host') return fail(`${cmd.type} must be issued by a state`);
      const st = state.states.find((s) => s.id === issuer)!;
      if (!colonyOf(st, cmd.bodyId)) return fail(`state ${issuer} has no colony on body ${cmd.bodyId}`);
      if (cmd.type === 'setTarget' && cmd.amount !== null && lockedReason(cmd.material, st) && cmd.amount > 0) return fail(`${cmd.material}: ${lockedReason(cmd.material, st)}`);
      return ok;
    }
    case 'zone': {
      if (issuer === 'host') return fail('zone must be issued by a state');
      const st = state.states.find((s) => s.id === issuer)!;
      const col = colonyOf(st, cmd.bodyId);
      if (!col) return fail(`state ${issuer} has no colony on body ${cmd.bodyId}`);
      const body = findBody(state, cmd.bodyId)!;
      const n = body.sectors.length;
      const z = cmd.op === 'add' ? null : col.zones.find((x) => x.id === cmd.zoneId);
      if (cmd.op !== 'add' && !z) return fail(`zone ${cmd.zoneId} does not exist`);
      if (cmd.op === 'remove') return ok;
      const from = cmd.from ?? z!.from;
      const to = cmd.to ?? z!.to;
      if (from >= n || to >= n) return fail('zone range outside the body');
      if (!rangeSectors(from, to, n).some((i) => body.sectors[i]!.owner === issuer)) return fail('bölge sahip olunan hiçbir sektörü kapsamıyor');
      if (zoneOverlaps(col, n, from, to, cmd.layer ?? z?.layer ?? 'surface', z?.id ?? null)) return fail('bölge başka bir bölgeyle çakışıyor');
      if (cmd.name !== undefined && col.zones.some((x) => x.id !== z?.id && x.name.toLocaleLowerCase('tr') === cmd.name!.trim().toLocaleLowerCase('tr'))) return fail('bu bölge adı kullanılıyor');
      if (col.zones.length >= 32 && cmd.op === 'add') return fail('en fazla 32 bölge');
      return ok;
    }
    case 'setAutoGrid':
      if (issuer === 'host') return fail('setAutoGrid must be issued by a state');
      return ok;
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
    case 'orbit':
      if (issuer !== 'host') applyOrbit(state, issuer, cmd);
      return;
    case 'settle':
      if (issuer !== 'host') applySettle(state, issuer, cmd);
      return;
    case 'mine':
      if (issuer !== 'host') applyMine(state, issuer, cmd);
      return;
    case 'voyage':
      if (issuer !== 'host') applyVoyage(state, issuer, cmd);
      return;
    case 'run':
      if (issuer !== 'host') applyRun(state, issuer, cmd);
      return;
    case 'probe':
      if (issuer !== 'host') applySpace(state, issuer, probeCommand(state, issuer, cmd) as SpaceCommand);
      return;
    case 'space':
      if (issuer !== 'host') applySpace(state, issuer, cmd);
      return;
    case 'moveUnit': {
      const u = state.units.find((x) => x.id === cmd.unitId)!;
      delete u.surveyAt;
      delete u.surveyDeep;
      u.targetAngle = wrapTurns(cmd.targetAngle);
      u.status = 'moving';
      u.stallReason = null;
      u.explore = false;
      u.surveyEnd = -1;
      delete u.autoSurvey;
      return;
    }
    case 'explore': {
      const u = state.units.find((x) => x.id === cmd.unitId)!;
      u.explore = true;
      u.surveyEnd = -1;
      delete u.surveyAt;
      delete u.surveyDeep;
      if (cmd.survey && u.kind === 'scout') u.autoSurvey = true;
      else delete u.autoSurvey;
      if (!autoSurveyHere(state, u)) retargetExplorer(state, u);
      return;
    }
    case 'build': {
      const body = findBody(state, cmd.bodyId)!;
      const sec = body.sectors[cmd.sector]!;
      const st = state.states.find((s) => s.id === issuer)!;
      if (st.life) {
        const p = buildPreview(state, st.id, body.id, sec.index, cmd.building, cmd.layer ?? 'surface', cmd.slot ?? null, { tier: cmd.tier ?? 's' });
        const col = colonyOf(st, body.id)!;
        // KOMPLEKS-1: a surface building is a module of a complex; pylons and underground buildings stay single orders.
        if (p.plan) applyPlan(state, st, col, p.plan);
        else placeOrder(state, col, { kind: 'build', sector: sec.index, layer: cmd.layer ?? 'surface', building: cmd.building, work: p.work, cost: p.cost, zone: null });
        return;
      }
      for (const [res, cost] of Object.entries(buildCost(designOf(state, issuer as Id), cmd.building)) as [Resource, number][]) addRes(st.stock, res, -cost);
      const map = cmd.layer === 'underground' ? sec.undergroundBuildings : sec.buildings;
      map[cmd.building] = (map[cmd.building] ?? 0) + 1;
      return;
    }
    case 'buildComplex': {
      const st = state.states.find((s) => s.id === issuer)!;
      const col = colonyOf(st, cmd.bodyId)!;
      applyPlan(state, st, col, planTemplate(state, st.id, cmd.bodyId, cmd.sector, cmd.template, cmd.slot ?? null));
      return;
    }
    case 'claim':
      placeClaim(state, state.states.find((s) => s.id === issuer)!, cmd.bodyId, cmd.sector);
      return;
    case 'excavate': {
      const body = findBody(state, cmd.bodyId)!;
      const sec = body.sectors[cmd.sector]!;
      const st = state.states.find((s) => s.id === issuer)!;
      if (st.life) {
        const p = excavatePreview(state, st.id, body.id, sec.index, maxUndergroundSlots(sec.undergroundDepthM));
        placeOrder(state, colonyOf(st, body.id)!, { kind: 'excavate', sector: sec.index, layer: 'underground', building: null, work: p.work, cost: p.cost, zone: null });
        return;
      }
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
    case 'research':
      applyResearch(state.states.find((s) => s.id === issuer)!, cmd.op, cmd.tech, cmd.focus);
      return;
    case 'observe':
      applyObserve(state.states.find((s) => s.id === issuer)!, cmd);
      return;
    case 'setLabor': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      col.labor.mode = cmd.mode;
      if (cmd.priority) col.labor.priority = [...cmd.priority];
      if (cmd.shares) col.labor.shares = { food: cmd.shares.food, service: cmd.shares.service, mining: cmd.shares.mining, industry: cmd.shares.industry, build: cmd.shares.build, science: cmd.shares.science };
      return;
    }
    case 'laborLevel': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      const lv = { ...(col.labor.levels ?? {}) };
      if (cmd.level === 'normal') delete lv[cmd.job];
      else lv[cmd.job] = cmd.level;
      if (Object.keys(lv).length) col.labor.levels = lv;
      else delete col.labor.levels;
      return;
    }
    case 'zoneTemplate': {
      const life = state.states.find((s) => s.id === issuer)!.life!;
      const tpls = (life.templates ??= []);
      if (cmd.op === 'delete') {
        life.templates = tpls.filter((x) => x.id !== cmd.templateId);
        if (!life.templates.length) delete life.templates;
        return;
      }
      if (cmd.op === 'save') {
        const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId!)!;
        const z = col.zones.find((x) => x.id === cmd.zoneId)!;
        const n = findBody(state, col.bodyId)!.sectors.length;
        const id = state.nextId++;
        tpls.push({ id, name: cmd.name?.trim() || `${z.name} şablonu`.slice(0, 24), span: rangeSectors(z.from, z.to, n).length, layer: z.layer, kind: z.kind, auto: z.auto, budget: z.budget, plan: { ...z.plan } });
        return;
      }
      const tpl = tpls.find((x) => x.id === cmd.templateId)!;
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId!)!;
      const n = findBody(state, cmd.bodyId!)!.sectors.length;
      const id = state.nextId++;
      col.zones.push({ id, name: zoneName(state, col, id), from: cmd.from!, to: (cmd.from! + tpl.span - 1) % n, layer: tpl.layer, kind: tpl.kind, auto: tpl.auto, budget: tpl.budget, spent: 0, plan: { ...tpl.plan } });
      return;
    }
    case 'setFuelReserve': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      if (cmd.amount === 0) delete col.fuelReserve;
      else col.fuelReserve = cmd.amount;
      return;
    }
    case 'boostLabor': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      if (cmd.job === null) delete col.labor.boost;
      else col.labor.boost = { job: cmd.job, until: state.tick + cmd.hours * 60 };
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
    case 'setAutoGrid': {
      const st = state.states.find((s) => s.id === issuer)!;
      if (cmd.on) delete st.autoGrid;
      else st.autoGrid = false;
      return;
    }
    case 'setController':
      state.states.find((s) => s.id === cmd.stateId)!.controller = cmd.controller;
      return;
    case 'assign':
      applyAssign(state, issuer as Id, cmd);
      return;
    case 'complex': {
      const st = state.states.find((s) => s.id === issuer)!;
      const col = colonyOf(st, cmd.bodyId)!;
      if (cmd.op === 'target') applyTarget(state, cmd.bodyId, cmd.sector, cmd.complex, cmd.res, cmd.fallback === true);
      else if (cmd.op === 'collect') applyCollect(state, cmd.bodyId, cmd.sector, cmd.complex, cmd.src);
      else if (cmd.op === 'toggle') applyToggle(state, cmd.bodyId, cmd.sector, cmd.complex, cmd.module, cmd.on);
      else if (cmd.op === 'remove') applyDemolish(state, col, cmd.sector, cmd.complex, demolishComplexPreview(state, st.id, cmd.bodyId, cmd.sector, cmd.complex, cmd.module), cmd.module);
      else if (cmd.op === 'fit') applyFit(state, col, planFit(state, st.id, cmd.bodyId, { sector: cmd.sector, complex: cmd.complex, module: cmd.module ?? null }, cmd.fit));
      else if (cmd.op === 'role') applyRole(state, col, cmd.sector, cmd.complex, cmd.module, planRole(state, st.id, cmd.bodyId, cmd.sector, cmd.complex, cmd.module, cmd.to));
      else applyPlan(state, st, col, complexPlan(state, st.id, cmd));
      return;
    }
    case 'fitAll':
      applyFit(state, colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!, planFit(state, issuer as Id, cmd.bodyId, { sector: null }, cmd.fit));
      return;
    case 'demolishComplex': {
      // KOMPLEKS-1: one order takes the complex with its modules down when it is finished (they work until then).
      const st = state.states.find((s) => s.id === issuer)!;
      const col = colonyOf(st, cmd.bodyId)!;
      applyDemolish(state, col, cmd.sector, cmd.complex, demolishComplexPreview(state, st.id, cmd.bodyId, cmd.sector, cmd.complex));
      return;
    }
    case 'demolish': {
      const st = state.states.find((s) => s.id === issuer)!;
      const col = colonyOf(st, cmd.bodyId)!;
      const p = demolishPreview(state, st.id, cmd.bodyId, cmd.from, cmd.to, cmd.layer, cmd.building, cmd.count);
      const work = (b: BuildingType, units: number) => Math.max(1, Math.floor((BUILD_WORK[b] * units * DEMOLISH_WORK_PERMILLE) / 1000));
      for (const t of p.targets)
        if (t.modules) for (const m of t.modules) placeOrder(state, col, { kind: 'demolish', sector: t.sector, layer: cmd.layer, building: t.building, work: work(t.building, m.units), cost: {}, zone: null, complex: m.complex, module: m.module, units: m.units });
        else for (let k = 0; k < t.n; k++) placeOrder(state, col, { kind: 'demolish', sector: t.sector, layer: cmd.layer, building: t.building, work: Math.max(1, Math.floor((BUILD_WORK[t.building] * DEMOLISH_WORK_PERMILLE) / 1000)), cost: {}, zone: null });
      return;
    }
    case 'order': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      const i = col.orders.findIndex((o) => o.id === cmd.orderId);
      const o = col.orders[i]!;
      if (cmd.op === 'cancel') cancelOrder(state, col, o.id);
      else if (cmd.op === 'top') col.orders.unshift(...col.orders.splice(i, 1));
      else o.paused = cmd.op === 'pause';
      return;
    }
    case 'vehicle':
      applyVehicle(state, issuer as Id, cmd);
      return;
    case 'scoutTeam':
      applyTeam(state, issuer as Id, cmd, []);
      return;
    case 'survey': {
      const u = state.units.find((x) => x.id === cmd.unitId)!;
      if (cmd.layer === 'underground') u.surveyDeep = true;
      else delete u.surveyDeep;
      u.surveyEnd = state.tick + unitSurveyTicks(state.states.find((x) => x.id === u.owner)!, u);
      u.explore = false;
      return;
    }
    case 'haul':
      applyHaul(state, issuer as Id, cmd);
      return;
    case 'final':
      applyFinal(state, issuer as Id, cmd);
      return;
    case 'setMode': {
      const st = state.states.find((s) => s.id === issuer)!;
      const col = colonyOf(st, cmd.bodyId)!;
      if (cmd.mode === 'full') delete col.mode;
      else col.mode = cmd.mode;
      if (cmd.wish === null) delete col.wish;
      else if (cmd.wish !== undefined) col.wish = cmd.wish;
      return;
    }
    case 'setTailings': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      if (cmd.mode) col.tailings = cmd.mode;
      else delete col.tailings;
      return;
    }
    case 'setRecipe': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      const p = { ...(col.prefer ?? {}) };
      if (cmd.way === null) delete p[cmd.material];
      else p[cmd.material] = cmd.way;
      if (Object.keys(p).length) col.prefer = p;
      else delete col.prefer;
      return;
    }
    case 'setTarget': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      if (cmd.amount === null) delete col.targets[cmd.material];
      else col.targets[cmd.material] = cmd.amount;
      // ENDÜSTRİ-2.1: a target of 0 is kept (it stops a class); before, it was dropped and the default came back.
      col.targets = Object.fromEntries(MATERIALS.filter((m) => col.targets[m] !== undefined).map((m) => [m, col.targets[m]!]));
      // F6.3-CLOSE-03: optional minimum reserve (absent: unchanged; null: cleared).
      if (cmd.reserve !== undefined) {
        const r = { ...(col.reserves ?? {}) };
        if (cmd.reserve === null || cmd.reserve === 0) delete r[cmd.material];
        else r[cmd.material] = cmd.reserve;
        if (Object.keys(r).length) col.reserves = canonicalMats(r);
        else delete col.reserves;
      }
      return;
    }
    case 'setPowerOrder': {
      colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!.powerOrder = [...cmd.order];
      return;
    }
    case 'zone': {
      const col = colonyOf(state.states.find((s) => s.id === issuer)!, cmd.bodyId)!;
      if (cmd.op === 'remove') {
        col.zones = col.zones.filter((z) => z.id !== cmd.zoneId);
        for (const o of col.orders) if (o.zone === cmd.zoneId) o.zone = null;
        return;
      }
      const plan: BuildingMap = {};
      for (const b of BUILDING_TYPES) if (cmd.plan?.[b]) plan[b] = cmd.plan[b];
      if (cmd.op === 'add') {
        const id = state.nextId++;
        col.zones.push({ id, name: cmd.name?.trim() || zoneName(state, col, id), from: cmd.from!, to: cmd.to!, layer: cmd.layer ?? 'surface', kind: cmd.kind!, auto: cmd.auto ?? 'manual', budget: cmd.budget ?? 500, spent: 0, plan });
        return;
      }
      const z = col.zones.find((x) => x.id === cmd.zoneId)!;
      if (cmd.from !== undefined) z.from = cmd.from;
      if (cmd.to !== undefined) z.to = cmd.to;
      if (cmd.layer !== undefined) z.layer = cmd.layer;
      if (cmd.kind !== undefined) z.kind = cmd.kind;
      if (cmd.auto !== undefined) z.auto = cmd.auto;
      if (cmd.budget !== undefined) z.budget = cmd.budget;
      if (cmd.name !== undefined) z.name = cmd.name.trim();
      if (cmd.plan !== undefined) z.plan = plan;
      return;
    }
    case 'spawnMeteor': {
      const composition: ResourceMap = {};
      for (const r of RESOURCES) if (cmd.composition[r]) composition[r] = cmd.composition[r];
      state.meteors.push({ id: state.nextId++, spawnTick: state.tick, x: cmd.x, y: cmd.y, vx: cmd.vx, vy: cmd.vy, massT: cmd.massT, radiusM: cmd.radiusM, composition });
      return;
    }
  }
}
