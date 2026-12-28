/**
 * F6.0-02 procedural 2.5D vehicle art (no assets). A vehicle is drawn from its
 * look (class, style, part ids) and its blueprint seed: the same design always
 * looks the same (after a reload too), different designs differ in controlled
 * ways (proportions, hue, part variants). Parts are drawn as simple volumes with
 * a light gradient; drives animate with a shared phase (wheels turn, legs step,
 * wings and fins beat, propellers spin). Local frame: x forward, y up (away
 * from the ground); the caller rotates it onto the planet.
 *
 * ARAÇ-TASARIM-1: a design drawn by a people carries its identity (`look.art`, the one its buildings have): the race mark
 * sets proportions, wheel, leg and segment counts and the crest, the architecture family the weave of the hull, the base
 * element its material. Parts stand where the design places them. A look without them is drawn as it always was. Nothing
 * here is read by the simulation.
 */
import { mountOf } from '../sim/designCore';
import { ORNAMENT, pieceBox, sizeOf } from '../sim/pieces';
import { readMark } from '../sim/raceMark';
import type { DesignPiece, Material, PartPlace, VehicleLook, VehicleSlot } from '../sim/types';
import { airDrawn, airDrive, airHull, airPiece } from './airArt';
import { drawSpacecraft } from './spaceArt';
import { crest, drawOrnament, hullForm, partForm, rr, shade, TAU, type Pen } from './pieceArt';

