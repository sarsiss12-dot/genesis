// F6.3-CLOSE e2e checks. Chromium emulation of an Android landscape phone (touch, DPR 2): a real Android
// device is NOT run here (KI-0063 / K1 stay open until a physical-device pass).
import { mkdir } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/F6.3-CLOSE/', import.meta.url).pathname;
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const PHONES = [
  { name: '640x360', viewport: { width: 640, height: 360 } },
  { name: '863x360', viewport: { width: 863, height: 360 } },
];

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

/** Layout of the HUD roots, canvas and camera as the player sees them. */
const geo = (page) =>
  page.evaluate(() => {
    const r = (sel) => {
      const q = document.querySelector(sel)?.getBoundingClientRect();
      return q ? [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)] : null;
    };
    const g = window.__genesis.game;
    return { strip: r('.modules'), top: r('#hud .topbar') ?? r('#hud'), layers: r('.layers'), canvas: [g.size.cssW, g.size.cssH], zoom: g.camera.zoom, stats: { ...g.layoutStats } };
  });

/** Screen point just inside the rim of the home body at sector `i` (rendered rotation included). */
const sectorPoint = (page, i) =>
  page.evaluate((i) => {
    const G = window.__genesis;
    const g = G.game;
    const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
    const h = G.homeScreen();
    const a = ((i + 0.5) / b.sectors.length + g.renderRotation(b.id) + (g.camera.rot ?? 0) / (Math.PI * 2)) * Math.PI * 2;
    return { x: h.x + Math.cos(a) * h.r * 0.93, y: h.y + Math.sin(a) * h.r * 0.93, n: b.sectors.length };
  }, i);

/** Tap the canvas at sector i's screen point and report what got selected. */
async function tapSector(page, i) {
  await page.evaluate(() => {
    const g = window.__genesis.game;
    g.selection = null;
  });
  const p = await sectorPoint(page, i);
  await page.touchscreen.tap(p.x, p.y);
  await wait(page, 250);
  return page.evaluate(() => {
    const s = window.__genesis.game.selection;
    return s && s.kind === 'sector' ? s.index : null;
  });
}

export async function runClose(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  // ------------------------------------------------------------ CLOSE-01 / KI-0063 matrix
  for (const ph of PHONES) {
    const ctx = await browser.newContext({ viewport: ph.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await startGame(page, baseUrl);
    const cdp = await ctx.newCDPSession(page);
    const n = ph.name;
    // A sector on the visible face of the planet for the tap-alignment probe.
    const probe = await page.evaluate(() => {
      const G = window.__genesis;
      const g = G.game;
      const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
      const h = G.homeScreen();
      // The sector whose rim point is nearest the screen centre-left (clear of the HUD bars and drawer).
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < b.sectors.length; i++) {
        const a = ((i + 0.5) / b.sectors.length + g.renderRotation(b.id) + (g.camera.rot ?? 0) / (Math.PI * 2)) * Math.PI * 2;
        const x = h.x + Math.cos(a) * h.r * 0.93;
        const y = h.y + Math.sin(a) * h.r * 0.93;
        const d = Math.hypot(x - innerWidth * 0.45, y - innerHeight * 0.5);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    });
    for (const scale of [70, 80, 100, 120]) {
      await page.evaluate((s) => {
        const g = window.__genesis.game;
        g.setHudLook(g.settings.hudAlpha, s);
      }, scale);
      await wait(page, 300);
      const g0 = await geo(page);
      const tap0 = await tapSector(page, probe);
      const steps = [];
      // 1) fullscreen enter + exit through the HUD button (headless: the request may be refused; the
      //    layout must be the same either way).
      const fsBtn = page.locator('#hud button[data-role="fullscreen"]');
      if (await fsBtn.count()) {
        await fsBtn.first().tap().catch(() => {});
        await wait(page, 400);
        const on = await page.evaluate(() => !!document.fullscreenElement);
        if (on) {
          await page.evaluate(() => document.exitFullscreen?.());
          await wait(page, 400);
        }
        steps.push(`fs:${on ? 'on→off' : 'refused'}`);
      }
      // 2) background: hidden + a narrower interim viewport, then visible + pageshow (bfcache) + visualViewport events.
      const bgMs = scale === 80 ? 30000 : 400;
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.setViewportSize({ width: ph.viewport.width - 48, height: ph.viewport.height - 24 });
      await wait(page, bgMs);
      await page.setViewportSize(ph.viewport);
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        window.visualViewport?.dispatchEvent(new Event('resize'));
        window.visualViewport?.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('resize'));
      });
      steps.push(`bg ${bgMs / 1000}s`);
      await wait(page, 1600);
      const g1 = await geo(page);
      const tap1 = await tapSector(page, probe);
      const same = JSON.stringify([g0.strip, g0.top, g0.layers, g0.canvas]) === JSON.stringify([g1.strip, g1.top, g1.layers, g1.canvas]);
      const remeasure = g1.stats.remeasures - g0.stats.remeasures;
      const resumes = g1.stats.resumes - g0.stats.resumes;
      check(
        `close-01 KI-0063 (${n}, HUD ${scale}%): ${steps.join(' → ')} → HUD strip/top bar/layer bar/canvas back at the first layout, no left-panel shift, zoom kept, tap on sector ${probe} still selects it (emulation; real Android NOT run)`,
        same && Math.abs(g1.zoom - g0.zoom) < 1e-9 && tap0 === probe && tap1 === probe && resumes >= 1 && remeasure <= 2 * resumes && g1.strip?.[0] === g0.strip?.[0],
        JSON.stringify({ before: [g0.strip, g0.canvas], after: [g1.strip, g1.canvas], tap: [tap0, tap1], resumes, remeasure }),
      );
    }
    // 3) real safe-area measurement: a 32 px left inset (landscape notch) appears, then goes again; the
    //    strip must clear it by exactly the inset at every HUD scale (CSS zoom must not scale the inset).
    for (const scale of [70, 100, 120]) {
      await page.evaluate((s) => window.__genesis.game.setHudLook(window.__genesis.game.settings.hudAlpha, s), scale);
      await wait(page, 300);
      const s0 = await geo(page);
      let inset;
      try {
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 32, top: 0, right: 0, bottom: 0 } });
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await wait(page, 500);
        inset = await geo(page);
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 0, top: 0, right: 0, bottom: 0 } });
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await wait(page, 500);
      } catch (e) {
        inset = { error: String(e) };
      }
      const s1 = await geo(page);
      const tap2 = await tapSector(page, probe);
      const shift = inset && !inset.error ? inset.strip[0] - s0.strip[0] : null;
      check(
        `close-01 KI-0063 (${n}, HUD ${scale}%): safe-area inset measured (CDP override, 32 px left notch): module strip shifts by the inset (not by inset × HUD scale) and returns, measured insetL 32→0, taps stay aligned`,
        shift !== null && Math.abs(shift - 32) <= 1 && inset.stats.insetL === 32 && s1.stats.insetL === 0 && s1.strip[0] === s0.strip[0] && tap2 === probe,
        JSON.stringify({ base: s0.strip, inset: inset?.strip ?? inset, back: s1.strip, shift, insetL: [inset?.stats?.insetL, s1.stats.insetL], tap2 }),
      );
    }
    await page.screenshot({ path: `${SHOTS}01-resume-${n}.png` });
    check(`close-01 KI-0063 (${n}): no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}
