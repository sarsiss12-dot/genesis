/**
 * UZAY-ARAÇ-1 E: the whole way into space from an ordinary start: no gift of technology, stock or craft. The orders are those a
 * player has; the hours are the economy's. UZN_CASES picks cases, UZN_OUT writes a line per run.
 */
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateCommand, type Command } from '../src/sim/commands';
import { isOcean } from '../src/sim/coords';
import { LAUNCHER, launcherIssue, type LaunchMethod } from '../src/sim/launchers';
import { landingSite, planFor } from '../src/sim/missionOrders';
import { flightOrbit } from '../src/sim/spaceflight';
import { bodyGm } from '../src/sim/physics';
import { hashState, replay, Session } from '../src/sim/session';
import { skyLevel } from '../src/sim/sky';
import { spaceTemplates, type SpaceTemplateId } from '../src/sim/spaceDesign';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { watchBooks } from '../src/sim/stores';
import { parkingKm } from '../src/sim/transfer';
import type { VehicleStyle } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const sea: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };
const coast: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
const PROFILES = { land: { species: DEFAULT_SPECIES, seed: 'c' }, sea: { species: sea, seed: 's2' }, coast: { species: coast, seed: 's2' } };
const TECHS = { mechanical: ['B_SOLAR'], biological: ['A_BIOMASS'] };
type Case = { profile: keyof typeof PROFILES; style: VehicleStyle; population: number; via: LaunchMethod };
const cases: Case[] = [];
for (const profile of ['land', 'sea', 'coast'] as const) for (const style of ['mechanical', 'biological'] as const) for (const population of [3_000, 50_000, 500_000]) cases.push({ profile, style, population, via: 'pad' });
for (const [style, via] of [['mechanical', 'ramp'], ['mechanical', 'rail'], ['biological', 'cata']] as const) for (const profile of ['land', 'sea', 'coast'] as const) cases.push({ profile, style, population: 500_000, via });
const nameOf = (c: Case) => `${c.profile}-${c.style === 'mechanical' ? 'mek' : 'biyo'}-${c.population}-${c.via}`;
const only = process.env.UZN_CASES?.split(',');

