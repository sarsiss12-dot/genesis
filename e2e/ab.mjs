// A/B performance of several builds on the *same workload* (F2.0-02, KI-0020).
// Builds are measured alternately over the same simulation tick window with the
// same seed and speed, so every build simulates exactly the same impacts
// (reported as impactsT1T2). Pixel 7 landscape EMULATION, CPU throttled 4x,
// graphics forced to high. Not a real Android device (KI-0001).
// Usage: node e2e/ab.mjs f0=<dist dir> f1=<dist dir> cand=<dist dir> -- meteors10x|high1x [reps]
// Build an old commit's dist with `git worktree add <dir> <commit> && cd <dir> && npm ci && npm run build`.
import { chromium, devices } from 'playwright';
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const sep = args.indexOf('--');
const builds = args.slice(0, sep).map((a) => { const [label, dir] = a.split('='); return { label, dir }; });
const [scName, repsS] = args.slice(sep + 1);
const reps = Number(repsS || 3);
const SC = {
  meteors10x: { query: 'seed=perf&speed=10&meteors=200', t1: 300, t2: 1500 },
  high1x: { query: 'seed=perf&speed=1&meteors=2', t1: 60, t2: 160 },
}[scName];
const M = devices['Pixel 7 landscape'];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
function serve(dir, port) {
  const srv = http.createServer(async (req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    try { const b = await readFile(path.join(dir, p)); res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); }
    catch { res.writeHead(404); res.end(); }
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}
const servers = await Promise.all(builds.map((b, i) => serve(b.dir, 4300 + i)));
const browser = await chromium.launch();
const out = [];
for (let rep = 0; rep < reps; rep++) {
  for (const [i, b] of builds.entries()) {
    const ctx = await browser.newContext(M);
    await ctx.addInitScript(() => { try { localStorage.setItem('genesis.view', JSON.stringify({ dprCap: 2, quality: 'high', sectorGrid: false })); } catch { /* storage unavailable */ } });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(`http://localhost:${4300 + i}/?${SC.query}`);
    await page.waitForFunction(() => window.__genesis?.game, null, { timeout: 60000 });
    await page.evaluate(() => { window.__frames = 0; window.__ft = []; let last = performance.now(); const f = (t) => { window.__frames++; window.__ft.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await page.waitForFunction((t) => window.__genesis.game.state.tick >= t, SC.t1, { timeout: 300000, polling: 50 });
    const a = await page.evaluate(() => { const g = window.__genesis.game; window.__frames = 0; window.__ft = []; g.perf.reset(); const art = g.art?.stats; return { tick: g.state.tick, impacts: g.state.impacts.length, t: performance.now(), genMs: art ? art.genMs : 0, genPx: art ? art.generatedPx : 0 }; });
    await page.waitForFunction((t) => window.__genesis.game.state.tick >= t, SC.t2, { timeout: 600000, polling: 50 });
    const z = await page.evaluate(([T1, T2]) => { const g = window.__genesis.game; const ft = window.__ft.slice(1).sort((x, y) => x - y); const art = g.art?.stats; return { win: g.state.impacts.filter((i) => i.tick >= T1 && i.tick < T2).length, tick: g.state.tick, impacts: g.state.impacts.length, t: performance.now(), frames: window.__frames, p50: ft[Math.floor(ft.length * 0.5)], p95: ft[Math.floor(ft.length * 0.95)], max: ft[ft.length - 1], render: g.perf.report().renderMs, genMs: art ? art.genMs : 0, genPx: art ? art.generatedPx : 0, quality: g.art?.quality, dropped: g.clock.droppedTicks }; }, [SC.t1, SC.t2]);
    const secs = (z.t - a.t) / 1000;
    const r = { build: b.label, rep, ticks: [a.tick, z.tick], impactsInWindow: z.impacts - a.impacts, impactsT1T2: z.win, secs: +secs.toFixed(2), fps: +(z.frames / secs).toFixed(1), frameP50: +z.p50.toFixed(1), frameP95: +z.p95.toFixed(1), frameMax: +z.max.toFixed(0), renderMean: +z.render.mean.toFixed(2), renderP95: +z.render.p95.toFixed(2), genMsWindow: +(z.genMs - a.genMs).toFixed(0), genMpxWindow: +((z.genPx - a.genPx) / 1e6).toFixed(2), quality: z.quality, dropped: z.dropped };
    console.log(JSON.stringify(r));
    out.push(r);
    await ctx.close();
  }
}
await browser.close();
servers.forEach((s) => s.close());
await writeFile(`e2e/results/ab-${scName}.json`, JSON.stringify(out, null, 2));
