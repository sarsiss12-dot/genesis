// F4.0 (sim side). F4.0-01: life clock at real hour/day boundaries, controller
// authority (KI-0026), compatible random homeworld (KI-0030), small aquatic
// colony under AI management (KI-0029), real v6 save fixtures.
import { mineOptions } from '../src/sim/mining';
import { depositKnowledge } from '../src/sim/knowledge';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { createWorld, RANDOM_MIN_HABITABILITY } from '../src/sim/worldgen';
import { assess } from '../src/sim/environment';
import { colonyFlows, DAY_TICKS, LIFE_PERIOD_TICKS } from '../src/sim/life';
import { aiCommands, AI_OFFSET_TICKS, AI_PERIOD_TICKS, isAiState } from '../src/sim/ai';
import { validateCommand, type Envelope } from '../src/sim/commands';
import { freeFoot } from '../src/sim/macro';
import { createSave, loadSave } from '../src/persist/save';
import { canonicalHash } from '../src/sim/canonical';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import type { GameState } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';
import { stripNewerFields, testConfig } from './helpers';
import { paidOf, setStock, stockAtPlants } from './stock';
import { onHand } from '../src/sim/stores';

const sp = (over: Partial<SpeciesDesign> = {}): SpeciesDesign => {
  const d = { ...structuredClone(DEFAULT_SPECIES), name: 'Test', ...over };
  if (!('diet' in over)) d.diet = d.metabolism === 'heterotroph' ? 'omnivore' : null;
  return d;
};
const BORON = sp({ name: 'Amonyak', biochem: 'boron', solvent: 'ammonia', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'carnivore', anatomy: { ...DEFAULT_SPECIES.anatomy, plan: 'radial', head: 'none', tail: 'none', eyes: 3, arms: 0, manipulator: 'mandibles', legs: 0, tentacles: 5 } });
const game = (d: SpeciesDesign = sp(), pop = 50000, seed = 'f40', extra = {}) => Session.fromConfig(testConfig({ seed, species: d, demoAssets: false, homeworld: 'fitted', startPopulation: pop, ...extra }));
const run = (s: Session, ticks: number) => {
  const ev: TickEvent[] = [];
  for (let i = 0; i < ticks; i++) ev.push(...s.tick());
  return ev;
};
const popOf = (s: GameState, id: number) => s.bodies.reduce((a, b) => a + b.sectors.reduce((c, x) => c + (x.owner === id ? x.population : 0), 0), 0);
const food = (s: GameState) => s.states[0]!.life!.colonies[0]!.food;

describe('life clock (F4.0-01)', () => {
  it('processes nothing at tick 0 and each hour once, after it has elapsed (0/1, 59/60)', () => {
    const s = game();
    expect(s.state.lifeNext).toBe(LIFE_PERIOD_TICKS);
    const f0 = food(s.state);
    run(s, 1);
    expect([s.state.tick, food(s.state), s.state.lifeNext]).toEqual([1, f0, 60]);
    run(s, 58);
    expect([s.state.tick, food(s.state)]).toEqual([59, f0]);
    run(s, 1);
    expect(s.state.tick).toBe(60);
    expect(food(s.state)).not.toBe(f0);
    expect(s.state.lifeNext).toBe(120);
  });

  it('the first day is processed once at tick 1440, not at tick 0 (1439/1440)', () => {
    const s = game();
    run(s, 1439);
    expect(s.state.lifeNext).toBe(1440);
    const before = JSON.stringify(s.state.states[0]!.life);
    run(s, 1);
    expect(s.state.lifeNext).toBe(1440 + LIFE_PERIOD_TICKS);
    expect(JSON.stringify(s.state.states[0]!.life)).not.toBe(before);
    // 24 hours processed in the first day: lifeNext moved 24 times.
    expect((s.state.lifeNext - LIFE_PERIOD_TICKS) / LIFE_PERIOD_TICKS).toBe(DAY_TICKS / LIFE_PERIOD_TICKS);
  });

  it('save mid-hour and mid-day continues exactly like the uninterrupted run; replay is deterministic', () => {
    const a = game(sp(), 50000, 'clock');
    run(a, 1430);
    for (const at of [1430, 1470]) {
      if (a.state.tick !== at) run(a, at - a.state.tick);
      const { state, log } = loadSave(createSave(a.state, a.log));
      const b = new Session(state, log);
      const c = new Session(structuredClone(a.state), [...a.log]);
      run(b, 75);
      run(c, 75);
      expect(canonicalHash(b.state)).toBe(canonicalHash(c.state));
    }
    const x = game(sp(), 50000, 'clock');
    const y = game(sp(), 50000, 'clock');
    run(x, 3000);
    run(y, 3000);
    expect(canonicalHash(x.state)).toBe(canonicalHash(y.state));
  });

  it('speed only changes how many ticks run per frame; pause runs none (host)', () => {
    const net = new LoopbackNetwork(0, 0, 'clock');
    const session = game(sp(), 50000, 'speed', { stateCount: 1 });
    const host = new Host(session, net, { adminStateId: session.state.states[0]!.id });
    host.speed = 0;
    expect(host.tick()).toBe(false);
    expect(session.state.tick).toBe(0);
    host.speed = 1;
    for (let i = 0; i < 60; i++) host.tick();
    const ref = game(sp(), 50000, 'speed', { stateCount: 1 });
    run(ref, 60);
    expect(canonicalHash(session.state)).toBe(canonicalHash(ref.state));
  });

  it('a real F3.0 v6 save made mid-hour migrates its clock: the pending hour runs once', () => {
    const text = readFileSync('tests/fixtures/save-v6-f30-species.json', 'utf8');
    const exp = JSON.parse(readFileSync('tests/fixtures/save-v6-f30-species.expected.json', 'utf8')) as { savedTick: number };
    const { state, migratedFrom } = loadSave(text);
    expect(migratedFrom).toBe(6);
    expect(state.tick).toBe(exp.savedTick);
    expect(state.lifeNext).toBe(2040);
    const s = new Session(state);
    run(s, 10);
    expect(s.state.lifeNext).toBe(2100);
    // Boundary saves: an already-reached boundary is processed on the next step, a fresh world's first hour is 60.
    const raw = JSON.parse(text) as { state: { tick: number }; tick: number };
    for (const [tick, next] of [[0, 60], [2040, 2040], [2041, 2100]] as const) {
      const r = structuredClone(raw);
      r.state.tick = tick;
      r.tick = tick;
      const m = MIGRATE(r);
      expect(m.lifeNext, String(tick)).toBe(next);
    }
  });
});

