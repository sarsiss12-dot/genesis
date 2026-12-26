// ENDÜSTRİ-1 e2e: the ore of a deposit in the mine's card and the tile card, before and after the precise survey, the
// by-product technology, the map filter by a component, HUD 70/100/120 % at 640x360 and 863x360, land and sea bed, and
// an old save. Buttons are tapped (touch, DPR 2, Chromium emulation of an Android landscape phone; a real device is NOT
// run: KI-0001 / KI-0063).
// Set-up, declared: the test writes two components into the starter iron ore, gives technologies, a powered refinery
// module's count and an iron target. What the cards then say follows from the simulation alone.
import { mkdir, readFile } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/KOMPLEKS-3.1-ENDUSTRI-1/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const CASES = [
  { name: 'land 863x360', id: 'land-863x360', viewport: { width: 863, height: 360 }, seed: 't1-a' },
  { name: 'land 640x360', id: 'land-640x360', viewport: { width: 640, height: 360 }, seed: 't1-a' },
  { name: 'subsea 863x360', id: 'subsea-863x360', viewport: { width: 863, height: 360 }, seed: 'k1-ui', sea: true },
  { name: 'subsea 640x360', id: 'subsea-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-ui', sea: true },
];

export async function runE1(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const jobs = [...CASES.map((c) => [c.id, c.name, c.viewport, (p) => one(p, baseUrl, c, c.name, check)]), ['legacy-v15', 'v15 save', { width: 863, height: 360 }, (p) => legacy(p, baseUrl, check)]];
  for (const [id, name, viewport, go] of jobs.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await go(page);
    } catch (e) {
      check(`e1 (${name}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/e1-${id}-stopped.png` });
    }
    check(`e1 (${name}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
const text = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join(' | '), sel);
/** The first mine complex of the player, its card open on the tile. */
const openMine = (page) =>
  page.evaluate(() => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    const sec = body.sectors.find((q) => q.owner === g.player && q.macro?.some((c) => c.modules.some((m) => m.type === 'mine')));
    const c = sec.macro.find((x) => x.modules.some((m) => m.type === 'mine'));
    g.focusSurface(body.id, sec.index);
    g.openComplex(body.id, sec.index, c.id);
    g.hudUi.renderCard();
    return { sector: sec.index, complex: c.id };
  });
const learn = (page, ...t) =>
  page.evaluate((t) => {
    const g = window.__genesis.game;
    const r = g.state.states.find((x) => x.id === g.player).research;
    r.done = [...new Set([...r.done, ...t])].sort();
    // Technologies come in at a whole hour: the card is drawn anew then.
    for (let q = 0; q < 60; q++) g.session.tick();
    g.hudUi.renderCard();
  }, t);
const hours = async (page, n) => {
  for (let h = 0; h < n; h += 6) await page.evaluate(() => { const g = window.__genesis.game; for (let q = 0; q < 360; q++) g.session.tick(); });
  await page.evaluate(() => window.__genesis.game.hudUi.renderCard());
};

async function one(page, baseUrl, c, n, check) {
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  await page.goto(baseUrl);
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  if (c.sea) await page.getByRole('button', { name: /Sucul/ }).first().tap();
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', c.seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 300);
  // Set-up (see the head of this file).
  const mine = await openMine(page);
  await page.evaluate(({ sector, complex }) => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    const v = body.veins.find((x) => x.resource === 'iron' && x.layer === 'surface' && x.sectors.includes(sector));
    v.ore = { g: 500000, with: [['titanium', 30000], ['gold', 40]] };
    g.submit({ issuer: g.player, cmd: { type: 'complex', bodyId: body.id, sector, op: 'target', complex, res: 'iron', fallback: true } });
    const st = g.state.states.find((x) => x.id === g.player);
    st.research.done = st.research.done.filter((t) => t !== 'B_GEO_SURVEY');
  }, mine);
  await hours(page, 6);
  await wait(page);

  const card = '[data-role="mine-target"] [data-role="ore-card"]';
  const a = { all: await text(page, card), name: await text(page, `${card} [data-role="ore-name"]`), whole: await text(page, '#card') };
  await page.locator(card).scrollIntoViewIfNeeded();
  await shot('01-ore-analysed');
  check(`e1 (${n}): an analysed ore shows its name, method, an estimated grade and that the rest is not told apart, and no hint of its components`, /Demir cevheri.*0–100 m/.test(a.name) && (c.sea ? /deniz tabanı/ : /açık ocak/).test(a.name) && /Tenör ~%50/.test(a.all) && /ayırt edilmedi/.test(a.all) && !/titanyum|Ti |Altın|Au|g\/t/i.test(a.all), a.all);

  await learn(page, 'B_GEOLOGY', 'B_GEO_SURVEY');
  await wait(page);
  const b = await page.evaluate((s) => ({ parts: [...document.querySelectorAll(`${s} .ore-part`)].map((e) => [e.dataset.res, e.textContent]), lock: document.querySelector(`${s} [data-role="ore-lock"]`)?.textContent, grade: document.querySelector(`${s} [data-role="ore-grade"]`)?.textContent }), card);
  await page.locator(card).scrollIntoViewIfNeeded();
  await shot('02-ore-measured-locked');
  check(`e1 (${n}): the precise survey names the components with share and mass (traces in g/t, small masses in kg or t) and what separating them takes`, b.parts.length === 2 && b.parts[0][0] === 'titanium' && /%3/.test(b.parts[0][1]) && /40 g\/t/.test(b.parts[1][1]) && /(kg|t)$/.test(b.parts[1][1]) && /kilitli: Yan ürün ayrıştırma/.test(b.lock) && !/~/.test(b.grade), JSON.stringify(b));

  // Every HUD size: nothing of the card leaves the panel sideways, the mine's choices stay tappable.
  const fit = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); g.hudUi.renderCard(); }, k);
    await wait(page, 200);
    await page.locator(card).scrollIntoViewIfNeeded();
    fit.push(await page.evaluate(([s, k]) => {
      const p = document.getElementById('card').getBoundingClientRect();
      const out = [...document.querySelectorAll(`${s}, ${s} *`)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && (r.left < p.left - 1 || r.right > p.right + 1)).length;
      return { k, out, screen: p.left >= -1 && p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1, h: Math.round(document.querySelector(s).getBoundingClientRect().height) };
    }, [card, k]));
    if (k !== 100) await shot(`03-hud${k}`);
  }
  check(`e1 (${n}): the ore block fits the card at HUD 70, 100 and 120 %`, fit.every((f) => !f.out && f.screen && f.h > 20 && f.h < 170), JSON.stringify(fit));

  // By-products: technology and a working refinery.
  await learn(page, 'B_EXTRACTION', 'B_REFINING', 'B_RARE', 'B_SEPARATION');
  const before = await page.evaluate(({ sector }) => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((q) => q.id === g.state.homeBodyId);
    const sec = body.sectors[sector];
    const m = sec.macro.flatMap((x) => x.modules);
    const st = g.state.states.find((x) => x.id === g.player);
    const add = (type) => { const like = m.find((x) => x.type === 'mine'); const cx = sec.macro.find((x) => x.modules.includes(like)); cx.modules.push({ ...structuredClone(like), id: g.state.nextId++, type, units: 1 }); sec.buildings[type] = (sec.buildings[type] ?? 0) + 1; };
    add('refinery');
    // BİLİM-1: the technology opens the separation column; declared set-up: it is fitted already.
    window.__genesis.equip();
    window.__genesis.setStock({ titanium: 0 });
    const stock = st.life.colonies[0].stock;
    return { titanium: stock.titanium ?? 0, found: !!st.found?.titanium };
  }, mine);
  await hours(page, 48);
  await wait(page);
  const d = await page.evaluate(() => {
    const g = window.__genesis.game;
    const st = g.state.states.find((x) => x.id === g.player);
    return { ti: st.life.colonies[0].stock.titanium ?? 0, by: document.querySelector('[data-role="mine-by"]')?.textContent ?? '', lock: document.querySelector('[data-role="ore-lock"]')?.textContent ?? '', found: st.found?.titanium?.tick ?? null };
  });
  await page.locator(card).scrollIntoViewIfNeeded();
  await shot('04-by-product');
  check(`e1 (${n}): with the technology and a refinery the by-product arrives in the stock and stands in the card`, before.titanium === 0 && d.ti > 0 && /çalışan rafineri ayırır/.test(d.lock) && /Titanyum \+\d+ t/.test(d.by) && d.found !== null, JSON.stringify({ before, d }));

  // The map filter: a component is a choice, and leaves the ores that hold it.
  await page.evaluate(() => document.querySelectorAll('.discovery').forEach((e) => e.remove()));
  await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.setOverlay('survey', true); g.hudUi.openModule('map'); });
  const pick = page.locator('#module-panel [data-element="titanium"]');
  await pick.scrollIntoViewIfNeeded();
  await shot('05-filter-list');
  await pick.tap();
  await page.evaluate(() => window.__genesis.game.hudUi.openModule(null));
  await page.evaluate(({ sector }) => { const g = window.__genesis.game; g.selection = null; g.hudUi.tile.close?.(); g.focusSurface(g.state.homeBodyId, sector); g.camera.zoom *= 0.6; }, mine);
  await page.waitForFunction(() => window.__genesis.veinMarks().length > 0, null, { timeout: 5000 }).catch(() => {});
  await wait(page, 400);
  const m = await page.evaluate(() => ({ marks: window.__genesis.veinMarks().map((x) => x.symbol), items: window.__genesis.game.hudUi.overlay.survey.flatMap((s) => s.items.map((x) => [s.sector, x.res])) }));
  await shot('05-filter-titanium');
  check(`e1 (${n}): the filter by a component keeps the ores known to hold it, and only them`, m.items.some(([i, r]) => i === mine.sector && r === 'iron') && m.items.every(([, r]) => ['iron', 'titanium', 'aluminum'].includes(r)) && m.marks.includes('Fe') && !m.marks.includes('Cu'), JSON.stringify(m));

  // A tapped tile with the mineral layer on: one short line per deposit.
  await page.evaluate(({ sector }) => { const g = window.__genesis.game; g.hudUi.openModule(null); g.hudUi.setOverlay('survey', true); g.selection = { kind: 'sector', bodyId: g.state.homeBodyId, index: sector }; g.hudUi.renderCard(); }, mine);
  await wait(page);
  const g0 = await text(page, '[data-role="card-grade"]');
  await shot('06-tile-card');
  check(`e1 (${n}): the tile card tells grade and components of what was read`, /Fe tenör %50 · \+Ti %3 \+Au 40 g\/t/.test(g0), g0);
  // Far, middle, near with the layer on: symbols of one size, apart.
  const zoom = [];
  for (const [k, z] of [['far', 0.05], ['mid', 0.35], ['near', 1]]) {
    await page.evaluate(([i, z]) => { const g = window.__genesis.game; g.hudUi.element = null; g.hudUi.setOverlay('survey', true); g.selection = null; g.focusSurface(g.state.homeBodyId, i); g.camera.zoom *= z; g.hudUi.renderCard(); }, [mine.sector, z]);
    await wait(page, 400);
    zoom.push(await page.evaluate((k) => { const a = window.__genesis.veinMarks(); return { k, n: a.length, size: [...new Set(a.map((x) => x.size))], over: a.some((p, i) => a.some((q, j) => j > i && Math.abs(p.x - q.x) < 16 && Math.abs(p.y - q.y) < 16)) }; }, k));
    await shot(`07-minerals-${k}`);
  }
  check(`e1 (${n}): deposits are marked at far, middle and near zoom, in one size, never over each other`, zoom.every((x) => x.n > 0 && x.size.length === 1 && !x.over), JSON.stringify(zoom));
  await page.evaluate(() => {
    const G = window.__genesis;
    G.game.save();
    G.game.load();
  });
  await wait(page, 500);
  const same = await page.evaluate(({ sector }) => { const g = window.__genesis.game; const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId); const v = b.veins.find((x) => x.resource === 'iron' && x.layer === 'surface' && x.sectors.includes(sector)); return { ore: v?.ore, dug: v?.dug }; }, mine);
  check(`e1 (${n}): saved and loaded, the ore and what was won from it are the same`, JSON.stringify(same.ore) === JSON.stringify({ g: 500000, with: [['titanium', 30000], ['gold', 40]] }) && same.dug > 0, JSON.stringify(same));
}

/** A real save of KOMPLEKS-2.1 opened from the menu: its deposits are one plain component each. */
async function legacy(page, baseUrl, check) {
  const file = await readFile(new URL('../tests/fixtures/save-v15-k21-species.json', import.meta.url), 'utf8');
  const old = JSON.parse(file).state;
  await page.goto(`${baseUrl}/`);
  await page.evaluate((t) => localStorage.setItem('genesis.save.quick', t), file);
  await page.reload();
  await page.tap('#menu [data-role="continue"]');
  await page.waitForFunction((t) => window.__genesis?.game?.state.tick > t, old.tick);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await openMine(page);
  await learn(page, 'B_GEOLOGY', 'B_GEO_SURVEY');
  await wait(page, 400);
  const r = await page.evaluate(() => {
    const g = window.__genesis.game;
    return { schema: g.state.schema, plain: g.state.bodies.every((b) => (b.veins ?? []).every((v) => v.ore && !v.ore.with)), geology: g.state.bodies.find((b) => b.id === g.state.homeBodyId).geology, card: document.querySelector('[data-role="ore-card"]')?.textContent ?? '' };
  });
  await page.locator('[data-role="ore-card"]').first().scrollIntoViewIfNeeded().catch(() => {});
  await page.screenshot({ path: `${SHOTS}10-legacy-v15.png` });
  check('e1 (v15 save): an old world opens with its own geology, every deposit one plain component, and the card says so', r.schema === 27 && r.geology === 2 && r.plain && /Yan bileşen yok/.test(r.card), JSON.stringify(r));
}
