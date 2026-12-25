/** ARAÇ-TASARIM-2: pieces, symmetry, rules and figures; editor steps; drafts, saves, views, network. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORMS, formsFor, ownForms } from '../src/sim/designCore';
import { mirrored, ORNAMENT, ORNAMENTS, pairKind, pieceBox, pieceKey, PIECE_MAX, piecesOf, piecesShape, pieceTroubles, seat, sits, skinOf, workOf } from '../src/sim/pieces';
import { add, bodyOf, cycleSymmetry, duplicate, fromTemplate, moveTo, partner, pieceAt, put, remove, resetPlaces, setForm, setMat, sheetOf, sizeTo, step, swap, turnTo, type Past, type Sheet } from '../src/app/designEdit';
import { finalCheck } from '../src/sim/finals';
import { validateCommand, validateShape, type Command } from '../src/sim/commands';
import { reconcileAll } from '../src/sim/economy';
import { hashState, Session } from '../src/sim/session';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import { designDress, designIssues, designStats, latest, newBook, PART, retrofitCost, spawnVehicle, statsOf, styleOf, template, vehicleStats } from '../src/sim/vehicles';
import { createSave, loadSave } from '../src/persist/save';
import { validateState } from '../src/persist/validate';
import { projectState } from '../src/net/view';
import { Host } from '../src/net/host';
import { Client } from '../src/net/client';
import { LoopbackNetwork } from '../src/net/transport';
import { VEHICLE_CLASSES, VEHICLE_SLOTS, type DesignPiece, type GameState, type MaterialMap, type Unit, type VehicleClass, type VehicleStyle, type WorldConfig } from '../src/sim/types';
import { setStock } from './stock';
import { unstore } from './old';
import { onHand } from '../src/sim/stores';

const cfg = (o: Partial<WorldConfig> = {}): WorldConfig => ({ ...DEFAULT_CONFIG, seed: 'v2', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000, ...o });
const RICH: MaterialMap = { steel: 900, components: 300, wire: 200, alloy: 200, highAlloy: 200, composite: 200, ceramic: 200, refractory: 50, biomass: 400, silicate: 900, carbon: 900, semiconductor: 40, cell: 40 };
/** A colony with a plant, technologies and stock (declared set-up). */
function works(o: { bio?: boolean; techs?: string[] } = {}) {
  const s = new Session(createWorld(cfg()));
  const st = s.state.states[0]!;
  const col = st.life!.colonies[0]!;
  const b = s.state.bodies.find((x) => x.id === s.state.homeBodyId)!;
  const sec = b.sectors.find((q) => q.owner === st.id && (q.buildings.storage ?? 0) > 0)!;
  Object.assign(sec.buildings, { geothermal: 20, pylon: 1, ...(o.bio ? { biolab: 1 } : { workshop: 1 }) });
  st.research!.done = [...new Set([...st.research!.done, ...(o.bio ? ['A_BIOMASS', 'A_HUSBANDRY'] : []), ...(o.techs ?? ['C_VEHICLES', 'B_GEOLOGY', 'B_REFINING', 'B_ALLOYS', 'B_MATERIALS', 'B_STORAGE'])])].sort();
  st.vehicles = newBook(o.bio ? 'biological' : 'mechanical');
  reconcileAll(s.state);
  setStock(s.state, col, { ...RICH });
  const send = (cmd: Command) => {
    const v = validateCommand(s.state, { issuer: st.id, cmd });
    if (v.ok) {
      s.submit({ issuer: st.id, cmd });
      s.tick();
    }
    return v;
  };
  const style = styleOf(st);
  const design = (x: object = {}) => send({ type: 'vehicle', op: 'design', name: 'A', cls: 'land', role: 'scout', parts: { ...template('land', 'scout', style) }, ...x } as Command);
  return { s, st, col, b, sec, send, design, style };
}
const sheet = (cls: VehicleClass = 'land', style: VehicleStyle = 'mechanical', role: 'scout' | 'transport' = 'scout'): Sheet => ({ cls, role, parts: template(cls, role, style), mats: {}, place: null, forms: null, pieces: [], tpl: 'std' });
const troubles = (s: Sheet) => pieceTroubles(bodyOf(s), (x) => x);
const must = <T>(v: T | null): T => {
  if (v === null) throw new Error('null');
  return v;
};

