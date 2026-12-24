/** ARAÇ-TASARIM-2: what the screens share without a page: the raw equivalent, looks, commands, drawings and kept pictures. */
import { describe, expect, it } from 'vitest';
import { commandOf, lay, open, put, sheetFrom, sheetLook, sheetOf, step, type Past, type Sheet } from '../src/app/designEdit';
import { idleText, rawText } from '../src/app/designText';
import { drawVehicleLocal, frameOf, reachOf } from '../src/app/vehicleArt';
import { FRAMES, lookKey, SPRITE_BUDGET, VehicleSprites, type Canvas } from '../src/app/vehicleSprites';
import { rawBill } from '../src/sim/design';
import { FORMS } from '../src/sim/designCore';
import { ORNAMENTS, PIECE_MAX, seat } from '../src/sim/pieces';
import { waysOf } from '../src/sim/processes';
import { DEFAULT_SPECIES } from '../src/sim/species';
import { designDress, designStats, newBook, newDesign, PART, template } from '../src/sim/vehicles';
import { createWorld, DEFAULT_CONFIG } from '../src/sim/worldgen';
import type { DesignPiece, Material, VehicleLook } from '../src/sim/types';

/** A context that writes down what is asked of it (numbers to a thousandth of a pixel). */
function pen() {
  const log: string[] = [];
  const num = (v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 + 0 : typeof v === 'object' ? '#' : typeof v === 'string' ? v.replace(/\d+\.\d{4,}/g, (x) => Number(x).toFixed(3)) : v);
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_t, k) => (...a: unknown[]) => {
      log.push(`${String(k)}(${a.map(num).join()})`);
      return /Gradient/.test(String(k)) ? { addColorStop: () => undefined } : undefined;
    },
    set: (_t, k, v) => (log.push(`${String(k)}=${String(num(v))}`), true),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log };
}
const make = (w: number, h: number) => ({ width: w, height: h, getContext: () => pen().ctx }) as unknown as Canvas;
const world = () => {
  const s = createWorld({ ...DEFAULT_CONFIG, seed: 'v2', species: structuredClone(DEFAULT_SPECIES), demoAssets: false, homeworld: 'fitted', startPopulation: 50000 });
  return { s, st: s.states[0]! };
};
const look = (o: Partial<VehicleLook> = {}): VehicleLook => ({ cls: 'land', style: 'mechanical', parts: template('land', 'scout', 'mechanical'), seed: 7, art: { style: 'shell', base: 'carbon', mark: 1234567 }, ...o });

