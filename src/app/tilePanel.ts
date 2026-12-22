/**
 * KOMPLEKS-1: the tile's macro slots in the right card: what stands on each of the three slots,
 * founding a complex on a chosen place (with its ghost on the map), its modules, enlarging,
 * cancelling and taking down. Every verdict, cost and duration comes from the shared plans
 * (sim/complexes), the same ones the commands are checked with.
 */
import { complexAtSlot, capacityOf, complexLabel, FAMILY, footOf, freeFoot, landformText, macroSlots, MACRO_SLOTS, MODULE_UNITS, MODULES_PER_SLOT, nearestFoot, pendingModules, project, TOGGLE_TYPES, unitsOf, WIDTH_LABEL, widthLock } from '../sim/macro';
import { COMPLEX_TEMPLATE_IDS, COMPLEX_TEMPLATES, demolishComplexPreview, functionBlock, planFound, planGrow, planModules, planRaise, templateMedium, type ComplexPlan, type ModulePick } from '../sim/complexes';
import { effectText, lastStep, planHour, POWER_KW, isPowerConsumer } from '../sim/economy';
import { BUILDING_JOBS, colonyFlows, colonyOf, JOB_LABEL } from '../sim/life';
import { designOf } from '../sim/speciesRules';
import { isOcean } from '../sim/coords';
import { COMPLEX_FAMILIES, type Body, type BuildingType, type Colony, type ComplexFamily, type GameState, type Id, type Job, type MacroComplex, type MacroModule, type ModuleTier, type PoliticalState, type PowerUse, type Sector, type WorkOrder } from '../sim/types';
import type { Envelope } from '../sim/commands';
import { BUILDING_STYLE, cardPreview, type Ghost } from './render';
import { figures } from './activity';
import { matText, ORDER_LABEL } from './economyPanel';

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
  if (o.arrive !== undefined && o.arrive > tick) return `${pct} · ekip yolda ~${Math.ceil((o.arrive - tick) / 60)} sa${left ? `, sonra ${left}` : ''}`;
  if (left) return `${pct} · ${o.crew} kişi · ${left}`;
  return `${pct} · ${o.wait === 'depot' ? 'depo ekipleri dolu' : 'sırada (ekip bekliyor)'}`;
}

