/** F5.1 + F6.0 simulation tests (knowledge DTO, live sight, footprints, veins, vehicles). */
import { describe, expect, it } from 'vitest';
import { Session } from '../src/sim/session';
import { projectState } from '../src/net/view';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import { canonicalize } from '../src/sim/canonical';
import { skyLevel, sightOf } from '../src/sim/sky';
import { sightFn, updateSeen } from '../src/sim/sight';
import { mapsFn, roundSig } from '../src/sim/knowledge';
import { validateCommand } from '../src/sim/commands';
import { validateState } from '../src/persist/validate';
import { aiCommands } from '../src/sim/ai';
import { edgeMarker } from '../src/app/render';
import { sectorCenter } from '../src/sim/coords';
import type { Body, GameState, Unit } from '../src/sim/types';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { testConfig } from './helpers';

const sp = (): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test' };
  d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const game = (d: SpeciesDesign, pop: number, seed: string) => Session.fromConfig(testConfig({ seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop }));
const run = (s: Session, ticks: number) => {
  for (let i = 0; i < ticks; i++) s.tick();
};
const me = (s: GameState) => s.states[0]!;
const homeOf = (s: GameState) => s.bodies.find((b) => b.id === me(s).life!.colonies[0]!.bodyId)!;

/** Index of the sector farthest (circular) from every sector the viewer owns. */
function farSector(b: Body, owner: number): number {
  const n = b.sectors.length;
  const own = b.sectors.filter((x) => x.owner === owner).map((x) => x.index);
  let best = 0;
  let bestD = -1;
  for (let i = 0; i < n; i++) {
    const d = Math.min(...own.map((o) => Math.min((i - o + n) % n, (o - i + n) % n)));
    if (d > bestD) [best, bestD] = [i, d];
  }
  return best;
}

