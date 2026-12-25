/** ARAÇ-TASARIM-3 A: tanks, sensors and ornaments under the new figures; vehicles and orders from before keep theirs. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { add, bodyOf, type Sheet } from '../src/app/designEdit';
import { idleText } from '../src/app/designText';
import { roleScore } from '../src/sim/design';
import { VALUE } from '../src/sim/processes';
import { ORNAMENTS, PIECE_MAX, pieceTroubles } from '../src/sim/pieces';
import { Session } from '../src/sim/session';
import { burnNow, designStats, FIGURES, latest, PART, retrofitCost, statsOf, template, vehicleStats } from '../src/sim/vehicles';
import { loadSave, createSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { type GameState, type Material, type MaterialMap, type Unit, type VehicleClass, type VehicleStyle } from '../src/sim/types';
import { setStock } from './stock';
import { unstore } from './old';
import { onHand } from '../src/sim/stores';

const val = (m: MaterialMap) => (Object.entries(m) as [Material, number][]).reduce((a, [k, v]) => a + (VALUE[k] ?? 1) * v, 0);
/** A template with further pieces, each on the first free place. */
function build(cls: VehicleClass, style: VehicleStyle, list: string[], parts = template(cls, 'scout', style)): Sheet {
  let s: Sheet = { cls, role: 'scout', parts, mats: {}, place: null, forms: null, pieces: [], tpl: null };
  for (const id of list) {
    let next: Sheet | null = null;
    for (const y of [-200, 500, 1100]) for (let x = -420; x <= 420 && !next; x += 70) {
      const r = add(s, id, { x, y });
      if (r && !pieceTroubles(bodyOf(r.sheet), (t) => t).length) next = r.sheet;
    }
    if (!next) throw new Error(`no room for ${id}`);
    s = next;
  }
  return s;
}
const stats = (s: Sheet) => designStats({ parts: s.parts, pieces: s.pieces });
const TANK = { mechanical: 'm_tank_s', biological: 'b_fat' } as const;

describe('ARAÇ-TASARIM-3 A: tanks', () => {
  it('a plain template keeps its speed and nearly its range; one from before keeps every figure', () => {
    for (const style of ['mechanical', 'biological'] as const) for (const cls of ['land', 'sea', 'sub'] as const) {
      const parts = template(cls, 'scout', style);
      const [now, old] = [designStats({ parts }), vehicleStats(parts)];
      expect(now.speedKmh).toBe(old.speedKmh);
      expect(Math.abs(now.rangeKm / old.rangeKm - 1), `${cls} ${style}`).toBeLessThan(0.12);
      expect(now.cost).toEqual(old.cost);
      expect(statsOf({ parts, pieces: [] })).toEqual(old);
    }
  });

  it('three tanks go much further, but slower, thirstier and dearer: range grows less than the tank, and no score per cost runs away', () => {
    for (const style of ['mechanical', 'biological'] as const) for (const cls of ['land', 'sub'] as const) {
      const zero = stats(build(cls, style, []));
      const three = stats(build(cls, style, Array<string>(3).fill(TANK[style])));
      expect(three.fuelCap).toBeGreaterThanOrEqual(4 * zero.fuelCap);
      const reach = three.rangeKm / zero.rangeKm;
      expect(reach).toBeGreaterThan(2.2);
      expect(reach).toBeLessThan(three.fuelCap / zero.fuelCap - 0.4);
      expect(three.burn100).toBeGreaterThan(zero.burn100);
      expect(three.speedKmh).toBeLessThan(zero.speedKmh);
      const cost = val(three.cost) / val(zero.cost);
      expect(cost).toBeGreaterThan(1.25);
      expect(roleScore(three, 'scout', cls, 290) / roleScore(zero, 'scout', cls, 290) / cost).toBeLessThan(1.25);
    }
  });

  it('a liquid tank grows light as it empties, a battery does not; the range is the way that really comes out of it', () => {
    const s = designStats({ parts: { ...template('land', 'scout', 'mechanical'), power: 'm_engine' }, pieces: build('land', 'mechanical', ['m_tank_s', 'm_tank_s']).pieces });
    expect(s.burnDry).toBeLessThan(s.burn100);
    expect([burnNow(s, 0), burnNow(s, s.fuelCap)]).toEqual([s.burnDry, s.burn100]);
    let [fuel, km] = [s.fuelCap, 0];
    while (fuel > 0) {
      fuel -= burnNow(s, fuel) / 10;
      km += 10;
    }
    expect(Math.abs(km / s.rangeKm - 1)).toBeLessThan(0.03);
    const b = stats(build('land', 'mechanical', ['m_tank_s']));
    expect(b.burnDry).toBe(b.burn100);
  });
});

