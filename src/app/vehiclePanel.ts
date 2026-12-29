/**
 * F6.0-02/03/05/06 vehicle module ("Araçlar", DOM only; every action is the
 * 'vehicle' command and every disabled button carries the validation reason).
 * Three tabs: Tasarım (class, role, template, slots, stats, 2.5D preview, name
 * dice, save as a new design or a new revision, rename, JSON export/import),
 * Üretim (produce, queue with progress and wait reasons, cancel, retrofit) and
 * Filo (fuel/range, power, life, condition, warnings; explore / stop / return /
 * refuel / move / patrol orders, multi-select and single-class groups).
 */
import { mineKey } from './mineWork';
import type { Envelope } from '../sim/commands';
import { colonyFlows, colonyOf, homeColony } from '../sim/life';
import { finalCheck, type FinalCommand } from '../sim/finals';
import { DESIGN_SCHEMA, extrasShape, MATS, MAT_SLOTS, NOMINAL, qualityMix } from '../sim/designCore';
import { fitShape, PIECE_MAX } from '../sim/pieces';
import { commandOf, fromTemplate, handMade, lay, open, put, resetPlaces, setMat, sheetFrom, sheetLook, sheetOf, step, swap, type Past, type Sheet } from './designEdit';
import { DesignEditor } from './designEditor';
import { techLinks } from './materialLink';
import { TECH } from '../sim/research';
import { cargoText, fitText, PCT, qualityText, rawText, spaceText, statsLine } from './designText';
import { advised, estimate, figuresAt, rawBill, readyTemplates, roleScore, TEMPLATE_LABEL } from '../sim/design';
import { finalList, products } from './producePanel';
import {
  bodyBlock,
  CLASS_LABEL,
  designIssues,
  classLock,
  allDesigns,
  designs,
  designStats,
  exploreTarget,
  rangeAdvice,
  groupStatus,
  latest,
  PARTS,
  produceBlock,
  rangeNow,
  ROLE_LABEL,
  SLOT_LABEL,
  STYLE_LABEL,
  styleOf,
  usableTemplate,
  vehicleCheck,
  type VehicleStats,
  AUX_POWER_KWH,
  type VehicleCommand,
  designOn,
  figuresOf,
  loadT,
  wantsSupply,
} from '../sim/vehicles';
import { turnDiff } from '../sim/dmath';
import { VEHICLE_CLASSES, VEHICLE_SLOTS, type GameState, type Id, type Unit, type Material, type VehicleClass, type DesignPiece, type VehicleForms, type VehicleMats, type VehicleParts, type VehiclePlaces, type VehicleRole, type VehicleStyle } from '../sim/types';
import { drawVehicleLocal, reachOf, type VehicleArtOpts } from './vehicleArt';
import { MATERIAL_LABEL, planHour } from '../sim/economy';

import { newSpaceUi, renderSpace, type SpaceUi } from './spacePanel';
export type VehicleTab = 'design' | 'production' | 'fleet' | 'space';
export interface VehicleUi {
  tab: VehicleTab;
  cls: VehicleClass;
  role: VehicleRole;
  parts: VehicleParts | null;
  /** ARAÇ-TASARIM-1: material classes, places kept from a saved or imported design, and the template the parts came from. */
  mats: VehicleMats;
  place: VehiclePlaces | null;
  /** ARAÇ-TASARIM-2: chosen forms (null: the people's own), further pieces, and the steps to take back. */
  forms: VehicleForms | null;
  pieces: DesignPiece[];
  past: Past;
  tpl: string | null;
  name: string;
  /** Blueprint being revised (null: a new design). */
  editing: Id | null;
  /** Fleet multi-selection. */
  sel: Id[];
  /** JSON export/import box open. */
  json: boolean;
  msg: string | null;
  /** UZAY-ARAÇ-1: the spacecraft screen. */
  space: SpaceUi;
}
export const newVehicleUi = (): VehicleUi => ({ space: newSpaceUi(), tab: 'design', cls: 'land', role: 'scout', parts: null, mats: {}, place: null, forms: null, pieces: [], past: { back: [], ahead: [] }, tpl: null, name: '', editing: null, sel: [], json: false, msg: null });

export interface VehicleCtx {
  state: GameState;
  viewer: Id;
  ui: VehicleUi;
  submit: (env: Envelope) => void;
  rerender: () => void;
  /** The map's selected sector (move/patrol target), if any. */
  target: () => { bodyId: Id; sector: number } | null;
  /** The state as it is now (a loaded game or a snapshot puts another in its place while the editor is open). */
  live?: () => GameState;
  focus: (unitId: Id) => void;
  select: (unitId: Id) => void;
}

