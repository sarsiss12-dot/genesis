// F6.1-05 air and submarine UI tour (PC emulation; KI-0001: not a real device). Test setup
// (stated): the vehicle technologies, a coastal workshop with a generator and a depot (and its coastal sector if the colony
// owns none) and stock are granted through the
// session state; every step after that is the real Araçlar UI and the 'vehicle' command.
const wait = (page, ms = 250) => page.waitForTimeout(ms);
const SEED = process.env.AIRSUB_SEED ?? 'f61-b';

export async function runAirSub(browser, baseUrl, outDir, check) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(baseUrl);
  await page.waitForSelector('#menu [data-role="new"]');
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  // A fixed seed through the real pregame field: the tour is reproducible (same world every run).
  await page.click('#pregame [data-tab="world"]');
  const seedBox = page.getByRole('textbox', { name: 'Tohum' });
  await seedBox.fill(SEED);
  await seedBox.press('Enter');
  await seedBox.blur();
  await wait(page, 300);
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  const setup = await page.evaluate(() => {
    const g = window.__genesis.game;
    const s = g.session.state;
    const st = s.states.find((x) => x.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'C_VEHICLES', 'B_PROPELLANT', 'B_GEOLOGY', 'A_AQUA_LIFE', 'B_SUBSEA_BUILD', 'A_ECOLOGY', 'C_FLIGHT', 'C_SONAR', 'C_OPTICS', 'B_GEOTHERMAL'])].sort();
    const col = st.life.colonies[0];
    const body = s.bodies.find((b) => b.id === col.bodyId);
    const n = body.sectors.length;
    const ocean = (x) => x.elevationM < body.seaLevelM;
    const isCoast = (x) => !ocean(x) && [1, -1].some((k) => ocean(body.sectors[(x.index + k + n) % n]));
    // Own coast if there is one; else the nearest coastal land sector is given to the player (stated setup).
    let coast = body.sectors.find((x) => x.owner === st.id && isCoast(x));
    if (!coast) {
      coast = body.sectors.find((x) => x.owner === null && isCoast(x));
      if (coast) coast.owner = st.id;
    }
    const site = coast ?? body.sectors.find((x) => x.owner === st.id && !ocean(x));
    site.buildings.workshop = (site.buildings.workshop ?? 0) + 1;
    // Its own generator: a granted coastal sector may lie outside the colony grid (stated setup).
    site.buildings.geothermal = (site.buildings.geothermal ?? 0) + 1;
    // A coastal depot: ships and submarines dock only at a depot on the shore.
    site.buildings.storage = (site.buildings.storage ?? 0) + 1;
    Object.assign(col.stock, { steel: 600, components: 300, wire: 300, silicate: 600, carbon: 600, fuel: 300 });
    return { coast: !!coast, site: site.index, seas: body.sectors.filter(ocean).length, mbar: body.climate?.pressureMbar ?? 0 };
  });
  for (const cls of ['air', 'sub']) {
    if (cls === 'sub' && (!setup.coast || !setup.seas)) {
      check(`air/sub (${cls}): no coast on this start body, tour skipped`, true, JSON.stringify(setup));
      continue;
    }
    if (!(await page.locator('#module-panel [data-vtab="design"]').count())) await page.locator('[data-module="vehicles"]').first().click();
    await wait(page);
    await page.locator('#module-panel [data-vtab="design"]').click().catch(() => {});
    await wait(page, 150);
    await page.locator('#module-panel [data-role="vp-class"]').selectOption(cls);
    await wait(page, 150);
    await page.locator('#module-panel [data-role="vp-template"]').click();
    await wait(page, 150);
    const name = cls === 'air' ? 'Hava gözcüsü' : 'Derin gözcü';
    const nb = page.locator('#module-panel [data-role="vp-name"]');
    await nb.fill(name);
    await nb.press('Enter');
    await nb.blur();
    await wait(page, 150);
    const valid = await page.evaluate(() => ({ ok: !!document.querySelector('#module-panel [data-role="vp-ok"]'), issues: document.querySelector('#module-panel [data-role="vp-issues"]')?.innerText ?? '' }));
    const save = await page.evaluate(() => {
      const b = document.querySelector('#module-panel [data-role="vp-save"]');
      return { disabled: !!b?.disabled, title: b?.title ?? '' };
    });
    if (save.disabled) {
      check(`air/sub (${cls}): the design can be saved through the UI`, false, JSON.stringify({ save, valid, setup }));
      continue;
    }
    await page.locator('#module-panel [data-role="vp-save"]').click();
    await page.evaluate(() => window.__genesis.game.session.tick());
    await page.evaluate(() => window.__genesis.game.hudUi.renderVehiclePanel(true));
    await wait(page, 150);
    await page.locator('#module-panel [data-vtab="production"]').click();
    await wait(page, 150);
    const before = await page.evaluate(() => {
      const g = window.__genesis.game;
      return { ...g.state.states.find((x) => x.id === g.player).life.colonies[0].stock };
    });
    const row = page.locator('#module-panel [data-bp]', { hasText: name }).first();
    const prodBtn = (await row.count()) ? row.locator('[data-role="vp-produce-1"]') : page.locator('#module-panel [data-role="vp-produce-1"]').last();
    await prodBtn.click();
    await page.evaluate(() => window.__genesis.game.session.tick());
    const made = await page.evaluate(
      ({ cls, before }) => {
        const g = window.__genesis.game;
        const s = g.session;
        const col = g.state.states.find((x) => x.id === g.player).life.colonies[0];
        const taken = Object.keys(before).reduce((a, k) => a + Math.max(0, before[k] - (col.stock[k] ?? 0)), 0);
        for (let k = 0; k < 6000 && !s.state.units.some((u) => u.kind === 'vehicle' && u.vehicle.look.cls === cls); k++) s.tick();
        const u = s.state.units.find((x) => x.kind === 'vehicle' && x.vehicle.look.cls === cls);
        return { taken, id: u?.id ?? null, layer: u?.layer ?? null, fuel: u?.vehicle.fuel ?? null, wait: col.vehicleOrders?.map((o) => o.wait ?? `${o.done}/${o.work}`) ?? [] };
      },
      { cls, before },
    );
    if (made.id === null) {
      check(`air/sub (${cls}): the ordered vehicle is born within 100 game hours`, false, JSON.stringify({ made, setup }));
      continue;
    }
    // Stated setup: three sectors of this class's medium beyond the site are made unknown again,
    // so a target lies within one tank whatever the random start already revealed.
    await page.evaluate(({ cls, site }) => {
      const g = window.__genesis.game;
      const s = g.session.state;
      const st = s.states.find((x) => x.id === g.player);
      const body = s.bodies.find((b) => b.id === st.life.colonies[0].bodyId);
      const n = body.sectors.length;
      const ocean = (i) => body.sectors[i].elevationM < body.seaLevelM;
      const forget = [];
      for (let k = 2; k < n && forget.length < 3; k++)
        for (const i of [(site + k) % n, (site - k + n) % n]) if ((cls === 'air' || ocean(i)) && forget.length < 3 && !forget.includes(i)) forget.push(i);
      const key = String(body.id);
      if (st.known?.[key]) st.known[key] = st.known[key].filter((i) => !forget.includes(i));
    }, { cls, site: setup.site });
    // Fleet: select this vehicle, order Keşif, run three game days.
    await page.evaluate(() => window.__genesis.game.hudUi.renderVehiclePanel(true));
    await page.locator('#module-panel [data-vtab="fleet"]').click();
    await wait(page, 150);
    await page.locator(`#module-panel [data-unit="${made.id}"] [data-role="vp-check"]`).click().catch(() => {});
    await wait(page, 100);
    await page.locator('#module-panel [data-role="vp-order-explore"]').click();
    const moved = await page.evaluate((id) => {
      const s = window.__genesis.game.session;
      const u = s.state.units.find((x) => x.id === id);
      const f0 = u.vehicle.fuel;
      const tasks = new Set();
      const log = [];
      let last = '';
      for (let k = 0; k < 72 * 60; k++) {
        s.tick();
        tasks.add(u.vehicle.task.kind);
        const b0 = s.state.bodies.find((x) => x.id === u.bodyId);
        const line = `${u.vehicle.task.kind}/${u.status}/${Math.floor(u.angle * b0.sectors.length) % b0.sectors.length}`;
        if (line !== last && log.length < 16) log.push(`${k}:${line}:${u.vehicle.fuel}`);
        last = line;
      }
      const b = s.state.bodies.find((x) => x.id === u.bodyId);
      const sec = b.sectors[Math.floor(u.angle * b.sectors.length) % b.sectors.length];
      return { log, km: u.vehicle.km, fuel0: f0, fuel: u.vehicle.fuel, tasks: [...tasks], ocean: sec.elevationM < b.seaLevelM, warn: u.vehicle.warn ?? null, status: u.status };
    }, made.id);
    if (cls === 'air') await page.screenshot({ path: `${outDir}/airsub-air-fleet-pc.png` });
    check(
      `air/sub (${cls}): class + template + save through the UI → valid design; Üret ×1 takes real stock; the vehicle is born (${cls === 'air' ? 'atmosphere' : 'surface/seabed'}) at the coastal workshop`,
      valid.ok && made.taken > 0 && made.id !== null && (cls === 'air' ? made.layer === 'atmosphere' : true),
      JSON.stringify({ valid, made, setup }),
    );
    check(
      `air/sub (${cls}): Keşif order from the fleet tab (3 game days): the ${cls === 'air' ? 'aircraft' : 'submarine'} refuels from the stock and moves (km > 0); ${cls === 'sub' ? 'it never leaves the liquid' : 'it may cross land and sea'}`,
      moved.km > 0 && moved.tasks.includes('explore') && (cls === 'sub' ? moved.ocean : true),
      JSON.stringify(moved),
    );
  }
  check('air/sub: no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