// Run only the v6 -> v7 migration step on a raw save object (the full loader also checks the hash).
import { MIGRATIONS } from '../src/persist/save';
const MIGRATE = (raw: { state: unknown }) => (MIGRATIONS[6]!(raw as never) as unknown as { state: GameState }).state;

describe('controller authority (F4.0-01, KI-0026)', () => {
  const aiState = (s: GameState) => s.states.find((x) => x.controller === 'ai')!;

  it('new species worlds: the player is human, AI species AI; control is a state field', () => {
    const s = game().state;
    expect(s.states.map((x) => x.controller)).toEqual(['human', ...s.states.slice(1).map(() => 'ai')]);
    const st = aiState(s);
    st.controller = 'human';
    expect(isAiState(s, st)).toBe(false);
    s.states[0]!.controller = 'ai';
    expect(isAiState(s, s.states[0]!)).toBe(true);
    // Classic worlds: nobody is AI-controlled.
    expect(createWorld(testConfig({ seed: 'cl' })).states.every((x) => x.controller === 'human')).toBe(true);
  });

  it('setController is a host command; a state cannot hand itself or others over', () => {
    const s = game().state;
    const ai = aiState(s);
    const cmd = { type: 'setController', stateId: ai.id, controller: 'human' } as const;
    expect(validateCommand(s, { issuer: s.states[0]!.id, cmd }).ok).toBe(false);
    expect(validateCommand(s, { issuer: ai.id, cmd }).ok).toBe(false);
    expect(validateCommand(s, { issuer: 'host', cmd }).ok).toBe(true);
    expect(validateCommand(s, { issuer: 'host', cmd: { ...cmd, stateId: 9999 } }).ok).toBe(false);
    expect(validateCommand(s, { issuer: 'host', cmd: { ...cmd, controller: 'bot' } } as unknown as Envelope).ok).toBe(false);
  });

  it('a takeover in the same tick as an AI round wins: the AI issues nothing for that state', () => {
    const round = AI_PERIOD_TICKS + AI_OFFSET_TICKS;
    const ref = game(sp(), 50000, 'take');
    run(ref, round);
    const ai = aiState(ref.state);
    expect(aiCommands(ref.state).some((e) => e.issuer === ai.id)).toBe(true);
    const by = (ev: TickEvent[], id: number) => ev.filter((e) => e.type === 'commandApplied' && e.issuer === id).length;
    const refEv = ref.tick();
    expect(by(refEv, ai.id)).toBeGreaterThan(0);

    const s = game(sp(), 50000, 'take');
    run(s, round);
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: ai.id, controller: 'human' } });
    const ev = s.tick();
    expect(by(ev, ai.id)).toBe(0);
    expect(s.state.states.find((x) => x.id === ai.id)!.controller).toBe('human');
    // Later rounds stay silent too: the AI never overrides a human-controlled state.
    expect(by(run(s, AI_PERIOD_TICKS * 3), ai.id)).toBe(0);
    // Deterministic: the same commands give the same world.
    const t = game(sp(), 50000, 'take');
    run(t, round);
    t.submit({ issuer: 'host', cmd: { type: 'setController', stateId: ai.id, controller: 'human' } });
    run(t, 1 + AI_PERIOD_TICKS * 3);
    expect(canonicalHash(t.state)).toBe(canonicalHash(s.state));
  });

  it('host: joining an AI state takes it over; a disconnect keeps it human; handBack gives it to the AI', () => {
    const net = new LoopbackNetwork(0, 0, 'ctl');
    const session = game(sp(), 50000, 'ctl');
    const host = new Host(session, net, { adminStateId: session.state.states[0]!.id });
    const ai = aiState(session.state);
    const c = new Client('C', net);
    c.join(ai.id);
    net.advance(1000);
    expect(host.bindingOf('C')?.stateId).toBe(ai.id);
    expect(host.handBack(ai.id)).toBe(false); // bound: refused
    host.tick();
    expect(ai.controller).toBe('human');
    host.disconnect('C');
    for (let i = 0; i < 5; i++) host.tick();
    expect(ai.controller).toBe('human');
    expect(host.handBack(ai.id)).toBe(true);
    host.tick();
    expect(ai.controller).toBe('ai');
    // Reconnect: taken over again; the takeover is in the replay log.
    c.join(ai.id);
    net.advance(1000);
    host.tick();
    expect(ai.controller).toBe('human');
    expect(session.log.filter((e) => e.env.issuer === 'host' && e.env.cmd.type === 'setController')).toHaveLength(3);
  });

  it('save/load keeps the controller; v6 migration: F3.0 AI species stay AI, the player is human', () => {
    const s = game();
    s.state.states[0]!.controller = 'ai';
    const back = loadSave(createSave(s.state, s.log)).state;
    expect(back.states.map((x) => x.controller)).toEqual(s.state.states.map((x) => x.controller));
    const v6 = loadSave(readFileSync('tests/fixtures/save-v6-f30-species.json', 'utf8')).state;
    expect(v6.states.map((x) => x.controller)).toEqual(['human', ...v6.states.slice(1).map(() => 'ai')]);
    const classic = loadSave(readFileSync('tests/fixtures/save-v6-f30-classic.json', 'utf8')).state;
    expect(classic.states.every((x) => x.controller === 'human')).toBe(true);
  });

  it('a real F3.0 classic v6 save continues exactly like the F3.0 code (300 ticks)', () => {
    const exp = JSON.parse(readFileSync('tests/fixtures/save-v6-f30-classic.expected.json', 'utf8')) as { hashAfter300: string };
    const { state } = loadSave(readFileSync('tests/fixtures/save-v6-f30-classic.json', 'utf8'));
    const s = new Session(state);
    run(s, 300);
    expect(canonicalHash(stripNewerFields(s.state, 6))).toBe(exp.hashAfter300);
  });
});

