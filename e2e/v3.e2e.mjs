// ARAÇ-TASARIM-3 e2e by touch (real touch events through CDP; DPR 2, Chromium emulation of an Android landscape phone: a real
// device is NOT run). Editor: a tap right after a flick, cancelled and crowded gestures, figures over a small stage.
import { mkdir } from 'node:fs/promises';
import { start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/ARAC-TASARIM-3/', import.meta.url).pathname;
const M = '#module-panel';
const D = '#design-editor';
const wait = (page, ms = 150) => page.waitForTimeout(ms);
const PHONE = { deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const run = (page, js, a) => page.evaluate(([js, a]) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const ui = g.hudUi.vehicleUi; const ed = g.hudUi.designer; return new Function('g', 'st', 'col', 'ui', 'ed', 'a', `return ${js}`)(g, st, st.life.colonies[0], ui, ed, a); }, [js, a]);

const JOBS = [
  ['editor-640', { ...PHONE, viewport: { width: 640, height: 360 } }, (p, x, b, c) => editor(p, x, b, c, '640x360')],
  ['editor-863', { ...PHONE, viewport: { width: 863, height: 360 } }, (p, x, b, c) => editor(p, x, b, c, '863x360')],
];
export async function runV3(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const [id, opts, go] of JOBS.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await go(page, ctx, baseUrl, check);
    } catch (e) {
      check(`v3 (${id}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/v3-${id}-stopped.png` });
    }
    check(`v3 (${id}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}

async function editor(page, ctx, baseUrl, check, n) {
  const cdp = await ctx.newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });
  const mid = (sel) => page.locator(`${D} ${sel}`).evaluate((b) => { b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const pieces = () => run(page, 'JSON.stringify(ui.pieces)');
  const poke = async (p) => { await send('touchStart', [p]); await send('touchEnd', []); };
  const go = async (a, b, steps = 5) => { await send('touchStart', [a]); for (let k = 1; k <= steps; k++) await send('touchMove', [{ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps }]); };
  await start(page, baseUrl, { seed: 't1-a-b' });
  await page.locator('[data-module="vehicles"]').tap();
  await wait(page);
  await page.locator(`${M} [data-role="vp-advanced"]`).tap();
  await page.waitForSelector(D);
  await page.locator(`${D} [data-role="dz-tab-deco"]`).tap();
  await wait(page, 200);
  // A flick out of the list, five times over; the very next tap must count each time.
  const heard = [];
  for (let k = 0; k < 5; k++) {
    const src = await mid('[data-part="d_fin"]');
    await go(src, await run(page, 'ed.pointAt(a[0], a[1])', [-60, 1000]));
    await send('touchEnd', []);
    await wait(page, 30);
    const made = await run(page, 'ui.pieces.length');
    await poke(await mid('[data-role="dz-undo"]'));
    await wait(page, 120);
    heard.push([made, await run(page, 'ui.pieces.length')].join('>'));
    if ((await run(page, 'ui.pieces.length')) > 0) { await wait(page, 1200); await page.locator(`${D} [data-role="dz-undo"]`).tap(); await wait(page, 100); }
  }
  check(`v3 (${n}): a tap right after a part is flicked out of the list is heard`, heard.every((x) => x === '1>0'), heard.join(' '));
  // The system takes the finger away: from the list and from the canvas.
  const none = await pieces();
  await go(await mid('[data-part="d_fin"]'), await run(page, 'ed.pointAt(a[0], a[1])', [-60, 1000]));
  await send('touchCancel', []);
  await wait(page);
  const c1 = [await pieces(), await run(page, 'ed.sheet.pieces.length')];
  const place = await run(page, 'JSON.stringify(ui.place)');
  const tank = await run(page, 'ed.locate("tank")');
  await go(tank, { x: tank.x + 50, y: tank.y - 20 });
  await send('touchCancel', []);
  await wait(page);
  check(`v3 (${n}): a gesture the system cancels changes nothing, from the list and on the vehicle`, c1[0] === none && c1[1] === 0 && (await run(page, 'JSON.stringify(ui.place)')) === place && (await run(page, 'ed.fingers.size')) === 0, JSON.stringify(c1));
  // The app goes to the back with a finger down: the next finger starts afresh.
  await go(tank, { x: tank.x + 50, y: tank.y - 20 });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const left = await run(page, '({ f: ed.fingers.size, d: ed.drag, p: JSON.stringify(ui.place) })');
  await send('touchEnd', []);
  check(`v3 (${n}): leaving the app in the middle of a drag puts the part back`, left.f === 0 && left.d === null && left.p === place && (await run(page, 'JSON.stringify(ui.place)')) === place, JSON.stringify(left));
  // Three fingers, one of them lifted: the view does not jump.
  const cv = await page.locator(`${D} canvas`).boundingBox();
  const at = (x, y, id) => ({ x: cv.x + cv.width * x, y: cv.y + cv.height * y, id });
  await send('touchStart', [at(0.3, 0.5, 0)]);
  await send('touchStart', [at(0.3, 0.5, 0), at(0.6, 0.5, 1)]);
  await send('touchStart', [at(0.3, 0.5, 0), at(0.6, 0.5, 1), at(0.7, 0.8, 2)]);
  await send('touchMove', [at(0.25, 0.5, 0), at(0.65, 0.5, 1), at(0.7, 0.8, 2)]);
  const z0 = await run(page, 'ed.zoom');
  await send('touchEnd', [at(0.65, 0.5, 1), at(0.7, 0.8, 2)]);
  await send('touchMove', [at(0.651, 0.5, 1), at(0.7, 0.8, 2)]);
  const z1 = await run(page, 'ed.zoom');
  await send('touchEnd', []);
  await wait(page);
  const s0 = await pieces();
  check(`v3 (${n}): a third finger and a lifted one do not throw the view`, z0 > 1.1 && Math.abs(z1 / z0 - 1) < 0.1 && s0 === none, `${z0} ${z1}`);
  await page.locator(`${D} [data-role="dz-fit"]`).tap();
  // The figures lie over the stage: the vehicle keeps its size and stays in sight.
  const look = {};
  for (const hud of [70, 100, 120]) {
    await page.evaluate((z) => window.__genesis.game.setHudLook(1000, z), hud);
    await wait(page, 200);
    const box = () => page.evaluate((D) => {
      const ed = window.__genesis.game.hudUi.designer;
      const [a, z] = [ed.pointAt(-500, 0), ed.pointAt(500, 900)];
      const info = document.querySelector(`${D} .dz-info`).getBoundingClientRect();
      const cv = document.querySelector(`${D} canvas`).getBoundingClientRect();
      const small = [...document.querySelectorAll(`${D} button`)].map((b) => b.getBoundingClientRect()).filter((r) => r.width && (r.width < 28 || r.height < 26)).length;
      return { w: Math.round(z.x - a.x), left: Math.round(a.x - cv.left), hidden: info.width ? Math.max(0, Math.round(z.x - info.left)) : 0, small };
    }, D);
    if (await page.locator(`${D} .dz-info`).isVisible()) await page.locator(`${D} [data-role="dz-stats"]`).tap();
    await wait(page);
    const shut = await box();
    await page.locator(`${D} [data-role="dz-stats"]`).tap();
    await wait(page);
    const open = await box();
    await page.screenshot({ path: `${SHOTS}a1-editor-figures-hud${hud}-${n}.png` });
    look[hud] = { shut, open };
    await page.locator(`${D} [data-role="dz-stats"]`).tap();
  }
  check(`v3 (${n}): the figures over a small stage do not shrink the vehicle; most of it stays in sight`, Object.values(look).every(({ shut, open }) => open.w === shut.w && open.left >= 0 && open.hidden < open.w * 0.4 && !open.small), JSON.stringify(look));
}
