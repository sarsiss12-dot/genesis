// KOMPLEKS-3 e2e: the architecture choice, growing modules, add/remove/widen, three distances, HUD 70/100/120, full
// automation, save/load and "Devam Et" with a real KOMPLEKS-2.1 save; land and sea, mechanical and bio-organic, at
// 640x360 and 863x360. Buttons are tapped (touch, DPR 2, Chromium emulation of an Android landscape phone).
// A real Android device is NOT run here (KI-0001).
// Declared set-up: the "growth" part gives two technologies and building material, so that 15 modules fit into one run.
// The "automation" part comes first and gives nothing: it uses the start colony's own stock and crews.
import { mkdir, readFile } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/KOMPLEKS-3/ui/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const CASES = [
  { name: 'land mechanical 863x360', id: 'land-mech-863', viewport: { width: 863, height: 360 }, seed: 'k1-ui' },
  { name: 'land bio-organic 640x360', id: 'land-bio-640', viewport: { width: 640, height: 360 }, seed: 'k1-ui', bio: true },
  { name: 'subsea bio-organic 863x360', id: 'subsea-bio-863', viewport: { width: 863, height: 360 }, seed: 'k1-sea', sea: true, bio: true },
  { name: 'subsea mechanical 640x360', id: 'subsea-mech-640', viewport: { width: 640, height: 360 }, seed: 'k1-sea', sea: true },
];

