/** UZAY-ARAÇ-1 E: a real save of YÖRÜNGE-1 taken between two burns, the AI's first way into space, and the physics of whole flights. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { spaceSteps } from '../src/sim/aiSpace';
import { probeEnvironment } from '../src/sim/probeFlight';
import { hashState, Session } from '../src/sim/session';
import { flightOrbit } from '../src/sim/spaceflight';
import { watchBooks } from '../src/sim/stores';
import { spaceYard } from './spaceYard';

describe('UZA1-05 a save of YÖRÜNGE-1 (made by 3dbe530, the first burn done, the second waiting)', () => {
  const text = readFileSync(new URL('./fixtures/save-v27-yorunge-probe.json', import.meta.url), 'utf8');
  it('flies on: the second burn, the orbit and the propellant are those the old version came to', () => {
    const back = loadSave(text);
    expect(back.migratedFrom).toBe(27);
    expect(validateState(back.state)).toEqual([]);
    const s = new Session(back.state);
    const u = () => s.state.units.find((q) => q.spaceflight)!;
    expect(u().spaceflight!.plan!.second.remainingS).toBeCloseTo(10.457483165525673, 9);
    // The probe that was being assembled for the pad is still in work.
    expect(s.state.states[0]!.life!.colonies[0]!.yard!.orders.length + s.state.states[0]!.life!.colonies[0]!.yard!.ready.length).toBe(1);
    s.run(11473 - s.state.tick);
    const f = u().spaceflight!;
    const o = flightOrbit(f, probeEnvironment(s.state.bodies.find((b) => b.id === u().bodyId)!).gm)!;
    // The same numbers as the old version wrote after the same minutes: within a metre (its coast was integrated, this one is exact).
    expect(o.periapsisKm).toBeCloseTo(6984.367196116811, 2);
    expect(o.apoapsisKm).toBeCloseTo(6985.559621202551, 2);
    expect(Math.hypot(f.position.x - 4543.598046293901, f.position.y - 5304.77661460284)).toBeLessThan(0.05);
    expect(f.fuelKg).toBeCloseTo(3101.5658255919398, 6);
    expect(f.plan ?? f.burn ?? null).toBeNull();
  });
  it('and is the same on two machines', () => {
    const run = () => {
      const s = new Session(loadSave(text).state);
      s.run(300);
      return hashState(s.state);
    };
    expect(run()).toBe(run());
  });
});

describe('UZA1-02 the first way of an AI into space', () => {
  const fed = { foodProd: 2, foodUse: 1, liquidProd: 2, liquidUse: 1 };
  it.each(['mechanical', 'biological'] as const)('%s: design, assembly and launch are the orders of a player, paid from its stores', (style) => {
    const y = spaceYard({ style });
    const paid: Record<string, number> = {};
    watchBooks((c, why, m, t) => {
      if (c === y.col && why === 'probe') paid[m] = (paid[m] ?? 0) + t;
    });
    const seen: string[] = [];
    try {
      for (let d = 0; d < 40 && !y.s.state.units.some((u) => u.spaceflight); d++) {
        const cmd = spaceSteps(y.s.state, y.st, y.col, fed).find((c) => y.send(c).ok);
        if (cmd) seen.push('op' in cmd ? `${cmd.type} ${cmd.op}` : cmd.type);
        y.s.run(720);
      }
    } finally {
      watchBooks(null);
    }
    expect(seen.filter((x, i) => x !== seen[i - 1])).toEqual(['vehicle design', 'space build', ...(seen.includes('space move') ? ['space move'] : []), 'space launch']);
    expect(y.s.state.units.filter((u) => u.spaceflight)).toHaveLength(1);
    // UZAY-ARAÇ-1.1: its first craft is the small orbit probe: 40 t aboard (a grown one also has a grown body).
    expect(paid[style === 'mechanical' ? 'fuel' : 'biomass']).toBeLessThanOrEqual(-40);
    expect(y.st.vehicles!.blueprints.filter((b) => b.cls === 'space').map((b) => b.tpl)).toEqual(['sp_orbit']);
    // One is enough for now: no second craft is ordered while the first exists.
    expect(spaceSteps(y.s.state, y.st, y.col, fed)).toEqual([]);
  });
  it('does nothing while its people go short, or before the research', () => {
    const y = spaceYard();
    expect(spaceSteps(y.s.state, y.st, y.col, { ...fed, foodProd: 0 })).toEqual([]);
    y.st.research!.done = y.st.research!.done.filter((t) => t !== 'C_LAUNCH');
    expect(spaceSteps(y.s.state, y.st, y.col, fed)).toEqual([]);
  });
});
