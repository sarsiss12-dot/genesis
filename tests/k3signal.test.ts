/** KOMPLEKS-3 K3-1 (KI-0069): anonymous ore signals reach a remote viewer as classes, nothing more. */
import { describe, expect, it } from 'vitest';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import { projectState } from '../src/net/view';
import { depositKnowledge } from '../src/sim/knowledge';
import { assayDeep } from '../src/sim/economy';
import { isDeepVein } from '../src/sim/geology';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const world = () => {
  for (let k = 0; ; k++) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: `k3-signal-${k}`, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
    const b = s.state.bodies.find((x) => x.id === s.state.homeBodyId)!;
    const v = b.veins!.find((x) => x.layer === 'underground' && isDeepVein(x));
    if (v) return { s, b, v, st: s.state.states[0]!, other: s.state.states[1]! };
  }
};

describe('K3-1 signals in the network view', () => {
  it('surface and deep signals arrive as the class the viewer knows; no type, tonnes, depth or vein with them', () => {
    const { s, b, v, st, other } = world();
    const i = v.sectors[0]!;
    st.known![String(b.id)] = b.sectors.map((q) => q.index);
    const sees = (id: number) => projectState(s.state, id).bodies.find((x) => x.id === b.id)!;
    expect(sees(st.id).sectors[i]!.signal?.below).toBeUndefined();
    assayDeep(st, b.id, i);
    const mine = sees(st.id);
    for (const q of b.sectors) {
      const [top, deep] = [depositKnowledge(s.state, st.id, b, q, 'surface'), depositKnowledge(s.state, st.id, b, q, 'underground')];
      expect(mine.sectors[q.index]!.signal ?? {}).toEqual({ ...(top.signal ? { surface: top.signal } : {}), ...(deep.below ? { below: deep.below } : {}) });
    }
    expect(mine.sectors[i]!.signal!.below).toBeGreaterThan(0);
    expect(Object.keys(mine.sectors[i]!.underground ?? {})).not.toContain(v.resource);
    expect((mine.veins ?? []).some((x) => x.id === v.id)).toBe(false);
    // The neighbour knows the tile but did not scan it: no signal from below for them, whoever owns the ground.
    if (other.known) other.known[String(b.id)] = b.sectors.map((q) => q.index);
    expect(sees(other.id).sectors[i]!.signal?.below).toBeUndefined();
    // Two worlds that differ only in what the signal hides look the same to the viewer.
    const a = JSON.stringify(mine.sectors[i]);
    const q = b.sectors[i]!;
    q.underground = { ...q.underground, [v.resource]: q.underground[v.resource]! + 1 };
    expect(JSON.stringify(sees(st.id).sectors[i])).toBe(a);
  });

  it('unknown ground carries no signal, and a joined client receives what the projection gives', () => {
    const { s, b, st } = world();
    const net = new LoopbackNetwork(0, 0, 'k3-signal');
    new Host(s, net, { adminStateId: st.id, snapshotEvery: 5 });
    const c = new Client('a', net);
    c.join(st.id);
    net.advance(5000);
    const body = c.view!.bodies.find((x) => x.id === b.id)!;
    expect(body.sectors.filter((q) => !q.known && q.signal)).toEqual([]);
    expect(body.sectors.some((q) => q.signal?.surface)).toBe(true);
    expect(c.corruptSnapshotsDropped).toBe(0);
  });
});
