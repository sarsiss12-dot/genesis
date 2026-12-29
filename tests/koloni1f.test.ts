/**
 * KOLONİ-1 (KOL-01, KOL-05): what is said of a world before anybody goes, and one order for a whole trip. Declared fixture
 * (tests/koloniYard): technology, stores and the map of the near bodies are given; every order after that is the voyage's own.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { validateCommand, type Command } from '../src/sim/commands';
import { cloneState } from '../src/sim/session';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { colonyOf } from '../src/sim/life';
import { habitatOf, siteLook, sites, targetIssue, kitOfStyle } from '../src/sim/habitat';
import { ferryFor, FERRY, type Job, type VoyageLoad } from '../src/sim/voyages';
import { kitPart } from '../src/sim/camps';
import { projectState } from '../src/net/view';
import type { Body, GameState } from '../src/sim/types';
import { planFor } from '../src/sim/missionOrders';
import { kitOf, sizesOf, spaceStats, spaceTemplates } from '../src/sim/spaceDesign';
import { parkingKm } from '../src/sim/transfer';
import { wellsOf } from '../src/sim/gravity';
import { koloniYard } from './koloniYard';

const T = 400_000;
const LOG = process.env.K1LOG;
const say = (x: string) => LOG && appendFileSync(LOG, `${x}\n`);
type Yard = ReturnType<typeof koloniYard>;
const people = (S: GameState, id: number) => S.bodies.flatMap((b) => b.sectors).filter((q) => q.owner === id).reduce((a, q) => a + q.population, 0);

/** Saves the design the screen offers and gives the one order. */
function order(w: Yard, job: Job, to: Body, load: VoyageLoad, sector?: number): number {
  const style = w.style;
  const fit = ferryFor(w.S, w.st, w.body, to, job, style, load, sector);
  if (typeof fit === 'string') throw new Error(fit);
  const bp = w.st.vehicles?.nextId ?? 1;
  w.must({ type: 'vehicle', op: 'design', name: `${FERRY[job]}${fit.size}`, cls: 'space', role: 'scout', parts: { ...fit.t.parts }, ...(fit.t.mats ? { mats: { ...fit.t.mats } } : {}), tpl: fit.t.id, pieces: structuredClone(fit.t.pieces!) } as Command);
  w.must({ type: 'voyage', op: 'start', job, from: w.body.id, to: to.id, bp, ...load, ...(sector === undefined ? {} : { sector }), risk: true });
  return w.st.voyages!.at(-1)!.id;
}
function run(w: Yard, id: number, hours: number): string[] {
  const notes: string[] = [];
  for (let h = 0; h < hours && w.st.voyages?.some((v) => v.id === id); h++) {
    for (const x of w.s.run(60)) if (x.type === 'voyage') notes.push(`* ${x.what}`);
    const v = w.st.voyages?.find((x) => x.id === id);
    const note = v?.note?.replace(/[%~]?\d+[.,]?\d*/g, '#');
    if (note && notes.at(-1) !== note) {
      notes.push(note);
      say(`${w.style} ${h} ${v!.note}`);
    }
  }
  say(`${w.style} end ${w.st.voyages?.some((v) => v.id === id) ? 'açık' : 'bitti'}`);
  return notes;
}

