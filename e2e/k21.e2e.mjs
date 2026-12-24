// KOMPLEKS-2.1 e2e: the abundance setting, the label-free normal scene, the mineral layer, small symbols (size, zoom,
// overlap, touch), the element filter, the dark underground and a real deep scan, on land and under water, at 640x360
// and 863x360 and HUD 70/100/120 %. Buttons and symbols are tapped (touch, DPR 2, Chromium emulation of an Android
// landscape phone). A real Android device is NOT run here (KI-0001 / KI-0063).
// No stock, technology or ownership is given: time passes with the session's own ticks, research and the deep scan are
// ordinary player commands. The one thing the test looks up in the full state is WHICH own tiles are worth scanning.
import { mkdir, readFile } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/KOMPLEKS-2.1/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const CASES = [
  { name: 'land 863x360', id: 'land-863x360', viewport: { width: 863, height: 360 }, seed: 't1-a' },
  { name: 'land 640x360', id: 'land-640x360', viewport: { width: 640, height: 360 }, seed: 't1-a' },
  { name: 'subsea 863x360', id: 'subsea-863x360', viewport: { width: 863, height: 360 }, seed: 'k1-ui', sea: true },
  { name: 'subsea 640x360', id: 'subsea-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-ui', sea: true },
];

export async function runK21(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  if ('legacy'.includes(process.env.E2E_CASE ?? '')) await legacy(browser, baseUrl, check);
  for (const c of CASES.filter((q) => q.id.includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext({ viewport: c.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await one(page, baseUrl, c, c.name, check);
    } catch (e) {
      check(`k21 (${c.name}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/k21-${c.id}-stopped.png` });
    }
    check(`k21 (${c.name}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}

/** Symbols of the last frame and what the viewer's knowledge says about their tiles. */
const look = (page) =>
  page.evaluate(() => {
    const G = window.__genesis;
    const g = G.game;
    const st = g.state.states.find((x) => x.id === g.player);
    const k = String(g.state.homeBodyId);
    const o = g.hudUi.overlay;
    return { marks: G.veinMarks(), minerals: o.minerals, reach: [...o.reach.keys()], items: o.survey.flatMap((s) => s.items.filter((x) => !x.spent).map((x) => ({ s: s.sector, l: s.layer, res: x.res, vein: x.vein }))), signals: o.survey.filter((s) => s.signal).map((s) => s.sector), below: o.survey.filter((s) => s.below).map((s) => s.sector), assayed: st.assayed[k], deep: st.deep?.[k] ?? [], known: st.known[k], sel: g.selection?.index ?? null };
  });
const overlap = (m) => m.some((a, i) => m.some((b, j) => j > i && Math.abs(a.x - b.x) < 16 && Math.abs(a.y - b.y) < 16));
const run = async (page, hours, until) => {
  for (let h = 0; h < hours; h += 6) {
    const stop = await page.evaluate((until) => {
      const g = window.__genesis.game;
      for (let q = 0; q < 360; q++) g.session.tick();
      return !!new Function('g', until)(g);
    }, until);
    await wait(page, 25);
    if (stop) return true;
  }
  return false;
};

async function one(page, baseUrl, c, n, check) {
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  await page.goto(baseUrl);
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  if (c.sea) await page.getByRole('button', { name: /Sucul/ }).first().tap();
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', c.seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await page.fill('#pregame [aria-label="Başlangıç nüfusu"]', '50000');
  await page.press('#pregame [aria-label="Başlangıç nüfusu"]', 'Enter');
  await wait(page, 300);

  // ------------------------------------------------------------ pregame: the abundance setting
  const row = page.locator('#pregame [data-role="abundance"]');
  await row.scrollIntoViewIfNeeded();
  const value = () => row.locator('output').innerText();
  const btn = (t) => row.getByRole('button', { name: t });
  const v0 = await value();
  for (let k = 0; k < 6; k++) if (await btn(/artır/).isEnabled()) await btn(/artır/).tap();
  const v1 = [await value(), await btn(/artır/).isDisabled()];
  for (let k = 0; k < 8; k++) if (await btn(/azalt/).isEnabled()) await btn(/azalt/).tap();
  const v2 = [await value(), await btn(/azalt/).isDisabled()];
  const box = await row.evaluate((e) => {
    const all = [e, ...e.querySelectorAll('button,input,output')].map((q) => q.getBoundingClientRect());
    return { inside: all.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight), tap: Math.min(...[...e.querySelectorAll('button')].map((q) => Math.min(q.getBoundingClientRect().width, q.getBoundingClientRect().height))) };
  });
  await shot('00-pregame-abundance');
  for (let k = 0; k < 2; k++) await btn(/artır/).tap();
  check(`k21 (${n}): "Maden bolluğu" starts at %100, moves by real taps to %200 and %50, stops there and fits the screen`, /%100/.test(v0) && /%200/.test(v1[0]) && v1[1] && /%50/.test(v2[0]) && v2[1] && box.inside && box.tap >= 32 && /%100/.test(await value()), JSON.stringify({ v0, v1, v2, box }));

  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 300);

  // ------------------------------------------------------------ one tap on the map is one tap
  // Set-up: a busy device, imitated by drawing the card and then holding the page for 60 ms at the end of each touch.
  // The browser's own click then finds the new card under the finger.
  await page.evaluate(() => {
    window.__stray = [];
    window.__busy = () => {
      window.__genesis.game.hudUi.renderCard();
      for (const t = performance.now(); performance.now() - t < 60; );
    };
    window.__click = (e) => window.__stray.push(e.target.dataset?.role || e.target.id || e.target.tagName);
    addEventListener('touchend', window.__busy, true);
    addEventListener('click', window.__click, true);
  });
  const taps = { cards: 0, panels: 0, under: 0, n: 0 };
  const ownTiles = await page.evaluate(() => window.__genesis.game.state.bodies.find((q) => q.id === window.__genesis.game.state.homeBodyId).sectors.filter((q) => q.owner === window.__genesis.game.player).map((q) => q.index).slice(0, 6));
  for (const i of ownTiles) {
    await page.evaluate((i) => {
      const g = window.__genesis.game;
      g.hudUi.openModule(null);
      g.selection = null;
      g.focusSurface(g.state.homeBodyId, i);
    }, i);
    await wait(page, 300);
    const p = await page.evaluate((i) => window.__genesis.groundScreen(window.__genesis.game.state.homeBodyId, i, 0.5, -14), i);
    await page.touchscreen.tap(p.x, p.y);
    await wait(page, 350);
    const r = await page.evaluate(([x, y]) => {
      const q = document.getElementById('card').getBoundingClientRect();
      return { card: q.width > 0, under: q.left < x && q.right > x && q.top < y && q.bottom > y, panel: window.__genesis.game.economyPanel.open };
    }, [p.x, p.y]);
    taps.n++;
    taps.cards += r.card;
    taps.panels += r.panel;
    taps.under += r.under;
  }
  const stray = await page.evaluate(() => {
    removeEventListener('touchend', window.__busy, true);
    removeEventListener('click', window.__click, true);
    const g = window.__genesis.game;
    g.hudUi.openModule(null);
    g.selection = null;
    return window.__stray;
  });
  check(`k21 (${n}): one tap on the map only opens the tile card, also on a busy device: no second click on what the card puts under the finger`, taps.n > 0 && taps.cards === taps.n && taps.panels === 0 && stray.length === 0, JSON.stringify({ ...taps, stray }));

  // The team explores and samples by itself for five days.
  const mine = await page.evaluate(() => {
    const g = window.__genesis.game;
    const u = g.state.units.find((q) => q.owner === g.player && q.kind === 'scout');
    g.submit({ issuer: g.player, cmd: { type: 'explore', unitId: u.id, survey: true } });
    return g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors.find((q) => q.owner === g.player && q.buildings.mine).index;
  });
  await run(page, 120, 'return false');
  await page.evaluate(() => document.querySelector('.discovery button[aria-label="Kapat"]')?.click());
  const focus = async (zoom = 1, atY) => {
    await page.evaluate(([i, z, y]) => {
      const g = window.__genesis.game;
      g.selection = null;
      if (y) g.focusSurface(g.state.homeBodyId, i, 0.4, y);
      else g.focusSurface(g.state.homeBodyId, i, 0.4);
      g.camera.zoom *= z;
    }, [mine, zoom, atY]);
    await wait(page, 400);
  };

  // ------------------------------------------------------------ the normal scene
  await focus();
  await shot('01-normal-near');
  const a = await look(page);
  await focus(0.4);
  await shot('02-normal-mid');
  const a2 = await look(page);
  check(`k21 (${n}): the normal scene carries no element symbol, near or at middle distance`, !a.minerals && a.marks.length === 0 && a2.marks.length === 0 && a.items.length > 2, JSON.stringify({ marks: a.marks.length, items: a.items.length }));

  // ------------------------------------------------------------ the mineral layer, switched on in the map panel
  await page.locator('[data-module="map"]').first().tap();
  await wait(page, 250);
  await page.locator('#module-panel [data-overlay="survey"]').tap();
  await wait(page, 250);
  await page.evaluate(() => window.__genesis.game.hudUi.openModule(null));
  await focus();
  await shot('03-mineral-near');
  const b = await look(page);
  const named = b.marks.filter((m) => m.symbol !== '?');
  check(
    `k21 (${n}): the mineral layer names each known deposit once, with small symbols that do not overlap; unanalysed ground shows only "?"`,
    b.minerals && named.length >= 2 && named.every((m) => b.assayed.includes(m.sector) && b.items.some((x) => x.s === m.sector && x.vein === m.vein)) && new Set(named.map((m) => m.vein)).size === named.length && b.marks.filter((m) => m.symbol === '?').every((m) => b.signals.includes(m.sector)) && b.marks.every((m) => m.size >= 16 && m.size <= 18 && m.layer === 'surface') && !overlap(b.marks),
    JSON.stringify(b.marks.map((m) => `${m.symbol}${m.sector}@${Math.round(m.x)},${Math.round(m.y)}`)),
  );
  const sizes = [];
  for (const z of [0.4, 0.12]) {
    await focus(z);
    await shot(z === 0.4 ? '04-mineral-mid' : '05-mineral-far');
    const m = await look(page);
    sizes.push({ z, size: [...new Set(m.marks.map((x) => x.size))], count: m.marks.length, kinds: new Set(m.marks.map((x) => x.symbol)).size, over: overlap(m.marks) });
  }
  check(`k21 (${n}): zooming out never grows a symbol; far away each element is named at most once`, sizes.every((s) => s.size.every((q) => q === b.marks[0].size) && !s.over) && sizes[1].count <= sizes[1].kinds && sizes[1].count >= 1, JSON.stringify(sizes));

  // ------------------------------------------------------------ a finger beside the small symbol
  await focus(0.7);
  const t = await look(page);
  const goal = t.marks.filter((m) => m.x > 90 && m.x < c.viewport.width * 0.6 && m.y > 80 && m.y < 285).sort((p, q) => p.x - q.x)[0];
  if (goal) {
    await page.touchscreen.tap(goal.x + 2, goal.y + 10);
    await wait(page, 350);
  }
  const sel = await look(page);
  const card = await page.evaluate(() => document.querySelector('#card')?.innerText.replace(/\s+/g, ' ') ?? '');
  await shot('06-tapped');
  check(`k21 (${n}): a tap 10 px off the middle of the ${goal?.size}px symbol opens its tile; tonnes stand in the card, not on the map`, !!goal && sel.sel === goal.sector && / t\b/.test(card), JSON.stringify({ goal, sel: sel.sel, card: card.slice(0, 200) }));

  // ------------------------------------------------------------ filter, HUD sizes
  await focus(0.7);
  await page.locator('[data-module="map"]').first().tap();
  await page.locator('#module-panel [data-element="iron"]').tap();
  await wait(page, 200);
  await page.evaluate(() => window.__genesis.game.hudUi.openModule(null));
  await wait(page, 250);
  // On a busy machine the next frame can take longer: wait for it to be drawn (never drawn still fails below).
  await page.waitForFunction(() => window.__genesis.veinMarks().length > 0, null, { timeout: 5000 }).catch(() => {});
  const f = await look(page);
  await shot('07-filter-iron');
  check(`k21 (${n}): the filter leaves only the chosen element (and unanalysed "?")`, f.marks.some((m) => m.symbol === 'Fe') && f.marks.every((m) => m.symbol === 'Fe' || m.symbol === '?'), JSON.stringify(f.marks.map((m) => m.symbol)));
  await page.locator('[data-module="map"]').first().tap();
  await page.locator('#module-panel [data-element="iron"]').tap();
  await page.evaluate(() => window.__genesis.game.hudUi.openModule(null));
  const hud = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => {
      const g = window.__genesis.game;
      g.settings.hudScale = k;
      g.applyHudSettings();
    }, k);
    await focus(0.7);
    if (k !== 100) await shot(`08-hud${k}`);
    const m = await look(page);
    hud.push({ k, size: [...new Set(m.marks.map((x) => x.size))], n: m.marks.length, over: overlap(m.marks) });
  }
  check(`k21 (${n}): symbols keep their size and stay apart at HUD 70, 100 and 120 %`, hud.every((h) => h.n >= 2 && !h.over && h.size.length === 1 && h.size[0] === b.marks[0].size), JSON.stringify(hud));

  // ------------------------------------------------------------ underground: dark until a scan of its own
  await page.locator('[data-layer="underground"]').tap();
  await focus(0.25);
  const d0 = await look(page);
  await shot('09-under-dark');
  check(`k21 (${n}): the underground is dark before any deep scan: no symbol, no rock, no hint, although the surface is analysed`, d0.marks.length === 0 && d0.reach.length === 0 && !d0.items.some((x) => x.l === 'underground') && d0.below.length === 0 && d0.assayed.length > 2, JSON.stringify({ reach: d0.reach, marks: d0.marks.length }));
  // Research by ordinary orders until deep scanning is allowed, then the team scans own tiles one after another.
  const research = `const st=g.state.states.find(x=>x.id===g.player);const r=st.research;for(const t of ['B_GEOLOGY','${c.sea ? 'B_SUBSEA_BUILD' : 'B_LAND_BUILD'}','B_GEO_SURVEY','B_UNDERGROUND','B_DEEP_SURVEY'])if(!r.done.includes(t)){if(!r.projects.some(p=>(p.tech??p.id)===t)&&!r.projects.length)g.submit({issuer:g.player,cmd:{type:'research',op:'start',tech:t}});return false}return true`;
  const allowed = await run(page, 24 * 60, research);
  const dayDone = await page.evaluate(() => Math.floor(window.__genesis.game.state.tick / 1440));
  const dark = await look(page);
  const goals = await page.evaluate((mine) => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((q) => q.id === g.state.homeBodyId);
    const N = body.sectors.length;
    const far = (i) => Math.min((i - mine + N) % N, (mine - i + N) % N);
    const own = body.sectors.filter((q) => q.owner === g.player).sort((p, q) => far(p.index) - far(q.index));
    const rich = own.filter((q) => Object.keys(q.underground).length);
    const bare = own.filter((q) => !Object.keys(q.underground).length);
    return [...rich.slice(0, 4), ...bare.slice(0, 1)].map((q) => q.index);
  }, mine);
  const scanned = [];
  for (const i of goals) {
    await page.evaluate((i) => {
      const g = window.__genesis.game;
      const u = g.state.units.find((q) => q.owner === g.player && q.kind === 'scout');
      g.submit({ issuer: g.player, cmd: { type: 'assign', bodyId: g.state.homeBodyId, sector: i, task: 'deep', unitId: u.id } });
    }, i);
    if (await run(page, 24 * 6, `const st=g.state.states.find(x=>x.id===g.player);return (st.deep?.[g.state.homeBodyId]??[]).includes(${i})`)) scanned.push(i);
  }
  await page.evaluate(() => document.querySelector('.discovery button[aria-label="Kapat"]')?.click());
  await focus(0.25);
  await page.evaluate(([i]) => window.__genesis.game.focusSurface(window.__genesis.game.state.homeBodyId, i, 0.45, 60), [scanned[0] ?? mine]);
  await page.evaluate(() => (window.__genesis.game.camera.zoom *= 0.16));
  await wait(page, 500);
  await shot('10-under-scanned');
  const d1 = await look(page);
  const under = d1.items.filter((x) => x.l === 'underground');
  check(
    `k21 (${n}): technology alone lights nothing; after real deep scans exactly the scanned tiles show rock, and every buried deposit shown lies in them`,
    allowed && dark.reach.length === 0 && dark.marks.length === 0 && scanned.length >= 2 && [...d1.reach].sort().join() === [...d1.deep].sort().join() && under.length + d1.below.length > 0 && under.every((x) => d1.deep.includes(x.s)) && d1.below.every((x) => d1.deep.includes(x)) && d1.marks.every((m) => m.layer === 'underground' && d1.deep.includes(m.sector)),
    JSON.stringify({ day: dayDone, scanned, reach: d1.reach, under: under.map((x) => x.res + x.s), below: d1.below, marks: d1.marks.map((m) => m.symbol + m.sector) }),
  );
  await page.evaluate(() => {
    const g = window.__genesis.game;
    document.querySelector('.discovery')?.remove();
    // Closer, on the first named deposit.
    const m = window.__genesis.veinMarks()[0];
    g.unlock();
    if (m) g.camera.pan(innerWidth * 0.42 - m.x, 170 - m.y);
    g.camera.zoomAt(2.2, { x: innerWidth * 0.42, y: 170 });
  });
  await wait(page, 400);
  await shot('11-under-near');

  // ------------------------------------------------------------ the same picture after a reload
  const pic = () => page.evaluate(() => JSON.stringify(window.__genesis.game.hudUi.overlay.survey));
  const before = await pic();
  const same = await page.evaluate(() => {
    const g = window.__genesis.game;
    g.save();
    g.load();
    return true;
  });
  await wait(page, 700);
  check(`k21 (${n}): saving and loading gives the same deposits, shapes and depths`, same && before.length > 50 && (await pic()) === before);
}

/**
 * Real saves of older versions, opened the way a player does it: "Devam Et" on the main menu. Their worlds have another
 * number of bodies (so other ids) than the world the menu starts from. The old ground stays as it was, drawn the new way.
 */
async function legacy(browser, baseUrl, check) {
  for (const v of ['v1-f0', 'v8-f41-species', 'v11-f62-species', 'v14-k2-species']) {
    const ctx = await browser.newContext({ viewport: { width: 863, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      const text = await readFile(new URL(`../tests/fixtures/save-${v}.json`, import.meta.url), 'utf8');
      const old = JSON.parse(text).state;
      await page.goto(`${baseUrl}/`);
      await page.evaluate((t) => localStorage.setItem('genesis.save.quick', t), text);
      await page.reload();
      await page.tap('#menu [data-role="continue"]');
      await page.waitForFunction((t) => window.__genesis?.game?.state.tick > t, old.tick);
      const r = await page.evaluate(() => {
        const g = window.__genesis.game;
        g.setSpeed(0);
        const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
        const mine = body.sectors.find((q) => q.owner === g.player && q.buildings.mine) ?? body.sectors.find((q) => q.owner === g.player);
        const lock = g.lock?.bodyId;
        if (mine) g.focusSurface(body.id, mine.index, 0.35);
        return { player: g.player, schema: g.state.schema, geology: body.geology ?? null, lock, home: body.id, mine: mine?.index };
      });
      const lead = (old.states.find((s) => s.controller === 'human') ?? old.states[0]).id;
      check(`k21 (legacy ${v}): "Devam Et" opens the old world with its own player, home in view, old ground kept, no page errors`, r.player === lead && r.lock === r.home && r.schema === 23 && r.geology === null && errors.length === 0, JSON.stringify({ ...r, lead, errors: errors.slice(0, 1) }));
      if (v === 'v14-k2-species') {
        await wait(page, 500);
        await page.screenshot({ path: `${SHOTS}20-legacy-v14-normal.png` });
        await page.evaluate(() => window.__genesis.game.hudUi.setOverlay('survey', true));
        await wait(page, 500);
        await page.screenshot({ path: `${SHOTS}20-legacy-v14-mineral.png` });
        await page.evaluate(() => (window.__genesis.game.camera.zoom *= 0.2));
        await wait(page, 500);
        await page.screenshot({ path: `${SHOTS}20-legacy-v14-mineral-far.png` });
      }
    } catch (e) {
      check(`k21 (legacy ${v}): the run finishes`, false, `${String(e).slice(0, 300)} ${errors[0] ?? ''}`);
    }
    await ctx.close();
  }
}
