// LOJİSTİK-1 e2e by touch (taps, DPR 2, Chromium emulation of an Android landscape phone: a real device is NOT run). Stores and
// ways on the screen and on the map; one final order whose material has to travel; carriers of three classes; bottlenecks.
import { mkdir } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/LOJISTIK-1/', import.meta.url).pathname;
const P = '#economy-panel';
const PHONE = { deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const wait = (page, ms = 200) => page.waitForTimeout(ms);
const run = (page, js, a) => page.evaluate(([js, a]) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const col = st.life.colonies[0]; const b = g.state.bodies.find((x) => x.id === col.bodyId); return new Function('g', 'st', 'col', 'b', 'a', `return ${js}`)(g, st, col, b, a); }, [js, a]);
const text = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join(' | '), sel);
const small = { ...PHONE, viewport: { width: 640, height: 360 } };
const wide = { ...PHONE, viewport: { width: 863, height: 360 } };

const JOBS = [
  ['order-863', wide, (p, u, c) => order(p, u, c, '863x360')],
  ['panel-640', small, (p, u, c) => panel(p, u, c, { n: '640x360', seed: 't1-a-b' })],
  ['panel-863', wide, (p, u, c) => panel(p, u, c, { n: '863x360', seed: 'k1-ui', sea: true })],
  ['carry-land-863', wide, (p, u, c) => carry(p, u, c, { n: '863x360', seed: 't1-a-b', cls: 'land' })],
  ['carry-sea-863', wide, (p, u, c) => carry(p, u, c, { n: '863x360', seed: 'k1-ui', sea: true, cls: 'sea' })],
  ['carry-air-640', small, (p, u, c) => carry(p, u, c, { n: '640x360', seed: 't1-a-b', cls: 'air' })],
  ['carry-bio-640', small, (p, u, c) => carry(p, u, c, { n: '640x360', seed: 't1-a-b', cls: 'land', bio: true })],
  ['jam-640', small, (p, u, c) => jam(p, u, c, '640x360')],
];
export async function runL1(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const [id, opts, go] of JOBS.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await go(page, baseUrl, check);
    } catch (e) {
      check(`l1 (${id}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/l1-${id}-stopped.png` });
    }
    check(`l1 (${id}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
const shot = (page, k, n) => page.screenshot({ path: `${SHOTS}${k}-${n}.png` });
const open = async (page) => {
  if (!(await page.locator(P).isVisible())) await page.locator('[data-role="economy-toggle"]').tap();
  await page.locator(`${P} [data-tab="haul"]`).tap();
  await wait(page);
};
/** The camera on a point of the home world (share of the ring), the planet `px` wide in radius; the panels away. */
async function eye(page, js, px, y = 0.62) {
  for (let k = 0; k < 2; k++) {
    await page.evaluate(([js, px, y]) => {
      const g = window.__genesis.game;
      g.economyPanel.toggle(false);
      g.hudUi.openModule(null);
      g.selection = null;
      g.followId = null;
      const col = g.state.states.find((s) => s.id === g.player).life.colonies[0];
      const b = g.state.bodies.find((x) => x.id === col.bodyId);
      const angle = new Function('g', 'col', 'b', `return ${js}`)(g, col, b);
      let h = window.__genesis.homeScreen();
      g.camera.rot = -Math.PI / 2 - (angle + g.renderRotation(b.id)) * Math.PI * 2;
      g.camera.zoom *= px / h.r;
      h = window.__genesis.homeScreen();
      const a = (angle + g.renderRotation(b.id) + g.camera.rot / (Math.PI * 2)) * Math.PI * 2;
      g.camera.pan(innerWidth * 0.5 - h.x - Math.cos(a) * h.r, innerHeight * y - h.y - Math.sin(a) * h.r);
    }, [js, px, y]);
    await wait(page, 150);
  }
  await wait(page, 250);
}
/** Everything the colony owns, counted where it lies: stores, loads (waiting, on the road, aboard, at a gate). */
const SUM = 'col.stores.concat(col.loads ?? []).reduce((n, x) => n + Object.values(x.stock).reduce((p, q) => p + q, 0), 0)';

/** Technology, plants (the works stand on another tile than the depot) and stock are given and stated here. */
async function given(page, cls, o = {}) {
  return page.evaluate(([cls, o]) => {
    const g = window.__genesis.game;
    const st = g.state.states.find((s) => s.id === g.player);
    const col = st.life.colonies[0];
    const b = g.state.bodies.find((x) => x.id === col.bodyId);
    st.research.done = [...new Set([...st.research.done, 'C_VEHICLES', 'C_FLIGHT', 'C_OPTICS', 'A_BIOMASS', 'A_HUSBANDRY', 'B_GEOLOGY', 'B_ALLOYS', 'B_REFINING', 'B_MATERIALS', 'B_STORAGE', 'B_GEOTHERMAL', 'B_PROPELLANT'])].sort();
    const works = st.vehicles.style === 'mechanical' ? 'workshop' : 'biolab';
    const N = b.sectors.length;
    const centre = b.sectors.find((x) => x.owner === g.player && x.centre) ?? b.sectors.find((x) => x.owner === g.player);
    const off = (i) => Math.min((i - centre.index + N) % N, (centre.index - i + N) % N);
    const wet = (x) => x.elevationM < b.seaLevelM;
    const own = b.sectors.filter((x) => x.owner === g.player && x.index !== centre.index).sort((x, y) => off(y.index) - off(x.index) || x.index - y.index);
    const far = own.find((x) => (cls === 'sea' ? wet(x) : !wet(x))) ?? own[0];
    far.buildings[works] = (far.buildings[works] ?? 0) + 1;
    centre.buildings.geothermal = (centre.buildings.geothermal ?? 0) + 1;
    far.buildings.geothermal = (far.buildings.geothermal ?? 0) + 1;
    const give = { steel: 500, components: 300, wire: 200, silicate: 400, carbon: 400, biomass: 400, fuel: 200 };
    if (o.stock !== false && window.__genesis.setStock) window.__genesis.setStock(give);
    else if (o.stock !== false) Object.assign(col.stock, give);
    return { centre: centre.index, far: far.index };
  }, [cls, o]);
}

/** One order, the same taps as before the package; its material travels and nobody has to send it. */
async function order(page, baseUrl, check, n) {
  await start(page, baseUrl, { seed: 't1-a-b' });
  const at = await given(page, 'land');
  // Declared set-up: what a vehicle is made of lies on another tile than the works that build it.
  await page.evaluate((far) => {
    const g = window.__genesis.game;
    const col = g.state.states.find((s) => s.id === g.player).life.colonies[0];
    // An older build has one stock for the planet: there is nothing to place.
    const to = col.stores?.find((s) => s.sector === far);
    if (to) for (const s of col.stores) if (s !== to) for (const m of ['steel', 'components', 'wire']) if (s.stock[m]) { to.stock[m] = (to.stock[m] ?? 0) + s.stock[m]; delete s.stock[m]; }
  }, at.far);
  const taps = { taps: 0, panels: 0 };
  const tap = async (sel, panel = 0) => { await page.locator(sel).tap(); taps.taps++; taps.panels += panel; await wait(page, 120); };
  const from = await run(page, 'g.session.log.length');
  await tap('[data-role="economy-toggle"]', 1);
  await tap(`${P} [data-role="ep-order-go"]`);
  await hours(page, 1);
  await shot(page, 'a1-order', n);
  const said = Number((await page.locator(`${P} [data-role="ep-eta"]`).first().textContent()).replace(/\D/g, ''));
  const placed = await run(page, 'g.session.log.length');
  // Where the material of the order is, hour by hour, until the vehicle stands there.
  const seen = await page.evaluate(() => {
    const g = window.__genesis.game;
    const st = g.state.states.find((s) => s.id === g.player);
    const col = st.life.colonies[0];
    const out = { hours: 0, set: 0, road: 0, twice: false, done: false };
    for (; out.hours < 24 * 12; out.hours++) {
      for (let q = 0; q < 60; q++) g.session.tick();
      const mine = (col.loads ?? []).filter((l) => l.vo !== undefined);
      if (mine.some((l) => l.step === 'ready')) out.set++;
      if (mine.some((l) => l.step === 'way' && l.a !== l.b)) out.road++;
      out.twice ||= mine.some((l, i) => mine.some((q, k) => k > i && q.id === l.id));
      if (g.state.units.some((u) => u.kind === 'vehicle' && u.owner === g.player && u.vehicle)) { out.done = true; break; }
    }
    return out;
  });
  const cmds = await run(page, `g.session.log.slice(${from}).map((x) => (x.env ?? x).cmd?.type)`);
  console.log(`      touches ${n}: ${JSON.stringify({ ...taps, commands: cmds, at, seen })}`);
  check(`l1 (${n}): one final order is two taps in one panel, and nothing else has to be ordered for its transport`, taps.taps === 2 && taps.panels === 1 && placed - from === 1 && cmds.length === 1 && cmds[0] === 'final' && seen.done, JSON.stringify({ taps, cmds, seen }));
  if (await page.locator(`${P} [data-tab="haul"]`).count()) {
    check(`l1 (${n}): the time the order names counts the way of its material`, said >= seen.hours * 0.7 && said <= seen.hours * 1.4, `${said} h said, ${seen.hours} h real`);
    check(`l1 (${n}): the material of that order really travelled to the works on another tile`, seen.road > 0 && !seen.twice, JSON.stringify(seen));
  }
}

async function panel(page, baseUrl, check, c) {
  const n = c.n;
  await start(page, baseUrl, c);
  await hours(page, 24 * 3);
  await hours(page, 72, '(col.loads ?? []).some((l) => l.step === "way" && l.a !== l.b) && (col.loads ?? []).filter((l) => l.a !== l.b).length > 1');
  await open(page);
  const tot = await text(page, `${P} [data-role="eh-total"]`);
  const num = (t, k) => Number((new RegExp(`${k} ([\\d.]+)`).exec(t)?.[1] ?? 'x').replaceAll('.', ''));
  const sum = await run(page, SUM);
  check(`l1 (${n}): the planet's total is the sum of what lies, waits and travels`, num(tot, 'toplamı') === sum && num(tot, 'depolarda') + num(tot, 'ayrılmış') + num(tot, 'yolda') === sum && /gösterge/.test(tot), `${tot} / ${sum}`);
  const local = await page.evaluate((P) => {
    const g = window.__genesis.game;
    const col = g.state.states.find((s) => s.id === g.player).life.colonies[0];
    const box = document.querySelector(`${P} [data-role="eh-place"]`);
    const s = Number(box.dataset.sector);
    return { s, shown: document.querySelector(`${P} [data-role="eh-local"]`).textContent, real: col.stores.filter((x) => x.sector === s).reduce((a, x) => a + Object.values(x.stock).reduce((p, q) => p + q, 0), 0), tiles: document.querySelectorAll(`${P} [data-role="eh-places"] button`).length };
  }, P);
  check(`l1 (${n}): the tile looked at shows what really lies there and how much fits`, local.shown.includes(`: ${local.real}/`) && local.tiles > 1, JSON.stringify(local));
  const eta = await text(page, `${P} [data-role="eh-eta"]`);
  check(`l1 (${n}): what is on the road has an arrival marked as an estimate`, /tahmini ~\d+ sa/.test(eta), eta);
  const fit = {};
  for (const hud of [70, 120, 100]) {
    await page.evaluate((z) => window.__genesis.game.setHudLook(1000, z), hud);
    await wait(page, 250);
    await page.evaluate(() => window.__genesis.game.economyPanel.render());
    fit[hud] = await page.evaluate((s) => {
      const p = document.querySelector(s).getBoundingClientRect();
      const btn = [...document.querySelectorAll(`${s} button`)].map((b) => b.getBoundingClientRect()).filter((r) => r.width);
      return { screen: p.left >= -1 && p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1, out: [...document.querySelectorAll(`${s} *`)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && (r.left < p.left - 1 || r.right > p.right + 1)).length, small: btn.filter((r) => r.width < 24 || r.height < 22).length, share: Math.round((p.width * 100) / innerWidth) };
    }, P);
    await shot(page, `b1-panel-hud${hud}`, n);
  }
  check(`l1 (${n}): the panel fits at HUD 70, 100 and 120 %, nothing runs out of it`, Object.values(fit).every((f) => f.screen && !f.out && !f.small), JSON.stringify(fit));
  // Filter, wishes, lock: each by one tap, and back.
  await page.locator(`${P} [data-role="eh-filter"] button`).nth(1).tap();
  await wait(page);
  const moving = await page.evaluate((P) => [...document.querySelectorAll(`${P} [data-lane]`)].map((e) => e.dataset.lane), P);
  const real = await run(page, '[...new Set((col.loads ?? []).filter((l) => l.step === "way" && l.a !== l.b).map((l) => `${l.a}>${l.b}:${l.for}`))]');
  check(`l1 (${n}): the filter shows exactly the ways that are moving`, moving.length === Math.min(8, real.length) && moving.every((k) => real.includes(k)), JSON.stringify({ moving, real }));
  const haul = () => run(page, 'JSON.stringify(col.haul ?? null)');
  const steps = [await haul()];
  const press = async (sel) => { await page.locator(`${P} ${sel}`).first().tap(); await hours(page, 1); steps.push(await haul()); };
  await press('[data-role="eh-mode"] [data-mode="semi"]');
  await press('[data-role="eh-by"] button:nth-child(2)');
  await press('[data-role="eh-first"] button:nth-child(2)');
  await shot(page, 'b2-semi', n);
  await press('[data-role="eh-mode"] [data-mode="manual"]');
  await press('[data-role="eh-mode"] [data-mode="auto"]');
  check(`l1 (${n}): automatic by default; wishes and hand mode are one tap each, and so is the way back`, steps[0] === 'null' && steps[1].includes('semi') && steps[2].includes('teams') && steps[3].includes('site') && steps[4].includes('manual') && steps[5] === 'null', steps.join(' '));
  const at = await page.locator(`${P} [data-role="eh-place"]`).getAttribute('data-sector');
  await page.locator(`${P} [data-role="eh-keep"]`).tap();
  await hours(page, 1);
  const kept = await run(page, 'col.stores.filter((s) => s.sector === Number(a)).every((s) => s.keep)', at);
  await page.locator(`${P} [data-role="eh-keep"]`).tap();
  await hours(page, 1);
  check(`l1 (${n}): a tile's stock can be kept and freed again`, kept && (await run(page, 'col.stores.every((s) => !s.keep)')));
  // One load by hand, from the fullest tile.
  await page.locator(`${P} [data-role="eh-hand"] summary`).tap();
  await wait(page);
  const go = page.locator(`${P} [data-role="eh-send-go"]`);
  await go.scrollIntoViewIfNeeded();
  await shot(page, 'b3-by-hand', n);
  const can = !(await go.isDisabled());
  const why = await text(page, `${P} [data-role="eh-send-why"]`);
  if (can) await go.tap();
  await hours(page, 1);
  const sent = await run(page, '(col.loads ?? []).filter((l) => l.for === "manual").length');
  check(`l1 (${n}): a load by hand goes out, or the panel says why it cannot`, can ? sent > 0 : why.length > 5, JSON.stringify({ can, sent, why }));
  const s1 = await run(page, SUM);
  check(`l1 (${n}): nothing lies twice or below zero after all that`, s1 > 0 && (await run(page, 'col.stores.every((s) => Object.values(s.stock).every((v) => v > 0)) && Object.values(col.stock).every((v) => v >= 0)')));
  // The map: ways and load discs, without the panel in the way.
  await page.evaluate(() => { const g = window.__genesis.game; g.economyPanel.toggle(false); g.hudUi.setOverlay('haul', true); });
  await hours(page, 48, '(col.loads ?? []).some((l) => l.step === "way" && l.unit === undefined && l.a !== l.b && l.leave < g.state.tick)');
  await eye(page, '((l) => ((l.a + l.b) / 2 + 0.5) / b.sectors.length)(col.loads.find((x) => x.step === "way" && x.a !== x.b))', 520);
  await shot(page, 'b4-map-ways', n);
  const map = await page.evaluate(() => ({ lanes: window.__genesis.game.hudUi.overlay?.lanes?.length ?? 0, marks: window.__genesis.symbolMarks?.().map((m) => m.role) ?? null }));
  check(`l1 (${n}): the map shows the ways and the loads of the teams in bulk`, map.lanes > 0 && map.lanes <= 10 && !!map.marks && map.marks.includes('cargo') && map.marks.filter((r) => r === 'cargo').length <= 6, JSON.stringify(map));
}

