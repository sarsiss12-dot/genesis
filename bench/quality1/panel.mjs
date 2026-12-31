import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseline = process.argv.includes('--baseline');
const broad = process.argv.includes('--broad');
const phase = baseline ? 'before' : 'after';
const port = baseline ? 4194 : 4195;
const origin = process.env.Q1_URL ?? `http://127.0.0.1:${port}/`;
const root = new URL(`../../docs/screenshots/GENESIS-QUALITY-1/${phase}/`, import.meta.url);
await mkdir(root, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.Q1_CHROMIUM });
const tests = [];
const screens = [[640, 70], [640, 100], [640, 120], [863, 70], [863, 100], [863, 120], [1280, 100]];
const runs = baseline ? [...screens, [640, 100, true]] : screens;
let extrasFailed = false;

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

async function exercise(page, run) {
  const card = page.locator('#card');
  const tap = selector => page.locator(selector).first().tap();
  const check = async (label, task) => {
    try {
      run.extra.push({ label, ok: true, detail: await task() });
    } catch (error) {
      extrasFailed = true;
      run.extra.push({ label, ok: false, error: error.message });
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    }
  };
  const open = async (id, label) => {
    const button = page.locator('#modules [data-module="' + id + '"]');
    if (await button.isVisible()) await button.tap();
    else {
      await tap('#modules .mod-more');
      await page.locator('#hud-drop').getByRole('button', { name:label, exact:true }).tap();
    }
  };
  const closes = async (id, shot) => {
    const c=page.locator('#'+id+' .close').first();
    await c.waitFor();
    const box=await hit(c);
    assert(box.points.every(p=>p.contained),JSON.stringify(box));
    assert(box.bounds.height >= 43.9 && box.bounds.width >= 43.9,JSON.stringify(box));
    if (shot) await page.screenshot({path:new URL(shot+'-'+run.width+'-hud'+run.hud+'.png',root).pathname,scale:'css'});
    await c.tap();
    await page.locator('#'+id).waitFor({state:'hidden'});
    return box;
  };
  run.extra = [];
  await check('economy scroll and footer hit', async () => {
    await tap('[data-role="economy-toggle"]');
    await tap('#economy-panel [data-tab="res"]');
    const pane=page.locator('#economy-panel .ep-pane').first();
    const r=await pane.boundingBox();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
    await page.mouse.wheel(0,620);
    await page.waitForTimeout(180);
    const scroll=await pane.evaluate(x=>[x.scrollTop,x.clientHeight,x.scrollHeight]);
    if(scroll[2]>scroll[1]+4) assert(scroll[0]>0,JSON.stringify(scroll));
    return {scroll,hit:await closes('economy-panel')};
  });
  await check('life and live tick', async () => {
    await open('species','Tür');
    await tap('#life-panel [data-role="lp-tab-work"]');
    await page.keyboard.press('4');
    await page.waitForTimeout(360);
    const h=await closes('life-panel',run.width===640&&run.hud===120?'life':null);
    await page.keyboard.press('Space');
    return h;
  });
  for (const [module,label] of [['research','Araştırma'],['vehicles','Araçlar'],['map','Harita'],['units','Birlikler']]) {
    await check(module, async () => {
      await open(module,label);
      return closes('module-panel',run.width===863&&run.hud===100?module:null);
    });
  }
  await check('unit drawer escapes without losing map selection', async () => {
    await tap('[data-role="units-tab"]');
    await page.locator('#card.units-drawer').waitFor();
    const before=await page.evaluate(()=>window.__genesis.game.selection);
    await page.keyboard.press('Escape');
    await page.locator('#card:not(.units-drawer)').waitFor();
    const after=await page.evaluate(()=>window.__genesis.game.selection);
    assert.deepEqual(before,after);
    return { before, after };
  });
  if (run.width===640 && run.hud===100) await check('material link goes back to the same tile preview', async () => {
    const choice=card.locator('[data-role="tp-build"]:not([disabled])').first();
    await choice.tap();
    await tap('#card [data-role="tp-family"][data-family="mine"]');
    const source=card.locator('[data-role="tp-cost"] .mat-link').first();
    await source.tap();
    await page.locator('#economy-panel [data-role="mat-back"]').first().waitFor();
    await page.screenshot({path:new URL('material-link-640.png',root).pathname,scale:'css'});
    await tap('#economy-panel [data-role="mat-back"]');
    await source.waitFor();
    await page.screenshot({path:new URL('material-return-640.png',root).pathname,scale:'css'});
    await tap('#card [data-role="tp-cancel"]');
    return { resumed:true };
  });
}

try {
  for (const [width,hud,auditDriver = false] of runs) {
    const height = width === 1280 ? 720 : 360;
    const page = await browser.newPage({ viewport: { width,height }, deviceScaleFactor: width === 1280 ? 1 : 2, isMobile: width !== 1280, hasTouch: true });
    page.setDefaultTimeout(18000);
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
    run.openSides = await page.evaluate(() => ['card','economy-panel'].filter(id => {
      const el=document.getElementById(id);
      return el.getClientRects().length && getComputedStyle(el).visibility==='visible';
    }));
    await page.screenshot({ path: new URL(`economy-${width}-hud${hud}${auditDriver ? "-audit-driver" : ""}.png`,root).pathname, scale: 'css' });
    const started = performance.now();
    try {
      await close.tap({ timeout:6500 });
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
      if (width === 1280) assert(run.openSides.includes('card') && run.openSides.includes('economy-panel'));
      if (broad) await exercise(page,run);
      if (width === 640 && hud === 100) await page.screenshot({ path: new URL('economy-return-640.png',root).pathname, scale:'css' });
    }
    console.log(width,hud,auditDriver,run.closed,run.hit.points[0]);
    await page.close();
  }
} finally {
  await writeFile(new URL(baseline ? 'baseline/panel.json' : broad ? 'panel-broad.json' : 'panel.json',import.meta.url),
    JSON.stringify({ revision: process.env.Q1_REV, chromium: browser.version(), tests },null,2)+'\n');
  await browser.close();
}
if(extrasFailed) process.exitCode=1;