export const TASK_LABEL: Record<string, string> = { idle: 'beklemede', move: 'hedefe gidiyor', patrol: 'devriye', explore: 'keşif + analiz', return: 'limana dönüyor', refuel: 'ikmal', supply: 'ikmal taşıyor', haul: 'yük taşıyor' };
const NAME_A = ['Kum', 'Yıldız', 'Kaya', 'Dalga', 'Rüzgâr', 'Gölge', 'Işık', 'Çakıl', 'Mercan', 'Pusula', 'Ufuk', 'Derin'];
const NAME_B = ['kâşifi', 'gezgini', 'izcisi', 'taşıyıcısı', 'avcısı', 'gözcüsü', 'yolcusu', 'koşucusu'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const vehiclesOf = (state: GameState, viewer: Id): Unit[] => state.units.filter((u) => u.kind === 'vehicle' && u.owner === viewer && !!u.vehicle && 'fuel' in u.vehicle);

/** What the spacecraft screen shows beyond the hour. */
const spaceSig = (state: GameState, viewer: Id): string => {
  const st = state.states.find((x) => x.id === viewer);
  const y = st?.life?.colonies.find((q) => q.yard)?.yard;
  return `${JSON.stringify(st?.runs ?? '')}|${JSON.stringify(st?.voyages ?? '')}|${JSON.stringify(y ?? '')}|${state.states.find((x) => x.id === viewer)?.vehicles?.blueprints.length}|${state.units.filter((u) => u.owner === viewer && u.spaceflight).map((u) => `${u.id}${u.spaceflight!.ascentS !== undefined}${!!u.spaceflight!.plan}${u.spaceflight!.result?.tick}${mineKey(u, st)}`).join()}`;
};
/** Rebuild signature (once per sim hour at most, or on UI change). */
export function vehicleSig(state: GameState, viewer: Id, ui: VehicleUi): string {
  const st = state.states.find((x) => x.id === viewer);
  const book = st?.vehicles;
  const col = st && homeColony(state, st);
  return `${Math.floor(state.tick / 60)}|${JSON.stringify({ ...ui, past: [ui.past.back.length, ui.past.ahead.length] })}|${book?.blueprints.length}|${book?.groups.length}|${col?.vehicleOrders?.length}|${ui.tab === 'space' ? spaceSig(state, viewer) : ''}|${vehiclesOf(state, viewer).length}|${st?.research?.done.length}`;
}

export function renderVehicles(panel: HTMLElement, c: VehicleCtx): void {
  const { state, viewer, ui } = c;
  const st = state.states.find((x) => x.id === viewer)!;
  const btn = (label: string, aria: string, fn: () => void, parent: HTMLElement, block: string | null = null) => {
    const b = el('button', undefined, label);
    b.setAttribute('aria-label', block ? `${aria} — ${block}` : aria);
    b.title = block ?? aria;
    b.disabled = !!block;
    b.onclick = fn;
    parent.appendChild(b);
    return b;
  };
  if (!st.life) {
    panel.appendChild(el('p', 'hint', 'Araçlar yalnız tür dünyalarında (klasik kipte yok).'));
    return;
  }
  const send = (cmd: VehicleCommand) => {
    const why = vehicleCheck(state, viewer, cmd);
    ui.msg = why;
    if (!why) c.submit({ issuer: viewer, cmd });
    c.rerender();
  };
  const tabs = panel.appendChild(el('div', 'lp-row rp-tabs vp-tabs'));
  tabs.setAttribute('role', 'tablist');
  for (const [id, label] of [
    ['design', 'Tasarım'],
    ['production', 'Üretim'],
    ['fleet', `Filo (${vehiclesOf(state, viewer).length})`],
    ['space', 'Uzay'],
  ] as const) {
    const b = btn(label, `${label} sekmesi`, () => {
      ui.tab = id;
      ui.msg = null;
      c.rerender();
    }, tabs);
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(ui.tab === id));
    b.classList.toggle('active', ui.tab === id);
    b.dataset.vtab = id;
  }
  if (ui.msg) {
    const m = panel.appendChild(el('p', 'hint vp-msg', `Reddedildi: ${ui.msg}`));
    m.dataset.role = 'vp-msg';
    m.setAttribute('role', 'status');
  }
  if (ui.tab === 'design') designTab(panel, c, btn, send);
  else if (ui.tab === 'production') productionTab(panel, c, btn, send);
  else if (ui.tab === 'space') renderSpace(panel, { state, viewer, ui: ui.space, submit: c.submit, rerender: c.rerender, focus: c.focus, design: (tpl) => designSpace(c, tpl), preview: (p, look) => preview(p, look, st.color, state.species[st.speciesIndex]?.design.biochem) });
  else fleetTab(panel, c, btn, send);
}

/** Opens the design tab on a spacecraft: a ready one, or a saved one to revise. */
function designSpace(c: VehicleCtx, from: string | Id): void {
  const { state, viewer, ui } = c;
  const st = state.states.find((x) => x.id === viewer)!;
  const home = state.bodies.find((b) => b.id === homeColony(state, st)?.bodyId);
  ui.tab = 'design';
  ui.cls = 'space';
  ui.role = 'scout';
  if (typeof from === 'number') {
    const b = latest(st.vehicles!, from)!;
    ui.editing = b.id;
    open(ui, sheetFrom(b));
    ui.name = b.name;
  } else {
    ui.editing = null;
    const t = readyTemplates(state, st, home, 'space', 'scout').find((x) => x.id === from)!;
    lay(ui, fromTemplate({ ...sheetOf(ui), parts: ui.parts ?? {} }, styleOf(st), t, VEHICLE_SLOTS, 'space', 'scout'));
    ui.name = '';
  }
  c.rerender();
}

type Btn = (label: string, aria: string, fn: () => void, parent: HTMLElement, block?: string | null) => HTMLButtonElement;

/** One editor for the page; it works on the same sheet as the simple screen. */
export const designEditor = new DesignEditor();

/** The whole vehicle in the box, whatever is fixed to it. */
function preview(parent: HTMLElement, look: Parameters<typeof drawVehicleLocal>[1], accent: string, base?: VehicleArtOpts['base']): void {
  const cv = parent.appendChild(el('canvas', 'vp-preview'));
  cv.dataset.role = 'vp-preview';
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const [w, h] = [200, 104];
  cv.width = w * dpr;
  cv.height = h * dpr;
  cv.style.width = `${w}px`;
  cv.style.height = `${h}px`;
  cv.setAttribute('aria-label', 'Araç önizlemesi');
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  const r = reachOf(look, 100);
  const k = Math.min(0.42, (w - 6) / (r.side * 2), (h - 6) / (r.up + r.down));
  ctx.translate(w / 2, h / 2 + ((r.up - r.down) * k) / 2);
  drawVehicleLocal(ctx, look, 100 * k, { accent, phase: 2, moving: true, ...(base ? { base } : {}) });
}

