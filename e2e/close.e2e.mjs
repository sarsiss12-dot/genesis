// F6.3-CLOSE e2e checks. Chromium emulation of an Android landscape phone (touch, DPR 2): a real Android
// device is NOT run here (KI-0063 / K1 stay open until a physical-device pass).
import { mkdir } from 'node:fs/promises';
import { menuItem } from './hud.mjs';

const SHOTS = new URL('../docs/screenshots/F6.3-CLOSE/', import.meta.url).pathname;
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const PHONES = [
  { name: '640x360', viewport: { width: 640, height: 360 } },
  { name: '863x360', viewport: { width: 863, height: 360 } },
];

async function startGame(page, baseUrl) {
  await page.goto(baseUrl);
  await page.waitForSelector('#menu [data-role="new"]');
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page);
}

/** Layout of the HUD roots, canvas and camera as the player sees them. */
const geo = (page) =>
  page.evaluate(() => {
    const r = (sel) => {
      const q = document.querySelector(sel)?.getBoundingClientRect();
      return q ? [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)] : null;
    };
    const g = window.__genesis.game;
    return { strip: r('.modules'), top: r('#hud .topbar') ?? r('#hud'), layers: r('.layers'), canvas: [g.size.cssW, g.size.cssH], zoom: g.camera.zoom, stats: { ...g.layoutStats } };
  });

/** Screen point just inside the rim of the home body at sector `i` (rendered rotation included). */
const sectorPoint = (page, i, depth = 0.93) =>
  page.evaluate(([i, depth]) => {
    const G = window.__genesis;
    const g = G.game;
    const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
    const h = G.homeScreen();
    const a = ((i + 0.5) / b.sectors.length + g.renderRotation(b.id) + (g.camera.rot ?? 0) / (Math.PI * 2)) * Math.PI * 2;
    return { x: h.x + Math.cos(a) * h.r * depth, y: h.y + Math.sin(a) * h.r * depth, n: b.sectors.length };
  }, [i, depth]);

/** Tap the canvas at sector i's screen point and report what got selected. */
async function tapSector(page, i, depth = 0.93) {
  await page.evaluate(() => {
    const g = window.__genesis.game;
    g.selection = null;
  });
  const p = await sectorPoint(page, i, depth);
  await page.touchscreen.tap(p.x, p.y);
  await wait(page, 250);
  return page.evaluate(() => {
    const s = window.__genesis.game.selection;
    return s && s.kind === 'sector' ? s.index : null;
  });
}

