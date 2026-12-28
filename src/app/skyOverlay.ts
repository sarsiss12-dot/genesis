/**
 * UZAY-ARAÇ-1.1 C (YERSEC-02/03): what an observatory sees, on the map. The open sky over its tile is a fan: directions are
 * those of the simulation, and the way out is measured in the instrument's own unit (distance over size, each step twice as
 * far), because distances between bodies are drawn shortened. A dot inside the inner ring can be mapped, inside the outer one
 * followed. A plan (or a halted observatory) is dashed and grey-gold, a working one green; the tiles seen now are arcs on the
 * body itself, apart from what is already on its map. The fan is no promise and opens nothing.
 */
import { plannedField, standingFields, type FieldHold, type FieldTarget, type SkyEye, type SkyField } from '../sim/skyField';
import { skyReport } from '../sim/skyReport';
import type { Body, BuildingType, GameState, Id, PoliticalState } from '../sim/types';
import type { Camera } from './camera';
import type { VisualBody } from './scale';

const TAU = Math.PI * 2;
/** Bits at the rim of the fan. */
const RIM = 26;

export interface SkyStats { fans: number; targets: number; now: number }

/** The instrument the player looks through on the map and on the cards (null: the best of each place). */
let eye: SkyEye | null = null;
export const skyEye = (): SkyEye | null => eye;
export const setSkyEye = (e: SkyEye | null): void => void (eye = e);

const cache = new WeakMap<GameState, Map<string, { tick: number; at: number; list: SkyField[] }>>();
/** Oldest a field may be: ten game minutes, or on a fast clock half an hour if it was made less than this long ago (ms). */
const FRESH_MS = 400;
/** Fields of a viewer's observatories on a body, as of a moment ago. */
export function fieldsOf(state: GameState, viewer: Id | null | undefined, bodyId: Id): SkyField[] {
  const st = viewer == null ? undefined : state.states.find((q) => q.id === viewer);
  if (!st?.life || !st.sky) return [];
  const body = state.bodies.find((b) => b.id === bodyId);
  if (!body?.sectors.some((s) => s.owner === viewer && s.buildings.observatory)) return [];
  let m = cache.get(state);
  if (!m) cache.set(state, (m = new Map()));
  const key = `${viewer}:${bodyId}:${eye}`;
  const hit = m.get(key);
  const now = performance.now();
  const age = hit ? state.tick - hit.tick : Infinity;
  if (hit && age >= 0 && (age < 10 || (age < 30 && now - hit.at < FRESH_MS))) return hit.list;
  if (m.size > 8) m.clear();
  const list = standingFields(state, st, bodyId, eye, skyReport(state, st));
  m.set(key, { tick: state.tick, at: now, list });
  return list;
}
/** The sky a plan with an observatory would have (null: it has none). */
export const plannedSky = (state: GameState, st: PoliticalState | undefined, p: { bodyId: Id; sector: number; modules: readonly { type: BuildingType }[] }): SkyField | null =>
  st?.life && p.modules.some((m) => m.type === 'observatory') ? plannedField(state, st, p.bodyId, p.sector, eye ?? 'eye') : null;

const works = (f: SkyField): boolean => f.standing && !f.halt;
/** What a mark of a body says by its colour. */
const tone = (f: SkyField, t: FieldTarget): string => (t.hold ? 'rgba(168,162,150,0.9)' : works(f) ? '#9fd39a' : '#e8d08a');

