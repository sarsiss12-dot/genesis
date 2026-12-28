/** UZAY-ARAÇ-1 A: closed-form coasting, electricity, the yard's contract, orders under a running clock and measured results. */
import { describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command } from '../src/sim/commands';
import { isOcean } from '../src/sim/coords';
import { canonicalHash } from '../src/sim/canonical';
import { coast } from '../src/sim/kepler';
import { newComplex, newModule, project } from '../src/sim/macro';
import { probeEnvironment, stepProbe } from '../src/sim/probeFlight';
import { closePrereqs } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { sightFn } from '../src/sim/sight';
import { flightOrbit, powerMode, powerReport, stepFlight, type FlightEnvironment, type Spaceflight } from '../src/sim/spaceflight';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { onHand, put, tileStore } from '../src/sim/stores';
import type { Material } from '../src/sim/types';
import { PROBE_COST } from '../src/sim/yard';
import { testConfig } from './helpers';

const GM = 398_600;
const env: FlightEnvironment = { gm: GM, surfaceKm: 6371, atmosphereTopKm: 6471 };
const circ = (r: number, k = 1): Spaceflight => ({ position: { x: r, y: 0 }, velocity: { x: 0, y: k * Math.sqrt(GM / r) }, dryKg: 6000, fuelKg: 5000 });
/** Reference: RK4 in half-second steps, written here and not in the game. */
function reference(p0: { x: number; y: number }, v0: { x: number; y: number }, seconds: number, h = 0.5) {
  let s = [p0.x, p0.y, v0.x, v0.y] as number[];
  const f = (q: number[]) => { const r3 = Math.hypot(q[0]!, q[1]!) ** 3; return [q[2]!, q[3]!, (-GM * q[0]!) / r3, (-GM * q[1]!) / r3]; };
  const at = (a: number[], b: number[], k: number) => a.map((x, i) => x + b[i]! * k);
  for (let n = Math.round(seconds / h); n > 0; n--) {
    const a = f(s), b = f(at(s, a, h / 2)), c = f(at(s, b, h / 2)), d = f(at(s, c, h));
    s = s.map((x, i) => x + (h / 6) * (a[i]! + 2 * b[i]! + 2 * c[i]! + d[i]!));
  }
  return s;
}

describe('UZA1-01 closed-form coasting', () => {
  it.each([['circular', 1], ['eccentric', 1.25], ['falling apsis', 0.97], ['hyperbolic', 1.6]] as const)('%s motion agrees with a fine integration', (_n, k) => {
    const s = circ(7200, k);
    const end = coast(s.position, s.velocity, GM, 5400)!;
    const [x, y, vx, vy] = reference(s.position, s.velocity, 5400);
    expect(Math.hypot(end.position.x - x!, end.position.y - y!)).toBeLessThan(1e-4);
    expect(Math.hypot(end.velocity.x - vx!, end.velocity.y - vy!)).toBeLessThan(1e-7);
    const back = coast(end.position, end.velocity, GM, -5400)!;
    expect(Math.hypot(back.position.x - 7200, back.position.y)).toBeLessThan(1e-6);
  });

  it('keeps an eccentric orbit for 120 days of single minutes, without spending propellant', () => {
    let s: Spaceflight = circ(7200, 1.2);
    const before = flightOrbit(s, GM)!;
    for (let i = 0; i < 120 * 1440; i++) s = stepFlight(s, env)!;
    const after = flightOrbit(s, GM)!;
    expect(Math.abs(after.periapsisKm - before.periapsisKm)).toBeLessThan(1e-5);
    expect(Math.abs(after.apoapsisKm! - before.apoapsisKm!)).toBeLessThan(1e-4);
    const once = coast(circ(7200, 1.2).position, circ(7200, 1.2).velocity, GM, 120 * 86400)!;
    expect(Math.hypot(once.position.x - s.position.x, once.position.y - s.position.y)).toBeLessThan(0.05);
    expect(s.fuelKg).toBe(5000);
  });

  it('still integrates and crashes a craft whose way leads into the ground', () => {
    let s: Spaceflight | null = circ(6900, 0.8);
    for (let i = 0; i < 200 && s && !s.impact; i++) s = stepFlight(s, env);
    expect(s?.impact).toBe(true);
    expect(Math.hypot(s!.position.x, s!.position.y)).toBeCloseTo(6371, 6);
  });
});

