/** KOMPLEKS-2 K2-4: the numbers on the cards are the simulation's own; the map activity tells every mine once. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { Session } from '../src/sim/session';
import { effectFacts, effectText, BATTERY_KWH, POWER_KW } from '../src/sim/economy';
import { BUILDING_JOBS } from '../src/sim/life';
import { addFacts, factLine } from '../src/app/effects';
import { figures } from '../src/app/activity';
import { BUILDING_WHAT } from '../src/app/labels';
import { BUILDING_TYPES, type BuildingType } from '../src/sim/types';
import type { EconomyPlan } from '../src/sim/economy';

const world = () => Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k2-panel', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });

describe('K2-4 effects', () => {
  it('every number of a building card stands in the same words the build preview uses', () => {
    const s = world().state;
    const st = s.states[0]!;
    const body = s.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const sec = body.sectors.find((q) => q.owner === st.id && q.buildings.mine)!;
    for (const t of BUILDING_TYPES) {
      const text = effectText(s, st, body, sec, t);
      const facts = effectFacts(s, st, body, sec, t);
      for (const f of facts) if (f.kind !== 'service' && !(t === 'battery' && f.value === 0) && t !== 'launchpad' && !/bu gövdede türün çözücüsü yok|yetiştirmez/.test(text)) expect(text, `${t} ${f.unit}`).toContain(String(f.value));
      // Twice the buildings, twice the effect; nothing is promised for a building without one.
      for (const [i, f] of effectFacts(s, st, body, sec, t, 2).entries()) if (f.kind !== 'reach') expect(f.value).toBe(facts[i]!.value * 2);
      expect(BUILDING_WHAT[t].length).toBeLessThan(50);
      expect(BUILDING_JOBS[t]).toBeDefined();
    }
  });

  it('a battery stores and makes nothing; equal effects of modules add up', () => {
    const s = world().state;
    const st = s.states[0]!;
    const body = s.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const sec = body.sectors.find((q) => q.owner === st.id)!;
    const one = (t: BuildingType) => effectFacts(s, st, body, sec, t);
    expect(factLine(one('battery'))).toBe(`+${BATTERY_KWH.toLocaleString('tr-TR')} kWh depo · 0 kW üretim`);
    const sum = addFacts([...one('mine'), ...one('mine'), ...one('refinery')]);
    expect(sum.find((f) => f.role === 'use')!.value).toBe(2 * POWER_KW.mine + POWER_KW.refinery);
    expect(sum[sum.length - 1]!.role).toBe('use');
  });

  it('figures: two complexes on one resource are one line, one equal reason is told once, a complex alone sees only its own', () => {
    const w = world();
    const s = w.state;
    const st = s.states[0]!;
    const body = s.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
    const sec = body.sectors.find((q) => q.owner === st.id && q.buildings.mine)!;
    const cx = sec.macro!.find((c) => c.modules.some((m) => m.type === 'mine'))!;
    const tile = { ...sec, buildings: { mine: 2 }, macro: [cx, { ...cx, id: 999999 }] };
    const mine = (complex: number, amount: number, reason: string | null) => ({ sector: sec.index, layer: 'surface' as const, res: amount ? ('iron' as const) : null, amount, reason, complex });
    const plan = (l: ReturnType<typeof mine>[]) => ({ mines: l, facilities: [], grid: { sectorComp: new Map(), undergroundComp: new Map(), components: [] } }) as unknown as EconomyPlan;
    const p = (l: ReturnType<typeof mine>[], q = tile) => figures(s, body, q, plan(l), 1000);
    expect(p([mine(cx.id, 5, null), mine(999999, 4, null)]).parts[0]).toBe('Demir +9 t/sa');
    const idle = p([mine(cx.id, 0, 'depo dolu'), mine(999999, 0, 'depo dolu')]);
    expect(idle.parts.filter((x) => /depo dolu/.test(x))).toHaveLength(1);
    expect(idle).toMatchObject({ state: 'wait', why: 'depo dolu' });
    expect(p([mine(cx.id, 5, null), mine(999999, 4, null)], { ...tile, macro: [cx] }).parts[0]).toBe('Demir +5 t/sa');
  });
});
