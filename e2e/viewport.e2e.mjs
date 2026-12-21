// F1.0-01 viewport, aspect-ratio and fullscreen checks (desktop Chromium and
// mobile *emulation*; not a real device, KI-0001).
import { devices } from 'playwright';
import { installProbe, measureProbe } from './aspect.mjs';

const TOL = 0.03; // 120 px probe: +-1 screenshot px of quantization is ~0.01-0.02

/** Simulate Android Chrome with a visible URL bar: innerHeight smaller than the 100vh box. */
async function simulateUrlBar(ctx, bar) {
  await ctx.addInitScript((bar) => {
    const desc = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    const get = desc?.get ? () => desc.get.call(window) : () => document.documentElement.clientHeight;
    Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => get() - bar });
  }, bar);
}

async function boot(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.__genesis?.game?.state.tick >= 0 && window.__genesis.game.size.cssW > 1);
}

function overlaps(a, b) {
  return a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
}

async function hudLayout(page) {
  const boxes = [];
  for (const b of await page.locator('#hud button, #layers button, #modules button').all()) {
    if (!(await b.isVisible())) continue;
    boxes.push({ name: (await b.getAttribute('aria-label')) ?? (await b.textContent()), ...(await b.boundingBox()) });
  }
  const vp = page.viewportSize();
  const outside = boxes.filter((b) => b.x < 0 || b.y < 0 || b.x + b.width > vp.width + 0.5 || b.y + b.height > vp.height + 0.5).map((b) => b.name);
  const clashes = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlaps(boxes[i], boxes[j])) clashes.push(`${boxes[i].name}/${boxes[j].name}`);
  const small = boxes.filter((b) => b.width < 40 || b.height < 40).map((b) => b.name);
  const hud = await page.locator('#hud').boundingBox();
  return { count: boxes.length, outside, clashes, small, hudHeight: hud.height };
}