describe('UZA1-01 electricity', () => {
  it('foretells the day the battery ends, sleeps before it and keeps the orbit after it', () => {
    let s: Spaceflight = { ...circ(7200), powerWh: 8000 };
    const report = powerReport(s, 0)!;
    expect(report).toMatchObject({ mode: 'normal', outW: 3.6 });
    // 7200 Wh awake at 3.6 W and the last tenth asleep at 1.2 W.
    expect(report.days).toBeCloseTo((7200 / 3.6 + 800 / 1.2) / 24, 9);
    let slept = -1;
    let flat = -1;
    for (let i = 0; i < 130 * 1440 && flat < 0; i++) {
      s = stepFlight(s, env)!;
      if (slept < 0 && powerMode(s) === 'safe') slept = i;
      if (powerMode(s) === 'flat') flat = i;
    }
    expect(slept / 1440).toBeCloseTo(83.33, 1);
    expect(flat / 1440).toBeCloseTo(report.days!, 1);
    const orbit = flightOrbit(s, GM)!;
    expect(orbit.eccentricity).toBeLessThan(1e-9);
    expect(stepFlight(s, { ...env, inputW: 50 })!.powerWh).toBeGreaterThan(0);
  });
});

/** Declared fixture: technology, stores, power and a facility are given; every order and hour after it is ordinary play. */
function yard(pad = true) {
  const s = Session.fromConfig(testConfig({ species: structuredClone(DEFAULT_SPECIES), seed: 'k21', demoAssets: false, startPopulation: 500_000, stateCount: 1 }));
  const st = s.state.states[0]!;
  st.research!.done = closePrereqs(new Set([...st.research!.done, 'C_ORBIT']));
  st.research!.granted = [...st.research!.done];
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const own = body.sectors.filter((q) => q.owner === st.id && !isOcean(body, q));
  const at = own.find((q) => !q.macro?.length)!;
  const industry = newComplex(s.state, body, at, 'industry', [0, 1], true);
  industry.modules.push(newModule(body, at, s.state.nextId++, 'workshop', 's', 1));
  if (pad) industry.modules.push(newModule(body, at, s.state.nextId++, 'launchpad', 's', 1));
  const power = newComplex(s.state, body, at, 'energy', [1, 1], true);
  power.modules.push(newModule(body, at, s.state.nextId++, 'geothermal', 'l', 1), newModule(body, at, s.state.nextId++, 'geothermal', 'l', 1));
  project(at);
  const store = tileStore(st, body, col, at.index);
  for (const [m, t] of Object.entries(PROBE_COST)) put(col, store, m as Material, t * 2);
  const send = (cmd: Command) => s.submit({ issuer: st.id, cmd });
  const base = { type: 'space' as const, bodyId: body.id };
  const other = own.find((q) => q.index !== at.index)!;
  return { s, st, col, body, at, other, send, base };
}
const total = (col: Parameters<typeof onHand>[0]) => { const h = onHand(col); return { steel: h.steel ?? 0, components: h.components ?? 0, fuel: h.fuel ?? 0 }; };

