/**
 * KOMPLEKS-2 natural flow: 3k / 50k / 500k starts of a land and an aquatic species, DAYS days, only by commands a
 * player has (automatic exploration, suggested research, outposts on neighbouring tiles, a mine target, one
 * automation zone per inhabited tile). Nothing is injected or edited. Written: the first hour of every step of
 * explore -> analyse -> discover -> claim -> mine -> refine, and people every ten days.
 * KOMPLEKS-2.1: ABUNDANCE=50|100|200 sets the start body's ore; KIND=land|aquatic|boron|deep runs one species (default: the first two).
 * Usage: POP=50000 OUT=bench/k2-flow-50000.json npx vitest run --config bench/vitest.config.ts bench/k2flow.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { hashState, Session } from '../src/sim/session';
import { BIOCHEM_SOLVENTS, DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { capacityOf, inSync } from '../src/sim/macro';
import { scienceRate } from '../src/sim/economy';
import { suggestResearch } from '../src/sim/research';
import { claimPreview } from '../src/sim/claim';
import { mineOptions } from '../src/sim/mining';
import { validateState } from '../src/persist/validate';
import { RESOURCES } from '../src/sim/types';

const pop = Number(process.env.POP ?? 50000);
const DAYS = Number(process.env.DAYS ?? 40);
const ABUNDANCE = process.env.ABUNDANCE ? Number(process.env.ABUNDANCE) : undefined;
const ALL: [string, SpeciesDesign][] = [
  ['land', { ...structuredClone(DEFAULT_SPECIES), name: 'Kara' }],
  ['aquatic', { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: BIOCHEM_SOLVENTS.silicon[0]!, habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } } as SpeciesDesign],
  ['boron', { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } } as SpeciesDesign],
  ['deep', { ...structuredClone(DEFAULT_SPECIES), name: 'Derin', biochem: 'carbonSilicon', solvent: 'formamide', habitat: 'subterranean', metabolism: 'chemotroph', diet: null } as SpeciesDesign],
];
const KINDS = process.env.KIND ? ALL.filter(([k]) => k === process.env.KIND) : ALL.slice(0, 2);

it(`natural flow ${pop}`, () => {
  const out = [];
  for (const [kind, species] of KINDS) {
    const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: 'k1-flow', species, demoAssets: false, homeworld: 'fitted', startPopulation: pop, ...(ABUNDANCE ? { mineralAbundance: ABUNDANCE } : {}) });
    const st = s.state.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = s.state.bodies.find((b) => b.id === col.bodyId)!;
    const key = String(body.id);
    const n = body.sectors.length;
    const own = () => body.sectors.filter((q) => q.owner === st.id);
    const people = () => own().reduce((a, q) => a + q.population, 0);
    const start = { tiles: own().length, known: st.known![key]!.length, assayed: st.assayed![key]!.length, found: Object.keys(st.found ?? {}) };
    const lived = own().filter((q) => q.population > 0).map((q) => q.index);
    const cmd = (c: Parameters<Session['submit']>[0]['cmd']) => s.submit({ issuer: st.id, cmd: c });
    for (const i of lived.slice(0, 6)) cmd({ type: 'zone', bodyId: body.id, op: 'add', from: i, to: i, kind: 'mixed', auto: 'full', budget: 2000 });
    const scout = s.state.units.find((u) => u.owner === st.id && u.kind === 'scout')!;
    cmd({ type: 'explore', unitId: scout.id, survey: true });
    const first: Record<string, number> = {};
    const mark = (k: string, on: boolean) => on && (first[k] ??= Math.floor(s.state.tick / 60));
    const finds: Record<string, number> = {};
    const seen: Record<string, number> = {};
    const rows = [{ day: 0, people: people(), tiles: start.tiles }];
    const claims: { sector: number; at: number; won?: boolean }[] = [];
    const targets: string[] = [];
    let minPeople = people();
    let mineTile: number | null = null;
    const t0 = performance.now();
    for (let h = 1; h <= DAYS * 24; h++) {
      const sug = h % 24 === 1 ? suggestResearch(st.research!, st.research!.focus, scienceRate(s.state, st)) : null;
      if (sug && !st.research!.projects.length) cmd({ type: 'research', op: 'start', tech: sug.id });
      // Outposts: one at a time, at most four, the neighbour with known ore first; after the third day.
      if (h % 24 === 12 && h > 72 && claims.length < 4 && !col.orders.some((o) => o.kind === 'claim')) {
        const near = body.sectors.filter((q) => q.owner === null && [1, n - 1].some((k) => body.sectors[(q.index + k) % n]!.owner === st.id) && claimPreview(s.state, st.id, body.id, q.index).ok);
        const ore = (i: number) => mineOptions(s.state, { ...st, assayed: st.assayed! }, body, i, 'surface').length + (st.assayed![key]!.includes(i) ? 1 : 0);
        const best = near.sort((a, b) => ore(b.index) - ore(a.index) || a.index - b.index)[0];
        if (best) {
          cmd({ type: 'claim', bodyId: body.id, sector: best.index });
          claims.push({ sector: best.index, at: h });
          mark('claimOrdered', true);
        }
      }
      // One mine complex works on the element with the lowest stock, by the player's choice, and falls back when it is done.
      if (h === 96) {
        const q = own().find((x) => x.macro?.some((c) => c.width > 0 && c.modules.some((m) => m.type === 'mine')) && mineOptions(s.state, st, body, x.index, 'surface').some((o) => !o.lock));
        const c = q?.macro!.find((x) => x.modules.some((m) => m.type === 'mine'));
        const o = q && mineOptions(s.state, st, body, q.index, 'surface').filter((x) => !x.lock).sort((a, b) => (col.stock[a.res] ?? 0) - (col.stock[b.res] ?? 0))[0];
        if (q && c && o) {
          mineTile = q.index;
          cmd({ type: 'complex', op: 'target', bodyId: body.id, sector: q.index, complex: c.id, res: o.res, fallback: true });
          targets.push(`s${q.index}: ${o.res} (${o.dist ? 'komşu' : 'kendi'} karo)`);
        }
      }
      for (let k = 0; k < 60; k++)
        for (const e of s.tick()) {
          if (/crisis|starv|famine/i.test(e.type) || e.type === 'commandRejected') seen[e.type] = (seen[e.type] ?? 0) + 1;
          if (e.type === 'claim' && e.stateId === st.id) {
            const c = claims.find((x) => x.sector === e.sector);
            if (c) c.won = e.won;
            mark('claimDone', e.won);
          }
        }
      minPeople = Math.min(minPeople, people());
      mark('explored', st.known![key]!.length > start.known);
      mark('analysed', st.assayed![key]!.length > start.assayed);
      for (const [r, f] of Object.entries(st.found ?? {})) if (!start.found.includes(r) && finds[r] === undefined) finds[r] = Math.floor(f!.tick / 60);
      mark('discovery', Object.keys(finds).length > 0);
      mark('mined', (col.gross?.mined ?? 0) > 0);
      mark('refined', (col.gross?.refined ?? 0) > 0);
      if (h % 240 === 0) rows.push({ day: h / 24, people: people(), tiles: own().length });
    }
    const ms = performance.now() - t0;
    const macro = own().flatMap((q) => q.macro ?? []);
    const ground = (l: 'surface' | 'underground') => body.sectors.reduce((a, q) => a + RESOURCES.reduce((x, r) => x + (q[l][r] ?? 0), 0), 0);
    out.push({ kind, pop, abundance: ABUNDANCE ?? 100, ground: [ground('surface'), ground('underground')], days: DAYS, start, firstHour: first, finds, claims, targets, mineTile, rows, minPeople, explored: st.known![key]!.length, analysed: st.assayed![key]!.length, tiles: own().length, of: n, gross: col.gross, complexes: macro.length, overLimit: macro.filter((c) => c.modules.length > Math.max(capacityOf(c), 0)).length, outOfSync: own().filter((q) => !inSync(q)).length, negativeStock: RESOURCES.filter((r) => (col.stock[r] ?? 0) < 0), events: seen, invalid: validateState(s.state), hash: hashState(s.state), ticksPerSecond: Math.round((DAYS * 1440 * 1000) / ms) });
  }
  writeFileSync(process.env.OUT ?? `bench/k2-flow-${pop}.json`, JSON.stringify(out, null, 1));
}, 1e9);
