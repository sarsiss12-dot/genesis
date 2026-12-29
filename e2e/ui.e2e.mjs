// UI acceptance in desktop Chromium and mobile *emulation* (not a real device; KI-0001).
import { chromium, devices } from 'playwright';
import { devMeteor, menuItem } from './hud.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { runViewport } from './viewport.e2e.mjs';
import { runArt } from './art.e2e.mjs';
import { runPregame } from './pregame.e2e.mjs';
import { runHudUi } from './hudui.e2e.mjs';
import { runVehicles } from './vehicles.e2e.mjs';
import { runAndroid } from './android.e2e.mjs';
import { runAirSub } from './airsub.e2e.mjs';
import { runF63 } from './f63.e2e.mjs';
import { runClose } from './close.e2e.mjs';
import { runK1 } from './k1.e2e.mjs';
import { runK2 } from './k2.e2e.mjs';
import { runK21 } from './k21.e2e.mjs';
import { runK3 } from './k3.e2e.mjs';
import { runE1 } from './e1.e2e.mjs';
import { runE2 } from './e2.e2e.mjs';
import { runV1 } from './v1.e2e.mjs';
import { runV2 } from './v2.e2e.mjs';
import { runV3 } from './v3.e2e.mjs';
import { runL1 } from './l1.e2e.mjs';
import { runB1 } from './b1.e2e.mjs';
import { runB2 } from './b2.e2e.mjs';
import { runYersecB, runYersecC, runYersecD, runYersecE } from './yersec.e2e.mjs';
import { runAst, runAstNat } from './ast.e2e.mjs';
import { runAst11 } from './ast11.e2e.mjs';
import { runKol, runKolNat } from './kol.e2e.mjs';
import { runGor, runGorNat } from './gor.e2e.mjs';
import { runYas } from './yas.e2e.mjs';
import { runOrbit } from './yorunge.e2e.mjs';
import { runUza1, runUza1b, runUza1c, runUza1d, runUzaNat } from './uza1.e2e.mjs';
import { runL11 } from './l11.e2e.mjs';
import { runT11 } from './t11.e2e.mjs';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
}

