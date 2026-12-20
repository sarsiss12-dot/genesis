/**
 * Pregame species creator and homeworld preview (F2.0-07, GEN-START-01).
 * Presentation only: it edits a SpeciesDesign plus a few world options and
 * previews the exact world the game will start with (same config, same
 * deterministic generator). Problems are explained, never silently blocked:
 * an invalid design cannot start (the editor says why), a hostile homeworld
 * asks for confirmation, a failed start generation is shown as an error.
 */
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
  HABITATS,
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
  type SpeciesDesign,
} from '../sim/species';
import { repairAnatomy, StartGenerationError } from '../sim/startgen';
import type { GameState, WorldConfig } from '../sim/types';
import { createWorld, validateConfig } from '../sim/worldgen';
import { POPULATION_MAX, POPULATION_MIN } from '../sim/constants';
import { deleteTemplate, listTemplates, loadTemplate, saveTemplate, type KeyValueStore } from '../persist/speciesTemplate';
import { knownEnv } from './planetArt';
import { rasterize, starDistanceAu, terrainModel } from './terrain';
import { climateText, spinLabel } from './game';

export type PregameTab = 'bio' | 'anatomy' | 'traits' | 'world';
const TABS: readonly [PregameTab, string][] = [
  ['bio', 'Biyoloji'],
  ['anatomy', 'Anatomi'],
  ['traits', 'Özellikler'],
  ['world', 'Dünya'],
];

