// UZAY-ARAÇ-1.1 B–D e2e (YERSEC-01..04): what a mine reaches, what an observatory sees, what is remembered. Real taps in an
// ordinary new game; only session ticks are run ahead. Chromium emulation of a phone: a real device is NOT run here.
import { mkdir } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/UZAY-ARAC-1-1/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const VIEWS = [
  { id: '863x360', viewport: { width: 863, height: 360 } },
  { id: '640x360', viewport: { width: 640, height: 360 }, sea: true },
];

/** A page with a new game and the hands of a player. */
async function open(browser, baseUrl, v, seed = 'k1-flow') {
  const ctx = await browser.newContext({ viewport: v.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
  await page.goto(baseUrl);
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  if (v.sea) await page.getByRole('button', { name: /Sucul/ }).first().click();
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await wait(page, 300);
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 300);
  const T = (role) => page.locator(`#card [data-role="${role}"]`);
  const h = {
    ctx, page, errors, T,
    shot: (k) => page.screenshot({ path: `${SHOTS}${k}-${v.id}.png` }),
    text: async (role) => ((await T(role).count()) ? (await T(role).first().innerText()).replace(/\s+/g, ' ').trim() : ''),
    stats: async () => (await wait(page, 120), page.evaluate(() => structuredClone(window.__genesis.game.lastRenderStats))),
    tick: () => page.evaluate(() => window.__genesis.game.state.tick),
    async run(hours, until = '') {
      for (let k = 0; k < hours; k += 6) {
        const stop = await page.evaluate(([until, n]) => {
          const g = window.__genesis.game;
          for (let q = 0; q < n * 60; q++) g.session.tick();
          return until ? !!new Function('g', until)(g) : false;
        }, [until, Math.min(6, hours - k)]);
        await wait(page, 30);
        if (stop) return true;
      }
      return false;
    },
    async focus(i, share = 0.6) {
      await page.evaluate(([i, sh]) => {
        const g = window.__genesis.game;
        g.selection = null;
        g.focusSurface(g.state.homeBodyId, i, sh);
      }, [i, share]);
      await wait(page, 350);
    },
    async tapGround(i, frac = 0.5, up = 0) {
      const p = await page.evaluate(([i, f, up]) => {
        const G = window.__genesis;
        const b = G.game.state.homeBodyId;
        G.game.unlock();
        const units = G.game.state.units.filter((u) => u.bodyId === b).map((u) => G.unitScreen(u.id));
        f = [f, 0.3, 0.7, 0.2, 0.8].find((q) => { const p = G.groundScreen(b, i, q, up); return units.every((u) => Math.hypot(u.x - p.x, u.y - p.y) > 45); }) ?? f;
        const a = G.groundScreen(b, i, f, up);
        G.game.camera.pan(innerWidth * 0.34 - a.x, 175 - a.y);
        return G.groundScreen(b, i, f, up);
      }, [i, frac, up]);
      await page.touchscreen.tap(p.x, p.y);
      await wait(page, 300);
    },
    async activity(on) {
      const b = page.locator('[data-role="activity"], [data-layer="activity"]').first();
      const el = (await b.count()) ? b : page.getByRole('button', { name: /Faaliyet/ }).first();
      if ((await page.evaluate(() => window.__genesis.game.settings.activity)) !== on) await el.tap();
      await wait(page, 200);
    },
  };
  return h;
}
async function cases(browser, baseUrl, outDir, check, part, body) {
  await mkdir(SHOTS, { recursive: true });
  for (const v of VIEWS.filter((q) => q.id.includes(process.env.E2E_CASE ?? ''))) {
    const h = await open(browser, baseUrl, v);
    const say = (n, ok, d = '') => check(`${part} ${v.id}: ${n}`, ok, typeof d === 'string' ? d : JSON.stringify(d));
    try {
      await body(h, say, v);
    } catch (e) {
      say('the run finishes', false, String(e.stack ?? e).slice(0, 700));
      await h.page.screenshot({ path: `${outDir}/${part}-${v.id}-stopped.png` });
    }
    say('no page error', h.errors.length === 0, h.errors.slice(0, 2).join(' | '));
    await h.ctx.close();
  }
}

/** YERSEC-01: the mine. */
export const runYersecB = (browser, baseUrl, outDir, check) =>
  cases(browser, baseUrl, outDir, check, 'yersecb', async (h, say) => {
    const { page, T, text, shot, focus, tapGround, run, stats } = h;
    const own = () => page.evaluate(() => {
      const g = window.__genesis.game;
      const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId);
      const st = g.state.states.find((x) => x.id === g.player);
      return b.sectors.filter((q) => q.owner === g.player).map((q) => ({ i: q.index, mine: (q.buildings.mine ?? 0) > 0, free: window.__genesis.freeSlots(b.id, q.index), here: st.assayed[b.id].includes(q.index) }));
    });
    // ---- the standing mine of the start, with "Faaliyet" off and on
    const start = (await own()).find((q) => q.mine);
    await run(3);
    await focus(start.i, 0.3);
    await tapGround(start.i, 0.92, -14);
    await h.activity(false);
    const off = await stats();
    say('"Faaliyet" off: no reach of a mine is drawn', !off.mines, off.mines ?? null);
    await h.activity(true);
    const on = await stats();
    say('"Faaliyet" on: the selected mine shows its tiles, candidates and at most one target', on.mines?.tiles > 0 && on.mines.marks > 0 && on.mines.active <= 2, on.mines ?? null);
    await shot('y1-mine-activity');
    const before = await page.evaluate(() => { const g = window.__genesis.game; return g.state.states.find((x) => x.id === g.player).life.colonies[0].gross.mined; });
    await h.activity(false);
    await run(24);
    const mined = await page.evaluate((b) => { const g = window.__genesis.game; return g.state.states.find((x) => x.id === g.player).life.colonies[0].gross.mined - b; }, before);
    say('hiding "Faaliyet" does not stop the mine', mined > 0, `${mined} t`);

    // ---- a new mine: the ghost shows its reach although "Faaliyet" is off
    const free = (await own()).filter((q) => q.free > 0).sort((a, b) => Math.abs(a.i - start.i) - Math.abs(b.i - start.i));
    const site = free[0].i;
    await focus(site, 0.5);
    await tapGround(site, 0.92, -14);
    await T('tp-build').and(page.locator(':not([disabled])')).first().tap();
    await wait(page);
    const lifeGhost = await stats();
    say('a plan without a mine shows no reach', lifeGhost.ghost > 0 && !lifeGhost.mines, lifeGhost.mines ?? null);
    const world0 = await page.evaluate(() => JSON.stringify({ a: window.__genesis.game.state.states[0].assayed, o: window.__genesis.game.state.states[0].life.colonies[0].orders.length, s: window.__genesis.game.state.states[0].life.colonies[0].stock }));
    await page.locator('#card [data-role="tp-family"][data-family="mine"]').tap();
    await wait(page, 300);
    const g1 = await stats();
    const say1 = { tiles: await text('mine-tiles'), active: await text('mine-active'), items: (await T('mine-item').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')) };
    say('the ghost of a mine shows three tiles, with "Faaliyet" off', g1.mines?.tiles === 3 && g1.mines.active === 0, g1.mines ?? null);
    say('the card says the same: reach, candidates, and that the target is chosen when it stands', (say1.tiles.match(/s\d+/g) ?? []).length === 3 && /kurulunca/.test(say1.active) && (say1.items.length > 0 || /yok|analiz/.test(await text('mine-none'))), say1);
    say('a tile nobody analysed names no element', say1.items.filter((x) => /analiz/.test(x)).every((x) => /Bilinmeyen/.test(x)), say1.items);
    await T('mine-active').first().scrollIntoViewIfNeeded();
    await shot('y2-mine-ghost');
    say('looking spends and orders nothing', world0 === (await page.evaluate(() => JSON.stringify({ a: window.__genesis.game.state.states[0].assayed, o: window.__genesis.game.state.states[0].life.colonies[0].orders.length, s: window.__genesis.game.state.states[0].life.colonies[0].stock }))));
    // Moved: it goes along.
    const next = free.find((q) => q.i !== site);
    if (next) {
      await focus(next.i, 0.5);
      await tapGround(next.i, 0.5, 6);
      const moved = await text('mine-tiles');
      say('moving the plan moves the reach', moved !== say1.tiles && moved.includes(`s${next.i}`), { from: say1.tiles, to: moved, next: next.i });
      await shot('y3-mine-moved');
    }
    await T('tp-cancel').tap();
    await wait(page, 200);
    const gone = await stats();
    say('cancelling clears it', !gone.mines && !gone.ghost, gone.mines ?? null);

    // ---- built by the own crews; then it is what "Faaliyet" shows
    let at = null;
    for (const q of free) {
      await focus(q.i, 0.5);
      await tapGround(q.i, 0.92, -14);
      if (!(await T('tp-build').count())) continue;
      await T('tp-build').and(page.locator(':not([disabled])')).first().tap();
      await page.locator('#card [data-role="tp-family"][data-family="mine"]').tap();
      await wait(page, 200);
      if (!(await T('tp-confirm').isDisabled()) && (await T('mine-item').count())) {
        at = q.i;
        break;
      }
      await T('tp-cancel').tap();
      await wait(page, 100);
    }
    if (at === null) return say('there is a place for a mine with something in reach', false, free);
    const ids = await page.evaluate((i) => (window.__genesis.game.state.bodies.find((b) => b.id === window.__genesis.game.state.homeBodyId).sectors[i].macro ?? []).map((c) => c.id), at);
    await T('tp-confirm').tap();
    await wait(page, 200);
    say('ordering clears the ghost', !(await stats()).ghost);
    const built = await run(24 * 14, `const q=g.state.bodies.find(b=>b.id===g.state.homeBodyId).sectors[${at}];return (q.macro??[]).some(c=>!${JSON.stringify(ids)}.includes(c.id)&&c.modules.some(m=>m.type==='mine'))`);
    await run(6);
    const cx = await page.evaluate(([i, old]) => { const c = (window.__genesis.game.state.bodies.find((b) => b.id === window.__genesis.game.state.homeBodyId).sectors[i].macro ?? []).find((x) => !old.includes(x.id)); return c && { id: c.id, slot: c.slot }; }, [at, ids]);
    say('the colony builds it', built && !!cx, cx);
    if (!cx) return;
    await focus(at, 0.5);
    await tapGround(at, (cx.slot + 0.5) / 3, 10);
    await h.activity(true);
    const more = T('mine-more').first();
    if (!(await more.evaluate((e) => e.open))) await more.locator('summary').tap();
    await wait(page, 200);
    const real = { active: await text('mine-active'), tiles: await text('mine-tiles'), stats: (await stats()).mines };
    say('standing: the card keeps the target apart from the candidates and says what it does', /Etkin hedef: (?!yok; kurulunca)/.test(real.active) && real.stats?.tiles >= 3, real);
    await T('mine-active').first().scrollIntoViewIfNeeded();
    await shot('y4-mine-standing');
    // Far away.
    await page.evaluate(() => window.__genesis.game.focusSurface(window.__genesis.game.state.homeBodyId, 0, 4));
    await wait(page, 500);
    const far = await stats();
    say('from afar the marks thin out', (far.mines?.marks ?? 0) <= (real.stats?.marks ?? 0), { near: real.stats, far: far.mines ?? null });
  });