describe('UZAY-ARAÇ-1 natural way into space', () => {
  for (const c of cases) if (!only || only.includes(nameOf(c))) it(nameOf(c), () => {
    const P = PROFILES[c.profile];
    const session = Session.fromConfig({ ...DEFAULT_CONFIG, seed: P.seed, species: structuredClone(P.species), demoAssets: false, homeworld: 'fitted', startPopulation: c.population, stateCount: 1, vehicleStyle: c.style, meteorsPerDay: 0 });
    const S = session.state;
    const st = S.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = S.bodies.find((x) => x.id === col.bodyId)!;
    const moon = S.bodies.filter((b) => b.orbit?.parentId === body.id).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0];
    const tpl: SpaceTemplateId = c.via === 'pad' ? 'sp_probe' : 'sp_capsule';
    const d = LAUNCHER[c.via];
    const hoursAt: Record<string, number> = {};
    const waits: Record<string, number> = {};
    const costs: Record<string, number> = {};
    const mark = (k: string, h: number) => void (hoursAt[k] ??= h);
    const wait = (m: string) => void (waits[m] = (waits[m] ?? 0) + 1);
    const send = (cmd: Command): boolean => {
      const v = validateCommand(S, { issuer: st.id, cmd });
      if (v.ok) session.submit({ issuer: st.id, cmd });
      else wait(v.reason);
      return v.ok;
    };
    const can = (cmd: Command) => validateCommand(S, { issuer: st.id, cmd }).ok;
    const has = (t: string) => st.research!.done.includes(t);
    const base = { type: 'space' as const, bodyId: body.id };
    send({ type: 'research', op: 'focus', focus: 'space' });
    send({ type: 'research', op: 'prio', focus: 'space' });
    const need = [...TECHS[c.style], ...(d.tech ? [d.tech] : []), ...(c.via === 'pad' ? [] : ['B_ALLOYS']), 'C_ORBIT'];
    let crises = 0;
    let negative = 0;
    let bp: number | null = null;
    let planned: { dvKms: number; hours: number } | null = null;
    let landing: unknown = null;
    let ended = '';
    const place = (building: 'launchpad' | 'observatory' | 'workshop' | 'biolab', h: number) => {
      if (h % 12 || col.orders.some((o) => o.building === building)) return;
      const own = body.sectors.filter((s) => s.owner === st.id);
      const cmd = (sector: number): Command => ({ type: 'build', bodyId: body.id, sector, building });
      const at = own.find((s) => (building !== 'launchpad' || s.buildings.workshop || s.buildings.biolab) && can(cmd(s.index))) ?? own.find((s) => can(cmd(s.index)));
      if (at) send(cmd(at.index));
      else if (own[0]) send(cmd(own[0].index));
    };
    watchBooks((x, why, m, t) => { if (x === col && why === 'probe') costs[m] = (costs[m] ?? 0) + t; });
    try {
      const max = 24 * Number(process.env.UZN_DAYS ?? 120);
      for (let h = 0; h < max && !ended; h++) {
        const own = body.sectors.filter((s) => s.owner === st.id);
        if (h % 24 === 0) {
          for (const s of own) if (!col.zones.some((z) => z.from === s.index)) send({ type: 'zone', op: 'add', bodyId: body.id, from: s.index, to: s.index, kind: 'mixed', auto: 'full', budget: 20_000 });
          const next = need.find((t) => !has(t));
          if (next) send({ type: 'research', op: 'chain', tech: next } as Command);
        }
        for (const t of need) if (has(t)) mark(`tech ${t}`, h);
        if (has('C_LAUNCH')) mark('tech C_LAUNCH', h);
        if (has('C_OBSERVATION') && !own.some((s) => s.buildings.observatory)) place('observatory', h);
        if (own.some((s) => s.buildings.observatory)) mark('observatory', h);
        if (moon && skyLevel(st, moon) >= 2 && skyLevel(st, moon) < 3 && !st.skyPlan?.target) send({ type: 'observe', target: moon.id });
        if (moon && skyLevel(st, moon) >= 3) mark('moon measured', h);
        const u = S.units.find((q) => q.spaceflight);
        const ready = col.yard?.ready[0];
        if (bp === null && has('C_LAUNCH') && need.every((t) => t === 'C_ORBIT' || has(t))) {
          const t = spaceTemplates(S, st, body, c.style).find((x) => x.id === tpl)!;
          const id = st.vehicles?.nextId ?? 1;
          if (send({ type: 'vehicle', op: 'design', name: 'Sonda', cls: 'space', role: 'scout', parts: { ...t.parts }, tpl, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) })) bp = id;
        }
        const shop = c.style === 'mechanical' ? 'workshop' : 'biolab';
        if (bp !== null && !own.some((s) => s.buildings[shop])) place(shop, h);
        if (bp !== null && !hoursAt.launched) {
          const pad = own.find((s) => (c.via === 'pad' ? s.buildings.launchpad : launcherIssue(st, body, s, c.via) === null));
          if (pad) mark('launcher', h);
          else if (c.via === 'pad') place('launchpad', h);
          else if (h % 12 === 0) {
            // The launcher is equipment of a standing building: fitted where it is there, else its building comes first.
            const hosts = own.flatMap((s) => (s.macro ?? []).flatMap((x) => x.modules.filter((m) => m.type === d.host).map((m) => ({ s, x, m }))));
            if (hosts.some((q) => (q.m as { fitting?: unknown }).fitting)) { /* under way */ }
            else if (!hosts.length) place(d.host as 'launchpad', h);
            else for (const q of hosts) if (d.fit && send({ type: 'complex', op: 'fit', bodyId: body.id, sector: q.s.index, complex: q.x.id, module: q.m.id, fit: d.fit })) break;
          }
          if (!ready && !col.yard?.orders.length) {
            const at = own.find((s) => can({ ...base, op: 'build', sector: s.index, bp: bp! }));
            if (at) { send({ ...base, op: 'build', sector: at.index, bp }); mark('assembly', h); }
            else if (own[0]) send({ ...base, op: 'build', sector: (own.find((s) => s.buildings[shop]) ?? own[0]).index, bp });
          }
          if (col.yard?.orders[0]?.wait) wait(col.yard.orders[0].wait.replace(/\d+/g, '#'));
          if (ready) {
            mark('assembled', h);
            if (ready.wait) wait(ready.wait.replace(/[\d.,]+/g, '#'));
            if (pad && !ready.move && ready.sector !== pad.index) send({ ...base, op: 'move', craft: ready.id, sector: pad.index });
            else if (pad && !ready.move && !ready.launch) send({ ...base, op: 'launch', craft: ready.id, ...(c.via === 'pad' ? {} : { via: c.via }) });
          }
        }
        if (u) {
          mark('launched', h);
          const s = u.spaceflight!;
          const o = u.bodyId === body.id && s.ascentS === undefined && !s.impact ? flightOrbit(s, bodyGm(body)) : null;
          if (o && o.periapsisKm > body.radiusKm + body.atmosphereKm) {
            mark('orbit', h);
            hoursAt.fuelKg ??= Math.round(s.fuelKg);
          }
          if (s.impact) ended = 'crashed';
          else if (!moon) { if (hoursAt.orbit !== undefined) ended = 'orbit (no moon in this world)'; }
          else if (hoursAt.orbit !== undefined && has('C_ORBIT') && skyLevel(st, moon) >= 3 && !s.mission && !s.burn && !s.landed) {
            if (u.bodyId === body.id && !hoursAt.moonOrder) {
              const p = planFor(S, st.id, u.id, { body: moon.id, op: 'orbit', altitudeKm: parkingKm(moon) });
              if (p.ok) {
                planned = { dvKms: p.dvKms, hours: p.totalS / 3600 };
                if (send({ type: 'orbit', op: 'mission', unitId: u.id, atTick: S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal })) mark('moonOrder', h);
              } else { wait(p.reason); ended = `orbit, moon out of reach: ${p.reason}`; }
            } else if (u.bodyId === moon.id) {
              mark('moonOrbit', h);
              const site = landingSite(st, moon);
              if (site !== null && h > hoursAt.moonOrbit! + 4) {
                const p = planFor(S, st.id, u.id, { body: moon.id, op: 'land', altitudeKm: parkingKm(moon), sector: site });
                if (!p.ok) ended = `moon orbit, no landing: ${p.reason}`;
                else send({ type: 'orbit', op: 'mission', unitId: u.id, atTick: S.tick, nodes: p.nodes, goal: p.goal });
              }
            } else if (hoursAt.moonOrder !== undefined && u.bodyId === body.id) ended = `mission ended: ${s.result?.outcome}`;
          }
          if (s.landed) { mark('landed', h); landing = { ...s.landed, fuelKg: Math.round(s.fuelKg), result: s.result }; ended = 'landed on the moon'; }
        }
        for (const e of session.run(60)) if (e.type === 'lifeCrisis' || e.type === 'colonyLost') crises++;
        if (Object.values(col.stock).some((v) => (v ?? 0) < 0) || col.food < 0 || col.liquid < 0) negative++;
      }
    } finally {
      watchBooks(null);
    }
    const back = process.env.UZN_REPLAY ? hashState(replay(S.config, session.log, S.tick)) === session.hash() : null;
    const pad = hoursAt.launcher === undefined ? null : body.sectors.find((s) => s.owner === st.id && (s.buildings.launchpad || s.macro?.some((x) => x.modules.some((m) => m.type === d.host))));
    const line = { name: nameOf(c), seed: P.seed, ended: ended || 'time over', hours: S.tick / 60, at: hoursAt, moon: moon && { name: moon.name, radiusKm: Math.round(moon.radiusKm) }, planned, landing, costs, crises, negative, floating: pad ? isOcean(body, pad) : null, replay: back, waits: Object.fromEntries(Object.entries(waits).sort((a, b) => b[1] - a[1]).slice(0, 12)) };
    if (process.env.UZN_OUT) appendFileSync(process.env.UZN_OUT, `${JSON.stringify(line)}\n`);
    expect(negative).toBe(0);
    if (back !== null) expect(back).toBe(true);
  }, 600_000);
});
