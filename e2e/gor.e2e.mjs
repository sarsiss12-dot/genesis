// KOLONİ-1.1 (K11-02) e2e: a body is picked, a job is picked, and one card sees it through. `gornat`: an ordinary new game, nothing given,
// by taps (640x360, emulated phone) and by mouse (1280x720): the moon is measured by the own observatory, its card on the map says what is
// missing and opens it, the probe is ordered from the same card, flies, and the notice of its end leads back to the moon. `gor`: the pieces
// at the sizes of a phone and three sizes of the HUD, from given stores (declared: technologies, stores, orbits, seen ground).
// Chromium emulation: a real device and a real new player are NOT run here.
import { mkdir, readFile } from 'node:fs/promises';
import { fits, hudScale, phone, setUp, small } from './ast.e2e.mjs';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/KOLONI-1-1/', import.meta.url).pathname;
const near = "g.state.bodies.filter((x) => x.kind === 'moon' && x.orbit?.parentId === col.bodyId).sort((p, q) => p.orbit.radiusKm - q.orbit.radiusKm)";
const job = (page, j, at = '') => page.locator(`${at} [data-role="errand"][data-job="${j}"]`.trim());
const trial = async (page, h) => {
  await h.role('settle-try').click();
  await page.waitForFunction(() => { const e = document.querySelector('[data-role="settle-trial"]'); return e && /^[✓✗]/.test(e.textContent); }, null, { timeout: 60000 });
  return h.text('settle-trial');
};
async function desk(browser, check, part) {
  const h = await phone(browser, 863, check, part);
  await h.ctx.close();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: true }); // the shared start helper taps; everything after it is a mouse click
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 400)));
  const role = (r) => page.locator(`[data-role="${r}"]`);
  return {
    ...h, ctx, page, errors, role,
    run: (js) => page.evaluate((js) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const col = st.life.colonies[0]; return new Function('g', 'st', 'col', 'b', js)(g, st, col, g.state.bodies.find((x) => x.id === col.bodyId)); }, js),
    tick: () => page.evaluate(() => { const g = window.__genesis.game; g.session.tick(); if (g.hudUi.activeModule()) g.hudUi.renderModule(); g.hudUi.renderCard(); }),
    text: async (r) => ((await role(r).count()) ? (await role(r).first().innerText()).replace(/\s+/g, ' ').trim() : ''),
  };
}
/** Where a body stands on the screen, once it is drawn there. */
const spot = (page, id) => page.evaluate((id) => {
  const g = window.__genesis.game;
  g.hudUi.openModule(null);
  g.selection = null;
  const home = g.state.bodies.find((x) => x.id === id).orbit.parentId;
  g.flyTo(home, Math.min(innerWidth, innerHeight) / (2.6 * g.state.bodies.find((x) => x.id === id).orbit.radiusKm));
}, id);

