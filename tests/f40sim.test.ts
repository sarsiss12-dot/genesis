// F4.0 (sim side). F4.0-01: life clock at real hour/day boundaries, controller
// authority (KI-0026), compatible random homeworld (KI-0030), small aquatic
// colony under AI management (KI-0029), real v6 save fixtures.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { Session } from '../src/sim/session';
import { createWorld, RANDOM_MIN_HABITABILITY } from '../src/sim/worldgen';
import { assess } from '../src/sim/environment';
import { colonyFlows, DAY_TICKS, LIFE_PERIOD_TICKS } from '../src/sim/life';
import { aiCommands, AI_OFFSET_TICKS, AI_PERIOD_TICKS, isAiState } from '../src/sim/ai';
import { validateCommand, type Envelope } from '../src/sim/commands';
import { createSave, loadSave } from '../src/persist/save';
import { canonicalHash } from '../src/sim/canonical';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import type { GameState } from '../src/sim/types';
import type { TickEvent } from '../src/sim/events';
import { stripNewerFields, testConfig } from './helpers';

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
