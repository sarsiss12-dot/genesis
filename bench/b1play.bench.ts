/**
 * BİLİM-1 B/C: natural human starts that differ only in what the player wants of science (nothing given, no stock, no technology).
 * Every own tile is a mixed zone run by the automation; the player sets the aim and the precedence of one tree and takes
 * the proposal of the research screen whenever a team is free. `alloy`: "Önkoşulları sırala" for the light alloy in the first
 * hour and one order of 50 t of it. `switch`: planet for SWITCH days, then space. Written: milestones, points made and spent per
 * pool, crew hours and energy of the laboratories, what the colony has at 40/120/365 days, crises, negative stock.
 * Usage: KIND=land POP=50000 PLAY=planet,space,life SEEDS=s1,s2 DAYS=120 OUT=x.jsonl npx vitest run --config bench/vitest.config.ts bench/b1play.bench.ts
 */
import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { colonyFlows } from '../src/sim/life';
import { techPath } from '../src/sim/finals';
import { widthNeed } from '../src/sim/complexes';
import { findBody } from '../src/sim/orbit';
import { suggestResearch, TECH, teamsOf } from '../src/sim/research';
import { SCIENCE_POOLS } from '../src/sim/types';
import { labReport } from '../src/sim/researchPlan';
import { bottlenecks, idleTechs } from '../src/sim/researchNeeds';
import { rigless } from '../src/sim/rigs';
import { Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
const AIM: Record<string, 'planet' | 'space' | 'life' | null> = { planet: 'planet', space: 'space', life: 'life', alloy: null, even: null, switch: 'planet' };
it('play', () => {
  const e = process.env;
  const days = Number(e.DAYS ?? 40);
  for (const kind of (e.KIND ?? 'land').split(',')) for (const pop of (e.POP ?? '50000').split(',').map(Number)) for (const seed of (e.SEEDS ?? 's1').split(',')) for (const play of (e.PLAY ?? 'even').split(',')) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(KINDS[kind]!), demoAssets: false, homeworld: 'fitted', ...(e.STYLE ? { vehicleStyle: e.STYLE as 'biological' } : {}), ...(e.ABUNDANCE ? { mineralAbundance: Number(e.ABUNDANCE) } : {}), startPopulation: pop } as never);
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = findBody(s.state, col.bodyId)!;
    const send = (cmd: object): unknown => s.submit({ issuer: st.id, cmd } as never);
    const built = (): Record<string, number> => {
      const n: Record<string, number> = {};
      for (const q of body.sectors) if (q.owner === st.id) for (const src of [q.buildings, q.undergroundBuildings]) for (const [k, v] of Object.entries(src)) if (v) n[k] = (n[k] ?? 0) + v;
      return n;
    };
    const fits = (): Record<string, number> => {
      const n: Record<string, number> = {};
      for (const q of body.sectors) if (q.owner === st.id) for (const c of q.macro ?? []) for (const m of c.modules) for (const f of m.fits ?? []) n[f] = (n[f] ?? 0) + 1;
      return n;
    };
    const aim = (a: 'planet' | 'space' | 'life'): void => {
      send({ type: 'research', op: 'focus', focus: a });
      send({ type: 'research', op: 'prio', focus: a });
    };
    const start = AIM[play] ?? null;
    if (start) aim(start);
    if (play === 'alloy') {
      const way = techPath(st, ['B_ALLOYS']);
      way.forEach((t, k) => send({ type: 'research', op: k ? 'queue' : 'start', tech: t }));
      send({ type: 'final', op: 'add', bodyId: col.bodyId, material: 'alloy', count: 50 });
    }
    const tech: Record<string, number> = {};
    const known = new Set(st.research!.done);
    const mat: Record<string, number> = {};
    const had: Record<string, number> = {};
    const at: Record<string, unknown> = {};
    const events: Record<string, number> = {};
    const skyGain: Record<string, number> = {};
    const skyAt: [number, number, number][] = [];
    let crew = 0;
    let kwh = 0;
    let negative = 0;
    let hungry = 0;
    let dark = 0;
    let parallel = 0;
    let branches = 0;
    let busy = 0;
    let idleTeam = 0;
    for (let h = 1; h <= days * 24; h++) {
      const rs = st.research!;
      // The one thing a player does for the works: every own tile is a mixed zone run by the automation (ZONES=0: nothing is built).
      if (e.ZONES !== '0' && h % 24 === 1) for (const q of body.sectors) if (q.owner === st.id && !col.zones.some((z) => z.from === q.index)) send({ type: 'zone', bodyId: body.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20_000 });
      if (play === 'switch' && h === Number(e.SWITCH ?? 20) * 24) aim('space');
      for (let k = rs.projects.length; k < teamsOf(rs); k++) {
        const need = new Set([...widthNeed(s.state, st), ...bottlenecks(s.state, st, (c) => colonyFlows(s.state, st, c)).flatMap((b) => techPath(st, [b.tech]))]);
        const t = rs.queue.length ? null : suggestResearch(rs, rs.focus, labReport(s.state, st).rate, need, idleTechs(s.state, st), rigless(s.state, st));
        if (!t || h % 3 !== 1) break;
        send({ type: 'research', op: 'start', tech: t.id });
        s.tick();
        if (!rs.projects.some((p) => p.tech === t.id)) break;
      }
      while (Math.floor(s.state.tick / 60) < h) for (const x of s.tick()) if (x.type === 'bodyDetected' && x.stateId === st.id) {
        skyAt.push([h, x.bodyId, x.level]);
        for (const [p, v] of Object.entries(x.gain ?? {})) skyGain[p] = (skyGain[p] ?? 0) + v;
      } else if (x.type === 'lifeCrisis' || x.type === 'shortage' || x.type === 'colonyLost') events[x.type === 'lifeCrisis' ? x.kind : x.type] = (events[x.type === 'lifeCrisis' ? x.kind : x.type] ?? 0) + 1;
      for (const id of rs.done) if (!known.has(id)) {
        known.add(id);
        tech[id] = h;
      }
      const run = rs.projects.filter((p) => !p.paused);
      if (run.length) busy++;
      else idleTeam++;
      if (run.length > 1) parallel++;
      if (new Set(run.map((p) => TECH.get(p.tech)!.branch)).size > 1) branches++;
      for (const m of ['steel', 'components', 'alloy', 'ceramic', 'semicon', 'fuel'] as const) {
        const v = (col.stock as Record<string, number>)[m] ?? 0;
        if (mat[m] === undefined && v > (had[m] ?? 0) + 0 && had[m] !== undefined) mat[m] = h;
        had[m] = Math.max(had[m] ?? 0, v);
      }
      if (Object.values(col.stock).some((v) => (v ?? 0) < 0) || col.food < 0 || col.liquid < 0) negative++;
      if (h % 6 === 0) {
        const r = labReport(s.state, st);
        const f = colonyFlows(s.state, st, col);
        crew += f.jobs.science * 6;
        kwh += r.kw * 6;
        if (f.foodProd < f.foodUse) hungry += 6;
        if (col.powerAlert) dark += 6;
      }
      if (h === 10 * 24 || h === 20 * 24 || h === 40 * 24 || h === 120 * 24 || h === 365 * 24 || h === days * 24) {
        const f = colonyFlows(s.state, st, col);
        const trees: Record<string, number> = {};
        for (const id of rs.done) trees[TECH.get(id)!.tree] = (trees[TECH.get(id)!.tree] ?? 0) + 1;
        at[`d${h / 24}`] = {
          techs: rs.done.length, trees, pool: { ...rs.pool }, made: { ...rs.produced }, pop: f.population, food: f.foodProd - f.foodUse, build: built(), fits: fits(), stock: { ...col.stock },
          tiles: body.sectors.filter((q) => q.owner === st.id).length, vehicles: s.state.units.filter((u) => u.owner === st.id && u.kind !== 'scout').length,
          sky: Object.keys((st as { sky?: object }).sky ?? {}).length, seen: Object.values(st.sky ?? {}).reduce((a, x) => ((a[x.read ? 4 : x.level]!++), a), [0, 0, 0, 0, 0]), skyGain: { ...skyGain }, bytes: JSON.stringify(s.state).length,
          crew, kwh, hungry, dark, busy, parallel, branches, idleTeam, crises: { ...events },
        };
      }
    }
    // The books of the pools: what was made and found is in the pools or was paid; nothing is made twice.
    const rs = st.research!;
    const spent = Object.fromEntries(SCIENCE_POOLS.map((p) => [p, rs.done.filter((id) => tech[id]).reduce((a, id) => a + (TECH.get(id)!.cost[p] ?? 0), 0) + rs.projects.reduce((a, x) => a + x.paid[p], 0)]));
    appendFileSync(e.OUT!, `${JSON.stringify({ kind, pop, seed, play, style: e.STYLE ?? 'mechanical', abundance: Number(e.ABUNDANCE ?? 100), days, tech, mat, spent, skyAt, bodies: s.state.bodies.length, negative, events, at })}\n`);
  }
}, 3_600_000);
