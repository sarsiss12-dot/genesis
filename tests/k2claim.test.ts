/** KOMPLEKS-2 K2-2: outposts: conditions, order life cycle, conflicts, ownership, saves, projection, AI purpose. */
import { describe, expect, it } from 'vitest';
import { aiClaim, AI_CLAIM_COOLDOWN, claimCost, claimPreview, freePlaces } from '../src/sim/claim';
import { validateCommand } from '../src/sim/commands';
import { assay, buildPreview, depotSectors, gridNodes, total } from '../src/sim/economy';
import { markKnown } from '../src/sim/explore';
import { colonyFlows, colonyOf } from '../src/sim/life';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { blockedReason, designOf } from '../src/sim/speciesRules';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { hashState, Session } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import type { TickEvent } from '../src/sim/events';
import { onHand } from '../src/sim/stores';
import type { GameState, Id } from '../src/sim/types';
import { paidOf, setOne } from './stock';

const setup = (seed = 'k2-claim') => {
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
  // The real tick handles the first tick's set-up; the AI state keeps out of the way unless a test wants it.
  const st = s.state.states[0]!;
  const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
  const col = colonyOf(st, body.id)!;
  return { s, st, body, col, n: body.sectors.length };
};
/** Free walkable neighbours of the own land, mapped by hand (exploration has its own tests). */
const edges = (state: GameState, st: Id, bodyId: Id) => {
  const body = state.bodies.find((b) => b.id === bodyId)!;
  const me = state.states.find((x) => x.id === st)!;
  const n = body.sectors.length;
  const out = body.sectors.filter((q) => q.owner === null && blockedReason(designOf(state, st), body, q) === null && [1, n - 1].some((k) => body.sectors[(q.index + k) % n]!.owner === st)).map((q) => q.index);
  out.forEach((i) => markKnown(me, bodyId, [i]));
  return out.filter((i) => claimPreview(state, st, bodyId, i).ok);
};
const run = (s: Session, until: (e: TickEvent[]) => boolean, h: number): { h: number; seen: TickEvent[] } => {
  const seen: TickEvent[] = [];
  for (let k = 0; k < h * 60; k++) {
    const e = s.tick();
    seen.push(...e);
    if (until(e)) return { h: k / 60, seen };
  }
  return { h, seen };
};
const world = (seeds: string[]) => {
  for (const seed of seeds) {
    const w = setup(seed);
    const at = edges(w.s.state, w.st.id, w.body.id);
    if (at.length) return { ...w, at };
  }
  throw new Error('no seed with a free neighbour');
};
const SEEDS = ['k2-claim', 'k2-c1', 'k2-c2', 'k2-c3', 'k2-c4', 'k2-c5'];

