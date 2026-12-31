/**
 * Pregame species creator and homeworld preview (F2.0-07, GEN-START-01).
 * Presentation only: it edits a SpeciesDesign plus a few world options and
 * previews the exact world the game will start with (same config, same
 * deterministic generator). Problems are explained, never silently blocked:
 * an invalid design cannot start (the editor says why), a hostile homeworld
 * asks for confirmation, a failed start generation is shown as an error.
 */
import { defaultStyle, familyOf, OFFERED_STYLES } from '../sim/architecture';
import { styleSummary } from '../sim/vehicles';
import { FLUID_SPEC, type Fluid } from '../sim/fluids';
import { type ArchStyle, type Depletion, type MapKnowledge, type VehicleStyle } from '../sim/types';
import { assess } from '../sim/environment';
import {
  BIOCHEM_LABEL,
  BODY_PLANS,
  DIET_EFFECTS,
  DIETS,
  type Diet,
  COUNT_LABEL,
  COUNT_SLOTS,
  COVERING_CHOICES,
  HEAD_CHOICES,
  MANIPULATOR_CHOICES,
  PLAN_LIMITS,
  SENSE_CHOICES,
  SIZE_CHOICES,
  TAIL_CHOICES,
  type BodyPlan,
  type Choice,
  type Covering,
  type Head,
  type Manipulator,
  type Sense,
  type Size,
  type Tail,
  BIOCHEM_SOLVENTS,
  BIOCHEMS,
  DEFAULT_SPECIES,
  HABITAT_LABEL,
  NEW_GAME_HABITATS,
  newGameDesign,
  INCOMPATIBLE_TRAITS,
  MAX_TRAITS,
  METABOLISM_LABEL,
  METABOLISMS,
  POINT_BUDGET,
  pointsUsed,
  SOLVENT_LABEL,
  SOLVENT_LIQUID_K,
  SOLVENTS,
  SPECULATIVE_BIOCHEMS,
  speciesEffects,
  comfortBand,
  TRAITS,
  validateSpecies,
  LIFECYCLE_CHOICES,
  type Lifecycle,
  type SpeciesDesign,
} from '../sim/species';
import { strategicIdentity, type IdentityTrait } from '../sim/identity';
import { cleanName, generateName, normalizeName } from '../sim/names';
import { FOOD_LABOUR_MAX, colonyFlows, foodLabour, homeColony } from '../sim/life';
import { gridHour } from '../sim/economy';
import { repairAnatomy, StartGenerationError } from '../sim/startgen';
import type { GameState, WorldConfig } from '../sim/types';
import { createWorld, validateConfig } from '../sim/worldgen';
import { POPULATION_MAX, POPULATION_MIN } from '../sim/constants';
import { deleteTemplate, listTemplates, loadTemplate, saveTemplate, type KeyValueStore } from '../persist/speciesTemplate';
import { knownEnv } from './planetArt';
import { ABUNDANCE_MAX, ABUNDANCE_MIN, ABUNDANCE_STEP } from '../sim/geology';
import { rasterize, starDistanceAu, terrainModel } from './terrain';
import { climateText, spinLabel } from './game';
import { creatureLook, defaultMotion, drawCreature, fitScale, type CreatureLook, type Motion } from './creature';
import { isFullscreen, toggleDocumentFullscreen, INSTALL_GUIDE, type FsDocument } from './fullscreen';

export type PregameTab = 'bio' | 'anatomy' | 'traits' | 'world';
const TABS: readonly [PregameTab, string][] = [
  ['bio', 'Biyoloji'],
  ['anatomy', 'Anatomi'],
  ['traits', 'Özellikler'],
  ['world', 'Gezegen'],
];

const MOTION_LABEL: Record<Motion, string> = { idle: 'Dur', walk: 'Yürü', swim: 'Yüz', fly: 'Uç' };

/** Small symbolic card icons (SVG): chemistry lattice, solvent droplet, habitat scene. */
const ICON: Record<string, string> = {
  carbon: '<svg viewBox="0 0 32 32"><path d="M16 4 26 10v12L16 28 6 22V10z" fill="#3a3b40" stroke="#9c9a95"/><path d="M16 4v24M6 10l20 12M26 10 6 22" stroke="#6d6c68" stroke-width=".8"/></svg>',
  silicon: '<svg viewBox="0 0 32 32"><path d="M10 26 13 8l4-4 3 6-2 16zM18 26l3-12 5 3-2 9z" fill="#c9d2dc" stroke="#f5f8ff" stroke-width=".7"/><path d="M13 8l4 18" stroke="#8a96a4" stroke-width=".7"/></svg>',
  carbonSilicon: '<svg viewBox="0 0 32 32"><path d="M5 24 9 12l7-4 7 5 4 11z" fill="#4a4436" stroke="#c9a56a"/><path d="M12 22l3-9 4 3-1 6z" fill="#d6b06a"/></svg>',
  boron: '<svg viewBox="0 0 32 32"><path d="M7 24 11 9l10-3 5 12-8 8z" fill="#7a3a32" stroke="#d59580"/><path d="M11 9l7 17M21 6l-3 20" stroke="#c07a68" stroke-width=".7"/></svg>',
  water: '<svg viewBox="0 0 32 32"><path d="M16 4c5 8 8 12 8 16a8 8 0 0 1-16 0c0-4 3-8 8-16z" fill="#2f6f9a" stroke="#bfe6ff"/></svg>',
  ammonia: '<svg viewBox="0 0 32 32"><circle cx="16" cy="18" r="9" fill="#5a6a86" stroke="#d6e2f2"/><circle cx="13" cy="15" r="2.5" fill="#e6eef8" opacity=".7"/></svg>',
  methane: '<svg viewBox="0 0 32 32"><circle cx="11" cy="19" r="6" fill="#8a5a2a" stroke="#f0c28a"/><circle cx="21" cy="15" r="5" fill="#9a6a36" stroke="#f0c28a"/><circle cx="20" cy="24" r="3" fill="#7a4a22" stroke="#f0c28a"/></svg>',
  formamide: '<svg viewBox="0 0 32 32"><path d="M16 5c4 7 6 10 6 13a6 6 0 0 1-12 0c0-3 2-6 6-13z" fill="#6a7a3a" stroke="#e8f0a0"/><path d="M6 27h20" stroke="#a8b870"/></svg>',
  terrestrial: '<svg viewBox="0 0 32 32"><rect width="32" height="32" fill="#3a2c20"/><path d="M0 22 9 12l6 6 6-9 11 13v10H0z" fill="#9a6a3c"/><path d="M0 26h32v6H0z" fill="#6a4a2a"/></svg>',
  aquatic: '<svg viewBox="0 0 32 32"><rect width="32" height="32" fill="#0d2a3a"/><path d="M0 10q4-3 8 0t8 0 8 0 8 0v22H0z" fill="#16506a"/><path d="M0 18q4-3 8 0t8 0 8 0 8 0" stroke="#5ab0d0" fill="none"/></svg>',
  amphibious: '<svg viewBox="0 0 32 32"><rect width="32" height="32" fill="#1e2c22"/><path d="M0 20q8-6 16 0t16 0v12H0z" fill="#1d5a6a"/><path d="M0 16 8 9l8 7H0z" fill="#5a6a3a"/></svg>',
  subterranean: '<svg viewBox="0 0 32 32"><rect width="32" height="32" fill="#141218"/><path d="M4 32V16q12-14 24 0v16h-6V18q-6-6-12 0v14z" fill="#3a3440"/><circle cx="16" cy="22" r="2" fill="#8ad0ff" opacity=".7"/></svg>',
};

