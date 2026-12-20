/**
 * Cached procedural planet textures (F1.0-02). Textures are generated from
 * `terrain.ts` off the render path: a small one synchronously the first
 * time a body is seen, larger LOD sizes time-sliced across frames within a
 * per-frame budget. Nothing is generated per frame once cached; a body's
 * texture is regenerated only when its terrain signature changes (impact
 * craters, damage, population), and the previous texture stays visible
 * until the new one is ready.
 */
import type { Body, GameState } from '../sim/types';
import { hasClouds, rasterize, rasterizeClouds, starDistanceAu, terrainModel, type TerrainModel } from './terrain';

export type Quality = 'high' | 'low';

export interface ArtCanvas {
  width: number;
  height: number;
  getContext(id: '2d'): { putImageData(d: ImageData, x: number, y: number): void } | null;
}

interface Entry {
  key: string;
  bodyId: number;
  size: number;
  clouds: boolean;
  signature: string;
  canvas: ArtCanvas | null;
  lastUsed: number;
}

interface Job {
  entry: Entry;
  model: TerrainModel;
  data: Uint8ClampedArray;
  row: number;
}

export interface ArtStats {
  textures: number;
  pixels: number;
  queued: number;
  generatedPx: number;
  genMs: number;
  syncGenerations: number;
  /** Cached composited sprites (lighting, surface+clouds) and their redraws. */
  sprites: number;
  spriteRedraws: number;
}

export const QUALITY: Record<Quality, { maxTex: number; clouds: boolean; budgetMs: number }> = {
  high: { maxTex: 1024, clouds: true, budgetMs: 4 },
  low: { maxTex: 128, clouds: false, budgetMs: 2 },
};

const MIN_TEX = 32;
const MAX_PIXELS = 6_000_000;

export function lodSize(wantPx: number, maxTex: number): number {
  let s = MIN_TEX;
  while (s < wantPx && s < maxTex) s *= 2;
  return Math.min(s, maxTex);
}

export class PlanetArt {
  quality: Quality = 'high';
  /**
   * Cache lighting (highlight + terminator) as one sprite per body. A/B
   * measured in F1.0-05 (TR-015); baking clouds as well was measured and
   * rejected (re-baking at 10x cost more than it saved).
   */
  bakeLighting = true;
  private entries = new Map<string, Entry>();
  private models = new Map<number, { cheap: string; model: TerrainModel }>();
  private jobs: Job[] = [];
  private frameNo = 0;
  readonly stats: ArtStats = { textures: 0, pixels: 0, queued: 0, generatedPx: 0, genMs: 0, syncGenerations: 0, sprites: 0, spriteRedraws: 0 };
  private sprites = new Map<string, { version: string; canvas: ArtCanvas; lastUsed: number }>();

  constructor(
    private readonly makeCanvas: (w: number, h: number) => ArtCanvas,
    private readonly now: () => number,
    private readonly makeImageData: (data: Uint8ClampedArray, w: number, h: number) => ImageData,
  ) {}

  /** Terrain model for a body, rebuilt only when its visible terrain inputs change. */
  model(body: Body, state: GameState): TerrainModel {
    let dmg = 0;
    let pop = 0;
    for (const s of body.sectors) {
      dmg += s.damage;
      pop += s.population > 0 ? 1 : 0;
    }
    const cheap = `${body.craters.length}|${dmg}|${pop > 0 ? 1 : 0}|${body.seaLevelM}|${state.config.seed}`;
    const hit = this.models.get(body.id);
    if (hit && hit.cheap === cheap) return hit.model;
    const model = terrainModel(body, state.config.seed, starDistanceAu(body, state.bodies), pop > 0);
    this.models.set(body.id, { cheap, model });
    return model;
  }

  /** Best available surface texture for `wantPx` on-screen pixels (diameter). */
  texture(body: Body, state: GameState, wantPx: number): ArtCanvas | null {
    return this.get(body, state, lodSize(wantPx, QUALITY[this.quality].maxTex), false);
  }

  clouds(body: Body, state: GameState, wantPx: number): ArtCanvas | null {
    const q = QUALITY[this.quality];
    if (!q.clouds) return null;
    const m = this.model(body, state);
    if (!hasClouds(m)) return null;
    return this.get(body, state, Math.min(256, lodSize(wantPx, q.maxTex)), true);
  }

