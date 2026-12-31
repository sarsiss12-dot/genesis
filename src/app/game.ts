/**
 * Technical demo application: wires the local session, fixed-step clock,
 * renderer, camera, gestures, HUD and details panel together (F0-06).
 */
import { isProbe, JOB_LABEL } from '../sim/voyages';
import { isSmall } from '../sim/approach';
import { BODY_KIND_LABEL, BUILDING_FUNCTION, bodyLabel, LAYER_LABEL, unitStateText } from './labels';
import { POOL_LABEL, TECH } from '../sim/research';
import { roughAtmosphere, skyFn } from '../sim/sky';
import { frameSightFn } from '../sim/sight';
import { createSave, loadSave } from '../persist/save';
import { readSlot, writeSlot } from '../persist/storage';
import { validateCommand, type Command, type Envelope } from '../sim/commands';
import { assignCandidates } from '../sim/assign';
import { maxUndergroundSlots, UNDERGROUND_BUILDINGS } from '../sim/constants';
import { isOcean } from '../sim/coords';
import { landformText } from '../sim/macro';
import type { TickEvent } from '../sim/events';
import { strikeSpec } from '../sim/meteor';
import { soloPlayer } from '../sim/ai';
import { Session } from '../sim/session';
import { BUILDING_TYPES, SCIENCE_POOLS, type GameState, type Id, type WorldConfig } from '../sim/types';
import { angleDelta, applyLock, Camera, CameraFlight, dragZone, makeLock, rotateLock, stableAngleRadius, type FollowLock } from './camera';
import { FixedStepClock } from './clock';
import { GestureTracker, type GestureAction } from './gestures';
import { PerfMonitor } from './perf';
import { hitTrace, traceLines, tracesOf, traceTitle, type Trace } from './traces';
import { pick, pickGround, type PickResult } from './pick';
import { drawnSymbols, hitSymbol, symbolUnit, type SymbolMark } from './mapSymbols';
import { VehicleSprites } from './vehicleSprites';
import { BiotaArt } from './biota';
import { BUILDING_STYLE, knowsFn, render, siteGround, type Flash, type HudRect, type RenderStats, type ViewLayer } from './render';
import { layoutSystem, renderTime, type VisualBody } from './scale';
import { newSkyUi } from './skyPanel';
import { knownLayout } from './skySpot';
import { INSTALL_GUIDE, isFullscreen, isStandaloneDisplay, toggleFullscreen, type FsDocument, type FsElement } from './fullscreen';
import { canvasSize, type CanvasSize } from './viewport';
import { knownEnv, PlanetArt, type Quality } from './planetArt';
import type { KnownEnv } from './terrain';
import { blockedText, buildCost, canBuildIn, designOf, excavateCost } from '../sim/speciesRules';
import { BIOCHEM_LABEL, SOLVENT_LABEL } from '../sim/species';
import type { Climate } from '../sim/environment';
import { colonyOf, HARVEST_LABEL } from '../sim/life';
import { BIOME_LABEL, biomeOf, faunaCap, floraCapEff, weatherAt } from '../sim/ecology';
import { HARVEST_MODES } from '../sim/types';
import { LifePanel } from './lifePanel';
import { EconomyPanel, type EconomyTab } from './economyPanel';
import type { Goto } from './materialLink';
import { DiscoveryNotice, type Find } from './discovery';
import { Hud, MODULES } from './hud';
import { craftName } from './orbitPanel';
import { hitMark, MARK_HIT } from './veins';
import { deepDepth } from './labels';
import { deepScanLock, digBlock, isAssayed, MATERIAL_LABEL, surveyTicks } from '../sim/economy';
import { depositKnowledge, depositText, mapsFn, RESOURCE_SYMBOL, roughTonnes } from '../sim/knowledge';
import { veinOf, veinReserve } from '../sim/veins';
import { nameConflicts } from '../sim/names';
import { floraCap, floraFamily, FLORA_LABEL } from '../sim/biosphere';

/** Presentation-only settings (never part of the simulation state or saves). */
export interface ViewSettings {
  /** Backing-store device-pixel-ratio cap (quality vs. fill rate). */
  dprCap: number;
  /** Planet texture quality: LOD ceiling, clouds, generation budget. */
  quality: Quality;
  /** Debug overlay of sector boundaries at the rim. */
  sectorGrid: boolean;
  /**
   * Automatic quality: start high, drop to low once if frames stay slow
   * (F1.0-05). Choosing a quality by hand turns it off.
   */
  autoQuality: boolean;
  /** HUD.1-01 developer overlay (FPS/tick line and the demo meteor); off by default. */
  devOverlay: boolean;
  /** HUD panel opacity (permille of the token alpha) and text scale (percent). */
  hudAlpha: number;
  hudScale: number;
  /** HUD.1-04 near focus: where the focused surface sits in the free view area (percent from its top). */
  focusY: number;
  /** F5.0-03: optional cheap vignette over the view (CSS, no canvas cost); off by default. */
  vignette: boolean;
  /** F6.3-07: light colour grade on the world canvas only (CSS filter; HUD untouched; off on low quality). */
  grade: boolean;
  /** F6.3-04: "Faaliyet" tile activity labels (device preference, off by default). */
  activity: boolean;
  /** F6.3-CLOSE-05: "Simgeler" role pictograms at far/mid zoom (device preference, on by default). */
  symbols: boolean;
}
export const FOCUS_YS = [50, 68] as const;
export const HUD_ALPHAS = [700, 850, 1000] as const;
export { HUD_SCALES, HUD_SHORT_PX, HUD_TINY_PX, normalizeHudScale } from './hudScale';
import { HUD_SCALES, HUD_SHORT_PX, HUD_TINY_PX, normalizeHudScale } from './hudScale';

/** Mean frame time (ms) above which automatic quality drops to low. */
export const AUTO_QUALITY_SLOW_MS = 40;
/** Frames averaged for that decision (after the first 60 frames). */
export const AUTO_QUALITY_FRAMES = 120;

export const SETTINGS_KEY = 'genesis.view';

export function loadSettings(): ViewSettings {
  const d: ViewSettings = { dprCap: 2, quality: 'high', sectorGrid: false, autoQuality: true, devOverlay: false, hudAlpha: 1000, hudScale: 100, focusY: 68, vignette: false, grade: false, activity: false, symbols: true };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return d;
    const v = JSON.parse(raw) as Partial<ViewSettings>;
    return {
      dprCap: typeof v.dprCap === 'number' && v.dprCap >= 1 && v.dprCap <= 3 ? v.dprCap : d.dprCap,
      quality: v.quality === 'low' || v.quality === 'high' ? v.quality : d.quality,
      sectorGrid: v.sectorGrid === true,
      // Settings saved before F1.0-05 with an explicit quality keep it.
      autoQuality: typeof v.autoQuality === 'boolean' ? v.autoQuality : v.quality === undefined,
      devOverlay: v.devOverlay === true,
      hudAlpha: (HUD_ALPHAS as readonly unknown[]).includes(v.hudAlpha) ? v.hudAlpha! : d.hudAlpha,
      hudScale: v.hudScale === undefined ? d.hudScale : normalizeHudScale(v.hudScale),
      focusY: (FOCUS_YS as readonly unknown[]).includes(v.focusY) ? v.focusY! : d.focusY,
      vignette: v.vignette === true,
      grade: v.grade === true,
      activity: v.activity === true,
      symbols: v.symbols !== false,
    };
  } catch {
    return d;
  }
}


