/** ARAÇ-TASARIM-3 B: an aircraft at work: take-off, height, landing, fuel, supply runs, and what stays of the old ones. */
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { reconcileAll, depotSectors } from '../src/sim/economy';
import { isOcean, sectorCenter, sectorOf } from '../src/sim/coords';
import { classPass, CLIMB_KM, dockSpot, docks, figuresOf, landable, loadT, produceBlock, spawnVehicle, statsOn, template, vehicleCheck, VEHICLE_TECH, wantsSupply } from '../src/sim/vehicles';
import { envOf } from '../src/sim/physics';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { cloneState, hashState } from '../src/sim/session';
import type { Blueprint, GameState, Unit, VehicleClass, VehicleParts, VehicleRole, VehicleStyle } from '../src/sim/types';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';
import { looseOf, setStock } from './stock';

export function world(style: VehicleStyle = 'mechanical', seed = 'f61-veh') {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000, vehicleStyle: style }));
  const st = s.state.states[0]!;
  st.research!.done = [...new Set([...st.research!.done, VEHICLE_TECH, 'B_PROPELLANT', 'A_BIOMASS', 'B_GEOLOGY', 'B_MATERIALS', 'C_FLIGHT', 'C_OPTICS'])].sort();
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  reconcileAll(s.state);
  setStock(s.state, col, { ...col.stock, steel: 500, components: 300, wire: 200, fuel: 200, biomass: 200, highAlloy: 50 });
  const at = depotSectors(body, st.id).find((i) => !isOcean(body, body.sectors[i]!))!;
  const make = (cls: VehicleClass, over: Partial<VehicleParts> = {}, role: VehicleRole = 'scout', sector = at, fig: 2 | null = 2): Unit => {
    const bp = { id: st.vehicles!.nextId++, rev: 1, name: `T${st.vehicles!.nextId}`, cls, role, style, parts: { ...template(cls, role, style), ...over }, seed: 1, catalog: 1, schema: 3, tick: 0 } as Blueprint;
    st.vehicles!.blueprints.push(bp);
    const u = spawnVehicle(s.state, st.id, body, bp, sector, undefined, fig ?? undefined);
    u.vehicle!.fuel = figuresOf(body, u.vehicle!).fuelCap;
    u.vehicle!.power = 48;
    return u;
  };
  const order = (u: Unit, task: string, more: object = {}) => {
    const cmd = { type: 'vehicle', op: 'order', unitIds: [u.id], task, ...more } as never;
    const why = vehicleCheck(s.state, st.id, cmd);
    if (why) throw new Error(why);
    s.submit({ issuer: st.id, cmd });
  };
  return { s, st, body, col, at, make, order, n: body.sectors.length };
}
type World = ReturnType<typeof world>;
/** The nearest sector at least `k` away that fits. */
export const near = (x: World, k: number, ok: (i: number) => boolean): number => {
  for (let d = k; d < x.n; d++) for (const i of [(x.at + d) % x.n, (x.at - d + x.n) % x.n]) if (ok(i)) return i;
  throw new Error('no such sector');
};
/** Out of the reach of every depot's crew on foot (four sectors here). */
export const field = (x: World, look: Unit): number => near(x, 1, (i) => landable(x.body, look.vehicle!.look, i, x.st.id) && depotSectors(x.body, x.st.id).every((d) => Math.min((d - i + x.n) % x.n, (i - d + x.n) % x.n) >= 5));
const mass = (g: GameState, x: World, m: 'fuel' | 'biomass') => {
  const col = g.states[0]!.life!.colonies[0]!;
  return (col.stock[m] ?? 0) * 1000 + (looseOf(col)[m] ?? 0) + g.units.filter((u) => u.owner === x.st.id && u.vehicle).reduce((a, u) => a + (u.vehicle!.cargo?.kind === m ? u.vehicle!.cargo.n : 0), 0);
};

