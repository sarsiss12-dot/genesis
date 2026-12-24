// KOMPLEKS-1 e2e: the tile panel's macro slots, placing with real taps, modules, enlarging, cancel, demolition,
// on land and on the seabed, at 640x360 and 863x360 and HUD 70/100/120 %. Chromium emulation of an Android
// landscape phone (touch, DPR 2): a real Android device is NOT run here (KI-0001 / KI-0063).
// State edits (stated): where a check needs wider complexes or a full stock, `grant` adds the two technologies
// and materials; everything built after that goes through the real panel, commands and session ticks.
import { mkdir } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/KOMPLEKS-1/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const CASES = [
  { name: 'land 863x360', id: 'land-863x360', viewport: { width: 863, height: 360 }, seed: 'k1-ui' },
  { name: 'land 640x360', id: 'land-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-ui-b' },
  { name: 'subsea 863x360', id: 'subsea-863x360', viewport: { width: 863, height: 360 }, seed: 'k1-sea', sea: true },
  { name: 'subsea 640x360', id: 'subsea-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-sea', sea: true },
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
/** The colony and the complexes of a tile. */
const tile = (page, i) =>
  page.evaluate((i) => {
    const g = window.__genesis.game;
    const col = g.state.states.find((x) => x.id === g.player).life.colonies[0];
    const body = g.state.bodies.find((b) => b.id === col.bodyId);
    const sec = body.sectors[i];
    return {
      macro: (sec.macro ?? []).map((c) => ({ id: c.id, family: c.family, slot: c.slot, width: c.width, want: c.want, mods: c.modules.map((m) => `${m.type}${m.off ? '-' : ''}`) })),
      // LOJİSTİK-1: the material of an order lies at its site or on a load that is on its way there; what comes back is on loads until it lies in a store.
      orders: col.orders.filter((o) => o.sector === i).map((o) => ({ id: o.id, kind: o.kind, building: o.building, complex: o.complex, held: [o.held, ...(col.loads ?? []).filter((l) => l.order === o.id).map((l) => l.stock)].reduce((a, m) => a + Object.values(m).reduce((x, v) => x + v, 0), 0) })),
      stock: Object.fromEntries(Object.entries(col.stock).filter(([k]) => ['silicate', 'copper', 'steel', 'wire', 'components', 'iron'].includes(k))),
      solid: sec.elevationM >= body.seaLevelM,
      bodyId: body.id,
    };
  }, i);
const ticks = (page, n) =>
  page.evaluate((n) => {
    const s = window.__genesis.game.session;
    for (let k = 0; k < n; k++) s.tick();
  }, n);
/** Run the session until the tile has no more complex orders. */
const finish = (page, i, days = 40) =>
  page.evaluate(([i, days]) => {
    const g = window.__genesis.game;
    const col = g.session.state.states.find((x) => x.id === g.player).life.colonies[0];
    let k = 0;
    for (; k < days * 1440 && col.orders.some((o) => o.sector === i && o.complex !== undefined); k++) g.session.tick();
    return Math.round(k / 60);
  }, [i, days]);
/** The card as the player sees it. */
const card = (page) =>
  page.evaluate(() => {
    const c = document.getElementById('card');
    const r = c.getBoundingClientRect();
    const slots = [...c.querySelectorAll('.tp-slot')].map((b) => {
      const q = b.getBoundingClientRect();
      return { w: Math.round(q.width), text: b.innerText.replace(/\n/g, ' '), slot: Number(b.dataset.slot), full: b.classList.contains('tp-full'), locked: b.disabled };
    });
    const vis = (sel) => {
      const e = c.querySelector(sel);
      if (!e) return false;
      const q = e.getBoundingClientRect();
      const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return q.bottom <= innerHeight + 0.5 && q.right <= innerWidth + 0.5 && !!hit && (hit === e || e.contains(hit));
    };
    const txt = (role) => (c.querySelector(`[data-role="${role}"]`)?.innerText ?? '').replace(/\s+/g, ' ');
    return { box: [r.left, r.top, r.right, r.bottom].map(Math.round), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, hScroll: c.scrollWidth - c.clientWidth, slots, confirm: vis('button[data-role="tp-confirm"]'), cancel: vis('[data-role="tp-cancel"]'), cost: txt('tp-cost'), plan: txt('tp-plan'), why: txt('tp-why'), title: txt('tp-title'), head: txt('tp-head') };
  });
const rstats = (page) => page.evaluate(() => ({ ...window.__genesis.game.lastRenderStats }));

export async function runK1(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  // E2E_CASE=land-863 runs part of the cases (quick checks while working).
  for (const c of CASES.filter((q) => q.id.includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext({ viewport: c.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    const n = c.name;
    try {
      await one(page, baseUrl, c, n, check);
    } catch (e) {
      check(`k1 (${n}): the run finishes`, false, String(e).slice(0, 400));
      await page.screenshot({ path: `${outDir}/k1-${c.id}-stopped.png` });
    }
    check(`k1 (${n}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}

async function one(page, baseUrl, c, n, check) {
  const T = (role) => page.locator(`#card [data-role="${role}"]`);
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  /** A real tap on the drawn ground of a tile. */
  const tapGround = async (bodyId, i, frac, up = 0) => {
    const p = await page.evaluate(([b, i, f, up]) => window.__genesis.groundScreen(b, i, f, up), [bodyId, i, frac, up]);
    await page.touchscreen.tap(p.x, p.y);
    await wait(page, 300);
    return p;
  };
  await start(page, baseUrl, c);

  // Two neighbouring own tiles in depot reach with a complex and a free slot (B) or two (A).
  const pick = await page.evaluate((sea) => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    const used = (s) => (s.macro ?? []).reduce((a, q) => a + q.width, 0);
    const wet = (s) => s.elevationM < body.seaLevelM;
    const ok = (s) => s && s.owner === g.player && wet(s) === !!sea && used(s) + window.__genesis.freeSlots(body.id, s.index) === 3 && used(s) <= 1;
    const depots = body.sectors.filter((s) => s.owner === g.player && s.buildings.storage).map((s) => s.index);
    const n = body.sectors.length;
    const near = (i) => Math.min(...depots.map((d) => Math.min(Math.abs(d - i), n - Math.abs(d - i))));
    const list = body.sectors.filter((s) => ok(s) && ok(body.sectors[s.index + 1]) && used(s) + used(body.sectors[s.index + 1]) > 0).sort((a, b) => near(a.index) - near(b.index));
    const s = list[0];
    return s ? { bodyId: body.id, i: s.index, j: s.index + 1, n, near: near(s.index) } : { none: body.sectors.filter((s) => s.owner === g.player).map((s) => [s.index, wet(s), used(s)]) };
  }, c.sea);
  if (pick.none) return check(`k1 (${n}): two neighbouring own tiles with free slots (setup)`, false, JSON.stringify(pick));
  await page.evaluate((p) => window.__genesis.game.focusSurface(p.bodyId, p.i), pick);
  await wait(page, 300);

  // ------------------------------------------------------------ selecting the tile by a real tap: three slots
  await tapGround(pick.bodyId, pick.i, 0.5, -14);
  const sel = await page.evaluate(() => window.__genesis.game.selection);
  const c0 = await card(page);
  const t0 = await tile(page, pick.i);
  const span = c0.slots.reduce((a, s) => a + s.w, 0);
  check(
    `k1 (${n}): a tap on the ground opens the tile card with its three macro slots (free ones offer İnşa, a standing complex shows its modules); the card stays on screen without side scroll`,
    (sel?.index ?? sel?.sector) === pick.i && c0.slots.length === 3 && c0.slots.filter((s) => !s.full).every((s) => /İnşa/.test(s.text)) && c0.slots.filter((s) => s.full).length === t0.macro.length && c0.inside && c0.hScroll <= 1 && span > 0,
    JSON.stringify({ sel, slots: c0.slots, box: c0.box }),
  );

  // ------------------------------------------------------------ founding: ghost, moving it by taps, limits
  await T('tp-build').last().tap();
  await wait(page, 500);
  const st1 = await rstats(page);
  const c1 = await card(page);
  // The place follows a tap on the neighbour tile (also over a standing building).
  await tapGround(pick.bodyId, pick.j, 0.85, 6);
  const moved = await card(page);
  await tapGround(pick.bodyId, pick.i, 0.85, 6);
  const back = await card(page);
  const at = await page.evaluate(() => window.__genesis.game.hudUi.tile.placeTile);
  check(
    `k1 (${n}): İnşa draws the ghost over the real footprint; a real tap on the map moves the place to the tapped tile and slot and back`,
    st1.ghost === 1 && /yuva 3/.test(c1.title) && /yuva 3/.test(moved.title) && at?.index === pick.i && /yuva 3/.test(back.title),
    JSON.stringify({ ghost: st1.ghost, titles: [c1.title, moved.title, back.title], at }),
  );
  await T('tp-family').filter({ hasText: 'Lojistik' }).tap();
  await wait(page, 150);
  const plus = page.locator('#card .tp-mod[data-building="storage"] [data-role="tp-plus"]');
  const counts = [];
  for (let k = 0; k < 6 && (await plus.isEnabled()); k++) {
    await plus.tap();
    await wait(page, 80);
    counts.push(await page.locator('#card .tp-mod[data-building="storage"] [data-role="tp-count"]').textContent());
  }
  const c5 = await card(page);
  const widths = await page.evaluate(() => [...document.querySelectorAll('#card [data-role="tp-width"]')].map((b) => ({ w: b.dataset.width, off: b.disabled })));
  const lock = await page.evaluate(() => document.querySelector('#card [data-role="tp-width-why"]')?.textContent ?? '');
  check(
    `k1 (${n}): one slot takes five modules and not a sixth; wider sizes are locked with the research they need; cost, time, workers and places are listed`,
    counts.at(-1) === '5' && !(await plus.isEnabled()) && widths[0].off === false && widths[1].off && widths[2].off && /araştırma gerekli/.test(lock) && /\d/.test(c5.cost) && /\d sa.*süre/.test(c5.plan) && /5\/5 modül/.test(c5.plan),
    JSON.stringify({ counts, widths, lock, cost: c5.cost, plan: c5.plan, why: c5.why }),
  );
  await shot('01-ghost');

  // Back to one module, order it, cancel it: the held material returns, nothing is left on the tile.
  const minus = page.locator('#card .tp-mod[data-building="storage"] [data-role="tp-minus"]');
  for (let k = 0; k < 4; k++) await minus.tap();
  await wait(page, 100);
  const c2 = await card(page);
  await page.locator('#card button[data-role="tp-confirm"]').tap();
  await ticks(page, 1);
  await wait(page, 300);
  const t1 = await tile(page, pick.i);
  const mine = t1.macro.find((q) => !t0.macro.some((z) => z.id === q.id));
  const slots1 = (await card(page)).slots;
  const st2 = await rstats(page);
  check(
    `k1 (${n}): Onayla (in reach without scrolling) reserves the slot and orders hull + module with their material; the tile card and the map show the site`,
    c2.confirm && c2.cancel && mine?.width === 0 && t1.orders.length === t0.orders.length + 2 && t1.orders.some((o) => o.kind === 'hull' && o.held > 0) && slots1.some((s) => /kuruluyor/.test(s.text)) && st2.scaffolds >= 1 && !st2.ghost,
    JSON.stringify({ confirm: c2.confirm, mine, orders: t1.orders, slots: slots1.map((s) => s.text), scaffolds: st2.scaffolds, why: c2.why }),
  );
  if (!mine) return;
  await page.locator(`#card [data-role="tp-complex"][data-complex="${mine.id}"]`).tap();
  await wait(page, 200);
  await T('tp-order-cancel').first().tap();
  await ticks(page, 1);
  await wait(page, 300);
  const t2 = await tile(page, pick.i);
  check(
    `k1 (${n}): cancelling the hull from the card drops its waiting module, frees the slot and returns the material in full`,
    t2.macro.length === t0.macro.length && t2.orders.length === t0.orders.length && Object.entries(t0.stock).every(([k, v]) => Math.abs((t2.stock[k] ?? 0) - v) <= 60),
    JSON.stringify({ macro: t2.macro.length, orders: t2.orders.length, before: t0.stock, after: t2.stock }),
  );

  // ------------------------------------------------------------ the natural build: order again and let the crews finish it
  await T('tp-build').last().tap();
  await wait(page, 300);
  await T('tp-family').filter({ hasText: 'Lojistik' }).tap();
  await wait(page, 150);
  await page.locator('#card button[data-role="tp-confirm"]').tap();
  await ticks(page, 400);
  await wait(page, 300);
  await shot('02-site');
  const hours = await finish(page, pick.i);
  await wait(page, 300);
  const t3 = await tile(page, pick.i);
  const built = t3.macro.find((q) => !t0.macro.some((z) => z.id === q.id));
  check(`k1 (${n}): the start colony's own crews and stock finish the complex and its module (no state edit)`, built?.width === 1 && built.mods.length === 1 && t3.orders.length === 0, JSON.stringify({ hours, built, orders: t3.orders }));
  if (!built || built.width !== 1) return;

  // ------------------------------------------------------------ tap on the building itself, modules, enlarging
  await page.evaluate((p) => {
    const g = window.__genesis.game;
    g.selection = null;
    g.focusSurface(p.bodyId, p.i);
  }, pick);
  await wait(page, 300);
  await tapGround(pick.bodyId, pick.i, (built.slot + 0.5) / 3, 10);
  const sb = await page.evaluate(() => window.__genesis.game.selection);
  const cb = await card(page);
  check(`k1 (${n}): a tap on the drawn complex opens exactly that complex in the card (modules, staff, actions)`, sb?.kind === 'building' && sb.complex === built.id && /Lojistik/.test(cb.head) && cb.slots.some((q) => q.full && /1\/5/.test(q.text)), JSON.stringify({ sb, head: cb.head }));
  // Declared: technologies for the wider sizes and material for the rest of the run.
  await page.evaluate(() => {
    const g = window.__genesis.game;
    const st = g.session.state.states.find((x) => x.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'B_LOGISTICS', 'B_MATERIALS'])].sort();
    const col = st.life.colonies[0];
    window.__genesis.setStock(Object.fromEntries(['silicate', 'iron', 'copper', 'steel', 'wire', 'components', 'carbon', 'alloy'].filter((m) => m in col.stock || m !== 'alloy').map((m) => [m, Math.max(col.stock[m] ?? 0, 4000)])));
  });
  await ticks(page, 60);
  await wait(page, 300);
  await T('tp-add').tap();
  await wait(page, 200);
  const more = page.locator('#card .tp-mod[data-building="storage"] [data-role="tp-plus"]');
  for (let k = 0; k < 3; k++) await more.tap();
  await page.locator('#card button[data-role="tp-confirm"]').tap();
  await ticks(page, 1);
  await finish(page, pick.i);
  await wait(page, 300);
  const t4 = await tile(page, pick.i);
  const four = t4.macro.find((q) => q.id === built.id);
  check(`k1 (${n}): modules are added from the card (1 + 4 = 5) and finished by the crews; a full complex offers no sixth`, four?.mods.length === 5 && (await T('tp-add').isDisabled()), JSON.stringify({ four, why: await page.evaluate(() => document.querySelector('#card [data-role="tp-full-why"]')?.textContent) }));

  // Enlarge into the neighbouring slot when it is free, else prove the refusal.
  const taken = new Set(t4.macro.flatMap((q) => Array.from({ length: q.width }, (_, k) => q.slot + k)));
  const room = [four.slot - 1, four.slot + four.width].some((k) => k >= 0 && k < 3 && !taken.has(k));
  const others = t4.macro.length - 1;
  if (room) {
    await T('tp-grow').tap();
    await wait(page, 500);
    const gg = await rstats(page);
    await shot('03-grow');
    await page.locator('#card button[data-role="tp-confirm"]').tap();
    await ticks(page, 1);
    await finish(page, pick.i);
    await wait(page, 300);
    const t5 = await tile(page, pick.i);
    const big = t5.macro.find((q) => q.id === built.id);
    const cg = await card(page);
    const wide = cg.slots.find((s) => s.full && /\/10/.test(s.text));
    const one = cg.slots.find((s) => s !== wide);
    check(
      `k1 (${n}): Büyüt previews and builds the second slot; the tile shows one merged card (2 slots, 10 places) and one building`,
      gg.ghost === 1 && big?.width === 2 && big.mods.length === 5 && cg.slots.length === 2 && !!wide && !!one && wide.w > one.w * 1.8,
      JSON.stringify({ others, ghost: gg.ghost, big: big && { ...big, mods: big.mods.length }, slots: cg.slots }),
    );
  } else check(`k1 (${n}): Büyüt is refused with a reason when no neighbouring slot is free`, await T('tp-grow').isDisabled(), JSON.stringify(t4.macro.map((q) => [q.slot, q.width])));
  await shot('04-complex');

  // ------------------------------------------------------------ module and complex demolition: two steps
  await T('fold-modules').tap();
  await wait(page, 150);
  await T('tp-remove').first().tap();
  await wait(page, 150);
  await T('tp-remove-confirm').first().tap();
  await ticks(page, 1);
  await finish(page, pick.i);
  await wait(page, 300);
  const t6 = await tile(page, pick.i);
  await T('card-complex-demolish').tap();
  await wait(page, 150);
  const info = await page.evaluate(() => document.querySelector('#card [data-role="card-complex-demolish-info"]')?.textContent ?? '');
  await T('card-complex-demolish-confirm').tap();
  await ticks(page, 1);
  await finish(page, pick.i);
  await wait(page, 300);
  const t7 = await tile(page, pick.i);
  check(
    `k1 (${n}): one module is taken out (two taps, 5 → 4), then the whole complex (two taps); its slots are free again`,
    t6.macro.find((q) => q.id === built.id)?.mods.length === 4 && /4 modül yıkılır/.test(info) && !t7.macro.some((q) => q.id === built.id),
    JSON.stringify({ after: t6.macro.find((q) => q.id === built.id)?.mods.length, info, macro: t7.macro }),
  );

  // ------------------------------------------------------------ a mega complex on an empty tile, if there is one in reach
  const empty = await page.evaluate((sea) => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    const n = body.sectors.length;
    const depots = body.sectors.filter((s) => s.owner === g.player && s.buildings.storage).map((s) => s.index);
    const near = (i) => Math.min(...depots.map((d) => Math.min(Math.abs(d - i), n - Math.abs(d - i))));
    const s = body.sectors.filter((s) => s.owner === g.player && !s.macro?.length && window.__genesis.freeSlots(body.id, s.index) === 3 && s.elevationM < body.seaLevelM === !!sea).sort((a, b) => near(a.index) - near(b.index))[0];
    if (!s) return null;
    g.selection = { kind: 'sector', bodyId: body.id, index: s.index };
    g.focusSurface(body.id, s.index);
    return s.index;
  }, c.sea);
  if (empty !== null) {
    await wait(page, 300);
    const free = await T('tp-build').count();
    await page.locator('#card [data-role="tp-build"]:not([disabled])').first().tap();
    await wait(page, 200);
    await T('tp-family').filter({ hasText: 'Lojistik' }).tap();
    await T('tp-width').nth(2).tap();
    await wait(page, 400);
    const cm = await card(page);
    const gm = await rstats(page);
    await shot('05-mega-ghost');
    const can = await page.locator('#card button[data-role="tp-confirm"]').isEnabled();
    let mega = null;
    if (can) {
      await page.locator('#card button[data-role="tp-confirm"]').tap();
      await ticks(page, 1);
      await finish(page, empty, 60);
      await wait(page, 300);
      mega = (await tile(page, empty)).macro[0];
      await page.evaluate(([i]) => {
        const g = window.__genesis.game;
        g.focusSurface(g.state.homeBodyId, i, 0.6);
      }, [empty]);
      await wait(page, 300);
      await shot('06-mega');
    }
    // Without a usable triple or a depot in reach the panel must say why (still a pass: the rule, not the build).
    check(`k1 (${n}): Mega (3 slots, 15 places) ghost covers the tile and is built as one complex, or the card says why this tile cannot take it`, gm.ghost === 1 && (can ? mega?.width === 3 : cm.why.length > 0), JSON.stringify({ tile: empty, free, can, plan: cm.plan, why: cm.why, mega }));
  }

  // ------------------------------------------------------------ HUD 70 / 100 / 120 %: the placer stays usable
  await page.evaluate((p) => {
    const g = window.__genesis.game;
    const secs = g.state.bodies.find((b) => b.id === p.bodyId).sectors;
    g.selection = { kind: 'sector', bodyId: p.bodyId, index: window.__genesis.freeSlots(p.bodyId, secs[p.i].index) > 0 ? p.i : p.j };
  }, pick);
  await wait(page, 300);
  const cdp = await page.context().newCDPSession(page);
  const scales = {};
  for (const k of [70, 100, 120]) {
    await page.evaluate((k) => {
      const g = window.__genesis.game;
      g.settings.hudScale = k;
      g.applyHudSettings();
    }, k);
    await wait(page, 350);
    await page.locator('#card [data-role="tp-build"]:not([disabled])').first().tap();
    await wait(page, 300);
    const a = await card(page);
    const z = await page.evaluate(() => document.documentElement.style.getPropertyValue('--hud-z'));
    // The card stays below the top bar, and every resource value stays inside its own button.
    const bar = await page.evaluate(() => {
      const r = (e) => e.getBoundingClientRect();
      const under = r(document.getElementById('card')).top - r(document.querySelector('.topbar')).bottom;
      const spill = [...document.querySelectorAll('.topbar .res')].filter((b) => [...b.children].some((c) => r(c).width && (r(c).left < r(b).left - 0.5 || r(c).right > r(b).right + 0.5))).map((b) => b.textContent);
      return { under: Math.round(under), spill };
    });
    const box = await page.locator('#card').boundingBox();
    const cam = await page.evaluate(() => window.__genesis.game.camera.zoom);
    // Drag the list inside the card with a finger: the card scrolls, the map does not move.
    await page.evaluate(() => (document.getElementById('card').scrollTop = 0));
    const x = box.x + box.width * 0.5;
    const y = box.y + box.height * 0.55;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let q = 1; q <= 8; q++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - q * 10 }] });
      await wait(page, 16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(page, 350);
    const s = await page.evaluate(() => ({ top: document.getElementById('card').scrollTop, max: document.getElementById('card').scrollHeight - document.getElementById('card').clientHeight, cam: window.__genesis.game.camera.zoom, open: window.__genesis.game.hudUi.tile.placing }));
    // The list keeps its place while the world runs at 10x.
    await page.evaluate(() => window.__genesis.game.setSpeed(10));
    await wait(page, 700);
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    const s2 = await page.evaluate(() => document.getElementById('card').scrollTop);
    scales[k] = { z, ...bar, inside: a.inside, h: a.hScroll, confirm: a.confirm, cancel: a.cancel, scrolled: s.top, max: s.max, keep: s2, sameCam: s.cam === cam, open: s.open };
    if (k !== 100) await shot(`07-hud${k}`);
    await T('tp-cancel').tap();
    await wait(page, 150);
  }
  check(
    `k1 (${n}): at HUD 70/100/120 % the placer stays on screen below the top bar without side scroll, resource values stay in their buttons, Onayla/Vazgeç are reachable, a finger drag scrolls the card (not the map) and 10x play keeps the place`,
    [70, 100, 120].every((k) => scales[k].z === String(k / 100) && scales[k].inside && scales[k].under >= 0 && !scales[k].spill.length && scales[k].h <= 1 && scales[k].confirm && scales[k].cancel && (scales[k].max < 4 || scales[k].scrolled > 20) && Math.abs(scales[k].keep - scales[k].scrolled) <= 2 && scales[k].sameCam && scales[k].open),
    JSON.stringify(scales),
  );
  // The general list of every complex opens one in the tile card.
  await page.evaluate(() => {
    const g = window.__genesis.game;
    g.settings.hudScale = 100;
    g.applyHudSettings();
  });
  await page.locator('[data-role="economy-toggle"]').tap();
  await page.locator('#economy-panel [data-tab="queue"]').tap();
  await wait(page, 200);
  const row = page.locator('#economy-panel [data-role="ep-cxlist"] button').first();
  const id = Number(await row.getAttribute('data-complex'));
  await row.tap();
  await wait(page, 300);
  const open = await page.evaluate(() => ({ sel: window.__genesis.game.selection, det: document.querySelector('#card [data-role="tp-detail"]')?.dataset.complex }));
  check(`k1 (${n}): the queue tab lists the colony's complexes; a row opens that complex in the tile card`, open.sel?.complex === id && Number(open.det) === id, JSON.stringify({ id, open }));
}
