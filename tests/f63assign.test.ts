/** F6.3-05: tile tasks from the map — earliest safe finish, no duplicates, no busy units, save/load. */
import { describe, expect, it } from 'vitest';
import { Session, hashState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { assignCandidates } from '../src/sim/assign';
import { sectorOf } from '../src/sim/coords';
import { isAssayed } from '../src/sim/economy';
import { spawnTeam } from '../src/sim/teams';
import { blockedReason, designOf } from '../src/sim/speciesRules';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { validateCommand, type Command } from '../src/sim/commands';
import { testConfig } from './helpers';

const world = (seed = 'f63as') => {
  const s = Session.fromConfig(testConfig({ seed, species: { ...structuredClone(DEFAULT_SPECIES), name: 'T' }, demoAssets: false, homeworld: 'fitted', startPopulation: 50000 }));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
  return { s, st, col, body, n: body.sectors.length };
};
const env = (x: ReturnType<typeof world>, cmd: Command) => ({ issuer: x.st.id, cmd });
/** A passable land target `k` sectors from the scout, not analysed yet. */
const target = (x: ReturnType<typeof world>, from: number, k: number) => {
  const d = designOf(x.s.state, x.st.id);
  for (let j = k; j < x.n / 2; j++) {
    const i = (from + j) % x.n;
    let ok = true;
    for (let t = 1; t <= j; t++) if (blockedReason(d, x.body, x.body.sectors[(from + t) % x.n]!)) ok = false;
    if (ok && !isAssayed(x.st, x.body.id, i)) return i;
  }
  return null;
};

describe('F6.3-05 tile tasks', () => {
  it('picks the earliest safe finish (a nearer but busy unit is skipped), refuses a duplicate target, and analyses on arrival', () => {
    const x = world();
    const scout = x.s.state.units.find((u) => u.owner === x.st.id && u.kind === 'scout')!;
    scout.explore = false;
    scout.status = 'idle';
    scout.targetAngle = null;
    const here = sectorOf(scout.angle, x.n);
    const t = target(x, here, 3)!;
    expect(t).not.toBeNull();
    // A second team far away: the start scout is nearer and wins; when it is busy, the far team is taken.
    const far = spawnTeam(x.s.state, x.st, x.body.id, (here + Math.floor(x.n / 2)) % x.n, 20);
    const r = assignCandidates(x.s.state, x.st.id, x.body.id, t, 'survey');
    expect(r.candidates[0]?.unitId).toBe(scout.id);
    for (let i = 1; i < r.candidates.length; i++) expect(r.candidates[i]!.finishH).toBeGreaterThanOrEqual(r.candidates[i - 1]!.finishH);
    expect(x.s.submit(env(x, { type: 'assign', bodyId: x.body.id, sector: t, task: 'survey' }))).toEqual({ ok: true });
    x.s.tick();
    expect(scout.surveyAt).toBe(t);
    expect(scout.status).toBe('moving');
    // Duplicate: the same tile again is refused; the busy scout is not a candidate for another tile.
    expect(validateCommand(x.s.state, env(x, { type: 'assign', bodyId: x.body.id, sector: t, task: 'explore' })).ok).toBe(false);
    const other = assignCandidates(x.s.state, x.st.id, x.body.id, (t + 1) % x.n, 'explore');
    expect(other.candidates.some((c) => c.unitId === scout.id)).toBe(false);
    expect(other.candidates.some((c) => c.unitId === far.id) || other.reason !== null).toBe(true);
    // Save/load mid-route keeps the pending analysis; replay hash equal.
    const back = loadSave(createSave(x.s.state, x.s.log));
    expect(hashState(back.state)).toBe(hashState(x.s.state));
    expect(back.state.units.find((u) => u.id === scout.id)!.surveyAt).toBe(t);
    expect(validateState(back.state)).toEqual([]);
    // Arrival starts the analysis; it completes as a normal survey.
    for (let k = 0; k < 20 * 1440 && !isAssayed(x.st, x.body.id, t); k++) x.s.tick();
    expect(isAssayed(x.st, x.body.id, t)).toBe(true);
    expect(scout.surveyAt).toBeUndefined();
  });

  it('a chosen unit must be a candidate; host, unknown body and already analysed tiles are refused; no unit → reason', () => {
    const x = world('f63as2');
    const scout = x.s.state.units.find((u) => u.owner === x.st.id && u.kind === 'scout')!;
    const here = sectorOf(scout.angle, x.n);
    expect(validateCommand(x.s.state, { issuer: 'host', cmd: { type: 'assign', bodyId: x.body.id, sector: here, task: 'explore' } }).ok).toBe(false);
    expect(validateCommand(x.s.state, env(x, { type: 'assign', bodyId: x.body.id, sector: here, task: 'explore', unitId: 99999 })).ok).toBe(false);
    expect(validateCommand(x.s.state, env(x, { type: 'assign', bodyId: x.body.id, sector: 99999, task: 'explore' })).ok).toBe(false);
    const done = x.body.sectors.find((q) => isAssayed(x.st, x.body.id, q.index));
    if (done) expect(validateCommand(x.s.state, env(x, { type: 'assign', bodyId: x.body.id, sector: done.index, task: 'survey' })).ok).toBe(false);
    // No idle unit at all: the reason names what to do.
    for (const u of x.s.state.units.filter((q) => q.owner === x.st.id)) u.explore = true;
    const none = assignCandidates(x.s.state, x.st.id, x.body.id, (here + 2) % x.n, 'explore');
    expect(none.candidates).toEqual([]);
    expect(none.reason).toMatch(/uygun birim yok|boşta/);
  });
});