describe('homeworld modes (F4.0-01, KI-0030)', () => {
  const designs = [
    sp(),
    sp({ name: 'Metan', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', metabolism: 'heterotroph', diet: 'herbivore', anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' } }),
    BORON,
    sp({ name: 'Işık', biochem: 'carbonSilicon', solvent: 'formamide', metabolism: 'phototroph', diet: null }),
  ];

  it(`'random' is random but compatible: habitability >= ${RANDOM_MIN_HABITABILITY} for every design and seed; reproducible per seed`, () => {
    const temps = new Set<number>();
    for (const d of designs)
      for (let i = 0; i < 6; i++) {
        const seed = `rh-${i}`;
        const w = createWorld(testConfig({ seed, species: d, homeworld: 'random', demoAssets: false, startPopulation: 3000 }));
        const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
        const a = assess(d, home, home.climate);
        expect(a.habitability, `${d.name} ${seed}`).toBeGreaterThanOrEqual(RANDOM_MIN_HABITABILITY);
        expect(a.blocking, `${d.name} ${seed}`).toEqual([]);
        temps.add(Math.round(home.climate!.tempK));
        const again = createWorld(testConfig({ seed, species: d, homeworld: 'random', demoAssets: false, startPopulation: 3000 }));
        expect(canonicalHash(again)).toBe(canonicalHash(w));
      }
    // Not just the fitted world under another name: the profile varies with the seed.
    expect(temps.size).toBeGreaterThan(4);
  });

  it("an incompatible world is only possible as an explicit 'challenge' start", () => {
    let hostile = 0;
    for (let i = 0; i < 6; i++) {
      const d = designs[1]!;
      const w = createWorld(testConfig({ seed: `ch-${i}`, species: d, homeworld: 'challenge', demoAssets: false, startPopulation: 3000 }));
      const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
      if (assess(d, home, home.climate).blocking.length) hostile++;
    }
    expect(hostile).toBeGreaterThan(0);
  });
});

describe('small aquatic colony under AI management (F4.0-01, KI-0029)', () => {
  it('3,000 boron-ammonia aquatic carnivores survive 100 days without unlimited stock', () => {
    for (const seed of ['f30', 'k29-c']) {
      const s = game(BORON, 3000, seed);
      const st = s.state.states[0]!;
      st.controller = 'ai';
      let minFood = Infinity;
      let famine = 0;
      for (let day = 0; day < 100; day++) {
        const ev = run(s, DAY_TICKS);
        famine += ev.filter((e) => e.type === 'shortage' && e.stateId === st.id).length;
        minFood = Math.min(minFood, st.life!.colonies[0]!.food);
      }
      const col = st.life!.colonies[0]!;
      const f = colonyFlows(s.state, st, col);
      expect(popOf(s.state, st.id), seed).toBeGreaterThanOrEqual(3000);
      expect(famine, seed).toBe(0);
      expect(minFood, seed).toBeGreaterThan(0);
      expect(f.foodProd, seed).toBeGreaterThanOrEqual(f.foodUse);
    }
  }, 120_000);
});

// ---------------------------------------------------------------- F4.0-02..07
import { BUILD_COST_V2, LINK_REACH, MINE_RATE, SURVEY_TICKS, buildPreview, demolishPreview, gridHour, gridTopology, planHour, reconcileAll, sectorCapacity, siteEstimate, total } from '../src/sim/economy';
import { START_STOCK } from '../src/sim/worldgen';
import { projectState } from '../src/net/view';
import { colonyOf } from '../src/sim/life';
import type { Body as BodyT, Colony, Material, PoliticalState } from '../src/sim/types';

