/** ASTEROİT-1 B/D: looked at from orbit before it is landed on, a load the home landing bears, and the signs of the map. */
import { beforeAll, describe, expect, it } from 'vitest';
import { joinStones } from '../src/app/stoneArt';
import { vehicleSig } from '../src/app/vehiclePanel';
import { projectState } from '../src/net/view';
import { createSave, loadSave } from '../src/persist/save';
import { stoneNeed, stoneSteps } from '../src/sim/aiSpace';
import { fallMs, touchLimit } from '../src/sim/landing';
import { homeSite, softLoad } from '../src/sim/missionOrders';
import { cloneState, hashState, Session } from '../src/sim/session';
import { oreSigns, unsurveyed } from '../src/sim/spaceMining';
import { softKg } from '../src/sim/transfer';
import type { GameState } from '../src/sim/types';
import { at, stoneYard, type Yard } from './stoneYard';

let yard: Yard;
let id: number;
/** In orbit round the stone, some tiles read from there; and the same later, on the ground. */
let above: GameState;
beforeAll(() => {
  yard = stoneYard();
  id = yard.stone.id;
  const h = at(yard.s.state, id);
  // Nothing of its ground is known when the craft gets there.
  for (const k of ['known', 'assayed', 'deep', 'sounded'] as const) if (h.st[k]) delete h.st[k]![String(id)];
  if (!h.st.research!.done.includes('B_DEEP_SURVEY')) h.st.research!.done.push('B_DEEP_SURVEY');
  h.send({ type: 'run', op: 'start', craft: yard.craft.id, from: h.body.id, to: id, minT: 1, repeat: true });
  h.s.tick();
  expect(h.until(() => (h.st.sounded?.[String(id)]?.length ?? 0) >= 3)).toBe(true);
  above = cloneState(h.s.state);
}, 60_000);
const here = () => at(above, id);

describe('AST-02 a look from orbit first', () => {
  it('the craft stays up while it reads: a tile an hour, paid from its battery', () => {
    const h = here();
    const u = h.u();
    expect(u.bodyId).toBe(id);
    expect(u.spaceflight!.landed).toBeUndefined();
    expect(h.run()!.note).toMatch(/yörüngeden taranıyor/);
    const n = unsurveyed(h.st, h.stone).length;
    h.s.run(120);
    expect(unsurveyed(h.st, h.stone).length).toBe(Math.max(0, n - 2));
  });
  it('it learns that something lies there, never what, nor how much; ice is no ore', () => {
    const h = here();
    const read = h.st.sounded![String(id)]!;
    const i = read[0]!;
    const q = h.stone.sectors[i]!;
    q.surface = { water: 9000 };
    q.underground = { water: 9000 };
    expect(oreSigns(h.s.state, h.st, h.stone, i)).toEqual({ surface: 0, below: 0 });
    // What a tile holds is told by nobody before it is read on the spot.
    expect(h.st.assayed?.[String(id)] ?? []).toEqual([]);
    expect(h.st.deep?.[String(id)] ?? []).toEqual([]);
  });
  it('a rival is told neither the tiles nor the runs', () => {
    const v = projectState(here().s.state, here().st.id + 999);
    expect(JSON.stringify(v.states)).not.toMatch(/"sounded"|"runs"/);
  });
  it('where no sign shows it does not land at all: home empty, and the run ends there', () => {
    const h = here();
    for (const q of h.stone.sectors) {
      q.surface = {};
      q.underground = {};
    }
    const w = at(h.s.state, id);
    let stood = false;
    expect(w.until(() => {
      const u = w.u();
      stood ||= u?.bodyId === id && !!u.spaceflight?.landed;
      return !w.st.runs?.length;
    })).toBe(true);
    expect(stood).toBe(false);
  });
  it('saved in the middle of the look it goes on the same', () => {
    const a = new Session(cloneState(above));
    const b = new Session(loadSave(createSave(cloneState(above), [])).state);
    a.run(3000);
    b.run(3000);
    expect(hashState(b.state)).toBe(hashState(a.state));
  });
});

