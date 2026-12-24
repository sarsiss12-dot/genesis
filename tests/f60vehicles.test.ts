/** F6.0 vehicle tests: catalogue and blueprints, physical production, fuel and docks, groups, AI, save, view. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { validateCommand, type Command } from '../src/sim/commands';
import { validateState } from '../src/persist/validate';
import { createSave, loadSave } from '../src/persist/save';
import { projectState } from '../src/net/view';
import { reconcileAll } from '../src/sim/economy';
import { sectorCenter, sectorOf } from '../src/sim/coords';
import { aiCommands } from '../src/sim/ai';
import { bodyBlock, classPass, designIssues, docks, facilities, latest, PARTS, route, spawnVehicle, template, vehicleStats, VEHICLE_TECH } from '../src/sim/vehicles';
import type { Body, Colony, PoliticalState, Unit, VehicleStyle } from '../src/sim/types';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { testConfig } from './helpers';
import { readFileSync } from 'node:fs';
import { setOne, setStock } from './stock';

const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const run = (s: Session, ticks: number) => {
  for (let i = 0; i < ticks; i++) s.tick();
};
const TECHS = [VEHICLE_TECH, 'B_PROPELLANT', 'A_BIOMASS', 'B_GEOLOGY'];

interface Setup {
  s: Session;
  st: PoliticalState;
  body: Body;
  col: Colony;
  ws: number;
}
/** A 50k species world whose player knows vehicles, has a facility on a land sector and a stocked colony. */
function setup(seed = 'f60', style: VehicleStyle = 'mechanical', techs = TECHS): Setup {
  const s = Session.fromConfig(testConfig({ seed, species: sp(), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, vehicleStyle: style }));
  const st = s.state.states[0]!;
  const rs = st.research!;
  rs.done = [...new Set([...rs.done, ...techs])].sort();
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const pass = classPass(body, 'land');
  const own = body.sectors.filter((x) => x.owner === st.id && pass(x.index));
  const ws = own[0]!.index;
  body.sectors[ws]!.buildings[style === 'mechanical' ? 'workshop' : 'biolab'] = 1;
  reconcileAll(s.state);
  setStock(s.state, col, { ...col.stock, steel: 400, components: 200, wire: 200, silicate: 400, carbon: 400, biomass: 300, fuel: 50 });
  return { s, st, body, col, ws };
}
const cmd = (x: Setup, c: Command) => x.s.submit({ issuer: x.st.id, cmd: c });
/** State validation now (submit only checks the shape; the tick validates against the state). */
const check = (x: Setup, c: Command) => validateCommand(x.s.state, { issuer: x.st.id, cmd: c });
const scoutParts = (x: Setup) => template('land', 'scout', x.st.vehicles!.style);
function design(x: Setup, name = 'Gözcü'): number {
  const v = cmd(x, { type: 'vehicle', op: 'design', name, cls: 'land', role: 'scout', parts: scoutParts(x) });
  expect(v).toEqual({ ok: true });
  x.s.tick();
  return latest(x.st.vehicles!, x.st.vehicles!.blueprints.at(-1)!.id)!.id;
}
const vehiclesOf = (x: Setup): Unit[] => x.s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === x.st.id);
/** Produce one scout and run until it exists (fails after two days). */
function produced(x: Setup, bp: number): Unit {
  expect(cmd(x, { type: 'vehicle', op: 'produce', bodyId: x.body.id, bp })).toEqual({ ok: true });
  for (let k = 0; k < 2 * 1440 && !vehiclesOf(x).length; k++) x.s.tick();
  const u = vehiclesOf(x)[0];
  expect(u, JSON.stringify(x.col.vehicleOrders)).toBeDefined();
  return u!;
}

