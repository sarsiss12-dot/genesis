import { mineList, plannedOf } from './mineOverlay';
import { plannedSky, skyList } from './skyOverlay';
import { FIT } from '../sim/fits';
import { haulCheck } from '../sim/carriers';
import { haulPanel, newHaulUi, type HaulUi } from './haulPanel';
import { morphChildren } from './morph';
/**
 * Compact economy panel (F4.0-09). One colony at a time, five tabs so it fits
 * a 640x360 landscape phone: resources (stock, reserved, net per hour, time
 * left, reasons, targets), build (catalogue with a full preview for the
 * chosen sector/layer), queue (work orders), grid (energy) and zones (zones,
 * automation, semi suggestions, bulk demolition). It only reads state and
 * sends commands; every number comes from the sim's own planning functions
 * (planHour, buildPreview, demolishPreview, suggestBuild), so the panel shows
 * exactly what the next hour will do. Not the final HUD (F4.x HUD package).
 */
import { materialCard, newMaterialUi } from './materialCard';
import { costRow, goTo, techLinks } from './materialLink';
import { flowPanel, tailingsPanel } from './heapCard';
import { newProduceUi, producePanel } from './producePanel';
import { hudZoom } from './hud';
import { COMPLEX_TEMPLATE_IDS, COMPLEX_TEMPLATES, planTemplate, templateMedium, type ComplexPlan, type ComplexTemplate } from '../sim/complexes';
import { capacityOf, complexAtSlot, complexLabel, MACRO_SLOTS, macroSlots, MODULE_UNITS, pendingModules, unitsOf } from '../sim/macro';
import { buildingIcon } from './architectureArt';
import { BUILDING_JOBS, colonyFlows, colonyOf, JOB_LABEL, type ColonyFlows } from '../sim/life';
import {
  effectFacts,
  buildPreview,
  demolishPreview,
  excavatePreview,
  lockedReason,
  MATERIAL_GLYPH,
  MATERIAL_LABEL,
  planHour,
  gridTopology,
  gridAccess,
  autoGridOn,
  type GridAccess,
  rangeSectors,
  SERVE_REACH,
  templatePreview,
  storageCap,
  suggestBuild,
  targetOf,
  total,
  ZONE_LABEL,
  type EconomyPlan,
  type Preview,
  type Suggestion,
} from '../sim/economy';
import { familyOf } from '../sim/architecture';
import { canBuildIn, designOf } from '../sim/speciesRules';
import { maxUndergroundSlots } from '../sim/constants';
import { BUILDING_TYPES, MATERIALS, POWER_USES, RESOURCES, ZONE_AUTO, ZONE_KINDS, type Body, type BuildingType, type ModuleTier, type Colony, type GameState, type Id, type Material, type MaterialMap, type PoliticalState, type PowerUse, type ZoneAuto, type ZoneKind } from '../sim/types';
import type { Envelope } from '../sim/commands';
import { BUILDING_STYLE, cardPreview, type Ghost } from './render';
import { orderDetails, orderEta } from './tilePanel';
import { BUILDING_WHAT } from './labels';
import { factLine } from './effects';
import { isOcean } from '../sim/coords';

export interface EconomyPanelHost {
  readonly state: GameState;
  readonly player: Id;
  submit(env: Envelope): void;
  /** The sector the player last selected on the map (if any). */
  selectedSector(): { bodyId: Id; index: number } | null;
  /** F6.3-04: bring a sector's surface into the free view (placement on the map). */
  focusSurface?(bodyId: Id, sector: number): void;
  /** KOMPLEKS-1: open a complex in the tile panel. */
  openComplex(bodyId: Id, sector: number, complex: Id): void;
}

export type EconomyTab = 'make' | 'res' | 'build' | 'queue' | 'grid' | 'haul' | 'zones';
const TABS: readonly [EconomyTab, string][] = [
  ['make', 'Üretim'],
  ['res', 'Kaynak'],
  ['build', 'İnşa'],
  ['queue', 'Kuyruk'],
  ['grid', 'Enerji'],
  ['haul', 'Lojistik'],
  ['zones', 'Bölge'],
];
export const POWER_LABEL: Record<PowerUse, string> = { mine: 'Maden', refinery: 'Rafineri', workshop: 'Atölye', launchpad: 'Rampa', lab: 'Araştırma' };
const AUTO_LABEL: Record<ZoneAuto, string> = { manual: 'Elle', semi: 'Öneri', full: 'Otomatik' };
export const ORDER_LABEL = { build: 'İnşa', excavate: 'Kazı', demolish: 'Yıkım', hull: 'Gövde', claim: 'Karakol', fit: 'Donanım', role: 'Dönüşüm' } as const;
/** Classes every colony builds with: never hidden, least of all when they run out. */
const BASIC: ReadonlySet<Material> = new Set<Material>(['silicate', 'iron', 'carbon', 'copper', 'steel', 'wire', 'components']);
const CATALOG: readonly [string, readonly BuildingType[]][] = [
  ['Yaşam', ['farm', 'pump', 'housing', 'storage', 'admin']],
  ['Sanayi', ['mine', 'collector', 'refinery', 'workshop']],
  ['Enerji', ['solar', 'geothermal', 'reactor', 'battery', 'pylon']],
  // BİLİM-1: the laboratories were missing here (only the tile panel offered them).
  ['Bilim', ['biolab', 'techlab', 'observatory']],
];

const kfmt = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : String(v));
const signed = (v: number) => `${v > 0 ? '+' : ''}${kfmt(v)}`;
export function matText(m: MaterialMap): string {
  const e = (Object.entries(m) as [Material, number][]).filter(([, v]) => v > 0);
  return e.length ? e.map(([k, v]) => `${kfmt(v)} ${MATERIAL_LABEL[k].toLowerCase()}`).join(', ') : '—';
}
/** Time a stock lasts at a negative hourly net ("—" when it is not shrinking). */
export function timeLeft(stock: number, netPerHour: number): string {
  if (netPerHour >= 0) return '—';
  const h = Math.floor(stock / -netPerHour);
  return h < 48 ? `${h} sa` : `${Math.floor(h / 24)} gün`;
}

/** Per-material reasons of the coming hour (mines and facilities that do not produce and why). */
export function materialReasons(plan: EconomyPlan): { by: Map<Material, string[]>; general: string[] } {
  const by = new Map<Material, string[]>();
  const general: string[] = [];
  const push = (m: Material | null, r: string) => {
    if (m === null) {
      if (!general.includes(r)) general.push(r);
      return;
    }
    const l = by.get(m) ?? [];
    if (!l.includes(r)) l.push(r);
    by.set(m, l);
  };
  for (const mp of plan.mines) if (mp.reason) push(mp.res, `maden s${mp.sector}: ${mp.reason}`);
  for (const fp of plan.facilities) if (fp.reason) push(null, `${fp.facility === 'refinery' ? 'rafineri' : 'atölye'}: ${fp.reason}`);
  return { by, general };
}

/**
 * F4.1-04 status of a sector for the build catalogue: habitat fit, used/total
 * area and energy reach (node here, a node within reach, or none).
 */
export function sectorBuildStatus(state: GameState, me: PoliticalState, col: Colony, sector: number): { habitat: boolean; slots: [number, number]; power: 'node' | 'reach' | 'none'; grid: GridAccess } {
  const body = state.bodies.find((b) => b.id === col.bodyId)!;
  const sec = body.sectors[sector]!;
  const n = body.sectors.length;
  const nodes = gridTopology(body, me.id, col).comps.flatMap((c) => c.nodes);
  const dist = (a: number) => Math.min((a - sector + n) % n, (sector - a + n) % n);
  const power = nodes.includes(sector) ? 'node' : nodes.some((a) => dist(a) <= SERVE_REACH) ? 'reach' : 'none';
  const pv = buildPreview(state, me.id, body.id, sector, 'housing', 'surface');
  // F6.3-01: separated grid access (connected / short / damaged / needs infrastructure / remote).
  const grid = gridAccess(body, me.id, col, sector, planHour(state, me, col, colonyFlows(state, me, col), state.tick, false).grid);
  return { habitat: canBuildIn(designOf(state, me.id), body, sec), slots: pv.slots, power, grid };
}
const POWER_STATUS = { node: 'şebeke düğümü', reach: 'şebeke erişiminde', none: 'şebeke yok (direk/santral gerekir)' } as const;

