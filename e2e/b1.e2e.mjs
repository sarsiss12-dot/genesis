// BİLİM-1 e2e by touch (taps, DPR 2, Chromium emulation of an Android landscape phone: a real device and a real new player are
// NOT run). The research screen: three pools, three trees in one graph, card, plan, laboratories, links from locks elsewhere;
// equipment built into a plant and a laboratory turned to another science. The clock alone is driven, unless said otherwise.
import { mkdir, writeFile } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/BILIM-1/', import.meta.url).pathname;
const M = '#module-panel';
const DETAIL = `${M} [data-role="rp-graph-detail"]`;
const PHONE = { deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const small = { ...PHONE, viewport: { width: 640, height: 360 } };
const wide = { ...PHONE, viewport: { width: 863, height: 360 } };
const wait = (page, ms = 200) => page.waitForTimeout(ms);
const run = (page, js, a) => page.evaluate(([js, a]) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const col = st.life.colonies[0]; const b = g.state.bodies.find((x) => x.id === col.bodyId); return new Function('g', 'st', 'col', 'b', 'a', js)(g, st, col, b, a); }, [js, a]);
const shot = (page, k, n) => page.screenshot({ path: `${SHOTS}${k}-${n}.png` });
const role = (page, r, in_ = M) => page.locator(`${in_} [data-role="${r}"]`);
const openResearch = async (page) => {
  if (await page.locator('[data-module="research"]').isVisible()) await page.locator('[data-module="research"]').tap();
  else {
    await page.getByRole('button', { name: 'Diğer modüller' }).tap();
    await page.locator('#hud-drop').getByRole('button', { name: 'Araştırma', exact: true }).tap();
  }
  await page.waitForSelector(`${M} [data-role="rp-graph-view"]`);
  await wait(page);
};
/** Tap a technology where a finger can reach it: over its tree's tab, the graph dragged there. */
const tapTech = async (page, tech) => {
  await page.evaluate((t) => document.querySelector(`.rp-node[data-tech="${t}"]`).scrollIntoView({ block: 'center', inline: 'center' }), tech);
  await wait(page, 80);
  await page.locator(`${M} .rp-node[data-tech="${tech}"]`).tap();
  await wait(page, 80);
};
const JOBS = [
  ['screen-640', small, (p, u, c) => screen(p, u, c, { n: '640x360', seed: 't1-a-b' })],
  ['screen-863', wide, (p, u, c) => screen(p, u, c, { n: '863x360', seed: 'k1-ui', sea: true })],
  ['link', small, (p, u, c) => link(p, u, c, { n: '640x360', seed: 't1-a-b' })],
  ['gear-land', wide, (p, u, c) => gear(p, u, c, { n: 'land', seed: 't1-a-b', pop: 50000 })],
  ['gear-sea', small, (p, u, c) => gear(p, u, c, { n: 'sea-bio', seed: 'k1-ui', sea: true, bio: true, pop: 50000 })],
];
export async function runB1(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const [id, opts, go] of JOBS.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      const r = await go(page, baseUrl, check);
      if (r) await writeFile(`${outDir}/b1-${id}.json`, JSON.stringify(r, null, 1));
    } catch (e) {
      check(`b1 (${id}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/b1-${id}-stopped.png` });
    }
    check(`b1 (${id}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
const view = (page) => page.evaluate(() => { const v = document.querySelector('[data-role="rp-graph-view"]'); return { l: Math.round(v.scrollLeft), t: Math.round(v.scrollTop), w: Number(v.querySelector('svg').getAttribute('width')), max: v.scrollHeight - v.clientHeight, zoom: window.__genesis.game.hudUi.researchUi.zoom ?? 1000 }; });

async function screen(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  await hours(page, 24);
  await openResearch(page);
  // ---- three pools, three trees, one graph
  const s0 = await page.evaluate((M) => {
    const p = document.querySelector(M);
    return {
      full: p.getBoundingClientRect().width >= innerWidth - 1 && p.getBoundingClientRect().height >= innerHeight - 1,
      pools: [...p.querySelectorAll('[data-pool]')].slice(0, 3).map((x) => x.textContent),
      tabs: [...p.querySelectorAll('[data-tree]')].map((x) => x.textContent),
      nodes: p.querySelectorAll('.rp-node').length,
      lanes: p.querySelectorAll('.rp-lane').length,
      pictures: new Set([...p.querySelectorAll('.rp-node image')].map((x) => x.getAttribute('href'))).size,
      twins: Object.values(Object.groupBy([...p.querySelectorAll('.rp-node')], (x) => x.querySelector('image')?.getAttribute('href'))).filter((x) => x.length > 1).map((l) => l.map((x) => x.getAttribute('data-tech') ?? x.textContent.slice(0, 40))),
      bare: [...p.querySelectorAll('.rp-node image')].filter((x) => !(x.getAttribute('href') ?? '').startsWith('data:image')).length,
    };
  }, M);
  check(`b1 (${n}): a full screen with three pools (stock and rate an hour), three trees and one graph of 42 pictures, no two the same`, s0.full && s0.pools.length === 3 && s0.pools.every((x) => /\d+ \+[\d,]+\/sa/.test(x)) && s0.tabs.length === 3 && /^Uzay/.test(s0.tabs[0]) && /^Gezegen/.test(s0.tabs[1]) && /^Yaşam ve İleri Bilimler/.test(s0.tabs[2]) && s0.nodes === 42 && s0.lanes === 11 && s0.bare === 0 && s0.pictures === 42, JSON.stringify(s0));
  const at = {};
  for (const t of ['space', 'planet', 'life']) {
    await page.locator(`${M} [data-tree="${t}"]`).tap();
    await wait(page, 120);
    at[t] = await page.evaluate((t) => { const v = document.querySelector('[data-role="rp-graph-view"]').getBoundingClientRect(); const seen = [...document.querySelectorAll('.rp-node')].filter((x) => { const r = x.getBoundingClientRect(); return r.top < v.bottom - 20 && r.bottom > v.top + 20 && r.left < v.right - 20; }).map((x) => x.classList); return { n: seen.length, own: seen.filter((c) => c.contains({ space: 'rs-space', planet: 'rs-tech', life: 'rs-bio' }[t])).length, sel: document.querySelector(`[data-tree="${t}"]`).getAttribute('aria-selected') }; }, t);
    await shot(page, `b1-${t}`, n);
  }
  check(`b1 (${n}): a tab brings its tree into view`, Object.values(at).every((x) => x.sel === 'true' && x.own >= 2 && x.own === x.n), JSON.stringify(at));

  // ---- a locked technology: why, the whole way, what it really opens; ordered with its prerequisites by one tap
  await tapTech(page, 'B_ALLOYS');
  const d = await page.evaluate((D) => { const q = (r) => document.querySelector(`${D} [data-role="${r}"]`)?.textContent ?? ''; return { state: q('tech-state'), opens: [...document.querySelectorAll(`${D} [data-role="unlocks"] li`)].map((x) => x.dataset.kind), pre: q('prereq'), way: q('way'), cost: q('cost'), eta: q('eta'), cap: q('capacity'), chain: q('chain'), seen: (() => { const a = document.querySelector('.rp-node-open').getBoundingClientRect(); const v = document.querySelector('[data-role="rp-graph-view"]').getBoundingClientRect(); return a.left >= v.left - 1 && a.right <= v.right + 1 && a.top >= v.top - 1 && a.bottom <= v.bottom + 1; })() }; }, DETAIL);
  await shot(page, 'b2-locked', n);
  check(`b1 (${n}): a locked technology names its missing prerequisite, the whole way, its two prices, what it opens and how long it would take; its card stays in view`, /Kilitli/.test(d.state) && d.opens.length > 0 && d.opens.every((k) => k === 'recipe' || k === 'part') && /✗ Fırın ve takım tezgâhı/.test(d.pre) && /Hafif alaşımlar$/.test(d.way) && /130 Teknik/.test(d.cost) && /(sa|gün|bitmiyor)/.test(d.eta) && /bilim insanı/.test(d.cap) && /Önkoşulları sırala \(\d\)/.test(d.chain) && d.seen, JSON.stringify(d));
  const before = await run(page, 'return st.research.queue.length');
  await role(page, 'chain', DETAIL).tap();
  await hours(page, 1);
  const q1 = await run(page, 'return [st.research.projects.map((p) => p.tech), st.research.queue]');
  check(`b1 (${n}): nothing is ordered before the tap; "Önkoşulları sırala" orders the way with the technology last`, before === 0 && [...q1[0], ...q1[1]].at(-1) === 'B_ALLOYS' && q1[0].length + q1[1].length >= 3, JSON.stringify(q1));

  // ---- two more branches at once: the suggestion and an ecology or solar team
  const second = await run(page, "return ['A_ECOLOGY', 'A_HUSBANDRY', 'C_OBSERVATION'].filter((t) => !st.research.done.includes(t))");
  for (const t of second.slice(0, 2)) {
    await tapTech(page, t);
    await role(page, 'start', DETAIL).tap();
    await wait(page, 60);
  }
  await hours(page, 6);
  const par = await run(page, 'return st.research.projects.map((p) => ({ tech: p.tech, n: p.paid.bio + p.paid.tech + p.paid.space }))');
  await page.waitForFunction(() => document.querySelectorAll('[data-role="projects"] .rp-proj').length >= 2);
  const strip = await page.evaluate(() => [...document.querySelectorAll('[data-role="projects"] .rp-proj')].map((x) => x.textContent));
  await shot(page, 'b3-parallel', n);
  check(`b1 (${n}): several branches move side by side, each with its own progress in the strip`, par.length >= 2 && par.filter((x) => x.n > 0).length >= 2 && strip.length === par.length && strip.every((x) => /%\d+/.test(x)), JSON.stringify({ par, strip }));

  // ---- the view stays through ticks at 10x, and a pinch zooms it
  await page.locator(`${M} [data-tree="planet"]`).tap();
  await wait(page, 100);
  await role(page, 'rp-zoom-in').tap();
  await page.evaluate(() => { const v = document.querySelector('[data-role="rp-graph-view"]'); v.scrollTop += 130; v.scrollLeft = 90; });
  await wait(page, 100);
  const v0 = await view(page);
  await page.evaluate(() => window.__genesis.game.setSpeed(10));
  await wait(page, 1800);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 200);
  const v1 = await view(page);
  check(`b1 (${n}): scroll and zoom stay where they are through ticks at 10x`, v0.l === v1.l && v0.t === v1.t && v0.t > 100 && v0.w === v1.w && v1.zoom === 1100, JSON.stringify({ v0, v1 }));
  const cdp = await page.context().newCDPSession(page);
  const box = await page.evaluate(() => { const r = document.querySelector('[data-role="rp-graph-view"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await tp('touchStart', [[box.x - 60, box.y], [box.x + 60, box.y]]);
  for (let i = 1; i <= 8; i++) { await tp('touchMove', [[box.x - 60 + i * 4, box.y], [box.x + 60 - i * 4, box.y]]); await wait(page, 25); }
  await tp('touchEnd', []);
  await wait(page, 200);
  const v2 = await view(page);
  check(`b1 (${n}): two fingers zoom the graph`, v2.zoom < 700 && v2.w < v1.w, JSON.stringify(v2));
  await shot(page, 'b4-zoomed-out', n);
  await role(page, 'rp-zoom-fit').tap();
  await wait(page, 120);
  const fit = await page.evaluate(() => { const v = document.querySelector('[data-role="rp-graph-view"]'); return { over: v.scrollWidth - v.clientWidth, zoom: window.__genesis.game.hudUi.researchUi.zoom }; });
  check(`b1 (${n}): one tap fits the graph to the width: no sideways scroll is needed`, fit.over <= 2, JSON.stringify(fit));

  // ---- search and filter, list
  await role(page, 'rp-find').fill('araç');
  await wait(page, 120);
  const found = await page.evaluate(() => [...document.querySelectorAll('.rp-node:not(.rs-dim)')].map((x) => x.dataset.tech));
  await role(page, 'rp-view').tap();
  await wait(page, 120);
  const rows = await page.evaluate(() => [...document.querySelectorAll('[data-role="tree"] [data-tech]')].map((x) => x.dataset.tech));
  await shot(page, 'b5-list', n);
  await role(page, 'rp-find').fill('');
  await role(page, 'rp-filter').selectOption('open');
  await wait(page, 120);
  const open = await page.evaluate(() => [...document.querySelectorAll('[data-role="tree"] [data-tech]')].map((x) => x.dataset.status));
  await role(page, 'rp-filter').selectOption('all');
  await role(page, 'rp-view').tap();
  await wait(page, 120);
  check(`b1 (${n}): a search dims the rest of the graph, finds what is opened too, and the list and the state filter show the same`, found.includes('C_VEHICLES') && found.length < 20 && JSON.stringify([...found].sort()) === JSON.stringify([...rows].sort()) && open.length > 0 && open.every((s) => s === 'available'), JSON.stringify({ found, rows, open }));

  // ---- the plan on one screen: precedence, lock, pause, order of the queue, cancel
  await role(page, 'rp-go-plan').tap();
  await wait(page, 100);
  const first = await run(page, 'return st.research.projects[0].tech');
  const item = page.locator(`${M} [data-role="rp-plan"] [data-tech="${first}"]`).first();
  await item.locator('[data-role="lock"]').tap();
  await page.locator(`${M} [data-prio="life"]`).tap();
  await hours(page, 1);
  await item.locator('[data-role="pause"]').tap();
  await hours(page, 1);
  await shot(page, 'b6-plan', n);
  const pl = await run(page, 'return { prio: st.research.prio, p: st.research.projects[0], q: st.research.queue }');
  await item.locator('[data-role="pause"]').tap();
  await item.locator('[data-role="lock"]').tap();
  await page.locator(`${M} [data-prio="even"]`).tap();
  await hours(page, 1);
  const pl2 = await run(page, 'return { prio: st.research.prio ?? null, p: st.research.projects.find((x) => x.tech === a) ?? "done" }', first);
  check(`b1 (${n}): the plan locks a team, gives a tree precedence, pauses, and goes back to the automatic share`, pl.prio === 'life' && pl.p.lock === true && pl.p.paused === true && pl2.prio === null && (pl2.p === 'done' || (!pl2.p.lock && !pl2.p.paused)), JSON.stringify({ pl, pl2 }));
  await role(page, 'rp-go-labs').tap();
  await wait(page, 100);
  await shot(page, 'b7-centre-start', n);
  const labs = await page.evaluate((M) => document.querySelector(`${M} [data-role="rp-labs"]`).textContent, M);
  check(`b1 (${n}): the centre says honestly that there is no laboratory yet and what people do without`, /Laboratuvar yok/.test(labs) && /açık araştırması/.test(labs) && /Saatte \d+ puanlık iş/.test(labs), labs.slice(0, 300));

  // ---- HUD 70, 100, 120 %: everything on the screen, big enough to tap
  await tapTech(page, 'B_ALLOYS');
  const sizes = [];
  for (const k of [70, 120, 100]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); }, k);
    await wait(page, 250);
    sizes.push({ k, ...(await page.evaluate((M) => {
      const p = document.querySelector(M);
      const all = [...p.querySelectorAll('.rs-head button, .rs-bar button, .rs-foot > button, .rs-zoom button, .rs-side > button')];
      const v = document.querySelector('[data-role="rp-graph-view"]').getBoundingClientRect();
      const off = all.filter((b) => { const r = b.getBoundingClientRect(); return r.width === 0 || r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1; }).length;
      const cover = all.filter((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(e && (b === e || b.contains(e))); }).length;
      return { off, cover, small: all.filter((b) => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height) < 24).length, graph: Math.round(v.height), wide: p.scrollWidth - p.clientWidth };
    }, M)) });
    await shot(page, `b8-hud${k}`, n);
  }
  check(`b1 (${n}): at HUD 70, 100 and 120 % every button is on the screen, uncovered and can be tapped, and the graph keeps its room`, sizes.every((s) => !s.off && !s.cover && !s.small && s.wide <= 1 && s.graph >= 150), JSON.stringify(sizes));
  await page.locator(`${M} .close`).first().tap();
  check(`b1 (${n}): the fixed cross closes the screen`, await page.evaluate((M) => document.querySelector(M).classList.contains('hidden'), M));
  return { s0, at, par, sizes };
}

/** From a lock elsewhere to its technology and back to the same place; the same technology everywhere. */
async function link(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  await hours(page, 2);
  await page.locator('[data-role="res-materials"]').tap();
  await page.locator('.hud-drop [data-mat="alloy"]').tap();
  await page.waitForSelector('[data-role="ep-material"][data-material="alloy"]');
  const go = page.locator('[data-role="mat-gap"] [data-role="tech-link"]').first();
  const to = await go.getAttribute('data-tech');
  await go.scrollIntoViewIfNeeded();
  await shot(page, 'c1-resource-lock', n);
  await go.tap();
  await page.waitForSelector(`${DETAIL} [data-tech="${to}"]`);
  await wait(page);
  await shot(page, 'c2-from-resource', n);
  const back = await role(page, 'rp-back').textContent();
  await role(page, 'rp-back').tap();
  await page.waitForSelector('[data-role="ep-material"][data-material="alloy"]');
  const closed = await page.evaluate((M) => document.querySelector(M).classList.contains('hidden'), M);
  check(`b1 link (${n}): the lock of the light alloy leads to its technology; "Geri" returns to the light alloy`, to === 'B_ALLOYS' && /Hafif alaşım/i.test(back) && closed, JSON.stringify({ to, back, closed }));
  // The system's back button does the same as the one on the screen.
  await go.tap();
  await page.waitForSelector(`${DETAIL} [data-tech="${to}"]`);
  await page.evaluate(() => window.__genesis.game.back());
  await wait(page);
  check(`b1 link (${n}): the system's back returns there as well`, await page.locator('[data-role="ep-material"][data-material="alloy"]').isVisible());
  // A recipe that is locked, and the technology of another card.
  await page.evaluate(() => { const g = window.__genesis.game; g.economyPanel.toggle(true, 'build'); });
  await page.locator('#economy-panel').getByRole('button', { name: /Yapılamayan yapıları/ }).tap();
  await wait(page);
  const cat = page.locator('#economy-panel .ep-catalog button, #economy-panel [data-building]').filter({ hasText: /Gözlemevi/ }).first();
  await cat.scrollIntoViewIfNeeded();
  await cat.tap();
  await wait(page);
  const l2 = page.locator('#economy-panel [data-role="tech-link"]').first();
  await l2.scrollIntoViewIfNeeded();
  const t2 = await l2.getAttribute('data-tech');
  await l2.tap();
  await page.waitForSelector(`${DETAIL} [data-tech="${t2}"]`);
  const opens = await page.evaluate((D) => document.querySelector(`${D} [data-role="unlocks"]`).textContent, DETAIL);
  await role(page, 'rp-back').tap();
  await wait(page);
  const tab = await page.locator('#economy-panel [data-tab="build"]').getAttribute('aria-selected');
  check(`b1 link (${n}): a locked building leads to the technology that opens it, and back to the building list`, t2 === 'C_OBSERVATION' && /Gözlemevi/.test(opens) && tab === 'true', JSON.stringify({ t2, opens, tab }));
}

