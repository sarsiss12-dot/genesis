/**
 * KOLONİ-1.1 (K11-03): whether settlers live until the ship after theirs, and what their first growth takes. Declared fixture
 * (tests/koloniYard): technology, stores and the map of the near bodies are given; every order and hour after that is ordinary play.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { planFor } from '../src/sim/missionOrders';
import { campsOf } from '../src/sim/camps';
import { claimCost, claimPreview } from '../src/sim/claim';
import type { Command } from '../src/sim/commands';
import { kitOfStyle, seenClose, siteLook, sites } from '../src/sim/habitat';
import { LIQUID_KG } from '../src/sim/hold';
import { supplyOf } from '../src/sim/larders';
import { lifelineOf, SPARE_D } from '../src/sim/lifeline';
import { colonyFlows, colonyOf } from '../src/sim/life';
import { handOf, pairs, placeOn, put, roomOf, storeCap, sumOf, takeAny, tileStore } from '../src/sim/stores';
import { liveSight, updateSeen } from '../src/sim/sight';
import { skyLevel } from '../src/sim/sky';
import { wellsOf } from '../src/sim/gravity';
import { parkingKm } from '../src/sim/transfer';
import type { Body, Unit } from '../src/sim/types';
import { coverDays, ferryFor, laneD, lighter, roomyLoad, usualLoad, usualTrip, type Job, type VoyageLoad } from '../src/sim/voyages';
import { biomassStop } from '../src/sim/vehicles';
import { validateState } from '../src/persist/validate';
import { Session } from '../src/sim/session';
import { koloniYard } from './koloniYard';

const T = 400_000;
type Yard = ReturnType<typeof koloniYard>;
const NONE: VoyageLoad = { folk: 0, food: 0, liquid: 0, cargo: {} };
function trip(w: Yard, job: Job, to: Body, load?: VoyageLoad) {
  let u = usualTrip(w.S, w.st, w.body, to, job, w.style);
  // The ways to a moon turn with the hour of the pad, as for a player who tries again.
  for (let k = 0; k < 24 && typeof u === 'string'; k++) {
    w.s.run(60);
    u = usualTrip(w.S, w.st, w.body, to, job, w.style);
  }
  if (typeof u === 'string') throw new Error(u);
  return load ? { fit: u.fit, load } : u;
}
function order(w: Yard, job: Job, to: Body, load?: VoyageLoad): void {
  const { fit, load: l } = trip(w, job, to, load);
  const { t } = fit;
  const bp = w.st.vehicles?.nextId ?? 1;
  w.must({ type: 'vehicle', op: 'design', name: `${job}${bp}`, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: t.id, pieces: structuredClone(t.pieces!) });
  w.must({ type: 'voyage', op: 'start', job, from: w.body.id, to: to.id, bp, ...l, risk: true } as Command);
}
function run(w: Yard, hours: number): string {
  for (let h = 0; h < hours && w.st.voyages?.length; h++) for (const x of w.s.run(60)) if (x.type === 'voyage' && x.what !== 'started') return x.what;
  return `açık: ${w.st.voyages?.[0]?.note}`;
}
const planet = (w: Yard) => w.S.bodies.filter((b) => b.kind === 'planet' && b.id !== w.body.id && b.surfaceKind === 'rocky').sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm);

describe('ways and windows', () => {
  let w: Yard;
  beforeAll(() => { w = koloniYard({ population: 50_000 }); });
  it('between planets the bodies stand right once in a turn; a moon is always near', () => {
    const p = planet(w)[0]!;
    const lane = laneD(w.body, p);
    expect(lane.turn).toBeGreaterThan(lane.way);
    expect(coverDays(w.body, p)).toBeCloseTo(Math.max(180, lane.turn + 30), 6);
    expect(laneD(w.body, w.moon).turn).toBe(0);
    expect(coverDays(w.body, w.moon)).toBe(180);
  });
  it('a ship that cannot lift the usual load is asked with less, never with more', () => {
    const l = roomyLoad({ food: 2000, liquid: 600 }, 'mechanical');
    const all = lighter(l);
    expect(all[0]).toEqual(l);
    for (let k = 1; k < all.length; k++) {
      expect(all[k]!.food).toBeLessThan(all[k - 1]!.food);
      expect(all[k]!.liquid).toBeLessThanOrEqual(all[k - 1]!.liquid);
    }
  });
});

describe.each(['mechanical', 'biological'] as const)('%s: a settlement and the ship after it', (style) => {
  let w: Yard;
  beforeAll(() => { w = koloniYard({ style, population: 50_000 }); });

  it('before anyone leaves: stock on landing, its use, the next arrival and what is short', () => {
    const t = trip(w, 'settle', w.moon);
    const l = lifelineOf(w.S, w.st, w.body, w.moon, style, { job: 'settle', ...t });
    expect(l.people).toBe(8);
    expect(l.fromD).toBeCloseTo((t.fit.waitH + t.fit.hours) / 24, 6);
    // Without electricity neither garden nor loop works: a ration and a portion each.
    expect(l.dark).toEqual({ food: 8, liquid: 8 });
    expect(l.day.food).toBeLessThan(8);
    expect(l.day.liquid).toBeLessThan(2);
    expect(l.lasts).toBeCloseTo(Math.min(l.stock.food / l.day.food, l.stock.liquid / l.day.liquid), 6);
    expect(l.next).not.toBeNull();
    expect(l.gap).toBeCloseTo(l.lasts! - (l.next!.arriveD - l.fromD), 6);
    // The next ship to a moon comes before the larders are empty.
    expect(l.gap).toBeGreaterThan(SPARE_D);
    expect(l.lack).toEqual({ food: 0, liquid: 0 });
    // A new kit runs for a year less a month, and half a year more for each tonne of its part.
    expect(l.care.days).toBeCloseTo((1000 + 500 * l.care.have) / 3, 6);
    // With nothing beyond the cabin it is said at once.
    const bare = lifelineOf(w.S, w.st, w.body, w.moon, style, { job: 'settle', fit: t.fit, load: { ...NONE, folk: 8 } });
    expect(bare.lasts!).toBeLessThan(l.lasts!);
  }, T);

  it('reads only: the state is not touched', () => {
    const before = w.s.hash();
    lifelineOf(w.S, w.st, w.body, w.moon, style, { job: 'settle', ...trip(w, 'settle', w.moon) });
    expect(w.s.hash()).toBe(before);
  }, T);

  it('what was reckoned beforehand is what is there after the landing', () => {
    const t = trip(w, 'settle', w.moon);
    const l = lifelineOf(w.S, w.st, w.body, w.moon, style, { job: 'settle', ...t });
    order(w, 'settle', w.moon, t.load);
    expect(run(w, 6000)).toBe('done');
    const far = colonyOf(w.st, w.moon.id)!;
    const s = supplyOf(w.S, w.st, w.moon, far);
    expect(s.people).toBe(8);
    expect(Math.abs(s.food.have - l.stock.food)).toBeLessThan(0.1 * l.stock.food + 30);
    expect(Math.abs(s.liquid.have / LIQUID_KG - l.stock.liquid)).toBeLessThan(0.1 * l.stock.liquid + 10);
    const used = { food: s.food.have, liquid: s.liquid.have };
    w.s.run(20 * 1440);
    const late = supplyOf(w.S, w.st, w.moon, far);
    // Twenty days of the reckoned use.
    expect((used.food - late.food.have) / 20).toBeCloseTo(l.day.food, 0);
    expect((used.liquid - late.liquid.have) / LIQUID_KG / 20).toBeCloseTo(l.day.liquid, 0);
  }, T);

  it('what a ship keeps for a full larder is eaten by the people alone, not by the ship', () => {
    const s = new Session(structuredClone(w.S));
    const st = s.state.states.find((x) => x.id === w.st.id)!;
    const moon = s.state.bodies.find((b) => b.id === w.moon.id)!;
    const far = colonyOf(st, moon.id)!;
    const u = s.state.units.find((x) => x.owner === st.id && x.bodyId === moon.id && x.spaceflight?.landed && x.craft)!;
    // Declared: larders full, the ship's own stores used up and more still in its hold.
    const f = colonyFlows(s.state, st, far);
    far.food = f.foodCap;
    const more = { food: 400, liquid: 120 };
    const old = u.craft!.larder ?? { food: 0, liquid: 0 };
    u.craft = { ...u.craft!, larder: more };
    const sf = u.spaceflight!;
    u.spaceflight = { ...sf, dryKg: sf.dryKg + (more.food - old.food) + (more.liquid - old.liquid) * LIQUID_KG, ...(sf.life ? { life: { ...sf.life, days: 0 } } : {}) };
    const have = () => supplyOf(s.state, st, moon, far);
    const was = have();
    const people = moon.sectors.reduce((a, q) => a + q.population, 0);
    s.run(10 * 1440);
    const now = have();
    expect(moon.sectors.reduce((a, q) => a + q.population, 0)).toBe(people);
    expect(Math.abs((was.food.have - now.food.have) / 10 - was.food.day)).toBeLessThan(0.6);
    expect(Math.abs((was.liquid.have - now.liquid.have) / 10 - was.liquid.day)).toBeLessThan(1.5);
  }, T);

  it('one kit has no bed and no yard left; the second one gives both, by an ordinary voyage', () => {
    const far = colonyOf(w.st, w.moon.id)!;
    const own = w.moon.sectors.find((q) => q.owner === w.st.id)!;
    const need = sumOf(claimCost(w.S, w.st.id));
    const yard = () => far.stores.reduce((a, x) => a + sumOf(x.stock) + Math.max(0, roomOf(w.st, w.moon, far, x.id, x.sector)), 0);
    expect(campsOf(w.moon, w.st.id)!.room).toBe(8);
    expect(own.population).toBe(8);
    expect(yard()).toBeLessThan(need);
    const beside = (own.index + 1) % w.moon.sectors.length;
    expect(claimPreview(w.S, w.st.id, w.moon.id, beside).ok).toBe(false);
    order(w, 'settle', w.moon);
    expect(run(w, 6000)).toBe('done');
    w.until(() => campsOf(w.moon, w.st.id)!.room === 16, 2400);
    expect(own.camp).toMatchObject({ part: kitOfStyle(style, 'home'), n: 2 });
    expect(campsOf(w.moon, w.st.id)!.room).toBe(16);
    expect(yard()).toBeGreaterThanOrEqual(need);
    expect(validateState(w.S)).toEqual([]);
  }, T);

  it('then the neighbouring tile is paid from the store there and worked for by the people there', () => {
    const far = colonyOf(w.st, w.moon.id)!;
    const own = w.moon.sectors.find((q) => q.owner === w.st.id)!;
    // Declared: what the kit did not dig and make itself in these weeks lies there; never beyond the room of the yard.
    const store = tileStore(w.st, w.moon, far, own.index);
    for (const [m, t] of pairs(claimCost(w.S, w.st.id))) {
      const lack = Math.max(0, t - handOf(far, m));
      expect(roomOf(w.st, w.moon, far, store.id, own.index)).toBeGreaterThanOrEqual(lack);
      put(far, store, m, lack);
    }
    const beside = (own.index + 1) % w.moon.sectors.length;
    w.must({ type: 'claim', bodyId: w.moon.id, sector: beside });
    w.until(() => w.moon.sectors[beside]!.owner === w.st.id, 24 * 200);
    expect(w.moon.sectors[beside]!.owner).toBe(w.st.id);
    expect(validateState(w.S)).toEqual([]);
  }, T);

  it('without another ship the larders run out on the day that was said, and people are lost: nothing saves them in secret', () => {
    const far = colonyOf(w.st, w.moon.id)!;
    // Declared: sixty days of food and drink are left.
    const s = supplyOf(w.S, w.st, w.moon, far);
    for (const u of w.S.units) if (u.craft?.larder && u.bodyId === w.moon.id) u.craft = { ...u.craft, larder: { food: 0, liquid: 0 } };
    far.food = Math.round(60 * s.food.day);
    far.liquid = Math.round((60 * s.liquid.day) / LIQUID_KG);
    far.liquidKg = 0;
    const l = lifelineOf(w.S, w.st, w.body, w.moon, style, null);
    expect(l.lasts!).toBeGreaterThan(54);
    expect(l.lasts!).toBeLessThan(66);
    expect(l.lack.food).toBe(0);
    const people = () => w.moon.sectors.reduce((a, q) => a + (q.owner === w.st.id ? q.population : 0), 0);
    const n = people();
    w.s.run(Math.floor(l.lasts! - 3) * 1440);
    expect(people()).toBeGreaterThanOrEqual(n);
    w.s.run(100 * 1440);
    expect(people()).toBeLessThan(n);
    expect(far.food).toBeGreaterThanOrEqual(0);
    expect(far.liquid).toBeGreaterThanOrEqual(0);
    expect(validateState(w.S)).toEqual([]);
  }, T);
});

describe('a heavy ship burns for a quarter of its orbit', () => {
  it('leaves for another planet in two burns: half to raise the far end, the rest where it comes round close by', () => {
    const w = koloniYard({ seed: 's22', style: 'biological', population: 50_000 });
    const to = planet(w).find((p) => p.name === 'Planet 2')!;
    const f = ferryFor(w.S, w.st, w.body, to, 'supply', 'biological', { ...NONE, food: 400, liquid: 150 }, undefined, true);
    if (typeof f === 'string') throw new Error(f);
    expect(f.leftKg).toBeGreaterThan(500);
    // Declared: the composite of its hull lies there.
    put(w.col, tileStore(w.st, w.body, w.col, w.at.index), 'composite', 60);
    const craft = w.ship('sp_supply', f.size);
    w.must({ ...w.base, op: 'launch', craft: craft.id });
    w.until(() => w.flying().length > 0, 300);
    const u = w.unit();
    w.until(() => u.spaceflight!.ascentS === undefined, 10);
    const land = { body: to.id, op: 'land' as const, altitudeKm: parkingKm(to), sector: f.sector!, also: to.sectors.map((q) => q.index) };
    let p = planFor(w.S, w.st.id, u.id, land);
    // Like a voyage order it asks again until a way is there.
    for (let k = 0; !p.ok && k < 60; k++) {
      w.s.run(12 * 60);
      p = planFor(w.S, w.st.id, u.id, land);
    }
    if (!p.ok) throw new Error(p.reason);
    const out = p.nodes.filter((n) => n.at === w.body.id);
    expect(out).toHaveLength(2);
    // Half and half, one turn of the raised orbit apart.
    expect(out[1]!.t - out[0]!.t).toBeGreaterThan(2 * 3600);
    w.must({ type: 'orbit', unitId: u.id, atTick: w.S.tick, op: 'mission', nodes: p.nodes, goal: p.goal, risk: true } as Command);
    const there = () => w.S.units.find((x) => x.id === u.id)!;
    w.until(() => !!there().spaceflight!.landed || !!there().spaceflight!.impact, Math.ceil(p.totalS / 3600) + 200);
    expect(there().bodyId).toBe(to.id);
    expect(there().spaceflight!.landed).toBeTruthy();
    expect(there().spaceflight!.impact).toBeFalsy();
  }, T);
});

describe('ground of others', () => {
  it('a town seen from an orbit is remembered: no settlers are sent onto it, and the tiles beside it come last', () => {
    const w = koloniYard({ population: 50_000 });
    const kit = kitOfStyle(w.style, 'home');
    const to = planet(w).concat(w.S.bodies.filter((b) => b.kind === 'moon')).find((b) => sites(w.S, w.st, b, kit).length > 4)!;
    const free = sites(w.S, w.st, to, kit).map((x) => x.sector);
    expect(free.length).toBeGreaterThan(4);
    const town = to.sectors[free[0]!]!;
    town.owner = 999;
    town.buildings = { housing: 3 };
    expect(seenClose(w.S, w.st, w.body)).toBe(true);
    // Nobody has looked: the choice does not give away what is not known.
    expect(siteLook(w.S, w.st, to, town.index, kit).no).toBeNull();
    const eye = { id: 99_999, owner: w.st.id, kind: 'satellite', layer: 'orbit', bodyId: to.id, angle: 0 } as unknown as Unit;
    w.S.units.push(eye);
    for (let k = 0; k < to.sectors.length; k++) {
      eye.angle = (2 * Math.PI * (k + 0.5)) / to.sectors.length;
      updateSeen(w.S);
    }
    w.S.units.pop();
    expect(seenClose(w.S, w.st, to)).toBe(true);
    expect(liveSight(w.S, w.st).get(to.id)).toBeUndefined();
    expect(siteLook(w.S, w.st, to, town.index, kit).no).toMatch(/başka bir devletin/);
    const now = sites(w.S, w.st, to, kit).map((x) => x.sector);
    const n = to.sectors.length;
    const beside = [(town.index + 1) % n, (town.index + n - 1) % n];
    expect(now).not.toContain(town.index);
    expect(beside).not.toContain(now[0]);
    // It is a record, not a link: the town is gone, and nobody knows until somebody looks again.
    town.owner = null;
    town.buildings = {};
    expect(siteLook(w.S, w.st, to, town.index, kit).no).not.toBeNull();
    const f = ferryFor(w.S, w.st, w.body, to, 'settle', w.style, { ...NONE, folk: 8 });
    if (typeof f !== 'string') expect([town.index, ...beside]).not.toContain(f.sector);
  }, T);
});

describe('a ship that waits for goods', () => {
  it('says when they cannot be made because the stores of the plants are full', () => {
    const w = koloniYard({ population: 50_000 });
    // The goods of the yard fixture lie in every store; one that the ship needs is taken out of all of them.
    order(w, 'settle', w.moon);
    const v = () => w.st.voyages![0]!;
    const mat = 'components' as const;
    const plants = w.body.sectors.filter((q) => q.owner === w.st.id && (q.buildings.refinery || q.buildings.workshop || q.buildings.biolab));
    expect(plants.length).toBeGreaterThan(0);
    const t = handOf(w.col, mat);
    if (t > 0) takeAny(w.col, mat, t);
    for (const q of plants) {
      const id = placeOn(w.st, w.body, q.index);
      const room = roomOf(w.st, w.body, w.col, id, q.index);
      if (room > 0) put(w.col, tileStore(w.st, w.body, w.col, q.index), 'silicate', room);
      expect(storeCap(w.st, w.body, id, q.index)).toBeGreaterThan(0);
    }
    // The first hour orders the goods; the hours after that only wait.
    for (let h = 0; h < 6 && !/bekleniyor/.test(v().note ?? ''); h++) w.s.run(60);
    expect(v().note).toMatch(/malzeme bekleniyor.*tesisin deposunda yer yok/);
  }, T);
  it('biomass is no single order: the laboratory grows it from carbon, and the ship says when that is gone', () => {
    const w = koloniYard({ style: 'biological', population: 50_000 });
    order(w, 'settle', w.moon);
    const v = () => w.st.voyages![0]!;
    expect(v().cargo.biomass).toBeGreaterThan(0);
    for (let h = 0; h < 48 && !/malzeme bekleniyor/.test(v().note ?? ''); h++) {
      for (const m of ['biomass', 'carbon'] as const) if (handOf(w.col, m) > 0) takeAny(w.col, m, handOf(w.col, m));
      w.s.run(60);
    }
    expect(v().note).toMatch(/malzeme bekleniyor.*biyokütle.*laboratuvarın karbonu bitti/i);
    expect((w.col.finals ?? []).some((f) => f.material === 'biomass')).toBe(false);
    // With carbon back the reason is the food: the laboratory takes only what is made beyond the day's use.
    put(w.col, tileStore(w.st, w.body, w.col, w.at.index), 'carbon', 40);
    const f = colonyFlows(w.S, w.st, w.col);
    expect(biomassStop(w.st, w.body, w.col, { ...f, foodProd: f.foodUse })).toMatch(/yeni karo gerekli/);
    expect(biomassStop(w.st, w.body, w.col, { ...f, foodProd: f.foodUse + 1000 })).toBeNull();
  }, T);
  it('one that waits for its window says that its tank stays empty, and why', () => {
    const w = koloniYard({ seed: 's22', style: 'biological', population: 50_000 });
    const to = planet(w).find((p) => p.name === 'Planet 2')!;
    put(w.col, tileStore(w.st, w.body, w.col, w.at.index), 'composite', 40);
    order(w, 'settle', to);
    const v = () => w.st.voyages![0]!;
    // A grown ship burns biomass; the laboratory stands still without carbon.
    const drain = () => { for (const m of ['biomass', 'carbon'] as const) if (handOf(w.col, m) > 0) takeAny(w.col, m, handOf(w.col, m)); };
    for (let h = 0; h < 600 && !/penceresi bekleniyor/.test(v().note ?? ''); h++) w.s.run(60);
    // Declared: the tank is emptied by hand, as if the stock had run out on the first day.
    const c = w.col.yard!.ready.find((x) => x.id === v().craft)!;
    c.fuelKg = 0;
    for (let h = 0; h < 200 && !/itici/.test(v().note ?? ''); h++) { drain(); w.s.run(60); }
    expect(v().note).toMatch(/penceresi bekleniyor: ~\d+ gün; itici \d+\/\d+ t \(laboratuvarın karbonu bitti/);
    // There is some again, but the store at the pad takes nothing in.
    const other = w.body.sectors.find((q) => q.owner === w.st.id && q.index !== c.sector);
    expect(other).toBeDefined();
    for (let h = 0; h < 200 && !/rampa karosunun/.test(v().note ?? ''); h++) {
      drain();
      const room = roomOf(w.st, w.body, w.col, placeOn(w.st, w.body, c.sector), c.sector);
      if (room > 0) put(w.col, tileStore(w.st, w.body, w.col, c.sector), 'silicate', room);
      put(w.col, tileStore(w.st, w.body, w.col, other!.index), 'biomass', 30);
      w.s.run(60);
    }
    expect(v().note).toMatch(/itici \d+\/\d+ t \(rampa karosunun deposunda yer yok/);
  }, T);
  it('one that could leave today says the same while the pad has no room for its propellant', () => {
    const w = koloniYard({ population: 50_000 });
    order(w, 'settle', w.moon);
    const v = () => w.st.voyages![0]!;
    for (let h = 0; h < 600 && !w.col.yard?.ready.some((x) => x.id === v().craft); h++) w.s.run(60);
    const c = w.col.yard!.ready.find((x) => x.id === v().craft)!;
    const other = w.body.sectors.find((q) => q.owner === w.st.id && q.index !== c.sector)!;
    // Declared: the depot at the pad is packed with silicate by hand, the propellant lies on the other tile.
    for (let h = 0; h < 300 && !/itici doluyor.*\(/.test(v().note ?? ''); h++) {
      const fuel = Math.floor(handOf(w.col, 'fuel'));
      if (fuel > 0) takeAny(w.col, 'fuel', fuel);
      const room = roomOf(w.st, w.body, w.col, placeOn(w.st, w.body, c.sector), c.sector);
      if (room > 0) put(w.col, tileStore(w.st, w.body, w.col, c.sector), 'silicate', room);
      put(w.col, tileStore(w.st, w.body, w.col, other.index), 'fuel', 30);
      w.s.run(60);
    }
    expect(v().note).toMatch(/^itici doluyor: \d+\/\d+ t \(rampa karosunun deposunda yer yok/);
  }, T);
});

describe('coming in to a planet', () => {
  it('a craft inside its pull sees its moons, and one still on its way in brakes under them and then goes down', () => {
    const w = koloniYard({ seed: 's22', style: 'biological', population: 50_000 });
    const to = planet(w).find((p) => p.name === 'Planet 2')!;
    const moons = w.S.bodies.filter((b) => b.kind === 'moon' && b.orbit!.parentId === to.id);
    expect(moons.length).toBeGreaterThan(0);
    const f = ferryFor(w.S, w.st, w.body, to, 'supply', 'biological', { ...NONE, food: 400, liquid: 150 }, undefined, true);
    if (typeof f === 'string') throw new Error(f);
    put(w.col, tileStore(w.st, w.body, w.col, w.at.index), 'composite', 60);
    const craft = w.ship('sp_supply', f.size);
    w.must({ ...w.base, op: 'launch', craft: craft.id });
    w.until(() => w.flying().length > 0, 300);
    const u = w.unit();
    w.until(() => u.spaceflight!.ascentS === undefined, 10);
    // Declared: the way between the planets is left out; the craft is put before the target as it would come in, most of its
    // propellant used, and its moons are unknown.
    const well = wellsOf(w.S.bodies).by.get(to.id)!;
    const [r, low, far] = [0.5 * well.soiKm, well.env.atmosphereTopKm + 150, 5.5];
    const v = Math.sqrt(far * far + (2 * well.gm) / r);
    const side = (low * Math.sqrt(far * far + (2 * well.gm) / low)) / r;
    const there = () => w.S.units.find((x) => x.id === u.id)!;
    there().bodyId = to.id;
    there().spaceflight = { ...there().spaceflight!, fuelKg: 9000, position: { x: r, y: 0 }, velocity: { x: -Math.sqrt(v * v - side * side), y: side } };
    for (const m of moons) delete w.st.sky![String(m.id)];
    // One of them an observatory had begun to follow: the arc it was watched along is over with the measurement.
    if (moons[0]) w.st.sky![String(moons[0].id)] = { level: 2, progress: 10, since: w.S.tick - 600 };
    expect(moons.every((m) => skyLevel(w.st, m) < 3)).toBe(true);
    w.s.run(60);
    expect(moons.every((m) => skyLevel(w.st, m) >= 3)).toBe(true);
    expect(validateState(w.S)).toEqual([]);
    const p = planFor(w.S, w.st.id, u.id, { body: to.id, op: 'land', altitudeKm: parkingKm(to), sector: f.sector!, also: to.sectors.map((q) => q.index) });
    if (!p.ok) throw new Error(p.reason);
    expect(p.legs.map((l) => l.kind)).toEqual(['capture', 'entry']);
    w.must({ type: 'orbit', unitId: u.id, atTick: w.S.tick, op: 'mission', nodes: p.nodes, goal: p.goal, risk: true } as Command);
    w.until(() => !!there().spaceflight!.landed || !!there().spaceflight!.impact, Math.ceil(p.totalS / 3600) + 200);
    expect(there().spaceflight!.landed).toBeTruthy();
    expect(there().spaceflight!.impact).toBeFalsy();
  }, T);
});

describe('a supply that has to last for a year', () => {
  it('brings the parts its kit wears out until the ship after it, and is reckoned for beds that births will fill', () => {
    const w = koloniYard({ seed: 's22', style: 'biological', population: 50_000 });
    const to = planet(w).find((p) => p.name === 'Planet 2')!;
    const days = coverDays(w.body, to);
    // Nobody there yet: the first supply keeps the kit running until the next window.
    const first = usualLoad(w.S, w.st, to, 'supply', 'biological', 10_000, w.body);
    expect(500 * first.cargo.biomass!).toBeGreaterThanOrEqual(3 * days);
    // To a moon a ship can go any day: one part is enough.
    expect(usualLoad(w.S, w.st, w.moon, 'supply', 'biological', 10_000, w.body).cargo.biomass).toBe(1);
    // Declared: the settlement stands there with three people in eight beds.
    const q = to.sectors[0]!;
    q.owner = w.st.id;
    q.population = 3;
    q.camp = { part: kitOfStyle('biological', 'home'), n: 1, up: 1000, wear: 0, charge: 0 } as unknown as NonNullable<typeof q.camp>;
    w.st.life!.colonies.push({ ...structuredClone(w.col), bodyId: to.id, stores: [], stock: {}, orders: [], zones: [], food: 600, liquid: 0, liquidKg: 600, yard: undefined } as unknown as typeof w.col);
    const l = usualLoad(w.S, w.st, to, 'supply', 'biological', 10_000, w.body);
    expect(500 * l.cargo.biomass!).toBeGreaterThanOrEqual(3 * days);
    // Ordered months ahead it stands on the pad until its window, and they eat then too.
    w.st.life!.colonies.at(-1)!.food = 1600;
    const now = usualLoad(w.S, w.st, to, 'supply', 'biological', 10_000, w.body);
    const early = usualLoad(w.S, w.st, to, 'supply', 'biological', 10_000, w.body, 120);
    const eaten = supplyOf(w.S, w.st, to, w.st.life!.colonies.at(-1)!).food.day * (8 / 3) * 120;
    expect(Math.abs(early.food - now.food - eaten)).toBeLessThanOrEqual(100);
    // Sixty portions short are packed, not rounded away: the next chance is a year off.
    const far = w.st.life!.colonies.at(-1)!;
    const need = supplyOf(w.S, w.st, to, far).food.day * (8 / 3) * (days + laneD(w.body, to).way);
    far.food = Math.floor(need) - 60;
    const last = usualLoad(w.S, w.st, to, 'supply', 'mechanical', 10_000, w.body).food;
    expect([50, 100]).toContain(last);
    far.food = 1600;
    // A grown ship takes its own month along for a way that comes out longer; a machine eats nothing.
    const mech = usualLoad(w.S, w.st, to, 'supply', 'mechanical', 10_000, w.body);
    expect([now.food - mech.food, now.liquid - mech.liquid]).toEqual([180, 36]);
    w.st.life!.colonies.at(-1)!.food = 600;
    const line = lifelineOf(w.S, w.st, w.body, to, 'biological', null);
    expect([line.people, line.full]).toEqual([3, 8]);
    q.population = 8;
    const all = lifelineOf(w.S, w.st, w.body, to, 'biological', null);
    // The same span: what is short for eight is short already while three live there.
    expect(Math.abs(line.lack.food - all.lack.food)).toBeLessThanOrEqual(100);
  }, T);
});

describe('settlers of another planet', () => {
  it('are told of the parts their kit wants until the ship after them, and what a ship beside theirs brings', () => {
    const w = koloniYard({ seed: 's2', population: 50_000 });
    let seen = 0;
    for (const to of planet(w)) {
      const t = usualTrip(w.S, w.st, w.body, to, 'settle', w.style);
      if (typeof t === 'string') continue;
      const l = lifelineOf(w.S, w.st, w.body, to, w.style, { job: 'settle', ...t });
      if (!l.next) continue;
      seen++;
      const span = l.next.arriveD - l.fromD + SPARE_D;
      // With what is short brought along the kit runs until then.
      expect(l.care.days + ((l.care.lack + 1e-9) * 500) / 3).toBeGreaterThanOrEqual(span - 1);
      expect(l.care.lack > 0).toBe(l.care.days < span);
      const by = usualTrip(w.S, w.st, w.body, to, 'supply', w.style);
      if (typeof by !== 'string') expect(l.care.each).toBe(by.load.cargo.components ?? 0);
    }
    expect(seen).toBeGreaterThan(0);
  }, T);
});

describe('ships to a moon', () => {
  it('one that gets there with next to nothing left is passed over for a larger one', () => {
    const w = koloniYard({ seed: 's11', population: 50_000 });
    let seen = 0;
    for (let h = 0; h < 40 * 97; h += 97) {
      const f = ferryFor({ ...w.S, tick: w.S.tick + h * 60 }, w.st, w.body, w.moon, 'supply', w.style, { ...NONE, cargo: { silicate: 5 } });
      if (typeof f === 'string') continue;
      seen++;
      expect(f.leftKg).toBeGreaterThan(100);
    }
    expect(seen).toBeGreaterThan(30);
  }, T);
});
