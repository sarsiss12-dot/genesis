/**
 * KOLONİ-1 C: the settlers' hull and the heavy stage of this package, looked at like the parts before (kol1load): how much a craft of the parts in force sets down on every body near home, one way and with a way back. Fixture: the
 * technology is given and the sky measured, nothing is played; the flights are those of the planner (planUnit, returnOf).
 */
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { sectorCenter } from '../src/sim/coords';
import { landingSite, planUnit, returnOf, targets } from '../src/sim/missionOrders';
import { timeAt } from '../src/sim/orbit';
import { putPart } from '../src/sim/pieces';
import { craftEnvironment, preflight, probeAtSite } from '../src/sim/probeFlight';
import { TECHS } from '../src/sim/research';
import { Session } from '../src/sim/session';
import { kitOf, spaceStats } from '../src/sim/spaceDesign';
import type { Spaceflight } from '../src/sim/spaceflight';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { parkingKm } from '../src/sim/transfer';
import { launchElevation } from '../src/sim/yard';
import type { DesignPiece, VehicleStyle } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const sea: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };
const coast: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
const P = { land: DEFAULT_SPECIES, sea, coast };
const F = {
  mechanical: { hull: 's_ark', sealed: 's_sealed', kick: 's_kick', power: 's_solar', eye: 's_eye', legs: 's_legs', shield: 's_plate', chute: 's_chute', S: 's_tank_s', T: 's_tank', L: 's_tank_l', stage: 's_stage_h', life: undefined },
  biological: { hull: 'o_ark', sealed: 'o_womb', kick: 'o_siphon', power: 'o_leaf', eye: 'o_eyes', legs: 'o_limbs', shield: 'o_char', chute: 'o_veil', S: 'o_sac_s', T: 'o_sac', L: 'o_sac_l', stage: 'o_stage_h', life: 'o_gut' },
} as const;
it('payload', () => {
  const out: string[] = [];
  for (const seed of (process.env.SEEDS ?? 'c,s2,k6,s11').split(',')) for (const [name, sp] of Object.entries(P)) {
    const S = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(sp), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, stateCount: 1, meteorsPerDay: 0 }).state;
    const st = S.states[0]!;
    st.research!.done = TECHS.map((t) => t.id).sort();
    for (const b of S.bodies) (st.sky ??= {})[String(b.id)] = { level: 4, progress: 0 } as never;
    for (const b of S.bodies) (st.mapped ??= {})[String(b.id)] = b.sectors.map((q) => q.index);
    const home = S.bodies.find((b) => b.id === S.homeBodyId)!;
    const sec = home.sectors.find((x) => x.owner === st.id)!;
    for (const style of ['mechanical', 'biological'] as VehicleStyle[]) {
      const f = F[style];
      for (const to of targets(S, st).filter((b) => b.id !== home.id && b.surfaceKind === 'rocky' && b.kind !== 'asteroid' && (b.kind === 'planet' || b.orbit?.parentId === home.id))) {
        const air = to.atmosphereKm > 0;
        let best: { t: number; tanks: string; left: number; days: number; wait: number; back: string } | null = null;
        let last = '';
        for (const tanks of [[f.T], [f.T, f.S], [f.T, f.T], [f.L]]) {
          const parts = { hull: f.hull, drive: f.kick, power: f.power, tank: tanks[0]!, sensor: f.eye, ...(air ? { protect: f.shield } : {}), ...(f.life ? { life: f.life } : {}) };
          let pieces: DesignPiece[] = [];
          for (const x of [f.legs, f.stage, ...tanks.slice(1), ...(air ? [f.chute, f.chute] : [])]) pieces = putPart({ parts, style, pieces }, x) ?? pieces;
          const d = { parts, style, pieces };
          const q = spaceStats(d);
          const kit = kitOf(d);
          for (let t = 24; t >= 1; t--) {
            if (best && t <= best.t) break;
            if (q.dryKg + q.tankKg + t * 1000 > q.ratedKg) continue;
            const s: Spaceflight = { ...probeAtSite(home, sectorCenter(sec.index, home.sectors.length), launchElevation(home, sec), timeAt(S.tick)), fuelKg: q.tankKg, dryKg: q.dryKg + t * 1000, powerWh: kit.capWh, kit: { ...kit, crew: 0 } };
            delete (s as { life?: unknown }).life;
            const up = preflight(s, craftEnvironment(home, s));
            if (!up.ok) { last = up.reason; continue; }
            const site = landingSite(st, to)!;
            const go = planUnit(S, st, { bodyId: home.id, spaceflight: up.parked }, { body: to.id, op: 'land', altitudeKm: parkingKm(to), sector: site });
            if (!go.ok) { last = go.reason; continue; }
            const back = returnOf(S, st, go.end, home);
            best = { t, tanks: tanks.join('+'), left: go.end.s.fuelKg, days: go.totalS / 86400, wait: (go.nodes[0]!.t - timeAt(S.tick)) / 86400, back: back.ok ? 'döner' : 'tek yön' };
            break;
          }
        }
        const row = [seed, name, style.slice(0, 4), to.name, to.orbit?.parentId === home.id ? 'uydu' : to.kind, air ? 'hava' : '-', best ? `${best.t} t` : '0', best?.tanks ?? last, best ? `${best.days.toFixed(1)} gün (bekleme ${best.wait.toFixed(0)})` : '', best?.back ?? ''].join('\t');
        out.push(row);
        console.log(row);
      }
    }
  }
  if (process.env.OUT) writeFileSync(process.env.OUT, out.join('\n') + '\n');
}, 3_000_000);
