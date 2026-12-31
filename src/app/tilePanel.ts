/**
 * KOMPLEKS-1: the tile's macro slots in the right card: what stands on each of the three slots,
 * founding a complex on a chosen place (with its ghost on the map), its modules, enlarging,
 * cancelling and taking down. Every verdict, cost and duration comes from the shared plans
 * (sim/complexes), the same ones the commands are checked with.
 */
import { FIT } from '../sim/fits';
import { complexAtSlot, capacityOf, complexLabel, FAMILY, familyOf, footOf, freeFoot, landformText, macroSlots, MACRO_SLOTS, MODULE_UNITS, MODULES_PER_SLOT, nearestFoot, pendingModules, project, TOGGLE_TYPES, unitsOf, WIDTH_LABEL, widthLock } from '../sim/macro';
import { COMPLEX_TEMPLATE_IDS, COMPLEX_TEMPLATES, demolishComplexPreview, functionBlock, planFound, planGrow, planModules, planRaise, templateMedium, type ComplexPlan, type ModulePick } from '../sim/complexes';
import { effectFacts, effectText, lastStep, planHour, siteLack, POWER_KW, powerAt, isPowerConsumer, powerUseOf, type EffectFact } from '../sim/economy';
import { RESOURCE_SYMBOL } from '../sim/knowledge';
import { mineOptions } from '../sim/mining';
import { LAB_TYPES, labOutput } from '../sim/research';
import { BUILDING_JOBS, colonyFlows, colonyOf, JOB_LABEL } from '../sim/life';
import { designOf } from '../sim/speciesRules';
import { isOcean } from '../sim/coords';
import { COMPLEX_FAMILIES, type Body, type BuildingType, type Colony, type ComplexFamily, type GameState, type Id, type Job, type MacroComplex, type MacroModule, type MaterialMap, type ModuleTier, type PoliticalState, type PowerUse, type Sector, type WorkOrder } from '../sim/types';
import type { Envelope } from '../sim/commands';
import { BUILDING_STYLE, cardPreview, type Ghost } from './render';
import { figures } from './activity';
import { mineList, plannedOf } from './mineOverlay';
import { fieldsOf, plannedSky, skyList } from './skyOverlay';
import { matText, ORDER_LABEL } from './economyPanel';
import { costRow, goTo, techLinks } from './materialLink';
import { addFacts, factLine, factTile, num, tiles, type Tile } from './effects';
import { BUILDING_WHAT } from './labels';
import { mineCard } from './mineCard';
import { collectCard, collectLine } from './collectCard';
import { awaited } from '../sim/haul';
import { fitCard, fitCount, fitList, fitNames, roleButtons } from './fitCard';

export interface TileHost {
  state: GameState;
  player: Id | null;
  submit(env: Envelope): void;
  focusTile(bodyId: Id, sector: number): void;
  /** Redraw the card now (`top`: scrolled back to its start). */
  refresh(top?: boolean): void;
}
interface Placing {
  op: 'found' | 'module' | 'grow';
  bodyId: Id;
  sector: number;
  slot: number;
  width: number;
  family: ComplexFamily;
  complex: Id | null;
  /** Modules asked for, by `type|tier`. */
  picks: Record<string, number>;
}

const nf = (v: number) => (v >= 10_000 ? `${Math.round(v / 1000)}k` : String(v));
const label = (t: BuildingType) => BUILDING_STYLE[t].label;
function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls = '', text = '', role = ''): HTMLElementTagNameMap[K] {
  const e = parent.appendChild(document.createElement(tag));
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (role) e.dataset.role = role;
  return e;
}

/** An order's state in words: its share, crew and remaining hours, or what it waits for. */
export function orderEta(o: WorkOrder, tick: number, efficiency: number): string {
  const pct = `%${Math.floor((o.done * 100) / Math.max(1, o.work))}`;
  const per = Math.floor(((o.crew ?? 0) * efficiency) / 1000);
  const left = per > 0 ? `~${Math.max(1, Math.ceil((o.work - o.done) / per))} sa` : '';
  if (o.after !== undefined || o.wait === 'hull') return 'gövdeyi bekliyor';
  if (o.paused) return `${pct} · duraklatıldı`;
  if (o.wait === 'mats') return `${pct} · malzeme şantiyeyi bekletiyor`;
  if (o.wait === 'cap') return `${pct} · eşzamanlı iş sınırı dolu`;
  if (o.arrive !== undefined && o.arrive > tick) return `${pct} · ekip yolda ~${Math.ceil((o.arrive - tick) / 60)} sa${left ? `, sonra ${left}` : ''}`;
  if (left) return `${pct} · ${o.crew} kişi · ${left}`;
  return `${pct} · ${o.wait === 'depot' ? 'depo ekipleri dolu' : 'sırada (ekip bekliyor)'}`;
}

/** The order's own construction ledger. On-site, incoming and absent material are distinct. */
export function orderDetails(pane: HTMLElement, o: WorkOrder, col: Colony): void {
  el(pane, 'p', 'hint', `İş: ${num(o.done)}/${num(o.work)} kişi-sa · kalan ${num(Math.max(0, o.work - o.done))}`, 'q1-work');
  const onWay = awaited(col, { order: o.id });
  const lack = siteLack(o);
  const used: MaterialMap = {};
  const absent: MaterialMap = {};
  for (const [material, cost] of Object.entries(o.cost) as [keyof MaterialMap, number][]) {
    const spent = cost - (o.held[material] ?? 0) - (lack[material] ?? 0);
    if (spent > 0) used[material] = spent;
    const missing = (lack[material] ?? 0) - (onWay[material] ?? 0);
    if (missing > 0) absent[material] = missing;
  }
  if (Object.keys(used).length) costRow(pane, 'Kullanıldı', used, undefined, 'q1-spent');
  if (Object.keys(o.held).length) costRow(pane, 'Şantiyede ayrılmış', o.held, undefined, 'q1-held');
  if (Object.keys(onWay).length) costRow(pane, 'Teslimat için ayrılmış', onWay, undefined, 'q1-incoming');
  if (Object.keys(absent).length) costRow(pane, 'Şantiyeye ayrılmamış', absent, undefined, 'q1-missing');
  const panel = o.wait === 'mats' ? 'haul' : o.wait === 'depot' || o.crew === undefined && !o.paused && o.wait === undefined && o.after === undefined && o.arrive === undefined ? 'work' : null;
  if (panel) {
    const link = el(pane, 'button', '', panel === 'haul' ? 'Teslimatı göster' : 'İşgücünü göster', 'q1-order-link');
    link.onclick = () => goTo({ to: 'panel', panel, fromDecision: !!pane.closest('#economy-panel') });
  }
}