export async function runViewport(browser, baseUrl, outDir, check) {
  const url = `${baseUrl}?seed=e2e&speed=0`;
  // ---- Aspect ratio across viewports and DPRs.
  const cases = [
    { name: 'desktop 1280x720 @1', ctx: { viewport: { width: 1280, height: 720 } } },
    { name: 'desktop 1280x720 @2', ctx: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 } },
    { name: 'Pixel 7 landscape @2.625', ctx: { ...devices['Pixel 7 landscape'] } },
    { name: 'Pixel 7 landscape + simulated URL bar 56 px', ctx: { ...devices['Pixel 7 landscape'] }, urlbar: 56 },
    { name: 'Pixel 7 portrait', ctx: { ...devices['Pixel 7'] }, portrait: true },
    { name: 'small phone 640x360 @3', ctx: { viewport: { width: 640, height: 360 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } },
  ];
  for (const c of cases) {
    const ctx = await browser.newContext(c.ctx);
    if (c.urlbar) await simulateUrlBar(ctx, c.urlbar);
    const page = await ctx.newPage();
    await boot(page, url);
    if (c.portrait) await page.addStyleTag({ content: '#rotate{display:none!important}' });
    await installProbe(page);
    const m = await measureProbe(page);
    check(`viewport: circle stays circular — ${c.name}`, m.found && Math.abs(m.ratio - 1) < TOL, m.found ? `w=${m.w.toFixed(1)} h=${m.h.toFixed(1)} ratio=${m.ratio.toFixed(3)} css=${m.css.w}x${m.css.h} backing=${m.backing.w}x${m.backing.h}` : 'probe not found');
    if (!c.portrait) {
      const l = await hudLayout(page);
      check(`viewport: compact HUD fits without overlap — ${c.name}`, l.outside.length === 0 && l.clashes.length === 0 && l.small.length === 0 && l.hudHeight <= 56, JSON.stringify(l));
    }
    if (c.urlbar) {
      // Touch mapping still hits the planet under the finger in the simulated URL-bar case.
      await page.evaluate(() => {
        const g = window.__genesis.game;
        g.__probe.r = 0;
      });
      const cdp = await ctx.newCDPSession(page);
      const h = await page.evaluate(() => window.__genesis.homeScreen());
      const p = [h.x + h.r * 0.6, h.y];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p[0], y: p[1], id: 0 }] });
      await page.waitForTimeout(700);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(100);
      const text = (await page.locator('#details').isVisible()) ? await page.locator('#details').innerText() : '';
      check('viewport: long press maps to the planet with a simulated URL bar', /Sektör/.test(text), (text.match(/Sektör[^\n]*/) ?? [''])[0]);
      await page.screenshot({ path: `${outDir}/viewport-urlbar.png` });
    }
    await ctx.close();
  }

  // ---- Resize and orientation change keep the circle round and the camera centred.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await boot(page, url);
    await page.addStyleTag({ content: '#rotate{display:none!important}' });
    await installProbe(page);
    const centre0 = await page.evaluate(() => ({ cx: window.__genesis.game.camera.cx, cy: window.__genesis.game.camera.cy, zoom: window.__genesis.game.camera.zoom }));
    const ratios = [];
    for (const [w, h] of [
      [900, 700],
      [700, 900],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(100);
      const m = await measureProbe(page);
      ratios.push({ w, h, ratio: m.found ? Number(m.ratio.toFixed(3)) : null, css: m.css, backing: m.backing });
    }
    const centre1 = await page.evaluate(() => ({ cx: window.__genesis.game.camera.cx, cy: window.__genesis.game.camera.cy, zoom: window.__genesis.game.camera.zoom }));
    check('viewport: resize/rotation keeps circles round', ratios.every((r) => r.ratio !== null && Math.abs(r.ratio - 1) < TOL), JSON.stringify(ratios));
    check('viewport: resize keeps camera centre and zoom', JSON.stringify(centre0) === JSON.stringify(centre1), `${JSON.stringify(centre0)} -> ${JSON.stringify(centre1)}`);
    await ctx.close();
  }

  // ---- Fullscreen: enter and exit (desktop Chromium supports the API headless).
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await boot(page, url);
    const btn = page.getByRole('button', { name: 'Tam ekran' });
    await btn.click();
    await page.waitForTimeout(300);
    const on = await page.evaluate(() => ({ el: !!document.fullscreenElement, pressed: document.querySelector('[data-role="fullscreen"]').getAttribute('aria-pressed'), guide: !document.getElementById('details').classList.contains('hidden') }));
    check('fullscreen: button enters fullscreen and shows pressed state', on.el && on.pressed === 'true' && !on.guide, JSON.stringify(on));
    await btn.click();
    await page.waitForTimeout(300);
    const off = await page.evaluate(() => ({ el: !!document.fullscreenElement, pressed: document.querySelector('[data-role="fullscreen"]').getAttribute('aria-pressed') }));
    check('fullscreen: second press exits fullscreen', !off.el && off.pressed === 'false', JSON.stringify(off));
    await ctx.close();
  }
  // ---- Fullscreen denied and unsupported (mobile emulation): guidance, no false success.
  for (const mode of ['denied', 'unsupported']) {
    const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'] });
    await ctx.addInitScript((mode) => {
      if (mode === 'denied') Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('Permissions check failed'));
      else {
        // Neither the standard nor the prefixed API is available (e.g. iPhone Safari).
        Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false });
        Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { configurable: true, get: () => false });
      }
    }, mode);
    const page = await ctx.newPage();
    await boot(page, url);
    await page.getByRole('button', { name: 'Tam ekran' }).click();
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      el: !!document.fullscreenElement,
      pressed: document.querySelector('[data-role="fullscreen"]').getAttribute('aria-pressed'),
      kind: document.getElementById('details').dataset.kind,
      visible: !document.getElementById('details').classList.contains('hidden'),
      text: document.getElementById('details').innerText,
    }));
    const reasonOk = mode === 'denied' ? /reddetti/.test(r.text) : /desteklemiyor/.test(r.text);
    check(`fullscreen: ${mode} request shows install guidance without claiming success`, !r.el && r.pressed === 'false' && r.visible && r.kind === 'fullscreen-guide' && /Ana ekrana ekle/.test(r.text) && reasonOk, r.text.split('\n').slice(0, 2).join(' / '));
    if (mode === 'denied') await page.screenshot({ path: `${outDir}/fullscreen-denied.png` });
    const ticking = await page.evaluate(async () => {
      const g = window.__genesis.game;
      g.setSpeed(1);
      const t0 = g.state.tick;
      await new Promise((r) => setTimeout(r, 400));
      return g.state.tick > t0;
    });
    check(`fullscreen: game keeps running after ${mode} fullscreen`, ticking);
    await ctx.close();
  }
}
