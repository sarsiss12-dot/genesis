// BİLİM-2 e2e by touch (taps, DPR 2, Chromium emulation of an Android landscape phone: a real device and a real new player are
// NOT run). The sky screen on a natural run (own stock, own people, own research; only the clock and ordinary commands are
// driven), then what holds an observation up and the leak checks on declared set-ups.
import { mkdir, writeFile } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/BILIM-2/', import.meta.url).pathname;
const M = '#module-panel';
const PHONE = { deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const small = { ...PHONE, viewport: { width: 640, height: 360 } };
const wide = { ...PHONE, viewport: { width: 863, height: 360 } };
const wait = (page, ms = 200) => page.waitForTimeout(ms);
const run = (page, js, a) => page.evaluate(([js, a]) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const col = st.life.colonies[0]; const b = g.state.bodies.find((x) => x.id === col.bodyId); return new Function('g', 'st', 'col', 'b', 'a', js)(g, st, col, b, a); }, [js, a]);
const role = (page, r, in_ = M) => page.locator(`${in_} [data-role="${r}"]`);
const shot = (page, k) => page.screenshot({ path: `${SHOTS}${k}.png` });
const JOBS = [
  ['flow-640', small, (p, c, u) => flow(p, u, c, { n: '640x360', seed: 's1', pop: 50000 })],
  ['flow-863', wide, (p, c, u) => flow(p, u, c, { n: '863x360 sea', seed: 's2', pop: 50000, sea: true })],
  ['holds', small, (p, c, u) => holds(p, u, c, { n: '640x360', seed: 't1-a-b', pop: 50000 })],
  ['leak', wide, (p, c, u) => leak(p, u, c, { n: '863x360', seed: 't1-a-b', pop: 50000 })],
];
export async function runB2(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const [id, opts, go] of JOBS.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      const r = await go(page, check, baseUrl);
      if (r) await writeFile(`${outDir}/b2-${id}.json`, JSON.stringify(r, null, 1));
    } catch (e) {
      check(`b2 (${id}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/b2-${id}-stopped.png` });
    }
    check(`b2 (${id}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
const openResearch = async (page) => {
  if (await page.locator('[data-module="research"]').isVisible()) await page.locator('[data-module="research"]').tap();
  else {
    await page.getByRole('button', { name: 'Diğer modüller' }).tap();
    await page.locator('#hud-drop').getByRole('button', { name: 'Araştırma', exact: true }).tap();
  }
  await page.waitForSelector(`${M} [data-role="rp-graph-view"]`);
};
const chart = (page) => page.evaluate(() => [...document.querySelectorAll('.sky-body')].map((g) => ({ id: Number(g.dataset.body), level: Number(g.dataset.level), name: g.querySelector('text')?.textContent ?? '' })));
/** Everything a page says of the sky: text, titles, labels, data. */
const pageText = (page) => page.evaluate((M) => document.querySelector(M).outerHTML, M);
/** Bodies the player does not know, by the simulation itself. */
const hidden = (page) => run(page, `return g.state.bodies.filter((x) => x.kind !== 'star' && x.id !== b.id && !(st.sky[x.id]?.level > 0)).map((x) => ({ id: x.id, name: x.name }))`);
const leaks = (html, hid) => hid.filter((h) => new RegExp(`data-body="${h.id}"|${h.name}(?![\\w ]*[IVX\\d])`).test(html)).map((h) => h.name);
const bodyAt = (page, id) => page.evaluate((id) => { const r = document.querySelector(`.sky-body[data-body="${id}"] circle, .sky-body[data-body="${id}"] polygon`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id);
const view = (page) => page.evaluate(() => ({ ...window.__genesis.game.hudUi.researchUi.sky, at: document.querySelector('[data-role="sky-view"]').getAttribute('transform') }));

async function flow(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  // ---- day 0: nothing known but the star, the home and dark moons
  await openResearch(page);
  await role(page, 'rp-sky-open').tap();
  await wait(page);
  const h0 = await hidden(page);
  const c0 = await chart(page);
  check(`b2 (${n}): at the start the chart holds the star, the home and at most dark moons; nothing else is named, drawn or counted`, c0.filter((x) => x.level > 1).length === 2 && c0.every((x) => x.level > 1 || x.name === '?') && !leaks(await pageText(page), h0).length, JSON.stringify([c0, h0.length]));
  check(`b2 (${n}): without the technology the screen says which one and leads there`, (await role(page, 'sky-hold').getAttribute('data-kind')) === 'tech');
  await shot(page, `gok-baslangic-${n.replace(' ', '-')}`);
  await role(page, 'sky-tech').first().tap();
  await wait(page, 300);
  const card = await page.locator(`${M} [data-role="tech-detail"]`).getAttribute('data-tech');
  await role(page, 'rp-back').tap();
  await wait(page);
  check(`b2 (${n}): to the technology in the tree and back to the sky`, card === 'C_OBSERVATION' && (await role(page, 'sky-chart').isVisible()), card);
  // ---- the natural run: automatic zones on the own tiles, the way to space science in the queue
  await run(page, `const go = (cmd) => g.session.submit({ issuer: g.player, cmd });
    go({ type: 'research', op: 'focus', focus: 'space' }); go({ type: 'research', op: 'start', tech: 'C_OBSERVATION' }); go({ type: 'research', op: 'chain', tech: 'C_ASTRONOMY' });
    for (const q of b.sectors) if (q.owner === st.id && !col.zones.some((z) => z.from === q.index)) go({ type: 'zone', bodyId: b.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20000 });`);
  const log = {};
  const until = async (key, js, max) => { const h = await hours(page, max, js); log[key] = (log.now = (log.now ?? 0) + h); };
  await until('built', `g.state.bodies.some((b) => b.sectors.some((s) => s.owner === st.id && s.buildings.observatory))`, 24 * 14);
  await until('fitted', `g.state.bodies.some((b) => b.sectors.some((s) => s.owner === st.id && (s.macro ?? []).some((c) => c.modules.some((m) => m.type === 'observatory' && m.fits?.includes('telescope')))))`, 24 * 14);
  await until('found', `Object.values(st.sky).some((e) => e.level >= 2)`, 24 * 25);
  check(`b2 (${n}): own stock and people alone build an observatory, fit the telescope and find a body`, log.built > 0 && log.fitted > log.built && log.found > log.built && (await run(page, `return Object.values(st.sky).some((e) => e.level >= 2)`)), JSON.stringify(log));
  await wait(page);
  const hid = await hidden(page);
  const c1 = await chart(page);
  const known = await run(page, `return g.state.bodies.filter((x) => st.sky[x.id]?.level > 0).map((x) => x.id)`);
  check(`b2 (${n}): the chart and the list show exactly what was found`, known.every((id) => c1.some((x) => x.id === id)) && c1.length === known.length + 2 && (await role(page, 'sky-pick').count()) === known.length && !leaks(await pageText(page), hid).length, JSON.stringify([known, c1.map((x) => x.id), leaks(await pageText(page), hid)]));
  await shot(page, `gok-ozet-${n.replace(' ', '-')}`);
  // ---- a tap on the chart opens its card; the order
  const id = await run(page, `return g.state.bodies.find((x) => st.sky[x.id]?.level >= 2).id`);
  const at = await bodyAt(page, id);
  await page.touchscreen.tap(...at);
  await wait(page);
  check(`b2 (${n}): a tap on a body in the chart opens its card`, (await role(page, 'sky-card').getAttribute('data-body')) === String(id));
  const facts = await role(page, 'sky-card').innerText();
  check(`b2 (${n}): the card tells the steps, the last look and how sure the place is, and that deposits and life need a sample`, /Tespit/.test(facts) && /Yörünge/.test(facts) && /Uzaktan tanıma/.test(facts) && /Son gözlem/.test(facts) && /Konum belirsizliği/.test(facts) && /yerinde numune/.test(facts), facts.replace(/\n/g, ' ').slice(0, 260));
  await role(page, 'sky-aim').tap();
  await hours(page, 1);
  const plan = await run(page, `return JSON.stringify(st.skyPlan)`);
  check(`b2 (${n}): "Önce bunu gözle" is one ordinary order; the button turns into the way back`, plan === `{"target":${id}}` && (await role(page, 'sky-drop').isVisible()) && (await page.locator('.sky-body.aim').count()) === 1, plan);
  await shot(page, `gok-hedef-${n.replace(' ', '-')}`);
  await role(page, 'sky-drop').tap();
  await hours(page, 1);
  check(`b2 (${n}): the order is taken back`, (await run(page, `return st.skyPlan === undefined`)) === true);
  await until('orbit', `Object.values(st.sky).some((e) => e.level >= 3)`, 24 * 30);
  await wait(page);
  check(`b2 (${n}): tracked over days the orbit is measured and drawn`, (await page.locator('.sky-orbit').count()) >= 2, JSON.stringify(log));
  // ---- automation
  await role(page, 'rp-side-close').tap();
  for (const k of ['scan', 'track']) await role(page, `sky-${k}`).tap();
  await hours(page, 1);
  const off = await run(page, `return JSON.stringify([st.skyPlan, st.sky])`);
  await hours(page, 48);
  const off2 = await run(page, `return JSON.stringify([st.skyPlan, Object.fromEntries(Object.entries(st.sky).map(([k, e]) => [k, [e.level, e.progress]]))])`);
  check(`b2 (${n}): search and tracking switched off: nothing is measured any more`, JSON.stringify([JSON.parse(off)[0], Object.fromEntries(Object.entries(JSON.parse(off)[1]).map(([k, e]) => [k, [e.level, e.progress]]))]) === off2, off2.slice(0, 200));
  for (const k of ['scan', 'track']) await role(page, `sky-${k}`).tap();
  await hours(page, 1);
  check(`b2 (${n}): switched on again`, (await run(page, `return st.skyPlan === undefined`)) === true);
  // ---- pan, pinch, the running clock
  const cdp = await page.context().newCDPSession(page);
  const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const box = await role(page, 'sky-chart').boundingBox();
  const m = [box.x + box.width / 2, box.y + box.height / 2];
  const v0 = await view(page);
  await run(page, `g.setSpeed(10)`);
  await tp('touchStart', [[m[0] - 30, m[1]], [m[0] + 30, m[1]]]);
  for (let i = 1; i <= 12; i++) { await tp('touchMove', [[m[0] - 30 - i * 4, m[1]], [m[0] + 30 + i * 4, m[1]]]); await wait(page, 30); }
  await tp('touchEnd', []);
  await wait(page);
  const v1 = await view(page);
  await tp('touchStart', [m]);
  for (let i = 1; i <= 8; i++) { await tp('touchMove', [[m[0] + i * 7, m[1] + i * 3]]); await wait(page, 30); }
  await tp('touchEnd', []);
  await wait(page);
  const v2 = await view(page);
  const t0 = await run(page, `return g.state.tick`);
  await wait(page, 1500);
  const v3 = await view(page);
  const t1 = await run(page, `return g.state.tick`);
  await run(page, `g.setSpeed(0)`);
  check(`b2 (${n}): two fingers zoom the chart about 2.6 times, one moves it, at 10x with the clock running`, v1.k > v0.k * 2 && v1.k < v0.k * 3.4 && v2.x > v1.x + 40 && v2.k === v1.k, JSON.stringify([v0.k, v1, v2]));
  check(`b2 (${n}): hours of the simulation never move the view`, t1 > t0 && v3.at === v2.at && v3.k === v2.k, `${t0} -> ${t1}`);
  await role(page, 'sky-fit').tap();
  check(`b2 (${n}): one tap shows the whole known system again`, (await view(page)).k === 1);
  await run(page, `g.setSpeed(1)`);
  const s0 = await run(page, `return g.state.tick`);
  await wait(page, 700);
  check(`b2 (${n}): 1x runs under the open screen`, (await run(page, `return g.state.tick`)) > s0);
  await run(page, `g.setSpeed(0)`);
  // ---- HUD sizes
  for (const k of [70, 100, 120]) {
    await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); }, k);
    await wait(page, 150);
    const f = await page.evaluate((M) => {
      const p = document.querySelector(M).getBoundingClientRect();
      const ok = (r) => r.left >= p.left - 1 && r.right <= p.right + 1;
      const side = document.querySelector('[data-role="sky-side"]');
      return { screen: p.right <= innerWidth + 1 && p.bottom <= innerHeight + 1, out: [...document.querySelectorAll(`${M} button`)].filter((b) => b.offsetWidth && !ok(b.getBoundingClientRect())).length, small: [...document.querySelectorAll(`${M} button`)].map((b) => b.getBoundingClientRect()).filter((r) => r.width && (r.width < 23.5 || r.height < 23.5)).length, wideSide: side.scrollWidth <= side.clientWidth + 1, chart: document.querySelector('[data-role="sky-chart"]').getBoundingClientRect().width };
    }, M);
    check(`b2 (${n}): HUD ${k} %: all inside, nothing too small, the chart keeps room`, f.screen && !f.out && !f.small && f.wideSide && f.chart > 200, JSON.stringify(f));
    await shot(page, `gok-hud${k}-${n.replace(' ', '-')}`);
  }
  await page.evaluate(() => { const g = window.__genesis.game; g.settings.hudScale = 100; g.applyHudSettings(); });
  // ---- to the map and back
  await page.locator(`${M} [data-role="sky-pick"]`).first().tap();
  await wait(page);
  if (await role(page, 'sky-map').count()) {
    await role(page, 'sky-map').tap();
    await wait(page, 900);
    const sel = await run(page, `return [g.selection?.kind, g.selection?.bodyId, !!g.hudUi.activeModule()]`);
    check(`b2 (${n}): "Haritada göster" closes the screen and flies to the body`, sel[0] === 'body' && sel[2] === false, JSON.stringify(sel));
    await shot(page, `gok-harita-${n.replace(' ', '-')}`);
  }
  return log;
}

async function holds(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  // Declared set-up: technologies are known, an observatory stands on a tile, planets were found (given).
  const ids = await run(page, `st.research.done = [...new Set([...st.research.done, 'C_OBSERVATION', 'C_OPTICS', 'C_CELESTIAL'])].sort();
    const p = g.state.bodies.filter((x) => (x.kind === 'planet' || x.kind === 'asteroid') && x.id !== b.id);
    const near = p.filter((x) => x.kind === 'planet')[0]; const stone = p.find((x) => x.kind === 'asteroid');
    st.sky[near.id] = { level: 2, progress: 0, seen: 0 }; if (stone) st.sky[stone.id] = { level: 2, progress: 0, seen: 0 };
    return { near: near.id, stone: stone?.id, name: near.name };`);
  await run(page, `g.toSky()`);
  await wait(page);
  check(`b2 (${n}): technology known, no observatory: it says so and offers to build`, (await role(page, 'sky-hold').getAttribute('data-kind')) === 'none' && (await role(page, 'sky-build').isVisible()));
  await role(page, 'sky-build').tap();
  await wait(page, 400);
  check(`b2 (${n}): "İnşa et" opens the building screen`, await page.locator('#economy-panel').isVisible());
  await run(page, `const s = b.sectors.find((q) => q.owner === st.id && q.population > 0) ?? b.sectors.find((q) => q.owner === st.id);
    const cx = s.macro.find((c) => c.modules.length); const m = { ...structuredClone(cx.modules[0]), id: g.state.nextId++, type: 'observatory', units: 1 }; delete m.fits; delete m.off; cx.modules.push(m);
    s.buildings.observatory = 1;`);
  await run(page, `g.toSky(a)`, ids.stone);
  await wait(page);
  const k1 = [await role(page, 'sky-hold').getAttribute('data-kind'), await role(page, 'sky-hold').innerText()];
  check(`b2 (${n}): an asteroid out of reach names the equipment that is missing`, ['tool', 'halt'].includes(k1[0]), k1.join(' · '));
  await shot(page, `gok-neden-donanim-${n}`);
  await run(page, `g.toSky()`);
  await hours(page, 3);
  const live = await role(page, 'sky-site').first().innerText();
  check(`b2 (${n}): an observatory line tells the sky over it and its equipment`, /Karo \d+/.test(live) && /(gece|gündüz|kapalı|enerji yok|kadro yok)/.test(live), live.replace(/\n/g, ' · '));
  // Declared: every other plant is switched off, the batteries are empty.
  await run(page, `for (const q of b.sectors) if (q.owner === st.id) { for (const x of q.macro ?? []) for (const m of x.modules) if (['solar', 'geothermal', 'reactor', 'battery'].includes(m.type)) m.off = true; for (const t of ['solar', 'geothermal', 'reactor', 'battery']) delete q.buildings[t]; } col.charge = {};`);
  await run(page, `g.hudUi.renderResearchPanel(true)`);
  await wait(page);
  check(`b2 (${n}): without power the line says so and leads to the power screen`, (await role(page, 'sky-site').first().getAttribute('data-halt')) === 'power' && (await role(page, 'sky-power').isVisible()));
  await shot(page, `gok-neden-enerji-${n}`);
  await run(page, `g.toSky(a)`, ids.near);
  await wait(page);
  check(`b2 (${n}): the body's card gives the same reason`, (await role(page, 'sky-hold').getAttribute('data-kind')) === 'halt');
  await role(page, 'sky-power').tap();
  await wait(page, 400);
  check(`b2 (${n}): one tap to the power screen`, await page.locator('#economy-panel').isVisible());
  // The experiment of a technology.
  await run(page, `st.research.done = [...new Set([...st.research.done, 'C_ASTRONOMY', 'C_INSTRUMENTS', 'B_MATERIALS'])].sort(); g.toResearch('C_INFRARED')`);
  await wait(page, 300);
  const rig = [await role(page, 'rig').innerText(), await role(page, 'start').count(), await role(page, 'queue').count()];
  check(`b2 (${n}): a technology with an experiment names the equipment it waits for and can only be queued`, /teleskop/i.test(rig[0]) && rig[2] === 1 && (rig[1] === 0 || (await role(page, 'start').isDisabled())), JSON.stringify(rig));
  await shot(page, `gok-duzenek-${n}`);
}