export interface SkyPlace {
  cam: Camera;
  layout: Map<Id, VisualBody>;
  /** Drawn height of the ground at the middle of a tile (1 = mean radius). */
  ground(b: Body, i: number, r: number): number;
  hidden(x: number, y: number): boolean;
}
/** One fan with its rings and the known bodies in it; `full`: with their names and the rest of the horizon. */
function fan(ctx: CanvasRenderingContext2D, f: SkyField, body: Body, w: SkyPlace, full: boolean, stats: SkyStats): void {
  const vis = w.layout.get(body.id);
  if (!vis) return;
  const c = w.cam.worldToScreen(vis);
  const r = vis.r * w.cam.zoom;
  if (r < 24) return;
  const cr = w.cam.rot;
  // With the tile as it is drawn now: the field itself may be some minutes old.
  const a = ((f.sector + 0.5) / body.sectors.length + vis.rotation) * TAU + cr;
  const d = r * w.ground(body, f.sector, r);
  const x = c.x + Math.cos(a) * d;
  const y = c.y + Math.sin(a) * d;
  const D = full ? Math.max(64, Math.min(128, Math.min(w.cam.width, w.cam.height) * 0.34)) : 24;
  if (x < -D || y < -D || x > w.cam.width + D || y > w.cam.height + D) return;
  const h = f.half * TAU;
  const on = works(f);
  const line = on ? 'rgba(159,211,154,0.85)' : f.standing ? 'rgba(168,162,150,0.75)' : 'rgba(232,208,138,0.85)';
  const slice = (q: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, q, a - h, a + h);
    ctx.closePath();
  };
  ctx.save();
  ctx.lineWidth = full ? 1.4 : 1;
  ctx.setLineDash(on ? [] : [5, 4]);
  // By day or under cloud nothing comes through the air: the fan stays empty.
  const blind = f.sky.light <= 0 && f.eye !== 'radar' && !(f.eye === 'infrared' && f.sky.infra > 0);
  if (!blind && (on || !f.standing)) {
    ctx.fillStyle = on ? 'rgba(130,200,140,0.10)' : 'rgba(232,208,138,0.08)';
    slice((D * f.see) / RIM);
    ctx.fill();
  }
  ctx.strokeStyle = line;
  slice(full ? (D * f.see) / RIM : D);
  ctx.stroke();
  if (full && f.map !== null) {
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(x, y, (D * f.map) / RIM, a - h, a + h);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.setLineDash([]);
  stats.fans++;
  if (full) {
    ctx.font = '600 10px system-ui';
    ctx.textBaseline = 'middle';
    const taken: [number, number, number, number][] = [];
    const say = (text: string, px: number, py: number, color: string, side: number) => {
      const tw = ctx.measureText(text).width;
      const x0 = side < 0 ? px - tw - 8 : px + 8;
      const box: [number, number, number, number] = [x0 - 2, py - 7, x0 + tw + 2, py + 7];
      if (taken.some((q) => q[0] < box[2] && q[2] > box[0] && q[1] < box[3] && q[3] > box[1]) || w.hidden(x0 + tw / 2, py)) return;
      taken.push(box);
      ctx.fillStyle = 'rgba(10,12,16,0.72)';
      ctx.fillRect(box[0], box[1], box[2] - box[0], 14);
      ctx.fillStyle = color;
      ctx.textAlign = 'start';
      ctx.fillText(text, x0, py);
    };
    for (const t of f.targets) {
      const b = t.dir * TAU + cr;
      // Below the ground of the tile: only the card tells.
      if (Math.cos(b - a) < 0) continue;
      const q = (D * Math.min(RIM, t.hard)) / RIM;
      const px = x + Math.cos(b) * q;
      const py = y + Math.sin(b) * q;
      const col = tone(f, t);
      if (t.hold === null) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(px, py, t.approx ? 3 : 3.5, 0, TAU);
      ctx.fillStyle = t.approx ? 'rgba(10,12,16,0.9)' : col;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.fill();
      ctx.stroke();
      stats.targets++;
      if (taken.length < 6) say(t.name ?? '?', px, py, col, Math.cos(b) < 0 ? -1 : 1);
    }
    const word = !f.standing ? 'olası görüş' : on ? 'görüş' : 'gözlem durdu';
    say(blind ? `${word} · ${f.sky.sun && f.sky.air ? 'gündüz' : 'hava kapalı'}` : word, x + Math.cos(a) * D * 1.02, y + Math.sin(a) * D * 1.02, line, 1);
  }
  ctx.restore();
}
/** The bodies a set of fields can look at now: a ring, and the tiles that face them. */
function faces(ctx: CanvasRenderingContext2D, state: GameState, list: readonly SkyField[], w: SkyPlace, stats: SkyStats): void {
  const by = new Map<Id, { now: Set<number>; on: boolean; n: number }>();
  for (const f of list) {
    if (f.standing && f.halt) continue;
    for (const t of f.targets) {
      if (t.hold !== null) continue;
      const e = by.get(t.id) ?? { now: new Set<number>(), on: false, n: t.total };
      for (const i of t.now) e.now.add(i);
      e.on ||= f.standing;
      by.set(t.id, e);
    }
  }
  ctx.save();
  for (const [id, e] of by) {
    const vis = w.layout.get(id);
    if (!vis) continue;
    const c = w.cam.worldToScreen(vis);
    const r = vis.r * w.cam.zoom;
    if (c.x < -r - 20 || c.y < -r - 20 || c.x > w.cam.width + r + 20 || c.y > w.cam.height + r + 20) continue;
    ctx.strokeStyle = e.on ? '#9fd39a' : '#e8d08a';
    if (r < 8 || !e.now.size) {
      ctx.lineWidth = 1.2;
      ctx.setLineDash(e.on ? [] : [3, 3]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(6, r + 4), 0, TAU);
      ctx.stroke();
      continue;
    }
    ctx.lineWidth = 3;
    ctx.setLineDash(e.on ? [] : [5, 3]);
    const turn = vis.rotation * TAU + w.cam.rot;
    // Runs of neighbours in one stroke.
    for (const i of e.now) {
      if (e.now.has((i - 1 + e.n) % e.n) && e.now.size < e.n) continue;
      let k = 1;
      while (k < e.n && e.now.has((i + k) % e.n)) k++;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r + 5, turn + (i / e.n) * TAU, turn + ((i + k) / e.n) * TAU);
      ctx.stroke();
      if (k === e.n) break;
    }
    stats.now += e.now.size;
  }
  ctx.restore();
}
/** Whether anything of the standing fields of a body could be in the picture: a fan over one of its tiles, or another body. */
function inPicture(state: GameState, b: Body, viewer: Id | null | undefined, w: SkyPlace): boolean {
  const on = (p: { x: number; y: number }, m: number) => p.x > -m && p.y > -m && p.x < w.cam.width + m && p.y < w.cam.height + m;
  for (const [id, vis] of w.layout) if (id !== b.id && on(w.cam.worldToScreen(vis), vis.r * w.cam.zoom + 20)) return true;
  const vis = w.layout.get(b.id);
  const r = (vis?.r ?? 0) * w.cam.zoom;
  if (!vis || r < 24) return false;
  const c = w.cam.worldToScreen(vis);
  return b.sectors.some((s, i) => {
    if (s.owner !== viewer || !s.buildings.observatory) return false;
    const a = ((i + 0.5) / b.sectors.length + vis.rotation) * TAU + w.cam.rot;
    // Largest fan, and the height a tile may stand above the mean ground.
    return on({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }, 140 + r * 0.2);
  });
}
/** `plan`: always; the standing ones of the viewer with "Faaliyet": the selected in full, of the others a small fan and what all of them see. */
export function drawSky(ctx: CanvasRenderingContext2D, state: GameState, w: SkyPlace, o: { plan: SkyField | null; activity: boolean; viewer: Id | null | undefined; selected: { bodyId: Id; index: number } | null }): SkyStats | null {
  const stats: SkyStats = { fans: 0, targets: 0, now: 0 };
  const bodyOf = (id: Id) => state.bodies.find((b) => b.id === id)!;
  if (o.activity) {
    const st = state.states.find((q) => q.id === o.viewer);
    const all = (st?.life?.colonies ?? []).flatMap((c) => (inPicture(state, bodyOf(c.bodyId), o.viewer, w) ? fieldsOf(state, o.viewer, c.bodyId) : []));
    const sel = o.plan ? undefined : all.find((f) => f.bodyId === o.selected?.bodyId && f.sector === o.selected.index);
    for (const f of all) if (f !== sel && !(o.plan?.bodyId === f.bodyId && o.plan.sector === f.sector)) fan(ctx, f, bodyOf(f.bodyId), w, false, stats);
    if (sel) fan(ctx, sel, bodyOf(sel.bodyId), w, true, stats);
    if (!o.plan) faces(ctx, state, sel ? [sel] : all, w, stats);
  }
  if (o.plan) {
    fan(ctx, o.plan, bodyOf(o.plan.bodyId), w, true, stats);
    faces(ctx, state, [o.plan], w, stats);
  }
  return stats.fans || stats.now ? stats : null;
}

