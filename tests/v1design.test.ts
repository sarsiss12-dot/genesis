/** ARAÇ-TASARIM-1: shared design data, material classes and quality, ready templates, places, the AI's choice, saves and views. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { autoPlace, billIn, MATS, NOMINAL, placeIssues, qualityMix } from '../src/sim/designCore';
import { advised, estimate, inClass, readyTemplates, REDESIGN, revise, roleScore } from '../src/sim/design';
import { validateCommand, validateShape, type Command } from '../src/sim/commands';
import { reconcileAll } from '../src/sim/economy';
import { MARK_MAX } from '../src/sim/raceMark';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES, type SpeciesDesign } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { designIssues, designStats, latest, newBook, PART, PARTS, spawnVehicle, statsOf, styleOf, template, vehicleStats, wearOf } from '../src/sim/vehicles';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import { VEHICLE_CLASSES, VEHICLE_SLOTS, type GameState, type MaterialMap, type Quality4, type Unit, type VehicleRole, type VehicleStyle, type WorldConfig } from '../src/sim/types';
import { undesign, unstore } from './old';
import { setOne, setQuality, setStock } from './stock';
import { onHand } from '../src/sim/stores';

const D = DEFAULT_SPECIES;
const cfg = (o: Partial<WorldConfig> = {}): WorldConfig => ({ ...DEFAULT_CONFIG, seed: 'v1', species: structuredClone(D), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, ...o });
const RICH: MaterialMap = { steel: 900, components: 300, wire: 200, alloy: 200, highAlloy: 200, composite: 200, ceramic: 200, refractory: 50, biomass: 400, silicate: 900, carbon: 900, semiconductor: 40, cell: 40 };
const TECHS = ['C_VEHICLES', 'B_GEOLOGY', 'B_REFINING', 'B_ALLOYS', 'B_MATERIALS', 'B_STORAGE'];
/** A colony with a plant, technologies and stock (declared set-up). */
function works(o: { bio?: boolean; species?: SpeciesDesign; techs?: string[]; stock?: MaterialMap; quality?: Record<string, Quality4>; temp?: number; cfg?: Partial<WorldConfig> } = {}) {
  const s = new Session(createWorld(cfg({ species: o.species ?? structuredClone(D), ...o.cfg })));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const b = s.state.bodies.find((x) => x.id === s.state.homeBodyId)!;
  const sec = b.sectors.find((q) => q.owner === st.id && (q.buildings.storage ?? 0) > 0)!;
  Object.assign(sec.buildings, { geothermal: 20, pylon: 1, ...(o.bio ? { biolab: 1 } : { workshop: 1 }) });
  st.research!.done = [...new Set([...st.research!.done, ...(o.bio ? ['A_BIOMASS', 'A_HUSBANDRY'] : []), ...(o.techs ?? TECHS)])].sort();
  st.vehicles = newBook(o.bio ? 'biological' : 'mechanical');
  reconcileAll(s.state);
  setStock(s.state, col, { ...(o.stock ?? RICH) }, o.quality && structuredClone(o.quality));
  if (o.temp !== undefined) b.climate!.tempK = o.temp;
  const check = (cmd: Command) => validateCommand(s.state, { issuer: st.id, cmd });
  const send = (cmd: Command) => {
    const v = check(cmd);
    if (v.ok) {
      s.submit({ issuer: st.id, cmd });
      s.tick();
    }
    return v;
  };
  const style = styleOf(st);
  const design = (x: Partial<Extract<Command, { type: 'vehicle'; op: 'design' }>> = {}) => send({ type: 'vehicle', op: 'design', name: 'A', cls: 'land', role: 'scout', parts: { ...template('land', 'scout', style) }, ...x } as Command);
  const vehicles = () => s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id);
  return { s, st, col, b, sec, check, send, design, vehicles, style };
}

