// KOMPLEKS-1.1 / TERRAIN-1 e2e: Normal/Gelişmiş/Mega complexes on real plateaus, a mountain that refuses them, the
// suggested place, and swimmers in the water: real taps in a Chromium emulation of an Android landscape phone
// (touch, DPR 2). A real Android device is NOT run here (KI-0001 / KI-0063).
// State edits (stated): `grant` adds the two size technologies, material and, where no own tile has the ground a check
// needs, the ownership of one nearby tile; every order goes through the real card, commands and session ticks.
import { mkdir } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/TERRAIN-1/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const CASES = [
  { name: 'land 863x360', id: 'land-863x360', viewport: { width: 863, height: 360 }, seed: 't11-ui' },
  { name: 'land 640x360', id: 'land-640x360', viewport: { width: 640, height: 360 }, seed: 't11-ui' },
  { name: 'subsea 863x360', id: 'subsea-863x360', viewport: { width: 863, height: 360 }, seed: 't11-sea', sea: true },
  { name: 'subsea 640x360', id: 'subsea-640x360', viewport: { width: 640, height: 360 }, seed: 't11-sea', sea: true },
];

async function start(page, baseUrl, c) {
  await page.goto(baseUrl);
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  if (c.sea) await page.getByRole('button', { name: /Sucul/ }).first().click();
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', c.seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await wait(page, 300);
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page);
}
const macro = (page, i) =>
  page.evaluate((i) => {
    const g = window.__genesis.game;
    const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId);
    return (b.sectors[i].macro ?? []).map((q) => ({ id: q.id, slot: q.slot, width: q.width, want: q.want, mods: q.modules.length }));
  }, i);
const ticks = (page, n) => page.evaluate((n) => { for (let k = 0; k < n; k++) window.__genesis.game.session.tick(); }, n);
const finish = (page, i) =>
  page.evaluate((i) => {
    const g = window.__genesis.game;
    const col = g.session.state.states.find((x) => x.id === g.player).life.colonies[0];
    let k = 0;
    for (; k < 40 * 1440 && col.orders.some((o) => o.sector === i && o.complex !== undefined); k++) g.session.tick();
    return Math.round(k / 60);
  }, i);
const card = (page) =>
  page.evaluate(() => {
    const c = document.getElementById('card');
    const r = c.getBoundingClientRect();
    const txt = (role) => c.querySelector(`[data-role="${role}"]`)?.textContent ?? '';
    return { inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, side: c.scrollWidth - c.clientWidth, slots: [...c.querySelectorAll('.tp-slot')].map((b) => ({ text: b.innerText.replace(/\n/g, ' '), locked: b.disabled })), ground: txt('tp-ground'), suggest: txt('tp-suggest'), why: txt('tp-why'), title: c.querySelector('.tp-placer .hint')?.textContent ?? '' };
  });
/** Radii (px from the planet's centre) of a unit's anchor, the solid ground and the visible top under it. */
const where = (page, id) => page.evaluate((id) => window.__genesis.unitScreen(id), id);