// ---------------------------------------------------------------- in words

const HOLD: Record<Exclude<FieldHold, null>, string> = {
  horizon: 'ufkun altında', behind: 'önünde bilinen bir cisim var', glare: 'yıldızın parıltısında', day: 'gündüz: hava parlak', weather: 'hava kapalı', far: 'bu alete uzak ya da küçük', pair: 'ikinci bir ögeli gözlemevi gerekir', dark: 'dönük yüzü karanlık',
};
export const holdText = (h: FieldHold): string => (h ? HOLD[h] : '');
const HALT: Record<Exclude<SkyField['halt'], null>, string> = { crew: 'bilim kadrosu yok', power: 'enerji yok', broken: 'hasarlı', off: 'kapalı' };
/** Kilometres in words of two digits. */
const km = (v: number): string => (v >= 1e9 ? `${(v / 1e9).toLocaleString('tr-TR', { maximumSignificantDigits: 2 })} milyar km` : v >= 1e6 ? `${(v / 1e6).toLocaleString('tr-TR', { maximumSignificantDigits: 2 })} milyon km` : `${Math.round(v / 1000)} bin km`);
/** How far this many bits reach for a body as large as the Moon. */
const MOON_KM = 1700;
export const reachKm = (n: number): number => 2 ** n * MOON_KM;

