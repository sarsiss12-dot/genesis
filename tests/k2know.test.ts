/** KOMPLEKS-2 K2-1: layered deposit knowledge, automatic exploration, discovery registry, projection and migration. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { Session, hashState } from '../src/sim/session';
import { assay, assayDeep, deepSurveyTicks, isAssayed, isDeepAssayed, noteFound, planHour, surveyTicks } from '../src/sim/economy';
import { colonyFlows } from '../src/sim/life';
import { depositKnowledge } from '../src/sim/knowledge';
import { validateCommand } from '../src/sim/commands';
import { assignCandidates, autoExplore } from '../src/sim/assign';
import { isKnown, markKnown } from '../src/sim/explore';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { sectorCenter, sectorOf } from '../src/sim/coords';
import type { GameState } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';
import { setOne } from './stock';

const world = (seed = 'k2-know') => Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
const setup = (seed?: string) => {
  const s = world(seed);
  const st = s.state.states[0]!;
  const body = s.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
  const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout')!;
  return { s, st, body, scout };
};
const hours = (s: Session, h: number): TickEvent[] => {
  const out: TickEvent[] = [];
  for (let k = 0; k < h * 60; k++) out.push(...s.tick());
  return out;
};
const learn = (st: GameState['states'][number], id: string) => (st.research!.done = [...new Set([...st.research!.done, id])].sort());

/** Tiles near the scout it can really walk to. */
const reach = (state: GameState, me: number, body: number, at: number, n: number) => [1, -1, 2, -2, 3, -3].map((k) => (at + k + n) % n).filter((i) => assignCandidates(state, me, body, i, 'explore').candidates.length > 0);