export async function runT11(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const c of CASES) {
    const ctx = await browser.newContext({ viewport: c.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await one(page, baseUrl, c, c.name, check);
    } catch (e) {
      check(`t11 (${c.name}): the run finishes`, false, String(e).slice(0, 400));
      await page.screenshot({ path: `${outDir}/t11-${c.id}-stopped.png` });
    }
    check(`t11 (${c.name}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}

async function one(page, baseUrl, c, n, check) {
  const T = (role) => page.locator(`#card [data-role="${role}"]`);
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  const focus = async (bodyId, i, share = 0.6) => {
    await page.evaluate(([b, i, sh]) => { const g = window.__genesis.game; g.selection = null; g.focusSurface(b, i, sh); }, [bodyId, i, share]);
    await wait(page, 350);
  };
  const tapGround = async (bodyId, i, frac, up = 0) => {
    // Pan first so that the point is clear of the bars and the card, as a player would.
    const p = await page.evaluate(([b, i, f, up]) => {
      const G = window.__genesis;
      G.game.unlock();
      const a = G.groundScreen(b, i, f, up);
      G.game.camera.pan(innerWidth * 0.36 - a.x, 170 - a.y);
      return G.groundScreen(b, i, f, up);
    }, [bodyId, i, frac, up]);
    await page.touchscreen.tap(p.x, p.y);
    await wait(page, 300);
  };
  await start(page, baseUrl, c);

  // ------------------------------------------------------------ swimmers: drawn, tapped and moved inside the water
  const scout = await page.evaluate(() => {
    const g = window.__genesis.game;
    const u = g.state.units.find((q) => q.owner === g.player && q.kind === 'scout');
    const n = g.state.bodies.find((b) => b.id === u.bodyId).sectors.length;
    return { id: u.id, bodyId: u.bodyId, sector: Math.floor(u.angle * n), n };
  });
  await focus(scout.bodyId, scout.sector);
  const w0 = await where(page, scout.id);
  const swimmers = await page.evaluate(() => window.__genesis.game.lastRenderStats.swimmers ?? 0);
  const inWater = (w) => (c.sea ? w.r > w.solid && w.r < w.top : w.r >= w.top - 0.5);
  check(`t11 (${n}): ${c.sea ? 'the scout and the people are drawn inside the water, between the seabed and the surface' : 'the scout of a land species stands on the ground, nobody is drawn as a swimmer'}`, inWater(w0) && (c.sea ? swimmers > 0 : swimmers === 0), JSON.stringify({ w0, swimmers }));
  // A real tap on the drawn scout; the first moves of the camera and a pinch keep it on the same place.
  await page.touchscreen.tap(w0.x, w0.y);
  await wait(page, 300);
  const sel = await page.evaluate(() => window.__genesis.game.selection);
  await shot('01-unit');
  check(`t11 (${n}): a real tap on the drawn scout selects a unit there`, sel?.kind === 'unit' || sel?.unitId !== undefined, JSON.stringify(sel));
  const sent = await page.evaluate((s) => {
    const g = window.__genesis.game;
    const u = g.session.state.units.find((q) => q.id === s.id);
    const b = g.session.state.bodies.find((q) => q.id === s.bodyId);
    const wet = (i) => b.sectors[(i + s.n) % s.n].elevationM < b.seaLevelM;
    const to = [2, -2, 3, -3, 1, -1].find((d) => [0, 1, 2, 3].filter((k) => k <= Math.abs(d)).every((k) => wet(s.sector + Math.sign(d) * k) === wet(s.sector)));
    if (to === undefined) return null;
    g.submit({ issuer: g.player, cmd: { type: 'moveUnit', unitId: u.id, targetAngle: ((s.sector + to + s.n) % s.n + 0.5) / s.n } });
    g.session.tick();
    return { to, status: g.session.state.units.find((q) => q.id === s.id).status };
  }, scout);
  const path = [];
  for (let k = 0; k < 6; k++) {
    await ticks(page, 45);
    await wait(page, 80);
    path.push(await where(page, scout.id));
  }
  // The world at 10x with the camera moving: still inside, at every drawn moment.
  await page.evaluate(() => window.__genesis.game.setSpeed(10));
  for (let k = 0; k < 4; k++) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.camera.zoomAt(k % 2 ? 0.7 : 1.35, { x: 400, y: 180 }); g.camera.pan(k % 2 ? 40 : -40, 6); }, k);
    await wait(page, 260);
    path.push(await where(page, scout.id));
  }
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  check(`t11 (${n}): on its way (45-tick steps, then 10x with zoom and pan) the scout stays ${c.sea ? 'inside the water' : 'on the ground'}`, sent !== null && sent.status === 'moving' && path.every(inWater), JSON.stringify({ sent, bad: path.filter((w) => !inWater(w)), n: path.length }));

  // ------------------------------------------------------------ Normal, Gelişmiş and Mega on valid ground
  await page.evaluate(() => {
    const g = window.__genesis.game;
    const st = g.session.state.states.find((x) => x.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'B_LOGISTICS', 'B_MATERIALS'])].sort();
    const col = st.life.colonies[0];
    window.__genesis.setStock(Object.fromEntries(['silicate', 'iron', 'copper', 'steel', 'wire', 'components', 'carbon'].map((m) => [m, Math.max(col.stock[m] ?? 0, 6000)])));
  });
  await ticks(page, 1);
  const done = [];
  for (const w of [1, 2, 3]) {
    const at = await page.evaluate((w) => window.__genesis.freePlace(w), w);
    if (!at) {
      done.push({ w, at });
      continue;
    }
    await focus(at.bodyId, at.sector);
    await tapGround(at.bodyId, at.sector, (at.slot + 0.5) / 3, -14);
    await page.locator(`#card [data-role="tp-build"][data-slot="${at.slot}"]`).tap();
    await wait(page, 250);
    await page.locator(`#card [data-role="tp-width"][data-width="${w}"]`).tap();
    await tapGround(at.bodyId, at.sector, (at.slot + 0.4) / 3, 6);
    const a = await card(page);
    const ghost = await page.evaluate(() => window.__genesis.game.lastRenderStats.ghost ?? 0);
    if (w === 3) await shot('02-mega-ghost');
    const before = (await macro(page, at.sector)).map((q) => q.id);
    const off = await T('tp-confirm').last().isDisabled();
    if (!off) await page.locator('#card button[data-role="tp-confirm"]').tap();
    await ticks(page, 1);
    const hours = await finish(page, at.sector);
    await wait(page, 300);
    const mine = (await macro(page, at.sector)).find((q) => !before.includes(q.id));
    done.push({ w, at, ghost, off, why: a.why, title: a.title, hours, mine });
    if (w === 3) {
      await focus(at.bodyId, at.sector);
      await shot('03-mega-built');
    }
  }
  check(`t11 (${n}): Normal, Gelişmiş and Mega are founded on valid ground by real taps: ghost, order, crews, standing complex of that width`, done.every((d) => d.at && d.ghost === 1 && d.mine?.width === d.w && d.mine.mods >= 1), JSON.stringify(done));

  // ------------------------------------------------------------ a mountain refuses, says why and names a place that will do
  const mt = await page.evaluate(() => {
    const g = window.__genesis.game;
    const s = g.session.state;
    const b = s.bodies.find((q) => q.id === s.homeBodyId);
    const own = b.sectors.filter((q) => q.owner === g.player && q.population > 0).map((q) => q.index);
    const n = b.sectors.length;
    const dist = (i) => Math.min(...own.map((k) => Math.min(Math.abs(k - i), n - Math.abs(k - i))));
    const sea = b.sectors[own[0]].elevationM < b.seaLevelM;
    const m = b.sectors.filter((q) => q.form === 3 && q.elevationM < b.seaLevelM === sea && !(q.macro ?? []).length && (q.owner === null || q.owner === g.player)).sort((x, y) => dist(x.index) - dist(y.index))[0];
    if (!m) return null;
    const given = m.owner !== g.player;
    m.owner = g.player;
    return { bodyId: b.id, i: m.index, given };
  });
  if (!mt) return check(`t11 (${n}): a mountain tile near the colony (setup)`, false);
  await ticks(page, 1);
  await focus(mt.bodyId, mt.i);
  await shot('04-mountain');
  await page.evaluate((m) => (window.__genesis.game.selection = { kind: 'sector', bodyId: m.bodyId, index: m.i }), mt);
  await wait(page, 300);
  const m0 = await card(page);
  await shot('05-mountain-card');
  check(`t11 (${n}): the card of a mountain locks all three places with the metres, names the landform and offers the nearest suitable place`, m0.slots.length === 3 && m0.slots.every((q) => q.locked && /engebeli \(\d+ m fark, en çok \d+ m\)/.test(q.text)) && /Arazi: (dağ|deniz sırtı)/.test(m0.ground) && /En yakın uygun yer: sektör \d+/.test(m0.suggest) && m0.inside && m0.side <= 1, JSON.stringify({ mt, m0 }));
  const fits = {};
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); }, k);
    await wait(page, 300);
    const q = await card(page);
    fits[k] = { inside: q.inside, side: q.side };
  }
  check(`t11 (${n}): the same card stays on screen without side scroll at HUD 70/100/120 %`, Object.values(fits).every((q) => q.inside && q.side <= 1), JSON.stringify(fits));
  await T('tp-suggest').tap();
  await wait(page, 500);
  const at = await page.evaluate(() => window.__genesis.game.hudUi.tile.placeTile);
  const okHere = !(await page.locator('#card button[data-role="tp-confirm"]').isDisabled());
  // Moving the ghost back onto the mountain with a tap: refused, and the command itself is refused too.
  await tapGround(mt.bodyId, mt.i, 0.5, 6);
  const onMt = await card(page);
  const offMt = await page.locator('#card button[data-role="tp-confirm"]').isDisabled();
  const cmd = await page.evaluate((m) => {
    const g = window.__genesis.game;
    const b = g.session.state.bodies.find((q) => q.id === m.bodyId);
    g.submit({ issuer: g.player, cmd: { type: 'complex', bodyId: m.bodyId, sector: m.i, op: 'found', slot: 1, width: 1, family: 'life', modules: [{ type: 'housing', tier: 's', n: 1 }] } });
    g.session.tick();
    return (b.sectors[m.i].macro ?? []).length;
  }, mt);
  await shot('06-mountain-refused');
  check(`t11 (${n}): the suggestion opens a place that can be ordered; the ghost tapped back onto the mountain is refused with the reason, and so is the command`, at && at.index !== mt.i && okHere && offMt && /engebeli/.test(onMt.why) && cmd === 0, JSON.stringify({ at, okHere, offMt, why: onMt.why, again: onMt.suggest, cmd }));
}