const homeOf = (s: GameState) => s.bodies.find((b) => b.id === s.homeBodyId)!;
const me = (s: GameState) => s.states[0]!;
const myCol = (s: GameState) => colonyOf(me(s), s.homeBodyId)!;
/** KOMPLEKS-1: the start mine stands beside the depot sector (its slots hold power, stores and works). */
const mineSector = (s: GameState) => homeOf(s).sectors.find((x) => x.owner === me(s).id && (x.buildings.mine ?? 0) > 0)!;
/** KOMPLEKS-1: own sector where one more housing module joins a standing life complex. */
const housingSite = (s: GameState) => homeOf(s).sectors.find((x) => x.owner === me(s).id && buildPreview(s, me(s).id, homeOf(s).id, x.index, 'housing').plan?.op === 'module')!;
const capSector = (s: GameState) => homeOf(s).sectors.find((x) => x.owner === me(s).id && (x.buildings.pylon ?? 0) > 0)!;
const env = (s: GameState, cmd: Envelope['cmd']): Envelope => ({ issuer: me(s).id, cmd });
const sumStock = (s: GameState, m: Material) => s.states.reduce((a, st) => a + (st.stock[m] ?? 0) + (st.life?.colonies.reduce((c, col) => c + (col.stock[m] ?? 0) + col.orders.reduce((o, x) => o + (x.held[m] ?? 0), 0), 0) ?? 0), 0);

describe('local resource ledger (F4.0-02)', () => {
  it('species worlds keep materials in colony stocks; classic worlds keep the F0 global stock', () => {
    const s = game().state;
    for (const st of s.states) {
      expect(st.stock).toEqual({});
      expect(st.life!.colonies[0]!.stock).toEqual(START_STOCK);
    }
    const c = createWorld(testConfig({ seed: 'cl' }));
    expect(c.states[0]!.stock).toEqual({ silicate: 2000, iron: 800, water: 1000, carbon: 200 });
    expect(c.states[0]!.life).toBeNull();
    expect(c.states[0]!.assayed).toBeNull();
  });

  it('v6 -> v7: the global mineral stock moves into colonies with exactly the same totals; no colony = quarantine', () => {
    const text = readFileSync('tests/fixtures/save-v6-f30-species.json', 'utf8');
    const exp = JSON.parse(readFileSync('tests/fixtures/save-v6-f30-species.expected.json', 'utf8')) as { totals: { id: number; stock: Record<string, number> }[] };
    const { state } = loadSave(text);
    for (const t of exp.totals) {
      const st = state.states.find((x) => x.id === t.id)!;
      expect(st.stock, `state ${t.id}`).toEqual({});
      const got: Record<string, number> = {};
      for (const col of st.life!.colonies) for (const [m, v] of Object.entries(col.stock)) got[m] = (got[m] ?? 0) + v;
      expect(got, `state ${t.id}`).toEqual(t.stock);
    }
    // A state without any colony keeps its legacy stock (reported quarantine), nothing is deleted.
    const raw = JSON.parse(text) as { state: { states: { life: { colonies: unknown[] } | null; stock: Record<string, number> }[] } };
    raw.state.states[1]!.life!.colonies = [];
    const q = MIGRATE(raw);
    expect(q.states[1]!.stock).toEqual(raw.state.states[1]!.stock);
  });

  it('stocks never teleport: a colony on another body cannot use the home stock', () => {
    const s = game(sp(), 50000, 'two');
    const moon = s.state.bodies.find((b) => b.kind !== 'star' && b.id !== s.state.homeBodyId && b.surfaceKind === 'rocky')!;
    // TERRAIN-1: a tile of the moon with building ground (sector 0 may be a mountain).
    const sec = moon.sectors.find((q) => freeFoot(moon, q, 1) !== null)!;
    sec.owner = me(s.state).id;
    sec.population = 100;
    run(s, 60);
    const far = colonyOf(me(s.state), moon.id)!;
    expect(far.stock).toEqual({});
    expect(total(myCol(s.state).stock)).toBeGreaterThan(1000);
    const p = buildPreview(s.state, me(s.state).id, moon.id, sec.index, 'storage');
    expect(p.ok).toBe(false);
    expect(p.reason).toMatch(/malzeme yetersiz|yaşam alanı/);
  });

  it('reservation is atomic: an order holds its materials, a second order cannot spend them, cancel returns them', () => {
    const s = game();
    const cap = mineSector(s.state);
    const col = myCol(s.state);
    setStock(s.state, col, { silicate: 100, steel: 30 });
    expect(validateCommand(s.state, env(s.state, { type: 'build', bodyId: s.state.homeBodyId, sector: cap.index, building: 'mine' })).ok).toBe(true);
    s.submit(env(s.state, { type: 'build', bodyId: s.state.homeBodyId, sector: cap.index, building: 'mine' }));
    s.submit(env(s.state, { type: 'build', bodyId: s.state.homeBodyId, sector: cap.index, building: 'mine' }));
    const ev = s.tick();
    expect(ev.filter((e) => e.type === 'commandRejected')).toHaveLength(1);
    expect(col.orders).toHaveLength(1);
    expect(col.stock).toEqual({ silicate: 80 });
    expect(paidOf(col, col.orders[0]!)).toEqual(BUILD_COST_V2.mine);
    s.submit(env(s.state, { type: 'order', bodyId: s.state.homeBodyId, orderId: col.orders[0]!.id, op: 'cancel' }));
    s.tick();
    expect(col.orders).toHaveLength(0);
    expect(col.stock).toEqual({ silicate: 100, steel: 30 });
  });
});

