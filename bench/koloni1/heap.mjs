// Heap after a forced collection: base and new build on the same belt world, the new one also with 1 and 6 settlements.
// node bench/koloni1/heap.mjs <base dist> <new dist> <folder with p1.save, p6.save>
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , base, now, saves] = process.argv;
const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json' };
const serve = (dir) => new Promise((ok) => {
  const s = createServer(async (q, r) => {
    const p = q.url.split('?')[0];
    try { const f = await readFile(dir + (p === '/' ? '/index.html' : p)); r.setHeader('content-type', type[p === '/' ? 'html' : p.split('.').pop()] ?? 'application/octet-stream'); r.end(f); } catch { r.statusCode = 404; r.end(); }
  }).listen(0, () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() }));
});
const browser = await chromium.launch();
for (const [label, dir, save] of [['base', base], ['now', now], ['now', now], ['base', base], ['p1', now, 'p1'], ['p6', now, 'p6'], ['p6', now, 'p6'], ['p1', now, 'p1']]) {
  const srv = await serve(dir);
  const ctx = await browser.newContext({ viewport: { width: 863, height: 360 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(`${srv.url}?seed=belt&speed=10&asteroids=200`);
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 0, null, { timeout: 60000 });
  if (save) await page.evaluate((t) => { localStorage.setItem('genesis.save.quick', t); const g = window.__genesis.game; g.load(); g.setSpeed(10); }, await readFile(`${saves}/${save}.save`, 'utf8'));
  const cdp = await ctx.newCDPSession(page);
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return +((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576).toFixed(1); };
  await page.waitForTimeout(5000);
  const first = await heap(); const t0 = await page.evaluate(() => window.__genesis.game.state.tick);
  await page.waitForTimeout(60000);
  console.log(JSON.stringify({ label, mbAt5s: first, mbAt65s: await heap(), ticks: (await page.evaluate(() => window.__genesis.game.state.tick)) - t0 }));
  await ctx.close(); srv.close();
}
await browser.close();
