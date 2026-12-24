// ENDÜSTRİ-2.1: what a player taps for exploration vehicles, before and after, on two real builds: every tap goes through a visible
// button and is counted, so are the module and tab changes. Nothing is given in the natural start; "ready" grants the technology
// and stands a refinery, a generator and a plant (declared). Time runs with the session's own ticks; the player looks every six hours.
// Usage: node e2e/load21.mjs before=<dist> after=<dist>   (writes bench/e21/taps.json; Chromium emulation, not a real device)
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { hours, start } from './v1.e2e.mjs';

const CASES = [
  { id: 'land', seed: 't1-a' },
  { id: 'land-bio', seed: 'k1-ui', bio: true },
  { id: 'subsea', seed: 'k1-ui', sea: true },
];
const UNITS = 3;
const builds = process.argv.slice(2).map((a) => a.split('='));
const out = [];
const browser = await chromium.launch();
async function run(url, build, c, ready) {
  const ctx = await browser.newContext({ viewport: { width: 863, height: 360 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const r = { build, start: c.id, ready, taps: 0, panels: 0, recipes: 0, refused: 0, looks: 0, first: null, last: null, note: '' };
  const tap = async (sel, panel = false) => {
    const l = typeof sel === 'string' ? page.locator(sel).first() : sel.first();
    if (!(await l.count()) || (await l.isDisabled())) { r.refused++; return false; }
    await l.tap();
    r.taps++;
    if (panel) r.panels++;
    await page.waitForTimeout(60);
    return true;
  };
  const get = (js) => page.evaluate((js) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); return new Function('g', 'st', 'col', `return ${js}`)(g, st, st.life.colonies[0]); }, js);
  const minute = () => page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); if (g.economyPanel.open) g.economyPanel.render(); if (!document.querySelector('#module-panel').classList.contains('hidden')) g.hudUi.renderModule(); });
  await start(page, url, c);
  if (ready) await page.evaluate(({ bio }) => {
    const g = window.__genesis.game;
    const st = g.state.states.find((s) => s.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'C_VEHICLES', ...(bio ? ['A_BIOMASS', 'A_HUSBANDRY'] : [])])].sort();
    const sec = g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors.find((q) => q.owner === g.player && (q.buildings.storage ?? 0) > 0);
    for (const t of ['refinery', 'geothermal', ...(bio ? ['biolab'] : [])]) {
      sec.buildings[t] = (sec.buildings[t] ?? 0) + 1;
      const m = sec.macro.flatMap((x) => x.modules);
      sec.macro[0].modules.push({ ...structuredClone(m[0]), id: g.state.nextId++, type: t, units: 1 });
    }
  }, c);
  const techs = ['C_VEHICLES', ...(c.bio ? ['A_HUSBANDRY', 'A_BIOMASS'] : [])];
  const vehicles = '(g.state.units.filter((u) => u.kind === "vehicle" && u.owner === g.player).length)';
  const build1 = async (type) => {
    if (await get(`g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors.some((q) => q.owner === g.player && (q.buildings.${type} ?? 0) > 0) || col.orders.some((o) => o.building === '${type}')`)) return;
    if (type === 'biolab') {
      // The build catalogue has no laboratories: they are placed on the tile card (tile, free slot, science complex, module, Onayla:
      // 5 taps, counted). The order itself is given as the command those taps send, on the first tile that takes it.
      const own = await get('g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors.filter((q) => q.owner === g.player && q.population > 0).map((q) => q.index)');
      for (const i of own) {
        await page.evaluate((i) => { const g = window.__genesis.game; g.session.submit({ issuer: g.player, cmd: { type: 'build', bodyId: g.state.homeBodyId, sector: i, building: 'biolab' } }); g.session.tick(); }, i);
        if (await get(`col.orders.some((o) => o.building === 'biolab')`)) break;
      }
      r.taps += 5;
      r.panels++;
      r.note = 'biolab from the tile card: 5 taps counted, order by command';
      return;
    }
    // Build module, the building's card, the order: the way a player without a proposal goes.
    await tap('[data-module="build"]', true);
    if (!(await page.locator(`#economy-panel [data-building="${type}"]`).count())) await tap('#economy-panel [data-role="ep-show-locked"]');
    if (await tap(`#economy-panel [data-building="${type}"]`)) await tap('#economy-panel [data-role="ep-order"]');
    await minute();
    await tap('[data-module="vehicles"]', true);
  };
  if (build === 'after') {
    await tap('[data-role="economy-toggle"]', true);
    await tap('[data-role="ep-more"]');
    await tap('[data-role="ep-more"]');
    await tap('[data-role="ep-order-go"]');
    await minute();
  } else if (!ready) {
    await tap('[data-module="research"]', true);
    if (await page.locator('[data-role="rp-view"]').textContent() === 'Liste') await tap('[data-role="rp-view"]');
    for (const t of techs) {
      await tap(`#module-panel [data-tree="${t === 'A_BIOMASS' ? 'life' : 'planet'}"]`, true);
      // The row opens the technology; its card has the start (or queue) button.
      if (await tap(`#module-panel [data-role="tree"] [data-tech="${t}"] .rp-name`)) {
        const go = page.locator('#module-panel [data-role="rp-graph-detail"] button');
        const now = go.filter({ hasText: /^Araştır$/ });
        await tap((await now.count()) && !(await now.first().isDisabled()) ? now : go.filter({ hasText: /^Kuyruğa ekle$/ }));
      }
      await minute();
    }
    const got = await get('st.research.projects.map((p) => p.tech).concat(st.research.queue)');
    if (!techs.every((t) => got.includes(t))) {
      // The research list was not reached by tap: the order is given directly and counted as one tap each.
      r.note += `research by command: ${techs.filter((t) => !got.includes(t))}; `;
      for (const t of techs.filter((x) => !got.includes(x))) { await page.evaluate((t) => { const g = window.__genesis.game; g.submit({ issuer: g.player, cmd: { type: 'research', op: g.state.states.find((s) => s.id === g.player).research.projects.length ? 'queue' : 'start', tech: t } }); }, t); r.taps++; await minute(); }
    }
  }
  let saved = false;
  for (let h = 0; h < 24 * 25 && r.last === null; h += 6) {
    r.looks++;
    if (build === 'after') {
      if (await page.locator('[data-role="ep-act-research"]').count()) { await tap('[data-role="ep-act-research"]'); await minute(); }
      if (await page.locator('[data-role="ep-act-build"]:not([disabled])').count()) { await tap('[data-role="ep-act-build"]:not([disabled])'); await minute(); }
    } else if (await get(`${JSON.stringify(techs)}.every((t) => st.research.done.includes(t))`)) {
      if (!saved) {
        await tap('[data-module="vehicles"]', true);
        if (c.sea) { await page.getByLabel('Araç sınıfı').selectOption('sub'); r.taps += 2; await page.waitForTimeout(100); }
        if (await page.locator('#module-panel [data-role="vp-save"]').isDisabled()) await tap('#module-panel [data-role="vp-dice"], #module-panel [aria-label*="ad öner"]');
        if (await page.locator('#module-panel [data-role="vp-save"]').isDisabled()) { await page.locator('#module-panel [data-role="vp-name"]').fill('Kaşif'); await page.locator('#module-panel [data-role="vp-name"]').press('Enter'); r.taps++; await page.waitForTimeout(100); }
        await tap('#module-panel [data-role="vp-save"]');
        await minute();
        await tap('#module-panel [data-vtab="production"]', true);
        saved = true;
      }
      let left = UNITS - (await get(`${vehicles} + (col.vehicleOrders ?? []).length`));
      while (left > 0) {
        const b = page.locator(left >= 3 ? '[data-role="vp-produce-3"]:not([disabled])' : '[data-role="vp-produce-1"]:not([disabled])');
        const one = (await b.count()) ? b : page.locator('[data-role="vp-produce-1"]');
        if (!(await one.count()) || (await one.first().isDisabled())) {
          r.refused++;
          const why = await page.evaluate(() => document.querySelector('.vp-why')?.textContent ?? '');
          if (/biyolab/.test(why)) await build1('biolab');
          else if (/malzeme/.test(why) && !c.bio) await build1('refinery');
          break;
        }
        await tap(one);
        await minute();
        const now = UNITS - (await get(`${vehicles} + (col.vehicleOrders ?? []).length`));
        if (now === left) break;
        left = now;
      }
    }
    await hours(page, 6);
    const v = await get(vehicles);
    if (v > 0 && r.first === null) r.first = h + 6;
    if (v >= UNITS) r.last = h + 6;
  }
  if (r.last === null) r.note += await page.evaluate(() => (document.querySelector('.vp-why, [data-role="ep-finals"]')?.textContent ?? '').slice(0, 160));
  await ctx.close();
  return r;
}
let port = 4190;
for (const [name, dist] of builds) {
  const p = port++;
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const srv = createServer(async (q, a) => {
    const f = normalize(new URL(q.url, 'http://x').pathname);
    const b = await readFile(join(dist, f === '/' ? 'index.html' : f)).catch(() => null);
    a.writeHead(b ? 200 : 404, { 'content-type': TYPES[extname(f)] ?? 'text/html' }).end(b ?? '');
  });
  await new Promise((d) => srv.listen(p, '127.0.0.1', d));
  const jobs = CASES.flatMap((c) => [false, true].map((ready) => [c, ready]));
  for (let k = 0; k < jobs.length; k += 3) out.push(...(await Promise.all(jobs.slice(k, k + 3).map(([c, ready]) => run(`http://localhost:${p}/`, name, c, ready).catch((e) => ({ build: name, start: c.id, ready, error: String(e).slice(0, 300) }))))));
  srv.close(); srv.closeAllConnections();
}
await browser.close();
await mkdir('bench/e21', { recursive: true });
await writeFile('bench/e21/taps.json', JSON.stringify(out, null, 1));
for (const r of out) console.log(JSON.stringify(r));
