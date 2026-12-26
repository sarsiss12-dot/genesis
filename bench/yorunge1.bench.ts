/** Natural player orders, with normal starter kit, local industry and no injected technology or stock. */
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateCommand, type Command } from '../src/sim/commands';
import { isOcean } from '../src/sim/coords';
import { colonyFlows } from '../src/sim/life';
import { orbitDecision, type OrbitCommand } from '../src/sim/orbitOrders';
import { probeEnvironment } from '../src/sim/probeFlight';
import { PROBE_WORK } from '../src/sim/probes';
import { hashState, replay, Session } from '../src/sim/session';
import { flightStatus } from '../src/sim/spaceflight';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { watchBooks } from '../src/sim/stores';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const sea: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };
const coast: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
const CASES = [
  { profile: 'land', species: DEFAULT_SPECIES, seed: 'k21', style: 'mechanical' },
  { profile: 'sea', species: sea, seed: 's2', style: 'biological' },
  { profile: 'coast', species: coast, seed: 'l1-a', style: 'mechanical' },
] as const;

describe('YÖRÜNGE-1 natural orders', () => {
  for (const entry of CASES) for (const population of [3_000, 50_000, 500_000]) {
    const name = `${entry.profile}-${population}`;
    it(name, () => {
      const session = Session.fromConfig({
        ...DEFAULT_CONFIG, seed: entry.seed, species: structuredClone(entry.species), demoAssets: false, homeworld: 'fitted',
        startPopulation: population, stateCount: 1, vehicleStyle: entry.style, meteorsPerDay: 0,
      });
      const state = session.state;
      const player = state.states[0]!;
      const col = player.life!.colonies[0]!;
      const body = state.bodies.find((x) => x.id === col.bodyId)!;
      const env = probeEnvironment(body);
      const dates: Record<string, number> = {};
      const waits: Record<string, number> = {};
      const addWait = (message: string) => { waits[message] = (waits[message] ?? 0) + 1; };
      const snapshots: Record<string, unknown> = {};
      const send = (cmd: Command) => {
        const order = { issuer: player.id, cmd };
        const valid = validateCommand(state, order);
        if (!valid.ok) return valid.reason;
        session.submit(order);
        return null;
      };
      const sendWait = (cmd: Command) => { const why = send(cmd); if (why) addWait(why); };
      sendWait({ type: 'research', op: 'focus', focus: 'space' });
      sendWait({ type: 'research', op: 'prio', focus: 'space' });
      sendWait({ type: 'research', op: 'chain', tech: 'C_ORBIT' });
      const starting = { stock: { ...col.stock }, tech: [...player.research!.done] };
      const worlds = () => body.sectors.filter((s) => s.owner === player.id);
      const costs: Record<string, number> = {};
      let negative = 0;
      let crises = 0;
      let target = 0;
      let padSector: number | null = null;
      let workshopSite: number | null = null;
      watchBooks((c, why, material, amount) => {
        if (c === col && why === 'probe') costs[material] = (costs[material] ?? 0) + amount;
      });
      try {
        const maxHours = 24 * Number(process.env.YOR_DAYS ?? 120);
        for (let h = 0; h < maxHours; h++) {
          if (h % 24 === 0) {
            for (const s of worlds()) if (!col.zones.some((z) => z.from === s.index))
              sendWait({ type: 'zone', op: 'add', bodyId: body.id, from: s.index, to: s.index, kind: 'mixed', auto: 'full', budget: 20000 });
          }
          const probe = state.units.find((u) => u.spaceflight);
          if (probe) dates.launched ??= h;
          if (player.research!.done.includes('C_LAUNCH')) {
            dates.researchLaunch ??= h;
            if (!dates.launched) {
              const sites = worlds();
              const pad = sites.find((s) => s.buildings.launchpad);
              if (pad) {
                dates.pad ??= h;
                padSector = pad.index;
                if (!col.probeOrder) {
                  sendWait({ type: 'probe', op: 'assemble', bodyId: body.id, sector: pad.index });
                } else if (col.probeOrder.work === PROBE_WORK) {
                  dates.assembled ??= h;
                  if (!col.probeOrder.launch) sendWait({ type: 'probe', op: 'launch', bodyId: body.id, sector: pad.index });
                } else if (col.probeOrder.wait) addWait(col.probeOrder.wait);
              } else if (h % 12 === 0 && !col.orders.some((o) => o.building === 'launchpad')) {
                const shops = sites.filter((s) => s.buildings.workshop);
                const candidate = shops.find((s) => validateCommand(state, { issuer: player.id, cmd: { type: 'build', bodyId: body.id, sector: s.index, building: 'launchpad' } }).ok);
                if (candidate) sendWait({ type: 'build', bodyId: body.id, sector: candidate.index, building: 'launchpad' });
                else if (workshopSite !== null) sendWait({ type: 'build', bodyId: body.id, sector: workshopSite, building: 'launchpad' });
                else if (shops[0]) addWait(validateBuild(shops[0].index));
                else addWait('çalışan atölye yok');
                if (!candidate && h > 24 * 55 && workshopSite === null) {
                  const available = sites.find((s) => !s.buildings.workshop && !s.macro?.some((c) => c.family === 'industry')
                    && validateCommand(state, { issuer: player.id, cmd: { type: 'build', bodyId: body.id, sector: s.index, building: 'workshop' } }).ok);
                  if (available) {
                    workshopSite = available.index;
                    sendWait({ type: 'build', bodyId: body.id, sector: available.index, building: 'workshop' });
                  }
                }
              }
            }
          }
          if (player.research!.done.includes('C_ORBIT')) dates.researchOrbit ??= h;
          if (probe) {
            const craft = probe.spaceflight!;
            if (flightStatus(craft, env) === 'orbit') {
              dates.parked ??= h;
              if (dates.ordered === undefined && dates.researchOrbit !== undefined) {
                const cmd: OrbitCommand = { type: 'orbit', unitId: probe.id, op: 'altitude', atTick: state.tick, altitudeKm: Math.round(probe.altitudeKm + 115) };
                const plan = orbitDecision(state, player.id, cmd);
                if (plan.ok && plan.preview) {
                  target = cmd.altitudeKm;
                  dates.ordered = h;
                  sendWait(cmd);
                } else if (!plan.ok) addWait(plan.reason);
              } else if (dates.ordered !== undefined && !craft.plan && !craft.burn) dates.maneuvered ??= h;
            }
          }
          for (const e of session.run(60)) if (e.type === 'lifeCrisis' || e.type === 'colonyLost') crises++;
          if (Object.values(col.stock).some((v) => (v ?? 0) < 0) || col.food < 0 || col.liquid < 0) negative++;
          if ((h + 1) % 960 === 0 || h + 1 === maxHours) {
            const f = colonyFlows(state, player, col);
            const spaceflight = state.units.find((u) => u.spaceflight)?.spaceflight;
            snapshots[`d${(h + 1) / 24}`] = { pop: f.population, food: col.food, hunger: col.hunger, industry: f.jobs.industry, stock: { ...col.stock }, craft: spaceflight ? { kg: spaceflight.fuelKg, status: flightStatus(spaceflight, env) } : null };
          }
        }
      } finally {
        watchBooks(null);
      }
      function validateBuild(sector: number): string {
        const v = validateCommand(state, { issuer: player.id, cmd: { type: 'build', bodyId: body.id, sector, building: 'launchpad' } });
        return v.ok ? 'rampa kurulabilir' : v.reason;
      }
      expect(negative).toBe(0);
      expect(crises).toBe(0);
      expect(costs).toEqual({ steel: -5, components: -1, fuel: -67 });
      expect(dates.parked).toBeGreaterThan(dates.launched!);
      expect(dates.maneuvered).toBeGreaterThan(dates.ordered!);
      const replayHash = process.env.YOR_REPLAY ? hashState(replay(state.config, session.log, state.tick)) : null;
      if (replayHash !== null) expect(replayHash).toBe(session.hash());
      const record = { name, seed: entry.seed, style: entry.style, population, starting, dates, costs, target, crises, negative, snapshots, waits, padSector, floating: padSector === null ? null : isOcean(body, body.sectors[padSector]!), replayHash };
      if (process.env.YOR_OUT) appendFileSync(process.env.YOR_OUT, `${JSON.stringify(record)}\n`);
      console.log(JSON.stringify(record));
    }, 240_000);
  }
});
