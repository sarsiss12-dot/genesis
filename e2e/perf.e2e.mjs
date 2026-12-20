// Measures frame time, FPS, render time and tick time in headless Chromium.
// Desktop and mobile *emulation* (CPU throttled) — NOT a real Android device (KI-0001).
import { chromium, devices } from 'playwright';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';

const D = { viewport: { width: 1280, height: 720 } };
const M = devices['Pixel 7 landscape'];
// F0-09 scenario names are kept (comparable to the F0 baseline); F1.0-05 adds
// pause/2x, explicit high/low graphics and memory figures. Scenarios without
// `quality` run with automatic quality (the default a player gets), so the
// phone emulation may have dropped to low before measuring (see `quality`).
const SCENARIOS = [
  { name: 'desktop-pause', ctx: D, query: 'seed=perf&speed=0&meteors=2', cpu: 1 },
  { name: 'desktop-1x', ctx: D, query: 'seed=perf&speed=1&meteors=2', cpu: 1 },
  { name: 'desktop-2x', ctx: D, query: 'seed=perf&speed=2&meteors=2', cpu: 1 },
  { name: 'desktop-10x-meteors', ctx: D, query: 'seed=perf&speed=10&meteors=200', cpu: 1 },
  { name: 'desktop-1x-low', ctx: D, query: 'seed=perf&speed=1&meteors=2', cpu: 1, quality: 'low' },
  { name: 'mobile-emu-pause-cpu4', ctx: M, query: 'seed=perf&speed=0&meteors=2', cpu: 4 },
  { name: 'mobile-emu-1x-cpu4', ctx: M, query: 'seed=perf&speed=1&meteors=2', cpu: 4 },
  { name: 'mobile-emu-1x-cpu4-high', ctx: M, query: 'seed=perf&speed=1&meteors=2', cpu: 4, quality: 'high' },
  { name: 'mobile-emu-2x-cpu4', ctx: M, query: 'seed=perf&speed=2&meteors=2', cpu: 4 },
  { name: 'mobile-emu-10x-meteors-cpu4', ctx: M, query: 'seed=perf&speed=10&meteors=200', cpu: 4 },
  { name: 'mobile-emu-1x-cpu4-low', ctx: M, query: 'seed=perf&speed=1&meteors=2', cpu: 4, quality: 'low' },
  // Diagnostic: same emulated phone at DPR 1 to separate rasterisation cost from JS cost.
  { name: 'mobile-emu-1x-cpu4-dpr1', ctx: { ...M, deviceScaleFactor: 1 }, query: 'seed=perf&speed=1&meteors=2', cpu: 4 },
];

export async function runPerf(baseUrl, outDir, seconds = 10) {
  const browser = await chromium.launch();
  const runs = [];
  try {
    for (const sc of SCENARIOS) {
      const ctx = await browser.newContext(sc.ctx);
      if (sc.quality) await ctx.addInitScript((q) => localStorage.setItem('genesis.view', JSON.stringify({ dprCap: 2, quality: q, sectorGrid: false })), sc.quality);
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      if (sc.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: sc.cpu });
      await page.goto(`${baseUrl}?${sc.query}`);
      await page.waitForFunction(() => window.__genesis?.game && (window.__genesis.game.clock.speed === 0 || window.__genesis.game.state.tick > 2));
      // Warm-up: textures generated, then time for the automatic quality decision.
      await page.waitForFunction(() => window.__genesis.game.art.stats.queued === 0, null, { timeout: 180000 });
      await page.waitForTimeout(sc.quality ? 2000 : 10000);
      await page.evaluate(() => window.__genesis.game.perf.reset());
      await page.waitForTimeout(seconds * 1000);
      await cdp.send('Performance.enable');
      const data = await page.evaluate(() => ({ report: window.__genesis.game.perf.report(), workload: window.__genesis.workload(), dropped: window.__genesis.game.clock.droppedTicks, quality: window.__genesis.game.art.quality, autoQuality: window.__genesis.game.settings.autoQuality, autoDowngraded: window.__genesis.game.autoDowngraded, renderStats: window.__genesis.game.lastRenderStats, ua: navigator.userAgent, cores: navigator.hardwareConcurrency }));
      const metrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
      const memory = { jsHeapUsedMB: +(metrics.JSHeapUsedSize / 2 ** 20).toFixed(1), jsHeapTotalMB: +(metrics.JSHeapTotalSize / 2 ** 20).toFixed(1), nodes: metrics.Nodes, textureMpx: +(data.workload.art.pixels / 1e6).toFixed(2), textureMBEstimate: +((data.workload.art.pixels * 4) / 2 ** 20).toFixed(1) };
      runs.push({ scenario: sc.name, cpuThrottle: sc.cpu, seconds, ...data, memory });
      const r = data.report;
      console.log(`${sc.name.padEnd(30)} fps ${r.fps.toFixed(1).padStart(5)} | frame mean ${r.frameMs.mean.toFixed(2)} p95 ${r.frameMs.p95.toFixed(2)} max ${r.frameMs.max.toFixed(1)} ms | render mean ${r.renderMs.mean.toFixed(2)} p95 ${r.renderMs.p95.toFixed(2)} ms | tick mean ${r.tickMs.mean.toFixed(3)} p95 ${r.tickMs.p95.toFixed(3)} ms (n=${r.tickMs.n}) | meteors ${data.workload.meteors} impacts ${data.workload.impacts} | heap ${memory.jsHeapUsedMB} MB tex ${memory.textureMpx} Mpx (${data.quality})`);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  const env = { when: new Date().toISOString(), chromium: browser.version(), headless: true, host: { platform: os.platform(), release: os.release(), cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model, memGB: Math.round(os.totalmem() / 2 ** 30) }, node: process.version };
  await writeFile(`${outDir}/perf-results.json`, JSON.stringify({ env, runs }, null, 2));
  return { env, runs };
}
