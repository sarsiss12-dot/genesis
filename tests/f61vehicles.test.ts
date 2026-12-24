// F6.1-05: propulsion only while moving (parked: zero), aircraft forced landing (no free hovering),
// medium limits of sub/sea/land, mechanical vs organic templates of the same role.
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { reconcileAll } from '../src/sim/economy';
import { isOcean, sectorCenter, sectorOf } from '../src/sim/coords';
import { classPass, designIssues, EMERGENCY_DAMAGE, moveVehicle, route, spawnVehicle, template, VEHICLE_TECH } from '../src/sim/vehicles';
import type { Blueprint, VehicleClass, VehicleStyle } from '../src/sim/types';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';
import { setOne } from './stock';

function world(style: VehicleStyle = 'mechanical') {
  const s = Session.fromConfig(testConfig({ seed: 'f61-veh', species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000, vehicleStyle: style }));
  const st = s.state.states[0]!;
  st.research!.done = [...new Set([...st.research!.done, VEHICLE_TECH, 'B_PROPELLANT', 'A_BIOMASS', 'B_GEOLOGY', 'A_AQUA_LIFE', 'B_SUBSEA_BUILD'])].sort();
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  reconcileAll(s.state);
  return { s, st, body, col };
}
const bpOf = (cls: VehicleClass, style: VehicleStyle, id = 900): Blueprint => ({ id, rev: 1, name: cls, cls, role: 'scout', style, parts: template(cls, 'scout', style), seed: 1 }) as Blueprint;

describe('F6.1-05 propulsion, parking and forced landing', () => {
  it('a parked vehicle of every class burns no propulsion fuel for three days (fuel never falls, 0 km)', () => {
    const x = world();
    const n = x.body.sectors.length;
    const sea = x.body.sectors.find((q) => isOcean(x.body, q))!.index;
    const land = x.body.sectors.find((q) => !isOcean(x.body, q))!.index;
    const us = (['land', 'air', 'sea', 'sub'] as const).map((c) => {
      const u = spawnVehicle(x.s.state, x.st.id, x.body, bpOf(c, 'mechanical'), c === 'sea' || c === 'sub' ? sea : land);
      u.angle = sectorCenter(c === 'sea' || c === 'sub' ? sea : land, n);
      u.vehicle!.fuel = 500;
      return u;
    });
    x.s.run(72 * 60);
    // Never less (a vehicle parked at a dock may be refilled from the real stock), and no distance.
    for (const u of us) {
      expect(u.vehicle!.fuel, u.vehicle!.look.cls).toBeGreaterThanOrEqual(500);
      expect(u.vehicle!.km).toBe(0);
    }
  });

  it('an aircraft out of fuel over the sea makes a forced landing: damaged, task dropped, no resume', () => {
    const x = world();
    const n = x.body.sectors.length;
    const seas = x.body.sectors.filter((q) => isOcean(x.body, q)).map((q) => q.index);
    expect(seas.length).toBeGreaterThan(2);
    const from = seas[0]!;
    const u = spawnVehicle(x.s.state, x.st.id, x.body, bpOf('air', 'mechanical'), from);
    u.angle = sectorCenter(from, n);
    u.vehicle!.fuel = 1; // enough for a few km only
    u.vehicle!.condition = 1000;
    u.targetAngle = sectorCenter((from + Math.floor(n / 2)) % n, n);
    u.status = 'moving';
    u.vehicle!.task = { kind: 'move', sector: (from + Math.floor(n / 2)) % n };
    x.s.run(4 * 60);
    expect(u.status).toBe('stalled');
    expect(u.stallReason ?? '').toContain('acil iniş');
    expect(u.vehicle!.task.kind).toBe('idle');
    expect(u.vehicle!.resume).toBeUndefined();
    expect(u.vehicle!.condition).toBeLessThanOrEqual(1000 - EMERGENCY_DAMAGE);
  });

  it('a vehicle entering its target sector from the far side stops at the centre (no border oscillation)', () => {
    const x = world();
    const n = x.body.sectors.length;
    const u = spawnVehicle(x.s.state, x.st.id, x.body, bpOf('air', 'mechanical'), 0);
    u.angle = sectorCenter(0, n);
    u.vehicle!.fuel = 3000;
    u.targetAngle = sectorCenter(n - 3, n); // across the 0/360 seam, entered from the + side
    u.status = 'moving';
    let ticks = 0;
    while (u.status === 'moving' && ticks < 200) {
      moveVehicle(x.s.state, u, []);
      ticks++;
    }
    expect(u.status).toBe('idle');
    expect(sectorOf(u.angle, n)).toBe(n - 3);
    expect(ticks).toBeLessThan(120); // K2-0 tempo: a lap takes 1-2 days, three sectors a couple of hours
  });

  it('submarines and ships stay in liquid sectors, land vehicles on land; air passes both', () => {
    const x = world();
    const b = x.body;
    const n = b.sectors.length;
    const land = b.sectors.find((q) => !isOcean(b, q))!.index;
    const sea = b.sectors.find((q) => isOcean(b, q))!.index;
    expect(classPass(b, 'sub')(land)).toBe(false);
    expect(classPass(b, 'sea')(land)).toBe(false);
    expect(classPass(b, 'land')(sea)).toBe(false);
    expect(classPass(b, 'air')(land) && classPass(b, 'air')(sea)).toBe(true);
    expect(route(n, sea, land, classPass(b, 'sub'))).toBeNull();
  });

  it('mechanical and organic scouts of the same role are different, valid designs', () => {
    const x = world();
    for (const cls of ['land', 'sub'] as const) {
      const m = template(cls, 'scout', 'mechanical');
      const o = template(cls, 'scout', 'biological');
      expect(JSON.stringify(m)).not.toBe(JSON.stringify(o));
      expect(designIssues(x.s.state, x.st, cls, 'mechanical', m)).toEqual([]);
    }
  });
});

describe('F6.2-03 stalled at a dock', () => {
  it('a land vehicle out of fuel inside its dock sector is refuelled there and resumes its task', () => {
    const x = world();
    const n = x.body.sectors.length;
    const home = x.body.sectors.filter((q) => q.owner === x.st.id && !isOcean(x.body, q)).sort((a, b) => b.population - a.population)[0]!;
    setOne(x.s.state, x.col, 'fuel', 5000);
    const u = spawnVehicle(x.s.state, x.st.id, x.body, bpOf('land', 'mechanical'), home.index);
    u.angle = sectorCenter(home.index, n) + 0.3 / n;
    u.status = 'stalled';
    u.stallReason = 'yakıt bitti';
    u.vehicle!.fuel = 0;
    u.vehicle!.task = { kind: 'idle' };
    u.vehicle!.resume = { kind: 'patrol', a: home.index, b: (home.index + 1) % n } as never;
    expect(sectorOf(u.angle, n)).toBe(home.index);
    const seen = new Set<string>();
    for (let h = 0; h < 6; h++) {
      x.s.run(60);
      seen.add(u.vehicle!.task.kind);
    }
    expect(u.status).not.toBe('stalled');
    expect(u.vehicle!.fuel).toBeGreaterThan(0);
    // Back on patrol (it may divert to refuel again later: then patrol is its resume task).
    expect(seen.has('patrol')).toBe(true);
    const v = u.vehicle as { task: { kind: string }; resume?: { kind: string } };
    expect(v.task.kind === 'patrol' || v.resume?.kind === 'patrol').toBe(true);
  });
});
