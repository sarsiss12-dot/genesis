/**
 * UZAY-ARAÇ-1 E: the whole way into space from an ordinary start: no gift of technology, stock or craft. The orders are those a
 * player has; the hours are the economy's. UZN_CASES picks cases, UZN_OUT writes a line per run; UZN_TPL is what the pad cases build
 * (sp_probe, sp_orbit, sp_land, sp_return with its way home; sp_orbit gets the tanks the design screen offers for the moon if that is measured by then).
 */
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateCommand, type Command } from '../src/sim/commands';
import { isOcean } from '../src/sim/coords';
import { deepScanCmd } from '../src/sim/advice';
import { FIT } from '../src/sim/fits';
import { LAUNCHER, launcherIssue, type LaunchMethod } from '../src/sim/launchers';
import { homeSite, landingSite, planFor, returnOf } from '../src/sim/missionOrders';
import { flightEnvironment, flightOrbit, flightStatus } from '../src/sim/spaceflight';
import { bodyGm } from '../src/sim/physics';
import { hashState, replay, Session } from '../src/sim/session';
import { skyLevel } from '../src/sim/sky';
import { offers } from '../src/sim/missionFit';
import { spaceTemplates, type SpaceTemplateId } from '../src/sim/spaceDesign';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { watchBooks } from '../src/sim/stores';
import { parkingKm } from '../src/sim/transfer';
import type { Material, VehicleStyle } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const sea: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };
const coast: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
const PROFILES = { land: { species: DEFAULT_SPECIES, seed: 'c' }, sea: { species: sea, seed: 's2' }, coast: { species: coast, seed: 's2' } };
/** ASTEROİT-1: sp_home comes down on own ground, sp_return ends in the orbit of its home. */
const comesBack = (t: SpaceTemplateId): boolean => t === 'sp_return' || t === 'sp_home';
const TECHS = { mechanical: ['B_SOLAR'], biological: ['A_BIOMASS'] };
type Case = { profile: keyof typeof PROFILES; style: VehicleStyle; population: number; via: LaunchMethod };
const cases: Case[] = [];
for (const profile of ['land', 'sea', 'coast'] as const) for (const style of ['mechanical', 'biological'] as const) for (const population of [3_000, 50_000, 500_000]) cases.push({ profile, style, population, via: 'pad' });
for (const [style, via] of [['mechanical', 'ramp'], ['mechanical', 'rail'], ['biological', 'cata']] as const) for (const profile of ['land', 'sea', 'coast'] as const) cases.push({ profile, style, population: 500_000, via });
const nameOf = (c: Case) => `${c.profile}-${c.style === 'mechanical' ? 'mek' : 'biyo'}-${c.population}-${c.via}`;
const only = process.env.UZN_CASES?.split(',');
/** UZN_STAY: the probe stays in its parking orbit to the last day (stores, path and command of a long watch). */
const STAY = !!process.env.UZN_STAY;