describe('K2-2 outposts', () => {
  it('needs a known, free, neighbouring, walkable tile and real material; says which is missing', () => {
    const { s, st, body, col, at, n } = world(SEEDS);
    const why = (i: number) => {
      const r = validateCommand(s.state, { issuer: st.id, cmd: { type: 'claim', bodyId: body.id, sector: i } });
      return r.ok ? null : r.reason;
    };
    const i = at[0]!;
    expect(why(i)).toBeNull();
    expect(why(body.sectors.find((q) => q.owner === st.id)!.index)).toMatch(/zaten sizin/);
    const own = new Set(body.sectors.filter((q) => q.owner === st.id).map((q) => q.index));
    const far = body.sectors.find((q) => q.owner === null && !own.has((q.index + 1) % n) && !own.has((q.index + n - 1) % n))!;
    markKnown(st, body.id, [far.index]);
    expect(why(far.index)).toMatch(/komşu değil/);
    st.known![String(body.id)] = st.known![String(body.id)]!.filter((x) => x !== i);
    expect(why(i)).toMatch(/keşfedilmeli/);
    markKnown(st, body.id, [i]);
    const foreign = s.state.states[1]!.id;
    body.sectors[i]!.owner = foreign;
    expect(why(i)).toMatch(/başka bir devlet/);
    body.sectors[i]!.owner = null;
    setOne(s.state, col, 'steel', 0);
    expect(why(i)).toMatch(/malzeme yetersiz/);
  });

  it('a natural order: material held, a crew walks and works, the tile is owned only at the end; no free depot, node or building', () => {
    const { s, st, body, col, at } = world(SEEDS);
    const i = at[0]!;
    const before = { ...col.stock };
    const cost = claimCost(s.state, st.id);
    s.submit({ issuer: st.id, cmd: { type: 'claim', bodyId: body.id, sector: i } });
    s.tick();
    const o = col.orders.find((x) => x.kind === 'claim')!;
    expect(o).toMatchObject({ sector: i, building: null });
    expect(paidOf(col, o)).toEqual(cost);
    for (const [m, v] of Object.entries(cost)) expect((before as Record<string, number>)[m]! - (col.stock as Record<string, number>)[m]!).toBe(v);
    expect(body.sectors[i]!.owner).toBeNull();
    expect(claimPreview(s.state, st.id, body.id, i).reason).toMatch(/zaten kuruluyor/);
    expect(validateState(s.state)).toEqual([]);
    const again = loadSave(createSave(s.state, [])).state;
    expect(hashState(again)).toBe(hashState(s.state));
    const depots = depotSectors(body, st.id);
    const nodes = gridNodes(body, st.id, col, false);
    const r = run(s, (e) => e.some((x) => x.type === 'claim'), 240);
    expect(r.seen.filter((x) => x.type === 'claim')).toEqual([{ type: 'claim', stateId: st.id, bodyId: body.id, sector: i, won: true }]);
    expect(r.h).toBeGreaterThan(2);
    const sec = body.sectors[i]!;
    expect(sec.owner).toBe(st.id);
    expect(sec.outpost).toBe(true);
    expect(sec.macro ?? []).toEqual([]);
    expect(sec.population).toBe(0);
    expect(depotSectors(body, st.id)).toEqual(depots);
    expect(gridNodes(body, st.id, col, false)).toEqual(nodes);
    expect(validateState(s.state)).toEqual([]);
    // Now the ordinary rules open the tile (or name the real ground reason).
    expect(buildPreview(s.state, st.id, body.id, i, 'storage').reason ?? '').not.toMatch(/sizin değil/);
    expect(loadSave(createSave(s.state, [])).state.bodies.find((b) => b.id === body.id)!.sectors[i]!.outpost).toBe(true);
  });

  it('cancel returns what is held and leaves the tile free; pausing stops the work', () => {
    const { s, st, body, col, at } = world(SEEDS);
    const i = at[0]!;
    s.submit({ issuer: st.id, cmd: { type: 'claim', bodyId: body.id, sector: i } });
    s.tick();
    const o = col.orders.find((x) => x.kind === 'claim')!;
    s.submit({ issuer: st.id, cmd: { type: 'order', bodyId: body.id, orderId: o.id, op: 'pause' } });
    run(s, () => false, 12);
    expect(o.done).toBe(0);
    const held = total(o.held);
    expect(held).toBe(total(o.cost));
    const steel = onHand(col).steel ?? 0;
    s.submit({ issuer: st.id, cmd: { type: 'order', bodyId: body.id, orderId: o.id, op: 'cancel' } });
    s.tick();
    expect(col.orders.some((x) => x.kind === 'claim')).toBe(false);
    // LOJİSTİK-1: from ground that is nobody's the material travels to the nearest depot; it is on that way, then in the store.
    expect((onHand(col).steel ?? 0) - steel).toBe(o.cost.steel);
    expect(col.loads!.filter((l) => l.for === 'home').reduce((a, l) => a + total(l.stock), 0)).toBe(held);
    run(s, () => false, 24);
    expect((col.loads ?? []).filter((l) => l.for === 'home')).toEqual([]);
    expect(body.sectors[i]!.owner).toBeNull();
  });

  it('two states on one tile: the first to finish owns it, the other order ends and its material returns', () => {
    const { s, st, body, col, at } = world(SEEDS);
    const i = at[0]!;
    const rival = s.state.states[1]!;
    s.submit({ issuer: st.id, cmd: { type: 'claim', bodyId: body.id, sector: i } });
    s.tick();
    const o = col.orders.find((x) => x.kind === 'claim')!;
    run(s, () => false, 3);
    const held = { ...o.held };
    // Set-up: the rival's outpost finished first.
    body.sectors[i]!.owner = rival.id;
    body.sectors[i]!.outpost = true;
    const r = run(s, (e) => e.some((x) => x.type === 'claim' && x.stateId === st.id), 2);
    expect(r.seen.find((x) => x.type === 'claim' && x.stateId === st.id)).toMatchObject({ won: false, sector: i });
    expect(col.orders.some((x) => x.kind === 'claim')).toBe(false);
    expect(body.sectors[i]!.owner).toBe(rival.id);
    expect(held.steel).toBeGreaterThan(0);
    expect(validateState(s.state)).toEqual([]);
  });

  it('another player sees neither the order nor an outpost out of sight', () => {
    const { s, st, body, col, at } = world(SEEDS);
    const i = at[0]!;
    s.submit({ issuer: st.id, cmd: { type: 'claim', bodyId: body.id, sector: i } });
    s.tick();
    expect(col.orders.some((x) => x.kind === 'claim')).toBe(true);
    const rival = s.state.states[1]!;
    const v = projectState(s.state, rival.id);
    expect(JSON.stringify(v.states.find((x) => x.id === st.id))).not.toMatch(/claim/);
    body.sectors[i]!.owner = st.id;
    body.sectors[i]!.outpost = true;
    const seen = projectState(s.state, rival.id).bodies.find((b) => b.id === body.id)?.sectors[i];
    if (seen && seen.owner === null) expect(seen.outpost).toBeUndefined();
    expect(projectState(s.state, st.id).bodies.find((b) => b.id === body.id)!.sectors[i]!.outpost).toBe(true);
  });

  it('the AI claims for a reason only: none with room and material; a missing ore, full land or the way out; then it pauses', () => {
    const { s, st, body, col, at } = world(SEEDS);
    const f = colonyFlows(s.state, st, col);
    expect(freePlaces(body, st.id)).toBeGreaterThanOrEqual(3);
    expect(aiClaim(s.state, st, col, f, [])).toBeNull();
    const i = at[0]!;
    body.sectors[i]!.surface = { titanium: 9000 };
    for (const q of body.sectors) if (q.owner === st.id) delete q.surface.titanium;
    // An unanalysed tile gives no reason away.
    expect(aiClaim(s.state, st, col, f, ['titanium'])).toBeNull();
    assay(st, body.id, i);
    expect(aiClaim(s.state, st, col, f, ['titanium'])).toEqual({ sector: i, why: 'deposit' });
    expect(aiClaim(s.state, st, col, f, [], (i + 0) % body.sectors.length)?.why).toBe('route');
    col.claimAt = s.state.tick;
    expect(aiClaim(s.state, st, col, f, ['titanium'])).toBeNull();
    s.state.tick += AI_CLAIM_COOLDOWN;
    expect(aiClaim(s.state, st, col, f, ['titanium'])).not.toBeNull();
  });
});