describe('ARAÇ-TASARIM-3 A: sensors and ornaments', () => {
  it('every further sensor gives less, takes power, and even the best stack ends', () => {
    const eyes = (list: string[], sensor = 'm_optic') => stats(build('land', 'mechanical', list, { ...template('land', 'scout', 'mechanical'), sensor }));
    const [one, two, mixed] = [eyes([]), eyes(['m_optic']), eyes(['m_precise'])];
    expect([one.cover, two.cover]).toEqual([1, 2]);
    expect(mixed.cover).toBeGreaterThanOrEqual(two.cover);
    expect(eyes(['m_precise', 'm_precise'], 'm_precise').cover).toBeLessThanOrEqual(3);
    expect([one.aux, two.aux, eyes(['m_optic', 'm_optic']).aux]).toEqual([1, 2, 3]);
    const probe = [[], ['m_sampler'], ['m_sampler', 'm_sampler']].map((l) => eyes(l, 'm_sampler').scan);
    expect(probe[0]).toBe(1000);
    expect(probe[1]! - probe[0]!).toBeGreaterThan(probe[2]! - probe[1]!);
    expect(probe[2]!).toBeGreaterThan(probe[1]!);
  });

  it('an ornament is light and cheap and gives nothing; a full load of them is felt but not crushing', () => {
    const zero = stats(build('land', 'mechanical', []));
    for (const o of ORNAMENTS) expect([o.kg >= 10 && o.kg <= 120, o.id]).toEqual([true, o.id]);
    const full = stats(build('land', 'mechanical', Array<string>(PIECE_MAX).fill('d_plate')));
    expect(full.massT - zero.massT).toBeGreaterThan(0.5);
    expect(full.massT - zero.massT).toBeLessThan(2);
    expect(full.rangeKm).toBeLessThan(zero.rangeKm);
    expect(val(full.cost) / val(zero.cost)).toBeLessThan(1.15);
    for (const k of ['fuelCap', 'cargoT', 'sight', 'cover', 'scan', 'sampler', 'strength', 'heatK', 'pressure', 'thermal'] as const) expect(full[k]).toBe(zero[k]);
    const s = build('land', 'mechanical', ['d_lamp']);
    expect(idleText({ parts: s.parts, pieces: s.pieces })).toBe('');
  });

  it('a retrofit pays the cells of a larger battery and not the ones it has', () => {
    const [a, b] = [build('land', 'mechanical', []), build('land', 'mechanical', ['m_tank_s'])];
    const up = retrofitCost(a, b).cost;
    const more = PART.get('m_tank_s')!.cost;
    expect(up).toEqual({ ...more, wire: (more.wire ?? 0) + 1, components: (more.components ?? 0) + 1 });
    expect(retrofitCost(b, b).cost).toEqual({});
  });
});

