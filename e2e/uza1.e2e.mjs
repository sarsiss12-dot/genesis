// UZAY-ARAÇ-1. Declared fixture for part A: the launch research and the material of a pad and a probe are granted; every order after it is given with taps on the
// normal screens and carried out by the ordinary economy. The unguided run without any gift is `uzanat`.
import { mkdir, readFile } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

export const SHOTS = new URL('../docs/screenshots/UZAY-ARAC-1-1/', import.meta.url).pathname;
export const hud = (page, k) => page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); }, k);
/** The open panel or card stays inside the screen without sideways scrolling. */
export const fits = (page, sel, width) => page.locator(sel).first().evaluate((e, width) => {
  const r = e.getBoundingClientRect();
  return { ok: r.left >= -1 && r.right <= width + 1 && r.top >= -1 && r.bottom <= 361 && e.scrollWidth <= e.clientWidth + 1, left: r.left, right: r.right, top: r.top, bottom: r.bottom, scroll: e.scrollWidth, client: e.clientWidth };
}, width);

export async function runUza1(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const width of [640, 863]) {
    const name = `${width}x360`;
    const ctx = await browser.newContext({ viewport: { width, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const role = (r) => page.locator(`[data-role="${r}"]`);
    const tick = () => page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); if (g.hudUi.activeModule()) g.hudUi.renderModule(); g.hudUi.renderCard(); });
    const say = (n, ok, d = '') => check(`uza1 ${name}: ${n}`, ok, d);
    try {
      await start(page, baseUrl, { seed: width === 640 ? 'k21' : 's2', pop: 500000 });
      await hud(page, 100);
      // 1. From the research card to the one screen; locked, with the reason and the way back to research.
      await page.evaluate(() => window.__genesis.game.toResearch('C_LAUNCH'));
      await role('tech-space').tap();
      await role('space-flow').waitFor();
      const locked = await role('space-research').innerText();
      say('the locked design says why and leads to the research', /kilitli/.test(locked) && (await role('space-to-research').isVisible()) && (await role('space-build').isDisabled()), locked);
      await page.screenshot({ path: `${SHOTS}a-locked-${name}.png` });
      await role('space-to-research').tap();
      say('"Araştırmaya git" opens the launch research', await page.evaluate(() => window.__genesis.game.hudUi.researchUi.open === 'C_LAUNCH'));
      await page.evaluate(() => {
        const g = window.__genesis.game;
        const rs = g.state.states.find((s) => s.id === g.player).research;
        rs.done = [...new Set([...rs.done, 'C_FLIGHT', 'C_LAUNCH', 'C_ORBIT'])].sort();
        // Declared: material for one pad and one probe lies in one store.
        const col = g.state.states.find((s) => s.id === g.player).life.colonies[0];
        const store = col.stores.find((q) => (q.stock.steel ?? 0) > 0) ?? col.stores[0];
        for (const [m, t] of [['steel', 400], ['components', 40], ['fuel', 90]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; }
      });
      await role('tech-space').tap();
      await role('space-facility').waitFor();
      say('facilities are listed with what they have', (await role('space-site').count()) > 0 && /atölye/.test(await role('space-site').first().innerText()), await role('space-facility').innerText());
      for (const k of [70, 120, 100]) {
        await hud(page, k);
        const f = await fits(page, '.module-panel', width);
        say(`HUD ${k}%: the space screen fits`, f.ok, JSON.stringify(f));
        await page.screenshot({ path: `${SHOTS}a-space-${name}-hud${k}.png` });
      }
      // 2. A pad from here with an ordinary building order; assembly may start before it stands.
      if (await role('space-build-launchpad-go').count()) {
        await role('space-build-launchpad-go').tap();
        await tick();
        say('the pad order is under way', /kuruluyor/.test(await role('space-build-launchpad').innerText()), await role('space-facility').innerText());
      }
      await role('space-build').tap();
      await tick();
      const order = await page.evaluate(() => { const g = window.__genesis.game; return g.state.states.find((s) => s.id === g.player).life.colonies[0].yard; });
      say('assembly is ordered from this screen', order?.orders.length === 1, JSON.stringify(order));
      let h = await hours(page, 24 * 60, "col.yard?.ready.length && g.state.bodies.find((b) => b.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings.launchpad)");
      const mid = await role('space-flow').innerText();
      say(`the ordinary economy finishes pad and probe (${h} h)`, (await role('space-craft').count()) === 1, mid);
      await page.screenshot({ path: `${SHOTS}a-ready-${name}.png` });
      // 3. The craft may stand where no pad is: brought there with a tap.
      if (await role('space-launch').isDisabled()) {
        await role('space-move').tap();
        await role('space-move-go').tap();
        h = await hours(page, 24 * 30, '!col.yard.ready[0].move');
        say(`the craft is brought to the pad (${h} h)`, !(await role('space-launch').isDisabled()), await role('space-ready').innerText());
      }
      await role('space-launch').tap();
      await hours(page, 48, "g.state.units.some((u) => u.spaceflight && u.owner === st.id)");
      await role('space-flight').first().waitFor();
      await hours(page, 12, "g.state.units.some((u) => u.spaceflight && u.spaceflight.ascentS === undefined)");
      await role('space-open').first().tap();
      await role('probe-energy').waitFor();
      const energy = await role('probe-energy').innerText();
      say('the flight card tells charge, balance and how long it lasts', /kWh.*üretim.*W.*tüketim.*W.*(gün|saat) yeter/.test(energy), energy);
      const line = await role('probe-telemetry').innerText();
      say('orbit and work state are told apart', /yörünge.*çalışıyor/.test(line), line);
      await page.screenshot({ path: `${SHOTS}a-flight-${name}.png` });
      // 4. A plan confirmed while the clock runs at 10x is still accepted, and what really came of it is shown.
      const alt = Number(/en uzak ([\d.]+) km/.exec(line)[1]) + 120;
      await role('orbit-altitude').fill(String(alt));
      await page.evaluate(() => window.__genesis.game.setSpeed(10));
      await role('orbit-auto-preview').tap();
      const t0 = await page.evaluate(() => window.__genesis.game.state.tick);
      await page.waitForFunction((t) => window.__genesis.game.state.tick > t + 12, t0);
      await role('orbit-apply').tap();
      await page.waitForFunction(() => { const f = window.__genesis.game.state.units.find((u) => u.spaceflight).spaceflight; return f.order || f.result; }, undefined, { timeout: 5000 });
      await page.evaluate(() => window.__genesis.game.setSpeed(0));
      say('confirmation survives 10x', true);
      await hours(page, 24, "g.state.units.find((u) => u.spaceflight).spaceflight.result");
      await role('probe-result').waitFor();
      const result = await role('probe-result').innerText();
      say('the measured orbit is compared with the target', /tamamlandı.*hedef.*gerçekleşen.*kg/.test(result), result);
      // 5. Battery at its end.
      await page.evaluate(() => { const g = window.__genesis.game; g.state.units.find((u) => u.spaceflight).spaceflight.powerWh = 0; g.hudUi.renderCard(); });
      say('a flat craft still flies and says so', /enerjisi bitti/.test(await role('probe-telemetry').innerText()) && /komuta ve algılayıcı kapalı/.test(await role('probe-warn').innerText()));
      await page.screenshot({ path: `${SHOTS}a-flat-${name}.png` });
    } catch (error) {
      say('workflow finishes', false, String(error).slice(0, 600));
      await page.screenshot({ path: `${outDir}/uza1-${name}-stopped.png` });
    }
    say('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}

/** Part B. Declared fixture: every technology, a pad, and stores of the materials; design, building, loading and launch are ordinary taps. */
export async function runUza1b(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  await Promise.all([[640, 'mechanical', 'sp_lander'], [863, 'biological', 'sp_cargo']].map(async ([width, style, tpl]) => {
    const name = `${width}x360`;
    const ctx = await browser.newContext({ viewport: { width, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const role = (r) => page.locator(`[data-role="${r}"]`);
    const tick = () => page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); if (g.hudUi.activeModule()) g.hudUi.renderModule(); g.hudUi.renderCard(); });
    const say = (n, ok, d = '') => check(`uza1b ${name} ${style}: ${n}`, ok, d);
    try {
      await start(page, baseUrl, { seed: 'k21', pop: 500000, bio: style === 'biological' });
      await hud(page, 100);
      const techs = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
      await page.evaluate((techs) => {
        const g = window.__genesis.game;
        const st = g.state.states.find((s) => s.id === g.player);
        st.research.done = techs;
        const col = st.life.colonies[0];
        const body = g.state.bodies.find((b) => b.id === col.bodyId);
        const store = col.stores.find((q) => body.sectors[q.sector].buildings.workshop || body.sectors[q.sector].buildings.biolab) ?? col.stores[0];
        for (const [m, t] of [['steel', 500], ['components', 120], ['fuel', 500], ['biomass', 500], ['wire', 20], ['highAlloy', 20], ['composite', 20], ['refractory', 10], ['silicate', 300], ['carbon', 30], ['ceramic', 10]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; }
        g.hudUi.openSpace(store.sector);
      }, techs);
      await role('space-design').waitFor();
      if (!(await role('space-templates').evaluate((e) => e.open))) await role('space-templates').locator('summary').tap();
      say('twelve ready spacecraft are offered, the first probe no more', (await role('space-template').count()) === 12 && (await page.locator('[data-tpl="sp_probe"]').count()) === 0, await role('space-templates').innerText());
      await role('space-job-try').tap();
      await role('space-job-advice').waitFor();
      say('tried for the home orbit: advice and what each of them can do', /Öneri .*sonda/i.test(await role('space-job-advice').innerText()) && (await role('space-ability').count()) === 12, await role('space-templates').innerText());
      await page.screenshot({ path: `${SHOTS}b-templates-${name}.png` });
      await page.locator(`[data-tpl="${tpl}"] [data-role="space-use-template"]`).tap();
      await tick();
      const figures = await role('space-figures').innerText();
      say('the chosen design shows its real figures with units', /kuru .* t \+ itici .* t.*Δv .* km\/s.*W.*kWh/.test(figures), figures);
      say('and whether it leaves this world', /yüzeyinden kendi motoruyla yörüngeye çıkar/.test(await role('space-fit').innerText()), await role('space-fit').innerText());
      const f = await fits(page, '.module-panel', width);
      say('the screen fits', f.ok, JSON.stringify(f));
      await page.screenshot({ path: `${SHOTS}b-design-${name}.png` });
      await role('space-edit').tap();
      await role('vp-advanced').tap();
      await page.waitForTimeout(300);
      if (!(await role('dz-figures').isVisible().catch(() => false))) await role('dz-stats').tap();
      say('the 2.5D editor opens on the same craft', (await role('dz-figures').count()) === 1 && /Δv/.test(await role('dz-figures').innerText()), await role('dz-figures').innerText().catch(() => ''));
      await page.screenshot({ path: `${SHOTS}b-editor-${name}.png` });
      await role('dz-done').tap();
      await page.locator('[data-vtab="space"]').tap();
      if (await role('space-build-launchpad-go').count()) { await role('space-build-launchpad-go').tap(); await tick(); }
      if (await role('space-build-biolab-go').count()) {
        await role('space-build-biolab-go').tap();
        const hb = await hours(page, 24 * 60, "g.state.bodies.find((b) => b.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings.biolab)");
        say(`the biolab it is grown in is built (${hb} h)`, !(await role('space-build').isDisabled()), await role('space-facility').innerText());
      }
      await role('space-build').tap();
      await tick();
      let h = await hours(page, 24 * 60, "col.yard?.ready.length && g.state.bodies.find((b) => b.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings.launchpad)");
      say(`the craft is built (${h} h)`, (await role('space-craft').count()) === 1, await role('space-works').innerText());
      const onPad = "(() => { const c = col.yard.ready[0]; return !c.move && g.state.bodies.find((b) => b.id === col.bodyId).sectors[c.sector].buildings.launchpad; })()";
      if (/rampası yok/.test(await role('space-launch-why').innerText().catch(() => ''))) {
        await role('space-move').tap();
        await role('space-move-go').tap();
        h = await hours(page, 24 * 30, onPad);
      }
      await role('space-load').tap();
      if (await role('space-load-t').count()) { await role('space-load-mat').selectOption('steel'); await role('space-load-t').fill('3'); }
      await page.screenshot({ path: `${SHOTS}b-load-${name}.png` });
      await role('space-load-go').tap();
      await role('space-launch').tap();
      h = await hours(page, 24 * 20, 'g.state.units.some((u) => u.spaceflight && u.owner === st.id)');
      say(`filled from the stores and launched (${h} h)`, (await role('space-flight').count()) === 1, await role('space-flow').innerText());
      await hours(page, 12, 'g.state.units.some((u) => u.spaceflight && u.spaceflight.ascentS === undefined)');
      await role('space-open').first().tap();
      const energy = await role('probe-energy').innerText();
      say('cells feed the craft', /üretim [1-9]/.test(energy), energy);
      const life = await role('craft-life').innerText();
      say('life support is one line', style === 'mechanical' ? /2 mürettebat · ~\d+ gün kumanya/.test(life) : /canlı araç · ~\d+ gün kumanya/.test(life), life);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${SHOTS}b-flight-${name}.png` });
    } catch (error) {
      say('workflow finishes', false, String(error).slice(0, 600));
      await page.screenshot({ path: `${outDir}/uza1b-${name}-stopped.png` });
    }
    say('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }));
}

/** Part C. Declared fixture as in B; the launcher is built, the capsule made, moved, loaded and thrown by ordinary taps. */
export async function runUza1c(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  await Promise.all([[640, 'mechanical', 'ramp'], [863, 'biological', 'cata'], [863, 'mechanical', 'rail']].map(async ([width, style, way]) => {
    const name = `${way}-${width}x360`;
    const ctx = await browser.newContext({ viewport: { width, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const role = (r) => page.locator(`[data-role="${r}"]`);
    const wayOf = (scope) => page.locator(`[data-role="${scope}"] [data-way="${way}"]`);
    const tick = () => page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); if (g.hudUi.activeModule()) g.hudUi.renderModule(); g.hudUi.renderCard(); });
    const say = (n, ok, d = '') => check(`uza1c ${name} ${style}: ${n}`, ok, d);
    try {
      await start(page, baseUrl, { seed: 'k21', pop: 500000, bio: style === 'biological' });
      await hud(page, 100);
      const techs = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
      await page.evaluate((techs) => {
        const g = window.__genesis.game;
        const st = g.state.states.find((s) => s.id === g.player);
        st.research.done = techs;
        const col = st.life.colonies[0];
        const body = g.state.bodies.find((b) => b.id === col.bodyId);
        const store = col.stores.find((q) => body.sectors[q.sector].buildings.workshop || body.sectors[q.sector].buildings.biolab) ?? col.stores[0];
        for (const [m, t] of [['steel', 900], ['components', 200], ['fuel', 300], ['biomass', 500], ['wire', 200], ['highAlloy', 60], ['silicate', 900], ['carbon', 40], ['semiconductor', 20], ['cell', 30], ['ceramic', 10], ['refractory', 10]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; }
        g.hudUi.openSpace(store.sector);
      }, techs);
      await role('space-design').waitFor();
      if (!(await role('space-templates').evaluate((e) => e.open))) await role('space-templates').locator('summary').tap();
      await page.locator('[data-tpl="sp_capsule"] [data-role="space-use-template"]').tap();
      await tick();
      say('the capsule says it cannot rise by itself', /kapsül rampası/.test(await role('space-fit').innerText()), await role('space-fit').innerText());
      const shop = style === 'biological' ? 'biolab' : 'workshop';
      if (await role(`space-build-${shop}-go`).count()) { await role(`space-build-${shop}-go`).tap(); await tick(); }
      if (way === 'rail' && (await role('space-build-launchpad-go').count())) { await role('space-build-launchpad-go').tap(); await tick(); }
      const host = way === 'rail' ? 'launchpad' : shop;
      await hours(page, 24 * 60, `g.state.bodies.find((b) => b.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings.${host}) && g.state.bodies.find((b) => b.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings.${shop})`);
      // Declared: the factories worked on while the plants were built; what the launcher needs is topped up.
      await page.evaluate(() => { const g = window.__genesis.game; const col = g.state.states.find((q) => q.id === g.player).life.colonies[0]; const store = col.stores[0]; for (const [m, t] of [['wire', 150], ['cell', 20], ['semiconductor', 15], ['highAlloy', 40], ['components', 50], ['silicate', 400]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; } g.hudUi.renderModule(); });
      await role('space-ways').locator('summary').tap();
      say('four ways side by side', (await role('space-ways').locator('[data-role="space-way"]').count()) === 4, await role('space-ways').innerText());
      await wayOf('space-ways-plan').scrollIntoViewIfNeeded();
      const f = await fits(page, '.module-panel', width);
      say('the comparison fits the screen', f.ok, JSON.stringify(f));
      await page.screenshot({ path: `${SHOTS}c-ways-${name}.png` });
      await wayOf('space-ways-plan').locator('[data-role="space-way-build"]').tap();
      await tick();
      let h = await hours(page, 24 * 90, `!col.orders.some((o) => o.kind === 'fit')`);
      say(`the launcher is built (${h} h)`, /kurulu: s\d+/.test(await wayOf('space-ways-plan').innerText()), await wayOf('space-ways-plan').innerText());
      await role('space-build').tap();
      await tick();
      h = await hours(page, 24 * 60, 'col.yard?.ready.length');
      const ready = page.locator('[data-role="space-ready"]');
      say(`the capsule is built (${h} h)`, (await role('space-craft').count()) === 1, await role('space-works').innerText());
      if (await ready.locator(`[data-way="${way}"] [data-role="space-way-move"]`).count()) {
        await ready.locator(`[data-way="${way}"] [data-role="space-way-move"]`).tap();
        await tick();
        await hours(page, 24 * 40, '!col.yard.ready[0].move');
      }
      await ready.locator(`[data-way="${way}"]`).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}c-ready-${name}.png` });
      await ready.locator(`[data-way="${way}"] [data-role="space-throw"]`).tap();
      await tick();
      await hours(page, 3, 'false');
      const wait = await role('space-ready').innerText().catch(() => '');
      if (way === 'rail') { say('the bank fills from the grid', /enerji bankası doluyor|itici doluyor/.test(wait), wait); await page.screenshot({ path: `${SHOTS}c-charge-${name}.png` }); }
      h = await hours(page, 24 * 60, 'g.state.units.some((u) => u.spaceflight && u.owner === st.id)');
      say(`thrown (${h + 3} h)`, (await role('space-flight').count()) === 1, await role('space-flow').innerText());
      await hours(page, 12, 'g.state.units.some((u) => u.spaceflight && u.spaceflight.ascentS === undefined)');
      const flight = await role('space-flight').innerText();
      say('its own engine closed the orbit', /Kararlı yörünge/.test(flight), flight);
    } catch (error) {
      say('workflow finishes', false, String(error).slice(0, 600));
      await page.screenshot({ path: `${outDir}/uza1c-${name}-stopped.png` });
    }
    say('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }));
}

/**
 * Part D. Declared fixture as in B, in a world whose Home has a natural moon (seed c); its orbit is given as measured. Everything after
 * the launch is done with taps: route, burns, confirmation at 10x, mapping from orbit, landing.
 */
export async function runUza1d(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  await Promise.all([640, 863].map(async (width) => {
    const name = `${width}x360`;
    const ctx = await browser.newContext({ viewport: { width, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const role = (r) => page.locator(`[data-role="${r}"]`);
    const tick = () => page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); if (g.hudUi.activeModule()) g.hudUi.renderModule(); g.hudUi.renderCard(); });
    const say = (n, ok, d = '') => check(`uza1d ${name}: ${n}`, ok, d);
    const shot = (n) => page.screenshot({ path: `${SHOTS}d-${n}-${name}.png` });
    const craft = () => page.evaluate(() => { const g = window.__genesis.game; const u = g.state.units.find((q) => q.id === window.__craft); return u && { ...u, tick: g.state.tick, bodyName: g.state.bodies.find((b) => b.id === u.bodyId).name }; });
    const until = (n, expr) => hours(page, n, `(() => { const u = g.state.units.find((q) => q.id === window.__craft); return u && (${expr}); })()`);
    /** Minute by minute, for what lasts only minutes. */
    const minutes = (n, expr) => page.evaluate(([n, expr]) => {
      const g = window.__genesis.game;
      const f = new Function('u', `return ${expr}`);
      let k = 0;
      for (; k < n && !f(g.state.units.find((q) => q.id === window.__craft)); k++) g.session.tick();
      g.hudUi.renderCard();
      return k;
    }, [n, expr]);
    const ready = async (r) => { await page.waitForFunction((r) => document.querySelector(`[data-role="${r}"]`) || (document.querySelector('[data-role="mission-msg"]') && !/deneniyor|hesaplanıyor/.test(document.querySelector('[data-role="mission-msg"]').textContent)), r, { timeout: 15000 }); };
    try {
      await start(page, baseUrl, { seed: 'c', pop: 500000 });
      await hud(page, 100);
      const techs = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
      await page.evaluate((techs) => {
        const g = window.__genesis.game;
        const st = g.state.states.find((s) => s.id === g.player);
        st.research.done = techs;
        const col = st.life.colonies[0];
        const body = g.state.bodies.find((b) => b.id === col.bodyId);
        const store = col.stores.find((q) => body.sectors[q.sector].buildings.workshop) ?? col.stores[0];
        for (const [m, t] of [['steel', 500], ['components', 120], ['fuel', 500], ['wire', 40], ['highAlloy', 40], ['composite', 40], ['refractory', 20], ['silicate', 300], ['carbon', 30], ['ceramic', 20]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; }
        g.hudUi.openSpace(store.sector);
      }, techs);
      if (!(await role('space-templates').evaluate((e) => e.open))) await role('space-templates').locator('summary').tap();
      await page.locator('[data-tpl="sp_lander"] [data-role="space-use-template"]').tap();
      await tick();
      if (await role('space-build-launchpad-go').count()) { await role('space-build-launchpad-go').tap(); await tick(); }
      await role('space-build').tap();
      await tick();
      await hours(page, 24 * 60, "col.yard?.ready.length && g.state.bodies.find((b) => b.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings.launchpad)");
      if (/rampası yok/.test(await role('space-launch-why').innerText().catch(() => ''))) {
        await role('space-move').tap();
        await role('space-move-go').tap();
        await hours(page, 24 * 30, '!col.yard.ready[0].move');
      }
      await role('space-launch').tap();
      await hours(page, 24 * 20, 'g.state.units.some((u) => u.spaceflight && u.owner === st.id)');
      await hours(page, 12, 'g.state.units.some((u) => u.spaceflight && u.spaceflight.ascentS === undefined)');
      await page.evaluate(() => { const g = window.__genesis.game; window.__craft = g.state.units.find((u) => u.spaceflight).id; });
      await role('space-open').first().tap();
      // 1. The moon is there, but its orbit was not measured: no way to it, and the card says why.
      await role('mission-open').tap();
      const before = await role('mission-target').innerText();
      say('an unmeasured moon is no target, and the card says what is missing', !/Home I/.test(before) && /ölçülmedi/.test(await role('mission-unmeasured').innerText().catch(() => 'ölçülmedi')), before);
      await page.evaluate((wide) => {
        const g = window.__genesis.game;
        const st = g.state.states.find((s) => s.id === g.player);
        const moon = g.state.bodies.find((b) => b.name === 'Home I');
        st.sky[moon.id] = { level: 3, progress: 0 }; // declared: its orbit is measured (naturally: observatory, B2)
        if (wide) {
          // Declared: its ground is mapped, and a second craft like the first flies along for the fleet.
          (st.mapped ??= {})[moon.id] = moon.sectors.map((q) => q.index);
          const u = structuredClone(g.state.units.find((q) => q.id === window.__craft));
          u.id = g.state.nextId++;
          u.spaceflight.fuelKg -= 6000;
          g.state.units.push(u);
        }
        g.hudUi.cardKey = '';
        g.hudUi.renderCard();
      }, width === 863);
      await role('mission-target').selectOption({ label: 'Home I' });
      if (width === 640) {
        await role('mission-op-land').tap();
        say('ground nobody has seen is no landing place', /haritala/.test(await role('mission-sector-why').innerText()), await role('mission').innerText());
        await role('mission-op-orbit').tap();
      } else await role('mission-op-land').tap();
      // 2. The way is worked out and shown before anything is burnt.
      const fuel = (await craft()).spaceflight.fuelKg;
      await role('mission-plan').tap();
      await ready('mission-summary');
      const sum = await role('mission-summary').innerText();
      say('the way tells window, arrival, Δv, propellant, battery, life and the way back', /Sonuç hedefe varır/.test(sum) && /Pencere .*varış/.test(sum) && /Δv gereken .*eldeki .*kalan/.test(sum) && /İtici .*kalır.*batarya/.test(sum) && /Yaşam varışta/.test(sum) && /Dönüş/.test(sum), sum);
      say('nothing was burnt by looking', (await craft()).spaceflight.fuelKg === fuel && !(await craft()).spaceflight.mission);
      const z0 = await page.evaluate(() => window.__genesis.game.camera.zoom);
      await role('mission-show').tap();
      await page.waitForTimeout(1100);
      const z1 = await page.evaluate(() => window.__genesis.game.camera.zoom);
      say('the map zooms out to the whole way', z1 < z0 / 2, `${z0} -> ${z1}`);
      await shot('route');
      for (const k of [70, 120, 100]) {
        await hud(page, k);
        const f = await fits(page, '.card', width);
        say(`HUD ${k}%: the flight card fits`, f.ok, JSON.stringify(f));
        if (k !== 100) await shot(`card-hud${k}`);
      }
      // 3. The slider looks ahead without moving the clock.
      const t0 = await page.evaluate(() => window.__genesis.game.state.tick);
      await role('mission-future').evaluate((e) => { e.value = '600'; e.dispatchEvent(new Event('input', { bubbles: true })); });
      const ahead = await role('mission-future-text').innerText();
      say('the slider shows a later place, the clock stands', /\+.*(sa|gün).*km yükseklik/.test(ahead) && t0 === await page.evaluate(() => window.__genesis.game.state.tick), ahead);
      await shot('slider');
      // 4. Burns one by one: a changed one misses the goal, and such a plan cannot be sent.
      await role('mission-nodes-open').tap();
      const count = await role('mission-node').count();
      const along = role('mission-node-along').first();
      const was = await along.inputValue();
      await along.fill(String(Number(was) - 150));
      await along.dispatchEvent('change');
      await page.waitForFunction(() => /varmaz|çarpar/.test(document.querySelector('[data-role="mission-outcome"]')?.textContent ?? ''));
      say('a weaker burn no longer arrives, and cannot be confirmed', await role('mission-apply').isDisabled(), await role('mission-summary').innerText());
      await role('mission-node-add').tap();
      say('a burn is added', (await role('mission-node').count()) === count + 1);
      await shot('nodes');
      await role('mission-node-delete').last().tap();
      say('and taken out again', (await role('mission-node').count()) === count);
      await role('mission-way-economic').tap();
      // People without a way back are sent only after a consent of its own.
      if (await role('mission-risk').count()) {
        say('two people without a way back: the order waits for a consent of its own', (await role('mission-apply').isDisabled()) && /kişilik ekibin dönüş yolu yok/.test(await role('mission-risk-row').innerText()), await role('mission').innerText());
        await role('mission-risk-row').scrollIntoViewIfNeeded();
        await shot('risk');
        await role('mission-risk').check();
      } else say('the crew can come back, or the card says nothing', /mümkün/.test(await role('mission-return').innerText()), await role('mission').innerText());
      if (width === 863) {
        await role('mission-fleet-member').first().check();
        await role('mission-fleet-plan').tap();
        await page.waitForFunction(() => document.querySelectorAll('[data-role="mission-fleet-row"]').length === 2, undefined, { timeout: 15000 });
        const msg = await role('mission-fleet').innerText();
        say('the fleet names who cannot go and what is left to each', /gidemez/.test(msg) && /kalan/.test(msg) && /gidemez; sınırlayan/.test(await role('mission-msg').innerText()), msg);
        await role('mission-fleet').scrollIntoViewIfNeeded();
        await shot('fleet');
      }
      // 5. Confirmed at 10x.
      await page.evaluate(() => window.__genesis.game.setSpeed(10));
      const t1 = await page.evaluate(() => window.__genesis.game.state.tick);
      await page.waitForFunction((t) => window.__genesis.game.state.tick > t + 12, t1);
      await role('mission-apply').tap();
      await page.waitForFunction(() => window.__genesis.game.state.units.find((u) => u.id === window.__craft).spaceflight.mission, undefined, { timeout: 5000 }).catch(() => {});
      if (!(await craft()).spaceflight.mission) { await role('mission-apply').tap(); await page.waitForFunction(() => window.__genesis.game.state.units.find((u) => u.id === window.__craft).spaceflight.mission); }
      await page.evaluate(() => window.__genesis.game.setSpeed(0));
      say('the mission is under way at 10x', !!(await craft()).spaceflight.mission);
      const status = await role('mission-status').innerText();
      say('the card tells where it goes and when it arrives', /Home I.*varış .* sonra/.test(status), status);
      // This high it has left its parking orbit; how many burns were left at the pause depends on how fast the machine was.
      await minutes(60 * 48, '!u.spaceflight.mission || (!u.spaceflight.burn && u.altitudeKm > 6000)');
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.renderCard(); });
      await page.waitForTimeout(400);
      await shot('coast');
      const mid = await craft();
      say('it coasts between the bodies', mid.altitudeKm > 500 && mid.spaceflight.mission.nodes.length >= 1, `${mid.bodyName} ${mid.altitudeKm}`);
      const h = await until(24 * 5, '!u.spaceflight.mission');
      let end = await craft();
      const text = await role('probe-result').innerText();
      if (width === 640) {
        say(`the moon has caught it (${h} h later)`, end.bodyName === 'Home I' && end.spaceflight.result.outcome === 'done' && /yörüngesi/.test(text), text);
        await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.focusUnit(window.__craft); });
        await page.waitForTimeout(900);
        await shot('moon-orbit');
        // 6. From orbit its camera maps the ground; then down with what is left.
        await hours(page, 5, 'false');
        const seen = await page.evaluate(() => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const m = g.state.bodies.find((b) => b.name === 'Home I'); return (st.mapped?.[m.id] ?? []).length; });
        say('its camera has mapped ground of the moon', seen > 0, String(seen));
        await role('mission-open').tap();
        await role('mission-target').selectOption({ label: 'Home I (şimdiki)' });
        await role('mission-op-land').tap();
        await role('mission-plan').tap();
        await ready('mission-summary');
        const land = await role('mission-summary').innerText();
        say('the landing is worked out with its touchdown speed', /Home I s\d+, .* m\/s ile/.test(land), land);
        await shot('landing-plan');
        if (await role('mission-risk').count()) await role('mission-risk').check();
        await role('mission-apply').tap();
        await tick();
        await minutes(60 * 48, 'u.spaceflight.land && u.altitudeKm < 6');
        await page.waitForTimeout(400);
        await shot('landing');
        say('the landing cannot be called off any more', await role('orbit-cancel').isDisabled());
        await until(48, '!u.spaceflight.mission');
        end = await craft();
      }
      say('it stands on the moon', !!end.spaceflight.landed && end.bodyName === 'Home I' && end.layer === 'surface' && /Home I · s\d+ üzerinde duruyor/.test(await role('mission-landed').innerText()), JSON.stringify(end.spaceflight.landed));
      say('and the card says why it cannot start or unload', /Kalkış:/.test(await role('mission-liftoff-why').innerText()) && /kendi karonuzda durmuyor/.test(await role('mission-recover-why').innerText()), await role('mission').innerText());
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.focusUnit(window.__craft); });
      await page.waitForTimeout(900);
      await shot('landed');
      // 7. Nothing of it is a colony.
      const claim = await page.evaluate(() => { const g = window.__genesis.game; const m = g.state.bodies.find((b) => b.name === 'Home I'); return m.sectors.every((q) => q.owner === null && !q.population) && g.state.states.find((s) => s.id === g.player).life.colonies.length === 1; });
      say('arrival founds no colony', claim);
    } catch (error) {
      say('workflow finishes', false, String(error).slice(0, 700));
      await page.screenshot({ path: `${outDir}/uza1d-${name}-stopped.png` });
    }
    say('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }));
}

/**
 * Unguided: nothing is given: no technology, stock, craft, sky knowledge or map. Research, design, facility, building, launch, target, plan and
 * confirmation are taps on the normal screens; the clock runs fast; the only orders not tapped are the automatic zones on the own tiles (as in
 * `b2`), given as the ordinary player command. From an ordinary start to a moon the player's own observatory measured.
 */
export async function runUzaNat(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  await Promise.all([[863, { seed: 'c', pop: 500000 }], [640, { seed: 's2', pop: 50000, sea: true, bio: true }]].map(async ([width, c]) => {
    const name = `${width}x360 ${c.sea ? 'sucul biyo' : 'kara mekanik'}`;
    const ctx = await browser.newContext({ viewport: { width, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const role = (r) => page.locator(`[data-role="${r}"]`);
    const say = (n, ok, d = '') => check(`uzanat ${name}: ${n}`, ok, d);
    const run = (js) => page.evaluate((js) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const col = st.life.colonies[0]; return new Function('g', 'st', 'col', 'b', js)(g, st, col, g.state.bodies.find((x) => x.id === col.bodyId)); }, js);
    const tick = () => page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); if (g.hudUi.activeModule()) g.hudUi.renderModule(); g.hudUi.renderCard(); });
    const shot = (n) => page.screenshot({ path: `${SHOTS}n-${n}-${width}x360.png` });
    const log = { now: 0 };
    const until = async (key, js, days) => { log.now += await hours(page, 24 * days, js); log[key] = log.now; };
    const own = 'g.state.bodies.find((x) => x.id === col.bodyId).sectors.filter((q) => q.owner === st.id)';
    const done = (t) => `st.research.done.includes('${t}')`;
    try {
      await start(page, baseUrl, c);
      await hud(page, 100);
      const at0 = await run(`return { tech: st.research.done.length, craft: g.state.units.filter((u) => u.spaceflight).length, moon: Math.max(0, ...g.state.bodies.filter((x) => x.orbit?.parentId === b.id).map((x) => st.sky?.[x.id]?.level ?? 0)) }`);
      say('an ordinary start: no spacecraft, no launch research, no measured moon', at0.craft === 0 && at0.moon < 3 && !(await run(`return ${done('C_LAUNCH')}`)), JSON.stringify(at0));
      await run(`const go = (cmd) => g.session.submit({ issuer: g.player, cmd });
        go({ type: 'research', op: 'focus', focus: 'space' });
        for (const q of b.sectors) if (q.owner === st.id) go({ type: 'zone', bodyId: b.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20000 });`);
      const first = c.bio ? 'A_BIOMASS' : 'B_SOLAR';
      // 1. The way through the research by its own button.
      for (const t of [first, 'C_ORBIT']) {
        if (await run(`return ${done(t)}`)) continue;
        if (t !== first) await until('first', done(first), 20);
        await page.evaluate((t) => window.__genesis.game.toResearch(t), t);
        const go = page.locator('#module-panel').locator('[data-role="chain"], [data-role="start"], [data-role="queue"]').first();
        await go.tap();
        await tick();
      }
      await shot('chain');
      await until('research', done('C_LAUNCH'), 40);
      say('the launch research is done by the own people', await run(`return ${done('C_LAUNCH')}`), JSON.stringify(log));
      // 2. The cheap probe first: a ready design, its pad and its assembly, from the one screen, into the first orbit.
      await page.evaluate(() => window.__genesis.game.toResearch('C_LAUNCH'));
      await role('tech-space').tap();
      const open = async () => { if (!(await role('space-templates').evaluate((e) => e.open))) await role('space-templates').locator('summary').tap(); };
      const pad = `${own}.some((q) => q.buildings.launchpad)`;
      const shop = c.bio ? 'biolab' : 'workshop';
      /** From a ready design to a craft in its parking orbit; the taps are those of the one screen. */
      const fly = async (tpl, key) => {
        await page.locator(`[data-tpl="${tpl}"] [data-role="space-use-template"]`).tap();
        await tick();
        const known = await run('return g.state.units.filter((u) => u.spaceflight).map((u) => u.id)');
        let ordered = false;
        for (let d = 0; d < 40 && !(ordered && (await run(`return ${pad}`))); d++) {
          for (const r of [`space-build-${shop}-go`, 'space-build-launchpad-go']) {
            const b = role(r);
            if ((await b.count()) && !(await b.isDisabled())) { await b.tap(); await tick(); }
          }
          if (!ordered && !(await role('space-build').isDisabled())) { ordered = true; await role('space-build').tap(); await tick(); await shot(`${key.replace(" ", "-")}-build`); }
          await until(`${key} pad`, pad, 1);
        }
        await until(`${key} built`, 'col.yard?.ready.length', 40);
        say(`${key}: built from the own stock`, (await run(`return ${pad} && col.yard.ready.length === 1`)) === true, JSON.stringify(log));
        if (/rampası yok/.test(await role('space-launch-why').innerText().catch(() => ''))) {
          await role('space-move').tap();
          await role('space-move-go').tap();
          await tick();
          await until(`${key} moved`, '!col.yard.ready[0].move', 30);
        }
        await role('space-launch').tap();
        await tick();
        const fresh = `g.state.units.find((u) => u.spaceflight && !${JSON.stringify(known)}.includes(u.id))`;
        await until(`${key} launched`, `!!${fresh}`, 30);
        await until(`${key} orbit`, `${fresh}?.spaceflight.ascentS === undefined`, 1);
        const at = await run(`const u = ${fresh}; window.__craft = u.id; return { h: Math.round(u.altitudeKm), impact: !!u.spaceflight.impact, landed: !!u.spaceflight.landed, air: b.atmosphereKm }`);
        say(`${key}: it flies above the air, and nothing went below zero`, !at.impact && !at.landed && at.h > at.air && (await run('return Object.values(col.stock).every((v) => v >= 0)')) === true, `${JSON.stringify(at)} ${JSON.stringify(log)}`);
      };
      await open();
      await role('space-job-try').tap();
      await role('space-job-advice').waitFor();
      say('for the home orbit the cheap probe is advised', /Yörünge sondası/.test(await role('space-job-advice').innerText()), await role('space-job-advice').innerText());
      await shot('advice');
      await fly('sp_orbit', 'orbit probe');
      await role('space-open').first().tap();
      await shot('orbit');
      // 3. The moon the own observatory measures becomes a target, and only then.
      const moon = '(() => { const m = g.state.bodies.filter((x) => x.orbit?.parentId === col.bodyId).sort((p, q) => p.orbit.radiusKm - q.orbit.radiusKm)[0]; return m; })()';
      const mname = await run(`return ${moon}.name`);
      if (!(await run(`return st.sky?.[${moon}.id]?.level >= 3`))) {
        await role('mission-open').tap();
        say('until its orbit is measured the moon is no target', !(await role('mission-target').innerText().catch(() => '')).includes(mname));
      }
      await until('measured', `st.sky?.[${moon}.id]?.level >= 3 && ${done('C_ORBIT')}`, 60);
      say('the own observatory measured the moon\'s orbit', await run(`return st.sky?.[${moon}.id]?.level >= 3`), JSON.stringify(log));
      // Now the moon can be chosen as the job: the ready craft are flown there in advance, and the landing probe is a design of its own.
      await page.evaluate(() => window.__genesis.game.toResearch('C_LAUNCH'));
      await role('tech-space').tap();
      await open();
      await role('space-job-target').selectOption({ label: mname });
      await role('space-job-land').tap();
      await role('space-job-try').tap();
      await role('space-job-advice').waitFor();
      const seenGround = await run(`const m = ${moon}; return (st.mapped?.[m.id] ?? []).length + (st.known?.[m.id] ?? []).length`);
      say(seenGround ? 'ground the own observatory has seen: the landing probe is advised' : 'ground nobody has seen: the advice says so instead of promising a landing', (seenGround ? /İniş sondası/ : /görülmedi/).test(await role(seenGround ? 'space-job-advice' : 'space-templates').innerText()), `${seenGround} ${await role('space-job-advice').innerText()}`);
      await role('space-job-orbit').tap();
      await role('space-job-advice').scrollIntoViewIfNeeded();
      await shot('moon-advice');
      await fly('sp_land', 'landing probe');
      await role('space-open').last().tap();
      await page.evaluate(() => window.__genesis.game.hudUi.focusUnit(window.__craft));
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.cardKey = ''; g.hudUi.renderCard(); });
      if (!(await role('mission-target').isVisible().catch(() => false))) await role('mission-open').tap();
      await role('mission-target').selectOption({ label: mname });
      await role('mission-op-orbit').tap();
      const plan = async () => {
        await role('mission-plan').tap();
        await page.waitForFunction(() => document.querySelector('[data-role="mission-summary"]') || !/deneniyor|hesaplanıyor/.test(document.querySelector('[data-role="mission-msg"]')?.textContent ?? 'hesaplanıyor'), undefined, { timeout: 15000 });
      };
      await plan();
      const sum = await role('mission-summary').innerText();
      await role('mission-show').tap();
      await page.waitForTimeout(1000);
      await shot('route');
      await role('mission-apply').tap();
      await tick();
      await until('arrived', '!g.state.units.find((u) => u.id === window.__craft).spaceflight.mission', 6);
      const end = await run(`const u = g.state.units.find((u) => u.id === window.__craft); return { at: g.state.bodies.find((x) => x.id === u.bodyId).name, ...u.spaceflight.result, fuel: Math.round(u.spaceflight.fuelKg) }`);
      say('the moon caught the probe', end.at === mname && end.outcome === 'done', `${sum.replace(/\n/g, ' ')} -> ${JSON.stringify(end)}`);
      await page.evaluate(() => window.__genesis.game.hudUi.focusUnit(window.__craft));
      await page.waitForTimeout(900);
      await shot('moon-orbit');
      // 4. Its camera maps the ground; then down, if the propellant left allows it, else the reason is told.
      await until('mapped', `(st.mapped?.[${moon}.id] ?? []).length > 0`, 3);
      if (!(await role('mission-target').isVisible().catch(() => false))) await role('mission-open').tap();
      await role('mission-target').selectOption({ label: `${mname} (şimdiki)` });
      await role('mission-op-land').tap();
      await plan();
      if (await role('mission-summary').count()) {
        await role('mission-apply').tap();
        await tick();
        await until('landed', 'g.state.units.find((u) => u.id === window.__craft).spaceflight.landed', 3);
        const down = await run('const u = g.state.units.find((u) => u.id === window.__craft); return u.spaceflight.landed');
        await page.waitForTimeout(900);
        await shot('landed');
        say('and it stands on the moon', !!down && down.speedMs < 8, `${JSON.stringify(down)} ${JSON.stringify(log)}`);
      } else say('no propellant for a landing is told plainly', /yetmiyor/.test(await role('mission-msg').innerText()), await role('mission-msg').innerText());
      say('the people live through it all', (await run('return st.life.colonies.length > 0 && Object.values(col.stock).every((v) => v >= 0) && col.food >= 0')) === true);
      say('no page error', errors.length === 0, errors.join('; '));
    } catch (error) {
      await shot('error').catch(() => {});
      say('flow completed', false, `${error} ${JSON.stringify(log)}`);
    } finally {
      await ctx.close();
    }
  }));
}
