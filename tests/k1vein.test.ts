/** KOMPLEKS-1 P0: a mine takes only from vein members its state owns and has analysed. */
import { describe, expect, it } from 'vitest';
import { assay, minableFor, planHour } from '../src/sim/economy';
import { colonyFlows } from '../src/sim/life';
import { buildVeins, debitVein, veinCap, veinOf, veinReserve, VEIN_DEBIT_PER_SECTOR } from '../src/sim/veins';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { testConfig } from './helpers';

const run = (s: Session, n: number) => {
  for (let i = 0; i < n; i++) s.tick();
};

function setup() {
  const s = Session.fromConfig(testConfig({ seed: 'k1-vein', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  const n = body.sectors.length;
  // The powered sector of the start kit mines; the next three sectors complete its vein.
  const A = body.sectors.find((x) => x.owner === st.id && (x.buildings.pylon ?? 0) > 0 && x.index + 3 < n)!;
  const [B, C, D] = [1, 2, 3].map((k) => body.sectors[A.index + k]!);
  for (const x of body.sectors) {
    delete x.surface.iron;
    delete x.underground.iron;
  }
  A.surface.iron = 2;
  for (const x of [B, C, D]) x!.surface.iron = 5000;
  B!.owner = s.state.states[1]!.id; // foreign
  C!.owner = st.id; // own, not analysed
  D!.owner = null; // unowned
  for (const x of [A, B!, C!, D!]) {
    const list = st.assayed?.[String(body.id)];
    if (list && x !== A) st.assayed![String(body.id)] = list.filter((i) => i !== x.index);
  }
  assay(st, body.id, A.index);
  assay(st, body.id, B!.index); // analysing a foreign sector gives no right to mine it
  buildVeins(s.state, body);
  A.buildings.mine = 5;
  col.targets = { ...col.targets, iron: 1_000_000 };
  return { s, st, col, body, A, B: B!, C: C!, D: D! };
}

describe('KOMPLEKS-1 P0: unauthorised extraction from shared veins', () => {
  it('foreign, unowned and unanalysed members are neither counted nor debited', () => {
    const { s, st, col, body, A, B, C, D } = setup();
    const v = veinOf(body, 'surface', 'iron', A.index)!;
    expect(v.sectors).toEqual([A.index, B.index, C.index, D.index]);
    const plan = planHour(s.state, st, col, colonyFlows(s.state, st, col), s.state.tick, false);
    const iron = plan.mines.filter((m) => m.sector === A.index && m.res === 'iron').reduce((a, m) => a + m.amount, 0);
    expect(iron).toBeLessThanOrEqual(2);
    run(s, 24 * 60);
    expect([B.surface.iron, C.surface.iron, D.surface.iron]).toEqual([5000, 5000, 5000]);
    expect(A.surface.iron ?? 0).toBeGreaterThanOrEqual(0);
  });
  it('an own member opens up once analysed, and only it pays', () => {
    const { s, st, body, A, B, C, D } = setup();
    assay(st, body.id, C.index);
    run(s, 24 * 60);
    expect(C.surface.iron ?? 0).toBeLessThan(5000);
    expect([B.surface.iron, D.surface.iron]).toEqual([5000, 5000]);
    expect(A.surface.iron ?? 0).toBeLessThanOrEqual(2);
  });
  it('reserve, cap and debit use the same access filter; two owners together never exceed the vein cap', () => {
    const { body, A, B, C, D } = setup();
    const v = veinOf(body, 'surface', 'iron', A.index)!;
    const mine = (i: number) => i === A.index || i === C.index;
    const theirs = (i: number) => !mine(i);
    expect(veinReserve(body, v, mine)).toBe(5002);
    expect(veinCap(v, mine)).toBe(2 * VEIN_DEBIT_PER_SECTOR);
    expect(veinCap(v, mine) + veinCap(v, theirs)).toBe(veinCap(v));
    expect(debitVein(body, v, A.index, 9999, mine)).toBe(5002);
    expect([B.surface.iron, D.surface.iron]).toEqual([5000, 5000]);
  });
  it('locked (rare) resources stay out of the mines until researched', () => {
    const { st } = setup();
    expect(minableFor(st)).not.toContain('uranium');
  });
});