describe('UZA1-01 the yard', () => {
  it('takes nothing before the craft is whole, and lets an order go at any time', () => {
    const y = yard();
    expect(y.send({ ...y.base, op: 'build', sector: y.at.index }).ok).toBe(true);
    y.s.run(120);
    const o = y.col.yard!.orders[0]!;
    expect(o.work).toBeGreaterThan(0);
    expect(o.rate).toBeGreaterThan(0);
    const fuel = y.col.stores.reduce((a, q) => a + (q.stock.fuel ?? 0), 0);
    expect(fuel).toBeGreaterThanOrEqual(134);
    y.send({ ...y.base, op: 'cancel', order: o.id });
    y.s.tick();
    expect(y.col.yard).toBeUndefined();
    expect(validateCommand(y.s.state, { issuer: y.st.id, cmd: { ...y.base, op: 'cancel', order: o.id } })).toMatchObject({ ok: false });
  });

  it('a finished craft outlives its pad and workshop: it waits, blocks nothing, moves, launches elsewhere or is taken apart', () => {
    const y = yard();
    y.send({ ...y.base, op: 'build', sector: y.at.index });
    for (let h = 0; h < 72 && !y.col.yard?.ready.length; h++) y.s.run(60);
    const craft = y.col.yard!.ready[0]!;
    y.at.macro = y.at.macro!.filter((c) => c.family !== 'industry');
    project(y.at);
    y.s.run(120);
    expect(y.col.yard!.ready).toHaveLength(1);
    expect(validateCommand(y.s.state, { issuer: y.st.id, cmd: { ...y.base, op: 'launch', craft: craft.id } })).toMatchObject({ ok: false, reason: expect.stringMatching(/rampa/) });
    // Another order is free to start: the ready craft holds no bench.
    expect(validateCommand(y.s.state, { issuer: y.st.id, cmd: { ...y.base, op: 'build', sector: y.at.index } })).toMatchObject({ ok: false, reason: expect.stringMatching(/atölye yok/) });
    expect(y.send({ ...y.base, op: 'move', craft: craft.id, sector: y.other.index }).ok).toBe(true);
    y.s.tick();
    expect(craft.move?.to ?? y.col.yard!.ready[0]!.move?.to).toBe(y.other.index);
    expect(validateCommand(y.s.state, { issuer: y.st.id, cmd: { ...y.base, op: 'scrap', craft: craft.id } })).toMatchObject({ ok: false, reason: expect.stringMatching(/taşınıyor/) });
    for (let h = 0; h < 200 && y.col.yard!.ready[0]!.move; h++) y.s.run(60);
    expect(y.col.yard!.ready[0]!.sector).toBe(y.other.index);
    const before = total(y.col);
    y.send({ ...y.base, op: 'scrap', craft: craft.id });
    // Accepted twice into the queue, done once.
    y.send({ ...y.base, op: 'scrap', craft: craft.id });
    const events = y.s.tick();
    expect(events.filter((e) => e.type === 'commandApplied' && e.commandType === 'space')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'commandRejected' && e.commandType === 'space')).toHaveLength(1);
    const after = total(y.col);
    // 60 % of the hull, all of the propellant that is still in it.
    expect([after.steel - before.steel, after.components - before.components, after.fuel - before.fuel]).toEqual([3, 0, 67]);
    expect(y.col.yard).toBeUndefined();
  });

  it('refuses the orders of others and unknown ids alike', () => {
    const y = yard();
    for (const cmd of [{ ...y.base, op: 'scrap', craft: 999999 }, { ...y.base, op: 'launch', craft: 1 }, { ...y.base, op: 'cancel', order: 5 }] as Command[])
      expect(validateCommand(y.s.state, { issuer: y.st.id, cmd }).ok).toBe(false);
    expect(validateCommand(y.s.state, { issuer: 'host', cmd: { ...y.base, op: 'build', sector: y.at.index } }).ok).toBe(false);
    expect(validateCommand(y.s.state, { issuer: y.st.id, cmd: { ...y.base, op: 'fly' } as unknown as Command }).ok).toBe(false);
  });

  it('carries a v27 order and a finished probe over with work, propellant and place', () => {
    const y = yard();
    for (const [work, launch] of [[555, false], [1200, true]] as const) {
      const old = JSON.parse(createSave(y.s.state, [])) as { version: number; state: { schema: number; states: { life: { colonies: Record<string, unknown>[] } }[] }; stateHash?: string };
      old.version = 27;
      old.state.schema = 27;
      old.state.states[0]!.life.colonies[0]!.probeOrder = { sector: y.at.index, work, wait: 'bekliyor', ...(launch ? { launch: true } : {}) };
      const { state, migratedFrom } = loadSave(JSON.stringify({ ...old, stateHash: canonicalHash(old.state) }));
      expect(migratedFrom).toBe(27);
      const col = state.states[0]!.life!.colonies[0]!;
      expect('probeOrder' in col).toBe(false);
      if (launch) expect(col.yard).toMatchObject({ orders: [], ready: [{ sector: y.at.index, fuelKg: 67_000, launch: true }] });
      else expect(col.yard).toMatchObject({ orders: [{ sector: y.at.index, work: 555, need: 1200, wait: 'bekliyor' }], ready: [] });
      expect(validateState(state)).toEqual([]);
    }
  });
});

/** Declared fixture: a craft already in orbit; what follows are ordinary orders. */
function orbiting(extra: Partial<Spaceflight> = {}) {
  const y = yard();
  const e = probeEnvironment(y.body);
  const r = y.body.radiusKm + 450;
  const id = y.s.state.nextId++;
  y.s.state.units.push({ id, owner: y.st.id, bodyId: y.body.id, kind: 'satellite', layer: 'orbit', angle: 0, altitudeKm: 450, speed: 0, orbitPeriodS: 0, status: 'moving', stallReason: null, explore: false, surveyEnd: -1, targetAngle: null, spaceflight: { position: { x: r, y: 0 }, velocity: { x: 0, y: Math.sqrt(e.gm / r) }, dryKg: 6000, fuelKg: 6000, powerWh: 8000, ...extra } });
  return { ...y, id, env: e, craft: () => y.s.state.units.find((u) => u.id === id)!.spaceflight! };
}

