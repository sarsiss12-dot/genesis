/**
 * Early AI life loop (F3.0-07, GEN-AI-01 partial, KI-0024). AI states (species
 * origin 'ai') take small, sparse, budgeted decisions with exactly the
 * player's tools: every decision is an ordinary command envelope that goes
 * through validateCommand/applyCommand in the tick. The AI reads only its own
 * colonies, its own sectors and what it knows; it gets no free resources and
 * no impossible habitat moves (the command validation enforces both).
 *
 * Each decision round (every AI_PERIOD_TICKS, offset from the life hour) a
 * state may: fix labour back to automatic, switch wild harvest between
 * sustainable/aggressive/restore by its personality, build one food, liquid
 * or housing building it can afford where it is useful, and send an idle
 * scout to explore. F4.0-09: building goes through the shared economic
 * planner (suggestBuild: food, liquid, housing, energy, mining, refining,
 * storage) as work orders; scouts analyse deposits. Personality is derived from the state id (no RNG draw):
 * 'bold' harvests aggressively in a crisis, 'cautious' protects the ground
 * and builds instead. Full strategic AI (expansion, diplomacy, war) is F6/F9.
 */
import { settleNeed, settleSteps } from './aiSettle';
import { sealed } from './larders';
import { handOf } from './stores';
import { hash32 } from './biosphere';
import { validateCommand, type Envelope } from './commands';
import { colonyFlows, colonyOf, fieldsOf, homeColony, type ColonyFlows } from './life';
import { blockedReason, designOf } from './speciesRules';
import { wildFloraCap } from './ecology';
import { findBody } from './orbit';
import { aiClaim, oreAhead, routeDepot, surfaceWay, thinOre } from './claim';
import { buildPreview, isAssayed, lowMark, minableFor, suggestBuild } from './economy';
import { deepScanCmd } from './advice';
import { spaceSteps, stoneNeed, stoneSteps } from './aiSpace';
import { deepStep } from './aiDeep';
import { suggestFit } from './fitOrders';
import { canCrossBuild, closePrereqs, LAB_TYPES, suggestResearch, teamsOf } from './research';
import { isOcean, sectorOf } from './coords';
import { isKnown } from './explore';
import { hasTech } from './researchState';
import { widthNeed } from './complexes';
import { techPath } from './finals';
import { bottlenecks, idleTechs } from './researchNeeds';
import { rigless } from './rigs';
import { moves } from './species';
import { complexAtSlot, freeFoot, macroSlots } from './macro';
import { advised, figuresAt, readyTemplates, REDESIGN, revise } from './design';
import { improve, workReach } from './aiDesign';
import { pieceKey } from './pieces';
import { carrierAdvice, STRAIN_H } from './carriers';
import { bodyBlock, classPass, designIssues, docks, fuelFor, route, SAFETY_PERMILLE, asLook, designs, exploreTarget, facilities, figuresOf, PART, rangeAdvice, rangeCheck, facilityOf, latest, produceBlock, spawnSector, styleOf, usableTemplate, statsOf, vehicleStats, VEHICLE_QUEUE_MAX, VEHICLE_TECH } from './vehicles';
import type { Command } from './commands';
import { VEHICLE_SLOTS, type Blueprint, type Body, type BuildingType, type Colony, type GameState, type Id, type PoliticalState, type Sector, type Unit, type VehicleClass, type VehicleParts, type VehicleStyle } from './types';

export const AI_PERIOD_TICKS = 360;
/** Decisions happen 30 ticks after the life hour, so they act on fresh flows. */
export const AI_OFFSET_TICKS = 30;
/** At most this many commands per AI state per round. */
export const AI_BUDGET = 4;

export type Personality = 'bold' | 'cautious';
export function personalityOf(stateId: Id): Personality {
  return hash32(stateId, 11) % 2 === 0 ? 'bold' : 'cautious';
}

/** F4.0-01 (KI-0026): the state's current controller decides, not the species' origin. */
export function isAiState(_state: GameState, st: PoliticalState): boolean {
  return st.controller === 'ai' && st.life !== null;
}

/** The state a single player leads: the one no AI runs (a save holds no other mark of its player). */
export const soloPlayer = (state: Pick<GameState, 'states'>): Id => (state.states.find((s) => s.controller !== 'ai') ?? state.states[0]!).id;

