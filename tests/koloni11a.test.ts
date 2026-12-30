/**
 * KOLONİ-1.1 (K11-01): one weight. Tonnes in the stores of a colony, portions in a hold and kilograms in the flight are the same
 * stuff: what leaves one place comes to another, was used, or was lost, and the craft weighs what is aboard. Everything below is
 * summed in kilograms. The yard is a declared fixture (tests/koloniYard.ts); every order and hour after that is ordinary play.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command } from '../src/sim/commands';
import { aboardKg, lifeKg, mouths, MOUTH_KG, stepLife } from '../src/sim/craft';
import { cabinLiquidKg, FOLK_KG, holdKg, larderKg, LIQUID_KG, moveSolvent, RATION_KG, solventKg, solventT, tripLiquid, watchLife } from '../src/sim/hold';
import { supplyOf } from '../src/sim/larders';
import { colonyFlows, colonyOf } from '../src/sim/life';
import { abilityOf, nearTargets } from '../src/sim/missionFit';
import { landingSite, planFor } from '../src/sim/missionOrders';
import { cloneState, hashState, Session } from '../src/sim/session';
import { kitOf, spaceStats, spaceTemplates } from '../src/sim/spaceDesign';
import { validSpaceflight } from '../src/sim/spaceflight';
import type { Colony, GameState, Unit, VehicleStyle } from '../src/sim/types';
import { parkingKm } from '../src/sim/transfer';
import { ashore, craftAt, takeBack } from '../src/sim/yard';
import { koloniYard } from './koloniYard';
import { spaceYard } from './spaceYard';

const T = 120_000;
afterEach(() => watchLife(null));

/** Food and life liquid (kg) of a whole state: larders, cisterns, holds and cabins. */
function allKg(S: GameState): { food: number; liquid: number } {
  const out = { food: 0, liquid: 0 };
  for (const c of S.states[0]!.life!.colonies) {
    out.food += c.food * RATION_KG;
    out.liquid += solventKg(c);
  }
  const hold = (l?: { food: number; liquid: number }) => {
    out.food += (l?.food ?? 0) * RATION_KG;
    out.liquid += (l?.liquid ?? 0) * LIQUID_KG;
  };
  for (const u of S.units) {
    hold(u.craft?.larder);
    const s = u.spaceflight;
    if (!s?.kit || !s.life) continue;
    out.food += mouths(s.kit) * s.life.days * RATION_KG;
    out.liquid += (mouths(s.kit) * s.life.days * LIQUID_KG) / 5;
  }
  for (const c of S.states[0]!.life!.colonies) for (const r of c.yard?.ready ?? []) hold(r.craft?.larder);
  return out;
}
/** Listens to the books: what was moved, by reason. */
function listen() {
  const by: Record<string, { food: number; liquid: number }> = {};
  watchLife((_w, _i, why, food, liquid) => {
    const x = (by[why] ??= { food: 0, liquid: 0 });
    x.food += food;
    x.liquid += liquid;
  });
  return by;
}
/** Every bite and drop is either there or written down as made, used, spilt or lost. */
function balanced(before: ReturnType<typeof allKg>, after: ReturnType<typeof allKg>, by: ReturnType<typeof listen>, slack = 1) {
  for (const k of ['food', 'liquid'] as const) {
    const flow = ['made', 'used', 'spilt', 'lost'].reduce((a, w) => a + (by[w]?.[k] ?? 0), 0);
    expect(Math.abs(after[k] - before[k] - flow), `${k}: ${JSON.stringify(by)}`).toBeLessThanOrEqual(slack);
  }
}
const col = (liquid: number, liquidKg?: number): Colony => ({ bodyId: 1, food: 0, liquid, ...(liquidKg ? { liquidKg } : {}) }) as unknown as Colony;

