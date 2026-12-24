/**
 * ARAÇ-TASARIM-2: what the simple screen and the advanced editor do to a design (no DOM). Both work on the same sheet, so
 * going from one to the other loses nothing. Every step returns a new sheet and touches only what it is about: a swapped part
 * stays where the old one stood, a changed hull carries its pieces along, and only `resetPlaces` lays the vehicle out anew.
 */
import { FORMS, formsFor, HABIT, MATS, mountOf, placeMax } from '../sim/designCore';
import { mainPiece, mirrored, ORNAMENT, pairKind, PIECE_LIM, PIECE_MAX, pieceTroubles, seat, sits, sizeOf, skinOf, SLOT_GROUP, workOf, type Body, type Mirror } from '../sim/pieces';
import { designDress, PART, styleOf, type VehicleCommand } from '../sim/vehicles';
import type { Blueprint, DesignPiece, GameState, Id, Material, VehicleClass, VehicleForms, VehicleLook, VehicleMats, VehicleParts, VehiclePlaces, VehicleRole, VehicleSlot, VehicleStyle, PoliticalState } from '../sim/types';

export interface Sheet {
  cls: VehicleClass;
  role: VehicleRole;
  parts: VehicleParts;
  mats: VehicleMats;
  /** null: where the people puts its parts. */
  place: VehiclePlaces | null;
  /** null: the forms the people builds by habit. */
  forms: VehicleForms | null;
  pieces: DesignPiece[];
  tpl: string | null;
}
/** A slot's own part, or the number of a piece. */
export type Sel = VehicleSlot | number;
const SHEET = ['cls', 'role', 'parts', 'mats', 'place', 'forms', 'pieces', 'tpl'] as const satisfies readonly (keyof Sheet)[];

export interface Past {
  back: Sheet[];
  ahead: Sheet[];
}
export const HISTORY = 60;
type Desk = Omit<Sheet, 'parts'> & { parts: VehicleParts | null; past: Past };
export const sheetOf = (d: Desk): Sheet => structuredClone(Object.fromEntries(SHEET.map((k) => [k, d[k]]))) as unknown as Sheet;
export const same = (a: Sheet, b: Sheet): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Put a sheet on the desk without a step back (first load, another design). */
export const lay = (d: Desk, s: Sheet): void => void Object.assign(d, structuredClone(s));
/** Put a new sheet on the desk; the old one can be taken back. `from` names the sheet a longer gesture began with. */
export function put(d: Desk, s: Sheet, from: Sheet = sheetOf(d)): void {
  if (same(from, s)) return lay(d, s);
  d.past.back.push(structuredClone(from));
  if (d.past.back.length > HISTORY) d.past.back.shift();
  d.past.ahead = [];
  lay(d, s);
}
export function step(d: Desk, dir: 'back' | 'ahead'): boolean {
  const to = d.past[dir].pop();
  if (!to) return false;
  d.past[dir === 'back' ? 'ahead' : 'back'].push(sheetOf(d));
  lay(d, to);
  return true;
}

/** Start over with a saved design (or any other sheet): its history begins here. */
export function open(d: Desk, s: Sheet): void {
  lay(d, s);
  d.past = { back: [], ahead: [] };
}
export const sheetFrom = (b: Blueprint): Sheet => structuredClone({ cls: b.cls, role: b.role, parts: b.parts, mats: b.mats ?? {}, place: b.place ?? null, forms: b.forms ?? {}, pieces: b.pieces ?? [], tpl: b.tpl ?? null });
/** What a sheet looks like, its people's habits filled in where nothing was chosen. */
export function sheetLook(state: GameState, st: PoliticalState, s: Sheet, seed: number): VehicleLook {
  const dress = designDress(state, st, s.parts);
  const place = s.place ?? dress.place;
  const forms = s.forms ? formsFor(s.parts, s.forms) : dress.forms;
  return { cls: s.cls, style: styleOf(st), parts: s.parts, seed, ...(Object.keys(s.mats).length ? { mats: s.mats } : {}), ...(place ? { place } : {}), ...(forms ? { forms } : {}), ...(s.pieces.length ? { pieces: s.pieces } : {}), ...(dress.art ? { art: dress.art } : {}) };
}
/** The command that saves a sheet; `draft` keeps one that cannot be built. */
export const commandOf = (s: Sheet, name: string, bp: Id | null, draft: boolean): Extract<VehicleCommand, { op: 'design' }> =>
  structuredClone({ type: 'vehicle', op: 'design', ...(bp !== null ? { bp } : {}), name: name.trim() || ' ', cls: s.cls, role: s.role, parts: s.parts, ...(Object.keys(s.mats).length ? { mats: s.mats } : {}), ...(s.place ? { place: s.place } : {}), ...(s.forms ? { forms: s.forms } : {}), ...(s.pieces.length ? { pieces: s.pieces } : {}), ...(s.tpl ? { tpl: s.tpl } : {}), ...(draft ? { draft: true as const } : {}) }) as Extract<VehicleCommand, { op: 'design' }>;

