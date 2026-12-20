/**
 * Procedural creature art (F2.1-02). One species design drives one rig:
 * a light 3D skeleton (spine, head, limb chains) posed by a few universal,
 * data-driven motion families (idle / walk / swim / fly), projected
 * orthographically with a fixed pitch and a free yaw (rotatable preview),
 * and drawn as layered 2.5D volumes: outlined union of spheres for the
 * trunk, tapered tubes for limbs, membranes for fins and wings, with
 * material shading chosen by the base chemistry (carbon soft tissue,
 * silicon mineral plates, hybrid mixed, boron fibre/ceramic) and pigment
 * from solvent, habitat and temperature. Purely presentational: nothing
 * here reads or changes the simulation. Same design -> same look (seeded
 * by the design, not by Math.random).
 *
 * Speculative art rules, not a claim about real xenobiology.
 */
import type { Anatomy, Biochem, Habitat, SpeciesDesign, Solvent } from '../sim/species';
import { moves } from '../sim/species';

export type Motion = 'idle' | 'walk' | 'swim' | 'fly';
export type Lod = 'full' | 'simple';

type Hsl = [number, number, number];
type Pattern = 'spots' | 'stripes' | 'bands' | 'mottle' | 'rosettes';

export interface CreatureLook {
  key: string;
  seed: number;
  a: Anatomy;
  base: Biochem;
  habitat: Habitat;
  solvent: Solvent;
  sizeK: number;
  skin: Hsl;
  belly: Hsl;
  accent: Hsl;
  membrane: Hsl;
  eye: Hsl;
  pattern: Pattern;
  gloss: number;
  /** Motions this body can show (from its locomotion, GEN-SPECIES rules). */
  motions: Motion[];
}

/** Named anchor points for future carry/work/attack animations (screen space). */
export type AnchorName = 'head' | 'mouth' | 'handL' | 'handR' | 'back' | 'tail' | 'ground';
export type Anchors = Partial<Record<AnchorName, { x: number; y: number }>>;

interface V3 {
  x: number;
  y: number;
  z: number;
}
interface Node3 extends V3 {
  r: number;
}
type PartKind = 'leg' | 'arm' | 'fin' | 'wing' | 'tentacle' | 'tail' | 'antenna' | 'mandible' | 'crest' | 'ear' | 'spike' | 'mouth';
interface Part {
  kind: PartKind;
  /** Joint chain (tubes) or outline (membranes). */
  pts: Node3[];
  /** Optional membrane polygon (fins, wings, ears, fluke, crest). */
  web?: V3[];
  /** Extra end decoration. */
  tip?: 'hand' | 'grasp' | 'claws' | 'stub' | 'pincer' | 'knob' | 'none';
}
interface Pose {
  trunk: Node3[];
  head: Node3[];
  shell: Node3[];
  parts: Part[];
  eyes: { p: V3; n: V3; r: number }[];
  anchors: Partial<Record<AnchorName, V3>>;
}

// ------------------------------------------------------------------ helpers

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rnd(seed: number, k: number): number {
  let h = Math.imul(seed ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const v = (x: number, y: number, z: number): V3 => ({ x, y, z });
const n3 = (x: number, y: number, z: number, r: number): Node3 => ({ x, y, z, r });
const add = (a: V3, b: V3, k = 1): V3 => v(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
const sub = (a: V3, b: V3): V3 => v(a.x - b.x, a.y - b.y, a.z - b.z);
const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return v(a.x / l, a.y / l, a.z / l);
};
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: V3, b: V3, t: number): V3 => v(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
const UP = v(0, 1, 0);
const hsl = (c: Hsl, dl = 0, a = 1) => `hsla(${c[0].toFixed(0)},${Math.max(0, Math.min(100, c[1])).toFixed(0)}%,${Math.max(0, Math.min(100, c[2] + dl)).toFixed(0)}%,${a})`;

function hexToHsl(hex: string): Hsl {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1]!, 16) : 0x88aa66;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l * 100];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return [h, s * 100, l * 100];
}

/** Two-bone IK knee: equal bones of length `bone`, bending towards `bend`. */
function knee(root: V3, foot: V3, bone: number, bend: V3): V3 {
  const d = sub(foot, root);
  const dl = len(d);
  const mid = lerp3(root, foot, 0.5);
  if (dl >= bone * 2) return mid;
  const dn = norm(d);
  const perp = norm(sub(bend, v(dn.x * dot(bend, dn), dn.y * dot(bend, dn), dn.z * dot(bend, dn))));
  return add(mid, perp, Math.sqrt(bone * bone - (dl / 2) ** 2));
}

// ------------------------------------------------------------------ look

/** Solvent hue families (speculative pigment chemistry, DEC-0026). */
const SOLVENT_HUES: Record<Solvent, number[]> = {
  water: [32, 88, 135, 175],
  ammonia: [250, 278, 312, 228],
  methane: [14, 28, 42, 2],
  formamide: [168, 58, 78, 190],
};

/** Derived, cached look of a design; `tempK` is the home climate when known. */
export function creatureLook(d: SpeciesDesign, tempK: number | null = null): CreatureLook {
  const a = d.anatomy;
  const key = JSON.stringify([d.color, d.biochem, d.solvent, d.metabolism, d.diet, d.habitat, a, tempK === null ? null : Math.round(tempK / 20)]);
  const seed = hashStr(key);
  const hues = SOLVENT_HUES[d.solvent];
  let h = hues[Math.floor(rnd(seed, 1) * hues.length)]! + (rnd(seed, 2) - 0.5) * 18;
  let s = 34 + rnd(seed, 3) * 22;
  let l = 38 + rnd(seed, 4) * 12;
  if (d.habitat === 'aquatic') {
    h = lerp(h, 200, 0.12);
    s += 6;
  } else if (d.habitat === 'subterranean') {
    s *= 0.35;
    l += 16;
  }
  if (tempK !== null) {
    if (tempK < 250) l -= 8;
    else if (tempK > 320) {
      l += 7;
      s -= 8;
    }
  }
  if (d.biochem === 'silicon') {
    s *= 0.55;
    h = lerp(h, 215, 0.25);
  } else if (d.biochem === 'boron') {
    s *= 0.42;
    l += 8;
  } else if (d.biochem === 'carbonSilicon') s *= 0.8;
  const skin: Hsl = [h, s, l];
  const acc = hexToHsl(d.color);
  const accent: Hsl = [lerp(acc[0], h, 0.15), Math.min(80, acc[1] * 0.85 + 8), Math.max(28, Math.min(66, acc[2]))];
  const belly: Hsl = [h + 8, s * 0.6, Math.min(84, l + (d.habitat === 'aquatic' ? 24 : 16))];
  const membrane: Hsl = [lerp(accent[0], h, 0.4), accent[1] * 0.9, Math.min(70, accent[2] + 6)];
  const eyeHue = d.solvent === 'water' ? 42 : d.solvent === 'ammonia' ? 300 : d.solvent === 'methane' ? 16 : 120;
  const eye: Hsl = [eyeHue + rnd(seed, 5) * 30, 70, 48];
  const patterns: Pattern[] = d.habitat === 'amphibious' ? ['mottle', 'spots', 'rosettes'] : d.habitat === 'aquatic' ? ['stripes', 'spots', 'bands'] : ['spots', 'stripes', 'bands', 'mottle', 'rosettes'];
  const gloss = a.covering === 'mucus' ? 0.85 : a.covering === 'shell' ? 0.6 : d.biochem === 'silicon' ? 0.55 : d.biochem === 'boron' ? 0.45 : 0.32;
  const m = moves(d);
  const motions: Motion[] = ['idle'];
  if (m.land) motions.push('walk');
  if (m.liquid) motions.push('swim');
  if (m.fly) motions.push('fly');
  return {
    key: String(seed),
    seed,
    a,
    base: d.biochem,
    habitat: d.habitat,
    solvent: d.solvent,
    sizeK: a.size === 'small' ? 0.85 : a.size === 'large' ? 1.22 : 1,
    skin,
    belly,
    accent,
    membrane,
    eye,
    pattern: patterns[Math.floor(rnd(seed, 6) * patterns.length)]!,
    gloss,
    motions,
  };
}

