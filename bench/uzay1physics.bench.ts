/**
 * UZAY-ARAÇ-1 E: whole flights against independent reckoning, and what worlds of other size, air and stars ask for. The craft are a declared
 * set-up (put on their orbit); no game code knows of it.
 */
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TICK_SECONDS } from '../src/sim/constants';
import { planFor } from '../src/sim/missionOrders';
import { relativeOrbitPosition, timeAt } from '../src/sim/orbit';
import { bodyGm } from '../src/sim/physics';
import { flightOrbit } from '../src/sim/spaceflight';
import { parkingKm } from '../src/sim/transfer';
import { asBuilt, launchOptions } from '../src/sim/yard';
import type { Body, Unit } from '../src/sim/types';
import { spaceYard } from '../tests/spaceYard';

function craftOn(o: { seed: string; starCount?: 1 | 2 | 3; fuelT: number; tpl?: 'sp_lander' | 'sp_probe'; around?: (b: Body) => boolean }) {
  const y = spaceYard({ seed: o.seed, ...(o.starCount ? { starCount: o.starCount } : {}) });
  const S = y.s.state;
  for (const b of S.bodies) if (b.kind !== 'star' && b.kind !== 'asteroid') {
    y.st.sky![String(b.id)] = { level: 3, progress: 0 };
    (y.st.mapped ??= {})[String(b.id)] = b.sectors.map((q) => q.index);
  }
  const at = (o.around && S.bodies.find(o.around)) || y.body;
  const { bp } = y.design(o.tpl ?? 'sp_lander');
  const { craft, kit, dryKg } = asBuilt(S, y.st, bp, y.at.index);
  const r = at.radiusKm + parkingKm(at);
  const unit: Unit = { id: S.nextId++, owner: y.st.id, kind: 'satellite', bodyId: at.id, layer: 'orbit', speed: 0, orbitPeriodS: 0, targetAngle: null, status: 'moving', stallReason: null, explore: false, surveyEnd: -1, angle: 0, altitudeKm: r - at.radiusKm, craft: { ...craft!, cargo: {}, home: y.body.id }, spaceflight: { position: { x: r, y: 0 }, velocity: { x: 0, y: Math.sqrt(bodyGm(at) / r) }, fuelKg: o.fuelT * 1000, dryKg: dryKg!, powerWh: kit!.capWh, kit: kit! } };
  S.units.push(unit);
  return { ...y, S, at, id: unit.id, me: () => S.units.find((u) => u.id === unit.id)! };
}
const out: Record<string, unknown> = {};
const save = () => process.env.UZ_OUT && writeFileSync(process.env.UZ_OUT, JSON.stringify(out, null, 1));