describe('ARAÇ-TASARIM-2 pieces and symmetry', () => {
  it('every ornament and every working piece finds a seat on every body it belongs to', () => {
    for (const [cls, style] of VEHICLE_CLASSES.flatMap((c) => (['mechanical', 'biological'] as const).map((s) => [c, s] as const))) {
      for (const hull of [...PART.values()].filter((p) => p.slot === 'hull' && p.style === style && p.classes.includes(cls))) {
        const s = swap(sheet(cls, style), style, 'hull', hull.id);
        const ids = [...ORNAMENTS.filter((o) => (!o.style || o.style === style) && (o.classes ?? [cls]).includes(cls)).map((o) => o.id), ...[...PART.values()].filter((p) => workOf(p.id) && p.style === style && p.classes.includes(cls)).map((p) => p.id)];
        for (const id of ids) {
          const r = must(add(s, id));
          expect(troubles(r.sheet), `${hull.id} + ${id}`).toEqual([]);
        }
      }
    }
  });

  it('a loose, crowded or wrongly fixed piece is named; ornaments may overlap, working parts may not', () => {
    const s = sheet();
    const a = must(add(s, 'd_antenna'));
    expect(troubles(a.sheet)).toEqual([]);
    expect(troubles(moveTo(a.sheet, a.sel, 0, 1800))[0]).toMatchObject({ at: a.sel, text: expect.stringContaining('gövdeye değmiyor') as string });
    const p = pieceAt(a.sheet, a.sel)!;
    const with2 = (q: Partial<DesignPiece>[]): Sheet => ({ ...a.sheet, pieces: q.map((x, i) => ({ ...p, ...x, n: i + 1 })) });
    expect(troubles(with2([{}, { part: 'd_stack', y: 800 }]))).toEqual([]);
    expect(troubles(with2([{ on: 'belly' }]))[0]!.text).toContain('bağlanamaz');
    const t = must(add(s, 'm_tank_s'));
    const q = pieceAt(t.sheet, t.sel)!;
    expect(troubles({ ...t.sheet, pieces: [q, { ...q, n: 2 }] })[0]!.text).toContain('üst üste');
    // The far side of the body is another place.
    expect(troubles({ ...t.sheet, pieces: [q, { ...q, n: 2, far: true }] })).toEqual([]);
    const four = [0, 1, 2, 3].map((i) => ({ ...q, n: i + 1, x: i % 2 ? -q.x : q.x, ...(i > 1 ? { far: true as const } : {}) }));
    expect(troubles({ ...t.sheet, pieces: four }).some((x) => x.text.includes('en çok 3'))).toBe(true);
  });

  it('a pair mirrors position, turn and facing, across and along; a twin is an exact inverse', () => {
    const p: DesignPiece = { n: 1, part: 'd_fin', on: 'top', x: 210, y: 800, rot: 25, scale: 900 };
    const across = mirrored(p, 'across', 2, 1);
    expect(across).toEqual({ ...p, n: 2, sym: 1, far: true });
    const along = mirrored(p, 'along', 2, 1);
    expect(along).toMatchObject({ x: -210, y: 800, rot: -25, mirror: true, on: 'top' });
    for (const how of ['across', 'along'] as const) {
      const { sym: _s, ...back } = mirrored(mirrored(p, how, 2, 1), how, 1, 1);
      expect(back).toEqual(p);
      expect(pairKind(p, mirrored(p, how, 2, 1))).toBe(how);
    }
    expect(mirrored({ ...p, on: 'nose' }, 'along', 2, 1).on).toBe('tail');
    expect(mirrored({ ...p, x: 0, rot: 180 }, 'along', 2, 1)).toMatchObject({ x: 0, rot: 180 });
    expect(pairKind(p, { ...along, rot: 25 })).toBeNull();
  });

  it('a box turns in the real proportions of the body', () => {
    const b = pieceBox({ part: 'd_antenna', x: 0, y: 0, rot: 0, scale: 1000 });
    expect([b.w, b.h]).toEqual([50, 700]);
    const t = pieceBox({ part: 'd_antenna', x: 0, y: 0, rot: 90, scale: 1000 });
    expect([t.w, t.h]).toEqual([Math.round(700 / 3.3), 165]);
    expect(pieceBox({ part: 'd_antenna', x: 0, y: 0, rot: -90, scale: 1000 })).toEqual(t);
    expect(pieceBox({ part: 'd_antenna', x: 0, y: 0, rot: 180, scale: 1000 })).toEqual(b);
    for (const hull of ['m_frame', 'm_light', 'm_sealed', 'm_airframe', 'b_carapace', 'b_glider', 'b_lamina', 'b_mantle']) for (let x = -500; x <= 500; x += 20) expect(skinOf(hull, x).hi).toBeGreaterThan(skinOf(hull, x).lo);
    expect(seat('m_frame', { n: 1, part: 'd_antenna', on: 'top', x: 0, y: 5000, rot: 0, scale: 1000 }, 260)).toBeNull();
  });

  it('one canonical list reads slots and pieces alike', () => {
    let s = sheet();
    const t = must(add(s, 'm_tank_s'));
    s = setMat(t.sheet, 'mechanical', t.sel, 'alloy');
    s = cycleSymmetry(s, 'tank');
    const rows = piecesOf(bodyOf(s), VEHICLE_SLOTS);
    expect(rows.map((r) => r.job)).toEqual(['hull', 'drive', 'power', 'tank', 'sensor', 'tank', 'tank']);
    for (const r of rows) for (const k of ['part', 'on', 'x', 'y', 'rot', 'scale'] as const) expect(r[k], `${r.part} ${k}`).toBeDefined();
    expect(rows.filter((r) => r.sym === 101).map((r) => r.slot ?? 'piece')).toEqual(['tank', 'piece']);
    expect(rows.find((r) => r.mat === 'alloy')!.n).toBe(t.sel);
  });
});

