import { PanelLayout } from './panelLayout';
import { traceLines, traceTitle } from './traces';
import { localLine, placeAt } from '../sim/haulView';
import { pairs } from '../sim/stores';
import { morphChildren } from './morph';
/**
 * HUD.1 dark-bronze HUD (docs/DESIGN_HUD_DIRECTION.md, DESIGN_HUD_FUNCTIONS.md):
 * one-row top bar with scope + resource dropdowns + clock + speed + menu, a
 * narrow left module strip with one active panel at a time, a bottom-right
 * selection card and a developer overlay. Presentation only: every action is
 * an existing game method or command; nothing here changes the simulation.
 */
import { isOcean } from '../sim/coords';
import { BODY_KIND_LABEL, BUILDING_FUNCTION, deepDepth, LAYER_LABEL, unitStateText } from './labels';
import { depositKnowledge, depositText, oreKnowledge } from '../sim/knowledge';
import { veinOf } from '../sim/veins';
import { oreShort } from './oreCard';
import { SPEEDS, TICK_SECONDS } from '../sim/constants';
import { claimOn, claimPreview } from '../sim/claim';
import { isKnown } from '../sim/explore';
import { colonyFlows, colonyOf, homeColony } from '../sim/life';
import { familyName } from '../sim/smallBodies';
import { deepScanLock, gridAccess, MATERIAL_LABEL, suggestBuild } from '../sim/economy';
import { complexLabel } from '../sim/macro';
import { orderEta, TilePanel } from './tilePanel';
import { matText } from './economyPanel';
import { bodyActivity } from './activity';
import { SCOUT_TEAM_DEFAULT, SCOUT_TRAIN_H, teamCheck, teamCost } from '../sim/teams';
import { type GameState, BUILDING_TYPES, type Body, type Id, RESOURCES, type Resource } from '../sim/types';
import { blockedText } from '../sim/speciesRules';
import { BUILDING_STYLE, cardPreview, knowsFn } from './render';
import { frameSightFn } from '../sim/sight';
import type { Game } from './game';
import { summary, type ResKind, type ResSummary, type Scope } from './hudData';
import { icon, type IconName } from './icons';
import { dayText, elementTile, findsOf, journal, placeText } from './discovery';
import { buildOverlay, knownParts, NO_OVERLAYS, overlayLegend, type OverlayData, type OverlayFlags } from './overlays';
import { rangeNow } from '../sim/vehicles';
import { designEditor, newVehicleUi, renderVehicles, TASK_LABEL, vehicleSig, type VehicleUi } from './vehiclePanel';
import { applyResearchJump, renderResearch, researchSig, type ResearchUi } from './researchPanel';
import { surveyDone } from '../sim/economy';
import { cleanPins, loadPins, ownUnits, savePins, togglePin, UNIT_LABEL, worldKey } from './pins';
import type { Envelope } from '../sim/commands';
import { assignCandidates } from '../sim/assign';
import { errandKey, renderErrands, tripLink, tripOf } from './errandPanel';
import { costRow, goTo } from './materialLink';
import { SKY_LABEL, skyLevel } from '../sim/sky';
import type { Job } from '../sim/voyages';
import { newUnitsUi, renderUnitsDrawer, unitsSig, type UnitsUi } from './unitsDrawer';
import { powerMode } from '../sim/spaceflight';
import { layoutSystem, renderTime } from './scale';
import { newMineUi } from './minePanel';
import { lodeText, mineKey, signText } from './mineWork';
import { kitRow, newSettleUi, tileSettle } from './settlePanel';
import { isSmall } from '../sim/approach';
import { lodesAt } from '../sim/spaceMining';
import { craftName, energyLine, probeTelemetry, renderOrbitCard, renderSpaceTile } from './orbitPanel';

const RES: readonly { kind: ResKind; label: string; icon: IconName }[] = [
  { kind: 'energy', label: 'Enerji', icon: 'energy' },
  { kind: 'materials', label: 'Maden', icon: 'materials' },
  { kind: 'food', label: 'Besin', icon: 'food' },
  { kind: 'people', label: 'Nüfus', icon: 'people' },
  { kind: 'science', label: 'Bilim', icon: 'research' },
];
export type ModuleId = 'build' | 'economy' | 'species' | 'research' | 'vehicles' | 'units' | 'diplomacy' | 'automation' | 'map';
interface ModuleSpec {
  id: ModuleId;
  label: string;
  icon: IconName;
  /** Honest lock reason; null = a real panel. */
  locked: string | null;
}
export const MODULES: readonly ModuleSpec[] = [
  { id: 'build', label: 'İnşa', icon: 'build', locked: null },
  { id: 'economy', label: 'Ekonomi', icon: 'economy', locked: null },
  { id: 'species', label: 'Tür', icon: 'species', locked: null },
  { id: 'automation', label: 'Otomasyon', icon: 'automation', locked: null },
  { id: 'map', label: 'Harita', icon: 'map', locked: null },
  { id: 'units', label: 'Birlikler', icon: 'units', locked: null },
  { id: 'research', label: 'Araştırma', icon: 'research', locked: null },
  { id: 'vehicles', label: 'Araçlar', icon: 'vehicle', locked: null },
  { id: 'diplomacy', label: 'Diplomasi', icon: 'diplomacy', locked: 'Diplomasi henüz yok (F6+). Diğer devletlerle ilişki kurma, antlaşma ve ticaret o pakette gelir.' },
];
type DropKind = ResKind | 'menu' | 'speed' | 'more';
/** Modules folded behind "Diğer modüller" on short screens (besides locked ones). */
/** F6.1-01a: the HUD zoom factor (CSS --hud-z), 1 when unset. */
export function hudZoom(): number {
  const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hud-z'));
  return Number.isFinite(z) && z > 0 ? z : 1;
}
const FOLDED: ReadonlySet<ModuleId> = new Set<ModuleId>(['units', 'automation']);
/** Second tier, only when the effective HUD height is below HUD_TINY_PX (see game.ts). */
const FOLDED_TINY: ReadonlySet<ModuleId> = new Set<ModuleId>(['map', 'vehicles']);