describe('deposits, survey and mining (F4.0-03)', () => {
  it('the catalogue keeps the old ids; new metals appended; rare/strategic and liquids are locked', () => {
    const s = game().state;
    const home = homeOf(s);
    const found = new Set<string>();
    for (const sec of home.sectors) for (const k of [...Object.keys(sec.surface), ...Object.keys(sec.underground)]) found.add(k);
    expect(found.has('copper') || found.has('aluminum')).toBe(true);
    // Starter deposits in reach of the first mine: the basic build/energy chain (KOMPLEKS-2.1: under it and beside it).
    const cap = mineSector(s);
    const near = mineOptions(s, me(s), home, cap.index, 'surface').map((o) => o.res);
    expect(near).toEqual(expect.arrayContaining(['silicate', 'iron', 'carbon', 'copper']));
    expect(validateCommand(s, env(s, { type: 'setTarget', bodyId: home.id, material: 'uranium', amount: 10 })).ok).toBe(false);
    expect(validateCommand(s, env(s, { type: 'setTarget', bodyId: home.id, material: 'copper', amount: 10 })).ok).toBe(true);
  });

  it('a mine extracts over time with workers and power from an analysed deposit; reserves deplete; extract is not instant', () => {
    const s = game(sp(), 50000, 'mine');
    const cap = mineSector(s.state);
    const col = myCol(s.state);
    const before = { ...cap.surface };
    const raw = (m: Record<string, number | undefined>) => Object.keys(before).reduce((a, k) => a + (m[k] ?? 0), 0);
    const stock0 = raw(col.stock);
    expect(validateCommand(s.state, env(s.state, { type: 'extract', bodyId: s.state.homeBodyId, sector: cap.index, resource: 'iron', amount: 10 })).ok).toBe(false);
    run(s, DAY_TICKS);
    const mined = raw(col.stock) - stock0;
    expect(mined).toBeGreaterThan(0);
    // ENDÜSTRİ-1: rich rock gives up to 30 % more than the usual grade (sim/ores gradeYield).
    expect(mined).toBeLessThanOrEqual(1.3 * 24 * MINE_RATE * ((cap.buildings.mine ?? 0) + (cap.undergroundBuildings.mine ?? 0)));
    const dep = Object.keys(before).reduce((a, k) => a + ((before as Record<string, number>)[k]! - ((cap.surface as Record<string, number>)[k] ?? 0)), 0);
    expect(dep).toBe(mined);
  });

  it("depletion 'infinite' keeps reserves; unanalysed sectors are not mined and show only a site estimate", () => {
    const s = game(sp(), 50000, 'mine', { depletion: 'infinite' });
    const cap = capSector(s.state);
    const before = JSON.stringify(cap.surface);
    run(s, DAY_TICKS);
    expect(JSON.stringify(cap.surface)).toBe(before);
    const st = me(s.state);
    st.assayed = {};
    const f = colonyFlows(s.state, st, myCol(s.state));
    const p = planHour(s.state, st, myCol(s.state), f, s.state.tick, false);
    expect(p.mines.every((m) => m.amount === 0 && /analiz/.test(m.reason ?? ''))).toBe(true);
    const view = projectState(s.state, st.id);
    const vs = view.bodies.find((b) => b.id === s.state.homeBodyId)!.sectors[cap.index]!;
    // F5.0-02 (changed requirement): an unanalysed deposit is unknown in the projection (no types, no
    // order of magnitude); the player sees only an anonymous signal through the knowledge contract.
    expect(vs.surface).toBeNull();
    expect(depositKnowledge(s.state, st.id, s.state.bodies.find((b) => b.id === s.state.homeBodyId)!, cap).level).toBe('detected');
    expect(siteEstimate(3456)).toBe(1000);
  });

  it('a scout survey takes real time and analyses the sector; other units cannot', () => {
    const s = game(sp(), 50000, 'svy');
    const st = me(s.state);
    const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout')!;
    const ground = s.state.units.find((u) => u.owner === st.id && u.kind === 'ground')!;
    const home = homeOf(s.state);
    const sec = Math.floor(scout.angle * home.sectors.length);
    st.assayed = {};
    expect(validateCommand(s.state, env(s.state, { type: 'survey', unitId: ground.id })).ok).toBe(false);
    s.submit(env(s.state, { type: 'survey', unitId: scout.id }));
    run(s, SURVEY_TICKS - 60);
    expect(st.assayed[String(home.id)] ?? []).not.toContain(sec);
    run(s, 120);
    expect(st.assayed[String(home.id)]).toContain(sec);
    expect(scout.surveyEnd).toBe(-1);
  });
});

describe('recipes (F4.0-04)', () => {
  const withRefinery = () => {
    const s = game(sp(), 50000, 'ref');
    const cap = capSector(s.state);
    cap.buildings.refinery = 1;
    cap.buildings.geothermal = 3;
    const col = myCol(s.state);
    reconcileAll(s.state);
    stockAtPlants(s.state, col, { iron: 1000, carbon: 400, nickel: 300, copper: 600 });
    col.targets = { silicate: 0, iron: 0, carbon: 0, copper: 0, nickel: 0, aluminum: 0, titanium: 0 };
    return { s, col, cap };
  };

  it('a powered, staffed refinery makes steel and wire from real inputs (mass is not created)', () => {
    const { s, col } = withRefinery();
    const m0 = total(col.stock);
    run(s, 6 * 60);
    expect(col.stock.steel ?? 0).toBeGreaterThan(0);
    expect(col.stock.wire ?? 0).toBeGreaterThan(0);
    expect(total(col.stock)).toBeLessThan(m0);
  });

  it('inputs stay above the floor; substitution uses nickel when carbon runs low; the stop reason is stated', () => {
    const { s, col } = withRefinery();
    stockAtPlants(s.state, col, { iron: 1000, carbon: 160, nickel: 400 });
    col.targets = { ...col.targets, wire: 0 };
    run(s, 6 * 60);
    expect(col.stock.carbon).toBeGreaterThanOrEqual(150);
    expect(col.stock.nickel ?? 0).toBeLessThan(400);
    setStock(s.state, col, { iron: 100 });
    const st = me(s.state);
    const p = planHour(s.state, st, col, colonyFlows(s.state, st, col), s.state.tick, false);
    expect(p.facilities.find((x) => x.facility === 'refinery')!.reason).toMatch(/girdi yok/);
  });
});