export class TilePanel {
  /** The opened complex of the selected tile. */
  open: Id | null = null;
  private place: Placing | null = null;
  private armed: string | null = null;
  /** Module size being edited per function. */
  private tiers: Partial<Record<BuildingType, ModuleTier>> = {};
  /** Sections the player opened; they stay as they are through every refresh. */
  private folds = new Set<string>();
  private ghostMemo: { key: string; g: Ghost | null } | null = null;
  version = 0;

  constructor(private host: TileHost) {}

  get placing(): boolean {
    return this.place !== null;
  }
  /** What the card shows, as a key: it is rebuilt only when one of these changes. */
  key(bodyId: Id, sector: number): string {
    const s = this.host.state;
    const st = s.states.find((x) => x.id === this.host.player);
    const col = st && colonyOf(st, bodyId);
    const sec = s.bodies.find((b) => b.id === bodyId)?.sectors[sector];
    return `${this.version}:${sec?.camp ? `${sec.camp.dig ?? ''}${sec.camp.off ? '-' : ''}${sec.camp.wait ?? ''}${sec.camp.now ?? ''}${sec.population}` : ''}:${sec?.deepTarget ? `${sec.deepTarget.res}${sec.deepTarget.fallback ? '+' : ''}` : ''}:${(sec?.macro ?? []).map((c) => `${c.id}w${c.width}t${c.target ? `${c.target.res}${c.target.fallback ? '+' : ''}` : ''}${c.want ?? ''}m${c.modules.map((m) => m.units + (m.off ? '-' : '')).join('.')}`).join()}:${(col?.orders ?? []).filter((o) => o.sector === sector).map((o) => `${o.id}.${Math.floor((o.done * 20) / Math.max(1, o.work))}${o.paused ? 'p' : ''}`).join()}`;
  }
  private bump(top = false): void {
    this.version++;
    this.host.refresh(top);
  }
  cancelPlacing(): void {
    if (!this.place) return;
    this.place = null;
    this.bump(true);
  }
  /** Another tile was selected: nothing half-chosen stays. */
  select(open: Id | null): void {
    this.open = open;
    this.place = null;
    this.armed = null;
    this.version++;
  }
  private send(cmd: Envelope['cmd']): void {
    if (this.host.player === null) return;
    this.host.submit({ issuer: this.host.player, cmd });
  }