export async function runUi(baseUrl, outDir) {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  const core = async () => {
    // ---- Desktop landscape
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      await page.goto(`${baseUrl}?seed=e2e`);
      await page.waitForFunction(() => window.__genesis?.game?.state.tick > 5);
      check('desktop: app boots and ticks', true);
      check('desktop: rotate overlay hidden in landscape', (await page.locator('#rotate').evaluate((e) => getComputedStyle(e).display)) === 'none');
      // Pause / speed.
      await page.getByRole('button', { name: 'Duraklat' }).click();
      const t0 = await page.evaluate(() => window.__genesis.game.state.tick);
      await page.waitForTimeout(1000);
      const t1 = await page.evaluate(() => window.__genesis.game.state.tick);
      check('desktop: pause stops ticks', t1 === t0, `${t0} -> ${t1}`);
      await page.getByRole('button', { name: 'Hız 10x' }).click();
      await page.waitForTimeout(1000);
      const t2 = await page.evaluate(() => window.__genesis.game.state.tick);
      check('desktop: 10x speed advances ~100 ticks/s', t2 - t1 >= 60 && t2 - t1 <= 140, `${t2 - t1} ticks in ~1 s`);
      await page.getByRole('button', { name: 'Hız 1x' }).click();
      // Mouse: wheel zoom and right-click details.
      const z0 = await page.evaluate(() => window.__genesis.game.camera.zoom);
      await page.mouse.move(640, 360);
      await page.mouse.wheel(0, -400);
      await page.waitForTimeout(100);
      const z1 = await page.evaluate(() => window.__genesis.game.camera.zoom);
      check('desktop: wheel zooms in', z1 > z0, `${z0.toFixed(2)} -> ${z1.toFixed(2)}`);
      const home = await page.evaluate(() => window.__genesis.homeScreen());
      await page.mouse.click(home.x + home.r * 0.7, home.y, { button: 'right' });
      // The pane fills on a drawn frame; a loaded machine may need more than one short wait.
      await page.waitForFunction(() => { const d = document.getElementById('details'); return !!d && !d.classList.contains('hidden') && /Sektör/.test(d.innerText); }, null, { timeout: 3000 }).catch(() => {});
      const detailsText = await page.locator('#details').innerText();
      check('desktop: right-click opens sector details', (await page.locator('#details').isVisible()) && /Sektör/.test(detailsText), detailsText.replace(/\n+/g, ' ').slice(0, 90));
      const homeSpin = await page.evaluate(() => window.__genesis.game.state.bodies.find((b) => b.id === window.__genesis.game.state.homeBodyId).spin);
      check('desktop: details show the spin direction (F2.0-01)', detailsText.includes(homeSpin === 1 ? 'saat yönünde' : 'saat yönünün tersine'), `spin ${homeSpin}`);
      await page.screenshot({ path: `${outDir}/desktop.png` });
      // Demo meteor -> impact recorded.
      await devMeteor(page);
      await page.getByRole('button', { name: 'Hız 5x' }).click();
      await page.waitForFunction(() => window.__genesis.game.state.impacts.length > 0, null, { timeout: 15000 }).catch(() => {});
      const impacts = await page.evaluate(() => window.__genesis.game.state.impacts.map((r) => r.kind));
      check('desktop: demo meteor impacts the planet', impacts.includes('impact'), JSON.stringify(impacts));
      // Save / load via UI.
      await menuItem(page, 'Kaydet');
      const savedTick = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis.save.quick')).tick);
      await page.waitForTimeout(500);
      await page.getByRole('button', { name: 'Duraklat' }).click();
      await menuItem(page, 'Yükle');
      const loaded = await page.evaluate(() => ({ tick: window.__genesis.game.state.tick, craters: window.__genesis.game.state.bodies.reduce((a, b) => a + b.craters.length, 0) }));
      check('desktop: UI save/load restores the saved tick and craters', loaded.tick === savedTick && loaded.craters >= 1, JSON.stringify({ savedTick, ...loaded }));
      // Service worker and offline reload.
      const swOk = await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return false;
        const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 8000))]);
        return !!reg;
      });
      check('desktop: service worker registered', swOk);
      if (swOk) {
        await page.reload();
        await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
        await ctx.setOffline(true);
        let offlineOk;
        try {
          await page.reload();
          await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2, null, { timeout: 8000 });
          offlineOk = true;
        } catch {
          offlineOk = false;
        }
        check('desktop: app reloads offline from the service worker cache', offlineOk);
        await ctx.setOffline(false);
      }
      check('desktop: no page errors', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // ---- Mobile emulation, landscape, touch
    {
      const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'] });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(`${baseUrl}?seed=e2e`);
      await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
      const vp = page.viewportSize();
      check('mobile: landscape viewport', vp.width > vp.height, `${vp.width}x${vp.height}`);
      check('mobile: rotate overlay hidden in landscape', (await page.locator('#rotate').evaluate((e) => getComputedStyle(e).display)) === 'none');
      const cdp = await ctx.newCDPSession(page);
      // F2.1-04: a locked one-finger drag that starts on the followed planet turns the view around it (lock stays on).
      const n0 = await page.evaluate(() => ({ ...window.__genesis.homeScreen(), rot: window.__genesis.game.camera.rot, follow: window.__genesis.game.followId }));
      const sx = n0.x + n0.r * 0.8;
      await touch(cdp, 'touchStart', [[sx, n0.y]]);
      for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [[n0.x + n0.r * 0.8 * Math.cos(i * 0.06), n0.y + n0.r * 0.8 * Math.sin(i * 0.06)]]);
      await touch(cdp, 'touchEnd', []);
      await page.waitForTimeout(50);
      const n1 = await page.evaluate(() => ({ ...window.__genesis.homeScreen(), rot: window.__genesis.game.camera.rot, follow: window.__genesis.game.followId }));
      check(
        'mobile: near-zone drag rotates around the locked planet (centre fixed, lock kept)',
        n0.follow !== null && n1.follow === n0.follow && Math.hypot(n1.x - n0.x, n1.y - n0.y) < 3 && Math.abs(n1.rot - n0.rot) > 0.3,
        JSON.stringify({ n0, n1 }),
      );
      // One-finger pan from the far zone unlocks and pans without a jump or auto-zoom.
      const h0 = await page.evaluate(() => ({ ...window.__genesis.homeScreen(), zoom: window.__genesis.game.camera.zoom }));
      // Starts on the open canvas right of the module strip and under the top bar (HUD.1 layout).
      await touch(cdp, 'touchStart', [[70, 70]]);
      for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [[70 + i * 15, 70 + i * 5]]);
      await touch(cdp, 'touchEnd', []);
      await page.waitForTimeout(50);
      const h1 = await page.evaluate(() => ({ ...window.__genesis.homeScreen(), zoom: window.__genesis.game.camera.zoom, follow: window.__genesis.game.followId }));
      // The pan is along the drag in screen space (the view may be turned, so compare distances).
      const moved = Math.hypot(h1.x - h0.x, h1.y - h0.y);
      check('mobile: far-zone drag unlocks and pans the view', h1.follow === null && Math.abs(moved - Math.hypot(150, 50)) < 25 && h1.zoom === h0.zoom, `moved=${moved.toFixed(1)} follow=${h1.follow}`);
      // Two-finger pinch.
      const z0 = await page.evaluate(() => window.__genesis.game.camera.zoom);
      await touch(cdp, 'touchStart', [[400, 200], [500, 200]]);
      for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [[400 - i * 10, 200], [500 + i * 10, 200]]);
      await touch(cdp, 'touchEnd', []);
      await page.waitForTimeout(50);
      const z1 = await page.evaluate(() => window.__genesis.game.camera.zoom);
      check('mobile: pinch-out zooms in (~3x for 100->300 px)', z1 / z0 > 2.5 && z1 / z0 < 3.5, `x${(z1 / z0).toFixed(2)}`);
      // Pinch back so the planet is a comfortable size, then long press on it.
      await touch(cdp, 'touchStart', [[300, 200], [600, 200]]);
      for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [[300 + i * 10, 200], [600 - i * 10, 200]]);
      await touch(cdp, 'touchEnd', []);
      const h2 = await page.evaluate(() => window.__genesis.homeScreen());
      await touch(cdp, 'touchStart', [[h2.x + h2.r * 0.6, h2.y]]);
      await page.waitForTimeout(750);
      await touch(cdp, 'touchEnd', []);
      await page.waitForTimeout(100);
      const visible = await page.locator('#details').isVisible();
      const text = visible ? await page.locator('#details').innerText() : '';
      check('mobile: long press opens the details/context panel', visible && /Sektör/.test(text), (text.match(/Sektör[^\n]*/) ?? [''])[0]);
      await page.screenshot({ path: `${outDir}/mobile-landscape.png` });
      // Regression (found in F0-06): at DPR > 1 the frame must clear the whole canvas.
      // Paint the bottom-right device pixels red, wait two frames, then sample.
      const corner = await page.evaluate(async () => {
        const c = document.getElementById('view');
        const g = c.getContext('2d');
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = '#ff0000';
        g.fillRect(c.width - 20, c.height - 20, 20, 20);
        g.restore();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const d = g.getImageData(c.width - 3, c.height - 3, 1, 1).data;
        return { dpr: devicePixelRatio, canvasW: c.width, rgb: [d[0], d[1], d[2]] };
      });
      check('mobile: high-DPR frame clears the whole canvas', !(corner.rgb[0] > 200 && corner.rgb[1] < 50), JSON.stringify(corner));
      // Short tap must not open the panel.
      await page.getByRole('button', { name: 'Kapat', exact: true }).click();
      await touch(cdp, 'touchStart', [[h2.x + h2.r * 0.6, h2.y]]);
      await page.waitForTimeout(80);
      await touch(cdp, 'touchEnd', []);
      await page.waitForTimeout(100);
      check('mobile: a short tap does not open the panel', !(await page.locator('#details').isVisible()));
      const btnSize = await page.getByRole('button', { name: 'Duraklat' }).boundingBox();
      check('mobile: touch targets >= 40 px', btnSize.width >= 40 && btnSize.height >= 40, `${btnSize.width}x${btnSize.height}`);
      check('mobile: no page errors', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // ---- Mobile emulation, portrait: ask to rotate
    {
      const ctx = await browser.newContext({ ...devices['Pixel 7'] });
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}?seed=e2e`);
      await page.waitForFunction(() => window.__genesis?.game);
      check('portrait: rotate-device overlay shown', (await page.locator('#rotate').evaluate((e) => getComputedStyle(e).display)) === 'flex');
      await page.screenshot({ path: `${outDir}/mobile-portrait.png` });
      await ctx.close();
    }

    // ---- F1.0-01: viewport, aspect ratio, fullscreen
    await runViewport(browser, baseUrl, outDir, check);
    // ---- F1.0-02/03: organic planets, layers
    await runArt(browser, baseUrl, outDir, check);
  };
  // Independent parts (each opens its own pages). UI_PART=core,k1 runs some of them, so several processes can share
  // the work; `node e2e/uiMerge.mjs` then joins the parts and refuses a missing or mixed set.
  const parts = {
    core,
    // F2.0-07: pregame species creator
    pregame: () => runPregame(browser, baseUrl, outDir, check),
    // HUD.1: top bar, dropdowns, modules, card, overlays at 640x360 / 863x360 / PC
    hud: () => runHudUi(browser, baseUrl, outDir, check),
    // F6.0: vehicle style, design, production, fleet at 640x360 / 863x360 / PC
    vehicles: async () => {
      await runVehicles(browser, baseUrl, outDir, check);
      await runAirSub(browser, baseUrl, outDir, check);
    },
    android: () => runAndroid(browser, baseUrl, outDir, check),
    f63: () => runF63(browser, baseUrl, outDir, check),
    close: () => runClose(browser, baseUrl, outDir, check),
    // KOMPLEKS-1: macro slots, complexes and modules.
    k1: () => runK1(browser, baseUrl, outDir, check),
    // KOMPLEKS-1.1: plateaus, mountains, swimmers.
    t11: () => runT11(browser, baseUrl, outDir, check),
    // KOMPLEKS-2: explore, analyse, claim, mine, refine by real taps.
    k2: () => runK2(browser, baseUrl, outDir, check),
    // KOMPLEKS-2.1: abundance, normal scene, mineral layer, symbols, dark underground, deep scan.
    k21: () => runK21(browser, baseUrl, outDir, check),
    k3: () => runK3(browser, baseUrl, outDir, check),
    // ENDÜSTRİ-1: ore cards, components, by-products, filter.
    e1: () => runE1(browser, baseUrl, outDir, check),
    e2: () => runE2(browser, baseUrl, outDir, check),
    v1: () => runV1(browser, baseUrl, outDir, check),
    v2: () => runV2(browser, baseUrl, outDir, check),
    v3: () => runV3(browser, baseUrl, outDir, check),
    l1: () => runL1(browser, baseUrl, outDir, check),
    l11: () => runL11(browser, baseUrl, outDir, check),
    // BİLİM-1: the research screen, links from locks, equipment and laboratory roles.
    b1: () => runB1(browser, baseUrl, outDir, check),
    b2: () => runB2(browser, baseUrl, outDir, check),
    yorunge: () => runOrbit(browser, baseUrl, outDir, check),
    uza1: () => runUza1(browser, baseUrl, outDir, check),
    uza1b: () => runUza1b(browser, baseUrl, outDir, check),
    uza1c: () => runUza1c(browser, baseUrl, outDir, check),
    uza1d: () => runUza1d(browser, baseUrl, outDir, check),
    // From an ordinary start, nothing given, to a moon.
    uzanat: () => runUzaNat(browser, baseUrl, outDir, check),
    // UZAY-ARAÇ-1.1: reach of mines, sight of observatories, last known things.
    yersecb: () => runYersecB(browser, baseUrl, outDir, check),
    yersecc: () => runYersecC(browser, baseUrl, outDir, check),
    yersecd: () => runYersecD(browser, baseUrl, outDir, check),
    yersece: () => runYersecE(browser, baseUrl, outDir, check),
    // ASTEROİT-1: from an ordinary start to ore of an asteroid in the own stores, twice.
    astnat: () => runAstNat(browser, baseUrl, outDir, check),
    ast: () => runAst(browser, baseUrl, outDir, check),
    // ASTEROİT-1.1: home against the stone on the mining form.
    ast11: () => runAst11(browser, baseUrl, outDir, check),
    // KOLONİ-1: from an ordinary start to people living on a moon; and the pieces of its screen.
    kolnat: () => runKolNat(browser, baseUrl, outDir, check),
    kol: () => runKol(browser, baseUrl, outDir, check),
    gornat: () => runGorNat(browser, baseUrl, outDir, check),
    gor: () => runGor(browser, baseUrl, outDir, check),
    yas: () => runYas(browser, baseUrl, outDir, check),
  };
  const only = process.env.UI_PART?.split(',');
  try {
    for (const [name, run] of Object.entries(parts)) if (!only || only.includes(name)) await run();
  } finally {
    await browser.close();
  }
  const out = { when: new Date().toISOString(), commit: process.env.UI_COMMIT, parts: only ?? Object.keys(parts), chromium: browser.version(), results };
  await writeFile(`${outDir}/ui-${only ? `part-${only.join('-')}` : 'results'}.json`, JSON.stringify(out, null, 2));
  return results.every((r) => r.ok);
}
