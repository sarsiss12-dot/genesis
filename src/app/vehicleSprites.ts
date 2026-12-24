/**
 * ARAÇ-TASARIM-2 (E): vehicles on the map as pictures. The drawing is the one of the editor (vehicleArt.ts); here it is kept
 * per design, size, owner and step of the motion, so two hundred vehicles of a few designs cost a few drawings and two
 * hundred copies. A look is immutable (a retrofit makes a new one), so its own content is the version: nothing has to be
 * thrown away by hand, and what is not asked for falls out by age. When more is in view than there is room for, the rest is
 * drawn straight away as before instead of pushing out pictures that are still in use.
 *
 * ARAÇ-TASARIM-3 (C): what stands still is one picture (the body), and only what moves has a picture for every step: the
 * running gear behind the body, the drive or the searching sensors before it. A vehicle in motion used to need twelve whole
 * pictures; a wheeled one needs its body and four strips of wheels. From far away nothing of the motion is wider than a
 * pixel: one picture each.
 *
 * LOJİSTİK-1.1 (C): a stroke costs more than anything else here (two thirds of the time of a crowd without pictures), so what
 * has no picture yet is not drawn in full: its picture of a size close by stands in for it, or else the vehicle without its
 * finer lines and further pieces, for the few frames until its own is made. And a picture is cut to what is drawn on it: two thirds
 * of it were empty, and two hundred designs filled the memory with their bodies alone.
 */
import type { VehicleLook } from '../sim/types';
import { drawVehicleLocal, frameOf, reachOf, type VehicleArtOpts } from './vehicleArt';
import { airDrawn } from './airArt';
import { TAU } from './pieceArt';

/** Steps of one turn of the running gear, and the milliseconds of that turn (the old phase: 1 rad per 120 ms). */
export const FRAMES = 12;
const TURN_MS = 120 * TAU;
/** Below this height (px) every second step is enough: the spokes are a pixel or two. */
const SMALL = 20;
/** Below this height (px) nothing moves: one picture for every state. */
export const STILL_PX = 14;
/** Sensors of a standing vehicle that searches turn slower. */
const WORK_MS = TURN_MS * 3;
/** Pixels kept (four bytes each): 24 MB, some thousand map-sized pictures. */
export const SPRITE_BUDGET = 6_000_000;
/** A picture asked for within this time is in use (ms; one turn of the running gear and a little). */
const IN_USE = 1500;
/** Pictures made in one frame: a crowd that comes into view is drawn straight away and gets its pictures over the next frames. */
const MAKE_PER_FRAME = 8;
/** What a moving part counts against it: it takes about a quarter of the time of a body. */
const PART = 0.25;

