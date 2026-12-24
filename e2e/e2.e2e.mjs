// ENDÜSTRİ-2 e2e: the collector's card (regimes, yield, cost, source choice), the marks of the surroundings on the map,
// the processes of a class side by side (wish, one process, missing input), the stock filter, HUD 70/100/120 % at
// 640x360 and 863x360, land and sea bed, mechanical and bio-organic, and a real ENDÜSTRİ-1 save.
// Buttons are tapped (touch, DPR 2, Chromium emulation of an Android landscape phone; a real device is NOT run).
// Set-up, declared: the test puts a collector and a refinery module into the starter mine complex, and stock and technologies that a
// colony has only later. What the cards then say, and what the hours bring, follows from the simulation alone.
import { mkdir, readFile } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/ENDUSTRI-2/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const CASES = [
  { name: 'land 863x360', id: 'land-863x360', viewport: { width: 863, height: 360 }, seed: 't1-a' },
  { name: 'land bio-organic 640x360', id: 'land-bio-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-ui', bio: true },
  { name: 'subsea 640x360', id: 'subsea-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-ui', sea: true },
  { name: 'subsea bio-organic 863x360', id: 'subsea-bio-863x360', viewport: { width: 863, height: 360 }, seed: 'k1-sea', sea: true, bio: true },
];

