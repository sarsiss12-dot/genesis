// HUD.1 helpers: secondary-menu items and the developer overlay (the buttons moved there).
export async function menuItem(page, name) {
  await page.getByRole('button', { name: 'Menü', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
}

export async function devMeteor(page) {
  const on = await page.evaluate(() => window.__genesis.game.settings.devOverlay);
  if (!on) await menuItem(page, 'Geliştirici katmanı');
  await page.getByRole('button', { name: 'Demo meteoru gönder' }).click();
}

/** Text of a resource dropdown (opens and closes it again with the same button). */
export async function resDrop(page, kind, tap = false) {
  const b = page.locator(`[data-role="res-${kind}"]`);
  if (tap) await b.tap();
  else await b.click();
  await page.waitForTimeout(100);
  const text = await page.evaluate(() => document.getElementById('hud-drop')?.innerText ?? '');
  if (tap) await b.tap();
  else await b.click();
  return text;
}

/**
 * KOMPLEKS-1: select an own land tile that has a complex and a free macro slot (the first tiles are full
 * from the start), so the build tab has something to offer. Returns its body and index.
 */
export const selectFreeTile = (page) =>
  page.evaluate(() => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    const used = (s) => (s.macro ?? []).reduce((a, c) => a + Math.max(1, c.width), 0);
    const own = body.sectors.filter((s) => s.owner === g.player && s.elevationM >= body.seaLevelM && window.__genesis.freeSlots(body.id, s.index) > 0);
    // Nearest to a store first, then the emptier one.
    const n = body.sectors.length;
    const depots = body.sectors.filter((s) => s.owner === g.player && s.buildings.storage).map((s) => s.index);
    const reach = (s) => Math.min(...depots.map((d) => Math.min(Math.abs(d - s.index), n - Math.abs(d - s.index))));
    own.sort((a, b) => Number(reach(a) > 3) - Number(reach(b) > 3) || used(a) - used(b) || reach(a) - reach(b));
    const sec = own.find((s) => used(s) > 0) ?? own[0] ?? body.sectors.find((s) => s.owner === g.player);
    g.selection = { kind: 'sector', bodyId: body.id, index: sec.index };
    return { bodyId: body.id, index: sec.index, used: used(sec), reach: reach(sec) };
  });