export const bodyOf = (s: Sheet): Body => ({ parts: s.parts, mats: s.mats, place: s.place ?? undefined, forms: s.forms ?? undefined, pieces: s.pieces });
const own = (s: Sheet): Sheet => ({ ...s, tpl: null });
const groupOf = (s: Sheet, sel: Sel): number | undefined => (typeof sel === 'number' ? s.pieces.find((p) => p.n === sel)?.sym : SLOT_GROUP[sel]);
export const pieceAt = (s: Sheet, sel: Sel): DesignPiece | null => (typeof sel === 'number' ? (s.pieces.find((p) => p.n === sel) ?? null) : mainPiece(bodyOf(s), sel));
/** The other half of a pair and how they mirror each other. */
export function partner(s: Sheet, sel: Sel): { sel: Sel; how: Mirror } | null {
  const g = groupOf(s, sel);
  const me = pieceAt(s, sel);
  if (g === undefined || !me) return null;
  const slot = (Object.keys(SLOT_GROUP) as VehicleSlot[]).find((k) => SLOT_GROUP[k] === g);
  const other: Sel | undefined = typeof sel === 'number' && slot ? slot : s.pieces.find((p) => p.sym === g && p.n !== sel)?.n;
  const it = other === undefined ? null : pieceAt(s, other);
  const how = it && pairKind(me, it);
  return how ? { sel: other!, how } : null;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v))) + 0;
const turnIn = (deg: number) => ((((Math.round(deg) + 180) % 360) + 360) % 360) - 180;

/** Write one body back: a slot's part keeps to its own limits, a piece to those of pieces. */
function write(s: Sheet, sel: Sel, p: DesignPiece): Sheet {
  if (typeof sel === 'number') {
    const lim = ORNAMENT.has(p.part) ? PIECE_LIM.deco : PIECE_LIM.work;
    const q: DesignPiece = { ...p, n: sel, x: clamp(p.x, ...PIECE_LIM.x), y: clamp(p.y, ...PIECE_LIM.y), rot: clamp(p.rot, ...PIECE_LIM.rot), scale: clamp(p.scale, lim[0], lim[1]) };
    return { ...s, pieces: s.pieces.map((x) => (x.n === sel ? q : x)) };
  }
  const m = mountOf(s.parts[sel]);
  if (!m) return s;
  const lim = placeMax(sel);
  const place = { x: clamp(p.x - m.x, -lim.x, lim.x), y: clamp(p.y - m.y, -lim.y, lim.y), rot: clamp(p.rot, -lim.rot, lim.rot), scale: clamp(p.scale, ...lim.scale), ...(p.mirror ? { mirror: true as const } : {}) };
  return { ...s, place: { ...s.place, [sel]: place } };
}
/** Change one body; the other half of its pair follows. */
function change(s: Sheet, sel: Sel, f: (p: DesignPiece) => DesignPiece): Sheet {
  const p = pieceAt(s, sel);
  if (!p) return s;
  const pair = partner(s, sel);
  let out = write(own(s), sel, f(p));
  if (pair) {
    const g = groupOf(s, sel)!;
    const mine = pieceAt(out, sel)!;
    out = write(out, pair.sel, withSide(mirrored(mine, pair.how, 0, g), pieceAt(s, pair.sel)!));
    // A slot's part has tighter limits: the pair keeps to what both can do.
    if (typeof pair.sel !== 'number') out = write(out, sel, withSide(mirrored(pieceAt(out, pair.sel)!, pair.how, 0, g), mine));
  }
  return out;
}
/** A mirrored slot part does not tell its side (it is read from where it lies): keep the one the piece had. */
const withSide = (p: DesignPiece, was: DesignPiece): DesignPiece => {
  const sides = ORNAMENT.get(p.part)?.on ?? workOf(p.part)?.on ?? [];
  return sides.includes(p.on) ? p : { ...p, on: was.on };
};