describe('ARAÇ-TASARIM-2 screens and pictures', () => {
  it('the raw equivalent opens a bill down to what is dug, keeps the bill, and says that it is an estimate', () => {
    const bill = designStats({ parts: template('land', 'transport', 'mechanical') }).cost;
    const was = JSON.stringify(bill);
    const raw = rawBill(bill);
    expect(JSON.stringify(bill)).toBe(was);
    // One tonne of components: 2 steel (2 iron, 1 carbon) and a wire (1.5 copper).
    expect(rawBill({ components: 1 })).toEqual({ iron: 20, carbon: 10, copper: 15 });
    for (const m of Object.keys(raw) as Material[]) expect(waysOf(m)[0]?.stopgap ?? true, m).toBe(true);
    expect(rawBill({ biomass: 4, silicate: 2 })).toEqual({ biomass: 40, silicate: 20 });
    expect(rawText(raw)).toMatch(/tahmin, ayrıca ödenmez/);
    expect(rawText({})).toBe('');
  });

  it('an extra part that betters no figure is named; a tank that carries is not', () => {
    const parts = { ...template('land', 'scout', 'mechanical'), sensor: 'm_camera' };
    const one = (n: number, part: string): DesignPiece => ({ n, part, on: 'top', x: 0, y: 900, rot: 0, scale: 1000 });
    expect(idleText({ parts, style: 'mechanical' })).toBe('');
    expect(idleText({ parts, style: 'mechanical', pieces: [one(1, 'm_tank_s'), one(2, 'd_lamp')] })).toBe('');
    expect(idleText({ parts, style: 'mechanical', pieces: [one(1, 'm_tank_s'), one(2, 'm_camera')] })).toBe('');
    // Since ARAÇ-TASARIM-3 a second camera widens the view; a second shield still betters nothing.
    expect(idleText({ parts: { ...parts, protect: 'm_thermal' }, style: 'mechanical', pieces: [one(1, 'm_thermal')] })).toContain(PART.get('m_thermal')!.name);
    expect(idleText({ parts, style: 'mechanical', pieces: [one(1, 'm_optic')] })).toBe('');
  });

  it('a sheet, a saved design and the command between them say the same; both screens look alike', () => {
    const { s, st } = world();
    st.vehicles = newBook('mechanical');
    const piece: DesignPiece = seat('m_frame', { n: 1, part: 'd_fin', on: 'top', x: 40, y: 900, rot: 0, scale: 1000 })!;
    const sheet: Sheet = { cls: 'land', role: 'scout', parts: template('land', 'scout', 'mechanical'), mats: { hull: 'alloy' }, place: null, forms: null, pieces: [piece], tpl: null };
    const cmd = commandOf(sheet, ' Deneme ', 3, true);
    expect(cmd).toMatchObject({ bp: 3, name: 'Deneme', draft: true, pieces: [piece], mats: { hull: 'alloy' } });
    expect('place' in cmd || 'forms' in cmd).toBe(false);
    const bp = newDesign(s, st, { ...commandOf(sheet, 'A', null, false), id: 1, rev: 1, seed: 7 });
    const again = sheetFrom(bp);
    const dress = designDress(s, st, sheet.parts);
    expect([again.place, again.forms]).toEqual([dress.place ?? null, dress.forms ?? {}]);
    expect(lookKey(sheetLook(s, st, again, 7))).toBe(lookKey(sheetLook(s, st, sheet, 7)));
    // The history begins with the design that is opened.
    const desk = { ...sheet, past: { back: [], ahead: [] } as Past };
    put(desk, { ...sheet, role: 'transport' });
    open(desk, again);
    expect([desk.past.back.length, step(desk, 'back')]).toEqual([0, false]);
    lay(desk, sheet);
    expect(sheetOf(desk)).toEqual(sheet);
  });

  it('every form and every ornament draws something of its own, inside the frame that is kept for it', () => {
    const of = (l: VehicleLook) => {
      const { ctx, log } = pen();
      drawVehicleLocal(ctx, l, 40, { accent: '#fff', phase: 1, moving: true });
      return log.join(';');
    };
    for (const [id, names] of Object.entries(FORMS)) {
      const p = PART.get(id)!;
      const cls = p.classes.includes('land') ? 'land' : p.classes[0]!;
      const parts = { ...template(cls, 'scout', p.style), [p.slot]: id };
      const seen = new Set([0, ...names.keys(), names.length].map((k) => of(look({ cls, style: p.style, parts, ...(k ? { forms: { [p.slot]: k } } : {}) }))));
      expect(seen.size, id).toBe(names.length + 1);
    }
    const bare = of(look());
    for (const o of ORNAMENTS) expect(of(look({ pieces: [{ n: 1, part: o.id, on: o.on[0]!, x: 0, y: 700, rot: 0, scale: 1000 }] })).length, o.id).toBeGreaterThan(bare.length);
    // Small pieces are left out at map size.
    const tiny = (h: number) => {
      const { ctx, log } = pen();
      drawVehicleLocal(ctx, look({ pieces: [{ n: 1, part: 'd_lamp', on: 'top', x: 0, y: 700, rot: 0, scale: 500 }] }), h, { accent: '#fff', phase: 0, moving: false });
      return log.length;
    };
    expect(tiny(9)).toBeLessThan(tiny(40));
    const far = look({ pieces: [{ n: 1, part: 'd_antenna', on: 'top', x: 0, y: 1900, rot: 0, scale: 1600 }] });
    expect(reachOf(far, 40).up).toBeGreaterThan(reachOf(look(), 40).up);
    expect(frameOf(look(), 80).L).toBeCloseTo(frameOf(look(), 40).L * 2);
  });

  it('a looped motion ends where it began; standing vehicles do not move, searching ones move their sensor only', () => {
    for (const style of ['mechanical', 'biological'] as const)
      for (const cls of ['land', 'sea', 'sub', 'air'] as const)
        for (const forms of [undefined, { hull: 1, drive: 1 }, { hull: 2, drive: 2 }]) {
          const l = look({ cls, style, parts: template(cls, 'scout', style), ...(forms ? { forms } : {}), pieces: [{ n: 1, part: style === 'mechanical' ? 'd_stack' : 'd_feelers', on: 'top', x: 0, y: 700, rot: 0, scale: 1000 }] });
          const at = (phase: number, o: { moving: boolean; work?: boolean }) => {
            const { ctx, log } = pen();
            drawVehicleLocal(ctx, l, 40, { accent: '#fff', phase, loop: true, ...o });
            return log.join(';');
          };
          expect(at(0.3 + Math.PI * 2, { moving: true }) === at(0.3, { moving: true }), `${cls} ${style} ${JSON.stringify(forms)}`).toBe(true);
          expect(at(2, { moving: true }) !== at(0.3, { moving: true })).toBe(true);
          expect(at(2, { moving: false }) === at(0, { moving: false })).toBe(true);
        }
    const eye = look({ parts: { ...template('land', 'scout', 'mechanical'), sensor: 'm_camera' }, forms: { sensor: 1 } });
    const work = (phase: number) => {
      const { ctx, log } = pen();
      drawVehicleLocal(ctx, eye, 40, { accent: '#fff', phase, moving: false, work: true });
      return log.join(';');
    };
    expect(work(2) !== work(0)).toBe(true);
  });

  it('pictures are kept per design and step of the motion, bounded, and what is in use is not pushed out', () => {
    const sp = new VehicleSprites(make);
    const { ctx } = pen();
    const o = { accent: '#fff' };
    const a = look();
    for (let k = 0; k < 500; k++) sp.draw(ctx, a, 20, 'moving', sp.frame(1000 + k * 16, 3, 'moving'), o, 2);
    // ARAÇ-TASARIM-3: the body once, and the wheels for a third of a turn (three spokes); it used to be twelve whole pictures.
    const kept = 1 + FRAMES / 3;
    expect([sp.made, sp.used, sp.direct]).toEqual([kept, 500, 0]);
    // The same content is the same picture, another content is another: the look is its own version.
    sp.draw(ctx, structuredClone(a), 20, 'still', sp.frame(9000, 1, 'still'), o, 2);
    sp.draw(ctx, structuredClone(a), 20, 'still', sp.frame(9000, 2, 'still'), o, 2);
    expect(sp.made).toBe(kept + 1);
    sp.draw(ctx, { ...structuredClone(a), seed: 8 }, 20, 'still', 0, o, 2);
    sp.draw(ctx, a, 20, 'still', 0, { accent: '#f00' }, 2);
    expect(sp.made).toBe(kept + 3);
    // Two hundred designs of 24 pieces at the largest size at once: the budget holds, the rest is drawn directly.
    const many = Array.from({ length: 200 }, (_, k) => look({ seed: k, pieces: Array.from({ length: PIECE_MAX }, (_, i) => ({ n: i + 1, part: 'd_fin', on: 'top' as const, x: i * 30 - 400, y: 800, rot: 0, scale: 1000 })) }));
    const big = new VehicleSprites((w, h) => make(w, h));
    let px = 0;
    const count = new VehicleSprites((w, h) => ((px += w * h), make(w, h)));
    for (const v of [big, count]) for (let t = 0; t < 40; t++) for (const [k, l] of many.entries()) v.draw(ctx, l, 32, 'moving', v.frame(t * 60, k, 'moving'), o, 2);
    expect(px).toBeLessThanOrEqual(SPRITE_BUDGET);
    expect(count.direct).toBeGreaterThan(0);
    // A small vehicle needs half the steps, one far away none: a single picture for every state.
    const small = new VehicleSprites(make);
    for (let k = 0; k < 500; k++) small.draw(ctx, a, 16, 'moving', small.frame(1000 + k * 16, 3, 'moving'), o, 2);
    expect(small.made).toBe(1 + 2);
    const tiny = new VehicleSprites(make);
    for (const s of ['moving', 'work', 'still'] as const) for (let k = 0; k < 100; k++) tiny.draw(ctx, a, 11, s, tiny.frame(1000 + k * 16, 3, s), o, 2);
    expect([tiny.made, tiny.direct]).toEqual([1, 0]);
    // A crowd in one frame gets a few pictures, the rest is drawn without; some frames later everyone has one.
    const crowd = new VehicleSprites(make);
    const plain = many.map((l) => ({ ...l, pieces: undefined }) as unknown as VehicleLook);
    const all = (t: number) => {
      const was = [crowd.made, crowd.direct];
      for (const [k, l] of plain.entries()) crowd.draw(ctx, l, 9, 'still', crowd.frame(t, k, 'still'), o, 2);
      return [crowd.made - was[0]!, crowd.direct - was[1]!];
    };
    expect(all(1000)).toEqual([8, 192]);
    for (let t = 1; t < 25; t++) all(1000 + t * 30);
    expect(all(3000)).toEqual([0, 0]);
    // Once they are out of sight their room is free again.
    const made = big.made;
    big.draw(ctx, look({ seed: 999 }), 32, 'still', big.frame(60000, 1, 'still'), o, 2);
    expect(big.made).toBe(made + 1);
  });

  it('LOJİSTİK-1.1: a picture is cut to what is drawn on it and lands where it was; another size stands in until its own is made', () => {
    // A canvas whose content is a block of 20 x 10 pixels at (30, 12), wherever the vehicle is said to be drawn.
    const puts: number[][] = [];
    const blits: number[][] = [];
    const real = (w: number, h: number): Canvas => {
      const { ctx } = pen();
      const c = new Proxy({}, {
        get: (_t, k) => {
          if (k === 'getImageData') return (_x: number, _y: number, W: number, H: number) => {
            const d = new Uint32Array(W * H);
            for (let y = 12; y < 22 && y < H; y++) for (let x = 30; x < 50 && x < W; x++) d[y * W + x] = 0xff112233;
            return { data: new Uint8ClampedArray(d.buffer) };
          };
          if (k === 'drawImage') return (_i: unknown, ...a: number[]) => void blits.push(a);
          return Reflect.get(ctx, k) as unknown;
        },
        set: () => true,
      });
      return { width: w, height: h, getContext: () => c } as unknown as Canvas;
    };
    const to = new Proxy({}, { get: (_t, k) => (k === 'drawImage' ? (_i: unknown, ...a: number[]) => void puts.push(a) : () => ({ addColorStop: () => undefined })), set: () => true }) as unknown as CanvasRenderingContext2D;
    const l = look();
    const sp = new VehicleSprites(real);
    // 32 px is a step of the sizes (2^5): no scaling. Two device pixels a point.
    sp.draw(to, l, 32, 'still', sp.frame(1000, 1, 'still'), { accent: '#fff' }, 2);
    const r = reachOf(l, 32);
    expect(blits).toEqual([[28, 10, 24, 14, 0, 0, 24, 14]]);
    expect(puts).toHaveLength(1);
    expect(puts[0]!.map((v) => Math.round(v * 1000) / 1000)).toEqual([14 - r.side, 5 - r.up, 12, 7].map((v) => Math.round(v * 1000) / 1000));
    // Eight others take this frame's time: a size close by stands in for the design that has one, one far from it does not.
    for (let k = 0; k < 8; k++) sp.draw(to, look({ seed: 50 + k }), 32, 'still', sp.frame(2000, k, 'still'), { accent: '#fff' }, 2);
    const was = [sp.stood, sp.direct];
    puts.length = 0;
    sp.draw(to, l, 24, 'still', sp.frame(2000, 1, 'still'), { accent: '#fff' }, 2);
    expect([sp.stood - was[0]!, sp.direct - was[1]!]).toEqual([1, 0]);
    expect(puts[0]![2]).toBeCloseTo((12 * 24) / 32);
    sp.draw(to, l, 64, 'still', sp.frame(2000, 1, 'still'), { accent: '#fff' }, 2);
    expect([sp.stood - was[0]!, sp.direct - was[1]!]).toEqual([1, 1]);
  });

  it('LOJİSTİK-1.1: the stand-in leaves out finer lines and further pieces only; where the memory is full nothing is left out', () => {
    const l = look({ pieces: [{ n: 1, part: 'd_fin', on: 'top', x: 0, y: 800, rot: 0, scale: 1000 }] });
    const lines = (plain: boolean, pieces = true) => {
      const { ctx, log } = pen();
      drawVehicleLocal(ctx, pieces ? l : look(), 32, { accent: '#fff', phase: 1, moving: true, plain });
      return log;
    };
    // What is drawn at all (the frame of the side turned away is opened and closed with nothing in it).
    const drawn = (log: string[]) => log.filter((x) => !/^(save|restore|translate|globalAlpha)/.test(x));
    expect(drawn(lines(true))).toEqual(drawn(lines(true, false)));
    expect(drawn(lines(true)).length).toBeLessThan(drawn(lines(false)).length);
    const { ctx, log } = pen();
    const none = new VehicleSprites(make);
    none.draw(ctx, l, 800, 'still', none.frame(1000, 1, 'still'), { accent: '#fff' }, 2);
    const full = (() => { const q = pen(); drawVehicleLocal(q.ctx, l, 800, { accent: '#fff', phase: (0.5 / FRAMES) * 2 * Math.PI, moving: false, work: false, loop: true }); return q.log; })();
    expect(none.direct).toBe(1);
    expect(log).toEqual(full);
  });
});
