/**
 * Fullscreen control (F1.0-01) with feature detection, prefixed fallbacks and
 * honest results: success is reported only when the browser actually entered
 * fullscreen. Written against a minimal document interface so it is testable
 * without a DOM.
 */
export interface FsElement {
  requestFullscreen?: (opts?: { navigationUI?: 'auto' | 'hide' | 'show' }) => Promise<void>;
  webkitRequestFullscreen?: () => void;
}

export interface FsDocument {
  fullscreenEnabled?: boolean | undefined;
  webkitFullscreenEnabled?: boolean | undefined;
  fullscreenElement?: unknown;
  webkitFullscreenElement?: unknown;
  exitFullscreen?: () => Promise<void>;
  webkitExitFullscreen?: () => void;
}

export type FsSupport = 'standard' | 'webkit' | 'none';

export type FsResult =
  | { ok: true; state: 'entered' | 'exited' }
  | { ok: false; reason: 'unsupported' | 'denied' | 'timeout'; detail?: string };

export function fullscreenSupport(doc: FsDocument, el: FsElement): FsSupport {
  if (doc.fullscreenEnabled && typeof el.requestFullscreen === 'function') return 'standard';
  if (doc.webkitFullscreenEnabled && typeof el.webkitRequestFullscreen === 'function') return 'webkit';
  return 'none';
}

export function isFullscreen(doc: FsDocument): boolean {
  return !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/**
 * Toggle fullscreen. Must be called from a user gesture (click/tap handler).
 * `waitChange` resolves when the document reports a state change (or times
 * out); the result reflects the observed state, never the request alone.
 */
export async function toggleFullscreen(doc: FsDocument, el: FsElement, waitChange: () => Promise<void>): Promise<FsResult> {
  const support = fullscreenSupport(doc, el);
  const wasFs = isFullscreen(doc);
  if (!wasFs && support === 'none') return { ok: false, reason: 'unsupported' };
  try {
    if (wasFs) {
      if (doc.exitFullscreen) await doc.exitFullscreen();
      else doc.webkitExitFullscreen?.();
    } else if (support === 'standard') {
      await el.requestFullscreen!({ navigationUI: 'hide' });
    } else {
      el.webkitRequestFullscreen!();
    }
  } catch (err) {
    return { ok: false, reason: 'denied', detail: err instanceof Error ? err.message : String(err) };
  }
  if (isFullscreen(doc) === wasFs) await waitChange();
  const now = isFullscreen(doc);
  if (now === wasFs) return { ok: false, reason: wasFs ? 'timeout' : 'denied', detail: 'state did not change' };
  return { ok: true, state: now ? 'entered' : 'exited' };
}

/** True when running as an installed app without browser UI. */
export function isStandaloneDisplay(matchMedia: ((q: string) => { matches: boolean }) | undefined): boolean {
  if (!matchMedia) return false;
  return matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches;
}

export const INSTALL_GUIDE =
  'Tam ekran bu tarayıcıda kullanılamıyor veya istek reddedildi; oyun normal pencerede çalışmaya devam ediyor. ' +
  'Adres çubuğu olmadan oynamak için tarayıcı menüsünden "Ana ekrana ekle" veya "Uygulamayı yükle" seçeneğiyle GENESIS\'i yükleyin ve ana ekrandaki simgeden açın. ' +
  'Yüklü uygulama yatay ve tam ekran açılır (manifest: display fullscreen, orientation landscape).';

/** Toggle fullscreen on the whole document from a user gesture (DOM helper for menu/pregame). */
export function toggleDocumentFullscreen(): Promise<FsResult> {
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
  return toggleFullscreen(doc, el, waitChange);
}
