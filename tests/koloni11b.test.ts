/**
 * KOLONİ-1.1 (K11-02): a body is picked, a job is picked, and one order sees it through. Declared fixture (tests/koloniYard):
 * technology, stores and the map of the near bodies are given; every order after that is the voyage's own.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { validateCommand, type Command } from '../src/sim/commands';
import { errandsFor, type ErrandId } from '../src/sim/errands';
import { cloneState, Session } from '../src/sim/session';
import type { Body, GameState } from '../src/sim/types';
import { handsFor, JOB_LABEL, usualTrip, voyageErrors, type Job } from '../src/sim/voyages';
import { koloniYard } from './koloniYard';

const T = 400_000;
type Yard = ReturnType<typeof koloniYard>;
const NONE = { folk: 0, food: 0, liquid: 0, cargo: {} };

/** Saves the design the card offers; returns its number in the book. */
function book(w: Yard, job: Job, to: Body): number {
  const trip = usualTrip(w.S, w.st, w.body, to, job, w.style);
  if (typeof trip === 'string') throw new Error(trip);
  const { t } = trip.fit;
  const bp = w.st.vehicles?.nextId ?? 1;
  w.must({ type: 'vehicle', op: 'design', name: `${job}${bp}`, cls: 'space', role: 'scout', parts: { ...t.parts }, ...(t.mats ? { mats: { ...t.mats } } : {}), tpl: t.id, pieces: structuredClone(t.pieces!) });
  return bp;
}
const start = (w: Yard, job: Job, to: Body, bp: number, craft?: number): Command => ({ type: 'voyage', op: 'start', job, from: w.body.id, to: to.id, bp, ...(craft === undefined ? {} : { craft }), ...NONE, risk: true });
function run(w: Yard, hours: number): string {
  for (let h = 0; h < hours && w.st.voyages?.length; h++) for (const x of w.s.run(60)) if (x.type === 'voyage' && x.what !== 'started') return x.what;
  return `açık: ${w.st.voyages?.[0]?.note}`;
}
/** Craft and orders at home; an empty yard is not kept. */
const slips = (w: Yard) => (w.col.yard?.orders.length ?? 0) + (w.col.yard?.ready.length ?? 0);
const at = (w: Yard, to: Body) => w.S.units.filter((u) => u.owner === w.st.id && u.spaceflight && u.bodyId === to.id);

describe.each(['mechanical', 'biological'] as const)('%s: a probe goes where the card said', (style) => {
  let w: Yard;
  beforeAll(() => { w = koloniYard({ style, population: 50_000 }); });

  it('is built, launched, flown and set down by one order, and nothing is built twice', () => {
    // The ground there is not known yet: it is mapped from orbit first.
    delete w.st.mapped![String(w.moon.id)];
    const bp = book(w, 'land', w.moon);
    const cmd = start(w, 'land', w.moon, bp);
    w.must(cmd);
    // A second tap on the same button.
    expect(validateCommand(w.S, { issuer: w.st.id, cmd })).toMatchObject({ ok: false, reason: 'bu hedefe aynı iş için bir sonda zaten gidiyor' });
    w.s.submit({ issuer: w.st.id, cmd });
    w.s.run(180);
    expect(w.st.voyages).toHaveLength(1);
    expect(slips(w)).toBe(1);
    // Saved and loaded in the middle of it.
    const back = loadSave(createSave(w.S, []));
    expect(JSON.stringify(back)).toContain('"job":"land"');
    expect(run(w, 4000)).toBe('done');
    const u = at(w, w.moon);
    expect(u).toHaveLength(1);
    expect(u[0]!.spaceflight!.landed).toBeTruthy();
    expect(validateState(w.S)).toEqual([]);
  }, T);

  it('a craft that stands ready is taken for it, and is not given away twice', () => {
    const bp = book(w, 'orbit', w.moon);
    w.must({ ...w.base, op: 'build', sector: w.at.index, bp });
    w.until(() => !!w.col.yard?.ready.length, 1200);
    const ready = w.col.yard!.ready.at(-1)!;
    const hands = handsFor(w.S, w.st, w.body, w.moon, 'orbit', NONE);
    expect(hands.find((h) => h.id === ready.id)).toMatchObject({ up: false, no: null });
    w.must(start(w, 'orbit', w.moon, bp, ready.id));
    expect(w.st.voyages![0]!.craft).toBe(ready.id);
    expect(handsFor(w.S, w.st, w.body, w.moon, 'orbit', NONE).find((h) => h.id === ready.id)!.no).toBe('araç başka bir emirde');
    expect(run(w, 4000)).toBe('done');
    expect(slips(w)).toBe(0);
    expect(at(w, w.moon).filter((u) => !u.spaceflight!.landed)).toHaveLength(1);
  }, T);

  it('called off it stays where it is and nothing is paid back', () => {
    const bp = book(w, 'orbit', w.moon);
    w.must(start(w, 'orbit', w.moon, bp));
    w.s.run(120);
    const n = slips(w);
    const stock = JSON.stringify(w.col.stock);
    w.must({ type: 'voyage', op: 'cancel', voyage: w.st.voyages![0]!.id });
    expect(w.st.voyages).toBeUndefined();
    expect(slips(w)).toBe(n);
    expect(n).toBe(1);
    expect(stock).toContain('steel');
  }, T);
});

