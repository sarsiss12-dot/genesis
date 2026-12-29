/**
 * K2-1: the first identification of an element. The simulation's private registry (`found`) is the
 * only source: this module remembers which entries it has already seen for the loaded state, so a
 * reload, a loaded save or a reconnect never celebrates again. Finds of one tick share one card.
 * Presentation only: the clock runs on, the camera stays, and only "Yatağa git" takes a touch.
 */
import { MATERIAL_LABEL } from '../sim/economy';
import { RESOURCE_SYMBOL } from '../sim/knowledge';
import { RESOURCES, type FoundRecord, type GameState, type Id, type Resource } from '../sim/types';
import { RESOURCE_COLOR } from './overlays';

export interface Find extends FoundRecord {
  res: Resource;
}
/** Compounds are resources, not elements: they get an honest title. */
const COMPOUND: readonly Resource[] = ['water', 'silicate', 'phosphate'];
export const NOTICE_MS = 3000;

export function findsOf(state: Pick<GameState, 'states'>, player: Id | null): Find[] {
  const found = state.states.find((s) => s.id === player)?.found ?? {};
  return RESOURCES.filter((r) => found[r]).map((r) => ({ res: r, ...found[r]! }));
}
/** The journal: real discoveries, newest first (start knowledge is not one). */
export const journal = (state: Pick<GameState, 'states'>, player: Id | null): Find[] => findsOf(state, player).filter((f) => f.tick >= 0).sort((a, b) => b.tick - a.tick || RESOURCES.indexOf(a.res) - RESOURCES.indexOf(b.res));

export const dayText = (tick: number): string => `Gün ${Math.floor(tick / 1440) + 1}`;
export const placeText = (state: Pick<GameState, 'bodies'>, f: FoundRecord): string => `${state.bodies.find((b) => b.id === f.bodyId)?.name ?? '?'} · karo ${f.sector} · ${f.layer === 'underground' ? 'yeraltı' : 'yüzey'}`;

/** Which finds are new since the last look, grouped by tick (pure; the class adds the DOM). */
export class FindTracker {
  private seen = new Set<Resource>();
  private of: object | null = null;

  /** `state` object identity marks a loaded or replaced game: what it knows is history, not news. */
  take(state: GameState, player: Id | null): Find[][] {
    const all = findsOf(state, player);
    if (this.of !== state) {
      this.of = state;
      this.seen = new Set(all.map((f) => f.res));
      return [];
    }
    if (all.length === this.seen.size) return [];
    const groups = new Map<number, Find[]>();
    for (const f of all) {
      if (this.seen.has(f.res)) continue;
      this.seen.add(f.res);
      if (f.tick >= 0) groups.set(f.tick, [...(groups.get(f.tick) ?? []), f]);
    }
    return [...groups].sort((a, b) => a[0] - b[0]).map(([, g]) => g);
  }
}

export function elementTile(res: Resource, cls = 'el-tile'): HTMLElement {
  const e = document.createElement('span');
  e.className = cls;
  e.textContent = RESOURCE_SYMBOL[res];
  e.style.setProperty('--el', RESOURCE_COLOR[res]);
  e.title = MATERIAL_LABEL[res];
  return e;
}

/** KOLONİ-1.1: an end of a trip told in the same place, one after the other. */
export interface Tell {
  head: string;
  title: string;
  text: string;
  act: string;
  go: () => void;
}
export const TELL_MS = 9000;

export class DiscoveryNotice {
  private tracker = new FindTracker();
  private queue: (Find[] | Tell)[] = [];
  private box: HTMLElement | null = null;
  private until = 0;
  /** Cards shown since the page opened (tests). */
  shown = 0;

  constructor(private host: { state: GameState; player: Id | null; goTo(f: Find): void }) {}

  /** Called once per drawn frame. */
  update(now: number): void {
    this.queue.push(...this.tracker.take(this.host.state, this.host.player));
    if (this.box) {
      if (now < this.until) return;
      this.box.remove();
      this.box = null;
    }
    const next = this.queue.shift();
    if (next) this.show(next, now);
  }

  tell(t: Tell): void {
    this.queue.push(t);
  }

  private showTell(t: Tell, now: number): void {
    const box = document.createElement('div');
    box.className = 'discovery trip-end';
    box.dataset.role = 'trip-end';
    box.setAttribute('role', 'status');
    const text = box.appendChild(document.createElement('div'));
    text.className = 'dc-text';
    for (const [tag, x] of [['small', t.head], ['strong', t.title], ['span', t.text]] as const) text.appendChild(document.createElement(tag)).textContent = x;
    const go = box.appendChild(document.createElement('button'));
    go.type = 'button';
    go.textContent = t.act;
    go.dataset.role = 'trip-end-go';
    go.setAttribute('aria-label', `${t.act.replace(' ›', '')}: ${t.title}`);
    go.onclick = () => {
      this.until = 0;
      t.go();
    };
    document.body.appendChild(box);
    this.box = box;
    this.until = now + TELL_MS;
  }

  private show(g: Find[] | Tell, now: number): void {
    if (!Array.isArray(g)) return this.showTell(g, now);
    const f = g[0]!;
    const box = document.createElement('div');
    box.className = 'discovery';
    box.dataset.role = 'discovery';
    box.setAttribute('role', 'status');
    const tiles = box.appendChild(document.createElement('div'));
    tiles.className = 'dc-tiles';
    for (const x of g.slice(0, 4)) tiles.appendChild(elementTile(x.res, 'el-tile big'));
    const text = box.appendChild(document.createElement('div'));
    text.className = 'dc-text';
    const line = (tag: string, t: string) => (text.appendChild(document.createElement(tag)).textContent = t);
    const comp = g.every((x) => COMPOUND.includes(x.res));
    line('small', g.length > 1 ? `${g.length} YENİ ${comp ? 'BİLEŞİK' : 'ELEMENT'} KEŞFEDİLDİ` : comp ? 'YENİ BİLEŞİK KEŞFEDİLDİ' : 'YENİ ELEMENT KEŞFEDİLDİ');
    line('strong', g.map((x) => (g.length > 1 ? MATERIAL_LABEL[x.res] : `${MATERIAL_LABEL[x.res]} — ${RESOURCE_SYMBOL[x.res]}`)).join(', '));
    line('span', placeText(this.host.state, f));
    const go = box.appendChild(document.createElement('button'));
    go.textContent = 'Yatağa git';
    go.dataset.role = 'discovery-go';
    go.setAttribute('aria-label', `Yatağa git: ${placeText(this.host.state, f)}`);
    go.onclick = () => {
      this.until = 0;
      this.host.goTo(f);
    };
    document.body.appendChild(box);
    this.box = box;
    this.until = now + NOTICE_MS;
    this.shown++;
  }
}