export class EconomyPanel {
  readonly el: HTMLElement;
  tab: EconomyTab = 'make';
  /** LOJİSTİK-1: the logistics tab's own choices. */
  haul: HaulUi = newHaulUi();
  /** ENDÜSTRİ-2.1: the production tab's own choices. */
  readonly make = newProduceUi();
  private bodyId: Id | null = null;
  private sector: number | null = null;
  private layer: 'surface' | 'underground' = 'surface';
  private pick: BuildingType | 'excavate' | null = null;
  /** KOMPLEKS-1: macro slot (0-2) chosen for the surface building; null = the first that fits. */
  private slot: number | null = null;
  /** KOMPLEKS-1: module size of the chosen building. */
  private tier: ModuleTier = 's';
  private ghostMemo: { key: string; g: Ghost | null } | null = null;
  private showLocked = false;
  private review: Suggestion | { none: string } | null = null;
  private approvedReview: Suggestion | null = null;
  private decisionBack: (() => void) | null = null;
  private follow: { bodyId: Id; sector: number; building: BuildingType; minId: Id; tick: number; id?: Id; complex?: Id; done?: boolean } | null = null;
  private material: Material | null = null;
  private readonly matUi = newMaterialUi();
  private flowOpen = false;
  /** ENDÜSTRİ-2: which materials the stock table lists. */
  private shown: 'used' | 'raw' | 'made' | 'short' | 'all' = 'used';
  private lastHour = -1;
  private held = false;
  private sentAt: number | null = null;
  private zoneForm = { from: 0, to: 0, kind: 'mixed' as ZoneKind };
  private demo = { from: 0, to: 0, building: null as BuildingType | null, count: 1, armed: false };

  constructor(private host: EconomyPanelHost) {
    this.el = document.createElement('div');
    this.el.id = 'economy-panel';
    this.el.className = 'details life-panel economy-panel hidden';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Ekonomi paneli');
    this.el.dataset.role = 'economy-panel';
    this.el.addEventListener('pointerdown', () => (this.held = true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.el.addEventListener(ev, () => (this.held = false));
    document.body.appendChild(this.el);
  }

  get open(): boolean {
    return !this.el.classList.contains('hidden');
  }

  /** F6.3-04: ready plan chosen for placement on the map (its ghost stands over the real footprint). */
  private complexPick: ComplexTemplate | null = null;
  /** The plan of what is being placed (build tab, surface layer), or null. */
  private placed(): ComplexPlan | null {
    const me = this.me();
    if (!me || !this.open || this.tab !== 'build' || this.layer !== 'surface' || this.bodyId === null || this.sector === null) return null;
    if (this.complexPick) return planTemplate(this.host.state, me.id, this.bodyId, this.sector, this.complexPick, this.slot);
    if (!this.pick || this.pick === 'excavate' || this.pick === 'pylon') return null;
    return buildPreview(this.host.state, me.id, this.bodyId, this.sector, this.pick, 'surface', this.slot, { tier: this.tierOf(this.pick) }).plan ?? null;
  }
  private tierOf(t: BuildingType): ModuleTier {
    return MODULE_UNITS[t].l === undefined ? 's' : this.tier;
  }
  /** F5.1-02: the ghost to draw (recomputed at most every ten game minutes), or null. */
  ghost(): Ghost | null {
    const deep = this.layer === 'underground';
    if (!this.open || this.tab !== 'build' || (deep ? this.pick !== 'mine' : !this.complexPick && !this.pick)) return null;
    const key = `${this.layer}|${this.bodyId}|${this.sector}|${this.slot}|${this.tier}|${this.complexPick ?? this.pick}|${Math.floor(this.host.state.tick / 10)}`;
    if (this.ghostMemo?.key === key) return this.ghostMemo.g;
    const me = this.host.state.states.find((q) => q.id === this.host.player);
    if (deep) {
      // A mine below the ground has no footprint to choose: only its reach is shown.
      const at = this.bodyId === null || this.sector === null ? null : { bodyId: this.bodyId, sector: this.sector };
      const mines = at && plannedOf(this.host.state, me, { ...at, modules: [{ type: 'mine', units: 1 }] }, 'underground');
      const g: Ghost | null = at && mines && { ...at, foot: null, family: 'mine', modules: ['mine'], ok: true, mines };
      this.ghostMemo = { key, g };
      return g;
    }
    const p = this.placed();
    const c = p?.complex == null ? undefined : this.host.state.bodies.find((b) => b.id === p.bodyId)?.sectors[p.sector]?.macro?.find((x) => x.id === p.complex);
    // A module that joins a standing complex changes no footprint: only the slots are marked.
    const g: Ghost | null = p && { bodyId: p.bodyId, sector: p.sector, foot: p.op === 'module' ? null : (p.foot ?? (this.slot === null ? null : [this.slot, 1])), family: p.family, modules: [...(c?.modules.map((m) => m.type) ?? []), ...p.modules.map((m) => m.type)], ok: p.ok, reason: p.reason, mines: plannedOf(this.host.state, me, p), sky: plannedSky(this.host.state, me, p) };
    this.ghostMemo = { key, g };
    return g;
  }

  /** F5.1-02: a tap on the planet while placing: an own sector of the same body moves the place there. */
  placeAt(bodyId: Id, sector: number, frac: number): boolean {
    if (!this.ghost() || bodyId !== this.bodyId) return false;
    const sec = this.host.state.bodies.find((b) => b.id === bodyId)!.sectors[sector]!;
    if (sec.owner !== this.host.player) return false;
    this.sector = sector;
    this.slot = Math.max(0, Math.min(MACRO_SLOTS - 1, Math.floor(frac * MACRO_SLOTS)));
    this.render();
    return true;
  }

  toggle(force?: boolean, tab?: EconomyTab): void {
    const on = force ?? !this.open;
    if (tab) this.tab = tab;
    if (tab || !on) this.leave();
    this.el.classList.toggle('hidden', !on);
    if (!on) {
      this.complexPick = null;
      this.el.classList.remove('placing');
    }
    if (on) {
      const hud = document.getElementById('hud')?.getBoundingClientRect();
      this.el.style.top = hud && hud.bottom > 50 * hudZoom() ? `${Math.ceil(hud.bottom / hudZoom()) + 6}px` : '';
      const sel = this.host.selectedSector();
      if (sel) {
        this.bodyId = sel.bodyId;
        this.sector = sel.index;
      }
      this.render();
    }
  }

  reviewFirst(bodyId: Id, proposal: Suggestion | { none: string }): void {
    this.review = proposal;
    this.approvedReview = null;
    this.bodyId = bodyId;
    this.complexPick = null;
    this.slot = null;
    this.pick = null;
    if (!('none' in proposal)) {
      this.sector = proposal.sector;
      this.pick = proposal.building;
      this.layer = proposal.layer;
      this.tier = proposal.tier ?? 's';
    }
    this.render();
    this.el.querySelector('[data-role="ep-preview"]')?.scrollIntoView({ block: 'start' });
  }

  resetFirst(): void {
    this.review = null;
    this.approvedReview = null;
    this.follow = null;
    this.decisionBack = null;
  }

  setDecisionBack(back: () => void): void {
    this.decisionBack = back;
    this.render();
  }

  returnToDecision(): boolean {
    const back = this.decisionBack;
    this.decisionBack = null;
    if (back) back();
    return !!back;
  }

  firstOrderDone(bodyId: Id, orderId: Id): void {
    if (this.follow?.bodyId === bodyId && this.follow.id === orderId) this.follow.done = true;
  }

  /** The body whose colony is shown. */
  body(): Id | null {
    return this.bodyId;
  }

  private me(): PoliticalState | undefined {
    return this.host.state.states.find((x) => x.id === this.host.player);
  }

  update(force = false): void {
    const me = this.me();
    if (!me?.life) {
      if (this.open) this.toggle(false);
      return;
    }
    if (!this.open || this.held) return;
    const s = this.host.state;
    const hour = Math.floor(s.tick / 60);
    const applied = this.sentAt !== null && s.tick > this.sentAt;
    const follow = this.follow;
    if (follow && follow.id === undefined && s.tick > follow.tick) {
      const order = colonyOf(me, follow.bodyId)?.orders.find(o => o.id >= follow.minId && o.sector === follow.sector && o.building === follow.building && o.kind === 'build');
      if (order) {
        follow.id = order.id;
        if (order.complex !== undefined) follow.complex = order.complex;
      }
    }
    if (!force && !applied && hour === this.lastHour) return;
    if (applied) this.sentAt = null;
    this.render();
  }

  private send(cmd: Envelope['cmd']): void {
    this.host.submit({ issuer: this.host.player, cmd });
    this.sentAt = this.host.state.tick;
  }

  private add<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls?: string, parent: HTMLElement = this.root): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    parent.appendChild(e);
    return e;
  }

  private button(label: string, aria: string, fn: () => void, parent: HTMLElement, active = false): HTMLButtonElement {
    const b = this.add('button', label, active ? 'active' : undefined, parent);
    b.setAttribute('aria-label', aria);
    b.onclick = fn;
    return b;
  }