/** A bio-organic colony with a biological laboratory whose vehicles are not all grown (or in work) yet. */
function growsFleet(state: GameState, st: PoliticalState, col: Colony, body: Body): boolean {
  if (styleOf(st) !== 'biological' || !body.sectors.some((q) => q.owner === st.id && (q.buildings.biolab ?? 0) > 0)) return false;
  return !!col.vehicleOrders?.length || state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id && u.bodyId === body.id && !(u.vehicle && statsOf(u.vehicle.look).holdT)).length < AI_FLEET;
}
function decideColony(state: GameState, st: PoliticalState, f: ColonyFlows, out: Envelope[]): void {
  const issuer = st.id;
  const body = findBody(state, f.bodyId)!;
  const col = st.life!.colonies.find((c) => c.bodyId === f.bodyId)!;
  const d = designOf(state, st.id);
  const persona = personalityOf(st.id);
  const push = (env: Envelope) => {
    if (out.length < AI_BUDGET && validateCommand(state, env).ok) out.push(env);
  };
  // F4.1-02: the automatic allocation keeps the life-safety minimum and one crew; with more
  // orders waiting the AI gives construction a temporary priority (the player's boostLabor
  // command) for one decision period instead of fixed manual shares.
  const waiting = col.orders.filter((o) => !o.paused && o.after === undefined).length;
  if (col.labor.mode !== 'auto') push({ issuer, cmd: { type: 'setLabor', bodyId: f.bodyId, mode: 'auto' } });
  const boosted = col.labor.boost && col.labor.boost.until > state.tick ? col.labor.boost.job : null;
  if (waiting > 1 && boosted !== 'build') push({ issuer, cmd: { type: 'boostLabor', bodyId: f.bodyId, job: 'build', hours: AI_PERIOD_TICKS / 60 } });
  // KOMPLEKS-3 (KI-0057): a small bio-organic colony has no hands left for its laboratory once the plants are manned, idle
  // or not; without them there is no biomass, no bio science and no vehicle. The laboratory goes first until the fleet stands.
  else if (waiting <= 1 && growsFleet(state, st, col, body) && f.staffing.science < 900 && f.foodProd >= f.foodUse && f.liquidProd >= f.liquidUse) {
    if (boosted !== 'science') push({ issuer, cmd: { type: 'boostLabor', bodyId: f.bodyId, job: 'science', hours: AI_PERIOD_TICKS / 60 } });
  } else if (waiting <= 1 && boosted === 'build') push({ issuer, cmd: { type: 'boostLabor', bodyId: f.bodyId, job: null, hours: 1 } });

  // Wild harvest policy.
  const lowFood = f.foodProd < f.foodUse && col.food < f.foodUse * 48;
  for (const sec of body.sectors) {
    if (sec.owner !== issuer || d.metabolism !== 'heterotroph') continue;
    const mode = col.harvest[String(sec.index)] ?? 'sustainable';
    const wcap = wildFloraCap(body, sec, fieldsOf(d, sec));
    if (wcap === 0) continue;
    if (mode === 'aggressive' && (!lowFood || sec.soil < 700)) push({ issuer, cmd: { type: 'setHarvest', bodyId: body.id, sector: sec.index, mode: 'sustainable' } });
    else if (mode === 'sustainable' && sec.soil < 600 && f.staffing.build >= 900) push({ issuer, cmd: { type: 'setHarvest', bodyId: body.id, sector: sec.index, mode: 'restore' } });
    else if (mode === 'restore' && sec.soil >= 900) push({ issuer, cmd: { type: 'setHarvest', bodyId: body.id, sector: sec.index, mode: 'sustainable' } });
    else if (mode === 'sustainable' && lowFood && persona === 'bold' && sec.soil >= 800 && sec.flora * 10 >= wcap * 7) push({ issuer, cmd: { type: 'setHarvest', bodyId: body.id, sector: sec.index, mode: 'aggressive' } });
  }

  // F4.0-09: one building per round through the shared planner (same preview/validation as the
  // player's zones), never while two orders wait: food/liquid, housing, energy, raw materials, refining.
  // F4.1-01: a colony short of food or liquid may keep a third order waiting (food first).
  const short = f.foodProd < f.foodUse || f.liquidProd < f.liquidUse;
  // F5.0-01: a large colony keeps as many orders waiting as it can staff (orderCap grows with population).
  const most = short ? f.orderCap : Math.max(2, f.orderCap - 1);
  let placed = 0;
  if (waiting < most) {
    const sug = suggestBuild(state, st, col, f, body.sectors.filter((s) => s.owner === issuer).map((s) => s.index), 'ai');
    // K2-2: a neighbouring tile only for a reason (building places, a missing raw material), beside the regular order.
    const lack = minableFor(st).filter((r) => handOf(col, r) < lowMark(col, r));
    // KOMPLEKS-2.1: deposits run out and the next one is seldom next door: follow a known one before the stock is gone.
    const thin = thinOre(state, st, col);
    const need = [...new Set([...lack, ...thin])];
    const ahead = oreAhead(state, st, col, thin);
    const grow = aiClaim(state, st, col, f, need, ahead);
    if (grow) push({ issuer, cmd: { type: 'claim', bodyId: body.id, sector: grow.sector } });
    // KOMPLEKS-3.1: the way to it leaves the reach of the depots: one more depot at its end of the own land.
    const base = !grow && ahead !== null ? routeDepot(state, st, col, f, ahead) : undefined;
    if (base !== undefined && base !== null) push({ issuer, cmd: { type: 'build', bodyId: body.id, sector: base, building: 'storage' } });
    // KOMPLEKS-3: no known surface deposit left to walk to (or no way to it): the underground of the own land.
    if (!grow && (ahead === null || base === null)) {
      const deep = deepStep(state, st, col, f, thin);
      if (deep?.cmd) push({ issuer, cmd: deep.cmd });
    }
    if (!('none' in sug)) placed++;
    if (!('none' in sug)) push({ issuer, cmd: { type: 'build', bodyId: body.id, sector: sug.sector, building: sug.building, layer: sug.layer, ...(sug.tier ? { tier: sug.tier } : {}) } });
  }
  // BİLİM-1: equipment for the tightest bottleneck, from what the stores can spare (the question automated zones ask).
  const fit = waiting + placed >= most ? null : suggestFit(state, st, col, f, new Set(body.sectors.filter((s) => s.owner === issuer).map((s) => s.index)));
  if (fit) push({ issuer, cmd: { type: 'complex', bodyId: body.id, sector: fit.where.sector!, op: 'fit', complex: fit.where.complex ?? null, fit: fit.fit, ...(fit.where.module ? { module: fit.where.module } : {}) } });
  // Strategy (deterministic per state): technical production raises refined targets once; conservation keeps raw reserves.
  const strat = strategyOf(st.id);
  const at = (t: number) => Math.floor((t * (col.scale ?? 1000)) / 1000);
  if (Object.keys(col.targets).length === 0) {
    if (strat === 'industry') push({ issuer, cmd: { type: 'setTarget', bodyId: body.id, material: 'components', amount: at(300) } });
    else if (strat === 'conserve') push({ issuer, cmd: { type: 'setTarget', bodyId: body.id, material: 'iron', amount: at(3000) } });
    else push({ issuer, cmd: { type: 'setTarget', bodyId: body.id, material: 'silicate', amount: at(5000) } });
  }
  void d;
}