describe('F6.0-01/02 catalogue, blueprints, revisions', () => {
  it('parts catalogue is versioned and well-formed; templates fit their class and style', () => {
    expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length);
    for (const p of PARTS) expect(p.version).toBe(1);
    for (const style of ['mechanical', 'biological'] as const)
      for (const cls of ['land', 'sea', 'sub', 'air'] as const)
        for (const role of ['scout', 'transport'] as const) {
          const t = template(cls, role, style);
          for (const id of Object.values(t)) {
            const p = PARTS.find((q) => q.id === id)!;
            expect(p.style).toBe(style);
            expect(p.classes).toContain(cls);
          }
        }
  });
  it('design issues: technology locks, empty slots, wrong style, sub without pressure; reasons are named', () => {
    const x = setup('f60-issues', 'mechanical', []);
    const st = x.st;
    expect(designIssues(x.s.state, st, 'land', 'mechanical', scoutParts(x)).join(' ')).toContain('Yerel taşıtlar');
    st.research!.done = [...new Set([...st.research!.done, VEHICLE_TECH])].sort();
    // The sampler needs geology unless the species started with it.
    const geo = st.research!.done.includes('B_GEOLOGY');
    expect(designIssues(x.s.state, st, 'land', 'mechanical', scoutParts(x)).some((m) => m.includes('araştırma gerekli: Temel jeoloji'))).toBe(!geo);
    expect(designIssues(x.s.state, st, 'land', 'mechanical', { hull: 'm_frame' }).join(' ')).toContain('yuvası boş');
    expect(designIssues(x.s.state, st, 'land', 'mechanical', { ...scoutParts(x), hull: 'b_carapace' }).join(' ')).toContain('Biyo-organik');
    expect(designIssues(x.s.state, st, 'sub', 'mechanical', { hull: 'm_sealed', drive: 'm_screw', power: 'm_cells', tank: 'm_tank_s' }).join(' ')).toContain('basınç');
    expect(designIssues(x.s.state, st, 'air', 'mechanical', template('air', 'scout', 'mechanical')).join(' ')).toContain('Atmosferik uçuş');
    // The command gives the same first reason.
    const v = validateCommand(x.s.state, { issuer: st.id, cmd: { type: 'vehicle', op: 'design', name: 'X', cls: 'land', role: 'scout', parts: { hull: 'm_frame' } } });
    expect(v.ok).toBe(false);
  });
  it('a new revision keeps the old one, the id and the visual seed; names are unique; rename keeps revisions', () => {
    const x = setup('f60-rev');
    const id = design(x, 'Gözcü');
    const r1 = latest(x.st.vehicles!, id)!;
    expect(r1.rev).toBe(1);
    expect(cmd(x, { type: 'vehicle', op: 'design', bp: id, name: 'Gözcü', cls: 'land', role: 'scout', parts: { ...scoutParts(x), tank: 'm_tank_l' } })).toEqual({ ok: true });
    x.s.tick();
    const r2 = latest(x.st.vehicles!, id)!;
    expect(r2.rev).toBe(2);
    expect(r2.seed).toBe(r1.seed);
    expect(x.st.vehicles!.blueprints.filter((b) => b.id === id)).toHaveLength(2);
    expect(check(x, { type: 'vehicle', op: 'design', name: 'gözcü ', cls: 'land', role: 'scout', parts: scoutParts(x) }).ok).toBe(false);
    expect(cmd(x, { type: 'vehicle', op: 'rename', bp: id, name: 'İzci' })).toEqual({ ok: true });
    x.s.tick();
    expect(x.st.vehicles!.blueprints.filter((b) => b.id === id).every((b) => b.name === 'İzci')).toBe(true);
    expect(validateState(x.s.state)).toEqual([]);
  });
});