  /** Where `add` builds by default: the detached shell during a render (F6.1-01b). */
  private root: HTMLElement = document.createElement('div');

  /** Rebuild into a detached shell, then patch the live panel in place (scroll, focus and touch survive). */
  render(): void {
    this.root = this.el.cloneNode(false) as HTMLElement;
    const place = this.firstSeen();
    try {
      this.compose();
    } finally {
      morphChildren(this.el, this.root);
      this.root = this.el;
      // KOMPLEKS-3: lines that come and go above must not move what the player reads or is about to tap. The browser's own
      // scroll anchoring picks its element freely and sometimes let the list jump; it is off for this pane (style.css).
      if (place?.pane.isConnected && place.row.isConnected && place.pane.dataset.key === place.key) {
        const box = place.pane.getBoundingClientRect();
        // The HUD size is a CSS zoom: screen pixels per scroll pixel.
        const zoom = place.pane.offsetHeight ? box.height / place.pane.offsetHeight : 1;
        const moved = place.row.getBoundingClientRect().top - box.top - place.off;
        if (Math.abs(moved) > 0.5) place.pane.scrollTop += moved / zoom;
      }
    }
  }

  /** The first row in view of a scrolled pane and its distance from the pane's top. */
  private firstSeen(): { pane: HTMLElement; key: string | undefined; row: Element; off: number } | null {
    const pane = this.el.querySelector<HTMLElement>('.ep-pane');
    if (!pane || pane.scrollTop <= 0) return null;
    const top = pane.getBoundingClientRect().top;
    for (const row of pane.querySelectorAll('button, p, tr')) {
      const off = row.getBoundingClientRect().top - top;
      if (off >= 0) return { pane, key: pane.dataset.key, row, off };
    }
    return null;
  }