it('a coast to the moon against a direct reckoning with both pulls at once', () => {
  const rows = [];
  for (const seed of ['c', 'f', 's2']) {
    const g = craftOn({ seed, fuelT: 28 });
    const moon = g.S.bodies.filter((b) => b.orbit?.parentId === g.body.id).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0];
    if (!moon) continue;
    const p = planFor(g.S, g.st.id, g.id, { body: moon.id, op: 'orbit', altitudeKm: parkingKm(moon) });
    if (!p.ok) { rows.push({ seed, moon: moon.name, plan: p.reason }); continue; }
    g.send({ type: 'orbit', op: 'mission', unitId: g.id, atTick: g.S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal });
    // After the first burn is over, up to the moment the moon's ground is nearest.
    const f0 = g.me().spaceflight!.fuelKg;
    while (g.me().spaceflight!.fuelKg === f0) g.s.tick();
    g.s.run(2);
    while (g.me().spaceflight!.burn) g.s.tick();
    let q = { ...g.me().spaceflight!.position };
    let v = { ...g.me().spaceflight!.velocity };
    const gmH = bodyGm(g.body), gmM = bodyGm(moon);
    let t = timeAt(g.S.tick);
    const acc = (x: number, yy: number, at: number) => {
      const m = relativeOrbitPosition(moon.orbit!, at);
      const rH = Math.hypot(x, yy) ** 3, dx = x - m.x, dy = yy - m.y, rM = Math.hypot(dx, dy) ** 3, r0 = Math.hypot(m.x, m.y) ** 3;
      // In the frame of the planet, which the moon pulls too.
      return { x: (-gmH * x) / rH - (gmM * dx) / rM - (gmM * m.x) / r0, y: (-gmH * yy) / rH - (gmM * dy) / rM - (gmM * m.y) / r0 };
    };
    let atEntryKm = 0, atEntryMs = 0, hours = 0;
    while (g.me().bodyId === g.body.id) {
      const h = 1;
      for (let k = 0; k < TICK_SECONDS / h; k++) {
        const a1 = acc(q.x, q.y, t), a2 = acc(q.x + (h / 2) * v.x, q.y + (h / 2) * v.y, t + h / 2);
        const a3 = acc(q.x + (h / 2) * v.x + (h * h / 4) * a1.x, q.y + (h / 2) * v.y + (h * h / 4) * a1.y, t + h / 2);
        const a4 = acc(q.x + h * v.x + (h * h / 2) * a2.x, q.y + h * v.y + (h * h / 2) * a2.y, t + h);
        q = { x: q.x + h * v.x + (h * h / 6) * (a1.x + a2.x + a3.x), y: q.y + h * v.y + (h * h / 6) * (a1.y + a2.y + a3.y) };
        v = { x: v.x + (h / 6) * (a1.x + 2 * a2.x + 2 * a3.x + a4.x), y: v.y + (h / 6) * (a1.y + 2 * a2.y + 2 * a3.y + a4.y) };
        t += h;
      }
      g.s.tick();
      hours += 1 / 60;
      const u = g.me();
      if (u.bodyId === g.body.id) {
        atEntryKm = Math.hypot(u.spaceflight!.position.x - q.x, u.spaceflight!.position.y - q.y);
        atEntryMs = 1000 * Math.hypot(u.spaceflight!.velocity.x - v.x, u.spaceflight!.velocity.y - v.y);
      }
    }
    while (g.me().spaceflight!.mission) g.s.tick();
    const o = flightOrbit(g.me().spaceflight!, gmM)!;
    rows.push({ seed, moon: moon.name, moonR: Math.round(moon.radiusKm), wayKm: Math.round(moon.orbit!.radiusKm), hours: +hours.toFixed(1), apartAtEntryKm: +atEntryKm.toFixed(1), apartAtEntryMs: +atEntryMs.toFixed(1), shareOfWay: +(atEntryKm / moon.orbit!.radiusKm).toFixed(4), planPeriKm: +(flightOrbit(p.end.s, gmM)!.periapsisKm - moon.radiusKm).toFixed(1), realPeriKm: +(o.periapsisKm - moon.radiusKm).toFixed(1), realApoKm: o.apoapsisKm && +(o.apoapsisKm - moon.radiusKm).toFixed(1), outcome: g.me().spaceflight!.result?.outcome });
  }
  out.moon = rows;
  save();
  expect(rows.length).toBeGreaterThan(1);
}, 110_000);

