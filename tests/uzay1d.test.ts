/**
 * UZAY-ARAÇ-1 D: ways between bodies, several burns, controlled landing. The craft are put on their orbit by a declared fixture
 * (`orbiting`); every order and minute after it is ordinary play. The way up from a yard is tested in uzay1a–c.
 */
import { describe, expect, it } from 'vitest';
import { craftAnchor, layoutSystem } from '../src/app/scale';
import { createSave, loadSave } from '../src/persist/save';
import { projectState } from '../src/net/view';
import { validateCommand } from '../src/sim/commands';
import { settleFrame, wellMotion, wellsOf, type Well } from '../src/sim/gravity';
import { restPlace } from '../src/sim/landing';
import { flyMinute, wellEnvironment, type Fly } from '../src/sim/mission';
import { flyFor, forecast, knownWells, landingSite, planFor, returnOf, targets } from '../src/sim/missionOrders';
import { meanW } from '../src/sim/craft';
import { rotationAt, timeAt } from '../src/sim/orbit';
import { Session } from '../src/sim/session';
import type { SpaceTemplateId } from '../src/sim/spaceDesign';
import { flightOrbit, validSpaceflight, type Spaceflight } from '../src/sim/spaceflight';
import { bodyGm } from '../src/sim/physics';
import { parkingKm, type Plan } from '../src/sim/transfer';
import type { Body, Unit } from '../src/sim/types';
import { asBuilt } from '../src/sim/yard';
import { spaceYard } from './spaceYard';

/** A world whose Home has a natural moon (seed c), its orbit measured and its ground mapped unless told otherwise. */
function orbiting(o: { seed?: string; tpl?: SpaceTemplateId; fuelT?: number; around?: string; known?: string[]; mapped?: boolean } = {}) {
  const y = spaceYard({ seed: o.seed ?? 'c' });
  const S = y.s.state;
  const at = S.bodies.find((b) => b.name === (o.around ?? y.body.name))!;
  const know = (b: Body) => {
    y.st.sky![String(b.id)] = { level: 3, progress: 0 };
    if (o.mapped !== false) (y.st.mapped ??= {})[String(b.id)] = b.sectors.map((q) => q.index);
  };
  for (const b of S.bodies) if (b.kind !== 'star' && b.kind !== 'asteroid' && (!o.known || o.known.includes(b.name))) know(b);
  const { bp } = y.design(o.tpl ?? 'sp_lander');
  const { craft, kit, dryKg } = asBuilt(S, y.st, bp, y.at.index);
  const r = at.radiusKm + parkingKm(at);
  const unit: Unit = {
    id: S.nextId++, owner: y.st.id, kind: 'satellite', bodyId: at.id, layer: 'orbit', speed: 0, orbitPeriodS: 0, targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1,
    angle: 0, altitudeKm: r - at.radiusKm, craft: { ...craft!, cargo: {}, home: y.body.id },
    spaceflight: { position: { x: r, y: 0 }, velocity: { x: 0, y: Math.sqrt(bodyGm(at) / r) }, fuelKg: (o.fuelT ?? 20) * 1000, dryKg: dryKg!, powerWh: kit!.capWh, kit: kit! },
  };
  S.units.push(unit);
  const me = () => S.units.find((u) => u.id === unit.id)!;
  const plan = (body: Body, op: 'orbit' | 'land' = 'orbit', sector?: number, style: 'economic' | 'fast' = 'economic') => planFor(S, y.st.id, unit.id, { body: body.id, op, altitudeKm: parkingKm(body), ...(sector === undefined ? {} : { sector }) }, style);
  // UZAY-ARAÇ-1.1: people sent where they cannot come back from are agreed to separately (uzay11a tests the refusal).
  const order = (p: Plan, more: object = {}) => y.send({ type: 'orbit', op: 'mission', unitId: unit.id, atTick: S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal, ...(o.tpl === undefined || o.tpl === 'sp_lander' ? { risk: true as const } : {}), ...more });
  const body = (name: string) => S.bodies.find((b) => b.name === name)!;
  return { ...y, S, me, plan, order, body, unit };
}
const good = (p: ReturnType<typeof planFor>): Plan => {
  if (!p.ok) throw new Error(p.reason);
  return p;
};
const rel = (f: Fly): [number, number, number, number] => {
  let { position: p, velocity: v } = f.s;
  for (let w = f.well; w.up; w = w.up) {
    const o = OUT(w, f.t);
    p = { x: p.x + o[0], y: p.y + o[1] };
    v = { x: v.x + o[2], y: v.y + o[3] };
  }
  return [p.x, p.y, v.x, v.y];
};
const OUT = (w: Well, t: number): [number, number, number, number] => {
  const m = wellMotion(w, t);
  return [m.position.x, m.position.y, m.velocity.x, m.velocity.y];
};

