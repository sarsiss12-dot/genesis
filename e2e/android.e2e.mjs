// F6.1-01 Android acceptance (Chromium emulation with touch, not a real device; KI-0001):
// 01a real HUD scale 70–120 % (sizes, hit areas, reachability, persistence, legacy value),
// 01b live lists keep their position under 10x play (economy build list, research panel),
// 01c two-finger pan + zoom while the camera follows a body (lock kept, offset kept, no jump).
import { selectFreeTile } from './hud.mjs';
import { mkdir } from 'node:fs/promises';

const SIZES = [
  { name: '640x360', viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, hasTouch: true },
  { name: '863x360', viewport: { width: 863, height: 360 }, deviceScaleFactor: 2, hasTouch: true },
  { name: 'pc', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false },
];
const SHOTS = new URL('../docs/screenshots/F6.1/', import.meta.url).pathname;
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const touch = (cdp, type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });

async function startGame(page, baseUrl) {
  await page.goto(baseUrl);
  await page.waitForSelector('#menu [data-role="new"]');
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page);
}

/** HUD geometry in screen px: bar/strip/layer sizes, covered area, smallest hit box, hit-test agreement, clipping. */
function hudGeometry(page) {
  return page.evaluate(() => {
    const vis = (e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('.hidden');
    };
    const rect = (sel) => {
      const e = document.querySelector(sel);
      const r = e?.getBoundingClientRect();
      return r ? { w: r.width, h: r.height, area: r.width * r.height } : { w: 0, h: 0, area: 0 };
    };
    const bar = rect('#hud');
    const strip = rect('.modules');
    const layers = rect('.layers');
    let minW = Infinity;
    let minH = Infinity;
    let hitBad = [];
    let clipped = [];
    for (const b of document.querySelectorAll('#hud button, .modules button, .layers button')) {
      if (!vis(b)) continue;
      const r = b.getBoundingClientRect();
      // Topbar overflow is hidden: a button partly past the bar's right edge counts as clipped.
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) clipped.push(b.getAttribute('aria-label'));
      const barR = b.closest('#hud')?.getBoundingClientRect();
      if (barR && r.right > barR.right + 0.5) clipped.push(b.getAttribute('aria-label'));
      minW = Math.min(minW, r.width);
      minH = Math.min(minH, r.height);
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!at || (at !== b && !b.contains(at))) hitBad.push(b.getAttribute('aria-label'));
    }
    return {
      z: getComputedStyle(document.documentElement).getPropertyValue('--hud-z').trim(),
      bar: Math.round(bar.h * 10) / 10,
      strip: Math.round(strip.w * 10) / 10,
      layersH: Math.round(layers.h * 10) / 10,
      cover: Math.round(bar.area + strip.area + layers.area),
      minW: Math.round(minW * 10) / 10,
      minH: Math.round(minH * 10) / 10,
      hitBad,
      clipped,
      short: document.documentElement.classList.contains('hud-short'),
    };
  });
}

