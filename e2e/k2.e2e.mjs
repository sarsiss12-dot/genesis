// KOMPLEKS-2 e2e: explore -> analyse -> discovery -> outpost -> mine complex -> refinery as a player does it, on land
// and under water, at 640x360 and 863x360 and HUD 70/100/120 %. Every order is a real tap (touch, DPR 2, Chromium
// emulation of an Android landscape phone). A real Android device is NOT run here (KI-0001 / KI-0063).
// Nothing is injected: start stock, start technologies and the colony's own crews. Time is advanced with the session's
// own ticks (the clock button only sets how many of them run per second).
import { mkdir } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/KOMPLEKS-2/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const CASES = [
  { name: 'land 863x360', id: 'land-863x360', viewport: { width: 863, height: 360 }, seed: 'k1-flow' },
  { name: 'land 640x360', id: 'land-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-flow' },
  { name: 'subsea 863x360', id: 'subsea-863x360', viewport: { width: 863, height: 360 }, seed: 'k1-flow', sea: true },
  { name: 'subsea 640x360', id: 'subsea-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-flow', sea: true },
];

export async function runK2(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  // E2E_CASE=land-863 runs part of the cases (quick checks while working).
  for (const c of CASES.filter((q) => q.id.includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext({ viewport: c.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await one(page, baseUrl, c, c.name, check);
    } catch (e) {
      check(`k2 (${c.name}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/k2-${c.id}-stopped.png` });
    }
    check(`k2 (${c.name}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}

/** What the player's state knows, owns and has (read only). */
const look = (page) =>
  page.evaluate(() => {
    const g = window.__genesis.game;
    const s = g.state;
    const st = s.states.find((x) => x.id === g.player);
    const col = st.life.colonies[0];
    const body = s.bodies.find((b) => b.id === s.homeBodyId);
    const k = String(body.id);
    const sv = g.hudUi.overlay?.survey ?? [];
    return {
      hour: Math.floor(s.tick / 60),
      known: st.known[k].length,
      assayed: [...st.assayed[k]],
      found: Object.fromEntries(Object.entries(st.found ?? {}).map(([r, f]) => [r, Math.floor(f.tick / 60)])),
      shown: g.discovery.shown,
      own: body.sectors.filter((q) => q.owner === g.player).map((q) => q.index),
      n: body.sectors.length,
      signals: sv.filter((x) => x.signal > 0 && x.material === null).length,
      named: sv.filter((x) => x.items.length).map((x) => x.sector),
      // LOJİSTİK-1: the material of an order lies at its site or on a load that is on its way there; what comes back is on loads until it lies in a store.
      orders: col.orders.map((o) => ({ id: o.id, kind: o.kind, sector: o.sector, held: [o.held, ...(col.loads ?? []).filter((l) => l.order === o.id).map((l) => l.stock)].reduce((a, m) => a + Object.values(m).reduce((x, v) => x + v, 0), 0) })),
      stock: (col.loads ?? []).filter((l) => l.order === undefined && l.vo === undefined).reduce((a, l) => { for (const [m, v] of Object.entries(l.stock)) a[m] = (a[m] ?? 0) + v; return a; }, { ...col.stock }),
      gross: { ...col.gross },
      bodyId: body.id,
      done: st.research.done.length,
    };
  });
/** Session ticks, a slice per frame so that the page draws in between; stops when `until` (a page function body) holds. */
async function run(page, hours, until = '') {
  for (let h = 0; h < hours; h += 6) {
    const stop = await page.evaluate(([until, k]) => {
      const g = window.__genesis.game;
      for (let q = 0; q < k * 60; q++) g.session.tick();
      return until ? !!new Function('g', until)(g) : false;
    }, [until, Math.min(6, hours - h)]);
    await wait(page, 30);
    if (stop) return true;
  }
  return false;
}

async function one(page, baseUrl, c, n, check) {
  const T = (role) => page.locator(`#card [data-role="${role}"]`);
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${c.id}.png` });
  const text = (role) => page.evaluate((r) => (document.querySelector(`#card [data-role="${r}"]`)?.innerText ?? '').replace(/\s+/g, ' ').trim(), role);
  const focus = async (i, share = 0.6) => {
    await page.evaluate(([i, sh]) => {
      const g = window.__genesis.game;
      g.selection = null;
      g.focusSurface(g.state.homeBodyId, i, sh);
    }, [i, share]);
    await wait(page, 350);
  };
  /** A real tap on the drawn ground of a tile (panned clear of the bars first, as a player would; beside a team that stands there). */
  const tapGround = async (i, frac = 0.5, up = 0) => {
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
  };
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
  await wait(page, 400);

  // ------------------------------------------------------------ the start: hatched signals, nothing named before analysis
  const s0 = await look(page);
  await focus(s0.assayed[0], 0.35);
  await shot('01-start');
  check(
    `k2 (${n}): the known ground starts as hatched "?" signals; elements are named only on analysed tiles, and no notice is shown for what was known from the start`,
    s0.signals > 0 && s0.named.length > 0 && s0.named.every((i) => s0.assayed.includes(i)) && s0.shown === 0,
    JSON.stringify({ signals: s0.signals, named: s0.named, assayed: s0.assayed, shown: s0.shown }),
  );

  // ------------------------------------------------------------ exploration: one tap in the unit drawer
  await page.locator('[data-role="units-tab"]').tap();
  await wait(page, 300);
  const autoText = await page.locator('#card [data-role="ud-auto"]').first().innerText();
  await page.locator('#card [data-role="ud-auto"]').first().tap();
  await run(page, 1);
  const sent = await page.evaluate(() => {
    const g = window.__genesis.game;
    const u = g.state.units.find((q) => q.owner === g.player && q.explore);
    return u ? { id: u.id, kind: u.kind, status: u.status, kmh: Math.round(u.speed * 60 * 2 * Math.PI * g.state.bodies.find((b) => b.id === u.bodyId).radiusKm) } : null;
  });
  await shot('02-auto-explore');
  await page.locator('[data-role="units-tab"]').tap();
  check(`k2 (${n}): one tap on "Otomatik keşif" sends the team on its own way to unknown ground`, /→ s\d+/.test(autoText) && !!sent, JSON.stringify({ autoText, sent }));

  // ------------------------------------------------------------ analysis: the first new element and its notice, once
  const before = Object.keys(s0.found);
  const hit = await run(page, 24 * 12, `const st=g.state.states.find(x=>x.id===g.player);return Object.keys(st.found??{}).length>${before.length}`);
  await wait(page, 500);
  const note = await page.evaluate(() => {
    const e = document.querySelector('.discovery');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { text: e.innerText.replace(/\s+/g, ' '), tiles: [...e.querySelectorAll('.el-tile')].map((q) => [q.textContent, getComputedStyle(q).getPropertyValue('--el').trim()]), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
  });
  await shot('03-discovery');
  const s1 = await look(page);
  const fresh = Object.keys(s1.found).filter((r) => !before.includes(r));
  check(
    `k2 (${n}): the first analysis of a new element shows its own card (square symbol in the element's colour, name, place) inside the screen`,
    hit && !!note && note.inside && note.tiles.length >= 1 && /KEŞFEDİLDİ/.test(note.text) && s1.shown === 1,
    JSON.stringify({ hour: s1.hour, fresh, note, shown: s1.shown }),
  );
  // "Yatağa git" is a real button; afterwards the tile is coloured and labelled instead of hatched.
  if (note) {
    await page.locator('.discovery [data-role="discovery-go"]').tap();
    await wait(page, 500);
  }
  const at = await page.evaluate(() => {
    const g = window.__genesis.game;
    const f = Object.values(g.state.states.find((x) => x.id === g.player).found).sort((a, b) => b.tick - a.tick)[0];
    const sv = (g.hudUi.overlay?.survey ?? []).find((x) => x.sector === f.sector && x.layer === f.layer);
    return { find: f.sector, sel: g.selection?.index, items: sv?.items.map((x) => x.res), signal: sv?.signal };
  });
  await shot('04-named');
  check(`k2 (${n}): "Yatağa git" opens that tile; its veins are named and coloured now, no longer hatched`, at.sel === at.find && at.signal === 0 && fresh.some((r) => at.items?.includes(r)), JSON.stringify(at));
  // The same element never announces itself again: two more days of analyses.
  await run(page, 48);
  await wait(page, 300);
  const s2 = await look(page);
  const groups = new Set(Object.entries(s2.found).filter(([r]) => !before.includes(r)).map(([, h]) => h)).size;
  check(`k2 (${n}): two days and ${s2.assayed.length - s1.assayed.length} analyses later there was one card per find and none twice`, s2.assayed.length > s1.assayed.length && s2.shown <= groups && s2.known > s0.known, JSON.stringify({ shown: s2.shown, found: s2.found, known: [s0.known, s2.known], assayed: [s0.assayed.length, s2.assayed.length] }));

  // ------------------------------------------------------------ an outpost on the neighbour tile
  // The tile is found by reading the card of the free tiles around the land; far and unknown tiles must refuse.
  const offers = await page.evaluate(async () => {
    const g = window.__genesis.game;
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    const N = body.sectors.length;
    const out = [];
    for (const q of body.sectors) {
      if (q.owner !== null) continue;
      g.selection = { kind: 'sector', bodyId: body.id, index: q.index };
      for (let k = 0; k < 40 && !(document.querySelector('#card .card-head strong')?.textContent ?? '').endsWith(` s${q.index}`); k++) await new Promise((r) => requestAnimationFrame(r));
      const b = document.querySelector('#card [data-role="claim-go"]');
      out.push({ i: q.index, side: [1, N - 1].some((k) => body.sectors[(q.index + k) % N].owner === g.player), go: b ? !b.disabled : null, why: document.querySelector('#card [data-role="claim-info"]')?.textContent ?? '', slots: document.querySelectorAll('#card .tp-slot').length });
    }
    g.selection = null;
    return out;
  });
  const can = offers.filter((o) => o.go);
  check(
    `k2 (${n}): only known tiles beside the own land offer an outpost; every other one gives its reason or no offer, and no foreign ground offers building`,
    can.length > 0 && can.every((o) => o.side) && offers.filter((o) => o.go === false).every((o) => o.why.length > 5) && offers.every((o) => o.slots === 0),
    JSON.stringify({ can: can.map((o) => o.i), refused: offers.filter((o) => o.go === false).slice(0, 3), none: offers.filter((o) => o.go === null).length }),
  );
  if (!can.length) return;
  // Prefer a tile whose ground is already analysed (it can be mined at once).
  const goal = (can.find((o) => s2.assayed.includes(o.i)) ?? can[0]).i;
  await focus(goal, 0.5);
  await tapGround(goal);
  const info = await text('claim-info');
  await shot('05-claim-offer');
  await T('claim-go').tap();
  await run(page, 1);
  await wait(page, 300);
  const s3 = await look(page);
  const job = s3.orders.find((o) => o.kind === 'claim');
  const running = await text('card-claim');
  // Cancel and order again: unused material returns in full.
  await T('claim-cancel').tap();
  await run(page, 1);
  await wait(page, 300);
  const s4 = await look(page);
  check(`k2 (${n}): a tap on the tile and on "Karakol kur" orders the outpost with its material; cancelling returns it`, !!job && job.held > 0 && /Karakol/.test(running) && !s4.orders.some((o) => o.kind === 'claim') && s4.stock.silicate >= s2.stock.silicate - 5 && !s4.own.includes(goal), JSON.stringify({ goal, info, job, running, silicate: [s2.stock.silicate, s3.stock.silicate, s4.stock.silicate] }));
  await T('claim-go').tap();
  await run(page, 2);
  await shot('06-claim-running');
  const won = await run(page, 24 * 8, `return g.state.bodies.find(b=>b.id===g.state.homeBodyId).sectors[${goal}].owner===g.player`);
  await focus(goal, 0.5);
  await tapGround(goal);
  await wait(page, 300);
  const s5 = await look(page);
  const outposts = await page.evaluate(() => window.__genesis.game.lastRenderStats.outposts ?? 0);
  const slotsNow = await page.evaluate(() => [...document.querySelectorAll('#card .tp-slot')].map((b) => ({ t: b.innerText.replace(/\n/g, ' '), off: b.disabled })));
  await shot('07-claimed');
  check(`k2 (${n}): the finished outpost makes the tile own land (drawn as an outpost); its card has the three building places now`, won && s5.own.includes(goal) && s5.own.length === s0.own.length + 1 && outposts >= 1 && slotsNow.length === 3, JSON.stringify({ hour: s5.hour, own: [s0.own.length, s5.own.length], outposts, slotsNow }));

  // ------------------------------------------------------------ a mine complex on analysed own ground, by the panel
  // The newly won tile if a place and a deposit are there, else the nearest own tile with both (read from the card).
  const siteOf = async (i, family = 'mine') => {
    await page.evaluate((i) => {
      const g = window.__genesis.game;
      g.selection = { kind: 'sector', bodyId: g.state.homeBodyId, index: i };
    }, i);
    await page.waitForFunction((i) => (document.querySelector('#card .card-head strong')?.textContent ?? '').endsWith(` s${i}`), i);
    const b = page.locator('#card [data-role="tp-build"]:not([disabled])').first();
    if (!(await b.count())) return null;
    await b.tap();
    const fam = page.locator(`#card [data-role="tp-family"][data-family="${family}"]`);
    if (await fam.isDisabled()) {
      const why = await fam.getAttribute('title');
      await T('tp-cancel').tap();
      return { ok: false, why };
    }
    await fam.tap();
    await wait(page, 120);
    const r = await page.evaluate(() => ({ ok: !document.querySelector('#card button[data-role="tp-confirm"]').disabled, why: document.querySelector('#card [data-role="tp-why"]')?.textContent ?? '', ore: document.querySelector('#card [data-role="tp-ore"]')?.textContent ?? '', gain: document.querySelector('#card .tp-mod[data-building="mine"] [data-role="tp-gain"]')?.textContent ?? '' }));
    await T('tp-cancel').tap();
    return r;
  };
  // The team goes on analysing own ground by itself: wait until an analysed tile (or its neighbour) has a free place.
  await run(page, 24 * 25, `const b=g.state.bodies.find(q=>q.id===g.state.homeBodyId),a=g.state.states.find(x=>x.id===g.player).assayed[b.id],n=b.sectors.length;return b.sectors.some(q=>q.owner===g.player&&window.__genesis.freeSlots(b.id,q.index)>0&&[0,1,n-1].some(k=>a.includes((q.index+k)%n)&&b.sectors[(q.index+k)%n].owner===g.player))`);
  const s5b = await look(page);
  const ready = await page.evaluate(() => { const g = window.__genesis.game; const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId); return b.sectors.filter((q) => q.owner === g.player && window.__genesis.freeSlots(b.id, q.index) > 0).map((q) => q.index); });
  const near = ready.filter((i) => [0, 1, s5.n - 1].some((k) => s5b.assayed.includes((i + k) % s5.n))).sort((a, b) => Number(b === goal) - Number(a === goal) || Math.abs(a - goal) - Math.abs(b - goal));
  let site = null;
  const tried = [];
  for (const i of near) {
    const r = await siteOf(i);
    tried.push([i, r?.ok ?? null, r?.why || r?.ore || 'yuva yok']);
    // KOMPLEKS-2.1: most ground is empty now; like a player, read on the card what a mine here would reach.
    if (r?.ok && r.ore.startsWith('Erişimde:')) {
      site = i;
      break;
    }
  }
  check(`k2 (${n}): the panel accepts a mine complex on own analysed ground with the colony's own stock`, site !== null, JSON.stringify({ goal, site, hour: s5b.hour, tried: tried.slice(0, 6) }));
  check(`k2 (${n}): the card says what a mine would reach, or warns that nothing analysed is in reach`, tried.every(([, ok, why]) => (ok ? /^Erişimde/.test(why) : why.length > 0)) && tried.at(-1)[2].startsWith('Erişimde:'), JSON.stringify(tried.slice(0, 6)));
  if (site === null) return;
  await focus(site, 0.6);
  await tapGround(site);
  await page.locator('#card [data-role="tp-build"]:not([disabled])').first().tap();
  await wait(page, 200);
  await page.locator('#card [data-role="tp-family"][data-family="mine"]').tap();
  await wait(page, 300);
  const pick = await page.evaluate(() => {
    const m = document.querySelector('#card .tp-mod[data-building="mine"]');
    const r = m.getBoundingClientRect();
    return { text: m.innerText.replace(/\s+/g, ' '), art: !!m.querySelector('.tp-img'), top: Math.round(r.top), seen: r.top < document.querySelector('#card .tp-confirm').getBoundingClientRect().top };
  });
  const cost = [await text('tp-cost'), await text('tp-plan'), await text('tp-total')];
  await shot('08-build-panel');
  check(`k2 (${n}): the build panel shows the function at a glance: art, what it does and its real output without scrolling; cost, time, workers and power below`, pick.art && pick.seen && /element çıkarır/.test(pick.text) && /t\/sa/.test(pick.text) && /\d/.test(cost[0]) && /sa.*süre/.test(cost[1]) && /kW/.test(cost[1]) && /t\/sa/.test(cost[2]), JSON.stringify({ pick, cost }));
  const ids0 = await page.evaluate((i) => (window.__genesis.game.state.bodies.find((b) => b.id === window.__genesis.game.state.homeBodyId).sectors[i].macro ?? []).map((q) => q.id), site);
  await page.locator('#card button[data-role="tp-confirm"]').tap();
  await run(page, 1);
  const built = await run(page, 24 * 12, `const q=g.state.bodies.find(b=>b.id===g.state.homeBodyId).sectors[${site}];return (q.macro??[]).some(c=>!${JSON.stringify(ids0)}.includes(c.id)&&c.width>0&&c.modules.length>0)`);
  const cx = await page.evaluate(([i, old]) => {
    const g = window.__genesis.game;
    const q = (g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors[i].macro ?? []).find((x) => !old.includes(x.id));
    return q ? { id: q.id, slot: q.slot, width: q.width } : null;
  }, [site, ids0]);
  if (!built || !cx) return check(`k2 (${n}): the mine complex is finished by the colony's crews`, false, JSON.stringify({ site, cx }));

  // ------------------------------------------------------------ the target: a tap on an element tile, real output, stock
  await focus(site, 0.6);
  await tapGround(site, (cx.slot + 0.5) / 3, 10);
  await run(page, 2);
  await wait(page, 300);
  const list = await page.evaluate(() => [...document.querySelectorAll('#card [data-role="mine-pick"]')].map((b) => ({ res: b.dataset.res, off: b.disabled, text: b.innerText.replace(/\s+/g, ' ') })));
  const what = { head: await text('tp-head'), fx: await text('tp-fx') };
  const fx = await page.evaluate(() => document.querySelectorAll('#card [data-role="tp-fx"] .fx-tile').length);
  await shot('09-mine-auto');
  const free = list.filter((x) => !x.off);
  check(`k2 (${n}): a tap on the finished building opens it: state, two to four numbers, and its reachable elements as square tiles with their tonnes`, /Maden/.test(what.head) && fx >= 2 && fx <= 4 && free.length > 0 && free.every((x) => /\d/.test(x.text)), JSON.stringify({ what, list }));
  if (!free.length) return;
  // Like a player: an element whose store is already full is dug no further (the card says so), so take the next one.
  let want = null;
  const full = [];
  for (const { res } of [...free].reverse()) {
    want = res;
    await page.locator(`#card [data-role="mine-pick"][data-res="${want}"]`).tap();
    await run(page, 1);
    await wait(page, 300);
    if (!/stok doldu/.test(await text('mine-why'))) break;
    full.push(res);
  }
  const a = await look(page);
  const dug = await page.evaluate(([i, id, res]) => {
    const g = window.__genesis.game;
    const col = g.state.states.find((x) => x.id === g.player).life.colonies[0];
    const body = g.state.bodies.find((b) => b.id === g.state.homeBodyId);
    const ground = () => body.sectors.reduce((s, q) => s + (q.surface[res] ?? 0), 0);
    const t = body.sectors[i].macro.find((x) => x.id === id).target;
    const g0 = ground();
    const m0 = col.gross.mined;
    let k = 0;
    // Until the first hour the player's element really comes out (staff and power are the colony's own).
    for (; k < 24 && ground() === g0; k++) for (let q = 0; q < 60; q++) g.session.tick();
    return { target: t, hours: k, ground: g0 - ground(), mined: col.gross.mined - m0, depletion: g.state.config.depletion };
  }, [site, cx.id, want]);
  await wait(page, 400);
  const real = { text: await text('mine-real'), name: await text('mine-name'), info: await text('mine-info'), why: await text('mine-why') };
  await shot('10-mine-target');
  check(`k2 (${n}): a tap on an element makes it the one target; the card tells the last hour's real tonnes from the reserve and the most it can dig`, dug.target?.res === want && dug.ground > 0 && dug.mined >= dug.ground && /[1-9]\d* t\/sa/.test(real.text) && /kalan/.test(real.info), JSON.stringify({ want, full, dug, real, a: a.hour }));

  // ------------------------------------------------------------ a refinery module in the colony's own industry complex
  const ind = await page.evaluate(() => {
    const g = window.__genesis.game;
    const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId);
    for (const q of b.sectors) for (const x of q.owner === g.player ? (q.macro ?? []) : []) if (x.family === 'industry' && x.width > 0 && x.modules.length < x.width * 5) return { sector: q.index, id: x.id, slot: x.slot };
    return null;
  });
  let plant = null;
  let why = 'endüstri kompleksi yok';
  if (ind) {
    await focus(ind.sector, 0.6);
    await tapGround(ind.sector, (ind.slot + 0.5) / 3, 10);
    // A team may stand right on the complex: the tap then lands beside it, and the card's own button opens the complex.
    if ((await page.evaluate(() => window.__genesis.game.selection?.complex)) !== ind.id) await page.locator(`#card [data-role="tp-complex"][data-complex="${ind.id}"]`).tap();
    await wait(page, 200);
    await T('tp-add').tap();
    await wait(page, 300);
    why = await text('tp-why');
    await shot('11-refinery-module');
    if (await page.locator('#card button[data-role="tp-confirm"]').isEnabled()) {
      plant = ind.sector;
      await page.locator('#card button[data-role="tp-confirm"]').tap();
      await run(page, 24 * 20, `const st=g.state.states.find(x=>x.id===g.player);return (st.life.colonies[0].gross.refined??0)>0`);
    }
  }
  await wait(page, 300);
  const s6 = await look(page);
  const refinery = await page.evaluate((i) => (i === null ? 0 : (window.__genesis.game.state.bodies.find((b) => b.id === window.__genesis.game.state.homeBodyId).sectors[i].buildings.refinery ?? 0)), plant);
  await shot('12-refinery');
  check(`k2 (${n}): a refinery module added to the industry complex turns the dug ore into metal; the whole chain ran on start stock and start technology`, plant !== null && refinery > 0 && s6.gross.mined > 0 && s6.gross.refined > 0 && s6.done === s0.done, JSON.stringify({ plant, refinery, hour: s6.hour, gross: s6.gross, tech: [s0.done, s6.done], why: plant === null ? why : undefined }));
  await focus(site, 0.6);
  await tapGround(site, (cx.slot + 0.5) / 3, 10);

  // ------------------------------------------------------------ the panel in play: sections, scroll, HUD scales, map gestures
  await T('fold-complex').tap();
  await wait(page, 200);
  const open = await page.evaluate(() => {
    const c = document.getElementById('card');
    c.scrollTop = c.scrollHeight;
    return { top: c.scrollTop, details: !document.querySelector('#card [data-role="fold-complex-body"]').hidden, tile: document.querySelector('#card [data-role="fold-tile-body"]').hidden };
  });
  await page.evaluate(() => window.__genesis.game.setSpeed(10));
  await wait(page, 900);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  const kept = await page.evaluate(() => ({ top: document.getElementById('card').scrollTop, details: !document.querySelector('#card [data-role="fold-complex-body"]').hidden, tile: document.querySelector('#card [data-role="fold-tile-body"]').hidden }));
  const scales = {};
  for (const k of [70, 100, 120]) {
    await page.evaluate((k) => {
      const g = window.__genesis.game;
      g.settings.hudScale = k;
      g.applyHudSettings();
      document.getElementById('card').scrollTop = 0;
    }, k);
    await wait(page, 350);
    scales[k] = await page.evaluate(() => {
      const c = document.getElementById('card');
      const r = c.getBoundingClientRect();
      const small = [...c.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 22 && !b.disabled).length;
      const over = [document.querySelector('.layers'), document.querySelector('.topbar'), document.querySelector('[data-role="units-tab"]')].filter((e) => {
        const q = e?.getBoundingClientRect();
        return q && q.left < r.right - 0.5 && q.right > r.left + 0.5 && q.top < r.bottom - 0.5 && q.bottom > r.top + 0.5;
      }).length;
      return { inside: r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, side: c.scrollWidth - c.clientWidth, small, over, fx: !!document.querySelector('#card [data-role="tp-fx"]') && [...document.querySelectorAll('#card [data-role="tp-fx"] .fx-tile')].slice(0, 2).every((e) => e.getBoundingClientRect().bottom <= r.bottom) };
    });
    if (k !== 100) await shot(`13-hud${k}`);
  }
  await page.evaluate(() => {
    const g = window.__genesis.game;
    g.settings.hudScale = 100;
    g.applyHudSettings();
  });
  await wait(page, 300);
  check(`k2 (${n}): opened sections and the scroll place stay through 10x play, closed ones stay closed`, open.details && kept.details && open.tile && kept.tile && Math.abs(open.top - kept.top) <= 40, JSON.stringify({ open, kept }));
  check(`k2 (${n}): at HUD 70/100/120 % the panel stays on screen, over no other control, without side scroll, its main numbers visible without scrolling`, Object.values(scales).every((q) => q.inside && q.side <= 1 && q.over === 0 && q.small === 0 && q.fx), JSON.stringify(scales));
  // Drag and pinch on the free map with the panel open: the map moves, the selection stays.
  const cdp = await page.context().newCDPSession(page);
  const cam = () => page.evaluate(() => ({ z: window.__genesis.game.camera.zoom, x: window.__genesis.groundScreen(window.__genesis.game.state.homeBodyId, 0, 0.5, 0), sel: JSON.stringify(window.__genesis.game.selection) }));
  const c0 = await cam();
  const mid = { x: c.viewport.width * 0.32, y: 150 };
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await touch('touchStart', [mid]);
  for (let q = 1; q <= 6; q++) await touch('touchMove', [{ x: mid.x - q * 8, y: mid.y }]);
  await touch('touchEnd', []);
  await wait(page, 250);
  const c1 = await cam();
  await touch('touchStart', [{ x: mid.x - 20, y: mid.y, id: 0 }, { x: mid.x + 20, y: mid.y, id: 1 }]);
  for (let q = 1; q <= 6; q++) await touch('touchMove', [{ x: mid.x - 20 - q * 5, y: mid.y, id: 0 }, { x: mid.x + 20 + q * 5, y: mid.y, id: 1 }]);
  await touch('touchEnd', []);
  await wait(page, 250);
  const c2 = await cam();
  check(`k2 (${n}): with the panel open one finger pans and two fingers zoom the map; the opened complex stays selected`, Math.hypot(c1.x.x - c0.x.x, c1.x.y - c0.x.y) > 10 && c2.z > c1.z * 1.2 && c2.sel === c0.sel, JSON.stringify({ c0, c1, c2 }));
}
