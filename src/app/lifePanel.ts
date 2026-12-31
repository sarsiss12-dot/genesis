import { morphChildren } from './morph';
/**
 * Compact "Nüfus / Yaşam" panel (F3.0-08). Small, toggleable, in the existing
 * details-panel style; one colony at a time (colony selector when a state
 * lives on several bodies). Shows the colony ledger (population, change,
 * workforce, housing, stocks with net and days left, health and welfare with
 * their causes), labour controls (automatic / priority / manual), the crisis
 * policy and an ecology summary. Every change goes through a command; the
 * panel only reads state. Not the final HUD design (out of F3.0 scope).
 */
import { hudZoom } from './hud';
import { solventT } from '../sim/hold';
import { colonyFlows, colonyOf, HARVEST_LABEL, JOB_LABEL, unrestRisk, type ColonyFlows } from '../sim/life';
import { ARID_SOIL, faunaCap, floraCapEff } from '../sim/ecology';
import { designOf } from '../sim/speciesRules';
import { SOLVENT_LABEL } from '../sim/species';
import { JOBS, HARVEST_MODES, type Colony, type GameState, type Id, type Job, type JobMap, type PoliticalState } from '../sim/types';
import { fuelWays } from './recipeCard';
import { FLUID_SPEC, fluidLedger, PHASE_LABEL, PROFILE_LABEL } from '../sim/fluids';
import { scienceTip } from '../sim/advice';
import { BOOST_MAX_HOURS, type Envelope } from '../sim/commands';

const SHARE_STEP = 50;

export interface LifePanelHost {
  readonly state: GameState;
  readonly player: Id;
  submit(env: Envelope): void;
}

const fmt = (v: number) => v.toLocaleString('tr-TR');
const kfmt = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : String(v));
/** F6.2-05: short category names for the workforce grid (the full name is the row's tooltip). */
const JOB_SHORT: Record<Job, string> = { food: 'Besin', service: 'Hizmet', mining: 'Maden', industry: 'Sanayi', build: 'İnşa', science: 'Bilim' };
/** Settlements in kits hold parts of a tonne. */
const fine = (v: number) => (Number.isInteger(v) || Math.abs(v) >= 100 ? kfmt(Math.round(v)) : v.toLocaleString('tr-TR', { maximumFractionDigits: 3 }));
const signed = (v: number) => `${v >= 0 ? '+' : ''}${kfmt(v)}`;

/** Days a stock lasts at the current net flow (null when it is not shrinking). */
export function daysLeft(stock: number, netPerHour: number): number | null {
  if (netPerHour >= 0) return null;
  return Math.floor(stock / -netPerHour / 24);
}

export class LifePanel {
  readonly el: HTMLElement;
  private bodyId: Id | null = null;
  private lastHour = -1;
  /** F6.2-05: overview or the workforce tab (6 categories with bars and the ▲●▼ levels in the first viewport). */
  tab: 'overview' | 'work' = 'overview';
  private held = false;
  private sentAt: number | null = null;
  /** Population at the start of the current and previous game day, per body (display only). */
  private dayPop = new Map<Id, { day: number; pop: number; delta: number | null }>();

