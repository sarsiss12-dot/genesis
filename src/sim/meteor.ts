/**
 * Meteor motion, swept collision and impact application (F0-07).
 *
 * APPROXIMATIONS (DEC-0007): meteors fly in straight lines (no gravity); within
 * one tick a body's motion is treated as linear; craters scale with cbrt(E).
 */
import { clampDeep } from './fits';
import { project, removeUnits, unitsIn } from './macro';
import { attachSediment } from './veins';
import { designOf, populationLoss } from './speciesRules';
import { addRes } from './commands';
import { AIRBURST_DAMAGE, AIRBURST_MAX_ENERGY_J, CRATER_K, EFFECT_RADIUS_FACTOR, METEOR_TYPES, RETAINED_PERMILLE, SECONDS_PER_DAY, METEOR_MAX_AGE_TICKS, SYSTEM_BOUNDARY_KM, TICK_SECONDS, craterDepthKm, SLOT_DEPTH_M, type MeteorType } from './constants';
import { sectorOf, worldToSurface } from './coords';
import { TAU, atan2Turns, cbrt, cosTurns, sinTurns, turnDiff, wrapTurns } from './dmath';
import type { TickEvent } from './events';
import { bodyPositions, rotationAt, timeAt, type Vec2 } from './orbit';
import { nextFloat, nextRange } from './rng';
import { damageOrders } from './economy';
import { BUILDING_TYPES, RESOURCES, type Body, type BuildingMap, type BuildingType, type GameState, type ImpactKind, type ImpactRecord, type Meteor, type ResourceMap, type Sector } from './types';

/**
 * First contact parameter s in [0, 1] of a point moving linearly from r0 to r1
 * (relative to a circle's centre) with a circle of radius R, or null.
 * Works for any speed: the whole segment is tested, so nothing tunnels.
 */
export function sweptCircleHit(r0: Vec2, r1: Vec2, R: number): number | null {
  const c = r0.x * r0.x + r0.y * r0.y - R * R;
  if (c <= 0) return 0;
  const dx = r1.x - r0.x;
  const dy = r1.y - r0.y;
  const a = dx * dx + dy * dy;
  if (a === 0) return null;
  const b = 2 * (r0.x * dx + r0.y * dy);
  if (b >= 0) return null; // moving away and starting outside
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  let s = (2 * c) / (-b + Math.sqrt(disc)); // numerically stable smaller root
  // Two Newton steps on |r0 + s d|^2 - R^2 evaluated around the contact point
  // reduce cancellation error for very long segments.
  for (let i = 0; i < 2; i++) {
    const px = r0.x + s * dx;
    const py = r0.y + s * dy;
    const f = px * px + py * py - R * R;
    const fp = 2 * (px * dx + py * dy);
    if (fp >= 0) break;
    s -= f / fp;
  }
  if (s < 0) s = 0;
  return s <= 1 ? s : null;
}

interface Contact {
  body: Body;
  s: number;
  kind: ImpactKind;
  worldAngle: number;
  speedKmS: number;
}

function contactKind(body: Body, m: Meteor, speedKmS: number): { kind: ImpactKind; radiusKm: number } {
  if (body.kind === 'star') return { kind: 'star', radiusKm: body.radiusKm };
  const energyJ = 0.5 * m.massT * 1000 * (speedKmS * 1000) * (speedKmS * 1000);
  if (body.atmosphereKm > 0 && m.radiusM < body.airburstRadiusM && energyJ < AIRBURST_MAX_ENERGY_J) return { kind: 'airburst', radiusKm: body.radiusKm + body.atmosphereKm };
  if (body.surfaceKind === 'gas') return { kind: 'absorbed', radiusKm: body.radiusKm };
  return { kind: 'impact', radiusKm: body.radiusKm };
}