export interface PregameOptions {
  /** World settings other than the pregame choices (stars, planets, meteors...). */
  base: WorldConfig;
  store: KeyValueStore;
  /** Called once with the chosen config. */
  onStart: (config: WorldConfig) => void;
  /** Optional: continue the quick save instead (shown only when one exists). */
  onLoadSave?: () => void;
  /** Optional: back to the main menu (the design is kept). */
  onBack?: () => void;
}

interface Preview {
  world: GameState | null;
  error: string | null;
}

/** Pure part of the creator: the config the game will start with. */
export function pregameConfig(
  base: WorldConfig,
  design: SpeciesDesign,
  opts: {
    seed: string;
    aiStates: number;
    population: number;
    homeworld: 'fitted' | 'random' | 'challenge';
    scope?: WorldConfig['populationScope'];
    /** F4.0-08: null = the species' default style. */
    architecture?: ArchStyle | null;
    depletion?: Depletion;
    /** KOMPLEKS-2.1: extractable reserve of the start body, percent (default 100: older configs unchanged). */
    mineralAbundance?: number;
    mapKnowledge?: MapKnowledge;
    /** F6.0-01: vehicle production style (default mechanical: older configs unchanged). */
    vehicleStyle?: VehicleStyle;
  },
): WorldConfig {
  return {
    ...base,
    seed: opts.seed,
    stateCount: 1 + opts.aiStates,
    startPopulation: opts.population,
    populationScope: opts.scope ?? base.populationScope,
    species: structuredClone(newGameDesign(design).design),
    ...(opts.mapKnowledge && opts.mapKnowledge !== 'region' ? { mapKnowledge: opts.mapKnowledge } : {}),
    homeworld: opts.homeworld,
    ...(opts.architecture ? { architecture: opts.architecture } : {}),
    ...(opts.depletion && opts.depletion !== 'finite' ? { depletion: opts.depletion } : {}),
    ...(opts.mineralAbundance && opts.mineralAbundance !== 100 ? { mineralAbundance: opts.mineralAbundance } : {}),
    ...(opts.vehicleStyle && opts.vehicleStyle !== 'mechanical' ? { vehicleStyle: opts.vehicleStyle } : {}),
    // F2.1-06: a normal new game has no demo aircraft/satellite (the URL seed/test mode keeps them).
    demoAssets: false,
  };
}

export class Pregame {
  readonly root: HTMLElement;
  design: SpeciesDesign = {
    ...structuredClone(DEFAULT_SPECIES),
    name: 'Öncüler',
  };
  seed: string;
  aiStates = 1;
  population: number;
  scope: WorldConfig['populationScope'];
  homeworld: 'fitted' | 'random' | 'challenge' = 'fitted';
  /** F4.0-08: chosen architecture (null: follow the species' default). */
  architecture: ArchStyle | null = null;
  depletion: Depletion = 'finite';
  /** KOMPLEKS-2.1: "Maden bolluğu" of the start body (percent). */
  mineralAbundance = 100;
  /** F6.0-01: vehicle production style. */
  vehicleStyle: VehicleStyle = 'mechanical';
  mapKnowledge: MapKnowledge = 'region';
  tab: PregameTab = 'bio';
  preview: Preview = { world: null, error: null };
  private previewKey = '';
  private summaryDetailsOpen = false;
  private readonly tabScroll = new Map<PregameTab, number>();
  private confirmHostile = false;
  private notice = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private editor!: HTMLElement;
  private summary!: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private startBtn!: HTMLButtonElement;
  private tabBtns = new Map<PregameTab, HTMLButtonElement>();
  private stage!: HTMLCanvasElement;
  private stageInfo!: HTMLElement;
  private motionRow!: HTMLElement;
  /** Creature preview state (presentation only). */
  yaw = 0.55;
  motion: Motion | null = null;
  private look: CreatureLook | null = null;
  private raf = 0;
  private t0 = performance.now();
  private reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  /** Undo history of designs ("Önceki"). */
  private history: SpeciesDesign[] = [];

  constructor(
    parent: HTMLElement,
    private opts: PregameOptions,
  ) {
    this.seed = opts.base.seed === 'genesis' ? randomSeed() : opts.base.seed;
    this.population = opts.base.startPopulation;
    this.scope = opts.base.populationScope;
    this.root = el('div', 'pregame');
    this.root.id = 'pregame';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Yeni oyun: tür ve ana gezegen');
    parent.appendChild(this.root);
    this.build();
    this.refresh(true);
    this.animate();
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.animate();
  }