  constructor(private host: LifePanelHost) {
    this.el = document.createElement('div');
    this.el.id = 'life-panel';
    this.el.className = 'details life-panel hidden';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Nüfus ve yaşam paneli');
    this.el.dataset.role = 'life-panel';
    // Never rebuild under a finger: a replaced button would lose its click.
    this.el.addEventListener('pointerdown', () => (this.held = true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.el.addEventListener(ev, () => (this.held = false));
    document.body.appendChild(this.el);
  }

  get open(): boolean {
    return !this.el.classList.contains('hidden');
  }

  private decisionBack: (() => void) | null = null;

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

  toggle(force?: boolean): void {
    const on = force ?? !this.open;
    this.el.classList.toggle('hidden', !on);
    if (!on) this.decisionBack = null;
    if (on) {
      // On narrow screens the HUD wraps to two rows: open below it, never over the toolbar.
      const hud = document.getElementById('hud')?.getBoundingClientRect();
      this.el.style.top = hud && hud.bottom > 50 * hudZoom() ? `${Math.ceil(hud.bottom / hudZoom()) + 6}px` : '';
      this.render();
    }
  }

  private me(): PoliticalState | undefined {
    return this.host.state.states.find((x) => x.id === this.host.player);
  }

  /** Called from the HUD timer: tracks daily change always, redraws when open and an hour passed. */
  update(force = false): void {
    const me = this.me();
    if (!me?.life) {
      if (this.open) this.toggle(false);
      return;
    }
    const s = this.host.state;
    const day = Math.floor(s.tick / 1440);
    for (const col of me.life.colonies) {
      const pop = s.bodies.find((b) => b.id === col.bodyId)!.sectors.reduce((a, x) => a + (x.owner === me.id ? x.population : 0), 0);
      const prev = this.dayPop.get(col.bodyId);
      if (!prev) this.dayPop.set(col.bodyId, { day, pop, delta: null });
      else if (prev.day !== day) this.dayPop.set(col.bodyId, { day, pop, delta: pop - prev.pop });
    }
    if (!this.open || this.held) return;
    const hour = Math.floor(s.tick / 60);
    // A sent command applies on the next tick: redraw once that tick has run.
    const applied = this.sentAt !== null && s.tick > this.sentAt;
    if (!force && !applied && hour === this.lastHour) return;
    if (applied) this.sentAt = null;
    this.render();
  }

  private send(cmd: Envelope['cmd']): void {
    this.host.submit({ issuer: this.host.player, cmd });
    this.sentAt = this.host.state.tick;
  }

  /** F6.1-01b: rebuild into a detached shell, then patch the live panel in place. */
  render(): void {
    const shell = this.el.cloneNode(false) as HTMLElement;
    try {
      this.build(shell);
    } finally {
      morphChildren(this.el, shell);
    }
  }

  private build(root: HTMLElement): void {
    const me = this.me();
    const s = this.host.state;
    if (!me?.life) return;
    this.lastHour = Math.floor(s.tick / 60);
    const cols = me.life.colonies;
    if (this.bodyId === null || !colonyOf(me, this.bodyId)) this.bodyId = cols[0]?.bodyId ?? null;
    const add = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls?: string, parent: HTMLElement = root) => {
      const e = document.createElement(tag);
      if (text) e.textContent = text;
      if (cls) e.className = cls;
      parent.appendChild(e);
      return e;
    };
    const button = (label: string, aria: string, fn: () => void, parent: HTMLElement, active = false) => {
      const b = add('button', label, active ? 'active' : undefined, parent);
      b.setAttribute('aria-label', aria);
      b.onclick = fn;
      return b;
    };
    const head = add('div', '', 'lp-head');
    add('h3', 'Nüfus / Yaşam', undefined, head);
    button('✕', 'Kapat', () => this.toggle(false), head).className = 'close';
    if (this.decisionBack) button('‹ Geri', 'İnşa kararına dön', () => this.returnToDecision(), head).dataset.role = 'q1-decision-back';
    const tabs = add('span', '', 'lp-tabs', head);
    tabs.dataset.role = 'lp-tabs';
    tabs.setAttribute('role', 'tablist');
    for (const [k, label] of [['overview', 'Genel'], ['work', 'İşgücü']] as const) {
      const b = button(label, `${label} sekmesi`, () => {
        this.tab = k;
        this.render();
        this.el.scrollTop = 0;
      }, tabs, this.tab === k);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(this.tab === k));
      b.dataset.role = `lp-tab-${k}`;
    }
    if (this.bodyId === null) {
      add('p', 'Koloni yok.');
      return;
    }
    if (cols.length > 1) {
      const row = add('div', '', 'lp-row');
      row.dataset.role = 'colony-select';
      for (const c of cols) {
        const name = s.bodies.find((b) => b.id === c.bodyId)?.name ?? `#${c.bodyId}`;
        button(name, `${name} kolonisi`, () => ((this.bodyId = c.bodyId), this.render()), row, c.bodyId === this.bodyId);
      }
    }
    const col = colonyOf(me, this.bodyId)!;
    const f = colonyFlows(s, me, col);
    if (this.tab === 'work') {
      this.jobs(add, button, col, f);
      this.boost(add, button, col);
      return;
    }
    const body = s.bodies.find((b) => b.id === col.bodyId)!;
    const d = designOf(s, me.id);
    const delta = this.dayPop.get(col.bodyId)?.delta;
    const pop = add('p', `${body.name}: ${fmt(f.population)} kişi${delta === null || delta === undefined ? '' : ` (son gün ${signed(delta)})`} · konut ${fmt(f.population)}/${fmt(f.housing)}`);
    pop.dataset.role = 'lp-pop';
    if (f.population >= f.housing) pop.classList.add('warn');
    add('p', `İşgücü ${fmt(f.workforce)} · bağımlı ${fmt(f.dependents)} · boşta ${fmt(f.idle)} · verim %${Math.round(f.efficiency / 10)}`).dataset.role = 'lp-work';
    this.stockLine(add, 'Besin', col.food, f.foodCap, f.foodProd - f.foodUse, f.foodNotes).dataset.role = 'lp-food';
    this.stockLine(add, SOLVENT_LABEL[d.solvent], solventT(col), f.liquidCap, f.liquidProd - f.liquidUse, f.liquidNotes).dataset.role = 'lp-liquid';
    const health = add('p', `Sağlık %${Math.round(col.health / 10)} (tavan %${Math.round(f.healthCeil / 10)})${f.exposure ? ` · iklim zorlaması −${f.exposure}/sa` : ''}`);
    health.dataset.role = 'lp-health';
    if (col.health < 800) health.classList.add('warn');
    const top = [...f.welfareFactors].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 4);
    const risk = unrestRisk(col);
    const welfare = add('p', `İşleyiş/refah %${Math.round(col.welfare / 10)} → %${Math.round(f.welfareTarget / 10)}${risk ? ` · huzursuzluk riski ‰${risk}` : ''} — ${top.map((x) => `${x.label} ${x.delta >= 0 ? '+' : ''}${x.delta}`).join(', ')}`);
    welfare.dataset.role = 'lp-welfare';
    if (col.welfare < 400) welfare.classList.add('warn');
    this.jobs(add, button, col, f);
    this.boost(add, button, col);
    this.fluids(add, button, me, col, f);
    this.crisis(add, button, me);
    this.ecology(add, me, col);
  }

  /** KOLONİ-1.1: whole tonnes as ever; the parts of a tonne a settlement in kits lives on are told as they are. */
  private stockLine(add: (tag: 'p', text?: string, cls?: string) => HTMLElement, label: string, stock: number, cap: number, net: number, notes: readonly string[]): HTMLElement {
    const left = daysLeft(stock, net);
    const e = add('p', `${label} ${fine(stock)}/${fine(cap)} · net ${Number.isInteger(net) ? signed(net) : `${net < 0 ? '-' : '+'}${fine(Math.abs(net))}`}/sa · ${left === null ? (stock >= cap ? 'depo dolu' : 'artıyor') : `${left} gün yeter`}${notes.length ? ` — ${notes.join('; ')}` : ''}`);
    if (net < 0 || (left !== null && left < 3)) e.classList.add('warn');
    return e;
  }

  private jobs(
    add: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string, parent?: HTMLElement) => HTMLElementTagNameMap[K],
    button: (label: string, aria: string, fn: () => void, parent: HTMLElement, active?: boolean) => HTMLButtonElement,
    col: Colony,
    f: ColonyFlows,
  ): void {
    const h4 = add('h4', 'İşgücü dağılımı');
    // F6.1-02: one compact line of the ledger: people, workers, assigned, idle and positions.
    const assigned = JOBS.reduce((a, k) => a + f.jobs[k], 0);
    const positions = JOBS.reduce((a, k) => a + f.demand[k], 0);
    const ledger = add('p', `Nüfus ${fmt(f.population)} · çalışabilir ${fmt(f.workforce)} · atanmış ${fmt(assigned)} · boşta ${fmt(f.idle)} · iş pozisyonu ${fmt(positions)} (boş ${fmt(Math.max(0, positions - assigned))}) · verim %${Math.floor(f.efficiency / 10)}`, 'hint');
    ledger.dataset.role = 'lp-workforce';
    // KOMPLEKS-3.1: laboratories without people: say what it costs and offer the temporary priority; nothing changes by itself.
    const me = this.host.state.states.find((x) => x.life?.colonies.includes(col));
    const tip = me ? scienceTip(this.host.state, me, col, f) : null;
    if (tip) {
      const box = add('div', '', 'lp-row lp-tip');
      box.dataset.role = 'science-tip';
      add('small', tip.text, 'hint', box);
      const cmd = tip.cmd;
      if (cmd) button(tip.label!, tip.text, () => this.send(cmd), box).dataset.role = 'science-tip-go';
    }
    const modes = add('div', '', 'lp-row');
    modes.dataset.role = 'labor-mode';
    const policy = col.labor;
    button('Otomatik', 'İş dağılımı: otomatik', () => this.send({ type: 'setLabor', bodyId: col.bodyId, mode: 'auto' }), modes, policy.mode === 'auto');
    button('Öncelik', 'İş dağılımı: öncelik sırası', () => this.send({ type: 'setLabor', bodyId: col.bodyId, mode: 'priority', priority: [...policy.priority] }), modes, policy.mode === 'priority');
    button('Elle', 'İş dağılımı: elle paylar', () => this.send({ type: 'setLabor', bodyId: col.bodyId, mode: 'manual', shares: { ...policy.shares } }), modes, policy.mode === 'manual');
    const order: readonly Job[] = policy.mode === 'priority' ? policy.priority : JOBS;
    // F6.2-05: the workforce tab lays the six categories out as a 2-column grid (first viewport on phones).
    const grid = this.tab === 'work' ? add('div', '', 'lp-work-grid') : undefined;
    if (grid) grid.dataset.role = 'lp-work-grid';
    order.forEach((j, i) => {
      const row = add('div', '', this.tab === 'work' ? 'lp-job lp-job-work' : 'lp-job', grid);
      row.dataset.job = j;
      const staffed = f.demand[j] ? `%${Math.floor(f.staffing[j] / 10)}` : '—';
      add('span', this.tab === 'work' ? JOB_SHORT[j] : `${JOB_LABEL[j]}: ${fmt(f.jobs[j])}/${fmt(f.demand[j])} (${staffed})`, undefined, row).title = `${JOB_LABEL[j]}: ${fmt(f.jobs[j])}/${fmt(f.demand[j])} (${staffed})`;
      if (this.tab === 'work') {
        // F6.2-05: assigned / positions bar (a shortage shows red).
        const bar = add('span', '', 'lp-bar', row);
        bar.dataset.role = 'lp-bar';
        const pct = f.demand[j] ? Math.min(100, Math.round((f.jobs[j] * 100) / f.demand[j])) : 0;
        bar.style.setProperty('--v', `${pct}%`);
        bar.dataset.pct = f.demand[j] ? `%${pct}` : '—';
        bar.classList.toggle('short', !!f.demand[j] && f.jobs[j] < f.demand[j]);
        bar.title = `${JOB_LABEL[j]}: ${fmt(f.jobs[j])} atanmış / ${fmt(f.demand[j])} pozisyon`;
      }
      if (policy.mode === 'auto') {
        // F6.1-02: high/normal/low level of this category in the automatic allocation (host command).
        const cur = policy.levels?.[j] ?? 'normal';
        for (const [lv, txt, aria] of [['high', '▲', 'yüksek'], ['normal', '●', 'normal'], ['low', '▼', 'düşük']] as const)
          button(txt, `${JOB_LABEL[j]} önceliği: ${aria}`, () => this.send({ type: 'laborLevel', bodyId: col.bodyId, job: j, level: lv }), row, cur === lv);
      }
      if (policy.mode === 'priority' && i > 0) {
        button('↑', `${JOB_LABEL[j]} önceliğini yükselt`, () => {
          const p = [...policy.priority];
          [p[i - 1], p[i]] = [p[i]!, p[i - 1]!];
          this.send({ type: 'setLabor', bodyId: col.bodyId, mode: 'priority', priority: p });
        }, row);
      }
      if (policy.mode === 'manual') {
        const shares = policy.shares;
        const total = JOBS.reduce((a, k) => a + shares[k], 0);
        const set = (v: number) => {
          const next: JobMap = { ...shares, [j]: Math.max(0, Math.min(1000, v)) };
          if (JOBS.reduce((a, k) => a + next[k], 0) <= 1000) this.send({ type: 'setLabor', bodyId: col.bodyId, mode: 'manual', shares: next });
        };
        button('−', `${JOB_LABEL[j]} payını azalt`, () => set(shares[j] - SHARE_STEP), row).disabled = shares[j] <= 0;
        add('span', `‰${shares[j]}`, 'lp-share', row);
        button('+', `${JOB_LABEL[j]} payını artır`, () => set(shares[j] + SHARE_STEP), row).disabled = total + SHARE_STEP > 1000;
      }
    });
    // F6.2-05: in the workforce tab the six rows come first (first viewport); ledger and modes follow.
    if (this.tab === 'work') {
      h4.remove();
      ledger.parentElement?.appendChild(ledger);
      modes.parentElement?.appendChild(modes);
    }
    if (f.laborNotes.length) add('p', f.laborNotes.join('; '), 'warn').dataset.role = 'lp-labor-notes';
  }

  /** F4.1-02 temporary player priority: one job first for some hours, above the auto order (the life-safety minimum stays). */
  private boost(
    add: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string, parent?: HTMLElement) => HTMLElementTagNameMap[K],
    button: (label: string, aria: string, fn: () => void, parent: HTMLElement, active?: boolean) => HTMLButtonElement,
    col: Colony,
  ): void {
    const s = this.host.state;
    const b = col.labor.boost && col.labor.boost.until > s.tick ? col.labor.boost : null;
    const row = add('div', '', 'lp-row');
    row.dataset.role = 'labor-boost';
    add('span', b ? `Geçici öncelik: ${JOB_LABEL[b.job]} (${Math.ceil((b.until - s.tick) / 60)} sa kaldı)` : 'Geçici öncelik (24 sa):', undefined, row);
    for (const j of JOBS) button(JOB_LABEL[j], `${JOB_LABEL[j]} işine 24 saat öncelik ver`, () => this.send({ type: 'boostLabor', bodyId: col.bodyId, job: j, hours: Math.min(24, BOOST_MAX_HOURS) }), row, b?.job === j);
    if (b) button('Kaldır', 'Geçici önceliği kaldır', () => this.send({ type: 'boostLabor', bodyId: col.bodyId, job: null, hours: 1 }), row);
  }

  /** F4.1-03 one physical stock of the life liquid: tanks, class, life/fuel reservations. */
  private fluids(
    add: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string, parent?: HTMLElement) => HTMLElementTagNameMap[K],
    button: (label: string, aria: string, fn: () => void, parent: HTMLElement, active?: boolean) => HTMLButtonElement,
    me: PoliticalState,
    col: Colony,
    f: ColonyFlows,
  ): void {
    const s = this.host.state;
    const body = s.bodies.find((b) => b.id === col.bodyId)!;
    const solvent = designOf(s, me.id).solvent;
    const led = fluidLedger(body, me.id, col, solvent, f);
    const spec = FLUID_SPEC[led.fluid];
    add('h4', `Sıvılar ve tanklar — ${spec.label}`);
    const p = add('p', `Fiziksel stok ${fine(led.physical)}/${fine(led.cap)} t (${PHASE_LABEL[led.phase]}) · ${led.tanks} tank, ${PROFILE_LABEL[led.profile]} ${kfmt(led.tankT)} t${led.tankLostT ? ` · hasar −${kfmt(led.tankLostT)} t` : ''}`);
    p.dataset.role = 'lp-tanks';
    if (led.tankLostT || led.stop) p.classList.add('warn');
    add('p', `Ayrılan: yaşam ${fine(led.reservedLife)} t (1 gün)${spec.fuel ? ` · yakıt ${kfmt(led.reservedFuel)} t` : ''} · serbest ${fine(led.free)} t${led.stop ? ` — ${led.stop}` : ''}`).dataset.role = 'lp-fluid-reserve';
    if (spec.fuel) {
      const row = add('div', '', 'lp-row');
      row.dataset.role = 'fuel-reserve';
      const cur = col.fuelReserve ?? 0;
      const step = Math.max(100, Math.round(f.liquidUse * 24));
      add('span', `Yakıt rezervi hedefi ${kfmt(cur)} t`, undefined, row);
      button('−', 'Yakıt rezervini azalt', () => this.send({ type: 'setFuelReserve', bodyId: col.bodyId, amount: Math.max(0, cur - step) }), row).disabled = cur <= 0;
      button('+', 'Yakıt rezervini artır', () => this.send({ type: 'setFuelReserve', bodyId: col.bodyId, amount: cur + step }), row);
    }
    add('p', `Yakıt üretimi: ${fuelWays(me, designOf(this.host.state, me.id).solvent)}.`, 'hint').dataset.role = 'lp-fuel-lock';
  }

  private crisis(
    add: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string, parent?: HTMLElement) => HTMLElementTagNameMap[K],
    button: (label: string, aria: string, fn: () => void, parent: HTMLElement, active?: boolean) => HTMLButtonElement,
    me: PoliticalState,
  ): void {
    const pol = me.life!.crisis;
    const row = add('div', '', 'lp-row');
    row.dataset.role = 'crisis-policy';
    add('span', 'Kıtlık krizi politikası:', undefined, row);
    button('Önle', 'Kriz politikası: önle (refah bedeli)', () => this.send({ type: 'setCrisisPolicy', policy: 'prevent' }), row, pol === 'prevent');
    button('Doğal seyre bırak', 'Kriz politikası: doğal seyre bırak', () => this.send({ type: 'setCrisisPolicy', policy: 'allow' }), row, pol === 'allow');
  }

  private ecology(add: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string, parent?: HTMLElement) => HTMLElementTagNameMap[K], me: PoliticalState, col: Colony): void {
    const body = this.host.state.bodies.find((b) => b.id === col.bodyId)!;
    let flora = 0;
    let floraCap = 0;
    let fauna = 0;
    let faunaMax = 0;
    let soil = 0;
    let n = 0;
    let degraded = 0;
    const modes = new Map<string, number>();
    for (const sec of body.sectors) {
      if (sec.owner !== me.id) continue;
      n++;
      flora += sec.flora;
      floraCap += floraCapEff(body, sec);
      fauna += sec.fauna;
      faunaMax += faunaCap(body, sec);
      soil += sec.soil;
      if (sec.soil < ARID_SOIL + 300) degraded++;
      const m = col.harvest[String(sec.index)];
      if (m) modes.set(m, (modes.get(m) ?? 0) + 1);
    }
    if (!n) return;
    const pct = (a: number, b: number) => (b ? `%${Math.round((a * 100) / b)}` : '—');
    const special = HARVEST_MODES.filter((m) => modes.has(m)).map((m) => `${HARVEST_LABEL[m].toLowerCase()} ${modes.get(m)}`);
    const e = add('p', `Ekoloji (${n} sektör): bitki örtüsü ${pct(flora, floraCap)} · fauna ${pct(fauna, faunaMax)} · toprak %${Math.round(soil / n / 10)}${degraded ? ` · bozulmuş ${degraded}` : ''}${special.length ? ` · ${special.join(', ')}` : ''} (hasat modu: sektör ayrıntısından)`);
    e.dataset.role = 'lp-ecology';
    if (degraded) e.classList.add('warn');
  }
}