function designTab(panel: HTMLElement, c: VehicleCtx, btn: Btn, send: (cmd: VehicleCommand) => void): void {
  const { state, viewer, ui } = c;
  const st = state.states.find((x) => x.id === viewer)!;
  const style = styleOf(st);
  const book = st.vehicles;
  const home = state.bodies.find((b) => b.id === homeColony(state, st)?.bodyId);
  const col = homeColony(state, st) ?? null;
  const list = readyTemplates(state, st, home, ui.cls, ui.role);
  const change = (next: Sheet) => put(ui, next);
  const load = (id: string, cls = ui.cls, role = ui.role): Sheet => {
    const t = readyTemplates(state, st, home, cls, role).find((x) => x.id === id)!;
    return fromTemplate({ ...sheetOf(ui), parts: ui.parts ?? {} }, style, t, VEHICLE_SLOTS, cls, role);
  };
  if (!ui.parts) lay(ui, load(advised(list)));
  const parts = ui.parts!;
  const row1 = panel.appendChild(el('div', 'lp-row vp-row'));
  const clsSel = row1.appendChild(el('select'));
  clsSel.dataset.role = 'vp-class';
  clsSel.setAttribute('aria-label', 'Araç sınıfı');
  for (const k of [...VEHICLE_CLASSES, 'space'] as VehicleClass[]) {
    const why = designIssues(state, st, k, style, usableTemplate(state, st, k, ui.role, style)).find((m) => m.startsWith('araştırma') || m.includes('Kara yaşam') || m.includes('Sucul yaşam')) ?? (home ? bodyBlock(home, k) : null);
    const o = clsSel.appendChild(el('option', undefined, why ? `${CLASS_LABEL[k]} — ${why}` : CLASS_LABEL[k]));
    o.value = k;
    o.selected = k === ui.cls;
  }
  clsSel.onchange = () => {
    const cls = clsSel.value as VehicleClass;
    change(load(advised(readyTemplates(state, st, home, cls, ui.role)), cls));
    c.rerender();
  };
  const roleSel = row1.appendChild(el('select'));
  roleSel.hidden = ui.cls === 'space';
  roleSel.dataset.role = 'vp-role';
  roleSel.setAttribute('aria-label', 'Rol');
  for (const r of ['scout', 'transport'] as const) {
    const o = roleSel.appendChild(el('option', undefined, ROLE_LABEL[r]));
    o.value = r;
    o.selected = r === ui.role;
  }
  roleSel.onchange = () => {
    const role = roleSel.value as VehicleRole;
    change(load(advised(readyTemplates(state, st, home, ui.cls, role)), ui.cls, role));
    c.rerender();
  };
  // Ready templates: what each is for, how it does in the role here, and why one cannot be built yet. It can always be loaded and looked at.
  const tpls = panel.appendChild(el('div', 'lp-row vp-tpls'));
  tpls.dataset.role = 'vp-templates';
  const best = advised(list);
  for (const t of list) {
    const locked = t.issues.length > 0;
    const b = btn(`${locked ? '🔒 ' : t.unfit ? '⚠ ' : ''}${TEMPLATE_LABEL[t.id]}${t.id === best && list.length > 1 ? ' ★' : ''} ${PCT(t.score)}`, `${TEMPLATE_LABEL[t.id]} şablonu: ${t.why}${t.unfit ? ` — burada uçmaz: ${t.unfit}` : ''}${locked ? ` — henüz kurulamaz: ${t.issues.join('; ')}` : ''}`, () => {
      change(load(t.id));
      c.rerender();
    }, tpls);
    b.dataset.tpl = t.id;
    if (t.id === 'std') b.dataset.role = 'vp-template';
    b.classList.toggle('active', ui.tpl === t.id);
    b.setAttribute('aria-pressed', String(ui.tpl === t.id));
  }
  const now = list.find((t) => t.id === ui.tpl);
  panel.appendChild(el('p', 'hint', now ? `${TEMPLATE_LABEL[now.id]}: ${now.why}.${now.unfit ? ' Bu gezegenin havasında uçmaz.' : ''}` : 'Kendi tasarımınız. Hazır şablonlar da aynı kurallarla çalışır; özel tasarım zorunlu değildir.')).dataset.role = 'vp-tplwhy';
  if (ui.role === 'transport' && ui.cls !== 'space') panel.appendChild(el('p', 'hint', 'Taşıma rolü: kompleksler arası yükleri kendiliğinden taşır (Lojistik paneli); arazide yakıtı biten araca da yardım götürür. “Uzun menzil” birkaç karo öteye gider.'));
  // Slots.
  const grid = el('div', 'vp-slots');
  for (const slot of VEHICLE_SLOTS) {
    const r = grid.appendChild(el('label', 'vp-slot'));
    r.appendChild(el('span', undefined, SLOT_LABEL[slot]));
    const sel = r.appendChild(el('select'));
    sel.dataset.slot = slot;
    sel.setAttribute('aria-label', `${SLOT_LABEL[slot]} yuvası`);
    sel.appendChild(el('option', undefined, '(boş)')).value = '';
    for (const p of PARTS.filter((q) => q.slot === slot && q.style === style && q.classes.includes(ui.cls))) {
      const lock = p.tech && !st.research?.done.includes(p.tech) ? ` — kilitli (${TECH.get(p.tech)!.name})` : '';
      const o = sel.appendChild(el('option', undefined, `${p.name}${lock}`));
      o.value = p.id;
      o.selected = parts[slot] === p.id;
    }
    if (!parts[slot]) sel.value = '';
    const own = MATS[style].own;
    sel.onchange = () => {
      change(swap(sheetOf(ui), style, slot, sel.value || null));
      c.rerender();
    };
    // The class of a carrying part: only where the part is made of the family's own class.
    if ((MAT_SLOTS as readonly string[]).includes(slot) && PARTS.find((q) => q.id === parts[slot])?.cost[own]) {
      const mat = r.appendChild(el('select', 'vp-mat'));
      mat.dataset.mat = slot;
      mat.setAttribute('aria-label', `${SLOT_LABEL[slot]} malzemesi`);
      for (const m of Object.keys(MATS[style].classes) as Material[]) {
        const lock = m === own ? null : classLock(st, m);
        const o = mat.appendChild(el('option', undefined, `${MATERIAL_LABEL[m]}${lock ? ' — kilitli' : ''}`));
        o.value = m;
        o.selected = m === (ui.mats[slot] ?? own);
      }
      mat.onchange = () => {
        change(setMat(sheetOf(ui), style, slot, mat.value as Material));
        c.rerender();
      };
    }
  }
  const sheet = sheetOf(ui);
  const mats = Object.keys(ui.mats).length ? sheet.mats : undefined;
  const pieces = ui.pieces.length ? sheet.pieces : undefined;
  const issues = designIssues(state, st, ui.cls, style, parts, mats, sheet.place ?? undefined, pieces);
  const prevSeed = ui.editing !== null && book ? (latest(book, ui.editing)?.seed ?? 1) : [...ui.name].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7);
  const look = sheetLook(state, st, sheet, prevSeed);
  const box = panel.appendChild(el('div', 'vp-design'));
  const left = box.appendChild(el('div', 'vp-left'));
  preview(left, look, st.color, state.species[st.speciesIndex]?.design.biochem);
  // ARAÇ-TASARIM-2: the advanced editor is an offer; everything here works without it and keeps what was placed by hand.
  btn('Gelişmiş Tasarım', 'Gelişmiş tasarım ekranını aç: parçaları elle yerleştir', () => designEditor.open(c, prevSeed), left).dataset.role = 'vp-advanced';
  const row0 = left.appendChild(el('div', 'lp-row vp-undo'));
  const back = (dir: 'back' | 'ahead') => () => {
    step(ui, dir);
    c.rerender();
  };
  btn('↶', 'Geri al', back('back'), row0, ui.past.back.length ? null : 'geri alınacak adım yok').dataset.role = 'vp-undo';
  btn('↷', 'Yinele', back('ahead'), row0, ui.past.ahead.length ? null : 'yinelenecek adım yok').dataset.role = 'vp-redo';
  if (handMade(sheet)) {
    btn('Yeniden yerleştir', 'Elle yerleşimi, seçilen biçimleri ve ek parçaları kaldır; ırkın kendi düzenine dön (geri alınabilir)', () => {
      change(resetPlaces(sheetOf(ui)));
      c.rerender();
    }, row0).dataset.role = 'vp-reset';
    left.appendChild(el('p', 'hint', `Elle düzenlendi · ek parça ${ui.pieces.length}/${PIECE_MAX}. Parça değiştirmek diğerlerini oynatmaz.`)).dataset.role = 'vp-hand';
  }
  const info = box.appendChild(el('div', 'vp-info'));
  const build = { parts, style, ...(mats ? { mats } : {}), ...(pieces ? { pieces } : {}) };
  const est = estimate(col, build, home);
  const std = roleScore(figuresAt({ parts: list[0]!.parts, style }, home), ui.role, ui.cls, home?.climate?.tempK);
  const score = (x: VehicleStats) => (std > 0 ? Math.round((roleScore(x, ui.role, ui.cls, home?.climate?.tempK) * 1000) / std) : 1000);
  // ARAÇ-TASARIM-3: whether it works on this world, said plainly.
  const craft = ui.cls === 'space' ? spaceText(state, build, home ?? null) : null;
  const suits = craft ? { ok: craft.ok, text: craft.fit } : fitText(est, ui.cls, home ?? null);
  if (suits.text) {
    const p = info.appendChild(el('p', `hint vp-fit${suits.ok === false ? ' bad' : ''}`, suits.text));
    p.dataset.role = 'vp-fit';
    p.dataset.ok = String(suits.ok);
  }
  info.appendChild(el('p', 'hint vp-stats', craft ? `${craft.line} · ${craft.more}` : statsLine(est, ui.cls, score(est)))).dataset.role = 'vp-stats';
  // The figures are an estimate: the stock's quality now. What is taken at the order decides, and the fleet shows it.
  const q = col ? qualityMix(col, est.cost) : NOMINAL;
  const qt = qualityText(q);
  info.appendChild(el('p', 'hint', qt ? `Tahmin, şu anki stok kalitesiyle (${qt}; temel tarif %100). Kesin değer, malzeme ayrıldığı anda yazılır.` : 'Stok kalitesi temel tarifte: değerler üretimde de böyle çıkar.')).dataset.role = 'vp-estimate';
  const lack = col ? (Object.entries(est.cost) as [Material, number][]).filter(([m, v]) => (col.stock[m] ?? 0) < v).map(([m, v]) => `${MATERIAL_LABEL[m]} ${Math.floor(col.stock[m] ?? 0)}/${v}`) : [];
  if (lack.length) info.appendChild(el('p', 'hint', `Eksik (nihai emir kendisi üretir): ${lack.join(', ')}`)).dataset.role = 'vp-lack';
  const raw = rawText(rawBill(est.cost));
  if (raw) info.appendChild(el('p', 'hint', raw)).dataset.role = 'vp-raw';
  if (issues.length) {
    const ul = info.appendChild(el('ul', 'vp-issues'));
    ul.dataset.role = 'vp-issues';
    for (const m of issues) techLinks(ul.appendChild(el('li', undefined, m)), m);
  } else info.appendChild(el('p', 'hint', craft ? '✓ Tasarım geçerli: kaydedin, Uzay sekmesinde üretin.' : suits.ok === false ? '✓ Parçalar geçerli: kaydedilebilir, uygun havası olan bir gezegende üretilir.' : '✓ Tasarım geçerli: kaydedilebilir.')).dataset.role = 'vp-ok';
  // The figures stay above the parts, so a swap is seen at once on a small screen.
  panel.appendChild(grid);
  // Name + dice + save.
  const row2 = panel.appendChild(el('div', 'lp-row vp-row'));
  const name = row2.appendChild(el('input'));
  name.type = 'text';
  name.maxLength = 40;
  name.value = ui.name;
  name.placeholder = 'Tasarım adı';
  name.dataset.role = 'vp-name';
  name.setAttribute('aria-label', 'Tasarım adı');
  name.onchange = () => {
    ui.name = name.value;
    c.rerender();
  };
  btn('🎲', 'Rastgele ad (benzersiz)', () => {
    const used = new Set(allDesigns(book).map((b) => b.name.toLowerCase()));
    for (let k = 0; k < 40; k++) {
      const n = `${NAME_A[Math.floor(Math.random() * NAME_A.length)]} ${NAME_B[Math.floor(Math.random() * NAME_B.length)]}`;
      if (!used.has(n.toLowerCase())) {
        ui.name = n;
        break;
      }
    }
    c.rerender();
  }, row2).dataset.role = 'vp-dice';
  const cmd = commandOf(sheet, ui.name, ui.editing, false);
  const block = !ui.name.trim() ? 'önce bir ad verin' : vehicleCheck(state, viewer, cmd);
  const cur = ui.editing !== null && book ? latest(book, ui.editing) : undefined;
  btn(cur ? `Revizyon kaydet (r${cur.rev + 1})` : 'Yeni tasarım kaydet', cur ? `${cur.name} için yeni revizyon (eski revizyon mevcut araçlarda kalır)` : 'Tasarımı kaydet', () => {
    send(cmd);
    if (!ui.msg) {
      ui.editing = null;
      ui.name = '';
    }
  }, row2, block).dataset.role = 'vp-save';
  // What cannot be built yet can still be kept; it is never produced as it is.
  if (issues.length) {
    const draft = commandOf(sheet, ui.name, ui.editing, true);
    btn('Taslak kaydet', 'Geçersiz tasarımı taslak olarak sakla (üretilemez)', () => {
      send(draft);
      if (!ui.msg) {
        ui.editing = null;
        ui.name = '';
      }
    }, row2, !ui.name.trim() ? 'önce bir ad verin' : vehicleCheck(state, viewer, draft)).dataset.role = 'vp-draft';
  }
  if (cur)
    btn('Yeni tasarım olarak', 'Düzenlemeyi bırak (yeni tasarım)', () => {
      ui.editing = null;
      c.rerender();
    }, row2);
  // Saved designs.
  const saved = allDesigns(book);
  panel.appendChild(el('h4', undefined, `Tasarımlar (${saved.length})`));
  const pane = panel.appendChild(el('div', 'ep-pane'));
  pane.dataset.role = 'vp-designs';
  if (!saved.length) pane.appendChild(el('p', 'hint', 'Kayıtlı tasarım yok. Şablondan başlayıp kaydedin.'));
  for (const b of saved) {
    const r = pane.appendChild(el('div', 'lp-job vp-bp'));
    r.dataset.bp = String(b.id);
    const flawed = designIssues(state, st, b.cls, b.style, b.parts, b.mats, b.place, b.pieces)[0];
    r.appendChild(el('span', undefined, `${b.name} · ${CLASS_LABEL[b.cls]}${b.cls === 'space' ? '' : ` · ${ROLE_LABEL[b.role]}`} · r${b.rev}${flawed ? ' · taslak' : ''}`)).title = flawed ?? '';
    btn('Düzenle', `${b.name} düzenle (yeni revizyon)`, () => {
      ui.editing = b.id;
      open(ui, sheetFrom(b));
      ui.name = b.name;
      c.rerender();
    }, r).dataset.role = 'vp-edit';
    btn('Kopyala', `${b.name} kopyasından yeni tasarım başlat`, () => {
      const used = new Set(saved.map((x) => x.name.toLowerCase()));
      let k = 2;
      while (used.has(`${b.name.slice(0, 36)} ${k}`.toLowerCase())) k++;
      ui.editing = null;
      open(ui, sheetFrom(b));
      ui.name = `${b.name.slice(0, 36)} ${k}`;
      c.rerender();
    }, r).dataset.role = 'vp-copy';
    if (b.cls === 'space') btn('Üret ›', `${b.name} için Uzay ekranını aç`, () => {
      ui.space.bp = b.id;
      ui.tab = 'space';
      c.rerender();
    }, r).dataset.role = 'vp-to-space';
    btn('Ad', `${b.name} yeniden adlandır (şu anki ad alanındaki ad)`, () => send({ type: 'vehicle', op: 'rename', bp: b.id, name: ui.name.trim() || b.name }), r, ui.name.trim() && ui.name.trim() !== b.name ? vehicleCheck(state, viewer, { type: 'vehicle', op: 'rename', bp: b.id, name: ui.name.trim() }) : 'ad alanına yeni adı yazın').dataset.role = 'vp-rename';
  }
  panel.appendChild(el('p', 'hint', `Üretim tarzı: ${STYLE_LABEL[style]} (oyun başında seçildi). ${style === 'mechanical' ? 'Atölyede metal + bileşenden montaj.' : 'Biyolaboratuvarda endüstriyel biyokütleden büyütme (besin stoğundan ayrı).'}`)).dataset.role = 'vp-style';
  // JSON export / import (validated; no unlocks).
  const row3 = panel.appendChild(el('div', 'lp-row vp-row'));
  btn(ui.json ? 'JSON kapat' : 'JSON dışa/içe aktar', 'Tasarımı JSON olarak dışa aktar veya içe aktar', () => {
    ui.json = !ui.json;
    c.rerender();
  }, row3).dataset.role = 'vp-json';
  if (ui.json) {
    const ta = panel.appendChild(el('textarea', 'vp-jsonbox'));
    ta.dataset.role = 'vp-jsonbox';
    ta.value = JSON.stringify({ catalog: 1, schema: DESIGN_SCHEMA, name: ui.name, cls: ui.cls, role: ui.role, style, parts, ...(mats ? { mats } : {}), ...(look.place ? { place: look.place } : {}), ...(look.forms ? { forms: look.forms } : {}), ...(pieces ? { pieces } : {}) });
    ta.setAttribute('aria-label', 'Tasarım JSON');
    btn('İçe aktar', 'JSON tasarımını tasarımcıya yükle (doğrulanır; kilit açmaz)', () => {
      try {
        const j = JSON.parse(ta.value) as Record<string, unknown>;
        if (j.catalog !== 1) throw new Error('katalog sürümü 1 değil');
        if (j.style !== style) throw new Error(`üretim tarzı ${String(j.style)}, sizinki ${style}`);
        if (j.cls !== 'space' && !VEHICLE_CLASSES.includes(j.cls as VehicleClass)) throw new Error('bilinmeyen sınıf');
        const p = j.parts as Record<string, string>;
        if (typeof p !== 'object' || !p || Object.entries(p).some(([k, v]) => !(VEHICLE_SLOTS as readonly string[]).includes(k) || !PARTS.some((q) => q.id === v && q.slot === k))) throw new Error('bilinmeyen parça veya yuva');
        const bad = extrasShape(style as VehicleStyle, j.mats, j.place) ?? fitShape(style as VehicleStyle, j.pieces, j.forms);
        if (bad) throw new Error('malzeme sınıfı, yerleşim veya ek parça geçersiz');
        change({ cls: j.cls as VehicleClass, role: j.role === 'transport' ? 'transport' : 'scout', parts: { ...p }, mats: { ...(j.mats as VehicleMats | undefined) }, place: (j.place as VehiclePlaces | undefined) ?? null, forms: (j.forms as VehicleForms | undefined) ?? null, pieces: (j.pieces as DesignPiece[] | undefined) ?? [], tpl: null });
        ui.name = typeof j.name === 'string' ? j.name.slice(0, 40) : '';
        ui.msg = null;
      } catch (e) {
        ui.msg = `JSON geçersiz: ${(e as Error).message}`;
      }
      c.rerender();
    }, row3).dataset.role = 'vp-import';
  }
}

