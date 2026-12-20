import { describe, expect, it } from 'vitest';
import { createSave, loadSave, SaveError, SAVE_VERSION, type Migration } from '../src/persist/save';
import { Session, replay, hashState } from '../src/sim/session';
import { createWorld } from '../src/sim/worldgen';
import { isOcean, sectorCenter } from '../src/sim/coords';
import { nextFloat, nextInt, seedRng } from '../src/sim/rng';
import type { Envelope } from '../src/sim/commands';
import type { WorldConfig } from '../src/sim/types';
import { testConfig } from './helpers';

/** Precomputed command schedule so a run can be interrupted and continued. */
function schedule(config: WorldConfig, ticks: number): Map<number, Envelope[]> {
  const w = createWorld(config);
  const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
  const d = seedRng(`sched:${config.seed}`);
  const out = new Map<number, Envelope[]>();
  for (let t = 0; t < ticks; t++) {
    if (nextFloat(d) > 0.08) continue;
    const st = w.states[nextInt(d, 0, w.states.length - 1)]!;
    const land = home.sectors.filter((x) => x.owner === st.id && !isOcean(home, x));
    const sec = land[nextInt(d, 0, land.length - 1)]!;
    const units = w.units.filter((u) => u.owner === st.id && u.kind !== 'satellite');
    const k = nextInt(d, 0, 3);
    const env: Envelope =
      k === 0
        ? { issuer: st.id, cmd: { type: 'build', bodyId: home.id, sector: sec.index, building: 'housing' } }
        : k === 1
          ? { issuer: st.id, cmd: { type: 'extract', bodyId: home.id, sector: sec.index, resource: 'silicate', amount: nextInt(d, 1, 300) } }
          : k === 2
            ? { issuer: st.id, cmd: { type: 'moveUnit', unitId: units[nextInt(d, 0, units.length - 1)]!.id, targetAngle: sectorCenter(nextInt(d, 0, 63), 64) } }
            : { issuer: 'host', cmd: { type: 'spawnMeteor', x: -3e6, y: 1.5e8 * nextFloat(d), vx: 40, vy: 0, massT: 5000, radiusM: 80, composition: { iron: 900000, nickel: 90000 } } };
    out.set(t, [...(out.get(t) ?? []), env]);
  }
  return out;
}

function drive(s: Session, sched: Map<number, Envelope[]>, toTick: number) {
  while (s.state.tick < toTick) {
    for (const env of sched.get(s.state.tick) ?? []) s.submit(env);
    s.tick();
  }
}

describe('versioned saves', () => {
  const config = testConfig({ seed: 'save-test', meteorsPerDay: 30 });
  const sched = schedule(config, 3000);

  it('round-trip preserves the canonical state hash and log', () => {
    const s = Session.fromConfig(config);
    drive(s, sched, 700);
    const text = createSave(s.state, s.log);
    const loaded = loadSave(text);
    expect(hashState(loaded.state)).toBe(s.hash());
    expect(loaded.log).toEqual(s.log);
    expect(createSave(loaded.state, loaded.log)).toBe(text); // byte-identical
  });

  it('save/load continuation equals an uninterrupted run', () => {
    const uninterrupted = Session.fromConfig(config);
    drive(uninterrupted, sched, 3000);

    const first = Session.fromConfig(config);
    drive(first, sched, 1234);
    const text = createSave(first.state, first.log);
    const loaded = loadSave(text);
    const second = new Session(loaded.state, loaded.log);
    drive(second, sched, 3000);

    expect(second.hash()).toBe(uninterrupted.hash());
    expect(second.log).toEqual(uninterrupted.log);
  });

  it('replaying the saved log from the config reproduces the saved state hash', () => {
    const s = Session.fromConfig(config);
    drive(s, sched, 1500);
    const { state, log } = loadSave(createSave(s.state, s.log));
    expect(hashState(replay(state.config, log, state.tick))).toBe(hashState(state));
  });

  it('rejects malformed, foreign, future, corrupted and structurally invalid saves', () => {
    const s = Session.fromConfig(config);
    drive(s, sched, 50);
    const good = JSON.parse(createSave(s.state, s.log));
    const expectCode = (text: string, code: SaveError['code']) => {
      try {
        loadSave(text);
        throw new Error('expected failure');
      } catch (err) {
        expect(err).toBeInstanceOf(SaveError);
        expect((err as SaveError).code).toBe(code);
      }
    };
    expectCode('{not json', 'parse');
    expectCode(JSON.stringify({ ...good, format: 'other' }), 'format');
    expectCode(JSON.stringify({ ...good, version: SAVE_VERSION + 1 }), 'version-newer');
    expectCode(JSON.stringify({ ...good, version: 0 }), 'version-invalid');
    const tampered = structuredClone(good);
    tampered.state.states[0].stock.iron = 999999;
    expectCode(JSON.stringify(tampered), 'integrity');
    // Structurally invalid but with a matching hash (e.g. produced by a buggy writer).
    const broken = structuredClone(s.state);
    broken.bodies[3]!.sectors[0]!.population = -5;
    expectCode(createSave(broken, []), 'invalid-state');
    const unsorted = structuredClone(s.state);
    unsorted.units.reverse();
    expectCode(createSave(unsorted, []), 'invalid-state');
  });

  it('migration chain upgrades old versions in order and fails on gaps', () => {
    const s = Session.fromConfig(config);
    drive(s, sched, 10);
    const cur = createSave(s.state, s.log);
    const V = SAVE_VERSION;
    expect(JSON.parse(cur).version).toBe(V);
    // Synthetic migrations (test-only, DEC-0009): V -> V+1 adds a field, V+1 -> V+2 renames it.
    // (The production chain has real steps: v1 -> v2 (F1.0) and v2 -> v3 (F2.0), tested with real saves.)
    const calls: number[] = [];
    const migrations: Record<number, Migration> = {
      [V]: (save) => {
        calls.push(V);
        return { ...save, note: 'added-in-next' };
      },
      [V + 1]: (save) => {
        calls.push(V + 1);
        const { note, ...rest } = save;
        return { ...rest, notes: [note] };
      },
    };
    const out = loadSave(cur, { currentVersion: V + 2, migrations });
    expect(calls).toEqual([V, V + 1]);
    expect(out.migratedFrom).toBe(V);
    expect(hashState(out.state)).toBe(s.hash());
    expect(() => loadSave(cur, { currentVersion: V + 2, migrations: { [V]: migrations[V]! } })).toThrow(new RegExp(`no migration from save version ${V + 1}`));
  });
});