export function processMeteors(state: GameState, events: TickEvent[]): void {
  if (state.meteors.length === 0) return;
  const t0 = timeAt(state.tick);
  const p0 = bodyPositions(state.bodies, t0);
  const p1 = bodyPositions(state.bodies, timeAt(state.tick + 1));
  for (const m of [...state.meteors]) {
    const m1 = { x: m.x + m.vx * TICK_SECONDS, y: m.y + m.vy * TICK_SECONDS };
    let best: Contact | null = null;
    for (const body of state.bodies) {
      const c0 = p0.get(body.id)!;
      const c1 = p1.get(body.id)!;
      const r0 = { x: m.x - c0.x, y: m.y - c0.y };
      const r1 = { x: m1.x - c1.x, y: m1.y - c1.y };
      const dx = r1.x - r0.x;
      const dy = r1.y - r0.y;
      const speedKmS = Math.sqrt(dx * dx + dy * dy) / TICK_SECONDS;
      const { kind, radiusKm } = contactKind(body, m, speedKmS);
      const s = sweptCircleHit(r0, r1, radiusKm);
      if (s === null || (best && s >= best.s)) continue; // ties keep the lower body id
      const rc = { x: r0.x + s * dx, y: r0.y + s * dy };
      best = { body, s, kind, worldAngle: atan2Turns(rc.y, rc.x), speedKmS };
    }
    if (best) {
      const t = t0 + best.s * TICK_SECONDS;
      const angle = best.kind === 'star' ? best.worldAngle : worldToSurface(best.body, best.worldAngle, t);
      const rec = applyImpact(state, { meteorId: m.id, bodyId: best.body.id, kind: best.kind, angle, speedKmS: best.speedKmS, tickFraction: best.s });
      events.push({ type: 'impact', meteorId: m.id, bodyId: rec.bodyId, sector: rec.sector, kind: rec.kind });
      continue;
    }
    m.x = m1.x;
    m.y = m1.y;
    if (Math.abs(m.x) > SYSTEM_BOUNDARY_KM || Math.abs(m.y) > SYSTEM_BOUNDARY_KM || state.tick - m.spawnTick >= METEOR_MAX_AGE_TICKS) {
      state.meteors = state.meteors.filter((x) => x.id !== m.id);
      events.push({ type: 'meteorDespawned', meteorId: m.id });
    }
  }
}

/** Integral over [u, v] of the tent function max(0, 1 - |x|/E). */
function tentIntegral(u: number, v: number, E: number): number {
  const lo = Math.max(u, -E);
  const hi = Math.min(v, E);
  if (hi <= lo) return 0;
  const F = (x: number) => x - (x * Math.abs(x)) / (2 * E);
  return F(hi) - F(lo);
}

function boxOverlap(u: number, v: number, r: number): number {
  return Math.max(0, Math.min(v, r) - Math.max(u, -r));
}

/**
 * Average effect intensity (tent falloff, radius effectKm) and crater coverage
 * (box, radius craterKm) for each sector, as permille. Handles wrap-around.
 */
export function sectorFootprint(body: Body, angle: number, effectKm: number, craterKm: number): { index: number; severity: number; cover: number }[] {
  const n = body.sectors.length;
  const C = TAU * body.radiusKm;
  const E = Math.min(effectKm, C / 2);
  const r = Math.min(craterKm, C / 2);
  const L = C / n;
  const out: { index: number; severity: number; cover: number }[] = [];
  for (let i = 0; i < n; i++) {
    const rel = turnDiff(i / n, angle) * C;
    let sev = 0;
    let cov = 0;
    for (const shift of [-C, 0, C]) {
      sev += tentIntegral(rel + shift, rel + shift + L, E);
      cov += boxOverlap(rel + shift, rel + shift + L, r);
    }
    const severity = Math.min(1000, Math.floor((sev / L) * 1000));
    const cover = Math.min(1000, Math.floor((cov / L) * 1000));
    if (severity > 0 || cover > 0) out.push({ index: i, severity, cover });
  }
  return out;
}

export interface ImpactInput {
  meteorId: number;
  bodyId: number;
  kind: ImpactKind;
  /** Surface-frame angle (world-frame for stars). */
  angle: number;
  speedKmS: number;
  tickFraction: number;
}

function insertById<T extends { id: number }>(arr: T[], item: T): void {
  let i = arr.length;
  while (i > 0 && arr[i - 1]!.id > item.id) i--;
  arr.splice(i, 0, item);
}

/**
 * Apply one meteor's impact exactly once: effects on sectors, persistent
 * crater, composition-dependent deposit, exposure of buried deposits and a
 * ledger record. Throws if this meteor was already applied or is unknown.
 */