function productionTab(panel: HTMLElement, c: VehicleCtx, btn: Btn, send: (cmd: VehicleCommand) => void): void {
  const { state, viewer } = c;
  const st = state.states.find((x) => x.id === viewer)!;
  const book = st.vehicles;
  const orderBtn = (aria: string, parent: HTMLElement, cmd: FinalCommand, label = 'Nihai emir') => (btn(label, aria, () => (c.submit({ issuer: viewer, cmd }), c.rerender()), parent, finalCheck(state, viewer, cmd)).dataset.role = 'vp-final');
  for (const col of st.life!.colonies) {
    const body = state.bodies.find((b) => b.id === col.bodyId)!;
    panel.appendChild(el('h4', undefined, `${body.name}: üretim`));
    const list = designs(book);
    const pane = panel.appendChild(el('div', 'ep-pane'));
    pane.dataset.role = 'vp-produce';
    if (!list.length) pane.appendChild(el('p', 'hint', 'Önce Tasarım sekmesinde bir tasarım kaydedin.'));
    for (const b of list) {
      const r = pane.appendChild(el('div', 'lp-job'));
      r.appendChild(el('span', undefined, `${b.name} r${b.rev} · ${CLASS_LABEL[b.cls]}`));
      const why = produceBlock(state, st, col, b);
      for (const k of [1, 3]) {
        const cmd: VehicleCommand = { type: 'vehicle', op: 'produce', bodyId: body.id, bp: b.id, count: k };
        btn(`Üret ×${k}`, `${b.name} ×${k} üret`, () => send(cmd), r, why ?? vehicleCheck(state, viewer, cmd)).dataset.role = `vp-produce-${k}`;
      }
      if (why) r.appendChild(el('span', 'hint vp-why', why));
      // ENDÜSTRİ-2.1: what cannot be paid at once is ordered all the same; the colony makes what it lacks.
      orderBtn(`${b.name} için nihai emir (eksikler kendiliğinden üretilir)`, r, { type: 'final', op: 'add', bodyId: body.id, bp: b.id, count: 1 });
    }
    // Ready vehicles need no design, no material and not even the technology yet: the order says what it waits for.
    const ready = panel.appendChild(el('div', 'lp-row'));
    ready.dataset.role = 'vp-ready';
    ready.appendChild(el('span', undefined, 'Hazır araç:'));
    for (const p of products(state, st, col)) if (p.key.startsWith('r:')) orderBtn(`${p.label} için nihai emir`, ready, { ...p.cmd, count: 1 }, p.label);
    if (col.finals?.length) {
      const f = colonyFlows(state, st, col);
      finalList(panel, state, st, col, f, planHour(state, st, col, f, state.lifeNext, false), (cmd) => (c.submit({ issuer: viewer, cmd }), c.rerender()));
    }
    const orders = colonyOf(st, body.id)?.vehicleOrders ?? [];
    panel.appendChild(el('h4', undefined, `Kuyruk (${orders.length})`));
    const q = panel.appendChild(el('div', 'ep-pane'));
    q.dataset.role = 'vp-queue';
    if (!orders.length) q.appendChild(el('p', 'hint', 'Kuyruk boş.'));
    for (const o of orders) {
      const b = book?.blueprints.find((x) => x.id === o.bp && x.rev === o.rev);
      const r = q.appendChild(el('div', 'lp-job'));
      r.dataset.order = String(o.id);
      const pct = Math.floor((o.done * 100) / Math.max(1, o.work));
      r.appendChild(el('span', undefined, `${o.kind === 'retrofit' ? 'Güncelleme' : 'Üretim'}: ${b?.name ?? '?'} r${o.rev} · s${o.sector} · %${pct}${o.wait ? ` · bekliyor: ${o.wait}` : ''}`));
      btn('İptal', `${b?.name ?? ''} emrini iptal et (bitmemiş kısmın malzemesi iade)`, () => send({ type: 'vehicle', op: 'cancel', bodyId: body.id, orderId: o.id }), r).dataset.role = 'vp-cancel';
    }
  }
  // Retrofit candidates: vehicles on an older revision.
  const old = vehiclesOf(state, viewer).filter((u) => {
    const v = u.vehicle!;
    const b = book && latest(book, v.bp);
    return !!b && b.rev !== v.rev;
  });
  panel.appendChild(el('h4', undefined, `Güncellenebilir araçlar (${old.length})`));
  const pane = panel.appendChild(el('div', 'ep-pane'));
  pane.dataset.role = 'vp-retrofit';
  if (!old.length) pane.appendChild(el('p', 'hint', 'Tüm araçlar güncel revizyonda. Yeni araştırma eldeki araçları kendiliğinden değiştirmez: tasarımı revize edip araçları tesiste güncelleyin.'));
  for (const u of old) {
    const v = u.vehicle!;
    const b = latest(book!, v.bp)!;
    const r = pane.appendChild(el('div', 'lp-job'));
    r.appendChild(el('span', undefined, `${b.name} #${u.id}: r${v.rev} → r${b.rev}`));
    const cmd: VehicleCommand = { type: 'vehicle', op: 'retrofit', unitId: u.id };
    btn('Güncelle', `#${u.id} aracı r${b.rev} revizyonuna güncelle (fark malzemesi + işçilik)`, () => send(cmd), r, vehicleCheck(state, viewer, cmd)).dataset.role = 'vp-retrofit-go';
  }
}

