// KOLONİ-1.1: "before" pictures from a build of KOLONİ-1 (5047a61) with the declared stores of the part `gor`: what a player saw who
// picked the moon, and the way to a probe. BEFORE_URL is where that build is served. Checks nothing.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { hudScale, phone, setUp } from './ast.e2e.mjs';
import { start } from './v1.e2e.mjs';
const OUT = new URL('../docs/screenshots/KOLONI-1-1/', import.meta.url).pathname;
const browser = await chromium.launch();
const techs = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
for (const width of [640, 863]) {
  const h = await phone(browser, width, () => {}, 'once');
  const shot = (n) => h.page.screenshot({ path: `${OUT}${n}-${width}.png` });
  await start(h.page, process.env.BEFORE_URL, { seed: 's11', pop: 500000 });
  await hudScale(h.page, 100);
  const { home } = await setUp(h.page, techs);
  await h.tick();
  await shot('once1-uzay-ekrani');
  await h.page.evaluate((home) => { const g = window.__genesis.game; g.hudUi.openModule(null); g.onGoto({ to: 'body', bodyId: g.state.bodies.find((b) => b.orbit?.parentId === home && b.kind === 'moon').id }); }, home);
  await h.page.waitForTimeout(1200);
  // A tap on the middle of the moon.
  await h.page.touchscreen.tap(width / 2, 180);
  await h.page.waitForTimeout(500);
  await h.tick();
  await shot('once2-uydu-karti');
  await h.ctx.close();
}
await browser.close();