  hide(): void {
    this.root.classList.add('hidden');
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  config(): WorldConfig {
    return pregameConfig(this.opts.base, this.design, {
      seed: this.seed,
      aiStates: this.aiStates,
      population: this.population,
      scope: this.scope,
      homeworld: this.homeworld,
      architecture: this.architecture,
      depletion: this.depletion,
      mineralAbundance: this.mineralAbundance,
      mapKnowledge: this.mapKnowledge,
      vehicleStyle: this.vehicleStyle,
    });
  }

  close(): void {
    clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.root.remove();
  }

  // ------------------------------------------------------------------ layout
  private build(): void {
    const head = el('header', 'pg-head');
    if (this.opts.onBack) {
      const back = button('‹ Menü', () => {
        this.hide();
        this.opts.onBack!();
      });
      back.className = 'pg-back';
      back.dataset.role = 'back';
      back.setAttribute('aria-label', 'Ana menüye dön (tasarım korunur)');
      head.appendChild(back);
    }
    const title = el('h2', 'pg-title');
    title.appendChild(el('span', 'pg-brand', 'GENESIS'));
    title.appendChild(el('span', 'pg-sub', 'Irk Tasarımı'));
    head.appendChild(title);
    const nav = el('nav', 'pg-tabs');
    nav.setAttribute('role', 'tablist');
    for (const [id, label] of TABS) {
      const b = button(label, () => this.setTab(id));
      b.setAttribute('role', 'tab');
      b.dataset.tab = id;
      this.tabBtns.set(id, b);
      nav.appendChild(b);
    }
    head.appendChild(nav);
    const fs = button('⛶', () => void this.fullscreen());
    fs.className = 'pg-fs';
    fs.dataset.role = 'fullscreen';
    fs.setAttribute('aria-label', 'Tam ekran');
    head.appendChild(fs);
    this.root.appendChild(head);
    const body = el('div', 'pg-body');
    this.editor = el('section', 'pg-editor');
    this.editor.setAttribute('role', 'tabpanel');
    body.appendChild(this.editor);
    // Centre: the live creature (largest area), rotatable and animated.
    const stageBox = el('section', 'pg-stage');
    this.stage = document.createElement('canvas');
    this.stage.className = 'pg-creature';
    this.stage.dataset.role = 'creature';
    this.stage.setAttribute('aria-label', 'Canlı önizlemesi (sürükleyerek döndürün)');
    this.bindStage();
    stageBox.appendChild(this.stage);
    this.stageInfo = el('div', 'pg-stage-info');
    this.stageInfo.dataset.role = 'creature-info';
    stageBox.appendChild(this.stageInfo);
    const ctl = el('div', 'pg-stage-ctl');
    const rl = button('⟲', () => this.turn(-0.5));
    rl.dataset.role = 'rotate-left';
    rl.setAttribute('aria-label', 'Sola döndür');
    const rr = button('⟳', () => this.turn(0.5));
    rr.dataset.role = 'rotate-right';
    rr.setAttribute('aria-label', 'Sağa döndür');
    this.motionRow = el('div', 'pg-motions');
    this.motionRow.setAttribute('role', 'group');
    this.motionRow.setAttribute('aria-label', 'Hareket örneği');
    ctl.append(rl, this.motionRow, rr);
    stageBox.appendChild(ctl);
    body.appendChild(stageBox);
    const side = el('aside', 'pg-side');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pg-preview';
    this.canvas.setAttribute('aria-label', 'Ana gezegen önizlemesi');
    side.appendChild(this.canvas);
    this.summary = el('div', 'pg-summary');
    this.summary.dataset.role = 'summary';
    this.summary.setAttribute('aria-live', 'polite');
    side.appendChild(this.summary);
    const actions = el('div', 'pg-actions');
    const tplSave = button('Kaydet', () => {
      try {
        saveTemplate(this.opts.store, this.design.name, this.design);
        this.notice = `Şablon kaydedildi: ${this.design.name.trim()}`;
      } catch (e) {
        this.notice = `Kaydedilemedi: ${(e as Error).message}`;
      }
      this.refresh();
    });
    tplSave.dataset.role = 'quick-save';
    tplSave.title = 'Tasarımı tür adıyla şablon olarak kaydet (bu cihazda)';
    const tplLoad = button('Yükle', () => {
      this.setTab('world');
      this.editor.querySelector('.pg-tpl')?.scrollIntoView({ block: 'nearest' });
    });
    tplLoad.dataset.role = 'quick-load';
    tplLoad.title = 'Kayıtlı şablonlar (Gezegen sekmesi)';
    const reset = button('Baştan', () => {
      this.remember();
      this.design = { ...structuredClone(DEFAULT_SPECIES), name: 'Öncüler' };
      this.notice = 'Tasarım varsayılana döndü (Önceki ile geri alınabilir).';
      this.refresh();
    });
    reset.dataset.role = 'reset';
    const undo = button('Önceki', () => {
      const prev = this.history.pop();
      if (!prev) return;
      this.design = prev;
      this.notice = 'Son değişiklik geri alındı.';
      this.refresh();
    });
    undo.dataset.role = 'undo';
    this.undoBtn = undo;
    const row1 = el('div', 'pg-act-row');
    row1.append(tplSave, tplLoad);
    const row2 = el('div', 'pg-act-row');
    row2.append(reset, undo);
    actions.append(row1, row2);
    if (this.opts.onLoadSave) {
      const load = button('📂 Kayıtlı oyun', () => {
        this.close();
        this.opts.onLoadSave!();
      });
      load.dataset.role = 'load-save';
      actions.appendChild(load);
    }
    this.startBtn = button('Başlat', () => this.start());
    this.startBtn.dataset.role = 'start';
    this.startBtn.className = 'primary pg-start';
    actions.appendChild(this.startBtn);
    side.appendChild(actions);
    body.appendChild(side);
    this.root.appendChild(body);
  }

  private undoBtn: HTMLButtonElement | null = null;

  private remember(): void {
    this.history.push(structuredClone(this.design));
    if (this.history.length > 40) this.history.shift();
  }

  private async fullscreen(): Promise<void> {
    const res = await toggleDocumentFullscreen();
    if (!res.ok) {
      this.notice = INSTALL_GUIDE;
      this.renderSummary();
    }
    this.root.querySelector('.pg-fs')?.setAttribute('aria-pressed', String(isFullscreen(document as unknown as FsDocument)));
  }

  // ------------------------------------------------------------------ creature stage
  private bindStage(): void {
    let drag: { x: number; yaw: number } | null = null;
    this.stage.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, yaw: this.yaw };
      this.stage.setPointerCapture(e.pointerId);
    });
    this.stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.yaw = drag.yaw + (e.clientX - drag.x) * 0.012;
      if (this.reduce) this.drawCreature();
    });
    const end = () => (drag = null);
    this.stage.addEventListener('pointerup', end);
    this.stage.addEventListener('pointercancel', end);
  }

  turn(rad: number): void {
    this.yaw += rad;
    this.drawCreature();
  }

  setMotion(m: Motion): void {
    this.motion = m;
    this.renderMotions();
    this.drawCreature();
  }

  private renderMotions(): void {
    const L = this.look;
    if (!L) return;
    const cur = this.motion && L.motions.includes(this.motion) ? this.motion : defaultMotion(L);
    this.motionRow.replaceChildren(
      ...L.motions.map((m) => {
        const b = button(MOTION_LABEL[m], () => this.setMotion(m));
        b.dataset.id = m;
        b.classList.toggle('active', m === cur);
        b.setAttribute('aria-pressed', String(m === cur));
        return b;
      }),
    );
  }

  private animate = (): void => {
    if (!this.root.isConnected || this.root.classList.contains('hidden')) return;
    this.drawCreature();
    if (!this.reduce) this.raf = requestAnimationFrame(this.animate);
  };

  /** Draw the live creature (same look data as the in-game silhouettes). */
  drawCreature(): void {
    const c = this.stage;
    const L = this.look;
    if (!c || !L) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const W = Math.max(40, c.clientWidth);
    const H = Math.max(40, c.clientHeight);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // Backdrop by habitat: floor light, water column or cave.
    const g = ctx.createRadialGradient(W / 2, H * 0.78, 4, W / 2, H * 0.7, Math.max(W, H) * 0.7);
    const hab = L.habitat;
    const tone = hab === 'aquatic' ? ['#123445', '#071219'] : hab === 'subterranean' ? ['#25212b', '#0b0a0d'] : hab === 'amphibious' ? ['#1f2d2a', '#0a0e0d'] : ['#2b2a2a', '#0d0d0e'];
    g.addColorStop(0, tone[0]!);
    g.addColorStop(1, tone[1]!);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const t = this.reduce ? 0.6 : (performance.now() - this.t0) / 1000;
    const motion = this.motion && L.motions.includes(this.motion) ? this.motion : defaultMotion(L);
    const scale = fitScale(L, W * 0.86, H * 0.78);
    const speed = motion === 'fly' ? 5.5 : motion === 'swim' ? 3 : motion === 'walk' ? 4.2 : 1.4;
    drawCreature(ctx, L, { x: W / 2, y: H * 0.86, scale, yaw: this.yaw, motion, phase: t * speed });
  }

  setTab(t: PregameTab): void {
    if (t === this.tab) return;
    this.tabScroll.set(this.tab, this.editor.scrollTop);
    this.tab = t;
    this.renderEditor();
    this.editor.scrollTop = this.tabScroll.get(t) ?? 0;
  }

  /** Re-render the editor; preview regeneration is debounced. */
  private refresh(immediate = false, rebuild = true): void {
    this.confirmHostile = false;
    if (rebuild) this.renderEditor();
    this.updateLook();
    clearTimeout(this.timer);
    if (immediate) this.updatePreview();
    else {
      if (this.previewKey !== JSON.stringify(this.config())) this.timer = setTimeout(() => this.updatePreview(), 120);
      this.renderSummary();
    }
  }

  private renderEditor(): void {
    for (const [id, b] of this.tabBtns) {
      b.classList.toggle('active', id === this.tab);
      b.setAttribute('aria-selected', String(id === this.tab));
    }
    const scroll = this.editor.scrollTop;
    this.editor.replaceChildren();
    this.editor.dataset.tab = this.tab;
    if (this.tab === 'bio') this.bioTab();
    else if (this.tab === 'anatomy') this.anatomyTab();
    else if (this.tab === 'traits') this.traitsTab();
    else this.worldTab();
    this.editor.scrollTop = scroll;
  }

  /**
   * Apply an edit. Text/colour fields pass rebuild=false: their 'change' event fires on blur,
   * i.e. on the mousedown of the next click, and rebuilding the editor then would swallow that click.
   */
  private set(change: (d: SpeciesDesign) => void, rebuild = true): void {
    this.notice = '';
    this.remember();
    change(this.design);
    this.refresh(false, rebuild);
  }

  /** Creature look for the current design (pigment uses the previewed home climate). */
  private updateLook(): void {
    const w = this.preview.world;
    const home = w?.bodies.find((b) => b.id === w.homeBodyId);
    this.look = creatureLook(this.design, home?.climate?.tempK ?? null);
    const used = pointsUsed(this.design);
    this.stageInfo.replaceChildren(el('strong', '', this.design.name || 'Adsız tür'), el('span', '', this.design.pointBudget ? `Puan ${used}/${POINT_BUDGET}` : `Puan ${used} (sınırsız)`));
    this.renderMotions();
    this.drawCreature();
    if (this.undoBtn) this.undoBtn.disabled = this.history.length === 0;
  }

  // ------------------------------------------------------------------ tabs
  private bioTab(): void {
    const d = this.design;
    const row = this.group('Ad ve renk');
    const name = document.createElement('input');
    name.value = d.name;
    name.maxLength = 32;
    name.setAttribute('aria-label', 'Tür adı');
    name.addEventListener('change', () => this.set((x) => (x.name = cleanName(name.value)), false));
    row.appendChild(name);
    row.appendChild(diceButton(name, 'species-dice', (v) => this.set((x) => (x.name = v), false)));
    const color = document.createElement('input');
    color.type = 'color';
    color.value = d.color;
    color.setAttribute('aria-label', 'Tür rengi');
    color.addEventListener('change', () => this.set((x) => (x.color = color.value), false));
    row.appendChild(color);

    this.chips(
      'Biyokimya',
      BIOCHEMS.map((b) => ({
        id: b,
        label: BIOCHEM_LABEL[b] + (SPECULATIVE_BIOCHEMS.includes(b) ? ' *' : ''),
        on: d.biochem === b,
        icon: ICON[b],
      })),
      (b) =>
        this.set((x) => {
          x.biochem = b as SpeciesDesign['biochem'];
          if (!BIOCHEM_SOLVENTS[x.biochem].includes(x.solvent)) {
            x.solvent = BIOCHEM_SOLVENTS[x.biochem][0]!;
            this.notice = `Çözücü ${SOLVENT_LABEL[x.solvent]} olarak değişti: önceki seçim bu biyokimyayla uyumsuz.`;
          }
        }),
      '* spekülatif: bilimsel olarak kanıtlanmamış, oyun varsayımı.',
    );
    this.chips(
      'Çözücü (yaşam sıvısı)',
      SOLVENTS.map((s) => {
        const ok = BIOCHEM_SOLVENTS[d.biochem].includes(s);
        const [lo, hi] = SOLVENT_LIQUID_K[s];
        return {
          id: s,
          label: SOLVENT_LABEL[s],
          sub: `${lo - 273}…${hi - 273} °C`,
          on: d.solvent === s,
          disabled: ok ? undefined : `${BIOCHEM_LABEL[d.biochem]} biyokimyayla uyumsuz`,
          icon: ICON[s],
        };
      }),
      (s) => this.set((x) => (x.solvent = s as SpeciesDesign['solvent'])),
      'Çözücü, ana gezegenin sıcaklığını ve denizlerini belirler: yalnızca sıvı kaldığı sıcaklıkta denizlerde birikir; soğuk çözücüler (metan) uzak ve soğuk, su/formamid ılık dünyalar ister.',
    );
    this.chips(
      'Metabolizma',
      METABOLISMS.map((m) => ({
        id: m,
        label: METABOLISM_LABEL[m],
        on: d.metabolism === m,
        disabled: m === 'phototroph' && d.habitat === 'subterranean' ? 'yer altında ışık yok' : undefined,
      })),
      (m) =>
        this.set((x) => {
          x.metabolism = m as SpeciesDesign['metabolism'];
          x.diet = x.metabolism === 'heterotroph' ? (x.diet ?? 'omnivore') : null;
        }),
      'Besin kaynağını belirler (oyun varsayımı).',
    );
    if (d.metabolism === 'heterotroph')
      this.chips(
        'Beslenme',
        DIETS.map((x) => ({ id: x, label: DIET_EFFECTS[x].label, on: d.diet === x })),
        (x) => this.set((y) => (y.diet = x as Diet)),
        DIET_EFFECTS[d.diet ?? 'omnivore'].info,
      );
    this.chips(
      'Yaşam alanı',
      NEW_GAME_HABITATS.map((h) => ({
        id: h,
        label: HABITAT_LABEL[h],
        on: d.habitat === h,
        icon: ICON[h],
      })),
      (h) =>
        this.set((x) => {
          x.habitat = h as SpeciesDesign['habitat'];
          if (x.habitat === 'subterranean' && x.metabolism === 'phototroph') {
            x.metabolism = 'chemotroph';
            this.notice = 'Metabolizma kemosentez oldu: yer altında fotosentez yapılamaz.';
          }
          repairAnatomy(x.anatomy, x.habitat);
        }),
      'Sucul türler denizde, karasal türler karada yaşar ve inşa eder; amfibikler ikisinde de. Yer altı yaşamı her tür için araştırmayla açılır (Yeraltı mühendisliği).',
    );
    this.chips(
      'Yaşam döngüsü',
      LIFECYCLE_CHOICES.map((c) => ({ id: c.id, label: c.label, on: d.lifecycle === c.id })),
      (id) => this.set((x) => (x.lifecycle = id as Lifecycle)),
      LIFECYCLE_CHOICES.find((c) => c.id === d.lifecycle)!.info,
    );
  }

  private anatomyTab(): void {
    const a = this.design.anatomy;
    const lim = PLAN_LIMITS[a.plan];
    const fix = (x: SpeciesDesign) => repairAnatomy(x.anatomy, x.habitat);
    const opt = <T extends string>(list: readonly Choice<T>[], cur: T, allowed?: readonly T[]) =>
      list.filter((o) => !allowed || allowed.includes(o.id)).map((o) => ({ id: o.id, label: `${o.label}${o.cost ? ` (${o.cost > 0 ? '+' : ''}${o.cost})` : ''}${o.cosmetic ? ' · görünüş' : ''}`, on: o.id === cur }));
    this.chips(
      'Gövde planı',
      BODY_PLANS.map((p) => ({ id: p, label: `${PLAN_LIMITS[p].label}${PLAN_LIMITS[p].cost ? ` (+${PLAN_LIMITS[p].cost})` : ''}`, on: p === a.plan, thumb: this.planThumb(p) })),
      (id) => this.set((x) => ((x.anatomy.plan = id as BodyPlan), fix(x))),
      lim.info,
    );
    this.chips('Boyut', opt(SIZE_CHOICES, a.size), (id) => this.set((x) => ((x.anatomy.size = id as Size), fix(x))), SIZE_CHOICES.find((o) => o.id === a.size)!.info);
    this.chips('Baş', opt(HEAD_CHOICES, a.head, lim.heads), (id) => this.set((x) => (x.anatomy.head = id as Head)), HEAD_CHOICES.find((o) => o.id === a.head)!.info);
    this.chips('Duyu', opt(SENSE_CHOICES, a.senses), (id) => this.set((x) => ((x.anatomy.senses = id as Sense), fix(x))), SENSE_CHOICES.find((o) => o.id === a.senses)!.info);
    for (const k of COUNT_SLOTS) {
      this.chips(
        COUNT_LABEL[k],
        lim.counts[k].map((v) => ({ id: String(v), label: String(v), on: v === a[k] })),
        (id) => this.set((x) => ((x.anatomy[k] = Number(id)), fix(x))),
        k === 'wings' ? 'Kanat uçuş sağlar (yalnızca atmosferde); yaşam alanını değiştirmez.' : k === 'fins' ? 'Yüzgeç sıvıda yüzmeyi sağlar; karada yürütmez.' : '',
      );
    }
    this.chips('Tutucu', opt(MANIPULATOR_CHOICES, a.manipulator), (id) => this.set((x) => ((x.anatomy.manipulator = id as Manipulator), fix(x))), MANIPULATOR_CHOICES.find((o) => o.id === a.manipulator)!.info);
    this.chips('Örtü', opt(COVERING_CHOICES, a.covering), (id) => this.set((x) => (x.anatomy.covering = id as Covering)), COVERING_CHOICES.find((o) => o.id === a.covering)!.info);
    this.chips('Kuyruk', opt(TAIL_CHOICES, a.tail, lim.tails), (id) => this.set((x) => ((x.anatomy.tail = id as Tail), fix(x))), TAIL_CHOICES.find((o) => o.id === a.tail)!.info);
    this.chips(
      'Kazıcı uzuv',
      [
        { id: 'no', label: 'Yok', on: !a.digger },
        { id: 'yes', label: 'Var (+1)', on: a.digger },
      ],
      (id) => this.set((x) => (x.anatomy.digger = id === 'yes')),
      'Kazı %30 ucuz.',
    );
  }

  private traitsTab(): void {
    const d = this.design;
    const g = this.group('Puan sistemi');
    const used = pointsUsed(d);
    const toggle = button(d.pointBudget ? `Açık · ${used}/${POINT_BUDGET} puan` : `Kapalı · ${used} puan (dengesiz olabilir)`, () => this.set((x) => (x.pointBudget = !x.pointBudget)));
    toggle.classList.toggle('active', d.pointBudget);
    toggle.dataset.role = 'points';
    g.appendChild(toggle);
    const fantasy = button('Fantastik seçenekler: kapalı', () => undefined);
    fantasy.disabled = true;
    fantasy.title = 'Bu sürümde fantastik seçenek yok (F2-04).';
    g.appendChild(fantasy);
    this.chips(
      `Pasif özellikler (en fazla ${MAX_TRAITS})`,
      TRAITS.map((t) => {
        const on = d.traits.includes(t.id);
        const clash = INCOMPATIBLE_TRAITS.find(([a, b]) => (a === t.id && d.traits.includes(b)) || (b === t.id && d.traits.includes(a)));
        return {
          id: t.id,
          label: `${t.label} (${t.cost > 0 ? '+' : ''}${t.cost})`,
          on,
          disabled: !on && clash ? 'çelişen özellik seçili' : undefined,
          title: t.info,
        };
      }),
      (id) => this.set((x) => (x.traits = x.traits.includes(id) ? x.traits.filter((t) => t !== id) : [...x.traits, id])),
      'Olumsuz özellikler puan kazandırır. Etkiler: ' + effectText(d),
    );
  }

  private worldTab(): void {
    const g = this.group('Tohum (aynı tohum = aynı dünya)');
    const seed = document.createElement('input');
    seed.value = this.seed;
    seed.maxLength = 64;
    seed.setAttribute('aria-label', 'Tohum');
    seed.addEventListener('change', () => {
      this.seed = seed.value.trim() || randomSeed();
      seed.value = this.seed;
      this.refresh(false, false);
    });
    g.appendChild(seed);
    g.appendChild(
      button('🎲', () => {
        this.seed = randomSeed();
        this.refresh();
      }),
    ).setAttribute('aria-label', 'Rastgele tohum');
    this.chips(
      'Yapay zekâ devletleri',
      [0, 1, 2, 3].map((n) => ({
        id: String(n),
        label: String(n),
        on: this.aiStates === n,
      })),
      (n) => {
        this.aiStates = Number(n);
        this.refresh();
      },
      'YZ türleri ve başlangıç gezegenleri tohumdan üretilir; türleri keşfedilene kadar bilinmez. YZ aynı komutlarla ekonomi kurar; ordusu bu sürümde yok.',
    );
    const pg = this.group(`Başlangıç nüfusu (${POPULATION_MIN.toLocaleString('tr-TR')}–${POPULATION_MAX.toLocaleString('tr-TR')})`);
    const pop = document.createElement('input');
    pop.type = 'number';
    pop.min = String(POPULATION_MIN);
    pop.max = String(POPULATION_MAX);
    pop.value = String(this.population);
    pop.setAttribute('aria-label', 'Başlangıç nüfusu');
    pop.addEventListener('change', () => {
      const v = Math.round(Number(pop.value));
      this.population = Number.isFinite(v) ? Math.max(POPULATION_MIN, Math.min(POPULATION_MAX, v)) : this.opts.base.startPopulation;
      // F3.0-01: never change the number silently.
      if (String(this.population) !== pop.value.trim()) this.notice = `Başlangıç nüfusu ${POPULATION_MIN.toLocaleString('tr-TR')}–${POPULATION_MAX.toLocaleString('tr-TR')} aralığında olmalı: ${this.population.toLocaleString('tr-TR')} kullanılacak.`;
      pop.value = String(this.population);
      this.refresh(false, false);
    });
    pg.appendChild(pop);
    this.chips(
      'Nüfus kapsamı',
      [
        { id: 'state', label: 'Devlet başına', on: this.scope === 'state' },
        { id: 'planet', label: 'Gezegen toplamı', on: this.scope === 'planet' },
      ],
      (id) => {
        this.scope = id as WorldConfig['populationScope'];
        this.refresh();
      },
      'Devlet başına: her devlet bu sayıyla başlar. Gezegen toplamı: sayı, aynı gezegende başlayan devletler arasında bölünür; pay 3.000’in altına düşerse başlatılamaz ve neden gösterilir.',
    );
    this.chips(
      'Ana gezegen',
      [
        {
          id: 'fitted',
          label: 'Türüme uygun',
          on: this.homeworld === 'fitted',
        },
        {
          id: 'random',
          label: 'Rastgele uyumlu',
          on: this.homeworld === 'random',
        },
        {
          id: 'challenge',
          label: 'Zorlu (uyumsuz olabilir)',
          on: this.homeworld === 'challenge',
        },
      ],
      (h) => {
        this.homeworld = h as 'fitted' | 'random' | 'challenge';
        this.confirmHostile = false;
        this.refresh();
      },
      'Uygun: yıldız uzaklığı ve sera etkisi türünüze göre seçilir. Rastgele uyumlu: konum ve iklim tohumdan rastgele seçilir ama tür yaşayabilir (yaşanabilirlik ≥ %50). Zorlu: bilinçli seçim; dünya türünüze uymayabilir, özet nedenini söyler.',
    );
    // F4.0-08: architecture language (AI states get a different one) and resource depletion.
    const style = this.architecture ?? defaultStyle(this.design);
    this.chips(
      'Mimari',
      OFFERED_STYLES.map((a) => ({ id: a, label: `${familyOf(a).name}${!this.architecture && a === style ? ' (önerilen)' : ''}`, on: a === style })),
      (id) => {
        this.architecture = id as ArchStyle;
        this.refresh();
      },
      `${familyOf(style).name}: ${familyOf(style).text}. Binaların biçimi ve yapım/hasar görünümü bu aileye göre çizilir; YZ devletleri yaşam alanlarına uygun bir aile kullanır. Önerilen, türün kimyası/yaşam alanından gelir.`,
    );
    this.abundance();
    this.chips(
      'Yatak tükenmesi',
      [
        { id: 'finite', label: 'Sonlu', on: this.depletion === 'finite' },
        { id: 'long', label: 'Uzun ömürlü', on: this.depletion === 'long' },
        { id: 'infinite', label: 'Sonsuz', on: this.depletion === 'infinite' },
      ],
      (id) => {
        this.depletion = id as Depletion;
        this.refresh();
      },
      'Sonlu: kazılan her ton yataktan düşer (önerilen). Uzun ömürlü: yatak 4 kat yavaş tükenir. Sonsuz: yataklar hiç bitmez (rahat oyun). Nadir kaynaklar F5’e kadar kilitli.',
    );
    // F6.0-01: vehicle production style (separate from chemistry, habitat and society).
    const fuelSolvent = !!FLUID_SPEC[this.design.solvent as Fluid]?.fuel;
    this.chips(
      'Üretim ve mimari',
      [
        { id: 'mechanical', label: 'Mekanik', on: this.vehicleStyle === 'mechanical' },
        { id: 'biological', label: 'Biyo-organik', on: this.vehicleStyle === 'biological' },
      ],
      (id) => {
        this.vehicleStyle = id as VehicleStyle;
        this.refresh();
      },
      `${this.vehicleStyle === 'mechanical' ? 'Yapılar makine gibi kurulur: panel, kafes, sondaj kulesi, reaktör.' : 'Yapılar büyütülür: kabuk, zar, damar, kök sondajı, enerji kesesi.'} Yapı işlevleri ve ekonomi iki seçimde aynıdır. Araçlar — ${styleSummary(this.vehicleStyle)} Bu seçim kimya/yaşam alanı/toplum seçiminden bağımsızdır; araçlar "Yerel taşıtlar" araştırmasıyla açılır.${this.vehicleStyle === 'mechanical' ? (fuelSolvent ? ` Türünüzün çözücüsü (${this.design.solvent}) yakıt olarak da yanar: çözücü motoru kullanılabilir (yaşam payı ayrılır).` : ` Türünüzün çözücüsü (${this.design.solvent}) yanmaz: batarya veya sentetik yakıt gerekir.`) : ' Biyo-organik araçlar Biyokütle prensibi araştırmasını da ister.'}`,
    );
    this.chips(
      'Başlangıç haritası',
      [
        { id: 'region', label: 'Başlangıç bölgesi (önerilen)', on: this.mapKnowledge === 'region' },
        { id: 'partial', label: 'Kısmen haritalanmış', on: this.mapKnowledge === 'partial' },
        { id: 'surface', label: 'Tüm kaba yüzey', on: this.mapKnowledge === 'surface' },
      ],
      (id) => {
        this.mapKnowledge = id as MapKnowledge;
        this.refresh();
      },
      'Harita yalnız kaba coğrafyadır (yükselti, kara/sıvı). Kaynaklar, deniz tabanı derinliği, yeraltı, yaşam ve diğer devletler ancak keşif ve analizle bilinir. Başlangıç bölgeniz her profilde keşfedilmiş ve analiz edilmiştir.',
    );
    this.templates();
  }

  /** KOMPLEKS-2.1: a stepped scale; it says what the setting does, never what lies in the ground. */
  private abundance(): void {
    const row = this.group('Gezegen · Maden bolluğu');
    row.classList.add('pg-scale');
    row.dataset.role = 'abundance';
    const out = el('output', 'pg-scale-v');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(ABUNDANCE_MIN);
    input.max = String(ABUNDANCE_MAX);
    input.step = String(ABUNDANCE_STEP);
    input.setAttribute('aria-label', 'Maden bolluğu (yüzde)');
    const less = button('−', () => put(this.mineralAbundance - ABUNDANCE_STEP));
    const more = button('+', () => put(this.mineralAbundance + ABUNDANCE_STEP));
    less.setAttribute('aria-label', 'Maden bolluğunu azalt');
    more.setAttribute('aria-label', 'Maden bolluğunu artır');
    const show = () => {
      const a = this.mineralAbundance;
      const word = a < 75 ? 'kıt' : a < 100 ? 'az' : a === 100 ? 'normal' : a < 175 ? 'bol' : 'çok bol';
      input.value = String(a);
      input.setAttribute('aria-valuetext', `%${a}, ${word}`);
      out.textContent = `%${a} · ${word}`;
      less.disabled = a <= ABUNDANCE_MIN;
      more.disabled = a >= ABUNDANCE_MAX;
    };
    const put = (v: number) => {
      this.mineralAbundance = Math.max(ABUNDANCE_MIN, Math.min(ABUNDANCE_MAX, v));
      show();
      this.refresh(false, false);
    };
    input.addEventListener('input', () => put(Number(input.value)));
    show();
    row.append(less, input, more, out);
    row.parentElement!.appendChild(el('p', 'hint', 'Yalnız başlangıç gezegeninizdeki toplam çıkarılabilir rezervi değiştirir: yatakların boyu ve biraz da sayısı. Yüzeyin maden kaplı oranı, üretim hızı veya tükenme hızı değildir. Yalnız ◆ sonlu yatakları etkiler; ∞ çevresel ve ↻ yenilenebilir kaynaklar gezegenin kendisinden gelir ve değişmez. En düşük ayarda da ilk üretim zinciri vardır.'));
  }

  private tplName: string | null = null;

  private templates(): void {
    const g = this.group('Tür şablonları (yalnızca bu cihazda)');
    const name = document.createElement('input');
    name.placeholder = 'Şablon adı';
    name.maxLength = 32;
    // The typed or diced name survives re-renders (F3.0-07); templates are their own namespace.
    name.value = this.tplName ?? this.design.name;
    name.setAttribute('aria-label', 'Şablon adı');
    name.addEventListener('input', () => (this.tplName = name.value));
    g.appendChild(name);
    g.appendChild(diceButton(name, 'template-dice', (v) => (this.tplName = v)));
    const save = button('Kaydet', () => {
      try {
        const existing = listTemplates(this.opts.store).find((t) => normalizeName(t) === normalizeName(name.value) && t !== cleanName(name.value));
        saveTemplate(this.opts.store, cleanName(name.value), this.design);
        this.notice = `Şablon kaydedildi: ${cleanName(name.value)}${existing ? ` (uyarı: benzer adlı şablon "${existing}" da var)` : ''}`;
      } catch (e) {
        this.notice = `Kaydedilemedi: ${(e as Error).message}`;
      }
      this.refresh();
    });
    save.dataset.role = 'template-save';
    g.appendChild(save);
    const list = el('div', 'pg-tpl');
    for (const t of listTemplates(this.opts.store)) {
      const row = el('div', 'pg-tpl-row');
      row.appendChild(el('span', '', t));
      const load = button('Yükle', () => {
        try {
          const nd = newGameDesign(loadTemplate(this.opts.store, t));
          this.design = nd.design;
          if (nd.changed) repairAnatomy(this.design.anatomy, this.design.habitat);
          this.notice = nd.changed ? `Şablon yüklendi: ${t}. Yer altı artık başlangıç yaşam alanı değil: karasal yapıldı (yeraltı araştırmayla açılır).` : `Şablon yüklendi: ${t}`;
        } catch (e) {
          this.notice = `Şablon bozuk, yüklenmedi: ${short((e as Error).message)}`;
        }
        this.refresh();
      });
      load.dataset.role = 'template-load';
      load.dataset.name = t;
      row.appendChild(load);
      row
        .appendChild(
          button('Sil', () => {
            deleteTemplate(this.opts.store, t);
            this.notice = `Şablon silindi: ${t}`;
            this.refresh();
          }),
        )
        .setAttribute('aria-label', `${t} şablonunu sil`);
      list.appendChild(row);
    }
    if (!list.childElementCount) list.appendChild(el('p', 'hint', 'Kayıtlı şablon yok.'));
    g.appendChild(list);
  }

  // ------------------------------------------------------------------ widgets
  private group(title: string): HTMLElement {
    const g = el('div', 'pg-group');
    g.appendChild(el('h4', '', title));
    const row = el('div', 'pg-row');
    g.appendChild(row);
    this.editor.appendChild(g);
    return row;
  }

  private chips(
    title: string,
    items: {
      id: string;
      label: string;
      on: boolean;
      disabled?: string | undefined;
      title?: string;
      icon?: string | undefined;
      sub?: string;
      thumb?: HTMLCanvasElement | undefined;
    }[],
    pickFn: (id: string) => void,
    hint = '',
  ): void {
    const row = this.group(title);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', title);
    if (items.some((it) => it.icon || it.thumb)) row.classList.add('cards');
    for (const it of items) {
      const b = button(it.label, () => pickFn(it.id));
      if (it.icon || it.thumb || it.sub) {
        b.textContent = '';
        if (it.thumb) b.appendChild(it.thumb);
        else if (it.icon) {
          const ic = el('span', 'pg-ic');
          ic.innerHTML = it.icon;
          ic.setAttribute('aria-hidden', 'true');
          b.appendChild(ic);
        }
        b.appendChild(el('span', 'pg-card-l', it.label));
        if (it.sub) b.appendChild(el('span', 'pg-card-s', it.sub));
      }
      b.dataset.id = it.id;
      b.setAttribute('aria-pressed', String(it.on));
      b.classList.toggle('active', it.on);
      if (it.disabled) {
        b.disabled = true;
        b.title = it.disabled;
      } else if (it.title) b.title = it.title;
      row.appendChild(b);
    }
    if (hint) row.parentElement!.appendChild(el('p', 'hint', hint));
  }

  /** Small rendered thumbnail of the current design with another body plan. */
  private planThumb(plan: BodyPlan): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.className = 'pg-thumb';
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    c.width = Math.round(64 * dpr);
    c.height = Math.round(40 * dpr);
    const x = structuredClone(this.design);
    x.anatomy.plan = plan;
    repairAnatomy(x.anatomy, x.habitat);
    const lim = PLAN_LIMITS[plan];
    for (const k of COUNT_SLOTS) if (!lim.counts[k].includes(x.anatomy[k])) x.anatomy[k] = lim.counts[k].find((v) => v > 0) ?? 0;
    const L = creatureLook(x);
    const ctx = c.getContext('2d');
    if (ctx) drawCreature(ctx, L, { x: c.width / 2, y: c.height * 0.92, scale: fitScale(L, c.width * 0.9, c.height * 0.86), yaw: 0.5, motion: 'idle', phase: 0.4, lod: 'simple', shadow: false });
    return c;
  }

  // ------------------------------------------------------------------ preview
  updatePreview(): void {
    const cfg = this.config();
    this.previewKey = JSON.stringify(cfg);
    const errs = validateConfig(cfg);
    if (errs.length) {
      this.preview = { world: null, error: null };
    } else {
      try {
        this.preview = { world: createWorld(cfg), error: null };
      } catch (e) {
        this.preview = {
          world: null,
          error: e instanceof StartGenerationError ? e.message : `Dünya üretilemedi: ${(e as Error).message}`,
        };
      }
    }
    this.drawPlanet();
    this.renderSummary();
    this.updateLook();
  }

  private drawPlanet(): void {
    const css = this.canvas.clientWidth || 120;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const px = Math.max(48, Math.min(192, Math.round(css * dpr)));
    if (this.canvas.width !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, px, px);
    const w = this.preview.world;
    if (!w) return;
    const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
    const size = Math.round(px * 0.8);
    const m = terrainModel(home, w.config.seed, starDistanceAu(home, w.bodies), true, knownEnv(home, w, w.states[0]!.id));
    const data = new Uint8ClampedArray(size * size * 4);
    rasterize(m, size, 0, size, data);
    const off = Math.round((px - size) / 2);
    ctx.putImageData(new ImageData(data, size, size), off, off);
    // Spin arrow: an arc around the planet in the rotation direction (screen y down).
    const c = px / 2;
    const r = size / 2 + px * 0.06;
    const a0 = -2.2;
    const a1 = -0.9;
    const cw = home.spin === 1;
    ctx.strokeStyle = '#ffd166';
    ctx.fillStyle = '#ffd166';
    ctx.lineWidth = Math.max(1.5, px / 60);
    ctx.beginPath();
    ctx.arc(c, c, r, a0, a1);
    ctx.stroke();
    const tipA = cw ? a1 : a0;
    const tx = c + r * Math.cos(tipA);
    const ty = c + r * Math.sin(tipA);
    const dir = cw ? 1 : -1;
    const tangent = tipA + (dir * Math.PI) / 2;
    const s = px * 0.05;
    ctx.beginPath();
    ctx.moveTo(tx + s * Math.cos(tangent), ty + s * Math.sin(tangent));
    ctx.lineTo(tx + s * 0.8 * Math.cos(tangent + 2.4), ty + s * 0.8 * Math.sin(tangent + 2.4));
    ctx.lineTo(tx + s * 0.8 * Math.cos(tangent - 2.4), ty + s * 0.8 * Math.sin(tangent - 2.4));
    ctx.closePath();
    ctx.fill();
  }

  private renderSummary(): void {
    this.summaryDetailsOpen = this.summary.querySelector<HTMLDetailsElement>('.pg-more')?.open ?? this.summaryDetailsOpen;
    const out: HTMLElement[] = [];
    const p = (text: string, cls = '', role = '', into: HTMLElement[] = out) => {
      const e = el('p', cls, text);
      if (role) e.dataset.role = role;
      into.push(e);
    };
    const v = validateSpecies(this.design);
    if (this.notice) p(this.notice, 'notice', 'notice');
    for (const e of v.errors) p(`✖ ${e}`, 'err', 'error');
    const current = this.previewKey === JSON.stringify(this.config());
    const w = current ? this.preview.world : null;
    const error = current ? this.preview.error : null;
    let hostile = false;
    if (!current) p('Başlangıç hesaplanıyor…', 'small', 'start-pending');
    if (error) p(`✖ ${error}`, 'err', 'start-error');
    else if (w && !v.errors.length) {
      const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
      const a = assess(this.design, home, home.climate);
      hostile = a.blocking.length > 0;
      const stats = el('dl', 'pg-stats');
      const stat = (k: string, val: string, role: string, title = '') => {
        const dt = el('dt', '', k);
        const dd = el('dd', '', val);
        dd.dataset.role = role;
        if (title) dd.title = title;
        stats.append(dt, dd);
      };
      const c = home.climate!;
      for (const b of a.blocking) p(`✖ ${b}`, 'err', 'blocking');
      if (hostile && this.homeworld === 'challenge') p('Zorlu başlangıç: bu dünyada türünüz yaşayamaz. Başlatmak için uyarıyı onaylayın.', 'err', 'challenge');
      else if (hostile) p('Bu ana gezegen türünüzle uyumsuz. Tasarımı değiştirin veya bilinçli olarak “Zorlu” seçin.', 'err', 'challenge');
      const starter = w.states[0]!;
      const col = homeColony(w, starter);
      const f = col ? colonyFlows(w, starter, col) : null;
      const fmt = (n: number) => n.toLocaleString('tr-TR');
      const style = this.vehicleStyle === 'biological' ? 'Biyo-organik' : 'Mekanik';
      p(this.design.name, 'big', 'start-species');
      p(`${BIOCHEM_LABEL[this.design.biochem]} · ${SOLVENT_LABEL[this.design.solvent]} · ${HABITAT_LABEL[this.design.habitat]} · ${style}`, 'small', 'start-profile');
      const pop = f ? `${fmt(f.population)} kişi${f.population !== this.population ? ` · seçim ${fmt(this.population)}` : ''}` : `${fmt(this.population)} seçildi`;
      stat('Nüfus', pop, 'start-population');
      stat('Uyum', `%${a.habitability} · ${a.difficulty}`, 'habitability');
      if (col && f) {
        stat('Yerel stok', `${fmt(col.food)} tayın · ${fmt(col.liquid)} t ${SOLVENT_LABEL[this.design.solvent].toLocaleLowerCase('tr-TR')}`, 'start-stock');
        stat('İşgücü', `${fmt(f.workforce)} kişi · ${fmt(f.buildCrew)} inşa`, 'start-workers');
        const grid = gridHour(w, home, starter, col, w.tick, false, f.staffing, f.powerStaff);
        const served = grid.components.reduce((sum, part) => sum + part.servedKw, 0);
        const need = grid.components.reduce((sum, part) => sum + part.demandKw, 0);
        stat('İlk şebeke', `≈${fmt(served)}/${fmt(need)} kW${grid.unconnected.length ? ` · ${grid.unconnected.length} bağlantısız karo` : ''}`, 'start-power', 'Başlangıç saati planı: şebekeye bağlı talep, sağlanan güç. Henüz gerçekleşen üretim yok.');
      }
      // F3.0-05: strongest real advantages and costs (max 3 + 3, from the simulation's own tables).
      const id = strategicIdentity(this.design, home);
      const more: HTMLElement[] = [];
      const list = (title: string, items: readonly IdentityTrait[], role: string, cls: string) => {
        if (!items.length) return;
        const box = el('div', `pg-identity ${cls}`);
        box.dataset.role = role;
        box.appendChild(el('strong', '', title));
        const ul = el('ul');
        for (const t of items) {
          const li = el('li', '', t.text);
          li.title = `Kaynak: ${t.source}`;
          li.dataset.key = t.key;
          ul.appendChild(li);
        }
        box.appendChild(ul);
        more.push(box);
      };
      list('Güçlü yönler', id.strengths, 'strengths', 'good');
      list('Zayıf yönler', id.weaknesses, 'weaknesses', 'bad');
      // BİLİM-2 (KI-0080): a start that cannot feed itself is still the player's to choose, but never without being told.
      const work = hostile ? 0 : foodLabour(this.design, home);
      if (work > 1000) p(`Açlık: bu dünyada herkesi doyurmak işgücünün ${(work / 1000).toFixed(1).replace('.', ',')} katını ister; nüfus giderek azalır. Başka bir çözücü, beslenme biçimi veya tohum deneyin.`, 'err', 'starving');
      else if (work > FOOD_LABOUR_MAX) p(`Besin zor: işgücünün yaklaşık %${Math.round(work / 10)} kadarı yalnız besin için çalışır.`, 'small', 'food-hard');
      out.push(stats);
      const [lo, hi] = comfortBand(this.design);
      p(`${climateText(c, knownEnv(home, w, w.states[0]!.id)!)} · rahat aralık ${lo - 273}…${hi - 273} °C`, 'small', 'climate', more);
      p(`Dönüş: ${spinLabel(home)} (${(home.rotationPeriodS / 3600).toFixed(1)} sa). Gündüz/gece, sektörler, binalar ve birimler bu yönde döner; yön tohumdan gelir.`, 'small', 'spin', more);
      p(`Besin: ${a.food} · ${a.foodSources.join(', ') || '—'}`, 'small', 'food', more);
      p(`Yerçekimi ≈${(home.radiusKm / 6371).toFixed(1).replace('.', ',')} g · yarıçap ve Dünya yoğunluğu varsayımı`, 'small', 'gravity', more);
      for (const r of a.risks) p(`⚠ ${r}`, 'warn', 'risk', more);
      const det = document.createElement('details');
      det.className = 'pg-more';
      det.open = this.summaryDetailsOpen;
      det.appendChild(el('summary', '', a.risks.length ? `Ayrıntı ve riskler (${a.risks.length})` : 'Ayrıntı'));
      det.append(...more);
      out.push(det);
    }
    for (const x of v.warnings) p(`⚠ ${x}`, 'warn', 'warning');
    const scroll = this.summary.scrollTop;
    this.summary.replaceChildren(...out);
    this.summary.scrollTop = scroll;
    // F4.0-01 (KI-0030): an incompatible homeworld starts only as an explicit challenge.
    const blocked = v.errors.length > 0 || !!error || !w || (hostile && this.homeworld !== 'challenge');
    this.startBtn.disabled = blocked;
    this.startBtn.textContent = hostile ? (this.confirmHostile ? 'Yine de başlat ▶' : 'Başlat (uyarı)') : 'Başlat';
    this.startBtn.title = blocked ? (!current ? 'Başlangıç hesaplanıyor' : hostile && this.homeworld !== 'challenge' ? 'Uyumsuz ana gezegen: yalnızca "Zorlu" seçeneğiyle başlar' : 'Önce özetteki hataları düzeltin') : '';
    this.hostile = hostile;
  }

  private hostile = false;

  start(): void {
    if (this.startBtn.disabled) return;
    if (this.hostile && !this.confirmHostile) {
      this.confirmHostile = true;
      this.startBtn.textContent = 'Yine de başlat ▶';
      return;
    }
    const cfg = this.config();
    this.close();
    this.opts.onStart(cfg);
  }
}