export class Game {
  session: Session;
  readonly clock = new FixedStepClock();
  readonly camera = new Camera();
  readonly perf = new PerfMonitor();
  readonly gestures: GestureTracker;
  /** The state this player leads; a loaded world brings its own. */
  player: Id;
  /** Body-relative follow lock (F2.1-04); null = free camera. Presentation only. */
  lock: FollowLock | null = null;
  /** Last followed body, for the lock toggle. */
  private lastLockId: Id | null = null;
  /** Current one-finger drag: zone classified once at pointer-down and kept for the whole gesture. */
  private drag: { zone: 'near' | 'far'; lastAngle: number | null } | null = null;
  selection: PickResult = null;
  selectedUnit: Id | null = null;
  lastRenderStats: RenderStats | null = null;
  private flashes: Flash[] = [];
  private ctx: CanvasRenderingContext2D;
  private last = -1;
  private hudTimer = 0;
  /** Current canvas geometry (CSS box, backing store, per-axis scale). */
  size: CanvasSize = canvasSize(1, 1, 1, 1);
  private rect = { left: 0, top: 0 };
  private resizePending = false;
  readonly settings: ViewSettings = loadSettings();
  readonly art = new PlanetArt(
    (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
    () => performance.now(),
    (data, w, h) => new ImageData(data as Uint8ClampedArray<ArrayBuffer>, w, h),
  );
  /** Close-zoom flora/fauna and species silhouettes (F2.1-02/05), bounded caches. */
  readonly vehicleSprites = new VehicleSprites((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
  readonly biota = new BiotaArt((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
  fullscreenState: 'off' | 'on' = 'off';
  autoDowngraded = false;
  private slowAcc = { sum: 0, n: 0 };
  private framesSeen = 0;
  /** Active smooth camera transition (F1.0-04); user input cancels it. */
  flight: { f: CameraFlight; targetId: Id | null; fromRot: number } | null = null;
  static readonly FLIGHT_MS = 650;
  /** Presentation layer emphasis and on-request cutaway (F1.0-03). */
  /** K2-1: "new element" cards, from the player's own discovery registry. */
  readonly discovery: DiscoveryNotice;
  viewLayer: ViewLayer = 'surface';
  cutaway = false;
  private layersEl: HTMLElement;
  private installPrompt: { prompt: () => Promise<unknown> } | null = null;
  private toastTimer: number | undefined;
  readonly log: string[] = [];
  /** F3.0-08 colony ledger panel (toggle from the HUD). */
  readonly lifePanel: LifePanel = new LifePanel(this);
  /** F4.0-09 local economy panel (resources, build, queue, grid, zones). */
  readonly economyPanel: EconomyPanel = new EconomyPanel(this);
  /** HUD.1 top bar, dropdowns, module strip, selection card. */
  hudUi!: Hud;
  private perfText!: HTMLElement;

  selectedSector(): { bodyId: Id; index: number } | null {
    const p = this.selection;
    return p?.kind === 'sector' ? { bodyId: p.bodyId, index: p.index } : p?.kind === 'building' ? { bodyId: p.bodyId, index: p.sector } : null;
  }

  /** Panels share the left column through the HUD module registry: opening one closes the others. */
  togglePanel(which: 'life' | 'economy', tab?: EconomyTab): void {
    if (which === 'life') return this.hudUi.openModule('species');
    if (!tab) return this.hudUi.openModule('economy');
    this.hudUi.openModule(tab === 'build' ? 'build' : tab === 'zones' ? 'automation' : 'economy', true);
    if (tab !== 'build' && tab !== 'zones') this.economyPanel.toggle(true, tab);
  }

  /** "Back": closes the open dropdown, else the details panel, else the active module panel. */
  back(): void {
    if (this.hudUi.closeDrop()) return;
    if (!this.details.classList.contains('hidden')) return this.closeDetails();
    if (this.targeting) return this.startTargeting([], this.targeting.task);
    const cardFront = this.hudUi.panelLayout.prefersCard || !this.hudUi.activeModule();
    if (cardFront && this.hudUi.unitsUi.open) return this.hudUi.toggleUnitsDrawer(false);
    if (cardFront && this.hudUi.tile.placing) return this.hudUi.tile.cancelPlacing();
    if (this.economyPanel.closeMaterial()) return;
    if (this.economyPanel.returnToDecision() || this.lifePanel.returnToDecision()) return;
    const r = this.hudUi.researchUi;
    if (this.hudUi.activeModule() === 'research' && r.back) return r.back.go();
    this.hudUi.openModule(null);
  }
  /** BİLİM-1: open the research screen from a named place; its "Geri" leads there again. */
  private toResearch(tech?: string): void {
    const ui = this.hudUi.researchUi;
    const t = tech ? TECH.get(tech) : undefined;
    const was = this.hudUi.activeModule();
    if (was !== 'research') {
      const eco = this.economyPanel.open ? this.economyPanel.spot() : null;
      const label = eco?.label ?? (was ? MODULES.find((m) => m.id === was)!.label : this.selection?.kind === 'sector' ? `Karo ${this.selection.index}` : 'Harita');
      const go = (): void => {
        this.hudUi.openModule(eco ? null : was, true);
        eco?.back();
        this.hudUi.syncModules();
      };
      ui.back = { label, go };
    }
    if (t) Object.assign(ui, { tree: t.tree, open: t.id, side: 'tech', filter: 'all', find: '' });
    ui.sky = null;
    this.hudUi.openModule('research', true);
  }

  /** Where the bodies stand on the screen now, as far as the player may know (skySpot). */
  private layoutNow(): Map<Id, VisualBody> {
    return knownLayout(this.state, this.player, layoutSystem(this.state, renderTime(this.state, this.clock.alpha)));
  }

  /** BİLİM-2: the sky screen, with a body's card open; "Geri" leads back to where it was asked for. */
  toSky(bodyId: Id | null = null): void {
    this.toResearch();
    this.hudUi.researchUi.sky = newSkyUi(bodyId);
    this.hudUi.renderResearchPanel(true);
  }

  /** LOJİSTİK-1.1: where a named matter or a proposal leads (materialLink). */
  private onGoto(g: Goto): void {
    if (g.to === 'material') {
      const fromCard = g.fromCard && !this.economyPanel.open;
      const focus = fromCard && document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!this.economyPanel.open) this.hudUi.openModule('economy', true);
      else this.hudUi.closeDrop();
      this.economyPanel.openMaterial(g.m, fromCard ? () => {
        this.hudUi.openModule(null);
        if (focus?.isConnected) focus.focus({ preventScroll: true });
      } : undefined);
      this.hudUi.syncModules();
    } else if (g.to === 'tile') {
      const bodyId = g.bodyId ?? this.economyPanel.body() ?? this.state.homeBodyId;
      this.hudUi.openModule(null);
      this.setViewLayer(g.layer);
      this.selection = { kind: 'sector', bodyId, index: g.sector };
      this.focusSurface(bodyId, g.sector);
    } else if (g.to === 'body') {
      this.hudUi.openModule(null);
      this.selection = { kind: 'body', bodyId: g.bodyId };
      this.flyTo(g.bodyId, this.bodyZoom(g.bodyId));
    } else if (g.to === 'space') this.hudUi.openSpace();
    else if (g.to === 'mine') this.hudUi.openMines(g.bodyId);
    else if (g.to === 'settle') this.hudUi.openSettle(g);
    else if (g.to === 'unit') {
      this.hudUi.openModule(null);
      this.hudUi.focusUnit(g.unitId);
    } else if (g.to === 'sky') this.toSky(g.bodyId);
    else if (g.to === 'tech') {
      if (TECH.has(g.tech)) this.toResearch(g.tech);
    } else if (g.panel === 'research') this.toResearch();
    else {
      const home = g.fromDecision && this.economyPanel.open ? this.economyPanel.spot() : null;
      const returnToDecision = () => {
        this.hudUi.openModule(null);
        home?.back();
        this.hudUi.syncModules();
      };
      if (g.panel === 'work') {
        this.hudUi.openModule('species', true);
        this.lifePanel.tab = 'work';
        if (home) this.lifePanel.setDecisionBack(returnToDecision);
        else this.lifePanel.render();
      } else {
        this.togglePanel('economy', g.panel);
        if (home) this.economyPanel.setDecisionBack(returnToDecision);
      }
    }
  }

  /** HUD.1-01 developer overlay: FPS/tick line and the demo meteor button. */
  setDevOverlay(on: boolean): void {
    this.settings.devOverlay = on;
    this.saveSettings();
    this.applyHudSettings();
  }

  setHudLook(alpha: number, scale: number): void {
    this.settings.hudAlpha = alpha;
    this.settings.hudScale = scale;
    this.saveSettings();
    this.applyHudSettings();
  }

  private applyHudSettings(): void {
    const st = this.settings;
    this.perfEl.classList.toggle('hidden', !st.devOverlay);
    const root = document.documentElement.style;
    root.setProperty('--hud-alpha', String(st.hudAlpha / 1000));
    // F6.1-01a: real HUD scale. CSS zoom on the HUD roots scales layout, boxes and hit areas together
    // (no transform: hit-testing and layout stay in step); the world canvas and its zoom are untouched.
    root.setProperty('--hud-z', String(st.hudScale / 100));
    this.applyHudShort();
    if (st.vignette && !document.getElementById('vignette')) {
      const v = document.createElement('div');
      v.id = 'vignette';
      this.canvas.after(v);
    }
    document.body.classList.toggle('vignette', st.vignette);
    this.canvas.classList.toggle('grade', st.grade && st.quality !== 'low');
  }

  /** Folding follows the effective (zoomed) HUD height, not the raw viewport height. */
  private applyHudShort(): void {
    const z = this.settings.hudScale / 100;
    const c = document.documentElement.classList;
    c.toggle('hud-short', window.innerHeight / z < HUD_SHORT_PX);
    c.toggle('hud-tiny', window.innerHeight / z < HUD_TINY_PX);
    c.toggle('hud-n900', window.innerWidth / z <= 900);
    c.toggle('hud-n700', window.innerWidth / z <= 700);
    c.toggle('hud-n560', window.innerWidth / z <= 560);
  }

  constructor(
    private canvas: HTMLCanvasElement,
    private hud: HTMLElement,
    private details: HTMLElement,
    private perfEl: HTMLElement,
    config: WorldConfig,
  ) {
    this.session = Session.fromConfig(config);
    this.art.quality = this.settings.quality;
    this.player = this.session.state.states[0]!.id;
    this.art.viewer = this.player;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.gestures = new GestureTracker((a) => this.onGesture(a));
    this.bindInput();
    this.hudUi = new Hud(this, this.hud);
    this.discovery = new DiscoveryNotice(this);
    this.buildDev();
    this.applyHudSettings();
    this.layersEl = this.buildLayers();
    this.hudUi.connectPanels();
    if (this.lockBtn) this.layersEl.prepend(this.lockBtn);
    this.resize();
    this.focusHome();
    // F6.3-05 (KI-0063): one coalesced layout sync for every viewport event, including the
    // lifecycle ones of a backgrounded app (visibility, pageshow, visual viewport scroll).
    const later = () => this.syncLayout('resize');
    window.addEventListener('resize', later);
    window.addEventListener('orientationchange', later);
    window.visualViewport?.addEventListener('resize', later);
    window.visualViewport?.addEventListener('scroll', later);
    document.addEventListener('genesis-goto', (e) => this.onGoto((e as CustomEvent<Goto>).detail));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.syncLayout('resume');
    });
    window.addEventListener('pageshow', () => this.syncLayout('resume'));
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => this.onFullscreenChange());
    if (typeof ResizeObserver === 'function') new ResizeObserver(later).observe(canvas);
    window.addEventListener('beforeinstallprompt', (e: Event) => {
      e.preventDefault();
      this.installPrompt = e as unknown as { prompt: () => Promise<unknown> };
    });
  }

  get state(): GameState {
    return this.session.state;
  }

  /**
   * Size the backing store from the canvas's measured CSS box (not from
   * innerWidth/innerHeight, which disagree with 100vh/100dvh on mobile while
   * the URL bar moves: KI-0014). The camera keeps its centre and zoom.
   */
  resize(): void {
    this.resizePending = false;
    const r = this.canvas.getBoundingClientRect();
    const size = canvasSize(r.width, r.height, devicePixelRatio, this.settings.dprCap);
    this.rect = { left: r.left, top: r.top };
    if (this.canvas.width !== size.pxW) this.canvas.width = size.pxW;
    if (this.canvas.height !== size.pxH) this.canvas.height = size.pxH;
    this.size = size;
    this.camera.resize(size.cssW, size.cssH);
  }

  /** F6.3-05 (KI-0063): layout sync counters and the last measured insets (diagnostics, e2e). */
  layoutStats = { syncs: 0, resumes: 0, remeasures: 0, reason: '', insetL: 0, insetT: 0, vvLeft: 0, vvTop: 0, vvW: 0, vvH: 0, canvasW: 0, canvasH: 0 };
  private layoutPending: string | null = null;
  private remeasureTimer: ReturnType<typeof setTimeout> | null = null;
  private insetProbe: HTMLElement | null = null;

  /**
   * F6.3-05 (KI-0063): coalesced layout sync (one per frame whatever fired): HUD short mode,
   * canvas/camera size, and a measurement of the real safe-area insets. After a resume (app
   * back from the background) Android may settle its insets late, so a resume re-measures at
   * most twice more (one timer, replaced, never stacked). The camera centre, zoom and lock,
   * open panels and their scroll are untouched (only the size changes).
   */
  syncLayout(reason: string): void {
    if (reason === 'resume') {
      this.layoutStats.resumes++;
      if (this.remeasureTimer) clearTimeout(this.remeasureTimer);
      let left = 2;
      const again = () => {
        this.remeasureTimer = null;
        this.layoutStats.remeasures++;
        this.syncLayout('settle');
        if (--left > 0) this.remeasureTimer = setTimeout(again, 700);
      };
      this.remeasureTimer = setTimeout(again, 300);
    }
    if (this.layoutPending) return;
    this.layoutPending = reason;
    requestAnimationFrame(() => {
      const why = this.layoutPending ?? reason;
      this.layoutPending = null;
      this.applyHudShort();
      // Re-resolve the safe-area env() values (a style recalculation of the root).
      document.documentElement.classList.toggle('layout-sync');
      this.resize();
      const st = this.layoutStats;
      if (!this.insetProbe) {
        const pr = document.createElement('div');
        pr.setAttribute('aria-hidden', 'true');
        pr.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-left:env(safe-area-inset-left,0px);padding-top:env(safe-area-inset-top,0px)';
        document.body.appendChild(pr);
        this.insetProbe = pr;
      }
      const cs = getComputedStyle(this.insetProbe);
      const vv = window.visualViewport;
      Object.assign(st, {
        syncs: st.syncs + 1,
        reason: why,
        insetL: parseFloat(cs.paddingLeft) || 0,
        insetT: parseFloat(cs.paddingTop) || 0,
        vvLeft: vv?.offsetLeft ?? 0,
        vvTop: vv?.offsetTop ?? 0,
        vvW: vv?.width ?? innerWidth,
        vvH: vv?.height ?? innerHeight,
        canvasW: this.size.cssW,
        canvasH: this.size.cssH,
      });
    });
  }

  private scheduleResize(): void {
    if (this.resizePending) return;
    this.resizePending = true;
    requestAnimationFrame(() => this.resize());
  }

  setDprCap(cap: number): void {
    this.settings.dprCap = cap;
    this.saveSettings();
    this.resize();
  }

  setQuality(q: Quality, auto = false): void {
    this.settings.quality = q;
    this.art.quality = q;
    this.canvas.classList.toggle('grade', this.settings.grade && q !== 'low');
    if (!auto) this.settings.autoQuality = false;
    this.saveSettings();
  }

  setAutoQuality(): void {
    this.settings.autoQuality = true;
    this.autoDowngraded = false;
    this.setQuality('high', true);
  }

  /**
   * Automatic quality: average frame time over AUTO_QUALITY_FRAMES frames;
   * above AUTO_QUALITY_SLOW_MS switch
   * to low once and tell the player. Presentation only.
   */
  private autoQualityCheck(dt: number): void {
    if (!this.settings.autoQuality || this.settings.quality === 'low' || this.autoDowngraded) return;
    // Texture generation has its own per-frame budget, so frames are judged
    // even while it runs (impacts keep re-queueing textures under meteor load);
    // only the first frames after start-up (synchronous first sight) are skipped.
    if (++this.framesSeen < 60 || document.visibilityState !== 'visible' || dt > 1000) {
      this.slowAcc = { sum: 0, n: 0 };
      return;
    }
    this.slowAcc.sum += dt;
    this.slowAcc.n++;
    if (this.slowAcc.n < AUTO_QUALITY_FRAMES) return;
    const mean = this.slowAcc.sum / this.slowAcc.n;
    this.slowAcc = { sum: 0, n: 0 };
    if (mean > AUTO_QUALITY_SLOW_MS) {
      this.autoDowngraded = true;
      this.setQuality('low', true);
      this.note(`Otomatik kalite: ortalama kare ${mean.toFixed(0)} ms, düşük kaliteye geçildi`);
      this.toast(`Akıcılık için grafik kalitesi düşürüldü (ortalama kare ${mean.toFixed(0)} ms). Ayarlar ⚙'dan değiştirilebilir.`);
    }
  }

  setSectorGrid(on: boolean): void {
    this.settings.sectorGrid = on;
    this.saveSettings();
  }

  /** Presentation settings panel (quality, resolution cap, debug overlay, perf panel). */
  openSettings(): void {
    // F6.1-01b: re-rendering after a choice keeps the dialog's scroll position (same dialog, same place).
    const keep = this.details.dataset.kind === 'settings' && !this.details.classList.contains('hidden') ? this.details.scrollTop : 0;
    this.details.replaceChildren();
    const close = document.createElement('button');
    close.textContent = '✕';
    close.className = 'close';
    close.setAttribute('aria-label', 'Kapat');
    close.addEventListener('click', () => this.closeDetails());
    this.details.appendChild(close);
    const h = document.createElement('h3');
    h.textContent = 'Görünüm ayarları';
    this.details.appendChild(h);
    const row = (label: string, options: [string, string, boolean, () => void][]) => {
      const p = document.createElement('p');
      p.textContent = label;
      this.details.appendChild(p);
      const g = document.createElement('div');
      g.className = 'hud-group';
      for (const [text, aria, active, fn] of options) {
        const b = document.createElement('button');
        b.textContent = text;
        b.setAttribute('aria-label', aria);
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('active', active);
        b.addEventListener('click', () => {
          fn();
          this.openSettings();
        });
        g.appendChild(b);
      }
      this.details.appendChild(g);
    };
    const st = this.settings;
    row('Grafik kalitesi (doku çözünürlüğü, bulutlar)', [
      ['Otomatik', 'Grafik kalitesi otomatik', st.autoQuality, () => this.setAutoQuality()],
      ['Yüksek', 'Grafik kalitesi yüksek', !st.autoQuality && st.quality === 'high', () => this.setQuality('high')],
      ['Düşük', 'Grafik kalitesi düşük', !st.autoQuality && st.quality === 'low', () => this.setQuality('low')],
    ]);
    row(`Çözünürlük sınırı (cihaz DPR ${devicePixelRatio.toFixed(2)})`, [1, 1.5, 2, 3].map((c) => [`${c}×`, `Çözünürlük sınırı ${c}`, st.dprCap === c, () => this.setDprCap(c)] as [string, string, boolean, () => void]));
    row('Sektör ızgarası (hata ayıklama)', [
      ['Açık', 'Sektör ızgarası açık', st.sectorGrid, () => this.setSectorGrid(true)],
      ['Kapalı', 'Sektör ızgarası kapalı', !st.sectorGrid, () => this.setSectorGrid(false)],
    ]);
    row('Geliştirici katmanı (FPS/tick, demo meteoru)', [
      ['Açık', 'Geliştirici katmanı açık', st.devOverlay, () => this.setDevOverlay(true)],
      ['Kapalı', 'Geliştirici katmanı kapalı', !st.devOverlay, () => this.setDevOverlay(false)],
    ]);
    row('Arayüz saydamlığı', HUD_ALPHAS.map((a) => [`%${a / 10}`, `Arayüz saydamlığı ${a / 10}`, st.hudAlpha === a, () => this.setHudLook(a, st.hudScale)] as [string, string, boolean, () => void]));
    row('Yakın odak konumu (yüzey odağı)', [
      ['Orta', 'Yakın odak orta', st.focusY === 50, () => ((st.focusY = 50), this.saveSettings())],
      ['Alt', 'Yakın odak alt (üstte gökyüzü ve binalar)', st.focusY === 68, () => ((st.focusY = 68), this.saveSettings())],
    ]);
    row('Kenar gölgesi (vinyet)', [
      ['Açık', 'Vinyet açık', st.vignette, () => ((st.vignette = true), this.applyHudSettings(), this.saveSettings())],
      ['Kapalı', 'Vinyet kapalı', !st.vignette, () => ((st.vignette = false), this.applyHudSettings(), this.saveSettings())],
    ]);
    row('Renk derecelendirme (yalnız dünya)', [
      ['Açık', 'Renk derecelendirme açık', st.grade, () => ((st.grade = true), this.applyHudSettings(), this.saveSettings())],
      ['Kapalı', 'Renk derecelendirme kapalı', !st.grade, () => ((st.grade = false), this.applyHudSettings(), this.saveSettings())],
    ]);
    row('Arayüz ölçeği', [
      ...HUD_SCALES.map((k) => [`%${k}`, `Arayüz ölçeği ${k}`, st.hudScale === k, () => (this.setHudLook(st.hudAlpha, k))] as [string, string, boolean, () => void]),
      ['Sıfırla', 'Arayüz ölçeğini sıfırla (%100)', false, () => this.setHudLook(st.hudAlpha, 100)],
    ]);
    const a = this.art.stats;
    const info = document.createElement('p');
    info.className = 'hint';
    info.textContent = `Dokular: ${a.textures} (${(a.pixels / 1e6).toFixed(2)} Mpx), kuyrukta ${a.queued}, üretim toplamı ${a.genMs.toFixed(0)} ms. Ayarlar yalnızca görünümü etkiler; simülasyon ve kayıtlar değişmez.`;
    this.details.appendChild(info);
    this.details.dataset.kind = 'settings';
    this.details.classList.remove('hidden');
    this.details.scrollTop = keep;
  }

  /** Name of an own spacecraft for a message. */
  private craftLabel(id: Id): string {
    return craftName(this.state.units.find((u) => u.id === id) ?? { id });
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      /* storage unavailable: settings stay for this session */
    }
  }

