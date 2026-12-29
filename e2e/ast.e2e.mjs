// ASTEROİT-1 e2e. `astnat`: an ordinary new game, nothing given, by taps on the normal screens: the own observatory finds and measures a
// stone, a miner is designed and built, a run is set up on the mining screen, the ore comes home into a store and is worked into a product.
// `ast`: the pieces of the screen at the sizes of a phone. Chromium emulation of a phone: a real device is NOT run here.
import { mkdir, readFile } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/ASTEROIT-1/', import.meta.url).pathname;
export const hudScale = (page, k) => page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); }, k);
export const fits = (page, sel) => page.locator(sel).first().evaluate((e) => {
  const r = e.getBoundingClientRect();
  return { ok: r.width > 40 && r.height > 40 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && e.scrollWidth <= e.clientWidth + 1, box: [r.left, r.top, r.right, r.bottom].map(Math.round), scroll: e.scrollWidth - e.clientWidth };
});
/** Buttons of the panel that are hard to hit with a thumb: under 28 px. */
export const small = (page, sel) => page.locator(sel).first().evaluate((p) => [...p.querySelectorAll('button')].map((b) => [b.dataset.role, b.getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 28 || r.width < 28)).map(([k, r]) => `${k} ${Math.round(r.width)}x${Math.round(r.height)}`));

