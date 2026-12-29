/**
 * ASTEROİT-1.1 B: what miners built of the present parts could bring home, and what holds them back: propellant for the way back, or the
 * parachute at home. A trial of designs, not a run: the state is told all space techniques and the orbits of the moons and stones (declared),
 * nothing is built. AF_CASES: people-style-seed; AF_TICKS: days at which the way is reckoned; AF_OUT: a line per design and day.
 */
import { appendFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { isOcean } from '../src/sim/coords';
import { abilityOf } from '../src/sim/missionFit';
import { softLoad } from '../src/sim/missionOrders';
import { putPart } from '../src/sim/pieces';
import { PART } from '../src/sim/vehicles';
import { Session } from '../src/sim/session';
import { rockClass } from '../src/sim/smallBodies';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { TECHS } from '../src/sim/research';
import { kitOf, spaceStats, withoutBoost } from '../src/sim/spaceDesign';
import type { DesignPiece, VehicleParts, VehicleStyle } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const ui = (habitat: 'terrestrial' | 'aquatic'): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'Öncüler', habitat, anatomy: { ...DEFAULT_SPECIES.anatomy, fins: habitat === 'aquatic' ? 2 : 0 } });
const P = {
  mechanical: { parts: { hull: 's_truss', drive: 's_kick', power: 's_solar', sensor: 's_eye', protect: 's_shield' }, legs: 's_legs', floats: 's_floats', bay: 's_bay', chute: 's_chute', rest: ['s_anchor', 's_drill', 's_scan'], S: 's_tank_s', T: 's_tank', L: 's_tank_l', a: 's_stage', b: 's_stage_l' },
  biological: { parts: { hull: 'o_rib', drive: 'o_siphon', power: 'o_leaf', sensor: 'o_eyes', protect: 'o_char', life: 'o_gut' }, legs: 'o_limbs', floats: 'o_bladder', bay: 'o_pouch', chute: 'o_veil', rest: ['o_grip', 'o_borer', 'o_feel'], S: 'o_sac_s', T: 'o_sac', L: 'o_sac_l', a: 'o_stage', b: 'o_stage_l' },
} as const;
/** Tanks (first: stage a/b, then S 12 t, T 40 t), holds, parachutes. */
const list = (process.env.AF_FITS ?? 'aS-1-2,bSS-1-2,bTT-1-2,bSS-1-3,bSS-2-3,bSS-2-4,bST-2-4,bTT-2-4,bT-1-3').split(',');
const days = (process.env.AF_DAYS ?? '30,41,53,67').split(',').map(Number);
for (const name of (process.env.AF_CASES ?? 'uisea-mek-k7').split(',')) it(name, () => {
  const [who, kind, seed] = name.split('-') as ['uisea' | 'uiland', string, string];
  const style: VehicleStyle = kind === 'mek' ? 'mechanical' : 'biological';
  const { state } = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: ui(who === 'uisea' ? 'aquatic' : 'terrestrial'), demoAssets: false, homeworld: 'fitted', startPopulation: 500_000, vehicleStyle: style, meteorsPerDay: 2, stateCount: 2 });
  const st = state.states[0]!;
  const home = state.bodies.find((b) => b.id === state.homeBodyId)!;
  const stone = state.bodies.filter((b) => b.family === 'captured' && b.orbit!.parentId === home.id).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0];
  if (!stone) { console.log(name, 'no stone'); return; }
  for (const b of state.bodies) if (b.kind !== 'star' && b.id !== home.id) (st.sky ??= {})[String(b.id)] = { level: 3, progress: 0 };
  // Declared: the space branch is known, so that the planners answer.
  st.research!.done = [...new Set([...st.research!.done, ...TECHS.filter((x) => x.id.startsWith('C_')).map((x) => x.id)])].sort();
  const f = P[style];
  const wet = home.sectors.some((q) => q.owner === st.id && isOcean(home, q));
  for (const fit of list) {
    const [tanks, bays, chutes] = fit.replace('*', '').split('-') as [string, string, string];
    // A star: hull and tanks of composite, as the largest ready size.
    const light = fit.endsWith('*');
    const at = (c: string) => f[c as 'S' | 'T' | 'L' | 'a' | 'b'];
    const parts = { ...f.parts, tank: at(tanks[1]!) } as VehicleParts;
    let pieces: DesignPiece[] = [];
    let all = true;
    for (const p of [wet ? f.floats : f.legs, at(tanks[0]!), ...[...tanks.slice(2)].map(at), ...Array(Number(bays)).fill(f.bay), ...f.rest, ...Array(Number(chutes)).fill(f.chute)]) {
      const next = putPart({ parts, style, pieces }, p as string);
      if (next) pieces = next; else all = false;
    }
    if (light) pieces = pieces.map((p) => (PART.get(p.part)?.sp?.propKg ? { ...p, mat: 'composite' as const } : p));
    const d = { parts, style, pieces, ...(light ? { mats: { hull: 'composite' as const, tank: 'composite' as const } } : {}) };
    const q = spaceStats(d);
    const after = { ...d, pieces: withoutBoost(d).pieces };
    const landed = spaceStats(after);
    for (const day of days) {
      state.tick = day * 1440;
      const a = abilityOf(state, st, home, d, stone, { load: true });
      const line = { name, rock: rockClass(stone.traits!), far: Math.round(stone.orbit!.radiusKm), R: Math.round(home.radiusKm), fit, all, day, startT: Math.round((q.dryKg + q.tankKg) / 100) / 10, propT: q.tankKg / 1000, dryT: Math.round(landed.dryKg / 100) / 10, holdT: q.cargoKg / 1000,
        soft: softLoad(st, { kit: kitOf(after) } as never, landed.dryKg, home), up: a.home.ok ? Math.round(a.home.leftKg / 100) / 10 : a.home.why, out: a.orbit && (a.orbit.ok ? Math.round(a.orbit.leftKg / 100) / 10 : a.orbit.why), back: a.orbitBack && (a.orbitBack.ok ? +a.orbitBack.leftKms.toFixed(2) : a.orbitBack.why), load: a.loadT ?? 0, outH: a.outH && Math.round(a.outH), backH: a.backH && Math.round(a.backH), cost: q.cost, work: q.work };
      if (process.env.AF_OUT) appendFileSync(process.env.AF_OUT, `${JSON.stringify(line)}\n`);
    }
  }
  expect(true).toBe(true);
}, 600_000);
