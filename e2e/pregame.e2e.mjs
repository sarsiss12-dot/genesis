// F2.0-07 pregame species creator: landscape layout without overlaps, editing,
// templates (incl. a corrupt one), hostile-world confirmation and a start
// whose world matches the preview. Desktop Chromium and mobile *emulation*
// (not a real device, KI-0001).
import { devices } from 'playwright';

/** Layout facts of the pregame screen (all in CSS px). */
async function layout(page) {
  return page.evaluate(() => {
    const r = (sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom };
    };
    const overlap = (a, b) => a && b && a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const parts = { head: r('.pg-head'), editor: r('.pg-editor'), side: r('.pg-side'), preview: r('.pg-preview'), summary: r('.pg-summary'), start: r('[data-role="start"]') };
    const inside = Object.values(parts).every((p) => p && p.x >= -0.5 && p.y >= -0.5 && p.r <= vw + 0.5 && p.b <= vh + 0.5);
    const overlaps = [
      ['head', 'editor'],
      ['head', 'side'],
      ['editor', 'side'],
      ['preview', 'summary'],
      ['summary', 'start'],
    ].filter(([a, b]) => overlap(parts[a], parts[b]));
    const buttons = [...document.querySelectorAll('#pregame button:not([disabled])')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect());
    const minBtn = Math.min(...buttons.map((b) => Math.min(b.width, b.height)));
    const hScroll = document.documentElement.scrollWidth > vw + 1 || document.querySelector('.pg-editor').scrollWidth > document.querySelector('.pg-editor').clientWidth + 1;
    return { vw, vh, inside, overlaps: overlaps.map((o) => o.join('/')), minBtn, hScroll, parts };
  });
}