export class TilePanel {
  /** The opened complex of the selected tile. */
  open: Id | null = null;
  private place: Placing | null = null;
  private armed: string | null = null;
  /** Module size being edited per function. */
  private tiers: Partial<Record<BuildingType, ModuleTier>> = {};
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
    return `${this.version}:${(sec?.macro ?? []).map((c) => `${c.id}w${c.width}${c.want ?? ''}m${c.modules.map((m) => m.units + (m.off ? '-' : '')).join('.')}`).join()}:${(col?.orders ?? []).filter((o) => o.sector === sector).map((o) => `${o.id}.${Math.floor((o.done * 20) / Math.max(1, o.work))}${o.paused ? 'p' : ''}`).join()}`;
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
    if (!p || p.op === 'module') return null;
    const key = `${JSON.stringify(p)}|${Math.floor(this.host.state.tick / 10)}`;
    if (this.ghostMemo?.key === key) return this.ghostMemo.g;
    const plan = this.plan();
    const c = p.complex === null ? null : this.sector(p.bodyId, p.sector)?.macro?.find((x) => x.id === p.complex);
    const foot: [number, number] | null = plan?.foot ?? (p.op === 'found' ? [Math.min(p.slot, MACRO_SLOTS - p.width), p.width] : null);
    const g: Ghost | null = plan && { bodyId: p.bodyId, sector: p.sector, foot, family: p.family, modules: [...(c?.modules.map((m) => m.type) ?? []), ...plan.modules.map((m) => m.type)], ok: plan.ok, reason: plan.reason };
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
    const grid = el(box, 'div', 'tp-slots', '', 'tp-slots');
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
    if (!this.place && states.some((q) => !q.usable) && freeFoot(body, sec, 1) === null) {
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
    el(pane, 'p', 'hint', p.op === 'found' ? `Yeni kompleks · yuva ${p.slot + 1}${p.width > 1 ? `–${p.slot + p.width}` : ''} (haritada bir karoya dokunarak taşıyın)` : p.op === 'grow' ? `Büyüt: ${c ? complexLabel(c) : ''} → ${WIDTH_LABEL[Math.min(3, (c?.width ?? 0) + 1)]}` : `Modül ekle: ${c ? complexLabel(c) : ''}`, 'tp-title');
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
    // Modules: size and count per function of the family.
    const rows = el(pane, 'div', 'tp-mods', '', 'tp-mods');
    const taken = c ? c.modules.length + pendingModules(col, c.id, true) : 0;
    const cap = (p.op === 'found' ? p.width : (c?.width ?? 0) + (p.op === 'grow' ? 1 : 0)) * MODULES_PER_SLOT;
    const chosen = Object.values(p.picks).reduce((a, v) => a + v, 0);
    for (const t of FAMILY[p.family].members) {
      const why = functionBlock(me, d, body, sec, t);
      const tier = this.tier(t);
      const k = `${t}|${tier}`;
      const n = p.picks[k] ?? 0;
      const other = p.picks[`${t}|${tier === 's' ? 'l' : 's'}`] ?? 0;
      const r = el(rows, 'div', `tp-mod${why ? ' locked' : ''}`);
      r.dataset.building = t;
      const name = el(r, 'span', '', `${label(t)}${unitsOf(t, tier) > 1 ? ` ×${unitsOf(t, tier)}` : ''}${other ? ` (+${other} ${tier === 's' ? 'geniş' : 'normal'})` : ''}`);
      name.title = why ?? effectText(s, me, body, sec, t);
      if (why) {
        el(r, 'small', 'warn', why);
        continue;
      }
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
    const plan = this.plan()!;
    if (p.op !== 'module' && p.family) pane.appendChild(cardPreview(s, me.id, { family: p.family, width: Math.max(1, plan.foot?.[1] ?? p.width), modules: [...(c?.modules ?? []), ...plan.modules], seed: c?.seed ?? 1 }, { sealed: isOcean(body, sec), ghost: plan.ok }));
    this.summary(pane, plan);
    if (p.op === 'found' && !plan.ok && plan.foot === null && !(widthLock(me, p.width))) this.suggest(pane, body, sec.index, p.width, p.family);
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

  private summary(pane: HTMLElement, p: ComplexPlan): void {
    el(pane, 'p', '', `${matText(p.cost)}`, 'tp-cost');
    el(pane, 'p', 'hint', `iş ${nf(p.work)} kişi-sa · ${p.hours === null ? 'ekip yok' : `~${p.hours} sa`}${p.jobs ? ` · kadro +${p.jobs}` : ''}${p.powerKw ? ` · güç ${p.powerKw} kW` : ''} · modül ${p.places[0]}/${p.places[1]}${p.depot ? ` · depo s${p.depot.sector} (yol ~${p.depot.travelH} sa)` : ''}`, 'tp-plan');
    if (p.gridPlan) el(pane, 'p', 'hint', `+ şebeke hattı ${p.gridPlan.pylons.length} direk · ${matText(p.gridPlan.cost)}`, 'tp-grid');
    else if (p.grid && p.grid.kind !== 'connected') el(pane, 'p', 'warn', `Şebeke: ${p.grid.text}`, 'tp-grid');
    if (!p.ok && p.reason) el(pane, 'p', 'warn', p.reason, 'tp-why');
  }

  /** One standing complex: what it does, its modules, running work and what can be done with it. */
  private complex(box: HTMLElement, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex): void {
    const s = this.host.state;
    const d = el(box, 'div', 'tp-detail', '', 'tp-detail');
    d.dataset.complex = String(c.id);
    const [s0, w] = footOf(c);
    el(d, 'p', '', `${complexLabel(c)} · yuva ${s0 + 1}${w > 1 ? `–${s0 + w}` : ''} · modül ${c.modules.length}/${capacityOf(c)}`, 'tp-head');
    d.appendChild(cardPreview(s, me.id, { family: c.family, width: Math.max(1, c.width || w), modules: c.modules, seed: c.seed }, { sealed: isOcean(body, sec), damage: sec.damage, ...(c.art ? { art: c.art } : {}) }));
    if (c.legacy) el(d, 'p', 'warn', c.modules.length > capacityOf(c) ? `Eski düzen: ${c.modules.length}/${capacityOf(c)} modül, sınırın üstünde. Çalışır ama yeni modül almaz; büyütün veya modül sökün.` : 'Eski karma düzen: çalışır ama yeni modül almaz; başka tür modülleri sökün.', 'tp-legacy');
    const f = colonyFlows(s, me, col);
    if (c.modules.length) this.facts(d, me, col, body, sec, c, f);
    // Running and waiting work of this complex.
    for (const o of col.orders.filter((x) => x.complex === c.id)) {
      const r = el(d, 'div', 'tp-order', '', 'tp-order');
      r.dataset.order = String(o.id);
      el(r, 'span', '', `${o.kind === 'hull' ? (c.width ? 'Büyütme' : 'Gövde') : `${ORDER_LABEL[o.kind]} ${o.building ? label(o.building) : 'kompleks'}`} · ${orderEta(o, s.tick, f.efficiency)}`);
      this.btn(r, '✕', `${o.kind === 'hull' ? 'Gövde işini ve bekleyen modüllerini' : 'Bu işi'} iptal et (kalan malzeme döner)`, 'tp-order-cancel', () => this.send({ type: 'order', bodyId: body.id, orderId: o.id, op: 'cancel' }));
    }
    if (c.width > 0) this.modules(d, me, col, body, sec, c);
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
    if (full && add.reason && !c.legacy) el(d, 'p', 'hint', add.reason, 'tp-full-why');
    if (noGrow && c.width > 0 && c.width < MACRO_SLOTS) el(d, 'p', 'hint', `Büyütme: ${gp.reason}`, 'tp-grow-why');
  }

  /** Output, staff and power of the complex this hour (the simulation's own hour plan). */
  private facts(d: HTMLElement, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex, f: ReturnType<typeof colonyFlows>): void {
    const s = this.host.state;
    // The complex alone, seen as a tile with only its own working buildings.
    const own: Sector = { ...sec, buildings: {}, undergroundBuildings: {}, macro: [c] };
    project(own);
    const ls = lastStep(col);
    const done = ls && s.tick - ls.tick <= 60 ? ls : null;
    const fig = figures(s, body, own, done ? done.plan : planHour(s, me, col, f, s.tick, false), done ? done.powerStaff : f.powerStaff);
    const works = fig.parts.length > 0;
    if (works) el(d, 'p', fig.state === 'wait' ? 'warn' : '', `${fig.state === 'active' ? 'Çalışıyor' : fig.state === 'wait' ? 'Bekliyor' : 'Kapasite'}${done ? '' : ' (plan)'}: ${fig.parts.join(' · ')}`, 'tp-state');
    const jobs = new Map<Job, number>();
    let kw = 0;
    const cap: string[] = [];
    for (const [t, n] of Object.entries(own.buildings) as [BuildingType, number][]) {
      const [job, k] = BUILDING_JOBS[t];
      if (k) jobs.set(job, (jobs.get(job) ?? 0) + k * n);
      if (isPowerConsumer(t)) kw += POWER_KW[t in POWER_KW ? (t as PowerUse) : 'lab'] * n;
      cap.push(`${label(t)} ×${n}${works && (isPowerConsumer(t) || t === 'geothermal') ? '' : ` (biri: ${effectText(s, me, body, sec, t).replace(/^[^:]*: /, '')})`}`);
    }
    el(d, 'p', 'hint', cap.join(' · ') || 'Bütün modüller kapalı', 'tp-capacity');
    const staff = [...jobs].map(([j, n]) => `${nf(n)} ${JOB_LABEL[j].toLowerCase()} (%${Math.min(100, Math.floor(f.staffing[j] / 10))} dolu)`).join(' · ');
    if (staff || kw) el(d, 'p', 'hint', `${staff ? `Kadro: ${staff}` : ''}${kw ? `${staff ? ' · ' : ''}güç ihtiyacı ${kw} kW` : ''}`, 'tp-staff');
  }

  /** Module rows, equal modules together; an action applies to the newest of its row. */
  private modules(d: HTMLElement, me: PoliticalState, col: Colony, body: Body, sec: Sector, c: MacroComplex): void {
    const s = this.host.state;
    const groups = new Map<string, MacroModule[]>();
    for (const m of c.modules) {
      const k = `${m.type}|${m.tier}|${m.units}|${m.off ? 1 : 0}`;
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
      el(r, 'span', '', `${list.length > 1 ? `${list.length}× ` : ''}${label(m.type)}${full > 1 ? ` ×${m.units}${m.units < full ? `/${full}` : ''}` : ''}${m.off ? ' · kapalı' : ''}`);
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