export function targetText(f: SkyField, t: FieldTarget): string {
  const can = f.standing && !f.halt ? 'şu an gözlenebilir' : 'şu an görülebilirdi';
  const face = t.total ? ` · ${t.now.length ? `dönük ${t.now.length} karo, ` : ''}haritada ${t.mapped}/${t.total}` : '';
  return `${t.name ?? 'karanlık silüet'}${t.approx ? ' (yönü yaklaşık)' : ''}: ${t.hold ? HOLD[t.hold] : can}${face}`;
}
/** The field in words, with the choice of the instrument. `pick`: a tap on one. */
export function skyList(box: HTMLElement, f: SkyField, pick: () => void, role: string): void {
  const el = (p: HTMLElement, tag: string, cls: string, text: string, r = ''): HTMLElement => {
    const e = p.appendChild(document.createElement(tag));
    e.className = cls;
    e.textContent = text;
    if (r) e.dataset.role = r;
    return e;
  };
  const d = el(box, 'div', 'mine-reach sky-field', '', role);
  el(d, 'strong', '', f.standing ? (f.halt ? `Gözlem durdu: ${HALT[f.halt]}. Aşağıdaki alan yalnız olası görüştür.` : 'Görüş alanı') : 'Olası görüş (kurulursa)', 'sky-head');
  const row = el(d, 'div', 'tp-chips', '', 'sky-eyes');
  for (const q of f.eyes) {
    // Standing: what is built in; a plan: everything there is, the unknown locked.
    if (f.standing && !q.here) continue;
    const b = el(row, 'button', f.eye === q.id ? 'active' : '', `${q.lock ? '🔒 ' : ''}${q.name}`, 'sky-eye') as HTMLButtonElement;
    b.dataset.eye = q.id;
    b.disabled = !!q.lock;
    b.setAttribute('aria-pressed', String(f.eye === q.id));
    b.setAttribute('aria-label', q.lock ? `${q.name}: önce ${q.lock} araştırması` : `${q.name} ile bak`);
    b.title = q.lock ? `Araştırma gerekir: ${q.lock}` : q.name;
    b.onclick = () => {
      setSkyEye(q.id);
      pick();
    };
  }
  const chosen = f.eyes.find((q) => q.id === f.eye)!;
  if (!chosen.here) el(d, 'p', 'hint', `${chosen.name} gözlemevine sonradan takılır.`, 'sky-later');
  el(d, 'p', 'hint', `Göğün ufuktan 10° yukarısı · şimdi ${!f.sky.air ? 'havasız gök' : f.sky.sun ? 'gündüz' : 'gece'}${f.sky.air && f.sky.weather !== 'clear' && f.sky.weather !== 'none' ? ', hava kapalı' : ''} · gezegen döndükçe yön değişir`, 'sky-now');
  el(d, 'p', 'hint', `Menzil (Ay boyu cisim): izler ~${km(reachKm(f.see))}${f.map === null ? ' · yüz haritası çıkarmaz' : ` · yüzünü haritalar ~${km(reachKm(f.map))}`}`, 'sky-reach');
  if (!f.targets.length) el(d, 'p', 'hint', 'Bilinen gökcismi yok; gözlemevi göğü tarayarak bulur.', 'sky-none');
  for (const t of f.targets.slice(0, 8)) {
    const r = el(d, 'p', `mine-item${t.hold ? ' off' : ''}`, '', 'sky-target');
    r.dataset.body = String(t.id);
    r.dataset.hold = t.hold ?? '';
    el(r, 'span', `mi-mark mi-unknown${t.hold ? '' : ' ok'}`, t.hold ? '–' : '✓');
    el(r, 'span', '', targetText(f, t));
  }
  if (f.targets.length > 8) el(d, 'p', 'hint', `+${f.targets.length - 8} bilinen cisim`);
  el(d, 'p', 'hint', 'Alan yalnız nereye bakılabileceğini söyler; keşif, açık havada saatler süren gözlemle olur.', 'sky-note');
}