describe('UZA1-04 the way to another body', () => {
  it('flies to a natural moon, is caught there and does what was forecast', () => {
    const g = orbiting({ fuelT: 20 });
    const moon = g.body('Home I');
    const p = good(g.plan(moon));
    expect(p.legs.map((l) => l.kind)).toEqual(['leave', 'capture']);
    const fuel = g.me().spaceflight!.fuelKg;
    expect(g.order(p)).toMatchObject({ ok: true });
    g.s.tick();
    const frames = new Set<number>();
    let last = g.me().altitudeKm;
    let jump = 0;
    while (g.me().spaceflight!.mission && g.S.tick < 4000) {
      const was = g.me().bodyId;
      g.s.tick();
      frames.add(g.me().bodyId);
      if (was === g.me().bodyId) jump = Math.max(jump, Math.abs(g.me().altitudeKm - last));
      last = g.me().altitudeKm;
    }
    // Hours of flight, not a jump: never more than a minute of it at a time.
    expect(g.S.tick).toBeGreaterThan(300);
    expect(jump).toBeLessThan(60 * 12);
    expect([...frames].sort()).toEqual([g.body('Home').id, moon.id].sort());
    const u = g.me();
    expect(u.bodyId).toBe(moon.id);
    expect(u.spaceflight!.result).toMatchObject({ op: 'transfer', outcome: 'done', body: moon.id });
    const o = flightOrbit(u.spaceflight!, bodyGm(moon))!;
    expect(o.eccentricity).toBeLessThan(0.05);
    expect(Math.abs(o.periapsisKm - moon.radiusKm - parkingKm(moon))).toBeLessThan(25);
    expect(fuel - u.spaceflight!.fuelKg).toBeCloseTo(p.usedKg, 1);
    expect(u.spaceflight!.result!.dvKms).toBeCloseTo(p.dvKms, 3);
  });

  it('keeps place and speed among the stars where one pull ends and the next begins', () => {
    const g = orbiting({ fuelT: 20 });
    const p = good(g.plan(g.body('Home I')));
    const wells = wellsOf(g.S.bodies);
    const s: Spaceflight = { ...g.me().spaceflight!, mission: { nodes: p.nodes, goal: p.goal, tick: 0, fuelKg: 20_000, nextId: 9, etaS: 0 } };
    let f: Fly = { well: wells.by.get(g.me().bodyId)!, t: timeAt(g.S.tick), s };
    let changes = 0;
    for (let k = 0; k < 4000 && f.s.mission && f.s.mission.nodes.length; k++) {
      const n = flyMinute(f, wellEnvironment(f.well, f.s))!;
      if (n.well !== f.well) {
        changes++;
        const a = rel(f);
        const b = rel(n);
        const v = Math.hypot(a[2], a[3]);
        // One minute at its own speed: position and speed run through.
        expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(60 * v * 1.01 + 1);
        expect(Math.hypot(b[2] - a[2], b[3] - a[3])).toBeLessThan(0.02);
        expect(settleFrame(n.well, n.s, n.t)).toBeNull();
      }
      f = n;
    }
    expect(changes).toBe(1);
  });

  it('reaches another known planet: 290 days round the star, caught and in the forecast place', () => {
    const g = orbiting({ seed: 'k21', tpl: 'sp_lander', fuelT: 25 });
    const to = g.body('Planet 2');
    const p = good(g.plan(to));
    expect(p.totalS).toBeGreaterThan(100 * 86_400);
    expect(p.end.well.id).toBe(to.id);
    const o = flightOrbit(p.end.s, bodyGm(to))!;
    expect(o.apoapsisKm).toBeLessThan(p.end.well.soiKm);
    expect(o.periapsisKm - to.radiusKm).toBeGreaterThan(to.atmosphereKm);
    // The same minutes the game flies, from just before the first burn: not the leaps of the forecast.
    const wells = wellsOf(g.S.bodies);
    const lead = Math.floor((p.nodes[0]!.t - 3600) / 60) * 60;
    const start = forecast(g.S, g.st, { ...g.me(), spaceflight: g.me().spaceflight! }, null, lead - timeAt(g.S.tick) - 3 * 86_400);
    let f: Fly = { ...start!.end!, s: { ...start!.end!.s, mission: { nodes: p.nodes, goal: p.goal, tick: 0, fuelKg: 25_000, nextId: 9, etaS: 0 } } };
    expect(f.t).toBeLessThanOrEqual(p.nodes[0]!.t);
    const seen = new Set([f.well.id]);
    while (f.t < p.end.t) {
      f = flyMinute(f, wellEnvironment(f.well, f.s, meanW(f.s.kit, g.S.bodies, f.well.body, Math.hypot(f.s.position.x, f.s.position.y), f.t)))!;
      seen.add(f.well.id);
    }
    expect(seen.has(wells.root.id)).toBe(true);
    expect(f.well.id).toBe(to.id);
    const r = flightOrbit(f.s, bodyGm(to))!;
    expect(Math.abs(r.periapsisKm - o.periapsisKm)).toBeLessThan(60);
  }, 60_000);

  it('offers the fast way only where it is another way', () => {
    const g = orbiting({ seed: 'k21', tpl: 'sp_lander', fuelT: 27 });
    const eco = good(g.plan(g.body('Planet 2')));
    const fast = g.plan(g.body('Planet 2'), 'orbit', undefined, 'fast');
    if (fast.ok) {
      expect(fast.totalS).toBeLessThanOrEqual(eco.totalS);
      expect(fast.dvKms).toBeGreaterThanOrEqual(eco.dvKms - 0.05);
    } else expect(fast.reason).toMatch(/itici/);
  });

  it('knows no way to what was not measured, and says so', () => {
    const g = orbiting({ known: ['Home'] });
    const moon = g.body('Home I');
    expect(targets(g.S, g.st).map((b) => b.name)).toEqual(['Home']);
    expect(knownWells(g.S, g.st).by.has(moon.id)).toBe(false);
    expect(g.plan(moon)).toEqual({ ok: false, reason: 'hedefin yörüngesi ölçülmedi: gözlemevi veya yakın geçiş gerekir' });
    // Nor does an order with nodes from elsewhere pass.
    const q = orbiting();
    const p = good(q.plan(q.body('Home I')));
    expect(g.order(p)).toMatchObject({ ok: false });
    // Orbit measured, ground never seen: into orbit yes, down no.
    const h = orbiting({ mapped: false });
    expect(h.plan(h.body('Home I')).ok).toBe(true);
    expect(h.plan(h.body('Home I'), 'land', 3)).toMatchObject({ ok: false, reason: expect.stringMatching(/görülmedi/) });
    expect(landingSite(h.st, h.body('Home I'))).toBeNull();
  });
});