describe.each(['mechanical', 'biological'] as const)('KOL-05 %s: one order from the works to a living settlement', (style) => {
  let w: Yard;
  const goods = style === 'mechanical' ? 'components' : 'biomass';
  beforeAll(() => {
    w = koloniYard({ style, population: 50_000 });
  });
  it('settles the moon, supplies it once more, and every person and tonne is counted', () => {
    const before = people(w.S, w.st.id);
    const id = order(w, 'settle', w.moon, { folk: 8, food: 800, liquid: 300, cargo: { [goods]: 1 } });
    // Nothing left the colony by the order itself.
    expect(people(w.S, w.st.id)).toBe(before);
    w.s.tick();
    expect(validateState(w.S)).toEqual([]);
    expect(projectState(w.S, w.st.id).states[0]!.voyages).toHaveLength(1);
    expect((projectState(w.S, 99).states[0] as { voyages?: unknown }).voyages).toBeUndefined();
    expect(run(w, id, 2500).at(-1)).toBe('* done');
    expect(w.st.voyages).toBeUndefined();
    const far = colonyOf(w.st, w.moon.id)!;
    expect(far).toBeDefined();
    const tile = w.moon.sectors.find((q) => q.owner === w.st.id)!;
    expect(tile.camp?.part).toBe(kitOfStyle(style, 'home'));
    expect(tile.population).toBeGreaterThanOrEqual(8);
    // First supply: food and goods, flown and carried ashore like everything else.
    const food = far.food;
    const had = far.stock[goods] ?? 0;
    const trip = order(w, 'supply', w.moon, { folk: 0, food: 300, liquid: 100, cargo: { [goods]: 3 } });
    let mid: GameState | null = null;
    for (let h = 0; h < 2500 && w.st.voyages; h++) {
      for (const x of w.s.run(60)) if (x.type === 'voyage') expect(x.what).toBe('done');
      if (!mid && w.st.voyages?.find((v) => v.id === trip)?.away) mid = cloneState(w.S);
    }
    expect(w.st.voyages).toBeUndefined();
    expect((far.stock[goods] ?? 0)).toBeGreaterThan(had);
    // The larder of the kit is still full: the rations wait aboard and go ashore as it empties (declared: most of it is taken away).
    const aboard = () => w.S.units.reduce((a, u) => a + (u.craft?.larder?.food ?? 0), 0);
    const kept = aboard();
    expect(kept).toBeGreaterThanOrEqual(300);
    far.food = 100;
    w.s.run(120);
    expect(far.food).toBeGreaterThan(100);
    expect(far.food + aboard()).toBeLessThanOrEqual(100 + kept);
    expect(far.food + aboard()).toBeGreaterThan(100 + kept - 8);
    say(`${style} ikmal: yiyecek ${food} → ${far.food}, ${goods} ${had} → ${far.stock[goods]}`);
    // A game saved on the way goes on to the same end.
    const back = loadSave(JSON.parse(JSON.stringify(createSave(mid!, []))));
    expect(back.state.states.find((x) => x.id === w.st.id)!.voyages).toEqual(mid!.states.find((x) => x.id === w.st.id)!.voyages);
    expect(validateState(w.S)).toEqual([]);
  }, T);
});

