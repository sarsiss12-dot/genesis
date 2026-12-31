import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseline = process.argv.includes('--baseline');
const phase = baseline ? 'before' : 'after';
const port = baseline ? 4194 : 4195;
const origin = process.env.Q1_URL ?? `http://127.0.0.1:${port}/`;
const root = new URL(`../../docs/screenshots/GENESIS-QUALITY-1/${phase}/`, import.meta.url);
await mkdir(root, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.Q1_CHROMIUM });
const tests = [];
const runs = baseline ? [[640, 100], [863, 120], [640, 100, true]] : [[640, 70], [640, 100], [640, 120], [863, 70], [863, 100], [863, 120], [1280, 100]];

async function hit(locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const points = [[r.left+r.width/2,r.top+r.height/2],[r.left+4,r.top+4],[r.right-4,r.bottom-4]];
    return { bounds: r.toJSON(), points: points.map(([x,y]) => {
      const target = document.elementFromPoint(x,y);
      return { x, y, contained: !!target && el.contains(target), owner: target?.closest('#card,#details,#economy-panel,#module-panel,#life-panel,#hud')?.id ?? null };
    }) };
  });
}

async function start(page) {
  await page.goto(new URL('?speed=0', origin).href);
  await page.locator('#menu [data-role="new"]').tap();
  await page.getByRole('group', { name: 'Biyokimya' }).getByRole('button', { name: /^Bor\s/ }).tap();
  await page.getByRole('group', { name: 'Çözücü (yaşam sıvısı)' }).getByRole('button', { name: /^Amonyak/ }).tap();
  await page.getByRole('button', { name: /Sucul/ }).first().tap();
  const group = page.getByRole('group', { name: 'Üretim ve mimari' });
  for (const tab of await page.locator('#pregame button[data-tab]').all()) {
    if (await group.isVisible()) break;
    await tab.tap();
  }
  await group.getByRole('button', { name: 'Biyo-organik' }).tap();
  await page.locator('#pregame button[data-tab="world"]').tap();
  for (const [label, value] of [['Tohum','k1-sea'],['Başlangıç nüfusu','3000']]) {
    const f = page.locator(`#pregame [aria-label="${label}"]`);
    await f.fill(value);
    await f.press('Enter');
  }
  await page.locator('#pregame [data-role="start"]').tap();
  await page.waitForFunction(() => window.__genesis?.game?.lastRenderStats);
}

async function tile(page, hud) {
  const p = await page.evaluate(hud => {
    const G = window.__genesis;
    const g = G.game;
    g.settings.hudScale = hud;
    g.applyHudSettings();
    const b = g.state.bodies.find(q => q.id === g.state.homeBodyId);
    const own = b.sectors.filter(q => q.owner === g.player && G.freeSlots(b.id, q.index) > 0);
    const q = own.find(q => q.buildings.mine) ?? own[0];
    g.focusSurface(b.id, q.index, .38, 51);
    g.unlock();
    const pt = G.groundScreen(b.id, q.index, .9, -13);
    g.camera.pan(innerWidth * .40 - pt.x, 185 - pt.y);
    return G.groundScreen(b.id, q.index, .9, -13);
  }, hud);
  await page.touchscreen.tap(p.x,p.y);
  await page.locator('#card [data-role="tp-build"]:not([disabled])').first().waitFor();
}

try {
  for (const [width,hud,auditDriver = false] of runs) {
    const height = width === 1280 ? 720 : 360;
    const page = await browser.newPage({ viewport: { width,height }, deviceScaleFactor: width === 1280 ? 1 : 2, isMobile: width !== 1280, hasTouch: true });
    page.setDefaultTimeout(6500);
    const run = { width, height, hud, auditDriver, seed: 'k1-sea', population: 3000, errors: [] };
    tests.push(run);
    page.on('pageerror', error => run.errors.push(error.message));
    await start(page);
    await tile(page,hud);
    await page.locator('#card [data-role="tp-build"]:not([disabled])').first().tap();
    await page.locator('#card [data-role="tp-family"][data-family="mine"]').tap();
    await page.locator('#card [data-role="tp-confirm"]').tap();
    const selection = await page.evaluate(() => {
      const g = window.__genesis.game;
      g.handleEvents(g.session.tick(), performance.now());
      return g.selection;
    });
    if (auditDriver) await page.evaluate(() => {
      const g = window.__genesis.game;
      g.selection = null;
      g.hudUi.cardKey = '';
      g.hudUi.renderCard();
    });
    await page.locator('[data-role="economy-toggle"]').tap();
    const close = page.locator('#economy-panel .close').first();
    await close.waitFor();
    run.hit = await hit(close);
    await page.screenshot({ path: new URL(`economy-${width}-hud${hud}${auditDriver ? "-audit-driver" : ""}.png`,root).pathname, scale: 'css' });
    const started = performance.now();
    try {
      await close.tap();
      await page.locator('#economy-panel').waitFor({ state:'hidden' });
      run.closed = true;
    } catch (error) {
      run.closed = false;
      run.error = String(error.message);
    }
    run.tapMs = Math.round(performance.now()-started);
    run.selectionRestored = JSON.stringify(selection) === JSON.stringify(await page.evaluate(() => window.__genesis.game.selection));
    if (!baseline) {
      assert(run.closed && run.hit.points.every(p => p.contained) && run.selectionRestored, JSON.stringify(run));
      assert.deepEqual(run.errors, []);
      if (width === 640 && hud === 100) await page.screenshot({ path: new URL('economy-return-640.png',root).pathname, scale:'css' });
    }
    console.log(width,hud,auditDriver,run.closed,run.hit.points[0]);
    await page.close();
  }
} finally {
  await writeFile(new URL(baseline ? 'baseline/panel.json' : 'panel.json',import.meta.url),
    JSON.stringify({ revision: process.env.Q1_REV, chromium: browser.version(), tests },null,2)+'\n');
  await browser.close();
}