describe('UZAY-ARAÇ-1 natural way into space', () => {
  for (const c of cases) if (!only || only.includes(nameOf(c))) it(nameOf(c), () => {
    const P = PROFILES[c.profile];
    const seed = process.env.UZN_SEED ?? P.seed;
    const session = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(P.species), demoAssets: false, homeworld: 'fitted', startPopulation: c.population, stateCount: 1, vehicleStyle: c.style, meteorsPerDay: 0 });
    const S = session.state;
    const st = S.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = S.bodies.find((x) => x.id === col.bodyId)!;
    const moon = S.bodies.filter((b) => b.orbit?.parentId === body.id).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0];
    const tpl: SpaceTemplateId = c.via === 'pad' ? ((process.env.UZN_TPL ?? 'sp_probe') as SpaceTemplateId) : 'sp_capsule';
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
    const need = [...TECHS[c.style], ...(c.via === 'rail' ? ['B_ALLOYS', 'B_SEPARATION'] : []), ...(d.fit ? [FIT.get(d.fit)!.tech] : []), ...(comesBack(tpl) ? ['B_MATERIALS', 'B_ALLOYS'] : []), 'C_ORBIT'];
    let crises = 0;
    let negative = 0;
    let bp: number | null = null;
    let planned: { dvKms: number; hours: number } | null = null;
    let landing: unknown = null;
    let ended = '';
    const stay: Record<string, unknown> & { minWh?: number } = {};
    const place = (building: 'launchpad' | 'observatory' | 'workshop' | 'biolab', h: number) => {
      if (h % 12 || col.orders.some((o) => o.building === building)) return;
      const own = body.sectors.filter((s) => s.owner === st.id);
      const cmd = (sector: number): Command => ({ type: 'build', bodyId: body.id, sector, building });
      const at = own.find((s) => (building !== 'launchpad' || s.buildings.workshop || s.buildings.biolab) && can(cmd(s.index))) ?? own.find((s) => can(cmd(s.index)));
      if (at) send(cmd(at.index));
      else if (own[0]) send(cmd(own[0].index));
    };
    /** UZN_FLOW=<material>: its tonnes by cause over the days between assembly and launch. */
    const flow: Record<string, number> = {};
    watchBooks((x, why, m, t) => {
      if (x === col && why === 'probe') costs[m] = (costs[m] ?? 0) + t;
      if (x === col && m === process.env.UZN_FLOW && hoursAt.assembled !== undefined && hoursAt.launched === undefined) flow[why] = (flow[why] ?? 0) + t;
    });
    try {
      const max = 24 * Number(process.env.UZN_DAYS ?? 120);
      for (let h = 0; h < max && !ended; h++) {
        const own = body.sectors.filter((s) => s.owner === st.id);
        if (h % 24 === 0) {
          for (const s of own) if (!col.zones.some((z) => z.from === s.index)) send({ type: 'zone', op: 'add', bodyId: body.id, from: s.index, to: s.index, kind: 'mixed', auto: 'full', budget: 20_000 });
          const next = need.find((t) => !has(t));
          if (next) send({ type: 'research', op: 'chain', tech: next } as Command);
        }
        const u = S.units.find((q) => q.spaceflight);
        const ready = col.yard?.ready[0];
        // What the panel advises every player: idle scouts look for ground and veins, idle rigs read the depths.
        if (h % 6 === 0) {
          for (const q of S.units) if (q.owner === st.id && q.bodyId === body.id && q.kind === 'scout' && !q.explore) { const cmd: Command = { type: 'explore', unitId: q.id, survey: true }; if (can(cmd)) send(cmd); }
          if (has('B_EXTRACTION') && !has('B_DEEP_SURVEY')) send({ type: 'research', op: 'chain', tech: 'B_DEEP_SURVEY' });
          const deep = deepScanCmd(S, st, body);
          if (deep) send(deep);
          // The material card: ask for what the craft lacks and nobody makes yet.
          if (c.via === 'rail') for (const [m, t] of [['highAlloy', 50], ['cell', 30], ['semiconductor', 20]] as const) {
            if (has(FIT.get('massDriver')!.tech) && (col.stock[m] ?? 0) < t && !(col.finals ?? []).some((o) => o.material === m)) send({ type: 'final', op: 'add', bodyId: body.id, material: m, count: t, prio: 2 });
          }
          if (tpl === 'sp_return') for (const [m, t] of Object.entries(col.yard?.orders[0]?.cost ?? {}) as [Material, number][]) {
            if ((col.stock[m] ?? 0) < t && !(col.finals ?? []).some((o) => o.material === m)) send({ type: 'final', op: 'add', bodyId: body.id, material: m, count: t, prio: 2 });
          }
          // Titanium hides in iron ore: a separator on a refinery takes it out (the material card names it).
          if (c.via === 'rail' && has('B_SEPARATION')) {
            const plants = body.sectors.filter((q) => q.owner === st.id).flatMap((q) => (q.macro ?? []).flatMap((x) => x.modules.filter((m) => m.type === 'refinery').map((m) => ({ q, x, m }))));
            const fitted = plants.filter((p) => p.m.fits?.includes('separator')).length;
            if (fitted < 2) for (const p of plants) if (!p.m.fits?.includes('separator') && send({ type: 'complex', op: 'fit', bodyId: body.id, sector: p.q.index, complex: p.x.id, module: p.m.id, fit: 'separator' })) break;
            if (fitted) mark('separator', h);
          }
          if ((col.stock.titanium ?? 0) > 0) mark('titanium', h);
          if ((col.stock.highAlloy ?? 0) > 0) mark('highAlloy', h);
        }
        for (const t of need) if (has(t)) mark(`tech ${t}`, h);
        if (has('C_LAUNCH')) mark('tech C_LAUNCH', h);
        if (has('C_OBSERVATION') && !own.some((s) => s.buildings.observatory)) place('observatory', h);
        if (own.some((s) => s.buildings.observatory)) mark('observatory', h);
        if (moon && skyLevel(st, moon) >= 2 && skyLevel(st, moon) < 3 && !st.skyPlan?.target) send({ type: 'observe', target: moon.id });
        if (h % 24 === 0 && u && moon && skyLevel(st, moon) < 3 && !crises) send({ type: 'boostLabor', bodyId: body.id, job: 'science', hours: 24 });
        if (moon && skyLevel(st, moon) >= 3) mark('moon measured', h);
        if (u) mark('launched', h);
        if (bp === null && has('C_LAUNCH') && need.every((t) => t === 'C_ORBIT' || has(t))) {
          const seen = moon && skyLevel(st, moon) >= 3 ? moon : null;
          const t = (tpl === 'sp_orbit' ? offers(S, st, body, c.style, seen).map((x) => x.t) : spaceTemplates(S, st, body, c.style)).find((x) => x.id === tpl)!;
          const id = st.vehicles?.nextId ?? 1;
          if (send({ type: 'vehicle', op: 'design', name: 'Sonda', cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) })) bp = id;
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
          // The panel's own remedy: people for the trade that is short, for a day at a time.
          if (h % 24 === 0 && col.yard?.orders[0]?.wait === 'montaj işçi bekliyor') send({ type: 'boostLabor', bodyId: body.id, job: c.style === 'mechanical' ? 'industry' : 'science', hours: 24 });
          if (col.yard?.orders[0]?.wait) wait(col.yard.orders[0].wait.replace(/\d+/g, '#'));
          if (ready) {
            mark('assembled', h);
            if (ready.wait) wait(ready.wait.replace(/[\d.,]+/g, '#'));
            if (pad && !ready.move && ready.sector !== pad.index) send({ ...base, op: 'move', craft: ready.id, sector: pad.index });
            else if (pad && !ready.move && !ready.launch) send({ ...base, op: 'launch', craft: ready.id, ...(c.via === 'pad' ? {} : { via: c.via }) });
          }
        }
        if (u && STAY) {
          // The probe that stays by its home: one height change, then its stores, path and answers until the last day.
          const s = u.spaceflight!;
          const o = s.ascentS === undefined && !s.impact ? flightOrbit(s, bodyGm(body)) : null;
          if (o && o.periapsisKm > body.radiusKm + body.atmosphereKm) mark('orbit', h);
          const raise: Command = { type: 'orbit', unitId: u.id, op: 'altitude', atTick: S.tick, altitudeKm: Math.round(u.altitudeKm + 115) };
          if (hoursAt.orbit !== undefined && !hoursAt.raise && can(raise) && send(raise)) mark('raise', h);
          stay.minWh = Math.min(stay.minWh ?? Infinity, s.powerWh ?? 0);
          if (s.result) stay.result = s.result;
          if (o && (h === 40 * 24 || h === max - 1)) stay[`day${Math.round(h / 24)}`] = {
            periKm: o.periapsisKm - body.radiusKm, apoKm: o.apoapsisKm === null ? null : o.apoapsisKm - body.radiusKm, speedKms: Math.hypot(s.velocity.x, s.velocity.y),
            fuelKg: s.fuelKg, powerWh: s.powerWh, status: flightStatus(s, flightEnvironment(body)), answers: can({ ...raise, altitudeKm: Math.round(u.altitudeKm + 40) } as Command),
          };
        } else if (u) {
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
            } else if (hoursAt.turnedBack !== undefined) { /* on its way home, below */
            } else if (u.bodyId === moon.id) {
              mark('moonOrbit', h);
              const site = landingSite(st, moon);
              if (site !== null && h > hoursAt.moonOrbit! + 4) {
                const p = planFor(S, st.id, u.id, { body: moon.id, op: 'land', altitudeKm: parkingKm(moon), sector: site });
                const back = p.ok && comesBack(tpl) ? returnOf(S, st, p.end, body) : null;
                if (back && !back.ok) mark('turnedBack', h); // the card says it would not come home from the ground: it goes home from the orbit
                else if (!p.ok) ended = `moon orbit, no landing: ${p.reason}`;
                else send({ type: 'orbit', op: 'mission', unitId: u.id, atTick: S.tick, nodes: p.nodes, goal: p.goal });
              }
            } else if (hoursAt.moonOrder !== undefined && u.bodyId === body.id && hoursAt.landed === undefined) ended = `mission ended: ${s.result?.outcome}`;
          }
          if (s.landed && u.bodyId !== body.id) {
            if (hoursAt.landed === undefined) landing = { ...s.landed, fuelKg: Math.round(s.fuelKg), result: s.result };
            mark('landed', h);
            if (!comesBack(tpl)) ended = 'landed on the moon';
          }
          // The craft that comes back: up from the moon into the orbit of its home, then down on an own tile.
          if (comesBack(tpl) && (hoursAt.landed ?? hoursAt.turnedBack) !== undefined && !s.mission && !s.burn) {
            if (s.landed && u.bodyId !== body.id) { if (!send({ type: 'orbit', op: 'liftoff', unitId: u.id, atTick: S.tick })) ended = 'on the moon, cannot rise'; else mark('rise', h); }
            else if (s.ascentS !== undefined) { /* still climbing */ }
            else if (s.landed) { mark('home', h); ended = 'landed at home again'; }
            else {
              const at = u.bodyId === body.id;
              // ASTEROİT-1: the mission screen lands at home straight out of the way back too (into the air, no orbit first); else as before.
              const down = { body: body.id, op: 'land', altitudeKm: parkingKm(body), sector: homeSite(st, s, body) ?? landingSite(st, body) ?? own[0]!.index } as const;
              const straight = planFor(S, st.id, u.id, down);
              const p = at || straight.ok ? straight : planFor(S, st.id, u.id, { body: body.id, op: 'orbit', altitudeKm: parkingKm(body) });
              if (!p.ok) ended = `${at ? 'home orbit' : 'on the moon'}, no way on: ${p.reason}`;
              else if (send({ type: 'orbit', op: 'mission', unitId: u.id, atTick: S.tick, maxKg: p.usedKg + 5, nodes: p.nodes, goal: p.goal })) { mark(at ? 'homeOrbit' : 'homeward', h); if (at) stay.fuelKg = Math.round(s.fuelKg); }
            }
          }
        }
        for (const e of session.run(60)) if (e.type === 'lifeCrisis' || e.type === 'colonyLost') crises++;
        if (Object.values(col.stock).some((v) => (v ?? 0) < 0) || col.food < 0 || col.liquid < 0) negative++;
      }
    } finally {
      watchBooks(null);
    }
    const back = process.env.UZN_REPLAY ? hashState(replay(S.config, session.log, S.tick)) === session.hash() : null;
    const pad = hoursAt.launcher === undefined ? null : body.sectors.find((s) => s.owner === st.id && (s.buildings.launchpad || s.macro?.some((x) => x.modules.some((m) => m.type === d.host))));
    const line = { name: nameOf(c), tpl, seed, ended: ended || 'time over', hours: S.tick / 60, at: hoursAt, moon: moon && { name: moon.name, radiusKm: Math.round(moon.radiusKm) }, planned, landing, costs, ...(STAY ? { stay } : {}), ...(process.env.UZN_FLOW ? { flow } : {}), ...(col.yard?.orders[0] ? { stuck: Object.fromEntries((Object.entries(col.yard.orders[0].cost ?? {}) as [Material, number][]).map(([m, t]) => [m, `${col.stock[m] ?? 0}/${t}`])), finals: col.finals } : {}), crises, negative, floating: pad ? isOcean(body, pad) : null, replay: back, waits: Object.fromEntries(Object.entries(waits).sort((a, b) => b[1] - a[1]).slice(0, 12)) };
    if (process.env.UZN_OUT) appendFileSync(process.env.UZN_OUT, `${JSON.stringify(line)}\n`);
    expect(negative).toBe(0);
    if (back !== null) expect(back).toBe(true);
  }, 600_000);
});