export function applyImpact(state: GameState, input: ImpactInput): ImpactRecord {
  if (state.impacts.some((r) => r.id === input.meteorId)) throw new Error(`impact for meteor ${input.meteorId} already applied`);
  const m = state.meteors.find((x) => x.id === input.meteorId);
  if (!m) throw new Error(`meteor ${input.meteorId} not found`);
  const body = state.bodies.find((b) => b.id === input.bodyId);
  if (!body) throw new Error(`body ${input.bodyId} not found`);

  const v = input.speedKmS * 1000;
  const energyJ = 0.5 * m.massT * 1000 * v * v;
  const rec: ImpactRecord = {
    id: m.id,
    tick: state.tick,
    tickFraction: input.tickFraction,
    kind: input.kind,
    bodyId: body.id,
    sector: body.kind === 'star' ? -1 : sectorOf(input.angle, body.sectors.length),
    angle: input.angle,
    massT: m.massT,
    speedKmS: input.speedKmS,
    energyJ,
    craterId: null,
    deposited: {},
    vaporizedT: m.massT,
    exposed: {},
    populationLost: 0,
    buildingsLost: {},
    affectedSectors: [],
  };

  if (input.kind === 'airburst') {
    const sec = body.sectors[rec.sector]!;
    sec.damage = Math.min(1000, sec.damage + AIRBURST_DAMAGE);
    rec.affectedSectors = [sec.index];
  } else if (input.kind === 'impact') {
    const craterKm = Math.min(CRATER_K * cbrt(energyJ), body.radiusKm);
    const depthM = Math.floor(craterDepthKm(craterKm) * 1000);
    const lostB: BuildingMap = {};
    for (const f of sectorFootprint(body, input.angle, craterKm * EFFECT_RADIUS_FACTOR, craterKm)) {
      const sec = body.sectors[f.index]!;
      if (f.severity > 0) {
        const pl = populationLoss(sec.population, f.severity, designOf(state, sec.owner));
        sec.population -= pl;
        rec.populationLost += pl;
        // KOMPLEKS-1: losses hit the modules (switched-off ones too); the counts follow them.
        const types = sec.macro ? BUILDING_TYPES.filter((t) => t === 'pylon' ? sec.buildings.pylon : unitsIn(sec, t)) : (Object.keys(sec.buildings) as BuildingType[]);
        for (const type of types) {
          const inMods = sec.macro !== undefined && type !== 'pylon';
          const count = inMods ? unitsIn(sec, type) : sec.buildings[type]!;
          const lost = Math.floor((count * f.severity) / 1000);
          if (lost > 0) {
            if (inMods) removeUnits(sec, type, lost);
            else {
              sec.buildings[type] = count - lost;
              if (sec.buildings[type] === 0) delete sec.buildings[type];
            }
            lostB[type] = (lostB[type] ?? 0) + lost;
          }
        }
        if (sec.macro) project(sec);
        sec.damage = Math.min(1000, sec.damage + f.severity);
        // F4.0-06: work in progress in the sector loses progress (species worlds only; classic has no orders).
        damageOrders(state, body, f.index, f.severity);
      }
      if (f.cover > 0) {
        sec.elevationM -= Math.floor((depthM * f.cover) / 1000);
        collapseSlots(sec, Math.floor((depthM * f.cover) / 1000), lostB);
        if (depthM > sec.undergroundDepthM) {
          // Exposure moves buried material to the surface; nothing is created.
          for (const res of RESOURCES) {
            const moved = Math.floor(((sec.underground[res] ?? 0) * f.cover) / 1000);
            if (moved > 0) {
              addRes(sec.underground, res, -moved);
              addRes(sec.surface, res, moved);
              addRes(rec.exposed, res, moved);
            }
          }
        }
      }
      rec.affectedSectors.push(f.index);
    }
    rec.buildingsLost = lostB;
    // Deposit: only what the meteor actually contains (no automatic rare loot).
    const retained = Math.floor((m.massT * RETAINED_PERMILLE) / 1000);
    const target = body.sectors[rec.sector]!;
    let deposited = 0;
    for (const res of RESOURCES) {
      const ppm = m.composition[res] ?? 0;
      const amt = Math.floor((retained * ppm) / 1_000_000);
      if (amt > 0) {
        addRes(target.surface, res, amt);
        // F5.1-04: sediment joins a neighbouring vein or starts one.
        if (body.veins || state.states.some((x) => x.life)) attachSediment(state, body, target.index, res);
        addRes(rec.deposited, res, amt);
        deposited += amt;
      }
    }
    rec.vaporizedT = m.massT - deposited;
    const craterId = state.nextId++;
    body.craters.push({ id: craterId, meteorId: m.id, tick: state.tick, angle: input.angle, radiusKm: craterKm, depthM });
    rec.craterId = craterId;
  }
  // 'star' and 'absorbed': the meteor is vaporised/absorbed, no surface effects.

  insertById(state.impacts, rec);
  state.meteors = state.meteors.filter((x) => x.id !== m.id);
  return rec;
}

/** Composition of a preset meteor type (copy). */
export function compositionOf(type: MeteorType): ResourceMap {
  return { ...METEOR_TYPES[type] };
}

/** Radius (m) of a meteor of `massT` tonnes and density 3000 kg/m^3. */
export function meteorRadiusM(massT: number): number {
  return cbrt((3 * massT * 1000) / (4 * 3.141592653589793 * 3000));
}

