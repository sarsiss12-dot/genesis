/**
 * Cached procedural planet textures (F1.0-02). Textures are generated from
 * `terrain.ts` off the render path: a small one synchronously the first
 * time a body is seen, larger LOD sizes time-sliced across frames within a
 * per-frame budget. Nothing is generated per frame once cached; a body's
 * texture changes only when its terrain signature changes (impact craters,
 * damage, elevation, population), and the previous texture stays visible
 * until the new one is ready.
 *
 * KI-0020 (F2.0-02): an impact only changes the picture near the impact, so
 * a texture is *patched*: only the dirty rectangles from `dirtyRegions` are
 * rasterized again and uploaded. Clouds have their own signature and are not
 * touched by impacts. Work is sliced into small steps (STEP_PX) so the
 * per-frame budget holds on slow CPUs too.
 */
import type { Body, GameState, Id } from '../sim/types';
import { dirtyRegions, hasClouds, rasterize, rasterizeClouds, starDistanceAu, terrainModel, type KnownEnv, type TerrainModel } from './terrain';

export type Quality = 'high' | 'low';

export interface ArtCanvas {
  width: number;
  height: number;
  getContext(id: '2d'): { putImageData(d: ImageData, x: number, y: number, dx?: number, dy?: number, dw?: number, dh?: number): void } | null;
}

/** Pixel rectangle [x0, x1) x [y0, y1). */
interface PxRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Entry {
  key: string;
  bodyId: number;
  size: number;
  clouds: boolean;
  signature: string;
  canvas: ArtCanvas | null;
  /** Pixels and model of `canvas` (kept so the texture can be patched). */
  data: Uint8ClampedArray | null;
  model: TerrainModel | null;
  lastUsed: number;
}

interface Job {
  entry: Entry;
  model: TerrainModel;
  data: Uint8ClampedArray;
  /** Rectangles to (re)rasterize; one full rectangle for a fresh texture. */
  rects: PxRect[];
  rect: number;
  row: number;
  /** True when patching `entry.canvas` in place. */
  patch: boolean;
}

export interface ArtStats {
  textures: number;
  pixels: number;
  queued: number;
  generatedPx: number;
  genMs: number;
  syncGenerations: number;
  /** Textures updated by a local patch instead of a full regeneration (KI-0020). */
  patches: number;
  patchedPx: number;
  /** Cached composited sprites (lighting, surface+clouds) and their redraws. */
  sprites: number;
  spriteRedraws: number;
}

export const QUALITY: Record<Quality, { maxTex: number; clouds: boolean; budgetMs: number }> = {
  high: { maxTex: 1024, clouds: true, budgetMs: 4 },
  low: { maxTex: 128, clouds: false, budgetMs: 2 },
};

const MIN_TEX = 32;
/**
 * Pixels rasterized per step between budget checks. ~1k px is about 1 ms on
 * a desktop CPU and ~4 ms on a 4x throttled one, so a frame overshoots its
 * budget by at most one small step (F1.0 used 16k px steps: ~60 ms, KI-0020).
 */
const STEP_PX = 1024;
/** Patch only while the dirty area stays below this share of the texture. */
const MAX_PATCH_SHARE = 0.5;
const MAX_PIXELS = 6_000_000;

export function lodSize(wantPx: number, maxTex: number): number {
  let s = MIN_TEX;
  while (s < wantPx && s < maxTex) s *= 2;
  return Math.min(s, maxTex);
}

/**
 * Environment the viewer may see on a body (F2.0-04): the sea liquid is
 * public; native life only where the viewer lives or owns a sector.
 */
export function knownEnv(body: Body, state: Pick<GameState, 'states' | 'species'>, viewer: Id | null): KnownEnv | undefined {
  const c = body.climate;
  if (!c) return undefined;
  if (viewer === null) return { liquid: c.liquid, life: c.life };
  const st = state.states.find((s) => s.id === viewer);
  const present = (st !== undefined && state.species[st.speciesIndex]?.homeBodyId === body.id) || body.sectors.some((s) => s.owner === viewer);
  return { liquid: c.liquid, life: present ? c.life : null };
}

