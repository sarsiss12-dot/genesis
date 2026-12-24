// F6.0 vehicle acceptance (emulation only, not a real device; KI-0001): pregame production style,
// the Araçlar module (design → production → fleet orders) at 640x360, 863x360 (touch) and PC,
// the 2.5D vehicle model near the surface, panel fit and no page errors.
// Test setup (stated): the vehicle technologies, a facility and stock are granted through the
// session state, because reaching them by research takes in-game days. Every action after
// that goes through the real UI buttons and the 'vehicle' command.
import { mkdir } from 'node:fs/promises';

const SIZES = [
  { name: '640x360', viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, hasTouch: true, style: 'mechanical' },
  { name: '863x360', viewport: { width: 863, height: 360 }, deviceScaleFactor: 2, hasTouch: true, style: 'biological' },
  { name: 'pc', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false, style: 'mechanical' },
];
const SHOTS = new URL('../docs/screenshots/F5.1-F6.0/', import.meta.url).pathname;
const wait = (page, ms = 320) => page.waitForTimeout(ms);
const click = (page, loc, touch) => (touch ? loc.tap() : loc.click());

function panelFit(page) {
  return page.evaluate(() => {
    const p = document.getElementById('module-panel');
    const r = p.getBoundingClientRect();
    return { inside: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, hScroll: p.scrollWidth - p.clientWidth };
  });
}

