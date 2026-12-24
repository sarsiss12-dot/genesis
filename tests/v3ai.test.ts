import { describe, expect, it } from 'vitest';
import { aiDesignStats, candidates, improve, lifeCost, merit, workReach, type AiAsk } from '../src/sim/aiDesign';
import { putPart } from '../src/sim/pieces';
import { figuresAt, REDESIGN } from '../src/sim/design';
import { designIssues, template } from '../src/sim/vehicles';
import { pieceTroubles } from '../src/sim/pieces';
import { VehicleSprites, layersOf } from '../src/app/vehicleSprites';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { world } from './v3flight.test';
import type { Colony, GameState } from '../src/sim/types';
import { setOne, setStock } from './stock';

const STYLES = ['mechanical', 'biological'] as const;
const rich = (state: GameState, col: Colony) => setStock(state, col, { ...col.stock, ...{ steel: 400, components: 300, wire: 200, silicate: 400, carbon: 200, biomass: 400, alloy: 80, cell: 40, semiconductor: 40 } });

describe('AT3-C the AI at the drawing board', () => {
  it('draws only what the player could: a short list, every one valid by the host rules', () => {
    for (const style of STYLES)
      for (const cls of ['land', 'air'] as const) {
        const x = world(style, 't1-a-b');
        const d: AiAsk = { cls, role: 'scout', parts: template(cls, 'scout', style) };
        const list = candidates(x.s.state, x.st, x.body, d);
        expect(list.length).toBeGreaterThan(3);
        expect(list.length).toBeLessThanOrEqual(12);
        for (const c of list) {
          expect(designIssues(x.s.state, x.st, cls, style, c.parts, c.mats, undefined, c.pieces)).toEqual([]);
          expect(pieceTroubles({ parts: c.parts, pieces: c.pieces }, (q) => q)).toEqual([]);
        }
        // No free lunch: every further piece is on the bill.
        const base = figuresAt({ parts: d.parts, style }, x.body);
        const sum = (s: typeof base) => Object.values(s.cost).reduce((a, b) => a + b, 0);
        for (const c of list) if (c.pieces) expect(sum(figuresAt({ ...c, style }, x.body))).toBeGreaterThan(sum(base));
      }
  });

  it('keeps the plain design where it does the work as cheaply, and draws its own where the work is far', () => {
    const x = world('mechanical', 't1-a-b');
    const col = x.st.life!.colonies[0]!;
    rich(x.s.state, col);
    const land: AiAsk = { cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical') };
    // Near work, and even far work: a further tank on a land scout wins less than the margin. The template holds its own.
    expect(improve(x.s.state, x.st, col, x.body, land, 1500)).toBeNull();
    expect(improve(x.s.state, x.st, col, x.body, land, 10_000)).toBeNull();
    const y = world('biological', 't1-a-b');
    const home = y.st.life!.colonies[0]!;
    rich(y.s.state, home);
    const fly: AiAsk = { cls: 'air', role: 'scout', parts: template('air', 'scout', 'biological') };
    const far = improve(y.s.state, y.st, home, y.body, fly, 9000)!;
    expect(far.pieces!.some((p) => p.part === 'b_fat')).toBe(true);
    const near = improve(y.s.state, y.st, home, y.body, fly, 1000)!;
    expect(near.pieces!.some((p) => p.part === 'b_fat')).toBe(false);
    const score = (d: AiAsk) => merit(d, y.body, home, 'biological', 10_000);
    expect(score({ ...fly, ...far })).toBeGreaterThan((score(fly) * REDESIGN.gain) / 1000);
    // Nothing left to explore: nothing to draw.
    expect(improve(y.s.state, y.st, home, y.body, fly, 0)).toBeNull();
  });

  it('must reach: what does not cover the way is no answer, what already covers it stays', () => {
    const x = world('mechanical', 't1-a-b');
    const col = x.st.life!.colonies[0]!;
    rich(x.s.state, col);
    const d: AiAsk = { cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical') };
    const r = improve(x.s.state, x.st, col, x.body, d, 6000, true)!;
    expect(figuresAt({ ...r, style: 'mechanical' }, x.body).rangeKm).toBeGreaterThanOrEqual(6000);
    expect(improve(x.s.state, x.st, col, x.body, { ...d, ...r }, 6000, true)).toBeNull();
    expect(improve(x.s.state, x.st, col, x.body, d, 1_000_000, true)).toBeNull();
  });

  it('an empty store orders nothing, and what is scarce at home weighs heavier', () => {
    const x = world('mechanical', 't1-a-b');
    const col = x.st.life!.colonies[0]!;
    const d: AiAsk = { cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical') };
    setStock(x.s.state, col, { ...col.stock, steel: 0, components: 0, wire: 0 });
    expect(improve(x.s.state, x.st, col, x.body, d, 9000)).toBeNull();
    const s = figuresAt({ parts: d.parts, style: 'mechanical' }, x.body);
    expect(lifeCost(s, d, { stock: {} }, 290)).toBeGreaterThan(lifeCost(s, d, { stock: { steel: 500, components: 500, wire: 500 } }, 290));
  });

  it('is asked often and thinks rarely; the answer is the same from the memory and afresh', () => {
    const x = world('mechanical', 't1-a-b');
    const col = x.st.life!.colonies[0]!;
    rich(x.s.state, col);
    const d: AiAsk = { cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical') };
    const need = 7600;
    const first = JSON.stringify(improve(x.s.state, x.st, col, x.body, d, need));
    const was = aiDesignStats.worked;
    for (let k = 0; k < 50; k++) {
      // Small changes of the stock and of the way are no new question.
      setOne(x.s.state, col, 'steel', 400 - k);
      expect(JSON.stringify(improve(x.s.state, x.st, col, x.body, d, need + k))).toBe(first);
    }
    expect(aiDesignStats.worked).toBe(was);
    // A technology is.
    x.st.research!.done = x.st.research!.done.filter((t) => t !== 'C_OPTICS');
    improve(x.s.state, x.st, col, x.body, d, need);
    expect(aiDesignStats.worked).toBe(was + 1);
  });

  it('reads the way from the ground that is left', () => {
    const x = world('mechanical', 't1-a-b');
    const all = x.body.sectors.map((_, i) => i);
    x.st.known = { ...x.st.known, [String(x.body.id)]: all };
    x.st.assayed = undefined as never;
    expect(workReach(x.st, x.body, 'air')).toBe(0);
    x.st.known[String(x.body.id)] = all.filter((i) => i !== 32);
    const far = workReach(x.st, x.body, 'air');
    x.st.known[String(x.body.id)] = all.filter((i) => i !== 3);
    expect(workReach(x.st, x.body, 'air')).toBeLessThan(far);
  });

  it('a part without a free place is not put on', () => {
    const parts = template('land', 'scout', 'mechanical');
    let pieces = undefined as ReturnType<typeof putPart> | undefined;
    for (let k = 0; k < 3; k++) pieces = putPart({ parts, style: 'mechanical', ...(pieces ? { pieces } : {}) }, 'm_tank_s');
    expect(pieces).toHaveLength(3);
    expect(putPart({ parts, style: 'mechanical', pieces: pieces! }, 'm_tank_s')).toBeNull();
    expect(putPart({ parts, style: 'mechanical' }, 'm_wheels')).toBeNull();
  });
});

describe('AT3-C light motion', () => {
  it('only what moves is a layer of its own, and nothing moves while it stands', () => {
    const of = (cls: 'land' | 'sea' | 'sub' | 'air', style: (typeof STYLES)[number]) => ({ cls, style, parts: template(cls, 'scout', style), seed: 5 });
    for (const style of STYLES)
      for (const cls of ['land', 'sea', 'sub', 'air'] as const) {
        expect(layersOf(of(cls, style), 'still')).toEqual({ gear: false, top: false });
        const m = layersOf(of(cls, style), 'moving');
        expect(m.gear || m.top).toBe(true);
        expect(layersOf(of(cls, style), 'work')).toEqual({ gear: false, top: true });
      }
    expect(layersOf(of('land', 'mechanical'), 'moving')).toEqual({ gear: true, top: false });
  });

  it('the step follows the speed over the ground', () => {
    const sp = new VehicleSprites(() => ({}) as never);
    const turns = (pace: number) => {
      let [n, last] = [0, sp.frame(0, 0, 'moving', pace)];
      for (let t = 0; t < 4000; t += 10) {
        const f = sp.frame(t, 0, 'moving', pace);
        if (f !== last) n++;
        last = f;
      }
      return n;
    };
    expect(turns(2)).toBeGreaterThan(turns(1) * 1.8);
    expect(turns(1)).toBeGreaterThan(turns(0.5) * 1.8);
    expect(new Set(Array.from({ length: 50 }, (_, k) => sp.frame(k * 100, 0, 'still')))).toEqual(new Set([0]));
  });
});

describe('AT3-C a scout finishes the ground it stands on', () => {
  it('does not turn back for fuel and come to the same tile again for good (natural run, 3k aquatic, organic)', () => {
    const species = { ...structuredClone(DEFAULT_SPECIES), name: 'Metan', biochem: 'silicon' as const, solvent: 'methane' as const, habitat: 'aquatic' as const, diet: 'herbivore' as const, anatomy: { ...DEFAULT_SPECIES.anatomy, legs: 0, fins: 4, tail: 'fluke' as const } };
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'f40-s', species, demoAssets: false, homeworld: 'fitted', startPopulation: 3000, vehicleStyle: 'biological' });
    const st = s.state.states[0]!;
    s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    // Trips back to a dock since the last tile was mapped or analysed by the state.
    let done = 0;
    let since = 0;
    let worst = 0;
    const body = String(st.life!.colonies[0]!.bodyId);
    const trips = () => s.state.units.reduce((a, u) => a + (u.kind === 'vehicle' && u.owner === st.id ? (u.vehicle!.log?.trips ?? 0) : 0), 0);
    for (let h = 0; h < 30 * 24; h++) {
      s.run(60);
      const now = (st.known?.[body]?.length ?? 0) + (st.assayed?.[body]?.length ?? 0);
      if (now > done) since = trips();
      done = Math.max(done, now);
      worst = Math.max(worst, trips() - since);
    }
    expect(st.assayed![body]!.length).toBeGreaterThanOrEqual(45);
    // Measured: 5 of the whole fleet, and 49 before the rule.
    expect(worst).toBeLessThanOrEqual(10);
  });
});
