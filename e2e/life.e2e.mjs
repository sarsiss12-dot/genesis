import { resDrop } from './hud.mjs';
// F3.0-08: the compact "Nüfus/Yaşam" panel and sector ecology in a species
// game started from the pregame (mobile *emulation*, not a real device; KI-0001).

/** Pause, then wait for the next tick to apply queued commands. */
async function settle(page) {
  await page.evaluate(() => window.__genesis.game.setSpeed(1));
  const t = await page.evaluate(() => window.__genesis.game.state.tick);
  await page.waitForFunction((t0) => window.__genesis.game.state.tick >= t0 + 2, t);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await page.waitForTimeout(350);
}

export async function runLife(page, name, outDir, check) {
  const colony = () =>
    page.evaluate(() => {
      const g = window.__genesis.game;
      const me = g.state.states.find((s) => s.id === g.player);
      const c = me.life.colonies[0];
      return { mode: c.labor.mode, shares: c.labor.shares, levels: c.labor.levels ?? null, crisis: me.life.crisis, harvest: c.harvest };
    });
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  // HUD: the one-line summary and the toggle; the panel opens and closes.
  // HUD.1: food and people dropdowns of the top bar replace the old one-line summary.
  const hud = { line: `${await resDrop(page, 'food', true)} ${await resDrop(page, 'people', true)}`, toggle: await page.evaluate(() => !!document.querySelector('[data-role="life-toggle"]:not([hidden])')) };
  await page.locator('[data-role="life-toggle"]').tap();
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const p = document.getElementById('life-panel');
    const r = p.getBoundingClientRect();
    const btns = [...p.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 0);
    const txt = (role) => p.querySelector(`[data-role="${role}"]`)?.textContent ?? '';
    return {
      visible: !p.classList.contains('hidden'),
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
      // The panel must not cover any HUD button (the HUD wraps to two rows on narrow screens).
      overHud: [...document.querySelectorAll('#hud button')].filter((b) => {
        const q = b.getBoundingClientRect();
        return q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
      }).length,
      share: +(r.width / innerWidth).toFixed(2),
      minBtn: Math.min(...btns.map((b) => Math.min(b.width, b.height))),
      pop: txt('lp-pop'),
      work: txt('lp-work'),
      food: txt('lp-food'),
      health: txt('lp-health'),
      welfare: txt('lp-welfare'),
      eco: txt('lp-ecology'),
    };
  });
  check(
    `life (${name}): HUD life line + toggle; panel opens inside the view, over no HUD button (≤ 60% width), real numbers for population/work/food/health/welfare/ecology, touch targets ≥ 40 px`,
    /Besin stoğu/.test(hud.line) && /Refah/.test(hud.line) && hud.toggle && panel.visible && panel.inside && panel.overHud === 0 && panel.share <= 0.6 && panel.minBtn >= 40 && /kişi/.test(panel.pop) && /İşgücü \d/.test(panel.work) && /net/.test(panel.food) && /Sağlık %\d/.test(panel.health) && /refah/.test(panel.welfare) && /Ekoloji/.test(panel.eco),
    JSON.stringify({ ...panel, line: hud.line.slice(0, 80) }),
  );
  await page.screenshot({ path: `${outDir}/life-panel-${name}.png` });
  // F6.1-02: compact workforce ledger + six categories with a high/normal/low selector (host command).
  const ledger = await page.evaluate(() => ({
    line: document.querySelector('#life-panel [data-role="lp-workforce"]')?.textContent ?? '',
    jobs: [...document.querySelectorAll('#life-panel .lp-job')].map((r) => r.dataset.job),
  }));
  await page.locator('#life-panel [data-job="science"] button[aria-label="Bilim önceliği: yüksek"]').tap();
  await settle(page);
  const lv1 = await colony();
  await page.locator('#life-panel [data-job="science"] button[aria-label="Bilim önceliği: normal"]').tap();
  await settle(page);
  const lv2 = await colony();
  check(
    `life (${name}): F6.1-02 workforce line (population/workable/assigned/idle/positions) and six job categories; science high → normal through the laborLevel command`,
    /Nüfus [\d.]+ · çalışabilir [\d.]+ · atanmış [\d.]+ · boşta [\d.]+ · iş pozisyonu/.test(ledger.line) && ledger.jobs.join(',') === 'food,service,mining,industry,build,science' && lv1.levels?.science === 'high' && lv2.levels === null,
    JSON.stringify({ line: ledger.line, jobs: ledger.jobs, lv1: lv1.levels, lv2: lv2.levels }),
  );
  // F6.2-05: the workforce tab puts the six categories with bars and the ▲●▼ selectors in the first viewport.
  await page.locator('#life-panel [data-role="lp-tab-work"]').tap();
  await settle(page);
  const work = await page.evaluate(() => {
    const p = document.getElementById('life-panel');
    const pr = p.getBoundingClientRect();
    const rows = [...p.querySelectorAll('.lp-job')];
    const lv = [...p.querySelectorAll('.lp-job button[aria-label$="önceliği: yüksek"], .lp-job button[aria-label$="önceliği: düşük"]')];
    const vis = (e) => {
      const r = e.getBoundingClientRect();
      return r.bottom <= Math.min(innerHeight, pr.bottom) + 0.5 && r.top >= pr.top - 0.5;
    };
    return { rows: rows.map((r) => r.dataset.job), bars: p.querySelectorAll('[data-role="lp-bar"]').length, levels: lv.length, levelsVisible: lv.filter(vis).length, stockGone: !p.querySelector('[data-role="lp-food"]') };
  });
  if (name !== 'pc') await page.screenshot({ path: `${outDir}/life-work-${name}.png` });
  await page.locator('#life-panel [data-role="lp-tab-overview"]').tap();
  await settle(page);
  check(`life (${name}): F6.2-05 workforce tab — six categories with bars and ▲/▼ levels inside the first viewport (no scrolling)`, work.rows.join(',') === 'food,service,mining,industry,build,science' && work.bars === 6 && work.levels === 12 && work.levelsVisible === 12 && work.stockGone, JSON.stringify(work));
  // Labour: manual mode, a share step, back to automatic; crisis policy both ways.
  await page.locator('#life-panel [data-role="labor-mode"] button', { hasText: 'Elle' }).tap();
  await settle(page);
  const m1 = await colony();
  await page.locator('#life-panel [data-job="food"] button[aria-label$="payını artır"]').tap();
  await settle(page);
  const m2 = await colony();
  await page.locator('#life-panel [data-role="labor-mode"] button', { hasText: 'Otomatik' }).tap();
  await page.locator('#life-panel [data-role="crisis-policy"] button', { hasText: 'Doğal seyre bırak' }).tap();
  await settle(page);
  const m3 = await colony();
  await page.locator('#life-panel [data-role="crisis-policy"] button', { hasText: 'Önle' }).tap();
  await settle(page);
  const m4 = await colony();
  check(
    `life (${name}): panel controls go through commands (manual mode, +50‰ food share, back to auto, crisis policy allow/prevent)`,
    m1.mode === 'manual' && m2.shares.food === m1.shares.food + 50 && m3.mode === 'auto' && m3.crisis === 'allow' && m4.crisis === 'prevent',
    JSON.stringify([m1.mode, m1.shares.food, m2.shares.food, m3.mode, m3.crisis, m4.crisis]),
  );
  await page.locator('#life-panel .close').tap();
  const closed = await page.evaluate(() => document.getElementById('life-panel').classList.contains('hidden'));

  // Sector details of an own land sector: biome/soil/fauna, weather, harvest modes.
  const det = await page.evaluate(() => {
    const G = window.__genesis;
    const g = G.game;
    const s = g.state;
    const b = s.bodies.find((x) => x.id === s.homeBodyId);
    const sec = b.sectors.find((x) => x.owner === g.player && x.population > 0);
    const h = G.homeScreen();
    const a = ((sec.index + 0.5) / b.sectors.length + g.renderRotation(b.id) + g.camera.rot / (Math.PI * 2)) * Math.PI * 2;
    g.openDetails({ x: h.x + Math.cos(a) * h.r * 0.9, y: h.y + Math.sin(a) * h.r * 0.9 });
    const d = document.getElementById('details');
    const t = (r) => d.querySelector(`[data-role="${r}"]`)?.textContent ?? '';
    return { sector: sec.index, picked: g.selection?.index ?? null, ecology: t('ecology'), weather: t('weather'), harvest: t('harvest'), protect: !!d.querySelector('[data-harvest="protect"]') };
  });
  let harvested = false;
  if (det.protect) {
    await page.locator('#details [data-harvest="protect"]').tap();
    await settle(page);
    harvested = await page.evaluate((i) => {
      const g = window.__genesis.game;
      const me = g.state.states.find((s) => s.id === g.player);
      return me.life.colonies[0].harvest[String(i)] === 'protect';
    }, det.picked);
  }
  check(
    `life (${name}): panel closes; own sector details show biome/soil, weather and harvest mode; "Koruma" applies through a command`,
    closed && /Biyom/.test(det.ecology) && /toprak/.test(det.ecology) && /Hava/.test(det.weather) && /Yabani hasat/.test(det.harvest) && harvested,
    JSON.stringify(det),
  );
  await page.evaluate(() => window.__genesis.game.closeDetails());

  // Close zoom: weather/ecology visuals are presentation only (state unchanged at both qualities).
  const vis = await page.evaluate(async () => {
    const G = window.__genesis;
    const g = G.game;
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))));
    g.camera.zoom *= Math.max(1, 1400 / G.homeScreen().r);
    await frames();
    // Look at the own surface (rim), as in the art checks.
    const s = g.state;
    const b = s.bodies.find((x) => x.id === s.homeBodyId);
    const idx = b.sectors.findIndex((x) => x.owner === g.player);
    const h = G.homeScreen();
    const a = ((idx + 0.5) / b.sectors.length + g.renderRotation(b.id) + g.camera.rot / (Math.PI * 2)) * Math.PI * 2;
    g.camera.pan(-Math.cos(a) * h.r * 0.85, -Math.sin(a) * h.r * 0.85);
    g.followId = null;
    await frames();
    const before = JSON.stringify(g.state);
    const hi = { ...G.workload().render };
    g.setQuality('low');
    await frames();
    const lo = { ...G.workload().render };
    g.setQuality('high');
    await frames();
    return { same: before === JSON.stringify(g.state), r: Math.round(G.homeScreen().r), hi: { weather: hi.weather ?? 0, flora: hi.flora, fauna: hi.fauna, creatures: hi.creatures, degraded: hi.degraded ?? 0 }, lo: { weather: lo.weather ?? 0, flora: lo.flora } };
  });
  check(`life (${name}): close-zoom weather/ecology visuals never change the simulation state; low quality draws no more weather marks than high (surface in view)`, vis.same && vis.r >= 520 && vis.hi.flora + vis.hi.creatures > 0 && vis.lo.weather <= vis.hi.weather, JSON.stringify(vis));
  await page.screenshot({ path: `${outDir}/life-close-${name}.png` });
}