describe('UZA1-04 orders', () => {
  it('cancels in flight: place and what was burnt stay, a new order starts from there', () => {
    const g = orbiting();
    const p = good(g.plan(g.body('Home I')));
    g.order(p);
    g.s.tick();
    g.until(() => g.me().spaceflight!.mission!.nodes.length === 1 && !g.me().spaceflight!.burn, 40);
    const before = structuredClone(g.me().spaceflight!);
    expect(before.fuelKg).toBeLessThan(20_000);
    expect(g.send({ type: 'orbit', op: 'cancel', unitId: g.unit.id, atTick: g.S.tick })).toMatchObject({ ok: true });
    g.s.tick();
    const s = g.me().spaceflight!;
    expect(s.mission).toBeUndefined();
    expect(s.result).toMatchObject({ outcome: 'cancelled', op: 'transfer' });
    expect(s.fuelKg).toBe(before.fuelKg);
    expect(Math.hypot(s.position.x - before.position.x, s.position.y - before.position.y)).toBeLessThan(60 * 12);
    expect(g.send({ type: 'orbit', op: 'cancel', unitId: g.unit.id, atTick: g.S.tick })).toMatchObject({ ok: false });
    // From half way the same moon is still a goal.
    expect(good(g.plan(g.body('Home I'))).end.well.body.name).toBe('Home I');
  });

  it('refuses what is late, too dear, foreign, malformed or leads nowhere, and changes nothing', () => {
    const g = orbiting();
    const p = good(g.plan(g.body('Home I')));
    const was = JSON.stringify(g.me());
    expect(g.order(p, { maxKg: p.usedKg / 2 })).toMatchObject({ ok: false, reason: expect.stringMatching(/pahalandı/) });
    expect(g.order(p, { nodes: p.nodes.map((n) => ({ ...n, along: n.along * 0.8 })) })).toMatchObject({ ok: false, reason: expect.stringMatching(/hedefe götürmüyor/) });
    expect(g.order(p, { nodes: [] })).toMatchObject({ ok: false });
    expect(g.order(p, { nodes: [{ id: 1, t: NaN, along: 1, out: 0, at: g.unit.bodyId }] })).toMatchObject({ ok: false });
    expect(g.order(p, { nodes: Array.from({ length: 13 }, (_, i) => ({ id: i + 1, t: timeAt(g.S.tick) + 600 * (i + 1), along: 0.001, out: 0, at: g.unit.bodyId })) })).toMatchObject({ ok: false });
    expect(g.order(p, { goal: { ...p.goal, body: 99_999 } })).toMatchObject({ ok: false });
    expect(validateCommand(g.S, { issuer: 4242, cmd: { type: 'orbit', op: 'mission', unitId: g.unit.id, atTick: g.S.tick, nodes: p.nodes, goal: p.goal } })).toMatchObject({ ok: false });
    g.s.submit({ issuer: 4242, cmd: { type: 'orbit', op: 'mission', unitId: g.unit.id, atTick: g.S.tick, nodes: p.nodes, goal: p.goal } });
    expect(JSON.stringify(g.me())).toBe(was);
    g.s.run(Math.ceil((p.nodes[0]!.t - timeAt(g.S.tick)) / 60) + 1);
    expect(g.me().spaceflight!.mission).toBeUndefined();
    expect(g.order(p)).toMatchObject({ ok: false, reason: expect.stringMatching(/zamanı geçti/) });
  });

  it('meets its burns at the moment that was shown, however long the player looked and at any speed of the clock', () => {
    const g = orbiting();
    const p = good(g.plan(g.body('Home I')));
    const wait = Math.floor((p.nodes[0]!.t - timeAt(g.S.tick)) / 60) - 2;
    const a = orbiting();
    g.order(p);
    g.s.run(wait + 600);
    a.s.run(Math.max(0, wait));
    a.order(p);
    a.s.run(600);
    expect(a.S.tick).toBe(g.S.tick);
    expect(a.me().spaceflight!.position).toEqual(g.me().spaceflight!.position);
    expect(a.me().spaceflight!.fuelKg).toBe(g.me().spaceflight!.fuelKg);
  });

  it('lets several burns of one plan be moved, added and removed; their numbers stay', () => {
    const g = orbiting();
    const now = timeAt(g.S.tick);
    const at = g.unit.bodyId;
    const nodes = [{ id: 1, t: now + 1200, along: 0.05, out: 0, at }, { id: 2, t: now + 4800, along: 0.03, out: 0.01, at }, { id: 5, t: now + 9000, along: -0.02, out: 0, at }];
    expect(g.send({ type: 'orbit', op: 'mission', unitId: g.unit.id, atTick: g.S.tick, nodes })).toMatchObject({ ok: true });
    g.s.run(40);
    expect(g.me().spaceflight!.mission!.nodes.map((n) => n.id)).toEqual([2, 5]);
    // The player takes out the last, moves the second, adds one: the flight goes on with the same executor.
    const left = [{ ...nodes[1]!, t: now + 6000 }, { id: 6, t: now + 7800, along: 0.01, out: 0, at }];
    expect(g.send({ type: 'orbit', op: 'mission', unitId: g.unit.id, atTick: g.S.tick, nodes: left })).toMatchObject({ ok: true });
    g.s.tick();
    expect(g.me().spaceflight!.mission).toMatchObject({ nextId: 7, nodes: [{ id: 2, t: now + 6000 }, { id: 6 }] });
    const look = forecast(g.S, g.st, g.me(), g.me().spaceflight!.mission!)!;
    g.until(() => !g.me().spaceflight!.mission, 10);
    const s = g.me().spaceflight!;
    expect(s.result).toMatchObject({ op: 'node', outcome: 'done' });
    expect(s.fuelKg).toBeCloseTo(look.end!.s.fuelKg, 3);
    // 50 + 31.6 + 10 m/s in all.
    expect(s.result!.dvKms).toBeCloseTo(0.05 + Math.hypot(0.03, 0.01) + 0.01, 3);
  });

  it('is the same after saving and loading in the wait, the burn, the coast and the landing', () => {
    const g = orbiting();
    const moon = g.body('Home I');
    const p = good(g.plan(moon, 'land', landingSite(g.st, moon)!));
    g.order(p);
    g.s.tick();
    const stops: [string, () => boolean][] = [
      ['wait', () => true],
      ['burn', () => !!g.me().spaceflight!.burn],
      ['coast', () => g.me().spaceflight!.mission!.nodes.length < p.nodes.length && !g.me().spaceflight!.burn],
      ['landing', () => !!g.me().spaceflight!.land],
    ];
    const copies: Session[] = [];
    const saw: string[] = [];
    for (const [name, here] of stops) {
      while (!here() && g.S.tick < 5000) g.s.tick();
      expect(here(), name).toBe(true);
      const back = loadSave(createSave(g.S, []));
      copies.push(new Session(back.state));
      saw.push(name);
    }
    g.until(() => !!g.me().spaceflight!.landed, 20);
    const end = g.me();
    for (const [i, c] of copies.entries()) {
      while (c.state.tick < g.S.tick) c.tick();
      expect(c.state.units.find((u) => u.id === g.unit.id), saw[i]!).toEqual(end);
    }
  }, 60_000);
});