describe('a probe that is already up', () => {
  it('goes on to the next job without a second one being built', () => {
    const w = koloniYard({ population: 50_000 });
    const bp = book(w, 'land', w.moon);
    w.must(start(w, 'orbit', w.moon, bp));
    expect(run(w, 4000)).toBe('done');
    const u = at(w, w.moon)[0]!;
    const h = handsFor(w.S, w.st, w.body, w.moon, 'land', NONE).find((x) => x.id === u.id)!;
    expect(h).toMatchObject({ up: true, no: null });
    expect(h.leftKg).toBeGreaterThan(0);
    const spent = u.spaceflight!.fuelKg;
    w.must(start(w, 'land', w.moon, bp, u.id));
    expect(w.st.voyages![0]).toMatchObject({ craft: u.id, away: true });
    expect(run(w, 1000)).toBe('done');
    expect(slips(w)).toBe(0);
    const v = at(w, w.moon)[0]!;
    expect(v.id).toBe(u.id);
    expect(v.spaceflight!.landed).toBeTruthy();
    expect(v.spaceflight!.fuelKg).toBeLessThan(spent);
  }, T);
});

describe('what a body can be used for', () => {
  let w: Yard;
  let S0: GameState;
  beforeAll(() => { w = koloniYard({ population: 50_000 }); S0 = cloneState(w.S); }, T);
  const fresh = () => {
    const S = new Session(cloneState(S0)).state;
    return { S, st: S.states[0]!, of: (b: Body) => Object.fromEntries(errandsFor(S, S.states[0]!, S.bodies.find((x) => x.id === b.id)!).map((e) => [e.id, e])) as Partial<Record<ErrandId, ReturnType<typeof errandsFor>[number]>> };
  };
  it('shows each body only what makes sense there', () => {
    const c = fresh();
    const star = c.S.bodies.find((b) => b.kind === 'star')!;
    expect(errandsFor(c.S, c.st, star)).toEqual([]);
    expect(Object.keys(c.of(w.body))).toEqual(['first']);
    const moon = c.of(w.moon);
    expect(Object.keys(moon)).toEqual(['orbit', 'land', 'settle', 'post']);
    expect(Object.values(moon).map((e) => e!.lock)).toEqual([null, null, null, null]);
    const gas = c.S.bodies.find((b) => b.surfaceKind === 'gas')!;
    expect(Object.keys(c.of(gas))).toEqual(['orbit']);
    expect(Object.keys(c.of(w.stone!))).toEqual(['orbit', 'land', 'mine', 'post']);
  });
  it('says the first thing in the way and what to open for it', () => {
    const c = fresh();
    c.st.research!.done = c.st.research!.done.filter((t) => t !== 'A_EXOBIO');
    expect(c.of(w.moon).settle!.lock).toMatchObject({ tech: 'A_EXOBIO' });
    expect(c.of(w.moon).orbit!.lock).toBeNull();
    c.st.research!.done = c.st.research!.done.filter((t) => t !== 'C_LAUNCH');
    expect(c.of(w.moon).orbit!.lock).toMatchObject({ tech: 'C_LAUNCH' });
    expect(c.of(w.body).first!.lock).toMatchObject({ tech: 'C_LAUNCH' });
  });
  it('a body nobody measured is told apart by nothing but that', () => {
    const c = fresh();
    for (const b of [w.moon, w.stone!, c.S.bodies.find((x) => x.surfaceKind === 'gas')!]) c.st.sky![String(b.id)] = { ...c.st.sky![String(b.id)]!, level: 1, read: false } as never;
    const said = [w.moon, w.stone!, c.S.bodies.find((x) => x.surfaceKind === 'gas')!].map((b) => JSON.stringify(errandsFor(c.S, c.st, b)));
    expect(new Set(said).size).toBe(1);
    expect(said[0]).toContain('"sky":true');
    delete c.st.sky![String(w.moon.id)];
    expect(errandsFor(c.S, c.st, w.moon)).toEqual([]);
  });
  it('unknown jobs, crewed craft and loads are turned down', () => {
    const c = fresh();
    const say = (cmd: object) => validateCommand(c.S, { issuer: c.st.id, cmd: { ...start(w, 'orbit', w.moon, 1), ...cmd } as Command });
    expect(say({ job: 'tour' })).toMatchObject({ ok: false });
    expect(say({ food: 10 })).toMatchObject({ ok: false, reason: 'sonda yolcu ve yük taşımaz' });
    expect(say({ craft: 99999 })).toMatchObject({ ok: false, reason: 'böyle hazır bir araç yok' });
    expect(say({ craft: -1 })).toMatchObject({ ok: false });
    expect(voyageErrors([{ id: 1, job: 'tour' }], c.S, c.st.id)).toHaveLength(1);
    expect(Object.keys(JOB_LABEL)).toHaveLength(5);
  });
});
