/**
 * KOLONİ-1 (KOL-02, KOL-03): what must not happen between two worlds: stock of one body used on another, people counted twice or
 * brought back by a wreck, ground taken from afar, bad or doubled orders. Declared fixture (tests/koloniYard).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { validateCommand, type Command } from '../src/sim/commands';
import { claimCost, claimPreview } from '../src/sim/claim';
import { habitatOf } from '../src/sim/habitat';
import { colonyOf } from '../src/sim/life';
import { cloneState, hashState, Session } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { ferryFor, leaves, type Job, type VoyageLoad } from '../src/sim/voyages';
import type { Body, GameState, Material } from '../src/sim/types';
import { put, tileStore } from '../src/sim/stores';
import { koloniYard } from './koloniYard';

const T = 400_000;
type Yard = ReturnType<typeof koloniYard>;
const people = (S: GameState, id: number, body?: number) => S.bodies.filter((b) => body === undefined || b.id === body).flatMap((b) => b.sectors).filter((q) => q.owner === id).reduce((a, q) => a + q.population, 0);
function start(w: Yard, job: Job, to: Body, load: VoyageLoad): Command {
  const fit = ferryFor(w.S, w.st, w.body, to, job, w.style, load);
  if (typeof fit === 'string') throw new Error(fit);
  const bp = w.st.vehicles?.nextId ?? 1;
  w.must({ type: 'vehicle', op: 'design', name: 'g', cls: 'space', role: 'scout', parts: { ...fit.t.parts }, ...(fit.t.mats ? { mats: { ...fit.t.mats } } : {}), tpl: fit.t.id, pieces: structuredClone(fit.t.pieces ?? []) } as Command);
  return { type: 'voyage', op: 'start', job, from: w.body.id, to: to.id, bp, ...load, risk: true } as Command;
}
const LOAD: VoyageLoad = { folk: 8, food: 200, liquid: 100, cargo: {} };

describe('KOL-02: when a ship to another planet leaves', () => {
  it('leaves when the window is near, or when its people live long enough to wait two weeks for it in orbit; else it stays at home', () => {
    // Hours to the window, hours to the landing (the wait included), days of life aboard.
    expect(leaves({ waitH: 90, outH: 3600 }, 160)).toBe(150);
    expect(leaves({ waitH: 240, outH: 3600 }, 200)).toBe(150);
    expect(leaves({ waitH: 240, outH: 3600 }, 180)).toBeNull();
    expect(leaves({ waitH: 400, outH: 3600 }, 1000)).toBeNull();
    expect(leaves({ waitH: 8591, outH: 11888 }, 1000)).toBeNull();
  });
});

describe('KOL-02: orders that are not good', () => {
  let w: Yard;
  let good: Command;
  beforeAll(() => {
    w = koloniYard();
    good = start(w, 'settle', w.moon, LOAD);
  });
  it('NaN, negative, broken and unknown values, foreign bodies and a missing consent are refused, and nothing changes', () => {
    const before = hashState(w.S);
    const bad = [{ folk: Number.NaN }, { folk: -1 }, { folk: 1.5 }, { food: -5 }, { food: Infinity }, { liquid: Number.NaN }, { cargo: { gold2: 1 } }, { cargo: { steel: -1 } }, { cargo: { steel: Number.NaN } }, { to: 9999 }, { from: w.moon.id }, { to: w.body.id }, { bp: 777 }, { sector: 999 }, { folk: 500 }, { food: 1e9 }, { job: 'war' }, { risk: false }];
    for (const x of bad) expect(validateCommand(w.S, { issuer: w.st.id, cmd: { ...good, ...x } as Command }).ok, JSON.stringify(x)).toBe(false);
    expect(validateCommand(w.S, { issuer: 9999, cmd: good }).ok).toBe(false);
    expect(hashState(w.S)).toBe(before);
    expect(validateCommand(w.S, { issuer: w.st.id, cmd: good }).ok).toBe(true);
  });
  it('nobody is sent on a rounded reading: at the edge of what the kit bears a probe has to look first, and a hot world is refused', () => {
    const key = String(w.moon.id);
    const was = structuredClone(w.moon.climate!);
    const sky = { ...w.st.sky![key]! };
    // Declared: a kelvin more than the kit bears; from afar that reads as 420.
    w.moon.climate = { ...was, tempK: 421 };
    expect(habitatOf(w.S, w.st, w.moon, w.style).fit).toBe('unknown');
    const v = validateCommand(w.S, { issuer: w.st.id, cmd: good });
    expect(v.ok ? '' : v.reason).toMatch(/uygun mu bilinmiyor.*±5 K/);
    w.st.sky![key] = { ...sky, level: 4 as never };
    expect(habitatOf(w.S, w.st, w.moon, w.style).fit).toBe('no');
    const x = validateCommand(w.S, { issuer: w.st.id, cmd: good });
    expect(x.ok ? '' : x.reason).toMatch(/uygun değil.*çok sıcak/);
    w.st.sky![key] = sky;
    w.moon.climate = was;
    expect(validateCommand(w.S, { issuer: w.st.id, cmd: good }).ok).toBe(true);
  });
  it('an order that is taken back at home leaves everybody and everything there; taken back twice does nothing', () => {
    const before = people(w.S, w.st.id);
    w.must(good);
    const id = w.st.voyages!.at(-1)!.id;
    expect(w.until(() => !!w.col.yard?.ready.find((c) => c.pack), 1500)).toBe(true);
    w.must({ type: 'voyage', op: 'cancel', voyage: id } as Command);
    expect(w.st.voyages).toBeUndefined();
    expect(w.col.yard!.ready.every((c) => !c.pack && !c.launch)).toBe(true);
    expect(validateCommand(w.S, { issuer: w.st.id, cmd: { type: 'voyage', op: 'cancel', voyage: id } as Command }).ok).toBe(false);
    w.s.run(48 * 60);
    expect(w.flying()).toHaveLength(0);
    expect(people(w.S, w.st.id)).toBeGreaterThanOrEqual(before);
    expect(validateState(w.S)).toEqual([]);
  }, T);
});

describe('KOL-02: a ship lost on the way', () => {
  it('its people leave the ledger once and for good, the order ends, no settlement comes of it', () => {
    const w = koloniYard();
    w.must(start(w, 'settle', w.moon, LOAD));
    expect(w.until(() => !!w.st.voyages?.[0]?.away, 2500)).toBe(true);
    const u = w.S.units.find((x) => x.id === w.st.voyages![0]!.craft)!;
    expect(w.until(() => u.spaceflight!.ascentS === undefined, 10)).toBe(true);
    const home = people(w.S, w.st.id);
    expect(u.spaceflight!.kit!.folk).toBe(8);
    // Declared: it is made to fall straight down at home.
    delete u.spaceflight!.mission;
    delete u.spaceflight!.plan;
    u.spaceflight!.fuelKg = 0;
    u.spaceflight!.velocity = { x: 0, y: 0 };
    const seen: string[] = [];
    for (let h = 0; h < 72 && w.st.voyages; h++) for (const x of w.s.run(60)) if (x.type === 'voyage') seen.push(x.what);
    expect(seen).toEqual(['lost']);
    expect(w.st.voyages).toBeUndefined();
    expect(w.st.life!.colonies).toHaveLength(1);
    expect(w.moon.sectors.every((q) => q.owner === null)).toBe(true);
    // Only births at home since then, never the eight of the ship.
    expect(people(w.S, w.st.id) - home).toBeLessThan(home * 0.02);
    expect(w.S.units.some((x) => x.id === u.id && (x.spaceflight?.kit?.folk ?? 0) > 0 && !x.spaceflight?.impact)).toBe(false);
    expect(validateState(w.S)).toEqual([]);
  }, T);
});

describe('KOL-03: two worlds, two ledgers', () => {
  let w: Yard;
  beforeAll(() => {
    w = koloniYard();
    w.must(start(w, 'settle', w.moon, LOAD));
    let mid: string | null = null;
    for (let h = 0; h < 2500 && w.st.voyages; h++) {
      w.s.run(60);
      if (!mid && w.st.voyages?.[0]?.away) mid = JSON.stringify(createSave(cloneState(w.S), []));
    }
    // Loaded in the middle of the flight it comes to the same end, minute for minute.
    const back = new Session(loadSave(JSON.parse(mid!)).state);
    back.run(w.S.tick - back.state.tick);
    expect(hashState(back.state)).toBe(hashState(w.S));
  }, T);
  it('has one colony book for each body, and none of the start gifts on the new one', () => {
    expect(w.st.life!.colonies.map((c) => c.bodyId).sort()).toEqual([w.body.id, w.moon.id].sort());
    const far = colonyOf(w.st, w.moon.id)!;
    expect(Object.values(far.stock).every((v) => !v)).toBe(true);
    expect(far.food).toBeLessThan(2000);
  });
  it('hunger there takes nothing from home and gets nothing from home', () => {
    const far = colonyOf(w.st, w.moon.id)!;
    const home = colonyOf(w.st, w.body.id)!;
    // Declared: the larder of the moon is emptied, home is full.
    for (const u of w.S.units) if (u.craft?.larder) delete u.craft.larder;
    far.food = 0;
    home.food = 5_000_000;
    w.s.run(72 * 60);
    expect(far.food).toBeLessThan(200);
    expect(far.hunger).toBeGreaterThan(0);
    expect(far.health).toBeLessThan(800);
    expect(home.food).toBeGreaterThan(4_000_000);
    // Food brought by hand of this test, as a supply ship would leave it, and they get well again.
    const low = far.health;
    far.food = 500;
    w.s.run(48 * 60);
    expect(far.health).toBeGreaterThan(low);
    expect(validateState(w.S)).toEqual([]);
  }, T);
  it('ground is not taken from afar: only beside a tile of its own, paid from the store of that world', () => {
    const own = w.moon.sectors.find((q) => q.owner === w.st.id)!.index;
    const n = w.moon.sectors.length;
    const across = (own + Math.floor(n / 2)) % n;
    const beside = (own + 1) % n;
    const deny = claimPreview(w.S, w.st.id, w.moon.id, across);
    expect(deny.ok).toBe(false);
    const poor = claimPreview(w.S, w.st.id, w.moon.id, beside);
    expect(poor.ok).toBe(false);
    // Home has more than enough; the reason is the empty store of the moon.
    expect(poor.reason).toMatch(/malzeme|stok|eksik|depo/i);
    const other = w.S.bodies.find((b) => b.kind !== 'star' && b.surfaceKind === 'rocky' && b.sectors.length && !colonyOf(w.st, b.id))!;
    expect(claimPreview(w.S, w.st.id, other.id, 0).ok).toBe(false);
  });
  it('with room, food and drink children are born there; the next tile is paid from the store of that world', () => {
    const far = colonyOf(w.st, w.moon.id)!;
    const q = w.moon.sectors.find((x) => x.owner === w.st.id)!;
    const before = q.population;
    // The hunger above has cost one of the eight.
    expect(before).toBe(7);
    // Declared: two more kits stand there, with their beds and room, the larder is full and they are well again. (With one kit there are no beds left: koloni1d.)
    q.camp!.n = 3;
    [far.health, far.hunger] = [900, 0];
    far.food = 6000;
    far.liquid = 3000;
    w.s.run(80 * 1440);
    expect(q.population).toBeGreaterThan(before);
    expect(q.population).toBeLessThan(12);
    // Declared: what the tile costs lies in the store of the settlement.
    const cost = Object.entries(claimCost(w.S, w.st.id)) as [Material, number][];
    const store = tileStore(w.st, w.moon, far, q.index);
    for (const [m, t] of cost) put(far, store, m, t);
    const home = JSON.stringify(cost.map(([m]) => colonyOf(w.st, w.body.id)!.stock[m]));
    const v = validateCommand(w.S, { issuer: w.st.id, cmd: { type: 'claim', bodyId: w.moon.id, sector: (q.index + 1) % w.moon.sectors.length } });
    expect(v.ok ? '' : v.reason).toBe('');
    w.must({ type: 'claim', bodyId: w.moon.id, sector: (q.index + 1) % w.moon.sectors.length });
    for (const [m] of cost) expect(far.stock[m] ?? 0).toBeLessThanOrEqual(1);
    expect(JSON.stringify(cost.map(([m]) => colonyOf(w.st, w.body.id)!.stock[m]))).toBe(home);
    expect(validateState(w.S)).toEqual([]);
  }, T);
});