  private get(body: Body, state: GameState, size: number, clouds: boolean): ArtCanvas | null {
    const model = this.model(body, state);
    const key = `${body.id}:${clouds ? 'c' : 's'}:${size}`;
    let e = this.entries.get(key);
    if (!e || e.signature !== model.signature) {
      const queued = this.jobs.find((j) => j.entry.key === key);
      if (!queued || queued.model.signature !== model.signature) {
        this.jobs = this.jobs.filter((j) => j.entry.key !== key);
        const entry: Entry = { key, bodyId: body.id, size, clouds, signature: model.signature, canvas: e?.canvas ?? null, lastUsed: this.frameNo };
        // Keep showing the stale canvas (if any) until the new one is complete.
        if (!e) this.entries.set(key, entry);
        this.jobs.push({ entry, model, data: new Uint8ClampedArray(size * size * 4), row: 0 });
      }
      e = this.entries.get(key)!;
    }
    e.lastUsed = this.frameNo;
    if (e.canvas && e.signature === model.signature) return e.canvas;
    // Fall back to the largest ready texture of this body (current signature first, then stale).
    let best: Entry | null = null;
    for (const c of this.entries.values()) {
      if (c.bodyId !== body.id || c.clouds !== clouds || !c.canvas) continue;
      const score = (c.signature === model.signature ? 1e6 : 0) + c.size;
      const bestScore = best ? (best.signature === model.signature ? 1e6 : 0) + best.size : -1;
      if (score > bestScore) best = c;
    }
    if (best) {
      best.lastUsed = this.frameNo;
      return best.canvas;
    }
    if (clouds) return null;
    // First sight of this body: generate the smallest LOD synchronously (~1k px).
    return this.generateNow(body, model);
  }

  private generateNow(body: Body, model: TerrainModel): ArtCanvas {
    const key = `${body.id}:s:${MIN_TEX}`;
    const t0 = this.now();
    const data = new Uint8ClampedArray(MIN_TEX * MIN_TEX * 4);
    rasterize(model, MIN_TEX, 0, MIN_TEX, data);
    const canvas = this.toCanvas(data, MIN_TEX);
    this.stats.genMs += this.now() - t0;
    this.stats.generatedPx += MIN_TEX * MIN_TEX;
    this.stats.syncGenerations++;
    this.entries.set(key, { key, bodyId: body.id, size: MIN_TEX, clouds: false, signature: model.signature, canvas, lastUsed: this.frameNo });
    this.jobs = this.jobs.filter((j) => j.entry.key !== key);
    return canvas;
  }

  private toCanvas(data: Uint8ClampedArray, size: number): ArtCanvas {
    const c = this.makeCanvas(size, size);
    c.getContext('2d')!.putImageData(this.makeImageData(data, size, size), 0, 0);
    return c;
  }

  /**
   * A cached offscreen drawing, redrawn only when `version` changes. Used to
   * turn per-frame full-disk gradient passes into one unrotated blit
   * (F1.0-05: software-raster cost on slow devices).
   */
  sprite(key: string, version: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): ArtCanvas {
    let e = this.sprites.get(key);
    if (!e || e.version !== version || e.canvas.width !== w || e.canvas.height !== h) {
      const canvas = e && e.canvas.width === w && e.canvas.height === h ? e.canvas : this.makeCanvas(w, h);
      const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      draw(ctx);
      e = { version, canvas, lastUsed: this.frameNo };
      this.sprites.set(key, e);
      this.stats.spriteRedraws++;
    }
    e.lastUsed = this.frameNo;
    return e.canvas;
  }

  /** Advance queued generation within the quality's per-frame budget. Call once per frame. */
  pump(budgetMs = QUALITY[this.quality].budgetMs): void {
    this.frameNo++;
    const t0 = this.now();
    while (this.jobs.length && this.now() - t0 < budgetMs) {
      // Smallest first: quick improvements before big textures.
      this.jobs.sort((a, b) => a.entry.size - b.entry.size);
      const job = this.jobs[0]!;
      const size = job.entry.size;
      const rows = Math.max(1, Math.floor(16384 / size));
      const end = Math.min(size, job.row + rows);
      if (job.entry.clouds) {
        rasterizeClouds(job.model, size, job.data);
        job.row = size;
      } else {
        rasterize(job.model, size, job.row, end, job.data);
        job.row = end;
      }
      if (job.row >= size) {
        this.jobs.shift();
        const e = job.entry;
        e.canvas = this.toCanvas(job.data, size);
        e.signature = job.model.signature;
        this.entries.set(e.key, e);
        this.stats.generatedPx += size * size;
      }
    }
    this.stats.genMs += this.now() - t0;
    this.evict();
    this.stats.queued = this.jobs.length;
  }

  private evict(): void {
    for (const [k, e] of this.sprites) if (this.frameNo - e.lastUsed > 120) this.sprites.delete(k);
    this.stats.sprites = this.sprites.size;
    let pixels = 0;
    for (const [k, e] of this.entries) {
      if (this.frameNo - e.lastUsed > 600) this.entries.delete(k);
      else if (e.canvas) pixels += e.size * e.size;
    }
    if (pixels > MAX_PIXELS) {
      const byAge = [...this.entries.values()].filter((e) => e.canvas).sort((a, b) => a.lastUsed - b.lastUsed);
      for (const e of byAge) {
        if (pixels <= MAX_PIXELS) break;
        this.entries.delete(e.key);
        pixels -= e.size * e.size;
      }
    }
    this.stats.textures = [...this.entries.values()].filter((e) => e.canvas).length;
    this.stats.pixels = pixels;
  }

  /** Drop everything (e.g. after loading a save into a different world). */
  clear(): void {
    this.entries.clear();
    this.models.clear();
    this.jobs = [];
  }
}