  start(): void {
    requestAnimationFrame((t) => this.frame(t));
  }

  /** One animation frame: advance whole ticks per the clock, then render. Exposed for tests. */
  frame(now: number): void {
    const dt = this.last < 0 ? 0 : now - this.last;
    this.last = now;
    this.gestures.update(now);
    const n = this.clock.advance(dt);
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      const events = this.session.tick();
      this.perf.tick.add(performance.now() - t0);
      this.handleEvents(events, now);
    }
    if (dt > 0) {
      this.perf.frame.add(dt);
      this.perf.ticksPerFrame.add(n);
      this.autoQualityCheck(dt);
    }
    // Safety net for browsers that do not fire resize while the URL bar moves.
    if (this.canvas.clientWidth !== Math.round(this.size.cssW) || this.canvas.clientHeight !== Math.round(this.size.cssH)) this.resize();
    if (this.flight) this.applyFlight(now);
    else this.applyFollow();
    // ARAÇ-TASARIM-2: the design screen covers the whole world; nothing of it is drawn meanwhile (time goes on).
    if (!document.body.dataset.designing) {
      const r0 = performance.now();
      this.ctx.setTransform(this.size.sx, 0, 0, this.size.sy, 0, 0);
      this.lastRenderStats = render(this.ctx, this.state, this.camera, {
        alpha: this.clock.alpha,
        now,
        selectedUnit: this.selectedUnit,
        selectedSector: this.selection?.kind === 'sector' ? this.selection : null,
        selectedPlace: this.selectedSector(),
        selectedBody: this.lock?.bodyId ?? this.flight?.targetId ?? null,
        flashes: this.flashes,
        art: this.art,
        pxScale: this.size.sx,
        sectorGrid: this.settings.sectorGrid,
        activity: this.settings.activity,
        symbols: this.settings.symbols,
        viewLayer: this.viewLayer,
        cutaway: this.cutaway,
        viewer: this.player,
        biota: this.biota,
        vehicles: this.vehicleSprites,
        weatherDetail: this.settings.quality === 'low' ? 'low' : 'high',
        overlay: this.hudUi.overlay,
        ghost: this.hudUi.tile.ghost() ?? this.economyPanel.ghost(),
        hudRects: this.hudRects,
      });
      this.perf.render.add(performance.now() - r0);
    }
    this.discovery.update(now);
    // Texture generation runs after drawing, within its own per-frame budget.
    this.art.pump();
    if (now - this.hudTimer > 250) {
      this.hudTimer = now;
      this.updateHud();
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Followed body id (or the flight target), kept for tests/e2e; setting it locks at the current view. */
  get followId(): Id | null {
    return this.lock?.bodyId ?? null;
  }
  set followId(id: Id | null) {
    if (id === null) this.unlock();
    else this.lockOn(id);
  }

  private visOf(bodyId: Id) {
    return this.layoutNow().get(bodyId);
  }

  private focusHome(): void {
    const vis = this.visOf(this.state.homeBodyId)!;
    this.camera.focus(vis, (Math.min(this.camera.width, this.camera.height) * 0.3) / vis.r);
    this.lockOn(this.state.homeBodyId);
  }

  /** Follow a body from the current view: same centre, zoom and visible surface angle (no jump). */
  lockOn(bodyId: Id): void {
    const vis = this.visOf(bodyId);
    if (!vis) return;
    this.flight = null;
    this.lock = makeLock(this.camera, bodyId, vis);
    this.lastLockId = bodyId;
    this.updateLockButton();
  }

  /** Stop following; the view stays exactly where it is (rotation included). */
  unlock(): void {
    this.lock = null;
    this.drag = null;
    this.updateLockButton();
  }

  private applyFollow(): void {
    if (!this.lock) return;
    const vis = this.visOf(this.lock.bodyId);
    if (!vis) {
      this.unlock();
      return;
    }
    applyLock(this.camera, this.lock, vis);
  }

  /** Re-anchor the lock after a zoom/pan that keeps following (angle preserved). */
  private relock(): void {
    if (!this.lock) return;
    const vis = this.visOf(this.lock.bodyId);
    if (vis) this.lock = makeLock(this.camera, this.lock.bodyId, vis);
  }

  /**
   * Fly the camera to a body (followed afterwards) or to the system centre.
   * The system view unlocks explicitly and turns the view upright again.
   * Honours prefers-reduced-motion with an instant cut.
   */
  flyTo(targetId: Id | null, zoom: number): void {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    const c = this.camera;
    const toZoom = Math.min(c.maxZoom, Math.max(c.minZoom, zoom));
    this.lock = null;
    this.drag = null;
    this.flight = { f: new CameraFlight({ cx: c.cx, cy: c.cy, zoom: c.zoom }, toZoom, performance.now(), reduce ? 0 : Game.FLIGHT_MS), targetId, fromRot: c.rot };
    this.applyFlight(performance.now());
    this.updateLockButton();
  }

  /** Zoom that shows a body at 30 % of the shorter screen side. */
  bodyZoom(bodyId: Id): number {
    const vis = this.visOf(bodyId)!;
    return (Math.min(this.camera.width, this.camera.height) * 0.3) / vis.r;
  }

  private applyFlight(now: number): void {
    const fl = this.flight!;
    const target = fl.targetId === null ? { x: 0, y: 0 } : this.visOf(fl.targetId);
    if (!target) {
      this.flight = null;
      return;
    }
    const { view, done } = fl.f.at(now, target);
    this.camera.cx = view.cx;
    this.camera.cy = view.cy;
    this.camera.zoom = view.zoom;
    // Only the system view straightens the rotation; a body flight keeps the current angle.
    if (fl.targetId === null) this.camera.rot = fl.fromRot * (1 - fl.f.progress(now));
    if (done) {
      this.flight = null;
      if (fl.targetId === null) this.camera.rot = 0;
      else this.lockOn(fl.targetId);
    }
  }

  /** User input takes over: stop the flight where it is; a body flight keeps following from there. */
  private cancelFlight(): void {
    if (!this.flight) return;
    const id = this.flight.targetId;
    this.flight = null;
    if (id !== null) this.lockOn(id);
  }

  /** Screen centre and radius of the followed body. */
  private lockScreen(): { x: number; y: number; r: number } | null {
    if (!this.lock) return null;
    const vis = this.visOf(this.lock.bodyId);
    if (!vis) return null;
    const p = this.camera.worldToScreen(vis);
    return { x: p.x, y: p.y, r: vis.r * this.camera.zoom };
  }

  private onDragStart(start: { x: number; y: number }): void {
    this.cancelFlight();
    const bs = this.lockScreen();
    if (!bs) {
      this.drag = { zone: 'far', lastAngle: null };
      return;
    }
    const zone = dragZone(start, bs, bs.r);
    const inStable = Math.hypot(start.x - bs.x, start.y - bs.y) < stableAngleRadius(bs.r);
    this.drag = { zone, lastAngle: zone === 'near' && !inStable ? Math.atan2(start.y - bs.y, start.x - bs.x) : null };
    // Far zone: free panning from here; the view stays where it is (no jump, no auto-zoom).
    if (zone === 'far') this.unlock();
  }

  private onPan(dx: number, dy: number, at: { x: number; y: number }): void {
    const drag = this.drag;
    if (drag?.zone === 'near' && this.lock) {
      const bs = this.lockScreen();
      if (!bs) return;
      if (Math.hypot(at.x - bs.x, at.y - bs.y) < stableAngleRadius(bs.r)) {
        drag.lastAngle = null;
        return;
      }
      const ang = Math.atan2(at.y - bs.y, at.x - bs.x);
      if (drag.lastAngle !== null) {
        rotateLock(this.lock, angleDelta(drag.lastAngle, ang));
        this.applyFollow();
      }
      drag.lastAngle = ang;
      return;
    }
    if (this.lock) this.unlock();
    this.camera.pan(dx, dy);
  }

  private handleEvents(events: TickEvent[], now: number): void {
    for (const e of events) {
      if (e.type === 'orderDone' && e.stateId === this.player) this.economyPanel.firstOrderDone(e.bodyId, e.orderId);
      if (e.type === 'impact') {
        const rec = this.state.impacts.find((r) => r.id === e.meteorId);
        if (rec && rec.kind !== 'star') this.flashes.push({ x: 0, y: 0, bodyId: rec.bodyId, angle: rec.angle, until: now + 1500, kind: rec.kind });
        const name = bodyLabel(this.state, this.player, e.bodyId);
        // F5.0-07: impacts on undetected bodies are not reported (no leak of their existence or name).
        if (name !== 'bilinmeyen gövde') this.note(`Çarpma (${e.kind}): ${name}, sektör ${e.sector}${rec ? `, nüfus kaybı ${rec.populationLost}` : ''}`);
      } else if (e.type === 'bodyDetected' && e.stateId === this.player) {
        const b = this.state.bodies.find((x) => x.id === e.bodyId);
        const got = e.gain ? SCIENCE_POOLS.filter((p) => e.gain![p] > 0).map((p) => `+${e.gain![p]} ${POOL_LABEL[p].toLocaleLowerCase('tr')}`).join(', ') : '';
        if (b) this.toast(`${e.level === 4 ? `Gözlemevi: ${b.name} uzaktan incelendi` : e.level === 3 ? `Gözlemevi: ${b.name} yörüngesi ölçüldü` : `Gözlemevi: yeni gökcismi — ${b.name} (${BODY_KIND_LABEL[b.kind]})`}${got ? ` · ${got}` : ''}`);
      } else if (e.type === 'commandRejected' && e.issuer === this.player) {
        this.toast(`Komut reddedildi: ${e.reason}`);
      } else if (e.type === 'finalDone' && e.stateId === this.player) {
        this.toast(`Nihai emir tamam: ${e.count}${e.material ? ` t ${MATERIAL_LABEL[e.material].toLocaleLowerCase('tr')}` : ' araç'}`);
      } else if (e.type === 'flightResult' && e.stateId === this.player) {
        const aim = this.state.bodies.find((b) => b.id === e.body);
        const to = e.body === undefined ? '' : (aim?.name ?? '');
        if (e.op === 'land' && e.outcome === 'done') this.toast(`${this.craftLabel(e.unitId)}: ${aim && isSmall(aim) ? `${to} zeminine tutundu` : `${to} yüzeyine indi`}`);
        else if (e.op === 'transfer' && e.outcome === 'done') this.toast(`${this.craftLabel(e.unitId)}: ${to} yörüngesine girdi`);
        else this.toast(`${this.craftLabel(e.unitId)}: ${{ done: 'manevra tamamlandı', missed: 'manevra hedefe ulaşmadı', cancelled: 'manevra iptal edildi', power: 'enerji bitti, manevra yarım kaldı', lost: 'araç yüzeye çarptı' }[e.outcome]}`);
      } else if (e.type === 'craftFrame' && e.stateId === this.player) {
        const b = this.state.bodies.find((x) => x.id === e.body);
        this.note(`${this.craftLabel(e.unitId)}: ${b?.kind === 'star' ? 'gezegenler arası uzayda' : `${b?.name ?? '?'} çekim alanında`}`);
      } else if (e.type === 'craftAlarm' && e.stateId === this.player) {
        const text = `${this.craftLabel(e.unitId)}: ${{ powerLow: 'enerji azaldı, güç tasarrufuna geçti (algılayıcı kapalı)', powerOut: 'enerjisi bitti, komuta kapandı', storesLow: 'kumanya azalıyor', storesOut: 'kumanya bitti, sağlık düşüyor', lifeLost: 'araçta hayatta kalan yok' }[e.alarm]}`;
        if (e.alarm === 'powerLow') this.note(text);
        else this.toast(text);
      } else if (e.type === 'craftWork' && e.stateId === this.player) {
        const ore = e.res ? MATERIAL_LABEL[e.res].toLocaleLowerCase('tr') : '';
        this.note(`${this.craftLabel(e.unitId)}: ${{ surveyed: `${this.state.bodies.find((b) => b.id === e.body)?.name ?? ''} yörüngeden tarandı`, scanned: `${this.state.bodies.find((b) => b.id === e.body)?.name ?? ''} zemini okundu`, full: `yük hazır (${ore})`, exhausted: `${ore} yatağı bu karoda bitti` }[e.what]}`);
      } else if (e.type === 'mineRun' && e.stateId === this.player) {
        const from = this.state.bodies.find((b) => b.id === e.body)?.name ?? '';
        this.toast({ delivered: `${from}: ${e.t} t cevher depoya boşaltıldı`, done: `${from} maden görevi bitti · toplam ${e.t} t teslim`, lost: `${from} maden görevi kesildi: araç kayıp · toplam ${e.t} t teslim edilmişti` }[e.what]);
      } else if (e.type === 'settle' && e.stateId === this.player) {
        const at = `${this.state.bodies.find((b) => b.id === e.body)?.name ?? ''}${e.sector === undefined ? '' : ` s${e.sector}`}`;
        const text = { founded: `${at}: ${e.kind === 'post' ? 'maden karakolu kuruldu' : `yerleşim kuruldu${e.people ? ` · ${e.people} kişi` : ''}`}`, stowed: `${at}: yük indirildi`, dark: `${at}: batarya boş, yaşam desteği durdu`, wearing: `${at}: kit bakım istiyor, malzeme yok`, worn: `${at}: kit bakımsızlıktan durdu`, empty: `${at}: yerleşimde yaşayan kalmadı`, lost: `${at}: kit kullanılamaz oldu` }[e.what];
        if (e.what === 'stowed' || e.what === 'wearing') this.note(text);
        else this.toast(text);
      } else if (e.type === 'voyage' && e.stateId === this.player) {
        const text = `${JOB_LABEL[e.job]} seferi (${this.state.bodies.find((b) => b.id === e.body)?.name ?? ''}): ${{ started: 'araç kalktı', done: 'tamamlandı', lost: isProbe(e.job) ? 'araç kayıp' : 'araç kayıp, yük ve yolcular gitti' }[e.what]}`;
        // KOLONİ-1.1: an end is worth a card of its own: from it back to the target, where the next job is picked.
        if (e.what === 'started') this.toast(text);
        else {
          this.log.push(text);
          if (e.body) this.discovery.tell({ head: e.what === 'done' ? 'GÖREV BİTTİ' : 'GÖREV KAYBI', title: `${JOB_LABEL[e.job]} · ${this.state.bodies.find((b) => b.id === e.body)?.name ?? ''}`, text: e.what === 'done' ? 'Hedefe dönüp sıradaki işi seçebilirsiniz.' : 'Araç yitirildi; ne olduğu araç kartında ve günlükte.', act: 'Hedefe git ›', go: () => this.onGoto({ to: 'body', bodyId: e.body }) });
        }
      } else if (e.type === 'unitStalled') {
        this.note(`Birim ${e.unitId} durdu: ${blockedText(e.reason)}`);
      } else if (e.type === 'exploreDone') {
        const u = this.state.units.find((x) => x.id === e.unitId);
        if (u?.owner === this.player) this.note(`Keşif bitti (birim ${e.unitId}): ${blockedText(e.reason)}`);
      } else if (e.type === 'surveyDone' && e.stateId === this.player && !e.fresh.length) {
        // A repeated find stays small: the first ones get their own card (app/discovery).
        const k = this.state.bodies.find((b) => b.id === e.bodyId);
        if (k) this.note(`${e.layer === 'underground' ? 'Derin tarama' : 'Analiz'} bitti: ${k.name} s${e.sector} — ${depositText(depositKnowledge(this.state, this.player, k, k.sectors[e.sector]!, e.layer))}`);
      } else if (e.type === 'claim' && e.stateId === this.player) {
        const k = this.state.bodies.find((b) => b.id === e.bodyId);
        if (e.won) this.toast(`Karakol kuruldu: ${k?.name ?? e.bodyId} s${e.sector} artık sizin`);
        else this.toast(`Karakol durdu: s${e.sector} başka bir devletin oldu; kullanılmayan malzeme döndü`);
      } else if (e.type === 'shortage' && e.stateId === this.player) {
        this.toast(`Kıtlık: ${[e.food ? 'besin' : '', e.liquid ? 'yaşam sıvısı' : ''].filter(Boolean).join(' ve ')} yetmiyor — sağlık düşüyor`);
      } else if (e.type === 'lifeCrisis' && e.stateId === this.player) {
        // Non-graphic by design (F3.0-03): an abstract report, no imagery.
        this.toast(e.kind === 'prevented' ? 'Kıtlık krizi önlendi: düzen korundu, refah düştü. Besin üretimini artırın.' : `Kıtlık krizi: topluluk düzeni bozuldu, nüfus ${e.lost.toLocaleString('tr-TR')} azaldı. Avlanma baskısını ve besini düzeltin.`);
      } else if (e.type === 'ecologyWarning' && e.stateId === this.player) {
        this.toast(`Ekoloji uyarısı: ${e.sectors} sektörde aşırı hasat — toprak bozuluyor. Hasadı sürdürülebilir/restorasyon yapın.`);
      } else if (e.type === 'powerWarning' && e.stateId === this.player) {
        const body = this.state.bodies.find((b) => b.id === e.bodyId);
        if (e.on) this.toast(`Enerji uyarısı (${body?.name ?? e.bodyId}): ${e.deficitKw > 0 ? `${e.deficitKw.toLocaleString('tr-TR')} kW açık` : ''}${e.unconnected ? `${e.deficitKw > 0 ? ', ' : ''}${e.unconnected} sektör şebekesiz` : ''} — sektörler ${e.sectors.join(', ')}`);
        else this.note(`Enerji normale döndü: ${body?.name ?? e.bodyId} (talebin ≥%98'i karşılanıyor)`);
      } else if (e.type === 'colonyLost' && e.stateId === this.player) {
        const body = this.state.bodies.find((b) => b.id === e.bodyId);
        this.note(`Koloni kayboldu: ${body?.name ?? e.bodyId} (yerel stok kaybı: besin ${e.food}, sıvı ${e.liquid}, malzeme ${Object.values(e.materials).reduce((a, v) => a + (v ?? 0), 0)} t)`);
      }
    }
    this.flashes = this.flashes.filter((f) => f.until > now);
  }

  private note(text: string): void {
    this.log.push(text);
    if (this.log.length > 50) this.log.shift();
  }

  toast(text: string): void {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.add('hidden'), 3500);
  }

