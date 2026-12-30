/**
 * ASTEROİT-1 E: a mining run from an ordinary start. Nothing is given: no technology, stock, craft, orbit or deposit. The orders
 * are those a player has on the screen; the hours are the economy's. The ledger is read from the world, not from a label: what
 * left the ground of the stone, what lay in the hold, what came into the stores, and what the refinery then used of it.
 * AST_CASES picks cases (profile-style-people-seed), AST_DAYS the length, AST_OUT writes a line per run, AST_REPLAY replays the log.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deepScanCmd } from '../src/sim/advice';
import { validateCommand, type Command } from '../src/sim/commands';
import { isOcean } from '../src/sim/coords';
import { FIT } from '../src/sim/fits';
import { offers } from '../src/sim/missionFit';
import { hashState, replay, Session } from '../src/sim/session';
import { skyLevel } from '../src/sim/sky';
import { lodesAt, tonnesIn } from '../src/sim/spaceMining';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { watchBooks } from '../src/sim/stores';
import { familyName, rockClass } from '../src/sim/smallBodies';
import { clearRoom } from '../src/sim/yard';
import type { Material, Resource, VehicleStyle } from '../src/sim/types';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';

const sea: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };
const coast: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
/** `uiland` and `uisea`: the very world of the new-game screen for that seed (two peoples, meteors), as the touch run plays it. */
const ui = (habitat: 'terrestrial' | 'aquatic'): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'Öncüler', habitat, anatomy: { ...DEFAULT_SPECIES.anatomy, fins: habitat === 'aquatic' ? 2 : 0 } });
const PROFILES = { land: DEFAULT_SPECIES, sea, coast, uiland: ui('terrestrial'), uisea: ui('aquatic') };
const ALL = ['land-mek-500000-s0', 'coast-mek-500000-k6', 'land-biyo-500000-s3', 'sea-biyo-500000-k22'];
const cases = process.env.AST_CASES?.split(',') ?? ALL;