export async function runK3(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  if ('legacy'.includes(process.env.E2E_CASE ?? '')) await legacy(browser, baseUrl, check);
  for (const c of CASES.filter((q) => q.id.includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext({ viewport: c.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await one(page, baseUrl, c, c.name, check);
    } catch (e) {
      check(`k3 (${c.name}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/k3-${c.id}-stopped.png` });
    }
    check(`k3 (${c.name}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}

/** Every complex of the player's home body: art identity, modules, drawn form. */
const cxs = (page) =>
  page.evaluate(() => {
    const G = window.__genesis;
    const g = G.game;
    return g.state.bodies
      .find((b) => b.id === g.state.homeBodyId)
      .sectors.filter((q) => q.owner === g.player)
      .flatMap((q) => (q.macro ?? []).map((c) => ({ id: c.id, sector: q.index, slot: c.slot, width: c.width, family: c.family, n: c.modules.length, form: c.width ? G.complexForm(c.id) : null })));
  });
const art = (page) =>
  page.evaluate(() => {
    const g = window.__genesis.game;
    return g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors.filter((q) => q.owner === g.player).flatMap((q) => (q.macro ?? []).map((c) => (c.art ? Object.fromEntries(Object.entries(c.art).sort()) : null)));
  });
const ticks = (page, n) => page.evaluate((n) => { for (let k = 0; k < n; k++) window.__genesis.game.session.tick(); }, n);
const finish = (page, i) =>
  page.evaluate((i) => {
    const g = window.__genesis.game;
    const col = g.session.state.states.find((x) => x.id === g.player).life.colonies[0];
    for (let k = 0; k < 60 * 1440 && col.orders.some((o) => o.sector === i && o.complex !== undefined); k++) g.session.tick();
  }, i);
const free = (page) => page.evaluate(() => document.querySelector('.discovery button[aria-label="Kapat"]')?.click());

async function one(page, baseUrl, c, n, check) {
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  const T = (role) => page.locator(`#card [data-role="${role}"]`);
  await page.goto(baseUrl);
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  if (c.sea) await page.getByRole('button', { name: /Sucul/ }).first().tap();
  const group = page.getByRole('group', { name: 'Üretim ve mimari' });
  for (const tab of await page.locator('#pregame [data-tab]').all()) {
    if (await group.isVisible().catch(() => false)) break;
    await tab.tap();
    await wait(page, 150);
  }
  await group.scrollIntoViewIfNeeded();
  await group.getByRole('button', { name: c.bio ? 'Biyo-organik' : 'Mekanik' }).tap();
  await wait(page, 150);
  const pre = await page.evaluate(() => {
    const g = [...document.querySelectorAll('#pregame [role="group"]')].find((x) => x.getAttribute('aria-label') === 'Üretim ve mimari');
    const r = [...g.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
    return { text: g.parentElement.innerText.replace(/\s+/g, ' ').slice(0, 300), inside: r.every((q) => q.left >= 0 && q.right <= innerWidth), on: [...g.querySelectorAll('button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.innerText), cfg: window.__genesisPregame?.config?.().vehicleStyle ?? 'mechanical' };
  });
  await shot('00-pregame');
  check(`k3 (${n}): the architecture is chosen by a tap, shown as chosen, fits the screen and says that function and economy stay the same`, pre.cfg === (c.bio ? 'biological' : 'mechanical') && pre.on.join() === (c.bio ? 'Biyo-organik' : 'Mekanik') && (c.bio ? /büyütülür/ : /makine gibi/).test(pre.text) && pre.inside && /aynı/i.test(pre.text), JSON.stringify(pre));
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', c.seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await wait(page, 300);
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page);

  // ------------------------------------------------------------ identity: the start colony is built in its own craft
  const a0 = await art(page);
  const f0 = await cxs(page);
  check(
    `k3 (${n}): every building carries its people's craft, base element and one race mark; complexes draw a form, not dots`,
    a0.length >= 2 && a0.every((x) => x && (x.craft ?? 'mechanical') === (c.bio ? 'organic' : 'mechanical') && x.base && x.mark) && new Set(a0.map((x) => x.mark)).size === 1 && f0.filter((x) => x.form).every((x) => x.form.lit > 25),
    JSON.stringify({ a0: a0[0], lit: f0.map((x) => x.form?.lit) }),
  );

  // ------------------------------------------------------------ distances: near, middle, far; symbols and leaders stay
  const mine = f0.find((x) => x.width > 0) ?? f0[0];
  const views = [];
  for (const [k, z] of [['near', 1], ['mid', 0.3], ['far', 0.08]]) {
    await page.evaluate(([i, z]) => {
      const g = window.__genesis.game;
      g.selection = null;
      g.focusSurface(g.state.homeBodyId, i);
      g.camera.zoom *= z;
    }, [mine.sector, z]);
    await wait(page, 500);
    const d0 = await page.evaluate((id) => window.__genesis.complexForm(id).sprites.draws, mine.id);
    // The world stands still: nothing may be drawn anew while the same picture is shown.
    await wait(page, 700);
    const d1 = await page.evaluate((id) => window.__genesis.complexForm(id).sprites.draws, mine.id);
    const s = await page.evaluate(() => ({ r: Math.round(window.__genesis.homeScreen().r), flora: window.__genesis.game.lastRenderStats.flora, groups: window.__genesis.game.lastRenderStats.buildingGroups, forms: window.__genesis.game.lastRenderStats.archForms }));
    views.push({ k, ...s, anew: d1 - d0 });
    await shot(`01-${k}`);
  }
  check(`k3 (${n}): native growth and buildings are drawn near and at middle distance; a still picture makes no new sprites at any distance`, views[0].flora > 0 && views[0].groups > 0 && views[1].groups > 0 && views.every((v) => v.anew === 0), JSON.stringify(views));

  const hud = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate(([k, i]) => {
      const g = window.__genesis.game;
      g.settings.hudScale = k;
      g.applyHudSettings();
      g.focusSurface(g.state.homeBodyId, i);
      g.camera.zoom *= 0.08;
    }, [k, mine.sector]);
    await wait(page, 450);
    if (k !== 100) await shot(`02-hud${k}`);
    hud.push(await page.evaluate((k) => {
      const box = [...document.querySelectorAll('#topbar, #modules, #speedbar, .hud-bar, #hud')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());
      const st = window.__genesis.game.lastRenderStats;
      return { k, boxes: box.length, inside: box.every((r) => r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1), side: document.documentElement.scrollWidth - innerWidth, icons: (st.symbols ?? 0) + (st.symbolsHidden ?? 0), groups: st.buildingGroups };
    }, k));
  }
  check(`k3 (${n}): HUD 70, 100 and 120 % stay on the screen; the role symbols stay over the new buildings`, hud.every((h) => h.inside && h.side <= 0 && h.groups > 0 && h.icons > 0), JSON.stringify(hud));

  // ------------------------------------------------------------ automation with the colony's own means
  await page.locator('[data-role="economy-toggle"]').tap();
  await page.locator('#economy-panel [data-tab="zones"]').tap();
  await page.locator('#economy-panel [data-role="ep-zone-form"] button', { hasText: 'Bölge ekle' }).tap();
  await ticks(page, 1);
  await wait(page, 350);
  const zone = () => page.evaluate(() => {
    const g = window.__genesis.game;
    const col = g.state.states.find((x) => x.id === g.player).life.colonies[0];
    return { z: col.zones[0] ? { id: col.zones[0].id, from: col.zones[0].from, to: col.zones[0].to, auto: col.zones[0].auto, spent: col.zones[0].spent, budget: col.zones[0].budget } : null, orders: col.orders.map((o) => ({ s: o.sector, zone: o.zone, kind: o.kind })), warn: col.crisis ?? null };
  });
  const z0 = await zone();
  if (z0.z) await page.locator(`#economy-panel [data-zone="${z0.z.id}"] button`, { hasText: 'Otomatik' }).tap();
  await ticks(page, 1);
  const before = await cxs(page);
  const log = { out: 0, open: 0, razed: 0 };
  for (let d = 0; d < 20; d++) {
    await ticks(page, 1440);
    await free(page);
    const z = await zone();
    const inZone = (s) => (z.z.from <= z.z.to ? s >= z.z.from && s <= z.z.to : s >= z.z.from || s <= z.z.to);
    const own = z.orders.filter((o) => o.zone);
    log.out += own.filter((o) => !inZone(o.s)).length;
    log.open = Math.max(log.open, own.length);
    log.razed += own.filter((o) => o.kind === 'demolish').length;
  }
  await wait(page, 300);
  const z1 = await zone();
  await shot('03-automation');
  const after = await cxs(page);
  check(
    `k3 (${n}): one full-automation zone set by taps works 20 days with the colony's own stock and crews: inside its tiles and its budget, never razing`,
    z0.z && z1.z.auto === 'full' && log.out === 0 && log.razed === 0 && z1.z.spent <= z1.z.budget,
    JSON.stringify({ zone: z1.z, log, modules: [before.reduce((a, x) => a + x.n, 0), after.reduce((a, x) => a + x.n, 0)] }),
  );
  if (z0.z) await page.locator(`#economy-panel [data-zone="${z0.z.id}"] button`, { hasText: 'Sil' }).tap();
  await page.locator('#economy-panel .close').tap();
  await ticks(page, 1);

  // ------------------------------------------------------------ growth: 1, 3, 5, 10, 15 modules of one complex
  // Declared: two technologies and building material.
  const spot = await page.evaluate(() => {
    const G = window.__genesis;
    const g = G.game;
    const st = g.session.state.states.find((x) => x.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'B_LOGISTICS', 'B_MATERIALS'])].sort();
    const col = st.life.colonies[0];
    window.__genesis.setStock(Object.fromEntries(['silicate', 'iron', 'copper', 'steel', 'wire', 'components', 'carbon'].map((m) => [m, Math.max(col.stock[m] ?? 0, 9000)])));
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    return G.freePlace(3) ?? { none: body.sectors.filter((q) => q.owner === g.player).map((q) => [q.index, G.freeSlots(body.id, q.index)]) };
  });
  if (spot.none) return check(`k3 (${n}): a tile with three free slots (setup)`, false, JSON.stringify(spot));
  const order = (cmd) => page.evaluate((cmd) => { const g = window.__genesis.game; g.submit({ issuer: g.player, cmd: { bodyId: g.state.homeBodyId, ...cmd } }); }, cmd);
  await order({ type: 'complex', sector: spot.sector, op: 'found', slot: 0, width: 1, family: 'logistics', modules: [{ type: 'storage', n: 1 }] });
  const steps = [];
  const now = async () => (await cxs(page)).find((x) => x.sector === spot.sector && x.slot === 0);
  const look = async (k) => {
    await ticks(page, 1);
    await finish(page, spot.sector);
    const x = await now();
    steps.push({ k, n: x?.n, w: x?.width, lit: x?.form?.lit, hash: x?.form?.hash });
    await free(page);
    await page.evaluate((i) => {
      const g = window.__genesis.game;
      g.selection = null;
      g.focusSurface(g.state.homeBodyId, i);
    }, spot.sector);
    await wait(page, 400);
    await shot(`04-modules-${String(k).padStart(2, '0')}`);
  };
  await look(1);
  // The card, by real taps: +2, +2, widen, fill, widen, fill.
  const open = async () => {
    const id = (await now()).id;
    await page.evaluate(([i, id]) => { const g = window.__genesis.game; g.openComplex(g.state.homeBodyId, i, id); }, [spot.sector, id]);
    await wait(page, 250);
    if (!(await T('tp-add').isVisible().catch(() => false))) await page.locator(`#card [data-role="tp-complex"][data-complex="${id}"]`).tap();
    await wait(page, 200);
  };
  const add = async (k) => {
    await open();
    await T('tp-add').tap();
    await wait(page, 200);
    const plus = page.locator('#card .tp-mod[data-building="storage"] [data-role="tp-plus"]');
    for (let q = 1; q < k; q++) await plus.tap();
    await page.locator('#card button[data-role="tp-confirm"]').tap();
    await wait(page, 150);
  };
  const widen = async () => {
    await open();
    await T('tp-grow').tap();
    await wait(page, 200);
    await page.locator('#card button[data-role="tp-confirm"]').tap();
    await ticks(page, 1);
    await finish(page, spot.sector);
  };
  await add(2);
  await look(3);
  await add(2);
  await look(5);
  await widen();
  await add(5);
  await look(10);
  await widen();
  await add(5);
  await look(15);
  check(
    `k3 (${n}): one complex grown from the card has 1, 3, 5, 10 and 15 modules in 1, 1, 1, 2 and 3 slots, and its drawn body grows at every step`,
    steps.map((s) => `${s.n}/${s.w}`).join() === '1/1,3/1,5/1,10/2,15/3' && steps.every((s, k) => k === 0 || s.lit > steps[k - 1].lit) && steps[4].lit > steps[0].lit * 1.8,
    JSON.stringify(steps),
  );

  // Remove one and add it again: the picture goes back and forth exactly.
  const full = (await now()).form.hash;
  const last = await page.evaluate((id) => {
    const g = window.__genesis.game;
    return g.state.bodies.flatMap((b) => b.sectors).flatMap((q) => q.macro ?? []).find((x) => x.id === id).modules.at(-1).id;
  }, (await now()).id);
  await open();
  await T('fold-modules').tap();
  await wait(page, 150);
  await T('tp-remove').last().tap();
  await wait(page, 150);
  await T('tp-remove-confirm').first().tap();
  await ticks(page, 1);
  await finish(page, spot.sector);
  const less = await now();
  await wait(page, 300);
  await shot('05-removed');
  await add(1);
  await ticks(page, 1);
  await finish(page, spot.sector);
  const again = await now();
  check(`k3 (${n}): taking one module off changes the form, adding it again gives the very same picture`, less.n === 14 && less.form.hash !== full && again.n === 15 && again.form.hash === full, JSON.stringify({ last, less: [less.n, less.form.hash], again: [again.n, again.form.hash], full }));

  // ------------------------------------------------------------ save and load
  const s0 = [await art(page), (await cxs(page)).map((x) => [x.id, x.width, x.n, x.form?.hash])];
  const ok = await page.evaluate(() => { const g = window.__genesis.game; g.save(); g.load(); return true; });
  await wait(page, 600);
  const s1 = [await art(page), (await cxs(page)).map((x) => [x.id, x.width, x.n, x.form?.hash])];
  check(`k3 (${n}): saving and loading keeps the identity, the modules and every drawn form`, ok && JSON.stringify(s0) === JSON.stringify(s1), JSON.stringify({ n: s0[1].length, art: [s0[0][0], s1[0][0]], other: s0[1].map((x, k) => [x, s1[1][k]]).filter(([a, b]) => JSON.stringify(a) !== JSON.stringify(b)).slice(0, 3) }));
}

/** A real KOMPLEKS-2.1 save opened with "Devam Et". */
async function legacy(browser, baseUrl, check) {
  const ctx = await browser.newContext({ viewport: { width: 863, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
  try {
    const text = await readFile(new URL('../tests/fixtures/save-v15-k21-species.json', import.meta.url), 'utf8');
    const old = JSON.parse(text).state;
    await page.goto(`${baseUrl}/`);
    await page.evaluate((t) => localStorage.setItem('genesis.save.quick', t), text);
    await page.reload();
    await page.tap('#menu [data-role="continue"]');
    await page.waitForFunction((t) => window.__genesis?.game?.state.tick > t, old.tick);
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    const a = await art(page);
    const x = await cxs(page);
    const count = (s) => s.bodies.flatMap((b) => b.sectors).flatMap((q) => q.macro ?? []).reduce((k, q) => k + q.modules.length, 0);
    const n = await page.evaluate(() => window.__genesis.game.state.bodies.flatMap((b) => b.sectors).flatMap((q) => q.macro ?? []).reduce((k, q) => k + q.modules.length, 0));
    const schema = await page.evaluate(() => window.__genesis.game.state.schema);
    if (x[0]) await page.evaluate((i) => window.__genesis.game.focusSurface(window.__genesis.game.state.homeBodyId, i), x[0].sector);
    await wait(page, 500);
    await page.screenshot({ path: `${SHOTS}10-legacy-v15.png` });
    check('k3 (legacy v15): "Devam Et" opens a KOMPLEKS-2.1 save: the current schema 27, the same modules, one race mark, every form drawn, no page errors', schema === 27 && n >= count(old) && a.length > 0 && new Set(a.map((q) => q?.mark)).size === 1 && x.filter((q) => q.form).every((q) => q.form.lit > 25) && errors.length === 0, JSON.stringify({ schema, n, was: count(old), a: a[0], errors: errors.slice(0, 1) }));
  } catch (e) {
    check('k3 (legacy v15): the run finishes', false, `${String(e).slice(0, 300)} ${errors[0] ?? ''}`);
  }
  await ctx.close();
}