describe('KOL-03: the first supplies go with the settlers', () => {
  it('may be ordered once settlers are, leave after them, and are carried ashore where those have settled', () => {
    const w = koloniYard({ population: 50_000 });
    const load = { folk: 0, food: 300, liquid: 100, cargo: { components: 2 } };
    // Nobody lives there and nobody is on the way: refused.
    const none = validateCommand(w.S, { issuer: w.st.id, cmd: { type: 'voyage', op: 'start', job: 'supply', from: w.body.id, to: w.moon.id, bp: 1, ...load, risk: true } });
    expect(none.ok || none.reason).toMatch(/önce kurun/);
    const settlers = order(w, 'settle', w.moon, { folk: 8, food: 100, liquid: 100, cargo: {} });
    const supplies = order(w, 'supply', w.moon, load);
    const find = (id: number) => w.st.voyages?.find((v) => v.id === id);
    let early = false;
    const ends: string[] = [];
    for (let h = 0; h < 3000 && w.st.voyages; h++) {
      for (const x of w.s.run(60)) if (x.type === 'voyage') ends.push(`${x.voyage} ${x.what}`);
      if (find(supplies)?.away && find(settlers) && !find(settlers)!.away) early = true;
    }
    expect(early).toBe(false);
    expect(ends.sort()).toEqual([`${settlers} done`, `${supplies} done`].sort());
    const far = colonyOf(w.st, w.moon.id)!;
    expect(far.stock.components ?? 0).toBeGreaterThanOrEqual(2);
    expect(validateState(w.S)).toEqual([]);
  }, T);
  it('a grown ship that has to wait for them in orbit lives on the rations it carries, and dies once they are gone', () => {
    const w = koloniYard({ style: 'biological', population: 50_000 });
    const settlers = order(w, 'settle', w.moon, { folk: 8, food: 100, liquid: 100, cargo: {} });
    const supplies = order(w, 'supply', w.moon, { folk: 0, food: 60, liquid: 100, cargo: {} });
    const find = (id: number) => w.st.voyages?.find((v) => v.id === id);
    expect(w.until(() => !!find(supplies)?.away, 3000)).toBe(true);
    const ship = w.S.units.find((u) => u.id === find(supplies)!.craft)!;
    // Declared: the settlers are gone from the world, and the ship's own stores are eaten.
    w.S.units = w.S.units.filter((u) => u.id !== find(settlers)?.craft);
    w.st.voyages = w.st.voyages!.filter((v) => v.id === supplies);
    ship.spaceflight!.life!.days = 0.5;
    w.s.run(60 * 24 * 5);
    expect(ship.spaceflight!.landed).toBeUndefined();
    expect(find(supplies)!.note).toMatch(/orada yerleşim yok/);
    expect(ship.spaceflight!.life!.health).toBe(1000);
    // Five days for six mouths, and no more than that.
    expect(ship.craft!.larder!.food).toBeGreaterThanOrEqual(60 - 6 * 5);
    expect(ship.craft!.larder!.food).toBeLessThanOrEqual(60 - 6 * 4);
    w.s.run(60 * 24 * 40);
    expect(ship.craft?.larder?.food ?? 0).toBeLessThan(6);
    expect(ship.spaceflight!.life!.health).toBe(0);
    expect(w.st.voyages).toBeUndefined();
  }, T);
  it('stay at home when the settlers never go', () => {
    const w = koloniYard({ population: 50_000 });
    const settlers = order(w, 'settle', w.moon, { folk: 8, food: 100, liquid: 100, cargo: {} });
    order(w, 'supply', w.moon, { folk: 0, food: 300, liquid: 0, cargo: { components: 1 } });
    w.must({ type: 'voyage', op: 'cancel', voyage: settlers });
    w.s.run(60 * 1500);
    const v = w.st.voyages![0]!;
    expect(v.away).toBeUndefined();
    expect(v.note).toBe('orada yerleşim yok, yolda yerleşimci de yok');
    expect(w.col.yard!.ready.some((c) => c.id === v.craft)).toBe(true);
  }, T);
});

describe('KOL-02: a way that became too long', () => {
  it('is not taken: the ship stays in orbit, says why, and goes once its people can live to see the end of it', () => {
    const w = koloniYard();
    order(w, 'settle', w.moon, { folk: 8, food: 100, liquid: 100, cargo: {} });
    expect(w.until(() => !!w.st.voyages?.[0]?.away, 2500)).toBe(true);
    const u = w.S.units.find((x) => x.id === w.st.voyages![0]!.craft)!;
    expect(w.until(() => u.spaceflight!.ascentS === undefined, 10)).toBe(true);
    // Declared: most of what they live on is gone before the ship leaves its orbit at home, and is given back later.
    delete u.spaceflight!.mission;
    delete u.spaceflight!.plan;
    delete u.craft!.larder;
    const { life } = u.spaceflight!;
    u.spaceflight!.life = { ...life!, days: 0.45 };
    w.s.run(180);
    expect(w.st.voyages![0]).toMatchObject({ wait: true });
    expect(w.st.voyages![0]!.note).toMatch(/yaşam desteği 0 gün: daha kısa bir yol bekleniyor/);
    expect(u.spaceflight!.mission).toBeUndefined();
    u.spaceflight!.life = life!;
    expect(w.until(() => w.st.life!.colonies.length > 1, 2500)).toBe(true);
    expect(validateState(w.S)).toEqual([]);
  }, T);
});