/** F4.0-09: limited economic personalities (fast growth / conservation / technical production). */
export type Strategy = 'growth' | 'conserve' | 'industry';
export function strategyOf(stateId: Id): Strategy {
  return (['growth', 'conserve', 'industry'] as const)[hash32(stateId, 17) % 3]!;
}

/** Commands the AI states issue this tick (empty except on decision ticks). */
export function aiCommands(state: GameState): Envelope[] {
  // F4.0-01: the first round follows the first processed life hours (never before an hour has elapsed).
  if (state.tick % AI_PERIOD_TICKS !== AI_OFFSET_TICKS || state.tick < AI_PERIOD_TICKS) return [];
  const out: Envelope[] = [];
  for (const st of state.states) {
    if (!isAiState(state, st)) continue;
    const mine: Envelope[] = [];
    // Nothing changes while the commands of a round are chosen: one reading of the hour per colony.
    const read = new Map<Id, ColonyFlows>();
    const flowsOf = (col: Colony) => read.get(col.bodyId) ?? read.set(col.bodyId, colonyFlows(state, st, col)).get(col.bodyId)!;
    for (const col of st.life!.colonies) decideColony(state, st, flowsOf(col), mine);
    const sent = new Set(mine.flatMap((e) => (e.cmd.type === 'assign' && e.cmd.unitId !== undefined ? [e.cmd.unitId] : [])));
    for (const u of state.units) {
      if (mine.length >= AI_BUDGET) break;
      if (sent.has(u.id)) continue;
      if (u.owner === st.id && u.kind === 'scout' && !u.explore && u.status !== 'moving' && u.surveyEnd < 0) {
        // F4.0-03: analyse the deposits where the scout stands if unknown, else explore further.
        const body = findBody(state, u.bodyId)!;
        const sec = Math.min(body.sectors.length - 1, Math.floor(u.angle * body.sectors.length));
        const survey: Envelope = { issuer: st.id, cmd: { type: 'survey', unitId: u.id } };
        const env: Envelope = !isAssayed(st, body.id, sec) && validateCommand(state, survey).ok ? survey : { issuer: st.id, cmd: { type: 'explore', unitId: u.id, survey: true } };
        if (validateCommand(state, env).ok) mine.push(env);
        else {
          // KOMPLEKS-3.1: nothing left to walk to: the team reads the underground of the own ground instead of standing idle.
          const cmd = deepScanCmd(state, st, body, u);
          if (cmd && !mine.some((e) => e.cmd.type === 'assign' && cmd.type === 'assign' && e.cmd.sector === cmd.sector)) mine.push({ issuer: st.id, cmd });
        }
      }
    }
    // F5.0-09: research through the same command as the player: the profile's suggestion, with
    // situational needs (energy short, food short) first; real points only.
    if (st.research && mine.length < AI_BUDGET) {
      const rs = st.research;
      const hours = Math.max(1, Math.floor(state.tick / 60));
      const rate = { bio: Math.ceil(rs.produced.bio / hours), tech: Math.ceil(rs.produced.tech / hours), space: Math.ceil(rs.produced.space / hours) };
      const need = new Set<string>();
      for (const col of st.life!.colonies) {
        if (sealed(state, st, findBody(state, col.bodyId)!)) continue;
        const f = flowsOf(col);
        if (f.foodProd < f.foodUse) ['A_HUSBANDRY', 'A_ECOLOGY'].forEach((x) => need.add(x));
        if (f.liquidProd < f.liquidUse) need.add('A_SOLVENT');
        // F5.1-05: own sectors outside the species' habitat wait for the crossing technology (its chain
        // first): with slower open research a full colony core otherwise stalls (500k land colony, M1).
        const body = findBody(state, col.bodyId)!;
        const d = designOf(state, st.id);
        // KOMPLEKS-3: only once the own habitat has no free slot left; before, the crossing chain of a small colony
        // with plenty of room came before its vehicles for weeks (KI-0057).
        const room = body.sectors.some((q) => q.owner === st.id && blockedReason(d, body, q) === null && freeFoot(body, q, 1) !== null);
        for (const sec of room ? [] : body.sectors) {
          if (sec.owner !== st.id || blockedReason(d, body, sec) === null) continue;
          const medium = isOcean(body, sec) ? 'liquid' : 'land';
          if (canCrossBuild(st, medium)) continue;
          for (const id of closePrereqs(new Set([medium === 'liquid' ? 'A_AQUA_LIFE' : 'A_LAND_LIFE']))) need.add(id);
          break;
        }
      }
      // BİLİM-1: what the colony cannot do without gets its points first, by the player's own order (a held team).
      for (const p of rs.projects) if (need.has(p.tech) !== !!p.lock && mine.length < AI_BUDGET) mine.push({ issuer: st.id, cmd: { type: 'research', op: p.lock ? 'unlock' : 'lock', tech: p.tech } });
      const bench = state.bodies.some((b) => b.sectors.some((q) => q.owner === st.id && LAB_TYPES.some((t) => (q.buildings[t] ?? 0) > 0)));
      // KOMPLEKS-3: the known surface runs thin and no deposit lies ahead: the way underground. After food and room to
      // build, and only with a laboratory: on open research alone its long chain held a full colony back for weeks.
      if (bench && !need.size)
        for (const col of st.life!.colonies) {
          const thin = thinOre(state, st, col);
          const deep = thin.length && !surfaceWay(state, st, col, thin, flowsOf(col)) ? deepStep(state, st, col, flowsOf(col), thin)?.tech : undefined;
          if (deep) for (const id of closePrereqs(new Set([deep]))) if (!hasTech(st, id)) need.add(id);
        }
      // F6.0: after the first week, local vehicles (their chain) once the colony feeds itself.
      // F6.1-03: with geology, so the first scouts carry a sample probe (deposit analysis after the map is known).
      // KOMPLEKS-3: grown vehicles are made of biomass: without its principle the vehicle technology alone gives nothing.
      const fleet = styleOf(st) === 'biological' && (!hasTech(st, VEHICLE_TECH) || !hasTech(st, 'A_BIOMASS')) ? [VEHICLE_TECH, 'A_BIOMASS'] : [VEHICLE_TECH, 'B_GEOLOGY'];
      // A colony without laboratories lives on open research, which slows with every technology learnt: it starts on
      // the first day, before side subjects make the same points last weeks longer.
      if (state.tick >= (bench ? 7 : 1) * 1440 && !need.size && fleet.some((id) => !hasTech(st, id))) for (const id of closePrereqs(new Set(fleet))) if (!hasTech(st, id)) need.add(id);
      // BİLİM-1: then what eases a shortage that exists here (power, raw matter, store room, building sites).
      if (!need.size) for (const b of bottlenecks(state, st, flowsOf)) for (const id of techPath(st, [b.tech])) need.add(id);
      // KOMPLEKS-3: a full complex with free ground beside it waits only for the wider hull.
      if (!need.size) for (const id of closePrereqs(new Set(widthNeed(state, st)))) if (!hasTech(st, id)) need.add(id);
      // ASTEROİT-1: a measured stone at the door is worth the way to it, after everything the ground needs.
      if (!need.size) for (const id of closePrereqs(new Set(stoneNeed(state, st)))) if (!hasTech(st, id)) need.add(id);
      // KOLONİ-1: then a world to settle, for those that want to grow.
      if (!need.size) for (const id of closePrereqs(new Set(settleNeed(state, st, strategyOf(st.id))))) if (!hasTech(st, id)) need.add(id);
      const sim = structuredClone(rs);
      const free = rs.projects.length < teamsOf(rs);
      const idle = free ? idleTechs(state, st) : new Set<string>();
      const barred = free ? rigless(state, st) : new Set<string>();
      for (let k = rs.projects.length; k < teamsOf(rs) && mine.length < AI_BUDGET; k++) {
        const t = suggestResearch(sim, sim.focus, rate, need, idle, barred);
        if (!t) break;
        const env: Envelope = { issuer: st.id, cmd: { type: 'research', op: 'start', tech: t.id } };
        if (!validateCommand(state, env).ok) break;
        mine.push(env);
        sim.projects.push({ tech: t.id, paid: { bio: 0, tech: 0, space: 0 }, paused: false });
      }
    }
    decideVehicles(state, st, mine, sent);
    // UZAY-ARAÇ-1: once a day, after everything the ground needs.
    if (Math.floor(state.tick / AI_PERIOD_TICKS) % (1440 / AI_PERIOD_TICKS) === 2)
      for (const col of st.life!.colonies) {
        const next = mine.length < AI_BUDGET ? [...spaceSteps(state, st, col, flowsOf(col)), ...stoneSteps(state, st, col, flowsOf(col)), ...settleSteps(state, st, col, flowsOf(col), strategyOf(st.id))].find((cmd) => validateCommand(state, { issuer: st.id, cmd }).ok && !(cmd.type === 'build' && mine.some((e) => e.cmd.type === 'build' && e.cmd.bodyId === cmd.bodyId && e.cmd.sector === cmd.sector))) : undefined;
        if (next) mine.push({ issuer: st.id, cmd: next });
      }
    out.push(...mine);
  }
  return out;
}