  // ------------------------------------------------------------ the plan being placed
  private picks(p: Placing): ModulePick[] {
    return Object.entries(p.picks)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => {
        const [type, tier] = k.split('|') as [BuildingType, ModuleTier];
        return { type, tier, n };
      });
  }
  plan(): ComplexPlan | null {
    const p = this.place;
    const me = this.host.player;
    if (!p || me === null) return null;
    const s = this.host.state;
    const picks = this.picks(p);
    if (p.op === 'module') return planModules(s, me, p.bodyId, p.sector, p.complex!, picks);
    if (p.op === 'grow') return planGrow(s, me, p.bodyId, p.sector, p.complex!, picks);
    return planFound(s, me, p.bodyId, p.sector, p.slot, p.width, picks, p.family);
  }
  /** The ghost on the map while founding or enlarging (recomputed at most every ten game minutes). */
  ghost(): Ghost | null {
    const p = this.place;
    // A module changes no footprint; a mine among them still shows what it would reach.
    if (!p || (p.op === 'module' && !this.picks(p).some((q) => q.type === 'mine' || q.type === 'observatory'))) return null;
    const key = `${JSON.stringify(p)}|${Math.floor(this.host.state.tick / 10)}`;
    if (this.ghostMemo?.key === key) return this.ghostMemo.g;
    const plan = this.plan();
    const c = p.complex === null ? null : this.sector(p.bodyId, p.sector)?.macro?.find((x) => x.id === p.complex);
    const foot: [number, number] | null = plan?.foot ?? (p.op === 'found' ? [Math.min(p.slot, MACRO_SLOTS - p.width), p.width] : null);
    const g: Ghost | null = plan && { bodyId: p.bodyId, sector: p.sector, foot, family: p.family, modules: [...(c?.modules.map((m) => m.type) ?? []), ...plan.modules.map((m) => m.type)], ok: plan.ok, reason: plan.reason, mines: plannedOf(this.host.state, this.host.state.states.find((q) => q.id === this.host.player), { ...p, modules: plan.modules }), sky: plannedSky(this.host.state, this.host.state.states.find((q) => q.id === this.host.player), { ...p, modules: plan.modules }) };
    this.ghostMemo = { key, g };
    return g;
  }
  /** A tap on the map while founding: an own tile of the same body moves the place there (`frac`: where in the tile). */
  placeAt(bodyId: Id, sector: number, frac: number): boolean {
    const p = this.place;
    if (!p || p.op !== 'found' || bodyId !== p.bodyId) return false;
    if (this.sector(bodyId, sector)?.owner !== this.host.player) return false;
    p.sector = sector;
    p.slot = Math.max(0, Math.min(MACRO_SLOTS - p.width, Math.floor(frac * MACRO_SLOTS)));
    this.bump();
    return true;
  }
  /** The tile the card is about while placing (it follows the taps). */
  get placeTile(): { bodyId: Id; index: number } | null {
    return this.place && { bodyId: this.place.bodyId, index: this.place.sector };
  }
  private sector(bodyId: Id, sector: number): Sector | undefined {
    return this.host.state.bodies.find((b) => b.id === bodyId)?.sectors[sector];
  }

  // ------------------------------------------------------------ drawing
  private btn(parent: HTMLElement, text: string, aria: string, role: string, fn: () => void): HTMLButtonElement {
    const b = el(parent, 'button', '', text, role);
    b.setAttribute('aria-label', aria);
    b.title = aria;
    b.onclick = fn;
    return b;
  }

  /** A section that opens only by the player's own tap; its content is always there (and up to date). */
  fold(box: HTMLElement, key: string, title: string): HTMLElement {
    const open = this.folds.has(key);
    const b = this.btn(box, `${open ? '▾' : '▸'} ${title}`, `${title}: ${open ? 'kapat' : 'aç'}`, `fold-${key}`, () => {
      if (!this.folds.delete(key)) this.folds.add(key);
      this.bump();
    });
    b.className = 'tp-fold';
    b.setAttribute('aria-expanded', String(open));
    const body = el(box, 'div', 'tp-fold-body', '', `fold-${key}-body`);
    body.hidden = !open;
    return body;
  }
  /** The mines under the tile: their own target (they belong to no complex). */
  deepMine(box: HTMLElement, me: PoliticalState, col: Colony, body: Body, sec: Sector): void {
    if (!(sec.undergroundBuildings.mine ?? 0)) return;
    el(box, 'strong', 'tp-sub', 'Yeraltı madeni');
    mineCard(box, this.host.state, me, col, body, sec, null, colonyFlows(this.host.state, me, col), (cmd) => this.send(cmd));
    this.fits(box, me, col, body, sec, null);
  }
  /** BİLİM-1: the equipment that fits here, folded; the head counts what is built in. */
  private fits(box: HTMLElement, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex | null): void {
    const list = fitList(sec, c);
    if (!list.length) return;
    const [n, all] = fitCount(sec, c, list);
    const d = this.fold(box, c ? 'fits' : 'deepfits', `Donanım (${n}/${all})`);
    if (!d.hidden) fitCard(d, this.host.state, me, col, body, sec, c, (cmd) => this.send(cmd));
  }
  private thumb(box: HTMLElement, me: PoliticalState, body: Body, sec: Sector, t: BuildingType): void {
    // The same art as on the map: a complex of this function with one module.
    const cv = cardPreview(this.host.state, me.id, { family: familyOf(t), width: 1, modules: [{ type: t }] }, { sealed: isOcean(body, sec) });
    cv.className = 'tp-img';
    cv.dataset.role = 'tp-img';
    box.appendChild(cv);
  }

  render(box: HTMLElement, me: PoliticalState, body: Body, sec: Sector): void {
    const col = colonyOf(me, body.id);
    if (!col) return;
    if (this.place && (this.place.bodyId !== body.id || this.place.sector !== sec.index)) this.place = null;
    if (this.open !== null && !sec.macro?.some((c) => c.id === this.open)) this.open = null;
    this.slots(box, col, body, sec);
    if (this.place) return this.placer(box, me, body, sec, col);
    const c = sec.macro?.find((x) => x.id === this.open);
    if (c) this.complex(box, me, col, body, sec, c);
  }

  /** The three slots; a complex over two or three of them is one merged card. */
  private slots(box: HTMLElement, col: Colony, body: Body, sec: Sector): void {
    const grid = el(box, 'div', `tp-slots${this.place ? ' slim' : ''}`, '', 'tp-slots');
    const states = macroSlots(body, sec);
    for (let k = 0; k < MACRO_SLOTS; k++) {
      const c = complexAtSlot(sec, k);
      if (c) {
        const [s0, w] = footOf(c);
        if (k !== s0) continue;
        const work = col.orders.filter((o) => o.complex === c.id);
        const off = c.modules.filter((m) => m.off).length;
        const pend = pendingModules(col, c.id, true);
        const b = this.btn(grid, '', `Yuva ${s0 + 1}${w > 1 ? `–${s0 + w}` : ''}: ${complexLabel(c)}`, 'tp-complex', () => {
          this.open = this.open === c.id ? null : c.id;
          this.place = null;
          this.armed = null;
          this.bump(true);
        });
        b.className = `tp-slot tp-full${this.open === c.id ? ' active' : ''}${c.legacy ? ' legacy' : ''}`;
        b.style.gridColumn = `span ${w}`;
        b.dataset.complex = String(c.id);
        b.dataset.slot = String(s0);
        b.setAttribute('aria-expanded', String(this.open === c.id));
        el(b, 'strong', '', FAMILY[c.family].label);
        el(b, 'small', '', c.width === 0 ? 'kuruluyor' : `${c.modules.length}${pend ? `+${pend}` : ''}/${capacityOf(c)}${off ? ` · ${off} kapalı` : ''}`);
        if (work.length) {
          const o = work.find((x) => x.crew) ?? work[0]!;
          const bar = el(b, 'span', 'tp-bar');
          el(bar, 'i').style.width = `${Math.floor((o.done * 100) / Math.max(1, o.work))}%`;
        }
        continue;
      }
      const q = states[k]!;
      const b = this.btn(grid, '', q.usable ? `Yuva ${k + 1} boş: kompleks kur` : `Yuva ${k + 1} kilitli: ${q.reason}`, 'tp-build', () => this.startFound(body.id, sec.index, k));
      const on = this.place?.op === 'found' && k >= this.place.slot && k < this.place.slot + this.place.width;
      b.className = `tp-slot${q.usable ? '' : ' locked'}${on ? ' active' : ''}`;
      b.dataset.slot = String(k);
      b.disabled = !q.usable;
      el(b, 'strong', '', q.usable ? 'İnşa' : 'Kilitli');
      el(b, 'small', '', q.usable ? `yuva ${k + 1} boş` : (q.reason ?? ''));
    }
    // TERRAIN-1: ground nothing can be built on names its landform and the nearest place that will do.
    if (!this.place && this.open === null && states.some((q) => !q.usable) && freeFoot(body, sec, 1) === null) {
      const form = landformText(body, sec);
      el(box, 'p', 'hint', `${form ? `Arazi: ${form}. ` : ''}Kurulabilecek boş yuva yok: ${states.find((q) => !q.usable)!.reason!.replace(/^[^:]*: (?=zemin)/, '')}.`, 'tp-ground');
      this.suggest(box, body, sec.index, 1, 'life');
    }
  }

  /** The nearest own place where `width` slots of a family can really stand (ground, habitat, depot reach), as a button. */
  private suggest(box: HTMLElement, body: Body, from: number, width: number, family: ComplexFamily): void {
    const s = this.host.state;
    const me = this.host.player;
    const st = s.states.find((x) => x.id === me);
    if (me === null || !st) return;
    const at = nearestFoot(body, me, from, width, (q) => {
      const t = FAMILY[family].members.find((x) => functionBlock(st, designOf(s, me), body, q, x) === null);
      if (!t) return false;
      const p = planFound(s, me, body.id, q.index, null, width, [{ type: t, n: 1 }], family);
      // Missing material is not a matter of the place; no depot crew in reach is.
      return p.foot !== null && !/depo/.test(p.reason ?? '');
    });
    if (!at) {
      el(box, 'p', 'hint', width > 1 ? `Topraklarınızda ${width} bitişik uygun yuva yok; daha küçük boy seçin.` : 'Topraklarınızda uygun boş yuva yok.', 'tp-nowhere');
      return;
    }
    this.btn(box, `En yakın uygun yer: sektör ${at.sector}, yuva ${at.slot + 1}${width > 1 ? `–${at.slot + width}` : ''}`, `Kompleksi sektör ${at.sector} üzerinde kur`, 'tp-suggest', () => {
      this.startFound(body.id, at.sector, at.slot);
      this.host.focusTile(body.id, at.sector);
    });
  }

  startFound(bodyId: Id, sector: number, slot: number): void {
    const again = this.place?.op === 'found' ? this.place : null;
    this.open = null;
    this.armed = null;
    this.place = again ? { ...again, sector, slot: Math.min(slot, MACRO_SLOTS - again.width) } : { op: 'found', bodyId, sector, slot, width: 1, family: 'life', complex: null, picks: {} };
    if (!again) {
      this.first(this.place);
      this.host.focusTile(bodyId, sector);
    }
    this.bump(true);
  }
  /** One module of the family's first function this tile allows. */
  private first(p: Placing): void {
    p.picks = {};
    const s = this.host.state;
    const me = s.states.find((x) => x.id === this.host.player)!;
    const body = s.bodies.find((b) => b.id === p.bodyId)!;
    const t = FAMILY[p.family].members.find((x) => functionBlock(me, designOf(s, me.id), body, body.sectors[p.sector]!, x) === null);
    if (t) p.picks[`${t}|${this.tier(t)}`] = 1;
  }
  private tier(t: BuildingType): ModuleTier {
    return this.tiers[t] ?? 's';
  }

  private placer(box: HTMLElement, me: PoliticalState, body: Body, sec: Sector, col: Colony): void {
    const p = this.place!;
    const s = this.host.state;
    const d = designOf(s, me.id);
    const pane = el(box, 'div', 'tp-placer', '', 'tp-placer');
    const c = p.complex === null ? undefined : sec.macro?.find((x) => x.id === p.complex);
    el(pane, 'p', 'hint', p.op === 'found' ? `Yeni kompleks · yuva ${p.slot + 1}${p.width > 1 ? `–${p.slot + p.width}` : ''} ` : p.op === 'grow' ? `Büyüt: ${c ? complexLabel(c) : ''} → ${WIDTH_LABEL[Math.min(3, (c?.width ?? 0) + 1)]}` : `Modül ekle: ${c ? complexLabel(c) : ''}`, 'tp-title');
    if (p.op === 'found') {
      const fam = el(pane, 'div', 'tp-chips', '', 'tp-families');
      for (const f of COMPLEX_FAMILIES) {
        const why = FAMILY[f].members.map((t) => functionBlock(me, d, body, sec, t));
        const b = this.btn(fam, FAMILY[f].label, why.every((x) => x) ? `${FAMILY[f].label}: ${why[0]}` : `${FAMILY[f].label}: ${FAMILY[f].members.filter((_, i) => !why[i]).map(label).join(', ')}`, 'tp-family', () => {
          p.family = f;
          this.first(p);
          this.bump();
        });
        b.dataset.family = f;
        b.classList.toggle('active', p.family === f);
        b.disabled = why.every((x) => x !== null);
      }
    }
    // Modules: size and count per function of the family.
    const rows = el(pane, 'div', 'tp-mods', '', 'tp-mods');
    const taken = c ? c.modules.length + pendingModules(col, c.id, true) : 0;
    const cap = (p.op === 'found' ? p.width : (c?.width ?? 0) + (p.op === 'grow' ? 1 : 0)) * MODULES_PER_SLOT;
    const chosen = Object.values(p.picks).reduce((a, v) => a + v, 0);
    // What can be built first, locked functions after it.
    const members = FAMILY[p.family].members.map((t) => ({ t, why: functionBlock(me, d, body, sec, t) })).sort((x, y) => Number(!!x.why) - Number(!!y.why));
    for (const { t, why } of members) {
      const tier = this.tier(t);
      const k = `${t}|${tier}`;
      const n = p.picks[k] ?? 0;
      const other = p.picks[`${t}|${tier === 's' ? 'l' : 's'}`] ?? 0;
      const r = el(rows, 'div', `tp-mod tp-pick${why ? ' locked' : ''}${n || other ? ' on' : ''}`);
      r.dataset.building = t;
      this.thumb(r, me, body, sec, t);
      const u = unitsOf(t, tier);
      const text = el(r, 'span', 'tp-pick-text');
      el(text, 'strong', '', `${label(t)}${u > 1 ? ` ×${u}` : ''}${other ? ` (+${other} ${tier === 's' ? 'geniş' : 'normal'})` : ''}`);
      if (why) {
        el(text, 'small', 'warn', why);
        continue;
      }
      if (t === 'mine') this.oreLine(text, me, body, sec);
      if (t === 'collector') el(text, 'small', 'tp-ore', collectLine(body, sec), 'tp-env');
      // What it is for, and what one module really brings here.
      el(text, 'small', '', BUILDING_WHAT[t]);
      el(text, 'small', 'tp-gain', factLine(effectFacts(s, me, body, sec, t, u)), 'tp-gain');
      if (MODULE_UNITS[t].l !== undefined) {
        this.btn(r, tier === 'l' ? 'Geniş' : 'Normal', `${label(t)} modül boyu: normal ${unitsOf(t, 's')}, geniş ${unitsOf(t, 'l')} yapı (maliyet ve iş aynı oranda)`, 'tp-tier', () => {
          const to: ModuleTier = tier === 'l' ? 's' : 'l';
          this.tiers[t] = to;
          // The chosen modules change size with the switch.
          const v = (p.picks[k] ?? 0) + (p.picks[`${t}|${to}`] ?? 0);
          delete p.picks[k];
          if (v) p.picks[`${t}|${to}`] = v;
          this.bump();
        });
      }
      const set = (v: number) => {
        if (v > 0) p.picks[k] = v;
        else delete p.picks[k];
        this.bump();
      };
      this.btn(r, '−', `${label(t)} azalt`, 'tp-minus', () => set(n - 1)).disabled = n <= 0;
      el(r, 'b', '', String(n), 'tp-count');
      this.btn(r, '+', `${label(t)} artır`, 'tp-plus', () => set(n + 1)).disabled = taken + chosen >= cap;
    }
    if (p.op === 'found') {
      const wr = el(pane, 'div', 'tp-chips', '', 'tp-widths');
      for (let w = 1; w <= MACRO_SLOTS; w++) {
        const lock = widthLock(me, w);
        const b = this.btn(wr, `${WIDTH_LABEL[w]} · ${w * MODULES_PER_SLOT}`, lock ?? `${WIDTH_LABEL[w]}: ${w} yuva, ${w * MODULES_PER_SLOT} modül`, 'tp-width', () => {
          p.width = w;
          p.slot = Math.min(p.slot, MACRO_SLOTS - w);
          this.bump();
        });
        b.dataset.width = String(w);
        b.classList.toggle('active', p.width === w);
        b.disabled = lock !== null;
      }
      // Touch has no tooltips: say in words what the locked sizes need.
      const lock = [2, 3].map((w) => widthLock(me, w)).find((x) => x);
      if (lock) el(pane, 'p', 'hint', lock, 'tp-width-why');
      // Ready plans of this family for this ground.
      const ready = COMPLEX_TEMPLATE_IDS.filter((id) => COMPLEX_TEMPLATES[id].family === p.family && (templateMedium(id) === 'liquid') === isOcean(body, sec));
      if (ready.length) {
        const rr = el(pane, 'div', 'tp-chips', '', 'tp-ready');
        for (const id of ready) {
          const tp = COMPLEX_TEMPLATES[id];
          this.btn(rr, `Hazır: ${tp.picks.map((q) => `${q.n} ${label(q.type)}`).join(' + ')}`, `${tp.label}: hazır modül seçimi`, 'tp-template', () => {
            p.picks = Object.fromEntries(tp.picks.map((q) => [`${q.type}|s`, q.n]));
            this.bump();
          }).dataset.template = id;
        }
      }
    }
    const plan = this.plan()!;
    if (p.op !== 'module' && p.family) pane.appendChild(cardPreview(s, me.id, { family: p.family, width: Math.max(1, plan.foot?.[1] ?? p.width), modules: [...(c?.modules ?? []), ...plan.modules], seed: c?.seed ?? 1 }, { sealed: isOcean(body, sec), ghost: plan.ok }));
    this.summary(pane, plan, addFacts(plan.modules.flatMap((m) => effectFacts(s, me, body, sec, m.type, m.units))), colonyOf(me, body.id)?.stock);
    // What the mines of the plan would reach: the same as the ghost shows on the map.
    const reach = this.ghost()?.mines;
    if (reach) mineList(pane, reach, 'tp-mines');
    const field = this.ghost()?.sky;
    if (field) skyList(pane, field, () => ((this.ghostMemo = null), this.bump()), 'tp-sky');
    if (p.op === 'found' && !plan.ok && plan.foot === null && !(widthLock(me, p.width))) this.suggest(pane, body, sec.index, p.width, p.family);
    if (p.op === 'found') el(pane, 'p', 'hint', 'Yeri değiştirmek için haritada bir karoya dokunun.', 'tp-move');
    // Confirm and cancel stay in reach under a long list.
    const act = el(pane, 'div', 'tp-confirm');
    const ok = this.btn(act, 'Onayla', plan.ok ? `${plan.label}: siparişi ver` : `Yapılamaz: ${plan.reason}`, 'tp-confirm', () => {
      const at = { bodyId: p.bodyId, sector: p.sector };
      const modules = this.picks(p);
      if (p.op === 'found') this.send({ type: 'complex', ...at, op: 'found', slot: p.slot, width: p.width, family: p.family, modules });
      else if (p.op === 'module') this.send({ type: 'complex', ...at, op: 'module', complex: p.complex!, modules });
      else this.send({ type: 'complex', ...at, op: 'grow', complex: p.complex!, modules });
      this.place = null;
      this.bump(true);
    });
    ok.disabled = !plan.ok;
    ok.classList.add('go');
    this.btn(act, 'Vazgeç', 'Yerleştirmeden vazgeç', 'tp-cancel', () => this.cancelPlacing());
  }

  /** KOMPLEKS-2.1: what a mine here could dig, from the player's own analyses: most ground has nothing. */
  private oreLine(box: HTMLElement, me: PoliticalState, body: Body, sec: Sector): void {
    const all = mineOptions(this.host.state, me, body, sec.index, 'surface');
    const open = all.filter((o) => !o.lock).map((o) => `${RESOURCE_SYMBOL[o.res]} ${o.exact ? '' : '~'}${nf(o.tonnes)} t`);
    const locked = all.filter((o) => o.lock).map((o) => RESOURCE_SYMBOL[o.res]);
    const text = open.length ? `Erişimde: ${open.join(' · ')}` : 'Erişimde analizli maden yok: tesis boş bekler';
    el(box, 'small', open.length ? 'tp-ore' : 'warn', `${text}${locked.length ? ` (kilitli: ${locked.join(', ')})` : ''}`, 'tp-ore');
  }

  /** What the order brings, costs and needs, in numbers; the rest under "Ayrıntılar". */
  private summary(pane: HTMLElement, p: ComplexPlan, gain: EffectFact[], stock: MaterialMap | undefined): void {
    if (gain.length) {
      el(pane, 'small', 'tp-sub', 'Eklenecek etki');
      tiles(pane, gain.map(factTile), 'tp-total');
    }
    costRow(pane, 'Maliyet', p.cost, stock, 'tp-cost');
    el(pane, 'small', 'hint', 'Stok toplamı bu koloniye aittir. Şantiye ve teslimat emir açılınca ayrı izlenir.');
    const need: Tile[] = [{ icon: 'clock', value: p.hours === null ? 'ekip yok' : `~${p.hours} sa`, label: 'süre', warn: p.hours === null }];
    if (p.jobs) need.push({ icon: 'people', value: num(p.jobs), label: 'işçi ister' });
    if (p.powerKw) need.push({ icon: 'energy', value: num(p.powerKw), label: 'kW ister' });
    need.push({ icon: 'build', value: `${p.places[0]}/${p.places[1]}`, label: 'modül' });
    tiles(pane, need, 'tp-plan');
    if (!p.ok && p.reason) el(pane, 'p', 'warn', p.reason, 'tp-why');
    if (!p.ok) techLinks(pane, p.reason);
    if (p.grid && !p.gridPlan && p.grid.kind !== 'connected') el(pane, 'p', 'warn', `Şebeke: ${p.grid.text}`, 'tp-grid');
    const more = this.fold(pane, 'plan', 'Ayrıntılar');
    el(more, 'p', 'hint', `iş ${nf(p.work)} kişi-sa${p.depot ? ` · ekip deposu s${p.depot.sector} (yol ~${p.depot.travelH} sa)` : ''}`, 'tp-work');
    if (p.gridPlan) el(more, 'p', 'hint', `+ şebeke hattı ${p.gridPlan.pylons.length} direk · ${matText(p.gridPlan.cost)}`, 'tp-grid');
  }

  /** One standing complex: what it does, its modules, running work and what can be done with it. */
  private complex(box: HTMLElement, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex): void {
    const s = this.host.state;
    const d = el(box, 'div', 'tp-detail', '', 'tp-detail');
    d.dataset.complex = String(c.id);
    const [s0, w] = footOf(c);
    const f = colonyFlows(s, me, col);
    const now = this.facts(me, col, body, sec, c, f);
    const head = el(d, 'div', 'tp-head', '', 'tp-head');
    el(head, 'strong', '', complexLabel(c));
    el(head, 'span', `tp-chip ${now.state}`, now.word, 'tp-state');
    // One slot: the picture beside its numbers; wider complexes keep the full width.
    const hero = el(d, 'div', `tp-hero${w > 1 ? ' wide' : ''}`);
    hero.appendChild(cardPreview(s, me.id, { family: c.family, width: Math.max(1, c.width || w), modules: c.modules, seed: c.seed }, { sealed: isOcean(body, sec), damage: sec.damage, ...(c.art ? { art: c.art } : {}) }));
    if (now.tiles.length) tiles(hero, now.tiles, 'tp-fx');
    if (now.what) el(d, 'p', 'hint', now.what, 'tp-what');
    if (now.why) el(d, 'p', 'warn', now.why, 'tp-state-why');
    if (now.details[0]?.startsWith('Son saat:') || now.details[0]?.startsWith('Bu saat (plan):')) {
      el(d, 'p', 'hint', now.details.shift(), 'q1-output');
    }
    if (c.legacy) el(d, 'p', 'warn', c.modules.length > capacityOf(c) ? `Eski düzen (${c.modules.length}/${capacityOf(c)}): çalışır, yeni modül almaz.` : 'Eski karma düzen: çalışır, yeni modül almaz.', 'tp-legacy');
    if (c.modules.some((m) => m.type === 'mine')) mineCard(d, s, me, col, body, sec, c, f, (cmd) => this.send(cmd));
    if (c.modules.some((m) => m.type === 'collector')) collectCard(d, s, me, col, body, sec, c, f, (cmd) => this.send(cmd));
    if (c.modules.some((m) => m.type === 'observatory')) {
      const field = fieldsOf(s, me.id, body.id).find((q) => q.sector === sec.index);
      if (field) {
        const box2 = this.fold(d, 'skyfield', 'Görüş alanı ve hedefler');
        if (!box2.hidden) skyList(box2, field, () => this.bump(), 'tp-sky');
      }
    }
    // Running and waiting work of this complex.
    for (const o of col.orders.filter((x) => x.complex === c.id)) {
      const r = el(d, 'div', 'tp-order', '', 'tp-order');
      r.dataset.order = String(o.id);
      el(r, 'span', '', `${o.kind === 'hull' ? (c.width ? 'Büyütme' : 'Gövde') : `${ORDER_LABEL[o.kind]} ${o.fit ? FIT.get(o.fit)!.name : o.building ? label(o.building) : 'kompleks'}`} · ${orderEta(o, s.tick, f.efficiency)}`);
      this.btn(r, '✕', `${o.kind === 'hull' ? 'Gövde işini ve bekleyen modüllerini' : 'Bu işi'} iptal et (kalan malzeme döner)`, 'tp-order-cancel', () => this.send({ type: 'order', bodyId: body.id, orderId: o.id, op: 'cancel' }));
      orderDetails(el(d, 'div', 'q1-order-details', '', 'q1-order-details'), o, col);
    }
    const at = { bodyId: body.id, sector: sec.index, complex: c.id };
    const act = el(d, 'div', 'tp-acts');
    const start = (op: 'module' | 'grow') => () => {
      this.place = { op, bodyId: body.id, sector: sec.index, slot: c.slot, width: c.width, family: c.family, complex: c.id, picks: {} };
      if (op === 'module') this.first(this.place);
      else this.host.focusTile(body.id, sec.index);
      this.bump(true);
    };
    const add = planModules(s, me.id, body.id, sec.index, c.id, [{ type: FAMILY[c.family].members[0]!, n: 1 }]);
    const full = c.width === 0 || c.legacy || add.places[0] > add.places[1];
    const a = this.btn(act, 'Modül ekle', full ? `Eklenemez: ${add.reason}` : 'Bu komplekse modül ekle', 'tp-add', start('module'));
    a.disabled = !!full;
    const gp = planGrow(s, me.id, body.id, sec.index, c.id);
    // Lack of material still opens the preview (it lists what is missing); a missing place or technology does not.
    const noGrow = !gp.ok && !gp.hull;
    const gb = this.btn(act, 'Büyüt', gp.ok ? `${gp.label}: ${matText(gp.cost)}` : `Büyütülemez: ${gp.reason}`, 'tp-grow', start('grow'));
    gb.disabled = noGrow;
    const dp = demolishComplexPreview(s, me.id, body.id, sec.index, c.id);
    const armed = this.armed === `c${c.id}`;
    const x = this.btn(act, armed ? 'Onayla: yıkılsın' : 'Yık', dp.ok ? `${dp.label}: ${dp.members.length} modül · iade ${matText(dp.scrap)}` : `Yıkılamaz: ${dp.reason}`, armed ? 'card-complex-demolish-confirm' : 'card-complex-demolish', () => {
      if (!armed) this.armed = `c${c.id}`;
      else {
        this.armed = null;
        this.send({ type: 'demolishComplex', ...at, confirm: true });
      }
      this.bump();
    });
    x.disabled = !dp.ok;
    if (armed) el(d, 'p', dp.critical.length ? 'warn' : 'hint', `${dp.label}: ${dp.members.length} modül yıkılır · iade ${matText(dp.scrap)}${dp.critical.length ? ` · UYARI: ${dp.critical.join('; ')}` : ''}`, 'card-complex-demolish-info');
    // One short line why a button rests (touch has no tooltips).
    const rest = [full && add.reason && !c.legacy ? add.reason : '', noGrow && c.width > 0 && c.width < MACRO_SLOTS ? `Büyütme: ${gp.reason}` : ''].filter((q) => q);
    if (rest.length) el(d, 'p', 'hint', rest.join(' · '), 'tp-full-why');
    if (c.width > 0) this.fits(d, me, col, body, sec, c);
    if (c.width > 0 && c.modules.length) this.modules(this.fold(d, 'modules', `Modüller (${c.modules.length})`), me, col, body, sec, c);
    const more = this.fold(d, 'complex', 'Ayrıntılar');
    el(more, 'p', 'hint', `Yuva ${s0 + 1}${w > 1 ? `–${s0 + w}` : ''} · modül ${c.modules.length}/${capacityOf(c)}`, 'tp-places');
    for (const t of now.details) el(more, 'p', 'hint', t);
    if (c.legacy) el(more, 'p', 'hint', c.modules.length > capacityOf(c) ? 'Yeni modül için kompleksi büyütün veya modül sökün.' : 'Yeni modül için başka türden modülleri sökün.');
  }

  /** The complex in a few real numbers: what the last hour (or this hour's plan) gave, its workers and power. */
  private facts(me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex, f: ReturnType<typeof colonyFlows>): { state: 'ok' | 'wait' | 'off'; word: string; what: string; why: string | null; tiles: Tile[]; details: string[] } {
    const s = this.host.state;
    const work = c.modules.length ? c.modules : [];
    const main = [...work].sort((a, b) => b.units - a.units)[0]?.type ?? FAMILY[c.family].members[0]!;
    const kinds = [...new Set(work.map((m) => m.type))];
    const what = kinds.length > 1 ? kinds.slice(0, 3).map((t) => BUILDING_WHAT[t]).join('. ') + '.' : `${BUILDING_WHAT[main]}.`;
    if (c.width === 0 || !work.length) return { state: 'off', word: c.width === 0 ? 'Kuruluyor' : 'Boş', what, why: null, tiles: [], details: [] };
    // The complex alone, seen as a tile with only its own working buildings.
    const own: Sector = { ...sec, buildings: {}, undergroundBuildings: {}, macro: [c] };
    project(own);
    const list = Object.entries(own.buildings) as [BuildingType, number][];
    if (!list.length) return { state: 'off', word: 'Kapalı', what, why: null, tiles: [], details: ['Bütün modüller kapalı.'] };
    const ls = lastStep(col);
    const done = ls && s.tick - ls.tick <= 60 ? ls : null;
    const plan = done ? done.plan : planHour(s, me, col, f, s.tick, false);
    const fig = figures(s, body, own, plan, done ? done.powerStaff : f.powerStaff);
    const when = done ? 'son saat' : 'plan';
    const jobs = new Map<Job, number>();
    let kw = 0;
    let served = 0;
    const out: EffectFact[] = [];
    for (const [t, n] of list) {
      const [job, k] = BUILDING_JOBS[t];
      if (k) jobs.set(job, (jobs.get(job) ?? 0) + k * n);
      const use: PowerUse | null = isPowerConsumer(t) ? powerUseOf(t) : null;
      if (use) {
        kw += POWER_KW[use] * n;
        served += (POWER_KW[use] * n * powerAt(plan.grid, sec.index, use)) / 1000;
      }
      out.push(...effectFacts(s, me, body, sec, t, n).filter((q) => q.kind !== 'power' || q.role !== 'use'));
    }
    // Labs: the points of this complex with today's workers and power. Mines have their own card.
    const labs = labOutput(me, { labs: list.filter(([t]) => LAB_TYPES.includes(t)).map(([building, count]) => ({ building, count, power: powerAt(plan.grid, sec.index, 'lab'), condition: 1000 - sec.damage })), staffing: f.staffing.science, population: 0, tick: s.tick });
    const real: Record<string, number> = labs;
    const show: Tile[] = addFacts(out)
      .filter((q) => q.kind !== 'mine')
      .map((q) => (q.kind in real ? { ...factTile({ ...q, value: real[q.kind]! }) } : { ...factTile(q), label: q.unit + (q.role === 'out' && q.value && (q.kind === 'food' || q.kind === 'liquid' || q.kind === 'batch') ? ' (tam kadro)' : '') }));
    const need = [...jobs.values()].reduce((a, n) => a + n, 0);
    const there = [...jobs].reduce((a, [j, n]) => a + Math.floor((n * Math.min(1000, f.staffing[j])) / 1000), 0);
    if (need) show.push({ icon: 'people', value: `${num(there)}/${num(need)}`, label: 'işçi', warn: there * 2 < need });
    if (kw) show.push({ icon: 'energy', value: `${num(Math.round(served))}/${num(kw)}`, label: 'kW alıyor', warn: served < kw * 0.9 });
    const waits = fig.state === 'wait';
    const details = [
      ...(fig.parts.length ? [`${when === 'plan' ? 'Bu saat (plan)' : 'Son saat'}: ${fig.parts.join(' · ')}`] : []),
      ...list.map(([t, n]) => `${label(t)} ×${n} — biri: ${effectText(s, me, body, sec, t).replace(/^[^:]*: /, '')}`),
      ...[...jobs].map(([j, n]) => `Kadro: ${num(n)} ${JOB_LABEL[j].toLowerCase()} (%${Math.min(100, Math.floor(f.staffing[j] / 10))} dolu)`),
    ];
    return { state: waits ? 'wait' : 'ok', word: waits ? 'Bekliyor' : fig.parts.length ? 'Çalışıyor' : 'Faal', what, why: waits && !kinds.includes('mine') ? fig.why : null, tiles: show.slice(0, 4), details };
  }

  /** Module rows, equal modules together; an action applies to the newest of its row. */
  private modules(d: HTMLElement, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex): void {
    const s = this.host.state;
    const groups = new Map<string, MacroModule[]>();
    for (const m of c.modules) {
      const k = `${m.type}|${m.tier}|${m.units}|${m.off ? 1 : 0}|${m.fits?.join() ?? ''}`;
      groups.set(k, [...(groups.get(k) ?? []), m]);
    }
    const box = el(d, 'div', 'tp-mods', '', 'tp-modules');
    const at = { bodyId: body.id, sector: sec.index, complex: c.id };
    for (const list of groups.values()) {
      const m = list[list.length - 1]!;
      const full = unitsOf(m.type, m.tier);
      const r = el(box, 'div', `tp-mod${m.off ? ' off' : ''}`);
      r.dataset.building = m.type;
      r.dataset.module = String(m.id);
      this.thumb(r, me, body, sec, m.type);
      el(r, 'span', '', `${list.length > 1 ? `${list.length}× ` : ''}${label(m.type)}${full > 1 ? ` ×${m.units}${m.units < full ? `/${full}` : ''}` : ''}${m.off ? ' · kapalı' : ''}`);
      if (m.fits?.length) el(r, 'small', 'hint tp-fits', fitNames(m), 'tp-fits');
      const busy = col.orders.some((o) => o.module === m.id);
      if (busy) {
        el(r, 'small', 'hint', 'iş sürüyor');
        continue;
      }
      if (m.units < full || MODULE_UNITS[m.type].l !== undefined && m.tier === 's') {
        const tier: ModuleTier = m.units < full ? m.tier : 'l';
        const rp = planRaise(s, me.id, body.id, sec.index, c.id, m.id, tier);
        const b = this.btn(r, m.units < full ? 'Tamamla' : 'Genişlet', rp.ok ? `${label(m.type)}: ${m.units} → ${unitsOf(m.type, tier)} yapı · ${matText(rp.cost)} · ~${rp.hours ?? '?'} sa` : `Yapılamaz: ${rp.reason}`, 'tp-raise', () => this.send({ type: 'complex', ...at, op: 'raise', module: m.id, tier }));
        b.disabled = !rp.ok;
      }
      roleButtons(r, box, s, me, body, sec, c, m, this.armed, (k) => ((this.armed = k), this.bump()), (cmd) => this.send(cmd));
      if (TOGGLE_TYPES.includes(m.type)) this.btn(r, m.off ? 'Aç' : 'Kapat', m.off ? 'Modülü çalıştır' : 'Modülü durdur (işçi ve güç boşa çıkar)', 'tp-toggle', () => this.send({ type: 'complex', ...at, op: 'toggle', module: m.id, on: !!m.off }));
      const dp = demolishComplexPreview(s, me.id, body.id, sec.index, c.id, m.id);
      const armed = this.armed === `m${m.id}`;
      const b = this.btn(r, armed ? 'Onayla' : 'Sök', dp.ok ? `${label(m.type)} modülü sökülür · iade ${matText(dp.scrap)}${dp.critical.length ? ` · UYARI: ${dp.critical.join('; ')}` : ''}` : `Sökülemez: ${dp.reason}`, armed ? 'tp-remove-confirm' : 'tp-remove', () => {
        if (!armed) this.armed = `m${m.id}`;
        else {
          this.armed = null;
          this.send({ type: 'complex', ...at, op: 'remove', module: m.id, confirm: true });
        }
        this.bump();
      });
      b.disabled = !dp.ok;
      if (armed && dp.critical.length) el(box, 'p', 'warn', dp.critical.join('; '), 'tp-remove-warn');
    }
  }
}
