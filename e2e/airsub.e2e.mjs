// F6.1-05 air and submarine UI tour (PC emulation; KI-0001: not a real device). Test setup
// (stated): the vehicle technologies, a coastal workshop with a generator and a depot (and its coastal sector if the colony
// owns none) and stock are granted through the
// session state; every step after that is the real Araçlar UI and the 'vehicle' command.
import { menuItem } from './hud.mjs';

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
    window.__genesis.setStock({ steel: 600, components: 300, wire: 300, silicate: 600, carbon: 600, fuel: 300 });
    return { coast: !!coast, site: site.index, seas: body.sectors.filter(ocean).length, mbar: body.climate?.pressureMbar ?? 0 };
  });
  for (const cls of ['air', 'sub']) {
    if (cls === 'sub' && (!setup.coast || !setup.seas)) {
      // F6.2-03: a skipped tour is not a pass (the fixed seed must give a coast).
      check(`air/sub (${cls}): tour ran (no coast on this start body: SKIPPED, counted as FAIL)`, false, JSON.stringify(setup));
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
    // F6.2-03: 24 h of exploring, then the tank is drained to 40 % while it is away (stated setup) so the vehicle must
    // divert to a dock, refuel from real stock and resume its exploration; every tick checks the layer.
    const runH = (id, hours, drain) =>
      page.evaluate(({ id, hours, drain }) => {
        const s = window.__genesis.game.session;
        const u = s.state.units.find((x) => x.id === id);
        const b = s.state.bodies.find((x) => x.id === u.bodyId);
        const n = b.sectors.length;
        // The drain fires once, while the vehicle is moving at least 2 sectors from where the leg began.
        const start = Math.floor(u.angle * n) % n;
        let drained = !drain;
        let drainedAt = null;
        const tasks = [];
        const after = [];
        const log = [];
        let last = '';
        let badLayer = 0;
        let wasGrounded = false;
        let maxFuelUp = 0;
        let prevFuel = u.vehicle.fuel;
        for (let k = 0; k < hours * 60; k++) {
          s.tick();
          if (!drained) {
            const here = Math.floor(u.angle * n) % n;
            const away = Math.min((here - start + n) % n, (start - here + n) % n);
            if (u.status === 'moving' && u.vehicle.task.kind === 'explore' && away >= (u.vehicle.look.cls === 'air' ? 1 : 2)) {
              // ARAÇ-TASARIM-3: an aircraft can fly one more sector before the next hourly check of its tank; with 40 % it then
              // rightly lands and calls for help. Half a tank is what still brings it home from there.
              u.vehicle.fuel = Math.floor(u.vehicle.fuel * (u.vehicle.look.cls === 'air' ? 0.5 : 0.4));
              drained = true;
              drainedAt = `${k}:s${here}:${u.vehicle.fuel}`;
              prevFuel = u.vehicle.fuel;
              after.length = 0;
            }
          }
          const sec = b.sectors[Math.floor(u.angle * n) % n];
          const wet = sec.elevationM < b.seaLevelM;
          if (u.vehicle.look.cls === 'sub' && (!wet || u.layer === 'atmosphere')) badLayer++;
          // ARAÇ-TASARIM-3: an aircraft stands on the ground until it takes off: the tick its order comes it is not in the air yet.
          const grounded = u.vehicle.look.cls === 'air' && u.status === 'moving' && u.layer !== 'atmosphere';
          if (grounded && wasGrounded) badLayer++;
          wasGrounded = grounded;
          if (drained && u.vehicle.fuel > prevFuel) maxFuelUp = Math.max(maxFuelUp, u.vehicle.fuel - prevFuel);
          prevFuel = u.vehicle.fuel;
          const kind = u.vehicle.task.kind;
          if (tasks[tasks.length - 1] !== kind) tasks.push(kind);
          if (drainedAt !== null && after[after.length - 1] !== kind) after.push(kind);
          const line = `${kind}/${u.status}/${Math.floor(u.angle * n) % n}`;
          if (line !== last && log.length < 16) log.push(`${k}:${line}:${u.vehicle.fuel}`);
          last = line;
        }
        return { drainedAt, after, log, km: u.vehicle.km, fuel: u.vehicle.fuel, tasks, badLayer, refuelled: maxFuelUp > 0, warn: u.vehicle.warn ?? null, status: u.status, tick: s.state.tick };
      }, { id, hours, drain });
    const leg1 = await runH(made.id, 24, true);
    const leg2 = await runH(made.id, 48, false);
    // ARAÇ-TASARIM-3: with the shorter real range of a full aircraft the second sector out can already be the last target, so the
    // tank of an aircraft is drained one sector out, while it still has sectors to map.
    // The low tank happens on the first outbound trip; the return/refuel/resume may finish in the next leg.
    // A vehicle that never got two sectors out (short legs) shows the same cycle on its own: a refuel
    // started while away (moving back), real stock taken, then exploring again.
    const afterAll = leg1.drainedAt !== null ? [...leg1.after, ...leg2.tasks] : [...leg1.tasks, ...leg2.tasks];
    const awayRefuel = [...leg1.log, ...leg2.log].some((l) => /:refuel\/moving\//.test(l));
    const refuelTrip = (leg1.drainedAt !== null || awayRefuel) && afterAll.includes('refuel') && (leg1.refuelled || leg2.refuelled) && afterAll.lastIndexOf('explore') > afterAll.indexOf('refuel');
    // UI save in the middle of the activity, a few more hours, then UI load: the vehicle, its task and fuel come back.
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    // F6.3-08: after 72 h the vehicle has usually finished every target in range and parks (natural). So that
    // the save really is mid-activity, it first gets a normal move order (the same command as the fleet
    // panel / map targeting) three sectors away and the save waits until it is under way (stated setup).
    const ordered = await page.evaluate((id) => {
      const g = window.__genesis.game;
      const s = g.session;
      const u = s.state.units.find((x) => x.id === id);
      if (u.status === 'moving' || u.surveyEnd >= 0 || (u.vehicle.task.kind !== 'idle' && u.vehicle.task.kind !== 'return')) return { already: u.vehicle.task.kind };
      const b = s.state.bodies.find((x) => x.id === u.bodyId);
      const n = b.sectors.length;
      const here = Math.floor(u.angle * n) % n;
      let sector = here;
      let v = { ok: false, reason: 'none' };
      let k = 0;
      // Three sectors there and back are more than one tank of a submarine: the farthest it does set out for.
      for (const far of [3, 2, 1, -1, -2]) {
        if (u.status === 'moving') break;
        sector = (here + far + n) % n;
        v = s.submit({ issuer: g.player, cmd: { type: 'vehicle', op: 'order', unitIds: [id], task: 'move', sector } });
        for (k = 0; k < 120 && u.status !== 'moving'; k++) s.tick();
      }
      return { sector, ok: v.ok, reason: v.ok ? null : v.reason, minutes: k, status: u.status };
    }, made.id);
    console.log(`airsub ${cls} pre-save order: ${JSON.stringify(ordered)}`);
    await menuItem(page, 'Kaydet');
    const saved = await page.evaluate((id) => {
      const j = JSON.parse(localStorage.getItem('genesis.save.quick'));
      const u = window.__genesis.game.session.state.units.find((x) => x.id === id);
      return { tick: j.tick, task: u.vehicle.task.kind, fuel: u.vehicle.fuel, km: u.vehicle.km, status: u.status, angle: u.angle, target: u.targetAngle, surveyEnd: u.surveyEnd };
    }, made.id);
    await runH(made.id, 6, false);
    await menuItem(page, 'Yükle');
    const loaded = await page.evaluate((id) => {
      const s = window.__genesis.game.session.state;
      const u = s.units.find((x) => x.id === id);
      return u ? { tick: s.tick, task: u.vehicle.task.kind, fuel: u.vehicle.fuel, km: u.vehicle.km, status: u.status, angle: u.angle, target: u.targetAngle, surveyEnd: u.surveyEnd } : null;
    }, made.id);
    const leg3 = await runH(made.id, 24, false);
    // F6.3-02: the save must be taken mid-activity (moving, sampling or an active task), the load must
    // restore position/target/phase exactly, and afterwards the vehicle must really go on: more km, or
    // a real phase change (task sequence moves on). A parked vehicle with equal km no longer passes.
    const active = saved.status === 'moving' || saved.surveyEnd >= 0 || (saved.task !== 'idle' && saved.task !== 'return');
    const same = !!loaded && loaded.tick === saved.tick && loaded.task === saved.task && loaded.fuel === saved.fuel && loaded.km === saved.km && loaded.status === saved.status && loaded.angle === saved.angle && loaded.target === saved.target && loaded.surveyEnd === saved.surveyEnd;
    const progressed = leg3.km > saved.km || leg3.tasks.some((t) => t !== saved.task);
    const reload = active && same && progressed;
    const moved = { leg1, leg2: { ...leg2, log: leg2.log.slice(0, 10) }, leg3: { km: leg3.km, tasks: leg3.tasks, badLayer: leg3.badLayer }, saved, loaded };
    if (cls === 'air') await page.screenshot({ path: `${outDir}/airsub-air-fleet-pc.png` });
    check(
      `air/sub (${cls}): class + template + save through the UI → valid design; Üret ×1 takes real stock; the vehicle is born (${cls === 'air' ? 'on the ground' : 'surface/seabed'}) at the coastal workshop`,
      valid.ok && made.taken > 0 && made.id !== null && made.layer === 'surface', // ARAÇ-TASARIM-3: an aircraft is born on the ground and takes off by its orders
     
      JSON.stringify({ valid, made, setup }),
    );
    check(
      `air/sub (${cls}): Keşif order from the fleet tab (3 game days): the ${cls === 'air' ? 'aircraft' : 'submarine'} moves (km > 0); layer valid on every tick (${cls === 'sub' ? 'never leaves the liquid' : 'airborne while moving'})`,
      leg1.km > 0 && leg1.tasks.includes('explore') && leg1.badLayer + leg2.badLayer + leg3.badLayer === 0,
      JSON.stringify(moved),
    );
    check(`air/sub (${cls}): low tank → diverts to a dock, refuels from real stock, resumes exploring (F6.2-03)`, refuelTrip, JSON.stringify({ drainedAt: leg1.drainedAt, awayRefuel, after: leg1.after.slice(0, 8), leg2: leg2.tasks.slice(0, 8), refuelled: [leg1.refuelled, leg2.refuelled], log: leg1.log.slice(-6) }));
    check(`air/sub (${cls}): UI save mid-activity (asserted active) → UI load restores tick, task, fuel, km, position, target, phase; then km delta > 0 or a real phase change (F6.3-02)`, reload, JSON.stringify({ saved, loaded, km3: leg3.km }));
  }
  check('air/sub: no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