describe('power grid (F4.0-05)', () => {
  const grid = (n: number, nodes: number[], consumers: number[]) => {
    const body = { id: 99, sectors: Array.from({ length: n }, (_, i) => ({ index: i, owner: 1, buildings: nodes.includes(i) ? { pylon: 1 } : consumers.includes(i) ? { mine: 1 } : {}, undergroundBuildings: {} })) } as unknown as BodyT;
    return gridTopology(body, 1, { orders: [] } as unknown as Colony);
  };

  it('nodes link within LINK_REACH across the 0/360 seam; distant nodes form separate grids; far consumers are unconnected', () => {
    const a = grid(64, [63, 1], [0]);
    expect(a.comps).toHaveLength(1);
    expect(a.sectorComp.get(0)).toBe(0);
    const b = grid(64, [10, 10 + LINK_REACH + 1], [30]);
    expect(b.comps).toHaveLength(2);
    expect(b.unconnected).toEqual([30]);
  });

  it('shortage is shed by priority (fair inside a group); the order can be changed; batteries charge and discharge', () => {
    const s = game(sp(), 50000, 'pw');
    const cap = capSector(s.state);
    const st = me(s.state);
    const col = myCol(s.state);
    const body = homeOf(s.state);
    for (const x of body.sectors) if (x.owner === st.id) delete x.buildings.mine;
    Object.assign(cap.buildings, { solar: 0, geothermal: 1, mine: 1, refinery: 4 });
    delete cap.buildings.solar;
    const g = gridHour(s.state, body, st, col, s.state.tick, false);
    const c = g.components[g.sectorComp.get(cap.index)!]!;
    expect(c.demandKw).toBeGreaterThan(c.genKw);
    expect(c.satisfaction.mine).toBe(1000);
    expect(c.satisfaction.refinery).toBeLessThan(1000);
    col.powerOrder = ['refinery', 'mine', 'workshop', 'launchpad'];
    const g2 = gridHour(s.state, body, st, col, s.state.tick, false);
    expect(g2.components[0]!.satisfaction.refinery).toBeGreaterThan(c.satisfaction.refinery);
    // Batteries: surplus charges, a deficit discharges.
    Object.assign(cap.buildings, { geothermal: 4, mine: 0, refinery: 0, battery: 2 });
    gridHour(s.state, body, st, col, s.state.tick, true);
    const charged = col.charge[String(cap.index)] ?? 0;
    expect(charged).toBeGreaterThan(0);
    Object.assign(cap.buildings, { geothermal: 0, mine: 3 });
    const g3 = gridHour(s.state, body, st, col, s.state.tick, true);
    expect(g3.components[0]!.satisfaction.mine).toBeGreaterThan(0);
    expect(col.charge[String(cap.index)] ?? 0).toBeLessThan(charged);
  });

  it('basic life needs no grid power: food and liquid are the same with every generator removed', () => {
    const a = game(sp(), 50000, 'nogrid');
    const b = game(sp(), 50000, 'nogrid');
    for (const sec of homeOf(b.state).sectors) for (const k of ['solar', 'geothermal', 'pylon'] as const) delete sec.buildings[k];
    run(a, DAY_TICKS);
    run(b, DAY_TICKS);
    expect(myCol(b.state).food).toBe(myCol(a.state).food);
    expect(myCol(b.state).liquid).toBe(myCol(a.state).liquid);
  });
});