/** Knowledge, then a thing: equipment is made and fitted for time, matter and people; a laboratory changes its science. */
async function gear(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  await hours(page, 24);
  // Declared set-up: the technology is known, a laboratory module stands beside the farms, and the matter for both lies in the stores.
  const at = await run(page, `
    st.research.done = [...new Set([...st.research.done, 'A_HUSBANDRY', 'C_OBSERVATION'])].sort();
    window.__genesis.setStock({ silicate: 4000, steel: 1500, components: 600, carbon: 800, wire: 400, aluminum: 600, biomass: 600, ceramic: 200 });
    for (const sec of b.sectors) if (sec.owner === st.id) for (const x of sec.macro ?? []) {
      const m = x.modules.find((y) => y.type === 'farm' || y.type === 'ranch');
      if (!m) continue;
      const host = x;
      return { sector: sec.index, complex: host.id, type: m.type };
    }
    return null;`);
  const lab = await run(page, `
    const sec = b.sectors.find((q) => q.owner === st.id && (q.macro ?? []).length);
    const x = sec.macro[0];
    const like = x.modules[0];
    const id = g.state.nextId++;
    const cx = { ...structuredClone(x), id: g.state.nextId++, family: 'science', width: 1, modules: [{ ...structuredClone(like), id, type: 'techlab', units: 1 }] };
    delete cx.modules[0].fits;
    const free = window.__genesis.freePlace(1);
    const home = b.sectors[free.sector];
    cx.slot = free.slot;
    home.macro = [...(home.macro ?? []), cx];
    home.buildings.techlab = (home.buildings.techlab ?? 0) + 1;
    return { sector: free.sector, complex: cx.id, module: id };`).catch((e) => String(e));
  const show = async (x) => { await page.evaluate((x) => { const g = window.__genesis.game; g.economyPanel.toggle(false); g.hudUi.openModule(null); g.focusSurface(g.state.homeBodyId, x.sector); g.openComplex(g.state.homeBodyId, x.sector, x.complex); g.hudUi.renderCard(); }, x); await wait(page, 300); };
  await show(at);
  const foldBtn = page.locator('[data-role="fold-fits"]').first();
  await foldBtn.scrollIntoViewIfNeeded();
  if ((await foldBtn.getAttribute('aria-expanded')) !== 'true') await foldBtn.tap();
  await wait(page);
  const go = page.locator('[data-role="fit-go"]:not([disabled])').first();
  await go.scrollIntoViewIfNeeded();
  await shot(page, 'd1-equipment', n);
  const rate0 = await run(page, 'return JSON.stringify(b.sectors.flatMap((s) => (s.macro ?? []).flatMap((x) => x.modules.flatMap((m) => m.fits ?? []))))');
  await go.tap();
  await hours(page, 1);
  const ord = await run(page, "return col.orders.filter((o) => o.kind === 'fit').map((o) => [o.fit, o.total ?? o.work, o.done ?? 0])");
  await hours(page, 72);
  const have = await run(page, "return { fits: b.sectors.flatMap((s) => (s.macro ?? []).flatMap((x) => x.modules.flatMap((m) => (m.fits ?? []).map((f) => [m.type, f])))), left: col.orders.filter((o) => o.kind === 'fit').length }");
  await show(at);
  await shot(page, 'd2-fitted', n);
  check(`b1 gear (${n}): knowing alone fits nothing; a tap orders the equipment, which is worked at and then stands on its module`, !/greenhouse|cage/.test(rate0) && ord.length >= 1 && have.left === 0 && have.fits.some(([t]) => t === at.type), JSON.stringify({ rate0, ord, have }));

  if (typeof lab === 'string') return void check(`b1 gear (${n}): a laboratory is set up`, false, lab);
  await show(lab);
  for (const f of ['fold-details', 'fold-modules']) {
    const b = page.locator(`[data-role="${f}"]`).first();
    if (!(await b.count()) || (await b.getAttribute('aria-expanded')) === 'true') continue;
    await b.scrollIntoViewIfNeeded();
    await b.tap();
    await wait(page);
  }
  await page.locator(`[data-role="role-go"][data-to="biolab"]`).first().scrollIntoViewIfNeeded();
  await page.locator(`[data-role="role-go"][data-to="biolab"]`).first().tap();
  await wait(page);
  await shot(page, 'd3-role', n);
  const info = await page.locator('[data-role="role-info"]').textContent();
  await page.locator('[data-role="role-confirm"]').tap();
  await hours(page, 72);
  const now = await run(page, 'return b.sectors[a.sector].macro.find((x) => x.id === a.complex).modules.map((m) => m.type)', lab);
  check(`b1 gear (${n}): a laboratory turns to another science for its price and time, after a second tap`, /sa/.test(info) && now[0] === 'biolab', JSON.stringify({ info, now }));
  // The centre with its laboratories, people and power.
  await page.evaluate(() => window.__genesis.game.hudUi.openModule('research', true));
  await role(page, 'rp-go-labs').tap();
  await wait(page);
  await shot(page, 'd4-centre', n);
  const lb = await page.evaluate((M) => [...document.querySelectorAll(`${M} [data-lab]`)].map((x) => x.textContent), M);
  check(`b1 gear (${n}): the centre lists the laboratories with crew and power`, lb.length >= 1 && lb.every((x) => /kadro %\d+ · enerji %\d+/.test(x)), JSON.stringify(lb));
}
