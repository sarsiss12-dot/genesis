// LOJİSTİK-1.1 e2e by touch (taps, DPR 2, Chromium emulation of an Android landscape phone: a real device and a real new player
// are NOT run). One detail for every matter from the top bar, the list, a price and what is missing; and production from a
// natural start, by taps alone: no stock, plant or technology is added, only the clock is driven (hours()).
import { mkdir, writeFile } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/LOJISTIK-1.1/', import.meta.url).pathname;
const P = '#economy-panel';
const CARD = '[data-role="ep-material"]';
const PHONE = { deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const small = { ...PHONE, viewport: { width: 640, height: 360 } };
const wide = { ...PHONE, viewport: { width: 863, height: 360 } };
const wait = (page, ms = 200) => page.waitForTimeout(ms);
const text = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join(' | '), sel);
const run = (page, js, a) => page.evaluate(([js, a]) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const col = st.life.colonies[0]; const b = g.state.bodies.find((x) => x.id === col.bodyId); return new Function('g', 'st', 'col', 'b', 'a', js)(g, st, col, b, a); }, [js, a]);

const JOBS = [
  ['detail-640', small, (p, u, c) => detail(p, u, c, { n: '640x360', seed: 't1-a-b' })],
  ['detail-863', wide, (p, u, c) => detail(p, u, c, { n: '863x360', seed: 'k1-ui', sea: true })],
  ['natural-land', small, (p, u, c) => natural(p, u, c, { n: 'land', seed: 't1-a-b' })],
  ['natural-sea', wide, (p, u, c) => natural(p, u, c, { n: 'sea', seed: 'k1-ui', sea: true })],
  ['natural-bio', small, (p, u, c) => natural(p, u, c, { n: 'bio', seed: 't1-a-b', bio: true })],
  // Stage B: who carries. Both worlds are natural runs led by the AI up to the moment that is looked at (declared), then the player's.
  ['offer', small, (p, u, c) => offer(p, u, c, { n: '640x360', seed: 'l1-a' })],
  ['stops', wide, (p, u, c) => stops(p, u, c, { n: '863x360', seed: 'f40-s', pop: 3000 })],
];
export async function runL11(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const [id, opts, go] of JOBS.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      const r = await go(page, baseUrl, check);
      if (r) await writeFile(`${outDir}/l11-${id}.json`, JSON.stringify(r, null, 1));
    } catch (e) {
      check(`l11 (${id}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/l11-${id}-stopped.png` });
    }
    check(`l11 (${id}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
const shot = (page, k, n) => page.screenshot({ path: `${SHOTS}${k}-${n}.png` });
/** From the top bar to the detail of a matter: two taps. */
async function fromBar(page, m, count = null) {
  await page.locator('[data-role="res-materials"]').tap();
  await page.locator(`.hud-drop [data-mat="${m}"]`).tap();
  await page.waitForSelector(`${CARD}[data-material="${m}"]`);
  if (count) count.taps += 2;
}
const fits = (page) => page.evaluate(([P, CARD]) => {
  const p = document.querySelector(P).getBoundingClientRect();
  const all = [...document.querySelectorAll(`${CARD} button`)].filter((b) => b.offsetParent);
  const zoom = Number(getComputedStyle(document.documentElement).getPropertyValue('--hud-z')) || 1;
  return {
    screen: p.left >= -1 && p.top >= -1 && p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1,
    out: all.filter((b) => { const r = b.getBoundingClientRect(); return r.right > p.right + 1 || r.left < p.left - 1; }).length,
    wideText: [...document.querySelectorAll(`${CARD} *`)].filter((e) => e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).overflowX !== 'visible').length,
    low: Math.min(...all.map((b) => Math.round(b.getBoundingClientRect().height))), zoom,
  };
}, [P, CARD]);


const hud = (page, k) => page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); g.economyPanel.render(); }, k);
async function detail(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  await fromBar(page, 'steel');
  await wait(page);
  await shot(page, 'a1-steel', n);
  const steel = await text(page, CARD);
  check(`l11 (${n}): two taps from the top bar lead to structural alloy: where it lies, set aside, on the road, the total, the reason and a button`, /depolarda/.test(steel) && /ayrılmış/.test(steel) && /yolda/.test(steel) && /toplam/.test(steel) && /rafineri yok/.test(steel) && (await page.locator('[data-role="ep-act-build"]').count()) === 1, steel.slice(0, 200));
  await page.locator('[data-role="mat-ways-head"]').evaluate((e) => e.scrollIntoView());
  await shot(page, 'a2-steel-ways', n);
  await page.locator('[data-way="steel.nickel"]').scrollIntoViewIfNeeded();
  await shot(page, 'a2b-steel-ways', n);
  const ways = (sel) => page.evaluate((s) => Object.fromEntries([...document.querySelectorAll(s)].map((b) => [b.dataset.way, b.textContent])), sel);
  const w4 = await ways('[data-way]');
  check(`l11 (${n}): its four recipes with inputs, plant, time, energy, people`, Object.keys(w4).join() === 'steel,steel.nickel,steel.silicon,steel.aluminum' && Object.values(w4).every((t) => /→ 2 t/.test(t) && /Rafineri/.test(t) && /dk\/parti/.test(t) && /kWh\/t/.test(t) && /kişi-sa\/t/.test(t)), JSON.stringify(w4).slice(0, 300));
  // An input is itself a link: the same detail, and back comes back.
  await page.locator('[data-way="steel.nickel"] [data-mat="nickel"]').tap();
  await page.waitForSelector(`${CARD}[data-material="nickel"]`);
  await shot(page, 'a4-nickel', n);
  const nick = await text(page, CARD);
  await page.evaluate(() => window.__genesis.game.back());
  await page.waitForSelector(`${CARD}[data-material="steel"]`);
  check(`l11 (${n}): an input of a recipe opens the same detail with what is known of its deposits, and back returns`, /Nereden gelir/.test(nick) && /Bilinen yataklar/.test(nick), nick.slice(0, 260));
  await page.locator('[data-role="mat-back"]').tap();
  await page.locator(`${P} .close`).tap();

  await fromBar(page, 'alloy');
  await wait(page);
  await shot(page, 'a3-alloy-locked', n);
  const al = await text(page, CARD);
  const w3 = await ways('[data-way]');
  check(`l11 (${n}): light alloy names the lock with the whole path and offers the research, its three recipes say the same`, /Temel jeoloji → Kaya kesme ve emiş → Fırın ve takım tezgâhı → Hafif alaşımlar/.test(al) && Object.keys(w3).join() === 'alloy,alloy.titanium,alloy.magnesium' && Object.values(w3).every((t) => /Hafif alaşımlar/.test(t) && /Araştır/.test(t)) && (await run(page, 'return st.research.projects.length + st.research.queue.length')) === 0, al.slice(0, 200));

  // Every matter opens; nothing overflows at any HUD size; unknown ground is said to be unknown.
  const bad = [];
  const seen = {};
  for (const k of [70, 120, 100]) {
    await hud(page, k);
    for (const m of await page.evaluate(() => ['water', 'silicate', 'carbon', 'iron', 'iridium', 'uranium', 'boron', 'steel', 'alloy', 'components', 'fuel', 'biomass', 'block', 'composite', 'cell', 'nuclearFuel'])) {
      await page.evaluate((m) => document.dispatchEvent(new CustomEvent('genesis-goto', { detail: { to: 'material', m } })), m);
      await page.locator('[data-role="mat-fold-uses"] summary').first().scrollIntoViewIfNeeded();
      const f = await fits(page);
      if (!f.screen || f.out || f.wideText || f.low < (k === 70 ? 20 : 27)) bad.push([k, m, f]);
      seen[m] = await text(page, CARD);
    }
    if (k === 120) {
      await page.evaluate(() => document.dispatchEvent(new CustomEvent('genesis-goto', { detail: { to: 'material', m: 'steel' } })));
      await wait(page);
      await shot(page, 'a5-hud120', n);
    }
  }
  check(`l11 (${n}): sixteen details fit the screen at HUD 70, 100 and 120 %: no overflow, buttons large enough`, bad.length === 0, JSON.stringify(bad.slice(0, 3)));
  const known = await run(page, 'return b.sectors.filter((q) => q.owner === g.player).length');
  check(`l11 (${n}): what cannot be had says why: locked rare ore, liquid that is pumped, biomass of another way of making, ground not yet analysed`, /Nadir element çıkarımı/.test(seen.uranium) && /pompa/.test(seen.water) && /biyo/i.test(seen.biomass) && /analiz edilmedi/.test(seen.iridium), JSON.stringify({ u: seen.uranium.slice(0, 160), i: seen.iridium.slice(-160), known }));

  // Zero target, automatic again, one-time order and its cancelling.
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('genesis-goto', { detail: { to: 'material', m: 'wire' } })));
  await page.locator('[data-role="mat-shut"]').tap();
  await hours(page, 1);
  const shut = { t: await run(page, 'return col.targets.wire'), text: await text(page, CARD), go: await page.locator('[data-role="mat-go"]').isDisabled() };
  await shot(page, 'a6-closed', n);
  await page.locator('[data-role="ep-act-target"]').first().tap();
  await hours(page, 1);
  const auto = await run(page, 'return col.targets.wire ?? null');
  check(`l11 (${n}): a target of zero closes the matter with its reason, one tap makes it automatic again`, shut.t === 0 && /siz kapattınız/.test(shut.text) && shut.go && auto === null, JSON.stringify({ t: shut.t, go: shut.go, auto }));
  await page.locator('[data-role="mat-t-more"]').tap();
  await hours(page, 1);
  await page.locator('[data-role="mat-t-more"]').tap();
  await hours(page, 1);
  const kept = await run(page, 'return col.targets.wire');
  await page.locator('[data-role="mat-go"]').tap();
  await hours(page, 1);
  const one = await run(page, 'return (col.finals ?? []).map((o) => [o.material, o.count])');
  await shot(page, 'a7-order', n);
  await page.locator('[data-role="mat-cancel"]').tap();
  await hours(page, 1);
  const none = await run(page, 'return (col.finals ?? []).length');
  check(`l11 (${n}): a stock to keep set by hand stays; a one-time order is taken and cancelled`, kept > 0 && kept === (await run(page, 'return col.targets.wire')) && one.length === 1 && one[0][0] === 'wire' && none === 0, JSON.stringify({ kept, one, none }));

  // From a price: the build catalogue, and from what is missing.
  await page.evaluate(() => { const g = window.__genesis.game; g.economyPanel.toggle(true, 'build'); });
  await page.locator(`${P} [data-building="refinery"], ${P} .ep-catalog button:has-text("Rafineri")`).first().tap();
  await page.locator('[data-role="ep-cost"] .mat-link').first().tap();
  await page.waitForSelector(CARD);
  const fromCost = await page.locator(CARD).getAttribute('data-material');
  await page.evaluate(() => window.__genesis.game.back());
  const back = await page.locator(`${P} [data-tab="build"]`).getAttribute('aria-selected');
  check(`l11 (${n}): a price is made of links; back returns to the building`, !!fromCost && back === 'true', JSON.stringify({ fromCost, back }));
}

/** What a player without knowledge can do: open the matter, order it, tap what the screen proposes. The clock alone is driven. */
async function natural(page, baseUrl, check, c) {
  const { n } = c;
  const count = { taps: 0, panels: 0 };
  const t0 = Date.now();
  await start(page, baseUrl, c);
  const log = [];
  const at = {};
  // The way of building really is the one asked for: its recipes are the same, its vehicles and looks are not.
  const style = await run(page, 'return st.vehicles.style');
  check(`l11 natural (${n}): the world is ${c.bio ? 'bio-organic' : 'mechanical'} as chosen`, style === (c.bio ? 'biological' : 'mechanical'), style);
  const goals = [['steel', 100], ['components', 50], ['alloy', 50]];
  const now = () => run(page, 'return Math.floor(g.state.tick / 60)');
  const h0 = await now();
  for (const [m, t] of goals) {
    await fromBar(page, m, count);
    count.panels++;
    if (t === 100) {
      await page.locator('[data-role="mat-more"]').tap();
      count.taps++;
    }
    await page.locator('[data-role="mat-go"]').tap();
    count.taps++;
    await page.locator(`${P} .close`).tap();
    count.taps++;
  }
  await hours(page, 1);
  const pre = await run(page, 'return { ...col.stock }');
  const step = 8;
  for (let k = 0; k < (c.days ?? 60) * 24 / step; k++) {
    const left = await run(page, 'return (col.finals ?? []).map((o) => o.material)');
    for (const [m] of goals) if (!left.includes(m) && !at[m]) {
      at[m] = (await now()) - h0;
      await fromBar(page, m);
      await shot(page, `b2-${m}-made`, n);
      await page.locator(`${P} .close`).tap();
    }
    if (!left.length) break;
    if (k % 3 === 0) for (const m of left) {
      await fromBar(page, m, count);
      count.panels++;
      if (k === 0) await shot(page, `b1-${m}-order`, n);
      const go = page.locator(`[data-role="mat-gap"] button:not([disabled]):is([data-role="ep-act-build"], [data-role="ep-act-research"], [data-role="ep-act-claim"], [data-role="ep-act-explore"], [data-role="ep-act-target"])`);
      if (await go.count()) {
        const label = await go.first().getAttribute('aria-label');
        await go.first().tap();
        count.taps++;
        await wait(page, 60);
        log.push([(await now()) - h0, m, label]);
      }
      await page.locator(`${P} .close`).tap();
      count.taps++;
    }
    await hours(page, step);
  }
  const end = await run(page, 'return { stock: { ...col.stock }, finals: (col.finals ?? []).map((o) => [o.material, o.made, o.count]), lying: col.stores.reduce((a, s) => { for (const [m, v] of Object.entries(s.stock)) a[m] = (a[m] ?? 0) + v; return a; }, {}), road: (col.loads ?? []).length, neg: col.stores.some((s) => Object.values(s.stock).some((v) => v < 0)) }');
  await fromBar(page, 'alloy');
  await shot(page, 'b3-alloy-end', n);
  const r = { world: c, style, at, taps: count.taps, panels: count.panels, seconds: Math.round((Date.now() - t0) / 1000), log, pre, end };
  check(`l11 natural (${n}): from an untouched start structural alloy, components and light alloy are made by taps on what the detail proposes`, goals.every(([m]) => at[m] !== undefined) && !end.neg, JSON.stringify({ at, taps: count.taps, finals: end.finals }));
  return r;
}

const lead = (page, who) => run(page, 'g.session.submit({ issuer: "host", cmd: { type: "setController", stateId: g.player, controller: a } })', who);
const haulTab = async (page) => {
  await page.evaluate(() => window.__genesis.game.economyPanel.toggle(true, 'haul'));
  await page.waitForSelector(`${P} [data-role="eh-offer"]`);
};
/** What another carrier would save, said with its figures; the player's leave; and it is bought, built and used. */
async function offer(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  await haulTab(page);
  const say = () => text(page, `${P} [data-role="eh-offer-text"]`);
  const early = await say();
  // The player zones the own land and leaves the rest to the automation, until a carrier would pay.
  await run(page, 'for (const q of b.sectors) if (q.owner === g.player) g.session.submit({ issuer: g.player, cmd: { type: "zone", bodyId: b.id, op: "add", from: q.index, to: q.index, kind: "mixed", auto: "full", budget: 20000 } })');
  await lead(page, 'human');
  let day = 0;
  for (; day < 45 && !/günde ~/.test(await say()); day++) {
    await run(page, 'const r = st.research; if (!r.projects.length) for (const t of ["C_VEHICLES", "B_LOGISTICS", "B_MATERIALS"]) if (g.session.submit({ issuer: g.player, cmd: { type: "research", op: "start", tech: t } }).ok) break;');
    await hours(page, 24);
    await haulTab(page);
  }
  await page.locator(`${P} [data-role="eh-offer"]`).scrollIntoViewIfNeeded();
  const now = await say();
  await shot(page, 'c1-offer', n);
  await page.locator(`${P} [data-role="eh-invest"]`).tap();
  await hours(page, 1);
  const on = await run(page, 'return !!col.invest');
  const fits = await page.evaluate((P) => [...document.querySelectorAll(`${P} [data-role="eh-offer"], ${P} [data-role="eh-offer"] *`)].every((e) => e.getBoundingClientRect().right <= document.querySelector(P).getBoundingClientRect().right + 1), P);
  await shot(page, 'c2-leave', n);
  check(`l11 (${n}): without regular loads no carrier is proposed; with them the proposal names tonnes a day, people freed and the days it pays in, and one tap leaves it to the automation`, /ödemez/.test(early) && /günde ~\d+ t/.test(now) && /günde bedelini çıkarır/.test(now) && on && fits, JSON.stringify({ early, day, now, on, fits }));
  const h = await hours(page, 24 * 30, 'g.state.units.some((u) => u.owner === g.player && (u.vehicle?.log?.hauled ?? 0) >= 40)');
  const end = await run(page, 'return { fleet: g.state.units.filter((u) => u.owner === g.player && u.vehicle).map((u) => [u.vehicle.look.cls, u.vehicle.log?.hauled ?? 0]), finals: (col.finals ?? []).length }');
  await haulTab(page);
  await page.locator(`${P} [data-role="eh-hand"] summary`).tap().catch(() => {});
  await wait(page);
  await shot(page, 'c3-used', n);
  check(`l11 (${n}): the leave alone led to a carrier that was paid, built and carried 40 t within 30 days`, end.fleet.some(([, t]) => t >= 40), JSON.stringify({ h, ...end }));
  return { early, now, h, end };
}
/** A natural world whose carriers go farther than one tank: the stops are said where the vehicle is looked at. */
async function stops(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  await lead(page, 'ai');
  const h = await hours(page, 24 * 45, 'g.state.units.some((u) => u.owner === g.player && u.vehicle?.legs && u.vehicle.haulT)');
  await lead(page, 'human');
  const v = await run(page, 'const u = g.state.units.find((u) => u.owner === g.player && u.vehicle?.legs); return u ? { id: u.id, legs: u.vehicle.legs, fuel: u.vehicle.fuel, haulT: u.vehicle.haulT, why: u.vehicle.why } : null');
  if (!v) return check(`l11 (${n}): a carrier goes over several depots in a natural run`, false, `${h} h`);
  await page.evaluate(() => { const g = window.__genesis.game; g.economyPanel.toggle(false); g.hudUi.setOverlay('haul', true); });
  await page.waitForFunction(() => !/KEŞFEDİLDİ/.test(document.body.innerText), null, { timeout: 15_000 }).catch(() => {});
  await wait(page, 500);
  await shot(page, 'd1-stops-map', n);
  await haulTab(page);
  await page.locator(`${P} [data-role="eh-hand"] summary`).tap();
  const row = page.locator(`${P} .eh-unit[data-unit="${v.id}"]`);
  await row.scrollIntoViewIfNeeded();
  await wait(page);
  const said = await row.textContent();
  await shot(page, 'd2-stops-list', n);
  check(`l11 (${n}): a carrier on its way over depots says where it fills up and how much is set aside for it`, v.legs.every(([s, kg]) => said.includes(`s${s} (${kg}`)), JSON.stringify({ h, v, said }));
  return { h, v, said };
}