export async function phone(browser, width, check, part) {
  const ctx = await browser.newContext({ viewport: { width, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 400)));
  const role = (r) => page.locator(`[data-role="${r}"]`);
  return {
    ctx, page, errors, role,
    say: (n, ok, d = '') => check(`${part}: ${n}`, ok, typeof d === 'string' ? d : JSON.stringify(d)),
    run: (js) => page.evaluate((js) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const col = st.life.colonies[0]; return new Function('g', 'st', 'col', 'b', js)(g, st, col, g.state.bodies.find((x) => x.id === col.bodyId)); }, js),
    tick: () => page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); if (g.hudUi.activeModule()) g.hudUi.renderModule(); g.hudUi.renderCard(); }),
    shot: (n) => page.screenshot({ path: `${SHOTS}${n}-${width}x360.png` }),
    text: async (r) => ((await role(r).count()) ? (await role(r).first().innerText()).replace(/\s+/g, ' ').trim() : ''),
  };
}
const NAT = [
  { width: 863, name: 'sucul mekanik', c: { seed: 'k11', pop: 500000, sea: true }, shop: 'workshop', first: 'B_SOLAR', days: 60 },
  { width: 640, name: 'sucul biyo', c: { seed: 'k7', pop: 500000, sea: true, bio: true }, shop: 'biolab', first: 'A_BIOMASS', days: 60 },
];
export async function runAstNat(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  await Promise.all(NAT.filter((q) => String(q.width).includes(process.env.E2E_CASE ?? '')).map(async (v) => {
    const h = await phone(browser, v.width, check, `astnat ${v.width}x360 ${v.name}`);
    const { page, role, say, run, tick, shot, text } = h;
    const log = { now: 0 };
    const until = async (key, js, days) => { log.now += await hours(page, 24 * days, js); log[key] = log.now; };
    const done = (t) => `st.research.done.includes('${t}')`;
    const own = 'g.state.bodies.find((x) => x.id === col.bodyId).sectors.filter((q) => q.owner === st.id)';
    const stone = '(() => g.state.bodies.find((x) => x.kind === "asteroid" && x.orbit?.parentId === col.bodyId))()';
    try {
      await start(page, baseUrl, v.c);
      await hudScale(page, 100);
      const at0 = await run(`return { craft: g.state.units.filter((u) => u.spaceflight).length, stone: st.sky?.[${stone}.id]?.level ?? 0, tech: ${done('C_ASTEROID')}, runs: (st.runs ?? []).length }`);
      say('an ordinary start: no craft, no run, no research for it, the stone not measured', !at0.craft && !at0.runs && !at0.tech && at0.stone < 3, at0);
      // The own tiles look after themselves; the ordinary player command, as in `b2` and `uzanat`.
      await run(`const go = (cmd) => g.session.submit({ issuer: g.player, cmd });
        go({ type: 'research', op: 'focus', focus: 'space' }); go({ type: 'research', op: 'prio', focus: 'space' });
        for (const q of b.sectors) if (q.owner === st.id) go({ type: 'zone', bodyId: b.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20000 });`);
      const chain = async (t) => {
        if (await run(`return ${done(t)}`)) return;
        await page.evaluate((t) => window.__genesis.game.toResearch(t), t);
        const go = page.locator('#module-panel').locator('[data-role="chain"], [data-role="start"], [data-role="queue"]').first();
        // In the queue already: nothing left to tap.
        if ((await go.count()) && (await go.isEnabled())) await go.tap();
        await tick();
      };
      await chain(v.first);
      await until('first', done(v.first), 20);
      await chain('C_ASTEROID');
      await until('observation', done('C_OBSERVATION'), 40);
      // 1. The own observatory: aimed from the sky screen at what stands in the way and then at the stone.
      const eye = `${own}.some((q) => q.buildings.observatory)`;
      await until('observatory', eye, 12);
      say('the colony has an observatory of its own', await run(`return ${eye}`), log);
      const aim = async (id) => {
        await page.evaluate((id) => window.__genesis.game.toSky(id), id);
        const b = role('sky-aim');
        if ((await b.count()) && (await b.isEnabled())) { await b.tap(); await tick(); }
      };
      for (let d = 0; d < 40 && !(await run(`return st.sky[${stone}.id]?.level >= 3`)); d++) {
        const id = await run(`const l = (x) => st.sky[x.id]?.level ?? 0; const m = g.state.bodies.find((x) => x.kind === 'moon' && x.orbit?.parentId === col.bodyId && [1, 2].includes(l(x))); return (m ?? (l(${stone}) ? ${stone} : null))?.id ?? null`);
        if (id !== null && (await run(`return st.skyPlan?.target !== ${id}`))) {
          await aim(id);
          if (!log.shotFound && (await run(`return ${stone}.id === ${id}`))) { log.shotFound = 1; await shot('n1-sky-found'); }
          await chain('C_ASTEROID');
        }
        await until('measured', `st.sky[${stone}.id]?.level >= 3`, 1);
      }
      await page.evaluate((id) => window.__genesis.game.toSky(id), await run(`return ${stone}.id`));
      await page.waitForTimeout(300);
      await shot('n2-sky-measured');
      const card = (await role('sky-card').innerText()).replace(/\s+/g, ' ');
      say('its orbit is measured; the card tells what it is and leads to the mining screen', /asteroit/.test(card) && (await page.locator('[data-role="errand"][data-job="mine"]').count()) === 1, card.slice(0, 260));
      say('and says that ore is not read from here', /yerinde/.test(await text('sky-limit')), await text('sky-limit'));
      await page.locator('[data-role="errand"][data-job="mine"]').tap();
      await role('mines-form').waitFor();
      const name = await run(`return ${stone}.name`);
      say('the way there opens the form with this stone chosen', (await page.locator('[data-role="mines-target"].active').innerText()) === name, await text('mines-about'));
      say('nothing is told of its ground', /belirsiz/.test(await text('mines-unread')) && !(await role('mines-lode').count()), await text('mines-unread'));
      await shot('n3-mines-no-craft');
      // 2. Research done; the miner flown there beforehand by the screen, saved as an own design and built.
      await until('research', `${done('C_ASTEROID')} && ${done('C_LAUNCH')}`, 40);
      await page.evaluate((id) => window.__genesis.game.hudUi.openMines(id), await run(`return ${stone}.id`));
      for (let d = 0; d < 8; d++) {
        await role('mines-try').tap();
        await page.waitForTimeout(300);
        if (/eve \d+ t/.test(await page.locator('[data-role="mines-offer"][data-tpl="sp_miner"]').innerText())) break;
        await until('design', 'false', 1);
      }
      const offer = page.locator('[data-role="mines-offer"][data-tpl="sp_miner"]');
      say('the ready miner was flown there and back: it brings tonnes home', /eve \d+ t/.test(await offer.innerText()), (await offer.innerText()).replace(/\s+/g, ' '));
      await offer.scrollIntoViewIfNeeded();
      await shot('n4-mines-offer');
      await offer.locator('[data-role="mines-use"]').tap();
      await tick();
      const pad = `${own}.some((q) => q.buildings.launchpad)`;
      let ordered = false;
      for (let d = 0; d < 40 && !(ordered && (await run(`return ${pad} && !!col.yard?.ready.length`))); d++) {
        for (const r of [`space-build-${v.shop}-go`, 'space-build-launchpad-go']) {
          const b = role(r);
          if ((await b.count()) && !(await b.isDisabled())) { await b.tap(); await tick(); }
        }
        if (!ordered && !(await role('space-build').isDisabled())) { ordered = true; await role('space-build').tap(); await tick(); await shot('n5-build'); }
        const wait = await run('return col.yard?.orders[0]?.wait ?? ""');
        if (wait) (log.waits ??= new Set()).add(wait);
        await until('built', `${pad} && !!col.yard?.ready.length`, 1);
      }
      if (log.waits) log.waits = [...log.waits];
      const craft = await run('return col.yard?.ready[0]?.id ?? null');
      say('it is built from the own stock and there is a pad', craft !== null, log);
      // 3. The run: tried, then started with one tap.
      await page.evaluate((id) => window.__genesis.game.hudUi.openMines(id), await run(`return ${stone}.id`));
      await page.locator(`[data-role="mines-craft"][data-craft="${craft}"]`).tap();
      const tryWay = async () => {
        await role('mines-check').tap();
        await page.waitForFunction(() => /^[✓✗]/.test(document.querySelector('[data-role="mines-check-text"]')?.textContent ?? ''));
        return text('mines-check-text');
      };
      let trial = await tryWay();
      // Two tonnes at the least where the trial says it can.
      const least = /en çok ([2-9]|\d\d) t/.test(trial) ? 2 : 1;
      if (least === 2) { await role('mines-min-more').tap(); trial = await tryWay(); }
      say('the way is flown beforehand: there, back, and the load', /^✓ varış .*dönüş .*eve en çok [1-9]\d* t|^✗ varış .*dönüş .*eve en çok 0 t getirir · şu anki konumların hesabıdır: görev, yükle dönülebilen bir saati yerinde bekler/.test(trial), trial);
      await role('mines-check-text').scrollIntoViewIfNeeded();
      await shot('n6-mines-form');
      await role('mines-start').tap();
      await tick();
      const begun = await run('const r = st.runs?.[0]; return r && { to: r.to, craft: r.craft, minT: r.minT, repeat: !!r.repeat }');
      say('the run stands', begun?.craft === craft && begun.minT === least && begun.repeat, begun ?? null);
      const before = await run(`const s = ${stone}; const out = {}; for (const q of s.sectors) for (const l of [q.surface, q.underground]) for (const [k, t] of Object.entries(l)) out[k] = (out[k] ?? 0) + t; return out`);
      await until('launched', `g.state.units.some((u) => u.id === st.runs?.[0]?.craft)`, 30);
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.openMines(); });
      await shot('n7-run-card');
      await until('anchored', 'g.state.units.find((u) => u.id === st.runs?.[0]?.craft)?.spaceflight.landed?.held', 20);
      const held = await run('const u = g.state.units.find((u) => u.id === st.runs[0].craft); return { on: u.bodyId, ...u.spaceflight.landed }');
      say('it holds on to the stone with its anchor', held.held === true && held.speedMs < 2, held);
      await until('digging', `g.state.units.find((u) => u.id === st.runs?.[0]?.craft)?.craft?.work?.op === 'dig'`, 20);
      await role('mine-run-craft').tap();
      await page.waitForTimeout(1200);
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.cardKey = ''; g.hudUi.renderCard(); });
      say('its card tells the ground, the hold and what it does', /Kazıyor/.test(await text('mine-work-now')) && /zeminine tutunuyor/.test(await text('mission-landed')), `${await text('mission-landed')} | ${await text('mine-work-now')} | ${await text('mine-work-lode')}`);
      say('the card fits the screen', (await fits(page, '#card')).ok, await fits(page, '#card'));
      await shot('n8-digging');
      await until('first', 'st.runs?.[0]?.trips >= 1', v.days);
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.openMines(); });
      const got = await run(`const s = ${stone}; const now = {}; for (const q of s.sectors) for (const l of [q.surface, q.underground]) for (const [k, t] of Object.entries(l)) now[k] = (now[k] ?? 0) + t; const r = st.runs?.[0]; return { trips: r?.trips, t: r?.t, now, held: (g.state.units.find((u) => u.id === r?.craft) ?? col.yard?.ready.find((x) => x.id === r?.craft))?.craft?.cargo ?? {} }`);
      const dug = Object.fromEntries(Object.keys(before).map((k) => [k, before[k] - (got.now[k] ?? 0)]).filter(([, t]) => t));
      const sum = (o) => Object.values(o).reduce((a, t) => a + t, 0);
      say('the ore came home into a store; what left the stone is what was delivered', got.trips === 1 && got.t > 0 && sum(dug) === got.t + sum(got.held), { dug, ...got, now: undefined, log });
      await shot('n9-delivered');
      say('the craft is in the yard: its card on the map is gone, not left empty', await page.evaluate(() => { const c = document.querySelector('#card'); return !c || c.classList.contains('hidden') || c.textContent.trim().length > 5; }));
      await until('second', 'st.runs?.[0]?.trips >= 2 || !st.runs?.length', v.days);
      say('without another order it flew again and delivered again', (await run('return st.runs?.[0]?.trips ?? 0')) >= 2, `${await text('mine-run-sum')} ${JSON.stringify(log)}`);
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.renderModule(); });
      await shot('n10-second');
      say('nobody lives on the stone, no store below zero, no crisis', await run(`return ${stone}.sectors.every((q) => q.owner === null && !q.population) && st.life.colonies.length === 1 && Object.values(col.stock).every((x) => x >= 0) && col.food >= 0`));
      say('no page error', !h.errors.length, h.errors.join('; '));
    } catch (error) {
      await page.screenshot({ path: `${outDir}/astnat-${v.width}-stopped.png` }).catch(() => {});
      say('flow completed', false, `${String(error).slice(0, 600)} ${JSON.stringify(log)} ${h.errors.join('; ')}`);
    } finally {
      await h.ctx.close();
    }
  }));
}