/** Motion shown by default: the habitat's own way of moving. */
export function defaultMotion(look: CreatureLook): Motion {
  if (look.habitat === 'aquatic' && look.motions.includes('swim')) return 'swim';
  if (look.motions.includes('walk')) return 'walk';
  if (look.motions.includes('swim')) return 'swim';
  if (look.motions.includes('fly')) return 'fly';
  return 'idle';
}

// ------------------------------------------------------------------ rig + pose

/**
 * Pose the rig for a motion at phase `ph` (radians; one gait cycle = 2 PI).
 * Universal motion families: leg phase offsets, wing flap, fin/tentacle/tail
 * waves are data (per part phase), not per-combination animations.
 */
function buildPose(L: CreatureLook, motion: Motion, ph: number): Pose {
  const a = L.a;
  const parts: Part[] = [];
  const eyes: Pose['eyes'] = [];
  const anchors: Pose['anchors'] = {};
  const walk = motion === 'walk' ? 1 : 0;
  const swim = motion === 'swim' ? 1 : 0;
  const fly = motion === 'fly' ? 1 : 0;
  const idle = motion === 'idle' ? 1 : 0;
  const breathe = Math.sin(ph * (idle ? 1 : 2)) * 0.012;
  const aquaticBody = L.habitat === 'aquatic' || swim === 1;
  const lift = fly ? 0.35 + Math.sin(ph) * 0.03 : swim ? 0.22 + Math.sin(ph) * 0.02 : 0;
  const bob = walk ? Math.abs(Math.sin(ph)) * 0.015 : 0;
  let trunk: Node3[];
  let head: Node3[] = [];
  let shell: Node3[] = [];
  const fwd = v(1, 0, 0);

  const addLeg = (root: V3, out: V3, f: V3, length: number, phase: number, kneeFwd: number, thick: number) => {
    const stride = 0.16 * length;
    const sw = walk ? Math.sin(ph + phase) : swim ? Math.sin(ph * 1.4 + phase) * 0.8 : 0;
    const up = walk ? Math.max(0, Math.cos(ph + phase)) * 0.06 : 0;
    let foot: V3;
    if (fly) foot = add(add(root, f, -0.22 * length), UP, -0.45 * length);
    else if (swim || lift > 0) foot = add(add(add(root, out, 0.12 * length), f, sw * stride - 0.1 * length), UP, -0.7 * length);
    else foot = v(root.x + out.x * 0.12 * length + f.x * sw * stride, up, root.z + out.z * 0.12 * length + f.z * sw * stride);
    const k = knee(root, foot, length * 0.56, add(add(out, f, kneeFwd), UP, 0.35));
    const toe = add(foot, f, 0.06 * length);
    const thigh = lerp3(root, k, 0.45);
    parts.push({
      kind: 'leg',
      pts: [n3(root.x, root.y, root.z, thick * 1.2), n3(thigh.x, thigh.y, thigh.z, thick * 1.05), n3(k.x, k.y, k.z, thick * 0.7), n3(foot.x, foot.y, foot.z, thick * 0.5), n3(toe.x, toe.y, toe.z, thick * 0.4)],
      tip: a.digger && kneeFwd > 0 ? 'claws' : 'none',
    });
  };
  const addArm = (root: V3, out: V3, f: V3, length: number, phase: number, side: number) => {
    const sw = walk ? -Math.sin(ph + phase) * 0.12 : swim ? Math.sin(ph * 1.4 + phase) * 0.2 : Math.sin(ph * 0.5 + phase) * 0.03;
    const hand = add(add(add(root, out, 0.08 * length), UP, -0.62 * length), f, (0.3 + sw) * length);
    const el = knee(root, hand, length * 0.52, add(add(out, f, -0.8), UP, -0.2));
    const tip = a.manipulator === 'hands' ? 'hand' : a.manipulator === 'grasping' ? 'grasp' : a.digger ? 'claws' : 'stub';
    parts.push({ kind: 'arm', pts: [n3(root.x, root.y, root.z, 0.04), n3(el.x, el.y, el.z, 0.032), n3(hand.x, hand.y, hand.z, 0.026)], tip });
    if (side < 0 && !anchors.handL) anchors.handL = hand;
    if (side > 0 && !anchors.handR) anchors.handR = hand;
  };
  const addFin = (root: V3, out: V3, f: V3, size: number, phase: number) => {
    const flap = Math.sin(ph * (swim ? 2 : 0.7) + phase) * (swim ? 0.5 : 0.15);
    const dir = norm(add(out, UP, flap));
    const tip = add(add(root, dir, 0.24 * size), f, -0.16 * size);
    const back = add(root, f, -0.17 * size);
    const mid = add(add(back, dir, 0.12 * size), f, -0.07 * size);
    parts.push({ kind: 'fin', pts: [n3(root.x, root.y, root.z, 0.012), n3(tip.x, tip.y, tip.z, 0.008)], web: [root, tip, mid, back] });
  };
  const addWing = (root: V3, out: V3, f: V3, span: number, phase: number) => {
    const fold = fly ? 0 : 1;
    const flap = fly ? Math.sin(ph * 1.7 + phase) * 0.95 + 0.15 : 0;
    const dir = norm(add(v(out.x * Math.cos(flap), 0, out.z * Math.cos(flap)), UP, Math.sin(flap)));
    const openE = add(add(root, dir, 0.32 * span), f, 0.04 * span);
    const openT = add(add(openE, dir, 0.42 * span), f, -0.1 * span);
    const foldE = add(add(add(root, f, -0.16 * span), UP, 0.08 * span), out, 0.05 * span);
    const foldT = add(add(foldE, f, -0.36 * span), UP, -0.04 * span);
    const E = lerp3(openE, foldE, fold);
    const T = lerp3(openT, foldT, fold);
    const t1 = lerp3(add(add(root, f, -0.3 * span), dir, 0.18 * span), add(add(add(root, f, -0.3 * span), out, 0.07 * span), UP, -0.13 * span), fold);
    const t2 = lerp3(add(add(root, f, -0.24 * span), dir, 0.5 * span), add(add(add(root, f, -0.46 * span), out, 0.06 * span), UP, -0.08 * span), fold);
    parts.push({ kind: 'wing', pts: [n3(root.x, root.y, root.z, 0.022), n3(E.x, E.y, E.z, 0.016), n3(T.x, T.y, T.z, 0.008)], web: [root, E, T, t2, t1, add(root, f, -0.12 * span)] });
  };
  const addTentacle = (root: V3, dir0: V3, length: number, phase: number, r0: number) => {
    const pts: Node3[] = [n3(root.x, root.y, root.z, r0)];
    const N = 9;
    let p = root;
    let d = norm(dir0);
    const axis = norm(Math.abs(d.y) > 0.9 ? v(1, 0, 0) : v(-d.z, 0, d.x));
    const speed = swim ? 2.2 : walk ? 1.6 : 0.8;
    const amp = swim ? 0.38 : walk ? 0.25 : 0.16;
    for (let i = 1; i <= N; i++) {
      const ang = amp * Math.sin(ph * speed - i * 0.65 + phase) + 0.06 * i * (walk || idle ? 1 : 0);
      // Rotate d around axis by ang (Rodrigues, axis perpendicular to d).
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      const cr = v(axis.y * d.z - axis.z * d.y, axis.z * d.x - axis.x * d.z, axis.x * d.y - axis.y * d.x);
      d = norm(v(d.x * c + cr.x * sn, d.y * c + cr.y * sn, d.z * c + cr.z * sn));
      p = add(p, d, length / N);
      if (lift === 0 && p.y < 0.01) p = v(p.x, 0.01, p.z);
      pts.push(n3(p.x, p.y, p.z, r0 * (1 - (i / N) * 0.8)));
    }
    parts.push({ kind: 'tentacle', pts, tip: 'none' });
  };
  const addTail = (root: V3, f: V3, kind: Anatomy['tail'], r0: number) => {
    if (kind === 'none') return;
    const N = kind === 'short' ? 3 : kind === 'long' ? 8 : 5;
    const length = kind === 'short' ? 0.22 : kind === 'long' ? 0.75 : 0.4;
    const pts: Node3[] = [n3(root.x, root.y, root.z, r0)];
    const vertical = kind === 'fluke' || aquaticBody;
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const w = Math.sin(ph * (swim ? 2 : 1) - i * 0.7) * (swim ? 0.09 : walk ? 0.04 : 0.02) * t;
      const droop = vertical ? 0 : -0.12 * t * t * (kind === 'long' ? 1 : 0.5);
      const p = add(root, f, -length * t);
      pts.push(n3(p.x, p.y + droop + (vertical ? w : 0), p.z + (vertical ? 0 : w), r0 * (1 - t * 0.8)));
    }
    const end = pts[pts.length - 1]!;
    const web = kind === 'fluke' ? [add(end, f, 0.04), add(add(end, UP, 0.13), f, -0.1), add(end, f, -0.05), add(add(end, UP, -0.13), f, -0.1)] : undefined;
    parts.push(web ? { kind: 'tail', pts, web } : { kind: 'tail', pts });
    anchors.tail = end;
  };
  const headParts = (hc: V3, hr: number, f: V3) => {
    // Eyes on the head sphere.
    const ne = a.eyes;
    const eyeR = hr * (ne >= 4 ? 0.2 : ne === 1 ? 0.34 : 0.27);
    const dirs: V3[] = [];
    if (ne === 1) dirs.push(norm(add(f, UP, 0.35)));
    else if (ne >= 2) {
      const rows = ne >= 4 ? [0.45, 0.05] : [0.35];
      for (const ry of rows) for (const s of [-1, 1]) dirs.push(norm(add(add(f, v(0, 0, s), 0.75), UP, ry)));
    }
    for (const dn of dirs) eyes.push({ p: add(hc, dn, hr * 0.92), n: dn, r: eyeR });
    anchors.head = add(hc, UP, hr);
    anchors.mouth = add(add(hc, f, hr * 1.05), UP, -hr * 0.35);
    if (a.manipulator !== 'mandibles') {
      const m0 = add(add(hc, f, hr * 0.15), v(0, -hr * 0.45, hr * 0.62), 1);
      const m1 = add(add(hc, f, hr * (a.head === 'elongated' ? 1.7 : 1.15)), UP, -hr * (a.head === 'elongated' ? 0.55 : 0.4));
      parts.push({ kind: 'mouth', pts: [n3(m0.x, m0.y, m0.z, 0.004), n3(m1.x, m1.y, m1.z, 0.004)] });
    }
    if (a.manipulator === 'mandibles') {
      for (const s of [-1, 1]) {
        const m0 = add(add(hc, f, hr * 0.8), v(0, -hr * 0.35, s * hr * 0.35), 1);
        const open = Math.sin(ph * 2) * 0.03 * (walk + idle);
        const m1 = add(add(m0, f, hr * 0.55), v(0, -hr * 0.15, s * (hr * 0.25 + open)), 1);
        const m2 = add(m1, v(0, 0, -s * hr * 0.3), 1);
        parts.push({ kind: 'mandible', pts: [n3(m0.x, m0.y, m0.z, hr * 0.13), n3(m1.x, m1.y, m1.z, hr * 0.09), n3(m2.x, m2.y, m2.z, hr * 0.04)] });
      }
    }
    if (a.senses === 'chemoreception') {
      for (const s of [-1, 1]) {
        const r0 = add(add(hc, UP, hr * 0.8), v(0, 0, s * hr * 0.3), 1);
        const sway = Math.sin(ph * 1.3 + s) * 0.04;
        const r1 = add(add(r0, UP, hr * 1.1), f, hr * (0.6 + sway * 4));
        const r2 = add(add(r1, f, hr * 0.9), v(0, -hr * 0.1, s * hr * 0.3), 1);
        parts.push({ kind: 'antenna', pts: [n3(r0.x, r0.y, r0.z, 0.009), n3(r1.x, r1.y, r1.z, 0.007), n3(r2.x, r2.y, r2.z, 0.005)], tip: 'knob' });
      }
    } else if (a.senses === 'echolocation') {
      for (const s of [-1, 1]) {
        const e0 = add(add(hc, UP, hr * 0.55), v(0, 0, s * hr * 0.55), 1);
        const e1 = add(add(e0, UP, hr * 0.95), f, -hr * 0.35);
        const e2 = add(add(e0, f, -hr * 0.8), v(0, hr * 0.2, s * hr * 0.25), 1);
        parts.push({ kind: 'ear', pts: [n3(e0.x, e0.y, e0.z, 0.01)], web: [e0, e1, e2] });
      }
    }
    if (a.head === 'crested') {
      const crest: V3[] = [];
      const c0 = add(add(hc, UP, hr * 0.85), f, hr * 0.2);
      crest.push(c0);
      for (let i = 0; i < 5; i++) crest.push(add(add(c0, f, -hr * (0.25 + i * 0.32)), UP, hr * (0.55 + (i % 2) * 0.25 - i * 0.05)));
      crest.push(add(add(c0, f, -hr * 1.6), UP, -hr * 0.1));
      parts.push({ kind: 'crest', pts: [n3(c0.x, c0.y, c0.z, 0.01)], web: crest });
    }
  };

  if (a.plan === 'radial') {
    const h0 = a.legs > 0 ? 0.3 : aquaticBody ? 0.32 : 0.14;
    const y0 = h0 + lift + breathe;
    const R = 0.27;
    trunk = [n3(0, y0, 0, R), n3(0, y0 + 0.1, 0, R * 0.92), n3(0, y0 + 0.2, 0, R * 0.72), n3(0, y0 + 0.29, 0, R * 0.45)];
    if (a.covering === 'shell') shell = [n3(0, y0 + 0.12, 0, R * 0.98), n3(0, y0 + 0.24, 0, R * 0.7)];
    const ring = (n: number, k: number, off: number) => {
      const t = (k / n) * Math.PI * 2 + off;
      return { out: v(Math.cos(t), 0, Math.sin(t)), f: v(-Math.sin(t), 0, Math.cos(t)) };
    };
    for (let k = 0; k < a.legs; k++) {
      const { out, f } = ring(a.legs, k, 0.3);
      addLeg(add(v(0, y0 - 0.04, 0), out, R * 0.8), out, f, 0.42, (k % 2) * Math.PI + k * 0.4, 0, 0.035);
    }
    for (let k = 0; k < a.arms; k++) {
      const { out } = ring(a.arms, k, 0.9);
      addArm(add(v(0, y0 + 0.14, 0), out, R * 0.82), out, out, 0.34, k * 1.3, k % 2 ? 1 : -1);
    }
    for (let k = 0; k < a.tentacles; k++) {
      const { out } = ring(a.tentacles, k, 0.6);
      addTentacle(add(v(0, y0 - 0.06, 0), out, R * 0.62), add(out, UP, -1.4), 0.42, k * 1.1, 0.03);
    }
    for (let k = 0; k < a.fins; k++) {
      const { out, f } = ring(a.fins, k, 0.15);
      addFin(add(v(0, y0 + 0.02, 0), out, R * 0.95), norm(add(out, UP, -0.7)), f, 1, k * 0.8);
    }
    for (let k = 0; k < a.wings; k++) {
      const { out, f } = ring(a.wings, k, 0.5);
      addWing(add(v(0, y0 + 0.24, 0), out, R * 0.4), out, f, 0.8, k * 0.5);
    }
    const ne = a.eyes;
    for (let k = 0; k < ne; k++) {
      const t = (k / Math.max(1, ne)) * Math.PI * 2 + 0.2;
      const dn = norm(v(Math.cos(t), 0.55, Math.sin(t)));
      eyes.push({ p: add(v(0, y0 + 0.16, 0), dn, R * 0.86), n: dn, r: 0.035 });
    }
    anchors.head = v(0, y0 + 0.36, 0);
    anchors.back = v(0, y0 + 0.33, 0);
    anchors.mouth = v(0, y0 - 0.05, 0);
  } else if (a.plan === 'bilateralUpright' && !swim && !fly) {
    const legH = a.legs >= 2 ? 0.5 : 0.18;
    const y0 = legH + bob + lift;
    const lean = walk ? 0.05 : 0;
    trunk = [n3(0, y0, 0, 0.13), n3(0.01 + lean * 0.3, y0 + 0.12, 0, 0.115), n3(0.02 + lean * 0.6, y0 + 0.25, 0, 0.13 + breathe), n3(0.03 + lean, y0 + 0.38, 0, 0.15 + breathe), n3(0.035 + lean, y0 + 0.47, 0, 0.13)];
    if (a.legs === 0) trunk.unshift(n3(0, y0 - 0.12, 0, 0.15), n3(0, y0 - 0.2, 0, 0.16));
    if (a.covering === 'shell') shell = [n3(-0.05, y0 + 0.22, 0, 0.13), n3(-0.05, y0 + 0.36, 0, 0.14)];
    const top = trunk[trunk.length - 1]!;
    if (a.head !== 'none') {
      const hr = a.head === 'elongated' ? 0.085 : 0.1;
      const hc = v(top.x + 0.04, top.y + 0.17, 0);
      head = [n3(top.x + 0.02, top.y + 0.07, 0, 0.055), n3(hc.x, hc.y, 0, hr)];
      if (a.head === 'elongated') head.push(n3(hc.x + 0.08, hc.y - 0.01, 0, hr * 0.75), n3(hc.x + 0.15, hc.y - 0.02, 0, hr * 0.48));
      else head.push(n3(hc.x + 0.07, hc.y - 0.03, 0, hr * 0.55));
      headParts(hc, hr, fwd);
    } else {
      headParts(v(top.x + 0.05, top.y - 0.05, 0), 0.1, fwd);
    }
    for (let k = 0; k < a.legs; k++) addLeg(v(0, y0 - 0.02, k % 2 ? 0.08 : -0.08), v(0, 0, k % 2 ? 1 : -1), fwd, legH + 0.02, (k % 2) * Math.PI, 1, 0.055);
    for (let k = 0; k < a.arms; k++) {
      const s = k % 2 ? 1 : -1;
      const row = Math.floor(k / 2);
      addArm(v(top.x - 0.01, top.y - 0.03 - row * 0.14, s * 0.16), v(0, 0, s), fwd, 0.42 - row * 0.06, (k % 2) * Math.PI + row, s);
    }
    for (let k = 0; k < a.tentacles; k++) {
      const s = k % 2 ? 1 : -1;
      addTentacle(v(top.x, top.y - 0.08, s * 0.14), v(0.2, -1, s * 0.4), 0.45, k * 1.7, 0.028);
    }
    for (let k = 0; k < a.fins; k++) {
      const s = k % 2 ? 1 : -1;
      addFin(v(-0.08, y0 + 0.3, s * 0.08), v(-0.3, 0, s), v(0, 1, 0), 1, k);
    }
    for (let k = 0; k < a.wings; k++) {
      const s = k % 2 ? 1 : -1;
      addWing(v(-0.08, top.y - 0.04 - Math.floor(k / 2) * 0.12, s * 0.07), v(0, 0, s), fwd, 0.95, Math.floor(k / 2) * 0.6);
    }
    addTail(v(-0.08, y0 + 0.02, 0), fwd, a.tail, 0.06);
    anchors.back = v(-0.12, y0 + 0.36, 0);
  } else {
    // Horizontal trunk: bilateral horizontal and segmented plans, and upright bodies while swimming/flying.
    const seg = a.plan === 'segmented';
    const upright = a.plan === 'bilateralUpright';
    const legs = a.legs;
    const bodyR = seg ? 0.1 : upright ? 0.13 : 0.16;
    const legH = legs === 0 ? bodyR * 0.95 : seg ? 0.2 : legs === 2 && !upright ? 0.44 : upright ? 0.4 : legs >= 6 ? 0.32 : 0.4;
    const y0 = (aquaticBody && legs === 0 ? Math.max(legH, 0.26) : legH) + bob + lift;
    const N = seg ? 7 + Math.floor(legs / 4) : 9;
    const x0 = seg ? -0.62 : -0.4;
    const x1 = seg ? 0.5 : 0.4;
    const wave = swim ? 0.05 : walk && seg ? 0.025 : 0;
    trunk = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const x = lerp(x0, x1, t);
      const prof = seg ? 0.78 + 0.22 * Math.sin(Math.PI * Math.min(1, t * 1.25)) : 0.6 + 0.4 * Math.sin(Math.PI * (0.1 + 0.8 * t)) + 0.08 * Math.sin(Math.PI * 2 * t);
      const zs = Math.sin(ph * (swim ? 2 : 1.2) - t * 4) * wave * (1 - t * 0.6);
      const arch = seg ? 0 : 0.03 * Math.sin(Math.PI * t);
      trunk.push(n3(x, y0 + arch + (aquaticBody && a.tail === 'fluke' ? zs : 0), aquaticBody && a.tail === 'fluke' ? 0 : zs, bodyR * prof * (1 + breathe * 2)));
    }
    if (a.covering === 'shell') for (let i = 1; i < N - 1; i++) shell.push(n3(trunk[i]!.x, trunk[i]!.y + trunk[i]!.r * 0.3, trunk[i]!.z, trunk[i]!.r * 0.92));
    const front = trunk[N - 1]!;
    const rear = trunk[0]!;
    if (a.head !== 'none') {
      const hr = seg ? 0.085 : a.head === 'elongated' ? 0.1 : 0.115;
      const hc = v(front.x + (seg ? 0.09 : 0.17), front.y + (seg ? 0.02 : 0.1), front.z);
      head = [n3(front.x + 0.07, front.y + 0.05, front.z, bodyR * 0.6), n3(hc.x, hc.y, hc.z, hr)];
      if (a.head === 'elongated') head.push(n3(hc.x + 0.1, hc.y - 0.015, hc.z, hr * 0.72), n3(hc.x + 0.19, hc.y - 0.03, hc.z, hr * 0.45));
      else head.push(n3(hc.x + hr * 0.75, hc.y - hr * 0.25, hc.z, hr * 0.62));
      headParts(hc, hr, fwd);
    } else {
      headParts(v(front.x, front.y + 0.01, front.z), front.r, fwd);
    }
    // Legs in pairs along the trunk.
    const pairs = legs / 2;
    for (let p = 0; p < pairs; p++) {
      const t = pairs === 1 ? (upright ? 0.4 : 0.35) : seg ? 0.12 + (0.78 * p) / (pairs - 1) : 0.2 + (0.62 * p) / (pairs - 1);
      const i = Math.min(N - 1, Math.round(t * (N - 1)));
      const node = trunk[i]!;
      for (const s of [-1, 1]) {
        const root = v(node.x, node.y - node.r * 0.35, node.z + s * node.r * 0.72);
        const gait = (s > 0 ? Math.PI : 0) + p * (seg ? 0.9 : Math.PI / 2) + (pairs > 2 && p % 2 ? Math.PI : 0);
        addLeg(root, v(0, 0, s), fwd, y0 - node.r * 0.35 + 0.02, gait, t > 0.5 ? -0.6 : 0.6, seg ? 0.026 : legs === 2 ? 0.06 : 0.05);
      }
    }
    for (let k = 0; k < a.arms; k++) {
      const s = k % 2 ? 1 : -1;
      const node = trunk[N - 1 - Math.floor(k / 2)]!;
      addArm(v(node.x + 0.02, node.y - node.r * 0.2, node.z + s * node.r * 0.7), v(0, 0, s), fwd, 0.3, (k % 2) * Math.PI, s);
    }
    for (let k = 0; k < a.fins; k++) {
      const s = k % 2 ? 1 : -1;
      const row = Math.floor(k / 2);
      const node = trunk[Math.max(0, N - 3 - row * 3)]!;
      addFin(v(node.x, node.y - node.r * 0.1, node.z + s * node.r * 0.85), v(0, -0.35, s), fwd, (row === 0 ? 1.2 : 0.9) * (aquaticBody ? 1.5 : 1), row * 0.9 + (s > 0 ? 0.3 : 0));
    }
    if (a.fins > 0 && aquaticBody) {
      const mid = trunk[Math.floor(N / 2)]!;
      const b0 = v(mid.x + 0.08, mid.y + mid.r * 0.85, mid.z);
      const b1 = v(mid.x - 0.14, mid.y + mid.r * 0.8, mid.z);
      const sway = Math.sin(ph * 2) * 0.02 * swim;
      const top = v(mid.x - 0.1, mid.y + mid.r + 0.16, mid.z + sway);
      parts.push({ kind: 'fin', pts: [n3(b0.x, b0.y, b0.z, 0.008), n3(top.x, top.y, top.z, 0.006)], web: [b0, top, v(top.x - 0.05, top.y - 0.04, top.z), b1] });
    }
    for (let k = 0; k < a.wings; k++) {
      const s = k % 2 ? 1 : -1;
      const row = Math.floor(k / 2);
      const node = trunk[Math.max(0, N - 3 - row * 2)]!;
      addWing(v(node.x, node.y + node.r * 0.65, node.z + s * node.r * 0.4), v(0, 0, s), fwd, 1.05 - row * 0.2, row * 0.7);
    }
    for (let k = 0; k < a.tentacles; k++) {
      const s = k % 2 ? 1 : -1;
      const row = Math.floor(k / 2);
      const base = head.length ? head[1]! : front;
      addTentacle(v(base.x + 0.02 - row * 0.04, base.y - base.r * 0.6, base.z + s * base.r * (0.3 + row * 0.15)), v(0.5, -1, s * 0.35), 0.36, k * 1.3, 0.024);
    }
    addTail(v(rear.x - rear.r * 0.4, rear.y, rear.z), fwd, a.tail, rear.r * 0.75);
    anchors.back = v(0, y0 + bodyR, 0);
    // Spines along the back: silicon crystals, boron fibre tufts.
    if (L.base === 'silicon' || L.base === 'carbonSilicon' || L.base === 'boron') {
      const every = L.base === 'carbonSilicon' ? 3 : 2;
      for (let i = 1; i < N - 1; i += every) {
        const node = trunk[i]!;
        const base = v(node.x, node.y + node.r * 0.9, node.z);
        const hgt = node.r * (L.base === 'boron' ? 0.55 : 0.75) * (0.7 + rnd(L.seed, 40 + i) * 0.6);
        const tip = add(add(base, UP, hgt), fwd, -hgt * 0.35);
        parts.push({ kind: 'spike', pts: [n3(base.x, base.y, base.z, node.r * 0.12), n3(tip.x, tip.y, tip.z, node.r * 0.02)] });
      }
    }
  }
  anchors.ground = v(0, 0, 0);
  // Scale by body size around the ground point.
  const k = L.sizeK;
  const sc = (p: Node3) => {
    p.x *= k;
    p.y *= k;
    p.z *= k;
    p.r *= k;
  };
  const scv = (p: V3) => {
    p.x *= k;
    p.y *= k;
    p.z *= k;
  };
  for (const p of trunk) sc(p);
  for (const p of head) sc(p);
  for (const p of shell) sc(p);
  for (const part of parts) {
    for (const p of part.pts) sc(p);
    for (const p of part.web ?? []) scv(p);
  }
  for (const e of eyes) {
    scv(e.p);
    e.r *= k;
  }
  for (const key of Object.keys(anchors) as AnchorName[]) scv(anchors[key]!);
  return { trunk, head, shell, parts, eyes, anchors };
}