describe('ARAÇ-TASARIM-2 figures', () => {
  const base = () => sheet('land', 'mechanical', 'scout');
  const stats = (s: Sheet) => designStats({ parts: s.parts, mats: s.mats, pieces: s.pieces });

  it('a single piece is paid once, a pair twice, and each gives exactly what its part gives', () => {
    const s = base();
    const now = stats(s);
    const one = must(add(s, 'm_tank_s'));
    const a = stats(one.sheet);
    expect(a.cost.steel! - now.cost.steel!).toBe(PART.get('m_tank_s')!.cost.steel);
    expect(a.fuelCap - now.fuelCap).toBe(1000);
    expect(a.massT).toBeGreaterThan(now.massT);
    const pair = cycleSymmetry(one.sheet, one.sel);
    expect(pair.pieces.length).toBe(2);
    const b = stats(pair);
    expect(b.cost.steel! - now.cost.steel!).toBe(2 * PART.get('m_tank_s')!.cost.steel!);
    expect(b.fuelCap - now.fuelCap).toBe(2000);
    expect(b.rangeKm).toBeGreaterThan(a.rangeKm);
    let back = cycleSymmetry(pair, one.sel);
    if (back.pieces.length > 1) back = cycleSymmetry(back, one.sel);
    expect(stats(back).cost).toEqual(a.cost);
  });

  it('place, turn, size, facing and form change no figure; an ornament only costs and weighs', () => {
    let s = base();
    const t = must(add(s, 'm_tank_s'));
    s = t.sheet;
    const now = stats(s);
    for (const f of [sizeTo(s, t.sel, 1300), sizeTo(s, t.sel, 700), turnTo(s, t.sel, 90), moveTo(s, t.sel, 300, 300), setForm(s, 'hull', 2, undefined), setForm(s, 'drive', 1, undefined)]) expect(stats(f)).toEqual(now);
    for (const o of ORNAMENTS.filter((x) => x.style !== 'biological')) {
      const d = stats(must(add(base(), o.id)).sheet);
      const plain = stats(base());
      for (const k of ['fuelCap', 'cargoT', 'sight', 'sampler', 'pressure', 'thermal', 'lifeCap', 'strength', 'heatK'] as const) expect(d[k], `${o.id} ${k}`).toBe(plain[k]);
      expect(d.speedKmh).toBeLessThanOrEqual(plain.speedKmh);
      // Since ARAÇ-TASARIM-3 a single small one is some kilograms: a handful is what the scale shows.
      expect(o.kg).toBeGreaterThan(0);
      expect(d.massT).toBeGreaterThanOrEqual(plain.massT);
      expect(Object.values(o.cost).reduce((a, v) => a + v!, 0)).toBeGreaterThan(0);
    }
  });

  it('a second sensor adds what the first cannot do, not twice the sight; without pieces every old figure stands', () => {
    const s = swap(base(), 'mechanical', 'sensor', 'm_optic');
    const two = must(add(s, 'm_optic')).sheet;
    expect(stats(two).sight).toBe(2);
    const both = must(add(s, 'm_sampler')).sheet;
    expect([stats(both).sight, stats(both).sampler]).toEqual([1, true]);
    for (const style of ['mechanical', 'biological'] as const) for (const cls of VEHICLE_CLASSES) expect(statsOf({ parts: template(cls, 'scout', style), pieces: [] })).toEqual(vehicleStats(template(cls, 'scout', style)));
  });

  it('a retrofit buys what was added and nothing for what was moved', () => {
    const s = base();
    const t = must(add(s, 'm_tank_l'));
    const from = { parts: s.parts, pieces: s.pieces };
    expect(retrofitCost(from, { parts: s.parts, pieces: t.sheet.pieces }).cost).toEqual({ ...PART.get('m_tank_l')!.cost, wire: 3, components: 4 });
    const moved = moveTo(t.sheet, t.sel, 380, 850);
    expect(retrofitCost({ parts: s.parts, pieces: t.sheet.pieces }, { parts: s.parts, pieces: moved.pieces }).cost).toEqual({});
  });
});