describe('ARAÇ-TASARIM-3 A: what stands from before', () => {
  it('a real ARAÇ-TASARIM-2 save (v21, written by 34e4113): vehicles and paid orders keep figures and future; new ones get the new rules', () => {
    const text = readFileSync(new URL('./fixtures/save-v21-v2-species.json', import.meta.url), 'utf8');
    const exp = JSON.parse(readFileSync(new URL('./fixtures/save-v21-v2-species.expected.json', import.meta.url), 'utf8')) as { queued: number; figures: { id: number; s: Record<string, unknown> }[]; vehicles: Unit[]; stock: MaterialMap; orders: unknown[]; tick: number; done: { id: number; s: Record<string, unknown> }[] };
    const old = (JSON.parse(text) as { state: GameState }).state;
    const { state, migratedFrom, log } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([21, 26]);
    expect({ ...unstore(structuredClone(state)), schema: 21 }).toEqual(old);
    expect(exp.queued).toBe(3);
    const read = (g: GameState) => g.units.filter((u) => u.vehicle && u.owner === g.states[0]!.id).map((u) => ({ id: u.id, s: statsOf(u.vehicle!.look) }));
    const like = (now: ReturnType<typeof read>, was: typeof exp.figures) => {
      expect(now.map((x) => x.id)).toEqual(was.map((x) => x.id));
      now.forEach((x, i) => expect(x.s).toMatchObject(was[i]!.s));
    };
    like(read(state), exp.figures);
    const s = new Session(state, log);
    s.run(exp.tick - s.state.tick);
    const st = s.state.states[0]!;
    // The rival (AI) orders by the new rules after the load; what the player had goes exactly its old way.
    // What is finished after the load has a later id (loads take some since LOJİSTİK-1) and is compared in its order.
    const was = new Set(old.units.map((u) => u.id));
    const late = <X extends { id: number }>(l: X[]) => l.map((x) => (was.has(x.id) ? x : { ...x, id: 0 }));
    like(late(read(s.state)), late(exp.done.filter((x) => exp.vehicles.some((u) => u.id === x.id))));
    const plain = (l: Unit[]) => late(l).map((u) => (u.id ? u : { ...u, vehicle: { ...u.vehicle!, seed: 0 } }));
    expect(plain(s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id))).toEqual(plain(exp.vehicles));
    expect(onHand(st.life!.colonies[0]!)).toEqual(exp.stock);
    expect(st.life!.colonies[0]!.vehicleOrders ?? []).toEqual(exp.orders);
    // A new order of the same old design is paid and built by the new rules.
    const bp = st.vehicles!.blueprints[0]!;
    setStock(s.state, st.life!.colonies[0]!, { ...st.life!.colonies[0]!.stock, steel: 400, components: 200, wire: 200 });
    s.submit({ issuer: st.id, cmd: { type: 'vehicle', op: 'produce', bodyId: st.life!.colonies[0]!.bodyId, bp: bp.id } });
    s.run(1);
    const o = st.life!.colonies[0]!.vehicleOrders!.at(-1)!;
    expect([o.fig, o.cost]).toEqual([FIGURES, designStats(latest(st.vehicles!, bp.id)!).cost]);
    const had = new Set(s.state.units.map((u) => u.id));
    for (let h = 0; h < 24 * 20 && !s.state.units.some((u) => u.vehicle && u.owner === st.id && !had.has(u.id)); h++) s.run(60);
    const made = s.state.units.find((u) => u.vehicle && u.owner === st.id && !had.has(u.id))!;
    expect(made.vehicle!.look.fig).toBe(FIGURES);
    const before = exp.done[0]!.s as { rangeKm: number };
    expect(statsOf(made.vehicle!.look).rangeKm).toBeLessThan(before.rangeKm);
    expect(validateState(s.state)).toEqual([]);
    const back = loadSave(createSave(s.state, s.log)).state;
    expect(back.units).toEqual(s.state.units);
    // Which rules a rival's vehicle follows is not told; an unknown mark is refused.
    const rival = s.state.states[1];
    if (rival) expect(JSON.stringify(projectState(s.state, rival.id).units.find((u) => u.id === made.id) ?? {})).not.toContain('"fig"');
    (made.vehicle!.look as { fig?: number }).fig = 9;
    expect(validateState(s.state).join()).toContain('vehicle');
  });
});