// ------------------------------------------------------------------ projection + drawing

const PITCH = 0.3;

interface View {
  cx: number;
  cy: number;
  s: number;
  cy0: number;
  sy0: number;
  cp: number;
  sp: number;
}
function proj(V: View, p: V3): { x: number; y: number; d: number } {
  const xr = p.x * V.cy0 + p.z * V.sy0;
  const zr = -p.x * V.sy0 + p.z * V.cy0;
  return { x: V.cx + xr * V.s, y: V.cy - (p.y * V.cp - zr * V.sp) * V.s, d: zr * V.cp + p.y * V.sp };
}
function viewDir(V: View): V3 {
  // Model-space direction towards the viewer.
  return norm(v(-V.sy0 * V.cp, V.sp, V.cy0 * V.cp));
}

/** Union of discs (one path), for outlines and fills of soft volumes. */
function discPath(ctx: CanvasRenderingContext2D, ds: { x: number; y: number; r: number }[], grow = 0) {
  ctx.beginPath();
  for (const d of ds) {
    ctx.moveTo(d.x + d.r + grow, d.y);
    ctx.arc(d.x, d.y, d.r + grow, 0, Math.PI * 2);
  }
}

/** Densify a node chain so the union of discs reads as a smooth tube. */
function densify(nodes: Node3[], per = 4): Node3[] {
  if (nodes.length < 2) return nodes.slice();
  const out: Node3[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i]!;
    const b = nodes[i + 1]!;
    const steps = Math.max(1, Math.ceil((len(sub(b, a)) / Math.max(0.01, Math.min(a.r, b.r))) * 1.6), per);
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push(n3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t), lerp(a.r, b.r, t)));
    }
  }
  out.push({ ...nodes[nodes.length - 1]! });
  return out;
}

