/**
 * LOJİSTİK-1: one natural AI colony for DAYS days: people, industry, stock, and since the ledger the books of every class
 * (dug, gathered, made, used and lost against what lies in stores, on loads, at sites and in vehicles), full stores, loads and
 * their waiting. Runs on the tree before the package as well (those figures are absent there).
 * Usage: KIND=land POP=50000 SEED=l1-a DAYS=30 OUT=x.jsonl npx vitest run --config bench/vitest.config.ts bench/l1flow.bench.ts
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { colonyFlows } from '../src/sim/life';
import { lastStep } from '../src/sim/economy';
import { findBody } from '../src/sim/orbit';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import type { Colony } from '../src/sim/types';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
const sum = (m?: object) => Object.values(m ?? {}).reduce((a: number, v) => a + (v as number), 0);
it('flow', () => {
  const e = process.env;
  for (const kind of (e.KIND ?? 'land').split(',')) for (const pop of (e.POP ?? '50000').split(',').map(Number)) for (const seed of (e.SEED ?? 'l1-a').split(',')) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: KINDS[kind]!, demoAssets: false, homeworld: 'fitted', ...(process.env.STYLE ? { vehicleStyle: process.env.STYLE as 'biological' } : {}), startPopulation: pop });
    const st = s.state.states[0]!;
    if (e.CTRL !== 'human') s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
    const col = st.life!.colonies[0]! as Colony & { stores?: { id: number; stock: object }[]; loads?: { step: string; stock: object; teams?: number; born: number; leave?: number; at?: number; id: number; unit?: number }[]; strain?: number; lost?: object };
    const b = findBody(s.state, col.bodyId)!;
    const days = Number(e.DAYS ?? 30);
    let crises = 0, full = 0, noInput = 0, carried = 0, tkm = 0, haulH = 0, mats = 0, orders = 0;
    let byVehicle = 0, strained = 0;
    const waits: number[] = [];
    const seen = new Set<number>();
    const firsts: Record<string, number> = {};
    const t0 = performance.now();
    const trace: string[] = [];
    for (let h = 1; h <= days * 24; h++) {
      for (let k = 0; k < 60; k++) for (const x of s.tick()) {
        if (/crisis|starv|famine/i.test(x.type)) crises++;
        if (x.type === 'orderDone') orders++;
      }
      const plan = lastStep(col)?.plan as unknown as { mines: { reason: string | null }[]; works?: { reason: string | null }[] } | undefined;
      for (const m of plan?.mines ?? []) if (m.reason === 'depo dolu') full++;
      for (const w of plan?.works ?? []) if (/taşınması/.test(w.reason ?? '')) noInput++;
      for (const l of col.loads ?? []) if (l.leave !== undefined && l.step === 'way' && !seen.has(l.id)) {
        seen.add(l.id);
        waits.push((l.leave - l.born) / 60);
        carried += sum(l.stock);
        if (l.at !== undefined) tkm += sum(l.stock) * ((l.at - l.leave) / 60);
        if (l.unit !== undefined) byVehicle += sum(l.stock);
      }
      haulH += (col.loads ?? []).reduce((a, l) => a + (l.step === 'way' || l.step === 'back' ? (l.teams ?? 0) * 10 : 0), 0);
      if ((col.strain ?? 0) >= 12) strained++;
      mats += col.orders.filter((o) => (o as { wait?: string }).wait === 'mats').length;
      if (h % (24 * Number(e.STEP ?? 10)) === 0) {
        const f = colonyFlows(s.state, st, col);
        const n = (t: string) => b.sectors.reduce((a, q) => a + (q.owner === st.id ? ((q.buildings as Record<string, number>)[t] ?? 0) + ((q.undergroundBuildings as Record<string, number>)[t] ?? 0) : 0), 0);
        trace.push(`${kind}/${pop}/${seed} g${h / 24}: nüfus ${f.population} maden ${n('mine')} raf ${n('refinery')} atö ${n('workshop')} depo ${n('storage')} emir ${col.orders.length} | stok ${sum(col.stock)} çıkan ${col.gross?.mined} üretilen ${col.gross?.made} raf.ürün ${col.gross?.refined ?? 0} | çelik ${col.stock.steel ?? 0} bileşen ${col.stock.components ?? 0} | yük ${(col.loads ?? []).filter((l) => l.step === 'ready').length}/${(col.loads ?? []).filter((l) => l.step === 'way').length} ekip ${(col.loads ?? []).reduce((a, l) => a + (l.teams ?? 0), 0)}`);
      }
    }
    waits.sort((a, b) => a - b);
    for (const k of ['firstMined', 'firstMade', 'firstRefined'] as const) firsts[k] = Math.round(((col.gross as never as Record<string, number>)?.[k] ?? -60) / 60);
    const err = validateState(s.state);
    const again = loadSave(createSave(s.state, [])).state;
    const fleet = s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id && u.vehicle && (u.vehicle.look.parts.tank === 'm_cargo' || u.vehicle.look.parts.tank === 'm_hold' || u.vehicle.look.parts.tank === 'b_crop' || u.vehicle.look.parts.tank === 'b_pouch'));
    const carriers = fleet.map((u) => `${u.vehicle!.look.cls}${u.vehicle!.look.pieces?.length ? '+' : ''} ${(u.vehicle!.log as { hauled?: number } | undefined)?.hauled ?? 0}t ${u.vehicle!.km}km`);
    const veh = s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id).length;
    const out = { kind, pop, seed, days, crises, orders, vehicles: veh, ...firsts, fullMineHours: full, plantNoInputHours: noInput, loads: waits.length, carriedT: carried, tonHours: Math.round(tkm), byVehicleT: byVehicle, carriers, strainedHours: strained, haulPersonHours: haulH, waitP50: waits[waits.length >> 1], waitP95: waits[Math.floor(waits.length * 0.95)], orderMatHours: mats, lost: col.lost, errors: err.slice(0, 5), round: again.tick === s.state.tick, ms: Math.round(performance.now() - t0) };
    appendFileSync(e.OUT!, trace.join('\n') + '\n' + JSON.stringify(out) + '\n');
  }
}, 1e9);