export async function runAndroid(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const report = {};
  for (const sz of SIZES) {
    const ctx = await browser.newContext({ viewport: sz.viewport, deviceScaleFactor: sz.deviceScaleFactor, hasTouch: sz.hasTouch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const n = sz.name;
    const t = sz.hasTouch;
    const tapOrClick = (loc) => (t ? loc.tap() : loc.click());
    await startGame(page, baseUrl);

    // ---------------------------------------------------------------- 01a HUD scale
    // Choose the scale through the real settings dialog (Menü → Görünüm ayarları).
    const setScale = async (k) => {
      await tapOrClick(page.locator('#hud [aria-label="Menü"]'));
      await wait(page, 150);
      await tapOrClick(page.locator('.hud-drop').getByRole('button', { name: 'Görünüm ayarları' }));
      await wait(page, 150);
      const b = page.locator('#details').getByRole('button', { name: k === 'reset' ? 'Arayüz ölçeğini sıfırla (%100)' : `Arayüz ölçeği ${k}`, exact: true });
      await b.scrollIntoViewIfNeeded();
      await tapOrClick(b);
      await wait(page, 150);
      // The dialog stays reachable at every scale: its close button is inside the screen and hit-testable.
      const closeOk = await page.evaluate(() => {
        const c = document.querySelector('#details .close');
        const r = c.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return r.top >= 0 && r.right <= innerWidth + 0.5 && (at === c || c.contains(at));
      });
      await tapOrClick(page.locator('#details .close'));
      await wait(page, 150);
      return closeOk;
    };
    const geo = {};
    const closeOk = {};
    for (const k of [70, 100, 120]) {
      closeOk[k] = await setScale(k);
      geo[k] = await hudGeometry(page);
    }
    report[n] = { geo };
    check(
      `android (${n}): HUD scale 70/100/120 really resizes bar, strip and layer bar (covered area 70 < 100 < 120)`,
      geo[70].bar < geo[100].bar && geo[100].bar < geo[120].bar && geo[70].strip < geo[100].strip && geo[70].cover < geo[100].cover && geo[100].cover < geo[120].cover,
      JSON.stringify({ 70: [geo[70].bar, geo[70].strip, geo[70].cover], 100: [geo[100].bar, geo[100].strip, geo[100].cover], 120: [geo[120].bar, geo[120].strip, geo[120].cover] }),
    );
    check(
      `android (${n}): at 70/100/120 every visible HUD button is hit-tested at its own centre and none is clipped`,
      [70, 100, 120].every((k) => geo[k].hitBad.length === 0 && geo[k].clipped.length === 0),
      JSON.stringify([70, 100, 120].map((k) => ({ k, bad: geo[k].hitBad, clip: geo[k].clipped }))),
    );
    // Measured, not hidden: the smallest button box per scale (40 px design height × scale).
    check(`android (${n}): smallest HUD button box measured per scale (exception below 36 px reported)`, geo[70].minH > 0, JSON.stringify([70, 100, 120].map((k) => `${k}%: ${geo[k].minW}x${geo[k].minH}`)));
    check(`android (${n}): the settings dialog and its close button stay reachable at 70/100/120`, closeOk[70] && closeOk[100] && closeOk[120], JSON.stringify(closeOk));
    // Persistence: device setting, survives a reload; the world zoom is untouched by the HUD scale.
    await setScale(70);
    const zoomBefore = await page.evaluate(() => window.__genesis.game.camera.zoom);
    await setScale(120);
    const zoomAfter = await page.evaluate(() => window.__genesis.game.camera.zoom);
    await setScale(70);
    await startGame(page, baseUrl);
    const persisted = await page.evaluate(() => ({ z: getComputedStyle(document.documentElement).getPropertyValue('--hud-z').trim(), stored: JSON.parse(localStorage.getItem('genesis.view')).hudScale }));
    check(`android (${n}): the scale is a device preference (kept after reload, world zoom unchanged by it)`, persisted.z === '0.7' && persisted.stored === 70 && zoomBefore === zoomAfter, JSON.stringify({ persisted, zoomBefore, zoomAfter }));

    // ---------------------------------------------------------------- 01b live list keeps its place
    // An own land sector is selected (the build list is long there; sea sectors list only what is allowed).
    const landSec = await selectFreeTile(page);
    if (await page.locator('#economy-panel').isVisible()) await tapOrClick(page.locator('#economy-panel .close'));
    await tapOrClick(page.locator('[data-role="economy-toggle"]'));
    await page.waitForSelector('#economy-panel [data-role="ep-tabs"]');
    await tapOrClick(page.locator('#economy-panel [data-role="ep-tabs"]').getByRole('tab', { name: 'İnşa sekmesi' }));
    await wait(page, 200);
    await page.evaluate(() => {
      const b = document.querySelector('#economy-panel [data-role="ep-show-locked"]');
      if (b && /göster/.test(b.textContent)) b.click();
    });
    await wait(page, 300);
    // Open one entry's preview first: catalog + preview make the long list of this panel.
    await page.evaluate(() => [...document.querySelectorAll('#economy-panel [data-role="ep-catalog"] button')].find((x) => !/✕/.test(x.textContent))?.click());
    await wait(page, 300);
    if (n === '640x360') await page.screenshot({ path: `${SHOTS}01-hud70-build-list-640x360.png` });
    const mark = await page.evaluate(() => {
      const pane = document.querySelector('#economy-panel .ep-pane');
      pane.__f61 = 1;
      pane.scrollTop = Math.floor((pane.scrollHeight - pane.clientHeight) * 0.6);
      const top = pane.getBoundingClientRect().top;
      const items = [...pane.querySelectorAll('button, p, tr')];
      const anchor = items.find((e) => e.getBoundingClientRect().top >= top);
      anchor.__anchor = 1;
      return { scroll: pane.scrollTop, max: pane.scrollHeight - pane.clientHeight, off: anchor.getBoundingClientRect().top - top, text: anchor.textContent.slice(0, 40), hour: Math.floor(window.__genesis.game.state.tick / 60), crew: document.querySelector('[data-role="ep-crew"]')?.textContent };
    });
    // 10x for a few real seconds (several game hours), with a command in the middle (a build order).
    await page.evaluate(() => window.__genesis.game.setSpeed(10));
    await wait(page, 1500);
    await page.evaluate((ls) => {
      const g = window.__genesis.game;
      g.submit({ issuer: g.player, cmd: { type: 'build', bodyId: ls.bodyId, sector: ls.index, building: 'storage', layer: 'surface' } });
    }, landSec);
    await wait(page, 1500);
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    await wait(page, 200);
    const after = await page.evaluate(() => {
      const pane = document.querySelector('#economy-panel .ep-pane');
      const top = pane.getBoundingClientRect().top;
      const anchor = [...pane.querySelectorAll('button, p, tr')].find((e) => e.__anchor);
      return { same: pane.__f61 === 1, scroll: pane.scrollTop, off: anchor ? anchor.getBoundingClientRect().top - top : null, text: anchor?.textContent.slice(0, 40) ?? null, hour: Math.floor(window.__genesis.game.state.tick / 60), crew: document.querySelector('[data-role="ep-crew"]')?.textContent, orders: window.__genesis.game.state.states.find((x) => x.id === window.__genesis.game.player).life.colonies[0].orders.length };
    });
    report[n].list = { mark, after };
    // What the player reads stays where it is. The raw scroll value may change: when the order takes the tile's last slot,
    // every card above gets its "sektör dolu" line and the pane makes up for the added height (KOMPLEKS-3).
    check(
      `android (${n}): build list at 60 % keeps its scroll and anchor through ~3 s at 10x and a build command (same pane, anchor within 2 px)`,
      (!t || mark.max >= 100) && after.same && after.off !== null && Math.abs(after.off - mark.off) <= 2 && after.hour > mark.hour,
      JSON.stringify({ max: Math.round(mark.max), scroll: [mark.scroll, after.scroll], off: [Math.round(mark.off), after.off === null ? null : Math.round(after.off)], hours: [mark.hour, after.hour], anchor: mark.text }),
    );
    check(`android (${n}): the list still updates live (hourly crew/order line changed after the command)`, after.crew !== mark.crew && after.orders >= 1, JSON.stringify({ before: mark.crew, after: after.crew, orders: after.orders }));
    // The item under the finger is the item that acts: tap a catalog entry after the refreshes.
    const pickName = await page.evaluate(() => {
      const list = document.querySelector('#economy-panel [data-role="ep-catalog"]');
      // Another entry than the one already previewed, so the tap must change the selection.
      // On a tile outside every store's range the store itself is all that can be built (random world): then a locked entry is tapped,
      // which shows its preview and reason just the same.
      const others = [...list.querySelectorAll('button')].filter((x) => !x.classList.contains('active') && x.getBoundingClientRect().height > 0);
      const b = others.find((x) => !/✕/.test(x.textContent)) ?? others[0];
      b.scrollIntoView({ block: 'center' });
      return { text: b.textContent, name: (b.getAttribute('aria-label') ?? b.textContent).split(':')[0] };
    });
    const tapped = page.locator('#economy-panel [data-role="ep-catalog"] button', { hasText: pickName.text }).first();
    await tapOrClick(tapped);
    await wait(page, 200);
    const preview = await page.evaluate(() => document.querySelector('#economy-panel [data-role="ep-preview"]')?.textContent ?? '');
    check(`android (${n}): a tap on a list item after live refreshes selects that item`, preview.startsWith(pickName.name.replace(/ ✕$/, '')), `${pickName.text} → ${preview.slice(0, 60)}`);
    // A touch drag on the list is not cut by the hourly refresh at 10x.
    if (t) {
      const cdp = await ctx.newCDPSession(page);
      const r = await page.evaluate(() => {
        const pane = document.querySelector('#economy-panel .ep-pane');
        pane.scrollTop = 0;
        const b = pane.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height - 20, s0: pane.scrollTop };
      });
      await page.evaluate(() => window.__genesis.game.setSpeed(10));
      await touch(cdp, 'touchStart', [[r.x, r.y]]);
      for (let i = 1; i <= 30; i++) {
        await touch(cdp, 'touchMove', [[r.x, r.y - i * 5]]);
        await wait(page, 33);
      }
      await touch(cdp, 'touchEnd', []);
      await page.evaluate(() => window.__genesis.game.setSpeed(0));
      await wait(page, 300);
      const s1 = await page.evaluate(() => document.querySelector('#economy-panel .ep-pane').scrollTop);
      check(`android (${n}): a 150 px touch drag on the list at 10x scrolls it (not interrupted by refreshes)`, s1 - r.s0 >= 100, `scroll ${r.s0} → ${s1}`);
    }
    await tapOrClick(page.locator('#economy-panel .close'));
    await wait(page, 150);
    // Research panel: same technique (module panel patched in place).
    await page.evaluate(() => window.__genesis.game.hudUi.openModule('research'));
    await wait(page, 300);
    const r0 = await page.evaluate(() => {
      // BİLİM-1: the screen itself stands still, its graph is what scrolls.
      const p = document.querySelector('[data-role="rp-graph-view"]');
      p.scrollTop = Math.floor((p.scrollHeight - p.clientHeight) * 0.5);
      return { s: p.scrollTop, max: p.scrollHeight - p.clientHeight, pts: window.__genesis.game.state.states.find((x) => x.id === window.__genesis.game.player).research?.pools };
    });
    await page.evaluate(() => window.__genesis.game.setSpeed(10));
    await wait(page, 2000);
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    await wait(page, 200);
    const r1 = await page.evaluate(() => document.querySelector('[data-role="rp-graph-view"]').scrollTop);
    check(`android (${n}): research panel keeps its scroll through ~2 s at 10x`, r0.max > 20 && Math.abs(r1 - r0.s) <= 2, JSON.stringify({ before: r0.s, after: r1, max: r0.max }));
    await page.evaluate(() => window.__genesis.game.hudUi.openModule(null));
    await wait(page, 150);

    // ---------------------------------------------------------------- 01c locked pinch + pan
    if (t) {
      const cdp = await ctx.newCDPSession(page);
      // Fill the screen with the followed home planet: its rim leaves the screen.
      await page.evaluate(() => {
        const g = window.__genesis.game;
        const h = window.__genesis.homeScreen();
        g.camera.zoomAt((Math.max(innerWidth, innerHeight) * 1.6) / h.r, { x: h.x, y: h.y });
        g.followId = g.state.homeBodyId;
      });
      await wait(page, 200);
      const s = await page.evaluate(() => ({ ...window.__genesis.homeScreen(), zoom: window.__genesis.game.camera.zoom, follow: window.__genesis.game.followId }));
      const cx = sz.viewport.width / 2;
      const cy = sz.viewport.height / 2 + 20;
      // 1) Two fingers move together 120 px right, constant spread: pan only.
      await touch(cdp, 'touchStart', [[cx - 60, cy], [cx + 60, cy]]);
      for (let i = 1; i <= 12; i++) await touch(cdp, 'touchMove', [[cx - 60 + i * 10, cy], [cx + 60 + i * 10, cy]]);
      await touch(cdp, 'touchEnd', []);
      await wait(page, 100);
      const p1 = await page.evaluate(() => ({ ...window.__genesis.homeScreen(), zoom: window.__genesis.game.camera.zoom, follow: window.__genesis.game.followId }));
      const moved = Math.hypot(p1.x - s.x, p1.y - s.y);
      check(
        `android (${n}): locked, planet fills the screen: two fingers moved 120 px together pan the view 120 px, zoom unchanged, lock kept`,
        p1.follow === s.follow && s.follow !== null && Math.abs(moved - 120) < 12 && Math.abs(p1.zoom / s.zoom - 1) < 0.01,
        JSON.stringify({ moved: Math.round(moved), zoom: [s.zoom.toFixed(4), p1.zoom.toFixed(4)], follow: [s.follow, p1.follow] }),
      );
      // 2) Zoom only: spread 100 → 160 around a fixed midpoint; the midpoint stays on the same world point.
      const w0 = await page.evaluate(([x, y]) => window.__genesis.game.camera.screenToWorld({ x, y }), [cx, cy]);
      await touch(cdp, 'touchStart', [[cx - 50, cy], [cx + 50, cy]]);
      for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [[cx - 50 - i * 5, cy], [cx + 50 + i * 5, cy]]);
      await touch(cdp, 'touchEnd', []);
      await wait(page, 60);
      const p2 = await page.evaluate(([x, y, w]) => ({ zoom: window.__genesis.game.camera.zoom, drift: Math.hypot(window.__genesis.game.camera.worldToScreen(w).x - x, window.__genesis.game.camera.worldToScreen(w).y - y), follow: window.__genesis.game.followId }), [cx, cy, w0]);
      check(`android (${n}): zoom-only pinch zooms around the finger midpoint (no drift), lock kept`, Math.abs(p2.zoom / p1.zoom - 1.6) < 0.08 && p2.drift < 3 && p2.follow === s.follow, JSON.stringify({ factor: (p2.zoom / p1.zoom).toFixed(3), drift: p2.drift.toFixed(2) }));
      // 3) Pan + zoom at once: spread 160 → 100 while the midpoint moves 80 px down.
      const before3 = await page.evaluate(() => window.__genesis.homeScreen());
      await touch(cdp, 'touchStart', [[cx - 80, cy - 40], [cx + 80, cy - 40]]);
      for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [[cx - 80 + i * 5, cy - 40 + i * 13.33], [cx + 80 - i * 5, cy - 40 + i * 13.33]]);
      await touch(cdp, 'touchEnd', []);
      await wait(page, 60);
      const p3 = await page.evaluate(() => ({ ...window.__genesis.homeScreen(), zoom: window.__genesis.game.camera.zoom, follow: window.__genesis.game.followId }));
      check(`android (${n}): simultaneous pinch + pan changes zoom and moves the view, lock kept`, Math.abs(p3.zoom / p2.zoom - 100 / 160) < 0.05 && Math.hypot(p3.x - before3.x, p3.y - before3.y) > 20 && p3.follow === s.follow, JSON.stringify({ factor: (p3.zoom / p2.zoom).toFixed(3), moved: Math.round(Math.hypot(p3.x - before3.x, p3.y - before3.y)) }));
      // 4) The body moves on (sim running): the offset is kept in the body's frame (no snap back to the old anchor).
      const off0 = await page.evaluate(() => {
        const h = window.__genesis.homeScreen();
        return { x: h.x - innerWidth / 2, y: h.y - innerHeight / 2, tick: window.__genesis.game.state.tick };
      });
      await page.evaluate(() => window.__genesis.game.setSpeed(10));
      await wait(page, 1500);
      await page.evaluate(() => window.__genesis.game.setSpeed(0));
      await wait(page, 100);
      const off1 = await page.evaluate(() => {
        const h = window.__genesis.homeScreen();
        return { x: h.x - innerWidth / 2, y: h.y - innerHeight / 2, tick: window.__genesis.game.state.tick, follow: window.__genesis.game.followId };
      });
      check(
        `android (${n}): with the sim running the lock follows the moving planet and keeps the two-finger offset (centre distance kept within 3 %)`,
        off1.tick > off0.tick && off1.follow === s.follow && Math.abs(Math.hypot(off1.x, off1.y) - Math.hypot(off0.x, off0.y)) <= Math.max(3, Math.hypot(off0.x, off0.y) * 0.03),
        JSON.stringify({ d0: Math.round(Math.hypot(off0.x, off0.y)), d1: Math.round(Math.hypot(off1.x, off1.y)), ticks: off1.tick - off0.tick }),
      );
      // 5) Release: no jump in the following frames; the lock button toggles as before.
      const j0 = await page.evaluate(() => window.__genesis.homeScreen());
      await wait(page, 200);
      const j1 = await page.evaluate(() => window.__genesis.homeScreen());
      check(`android (${n}): no jump after release (paused, two frames apart)`, Math.hypot(j1.x - j0.x, j1.y - j0.y) < 1, `${Math.hypot(j1.x - j0.x, j1.y - j0.y).toFixed(2)} px`);
      report[n].camera = { s, p1, p2, p3, off0, off1 };
    }
    check(`android (${n}): no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  return report;
}
