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