describe('UZA1-04 controlled landing', () => {
  it('comes down in the chosen sector of a turning moon, slowly, and stands there', () => {
    for (const sector of [2, 9]) {
      const g = orbiting();
      const moon = g.body('Home I');
      const p = good(g.plan(moon, 'land', sector));
      expect(p.legs.at(-1)!.kind).toBe('descend');
      expect(g.order(p)).toMatchObject({ ok: true });
      g.s.tick();
      g.until(() => !g.me().spaceflight!.mission, 100);
      const u = g.me();
      expect(u.spaceflight!.result).toMatchObject({ op: 'land', outcome: 'done' });
      expect(u.spaceflight!.landed).toMatchObject({ sector });
      expect(u.spaceflight!.landed!.speedMs).toBeLessThan(8);
      expect(u.spaceflight!.impact).toBeUndefined();
      expect(u).toMatchObject({ layer: 'surface', bodyId: moon.id, altitudeKm: 0 });
      expect(Math.floor(u.angle * moon.sectors.length)).toBe(sector);
      // It turns with the ground and no engine runs.
      const a0 = Math.atan2(u.spaceflight!.position.y, u.spaceflight!.position.x);
      const r0 = rotationAt(moon, timeAt(g.S.tick));
      const fuel = u.spaceflight!.fuelKg;
      g.s.run(600);
      const s = g.me().spaceflight!;
      const turned = (Math.atan2(s.position.y, s.position.x) - a0) / (2 * Math.PI) - (rotationAt(moon, timeAt(g.S.tick)) - r0);
      expect(Math.abs(turned - Math.round(turned))).toBeLessThan(1e-6);
      expect(s.fuelKg).toBe(fuel);
      expect(g.me().angle).toBeCloseTo(u.angle, 9);
      // Standing on a body is no colony: no owner, people or ore came of it.
      expect(moon.sectors[sector]!.owner).toBeNull();
      expect(moon.sectors[sector]!.population).toBe(0);
      expect(g.st.life!.colonies).toHaveLength(1);
      expect(g.st.known![String(moon.id)]).toContain(sector);
    }
  }, 60_000);

  it('comes down through air on shield and parachutes, and not without them', () => {
    const g = orbiting({ seed: 'k21', tpl: 'sp_lander', fuelT: 6 });
    const home = g.body('Home');
    const p = good(g.plan(home, 'land', g.at.index));
    expect(p.dvKms).toBeLessThan(1.5);
    expect(g.order(p)).toMatchObject({ ok: true });
    g.s.tick();
    g.until(() => !g.me().spaceflight!.mission, 40);
    expect(g.me().spaceflight!.landed).toMatchObject({ sector: g.at.index });
    expect(g.me().spaceflight!.landed!.speedMs).toBeLessThan(8);
    const bare = orbiting({ seed: 'k21', tpl: 'sp_probe', fuelT: 6 });
    expect(bare.plan(bare.body('Home'), 'land', bare.at.index)).toMatchObject({ ok: false });
  });

  it('has no use for a parachute where there is no air, and none for a landing without propellant', () => {
    const g = orbiting({ fuelT: 20 });
    const moon = g.body('Home I');
    const s = g.me().spaceflight!;
    const kit = { ...s.kit! };
    const withChute = good(g.plan(moon, 'land', 4)).usedKg;
    g.me().spaceflight = { ...s, kit: { ...kit, chute: 0 } as typeof kit };
    const without = g.plan(moon, 'land', 4);
    if (without.ok) expect(without.usedKg).toBeCloseTo(withChute, 6);
    g.me().spaceflight = { ...s, fuelKg: 9000 };
    expect(g.plan(moon, 'land', 4)).toMatchObject({ ok: false, reason: expect.stringMatching(/itici|yakıt/) });
  });

  it('cannot be stopped once the landing has begun; without its engine it strikes the ground, and that is no landing', () => {
    const g = orbiting();
    const moon = g.body('Home I');
    g.order(good(g.plan(moon, 'land', 4)));
    g.s.tick();
    while (!g.me().spaceflight!.land?.brake && g.S.tick < 5000) g.s.tick();
    expect(g.send({ type: 'orbit', op: 'cancel', unitId: g.unit.id, atTick: g.S.tick })).toMatchObject({ ok: false, reason: expect.stringMatching(/iniş başladı/) });
    // Declared fault: the tank is empty in the middle of it.
    g.me().spaceflight!.fuelKg = 0;
    g.until(() => !g.me().spaceflight!.mission, 20);
    expect(g.me().spaceflight!.landed).toBeUndefined();
    expect(g.me().spaceflight!.impact).toBeDefined();
    expect(g.me().spaceflight!.result).toMatchObject({ op: 'land', outcome: 'lost' });
    expect(g.me().status).toBe('stalled');
  });

  it('starts again on its own engine and comes home; what it carries is unloaded only at an own place', () => {
    const g = orbiting({ seed: 'k21', tpl: 'sp_lander', fuelT: 6 });
    const home = g.body('Home');
    g.me().craft!.cargo = { components: 3 };
    g.me().spaceflight!.dryKg += 3000;
    const own = g.at.index;
    const far = home.sectors.find((q) => q.owner === null && !restPlace(home, q.index).liquid)!.index;
    const land = (sector: number) => {
      expect(g.order(good(g.plan(home, 'land', sector)))).toMatchObject({ ok: true });
      g.s.tick();
      g.until(() => !g.me().spaceflight!.mission, 40);
      expect(g.me().spaceflight!.landed).toMatchObject({ sector });
    };
    land(far);
    const rec = { type: 'orbit' as const, op: 'recover' as const, unitId: g.unit.id, atTick: g.S.tick };
    expect(g.send(rec)).toMatchObject({ ok: false, reason: expect.stringMatching(/kendi karonuzda/) });
    expect(g.me().craft!.cargo).toEqual({ components: 3 });
    // 6 t of propellant do not lift it off Home again.
    expect(g.send({ ...rec, op: 'liftoff' })).toMatchObject({ ok: false });
    const h = orbiting({ seed: 'k21', tpl: 'sp_lander', fuelT: 6 });
    h.me().craft!.cargo = { components: 3 };
    h.me().spaceflight!.dryKg += 3000;
    expect(h.order(good(h.plan(h.body('Home'), 'land', own)))).toMatchObject({ ok: true });
    h.s.tick();
    h.until(() => !!h.me().spaceflight!.landed, 40);
    const left = h.me().spaceflight!.fuelKg;
    expect(h.send({ ...rec, unitId: h.unit.id })).toMatchObject({ ok: true });
    h.s.tick();
    expect(h.S.units.some((u) => u.id === h.unit.id)).toBe(false);
    const back = h.col.yard!.ready[0]!;
    expect(back).toMatchObject({ sector: own, fuelKg: Math.floor(left) });
    const got = () => (h.col.stores.find((q) => q.sector === own)?.stock.components ?? 0) + (h.col.yard!.ready[0]!.craft!.cargo.components ?? 0);
    expect(got()).toBeGreaterThanOrEqual(3);
    // ASTEROİT-1: the store there is full (the fixture's heaps), so the load waits aboard and says so; with room it goes in.
    h.s.run(60);
    expect(h.col.yard!.ready[0]!).toMatchObject({ wait: expect.stringMatching(/yer yok/), craft: { cargo: { components: 3 } } });
    for (const q of h.col.stores) q.stock = {};
    delete h.col.loads;
    h.s.run(60);
    expect(h.col.yard!.ready[0]!.craft!.cargo).toEqual({});
  });

  it('starts from a moon with enough in the tank, and tells beforehand whether the way home is open', () => {
    const g = orbiting({ fuelT: 24 });
    const moon = g.body('Home I');
    const p = good(g.plan(moon, 'land', landingSite(g.st, moon)!));
    const oneWay = returnOf(g.S, g.st, p.end, g.body('Home'));
    const rich = returnOf(g.S, g.st, { ...p.end, s: { ...p.end.s, fuelKg: 20_000 } }, g.body('Home'));
    expect(rich).toMatchObject({ ok: true });
    if (!oneWay.ok) expect(oneWay.reason).toMatch(/tek yön/);
    g.order(p);
    g.s.tick();
    g.until(() => !!g.me().spaceflight!.landed, 60);
    g.me().spaceflight!.fuelKg = 12_000; // declared: a tanker does not exist yet
    expect(g.send({ type: 'orbit', op: 'liftoff', unitId: g.unit.id, atTick: g.S.tick })).toMatchObject({ ok: true });
    g.s.tick();
    expect(g.me().layer).toBe('orbit');
    g.until(() => g.me().spaceflight!.ascentS === undefined, 5);
    const o = flightOrbit(g.me().spaceflight!, bodyGm(moon))!;
    expect(o.periapsisKm).toBeGreaterThan(moon.radiusKm + 25);
    expect(g.plan(g.body('Home'))).toMatchObject({ ok: true });
  });
});

