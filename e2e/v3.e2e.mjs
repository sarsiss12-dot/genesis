// ARAÇ-TASARIM-3 e2e by touch (real touch events through CDP; DPR 2, Chromium emulation of an Android landscape phone: a real
// device is NOT run). Editor: a tap right after a flick, cancelled and crowded gestures, figures over a small stage.
import { mkdir } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/ARAC-TASARIM-3/', import.meta.url).pathname;
const M = '#module-panel';
const D = '#design-editor';
const wait = (page, ms = 150) => page.waitForTimeout(ms);
const PHONE = { deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const run = (page, js, a) => page.evaluate(([js, a]) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const ui = g.hudUi.vehicleUi; const ed = g.hudUi.designer; return new Function('g', 'st', 'col', 'ui', 'ed', 'a', `return ${js}`)(g, st, st.life.colonies[0], ui, ed, a); }, [js, a]);

const JOBS = [
  ['editor-640', { ...PHONE, viewport: { width: 640, height: 360 } }, (p, x, b, c) => editor(p, x, b, c, '640x360')],
  ['fly-mech-863', { ...PHONE, viewport: { width: 863, height: 360 } }, (p, x, b, c) => fly(p, x, b, c, { n: 'mek-863x360', seed: 't1-a-b' })],
  ['fly-bio-640', { ...PHONE, viewport: { width: 640, height: 360 } }, (p, x, b, c) => fly(p, x, b, c, { n: 'biyo-640x360', seed: 't1-a-b', bio: true })],
  ['herd-640', { ...PHONE, viewport: { width: 640, height: 360 } }, (p, x, b, c) => herd(p, b, c, '640x360')],
  ['herd-863', { ...PHONE, viewport: { width: 863, height: 360 } }, (p, x, b, c) => herd(p, b, c, '863x360')],
  ['editor-863', { ...PHONE, viewport: { width: 863, height: 360 } }, (p, x, b, c) => editor(p, x, b, c, '863x360')],
];
export async function runV3(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const [id, opts, go] of JOBS.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await go(page, ctx, baseUrl, check);
    } catch (e) {
      check(`v3 (${id}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/v3-${id}-stopped.png` });
    }
    check(`v3 (${id}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}

async function editor(page, ctx, baseUrl, check, n) {
  const cdp = await ctx.newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });
  const mid = (sel) => page.locator(`${D} ${sel}`).evaluate((b) => { b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const pieces = () => run(page, 'JSON.stringify(ui.pieces)');
  const poke = async (p) => { await send('touchStart', [p]); await send('touchEnd', []); };
  const go = async (a, b, steps = 5) => { await send('touchStart', [a]); for (let k = 1; k <= steps; k++) await send('touchMove', [{ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps }]); };
  await start(page, baseUrl, { seed: 't1-a-b' });
  await page.locator('[data-module="vehicles"]').tap();
  await wait(page);
  await page.locator(`${M} [data-role="vp-advanced"]`).tap();
  await page.waitForSelector(D);
  await page.locator(`${D} [data-role="dz-tab-deco"]`).tap();
  await wait(page, 200);
  // A flick out of the list, five times over; the very next tap must count each time.
  const heard = [];
  for (let k = 0; k < 5; k++) {
    const src = await mid('[data-part="d_fin"]');
    await go(src, await run(page, 'ed.pointAt(a[0], a[1])', [-60, 1000]));
    await send('touchEnd', []);
    await wait(page, 30);
    const made = await run(page, 'ui.pieces.length');
    await poke(await mid('[data-role="dz-undo"]'));
    await wait(page, 120);
    heard.push([made, await run(page, 'ui.pieces.length')].join('>'));
    if ((await run(page, 'ui.pieces.length')) > 0) { await wait(page, 1200); await page.locator(`${D} [data-role="dz-undo"]`).tap(); await wait(page, 100); }
  }
  check(`v3 (${n}): a tap right after a part is flicked out of the list is heard`, heard.every((x) => x === '1>0'), heard.join(' '));
  // The system takes the finger away: from the list and from the canvas.
  const none = await pieces();
  await go(await mid('[data-part="d_fin"]'), await run(page, 'ed.pointAt(a[0], a[1])', [-60, 1000]));
  await send('touchCancel', []);
  await wait(page);
  const c1 = [await pieces(), await run(page, 'ed.sheet.pieces.length')];
  const place = await run(page, 'JSON.stringify(ui.place)');
  const tank = await run(page, 'ed.locate("tank")');
  await go(tank, { x: tank.x + 50, y: tank.y - 20 });
  await send('touchCancel', []);
  await wait(page);
  check(`v3 (${n}): a gesture the system cancels changes nothing, from the list and on the vehicle`, c1[0] === none && c1[1] === 0 && (await run(page, 'JSON.stringify(ui.place)')) === place && (await run(page, 'ed.fingers.size')) === 0, JSON.stringify(c1));
  // The app goes to the back with a finger down: the next finger starts afresh.
  await go(tank, { x: tank.x + 50, y: tank.y - 20 });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const left = await run(page, '({ f: ed.fingers.size, d: ed.drag, p: JSON.stringify(ui.place) })');
  await send('touchEnd', []);
  check(`v3 (${n}): leaving the app in the middle of a drag puts the part back`, left.f === 0 && left.d === null && left.p === place && (await run(page, 'JSON.stringify(ui.place)')) === place, JSON.stringify(left));
  // Three fingers, one of them lifted: the view does not jump.
  const cv = await page.locator(`${D} canvas`).boundingBox();
  const at = (x, y, id) => ({ x: cv.x + cv.width * x, y: cv.y + cv.height * y, id });
  await send('touchStart', [at(0.3, 0.5, 0)]);
  await send('touchStart', [at(0.3, 0.5, 0), at(0.6, 0.5, 1)]);
  await send('touchStart', [at(0.3, 0.5, 0), at(0.6, 0.5, 1), at(0.7, 0.8, 2)]);
  await send('touchMove', [at(0.25, 0.5, 0), at(0.65, 0.5, 1), at(0.7, 0.8, 2)]);
  const z0 = await run(page, 'ed.zoom');
  await send('touchEnd', [at(0.65, 0.5, 1), at(0.7, 0.8, 2)]);
  await send('touchMove', [at(0.651, 0.5, 1), at(0.7, 0.8, 2)]);
  const z1 = await run(page, 'ed.zoom');
  await send('touchEnd', []);
  await wait(page);
  const s0 = await pieces();
  check(`v3 (${n}): a third finger and a lifted one do not throw the view`, z0 > 1.1 && Math.abs(z1 / z0 - 1) < 0.1 && s0 === none, `${z0} ${z1}`);
  await page.locator(`${D} [data-role="dz-fit"]`).tap();
  // The figures lie over the stage: the vehicle keeps its size and stays in sight.
  const look = {};
  for (const hud of [70, 100, 120]) {
    await page.evaluate((z) => window.__genesis.game.setHudLook(1000, z), hud);
    await wait(page, 200);
    const box = () => page.evaluate((D) => {
      const ed = window.__genesis.game.hudUi.designer;
      const [a, z] = [ed.pointAt(-500, 0), ed.pointAt(500, 900)];
      const info = document.querySelector(`${D} .dz-info`).getBoundingClientRect();
      const cv = document.querySelector(`${D} canvas`).getBoundingClientRect();
      const small = [...document.querySelectorAll(`${D} button`)].map((b) => b.getBoundingClientRect()).filter((r) => r.width && (r.width < 28 || r.height < 26)).length;
      return { w: Math.round(z.x - a.x), left: Math.round(a.x - cv.left), hidden: info.width ? Math.max(0, Math.round(z.x - info.left)) : 0, small };
    }, D);
    if (await page.locator(`${D} .dz-info`).isVisible()) await page.locator(`${D} [data-role="dz-stats"]`).tap();
    await wait(page);
    const shut = await box();
    await page.locator(`${D} [data-role="dz-stats"]`).tap();
    await wait(page);
    const open = await box();
    await page.screenshot({ path: `${SHOTS}a1-editor-figures-hud${hud}-${n}.png` });
    look[hud] = { shut, open };
    await page.locator(`${D} [data-role="dz-stats"]`).tap();
  }
  check(`v3 (${n}): the figures over a small stage do not shrink the vehicle; most of it stays in sight`, Object.values(look).every(({ shut, open }) => open.w === shut.w && open.left >= 0 && open.hidden < open.w * 0.4 && !open.small), JSON.stringify(look));
}

/**
 * B: an aircraft from the drawing board to its landing. Given (stated): the research, a plant with a generator and a depot,
 * stock. The air of the home is changed for a look at the verdict and put back before anything is built.
 */
async function fly(page, ctx, baseUrl, check, c) {
  const n = c.n;
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${n}.png` });
  const text = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join(' | '), sel);
  await start(page, baseUrl, c);
  await page.evaluate(() => {
    const g = window.__genesis.game;
    const st = g.state.states.find((s) => s.id === g.player);
    const col = st.life.colonies[0];
    const b = g.state.bodies.find((x) => x.id === col.bodyId);
    st.research.done = [...new Set([...st.research.done, 'C_VEHICLES', 'C_FLIGHT', 'C_OPTICS', 'A_BIOMASS', 'A_HUSBANDRY', 'B_GEOLOGY', 'B_ALLOYS', 'B_REFINING', 'B_MATERIALS', 'B_STORAGE', 'B_GEOTHERMAL', 'B_PROPELLANT'])].sort();
    const own = b.sectors.filter((x) => x.owner === g.player && x.elevationM >= b.seaLevelM).sort((x, y) => y.population - x.population)[0];
    for (const t of [st.vehicles.style === 'mechanical' ? 'workshop' : 'biolab', 'storage', 'geothermal']) own.buildings[t] = (own.buildings[t] ?? 0) + 1;
    window.__genesis.setStock({ steel: 400, components: 300, wire: 200, silicate: 400, carbon: 400, biomass: 300, highAlloy: 60, fuel: 200 });
  });
  await hours(page, 2);
  await page.locator('[data-module="vehicles"]').tap();
  await page.locator(`${M} [data-role="vp-class"]`).selectOption('air');
  await wait(page);
  const fit = async () => ({ ok: await page.locator(`${M} [data-role="vp-fit"]`).getAttribute('data-ok'), t: await text(`${M} [data-role="vp-fit"]`) });
  const air = (js) => page.evaluate((js) => { const g = window.__genesis.game; const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId); window.__was ??= { p: b.climate.pressureMbar, a: b.atmosphereKm }; new Function('b', 'was', js)(b, window.__was); g.hudUi.renderModule(); }, js);
  const seen = {};
  seen.home = await fit();
  await page.locator(`${M} [data-role="vp-fit"]`).scrollIntoViewIfNeeded();
  await shot('b1-design-home');
  const tpls = await page.evaluate((M) => [...document.querySelectorAll(`${M} [data-tpl]`)].map((b) => [b.dataset.tpl, b.textContent]), M);
  check(`v3 (${n}): the air class offers more than one way to fly, each with its figure on this world`, ['std', 'rotor', 'wide'].every((k) => tpls.some(([t]) => t === k)) && tpls.every(([, t]) => /%\d+/.test(t)), JSON.stringify(tpls));
  await air('b.climate.pressureMbar = 100');
  seen.thin = await fit();
  await page.locator(`${M} [data-role="vp-fit"]`).scrollIntoViewIfNeeded();
  await shot('b2-design-thin-air');
  await air('b.climate.pressureMbar = 0; b.atmosphereKm = 0');
  seen.none = await fit();
  await page.locator(`${M} [data-role="vp-fit"]`).scrollIntoViewIfNeeded();
  await shot('b3-design-vacuum');
  await air('b.climate.pressureMbar = 5000; b.atmosphereKm = was.a');
  seen.thick = await fit();
  await air('b.climate.pressureMbar = was.p');
  check(`v3 (${n}): the same parts fly at home and in thick air, not in a vacuum; the reason and the air are on the screen`, seen.home.ok === 'true' && seen.thick.ok === 'true' && seen.none.ok === 'false' && /vakum|çok ince/.test(seen.none.t) && /kg\/m³/.test(seen.thin.t), JSON.stringify(seen));
  // Another drive in the full editor, with its own word on the flight.
  await page.locator(`${M} [data-tpl="rotor"]`).tap();
  await wait(page);
  await page.locator(`${M} [data-role="vp-advanced"]`).tap();
  await page.waitForSelector(D);
  if (!(await page.locator(`${D} .dz-info`).isVisible())) await page.locator(`${D} [data-role="dz-stats"]`).tap();
  await wait(page, 300);
  const dz = await page.locator(`${D} [data-role="dz-flight"]`).evaluate((e) => [e.dataset.ok, e.textContent]);
  await shot('b4-editor-rotor');
  check(`v3 (${n}): the full editor says it too`, dz[0] === 'true' && /m\/s²/.test(dz[1]), JSON.stringify(dz));
  await run(page, 'ed.close()');
  await wait(page);
  // Two designs, built from the stock by their orders.
  const make = async (role, name) => {
    await page.locator(`${M} [data-role="vp-role"]`).selectOption(role);
    await page.locator(`${M} [data-role="vp-template"]`).tap();
    await page.locator(`${M} [data-role="vp-name"]`).fill(name);
    await page.locator(`${M} [data-role="vp-name"]`).press('Enter');
    await wait(page);
    const id = await run(page, 'st.vehicles.nextId');
    await page.locator(`${M} [data-role="vp-save"]`).tap();
    await hours(page, 1);
    return id;
  };
  const a = await make('scout', 'Rüzgâr');
  const t = await make('transport', 'Kervan');
  const why = await page.evaluate(([a, t]) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); for (const bp of [a, t]) g.submit({ issuer: g.player, cmd: { type: 'final', op: 'add', bodyId: st.life.colonies[0].bodyId, bp, count: 1, prio: 1 } }); return st.vehicles.blueprints.map((b) => [b.id, b.name, b.cls]); }, [a, t]);
  const h = await hours(page, 24 * 20, 'g.state.units.filter((u) => u.kind === "vehicle" && u.owner === g.player).length >= 2');
  await hours(page, 12);
  const made = await run(page, 'g.state.units.filter((u) => u.kind === "vehicle" && u.owner === g.player).map((u) => [u.id, u.vehicle.bp, u.layer, u.altitudeKm, u.vehicle.fuel])');
  check(`v3 (${n}): two orders become two aircraft; they stand on the ground with a full tank and no stock below zero`, made.length === 2 && made.every((x) => x[2] === 'surface' && x[3] === 0 && x[4] > 0) && (await run(page, 'Object.values(col.stock).every((v) => v >= 0)')), JSON.stringify({ why, h, made }));
  const ids = { a: made.find((x) => x[1] === a)?.[0], t: made.find((x) => x[1] === t)?.[0] };
  // --- one flight, by a tap on the map's own order (the target is picked by its number, the order is the player's)
  /** The camera on the vehicle, close: the panels away, the planet as wide as asked for. */
  const eye = async (id, px) => {
    for (let k = 0; k < 2; k++) {
      await page.evaluate(([id, px]) => {
        const g = window.__genesis.game;
        g.hudUi.openModule(null);
        g.selection = null;
        g.followId = null;
        const u = g.state.units.find((x) => x.id === id);
        let h = window.__genesis.homeScreen();
        g.camera.rot = -Math.PI / 2 - (u.angle + g.renderRotation(u.bodyId)) * Math.PI * 2;
        g.camera.zoom *= px / h.r;
        h = window.__genesis.homeScreen();
        const a = (u.angle + g.renderRotation(u.bodyId) + (g.camera.rot ?? 0) / (Math.PI * 2)) * Math.PI * 2;
        g.camera.pan(innerWidth * 0.5 - h.x - Math.cos(a) * h.r * 1.02, innerHeight * 0.68 - h.y - Math.sin(a) * h.r * 1.03);
      }, [id, px]);
      await wait(page, 120);
    }
  };
  const step = (k) => page.evaluate((k) => { const g = window.__genesis.game; for (let i = 0; i < k; i++) g.session.tick(); }, k);
  const unit = (id) => run(page, '(({ layer, altitudeKm, status, angle, stallReason, vehicle }) => ({ layer, altitudeKm, status, angle, stallReason, fuel: vehicle.fuel, task: vehicle.task.kind, warn: vehicle.warn, cargo: vehicle.cargo }))(g.state.units.find((u) => u.id === a))', id);
  const goal = await page.evaluate((id) => {
    const g = window.__genesis.game;
    const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
    const N = b.sectors.length;
    const u = g.state.units.find((x) => x.id === id);
    const at = Math.floor(u.angle * N);
    for (const d of [2, -2, 3, -3, 1, -1]) {
      const i = (at + d + N) % N;
      if (b.sectors[i].elevationM < b.seaLevelM) continue;
      g.submit({ issuer: g.player, cmd: { type: 'vehicle', op: 'order', unitIds: [id], task: 'move', sector: i } });
      for (let q = 0; q < 180; q++) {
        g.session.tick();
        if (g.state.units.find((x) => x.id === id).layer === 'atmosphere') return i;
      }
    }
    return null;
  }, ids.a);
  await eye(ids.a, 5200);
  const log = [];
  const shots = {};
  for (let k = 0; k < 900; k++) {
    if (k) await step(shots.up ? 2 : 1);
    const u = await unit(ids.a);
    const level = log.length > 4 && log.at(-1)[1] === u.altitudeKm && u.altitudeKm > 0.5;
    log.push([u.layer, u.altitudeKm]);
    if (!shots.up && u.layer === 'atmosphere') { shots.up = u.altitudeKm; await eye(ids.a, 5200); await shot('b5-take-off'); }
    if (shots.up && !shots.mid && level) { shots.mid = u.altitudeKm; await eye(ids.a, 5200); await shot('b6-cruise'); }
    if (shots.mid && !shots.down && u.altitudeKm < 0.7 && u.layer === 'atmosphere') { shots.down = u.altitudeKm; await eye(ids.a, 5200); await shot('b7-landing'); }
    if (shots.up && u.layer === 'surface') break;
  }
  const end = await unit(ids.a);
  await eye(ids.a, 5200);
  await wait(page, 250);
  await shot('b8-landed');
  const peak = Math.max(...log.map((x) => x[1]));
  check(`v3 (${n}): it takes off, climbs, cruises and comes down on land at the place it was sent to`, goal !== null && peak >= 0.9 && end.layer === 'surface' && end.altitudeKm === 0 && !end.stallReason && Math.floor(end.angle * (await run(page, 'g.state.bodies.find((b) => b.id === col.bodyId).sectors.length'))) === goal, JSON.stringify({ goal, peak, shots, end }));
  // --- it stands out there without fuel; the carrier is sent from the fleet list
  await page.evaluate((id) => { const u = window.__genesis.game.state.units.find((x) => x.id === id); u.vehicle.fuel = 0; u.status = 'stalled'; u.stallReason = 'yakıt bitti'; }, ids.a);
  await run(page, '(g.hudUi.vehicleUi.tab = "fleet", g.hudUi.openModule("vehicles", true), 1)');
  await wait(page, 250);
  const btn = page.locator(`${M} [data-unit="${ids.a}"] [data-role="vp-supply"]`);
  await btn.scrollIntoViewIfNeeded();
  await shot('b9-supply-order');
  const word = await btn.evaluate((b) => [b.disabled, b.getAttribute('aria-label')]);
  const total = () => run(page, '(() => { const v = g.state.units.filter((u) => u.vehicle && u.owner === g.player); return { cargo: v.reduce((s, u) => s + (u.vehicle.cargo?.n ?? 0), 0) }; })()');
  await btn.tap();
  await step(2);
  const sent = await unit(ids.t);
  let loaded = 0;
  let fed = 0;
  for (let k = 0; k < 900 && !fed; k++) {
    await step(20);
    loaded = Math.max(loaded, (await total()).cargo);
    const u = await unit(ids.a);
    if (loaded && u.fuel > 0) fed = u.fuel;
  }
  await run(page, '(g.hudUi.renderModule(), 1)');
  await shot('b10-supply-done');
  check(`v3 (${n}): a tap sends the carrier; it loads real fuel, brings it and the stranded one flies again`, !word[0] && sent.task === 'supply' && loaded >= 500 && fed > 0, JSON.stringify({ word, sent: sent.task, loaded, fed, end: await unit(ids.t) }));
}