const waitingFor = (col: { orders: readonly { paused: boolean; after?: Id }[] }) => col.orders.filter((o) => !o.paused && o.after === undefined).length;
/** AI fleet size per colony (scouts only in F6.0). */
export const AI_FLEET = 2;
/** Vehicle classes an AI tries, in order: its own medium first. */
function aiClasses(state: GameState, st: PoliticalState): VehicleClass[] {
  const m = moves(designOf(state, st.id));
  return m.land && m.liquid ? ['land', 'sea', 'sub'] : m.land ? ['land', 'sea'] : ['sub', 'sea', 'land'];
}
/**
 * LOJİSTİK-1 (DEC-0110), 1.1 (DEC-0113): the AI orders the carrier that pays for itself, the one the player is offered in the same
 * place (sim/carriers, carrierAdvice) with the same final order; it pays and waits for it like the player does.
 */
function decideCarriers(state: GameState, st: PoliticalState, col: Colony, issue: (cmd: Command) => boolean): void {
  const body = findBody(state, col.bodyId)!;
  // Asked once a day; every round only where goods already lie because nobody fetches them.
  if ((col.strain ?? 0) < STRAIN_H && Math.floor(state.tick / AI_PERIOD_TICKS) % (1440 / AI_PERIOD_TICKS) !== 1) return;
  const a = carrierAdvice(state, st, body, col, (cls) => facilities(body, st.id, styleOf(st), cls).length > 0);
  // The works come first: they are opened for the scouts, and a class without one waits for them.
  if (!a) return;
  issue({ type: 'final', op: 'add', bodyId: body.id, cls: a.cls, role: 'transport', ...(a.tpl !== 'std' ? { tpl: a.tpl } : {}), count: 1, prio: 1 });
}
/** A sector with a depot (surface or underground). */
const stored = (q: Sector) => (q.buildings.storage ?? 0) + (q.undergroundBuildings.storage ?? 0) > 0;
/**
 * F6.0-06: AI vehicles with the player's commands: one scout design of its
 * medium once the technology is known, a facility if none, at most AI_FLEET
 * scouts per colony from real materials, idle scouts sent to explore and survey.
 */
