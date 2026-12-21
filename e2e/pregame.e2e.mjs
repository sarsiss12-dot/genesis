// F2.0-07 pregame species creator: landscape layout without overlaps, editing,
// templates (incl. a corrupt one), hostile-world confirmation and a start
// whose world matches the preview. Desktop Chromium and mobile *emulation*
// (not a real device, KI-0001).
import { devices } from 'playwright';
import { runLife } from './life.e2e.mjs';
import { runEconomy } from './economy.e2e.mjs';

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
    const parts = { head: r('.pg-head'), editor: r('.pg-editor'), stage: r('.pg-stage'), side: r('.pg-side'), preview: r('.pg-preview'), summary: r('.pg-summary'), start: r('[data-role="start"]') };
    const inside = Object.values(parts).every((p) => p && p.x >= -0.5 && p.y >= -0.5 && p.r <= vw + 0.5 && p.b <= vh + 0.5);
    const overlaps = [
      ['head', 'editor'],
      ['head', 'side'],
      ['editor', 'side'],
      ['editor', 'stage'],
      ['stage', 'side'],
      ['preview', 'summary'],
      ['summary', 'start'],
    ].filter(([a, b]) => overlap(parts[a], parts[b]));
    const buttons = [...document.querySelectorAll('#pregame button:not([disabled])')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect());
    const minBtn = Math.min(...buttons.map((b) => Math.min(b.width, b.height)));
    const hScroll = document.documentElement.scrollWidth > vw + 1 || document.querySelector('.pg-editor').scrollWidth > document.querySelector('.pg-editor').clientWidth + 1;
    const stageLargest = parts.stage.w >= parts.editor.w && parts.stage.w >= parts.side.w;
    return { vw, vh, inside, stageLargest, overlaps: overlaps.map((o) => o.join('/')), minBtn, hScroll, parts };
  });
}

/** First entry shows the main menu; "Yeni Oyun" opens the species designer. */
async function enterPregame(page) {
  await page.waitForSelector('#menu [data-role="new"]');
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="habitability"]');
}

