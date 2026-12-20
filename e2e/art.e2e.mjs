// F1.0-02/03 visual checks: organic planet textures, cache behaviour,
// quality levels and screenshots at system, planet and close zoom
// (desktop Chromium and mobile emulation; not a real device, KI-0001).
import { devices } from 'playwright';

async function boot(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.__genesis?.game?.size.cssW > 1);
}

async function settle(page, ms = 1500) {
  await page.waitForTimeout(ms);
  await page.waitForFunction(() => window.__genesis.game.art.stats.queued === 0, null, { timeout: 15000 }).catch(() => {});
}

/** Zoom so the home planet's on-screen radius is `px`, centred. */
async function zoomHome(page, px) {
  await page.evaluate((px) => {
    const g = window.__genesis.game;
    const h = window.__genesis.homeScreen();
    g.camera.zoom *= px / h.r;
    g.followId = g.state.homeBodyId;
  }, px);
}

export async function runArt(browser, baseUrl, outDir, check) {
  for (const dev of [
    { name: 'desktop', ctx: { viewport: { width: 1280, height: 720 } } },
    { name: 'mobile', ctx: { ...devices['Pixel 7 landscape'] } },
  ]) {
    const ctx = await browser.newContext(dev.ctx);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await boot(page, `${baseUrl}?seed=e2e&speed=1`);
    // System zoom.
    await page.getByRole('button', { name: 'Sistemi göster' }).click();
    await settle(page);
    await page.screenshot({ path: `${outDir}/art-${dev.name}-system.png` });
    // Planet zoom and close zoom.
    await page.getByRole('button', { name: 'Ana gezegene odaklan' }).click();
    await zoomHome(page, dev.name === 'desktop' ? 220 : 120);
    await settle(page);
    await page.screenshot({ path: `${outDir}/art-${dev.name}-planet.png` });
    // Organic: many distinct colours on the planet disk (a wedge view has ~24 flat colours).
    const colours = await page.evaluate(async () => {
      const c = document.getElementById('view');
      const g = window.__genesis.game;
      const h = window.__genesis.homeScreen();
      const ctx = c.getContext('2d');
      await new Promise((r) => requestAnimationFrame(r));
      const set = new Set();
      for (let i = 0; i < 400; i++) {
        const a = (i * 2.399963) % (Math.PI * 2);
        const rr = h.r * 0.95 * Math.sqrt((i + 0.5) / 400);
        const x = Math.round((h.x + rr * Math.cos(a)) * g.size.sx);
        const y = Math.round((h.y + rr * Math.sin(a)) * g.size.sy);
        if (x < 0 || y < 0 || x >= c.width || y >= c.height) continue;
        const d = ctx.getImageData(x, y, 1, 1).data;
        set.add(`${d[0] >> 3},${d[1] >> 3},${d[2] >> 3}`);
      }
      return set.size;
    });
    check(`art (${dev.name}): planet disk is textured, not flat wedges`, colours > 60, `${colours} distinct colours in 400 samples`);
    await zoomHome(page, dev.name === 'desktop' ? 900 : 520);
    // Look at the surface ring (rim) where the player's sectors are.
    await page.evaluate(() => {
      const g = window.__genesis.game;
      const s = g.state;
      const home = s.bodies.find((b) => b.id === s.homeBodyId);
      const idx = home.sectors.findIndex((x) => x.owner === g.player);
      g.selection = { kind: 'sector', bodyId: home.id, index: idx + 2 };
      g.setSpeed(0);
    });
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      const g = window.__genesis.game;
      const s = g.state;
      const home = s.bodies.find((b) => b.id === s.homeBodyId);
      const idx = g.selection.index;
      const h = window.__genesis.homeScreen();
      // Angle of the selected sector centre on screen, using the body's current rotation.
      const turns = (idx + 0.5) / home.sectors.length + g.renderRotation(home.id);
      const a = turns * Math.PI * 2;
      g.camera.pan(-Math.cos(a) * h.r * 0.85, -Math.sin(a) * h.r * 0.85);
      g.followId = null;
    });
    await settle(page);
    await page.screenshot({ path: `${outDir}/art-${dev.name}-close.png` });
    const st = await page.evaluate(() => ({ ...window.__genesis.game.art.stats }));
    check(`art (${dev.name}): textures cached and generation queue drains`, st.textures > 0 && st.queued === 0, JSON.stringify(st));
    // No per-frame generation once cached: generated pixel count stays constant while the planet rotates.
    const g0 = await page.evaluate(() => window.__genesis.game.art.stats.generatedPx);
    await page.waitForTimeout(1500);
    const g1 = await page.evaluate(() => window.__genesis.game.art.stats.generatedPx);
    check(`art (${dev.name}): no texture generation per frame when nothing changes`, g1 === g0, `${g0} -> ${g1}`);
    // Low quality: max texture 128 px, no clouds; switching back restores high.
    await page.getByRole('button', { name: 'Görünüm ayarları' }).click();
    await page.getByRole('button', { name: 'Grafik kalitesi düşük' }).click();
    await settle(page, 600);
    await page.screenshot({ path: `${outDir}/art-${dev.name}-close-low.png` });
    const low = await page.evaluate(() => ({ q: window.__genesis.game.art.quality, saved: JSON.parse(localStorage.getItem('genesis.view')).quality }));
    await page.getByRole('button', { name: 'Grafik kalitesi yüksek' }).click();
    check(`art (${dev.name}): quality setting switches and persists`, low.q === 'low' && low.saved === 'low', JSON.stringify(low));
    check(`art (${dev.name}): no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