interface Drawable {
  d: number;
  draw: () => void;
}

export interface DrawOptions {
  /** Ground point on screen (feet line) and scale (px per model unit). */
  x: number;
  y: number;
  scale: number;
  /** Yaw in radians (0 = side view facing right). */
  yaw: number;
  motion: Motion;
  /** Animation phase in radians. */
  phase: number;
  lod?: Lod;
  /** Ground shadow (off for sprites drawn on a planet rim). */
  shadow?: boolean;
}

/** Model extents used to fit the creature into a box independent of yaw and phase. */
export function creatureExtent(L: CreatureLook): { reach: number; top: number; bottom: number } {
  const p = buildPose(L, 'idle', 0);
  let reach = 0;
  let top = 0;
  let bottom = 0;
  const visit = (q: V3, r = 0) => {
    reach = Math.max(reach, Math.hypot(q.x, q.z) + r);
    top = Math.max(top, q.y + r);
    bottom = Math.min(bottom, q.y - r);
  };
  for (const q of [...p.trunk, ...p.head, ...p.shell]) visit(q, q.r);
  for (const part of p.parts) {
    for (const q of part.pts) visit(q, q.r);
    for (const q of part.web ?? []) visit(q);
  }
  return { reach, top: top + (L.motions.includes('fly') ? 0.35 * L.sizeK : 0), bottom };
}

