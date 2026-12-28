/** UZAY-ARAÇ-1 C: four launch methods. The yard is a declared fixture; launchers are built and fired by ordinary commands. */
import { describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { fitsFor } from '../src/sim/fits';
import { gridHour } from '../src/sim/economy';
import { aim, LAUNCHER, launcherIssue, METHODS, pullOf, realKms, shotKwh, thrown, type LaunchMethod } from '../src/sim/launchers';
import { craftEnvironment, preflight, probeAtSite, probeEnvironment } from '../src/sim/probeFlight';
import { closePrereqs, TECH, TECHS } from '../src/sim/research';
import { kitOf, spaceTemplates } from '../src/sim/spaceDesign';
import { flightOrbit, flightStatus, stepFlight, type Spaceflight } from '../src/sim/spaceflight';
import { spaceStats } from '../src/sim/spaceDesign';
import { throwKw, spaceIssue } from '../src/sim/yard';
import type { Body, VehicleStyle } from '../src/sim/types';
import { RICH, spaceYard } from './spaceYard';

const MORE = { ...RICH, silicate: 900, steel: 500, wire: 200, components: 160, highAlloy: 80, semiconductor: 30, cell: 40 };
function site(style: VehicleStyle, via: LaunchMethod, extra: Parameters<typeof spaceYard>[0] = {}) {
  const y = spaceYard({ style, stock: MORE, extra: style === 'mechanical' ? [] : [], ...extra });
  const d = LAUNCHER[via];
  const x = y.at.macro!.find((c) => c.modules.some((m) => m.type === d.host))!;
  const m = x.modules.find((q) => q.type === d.host)!;
  if (d.fit) {
    const r = y.send({ type: 'complex', op: 'fit', bodyId: y.body.id, sector: y.at.index, complex: x.id, module: m.id, fit: d.fit });
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    expect(y.until(() => launcherIssue(y.st, y.body, y.at, via) === null, 900)).toBe(true);
  }
  return y;
}
function capsule(y: ReturnType<typeof spaceYard>) {
  const { bp } = y.design('sp_capsule');
  expect(y.send({ ...y.base, op: 'build', sector: y.at.index, bp })).toMatchObject({ ok: true });
  expect(y.until(() => !!y.col.yard?.ready.length, 900)).toBe(true);
  return y.col.yard!.ready[0]!;
}
const stand = (body: Body, y: ReturnType<typeof spaceYard>, id: string, fuelT: number): Spaceflight => {
  const t = spaceTemplates(y.s.state, y.st, y.body, y.style).find((x) => x.id === id)!;
  const d = { parts: t.parts, style: y.style, ...(t.pieces ? { pieces: t.pieces } : {}) };
  const kit = kitOf(d);
  return { ...probeAtSite(body, 0, 0, 0), dryKg: spaceStats(d).dryKg, fuelKg: fuelT * 1000, powerWh: kit.capWh, kit };
};

describe('UZAY-ARAÇ-1 C: launchers', () => {
  it('each launcher is an equipment of its own plant behind its own research, never an effect of the research alone', () => {
    for (const m of METHODS) {
      const d = LAUNCHER[m];
      if (!d.fit) continue;
      const f = fitsFor(d.host).find((x) => x.id === d.fit)!;
      expect(TECH.get(f.tech)!.req).toContain('C_LAUNCH');
      const y = spaceYard({ style: d.host === 'biolab' ? 'biological' : 'mechanical' });
      expect(launcherIssue(y.st, y.body, y.at, m)).toMatch(/yok$/);
      y.st.research!.done = y.st.research!.done.filter((t) => t !== f.tech);
      expect(launcherIssue(y.st, y.body, y.at, m)).toMatch(/araştırma gerekli/);
    }
    // Three sciences, three ways: none is dearer in all of them.
    const cost = (id: string) => TECH.get(id)!.cost;
    expect(cost('A_CATAPULT').bio ?? 0).toBeGreaterThan(0);
    expect(cost('C_DRIVER').tech ?? 0).toBeGreaterThan(cost('C_CAPSULE').tech ?? 0);
    expect(closePrereqs(new Set(['C_DRIVER'])).length).toBeLessThan(TECHS.length);
  });

  it('a capsule is really thrown: material, fuel, power, one shot, own insertion burn, and a rest', () => {
    const y = site('mechanical', 'ramp');
    const c = capsule(y);
    const id = c.id;
    // Off the pad it cannot start by itself.
    expect(y.send({ ...y.base, op: 'launch', craft: id })).toMatchObject({ ok: false });
    const fuel = y.col.stock.fuel!;
    expect(y.send({ ...y.base, op: 'launch', craft: id, via: 'ramp' })).toMatchObject({ ok: true });
    y.s.run(60);
    expect(y.until(() => y.flying().length > 0, 300)).toBe(true);
    const u = y.flying()[0]!;
    expect(fuel - y.col.stock.fuel!).toBeGreaterThanOrEqual(10);
    expect(y.col.yard?.rest?.[`ramp@${y.at.index}`]).toBeGreaterThan(y.s.state.tick);
    expect(y.until(() => u.spaceflight!.ascentS === undefined, 6)).toBe(true);
    const f = u.spaceflight!;
    expect(f.shot).toBeUndefined();
    expect(flightStatus(f, probeEnvironment(y.body))).toBe('orbit');
    expect(f.fuelKg).toBeLessThan(6000);
    // The next one waits until the tube is clean again, and the state survives a save meanwhile.
    expect(loadSave(createSave(y.s.state, [])).state).toEqual(y.s.state);
  });

  it('a living tendon throws a spore: biomass in place of metal, and people of science at work', () => {
    const y = site('biological', 'cata');
    const c = capsule(y);
    const biomass = y.col.stock.biomass!;
    expect(y.send({ ...y.base, op: 'launch', craft: c.id, via: 'cata' })).toMatchObject({ ok: true });
    expect(y.until(() => y.flying().length > 0, 300)).toBe(true);
    expect(biomass - y.col.stock.biomass!).toBeGreaterThan(5);
    const u = y.flying()[0]!;
    y.until(() => u.spaceflight!.ascentS === undefined, 6);
    expect(flightStatus(u.spaceflight!, probeEnvironment(y.body))).toBe('orbit');
  });

  it('the electric rail charges its bank from the grid over days and spends it on one throw', () => {
    const y = site('mechanical', 'rail');
    const c = capsule(y);
    expect(y.send({ ...y.base, op: 'launch', craft: c.id, via: 'rail' })).toMatchObject({ ok: true });
    expect(y.until(() => !!c.shot, 60)).toBe(true);
    y.s.run(60);
    expect(throwKw(y.col, y.at.index)).toBe(LAUNCHER.rail.kw);
    const g = gridHour(y.s.state, y.body, y.st, y.col, 0, false);
    expect(Math.max(...g.components.map((q) => q.demandKw))).toBeGreaterThanOrEqual(LAUNCHER.rail.kw);
    const at = y.s.state.tick;
    expect(c.wait).toMatch(/enerji bankası doluyor/);
    // Saved half charged, it goes on from there.
    const back = loadSave(createSave(y.s.state, []));
    expect(back.state.states[0]!.life!.colonies[0]!.yard!.ready[0]).toMatchObject({ via: 'rail', kwh: c.kwh });
    expect(y.until(() => y.flying().length > 0, 24 * 60)).toBe(true);
    expect((y.s.state.tick - at) / 60).toBeGreaterThan(c.shot!.kwh / LAUNCHER.rail.kw - 3);
  });

  it('taking the order back lets the charge go and leaves the craft', () => {
    const y = site('mechanical', 'rail');
    const c = capsule(y);
    y.send({ ...y.base, op: 'launch', craft: c.id, via: 'rail' });
    y.until(() => (c.kwh ?? 0) > 0, 60);
    expect(y.send({ ...y.base, op: 'hold', craft: c.id })).toMatchObject({ ok: true });
    y.s.tick();
    expect([c.via, c.kwh, c.shot, c.launch]).toEqual([undefined, undefined, undefined, undefined]);
    expect(y.col.yard!.ready).toContain(c);
    expect(y.send({ ...y.base, op: 'scrap', craft: c.id })).toMatchObject({ ok: true });
  });

  it('refuses what a launcher cannot do, and says why', () => {
    const y = spaceYard();
    const b = y.body;
    const why = (m: LaunchMethod, s: Spaceflight) => { const a = aim(LAUNCHER[m], b, s); return a.ok ? 'ok' : a.reason; };
    // People and frames never stand the tube; the rail takes them slowly enough.
    expect(why('ramp', stand(b, y, 'sp_lander', 3))).toMatch(/mürettebat ve gövde .* ivmeye dayanır/);
    expect(why('ramp', stand(b, y, 'sp_probe', 5))).toMatch(/ivmeye dayanır/);
    expect(why('rail', stand(b, y, 'sp_lander', 45))).toBe('ok');
    expect(why('ramp', stand(b, y, 'sp_capsule', 40))).toMatch(/en çok 14 t/);
    expect(why('ramp', stand(b, y, 'sp_capsule', 0))).toMatch(/itici yok/);
    expect(why('ramp', stand(b, y, 'sp_capsule', 2))).toMatch(/geri düşer/);
    // The first probe has no kit at all.
    expect(why('ramp', probeAtSite(b, 0, 0, 0))).toMatch(/ilk sonda/);
    const sea = b.sectors.find((q) => q.elevationM < b.seaLevelM)!;
    const own = { ...sea, owner: y.st.id, buildings: { launchpad: 1 }, macro: y.at.macro!.map((x) => ({ ...x, modules: x.modules.map((m) => ({ ...m, fits: m.type === 'launchpad' ? ['massDriver' as const] : m.type === 'workshop' ? ['capsuleRamp' as const] : [] })) })) };
    expect(launcherIssue(y.st, b, own, 'rail')).toMatch(/sağlam zemin/);
    expect(launcherIssue(y.st, b, own, 'ramp')).toBeNull();
    expect(launcherIssue(y.st, b, { ...own, owner: 99 }, 'ramp')).toMatch(/size ait/);
    expect(launcherIssue(y.st, b, { ...own, damage: 400 }, 'ramp')).toMatch(/hasarlı/);
    expect(spaceIssue(y.s.state, 77, { ...y.base, op: 'launch', craft: 1, via: 'ramp' })).toBe('size ait uzay tesisi yok');
  });

  it('without its engine a thrown capsule comes down again: no throw is an orbit', () => {
    const y = spaceYard();
    const s = stand(y.body, y, 'sp_capsule', 8);
    const env = craftEnvironment(y.body, s);
    let f: Spaceflight | null = { ...thrown(s, y.body, LAUNCHER.ramp.kms, 1 / 8), fuelKg: 0 };
    let top = 0;
    for (let t = 0; t < 60 && f && !f.impact; t++) {
      f = stepFlight({ ...f, ascentS: undefined } as unknown as Spaceflight, env);
      if (f) top = Math.max(top, Math.sqrt(f.position.x ** 2 + f.position.y ** 2) - y.body.radiusKm);
    }
    expect(f?.impact).toBe(true);
    expect(top).toBeGreaterThan(20);
    expect(preflight({ ...thrown(s, y.body, LAUNCHER.ramp.kms, 1 / 8), fuelKg: 0 }, env)).toMatchObject({ ok: false });
  });

  it('fits by weight, air and gravity: less propellant than the pad, most of all from a small airless body', () => {
    for (const style of ['mechanical', 'biological'] as const) {
      const y = spaceYard({ style });
      const moon = y.s.state.bodies.find((b) => b.surfaceKind === 'rocky' && b.atmosphereKm === 0 && b.radiusKm > 600 && b.radiusKm < 2000)!;
      const used = (b: Body, m: LaunchMethod, t: number) => { const a = aim(LAUNCHER[m], b, stand(b, y, 'sp_capsule', t)); return a.ok ? t * 1000 - a.result.parked.fuelKg : Infinity; };
      expect(used(y.body, 'rail', 9)).toBeLessThan(used(y.body, 'ramp', 9));
      for (const m of ['ramp', 'rail', 'cata'] as const) {
        expect(used(y.body, m, 9)).toBeLessThan(9000);
        expect(used(moon, m, 3)).toBeLessThan(700);
      }
    }
  });

  it('energy follows weight and speed, the pull follows the length of the way, and a throw misses within its spread', () => {
    const d = LAUNCHER.rail;
    expect(shotKwh(d, 10_000, 4)).toBeCloseTo((10_000 * 16e6 * 0.5) / 3.6e6 / 0.7, -1);
    expect(pullOf(d, 4.5)).toBeCloseTo((4500 * 4500) / 2 / 30_000, 5);
    const shot = { kms: 2, up: 0.1, kwh: 1, feed: 1 };
    const l = Array.from({ length: 200 }, (_, i) => realKms(LAUNCHER.cata, shot, i));
    expect(Math.min(...l)).toBeGreaterThanOrEqual(2 * 0.97);
    expect(Math.max(...l)).toBeLessThanOrEqual(2 * 1.03);
    expect(new Set(l).size).toBeGreaterThan(100);
    expect(realKms(LAUNCHER.cata, shot, 5)).toBe(realKms(LAUNCHER.cata, shot, 5));
    // The thrown craft holds a bounded orbit, whatever it was thrown with.
    const y = spaceYard();
    const s = stand(y.body, y, 'sp_capsule', 9);
    const a = aim(LAUNCHER.ramp, y.body, s);
    if (!a.ok) throw new Error(a.reason);
    const o = flightOrbit(a.result.parked, probeEnvironment(y.body).gm)!;
    expect(o.periapsisKm).toBeGreaterThan(y.body.radiusKm + y.body.atmosphereKm + 25);
    for (const k of [0.99, 1, 1.01]) expect(preflight(thrown(s, y.body, a.shot.kms * k, a.shot.up), craftEnvironment(y.body, s)), String(k)).toMatchObject({ ok: true });
  });
});