describe('ASTEROİT-1 natural mining runs', () => {
  for (const name of cases) it(name, () => {
    const [profile, kind, people, seed] = name.split('-') as [keyof typeof PROFILES, 'mek' | 'biyo', string, string];
    const style: VehicleStyle = kind === 'mek' ? 'mechanical' : 'biological';
    const session = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(PROFILES[profile]), ...(process.env.AST_OLD ? { richStones: false } : {}), demoAssets: false, homeworld: 'fitted', startPopulation: Number(people), vehicleStyle: style, ...(profile.startsWith('ui') ? { meteorsPerDay: 2 } : { stateCount: 1, meteorsPerDay: 0 }) });
    const S = session.state;
    const st = S.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = S.bodies.find((x) => x.id === col.bodyId)!;
    /** What the state has found of small bodies: the same list the sky screen shows. */
    const stones = () => S.bodies.filter((b) => b.kind === 'asteroid' && b.orbit?.parentId === body.id && skyLevel(st, b) >= 2);
    const moons = S.bodies.filter((b) => b.kind === 'moon' && b.orbit?.parentId === body.id);
    const at: Record<string, number> = {};
    const waits: Record<string, number> = {};
    const mark = (k: string, h: number) => void (at[k] ??= h);
    const wait = (m: string) => void (waits[m.replace(/[\d.,]+/g, '#')] = (waits[m.replace(/[\d.,]+/g, '#')] ?? 0) + 1);
    const judge = (cmd: Command) => validateCommand(S, { issuer: st.id, cmd });
    const can = (cmd: Command) => judge(cmd).ok;
    const send = (cmd: Command): boolean => {
      const v = judge(cmd);
      if (v.ok) session.submit({ issuer: st.id, cmd });
      else wait(v.reason);
      return v.ok;
    };
    const has = (t: string) => st.research!.done.includes(t);
    const base = { type: 'space' as const, bodyId: body.id };
    send({ type: 'research', op: 'focus', focus: 'space' });
    send({ type: 'research', op: 'prio', focus: 'space' });
    const need = [style === 'mechanical' ? 'B_SOLAR' : 'A_BIOMASS', 'C_ASTEROID', 'B_DEEP_SURVEY'];
    const place = (building: 'launchpad' | 'observatory' | 'workshop' | 'biolab' | 'storage', h: number) => {
      if (h % 12 || col.orders.some((o) => o.building === building)) return;
      const own = body.sectors.filter((s) => s.owner === st.id);
      const cmd = (sector: number): Command => ({ type: 'build', bodyId: body.id, sector, building });
      const to = own.find((s) => (building !== 'launchpad' || s.buildings.workshop || s.buildings.biolab) && can(cmd(s.index))) ?? own.find((s) => can(cmd(s.index)));
      if (to) send(cmd(to.index));
    };
    const book: { h: number; why: string; m: Material; t: number }[] = [];
    let h = 0;
    watchBooks((x, why, m, t) => { if (x === col) book.push({ h, why, m, t }); });
    let bp: number | null = null;
    let craft = 0;
    let crises = 0;
    let others = 0;
    let negative = 0;
    let ended = '';
    let least = 1;
    const trips: { h: number; t: number; cargo: Partial<Record<Material, number>> }[] = [];
    const ground: Record<string, number> = {};
    let stone: (typeof S.bodies)[number] | undefined;
    let hold: Partial<Record<Material, number>> = {};
    let made: { material: Material; h: number } | null = null;
    let note = '';
    const notes: string[] = [];
    /** Kilograms an hour of full power, of each ore it dug. */
    const lode: Record<string, number> = {};
    const tonnes = () => {
      const out: Record<string, number> = {};
      for (const q of stone!.sectors) for (const l of [q.surface, q.underground]) for (const [r, t] of Object.entries(l)) out[r] = (out[r] ?? 0) + t!;
      return out;
    };
    const max = 24 * Number(process.env.AST_DAYS ?? 120);
    const wanted = Number(process.env.AST_TRIPS ?? 2);
    const slow = { ms: 0, h: 0 };
    const heavy: [number, number, string][] = [];
    try {
      for (; h < max && !ended; h++) {
        const own = body.sectors.filter((s) => s.owner === st.id);
        if (h % 24 === 0) {
          for (const s of own) if (!col.zones.some((z) => z.from === s.index)) send({ type: 'zone', op: 'add', bodyId: body.id, from: s.index, to: s.index, kind: 'mixed', auto: 'full', budget: 20_000 });
          const next = need.find((t) => !has(t));
          if (next) send({ type: 'research', op: 'chain', tech: next } as Command);
        }
        if (h % 6 === 0) {
          for (const q of S.units) if (q.owner === st.id && q.bodyId === body.id && q.kind === 'scout' && !q.explore) { const cmd: Command = { type: 'explore', unitId: q.id, survey: true }; if (can(cmd)) send(cmd); }
          const deep = deepScanCmd(S, st, body);
          if (deep) send(deep);
        }
        for (const t of [...need, 'C_LAUNCH', 'C_ORBIT']) if (has(t)) mark(t, h);
        if (has('C_OBSERVATION') && !own.some((s) => s.buildings.observatory)) place('observatory', h);
        if (own.some((s) => s.buildings.observatory)) mark('observatory', h);
        // The moons of home first: a way cannot be reckoned while one is known but not measured. Then the stone.
        const dim = [...moons.filter((b) => [1, 2].includes(skyLevel(st, b))), ...stones().filter((b) => skyLevel(st, b) < 3)][0];
        if (dim && st.skyPlan?.target !== dim.id && h % 12 === 0) send({ type: 'observe', target: dim.id });
        if (stones().length) mark('stone found', h);
        stone ??= stones().find((b) => skyLevel(st, b) >= 3);
        if (stone && at['stone measured'] === undefined) {
          mark('stone measured', h);
          Object.assign(ground, tonnes());
        }
        const shop = style === 'mechanical' ? 'workshop' : 'biolab';
        if (has('C_LAUNCH') && !own.some((s) => s.buildings[shop])) place(shop, h);
        if (has('C_LAUNCH') && !own.some((s) => s.buildings.launchpad)) place('launchpad', h);
        if (own.some((s) => s.buildings.launchpad)) mark('launchpad', h);
        if (bp === null && stone && need.every(has) && h % 24 === 0) {
          // The mining screen: the miner whose tanks fit this stone.
          const hit = offers(S, st, body, style, stone).find((x) => x.t.id === 'sp_miner')!;
          // The screen says that a composite craft would be lighter and what it asks for: that is studied, and tried again.
          if (hit.locked && (hit.ability.loadT ?? 0) < 3 && !need.includes('B_MATERIALS') && !has('B_MATERIALS')) need.push('B_MATERIALS');
          if (hit.t.issues.length) wait(`design: ${hit.t.issues[0]}`);
          else if ((hit.ability.loadT ?? 0) < 1) wait(`design: ${JSON.stringify(hit.ability.loadT)} t home`);
          else {
            const id = st.vehicles?.nextId ?? 1;
            const t = hit.t;
            if (send({ type: 'vehicle', op: 'design', name: 'Madenci', cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: t.id, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) })) {
              bp = id;
              least = Math.max(1, Math.min(3, hit.ability.loadT!));
              at.loadT = hit.ability.loadT!;
              at.size = hit.size;
              mark('design', h);
            }
          }
        }
        const run = st.runs?.[0];
        if (bp !== null && !craft) {
          const ready = col.yard?.ready[0];
          if (!ready && !col.yard?.orders.length) {
            const q = own.find((s) => can({ ...base, op: 'build', sector: s.index, bp: bp! }));
            if (q) { send({ ...base, op: 'build', sector: q.index, bp }); mark('assembly', h); }
            else if (own[0]) send({ ...base, op: 'build', sector: (own.find((s) => s.buildings[shop]) ?? own[0]).index, bp });
          }
          const o = col.yard?.orders[0];
          if (o?.wait) wait(`yard: ${o.wait}`);
          if (h % 24 === 0 && o?.wait === 'montaj işçi bekliyor') send({ type: 'boostLabor', bodyId: body.id, job: style === 'mechanical' ? 'industry' : 'science', hours: 24 });
          // The material card of the craft: ask for what it lacks and nobody makes.
          if (h % 6 === 0) for (const [m, t] of Object.entries(o?.cost ?? {}) as [Material, number][]) if ((col.stock[m] ?? 0) < t && !(col.finals ?? []).some((f) => f.material === m)) send({ type: 'final', op: 'add', bodyId: body.id, material: m, count: t, prio: 2 });
          if (ready) {
            mark('assembled', h);
            if (send({ type: 'run', op: 'start', craft: ready.id, from: body.id, to: stone!.id, minT: least, repeat: true, ...(process.env.AST_ORE ? { res: process.env.AST_ORE as Resource } : {}) })) { craft = ready.id; mark('run', h); }
          }
        } else if (craft) {
          craft = run?.craft ?? craft;
          const u = S.units.find((q) => q.id === craft);
          const c = col.yard?.ready.find((q) => q.id === craft);
          if (u) mark('launched', h);
          if (u?.spaceflight?.landed && u.bodyId === stone!.id) mark('anchored', h);
          if (u?.craft?.work?.op === 'dig') {
            mark('digging', h);
            const w = u.craft.work;
            lode[w.res] ??= Math.round(10 * (lodesAt(S, st, stone!, u.spaceflight!.landed!.sector, u.spaceflight!.kit!.drill!.kgH).find((l) => l.res === w.res)?.kgH ?? 0)) / 10;
          }
          const cargo = (u ?? c)?.craft?.cargo;
          if (cargo && tonnesIn(cargo) > tonnesIn(hold)) hold = { ...cargo }; // at its fullest: unloading can take more than an hour
          if (run?.back) mark('homeward', h);
          if (run?.aboard !== undefined) mark('home', h);
          if (run && run.note !== note) {
            note = run.note ?? '';
            const say = `${h}: ${note.replace(/~?\d+ (sa|gün)/g, '#')}`;
            if (notes.at(-1)?.replace(/^\d+: /, '').replace(/\d+/g, '#') !== say.replace(/^\d+: /, '').replace(/\d+/g, '#')) notes.push(say);
          }
          if (run?.wait && run.note) {
            wait(`run: ${run.note}`);
            // The run says the store is full: another one is built.
            if (/yer yok/.test(run.note)) place('storage', h);
          }
          if (run?.note?.startsWith('itici') || c?.wait) mark('fuelling', h);
          if (!run) ended = `run over (${trips.length} trips)`;
          // After the first delivery: a standing product that takes what was brought.
          if (trips[0] && !made) {
            const got = Object.keys(trips[0].cargo) as Material[];
            const use: Partial<Record<Material, Material>> = { iron: 'steel', titanium: 'highAlloy', nickel: 'highAlloy', tungsten: 'highAlloy', silicon: 'semiconductor', copper: 'wire', aluminum: 'wire', carbon: 'composite', silicate: 'refractory', lithium: 'cell', magnesium: 'refractory' };
            const m = got.map((x) => use[x]).find(Boolean);
            const tech: Partial<Record<Material, string>> = { highAlloy: 'B_ALLOYS', composite: 'B_MATERIALS', semiconductor: 'B_MATERIALS', refractory: 'B_REFINING', cell: 'B_STORAGE' };
            const t = m && tech[m];
            if (t && !has(t)) { if (h % 24 === 0) send({ type: 'research', op: 'chain', tech: t } as Command); }
            else if (m && send({ type: 'final', op: 'add', bodyId: body.id, material: m, count: Number(process.env.AST_MAKE ?? 4), prio: 2 })) made = { material: m, h };
          }
        }
        // UZA1-08: from the ore of the stone to the electromagnetic launcher, by the same commands a player has.
        if (process.env.AST_DRIVER && trips[0]) {
          // The material card: the daily kits of the mines leave this much of the alloy alone.
          if (process.env.AST_KEEP !== '0' && !col.reserves?.highAlloy) send({ type: 'setTarget', bodyId: body.id, material: 'highAlloy', amount: 40, reserve: 40 });
          if (!has('C_DRIVER')) { if (h % 24 === 0) send({ type: 'research', op: 'chain', tech: 'C_DRIVER' } as Command); } else mark('C_DRIVER', h);
          if (h % 6 === 0) for (const [m, t] of Object.entries(FIT.get('massDriver')!.cost) as [Material, number][]) {
            if ((col.stock[m] ?? 0) >= t) mark(`driver ${m} ${t}`, h);
            else if (m !== 'silicate' && !(col.finals ?? []).some((f) => f.material === m)) send({ type: 'final', op: 'add', bodyId: body.id, material: m, count: t, prio: 1 });
          }
          const pads = own.flatMap((q) => (q.macro ?? []).flatMap((x) => x.modules.filter((m) => m.type === 'launchpad').map((m) => ({ q, x, m }))));
          if (pads.some((p) => p.m.fits?.includes('massDriver'))) { mark('massDriver', h); ended = 'launcher stands'; }
          else if (has('C_DRIVER') && h % 6 === 0) for (const p of pads) if (send({ type: 'complex', op: 'fit', bodyId: body.id, sector: p.q.index, complex: p.x.id, module: p.m.id, fit: 'massDriver' })) { mark('driver ordered', h); break; }
        }
        if (process.env.AST_DUMP && h === Number(process.env.AST_DUMP)) writeFileSync(process.env.AST_DUMP_TO!, JSON.stringify(S));
        const t0 = performance.now();
        for (const e of session.run(60)) {
          if (e.type === 'lifeCrisis' || e.type === 'colonyLost') crises++;
          // Other peoples dig on the same stone: theirs is counted apart.
          if (e.type === 'mineRun' && e.stateId !== st.id) { if (e.what === 'delivered' && e.body === stone?.id) others += e.t; }
          else if (e.type === 'mineRun') {
            if (e.what === 'delivered') { trips.push({ h, t: e.t, cargo: hold }); hold = {}; mark(`trip ${trips.length}`, h); }
            if (e.what === 'lost') ended = 'craft lost';
          }
        }
        const ms = performance.now() - t0;
        if (ms > slow.ms) Object.assign(slow, { ms: Math.round(ms), h, note: st.runs?.[0]?.note });
        if (ms > 400) heavy.push([h, Math.round(ms), st.runs?.[0]?.note ?? '']);
        if (Object.values(col.stock).some((v) => (v ?? 0) < 0) || col.food < 0 || col.liquid < 0) negative++;
        if (trips.length >= wanted && h > (at[`trip ${wanted}`] ?? 0) + 24 && (h > (at[`trip ${wanted}`] ?? 0) + 24 * 15 || (made && ((col.finals ?? []).every((f) => f.material !== made!.material))))) ended = `${trips.length} trips`;
      }
    } finally {
      watchBooks(null);
    }
    const left = stone ? tonnes() : {};
    const dug = Object.fromEntries(Object.keys(ground).map((r) => [r, ground[r]! - (left[r] ?? 0)]).filter(([, t]) => t));
    const inHold = S.units.find((u) => u.id === craft)?.craft?.cargo ?? col.yard?.ready.find((c) => c.id === craft)?.craft?.cargo ?? {};
    // What the craft of other peoples have aboard from this stone right now.
    const theirs = S.states.filter((x) => x.id !== st.id).flatMap((x) => (x.runs ?? []).filter((r) => r.to === stone?.id).map((r) => {
      const c = S.units.find((u) => u.id === r.craft)?.craft ?? (x.life?.colonies ?? []).flatMap((k) => k.yard?.ready ?? []).find((k) => k.id === r.craft)?.craft;
      return r.aboard ?? tonnesIn(c?.cargo);
    })).reduce((a, b) => a + b, 0);
    const first = trips[0];
    const ores = [...new Set(trips.flatMap((t) => Object.keys(t.cargo)))] as Material[];
    const after = first ? book.filter((b) => b.h >= first.h - 1) : [];
    const sum = (list: typeof book, m: Material, sign: number) => list.filter((b) => b.m === m && Math.sign(b.t) === sign).reduce<Record<string, number>>((a, b) => ({ ...a, [b.why]: (a[b.why] ?? 0) + b.t }), {});
    const back = process.env.AST_REPLAY ? hashState(replay(S.config, session.log, S.tick)) === session.hash() : null;
    const own = body.sectors.filter((s) => s.owner === st.id);
    const line = {
      name, ended: ended || 'time over', days: Math.round(S.tick / 144) / 10, at, floating: own.some((s) => s.buildings.launchpad && isOcean(body, s)),
      stone: stone && { name: stone.name, what: familyName(stone), rock: rockClass(stone.traits!), radiusKm: Math.round(stone.radiusKm), far: Math.round(stone.orbit!.radiusKm) },
      trips, dug, inHold, others, theirs, kgH: lode, delivered: trips.reduce<Record<string, number>>((a, t) => { for (const [m, x] of Object.entries(t.cargo)) a[m] = (a[m] ?? 0) + x!; return a; }, {}),
      ledger: Object.fromEntries(ores.map((m) => [m, { in: sum(after, m, 1), out: sum(after, m, -1), stock: col.stock[m] ?? 0 }])),
      product: made && { ...made, in: sum(after, made.material, 1) }, runLeft: st.runs?.[0], notes: notes.slice(-60), crises, negative, slowestHour: slow, heavyHours: heavy, population: own.reduce((a, s) => a + s.population, 0),
      stuck: col.yard?.orders[0] && { cost: col.yard.orders[0].cost, stock: Object.fromEntries(Object.keys(col.yard.orders[0].cost ?? {}).map((m) => [m, col.stock[m as Material] ?? 0])) }, replay: back,
      ...(process.env.AST_DRIVER ? { alloyBook: book.filter((x) => x.m === 'highAlloy' && x.t).map((x) => [x.h, x.why, x.t]), finals: col.finals, alloyStock: col.stock.highAlloy ?? 0 } : {}),
      stores: body.sectors.filter((s) => s.owner === st.id).map((s) => [s.index, clearRoom(st, body, col, s.index)]), orders: col.orders.map((o) => `${o.building}@${o.sector}`),
      waits: Object.fromEntries(Object.entries(waits).sort((a, b) => b[1] - a[1]).slice(0, 14)),
    };
    if (process.env.AST_OUT) appendFileSync(process.env.AST_OUT, `${JSON.stringify(line)}\n`);
    expect(negative).toBe(0);
    if (back !== null) expect(back).toBe(true);
    // The books close: what left the ground lies in a store or in the hold.
    if (!others && !theirs) for (const r of new Set([...Object.keys(dug), ...Object.keys(line.delivered)]) as Set<Resource>) expect((line.delivered[r] ?? 0) + (inHold[r] ?? 0), r).toBe(dug[r] ?? 0);
    const all = (c: object) => Object.values(c).reduce((a: number, b) => a + (b as number), 0);
    expect(all(line.delivered) + all(inHold) + others + theirs, 'tonnes of all peoples').toBe(all(dug));
  }, 900_000);
});