/** A cheap fingerprint of the live creature canvas. */
function creatureHash(page) {
  return page.evaluate(() => {
    const c = document.querySelector('#pregame [data-role="creature"]');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0;
    return h;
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
    // --- Main menu (F2.1-07): shown on a normal first entry; unavailable items say why.
    const menu = await page.evaluate(() => {
      const q = (r) => document.querySelector(`#menu [data-role="${r}"]`);
      return {
        shown: !!q('new') && !document.getElementById('menu').classList.contains('hidden'),
        game: window.__genesis !== undefined,
        cont: q('continue')?.disabled === true && /kayıt/i.test(q('continue')?.textContent ?? ''),
        mp: q('multiplayer')?.disabled === true && /henüz mevcut değil/.test(q('multiplayer')?.textContent ?? ''),
        fs: !!q('fullscreen'),
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1 || document.documentElement.scrollHeight > window.innerHeight + 1,
      };
    });
    check(`menu (${name}): first entry shows the main menu (no game yet); Devam Et/Çok Oyunculu disabled with a reason; fullscreen button; no overflow`, menu.shown && !menu.game && menu.cont && menu.mp && menu.fs && !menu.overflow, JSON.stringify(menu));
    if (name !== 'desktop') await page.screenshot({ path: `${outDir}/menu-${name}.png` });
    await page.click('#menu [data-role="settings"]');
    const settingsOpen = await page.locator('#menu [data-role="settings-panel"]').isVisible();
    await page.click('#menu [data-role="settings"]');
    await enterPregame(page);
    let ok = true;
    let detail = [];
    for (const tab of ['bio', 'anatomy', 'traits', 'world']) {
      await page.click(`#pregame [data-tab="${tab}"]`);
      await page.waitForTimeout(150);
      const l = await layout(page);
      const good = l.inside && l.overlaps.length === 0 && !l.hScroll && l.minBtn >= 36 && l.stageLargest;
      if (!good) detail.push(`${tab}: ${JSON.stringify({ inside: l.inside, overlaps: l.overlaps, hScroll: l.hScroll, minBtn: l.minBtn, stageLargest: l.stageLargest })}`);
      ok &&= good;
      if (name !== 'desktop') await page.screenshot({ path: `${outDir}/pregame-${name}-${tab}.png` });
    }
    check(`pregame (${name}): three columns, creature stage widest, layout fits, no overlaps, no horizontal scroll, targets >= 36 px on every tab`, ok, detail.join(' | ') || `${(await layout(page)).vw}x${(await layout(page)).vh}`);
    check(`pregame (${name}): game does not start before "Başlat"`, await page.evaluate(() => window.__genesis === undefined));
    if (name === 'desktop') {
      check(`menu (${name}): settings panel opens from the menu`, settingsOpen);
      // Live creature: anatomy edits redraw it; rotation changes the view; back keeps the design.
      await page.click('#pregame [data-tab="anatomy"]');
      const h0 = await creatureHash(page);
      const legs = await page.evaluate(() => window.__genesisPregame.design.anatomy.legs);
      const other = page.locator('#pregame [aria-label="Bacak"] button:not(.active):not([disabled])').first();
      await other.click();
      await page.waitForTimeout(200);
      const h1 = await creatureHash(page);
      const legs1 = await page.evaluate(() => window.__genesisPregame.design.anatomy.legs);
      await page.click('#pregame [data-role="rotate-right"]');
      await page.waitForTimeout(200);
      const h2 = await creatureHash(page);
      check(`pregame (${name}): live creature redraws on an anatomy change (legs ${legs}→${legs1}) and on rotation`, legs1 !== legs && h1 !== h0 && h2 !== h1);
      await page.click('#pregame [data-role="undo"]');
      const undone = await page.evaluate(() => window.__genesisPregame.design.anatomy.legs);
      await page.click('#pregame [data-tab="bio"]');
      await page.fill('#pregame [aria-label="Tür adı"]', 'Geri Dönen');
      await page.click('#pregame [data-role="back"]');
      const back = await page.evaluate(() => !document.getElementById('menu').classList.contains('hidden') && document.getElementById('pregame').classList.contains('hidden'));
      await page.click('#menu [data-role="new"]');
      const kept = await page.evaluate(() => window.__genesisPregame.design.name);
      // Typing a name and clicking a card right away must not lose the click (blur-change rebuild).
      await page.click('#pregame [data-tab="bio"]');
      await page.fill('#pregame [aria-label="Tür adı"]', 'Hızlı Tık');
      await page.click('#pregame [aria-label="Biyokimya"] [data-id="boron"]');
      const quick = await page.evaluate(() => [window.__genesisPregame.design.name, window.__genesisPregame.design.biochem].join('/'));
      check(`pregame (${name}): a card click right after typing the name is not lost`, quick === 'Hızlı Tık/boron', quick);
      check(`pregame (${name}): "Önceki" undoes the last edit; "‹ Menü" returns to the menu and back keeps the design`, undone === legs && back && kept === 'Geri Dönen', `${undone}/${legs} ${back} ${kept}`);
      check(`pregame (${name}): no page errors`, errors.length === 0, errors.join(' | '));
      await ctx.close();
      continue;
    }

    // --- F3.0-07: name dice never focuses the field (no keyboard); F3.0-05: life cycle and identity.
    await page.click('#pregame [data-tab="bio"]');
    const name0 = await page.evaluate(() => window.__genesisPregame.design.name);
    await page.locator('#pregame [data-role="species-dice"]').tap();
    await page.waitForTimeout(200);
    const dice = await page.evaluate(() => ({ name: window.__genesisPregame.design.name, field: document.querySelector('#pregame [aria-label="Tür adı"]').value, focused: document.activeElement?.tagName ?? '' }));
    check(`pregame (${name}): the name dice sets a new name without focusing the field (no keyboard)`, dice.name !== name0 && dice.name === dice.field && dice.focused !== 'INPUT', JSON.stringify({ name0, ...dice }));
    await page.click('#pregame [aria-label="Yaşam döngüsü"] [data-id="fast"]');
    await page.waitForTimeout(300);
    const ident = await page.evaluate(() => ({
      lifecycle: window.__genesisPregame.design.lifecycle,
      name: window.__genesisPregame.design.name,
      plus: [...document.querySelectorAll('#pregame [data-role="strengths"] li')].map((e) => e.textContent),
      minus: [...document.querySelectorAll('#pregame [data-role="weaknesses"] li')].map((e) => e.textContent),
    }));
    check(
      `pregame (${name}): life cycle selectable (name kept); summary shows 1–3 strengths and 1–3 weaknesses from real values`,
      ident.lifecycle === 'fast' && ident.name === dice.name && ident.plus.length >= 1 && ident.plus.length <= 3 && ident.minus.length >= 1 && ident.minus.length <= 3 && ident.plus.some((t) => /hızlı üreme %100/.test(t)),
      JSON.stringify(ident),
    );

    // --- Editing: an incompatible choice is fixed and explained; the spin is explained.
    await page.click('#pregame [data-tab="bio"]');
    await page.click('#pregame [aria-label="Biyokimya"] [data-id="silicon"]');
    await page.waitForTimeout(300);
    const notice = await page.locator('#pregame [data-role="notice"]').innerText().catch(() => '');
    const water = page.locator('#pregame [aria-label="Çözücü (yaşam sıvısı)"] [data-id="water"]');
    check(`pregame (${name}): silicon disables water and switches the solvent with an explanation`, (await water.isDisabled()) && /Çözücü/.test(notice), notice);
    const spinText = await page.locator('#pregame [data-role="spin"]').textContent();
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
    await enterPregame(page);
    await page.click('#pregame [data-tab="world"]');
    await page.click('#pregame [data-role="template-load"][data-name="Bozuk"]');
    await page.waitForTimeout(150);
    const bad = await page.locator('#pregame [data-role="notice"]').innerText();
    await page.click('#pregame [data-role="template-load"][data-name="Kristal"]');
    await page.waitForTimeout(300);
    const loaded = await page.evaluate(() => window.__genesisPregame.design);
    check(`pregame (${name}): template saved, survives reload and loads; corrupt template rejected with a reason`, loaded.biochem === 'silicon' && loaded.traits.join() === 'hardy,nimble,industrious' && /bozuk/i.test(bad), `${bad} / ${JSON.stringify({ b: loaded.biochem, t: loaded.traits })}`);

    // --- F3.0-01: population scope is selectable and reaches the world config.
    await page.click('#pregame [aria-label="Nüfus kapsamı"] [data-id="planet"]');
    await page.waitForTimeout(200);
    const scope = await page.evaluate(() => window.__genesisPregame.config().populationScope);
    await page.click('#pregame [aria-label="Nüfus kapsamı"] [data-id="state"]');
    await page.waitForTimeout(200);
    const scope2 = await page.evaluate(() => window.__genesisPregame.config().populationScope);
    check(`pregame (${name}): population scope (per state / planet total) is selectable and used by the start config`, scope === 'planet' && scope2 === 'state', `${scope}/${scope2}`);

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
    // F4.0-08: architecture and depletion choices reach the start config.
    await page.click('#pregame [data-id="lattice"]');
    await page.click('#pregame [data-id="long"]');
    await page.waitForTimeout(200);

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
      return { climate: home.climate, spin: home.spin, species: s.species.map((x) => x.design.name), seed: s.config.seed, biochem: s.species[0].design.biochem, pregame: document.querySelectorAll('#pregame').length, styles: s.species.map((x) => x.style), depletion: s.config.depletion };
    });
    check(`pregame (${name}): chosen architecture and depletion start the game; AI species use a different architecture`, game.styles[0] === 'lattice' && game.styles.slice(1).every((x) => x !== 'lattice') && game.depletion === 'long', JSON.stringify({ styles: game.styles, depletion: game.depletion }));
    check(
      `pregame (${name}): "Başlat" starts exactly the previewed world (seed, climate, spin, species)`,
      game.pregame === 0 && game.seed === preview.seed && JSON.stringify(game.climate) === JSON.stringify(preview.climate) && game.spin === preview.spin && game.species.join() === preview.species.join() && game.biochem === 'silicon',
      `${preview.hab} · ${JSON.stringify(game.climate)}`,
    );
    await page.screenshot({ path: `${outDir}/pregame-${name}-started.png` });
    // --- F3.0-08: population/life panel and sector ecology in the started species game.
    await runLife(page, name, outDir, check);
    // --- F4.0-09: local economy panel.
    await runEconomy(page, name, outDir, check);
    check(`pregame (${name}): no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
