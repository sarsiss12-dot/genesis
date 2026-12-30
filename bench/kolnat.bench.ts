/**
 * KOLONİ-1: settlements from an ordinary start. Nothing is given: no technology, stock, craft, people, map or deposit. The orders are
 * those a player has on the screen (one voyage order for each trip); the hours are the economy's.
 * KOL_CASES picks cases (profile-style-people-seed), KOL_PLAN the trips in order (settle, planet, supply, kit, post, mine; kit: one more
 * habitat to the settlement that stands), KOL_DAYS the length, KOL_AFTER the days it goes on after the last trip, KOL_OUT writes a line
 * per run, KOL_REPLAY replays the log, KOL_TECH names further research the trial asks for (a lighter hull), KOL_CLAIM asks for the
 * neighbouring tile of the settlement every day once its last kit stands, KOL_FLEET keeps a settlement on
 * another planet supplied for every window with as many ships as the screen says (lifeline.ts), at most so many; KOL_FOLLOW orders so many supply trips as soon as settlers for another planet are ordered (for the same window).
 */
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aiClaim, claimCost, thinOre } from '../src/sim/claim';
import { isAssayed } from '../src/sim/economy';
import { lodesAt } from '../src/sim/spaceMining';
import { handOf, pairs, watchBooks } from '../src/sim/stores';
import { lifelineOf } from '../src/sim/lifeline';
import { deepScanCmd } from '../src/sim/advice';
import { campRoom, campsOf } from '../src/sim/camps';
import { validateCommand, type Command } from '../src/sim/commands';
import { habitatOf, kitOfStyle, sites, targetIssue } from '../src/sim/habitat';
import { daysLeft, supplyOf } from '../src/sim/larders';
import { colonyFlows, colonyOf } from '../src/sim/life';
import { landingSite } from '../src/sim/missionOrders';
import { offers } from '../src/sim/missionFit';
import { hashState, replay, Session } from '../src/sim/session';
import { skyLevel } from '../src/sim/sky';
import { skyReport } from '../src/sim/skyReport';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { FERRY, ferryFor, usualTrip, type Job, type VoyageLoad } from '../src/sim/voyages';
import { DEFAULT_CONFIG } from '../src/sim/worldgen';
import type { Body, Material, VehicleStyle } from '../src/sim/types';
import { validateState } from '../src/persist/validate';

const sea: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Su', biochem: 'silicon', solvent: 'methane', habitat: 'aquatic', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2, legs: 0 } };
const coast: SpeciesDesign = { ...structuredClone(DEFAULT_SPECIES), name: 'Bor', biochem: 'boron', solvent: 'ammonia', habitat: 'amphibious', anatomy: { ...DEFAULT_SPECIES.anatomy, fins: 2 } };
const ui = (habitat: 'terrestrial' | 'aquatic'): SpeciesDesign => ({ ...structuredClone(DEFAULT_SPECIES), name: 'Öncüler', habitat, anatomy: { ...DEFAULT_SPECIES.anatomy, fins: habitat === 'aquatic' ? 2 : 0 } });
const PROFILES = { land: DEFAULT_SPECIES, sea, coast, uiland: ui('terrestrial'), uisea: ui('aquatic') };
const e = process.env;
const cases = e.KOL_CASES?.split(',') ?? ['land-mek-500000-s0', 'land-biyo-500000-s3'];
type Step = 'land' | 'orbit' | 'settle' | 'planet' | 'supply' | 'kit' | 'post' | 'mine';
/** `none`: the same player and world without any voyage (a control run). */
const plan = (e.KOL_PLAN === 'none' ? [] : e.KOL_PLAN?.split(',') ?? ['settle', 'supply']) as Step[];

