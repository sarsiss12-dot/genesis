/**
 * ENDÜSTRİ-1/2: a natural long game on poor ground (nothing injected): one AI colony, DAYS days. Reserve of the start
 * body by resource at the start and the end, by-products, first days of the technologies, hours without a basic
 * stock, crises, negative or non-finite numbers, save round trip.
 * SCARCE=<permille> (CONTROLLED, not a natural game): every deposit of the start body is cut to that share first.
 * NONE=carbon,boron (CONTROLLED): no deposit of these on the start body at all, only the surroundings are left.
 * Usage: KIND=land POP=500000 SEED=t1-b ABUNDANCE=50 DAYS=365 OUT=x.json npx vitest run --config bench/vitest.config.ts bench/e1long.bench.ts
 */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { colonyFlows } from '../src/sim/life';
import { lastStep } from '../src/sim/economy';
import { PROCESS, qualityOf } from '../src/sim/processes';
import { findBody } from '../src/sim/orbit';
import { hasTech } from '../src/sim/research';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { PRODUCTS, RESOURCES, type Body } from '../src/sim/types';

const D = DEFAULT_SPECIES;
const KINDS: Record<string, SpeciesDesign> = {
  land: structuredClone(D),
  aquatic: { ...structuredClone(D), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...D.anatomy, fins: 2, legs: 0 } } as SpeciesDesign,
  boron: { ...structuredClone(D), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...D.anatomy, fins: 2 } } as SpeciesDesign,
};
const quality = (col: unknown) => (col as { quality?: unknown }).quality ?? Object.fromEntries(PRODUCTS.flatMap((m) => (Object.values(qualityOf(col as never, m)).every((v) => v === 1000) ? [] : [[m, qualityOf(col as never, m)]])));
const ground = (b: Body) => Object.fromEntries(RESOURCES.map((r) => [r, b.sectors.reduce((a, q) => a + (q.surface[r] ?? 0) + (q.underground[r] ?? 0), 0)]).filter(([, v]) => v));
it('long', () => {
  const e = process.env;
  const s = Session.fromConfig({ ...DEFAULT_CONFIG, seed: e.SEED ?? 't1-b', species: KINDS[e.KIND ?? 'land']!, demoAssets: false, homeworld: 'fitted', ...(process.env.STYLE ? { vehicleStyle: process.env.STYLE as 'biological' } : {}), startPopulation: Number(e.POP ?? 50000), mineralAbundance: Number(e.ABUNDANCE ?? 50) });
  const st = s.state.states[0]!;
  s.submit({ issuer: 'host', cmd: { type: 'setController', stateId: st.id, controller: 'ai' } });
  const col = st.life!.colonies[0]!;
  const b = findBody(s.state, col.bodyId)!;
  const scarce = Number(e.SCARCE ?? 1000);
  if (scarce !== 1000) for (const q of b.sectors) for (const m of [q.surface, q.underground]) for (const r of RESOURCES) if (r !== 'water' && m[r]) m[r] = Math.max(1, Math.round((m[r]! * scarce) / 1000));
  const none = (e.NONE ?? '').split(',').filter(Boolean) as (typeof RESOURCES)[number][];
  for (const q of b.sectors) for (const m of [q.surface, q.underground]) for (const r of none) delete m[r];
  const start = ground(b);
  const spent: Record<string, number> = {};
  const first: Record<string, number> = {};
  const side: Record<string, number> = {};
  const made: Record<string, number> = {};
  const empty: Record<string, number> = {};
  let crises = 0;
  let bad = 0;
  let impacts = 0;
  let mines = 0;
  const rows = [];
  const t0 = performance.now();
  const days = Number(e.DAYS ?? 365);
  for (let h = 1; h <= days * 24; h++) {
    for (let k = 0; k < 60; k++) for (const x of s.tick()) { if (/crisis|starv|famine/i.test(x.type)) crises++; if (/impact/i.test(x.type)) impacts++; }
    for (const t of ['B_RARE', 'B_SEPARATION', 'B_GEO_SURVEY', 'B_DEEP_SURVEY']) if (first[t] === undefined && hasTech(st, t)) first[t] = Math.floor(h / 24);
    const plan = lastStep(col)?.plan;
    for (const fp of plan?.facilities ?? []) for (const x of fp.batches) made[x.process] = (made[x.process] ?? 0) + x.n * (PROCESS.get(x.process)?.amount ?? 0);
    if (plan?.mines.some((m) => m.amount > 0)) mines++;
    for (const m of plan?.mines ?? []) for (const [r, t] of m.by ?? []) { side[r] = (side[r] ?? 0) + t; first.byproduct ??= Math.floor(h / 24); }
    for (const r of ['silicate', 'iron', 'carbon', 'copper', 'steel', 'wire'] as const) if (!(col.stock[r] ?? 0)) empty[r] = (empty[r] ?? 0) + 1;
    for (const v of Object.values(col.stock)) if (!Number.isFinite(v) || v! < 0) bad++;
    if (h % 24 === 0) for (const r of ['silicate', 'iron', 'carbon', 'copper'] as const) if (spent[r] === undefined && !b.sectors.some((q) => q.owner === st.id && (q.surface[r] ?? 0) > 0)) spent[r] = h / 24;
    if (h % (24 * 30) === 0) rows.push({ day: h / 24, people: b.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0), tiles: b.sectors.filter((q) => q.owner === st.id).length, mined: col.gross?.mined ?? 0, refined: col.gross?.refined ?? 0, assayed: st.assayed![String(b.id)]!.length, techs: st.research!.done.length, env: { ...col.gross?.env }, collectors: b.sectors.reduce((a, q) => a + (q.owner === st.id ? (q.buildings.collector ?? 0) : 0), 0), workers: colonyFlows(s.state, st, col).staffing });
  }
  const ms = performance.now() - t0;
  const end = ground(b);
  const again = loadSave(createSave(s.state, [])).state;
  const out = { kind: e.KIND ?? 'land', pop: Number(e.POP ?? 50000), seed: e.SEED ?? 't1-b', abundance: Number(e.ABUNDANCE ?? 50), days, ...(scarce !== 1000 ? { controlled: true, scarcePermille: scarce } : {}), ...(none.length ? { controlled: true, none } : {}), first, spentOwnSurface: spent, deepMines: b.sectors.reduce((a, q) => a + (q.owner === st.id ? (q.undergroundBuildings.mine ?? 0) : 0), 0), side, empty, crises, bad, impacts, hoursMining: mines, stock: col.stock, made, env: col.gross?.env, rework: col.gross?.rework ?? 0, heaps: b.sectors.filter((q) => q.heap).map((q) => ({ sector: q.index, own: q.owner === st.id, ...q.heap })), drawn: b.sectors.filter((q) => q.drawn).map((q) => ({ sector: q.index, ...q.drawn })), quality: quality(col), kits: col.kits, traits: b.traits, start, end, dug: Object.fromEntries(Object.keys(start).map((r) => [r, start[r]! - (end[r] ?? 0)]).filter(([, v]) => v)), mined: col.gross?.mined, rows, errors: validateState(s.state), sameAfterLoad: hashState(again) === hashState(s.state), msPerTick: ms / (days * 1440) };
  writeFileSync(e.OUT!, JSON.stringify(out, null, 1));
}, 1e9);