export async function runE2(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const jobs = [...CASES.map((c) => [c.id, c.name, c.viewport, (p) => one(p, baseUrl, c, c.name, check)]), ['legacy-v17', 'v17 save', { width: 863, height: 360 }, (p) => legacy(p, baseUrl, check)]];
  for (const [id, name, viewport, go] of jobs.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await go(page);
    } catch (e) {
      check(`e2 (${name}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/e2-${id}-stopped.png` });
    }
    check(`e2 (${name}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
const text = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join(' | '), sel);
const hours = async (page, n) => {
  for (let h = 0; h < n; h += 6) await page.evaluate((k) => { const g = window.__genesis.game; for (let q = 0; q < k * 60; q++) g.session.tick(); }, Math.min(6, n - h));
  await page.evaluate(() => { const g = window.__genesis.game; document.querySelectorAll('.discovery').forEach((e) => e.remove()); g.hudUi.renderCard(); if (g.economyPanel.open) g.economyPanel.render(); });
};
/** Puts a collector into the first mine complex of the player and opens its card. */
const setUp = (page) =>
  page.evaluate(() => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    const sec = body.sectors.find((q) => q.owner === g.player && q.macro?.some((c) => c.modules.some((m) => m.type === 'mine')));
    const c = sec.macro.find((x) => x.modules.some((m) => m.type === 'mine'));
    const like = c.modules.find((m) => m.type === 'mine');
    c.modules.push({ ...structuredClone(like), id: g.state.nextId++, type: 'collector', units: 2 });
    sec.buildings.collector = (sec.buildings.collector ?? 0) + 2;
    c.modules.push({ ...structuredClone(like), id: g.state.nextId++, type: 'refinery', units: 1 });
    sec.buildings.refinery = (sec.buildings.refinery ?? 0) + 1;
    g.focusSurface(body.id, sec.index);
    g.openComplex(body.id, sec.index, c.id);
    g.hudUi.renderCard();
    return { sector: sec.index, complex: c.id };
  });
const fits = (page, sel, box) =>
  page.evaluate(([s, box]) => {
    const p = document.querySelector(box).getBoundingClientRect();
    const all = [...document.querySelectorAll(`${s}, ${s} *`)].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
    const small = [...document.querySelectorAll(`${s} button`)].filter((b) => { const r = b.getBoundingClientRect(); return r.width < 28 || r.height < 26; }).length;
    return { out: all.filter((r) => r.left < p.left - 1 || r.right > p.right + 1).length, small, screen: p.left >= -1 && p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1 };
  }, [sel, box]);

async function one(page, baseUrl, c, n, check) {
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  await page.goto(baseUrl);
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  if (c.sea) await page.getByRole('button', { name: /Sucul/ }).first().tap();
  if (c.bio) await bioHands(page);
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', c.seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  if (c.id === 'land-863x360') {
    const t = await page.evaluate(() => { const e = document.querySelector('[data-role="abundance"]'); e.scrollIntoView({ block: 'center' }); return e.parentElement.textContent; });
    await shot('00-abundance');
    check(`e2 (${n}): the abundance setting says that it changes deposits only`, /Yalnız ◆ sonlu yatakları etkiler; ∞ çevresel ve ↻ yenilenebilir/.test(t), t.slice(-200));
  }
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 300);
  const at = await setUp(page);
  await hours(page, 3);
  await wait(page);

  // The collector's card.
  const card = '[data-role="collect-card"]';
  const offers = await page.evaluate(() => [...document.querySelectorAll('[data-role="collect-pick"]')].map((b) => [b.dataset.src, b.textContent, b.getAttribute('aria-label')]));
  const none = await text(page, '[data-role="collect-missing"]');
  await page.locator(card).scrollIntoViewIfNeeded();
  await shot('01-collector');
  check(`e2 (${n}): the card offers the tile's own sources with regime mark, yield and suitability, and names what the tile does not have`, offers.length >= 2 && offers.some((o) => o[0] === 'stone') && offers.every((o) => (o[0].startsWith('brine') ? /kilitli/ : o[0] === 'flora' ? /↻/ : /∞/).test(o[1]) && /verim %/.test(o[2]) && /uygun|zayıf/.test(o[2])) && (!offers.some((o) => o[0].startsWith('brine')) || /araştırma gerekli/.test(await text(page, '[data-role="collect-lock"]'))) && (offers.length === 10 || /Bu karoda yok/.test(none)), JSON.stringify({ offers, none }));
  const mine = await text(page, '[data-role="mine-info"]');
  check(`e2 (${n}): the mine beside it is marked as a finite deposit with its reserve`, /◆ sonlu yatak · ~?[\d.]+ t kalan/.test(mine), mine);

  // A chosen source brings what its hours say; nothing leaves the deposits for it.
  const b0 = await page.evaluate(() => { const g = window.__genesis.game; const c = g.state.states.find((s) => s.id === g.player).life.colonies[0]; window.__genesis.setStock({ silicate: Math.min(c.stock.silicate ?? 0, 500) }); return { env: c.gross?.env?.stone ?? 0 }; });
  await page.locator('[data-role="collect-pick"][data-src="stone"]').tap();
  await hours(page, 12);
  await wait(page);
  const a = await page.evaluate(() => {
    const g = window.__genesis.game;
    const c = g.state.states.find((s) => s.id === g.player).life.colonies[0];
    return { env: c.gross?.env?.stone ?? 0, real: document.querySelector('[data-role="collect-real"]')?.textContent, name: document.querySelector('[data-role="collect-name"]')?.textContent, info: document.querySelector('[data-role="collect-info"]')?.textContent, regime: document.querySelector('[data-role="collect-regime"]')?.textContent, all: document.querySelector('[data-role="collect-card"]').textContent };
  });
  await page.locator(card).scrollIntoViewIfNeeded();
  await shot('02-stone-chosen');
  check(`e2 (${n}): tapped, the chosen source is worked: output, energy per tonne, cost against a deposit, and an open flow that is never a number without end`, a.env > b0.env && /∞ Yüzey taşı/.test(a.name) && /kWh\/t/.test(a.info) && /katı emek ve enerji/.test(a.info) && /tükenmez açık akış/.test(a.regime) && !/Infinity|NaN/.test(a.all) && /[1-9]/.test(a.real), JSON.stringify(a).slice(0, 400));
  const fit = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); g.hudUi.renderCard(); }, k);
    await wait(page, 200);
    await page.locator(card).scrollIntoViewIfNeeded();
    fit.push({ k, ...(await fits(page, card, '#card')) });
    if (k !== 100) await shot(`03-collector-hud${k}`);
  }
  check(`e2 (${n}): the card fits at HUD 70, 100 and 120 %`, fit.every((f) => !f.out && f.screen && (f.k === 70 || !f.small)), JSON.stringify(fit));

  // On the map.
  const zoom = [];
  for (const [k, z] of [['near', 1], ['mid', 0.4], ['far', 0.06]]) {
    await page.evaluate(([i, z]) => { const g = window.__genesis.game; g.hudUi.setOverlay('survey', true); g.focusSurface(g.state.homeBodyId, i); g.camera.zoom *= z; g.selection = { kind: 'sector', bodyId: g.state.homeBodyId, index: i }; g.hudUi.renderCard(); }, [at.sector, z]);
    await wait(page, 450);
    zoom.push(await page.evaluate((i) => { const l = window.__genesis.envMarks(); return { own: l.filter((m) => m.sector === i).map((m) => m.text), over: l.some((p, a) => l.some((q, b) => b > a && Math.abs(p.x - q.x) < 20 && Math.abs(p.y - q.y) < 14)) }; }, at.sector));
    await shot(`04-map-${k}`);
  }
  check(`e2 (${n}): with the mineral layer the selected tile shows its surroundings with ∞ or ↻ apart from the square deposits, not over each other`, zoom[0].own.length >= 2 && zoom[0].own.every((t) => /^[∞↻] /.test(t)) && !zoom[0].over, JSON.stringify(zoom));

  // The processes of the structural alloy side by side.
  await page.evaluate(() => {
    const g = window.__genesis.game;
    const st = g.state.states.find((s) => s.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'B_REFINING', 'B_ALLOYS'])].sort();
    // BİLİM-1: what the technologies open is equipment; declared set-up: it is fitted already.
    window.__genesis.equip();
    window.__genesis.setStock({ iron: 2500, carbon: 1500, silicon: 900, aluminum: 1500, copper: 1200, steel: 300 });
    g.hudUi.setOverlay('survey', false);
    g.selection = null;
    g.hudUi.openModule('economy');
  });
  // ENDÜSTRİ-2.1: the module opens on the production summary; the stock list is the tab beside it.
  await page.locator('#economy-panel [data-tab="res"]').tap();
  await page.waitForSelector('[data-role="ep-filter"]');
  const rows = async (k) => { await page.locator(`[data-filter="${k}"]`).tap(); await wait(page, 120); return page.evaluate(() => [...document.querySelectorAll('[data-role="ep-stock"] tbody tr')].map((r) => r.dataset.material)); };
  const [raw, made, short, all] = [await rows('raw'), await rows('made'), await rows('short'), await rows('all')];
  check(`e2 (${n}): the stock list filters raw, processed and short`, raw.includes('iron') && !raw.includes('steel') && made.includes('steel') && !made.includes('iron') && short.every((m) => all.includes(m)) && all.length > made.length, JSON.stringify({ raw, made, short, all: all.length }));
  await page.locator('[data-role="ep-stock"] tr[data-material="steel"]').tap();
  await page.locator('[data-role="ep-ways"]').scrollIntoViewIfNeeded();
  await shot('05-recipes-steel');
  const ways = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-way]')].map((b) => [b.dataset.way, b.textContent])));
  check(`e2 (${n}): four real structural alloys side by side: inputs, waste, energy, labour, cost, properties; the one without its input says so`, Object.keys(ways).length === 4 && Object.values(ways).every((t) => /kWh\/t/.test(t) && /kişi-sa\/t/.test(t) && /maliyet/.test(t)) && /Karbon çeliği/.test(ways.steel) && /5 alüminyum → 2 t \+ 3 t artık/.test(ways['steel.aluminum']) && /kütle %60/.test(ways['steel.aluminum']) && !/çeliği/i.test(ways['steel.nickel']) && /eksik girdi: nikel/.test(ways['steel.nickel']), JSON.stringify(ways).slice(0, 700));
  const fit2 = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); g.economyPanel.render(); }, k);
    await wait(page, 200);
    await page.locator('[data-role="ep-ways"]').scrollIntoViewIfNeeded();
    fit2.push({ k, ...(await fits(page, '[data-role="ep-ways"]', '.economy-panel')) });
    if (k === 120) await shot('06-recipes-hud120');
  }
  check(`e2 (${n}): the comparison fits at HUD 70, 100 and 120 %`, fit2.every((f) => !f.out && f.screen && !f.small), JSON.stringify(fit2));
  await page.locator('[data-role="ep-prefer"] [data-prefer="light"]').scrollIntoViewIfNeeded();
  await page.locator('[data-role="ep-prefer"] [data-prefer="light"]').tap();
  await hours(page, 48);
  await page.locator('[data-role="ep-quality"]').scrollIntoViewIfNeeded().catch(() => {});
  await wait(page);
  const q = await page.evaluate(() => { const g = window.__genesis.game; const c = g.state.states.find((s) => s.id === g.player).life.colonies[0]; return { prefer: c.prefer?.steel, quality: c.stores.map((s) => s.quality?.steel).find((q) => q), line: document.querySelector('[data-role="ep-quality"]')?.textContent ?? '', on: document.querySelector('[data-prefer="light"]')?.getAttribute('aria-pressed') }; });
  await shot('07-light-steel');
  check(`e2 (${n}): the wish for a light alloy is followed and the stock tells its mixed quality`, q.prefer === 'light' && q.on === 'true' && q.quality?.[0] < 1000 && q.quality[0] >= 600 && /ağırlıklı ortalama.*kütle %/.test(q.line), JSON.stringify(q));

  // LOJİSTİK-1.1: the detail fills the pane; the list with tailings and flow is one step back.
  await page.locator('[data-role="mat-back"]').tap();
  // 2B: the tailings of the mines, what is known of them, the way with them, and the flow of the last hour.
  const heap = () => page.evaluate(() => {
    const g = window.__genesis.game;
    const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId);
    const c = g.state.states.find((s) => s.id === g.player).life.colonies[0];
    const mine = b.sectors.filter((q) => q.owner === g.player && q.heap);
    return { t: mine.reduce((a, q) => a + q.heap.t, 0), parts: mine.reduce((a, q) => a + Object.values(q.heap.parts ?? {}).reduce((x, v) => x + v, 0), 0), back: mine.reduce((a, q) => a + (q.heap.back ?? 0), 0), rework: c.gross?.rework ?? 0, way: c.tailings ?? 'auto', text: document.querySelector('[data-role="ep-tailings"]')?.textContent ?? '' };
  });
  const h0 = await heap();
  const mark = () => page.evaluate(() => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); st.research.done = [...new Set([...st.research.done, 'B_GEOLOGY', 'B_GEO_SURVEY', 'B_EXTRACTION', 'B_RARE', 'B_SEPARATION'])].sort(); window.__genesis.equip(); });
  // Declared set-up: 400 t of titanium in a heap of 90,000 t, as years of digging leave it, and the technology.
  await page.evaluate(() => { const g = window.__genesis.game; const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId); const q = b.sectors.find((x) => x.owner === g.player && x.heap); q.heap.t += 90400; q.heap.parts = { ...q.heap.parts, titanium: (q.heap.parts?.titanium ?? 0) + 400 }; window.__genesis.setStock({ titanium: 0 }); g.economyPanel.render(); });
  const h1 = await heap();
  await mark();
  await page.locator('[data-role="ep-tailings-way"]').scrollIntoViewIfNeeded();
  await page.locator('[data-tail="fill"]').tap();
  await hours(page, 24);
  if (!(await page.locator('[data-role="ep-flow"]').evaluate((d) => d.open))) await page.locator('[data-role="ep-flow"] summary').tap();
  await wait(page, 200);
  const h2 = await heap();
  const flow = await text(page, '[data-role="ep-flow"]');
  check(`e2 (${n}): digging leaves a heap; its contents are read only with the survey, then won back and the rock filled back`, h0.t > 0 && /ayırt edilmedi/.test(h1.text) && !/Ti /.test(h1.text) && h2.way === 'fill' && h2.back > 0 && h2.t < h1.t && h2.rework > 0 && h2.parts < h1.parts + 50 && /geri kazanılan/.test(h2.text), JSON.stringify({ h0, h1, h2 }));
  check(`e2 (${n}): the flow of the last hour names what was dug, won back and made, with its input and waste`, /son saat/.test(flow) && /Artıktan: .*\+\d+ t/.test(flow) && /(◆ Maden|Çevre): /.test(flow), flow);
  const fit3 = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); g.economyPanel.render(); }, k);
    await wait(page, 200);
    await page.locator('[data-role="ep-tailings"]').scrollIntoViewIfNeeded();
    fit3.push({ k, ...(await fits(page, '[data-role="ep-tailings"]', '.economy-panel')) });
    if (k !== 70) await shot(k === 120 ? '08-tailings-hud120' : '08-tailings');
  }
  check(`e2 (${n}): tailings and flow fit at HUD 70, 100 and 120 %`, fit3.every((f) => !f.out && f.screen && (f.k === 70 || !f.small)), JSON.stringify(fit3));
  await page.locator('[data-role="ep-flow"] summary').scrollIntoViewIfNeeded();
  await shot('09-flow');

  if (offers.some((o) => o[0] === 'brine')) {
    await page.evaluate(([sector, complex]) => {
      const g = window.__genesis.game;
      const st = g.state.states.find((s) => s.id === g.player);
      st.research.done = [...new Set([...st.research.done, 'A_ECOLOGY', 'A_SOLVENT'])].sort();
      g.economyPanel.toggle(false);
      g.focusSurface(g.state.homeBodyId, sector);
      g.openComplex(g.state.homeBodyId, sector, complex);
      g.hudUi.renderCard();
    }, [at.sector, at.complex]);
    await wait(page);
    await page.locator('[data-role="collect-pick"][data-src="brine"]').scrollIntoViewIfNeeded();
    await page.locator('[data-role="collect-pick"][data-src="brine"]').tap();
    await hours(page, 48);
    await page.locator(card).scrollIntoViewIfNeeded();
    await wait(page);
    await shot('11-brine');
    const b = await page.evaluate((sector) => { const g = window.__genesis.game; const q = g.state.bodies.find((x) => x.id === g.state.homeBodyId).sectors[sector]; return { won: g.state.states.find((s) => s.id === g.player).life.colonies[0].gross.env.brine ?? 0, drawn: q.drawn?.brine ?? 0, text: document.querySelector('[data-role="collect-regime"]')?.textContent ?? '' }; }, at.sector);
    check(`e2 (${n}): with the technology magnesium is washed out of the sea, from a stock that shrinks and comes back`, b.won > 0 && b.drawn > 0 && /Yenilenebilir: karonun suyunda .*çözünmüş/.test(b.text), JSON.stringify(b));
  }

  const saved = await page.evaluate(() => { const G = window.__genesis; G.game.save(); const a = JSON.stringify(G.game.state.states.map((s) => s.life?.colonies)); G.game.load(); return a === JSON.stringify(G.game.state.states.map((s) => s.life?.colonies)); });
  check(`e2 (${n}): saved and loaded, source, wish and quality are the same`, saved);
}