/** Write text only when it changed (no DOM mutation for identical values). */
function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export class Hud {
  scope: Scope = 'local';
  overlays: OverlayFlags = { ...NO_OVERLAYS };
  /** K2-1: only this resource's seams are drawn (null: all). */
  element: Resource | null = null;
  /** Overlay data, derived once per sim hour (or when toggled / the focus body changes). */
  overlay: OverlayData | null = null;
  private overlayKey = '';
  private overlayState: GameState | null = null;
  /** KOMPLEKS-1: the three macro slots of the selected own tile (right card). */
  readonly tile: TilePanel;
  /** Selection the tile panel last followed. */
  private tileKey = '';
  /** A finger is down in the card: it is not rebuilt under it. */
  private cardHeld = false;
  /** Module panel shown in the generic side panel (units, map, locked info). */
  module: ModuleId | null = null;
  private drop: { kind: DropKind; anchor: HTMLElement } | null = null;
  private readonly dropEl: HTMLElement;
  private readonly modEl: HTMLElement;
  private modPanel: HTMLElement;
  private readonly cardEl: HTMLElement;
  /** F6.3-05: the right "Üniteler" drawer state, its tab and the map targeting bar. */
  readonly unitsUi: UnitsUi = newUnitsUi();
  private unitsTab!: HTMLElement;
  private targetBar!: HTMLElement;
  private readonly resBtn = new Map<ResKind, HTMLButtonElement>();
  private readonly modBtn = new Map<ModuleId, HTMLButtonElement>();
  private scopeBtn!: HTMLButtonElement;
  private clockEl!: HTMLElement;
  private classicEl!: HTMLElement;
  private speedMenuBtn!: HTMLButtonElement;
  private cache: { tick: number; at: number; scope: Scope; body: Id; data: Map<ResKind, ResSummary> } | null = null;
  private pins: Id[] = [];
  private pinKey = '';
  private menuArmed = false;
  private cardKey = '';
  private scopeKey = '';
  private shownSpeed = -1;
  panelLayout!: PanelLayout;
  private firstDecisionEl: HTMLElement | null = null;

  constructor(private game: Game, private bar: HTMLElement) {
    this.dropEl = document.body.appendChild(el('div', 'hud-drop hidden'));
    this.dropEl.id = 'hud-drop';
    this.dropEl.setAttribute('role', 'dialog');
    this.modEl = document.body.appendChild(el('nav', 'modules'));
    this.modEl.id = 'modules';
    this.modEl.setAttribute('aria-label', 'Modüller');
    this.modPanel = document.body.appendChild(el('div', 'details life-panel module-panel hidden'));
    this.modPanel.id = 'module-panel';
    this.modPanel.setAttribute('role', 'dialog');
    this.cardEl = document.body.appendChild(el('div', 'card hidden'));
    this.cardEl.id = 'card';
    this.cardEl.dataset.role = 'card';
    this.cardEl.addEventListener('pointerdown', () => (this.cardHeld = true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.cardEl.addEventListener(ev, () => (this.cardHeld = false));
    const host = this.game;
    this.tile = new TilePanel({
      get state() {
        return host.state;
      },
      get player() {
        return host.player;
      },
      submit: (env) => host.submit(env),
      focusTile: (b, i) => host.focusSurface(b, i, 0.6),
      refresh: (top) => {
        this.cardHeld = false;
        this.cardKey = '!';
        if (top) this.cardEl.scrollTop = 0;
        this.renderCard();
      },
    });
    // F6.3-05: narrow right-edge tab of the "Üniteler" drawer (shares the card's panel) and the targeting bar.
    const tab = document.body.appendChild(el('button', 'units-tab', 'Üniteler'));
    tab.dataset.role = 'units-tab';
    tab.setAttribute('aria-label', 'Üniteler panelini aç/kapat');
    tab.title = 'Üniteler';
    tab.onclick = () => this.toggleUnitsDrawer();
    this.unitsTab = tab;
    this.targetBar = document.body.appendChild(el('div', 'target-bar hidden'));
    this.targetBar.id = 'target-bar';
    this.targetBar.dataset.role = 'target-bar';
    this.buildBar();
    this.buildModules();
    // Outside tap closes the dropdown; a tap on the world that closes it does nothing else (input isolation).
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.drop) return;
        const t = e.target as Node;
        if (this.dropEl.contains(t) || this.drop.anchor.contains(t)) return;
        this.closeDrop();
        if (t === document.getElementById('view')) e.stopPropagation();
      },
      true,
    );
  }

  connectPanels(): void {
    this.panelLayout = new PanelLayout();
  }

  /** Read the same local needs used by the existing build suggestions; never applies them. */
  private firstDecision() {
    const g = this.game;
    const st = g.state.states.find(q => q.id === g.player);
    const colony = st && homeColony(g.state, st);
    const body = g.state.bodies.find(q => q.id === colony?.bodyId);
    if (!st || !colony || !body) return null;
    const owned = body.sectors.filter(q => q.owner === st.id).map(q => q.index);
    if (!owned.length) return null;
    return { bodyId: body.id, proposal: suggestBuild(g.state, st, colony, colonyFlows(g.state, st, colony), owned, 'mixed') };
  }

  showFirstDecision(): void {
    const decision = this.firstDecision();
    if (!decision) return;
    const { proposal } = decision;
    if (!this.firstDecisionEl) {
      this.firstDecisionEl = document.body.appendChild(el('div', 'first-decision'));
      this.firstDecisionEl.id = 'first-decision';
      this.panelLayout.track('first-decision', this.firstDecisionEl);
    }
    const box = this.firstDecisionEl;
    box.replaceChildren();
    box.hidden = false;
    const name = 'none' in proposal ? 'İlk karar' : BUILDING_STYLE[proposal.building].label;
    const reason = 'none' in proposal ? proposal.none : proposal.reason;
    const go = this.btn(name, `İlk kararı incele: ${name}. ${reason}`, () => this.reviewFirstDecision(), box);
    go.dataset.role = 'first-decision';
    go.appendChild(el('small', '', reason));
    this.btn('', 'İlk karar önerisini gizle', () => this.hideFirstDecision(), box, 'close').dataset.role = 'first-dismiss';
  }

  hideFirstDecision(): void {
    if (this.firstDecisionEl) this.firstDecisionEl.hidden = true;
  }

  private reviewFirstDecision(): void {
    const decision = this.firstDecision();
    this.hideFirstDecision();
    if (!decision) return;
    const { bodyId, proposal } = decision;
    const g = this.game;
    if (!('none' in proposal)) {
      g.setViewLayer(proposal.layer);
      g.selection = { kind: 'sector', bodyId, index: proposal.sector };
      g.focusSurface(bodyId, proposal.sector, 0.36);
    }
    this.openModule('build', true);
    g.economyPanel.reviewFirst(bodyId, proposal);
  }

  // ------------------------------------------------------------ top bar
  private btn(label: string, aria: string, fn: () => void, parent: HTMLElement, ic?: IconName): HTMLButtonElement {
    const b = el('button');
    if (ic) b.appendChild(icon(ic));
    if (label) b.appendChild(el('span', 'lbl', label));
    b.setAttribute('aria-label', aria);
    b.title = aria;
    b.onclick = fn;
    parent.appendChild(b);
    return b;
  }

  private buildBar(): void {
    const g = this.game;
    this.bar.replaceChildren();
    this.bar.classList.add('topbar');
    this.scopeBtn = this.btn('', 'Kapsam', () => {
      this.scope = this.scope === 'local' ? 'global' : 'local';
      this.cache = null;
      this.refresh(true);
    }, this.bar);
    this.scopeBtn.dataset.role = 'scope';
    this.scopeBtn.classList.add('scope');
    const res = el('div', 'res-group');
    for (const r of RES) {
      const b = this.btn('', `${r.label} ayrıntısı`, () => this.toggleDrop(r.kind, b), res, r.icon);
      b.dataset.role = `res-${r.kind}`;
      b.classList.add('res', `res-${r.kind}`);
      b.appendChild(el('span', 'val', '—'));
      b.appendChild(el('span', 'caret', '▾'));
      b.setAttribute('aria-expanded', 'false');
      this.resBtn.set(r.kind, b);
    }
    this.bar.appendChild(res);
    // Classic mode (no species economy): one honest info line instead of the resource buttons.
    this.classicEl = this.bar.appendChild(el('span', 'classic'));
    this.classicEl.dataset.role = 'classic-info';
    this.clockEl = this.bar.appendChild(el('span', 'clock'));
    this.clockEl.dataset.role = 'clock';
    const sp = el('div', 'speed');
    for (const s of SPEEDS) {
      const b = s === 0 ? this.btn('', 'Duraklat', () => g.setSpeed(g.clock.speed === 0 ? (this.lastSpeed ?? 1) : 0), sp, 'pause') : this.btn(`${s}×`, `Hız ${s}x`, () => g.setSpeed(s), sp);
      b.dataset.speed = String(s);
      if (s !== 0) b.classList.add('speed-wide');
    }
    // Small screens: one speed button with a dropdown (the pause button stays visible).
    this.speedMenuBtn = this.btn('1×', 'Hız seçimi', () => this.toggleDrop('speed', this.speedMenuBtn), sp);
    this.speedMenuBtn.classList.add('speed-menu');
    this.speedMenuBtn.dataset.role = 'speed-menu';
    this.bar.appendChild(sp);
    const fs = this.btn('', 'Tam ekran', () => void g.toggleFullscreen(), this.bar, 'fullscreen');
    fs.dataset.role = 'fullscreen';
    fs.setAttribute('aria-pressed', 'false');
    const menu = this.btn('', 'Menü', () => this.toggleDrop('menu', menu), this.bar, 'menu');
    menu.dataset.role = 'menu';
  }
  private lastSpeed: number | null = null;

  private buildModules(): void {
    this.modEl.replaceChildren();
    for (const m of MODULES) {
      const b = this.btn('', m.locked ? `${m.label} (kilitli)` : m.label, () => this.openModule(m.id), this.modEl, m.icon);
      b.dataset.module = m.id;
      // Kept data roles of the F3.0/F4.0 toggles (tests and muscle memory).
      if (m.id === 'species') b.dataset.role = 'life-toggle';
      if (m.id === 'economy') b.dataset.role = 'economy-toggle';
      b.appendChild(el('span', 'mod-lbl', m.label));
      if (m.locked) {
        // Still focusable/clickable: it opens the honest lock reason (label says "kilitli").
        b.classList.add('locked');
      }
      // F5.0-05: with research open, the unit list folds too on short screens (strip height).
      if (m.locked || FOLDED.has(m.id)) b.classList.add('fold');
      // F6.1-01a: very short effective height (120 % HUD on a 360 px screen) folds a second tier.
      else if (FOLDED_TINY.has(m.id)) b.classList.add('fold2');
      this.modBtn.set(m.id, b);
    }
    // Short screens: locked modules fold behind one button (all eight stay reachable).
    const more = this.btn('', 'Diğer modüller', () => this.toggleDrop('more', more), this.modEl, 'more');
    more.classList.add('mod-more');
  }

  /** The body the local scope and overlays refer to: followed body, else selection, else home. */
  focusBody(): Id {
    const g = this.game;
    const p = g.selection;
    const sel = !p ? undefined : p.kind === 'unit' ? g.state.units.find((u) => u.id === p.unitId)?.bodyId : p.bodyId;
    return g.lock?.bodyId ?? sel ?? g.state.homeBodyId;
  }

  private summaries(): Map<ResKind, ResSummary> {
    const g = this.game;
    const s = g.state;
    const body = this.focusBody();
    const now = performance.now();
    const c = this.cache;
    // Live, but at most ~2x per second and only when the sim moved (planHour is not free at 500k).
    if (c && c.scope === this.scope && c.body === body && (c.tick === s.tick || now - c.at < 500)) return c.data;
    const me = s.states.find((x) => x.id === g.player)!;
    const data = new Map<ResKind, ResSummary>();
    for (const r of RES) data.set(r.kind, summary(r.kind, s, me, this.scope, body));
    this.cache = { tick: s.tick, at: now, scope: this.scope, body, data };
    return data;
  }

  /** Called from the game's HUD timer (4 Hz). */
  refresh(force = false): void {
    const g = this.game;
    const s = g.state;
    const me = s.states.find((x) => x.id === g.player)!;
    const body = s.bodies.find((b) => b.id === this.focusBody());
    if (force) this.cache = null;
    const hasLife = !!me.life;
    // DOM writes only when the shown value changed (the timer runs 4x a second).
    const scopeN = this.scope === 'local' ? (body?.name ?? '') : `${me.life?.colonies.length ?? 0} koloni`;
    const scopeKey = `${this.scope}:${scopeN}`;
    if (scopeKey !== this.scopeKey) {
      this.scopeKey = scopeKey;
      this.scopeBtn.replaceChildren(el('span', 'scope-k', this.scope === 'local' ? 'Yerel' : 'Toplam'), el('span', 'scope-n', scopeN));
      this.scopeBtn.setAttribute('aria-label', `Kapsam: ${this.scope === 'local' ? `yerel (${body?.name ?? ''})` : 'tüm koloniler'} — değiştir`);
    }
    if (this.scopeBtn.hidden !== !hasLife) this.scopeBtn.hidden = !hasLife;
    const data = hasLife ? this.summaries() : null;
    for (const r of RES) {
      const b = this.resBtn.get(r.kind)!;
      if (b.hidden !== !hasLife) b.hidden = !hasLife;
      const d = data?.get(r.kind);
      if (!d) continue;
      setText(b.querySelector('.val')!, d.chip);
      b.classList.toggle('warn', d.warn);
      b.classList.toggle('active', this.drop?.kind === r.kind);
    }
    if (this.classicEl.hidden !== hasLife) this.classicEl.hidden = hasLife;
    if (!hasLife) {
      const home = s.bodies.find((b) => b.id === s.homeBodyId)!;
      const pop = home.sectors.reduce((a, x) => a + (x.owner === me.id ? x.population : 0), 0);
      setText(this.classicEl, `${me.name} · Nüfus ${pop.toLocaleString('tr-TR')} · Silikat ${me.stock.silicate ?? 0} t · Demir ${me.stock.iron ?? 0} t`);
    }
    const t = s.tick * TICK_SECONDS;
    const day = Math.floor(t / 86400) + 1;
    const hh = String(Math.floor((t % 86400) / 3600)).padStart(2, '0');
    const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    setText(this.clockEl, `Gün ${day} · ${hh}:${mm}`);
    const tip = `${me.name} · tick ${s.tick} · meteor ${s.meteors.length}`;
    if (this.clockEl.title !== tip) this.clockEl.title = tip;
    const speed = g.clock.speed;
    if (speed) this.lastSpeed = speed;
    if (speed !== this.shownSpeed) {
      this.shownSpeed = speed;
      for (const b of this.bar.querySelectorAll<HTMLButtonElement>('button[data-speed]')) {
        const on = Number(b.dataset.speed) === speed;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      setText(this.speedMenuBtn.querySelector('.lbl')!, speed ? `${speed}×` : `${this.lastSpeed ?? 1}×`);
    }
    this.syncModules();
    if (this.drop && (this.drop.kind !== 'menu' && this.drop.kind !== 'more')) this.renderDrop();
    if (this.module === 'units') this.renderUnits();
    if (this.module === 'research') this.renderResearchPanel();
    if (this.module === 'vehicles') this.renderVehiclePanel();
    this.updateOverlay();
    this.renderCard();
  }

  // ------------------------------------------------------------ dropdowns
  toggleDrop(kind: DropKind, anchor: HTMLElement): void {
    if (this.drop?.kind === kind) {
      this.closeDrop();
      return;
    }
    this.closeDrop();
    this.drop = { kind, anchor };
    this.menuArmed = false;
    anchor.setAttribute('aria-expanded', 'true');
    anchor.classList.add('open');
    this.dropEl.classList.remove('hidden');
    this.renderDrop();
  }

  closeDrop(): boolean {
    if (!this.drop) return false;
    this.drop.anchor.setAttribute('aria-expanded', 'false');
    this.drop.anchor.classList.remove('open');
    this.drop = null;
    this.dropEl.classList.add('hidden');
    return true;
  }

  get dropKind(): DropKind | null {
    return this.drop?.kind ?? null;
  }

  private place(): void {
    const a = this.drop!.anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const side = this.drop!.kind === 'more';
    // F6.1-01a: the box is zoomed with the HUD. Work in screen px, write its own (unzoomed) CSS px.
    const z = hudZoom();
    const box = this.dropEl.getBoundingClientRect();
    const w = Math.min(box.width || 260 * z, vw - 8);
    // Directly below the button (beside it for the module strip), clamped into the viewport.
    const left = side ? a.right + 4 : Math.max(4, Math.min(a.left, vw - w - 4));
    const top = side ? Math.max(4, Math.min(a.top, vh - box.height - 4)) : a.bottom + 4;
    this.dropEl.style.left = `${Math.round(left / z)}px`;
    this.dropEl.style.top = `${Math.round(top / z)}px`;
    this.dropEl.style.maxHeight = `${Math.max(80, Math.floor((vh - top - 6) / z))}px`;
  }

  private renderDrop(): void {
    const d = this.drop;
    if (!d) return;
    const box = this.dropEl;
    box.replaceChildren();
    box.dataset.kind = d.kind;
    const g = this.game;
    if (d.kind === 'menu') {
      box.setAttribute('aria-label', 'Menü');
      const item = (label: string, aria: string, fn: () => void, ic?: IconName) => {
        const b = this.btn(label, aria, () => {
          fn();
          this.closeDrop();
        }, box, ic);
        b.classList.add('drop-item');
        return b;
      };
      item('Kaydet', 'Kaydet', () => g.save());
      item('Yükle', 'Yükle', () => g.load());
      item('Görünüm ayarları', 'Görünüm ayarları', () => g.openSettings());
      item('Ana gezegen', 'Ana gezegene odaklan', () => g.flyTo(g.state.homeBodyId, g.bodyZoom(g.state.homeBodyId)), 'home');
      item('Sistemi göster', 'Sistemi göster', () => g.flyTo(null, Math.min(g.camera.width, g.camera.height) / 900));
      item('Geri', 'Geri (açık paneli kapat)', () => { this.closeDrop(); g.back(); });
      if (this.firstDecisionEl) item('İlk karar', 'Yerel ilk kararı incele', () => this.reviewFirstDecision());
      const dev = item(`Geliştirici katmanı: ${g.settings.devOverlay ? 'açık' : 'kapalı'}`, 'Geliştirici katmanı', () => g.setDevOverlay(!g.settings.devOverlay));
      dev.setAttribute('aria-pressed', String(g.settings.devOverlay));
      const home = this.btn(this.menuArmed ? 'Emin misiniz? Ana menüye dön' : 'Ana menü', 'Ana menü (kaydedilmemiş ilerleme kaybolur)', () => {
        if (!this.menuArmed) {
          this.menuArmed = true;
          return this.renderDrop();
        }
        location.href = location.pathname;
      }, box);
      home.classList.add('drop-item');
      if (this.menuArmed) home.classList.add('danger');
    } else if (d.kind === 'speed') {
      box.setAttribute('aria-label', 'Hız seçimi');
      for (const s of SPEEDS.filter((x) => x > 0)) {
        const b = this.btn(`${s}×`, `Hız ${s}x`, () => {
          g.setSpeed(s);
          this.closeDrop();
        }, box);
        b.classList.add('drop-item');
        b.classList.toggle('active', g.clock.speed === s);
      }
    } else if (d.kind === 'more') {
      box.setAttribute('aria-label', 'Diğer modüller');
      const tiny = document.documentElement.classList.contains('hud-tiny');
      for (const m of MODULES.filter((x) => x.locked || FOLDED.has(x.id) || (tiny && FOLDED_TINY.has(x.id)))) {
        const b = this.btn(m.label, m.locked ? `${m.label} (kilitli)` : m.label, () => {
          this.closeDrop();
          this.openModule(m.id);
        }, box, m.icon);
        b.classList.add('drop-item');
        if (m.locked) b.classList.add('locked');
      }
    } else {
      const spec = RES.find((r) => r.kind === d.kind)!;
      box.setAttribute('aria-label', `${spec.label} ayrıntısı`);
      const sum = this.summaries().get(spec.kind)!;
      const head = box.appendChild(el('div', 'drop-head'));
      head.appendChild(el('strong', undefined, spec.label));
      const sc = this.btn(this.scope === 'local' ? 'Yerel' : 'Toplam', 'Kapsam değiştir', () => {
        this.scope = this.scope === 'local' ? 'global' : 'local';
        this.cache = null;
        this.refresh(true);
      }, head);
      sc.classList.add('drop-scope');
      if (sum.empty) box.appendChild(el('p', 'drop-empty', sum.empty)).dataset.role = 'drop-empty';
      const table = box.appendChild(el('div', 'drop-rows'));
      for (const r of sum.rows) {
        // LOJİSTİK-1.1: a line of the material list leads to the detail of that matter.
        const row = table.appendChild(el(r.m ? 'button' : 'div', r.head ? 'drop-row head' : 'drop-row'));
        if (r.m) {
          const m = r.m;
          row.dataset.mat = m;
          row.setAttribute('aria-label', `${r.label}: ${r.value}; ayrıntıyı aç`);
          row.onclick = () => goTo({ to: 'material', m });
        }
        if (r.warn) row.classList.add('warn');
        row.appendChild(el('span', 'k', r.label));
        row.appendChild(el('span', 'v', r.value));
      }
    }
    this.place();
  }

  // ------------------------------------------------------------ modules
  /** Single active panel registry: opening one module closes every other panel. */
  openModule(id: ModuleId | null, force = false): void {
    const g = this.game;
    this.closeDrop();
    const was = force ? null : this.activeModule();
    g.closeDetails();
    if (g.lifePanel.open) g.lifePanel.toggle(false);
    if (g.economyPanel.open) g.economyPanel.toggle(false);
    this.modPanel.classList.add('hidden');
    this.module = null;
    if (id !== 'research' || !force) this.researchUi.back = null;
    // The view starts where it was left, or at the technology a link names.
    if (id === 'research') this.researchUi.jump = 'tree';
    if (id === null || id === was) {
      this.panelLayout.prefer(this.unitsUi.open);
      return this.syncModules();
    }
    if (id === 'build') g.economyPanel.toggle(true, 'build');
    else if (id === 'economy') g.economyPanel.toggle(true, g.economyPanel.tab === 'build' || g.economyPanel.tab === 'zones' ? 'make' : g.economyPanel.tab);
    else if (id === 'automation') g.economyPanel.toggle(true, 'zones');
    else if (id === 'species') g.lifePanel.toggle(true);
    else {
      this.module = id;
      this.renderModule();
    }
    this.panelLayout.prefer(false);
    this.syncModules();
  }

  activeModule(): ModuleId | null {
    const g = this.game;
    if (g.economyPanel.open) return g.economyPanel.tab === 'build' ? 'build' : g.economyPanel.tab === 'zones' ? 'automation' : 'economy';
    if (g.lifePanel.open) return 'species';
    return this.module;
  }

  syncModules(): void {
    const a = this.activeModule();
    const life = !!this.game.state.states.find((x) => x.id === this.game.player)?.life;
    for (const [id, b] of this.modBtn) {
      if (b.classList.contains('active') !== (id === a)) {
        b.classList.toggle('active', id === a);
        b.setAttribute('aria-pressed', String(id === a));
      }
      // Species economy modules need a colony; the classic mode has none.
      if ((id === 'build' || id === 'economy' || id === 'species' || id === 'automation' || id === 'vehicles') && b.hidden !== !life) b.hidden = !life;
    }
  }

  private panelHead(title: string): void {
    const p = this.modPanel;
    p.replaceChildren();
    const head = p.appendChild(el('div', 'lp-head'));
    head.appendChild(el('h3', undefined, title));
    const c = this.btn('', 'Kapat', () => this.openModule(null), head, 'close');
    c.classList.add('close');
  }

  /**
   * F6.1-01b: rebuild the module panel into a detached shell, then patch the live one in place,
   * so its scroll position, focused field and a touch in progress survive the hourly refresh.
   */
  private inPlace(build: () => void): void {
    const live = this.modPanel;
    const shell = live.cloneNode(false) as HTMLElement;
    this.modPanel = shell;
    try {
      build();
    } finally {
      this.modPanel = live;
      morphChildren(live, shell);
    }
  }

  private renderModule(): void {
    const id = this.module;
    if (!id) return;
    const spec = MODULES.find((m) => m.id === id)!;
    this.modPanel.dataset.module = id;
    this.modPanel.setAttribute('aria-label', `${spec.label} paneli`);
    this.modPanel.classList.remove('hidden');
    if (spec.locked) {
      this.panelHead(`${spec.label} — kilitli`);
      this.modPanel.appendChild(el('p', 'hint', spec.locked)).dataset.role = 'locked-reason';
      return;
    }
    if (id === 'map') return this.renderMap();
    if (id === 'units') return this.renderUnits();
    if (id === 'research') return this.renderResearchPanel(true);
    if (id === 'vehicles') return this.renderVehiclePanel(true);
  }

  // ------------------------------------------------------------ research (F5.0-05)
  readonly researchUi: ResearchUi = { tree: 'planet', open: null, filter: 'all', jump: 'tree', side: null, back: null };
  private researchKey = '';
  renderResearchPanel(force = false): void {
    if (this.module !== 'research') return;
    const g = this.game;
    const st = g.state.states.find((x) => x.id === g.player)!;
    const key = researchSig(g.state, st, this.researchUi);
    if (!force && key === this.researchKey) return;
    this.researchKey = key;
    this.inPlace(() => {
      this.panelHead('Araştırma');
      renderResearch(this.modPanel, g.state, g.player, this.researchUi, (env) => g.submit(env), () => this.renderResearchPanel(true));
    });
    applyResearchJump(this.modPanel, this.researchUi);
  }

  // ------------------------------------------------------------ vehicles (F6.0)
  readonly vehicleUi: VehicleUi = newVehicleUi();
  /** ARAÇ-TASARIM-2: the advanced design screen (one for the page). */
  readonly designer = designEditor;
  private vehicleKey = '';
  renderVehiclePanel(force = false): void {
    if (this.module !== 'vehicles') return;
    const g = this.game;
    const key = vehicleSig(g.state, g.player, this.vehicleUi) + `|${JSON.stringify(g.selection)}`;
    if (!force && key === this.vehicleKey) return;
    // Never rebuild under a focused form field (the player is typing or choosing).
    const active = document.activeElement;
    if (!force && active && this.modPanel.contains(active) && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) return;
    this.vehicleKey = key;
    this.inPlace(() => {
    this.panelHead('Araçlar');
    renderVehicles(this.modPanel, {
      state: g.state,
      viewer: g.player,
      ui: this.vehicleUi,
      live: () => g.state,
      submit: (env) => g.submit(env),
      rerender: () => this.renderVehiclePanel(true),
      target: () => {
        const p = g.selection;
        if (p?.kind === 'sector') return { bodyId: p.bodyId, sector: p.index };
        if (p?.kind === 'building') return { bodyId: p.bodyId, sector: p.sector };
        return null;
      },
      focus: (id) => {
        // The flight card needs the side the panel would cover on a phone.
        if (this.vehicleUi.tab === 'space') this.openModule(null);
        this.focusUnit(id);
      },
      select: (id) => {
        g.selectedUnit = id;
        g.selection = { kind: 'unit', unitId: id };
      },
    });
    });
  }

  /** UZAY-ARAÇ-1: the one screen of spacecraft, from wherever it was asked for; a facility may be named. */
  openSpace(sector: number | null = null): void {
    this.vehicleUi.tab = 'space';
    if (sector !== null) this.vehicleUi.space.site = sector;
    this.openModule('vehicles', true);
  }

  /** ASTEROİT-1: the mining runs, with a target chosen when the way there started from one. */
  openMines(bodyId?: Id): void {
    const { mine } = this.vehicleUi.space;
    mine.open = true;
    this.vehicleUi.space.settle.open = false;
    if (bodyId !== undefined) Object.assign(mine, newMineUi(), { open: true, form: true, to: bodyId });
    this.openSpace();
  }

  /** KOLONİ-1: settlements and voyages, with what the way there started from already chosen. */
  openSettle(w: { bodyId?: number; sector?: number; job?: Job; voyage?: number } = {}): void {
    const { space } = this.vehicleUi;
    space.mine.open = false;
    space.settle.open = true;
    const { grow, windows } = space.settle;
    if (w.bodyId !== undefined) Object.assign(space.settle, newSettleUi(), { grow, windows, open: true, form: true, pinned: true, job: w.job ?? 'settle', to: w.bodyId, sector: w.sector ?? null });
    else if (w.voyage !== undefined) Object.assign(space.settle, newSettleUi(), { open: true, show: w.voyage });
    this.openSpace();
    // A card that was asked for by name begins at its own first line.
    if (w.bodyId !== undefined) this.modPanel.querySelector('[data-role="settle-form"]')?.scrollIntoView({ block: 'start' });
    else if (w.voyage !== undefined) this.modPanel.querySelector(`[data-role="voyage"][data-voyage="${w.voyage}"]`)?.scrollIntoView({ block: 'start' });
  }

  /** K2-2: an outpost on a neighbouring free tile: price and time before the tap, progress and cancel after it. */
  private claimRow(c: HTMLElement, body: Body, sector: number): void {
    const g = this.game;
    const me = g.state.states.find((x) => x.id === g.player);
    const col = me && colonyOf(me, body.id);
    if (!me || !col || !me.known || !isKnown(me, body.id, sector)) return;
    const job = claimOn(col, sector);
    const row = c.appendChild(el('div', 'lp-row'));
    row.dataset.role = 'card-claim';
    if (job) {
      const f = colonyFlows(g.state, me, col);
      row.appendChild(el('span', undefined, `Karakol: ${orderEta(job, g.state.tick, f.efficiency)}`));
      this.btn('İptal', 'Karakolu iptal et (kullanılmayan malzeme döner)', () => g.submit({ issuer: g.player, cmd: { type: 'order', bodyId: body.id, orderId: job.id, op: 'cancel' } }), row).dataset.role = 'claim-cancel';
      return;
    }
    const p = claimPreview(g.state, me.id, body.id, sector);
    const b = this.btn('Karakol kur', p.ok ? 'Bu komşu karoyu karakolla toprağınıza katın' : `Kurulamaz: ${p.reason}`, () => g.submit({ issuer: g.player, cmd: { type: 'claim', bodyId: body.id, sector } }), row);
    b.dataset.role = 'claim-go';
    b.disabled = !p.ok;
    row.appendChild(el('small', undefined, p.ok ? `${matText(p.cost)} · ~${p.hours ?? '?'} sa · ${p.effect}` : p.reason!)).dataset.role = 'claim-info';
    if (!p.ok && p.reason?.startsWith('malzeme')) costRow(c, 'Maliyet', p.cost, col.stock, 'claim-cost');
  }
  private journalOpen = false;
  // ------------------------------------------------------------ map overlays
  setOverlay(k: keyof OverlayFlags, on: boolean): void {
    this.overlays = { ...this.overlays, [k]: on };
    this.overlayKey = '';
    this.updateOverlay();
    if (this.module === 'map') this.renderMap();
  }

  private updateOverlay(): void {
    const g = this.game;
    // The ways show while the logistics tab is open, or by their own layer.
    const f = { ...this.overlays, haul: !!this.overlays.haul || (g.economyPanel.open && g.economyPanel.tab === 'haul') };
    const body = this.focusBody();
    const key = `${body}:${Math.floor(g.state.tick / 60)}:${f.zones}${f.grid}${f.survey}${f.haul}:${g.viewLayer === 'underground'}:${this.element}`;
    // A loaded game may show the same body at the same hour: its deposits are another world's.
    if (key === this.overlayKey && this.overlayState === g.state) return;
    this.overlayKey = key;
    this.overlayState = g.state;
    // KOMPLEKS-2.1: outcrops belong to the normal scene, so the deposits are always derived; the mineral layer
    // (`minerals`) decides whether bodies, signals and symbols are shown at the surface.
    this.overlay = { ...buildOverlay(g.state, g.player, body, { ...f, survey: true }, f.survey || g.viewLayer === 'underground' ? this.element : null), minerals: f.survey };
  }

  private renderMap(): void {
    const g = this.game;
    this.panelHead('Harita katmanları');
    const p = this.modPanel;
    const body = g.state.bodies.find((b) => b.id === this.focusBody());
    p.appendChild(el('p', 'hint', `Gövde: ${body?.name ?? '—'} (takip edilen veya seçili gövde). Katmanlar yalnız görünümü değiştirir.`));
    const row = p.appendChild(el('div', 'lp-row'));
    const t = (k: keyof OverlayFlags, label: string) => {
      const b = this.btn(label, `${label} katmanı`, () => this.setOverlay(k, !this.overlays[k]), row);
      b.dataset.overlay = k;
      b.classList.toggle('active', !!this.overlays[k]);
      b.setAttribute('aria-pressed', String(!!this.overlays[k]));
    };
    t('zones', 'Bölge');
    t('grid', 'Şebeke');
    t('survey', 'Maden');
    t('haul', 'Lojistik');
    const grid = this.btn('Sektör ızgarası', 'Sektör ızgarası', () => {
      g.setSectorGrid(!g.settings.sectorGrid);
      this.renderMap();
    }, row);
    grid.classList.toggle('active', g.settings.sectorGrid);
    grid.setAttribute('aria-pressed', String(g.settings.sectorGrid));
    for (const l of overlayLegend(this.overlays)) p.appendChild(el('p', 'hint', l)).dataset.role = 'legend';
    // K2-1: element filter over what the player has identified, and the permanent discovery journal.
    const finds = findsOf(g.state, g.player);
    if ((this.overlays.survey || g.viewLayer === 'underground') && finds.length) {
      const fr = p.appendChild(el('div', 'lp-row el-filter'));
      fr.dataset.role = 'element-filter';
      const pickEl = (r: Resource | null) => () => {
        this.element = this.element === r ? null : r;
        this.overlayKey = '';
        this.updateOverlay();
        this.renderMap();
      };
      const all = this.btn('Hepsi', 'Bütün elementleri göster', pickEl(null), fr);
      all.classList.toggle('active', this.element === null);
      const parts = g.player === null ? new Set<Resource>() : knownParts(g.state, g.player, this.focusBody());
      for (const f of RESOURCES.filter((r) => parts.has(r) || finds.some((x) => x.res === r)).map((res) => ({ res }))) {
        const b = this.btn('', `Yalnız ${MATERIAL_LABEL[f.res]} yatakları ve onu içeren cevherler`, pickEl(f.res), fr);
        b.dataset.element = f.res;
        b.classList.toggle('active', this.element === f.res);
        b.setAttribute('aria-pressed', String(this.element === f.res));
        b.appendChild(elementTile(f.res));
      }
    }
    const log = journal(g.state, g.player);
    const jr = p.appendChild(el('details'));
    jr.dataset.role = 'journal';
    jr.open = this.journalOpen;
    jr.ontoggle = () => (this.journalOpen = jr.open);
    jr.appendChild(el('summary', undefined, `Keşif günlüğü (${log.length})`));
    if (!log.length) jr.appendChild(el('p', 'hint', 'Henüz yeni bir element tanımlanmadı. Analiz edilen yataklar burada kalıcı olarak listelenir.'));
    for (const f of log) {
      const r = jr.appendChild(el('div', 'lp-row'));
      r.appendChild(elementTile(f.res));
      r.appendChild(el('span', undefined, `${MATERIAL_LABEL[f.res]} · ${dayText(f.tick)} · ${placeText(g.state, f)}`));
      this.btn('Git', `${MATERIAL_LABEL[f.res]} yatağına git`, () => g.goTo(f), r).dataset.role = 'journal-go';
    }
    const o = this.overlay;
    if (o) {
      const lines: string[] = [];
      if (this.overlays.zones) lines.push(o.zones.length ? o.zones.map((z) => `${z.label}: s${z.sectors[0]}–s${z.sectors[z.sectors.length - 1]}${z.layer === 'underground' ? ' (yeraltı)' : ''}`).join(' · ') : 'Bu gövdede bölgeniz yok.');
      if (this.overlays.grid) {
        const c = { node: 0, ok: 0, short: 0, off: 0 };
        for (const m of o.grid.values()) c[m]++;
        lines.push(o.grid.size ? `Şebeke: ${c.node} düğüm · ${c.ok} bağlı · ${c.short} açıkta · ${c.off} şebekesiz` : 'Bu gövdede şebekeniz yok.');
      }
      if (this.overlays.survey) lines.push(o.survey.length ? `Maden: ${o.survey.length} karoda yatak veya belirti (${o.survey.filter((x) => x.amount !== null).length} analizli, ${o.survey.filter((x) => x.exact).length} ölçülmüş)` : 'Keşfedilmiş yatak yok.');
      for (const l of lines) p.appendChild(el('p', undefined, l)).dataset.role = 'overlay-info';
    }
  }

  // ------------------------------------------------------------ units quick-select
  private loadPinsOnce(): void {
    const k = worldKey(this.game.state);
    if (k === this.pinKey) return;
    this.pinKey = k;
    this.pins = loadPins(localStorage, k);
  }

  pinned(): Id[] {
    this.loadPinsOnce();
    const clean = cleanPins(this.pins, this.game.state, this.game.player);
    if (clean.length !== this.pins.length) {
      this.pins = clean;
      savePins(localStorage, this.pinKey, clean);
    }
    return clean;
  }

  pin(id: Id): void {
    this.loadPinsOnce();
    this.pins = togglePin(this.pins, id);
    savePins(localStorage, this.pinKey, this.pins);
    this.renderUnits();
  }

  /** Zooms out until all these bodies fit: round their common planet, or the whole system. */
  private showWay(ids: Id[]): void {
    const g = this.game;
    const list = ids.map((id) => g.state.bodies.find((b) => b.id === id)).filter((b) => b !== undefined);
    const small = Math.min(g.camera.width, g.camera.height);
    const root = list.find((b) => list.every((q) => q === b || q.orbit?.parentId === b.id));
    if (!root || root.kind === 'star') return g.flyTo(null, small / 900);
    const layout = layoutSystem(g.state, renderTime(g.state, g.clock.alpha));
    const c = layout.get(root.id)!;
    const far = Math.max(1.8 * c.r, ...list.map((b) => { const v = layout.get(b.id)!; return Math.hypot(v.x - c.x, v.y - c.y) + 1.6 * v.r; }));
    g.flyTo(root.id, Math.min(g.bodyZoom(root.id), (0.42 * small) / far));
  }

  focusUnit(id: Id): void {
    const g = this.game;
    const u = g.state.units.find((x) => x.id === id);
    if (!u) return;
    g.selectedUnit = id;
    g.selection = { kind: 'unit', unitId: id };
    // Between the bodies the whole system is the place to look.
    if (g.state.bodies.find((b) => b.id === u.bodyId)?.kind === 'star') g.flyTo(null, Math.min(g.camera.width, g.camera.height) / 900);
    else g.flyTo(u.bodyId, g.bodyZoom(u.bodyId));
  }

  private unitsSig = '';
  private renderUnits(): void {
    if (this.module !== 'units') return;
    const g = this.game;
    const s = g.state;
    const pins = this.pinned();
    const list = ownUnits(s, g.player);
    const sig = `${pins.join(',')}|${g.selectedUnit}|${list.map((u) => `${u.id}:${u.status}:${u.bodyId}:${Math.floor(u.angle * 64)}`).join(',')}`;
    if (sig === this.unitsSig && !this.modPanel.classList.contains('hidden') && this.modPanel.dataset.module === 'units') return;
    this.unitsSig = sig;
    this.inPlace(() => {
    this.panelHead('Birlikler');
    const p = this.modPanel;
    p.appendChild(el('p', 'hint', 'Hızlı seçim: ★ ile sabitleyin (bu cihazda saklanır). "Seç" birimi vurgular, ⌖ kamerayı birimin gövdesine götürür.'));
    const row = (u: (typeof list)[number], parent: HTMLElement) => {
      const r = parent.appendChild(el('div', 'lp-job unit-row'));
      r.dataset.unit = String(u.id);
      if (u.id === g.selectedUnit) r.classList.add('sel');
      const body = s.bodies.find((b) => b.id === u.bodyId);
      const sec = body ? Math.floor(u.angle * body.sectors.length) : 0;
      r.appendChild(el('span', undefined, `${UNIT_LABEL[u.kind]} #${u.id} · ${body?.name ?? ''} s${sec} · ${u.status}${u.stallReason ? ` (${blockedText(u.stallReason)})` : ''}`));
      const on = pins.includes(u.id);
      const pb = this.btn(on ? '★' : '☆', `${UNIT_LABEL[u.kind]} #${u.id} ${on ? 'sabitlemeyi kaldır' : 'sabitle'}`, () => this.pin(u.id), r);
      pb.dataset.role = 'pin';
      pb.setAttribute('aria-pressed', String(on));
      this.btn('Seç', `${UNIT_LABEL[u.kind]} #${u.id} seç`, () => {
        g.selectedUnit = u.id;
        g.selection = { kind: 'unit', unitId: u.id };
        this.unitsSig = '';
        this.renderUnits();
      }, r).dataset.role = 'select-unit';
      this.btn('', `${UNIT_LABEL[u.kind]} #${u.id} odakla`, () => this.focusUnit(u.id), r, 'focus').dataset.role = 'focus-unit';
    };
    if (pins.length) {
      p.appendChild(el('h4', undefined, 'Sabitlenenler'));
      const box = p.appendChild(el('div', 'ep-pane'));
      box.dataset.role = 'pins';
      for (const id of pins) row(list.find((u) => u.id === id)!, box);
    }
    p.appendChild(el('h4', undefined, `Tüm birimler (${list.length})`));
    const box = p.appendChild(el('div', 'ep-pane'));
    if (!list.length) box.appendChild(el('p', 'hint', 'Biriminiz yok.'));
    for (const u of list.slice(0, 40)) row(u, box);
    if (list.length > 40) box.appendChild(el('p', 'hint', `+${list.length - 40} birim daha`));
    });
  }

  // ------------------------------------------------------------ selection card
  toggleUnitsDrawer(force?: boolean): void {
    const was = this.unitsUi.open;
    // F6.3-CLOSE-04: the drawer's scroll survives stepping aside (targeting) and coming back.
    if (was) this.unitsUi.scroll = this.cardEl.scrollTop;
    this.unitsUi.open = force ?? !this.unitsUi.open;
    if (this.unitsUi.open) this.game.closeDetails();
    this.unitsTab.classList.toggle('active', this.unitsUi.open);
    this.unitsTab.setAttribute('aria-pressed', String(this.unitsUi.open));
    this.cardKey = '!'; // never equal to a real key ("" is the hidden card)
    this.renderCard();
    if (!was && this.unitsUi.open && this.unitsUi.scroll) this.cardEl.scrollTop = this.unitsUi.scroll;
    this.panelLayout.prefer(this.unitsUi.open);
  }

  /** F6.3-05: visible targeting mode (what is being aimed and an easy cancel). */
  renderTargetBar(): void {
    const t = this.game.targeting;
    this.targetBar.classList.toggle('hidden', !t);
    this.targetBar.replaceChildren();
    if (!t) return;
    this.targetBar.appendChild(el('span', undefined, `${t.task === 'move' ? 'Hareket' : 'Keşif'} hedefi: haritada bir karoya dokunun (${t.unitIds.length} birim)`));
    const c = this.btn('İptal', 'Hedeflemeyi iptal et', () => this.game.startTargeting([], t.task), this.targetBar);
    c.dataset.role = 'target-cancel';
    this.cardKey = '!';
    this.renderCard();
  }

  renderCard(): void {
    const g = this.game;
    const s = g.state;
    // KOMPLEKS-1: while a complex is being placed the card follows the place, not the selection.
    const pt = this.tile.placeTile;
    let p: Game['selection'] = pt ? { kind: 'sector', ...pt } : g.selection;
    if (p?.kind === 'unit') {
      const id = p.unitId;
      const unit = s.units.find(u => u.id === id);
      if (!unit || !frameSightFn(s, g.player).unit(unit)) {
        g.selection = p = null;
        g.selectedUnit = null;
        g.closeDetails();
      }
    } else if (p?.kind === 'building') {
      const { bodyId, sector, complex } = p;
      const sec = s.bodies.find(b => b.id === bodyId)?.sectors[sector];
      const visible = sec && (sec.owner === g.player || (knowsFn(s, g.player)(bodyId, sector) && frameSightFn(s, g.player).live(bodyId, sector)));
      if (!visible || (complex !== undefined && !sec?.macro?.some(c => c.id === complex))) {
        g.selection = p = sec ? { kind: 'sector', bodyId, index: sector } : null;
        g.closeDetails();
      }
    }
    // F6.3-05: the drawer and the selection card are one right panel; the drawer wins while open.
    if (this.unitsUi.open) {
      const host = { state: s, player: g.player, submit: (env: Envelope) => g.submit(env), focusUnit: (id: Id) => this.focusUnit(id), startTargeting: (ids: Id[], task: 'move' | 'explore') => g.startTargeting(ids, task), targeting: g.targeting };
      const key = `U:${unitsSig(s, g.player, this.unitsUi, g.targeting)}`;
      if (key === this.cardKey) return;
      if (!this.cardKey.startsWith('U:')) this.cardEl.replaceChildren();
      this.cardKey = key;
      this.cardEl.classList.remove('hidden');
      this.cardEl.classList.add('units-drawer');
      renderUnitsDrawer(this.cardEl, host, this.unitsUi, () => ((this.cardKey = '!'), this.renderCard()), () => this.toggleUnitsDrawer(false));
      return;
    }
    this.cardEl.classList.remove('units-drawer');
    const meSt = s.states.find((x) => x.id === g.player);
    // KOLONİ-1.1: a picked body has a card too, once this state has seen it: what can be done with it.
    const globe = p?.kind === 'body' && meSt?.sky ? s.bodies.find((b) => b.id === p.bodyId && b.kind !== 'star' && skyLevel(meSt, b) > 0) : undefined;
    const show = !!p && (p.kind !== 'body' || !!globe);
    // The own tile under the selection (a complex or a group on it counts as its tile).
    const at = !p || p.kind === 'unit' || p.kind === 'body' ? null : { bodyId: p.bodyId, index: p.kind === 'sector' ? p.index : p.sector };
    const own = at && meSt?.life && s.bodies.find((b) => b.id === at.bodyId)?.sectors[at.index]?.owner === g.player ? at : null;
    if (!pt) {
      const tk = p ? JSON.stringify(p) : '';
      if (tk !== this.tileKey) {
        this.tileKey = tk;
        const next = p?.kind === 'building' ? (p.complex ?? null) : null;
        if (next !== this.tile.open || next === null) this.tile.select(next);
      }
    }
    const probe = p?.kind === 'unit' ? s.units.find((u) => u.id === p.unitId && u.owner === g.player && u.spaceflight) : undefined;
    const probeBody = probe && s.bodies.find((b) => b.id === probe.bodyId);
    const flight = probe?.spaceflight;
    const flightKey = flight ? `${flight.ascentS !== undefined}:${!!flight.impact}:${!!flight.burn}:${!!flight.plan}:${probe.bodyId}:${flight.mission?.nodes.length}:${!!flight.land}:${flight.landed ? `${flight.landed.sector}${mineKey(probe, meSt)}` : ''}:${flight.result?.tick}:${flight.powerWh === undefined ? '' : powerMode(flight)}:${meSt?.research?.done.includes('C_ORBIT')}:${meSt?.voyages?.find((r) => r.craft === probe.id)?.note ?? ''}` : `${Math.floor(s.tick / 60)}:${p && p.kind !== 'unit' ? errandKey(s, meSt, s.bodies.find((b) => b.id === p.bodyId)) : ''}`;
    const key = show ? `${JSON.stringify(p)}:${flightKey}:${g.selectedUnit}:${this.overlays.survey}${g.viewLayer}${this.vehicleUi.space.settle.leave ?? ''}:${own ? this.tile.key(own.bodyId, own.index) : ''}` : '';
    if (show && probe && probeBody) {
      const telemetry = this.cardEl.querySelector<HTMLElement>('[data-role="probe-telemetry"]');
      if (telemetry) {
        const latest = probeTelemetry(probe, probeBody);
        if (telemetry.textContent !== latest) telemetry.textContent = latest;
        const energy = this.cardEl.querySelector<HTMLElement>('[data-role="probe-energy"]');
        if (energy) setText(energy, energyLine(probe, s));
      }
    }
    this.cardEl.classList.toggle('hidden', !show);
    if (key === this.cardKey || (this.cardHeld && show && this.cardKey !== '!')) return;
    const scroll = this.cardEl.scrollTop;
    this.cardKey = key;
    this.cardEl.classList.toggle('tile', !!own);
    if (!show || !p) return;
    const c = this.cardEl;
    c.replaceChildren();
    const head = c.appendChild(el('div', 'card-head'));
    const close = this.btn('', 'Seçimi kapat', () => {
      g.selection = null;
      g.selectedUnit = null;
      this.renderCard();
    }, head, 'close');
    close.classList.add('close');
    const line = (t: string, cls?: string) => c.appendChild(el('p', cls, t));
    if (globe && meSt) {
      const lv = skyLevel(meSt, globe);
      head.prepend(el('strong', undefined, lv === 1 ? 'Bilinmeyen uydu' : globe.name));
      line(lv === 1 ? 'Karanlık silüet: kütlesi ve yörüngesi bilinmiyor' : `${lv >= 3 && isSmall(globe) ? familyName(globe) : BODY_KIND_LABEL[globe.kind]} · ${SKY_LABEL[lv as 2 | 3 | 4]}`, 'hint').dataset.role = 'card-body';
      renderErrands(c, s, meSt, globe);
      const acts = c.appendChild(el('div', 'card-acts'));
      this.btn('Gökyüzü ›', 'Bilinenler ve gözlem', () => g.toSky(globe.id), acts).dataset.role = 'card-sky';
      this.btn('Ayrıntı', 'Ayrıntı', () => g.showDetails(p), acts).dataset.role = 'card-details';
      this.cardEl.scrollTop = scroll;
      return;
    }
    if (p.kind === 'unit') {
      const u = s.units.find((x) => x.id === p.unitId);
      // Gone (lost, or taken into the yard after its landing): no empty card stays behind.
      if (!u) {
        this.cardEl.classList.add('hidden');
        return void (g.selection = null);
      }
      const body = s.bodies.find((b) => b.id === u.bodyId);
      head.prepend(el('strong', undefined, u.spaceflight ? craftName(u) : `${UNIT_LABEL[u.kind]} #${u.id}`));
      if (probe && probeBody) {
        // KOLONİ-1.1: from the craft to the task it is on, or to what its place offers next.
        const r = meSt && tripOf(meSt, probe.id);
        if (r) {
          const row = c.appendChild(el('div', 'errand-now'));
          row.dataset.role = 'card-trip';
          tripLink(row, s, r);
          row.appendChild(el('small', r.wait ? 'vp-warn' : 'hint', `${r.wait ? '⚠ ' : '▸ '}${r.note ?? 'başlıyor'}`));
        } else if (probeBody.kind !== 'star' && meSt?.sky) this.btn(`${probeBody.name} görevleri ›`, `${probeBody.name} için yapılabilecek işler`, () => goTo({ to: 'body', bodyId: probeBody.id }), c).dataset.role = 'card-errands';
        renderOrbitCard(c, s, g.player, probeBody, probe, (env) => g.submit(env), (ids) => this.showWay(ids));
        return;
      }
      const ownerSt = s.states.find((x) => x.id === u.owner);
      line(`${unitStateText(u)}${u.stallReason ? ` — ${blockedText(u.stallReason)}` : ''}`, u.status === 'stalled' ? 'warn' : undefined);
      line(`${body?.name ?? ''} · s${body ? Math.floor(u.angle * body.sectors.length) : '?'} · ${LAYER_LABEL[u.layer]} · ${u.owner === g.player ? 'sizin' : (ownerSt?.name ?? '?')}`);
      // F6.3-03: a scout team's crew and disbanding at home (people return to the workforce).
      if (u.owner === g.player && u.kind === 'scout' && u.crew) {
        line(`Keşif ekibi: ${u.crew} kişi (iş gücünden ayrılmış)`);
        const cmd = { type: 'scoutTeam' as const, op: 'disband' as const, unitId: u.id };
        const why = teamCheck(s, g.player, cmd);
        const d = this.btn('Ekibi dağıt', why ? `Dağıtılamaz: ${why}` : `${u.crew} kişi iş gücüne döner`, () => g.submit({ issuer: g.player, cmd }), c);
        d.disabled = !!why;
        d.dataset.role = 'card-team-disband';
      }
      if (u.owner === g.player && (u.kind === 'scout' || u.kind === 'ground') && s.states.find((x) => x.id === g.player)?.known) {
        const auto = u.kind === 'scout';
        const ex = this.btn(u.explore ? 'Durdur' : auto ? 'Keşif + analiz' : 'Otomatik keşif', u.explore ? 'Otomatik keşfi durdur' : auto ? 'Otomatik keşif: bilinmeyen alanı gez, her yeni sektörde numune analizi yap' : 'En yakın bilinmeyen alanı otomatik keşfet', () => g.submit({ issuer: g.player, cmd: u.explore ? { type: 'moveUnit', unitId: u.id, targetAngle: u.angle } : { type: 'explore', unitId: u.id, ...(auto ? { survey: true } : {}) } }), c);
        ex.dataset.role = 'card-explore';
        // Return: back to the colony's most populous own sector on this body.
        const home = body?.sectors.filter((x) => x.owner === g.player).sort((a, b) => b.population - a.population)[0];
        if (home && body && Math.floor(u.angle * body.sectors.length) !== home.index) this.btn('Eve dön', `Birimi s${home.index} sektörüne geri gönder`, () => g.submit({ issuer: g.player, cmd: { type: 'moveUnit', unitId: u.id, targetAngle: (home.index + 0.5) / body.sectors.length } }), c).dataset.role = 'card-return';
      }
      // F6.0: an own vehicle: its three reserves in one line and the fleet panel.
      if (u.kind === 'vehicle' && u.vehicle && 'fuel' in u.vehicle && u.owner === g.player) {
        const v = u.vehicle;
        line(`Görev: ${v.retrofit ? 'güncelleniyor' : (TASK_LABEL[v.task.kind] ?? v.task.kind)}`);
        line(`Yakıt ${v.fuel} (${rangeNow(u, body)} km) ${u.layer === 'atmosphere' ? ` · yükseklik ${u.altitudeKm.toLocaleString('tr-TR')} km` : ''} · güç ${v.power} kWh${v.life ? ` · yaşam ${v.life} sa` : ''} · durum ‰${v.condition}`);
        if (v.warn) line(`⚠ ${v.warn}`, 'warn');
        // F6.3-02: why a parked vehicle waits (range advice, no target, service).
        if (v.why && v.task.kind === 'idle') line(`Bekliyor: ${v.why}`, 'hint');
        // LOJİSTİK-1.1: the depots it fills up at on its way, and what is set aside for it there.
        else if (v.legs && v.why) line(v.why, 'hint');
        this.btn('Filo', 'Araçlar panelinde bu araç', () => {
          this.vehicleUi.tab = 'fleet';
          this.vehicleUi.sel = [u.id];
          this.openModule('vehicles');
        }, c).dataset.role = 'card-fleet';
      }
    } else if (p.kind === 'trace') {
      const list = g.traces(p.keys);
      // Seen again, or found gone: nothing is left to remember.
      if (!list.length) {
        this.cardEl.classList.add('hidden');
        return void (g.selection = null);
      }
      head.prepend(el('strong', undefined, list.length > 1 ? `Son bilinen ${list.length} varlık` : `${traceTitle(list[0]!)} · son bilinen`));
      for (const t of list.slice(0, 6)) {
        const d = c.appendChild(el('div', 'trace'));
        d.dataset.role = 'trace';
        d.dataset.key = t.key;
        if (list.length > 1) d.appendChild(el('b', undefined, traceTitle(t)));
        for (const l of traceLines(s, t)) d.appendChild(el('p', undefined, l));
      }
      if (list.length > 6) line(`+${list.length - 6} varlık daha`, 'hint');
    } else if (p.kind === 'building' && !own) {
      const body = s.bodies.find((b) => b.id === p.bodyId)!;
      const sec = body.sectors[p.sector]!;
      const types = p.building ? [p.building] : BUILDING_TYPES.filter((t) => sec.buildings[t]);
      head.prepend(el('strong', undefined, p.building ? BUILDING_STYLE[p.building].label : 'Yapı grubu'));
      line(types.map((t) => `${BUILDING_STYLE[t].label} ×${sec.buildings[t] ?? 0}: ${BUILDING_FUNCTION[t]}`).slice(0, 3).join(' · '));
      const ownerSt = s.states.find((x) => x.id === sec.owner);
      // F6.3-04 (KI-0061): the selected complex large, from the map's art renderer.
      const cx = sec.macro?.find((x) => x.id === p.complex);
      if (cx) {
        head.querySelector('strong')!.textContent = complexLabel(cx);
        c.appendChild(cardPreview(s, sec.owner, { family: cx.family, width: Math.max(1, cx.width), modules: cx.modules, seed: cx.seed }, { sealed: isOcean(body, sec), ...(cx.art ? { art: cx.art } : {}) }));
      }
      line(`${body.name} · s${sec.index} · ${isOcean(body, sec) ? 'sıvı tabanı' : 'kara'} · ${sec.owner === g.player ? 'sizin' : (ownerSt?.name ?? 'sahipsiz')}`, sec.owner !== g.player ? 'warn' : undefined);
      if (sec.owner === g.player) {
        const b = this.btn('İnşa / yıkım', 'Bu sektörde inşa veya yıkım', () => {
          g.selection = { kind: 'sector', bodyId: body.id, index: sec.index };
          this.openModule('build');
        }, c);
        b.dataset.role = 'card-build';
        if (p.building === 'biolab' || p.building === 'techlab' || p.building === 'observatory') this.btn('Araştırma', 'Araştırma panelini aç', () => this.openModule('research'), c).dataset.role = 'card-research';
      } else line('Yabancı yapı: komut verilemez (yalnız gözlem).', 'hint');
    } else if (at) {
      const body = s.bodies.find((b) => b.id === at.bodyId)!;
      const sec = body.sectors[at.index]!;
      const me = s.states.find((x) => x.id === g.player)!;
      head.prepend(el('strong', undefined, `${body.name} · s${sec.index}`));
      const owner = s.states.find((x) => x.id === sec.owner);
      const known = knowsFn(s, g.player)(body.id, sec.index);
      if (sec.owner !== g.player) line(!known ? 'Keşfedilmemiş' : !frameSightFn(s, g.player).live(body.id, sec.index) ? 'Görüş dışı (harita)' : owner ? owner.name : 'Sahipsiz');
      // KOMPLEKS-2.1: with the deposits on the map, a tapped one is read first (tonnes and depth never stand on the map).
      const under = g.viewLayer === 'underground';
      if (known && !this.tile.placing && !(own && this.tile.open !== null) && (this.overlays.survey || under)) {
        const k = depositKnowledge(s, g.player, body, sec, under ? 'underground' : 'surface');
        if (k.level !== 'unknown') line(`${under ? 'Yeraltı' : 'Yüzey'}: ${depositText(k)}${under && k.items.length ? ` · ${deepDepth(body, sec, k)}` : ''}`).dataset.role = 'card-ore';
        else if (under) line('Yeraltı: karanlık, taranmadı', 'hint').dataset.role = 'card-ore';
        // ENDÜSTRİ-1: grade and components of what was read, one short line per deposit.
        for (const it of k.items) {
          const v = it.resource === 'water' ? undefined : veinOf(body, under ? 'underground' : 'surface', it.resource, sec.index);
          const o = v && oreKnowledge(s, g.player, body, v);
          if (o) line(oreShort(it.resource, o), 'hint').dataset.role = 'card-grade';
        }
      }
      // KOMPLEKS-1: the tile's macro slots first; while placing, nothing else is in the way.
      if (own) this.tile.render(c, me, body, sec);
      if (this.tile.placing) {
        this.cardEl.scrollTop = scroll;
        return;
      }
      // K2-4: with a complex open the tile's own matters (tasks, grid, teams) wait in their own section.
      const area = own && this.tile.open !== null ? this.tile.fold(c, 'tile', `Karo s${sec.index}`) : c.appendChild(el('div', 'tp-tile'));
      if (own && !under) renderSpaceTile(area, s, g.player, body, sec, (at) => this.openSpace(at));
      const say = (t: string, cls?: string, to: HTMLElement = area) => to.appendChild(el('p', cls, t));
      /** Everything long: activity, grid path, other candidates. */
      const long: ((to: HTMLElement) => void)[] = [];
      const later = (t: string, cls?: string, role?: string) =>
        long.push((to) => {
          const e = say(t, cls, to);
          if (role) e.dataset.role = role;
        });
      // F6.3-05: tile tasks: the earliest safe finish among idle teams/vehicles (or a chosen one).
      if (s.units.some((u) => u.owner === g.player && u.bodyId === body.id && (u.kind === 'scout' || u.kind === 'vehicle'))) {
        const row = area.appendChild(el('div', 'lp-row'));
        row.dataset.role = 'card-tasks';
        const info: string[] = [];
        const deepLock = deepScanLock(me);
        for (const [task, label] of [['explore', 'Keşfe gönder'], ['survey', 'Analiz et'], ['deep', 'Derin tara']] as const) {
          if (task !== 'explore' && !known) continue;
          // Work that is finished on this tile needs no button and no sentence.
          if (task !== 'explore' && me.assayed && surveyDone(me, body, sec.index, task === 'deep' ? 'underground' : 'surface')) continue;
          // K2-1: the underground is a separate scan; before its technology the card only names the lock.
          if (task === 'deep' && deepLock) {
            later(`Yeraltı: ${deepLock}`, 'hint');
            continue;
          }
          const word = { explore: 'Keşif', survey: 'Analiz', deep: 'Derin tarama' }[task];
          const res = assignCandidates(s, g.player, body.id, sec.index, task);
          const best = res.candidates[0];
          const who = (x: { kind: string; unitId: Id }) => `${x.kind === 'vehicle' ? 'Araç' : 'Ekip'} #${x.unitId}`;
          const b = this.btn(label, best ? `${label}: ${who(best)} · varış ~${best.travelH} sa · bitiş ~${best.finishH} sa (${best.note})` : `${label}: ${res.reason ?? 'uygun birim yok'}`, () => g.submit({ issuer: g.player, cmd: { type: 'assign', bodyId: body.id, sector: sec.index, task } }), row);
          b.disabled = !best;
          b.dataset.role = `card-${task}`;
          info.push(best ? `${word}: ${who(best)} ~${best.finishH} sa` : `${word}: ${res.reason ?? 'uygun birim yok'}`);
          for (const alt of res.candidates.slice(1, 3)) long.push((to) => (this.btn(`${word}: ${who(alt)} ~${alt.finishH} sa`, `${label}: bunun yerine ${who(alt)}`, () => g.submit({ issuer: g.player, cmd: { type: 'assign', bodyId: body.id, sector: sec.index, task, unitId: alt.unitId } }), to).dataset.role = `card-${task}-alt`));
        }
        // One compact line: the chosen unit and its finish, or the reason (the same reason once).
        const seen = new Set<string>();
        const brief = info.filter((t) => {
          const why = t.replace(/^[^:]*: /, '');
          return seen.has(why) ? false : (seen.add(why), true);
        });
        if (brief.length) say(brief.join(' · '), 'hint').dataset.role = 'card-tasks-info';
      }
      if (sec.owner !== g.player) this.claimRow(area, body, sec.index);
      if (sec.owner === g.player) {
        const col = colonyOf(me, body.id);
        if (col) this.tile.deepMine(area, me, col, body, sec);
        const lies = col && placeAt(me, body, col, sec.index);
        if (lies) {
          say(`Yerel depo: ${localLine(lies)}`, 'hint').dataset.role = 'card-store';
          const what = pairs(lies.mats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
          if (what.length) later(`Depoda: ${what.map(([m, v]) => `${MATERIAL_LABEL[m].toLocaleLowerCase('tr')} ${v}`).join(' · ')}`, 'hint', 'card-store-mats');
        }
        // F6.3-04: the tile's full activity list (same data as the "Faaliyet" labels), in the long section.
        for (const it of bodyActivity(s, g.player, body.id, () => false).filter((x) => x.sector === sec.index)) {
          later(`Faaliyet: ${it.title} — ${it.state === 'active' ? 'çalışıyor' : it.state === 'wait' ? 'bekliyor' : 'boşta'}${it.basis === 'done' ? ' (son saat, gerçekleşen)' : it.basis === 'plan' ? ' (plan/tahmini)' : ''}`, undefined, 'card-activity');
          for (const part of it.parts) later(`· ${part}`, 'hint');
          // F6.3-CLOSE-04: the current hour's plan, only where it differs from what was done.
          if (it.plan.length) later(`Bu saat planı (tahmini): ${it.plan.join(' · ')}`, 'hint', 'card-activity-plan');
        }
        // F6.3-01: grid access: said openly only when something is wrong.
        if (col) {
          const ga = gridAccess(body, me.id, col, sec.index);
          const short = this.overlay?.bodyId === body.id && this.overlay.grid.get(sec.index) === 'short';
          if (short) say('Enerji: güç açığı', 'warn').dataset.role = 'card-power';
          // Without a building nothing is missing yet: the way to the grid is only information.
          if (ga.kind === 'connected' || !sec.macro?.length) later(`Şebeke: ${ga.text}`, 'hint', 'card-grid');
          else say(`Şebeke: ${ga.text}`, 'warn').dataset.role = 'card-grid';
        }
        if (col) {
          const tools = area.appendChild(el('div', 'card-acts'));
          const b = this.btn('Katalog', 'İnşa kataloğu ve yeraltı', () => {
            g.selection = { kind: 'sector', bodyId: body.id, index: sec.index };
            this.openModule('build');
          }, tools);
          b.dataset.role = 'card-build';
          if (sec.buildings.biolab || sec.buildings.techlab || sec.buildings.observatory) this.btn('Araştırma', 'Araştırma panelini aç', () => this.openModule('research'), tools).dataset.role = 'card-research';
          // F6.3-03: train a normal scout team here (no vehicle technology; people reserved, real cost).
          if (sec.population > 0) {
            const cmd = { type: 'scoutTeam' as const, op: 'train' as const, bodyId: body.id, sector: sec.index };
            const why = teamCheck(s, g.player, cmd);
            const cost = teamCost(SCOUT_TEAM_DEFAULT);
            const t = this.btn('Keşif ekibi', why ? `Hazırlanamaz: ${why}` : `${SCOUT_TEAM_DEFAULT} kişi · ${SCOUT_TRAIN_H} sa eğitim · ${cost.food} tayın + ${cost.liquid} t yaşam sıvısı`, () => g.submit({ issuer: g.player, cmd }), tools);
            t.disabled = !!why;
            t.dataset.role = 'card-team-train';
            later(why ? `Keşif ekibi: ${why}` : `Keşif ekibi: ${SCOUT_TEAM_DEFAULT} kişi · ${SCOUT_TRAIN_H} sa eğitim · ${cost.food} tayın + ${cost.liquid} t yaşam sıvısı`, 'hint');
          }
          for (const tr of col.training ?? []) {
            const left = Math.max(0, Math.ceil((tr.done - s.tick) / 60));
            const row = area.appendChild(el('div', 'lp-row'));
            row.dataset.role = 'card-team-training';
            row.appendChild(el('small', undefined, `Eğitimde: ${tr.people} kişi (s${tr.sector}) · ~${left} sa`));
            this.btn('İptal', 'Eğitimi iptal et (maliyet iade, kişiler işe döner)', () => g.submit({ issuer: g.player, cmd: { type: 'scoutTeam', op: 'cancel', bodyId: body.id, id: tr.id } }), row).dataset.role = 'card-team-cancel';
          }
        }
      } else if (known && sec.population > 0) say(`Nüfus ${sec.population.toLocaleString('tr-TR')}`);
      if (long.length) {
        const more = this.tile.fold(area, 'tile-more', 'Karo ayrıntıları');
        for (const add of long) add(more);
      }
      if (known) {
        const f = this.btn('Yakın odak', 'Sektöre yakın odak', () => g.focusSurface(body.id, sec.index), c, 'focus');
        f.dataset.role = 'card-focus';
      }
      // ASTEROİT-1: ground of a small body: what is known of its ore, and the way to the mining run.
      if (isSmall(body)) {
        const lodes = lodesAt(s, me, body, sec.index).slice(0, 4);
        line(lodes.length ? lodes.map(lodeText).join('\n') : signText(s, me, body) ?? 'Cevheri bilinmiyor: bir araç yörüngeden belirti arar, türü ve miktarı yerinde okunur.', 'hint').dataset.role = 'card-stone-ore';
      }
      // KOLONİ-1: how this people would do here; on an own tile with a kit, its orders.
      if (me && known && sec.owner === g.player && sec.camp) kitRow(c, s, me, body, sec.index, this.vehicleUi.space.settle, () => this.refresh(true), (cmd) => g.submit({ issuer: g.player, cmd }));
      const site = me && known && sec.owner === null ? tileSettle(s, me, body, sec.index) : null;
      if (site) line(site.text, site.no ? 'vp-warn' : 'hint').dataset.role = 'card-settle-fit';
      // KOLONİ-1.1: away from home a tile offers the jobs of its body, this tile chosen where a tile is.
      if (me?.sky && homeColony(s, me)?.bodyId !== body.id) renderErrands(c, s, me, body, site && !site.no ? { sector: sec.index } : {});
    }
    const more = this.btn('Ayrıntı', 'Ayrıntı', () => g.showDetails(own ? { kind: 'sector', bodyId: own.bodyId, index: own.index } : p), c);
    more.dataset.role = 'card-details';
    // Actions in one row at the bottom of the card.
    const acts = c.appendChild(el('div', 'card-acts'));
    for (const b of [...c.querySelectorAll<HTMLButtonElement>(':scope > button:not(.tp-fold)')]) acts.appendChild(b);
    this.cardEl.scrollTop = scroll;
  }
}
