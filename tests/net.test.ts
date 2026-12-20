import { describe, expect, it } from 'vitest';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import { projectState, publicPart } from '../src/net/view';
import { Session, replay, hashState } from '../src/sim/session';
import { createWorld } from '../src/sim/worldgen';
import { isOcean, sectorCenter } from '../src/sim/coords';
import { nextFloat, nextInt, seedRng } from '../src/sim/rng';
import { canonicalize } from '../src/sim/canonical';
import { testConfig } from './helpers';

const TICK_MS = 100; // host ticks every 100 virtual ms (1x speed)

function setup(opts: { latencyMs?: number; jitterMs?: number; snapshotEvery?: number } = {}) {
  const net = new LoopbackNetwork(opts.latencyMs ?? 0, opts.jitterMs ?? 0, 'net-test');
  const session = new Session(createWorld(testConfig({ seed: 'mp', meteorsPerDay: 50 })));
  const [s1, s2] = session.state.states;
  const host = new Host(session, net, { adminStateId: s1!.id, snapshotEvery: opts.snapshotEvery ?? 5 });
  const a = new Client('A', net);
  const b = new Client('B', net);
  a.join(s1!.id);
  b.join(s2!.id);
  net.advance(5000);
  return { net, session, host, a, b, s1: s1!, s2: s2! };
}

function runTicks(net: LoopbackNetwork, host: Host, n: number, each?: (i: number) => void) {
  for (let i = 0; i < n; i++) {
    each?.(i);
    net.advance(TICK_MS);
    host.tick();
  }
}

/** Let all in-flight traffic drain, then push one final snapshot to everyone. */
function settle(net: LoopbackNetwork, host: Host) {
  net.advance(10_000);
  host.broadcastSnapshots();
  net.advance(10_000);
}

