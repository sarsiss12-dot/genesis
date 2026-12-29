/**
 * ARAÇ-TASARIM-2: the advanced design screen (2.5D, DOM and one canvas). A large vehicle in the middle, parts on the left,
 * figures on the right when asked for, and what can be done with the chosen part below. It edits the same sheet as the simple
 * screen (designEdit.ts) through the same steps, so both can be left and entered at any time; the host checks what is saved.
 *
 * One finger or the mouse on a part moves it, on the empty ground moves the view; two fingers move and zoom the view and
 * give up a part's drag that had begun. The vehicle is drawn as it will be on the map (vehicleArt.ts).
 */
import { homeColony } from '../sim/life';
import { estimate, rawBill } from '../sim/design';
import { FORMS, MAT_SLOTS, MATS, mountOf, NOMINAL, qualityMix } from '../sim/designCore';
import { MATERIAL_LABEL } from '../sim/economy';
import { ORNAMENT, ORNAMENTS, PIECE_MAX, pieceBox, sizeOf, skinOf, SPOT_LABEL, workOf, type Trouble } from '../sim/pieces';
import { TECH } from '../sim/research';
import { designOf } from '../sim/speciesRules';
import type { DesignPiece, GameState, Material, MountSpot, PoliticalState, VehicleSlot } from '../sim/types';
import { VEHICLE_SLOTS } from '../sim/types';
import { classLock, designTroubles, PART, partName, PARTS, SLOT_LABEL, styleOf, vehicleCheck } from '../sim/vehicles';
import { add, canMove, canTurn, commandOf, cycleSymmetry, duplicate, flip, lay, moveTo, nudge, partner, pieceAt, put, remove, resetPlaces, same, setForm, setMat, sheetLook, sheetOf, sizeTo, step, swap, turnTo, type Past, type Sel, type Sheet } from './designEdit';
import { fitText, idleText, qualityText, rawText, spaceText, statsLine } from './designText';
import { morphChildren } from './morph';
import { drawVehicleLocal, frameOf, reachOf } from './vehicleArt';
import type { VehicleCtx } from './vehiclePanel';

type Tab = VehicleSlot | 'deco';
const TAB_LABEL: Record<Tab, string> = { ...SLOT_LABEL, power: 'Güç', tank: 'Depo', sensor: 'Algı', life: 'Yaşam', deco: 'Süs' };
const REQUIRED: ReadonlySet<Sel> = new Set<Sel>(['hull', 'drive', 'power', 'tank']);
const SYM_LABEL = { across: 'karşı yan', along: 'ön-arka' } as const;
/** Fingers: half of the least touch size of a part, how far a tap may slip, and the reach of a handle. */
const [TOUCH, SLIP, GRIP] = [17, 7, 20];
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
interface View {
  /** Screen height unit of the vehicle, and its middle on the canvas. */
  h: number;
  x: number;
  y: number;
}
interface Drag {
  kind: 'move' | 'turn' | 'size' | 'pan' | 'hold';
  sel: Sel | null;
  from: Sheet;
  x: number;
  y: number;
  /** Position, turn and size the part had. */
  was: DesignPiece | null;
  view: { x: number; y: number };
  moved: boolean;
}

export class DesignEditor {
  private root: HTMLElement | null = null;
  private top!: HTMLElement;
  private cats!: HTMLElement;
  private parts!: HTMLElement;
  private info!: HTMLElement;
  private tools!: HTMLElement;
  private note!: HTMLElement;
  private stage!: HTMLElement;
  private cv!: HTMLCanvasElement;
  private c!: VehicleCtx;
  private seed = 0;
  private sel: Sel | null = null;
  private tab: Tab = 'hull';
  private stats = false;
  private play = false;
  private zoom = 1;
  private pan = { x: 0, y: 0 };
  private size = { w: 0, h: 0 };
  /** The sheet under a finger that is not put down yet. */
  private live: Sheet | null = null;
  private drag: Drag | null = null;
  private fingers = new Map<number, { x: number; y: number }>();
  private pinch: { d: number; x: number; y: number } | null = null;
  private msg = '';
  private before: { sheet: Sheet; past: Past; name: string; shown: Sheet } | null = null;
  private frame = 0;
  private hour = -1;
  private beat: ReturnType<typeof setInterval> | null = null;
  private watch: ResizeObserver | null = null;
  private pics = new Map<string, string>();
  private stay = false;
  /** A part being drawn out of the list; `drop` ends it and puts everything back. */
  private pulling: { out: boolean; drop: () => void } | null = null;
  /** Width of the figures lying over the stage (small screens). */
  private cover = 0;

  get isOpen(): boolean {
    return this.root !== null;
  }
  private get state(): GameState {
    return this.c.live?.() ?? this.c.state;
  }
  private get me(): PoliticalState {
    return this.state.states.find((x) => x.id === this.c.viewer)!;
  }
  private get sheet(): Sheet {
    return this.live ?? sheetOf(this.c.ui);
  }

  open(c: VehicleCtx, seed: number): void {
    if (this.root) this.shut();
    this.c = c;
    this.seed = seed;
    const sheet = sheetOf(c.ui);
    // From here on every place and form is written out, so moving one part leaves the others where the people put them.
    const look = sheetLook(this.state, this.me, sheet, seed);
    const shown: Sheet = { ...sheet, place: sheet.place ?? (look.place ? structuredClone(look.place) : null), forms: sheet.forms ?? { ...look.forms } };
    this.before = { sheet, past: structuredClone(c.ui.past), name: c.ui.name, shown };
    lay(c.ui, shown);
    this.sel = null;
    this.live = null;
    this.drag = null;
    this.fingers.clear();
    this.pinch = null;
    this.msg = '';
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.play = false;
    this.stats = innerWidth >= 1000;
    this.build();
    this.refresh();
  }

