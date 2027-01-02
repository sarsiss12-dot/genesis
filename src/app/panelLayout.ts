/** HUD geometry in viewport CSS pixels. Presentation-only, independent of camera and save state. */
const AREA_IDS = ['hud', 'modules', 'layers', 'card', 'hud-drop', 'details', 'life-panel', 'economy-panel', 'module-panel', 'perf', 'first-decision', 'target-bar'] as const;
const LEFT_IDS = ['economy-panel', 'life-panel', 'module-panel'] as const;
type PanelId = typeof AREA_IDS[number];
type Area = { x0: number; y0: number; x1: number; y1: number };
type PanelArea = Area & { id: PanelId };

const overlap = (a: Area, b: Area) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Measured geometry, with visibility separate from logical open state and retained DOM/scroll. */
export class PanelLayout {
  private readonly roots = new Map<PanelId, HTMLElement>();
  private readonly focused = new WeakMap<HTMLElement, HTMLElement>();
  private dirty = true;
  private rightFirst = false;
  private areas: readonly PanelArea[] = [];
  private readonly changed = new MutationObserver(() => this.update());
  private readonly resized = new ResizeObserver(() => this.update());

  constructor() {
    for (const id of AREA_IDS) {
      const root = document.getElementById(id);
      if (root) this.track(id, root);
    }
    this.changed.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', () => this.update());
    window.visualViewport?.addEventListener('resize', () => this.update());
  }

  track(id: PanelId, root: HTMLElement): void {
    this.roots.set(id, root);
    this.changed.observe(root, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
    this.resized.observe(root);
    this.dirty = true;
  }

  prefer(right: boolean): void {
    this.rightFirst = right;
    this.update();
  }

  private update(): void {
    this.dirty = true;
    this.read();
  }

  get prefersCard(): boolean {
    return this.rightFirst;
  }

  read(): readonly PanelArea[] {
    if (!this.dirty) return this.areas;
    this.dirty = false;
    const measured: PanelArea[] = [];
    for (const [id, root] of this.roots) {
      if (root.classList.contains('hidden') || root.hidden) continue;
      const r = root.getBoundingClientRect();
      if (r.width && r.height) measured.push({ id, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
    }
    const card = measured.find(a => a.id === 'card');
    const details = measured.find(a => a.id === 'details');
    const left = measured.find(a => LEFT_IDS.some(id => id === a.id));
    const losing = new Set<PanelId>();
    const right = details ?? card;
    if (details && card) losing.add(card.id);
    if (left && right && overlap(left, right)) losing.add(details || this.rightFirst ? left.id : right.id);
    const winner = details ?? (left && !losing.has(left.id) ? left : card);
    for (const id of [...LEFT_IDS, 'card'] as const) {
      if (!losing.has(id)) this.cover(this.roots.get(id), false, winner);
    }
    for (const id of losing) this.cover(this.roots.get(id), true, winner);
    this.areas = measured.filter(a => !losing.has(a.id));
    return this.areas;
  }

  private cover(root: HTMLElement | undefined, covered: boolean, winner: PanelArea | undefined): void {
    if (!root || root.inert === covered) return;
    if (covered && document.activeElement instanceof HTMLElement && root.contains(document.activeElement)) {
      this.focused.set(root, document.activeElement);
      if (winner) this.roots.get(winner.id)?.querySelector<HTMLElement>('.close, button')?.focus({ preventScroll: true });
    }
    root.inert = covered;
    root.toggleAttribute('data-panel-covered', covered);
    if (covered) return;
    const previous = this.focused.get(root);
    this.focused.delete(root);
    if (document.activeElement === document.body && previous?.isConnected && !root.classList.contains('hidden')) previous.focus({ preventScroll: true });
  }
}