describe('ARAÇ-TASARIM-1 figures', () => {
  it('own class at base quality is exactly the old vehicle, for every template and part', () => {
    for (const style of ['mechanical', 'biological'] as const) for (const cls of VEHICLE_CLASSES) for (const role of ['scout', 'transport'] as const) {
      const parts = template(cls, role, style);
      const old = vehicleStats(parts);
      const now = designStats({ parts, style });
      // ARAÇ-TASARIM-3: the bill (cells over the first 1000 kWh are paid), weight and drive of a plain template stay; burn, range and sensors follow the new rules.
      // A transport aircraft is made of parts new in ARAÇ-TASARIM-3 (wide wing, air hold): no old vehicle has them, so there is no old speed to keep.
      for (const k of [...(old.fuelCap > 1000 && old.carrier === 'battery' ? [] : (['cost', 'work'] as const)), 'massT', ...(cls === 'air' && role === 'transport' ? [] : (['speedKmh'] as const)), 'fuelCap', 'cargoT', 'carrier', 'strength'] as const) expect(now[k], `${cls} ${role} ${k}`).toEqual(old[k]);
      expect(old.massT).toBe(VEHICLE_SLOTS.reduce((a, s) => a + (PART.get(parts[s] ?? '')?.massT ?? 0), 0));
      for (const t of [100, 288, 400]) expect(wearOf(now, cls, t)).toBe(wearOf(old, cls, t));
    }
    // A look without a quality (any vehicle from before) never reads its classes' strength.
    expect(statsOf({ parts: { ...template('land', 'scout', 'mechanical'), hull: 'm_light' } }).strength).toBe(1000);
  });

  it('a class changes tonnes, mass, wear and heat, and nothing is free: each other class costs more value', () => {
    for (const style of ['mechanical', 'biological'] as const) {
      const parts = template('land', 'transport', style);
      const own = designStats({ parts, style });
      for (const m of Object.keys(MATS[style].classes) as (keyof MaterialMap)[]) {
        if (m === MATS[style].own) continue;
        const s = designStats({ parts, style, mats: inClass(style, parts, m)! });
        expect(s.cost[MATS[style].own] ?? 0).toBeLessThan(own.cost[MATS[style].own]!);
        expect(s.cost[m]).toBeGreaterThan(0);
        expect([s.massT, s.strength, s.heatK]).not.toEqual([own.massT, own.strength, own.heatK]);
      }
    }
    const steel = PART.get('m_frame')!.cost;
    expect(billIn('mechanical', steel, 'alloy')).toEqual({ components: 2, alloy: 6 });
    expect(billIn('mechanical', steel, undefined)).toBe(steel);
  });

  it('quality acts: mass on speed, strength on wear, heat on the climate it stands, loss on what it burns', () => {
    const d = { parts: { ...template('land', 'transport', 'mechanical'), tank: 'm_tank_l' }, style: 'mechanical' as VehicleStyle };
    const base = designStats(d);
    expect(designStats(d, [1200, 1000, 1000, 1000]).speedKmh).toBeLessThan(base.speedKmh);
    const strong = designStats(d, [1000, 1500, 1000, 1000]);
    expect(wearOf(strong, 'land', 100)).toBeLessThan(wearOf(base, 'land', 100));
    const hot = designStats(d, [1000, 1000, 1300, 1000]);
    expect([wearOf(base, 'land', 375), wearOf(hot, 'land', 375)]).toEqual([50, 0]);
    const lossy = designStats(d, [1000, 1000, 1000, 1250]);
    expect([lossy.burn100 > base.burn100, lossy.rangeKm < base.rangeKm]).toEqual([true, true]);
  });

  it('a class in stock is weighed once: only what conducts gives loss, only the body gives strength', () => {
    const q = { steel: [1000, 1400, 1100, 1000], wire: [1000, 200, 200, 1500] } as never;
    expect(qualityMix({ stock: {}, quality: q }, { steel: 10, wire: 10 })).toEqual([1000, 1400, 1100, 1500]);
    expect(qualityMix({ stock: {}, quality: q }, { silicate: 5 })).toEqual([1000, 1000, 1000, 1000]);
    expect(qualityMix(null, { steel: 3 })).toEqual(NOMINAL);
  });
});