describe('K11-01 one unit', () => {
  it('a hundred person-days are 300 kg: 0,3 t out of the stores, 300 kg in the ship, 0,3 t where they are unloaded', () => {
    const from = col(100);
    const to = col(0);
    const larder = { food: 0, liquid: 100 };
    expect(moveSolvent(from, -larder.liquid * LIQUID_KG)).toBe(-300);
    expect(solventT(from)).toBe(99.7);
    expect(from).toMatchObject({ liquid: 99, liquidKg: 700 });
    expect(larderKg(larder)).toBe(300);
    const craft = { name: 'x', bp: 1, rev: 1, look: {} as never, cargo: {}, larder };
    expect(holdKg(craft)).toBe(300);
    ashore(to, craft, { food: 1000, liquidKg: 10_000 });
    expect(solventT(to)).toBe(0.3);
    expect(craft.larder).toBeUndefined();
    expect(solventKg(from) + solventKg(to)).toBe(100_000);
  });
  it('a hundred tonnes of goods stay a hundred tonnes', () => {
    expect(holdKg({ cargo: { steel: 100 } })).toBe(100_000);
    expect(holdKg({ cargo: { steel: 100 }, larder: { food: 100, liquid: 100 } })).toBe(100_400);
  });
  it('never below nothing, never a broken number, and whole tonnes leave no trace', () => {
    const c = col(1, 200);
    expect(moveSolvent(c, -5000)).toBe(-1200);
    expect(c).toMatchObject({ liquid: 0 });
    expect(c.liquidKg).toBeUndefined();
    expect(moveSolvent(c, 2000)).toBe(2000);
    expect(c.liquidKg).toBeUndefined();
    // A thousand trips of three kilograms are three tonnes, not a thousand roundings.
    for (let i = 0; i < 1000; i++) moveSolvent(c, 3);
    expect(solventKg(c)).toBe(5000);
    for (const n of [1, 7, 333, 1000]) expect(cabinLiquidKg(n)).toBeGreaterThanOrEqual((n * 3) / 5);
    expect(cabinLiquidKg(1600)).toBe(960);
  });
  it('the loop of a cabin gives four fifths back once: what is stored, weighed and used are the same', () => {
    const kit = { crew: 0, folk: 8 };
    expect(aboardKg(kit, 200)).toBe(8 * FOLK_KG + 1600 + 960);
    expect(aboardKg(kit, 200) - 8 * FOLK_KG).toBe(1600 * RATION_KG + cabinLiquidKg(1600));
    expect(tripLiquid(1600) * LIQUID_KG).toBe(cabinLiquidKg(1600));
    expect(MOUTH_KG).toBe(1.6);
  });
});

