// ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 e2e. Part A: the production summary: one final order from a natural start (no stock, technology
// or building given; time passes with the session's own ticks), its proposals, modes, locks, cancel, save and load, the catalogue,
// HUD 70/100/120 % at 640x360 and 863x360, a real ENDÜSTRİ-2 save. Part B: templates, parts, material classes, live figures,
// save, revision, estimate against what was built, the exported data; technologies, a plant and stock are given (stated below).
// Buttons are tapped (touch, DPR 2, Chromium emulation of an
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
  const jobs = [...CASES.map((c) => [c.id, c.name, c.viewport, (p) => produce(p, baseUrl, c, c.name, check)]), ...CASES.map((c) => [`design-${c.id}`, `design, ${c.name}`, c.viewport, (p) => design(p, baseUrl, c, c.name, check)]), ['legacy-v19', 'v19 save', { width: 640, height: 360 }, (p) => legacy19(p, baseUrl, check)], ['legacy-v18', 'v18 save', { width: 863, height: 360 }, (p) => legacy(p, baseUrl, check)]];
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
  if (c.pop) {
    await page.fill('#pregame [aria-label="Başlangıç nüfusu"]', String(c.pop));
    await page.press('#pregame [aria-label="Başlangıç nüfusu"]', 'Enter');
  }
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
  check('v1 (v18 save): an ENDÜSTRİ-2 world opens with its targets, reserves, locked processes and queued vehicles, automatic and without an order', r.schema === 26 && !r.finals && ['prefer', 'targets', 'reserves'].every((k) => JSON.stringify(r[k]) === JSON.stringify(was[k])) && r.queue === was.vehicleOrders.length, JSON.stringify(r));
}