describe('F5.1-01 knowledge allowlist (DEC-0037)', () => {
  it('hidden bodies are absent from the JSON; silhouettes rough; detected bodies have no exact orbit; tracked ones do', () => {
    const s = game(sp(), 50000, 'f51-sky');
    const st = me(s.state);
    const hidden = s.state.bodies.filter((b) => skyLevel(st, b) === 0);
    expect(hidden.length).toBeGreaterThan(1);
    const v = projectState(s.state, st.id);
    const json = JSON.stringify(v);
    for (const b of hidden) {
      expect(v.bodies.some((x) => x.id === b.id) || v.sky.some((x) => x.id === b.id)).toBe(false);
      expect(json).not.toContain(`"${b.name}"`);
    }
    // No body count leaks: what is sent is exactly the known plus the detected bodies.
    expect(v.bodies.length + v.sky.length).toBe(s.state.bodies.length - hidden.length);

    // Detected (level 2): name and rough properties only.
    const target = hidden.find((b) => b.kind !== 'asteroid' && b.orbit)!;
    st.sky![String(target.id)] = { level: 2, progress: 0 };
    const v2 = projectState(s.state, st.id).sky.find((x) => x.id === target.id)!;
    expect(v2.name).toBe(target.name);
    expect(v2.orbit).toBeNull();
    expect(v2.rotationPeriodS).toBeNull();
    expect(v2.sectorCount).toBeNull();
    expect(roundSig(v2.x, 2)).toBe(v2.x);
    expect(roundSig(v2.radiusKm, 2)).toBe(v2.radiusKm);
    expect(JSON.stringify(v2)).not.toContain(String(target.orbit!.radiusKm));
    // Tracked (level 3): the measured orbit and only the mapped sectors' geography.
    st.sky![String(target.id)] = { level: 3, progress: 0 };
    st.mapped = { ...(st.mapped ?? {}), [String(target.id)]: [0, 1] };
    const v3 = projectState(s.state, st.id).sky.find((x) => x.id === target.id)!;
    expect(v3.orbit).toEqual(target.orbit);
    expect(v3.mapped.map((m) => m.index)).toEqual([0, 1]);
    expect(JSON.stringify(v3)).not.toMatch(/surface|owner|population|climate|flora/);
    // Errors about unexplored bodies answer exactly like a missing body.
    const missing = validateCommand(s.state, { issuer: st.id, cmd: { type: 'setTarget', bodyId: 987654, material: 'iron', amount: 1 } });
    const unexplored = validateCommand(s.state, { issuer: st.id, cmd: { type: 'setTarget', bodyId: target.id, material: 'iron', amount: 1 } });
    expect(missing.ok || unexplored.ok).toBe(false);
    if (!missing.ok && !unexplored.ok) expect(unexplored.reason.replace(String(target.id), 'X')).toBe(missing.reason.replace('987654', 'X'));
  });

  it('analytic occlusion: a body disc on the line of sight hides the target', () => {
    const mk = (id: number, radiusKm: number) => ({ id, radiusKm }) as Body;
    const pos = new Map([
      [1, { x: 0, y: 0 }],
      [2, { x: 1000, y: 0 }],
      [3, { x: 500, y: 10 }],
    ]);
    expect(sightOf(pos, mk(1, 5), mk(2, 5), undefined, [mk(1, 5), mk(2, 5), mk(3, 20)]).visible).toBe(false);
    expect(sightOf(pos, mk(1, 5), mk(2, 5), undefined, [mk(1, 5), mk(2, 5), mk(3, 5)]).visible).toBe(true);
  });

  it('unknown land elevation is not sent under all three map profiles; mapped land keeps its relief, seabeds never', () => {
    for (const mk of ['region', 'partial', 'surface'] as const) {
      const s = Session.fromConfig(testConfig({ seed: 'f51-map', species: sp(), demoAssets: false, homeworld: 'fitted', startPopulation: 3000, mapKnowledge: mk }));
      const st = me(s.state);
      const body = homeOf(s.state);
      const maps = mapsFn(s.state, st.id);
      const vb = projectState(s.state, st.id).bodies.find((b) => b.id === body.id)!;
      let unknownLand = 0;
      for (const sec of body.sectors) {
        const vs = vb.sectors[sec.index]!;
        if (vs.known) continue;
        if (!maps(body.id, sec.index)) {
          expect(vs.elevationM, `${mk} sector ${sec.index}`).toBeNull();
          if (sec.elevationM >= body.seaLevelM) unknownLand++;
        } else if (sec.elevationM >= body.seaLevelM) expect(vs.elevationM).toBe(sec.elevationM);
        else expect(vs.elevationM).toBeNull();
      }
      if (mk !== 'surface') expect(unknownLand, mk).toBeGreaterThan(0);
    }
  });

  it('persistent map, live sight and last-seen records stay apart (one rule for host, render and pick)', () => {
    const s = game(sp(), 50000, 'f51-live');
    const st = me(s.state);
    const other = s.state.states[1]!;
    const body = homeOf(s.state);
    const n = body.sectors.length;
    // The viewer has explored the whole world: the map is persistent, but it is not live sight.
    st.known![String(body.id)] = body.sectors.map((x) => x.index);
    const far = farSector(body, st.id);
    const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout')!;
    const home = body.sectors.find((x) => x.owner === st.id)!.index;
    scout.angle = sectorCenter(home, n);
    const foe: Unit = { ...structuredClone(scout), id: s.state.nextId++, owner: other.id, angle: sectorCenter(far, n), explore: false, targetAngle: null, status: 'idle' };
    s.state.units.push(foe);
    const sec = body.sectors[far]!;
    sec.owner = other.id;
    sec.buildings = { farm: 2 };
    sec.population = 40;

    const out = projectState(s.state, st.id);
    expect(out.units.some((u) => u.id === foe.id)).toBe(false);
    expect(sightFn(s.state, st.id).unit(foe)).toBe(false);
    const vSec = out.bodies.find((b) => b.id === body.id)!.sectors[far]!;
    expect(vSec.known).toBe(true);
    expect(vSec.elevationM).toBe(sec.elevationM);
    expect([vSec.owner, vSec.buildings, vSec.population]).toEqual([null, null, null]);

    // Live: the scout walks next to it.
    scout.angle = sectorCenter((far + 1) % n, n);
    const live = projectState(s.state, st.id);
    expect(live.units.some((u) => u.id === foe.id)).toBe(true);
    expect(live.bodies.find((b) => b.id === body.id)!.sectors[far]!.owner).toBe(other.id);
    s.state.tick = 600;
    updateSeen(s.state);
    expect(st.seen?.[String(foe.id)]).toEqual({ owner: other.id, kind: foe.kind, bodyId: body.id, angle: foe.angle, tick: 600 });

    // Out of sight again: the record keeps the last sighting; the foe moves unseen.
    scout.angle = sectorCenter(home, n);
    foe.angle = sectorCenter((far + 3) % n, n);
    s.state.tick = 660;
    updateSeen(s.state);
    expect(st.seen?.[String(foe.id)]?.tick).toBe(600);
    expect(projectState(s.state, st.id).units.some((u) => u.id === foe.id)).toBe(false);
    // Records are saved and validated.
    s.state.lifeNext = Math.max(s.state.lifeNext, 660);
    expect(validateState(s.state).filter((x) => /seen/.test(x))).toEqual([]);
    const bad = structuredClone(s.state);
    bad.states[0]!.seen![String(foe.id)]!.tick = bad.tick + 1;
    expect(validateState(bad).join()).toMatch(/bad seen record/);
    // The other state never receives the viewer's records.
    expect('seen' in projectState(s.state, other.id).states.find((x) => x.id === st.id)!).toBe(false);
  });

  it('two viewers and a reconnect get the same per-viewer allowlist the host computes', () => {
    const net = new LoopbackNetwork(20, 0, 'f51-net');
    const session = Session.fromConfig(testConfig({ seed: 'f51-net', species: sp(), demoAssets: false, homeworld: 'fitted', startPopulation: 3000 }));
    const [s1, s2] = session.state.states;
    const host = new Host(session, net, { adminStateId: s1!.id, snapshotEvery: 5 });
    const a = new Client('A', net);
    const b = new Client('B', net);
    a.join(s1!.id);
    b.join(s2!.id);
    net.advance(2000);
    for (let i = 0; i < 120; i++) {
      net.advance(100);
      host.tick();
    }
    net.detach('B');
    host.disconnect('B');
    const b2 = new Client('B2', net);
    b2.join(s2!.id);
    net.advance(10_000);
    host.broadcastSnapshots();
    net.advance(10_000);
    for (const [c, st] of [
      [a, s1!],
      [b2, s2!],
    ] as const) {
      expect(canonicalize(c.view)).toBe(canonicalize(projectState(session.state, st.id)));
      for (const body of session.state.bodies) if (skyLevel(st, body) === 0) expect(JSON.stringify(c.view)).not.toContain(`"${body.name}"`);
    }
  });

  it('the AI only names bodies it has explored', () => {
    const s = game(sp(), 3000, 'f51-ai');
    for (let h = 0; h < 72; h++) {
      for (const env of aiCommands(structuredClone(s.state))) {
        const id = (env.cmd as { bodyId?: number }).bodyId;
        if (typeof id !== 'number' || env.issuer === 'host') continue;
        const st = s.state.states.find((x) => x.id === env.issuer)!;
        expect(skyLevel(st, s.state.bodies.find((b) => b.id === id)!)).toBe(4);
      }
      run(s, 60);
    }
  });

  it('home edge arrow: none while the world is on screen, on the edge towards it otherwise', () => {
    expect(edgeMarker({ x: 400, y: 200 }, 50, 800, 400, 20)).toBeNull();
    expect(edgeMarker({ x: 900, y: 200 }, 150, 800, 400, 20)).toBeNull();
    const m = edgeMarker({ x: 2000, y: 200 }, 50, 800, 400, 20)!;
    expect(m.x).toBeCloseTo(780, 6);
    expect(m.y).toBeCloseTo(200, 6);
    expect(m.angle).toBeCloseTo(0, 6);
  });
});
