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
    await runLayers(page, dev.name, outDir, check);
    check(`art (${dev.name}): no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}

/** Screen point (CSS px) inside the disk (clear of rim units) of sector `idx` of the home planet. */
async function sectorPoint(page, idx, f = 0.8) {
  return page.evaluate(
    ({ idx, f }) => {
      const g = window.__genesis.game;
      const home = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
      const h = window.__genesis.homeScreen();
      const a = ((idx + 0.5) / home.sectors.length + g.renderRotation(home.id)) * Math.PI * 2;
      return { x: h.x + Math.cos(a) * h.r * f, y: h.y + Math.sin(a) * h.r * f };
    },
    { idx, f },
  );
}

async function frameStats(page) {
  return page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { ...window.__genesis.game.lastRenderStats };
  });
}

async function waitTick(page) {
  await page.evaluate(async () => {
    const g = window.__genesis.game;
    const t0 = g.state.tick;
    g.setSpeed(1);
    while (g.state.tick <= t0 + 1) await new Promise((r) => setTimeout(r, 20));
    g.setSpeed(0);
  });
}

/** F1.0-03: layer selector, underground knowledge boundary, excavation and cutaway through the UI. */
async function runLayers(page, name, outDir, check) {
  await page.getByRole('button', { name: 'Ana gezegene odaklan' }).click();
  await zoomHome(page, name === 'desktop' ? 260 : 150);
  const idx = await page.evaluate(() => {
    const g = window.__genesis.game;
    g.setSpeed(0);
    const home = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    // An own land sector with room to dig.
    return home.sectors.findIndex((x) => x.owner === g.player && x.elevationM > home.seaLevelM && x.undergroundDepthM >= 250);
  });
  check(`layers (${name}): an own diggable land sector exists`, idx >= 0, `sector ${idx}`);
  // Excavate and build underground through the details panel.
  const dig = async (label) => {
    await page.evaluate((p) => window.__genesis.game.openDetails(p), await sectorPoint(page, idx));
    const btn = page.getByRole('button', { name: label });
    const ok = (await btn.count()) > 0;
    if (ok) await btn.first().click();
    await waitTick(page);
    return ok;
  };
  const hasDig = await dig(/^Kazı yap/);
  const hasBuild = await dig(/^Yeraltı konut inşa et/);
  const sec = await page.evaluate((i) => {
    const g = window.__genesis.game;
    const s = g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors[i];
    return { excavatedSlots: s.excavatedSlots, undergroundBuildings: s.undergroundBuildings };
  }, idx);
  check(`layers (${name}): "Kazı yap" then underground housing via the details panel`, hasDig && hasBuild && sec.excavatedSlots === 1 && sec.undergroundBuildings.housing === 1, JSON.stringify(sec));
  await page.evaluate((p) => window.__genesis.game.openDetails(p), await sectorPoint(page, idx));
  const info = await page.locator('[data-role="underground-info"]').textContent();
  await page.evaluate(() => window.__genesis.game.closeDetails());
  check(`layers (${name}): details panel shows underground slots`, /1\/\d yuva kazıldı, 1 dolu/.test(info ?? ''), info);
  // Underground view.
  await page.getByRole('button', { name: 'Yeraltı katmanı' }).click();
  const ug = await frameStats(page);
  const pressed = await page.getByRole('button', { name: 'Yeraltı katmanı' }).getAttribute('aria-pressed');
  check(`layers (${name}): underground view shows own cells and hides others`, pressed === 'true' && ug.undergroundCells > 0 && ug.undergroundUnknown > 0 && ug.buildingGroups === 0, JSON.stringify({ pressed, cells: ug.undergroundCells, unknown: ug.undergroundUnknown, groups: ug.buildingGroups }));
  await page.screenshot({ path: `${outDir}/layers-${name}-underground.png` });
  // Cutaway of the selected sector, on request only.
  await page.evaluate((i) => {
    const g = window.__genesis.game;
    g.selection = { kind: 'sector', bodyId: g.state.homeBodyId, index: i };
  }, idx);
  await page.getByRole('button', { name: 'Kesit görünümü' }).click();
  const cut = await frameStats(page);
  check(`layers (${name}): cutaway drawn on request`, cut.cutaways === 1, `cutaways=${cut.cutaways}`);
  await page.screenshot({ path: `${outDir}/layers-${name}-cutaway.png` });
  await page.getByRole('button', { name: 'Kesit görünümü' }).click();
  const noCut = await frameStats(page);
  // Orbit view.
  await page.getByRole('button', { name: 'Yörünge katmanı' }).click();
  const orb = await frameStats(page);
  check(`layers (${name}): orbit view hides buildings; cutaway off again`, orb.buildingGroups === 0 && orb.undergroundCells === 0 && noCut.cutaways === 0, JSON.stringify({ groups: orb.buildingGroups, cells: orb.undergroundCells, cut: noCut.cutaways }));
  await page.screenshot({ path: `${outDir}/layers-${name}-orbit.png` });
  await page.getByRole('button', { name: 'Yüzey katmanı' }).click();
  const surf = await frameStats(page);
  check(`layers (${name}): surface view shows grouped buildings`, surf.buildingGroups > 0 && surf.undergroundCells === 0, `groups=${surf.buildingGroups}`);
  await page.screenshot({ path: `${outDir}/layers-${name}-surface.png` });
}
