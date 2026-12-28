// UZAY-ARAÇ-1. Declared fixture for part A: the launch research and the material of a pad and a probe are granted; every order after it is given with taps on the
// normal screens and carried out by the ordinary economy. The unguided run without any gift is `uzanat`.
import { mkdir, readFile } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

export const SHOTS = new URL('../docs/screenshots/UZAY-ARAC-1/', import.meta.url).pathname;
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
      say('three ready spacecraft are offered', (await role('space-template').count()) === 3, await role('space-templates').innerText());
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