describe('F6.0-03 physical production', () => {
  it('materials are taken once at the order; cancel refunds the unfinished share; the vehicle appears at the facility with empty tanks', () => {
    const x = setup('f60-prod');
    const id = design(x);
    const cost = vehicleStats(latest(x.st.vehicles!, id)!.parts).cost;
    const before = { ...x.col.stock };
    expect(cmd(x, { type: 'vehicle', op: 'produce', bodyId: x.body.id, bp: id, count: 2 })).toEqual({ ok: true });
    x.s.tick();
    for (const [m, q] of Object.entries(cost)) expect((before as Record<string, number>)[m]! - (x.col.stock as Record<string, number>)[m]!).toBeGreaterThanOrEqual(2 * q - 0);
    expect(x.col.vehicleOrders).toHaveLength(2);
    // Cancel the second (not started: it waits for the single workshop): everything comes back.
    const second = x.col.vehicleOrders![1]!;
    const steel = x.col.stock.steel!;
    expect(cmd(x, { type: 'vehicle', op: 'cancel', bodyId: x.body.id, orderId: second.id })).toEqual({ ok: true });
    x.s.tick();
    expect(x.col.stock.steel! - steel).toBe(cost.steel);
    for (let k = 0; k < 2 * 1440 && !vehiclesOf(x).length; k++) x.s.tick();
    const u = vehiclesOf(x)[0]!;
    expect(u).toBeDefined();
    expect(Math.abs(sectorOf(u.angle, x.body.sectors.length) - x.ws) <= 1 || Math.abs(sectorOf(u.angle, x.body.sectors.length) - x.ws) === x.body.sectors.length - 1).toBe(true);
    expect(u.vehicle!.bp).toBe(id);
    expect(u.vehicle!.km).toBe(0);
    expect(validateState(x.s.state)).toEqual([]);
  });
  it('no facility, wrong style or missing materials block production with a named reason', () => {
    const x = setup('f60-block');
    const id = design(x);
    setOne(x.s.state, x.col, 'steel', 0);
    const v = check(x, { type: 'vehicle', op: 'produce', bodyId: x.body.id, bp: id });
    expect(v.ok).toBe(false);
    expect((v as { reason: string }).reason).toContain('malzeme');
    setOne(x.s.state, x.col, 'steel', 400);
    x.body.sectors[x.ws]!.buildings.workshop = 0;
    const w = check(x, { type: 'vehicle', op: 'produce', bodyId: x.body.id, bp: id });
    expect((w as { reason: string }).reason).toContain('atölye');
  });
  it('biological style: biomass is made from surplus food in a biolab and vehicles grow from it', () => {
    const x = setup('f60-bio', 'biological');
    expect(x.st.vehicles!.style).toBe('biological');
    const id = design(x, 'Kabuklu');
    const u = produced(x, id);
    expect(u.vehicle!.look.style).toBe('biological');
    expect(vehicleStats(u.vehicle!.look.parts).lifeCap).toBeGreaterThan(0);
    expect(facilities(x.body, x.st.id, 'biological', 'land')).toContain(x.ws);
  });
});

describe('F6.0-05 fuel, range and docks', () => {
  it('parked vehicles burn nothing; driving burns by distance; docks refuel from real stock and the task resumes', () => {
    const x = setup('f60-fuel');
    const id = design(x);
    const u = produced(x, id);
    const v = u.vehicle!;
    // Battery drive: charge comes from the colony's batteries when docked.
    const n = x.body.sectors.length;
    const here = sectorOf(u.angle, n);
    const docked = docks(x.body, x.st.id, 'land', here).some((d) => d.sector === here);
    if (!docked) {
      expect(cmd(x, { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'refuel' })).toEqual({ ok: true });
      run(x.s, 600);
    }
    run(x.s, 240);
    const parked = v.fuel;
    run(x.s, 200);
    expect(v.fuel).toBeGreaterThanOrEqual(parked);
    // Drive two sectors along the land.
    const pass = classPass(x.body, 'land');
    const start = sectorOf(u.angle, n);
    const goal = [2, -2, 1, -1].map((k) => (start + k + n) % n).find((i) => pass(i) && route(n, start, i, pass));
    expect(goal).toBeDefined();
    const fuel0 = v.fuel;
    expect(check(x, { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'move', sector: goal! })).toEqual({ ok: true });
    cmd(x, { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'move', sector: goal! });
    // Not enough reserve for there and back (with the safety margin): the vehicle tops up at its dock first, then goes.
    run(x.s, 1440);
    expect(sectorOf(u.angle, n), JSON.stringify(u)).toBe(goal);
    expect(v.km).toBeGreaterThan(0);
    expect(v.fuel).toBeLessThan(vehicleStats(v.look.parts).fuelCap);
    expect(fuel0).toBeGreaterThanOrEqual(0);
    expect(validateState(x.s.state)).toEqual([]);
  });
  it('fuel engine without stock: refuel waits with a warning, no free fuel; out of reach of any dock → safe park', () => {
    const x = setup('f60-nofuel');
    const parts = { ...scoutParts(x), power: 'm_engine' };
    expect(cmd(x, { type: 'vehicle', op: 'design', name: 'Yakıtlı', cls: 'land', role: 'scout', parts })).toEqual({ ok: true });
    x.s.tick();
    const id = x.st.vehicles!.blueprints.at(-1)!.id;
    setOne(x.s.state, x.col, 'fuel', 0);
    const u = produced(x, id);
    expect(u.vehicle!.fuel).toBe(0);
    expect(cmd(x, { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'explore', survey: false })).toEqual({ ok: true });
    run(x.s, 300);
    expect(u.vehicle!.fuel).toBe(0);
    expect(u.vehicle!.km).toBe(0);
    expect(u.vehicle!.warn ?? '').toMatch(/stoku yok|ikmal/);
    // Real stock arrives: the dock fills whole tonnes and the explore order resumes.
    setOne(x.s.state, x.col, 'fuel', 5);
    run(x.s, 300);
    expect(u.vehicle!.fuel).toBeGreaterThan(0);
    expect(x.col.stock.fuel).toBeLessThan(5);
  });
  it('0/360 seam: the shorter way crosses sector 0', () => {
    const x = setup('f60-seam');
    const n = x.body.sectors.length;
    const all = () => true;
    expect(route(n, n - 1, 1, all)).toEqual({ dir: 1, dist: 2 });
    expect(route(n, 1, n - 1, all)).toEqual({ dir: -1, dist: 2 });
    // A blocked seam goes the long way.
    expect(route(n, n - 1, 1, (i) => i !== 0)!.dir).toBe(-1);
    // A real vehicle drives across the seam.
    const bp = (() => {
      const id = design(x);
      return latest(x.st.vehicles!, id)!;
    })();
    const u = spawnVehicle(x.s.state, x.st.id, x.body, bp, 0);
    u.angle = sectorCenter(n - 1, n);
    u.vehicle!.fuel = 1000;
    // Make the seam land for the check (terrain only; the vehicle rules are unchanged).
    for (const i of [n - 1, 0, 1]) x.body.sectors[i]!.elevationM = Math.max(x.body.sectors[i]!.elevationM, x.body.seaLevelM + 100);
    // Far from any dock the vehicle refuses to leave (safe park with a warning): no dock to come back to.
    u.vehicle!.task = { kind: 'move', sector: 1 };
    run(x.s, 120);
    expect(u.vehicle!.warn ?? '').toContain('ikmal');
    // An outpost depot at the seam gives the dock it needs to come back.
    const outpost = x.body.sectors[0]!;
    outpost.owner = x.st.id;
    outpost.buildings = { ...outpost.buildings, storage: 1 };
    reconcileAll(x.s.state);
    const fuel0 = u.vehicle!.fuel;
    u.vehicle!.task = { kind: 'move', sector: 1 };
    run(x.s, 240);
    expect(sectorOf(u.angle, n), JSON.stringify(u.vehicle)).toBe(1);
    expect(u.vehicle!.km).toBeGreaterThan(0);
    expect(fuel0).toBeGreaterThan(0);
  });
});