describe('ARAÇ-TASARIM-1 production', () => {
  const Q: Record<string, Quality4> = { steel: [1100, 1500, 1200, 1000], wire: [1000, 1000, 1000, 1300], components: [1000, 1000, 1000, 1200] };
  it('the quality is that of the tonnes taken; stock that changes later moves the estimate, not the vehicle', () => {
    const w = works({ quality: Q });
    expect(w.design().ok).toBe(true);
    const bp = latest(w.st.vehicles!, 1)!;
    const promised = estimate(w.col, bp);
    expect(w.send({ type: 'vehicle', op: 'produce', bodyId: w.b.id, bp: 1 }).ok).toBe(true);
    const order = w.col.vehicleOrders![0]!;
    expect(order.q).toEqual(qualityMix({ stock: {}, quality: Q as never }, order.cost));
    setQuality(w.s.state, w.col, { steel: [1000, 700, 900, 1000] });
    for (let h = 0; h < 200 && !w.vehicles().length; h++) w.s.run(60);
    const v = w.vehicles()[0]!.vehicle!;
    expect(v.look.q).toEqual(order.q);
    expect(statsOf(v.look)).toEqual(promised);
    expect(estimate(w.col, bp).strength).toBeLessThan(statsOf(v.look).strength);
    expect(validateState(w.s.state)).toEqual([]);
  });

  it('an order takes its bill once; cancelling an untouched one gives back every tonne', () => {
    const w = works();
    w.design({ mats: { hull: 'alloy', drive: 'highAlloy' } });
    const before = { ...w.col.stock };
    const v = w.check({ type: 'vehicle', op: 'produce', bodyId: w.b.id, bp: 1, count: 2 });
    expect(v.ok).toBe(true);
    w.s.submit({ issuer: w.st.id, cmd: { type: 'vehicle', op: 'produce', bodyId: w.b.id, bp: 1, count: 2 } });
    w.s.tick();
    const cost = designStats(latest(w.st.vehicles!, 1)!).cost;
    for (const m of ['alloy', 'highAlloy', 'steel', 'components'] as const) expect(before[m]! - w.col.stock[m]!, m).toBe(2 * (cost[m] ?? 0));
    expect([cost.alloy, cost.highAlloy]).toEqual([6, 4]);
    for (const o of [...w.col.vehicleOrders!]) if (o.done === 0) w.send({ type: 'vehicle', op: 'cancel', bodyId: w.b.id, orderId: o.id });
    expect(w.col.vehicleOrders ?? []).toEqual([]);
    for (const m of ['alloy', 'highAlloy', 'steel', 'components'] as const) expect(w.col.stock[m], m).toBe(before[m]);
  });

  it('a revision leaves built and queued vehicles as they are; a retrofit buys only what changed and mixes the quality by weight', () => {
    const w = works({ quality: Q });
    w.design();
    w.send({ type: 'vehicle', op: 'produce', bodyId: w.b.id, bp: 1, count: 2 });
    for (let h = 0; h < 200 && w.vehicles().length < 2; h++) w.s.run(60);
    const [a, b] = w.vehicles() as [Unit, Unit];
    const was = structuredClone(a.vehicle!.look);
    setStock(w.s.state, w.col, { ...RICH }, { alloy: [1000, 2000, 1000, 1000] });
    expect(w.design({ bp: 1, mats: { hull: 'alloy' } }).ok).toBe(true);
    expect([a.vehicle!.look, a.vehicle!.rev]).toEqual([was, 1]);
    const r = w.send({ type: 'vehicle', op: 'retrofit', unitId: a.id });
    expect(r).toEqual({ ok: true });
    const o = w.col.vehicleOrders!.find((x) => x.kind === 'retrofit')!;
    expect(o.cost).toEqual({ alloy: 6, components: 2 });
    for (let h = 0; h < 200 && a.vehicle!.rev === 1; h++) w.s.run(60);
    expect(a.vehicle!.look.mats).toEqual({ hull: 'alloy' });
    expect(b.vehicle!.look.mats).toBeUndefined();
    const mixed = a.vehicle!.look.q![1];
    expect(mixed).toBeGreaterThan(was.q![1]);
    expect(mixed).toBeLessThan(2000);
    expect(validateState(w.s.state)).toEqual([]);
  });

  it('a final order can name a template; its classes are part of the need and of the one design it makes', () => {
    const w = works({ stock: { silicate: 900, iron: 900, carbon: 900, copper: 900, components: 40, wire: 40, steel: 40 } });
    expect(w.send({ type: 'final', op: 'add', bodyId: w.b.id, cls: 'land', role: 'scout', tpl: 'light', count: 2 }).ok).toBe(true);
    expect(w.col.finals![0]!.tpl).toBe('light');
    expect(w.col.need?.alloy).toBeGreaterThan(0);
    setStock(w.s.state, w.col, { ...w.col.stock, ...RICH });
    for (let h = 0; h < 300 && w.vehicles().length < 2; h++) w.s.run(60);
    expect(w.vehicles().length).toBe(2);
    expect(w.st.vehicles!.blueprints.length).toBe(1);
    expect(w.st.vehicles!.blueprints[0]).toMatchObject({ tpl: 'light', mats: { hull: 'alloy' }, schema: 3 });
    expect(validateState(w.s.state)).toEqual([]);
  });
});