const M = '#module-panel';
/** Part B: the simple design screen by taps. Set-up given: technologies, one plant with a generator, stock and its quality. */
async function design(page, baseUrl, c, n, check) {
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  await start(page, baseUrl, { ...c, seed: `${c.seed}-b` });
  const draw = async () => { await page.evaluate(() => window.__genesis.game.hudUi.renderVehiclePanel(true)); await wait(page, 150); };
  const tick = async () => { await page.evaluate(() => window.__genesis.game.session.tick()); await draw(); };
  const figures = () => text(page, `${M} [data-role="vp-stats"]`);
  await page.locator('[data-module="vehicles"]').tap();
  await wait(page);
  const natural = await page.evaluate((m) => ({ tpls: [...document.querySelectorAll(`${m} [data-tpl]`)].map((b) => [b.dataset.tpl, b.getAttribute('aria-label')]), save: document.querySelector(`${m} [data-role="vp-save"]`).disabled }), M);
  await shot('b1-templates-natural');
  check(`v1 (${n}): from a natural start every template can be looked at, a locked one names what it waits for, none can be saved`, natural.tpls.length >= 3 && natural.save && natural.tpls.every(([, t]) => /henüz kurulamaz: .*(araştırma|yaşam)/i.test(t)), JSON.stringify(natural).slice(0, 500));
  await page.evaluate((sea) => {
    const g = window.__genesis.game;
    const s = g.session.state;
    const st = s.states.find((x) => x.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'C_VEHICLES', 'A_BIOMASS', 'A_HUSBANDRY', 'B_GEOLOGY', 'B_ALLOYS', 'B_REFINING', 'B_MATERIALS', 'B_STORAGE', 'B_GEOTHERMAL'])].sort();
    const col = st.life.colonies[0];
    const body = s.bodies.find((b) => b.id === col.bodyId);
    const own = body.sectors.filter((x) => x.owner === st.id && (sea ? x.elevationM < body.seaLevelM : x.elevationM >= body.seaLevelM));
    const at = own.find((x) => x.buildings.storage) ?? own[0];
    const fac = st.vehicles.style === 'mechanical' ? 'workshop' : 'biolab';
    at.buildings[fac] = (at.buildings[fac] ?? 0) + 1;
    at.buildings.geothermal = (at.buildings.geothermal ?? 0) + 4;
    window.__genesis.setStock({ steel: 400, components: 200, wire: 200, silicate: 400, carbon: 400, biomass: 300, alloy: 120, highAlloy: 120, composite: 120, ceramic: 120, semiconductor: 20, cell: 20 }, { steel: [1050, 1300, 1100, 1000], biomass: [950, 1200, 1050, 1000], wire: [1000, 1000, 1000, 1200], composite: [900, 1150, 1000, 1000] });
  }, !!c.sea);
  await tick();
  if (c.sea) { await page.locator(`${M} [data-role="vp-class"]`).selectOption('sub'); await wait(page, 150); }
  // Every template, one tap each: other figures, other cost, always buildable now.
  const seen = {};
  for (const id of await page.evaluate((m) => [...document.querySelectorAll(`${m} [data-tpl]`)].map((b) => b.dataset.tpl), M)) {
    await page.locator(`${M} [data-tpl="${id}"]`).tap();
    await wait(page, 120);
    seen[id] = { s: await figures(), ok: await page.locator(`${M} [data-role="vp-ok"]`).count() };
  }
  await shot('b2-template');
  const std = seen.std;
  check(`v1 (${n}): each template shows its own live cost, weight, strength and performance`, Object.keys(seen).length >= 3 && Object.values(seen).every((x) => x.ok && /maliyet: \d/.test(x.s) && /kütle/.test(x.s) && /dayanım %/.test(x.s) && /ısı/.test(x.s)) && new Set(Object.values(seen).map((x) => x.s)).size === Object.keys(seen).length, JSON.stringify(Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, v.s.slice(0, 60)]))));
  // An own design: take the standard one, swap a part, give the hull another class.
  await page.locator(`${M} [data-tpl="std"]`).tap();
  await wait(page, 120);
  const cls = c.bio ? 'composite' : 'highAlloy';
  await page.locator(`${M} [data-mat="hull"]`).selectOption(cls);
  await wait(page, 120);
  await page.locator(`${M} [data-slot="protect"]`).selectOption(c.sea && !c.bio ? 'm_pressure' : c.bio ? 'b_thick' : 'm_thermal');
  await wait(page, 120);
  const own = { s: await figures(), est: await text(page, `${M} [data-role="vp-estimate"]`), tpl: await page.locator(`${M} [data-tpl][aria-pressed="true"]`).count(), ok: await page.locator(`${M} [data-role="vp-ok"]`).count() };
  check(`v1 (${n}): parts and the hull's class are swapped by hand; the figures follow at once and say they are an estimate from the stock`, own.s !== std.s && new RegExp(c.bio ? 'Kompozit' : 'alaşım|çelik', 'i').test(own.s) && /Tahmin/.test(own.est) && own.tpl === 0 && own.ok === 1, JSON.stringify(own));
  const box = page.locator(`${M} [data-role="vp-name"]`);
  await box.fill('Kendi tasarımım');
  await box.press('Enter');
  await box.blur();
  await wait(page, 150);
  await page.locator(`${M} [data-role="vp-preview"]`).scrollIntoViewIfNeeded();
  await shot('b3-own-design');
  await page.locator(`${M} [data-role="vp-save"]`).tap();
  await tick();
  const bp = await me(page, 'st.vehicles.blueprints[0]');
  check(`v1 (${n}): saved with its classes, automatic places and the people's look, and no figure in it`, bp?.schema === 3 && bp.mats?.hull === cls && !!bp.art?.mark && Object.keys(bp).every((k) => ['id', 'rev', 'name', 'cls', 'role', 'style', 'parts', 'seed', 'catalog', 'schema', 'mats', 'place', 'forms', 'art', 'tick'].includes(k)), JSON.stringify(bp));
  // Built: what the materials really were is on the vehicle; stock that gets worse does not touch it.
  await page.locator(`${M} [data-vtab="production"]`).tap();
  await wait(page, 150);
  await page.locator(`${M} [data-role="vp-produce-1"]`).first().tap();
  await tick();
  const q = await me(page, 'col.vehicleOrders?.[0]?.q');
  await me(page, 'col.stores.forEach((s) => delete s.quality), 1');
  await hours(page, 24 * 30, 'g.state.units.some((u) => u.kind === "vehicle" && u.owner === g.player)');
  await page.locator(`${M} [data-vtab="fleet"]`).tap();
  await draw();
  const made = await text(page, `${M} [data-role="vp-made"]`);
  const look = await me(page, 'g.state.units.find((u) => u.kind === "vehicle" && u.owner === g.player)?.vehicle.look');
  await page.locator(`${M} [data-role="vp-made"]`).first().scrollIntoViewIfNeeded();
  await shot('b4-fleet-realised');
  check(`v1 (${n}): the fleet shows what it was really built of against the design`, /Gerçekleşen: /.test(made) && Array.isArray(q) && JSON.stringify(look?.q) === JSON.stringify(q), JSON.stringify({ made, q, look: look?.q }));
  // Exported data round trip and the fit of the screen at every HUD size.
  await page.locator(`${M} [data-vtab="design"]`).tap();
  await draw();
  await page.locator(`${M} [data-role="vp-edit"]`).first().tap();
  await wait(page, 150);
  await page.locator(`${M} [data-role="vp-json"]`).tap();
  await wait(page, 150);
  const j = JSON.parse(await page.locator(`${M} [data-role="vp-jsonbox"]`).inputValue());
  check(`v1 (${n}): the exported design is the shared data (classes and places in it)`, j.schema === 3 && j.mats?.hull === cls && !!j.place && !('cost' in j), JSON.stringify(j));
  await page.locator(`${M} [data-role="vp-json"]`).tap();
  const fit = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); g.hudUi.renderVehiclePanel(true); }, k);
    await wait(page, 200);
    fit.push({ k, ...(await fits(page, M)) });
    if (k !== 100) await shot(`b5-hud${k}`);
  }
  check(`v1 (${n}): the design screen fits at HUD 70, 100 and 120 %`, fit.every((f) => f.screen && !f.out), JSON.stringify(fit));
}
/** A real ENDÜSTRİ-2.1 save: its vehicles and designs are listed as they were, and an old design can still be revised. */
async function legacy19(page, baseUrl, check) {
  const file = await readFile(new URL('../tests/fixtures/save-v19-e21-species.json', import.meta.url), 'utf8');
  const old = JSON.parse(file).state;
  await page.goto(`${baseUrl}/`);
  await page.evaluate((t) => localStorage.setItem('genesis.save.quick', t), file);
  await page.reload();
  await page.tap('#menu [data-role="continue"]');
  await page.waitForFunction((t) => window.__genesis?.game?.state.tick > t, old.tick);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  const r = await me(page, '({ schema: g.state.schema, bps: st.vehicles.blueprints.map((b) => [b.name, b.rev, b.schema, !!b.art]), looks: g.state.units.filter((u) => u.kind === "vehicle" && u.owner === g.player).map((u) => u.vehicle.look) })');
  await page.locator('[data-module="vehicles"]').tap();
  await wait(page);
  await page.locator(`${M} [data-role="vp-edit"]`).first().tap();
  await wait(page, 200);
  await page.screenshot({ path: `${SHOTS}b6-legacy-v19.png` });
  const lead = old.states[0];
  const looks = old.units.filter((u) => u.kind === 'vehicle' && u.owner === lead.id).map((u) => u.vehicle.look);
  check('v1 (v19 save): designs and vehicles of ENDÜSTRİ-2.1 open unchanged, and an old design can be revised', r.schema === 26 && r.bps.length === lead.vehicles.blueprints.length && r.bps.every((b) => b[2] === 3 && !b[3]) && JSON.stringify(r.looks) === JSON.stringify(looks) && (await page.locator(`${M} [data-role="vp-save"]`).isEnabled()), JSON.stringify(r).slice(0, 600));
}