describe('construction queue, capacity and damage (F4.0-06)', () => {
  it('a build is a work order: preview, reservation, labour over time, completion once; capacity follows body size', () => {
    const s = game();
    const cap = capSector(s.state);
    const col = myCol(s.state);
    const p = buildPreview(s.state, me(s.state).id, s.state.homeBodyId, cap.index, 'storage');
    expect(p.ok).toBe(true);
    expect(p.work).toBeGreaterThan(0);
    // With no construction crew yet the preview still estimates the time (idle workers, ORDER_CREW).
    expect(p.hours).not.toBeNull();
    expect(p.hours!).toBeGreaterThanOrEqual(Math.ceil(p.work / 200));
    const before = cap.buildings.storage ?? 0;
    s.submit(env(s.state, { type: 'build', bodyId: s.state.homeBodyId, sector: cap.index, building: 'storage' }));
    const ev = run(s, 3 * DAY_TICKS);
    expect(ev.filter((e) => e.type === 'orderDone' && e.stateId === me(s.state).id)).toHaveLength(1);
    expect(cap.buildings.storage).toBe(before + 1);
    expect(col.orders).toHaveLength(0);
    // Capacity: a larger body holds more per sector; a full sector refuses.
    const home = homeOf(s.state);
    const big = { ...home, radiusKm: home.radiusKm * 4 };
    expect(sectorCapacity(big, cap)).toBeGreaterThanOrEqual(sectorCapacity(home, cap));
    cap.buildings.housing = sectorCapacity(home, cap) + 5;
    expect(buildPreview(s.state, me(s.state).id, home.id, cap.index, 'farm').reason).toMatch(/sektör dolu/);
  });

  it('meteor damage destroys progress; redoing it needs new materials; totals stay consistent', () => {
    const s = game();
    // KOMPLEKS-1: a sector whose life complex has a free module place.
    const cap = housingSite(s.state);
    const col = myCol(s.state);
    for (const sec of homeOf(s.state).sectors) if (sec.owner === me(s.state).id) delete sec.buildings.mine;
    const mineOnly = (m: Material) => (col.stock[m] ?? 0) + col.orders.reduce((a, x) => a + (x.held[m] ?? 0), 0);
    s.submit(env(s.state, { type: 'build', bodyId: s.state.homeBodyId, sector: cap.index, building: 'housing' }));
    run(s, 600);
    const o = col.orders[0]!;
    expect(o.done).toBeGreaterThan(0);
    const silicate0 = mineOnly('silicate');
    damageOrders(s.state, homeOf(s.state), cap.index, 500);
    expect(o.done).toBeLessThan(o.work);
    run(s, 10 * DAY_TICKS); // a housing module is three homes of work
    expect(col.orders.some((x) => x.id === o.id)).toBe(false);
    // Lost progress cost extra silicate from the colony stock (beyond what the order held).
    expect(mineOnly('silicate')).toBeLessThan(silicate0);
    expect(sumStock(s.state, 'silicate')).toBeGreaterThan(0);
  });
});
import { damageOrders } from '../src/sim/economy';

describe('zones, automation and bulk demolition (F4.0-07)', () => {
  it('zones: unique names, no overlap (0/360 wrap), full automation builds with real materials within budget', () => {
    const s = game(sp(), 50000, 'zone');
    const home = homeOf(s.state);
    const n = home.sectors.length;
    const mine = home.sectors.filter((x) => x.owner === me(s.state).id).map((x) => x.index);
    const storages = mine.reduce((a, i) => a + (home.sectors[i]!.buildings.storage ?? 0), 0);
    s.submit(env(s.state, { type: 'zone', bodyId: home.id, op: 'add', from: mine[0]!, to: mine[mine.length - 1]!, kind: 'mixed', auto: 'full', budget: 400, plan: { storage: storages + 1 } }));
    s.tick();
    const col = myCol(s.state);
    expect(col.zones).toHaveLength(1);
    expect(col.zones[0]!.name.length).toBeGreaterThan(1);
    expect(validateCommand(s.state, env(s.state, { type: 'zone', bodyId: home.id, op: 'add', from: mine[0]!, to: mine[0]!, kind: 'farm' })).ok).toBe(false);
    // A wrapping range (359..0) is one range: it overlaps the zone if it touches it, else it needs owned land.
    expect(validateCommand(s.state, env(s.state, { type: 'zone', bodyId: home.id, op: 'add', from: n - 1, to: 0, kind: 'farm' })).ok).toBe(false);
    setStock(s.state, col, { ...col.stock, silicate: 5000, steel: 500, wire: 200 });
    run(s, 2 * DAY_TICKS);
    const z = col.zones[0]!;
    expect(z.spent).toBeLessThanOrEqual(z.budget);
    // The plan's extra storage was ordered by the automation (a mixed zone may add more when the depot fills).
    expect(mine.reduce((a, i) => a + (home.sectors[i]!.buildings.storage ?? 0), 0) + col.orders.filter((o) => o.zone === z.id).length).toBeGreaterThanOrEqual(storages + 1);
  });

  it('bulk demolition: preview, critical buildings need confirmation, scrap is half the cost', () => {
    const s = game();
    const home = homeOf(s.state);
    const cap = capSector(s.state);
    const st = me(s.state);
    const p = demolishPreview(s.state, st.id, home.id, cap.index, cap.index, 'surface', 'farm', 100);
    const hasFarms = (cap.buildings.farm ?? 0) > 0;
    if (hasFarms) expect(p.critical.length).toBeGreaterThan(0);
    const cmd = { type: 'demolish', bodyId: home.id, from: cap.index, to: cap.index, layer: 'surface', building: 'workshop', count: 1, confirm: false } as const;
    expect(validateCommand(s.state, env(s.state, cmd)).ok).toBe(true);
    const col = myCol(s.state);
    col.targets = { components: 0 };
    const steel0 = col.stock.steel ?? 0;
    s.submit(env(s.state, cmd));
    run(s, 2 * DAY_TICKS);
    expect(cap.buildings.workshop ?? 0).toBe(0);
    expect((col.stock.steel ?? 0) - steel0).toBe(Math.floor((BUILD_COST_V2.workshop.steel! * 500) / 1000));
    const all = { type: 'demolish', bodyId: home.id, from: cap.index, to: cap.index, layer: 'surface', building: null, count: 1000, confirm: false } as const;
    expect(validateCommand(s.state, env(s.state, all)).ok).toBe(false);
    expect(validateCommand(s.state, env(s.state, { ...all, confirm: true })).ok).toBe(true);
  });
});