const NAT = [
  { width: 640, name: 'dokunmatik, karasal mekanik', c: { seed: 's11', pop: 500000 }, shop: 'workshop', first: 'B_SOLAR' },
  { width: 1280, name: 'masaüstü, sucul biyo', c: { seed: 's11', pop: 500000, sea: true, bio: true }, shop: 'biolab', first: 'A_BIOMASS' },
];
export async function runGorNat(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  await Promise.all(NAT.filter((q) => String(q.width).includes(process.env.E2E_CASE ?? '')).map(async (v) => {
    const part = `gornat ${v.width} ${v.name}`;
    const h = v.width === 1280 ? await desk(browser, check, part) : await phone(browser, v.width, check, part);
    const { page, role, say, run, tick, text } = h;
    const shot = (n) => page.screenshot({ path: `${SHOTS}${n}-${v.width}.png` });
    const log = { now: 0, taps: 0 };
    const until = async (key, js, days) => { log.now += await hours(page, 24 * days, js); log[key] = log.now; };
    const done = (t) => `st.research.done.includes('${t}')`;
    const own = 'g.state.bodies.find((x) => x.id === col.bodyId).sectors.filter((q) => q.owner === st.id)';
    const click = async (l) => { log.taps++; await l.click(); };
    try {
      await start(page, baseUrl, v.c);
      await hudScale(page, 100);
      const at0 = await run(`return { craft: g.state.units.filter((u) => u.spaceflight).length, voyages: (st.voyages ?? []).length, tech: ${done('C_LAUNCH')} }`);
      say('an ordinary start: no craft, no voyage, no research for it', !at0.craft && !at0.voyages && !at0.tech, at0);
      await run(`const go = (cmd) => g.session.submit({ issuer: g.player, cmd });
        go({ type: 'research', op: 'focus', focus: 'space' }); go({ type: 'research', op: 'prio', focus: 'space' });
        for (const q of b.sectors) if (q.owner === st.id) go({ type: 'zone', bodyId: b.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20000 });`);
      const begin = async () => {
        const go = page.locator('#module-panel').locator('[data-role="chain"], [data-role="start"], [data-role="queue"]').first();
        if ((await go.count()) && (await go.isEnabled())) await go.click();
        await tick();
      };
      const chain = async (t) => { if (await run(`return ${done(t)}`)) return; await page.evaluate((t) => window.__genesis.game.toResearch(t), t); await begin(); };
      await chain(v.first);
      await until('first', done(v.first), 20);
      await chain('C_OBSERVATION');
      await until('observatory', `${own}.some((q) => q.buildings.observatory)`, 40);
      const moon = await run(`return ${near}[0].id`);
      const name = await run(`return ${near}[0].name`);
      // 1. A moon that was seen but not measured says so, and nothing else.
      await until('seen', `(st.sky?.[${moon}]?.level ?? 0) >= 1`, 10);
      if (await run(`return st.sky?.[${moon}]?.level < 3`)) {
        await page.evaluate((id) => window.__genesis.game.onGoto({ to: 'body', bodyId: id }), moon);
        await role('errands').waitFor();
        const t = await text('errands');
        say('before its orbit is measured only that is said', (await role('errand').count()) === 1 && /ölçülmedi/.test(t) && (await role('errand').isDisabled()), t);
        await shot('t1-unmeasured');
        await click(role('errand-sky'));
        await click(role('sky-aim'));
        await tick();
      }
      for (let d = 0; d < 60 && !(await run(`return st.sky?.[${moon}]?.level >= 3`)); d++) {
        await page.evaluate((id) => window.__genesis.game.toSky(id), moon);
        const b = role('sky-aim');
        if ((await run(`return st.skyPlan?.target !== ${moon}`)) && (await b.count()) && (await b.isEnabled())) { await b.click(); await tick(); }
        // From two sightings to an orbit it takes a technology: the card on the map names it.
        if (!log.celestial && (await run(`return st.sky?.[${moon}]?.level === 2 && !${done('C_CELESTIAL')}`))) {
          log.celestial = log.now;
          await page.evaluate((id) => window.__genesis.game.onGoto({ to: 'body', bodyId: id }), moon);
          await page.waitForTimeout(400);
          say('an orbit that cannot be measured yet names the technology for it', /ölçülmedi.*araştırılmalı/.test(await text('errands')), await text('errands'));
          await click(page.locator('#card [data-role="errands"] [data-role="tech-link"]').first());
          await begin();
        }
        await until('measured', `st.sky?.[${moon}]?.level >= 3`, 1);
      }
      // 2. Its card on the map: what is missing, and the way to it.
      await page.evaluate((id) => window.__genesis.game.onGoto({ to: 'body', bodyId: id }), moon);
      await page.waitForTimeout(700);
      const locked = await text('errands');
      log.sky = await run(`return [st.sky?.[${moon}], st.skyPlan, g.state.tick, g.selection]`);
      say('measured, its card lists the jobs and what each lacks', /Sonda gönder/.test(locked) && /araştırılmalı/.test(locked) && /Koloni kur/.test(locked), `${locked} ${JSON.stringify(log)}`);
      await shot('t2-locked');
      await click(page.locator('#card [data-role="errand-row"]').first().locator('[data-role="tech-link"]'));
      const card = (await page.locator('#module-panel').innerText()).replace(/\s+/g, ' ');
      say('one tap from there is the research itself', /Fırlatma|Yörünge/.test(card), card.slice(0, 160));
      await begin();
      await until('launch', done('C_LAUNCH'), 60);
      await page.evaluate((id) => window.__genesis.game.onGoto({ to: 'body', bodyId: id }), moon);
      await page.waitForTimeout(500);
      const l2 = page.locator('#card [data-role="errand-row"]').first().locator('[data-role="tech-link"]');
      if (await l2.count()) { await click(l2); await begin(); }
      await until('orbit', done('C_ORBIT'), 60);
      // 3. The task card, from the map; works and pad are ordered on it when they are missing.
      const open = async () => {
        await page.evaluate((id) => window.__genesis.game.onGoto({ to: 'body', bodyId: id }), moon);
        await page.waitForTimeout(300);
        await click(job(page, 'orbit', '#card'));
        await role('settle-form').waitFor();
      };
      await open();
      say('target and job are filled in', (await text('task-title')).includes(name) && /Yörünge keşfi/.test(await text('task-title')) && !(await role('settle-job').count()) && !(await role('settle-target').count()), await text('task-title'));
      await shot('t3-task');
      const works = `['launchpad', '${v.shop}'].every((k) => ${own}.some((q) => q.buildings[k]))`;
      for (let d = 0; d < 40 && !(await run(`return ${works}`)); d++) {
        for (const r of [`space-build-${v.shop}-go`, 'space-build-launchpad-go']) { const b = role(r); if ((await b.count()) && !(await b.first().isDisabled())) { await b.first().click(); await tick(); } }
        await until('works', works, 1);
        if (!(await role('settle-form').count())) await open();
      }
      say('what builds and launches it was ordered from the same card', await run(`return ${works}`), log);
      let t = '';
      for (let d = 0; d < 30 && !/^✓/.test(t); d++) {
        if (!(await role('settle-form').count())) await open();
        t = await trial(page, h);
        if (!/^✓/.test(t)) await until('wait', 'false', 1);
      }
      const plan = await text('settle-plan');
      say('the plan: craft, way, propellant left, power, price, works and pad, one way', /^✓ .*yol .*itici kalır/.test(t) && /Elektrik/.test(plan) && /Tek yön/.test(plan) && /iş-saat/.test(plan) && /Yapım: s\d+/.test(plan) && /Kalkış: s\d+/.test(plan), plan);
      await role('settle-plan').scrollIntoViewIfNeeded();
      await shot('t4-plan');
      say('nothing starts before it is agreed to', await role('settle-start').isDisabled());
      await click(role('settle-risk'));
      await click(role('settle-start'));
      await tick();
      await tick();
      const trip = await run('return st.voyages?.map((r) => ({ job: r.job, to: r.to }))');
      say('one order stands for the whole trip', trip?.length === 1 && trip[0].job === 'orbit' && trip[0].to === moon, trip);
      say('the screen turns to its steps', (await role('voyage-steps').count()) === 1 && /Yapım/.test(await text('voyage-steps')), await text('voyage-steps'));
      await until('building', '!!col.yard?.orders.length', 30);
      await page.evaluate(() => window.__genesis.game.hudUi.openSettle());
      await shot('t5-building');
      // Production leads back to the task.
      await click(role('settle-back'));
      if (await role('trip-link').count()) {
        await click(role('trip-link').first());
        say('from the works one tap is back at the task', (await page.locator('[data-role="voyage"].shown').count()) === 1, await text('voyage'));
      } else say('from the works one tap is back at the task', false, 'no link');
      await until('up', '!!st.voyages?.[0]?.away || !st.voyages', 60);
      const craft = await run('return st.voyages?.[0]?.craft ?? null');
      if (craft !== null) {
        await page.evaluate((id) => window.__genesis.game.onGoto({ to: 'unit', unitId: id }), craft);
        await page.waitForTimeout(500);
        say('the flight card names the task and leads to it', /Yörünge keşfi/.test(await text('card-trip')), await text('card-trip'));
        await shot('t6-flight');
      }
      // 4. The end, and back at the target.
      // These hours go through the game's own handler of events, as a drawn frame does.
      log.now += await page.evaluate(() => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); let n = 0; for (; n < 24 * 60 * 60 && st.voyages; n++) g.handleEvents(g.session.tick(), performance.now()); return Math.round(n / 60); });
      log.there = log.now;
      await page.waitForFunction(() => !!document.querySelector('[data-role="trip-end"]'), null, { timeout: 15000 });
      say('its end is told', /GÖREV BİTTİ/.test(await text('trip-end')) && (await text('trip-end')).includes(name), await text('trip-end'));
      await shot('t7-arrived');
      await click(role('trip-end-go'));
      await page.waitForTimeout(700);
      await until('mapped', `(st.mapped?.[${moon}]?.length ?? 0) > 0`, 20);
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.cardKey = ''; g.hudUi.renderCard(); });
      const after = await text('errands');
      say('the moon\'s card shows the craft there and what comes next', /yörüngede/.test(after) && /haritalandı|haritalıyor/.test(after) && /Yüzeye iniş/.test(after), after);
      await shot('t8-next');
      const n = await run('return { flying: g.state.units.filter((u) => u.owner === st.id && u.spaceflight).length, yard: (col.yard?.orders.length ?? 0) + (col.yard?.ready.length ?? 0) }');
      say('one probe was built for it, no more', n.flying === 1 && n.yard === 0, { ...n, log });
      say('no page error', !h.errors.length, h.errors.join('; '));
    } catch (error) {
      await page.screenshot({ path: `${outDir}/gornat-${v.width}-stopped.png` }).catch(() => {});
      say('flow completed', false, `${String(error).slice(0, 600)} ${JSON.stringify(log)} ${h.errors.join('; ')}`);
    } finally {
      await h.ctx.close();
    }
  }));
}