const world = (style: VehicleStyle) => koloniYard({ style, population: 50_000 });
describe.each(['mechanical', 'biological'] as const)('K11-01 %s: from stores to ship to ground', (style) => {
  let w: ReturnType<typeof world>;
  let ready: GameState;
  let craft: number;
  beforeAll(() => {
    w = world(style);
    const fit = w.fit('sp_settle', w.moon, 3000);
    if (!fit.t) throw new Error(fit.why!.join('|'));
    craft = w.ship('sp_settle', fit.k).id;
    ready = cloneState(w.S);
  }, T);
  function copy(state: GameState) {
    const s = new Session(cloneState(state));
    const S = s.state;
    const st = S.states[0]!;
    const home = S.bodies.find((b) => b.id === w.body.id)!;
    const hc = colonyOf(st, home.id)!;
    const judge = (cmd: Command) => validateCommand(S, { issuer: st.id, cmd });
    const must = (cmd: Command) => {
      expect(judge(cmd)).toEqual({ ok: true });
      s.submit({ issuer: st.id, cmd });
      s.tick();
    };
    return { s, S, st, home, hc, judge, must, r: () => hc.yard?.ready.find((x) => x.id === craft), u: () => S.units.find((x) => x.spaceflight?.kit) };
  }
  const pack = { type: 'settle', op: 'pack', folk: 8, food: 600, liquid: 200 } as const;

  it('leaving: the stores lose to the kilogram what the ship weighs more, and an order given twice counts once', () => {
    const c = copy(ready);
    const dry = c.r()!.dryKg!;
    c.must({ ...pack, bodyId: c.home.id, craft });
    c.must({ ...pack, bodyId: c.home.id, craft });
    // Changed, taken back and given again: nothing has left yet.
    c.must({ ...pack, liquid: 400, bodyId: c.home.id, craft });
    c.must({ ...pack, folk: 0, food: 0, liquid: 0, bodyId: c.home.id, craft });
    expect(c.r()!.pack).toBeUndefined();
    c.must({ ...pack, bodyId: c.home.id, craft });
    const by = listen();
    const before = allKg(c.S);
    c.must({ ...w.base, bodyId: c.home.id, op: 'launch', craft });
    // A second order changes nothing.
    c.s.submit({ issuer: c.st.id, cmd: { ...w.base, bodyId: c.home.id, op: 'launch', craft } });
    for (let m = 0; m < 300 * 60 && !c.u(); m++) c.s.tick();
    const u = c.u()!;
    const kit = u.spaceflight!.kit!;
    const days = mouths(kit) * kit.lifeDays;
    expect(by.aboard).toEqual({ food: -(days + 600), liquid: -(cabinLiquidKg(days) + 200 * LIQUID_KG) });
    expect(u.spaceflight!.life).toMatchObject({ mass: true });
    // Hull, hold, eight people and the stores of the cabin (a few minutes of the first day are eaten).
    const eaten = mouths(kit) * (kit.lifeDays - u.spaceflight!.life!.days) * MOUTH_KG;
    expect(u.spaceflight!.dryKg).toBeCloseTo(dry + (600 + 600) + 8 * FOLK_KG + days + cabinLiquidKg(days) - eaten, 3);
    balanced(before, allKg(c.S), by);
    expect(validateState(c.S)).toEqual([]);
    const far = loadSave(createSave(c.S, [])).state;
    expect(hashState(far)).toBe(c.s.hash());
  }, T);

  it('the trial of a design flies the very weight that starts, with its people', () => {
    const c = copy(ready);
    const r = c.r()!;
    const look = r.craft!.look;
    const flight = craftAt(c.S, c.home, c.home.sectors[r.sector]!, { ...r, kit: { ...r.kit!, folk: 8 }, craft: { ...r.craft!, larder: { food: 600, liquid: 200 } }, fuelKg: r.kit!.tankKg });
    const heavy = abilityOf(c.S, c.st, c.home, look, null, { cargoKg: 1200, folk: 8, sector: r.sector });
    const light = abilityOf(c.S, c.st, c.home, look, null, { cargoKg: 1200, sector: r.sector });
    const q = spaceStats(look);
    expect(flight.dryKg).toBeCloseTo(q.dryKg + 1200 + aboardKg({ ...kitOf(look), folk: 8 }, q.lifeDays), 6);
    expect(q.storesKg + q.folkKg).toBe(Math.round(aboardKg({ ...kitOf(look), folk: q.seats }, q.lifeDays)));
    if (!heavy.home.ok || !light.home.ok) throw new Error('does not start');
    // Three tonnes of people and stores cost propellant like any other three tonnes.
    expect(heavy.home.leftKms).toBeLessThan(light.home.leftKms - 0.1);
  }, T);

  it('used on the way: the ship grows lighter by the ration, and what comes home comes back once', () => {
    const c = copy(ready);
    const r = c.r()!;
    const s = craftAt(c.S, c.home, c.home.sectors[r.sector]!, { ...r, kit: { ...r.kit!, folk: 8 } });
    const n = mouths(s.kit!);
    let x = s;
    for (let d = 0; d < 10; d++) x = stepLife(x, 1440);
    expect(s.dryKg - x.dryKg).toBeCloseTo(n * 10 * MOUTH_KG, 6);
    expect(x.dryKg - lifeKg(x)).toBeCloseTo(s.dryKg - lifeKg(s), 6);
    // Minute by minute it is the same day.
    let y = s;
    for (let m = 0; m < 1440; m++) y = stepLife(y);
    expect(y.dryKg).toBeCloseTo(stepLife(s, 1440).dryKg, 6);
    const store = col(10);
    const u = { id: 9, craft: { ...r.craft!, home: 1 }, spaceflight: { ...x, kit: { ...x.kit!, folk: undefined as never }, landed: { sector: 0 } } } as unknown as Unit;
    delete (u.spaceflight!.kit as { folk?: number }).folk;
    u.spaceflight!.dryKg = s.dryKg - lifeKg(s) + lifeKg(u.spaceflight!);
    takeBack(store, u);
    const own = mouths(u.spaceflight!.kit!) * u.spaceflight!.life!.days;
    expect(store.food).toBe(Math.floor(own + 1e-6));
    expect(solventKg(store)).toBe(10_000 + Math.floor((own * LIQUID_KG) / 5 + 1e-6));
    expect(store.yard!.ready[0]!.dryKg).toBeCloseTo(spaceStats(r.craft!.look).dryKg, 2);
  });

  it('a whole voyage is one ledger: launched, flown, landed, settled, lived in, unloaded in part and loaded again', () => {
    const c = copy(ready);
    c.must({ ...pack, bodyId: c.home.id, craft });
    const by = listen();
    const before = allKg(c.S);
    const y = { ...koloniLand(c, craft) };
    const u = c.u()!;
    const dry = u.spaceflight!.dryKg;
    balanced(before, allKg(c.S), by, 2);
    // Settled: people and what was left of the cabin stores are on the ground and off the weight of the craft.
    c.must({ type: 'settle', op: 'found', unitId: u.id });
    for (let h = 0; h < 200 && !colonyOf(c.st, y.moon.id); h++) c.s.run(60);
    const far = colonyOf(c.st, y.moon.id)!;
    expect(far).toBeDefined();
    expect(u.spaceflight!.kit!.folk).toBeUndefined();
    expect(u.spaceflight!.dryKg).toBeLessThan(dry - 8 * FOLK_KG - 1000);
    balanced(before, allKg(c.S), by, 3);
    // Eight people drink kilograms, not tonnes; what the screens count is what lies there, in the same unit.
    for (let h = 0; h < 100 && u.craft!.work; h++) c.s.run(60);
    expect(solventT(far)).toBeLessThan(2);
    expect(colonyFlows(c.S, c.st, far).liquidUse).toBeLessThan(0.01);
    const aboard = u.craft!.larder ?? { food: 0, liquid: 0 };
    const s = supplyOf(c.S, c.st, y.moon, far);
    expect(s.liquid.have).toBe(solventKg(far) + aboard.liquid * LIQUID_KG);
    expect(s.food.have).toBe(far.food + aboard.food);
    const was = solventKg(far) + aboard.liquid * LIQUID_KG;
    c.s.run(20 * 1440);
    balanced(before, allKg(c.S), by, 3);
    // The days on the screen come from the same kilograms the hours take.
    const gone = was - solventKg(far) - (u.craft!.larder?.liquid ?? 0) * LIQUID_KG;
    expect(gone / 20).toBeGreaterThan(s.liquid.day * 0.9 - 1);
    expect(gone / 20).toBeLessThan(s.liquid.day * 1.1 + 1);
    // Loaded again: five portions more are fifteen kilograms, out of the cisterns and into the hold.
    const cargo = { ...u.craft!.cargo };
    const had = u.craft!.larder ?? { food: 0, liquid: 0 };
    const [stock, dry0, life0] = [solventKg(far), u.spaceflight!.dryKg, lifeKg(u.spaceflight!)];
    const moved = listen();
    c.must({ type: 'settle', op: 'stow', unitId: u.id, folk: 0, food: had.food, liquid: had.liquid + 5, cargo });
    for (let h = 0; h < 50 && u.craft!.work; h++) c.s.run(60);
    expect(moved.aboard).toEqual({ food: 0, liquid: -15 });
    expect(u.craft!.larder).toEqual({ food: had.food, liquid: had.liquid + 5 });
    expect(stock - solventKg(far)).toBeGreaterThanOrEqual(15);
    expect(u.spaceflight!.dryKg - lifeKg(u.spaceflight!)).toBeCloseTo(dry0 - life0 + 15, 3);
    expect(validateState(c.S)).toEqual([]);
  }, T);

  it('a ship that is lost takes what is aboard with it, once', () => {
    const c = copy(ready);
    c.must({ ...pack, bodyId: c.home.id, craft });
    c.must({ ...w.base, bodyId: c.home.id, op: 'launch', craft });
    for (let m = 0; m < 300 * 60 && !c.u(); m++) c.s.tick();
    const by = listen();
    const before = allKg(c.S);
    const u = c.u()!;
    // Declared: it strikes the ground.
    const days = u.spaceflight!.life!.days;
    u.spaceflight = { ...u.spaceflight!, life: { ...u.spaceflight!.life!, health: 0 } };
    const dry = u.spaceflight.dryKg;
    c.s.tick();
    expect(u.spaceflight!.kit!.folk).toBeUndefined();
    expect(by.lost!.food).toBeCloseTo(-8 * days, 6);
    expect(dry - u.spaceflight!.dryKg).toBeCloseTo(8 * FOLK_KG + 8 * days * MOUTH_KG, 3);
    expect(c.hc.food).toBeLessThan(before.food);
    balanced(before, allKg(c.S), by, 1);
    c.s.run(60);
    expect(by.lost!.food).toBeCloseTo(-8 * days, 6);
  }, T);

  it('too much is refused, broken numbers are refused, a full cistern keeps the rest aboard', () => {
    const c = copy(ready);
    const cap = spaceStats(c.r()!.craft!.look).cargoKg;
    const at = { ...pack, bodyId: c.home.id, craft };
    expect(c.judge({ ...at, food: 0, liquid: Math.floor(cap / LIQUID_KG) })).toEqual({ ok: true });
    expect(c.judge({ ...at, food: 0, liquid: Math.floor(cap / LIQUID_KG) + 1 })).toMatchObject({ ok: false, reason: expect.stringContaining('yük bölmesi') });
    for (const bad of [-1, 0.5, NaN, Infinity, 2 ** 53]) expect(c.judge({ ...at, liquid: bad })).toMatchObject({ ok: false });
    const to = col(0, 500);
    const hold = { name: 'x', bp: 1, rev: 1, look: {} as never, cargo: {}, larder: { food: 50, liquid: 400 } };
    ashore(to, hold, { food: 20, liquidKg: 1000 });
    // 500 kg of room are 166 portions; nothing of the other 234 is lost.
    expect(solventKg(to)).toBe(500 + 166 * 3);
    expect(hold.larder).toEqual({ food: 30, liquid: 234 });
    const s = craftAt(c.S, c.home, c.home.sectors[0]!, c.r()!);
    expect(validSpaceflight(s)).toBe(true);
    if (s.life) expect(validSpaceflight({ ...s, life: { ...s.life, mass: 1 as never } })).toBe(false);
  });
});