/** Set-up of `ast`, declared: every technology, stores of the materials, and the orbits of the moons and of the caught stone given as measured.
 *  Design, building, launch and the run are ordinary commands after that; what is checked is the screen. */
export const setUp = (page, techs) => page.evaluate((techs) => {
  const g = window.__genesis.game;
  const st = g.state.states.find((s) => s.id === g.player);
  st.research.done = techs;
  const col = st.life.colonies[0];
  const body = g.state.bodies.find((b) => b.id === col.bodyId);
  const store = col.stores.find((q) => body.sectors[q.sector].buildings.workshop) ?? col.stores[0];
  for (const [m, t] of [['steel', 900], ['components', 160], ['fuel', 900], ['wire', 60], ['highAlloy', 40], ['composite', 60], ['refractory', 40], ['silicate', 300], ['carbon', 30], ['ceramic', 40], ['cell', 40], ['semiconductor', 40]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; }
  for (const b of g.state.bodies) if (b.orbit?.parentId === body.id) st.sky[b.id] = { level: 3, progress: 0 };
  const stone = g.state.bodies.find((b) => b.kind === 'asteroid' && b.orbit?.parentId === body.id);
  g.hudUi.openSpace(store.sector);
  return { stone: stone?.id, name: stone?.name, home: body.id };
}, techs);

export async function runAst(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const techs = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
  await Promise.all([640, 863].map(async (width) => {
    const h = await phone(browser, width, check, `ast ${width}x360`);
    const { page, role, say, run, tick, shot, text } = h;
    const cdp = await h.ctx.newCDPSession(page);
    const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const cam = () => page.evaluate(() => { const g = window.__genesis.game; const c = g.camera; return { cx: c.cx, cy: c.cy, zoom: c.zoom, stones: g.lastRenderStats?.stones ?? null, sel: g.selection ?? null }; });
    const spot = (id) => page.evaluate((id) => { const g = window.__genesis.game; const v = g.visOf(id); const p = g.camera.worldToScreen(v); return { x: p.x, y: p.y, r: v.r * g.camera.zoom, rot: g.camera.rot }; }, id);
    try {
      await start(page, baseUrl, { seed: 'k11', pop: 500000, sea: true });
      // 1. Before anything was observed: the screen says that nothing is known, and tells no number and no name.
      const hidden = await run("return g.state.bodies.filter((x) => x.kind === 'asteroid' && !(st.sky?.[x.id]?.level > 0)).map((x) => x.name)");
      await page.evaluate(() => window.__genesis.game.flyTo(null, 0));
      await page.waitForTimeout(1500);
      const far0 = await cam();
      say('no sign of a stone nobody has found', hidden.length > 0 && !(far0.stones?.signs), { hidden: hidden.length, stones: far0.stones });
      await run('g.hudUi.openMines()');
      await role('mines-new').tap();
      const page0 = await page.locator('#module-panel').innerText();
      say('the mining screen names none of them', /Bilinen bir asteroit yok/.test(page0) && !hidden.some((n) => page0.includes(n)), page0.replace(/\s+/g, ' ').slice(0, 220));
      await run('g.hudUi.openModule(null); g.toSky()');
      await page.waitForTimeout(300);
      const all = await page.evaluate(() => document.body.innerText);
      say('nor does the sky screen, or anything else on the page', all.length > 100 && !hidden.some((n) => all.includes(n)), all.replace(/\s+/g, ' ').slice(0, 160));
      // 2. Set up (declared above).
      const w = await setUp(page, techs);
      await run(`g.hudUi.openMines(${w.stone})`);
      const shown = async (name, sel, touch = true) => {
        for (const k of [70, 120, 100]) {
          await hudScale(page, k);
          await page.waitForTimeout(120);
          const f = await fits(page, sel);
          const s = touch && k === 100 ? await small(page, sel) : [];
          say(`HUD ${k}%: ${name} fits${k === 100 ? ', its buttons can be hit' : ''}`, f.ok && !s.length, { ...f, small: s });
          if (k !== 100) await shot(`${name.replace(/\W+/g, '-')}-hud${k}`);
        }
      };
      await shown('mining form', '#module-panel');
      await role('mines-try').tap();
      await page.waitForFunction(() => document.querySelector('[data-role="mines-offer-line"]'));
      await page.locator('[data-role="mines-offer"][data-tpl="sp_miner"] [data-role="mines-use"]').tap();
      await tick();
      if (await role('space-build-launchpad-go').count()) { await role('space-build-launchpad-go').tap(); await tick(); }
      await role('space-build').tap();
      await tick();
      await hours(page, 24 * 60, "col.yard?.ready.length && g.state.bodies.find((b) => b.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings.launchpad)");
      await run(`g.hudUi.openMines(${w.stone})`);
      await role('mines-start').tap();
      await tick();
      say('one tap starts the run', (await role('mine-run').count()) === 1, await text('mine-run'));
      await shown('run card', '#module-panel');
      // 3. The run obeys the buttons.
      await role('mine-run-pause').tap();
      await tick();
      const held = await run('return st.runs[0].paused === true');
      await hours(page, 24);
      say('paused: a day later nothing was started', held && (await run('return !!col.yard.ready.length && !col.yard.ready[0].launch && !col.yard.ready[0].move')), await text('mine-run-note'));
      await run('g.hudUi.renderModule()');
      await role('mine-run-resume').tap();
      await role('mine-run-repeat').tap();
      await tick();
      say('resumed, and told to fly once only', await run('return !st.runs[0].paused && !st.runs[0].repeat'), await text('mine-run-facts'));
      await run('g.hudUi.renderModule()');
      await role('mine-run-repeat').tap();
      await tick();
      const u = 'g.state.units.find((q) => q.id === st.runs?.[0]?.craft)';
      await hours(page, 24 * 30, `${u}?.bodyId === ${w.stone} && st.sounded?.[${w.stone}]?.length >= 3`);
      await run(`g.hudUi.openModule(null); g.hudUi.focusUnit(${u}.id); g.hudUi.cardKey = ''; g.hudUi.renderCard()`);
      say('in orbit its card tells how far the look from above has come', /\d+\/12 karo/.test(await text('mission-survey')), `${await text('mission-survey')} | ${await text('mission-signs')}`);
      await hours(page, 24 * 10, `${u}?.craft?.work?.op === 'dig'`);
      // 4. The small body close by: it turns, its tiles can be chosen, the craft hangs on it.
      await run(`g.hudUi.focusUnit(${u}.id); g.hudUi.cardKey = ''; g.hudUi.renderCard(); g.flyTo(${w.stone}, g.bodyZoom(${w.stone}))`);
      await page.waitForTimeout(1500);
      await shown('craft card', '#card');
      await shot('a1-stone');
      const at = await run(`return ${u}.spaceflight.landed.sector`);
      await run(`g.selection = null; g.hudUi.renderCard(); g.focusSurface(${w.stone}, ${at}, 1 / 2)`);
      await page.waitForTimeout(1600);
      await shot('a2-miner-close');
      await page.evaluate((id) => { const g = window.__genesis.game; g.flyTo(id, g.bodyZoom(id)); }, w.stone);
      await page.waitForTimeout(1500);

      const p = await spot(w.stone);
      if (!(p.r > 0 && p.x > 0 && p.x < width && p.y > 0 && p.y < 360)) throw new Error(JSON.stringify(p));
      await page.touchscreen.tap(p.x + p.r * 0.86, p.y);
      await page.waitForTimeout(200);
      const c1 = await cam();
      say('a tap on its ground chooses that tile', c1.sel?.kind === 'sector' && c1.sel.bodyId === w.stone, c1.sel);
      const card = (await page.locator('#card').innerText()).replace(/\s+/g, ' ');
      say('its card tells of no air, sea or people', !/okyanus|biyosfer|nüfus \d/i.test(card), card.slice(0, 260));
      await shot('a3-tile');
      await page.locator('#card [data-role="errand"][data-job="mine"]').tap();
      say('and leads to the mining screen of this stone', (await role('mines-body').inputValue().catch(() => '')) === String(w.stone) || (await page.locator('#module-panel').innerText()).includes(w.name), w.name);
      await run('g.hudUi.openModule(null)');
      await page.waitForTimeout(200);
      // 5. Pinch, pan, long press.
      await tp('touchStart', [[p.x - 30, p.y], [p.x + 30, p.y]]);
      for (let i = 1; i <= 8; i++) { await tp('touchMove', [[p.x - 30 - i * 5, p.y], [p.x + 30 + i * 5, p.y]]); await page.waitForTimeout(30); }
      await tp('touchEnd', []);
      await page.waitForTimeout(200);
      const c2 = await cam();
      say('two fingers zoom in on it', c2.zoom > c1.zoom * 1.6, [c1.zoom, c2.zoom]);
      const o1 = await spot(w.stone);
      // (Off its middle: there a finger has no angle to turn it by, as on every followed body.)
      await tp('touchStart', [[p.x - 120, p.y]]);
      for (let i = 1; i <= 8; i++) { await tp('touchMove', [[p.x - 120, p.y - i * 8]]); await page.waitForTimeout(30); }
      await tp('touchEnd', []);
      await page.waitForTimeout(200);
      const o2 = await spot(w.stone);
      say('one finger turns the followed stone under the view', Math.abs(o2.rot - o1.rot) > 0.05 || Math.hypot(o2.x - o1.x, o2.y - o1.y) > 15, [o1, o2]);
      await run('g.selection = null; g.hudUi.renderCard()');
      await tp('touchStart', [[o2.x, o2.y]]);
      await page.waitForTimeout(750);
      await tp('touchEnd', []);
      await page.waitForTimeout(200);
      const c3 = await cam();
      say('a long press opens what lies there', c3.sel !== null || (await page.locator('#details:not(.hidden)').count()) > 0, c3.sel);
      await page.evaluate(() => { document.querySelector('#details')?.classList.add('hidden'); });
      // 6. The own run shows on the map only with the activity layer on.
      await page.evaluate(([id]) => { const g = window.__genesis.game; g.selection = null; g.hudUi.renderCard(); g.flyTo(id, g.bodyZoom(id) * 0.012); }, [w.home]);
      await page.waitForTimeout(1500);
      const layer = async (on) => { await run(`g.settings.activity = ${on}`); await page.waitForTimeout(250); return (await cam()).stones; };
      const off = await layer(false);
      await shot('a4-map');
      const on = await layer(true);
      await shot('a5-map-activity');
      say('the run has its sign at the stone, with the activity layer only', off?.signs >= 1 && off.runs === 0 && on?.runs === 1, { off, on });
      await layer(false);
      // 7. Given up: craft and load stay where they are.
      await run('g.hudUi.openMines()');
      const was = await run(`const q = ${u}; return { id: q.id, sector: q.spaceflight.landed?.sector }`);
      await role('mine-run-cancel').tap();
      await tick();
      say('given up, the run is gone and the craft stays where it holds on', await run(`const q = g.state.units.find((x) => x.id === ${was.id}); return !st.runs?.length && q.bodyId === ${w.stone} && q.spaceflight.landed?.sector === ${was.sector}`), was);
      // 8. A belt of two hundred, all known (the classic start hides nothing): signs join, the picture stays quick.
      await page.goto(`${baseUrl}?seed=belt&asteroids=200`);
      await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
      await page.evaluate(() => { const g = window.__genesis.game; g.setSpeed(0); g.settings.autoQuality = false; g.settings.symbols = true; const star = g.state.bodies.find((b) => b.kind === 'star'); g.flyTo(star.id, 0); });
      await page.waitForTimeout(1800);
      const belt = await cam();
      const known = await page.evaluate(() => window.__genesis.game.state.bodies.filter((b) => b.kind === 'asteroid').length);
      say('two hundred stones: far off their signs join into a few with a count', known >= 200 && belt.stones.signs > 0 && belt.stones.signs + belt.stones.joined <= known && belt.stones.joined > belt.stones.signs, { known, ...belt.stones });
      await shot('a6-belt');
      await page.evaluate(() => { const g = window.__genesis.game; const b = g.state.bodies.find((x) => x.kind === 'asteroid'); g.flyTo(b.id, g.camera.zoom * 14); });
      await page.waitForTimeout(1800);
      const near = await cam();
      say('closer, they come apart', near.stones.signs > 0 && near.stones.joined < belt.stones.joined, near.stones);
      await shot('a7-belt-near');
      say('no page error', !h.errors.length, h.errors.join('; '));
    } catch (error) {
      await page.screenshot({ path: `${outDir}/ast-${width}-stopped.png` }).catch(() => {});
      say('flow completed', false, `${String(error).slice(0, 600)} ${h.errors.join('; ')}`);
    } finally {
      await h.ctx.close();
    }
  }));
}
