/**
 * ARAÇ-TASARIM-3 (C): what the computer states draw by themselves. Four states, nothing injected, DAYS days: every design they
 * issued with its further pieces, every vehicle that flies the flag at the end and how far it went, how often the drawing board
 * was asked and how often it had to think. A forced scene has no place here.
 * Usage: SEED=k21 POP=50000 ABUNDANCE=100 DAYS=60 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/v3ai.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { aiDesignStats } from '../src/sim/aiDesign';
import { validateState } from '../src/persist/validate';
import { VALUE } from '../src/sim/processes';
import type { Material } from '../src/sim/types';
import { designStats, figuresOf } from '../src/sim/vehicles';

it('ai designs', () => {
  const DAYS = Number(process.env.DAYS ?? 60);
  const seed = process.env.SEED ?? 'k21';
  const abundance = Number(process.env.ABUNDANCE ?? 100);
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: Number(process.env.POP ?? 50000), stateCount: 4, ...(abundance === 100 ? {} : { mineralAbundance: abundance }) });
  // Mapped sectors of every state each fifth day: a design that only costs would show here.
  const mapped: number[][] = [];
  for (let k = 0; k < DAYS * 1440; k++) {
    s.tick();
    if ((k + 1) % 7200 === 0) mapped.push(s.state.states.map((st) => Object.values(st.known ?? {}).reduce((a, x) => a + x.length, 0)));
  }
  const states = s.state.states.map((st) => ({
    id: st.id,
    player: st.controller === 'human',
    style: st.vehicles?.style ?? null,
    known: Object.values(st.known ?? {}).reduce((a, x) => a + x.length, 0),
    designs: (st.vehicles?.blueprints ?? []).map((b) => ({ id: b.id, rev: b.rev, day: Math.floor(b.tick / 1440), cls: b.cls, role: b.role, tpl: b.tpl ?? null, parts: Object.values(b.parts).join(' '), pieces: b.pieces?.map((p) => p.part) ?? [], cost: Object.entries(designStats(b).cost).reduce((x, [m, t]) => x + (VALUE[m as Material] ?? 1) * t!, 0), look: { cls: b.cls, style: b.style, parts: b.parts, seed: b.seed, art: b.art, forms: b.forms, place: b.place, pieces: b.pieces } })),
    fleet: s.state.units.filter((u) => u.owner === st.id && u.vehicle).map((u) => ({ id: u.id, bp: u.vehicle!.bp, rev: u.vehicle!.rev, cls: u.vehicle!.look.cls, km: u.vehicle!.km, pieces: u.vehicle!.look.pieces?.map((p) => p.part) ?? [], range: figuresOf(s.state.bodies.find((b) => b.id === u.bodyId)!, u.vehicle!).rangeKm })),
  }));
  writeFileSync(process.env.OUT ?? 'v3ai.json', JSON.stringify({ seed, abundance, days: DAYS, mapped, board: { ...aiDesignStats }, valid: validateState(s.state), states }, null, 1));
}, 600_000);