/** A carrier of a class, built by an ordinary final order, fetches and brings what the automation gives it. */
async function carry(page, baseUrl, check, c) {
  const n = `${c.cls}${c.bio ? ', bio-organic' : ''} ${c.n}`;
  const f = `${c.cls}${c.bio ? '-bio' : ''}-${c.n}`;
  await start(page, baseUrl, c);
  const at = await given(page, c.cls);
  await hours(page, 1);
  const tpl = c.cls === 'air' ? undefined : 'range';
  await page.evaluate(([cls, tpl]) => { const g = window.__genesis.game; const col = g.state.states.find((s) => s.id === g.player).life.colonies[0]; g.submit({ issuer: g.player, cmd: { type: 'final', op: 'add', bodyId: col.bodyId, cls, role: 'transport', ...(tpl ? { tpl } : {}), count: 1, prio: 2 } }); g.submit({ issuer: g.player, cmd: { type: 'haul', op: 'mode', bodyId: col.bodyId, mode: 'semi', by: 'vehicles' } }); }, [c.cls, tpl]);
  const h = await hours(page, 24 * 14, 'g.state.units.some((u) => u.kind === "vehicle" && u.owner === g.player)');
  const u = await run(page, 'g.state.units.filter((u) => u.kind === "vehicle" && u.owner === g.player).map((u) => u.id)[0] ?? null');
  check(`l1 (${n}): the carrier comes out of an ordinary final order`, u !== null, JSON.stringify({ h, at, finals: await run(page, 'col.finals') }));
  if (u === null) return;
  await page.evaluate(() => window.__genesis.game.economyPanel.toggle(false));
  // Goods at the centre for the works' tile, asked for by hand in small lots (declared set-up); who carries is the automation's choice.
  const lots = await page.evaluate(([a, far]) => {
    const g = window.__genesis.game;
    const col = g.state.states.find((s) => s.id === g.player).life.colonies[0];
    const b = g.state.bodies.find((x) => x.id === col.bodyId);
    const goals = [far, ...b.sectors.filter((x) => x.owner === g.player && x.index !== a && x.index !== far && (x.macro ?? []).length).map((x) => x.index)];
    return goals.map((to) => [to, g.session.submit({ issuer: g.player, cmd: { type: 'haul', op: 'send', bodyId: col.bodyId, a, b: to, m: 'silicate', t: 12 } }).ok]);
  }, [at.centre, at.far]);
  const seen = await page.evaluate((id) => {
    const g = window.__genesis.game;
    const col = g.state.states.find((s) => s.id === g.player).life.colonies[0];
    const x = () => g.state.units.find((q) => q.id === id);
    const out = { fetch: false, aboard: 0, bad: 0, hours: 0 };
    for (; out.hours < 24 * 8; out.hours++) {
      for (let q = 0; q < 60; q++) g.session.tick();
      const v = x()?.vehicle;
      if (!v) break;
      const on = (col.loads ?? []).filter((l) => l.unit === id && l.step === 'way').reduce((a, l) => a + Object.values(l.stock).reduce((p, q) => p + q, 0), 0);
      if ((v.haulT ?? 0) !== on || v.fuel < 0) out.bad++;
      if (v.task.kind === 'haul' && !on) out.fetch = true;
      if (on && x().status === 'moving') { out.aboard = on; break; }
    }
    return out;
  }, u);
  await page.evaluate(() => window.__genesis.game.hudUi.setOverlay('haul', true));
  await eye(page, `g.state.units.find((x) => x.id === ${u}).angle`, 2600, 0.68);
  await shot(page, 'c1-aboard', f);
  await open(page);
  await shot(page, 'c2-lane', f);
  const row = await text(page, `${P} [data-lane]`);
  await page.evaluate(() => window.__genesis.game.economyPanel.toggle(false));
  await hours(page, 24 * 8, `(g.state.units.find((u) => u.id === ${u})?.vehicle.log?.hauled ?? 0) > 0`);
  const end = await run(page, '({ hauled: g.state.units.find((u) => u.id === a)?.vehicle.log?.hauled ?? 0, km: g.state.units.find((u) => u.id === a)?.vehicle.km, warn: g.state.units.find((u) => u.id === a)?.vehicle.warn })', u);
  check(`l1 (${n}): it fetches, carries over the real way and delivers; what is aboard is nowhere else`, seen.aboard > 0 && !seen.bad && end.hauled > 0 && end.km > 0 && row.includes(`🚚#${u}`), JSON.stringify({ lots, seen, end, row }));
}

