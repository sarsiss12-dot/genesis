/**
 * Main menu (F2.1-07): GENESIS title, charcoal/metal panels with an amber
 * accent, and a slowly turning rugged planet drawn by the game's own terrain
 * generator (not a pasted reference image). Only working actions are
 * offered; "Devam Et" needs a save, "Çok Oyunculu" is honestly unavailable.
 */
import { createWorld, DEFAULT_CONFIG } from '../sim/worldgen';
import { rasterize, starDistanceAu, terrainModel } from './terrain';
import { INSTALL_GUIDE, isFullscreen, toggleDocumentFullscreen, type FsDocument } from './fullscreen';
import { loadSettings, SETTINGS_KEY, type ViewSettings } from './game';
import type { Body } from '../sim/types';
import { bodyProfile, type Profile } from './relief';

export interface MenuOptions {
  hasSave: boolean;
  onNew: () => void;
  onContinue: () => void;
}

const TAU = Math.PI * 2;

export class MainMenu {
  readonly root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private planet: HTMLCanvasElement | null = null;
  private moon: HTMLCanvasElement | null = null;
  private relief: Profile | null = null;
  private raf = 0;
  private t0 = performance.now();
  private reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  private panel: HTMLElement;
  private msg: HTMLElement;

  constructor(
    parent: HTMLElement,
    private opts: MenuOptions,
  ) {
    this.root = el('div', 'menu');
    this.root.id = 'menu';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'GENESIS ana menü');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'menu-bg';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.root.appendChild(this.canvas);

    const col = el('div', 'menu-col');
    const title = el('h1', 'brand', 'GENESIS');
    col.appendChild(title);
    col.appendChild(el('div', 'brand-rule'));
    const nav = el('nav', 'menu-items');
    nav.setAttribute('aria-label', 'Ana menü');
    const item = (label: string, role: string, fn: (() => void) | null, note = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'menu-item';
      b.dataset.role = role;
      b.appendChild(el('span', 'mi-label', label));
      if (note) b.appendChild(el('span', 'mi-note', note));
      if (fn) b.addEventListener('click', fn);
      else b.disabled = true;
      nav.appendChild(b);
      return b;
    };
    item('Yeni Oyun', 'new', () => this.opts.onNew()).classList.add('primary');
    const cont = item('Devam Et', 'continue', this.opts.hasSave ? () => this.opts.onContinue() : null, this.opts.hasSave ? 'son hızlı kayıt' : 'kayıt yok');
    if (!this.opts.hasSave) cont.title = 'Kayıtlı oyun yok: yeni oyunda 💾 (veya S) ile kaydedin, sonra buradan devam edin.';
    const mp = item('Çok Oyunculu', 'multiplayer', null, 'henüz mevcut değil');
    mp.title = 'Çok oyunculu lobi bu sürümde yok (altyapı hazırlanıyor).';
    item('Ayarlar', 'settings', () => this.toggleSettings());
    col.appendChild(nav);
    this.msg = el('p', 'menu-msg');
    this.msg.setAttribute('role', 'status');
    col.appendChild(this.msg);
    this.root.appendChild(col);

    const fs = document.createElement('button');
    fs.type = 'button';
    fs.className = 'menu-fs';
    fs.dataset.role = 'fullscreen';
    fs.textContent = '⛶';
    fs.setAttribute('aria-label', 'Tam ekran');
    fs.addEventListener('click', () => void this.fullscreen());
    this.root.appendChild(fs);

    this.panel = el('div', 'menu-panel hidden');
    this.panel.dataset.role = 'settings-panel';
    this.root.appendChild(this.panel);