function short(t: string, n = 110): string {
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

function effectText(d: SpeciesDesign): string {
  const e = speciesEffects(d);
  const pct = (v: number) => `${v >= 1000 ? '+' : ''}${((v - 1000) / 10).toFixed(0)}%`;
  return `hız ${pct(e.mobility)}, çarpma kaybı ${e.resilience ? `${e.resilience > 0 ? '−' : '+'}${Math.abs(e.resilience / 10)}%` : '±0%'}, inşa maliyeti ${pct(e.buildCost)}, sıcaklık toleransı ${e.toleranceK >= 0 ? '+' : ''}${e.toleranceK} K, besin ihtiyacı ${pct(e.foodNeed)}.`;
}

function randomSeed(): string {
  return Math.floor(Math.random() * 36 ** 6)
    .toString(36)
    .padStart(6, '0');
}

/**
 * Dice next to a name field (F3.0-07): a new pronounceable name from the UI's
 * own randomness (never the world seed). It never takes focus, so touching it
 * does not open the on-screen keyboard; the field stays editable by hand.
 */
function diceButton(input: HTMLInputElement, role: string, apply: (name: string) => void): HTMLButtonElement {
  const b = button('🎲', () => {
    const v = generateName(Math.random);
    input.value = v;
    apply(v);
  });
  b.className = 'pg-dice';
  b.dataset.role = role;
  b.setAttribute('aria-label', 'Rastgele ad üret');
  b.title = 'Rastgele ad (klavye açılmaz)';
  // Cancelling pointerdown/mousedown keeps focus (and the keyboard) where it is; touchstart is left alone so the tap still clicks.
  for (const ev of ['pointerdown', 'mousedown'] as const) b.addEventListener(ev, (e) => e.preventDefault());
  return b;
}

function el(tag: string, cls = '', text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(label: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}
