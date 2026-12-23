// ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 e2e. Part A: the production summary: one final order from a natural start (no stock, technology
// or building given; time passes with the session's own ticks), its proposals, modes, locks, cancel, save and load, the catalogue,
// HUD 70/100/120 % at 640x360 and 863x360, a real ENDÜSTRİ-2 save. Buttons are tapped (touch, DPR 2, Chromium emulation of an
// Android landscape phone; a real device is NOT run).
import { mkdir, readFile } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const CASES = [
  { name: 'land 863x360', id: 'land-863x360', viewport: { width: 863, height: 360 }, seed: 't1-a' },
  { name: 'land bio-organic 640x360', id: 'land-bio-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-ui', bio: true },
  { name: 'subsea 640x360', id: 'subsea-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-ui', sea: true },
];
const P = '#economy-panel';

export async function runV1(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const jobs = [...CASES.map((c) => [c.id, c.name, c.viewport, (p) => produce(p, baseUrl, c, c.name, check)]), ['legacy-v18', 'v18 save', { width: 863, height: 360 }, (p) => legacy(p, baseUrl, check)]];
  for (const [id, name, viewport, go] of jobs.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await go(page);
    } catch (e) {
      check(`v1 (${name}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/v1-${id}-stopped.png` });
    }
    check(`v1 (${name}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
export async function start(page, baseUrl, c) {
  await page.goto(baseUrl);
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  if (c.sea) await page.getByRole('button', { name: /Sucul/ }).first().tap();
  if (c.bio) {
    const group = page.getByRole('group', { name: 'Üretim ve mimari' });
    for (const tab of await page.locator('#pregame [data-tab]').all()) {
      if (await group.isVisible().catch(() => false)) break;
      await tab.tap();
      await wait(page, 150);
    }
    await group.getByRole('button', { name: 'Biyo-organik' }).tap();
  }
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', c.seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 300);
}
/** Runs hours (or until `until` holds) and draws the panels again; returns the hours run. */
export const hours = (page, n, until = 'false') =>
  page.evaluate(([n, until]) => {
    const g = window.__genesis.game;
    const stop = new Function('g', 'st', 'col', `return ${until}`);
    let h = 0;
    for (; h < n; h++) {
      const st = g.state.states.find((s) => s.id === g.player);
      if (stop(g, st, st.life.colonies[0])) break;
      for (let q = 0; q < 60; q++) g.session.tick();
    }
    document.querySelectorAll('.discovery').forEach((e) => e.remove());
    if (g.economyPanel.open) g.economyPanel.render();
    if (!document.querySelector('#module-panel').classList.contains('hidden')) g.hudUi.renderModule();
    return h;
  }, [n, until]);
const text = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join(' | '), sel);
const me = (page, js) => page.evaluate((js) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); return new Function('g', 'st', 'col', `return ${js}`)(g, st, st.life.colonies[0]); }, js);
const fits = (page, sel) =>
  page.evaluate((s) => {
    const p = document.querySelector(s).getBoundingClientRect();
    const btn = [...document.querySelectorAll(`${s} button`)].map((b) => b.getBoundingClientRect()).filter((r) => r.width);
    return { screen: p.left >= -1 && p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1, out: [...document.querySelectorAll(`${s} *`)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && (r.left < p.left - 1 || r.right > p.right + 1)).length, small: btn.filter((r) => r.width < 28 || r.height < 26).length };
  }, sel);

async function produce(page, baseUrl, c, n, check) {
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  await start(page, baseUrl, c);
  await page.locator('[data-role="economy-toggle"]').tap();
  await page.waitForSelector('[data-role="ep-order-go"]');
  const first = await page.evaluate(() => ({ mode: document.querySelector('[data-role="ep-mode"] .active')?.dataset.mode, groups: [...document.querySelectorAll('#ep-product optgroup')].map((g) => g.label), pick: document.querySelector('#ep-product').selectedOptions[0].textContent, more: document.querySelector('[data-role="ep-more-box"]').open }));
  check(`v1 (${n}): the economy opens on one product, automatic mode, details closed`, first.mode === 'full' && first.groups[0] === 'Hazır araçlar' && /kâşifi/.test(first.pick) && !first.more, JSON.stringify(first));

  // One order from the natural start; everything it lacks is said with the way out.
  await page.locator('[data-role="ep-more"]').tap();
  await page.locator('[data-role="ep-order-go"]').tap();
  await hours(page, 1);
  const gaps = await page.evaluate(() => [...document.querySelectorAll('[data-role="ep-finals"] [data-gap]')].map((g) => [g.dataset.gap, g.textContent]));
  await shot('a1-order-natural');
  check(`v1 (${n}): one tap orders two ready vehicles; the order names the research${c.bio ? ' and the biolab' : ''} it waits for`, (await me(page, 'col.finals?.[0]?.count')) === 2 && gaps.some(([k]) => k === 'tech') && (!c.bio || gaps.some(([k, t]) => k === 'plant' && /biyolaboratuvar/.test(t))), JSON.stringify(gaps));
  const before = await me(page, '({ orders: col.orders.length, projects: st.research.projects.length })');
  check(`v1 (${n}): nothing is built or researched without a tap`, before.orders === 0 && before.projects === 0, JSON.stringify(before));
  await page.locator('[data-role="ep-act-research"]').first().tap();
  if (c.bio) await page.locator('[data-role="ep-act-build"]').first().tap();
  await hours(page, 1);
  const going = await me(page, '({ orders: col.orders.map((o) => o.building), research: st.research.projects.length + st.research.queue.length })');
  check(`v1 (${n}): the proposals are ordinary research and build orders`, going.research >= 1 && (!c.bio || going.orders.includes('biolab')), JSON.stringify(going));
  const h1 = await hours(page, 24 * 20, 'col.finals?.[0]?.made > 0');
  await shot('a2-in-production');
  const eta = await text(page, '[data-role="ep-eta"]');
  check(`v1 (${n}): after the research the vehicles go into production with an expected time`, h1 < 480 && /~\d+ (sa|gün)/.test(eta), `${h1} h, ${eta}`);
  const h2 = await hours(page, 24 * 20, '!col.finals');
  const got = await me(page, '({ v: g.state.units.filter((u) => u.kind === "vehicle" && u.owner === g.player).length, need: col.need ?? null })');
  check(`v1 (${n}): one order became two vehicles, and the demand is gone with it`, got.v === 2 && !got.need, JSON.stringify({ ...got, hours: h1 + h2 }));

  // Modes and wishes.
  await page.locator('[data-mode="semi"]').tap();
  await hours(page, 1);
  await page.locator('[data-role="ep-wish"]').getByRole('button', { name: /Yerel kaynak/ }).tap();
  await hours(page, 1);
  const semi = await me(page, '[col.mode, col.wish]');
  await shot('a3-semi');
  check(`v1 (${n}): semi-automatic mode takes a wish for the whole colony`, semi[0] === 'semi' && semi[1] === 'local', JSON.stringify(semi));
  await page.locator('[data-mode="full"]').tap();
  await hours(page, 1);

  // A stock order, its priority, and cancelling.
  await page.locator('#ep-product').selectOption('m:components');
  await page.locator('[data-role="ep-order-go"]').tap();
  await hours(page, 1);
  await page.locator('[data-role="ep-prio"]').first().tap();
  await hours(page, 1);
  const o = await me(page, '({ f: col.finals?.[0], need: col.need })');
  check(`v1 (${n}): a processed class can be the end product; the tap on its priority raises it`, o.f?.material === 'components' && o.f.count === 100 && o.f.prio === 2 && o.need?.components > 0 && o.need?.steel > 0, JSON.stringify(o));
  await page.locator('[data-role="ep-more-box"] summary').tap();
  await wait(page);
  await page.locator('[data-role="ep-more-box"]').scrollIntoViewIfNeeded();
  const more = await text(page, '[data-role="ep-more-box"]');
  await shot('a4-details');
  check(`v1 (${n}): the details name the demand below the product`, /Emirlerin istediği stok: .*bileşen/i.test(more), more.slice(0, 300));
  const fit = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); g.economyPanel.render(); }, k);
    await wait(page, 200);
    await page.evaluate(() => { document.querySelector('#economy-panel').scrollTop = 0; document.querySelector('#economy-panel .ep-pane').scrollTop = 0; });
    fit.push({ k, ...(await fits(page, P)) });
    if (k !== 100) await shot(`a5-hud${k}`);
  }
  check(`v1 (${n}): the production tab fits at HUD 70, 100 and 120 %`, fit.every((f) => f.screen && !f.out && (f.k === 70 || !f.small)), JSON.stringify(fit));
  await page.locator('[data-role="ep-final-cancel"]').first().tap();
  await hours(page, 1);
  check(`v1 (${n}): cancelled, the order and its demand are gone`, (await me(page, '!col.finals && !col.need')) === true);

  // The stock list: what the colony works with; the rest is in the catalogue with its reason.
  await page.locator(`${P} [data-tab="res"]`).tap();
  const list = async (k) => { await page.locator(`[data-filter="${k}"]`).tap(); await wait(page, 120); return page.evaluate(() => [...document.querySelectorAll('[data-role="ep-stock"] tbody tr')].map((r) => [r.dataset.material, r.classList.contains('locked')])); };
  const [used, all] = [await list('used'), await list('all')];
  await shot('a6-catalogue');
  check(`v1 (${n}): the stock list shows what is in use, basic classes always; the catalogue has every class, locked ones with a reason`, used.length < all.length && used.every((r) => !r[1]) && ['silicate', 'iron', 'steel', 'wire', 'components'].every((m) => used.some((r) => r[0] === m)) && all.some((r) => r[1]), JSON.stringify({ used: used.length, all: all.length, locked: all.filter((r) => r[1]).length }));
}

async function legacy(page, baseUrl, check) {
  const file = await readFile(new URL('../tests/fixtures/save-v18-e2-species.json', import.meta.url), 'utf8');
  const old = JSON.parse(file).state;
  const was = old.states[0].life.colonies[0];
  await page.goto(`${baseUrl}/`);
  await page.evaluate((t) => localStorage.setItem('genesis.save.quick', t), file);
  await page.reload();
  await page.tap('#menu [data-role="continue"]');
  await page.waitForFunction((t) => window.__genesis?.game?.state.tick > t, old.tick);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await page.locator('[data-role="economy-toggle"]').tap();
  await page.waitForSelector('[data-role="ep-mode"]');
  await wait(page, 300);
  const r = await me(page, '({ schema: g.state.schema, prefer: col.prefer, targets: col.targets, reserves: col.reserves, queue: (col.vehicleOrders ?? []).length, finals: col.finals ?? null })');
  await page.screenshot({ path: `${SHOTS}a7-legacy-v18.png` });
  check('v1 (v18 save): an ENDÜSTRİ-2 world opens with its targets, reserves, locked processes and queued vehicles, automatic and without an order', r.schema === 19 && !r.finals && ['prefer', 'targets', 'reserves'].every((k) => JSON.stringify(r[k]) === JSON.stringify(was[k])) && r.queue === was.vehicleOrders.length, JSON.stringify(r));
}