    parent.appendChild(this.root);
    // Planet art is generated once (a few ms), then only re-drawn rotated.
    queueMicrotask(() => this.makeArt());
    this.loop();
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.loop();
  }

  hide(): void {
    this.root.classList.add('hidden');
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  close(): void {
    this.hide();
    this.root.remove();
  }

  private async fullscreen(): Promise<void> {
    const res = await toggleDocumentFullscreen();
    if (res.ok) this.msg.textContent = res.state === 'entered' ? 'Tam ekran açık.' : '';
    else this.msg.textContent = INSTALL_GUIDE;
    this.root.querySelector('.menu-fs')?.setAttribute('aria-pressed', String(isFullscreen(document as unknown as FsDocument)));
  }

  private toggleSettings(): void {
    const open = this.panel.classList.toggle('hidden') === false;
    if (!open) return;
    const s = loadSettings();
    const save = (patch: Partial<ViewSettings>) => {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadSettings(), ...patch }));
        this.msg.textContent = 'Ayar kaydedildi; oyun açılırken uygulanır.';
      } catch {
        this.msg.textContent = 'Ayar kaydedilemedi (tarayıcı depolaması kapalı).';
      }
      this.toggleSettings();
      this.toggleSettings();
    };
    this.panel.replaceChildren();
    this.panel.appendChild(el('h3', '', 'Ayarlar'));
    const row = (label: string, opts: [string, boolean, () => void][]) => {
      const r = el('div', 'mp-row');
      r.appendChild(el('span', '', label));
      for (const [t, on, fn] of opts) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = t;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
        b.addEventListener('click', fn);
        r.appendChild(b);
      }
      this.panel.appendChild(r);
    };
    row('Grafik kalitesi', [
      ['Otomatik', s.autoQuality, () => save({ autoQuality: true, quality: 'high' })],
      ['Yüksek', !s.autoQuality && s.quality === 'high', () => save({ autoQuality: false, quality: 'high' })],
      ['Düşük', !s.autoQuality && s.quality === 'low', () => save({ autoQuality: false, quality: 'low' })],
    ]);
    row('Çözünürlük sınırı', [
      ['1×', s.dprCap === 1, () => save({ dprCap: 1 })],
      ['2×', s.dprCap === 2, () => save({ dprCap: 2 })],
    ]);
    this.panel.appendChild(el('p', 'hint', `Hareket azaltma: ${this.reduce ? 'açık (sistem ayarı) — menü gezegeni durağan' : 'kapalı (sistem ayarını izler)'}. Oyun içi ayarlar ⚙ düğmesindedir.`));
  }

  // ------------------------------------------------------------------ art
  private makeArt(): void {
    try {
      const w = createWorld({ ...DEFAULT_CONFIG, seed: 'genesis-menu', demoAssets: false });
      const home = w.bodies.find((b) => b.id === w.homeBodyId)!;
      const au = starDistanceAu(home, w.bodies);
      this.planet = disc(home, w.config.seed, au, 384);
      // The rim follows the game's own terrain profile (mountains, coasts), strongly exaggerated.
      this.relief = smoothRim(bodyProfile(home, 1024, 3), 9);
      // Sharper texture a moment later (one-off, off the first frame).
      setTimeout(() => {
        if (this.root.isConnected) this.planet = disc(home, w.config.seed, au, 1024);
      }, 400);
      const moonBody = w.bodies.find((b) => b.kind === 'moon') ?? w.bodies.find((b) => b.kind === 'asteroid');
      if (moonBody) this.moon = disc(moonBody, w.config.seed, starDistanceAu(moonBody, w.bodies), 96);
    } catch {
      this.planet = null;
    }
  }

  private loop = (): void => {
    if (this.root.classList.contains('hidden') || !this.root.isConnected) return;
    this.draw();
    if (!this.reduce) this.raf = requestAnimationFrame(this.loop);
    else if (!this.planet) this.raf = requestAnimationFrame(this.loop);
  };

  private draw(): void {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth || window.innerWidth;
    const H = c.clientHeight || window.innerHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, W, H);
    // Stars (stable hash, no per-frame randomness).
    for (let i = 0; i < 260; i++) {
      const h = Math.imul(i + 1, 2654435761) >>> 0;
      const x = ((h & 0xffff) / 65536) * W;
      const y = (((h >>> 16) & 0xffff) / 65536) * H;
      const a = 0.25 + ((h >>> 5) % 60) / 100;
      ctx.fillStyle = `rgba(230,225,215,${a.toFixed(2)})`;
      ctx.fillRect(x, y, (h & 3) === 0 ? 1.6 : 1, (h & 3) === 0 ? 1.6 : 1);
    }
    const t = this.reduce ? 0 : (performance.now() - this.t0) / 1000;
    // Sun glow, top right.
    const sx = W * 0.86;
    const sy = H * 0.07;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * 0.25);
    sg.addColorStop(0, 'rgba(255,236,200,0.9)');
    sg.addColorStop(0.04, 'rgba(255,200,140,0.45)');
    sg.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
    const R = Math.max(W * 0.56, H * 0.95);
    const px = W * 0.86;
    const py = H * 0.2 + R;
    if (this.moon) {
      const mr = Math.min(W, H) * 0.055;
      const mx = W * 0.56 + Math.sin(t * 0.02) * 6;
      const my = H * 0.13;
      drawDisc(ctx, this.moon, mx, my, mr, t * 0.01, sx, sy);
    }
    if (this.planet) {
      // Atmosphere halo.
      const halo = ctx.createRadialGradient(px, py, R * 0.98, px, py, R * 1.06);
      halo.addColorStop(0, 'rgba(120,200,230,0.55)');
      halo.addColorStop(1, 'rgba(120,200,230,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(px, py, R * 1.06, 0, TAU);
      ctx.fill();
      drawDisc(ctx, this.planet, px, py, R, -t * 0.006, sx, sy, this.relief);
    }
    // Left vignette keeps the menu readable over the planet.
    const v = ctx.createLinearGradient(0, 0, W * 0.6, 0);
    v.addColorStop(0, 'rgba(5,6,8,0.85)');
    v.addColorStop(0.7, 'rgba(5,6,8,0.25)');
    v.addColorStop(1, 'rgba(5,6,8,0)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }
}

function disc(b: Body, seed: string, au: number, size: number): HTMLCanvasElement {
  const m = terrainModel(b, seed, au, false, { liquid: b.climate?.liquid ?? null, life: b.climate?.life ?? null });
  const data = new Uint8ClampedArray(size * size * 4);
  rasterize(m, size, 0, size, data);
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  c.getContext('2d')!.putImageData(new ImageData(data, size, size), 0, 0);
  return c;
}

/** A textured disc lit from (lx, ly): rotated texture, terminator shade, rim light. */
function drawDisc(ctx: CanvasRenderingContext2D, tex: HTMLCanvasElement, x: number, y: number, r: number, turn: number, lx: number, ly: number, relief: Profile | null = null) {
  const outline = (): void => {
    ctx.beginPath();
    if (relief) {
      for (let k = 0; k < relief.n; k++) {
        const a = (k / relief.n + turn) * TAU;
        const rr = r * relief.top[k]!;
        if (k === 0) ctx.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
        else ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
      }
      ctx.closePath();
    } else ctx.arc(x, y, r, 0, TAU);
  };
  ctx.save();
  outline();
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(turn * TAU);
  const rt = relief ? r * 1.06 : r;
  ctx.drawImage(tex, -rt, -rt, 2 * rt, 2 * rt);
  ctx.restore();
  // Day/night shading over the same (relief) outline, so peaks on the night side stay dark too.
  const dx = lx - x;
  const dy = ly - y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const g = ctx.createLinearGradient(x + ux * r, y + uy * r, x - ux * r, y - uy * r);
  g.addColorStop(0, 'rgba(255,230,190,0.12)');
  g.addColorStop(0.35, 'rgba(0,0,0,0)');
  g.addColorStop(0.75, 'rgba(2,3,8,0.7)');
  g.addColorStop(1, 'rgba(2,3,8,0.92)');
  ctx.fillStyle = g;
  outline();
  ctx.fill();
}

/** Box-filtered rim: the menu planet is drawn huge, so single-sample relief would look like teeth. */
function smoothRim(p: Profile, w: number): Profile {
  const top = new Float32Array(p.n);
  const h = w >> 1;
  for (let k = 0; k < p.n; k++) {
    let sum = 0;
    for (let j = -h; j <= h; j++) sum += p.top[(k + j + p.n) % p.n]!;
    top[k] = sum / (2 * h + 1);
  }
  return { ...p, top };
}

function el(tag: string, cls = '', text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