describe('ARAÇ-TASARIM-3 B: one flight', () => {
  it('stands on the ground, pays its climb, rises and sinks at the climb rate, and stands again: never in the air without a way', () => {
    const x = world();
    const u = x.make('air', { power: 'm_engine' });
    expect([u.layer, u.altitudeKm]).toEqual(['surface', 0]);
    const s = figuresOf(x.body, u.vehicle!);
    const goal = near(x, 2, (i) => landable(x.body, u.vehicle!.look, i, x.st.id));
    const full = u.vehicle!.fuel;
    x.order(u, 'move', { sector: goal });
    const heights: number[] = [];
    let rose = 0;
    for (let k = 0; k < 60 * 40 && !(heights.length && u.layer === 'surface'); k++) {
      x.s.tick();
      if (u.layer !== 'atmosphere') continue;
      if (!heights.length) expect(full - u.vehicle!.fuel).toBeGreaterThanOrEqual(s.climb);
      const last = heights.at(-1) ?? 0;
      expect(Math.abs(u.altitudeKm - last)).toBeLessThanOrEqual(CLIMB_KM + 1e-9);
      heights.push(u.altitudeKm);
      rose = Math.max(rose, u.altitudeKm);
    }
    // One kilometre over the ground, or as much as its ceiling leaves over the high land of this home.
    expect(rose).toBeGreaterThanOrEqual(1);
    expect(rose).toBeLessThanOrEqual(s.flight!.ceilKm);
    // Down before it stops: the last heights are near the ground.
    expect(heights.at(-1)!).toBeLessThanOrEqual(CLIMB_KM * 2);
    expect(sectorOf(u.angle, x.n)).toBe(goal);
    expect([u.layer, u.altitudeKm]).toEqual(['surface', 0]);
    const parked = u.vehicle!.fuel;
    if (!docks(x.body, x.st.id, u.vehicle!, goal).some((d) => d.dist === 0)) {
      x.s.run(180);
      expect(u.vehicle!.fuel).toBe(parked);
    }
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('over the sea it cannot land: it circles on its own fuel and comes home by itself', () => {
    const x = world();
    const u = x.make('air', { power: 'm_engine' });
    const sea = near(x, 1, (i) => isOcean(x.body, x.body.sectors[i]!));
    expect(landable(x.body, u.vehicle!.look, sea)).toBe(false);
    // The shore next to it, so that the way out and home is inside a tank.
    u.angle = sectorCenter(near(x, 1, (i) => !isOcean(x.body, x.body.sectors[i]!) && landable(x.body, u.vehicle!.look, i) && Math.abs(i - sea) <= 3), x.n);
    x.order(u, 'move', { sector: sea });
    for (let k = 0; k < 60 * 40 && u.status !== 'moving'; k++) x.s.tick();
    for (let k = 0; k < 60 * 40 && u.status === 'moving'; k++) x.s.tick();
    expect(sectorOf(u.angle, x.n)).toBe(sea);
    expect(u.layer).toBe('atmosphere');
    const before = u.vehicle!.fuel;
    const moving = () => (u.status as string) === 'moving';
    for (let k = 0; k < 300 && !moving(); k++) {
      const f = u.vehicle!.fuel;
      x.s.tick();
      if (!moving()) expect(u.vehicle!.fuel).toBeLessThanOrEqual(f);
    }
    expect(moving()).toBe(true);
    expect(u.vehicle!.fuel).toBeLessThan(before);
    x.s.run(60 * 40);
    expect(u.layer).toBe('surface');
    expect(landable(x.body, u.vehicle!.look, sectorOf(u.angle, x.n), x.st.id)).toBe(true);
  });

  it('out of fuel over the sea: down, damaged, its task gone; a wing keeps off rough ground a rotor may use', () => {
    const x = world();
    const u = x.make('air', { power: 'm_engine' });
    const sea = near(x, 1, (i) => isOcean(x.body, x.body.sectors[i]!));
    u.layer = 'atmosphere';
    u.angle = sectorCenter(sea, x.n);
    u.vehicle!.fuel = 1;
    x.s.run(120);
    expect(u.stallReason).toContain('acil iniş');
    expect([u.layer, u.altitudeKm, u.vehicle!.task.kind]).toEqual(['surface', 0, 'idle']);
    expect(u.vehicle!.condition).toBeLessThan(1000);
    const [w, r] = [x.make('air').vehicle!.look, x.make('air', { drive: 'm_rotor' }).vehicle!.look];
    let rough = 0;
    for (const sec of x.body.sectors) {
      if (landable(x.body, w, sec.index)) expect(landable(x.body, r, sec.index)).toBe(true);
      else if (landable(x.body, r, sec.index)) rough++;
      if (isOcean(x.body, sec)) expect(landable(x.body, r, sec.index)).toBe(false);
    }
    expect(rough).toBeGreaterThan(0);
  });

  it('explores by its range, comes back to a depot on land to fill up, and never crosses ground above its ceiling', () => {
    const x = world();
    x.st.known![String(x.body.id)] = x.st.known![String(x.body.id)]!.filter((i) => Math.min((i - x.at + x.n) % x.n, (x.at - i + x.n) % x.n) <= 1);
    const known = x.st.known![String(x.body.id)]!.length;
    const u = x.make('air', { power: 'm_engine' });
    const pass = classPass(x.body, u.vehicle!);
    x.order(u, 'explore', { survey: false });
    let refuelled = false;
    let last = u.vehicle!.fuel;
    for (let k = 0; k < 1440 * 6; k++) {
      x.s.tick();
      if (u.vehicle!.fuel > last) {
        refuelled = true;
        expect(u.layer).toBe('surface');
        expect(isOcean(x.body, x.body.sectors[sectorOf(u.angle, x.n)]!)).toBe(false);
      }
      last = u.vehicle!.fuel;
      if (u.layer === 'atmosphere') expect(pass(sectorOf(u.angle, x.n))).toBe(true);
    }
    expect(refuelled).toBe(true);
    expect(x.st.known![String(x.body.id)]!.length).toBeGreaterThan(known + 4);
    expect(u.vehicle!.condition).toBeGreaterThan(500);
  });

  it('is not built where it cannot fly, and the reason is said; the design itself can be kept', () => {
    const x = world();
    const bp = { id: 77, rev: 1, name: 'X', cls: 'air', role: 'scout', style: 'mechanical', parts: template('air', 'scout', 'mechanical'), seed: 1 } as Blueprint;
    expect(produceBlock(x.s.state, x.st, x.col, bp) ?? '').not.toMatch(/uçuş/);
    x.body.climate!.pressureMbar = 60;
    expect(produceBlock(x.s.state, x.st, x.col, bp)).toMatch(/uçuşa uygun değil: kaldırma yetmiyor/);
    x.body.climate!.pressureMbar = 0;
    expect(produceBlock(x.s.state, x.st, x.col, bp)).toMatch(/atmosfer çok ince/);
    const cmd = { type: 'vehicle', op: 'design', name: 'İnce hava', cls: 'air', role: 'scout', parts: bp.parts } as const;
    expect(vehicleCheck(x.s.state, x.st.id, cmd)).toBeNull();
  });

  it('a depot in the sea is served from the shore beside it; an aircraft from before keeps its docks and its hanging', () => {
    const x = world();
    const u = x.make('air');
    const old = x.make('air', {}, 'scout', x.at, null);
    expect([old.layer, old.altitudeKm]).toEqual(['atmosphere', 2]);
    expect(old.vehicle!.look.fig).toBeUndefined();
    for (const sec of x.body.sectors) {
      const d = dockSpot(x.body, u.vehicle!, sec.index);
      if (d !== null) expect(isOcean(x.body, x.body.sectors[d]!)).toBe(false);
      expect(dockSpot(x.body, old.vehicle!, sec.index)).toBe(sec.index);
    }
    const fuel = old.vehicle!.fuel;
    x.s.run(120);
    expect([old.layer, old.altitudeKm]).toEqual(['atmosphere', 2]);
    expect(old.vehicle!.fuel).toBeGreaterThanOrEqual(fuel);
  });
});

describe('ARAÇ-TASARIM-3 B: supply runs', () => {
  function stranded(x: World, cls: 'land' | 'air' = 'land') {
    const w = x.make(cls, { power: 'm_engine' });
    const t = x.make('air', { power: 'm_engine' }, 'transport');
    const at = field(x, t);
    w.angle = sectorCenter(at, x.n);
    w.vehicle!.fuel = 0;
    w.status = 'stalled';
    w.stallReason = 'yakıt bitti';
    return { w, t, at };
  }

  it('takes real fuel from the stock, carries its weight, fills the stranded vehicle and brings the rest back: not a kilogram more or less', () => {
    const x = world();
    const { w, t, at } = stranded(x);
    expect(wantsSupply(x.s.state, w)).toBe(true);
    const tank = () => w.vehicle!.fuel;
    // Refuelling of other vehicles and refining would move the same stock: compare what this run moved.
    const stock0 = mass(x.s.state, x, 'fuel');
    const own0 = t.vehicle!.fuel;
    x.order(t, 'supply', { target: w.id });
    let loaded = 0;
    let burnt = 0;
    let last = own0;
    let poured = 0;
    let w0 = tank();
    for (let k = 0; k < 1440 * 4 && !(poured && t.layer === 'surface' && !t.vehicle!.cargo && t.vehicle!.task.kind === 'idle'); k++) {
      const s0 = mass(x.s.state, x, 'fuel');
      x.s.tick();
      if (t.vehicle!.cargo) loaded = Math.max(loaded, t.vehicle!.cargo.n);
      if (t.vehicle!.fuel < last) burnt += last - t.vehicle!.fuel;
      last = t.vehicle!.fuel;
      if (tank() > w0 && !poured) {
        poured = tank() - w0;
        expect(sectorOf(t.angle, x.n)).toBe(at);
        expect(t.layer).toBe('surface');
        expect(s0 - mass(x.s.state, x, 'fuel')).toBe(poured);
      }
      w0 = tank();
    }
    expect(loaded).toBeGreaterThanOrEqual(500);
    expect(poured).toBeGreaterThan(0);
    expect(burnt).toBeGreaterThan(0);
    expect(w.status).not.toBe('stalled');
    expect(t.vehicle!.cargo).toBeUndefined();
    expect(mass(x.s.state, x, 'fuel')).toBeLessThanOrEqual(stock0);
    expect(validateState(x.s.state)).toEqual([]);
  });

  it('a load makes the flight dearer and lower, and more than the hold or the lift is never taken', () => {
    const x = world();
    const { t } = stranded(x);
    const empty = figuresOf(x.body, t.vehicle!);
    t.vehicle!.cargo = { kind: 'fuel', n: 4000 };
    expect(loadT(t.vehicle!)).toBe(4);
    const full = figuresOf(x.body, t.vehicle!);
    expect(full.burn100).toBeGreaterThan(empty.burn100);
    expect(full.flight!.ceilKm).toBeLessThan(empty.flight!.ceilKm);
    expect(validateState(x.s.state)).toEqual([]);
    t.vehicle!.cargo = { kind: 'fuel', n: 4001 };
    expect(validateState(x.s.state).join()).toMatch(/bad cargo/);
  });

  it('is refused with a reason: no hold, not waiting, no ground to land on, somebody else\'s vehicle', () => {
    const x = world();
    const { w, t } = stranded(x);
    const ask = (u: Unit, target: number, issuer = x.st.id) => vehicleCheck(x.s.state, issuer, { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'supply', target });
    expect(ask(t, w.id)).toBeNull();
    expect(ask(w, t.id)).toMatch(/yük taşıyamaz/);
    w.vehicle!.fuel = 1000;
    expect(ask(t, w.id)).toMatch(/ikmal beklemiyor/);
    w.vehicle!.fuel = 0;
    w.angle = sectorCenter(near(x, 1, (i) => isOcean(x.body, x.body.sectors[i]!)), x.n);
    expect(ask(t, w.id)).toMatch(/iniş yeri yok/);
    const rival = x.s.state.states[1]!;
    expect(ask(t, w.id, rival.id)).toMatch(/sizin değil/);
    w.owner = rival.id;
    expect(ask(t, w.id)).toMatch(/sizin değil/);
  });

  it('grown aircraft carry biomass the same way', () => {
    const x = world('biological');
    // This home lies 2.8 km high, over what a loaded membrane wing reaches (that is refused, rightly): lower the land.
    for (const sec of x.body.sectors) if (sec.elevationM > 400) sec.elevationM = 400;
    const w = x.make('land');
    const t = x.make('air', {}, 'transport');
    // Four sectors: as far as this one goes and comes back; a crew on foot may be on its way too, so the load itself is watched.
    const at = near(x, 4, (i) => landable(x.body, t.vehicle!.look, i, x.st.id));
    w.angle = sectorCenter(at, x.n);
    w.vehicle!.fuel = 0;
    w.status = 'stalled';
    w.stallReason = 'yakıt bitti';
    x.order(t, 'supply', { target: w.id });
    let handed = false;
    for (let k = 0; k < 1440 * 4 && !handed; k++) {
      const had = t.vehicle!.cargo?.n ?? 0;
      const tank = w.vehicle!.fuel;
      x.s.tick();
      handed = had > 0 && (t.vehicle!.cargo?.n ?? 0) < had && w.vehicle!.fuel === tank + had - (t.vehicle!.cargo?.n ?? 0);
    }
    expect(handed).toBe(true);
    expect(w.vehicle!.fuel).toBeGreaterThan(0);
  });
});

describe('ARAÇ-TASARIM-3 B: saves, replays and other players', () => {
  it('a save in the middle of a loaded flight goes on tick for tick', () => {
    const x = world();
    const u = x.make('air', { power: 'm_engine' });
    const goal = near(x, 3, (i) => landable(x.body, u.vehicle!.look, i, x.st.id));
    x.order(u, 'move', { sector: goal });
    for (let k = 0; k < 600 && !(u.layer === 'atmosphere' && u.altitudeKm > 0.5); k++) x.s.tick();
    expect(u.altitudeKm).toBeGreaterThan(0.5);
    const text = createSave(cloneState(x.s.state), []);
    const back = loadSave(text);
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    const other = new Session(back.state);
    other.run(600);
    x.s.run(600);
    expect(hashState(other.state)).toBe(hashState(x.s.state));
  });

  it('another player sees an aircraft in the air and nothing of its tank, its load or its task', () => {
    const x = world();
    const rival = x.s.state.states[1]!;
    const u = x.make('air', { power: 'm_engine' }, 'transport');
    u.vehicle!.cargo = { kind: 'fuel', n: 3210 };
    const seen = projectState(x.s.state, rival.id);
    const text = JSON.stringify(seen.units.find((q) => q.id === u.id) ?? null);
    expect(text).not.toMatch(/3210|cargo|"fuel":\d/);
    const mine = projectState(x.s.state, x.st.id).units.find((q) => q.id === u.id)!;
    expect((mine.vehicle as { cargo?: unknown }).cargo).toEqual({ kind: 'fuel', n: 3210 });
  });

  it('the figures are the body\'s: the same design is another aircraft in another air', () => {
    const x = world();
    const look = x.make('air').vehicle!.look;
    const here = statsOn(look, x.body);
    const thin = { ...x.body, climate: { ...x.body.climate!, pressureMbar: Math.round(x.body.climate!.pressureMbar / 2) } };
    expect(envOf(thin).rho).toBeLessThan(envOf(x.body).rho);
    expect(statsOn(look, thin).flight!.ceilKm).toBeLessThan(here.flight!.ceilKm);
  });
});
