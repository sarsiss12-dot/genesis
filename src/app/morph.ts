/**
 * F6.1-01b: in-place DOM update for live panels.
 *
 * Panels rebuild their content into a detached element every game hour; `morphChildren`
 * then patches the live element to match it instead of replacing it. Elements that stay
 * (same position and tag, or the same `data-key`) are kept, so scroll containers keep
 * their scrollTop, focused inputs keep focus and text, and a pointer gesture in progress
 * keeps its target. Handlers are set as `on*` properties by the panels and copied over.
 */

const HANDLERS = ['onclick', 'onchange', 'oninput', 'onkeydown', 'onpointerdown', 'onpointermove', 'onpointerup', 'onpointercancel', 'ontouchstart', 'ontouchmove', 'ontouchend', 'onwheel'] as const;

function keyOf(n: Node): string | undefined {
  return n instanceof HTMLElement ? n.dataset.key : undefined;
}

function sameKind(a: Node, b: Node): boolean {
  if (a.nodeType !== b.nodeType) return false;
  if (a instanceof Element && b instanceof Element) return a.tagName === b.tagName && a.tagName !== 'CANVAS';
  return true;
}

function morphNode(live: Node, fresh: Node): void {
  if (!(live instanceof Element) || !(fresh instanceof Element)) {
    if (live.nodeValue !== fresh.nodeValue) live.nodeValue = fresh.nodeValue;
    return;
  }
  for (const a of Array.from(live.attributes)) if (!fresh.hasAttribute(a.name)) live.removeAttribute(a.name);
  for (const a of Array.from(fresh.attributes)) if (live.getAttribute(a.name) !== a.value) live.setAttribute(a.name, a.value);
  const lh = live as unknown as Record<string, unknown>;
  const fh = fresh as unknown as Record<string, unknown>;
  const form = live instanceof HTMLInputElement || live instanceof HTMLSelectElement || live instanceof HTMLTextAreaElement;
  for (const h of HANDLERS) {
    const fn = fh[h] as ((this: Element, ev: Event) => unknown) | null;
    if (!form || typeof fn !== 'function') {
      if (lh[h] !== fn) lh[h] = fn;
      continue;
    }
    // Panel handlers close over the freshly built element (`name.value`): before one runs, the
    // live element's value is copied to it, so the handler reads what the player typed/chose.
    const src = live as HTMLInputElement;
    const dst = fresh as HTMLInputElement;
    lh[h] = function (this: Element, ev: Event) {
      dst.value = src.value;
      if (src instanceof HTMLInputElement) dst.checked = src.checked;
      return fn.call(this, ev);
    };
  }
  const focused = live.ownerDocument.activeElement === live;
  if (live instanceof HTMLInputElement && fresh instanceof HTMLInputElement) {
    // The player's own typing wins while the field has focus.
    if (!focused && live.value !== fresh.value) live.value = fresh.value;
    if (live.checked !== fresh.checked) live.checked = fresh.checked;
    return;
  }
  if (live instanceof HTMLSelectElement && fresh instanceof HTMLSelectElement) {
    morphChildren(live, fresh);
    if (!focused && live.value !== fresh.value) live.value = fresh.value;
    return;
  }
  morphChildren(live, fresh);
}

/** Make `live`'s children equal to `fresh`'s (which are consumed), keeping matching nodes. */
export function morphChildren(live: Element, fresh: Element): void {
  const keyed = new Map<string, Node>();
  for (const c of Array.from(live.childNodes)) {
    const k = keyOf(c);
    if (k !== undefined) keyed.set(k, c);
  }
  let cur: ChildNode | null = live.firstChild;
  for (const f of Array.from(fresh.childNodes)) {
    const k = keyOf(f);
    let match: Node | null = null;
    if (k !== undefined) {
      const m = keyed.get(k);
      if (m && sameKind(m, f)) {
        match = m;
        keyed.delete(k);
      }
    } else if (cur && keyOf(cur) === undefined && sameKind(cur, f)) match = cur;
    if (match) {
      if (match === cur) cur = cur.nextSibling;
      else live.insertBefore(match, cur);
      morphNode(match, f);
    } else live.insertBefore(f, cur);
  }
  while (cur) {
    const next: ChildNode | null = cur.nextSibling;
    cur.remove();
    cur = next;
  }
}

/** Build `el`'s content with `build` (into a detached shell), then patch `el` in place. */
export function morphInto(el: HTMLElement, build: (shell: HTMLElement) => void): void {
  const shell = el.cloneNode(false) as HTMLElement;
  build(shell);
  morphChildren(el, shell);
}