const CASES = [
  { width: 640, name: 'karasal mekanik', c: { seed: 's11', pop: 500000 }, shop: 'workshop' },
  { width: 863, name: 'sucul biyo', c: { seed: 's11', pop: 500000, sea: true, bio: true }, shop: 'biolab' },
];
export async function runGor(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const all = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
  await Promise.all(CASES.filter((q) => String(q.width).includes(process.env.E2E_CASE ?? '')).map(async (v) => {
    const h = await phone(browser, v.width, check, `gor ${v.width}x360 ${v.name}`);
    const { page, role, say, run, tick, text } = h;
    const shot = (n) => page.screenshot({ path: `${SHOTS}${n}-${v.width}.png` });
    const body = async (id) => { await page.evaluate((id) => window.__genesis.game.onGoto({ to: 'body', bodyId: id }), id); await page.waitForTimeout(700); };
    try {
      await start(page, baseUrl, v.c);
      await hudScale(page, 100);
      const w = await setUp(page, all);
      const moon = await run(`return ${near}[0].id`);
      await run(`for (const x of g.state.bodies) if (x.orbit?.parentId === col.bodyId) { (st.mapped ??= {})[x.id] = x.sectors.map((q) => q.index); st.sky[x.id].read = true; }
        const store = col.stores[0]; for (const [m, t] of [['biomass', 900], ['fuel', 900], ['steel', 100], ['components', 60]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; }`);
      // 1. A real tap on the moon as it stands on the map.
      await spot(page, moon);
      await page.waitForTimeout(1500);
      const p = await page.evaluate((id) => { const g = window.__genesis.game; for (let y = 60; y < innerHeight - 30; y += 4) for (let x = 60; x < innerWidth - 60; x += 4) { const r = g.pickAt({ x, y }); if (r?.kind === 'body' && r.bodyId === id && document.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y }; } return null; }, moon).catch(() => null);
      if (p) {
        await page.touchscreen.tap(p.x, p.y);
        await page.waitForTimeout(400);
        say('a tap on the moon opens its card with the jobs', (await page.locator('#card [data-role="errands"]').count()) === 1, await text('errands'));
      } else {
        await body(moon);
        say('the moon could be tapped on the map', false, 'not found on the screen');
      }
      const jobs = async () => page.locator('#card [data-role="errand"]').evaluateAll((l) => l.map((b) => b.dataset.job));
      await body(moon);
      say('a moon: probe, landing, settlement, outpost', JSON.stringify(await jobs()) === '["orbit","land","settle","post"]', await jobs());
      await body(w.stone);
      say('a stone: no settlement, but ore to fetch', JSON.stringify(await jobs()) === '["orbit","land","mine","post"]', await jobs());
      const gas = await run("return g.state.bodies.find((x) => x.surfaceKind === 'gas' && (st.sky?.[x.id]?.level ?? 0) >= 3)?.id ?? null");
      if (gas !== null) { await body(gas); say('a gas giant: only from orbit', JSON.stringify(await jobs()) === '["orbit"]', await jobs()); }
      for (const k of [70, 100, 120]) {
        await hudScale(page, k);
        await body(moon);
        const f = await fits(page, '#card');
        const s = await small(page, '#card');
        await role('errand').last().scrollIntoViewIfNeeded();
        const reach = await role('errand').last().evaluate((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return b === e || b.contains(e); });
        say(`HUD ${k}%: the card fits, its last job can be reached and hit`, f.ok && reach && (k === 70 || !s.length), { ...f, small: s, reach });
        await shot(`p1-card-hud${k}`);
        const at = await page.locator('#card').evaluate((e) => e.scrollTop);
        await hours(page, 3);
        say(`HUD ${k}%: hours pass and it stays where it was`, Math.abs((await page.locator('#card').evaluate((e) => e.scrollTop)) - at) < 3, at);
      }
      await hudScale(page, 100);
      // 2. The card of the job; what is chosen stays while time passes.
      await body(moon);
      await job(page, 'land', '#card').tap();
      await role('settle-form').waitFor();
      // What builds and launches it is ordered from the same card.
      const works = `['launchpad', '${v.shop}'].every((k) => g.state.bodies.find((x) => x.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings[k]))`;
      say('without works and pad the card offers both', (await run(`return ${works}`)) || (await role('space-build-launchpad-go').count()) === 1, await text('settle-form'));
      for (let d = 0; d < 20 && !(await run(`return ${works}`)); d++) {
        for (const r of [`space-build-${v.shop}-go`, 'space-build-launchpad-go']) { const x = role(r); if ((await x.count()) && !(await x.first().isDisabled())) { await x.first().tap(); await tick(); } }
        await hours(page, 24, works);
      }
      say('and they stand', await run(`return ${works}`));
      let t = await trial(page, h);
      for (let d = 0; d < 20 && !/^✓/.test(t); d++) { await hours(page, 24); t = await trial(page, h); }
      say('a landing is planned', /^✓/.test(t), `${t} | ${await text('settle-plan')}`);
      await role('settle-risk').tap();
      const top = await page.locator('#module-panel').evaluate((e) => [e, ...e.querySelectorAll('*')].find((x) => x.scrollTop > 0)?.scrollTop ?? 0);
      await hours(page, 5);
      const now = await page.locator('#module-panel').evaluate((e) => [e, ...e.querySelectorAll('*')].find((x) => x.scrollTop > 0)?.scrollTop ?? 0);
      say('agreed to and scrolled, both stay while hours pass', (await role('settle-risk').isChecked()) && Math.abs(top - now) < 3, { top, now });
      for (const k of [70, 100, 120]) {
        await hudScale(page, k);
        await page.waitForTimeout(200);
        const f = await fits(page, '#module-panel');
        const s = await small(page, '#module-panel [data-role="settle-form"]');
        await role('settle-start').scrollIntoViewIfNeeded();
        // A passing message may lie over the button: a tap must still reach it.
        await run(`g.toast('Gözlemevi: Planet 2 II yörüngesi ölçüldü · Kütle çekimi +12, Malzeme +8, Biyoloji +4 bilim')`);
        const reach = await role('settle-start').evaluate((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2) === b; });
        say(`HUD ${k}%: the task card fits, its start button can be hit`, f.ok && reach && (k === 70 || !s.length), { ...f, small: s, reach });
        await shot(`p2-task-hud${k}`);
      }
      await hudScale(page, 100);
      // Two taps, as fast as a finger can.
      const b = await role('settle-start').boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await tick();
      await tick();
      say('a double tap starts one trip', (await run('return st.voyages?.length')) === 1, await run('return st.voyages'));
      await body(moon);
      say('the card of the moon shows what is on its way, and locks a second one', /Yüzeye iniş/.test(await text('errand-trip')) && /zaten gidiyor/.test(await text('errands')), await text('errands'));
      await shot('p3-under-way');
      await role('trip-link').first().tap();
      say('and leads to it', (await page.locator('[data-role="voyage"].shown').count()) === 1);
      await hours(page, 24 * 90, '!st.voyages');
      await body(moon);
      say('landed: the card says where it stands', /yüzeyde, s\d+/.test(await text('errand-craft')), `${await text('errands')} ${JSON.stringify(await run('return st.voyages ?? null'))}`);
      await shot('p4-landed');
      // 3. A craft that stands ready goes first.
      await run(`g.hudUi.openSettle({ bodyId: ${moon}, job: 'orbit' })`);
      const first = await trial(page, h);
      say('the landed one is not offered for the orbit; a new one is', /^✓/.test(first), `${first} | ${await text('settle-hands')}`);
      await role('settle-risk').tap();
      await role('settle-start').tap();
      await tick();
      await tick();
      await hours(page, 24 * 60, '!!col.yard?.ready.length || !!st.voyages?.[0]?.away');
      if (await run('return !!col.yard?.ready.length')) {
        await run('g.hudUi.openSettle()');
        await role('voyage-cancel').tap();
        await tick();
        say('called off, the craft stays in the yard', await run('return !st.voyages && col.yard?.ready.length === 1'));
        await run(`g.hudUi.openSettle({ bodyId: ${moon}, job: 'orbit' })`);
        let r = await trial(page, h);
        for (let d = 0; d < 20 && !/^✓/.test(r); d++) { await hours(page, 24); r = await trial(page, h); }
        say('the craft that stands ready is offered first, nothing is built', /Yeni araç yapılmaz/.test(await text('settle-reuse')) && (await page.locator('[data-role="settle-hand"].active').getAttribute('data-craft')) !== 'new', `${r} | ${await text('settle-hands')} | ${await text('settle-plan')}`);
        await role('settle-hands').scrollIntoViewIfNeeded();
        await shot('p5-reuse');
        await role('settle-risk').tap();
        await role('settle-start').tap();
        await tick();
        await tick();
        say('and goes', await run('return st.voyages?.length === 1 && st.voyages[0].craft === (col.yard?.ready[0]?.id ?? st.voyages[0].craft) && !(col.yard?.orders.length)'), await run('return st.voyages'));
      } else say('the craft was seen in the yard', false);
      say('no page error', !h.errors.length, h.errors.join('; '));
    } catch (error) {
      await page.screenshot({ path: `${outDir}/gor-${v.width}-stopped.png` }).catch(() => {});
      say('flow completed', false, `${String(error).slice(0, 600)} ${h.errors.join('; ')}`);
    } finally {
      await h.ctx.close();
    }
  }));
}