describe('ARAÇ-TASARIM-1 templates', () => {
  it('every offered template is either buildable or says why, for every class, role and style', () => {
    for (const bio of [false, true]) for (const techs of [['C_VEHICLES'], TECHS]) for (const temp of [100, 288, 400]) {
      const w = works({ bio, techs, temp });
      for (const cls of VEHICLE_CLASSES) for (const role of ['scout', 'transport'] as VehicleRole[]) {
        const list = readyTemplates(w.s.state, w.st, w.b, cls, role);
        expect(list[0]!.id).toBe('std');
        expect(list[0]!.score).toBe(1000);
        for (const t of list) {
          expect(t.why.length).toBeGreaterThan(5);
          expect(designIssues(w.s.state, w.st, cls, w.style, t.parts, t.mats)).toEqual(t.issues);
        }
        // The pressure hull already takes a machine submarine's one shield slot.
        expect(list.some((t) => t.id === 'env')).toBe(temp !== 288 && !(cls === 'sub' && !bio));
        const env = list.find((t) => t.id === 'env');
        if (env) expect([wearOf(designStats({ ...env, style: w.style }), cls, temp) <= (cls === 'air' ? 14 : 0), advised(list) === 'env']).toEqual([true, true]);
        else expect(advised(list)).toBe('std');
      }
    }
  });

  it('two peoples of one base element get the same figures and different bodies; no seed or people moves a figure', () => {
    const other: SpeciesDesign = { ...structuredClone(D), name: 'Öbür', anatomy: { ...D.anatomy, size: 'large', tail: 'long' } };
    const a = works();
    const b = works({ species: other });
    a.design({ tpl: 'std' });
    b.design({ tpl: 'std' });
    const [x, y] = [a.st.vehicles!.blueprints[0]!, b.st.vehicles!.blueprints[0]!];
    expect(x.art!.base).toBe(y.art!.base);
    expect(x.art!.mark).not.toBe(y.art!.mark);
    expect(designStats(x)).toEqual(designStats(y));
    const s = designStats(x);
    for (const seed of [0, 1, 99999]) expect(designStats({ ...x, seed } as never)).toEqual(s);
    expect(roleScore(s, 'scout', 'land', 288)).toBe(roleScore(designStats(y), 'scout', 'land', 288));
  });

  it('automatic places of every people never collide; a hand-made collision or a wrong place is refused', () => {
    for (let k = 0; k < 400; k++) {
      const mark = Math.floor((MARK_MAX / 400) * k) + k;
      for (const style of ['mechanical', 'biological'] as const) for (const cls of VEHICLE_CLASSES) for (const role of ['scout', 'transport'] as const) {
        const parts = template(cls, role, style);
        const p = autoPlace(parts, mark);
        expect(placeIssues(parts, p, (s) => s)).toEqual([]);
      }
    }
    const parts = { ...template('land', 'scout', 'mechanical'), sensor: 'm_camera' };
    const w = works();
    expect(w.design({ parts, place: { tank: { x: 400, y: 300, rot: 0, scale: 1300 } } })).toMatchObject({ ok: false });
    expect(w.design({ parts, place: { sensor: { x: 40, y: 20, rot: 5, scale: 1100 } } }).ok).toBe(true);
    expect(w.st.vehicles!.blueprints[0]!.place).toEqual({ sensor: { x: 40, y: 20, rot: 5, scale: 1100 } });
  });
});

