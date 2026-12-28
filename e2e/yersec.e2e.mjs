// UZAY-ARAÇ-1.1 B–D e2e (YERSEC-01..04): what a mine reaches, what an observatory sees, what is remembered. Real taps in an
// ordinary new game; only session ticks are run ahead. Chromium emulation of a phone: a real device is NOT run here.
import { mkdir } from 'node:fs/promises';

const SHOTS = new URL('../docs/screenshots/UZAY-ARAC-1-1/', import.meta.url).pathname;
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const VIEWS = [
  { id: '863x360', viewport: { width: 863, height: 360 } },
  { id: '640x360', viewport: { width: 640, height: 360 }, sea: true },
];

/** A page with a new game and the hands of a player. */
async function open(browser, baseUrl, v, seed = 'k1-flow') {
  const ctx = await browser.newContext({ viewport: v.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
  await page.goto(baseUrl);
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  if (v.sea) await page.getByRole('button', { name: /Sucul/ }).first().click();
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await wait(page, 300);
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 300);
  const T = (role) => page.locator(`#card [data-role="${role}"]`);
  const h = {
    ctx, page, errors, T,
    shot: (k) => page.screenshot({ path: `${SHOTS}${k}-${v.id}.png` }),
    text: async (role) => ((await T(role).count()) ? (await T(role).first().innerText()).replace(/\s+/g, ' ').trim() : ''),
    stats: async () => (await wait(page, 120), page.evaluate(() => structuredClone(window.__genesis.game.lastRenderStats))),
    tick: () => page.evaluate(() => window.__genesis.game.state.tick),
    async run(hours, until = '') {
      for (let k = 0; k < hours; k += 6) {
        const stop = await page.evaluate(([until, n]) => {
          const g = window.__genesis.game;
          for (let q = 0; q < n * 60; q++) g.session.tick();
          return until ? !!new Function('g', until)(g) : false;
        }, [until, Math.min(6, hours - k)]);
        await wait(page, 30);
        if (stop) return true;
      }
      return false;
    },
    async focus(i, share = 0.6) {
      await page.evaluate(([i, sh]) => {
        const g = window.__genesis.game;
        g.selection = null;
        g.focusSurface(g.state.homeBodyId, i, sh);
      }, [i, share]);
      await wait(page, 350);
    },
    async tapGround(i, frac = 0.5, up = 0) {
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
    },
    async activity(on) {
      const b = page.locator('[data-role="activity"], [data-layer="activity"]').first();
      const el = (await b.count()) ? b : page.getByRole('button', { name: /Faaliyet/ }).first();
      if ((await page.evaluate(() => window.__genesis.game.settings.activity)) !== on) await el.tap();
      await wait(page, 200);
    },
  };
  return h;
}
async function cases(browser, baseUrl, outDir, check, part, body) {
  await mkdir(SHOTS, { recursive: true });
  for (const v of VIEWS.filter((q) => q.id.includes(process.env.E2E_CASE ?? ''))) {
    const h = await open(browser, baseUrl, v);
    const say = (n, ok, d = '') => check(`${part} ${v.id}: ${n}`, ok, typeof d === 'string' ? d : JSON.stringify(d));
    try {
      await body(h, say, v);
    } catch (e) {
      say('the run finishes', false, String(e.stack ?? e).slice(0, 700));
      await h.page.screenshot({ path: `${outDir}/${part}-${v.id}-stopped.png` });
    }
    say('no page error', h.errors.length === 0, h.errors.slice(0, 2).join(' | '));
    await h.ctx.close();
  }
}

/** YERSEC-01: the mine. */
export const runYersecB = (browser, baseUrl, outDir, check) =>
  cases(browser, baseUrl, outDir, check, 'yersecb', async (h, say) => {
    const { page, T, text, shot, focus, tapGround, run, stats } = h;
    const own = () => page.evaluate(() => {
      const g = window.__genesis.game;
      const b = g.state.bodies.find((q) => q.id === g.state.homeBodyId);
      const st = g.state.states.find((x) => x.id === g.player);
      return b.sectors.filter((q) => q.owner === g.player).map((q) => ({ i: q.index, mine: (q.buildings.mine ?? 0) > 0, free: window.__genesis.freeSlots(b.id, q.index), here: st.assayed[b.id].includes(q.index) }));
    });
    // ---- the standing mine of the start, with "Faaliyet" off and on
    const start = (await own()).find((q) => q.mine);
    await run(3);
    await focus(start.i, 0.3);
    await tapGround(start.i, 0.92, -14);
    await h.activity(false);
    const off = await stats();
    say('"Faaliyet" off: no reach of a mine is drawn', !off.mines, off.mines ?? null);
    await h.activity(true);
    const on = await stats();
    say('"Faaliyet" on: the selected mine shows its tiles, candidates and at most one target', on.mines?.tiles > 0 && on.mines.marks > 0 && on.mines.active <= 2, on.mines ?? null);
    await shot('y1-mine-activity');
    const before = await page.evaluate(() => { const g = window.__genesis.game; return g.state.states.find((x) => x.id === g.player).life.colonies[0].gross.mined; });
    await h.activity(false);
    await run(24);
    const mined = await page.evaluate((b) => { const g = window.__genesis.game; return g.state.states.find((x) => x.id === g.player).life.colonies[0].gross.mined - b; }, before);
    say('hiding "Faaliyet" does not stop the mine', mined > 0, `${mined} t`);

    // ---- a new mine: the ghost shows its reach although "Faaliyet" is off
    const free = (await own()).filter((q) => q.free > 0).sort((a, b) => Math.abs(a.i - start.i) - Math.abs(b.i - start.i));
    const site = free[0].i;
    await focus(site, 0.5);
    await tapGround(site, 0.92, -14);
    await T('tp-build').and(page.locator(':not([disabled])')).first().tap();
    await wait(page);
    const lifeGhost = await stats();
    say('a plan without a mine shows no reach', lifeGhost.ghost > 0 && !lifeGhost.mines, lifeGhost.mines ?? null);
    const world0 = await page.evaluate(() => JSON.stringify({ a: window.__genesis.game.state.states[0].assayed, o: window.__genesis.game.state.states[0].life.colonies[0].orders.length, s: window.__genesis.game.state.states[0].life.colonies[0].stock }));
    await page.locator('#card [data-role="tp-family"][data-family="mine"]').tap();
    await wait(page, 300);
    const g1 = await stats();
    const say1 = { tiles: await text('mine-tiles'), active: await text('mine-active'), items: (await T('mine-item').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')) };
    say('the ghost of a mine shows three tiles, with "Faaliyet" off', g1.mines?.tiles === 3 && g1.mines.active === 0, g1.mines ?? null);
    say('the card says the same: reach, candidates, and that the target is chosen when it stands', (say1.tiles.match(/s\d+/g) ?? []).length === 3 && /kurulunca/.test(say1.active) && (say1.items.length > 0 || /yok|analiz/.test(await text('mine-none'))), say1);
    say('a tile nobody analysed names no element', say1.items.filter((x) => /analiz/.test(x)).every((x) => /Bilinmeyen/.test(x)), say1.items);
    await T('mine-active').first().scrollIntoViewIfNeeded();
    await shot('y2-mine-ghost');
    say('looking spends and orders nothing', world0 === (await page.evaluate(() => JSON.stringify({ a: window.__genesis.game.state.states[0].assayed, o: window.__genesis.game.state.states[0].life.colonies[0].orders.length, s: window.__genesis.game.state.states[0].life.colonies[0].stock }))));
    // Moved: it goes along.
    const next = free.find((q) => q.i !== site);
    if (next) {
      await focus(next.i, 0.5);
      await tapGround(next.i, 0.5, 6);
      const moved = await text('mine-tiles');
      say('moving the plan moves the reach', moved !== say1.tiles && moved.includes(`s${next.i}`), { from: say1.tiles, to: moved, next: next.i });
      await shot('y3-mine-moved');
    }
    await T('tp-cancel').tap();
    await wait(page, 200);
    const gone = await stats();
    say('cancelling clears it', !gone.mines && !gone.ghost, gone.mines ?? null);

    // ---- built by the own crews; then it is what "Faaliyet" shows
    let at = null;
    for (const q of free) {
      await focus(q.i, 0.5);
      await tapGround(q.i, 0.92, -14);
      if (!(await T('tp-build').count())) continue;
      await T('tp-build').and(page.locator(':not([disabled])')).first().tap();
      await page.locator('#card [data-role="tp-family"][data-family="mine"]').tap();
      await wait(page, 200);
      if (!(await T('tp-confirm').isDisabled()) && (await T('mine-item').count())) {
        at = q.i;
        break;
      }
      await T('tp-cancel').tap();
      await wait(page, 100);
    }
    if (at === null) return say('there is a place for a mine with something in reach', false, free);
    const ids = await page.evaluate((i) => (window.__genesis.game.state.bodies.find((b) => b.id === window.__genesis.game.state.homeBodyId).sectors[i].macro ?? []).map((c) => c.id), at);
    await T('tp-confirm').tap();
    await wait(page, 200);
    say('ordering clears the ghost', !(await stats()).ghost);
    const built = await run(24 * 14, `const q=g.state.bodies.find(b=>b.id===g.state.homeBodyId).sectors[${at}];return (q.macro??[]).some(c=>!${JSON.stringify(ids)}.includes(c.id)&&c.modules.some(m=>m.type==='mine'))`);
    await run(6);
    const cx = await page.evaluate(([i, old]) => { const c = (window.__genesis.game.state.bodies.find((b) => b.id === window.__genesis.game.state.homeBodyId).sectors[i].macro ?? []).find((x) => !old.includes(x.id)); return c && { id: c.id, slot: c.slot }; }, [at, ids]);
    say('the colony builds it', built && !!cx, cx);
    if (!cx) return;
    await focus(at, 0.5);
    await tapGround(at, (cx.slot + 0.5) / 3, 10);
    await h.activity(true);
    const more = T('mine-more').first();
    if (!(await more.evaluate((e) => e.open))) await more.locator('summary').tap();
    await wait(page, 200);
    const real = { active: await text('mine-active'), tiles: await text('mine-tiles'), stats: (await stats()).mines };
    say('standing: the card keeps the target apart from the candidates and says what it does', /Etkin hedef: (?!yok; kurulunca)/.test(real.active) && real.stats?.tiles >= 3, real);
    await T('mine-active').first().scrollIntoViewIfNeeded();
    await shot('y4-mine-standing');
    // Far away.
    await page.evaluate(() => window.__genesis.game.focusSurface(window.__genesis.game.state.homeBodyId, 0, 4));
    await wait(page, 500);
    const far = await stats();
    say('from afar the marks thin out', (far.mines?.marks ?? 0) <= (real.stats?.marks ?? 0), { near: real.stats, far: far.mines ?? null });
  });

/** YERSEC-02/03: the observatory. Technologies are ordered as ordinary commands; the building is placed and ordered by taps. */
export const runYersecC = (browser, baseUrl, outDir, check) =>
  cases(browser, baseUrl, outDir, check, 'yersecc', async (h, say) => {
    const { page, T, text, shot, focus, tapGround, run, stats } = h;
    const q = (body) => page.evaluate((b) => new Function('g', 'st', b)(window.__genesis.game, window.__genesis.game.state.states.find((x) => x.id === window.__genesis.game.player)), body);
    await q(`const go = (cmd) => g.session.submit({ issuer: g.player, cmd }); go({ type: 'research', op: 'focus', focus: 'space' }); go({ type: 'research', op: 'start', tech: 'C_OBSERVATION' }); go({ type: 'research', op: 'chain', tech: 'C_CELESTIAL' });`);
    const known = await run(24 * 40, `return g.state.states.find((x) => x.id === g.player).research.done.includes('C_OBSERVATION')`);
    say('observation is researched by the own laboratories', known);
    const moon = await q(`return g.state.bodies.find((b) => b.orbit?.parentId === g.state.homeBodyId)?.id ?? null`);
    // ---- the ghost: a sky is shown with "Faaliyet" off
    await h.activity(false);
    const free = await q(`const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId); return b.sectors.filter((x) => x.owner === g.player && window.__genesis.freeSlots(b.id, x.index) > 0).map((x) => x.index)`);
    let at = null;
    for (const i of free) {
      await focus(i, 0.9);
      await tapGround(i, 0.92, -14);
      if (!(await T('tp-build').count())) continue;
      await T('tp-build').and(page.locator(':not([disabled])')).first().tap();
      await page.locator('#card [data-role="tp-family"][data-family="science"]').tap();
      await wait(page, 150);
      // Only an observatory: the first function of the family out, the observatory in.
      for (const r of await page.locator('#card .tp-mod.on').all()) if ((await r.getAttribute('data-building')) !== 'observatory') await r.locator('[data-role="tp-minus"]').tap();
      await page.locator('#card .tp-mod[data-building="observatory"] [data-role="tp-plus"]').tap();
      await wait(page, 200);
      at = i;
      if (!(await T('tp-confirm').isDisabled())) break;
      at = null;
      await T('tp-cancel').tap();
    }
    if (at === null) return say('an observatory can be placed', false, free);
    const h0 = await q(`return JSON.stringify([st.sky, st.mapped, st.mapping ?? null])`);
    const g1 = await stats();
    say('the ghost of an observatory shows its sky with "Faaliyet" off', g1.sky?.fans === 1 && !g1.mines, g1.sky ?? null);
    const plan = { head: await text('sky-head'), now: await text('sky-now'), reach: await text('sky-reach'), targets: (await T('sky-target').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')), eyes: await T('sky-eye').evaluateAll((l) => l.map((b) => [b.dataset.eye, b.disabled])) };
    say('the card calls it a possible view, with its sky, its reach and only known bodies', /Olası görüş/.test(plan.head) && /ufuk/.test(plan.now) && /milyon|bin/.test(plan.reach) && plan.targets.length <= (await q(`return Object.values(st.sky).filter((e) => e.level > 0).length`)), plan);
    say('the plain scope is chosen; instruments that need research are locked', plan.eyes[0][0] === 'eye' && !plan.eyes[0][1] && plan.eyes.slice(1).some(([, off]) => off), plan.eyes);
    await T('sky-head').first().scrollIntoViewIfNeeded();
    await shot('y5-sky-ghost');
    await run(4);
    const turned = await stats();
    say('hours later the plan still stands, the planet has turned, and nothing was learnt by looking', turned.sky?.fans === 1 && h0 === (await q(`return JSON.stringify([st.sky, st.mapped, st.mapping ?? null])`)));
    const ids = await q(`return (g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors[${at}].macro ?? []).map((c) => c.id)`);
    await T('tp-confirm').tap();
    await wait(page);
    say('ordering clears the view', !(await stats()).sky);
    const built = await run(24 * 20, `const s=g.state.bodies.find(b=>b.id===g.state.homeBodyId).sectors[${at}];return (s.macro??[]).some(c=>!${JSON.stringify(ids)}.includes(c.id)&&c.modules.some(m=>m.type==='observatory'))`);
    const cx = await q(`const c = (g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors[${at}].macro ?? []).find((x) => !${JSON.stringify(ids)}.includes(x.id)); return c ? { id: c.id, slot: c.slot } : null`);
    say('the colony builds the observatory', built && !!cx, cx);
    if (!cx) return;
    await run(6);
    await focus(at, 0.9);
    await tapGround(at, (cx.slot + 0.5) / 3, 10);
    await h.activity(true);
    const on = await stats();
    say('"Faaliyet" on: the selected observatory shows its fan', on.sky?.fans === 1, [on.sky ?? null, await q(`return [g.selection, ${at}]`)]);
    if (!(await T('tp-sky').count())) await T('fold-skyfield').tap();
    await wait(page, 200);
    const live = { head: await text('sky-head'), targets: (await T('sky-target').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')) };
    say('its card says what it can look at now and why not', /Görüş alanı|Gözlem durdu/.test(live.head) && live.targets.every((x) => /gözlenebilir|ufkun|gündüz|kapalı|parıltı|önünde|uzak|karanlık/.test(x)), live);
    say('every body it can look at now is a dot in the fan', (on.sky?.targets ?? 0) >= live.targets.filter((x) => x.startsWith('✓')).length, [on.sky?.targets, live.targets.length]);
    await T('sky-head').first().scrollIntoViewIfNeeded();
    await shot('y6-sky-standing');
    await h.activity(false);
    say('"Faaliyet" off: no fan', !(await stats()).sky);

    await q(`g.selection = null; g.hudUi.renderCard()`);
    // ---- the moon's way is measured, then its ground opens tile by tile, never all of it at once
    if (moon === null) return;
    const lv = await run(24 * 60, `return (g.state.states.find((x) => x.id === g.player).sky[${moon}]?.level ?? 0) >= 3`);
    say('the way of the moon is measured first, and until then none of its ground is known', lv && (await q(`return (st.mapped?.[${moon}] ?? []).length`)) <= 24, await q(`return st.mapped?.[${moon}] ?? []`));
    const steps = [];
    for (let k = 0; k < 40; k++) {
      await run(6);
      steps.push(await q(`return (st.mapped?.[${moon}] ?? []).length`));
      if (steps.length > 12 && steps.at(-1) === steps.at(-9) && steps.at(-1) > 0) break;
    }
    const total = await q(`return g.state.bodies.find((b) => b.id === ${moon}).sectors.length`);
    const some = steps.find((x) => x > 0) ?? 0;
    say('its ground opens in parts, with "Faaliyet" off as well', some > 0 && some < total && steps.at(-1) >= some, { steps, total });
    await q(`g.focusSurface(${moon}, Math.max(0, st.mapped?.[${moon}]?.[4] ?? 0), 0.11)`);
    await wait(page, 900);
    await q(`const v = g.visOf(${moon}), c = g.camera; c.zoom = 105 / v.r; c.cx = v.x; c.cy = v.y;`);
    await wait(page, 500);
    await shot('y7-moon-part');
    await h.activity(true);
    // A night with the moon up: the tiles seen now are marked on the body itself.
    let marks = null;
    for (let k = 0; k < 48 && !marks?.now; k++) {
      await run(1);
      await q(`g.focusSurface(${moon}, Math.max(0, st.mapped?.[${moon}]?.[4] ?? 0), 0.11)`);
      await wait(page, 250);
      marks = (await stats()).sky ?? null;
    }
    say('when it is up at night, the tiles seen now are marked on it', (marks?.now ?? 0) > 0 && marks.now < total * 0.6, marks);
    await wait(page, 700);
    await shot('y8-moon-now');
  });

/**
 * YERSEC-04: the "?" of what was seen. Declared set-up: no other state can reach this world by itself yet, so a rival's complex
 * (a copy of an own one) is put on free land near the colony. The scout is sent there and back with ordinary move commands.
 */
export const runYersecD = (browser, baseUrl, outDir, check) =>
  cases(browser, baseUrl, outDir, check, 'yersecd', async (h, say) => {
    const { page, T, shot, focus, run, stats } = h;
    const q = (body) => page.evaluate((b) => new Function('g', 'st', b)(window.__genesis.game, window.__genesis.game.state.states.find((x) => x.id === window.__genesis.game.player)), body);
    const set = await q(`const S = g.state, b = S.bodies.find((x) => x.id === S.homeBodyId), n = b.sectors.length, foe = S.states.find((x) => x.id !== st.id);
      const own = b.sectors.filter((x) => x.owner === st.id).map((x) => x.index), u = S.units.find((x) => x.owner === st.id && x.kind === 'scout');
      const far = (i) => Math.min(...own.map((o) => Math.min((i - o + n) % n, (o - i + n) % n)));
      const sea = (x) => x.elevationM < b.seaLevelM, kind = sea(b.sectors[own[0]]);
      const at = b.sectors.filter((x) => x.owner === null && sea(x) === kind && far(x.index) >= 3).sort((x, y) => far(x.index) - far(y.index))[0].index;
      const c = structuredClone(b.sectors[own[0]].macro.find((m) => m.width > 0)); c.id = S.nextId++; for (const m of c.modules) m.id = S.nextId++; delete c.target; delete c.want;
      b.sectors[at].owner = foe.id; b.sectors[at].macro = [c]; b.sectors[at].buildings = Object.fromEntries(c.modules.map((m) => [m.type, 1]));
      return { at, n, unit: u.id, foe: foe.name, foeId: foe.id, home: own[0], own };`);
    const tile = `g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors[${set.at}]`;
    await focus(set.at, 0.3);
    await run(1);
    const none = await stats();
    say('a building nobody has seen has no mark at all', !none.traces && !(await q(`return st.sites ?? null`)), none.traces ?? null);
    const go = (i) => q(`g.submit({ issuer: g.player, cmd: { type: 'moveUnit', unitId: ${set.unit}, targetAngle: ${(i + 0.5) / set.n} } })`);
    await go(set.at);
    const seen = await run(24 * 30, `return !!g.state.states.find((x) => x.id === g.player).sites`);
    say('the scout gets there and sees it', seen, await q(`return st.sites ?? null`));
    if (!seen) return;
    await focus(set.at, 0.3);
    say('in sight the building itself stands there, without "?"', !(await stats()).traces);
    await go(set.home);
    const gone = await run(24 * 30, `const r = g.state.states.find((x) => x.id === g.player).sites[g.state.homeBodyId][0]; return g.state.tick - r.tick > 180`);
    const rec = await q(`return JSON.stringify(st.sites)`);
    // Declared: what happens out of sight (it is taken down).
    await q(`${tile}.macro = []; delete ${tile}.macro; ${tile}.buildings = {}; ${tile}.owner = null;`);
    await run(3);
    await focus(set.at, 0.3);
    const out = await stats();
    say('out of sight a "?" stays at the place, whatever became of it', gone && out.traces?.marks === 1 && rec === (await q(`return JSON.stringify(st.sites)`)), out.traces ?? null);
    const on = await stats();
    await h.activity(false);
    const off = await stats();
    say('"Faaliyet" neither shows nor hides it', on.traces?.marks === off.traces?.marks);
    const m = await q(`return window.__genesis.traceMarks()[0]`);
    await page.touchscreen.tap(m.x, m.y);
    await wait(page, 300);
    const card = ((await T('trace').count()) ? await page.locator('#card').innerText() : '').replace(/\s+/g, ' ');
    say('a tap tells kind, owner then and hour, and that the present state is unknown', /son bilinen/.test(card) && card.includes(set.foe) && /Gün \d+ · \d\d:\d\d/.test(card) && /mevcut durum bilinmiyor/.test(card), card);
    const ids = await q(`return document.querySelector('#card').outerHTML`);
    say('nothing hidden in the card: no damage, stock, people or id of the thing', !/Hasar|Nüfus|stok|title="[^"]*#\d/i.test(ids));
    const buttons = (await page.locator('#card button').allInnerTexts()).filter((x) => x.trim());
    say('it is no target: closing and reading on are all the card offers', buttons.every((x) => x === 'Ayrıntı') && buttons.length === 1, buttons);
    await shot('y9-last-seen');
    await page.locator('#card button', { hasText: 'Ayrıntı' }).tap();
    await wait(page, 200);
    const more = (await page.locator('#details').innerText()).replace(/\s+/g, ' ');
    say('the details say no more than the card', /mevcut durum bilinmiyor/.test(more) && !/Hasar|Nüfus|Binalar/.test(more), more);
    await page.locator('#details .close').first().tap();
    // Far away the marks go with the ground they stand on.
    await q(`g.camera.zoom = 20 / g.visOf(g.state.homeBodyId).r`);
    say('with the planet a dot there is no mark', !(await stats()).traces);
    await go(set.at);
    const cleared = await run(24 * 30, `return !g.state.states.find((x) => x.id === g.player).sites`);
    await focus(set.at, 0.3);
    say('back in sight of the empty place, the "?" is taken off', cleared && !(await stats()).traces);
  });

/** The new cards and layers at every size of the HUD, under fingers: pan, pinch, long press, layers. Declared set-up: the observation technologies are given. */
export const runYersecE = (browser, baseUrl, outDir, check) =>
  cases(browser, baseUrl, outDir, check, 'yersece', async (h, say, v) => {
    const { page, T, focus, tapGround, run, stats } = h;
    const q = (body) => page.evaluate((b) => new Function('g', 'st', b)(window.__genesis.game, window.__genesis.game.state.states.find((x) => x.id === window.__genesis.game.player)), body);
    await q(`st.research.done = [...new Set([...st.research.done, 'C_OBSERVATION', 'C_OPTICS'])].sort()`);
    const free = await q(`const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId); return b.sectors.filter((x) => x.owner === g.player && window.__genesis.freeSlots(b.id, x.index) > 0).map((x) => x.index)`);
    const cdp = await h.ctx.newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const cam = () => q(`return { x: g.camera.cx, y: g.camera.cy, z: g.camera.zoom }`);
    for (const k of [70, 100, 120]) {
      const n = `HUD %${k}`;
      await page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); g.selection = null; }, k);
      await h.activity(false);
      await focus(free[0], 0.7);
      await tapGround(free[0], 0.92, -14);
      if (!(await T('tp-build').count())) { say(`${n}: the tile opens`, false); continue; }
      await T('tp-build').and(page.locator(':not([disabled])')).first().tap();
      await page.locator('#card [data-role="tp-family"][data-family="science"]').tap();
      await wait(page, 150);
      for (const r of await page.locator('#card .tp-mod.on').all()) if ((await r.getAttribute('data-building')) !== 'observatory') await r.locator('[data-role="tp-minus"]').tap();
      await page.locator('#card .tp-mod[data-building="observatory"] [data-role="tp-plus"]').tap();
      await wait(page, 200);
      await T('sky-eyes').first().scrollIntoViewIfNeeded();
      const fit = await page.evaluate(() => {
        const c = document.querySelector('#card').getBoundingClientRect();
        const over = [...document.querySelectorAll('#card [data-role="tp-sky"] *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < c.left - 1 || r.right > c.right + 1); }).length;
        const small = [...document.querySelectorAll('#card [data-role="sky-eye"]:not([disabled])')].map((e) => Math.round(e.getBoundingClientRect().height));
        return { card: [c.left, c.top, c.right, c.bottom].map(Math.round), inside: c.left >= 0 && c.top >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, over, small };
      });
      say(`${n}: the card of the plan stays on the screen and nothing runs out of it`, fit.inside && !fit.over, fit);
      // The researched instrument that is fitted later can be looked through before anything is built.
      const eyes = T('sky-eye').and(page.locator(':not([disabled])'));
      await page.locator('#card [data-role="sky-eye"][data-eye="telescope"]').tap();
      await wait(page, 200);
      const reach = await h.text('sky-reach');
      say(`${n}: a tap changes the instrument and the reach with it`, (await eyes.count()) >= 2 && (await page.locator('#card [data-eye="telescope"]').getAttribute('aria-pressed')) === 'true' && !/870 bin/.test(reach) && (await h.text('sky-later')).length > 0, reach);
      await page.locator('#card [data-role="sky-eye"][data-eye="eye"]').tap();
      await wait(page, 150);
      if (k !== 100) await page.screenshot({ path: `${SHOTS}y10-hud-${k}-${v.id}.png` });
      // Pan and pinch while the plan stands: the view moves, the plan stays.
      const a = await cam();
      const y = 150, x = 190;
      await touch('touchStart', [[x, y]]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [[x + i * 8, y + i * 3]]);
      await touch('touchEnd', []);
      await wait(page, 250);
      const b = await cam();
      await touch('touchStart', [[x - 30, y], [x + 30, y]]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [[x - 30 - i * 4, y], [x + 30 + i * 4, y]]);
      await touch('touchEnd', []);
      await wait(page, 250);
      const c = await cam();
      say(`${n}: a finger moves the view, two zoom it, the plan stays`, Math.hypot(b.x - a.x, b.y - a.y) * a.z > 10 && c.z > b.z * 1.3 && (await T('tp-confirm').count()) === 1, { a, b, c });
      await T('tp-cancel').tap();
      await wait(page, 150);
      say(`${n}: cancelled, no fan is left`, !(await stats()).sky);
    }
    await page.evaluate(() => { const g = window.__genesis.game; g.settings.hudScale = 100; g.applyHudSettings(); g.selection = null; });
    // ---- layers: "Faaliyet" on every view layer, near and far; the "?" by a long press
    await h.activity(true);
    const seenAt = [];
    for (const layer of ['surface', 'underground', 'orbit'])
      for (const share of [0.7, 0.2, 0.05]) {
        await q(`g.viewLayer = '${layer}'`);
        await focus(free[0], share);
        const s = await stats();
        seenAt.push([layer, share, s.mines?.tiles ?? 0, s.sky?.fans ?? 0]);
      }
    say('every layer and distance draws with "Faaliyet" on', seenAt.length === 9 && h.errors.length === 0, seenAt);
    await q(`g.viewLayer = 'surface'`);
    // Declared: a remembered building of another state.
    const at = await q(`const S = g.state, b = S.bodies.find((x) => x.id === S.homeBodyId), sight = b.sectors.map((x) => x.owner === st.id); const n = b.sectors.length;
      const i = b.sectors.findIndex((x, k) => [-3,-2,-1,0,1,2,3].every((d) => !sight[(k + d + n) % n]) && !S.units.some((u) => u.bodyId === b.id && Math.abs(Math.floor(u.angle * n) - k) < 4));
      st.sites = { [b.id]: [{ sector: i, slot: 1, width: 1, family: 'science', owner: S.states.find((x) => x.id !== st.id).id, tick: 0 }] }; return i;`);
    await run(3);
    await focus(at, 0.3);
    await wait(page, 300);
    const m = await q(`return window.__genesis.traceMarks()[0] ?? null`);
    if (m) {
      await touch('touchStart', [[m.x, m.y]]);
      await wait(page, 800);
      await touch('touchEnd', []);
      await wait(page, 250);
    }
    const d = m ? (await page.locator('#details').innerText()).replace(/\s+/g, ' ') : '';
    say('a long press on a "?" reads its last look', /Araştırma yapısı · son bilinen/.test(d) && /mevcut durum bilinmiyor/.test(d), [m, d]);
  });