describe('KOLONİ-1 natural settlements', () => {
  for (const name of cases) it(name, () => {
    const [profile, kind, people, seed] = name.split('-') as [keyof typeof PROFILES, 'mek' | 'biyo', string, string];
    const style: VehicleStyle = kind === 'mek' ? 'mechanical' : 'biological';
    const session = Session.fromConfig({ ...DEFAULT_CONFIG, seed, species: structuredClone(PROFILES[profile]), demoAssets: false, homeworld: 'fitted', startPopulation: Number(people), vehicleStyle: style, ...(profile.startsWith('ui') ? {} : { stateCount: 1, meteorsPerDay: 0 }) });
    const S = session.state;
    const st = S.states[0]!;
    const col = st.life!.colonies[0]!;
    const body = S.bodies.find((x) => x.id === col.bodyId)!;
    const at: Record<string, number> = {};
    const waits: Record<string, number> = {};
    const mark = (k: string, hour: number) => void (at[k] ??= hour);
    const wait = (m: string) => void (waits[m.replace(/[\d.,]+/g, '#')] = (waits[m.replace(/[\d.,]+/g, '#')] ?? 0) + 1);
    const judge = (cmd: Command) => validateCommand(S, { issuer: st.id, cmd });
    const send = (cmd: Command): boolean => {
      const v = judge(cmd);
      if (v.ok) session.submit({ issuer: st.id, cmd });
      else wait(v.reason);
      return v.ok;
    };
    const has = (t: string) => st.research!.done.includes(t);
    send({ type: 'research', op: 'focus', focus: 'space' });
    send({ type: 'research', op: 'prio', focus: 'space' });
    const need = [style === 'mechanical' ? 'B_SOLAR' : 'A_BIOMASS', 'C_ORBIT', ...(plan.some((x) => x === 'settle' || x === 'planet') ? ['A_EXOBIO', 'C_ASTRONOMY'] : []), ...(plan.some((x) => x === 'post' || x === 'mine') ? ['C_ASTEROID', 'B_DEEP_SURVEY'] : []), ...(e.KOL_TECH?.split(',') ?? [])];
    const place = (building: 'launchpad' | 'observatory' | 'workshop' | 'biolab' | 'storage', hour: number, pad = false) => {
      if (hour % 12 || col.orders.some((o) => o.building === building)) return;
      const own = body.sectors.filter((s) => s.owner === st.id);
      const cmd = (sector: number): Command => ({ type: 'build', bodyId: body.id, sector, building });
      const to = own.find((s) => pad && s.buildings.launchpad && judge(cmd(s.index)).ok) ?? own.find((s) => (building === 'storage' ? s.buildings.refinery || s.buildings.workshop : building !== 'launchpad' || s.buildings.workshop || s.buildings.biolab) && judge(cmd(s.index)).ok) ?? own.find((s) => judge(cmd(s.index)).ok);
      if (to) send(cmd(to.index));
    };
    const books: Record<string, number> = {};
    watchBooks((x, why, m, t) => { if (x !== col && t) books[`${x.bodyId} ${why} ${m}`] = (books[`${x.bodyId} ${why} ${m}`] ?? 0) + t; });
    const near = (b: Body) => b.orbit?.parentId === body.id;
    const others = S.bodies.filter((b) => b.kind === 'planet' && b.id !== body.id && b.orbit?.parentId === body.orbit?.parentId);
    let step = 0;
    let to: Body | null = null;
    let follow: { to: Body; left: number; bp: number | null; load: VoyageLoad | null; goods?: VoyageLoad } | null = null;
    /** The tile the next voyage is aimed at, when the player chose one. */
    let aim: number | undefined;
    /** Days on which the ship that stands ready was said to be too heavy for the way. */
    let short = 0;
    const redo: Command[] = [];
    /** Days a ready ship waited for its cargo. */
    const dry = new Map<number, number>();
    const ahead: unknown[] = [];
    const far: string[] = [];
    const seen = new Map<number, string>();
    let want = 0;
    let grown = 0;
    let bp: number | null = null;
    let sent = false;
    let ended = '';
    let doneAt = 0;
    let crises = 0;
    let negative = 0;
    let slow = 0;
    let lastNote = '';
    const notes: string[] = [];
    const kept: string[] = [];
    const trips: Record<string, unknown>[] = [];
    const life: unknown[] = [];
    /** Ships a player reads off the screen: those that bring what is still short with this trip. */
    const fleet = Number(e.KOL_FLEET ?? 0);
    const reads: unknown[] = [];
    const ships = (h: number, b: Body, kind2: Job, trip: Exclude<ReturnType<typeof usualTrip>, string>): number => {
      const l = lifelineOf(S, st, body, b, style, { job: kind2, ...trip });
      const by = l.each ?? { food: 800, liquid: 300 };
      const n = Math.min(fleet, Math.ceil(Math.max(l.lack.food / Math.max(1, by.food), l.lack.liquid / Math.max(1, by.liquid), l.care.lack / Math.max(1, l.care.each))) + (kind2 === 'supply' ? 1 : 0));
      reads.push({ h, job: kind2, waitD: Math.round(trip.fit.waitH / 24), wayD: Math.round(trip.fit.hours / 24), load: trip.load, stock: l.stock, lasts: l.lasts && Math.round(l.lasts), next: l.next && [Math.round(l.next.goD), Math.round(l.next.arriveD), l.next.load], gap: l.gap && Math.round(l.gap), lack: l.lack, care: l.care, ships: n });
      return n;
    };
    const minded = (b: Body) => habitatOf(S, st, b, style).fit;
    const target = (job: Step): Body | null => {
      if (job === 'supply' || job === 'kit') return S.bodies.find((b) => b.id !== body.id && colonyOf(st, b.id) && campsOf(b, st.id)?.room) ?? null;
      const all = S.bodies.filter((b) => b.id !== body.id && b.kind !== 'star' && !targetIssue(st, b, job === 'post' || job === 'mine' ? 'post' : 'settle'));
      if (job === 'settle' || job === 'land') return all.filter((b) => near(b) && ['open', 'closed'].includes(minded(b))).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0] ?? null;
      if (job === 'planet' || job === 'orbit') return all.filter((b) => others.includes(b) && ['open', 'closed'].includes(minded(b))).sort((a, b) => Number(minded(b) === 'open') - Number(minded(a) === 'open') || a.orbit!.radiusKm - b.orbit!.radiusKm)[Math.floor(session.state.tick / 1440 / 2) % Math.max(1, all.filter((b) => others.includes(b)).length)] ?? null;
      if (job === 'mine') return S.bodies.find((b) => b.sectors.some((q) => q.owner === st.id && q.camp?.part === kitOfStyle(style, 'post'))) ?? null;
      return all.filter((b) => b.family === 'captured' && near(b)).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0] ?? all.filter(near).sort((a, b) => a.orbit!.radiusKm - b.orbit!.radiusKm)[0] ?? null;
    };
    const max = 24 * Number(e.KOL_DAYS ?? 120);
    const after = 24 * Number(e.KOL_AFTER ?? 5);
    try {
      for (let h = 0; h < max && !ended; h++) {
        if (e.KOL_DUMP && h === max - 1) appendFileSync(e.KOL_DUMP, JSON.stringify(S));
        const own = body.sectors.filter((s) => s.owner === st.id);
        if (h % 24 === 0) {
          for (const s of own) if (!col.zones.some((z) => z.from === s.index)) send({ type: 'zone', op: 'add', bodyId: body.id, from: s.index, to: s.index, kind: 'mixed', auto: 'full', budget: 20_000 });
          const next = need.find((t) => !has(t));
          if (next) send({ type: 'research', op: 'chain', tech: next } as Command);
        }
        // Years go by: before a basic ore runs out at home the player takes the next tile that shows some.
        if (h % 120 === 0) {
          const thin = thinOre(S, st, col);
          const next = thin.length ? aiClaim(S, st, col, colonyFlows(S, st, col), thin) : null;
          if (next && send({ type: 'claim', bodyId: body.id, sector: next.sector })) grown++;
        }
        // More is eaten than grows: more land, before the stock is gone (automation builds the farms there).
        if (fleet && h % 120 === 0 && !col.orders.some((o) => o.kind === 'claim')) {
          const f = colonyFlows(S, st, col);
          if (f.foodProd < f.foodUse * 1.05) { const i = body.sectors.findIndex((q) => q.owner !== st.id && judge({ type: 'claim', bodyId: body.id, sector: q.index }).ok); if (i >= 0 && send({ type: 'claim', bodyId: body.id, sector: i })) grown++; }
        }
        if (h % 6 === 0) {
          for (const q of S.units) if (q.owner === st.id && q.bodyId === body.id && q.kind === 'scout' && !q.explore) { const cmd: Command = { type: 'explore', unitId: q.id, survey: true }; if (judge(cmd).ok) send(cmd); }
          const deep = deepScanCmd(S, st, body);
          if (deep) send(deep);
        }
        for (const t of [...need, 'C_LAUNCH']) if (has(t)) mark(t, h);
        if (has('C_OBSERVATION') && !own.some((s) => s.buildings.observatory)) place('observatory', h);
        // Looking: the moons of home, the stones, then the other planets; each until its orbit is measured and its light read.
        const step2 = (b: Body) => skyLevel(st, b) < 3 || (has('C_ASTRONOMY') && !st.sky?.[String(b.id)]?.read && b.kind !== 'asteroid');
        if (own.some((s) => s.buildings.observatory)) mark('observatory', h);
        const dim = S.bodies.filter((b) => b.kind !== 'star' && b.id !== body.id && skyLevel(st, b) >= 1 && step2(b)).sort((a, b) => Number(near(b)) - Number(near(a)) || a.id - b.id)[0];
        if (dim && st.skyPlan?.target !== dim.id && h % 12 === 0) send({ type: 'observe', target: dim.id });
        // A dark observatory: whoever sees that on the sky screen gives it current before the mines, and gives it back once the target is measured.
        if (h % 24 === 0 && own.some((q) => q.buildings.observatory)) {
          const dark = skyReport(S, st).sites.every((q) => q.halt === 'power');
          const lit = col.powerOrder[0] === 'lab';
          if (!lit && dark && !to) send({ type: 'setPowerOrder', bodyId: body.id, order: ['lab', 'mine', 'refinery', 'workshop', 'launchpad'] });
          else if (lit && to) send({ type: 'setPowerOrder', bodyId: body.id, order: ['mine', 'refinery', 'workshop', 'launchpad', 'lab'] });
        }
        if (e.KOL_SKY && h % 120 === 0) notes.push(`${h}: sky ${dim?.name} plan ${JSON.stringify(st.skyPlan)} ${JSON.stringify(skyReport(S, st))}`.slice(0, 1500));
        const shop = style === 'mechanical' ? 'workshop' : 'biolab';
        if (has('C_LAUNCH') && !own.some((s) => s.buildings[shop])) place(shop, h);
        if (has('C_LAUNCH') && !own.some((s) => s.buildings.launchpad)) place('launchpad', h);
        if (own.some((s) => s.buildings.launchpad)) mark('launchpad', h);
        const job = plan[step];
        // What the note of the voyage says: less load. The ship that stands ready is kept; what was to be brought comes with the supplies.
        {
          for (const cmd of [...redo]) if (judge(cmd).ok && send(cmd)) {
            notes.push(`${h}: * yeni yükle: ${JSON.stringify({ job: (cmd as { job: Job }).job, food: (cmd as VoyageLoad).food, liquid: (cmd as VoyageLoad).liquid, cargo: (cmd as VoyageLoad).cargo })}`);
            redo.splice(redo.indexOf(cmd), 1);
          }
          // A ship that stands ready and waits for a part nobody can make now goes without it, before the window is over.
          if (h % 24 === 0) for (const x of st.voyages ?? []) if (x.job !== 'orbit' && x.job !== 'land' && x.craft !== undefined && !x.away && col.yard?.ready.some((c) => c.id === x.craft) && /malzeme bekleniyor/.test(x.note ?? '') && Object.keys(x.cargo).length) {
            const n = (dry.get(x.id) ?? 0) + 1;
            dry.set(x.id, n);
            // To another planet the ship stands there for months anyhow: it keeps waiting for the part its kit needs.
            if (n < (near(S.bodies.find((b) => b.id === x.to)!) ? 5 : 75) || !send({ type: 'voyage', op: 'cancel', voyage: x.id })) continue;
            redo.push({ type: 'voyage', op: 'start', job: x.job, from: x.from, to: x.to, bp: x.bp, craft: x.craft, folk: x.folk, food: x.food, liquid: x.liquid, cargo: {}, risk: true });
          }
          const v = st.voyages?.find((x) => x.job === 'settle' && x.craft !== undefined && !x.away);
          if (v && h % 24 === 0 && /itici payı çok az|yük bölmesi|itici yetmiyor/.test(v.note ?? '')) short++;
          if (v && h % 24 === 0 && short >= 15 && v.food + v.liquid > 0) {
            short = 0;
            const load = v.food > 200 ? { folk: v.folk, food: 200, liquid: 50, cargo: {} } : { folk: v.folk, food: 0, liquid: 0, cargo: {} };
            if (send({ type: 'voyage', op: 'cancel', voyage: v.id })) {
              // What is aboard is carried back into the stores first; then the same ship is sent with less.
              redo.push({ type: 'voyage', op: 'start', job: 'settle', from: body.id, to: v.to, bp: v.bp, craft: v.craft!, ...load, risk: true });
              Object.assign(trips.at(-1)!, { load });
            }
          }
        }
        if (!job) { doneAt ||= h; if (h >= doneAt + after) ended = 'plan done'; }
        else if (!sent && own.some((s) => s.buildings.launchpad) && need.every(has) && h % (job === 'supply' && follow ? 240 : 24) === 0) {
          to = target(job);
          const kind2: Job = job === 'planet' || job === 'kit' ? 'settle' : job === 'mine' ? 'post' : job;
          if (!to) wait(`${job}: no target known: ${S.bodies.filter((b) => b.id !== body.id && b.kind !== 'star' && b.kind !== 'asteroid').map((b) => `${b.name} L${skyLevel(st, b)}${st.sky?.[String(b.id)]?.read ? 'r' : ''}`).join(' ')}`.replace(/L(\d)/g, (_, x) => 'L' + 'abcde'[Number(x)]));
          else if (job !== 'mine' && landingSite(st, to) === null) wait(`${job}: ground of ${to.kind} not seen`);
          else if (job === 'mine') {
            if (bp === null) {
              const hit = offers(S, st, body, style, to).find((x) => x.t.id === 'sp_miner');
              if (!hit || hit.t.issues.length || (hit.ability.loadT ?? 0) < 1) wait(`mine: ${hit?.t.issues[0] ?? hit?.ability.loadT ?? 'no miner'}`);
              else {
                const id = st.vehicles!.nextId;
                if (send({ type: 'vehicle', op: 'design', name: 'Madenci', cls: 'space', role: 'scout', parts: { ...hit.t.parts }, ...(hit.t.mats ? { mats: { ...hit.t.mats } } : {}), tpl: hit.t.id, pieces: structuredClone(hit.t.pieces!) })) bp = id;
              }
            }
          } else {
            // A landing probe reads one tile: the most promising one nobody has read. The second kit goes where silicate was read, if anywhere.
            if (bp === null) {
              const open = sites(S, st, to, kitOfStyle(style, 'home'));
              aim = job === 'land' ? open.find((q) => !isAssayed(st, to!.id, q.sector))?.sector : undefined;
            }
            const trip = usualTrip(S, st, body, to, kind2, style, aim);
            const { fit, load } = typeof trip === 'string' ? { fit: trip, load: null } : trip;
            if (typeof fit === 'string') wait(`${job} ${to.name}: ${fit}`);
            // A supply trip goes when something is really needed there: rations eaten, goods an order waits for.
            else if (job === 'supply' && load!.food < 100 && !Object.values(load!.cargo).some((t) => t! > 1)) wait('supply: nothing needed yet');
            // Between planets the hold is packed for the window: whoever orders half a year ahead packs what was missing half a year ago.
            else if (job === 'supply' && !near(to) && fit.waitH > 60 * 24) wait('supply: the window is more than two months off');
            else if (bp === null) {
              const id = st.vehicles?.nextId ?? 1;
              if (send({ type: 'vehicle', op: 'design', name: `${FERRY[kind2]} ${fit.size}.${step}`, cls: 'space', role: 'scout', parts: { ...fit.t.parts }, ...(fit.t.mats ? { mats: { ...fit.t.mats } } : {}), tpl: fit.t.id, ...(fit.t.pieces ? { pieces: structuredClone(fit.t.pieces) } : {}) })) {
                bp = id;
              if (fleet && job === 'planet') want = ships(h, to, 'settle', { fit, load: load! });
              trips.push({ job, to: to.name, kind: to.kind, fit: minded(to), size: fit.size, hours: Math.round(fit.hours), load, ordered: h, sites: sites(S, st, to, kitOfStyle(style, kind2 === 'post' ? 'post' : 'home')).length });
              }
            }
          }
        } else if (!sent && bp !== null && to && job !== 'mine') {
          const kind2: Job = job === 'planet' || job === 'kit' ? 'settle' : (job as Job);
          if (send({ type: 'voyage', op: 'start', job: kind2, from: body.id, to: to.id, bp, ...(aim === undefined ? {} : { sector: aim }), ...(trips.at(-1)!.load as VoyageLoad), risk: true })) { sent = true; if (job === 'planet') follow = { to, left: fleet ? want : Number(e.KOL_FOLLOW ?? 0), bp: null, load: null }; }
          else if (h % 48 === 47) bp = null;
        } else if (!sent && bp !== null && to) {
          const ready = col.yard?.ready.find((c) => c.craft?.bp === bp);
          const order = col.yard?.orders.find((o) => o.craft?.bp === bp);
          if (!ready && !order) { const q = own.find((s) => judge({ type: 'space', bodyId: body.id, op: 'build', sector: s.index, bp: bp! }).ok) ?? own[0]!; send({ type: 'space', bodyId: body.id, op: 'build', sector: q.index, bp }); }
          if (h % 6 === 0) for (const [m, t] of Object.entries(order?.cost ?? {}) as [Material, number][]) if ((col.stock[m] ?? 0) < t && !(col.finals ?? []).some((f) => f.material === m)) send({ type: 'final', op: 'add', bodyId: body.id, material: m, count: t });
          if (ready && send({ type: 'run', op: 'start', craft: ready.id, from: body.id, to: to.id, minT: 1 })) { sent = true; trips.push({ job, to: to.name, kind: to.kind, ordered: h }); }
        }
        // The plan is done and people live on a moon: they go on being supplied, and what the neighbouring tile costs is brought, a hold at a time.
        if (fleet && !job && !follow) { const b = target('supply'); if (b && near(b)) follow = { to: b, left: 0, bp: null, load: null }; }
        // Food comes before building material: ships waiting with that on the pad are no reason to let the larder run dry.
        const hungry = !!fleet && !!follow && near(follow.to) && h % 24 === 0 && !st.voyages?.some((v) => v.job === 'supply' && v.food > 0) && (lifelineOf(S, st, body, follow.to, style, null).lasts ?? 999) < 90 && !!colonyOf(st, follow.to.id);
        if (hungry && follow?.goods) follow = { to: follow.to, left: 0, bp: null, load: null };
        if (fleet && follow && !follow.left && near(follow.to) && h % 24 === 0 && (hungry || !st.voyages?.some((v) => v.job === 'supply'))) {
          const b: Body = follow.to;
          const far2 = colonyOf(st, b.id);
          const life = lifelineOf(S, st, body, b, style, null);
          const lacks = far2 && e.KOL_CLAIM && b.sectors.filter((q) => q.owner === st.id).length === 1 && b.sectors.reduce((a, q) => a + (q.owner === st.id && q.camp ? campRoom(q.camp) : 0), 0) >= 150
            ? pairs(claimCost(S, st.id)).filter(([m, t]) => handOf(far2, m) < t && !b.sectors.some((q) => q.owner === st.id && q.camp?.dig === m)).map(([m, t]) => [m, Math.ceil(t - handOf(far2, m))] as const) : [];
          const tonnes = lacks.reduce((a, [, t]) => a + t, 0);
          const trip = far2 ? usualTrip(S, st, body, b, 'supply', style) : 'no one there';
          if (typeof trip === 'string') wait(`supply: ${trip}`);
          else if ((life.lasts ?? 0) < 120 && trip.load.food + trip.load.liquid > 100) follow = { to: b, left: 1, bp: null, load: null };
          else if (tonnes > 0) {
            for (const hold of [10, 8, 6, 4]) {
              const n = Math.min(fleet, Math.ceil(tonnes / hold));
              const cargo = Object.fromEntries(lacks.map(([m, t]) => [m, Math.min(Math.ceil(t / n), Math.max(1, Math.floor((hold * t) / tonnes)))]));
              const goods: VoyageLoad = { folk: 0, food: 0, liquid: 0, cargo };
              if (typeof ferryFor(S, st, body, b, 'supply', style, goods) === 'string') continue;
              follow = { to: b, left: n, bp: null, load: null, goods };
              break;
            }
          }
        }
        // The next window: a look at the screen every ten days, and the ships it names ordered four months ahead.
        if (fleet && follow && !follow.left && !near(follow.to) && h % 240 === 0 && colonyOf(st, follow.to.id) && !st.voyages?.some((v) => v.job === 'supply')) {
          const trip = usualTrip(S, st, body, follow.to, 'supply', style);
          if (typeof trip === 'string') wait(`fleet: ${trip}`);
          else if (!trip.load.food && !trip.load.liquid && !pairs(trip.load.cargo).length) wait('fleet: nothing is short until the window after this one');
          else if (trip.fit.waitH <= 120 * 24) follow = { to: follow.to, left: ships(h, follow.to, 'supply', trip), bp: null, load: null };
        }
        // For settlers on another planet the first supplies are made ready for the same window.
        if (follow?.left && h % 24 === 0) {
          if (follow.bp === null) {
            const own3 = follow.goods && ferryFor(S, st, body, follow.to, 'supply', style, follow.goods);
            const trip = own3 ? (typeof own3 === 'string' ? own3 : { fit: own3, load: follow.goods! }) : usualTrip(S, st, body, follow.to, 'supply', style);
            if (typeof trip === 'string') wait(`follow: ${trip}`);
            else {
              const { t, size, hours } = trip.fit;
              const id = st.vehicles!.nextId;
              if (send({ type: 'vehicle', op: 'design', name: `İkmal ${size}.${ahead.length}`, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: t.id, ...(t.pieces ? { pieces: structuredClone(t.pieces) } : {}) })) Object.assign(follow, { bp: id, load: trip.load });
              ahead.push({ size, hours: Math.round(hours), load: trip.load, ordered: h });
            }
          } else if (send({ type: 'voyage', op: 'start', job: 'supply', from: body.id, to: follow.to.id, bp: follow.bp, ...follow.load!, risk: true })) follow.left--;
        }
        for (const x of st.voyages ?? []) if (follow && x.job === 'supply') { const plain = `${x.id}: ${(x.note ?? '').replace(/\d+([.,]\d+)?/g, '#')}`; if (plain !== seen.get(x.id)) { seen.set(x.id, plain); far.push(`${h}: #${x.id} ${x.note}`); } }
        // In the settlement: the first things a player orders there, once it stands.
        if (h % 24 === 0) for (const c of st.life!.colonies) if (c !== col && !c.orders.length) {
          const b = S.bodies.find((x) => x.id === c.bodyId)!;
          const q = b.sectors.find((x) => x.owner === st.id && x.camp?.part === kitOfStyle(style, 'home'));
          for (const building of ['storage', 'solar'] as const) if (q && !q.buildings[building]) { const cmd: Command = { type: 'build', bodyId: b.id, sector: q.index, building }; if (send(cmd)) { mark(`far ${building} ordered`, h); break; } }
          if (q?.buildings.storage) mark('far storage', h);
          const own2 = b.sectors.filter((x) => x.owner === st.id);
          if (e.KOL_CLAIM && !plan[step] && q && own2.length === 1) {
            const n = b.sectors.length;
            const at2 = [(q.index + 1) % n, (q.index + n - 1) % n].map((i): Command => ({ type: 'claim', bodyId: b.id, sector: i })).map((cmd) => ({ cmd, v: judge(cmd) }));
            const ok = at2.find((x) => x.v.ok);
            if (ok) { if (send(ok.cmd)) mark('far claim ordered', h); }
            else wait(`claim: ${(at2[0]!.v as { reason: string }).reason}`);
          }
          // The drill is set to what the neighbouring tile costs, if that lies here.
          if (e.KOL_CLAIM && q?.camp && !q.camp.dig && own2.length === 1) for (const [m] of pairs(claimCost(S, st.id))) {
            const lode = lodesAt(S, st, b, q.index).find((l) => l.res === m && !l.lock && l.tonnes > 0);
            if (lode && isAssayed(st, b.id, q.index) && send({ type: 'settle', bodyId: b.id, sector: q.index, op: 'rig', res: lode.res, on: true })) { mark('far rig set', h); break; }
          }
          if (own2.length > 1) mark('far second tile', h);
          if (q?.buildings.solar) mark('far solar', h);
        }
        const v = st.voyages?.[0];
        const run = st.runs?.[0];
        const note = v?.note ?? run?.note ?? '';
        if (note) {
          const plain = note.replace(/[%~]?\d+([.,]\d+)?/g, '#');
          if (plain !== lastNote) { lastNote = plain; notes.push(`${h}: ${note}`); }
          if (v?.wait || run?.wait) wait(`${v ? 'voyage' : 'run'}: ${note}`);
          if (st.voyages?.some((x) => /yer yok/.test(x.note ?? ''))) place('storage', h, st.voyages.some((x) => /rampa karosunun/.test(x.note ?? '')));
          // What the note asks for: the laboratory grows only on more food than is eaten. The player lets the collectors gather wild biomass as well.
          if (h % 24 === 0 && st.voyages?.some((x) => /yeni karo gerekli/.test(x.note ?? '')) && !col.targets.biomass) send({ type: 'setTarget', bodyId: body.id, material: 'biomass', amount: 1500 });
        }
        const o = col.yard?.orders[0];
        if (h % 24 === 0 && o?.wait === 'montaj işçi bekliyor') send({ type: 'boostLabor', bodyId: body.id, job: style === 'mechanical' ? 'industry' : 'science', hours: 24 });
        { const u = S.units.find((x) => x.id === st.voyages?.[0]?.craft)?.spaceflight; if (u) { kept.push(`${h}:${Math.round(u.powerWh ?? 0)}/${u.life?.health}/${u.life?.days.toFixed(1)}`); if (kept.length > 60) kept.shift(); } }
        const t0 = performance.now();
        for (const x of session.run(60)) {
          if (x.type === 'lifeCrisis' || x.type === 'colonyLost') { crises++; notes.push(`${h}: KRİZ ${JSON.stringify(x)}`); }
          if (x.type === 'settle' && x.stateId === st.id && x.what === 'founded') {
            const b = S.bodies.find((q) => q.id === x.body)!;
            const rank = sites(S, st, b, kitOfStyle(style, x.kind === 'post' ? 'post' : 'home')).slice(0, 5).map((q) => [q.sector, q.sign, q.ores.map((o) => o.res)]);
            notes.push(`${h}: s${x.sector} seçildi; bilinen en iyiler ${JSON.stringify(rank)}; gerçekte yüzey cevherli ${JSON.stringify([...new Set((b.veins ?? []).filter((v) => v.layer === 'surface').flatMap((v) => v.sectors))].sort((p, q) => p - q))}/${b.sectors.length}`);
          }
          if (x.type === 'voyage' && x.stateId === st.id && follow && x.job === 'supply') far.push(`${h}: * ${x.what}`);
          else if (x.type === 'voyage' && x.stateId === st.id) { Object.assign(trips.at(-1)!, { [x.what]: h }); if (x.what === 'lost') { ended = `lost ${x.job}`; notes.push(JSON.stringify(S.units.filter((u) => u.owner === st.id && u.spaceflight).map((u) => [u.id, u.bodyId, u.spaceflight!.landed, u.spaceflight!.life, u.spaceflight!.powerWh, u.spaceflight!.impact, u.spaceflight!.kit?.folk, u.craft?.work])), kept.join(' ')); } else { step++; sent = false; bp = null; } }
          if (x.type === 'mineRun' && x.stateId === st.id) { if (x.what === 'delivered') Object.assign(trips.at(-1)!, { delivered: h, t: x.t }); else { step++; sent = false; bp = null; if (x.what === 'lost') ended = 'lost miner'; } }
          if (x.type === 'settle' && x.stateId === st.id) notes.push(`${h}: * ${x.what} ${S.bodies.find((b) => b.id === x.body)?.name}`);
        }
        slow = Math.max(slow, performance.now() - t0);
        for (const c of st.life!.colonies) {
          if (Object.values(c.stock).some((x) => (x ?? 0) < 0) || c.food < 0 || c.liquid < 0) negative++;
          if (c === col || h % 120) continue;
          const b = S.bodies.find((x) => x.id === c.bodyId)!;
          const s = supplyOf(S, st, b, c);
          life.push([h, b.name, s.people, c.food, c.liquid, daysLeft(s) === null ? null : Math.round(daysLeft(s)!), c.health, c.welfare, JSON.stringify(c.stock), ...b.sectors.filter((q) => q.camp).map((q) => `${q.camp!.up}/${q.camp!.wait ?? q.camp!.now ?? ''}`)]);
        }
      }
    } finally {
      watchBooks(null);
    }
    const back = e.KOL_REPLAY ? hashState(replay(S.config, session.log, S.tick)) === session.hash() : null;
    const line = { name, plan, ended: ended || 'time over', days: Math.round(S.tick / 144) / 10, at, trips, notes: [...notes.filter((x) => /KRİZ/.test(x)).slice(0, 12), ...notes.slice(-90)], life: life.length > 90 ? life.filter((_, i) => i % Math.ceil(life.length / 90) === 0) : life, ...(follow ? { ahead, far, reads } : {}), books, grown, stock: col.stock, crises, negative, slowestHour: Math.round(slow), people: st.life!.colonies.map((c) => [c.bodyId, S.bodies.find((b) => b.id === c.bodyId)!.sectors.reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0)]), invalid: validateState(S).slice(0, 3), replay: back, waits: Object.fromEntries(Object.entries(waits).sort((a, b) => b[1] - a[1]).slice(0, 14)), stuck: col.yard?.orders[0] && { wait: col.yard.orders[0].wait, cost: col.yard.orders[0].cost, stock: col.stock } };
    if (e.KOL_OUT) appendFileSync(e.KOL_OUT, `${JSON.stringify(line)}\n`);
    expect(negative).toBe(0);
    expect(line.invalid).toEqual([]);
    if (back !== null) expect(back).toBe(true);
  }, 1_800_000);
});