describe('KOL-02: a retry written into a save', () => {
  it('is a whole tick for every wait, also while the window is far away', () => {
    const w = koloniYard();
    order(w, 'settle', w.moon, { folk: 8, food: 100, liquid: 100, cargo: {} });
    for (let h = 0; h < 400 && w.st.voyages?.length; h++) {
      w.s.run(60);
      const v = w.st.voyages?.[0];
      if (v?.retry !== undefined) expect(Number.isSafeInteger(v.retry)).toBe(true);
    }
    expect(validateState(w.S)).toEqual([]);
  }, T);
});

describe('KOL-02: a ship that reaches a world with air on a long ellipse', () => {
  it('has no propellant for a round orbit there, comes down by its shield on a tile that will do and founds the settlement', () => {
    const w = koloniYard({ seed: 's2' });
    const to = w.S.bodies.find((b) => b.kind === 'planet' && b.id !== w.body.id && b.surfaceKind === 'rocky' && b.atmosphereKm > 0)!;
    order(w, 'settle', w.moon, { folk: 8, food: 100, liquid: 100, cargo: {} });
    const v = w.st.voyages![0]!;
    expect(w.until(() => !!v.away, 2500)).toBe(true);
    const u = w.S.units.find((x) => x.id === v.craft)!;
    expect(w.until(() => u.spaceflight!.ascentS === undefined, 10)).toBe(true);
    // Declared: the order's goal is the planet and the ship is already there: the airy design's shield and five times its veil, on a long ellipse, little propellant left.
    const f = u.spaceflight!;
    delete f.mission;
    delete f.plan;
    v.to = to.id;
    u.bodyId = to.id;
    const well = wellsOf(w.S.bodies).by.get(to.id)!;
    const low = to.radiusKm + parkingKm(to);
    const far = Math.min(0.3 * well.soiKm, 8 * to.radiusKm);
    const airy = Array.from({ length: sizesOf('sp_settle', w.style) }, (_, k) => spaceTemplates(w.S, w.st, w.body, w.style, { sp_settle: k }).find((x) => x.id === 'sp_settle')!).filter((x) => x.parts.protect).at(-1)!;
    f.kit = { ...kitOf({ ...airy, style: w.style }), folk: f.kit!.folk! };
    f.kit.chuteM2 = 5 * f.kit.chuteM2!;
    f.dryKg = spaceStats({ ...airy, style: w.style }).dryKg;
    f.position = { x: 0, y: low };
    f.velocity = { x: Math.sqrt(2 * well.gm * (1 / low - 1 / (far + low))), y: 0 };
    f.fuelKg = Math.round(0.03 * f.kit.tankKg);
    const round = planFor(w.S, w.st.id, u.id, { body: to.id, op: 'orbit', altitudeKm: parkingKm(to) });
    expect(round.ok).toBe(false);
    const people0 = people(w.S, w.st.id);
    const ok = w.until(() => !!to.sectors.find((q) => q.owner === w.st.id), 2500);
    say(`ellipse ${to.name} ${ok} ${v.note} ${JSON.stringify(f.landed ?? null)}`);
    expect(ok).toBe(true);
    expect(colonyOf(w.st, to.id)).toBeDefined();
    expect(to.sectors.filter((q) => q.owner === w.st.id).reduce((a, q) => a + q.population, 0)).toBeLessThanOrEqual(9);
    expect(people(w.S, w.st.id)).toBeGreaterThanOrEqual(people0);
    expect(validateState(w.S)).toEqual([]);
  }, T);
});