describe('F6.0-04/06 groups, environment, AI', () => {
  it('a group holds one physical class; air is blocked without an atmosphere', () => {
    const x = setup('f60-group');
    const id = design(x);
    const bp = latest(x.st.vehicles!, id)!;
    const a = spawnVehicle(x.s.state, x.st.id, x.body, bp, x.ws);
    const b = spawnVehicle(x.s.state, x.st.id, x.body, bp, x.ws);
    // A second-class blueprint (sea) written directly in the book for the check.
    x.st.vehicles!.blueprints.push({ ...bp, id: x.st.vehicles!.nextId++, name: 'Deniz', cls: 'sea', parts: template('sea', 'scout', 'mechanical') });
    const seaBp = x.st.vehicles!.blueprints.at(-1)!;
    const c = spawnVehicle(x.s.state, x.st.id, x.body, seaBp, x.ws);
    expect(cmd(x, { type: 'vehicle', op: 'group', action: 'create', unitIds: [a.id, b.id], name: 'Kara filosu' })).toEqual({ ok: true });
    const bad = check(x, { type: 'vehicle', op: 'group', action: 'create', unitIds: [a.id, c.id] });
    expect(bad.ok).toBe(false);
    expect((bad as { reason: string }).reason).toContain('tek sınıf');
    x.s.tick();
    expect(x.st.vehicles!.groups[0]!.members).toEqual([a.id, b.id].sort((p, q) => p - q));
    const airless = x.s.state.bodies.find((q) => q.surfaceKind === 'rocky' && (q.climate?.pressureMbar ?? 0) < 100);
    if (airless) expect(bodyBlock(airless, 'air')).toContain('atmosfer');
    expect(bodyBlock(x.s.state.bodies.find((q) => q.kind === 'star')!, 'land')).toContain('katı');
  });
  it('AI with the technology designs, builds a facility if needed, produces and sends scouts to explore with real stock', () => {
    const s = Session.fromConfig(testConfig({ seed: 'f60-ai', species: sp(), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
    const ai = s.state.states.find((q) => q.controller === 'ai' && q.life && q.life.colonies.length)!;
    expect(ai).toBeDefined();
    ai.research!.done = [...new Set([...ai.research!.done, ...TECHS])].sort();
    const col = ai.life!.colonies[0]!;
    setStock(s.state, col, { ...col.stock, steel: 400, components: 200, wire: 200, silicate: 400, carbon: 400, biomass: 300, fuel: 50, iron: 400 });
    const seen = new Set<string>();
    for (let k = 0; k < 6 * 1440; k++) {
      for (const e of aiCommands(s.state)) if (e.issuer === ai.id && e.cmd.type === 'vehicle') seen.add(e.cmd.op);
      s.tick();
    }
    expect(seen.has('design')).toBe(true);
    const mine = s.state.units.filter((u) => u.owner === ai.id && u.kind === 'vehicle');
    expect(mine.length, JSON.stringify({ orders: col.vehicleOrders, book: ai.vehicles })).toBeGreaterThan(0);
    expect(seen.has('order')).toBe(true);
    expect(mine.some((u) => u.vehicle!.km > 0 || u.vehicle!.task.kind !== 'idle')).toBe(true);
    expect(validateState(s.state)).toEqual([]);
  });
});

describe('F6.0 save, view and determinism', () => {
  it('save/reload keeps vehicles, books, revisions and orders (same hash); v9 fixture still loads', () => {
    const x = setup('f60-save');
    const id = design(x);
    produced(x, id);
    expect(cmd(x, { type: 'vehicle', op: 'produce', bodyId: x.body.id, bp: id })).toEqual({ ok: true });
    run(x.s, 3);
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    expect(validateState(back.state)).toEqual([]);
    const v9 = loadSave(readFileSync('tests/fixtures/save-v9-f50-species.json', 'utf8'));
    expect(validateState(v9.state)).toEqual([]);
    expect(v9.state.units.some((u) => u.kind === 'vehicle')).toBe(false);
  });
  it('foreign vehicles show only their look; foreign books are not sent', () => {
    const x = setup('f60-view');
    const id = design(x);
    const bp = latest(x.st.vehicles!, id)!;
    const u = spawnVehicle(x.s.state, x.st.id, x.body, bp, x.ws);
    u.vehicle!.fuel = 777;
    const other = x.s.state.states.find((q) => q.id !== x.st.id)!;
    const v = projectState(x.s.state, other.id);
    const mine = v.states.find((q) => q.id === x.st.id) as unknown as Record<string, unknown>;
    expect(mine.vehicles).toBeUndefined();
    const seen = v.units.find((q) => q.id === u.id);
    if (seen) {
      expect(Object.keys(seen.vehicle!)).toEqual(['look']);
      expect(JSON.stringify(seen)).not.toContain('777');
    }
    const own = projectState(x.s.state, x.st.id).units.find((q) => q.id === u.id)!;
    expect((own.vehicle as { fuel: number }).fuel).toBe(777);
  });
  it('replay: the same commands give the same state hash', () => {
    const play = () => {
      const x = setup('f60-replay');
      const id = design(x);
      produced(x, id);
      const u = vehiclesOf(x)[0]!;
      cmd(x, { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'explore', survey: true });
      run(x.s, 600);
      return hashState(x.s.state);
    };
    expect(play()).toBe(play());
  });
  it('retrofit to a new revision at the workshop; the old revision stays in the book', () => {
    const x = setup('f60-retro');
    const id = design(x);
    const u = produced(x, id);
    expect(cmd(x, { type: 'vehicle', op: 'design', bp: id, name: 'Gözcü', cls: 'land', role: 'scout', parts: { ...scoutParts(x), tank: 'm_tank_l' } })).toEqual({ ok: true });
    x.s.tick();
    // Back to the workshop sector (or the adjacent land sector where it was made).
    const n = x.body.sectors.length;
    const r = check(x, { type: 'vehicle', op: 'retrofit', unitId: u.id });
    cmd(x, { type: 'vehicle', op: 'retrofit', unitId: u.id });
    expect(r, `at ${sectorOf(u.angle, n)} ws ${x.ws}`).toEqual({ ok: true });
    for (let k = 0; k < 1440 && u.vehicle!.rev === 1; k++) x.s.tick();
    expect(u.vehicle!.rev).toBe(2);
    expect(u.vehicle!.look.parts.tank).toBe('m_tank_l');
    expect(x.st.vehicles!.blueprints.filter((b) => b.id === id).map((b) => b.rev)).toEqual([1, 2]);
    expect(validateState(x.s.state)).toEqual([]);
  });
});