  /** `keep`: go back to the simple screen with what was made; else as it was before. */
  close(keep: boolean): void {
    if (!this.root || !this.before) return;
    const { sheet, past, name, shown } = this.before;
    if (!keep || same(sheetOf(this.c.ui), shown)) {
      lay(this.c.ui, sheet);
      this.c.ui.past = past;
      if (!keep) this.c.ui.name = name;
    }
    this.shut();
    this.c.rerender();
  }
  private shut(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.watch?.disconnect();
    removeEventListener('keydown', this.onKey, true);
    removeEventListener('blur', this.letGo);
    document.removeEventListener('visibilitychange', this.letGo);
    this.letGo();
    this.root?.remove();
    this.root = null;
    this.before = null;
    this.live = null;
    delete document.body.dataset.designing;
  }

  // ------------------------------------------------------------------ the page

  private build(): void {
    const root = el('div', 'dz');
    root.id = 'design-editor';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Gelişmiş araç tasarımı');
    this.top = root.appendChild(el('div', 'dz-top'));
    const mid = root.appendChild(el('div', 'dz-mid'));
    this.cats = mid.appendChild(el('div', 'dz-cats'));
    this.cats.setAttribute('role', 'tablist');
    this.cats.setAttribute('aria-label', 'Parça türleri');
    this.parts = mid.appendChild(el('div', 'dz-parts'));
    this.parts.dataset.role = 'dz-parts';
    this.stage = mid.appendChild(el('div', 'dz-stage'));
    this.cv = this.stage.appendChild(el('canvas'));
    this.cv.dataset.role = 'dz-canvas';
    this.cv.setAttribute('aria-label', 'Araç: parçaya dokunup sürükleyin, iki parmakla yakınlaştırın');
    this.btn(this.stage, 'dz-fit', '⛶', 'Görünümü araca sığdır', () => this.home());
    this.note = this.stage.appendChild(el('div', 'dz-note'));
    this.note.dataset.role = 'dz-note';
    this.note.setAttribute('role', 'status');
    this.info = mid.appendChild(el('div', 'dz-info'));
    this.info.dataset.role = 'dz-info';
    this.tools = root.appendChild(el('div', 'dz-tools'));
    this.tools.dataset.role = 'dz-tools';
    document.body.appendChild(root);
    document.body.dataset.designing = '1';
    this.root = root;
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => this.down(e));
    cv.addEventListener('pointermove', (e) => this.move(e));
    cv.addEventListener('pointerup', (e) => this.up(e, false));
    cv.addEventListener('pointercancel', (e) => this.up(e, true));
    // A capture taken away without a word (another app, a system gesture) ends the gesture like a cancel does.
    cv.addEventListener('lostpointercapture', (e) => this.up(e, true));
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    // A part drawn out of the list is ours: without this Chromium counts it as a flick and swallows the next tap (KI-0075).
    this.parts.addEventListener('touchmove', (e) => { if (this.pulling?.out && e.cancelable) e.preventDefault(); }, { passive: false });
    addEventListener('blur', this.letGo);
    document.addEventListener('visibilitychange', this.letGo);
    cv.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomAt(Math.exp(-e.deltaY * 0.0015), this.at(e));
        this.draw();
      },
      { passive: false },
    );
    addEventListener('keydown', this.onKey, true);
    this.watch = new ResizeObserver(() => this.fit());
    this.watch.observe(this.stage);
    // The figures follow the stock (its quality moves hour by hour); nothing else is drawn anew by itself.
    this.beat = setInterval(() => {
      if (Math.floor(this.state.tick / 60) !== this.hour && !this.drag && !this.busy()) this.refresh();
    }, 1000);
    this.fit();
  }
  /** A field in use is never rebuilt under the hand. */
  private busy(): boolean {
    const a = document.activeElement;
    return !!a && !!this.root?.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'SELECT');
  }

  private fit(): void {
    const [w, h] = [this.stage.clientWidth, this.stage.clientHeight];
    if (!w || !h) return;
    const z = this.stage.getBoundingClientRect().width / w || 1;
    const res = Math.min(2, (globalThis.devicePixelRatio || 1) * z);
    this.size = { w, h };
    this.cv.width = Math.round(w * res);
    this.cv.height = Math.round(h * res);
    this.draw();
  }

  private btn(parent: HTMLElement, role: string, label: string, aria: string, fn: () => void, block: string | null = null): HTMLButtonElement {
    const b = parent.appendChild(el('button', undefined, label));
    b.dataset.role = role;
    b.setAttribute('aria-label', block ? `${aria} — ${block}` : aria);
    b.title = block ?? aria;
    b.disabled = !!block;
    b.onclick = fn;
    return b;
  }
  private say(text: string): void {
    this.msg = text;
    this.showNote();
  }

  /** One finished step: into the history, and everything redrawn. */
  private commit(next: Sheet, from?: Sheet): void {
    this.live = null;
    this.msg = '';
    put(this.c.ui, next, from);
    if (typeof this.sel === 'number' && !next.pieces.some((p) => p.n === this.sel)) this.sel = null;
    this.refresh();
  }
  private walk(dir: 'back' | 'ahead'): void {
    if (!step(this.c.ui, dir)) return;
    if (this.sel !== null && !pieceAt(this.sheet, this.sel) && this.sel !== 'hull') this.sel = null;
    this.msg = '';
    this.refresh();
  }

  private refresh(): void {
    if (!this.root) return;
    this.hour = Math.floor(this.state.tick / 60);
    const s = this.sheet;
    const bad = this.troubles(s);
    this.patch(this.top, (p) => this.fillTop(p, s, bad));
    this.patch(this.cats, (p) => this.fillCats(p, s));
    this.patch(this.parts, (p) => this.fillParts(p, s));
    this.patch(this.tools, (p) => this.fillTools(p, s));
    this.info.classList.toggle('hidden', !this.stats);
    // On a small screen the figures lie over the stage: the vehicle keeps its size and moves aside.
    this.cover = this.stats && innerWidth < 1000 ? this.info.offsetWidth : 0;
    if (this.stats) this.patch(this.info, (p) => this.fillInfo(p, s, bad));
    this.draw();
  }
  private patch(at: HTMLElement, fill: (p: HTMLElement) => void): void {
    const p = at.cloneNode(false) as HTMLElement;
    fill(p);
    morphChildren(at, p);
  }
  private troubles(s: Sheet): Trouble[] {
    const st = this.me;
    return designTroubles(this.state, st, { cls: s.cls, style: styleOf(st), parts: s.parts, mats: s.mats, place: s.place ?? undefined, pieces: s.pieces });
  }

  private fillTop(p: HTMLElement, s: Sheet, bad: Trouble[]): void {
    const { ui } = this.c;
    this.btn(p, 'dz-cancel', '✕', 'Vazgeç: değişiklikleri bırak ve basit ekrana dön', () => this.close(false));
    this.btn(p, 'dz-undo', '↶', 'Geri al (Ctrl+Z)', () => this.walk('back'), ui.past.back.length ? null : 'geri alınacak adım yok');
    this.btn(p, 'dz-redo', '↷', 'Yinele (Ctrl+Y)', () => this.walk('ahead'), ui.past.ahead.length ? null : 'yinelenecek adım yok');
    const name = p.appendChild(el('input'));
    name.type = 'text';
    name.maxLength = 40;
    name.value = ui.name;
    name.placeholder = 'Tasarım adı';
    name.dataset.role = 'dz-name';
    name.setAttribute('aria-label', 'Tasarım adı');
    name.oninput = () => {
      ui.name = name.isConnected ? name.value : this.root!.querySelector<HTMLInputElement>('[data-role="dz-name"]')!.value;
    };
    name.onchange = () => this.refresh();
    const n = p.appendChild(el('span', s.pieces.length >= PIECE_MAX ? 'dz-count full' : 'dz-count', `Ek parça ${s.pieces.length}/${PIECE_MAX}`));
    n.dataset.role = 'dz-count';
    n.title = `Bir tasarım en çok ${PIECE_MAX} ek parça taşır`;
    this.btn(p, 'dz-play', this.play ? '❚❚' : '▶', this.play ? 'Hareketi durdur' : 'Hareket halinde göster', () => {
      this.play = !this.play;
      this.refresh();
    }).setAttribute('aria-pressed', String(this.play));
    const info = this.btn(p, 'dz-stats', bad.length ? `⚠ ${bad.length}` : 'ⓘ', 'Değerler, maliyet ve uyarılar', () => {
      this.stats = !this.stats;
      this.refresh();
    });
    info.setAttribute('aria-expanded', String(this.stats));
    info.classList.toggle('bad', bad.length > 0);
    this.btn(p, 'dz-save', bad.length ? 'Taslak' : 'Kaydet', bad.length ? 'Taslak olarak kaydet: eksiği var, üretilemez' : 'Tasarımı kaydet', () => this.save());
    this.btn(p, 'dz-done', '✓', 'Tamam: değişikliklerle basit ekrana dön', () => this.close(true)).classList.add('main');
  }
  private save(): void {
    const { ui, viewer } = this.c;
    if (!ui.name.trim()) {
      this.say('Kaydetmek için bir ad yazın.');
      this.root!.querySelector<HTMLInputElement>('[data-role="dz-name"]')!.focus();
      return;
    }
    const s = sheetOf(ui);
    const cmd = commandOf(s, ui.name, ui.editing, this.troubles(s).length > 0);
    const why = vehicleCheck(this.state, viewer, cmd);
    if (why) return this.say(`Kaydedilemedi: ${why}`);
    this.c.submit({ issuer: viewer, cmd });
    ui.editing = null;
    ui.name = '';
    this.close(true);
  }

  private fillCats(p: HTMLElement, s: Sheet): void {
    const style = styleOf(this.me);
    for (const t of [...VEHICLE_SLOTS, 'deco'] as Tab[]) {
      if (t !== 'deco' && !PARTS.some((q) => q.slot === t && q.style === style && q.classes.includes(s.cls))) continue;
      const b = this.btn(p, `dz-tab-${t}`, TAB_LABEL[t], `${TAB_LABEL[t]} parçaları`, () => {
        this.tab = t;
        this.refresh();
        this.parts.scrollTop = 0;
      });
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(this.tab === t));
      b.classList.toggle('active', this.tab === t);
    }
  }
  private fillParts(p: HTMLElement, s: Sheet): void {
    const st = this.me;
    const style = styleOf(st);
    const chem = designOf(this.state, st.id).biochem;
    const list: { id: string; name: string; tech: string | undefined; slot: VehicleSlot | null }[] =
      this.tab === 'deco'
        ? ORNAMENTS.filter((o) => (!o.style || o.style === style) && (!o.classes || o.classes.includes(s.cls)) && (!o.base || o.base.includes(chem))).map((o) => ({ id: o.id, name: o.name, tech: o.tech, slot: null }))
        : PARTS.filter((q) => q.slot === this.tab && q.style === style && q.classes.includes(s.cls)).map((q) => ({ id: q.id, name: q.name, tech: q.tech ?? undefined, slot: q.slot }));
    for (const it of list) {
      const lock = it.tech && !st.research?.done.includes(it.tech) ? TECH.get(it.tech)!.name : null;
      const row = p.appendChild(el('div', 'dz-row'));
      const on = it.slot !== null && s.parts[it.slot] === it.id;
      const b = row.appendChild(el('button', on ? 'dz-part on' : 'dz-part'));
      b.dataset.part = it.id;
      b.setAttribute('aria-label', `${it.name}${lock ? ` — kilitli (${lock})` : on ? ' — takılı' : it.slot ? ': tak' : ': ekle (yalnız görünüş; malzemesi ve kütlesi vardır)'}`);
      b.title = lock ? `Araştırma gerekli: ${lock}` : it.name;
      const img = b.appendChild(el('img'));
      img.src = this.picture(it.id, s);
      img.alt = '';
      img.draggable = false;
      b.appendChild(el('span', undefined, `${lock ? '🔒 ' : ''}${it.name}`));
      b.onclick = () => {
        if (this.stay) return void (this.stay = false);
        this.take(it.id);
      };
      b.onpointerdown = (e) => this.pull(e, it.id);
      if (it.slot && workOf(it.id)) this.btn(row, `dz-add-${it.id}`, '+', `${it.name}: ek parça olarak ekle (bedeli ve işi bir parça daha)`, () => this.addOne(it.id), s.pieces.length >= PIECE_MAX ? 'parça bütçesi doldu' : null).classList.add('dz-plus');
    }
  }
  /** A tap in the list: into its slot, or one more ornament. */
  private take(id: string): void {
    const slot = PART.get(id)?.slot;
    if (!slot) return this.addOne(id);
    this.sel = slot;
    this.commit(swap(this.sheet, styleOf(this.me), slot, id));
  }
  private addOne(id: string, at?: { x: number; y: number }): void {
    const r = add(this.sheet, id, at);
    if (!r) return this.say(`Parça bütçesi doldu: en çok ${PIECE_MAX} ek parça.`);
    this.sel = r.sel;
    this.commit(r.sheet);
  }
  /** Drag a part out of the list sideways (up and down scrolls the list) and let it go on the vehicle. */
  private pull(e: PointerEvent, id: string): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const start = { x: e.clientX, y: e.clientY };
    const slot = PART.get(id)?.slot;
    // The first shield or sensor of a vehicle goes into its slot; further ones are pieces.
    const piece = ORNAMENT.has(id) || (!!workOf(id) && !!slot && !!this.sheet.parts[slot]);
    const from = this.sheet;
    this.pulling?.drop();
    const had = this.sel;
    const hand = { out: false, drop: () => finish(false) };
    const over = (ev: PointerEvent) => {
      const r = this.cv.getBoundingClientRect();
      return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
    };
    const moving = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - start.x;
      if (!hand.out && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(ev.clientY - start.y)) hand.out = true;
      if (!hand.out) return;
      this.live = null;
      if (over(ev)) {
        const made = piece ? add(from, id, this.toBody(this.at(ev))) : null;
        if (made) {
          this.live = made.sheet;
          this.sel = made.sel;
        } else if (piece) this.say(`Parça bütçesi doldu: en çok ${PIECE_MAX} ek parça.`);
        else this.live = swap(from, styleOf(this.me), slot!, id);
      }
      this.draw();
    };
    const finish = (keep: boolean) => {
      removeEventListener('pointermove', moving);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      this.pulling = null;
      if (!hand.out) return;
      const next = this.live;
      this.live = null;
      if (next && keep) {
        if (!piece) this.sel = slot!;
        this.commit(next, from);
      } else {
        this.sel = had;
        this.refresh();
      }
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      // The click that may follow a drag is not a tap on the list.
      if (hand.out) {
        this.stay = true;
        setTimeout(() => (this.stay = false), 60);
      }
      finish(ev.type === 'pointerup');
    };
    this.pulling = hand;
    addEventListener('pointermove', moving);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }

  private fillTools(p: HTMLElement, s: Sheet): void {
    const sel = this.sel;
    const it = sel === null ? null : pieceAt(s, sel);
    const part = sel === null ? undefined : typeof sel === 'number' ? it?.part : s.parts[sel];
    if (sel === null || !part) {
      p.appendChild(el('span', 'dz-what', 'Parçaya dokunun; sürükleyin, döndürün, büyütün.'));
      this.btn(p, 'dz-reset', 'Yeniden yerleştir', 'Elle yerleşimi, biçimleri ve ek parçaları kaldır; ırkın kendi düzenine dön (geri alınabilir)', () => this.commit(resetPlaces(s)));
      return;
    }
    const turn = canTurn(s, sel);
    const what = p.appendChild(el('span', 'dz-what', `${partName(part)}${it ? ` · ${SPOT_LABEL[it.on]} · ${it.rot}° · %${Math.round(it.scale / 10)}` : ''}`));
    what.dataset.role = 'dz-what';
    const no = 'bu parça gövdenin içinde: yerinden oynamaz';
    const go = (f: () => Sheet) => () => this.commit(f());
    this.btn(p, 'dz-left', '⟲', 'Sola döndür', go(() => turnTo(s, sel, it!.rot + 15)), turn ? null : no);
    this.btn(p, 'dz-right', '⟳', 'Sağa döndür', go(() => turnTo(s, sel, it!.rot - 15)), turn ? null : no);
    this.btn(p, 'dz-less', '−', 'Küçült', go(() => sizeTo(s, sel, it!.scale - 100)), it ? null : no);
    this.btn(p, 'dz-more', '+', 'Büyüt (yalnız görünüş: değerler parçadan gelir)', go(() => sizeTo(s, sel, it!.scale + 100)), it ? null : no);
    this.btn(p, 'dz-flip', '⇋', 'Aynala', go(() => flip(s, sel)), it ? null : no);
    const pair = partner(s, sel);
    const twinnable = !!it && !!sizeOf(part);
    this.btn(p, 'dz-sym', `Simetri: ${pair ? SYM_LABEL[pair.how] : 'yok'}`, 'Simetri: yok, karşı yan, ön-arka. Çift, iki parça bedeli öder', () => {
      const next = cycleSymmetry(s, sel);
      if (same(next, s)) return this.say(s.pieces.length >= PIECE_MAX ? `Parça bütçesi doldu: en çok ${PIECE_MAX} ek parça.` : 'Burada simetri eşi yer bulamıyor.');
      if (typeof sel === 'number' && !next.pieces.some((x) => x.n === sel)) this.sel = null;
      this.commit(next);
    }, twinnable ? null : 'bu parçanın eşi olmaz').classList.toggle('active', !!pair);
    this.btn(p, 'dz-copy', '⧉', 'Çoğalt', () => {
      const r = duplicate(s, sel);
      if (!r) return this.say(`Parça bütçesi doldu: en çok ${PIECE_MAX} ek parça.`);
      this.sel = r.sel;
      this.commit(r.sheet);
    }, twinnable ? null : 'bu parçadan bir tane olur');
    const slot = typeof sel === 'number' ? null : sel;
    this.btn(p, 'dz-del', '🗑', 'Sil', () => {
      const next = slot ? swap(s, styleOf(this.me), slot, null) : remove(s, sel);
      this.sel = null;
      this.commit(next);
    }, slot && REQUIRED.has(slot) ? 'araç bu parça olmadan yürümez: listeden başkasını seçin' : null);
    const names = typeof sel === 'number' ? undefined : FORMS[part];
    if (names && typeof sel !== 'number') {
      const now = s.forms?.[sel] ?? 0;
      this.btn(p, 'dz-form', `Biçim: ${now ? (names[now - 1] ?? '') : 'yalın'}`, 'Sonraki biçim (yalnız görünüş)', go(() => setForm(s, sel, (now + 1) % (names.length + 1), s.forms ?? undefined)));
    }
    this.classes(p, s, sel, part);
  }
  /** The material class of a carrying part. */
  private classes(p: HTMLElement, s: Sheet, sel: Sel, part: string): void {
    const st = this.me;
    const style = styleOf(st);
    const def = PART.get(part);
    const own = MATS[style].own;
    if (!def?.cost[own] || !(MAT_SLOTS as readonly string[]).includes(def.slot)) return;
    const pick = p.appendChild(el('select'));
    pick.dataset.role = 'dz-mat';
    pick.setAttribute('aria-label', `${def.name} malzemesi`);
    const now = (typeof sel === 'number' ? s.pieces.find((x) => x.n === sel)?.mat : s.mats[sel]) ?? own;
    for (const m of Object.keys(MATS[style].classes) as Material[]) {
      const o = pick.appendChild(el('option', undefined, `${MATERIAL_LABEL[m]}${m !== own && classLock(st, m) ? ' — kilitli' : ''}`));
      o.value = m;
      o.selected = m === now;
    }
    pick.onchange = (e) => {
      const v = (e.target as HTMLSelectElement).value as Material;
      (e.target as HTMLSelectElement).blur();
      this.commit(setMat(this.sheet, style, sel, v));
    };
  }

  private fillInfo(p: HTMLElement, s: Sheet, bad: Trouble[]): void {
    const st = this.me;
    const col = homeColony(this.state, st) ?? null;
    const build = { parts: s.parts, style: styleOf(st), ...(Object.keys(s.mats).length ? { mats: s.mats } : {}), ...(s.pieces.length ? { pieces: s.pieces } : {}) };
    const home = col ? (this.state.bodies.find((b) => b.id === col.bodyId) ?? null) : null;
    const est = estimate(col, build, home);
    const craft = s.cls === 'space' ? spaceText(this.state, build, home) : null;
    const suits = craft ? { ok: craft.ok, text: craft.fit } : fitText(est, s.cls, home);
    if (bad.length) {
      const ul = p.appendChild(el('ul', 'dz-bad'));
      ul.dataset.role = 'dz-issues';
      for (const t of bad) {
        const b = ul.appendChild(el('li')).appendChild(el('button', undefined, t.text));
        b.onclick = () => {
          this.sel = t.at;
          this.refresh();
        };
      }
    } else p.appendChild(el('p', suits.ok === false ? 'dz-warn' : 'dz-ok', craft ? '✓ Uzay ekranında üretilebilir.' : suits.ok === false ? 'Parçalar geçerli; bu gezegende üretilmez.' : '✓ Üretilebilir.')).dataset.role = 'dz-ok';
    if (suits.text) {
      const f = p.appendChild(el('p', suits.ok === false ? 'dz-warn' : 'hint', suits.text));
      f.dataset.role = 'dz-flight';
      f.dataset.ok = String(suits.ok);
    }
    p.appendChild(el('p', undefined, craft ? `${craft.line} · ${craft.more}` : statsLine(est, s.cls, null))).dataset.role = 'dz-figures';
    const idle = craft ? '' : idleText(build, home);
    if (idle) p.appendChild(el('p', 'hint', idle)).dataset.role = 'dz-idle';
    const q = qualityText(col ? qualityMix(col, est.cost) : NOMINAL);
    p.appendChild(el('p', 'hint', q ? `Tahmin, şu anki stok kalitesiyle (${q}). Kesin değer malzeme ayrılınca yazılır.` : 'Stok kalitesi temel tarifte.'));
    const lack = col ? (Object.entries(est.cost) as [Material, number][]).filter(([m, v]) => (col.stock[m] ?? 0) < v).map(([m, v]) => `${MATERIAL_LABEL[m]} ${Math.floor(col.stock[m] ?? 0)}/${v}`) : [];
    if (lack.length) p.appendChild(el('p', 'hint', `Eksik (nihai emir üretir): ${lack.join(', ')}`)).dataset.role = 'dz-lack';
    const raw = rawText(rawBill(est.cost));
    if (raw) p.appendChild(el('p', 'hint', raw)).dataset.role = 'dz-raw';
    p.appendChild(el('p', 'hint', 'Süsler ve büyüklük görünüştür: süsün bedeli ve kütlesi vardır, değer katmaz.'));
  }

  // ------------------------------------------------------------------ the vehicle

  private view(s: Sheet): View {
    const look = sheetLook(this.state, this.me, s, this.seed);
    const r = reachOf(look, 100, true);
    const { w, h } = this.size;
    // A steady frame: room for pieces that stand out, and the same size while parts are moved.
    const k = Math.min((w - 12) / (r.side * 2), (h - 12) / (r.up + r.down));
    const aside = Math.min(this.cover / 2, Math.max(0, (w - frameOf(look, 100 * k).L) / 2 - 12));
    return { h: 100 * k * this.zoom, x: w / 2 - aside + this.pan.x, y: h / 2 + (((r.up - r.down) * k) / 2) * this.zoom + this.pan.y };
  }
  private look(s: Sheet) {
    return sheetLook(this.state, this.me, s, this.seed);
  }
  private frameNow(): { v: View; L: number; H: number; base: number } {
    // The view of the sheet a gesture began with: the ground does not move under a finger.
    const s = this.drag?.from ?? this.sheet;
    const v = this.view(s);
    const f = frameOf(this.look(s), v.h);
    return { v, L: f.L, H: f.H, base: f.baseY };
  }
  private toBody(p: { x: number; y: number }): { x: number; y: number } {
    const { v, L, H, base } = this.frameNow();
    return { x: ((p.x - v.x) / L) * 1000, y: ((base - (p.y - v.y)) / H) * 1000 };
  }
  private at(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const r = this.cv.getBoundingClientRect();
    const k = this.size.w / (r.width || 1);
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  }
  /** Where a body stands on the canvas: middle, half sizes and turn. */
  private spot(s: Sheet, sel: Sel): { x: number; y: number; w: number; h: number; a: number; far: boolean } | null {
    const p = pieceAt(s, sel);
    const size = p && (sizeOf(p.part) ?? mountOf(p.part));
    if (!p || !size) return null;
    const { v, L, H, base } = this.frameNow();
    const far = !!p.far;
    return { x: v.x + (L * p.x) / 1000 - (far ? H * 0.07 : 0), y: v.y + base - (H * p.y) / 1000 - (far ? H * 0.17 : 0), w: (((L * size.w) / 1000) * p.scale) / 2000, h: (((H * size.h) / 1000) * p.scale) / 2000, a: (-p.rot * Math.PI) / 180, far };
  }
  private handles(s: Sheet, sel: Sel): { turn: { x: number; y: number } | null; size: { x: number; y: number } } | null {
    const b = this.spot(s, sel);
    if (!b) return null;
    const out = (x: number, y: number) => ({ x: clampN(b.x + x * Math.cos(b.a) - y * Math.sin(b.a), 12, this.size.w - 12), y: clampN(b.y + x * Math.sin(b.a) + y * Math.cos(b.a), 12, this.size.h - 12) });
    return { turn: canTurn(s, sel) ? out(0, -b.h - 26) : null, size: out(b.w + 20, b.h + 20) };
  }
  private pickAt(s: Sheet, p: { x: number; y: number }): Sel | null {
    let best: Sel | null = null;
    let least = Infinity;
    for (const sel of [...VEHICLE_SLOTS.filter((k) => k !== 'hull'), ...s.pieces.map((x) => x.n)] as Sel[]) {
      const b = this.spot(s, sel);
      if (!b) continue;
      const [dx, dy] = [p.x - b.x, p.y - b.y];
      const x = Math.abs(dx * Math.cos(b.a) + dy * Math.sin(b.a));
      const y = Math.abs(-dx * Math.sin(b.a) + dy * Math.cos(b.a));
      if (x > Math.max(TOUCH, b.w) || y > Math.max(TOUCH, b.h)) continue;
      // The chosen one keeps the finger; then what is really under it, the small before the large, the near before the far.
      const rank = (sel === this.sel && x <= b.w + 6 && y <= b.h + 6 ? 0 : 1e6) + (x > b.w || y > b.h ? 4e6 : 0) + b.w * b.h * (b.far ? 8 : 1);
      if (rank < least) {
        best = sel;
        least = rank;
      }
    }
    if (best !== null) return best;
    const q = this.toBody(p);
    const skin = skinOf(s.parts.hull, q.x);
    return s.parts.hull && Math.abs(q.x) <= 500 && q.y >= skin.lo && q.y <= skin.hi + 40 ? 'hull' : null;
  }

  // ------------------------------------------------------------------ fingers

  /** Every finger is gone (another app, a call, the screen turned off, the page closed): what was under them goes back. */
  private letGo = (): void => {
    this.pulling?.drop();
    if (!this.fingers.size && !this.drag && !this.pinch) return;
    this.fingers.clear();
    this.pinch = this.drag = this.live = null;
    this.refresh();
  };

  private zoomAt(k: number, at: { x: number; y: number }): void {
    const old = this.view(this.sheet);
    const next = clampN(this.zoom * k, 0.6, 6);
    const f = next / this.zoom;
    this.zoom = next;
    const now = this.view(this.sheet);
    this.pan.x += at.x - (at.x - old.x) * f - now.x;
    this.pan.y += at.y - (at.y - old.y) * f - now.y;
    this.bound();
  }
  /** The vehicle never leaves the canvas altogether. */
  private bound(): void {
    const { w, h } = this.size;
    this.pan.x = clampN(this.pan.x, (-w / 2) * this.zoom, (w / 2) * this.zoom);
    this.pan.y = clampN(this.pan.y, (-h / 2) * this.zoom, (h / 2) * this.zoom);
  }
  private home(): void {
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.draw();
  }
  private down(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    // A field that was in use is done with.
    if (document.activeElement instanceof HTMLElement && this.root?.contains(document.activeElement)) document.activeElement.blur();
    try {
      this.cv.setPointerCapture(e.pointerId);
    } catch {
      // A pointer that is already gone.
    }
    const p = this.at(e);
    this.fingers.set(e.pointerId, p);
    if (this.fingers.size === 2) {
      // Two fingers are the view's: what one of them had begun to move goes back.
      this.live = null;
      this.drag = null;
      this.pinch = this.span();
      this.draw();
      return;
    }
    if (this.fingers.size > 2) return;
    // A single finger starts afresh, whatever an earlier one left.
    this.pinch = null;
    const s = this.sheet;
    const base = { from: s, x: p.x, y: p.y, view: { ...this.pan }, moved: false };
    if (this.sel !== null) {
      const h = this.handles(s, this.sel);
      const near = (q: { x: number; y: number } | null | undefined) => (q ? Math.hypot(q.x - p.x, q.y - p.y) : Infinity);
      const [t, z] = [near(h?.turn), near(h?.size)];
      if (Math.min(t, z) <= GRIP) {
        this.drag = { ...base, kind: t <= z ? 'turn' : 'size', sel: this.sel, was: pieceAt(s, this.sel) };
        return;
      }
    }
    const sel = this.pickAt(s, p);
    this.drag = { ...base, kind: sel !== null && sel !== 'hull' && canMove(s, sel) ? 'move' : 'pan', sel, was: sel === null ? null : pieceAt(s, sel) };
  }
  private span(): { d: number; x: number; y: number } {
    const [a, b] = [...this.fingers.values()];
    return { d: Math.max(8, Math.hypot(a!.x - b!.x, a!.y - b!.y)), x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
  }
  private move(e: PointerEvent): void {
    if (!this.fingers.has(e.pointerId)) return;
    const p = this.at(e);
    this.fingers.set(e.pointerId, p);
    if (this.pinch) {
      if (this.fingers.size < 2) return;
      const now = this.span();
      this.pan.x += now.x - this.pinch.x;
      this.pan.y += now.y - this.pinch.y;
      this.zoomAt(now.d / this.pinch.d, now);
      this.pinch = now;
      this.draw();
      return;
    }
    const d = this.drag;
    if (!d) return;
    const [dx, dy] = [p.x - d.x, p.y - d.y];
    if (!d.moved) {
      if (Math.hypot(dx, dy) < SLIP && (d.kind === 'move' || d.kind === 'pan')) return;
      d.moved = true;
      if (d.kind === 'move') this.sel = d.sel;
    }
    if (d.kind === 'pan') {
      this.pan = { x: d.view.x + dx, y: d.view.y + dy };
      this.bound();
    } else if (d.sel !== null && d.was) {
      if (d.kind === 'move') {
        const { L, H } = this.frameNow();
        this.live = moveTo(d.from, d.sel, d.was.x + (dx / L) * 1000, d.was.y - (dy / H) * 1000);
      } else {
        const b = this.spot(d.from, d.sel)!;
        if (d.kind === 'turn') this.live = turnTo(d.from, d.sel, Math.round((Math.atan2(b.x - p.x, b.y - p.y) * 180) / Math.PI / 5) * 5);
        else {
          const k = Math.hypot(p.x - b.x, p.y - b.y) / Math.max(10, Math.hypot(d.x - b.x, d.y - b.y));
          const v = Math.round((d.was.scale * k) / 10) * 10;
          this.live = sizeTo(d.from, d.sel, Math.abs(v - 1000) <= 30 ? 1000 : v);
        }
      }
    }
    this.draw();
  }
  private up(e: PointerEvent, lost: boolean): void {
    if (!this.fingers.delete(e.pointerId)) return;
    if (this.pinch) {
      // The finger that stays behind does not start to drag.
      if (!this.fingers.size) this.pinch = null;
      else if (this.fingers.size > 1) this.pinch = this.span();
      this.refresh();
      return;
    }
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    const next = this.live;
    this.live = null;
    if (lost) return this.refresh();
    if (!d.moved) {
      if (d.kind === 'move' || d.kind === 'pan') this.choose(d.sel);
      return;
    }
    if (next) this.commit(next, d.from);
    else this.refresh();
  }
  private choose(sel: Sel | null): void {
    this.sel = sel;
    this.msg = '';
    if (sel !== null) this.tab = typeof sel === 'number' ? (workOf(pieceAt(this.sheet, sel)?.part ?? '')?.slot ?? 'deco') : sel;
    this.refresh();
  }
  private onKey = (e: KeyboardEvent): void => {
    // The world behind has shortcuts of its own (speed, save, load): none of them while this screen is open.
    e.stopPropagation();
    if (this.busy()) {
      if (e.key === 'Escape') (document.activeElement as HTMLElement).blur();
      return;
    }
    const s = this.sheet;
    const sel = this.sel;
    const key = e.key.toLowerCase();
    const done = () => e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z' || key === 'y') {
        done();
        this.walk(key === 'y' || e.shiftKey ? 'ahead' : 'back');
      }
      return;
    }
    if (e.key === 'Escape') {
      done();
      if (this.drag) {
        this.drag = null;
        this.live = null;
        this.refresh();
      } else if (sel !== null) this.choose(null);
      else this.close(true);
      return;
    }
    if (sel === null || !pieceAt(s, sel)) return;
    const by = { arrowleft: [-20, 0], arrowright: [20, 0], arrowup: [0, 20], arrowdown: [0, -20] }[key];
    if (by) {
      done();
      this.commit(nudge(s, sel, by[0]!, by[1]!));
    } else if (key === 'r') {
      done();
      if (canTurn(s, sel)) this.commit(turnTo(s, sel, pieceAt(s, sel)!.rot + (e.shiftKey ? 15 : -15)));
    } else if ((key === 'delete' || key === 'backspace') && typeof sel === 'number') {
      done();
      this.commit(remove(s, sel));
    }
  };

  // ------------------------------------------------------------------ pictures

  private showNote(): void {
    const s = this.sheet;
    const mine = this.sel !== null && this.live ? this.troubles(s).filter((t) => t.at === this.sel && !/araştırma/.test(t.text)) : [];
    const text = mine[0]?.text ?? this.msg;
    this.note.textContent = text;
    this.note.classList.toggle('hidden', !text);
    this.note.classList.toggle('bad', mine.length > 0);
  }
  private draw(): void {
    if (!this.root || !this.size.w) return;
    this.paint(performance.now());
    this.showNote();
    if (this.play && !this.frame) {
      const loop = (t: number) => {
        this.frame = 0;
        if (!this.play || !this.root) return;
        this.paint(t);
        this.frame = requestAnimationFrame(loop);
      };
      this.frame = requestAnimationFrame(loop);
    }
  }
  private paint(now: number): void {
    const ctx = this.cv.getContext('2d');
    if (!ctx) return;
    const { w, h } = this.size;
    const res = this.cv.width / w;
    const s = this.sheet;
    const st = this.me;
    ctx.setTransform(res, 0, 0, res, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const { v, L, H, base } = this.frameNow();
    const biochem = this.state.species[st.speciesIndex]?.design.biochem;
    ctx.save();
    ctx.translate(v.x, v.y);
    drawVehicleLocal(ctx, this.look(s), v.h, { accent: st.color, phase: this.play ? now / 120 : 2, moving: this.play, ...(biochem ? { base: biochem } : {}) });
    ctx.restore();
    const line = (sel: Sel, colour: string, width: number, dash: number[] = []) => {
      const b = this.spot(s, sel);
      if (!b) return;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.strokeRect(-b.w - 3, -b.h - 3, b.w * 2 + 6, b.h * 2 + 6);
      ctx.restore();
    };
    // Where the part in hand may be fixed.
    const held = this.sel !== null && this.live ? pieceAt(s, this.sel) : null;
    const sides = held && typeof this.sel === 'number' ? (ORNAMENT.get(held.part)?.on ?? workOf(held.part)?.on ?? []) : [];
    if (sides.length) this.zones(ctx, s.parts.hull, sides, held!.on, { x: v.x, y: v.y + base, L, H });
    // What is wrong: red where it stands wrong, amber where only research is missing.
    const seen = new Set<Sel>();
    for (const t of this.troubles(s)) {
      if (seen.has(t.at)) continue;
      seen.add(t.at);
      line(t.at, /araştırma/.test(t.text) ? 'rgba(230,180,80,0.9)' : '#ff6b57', 2, [5, 3]);
    }
    if (this.sel === null) return;
    const pair = partner(s, this.sel);
    if (pair) line(pair.sel, 'rgba(140,210,255,0.8)', 1.5, [3, 3]);
    line(this.sel, '#ffe2a0', 2);
    if (this.live) return;
    const grips = this.handles(s, this.sel);
    if (!grips) return;
    const knob = (p: { x: number; y: number } | null, sign: string) => {
      if (!p) return;
      ctx.fillStyle = 'rgba(24,20,14,0.92)';
      ctx.strokeStyle = '#ffe2a0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe2a0';
      ctx.font = '14px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sign, p.x, p.y + 1);
    };
    knob(grips.turn, '⟳');
    knob(grips.size, '⤡');
  }
  private zones(ctx: CanvasRenderingContext2D, hull: string | undefined, sides: readonly MountSpot[], now: MountSpot, f: { x: number; y: number; L: number; H: number }): void {
    const X = (x: number) => f.x + (f.L * x) / 1000;
    const Y = (y: number) => f.y - (f.H * y) / 1000;
    const xs = Array.from({ length: 25 }, (_, i) => -480 + i * 40);
    ctx.save();
    ctx.lineCap = 'round';
    for (const on of sides) {
      ctx.strokeStyle = on === now ? 'rgba(130,255,170,0.95)' : 'rgba(130,255,170,0.4)';
      ctx.lineWidth = on === now ? 4 : 2.5;
      ctx.beginPath();
      if (on === 'nose' || on === 'tail') {
        const x = on === 'nose' ? 500 : -500;
        const k = skinOf(hull, x);
        ctx.moveTo(X(x), Y(k.lo - 60));
        ctx.lineTo(X(x), Y(k.hi + 60));
      } else if (on === 'side') {
        ctx.setLineDash([6, 6]);
        xs.forEach((x, i) => (i ? ctx.lineTo(X(x), Y(skinOf(hull, x).hi - 60)) : ctx.moveTo(X(x), Y(skinOf(hull, x).hi - 60))));
        [...xs].reverse().forEach((x) => ctx.lineTo(X(x), Y(skinOf(hull, x).lo + 60)));
        ctx.closePath();
      } else xs.forEach((x, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(x), Y(on === 'top' ? skinOf(hull, x).hi : skinOf(hull, x).lo)));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  /** A part as it looks on this people's body, close up. */
  private picture(id: string, s: Sheet): string {
    const st = this.me;
    const slot = PART.get(id)?.slot;
    const hull = slot === 'hull' ? id : s.parts.hull;
    const key = `${id}|${hull ?? ''}|${s.cls}|${this.seed}|${st.id}`;
    const old = this.pics.get(key);
    if (old) return old;
    const [w, h] = [64, 42];
    const cv = Object.assign(el('canvas'), { width: w * 2, height: h * 2 });
    const ctx = cv.getContext('2d');
    if (!ctx) return '';
    const bare: Sheet = { cls: s.cls, role: s.role, parts: { ...(hull ? { hull } : {}), ...(slot ? { [slot]: id } : {}) }, mats: {}, place: {}, forms: {}, pieces: [], tpl: null };
    const made = slot ? null : add(bare, id);
    const look = sheetLook(this.state, st, made?.sheet ?? bare, this.seed);
    const m = slot && slot !== 'hull' ? mountOf(id) : null;
    const box = made ? pieceBox(made.sheet.pieces[0]!) : (m ?? { x: 0, y: 250, w: 1150, h: 1500 });
    const f = frameOf(look, 100);
    const k = Math.min((w * 0.78) / ((f.L * box.w) / 1000), (h * 0.8) / ((f.H * box.h) / 1000), 1.6);
    ctx.scale(2, 2);
    ctx.translate(w / 2 - (f.L * box.x * k) / 1000, h / 2 - f.baseY * k + (f.H * box.y * k) / 1000);
    const biochem = this.state.species[st.speciesIndex]?.design.biochem;
    drawVehicleLocal(ctx, look, 100 * k, { accent: st.color, phase: 2, moving: false, ...(biochem ? { base: biochem } : {}) });
    const url = cv.toDataURL();
    if (this.pics.size > 240) this.pics.clear();
    this.pics.set(key, url);
    return url;
  }

  /** For tests on the screen: where a body stands, in page pixels. */
  locate(sel: Sel): { x: number; y: number; w: number; h: number } | null {
    const b = this.root && this.spot(this.sheet, sel);
    if (!b) return null;
    const r = this.cv.getBoundingClientRect();
    const k = r.width / this.size.w;
    return { x: r.left + b.x * k, y: r.top + b.y * k, w: b.w * 2 * k, h: b.h * 2 * k };
  }
  /** And its two handles. */
  handlesAt(sel: Sel): { turn: { x: number; y: number } | null; size: { x: number; y: number } } | null {
    const h = this.root && this.handles(this.sheet, sel);
    if (!h) return null;
    const r = this.cv.getBoundingClientRect();
    const k = r.width / this.size.w;
    const page = (p: { x: number; y: number }) => ({ x: r.left + p.x * k, y: r.top + p.y * k });
    return { turn: h.turn && page(h.turn), size: page(h.size) };
  }
  /** The same for a point of the body (permille). */
  pointAt(x: number, y: number): { x: number; y: number } {
    const { v, L, H, base } = this.frameNow();
    const r = this.cv.getBoundingClientRect();
    const k = r.width / this.size.w;
    return { x: r.left + (v.x + (L * x) / 1000) * k, y: r.top + (v.y + base - (H * y) / 1000) * k };
  }
}
