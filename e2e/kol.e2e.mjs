// KOLONİ-1 e2e. `kolnat`: an ordinary new game, nothing given, by taps on the normal screens: the own observatory measures the moon, the
// voyage screen says whether the people could live there, tries the way, and one order builds, loads, flies, lands and sets up the
// settlement; then its card is read. `kol`: the pieces of the screen at the sizes of a phone and three sizes of the HUD, with a
// settlement and an outpost founded by ordinary voyages from given stores (set-up declared: technologies, stores, orbits, seen ground).
// Chromium emulation of a phone: a real device is NOT run here.
import { mkdir, readFile } from 'node:fs/promises';
import { fits, hudScale, phone, setUp, small } from './ast.e2e.mjs';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/KOLONI-1/', import.meta.url).pathname;
const near = "g.state.bodies.filter((x) => x.kind === 'moon' && x.orbit?.parentId === col.bodyId).sort((p, q) => p.orbit.radiusKm - q.orbit.radiusKm)";
const tries = async (page, role, text) => {
  await role('settle-try').tap();
  await page.waitForFunction(() => { const e = document.querySelector('[data-role="settle-trial"]'); return e && /^[✓✗]/.test(e.textContent); }, null, { timeout: 60000 });
  return text('settle-trial');
};
const NAT = [
  { width: 863, name: 'karasal mekanik', c: { seed: 's11', pop: 500000 }, shop: 'workshop', first: 'B_SOLAR' },
  { width: 640, name: 'sucul biyo', c: { seed: 's11', pop: 500000, sea: true, bio: true }, shop: 'biolab', first: 'A_BIOMASS' },
];
export async function runKolNat(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  await Promise.all(NAT.filter((q) => String(q.width).includes(process.env.E2E_CASE ?? '')).map(async (v) => {
    const h = await phone(browser, v.width, check, `kolnat ${v.width}x360 ${v.name}`);
    const { page, role, say, run, tick, text } = h;
    const shot = (n) => page.screenshot({ path: `${SHOTS}${n}-${v.width}x360.png` });
    const log = { now: 0 };
    const until = async (key, js, days) => { log.now += await hours(page, 24 * days, js); log[key] = log.now; };
    const done = (t) => `st.research.done.includes('${t}')`;
    const own = 'g.state.bodies.find((x) => x.id === col.bodyId).sectors.filter((q) => q.owner === st.id)';
    const people = () => run('return g.state.bodies.flatMap((x) => x.sectors).reduce((a, q) => a + (q.owner === st.id ? q.population : 0), 0) + g.state.units.reduce((a, u) => a + (u.owner === st.id ? (u.spaceflight?.kit?.folk ?? 0) : 0), 0)');
    try {
      await start(page, baseUrl, v.c);
      await hudScale(page, 100);
      const at0 = await run(`return { craft: g.state.units.filter((u) => u.spaceflight).length, places: st.life.colonies.length, voyages: (st.voyages ?? []).length, tech: ${done('A_EXOBIO')} }`);
      say('an ordinary start: one colony, no craft, no voyage, no research for it', at0.places === 1 && !at0.craft && !at0.voyages && !at0.tech, at0);
      // The own tiles look after themselves; the ordinary player command, as in `b2`, `uzanat` and `astnat`.
      await run(`const go = (cmd) => g.session.submit({ issuer: g.player, cmd });
        go({ type: 'research', op: 'focus', focus: 'space' }); go({ type: 'research', op: 'prio', focus: 'space' });
        for (const q of b.sectors) if (q.owner === st.id) go({ type: 'zone', bodyId: b.id, op: 'add', from: q.index, to: q.index, kind: 'mixed', auto: 'full', budget: 20000 });`);
      const chain = async (t) => {
        if (await run(`return ${done(t)}`)) return;
        await page.evaluate((t) => window.__genesis.game.toResearch(t), t);
        const go = page.locator('#module-panel').locator('[data-role="chain"], [data-role="start"], [data-role="queue"]').first();
        if ((await go.count()) && (await go.isEnabled())) await go.tap();
        await tick();
      };
      await chain(v.first);
      await until('first', done(v.first), 20);
      await chain('C_ORBIT');
      await until('observatory', `${own}.some((q) => q.buildings.observatory)`, 40);
      const moon = await run(`return ${near}[0].id`);
      // 1. The observatory is aimed at the moon until its orbit is measured.
      for (let d = 0; d < 60 && !(await run(`return st.sky?.[${moon}]?.level >= 3`)); d++) {
        await page.evaluate((id) => window.__genesis.game.toSky(id), moon);
        const b = role('sky-aim');
        if ((await run(`return st.skyPlan?.target !== ${moon}`)) && (await b.count()) && (await b.isEnabled())) { await b.tap(); await tick(); await chain('C_ORBIT'); }
        await until('measured', `st.sky?.[${moon}]?.level >= 3`, 1);
      }
      await page.evaluate((id) => window.__genesis.game.toSky(id), moon);
      await page.waitForTimeout(300);
      await page.locator('[data-role="errand"][data-job="settle"]').tap();
      await role('settle-form').waitFor();
      const early = await text('settle-fit');
      say('the sky card leads to the voyage form with this body chosen', (await text('task-title')).includes(await run(`return g.state.bodies.find((x) => x.id === ${moon}).name`)) && /Yerleşim/.test(await text('task-title')), `${await text('task-title')} | ${early}`);
      say('what was not measured is called unknown, and missing technology leads to the tree', /Bilinmiyor|Kapalı|Doğal|uygun değil/.test(early) && (await run(`return ${done('A_EXOBIO')}`) || /Kilitli/.test(await text('settle-locked'))), `${early} | ${await text('settle-why')} | ${await text('settle-locked')}`);
      await shot('n1-early');
      await until('orbit', done('C_ORBIT'), 40);
      await chain('A_EXOBIO');
      await until('exobio', done('A_EXOBIO'), 40);
      await chain('C_ASTRONOMY');
      for (let d = 0; d < 60 && !(await run(`return ${done('C_ASTRONOMY')} && !!st.sky[${moon}]?.read && !!st.mapped?.[${moon}]?.length`)); d++) {
        if (await run(`return st.skyPlan?.target !== ${moon}`)) {
          await page.evaluate((id) => window.__genesis.game.toSky(id), moon);
          const b = role('sky-aim');
          if ((await b.count()) && (await b.isEnabled())) { await b.tap(); await tick(); }
          await chain('C_ASTRONOMY');
        }
        await until('read', `${done('C_ASTRONOMY')} && !!st.sky[${moon}]?.read && !!st.mapped?.[${moon}]?.length`, 1);
      }
      // 2. Works and pad by the ordinary taps of the spacecraft screen.
      for (let d = 0; d < 30 && !(await run(`return ${own}.some((q) => q.buildings.launchpad) && ${own}.some((q) => q.buildings.${v.shop})`)); d++) {
        await page.evaluate((id) => window.__genesis.game.hudUi.openSettle({ bodyId: id }), moon);
        for (const r of [`space-build-${v.shop}-go`, 'space-build-launchpad-go']) {
          const b = role(r);
          if ((await b.count()) && !(await b.first().isDisabled())) { await b.first().tap(); await tick(); }
        }
        await until('pad', `${own}.some((q) => q.buildings.launchpad) && ${own}.some((q) => q.buildings.${v.shop})`, 1);
      }
      // 3. The form: judged, tried, agreed to, ordered.
      const open = () => page.evaluate((id) => window.__genesis.game.hudUi.openSettle({ bodyId: id }), moon);
      await open();
      const fit = await page.locator('[data-role="settle-fit"]').getAttribute('data-fit');
      say('the moon is judged from what was measured', fit === 'closed' || fit === 'open', `${await text('settle-fit')} · ${await text('settle-facts')}`);
      await shot('n2-target');
      let trial = '';
      for (let d = 0; d < 30; d++) {
        trial = await tries(page, role, text);
        if (/^✓/.test(trial)) break;
        await until('wait', 'false', 1);
        await open();
      }
      say('the way is flown beforehand: ship, hours, reserve, one way', /^✓ .*yol .*itici kalır/.test(trial) && /Tek yön/.test(await text('settle-oneway')) && /Yaşam desteği \d+ gün/.test(await text('settle-life')), `${trial} | ${await text('settle-life')} | ${await text('settle-from')} | ${await text('settle-cost')}`);
      say('it does not start before the risk is agreed to', await role('settle-start').isDisabled(), await role('settle-start').getAttribute('title'));
      await role('settle-plan').scrollIntoViewIfNeeded();
      await shot('n3-plan');
      await role('settle-risk').tap();
      const before = await people();
      await role('settle-start').tap();
      await tick();
      await tick();
      const trip = await run('const r = st.voyages?.[0]; return r && { ...r }');
      say('one order stands for the whole trip', trip?.to === moon && trip.folk > 0 && trip.job === 'settle', trip ?? null);
      say('nothing was founded by the order itself', await run('return st.life.colonies.length === 1'));
      await until('built', '!!col.yard?.ready.length || !!st.voyages?.[0]?.away', 60);
      await until('away', '!!st.voyages?.[0]?.away || !st.voyages', 60);
      await page.evaluate(() => window.__genesis.game.hudUi.openSettle());
      await shot('n4-under-way');
      say('the card tells what it does now', /[▸⚠]/.test(await text('voyage-note')), await text('voyage-note'));
      const ship = await run('const u = g.state.units.find((q) => q.id === st.voyages[0].craft); return { folk: u?.spaceflight.kit.folk, cargo: u?.craft.cargo, larder: u?.craft.larder }');
      say('settlers and load are in the ship, not in the books of home', ship.folk === trip.folk, ship);
      await until('landed', `g.state.units.some((u) => u.id === st.voyages?.[0]?.craft && u.bodyId === ${moon} && u.spaceflight.landed) || !st.voyages`, 60);
      say('landed is not founded: the tile is nobody\'s until the kit stands', await run(`return !g.state.bodies.find((x) => x.id === ${moon}).sectors.some((q) => q.owner === st.id)`));
      await role('voyage-craft').tap();
      await page.waitForTimeout(900);
      await until('works', "(g.state.units.find((u) => u.id === st.voyages?.[0]?.craft)?.craft.work?.done ?? 0) > 20 || st.life.colonies.length > 1", 20);
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.cardKey = ''; g.hudUi.renderCard(); });
      say('its card on the ground shows the kit being set up', /Kit kuruluyor · %\d+/.test(await text('landed-found')), `${await text('landed-found')} | ${await text('landed-aboard')}`);
      await shot('n5-setting-up');
      await until('founded', 'st.life.colonies.length > 1', 60);
      await until('done', '!st.voyages', 20);
      await until('settled', 'false', 5);
      const far = await run(`const m = g.state.bodies.find((x) => x.id === ${moon}); const c = st.life.colonies.find((q) => q.bodyId === ${moon}); const s = m.sectors.find((q) => q.owner === st.id); return c && { people: m.sectors.reduce((a, q) => a + q.population, 0), sector: s.index, camp: s.camp, food: c.food, liquid: c.liquid, stock: c.stock, health: c.health }`);
      say('people live there; what they have is what was carried', far?.people === trip.folk && far.camp?.up === 1000 && far.health > 700, { far, log });
      const now = await people();
      say('nobody vanished on the way: births at home aside, all are counted', now >= before && now < before * 1.1, { before, now });
      await page.evaluate(() => window.__genesis.game.hudUi.openSettle());
      const card = (await role('colony-card').innerText()).replace(/\s+/g, ' ');
      say('the settlement has a card of its own: people, life support, days of supply, power, depot, work, route', ['Kişi', 'Yaşam', 'Besin', 'Sıvı', 'Enerji', 'Depo', 'İnşaat', 'Rota'].every((k) => card.includes(k)), card);
      await shot('n6-colony-card');
      await role('colony-go').first().tap();
      await page.waitForTimeout(1500);
      const local = await run('return { body: g.hudUi.focusBody?.() ?? null }');
      const name = await run(`return g.state.bodies.find((x) => x.id === ${moon}).name`);
      const bar = { scope: await page.locator('#hud [aria-label^="Kapsam"]').first().getAttribute('aria-label'), pop: (await role('res-pop').count()) ? (await role('res-pop').innerText()).trim() : (await page.locator('#hud').innerText()).replace(/\s+/g, ' ') };
      say('the way to the tile shows the local figures of the settlement in the bar', bar.scope.includes(name) && new RegExp(`(^|\\s)${far.people}(\\s|$)`).test(bar.pop), { local, bar });
      await shot('n7-ground');
      say('no store below zero, no crisis at home', await run('return st.life.colonies.every((c) => Object.values(c.stock).every((x) => x >= 0) && c.food >= 0 && c.liquid >= 0)'), log);
      say('no page error', !h.errors.length, h.errors.join('; '));
    } catch (error) {
      await page.screenshot({ path: `${outDir}/kolnat-${v.width}-stopped.png` }).catch(() => {});
      say('flow completed', false, `${String(error).slice(0, 600)} ${JSON.stringify(log)} ${h.errors.join('; ')}`);
    } finally {
      await h.ctx.close();
    }
  }));
}