export type Canvas = CanvasImageSource & { width: number; height: number; getContext(k: '2d', o?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D | null };
interface Sprite {
  img: Canvas;
  /** Pixels of the map it covers, and where its middle is. */
  w: number;
  h: number;
  x: number;
  y: number;
  /** Last asked for (ms). */
  at: number;
}
const NAME = new WeakMap<VehicleLook, string>();
/** What a picture depends on: the visible content of a look. */
export function lookKey(l: VehicleLook): string {
  let k = NAME.get(l);
  if (!k) NAME.set(l, (k = JSON.stringify([l.cls, l.style, l.parts, l.seed, l.mats?.hull, l.place, l.forms, l.pieces?.map(({ part, x, y, rot, scale, mirror, far }) => [part, x, y, rot, scale, mirror, far]), l.art])));
  return k;
}
const IDS = new Map<string, number>();
const ID = new WeakMap<VehicleLook, number>();
let nextId = 1;
/** A number for a look's content: the content itself is some kilobytes, too much to put together and hash for every vehicle drawn. */
function lookId(l: VehicleLook): number {
  let i = ID.get(l);
  if (i === undefined) {
    const k = lookKey(l);
    i = IDS.get(k);
    if (i === undefined) {
      if (IDS.size >= 4096) IDS.clear();
      IDS.set(k, (i = nextId++));
    }
    ID.set(l, i);
  }
  return i;
}
export type SpriteState = 'still' | 'moving' | 'work';

/** Drives that run behind the body; the others stand before it. */
const UNDER: ReadonlySet<string> = new Set(['m_wheels', 'm_tracks', 'b_legs']);
type Layer = 'body' | 'gear' | 'top';
/** A picture of another size stands in where it is not drawn larger or smaller than this. */
const CLOSE = [0.4, 1.3] as const;
/** Which layers of a look move in a state. */
export function layersOf(l: VehicleLook, s: SpriteState): { gear: boolean; top: boolean } {
  const drive = l.parts.drive ?? '';
  if (s === 'work') return { gear: false, top: !!l.parts.sensor };
  if (s === 'still') return { gear: false, top: false };
  const under = UNDER.has(drive);
  return {
    gear: under || (l.cls === 'sea' && l.parts.hull === 'm_sealed') || airDrawn(drive, l.forms?.drive ?? 0),
    top: (!under && !!drive) || l.parts.power === 'm_engine' || l.parts.power === 'm_solvent',
  };
}
/** Steps after which the running gear looks the same again: three spokes in the plain wheel. */
const stepsOf = (l: VehicleLook, y: Layer): number => (y === 'gear' && !l.forms?.drive && (l.parts.drive === 'm_wheels' || l.parts.drive === 'm_tracks') && !l.pieces?.some((p) => p.far) ? FRAMES / 3 : FRAMES);

export class VehicleSprites {
  private map = new Map<string, Sprite>();
  /** The last body picture of a design, whatever its size. */
  private last = new Map<string, { key: string; H: number }>();
  private px = 0;
  private now = 0;
  private fresh = 0;
  /** Pictures made, used, vehicles drawn without one, and those whose picture of another size stood in (measurements). */
  made = 0;
  used = 0;
  direct = 0;
  stood = 0;
  /** Vehicles on their body's picture whose moving part was drawn by itself. */
  partly = 0;
  /** Bodies that found no room or time this frame, and in the one before: they come first. */
  private short = 0;
  private wasShort = 0;
  /** A picture found no room in the memory this frame: no other is tried, and nothing is drawn plainer for it. */
  private full = false;
  /** Where a picture is drawn before it is cut (in ordinary memory: it is read back). */
  private pad: { img: Canvas; c: CanvasRenderingContext2D } | 'none' | null = null;
  constructor(private make: (w: number, h: number) => Canvas) {}
  get size(): number {
    return this.map.size;
  }
  /** The step of the motion at a moment; units run out of step with each other. `pace`: how fast it runs against the usual (1). */
  frame(now: number, id: number, s: SpriteState, pace = 1): number {
    if (now !== this.now) {
      this.fresh = 0;
      this.full = false;
      this.wasShort = this.short;
      this.short = 0;
    }
    this.now = now;
    if (s === 'still') return 0;
    const u = (now * (s === 'work' ? 1 : pace)) / (s === 'work' ? WORK_MS : TURN_MS) + (id * 5) / FRAMES;
    return Math.floor((u - Math.floor(u)) * FRAMES);
  }
  /** Draws a vehicle `h` px high with its middle at the origin of `ctx`. */
  draw(ctx: CanvasRenderingContext2D, look: VehicleLook, h: number, s: SpriteState, frame: number, o: Pick<VehicleArtOpts, 'accent' | 'base'>, pxScale: number): void {
    // Sizes go in steps of a twelfth, drawn a little larger and scaled down: a pinch does not redraw every frame.
    const step = Math.ceil(12 * Math.log2(Math.max(4, h)));
    const H = 2 ** (step / 12);
    const res = Math.min(2, Math.max(1, pxScale));
    if (h < STILL_PX) s = 'still';
    if (h < SMALL) frame &= ~1;
    const live = layersOf(look, s);
    const alike = `${live.gear ? 1 : 0}${live.top ? 1 : 0}|${res}|${o.accent}|${o.base ?? ''}|${lookId(look)}`;
    const get = (y: Layer): Sprite | null => {
      const f = y === 'body' ? 0 : frame % stepsOf(look, y);
      const key = y === 'body' ? `b${step}|${alike}` : `${y}${s}${f}|${step}|${alike}`;
      const sp = this.map.get(key);
      if (sp) {
        // Youngest last.
        sp.at = this.now;
        this.map.delete(key);
        this.map.set(key, sp);
        return sp;
      }
      const only = y === 'body' ? { gear: !live.gear, body: true, top: !live.top } : { [y]: true };
      if (y !== 'body' && this.short + this.wasShort > 0) return null;
      const move = y === 'body' ? { phase: 0, moving: false } : { phase: ((f + 0.5) / FRAMES) * TAU, moving: s === 'moving', work: s === 'work' };
      const made = this.paint(key, look, H, res, { ...o, ...move, loop: true, only }, y === 'gear' && UNDER.has(look.parts.drive ?? '') && !look.pieces?.some((p) => p.far));
      if (made && y === 'body') this.last.set(alike, { key, H });
      return made;
    };
    let body = get('body');
    let f = h / H;
    if (body) {
      this.used++;
    } else {
      this.short++;
      const l = this.last.get(alike);
      body = (l && h / l.H >= CLOSE[0] && h / l.H <= CLOSE[1] && this.map.get(l.key)) || null;
      if (!body) {
        this.direct++;
        // Without a picture yet: the vehicle itself; finer lines and further pieces come with the picture. Where there is no room
        // for one it is drawn in full, always.
        drawVehicleLocal(ctx, look, h, { ...o, phase: ((frame + 0.5) / FRAMES) * TAU, moving: s === 'moving', work: s === 'work', loop: true, plain: !this.full });
        return;
      }
      this.stood++;
      body.at = this.now;
      f = h / l!.H;
    }
    const put = (sp: Sprite, f: number) => ctx.drawImage(sp.img, -sp.x * f, -sp.y * f, sp.w * f, sp.h * f);
    // From the back to the front. What moves and has no picture yet is drawn by itself, behind or before the body's.
    const move = (y: Exclude<Layer, 'body'>) => {
      const sp = get(y);
      if (sp) return put(sp, h / H);
      this.partly++;
      drawVehicleLocal(ctx, look, h, { ...o, phase: (((frame % stepsOf(look, y)) + 0.5) / FRAMES) * TAU, moving: s === 'moving', work: s === 'work', loop: true, only: { [y]: true } });
    };
    if (live.gear) move('gear');
    put(body, f);
    if (live.top) move('top');
  }
  /** Makes one picture if there is room and time for it. `low`: only the strip under the body. */
  private paint(key: string, look: VehicleLook, H: number, res: number, art: VehicleArtOpts, low: boolean): Sprite | null {
    const r = reachOf(look, H);
    const f = frameOf(look, H);
    const up = low ? Math.min(r.up, f.H * 0.45 - f.baseY) : r.up;
    const [w, h] = [Math.ceil(Math.ceil(r.side * 2) * res), Math.ceil(Math.ceil(up + r.down) * res)];
    if (this.full || this.fresh >= MAKE_PER_FRAME) return null;
    const draw = (c: CanvasRenderingContext2D) => {
      c.save();
      c.scale(res, res);
      c.translate(r.side, up);
      drawVehicleLocal(c, look, H, art);
      c.restore();
    };
    const cut = this.cut(w, h, draw);
    const [pw, ph] = [cut.w, cut.h];
    for (const [k, old] of this.map) {
      if (this.px + pw * ph <= SPRITE_BUDGET || this.now - old.at < IN_USE) break;
      this.map.delete(k);
      if (this.last.size > 2 * this.map.size + 64) for (const [a, l] of this.last) if (!this.map.has(l.key)) this.last.delete(a);
      this.px -= old.img.width * old.img.height;
    }
    this.full = this.px + pw * ph > SPRITE_BUDGET;
    const img = this.full ? null : this.make(pw, ph);
    const c = img?.getContext('2d');
    if (!img || !c) return null;
    if (cut.from) c.drawImage(cut.from, cut.x, cut.y, pw, ph, 0, 0, pw, ph);
    else draw(c);
    const sp = { img, w: pw / res, h: ph / res, x: r.side - cut.x / res, y: up - cut.y / res, at: this.now };
    this.map.set(key, sp);
    this.px += pw * ph;
    this.made++;
    this.fresh += art.only?.body ? 1 : PART;
    return sp;
  }
  /** Draws on the pad and finds what is not empty there, with two clear pixels round it; without a pad that can be read, all of it. */
  private cut(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): { x: number; y: number; w: number; h: number; from: Canvas | null } {
    const all = { x: 0, y: 0, w, h, from: null };
    if (!this.pad && !(this.make(1, 1).getContext('2d')?.getImageData(0, 0, 1, 1) as ImageData | undefined)?.data) this.pad = 'none';
    if (this.pad === 'none') return all;
    if (!this.pad || this.pad.img.width < w || this.pad.img.height < h) {
      const img = this.make(Math.max(w, this.pad?.img.width ?? 0), Math.max(h, this.pad?.img.height ?? 0));
      const c = img.getContext('2d', { willReadFrequently: true });
      if (!c) return all;
      // It takes its place in the memory like any other.
      this.px += img.width * img.height - (this.pad ? this.pad.img.width * this.pad.img.height : 0);
      this.pad = { img, c };
    }
    const { img, c } = this.pad;
    c.clearRect(0, 0, img.width, img.height);
    draw(c);
    const px = new Uint32Array(c.getImageData(0, 0, w, h).data.buffer);
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++)
        if (px[i]) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          y1 = y;
        }
    if (x1 < 0) return { x: 0, y: 0, w: 1, h: 1, from: img };
    x0 = Math.max(0, x0 - 2);
    y0 = Math.max(0, y0 - 2);
    return { x: x0, y: y0, w: Math.min(w, x1 + 3) - x0, h: Math.min(h, y1 + 3) - y0, from: img };
  }
}