describe('AST-02 a load the landing at home bears', () => {
  it('under a parachute the heavier craft falls faster: what one tile bears is what the ground run says', () => {
    const h = here();
    const s = h.u().spaceflight!;
    const own = h.body.sectors.filter((q) => q.owner === h.st.id).map((q) => q.index);
    const site = homeSite(h.st, s, h.body)!;
    expect(own).toContain(site);
    const most = softKg(s, h.body, site);
    expect(most).toBeGreaterThan(s.dryKg);
    // Four times the weight comes down twice as fast.
    expect(fallMs(s.kit, 4 * most, 9.81, 1.2) / fallMs(s.kit, most, 9.81, 1.2)).toBeCloseTo(2, 6);
    expect(touchLimit(s.kit, most, false) || touchLimit(s.kit, most, true)).toBeGreaterThan(0);
    const t = softLoad(h.st, s, s.dryKg, h.body);
    expect(t).toBe(Math.floor((Math.max(...own.map((i) => softKg(s, h.body, i))) - s.dryKg) / 1000));
    // A smaller parachute, a smaller load; in no air there is no such limit.
    const less = { ...s, kit: { ...s.kit!, chuteM2: s.kit!.chuteM2 / 2 } };
    expect(softLoad(h.st, less, s.dryKg, h.body)).toBeLessThanOrEqual(t);
    expect(softKg(s, h.stone, 0)).toBe(Infinity);
  });
});

describe('AST-01 / AST-04 on the screen', () => {
  const spot = (n: number, x: number, y: number, level = 3, family: 'near' | undefined = undefined) => ({ body: { id: n, name: `T${n}`, ...(family ? { family } : {}) }, x, y, level }) as unknown as Parameters<typeof joinStones>[0][number];
  it('signs on top of each other become one with a count; the chosen one and own runs stay in front', () => {
    const many = Array.from({ length: 200 }, (_, k) => spot(k + 1, 100 + (k % 10), 100 + Math.floor(k / 10)));
    const one = joinStones(many, new Map(), null);
    expect(one.length).toBeLessThan(8);
    expect(one.reduce((a, m) => a + m.ids.length, 0)).toBe(200);
    const chosen = joinStones(many, new Map([[150, 'wait']]), 77);
    expect(chosen[0]!.ids[0]).toBe(77);
    expect(chosen.some((m) => m.run === 'wait')).toBe(true);
    expect(joinStones([spot(1, 0, 0), spot(2, 400, 0)], new Map(), null)).toHaveLength(2);
  });
  it('the mining screen is drawn again when a run says something new, not only on the hour', () => {
    const h = here();
    const ui = { tab: 'space', past: { back: [], ahead: [] } } as unknown as Parameters<typeof vehicleSig>[2];
    const a = vehicleSig(h.s.state, h.st.id, ui);
    h.run()!.note = 'başka bir söz';
    expect(vehicleSig(h.s.state, h.st.id, ui)).not.toBe(a);
  });
});

describe('AST-04 an AI goes the same way', () => {
  const fed = { foodProd: 10, foodUse: 1, liquidProd: 10, liquidUse: 1 };
  it('its orders are the ordinary ones: a run for the miner that is ready, else look, learn, design, make what is short, build', () => {
    const h = at(yard.s.state, id);
    h.st.runs = undefined as never;
    delete h.st.runs;
    const miner = h.col.yard!.ready.find((r) => r.kit?.anchorN)!;
    const [go] = stoneSteps(h.s.state, h.st, h.col, fed).slice(-1);
    // ASTEROİT-1.1: ground nobody has read is one trip; it goes again and again only for an ore it has read there and lacks at home.
    expect(go).toMatchObject({ type: 'run', op: 'start', craft: miner.id, to: id });
    expect(go).not.toHaveProperty('repeat');
    expect(h.judge(go!)).toEqual({ ok: true });
    // Hungry people come first.
    expect(stoneSteps(h.s.state, h.st, h.col, { ...fed, foodProd: 0 })).toEqual([]);
    // No miner yet: every order it thinks of is one the common judge takes, or a bill that is not covered.
    h.col.yard!.ready = [];
    const seen = new Set<string>();
    for (let d = 0; d < 12; d++) {
      h.s.state.tick += 1440;
      for (const c of stoneSteps(h.s.state, h.st, h.col, fed)) {
        seen.add(`${c.type}${'op' in c ? c.op : ''}`);
        if (c.type === 'vehicle') { expect(h.judge(c)).toEqual({ ok: true }); h.send(c); h.s.tick(); }
      }
    }
    expect([...seen]).toContain('vehicledesign');
    expect([...seen].some((x) => x === 'spacebuild' || x === 'finaladd')).toBe(true);
  });
  it('it wants the research only for a stone it has measured itself', () => {
    const h = at(yard.s.state, id);
    h.st.research!.done = h.st.research!.done.filter((t) => t !== 'C_ASTEROID');
    expect(stoneNeed(h.s.state, h.st)).toContain('C_ASTEROID');
    h.st.sky![String(id)] = { ...h.st.sky![String(id)]!, level: 2 };
    expect(stoneNeed(h.s.state, h.st)).toEqual([]);
    delete h.st.sky![String(id)];
    expect(stoneSteps(h.s.state, h.st, h.col, fed)).toEqual([]);
  });
});