describe('save, projection and AI economy (F4.0-09/10)', () => {
  it('save/load mid-order and mid-production continues exactly; foreign economy is hidden', () => {
    const a = game(sp(), 50000, 'mid');
    const cap = capSector(a.state);
    a.submit(env(a.state, { type: 'build', bodyId: a.state.homeBodyId, sector: cap.index, building: 'refinery' }));
    run(a, 700);
    expect(myCol(a.state).orders.length).toBeGreaterThan(0);
    const b = new Session(loadSave(createSave(a.state, a.log)).state);
    run(a, 900);
    run(b, 900);
    expect(canonicalHash(b.state)).toBe(canonicalHash(a.state));
    const view = projectState(a.state, a.state.states[1]!.id);
    const other = view.states.find((x) => x.id === me(a.state).id)!;
    expect([other.stock, other.life, other.assayed]).toEqual([null, null, null]);
  });

  it('AI states build through work orders with the same validation, never more waiting than their crews can staff', () => {
    const s = game(sp(), 50000, 'aie');
    let over = 0;
    for (let d = 0; d < 6; d++) {
      run(s, DAY_TICKS);
      for (const st of s.state.states.slice(1) as PoliticalState[]) for (const col of st.life!.colonies) {
        // The rule of the AI itself (sim/ai): two, or one less than the colony can staff at once; all it can staff while food or liquid is short.
        const f = colonyFlows(s.state, st, col);
        over = Math.max(over, col.orders.filter((o) => o.after === undefined).length - Math.max(2, f.foodProd < f.foodUse || f.liquidProd < f.liquidUse ? f.orderCap : f.orderCap - 1));
      }
    }
    // LOJİSTİK-1: modules that wait for their hull are part of its order, as in the rule itself (two hulls with one each are two orders).
    expect(over).toBeLessThanOrEqual(0);
    // Something was built or queued by AI states (economy is active).
    const built = s.state.states.slice(1).some((st) => st.life!.colonies.some((c) => c.orders.length > 0) || Object.keys(st.life!.colonies[0]!.targets).length > 0);
    expect(built).toBe(true);
  });

  it('host validation rejects unknown ids, overflow, foreign bodies/sectors/units and invalid layers', () => {
    const s = game();
    const st = s.state;
    const home = homeOf(st);
    const mineSec = capSector(st);
    const foreign = home.sectors.find((x) => x.owner !== null && x.owner !== me(st).id) ?? home.sectors.find((x) => x.owner === null)!;
    const bad: Envelope['cmd'][] = [
      { type: 'order', bodyId: home.id, orderId: 999999, op: 'cancel' },
      { type: 'setTarget', bodyId: home.id, material: 'iron', amount: 1e15 },
      { type: 'setTarget', bodyId: home.id, material: 'iron', amount: -5 },
      { type: 'setTarget', bodyId: home.id, material: 'platinum', amount: 10 },
      { type: 'build', bodyId: home.id, sector: foreign.index, building: 'farm' },
      { type: 'build', bodyId: 987654, sector: 0, building: 'farm' },
      { type: 'build', bodyId: home.id, sector: mineSec.index, building: 'farm', layer: 'orbit' as 'surface' },
      { type: 'build', bodyId: home.id, sector: home.sectors.length + 3, building: 'farm' },
      { type: 'demolish', bodyId: home.id, from: foreign.index, to: foreign.index, layer: 'surface', building: null, count: 1, confirm: true },
      { type: 'zone', bodyId: home.id, op: 'add', from: foreign.index, to: foreign.index, kind: 'mixed' },
      { type: 'zone', bodyId: home.id, op: 'set', zoneId: 424242, auto: 'full' },
      { type: 'setPowerOrder', bodyId: home.id, order: ['mine', 'mine', 'refinery', 'workshop'] },
      { type: 'survey', unitId: 777777 },
      { type: 'extract', bodyId: home.id, sector: mineSec.index, resource: 'iron', amount: 10 },
    ];
    for (const cmd of bad) expect(validateCommand(st, env(st, cmd)).ok, JSON.stringify(cmd)).toBe(false);
    // Another state's unit cannot be surveyed by the player.
    const theirs = st.units.find((u) => u.owner !== me(st).id && u.kind === 'scout');
    if (theirs) expect(validateCommand(st, env(st, { type: 'survey', unitId: theirs.id })).ok).toBe(false);
  });

  it('material accounting: orders move materials between stock and held, nothing appears or vanishes', () => {
    const s = game();
    const col = myCol(s.state);
    for (const sec of homeOf(s.state).sectors) if (sec.owner === me(s.state).id) for (const b of ['mine', 'refinery', 'workshop'] as const) delete sec.buildings[b];
    const all = () => total(onHand(col)) + col.orders.reduce((a, o) => a + total(paidOf(col, o)), 0);
    const t0 = all();
    s.submit(env(s.state, { type: 'build', bodyId: s.state.homeBodyId, sector: housingSite(s.state).index, building: 'housing' }));
    s.submit(env(s.state, { type: 'build', bodyId: s.state.homeBodyId, sector: capSector(s.state).index, building: 'storage' }));
    s.tick();
    expect(all()).toBe(t0);
    expect(col.orders.map((o) => o.building)).toEqual(['housing', 'storage']);
    s.submit(env(s.state, { type: 'order', bodyId: s.state.homeBodyId, orderId: col.orders[1]!.id, op: 'cancel' }));
    run(s, 8 * DAY_TICKS);
    // Only the finished housing module (3 homes) consumed materials: exactly its cost.
    expect(t0 - all()).toBe(3 * total(BUILD_COST_V2.housing));
  });
});
