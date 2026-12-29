// ASTEROİT-1.1 e2e `ast11`: the comparison on the mining form, at the sizes of a phone and three sizes of the HUD: what it says of unread
// ground, of an ore home lacks, of one home has, and after the trial; and the hint at a lighter craft. Set-up, declared: technologies,
// stores, orbits, and later the read ground are given (the natural way to them is `astnat`); the craft is designed and built by taps.
// Chromium emulation of a phone: a real device is NOT run here. AST11_BEFORE=1: only the picture of the form (for the build before).
import { mkdir, readFile } from 'node:fs/promises';
import { fits, hudScale, phone, setUp, small } from './ast.e2e.mjs';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/ASTEROIT-1-1/', import.meta.url).pathname;
const CASES = [
  { width: 640, name: 'sucul mekanik', c: { seed: 'q38', pop: 500000, sea: true } },
  { width: 863, name: 'sucul biyo', c: { seed: 'q38', pop: 500000, sea: true, bio: true }, bio: true },
];
export async function runAst11(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const all = [...(await readFile(new URL('../src/sim/research.ts', import.meta.url), 'utf8')).matchAll(/^ {2}T\('([A-Z_]+)'/gm)].map((m) => m[1]).sort();
  await Promise.all(CASES.map(async (v) => {
    const h = await phone(browser, v.width, check, `ast11 ${v.width}x360 ${v.name}`);
    const { page, role, say, run, tick, text } = h;
    const shot = (n) => page.screenshot({ path: `${SHOTS}${process.env.AST11_BEFORE ? 'before-' : ''}${n}-${v.width}x360.png` });
    const box = async () => { await run('g.hudUi.renderModule()'); return text('mines-compare'); };
    try {
      await start(page, baseUrl, v.c);
      await hudScale(page, 100);
      const w = await setUp(page, all);
      const ores = await run(`return [...new Set(g.state.bodies.find((x) => x.id === ${w.stone}).veins.map((q) => q.resource))]`);
      await run(`g.hudUi.openMines(${w.stone})`);
      if (v.bio && !process.env.AST11_BEFORE) {
        // Without composites: the light load is said, and what a lighter craft would ask for.
        await run("st.research.done = st.research.done.filter((t) => t !== 'B_MATERIALS'); g.hudUi.renderModule()");
        await role('mines-try').tap();
        await page.waitForFunction(() => document.querySelector('[data-role="mines-offer-line"]'));
        const hint = await text('mines-offer-light');
        say('a light load: the lighter craft and what it asks for are named, with the way there', /Kompozit/.test(hint) && /araştırma gerekli/.test(hint) && (await role('mines-offer-light').locator('button, a').count()) > 0, hint);
        await role('mines-offer-light').scrollIntoViewIfNeeded().catch(() => {});
        await shot('e1-lighter');
        await run("st.research.done = [...st.research.done, 'B_MATERIALS'].sort(); g.hudUi.renderModule()");
      }
      await role('mines-try').tap();
      await page.waitForFunction(() => document.querySelector('[data-role="mines-offer-line"]'));
      await page.locator('[data-role="mines-offer"][data-tpl="sp_miner"] [data-role="mines-use"]').tap();
      await tick();
      for (let d = 0; d < 30 && !(await run('return !!col.yard?.ready.length')); d++) {
        for (const r of [`space-build-${v.bio ? 'biolab' : 'workshop'}-go`, 'space-build-launchpad-go', 'space-build']) { const b = role(r); if ((await b.count()) && !(await b.isDisabled()) && !(r === 'space-build' && (await run('return !!col.yard?.orders.length')))) { await b.tap(); await tick(); } }
        await hours(page, 48, 'col.yard?.ready.length');
      }
      await run(`g.hudUi.openMines(${w.stone})`);
      await page.locator('[data-role="mines-craft"]').first().tap();
      if (process.env.AST11_BEFORE) {
        await role('mines-start').scrollIntoViewIfNeeded();
        await shot('e2-form');
        return;
      }
      // 1. Nothing read there: no ore of the stone is named, no grade, no tonnes; the trip's cost is an estimate.
      const names = { iron: 'demir', nickel: 'nikel', titanium: 'titanyum', carbon: 'karbon', silicate: 'silikat', silicon: 'silisyum', phosphate: 'fosfat', aluminum: 'alüminyum', tungsten: 'tungsten', rareEarth: 'nadir', boron: 'bor', lithium: 'lityum', uranium: 'uranyum', copper: 'bakır', magnesium: 'magnezyum' };
      const first = await box();
      const upTo = first.split('Bir sefer')[0].toLocaleLowerCase('tr');
      say('unread ground: it says so, and names no ore, grade or amount of the stone', /belirsiz/.test(first) && !/tenör/.test(first) && !ores.some((r) => names[r] && upTo.includes(names[r])), first);
      say('the trip is told in tonnes and marked an estimate, no price and no score', /Bir sefer \(tahmin\): \d+ t/.test(first) && !/puan|kâr|para\b|kredi/i.test(first), first.slice(first.indexOf('Bir sefer')));
      // 2. Read (declared): an ore home lacks.
      await run(`const s = ${w.stone}; const i = g.state.bodies.find((x) => x.id === s).sectors.map((q) => q.index); const own = b.sectors.filter((q) => q.owner === st.id).map((q) => q.index);
        for (const k of ['known', 'assayed', 'deep', 'deepest', 'sounded']) { (st[k] ??= {})[s] = [...i]; const had = st[k][b.id] ?? []; st[k][b.id] = [...new Set([...had, ...own])].sort((x, y) => x - y); }
        for (const q of b.sectors) if (q.owner === st.id) for (const l of [q.surface, q.underground]) delete l.titanium;
        for (const x of [col, ...col.stores]) for (const m of ['titanium']) delete x.stock[m];`);
      const pick = async (r) => { await page.locator('[data-role="mines-res"]').selectOption(r).catch(() => {}); await tick(); };
      await pick('titanium');
      const lack = await box();
      say('an ore home does not have: said as read, with grade and time there', /Evde: titanyum okunan hiçbir karoda yok/.test(lack) && /tenör %/.test(lack) && /kazı|kazar/.test(lack), lack);
      await role('mines-check').tap();
      await page.waitForFunction(() => /^[✓✗]/.test(document.querySelector('[data-role="mines-check-text"]')?.textContent ?? ''));
      const flown = await box();
      const load = Number(/en çok (\d+) t/.exec(await text('mines-check-text'))?.[1] ?? 0);
      say('after the trial the cost is told to the tonne that comes home', load > 0 ? /ton başına ~\d+ t itici/.test(flown) : !/ton başına/.test(flown), { load, flown });
      for (const k of [70, 120, 100]) {
        await hudScale(page, k);
        await page.waitForTimeout(120);
        await role('mines-compare').scrollIntoViewIfNeeded();
        const f = await fits(page, '#module-panel');
        const c = await role('mines-compare').evaluate((e) => ({ over: e.scrollWidth - e.clientWidth, seen: e.getBoundingClientRect().bottom <= innerHeight + 1, px: Math.min(...[...e.querySelectorAll('small')].map((x) => parseFloat(getComputedStyle(x).fontSize))) }));
        const s = k === 100 ? await small(page, '#module-panel') : [];
        say(`HUD ${k}%: the comparison is reached by scrolling and nothing is cut`, f.ok && c.over <= 1 && c.seen && !s.length, { ...f, ...c, small: s });
        await shot(`e3-lacks-hud${k}`);
      }
      await role('mines-start').scrollIntoViewIfNeeded();
      say('the button to start stays within reach under it', await role('mines-start').evaluate((e) => { const r = e.getBoundingClientRect(); return r.height >= 28 && r.bottom <= innerHeight + 1; }));
      await shot('e2-form');
      // 3. The same ore plentiful in an own, read tile: it says that the mine at home is the cheaper way.
      await run('const q = b.sectors.find((q) => q.owner === st.id); q.surface.titanium = 9000;');
      const rich = await box();
      say('an ore home has: the mine at home is named as the cheaper way, a repeat is not advised', /asteroit pahalı yoldur/.test(rich) && /Tekrar: önerilmez/.test(rich), rich);
      await role('mines-compare').scrollIntoViewIfNeeded();
      await shot('e4-has');
      say('the player may start all the same', !(await role('mines-start').isDisabled()) || load === 0, { load });
      say('no page error', !h.errors.length, h.errors.join('; '));
    } catch (error) {
      await page.screenshot({ path: `${outDir}/ast11-${v.width}-stopped.png` }).catch(() => {});
      say('flow completed', false, `${String(error).slice(0, 600)} ${h.errors.join('; ')}`);
    } finally {
      await h.ctx.close();
    }
  }));
}
