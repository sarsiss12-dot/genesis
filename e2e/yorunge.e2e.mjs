// Declared UI fixture: a probe with paid-for-equivalent mass is placed in orbit.
// Ordinary commands execute the displayed maneuver. The natural economy is tested separately.
import { mkdir } from 'node:fs/promises';
import { start } from './v1.e2e.mjs';

export async function runOrbit(browser, baseUrl, outDir, check) {
  const shots = new URL('../docs/screenshots/YORUNGE-1/', import.meta.url).pathname;
  await mkdir(shots, { recursive: true });
  for (const width of [640, 863]) {
    const name = `${width}x360`;
    const ctx = await browser.newContext({ viewport: { width, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const role = (r) => page.locator(`[data-role="${r}"]`);
    try {
      await start(page, baseUrl, { seed: width === 640 ? 'k21' : 's2', pop: 50000, sea: width === 863 });
      const id = await page.evaluate(() => {
        const g = window.__genesis.game;
        const st = g.state.states.find((s) => s.id === g.player);
        const b = g.state.bodies.find((x) => x.id === st.life.colonies[0].bodyId);
        const r = b.radiusKm + 450;
        const gm = 6.674e-20 * 5.5e12 * (4 / 3) * Math.PI * b.radiusKm ** 3;
        st.research.done = [...new Set([...st.research.done, 'C_ORBIT'])].sort();
        const id = g.state.nextId++;
        g.state.units.push({ id, owner: st.id, bodyId: b.id, kind: 'satellite', layer: 'orbit', angle: 0.25, altitudeKm: 450, speed: 0, orbitPeriodS: 0, status: 'moving', stallReason: null, explore: false, surveyEnd: -1, targetAngle: null, spaceflight: { position: { x: 0, y: r }, velocity: { x: -Math.sqrt(gm / r), y: 0 }, dryKg: 6000, fuelKg: 6000, powerWh: 8000 } });
        g.hudUi.focusUnit(id);
        g.hudUi.renderCard();
        return id;
      });
      await role('probe-telemetry').waitFor();
      check(`yorunge ${name}: own probe shows apsides, fuel and separate battery energy`, /Kararlı yörünge.*yakıt.*Wh.*En yakın.*en uzak/.test(await role('probe-telemetry').innerText()));
      const before = await page.evaluate(() => {
        const g = window.__genesis.game;
        return [g.state.tick, [...g.state.rng], g.state.units.at(-1).spaceflight.fuelKg];
      });
      await role('orbit-altitude').fill('720');
      await role('orbit-auto-preview').tap();
      const info = await role('orbit-preview').innerText();
      check(`yorunge ${name}: altitude plan reports Δv, fuel, wait, arrival and margin`, /Δv.*kalan.*kg.*bekleme.*varış.*atmosfer payı/.test(info), info);
      for (const scale of [70, 100, 120]) {
        await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); }, scale);
        await role('orbit-auto-preview').scrollIntoViewIfNeeded();
        const f = await role('orbit-auto-preview').evaluate((button) => {
          const r = button.getBoundingClientRect();
          const card = button.closest('.card');
          return { width: r.width, height: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom, scroll: card.scrollWidth, client: card.clientWidth };
        });
        check(`yorunge ${name}: HUD ${scale}% action fits with no horizontal scroll`, f.height >= 20 && f.width >= 24 && f.left >= 0 && f.right <= width + 1 && f.top >= 0 && f.bottom <= 361 && f.scroll <= f.client + 1, JSON.stringify(f));
        await page.screenshot({ path: `${shots}plan-${name}-hud${scale}.png` });
      }
      await page.locator('.orbit-card summary').tap();
      await role('orbit-wait').fill('12');
      check(`yorunge ${name}: moving the future slider shows the future sector`, /\+12 dk.*izdüşüm/.test(await role('orbit-future').innerText()));
      await role('orbit-node-preview').tap();
      check(`yorunge ${name}: manual node uses the selected waiting time`, /bekleme 12 dk/.test(await role('orbit-preview').innerText()));
      const after = await page.evaluate(() => {
        const g = window.__genesis.game;
        return [g.state.tick, [...g.state.rng], g.state.units.at(-1).spaceflight.fuelKg];
      });
      check(`yorunge ${name}: preview changes neither pause clock, RNG nor fuel`, JSON.stringify(before) === JSON.stringify(after));
      await role('orbit-auto-preview').tap();
      await role('orbit-apply').tap();
      await page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); g.hudUi.renderCard(); });
      const command = await page.evaluate(() => window.__genesis.game.session.log.at(-1).env.cmd);
      const live = await page.evaluate((id) => window.__genesis.game.state.units.find((u) => u.id === id).spaceflight, id);
      check(`yorunge ${name}: applying the plan submits the owned command and spends measured fuel`, command.type === 'orbit' && command.unitId === id && live.fuelKg < 6000 && live.plan?.targetAltitudeKm === 720);
      const first = await page.evaluate(() => { const g = window.__genesis.game; g.setSpeed(10); return g.state.tick; });
      await page.waitForFunction((tick) => window.__genesis.game.state.tick > tick + 6, first);
      await page.evaluate(() => window.__genesis.game.setSpeed(0));
      await role('orbit-cancel').tap();
      await page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); g.hudUi.renderCard(); });
      const stop = await page.evaluate((id) => window.__genesis.game.state.units.find((u) => u.id === id).spaceflight, id);
      check(`yorunge ${name}: 10x runs the maneuver and cancel clears its pending burn`, !stop.plan && !stop.burn && stop.fuelKg < 6000);
    } catch (error) {
      check(`yorunge ${name}: workflow finishes`, false, String(error).slice(0, 500));
      await page.screenshot({ path: `${outDir}/yorunge-${name}-stopped.png` });
    }
    check(`yorunge ${name}: no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