function decideVehicles(state: GameState, st: PoliticalState, mine: Envelope[], sent: ReadonlySet<Id>): void {
  const book = st.vehicles;
  if (!book || !st.research) return;
  const issue = (cmd: Command): boolean => {
    if (mine.length >= AI_BUDGET) return false;
    // The planner of this round may already take the last slot of that tile.
    if (cmd.type === 'build' && mine.some((e) => e.cmd.type === 'build' && e.cmd.bodyId === cmd.bodyId && e.cmd.sector === cmd.sector)) return false;
    const env: Envelope = { issuer: st.id, cmd };
    if (!validateCommand(state, env).ok) return false;
    mine.push(env);
    return true;
  };
  if (!hasTech(st, VEHICLE_TECH) || (book.style === 'biological' && !hasTech(st, 'A_BIOMASS'))) {
    // KOMPLEKS-3 (KI-0057): a mechanical colony starts with its vehicle works, a bio-organic one has to build the
    // laboratory: once steel is made it comes first, at a depot, and its science shortens the way to the vehicles.
    const col = homeColony(state, st);
    const b = col && findBody(state, col.bodyId);
    if (book.style !== 'biological' || !b || col.orders.length) return;
    const own = b.sectors.filter((q) => q.owner === st.id);
    if (!own.some((q) => (q.buildings.refinery ?? 0) > 0) || own.some((q) => (q.buildings.biolab ?? 0) > 0)) return;
    for (const sec of [...own].sort((x, y) => Number(stored(y)) - Number(stored(x)) || x.index - y.index)) if (issue({ type: 'build', bodyId: b.id, sector: sec.index, building: 'biolab' })) return;
    return;
  }
  for (const col of st.life!.colonies) decideCarriers(state, st, col, issue);
  const main = homeColony(state, st);
  const home = main && findBody(state, main.bodyId);
  // F6.1-03: a class whose facility already stands comes first (an amphibious colony with a
  // coastal biolab builds a sea scout there instead of waiting for a land biolab forever).
  const ready = (cls: VehicleClass) => !!home && facilities(home, st.id, book.style, cls).length > 0;
  const scouts = designs(book).filter((b) => b.role === 'scout' && (!home || !bodyBlock(home, b.cls)));
  // F6.3-CLOSE-02: bounded replanning by work left. A class whose medium holds nothing to explore or
  // assay any more (e.g. a sea scout on a fully mapped sea: surface ships carry no sampler) yields to a
  // class that still has work, through the same design / facility / production commands.
  const hasWork = (cls: VehicleClass) => !home || classWork(state, st, home, cls, book.style);
  // The ready template that suits the home climate (the same list and advice the player's screen shows).
  const fit = (c: VehicleClass) => {
    const list = readyTemplates(state, st, home, c, 'scout');
    const t = list.find((x) => x.id === advised(list))!;
    return { parts: t.parts, tpl: t.id };
  };
  const usable = (c: VehicleClass) => (!home || !bodyBlock(home, c)) && !designIssues(state, st, c, book.style, usableTemplate(state, st, c, 'scout', book.style)).length && (c !== 'air' || !home || !!figuresAt({ parts: fit(c).parts, style: book.style }, home).flight?.ok);
  const readyCls = aiClasses(state, st).find((c) => ready(c) && usable(c) && hasWork(c)) ?? aiClasses(state, st).find((c) => ready(c) && usable(c));
  const working = scouts.filter((b) => hasWork(b.cls));
  if (scouts.length && !working.length) {
    const alt = aiClasses(state, st).find((c) => hasWork(c) && usable(c));
    if (alt) {
      const pick = fit(alt);
      const label = alt === 'land' ? 'Kara' : alt === 'sea' ? 'Deniz' : alt === 'sub' ? 'Derin' : 'Hava';
      if (issue({ type: 'vehicle', op: 'design', name: `${label} gözcüsü`, cls: alt, role: 'scout', ...pick })) return;
    }
  }
  const pool = working.length ? working : scouts;
  const bp = pool.find((b) => ready(b.cls)) ?? (readyCls && hasWork(readyCls) && !pool.some((b) => b.cls === readyCls) ? undefined : pool[0]);
  if (!bp) {
    for (const cls of readyCls ? [readyCls] : aiClasses(state, st)) {
      if (home && bodyBlock(home, cls)) continue;
      if (!usable(cls)) continue;
      const label = cls === 'land' ? 'Kara' : cls === 'sea' ? 'Deniz' : cls === 'sub' ? 'Derin' : 'Hava';
      if (issue({ type: 'vehicle', op: 'design', name: `${label} gözcüsü`, cls, role: 'scout', ...fit(cls) })) return;
    }
    return;
  }
  // F6.1-03: once the sample probe is known, the scout design gets it (a new revision through the player's design command);
  // scouts then retrofit at their facility and survey deposits. ARAÇ-TASARIM-1: the same way a shield follows the climate and
  // another body class follows the stock (design.ts: remembered, looked at again only when one of its reasons changes).
  // ARAÇ-TASARIM-3: what it carries besides its slots stays with it; the drawing board (aiDesign.ts) is asked when nothing else changes.
  const kept = bp.pieces ? { pieces: bp.pieces } : {};
  const better = revise(state, st, main, home, bp);
  if (better && (issue({ type: 'vehicle', op: 'design', bp: bp.id, name: bp.name, cls: bp.cls, role: 'scout', ...better, ...kept }) || issue({ type: 'vehicle', op: 'design', bp: bp.id, name: bp.name, cls: bp.cls, role: 'scout', ...better }))) return;
  if (!better && home && state.tick - bp.tick >= REDESIGN.days * 1440) {
    const own = improve(state, st, main, home, bp, workReach(st, home, bp.cls));
    if (own && issue({ type: 'vehicle', op: 'design', bp: bp.id, name: bp.name, cls: bp.cls, role: 'scout', ...own })) return;
  }
  // F6.1-03: only where the facility can launch the class (a land biolab on land, a sea one at the coast).
  const openWorks = (body: Body, fac: BuildingType, cls: VehicleClass, rank: (q: Sector) => number, worst: number) => {
    for (const sec of [...body.sectors].sort((a, b) => rank(a) - rank(b) || a.index - b.index)) {
      if (sec.owner !== st.id || rank(sec) > worst || spawnSector(body, cls, sec.index) === null) continue;
      if (issue({ type: 'build', bodyId: body.id, sector: sec.index, building: fac })) break;
    }
  };
  for (const col of st.life!.colonies) {
    const body = findBody(state, col.bodyId)!;
    const fac = facilityOf(book.style);
    if (!facilities(body, st.id, book.style, bp.cls).length) {
      const coming = col.orders.find((o) => o.building === fac && o.kind === 'build');
      if (coming) {
        // Its depot is reserved with it, before other work takes the free slot beside it.
        if (coming.layer === 'surface' && !stored(body.sectors[coming.sector]!) && !col.orders.some((o) => o.building === 'storage')) issue({ type: 'build', bodyId: body.id, sector: coming.sector, building: 'storage' });
        continue;
      }
      // KOMPLEKS-1: at a depot first (a new vehicle leaves the works with an empty tank and fills up
      // there), else where a slot stays free for one beside it.
      const slots = (q: Sector) => macroSlots(body, q).filter((v, k) => v.usable && !complexAtSlot(q, k)).length;
      const rank = (q: Sector) => (stored(q) ? 0 : slots(q) >= 2 ? 1 : 2);
      openWorks(body, fac, bp.cls, rank, 2);
      continue;
    }
    // F6.3-CLOSE-02: the fleet cap counts the scouts of this design's class (a second class opened
    // by the replanning above gets its own AI_FLEET; bounded by the classes of the medium).
    // Works without a dock beside them would strand every new vehicle: the depot comes first.
    const works = facilities(body, st.id, book.style, bp.cls);
    if (works.every((w) => !docks(body, st.id, bp.cls, spawnSector(body, bp.cls, w)!).some((q) => q.dist === 0))) {
      if (!col.orders.some((o) => o.building === 'storage')) {
        const beside = works.some((w) => issue({ type: 'build', bodyId: body.id, sector: w, building: 'storage' }));
        // TERRAIN-1: the tiles of the works are full (a laboratory took the last place): a second facility at a standing depot.
        if (!beside && !works.some((w) => buildPreview(state, st.id, body.id, w, 'storage').reason?.startsWith('malzeme')) && !col.orders.some((o) => o.building === fac)) openWorks(body, fac, bp.cls, (q) => (stored(q) ? 0 : 1), 0);
      }
      continue;
    }
    const sameCls = (id: Id) => designs(book).some((d) => d.id === id && d.cls === bp.cls && d.role === 'scout');
    const fleet = state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id && u.bodyId === body.id && u.vehicle?.look.cls === bp.cls && !statsOf(u.vehicle.look).holdT).length + (col.vehicleOrders?.filter((o) => o.kind === 'build' && sameCls(o.bp)).length ?? 0);
    if (fleet < AI_FLEET && (col.vehicleOrders?.length ?? 0) < VEHICLE_QUEUE_MAX && !produceBlock(state, st, col, bp)) issue({ type: 'vehicle', op: 'produce', bodyId: body.id, bp: bp.id });
  }
  for (const u of state.units) {
    if (u.kind !== 'vehicle' || u.owner !== st.id || !u.vehicle || u.vehicle.retrofit || u.status !== 'idle' || u.vehicle.task.kind !== 'idle' || !st.known) continue;
    // KOMPLEKS-3.1: a vehicle analysing a tile stands still with no task; an order now would throw the scan away.
    if (sent.has(u.id) || u.surveyEnd >= 0) continue;
    // LOJİSTİK-1: carriers stay with the transport of their colony (sim/carriers).
    if (statsOf(u.vehicle.look).holdT) continue;
    // A vehicle parked for lack of fuel waits for its stock (the dock refuels it first).
    // KOMPLEKS-3.1: a target beyond its range is no lack of fuel; that vehicle used to stand still for good.
    if (u.vehicle.warn && !u.vehicle.warn.startsWith('hedef menzil')) continue;
    // A revision that only changed the material class is for new vehicles: tearing a sound one apart for it wins nothing.
    const last = latest(book, u.vehicle.bp);
    const parts = u.vehicle.look.parts;
    const lastRev = last && (VEHICLE_SLOTS.some((k) => last.parts[k] !== parts[k]) || pieceKey(last.pieces) !== pieceKey(u.vehicle.look.pieces)) ? last.rev : u.vehicle.rev;
    // F6.1-03: an outdated scout (no probe) retrofits at its facility, or goes back to it first.
    if (lastRev !== u.vehicle.rev) {
      if (issue({ type: 'vehicle', op: 'retrofit', unitId: u.id })) continue;
      const body = findBody(state, u.bodyId)!;
      const cls = u.vehicle.look.cls;
      const here = sectorOf(u.angle, body.sectors.length);
      const spots = facilities(body, st.id, book.style, last && cls === 'air' ? asLook(last) : cls).map((f) => spawnSector(body, last && cls === 'air' ? asLook(last) : cls, f)).filter((x): x is number => x !== null);
      // Not at a facility yet: drive to the nearest one a full tank reaches (once it is there, a failed retrofit just
      // waits for materials), or to a dock on the way; when neither can be reached it goes on working as it is.
      if (spots.includes(here)) continue;
      const cap = statsOf(u.vehicle.look).fuelCap;
      const near = spots.map((x) => ({ x, need: rangeCheck(state, u, x).need })).filter((q) => q.need > 0 && q.need <= cap).sort((a, b) => a.need - b.need || a.x - b.x)[0]?.x;
      const goal = near ?? (spots.length ? forwardDock(state, u, spots[0]!) ?? forwardDock(state, u, spots[0]!, false) : null);
      if (goal !== null && goal !== undefined && goal !== here) {
        issue({ type: 'vehicle', op: 'order', unitIds: [u.id], task: 'move', sector: goal });
        continue;
      }
    }
    if (exploreTarget(state, u, true).sector !== null) {
      if (!issue({ type: 'vehicle', op: 'order', unitIds: [u.id], task: 'explore', survey: true })) break;
      continue;
    }
    // F6.3-02 (KI-0055/0060): nothing left in range. Open the way with the player's own commands:
    // a longer-range revision (real part, retrofit at the facility) and/or a forward depot (a
    // storage order on an own sector toward the target, inside the depot service range: a chain
    // grows one depot at a time). Cooldown: one storage order at a time, at most AI_FORWARD_DEPOTS.
    const adv = rangeAdvice(state, u);
    // Nothing to do from here: one explore order makes the vehicle state its reason (no silent idling).
    const report = () => {
      if (!u.vehicle!.why) issue({ type: 'vehicle', op: 'order', unitIds: [u.id], task: 'explore', survey: true });
    };
    if (!adv) {
      const cmd = deepScanCmd(state, st, findBody(state, u.bodyId)!, u);
      if (cmd && !mine.some((e) => e.cmd.type === 'assign' && cmd.type === 'assign' && e.cmd.sector === cmd.sector) && issue(cmd)) continue;
      report();
      continue;
    }
    // F6.3-CLOSE-02: the cheapest real step first: an existing dock of the class from which the target
    // is in range, reachable with the fuel on board now (the vehicle refuels there and explores on).
    const hop = forwardDock(state, u, adv.target) ?? forwardDock(state, u, adv.target, false);
    if (hop !== null && issue({ type: 'vehicle', op: 'order', unitIds: [u.id], task: 'move', sector: hop })) continue;
    const bpNow = latest(book, u.vehicle.bp);
    // ARAÇ-TASARIM-3: the cheapest way to that target out of the same bounded list (further tanks or the large one); the
    // largest tank as before where none of them covers it.
    const there = findBody(state, u.bodyId)!;
    // One answer for the whole fleet of a design and round, for the field that is left and not for the next step alone, and
    // none again for some days: every revision sends its vehicles back to the works.
    const drawn = !!bpNow && (mine.some((e) => e.cmd.type === 'vehicle' && e.cmd.op === 'design' && e.cmd.bp === bpNow.id) || (!!bpNow.pieces && state.tick - bpNow.tick < REDESIGN.wait * 1440));
    const least = Math.ceil((figuresOf(there, u.vehicle).rangeKm * adv.needCap) / Math.max(1, figuresOf(there, u.vehicle).fuelCap));
    const ask = (km: number) => improve(state, st, colonyOf(st, there.id), there, bpNow!, km, true);
    const reach = bpNow && !drawn && adv.depot === null ? (ask(Math.max(least, workReach(st, there, bpNow.cls))) ?? ask(least)) : null;
    if (bpNow && reach && issue({ type: 'vehicle', op: 'design', bp: bpNow.id, name: bpNow.name, cls: bpNow.cls, role: bpNow.role, ...reach })) continue;
    const bigger = bpNow ? biggerTank(state, st, bpNow) : null;
    if (bpNow && !drawn && bigger && adv.depot === null && issue({ type: 'vehicle', op: 'design', bp: bpNow.id, name: bpNow.name, cls: bpNow.cls, role: bpNow.role, parts: bigger, ...(bpNow.mats ? { mats: bpNow.mats } : {}), ...(bpNow.pieces ? { pieces: bpNow.pieces } : {}) })) continue;
    const body = findBody(state, u.bodyId)!;
    const col = colonyOf(st, body.id);
    const at = adv.depot ?? adv.step;
    if (at === null) {
      // K2-2: no own ground further out: one outpost toward the target, a depot can follow there.
      const grow = col && waitingFor(col) < 2 && !mine.some((e) => e.cmd.type === 'claim') ? aiClaim(state, st, col, colonyFlows(state, st, col), [], adv.target) : null;
      if (grow && issue({ type: 'claim', bodyId: body.id, sector: grow.sector })) continue;
      report();
    }
    if (!col || at === null || col.orders.some((o) => o.building === 'storage')) continue;
    // F6.3-CLOSE-02: the cap counts forward depots (sectors holding only storage and grid nodes), not
    // the colony's ordinary stores (a starter colony with 4 stores never built a single forward depot).
    const stores = body.sectors.reduce((a, q) => a + (q.owner === st.id && (q.buildings.storage ?? 0) > 0 && Object.entries(q.buildings).every(([k, x]) => !x || k === 'storage' || k === 'pylon') ? 1 : 0), 0);
    if (stores >= AI_FORWARD_DEPOTS) {
      report();
      continue;
    }
    // The depot's dock needs the grid: queue the pylon chain first (real orders, each validated).
    for (const x of adv.gridPath) if (!col.orders.some((o) => o.building === 'pylon' && o.sector === x)) issue({ type: 'build', bodyId: body.id, sector: x, building: 'pylon' });
    issue({ type: 'build', bodyId: body.id, sector: at, building: 'storage' });
  }
}
/**
 * F6.3-CLOSE-02: does a vehicle class still have scouting work on a body for this state: a sector of
 * its medium not yet known, or (when its scout template carries a sampler and assays are known) not
 * yet assayed. Reachability and range are left to the per-vehicle target search.
 */
