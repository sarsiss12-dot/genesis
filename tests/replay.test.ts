import { describe, expect, it } from 'vitest';
import { Session, replay, hashState } from '../src/sim/session';
import { createWorld } from '../src/sim/worldgen';
import { isOcean, sectorCenter } from '../src/sim/coords';
import { nextFloat, nextInt, seedRng } from '../src/sim/rng';
import type { Envelope } from '../src/sim/commands';
import { testConfig } from './helpers';

/** Drive a session with a pseudo-random but reproducible stream of commands (some invalid). */
export function scriptedRun(seed: string, ticks: number, meteorsPerDay = 0): Session {
  const s = new Session(createWorld(testConfig({ seed, meteorsPerDay })));
  const driver = seedRng(`driver:${seed}`);
  const home = s.state.bodies.find((b) => b.id === s.state.homeBodyId)!;
  for (let t = 0; t < ticks; t++) {
    if (nextFloat(driver) < 0.1) {
      const st = s.state.states[nextInt(driver, 0, s.state.states.length - 1)]!;
      const owned = home.sectors.filter((x) => x.owner === st.id && !isOcean(home, x));
      const sec = owned[nextInt(driver, 0, owned.length - 1)]!;
      const units = s.state.units.filter((u) => u.owner === st.id && u.kind !== 'satellite');
      const pick = nextInt(driver, 0, 3);
      let env: Envelope;
      if (pick === 0) env = { issuer: st.id, cmd: { type: 'build', bodyId: home.id, sector: sec.index, building: 'farm' } };
      else if (pick === 1) env = { issuer: st.id, cmd: { type: 'extract', bodyId: home.id, sector: sec.index, resource: 'silicate', amount: nextInt(driver, 1, 400) } };
      else if (pick === 2) env = { issuer: st.id, cmd: { type: 'moveUnit', unitId: units[nextInt(driver, 0, units.length - 1)]!.id, targetAngle: sectorCenter(nextInt(driver, 0, 63), 64) } };
      else env = { issuer: 'host', cmd: { type: 'spawnMeteor', x: 1.6e8 * nextFloat(driver), y: -2e6, vx: 0, vy: 30, massT: 1000, radiusM: 50, composition: { silicate: 900000, iron: 100000 } } };
      s.submit(env);
    }
    s.tick();
  }
  return s;
}

describe('deterministic replay', () => {
  it('same seed + same command log -> same canonical state hash', () => {
    const a = scriptedRun('replay-a', 1500);
    const b = scriptedRun('replay-a', 1500);
    expect(a.hash()).toBe(b.hash());
    expect(a.log.length).toBeGreaterThan(50);
    const r = replay(a.state.config, a.log, 1500);
    expect(hashState(r)).toBe(a.hash());
  });

  it('different command logs diverge', () => {
    const a = scriptedRun('replay-a', 600);
    const c = scriptedRun('replay-c', 600);
    expect(a.hash()).not.toBe(c.hash());
  });

  it('replay with a random meteor spawner is deterministic', () => {
    const a = scriptedRun('meteors', 2000, 50);
    const r = replay(a.state.config, a.log, 2000);
    expect(hashState(r)).toBe(a.hash());
  });

  it('hash is stable across a JSON round-trip of the state', () => {
    const a = scriptedRun('json', 300);
    expect(hashState(JSON.parse(JSON.stringify(a.state)))).toBe(a.hash());
  });
});