describe('K2-1 layered knowledge', () => {
  it('start: own surface analysed, the whole underground dark; a surface sample or the technology alone opens nothing', () => {
    const { s, st, body } = setup();
    const own = body.sectors.find((x) => x.owner === st.id && x.buildings.mine)!;
    own.underground = { titanium: 5000 };
    // Only the ground at the start mines is sampled; the rest of the start land shows signals.
    const levels = new Set(body.sectors.filter((x) => x.owner === st.id).map((x) => depositKnowledge(s.state, st.id, body, x, 'surface').level));
    expect([...levels].sort()).toEqual(['analysed', 'detected']);
    const deep = () => depositKnowledge(s.state, st.id, body, own, 'underground');
    expect(depositKnowledge(s.state, st.id, body, own, 'surface').level).toBe('analysed');
    expect(deep()).toEqual({ level: 'unknown', signal: 0, items: [] });
    learn(st, 'B_DEEP_SURVEY');
    learn(st, 'B_GEO_SURVEY');
    expect(isAssayed(st, body.id, own.index)).toBe(true);
    expect(deep().level).toBe('unknown');
    assayDeep(st, body.id, own.index);
    expect(deep().items).toEqual([{ resource: 'titanium', amount: 5000, exact: true }]);
  });

  it('the deep scan is its own command: technology, a probe, longer work; the surface stays as it was', () => {
    const { s, st, body, scout } = setup();
    const n = body.sectors.length;
    const at = sectorOf(scout.angle, n);
    const env = { issuer: st.id, cmd: { type: 'survey', unitId: scout.id, layer: 'underground' } } as const;
    expect(validateCommand(s.state, env)).toMatchObject({ ok: false, reason: expect.stringMatching(/Katmanlı sondaj/) });
    expect(assignCandidates(s.state, st.id, body.id, at, 'deep').reason).toMatch(/Katmanlı sondaj/);
    learn(st, 'B_DEEP_SURVEY');
    expect(deepSurveyTicks(st)).toBe(2 * surveyTicks(st));
    expect(assignCandidates(s.state, st.id, body.id, at, 'deep').candidates[0]!.unitId).toBe(scout.id);
    const far = reach(s.state, st.id, body.id, at, n)[0]!;
    markKnown(st, body.id, [far]);
    const surface = structuredClone(st.assayed);
    s.submit({ issuer: st.id, cmd: { type: 'assign', bodyId: body.id, sector: far, task: 'deep' } });
    s.tick();
    expect([scout.surveyAt, scout.surveyDeep]).toEqual([far, true]);
    expect(validateState(s.state)).toEqual([]);
    const ev = hours(s, 60);
    expect(isDeepAssayed(st, body.id, far)).toBe(true);
    expect(st.assayed).toEqual(surface);
    expect(scout.surveyDeep).toBeUndefined();
    expect(ev.filter((e) => e.type === 'surveyDone').map((e) => (e.type === 'surveyDone' ? [e.sector, e.layer] : []))).toEqual([[far, 'underground']]);
  });

  it('a surface mine never reaches the buried layer; an underground mine waits for the scan', () => {
    const { s, st, body } = setup();
    const col = st.life!.colonies[0]!;
    const sec = body.sectors.find((x) => x.owner === st.id && x.buildings.mine)!;
    for (const x of body.sectors) if (x.owner === st.id) x.surface = {};
    delete body.veins;
    sec.underground = { iron: 9000 };
    setOne(s.state, col, 'iron', 0);
    const plan = () => planHour(s.state, st, col, colonyFlows(s.state, st, col), s.state.tick, false).mines;
    expect(plan().every((m) => m.amount === 0)).toBe(true);
    sec.undergroundBuildings = { mine: 1, pylon: 1 };
    sec.excavatedSlots = 2;
    const under = () => plan().find((m) => m.layer === 'underground')!;
    expect(under().reason).toMatch(/derin tarama/);
    assayDeep(st, body.id, sec.index);
    expect([under().res, under().amount > 0]).toEqual(['iron', true]);
  });

  it('discovery registry: start knowns are silent, a new element is recorded once and survives save and replay', () => {
    const { s, st, body, scout } = setup();
    expect(Object.values(st.found!).every((f) => f.tick === -1)).toBe(true);
    expect(st.found!.iron && st.found!.copper && st.found!.silicate).toBeTruthy();
    const n = body.sectors.length;
    const at = sectorOf(scout.angle, n);
    const spots = reach(s.state, st.id, body.id, at, n).slice(0, 2);
    markKnown(st, body.id, spots);
    for (const i of spots) {
      st.assayed![String(body.id)] = st.assayed![String(body.id)]!.filter((x) => x !== i);
      body.sectors[i]!.surface = { titanium: 700, gold: 40 };
    }
    delete st.found!.titanium;
    delete st.found!.gold;
    const fresh: string[][] = [];
    for (const i of spots) {
      s.submit({ issuer: st.id, cmd: { type: 'assign', bodyId: body.id, sector: i, task: 'survey' } });
      for (const e of hours(s, 40)) if (e.type === 'surveyDone') fresh.push(e.fresh);
    }
    expect(fresh).toEqual([['titanium', 'gold'], []]);
    expect(st.found!.titanium).toMatchObject({ bodyId: body.id, sector: spots[0], layer: 'surface' });
    expect(st.found!.titanium!.tick).toBeGreaterThan(0);
    const back = loadSave(createSave(s.state, []));
    expect(hashState(back.state)).toBe(hashState(s.state));
    expect(noteFound(back.state.states[0]!, back.state.bodies.find((b) => b.id === body.id)!, spots[1]!, 'surface', 9)).toEqual([]);
  });

  it('automatic exploration: the idle unit that gets there first, no second search party for the same place', () => {
    const { s, st, body, scout } = setup();
    const a = autoExplore(s.state, st.id, body.id);
    expect(a.pick).toMatchObject({ unitId: scout.id, kind: 'scout' });
    expect(a.pick!.travelH).toBeGreaterThan(0);
    const twin = structuredClone(scout);
    twin.id = s.state.nextId++;
    s.state.units.push(twin);
    for (let k = 0; k < 2; k++) {
      s.submit({ issuer: st.id, cmd: { type: 'explore', unitId: autoExplore(s.state, st.id, body.id).pick!.unitId, survey: true } });
      s.tick();
    }
    const u = s.state.units.filter((x) => x.kind === 'scout' && x.owner === st.id);
    expect(u.every((x) => x.explore)).toBe(true);
    const goal = (x: (typeof u)[number]) => (x.targetAngle === null ? sectorOf(x.angle, body.sectors.length) : sectorOf(x.targetAngle, body.sectors.length));
    expect(goal(u[0]!)).not.toBe(goal(u[1]!));
    expect(autoExplore(s.state, st.id, body.id)).toMatchObject({ pick: null, busy: 2 });
    const before = st.known![String(body.id)]!.length;
    const assayedBefore = st.assayed![String(body.id)]!.length;
    // Own unanalysed ground comes first, then the map grows.
    hours(s, 72);
    expect(st.assayed![String(body.id)]!.length).toBeGreaterThan(assayedBefore);
    hours(s, 240);
    expect(st.known![String(body.id)]!.length).toBeGreaterThan(before);
  });

  it('projection: neither the registry, the scanned layer nor a planned scan reaches another player', () => {
    const { s, st, body, scout } = setup();
    const other = s.state.states[1]!;
    const own = body.sectors.find((x) => x.owner === st.id)!;
    own.underground = { iron: 700 };
    learn(st, 'B_DEEP_SURVEY');
    assayDeep(st, body.id, own.index);
    scout.surveyAt = 3;
    scout.surveyDeep = true;
    scout.angle = sectorCenter(own.index, body.sectors.length);
    const mine = projectState(s.state, st.id);
    expect(mine.states.find((x) => x.id === st.id)!.deep).toEqual(st.deep);
    expect(mine.bodies.find((b) => b.id === body.id)!.sectors[own.index]!.underground).toEqual({ iron: 700 });
    // The rival even stands next to it and sees the unit: still nothing private.
    if (other.known) markKnown(other, body.id, body.sectors.map((x) => x.index));
    s.state.units.push({ ...structuredClone(scout), id: s.state.nextId++, owner: other.id, surveyAt: undefined, surveyDeep: undefined } as never);
    const theirs = projectState(s.state, other.id);
    const me = theirs.states.find((x) => x.id === st.id)! as unknown as Record<string, unknown>;
    expect('deep' in me || 'found' in me).toBe(false);
    const b = theirs.bodies.find((x) => x.id === body.id);
    expect(b?.sectors[own.index]!.underground ?? null).toBeNull();
    const u = theirs.units.find((x) => x.id === scout.id);
    expect(u && ('surveyAt' in u || 'surveyDeep' in u)).toBe(false);
  });

  it('migration v13: what an owner could see or mine underground stays, nothing new is shown, no notices', () => {
    const text = readFileSync(new URL('./fixtures/save-v13-t1-species.json', import.meta.url), 'utf8');
    const raw = JSON.parse(text) as { state: GameState; hash?: string };
    const a = loadSave(text).state.states[0]!;
    expect(a.deep).toBeUndefined();
    expect(Object.values(a.found!).every((f) => f.tick === -1)).toBe(true);
    expect(Object.keys(a.found!)).toContain('iron');
    // The same save with the deep survey known: exactly its own analysed sectors.
    const st = raw.state.states[0]!;
    learn(st, 'B_DEEP_SURVEY');
    const body = raw.state.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const own = body.sectors.filter((x) => x.owner === st.id && st.assayed![String(body.id)]!.includes(x.index)).map((x) => x.index);
    const b = loadSave(createSave(raw.state, []).replace(/"version":27/, '"version":13')).state.states[0]!;
    expect(b.deep).toEqual({ [String(body.id)]: own });
    expect(isKnown(b, body.id, own[0]!)).toBe(true);
    void assay;
  });
});