/** Scale that fits the creature in a w x h box (ground at the box bottom margin). */
export function fitScale(L: CreatureLook, w: number, h: number): number {
  const e = creatureExtent(L);
  const sh = (e.top - e.bottom) * Math.cos(PITCH) + 2 * e.reach * Math.sin(PITCH);
  return Math.min(w / (2 * e.reach * 1.05), h / (sh * 1.08));
}

/**
 * Draw a creature. Returns its anchors in screen space (head, mouth, hands,
 * back, tail, ground) for future carry/work/attack attachments.
 */
export function drawCreature(ctx: CanvasRenderingContext2D, L: CreatureLook, o: DrawOptions): Anchors {
  const pose = buildPose(L, o.motion, o.phase);
  const V: View = { cx: o.x, cy: o.y, s: o.scale, cy0: Math.cos(o.yaw), sy0: Math.sin(o.yaw), cp: Math.cos(PITCH), sp: Math.sin(PITCH) };
  const full = (o.lod ?? 'full') === 'full';
  const vd = viewDir(V);
  const ow = Math.max(0.8, o.scale * 0.006);
  const outline = hsl(L.skin, -30, 0.95);

  if (o.shadow !== false) {
    const g = proj(V, v(0, 0, 0));
    const e = creatureExtent(L);
    const airborne = o.motion === 'fly' ? 0.45 : o.motion === 'swim' ? 0.7 : 1;
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${0.28 * airborne})`;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, e.reach * o.scale * 0.75 * airborne, e.reach * o.scale * Math.sin(PITCH) * 0.55 * airborne, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const items: Drawable[] = [];
  const blob = (nodes: Node3[], mat: 'skin' | 'shell', depthBias = 0) => {
    if (!nodes.length) return;
    const dense = densify(nodes);
    const ds = dense.map((q) => {
      const p = proj(V, q);
      return { x: p.x, y: p.y, r: q.r * o.scale, d: p.d, q };
    });
    const d = ds.reduce((m, x) => m + x.d, 0) / ds.length + depthBias;
    items.push({ d, draw: () => drawVolume(ctx, L, ds, mat, full, ow, outline, vd, V) });
  };
  blob(pose.trunk, 'skin');
  if (pose.head.length) blob(pose.head, 'skin', 0.02);
  if (pose.shell.length) blob(pose.shell, 'shell', 0.01);
  for (const part of pose.parts) {
    const ps = part.pts.map((q) => ({ ...proj(V, q), r: q.r * o.scale }));
    const d = ps.reduce((m, x) => m + x.d, 0) / ps.length;
    items.push({ d: part.kind === 'spike' ? d - 0.005 : d, draw: () => drawPart(ctx, L, part, ps, V, full, ow, outline) });
  }
  for (const e of pose.eyes) {
    const facing = dot(e.n, vd);
    if (facing < 0.08) continue;
    const p = proj(V, e.p);
    items.push({ d: p.d + 0.03, draw: () => drawEye(ctx, L, p.x, p.y, e.r * o.scale, facing, full) });
  }
  items.sort((a, b) => a.d - b.d);
  for (const it of items) it.draw();

  const anchors: Anchors = {};
  for (const k of Object.keys(pose.anchors) as AnchorName[]) {
    const p = proj(V, pose.anchors[k]!);
    anchors[k] = { x: p.x, y: p.y };
  }
  return anchors;
}

function drawVolume(
  ctx: CanvasRenderingContext2D,
  L: CreatureLook,
  ds: { x: number; y: number; r: number; d: number; q: Node3 }[],
  mat: 'skin' | 'shell',
  full: boolean,
  ow: number,
  outline: string,
  vd: V3,
  V: View,
) {
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const c of ds) {
    minY = Math.min(minY, c.y - c.r);
    maxY = Math.max(maxY, c.y + c.r);
    minX = Math.min(minX, c.x - c.r);
    maxX = Math.max(maxX, c.x + c.r);
  }
  const tone = mat === 'shell' ? L.accent : L.skin;
  ctx.save();
  ctx.fillStyle = outline;
  discPath(ctx, ds, ow);
  ctx.fill();
  const g = ctx.createLinearGradient(0, minY, 0, maxY);
  g.addColorStop(0, hsl(tone, 14));
  g.addColorStop(0.45, hsl(tone, 0));
  g.addColorStop(0.8, hsl(mat === 'shell' ? tone : L.belly, mat === 'shell' ? -12 : -6));
  g.addColorStop(1, hsl(tone, -20));
  ctx.fillStyle = g;
  discPath(ctx, ds);
  ctx.fill();
  if (!full) {
    ctx.restore();
    return;
  }
  ctx.clip();
  const scale = V.s;
  // Surface detail anchored on the 3D tube (it turns with the body).
  // Ring around the local axis (angle 0 = top, PI/2 = towards +z); vertical stacks use a horizontal ring.
  const vertical = ds.length > 1 && Math.abs(ds[ds.length - 1]!.q.y - ds[0]!.q.y) > Math.abs(ds[ds.length - 1]!.q.x - ds[0]!.q.x);
  const around = (c: (typeof ds)[number], th: number, k = 1): { x: number; y: number; facing: number } => {
    const nrm = vertical ? v(Math.cos(th), 0, Math.sin(th)) : v(0, Math.cos(th), Math.sin(th));
    const p = proj(V, add(c.q, nrm, c.q.r * k));
    return { x: p.x, y: p.y, facing: dot(nrm, vd) };
  };
  const step = Math.max(1, Math.floor(ds.length / 14));
  if (mat === 'shell') {
    ctx.strokeStyle = hsl(L.accent, -22, 0.7);
    ctx.lineWidth = Math.max(1, scale * 0.006);
    for (let i = step; i < ds.length - 1; i += step * 2) {
      ctx.beginPath();
      for (let th = -1.5; th <= 1.5; th += 0.25) {
        const p = around(ds[i]!, th);
        if (th === -1.5) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  } else {
    const cov = L.a.covering;
    const plates = L.base === 'silicon' || cov === 'plates' || L.base === 'carbonSilicon';
    // Pigment pattern (species accent colour).
    ctx.fillStyle = hsl(L.accent, -6, 0.55);
    ctx.strokeStyle = hsl(L.accent, -10, 0.5);
    if (L.pattern === 'stripes' || L.pattern === 'bands') {
      ctx.lineWidth = Math.max(1, scale * (L.pattern === 'bands' ? 0.026 : 0.011));
      for (let i = step; i < ds.length - 1; i += step * (L.pattern === 'bands' ? 3 : 2)) {
        ctx.beginPath();
        let started = false;
        for (let th = -0.6; th <= 1.7; th += 0.16) {
          const p = around(ds[i]!, th);
          if (p.facing < -0.1) {
            started = false;
            continue;
          }
          if (!started) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
          started = true;
        }
        ctx.stroke();
      }
    } else {
      const count = L.pattern === 'mottle' ? 46 : 26;
      for (let k = 0; k < count; k++) {
        const i = Math.floor(rnd(L.seed, 100 + k) * ds.length);
        const th = rnd(L.seed, 200 + k) * Math.PI * 1.3 - 0.15;
        const p = around(ds[i]!, th);
        if (p.facing < 0.05) continue;
        const rr = ds[i]!.r * (L.pattern === 'mottle' ? 0.32 : 0.2) * (0.6 + rnd(L.seed, 300 + k) * 0.7) * Math.sqrt(p.facing);
        ctx.beginPath();
        if (L.pattern === 'rosettes') {
          ctx.lineWidth = Math.max(1, rr * 0.35);
          ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.ellipse(p.x, p.y, rr, rr * (0.55 + 0.4 * p.facing), 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (plates) {
      // Mineral plates: faceted polygons with bright edges (dorsal only for the hybrid).
      const [th0, th1] = L.base === 'carbonSilicon' && cov !== 'plates' ? [-0.5, 0.9] : [-0.3, Math.PI];
      for (let i = 0; i < ds.length; i += Math.max(1, step)) {
        for (let th = th0 + ((i / step) % 2) * 0.35; th <= th1; th += 0.7) {
          const c = around(ds[i]!, th);
          if (c.facing < 0.1) continue;
          const pr = ds[i]!.r * 0.42 * Math.sqrt(c.facing);
          const shade = (rnd(L.seed, i * 31 + Math.round(th * 10)) - 0.5) * 16;
          ctx.beginPath();
          for (let s = 0; s < 6; s++) {
            const an = (s / 6) * Math.PI * 2 + 0.3;
            const px = c.x + Math.cos(an) * pr;
            const py = c.y + Math.sin(an) * pr * 0.8;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = hsl([L.skin[0] + 10, L.skin[1] * 0.7, L.skin[2]], shade - 4, 0.55);
          ctx.fill();
          ctx.strokeStyle = hsl(L.skin, 26, 0.6);
          ctx.lineWidth = Math.max(0.6, scale * 0.003);
          ctx.stroke();
        }
      }
    }
    if (L.base === 'boron') {
      // Fibre bundles along the body and ceramic rings.
      ctx.lineWidth = Math.max(0.5, scale * 0.0022);
      for (let f = 0; f < 9; f++) {
        const th = 0.1 + f * 0.32;
        ctx.strokeStyle = hsl(L.skin, f % 2 ? 18 : -14, 0.45);
        ctx.beginPath();
        let started = false;
        for (const c of ds) {
          const p = around(c, th);
          if (p.facing < 0) {
            started = false;
            continue;
          }
          if (!started) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
          started = true;
        }
        ctx.stroke();
      }
      ctx.strokeStyle = hsl(L.skin, 30, 0.5);
      ctx.lineWidth = Math.max(1, scale * 0.006);
      for (let i = step * 2; i < ds.length - 1; i += step * 4) {
        ctx.beginPath();
        let started = false;
        for (let th = 0; th <= Math.PI; th += 0.2) {
          const p = around(ds[i]!, th);
          if (p.facing < 0) {
            started = false;
            continue;
          }
          if (!started) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
          started = true;
        }
        ctx.stroke();
      }
    }
    if (cov === 'scales') {
      ctx.strokeStyle = hsl(L.skin, -16, 0.35);
      ctx.lineWidth = Math.max(0.5, scale * 0.0025);
      for (let i = 0; i < ds.length; i += Math.max(1, Math.floor(step / 2))) {
        for (let th = 0; th < Math.PI; th += 0.38) {
          const p = around(ds[i]!, th + (i % 2) * 0.19);
          if (p.facing < 0.15) continue;
          const rr = ds[i]!.r * 0.16;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rr, 0.2, Math.PI - 0.2);
          ctx.stroke();
        }
      }
    }
  }
  // Volume light: rim shadow at the bottom, soft highlights at the top.
  const ao = ctx.createLinearGradient(0, minY, 0, maxY);
  ao.addColorStop(0, 'rgba(0,0,0,0)');
  ao.addColorStop(0.7, 'rgba(0,0,0,0)');
  ao.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = ao;
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
  const hi = L.gloss;
  for (let i = 0; i < ds.length; i += Math.max(1, step * 2)) {
    const c = ds[i]!;
    const hx = c.x - c.r * 0.3;
    const hy = c.y - c.r * 0.5;
    const rg = ctx.createRadialGradient(hx, hy, 0, hx, hy, c.r * (L.base === 'silicon' ? 0.45 : 0.75));
    rg.addColorStop(0, `rgba(255,255,255,${(0.18 + hi * 0.3).toFixed(2)})`);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(hx - c.r, hy - c.r, c.r * 2, c.r * 2);
  }
  ctx.restore();
}

/** Tapered tube as a union of discs along the chain (smooth joints, one clean outline). */
function tube(ctx: CanvasRenderingContext2D, ps: { x: number; y: number; r: number }[], color: string, grow: number) {
  const ds: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < ps.length - 1; i++) {
    const a = ps[i]!;
    const b = ps[i + 1]!;
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(0.6, Math.min(a.r, b.r) * 0.7)));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      ds.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), r: Math.max(0.5, lerp(a.r, b.r, t)) });
    }
  }
  const last = ps[ps.length - 1];
  if (last) ds.push({ x: last.x, y: last.y, r: Math.max(0.5, last.r) });
  ctx.fillStyle = color;
  discPath(ctx, ds, grow);
  ctx.fill();
}

function drawPart(ctx: CanvasRenderingContext2D, L: CreatureLook, part: Part, ps: { x: number; y: number; r: number; d: number }[], V: View, full: boolean, ow: number, outline: string) {
  ctx.save();
  const s = V.s;
  if (part.web) {
    const web = part.web.map((q) => proj(V, q));
    ctx.beginPath();
    web.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    const tone = part.kind === 'tail' ? L.skin : L.membrane;
    const alpha = part.kind === 'wing' && L.base === 'carbon' ? 0.78 : 0.9;
    ctx.fillStyle = hsl(tone, part.kind === 'crest' ? 4 : -2, alpha);
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = ow;
    ctx.stroke();
    if (full && (part.kind === 'wing' || part.kind === 'fin' || part.kind === 'tail' || part.kind === 'ear')) {
      ctx.save();
      ctx.clip();
      const root = web[0]!;
      if (L.base === 'silicon' || (L.base === 'carbonSilicon' && part.kind === 'wing')) {
        // Overlapping mineral vanes.
        ctx.strokeStyle = hsl(L.membrane, 24, 0.55);
        ctx.lineWidth = Math.max(0.6, s * 0.003);
        for (let k = 1; k < 7; k++) {
          ctx.beginPath();
          for (let j = 1; j < web.length; j++) {
            const p = web[j]!;
            const t = k / 7;
            const x = root.x + (p.x - root.x) * t;
            const y = root.y + (p.y - root.y) * t;
            if (j === 1) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      // Ribs (carbon) or fibre fan (boron) from the root.
      const ribs = L.base === 'boron' ? 14 : 5;
      ctx.strokeStyle = L.base === 'boron' ? hsl(L.membrane, 18, 0.55) : hsl(L.membrane, -20, 0.6);
      ctx.lineWidth = Math.max(0.5, s * (L.base === 'boron' ? 0.0018 : 0.004));
      const far = web.slice(1);
      for (let k = 0; k < ribs; k++) {
        const t = (k + 0.5) / ribs;
        const idx = t * (far.length - 1);
        const a = far[Math.floor(idx)]!;
        const b = far[Math.min(far.length - 1, Math.floor(idx) + 1)]!;
        const f = idx - Math.floor(idx);
        ctx.beginPath();
        ctx.moveTo(root.x, root.y);
        ctx.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
        ctx.stroke();
      }
      // Membrane sheen.
      const g = ctx.createLinearGradient(root.x, root.y, far[0]!.x, far[0]!.y);
      g.addColorStop(0, 'rgba(255,255,255,0.18)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
    if (part.kind !== 'tail') {
      ctx.restore();
      if (part.kind !== 'ear' && part.kind !== 'crest') {
        ctx.save();
        tube(ctx, ps, outline, ow);
        tube(ctx, ps, hsl(L.membrane, -14), 0);
        ctx.restore();
      }
      return;
    }
  }
  if (part.kind === 'mouth') {
    ctx.strokeStyle = hsl(L.skin, -34, 0.8);
    ctx.lineWidth = Math.max(0.7, s * 0.005);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ps[0]!.x, ps[0]!.y);
    ctx.quadraticCurveTo((ps[0]!.x + ps[1]!.x) / 2, (ps[0]!.y + ps[1]!.y) / 2 + s * 0.012, ps[1]!.x, ps[1]!.y);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const tone = part.kind === 'spike' ? (L.base === 'boron' ? L.belly : L.accent) : part.kind === 'mandible' ? L.accent : L.skin;
  tube(ctx, ps, outline, ow);
  tube(ctx, ps, hsl(tone, part.kind === 'spike' ? 6 : -4), 0);
  if (full && part.kind !== 'spike') {
    // Highlight along the upper edge (volume).
    const hl = ps.map((p) => ({ x: p.x - p.r * 0.25, y: p.y - p.r * 0.35, r: p.r * 0.32 }));
    tube(ctx, hl, `rgba(255,255,255,${(0.1 + L.gloss * 0.22).toFixed(2)})`, 0);
    if ((L.base === 'silicon' || L.base === 'carbonSilicon') && (part.kind === 'leg' || part.kind === 'arm')) {
      // Mineral knuckles at joints.
      ctx.fillStyle = hsl(L.skin, 12);
      ctx.strokeStyle = outline;
      ctx.lineWidth = ow * 0.8;
      for (let i = 1; i < ps.length - 1; i++) {
        const p = ps[i]!;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 1.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (part.kind === 'tentacle' && L.base === 'carbon') {
      ctx.fillStyle = hsl(L.belly, 6, 0.75);
      for (let i = 2; i < ps.length; i += 2) {
        const p = ps[i]!;
        ctx.beginPath();
        ctx.arc(p.x + p.r * 0.4, p.y + p.r * 0.45, Math.max(0.6, p.r * 0.32), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const end = ps[ps.length - 1]!;
  const prev = ps[ps.length - 2] ?? end;
  const ang = Math.atan2(end.y - prev.y, end.x - prev.x);
  const tl = Math.max(2, end.r * 2.4);
  ctx.strokeStyle = outline;
  ctx.fillStyle = hsl(L.skin, -10);
  ctx.lineWidth = Math.max(0.8, end.r * 0.7);
  ctx.lineCap = 'round';
  if (part.tip === 'hand') {
    for (const da of [-0.6, 0, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(end.x + Math.cos(ang + da) * tl, end.y + Math.sin(ang + da) * tl);
      ctx.stroke();
    }
  } else if (part.tip === 'grasp' || part.tip === 'claws') {
    ctx.strokeStyle = hsl(L.accent, -25);
    const n = part.tip === 'claws' ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const da = (k - (n - 1) / 2) * 0.55;
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.quadraticCurveTo(end.x + Math.cos(ang + da) * tl, end.y + Math.sin(ang + da) * tl, end.x + Math.cos(ang + da + 0.9) * tl * 1.2, end.y + Math.sin(ang + da + 0.9) * tl * 1.2);
      ctx.stroke();
    }
  } else if (part.tip === 'knob') {
    ctx.fillStyle = hsl(L.accent, 10);
    ctx.beginPath();
    ctx.arc(end.x, end.y, Math.max(1.2, s * 0.012), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawEye(ctx: CanvasRenderingContext2D, L: CreatureLook, x: number, y: number, r: number, facing: number, full: boolean) {
  const rx = r;
  const ry = r * (0.45 + 0.55 * facing);
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,6,0.95)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 1.15, ry * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hsl(L.eye, 0);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (full) {
    ctx.fillStyle = 'rgba(8,6,4,0.95)';
    ctx.beginPath();
    ctx.ellipse(x + rx * 0.1, y, rx * (L.solvent === 'methane' ? 0.5 : 0.22), ry * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x - rx * 0.3, y - ry * 0.35, Math.max(0.6, r * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ sprites (in-game)

/**
 * Bounded cache of small creature sprites for units and population hints at
 * close zoom (F2.1-02/08): key = look, motion, frame, pixel size; LRU-evicted.
 */
export class CreatureSprites {
  private cache = new Map<string, HTMLCanvasElement>();
  hits = 0;
  misses = 0;
  constructor(
    private makeCanvas: (w: number, h: number) => HTMLCanvasElement,
    readonly max = 96,
    readonly frames = 8,
  ) {}

  get size(): number {
    return this.cache.size;
  }

  /** Sprite of `L` about `px` CSS pixels tall (ground at the bottom centre). */
  sprite(L: CreatureLook, motion: Motion, frame: number, px: number, dpr = 1): HTMLCanvasElement {
    const f = ((frame % this.frames) + this.frames) % this.frames;
    const hPx = Math.max(8, Math.round(px / 4) * 4);
    const key = `${L.key}:${motion}:${f}:${hPx}:${dpr}`;
    const hit = this.cache.get(key);
    if (hit) {
      this.hits++;
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    this.misses++;
    const w = Math.ceil(hPx * 1.6 * dpr);
    const h = Math.ceil(hPx * dpr);
    const c = this.makeCanvas(w, h);
    const ctx = c.getContext('2d')!;
    const s = fitScale(L, w * 0.92, h * 0.9);
    drawCreature(ctx, L, { x: w / 2, y: h * 0.95, scale: s, yaw: 0.35, motion, phase: (f / this.frames) * Math.PI * 2, lod: hPx >= 28 ? 'full' : 'simple', shadow: false });
    this.cache.set(key, c);
    while (this.cache.size > this.max) this.cache.delete(this.cache.keys().next().value!);
    return c;
  }
}