  private compose(): void {
    const me = this.me();
    const s = this.host.state;
    if (!me?.life) return;
    this.lastHour = Math.floor(s.tick / 60);
    const cols = me.life.colonies;
    if (this.bodyId === null || !colonyOf(me, this.bodyId)) this.bodyId = cols[0]?.bodyId ?? null;
    const head = this.add('div', '', 'lp-head');
    const matter = this.tab === 'res' && this.bodyId !== null ? this.material : null;
    // LOJİSTİK-1.1: a detail needs the height of a small phone: its name and the way back stand in the title row.
    const title = matter ? this.add('div', '', 'lp-row mat-head', head) : this.add('h3', 'Ekonomi', undefined, head);
    this.button('✕', 'Kapat', () => this.toggle(false), head).className = 'close';
    if (this.decisionBack && !matter) this.button('‹ Geri', 'İnşa kararına dön', () => this.returnToDecision(), head).dataset.role = 'q1-decision-back';
    if (this.bodyId === null) {
      this.add('p', 'Koloni yok.');
      return;
    }
    if (!matter) {
      const tabs = this.add('div', '', 'lp-row ep-tabs');
      tabs.dataset.role = 'ep-tabs';
      tabs.setAttribute('role', 'tablist');
      for (const [t, label] of TABS) {
        const b = this.button(label, `${label} sekmesi`, () => ((this.tab = t), this.leave(), this.render()), tabs, t === this.tab);
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(t === this.tab));
        b.dataset.tab = t;
      }
      if (cols.length > 1) {
        const row = this.add('div', '', 'lp-row');
        row.dataset.role = 'ep-colony';
        for (const c of cols) {
          const name = s.bodies.find((b) => b.id === c.bodyId)?.name ?? `#${c.bodyId}`;
          this.button(name, `${name} kolonisi`, () => ((this.bodyId = c.bodyId), (this.sector = null), this.render()), row, c.bodyId === this.bodyId);
        }
      }
    }
    const col = colonyOf(me, this.bodyId)!;
    const f = colonyFlows(s, me, col);
    const plan = planHour(s, me, col, f, s.lifeNext, false);
    const pane = this.add('div', '', 'ep-pane');
    // A new tab or colony starts at the top; the same one keeps its scroll (F6.1-01b).
    pane.dataset.key = `${this.tab}:${this.bodyId}${matter ? `:${matter}` : ''}`;
    pane.dataset.role = `ep-${this.tab}`;
    if (this.tab === 'make') producePanel(pane, s, me, col, f, plan, this.make, (cmd) => this.send(cmd), () => this.render());
    else if (matter) materialCard(pane, { head: title, state: s, st: me, col, f, plan, ui: this.matUi, send: (cmd) => this.send(cmd), rerender: () => this.render(), back: () => this.closeMaterial() }, matter);
    else if (this.tab === 'res') this.resources(pane, me, col, f, plan);
    else if (this.tab === 'build') this.build(pane, me, col, f);
    else if (this.tab === 'queue') this.queue(pane, me, col, f);
    else if (this.tab === 'grid') this.grid(pane, col, plan);
    else if (this.tab === 'haul') haulPanel(pane, s, me, col, this.sector, this.haul, (cmd) => this.send(cmd), () => this.render(), (cmd) => haulCheck(s, me.id, cmd));
    else this.zones(pane, me, col, f);
    // F6.3-04: stable anchors: every pane section with a unique role is matched by key, so a line that
    // appears/disappears above (reason, grid plan, placement) does not re-create what follows it.
    const seen = new Map<string, number>();
    for (const c of Array.from(pane.children) as HTMLElement[]) if (c.dataset.role) seen.set(c.dataset.role, (seen.get(c.dataset.role) ?? 0) + 1);
    for (const c of Array.from(pane.children) as HTMLElement[]) if (c.dataset.role && !c.dataset.key && seen.get(c.dataset.role) === 1) c.dataset.key = `r:${c.dataset.role}`;
  }

  // ------------------------------------------------------------ resources
  private resources(pane: HTMLElement, me: PoliticalState, col: Colony, f: ColonyFlows, plan: EconomyPlan): void {
    const s = this.host.state;
    const body = s.bodies.find((b) => b.id === col.bodyId)!;
    const cap = storageCap(body, me.id);
    const used = total(col.stock) + total(plan.reserved);
    const capLine = this.add('p', `${body.name} depolarının toplamı: ${kfmt(used)}/${kfmt(cap)} t (rezerve ${kfmt(total(plan.reserved))}) · üretim personeli %${Math.floor(f.staffing.industry / 10)}`, undefined, pane);
    capLine.dataset.role = 'ep-cap';
    if (used >= cap) capLine.classList.add('warn');
    const hint = this.add('p', 'İpucu: maden → rafineri → depo → inşa', 'hint', pane);
    hint.title = 'Madenler ham madde çıkarır, rafineri yapısal alaşım ve iletken tel, atölye bileşen üretir; depo kapasiteyi artırır; inşaat siparişi malzemeyi ayırır ve ekip çalıştıkça tüketir.';
    hint.dataset.role = 'ep-hint';
    const fr = this.add('div', '', 'lp-row', pane);
    fr.dataset.role = 'ep-filter';
    for (const [k, text] of [['used', 'Kullanılan'], ['raw', 'Ham'], ['made', 'İşlenmiş'], ['short', 'Eksik'], ['all', 'Katalog']] as const) this.button(text, `Kaynak listesi: ${text.toLocaleLowerCase('tr')}`, () => ((this.shown = k), this.render()), fr, this.shown === k).dataset.filter = k;
    const reasons = materialReasons(plan);
    const table = this.add('table', '', 'ep-table', pane);
    table.dataset.role = 'ep-stock';
    const hr = this.add('tr', '', undefined, this.add('thead', '', undefined, table));
    for (const h of ['Kaynak', 'Stok', 'Rez.', '±/sa', 'Kalan']) this.add('th', h, undefined, hr);
    const tb = this.add('tbody', '', undefined, table);
    const locked: string[] = [];
    for (const m of MATERIALS) {
      const st = col.stock[m] ?? 0;
      // Locked for this state, not for good: once researched (or held) a material has its line.
      if (lockedReason(m, me)) {
        locked.push(MATERIAL_LABEL[m].toLowerCase());
        if (m === 'water') continue;
        if (!st) {
          // ENDÜSTRİ-2.1: what cannot be had yet is in the catalogue with its reason, not among what the colony works with.
          if (this.shown === 'all') {
            const tr = this.add('tr', '', 'locked', tb);
            this.openRow(tr, m);
            this.add('td', `${MATERIAL_GLYPH[m]} ${MATERIAL_LABEL[m]}`, undefined, tr);
            this.add('td', lockedReason(m, me)!, undefined, tr).colSpan = 4;
          }
          continue;
        }
      }
      const rs = plan.reserved[m] ?? 0;
      const d = plan.delta[m] ?? 0;
      const tgt = targetOf(col, m);
      // Nothing there, nothing coming and nothing waiting for it: only the catalogue lists it. A basic class at zero always shows.
      const idle = !st && !rs && !d && !(col.need?.[m] ?? 0) && col.targets[m] === undefined && !BASIC.has(m);
      if (this.shown === 'all' ? false : this.shown === 'used' ? idle : !st && !rs && !d && !tgt) continue;
      const raw = (RESOURCES as readonly string[]).includes(m);
      if (this.shown === 'raw' ? !raw : this.shown === 'made' ? raw : this.shown === 'short' ? !tgt || st >= tgt : false) continue;
      const tr = this.add('tr', '', undefined, tb);
      this.openRow(tr, m);
      if (d < 0 || st < Math.min(tgt, 100)) tr.classList.add('warn');
      this.add('td', `${MATERIAL_GLYPH[m]} ${MATERIAL_LABEL[m]}`, undefined, tr);
      this.add('td', kfmt(st), undefined, tr);
      this.add('td', rs ? kfmt(rs) : '', undefined, tr);
      this.add('td', d ? signed(d) : '0', undefined, tr);
      this.add('td', timeLeft(st, d), undefined, tr);
    }
    if (reasons.general.length) this.add('p', `Durum: ${reasons.general.join('; ')}`, 'warn', pane).dataset.role = 'ep-reasons';
    const mineNotes = [...reasons.by.entries()].map(([m, l]) => `${MATERIAL_LABEL[m]}: ${l[0]}`);
    if (mineNotes.length) this.add('p', mineNotes.slice(0, 3).join('; '), 'warn', pane).dataset.role = 'ep-mine-notes';
    flowPanel(pane, s, col, plan, this.flowOpen, (o) => {
      if (o === this.flowOpen) return;
      this.flowOpen = o;
      this.render();
    });
    tailingsPanel(pane, me, col, body, (cmd) => this.send(cmd));
    this.add('p', `${locked.length > 1 ? `Kilitli (Nadir element çıkarımı): ${locked.filter((x) => x !== 'su').join(', ')}. ` : ''}Su/çözücü pompayla alınır, kazılmaz.`, 'hint', pane).dataset.role = 'ep-locked';
  }

  private openRow(tr: HTMLElement, m: Material): void {
    tr.dataset.material = m;
    tr.tabIndex = 0;
    tr.setAttribute('aria-label', `${MATERIAL_LABEL[m]} ayrıntısı`);
    tr.onclick = () => this.openMaterial(m);
    tr.onkeydown = (e) => (e.key === 'Enter' ? this.openMaterial(m) : undefined);
  }
  /** Where a detail was opened from: "back" returns there. */
  private from: { tab: EconomyTab; material: Material | null; scroll: number }[] = [];
  private materialReturn: (() => void) | null = null;
  /** LOJİSTİK-1.1: the one detail of a matter, from anywhere. */
  openMaterial(m: Material, fromMap?: () => void): void {
    if (this.tab === 'res' && this.material === m && this.open) return;
    if (fromMap) {
      this.materialReturn = fromMap;
      this.from = [];
    } else if (this.open) {
      this.from.push({ tab: this.tab, material: this.tab === 'res' ? this.material : null,
        scroll: this.el.querySelector<HTMLElement>('.ep-pane')?.scrollTop ?? 0 });
    } else this.from = [];
    if (this.from.length > 12) this.from.shift();
    this.material = m;
    // Every matter starts from the same small order: an amount chosen for one is not taken over by another.
    this.matUi.n = newMaterialUi().n;
    this.tab = 'res';
    if (this.open) this.render();
    else this.toggle(true);
  }
  /** BİLİM-1: where the panel stands, to come back to after a visit elsewhere. */
  spot(): { label: string; back: () => void } {
    const at = { tab: this.tab, bodyId: this.bodyId, sector: this.sector, material: this.tab === 'res' ? this.material : null,
      from: [...this.from], materialReturn: this.materialReturn, review: this.review, pick: this.pick, slot: this.slot, layer: this.layer, tier: this.tier };
    const scroll = this.el.querySelector<HTMLElement>('.ep-pane')?.scrollTop ?? 0;
    const back = (): void => {
      if (!this.open) this.toggle(true, at.tab);
      Object.assign(this, at);
      this.render();
      const pane = this.el.querySelector<HTMLElement>('.ep-pane');
      if (pane) pane.scrollTop = scroll;
    };
    return { label: at.material ? MATERIAL_LABEL[at.material] : 'Ekonomi', back };
  }
  private leave(): void {
    this.material = null;
    this.from = [];
    this.materialReturn = null;
    this.review = null;
    this.decisionBack = null;
  }
  /** One step back from a detail; false: none is open. */
  closeMaterial(): boolean {
    if (!this.open || this.tab !== 'res' || !this.material) return false;
    const to = this.from.pop();
    if (!to && this.materialReturn) {
      const back = this.materialReturn;
      this.materialReturn = null;
      back();
      return true;
    }
    this.tab = to?.tab ?? 'res';
    this.material = to?.material ?? null;
    this.render();
    const pane = this.el.querySelector<HTMLElement>('.ep-pane');
    if (pane && to) pane.scrollTop = to.scroll;
    return true;
  }

  // ------------------------------------------------------------ build
  private ownedSectors(me: PoliticalState, col: Colony): number[] {
    const body = this.host.state.bodies.find((b) => b.id === col.bodyId)!;
    return body.sectors.filter((x) => x.owner === me.id).map((x) => x.index);
  }

  private build(pane: HTMLElement, me: PoliticalState, col: Colony, f: ColonyFlows): void {
    const s = this.host.state;
    const body = s.bodies.find((b) => b.id === col.bodyId)!;
    const owned = this.ownedSectors(me, col);
    // KOMPLEKS-1: without a chosen tile, start on a lived-in one with a free slot (the first tiles are full from the start).
    if (this.sector === null || !owned.includes(this.sector)) {
      const free = owned.filter((i) => macroSlots(body, body.sectors[i]!).some((q, k) => q.usable && !complexAtSlot(body.sectors[i]!, k)));
      this.sector = free.find((i) => body.sectors[i]!.population > 0) ?? free.find((i) => body.sectors[i]!.macro?.length) ?? free[0] ?? owned[0] ?? null;
    }
    if (this.sector === null) {
      this.add('p', 'Sahip olunan sektör yok.', undefined, pane);
      return;
    }
    if (this.review && 'none' in this.review) this.add('p', this.review.none, 'hint', pane).dataset.role = 'q1-review-reason';
    const row = this.add('div', '', 'lp-row', pane);
    row.dataset.role = 'ep-sector';
    this.add('label', 'Sektör', undefined, row).htmlFor = 'ep-sector-select';
    const sel = this.add('select', '', undefined, row);
    sel.id = 'ep-sector-select';
    for (const i of owned) {
      const sec = body.sectors[i]!;
      const nb = Object.values(sec.buildings).reduce((a, v) => a + v, 0);
      const o = this.add('option', `s${i} · ${nb} yapı${sec.population ? ` · ${kfmt(sec.population)} kişi` : ''}`, undefined, sel);
      o.value = String(i);
      o.selected = i === this.sector;
    }
    sel.onchange = () => ((this.sector = Number(sel.value)), (this.pick = null), (this.slot = null), this.render());
    this.button('Yüzey', 'Yüzey katmanı', () => ((this.layer = 'surface'), (this.pick = null), this.render()), row, this.layer === 'surface');
    this.button('Yeraltı', 'Yeraltı katmanı', () => ((this.layer = 'underground'), (this.pick = null), this.render()), row, this.layer === 'underground');
    const sec = body.sectors[this.sector]!;
    const crew = f.buildCrew;
    this.add('p', `İnşaat ekibi ${crew} kişi · aktif sipariş ${Math.min(f.orderCap, col.orders.filter((o) => !o.paused).length)}/${f.orderCap} (kuyruk ${col.orders.length}) · ${this.layer === 'underground' ? `yeraltı yuvası ${sec.excavatedSlots}/${maxUndergroundSlots(sec.undergroundDepthM)}` : `stil: ${familyOf(s.species[me.speciesIndex]?.style ?? 'lattice').name}${s.species[me.speciesIndex]?.style === 'fiber' ? ' (eski lif stili)' : ''}`}`, 'hint', pane).dataset.role = 'ep-crew';
    const bs = sectorBuildStatus(s, me, col, sec.index);
    const st = this.add('p', `s${sec.index}: habitat ${bs.habitat ? 'uygun' : 'uygunsuz (yalnız uygun yapılar)'} · modül yeri ${bs.slots[0]}/${bs.slots[1]} · enerji: ${POWER_STATUS[bs.power]}`, undefined, pane);
    st.dataset.role = 'ep-sector-status';
    if (!bs.habitat || bs.slots[0] >= bs.slots[1] || bs.power === 'none') st.classList.add('warn');
    // F6.3-01: grid access of the sector and the automatic link preference (saved with the state).
    const gr = this.add('div', '', 'lp-row', pane);
    const gt = this.add('small', `Şebeke: ${bs.grid.text}`, bs.grid.kind === 'connected' ? undefined : 'warn', gr);
    gt.dataset.role = 'ep-grid-access';
    gt.dataset.kind = bs.grid.kind;
    const auto = autoGridOn(me);
    const ag = this.button(`Otomatik şebeke: ${auto ? 'açık' : 'kapalı'}`, 'Yeni tüketici yapısıyla birlikte gerekli düğüm hattını sipariş et', () => this.send({ type: 'setAutoGrid', on: !auto }), gr, auto);
    ag.dataset.role = 'ep-autogrid';
    let chosen: Preview | null = null;
    let hidden = 0;
    const style = s.species[me.speciesIndex]?.style ?? 'lattice';
    // F6.3-06: cards use the same art profile as the map (own species' base element).
    const art = { base: s.species[me.speciesIndex]?.design.biochem ?? 'carbon' } as const;
    // Categories; by default only what can be ordered here now, the rest on request with its reason.
    for (const [cat, types] of CATALOG) {
      // KOMPLEKS-1: a full tile hides most entries; say why instead of showing a short list.
      if (this.layer === 'surface' && !macroSlots(body, sec).some((q, k) => q.usable && !complexAtSlot(sec, k))) this.add('p', 'Bu karoda boş yuva yok: yalnız var olan komplekslere modül eklenebilir. Yeni yapı için başka karo seçin.', 'hint', pane).dataset.role = 'ep-full';
      const list = this.add('div', '', 'ep-catalog', pane);
      list.dataset.role = 'ep-catalog';
      list.dataset.category = cat;
      const all: (BuildingType | 'excavate')[] = [...types];
      if (cat === 'Yaşam' && this.layer === 'underground') all.push('excavate');
      let shown = 0;
      for (const t of all) {
        const p = t === 'excavate' ? excavatePreview(s, me.id, body.id, sec.index, maxUndergroundSlots(sec.undergroundDepthM)) : buildPreview(s, me.id, body.id, sec.index, t, this.layer, t === this.pick && this.layer === 'surface' ? this.slot : null, this.layer === 'surface' ? { tier: this.tierOf(t), f } : { f });
        if (t === this.pick) chosen = p;
        if (!p.ok && !this.showLocked && t !== this.pick) {
          hidden++;
          continue;
        }
        if (!shown++) this.add('span', cat, 'ep-cat', list);
        const label = t === 'excavate' ? 'Kazı (yuva)' : BUILDING_STYLE[t].label;
        const b = this.button(`${label}${p.ok ? '' : ' ✕'}`, `${label}: ${p.ok ? 'önizle' : (p.reason ?? '')}`, () => ((this.pick = this.pick === t ? null : t), (this.slot = null), this.render()), list, t === this.pick);
        b.dataset.building = t;
        b.dataset.key = `card:${t}`;
        if (!p.ok) b.classList.add('blocked');
        // F6.2-05: visual build card: procedural picture, cost, staff and the lock reason.
        b.classList.add('ep-card');
        if (t !== 'excavate') {
          const url = buildingIcon(style, t, BUILDING_STYLE[t].color, 0, art);
          if (url) {
            const img = document.createElement('img');
            img.src = url;
            img.alt = '';
            img.className = 'ep-card-img';
            b.prepend(img);
          }
          // K2-4: what it is for and what one module really brings here, before the price.
          this.add('small', BUILDING_WHAT[t], 'ep-card-sub', b);
          this.add('small', factLine(effectFacts(s, me, body, sec, t, this.layer === 'surface' ? unitsOf(t, this.tierOf(t)) : 1)), 'ep-card-gain', b).dataset.role = 'ep-gain';
          const [job, n] = BUILDING_JOBS[t] ?? [null, 0];
          const top = Object.entries(p.cost).sort((x, y) => (y[1] as number) - (x[1] as number)).slice(0, 2).map(([m, v]) => `${v} ${MATERIAL_GLYPH[m as Material].slice(1)}`).join(' · ');
          this.add('small', `${top || 'bedelsiz'}${job ? ` · ${n} işçi` : ''}`, 'ep-card-sub', b).title = job ? `${n} işçi: ${JOB_LABEL[job]}` : '';
          if (!p.ok && p.reason) this.add('small', p.reason.length > 60 ? `${p.reason.slice(0, 58)}…` : p.reason, 'ep-card-why', b);
        }
      }
      if (!shown) list.remove();
    }
    // F6.2-02/05: ready plans: one order group founds a complex with its modules on a macro slot.
    if (this.layer === 'surface') {
      const cx = this.add('div', '', 'ep-catalog ep-complexes', pane);
      cx.dataset.role = 'ep-complexes';
      this.add('span', 'Hazır kompleksler', 'ep-cat', cx);
      for (const id of COMPLEX_TEMPLATE_IDS) {
        // F6.3-CLOSE-03: seabed templates are offered only on a liquid sector (and land ones stay listed).
        if (templateMedium(id) === 'liquid' && !isOcean(body, sec)) continue;
        const tp = COMPLEX_TEMPLATES[id];
        const cp = planTemplate(s, me.id, body.id, sec.index, id, null);
        const card = this.add('div', '', `ep-card ep-complex${cp.ok ? '' : ' blocked'}`, cx);
        card.dataset.template = id;
        card.dataset.key = `cx:${id}`;
        const mods = tp.picks.flatMap((q) => Array.from({ length: q.n }, () => ({ type: q.type as BuildingType })));
        this.add('strong', `${tp.label} (${mods.length} modül)`, undefined, card);
        this.add('small', `${tp.picks.map((q) => `${q.n} ${BUILDING_STYLE[q.type].label}`).join(' + ')} · ${matText(cp.cost)} · iş ${kfmt(cp.work)} kişi-sa${cp.hours !== null ? ` (~${cp.hours} sa)` : ''}${cp.foot ? ` · yuva ${cp.foot[0] + 1}` : ''}${cp.depot ? ` · depo s${cp.depot.sector} (~${cp.depot.travelH} sa)` : ''}`, 'ep-card-sub', card);
        if (cp.gridPlan) this.add('small', `+ şebeke hattı ${cp.gridPlan.pylons.length} düğüm · ${matText(cp.gridPlan.cost)}`, 'ep-card-sub', card).dataset.role = 'ep-complex-grid';
        else if (cp.grid && cp.grid.kind !== 'connected') this.add('small', `Şebeke: ${cp.grid.text}`, 'ep-card-why', card).dataset.role = 'ep-complex-grid';
        if (!cp.ok) this.add('small', cp.reason ?? '', 'ep-card-why', card).dataset.role = 'ep-complex-why';
        const placing = this.complexPick === id;
        // F6.3-04: place on the map first (green/red ghost over the real footprint from the same plan), then order there.
        const pl = this.button(placing ? 'Yerleştirmeyi bitir' : 'Haritada yerleştir', placing ? 'Kompleks yerleştirmeyi kapat' : `${tp.label}: haritada ayak izini göster; sektöre dokunarak taşıyın`, () => {
          this.complexPick = placing ? null : id;
          this.pick = null;
          if (!placing) this.slot = null;
          // The panel shrinks to a side column while placing, so the ghost on the map is seen; the card
          // keeps its place on screen through the reflow (anchor by its stable key).
          const anchor = () => this.el.querySelector<HTMLElement>(`[data-key="cx:${id}"]`);
          const top0 = anchor()?.getBoundingClientRect().top;
          this.el.classList.toggle('placing', !placing);
          this.render();
          const paneEl = this.el.querySelector<HTMLElement>('.ep-pane');
          const top1 = anchor()?.getBoundingClientRect().top;
          if (paneEl && top0 !== undefined && top1 !== undefined) paneEl.scrollTop += top1 - top0;
          if (!placing) this.host.focusSurface?.(body.id, sec.index);
        }, card, placing);
        pl.dataset.role = 'ep-complex-place';
        const cpAt = placing ? planTemplate(s, me.id, body.id, sec.index, id, this.slot) : cp;
        if (placing) card.appendChild(cardPreview(s, me.id, { family: tp.family, width: 1, modules: mods }, { sealed: isOcean(body, sec), ghost: cpAt.ok }));
        if (placing) this.add('small', cpAt.ok ? `Konum: yuva ${cpAt.foot![0] + 1} uygun` : `Konum uygun değil: ${cpAt.reason ?? ''}`, cpAt.ok ? 'ep-card-sub' : 'ep-card-why', card).dataset.role = 'ep-complex-at';
        const reach = placing ? this.ghost()?.mines : null;
        if (reach) mineList(card, reach, 'ep-mines');
        const field = placing ? this.ghost()?.sky : null;
        if (field) skyList(card, field, () => ((this.ghostMemo = null), this.render()), 'ep-sky');
        const go = this.button('Kompleksi sipariş ver', `${tp.label} siparişi ver`, () => {
          this.send({ type: 'buildComplex', bodyId: body.id, sector: sec.index, template: id, ...(placing && cpAt.foot ? { slot: cpAt.foot[0] } : {}) });
          this.complexPick = null;
          this.el.classList.remove('placing');
        }, card);
        go.disabled = !cpAt.ok;
        go.dataset.role = 'ep-complex-order';
      }
    }
    if (hidden || this.showLocked) {
      const tg = this.button(this.showLocked ? 'Yalnız yapılabilenler' : `Yapılamayanları göster (${hidden})`, 'Yapılamayan yapıları göster/gizle', () => ((this.showLocked = !this.showLocked), this.render()), pane);
      tg.dataset.role = 'ep-show-locked';
    }
    if (this.pick && chosen) {
      const t = this.pick;
      const box = this.add('div', '', 'ep-detail', pane);
      box.dataset.role = 'ep-preview';
      const label = t === 'excavate' ? 'Kazı' : BUILDING_STYLE[t].label;
      const review = this.review && 'building' in this.review && this.review.building === t && this.review.sector === sec.index && this.review.layer === this.layer ? this.review : null;
      const approved = review !== null && this.approvedReview === review;
      this.add('p', `${label} · s${sec.index} ${this.layer === 'surface' ? 'yüzey' : 'yeraltı'} · ${chosen.effect}`, undefined, box);
      if (review) this.add('p', review.reason, 'hint', box).dataset.role = 'q1-review-reason';
      costRow(box, 'Maliyet', chosen.cost, col.stock, 'ep-cost', ` · iş ${kfmt(chosen.work)} kişi-sa · süre ${chosen.hours === null ? 'ekip yok' : `~${chosen.hours} sa`}${chosen.powerKw ? ` · güç ${chosen.powerKw} kW` : ''} · ${this.layer === 'surface' ? 'modül yeri' : 'alan'} ${chosen.slots[0]}/${chosen.slots[1]}${chosen.depot ? ` · depo s${chosen.depot.sector}, ${chosen.depot.dist} sektör (yol ~${chosen.depot.travelH} sa)` : ''}`);
      if (chosen.grid) {
        const gp = chosen.gridPlan;
        const line = this.add('p', gp ? `Şebeke hattı birlikte sipariş edilir: ${gp.pylons.length} düğüm (sektör ${gp.pylons.map((x) => x.sector).join(', ')}) · ${matText(gp.cost)} · iş ${kfmt(gp.work)} kişi-sa` : `Şebeke: ${chosen.grid.text}`, chosen.grid.kind === 'connected' || gp ? 'hint' : 'warn', box);
        line.dataset.role = 'ep-grid-plan';
      }
      const reach = t === 'mine' ? this.ghost()?.mines : null;
      if (reach) mineList(box, reach, 'ep-mines');
      const field = t === 'observatory' ? this.ghost()?.sky : null;
      if (field) skyList(box, field, () => ((this.ghostMemo = null), this.render()), 'ep-sky');
      // KOMPLEKS-1: a surface building is a module: its size, and where it goes (a free place, a larger complex or a new one).
      const placing = t !== 'excavate' && t !== 'pylon' && this.layer === 'surface';
      if (placing) {
        if (MODULE_UNITS[t].l !== undefined) {
          const tr = this.add('div', '', 'lp-row', box);
          tr.dataset.role = 'ep-tier';
          for (const q of ['s', 'l'] as const) this.button(`${q === 's' ? 'Normal' : 'Geniş'} modül (${MODULE_UNITS[t][q]} yapı)`, `${label} modülünün boyu; maliyet ve iş aynı oranda`, () => ((this.tier = q), this.render()), tr, this.tier === q).dataset.tier = q;
        }
        const prow = this.add('div', '', 'lp-row ep-place', box);
        prow.dataset.role = 'ep-place';
        this.add('span', `Yer: ${chosen.complex ? `${chosen.complex} · yuva ${chosen.slot! + 1}` : '—'}`, undefined, prow).dataset.role = 'ep-slot';
        for (let k = 0; k < MACRO_SLOTS; k++) this.button(String(k + 1), `Yuva ${k + 1}`, () => ((this.slot = k), this.render()), prow, this.slot === k).dataset.slot = String(k);
        this.button('Otomatik', 'Önce boş modül yeri, sonra büyütme, sonra yeni kompleks', () => ((this.slot = null), this.render()), prow, this.slot === null).dataset.role = 'ep-slot-auto';
        this.add('p', 'İpucu: gezegende bir karoya dokunarak yeri seçebilirsiniz; ayrıntılı kuruluş sağdaki karo panelinde.', 'hint', box);
      }
      if (!chosen.ok && !approved) {
        this.add('p', `Yapılamaz: ${chosen.reason}`, 'warn', box).dataset.role = 'ep-preview-reason';
        techLinks(box, chosen.reason);
        if (chosen.hours === null && chosen.depot) this.button('İşgücünü göster', 'İnşa işgücünü aç', () => goTo({ to: 'panel', panel: 'work', fromDecision: true }), box);
        if (chosen.grid && chosen.grid.kind !== 'connected' && !chosen.gridPlan) this.button('Enerjiyi göster', 'Şebeke durumunu aç', () => goTo({ to: 'panel', panel: 'grid', fromDecision: true }), box);
      }
      const actions = this.add('div', '', 'q1-build-actions', box);
      const go = this.button(approved ? 'Sipariş gönderildi' : 'Siparişi ver', approved ? `${label} siparişi gönderildi` : `${label} siparişi ver`, () => {
        if (review) {
          if (this.approvedReview === review) return;
          this.approvedReview = review;
          this.follow = { bodyId: body.id, sector: sec.index, building: review.building, minId: s.nextId, tick: s.tick };
        }
        if (t === 'excavate') this.send({ type: 'excavate', bodyId: body.id, sector: sec.index });
        else this.send({ type: 'build', bodyId: body.id, sector: sec.index, building: t, layer: this.layer, ...(placing && this.slot !== null ? { slot: this.slot } : {}), ...(placing && this.tierOf(t) === 'l' ? { tier: 'l' as const } : {}) });
        this.slot = null;
        if (review) this.render();
      }, actions);
      go.disabled = approved || !chosen.ok;
      go.dataset.role = 'ep-order';
      if (approved) this.button('İşi izle', `${label} işini kuyrukta izle`, () => {
        this.review = null;
        this.tab = 'queue';
        this.render();
      }, actions).dataset.role = 'q1-track-order';
    }
  }

  // ------------------------------------------------------------ queue
  private queue(pane: HTMLElement, me: PoliticalState, col: Colony, f: ColonyFlows): void {
    const body = this.host.state.bodies.find((b) => b.id === col.bodyId)!;
    const follow = this.follow;
    if (follow?.bodyId === body.id && body.sectors[follow.sector]?.owner === me.id) {
      const box = this.add('section', '', 'q1-follow', pane);
      box.dataset.role = 'q1-follow';
      this.add('strong', `${BUILDING_STYLE[follow.building].label} · s${follow.sector}`, undefined, box);
      const order = col.orders.find(o => o.id === follow.id);
      const cx = body.sectors[follow.sector]?.macro?.find(c => c.id === follow.complex);
      if (order) {
        this.add('p', orderEta(order, this.host.state.tick, f.efficiency), 'hint', box);
        orderDetails(box, order, col);
        this.button('İptal et', 'Bu işi iptal et (kalan malzeme döner)', () => this.send({ type: 'order', bodyId: body.id, orderId: order.id, op: 'cancel' }), box).dataset.role = 'q1-cancel';
      } else if (follow.done) {
        this.add('p', 'İnşa tamamlandı. Çalışma koşullarını yapının bulunduğu karoda görün.', 'hint', box);
        const show = () => cx ? this.host.openComplex(body.id, follow.sector, cx.id) : goTo({ to: 'tile', bodyId: body.id, sector: follow.sector, layer: 'surface' });
        this.button('Yapıyı aç', 'Tamamlanan yapının kartını aç', show, box).dataset.role = 'q1-built';
      } else {
        this.add('p', this.host.state.tick === follow.tick ? 'Emir bir sonraki oyun adımını bekliyor.' : 'İş kuyrukta bulunmuyor.', 'hint', box);
      }
    }
    this.complexes(pane, me, col, body);
    this.add('h4', 'İnşaat kuyruğu', undefined, pane);
    if (!col.orders.length) {
      this.add('p', 'Kuyruk boş. İnşa sekmesinden sipariş verin veya bir bölgeyi otomatiğe alın.', 'hint', pane);
      return;
    }
    // F5.1-03: the hourly crew assignment (o.crew) is the truth; depots field a limited number of crews.
    const active = col.orders.filter((o) => o.crew !== undefined);
    const per = active.length ? Math.floor((active[0]!.crew! * f.efficiency) / 1000) : 0;
    const booked = active.reduce((a, o) => a + (o.crew ?? 0), 0);
    this.add('p', `Aynı anda en çok ${f.orderCap} sipariş çalışır (nüfusla artar); her depo sınırlı ekip çıkarır (çekirdek 3, depo binası başına +2). Ekip ${f.buildCrew} kişi, atanan ${booked} kişi, sipariş başına ~${per} kişi-sa/sa.`, 'hint', pane).dataset.role = 'ep-crews';
    col.orders.forEach((o, i) => {
      const row = this.add('div', '', 'lp-job ep-order', pane);
      row.dataset.order = String(o.id);
      const cx = body.sectors[o.sector]?.macro?.find((c) => c.id === o.complex);
      const units = (o.units ?? 1) > 1 ? ` ×${o.units}` : '';
      const what = o.fit ? FIT.get(o.fit)!.name : o.building ? `${BUILDING_STYLE[o.building].label}${units}` : o.kind === 'excavate' ? 'yuva' : o.kind === 'claim' ? '(toprak)' : cx ? complexLabel(cx) : 'kompleks';
      this.add('span', `${o.kind === 'hull' && cx?.width ? 'Büyütme' : ORDER_LABEL[o.kind]} ${what} · s${o.sector}${o.layer === 'underground' ? ' (yeraltı)' : ''}${o.building && cx ? ` · ${complexLabel(cx)}` : ''} · ${orderEta(o, this.host.state.tick, f.efficiency)}${o.depot !== undefined && o.crew ? ` (depo s${o.depot})` : ''}${total(o.held) ? ` · ayrılmış ${matText(o.held)}` : ''}`, undefined, row);
      const op = (x: 'pause' | 'resume' | 'cancel' | 'top') => this.send({ type: 'order', bodyId: col.bodyId, orderId: o.id, op: x });
      if (i > 0) this.button('⤒', `Sipariş ${o.id} başa al`, () => op('top'), row);
      this.button(o.paused ? '▶' : '⏸', o.paused ? `Sipariş ${o.id} sürdür` : `Sipariş ${o.id} duraklat`, () => op(o.paused ? 'resume' : 'pause'), row);
      this.button('✕', `Sipariş ${o.id} iptal (ayrılan malzeme geri döner)`, () => op('cancel'), row);
    });
  }

  /** KOMPLEKS-1: every complex of the colony in one list; a row opens it in the tile panel. */
  private complexes(pane: HTMLElement, me: PoliticalState, col: Colony, body: Body): void {
    const rows = body.sectors.filter((q) => q.owner === me.id).flatMap((q) => (q.macro ?? []).map((c) => ({ q, c })));
    const used = rows.reduce((a, r) => a + r.c.modules.length, 0);
    this.add('h4', `Kompleksler (${rows.length}) · modül ${used}/${rows.reduce((a, r) => a + capacityOf(r.c), 0)}`, undefined, pane);
    const box = this.add('div', '', 'ep-cxlist', pane);
    box.dataset.role = 'ep-cxlist';
    for (const { q, c } of rows) {
      const pend = pendingModules(col, c.id, true);
      const b = this.button(`s${q.index} · ${complexLabel(c)} · ${c.width === 0 ? 'kuruluyor' : `${c.modules.length}${pend ? `+${pend}` : ''}/${capacityOf(c)}`}${c.want && c.width ? ' · büyüyor' : ''}${c.legacy ? ' · eski düzen' : ''}`, `${complexLabel(c)}: karo panelinde aç`, () => this.host.openComplex(body.id, q.index, c.id), box);
      b.dataset.complex = String(c.id);
    }
    if (!rows.length) this.add('p', 'Henüz kompleks yok: gezegende bir karonuza dokunup boş yuvada İnşa seçin.', 'hint', pane);
  }

  // ------------------------------------------------------------ grid
  private grid(pane: HTMLElement, col: Colony, plan: EconomyPlan): void {
    const g = plan.grid;
    if (!g.components.length) this.add('p', 'Şebeke yok: güneş/jeotermal santrali ve direk kurun. Temel yaşam (çiftlik, pompa, konut) güç istemez.', 'warn', pane);
    g.components.forEach((c, i) => {
      const p = this.add('p', `Şebeke ${i + 1}: düğüm s${c.nodes.join(', s')} · üretim ${c.genKw} kW · talep ${c.demandKw} kW · karşılanan ${c.servedKw} kW${c.batteries ? ` · batarya ${c.charge}/${c.capacity} kWh` : ''}`, undefined, pane);
      p.dataset.role = 'ep-grid-comp';
      if (c.servedKw < c.demandKw) p.classList.add('warn');
      const sat = POWER_USES.filter((u) => c.satisfaction[u] < 1000).map((u) => `${POWER_LABEL[u]} %${Math.floor(c.satisfaction[u] / 10)}`);
      if (sat.length) this.add('p', `Kısıntı: ${sat.join(', ')}`, 'warn', pane);
    });
    if (g.unconnected.length) this.add('p', `Bağlantısız tüketici sektörleri: s${g.unconnected.join(', s')} — yakına direk (en çok 1 sektör) kurun.`, 'warn', pane).dataset.role = 'ep-unconnected';
    this.add('h4', 'Güç önceliği (kısıntıda önce üstteki)', undefined, pane);
    const order = col.powerOrder;
    order.forEach((u, i) => {
      const row = this.add('div', '', 'lp-job', pane);
      row.dataset.power = u;
      this.add('span', `${i + 1}. ${POWER_LABEL[u]}`, undefined, row);
      if (i > 0)
        this.button('↑', `${POWER_LABEL[u]} önceliğini yükselt`, () => {
          const p = [...order];
          [p[i - 1], p[i]] = [p[i]!, p[i - 1]!];
          this.send({ type: 'setPowerOrder', bodyId: col.bodyId, order: p });
        }, row);
    });
  }

  // ------------------------------------------------------------ zones + demolition
  private zones(pane: HTMLElement, me: PoliticalState, col: Colony, f: ColonyFlows): void {
    const s = this.host.state;
    const body = s.bodies.find((b) => b.id === col.bodyId)!;
    const n = body.sectors.length;
    const owned = this.ownedSectors(me, col);
    for (const z of col.zones) {
      const box = this.add('div', '', 'ep-detail', pane);
      box.dataset.zone = String(z.id);
      this.add('p', `${z.name} · ${ZONE_LABEL[z.kind]} · s${z.from}–s${z.to}${z.layer === 'underground' ? ' yeraltı' : ''} · bütçe ${z.spent}/${z.budget} t/gün`, undefined, box);
      const row = this.add('div', '', 'lp-row', box);
      for (const a of ZONE_AUTO) this.button(AUTO_LABEL[a], `${z.name}: ${AUTO_LABEL[a]}`, () => this.send({ type: 'zone', bodyId: col.bodyId, op: 'set', zoneId: z.id, auto: a }), row, z.auto === a);
      this.button('−', `${z.name} bütçesini azalt`, () => this.send({ type: 'zone', bodyId: col.bodyId, op: 'set', zoneId: z.id, budget: Math.max(0, z.budget - 250) }), row).disabled = z.budget <= 0;
      this.button('+', `${z.name} bütçesini artır`, () => this.send({ type: 'zone', bodyId: col.bodyId, op: 'set', zoneId: z.id, budget: z.budget + 250 }), row);
      this.button('Sil', `${z.name} bölgesini sil`, () => this.send({ type: 'zone', bodyId: col.bodyId, op: 'remove', zoneId: z.id }), row);
      this.button('Şablon', `${z.name} şablon olarak kaydet`, () => this.send({ type: 'zoneTemplate', op: 'save', bodyId: col.bodyId, zoneId: z.id }), row).dataset.role = 'ep-template-save';
      if (z.auto === 'full') {
        // F6.3-CLOSE-03: a full-auto zone states what it would order next, or why it holds.
        const sg = suggestBuild(s, me, col, f, rangeSectors(z.from, z.to, n), z.kind, z.plan);
        this.add('p', 'none' in sg ? `Otomatik bekliyor: ${sg.none}` : `Sıradaki: ${BUILDING_STYLE[sg.building].label} s${sg.sector} — ${sg.reason}`, 'none' in sg ? 'hint' : undefined, box).dataset.role = 'ep-zone-status';
      }
      if (z.auto === 'semi') {
        const sg = suggestBuild(s, me, col, f, rangeSectors(z.from, z.to, n), z.kind, z.plan);
        if ('none' in sg) this.add('p', `Öneri yok: ${sg.none}`, 'hint', box);
        else {
          const r = this.add('div', '', 'lp-row', box);
          r.dataset.role = 'ep-suggest';
          this.add('span', `Öneri: ${BUILDING_STYLE[sg.building].label} s${sg.sector} — ${sg.reason}`, undefined, r);
          this.button('Uygula', 'Öneriyi uygula', () => this.send({ type: 'build', bodyId: col.bodyId, sector: sg.sector, building: sg.building, layer: sg.layer }), r);
        }
      }
    }
    if (!col.zones.length) this.add('p', 'Bölge yok. Bir aralık seçip türünü belirleyin; "Otomatik" bölgeler bütçe içinde kendi siparişini verir.', 'hint', pane);
    const lo = owned[0] ?? 0;
    if (!owned.includes(this.zoneForm.from)) this.zoneForm = { ...this.zoneForm, from: lo, to: lo };
    const form = this.add('div', '', 'lp-row', pane);
    form.dataset.role = 'ep-zone-form';
    this.sectorSelect(form, owned, this.zoneForm.from, (v) => (this.zoneForm.from = v), 'Bölge başlangıcı');
    this.sectorSelect(form, owned, this.zoneForm.to, (v) => (this.zoneForm.to = v), 'Bölge sonu');
    const kind = this.add('select', '', undefined, form);
    kind.setAttribute('aria-label', 'Bölge türü');
    for (const k of ZONE_KINDS) {
      const o = this.add('option', ZONE_LABEL[k], undefined, kind);
      o.value = k;
      o.selected = k === this.zoneForm.kind;
    }
    kind.onchange = () => (this.zoneForm.kind = kind.value as ZoneKind);
    this.button('Bölge ekle', 'Bölge ekle', () => this.send({ type: 'zone', bodyId: col.bodyId, op: 'add', from: this.zoneForm.from, to: this.zoneForm.to, kind: this.zoneForm.kind }), form);
    // Brush: start the range at the sector selected on the map.
    const sel = this.host.selectedSector();
    if (sel && sel.bodyId === col.bodyId && owned.includes(sel.index)) {
      const br = this.button(`Fırça: s${sel.index}`, 'Bölge aralığını seçili sektöre göre ayarla', () => {
        const f = this.zoneForm;
        if (f.from === sel.index || !owned.includes(f.from)) this.zoneForm = { ...f, from: sel.index, to: sel.index };
        else this.zoneForm = { ...f, to: sel.index };
        this.render();
      }, form);
      br.dataset.role = 'ep-brush';
    }
    this.templates(pane, me, col, owned);

    this.add('h4', 'Toplu yıkım', undefined, pane);
    if (!owned.includes(this.demo.from)) this.demo = { ...this.demo, from: lo, to: lo };
    const dr = this.add('div', '', 'lp-row', pane);
    dr.dataset.role = 'ep-demolish';
    const re = () => ((this.demo.armed = false), this.render());
    this.sectorSelect(dr, owned, this.demo.from, (v) => ((this.demo.from = v), re()), 'Yıkım başlangıcı');
    this.sectorSelect(dr, owned, this.demo.to, (v) => ((this.demo.to = v), re()), 'Yıkım sonu');
    const bsel = this.add('select', '', undefined, dr);
    bsel.setAttribute('aria-label', 'Yıkılacak yapı türü');
    const all = this.add('option', 'Tüm yapılar', undefined, bsel);
    all.value = '';
    for (const t of BUILDING_TYPES) {
      const o = this.add('option', BUILDING_STYLE[t].label, undefined, bsel);
      o.value = t;
      o.selected = t === this.demo.building;
    }
    bsel.onchange = () => ((this.demo.building = (bsel.value || null) as BuildingType | null), re());
    this.button('−', 'Yıkım adedini azalt', () => ((this.demo.count = Math.max(1, this.demo.count - 1)), re()), dr).disabled = this.demo.count <= 1;
    this.add('span', `en çok ${this.demo.count}`, 'lp-share', dr);
    this.button('+', 'Yıkım adedini artır', () => ((this.demo.count = Math.min(50, this.demo.count + 1)), re()), dr);
    const pv = demolishPreview(s, me.id, body.id, this.demo.from, this.demo.to, this.layer, this.demo.building, this.demo.count);
    const info = this.add('p', pv.count ? `${pv.count} yapı: ${pv.targets.map((t) => `${BUILDING_STYLE[t.building].label} s${t.sector}×${t.n}`).join(', ')} · hurda ${matText(pv.scrap)}${pv.housingLost ? ` · konut −${pv.housingLost}` : ''}${pv.jobsLost ? ` · iş −${pv.jobsLost}` : ''}${pv.powerLostKw ? ` · güç −${pv.powerLostKw} kW` : ''}` : (pv.reason ?? 'yıkılacak yapı yok'), undefined, pane);
    info.dataset.role = 'ep-demolish-preview';
    if (pv.critical.length) this.add('p', `Kritik: ${pv.critical.join('; ')}`, 'warn', pane).dataset.role = 'ep-critical';
    const go = this.button(this.demo.armed ? 'Onayla ve yık' : 'Yıkım siparişi', 'Toplu yıkım siparişi', () => {
      if (pv.critical.length && !this.demo.armed) {
        this.demo.armed = true;
        this.render();
        return;
      }
      this.send({ type: 'demolish', bodyId: col.bodyId, from: this.demo.from, to: this.demo.to, layer: this.layer, building: this.demo.building, count: this.demo.count, confirm: this.demo.armed || !pv.critical.length });
      this.demo.armed = false;
    }, pane);
    go.disabled = !pv.ok || !pv.count;
    go.dataset.role = 'ep-demolish-go';
    if (this.demo.armed) go.classList.add('danger');
  }

  private tplFrom = new Map<number, number>();
  /** F4.1-04 zone templates: preview (stock, permission, area) before applying at a chosen start sector. */
  private templates(pane: HTMLElement, me: PoliticalState, col: Colony, owned: number[]): void {
    const list = me.life?.templates ?? [];
    this.add('h4', `Bölge şablonları (${list.length})`, undefined, pane);
    if (!list.length) {
      this.add('p', 'Şablon yok: bir bölgenin "Şablon" düğmesiyle biçimini ve planını kaydedin.', 'hint', pane);
      return;
    }
    for (const t of list) {
      const box = this.add('div', '', 'ep-detail', pane);
      box.dataset.template = String(t.id);
      const from = this.tplFrom.get(t.id) ?? owned[0] ?? 0;
      const pv = templatePreview(this.host.state, me.id, col.bodyId, t, from);
      this.add('p', `${t.name} · ${ZONE_LABEL[t.kind]} · ${t.span} sektör${t.layer === 'underground' ? ' yeraltı' : ''} · plan ${Object.entries(t.plan).map(([b, v]) => `${BUILDING_STYLE[b as BuildingType].label} ${v}`).join(', ') || '—'}`, undefined, box);
      const info = this.add('p', pv.ok ? `s${pv.from}–s${pv.to}: ${pv.needSlots} yuva gerekir / ${pv.freeSlots} boş · maliyet ${matText(pv.cost) || '—'}` : `Uygulanamaz: ${pv.reason}`, pv.ok ? undefined : 'warn', box);
      info.dataset.role = 'ep-template-preview';
      const row = this.add('div', '', 'lp-row', box);
      this.sectorSelect(row, owned, from, (v) => (this.tplFrom.set(t.id, v), this.render()), `${t.name} başlangıç sektörü`);
      const go = this.button('Uygula', `${t.name} şablonunu uygula`, () => this.send({ type: 'zoneTemplate', op: 'apply', bodyId: col.bodyId, templateId: t.id, from }), row);
      go.disabled = !pv.ok;
      go.dataset.role = 'ep-template-apply';
      this.button('Sil', `${t.name} şablonunu sil`, () => this.send({ type: 'zoneTemplate', op: 'delete', templateId: t.id }), row);
    }
  }

  private sectorSelect(parent: HTMLElement, owned: number[], value: number, set: (v: number) => void, aria: string): void {
    const sel = this.add('select', '', undefined, parent);
    sel.setAttribute('aria-label', aria);
    for (const i of owned) {
      const o = this.add('option', `s${i}`, undefined, sel);
      o.value = String(i);
      o.selected = i === value;
    }
    sel.onchange = () => set(Number(sel.value));
  }
}
