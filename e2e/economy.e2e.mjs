import { resDrop, selectFreeTile } from './hud.mjs';
// F4.0-09: the compact economy panel in a species game started from the pregame
// (mobile *emulation*, not a real device; KI-0001). Every action goes through a command.

async function settle(page) {
  await page.evaluate(() => window.__genesis.game.setSpeed(1));
  const t = await page.evaluate(() => window.__genesis.game.state.tick);
  await page.waitForFunction((t0) => window.__genesis.game.state.tick >= t0 + 2, t);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await page.waitForTimeout(350);
}

const colony = (page) =>
  page.evaluate(() => {
    const g = window.__genesis.game;
    const me = g.state.states.find((s) => s.id === g.player);
    const c = me.life.colonies[0];
    return { orders: c.orders.map((o) => ({ id: o.id, kind: o.kind, paused: o.paused, building: o.building, held: o.held })), zones: c.zones.map((z) => ({ id: z.id, auto: z.auto })), stock: c.stock };
  });

const layout = (page) =>
  page.evaluate(() => {
    const p = document.getElementById('economy-panel');
    const r = p.getBoundingClientRect();
    const btns = [...p.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 0);
    return {
      visible: !p.classList.contains('hidden'),
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
      overHud: [...document.querySelectorAll('#hud button')].filter((b) => {
        const q = b.getBoundingClientRect();
        return q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
      }).length,
      hScroll: p.scrollWidth - p.clientWidth,
      minBtn: Math.round(Math.min(...btns.map((b) => b.height))),
      text: p.textContent,
    };
  });

export async function runEconomy(page, name, outDir, check) {
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  const ft = await selectFreeTile(page);
  const hud = { line: await resDrop(page, 'materials', true), toggle: await page.evaluate(() => !!document.querySelector('[data-role="economy-toggle"]:not([hidden])')) };
  await page.locator('[data-role="economy-toggle"]').tap();
  // ENDÜSTRİ-2.1: the module opens on the production summary; the stock table is the tab beside it.
  await page.locator('#economy-panel [data-tab="res"]').tap();
  await page.waitForTimeout(200);
  const res = await layout(page);
  const rows = await page.locator('#economy-panel [data-role="ep-stock"] tbody tr').count();
  check(
    `economy (${name}): HUD shows the home colony's local stock; panel opens inside the view over no HUD button, no horizontal scroll, buttons ≥ 40 px; stock table (stock/reserved/±h/time left) and the tutorial hint`,
    hud.toggle && /Yerel/.test(hud.line) && /Ham/.test(hud.line) && /Katı depo/.test(hud.line) && res.visible && res.inside && res.overHud === 0 && res.hScroll <= 1 && res.minBtn >= 40 && rows >= 4 && /maden → rafineri → depo → inşa/.test(res.text) && /Kilitli/.test(res.text),
    JSON.stringify({ ...res, text: res.text.slice(0, 120), rows, hud: hud.line.slice(0, 90) }),
  );
  await page.screenshot({ path: `${outDir}/economy-res-${name}.png` });

  // Build tab: preview a farm in the first own sector and place the order.
  await page.locator('#economy-panel [data-tab="build"]').tap();
  if (!(await page.locator('#economy-panel [data-building="farm"]').count())) {
    // Blocked entries are hidden behind a switch: report why the farm is one of them.
    const why = await page.evaluate(() => {
      document.querySelector('#economy-panel [data-role="ep-show-locked"]')?.click();
      return document.querySelector('#economy-panel [data-building="farm"]')?.textContent;
    });
    return check(`economy (${name}): a farm can be ordered on a free tile`, false, JSON.stringify({ ft, why }));
  }
  await page.locator('#economy-panel [data-building="farm"]').tap();
  const pv = await page.evaluate(() => document.querySelector('#economy-panel [data-role="ep-preview"]')?.textContent ?? '');
  const before = await colony(page);
  const canOrder = await page.locator('#economy-panel [data-role="ep-order"]').isEnabled();
  if (canOrder) await page.locator('#economy-panel [data-role="ep-order"]').tap();
  await settle(page);
  const after = await colony(page);
  // KOMPLEKS-1: a module in a standing complex is one order; a new complex adds its hull order.
  const fresh = after.orders.filter((o) => !before.orders.some((q) => q.id === o.id));
  const placed = fresh.length === 1 || (fresh.length === 2 && fresh[0].kind === 'hull');
  const bl = await layout(page);
  check(`economy (${name}): build catalogue preview (cost, work, time, slots) and "Siparişi ver" places a work order with reserved materials`, /Maliyet/.test(pv) && /süre/.test(pv) && /modül yeri/.test(pv) && canOrder && placed && bl.inside && bl.hScroll <= 1, JSON.stringify({ pv: pv.slice(0, 160), before: before.orders.length, after: after.orders.length }));
  await page.screenshot({ path: `${outDir}/economy-build-${name}.png` });

  // Queue: pause and cancel the new order (materials come back).
  await page.locator('#economy-panel [data-tab="queue"]').tap();
  const id = fresh[0]?.id;
  let paused = false;
  let cancelled = false;
  if (id !== undefined) {
    await page.locator(`#economy-panel [data-order="${id}"] button[aria-label$="duraklat"]`).tap();
    await settle(page);
    paused = (await colony(page)).orders.find((o) => o.id === id)?.paused === true;
    await page.locator(`#economy-panel [data-order="${id}"] button[aria-label*="iptal"]`).tap();
    await settle(page);
    cancelled = !(await colony(page)).orders.some((o) => o.id === id);
  }
  check(`economy (${name}): queue pause and cancel go through commands`, paused && cancelled, JSON.stringify({ id, paused, cancelled }));

  // Grid summary and a zone with full automation.
  await page.locator('#economy-panel [data-tab="grid"]').tap();
  const grid = await page.evaluate(() => document.querySelector('#economy-panel [data-role="ep-grid"]')?.textContent ?? '');
  await page.locator('#economy-panel [data-tab="zones"]').tap();
  await page.locator('#economy-panel [data-role="ep-zone-form"] button', { hasText: 'Bölge ekle' }).tap();
  await settle(page);
  const z1 = await colony(page);
  const zid = z1.zones[0]?.id;
  if (zid !== undefined) {
    await page.locator(`#economy-panel [data-zone="${zid}"] button`, { hasText: 'Otomatik' }).tap();
    await settle(page);
  }
  const z2 = await colony(page);
  const zl = await layout(page);
  const demo = await page.evaluate(() => document.querySelector('#economy-panel [data-role="ep-demolish-preview"]')?.textContent ?? '');
  check(
    `economy (${name}): grid summary (generation/demand/priority), zone add + full automation, bulk demolition preview; still inside the view`,
    /Şebeke 1/.test(grid) && /Güç önceliği/.test(grid) && z1.zones.length === 1 && z2.zones[0]?.auto === 'full' && demo.length > 0 && zl.inside && zl.hScroll <= 1,
    JSON.stringify({ grid: grid.slice(0, 120), zones: z2.zones, demo: demo.slice(0, 100) }),
  );
  await page.screenshot({ path: `${outDir}/economy-zones-${name}.png` });
  // Leave the world as it was for later checks.
  if (zid !== undefined) {
    await page.locator(`#economy-panel [data-zone="${zid}"] button`, { hasText: 'Sil' }).tap();
    await settle(page);
  }
  await page.locator('#economy-panel .close').tap();
}