export async function runPregame(browser, baseUrl, outDir, check) {
  for (const [name, opts] of [
    ['mobile', devices['Pixel 7 landscape']],
    ['small-phone', { viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
    ['desktop', { viewport: { width: 1280, height: 720 } }],
  ]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(baseUrl);
    await page.waitForSelector('#pregame [data-role="habitability"]');
    let ok = true;
    let detail = [];
    for (const tab of ['bio', 'anatomy', 'traits', 'world']) {
      await page.click(`#pregame [data-tab="${tab}"]`);
      await page.waitForTimeout(150);
      const l = await layout(page);
      const good = l.inside && l.overlaps.length === 0 && !l.hScroll && l.minBtn >= 36;
      if (!good) detail.push(`${tab}: ${JSON.stringify({ inside: l.inside, overlaps: l.overlaps, hScroll: l.hScroll, minBtn: l.minBtn })}`);
      ok &&= good;
      if (name !== 'desktop') await page.screenshot({ path: `${outDir}/pregame-${name}-${tab}.png` });
    }
    check(`pregame (${name}): landscape layout fits, no overlaps, no horizontal scroll, targets >= 36 px on every tab`, ok, detail.join(' | ') || `${(await layout(page)).vw}x${(await layout(page)).vh}`);
    check(`pregame (${name}): game does not start before "Başlat"`, await page.evaluate(() => window.__genesis === undefined));
    if (name === 'desktop') {
      check(`pregame (${name}): no page errors`, errors.length === 0, errors.join(' | '));
      await ctx.close();
      continue;
    }

    // --- Editing: an incompatible choice is fixed and explained; the spin is explained.
    await page.click('#pregame [data-tab="bio"]');
    await page.click('#pregame [aria-label="Biyokimya"] [data-id="silicon"]');
    await page.waitForTimeout(300);
    const notice = await page.locator('#pregame [data-role="notice"]').innerText().catch(() => '');
    const water = page.locator('#pregame [aria-label="Çözücü (yaşam sıvısı)"] [data-id="water"]');
    check(`pregame (${name}): silicon disables water and switches the solvent with an explanation`, (await water.isDisabled()) && /Çözücü/.test(notice), notice);
    const spinText = await page.locator('#pregame [data-role="spin"]').innerText();
    check(`pregame (${name}): summary explains the spin direction`, /saat yönü/.test(spinText) && /tohum/.test(spinText), spinText.slice(0, 60));

    // --- Traits: budget is enforced in the UI; conflicting traits are disabled.
    await page.click('#pregame [data-tab="traits"]');
    for (const t of ['hardy', 'nimble', 'industrious']) await page.click(`#pregame [data-id="${t}"]`);
    await page.waitForTimeout(150);
    const fragile = await page.locator('#pregame [data-id="fragile"]').isDisabled();
    await page.click('#pregame [data-id="adaptable"]');
    await page.waitForTimeout(300);
    const overBudget = await page.locator('#pregame [data-role="error"]').allInnerTexts();
    const startDisabled = await page.locator('#pregame [data-role="start"]').isDisabled();
    check(`pregame (${name}): over-budget design is explained and cannot start; conflicting trait disabled`, fragile && overBudget.some((t) => /bütçesi/.test(t)) && startDisabled, overBudget.join(' | '));
    await page.click('#pregame [data-id="adaptable"]');

    // --- Templates: save, list after reload, load; a corrupt template is rejected with a reason.
    await page.click('#pregame [data-tab="world"]');
    await page.fill('#pregame [aria-label="Şablon adı"]', 'Kristal');
    await page.click('#pregame [data-role="template-save"]');
    await page.evaluate(() => localStorage.setItem('genesis.species.Bozuk', '{"format":"genesis-species","version":1,"design":{"name":"x"}}'));
    await page.reload();
    await page.waitForSelector('#pregame [data-role="habitability"]');
    await page.click('#pregame [data-tab="world"]');
    await page.click('#pregame [data-role="template-load"][data-name="Bozuk"]');
    await page.waitForTimeout(150);
    const bad = await page.locator('#pregame [data-role="notice"]').innerText();
    await page.click('#pregame [data-role="template-load"][data-name="Kristal"]');
    await page.waitForTimeout(300);
    const loaded = await page.evaluate(() => window.__genesisPregame.design);
    check(`pregame (${name}): template saved, survives reload and loads; corrupt template rejected with a reason`, loaded.biochem === 'silicon' && loaded.traits.join() === 'hardy,nimble,industrious' && /bozuk/i.test(bad), `${bad} / ${JSON.stringify({ b: loaded.biochem, t: loaded.traits })}`);

    // --- Hostile random homeworld asks for confirmation (never silently blocked).
    await page.fill('#pregame [aria-label="Tohum"]', 'pg-e2e');
    await page.press('#pregame [aria-label="Tohum"]', 'Enter');
    await page.click('#pregame [data-id="random"]');
    await page.waitForTimeout(400);
    const hostile = await page.locator('#pregame [data-role="blocking"]').count();
    let confirmOk = true;
    if (hostile > 0) {
      const label = await page.locator('#pregame [data-role="start"]').innerText();
      await page.click('#pregame [data-role="start"]');
      const still = await page.locator('#pregame').count();
      confirmOk = /uyarı/.test(label) && still === 1 && /Yine de/.test(await page.locator('#pregame [data-role="start"]').innerText());
    }
    check(`pregame (${name}): a hostile random homeworld is explained and needs a second confirmation`, confirmOk, `blocking lines ${hostile}`);
    await page.click('#pregame [data-id="fitted"]');
    await page.waitForTimeout(400);

    // --- Start: the game world is the previewed world.
    const preview = await page.evaluate(() => {
      const w = window.__genesisPregame.preview.world;
      const home = w.bodies.find((b) => b.id === w.homeBodyId);
      return { climate: home.climate, spin: home.spin, species: w.species.map((s) => s.design.name), seed: w.config.seed, hab: document.querySelector('#pregame [data-role="habitability"]').textContent };
    });
    await page.click('#pregame [data-role="start"]');
    await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
    const game = await page.evaluate(() => {
      const s = window.__genesis.game.state;
      const home = s.bodies.find((b) => b.id === s.homeBodyId);
      return { climate: home.climate, spin: home.spin, species: s.species.map((x) => x.design.name), seed: s.config.seed, biochem: s.species[0].design.biochem, pregame: document.querySelectorAll('#pregame').length };
    });
    check(
      `pregame (${name}): "Başlat" starts exactly the previewed world (seed, climate, spin, species)`,
      game.pregame === 0 && game.seed === preview.seed && JSON.stringify(game.climate) === JSON.stringify(preview.climate) && game.spin === preview.spin && game.species.join() === preview.species.join() && game.biochem === 'silicon',
      `${preview.hab} · ${JSON.stringify(game.climate)}`,
    );
    await page.screenshot({ path: `${outDir}/pregame-${name}-started.png` });
    check(`pregame (${name}): no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