  /** F6.3-05: map targeting for unit orders (client-only, not saved; the order itself is a command). */
  targeting: { unitIds: Id[]; task: 'move' | 'explore' } | null = null;
  startTargeting(unitIds: Id[], task: 'move' | 'explore'): void {
    const same = this.targeting && this.targeting.task === task && unitIds.length && unitIds.every((id) => this.targeting!.unitIds.includes(id));
    this.targeting = unitIds.length && !same ? { unitIds: [...unitIds], task } : null;
    // The drawer steps aside while a tile is being picked (free map, no overlap with the bar) and comes back after.
    if (this.targeting && this.hudUi.unitsUi.open) {
      this.reopenDrawer = true;
      this.hudUi.toggleUnitsDrawer(false);
    } else if (!this.targeting) this.restoreDrawer();
    this.hudUi.renderTargetBar();
  }
  private reopenDrawer = false;
  private restoreDrawer(): void {
    if (!this.reopenDrawer) return;
    this.reopenDrawer = false;
    this.hudUi.toggleUnitsDrawer(true);
  }

  /**
   * F6.3-05: a tap on a tile while targeting: one command per unit, each validated by the
   * simulation first (the same check the server/session applies); rejected members are named.
   */
  private targetAt(bodyId: Id, sector: number): void {
    const t = this.targeting!;
    const body = this.state.bodies.find((b) => b.id === bodyId);
    if (!body) return;
    const n = body.sectors.length;
    const okIds: string[] = [];
    const bad: string[] = [];
    for (const id of t.unitIds) {
      const u = this.state.units.find((x) => x.id === id);
      if (!u) continue;
      if (u.bodyId !== bodyId) {
        bad.push(`#${id}: başka gövdede`);
        continue;
      }
      const cmd: Command =
        t.task === 'explore'
          ? { type: 'assign', bodyId, sector, task: 'explore', unitId: id }
          : u.kind === 'vehicle'
            ? { type: 'vehicle', op: 'order', unitIds: [id], task: 'move', sector }
            : { type: 'moveUnit', unitId: id, targetAngle: (sector + 0.5) / n };
      const env = { issuer: this.player, cmd };
      const v = validateCommand(this.session.state, env);
      if (!v.ok) {
        bad.push(`#${id}: ${v.reason}`);
        continue;
      }
      const eta = t.task === 'explore' ? assignCandidates(this.state, this.player, bodyId, sector, 'explore').candidates.find((c) => c.unitId === id) : undefined;
      this.session.submit(env);
      okIds.push(`#${id}${eta ? ` (~${eta.travelH} sa)` : ''}`);
    }
    this.targeting = null;
    this.restoreDrawer();
    this.hudUi.renderTargetBar();
    this.toast(`${t.task === 'move' ? 'Hareket' : 'Keşif'} s${sector}: ${okIds.length ? `${okIds.join(', ')} yola çıktı` : 'emir verilemedi'}${bad.length ? ` · reddedilen: ${bad.join('; ')}` : ''}`);
  }

