/** ASTEROİT-1 B: what goes to a stone and comes home from it: designs, hold, propellant, landing at home. */
import { describe, expect, it } from 'vitest';
import { gripIssue } from '../src/sim/approach';
import { loadFor } from '../src/sim/missionOrders';
import { abilityOf, forStones, lacksFor, offers } from '../src/sim/missionFit';
import { kitOf, sizesOf, spaceStats, spaceTemplates } from '../src/sim/spaceDesign';
import { stepFlight, type FlightEnvironment, type Spaceflight } from '../src/sim/spaceflight';
import { PART } from '../src/sim/vehicles';
import { stoneYard } from './stoneYard';

const y = { mechanical: stoneYard({ style: 'mechanical' }), biological: stoneYard({ style: 'biological' }) };
const of = (style: 'mechanical' | 'biological', id: string, size?: number) =>
  spaceTemplates(y[style].s.state, y[style].st, y[style].body, style, size === undefined ? {} : { [id]: size }).find((t) => t.id === id)!;

describe('AST-02 craft for small bodies', () => {
  it('two peoples, two builds: every part asked for is really on the craft, at every size', () => {
    for (const style of ['mechanical', 'biological'] as const) {
      const letter = style === 'mechanical' ? 's_' : 'o_';
      for (let k = 0; k < sizesOf('sp_miner', style); k++) {
        const t = of(style, 'sp_miner', k);
        const parts = [...Object.values(t.parts), ...(t.pieces ?? []).map((p) => p.part)];
        expect(parts.every((p) => p!.startsWith(letter)), `${style} ${k}: ${parts.join()}`).toBe(true);
        const q = spaceStats({ ...t, style });
        const kit = kitOf({ ...t, style });
        // Nothing fell off for want of a mount: hold, anchor, drill, scanner, legs, parachutes, shield and a take-off stage.
        // ASTEROİT-1.1: the two grown sizes with one large tank carry one veil; that it is enough for their load is tested in asteroit11.
        expect(q.cargoKg, `${style} ${k}`).toBeGreaterThanOrEqual(4000);
        expect(kit).toMatchObject({ anchorN: expect.any(Number), drill: { kgH: expect.any(Number) }, scanW: expect.any(Number), shield: true });
        expect(kit.legsKg).toBeGreaterThan(0);
        expect(kit.chuteM2).toBe((style === 'biological' && (k === 3 || k === 5) ? 1 : 2) * PART.get(style === 'mechanical' ? 's_chute' : 'o_veil')!.sp!.chuteM2!);
        expect(parts.some((p) => PART.get(p!)!.sp?.boost)).toBe(true);
        // None asks for the alloy that a mission may be flown to win.
        expect(Object.keys(q.cost)).not.toContain('highAlloy');
        expect(Object.keys(q.cost)).not.toContain('titanium');
      }
      const s = of(style, 'sp_scan');
      expect(spaceStats({ ...s, style }).cargoKg).toBe(0);
      expect(kitOf({ ...s, style })).toMatchObject({ anchorN: expect.any(Number), scanW: expect.any(Number) });
      expect(kitOf({ ...s, style }).drill).toBeUndefined();
    }
    const cost = (style: 'mechanical' | 'biological') => spaceStats({ ...of(style, 'sp_miner'), style }).cost;
    expect(cost('mechanical').biomass ?? 0).toBe(0);
    expect(cost('biological').biomass).toBeGreaterThan(cost('biological').steel ?? 0);
  });

  it('far from the light it carries batteries in place of a wing, enough to read a tile and dig', () => {
    const w = y.mechanical;
    const state = structuredClone(w.s.state);
    const st = state.states[0]!;
    const body = state.bodies.find((b) => b.id === w.body.id)!;
    // Fixture: the world and what turns round it stands thirty times as far out.
    let top = body;
    for (let up = top; up; up = state.bodies.find((b) => b.id === up.orbit?.parentId)!) if (up.kind !== 'star') top = up;
    top.orbit!.radiusKm *= 30;
    for (const style of ['mechanical', 'biological'] as const) {
      const bright = spaceStats({ ...of(style, 'sp_miner', 1), style });
      const t = spaceTemplates(state, st, body, style, { sp_miner: 1 }).find((x) => x.id === 'sp_miner')!;
      const q = spaceStats({ ...t, style });
      expect(bright.sunW).toBeGreaterThan(0);
      expect(q.sunW).toBe(0);
      const kit = kitOf({ ...t, style });
      expect(q.capWh * 0.65).toBeGreaterThan(6 * kit.scanW! + 4 * kit.drill!.useW);
    }
  });

  it('offers flown to a stone say what comes home; craft for stones are offered for nothing else', () => {
    const w = y.mechanical;
    const list = offers(w.s.state, w.st, w.body, 'mechanical', w.stone);
    const m = list.find((x) => x.t.id === 'sp_miner')!;
    expect(m.ability.loadT).toBeGreaterThanOrEqual(3);
    expect(lacksFor(m.ability, 'return', true)).toBeNull();
    // An orbit probe gets there and stays: no load and no word of one.
    expect(list.find((x) => x.t.id === 'sp_orbit')!.ability.loadT).toBeUndefined();
    const moon = w.s.state.bodies.find((b) => b.kind === 'moon' && b.orbit?.parentId === w.body.id);
    if (moon) expect(offers(w.s.state, w.st, w.body, 'mechanical', moon).some((x) => forStones(x.t.id))).toBe(false);
    // More than the hold takes is refused before anything is flown.
    expect(abilityOf(w.s.state, w.st, w.body, { ...m.t, style: 'mechanical' }, w.stone, { cargoKg: 1e6 }).home).toMatchObject({ ok: false, why: expect.stringMatching(/yük bölmesi/) });
  });

  it('what a hold may take shrinks with the way home and is never more than it holds', () => {
    const kit = kitOf({ ...of('mechanical', 'sp_miner', 1), style: 'mechanical' });
    const s = { dryKg: 8000, fuelKg: 4000, kit, position: { x: 1, y: 0 }, velocity: { x: 0, y: 0 } } as Spaceflight;
    let last = Infinity;
    for (const need of [0.1, 0.5, 1, 1.5, 2, 3]) {
      const t = loadFor(s, need, 6);
      expect(t).toBeLessThanOrEqual(Math.min(6, last));
      expect(Number.isInteger(t) && t >= 0).toBe(true);
      last = t;
    }
    expect(loadFor(s, 0.1, 6)).toBe(6);
    expect(loadFor(s, 3, 6)).toBe(0);
    expect(loadFor({ ...s, fuelKg: 0 }, 0.1, 6)).toBe(0);
  });

  it('legs, a wrong anchor or a heavy craft on a steep wall: each its own answer', () => {
    const { stone } = y.mechanical;
    const miner = kitOf({ ...of('mechanical', 'sp_miner', 1), style: 'mechanical' });
    const { anchorN: _a, ...bare } = miner;
    expect(gripIssue(miner, 12_000, stone, 0.1)).toBeNull();
    expect(gripIssue(bare, 12_000, stone, 0.1)).not.toBeNull();
    expect(gripIssue(miner, 12_000, stone, 5)).not.toBeNull();
    expect(gripIssue(undefined, 12_000, stone, 0.1)).not.toBeNull();
  });

  it('without a shield or a parachute there is an orbit to come back to, not a store', () => {
    const w = y.mechanical;
    const t = of('mechanical', 'sp_miner', 1);
    const whole = abilityOf(w.s.state, w.st, w.body, { ...t, style: 'mechanical' }, w.stone);
    const { protect: _p, ...parts } = t.parts;
    const bare = abilityOf(w.s.state, w.st, w.body, { ...t, parts, style: 'mechanical' }, w.stone);
    expect(whole.loadT).toBeGreaterThan(0);
    expect(bare.loadT).toBe(0);
  });
});

describe('the way down through the air', () => {
  it('on a parachute the step follows the speed against the air, not the turning of the planet with it', () => {
    // Hanging still in air that turns: 460 m/s round the planet, 8 m/s down.
    const R = 6371;
    const env = (w: number): FlightEnvironment => ({ gm: 398_600, surfaceKm: R, atmosphereTopKm: R + 100, drag: { areaM2: 900, angularSpeed: w, densityAt: (h: number) => { calls++; return 1.2 * Math.exp(-h / 8); } } });
    let calls = 0;
    const w = 7.27e-5;
    const s: Spaceflight = { position: { x: R + 5, y: 0 }, velocity: { x: -0.008, y: w * (R + 5) }, dryKg: 9000, fuelKg: 0 };
    const still: Spaceflight = { ...s, velocity: { x: -0.008, y: 0 } };
    const a = stepFlight(s, env(w), 60)!;
    const turning = calls;
    calls = 0;
    const b = stepFlight(still, env(0), 60)!;
    expect(turning).toBeLessThan(1.5 * calls);
    // The same fall, seen from the ground and from outside.
    const down = (x: Spaceflight) => R + 5 - Math.hypot(x.position.x, x.position.y);
    expect(down(a)).toBeCloseTo(down(b), 2);
  });
});