describe('ARAÇ-TASARIM-1 commands, saves and views', () => {
  it('the host takes choices only: stated figures are dropped, wrong classes, slots and places refused', () => {
    const w = works({ techs: ['C_VEHICLES', 'B_GEOLOGY', 'B_ALLOYS'] });
    const base = { type: 'vehicle', op: 'design', name: 'A', cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical') };
    const shape = (x: object) => { const v = validateShape({ issuer: w.st.id, cmd: { ...base, ...x } }); return v.ok ? null : v.reason; };
    for (const x of [{ mats: { sensor: 'alloy' } }, { mats: { hull: 'gold' } }, { mats: {} }, { mats: { hull: 'steel' } }, { place: { hull: { x: 0, y: 0, rot: 0, scale: 1000 } } }, { place: { tank: { x: 0.5, y: 0, rot: 0, scale: 1000 } } }, { place: { tank: { x: 0, y: 0, rot: 0, scale: 5000 } } }, { place: { tank: { x: 0, y: 0, rot: 0, scale: 1000, speed: 9 } } }, { tpl: 'cheat' }]) expect(shape(x), JSON.stringify(x)).not.toBeNull();
    expect(shape({ mats: { hull: 'alloy' } })).toBeNull();
    // A body class of the other family, and one not researched yet.
    expect(w.design({ mats: { hull: 'ceramic' } as never })).toMatchObject({ ok: false });
    expect(w.design({ mats: { hull: 'composite' } })).toMatchObject({ ok: false });
    expect(w.design({ cost: { steel: 0 }, speedKmh: 999, q: [1, 9000, 9000, 1], art: { style: 'shell', base: 'boron' }, schema: 9 } as never).ok).toBe(true);
    const bp = w.st.vehicles!.blueprints[0]!;
    expect(Object.keys(bp).sort()).toEqual(['art', 'catalog', 'cls', 'forms', 'id', 'name', 'parts', 'place', 'rev', 'role', 'schema', 'seed', 'style', 'tick']);
    expect(designStats(bp)).toEqual(designStats({ parts: base.parts, style: 'mechanical' }));
  });

  it('another player sees the shape of a vehicle, never its materials or their quality', () => {
    const w = works({ quality: { steel: [1100, 1500, 1200, 1000] } });
    w.design({ mats: { hull: 'highAlloy' } });
    const u = spawnVehicle(w.s.state, w.st.id, w.b, latest(w.st.vehicles!, 1)!, w.sec.index, [1100, 1500, 1200, 1000]);
    const other = w.s.state.states[1]!;
    // Declared set-up: the other people holds the tile next door and sees the vehicle from it.
    w.b.sectors[(w.sec.index + 1) % w.b.sectors.length]!.owner = other.id;
    (other.known ??= {})[String(w.b.id)] = structuredClone(w.st.known![String(w.b.id)]!);
    const seen = projectState(w.s.state, other.id).units.find((x) => x.id === u.id)!;
    expect(Object.keys(seen.vehicle!)).toEqual(['look']);
    expect(Object.keys((seen.vehicle as { look: object }).look).sort()).toEqual(['art', 'cls', 'forms', 'parts', 'place', 'seed', 'style']);
    const text = JSON.stringify(seen.vehicle);
    expect(text).not.toMatch(/highAlloy|1500|"q"/);
    expect(projectState(w.s.state, w.st.id).units.find((x) => x.id === u.id)!.vehicle).toEqual(u.vehicle);
  });

  it('host and client agree tick by tick, and the host decides what a design is', () => {
    const w = works();
    const net = new LoopbackNetwork(20, 0, 'v1-net');
    const host = new Host(w.s, net, { adminStateId: w.st.id, snapshotEvery: 30 });
    const c = new Client('A', net);
    c.join(w.st.id);
    net.advance(2000);
    c.command({ type: 'vehicle', op: 'design', name: 'Ağdan', cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical'), mats: { hull: 'alloy' }, tpl: 'light', cost: {}, speedKmh: 500 } as never);
    c.command({ type: 'vehicle', op: 'design', name: 'Hile', cls: 'land', role: 'scout', parts: { ...template('land', 'scout', 'mechanical'), hull: 'b_carapace' } } as never);
    for (let t = 0; t < 200; t++) {
      net.advance(50);
      host.tick();
    }
    net.advance(5000);
    const mine = c.view!.states.find((x) => x.id === w.st.id)! as GameState['states'][number];
    expect(mine.vehicles!.blueprints.map((b) => b.name)).toEqual(['Ağdan']);
    expect(mine.vehicles).toEqual(w.st.vehicles);
  });

  it('a real ENDÜSTRİ-2.1 save (v19, written by 93ed56b): only the data version is added, and its vehicles do what they did there', () => {
    const text = readFileSync(new URL('./fixtures/save-v19-e21-species.json', import.meta.url), 'utf8');
    const exp = JSON.parse(readFileSync(new URL('./fixtures/save-v19-e21-species.expected.json', import.meta.url), 'utf8')) as { vehicles: Unit[]; stock: MaterialMap; orders: unknown[]; blueprints: { id: number; rev: number }[] };
    const old = (JSON.parse(text) as { state: GameState }).state;
    const { state, migratedFrom, log } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([19, 27]);
    const plainState = unstore(structuredClone(state));
    expect({ ...plainState, schema: 19, states: undesign(plainState.states) }).toEqual(old);
    expect(state.states[0]!.vehicles!.blueprints.length).toBeGreaterThanOrEqual(3);
    const s = new Session(state, log);
    // LOJİSTİK-1: carriers without a task carry now; kept by the player (`lock`) they do what the old code had them do.
    const held = s.state.units.filter((u) => u.vehicle && statsOf(u.vehicle.look).holdT);
    for (const u of held) u.vehicle!.lock = true;
    s.run(60 * 24 * 2);
    for (const u of held) delete u.vehicle!.lock;
    expect(validateState(s.state)).toEqual([]);
    const st = s.state.states[0]!;
    // Vehicles finished before the save: every field as the old code had it. New ones have later ids (loads take some since LOJİSTİK-1) and may carry the quality of their materials.
    const mine = s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id);
    const before = new Set(old.units.map((u) => u.id));
    const plain = (u: Unit) => (before.has(u.id) ? u : { bp: u.vehicle!.bp, rev: u.vehicle!.rev, parts: u.vehicle!.look.parts });
    expect(mine.map(plain)).toEqual(exp.vehicles.map(plain));
    expect(mine.filter((u) => before.has(u.id)).length).toBeGreaterThanOrEqual(3);
    expect(onHand(st.life!.colonies[0]!)).toEqual(exp.stock); // in the stores and on the way between them
    expect(hashState(loadSave(createSave(s.state, [])).state)).toBe(hashState(s.state));
  });

  it('damaged design data is refused on load', () => {
    const w = works();
    w.design({ mats: { hull: 'alloy' } });
    spawnVehicle(w.s.state, w.st.id, w.b, latest(w.st.vehicles!, 1)!, w.sec.index, NOMINAL);
    const bad = (f: (s: GameState) => void) => {
      const s = structuredClone(w.s.state);
      f(s);
      return validateState(s).length > 0;
    };
    const bp = (s: GameState) => s.states[0]!.vehicles!.blueprints[0]! as unknown as Record<string, unknown>;
    const look = (s: GameState) => s.units.find((u) => u.kind === 'vehicle')!.vehicle!.look as unknown as Record<string, unknown>;
    expect(bad(() => undefined)).toBe(false);
    expect(bad((s) => delete bp(s).schema)).toBe(true);
    expect(bad((s) => (bp(s).mats = { hull: 'gold' }))).toBe(true);
    expect(bad((s) => (bp(s).mats = { protect: 'alloy' }))).toBe(true);
    expect(bad((s) => (bp(s).tpl = 'x'))).toBe(true);
    expect(bad((s) => (look(s).q = [1000, 1000, 1000]))).toBe(true);
    expect(bad((s) => (look(s).art = { style: 'x', base: 'carbon' }))).toBe(true);
    expect(bad((s) => (look(s).place = { tank: { x: 9999, y: 0, rot: 0, scale: 1000 } }))).toBe(true);
  });
});

describe('ARAÇ-TASARIM-1 the AI', () => {
  it('answers a climate and a plentiful class, and then leaves its design alone', () => {
    const w = works({ temp: 100, techs: [...TECHS, 'A_AQUA_LIFE'], stock: { steel: 200, components: 100, wire: 100 } });
    const std = template('land', 'scout', 'mechanical');
    const day = 1440;
    w.s.state.tick = REDESIGN.days * day;
    const ask = (d: { parts: typeof std; mats?: never }) => revise(w.s.state, w.st, w.col, w.b, { cls: 'land', role: 'scout', tick: 0, ...d });
    const shield = ask({ parts: std })!;
    expect([shield.parts.protect, shield.tpl]).toEqual(['m_thermal', 'env']);
    expect(ask({ parts: shield.parts })).toBeNull();
    // Just redesigned: nothing for ten days.
    expect(revise(w.s.state, w.st, w.col, w.b, { cls: 'land', role: 'scout', tick: w.s.state.tick - 60, parts: std })).toBeNull();
    // No probe yet and geology known: at once.
    expect(revise(w.s.state, w.st, w.col, w.b, { cls: 'land', role: 'scout', tick: w.s.state.tick, parts: { ...std, sensor: 'm_camera' } })!.parts.sensor).toBe('m_sampler');
    // A submarine has no room for a second shield: a strong body when the class is plentiful, back to steel when it ran out.
    const sub = { cls: 'sub' as const, role: 'scout' as const, tick: 0, parts: template('sub', 'scout', 'mechanical') };
    expect(revise(w.s.state, w.st, w.col, w.b, sub)).toBeNull();
    setOne(w.s.state, w.col, 'highAlloy', 500);
    const tough = revise(w.s.state, w.st, w.col, w.b, sub)!;
    expect([tough.tpl, tough.mats?.hull]).toEqual(['tough', 'highAlloy']);
    expect(revise(w.s.state, w.st, w.col, w.b, { ...sub, mats: tough.mats! })).toBeNull();
    setOne(w.s.state, w.col, 'highAlloy', 0);
    expect(revise(w.s.state, w.st, w.col, w.b, { ...sub, mats: tough.mats! })).toEqual({ parts: sub.parts });
  });

  it('the same world gives the same designs twice, with few revisions', () => {
    const run = () => {
      const s = new Session(createWorld(cfg({ seed: 'v1-ai', stateCount: 3 })));
      s.run(60 * 24 * 40);
      return s;
    };
    const a = run();
    expect(hashState(run().state)).toBe(hashState(a.state));
    expect(validateState(a.state)).toEqual([]);
    // BİLİM-2 A (declared): 4 -> 5. The computer states of this world are other species now (DEC-0120), and one of them enlarges
    // the tank of its scout four times as the unknown ground moves away (one small tank, two, a large one, two, four): one way, never back.
    for (const st of a.state.states.slice(1)) for (const b of st.vehicles?.blueprints ?? []) expect(b.rev).toBeLessThanOrEqual(5);
  }, 60000);

  it('knows every carrying part in the table', () => {
    for (const p of PARTS) if (['hull', 'drive', 'tank'].includes(p.slot) && !['m_airframe', 'm_prop'].includes(p.id)) expect(Object.keys(MATS[p.style].classes).some((m) => p.cost[m as never]), p.id).toBe(true);
  });
});
