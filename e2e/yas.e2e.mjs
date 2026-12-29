// KOLONİ-1.1 (K11-03) e2e. `yas`: the life of a settlement on the ordinary screens: what the first ship leaves on another planet, when the next
// one can be there and what is short; what a moon settlement has until its next ship; the first growth in the order it can be had (one
// more habitat beside the first, room, material, the neighbouring tile). Set-up declared: technologies, stores, measured orbits, seen
// ground, propellant for the second launch, and later the material of the tile. Chromium emulation of a phone: a real device is NOT run here.
import { mkdir, readFile } from 'node:fs/promises';
import { fits, hudScale, phone, setUp, small } from './ast.e2e.mjs';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/KOLONI-1-1/', import.meta.url).pathname;
const near = "g.state.bodies.filter((x) => x.kind === 'moon' && x.orbit?.parentId === col.bodyId).sort((p, q) => p.orbit.radiusKm - q.orbit.radiusKm)";
const CASES = [
  { width: 640, name: 'biyo', c: { seed: 's22', pop: 500000, bio: true }, shop: 'biolab', kit: 'o_seedkit' },
  { width: 863, name: 'mekanik', c: { seed: 's22', pop: 500000 }, shop: 'workshop', kit: 's_homekit' },
];
export async function runYas(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const all = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
  await Promise.all(CASES.filter((q) => String(q.width).includes(process.env.E2E_CASE ?? '')).map(async (v) => {
    const h = await phone(browser, v.width, check, `yas ${v.width}x360 ${v.name}`);
    const { page, role, say, run, tick, text } = h;
    const shot = (n) => page.screenshot({ path: `${SHOTS}${n}-${v.width}.png` });
    const seen = async (r) => { await role(r).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(150); };
    const open = (o) => page.evaluate((o) => window.__genesis.game.hudUi.openSettle(o), o);
    const tries = async () => {
      await role('settle-try').tap();
      await page.waitForFunction(() => { const e = document.querySelector('[data-role="settle-trial"]'); return e && /^[✓✗]/.test(e.textContent); }, null, { timeout: 60000 });
      return text('settle-trial');
    };
    const good = async (o) => { await open(o); let t = ''; for (let d = 0; d < 20 && !/^✓/.test(t); d++) { t = await tries(); if (!/^✓/.test(t)) { await hours(page, 24); await open(o); } } return t; };
    const list = async () => { await open(); if (await role('settle-close').count()) await role('settle-close').first().tap(); await tick(); };
    const go = async () => { await role('settle-risk').tap(); await role('settle-start').tap(); await tick(); await tick(); };
    try {
      await start(page, baseUrl, v.c);
      await hudScale(page, 100);
      await setUp(page, all);
      const moon = await run(`return ${near}[0].id`);
      await run(`for (const x of g.state.bodies) if (x.kind !== 'star') { (st.mapped ??= {})[x.id] = x.sectors.map((q) => q.index); st.sky[x.id] = { ...(st.sky[x.id] ?? { progress: 0 }), level: 3, read: true }; }
        const store = col.stores[0]; for (const [m, t] of [['biomass', 900], ['steel', 100], ['components', 60], ['composite', 60]]) { store.stock[m] = (store.stock[m] ?? 0) + t; col.stock[m] = (col.stock[m] ?? 0) + t; }`);
      const works = `['launchpad', '${v.shop}'].every((k) => g.state.bodies.find((x) => x.id === col.bodyId).sectors.some((q) => q.owner === st.id && q.buildings[k]))`;
      await open({ bodyId: moon });
      for (let d = 0; d < 20 && !(await run(`return ${works}`)); d++) {
        for (const r of [`space-build-${v.shop}-go`, 'space-build-launchpad-go']) { const b = role(r); if ((await b.count()) && !(await b.first().isDisabled())) { await b.first().tap(); await tick(); } }
        await hours(page, 24, works);
      }
      // 1. Another planet, before anybody leaves.
      const planet = await run("return g.state.bodies.find((x) => x.name === 'Planet 2').id");
      const t1 = await good({ bodyId: planet });
      say('the trial of a planet answers with a way', /^✓/.test(t1), t1);
      const life = { stock: await text('life-stock'), use: await text('life-use'), next: await text('life-next'), gap: await text('life-gap'), room: await text('life-room'), care: await text('life-care') };
      say('stock on landing and the days it lasts are said', /İnişte depoda .*kişiye ~\d+ gün yeter/.test(life.stock), life.stock);
      say('its use is said for each person, and what a power cut does to it', /kişi başına/.test(life.use) && /Elektrik kesilirse/.test(life.use), life.use);
      say('the next supply ship: earliest take-off and arrival, and that it is no promise', /en erken ~[\d.]+ gün sonra kalkar, ~[\d.]+ gün sonra varır \(bugünkü hesap, söz değildir\)/.test(life.next), life.next);
      say('between planets the stock ends before that ship, and what bridges it is named in ships', /^⚠ Stok ondan ~\d+ gün önce biter.*~\d+ ikmal gemisi/.test(life.gap), life.gap);
      say('the part the kit is kept up with is reckoned too', /Kit bakımı/.test(life.care), life.care);
      say('the first kit is full, and why a second one is needed is said before', /ikinci bir habitat seferi gerekir/.test(await text('settle-grow')), await text('settle-grow'));
      say('nobody was near that planet: that the owners of its ground are not known is said', /yalnız uzaktan haritalandı/.test(await text('settle-blind')), await text('settle-blind'));
      await role('settle-scout').tap();
      await tick();
      say('one tap from there sets up the probe that goes first', /Planet 2/.test(await text('settle-form')) && (await role('settle-blind').count()) === 0 && (await role('settle-oneway').count() + await role('settle-try').count()) > 0);
      await good({ bodyId: planet });
      for (const k of [70, 100, 120]) {
        await hudScale(page, k);
        await page.waitForTimeout(250);
        const f = await fits(page, '#module-panel');
        const s = await small(page, '#module-panel [data-role="settle-form"]');
        say(`HUD ${k}%: the lines fit, nothing is cut off at the side, every button can be hit`, f.ok && (k === 70 || !s.length), { ...f, small: s });
        await seen('life-gap');
        await shot(`y1-gezegen-omur-hud${k}`);
      }
      await hudScale(page, 100);
      // 2. A moon: settled by an ordinary voyage; then its own card.
      const t2 = await good({ bodyId: moon });
      const calm = await text('life-gap');
      say('to a moon the next ship is in time', /^✓/.test(t2) && /^✓ Stok ona yeter/.test(calm), `${t2} | ${calm}`);
      await go();
      await hours(page, 24 * 120, '!st.voyages');
      const at = `g.state.bodies.find((x) => x.id === ${moon}).sectors`;
      say('the settlement stands', await run(`return ${at}.some((q) => q.owner === st.id && q.camp?.part === '${v.kit}')`));
      await list();
      await role('colony-window').first().tap();
      await page.waitForFunction(() => document.querySelector('[data-role="life-next"]'), null, { timeout: 60000 });
      say('its card tells the next window and what is in the larder now', /Bugün depoda/.test(await text('life-stock')) && /kalkar/.test(await text('life-next')), `${await text('life-stock')} | ${await text('life-next')}`);
      await seen('life-stock');
      await shot('y2-koloni-pencere');
      await page.locator('[data-role="colony-grow"] summary').first().tap();
      say('growth: beds, room, material and tile stand in the order they can be had', /8\/8: dolu/.test(await text('grow-beds')) && /komşu karo için 140 t/.test(await text('grow-room')) && /Malzeme/.test(await text('grow-goods')) && (await role('grow-claim').isDisabled()), `${await text('grow-beds')} | ${await text('grow-room')} | ${await text('grow-goods')}`);
      await tick();
      say('it stays open while the game goes on', await role('grow-kit').isVisible());
      await seen('grow-beds');
      await shot('y3-buyume');
      const g = await small(page, '#module-panel [data-role="colony-grow"]');
      const f = await fits(page, '#module-panel');
      say('its buttons can be hit and nothing is cut off', f.ok && !g.length, { ...f, small: g });
      // 3. Its supplies: what is short is loaded by a tap.
      await open({ bodyId: moon, job: 'supply' });
      const t3 = await tries();
      say('a supply trip shows what the stock will be once it is there', /^[✓✗]/.test(t3) && (/^✗/.test(t3) || /Bu ikmal inince depoda/.test(await text('life-stock'))), `${t3} | ${await text('life-stock')}`);
      // 4. The second kit goes beside the first one. Declared: propellant for the second launch.
      await run(`const y = col.stores[0]; y.stock.fuel = (y.stock.fuel ?? 0) + 1200; col.stock.fuel = (col.stock.fuel ?? 0) + 1200`);
      await list();
      await role('grow-kit').first().tap();
      say('one more habitat: the same voyage form with this body and this job chosen', /Yerleşim/.test(await text('task-title')) && (await text('task-title')).includes(await run(`return g.state.bodies.find((x) => x.id === ${moon}).name`)), await text('task-title'));
      const t4 = await good({ bodyId: moon });
      say('it is told that this kit adds beds and room', /^✓/.test(t4) && /ekler: doğuma ve komşu karoya yer açar/.test(await text('settle-grow')), `${t4} | ${await text('settle-grow')}`);
      await go();
      await hours(page, 24 * 160, '!st.voyages');
      const two = await run(`return ${at}.filter((q) => q.owner === st.id).map((q) => [q.index, q.camp?.n, q.population])`);
      say('it stands beside the first: one tile, two kits', two.length === 1 && two[0][1] === 2, { two, open: await run('return st.voyages?.[0]?.note ?? null') });
      await list();
      say('now there are free beds for children, or the people of the second ship fill them; the depot takes what a tile costs', /^✓ Depo/.test(await text('grow-room')), `${await text('grow-beds')} | ${await text('grow-room')}`);
      // 5. Declared: the material of the tile lies in the store there.
      await run(`const far = st.life.colonies.find((c) => c.bodyId === ${moon}); const s = ${at}.find((q) => q.owner === st.id).index; let y = far.stores.find((q) => q.sector === s); if (!y) far.stores.push(y = { id: -(s + 1), sector: s, stock: {} });
        for (const [m, t] of [['silicate', 120], ['steel', 20]]) { const add = Math.max(0, t - (far.stock[m] ?? 0)); y.stock[m] = (y.stock[m] ?? 0) + add; far.stock[m] = (far.stock[m] ?? 0) + add; }`);
      await tick();
      await list();
      const claim = role('grow-claim').first();
      say('with room and material the neighbouring tile can be taken', await claim.isEnabled(), await claim.getAttribute('title'));
      await claim.scrollIntoViewIfNeeded();
      await shot('y4-komsu-karo');
      await claim.tap();
      await hours(page, 24 * 90, `${at}.filter((q) => q.owner === st.id).length > 1`);
      say('the people there work for it, and the tile is theirs', await run(`return ${at}.filter((q) => q.owner === st.id).length === 2`));
      say('no script error', !h.errors.length, h.errors);
    } catch (e) {
      say('ran to the end', false, String(e.stack ?? e).slice(0, 600));
      await page.screenshot({ path: `${outDir}yas-fail-${v.width}.png` }).catch(() => {});
    } finally {
      await h.ctx.close();
    }
  }));
}