/** Launches the packed craft of a copy and brings it down on the moon by ordinary orders. */
function koloniLand(c: { s: Session; S: GameState; st: GameState['states'][number]; home: GameState['bodies'][number]; must: (cmd: Command) => void; u: () => Unit | undefined }, craft: number) {
  const moon = c.S.bodies.filter((b) => b.kind === 'moon' && b.orbit!.parentId === c.home.id && b.surfaceKind === 'rocky').sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0]!;
  c.must({ type: 'space', op: 'launch', bodyId: c.home.id, craft });
  for (let h = 0; h < 300 && !(c.u() && c.u()!.spaceflight!.ascentS === undefined); h++) c.s.run(60);
  const u = c.u()!;
  const plan = () => planFor(c.S, c.st.id, u.id, { body: moon.id, op: 'land', altitudeKm: parkingKm(moon), sector: landingSite(c.st, moon)! });
  let p = plan();
  for (let k = 0; !p.ok && k < 60; k++) {
    c.s.run(720);
    p = plan();
  }
  if (!p.ok) throw new Error(p.reason);
  c.must({ type: 'orbit', unitId: u.id, atTick: c.S.tick, op: 'mission', nodes: p.nodes, goal: p.goal, risk: true } as Command);
  for (let h = 0; h < 600 && !u.spaceflight!.landed; h++) c.s.run(60);
  expect(u.spaceflight!.landed).toBeDefined();
  return { moon };
}