describe('ARAÇ-TASARIM-2 editor steps', () => {
  const desk = (s: Sheet) => ({ ...structuredClone(s), past: { back: [], ahead: [] } as Past });

  it('undo and redo walk the same sheets; a new step ends the way forward', () => {
    const d = desk(sheet());
    const seen = [sheetOf(d)];
    const go = (s: Sheet) => (put(d, s), seen.push(sheetOf(d)));
    const a = must(add(sheetOf(d), 'd_antenna'));
    go(a.sheet);
    go(turnTo(sheetOf(d), a.sel, 30));
    go(cycleSymmetry(sheetOf(d), a.sel));
    go(remove(sheetOf(d), a.sel));
    for (let i = seen.length - 2; i >= 0; i--) {
      expect(step(d, 'back')).toBe(true);
      expect(sheetOf(d)).toEqual(seen[i]);
    }
    expect(step(d, 'back')).toBe(false);
    for (let i = 1; i < seen.length; i++) {
      step(d, 'ahead');
      expect(sheetOf(d)).toEqual(seen[i]);
    }
    step(d, 'back');
    put(d, turnTo(sheetOf(d), a.sel, -45));
    expect(step(d, 'ahead')).toBe(false);
  });

  it('a pair moves, turns, grows and is dyed as one; taking one half leaves a sound single', () => {
    for (const first of ['d_fin', 'm_tank_s']) {
      const a = must(add(sheet(), first));
      let s = cycleSymmetry(moveTo(a.sheet, a.sel, 250, first === 'd_fin' ? 900 : 850), a.sel);
      for (let k = 0; k < 2; k++) {
        const mate = partner(s, a.sel);
        if (!mate) break;
        for (const f of [(x: Sheet) => moveTo(x, a.sel, 200, 820), (x: Sheet) => turnTo(x, mate.sel, 20), (x: Sheet) => sizeTo(x, a.sel, 1200)]) {
          s = f(s);
          expect(partner(s, a.sel)?.how).toBe(mate.how);
        }
        if (first === 'm_tank_s') {
          s = setMat(s, 'mechanical', mate.sel, 'alloy');
          expect(s.pieces.map((p) => p.mat)).toEqual(['alloy', 'alloy']);
        }
        const alone = remove(s, mate.sel);
        expect(alone.pieces.length).toBe(1);
        expect(alone.pieces[0]!.sym).toBeUndefined();
        s = cycleSymmetry(s, a.sel);
      }
    }
  });

  it("the twin of a slot's own part follows it, also through a swap on the simple screen", () => {
    let s = cycleSymmetry(sheet(), 'tank');
    expect(partner(s, 'tank')).toMatchObject({ how: 'across' });
    s = moveTo(s, 'tank', -300, 800);
    expect(partner(s, 'tank')).toMatchObject({ how: 'across' });
    expect(troubles(s)).toEqual([]);
    const cost = designStats({ parts: s.parts, pieces: s.pieces }).cost.steel!;
    s = swap(s, 'mechanical', 'tank', 'm_tank_l');
    expect(s.pieces[0]!.part).toBe('m_tank_l');
    expect(partner(s, 'tank')).toMatchObject({ how: 'across' });
    expect(designStats({ parts: s.parts, pieces: s.pieces }).cost.steel! - cost).toBe(6);
    expect(cycleSymmetry(cycleSymmetry(s, 'tank'), 'tank').pieces).toEqual([]);
  });

  it('simple screen and editor work on one sheet: a swap or template touches only its part, only one command resets', () => {
    let s: Sheet = { ...sheet(), place: { tank: { x: 60, y: 0, rot: 5, scale: 900 }, sensor: { x: 30, y: 0, rot: 0, scale: 1000 } } };
    const a = must(add(s, 'd_crest'));
    s = must(add(a.sheet, 'd_lamp')).sheet;
    const kept = structuredClone(s.pieces);
    const t = swap(s, 'mechanical', 'tank', 'm_tank_l');
    expect(t.place!.tank).toEqual(s.place!.tank);
    expect(t.pieces).toEqual(kept);
    const p = swap(t, 'mechanical', 'protect', 'm_thermal');
    expect([p.place, p.pieces]).toEqual([t.place, kept]);
    const h = swap(p, 'mechanical', 'hull', 'm_light');
    expect(h.pieces.map((x) => [x.n, x.part, x.x])).toEqual(kept.map((x) => [x.n, x.part, x.x]));
    expect(troubles(h)).toEqual([]);
    const tpl = fromTemplate(h, 'mechanical', { id: 'std', parts: template('land', 'scout', 'mechanical') }, VEHICLE_SLOTS);
    expect(tpl.pieces.length).toBe(2);
    expect(tpl.parts).toEqual(template('land', 'scout', 'mechanical'));
    expect(resetPlaces(h)).toMatchObject({ place: null, forms: null, pieces: [], parts: h.parts });
  });

  it('the budget holds, copies find a place of their own', () => {
    let s = sheet();
    for (let k = 0; k < PIECE_MAX; k++) s = must(add(s, 'd_lamp')).sheet;
    expect(add(s, 'd_lamp')).toBeNull();
    expect(cycleSymmetry(s, 1)).toBe(s);
    const one = must(add(sheet(), 'd_spines'));
    const two = must(duplicate(one.sheet, one.sel));
    expect(two.sheet.pieces[1]!.x).not.toBe(two.sheet.pieces[0]!.x);
    expect(new Set(s.pieces.map((p) => p.n)).size).toBe(PIECE_MAX);
  });
});

