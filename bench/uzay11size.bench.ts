/**
 * UZAY-ARAÇ-1.1 A: what a set of modules can really do from the ground of several homes: each candidate is flown up from a pad,
 * planned to the nearest moon, down to its ground and back. A given fixture (orbits measured, ground mapped); no economy.
 */
import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { landingSite, planFor, returnOf } from '../src/sim/missionOrders';
import { craftEnvironment, preflight } from '../src/sim/probeFlight';
import { closePrereqs, TECHS } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { kitOf, spaceStats } from '../src/sim/spaceDesign';
import { putPart } from '../src/sim/pieces';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { parkingKm } from '../src/sim/transfer';
import type { DesignPiece, Unit, VehicleParts, VehicleStyle } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { craftAt, type ReadyCraft } from '../src/sim/yard';

const sea: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };
const coast: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
const WORLDS: [string, string, SpeciesDesign][] = [['land', 'c', DEFAULT_SPECIES], ['sea', 's2', sea], ['coast', 's2', coast], ['land', 'k21', DEFAULT_SPECIES], ['land', 'l1-a', DEFAULT_SPECIES], ['land', 'a', DEFAULT_SPECIES], ['sea', 'b', sea], ['coast', 'd', coast]];
const M = { hull: 's_frame', drive: 's_engine', power: 's_solar', sensor: 's_eye' };
const B = { hull: 'o_shell', drive: 'o_jet', power: 'o_leaf', sensor: 'o_eyes', life: 'o_gut' };
type Cand = { name: string; style: VehicleStyle; parts: VehicleParts; extra: string[]; mat?: 'composite' | 'alloy' };
const CANDS: Cand[] = [
  { name: 'm old probe', style: 'mechanical', parts: { ...M, tank: 's_tank_l' }, extra: ['s_legs'] },
  { name: 'm 40', style: 'mechanical', parts: { ...M, tank: 's_tank' }, extra: [] },
  { name: 'm 52', style: 'mechanical', parts: { ...M, tank: 's_tank' }, extra: ['s_tank_s'] },
  { name: 'm 80', style: 'mechanical', parts: { ...M, tank: 's_tank' }, extra: ['s_tank'] },
  { name: 'm 80 legs', style: 'mechanical', parts: { ...M, tank: 's_tank' }, extra: ['s_legs', 's_tank'] },
  { name: 'm sealed 200 legs', style: 'mechanical', parts: { ...M, hull: 's_sealed', tank: 's_tank_l' }, extra: ['s_legs', 's_tank_l'] },
  { name: 'b old probe', style: 'biological', parts: { ...B, tank: 'o_sac_l' }, extra: ['o_limbs'] },
  { name: 'b 40', style: 'biological', parts: { ...B, tank: 'o_sac' }, extra: [] },
  { name: 'b 52', style: 'biological', parts: { ...B, tank: 'o_sac' }, extra: ['o_sac_s'] },
  { name: 'b 80', style: 'biological', parts: { ...B, tank: 'o_sac' }, extra: ['o_sac'] },
  { name: 'b 100', style: 'biological', parts: { ...B, tank: 'o_sac_l' }, extra: [] },
  { name: 'b 124 legs', style: 'biological', parts: { ...B, tank: 'o_sac_l' }, extra: ['o_limbs', 'o_sac_s', 'o_sac_s'] },
  { name: 'b womb 180 legs', style: 'biological', parts: { ...B, hull: 'o_womb', tank: 'o_sac_l' }, extra: ['o_limbs', 'o_sac', 'o_sac'] },
  { name: 'b womb 200 legs', style: 'biological', parts: { ...B, hull: 'o_womb', tank: 'o_sac_l' }, extra: ['o_limbs', 'o_sac_l'] },
  { name: 'b womb 200 legs big', style: 'biological', parts: { ...B, hull: 'o_womb', drive: 'o_jet_l', tank: 'o_sac_l' }, extra: ['o_limbs', 'o_sac_l'] },
  { name: 'm sealed 200 big', style: 'mechanical', parts: { ...M, hull: 's_sealed', drive: 's_engine_l', tank: 's_tank_l' }, extra: ['s_legs', 's_tank_l'] },
  { name: 'm sealed 240 big', style: 'mechanical', parts: { ...M, hull: 's_sealed', drive: 's_engine_l', tank: 's_tank_l' }, extra: ['s_legs', 's_tank_l', 's_tank'] },
  { name: 'm frame 124', style: 'mechanical', parts: { ...M, tank: 's_tank_l' }, extra: ['s_legs', 's_tank_s', 's_tank_s'] },
  { name: 'b stage 12', style: 'biological', parts: { ...B, drive: 'o_siphon', tank: 'o_sac_s' }, extra: ['o_limbs', 'o_stage'] },
  { name: 'b stage 24', style: 'biological', parts: { ...B, drive: 'o_siphon', tank: 'o_sac_s' }, extra: ['o_limbs', 'o_stage', 'o_sac_s'] },
  { name: 'b stage 24 jet', style: 'biological', parts: { ...B, tank: 'o_sac_s' }, extra: ['o_limbs', 'o_stage', 'o_sac_s'] },
  { name: 'b womb stage jet 40', style: 'biological', parts: { ...B, hull: 'o_womb', tank: 'o_sac' }, extra: ['o_limbs', 'o_stage'] },
  { name: 'm return', mat: 'composite', style: 'mechanical', parts: { ...M, hull: 's_sealed', drive: 's_engine_l', tank: 's_tank_l' }, extra: ['s_legs', 's_tank_l', 's_tank'] },
  { name: 'm return frame', mat: 'composite', style: 'mechanical', parts: { ...M, tank: 's_tank_l' }, extra: ['s_legs', 's_tank_s', 's_tank_s'] },
  { name: 'm return big', mat: 'composite', style: 'mechanical', parts: { ...M, hull: 's_sealed', drive: 's_engine_l', tank: 's_tank_l' }, extra: ['s_legs', 's_tank_l', 's_tank_l'] },
  { name: 'b return', mat: 'composite', style: 'biological', parts: { ...B, hull: 'o_womb', drive: 'o_jet_l', tank: 'o_sac_l' }, extra: ['o_limbs', 'o_sac_l', 'o_sac'] },
  { name: 'b return stage', mat: 'composite', style: 'biological', parts: { ...B, tank: 'o_sac_s' }, extra: ['o_limbs', 'o_stage', 'o_sac_s'] },
];
const only = process.env.U11_CANDS?.split(',');