/** What goes wrong is said with the way out: carriers that do not keep up, a depot that is full. */
async function jam(page, baseUrl, check, n) {
  await start(page, baseUrl, { seed: 't1-a-b' });
  const at = await given(page, 'land', { stock: true });
  // Declared set-up: a heap far from the depot that the teams cannot clear in days.
  await page.evaluate((far) => { const g = window.__genesis.game; const col = g.state.states.find((s) => s.id === g.player).life.colonies[0]; const s = col.stores.find((x) => x.sector === far) ?? col.stores.find((x) => x.sector !== g.state.bodies.find((q) => q.id === col.bodyId).sectors.find((q) => q.centre)?.index); s.stock.iron = (s.stock.iron ?? 0) + 6000; col.stock.iron = (col.stock.iron ?? 0) + 6000; }, at.far);
  const h = await hours(page, 24 * 4, '(col.strain ?? 0) >= 14');
  await open(page);
  const why = await page.evaluate((P) => [...document.querySelectorAll(`${P} [data-why]`)].map((e) => [e.dataset.why, e.textContent, !!e.querySelector('button')]), P);
  await page.locator(`${P} [data-role="eh-why"]`).scrollIntoViewIfNeeded();
  await shot(page, 'd1-carriers-short', n);
  const go = page.locator(`${P} [data-role="eh-act-carrier"]`);
  const had = await go.count();
  if (had) { await go.first().tap(); await hours(page, 1); }
  const got = await run(page, '(col.finals ?? []).map((o) => [o.cls, o.role, o.tpl])');
  check(`l1 (${n}): carriers that do not keep up are named, and one tap orders the one that helps`, why.some(([k]) => k === 'carrier') && had > 0 && got.some((x) => x[1] === 'transport'), JSON.stringify({ h, why, got }));
  // Two lines of one screen do not contradict each other.
  const said = await text(page, `${P} [data-role="eh-offer-text"]`);
  check(`l1 (${n}): where goods lie about, the line of the offer does not claim the teams are enough`, !/yetiyor/.test(said), JSON.stringify(said));
  // A full depot.
  await page.evaluate(() => { const g = window.__genesis.game; const col = g.state.states.find((s) => s.id === g.player).life.colonies[0]; window.__genesis.setStock({ iron: (col.stock.iron ?? 0) + 60000 }); });
  await hours(page, 2);
  await page.evaluate(() => window.__genesis.game.economyPanel.render());
  const full = await page.evaluate((P) => [...document.querySelectorAll(`${P} [data-why="full"]`)].map((e) => [e.textContent, e.querySelector('button')?.textContent ?? null]), P);
  await page.locator(`${P} [data-role="eh-why"]`).scrollIntoViewIfNeeded();
  await shot(page, 'd2-depot-full', n);
  check(`l1 (${n}): a full depot is named with its figures and the building that helps`, full.length === 1 && /depo dolu: s\d+ \d+\/\d+ t/.test(full[0][0]) && /Depo/.test(full[0][1] ?? ''), JSON.stringify(full));
}