export async function runClose(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  // ------------------------------------------------------------ CLOSE-01 / KI-0063 matrix
  for (const ph of PHONES) {
    const ctx = await browser.newContext({ viewport: ph.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await startGame(page, baseUrl);
    const cdp = await ctx.newCDPSession(page);
    const n = ph.name;
    // A sector on the visible face of the planet for the tap-alignment probe.
    // The world is a random one: a tile with a unit on or beside it is no probe, a tap there rightly picks the unit
    // (seen in 3 of 106 worlds). What the tap must select is unchanged.
    const probe = await page.evaluate(() => {
      const G = window.__genesis;
      const g = G.game;
      const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
      const h = G.homeScreen();
      // The sector whose rim point is nearest the screen centre-left (clear of the HUD bars and drawer).
      let best = 0;
      let bd = Infinity;
      const N = b.sectors.length;
      const units = g.state.units.filter((u) => u.bodyId === b.id && u.layer !== 'orbit').map((u) => Math.floor((((u.angle % 1) + 1) % 1) * N));
      for (let i = 0; i < N; i++) {
        if (units.some((k) => Math.min((k - i + N) % N, (i - k + N) % N) <= 3)) continue;
        const a = ((i + 0.5) / N + g.renderRotation(b.id) + (g.camera.rot ?? 0) / (Math.PI * 2)) * Math.PI * 2;
        const x = h.x + Math.cos(a) * h.r * 0.93;
        const y = h.y + Math.sin(a) * h.r * 0.93;
        const d = Math.hypot(x - innerWidth * 0.45, y - innerHeight * 0.5);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    });
    for (const scale of [70, 80, 100, 120]) {
      await page.evaluate((s) => {
        const g = window.__genesis.game;
        g.setHudLook(g.settings.hudAlpha, s);
      }, scale);
      await wait(page, 300);
      const g0 = await geo(page);
      const tap0 = await tapSector(page, probe);
      const steps = [];
      // 1) fullscreen enter + exit through the HUD button (headless: the request may be refused; the
      //    layout must be the same either way).
      const fsBtn = page.locator('#hud button[data-role="fullscreen"]');
      if (await fsBtn.count()) {
        await fsBtn.first().tap().catch(() => {});
        await wait(page, 400);
        const on = await page.evaluate(() => !!document.fullscreenElement);
        if (on) {
          await page.evaluate(() => document.exitFullscreen?.());
          await wait(page, 400);
        }
        steps.push(`fs:${on ? 'on→off' : 'refused'}`);
      }
      // 2) background: hidden + a narrower interim viewport, then visible + pageshow (bfcache) + visualViewport events.
      const bgMs = scale === 80 ? 30000 : 400;
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.setViewportSize({ width: ph.viewport.width - 48, height: ph.viewport.height - 24 });
      await wait(page, bgMs);
      await page.setViewportSize(ph.viewport);
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        window.visualViewport?.dispatchEvent(new Event('resize'));
        window.visualViewport?.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('resize'));
      });
      steps.push(`bg ${bgMs / 1000}s`);
      await wait(page, 1600);
      const g1 = await geo(page);
      const tap1 = await tapSector(page, probe);
      const same = JSON.stringify([g0.strip, g0.top, g0.layers, g0.canvas]) === JSON.stringify([g1.strip, g1.top, g1.layers, g1.canvas]);
      const remeasure = g1.stats.remeasures - g0.stats.remeasures;
      const resumes = g1.stats.resumes - g0.stats.resumes;
      check(
        `close-01 KI-0063 (${n}, HUD ${scale}%): ${steps.join(' → ')} → HUD strip/top bar/layer bar/canvas back at the first layout, no left-panel shift, zoom kept, tap on sector ${probe} still selects it (emulation; real Android NOT run)`,
        same && Math.abs(g1.zoom - g0.zoom) < 1e-9 && tap0 === probe && tap1 === probe && resumes >= 1 && remeasure <= 2 * resumes && g1.strip?.[0] === g0.strip?.[0],
        JSON.stringify({ before: [g0.strip, g0.canvas], after: [g1.strip, g1.canvas], tap: [tap0, tap1], resumes, remeasure }),
      );
    }
    // 3) real safe-area measurement: a 32 px left inset (landscape notch) appears, then goes again; the
    //    strip must clear it by exactly the inset at every HUD scale (CSS zoom must not scale the inset).
    for (const scale of [70, 100, 120]) {
      await page.evaluate((s) => window.__genesis.game.setHudLook(window.__genesis.game.settings.hudAlpha, s), scale);
      await wait(page, 300);
      const s0 = await geo(page);
      let inset;
      try {
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 32, top: 0, right: 0, bottom: 0 } });
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await wait(page, 500);
        inset = await geo(page);
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 0, top: 0, right: 0, bottom: 0 } });
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await wait(page, 500);
      } catch (e) {
        inset = { error: String(e) };
      }
      const s1 = await geo(page);
      const tap2 = await tapSector(page, probe);
      const shift = inset && !inset.error ? inset.strip[0] - s0.strip[0] : null;
      check(
        `close-01 KI-0063 (${n}, HUD ${scale}%): safe-area inset measured (CDP override, 32 px left notch): module strip shifts by the inset (not by inset × HUD scale) and returns, measured insetL 32→0, taps stay aligned`,
        shift !== null && Math.abs(shift - 32) <= 1 && inset.stats.insetL === 32 && s1.stats.insetL === 0 && s1.strip[0] === s0.strip[0] && tap2 === probe,
        JSON.stringify({ base: s0.strip, inset: inset?.strip ?? inset, back: s1.strip, shift, insetL: [inset?.stats?.insetL, s1.stats.insetL], tap2 }),
      );
    }
    await page.screenshot({ path: `${SHOTS}01-resume-${n}.png` });
    check(`close-01 KI-0063 (${n}): no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await runClose04(browser, baseUrl, check);
  await runClose05(browser, baseUrl, check);
  await runClose06(browser, baseUrl, check);
}

// ------------------------------------------------------------ CLOSE-04 (640x360 touch emulation)
// Test setup (stated): vehicle research, a workshop + generator and stock are granted through the
// session state (reaching them takes in-game days); the design and production then go through the
// real UI and the vehicle is born by ticking the real session. For the drawer scroll test 11 more
// vehicles are added as copies of the produced one (state edit, stated in the check text).
/**
 * CLOSE-04/05 shared setup on a fixed world: vehicle research, a workshop + generator and stock are granted
 * through the session state (stated); the design and the production go through the real Araçlar UI and the
 * vehicle is born by ticking the real session. Returns the produced vehicle (or null).
 */
async function vehicleWorld(page, baseUrl, seed) {
  const tap = (loc) => loc.tap();
  // A fixed world (the pregame "Tohum" field) so the tile/vehicle layout is reproducible.
  await page.goto(baseUrl);
  await page.waitForSelector('#menu [data-role="new"]');
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="start"]');
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await wait(page, 300);
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page);
  await page.evaluate(() => {
    const g = window.__genesis.game;
    const s = g.session.state;
    const st = s.states.find((x) => x.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'C_VEHICLES', 'B_PROPELLANT', 'B_GEOLOGY', 'B_GEOTHERMAL'])].sort();
    const col = st.life.colonies[0];
    const body = s.bodies.find((b) => b.id === col.bodyId);
    const gen = (x) => (x.buildings.solar ?? 0) + (x.buildings.geothermal ?? 0) > 0;
    const land = body.sectors.filter((x) => x.owner === st.id && x.elevationM >= body.seaLevelM).sort((a, b) => Number(gen(b)) - Number(gen(a)) || b.population - a.population);
    land[0].buildings.workshop = (land[0].buildings.workshop ?? 0) + 1;
    land[0].buildings.geothermal = (land[0].buildings.geothermal ?? 0) + 1;
    window.__genesis.setStock({ steel: 400, components: 200, wire: 200, silicate: 400, carbon: 400, fuel: 50 });
    // The start scouts stay home (the tile task must go to the vehicle).
    for (const u of s.units) if (u.owner === st.id && u.kind === 'scout') u.explore = true;
  });
  await tap(page.locator('[data-module="vehicles"]'));
  await wait(page, 300);
  await page.evaluate(() => window.__genesis.game.hudUi.renderVehiclePanel(true));
  await tap(page.locator('#module-panel [data-role="vp-template"]'));
  await wait(page, 150);
  const nameBox = page.locator('#module-panel [data-role="vp-name"]');
  await nameBox.fill('Gözcü');
  await nameBox.press('Enter');
  await nameBox.blur();
  await wait(page, 200);
  await tap(page.locator('#module-panel [data-role="vp-save"]'));
  await page.evaluate(() => window.__genesis.game.session.tick());
  await page.evaluate(() => window.__genesis.game.hudUi.renderVehiclePanel(true));
  await tap(page.locator('#module-panel [data-vtab="production"]'));
  await wait(page, 200);
  await tap(page.locator('#module-panel [data-role="vp-produce-1"]').first());
  const born = await page.evaluate(() => {
    const s = window.__genesis.game.session;
    for (let k = 0; k < 6000 && !s.state.units.some((u) => u.kind === 'vehicle'); k++) s.tick();
    // The new vehicle fills its tank at the dock (natural service from the colony stock).
    const u = s.state.units.find((x) => x.kind === 'vehicle');
    for (let k = 0; u && k < 1440 && (u.vehicle.fuel < 990 || u.vehicle.task.kind !== 'idle'); k++) s.tick();
    return u ? { id: u.id, fuel: u.vehicle.fuel, sampler: JSON.stringify(u.vehicle.look.parts).includes('sampler') } : null;
  });
  await page.evaluate(() => window.__genesis.game.hudUi.openModule(null));
  await wait(page, 200);
  return born;
}

const hasRefOk = (r) => r.hasRef && r.task0 === 'refuel' && r.fuel > r.f0 && r.km > 0;

export async function runClose04(browser, baseUrl, check, seed = 'c4c') {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const tap = (loc) => loc.tap();
  const born = await vehicleWorld(page, baseUrl, seed);
  if (!born) {
    check('close-04: the ordered vehicle is born (setup)', false, 'no vehicle');
    await ctx.close();
    return;
  }
  // ---- tile card by a real-coordinate tap. A tile the card offers the vehicle for is looked up by
  // reading the card (selection set per tile, read only); the camera is turned so the tile is on the
  // visible face (as a player pans), then the tile is tapped at its real screen coordinates.
  const offer = await page.evaluate(async (id) => {
    const g = window.__genesis.game;
    const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
    const u = g.state.units.find((x) => x.id === id);
    const n = b.sectors.length;
    const here = Math.floor(u.angle * n);
    const st = g.state.states.find((x) => x.id === g.player);
    const assayed = st.assayed?.[String(b.id)] ?? [];
    const offers = [];
    for (let j = 1; j < n / 2; j++)
      for (const i of [(here + j) % n, (here - j + n) % n]) {
        g.selection = { kind: 'sector', bodyId: b.id, index: i };
        g.hudUi.renderCard();
        const sv = document.querySelector('#card [data-role="card-survey"]');
        const ex = document.querySelector('#card [data-role="card-explore"]');
        if (sv && !sv.disabled && /Araç/.test(sv.title)) offers.push({ i, task: 'survey', rank: 0 });
        else if (ex && !ex.disabled && /Araç/.test(ex.title)) offers.push({ i, task: 'explore', rank: assayed.includes(i) ? 2 : 1 });
      }
    g.selection = null;
    // Prefer a tile still to analyse (the whole move → map → analyse chain), nearest first.
    return offers.sort((x, y) => x.rank - y.rank)[0] ?? null;
  }, born.id);
  let picked = null;
  let cardText = '';
  const tried = [];
  if (offer) {
    // Turn the view so the tile faces the left-centre of the screen (camera only; physics unchanged).
    await page.evaluate((i) => {
      const G = window.__genesis;
      const g = G.game;
      const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
      const h = G.homeScreen();
      const want = Math.atan2(innerHeight * 0.5 - h.y, innerWidth * 0.4 - h.x) / (Math.PI * 2);
      const a = (i + 0.5) / b.sectors.length + g.renderRotation(b.id) + (g.camera.rot ?? 0) / (Math.PI * 2);
      g.camera.rot = (g.camera.rot ?? 0) + (want - a) * Math.PI * 2;
      g.selection = null;
    }, offer.i);
    await wait(page, 300);
    if (await page.locator('#details:not(.hidden) .close').count()) await tap(page.locator('#details:not(.hidden) .close').first());
    // Units stand on the surface and take a tap there (unit pick wins): tap the tile's ground, below them.
    const h = await page.evaluate(() => window.__genesis.homeScreen().r);
    const depth = 1 - Math.min(0.2, 40 / h);
    const pt = await sectorPoint(page, offer.i, depth);
    const got = await tapSector(page, offer.i, depth);
    const dbg = await page.evaluate(({ x, y }) => ({ el: document.elementFromPoint(x, y)?.id || document.elementFromPoint(x, y)?.className, sel: window.__genesis.game.selection, su: window.__genesis.game.selectedUnit, rot: window.__genesis.game.camera.rot, follow: !!window.__genesis.game.camera.follow }), pt);
    tried.push([pt, dbg]);
    const info = await page.evaluate(() => ({
      survey: { on: !!document.querySelector('#card [data-role="card-survey"]:not([disabled])'), title: document.querySelector('#card [data-role="card-survey"]')?.title ?? '' },
      explore: { on: !!document.querySelector('#card [data-role="card-explore"]:not([disabled])'), title: document.querySelector('#card [data-role="card-explore"]')?.title ?? '' },
    }));
    tried.push([offer.i, got, info[offer.task].title.slice(0, 90)]);
    if (got === offer.i && info[offer.task].on) {
      picked = { sector: offer.i, task: offer.task };
      cardText = info[offer.task].title;
    }
  }
  if (!picked) {
    check('close-04: a real tap on a visible tile opens its card with "Keşfe gönder"/"Analiz et" for the vehicle', false, JSON.stringify({ born, offer, tried }));
  } else {
    const before = await page.evaluate(([id, sector]) => {
      const g = window.__genesis.game;
      const st = g.state.states.find((x) => x.id === g.player);
      const u = g.state.units.find((x) => x.id === id);
      return { km: u.vehicle.km, assayed: (st.assayed?.[String(u.bodyId)] ?? []).length, known: (st.known?.[String(u.bodyId)] ?? []).length, trips: u.vehicle.log?.trips ?? 0, tileAssayed: (st.assayed?.[String(u.bodyId)] ?? []).includes(sector) };
    }, [born.id, picked.sector]);
    await tap(page.locator(`#card [data-role="card-${picked.task}"]`));
    await page.evaluate(() => window.__genesis.game.session.tick());
    const ordered = await page.evaluate((id) => {
      const u = window.__genesis.game.state.units.find((x) => x.id === id);
      return { task: u.vehicle.task.kind, surveyAt: u.surveyAt ?? null };
    }, born.id);
    // Run the real session until the task is finished.
    const run = await page.evaluate(
      ({ id, sector, task }) => {
        const g = window.__genesis.game;
        const s = g.session;
        const st = s.state.states.find((x) => x.id === g.player);
        const u = s.state.units.find((x) => x.id === id);
        let reached = false;
        let done = false;
        for (let k = 0; k < 10 * 1440 && !(done && u.vehicle.task.kind === 'idle'); k++) {
          s.tick();
          const n = s.state.bodies.find((b) => b.id === u.bodyId).sectors.length;
          if (Math.floor(u.angle * n) === sector) reached = true;
          if (task === 'survey' ? (st.assayed?.[String(u.bodyId)] ?? []).includes(sector) : (st.known?.[String(u.bodyId)] ?? []).includes(sector)) done = true;
        }
        return { reached, done, km: u.vehicle.km, fuel: u.vehicle.fuel, task: u.vehicle.task.kind, at: Math.floor(u.angle * 64) };
      },
      { id: born.id, sector: picked.sector, task: picked.task },
    );
    // Second real tap on the same (now mapped) tile: "Analiz et" assigns the vehicle's sampler.
    // A vehicle with a sampler analyses while it maps: then the explore task already did the assay.
    const assayedByTrip = !before.tileAssayed && (await page.evaluate(([sector]) => {
      const g = window.__genesis.game;
      const st = g.state.states.find((x) => x.id === g.player);
      return (st.assayed?.[String(g.state.homeBodyId)] ?? []).includes(sector);
    }, [picked.sector]));
    let assay = { skipped: picked.task === 'survey', assayedByTrip };
    if (picked.task === 'explore' && !assayedByTrip) {
      await page.evaluate(() => (window.__genesis.game.selection = null));
      const h2 = await page.evaluate(() => window.__genesis.homeScreen().r);
      const got2 = await tapSector(page, picked.sector, 1 - Math.min(0.2, 40 / h2));
      const sv = page.locator('#card [data-role="card-survey"]');
      const title = (await sv.count()) ? await sv.getAttribute('title') : '';
      const on = (await sv.count()) && !(await sv.isDisabled()) && /Araç/.test(title ?? '');
      if (on) await tap(sv);
      assay = await page.evaluate(
        ({ id, sector }) => {
          const g = window.__genesis.game;
          const s = g.session;
          const st = s.state.states.find((x) => x.id === g.player);
          const u = s.state.units.find((x) => x.id === id);
          s.tick();
          const task0 = u.vehicle.task.kind;
          let done = false;
          for (let k = 0; k < 5 * 1440 && !(done && u.vehicle.task.kind === 'idle'); k++) {
            s.tick();
            if ((st.assayed?.[String(u.bodyId)] ?? []).includes(sector)) done = true;
          }
          return { task0, done, fuel: u.vehicle.fuel };
        },
        { id: born.id, sector: picked.sector },
      );
      Object.assign(assay, { got2, title: (title ?? '').slice(0, 70), on: !!on });
    }
    run.assay = assay;
    // Refuel through the units drawer: the vehicle's row → "İkmal"; it drives to a dock and is filled from the colony stock.
    await page.evaluate((id) => {
      const ui = window.__genesis.game.hudUi;
      ui.unitsUi.sel = id;
    }, born.id);
    await tap(page.locator('[data-role="units-tab"]'));
    await wait(page, 250);
    const refBtn = page.locator('#card [data-role="ud-detail"] [data-role="ud-refuel"]');
    const hasRef = (await refBtn.count()) === 1;
    if (hasRef) await tap(refBtn);
    const refuel = await page.evaluate((id) => {
      const s = window.__genesis.game.session;
      const u = s.state.units.find((x) => x.id === id);
      s.tick();
      const task0 = u.vehicle.task.kind;
      const f0 = u.vehicle.fuel;
      let docked = false;
      for (let k = 0; k < 3 * 1440 && !(docked && u.vehicle.task.kind === 'idle'); k++) {
        s.tick();
        if (u.vehicle.fuel > f0) docked = true;
      }
      return { task0, f0, fuel: u.vehicle.fuel, km: u.vehicle.km, task: u.vehicle.task.kind };
    }, born.id);
    await tap(page.locator('[data-role="units-tab"]'));
    run.refuel = { hasRef, ...refuel };
    check(
      `close-04: a real-coordinate tap on tile s${picked.sector} opens its card; "${picked.task === 'survey' ? 'Analiz et' : 'Keşfe gönder'}" assigns the vehicle (${cardText.slice(0, 60)}); it drives there, the tile is ${picked.task === 'survey' ? 'analysed' : 'mapped'}, and then its drawer row "İkmal" sends it to a dock where it is refilled from the colony stock (setup stated)`,
      ordered.task !== 'idle' && run.reached && run.done && run.km > before.km && run.fuel < 1000 && (run.assay.skipped || run.assay.assayedByTrip || (run.assay.on && run.assay.task0 === 'survey' && run.assay.done)) && hasRefOk(run.refuel),
      JSON.stringify({ picked, ordered, before, run }),
    );
  }
  // ---- camera: selecting a unit in the drawer does not move the camera; the drawer returns after a cancelled targeting.
  await page.evaluate(() => {
    const g = window.__genesis.game;
    g.selection = null;
  });
  await tap(page.locator('[data-role="units-tab"]'));
  await wait(page, 200);
  const cam0 = await page.evaluate(() => ({ cx: window.__genesis.game.camera.cx, cy: window.__genesis.game.camera.cy, z: window.__genesis.game.camera.zoom, rot: window.__genesis.game.camera.rot }));
  await tap(page.locator('#card [data-role="ud-unit"]').last());
  await wait(page, 300);
  const cam1 = await page.evaluate(() => ({ cx: window.__genesis.game.camera.cx, cy: window.__genesis.game.camera.cy, z: window.__genesis.game.camera.zoom, rot: window.__genesis.game.camera.rot }));
  check('close-04: selecting a unit in the drawer opens its detail without moving the camera', JSON.stringify(cam0) === JSON.stringify(cam1) && (await page.locator('#card [data-role="ud-detail"]').count()) === 1, JSON.stringify({ cam0, cam1 }));
  const moveBtn = page.locator('#card [data-role="ud-move"]');
  if (await moveBtn.count()) {
    await tap(moveBtn);
    await wait(page, 150);
    const aside = await page.evaluate(() => !document.querySelector('#card.units-drawer:not(.hidden)'));
    await tap(page.locator('[data-role="target-cancel"]'));
    await wait(page, 200);
    const back = await page.evaluate(() => ({ open: window.__genesis.game.hudUi.unitsUi.open, visible: !!document.querySelector('#card.units-drawer:not(.hidden)'), targeting: window.__genesis.game.targeting }));
    check('close-04: the drawer steps aside for targeting and comes back after "İptal"', aside && back.open && back.visible && back.targeting === null, JSON.stringify({ aside, back }));
  } else check('close-04: the unit detail offers "Hareket et"', false, 'no ud-move');
  // ---- drawer with 12 units: group commands, group range, scroll kept through 10x refreshes and targeting.
  await page.evaluate((id) => {
    const g = window.__genesis.game;
    const s = g.session.state;
    const u = s.units.find((x) => x.id === id);
    for (let i = 0; i < 11; i++) {
      const c = structuredClone(u);
      c.id = s.nextId++;
      c.angle = u.angle;
      c.vehicle.task = { kind: 'idle' };
      delete c.surveyAt;
      c.surveyEnd = -1;
      c.status = 'idle';
      c.targetAngle = null;
      s.units.push(c);
    }
    g.hudUi.unitsUi.sel = null;
  }, born.id);
  await tap(page.locator('[data-role="units-tab"]'));
  await wait(page, 150);
  if (!(await page.locator('#card.units-drawer:not(.hidden)').count())) await tap(page.locator('[data-role="units-tab"]'));
  await wait(page, 300);
  const grp = await page.evaluate(() => ({
    rows: document.querySelectorAll('#card [data-role="ud-unit"]').length,
    acts: [...document.querySelectorAll('#card [data-role="ud-group-acts"] button')].map((b) => b.dataset.role),
    range: document.querySelector('#card [data-role="ud-group-range"]')?.textContent ?? '',
    canScroll: document.getElementById('card').scrollHeight - document.getElementById('card').clientHeight,
  }));
  check('close-04: 12 vehicles (11 added by state edit) list as one group with Move/Explore/Refuel/Cancel group commands and the group\'s most limiting range', grp.rows >= 12 && ['ud-group-move', 'ud-group-explore', 'ud-group-refuel', 'ud-group-stop'].every((r) => grp.acts.includes(r)) && /Grup menzili: \d+ km \(en kısa: #\d+\)|Grup hareket edemez/.test(grp.range) && grp.canScroll > 0, JSON.stringify(grp));
  // Scroll to the middle and expand a lower unit; then 10x refreshes and a targeting round trip.
  const s0 = await page.evaluate(() => {
    const c = document.getElementById('card');
    c.scrollTop = Math.floor((c.scrollHeight - c.clientHeight) / 2);
    c.__close04 = 1;
    return c.scrollTop;
  });
  const rows = page.locator('#card [data-role="ud-unit"]');
  await tap(rows.nth(6));
  await wait(page, 200);
  const sel0 = await page.evaluate(() => window.__genesis.game.hudUi.unitsUi.sel);
  const st0 = await page.evaluate(() => document.getElementById('card').scrollTop);
  await page.evaluate(() => window.__genesis.game.setSpeed(10));
  await wait(page, 1500);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 200);
  const live = await page.evaluate(() => ({ same: document.getElementById('card').__close04 === 1, scroll: document.getElementById('card').scrollTop, sel: window.__genesis.game.hudUi.unitsUi.sel, detail: document.querySelectorAll('#card [data-role="ud-detail"]').length, tick: window.__genesis.game.state.tick }));
  // The group button sits above the expanded row: a finger scrolls to it first; that position is the one to keep.
  const gm = page.locator('#card [data-role="ud-group-move"]').first();
  await gm.scrollIntoViewIfNeeded();
  const stT = await page.evaluate(() => document.getElementById('card').scrollTop);
  await tap(gm);
  await wait(page, 150);
  await tap(page.locator('[data-role="target-cancel"]'));
  await wait(page, 300);
  const after = await page.evaluate(() => ({ scroll: document.getElementById('card').scrollTop, sel: window.__genesis.game.hudUi.unitsUi.sel, open: !!document.querySelector('#card.units-drawer:not(.hidden)') }));
  after.before = stT;
  check(
    'close-04: drawer with 12 units: scrolled (dScroll > 0), a unit expanded; 10x refreshes keep the same panel, scroll and selection; a group targeting round trip keeps scroll, expansion and selection',
    s0 > 0 && live.same && Math.abs(live.scroll - st0) <= 2 && live.sel === sel0 && live.detail === 1 && after.open && Math.abs(after.scroll - stT) <= 2 && after.sel === sel0,
    JSON.stringify({ s0, st0, sel0, live, after }),
  );
  await page.screenshot({ path: `${SHOTS}04-drawer-group-640x360.png` });
  // Group "İkmal": one authorised command for every vehicle of the group.
  await tap(page.locator('#card [data-role="ud-group-refuel"]').first());
  await page.evaluate(() => window.__genesis.game.session.tick());
  const ref = await page.evaluate(() => {
    const g = window.__genesis.game;
    return g.state.units.filter((u) => u.owner === g.player && u.kind === 'vehicle').map((u) => u.vehicle.task.kind);
  });
  check('close-04: group "Hepsi: İkmal" orders every vehicle of the group through the vehicle command (refuel task or already full and idle)', ref.length >= 12 && ref.every((k) => k === 'refuel' || k === 'idle') && ref.some((k) => k === 'refuel'), JSON.stringify(ref));
  await tap(page.locator('#card [data-role="ud-group-stop"]').first());
  await page.evaluate(() => window.__genesis.game.session.tick());
  const stop = await page.evaluate(() => {
    const g = window.__genesis.game;
    return g.state.units.filter((u) => u.owner === g.player && u.kind === 'vehicle').map((u) => u.vehicle.task.kind);
  });
  check('close-04: group "Hepsi: İptal" stops every vehicle of the group', stop.every((k) => k === 'idle'), JSON.stringify(stop));
  await tap(page.locator('[data-role="units-tab"]'));
  // ---- build list: scroll + expanded card kept through 10x refreshes.
  if (await page.locator('#economy-panel').isVisible()) await tap(page.locator('#economy-panel .close'));
  await tap(page.locator('[data-role="economy-toggle"]'));
  await page.waitForSelector('#economy-panel [data-role="ep-tabs"]');
  await tap(page.locator('#economy-panel [data-tab="build"]'));
  await wait(page, 250);
  const b0 = await page.evaluate(() => {
    const pane = document.querySelector('#economy-panel .ep-pane');
    pane.scrollTop = Math.floor((pane.scrollHeight - pane.clientHeight) / 2);
    pane.__close04 = 1;
    return { scroll: pane.scrollTop, max: pane.scrollHeight - pane.clientHeight };
  });
  await page.evaluate(() => window.__genesis.game.setSpeed(10));
  await wait(page, 1500);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 200);
  const b1 = await page.evaluate(() => {
    const pane = document.querySelector('#economy-panel .ep-pane');
    return { same: pane.__close04 === 1, scroll: pane.scrollTop };
  });
  check('close-04: build list scrolled to the middle (dScroll > 0) keeps the same panel and scroll through 10x refreshes', b0.scroll > 0 && b1.same && Math.abs(b1.scroll - b0.scroll) <= 2, JSON.stringify({ b0, b1 }));
  await tap(page.locator('#economy-panel .close'));
  // ---- research graph: two-finger centroid pan (x and y), pinch 1000→1600, 1↔2 finger transitions, touchcancel.
  await page.evaluate(() => {
    const g = window.__genesis.game;
    g.hudUi.researchUi.zoom = 1000;
    g.hudUi.openModule('research');
  });
  await wait(page, 300);
  const box = await page.evaluate(() => {
    const v = document.querySelector('[data-role="rp-graph-view"]');
    v.scrollIntoView({ block: 'center' });
    v.scrollLeft = 120;
    v.scrollTop = 40;
    const r = v.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  });
  const cdp = await ctx.newCDPSession(page);
  const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const view = () =>
    page.evaluate(() => {
      const v = document.querySelector('[data-role="rp-graph-view"]');
      return { left: v.scrollLeft, top: v.scrollTop, w: Number(v.querySelector('svg').getAttribute('width')), zoom: window.__genesis.game.hudUi.researchUi.zoom ?? 1000, cam: window.__genesis.game.camera.zoom, panel: document.getElementById('module-panel').scrollTop };
    });
  const v0 = await view();
  // Pinch 1000 → 1600 about a fixed midpoint (60 px → 96 px apart).
  await tp('touchStart', [[box.x - 30, box.y], [box.x + 30, box.y]]);
  for (let i = 1; i <= 9; i++) {
    await tp('touchMove', [[box.x - 30 - i * 2, box.y], [box.x + 30 + i * 2, box.y]]);
    await wait(page, 25);
  }
  await tp('touchEnd', []);
  await wait(page, 300);
  const vZoom = await view();
  // Pan only (at 1.6x the graph has room both ways): both fingers move left/up by the same amount.
  const vP0 = await page.evaluate(() => {
    const v = document.querySelector('[data-role="rp-graph-view"]');
    v.scrollLeft = 200;
    v.scrollTop = 60;
    return { left: v.scrollLeft, top: v.scrollTop, maxTop: v.scrollHeight - v.clientHeight, maxLeft: v.scrollWidth - v.clientWidth };
  });
  await tp('touchStart', [[box.x - 30, box.y], [box.x + 30, box.y]]);
  for (let i = 1; i <= 8; i++) {
    await tp('touchMove', [[box.x - 30 - i * 5, box.y - i * 2], [box.x + 30 - i * 5, box.y - i * 2]]);
    await wait(page, 25);
  }
  const vPan = await view();
  // 2 → 1 finger: the zoom is committed, the last finger does not jump the graph.
  await tp('touchEnd', [[box.x + 30 - 40, box.y - 16]]);
  await wait(page, 150);
  await tp('touchEnd', []);
  await wait(page, 250);
  const vOne = await view();
  // touchcancel mid-gesture commits what was shown (no stuck gesture).
  await tp('touchStart', [[box.x - 30, box.y], [box.x + 30, box.y]]);
  await tp('touchMove', [[box.x - 34, box.y], [box.x + 34, box.y]]);
  await tp('touchCancel', []);
  await wait(page, 300);
  const vCancel = await view();
  check(
    'close-04: research graph two-finger move pans the graph in x and y (≈ the finger movement), zoom unchanged; map camera and panel do not move',
    Math.abs(vPan.left - vP0.left - 40) <= 6 && Math.abs(vPan.top - vP0.top - 16) <= 6 && vPan.w === vZoom.w && vPan.cam === v0.cam && vPan.panel === v0.panel,
    JSON.stringify({ vP0, vPan }),
  );
  check('close-04: lifting one finger (2→1) commits and leaves the graph where it was', Math.abs(vOne.left - vPan.left) <= 2 && Math.abs(vOne.top - vPan.top) <= 2 && vOne.zoom === 1600, JSON.stringify({ vPan, vOne }));
  check('close-04: pinch 60→96 px zooms the graph 1000→1600 (committed), map camera and panel untouched', v0.zoom === 1000 && vZoom.zoom === 1600 && vZoom.w > v0.w && vZoom.cam === v0.cam && vZoom.panel === v0.panel, JSON.stringify({ v0, vZoom }));
  check('close-04: touchcancel mid-gesture commits the shown zoom (no stuck gesture state)', vCancel.zoom >= 500 && vCancel.zoom <= 1600 && vCancel.cam === v0.cam, JSON.stringify(vCancel));
  await page.screenshot({ path: `${SHOTS}04-research-pan-640x360.png` });
  check('close-04: no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ------------------------------------------------------------ CLOSE-05 map role pictograms
// Fixture (stated): one land vehicle is produced through the real UI (vehicleWorld); copies of it are added by
// state edit: two more land vehicles beside it (a group of 3), one changed to the air class (atmosphere layer)
// and one to the submarine class on the nearest liquid sector. A build order is placed through the real 'build'
// command so a worker crew works on a site. Everything else (drawing, grouping, picking) is the real build.
export async function runClose05(browser, baseUrl, check) {
  const ctx = await browser.newContext({ viewport: { width: 863, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const born = await vehicleWorld(page, baseUrl, 'c4c');
  if (!born) {
    check('close-05: the produced vehicle exists (setup)', false, 'no vehicle');
    await ctx.close();
    return;
  }
  const fx = await page.evaluate((id) => {
    const g = window.__genesis.game;
    const s = g.session.state;
    const u = s.units.find((x) => x.id === id);
    const b = s.bodies.find((x) => x.id === u.bodyId);
    const n = b.sectors.length;
    const clone = (over) => {
      const c = structuredClone(u);
      c.id = s.nextId++;
      c.vehicle.task = { kind: 'idle' };
      c.targetAngle = null;
      c.status = 'idle';
      Object.assign(c, over);
      s.units.push(c);
      return c;
    };
    const land = [u.id, clone({ angle: u.angle + 0.0008 }).id, clone({ angle: u.angle - 0.0008 }).id];
    const air = clone({ angle: (u.angle + 2.5 / n) % 1, layer: 'atmosphere', altitudeKm: 2 });
    air.vehicle.look = { ...air.vehicle.look, cls: 'air' };
    const here = Math.floor(u.angle * n);
    let sea = null;
    for (let k = 1; k < n / 2 && sea === null; k++) for (const i of [(here + k) % n, (here - k + n) % n]) if (sea === null && b.sectors[i].elevationM < b.seaLevelM) sea = i;
    let sub = null;
    if (sea !== null) {
      const c = clone({ angle: (sea + 0.5) / n, layer: 'surface', altitudeKm: -0.2 });
      c.vehicle.look = { ...c.vehicle.look, cls: 'sub' };
      sub = c.id;
    }
    // A real build order: the colony's most populated own land sector.
    const st = s.states.find((x) => x.id === g.player);
    const col = st.life.colonies[0];
    const site = b.sectors.filter((x) => x.owner === st.id && x.elevationM >= b.seaLevelM).sort((p, q) => q.population - p.population)[0];
    g.submit({ issuer: st.id, cmd: { type: 'build', bodyId: b.id, sector: site.index, building: 'housing' } });
    let k = 0;
    for (; k < 720 && !col.orders.some((o) => o.layer === 'surface' && o.crew && !o.wait && !o.paused && !(o.arrive > s.tick)); k++) g.session.tick();
    const work = col.orders.find((o) => o.layer === 'surface' && o.crew && !o.wait && !o.paused);
    return { land, air: air.id, sub, sea, worker: work ? work.sector : null, ticks: k };
  }, born.id);
  const marks = () =>
    page.evaluate(() => {
      const G = window.__genesis;
      const g = G.game;
      const h = G.homeScreen();
      return { h, rects: g.hudRects, marks: g.symbolMarks.map((m) => ({ ...m })), stats: { ...g.lastRenderStats }, sel: g.selectedUnit, zoom: g.camera.zoom };
    });
  const geomOk = (o) => {
    const bad = [];
    for (const m of o.marks) {
      const ax = m.ax - o.h.x;
      const ay = m.ay - o.h.y;
      const dx = m.x - o.h.x;
      const dy = m.y - o.h.y;
      const sin = Math.abs(ax * dy - ay * dx) / (Math.hypot(ax, ay) * Math.hypot(dx, dy));
      // On the outward ray of the real position, or moved aside by at most two disc steps along the ring (room).
      if (sin > Math.sin(Math.min(Math.PI / 2, (m.r * 2.3 * 2 + m.r) / Math.hypot(dx, dy) + Math.asin(Math.min(1, (m.r * 2.4) / Math.hypot(ax, ay))))) + 1e-6 || Math.hypot(dx, dy) <= Math.hypot(ax, ay)) bad.push(['ray', m.role, +sin.toFixed(4)]);
      for (const q of o.rects) if (m.x + m.r > q.x0 && m.x - m.r < q.x1 && m.y + m.r > q.y0 && m.y - m.r < q.y1) bad.push(['hud', m.role]);
    }
    for (let i = 0; i < o.marks.length; i++) for (let j = i + 1; j < o.marks.length; j++) if (Math.hypot(o.marks[i].x - o.marks[j].x, o.marks[i].y - o.marks[j].y) < o.marks[i].r + o.marks[j].r) bad.push(['overlap', o.marks[i].role, o.marks[j].role]);
    return bad;
  };
  const roleSet = (o) => Object.fromEntries(o.marks.map((m) => [m.role, m.count]));
  const focusMid = async (k) => {
    await page.evaluate((k) => {
      const g = window.__genesis.game;
      g.flyTo(g.state.homeBodyId, g.bodyZoom(g.state.homeBodyId) * k);
    }, k);
    await wait(page, 1300);
  };
  // ---- matrix: 640/863 × HUD 70/120 % × 1x/10x at mid zoom.
  for (const vp of PHONES) {
    await page.setViewportSize(vp.viewport);
    for (const hud of [70, 120]) {
      await page.evaluate((hud) => window.__genesis.game.setHudLook(1000, hud), hud);
      await focusMid(0.9);
      for (const speed of [1, 10]) {
        await page.evaluate((v) => window.__genesis.game.setSpeed(v), speed);
        await wait(page, 1200);
        const o = await marks();
        await page.evaluate(() => window.__genesis.game.setSpeed(0));
        const roles = roleSet(o);
        const bad = geomOk(o);
        const want = ['land', 'air', 'scout', ...(fx.sub ? ['sub'] : []), ...(fx.worker !== null ? ['worker'] : [])];
        const drawn = want.filter((r) => roles[r]);
        check(
          `close-05 (${vp.name}, HUD ${hud}%, ${speed}x): discs for ${want.join('/')} — ${drawn.length} drawn, ${o.stats.symbolsHidden ?? 0} hidden for room; land group ×${roles.land ?? 0}; every disc on its unit's outward ray, outside the surface, off the HUD, no overlap`,
          bad.length === 0 && drawn.length + (o.stats.symbolsHidden ?? 0) >= want.length && drawn.length >= want.length - 1 && (roles.land ?? 3) >= 3,
          JSON.stringify({ roles, hidden: o.stats.symbolsHidden, bad: bad.slice(0, 4), fx }),
        );
      }
    }
  }
  await page.evaluate(() => window.__genesis.game.setHudLook(1000, 100));
  await page.setViewportSize({ width: 863, height: 360 });
  await focusMid(0.6);
  await page.screenshot({ path: `${SHOTS}05-symbols-far-863x360.png` });
  await focusMid(1.3);
  await page.screenshot({ path: `${SHOTS}05-symbols-mid-863x360.png` });
  // Where the group stands on the disc of the planet depends on the world: turn the view so that it is on the free
  // left side (not beside the bars or under the details pane), as the player's two-finger turn would.
  await page.evaluate((id) => {
    const G = window.__genesis;
    G.game.unlock();
    const h = G.homeScreen();
    const p = G.unitScreen(id);
    G.game.camera.rot += Math.PI - Math.atan2(p.y - h.y, p.x - h.x);
  }, fx.land[0]);
  await wait(page, 250);
  // ---- tap: the land disc selects its representative, a second tap the next real id; the same unit details open.
  let o = await marks();
  const landM = o.marks.find((m) => m.role === 'land');
  if (landM) {
    await page.touchscreen.tap(landM.x, landM.y);
    await wait(page, 250);
    const s1 = await page.evaluate(() => ({ sel: window.__genesis.game.selectedUnit, det: document.getElementById('details')?.innerText.slice(0, 80) ?? '' }));
    // The unit details cover that side on a phone: the player closes them, then taps the disc again
    // (past the double-tap window, so it is a tap of its own); the selection stays meanwhile.
    if (await page.locator('#details:not(.hidden) .close').count()) await page.locator('#details:not(.hidden) .close').first().tap();
    await wait(page, 500);
    const o2 = await marks();
    const l2 = o2.marks.find((m) => m.role === 'land') ?? { x: -99, y: -99, selected: false };
    await page.touchscreen.tap(l2.x, l2.y);
    await wait(page, 250);
    const s2 = await page.evaluate(() => ({ sel: window.__genesis.game.selectedUnit, det: document.getElementById('details')?.innerText.slice(0, 80) ?? '' }));
    check(
      `close-05: tap on the land disc (×${landM.count}) selects its representative #${landM.ids[0]} and opens its details; a second tap selects the next real member`,
      s1.sel === landM.ids[0] && s1.det.includes(`${landM.ids[0]}`) && s2.sel === landM.ids[1] && s2.det.includes(`${landM.ids[1]}`) && l2.selected,
      JSON.stringify({ ids: landM.ids, s1, s2, l2: { x: l2.x, y: l2.y, sel: l2.selected }, rects: o2.rects.length }),
    );
    if (await page.locator('#details:not(.hidden) .close').count()) await page.locator('#details:not(.hidden) .close').first().tap();
    await page.evaluate(() => {
      const g = window.__genesis.game;
      g.selectedUnit = null;
      g.selection = null;
      g.closeDetails();
    });
    await wait(page, 300);
  } else check('close-05: a land disc is drawn for the tap test', false, JSON.stringify(roleSet(o)));
  // ---- targeting priority: while aiming, a tap on a disc targets the tile under that unit (no selection change).
  o = await marks();
  // The air vehicle flies over land the land vehicle can reach (a sub's sea tile would be refused by the check).
  const tgtM = o.marks.find((m) => m.role === 'air');
  if (tgtM) {
    const sel0 = await page.evaluate((id) => {
      const g = window.__genesis.game;
      g.startTargeting([id], 'move');
      return g.selectedUnit;
    }, fx.land[1]);
    await wait(page, 150);
    // The targeting bar changes the available space. Tap the same vehicle's disc in the new frame.
    const aim = await page.evaluate(({ x, y, id }) => {
      const g = window.__genesis.game;
      function hit(x, y) {
        const el = document.elementFromPoint(x, y);
        return { x, y, element: el?.id || el?.className || el?.nodeName, onMap: el?.id === 'view', pick: g.pickAt({ x, y }) };
      }
      const current = g.symbolMarks.find(m => m.role === 'air' && m.ids.includes(id));
      return { before: hit(x, y), current: current ? hit(current.x, current.y) : null };
    }, { x: tgtM.x, y: tgtM.y, id: tgtM.ids[0] });
    if (aim.current?.onMap) await page.touchscreen.tap(aim.current.x, aim.current.y);
    await wait(page, 200);
    const t = await page.evaluate(
      ({ mover, target }) => {
        const g = window.__genesis.game;
        g.session.tick();
        const u = g.state.units.find((x) => x.id === mover);
        const v = g.state.units.find((x) => x.id === target);
        const n = g.state.bodies.find((b) => b.id === u.bodyId).sectors.length;
        return { targeting: g.targeting, sel: g.selectedUnit, task: u.vehicle.task, tgt: u.targetAngle === null ? null : Math.floor(u.targetAngle * n), targetSector: Math.floor(v.angle * n) };
      },
      { mover: fx.land[1], target: tgtM.ids[0] },
    );
    check(
      `close-05: while targeting, a tap on the ${tgtM.role} disc targets the tile under that unit (order issued, selection unchanged)`,
      aim.current?.onMap && t.targeting === null && t.sel === sel0 && (t.task.kind === 'move' ? t.task.sector === t.targetSector : t.tgt === t.targetSector),
      JSON.stringify({ t, sel0, aim }),
    );
    await page.evaluate((id) => window.__genesis.game.submit({ issuer: window.__genesis.game.player, cmd: { type: 'vehicle', op: 'order', unitIds: [id], task: 'stop' } }), fx.land[1]);
  } else check('close-05: an air disc is drawn for the targeting test', false, JSON.stringify(roleSet(o)));
  // ---- pan and view rotation: discs follow the planet (paused).
  // Clear the optional banner so this checks rotation in an unobstructed arc.
  const firstDismiss = page.locator('[data-role="first-dismiss"]');
  if (await firstDismiss.isVisible()) {
    await firstDismiss.tap();
    await wait(page, 250);
  }
  await page.evaluate(() => {
    const g = window.__genesis.game;
    g.setSpeed(0);
    g.selectedUnit = null;
    g.selection = null;
  });
  await wait(page, 200);
  const p0 = await marks();
  await page.evaluate(() => {
    const g = window.__genesis.game;
    g.unlock();
    g.camera.pan(-30, 12);
  });
  await wait(page, 200);
  const p1 = await marks();
  await page.evaluate(() => (window.__genesis.game.camera.rot += 0.5));
  await wait(page, 200);
  const p2 = await marks();
  const same = (a, b) => a.marks.find((m) => m.role === 'land' && b.marks.some((q) => q.role === 'land'));
  const l0 = same(p0, p1);
  const l1 = p1.marks.find((m) => m.role === 'land');
  const l2 = p2.marks.find((m) => m.role === 'land');
  const dAng = l0 && l2 ? Math.atan2(l2.y - p2.h.y, l2.x - p2.h.x) - Math.atan2(l1.y - p1.h.y, l1.x - p1.h.x) : NaN;
  check(
    'close-05: panning moves the discs with the planet; turning the view turns them about the planet centre (no snapping)',
    !!l0 && !!l1 && Math.abs(l1.x - l0.x - (p1.h.x - p0.h.x)) <= 2 && Math.abs(l1.y - l0.y - (p1.h.y - p0.h.y)) <= 2 && Math.cos(dAng - 0.5) > 0.995 && geomOk(p2).length === 0,
    JSON.stringify({ l0, l1, l2, h: [p0.h, p1.h, p2.h], dAng }),
  );
  // ---- near zoom: the real vehicle models replace the land/air/sub discs.
  // The surface focus the player gets from a tile/unit ("Odaklan"): the vehicles' sector fills the view.
  await page.evaluate((id) => {
    const g = window.__genesis.game;
    const u = g.state.units.find((x) => x.id === id);
    const n = g.state.bodies.find((b) => b.id === u.bodyId).sectors.length;
    g.focusSurface(u.bodyId, Math.floor(u.angle * n));
  }, born.id);
  await wait(page, 800);
  const near = await marks();
  check(
    'close-05: near zoom draws the real vehicle models (no vehicle discs)',
    near.h.r >= 360 && !near.marks.some((m) => m.role === 'land' || m.role === 'air' || m.role === 'sub') && (near.stats.vehicleModels ?? 0) > 0,
    JSON.stringify({ r: near.h.r, roles: roleSet(near), models: near.stats.vehicleModels }),
  );
  await page.screenshot({ path: `${SHOTS}05-symbols-near-863x360.png` });
  await page.evaluate(() => window.__genesis.game.lockOn(window.__genesis.game.state.homeBodyId));
  // ---- "Simgeler" off/on: persistent view setting; off draws the plain markers.
  await focusMid(0.9);
  await page.locator('[data-role="symbols"]').tap();
  await wait(page, 300);
  const off = await marks();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis.view') ?? '{}').symbols);
  await page.screenshot({ path: `${SHOTS}05-symbols-off-863x360.png` });
  await page.locator('[data-role="symbols"]').tap();
  await wait(page, 300);
  const on = await marks();
  check('close-05: "Simgeler" off removes the discs (plain markers), the choice is saved with the view settings; on brings them back', off.marks.length === 0 && saved === false && on.marks.length > 0, JSON.stringify({ off: off.marks.length, saved, on: on.marks.length }));
  check('close-05: no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// F6.3-CLOSE-06: UI save in the middle of a vehicle move, a build order, a scout-team training and a vehicle
// production order, then UI load; paused time does not tick. Stated setup: the vehicle world above (research,
// workshop, stock) plus a move order / build order / team training / one more Üret through the same commands
// the HUD sends.
export async function runClose06(browser, baseUrl, check) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const born = await vehicleWorld(page, baseUrl, 'c4c');
  if (!born) {
    check('close-06: the produced vehicle exists (setup)', false, 'no vehicle');
    await ctx.close();
    return;
  }
  const setup = await page.evaluate((id) => {
    const g = window.__genesis.game;
    const s = g.session;
    const st = s.state.states.find((x) => x.id === g.player);
    const col = st.life.colonies[0];
    const b = s.state.bodies.find((x) => x.id === col.bodyId);
    const n = b.sectors.length;
    const u = s.state.units.find((x) => x.id === id);
    const here = Math.floor(u.angle * n) % n;
    const own = b.sectors.filter((x) => x.owner === st.id && x.elevationM >= b.seaLevelM).sort((p, q) => q.population - p.population);
    const r = [];
    // A direct move beyond the tank's round trip: the vehicle stops with the reason (it used to alternate
    // move/refuel at the dock every hour without a word). Then the nearest sector it can reach.
    s.submit({ issuer: st.id, cmd: { type: 'vehicle', op: 'order', unitIds: [id], task: 'move', sector: (here + 6) % n } });
    for (let k = 0; k < 130; k++) s.tick();
    const far = { task: u.vehicle.task.kind, status: u.status, warn: u.vehicle.warn ?? null };
    const drive = () => {
      const at = Math.floor(u.angle * n) % n;
      for (const d of [3, -3, 2, -2, 1, -1]) {
        const sector = (at + d + n) % n;
        if (!s.submit({ issuer: st.id, cmd: { type: 'vehicle', op: 'order', unitIds: [id], task: 'move', sector } }).ok) continue;
        for (let k = 0; k < 61 && u.status !== 'moving'; k++) s.tick();
        if (u.status === 'moving') return sector;
      }
      return null;
    };
    const near = drive();
    r.push(near !== null);
    // KOMPLEKS-1: the first tiles are full from the start; take a tile with a free macro slot next to a store.
    const depots = b.sectors.filter((x) => x.owner === st.id && x.buildings.storage).map((x) => x.index);
    const reach = (i) => Math.min(...depots.map((d) => Math.min(Math.abs(d - i), n - Math.abs(d - i))));
    const free = own.filter((x) => (x.macro ?? []).reduce((a, c) => a + Math.max(1, c.width), 0) < 3).sort((p, q) => reach(p.index) - reach(q.index))[0];
    r.push(s.submit({ issuer: st.id, cmd: { type: 'build', bodyId: b.id, sector: free.index, building: 'housing' } }).ok);
    // LOJİSTİK-1: the bricks have to be brought first; the vehicle has long arrived by then and sets out once more.
    for (let k = 0; k < 60 * 72 && !(u.status !== 'moving' && col.orders.some((o) => o.done > 0)); k++) s.tick();
    r.push(s.submit({ issuer: st.id, cmd: { type: 'scoutTeam', op: 'train', bodyId: b.id, sector: own[0].index } }).ok);
    drive();
    return { ok: r, status: u.status, warn: u.vehicle.warn ?? null, why: u.vehicle.why ?? null, task: u.vehicle.task, here, n, far, near, orders: col.orders.length, training: (col.training ?? []).length };
  }, born.id);
  check(
    'close-06: a direct move beyond the range stops at the dock with the reason (no hourly move/refuel ping-pong); a reachable move departs',
    setup.far.task === 'idle' && /menzil/.test(setup.far.warn ?? '') && setup.near !== null,
    JSON.stringify(setup),
  );
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  const snap = () =>
    page.evaluate((id) => {
      const s = window.__genesis.game.session.state;
      const st = s.states.find((x) => x.id === window.__genesis.game.player);
      const col = st.life.colonies[0];
      const u = s.units.find((x) => x.id === id);
      const b = s.bodies.find((x) => x.id === col.bodyId);
      // Key order is not state (the save writes canonical JSON): compare sorted keys.
      const canon = (o) => (o && typeof o === 'object' ? JSON.stringify(Object.fromEntries(Object.entries(o).sort(([p], [q]) => (p < q ? -1 : 1)))) : JSON.stringify(o ?? null));
      return {
        tick: s.tick,
        v: u ? { task: u.vehicle.task.kind, status: u.status, angle: u.angle, target: u.targetAngle, km: u.vehicle.km, fuel: u.vehicle.fuel } : null,
        orders: col.orders.map((o) => `${o.id}:${o.kind}:${o.building}:${o.done}`),
        training: (col.training ?? []).map((t) => `${t.id}:${t.people}:${t.done}`),
        vorders: (col.vehicleOrders ?? []).map((o) => `${o.id}:${o.done}`),
        stock: canon(col.stock),
        loose: JSON.stringify(col.stores.map((s) => [s.id, canon(s.stock), canon(s.loose)])),
        art: b.sectors.flatMap((x) => (x.macro ?? []).map((q) => `${q.id}:${q.slot}:${q.width}:${q.seed}:${canon(q.art)}:${q.modules.length}`)).sort().join('|'),
        units: s.units.length,
      };
    }, born.id);
  const t0 = await snap();
  await wait(page, 1500);
  const t1 = await snap();
  check('close-06: paused (speed 0) game does not tick in 1.5 s of real time', t1.tick === t0.tick, JSON.stringify({ t0: t0.tick, t1: t1.tick }));
  await menuItem(page, 'Kaydet');
  const saved = await snap();
  await page.evaluate(() => {
    const s = window.__genesis.game.session;
    for (let k = 0; k < 360; k++) s.tick();
  });
  await menuItem(page, 'Yükle');
  await wait(page, 300);
  const loaded = await snap();
  await wait(page, 1500);
  const loadedLater = await snap();
  const same = ['tick', 'orders', 'training', 'vorders', 'stock', 'loose', 'art', 'units', 'v'].every((k) => JSON.stringify(loaded[k]) === JSON.stringify(saved[k]));
  const active = saved.v?.status === 'moving' && saved.orders.length > 0 && saved.training.length > 0;
  check(
    'close-06: UI save mid-task (vehicle moving, build order in progress, team in training) → UI load restores tick, vehicle phase/position/km/fuel, orders, training, stock, loose fuel and site art exactly (no grant, no duplicate, no re-rolled art)',
    active && same,
    JSON.stringify({ active, diff: ['tick', 'orders', 'training', 'vorders', 'stock', 'loose', 'art', 'units', 'v'].filter((k) => JSON.stringify(loaded[k]) !== JSON.stringify(saved[k])).map((k) => [k, saved[k], loaded[k]]) }).slice(0, 1500),
  );
  check('close-06: after the load the game stays paused (no tick in 1.5 s)', loadedLater.tick === loaded.tick, JSON.stringify({ a: loaded.tick, b: loadedLater.tick }));
  const after = await page.evaluate((id) => {
    const s = window.__genesis.game.session;
    for (let k = 0; k < 120; k++) s.tick();
    const st = s.state.states.find((x) => x.id === window.__genesis.game.player);
    const col = st.life.colonies[0];
    const u = s.state.units.find((x) => x.id === id);
    return { km: u.vehicle.km, status: u.status, done: col.orders.reduce((n, o) => n + o.done, 0), training: (col.training ?? []).reduce((n, t) => n + t.done, 0) };
  }, born.id);
  const doneBefore = saved.orders.reduce((n, o) => n + Number(o.split(':')[3]), 0);
  check('close-06: the loaded game continues: vehicle km grows and the build order progresses', after.km > saved.v.km && after.done !== doneBefore, JSON.stringify({ after, km0: saved.v.km, doneBefore }));
  check('close-06: no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