/**
 * Build a meteor on a straight course that reaches `body` (relative motion)
 * from `distanceKm` away, approaching from world angle `approach` with lateral
 * offset `offsetKm` (|offset| < radius hits). Uses the body's motion over the
 * current tick so the relative path is linear.
 */
export function aimedMeteor(state: GameState, bodyId: number, opts: { distanceKm: number; speedKmS: number; approach: number; offsetKm: number; massT: number; type: MeteorType }) {
  const t0 = timeAt(state.tick);
  const pA = bodyPositions(state.bodies, t0).get(bodyId)!;
  const pB = bodyPositions(state.bodies, t0 + TICK_SECONDS).get(bodyId)!;
  const bv = { x: (pB.x - pA.x) / TICK_SECONDS, y: (pB.y - pA.y) / TICK_SECONDS };
  const ux = cosTurns(opts.approach);
  const uy = sinTurns(opts.approach);
  return {
    x: pA.x + ux * opts.distanceKm - uy * opts.offsetKm,
    y: pA.y + uy * opts.distanceKm + ux * opts.offsetKm,
    vx: bv.x - ux * opts.speedKmS,
    vy: bv.y - uy * opts.speedKmS,
    massT: opts.massT,
    radiusM: meteorRadiusM(opts.massT),
    composition: compositionOf(opts.type),
  };
}

/** Seeded random meteor spawner (config.meteorsPerDay). */
export function spawnRandomMeteors(state: GameState, events: TickEvent[]): void {
  const rate = state.config.meteorsPerDay;
  if (rate <= 0) return;
  if (nextFloat(state.rng) >= (rate * TICK_SECONDS) / SECONDS_PER_DAY) return;
  const targets = state.bodies.filter((b) => b.kind === 'planet' || b.kind === 'moon');
  const target = targets[Math.floor(nextFloat(state.rng) * targets.length)]!;
  const u = nextFloat(state.rng);
  const massT = 10 + Math.floor(1e7 * u * u * u * u);
  const roll = nextFloat(state.rng);
  const type: MeteorType = roll < 0.75 ? 'stony' : roll < 0.92 ? 'carbonaceous' : 'iron';
  const spec = aimedMeteor(state, target.id, {
    distanceKm: 2e5 + target.radiusKm * 20,
    speedKmS: nextRange(state.rng, 11, 40),
    approach: nextFloat(state.rng),
    offsetKm: nextRange(state.rng, -2, 2) * target.radiusKm,
    massT,
    type,
  });
  const id = state.nextId++;
  state.meteors.push({ id, spawnTick: state.tick, ...spec });
  events.push({ type: 'meteorSpawned', meteorId: id });
}

/**
 * Scenario helper: spawn command parameters for a head-on meteor that strikes
 * `bodyId` at surface angle `surfaceAngle` (used by the demo UI and tests).
 */
export function strikeSpec(state: GameState, bodyId: number, surfaceAngle: number, o: { massT: number; speedKmS: number; distanceKm?: number; type: MeteorType }) {
  const body = state.bodies.find((b) => b.id === bodyId)!;
  const dist = o.distanceKm ?? body.radiusKm + o.speedKmS * TICK_SECONDS * 20;
  const tHit = timeAt(state.tick) + (dist - body.radiusKm) / o.speedKmS;
  const approach = wrapTurns(surfaceAngle + rotationAt(body, tHit));
  return aimedMeteor(state, bodyId, { distanceKm: dist, speedKmS: o.speedKmS, approach, offsetKm: 0, massT: o.massT, type: o.type });
}

/**
 * Underground slots inside the crater's excavated depth collapse (F1.0-03).
 * Slots are dug top-down, so a crater of effective depth d removes the top
 * floor(d / SLOT_DEPTH_M) slots; buildings beyond the remaining capacity are
 * lost in a fixed type order (deterministic) and counted with other losses.
 */
export function collapseSlots(sec: Sector, effectiveDepthM: number, lost: BuildingMap): void {
  const gone = Math.min(sec.excavatedSlots, Math.floor(effectiveDepthM / SLOT_DEPTH_M));
  if (gone <= 0) return;
  sec.excavatedSlots -= gone;
  let used = Object.values(sec.undergroundBuildings).reduce((a, b) => a + b, 0);
  for (const type of BUILDING_TYPES) {
    if (used <= sec.excavatedSlots) break;
    const have = sec.undergroundBuildings[type] ?? 0;
    const take = Math.min(have, used - sec.excavatedSlots);
    if (take > 0) {
      if (have - take === 0) delete sec.undergroundBuildings[type];
      else sec.undergroundBuildings[type] = have - take;
      lost[type] = (lost[type] ?? 0) + take;
      used -= take;
    }
  }
  clampDeep(sec);
}