describe('authoritative host with two simulated clients', () => {
  it('both clients receive consistent, authorised state under latency and reordering', () => {
    // Snapshots every 10 ticks (1 s); jitter 1.5 s guarantees out-of-order delivery.
    const { net, session, host, a, b, s1, s2 } = setup({ latencyMs: 250, jitterMs: 1500, snapshotEvery: 10 });
    expect(a.role).toBe('admin');
    expect(b.role).toBe('player');
    const home = session.state.bodies.find((x) => x.id === session.state.homeBodyId)!;
    const drv = seedRng('mp-driver');
    runTicks(net, host, 800, () => {
      if (nextFloat(drv) < 0.15) {
        const [client, st] = nextFloat(drv) < 0.5 ? [a, s1] : [b, s2];
        const land = home.sectors.filter((x) => x.owner === st.id && !isOcean(home, x));
        const sec = land[nextInt(drv, 0, land.length - 1)]!;
        if (nextFloat(drv) < 0.5) client.command({ type: 'extract', bodyId: home.id, sector: sec.index, resource: 'silicate', amount: nextInt(drv, 1, 200) });
        else client.command({ type: 'build', bodyId: home.id, sector: sec.index, building: 'farm' });
      }
    });
    settle(net, host);
    expect(a.tick).toBe(session.state.tick);
    expect(b.tick).toBe(session.state.tick);
    // Shared (public) state is identical for both clients and equals the host's.
    const pubA = canonicalize(publicPart(a.view!));
    expect(canonicalize(publicPart(b.view!))).toBe(pubA);
    expect(canonicalize(publicPart(projectState(session.state, s1.id)))).toBe(pubA);
    // Each client sees only its own stock; no RNG state leaks.
    expect(a.view!.states.find((x) => x.id === s1.id)!.stock).toEqual(session.state.states[0]!.stock);
    expect(a.view!.states.find((x) => x.id === s2.id)!.stock).toBeNull();
    expect(b.view!.states.find((x) => x.id === s1.id)!.stock).toBeNull();
    expect('rng' in a.view!).toBe(false);
    // Reordering actually happened and was handled.
    expect(a.staleSnapshotsDropped + b.staleSnapshotsDropped).toBeGreaterThan(0);
    expect(a.applied.size + b.applied.size).toBeGreaterThan(20);
    // The authoritative log replays to the same state.
    expect(hashState(replay(session.state.config, session.log, session.state.tick))).toBe(session.hash());
  });

  it('rejects invalid, unauthorised and spoofed commands with a reason to the sender only', () => {
    const { net, session, host, a, b, s1, s2 } = setup();
    const home = session.state.bodies.find((x) => x.id === session.state.homeBodyId)!;
    const bUnit = session.state.units.find((u) => u.owner === s2.id && u.kind === 'ground')!;
    const s1Land = home.sectors.find((x) => x.owner === s1.id && !isOcean(home, x))!;
    const before = hashState(session.state);
    a.command({ type: 'moveUnit', unitId: bUnit.id, targetAngle: 0.5 }); // not A's unit
    a.command({ type: 'moveUnit', unitId: bUnit.id, targetAngle: 0.5 }, { issuer: s2.id }); // spoof attempt (ignored field)
    b.command({ type: 'build', bodyId: home.id, sector: s1Land.index, building: 'farm' }); // B builds on A's land
    b.command({ type: 'spawnMeteor', x: 0, y: 0, vx: 0, vy: 0, massT: 1, radiusM: 1, composition: {} }); // host-only
    b.command({ type: 'extract', bodyId: home.id, sector: 0, resource: 'unobtainium', amount: 1 });
    b.command({ type: 'nuke' });
    b.sendRaw('{this is not json');
    b.sendRaw(JSON.stringify({ t: 'command', cmd: { type: 'build' } })); // no clientSeq
    new Client('C', net).sendRaw(JSON.stringify({ t: 'command', clientSeq: 1, cmd: { type: 'build' } })); // never joined
    net.advance(TICK_MS);
    expect(hashState(session.state)).toBe(before); // nothing applied
    expect(a.rejects.map((r) => r.reason)).toEqual([expect.stringContaining('not owned by state'), expect.stringContaining('not owned by state')]);
    expect(b.rejects).toHaveLength(6);
    expect(b.rejects.map((r) => r.reason).join('|')).toMatch(/not owned.*host\/scenario.*unknown.*unknown command type.*not JSON.*without clientSeq/);
    expect(host.rejectedLog.some((r) => r.address === 'C' && /not joined/.test(r.reason))).toBe(true);
    runTicks(net, host, 3);
    expect(a.rejects).toHaveLength(2); // A never sees B's rejections
  });

  it('commands valid when sent but invalid at apply time are rejected then', () => {
    const { net, session, host, a, s1 } = setup();
    const home = session.state.bodies.find((x) => x.id === session.state.homeBodyId)!;
    const sec = home.sectors.find((x) => x.owner === s1.id && !isOcean(home, x))!;
    const avail = sec.surface.silicate!;
    const first = a.command({ type: 'extract', bodyId: home.id, sector: sec.index, resource: 'silicate', amount: avail });
    const second = a.command({ type: 'extract', bodyId: home.id, sector: sec.index, resource: 'silicate', amount: avail }); // both pass early validation
    net.advance(TICK_MS);
    runTicks(net, host, 2);
    expect(a.applied.has(first)).toBe(true);
    expect(a.rejects).toEqual([{ clientSeq: second, reason: expect.stringContaining('rejected at apply time') }]);
  });

  it('pause/speed permissions: only the admin may change speed; changes reach both clients; paused host does not tick', () => {
    const { net, host, a, b } = setup();
    b.setSpeed(0);
    net.advance(TICK_MS);
    expect(b.rejects[0]!.reason).toMatch(/only the admin/);
    expect(host.speed).toBe(1);
    a.setSpeed(7);
    net.advance(TICK_MS);
    expect(a.rejects[0]!.reason).toMatch(/invalid speed/);
    a.setSpeed(0);
    net.advance(TICK_MS);
    expect(host.speed).toBe(0);
    expect(a.speed).toBe(0);
    expect(b.speed).toBe(0);
    const t = host.session.state.tick;
    runTicks(net, host, 50);
    expect(host.session.state.tick).toBe(t);
    a.setSpeed(5);
    net.advance(TICK_MS);
    expect(b.speed).toBe(5);
  });

  it('reconnect gets a full snapshot equal to what a connected client sees; double-binding refused', () => {
    const { net, session, host, a, b, s2 } = setup({ latencyMs: 30 });
    runTicks(net, host, 100);
    net.detach('B');
    host.disconnect('B');
    runTicks(net, host, 150);
    const intruder = new Client('B2', net);
    const b2 = new Client('B-again', net);
    b2.join(s2.id);
    net.advance(TICK_MS);
    expect(b2.view!.viewer).toBe(s2.id);
    intruder.join(s2.id);
    net.advance(TICK_MS);
    expect(intruder.errors[0]).toMatch(/already controlled/);
    settle(net, host);
    expect(b2.tick).toBe(session.state.tick);
    expect(canonicalize(publicPart(b2.view!))).toBe(canonicalize(publicPart(a.view!)));
    expect(b.tick).toBeLessThan(session.state.tick); // the old connection stopped receiving
  });

  it('protocol version mismatch and unknown state are refused', () => {
    const { net } = setup();
    const c = new Client('old', net);
    c.join(1, 999);
    c.join(424242);
    net.advance(TICK_MS);
    expect(c.errors).toEqual([expect.stringContaining('protocol 999'), expect.stringContaining('does not exist')]);
    expect(c.view).toBeNull();
  });

  it('a tampered snapshot is detected by its hash and dropped', () => {
    const { net, host, a } = setup();
    const snap = host.snapshotFor(a.stateId!);
    snap.view.tick += 1000; // modified in transit
    snap.tick += 1000;
    a.receive(JSON.stringify({ t: 'snapshot', snapshot: snap }));
    expect(a.corruptSnapshotsDropped).toBe(1);
    expect(a.tick).toBeLessThan(1000);
    void net;
  });

  it('moving a unit: the owning client sees it arrive via snapshots', () => {
    const { net, session, host, a, s1 } = setup({ latencyMs: 120 });
    const air = session.state.units.find((u) => u.owner === s1.id && u.kind === 'aircraft')!;
    const target = sectorCenter(10, 64);
    const seq = a.command({ type: 'moveUnit', unitId: air.id, targetAngle: target });
    runTicks(net, host, 300);
    settle(net, host);
    expect(a.applied.has(seq)).toBe(true);
    expect(a.view!.units.find((u) => u.id === air.id)!.angle).toBeCloseTo(target, 12);
  });
});