describe('UZA1-01 orders and what came of them', () => {
  it('a plan agreed to while the clock runs is worked out anew and accepted within what was agreed', () => {
    const o = orbiting();
    const plan = { type: 'orbit' as const, unitId: o.id, atTick: o.s.state.tick, op: 'altitude' as const, altitudeKm: 720 };
    o.s.run(7);
    expect(validateCommand(o.s.state, { issuer: o.st.id, cmd: plan })).toMatchObject({ ok: false });
    expect(validateCommand(o.s.state, { issuer: o.st.id, cmd: { ...plan, maxKg: 5 } })).toMatchObject({ ok: false, reason: expect.stringMatching(/pahalandı/) });
    expect(o.send({ ...plan, maxKg: 700 }).ok).toBe(true);
    o.s.run(1);
    expect(o.craft().order).toMatchObject({ op: 'altitude', targetKm: 720 });
    let ended: unknown;
    for (let i = 0; i < 400 && !ended; i++) ended = o.s.tick().find((e) => e.type === 'flightResult');
    const c = o.craft();
    expect(ended).toMatchObject({ outcome: 'done', targetKm: 720 });
    const orbit = flightOrbit(c, o.env.gm)!;
    // The recorded result is the orbit the craft really has.
    expect(c.result!.periKm).toBeCloseTo(orbit.periapsisKm - o.body.radiusKm, 3);
    expect(c.result!.apoKm).toBeCloseTo(orbit.apoapsisKm! - o.body.radiusKm, 3);
    expect(Math.abs(c.result!.periKm! - 720)).toBeLessThan(40);
    expect(c.result!.usedKg).toBeCloseTo(6000 - c.fuelKg, 6);
    expect(c.result!.dvKms).toBeGreaterThan(0.1);
    expect(loadSave(createSave(o.s.state, [])).state.units.find((u) => u.id === o.id)!.spaceflight).toEqual(c);
  });

  it('a plan too old, cancelled or crashed never counts as done', () => {
    const o = orbiting();
    const cmd = { type: 'orbit' as const, unitId: o.id, atTick: 0, op: 'altitude' as const, altitudeKm: 720, maxKg: 5000 };
    o.s.run(121);
    expect(validateCommand(o.s.state, { issuer: o.st.id, cmd })).toMatchObject({ ok: false, reason: expect.stringMatching(/saati değişti/) });
    o.send({ ...cmd, atTick: o.s.state.tick });
    o.s.run(5);
    const mid = o.craft();
    o.send({ type: 'orbit', unitId: o.id, atTick: o.s.state.tick, op: 'cancel' });
    o.s.run(1);
    expect(o.craft().result).toMatchObject({ outcome: 'cancelled' });
    expect(o.craft().fuelKg).toBe(mid.fuelKg);
    expect(o.craft().plan).toBeUndefined();
    const lost = orbiting({ velocity: { x: 0, y: 5 }, order: { op: 'altitude', targetKm: 450, tick: 0, fuelKg: 6000 }, plan: { targetAltitudeKm: 450, waitS: 14000, second: { direction: { x: 0, y: 1 }, thrustN: 1e5, exhaustKms: 5, remainingS: 10 } } });
    for (let i = 0; i < 200 && !lost.craft().impact; i++) lost.s.tick();
    expect(lost.craft()).toMatchObject({ impact: true, result: { outcome: 'lost' } });
  });

  it('a sleeping craft sees nothing but obeys; a flat one flies on and does neither', () => {
    const far = (powerWh: number) => {
      const o = orbiting({ powerWh });
      const rule = sightFn(o.s.state, o.st.id);
      const seen = o.body.sectors.filter((q) => rule.live(o.body.id, q.index)).length;
      return { seen, ok: validateCommand(o.s.state, { issuer: o.st.id, cmd: { type: 'orbit', unitId: o.id, atTick: o.s.state.tick, op: 'altitude', altitudeKm: 720 } }), o };
    };
    const [awake, asleep, flat] = [far(8000), far(700), far(0)];
    expect(asleep.seen).toBeLessThan(awake.seen);
    expect(flat.seen).toBe(asleep.seen);
    expect([awake.ok.ok, asleep.ok.ok, flat.ok.ok]).toEqual([true, true, false]);
    const was = flat.o.craft().position;
    flat.o.s.run(3);
    expect(flat.o.craft().position).not.toEqual(was);
    expect(stepProbe(flat.o.craft(), flat.o.env)!.powerWh).toBe(0);
  });
});
