// Measures frame time, FPS, render time and tick time in headless Chromium.
// Desktop and mobile *emulation* (CPU throttled) — NOT a real Android device (KI-0001).
import { chromium, devices } from 'playwright';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';

const SCENARIOS = [
  { name: 'desktop-1x', ctx: { viewport: { width: 1280, height: 720 } }, query: 'seed=perf&speed=1&meteors=2', cpu: 1 },
  { name: 'desktop-10x-meteors', ctx: { viewport: { width: 1280, height: 720 } }, query: 'seed=perf&speed=10&meteors=200', cpu: 1 },
  { name: 'mobile-emu-1x-cpu4', ctx: devices['Pixel 7 landscape'], query: 'seed=perf&speed=1&meteors=2', cpu: 4 },
  { name: 'mobile-emu-10x-meteors-cpu4', ctx: devices['Pixel 7 landscape'], query: 'seed=perf&speed=10&meteors=200', cpu: 4 },
  // Diagnostic: same emulated phone at DPR 1 to separate rasterisation cost from JS cost.
  { name: 'mobile-emu-1x-cpu4-dpr1', ctx: { ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 }, query: 'seed=perf&speed=1&meteors=2', cpu: 4 },
];

export async function runPerf(baseUrl, outDir, seconds = 10) {
  const browser = await chromium.launch();
  const runs = [];
  try {
    for (const sc of SCENARIOS) {
      const ctx = await browser.newContext(sc.ctx);
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      if (sc.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: sc.cpu });
      await page.goto(`${baseUrl}?${sc.query}`);
      await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
      await page.waitForTimeout(2000); // warm-up
      await page.evaluate(() => window.__genesis.game.perf.reset());
      await page.waitForTimeout(seconds * 1000);
      const data = await page.evaluate(() => ({ report: window.__genesis.game.perf.report(), workload: window.__genesis.workload(), dropped: window.__genesis.game.clock.droppedTicks, ua: navigator.userAgent, cores: navigator.hardwareConcurrency }));
      runs.push({ scenario: sc.name, cpuThrottle: sc.cpu, seconds, ...data });
      const r = data.report;
      console.log(`${sc.name.padEnd(30)} fps ${r.fps.toFixed(1).padStart(5)} | frame mean ${r.frameMs.mean.toFixed(2)} p95 ${r.frameMs.p95.toFixed(2)} max ${r.frameMs.max.toFixed(1)} ms | render mean ${r.renderMs.mean.toFixed(2)} p95 ${r.renderMs.p95.toFixed(2)} ms | tick mean ${r.tickMs.mean.toFixed(3)} p95 ${r.tickMs.p95.toFixed(3)} ms (n=${r.tickMs.n}) | meteors ${data.workload.meteors} impacts ${data.workload.impacts}`);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  const env = { when: new Date().toISOString(), chromium: browser.version(), headless: true, host: { platform: os.platform(), release: os.release(), cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model, memGB: Math.round(os.totalmem() / 2 ** 30) }, node: process.version };
  await writeFile(`${outDir}/perf-results.json`, JSON.stringify({ env, runs }, null, 2));
  return { env, runs };
}
