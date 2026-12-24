/**
 * ARAÇ-TASARIM-2 (E): vehicles on the map as pictures. The drawing is the one of the editor (vehicleArt.ts); here it is kept
 * per design, size, owner and step of the motion, so two hundred vehicles of a few designs cost a few drawings and two
 * hundred copies. A look is immutable (a retrofit makes a new one), so its own content is the version: nothing has to be
 * thrown away by hand, and what is not asked for falls out by age. When more is in view than there is room for, the rest is
 * drawn straight away as before instead of pushing out pictures that are still in use.
 */
import type { VehicleLook } from '../sim/types';
import { drawVehicleLocal, reachOf, type VehicleArtOpts } from './vehicleArt';
import { TAU } from './pieceArt';

/** Steps of one turn of the running gear, and the milliseconds of that turn (the old phase: 1 rad per 120 ms). */
export const FRAMES = 12;
const TURN_MS = 120 * TAU;
/** Below this height (px) every second step is enough: the spokes are a pixel or two. */
const SMALL = 20;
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

export class VehicleSprites {
  private map = new Map<string, Sprite>();
  private px = 0;
  private now = 0;
  private fresh = 0;
  /** Pictures made, used, and vehicles drawn without one (measurements). */
  made = 0;
  used = 0;
  direct = 0;
  constructor(private make: (w: number, h: number) => Canvas) {}
  get size(): number {
    return this.map.size;
  }
  /** The step of the motion at a moment; units run out of step with each other. */
  frame(now: number, id: number, s: SpriteState): number {
    if (now !== this.now) this.fresh = 0;
    this.now = now;
    if (s === 'still') return 0;
    const u = now / (s === 'work' ? WORK_MS : TURN_MS) + (id * 5) / FRAMES;
    return Math.floor((u - Math.floor(u)) * FRAMES);
  }
  /** Draws a vehicle `h` px high with its middle at the origin of `ctx`. */
  draw(ctx: CanvasRenderingContext2D, look: VehicleLook, h: number, s: SpriteState, frame: number, o: Pick<VehicleArtOpts, 'accent' | 'base'>, pxScale: number): void {
    // Sizes go in steps of a twelfth, drawn a little larger and scaled down: a pinch does not redraw every frame.
    const step = Math.ceil(12 * Math.log2(Math.max(4, h)));
    const H = 2 ** (step / 12);
    const res = Math.min(2, Math.max(1, pxScale));
    if (h < SMALL) frame &= ~1;
    const key = `${step}|${res}|${s}|${frame}|${o.accent}|${o.base ?? ''}|${lookKey(look)}`;
    let sp = this.map.get(key);
    if (sp) {
      // Youngest last.
      sp.at = this.now;
      this.map.delete(key);
      this.map.set(key, sp);
    } else {
      const r = reachOf(look, H);
      const [w, hh] = [Math.ceil(r.side * 2), Math.ceil(r.up + r.down)];
      const [pw, ph] = [Math.ceil(w * res), Math.ceil(hh * res)];
      const art = { ...o, phase: ((frame + 0.5) / FRAMES) * TAU, moving: s === 'moving', work: s === 'work', loop: true };
      for (const [k, old] of this.map) {
        if (this.fresh >= MAKE_PER_FRAME || this.px + pw * ph <= SPRITE_BUDGET || this.now - old.at < IN_USE) break;
        this.map.delete(k);
        this.px -= old.img.width * old.img.height;
      }
      const img = this.fresh < MAKE_PER_FRAME && this.px + pw * ph <= SPRITE_BUDGET ? this.make(pw, ph) : null;
      const c = img?.getContext('2d');
      if (!img || !c) {
        this.direct++;
        // Small and without a picture yet: the vehicle itself, its further pieces come with the picture.
        drawVehicleLocal(ctx, h < SMALL && look.pieces ? bare(look) : look, h, art);
        return;
      }
      c.scale(res, res);
      c.translate(r.side, r.up);
      drawVehicleLocal(c, look, H, art);
      sp = { img, w: pw / res, h: ph / res, x: r.side, y: r.up, at: this.now };
      this.map.set(key, sp);
      this.px += pw * ph;
      this.made++;
      this.fresh++;
    }
    this.used++;
    const f = h / H;
    ctx.drawImage(sp.img, -sp.x * f, -sp.y * f, sp.w * f, sp.h * f);
  }
}