it.each([1, 2, 3] as const)('to another planet under %i stars', (starCount) => {
  const rows = [];
  for (const seed of ['k21', 'c']) {
    const g = craftOn({ seed, starCount, fuelT: 24 });
    const goal = g.S.bodies.filter((b) => b.kind === 'planet' && b.id !== g.body.id && b.surfaceKind === 'rocky').sort((a, b) => Math.abs(a.orbit!.radiusKm - g.body.orbit!.radiusKm) - Math.abs(b.orbit!.radiusKm - g.body.orbit!.radiusKm));
    let done = null;
    const why: string[] = [];
    for (const b of goal) {
      const p = planFor(g.S, g.st.id, g.id, { body: b.id, op: 'orbit', altitudeKm: parkingKm(b) });
      if (!p.ok) { why.push(`${b.name}: ${p.reason}`); continue; }
      g.send({ type: 'orbit', op: 'mission', unitId: g.id, atTick: g.S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal });
      const before = g.me().spaceflight!.fuelKg;
      for (let d = 0; d < 900 && (d < 1 || g.me().spaceflight!.mission); d++) g.s.run(1440);
      const u = g.me();
      const o = flightOrbit(u.spaceflight!, bodyGm(b));
      done = { to: b.name, planDvKms: +p.dvKms.toFixed(3), planDays: +(p.totalS / 86400).toFixed(1), planKg: Math.round(p.usedKg), realKg: Math.round(before - u.spaceflight!.fuelKg), arrived: u.bodyId === b.id, outcome: u.spaceflight!.result?.outcome, periKm: o && Math.round(o.periapsisKm - b.radiusKm), apoKm: o?.apoapsisKm ? Math.round(o.apoapsisKm - b.radiusKm) : null };
      break;
    }
    rows.push({ seed, starCount, stars: g.S.bodies.filter((b) => b.kind === 'star').length, done, why });
  }
  (out.planets ??= {} as Record<string, unknown>);
  (out.planets as Record<string, unknown>)[starCount] = rows;
  save();
  expect(rows.some((r) => r.done?.arrived)).toBe(true);
}, 110_000);

it('what each world asks of a landing and of a launch', () => {
  const rows = [];
  for (const [seed, name] of [['c', 'Home I'], ['k21', 'Planet 1 I'], ['k21', 'Planet 1 II'], ['k21', 'Planet 1'], ['k21', 'Planet 2'], ['k21', 'Home'], ['c', 'Home']] as const) {
    const g = craftOn({ seed, fuelT: 30, around: (b) => b.name === name });
    if (g.at.name !== name) continue;
    const site = g.at.sectors.find((s) => s.elevationM >= g.at.seaLevelM)?.index ?? 0;
    const p = planFor(g.S, g.st.id, g.id, { body: g.at.id, op: 'land', altitudeKm: parkingKm(g.at), sector: site });
    let landed = null;
    if (p.ok) {
      g.send({ type: 'orbit', op: 'mission', unitId: g.id, atTick: g.S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal });
      g.s.run(1);
      for (let k = 0; k < 4000 && g.me()?.spaceflight?.mission; k++) g.s.tick();
      landed = { speedMs: g.me().spaceflight!.landed?.speedMs, leftKg: Math.round(g.me().spaceflight!.fuelKg), outcome: g.me().spaceflight!.result?.outcome };
    }
    // Which launcher lifts what from there: the same reckoning the yard screen shows (its facility is not asked for here).
    const launch: Record<string, unknown> = {};
    for (const id of ['sp_probe', 'sp_capsule'] as const) for (const o of launchOptions(g.S, g.st, g.at, asBuilt(g.S, g.st, g.design(id, `${id}-t`).bp, g.at.id === g.body.id ? g.at.sectors.findIndex((q) => q.elevationM >= g.at.seaLevelM) : site)))
      if (id === 'sp_probe' ? o.def.id === 'pad' || o.def.id === 'rail' : true) launch[`${id} ${o.def.id}`] = o.flaw ?? { fuelT: o.fillT, leftKg: Math.round(o.leftKg), ...(o.shot ? { kms: +o.shot.kms.toFixed(2), mwh: +(o.shot.kwh / 1000).toFixed(1) } : {}) };
    rows.push({ seed, body: name, radiusKm: Math.round(g.at.radiusKm), g: +((1000 * bodyGm(g.at)) / g.at.radiusKm ** 2).toFixed(2), airKm: g.at.atmosphereKm, plan: p.ok ? { dvKms: +p.dvKms.toFixed(2), hours: +(p.totalS / 3600).toFixed(1), kg: Math.round(p.usedKg) } : p.reason, landed, launch });
  }
  out.landing = rows;
  save();
}, 110_000);