  submit(env: Envelope): void {
    const v = this.session.submit(env);
    if (!v.ok) this.toast(`Komut reddedildi: ${v.reason}`);
  }

  setSpeed(s: number): void {
    if (this.clock.setSpeed(s)) this.updateHud();
  }

  // ---------------------------------------------------------------- input
  private bindInput(): void {
    const c = this.canvas;
    const pt = (e: PointerEvent | WheelEvent | MouseEvent) => ({ x: e.clientX - this.rect.left, y: e.clientY - this.rect.top });
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.gestures.down(e.pointerId, pt(e), performance.now());
    });
    c.addEventListener('pointermove', (e) => this.gestures.move(e.pointerId, pt(e), performance.now()));
    c.addEventListener('pointerup', (e) => this.gestures.up(e.pointerId, performance.now()));
    c.addEventListener('pointercancel', (e) => this.gestures.cancel(e.pointerId));
    // KOMPLEKS-2.1: a tap on the map is handled above and may open a card under the finger. On a busy device the
    // browser's own click comes after that card is drawn and would press whatever button now lies there.
    c.addEventListener(
      'touchend',
      (e) => {
        if (e.cancelable) e.preventDefault();
        // The click also took the focus off an open field.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      },
      { passive: false },
    );
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.cancelFlight();
        this.camera.zoomAt(Math.exp(-e.deltaY * 0.0015), pt(e));
        this.relock();
      },
      { passive: false },
    );
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.openDetails(pt(e));
    });
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      // A focused HUD button handles Space/Enter itself (no double action).
      if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return;
      if (e.key === ' ') this.setSpeed(this.clock.speed === 0 ? 1 : 0);
      else if (e.key >= '1' && e.key <= '4') this.setSpeed([1, 2, 5, 10][Number(e.key) - 1]!);
      else if (e.key === 'm' || e.key === 'M') this.demoMeteor();
      else if (e.key === 's' || e.key === 'S') this.save();
      else if (e.key === 'l' || e.key === 'L') this.load();
      else if (e.key === 'Escape') this.back();
    });
  }

  onGesture(a: GestureAction): void {
    switch (a.type) {
      case 'dragStart':
        this.onDragStart(a.start);
        return;
      case 'pan':
        this.cancelFlight();
        this.onPan(a.dx, a.dy, a.at);
        return;
      case 'pinch':
        // A second finger cancels the one-finger gesture. F6.1-01c: the finger midpoint pans and the
        // spread zooms around it at the same time, also while following: the lock keeps the new
        // offset in the body's frame (relock), so it moves and turns with the body from then on.
        this.drag = null;
        this.cancelFlight();
        this.camera.pan(a.dx, a.dy);
        this.camera.zoomAt(a.factor, a.center);
        this.relock();
        return;
      case 'longPress':
        this.openDetails(a.at);
        return;
      case 'tap': {
        const p = this.pickAt(a.at);
        // F6.3-CLOSE-05: while targeting, a tap on a unit (or its disc) targets the tile it stands on.
        if (p?.kind === 'unit' && this.targeting) {
          const u = this.state.units.find((x) => x.id === p.unitId);
          const ub = u && this.state.bodies.find((b) => b.id === u.bodyId);
          if (u && ub && ub.sectors.length) {
            this.targetAt(ub.id, Math.floor((((u.angle % 1) + 1) % 1) * ub.sectors.length));
            return;
          }
        }
        if (p?.kind === 'unit') {
          this.selectedUnit = p.unitId;
          // The picked unit itself (a second pick could walk a disc's group to the next member).
          this.showDetails(p);
        } else if (p) {
          // F6.3-05: targeting mode: the tapped tile is the order's target (no selection change).
          if (this.targeting && (p.kind === 'sector' || p.kind === 'building' || p.kind === 'trace')) {
            this.targetAt(p.bodyId, p.kind === 'sector' ? p.index : p.sector);
            return;
          }
          // F5.1-02 / KOMPLEKS-1: while a complex is being placed, a tap on an own tile (also on a building there) moves it.
          const at = this.hudUi.tile.placing || this.economyPanel.ghost() ? this.tileAt(a.at) : null;
          if (at && (this.hudUi.tile.placeAt(at.bodyId, at.index, at.frac ?? 0) || this.economyPanel.placeAt(at.bodyId, at.index, at.frac ?? 0))) return;
          // A tap elsewhere ends the placing (nothing was ordered yet).
          this.hudUi.tile.cancelPlacing();
          // The pane of a unit opened before must not cover the card of this tile (the unit stays selected).
          // Only a unit's: a right click also ends as a tap, and has just opened the pane of the tile itself.
          if (this.details.dataset.kind === 'details' && this.details.dataset.subject === 'unit') this.details.classList.add('hidden');
          this.selection = p;
        } else {
          this.closeDetails();
        }
        return;
      }
      case 'doubleTap': {
        const p = this.pickAt(a.at);
        if (p && p.kind !== 'unit') {
          // Follow in place (no jump). A body too small to see is flown to instead.
          const vis = this.visOf(p.bodyId);
          if (vis && vis.r * this.camera.zoom < 6) this.flyTo(p.bodyId, this.bodyZoom(p.bodyId));
          else this.lockOn(p.bodyId);
        } else {
          this.cancelFlight();
          this.unlock();
        }
        return;
      }
    }
  }

  /** Current visual rotation (turns) of a body; used by tests and screenshots. */
  renderRotation(bodyId: Id): number {
    return this.layoutNow().get(bodyId)?.rotation ?? 0;
  }

  /** F6.3-CLOSE-05: pictogram discs of the last drawn frame (read-only; e2e and screenshots). */
  get symbolMarks(): readonly SymbolMark[] {
    return drawnSymbols();
  }

  /** The surface tile under a point, whatever stands on it (placing a complex). */
  tileAt(at: { x: number; y: number }): { bodyId: Id; index: number; frac?: number } | null {
    const p = pickGround(this.state, this.camera, this.layoutNow(), at, this.player);
    return p?.kind === 'sector' ? p : null;
  }

  pickAt(at: { x: number; y: number }): PickResult {
    // F6.3-CLOSE-05: a pictogram disc as drawn in the last frame; a second tap walks the group's ids.
    const m = this.settings.symbols ? hitSymbol(drawnSymbols(), at.x, at.y) : null;
    if (m) {
      const id = symbolUnit(m, this.selectedUnit);
      if (id !== null) return { kind: 'unit', unitId: id };
      if (m.sector !== null) return { kind: 'sector', bodyId: m.bodyId, index: m.sector };
    }
    // YERSEC-04: a "?" of the last drawn frame.
    const tr = hitTrace(at);
    if (tr) return { kind: 'trace', bodyId: tr.bodyId, sector: tr.list[0]!.sector, keys: tr.list.map((t) => t.key) };
    // KOMPLEKS-2.1: a deposit's small symbol has a finger-sized target; what stands on the ground goes first around it.
    const ore = (reach: number): PickResult => {
      const v = this.hudUi.overlay ? hitMark(at.x, at.y, reach) : null;
      return v ? { kind: 'sector', bodyId: this.hudUi.overlay!.bodyId, index: v.sector } : null;
    };
    const on = ore(MARK_HIT.on);
    if (on) return on;
    const p = pick(this.state, this.camera, this.layoutNow(), at, this.player);
    return p?.kind === 'unit' || p?.kind === 'building' ? p : (ore(MARK_HIT.near) ?? p);
  }

  // ---------------------------------------------------------------- details panel
  openDetails(at: { x: number; y: number }): void {
    this.showDetails(this.pickAt(at));
  }

  /** YERSEC-04: the remembered things behind a mark that are still only remembered. */
  traces(keys: readonly string[]): Trace[] {
    return tracesOf(this.state, this.player, frameSightFn(this.state, this.player), knowsFn(this.state, this.player)).filter((t) => keys.includes(t.key));
  }
  /** Details of a picked unit/sector/body (also from the selection card). */
  showDetails(p: PickResult): void {
    this.selection = p;
    if (!p) return this.closeDetails();
    this.details.dataset.subject = p.kind;
    this.details.replaceChildren();
    const h = (tag: string, text: string, cls?: string) => {
      const el = document.createElement(tag);
      el.textContent = text;
      if (cls) el.className = cls;
      this.details.appendChild(el);
      return el;
    };
    const btn = (label: string, fn: () => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', () => {
        fn();
        this.closeDetails();
      });
      this.details.appendChild(b);
      return b;
    };
    const close = document.createElement('button');
    close.textContent = '✕';
    close.className = 'close';
    close.setAttribute('aria-label', 'Kapat');
    close.addEventListener('click', () => this.closeDetails());
    this.details.appendChild(close);
    const s = this.state;
    if (p.kind === 'unit') {
      const u = s.units.find((x) => x.id === p.unitId)!;
      const owner = s.states.find((x) => x.id === u.owner)!;
      this.selectedUnit = u.id;
      h('h3', `Birim #${u.id} (${({ ground: 'işçi', aircraft: 'hava', satellite: 'uydu', scout: 'kâşif', vehicle: 'araç' } as const)[u.kind]})`);
      h('p', `Sahip: ${owner.name} · Katman: ${LAYER_LABEL[u.layer]} · İrtifa: ${u.altitudeKm} km`);
      h('p', `Durum: ${unitStateText(u)}${u.stallReason ? ` — ${blockedText(u.stallReason)}` : ''}`);
      if (u.owner === this.player && u.kind !== 'satellite') h('p', 'Seçildi. Hedef sektörü uzun basarak seçin ve "Seçili birimi buraya gönder" düğmesine dokunun.', 'hint');
      if (u.owner === this.player && (u.kind === 'scout' || u.kind === 'ground') && owner.known) {
        if (u.explore) h('p', 'Keşif sürüyor: en yakın bilinmeyen erişilebilir alana gidiyor.').dataset.role = 'exploring';
        else btn('En yakın bilinmeyen alanı keşfet', () => this.submit({ issuer: this.player, cmd: { type: 'explore', unitId: u.id } })).dataset.role = 'explore';
      }
    } else if (p.kind === 'trace') {
      for (const t of this.traces(p.keys)) {
        h('h3', `${traceTitle(t)} · son bilinen`).dataset.role = 'trace-title';
        for (const l of traceLines(s, t)) h('p', l);
      }
    } else if (p.kind === 'building') {
      // F5.0-02: building selection card: type, function, place and owner from the picked symbol.
      const b = s.bodies.find((x) => x.id === p.bodyId)!;
      const sec = b.sectors[p.sector]!;
      const types = p.building ? [p.building] : BUILDING_TYPES.filter((t) => sec.buildings[t]);
      h('h3', p.building ? BUILDING_STYLE[p.building].label : `Yapı grubu · s${sec.index}`);
      for (const t of types) h('p', `${BUILDING_STYLE[t].label} ×${sec.buildings[t] ?? 0} — ${BUILDING_FUNCTION[t]}`);
      const owner = s.states.find((x) => x.id === sec.owner);
      h('p', `Yer: ${b.name}, sektör ${sec.index} (${isOcean(b, sec) ? 'sıvı tabanı' : 'kara'}) · Sahip: ${sec.owner === this.player ? 'siz' : (owner?.name ?? 'yok')}`).dataset.role = 'building-owner';
      if (sec.owner === this.player) btn('İnşa kataloğu / yıkım…', () => {
        this.selection = { kind: 'sector', bodyId: b.id, index: sec.index };
        this.togglePanel('economy', 'build');
      }).dataset.role = 'open-build';
      else h('p', 'Yabancı yapı: komut verilemez.', 'hint');
    } else {
      const b = s.bodies.find((x) => x.id === p.bodyId)!;
      const lv = skyFn(s, this.player)(b);
      if (lv < 3) {
        // F5.0-07: only what an observer can know at this level.
        const me = s.states.find((x) => x.id === this.player);
        const e = me?.sky?.[String(b.id)];
        h('h3', lv === 1 ? 'Bilinmeyen gökcismi (karanlık silüet)' : `${b.name} (${BODY_KIND_LABEL[b.kind]}) — tespit edildi`).dataset.role = 'sky-level';
        if (lv === 2) h('p', `Yarıçap ≈ ${roughTonnes(b.radiusKm).toLocaleString('tr-TR')} km · ${roughAtmosphere(b)}. Yörünge ölçülmedi (Göksel ölçüm araştırması ve gözlemevi gerekir); yüzey bilinmiyor.`);
        else h('p', 'Ana dünyanızın doğal uydusu: kaba konumu görülüyor, yüzeyi, adı ve jeolojisi bilinmiyor. Gözlemevi (Gözlem araştırması) ile tespit edilir.');
        if (e?.seen !== undefined && lv === 2) h('p', `Son görüldüğü yerde çizilir (${Math.floor((s.tick - e.seen) / 60)} sa önce).`, 'hint');
        btn('Gözlem ekranı', () => this.toSky(b.id)).dataset.role = 'to-sky';
        this.details.dataset.kind = 'details';
        this.details.classList.remove('hidden');
        return;
      }
      h('h3', `${b.name} (${BODY_KIND_LABEL[b.kind]})`);
      h('p', `Yarıçap ${b.radiusKm.toLocaleString('tr-TR')} km · Dönüş ${(b.rotationPeriodS / 3600).toFixed(1)} sa, ${spinLabel(b)} · Atmosfer ${b.atmosphereKm} km · Krater ${b.craters.length}`);
      const env = knownEnv(b, s, this.player);
      if (b.climate && env) h('p', climateText(b.climate, env)).dataset.role = 'climate';
      if (p.kind === 'sector') {
        const sec = b.sectors[p.index]!;
        if (!knowsFn(s, this.player)(b.id, sec.index)) {
          h('h4', `Sektör ${sec.index} — keşfedilmemiş`);
          if (mapsFn(s, this.player)(b.id, sec.index)) h('p', `Kaba harita: ${isOcean(b, sec) ? 'sıvı yüzeyi (derinlik bilinmiyor)' : `kara, yükselti ≈ ${Math.round(sec.elevationM / 100) * 100} m`}.`).dataset.role = 'mapped';
          h('p', 'İçerik bilinmiyor: kaynaklar, bitki örtüsü, sıvı derinliği ve sakinler ancak bir birim buraya ulaşınca görünür.').dataset.role = 'unexplored';
          const su = this.selectedUnit !== null ? s.units.find((u) => u.id === this.selectedUnit && u.owner === this.player && u.bodyId === b.id && u.kind !== 'satellite') : undefined;
          if (su) btn(`Seçili birimi (#${su.id}) buraya gönder`, () => this.submit({ issuer: this.player, cmd: { type: 'moveUnit', unitId: su.id, targetAngle: (sec.index + 0.5) / b.sectors.length } }));
          this.details.dataset.kind = 'details';
          this.details.classList.remove('hidden');
          return;
        }
        const owner = s.states.find((x) => x.id === sec.owner);
        h('h4', `Sektör ${sec.index} — ${isOcean(b, sec) ? 'okyanus' : b.surfaceKind === 'gas' ? 'gaz' : 'kara'}`);
        // F5.1-01: another state's occupants only in live sight; the map alone shows the terrain.
        if (sec.owner === this.player || frameSightFn(s, this.player).live(b.id, sec.index)) {
          h('p', `Sahip: ${owner?.name ?? 'yok'} · ${landformText(b, sec) ? `Arazi: ${landformText(b, sec)} · ` : ''}Yükselti ${sec.elevationM} m · Nüfus ${sec.population.toLocaleString('tr-TR')} · Hasar ‰${sec.damage}`);
          const blds = Object.entries(sec.buildings).map(([k, v]) => `${BUILDING_STYLE[k as keyof typeof BUILDING_STYLE].label} ×${v}`);
          h('p', `Binalar: ${blds.length ? blds.join(', ') : '—'}`);
        } else h('p', `${landformText(b, sec) ? `Arazi: ${landformText(b, sec)} · ` : ''}Yükselti ${sec.elevationM} m · Sahip, nüfus ve yapılar: görüş alanı dışında (yalnızca harita bilgisi)`).dataset.role = 'out-of-sight';
        const fam = floraFamily(b, sec);
        if (fam) h('p', `Yerli bitki örtüsü: ${FLORA_LABEL[fam]} · örtü ‰${sec.flora}/${floraCap(b, sec)}`).dataset.role = 'flora';
        // F3.0-04/06: ecology and weather of a known sector (fauna/soil are fog-projected like flora).
        if (b.kind !== 'star' && b.surfaceKind !== 'gas') {
          const fc = floraCapEff(b, sec);
          const fa = faunaCap(b, sec);
          h('p', `Biyom: ${BIOME_LABEL[biomeOf(b, sec)]} · toprak %${Math.round(sec.soil / 10)}${fc ? ` · verimli örtü ‰${sec.flora}/${fc}` : ''}${fa ? ` · fauna ‰${sec.fauna}/${fa}` : ''}`).dataset.role = 'ecology';
          const w = weatherAt(b, sec.index, s.tick);
          h('p', `Hava: ${w.label} · ${Math.round(w.tempK - 273)} °C · ışık %${Math.round(w.light / 10)}`).dataset.role = 'weather';
        }
        // F5.0-02: deposits only through the single knowledge contract (no raw tonnes before analysis).
        const surfK = depositKnowledge(s, this.player, b, sec, 'surface');
        const surfLabel = surfK.level === 'measured' ? 'ölçüldü' : surfK.level === 'analysed' ? 'analiz: tahmini' : 'gözlem';
        h('p', `Yüzey yatakları (${surfLabel}): ${depositText(surfK)}`).dataset.role = 'deposits';
        const deepK = depositKnowledge(s, this.player, b, sec, 'underground');
        h('p', `Gömülü yataklar: ${deepK.level === 'unknown' ? (deepScanLock(s.states.find((x) => x.id === this.player)!) ?? 'karanlık (ayrı derin tarama gerekir)') : `${depositText(deepK)} · ${deepDepth(b, sec, deepK)}`}`).dataset.role = 'deep-deposits';
        // F5.1-04: veins through this sector the viewer has analysed: size and, when every member is analysed, the shared reserve.
        const veinK = depositKnowledge(s, this.player, b, sec, 'surface');
        const veinLines = veinK.items.map((it) => {
          const v = veinOf(b, 'surface', it.resource, sec.index);
          if (!v || v.sectors.length < 2) return null;
          const all = v.sectors.every((i) => depositKnowledge(s, this.player, b, b.sectors[i]!, 'surface').items.length > 0);
          return `${RESOURCE_SYMBOL[it.resource]} damarı ${v.sectors.length} sektör (s${v.sectors.join(', s')})${all ? ` · ortak rezerv ~${roughTonnes(veinReserve(b, v)).toLocaleString('tr-TR')} t` : ' · diğer kolları analiz edilmedi'}`;
        }).filter((x): x is string => x !== null);
        if (veinLines.length) h('p', `Damarlar: ${veinLines.join(' · ')}`).dataset.role = 'veins';
        const rockyLand = !isOcean(b, sec) && b.surfaceKind === 'rocky';
        const meNow = s.states.find((x) => x.id === this.player);
        const noDig = meNow?.life ? digBlock(meNow, designOf(s, this.player), b, sec) : null;
        if (sec.owner === this.player && (rockyLand || (meNow?.life && b.surfaceKind === 'rocky'))) {
          const ub = Object.entries(sec.undergroundBuildings).map(([k, v]) => `${BUILDING_STYLE[k as keyof typeof BUILDING_STYLE].label} ×${v}`);
          const used = Object.values(sec.undergroundBuildings).reduce((a, v) => a + v, 0);
          h('p', `Yeraltı: ${sec.excavatedSlots}/${maxUndergroundSlots(sec.undergroundDepthM)} yuva kazıldı, ${used} dolu · ${ub.length ? ub.join(', ') : 'yapı yok'}${noDig ? ` · ${noDig}` : ''}`).dataset.role = 'underground-info';
        }
        const craters = b.craters.filter((c) => Math.floor((((c.angle % 1) + 1) % 1) * b.sectors.length) === sec.index);
        if (craters.length) h('p', `Kraterler: ${craters.map((c) => `r=${c.radiusKm.toFixed(2)} km, d=${c.depthM} m`).join('; ')}`);
        const design = designOf(s, this.player);
        const meSt = s.states.find((x) => x.id === this.player)!;
        if (meSt.life && b.kind !== 'star') {
          // F4.0-03: deposit knowledge comes from a survey; F4.0-06: building goes through work orders with a preview.
          const known = isAssayed(meSt, b.id, sec.index);
          h('p', known ? (surfK.level === 'measured' ? 'Yataklar ölçüldü (kesin değerler).' : 'Yataklar analiz edildi: tür ve tahmini rezerv (~); kesin ölçüm için araştırma: İleri jeoloji.') : 'Yatak türü bilinmiyor: bir kâşifle burada "Yatak analizi" yapın (numune + analiz).', known ? undefined : 'hint').dataset.role = 'assay';
          const scout = s.units.find((u) => u.owner === this.player && u.kind === 'scout' && u.bodyId === b.id && u.status !== 'moving' && Math.floor(u.angle * b.sectors.length) === sec.index);
          if (!known && scout) {
            if (scout.surveyEnd >= 0) h('p', `Analiz sürüyor (kâşif #${scout.id}).`).dataset.role = 'surveying';
            else btn(`Yatak analizi (kâşif #${scout.id}, ~${Math.round(surveyTicks(meSt) / 60)} sa)`, () => this.submit({ issuer: this.player, cmd: { type: 'survey', unitId: scout.id } })).dataset.role = 'survey';
          }
          if (sec.owner === this.player) {
            const o = btn('İnşa kataloğu / önizleme…', () => this.togglePanel('economy', 'build'));
            o.dataset.role = 'open-build';
          }
        } else if (sec.owner === this.player && canBuildIn(design, b, sec)) {
          btn(`Çiftlik inşa et (${costText(buildCost(design, 'farm'))})`, () => this.submit({ issuer: this.player, cmd: { type: 'build', bodyId: b.id, sector: sec.index, building: 'farm' } }));
          btn(`Konut inşa et (${costText(buildCost(design, 'housing'))})`, () => this.submit({ issuer: this.player, cmd: { type: 'build', bodyId: b.id, sector: sec.index, building: 'housing' } }));
        }
        if (sec.owner === this.player && rockyLand && !meSt.life) {
          const avail = sec.surface.silicate ?? 0;
          if (avail > 0) btn(`Silikat çıkar (${Math.min(100, avail)} t)`, () => this.submit({ issuer: this.player, cmd: { type: 'extract', bodyId: b.id, sector: sec.index, resource: 'silicate', amount: Math.min(100, avail) } }));
          if (sec.excavatedSlots < maxUndergroundSlots(sec.undergroundDepthM))
            btn(`Kazı yap (${costText(excavateCost(design))})`, () => this.submit({ issuer: this.player, cmd: { type: 'excavate', bodyId: b.id, sector: sec.index } }));
          const used = Object.values(sec.undergroundBuildings).reduce((a, v) => a + v, 0);
          if (used < sec.excavatedSlots)
            for (const t of UNDERGROUND_BUILDINGS.filter((x) => x !== 'mine'))
              btn(`Yeraltı ${BUILDING_STYLE[t].label.toLowerCase()} inşa et (${costText(buildCost(design, t))})`, () => this.submit({ issuer: this.player, cmd: { type: 'build', bodyId: b.id, sector: sec.index, building: t, layer: 'underground' } }));
        }
        const col = sec.owner === this.player ? colonyOf(s.states.find((x) => x.id === this.player)!, b.id) : undefined;
        if (col) {
          const cur = col.harvest[String(sec.index)] ?? 'sustainable';
          h('p', `Yabani hasat: ${HARVEST_LABEL[cur]} (restorasyon iş gücü ister)`).dataset.role = 'harvest';
          for (const m of HARVEST_MODES.filter((x) => x !== cur))
            btn(`Hasat: ${HARVEST_LABEL[m]}`, () => this.submit({ issuer: this.player, cmd: { type: 'setHarvest', bodyId: b.id, sector: sec.index, mode: m } })).dataset.harvest = m;
        }
        const su = this.selectedUnit !== null ? s.units.find((u) => u.id === this.selectedUnit && u.owner === this.player && u.bodyId === b.id && u.kind !== 'satellite') : undefined;
        if (su) btn(`Seçili birimi (#${su.id}) buraya gönder`, () => this.submit({ issuer: this.player, cmd: { type: 'moveUnit', unitId: su.id, targetAngle: (sec.index + 0.5) / b.sectors.length } }));
        if (b.kind !== 'star') btn('Buraya meteor gönder (demo)', () => this.demoMeteor(b.id, (sec.index + 0.5) / b.sectors.length));
      }
    }
    this.details.dataset.kind = 'details';
    this.details.classList.remove('hidden');
  }

  closeDetails(): void {
    this.details.classList.add('hidden');
  }

  demoMeteor(bodyId: Id = this.state.homeBodyId, angle?: number): void {
    const body = this.state.bodies.find((b) => b.id === bodyId)!;
    const target = angle ?? (body.sectors.findIndex((x) => x.owner === this.player) + 0.5) / body.sectors.length;
    const spec = strikeSpec(this.state, bodyId, target, { massT: 2e10, speedKmS: 20, type: this.state.tick % 2 ? 'iron' : 'stony' });
    this.submit({ issuer: 'host', cmd: { type: 'spawnMeteor', ...spec } });
    this.toast(`Demo meteoru yolda: ${body.name}, ~20 tick sonra çarpacak`);
  }

  save(): void {
    writeSlot('quick', createSave(this.state, this.session.log));
    this.toast(`Kaydedildi (tick ${this.state.tick})`);
  }

  load(): void {
    const text = readSlot('quick');
    if (!text) return this.toast('Kayıt bulunamadı');
    try {
      const { state, log } = loadSave(text);
      const before = this.state;
      this.session = new Session(state, log);
      this.hudUi.hideFirstDecision();
      this.economyPanel.resetFirst();
      this.art.clear();
      // Ids depend on how many bodies a world has: the player, the view and the selection of another world mean nothing here.
      this.player = soloPlayer(state);
      this.art.viewer = this.player;
      if (before.config.seed !== state.config.seed || before.homeBodyId !== state.homeBodyId || before.bodies.length !== state.bodies.length) {
        this.selection = null;
        this.selectedUnit = null;
        this.targeting = null;
        this.focusHome();
      }
      // F3.0-07: an old save is never renamed silently; clashes are reported.
      const clash = nameConflicts(state);
      this.toast(`Yüklendi (tick ${state.tick})${clash.length ? ` — uyumluluk uyarısı: ${clash.join('; ')}` : ''}`);
    } catch (err) {
      this.toast(`Yükleme hatası: ${(err as Error).message}`);
    }
  }

  // ---------------------------------------------------------------- fullscreen
  /** Toggle fullscreen from a user gesture; reports only the observed outcome. */
  async toggleFullscreen(): Promise<void> {
    const doc = document as unknown as FsDocument;
    const el = document.documentElement as unknown as FsElement;
    const waitChange = () =>
      new Promise<void>((res) => {
        const done = () => {
          clearTimeout(timer);
          document.removeEventListener('fullscreenchange', done);
          document.removeEventListener('fullscreenerror', done);
          res();
        };
        const timer = setTimeout(done, 1500);
        document.addEventListener('fullscreenchange', done);
        document.addEventListener('fullscreenerror', done);
      });
    const res = await toggleFullscreen(doc, el, waitChange);
    this.onFullscreenChange();
    if (res.ok) {
      if (res.state === 'entered') {
        // Optional; many browsers refuse orientation lock. Never reported as success.
        const so = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        so.lock?.('landscape').catch(() => undefined);
      }
      return;
    }
    this.showFullscreenGuide(res.reason);
  }

  private onFullscreenChange(): void {
    this.fullscreenState = isFullscreen(document as unknown as FsDocument) ? 'on' : 'off';
    const b = this.hud.querySelector<HTMLButtonElement>('button[data-role="fullscreen"]');
    if (b) {
      b.setAttribute('aria-pressed', String(this.fullscreenState === 'on'));
      b.classList.toggle('active', this.fullscreenState === 'on');
      b.title = this.fullscreenState === 'on' ? 'Tam ekrandan çık' : 'Tam ekran';
    }
    this.syncLayout('fullscreen');
  }

  showFullscreenGuide(reason: string): void {
    this.details.replaceChildren();
    const add = (tag: string, text: string, cls?: string) => {
      const el = document.createElement(tag);
      el.textContent = text;
      if (cls) el.className = cls;
      this.details.appendChild(el);
      return el;
    };
    const close = document.createElement('button');
    close.textContent = '✕';
    close.className = 'close';
    close.setAttribute('aria-label', 'Kapat');
    close.addEventListener('click', () => this.closeDetails());
    this.details.appendChild(close);
    add('h3', 'Tam ekran açılamadı');
    add('p', `Neden: ${({ unsupported: 'tarayıcı desteklemiyor', denied: 'tarayıcı isteği reddetti', timeout: 'tarayıcı yanıt vermedi' } as Record<string, string>)[reason] ?? reason}.`);
    add('p', INSTALL_GUIDE, 'hint');
    if (isStandaloneDisplay(window.matchMedia?.bind(window))) add('p', 'Not: Uygulama zaten yüklü modda çalışıyor.', 'hint');
    const prompt = this.installPrompt;
    if (prompt) {
      const b = document.createElement('button');
      b.textContent = 'Uygulamayı yükle';
      b.addEventListener('click', () => {
        this.installPrompt = null;
        prompt.prompt().catch(() => undefined);
        this.closeDetails();
      });
      this.details.appendChild(b);
    }
    this.details.dataset.kind = 'fullscreen-guide';
    this.details.classList.remove('hidden');
  }

  // ---------------------------------------------------------------- layers
  setViewLayer(layer: ViewLayer): void {
    this.viewLayer = layer;
    this.syncLayers();
  }

  setCutaway(on: boolean): void {
    this.cutaway = on;
    this.syncLayers();
  }

  private syncLayers(): void {
    for (const b of this.layersEl.querySelectorAll<HTMLButtonElement>('button[data-layer]')) {
      const on = b.dataset.layer === this.viewLayer;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const cut = this.layersEl.querySelector<HTMLButtonElement>('button[data-role="cutaway"]')!;
    cut.classList.toggle('active', this.cutaway);
    cut.setAttribute('aria-pressed', String(this.cutaway));
  }

  /** Bottom-right layer selector: surface / underground / orbit + cutaway toggle. */
  private buildLayers(): HTMLElement {
    const el = document.getElementById('layers') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'layers' }));
    el.className = 'layers';
    el.setAttribute('role', 'toolbar');
    el.setAttribute('aria-label', 'Katmanlar');
    el.replaceChildren();
    const mk = (label: string, aria: string, fn: () => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      b.title = aria;
      b.addEventListener('click', fn);
      el.appendChild(b);
      return b;
    };
    mk('⌂', 'Ana gezegene odaklan', () => this.flyTo(this.state.homeBodyId, this.bodyZoom(this.state.homeBodyId))).dataset.role = 'home';
    for (const [layer, label, aria] of [
      ['surface', 'Yüzey', 'Yüzey katmanı'],
      ['underground', 'Yeraltı', 'Yeraltı katmanı'],
      ['orbit', 'Yörünge', 'Yörünge katmanı'],
    ] as const)
      mk(label, aria, () => this.setViewLayer(layer)).dataset.layer = layer;
    mk('✂ Kesit', 'Kesit görünümü', () => this.setCutaway(!this.cutaway)).dataset.role = 'cutaway';
    // F6.3-04: tile activity labels on/off (saved with the view settings).
    const act = mk('Faaliyet', 'Faaliyet etiketleri (karo üretim/tüketim)', () => {
      this.settings.activity = !this.settings.activity;
      this.saveSettings();
      act.classList.toggle('active', this.settings.activity);
      act.setAttribute('aria-pressed', String(this.settings.activity));
    });
    act.dataset.role = 'activity';
    act.classList.toggle('active', this.settings.activity);
    act.setAttribute('aria-pressed', String(this.settings.activity));
    // F6.3-CLOSE-05: role pictograms on/off (saved with the view settings; fog rules unchanged).
    const sym = mk('Simgeler', 'Harita simgeleri (birim sınıfı piktogramları)', () => {
      this.settings.symbols = !this.settings.symbols;
      this.saveSettings();
      sym.classList.toggle('active', this.settings.symbols);
      sym.setAttribute('aria-pressed', String(this.settings.symbols));
    });
    sym.dataset.role = 'symbols';
    sym.classList.toggle('active', this.settings.symbols);
    sym.setAttribute('aria-pressed', String(this.settings.symbols));
    this.layersEl = el;
    this.syncLayers();
    return el;
  }

  // ---------------------------------------------------------------- HUD
  /** Developer overlay (HUD.1-01): perf line + demo meteor; the lock button lives in the layer bar. */
  private buildDev(): void {
    this.perfEl.replaceChildren();
    this.perfText = this.perfEl.appendChild(document.createElement('span'));
    this.perfText.dataset.role = 'perf-text';
    const m = document.createElement('button');
    m.textContent = '☄ Demo meteoru';
    m.setAttribute('aria-label', 'Demo meteoru gönder');
    m.addEventListener('click', () => this.demoMeteor());
    this.perfEl.appendChild(m);
    const lockBtn = document.createElement('button');
    lockBtn.dataset.role = 'lock';
    lockBtn.addEventListener('click', () => {
      if (this.lock) this.unlock();
      else if (this.lastLockId !== null) this.lockOn(this.lastLockId);
    });
    this.lockBtn = lockBtn;
  }

  private lockBtn: HTMLButtonElement | null = null;

  /** Lock icon/label: shows what is followed and toggles following. */
  private updateLockButton(): void {
    const b = this.lockBtn;
    if (!b) return;
    const id = this.lock?.bodyId ?? this.flight?.targetId ?? null;
    const name = id === null ? '' : (this.state.bodies.find((x) => x.id === id)?.name ?? '');
    const icon = document.createElement('span');
    icon.textContent = this.lock ? '🔒' : '🔓';
    const label = document.createElement('span');
    label.className = 'lock-name';
    label.textContent = this.lock ? ` ${name}` : '';
    b.replaceChildren(icon, label);
    b.classList.toggle('active', this.lock !== null);
    b.setAttribute('aria-label', this.lock ? `Takip kilidi açık: ${name} — kilidi kaldır` : 'Takip kilitli değil — son gövdeyi takip et');
    b.title = this.lock ? 'Takip: gezegen yakınında sürükle = döndür, uzağında sürükle = kilidi aç' : 'Bir gezegene/aya çift dokun: takip et';
    b.disabled = !this.lock && this.lastLockId === null;
  }

  /** Screen rectangles covered by HUD elements (labels are not drawn under them). */
  private get hudRects(): readonly HudRect[] {
    return this.hudUi.panelLayout.read();
  }
  /** Free view area between the HUD elements (CSS px). */
  freeArea(): HudRect {
    const r = (id: string) => {
      const e = document.getElementById(id);
      return e && !e.classList.contains('hidden') ? e.getBoundingClientRect() : null;
    };
    const top = r('hud')?.bottom ?? 0;
    let left = r('modules')?.right ?? 0;
    // An open left panel narrows the free area while enough room is left beside it.
    const panel = Math.max(0, ...['life-panel', 'economy-panel', 'module-panel'].map((id) => r(id)?.right ?? 0));
    if (this.size.cssW - panel >= 240) left = Math.max(left, panel);
    const bottom = r('layers')?.top ?? this.size.cssH;
    // KOMPLEKS-1: an open tile card covers the right side; the focus stays beside it while enough room is left.
    const card = r('card');
    const right = card && card.width > 0 && card.left - left >= 160 ? card.left : this.size.cssW;
    return { x0: left, y0: top, x1: right, y1: Math.max(top + 40, bottom) };
  }

  /** K2-1: look at a discovered deposit (only on the player's tap). */
  goTo(f: Find): void {
    // The mineral layer names what was found (the normal scene shows only the open rocks).
    if (f.layer === 'surface') this.hudUi.setOverlay('survey', true);
    this.setViewLayer(f.layer);
    this.selection = { kind: 'sector', bodyId: f.bodyId, index: f.sector };
    // The ground near the top of the view: what was found lies below it.
    this.focusSurface(f.bodyId, f.sector, 1 / 3, 24);
  }

  /** KOMPLEKS-1: open a complex in the tile panel and bring its tile into view. */
  openComplex(bodyId: Id, sector: number, complex: Id): void {
    this.hudUi.openModule(null);
    this.selection = { kind: 'building', bodyId, sector, building: null, owner: this.player, complex };
    this.focusSurface(bodyId, sector);
  }

  /**
   * HUD.1-04 near surface focus: turn and place the view so the sector's
   * surface faces up at the configured point of the free view area, then
   * follow the body (rotation keeps it there). Presentation only.
   */
  focusSurface(bodyId: Id, sector: number, share = 1 / 3, atY = this.settings.focusY): void {
    const vis = this.visOf(bodyId);
    const body = this.state.bodies.find((b) => b.id === bodyId);
    if (!vis || !body || !body.sectors.length) return;
    this.cancelFlight();
    const cam = this.camera;
    const n = body.sectors.length;
    // The card of the selected tile is part of the layout the focus works around.
    this.hudUi.renderCard();
    const area = this.freeArea();
    const w = area.x1 - area.x0;
    // A sector spans about a third of the free width (`share`; clamped by the camera's zoom range).
    cam.zoom = Math.min(cam.maxZoom, Math.max(cam.minZoom, (w * share) / ((2 * Math.PI * vis.r) / n)));
    const turns = (sector + 0.5) / n + vis.rotation;
    cam.rot = -Math.PI / 2 - turns * 2 * Math.PI;
    // KOMPLEKS-1: aim at the drawn ground (seabed or land), not the mean radius: high relief put the tile off screen.
    const g = vis.r * siteGround(body, vis.r * cam.zoom).at((sector + 0.5) / n);
    const p = { x: vis.x + g * Math.cos(turns * 2 * Math.PI), y: vis.y + g * Math.sin(turns * 2 * Math.PI) };
    const sx = (area.x0 + area.x1) / 2 - cam.width / 2;
    const sy = area.y0 + ((area.y1 - area.y0) * atY) / 100 - cam.height / 2;
    const c = Math.cos(cam.rot);
    const s = Math.sin(cam.rot);
    cam.cx = p.x - (c * sx + s * sy) / cam.zoom;
    cam.cy = p.y - (-s * sx + c * sy) / cam.zoom;
    this.lock = makeLock(cam, bodyId, vis);
    this.lastLockId = bodyId;
    this.updateLockButton();
  }

  private updateHud(): void {
    this.hudUi.refresh();
    this.lifePanel.update();
    this.economyPanel.update();
    if (this.settings.devOverlay) {
      const r = this.perf.report();
      this.perfText.textContent = `FPS ${r.fps.toFixed(0)} · kare ${r.frameMs.mean.toFixed(1)}/${r.frameMs.p95.toFixed(1)} ms (ort/p95) · çizim ${r.renderMs.mean.toFixed(2)} ms · tick ${r.tickMs.mean.toFixed(3)} ms · düşen tick ${this.clock.droppedTicks} · tick ${this.state.tick}`;
    }
  }
}

/** Climate line of the details panel; life only as far as the viewer knows it (GEN-KNOW). */
export function climateText(c: Climate, env: KnownEnv): string {
  const seas = env.liquid ? `${SOLVENT_LABEL[env.liquid].toLowerCase()} denizleri` : 'sıvı deniz yok/donmuş';
  const life = env.life ? `${BIOCHEM_LABEL[env.life].toLowerCase()} temelli yaşam` : 'yaşam bilinmiyor';
  return `İklim: ${c.tempK} K (${c.tempK - 273} °C) · ${c.pressureMbar} mbar · ışık ‰${c.fluxPermille} · ${seas} · ${life}`;
}

/** Spin direction as the player sees it on screen (screen y points down, F2.0-01). */
export function spinLabel(b: { spin: 1 | -1 }): string {
  return b.spin === 1 ? 'saat yönünde' : 'saat yönünün tersine';
}

function costText(c: Partial<Record<string, number>>): string {
  const names: Record<string, string> = { silicate: 'silikat', iron: 'demir' };
  return Object.entries(c)
    .filter(([, v]) => (v ?? 0) > 0)
    .map(([k, v]) => `${v} t ${names[k] ?? k}`)
    .join(', ');
}