/** Deterministic 0..1 values from a seed (no RNG state). */
function rnd(seed: number, k: number): number {
  let h = (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface VehicleArtOpts {
  /** Owner colour (accent stripe / markings). */
  accent: string;
  /** Animation phase (0.. any; e.g. ms / 120); moving = true animates the drive. */
  phase: number;
  moving: boolean;
  /** ARAÇ-TASARIM-2: it searches or samples where it stands: only its sensors move. */
  work?: boolean;
  /** UZAY-ARAÇ-1: a craft under its parachute. */
  chute?: boolean;
  /**
   * ARAÇ-TASARIM-3: one layer of the picture alone (vehicleSprites.ts): `gear` what moves behind the body, `top` what moves
   * before it, `body` the rest; with `gear` and `top` in the body where they stand still. Absent: everything.
   */
  only?: { gear?: boolean; body?: boolean; top?: boolean };
  /** LOJİSTİK-1.1: without its finer lines and further pieces: a stand-in for the moment its picture takes (vehicleSprites.ts). */
  plain?: boolean;
  /** The phase is a turn (0..2 pi) that has to end where it began (vehicleSprites.ts). */
  loop?: boolean;
  /**
   * F6.3-06: base element of the builder's species. Sets the material family (carbon: dark
   * steel / soft organic; silicon: pale glassy ceramic / crystalline chitin; boron: fibrous
   * tan ceramic; carbon-silicon: mixed). Absent: carbon (older callers).
   */
  base?: 'carbon' | 'silicon' | 'boron' | 'carbonSilicon';
}

/** F6.3-06: material palette (light, dark, rim, detail) by production style and base element. */
export function vehicleMaterial(bio: boolean, base: VehicleArtOpts['base'], hue: number): { light: string; dark: string; rim: string; detail: string; gloss: number } {
  const b = base ?? 'carbon';
  if (!bio) {
    if (b === 'silicon') return { light: `hsl(${200 + (hue % 20)} 26% 82%)`, dark: `hsl(${205 + (hue % 20)} 24% 36%)`, rim: 'rgba(225,245,255,0.85)', detail: 'rgba(40,70,95,0.55)', gloss: 0.55 };
    if (b === 'boron') return { light: `hsl(${34 + (hue % 12)} 24% 70%)`, dark: `hsl(${28 + (hue % 12)} 26% 30%)`, rim: 'rgba(255,236,200,0.7)', detail: 'rgba(70,50,30,0.55)', gloss: 0.3 };
    if (b === 'carbonSilicon') return { light: `hsl(${hue} 16% 76%)`, dark: `hsl(${hue + 10} 20% 32%)`, rim: 'rgba(220,240,255,0.75)', detail: 'rgba(20,30,40,0.55)', gloss: 0.45 };
    return { light: `hsl(${hue} 12% 72%)`, dark: `hsl(${hue} 18% 30%)`, rim: 'rgba(235,240,245,0.7)', detail: 'rgba(15,18,22,0.55)', gloss: 0.4 };
  }
  if (b === 'silicon') return { light: `hsl(${190 + (hue % 40)} 30% 70%)`, dark: `hsl(${200 + (hue % 40)} 34% 30%)`, rim: 'rgba(210,250,255,0.85)', detail: 'rgba(230,250,255,0.45)', gloss: 0.6 };
  if (b === 'boron') return { light: `hsl(${30 + (hue % 30)} 30% 62%)`, dark: `hsl(${24 + (hue % 30)} 34% 28%)`, rim: 'rgba(255,230,190,0.6)', detail: 'rgba(80,50,25,0.5)', gloss: 0.35 };
  return { light: `hsl(${hue} 45% 58%)`, dark: `hsl(${hue} 50% 26%)`, rim: 'rgba(255,245,225,0.55)', detail: `hsla(${hue + 330} 60% 30% / 0.55)`, gloss: b === 'carbonSilicon' ? 0.5 : 0.35 };
}

/** The body colour of a chosen material class over the people's own palette (own vehicles only; others are never told). */
const CLASS_TINT: Partial<Record<Material, readonly [string, string]>> = { alloy: ['#dfe5ea', '#66717b'], highAlloy: ['#9aa7bb', '#252c3a'], composite: ['#6d7379', '#1b1e22'], ceramic: ['#f1ece2', '#8d8677'] };
const SOLVENT_GLASS: Record<string, string> = { water: 'rgba(160,210,255,0.8)', methane: 'rgba(255,190,120,0.8)', ammonia: 'rgba(200,170,255,0.8)', formamide: 'rgba(190,240,170,0.8)' };

/** Length, height and base line of a vehicle drawn `h` px high: what the permille of its design are of. */
export function frameOf(look: Pick<VehicleLook, 'cls' | 'seed' | 'art'>, h: number): { L: number; H: number; baseY: number } {
  const sd = look.seed >>> 0;
  const mark = look.art?.mark !== undefined ? readMark(look.art.mark) : null;
  const L = h * (1.7 + rnd(sd, 1) * 0.5) * (mark ? { axial: 0.92, radial: 0.84, chain: 1.12, offset: 1 }[mark.layout] : 1);
  const H = h * (0.5 + rnd(sd, 2) * 0.15) * (mark ? { low: 0.88, mid: 1, tall: 1.14 }[mark.rise] : 1);
  return { L, H, baseY: look.cls === 'land' ? H * 0.35 : 0 };
}
/** How far a drawn vehicle reaches from its middle, in pixels (pieces included). */
export function reachOf(look: VehicleLook, h: number, tight = false): { side: number; up: number; down: number } {
  const { L, H, baseY } = frameOf(look, h);
  // `tight`: the editor's frame, close round the usual body; a wing or a long feeler is cut in neither.
  let [side, up, down] = tight && look.cls !== 'air' ? [700, 1450, 860] : [820, 2050, 950];
  for (const p of look.pieces ?? []) {
    const b = pieceBox(p);
    side = Math.max(side, Math.abs(b.x) + b.w / 2 + 40);
    up = Math.max(up, b.y + b.h / 2 + 200);
    down = Math.max(down, b.h / 2 - b.y + 60);
  }
  return { side: (side * L) / 1000 + 2, up: (up * H) / 1000 - baseY + 2, down: (down * H) / 1000 + baseY + 2 };
}
/** The mount of a part itself: drawn in a frame of its own. */
const MIDDLE: PartPlace = { x: 0, y: 0, rot: 0, scale: 1000 };
/** Below this height the seams, rivets and weave of a hull are finer than a pixel, and so are its smallest pieces. */
export const DETAIL_PX = 13;

/**
 * Draw a vehicle centred at (0,0) with height `h` px (length about 2h), facing +x.
 * The caller translates/rotates the context.
 */
export function drawVehicleLocal(ctx: CanvasRenderingContext2D, look: VehicleLook, h: number, o: VehicleArtOpts): void {
  const p = look.parts;
  const sd = look.seed >>> 0;
  const mark = look.art?.mark !== undefined ? readMark(look.art.mark) : null;
  const { L, H, baseY } = frameOf(look, h);
  const variant = Math.floor(rnd(sd, 3) * 3);
  const base = look.art?.base ?? o.base;
  const t = o.moving ? o.phase : 0;
  const tw = o.moving || o.work ? o.phase : 0;
  const k = (m: number) => (o.loop ? Math.max(1, Math.round(m)) : m);
  const bio = look.style === 'biological';
  const hue = bio ? Math.floor(20 + rnd(sd, 4) * 140) : Math.floor(190 + rnd(sd, 4) * 40);
  // Designs of one people share its hue; the seed moves it only a little.
  const mat = vehicleMaterial(bio, base, mark ? (bio ? 20 + ((mark.seed * 7) % 150) + (hue % 12) : 185 + ((mark.seed * 5) % 50) + (hue % 8)) : hue);
  const tint = look.mats?.hull ? CLASS_TINT[look.mats.hull] : undefined;
  const light = tint?.[0] ?? mat.light;
  const dark = tint?.[1] ?? mat.dark;
  const glass = SOLVENT_GLASS[mark?.solvent ?? 'water'] ?? SOLVENT_GLASS.water!;
  const line = 'rgba(10,12,14,0.75)';
  ctx.lineWidth = Math.max(0.8, h / 22);
  ctx.lineJoin = 'round';
  const cls = look.cls;
  const top = baseY - H;
  const pen: Pen = { ctx, h, L, H, baseY, light, dark, rim: mat.rim, detail: mat.detail, glass, line, accent: o.accent, bio, mark, art: look.art ?? null, t, tw, k };
  const formed = (slot: VehicleSlot): boolean => {
    const f = look.forms?.[slot];
    return !!f && partForm(pen, p[slot] ?? '', f);
  };
  /** Draw a part where the design puts it (its own mount without a place). */
  const placed = (part: string, at: PartPlace | undefined, draw: () => void): void => {
    const mt = at ? mountOf(part) : null;
    if (!mt) return draw();
    const [x, y] = [(L * mt.x) / 1000, baseY - (H * mt.y) / 1000];
    ctx.save();
    ctx.translate(x + (L * at!.x) / 1000, y - (H * at!.y) / 1000);
    ctx.rotate((-at!.rot * Math.PI) / 180);
    ctx.scale((at!.scale / 1000) * (at!.mirror ? -1 : 1), at!.scale / 1000);
    ctx.translate(-x, -y);
    draw();
    ctx.restore();
  };

  if (cls === 'space') return drawSpacecraft(pen, look, { burning: o.moving, ...(o.chute ? { chute: true } : {}) });

  const { gear: G = false, body: B = false, top: T = false } = o.only ?? { gear: true, body: true, top: true };

  // Ground shadow (land/sea only).
  if (G && (cls === 'land' || cls === 'sea')) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, baseY + H * 0.55, L * 0.55, H * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const put = (list: readonly DesignPiece[] | undefined, far: boolean) => {
    if (!o.plain) for (const x of list ?? []) if (!!x.far === far) piece(x);
  };
  if (G && look.pieces) {
    // The side turned away: a little higher and further back, in the shade of the body.
    ctx.save();
    ctx.translate(-H * 0.07, -H * 0.17);
    ctx.globalAlpha = 0.72;
    put(look.pieces, true);
    ctx.restore();
  }

  // ---- drive under/behind the hull
  const drive = p.drive ?? '';
  const early = drive === 'm_wheels' || drive === 'm_tracks' || drive === 'b_legs';
  ctx.strokeStyle = line;
  const running = () => {
  if (formed('drive')) return;
  if (drive === 'm_wheels' || drive === 'm_tracks') {
    const n = mark ? (drive === 'm_wheels' ? Math.min(4, mark.prongs) : 2 + mark.prongs) : drive === 'm_wheels' ? 2 + (variant === 2 ? 1 : 0) : 4;
    const r = drive === 'm_wheels' ? H * (n > 3 ? 0.25 : 0.32) : H * 0.2;
    if (drive === 'm_tracks') {
      ctx.fillStyle = '#23272b';
      rr(ctx, -L * 0.45, baseY + H * 0.05, L * 0.9, r * 2.4, r * 1.2);
      ctx.fill();
      ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      const x = -L * 0.32 + (i * L * 0.64) / (n - 1);
      const y = baseY + H * 0.05 + r * (drive === 'm_tracks' ? 1.2 : 1);
      ctx.fillStyle = shade(ctx, x, y - r, y + r, '#55595e', '#1c1e21');
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Spokes turn with the phase.
      ctx.beginPath();
      for (let q = 0; q < 3; q++) {
        const a = t * k(0.9) + (q * Math.PI * 2) / 3;
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      }
      ctx.stroke();
    }
  } else if (drive === 'b_legs') {
    // F6.3-06: articulated legs (hip - knee - foot) in an alternating tripod gait: a lifted leg
    // swings forward, a planted one pushes back; joints carry knuckles, feet a small pad.
    const pairs = mark ? Math.min(4, mark.prongs) : 3;
    const thick = Math.max(1, h / 9);
    for (const side of [1, 0]) {
      ctx.strokeStyle = side ? dark : mat.dark;
      ctx.globalAlpha = side ? 1 : 0.55;
      for (let i = 0; i < pairs; i++) {
        const x = -L * 0.3 + (i * L * 0.6) / (pairs - 1) + (side ? 0 : L * 0.05);
        const ph = t * k(1.4) + (i + side) * Math.PI;
        const swing = Math.sin(ph) * H * 0.28;
        const lift = Math.max(0, Math.cos(ph)) * H * 0.18;
        const knee = { x: x + swing * 0.5 + H * 0.22, y: baseY + H * 0.22 - lift * 0.6 };
        const foot = { x: x + swing, y: baseY + H * 0.78 - lift };
        ctx.lineWidth = thick * 1.15;
        ctx.beginPath();
        ctx.moveTo(x, baseY - H * 0.05);
        ctx.lineTo(knee.x, knee.y);
        ctx.stroke();
        ctx.lineWidth = thick * 0.8;
        ctx.beginPath();
        ctx.moveTo(knee.x, knee.y);
        ctx.lineTo(foot.x, foot.y);
        ctx.stroke();
        ctx.fillStyle = side ? light : dark;
        ctx.beginPath();
        ctx.arc(knee.x, knee.y, thick * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(foot.x + thick * 0.4, foot.y, thick * 0.9, thick * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(0.8, h / 22);
  }
  };
  if (G && early) placed(drive, look.place?.drive, running);
  if (G && (drive === 'm_tracks' || drive === 'm_wheels') && !look.forms?.drive) {
    // Suspension arms / mudguard over the running gear (mechanical land vehicles).
    ctx.strokeStyle = mat.detail;
    ctx.beginPath();
    ctx.moveTo(-L * 0.46, baseY + H * 0.02);
    ctx.quadraticCurveTo(0, baseY - H * 0.06, L * 0.46, baseY + H * 0.02);
    ctx.stroke();
    ctx.strokeStyle = line;
  }

  // ---- hull
  const hull = p.hull ?? '';
  if (G && cls === 'sea' && hull === 'm_sealed') {
    // F6.3-06: displacement keel and a bow wave while under way (surface vessel silhouette).
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(L * 0.52, baseY - H * 0.3);
    ctx.quadraticCurveTo(L * 0.3, baseY + H * 0.3, -L * 0.42, baseY + H * 0.12);
    ctx.lineTo(-L * 0.5, baseY - H * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (o.moving) {
      ctx.strokeStyle = 'rgba(235,245,255,0.75)';
      for (let n = 0; n < 2; n++) {
        const w = ((o.loop ? t / TAU : t * 0.6) + n * 0.5) % 1;
        ctx.beginPath();
        ctx.moveTo(L * (0.5 + w * 0.08), baseY + H * 0.05);
        ctx.quadraticCurveTo(L * (0.38 - w * 0.3), baseY + H * (0.2 + w * 0.1), L * (0.1 - w * 0.5), baseY + H * 0.12);
        ctx.stroke();
      }
      ctx.strokeStyle = line;
    }
  }

  // The far wing of an aircraft, behind its body.
  const flown = airDrawn(drive, look.forms?.drive ?? 0);
  if (G && flown) airDrive(pen, drive, look.forms?.drive ?? 0, false);
  const burns = p.power === 'm_engine' || p.power === 'm_solvent';
  if (B) bodyLayer();
  if (T) topLayer();

  function bodyLayer(): void {
  const shape = look.forms?.hull ? (hullForm(pen, hull, look.forms.hull) ?? airHull(pen, hull, look.forms.hull)) : null;
  if (shape) {
    shape.under?.();
    ctx.fillStyle = shade(ctx, 0, top, baseY + H * 0.1, light, dark);
    ctx.beginPath();
    shape.outline();
    ctx.fill();
    ctx.stroke();
  } else if (hull === 'm_frame') {
    ctx.fillStyle = shade(ctx, 0, top, baseY + H * 0.1, light, dark);
    rr(ctx, -L * 0.5, top + H * 0.35, L, H * 0.75, H * 0.12);
    ctx.fill();
    ctx.stroke();
    if (mark && look.art) {
      // The people's cab: its shape is their architecture family, its place their massing.
      const at = L * { axial: 0.08, radial: -0.02, chain: 0.12, offset: 0.16 }[mark.layout];
      const w = L * 0.34;
      const roof = top - H * { low: 0, mid: 0.12, tall: 0.26 }[mark.rise];
      const floor = top + H * 0.42;
      ctx.fillStyle = shade(ctx, 0, roof, floor, light, dark);
      ctx.beginPath();
      if (look.art.style === 'shell') {
        ctx.moveTo(at, floor);
        ctx.bezierCurveTo(at, roof - H * 0.1, at + w, roof - H * 0.1, at + w, floor);
      } else if (look.art.style === 'lattice') {
        ctx.moveTo(at, floor);
        ctx.lineTo(at + w * 0.22, roof);
        ctx.lineTo(at + w * 0.7, roof);
        ctx.lineTo(at + w, floor);
      } else if (look.art.style === 'strata') {
        ctx.moveTo(at, floor);
        ctx.lineTo(at, roof);
        ctx.lineTo(at + w * 0.55, roof);
        ctx.lineTo(at + w * 0.55, (roof + floor) / 2);
        ctx.lineTo(at + w, (roof + floor) / 2);
        ctx.lineTo(at + w, floor);
      } else {
        ctx.moveTo(at - w * 0.1, floor);
        ctx.quadraticCurveTo(at + w * 0.1, roof, at + w * 0.8, roof);
        ctx.quadraticCurveTo(at + w * 1.08, roof + H * 0.1, at + w, floor);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = glass;
      rr(ctx, at + w * 0.52, (roof + floor) / 2 + H * 0.02, w * 0.36, H * 0.15, H * 0.05);
      ctx.fill();
    } else {
      // Cab (front, variant height).
      ctx.fillStyle = shade(ctx, 0, top, top + H * 0.4, light, dark);
      rr(ctx, L * (0.05 + variant * 0.05), top - H * (0.05 + variant * 0.08), L * 0.38, H * 0.48, H * 0.1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = glass;
      rr(ctx, L * (0.22 + variant * 0.05), top + H * 0.02 - variant * H * 0.08, L * 0.17, H * 0.22, H * 0.05);
      ctx.fill();
    }
  } else if (hull === 'm_light') {
    // Folded composite sheet: a low wedge without fasteners, the canopy flush with it.
    ctx.fillStyle = shade(ctx, 0, top, baseY + H * 0.1, light, dark);
    ctx.beginPath();
    ctx.moveTo(-L * 0.5, top + H * 0.5);
    ctx.lineTo(-L * 0.28, top + H * 0.22);
    ctx.lineTo(L * 0.16, top + H * 0.12);
    ctx.lineTo(L * 0.5, top + H * 0.72);
    ctx.lineTo(L * 0.42, top + H * 1.1);
    ctx.lineTo(-L * 0.46, top + H * 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(L * 0.14, top + H * 0.2);
    ctx.lineTo(L * 0.36, top + H * 0.56);
    ctx.lineTo(L * 0.08, top + H * 0.5);
    ctx.closePath();
    ctx.fill();
  } else if (hull === 'm_sealed' || hull === 'm_airframe') {
    const air = hull === 'm_airframe';
    const hh = air ? H * 0.55 : H * 0.8;
    ctx.fillStyle = shade(ctx, 0, -hh / 2, hh / 2, light, dark);
    ctx.beginPath();
    ctx.ellipse(0, baseY - hh * 0.3, L * 0.5, hh / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!air) {
      // Conning tower (sub) / deck house (sea).
      ctx.fillStyle = shade(ctx, 0, -hh, 0, light, dark);
      rr(ctx, -L * 0.05 - variant * L * 0.04, baseY - hh * 1.05, L * 0.2, hh * 0.45, hh * 0.1);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(L * 0.33, baseY - hh * 0.38, L * 0.07, hh * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (hull === 'b_carapace' || hull === 'b_glider') {
    ctx.fillStyle = shade(ctx, 0, top, baseY, light, dark);
    const segs = mark ? 1 + mark.prongs : 3 + variant;
    for (let i = segs - 1; i >= 0; i--) {
      const x = -L * 0.35 + (i * L * 0.6) / Math.max(1, segs - 1);
      const pulse = 1 + Math.sin(t * k(0.7) + i) * 0.03;
      ctx.beginPath();
      ctx.ellipse(x, baseY - H * 0.45, (L / segs) * 0.75, H * 0.55 * pulse * (hull === 'b_glider' ? 0.5 : 1), 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (hull === 'b_lamina') {
    // Overlapping fibre leaves, the front one on top.
    const leaves = mark ? 1 + mark.prongs : 4;
    for (let i = 0; i < leaves; i++) {
      const x = -L * 0.34 + (i * L * 0.56) / (leaves - 1);
      ctx.fillStyle = shade(ctx, 0, top, baseY, light, dark);
      ctx.beginPath();
      ctx.moveTo(x - L * 0.18, baseY + H * 0.05);
      ctx.quadraticCurveTo(x - L * 0.16, top + H * 0.2, x + L * 0.14, top + H * 0.22);
      ctx.quadraticCurveTo(x + L * 0.26, baseY - H * 0.4, x + L * 0.2, baseY + H * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (hull === 'b_mantle') {
    ctx.fillStyle = shade(ctx, 0, -H, H * 0.3, light, dark);
    const pulse = 1 + Math.sin(t * k(0.8)) * 0.06;
    ctx.beginPath();
    ctx.moveTo(L * 0.5, baseY - H * 0.3);
    ctx.quadraticCurveTo(L * 0.2, baseY - H * 1.0 * pulse, -L * 0.45, baseY - H * 0.35);
    ctx.quadraticCurveTo(L * 0.1, baseY + H * 0.35 * pulse, L * 0.5, baseY - H * 0.3);
    ctx.fill();
    ctx.stroke();
    // Trailing tentacles.
    ctx.strokeStyle = dark;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.42, baseY - H * 0.35 + k * H * 0.1);
      ctx.quadraticCurveTo(-L * 0.6, baseY - H * 0.3 + k * H * 0.1 + Math.sin(t + k) * H * 0.15, -L * 0.75, baseY - H * 0.25 + k * H * 0.12);
      ctx.stroke();
    }
    ctx.strokeStyle = line;
  }

  // ---- F6.3-06 material layer: seams, fasteners, vents, rim light and a controlled specular (mechanical);
  // veins, chitin highlights, crystal facets or fibre striations (biological). Small, aligned details only.
  ctx.save();
  ctx.lineWidth = Math.max(0.6, h / 30);
  // Every detail is clipped to the hull's own outline (no stray lines past the silhouette).
  const shell: { cx: number; cy: number; rx: number; ry: number } | null =
    hull === 'm_sealed' || hull === 'm_airframe'
      ? { cx: 0, cy: baseY - (hull === 'm_airframe' ? H * 0.55 : H * 0.8) * 0.3, rx: L * 0.5, ry: (hull === 'm_airframe' ? H * 0.55 : H * 0.8) / 2 }
      : hull === 'b_carapace' || hull === 'b_glider'
        ? { cx: 0, cy: baseY - H * 0.45, rx: L * 0.52, ry: H * 0.55 * (hull === 'b_glider' ? 0.5 : 1) }
        : hull === 'b_mantle'
          ? { cx: 0, cy: baseY - H * 0.32, rx: L * 0.48, ry: H * 0.5 }
          : null;
  ctx.beginPath();
  if (shape) shape.outline();
  else if (shell) ctx.ellipse(shell.cx, shell.cy, shell.rx, shell.ry, 0, 0, Math.PI * 2);
  else rr(ctx, -L * 0.5, top + H * 0.35, hull === 'm_frame' ? L : L * 0.74, H * 0.75, H * 0.12);
  ctx.clip();
  if (!shape && shell && (hull === 'b_carapace' || hull === 'b_glider')) {
    // Segmented domes are upper halves only.
    ctx.beginPath();
    ctx.rect(-L, shell.cy - shell.ry * 1.1, L * 2, shell.ry * 1.1);
    ctx.clip();
  }
  const bodyTop = shell ? shell.cy - shell.ry : top + H * 0.35;
  // LOD: at icon size every line below is thinner than a pixel.
  const fine = h >= DETAIL_PX && !o.plain;
  if (fine && !bio) {
    ctx.strokeStyle = mat.detail;
    const seams = 2 + variant;
    for (let k = 1; k <= seams; k++) {
      const x = -L * 0.42 + (k * L * 0.72) / (seams + 1);
      ctx.beginPath();
      ctx.moveTo(x, bodyTop + H * 0.12);
      ctx.lineTo(x, baseY + (hull === 'm_frame' ? H * 0.05 : -H * 0.05));
      ctx.stroke();
    }
    ctx.fillStyle = mat.detail;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.arc(-L * 0.4 + k * L * 0.13, bodyTop + H * 0.17, Math.max(0.5, h / 34), 0, Math.PI * 2);
      ctx.fill();
    }
    // Vent grille.
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.3, bodyTop + H * (0.32 + k * 0.08));
      ctx.lineTo(-L * 0.16, bodyTop + H * (0.32 + k * 0.08));
      ctx.stroke();
    }
    if (hull === 'm_frame' && !shape) {
      // Hatch.
      ctx.strokeRect(-L * 0.08, top + H * 0.5, L * 0.12, H * 0.42);
    }
    if (base === 'silicon' || base === 'carbonSilicon') {
      // Faux translucency: an inner glow band under the glassy shell.
      ctx.fillStyle = 'rgba(170,225,255,0.22)';
      rr(ctx, -L * 0.36, bodyTop + H * 0.28, L * 0.6, H * 0.18, H * 0.08);
      ctx.fill();
    }
    if (base === 'boron') {
      ctx.strokeStyle = 'rgba(90,60,30,0.35)';
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.moveTo(-L * 0.45, bodyTop + H * (0.25 + k * 0.1));
        ctx.lineTo(L * 0.45, bodyTop + H * (0.22 + k * 0.1));
        ctx.stroke();
      }
    }
  } else if (fine) {
    const segs = shape ? 2 : hull === 'b_carapace' || hull === 'b_glider' ? (mark ? 1 + mark.prongs : 3 + variant) : 1;
    for (let i = 0; i < segs; i++) {
      const x = segs > 1 ? -L * 0.35 + (i * L * 0.6) / Math.max(1, segs - 1) : 0;
      const w = segs > 1 ? (L / segs) * 0.6 : L * 0.35;
      if (base === 'silicon' || base === 'carbonSilicon') {
        // Crystalline facets catching the light.
        ctx.fillStyle = mat.detail;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.3, bodyTop + H * 0.3);
        ctx.lineTo(x, bodyTop + H * 0.08);
        ctx.lineTo(x + w * 0.25, bodyTop + H * 0.3);
        ctx.closePath();
        ctx.fill();
      } else if (base === 'boron') {
        ctx.strokeStyle = mat.detail;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(x + k * w * 0.3, bodyTop + H * 0.15);
          ctx.lineTo(x + k * w * 0.4, baseY - H * 0.1);
          ctx.stroke();
        }
      } else {
        // Veins.
        ctx.strokeStyle = mat.detail;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.5, baseY - H * 0.25);
        ctx.quadraticCurveTo(x - w * 0.1, bodyTop + H * 0.3, x + w * 0.4, bodyTop + H * 0.25);
        ctx.stroke();
      }
      // Chitin highlight arc per segment.
      ctx.strokeStyle = mat.rim;
      ctx.beginPath();
      ctx.ellipse(x, baseY - H * 0.45, w * 0.8, H * 0.42 * (hull === 'b_glider' ? 0.5 : 1), 0, Math.PI * 1.15, Math.PI * 1.55);
      ctx.stroke();
    }
  }
  if (fine && look.art && mark) {
    // The weave of the people's architecture family.
    ctx.strokeStyle = mat.detail;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const x = -L * 0.42 + k * L * 0.22;
      if (look.art.style === 'lattice') {
        ctx.moveTo(x, baseY);
        ctx.lineTo(x + L * 0.2, bodyTop + H * 0.1);
        ctx.moveTo(x + L * 0.2, baseY);
        ctx.lineTo(x, bodyTop + H * 0.1);
      } else if (look.art.style === 'strata') {
        ctx.moveTo(-L * 0.5, bodyTop + H * (0.2 + k * 0.17));
        ctx.lineTo(L * 0.5, bodyTop + H * (0.2 + k * 0.17));
      } else if (look.art.style === 'fiber') {
        ctx.moveTo(x - L * 0.08, baseY);
        ctx.quadraticCurveTo(x + L * 0.04, bodyTop + H * 0.3, x + L * 0.3, bodyTop + H * 0.06);
      } else {
        ctx.moveTo(x + L * 0.16, baseY - H * 0.1);
        ctx.arc(x + L * 0.06, baseY - H * 0.1, L * 0.1, 0, Math.PI, true);
      }
    }
    ctx.stroke();
  }
  // Rim light along the upper edge and a specular streak (light from the upper front).
  ctx.strokeStyle = mat.rim;
  ctx.lineWidth = Math.max(0.7, h / 26);
  ctx.beginPath();
  if (shell) ctx.ellipse(shell.cx, shell.cy + H * 0.03, shell.rx * 0.94, shell.ry * 0.9, 0, Math.PI * 1.12, Math.PI * 1.85);
  else {
    ctx.moveTo(-L * 0.46, bodyTop + H * 0.06);
    ctx.lineTo(L * 0.46, bodyTop + H * 0.06);
  }
  ctx.stroke();
  ctx.fillStyle = `rgba(255,255,255,${(0.12 + mat.gloss * 0.25).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(L * 0.12, bodyTop + H * 0.16, L * 0.16, H * 0.05, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = line;
  ctx.lineWidth = Math.max(0.8, h / 22);
  shape?.over?.();

  // ---- accent stripe (owner)
  ctx.strokeStyle = o.accent;
  ctx.lineWidth = Math.max(1, h / 12);
  ctx.beginPath();
  const band = baseY - H * (hull === 'b_glider' ? 0.5 : 0.25);
  ctx.moveTo(-L * 0.38, band);
  ctx.lineTo(L * 0.05, band);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, h / 22);
  ctx.strokeStyle = line;

  if (mark) {
    ctx.fillStyle = mat.light;
    const roof = hull === 'm_frame' || hull === 'm_light' || hull === 'b_lamina' ? top + H * 0.36 : hull === 'b_mantle' ? baseY - H * 0.62 : hull === 'b_carapace' ? baseY - H * 0.98 : bodyTop + H * 0.03;
    crest(ctx, mark, -L * 0.07, roof, L * 0.17, H * 0.42);
  }

  const tank = p.tank ?? '';
  placed(tank, look.place?.tank, () => void (formed('tank') || drawTank(tank)));
  if (cls === 'sub' && hull === 'm_sealed' && !shape) {
    // Dive planes on the sail and a cruciform tail.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-L * 0.02, baseY - H * 0.7);
    ctx.lineTo(L * 0.14, baseY - H * 0.68);
    ctx.lineTo(L * 0.1, baseY - H * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-L * 0.42, baseY - H * 0.28);
    ctx.lineTo(-L * 0.56, baseY - H * 0.62);
    ctx.lineTo(-L * 0.5, baseY - H * 0.28);
    ctx.lineTo(-L * 0.56, baseY + H * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (!burns) engine();
  if (cls !== 'air') fittings();
  }

  /** The engine: with a plume it belongs to what moves, without one to the body. */
  function engine(): void {
  const power = p.power ?? '';
  placed(power, look.place?.power ?? (cls === 'air' ? MIDDLE : undefined), () => {
    // The slim body of an aircraft carries its engine lower.
    if (cls === 'air' && !bio && power !== 'm_cells' && power !== 'm_cells_d') ctx.translate(0, H * 0.36);
    if (formed('power')) return;
  if (power === 'm_engine' || power === 'm_solvent') {
    ctx.fillStyle = '#3a3d41';
    rr(ctx, -L * 0.52, top + H * 0.15, L * 0.08, H * 0.5, H * 0.03);
    ctx.fill();
    ctx.stroke();
    if (o.moving) {
      ctx.fillStyle = power === 'm_engine' ? 'rgba(255,170,60,0.7)' : 'rgba(170,200,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(-L * 0.6 - Math.abs(Math.sin(t * k(3))) * L * 0.05, top + H * 0.4, L * 0.07, H * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (power === 'm_cells' || power === 'm_cells_d') {
    // A pack of cells low on the flank; the dense ones are smaller and more.
    const n = power === 'm_cells_d' ? 5 : 3;
    ctx.fillStyle = power === 'm_cells_d' ? '#6fb7a8' : '#59636c';
    for (let k = 0; k < n; k++) ctx.fillRect(-L * 0.44 + (k * L * 0.2) / n, baseY - H * 0.12, (L * 0.14) / n, H * 0.14);
  } else if (power === 'b_metabolic') {
    ctx.fillStyle = `rgba(220,90,110,${0.45 + Math.sin(t * k(2)) * 0.15})`;
    ctx.beginPath();
    ctx.arc(-L * 0.05, baseY - H * 0.55, H * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  });
  }

  /** What moves before the body: the drive and its plume, and the sensors; on an aircraft also what its wings would hide. */
  function topLayer(): void {
  if (burns) engine();
  // ---- other drives drawn over the hull
  if (flown) airDrive(pen, drive, look.forms?.drive ?? 0, true);
  else if (!early) placed(drive, look.place?.drive, () => {
    if (formed('drive')) return;
  if (drive === 'm_screw' || drive === 'm_prop') {
    const x = drive === 'm_prop' ? L * 0.55 : -L * 0.55;
    const y = baseY - H * 0.3;
    ctx.strokeStyle = '#2b2e31';
    ctx.lineWidth = Math.max(1, h / 10);
    const a = t * k(4);
    ctx.beginPath();
    ctx.moveTo(x, y - Math.cos(a) * H * 0.4);
    ctx.lineTo(x, y + Math.cos(a) * H * 0.4);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.8, h / 22);
    ctx.strokeStyle = line;
  }
  if (drive === 'm_prop') {
    // F6.3-06: side-on wing pair (far wing raised, near wing lowered, swept) and a fin.
    ctx.fillStyle = shade(ctx, 0, -H, 0, light, dark);
    for (const [dy, alpha] of [[-1, 0.7], [1, 1]] as const) {
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(L * 0.16, baseY - H * 0.34);
      ctx.lineTo(-L * 0.18, baseY - H * 0.34 + dy * H * 0.62);
      ctx.lineTo(-L * 0.3, baseY - H * 0.34 + dy * H * 0.58);
      ctx.lineTo(-L * 0.08, baseY - H * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(-L * 0.38, baseY - H * 0.45);
    ctx.lineTo(-L * 0.52, baseY - H * 1.0);
    ctx.lineTo(-L * 0.58, baseY - H * 0.98);
    ctx.lineTo(-L * 0.5, baseY - H * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (drive === 'b_wings') {
    // F6.3-06: beating membrane wing on a leading-edge bone with ribs and a scalloped trailing edge.
    const beat = Math.sin(t * k(2.2)) * H * 0.6;
    const sh = { x: L * 0.12, y: baseY - H * 0.38 };
    const tip = { x: -L * 0.14, y: baseY - H * 1.35 - beat };
    const root = { x: -L * 0.34, y: baseY - H * 0.36 };
    const scal = [0.3, 0.6, 0.85].map((f) => ({ x: tip.x + (root.x - tip.x) * f - L * 0.04, y: tip.y + (root.y - tip.y) * f + H * 0.05 }));
    ctx.fillStyle = `${mat.light.replace('hsl(', 'hsla(').replace(')', ' / 0.72)')}`;
    ctx.beginPath();
    ctx.moveTo(sh.x, sh.y);
    ctx.quadraticCurveTo((sh.x + tip.x) / 2 + L * 0.06, (sh.y + tip.y) / 2 - H * 0.2, tip.x, tip.y);
    let prev = tip;
    for (const q of [...scal, root]) {
      ctx.quadraticCurveTo((prev.x + q.x) / 2 + L * 0.02, (prev.y + q.y) / 2 + H * 0.02, q.x, q.y);
      prev = q;
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = dark;
    for (const q of scal) {
      ctx.beginPath();
      ctx.moveTo(sh.x - L * 0.04, sh.y - H * 0.05);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
    ctx.lineWidth = Math.max(1, h / 12);
    ctx.beginPath();
    ctx.moveTo(sh.x, sh.y);
    ctx.quadraticCurveTo((sh.x + tip.x) / 2 + L * 0.06, (sh.y + tip.y) / 2 - H * 0.2, tip.x, tip.y);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.8, h / 22);
    ctx.strokeStyle = line;
    // Tail fan.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-L * 0.44, baseY - H * 0.42);
    ctx.lineTo(-L * 0.62, baseY - H * 0.62);
    ctx.lineTo(-L * 0.58, baseY - H * 0.4);
    ctx.lineTo(-L * 0.62, baseY - H * 0.22);
    ctx.closePath();
    ctx.fill();
  }
  if (drive === 'm_prop' && cls === 'air') {
    // F6.3-06: engine nacelle under the wing and a horizontal tailplane (aircraft silhouette).
    ctx.fillStyle = shade(ctx, 0, baseY - H * 0.5, baseY, light, dark);
    rr(ctx, -L * 0.12, baseY - H * 0.25, L * 0.22, H * 0.18, H * 0.09);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-L * 0.4, baseY - H * 0.42);
    ctx.lineTo(-L * 0.62, baseY - H * 0.5);
    ctx.lineTo(-L * 0.6, baseY - H * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (drive === 'b_fins') {
    ctx.fillStyle = dark;
    const f = Math.sin(t * k(2)) * H * 0.25;
    ctx.beginPath();
    ctx.moveTo(-L * 0.45, baseY - H * 0.3);
    ctx.lineTo(-L * 0.68, baseY - H * 0.7 + f);
    ctx.lineTo(-L * 0.62, baseY - H * 0.3);
    ctx.lineTo(-L * 0.68, baseY + H * 0.1 - f);
    ctx.closePath();
    ctx.fill();
  }
  });
  if (cls === 'air') fittings();
  // ---- sensors
  const sensor = p.sensor ?? '';
  placed(sensor, look.place?.sensor, () => void (formed('sensor') || drawSensor(sensor)));
  }
  /** Protection and the further pieces of this side. */
  function fittings(): void {
  const protect = p.protect ?? '';
  placed(protect, look.place?.protect, () => void (formed('protect') || drawShield(protect)));
  put(look.pieces, false);
  }

  /** One further piece: a working part as its slot draws it, or an ornament. */
  function piece(x: DesignPiece): void {
    const deco = ORNAMENT.has(x.part);
    const size = sizeOf(x.part);
    if (!size) return;
    const [w, hh] = [(L * size.w) / 1000, (H * size.h) / 1000];
    if ((Math.max(w, hh) * x.scale) / 1000 < 1.5) return;
    const m = deco ? { x: 0, y: 0 } : mountOf(x.part)!;
    ctx.save();
    ctx.translate((L * x.x) / 1000, baseY - (H * x.y) / 1000);
    ctx.rotate((-x.rot * Math.PI) / 180);
    ctx.scale((x.scale / 1000) * (x.mirror ? -1 : 1), x.scale / 1000);
    ctx.lineWidth = Math.max(0.8, h / 22);
    ctx.strokeStyle = line;
    if (deco) drawOrnament(pen, x.part, w, hh);
    else {
      ctx.translate((-L * m.x) / 1000, (H * m.y) / 1000 - baseY);
      if (tank0.has(x.part)) drawTank(x.part);
      else if (shield0.has(x.part)) drawShield(x.part);
      else drawSensor(x.part);
    }
    ctx.restore();
  }
  function drawTank(tank: string): void {
    if (airPiece(pen, tank)) return;
    if (tank === 'm_cargo' || tank === 'b_crop') {
      ctx.fillStyle = bio ? shade(ctx, 0, top, baseY, light, dark) : '#8a7a55';
      rr(ctx, -L * 0.48, top + H * 0.05, L * 0.42, H * 0.38, H * 0.06);
      ctx.fill();
      ctx.stroke();
    } else if (tank === 'm_tank_s' || tank === 'm_tank_l') {
      const w = tank === 'm_tank_l' ? L * 0.34 : L * 0.22;
      ctx.fillStyle = shade(ctx, 0, top + H * 0.1, top + H * 0.4, '#d9d3c4', '#7a7466');
      rr(ctx, -L * 0.46, top + H * 0.12, w, H * 0.26, H * 0.13);
      ctx.fill();
      ctx.stroke();
    } else if (tank === 'b_fat') {
      ctx.fillStyle = 'rgba(240,214,140,0.85)';
      ctx.beginPath();
      ctx.ellipse(-L * 0.32, top + H * 0.3, L * 0.12, H * 0.18 * (1 + Math.sin(t * k(0.6)) * 0.05), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  function drawShield(protect: string): void {
    if (protect === 'm_pressure') {
      ctx.strokeStyle = 'rgba(30,30,30,0.6)';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * L * 0.18, baseY - H * 0.65);
        ctx.lineTo(k * L * 0.18, baseY + H * 0.05);
        ctx.stroke();
      }
      ctx.strokeStyle = line;
    } else if (protect === 'm_thermal' || protect === 'b_thick') {
      ctx.fillStyle = protect === 'm_thermal' ? 'rgba(220,190,90,0.7)' : 'rgba(120,90,60,0.5)';
      rr(ctx, -L * 0.2, baseY - H * 0.15, L * 0.5, H * 0.12, H * 0.05);
      ctx.fill();
    } else if (protect === 'm_tiles') {
      ctx.fillStyle = 'rgba(232,226,212,0.92)';
      for (let k = 0; k < 6; k++) ctx.fillRect(-L * 0.2 + k * L * 0.085, baseY - H * (k % 2 ? 0.15 : 0.11), L * 0.075, H * 0.11);
    }
  }
  function drawSensor(sensor: string): void {
    ctx.fillStyle = '#1b1d1f';
    if (sensor === 'm_camera' || sensor === 'm_optic' || sensor === 'm_precise') {
      // It looks about while it searches (ARAÇ-TASARIM-3): the head swings on its mast.
      const turn = Math.sin(tw * k(1)) * L * 0.035;
      const mast = sensor === 'm_optic' ? H * 0.5 : sensor === 'm_precise' ? H * 0.28 : H * 0.15;
      ctx.beginPath();
      ctx.moveTo(L * 0.15, hull === 'm_airframe' ? baseY - H * 0.4 : top + H * 0.1);
      ctx.lineTo(L * 0.15, top - mast);
      ctx.stroke();
      ctx.fillStyle = sensor === 'm_optic' ? 'rgba(120,200,255,0.95)' : sensor === 'm_precise' ? 'rgba(235,200,255,0.95)' : '#444';
      ctx.beginPath();
      if (sensor === 'm_precise') ctx.ellipse(L * 0.15 + turn, top - mast, H * 0.17, H * 0.1, -0.35, 0, Math.PI * 2);
      else ctx.arc(L * 0.15 + turn, top - mast, H * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (sensor === 'm_sonar') {
      ctx.fillStyle = '#5e6a72';
      ctx.beginPath();
      ctx.ellipse(L * 0.3, baseY + H * 0.1, L * 0.08, H * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (tw) {
        // A ping that runs out from it.
        const u = (tw / TAU) % 1;
        ctx.globalAlpha = 0.7 * (1 - u);
        ctx.beginPath();
        ctx.arc(L * 0.3, baseY + H * 0.1, H * (0.2 + u * 0.5), -0.6, 1.2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    } else if (sensor === 'm_sampler' || sensor === 'b_probe') {
      // Sampling arm / proboscis reaching to the ground at the front.
      ctx.strokeStyle = sensor === 'b_probe' ? dark : '#3b3f44';
      ctx.lineWidth = Math.max(1, h / 12);
      const dip = Math.sin(tw * k(0.8)) * H * 0.1;
      ctx.beginPath();
      ctx.moveTo(L * 0.42, baseY - H * 0.3);
      ctx.lineTo(L * 0.62, baseY - H * 0.1);
      ctx.lineTo(L * 0.66, baseY + H * 0.4 + dip);
      ctx.stroke();
      ctx.lineWidth = Math.max(0.8, h / 22);
      ctx.strokeStyle = line;
    } else if (sensor === 'b_eyes' || sensor === 'b_keen') {
      const stalk = sensor === 'b_keen' ? H * 0.45 : H * 0.1;
      ctx.strokeStyle = dark;
      for (let k = 0; k < 2; k++) {
        const x = L * (0.3 + k * 0.08);
        ctx.beginPath();
        ctx.moveTo(x, baseY - H * (cls === 'air' ? 0.58 : 0.7));
        ctx.lineTo(x + H * 0.05, baseY - H * 0.7 - stalk);
        ctx.stroke();
        ctx.fillStyle = '#f2f0d8';
        ctx.beginPath();
        ctx.arc(x + H * 0.05, baseY - H * 0.7 - stalk, H * 0.09, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(x + H * (0.05 + 0.03 * Math.cos(tw * pen.k(1))), baseY - H * 0.7 - stalk, H * 0.04, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = line;
    } else if (sensor === 'b_crystal') {
      ctx.fillStyle = 'rgba(190,240,250,0.95)';
      ctx.beginPath();
      ctx.moveTo(L * 0.3, baseY - H * 0.72);
      ctx.lineTo(L * 0.34, baseY - H * 0.98);
      ctx.lineTo(L * 0.41, baseY - H * 0.86);
      ctx.lineTo(L * 0.4, baseY - H * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (sensor === 'b_lateral') {
      ctx.strokeStyle = 'rgba(250,240,200,0.8)';
      ctx.setLineDash([H * 0.08, H * 0.08]);
      ctx.beginPath();
      ctx.moveTo(-L * 0.35, baseY - H * 0.45);
      ctx.lineTo(L * 0.4, baseY - H * 0.45);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = line;
    }
  }
}
const tank0: ReadonlySet<string> = new Set(['m_tank_s', 'm_tank_l', 'm_cargo', 'b_fat', 'b_crop', 'm_hold', 'b_pouch', 'm_wing', 'b_winglet']);
const shield0: ReadonlySet<string> = new Set(['m_thermal', 'm_tiles', 'b_thick']);

/** A compact map icon by class (far zoom): chevron (land), boat (sea), lens (sub), delta (air). */
export function drawVehicleIcon(ctx: CanvasRenderingContext2D, cls: VehicleLook['cls'], s: number): void {
  ctx.beginPath();
  if (cls === 'land') {
    ctx.moveTo(s * 1.3, 0);
    ctx.lineTo(-s, -s);
    ctx.lineTo(-s * 0.4, 0);
    ctx.lineTo(-s, s);
  } else if (cls === 'sea') {
    ctx.moveTo(s * 1.3, 0);
    ctx.lineTo(s * 0.6, -s * 0.8);
    ctx.lineTo(-s, -s * 0.8);
    ctx.lineTo(-s, s * 0.8);
    ctx.lineTo(s * 0.6, s * 0.8);
  } else if (cls === 'sub') {
    ctx.ellipse(0, 0, s * 1.3, s * 0.65, 0, 0, Math.PI * 2);
  } else if (cls === 'space') {
    ctx.moveTo(s * 1.5, 0);
    ctx.quadraticCurveTo(s * 0.9, -s * 0.6, 0, -s * 0.6);
    ctx.lineTo(-s, -s * 1.1);
    ctx.lineTo(-s, s * 1.1);
    ctx.lineTo(0, s * 0.6);
    ctx.quadraticCurveTo(s * 0.9, s * 0.6, s * 1.5, 0);
  } else {
    ctx.moveTo(s * 1.4, 0);
    ctx.lineTo(-s, -s * 1.2);
    ctx.lineTo(-s * 0.5, 0);
    ctx.lineTo(-s, s * 1.2);
  }
  ctx.closePath();
}