export async function runVehicles(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const sz of SIZES) {
    const ctx = await browser.newContext({ viewport: sz.viewport, deviceScaleFactor: sz.deviceScaleFactor, hasTouch: sz.hasTouch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const t = sz.hasTouch;
    const n = sz.name;
    await page.goto(baseUrl);
    await page.waitForSelector('#menu [data-role="new"]');
    await page.click('#menu [data-role="new"]');
    await page.waitForSelector('#pregame [data-role="start"]');
    // --- pregame: production style chips with the strategic summary
    await click(page, page.locator('#pregame [data-tab="world"]'), t);
    await wait(page, 200);
    const group = page.getByRole('group', { name: 'Üretim ve mimari' });
    const label = sz.style === 'biological' ? 'Biyo-organik' : 'Mekanik';
    await group.scrollIntoViewIfNeeded();
    await click(page, group.getByRole('button', { name: label, exact: true }), t);
    await wait(page, 200);
    const pg = await page.evaluate(() => {
      const g = [...document.querySelectorAll('#pregame [role="group"]')].find((x) => x.getAttribute('aria-label') === 'Üretim ve mimari');
      const hint = g?.parentElement?.innerText ?? '';
      return { found: !!g, hint, cfg: window.__genesisPregame?.config?.().vehicleStyle ?? 'mechanical' };
    });
    if (n === 'pc') await page.screenshot({ path: `${SHOTS}06-pregame-vehicle-style-pc.png` });
    check(`vehicles (${n}): pregame offers mechanical / bio-organic production with a summary of trade-offs; the choice goes into the world config`, pg.found && pg.cfg === sz.style && /Mekanik/.test(pg.hint) && /Biyo-organik/.test(pg.hint) && /Karşılığı/.test(pg.hint), JSON.stringify({ found: pg.found, hint: pg.hint.slice(0, 160) }));
    await click(page, page.locator('#pregame [data-role="start"]'), t);
    await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    await wait(page, 300);
    const style = await page.evaluate(() => window.__genesis.game.state.states.find((x) => x.id === window.__genesis.game.player).vehicles?.style);
    // --- before the technology: the module opens and the save button names the missing research
    await click(page, page.locator('[data-module="vehicles"]'), t);
    await wait(page);
    const locked = await page.evaluate(() => {
      const b = document.querySelector('#module-panel [data-role="vp-save"]');
      return { disabled: b?.disabled, title: b?.title ?? '', issues: document.querySelector('#module-panel [data-role="vp-issues"]')?.innerText ?? '' };
    });
    check(`vehicles (${n}): game uses the chosen style (${sz.style}); without research the designer works but saving is disabled with the named technology`, style === sz.style && locked.disabled === true && /Yerel taşıtlar/.test(locked.issues + locked.title), JSON.stringify({ style, locked }));
    // --- test setup: technologies, a facility on own land, stock
    await page.evaluate(() => {
      const g = window.__genesis.game;
      const s = g.session.state;
      const st = s.states.find((x) => x.id === g.player);
      st.research.done = [...new Set([...st.research.done, 'C_VEHICLES', 'B_PROPELLANT', 'A_BIOMASS', 'B_GEOLOGY', 'B_GEOTHERMAL'])].sort();
      const col = st.life.colonies[0];
      const body = s.bodies.find((b) => b.id === col.bodyId);
      // Stated setup: the facility goes where a generator stands (else the most populous land sector), so a
      // random start never puts it off the grid ('tesis enerjisiz').
      const gen = (x) => (x.buildings.solar ?? 0) + (x.buildings.geothermal ?? 0) > 0;
      const land = body.sectors.filter((x) => x.owner === st.id && x.elevationM >= body.seaLevelM).sort((a, b) => Number(gen(b)) - Number(gen(a)) || b.population - a.population);
      const fac = st.vehicles.style === 'mechanical' ? 'workshop' : 'biolab';
      land[0].buildings[fac] = (land[0].buildings[fac] ?? 0) + 1;
      // F6.2-08 (KI-0059): a random start's grid can give labs a zero share; like the air/sub tour, a generator stands beside the facility.
      land[0].buildings.geothermal = (land[0].buildings.geothermal ?? 0) + 1;
      window.__genesis.setStock({ steel: 400, components: 200, wire: 200, silicate: 400, carbon: 400, biomass: 300, fuel: 50 });
      g.hudUi.renderVehiclePanel(true);
    });
    await wait(page, 200);
    // --- design through the UI: template, name, save
    await click(page, page.locator('#module-panel [data-role="vp-template"]'), t);
    await wait(page, 150);
    const nameBox = page.locator('#module-panel [data-role="vp-name"]');
    await nameBox.fill(`Gözcü ${n}`);
    await nameBox.press('Enter');
    await nameBox.blur();
    await wait(page, 200);
    const fitD = await panelFit(page);
    if (n === '640x360') await page.screenshot({ path: `${SHOTS}07-vehicles-design-640x360.png` });
    await click(page, page.locator('#module-panel [data-role="vp-save"]'), t);
    await page.evaluate(() => window.__genesis.game.session.tick());
    await page.evaluate(() => window.__genesis.game.hudUi.renderVehiclePanel(true));
    await wait(page, 200);
    const bp = await page.evaluate(() => {
      const g = window.__genesis.game;
      const st = g.state.states.find((x) => x.id === g.player);
      return { n: st.vehicles.blueprints.length, name: st.vehicles.blueprints[0]?.name, rows: document.querySelectorAll('#module-panel [data-bp]').length, preview: !!document.querySelector('#module-panel [data-role="vp-preview"]') };
    });
    check(`vehicles (${n}): template + name + save create a blueprint (r1) listed in the panel with a 2.5D preview; panel fits without horizontal scroll`, bp.n === 1 && bp.name === `Gözcü ${n}` && bp.rows === 1 && bp.preview && fitD.inside && fitD.hScroll <= 1, JSON.stringify({ bp, fitD }));
    // --- production: real stock is taken at the order
    await click(page, page.locator('#module-panel [data-vtab="production"]'), t);
    await wait(page, 200);
    const before = await page.evaluate(() => {
      const g = window.__genesis.game;
      return { ...g.state.states.find((x) => x.id === g.player).life.colonies[0].stock };
    });
    await click(page, page.locator('#module-panel [data-role="vp-produce-1"]').first(), t);
    await page.evaluate(() => window.__genesis.game.session.tick());
    await page.evaluate(() => window.__genesis.game.hudUi.renderVehiclePanel(true));
    await wait(page, 200);
    const prod = await page.evaluate((before) => {
      const g = window.__genesis.game;
      const col = g.state.states.find((x) => x.id === g.player).life.colonies[0];
      const key = Object.keys(col.vehicleOrders?.[0]?.cost ?? {})[0];
      return { orders: col.vehicleOrders?.length ?? 0, taken: key ? before[key] - col.stock[key] : 0, queueRows: document.querySelectorAll('#module-panel [data-order]').length };
    }, before);
    check(`vehicles (${n}): "Üret ×1" queues one order, takes its materials from the colony stock and shows it in the queue`, prod.orders === 1 && prod.taken > 0 && prod.queueRows === 1, JSON.stringify(prod));
    // --- run the sim until the vehicle exists (assembly / growth takes hours)
    const built = await page.evaluate(() => {
      const s = window.__genesis.game.session;
      for (let k = 0; k < 4000 && !s.state.units.some((u) => u.kind === 'vehicle'); k++) s.tick();
      for (let k = 0; k < 120; k++) s.tick();
      return s.state.units.filter((u) => u.kind === 'vehicle').map((u) => ({ id: u.id, cls: u.vehicle.look.cls, style: u.vehicle.look.style }));
    });
    if (!built.length) {
      // F6.2-08: a vehicle that is never born is a FAIL with its reason, not a crash of the whole run.
      const why = await page.evaluate(() => {
        const g = window.__genesis.game;
        const col = g.state.states.find((x) => x.id === g.player).life.colonies[0];
        return { orders: col.vehicleOrders?.map((o) => ({ wait: o.wait ?? null, done: o.done, work: o.work })) ?? [], tick: g.state.tick };
      });
      check(`vehicles (${n}): the ordered vehicle is born within ~68 game hours`, false, JSON.stringify(why));
      await ctx.close();
      continue;
    }
    await click(page, page.locator('#module-panel [data-vtab="fleet"]'), t);
    await wait(page, 200);
    await click(page, page.locator('#module-panel [data-role="vp-check"]').first(), t);
    await wait(page, 150);
    await click(page, page.locator('#module-panel [data-role="vp-order-explore"]'), t);
    await page.evaluate(() => window.__genesis.game.session.tick());
    await page.evaluate(() => window.__genesis.game.hudUi.renderVehiclePanel(true));
    await wait(page, 200);
    const fleet = await page.evaluate(() => {
      const g = window.__genesis.game;
      const u = g.state.units.find((x) => x.kind === 'vehicle');
      return { task: u?.vehicle.task.kind, resume: u?.vehicle.resume?.kind ?? null, gauges: document.querySelectorAll('#module-panel [role="meter"]').length, rows: document.querySelectorAll('#module-panel [data-unit]').length };
    });
    const fitF = await panelFit(page);
    if (n === '863x360') await page.screenshot({ path: `${SHOTS}08-vehicles-fleet-863x360.png` });
    check(`vehicles (${n}): the vehicle appears (${sz.style}), the fleet tab shows its gauges, and the Keşif order sets explore (or a refuel first that resumes explore)`, built.length === 1 && built[0].style === sz.style && fleet.rows === 1 && fleet.gauges >= 3 && (fleet.task === 'explore' || (fleet.task === 'refuel' && fleet.resume === 'explore')) && fitF.inside && fitF.hScroll <= 1, JSON.stringify({ built, fleet, fitF }));
    // --- near view: the procedural model on the surface
    if (n === 'pc') {
      await page.evaluate(() => {
        const g = window.__genesis.game;
        g.hudUi.openModule(null);
        const u = g.state.units.find((x) => x.kind === 'vehicle');
        const b = g.state.bodies.find((x) => x.id === u.bodyId);
        g.focusSurface(b.id, Math.floor(u.angle * b.sectors.length));
        g.selection = { kind: 'unit', unitId: u.id };
        g.selectedUnit = u.id;
      });
      await wait(page, 2500);
      const card = await page.evaluate(() => document.getElementById('card')?.innerText ?? '');
      await page.screenshot({ path: `${SHOTS}09-vehicle-near-pc.png` });
      check(`vehicles (${n}): near the surface the selected vehicle shows its card with fuel/range, power and condition`, /Yakıt/.test(card) && /güç/.test(card) && /durum/.test(card), card.slice(0, 120));
    }
    check(`vehicles (${n}): no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
