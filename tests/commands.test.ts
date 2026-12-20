import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { step } from '../src/sim/tick';
import { createWorld } from '../src/sim/worldgen';
import { isOcean, sectorCenter } from '../src/sim/coords';
import type { Envelope } from '../src/sim/commands';
import { testConfig } from './helpers';

function world() {
  const w = createWorld(testConfig());
  const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
  const [s1, s2] = w.states;
  const land1 = home.sectors.find((s) => s.owner === s1!.id && !isOcean(home, s))!;
  return { w, home, s1: s1!, s2: s2!, land1 };
}

describe('command validation', () => {
  it('rejects invalid and unauthorised commands without mutating state (state hash unchanged except tick)', () => {
    const { w, home, s1, s2, land1 } = world();
    const unit2 = w.units.find((u) => u.owner === s2.id && u.kind === 'ground')!;
    const sat = w.units.find((u) => u.kind === 'satellite')!;
    const bad: unknown[] = [
      null,
      { issuer: s1.id },
      { issuer: 'mallory', cmd: { type: 'moveUnit', unitId: 1, targetAngle: 0 } },
      { issuer: s1.id, cmd: { type: 'teleport' } },
      { issuer: s1.id, cmd: { type: 'moveUnit', unitId: unit2.id, targetAngle: 0.1 } }, // not owner
      { issuer: s1.id, cmd: { type: 'moveUnit', unitId: 99999, targetAngle: 0.1 } },
      { issuer: s1.id, cmd: { type: 'moveUnit', unitId: sat.id, targetAngle: 0.1 } },
      { issuer: s1.id, cmd: { type: 'moveUnit', unitId: unit2.id, targetAngle: NaN } },
      { issuer: s1.id, cmd: { type: 'build', bodyId: home.id, sector: land1.index, building: 'castle' } },
      { issuer: s2.id, cmd: { type: 'build', bodyId: home.id, sector: land1.index, building: 'farm' } }, // not owner
      { issuer: s1.id, cmd: { type: 'build', bodyId: home.id, sector: 9999, building: 'farm' } },
      { issuer: s1.id, cmd: { type: 'build', bodyId: home.id, sector: land1.index, building: 'launchpad' } }, // affordable? stock iron 800 >= 300 so check below
      { issuer: s1.id, cmd: { type: 'extract', bodyId: home.id, sector: land1.index, resource: 'iron', amount: 10_000_000 } },
      { issuer: s1.id, cmd: { type: 'extract', bodyId: home.id, sector: land1.index, resource: 'iron', amount: -5 } },
      { issuer: s1.id, cmd: { type: 'extract', bodyId: home.id, sector: land1.index, resource: 'gold', amount: 5 } },
      { issuer: s1.id, cmd: { type: 'extract', bodyId: home.id, sector: land1.index, resource: 'iron', amount: '5' } },
      { issuer: s1.id, cmd: { type: 'spawnMeteor', x: 0, y: 0, vx: 0, vy: 0, massT: 10, radiusM: 1, composition: {} } }, // not host
      { issuer: 'host', cmd: { type: 'spawnMeteor', x: 0, y: 0, vx: 0, vy: 0, massT: 10, radiusM: 1, composition: { iron: 2_000_000 } } },
    ];
    // Drop the launchpad case if it is affordable: it is a valid command in that case.
    const cases = bad.filter((_, i) => i !== 11);
    const before = structuredClone(w);
    const events = step(w, cases as Envelope[]);
    const rejected = events.filter((e) => e.type === 'commandRejected');
    expect(rejected).toHaveLength(cases.length);
    for (const r of rejected) expect(r.type === 'commandRejected' && r.reason.length > 0).toBe(true);
    before.tick++;
    // Units/meteors/rng are unaffected by rejected commands; compare everything after advancing a clean copy one tick.
    const clean = structuredClone(before);
    clean.tick--;
    step(clean, []);
    expect(hashState(w)).toBe(hashState(clean));
  });

  it('build consumes stock and adds a grouped building', () => {
    const { w, home, s1, land1 } = world();
    const farms = land1.buildings.farm ?? 0;
    const sil = s1.stock.silicate!;
    const ev = step(w, [{ issuer: s1.id, cmd: { type: 'build', bodyId: home.id, sector: land1.index, building: 'farm' } }]);
    expect(ev[0]!.type).toBe('commandApplied');
    expect(land1.buildings.farm).toBe(farms + 1);
    expect(s1.stock.silicate).toBe(sil - 50);
  });

  it('build fails cleanly when stock is insufficient', () => {
    const { w, home, s1, land1 } = world();
    s1.stock = {};
    const ev = step(w, [{ issuer: s1.id, cmd: { type: 'build', bodyId: home.id, sector: land1.index, building: 'farm' } }]);
    expect(ev[0]).toMatchObject({ type: 'commandRejected', reason: expect.stringContaining('insufficient silicate') });
    expect(s1.stock).toEqual({});
  });

  it('ground units refuse ocean targets and stall with an explicit reason when the path crosses ocean', () => {
    const { w, home, s1 } = world();
    const unit = w.units.find((u) => u.owner === s1.id && u.kind === 'ground')!;
    const ocean = home.sectors.find((s) => isOcean(home, s))!;
    const r = step(w, [{ issuer: s1.id, cmd: { type: 'moveUnit', unitId: unit.id, targetAngle: sectorCenter(ocean.index, home.sectors.length) } }]);
    expect(r[0]).toMatchObject({ type: 'commandRejected', reason: expect.stringContaining('sıvı bölge') });
    // Find a land target whose shortest path crosses ocean.
    const n = home.sectors.length;
    let target = -1;
    const from = Math.floor(unit.angle * n);
    for (let d = 2; d < n / 2 && target < 0; d++) {
      for (const dir of [1, -1]) {
        const idx = (from + dir * d + n) % n;
        const path = Array.from({ length: d }, (_, k) => (from + dir * (k + 1) + n) % n);
        if (!isOcean(home, home.sectors[idx]!) && path.some((p) => isOcean(home, home.sectors[p]!))) {
          target = idx;
          break;
        }
      }
    }
    expect(target).toBeGreaterThanOrEqual(0);
    step(w, [{ issuer: s1.id, cmd: { type: 'moveUnit', unitId: unit.id, targetAngle: sectorCenter(target, n) } }]);
    for (let i = 0; i < 5000 && unit.status === 'moving'; i++) step(w);
    expect(unit.status).toBe('stalled');
    expect(unit.stallReason).toMatch(/^ocean at sector \d+$/); // F0 code kept (hashed state)
  });

  it('units arrive at land targets and satellites keep orbiting', () => {
    const s = new Session(createWorld(testConfig()));
    const home = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
    const air = s.state.units.find((u) => u.kind === 'aircraft')!;
    const sat = s.state.units.find((u) => u.kind === 'satellite')!;
    const satAngle = sat.angle;
    // Aircraft ignore terrain, so any target is reachable.
    s.submit({ issuer: air.owner, cmd: { type: 'moveUnit', unitId: air.id, targetAngle: air.angle + 0.3 } });
    const events = s.run(400);
    expect(events.some((e) => e.type === 'unitArrived' && e.unitId === air.id)).toBe(true);
    expect(air.status).toBe('idle');
    expect(sat.angle).not.toBe(satAngle);
    expect(home.sectors.length).toBe(64);
  });
});

describe('lint enforcement of determinism rules', () => {
  it('forbids Math.sin, Math.random and Date.now inside src/sim', async () => {
    const { ESLint } = await import('eslint');
    const eslint = new ESLint();
    const [res] = await eslint.lintText('export const a = Math.sin(1) + Math.random() + Date.now();\n', { filePath: 'src/sim/__probe.ts' });
    const msgs = res!.messages.map((m) => m.ruleId);
    expect(msgs.filter((r) => r === 'no-restricted-properties').length).toBeGreaterThanOrEqual(2);
    expect(msgs).toContain('no-restricted-globals');
    const [app] = await eslint.lintText('export const a = Math.sin(1);\n', { filePath: 'src/app/__probe.ts' });
    expect(app!.messages).toEqual([]);
  }, 30000);
});
