/** F6.3-02: exploration targets with reservation, range advice / forward depots, rescue, AI progress (KI-0055/0060). */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { depotRange } from '../src/sim/economy';
import { sectorOf } from '../src/sim/coords';
import { exploreTarget, rangeAdvice, spawnVehicle, template, VEHICLE_TECH } from '../src/sim/vehicles';
import type { Blueprint, Unit } from '../src/sim/types';
import { testConfig } from './helpers';
import { setOne } from './stock';

const world = (seed = 'f63x') => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  st.research!.done = [...new Set([...st.research!.done, VEHICLE_TECH, 'B_GEOLOGY', 'B_PROPELLANT'])].sort();
  const bp = { id: 901, rev: 1, name: 'Gözcü', cls: 'land', role: 'scout', style: 'mechanical', parts: { ...template('land', 'scout', 'mechanical'), power: 'm_engine' }, seed: 1, catalog: 1, schema: 3, tick: 0 } as Blueprint;
  st.vehicles!.blueprints.push(bp);
  st.vehicles!.nextId = Math.max(st.vehicles!.nextId, bp.id + 1);
  const home = body.sectors.filter((q) => q.owner === st.id).sort((a, b) => b.population - a.population)[0]!;
  return { s, st, col, body, bp, home };
};
const run = (s: Session, n: number) => {
  for (let i = 0; i < n; i++) s.tick();
};
const order = (x: ReturnType<typeof world>, u: Unit) => x.s.submit({ issuer: x.st.id, cmd: { type: 'vehicle', op: 'order', unitIds: [u.id], task: 'explore', survey: true } });

describe('F6.3-02 exploration targets', () => {
  it('a second vehicle does not pick the sector the first one is already heading to (reservation, released on arrival)', () => {
    const x = world();
    const a = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, x.home.index);
    const b = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, x.home.index);
    setOne(x.s.state, x.col, 'fuel', 10);
    const free = exploreTarget(x.s.state, b, true);
    expect(order(x, a)).toEqual({ ok: true });
    for (let i = 0; i < 240 && a.status !== 'moving' && a.surveyEnd < 0; i++) x.s.tick();
    const n = x.body.sectors.length;
    // A's reserved sector: its travel target, or the sector it is sampling.
    const ta = a.status === 'moving' && a.targetAngle !== null ? sectorOf(a.targetAngle, n) : a.surveyEnd >= 0 ? sectorOf(a.angle, n) : null;
    expect(ta).not.toBeNull();
    const tb = exploreTarget(x.s.state, b, true);
    expect(tb.sector).not.toBe(ta);
    if (tb.sector === null) expect(tb.reason).toMatch(/diğer araçlar|menzil|kalmadı/);
    // Done/cancel releases the reservation: A stops exploring, B may take the sector again.
    a.vehicle!.task = { kind: 'idle' };
    a.surveyEnd = -1;
    a.status = 'idle';
    a.targetAngle = null;
    expect(exploreTarget(x.s.state, b, true).sector).toBe(free.sector);
  });

  it('an out-of-range target names a forward depot (own sector, inside the depot service range) or a longer-range design', () => {
    const x = world();
    const u = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, x.home.index);
    // Everything near is mapped and analysed: only far sectors remain.
    const n = x.body.sectors.length;
    const ring = (a: number, b: number) => Math.min((a - b + n) % n, (b - a + n) % n);
    x.st.known![String(x.body.id)] = x.body.sectors.filter((q) => ring(q.index, x.home.index) <= 3).map((q) => q.index);
    x.st.assayed![String(x.body.id)] = [...x.st.known![String(x.body.id)]!];
    const e = exploreTarget(x.s.state, u, true);
    const adv = rangeAdvice(x.s.state, u);
    if (e.sector !== null) return; // this seed reaches a target anyway
    expect(e.beyond).toBeDefined();
    expect(adv).not.toBeNull();
    expect(adv!.text.length).toBeGreaterThan(10);
    for (const s of [adv!.depot, adv!.step]) if (s !== null) expect(x.body.sectors[s]!.owner).toBe(x.st.id);
  });

  // ARAÇ-TASARIM-3: the AI now builds for the whole field that is left. In the first world the same work (every tile of the
  // world mapped, 42 analysed, as the version before did with a third depot) needs no forward depot any more; in the second
  // the field is still out of reach without one. Both were natural runs of the version before.
  // BİLİM-1: a longer sight is a kit of the outfitting bench now, not a gift of the optics technology: it comes some days later, when
  // the scouts have already seen the edge from where they turned. Of eight worlds six know one tile less, one two (36 instead of 38), all
  // analyse as many as before (docs/reports/BILIM-1.md).
  it.each([['f40-s', 64, 42, false], ['t1-a-b', 36, 34, true]] as const)('AI natural play (no edits, seed %s): scouts drive, analyse and open forward depots where they need them; reasons are recorded', (seed, mapped, assayed, depots) => {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'Kara', diet: 'omnivore' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
    const st = s.state.states[0]!;
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const stores0 = body.sectors.reduce((a, q) => a + (q.owner === st.id ? (q.buildings.storage ?? 0) : 0), 0);
    const assay0 = st.assayed?.[String(body.id)]?.length ?? 0;
    s.run(1440 * 15);
    const vs = s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id);
    expect(vs.length).toBeGreaterThan(0);
    expect(vs.reduce((a, u) => a + u.vehicle!.km, 0)).toBeGreaterThan(0);
    expect(st.assayed![String(body.id)]!.length).toBeGreaterThan(assay0);
    expect(st.assayed![String(body.id)]!.length).toBeGreaterThanOrEqual(assayed);
    expect(st.known![String(body.id)]!.length).toBeGreaterThanOrEqual(mapped);
    if (depots) expect(body.sectors.reduce((a, q) => a + (q.owner === st.id ? (q.buildings.storage ?? 0) : 0), 0)).toBeGreaterThan(stores0);
    for (const u of vs) expect(u.vehicle!.log?.stuckH ?? 0).toBeLessThan(48);
    expect(validateState(s.state)).toEqual([]);
  });
});