export interface PregameOptions {
  /** World settings other than the pregame choices (stars, planets, meteors...). */
  base: WorldConfig;
  store: KeyValueStore;
  /** Called once with the chosen config. */
  onStart: (config: WorldConfig) => void;
  /** Optional: continue the quick save instead (shown only when one exists). */
  onLoadSave?: () => void;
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
    homeworld: 'fitted' | 'random';
  },
): WorldConfig {
  return {
    ...base,
    seed: opts.seed,
    stateCount: 1 + opts.aiStates,
    startPopulation: opts.population,
    species: structuredClone(design),
    homeworld: opts.homeworld,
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
  homeworld: 'fitted' | 'random' = 'fitted';
  tab: PregameTab = 'bio';
  preview: Preview = { world: null, error: null };
  private confirmHostile = false;
  private notice = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private editor!: HTMLElement;
  private summary!: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private startBtn!: HTMLButtonElement;
  private tabBtns = new Map<PregameTab, HTMLButtonElement>();

  constructor(
    parent: HTMLElement,
    private opts: PregameOptions,
  ) {
    this.seed = opts.base.seed === 'genesis' ? randomSeed() : opts.base.seed;
    this.population = opts.base.startPopulation;
    this.root = el('div', 'pregame');
    this.root.id = 'pregame';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Yeni oyun: tür ve ana gezegen');
    parent.appendChild(this.root);
    this.build();
    this.refresh(true);
  }

  config(): WorldConfig {
    return pregameConfig(this.opts.base, this.design, {
      seed: this.seed,
      aiStates: this.aiStates,
      population: this.population,
      homeworld: this.homeworld,
    });
  }

  close(): void {
    clearTimeout(this.timer);
    this.root.remove();
  }

  // ------------------------------------------------------------------ layout
  private build(): void {
    const head = el('header', 'pg-head');
    head.appendChild(el('h2', '', 'GENESIS · Türünü ve ana gezegenini oluştur'));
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
    this.root.appendChild(head);
    const body = el('div', 'pg-body');
    this.editor = el('section', 'pg-editor');
    this.editor.setAttribute('role', 'tabpanel');
    body.appendChild(this.editor);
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
    if (this.opts.onLoadSave) {
      const load = button('📂 Kayıtlı oyun', () => {
        this.close();
        this.opts.onLoadSave!();
      });
      load.dataset.role = 'load-save';
      actions.appendChild(load);
    }
    this.startBtn = button('Başlat ▶', () => this.start());
    this.startBtn.dataset.role = 'start';
    this.startBtn.className = 'primary';
    actions.appendChild(this.startBtn);
    side.appendChild(actions);
    body.appendChild(side);
    this.root.appendChild(body);
  }

  setTab(t: PregameTab): void {
    this.tab = t;
    this.renderEditor();
  }

  /** Re-render the editor; preview regeneration is debounced. */
  private refresh(immediate = false): void {
    this.confirmHostile = false;
    this.renderEditor();
    clearTimeout(this.timer);
    if (immediate) this.updatePreview();
    else this.timer = setTimeout(() => this.updatePreview(), 120);
    this.renderSummary();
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

  private set(change: (d: SpeciesDesign) => void): void {
    this.notice = '';
    change(this.design);
    this.refresh();
  }

  // ------------------------------------------------------------------ tabs
  private bioTab(): void {
    const d = this.design;
    const row = this.group('Ad ve renk');
    const name = document.createElement('input');
    name.value = d.name;
    name.maxLength = 32;
    name.setAttribute('aria-label', 'Tür adı');
    name.addEventListener('change', () => this.set((x) => (x.name = name.value)));
    row.appendChild(name);
    const color = document.createElement('input');
    color.type = 'color';
    color.value = d.color;
    color.setAttribute('aria-label', 'Tür rengi');
    color.addEventListener('change', () => this.set((x) => (x.color = color.value)));
    row.appendChild(color);

    this.chips(
      'Biyokimya',
      BIOCHEMS.map((b) => ({
        id: b,
        label: BIOCHEM_LABEL[b] + (SPECULATIVE_BIOCHEMS.includes(b) ? ' *' : ''),
        on: d.biochem === b,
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
          label: `${SOLVENT_LABEL[s]} (${lo}–${hi} K)`,
          on: d.solvent === s,
          disabled: ok ? undefined : `${BIOCHEM_LABEL[d.biochem]} biyokimyayla uyumsuz`,
        };
      }),
      (s) => this.set((x) => (x.solvent = s as SpeciesDesign['solvent'])),
      'Çözücü, ana gezegenin sıcaklığını ve denizlerinin sıvısını belirler.',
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
      'Besin kaynağını belirler (oyun varsayımı, DEC-0021).',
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
      HABITATS.map((h) => ({
        id: h,
        label: HABITAT_LABEL[h],
        on: d.habitat === h,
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
      'Sucul türler denizde, karasal türler karada yaşar ve inşa eder; amfibikler ikisinde de.',
    );
  }

  private anatomyTab(): void {
    const a = this.design.anatomy;
    const lim = PLAN_LIMITS[a.plan];
    const fix = (x: SpeciesDesign) => repairAnatomy(x.anatomy, x.habitat);
    const opt = <T extends string>(list: readonly Choice<T>[], cur: T, allowed?: readonly T[]) =>
      list.filter((o) => !allowed || allowed.includes(o.id)).map((o) => ({ id: o.id, label: `${o.label}${o.cost ? ` (${o.cost > 0 ? '+' : ''}${o.cost})` : ''}${o.cosmetic ? ' ·görünüş' : ''}`, on: o.id === cur }));
    this.chips(
      'Gövde planı',
      BODY_PLANS.map((p) => ({ id: p, label: `${PLAN_LIMITS[p].label}${PLAN_LIMITS[p].cost ? ` (+${PLAN_LIMITS[p].cost})` : ''}`, on: p === a.plan })),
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
      this.refresh();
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
      'YZ türleri ve başlangıç gezegenleri tohumdan üretilir; türleri keşfedilene kadar bilinmez. YZ ekonomisi/ordusu bu sürümde yok.',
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
      this.refresh();
    });
    pg.appendChild(pop);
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
          label: 'Rastgele (zor olabilir)',
          on: this.homeworld === 'random',
        },
      ],
      (h) => {
        this.homeworld = h as 'fitted' | 'random';
        this.refresh();
      },
      'Uygun: yıldız uzaklığı ve sera etkisi türünüze göre seçilir. Rastgele: koşullar uymayabilir; özet nedenini söyler.',
    );
    this.templates();
  }

  private templates(): void {
    const g = this.group('Tür şablonları (yalnızca bu cihazda)');
    const name = document.createElement('input');
    name.placeholder = 'Şablon adı';
    name.maxLength = 32;
    name.value = this.design.name;
    name.setAttribute('aria-label', 'Şablon adı');
    g.appendChild(name);
    const save = button('Kaydet', () => {
      try {
        saveTemplate(this.opts.store, name.value, this.design);
        this.notice = `Şablon kaydedildi: ${name.value.trim()}`;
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
          this.design = loadTemplate(this.opts.store, t);
          this.notice = `Şablon yüklendi: ${t}`;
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
    }[],
    pickFn: (id: string) => void,
    hint = '',
  ): void {
    const row = this.group(title);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', title);
    for (const it of items) {
      const b = button(it.label, () => pickFn(it.id));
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

  // ------------------------------------------------------------------ preview
  updatePreview(): void {
    const cfg = this.config();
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
    const out: HTMLElement[] = [];
    const p = (text: string, cls = '', role = '') => {
      const e = el('p', cls, text);
      if (role) e.dataset.role = role;
      out.push(e);
    };
    const v = validateSpecies(this.design);
    if (this.notice) p(this.notice, 'notice', 'notice');
    for (const e of v.errors) p(`✖ ${e}`, 'err', 'error');
    const w = this.preview.world;
    let hostile = false;
    if (this.preview.error) p(`✖ ${this.preview.error}`, 'err', 'start-error');
    else if (w && !v.errors.length) {
      const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
      const a = assess(this.design, home, home.climate);
      hostile = a.blocking.length > 0;
      p(`Yaşanabilirlik ${a.habitability}/100 · Zorluk: ${a.difficulty}`, 'big', 'habitability');
      p(`Besin: ${a.food} (${a.foodSources.join(', ')})`, '', 'food');
      const [lo, hi] = comfortBand(this.design);
      p(`${climateText(home.climate!, knownEnv(home, w, w.states[0]!.id)!)} · rahat aralık ${lo}–${hi} K`, 'small', 'climate');
      p(`Dönüş: ${spinLabel(home)} (${(home.rotationPeriodS / 3600).toFixed(1)} sa). Gündüz/gece, sektörler, binalar ve birimler bu yönde döner; yön tohumdan gelir.`, 'small', 'spin');
      for (const b of a.blocking) p(`✖ ${b}`, 'err', 'blocking');
      for (const r of a.risks) p(`⚠ ${r}`, 'warn', 'risk');
      if (hostile) p('Bu dünyada türünüz yaşayamaz: nüfus en düşük düzeyde başlar. "Türüme uygun" ana gezegeni seçebilirsiniz.', 'err');
    }
    for (const x of v.warnings) p(`⚠ ${x}`, 'warn', 'warning');
    this.summary.replaceChildren(...out);
    const blocked = v.errors.length > 0 || this.preview.error !== null || !w;
    this.startBtn.disabled = blocked;
    this.startBtn.textContent = hostile ? (this.confirmHostile ? 'Yine de başlat ▶' : 'Başlat ▶ (uyarı)') : 'Başlat ▶';
    this.startBtn.title = blocked ? 'Önce özetteki hataları düzeltin' : '';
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