describe('KOL-05: an order that cannot be met', () => {
  let w: Yard;
  beforeAll(() => {
    w = koloniYard({ population: 50_000 });
  });
  const base = (o: Partial<Record<string, unknown>> = {}) => {
    const bp = w.st.vehicles!.nextId - 1;
    return { type: 'voyage', op: 'start', job: 'settle', from: w.body.id, to: w.moon.id, bp, folk: 8, food: 100, liquid: 100, cargo: {}, risk: true, ...o } as Command;
  };
  const judge = (cmd: Command, issuer: number | 'host' = w.st.id) => validateCommand(w.S, { issuer, cmd });
  it('is refused with a reason', () => {
    const id = order(w, 'settle', w.moon, { folk: 8, food: 100, liquid: 100, cargo: {} });
    expect(judge(base()).ok).toBe(true);
    expect(judge(base(), 'host').ok).toBe(false);
    expect(judge(base({ risk: undefined }))).toMatchObject({ ok: false });
    for (const bad of [{ folk: 9 }, { folk: 0 }, { folk: -1 }, { food: Number.NaN }, { food: 1e6 }, { cargo: { unobtanium: 1 } }, { cargo: { steel: -2 } }, { cargo: { steel: 500 } }, { to: w.body.id }, { to: w.stone!.id }, { to: 0 }, { bp: 9999 }, { from: w.moon.id }, { sector: 9999 }, { job: 'supply', to: w.stone!.id }, { job: 'post' }])
      expect({ bad, r: judge(base(bad)) }).toMatchObject({ r: { ok: false } });
    expect(judge({ type: 'voyage', op: 'cancel', voyage: 12_345 }).ok).toBe(false);
    // Cancelled before it left: everybody is still there, nothing is bound.
    const before = people(w.S, w.st.id);
    w.until(() => !!w.col.yard?.ready.at(-1)?.pack, 400);
    expect(w.col.yard!.ready.at(-1)!.pack!.folk).toBe(8);
    w.must({ type: 'voyage', op: 'cancel', voyage: id });
    expect(w.st.voyages).toBeUndefined();
    const c = w.col.yard!.ready.at(-1)!;
    expect(c.pack).toBeUndefined();
    expect(c.launch).toBeUndefined();
    expect(kitPart(c.craft!.look)).toBe('s_homekit');
    expect(people(w.S, w.st.id)).toBeGreaterThanOrEqual(before);
    expect(validateState(w.S)).toEqual([]);
  }, T);
});

describe('KOL-01: what is known of a world', () => {
  it('tells open, closed, impossible and unknown worlds apart, and says nothing nobody measured', () => {
    const w = koloniYard({});
    // Its light was read too.
    for (const e of Object.values(w.st.sky!)) e.read = true;
    const look = (b: Body) => habitatOf(w.S, w.st, b, 'mechanical');
    const moon = look(w.moon);
    expect(moon.fit).toBe('closed');
    expect(moon.why.join()).toContain('atmosfer yok');
    expect(look(w.body).fit).toBe('open');
    const gas = w.S.bodies.find((b) => b.surfaceKind === 'gas' && b.kind === 'planet')!;
    expect(targetIssue(w.st, gas, 'settle')).toContain('katı yüzey');
    expect(targetIssue(w.st, w.stone!, 'settle')).toContain('karakol');
    expect(targetIssue(w.st, w.stone!, 'post')).toBeNull();
    // Not measured: every line says so.
    const e = w.st.sky![String(w.moon.id)]!;
    w.st.sky![String(w.moon.id)] = { ...e, level: 2, progress: 0 };
    delete w.st.sky![String(w.moon.id)]!.read;
    const dark = look(w.moon);
    expect(dark.fit).toBe('unknown');
    expect(dark.facts.every((f) => f.v === 'bilinmiyor')).toBe(true);
    w.st.sky![String(w.moon.id)] = { ...e, level: 1, progress: 0 };
    expect(look(w.moon)).toMatchObject({ fit: 'unknown', facts: [] });
    w.st.sky![String(w.moon.id)] = e;
    // A tile nobody saw, and somebody else's ground that nobody looks at.
    const kit = 's_homekit';
    expect(siteLook(w.S, w.st, w.moon, 3, kit).no).toBeNull();
    w.moon.sectors[3]!.owner = 77;
    expect(siteLook(w.S, w.st, w.moon, 3, kit).no).toBeNull();
    w.moon.sectors[3]!.owner = null;
    w.st.mapped![String(w.moon.id)] = [1, 2];
    expect(siteLook(w.S, w.st, w.moon, 3, kit).no).toContain('görülmedi');
    expect(sites(w.S, w.st, w.moon, kit).map((x) => x.sector).sort()).toEqual([1, 2]);
  });
});