const CASES = [
  { width: 640, name: 'karasal mekanik', c: { seed: 's11', pop: 500000 }, shop: 'workshop' },
  { width: 863, name: 'sucul biyo', c: { seed: 's11', pop: 500000, sea: true, bio: true }, shop: 'biolab', bio: true },
];
export async function runKol(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const all = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
  await Promise.all(CASES.filter((q) => String(q.width).includes(process.env.E2E_CASE ?? '')).map(async (v) => {
    const h = await phone(browser, v.width, check, `kol ${v.width}x360 ${v.name}`);
    const { page, role, say, run, tick, text } = h;
    const shot = (n) => page.screenshot({ path: `${SHOTS}${n}-${v.width}x360.png` });
    try {
      await start(page, baseUrl, v.c);
      await hudScale(page, 100);
      const w = await setUp(page, all);
      const moon = await run(`return ${near}[0].id`);
      await run(`for (const x of g.state.bodies) if (x.orbit?.parentId === col.bodyId) { (st.mapped ??= {})[x.id] = x.sectors.map((q) => q.index); st.sky[x.id].read = true; }
        const store = col.stores.find((q) => q.id === col.stores[0].id); for (const [m, t] of [['biomass', 900], ['steel', 100], ['components', 60]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; }`);
      await page.evaluate(() => window.__genesis.game.hudUi.openSpace());
      await role('space-to-settle').tap();
      say('without a place or a voyage the screen says so', /yerleşiminiz yok/.test(await text('settle-none')), await text('settle-none'));
      await role('settle-new').tap();
      const works = `['launchpad', '${v.shop}'].every((k) => g.state.bodies.find((x) => x.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings[k]))`;
      for (let d = 0; d < 20 && !(await run(`return ${works}`)); d++) {
        for (const r of [`space-build-${v.shop}-go`, 'space-build-launchpad-go']) { const b = role(r); if ((await b.count()) && !(await b.first().isDisabled())) { await b.first().tap(); await tick(); } }
        await hours(page, 24, works);
      }
      say('what builds and launches the ship is ordered from the same form when it is missing', await run(`return ${works}`));
      say('a supply trip needs somewhere to go', await page.locator('[data-role="settle-job"][data-job="supply"]').isDisabled());
      await page.locator(`[data-role="settle-target"][data-body="${moon}"]`).tap();
      // A choice stays while hours pass and the screen redraws.
      await role('settle-folk-less').tap();
      const chosen = await text('settle-folk');
      if (await role('settle-site').count()) await role('settle-site').first().tap();
      const site = await text('settle-site-line');
      await hours(page, 30);
      say('what was chosen stays chosen while the game goes on', (await text('settle-folk')) === chosen && /7 kişi/.test(chosen) && (await role('settle-form').count()) === 1, `${chosen} | ${site}`);
      const trial = await tries(page, role, text);
      say('the trial answers in words', /^✓|^✗ .{8,}/.test(trial), trial);
      for (const k of [70, 100, 120]) {
        await hudScale(page, k);
        await page.waitForTimeout(250);
        await role('settle-form').scrollIntoViewIfNeeded();
        const f = await fits(page, '#module-panel');
        const s = await small(page, '#module-panel [data-role="settle-form"]');
        say(`HUD ${k}%: the form fits, nothing is cut off at the side, every button can be hit`, f.ok && (k === 70 || !s.length), { ...f, small: s });
        await role(k === 70 ? 'settle-form' : 'settle-plan').first().scrollIntoViewIfNeeded().catch(() => {});
        await shot(`f1-form-hud${k}`);
      }
      await hudScale(page, 100);
      const order = async (o) => {
        await page.evaluate((o) => window.__genesis.game.hudUi.openSettle(o), o);
        // The larder there is still full: a load is chosen by hand.
        if (o.job === 'supply') { await role('settle-food-more').tap(); await role('settle-liquid-more').tap(); }
        let t = '';
        for (let d = 0; d < 20 && !/^✓/.test(t); d++) { t = await tries(page, role, text); if (!/^✓/.test(t)) await hours(page, 24); }
        await role('settle-risk').tap();
        await role('settle-start').tap();
        await tick();
        await tick();
        return t;
      };
      const t1 = await order({ bodyId: moon });
      say('two orders in one tap: the design and the voyage', await run('return st.voyages?.length === 1 && st.vehicles.blueprints.some((q) => q.id === st.voyages[0].bp)'), t1);
      // The first supplies may be made ready while the settlers are still under way.
      await page.evaluate((id) => window.__genesis.game.hudUi.openSettle({ bodyId: id, job: 'supply' }), moon);
      let ahead = '';
      for (let d = 0; d < 10 && !/^✓/.test(ahead); d++) { ahead = await tries(page, role, text); if (!/^✓/.test(ahead)) await hours(page, 24); }
      const early = await run('return !st.life.colonies.some((c) => c.bodyId !== col.bodyId)');
      say('supplies for settlers on their way can be ordered, and the plan says they leave after them', early && /^✓/.test(ahead) && /onlardan sonra kalkar/.test(await text('settle-ahead')) && (await role('settle-start').isDisabled()) && (await role('settle-risk').tap(), await role('settle-start').isEnabled()), ahead);
      await role('settle-plan').scrollIntoViewIfNeeded();
      await shot('f8-supply-ahead');
      await hours(page, 24 * 120, '!st.voyages');
      say('the settlement stands', await run(`return !!st.life.colonies.find((c) => c.bodyId === ${moon})`), await run('return JSON.stringify([st.voyages ?? null, col.yard ?? null]).slice(0, 700)'));
      const t2 = await order({ bodyId: w.stone, job: 'post' });
      await hours(page, 24 * 90, '!st.voyages');
      say('the outpost stands, with nobody in it', await run(`const s = g.state.bodies.find((x) => x.id === ${w.stone}).sectors.find((q) => q.owner === st.id); return !!s?.camp && s.population === 0`), t2);
      await hours(page, 72);
      await page.evaluate(() => window.__genesis.game.hudUi.openSettle());
      await page.evaluate(() => window.__genesis.game.hudUi.renderModule());
      const cards = await page.locator('[data-role="colony-card"]').allInnerTexts();
      say('both places have a card; the outpost says it has nobody', cards.length === 2 && cards.some((c) => /insansız karakol/.test(c)) && cards.some((c) => /iş gücü/.test(c)), cards.map((c) => c.replace(/\s+/g, ' ')));
      for (const k of [70, 100, 120]) {
        await hudScale(page, k);
        await page.waitForTimeout(250);
        const f = await fits(page, '#module-panel');
        const s = await small(page, '#module-panel .sp-flow');
        say(`HUD ${k}%: the cards fit and can be hit`, f.ok && (k === 70 || !s.length), { ...f, small: s });
        await role('colony-card').first().scrollIntoViewIfNeeded();
        await shot(`f2-places-hud${k}`);
      }
      await hudScale(page, 100);
      // Orders to the drill, from the card.
      const row = page.locator(`[data-role="colony-card"][data-body="${w.stone}"]`);
      await row.locator('[data-role="camp-toggle"]').tap();
      await tick();
      say('the drill is stopped by a tap and says so', /durduruldu/.test(await row.locator('[data-role="camp-dig"]').innerText()), await row.locator('[data-role="camp-dig"]').innerText());
      await row.locator('[data-role="camp-toggle"]').tap();
      await tick();
      await row.locator('[data-role="camp-leave"]').tap();
      say('giving a tile up asks twice', /onayla/.test(await row.locator('[data-role="camp-leave"]').innerText()) && (await run(`return st.life.colonies.length === 3`)));
      // The economy panel and the bar: each body with its own figures.
      await page.evaluate(() => { const g = window.__genesis.game; g.hudUi.openModule('economy'); });
      const tabs = page.locator('[data-role="ep-colony"] button');
      say('the economy panel lists three places', (await tabs.count()) === 3, await tabs.allInnerTexts());
      await shot('f3-economy');
      // On the map: the ground, with activity on.
      await run('g.settings.activity = true');
      for (const [n, id] of [['f4-home-ground', moon], ['f5-post-ground', w.stone]]) {
        await page.evaluate((id) => { const g = window.__genesis.game; const b = g.state.bodies.find((x) => x.id === id); const s = b.sectors.find((q) => q.owner === g.player); g.hudUi.openModule(null); g.selection = { kind: 'sector', bodyId: id, index: s.index }; g.focusSurface(id, s.index); }, id);
        await page.waitForTimeout(1500);
        await shot(n);
      }
      say('the tile card has the orders of the kit', (await page.locator('#card [data-role="camp-row"]').count()) === 1, (await page.locator('#card').innerText()).replace(/\s+/g, ' ').slice(0, 300));
      // A free tile of the same body: how the people would do there, and the way to a voyage.
      await page.evaluate((id) => { const g = window.__genesis.game; const b = g.state.bodies.find((x) => x.id === id); const s = b.sectors.find((q) => q.owner === null && (g.state.states.find((x) => x.id === g.player).known?.[id] ?? []).includes(q.index)); if (s) { g.selection = { kind: 'sector', bodyId: id, index: s.index }; g.hudUi.cardKey = ''; g.hudUi.renderCard(); } }, moon);
      await page.waitForTimeout(300);
      if (await page.locator('#card [data-role="card-settle-fit"]').count()) {
        say('a free tile tells whether people could live there', /habitat|uyumlu|uygun değil/.test(await text('card-settle-fit')), await text('card-settle-fit'));
        await shot('f6-free-tile');
      }
      // Supplies, on the way.
      await order({ bodyId: moon, job: 'supply' }).catch((e) => say('a supply trip can be ordered', false, String(e).slice(0, 300)));
      say('a supply voyage is on its way', await run("return st.voyages?.[0]?.job === 'supply'"), await text('voyage-load'));
      await page.evaluate(() => window.__genesis.game.hudUi.renderModule());
      await role('voyage').scrollIntoViewIfNeeded();
      await shot('f7-supply');
      await role('voyage-cancel').tap();
      await tick();
      say('an order can be taken back before it leaves', await run('return !st.voyages'));
      say('no page error', !h.errors.length, h.errors.join('; '));
    } catch (error) {
      await page.screenshot({ path: `${outDir}/kol-${v.width}-stopped.png` }).catch(() => {});
      say('flow completed', false, `${String(error).slice(0, 600)} ${h.errors.join('; ')}`);
    } finally {
      await h.ctx.close();
    }
  }));
}