/**
 * C: many different vehicles on the map. Given (stated): 48 vehicles of 48 different looks put all round the world (what stands in one place is one mark on the map), some of them on their way, some at work, some
 * standing. Looked at from near, from the middle and from far, at the three sizes of the panels.
 */
async function herd(page, baseUrl, check, n) {
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${n}.png` });
  await start(page, baseUrl, { seed: 't1-a-b' });
  const at = await page.evaluate(() => {
    const g = window.__genesis.game;
    const s = g.state;
    const b = s.bodies.find((x) => x.id === s.homeBodyId);
    const N = b.sectors.length;
    const land = b.sectors.map((x, i) => (x.elevationM >= b.seaLevelM ? i : -1)).filter((i) => i >= 0);
    const home = b.sectors.findIndex((x) => x.owner === g.player && x.elevationM >= b.seaLevelM);
    // From the home outward, so that the picture of the home has them.
    const near = (i) => Math.min((i - home + N) % N, (home - i + N) % N);
    land.sort((p, q) => near(p) - near(q));
    const L = [
      ['land', 'mechanical', { hull: 'm_frame', drive: 'm_wheels', power: 'm_cells', tank: 'm_tank_s', sensor: 'm_camera' }],
      ['land', 'mechanical', { hull: 'm_frame', drive: 'm_tracks', power: 'm_engine', tank: 'm_cargo', sensor: 'm_sampler' }],
      ['land', 'biological', { hull: 'b_carapace', drive: 'b_legs', power: 'b_metabolic', tank: 'b_fat', sensor: 'b_probe' }],
      ['air', 'mechanical', { hull: 'm_airframe', drive: 'm_prop', power: 'm_cells', tank: 'm_tank_l', sensor: 'm_optic' }],
      ['air', 'mechanical', { hull: 'm_airframe', drive: 'm_rotor', power: 'm_cells', tank: 'm_tank_l', sensor: 'm_optic' }],
      ['air', 'biological', { hull: 'b_glider', drive: 'b_wings', power: 'b_metabolic', tank: 'b_fat', sensor: 'b_keen' }],
    ];
    const st = s.states.find((x) => x.id === g.player);
    const model = st.vehicles.blueprints[0]?.id ?? st.vehicles.nextId++;
    const speed = (60 * 40) / 60 / (2 * Math.PI * b.radiusKm);
    for (let k = 0; k < 48; k++) {
      const [cls, style, parts] = L[k % L.length];
      const air = cls === 'air';
      const j = Math.floor(k / 6) * 3 + (k % 3);
      const a = air ? (home + (j % 2 ? 1 : -1) * Math.ceil(j / 2) + N) % N : land[j % land.length];
      s.units.push({ id: s.nextId++, owner: g.player, kind: 'vehicle', bodyId: b.id, layer: air ? 'atmosphere' : 'surface', angle: (a + 0.2 + ((k * 7) % 48) / 80) / N, altitudeKm: air ? 2 : 0, speed, orbitPeriodS: 0, targetAngle: k % 3 === 0 ? (a + 0.95) / N : null, status: k % 3 === 0 ? 'moving' : 'idle', stallReason: null, explore: false, surveyEnd: k % 3 === 1 ? s.tick + 99999 : -1,
        vehicle: { bp: model, rev: 1, look: { cls, style, parts, seed: 77 + k, art: { style: ['shell', 'lattice', 'strata', 'fiber'][k % 4], base: ['carbon', 'silicon', 'boron', 'carbonSilicon'][k % 4], mark: (k * 7919 * 131) % 16777216 }, forms: k % 2 ? {} : { hull: 1 } }, fuel: 1000, power: 20, life: 0, condition: 1000, task: { kind: 'idle' }, km: 0 } });
    }
    return (home + 0.5) / N;
  });
  /** Looks at the ground at an angle of the home world, `px` wide; then lets frames go by and tells what was drawn of the vehicles. */
  const look = async (px, turn) => {
    for (let k = 0; k < 2; k++) {
      await page.evaluate(([at, px, turn]) => {
        const g = window.__genesis.game;
        g.hudUi.openModule(null);
        g.selection = null;
        g.followId = null;
        let h = window.__genesis.homeScreen();
        const where = at + turn + g.renderRotation(g.state.homeBodyId);
        g.camera.rot = -Math.PI / 2 - where * Math.PI * 2;
        g.camera.zoom *= px / h.r;
        h = window.__genesis.homeScreen();
        g.camera.pan(innerWidth * 0.5 - h.x, innerHeight * 0.66 - h.y + h.r * 1.01);
      }, [at, px, turn]);
      await wait(page, 150);
    }
    // Pictures come a few a frame: until none is new.
    for (let k = 0, was = -1; k < 40; k++) {
      const m = (await page.evaluate(() => window.__genesis.vehicleSprites())).made;
      if (m === was) break;
      was = m;
      await wait(page, 700);
    }
    const a = await page.evaluate(() => window.__genesis.vehicleSprites());
    await wait(page, 600);
    const z = await page.evaluate(() => ({ ...window.__genesis.vehicleSprites(), drawn: window.__genesis.game.lastRenderStats.vehicleModels }));
    return { drawn: z.drawn, used: z.used - a.used, direct: z.direct - a.direct, made: z.made - a.made, kept: z.kept };
  };
  const seen = {};
  for (const [k, px] of [['far', 500], ['mid', 1100], ['near', 2400]]) {
    seen[k] = await look(px, 0);
    await shot(`c1-herd-${k}`);
  }
  // The far side is empty: what stands there is sent home first.
  await page.evaluate((at) => { const s = window.__genesis.game.state; s.units = s.units.filter((u) => { const d = Math.abs(u.angle - at) % 1; return u.kind !== 'vehicle' || Math.min(d, 1 - d) < 0.3; }); }, at);
  seen.away = await look(2400, 0.5);
  check(`v3 (${n}): from far, from the middle and from near the vehicles come out of kept pictures`, seen.far.drawn > 20 && seen.mid.drawn > 8 && seen.near.drawn > 3 && ['far', 'mid', 'near'].every((k) => seen[k].used > 0 && seen[k].direct === 0), JSON.stringify(seen));
  check(`v3 (${n}): on the other side of the world no vehicle is drawn and none moves`, seen.away.drawn === 0 && seen.away.used === 0 && seen.away.made === 0 && seen.away.direct === 0, JSON.stringify(seen.away));
  const sizes = {};
  for (const hud of [70, 100, 120]) {
    await page.evaluate((z) => window.__genesis.game.setHudLook(1000, z), hud);
    sizes[hud] = await look(2400, 0);
    await shot(`c2-herd-hud${hud}`);
  }
  check(`v3 (${n}): the same with the panels at 70, 100 and 120 %`, Object.values(sizes).every((x) => x.drawn > 3 && x.used > 0 && x.direct === 0), JSON.stringify(sizes));
}
