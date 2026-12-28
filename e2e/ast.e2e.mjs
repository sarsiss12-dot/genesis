// ASTEROİT-1 e2e. `astnat`: an ordinary new game, nothing given, by taps on the normal screens: the own observatory finds and measures a
// stone, a miner is designed and built, a run is set up on the mining screen, the ore comes home into a store and is worked into a product.
// `ast`: the pieces of the screen at the sizes of a phone. Chromium emulation of a phone: a real device is NOT run here.
import { mkdir } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/ASTEROIT-1/', import.meta.url).pathname;
export const hudScale = (page, k) => page.evaluate((k) => { const g = window.__genesis.game; g.settings.hudScale = k; g.applyHudSettings(); }, k);
const fits = (page, sel) => page.locator(sel).first().evaluate((e) => {
  const r = e.getBoundingClientRect();
  return { ok: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && e.scrollWidth <= e.clientWidth + 1, box: [r.left, r.top, r.right, r.bottom].map(Math.round), scroll: e.scrollWidth - e.clientWidth };
});

async function phone(browser, width, check, part) {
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
      say('its orbit is measured; the card tells what it is and leads to the mining screen', /asteroit/.test(card) && (await role('sky-mine').count()) === 1, card.slice(0, 260));
      say('and says that ore is not read from here', /yerinde/.test(await text('sky-limit')), await text('sky-limit'));
      await role('sky-mine').tap();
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
      say('the way is flown beforehand: there, back, and the load', /^✓ varış .*dönüş .*eve en çok [1-9]\d* t/.test(trial), trial);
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