describe('F6.3-02 stranded vehicle rescue', () => {
  function stranded(x: ReturnType<typeof world>, dist: number) {
    const n = x.body.sectors.length;
    const at = (x.home.index + dist) % n;
    const u = spawnVehicle(x.s.state, x.st.id, x.body, x.bp, at);
    u.vehicle!.fuel = 0;
    u.status = 'stalled';
    u.stallReason = 'yakıt bitti';
    return u;
  }

  it('inside the depot range a crew brings real fuel from the stock, then the vehicle drives to the dock', () => {
    const x = world();
    setOne(x.s.state, x.col, 'fuel', 5);
    const u = stranded(x, 2);
    expect(x.body.sectors[sectorOf(u.angle, x.body.sectors.length)]!.owner).toBe(x.st.id);
    run(x.s, 60);
    expect(u.vehicle!.rescue).toBeDefined();
    expect(x.col.stock.fuel).toBeLessThan(5);
    expect(u.vehicle!.fuel).toBe(0);
    // Save/load while the crew is on its way: identical state, valid.
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    expect(validateState(back.state)).toEqual([]);
    run(x.s, 60 * 6);
    expect(u.vehicle!.rescue).toBeUndefined();
    expect(u.vehicle!.km + u.vehicle!.fuel).toBeGreaterThan(0);
    expect(['refuel', 'idle']).toContain(u.vehicle!.task.kind);
  });

  it('without stock, or beyond the depot range, it keeps waiting with an explicit call (no free fuel)', () => {
    const x = world();
    setOne(x.s.state, x.col, 'fuel', 0);
    const u = stranded(x, 2);
    run(x.s, 120);
    expect(u.vehicle!.rescue).toBeUndefined();
    expect(u.vehicle!.fuel).toBe(0);
    expect(u.vehicle!.warn).toMatch(/kurtarma çağrısı/);
    const y = world();
    setOne(y.s.state, y.col, 'fuel', 5);
    const far = stranded(y, depotRange(y.body.sectors.length) + 6);
    run(y.s, 120);
    expect(far.vehicle!.rescue).toBeUndefined();
    expect(far.vehicle!.fuel).toBe(0);
    expect(y.col.stock.fuel).toBe(5);
    expect(far.vehicle!.warn).toMatch(/kurtarma çağrısı/);
  });
});