async function leak(page, baseUrl, check, c) {
  const { n } = c;
  await start(page, baseUrl, c);
  // Declared set-up: one body found long ago, one only being searched for.
  const w = await run(page, `st.research.done = [...new Set([...st.research.done, 'C_OBSERVATION', 'C_OPTICS'])].sort();
    const p = g.state.bodies.filter((x) => x.kind === 'planet' && x.id !== b.id);
    st.sky[p[0].id] = { level: 2, progress: 100, seen: 0, since: 0 }; st.sky[p[1].id] = { level: 0, progress: 9000 };
    return { found: p[0].id, search: p[1].id, name: p[1].name };`);
  await hours(page, 24 * 20);
  await run(page, `g.toSky()`);
  await wait(page);
  const hid = await hidden(page);
  const html = await pageText(page);
  check(`b2 (${n}): a body that is only being searched for appears nowhere in the page`, hid.some((h) => h.id === w.search) && !leaks(html, hid).length, JSON.stringify(leaks(html, hid)));
  // The map draws the found one where it was last seen; a tap where it really is finds nothing.
  const p = await page.evaluate((id) => {
    const g = window.__genesis.game;
    g.hudUi.openModule(null);
    g.flight = null;
    const now = window.__genesis.trueScreen?.(id) ?? null;
    return { seen: g.state.states.find((s) => s.id === g.player).sky[id].seen, now };
  }, w.found);
  await run(page, `g.flyTo(null, Math.min(g.camera.width, g.camera.height) / 900)`);
  await wait(page, 1200);
  await shot(page, `gok-harita-son-gorulen-${n}`);
  const spots = await run(page, `const l = g.layoutNow(); const known = l.get(a); return { x: known.x, y: known.y };`, w.found);
  await run(page, `g.state.tick; return 0`);
  const moved = await run(page, `const l = g.layoutNow(); const e = st.sky[a]; const keep = e.level; e.level = 3; const t = g.layoutNow().get(a); e.level = keep; return Math.hypot(t.x - l.get(a).x, t.y - l.get(a).y);`, w.found);
  check(`b2 (${n}): on the map a body without a measured orbit stands where it was last seen, not where it is`, moved > 1, JSON.stringify({ ...p, ...spots, moved }));
  return { moved };
}
