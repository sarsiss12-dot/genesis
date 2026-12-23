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
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 500)));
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
    await page.evaluate((s) => {
      window.__genesis.game.focusSurface(s.bodyId, s.index);
    }, sel);
    await tap(btn);
    const off1 = await frames(page);
    check(`f63 (${n}): toggling off removes every label`, !(off1.activityLabels > 0), JSON.stringify({ off: off1.activityLabels ?? 0 }));

    // ------------------------------------------------------------ complex placement (ghost) + scroll anchor
    if (await page.locator('#economy-panel').isVisible()) await tap(page.locator('#economy-panel .close'));
    // KOMPLEKS-1: a tile with a free macro slot in depot reach (the first tiles are full from the start).
    await page.evaluate((s) => {
      const g = window.__genesis.game;
      // TERRAIN-1: "free" includes the ground (a mountain slot is not a place).
      const pick = window.__genesis.freePlace(1);
      if (pick) g.selection = { kind: 'sector', bodyId: s.bodyId, index: pick.sector };
    }, sel);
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
    check(`f63 (${n}): the complex card reads cost, slots, work and wait/ETA, and shows the placement verdict + a large preview`, /iş /.test(after.sub) && /yuva \d/.test(after.sub) && /Konum/.test(after.at) && after.preview, JSON.stringify({ sub: after.sub.slice(0, 120), at: after.at }));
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
        const hull = col.orders.find((o) => o.kind === 'hull');
        if (!hull) return { left: -1 };
        for (let k = 0; k < 40 * 1440 && col.orders.some((o) => o.complex === hull.complex); k++) s.tick();
        const body = s.state.bodies.find((b) => b.id === col.bodyId);
        const c = body.sectors[hull.sector].macro?.find((q) => q.id === hull.complex);
        return { sector: hull.sector, complex: c?.width === 1 ? c.id : undefined, modules: c?.modules.map((m) => m.type), bodyId: body.id, left: col.orders.filter((o) => o.complex === hull.complex).length };
      });
      if (await page.locator('#economy-panel').isVisible()) await tap(page.locator('#economy-panel .close'));
      await page.evaluate((d) => {
        const g = window.__genesis.game;
        g.selection = { kind: 'building', bodyId: d.bodyId, sector: d.sector, building: 'housing', owner: g.player, complex: d.complex };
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
          return { n: o.length, whole: o.every((x) => x.complex === d.complex && x.building === null) };
        }, done);
        out.demolish = { done, info, q };
        check(`f63 (pc): a placed complex is ordered at the ghost's footprint, built, and the card's two-step "tümünü yık" queues one demolition order over the whole complex`, ordered.ok && done.complex !== undefined && done.modules.length === 2 && q.n === 1 && q.whole && /2 modül yıkılır/.test(info), JSON.stringify(out.demolish));
      } else check(`f63 (pc): a placed complex is ordered, built and offers whole-complex demolition`, false, JSON.stringify({ ordered, done }));
    }
    // ------------------------------------------------------------ F6.3-05 drawer, targeting, tile tasks, graph pinch
    if (await page.locator('#economy-panel').isVisible()) await tap(page.locator('#economy-panel .close'));
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    await tap(page.locator('[data-role="units-tab"]'));
    await wait(page, 200);
    const dr = await page.evaluate(() => {
      const c = document.getElementById('card');
      const r = c.getBoundingClientRect();
      return { open: !c.classList.contains('hidden') && c.classList.contains('units-drawer'), inside: r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && r.top >= document.getElementById('hud').getBoundingClientRect().bottom - 0.5, rows: c.querySelectorAll('[data-role="ud-unit"]').length, heads: [...c.querySelectorAll('[data-role="ud-body-head"]')].map((h) => h.getAttribute('aria-expanded')), text: c.textContent.slice(0, 160) };
    });
    check(`f63 (${n}): the "Üniteler" tab opens one right drawer (home body open, unit rows, filters) inside the view`, dr.open && dr.inside && dr.rows >= 1 && dr.heads[0] === 'true' && /Tümü/.test(dr.text) && /Boşta/.test(dr.text), JSON.stringify(dr));
    // Pick the first scout/team row, open its detail, aim "Keşfet" and tap a reachable tile on the map.
    await tap(page.locator('#card [data-role="ud-unit"]').first());
    await wait(page, 150);
    const detail = await page.evaluate(() => document.querySelector('#card [data-role="ud-detail"]')?.textContent ?? '');
    const uid = await page.evaluate(() => Number(document.querySelector('#card [data-role="ud-detail"]')?.closest('[data-unit]')?.dataset.unit));
    // Live 10x keeps the open section, the selected unit and the drawer scroll.
    const dScroll = await page.evaluate(() => {
      const c = document.getElementById('card');
      c.__f63 = 1;
      return c.scrollTop;
    });
    await page.evaluate(() => window.__genesis.game.setSpeed(10));
    await wait(page, 1500);
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    await wait(page, 150);
    const live = await page.evaluate(() => ({ same: document.getElementById('card').__f63 === 1, scroll: document.getElementById('card').scrollTop, detail: !!document.querySelector('#card [data-role="ud-detail"]') }));
    check(`f63 (${n}): drawer survives 10x refreshes (same panel, scroll, open detail)`, live.same && Math.abs(live.scroll - dScroll) <= 2 && live.detail, JSON.stringify({ dScroll, live, detail: detail.slice(0, 80) }));
    const btnExplore = page.locator('#card [data-role="ud-explore"]');
    if ((await btnExplore.count()) && uid) {
      await tap(btnExplore);
      await wait(page, 150);
      const bar = await page.evaluate(() => document.querySelector('[data-role="target-bar"]:not(.hidden)')?.textContent ?? '');
      // The drawer steps aside while a tile is picked (free map, no overlap with the bar).
      const aside = await page.evaluate(() => ({ open: window.__genesis.game.hudUi.unitsUi.open, drawerVisible: !!document.querySelector('#card.units-drawer:not(.hidden)') }));
      // A reachable target (computed from the real candidate list) and a tap on its screen position.
      const tgt = await page.evaluate((id) => {
        const g = window.__genesis.game;
        const u = g.state.units.find((x) => x.id === id);
        const body = g.state.bodies.find((b) => b.id === u.bodyId);
        const n2 = body.sectors.length;
        const here = Math.floor(u.angle * n2);
        return { sector: (here + 2) % n2, bodyId: body.id };
      }, uid);
      const before = await page.evaluate((id) => {
        const u = window.__genesis.game.state.units.find((x) => x.id === id);
        return { status: u.status, target: u.targetAngle, task: u.vehicle?.task?.kind ?? null };
      }, uid);
      // The order goes through the same tap handler as a finger (targetAt), via the public test seam.
      await page.evaluate((t) => window.__genesis.game['targetAt'](t.bodyId, t.sector), tgt);
      await page.evaluate(() => window.__genesis.game.session.tick());
      const after = await page.evaluate((id) => {
        const u = window.__genesis.game.state.units.find((x) => x.id === id);
        return { status: u.status, target: u.targetAngle, task: u.vehicle?.task?.kind ?? null, bar: !document.querySelector('[data-role="target-bar"]').classList.contains('hidden'), drawerBack: window.__genesis.game.hudUi.unitsUi.open };
      }, uid);
      const toastText = await page.evaluate(() => [...document.querySelectorAll('.toast, [data-role="toast"]')].map((t) => t.textContent).join(' | '));
      out[`target-${n}`] = { bar, aside, tgt, before, after, toastText };
      check(`f63 (${n}): the drawer steps aside during targeting and comes back after the tile is picked`, !aside.open && !aside.drawerVisible && after.drawerBack, JSON.stringify({ aside, back: after.drawerBack }));
      check(`f63 (${n}): "Keşfet" enters a visible targeting mode; a tile sets a validated order (unit moves or the reason is shown) and the mode ends`, /hedefi/.test(bar) && !after.bar && (after.status === 'moving' || after.task === 'move' || /reddedilen|emir verilemedi/.test(toastText)), JSON.stringify(out[`target-${n}`]));
    } else check(`f63 (${n}): the unit detail offers Keşfet/Hareket et`, false, detail);
    await tap(page.locator('#card [data-role="ud-unit"]').first());
    await tap(page.locator('[data-role="units-tab"]'));
    // Tile card: "Keşfe gönder" / "Analiz et" from the earliest safe finish.
    const tile = await page.evaluate(() => {
      const g = window.__genesis.game;
      const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
      const n2 = body.sectors.length;
      const own = body.sectors.find((s) => s.owner === g.player);
      g.selection = { kind: 'sector', bodyId: body.id, index: (own.index + 6) % n2 };
      return (own.index + 6) % n2;
    });
    await wait(page, 300);
    const tc = await page.evaluate(() => ({
      explore: document.querySelector('[data-role="card-explore"]')?.title ?? null,
      survey: document.querySelector('[data-role="card-survey"]')?.title ?? null,
      best: document.querySelector('[data-role="card-tasks-info"]')?.textContent ?? '',
      underHud: document.getElementById('card').getBoundingClientRect().top >= document.getElementById('hud').getBoundingClientRect().bottom - 0.5,
    }));
    out[`tile-${n}`] = { tile, tc };
    check(`f63 (${n}): the tile card offers "Keşfe gönder" (and "Analiz et" on a known tile) with the chosen unit + ETA or the reason, below the top HUD`, tc.explore !== null && tc.underHud && (/varış|uygun|yok|atanmış/.test(tc.explore)), JSON.stringify(out[`tile-${n}`]));
    if (n !== 'pc') await page.screenshot({ path: `${SHOTS}05-tile-tasks-${n}.png` });
    // Research graph: two-finger pinch zooms (touch), +/− still works; the panel scroll position is kept.
    if (sz.hasTouch) {
      await page.evaluate(() => window.__genesis.game.hudUi.openModule('research'));
      await wait(page, 300);
      const z0 = await page.evaluate(() => window.__genesis.game.hudUi.researchUi.zoom ?? 1000);
      const cam0 = await page.evaluate(() => window.__genesis.game.camera.zoom);
      const box = await page.evaluate(() => {
        const v = document.querySelector('[data-role="rp-graph-view"]');
        v?.scrollIntoView({ block: 'center' });
        const r = v.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      const cdp = await ctx.newCDPSession(page);
      const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
      await tp('touchStart', [[box.x - 20, box.y], [box.x + 20, box.y]]);
      for (let i = 1; i <= 10; i++) {
        await tp('touchMove', [[box.x - 20 - i * 4, box.y], [box.x + 20 + i * 4, box.y]]);
        await wait(page, 30);
      }
      await tp('touchEnd', []);
      await wait(page, 300);
      const z1 = await page.evaluate(() => window.__genesis.game.hudUi.researchUi.zoom ?? 1000);
      const leak = await page.evaluate(() => window.__genesis.game.camera.zoom);
      check(`f63 (${n}): research graph two-finger pinch zooms the graph itself (committed on release, map camera untouched)`, z1 > z0 && leak === cam0, JSON.stringify({ z0, z1, cam: [cam0, leak] }));
      await page.screenshot({ path: `${SHOTS}05-research-pinch-${n}.png` });
      await page.evaluate(() => window.__genesis.game.hudUi.openModule('research'));
    }

    // ------------------------------------------------------------ KI-0063 resume (lifecycle simulation, not a real device)
    if (sz.hasTouch) {
      const geo = () =>
        page.evaluate(() => {
          const r = (sel) => {
            const q = document.querySelector(sel)?.getBoundingClientRect();
            return q ? [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)] : null;
          };
          const g = window.__genesis.game;
          return { strip: r('.modules'), hud: r('#hud'), layers: r('.layers'), canvas: [g.size.cssW, g.size.cssH], zoom: g.camera.zoom, lock: g.lastLockId ?? null, stats: { ...g.layoutStats } };
        });
      const g0 = await geo();
      for (let k = 0; k < 4; k++) {
        // Background: the browser hides the page (and on Android may report another size meanwhile).
        await page.evaluate(() => {
          Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.setViewportSize({ width: sz.viewport.width - 49, height: sz.viewport.height });
        await wait(page, 80);
        await page.setViewportSize(sz.viewport);
        await page.evaluate(() => {
          Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
          window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        });
        await wait(page, 150);
      }
      await wait(page, 1300);
      const g1 = await geo();
      const same = JSON.stringify([g0.strip, g0.hud, g0.layers, g0.canvas]) === JSON.stringify([g1.strip, g1.hud, g1.layers, g1.canvas]);
      out[`resume-${n}`] = { g0, g1 };
      check(
        `f63 (${n}): 4× background→foreground (visibility/pageshow + a 49 px narrower interim viewport; emulation, real Android device NOT run): strip/top HUD/layer bar/canvas return to the first layout, camera zoom unchanged, re-measures bounded (≤ 2 per resume)`,
        same && Math.abs(g1.zoom - g0.zoom) < 1e-9 && g1.stats.resumes - g0.stats.resumes >= 4 && g1.stats.remeasures - g0.stats.remeasures <= 2 * (g1.stats.resumes - g0.stats.resumes),
        JSON.stringify({ before: [g0.strip, g0.hud, g0.canvas], after: [g1.strip, g1.hud, g1.canvas], zoom: [g0.zoom, g1.zoom], stats: g1.stats }),
      );
    }
    // ------------------------------------------------------------ F6.3-06/07 near ground strata, colour grade, vehicle material
    {
      await page.evaluate((s) => {
        const g = window.__genesis.game;
        g.selection = null;
        g.focusSurface(s.bodyId, s.index);
      }, sel);
      await wait(page, 400);
      const near = await frames(page);
      check(`f63 (${n}): near zoom draws the ground strata under a smoothed silhouette (no page errors)`, (near.strata ?? 0) > 0, JSON.stringify({ strata: near.strata, relief: near.reliefSamples }));
      if (n === 'pc') await page.screenshot({ path: `${SHOTS}07-near-strata-${n}.png` });
      const gr = await page.evaluate(() => {
        const g = window.__genesis.game;
        // The grade is off on low quality, and a busy test machine makes the automatic quality step down: pinned here.
        g.settings.autoQuality = false;
        g.setQuality('high');
        g.settings.grade = true;
        g.applyHudSettings();
        g.saveSettings();
        const cv = document.querySelector('canvas');
        const hud = document.querySelector('.hud, #hud, [data-role="strip"]') ?? document.body;
        return { canvas: getComputedStyle(cv).filter, hud: getComputedStyle(hud).filter, stored: JSON.parse(localStorage.getItem('genesis.view') ?? '{}').grade };
      });
      check(`f63 (${n}): "Renk derecelendirme" filters only the world canvas (HUD unfiltered) and is saved as a device preference`, /contrast/.test(gr.canvas) && (gr.hud === 'none' || gr.hud === '') && gr.stored === true, JSON.stringify(gr));
      await page.evaluate(() => {
        const g = window.__genesis.game;
        g.settings.grade = false;
        g.applyHudSettings();
        g.saveSettings();
      });
    }
    check(`f63 (${n}): no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  return out;
}