describe('ARAÇ-TASARIM-2 host, drafts, saves, views', () => {
  const ok: DesignPiece = { n: 1, part: 'd_antenna', on: 'top', x: 0, y: 900, rot: 0, scale: 1000 };

  it('shape: unknown parts, stated figures, NaN, infinite, fractional and far-off numbers are refused', () => {
    const w = works();
    const parts = template('land', 'scout', 'mechanical');
    const shape = (x: object) => validateShape({ issuer: w.st.id, cmd: { type: 'vehicle', op: 'design', name: 'A', cls: 'land', role: 'scout', parts, ...x } }).ok;
    expect(shape({ pieces: [ok], forms: { hull: 1 } })).toBe(true);
    for (const bad of [{ x: NaN }, { x: Infinity }, { y: -Infinity }, { x: 0.5 }, { x: 901 }, { y: 1e9 }, { rot: 181 }, { scale: 1601 }, { scale: 499 }, { scale: -1000 }, { x: '0' }, { n: 0 }, { n: 1e6 }, { part: 'd_gun' }, { part: 'constructor' }, { part: '__proto__' }, { part: 'm_frame' }, { part: 'm_wheels' }, { on: 'inside' }, { mirror: false }, { far: 1 }, { sym: 100 }, { sym: -1 }, { mat: 'alloy' }, { cost: {} }, { speedKmh: 900 }]) expect(shape({ pieces: [{ ...ok, ...bad }] }), JSON.stringify(bad)).toBe(false);
    expect(shape({ pieces: [] })).toBe(false);
    expect(shape({ pieces: {} })).toBe(false);
    expect(shape({ pieces: [ok, ok] })).toBe(false);
    expect(shape({ pieces: Array.from({ length: PIECE_MAX + 1 }, (_, i) => ({ ...ok, n: i + 1 })) })).toBe(false);
    expect(shape({ pieces: [{ ...ok, part: 'm_tank_s', scale: 1400 }] })).toBe(false);
    expect(shape({ pieces: [{ ...ok, part: 'm_tank_s', mat: 'gold' }] })).toBe(false);
    for (const forms of [{ hull: 0 }, { hull: 1.5 }, { hull: NaN }, { wing: 1 }, { hull: 99 }, []]) expect(shape({ forms }), JSON.stringify(forms)).toBe(false);
    for (const place of [{ drive: { x: 200, y: 0, rot: 0, scale: 1000 } }, { drive: { x: 0, y: 0, rot: 30, scale: 1000 } }, { hull: { x: 0, y: 0, rot: 0, scale: 1000 } }, { power: { x: NaN, y: 0, rot: 0, scale: 1000 } }]) expect(shape({ place }), JSON.stringify(place)).toBe(false);
  });

  it('state rules: family, class, technology, chemistry and place decide; the record holds choices only', () => {
    const w = works({ techs: ['C_VEHICLES', 'B_GEOLOGY'] });
    const why = (p: Partial<DesignPiece>) => {
      const v = w.design({ pieces: [{ ...ok, ...p }] });
      return v.ok ? null : v.reason;
    };
    expect(why({ part: 'd_horn' })).toContain('Biyo-organik');
    expect(why({ part: 'd_keel', on: 'belly', y: -100 })).toContain('uyumsuz');
    expect(why({ part: 'd_dome', y: 700 })).toContain('araştırma gerekli: Malzeme fiziği');
    expect(why({ part: 'm_optic', y: 900 })).toContain('araştırma gerekli: Optik algılama');
    expect(why({ part: 'm_tank_s', mat: 'alloy', x: 250, y: 780 })).toContain('araştırma');
    expect(why({ part: 'd_facet', y: 750 })).toContain('kimyası');
    expect(why({ y: 1500 })).toContain('değmiyor');
    expect(why({ sym: 1 })).toContain('simetri');
    expect(w.st.vehicles!.blueprints).toEqual([]);
    expect(why({ cost: { steel: 0 } } as never)).not.toBeNull();
    expect(w.design({ pieces: [ok], forms: { hull: 2 }, cost: {}, massT: 1 })).toMatchObject({ ok: true });
    const bp = w.st.vehicles!.blueprints[0]!;
    expect(bp).toMatchObject({ schema: 3, pieces: [ok], forms: { hull: 2 } });
    expect(Object.keys(bp).sort()).toEqual(['art', 'catalog', 'cls', 'forms', 'id', 'name', 'parts', 'pieces', 'place', 'rev', 'role', 'schema', 'seed', 'style', 'tick']);
  });

  it('a draft is kept with its faults and says them; it is never built nor put over a sound design', () => {
    const w = works();
    const bad = { pieces: [{ ...ok, y: 1700 }] };
    expect(w.design(bad)).toMatchObject({ ok: false });
    expect(w.design({ ...bad, name: 'Taslak', draft: true })).toMatchObject({ ok: true });
    const id = w.st.vehicles!.blueprints[0]!.id;
    const make = { type: 'vehicle', op: 'produce', bodyId: w.b.id, bp: id } as Command;
    expect(w.send(make)).toMatchObject({ ok: false, reason: expect.stringContaining('değmiyor') as string });
    expect(finalCheck(w.s.state, w.st.id, { type: 'final', op: 'add', bodyId: w.b.id, bp: id, count: 1 })).toContain('taslak');
    // The draft may be mended in place; a sound design may not be spoiled.
    expect(w.design({ bp: id, name: 'Taslak', pieces: [ok] })).toMatchObject({ ok: true });
    expect(w.send(make)).toMatchObject({ ok: true });
    expect(w.design({ ...bad, bp: id, name: 'Taslak', draft: true })).toMatchObject({ ok: false });
    expect(w.design({ name: 'X', draft: true, parts: { hull: 'x' } })).toMatchObject({ ok: false });
    expect(w.design({ name: 'X', draft: true, parts: { hull: 'b_carapace' } })).toMatchObject({ ok: false });
    expect(w.design({ name: 'Yarım', draft: true, parts: { hull: 'm_frame' } })).toMatchObject({ ok: true });
    expect(validateState(w.s.state)).toEqual([]);
  });

  it('a queued order and a built vehicle are snapshots: a later revision changes neither', () => {
    const w = works();
    const tank: DesignPiece = { n: 1, part: 'm_tank_s', on: 'top', x: 250, y: 780, rot: 0, scale: 1000 };
    w.design({ pieces: [tank] });
    const id = w.st.vehicles!.blueprints[0]!.id;
    const u = spawnVehicle(w.s.state, w.st.id, w.b, latest(w.st.vehicles!, id)!, w.sec.index, [1000, 1000, 1000, 1000]);
    const look = structuredClone(u.vehicle!.look);
    w.send({ type: 'vehicle', op: 'produce', bodyId: w.b.id, bp: id } as Command);
    const order = structuredClone(w.col.vehicleOrders![0]!);
    expect(order.cost.steel).toBe(designStats(w.st.vehicles!.blueprints[0]!).cost.steel);
    expect(w.design({ bp: id, pieces: [ok] })).toMatchObject({ ok: true });
    expect(u.vehicle!.look).toEqual(look);
    expect(w.col.vehicleOrders![0]).toMatchObject({ rev: 1, cost: order.cost, q: order.q });
    const n = w.s.state.units.length;
    for (let h = 0; h < 24 * 12 && w.s.state.units.length === n; h++) w.s.run(60);
    const built = w.s.state.units.at(-1)!;
    expect(built.vehicle).toMatchObject({ rev: 1, look: { pieces: [tank] } });
    expect(statsOf(built.vehicle!.look).fuelCap).toBe(2000);
  });

  it('saved and loaded it is the same state with the same future; damaged pieces are refused', () => {
    const w = works();
    const tank: DesignPiece = { n: 7, part: 'm_tank_s', on: 'top', x: 250, y: 780, rot: 10, scale: 1100, mat: 'alloy' };
    expect(w.design({ pieces: [tank, ok, mirrored({ ...ok, n: 2, part: 'd_fin', on: 'top', x: 200, y: 700, sym: 1 }, 'across', 3, 1), { ...ok, n: 2, part: 'd_fin', x: 200, y: 700, sym: 1 }] })).toMatchObject({ ok: true });
    w.send({ type: 'vehicle', op: 'produce', bodyId: w.b.id, bp: 1, count: 2 } as Command);
    w.s.run(60 * 30);
    const twin = new Session(loadSave(createSave(w.s.state, w.s.log)).state, []);
    expect(hashState(twin.state)).toBe(hashState(w.s.state));
    w.s.run(60 * 48);
    twin.run(60 * 48);
    expect(hashState(twin.state)).toBe(hashState(w.s.state));
    const bad = (f: (p: Record<string, unknown>) => void) => {
      const s = structuredClone(w.s.state);
      f(s.states[0]!.vehicles!.blueprints[0]!.pieces![0]! as unknown as Record<string, unknown>);
      return validateState(s).length > 0;
    };
    expect(bad(() => undefined)).toBe(false);
    expect(bad((p) => (p.x = null))).toBe(true);
    expect(bad((p) => (p.part = 'd_gun'))).toBe(true);
    expect(bad((p) => (p.cap = 9000))).toBe(true);
    expect(bad((p) => (p.n = 1))).toBe(true);
  });

  it('another player sees the shape, never the class of a piece; host and client agree', () => {
    const w = works();
    const tank: DesignPiece = { n: 7, part: 'm_tank_s', on: 'top', x: 250, y: 780, rot: 10, scale: 1100, mat: 'highAlloy' };
    w.design({ pieces: [tank, ok], forms: { hull: 1 } });
    const u = spawnVehicle(w.s.state, w.st.id, w.b, latest(w.st.vehicles!, 1)!, w.sec.index, [900, 1500, 1200, 1000]);
    const other = w.s.state.states[1]!;
    w.b.sectors[(w.sec.index + 1) % w.b.sectors.length]!.owner = other.id;
    (other.known ??= {})[String(w.b.id)] = structuredClone(w.st.known![String(w.b.id)]!);
    const seen = projectState(w.s.state, other.id);
    const it2 = seen.units.find((x) => x.id === u.id)!;
    expect((it2.vehicle as { look: { pieces: object[] } }).look.pieces).toEqual([{ n: 7, part: 'm_tank_s', on: 'top', x: 250, y: 780, rot: 10, scale: 1100 }, ok]);
    expect(JSON.stringify(it2.vehicle)).not.toMatch(/highAlloy|"q"|1500/);
    expect(JSON.stringify(seen.states.find((x) => x.id === w.st.id))).not.toMatch(/d_antenna|highAlloy/);

    const net = new LoopbackNetwork(20, 0, 'v2-net');
    const host = new Host(w.s, net, { adminStateId: w.st.id, snapshotEvery: 30 });
    const c = new Client('A', net);
    c.join(w.st.id);
    net.advance(2000);
    const parts = template('land', 'scout', 'mechanical');
    c.command({ type: 'vehicle', op: 'design', name: 'Ağdan', cls: 'land', role: 'scout', parts, pieces: [ok], cost: {} } as never);
    c.command({ type: 'vehicle', op: 'design', name: 'Hile', cls: 'land', role: 'scout', parts, pieces: [{ ...ok, x: 1e12 }] } as never);
    c.command({ type: 'vehicle', op: 'design', name: 'Hile2', cls: 'land', role: 'scout', parts, pieces: [{ ...ok, part: 'm_optic' }] } as never);
    for (let t = 0; t < 200; t++) {
      net.advance(50);
      host.tick();
    }
    net.advance(5000);
    const mine = c.view!.states.find((x) => x.id === w.st.id)! as GameState['states'][number];
    expect(mine.vehicles!.blueprints.map((b) => b.name)).toEqual(['A', 'Ağdan']);
    expect(mine.vehicles).toEqual(w.st.vehicles);
  });

  it('a real ARAÇ-TASARIM-1 save (v20, written by 8e238fb): same looks, figures, orders and future', () => {
    const text = readFileSync(new URL('./fixtures/save-v20-v1-species.json', import.meta.url), 'utf8');
    const exp = JSON.parse(readFileSync(new URL('./fixtures/save-v20-v1-species.expected.json', import.meta.url), 'utf8')) as { queued: number; vehicles: Unit[]; stock: MaterialMap; orders: unknown[]; blueprints: { place?: object }[] };
    const old = (JSON.parse(text) as { state: GameState }).state;
    const { state, migratedFrom, log } = loadSave(text);
    expect([migratedFrom, state.schema]).toEqual([20, 26]);
    // What changed: the version, and the kept but never drawn place of a built-in arm.
    const plain = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v: unknown) => (k === 'place' && v && (v as { sensor?: object }).sensor ? { ...(v as object), sensor: undefined } : v))) as { schema?: number }[];
    const bps = (s: GameState) => plain(s.states[0]!.vehicles!.blueprints).map(({ schema: _s, ...b }) => b);
    expect(bps(state)).toEqual(bps(old));
    expect(plain(state.units)).toEqual(plain(old.units));
    const flat = unstore(structuredClone(state));
    expect({ ...flat, schema: 20, states: null, units: null }).toEqual({ ...old, states: null, units: null });
    expect(flat.states[0]!.life).toEqual(old.states[0]!.life);
    expect(state.states[0]!.life!.colonies[0]!.vehicleOrders!.length).toBe(exp.queued);
    const s = new Session(state, log);
    // LOJİSTİK-1: carriers without a task carry now; kept by the player (`lock`) they do what the old code had them do.
    for (let h = 0; h < 48; h++) {
      for (const u of s.state.units) if (u.vehicle && statsOf(u.vehicle.look).holdT) u.vehicle.lock = true;
      s.run(60);
    }
    for (const u of s.state.units) if (u.vehicle) delete u.vehicle.lock;
    const st = s.state.states[0]!;
    // Vehicles and orders of the saved designs end exactly as the old code ended them.
    const was = new Set(old.units.map((u) => u.id));
    const mine = s.state.units.filter((u) => u.kind === 'vehicle' && u.owner === st.id);
    const saved = new Set(old.states[0]!.vehicles!.blueprints.map((b) => b.id));
    const keep = (u: Unit) => was.has(u.id) || saved.has(u.vehicle!.bp);
    // Ids given after the load are later ones: loads take some since LOJİSTİK-1.
    const noId = (u: Unit) => (was.has(u.id) ? u : { ...u, id: 0, vehicle: { ...u.vehicle!, seed: 0 } });
    expect(plain(mine.filter(keep).map(noId))).toEqual(plain(exp.vehicles.filter(keep).map(noId)));
    expect(mine.length).toBe(exp.vehicles.length);
    expect(onHand(st.life!.colonies[0]!)).toEqual(exp.stock); // in the stores and on the way between them
    // Orders placed after the load are paid by the rules of ARAÇ-TASARIM-3; those from before are untouched.
    expect((st.life!.colonies[0]!.vehicleOrders ?? []).map(({ fig: _f, ...o }) => o)).toEqual(exp.orders);
    expect(validateState(s.state)).toEqual([]);
  });

  it('forms: a people has its own by habit, any can be chosen, and what a part lacks is dropped', () => {
    const parts = template('land', 'scout', 'biological');
    const seen = new Set<string>();
    for (let mark = 1; mark < 40000; mark += 977) seen.add(JSON.stringify(ownForms(parts, mark) ?? {}));
    expect(seen.size).toBeGreaterThan(8);
    expect(formsFor(parts, { hull: 9, drive: 1, sensor: 5 })).toEqual({ drive: 1 });
    for (const id of Object.keys(FORMS)) expect(PART.has(id), id).toBe(true);
    const w = works();
    w.design({ forms: {} });
    expect(w.st.vehicles!.blueprints[0]!.forms).toBeUndefined();
    w.design({ name: 'B' });
    expect(w.st.vehicles!.blueprints[1]!.forms).toEqual(designDress(w.s.state, w.st, template('land', 'scout', 'mechanical')).forms);
    expect(designIssues(w.s.state, w.st, 'land', 'mechanical', template('land', 'scout', 'mechanical'))).toEqual([]);
    expect([piecesShape(null, undefined), pieceKey(undefined), ORNAMENT.size]).toEqual([null, '', ORNAMENTS.length]);
    expect(sits('m_frame', ok)).toBe(true);
  });
});