describe('UZA1-04 what others see, what is stored, what is drawn', () => {
  it('shows a rival neither the plan nor the craft between the stars', () => {
    const g = orbiting({ fuelT: 20 });
    g.order(good(g.plan(g.body('Home I'))));
    g.s.tick();
    const rival = structuredClone(g.st);
    rival.id = 777;
    rival.name = 'Rakip';
    rival.life!.colonies = [];
    g.S.states.push(rival);
    const see = () => projectState(g.S, 777).units.find((u) => u.id === g.unit.id) as Partial<Unit> | undefined;
    for (const k of ['mission', 'spaceflight', 'fuelKg']) expect(JSON.stringify(see() ?? {})).not.toContain(k);
    const star = g.S.bodies.find((b) => b.kind === 'star')!;
    g.me().bodyId = star.id;
    expect(see()).toBeUndefined();
    expect(projectState(g.S, g.st.id).units.find((u) => u.id === g.unit.id)).toMatchObject({ bodyId: star.id });
  });

  it('stores only whole missions', () => {
    const g = orbiting();
    const p = good(g.plan(g.body('Home I')));
    const s: Spaceflight = { ...g.me().spaceflight!, mission: { nodes: p.nodes, goal: p.goal, tick: 1, fuelKg: 20_000, nextId: 4, etaS: 9e4 } };
    expect(validSpaceflight(s)).toBe(true);
    const bad = (m: object) => validSpaceflight({ ...s, mission: { ...s.mission!, ...m } });
    expect(bad({ nodes: [{ id: 1, t: 'x', along: 0, out: 0, at: 1 }] })).toBe(false);
    expect(bad({ nodes: [...p.nodes, ...p.nodes] })).toBe(false);
    expect(bad({ goal: { body: 1, op: 'fly', altitudeKm: 5 } })).toBe(false);
    expect(validSpaceflight({ ...s, landed: { sector: -1, angle: 0, speedMs: 1 } } as Spaceflight)).toBe(false);
  });

  it('draws the way without a jump, also where the pull changes', () => {
    const g = orbiting();
    const p = good(g.plan(g.body('Home I')));
    g.order(p);
    g.s.tick();
    let last: { x: number; y: number } | null = null;
    let most = 0;
    while (g.me().spaceflight!.mission && g.S.tick < 4000) {
      g.s.tick();
      const u = g.me();
      const t = timeAt(g.S.tick);
      const layout = layoutSystem(g.S, t);
      const b = g.S.bodies.find((x) => x.id === u.bodyId)!;
      const home = layout.get(g.body('Home').id)!;
      const a = craftAnchor(g.S, b, layout.get(b.id)!, u.spaceflight!.position);
      const q = { x: a.x - home.x, y: a.y - home.y };
      // Low orbits really go round fast; far out there must be no leap.
      if (last && u.altitudeKm > 3 * b.radiusKm) most = Math.max(most, Math.hypot(q.x - last.x, q.y - last.y));
      last = q;
    }
    expect(most).toBeLessThan(1.5);
  });

  it('leaves the plan of a craft alone when the player only looks', () => {
    const g = orbiting();
    const was = JSON.stringify(g.S);
    good(g.plan(g.body('Home I')));
    flyFor(g.S, g.st, g.me());
    expect(JSON.stringify(g.S)).toBe(was);
  });
});
