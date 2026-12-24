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

export type Canvas = CanvasImageSource & { width: number; height: number; getContext(k: '2d'): CanvasRenderingContext2D | null };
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
const BARE = new WeakMap<VehicleLook, VehicleLook>();
function bare(l: VehicleLook): VehicleLook {
  let b = BARE.get(l);
  if (!b) {
    b = { ...l };
    delete b.pieces;
    BARE.set(l, b);
  }
  return b;
}
export type SpriteState = 'still' | 'moving' | 'work';

/** Drives that run behind the body; the others stand before it. */
const UNDER: ReadonlySet<string> = new Set(['m_wheels', 'm_tracks', 'b_legs']);
type Layer = 'body' | 'gear' | 'top';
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
  private px = 0;
  private now = 0;
  private fresh = 0;
  /** Pictures made, used, and vehicles drawn without one (measurements). */
  made = 0;
  used = 0;
  direct = 0;
  /** Vehicles on their body's picture whose moving part was drawn by itself. */
  partly = 0;
  /** Bodies that found no room or time this frame, and in the one before: they come first. */
  private short = 0;
  private wasShort = 0;
  constructor(private make: (w: number, h: number) => Canvas) {}
  get size(): number {
    return this.map.size;
  }
  /** The step of the motion at a moment; units run out of step with each other. `pace`: how fast it runs against the usual (1). */
  frame(now: number, id: number, s: SpriteState, pace = 1): number {
    if (now !== this.now) {
      this.fresh = 0;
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
    const same = `${step}|${res}|${o.accent}|${o.base ?? ''}|${lookKey(look)}`;
    const get = (y: Layer): Sprite | null => {
      const f = y === 'body' ? 0 : frame % stepsOf(look, y);
      const key = y === 'body' ? `b${live.gear ? 1 : 0}${live.top ? 1 : 0}|${same}` : `${y}${s}${f}|${same}`;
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
      return this.paint(key, look, H, res, { ...o, ...move, loop: true, only }, y === 'gear' && UNDER.has(look.parts.drive ?? '') && !look.pieces?.some((p) => p.far));
    };
    const body = get('body');
    if (!body) {
      this.direct++;
      this.short++;
      // Small and without a picture yet: the vehicle itself, its further pieces come with the picture.
      drawVehicleLocal(ctx, h < SMALL && look.pieces ? bare(look) : look, h, { ...o, phase: ((frame + 0.5) / FRAMES) * TAU, moving: s === 'moving', work: s === 'work', loop: true });
      return;
    }
    this.used++;
    const f = h / H;
    const put = (sp: Sprite) => ctx.drawImage(sp.img, -sp.x * f, -sp.y * f, sp.w * f, sp.h * f);
    // From the back to the front. What moves and has no picture yet is drawn by itself, behind or before the body's.
    const move = (y: 'gear' | 'top') => {
      const sp = get(y);
      if (sp) return put(sp);
      this.partly++;
      drawVehicleLocal(ctx, look, h, { ...o, phase: (((frame % stepsOf(look, y)) + 0.5) / FRAMES) * TAU, moving: s === 'moving', work: s === 'work', loop: true, only: { [y]: true } });
    };
    if (live.gear) move('gear');
    put(body);
    if (live.top) move('top');
  }
  /** Makes one picture if there is room and time for it. `low`: only the strip under the body. */
  private paint(key: string, look: VehicleLook, H: number, res: number, art: VehicleArtOpts, low: boolean): Sprite | null {
    const r = reachOf(look, H);
    const f = frameOf(look, H);
    const up = low ? Math.min(r.up, f.H * 0.45 - f.baseY) : r.up;
    const [pw, ph] = [Math.ceil(Math.ceil(r.side * 2) * res), Math.ceil(Math.ceil(up + r.down) * res)];
    for (const [k, old] of this.map) {
      if (this.fresh >= MAKE_PER_FRAME || this.px + pw * ph <= SPRITE_BUDGET || this.now - old.at < IN_USE) break;
      this.map.delete(k);
      this.px -= old.img.width * old.img.height;
    }
    const img = this.fresh < MAKE_PER_FRAME && this.px + pw * ph <= SPRITE_BUDGET ? this.make(pw, ph) : null;
    const c = img?.getContext('2d');
    if (!img || !c) return null;
    c.scale(res, res);
    c.translate(r.side, up);
    drawVehicleLocal(c, look, H, art);
    const sp = { img, w: pw / res, h: ph / res, x: r.side, y: up, at: this.now };
    this.map.set(key, sp);
    this.px += pw * ph;
    this.made++;
    this.fresh++;
    return sp;
  }
}