export class PlanetArt {
  quality: Quality = 'high';
  /** State whose knowledge limits what is drawn (life on other bodies, GEN-KNOW). Null = full knowledge. */
  viewer: Id | null = null;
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
  readonly stats: ArtStats = { textures: 0, pixels: 0, queued: 0, generatedPx: 0, genMs: 0, syncGenerations: 0, patches: 0, patchedPx: 0, sprites: 0, spriteRedraws: 0 };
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
    let elev = 0;
    for (const s of body.sectors) {
      dmg += s.damage;
      // Only the viewer's own settlements count: others' populations are hidden (GEN-KNOW).
      pop += s.population > 0 && (this.viewer === null || s.owner === this.viewer) ? 1 : 0;
      // Position-weighted so that elevation moving between sectors is seen too.
      elev = (elev * 31 + s.elevationM) % 1e9;
    }
    // Elevation is included: an impact on a sector whose damage is already at
    // its cap changes only the elevation (missed before F2.0-02).
    const env = knownEnv(body, state, this.viewer);
    const cheap = `${body.craters.length}|${dmg}|${elev}|${pop > 0 ? 1 : 0}|${body.seaLevelM}|${state.config.seed}|${env ? `${env.liquid}/${env.life}` : '-'}`;
    const hit = this.models.get(body.id);
    if (hit && hit.cheap === cheap) return hit.model;
    const model = terrainModel(body, state.config.seed, starDistanceAu(body, state.bodies), pop > 0, env);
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
    const sig = clouds ? model.cloudSignature : model.signature;
    const key = `${body.id}:${clouds ? 'c' : 's'}:${size}`;
    let e = this.entries.get(key);
    if (!e || e.signature !== sig) {
      const queued = this.jobs.find((j) => j.entry.key === key);
      const queuedSig = queued ? (clouds ? queued.model.cloudSignature : queued.model.signature) : null;
      if (queuedSig !== sig) {
        this.jobs = this.jobs.filter((j) => j.entry.key !== key);
        // Keep showing the stale canvas (if any) until the new one is complete.
        const entry: Entry = e ?? { key, bodyId: body.id, size, clouds, signature: sig, canvas: null, data: null, model: null, lastUsed: this.frameNo };
        if (!e) this.entries.set(key, entry);
        this.jobs.push(this.makeJob(entry, model, size, clouds));
      }
      e = this.entries.get(key)!;
    }
    e.lastUsed = this.frameNo;
    if (e.canvas && e.signature === sig) return e.canvas;
    // Fall back to the largest ready texture of this body (current signature first, then stale).
    let best: Entry | null = null;
    for (const c of this.entries.values()) {
      if (c.bodyId !== body.id || c.clouds !== clouds || !c.canvas) continue;
      const score = (c.signature === sig ? 1e6 : 0) + c.size;
      const bestScore = best ? (best.signature === sig ? 1e6 : 0) + best.size : -1;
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

  /** A patch job when the change is local and the old pixels are kept, else a full one. */
  private makeJob(entry: Entry, model: TerrainModel, size: number, clouds: boolean): Job {
    const full: Job = { entry, model, data: new Uint8ClampedArray(size * size * 4), rects: [{ x0: 0, y0: 0, x1: size, y1: size }], rect: 0, row: 0, patch: false };
    if (clouds || !entry.canvas || !entry.data || !entry.model || entry.canvas.width !== size) return full;
    const regions = dirtyRegions(entry.model, model);
    if (!regions) return full;
    const half = size / 2;
    let area = 0;
    const rects: PxRect[] = [];
    for (const r of regions) {
      const x0 = Math.max(0, Math.floor((r.x0 + 1) * half - 0.5) - 1);
      const y0 = Math.max(0, Math.floor((r.y0 + 1) * half - 0.5) - 1);
      const x1 = Math.min(size, Math.ceil((r.x1 + 1) * half - 0.5) + 2);
      const y1 = Math.min(size, Math.ceil((r.y1 + 1) * half - 0.5) + 2);
      if (x1 <= x0 || y1 <= y0) continue;
      rects.push({ x0, y0, x1, y1 });
      area += (x1 - x0) * (y1 - y0);
    }
    if (area > MAX_PATCH_SHARE * size * size) return full;
    return { entry, model, data: entry.data.slice(), rects, rect: 0, row: rects[0]?.y0 ?? 0, patch: true };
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
    this.entries.set(key, { key, bodyId: body.id, size: MIN_TEX, clouds: false, signature: model.signature, canvas, data, model, lastUsed: this.frameNo });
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
    // Smallest first: quick improvements before big textures.
    if (this.jobs.length > 1) this.jobs.sort((a, b) => a.entry.size - b.entry.size);
    while (this.jobs.length && this.now() - t0 < budgetMs) {
      const job = this.jobs[0]!;
      const size = job.entry.size;
      const r = job.rects[job.rect];
      if (r) {
        const rows = Math.max(1, Math.floor(STEP_PX / (r.x1 - r.x0)));
        const end = Math.min(r.y1, job.row + rows);
        if (job.entry.clouds) rasterizeClouds(job.model, size, job.data, job.row, end);
        else rasterize(job.model, size, job.row, end, job.data, r.x0, r.x1);
        if (job.patch) this.stats.patchedPx += (end - job.row) * (r.x1 - r.x0);
        job.row = end;
        if (job.row < r.y1) continue;
        job.rect++;
        const next = job.rects[job.rect];
        if (next) {
          job.row = next.y0;
          continue;
        }
      }
      this.jobs.shift();
      const e = job.entry;
      if (job.patch && e.canvas && e.canvas.width === size) {
        const img = this.makeImageData(job.data, size, size);
        const ctx = e.canvas.getContext('2d')!;
        for (const q of job.rects) ctx.putImageData(img, 0, 0, q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0);
        this.stats.patches++;
      } else {
        e.canvas = this.toCanvas(job.data, size);
        this.stats.generatedPx += size * size;
      }
      e.data = job.data;
      e.model = job.model;
      e.signature = e.clouds ? job.model.cloudSignature : job.model.signature;
      this.entries.set(e.key, e);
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