describe('a design drawn before the moon is measured', () => {
  // What a player gets who builds first and measures later. Of the plain size six of nine natural starts no longer came down (declared yard here).
  it.each(['s2', 'c', 'l1-a', 'a'])('%s: the ready grown lander and the ship that comes home still do what they are made for', (seed) => {
    const y = spaceYard({ style: 'biological', seed });
    const S = y.s.state;
    const plain = spaceTemplates(S, y.st, y.body, 'biological');
    for (const b of S.bodies) if (b.orbit && b.sectors.length) {
      y.st.sky![String(b.id)] = { level: 3, progress: 0 };
      (y.st.mapped ??= {})[String(b.id)] = b.sectors.map((q) => q.index);
    }
    const moon = nearTargets(S, y.st, y.body).find((b) => b.orbit!.parentId === y.body.id)!;
    const of = (id: string) => abilityOf(S, y.st, y.body, { ...plain.find((t) => t.id === id)!, style: 'biological' }, moon);
    expect(of('sp_land').land).toMatchObject({ ok: true });
    expect(of('sp_return').orbitBack).toMatchObject({ ok: true });
    if (seed !== 'a') expect(of('sp_home').orbitBack).toMatchObject({ ok: true, lands: true });
    expect(plain.find((t) => t.id === 'sp_land')!.issues.join()).not.toContain('kompozit');
  }, 60_000);
});