async function bioHands(page) {
  const group = page.getByRole('group', { name: 'Üretim ve mimari' });
  for (const tab of await page.locator('#pregame [data-tab]').all()) {
    if (await group.isVisible().catch(() => false)) break;
    await tab.tap();
    await wait(page, 150);
  }
  await group.getByRole('button', { name: 'Biyo-organik' }).tap();
}

/** A real save of ENDÜSTRİ-1 opened from the menu. */
async function legacy(page, baseUrl, check) {
  const file = await readFile(new URL('../tests/fixtures/save-v17-e1-species.json', import.meta.url), 'utf8');
  const old = JSON.parse(file).state;
  await page.goto(`${baseUrl}/`);
  await page.evaluate((t) => localStorage.setItem('genesis.save.quick', t), file);
  await page.reload();
  await page.tap('#menu [data-role="continue"]');
  await page.waitForFunction((t) => window.__genesis?.game?.state.tick > t, old.tick);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await setUp(page);
  await hours(page, 6);
  await wait(page, 400);
  const r = await page.evaluate(() => {
    const g = window.__genesis.game;
    const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId);
    return { schema: g.state.schema, traits: !!b.traits, picks: [...document.querySelectorAll('[data-role="collect-pick"]')].map((x) => x.dataset.src) };
  });
  await page.screenshot({ path: `${SHOTS}10-legacy-v17.png` });
  check('e2 (v17 save): an ENDÜSTRİ-1 world opens, has its surroundings, and a collector finds them', r.schema === 25 && r.traits && r.picks.includes('stone'), JSON.stringify(r));
}