export function classWork(state: GameState, st: PoliticalState, body: Body, cls: VehicleClass, style: VehicleStyle): boolean {
  const pass = classPass(body, cls);
  const sampler = !!st.assayed && vehicleStats(usableTemplate(state, st, cls, 'scout', style)).sampler;
  for (let i = 0; i < body.sectors.length; i++) {
    if (!pass(i)) continue;
    if (!isKnown(st, body.id, i) || (sampler && !isAssayed(st, body.id, i))) return true;
  }
  return false;
}
/**
 * F6.3-CLOSE-02: a dock (other than where the vehicle stands) from which `target` is within a full
 * tank there and back to a dock, and which the vehicle reaches with its fuel now (safety margin kept).
 * Nearest such dock to the target; null: none. With `inRange` false: the reachable dock nearest the
 * target that is nearer to it than the vehicle (the next link of a depot chain to stand on).
 */
export function forwardDock(state: GameState, u: Unit, target: number, inRange = true): number | null {
  const body = findBody(state, u.bodyId)!;
  const v = u.vehicle!;
  const n = body.sectors.length;
  const s = figuresOf(body, v);
  const here = sectorOf(u.angle, n);
  const pass = classPass(body, v);
  let best: { sector: number; dist: number } | null = null;
  for (const d of docks(body, u.owner, v, here)) {
    if (d.sector === here || Math.ceil((fuelFor(body, s.burn100, d.dist) * SAFETY_PERMILLE) / 1000) > v.fuel) continue;
    const r = route(n, d.sector, target, pass);
    if (!r) continue;
    if (inRange) {
      const back = docks(body, u.owner, v, target)[0];
      if (!back || Math.ceil((fuelFor(body, s.burn100, r.dist + back.dist) * SAFETY_PERMILLE) / 1000) > s.fuelCap) continue;
    } else {
      // Otherwise only a dock strictly nearer the target than the vehicle is (a chain moves forward).
      const fromHere = route(n, here, target, pass);
      if (!fromHere || r.dist >= fromHere.dist) continue;
    }
    if (!best || r.dist < best.dist) best = { sector: d.sector, dist: r.dist };
  }
  return best?.sector ?? null;
}
/** F6.3-02: forward depots (storage buildings) an AI colony builds for its scouts at most. */
export const AI_FORWARD_DEPOTS = 4;
/** A valid revision of a design with the largest usable tank of its style and class (null: none bigger). */
function biggerTank(state: GameState, st: PoliticalState, bp: Blueprint): VehicleParts | null {
  const cur = PART.get(bp.parts.tank ?? '')?.cap ?? 0;
  let best: { id: string; cap: number } | null = null;
  for (const p of PART.values()) {
    if (p.slot !== 'tank' || p.style !== bp.style || !p.classes.includes(bp.cls) || (p.cargoT ?? 0) > 0 || (p.cap ?? 0) <= cur) continue;
    if (!best || (p.cap ?? 0) > best.cap) best = { id: p.id, cap: p.cap ?? 0 };
  }
  if (!best) return null;
  const parts = { ...bp.parts, tank: best.id };
  return designIssues(state, st, bp.cls, bp.style, parts).length ? null : parts;
}