describe('UZAY-ARAÇ-1.1 sizes', () => {
  it('flies every candidate', () => {
    const out: Record<string, unknown>[] = [];
    for (const [profile, seed, species] of WORLDS) {
      const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(species), demoAssets: false, homeworld: 'fitted', startPopulation: 50_000, stateCount: 1, meteorsPerDay: 0 });
      const S = s.state;
      const st = S.states[0]!;
      st.research!.done = closePrereqs(new Set(TECHS.map((t) => t.id)));
      const body = S.bodies.find((b) => b.id === st.life!.colonies[0]!.bodyId)!;
      const moon = S.bodies.filter((b) => b.orbit?.parentId === body.id).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0];
      if (moon) { st.sky![String(moon.id)] = { level: 3, progress: 0, read: true }; st.mapped = { ...st.mapped, [String(moon.id)]: moon.sectors.map((q) => q.index) }; }
      const site = body.sectors.find((q) => q.owner === st.id)!.index;
      for (const c of CANDS) {
        if (only && !only.includes(c.name)) continue;
        let pieces: DesignPiece[] = [];
        let fits = true;
        for (const p of c.extra) { const n = putPart({ parts: c.parts, style: c.style, pieces }, p); if (n) pieces = n; else fits = false; }
        if (c.mat) pieces = pieces.map((p) => (/tank|sac|stage/.test(p.part) ? { ...p, mat: c.mat! } : p));
        const mats = c.mat ? { mats: { hull: c.mat, tank: c.mat } } : {};
        const d = { ...mats, parts: c.parts, style: c.style, ...(pieces.length ? { pieces } : {}) };
        const q = spaceStats(d);
        const craft: ReadyCraft = { id: 0, sector: site, fuelKg: q.tankKg, craft: { name: 'x', bp: 1, rev: 1, look: { style: c.style, parts: c.parts, ...(pieces.length ? { pieces } : {}) } as never, cargo: {} }, kit: kitOf(d), dryKg: q.dryKg };
        const flight = craftAt(S, body, body.sectors[site]!, craft);
        const up = preflight(flight, craftEnvironment(body, flight));
        const line: Record<string, unknown> = { world: `${profile} ${seed}`, cand: c.name, fits, dry: q.dryKg, tank: q.tankKg, over: q.dryKg + q.tankKg > q.ratedKg };
        if (!up.ok) line.up = up.reason;
        else {
          line.leftKg = Math.round(up.parked.fuelKg);
          line.parkedDry = up.parked.dryKg;
          if (moon) {
            const unit = { id: 999_999, owner: st.id, kind: 'satellite', layer: 'orbit', bodyId: body.id, angle: 0, altitudeKm: 0, status: 'idle', craft: craft.craft, spaceflight: up.parked } as unknown as Unit;
            S.units.push(unit);
            const o = planFor(S, st.id, unit.id, { body: moon.id, op: 'orbit', altitudeKm: parkingKm(moon) });
            line.orbit = o.ok ? `${Math.round(o.end.s.fuelKg)}kg${o.wide ? ' wide' : ''}` : o.reason;
            if (o.ok) { const r = returnOf(S, st, o.end, body); line.orbitBack = r.ok ? `ok ${r.leftKms.toFixed(1)}` : 'no'; }
            const l = planFor(S, st.id, unit.id, { body: moon.id, op: 'land', altitudeKm: parkingKm(moon), sector: landingSite(st, moon)! });
            line.land = l.ok ? `${Math.round(l.end.s.fuelKg)}kg` : l.reason;
            if (l.ok) { const r = returnOf(S, st, l.end, body); line.back = r.ok ? `ok ${r.leftKms.toFixed(1)}` : r.reason; }
            S.units.pop();
          } else line.orbit = 'no moon';
        }
        out.push(line);
        console.log(JSON.stringify(line));
      }
    }
    if (process.env.U11_OUT) writeFileSync(process.env.U11_OUT, JSON.stringify(out, null, 1));
  }, 900_000);
});