function gauge(parent: HTMLElement, label: string, value: number, max: number, text: string): void {
  const g = parent.appendChild(el('span', 'vp-gauge'));
  g.setAttribute('role', 'meter');
  g.setAttribute('aria-label', `${label}: ${text}`);
  g.setAttribute('aria-valuemin', '0');
  g.setAttribute('aria-valuemax', String(max));
  g.setAttribute('aria-valuenow', String(value));
  g.title = `${label}: ${text}`;
  g.appendChild(el('b', undefined, label));
  const bar = g.appendChild(el('i'));
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value * 100) / max))) : 0;
  bar.style.setProperty('--v', `${pct}%`);
  bar.classList.toggle('low', pct < 25);
  g.appendChild(el('span', undefined, text));
}

function fleetTab(panel: HTMLElement, c: VehicleCtx, btn: Btn, send: (cmd: VehicleCommand) => void): void {
  const { state, viewer, ui } = c;
  const st = state.states.find((x) => x.id === viewer)!;
  const book = st.vehicles;
  const list = vehiclesOf(state, viewer);
  ui.sel = ui.sel.filter((id) => list.some((u) => u.id === id));
  const target = c.target();
  // Orders for the selection.
  const ids = ui.sel.length ? ui.sel : [];
  const bar = panel.appendChild(el('div', 'lp-row vp-row vp-orders'));
  bar.dataset.role = 'vp-orders';
  bar.appendChild(el('span', 'hint', ids.length ? `Seçili ${ids.length} araç:` : 'Emir için araç seçin (☐).'));
  const order = (task: 'explore' | 'stop' | 'return' | 'refuel' | 'move' | 'patrol', label: string, aria: string, extra: Partial<VehicleCommand & { op: 'order' }> = {}) => {
    const cmd = { type: 'vehicle', op: 'order', unitIds: ids, task, ...extra } as VehicleCommand;
    const why = !ids.length ? 'araç seçilmedi' : (task === 'move' || task === 'patrol') && !target ? 'haritada hedef sektör seçin' : vehicleCheck(state, viewer, cmd);
    btn(label, aria, () => send(cmd), bar, why).dataset.role = `vp-order-${task}`;
  };
  order('explore', 'Keşif', 'Otomatik keşif + numune analizi (dönüş yakıtı güvenli)', { survey: true });
  order('stop', 'Dur', 'Dur ve park et (parkta yakıt harcanmaz)');
  order('return', 'Eve dön', 'En yakın ulaşılabilir limana dön');
  order('refuel', 'İkmal', 'En yakın ulaşılabilir limanda ikmal');
  const here = list.find((u) => ids.includes(u.id));
  order('move', 'Hedefe', target ? `Seçili sektöre git (s${target.sector})` : 'Haritada bir sektör seçin', target ? { sector: target.sector } : {});
  if (here && target) {
    const body = state.bodies.find((b) => b.id === here.bodyId)!;
    order('patrol', 'Devriye', `Buradan s${target.sector} arasında devriye`, { sector: Math.min(body.sectors.length - 1, Math.floor(here.angle * body.sectors.length)), sector2: target.sector });
  }
  panel.appendChild(el('h4', undefined, `Araçlar (${list.length})`));
  const pane = panel.appendChild(el('div', 'ep-pane'));
  pane.dataset.role = 'vp-fleet';
  if (!list.length) pane.appendChild(el('p', 'hint', 'Aracınız yok. Üretim sekmesinden üretin (tesis + malzeme gerekir).'));
  for (const u of list.slice(0, 40)) {
    const v = u.vehicle!;
    const b = book?.blueprints.find((x) => x.id === v.bp && x.rev === v.rev);
    const body = state.bodies.find((x) => x.id === u.bodyId)!;
    const s = figuresOf(body, v);
    const r = pane.appendChild(el('div', 'lp-job vp-unit'));
    r.dataset.unit = String(u.id);
    const on = ui.sel.includes(u.id);
    const cb = btn(on ? '☑' : '☐', `#${u.id} ${on ? 'seçimden çıkar' : 'seç'}`, () => {
      ui.sel = on ? ui.sel.filter((x) => x !== u.id) : [...ui.sel, u.id];
      c.rerender();
    }, r);
    cb.dataset.role = 'vp-check';
    cb.setAttribute('aria-pressed', String(on));
    const sec = Math.min(body.sectors.length - 1, Math.floor(u.angle * body.sectors.length));
    r.appendChild(el('span', 'vp-name', `${b?.name ?? 'Araç'} r${v.rev} #${u.id} · ${CLASS_LABEL[v.look.cls]} · s${sec} · ${v.retrofit ? 'güncelleniyor' : u.status === 'stalled' ? `mahsur (${u.stallReason})` : (TASK_LABEL[v.task.kind] ?? v.task.kind)}${u.layer === 'atmosphere' ? ` · ${u.altitudeKm.toLocaleString('tr-TR')} km yüksekte` : ''}${v.cargo ? ` · ${cargoText(v)}` : ''}${v.haulT ? ` · ${v.haulT} t yük` : ''}${v.lock ? ' · size ayrılmış' : ''}`));
    const gs = r.appendChild(el('span', 'vp-gauges'));
    gauge(gs, 'Yakıt', v.fuel, s.fuelCap, `${v.fuel}/${s.fuelCap} · ${rangeNow(u, body)} km`);
    gauge(gs, 'Güç', v.power, AUX_POWER_KWH, `${v.power}/${AUX_POWER_KWH} kWh`);
    if (s.lifeCap) gauge(gs, 'Yaşam', v.life, s.lifeCap, `${v.life}/${s.lifeCap} sa`);
    gauge(gs, 'Durum', v.condition, 1000, `‰${v.condition}`);
    // What it was really built of, against what the design promises at base quality.
    if (v.look.q || v.look.mats) {
      const base = b ? (v.look.fig ? designOn(b, body, undefined, loadT(v)) : designStats(b)) : s;
      const diff = [s.speedKmh !== base.speedKmh ? `hız ${s.speedKmh} (tasarım ${base.speedKmh})` : '', s.rangeKm !== base.rangeKm ? `menzil ${s.rangeKm} (${base.rangeKm}) km` : '', s.strength !== base.strength ? `dayanım ${PCT(s.strength)} (${PCT(base.strength)})` : ''].filter(Boolean).join(', ');
      const made = [Object.values(v.look.mats ?? {}).length ? [...new Set(Object.values(v.look.mats!))].map((m) => MATERIAL_LABEL[m]).join(' + ') : '', qualityText(v.look.q)].filter(Boolean).join(' · ');
      if (made || diff) r.appendChild(el('span', 'hint vp-made', `Gerçekleşen: ${[made, diff].filter(Boolean).join(' → ')}`)).dataset.role = 'vp-made';
    }
    if (v.warn) r.appendChild(el('span', 'hint vp-warn', `⚠ ${v.warn}`)).dataset.role = 'vp-warn';
    // F6.3-02: telemetry and, for a parked vehicle, why it waits and what would open new targets.
    if (v.log) r.appendChild(el('span', 'hint vp-log', `${v.km.toLocaleString('tr-TR')} km · haritalanan ${v.log.mapped} · ölçülen ${v.log.assayed} · ikmal seferi ${v.log.trips}${v.log.hauled ? ` · taşınan ${v.log.hauled.toLocaleString('tr-TR')} t` : ''}${v.log.stuckH ? ` · mahsur ${v.log.stuckH} sa` : ''}`)).dataset.role = 'vp-log';
    if (v.task.kind === 'idle' && u.status !== 'moving' && !v.retrofit) {
      const adv = rangeAdvice(state, u);
      const carrier = s.holdT > 0;
      const why = adv?.text ?? v.why ?? (carrier ? (v.lock ? 'size ayrılmış: otomatik yük almaz' : null) : exploreTarget(state, u, true).reason || null);
      if (why) r.appendChild(el('span', 'hint vp-why', `Neden bekliyor: ${why}`)).dataset.role = 'vp-why';
      const at = adv ? (adv.depot ?? adv.step) : null;
      if (adv && at !== null) {
        const cmds = [...adv.gridPath.map((x) => ({ type: 'build' as const, bodyId: body.id, sector: x, building: 'pylon' as const })), { type: 'build' as const, bodyId: body.id, sector: at, building: 'storage' as const }];
        btn('İleri depo kur', `s${at} sektörüne depo${adv.gridPath.length ? ` (+${adv.gridPath.length} şebeke düğümü)` : ''} siparişi ver`, () => {
          for (const cmd of cmds) c.submit({ issuer: viewer, cmd });
          c.rerender();
        }, r).dataset.role = 'vp-forward-depot';
      }
    }
    // ARAÇ-TASARIM-3: a vehicle that waits for fuel in the field: the nearest free carrier brings it (the same order as any other).
    if (wantsSupply(state, u)) {
      const run = (x: Unit): VehicleCommand => ({ type: 'vehicle', op: 'order', unitIds: [x.id], task: 'supply', target: u.id });
      const free = list.filter((x) => x.id !== u.id && x.bodyId === u.bodyId && !x.vehicle!.retrofit && x.vehicle!.task.kind !== 'supply' && figuresOf(body, x.vehicle!).holdT);
      const tries = free.map((x) => ({ x, why: vehicleCheck(state, viewer, run(x)) })).sort((a, z) => Number(!!a.why) - Number(!!z.why) || Math.abs(turnDiff(a.x.angle, u.angle)) - Math.abs(turnDiff(z.x.angle, u.angle)));
      const pick = tries[0];
      btn('İkmal gönder', pick && !pick.why ? `#${pick.x.id} taşıyıcısı #${u.id} için yakıt, batarya veya biyokütle götürür` : `#${u.id} için ikmal aracı gönder`, () => {
        if (pick) send(run(pick.x));
        c.rerender();
      }, r, pick ? pick.why : 'boşta taşıma aracı yok (yük bölmeli bir tasarım üretin)').dataset.role = 'vp-supply';
    }
    btn('', `#${u.id} odakla`, () => c.focus(u.id), r).textContent = '⌖';
    btn('Seç', `#${u.id} haritada seç`, () => c.select(u.id), r).dataset.role = 'vp-select';
  }
  if (list.length > 40) pane.appendChild(el('p', 'hint', `+${list.length - 40} araç daha`));
  // Groups.
  const gbar = panel.appendChild(el('div', 'lp-row vp-row'));
  const gcmd: VehicleCommand = { type: 'vehicle', op: 'group', action: 'create', unitIds: ids };
  btn('Grup kur', 'Seçili araçlardan grup kur (tek fiziksel sınıf)', () => send(gcmd), gbar, ids.length ? vehicleCheck(state, viewer, gcmd) : 'araç seçilmedi').dataset.role = 'vp-group-create';
  btn('Seçimi temizle', 'Seçimi temizle', () => {
    ui.sel = [];
    c.rerender();
  }, gbar, ids.length ? null : 'seçim yok');
  const groups = book?.groups ?? [];
  if (groups.length) {
    panel.appendChild(el('h4', undefined, `Gruplar (${groups.length})`));
    const gp = panel.appendChild(el('div', 'ep-pane'));
    gp.dataset.role = 'vp-groups';
    for (const g of groups) {
      const s = groupStatus(state, g.members);
      const r = gp.appendChild(el('div', 'lp-job'));
      r.dataset.group = String(g.id);
      r.appendChild(el('span', undefined, `${g.name} · ${CLASS_LABEL[g.cls]} · ${s.count} araç · en zayıf menzil ${s.minRangeKm} km${s.lowFuel ? ` · ${s.lowFuel} araç yakıtı az` : ''}`));
      btn('Seç', `${g.name} üyelerini seç`, () => {
        ui.sel = [...g.members];
        c.rerender();
      }, r).dataset.role = 'vp-group-select';
      btn('Dağıt', `${g.name} grubunu dağıt`, () => send({ type: 'vehicle', op: 'group', action: 'disband', groupId: g.id }), r).dataset.role = 'vp-group-disband';
    }
  }
}