/** Drag: near a side it takes, the piece settles on it; further off it stays under the finger and is marked. */
export function moveTo(s: Sheet, sel: Sel, x: number, y: number): Sheet {
  return change(s, sel, (p) => {
    const q = { ...p, x: Math.round(x), y: Math.round(y) };
    return typeof sel === 'number' ? (seat(s.parts.hull, q, 260) ?? q) : q;
  });
}
export const nudge = (s: Sheet, sel: Sel, dx: number, dy: number): Sheet => change(s, sel, (p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
export const turnTo = (s: Sheet, sel: Sel, deg: number): Sheet => change(s, sel, (p) => hold(s, sel, { ...p, rot: typeof sel === 'number' ? turnIn(deg) : deg }));
export const sizeTo = (s: Sheet, sel: Sel, scale: number): Sheet => change(s, sel, (p) => hold(s, sel, { ...p, scale: Math.max(PIECE_LIM.deco[0], Math.min(PIECE_LIM.deco[1], Math.round(scale))) }));
/** A turned or resized piece that sat on the body still does. */
function hold(s: Sheet, sel: Sel, p: DesignPiece): DesignPiece {
  const was = pieceAt(s, sel);
  return typeof sel === 'number' && was && sits(s.parts.hull, was) && !sits(s.parts.hull, p) ? (seat(s.parts.hull, p, 400) ?? p) : p;
}
export const flip = (s: Sheet, sel: Sel): Sheet =>
  change(s, sel, (p) => {
    const { mirror, ...q } = p;
    return mirror ? q : { ...q, mirror: true };
  });
export const canMove = (s: Sheet, sel: Sel): boolean => !!pieceAt(s, sel);
export const canTurn = (s: Sheet, sel: Sel): boolean => canMove(s, sel) && sel !== 'drive';

const freeNumber = (used: readonly (number | undefined)[]) => {
  let n = 1;
  while (used.includes(n)) n++;
  return n;
};
const WORK_GAP = 60;
/** One more piece: where it was dropped, or the first free seat of its kind. Null: the budget is spent or it cannot be a piece. */
export function add(s: Sheet, part: string, at?: { x: number; y: number }, like?: DesignPiece): { sheet: Sheet; sel: number } | null {
  const sides = ORNAMENT.get(part)?.on ?? workOf(part)?.on;
  const size = sizeOf(part);
  if (!sides || !size || s.pieces.length >= PIECE_MAX) return null;
  const n = freeNumber(s.pieces.map((p) => p.n));
  const base: DesignPiece = { rot: 0, scale: 1000, ...like, n, part, on: sides[0]!, x: 0, y: 0 };
  delete base.sym;
  if (at) {
    const p = { ...base, x: Math.round(at.x), y: Math.round(at.y) };
    return { sheet: { ...own(s), pieces: [...s.pieces, seat(s.parts.hull, p, 400) ?? p] }, sel: n };
  }
  let spare: Sheet | null = null;
  const clean = pieceTroubles(bodyOf(s), String).length;
  for (const on of sides) {
    const list = on === 'nose' ? [[500, 300], [500, 600], [500, 0]] : on === 'tail' ? [[-500, 300], [-500, 600], [-500, 0]] : [0, 150, -150, 300, -300, 420, -420].map((x) => [x, on === 'top' ? 1200 : on === 'belly' ? -300 : 300]);
    for (const [x, y] of like ? [[like.x + WORK_GAP * 2, like.y], [like.x - WORK_GAP * 2, like.y], ...list] : list) {
      const p = seat(s.parts.hull, { ...base, on, x: x!, y: y! });
      if (!p || p.on !== on) continue;
      const sheet = { ...own(s), pieces: [...s.pieces, p] };
      const crowded = s.pieces.some((q) => q.part === part && Math.abs(q.x - p.x) < WORK_GAP && Math.abs(q.y - p.y) < WORK_GAP);
      if (!crowded && pieceTroubles(bodyOf(sheet), String).length <= clean) return { sheet, sel: n };
      spare ??= sheet;
    }
  }
  return spare && { sheet: spare, sel: n };
}
/** Take a piece away; the other half of its pair stays, single. */
export function remove(s: Sheet, sel: Sel): Sheet {
  if (typeof sel !== 'number') return s;
  const g = groupOf(s, sel);
  return { ...own(s), pieces: s.pieces.filter((p) => p.n !== sel).map((p) => (g !== undefined && p.sym === g ? single(p) : p)) };
}
const single = (p: DesignPiece): DesignPiece => {
  const { sym: _sym, ...q } = p;
  return q;
};
export function duplicate(s: Sheet, sel: Sel): { sheet: Sheet; sel: number } | null {
  const p = pieceAt(s, sel);
  return p && (typeof sel === 'number' || workOf(p.part)) ? add(s, p.part, undefined, p) : null;
}
/** Symmetry of the chosen body: none -> a twin on the far side -> a twin front to back -> none. */
export function cycleSymmetry(s: Sheet, sel: Sel): Sheet {
  const p = pieceAt(s, sel);
  if (!p || !sizeOf(p.part)) return s;
  const pair = partner(s, sel);
  const g = groupOf(s, sel);
  const bare: Sheet = pair ? { ...own(s), pieces: s.pieces.filter((x) => x.n !== pair.sel || typeof pair.sel !== 'number').map((x) => (x.sym === g ? single(x) : x)) } : s;
  // The half that was made stays with its maker: taking the twin of a slot's part away means taking the piece.
  const rest: Sheet = pair && typeof pair.sel !== 'number' ? { ...bare, pieces: bare.pieces.filter((x) => x.n !== sel) } : bare;
  const from: Sel = pair && typeof pair.sel !== 'number' ? pair.sel : sel;
  const at = pieceAt(rest, from)!;
  if (rest.pieces.length >= PIECE_MAX) return s;
  for (const how of pair?.how === 'along' ? [] : pair ? (['along'] as const) : (['across', 'along'] as const)) {
    const sym = typeof from === 'number' ? freeNumber(rest.pieces.map((x) => x.sym)) : SLOT_GROUP[from];
    if (sym === undefined) return s;
    const n = freeNumber(rest.pieces.map((x) => x.n));
    const twin = mirrored(at, how, n, sym);
    const sides = ORNAMENT.get(at.part)?.on ?? workOf(at.part)?.on ?? [];
    if (!sides.includes(twin.on)) twin.on = sides.find((on) => sits(s.parts.hull, { ...twin, on })) ?? twin.on;
    const out: Sheet = { ...own(rest), pieces: [...rest.pieces.map((x) => (x.n === from ? { ...x, sym } : x)), twin] };
    // Front to back only where the body takes it there; else the next step is no symmetry.
    if (how === 'along' && (!sits(s.parts.hull, twin) || !sides.includes(twin.on) || pieceTroubles(bodyOf(out), String).length > pieceTroubles(bodyOf(rest), String).length)) continue;
    return out;
  }
  return rest;
}

/** Another part in a slot: its class, form and twin follow, nothing else moves. */
export function swap(s: Sheet, style: VehicleStyle, slot: VehicleSlot, id: string | null): Sheet {
  const was = s.parts[slot];
  if ((was ?? null) === id) return s;
  const pair = SLOT_GROUP[slot] !== undefined ? partner(s, slot) : null;
  const parts = { ...s.parts };
  if (id) parts[slot] = id;
  else delete parts[slot];
  let out: Sheet = { ...own(s), parts, mats: { ...s.mats }, place: s.place && { ...s.place }, forms: s.forms && { ...s.forms } };
  if (!id || !PART.get(id)?.cost[MATS[style].own]) delete out.mats[slot];
  if (out.forms) delete out.forms[slot];
  if (out.place && slot !== 'hull' && (!id || !mountOf(id) || !(HABIT.has(id) && HABIT.has(was ?? '')))) delete out.place[slot];
  const g = SLOT_GROUP[slot];
  if (g !== undefined && s.pieces.some((p) => p.sym === g)) {
    const main = mainPiece(bodyOf(out), slot);
    const twin = s.pieces.find((p) => p.sym === g)!;
    out = main && workOf(main.part) && pair ? { ...out, pieces: s.pieces.map((p) => (p === twin ? withSide(mirrored(main, pair.how, twin.n, g), twin) : p)) } : { ...out, pieces: s.pieces.filter((p) => p !== twin) };
  }
  if (slot === 'hull') out = { ...out, pieces: carry(out.pieces, was, id ?? undefined) };
  return tidy(out);
}
/** Pieces keep their height over the skin when the body under them changes. */
function carry(pieces: DesignPiece[], from: string | undefined, to: string | undefined): DesignPiece[] {
  return pieces.map((p) => {
    if (p.sym !== undefined && p.sym > 100) return p;
    const [a, b] = [skinOf(from, p.x), skinOf(to, p.x)];
    const y = p.on === 'top' ? p.y + b.hi - a.hi : p.on === 'belly' ? p.y + b.lo - a.lo : p.y;
    const q = { ...p, y };
    return sits(to, q) || !sits(from, p) ? q : (seat(to, q, 300) ?? q);
  });
}
/** An empty wish is no wish. */
const tidy = (s: Sheet): Sheet => ({ ...s, place: s.place && Object.keys(s.place).length ? s.place : null });
export function setMat(s: Sheet, style: VehicleStyle, sel: Sel, m: Material): Sheet {
  const plain = m === MATS[style].own;
  if (typeof sel === 'number') return change(s, sel, ({ mat: _m, ...p }) => (plain ? p : { ...p, mat: m }));
  const mats = { ...s.mats };
  if (plain) delete mats[sel];
  else mats[sel] = m;
  const g = SLOT_GROUP[sel];
  return { ...own(s), mats, pieces: s.pieces.map((p) => (g === undefined || p.sym !== g ? p : plain ? (({ mat: _m, ...q }) => q)(p) : { ...p, mat: m })) };
}
/** The next form of a slot's part, from the ones it shows now. */
export function setForm(s: Sheet, slot: VehicleSlot, k: number, now: VehicleForms | undefined): Sheet {
  const n = FORMS[s.parts[slot] ?? '']?.length ?? 0;
  const forms: VehicleForms = { ...(s.forms ?? now) };
  if (k > 0 && k <= n) forms[slot] = k;
  else delete forms[slot];
  return { ...s, forms };
}
/** A ready template's parts and classes under the pieces that are already there. */
export function fromTemplate(s: Sheet, style: VehicleStyle, t: { id: string; parts: VehicleParts; mats?: VehicleMats; pieces?: readonly DesignPiece[] }, slots: readonly VehicleSlot[], cls = s.cls, role = s.role): Sheet {
  let out = s;
  for (const slot of slots) out = swap(out, style, slot, t.parts[slot] ?? null);
  // A template with pieces of its own lays them out; leaving it for another takes them away again.
  const own = t.pieces ? { pieces: structuredClone([...t.pieces]) } : s.role === 'transport' && s.tpl === 'range' ? { pieces: [] } : {};
  return { ...out, ...own, cls, role, parts: { ...t.parts }, mats: { ...t.mats }, tpl: t.id };
}
/** The one command that lays everything out anew: the people's own places and forms, no further pieces. */
export const resetPlaces = (s: Sheet): Sheet => ({ ...s, place: null, forms: null, pieces: [] });
export const handMade = (s: Sheet): boolean => s.pieces.length > 0 || s.place !== null || s.forms !== null;
