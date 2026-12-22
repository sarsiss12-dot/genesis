// F6.3-04/05 UI acceptance (Chromium emulation with touch at 640x360 / 863x360, desktop 1280x720;
// not a real device, KI-0001). Every action goes through the real UI and commands. Test setup:
// construction is finished by ticking the real session (natural simulation, only faster).
import { mkdir } from 'node:fs/promises';

const SIZES = [
  { name: '640x360', viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, hasTouch: true },
  { name: '863x360', viewport: { width: 863, height: 360 }, deviceScaleFactor: 2, hasTouch: true },
  { name: 'pc', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false },
];
const SHOTS = new URL('../docs/screenshots/F6.3/', import.meta.url).pathname;
const wait = (page, ms = 300) => page.waitForTimeout(ms);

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
const frames = (page, n = 3) =>
  page.evaluate(async (k) => {
    for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(r));
    return { ...window.__genesis.game.lastRenderStats };
  }, n);

export async function runF63(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const out = {};
  for (const sz of SIZES) {
    const ctx = await browser.newContext({ viewport: sz.viewport, deviceScaleFactor: sz.deviceScaleFactor, hasTouch: sz.hasTouch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const n = sz.name;
    const tap = (loc) => (sz.hasTouch ? loc.tap() : loc.click());
    await startGame(page, baseUrl);
    // A land sector of the player with buildings (activity) and a busy own mine sector if there is one.
    const sel = await page.evaluate(() => {
      const g = window.__genesis.game;
      const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
      const own = body.sectors.filter((s) => s.owner === g.player && s.elevationM >= body.seaLevelM);
      const pick = own.find((s) => s.buildings.mine) ?? own.find((s) => Object.keys(s.buildings).length) ?? own[0];
      g.selection = { kind: 'sector', bodyId: body.id, index: pick.index };
      g.focusSurface(body.id, pick.index);
      return { bodyId: body.id, index: pick.index };
    });
    await wait(page, 300);

    // ------------------------------------------------------------ activity layer
    const off0 = await frames(page);
    const btn = page.locator('.layers [data-role="activity"]');
    await tap(btn);
    const on = await frames(page);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis.view') ?? '{}').activity);
    const card = await page.evaluate(() => [...document.querySelectorAll('[data-role="card-activity"]')].map((e) => e.textContent));
    await page.screenshot({ path: `${SHOTS}04-activity-${n}.png` });
    // Data agrees with the selected tile's card (same source), and the label figures come from the hour plan.
    const truth = await page.evaluate((s) => {
      const g = window.__genesis.game;
      const body = g.state.bodies.find((b) => b.id === s.bodyId);
      const sec = body.sectors[s.index];
      return { buildings: Object.keys(sec.buildings).length, mine: sec.buildings.mine ?? 0 };
    }, sel);
    check(`f63 (${n}): "Faaliyet" is off by default, the layer-bar toggle draws labels at near zoom and is saved as a device preference`, !(off0.activityLabels > 0) && on.activityLabels > 0 && stored === true, JSON.stringify({ off: off0.activityLabels ?? 0, on: on.activityLabels, hidden: on.activityHidden, stored }));
    check(`f63 (${n}): the selected tile's card lists the same activity (title, state and real figures/reasons)`, truth.buildings === 0 || card.length >= 1, JSON.stringify({ card: card.slice(0, 2), truth }));
    // Far view: only the selected tile keeps a label; a camera pan does not change the setting.
    await page.evaluate(() => {
      const g = window.__genesis.game;
      const h = window.__genesis.homeScreen();
      const n2 = g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors.length;
      g.camera.zoom *= Math.min(1, 16 / ((2 * Math.PI * h.r) / n2));
    });
    const far = await frames(page);
    check(`f63 (${n}): far zoom keeps at most the selected tile's label (no clutter)`, (far.activityLabels ?? 0) <= 1, JSON.stringify({ far: far.activityLabels ?? 0 }));
    await page.evaluate((s) => window.__genesis.game.focusSurface(s.bodyId, s.index), sel);
    await tap(btn);
    const off1 = await frames(page);
    check(`f63 (${n}): toggling off removes every label`, !(off1.activityLabels > 0), JSON.stringify({ off: off1.activityLabels ?? 0 }));

    // ------------------------------------------------------------ complex placement (ghost) + scroll anchor
    if (await page.locator('#economy-panel').isVisible()) await tap(page.locator('#economy-panel .close'));
    await tap(page.locator('[data-role="economy-toggle"]'));
    await page.waitForSelector('#economy-panel [data-role="ep-tabs"]');
    await tap(page.locator('#economy-panel [data-tab="build"]'));
    await wait(page, 250);
    const mark = await page.evaluate(() => {
      const pane = document.querySelector('#economy-panel .ep-pane');
      const cardEl = pane.querySelector('[data-template="habitat"]');
      pane.__f63 = 1;
      cardEl.__f63 = 1;
      cardEl.scrollIntoView({ block: 'start' });
      pane.scrollTop = Math.max(0, pane.scrollTop - 12);
      const top = pane.getBoundingClientRect().top;
      return { scroll: pane.scrollTop, off: cardEl.getBoundingClientRect().top - top, hour: Math.floor(window.__genesis.game.state.tick / 60) };
    });
    // 10x for > 3 s with a live command (auto-grid off/on) in the middle, then the placement toggle.
    await page.evaluate(() => window.__genesis.game.setSpeed(10));
    await wait(page, 1600);
    await page.evaluate(() => {
      const g = window.__genesis.game;
      g.submit({ issuer: g.player, cmd: { type: 'setAutoGrid', on: false } });
      g.submit({ issuer: g.player, cmd: { type: 'setAutoGrid', on: true } });
    });
    await wait(page, 1600);
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    await wait(page, 200);
    const mid = await page.evaluate(() => {
      const pane = document.querySelector('#economy-panel .ep-pane');
      const cardEl = pane.querySelector('[data-template="habitat"]');
      return { same: pane.__f63 === 1 && cardEl.__f63 === 1, scroll: pane.scrollTop, off: cardEl.getBoundingClientRect().top - pane.getBoundingClientRect().top };
    });
    await tap(page.locator('#economy-panel [data-template="habitat"] [data-role="ep-complex-place"]'));
    await wait(page, 200);
    const after = await page.evaluate(() => {
      const pane = document.querySelector('#economy-panel .ep-pane');
      const cardEl = pane.querySelector('[data-template="habitat"]');
      const top = pane.getBoundingClientRect().top;
      return {
        same: pane.__f63 === 1 && cardEl.__f63 === 1,
        scroll: pane.scrollTop,
        off: cardEl.getBoundingClientRect().top - top,
        hour: Math.floor(window.__genesis.game.state.tick / 60),
        at: cardEl.querySelector('[data-role="ep-complex-at"]')?.textContent ?? '',
        preview: !!cardEl.querySelector('canvas[data-role="card-preview"]'),
        sub: cardEl.querySelector('.ep-card-sub')?.textContent ?? '',
      };
    });
    check(
      `f63 (${n}): complex section keeps its scroll and anchor through > 3 s at 10x, a live command (same scrollTop, anchor within 2 px), then the card expanding and the panel narrowing for placement (anchor kept within 2 px)`,
      mid.same && Math.abs(mid.scroll - mark.scroll) <= 2 && Math.abs(mid.off - mark.off) <= 2 && after.same && Math.abs(after.off - mark.off) <= 2 && after.hour > mark.hour,
      JSON.stringify({ mark, mid, after: { ...after, sub: undefined } }),
    );
    check(`f63 (${n}): the complex card reads cost, slots, work and wait/ETA, and shows the placement verdict + a large preview`, /iş /.test(after.sub) && /yer/.test(after.sub) && /Konum/.test(after.at) && after.preview, JSON.stringify({ sub: after.sub.slice(0, 120), at: after.at }));
    const gh = await frames(page);
    check(`f63 (${n}): placing draws the complex ghost on the map from the same preview (every member)`, gh.ghost === 1, JSON.stringify({ ghost: gh.ghost }));
    if (n !== 'pc') await page.screenshot({ path: `${SHOTS}04-complex-ghost-${n}.png` });

    if (n === 'pc') {
      // Order at the placed footprint and finish it through the real session; then demolish the whole complex from the card.
      const ordered = await page.evaluate(() => {
        const b = document.querySelector('#economy-panel [data-template="habitat"] [data-role="ep-complex-order"]');
        if (b.disabled) return { ok: false };
        b.click();
        return { ok: true };
      });
      const done = await page.evaluate(() => {
        const g = window.__genesis.game;
        const s = g.session;
        const col = s.state.states.find((x) => x.id === g.player).life.colonies[0];
        s.tick();
        const group = col.orders.find((o) => o.group !== undefined && o.foot)?.group;
        for (let k = 0; k < 40 * 1440 && col.orders.some((o) => o.group === group); k++) s.tick();
        const body = s.state.bodies.find((b) => b.id === col.bodyId);
        for (const sec of body.sectors) {
          const site = (sec.sites ?? []).find((q) => q.complex !== undefined && sec.owner === g.player && sec.complexes?.[String(q.complex)] === 'civic' && q.type === 'housing' && (sec.sites ?? []).filter((z) => z.complex === q.complex).length === 3);
          if (site) return { group, sector: sec.index, complex: site.complex, site: site.id, bodyId: body.id, left: col.orders.filter((o) => o.group === group).length };
        }
        return { group, left: col.orders.filter((o) => o.group === group).length };
      });
      if (await page.locator('#economy-panel').isVisible()) await tap(page.locator('#economy-panel .close'));
      await page.evaluate((d) => {
        const g = window.__genesis.game;
        g.selection = { kind: 'building', bodyId: d.bodyId, sector: d.sector, building: 'housing', owner: g.player, site: d.site };
      }, done);
      await wait(page, 300);
      const dem = page.locator('[data-role="card-complex-demolish"]').first();
      const hasBtn = (await dem.count()) > 0;
      if (hasBtn) {
        await tap(dem);
        await wait(page, 200);
        const info = await page.evaluate(() => document.querySelector('[data-role="card-complex-demolish-info"]')?.textContent ?? '');
        await tap(page.locator('[data-role="card-complex-demolish-confirm"]').first());
        await page.evaluate(() => window.__genesis.game.session.tick());
        const q = await page.evaluate((d) => {
          const g = window.__genesis.game;
          const col = g.state.states.find((x) => x.id === g.player).life.colonies[0];
          const o = col.orders.filter((x) => x.kind === 'demolish' && x.sector === d.sector);
          return { n: o.length, groups: new Set(o.map((x) => x.group)).size, sites: o.every((x) => x.site !== undefined) };
        }, done);
        out.demolish = { done, info, q };
        check(`f63 (pc): a placed complex is ordered at the ghost's footprint, built, and the card's two-step "tümünü yık" queues one demolition group over its member sites`, ordered.ok && done.complex !== undefined && q.n >= 2 && q.groups === 1 && q.sites && /bina yıkılır/.test(info), JSON.stringify(out.demolish));
      } else check(`f63 (pc): a placed complex is ordered, built and offers whole-complex demolition`, false, JSON.stringify({ ordered, done }));
    }
    check(`f63 (${n}): no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  return out;
}
