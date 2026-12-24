// ARAÇ-TASARIM-2 e2e: the advanced design screen by touch (real touch events through CDP; DPR 2, Chromium emulation of an
// Android landscape phone, a real device is NOT run) and by mouse. From the simple screen into the editor, add, drag, turn,
// size, pair, pinch, take back, save, build, and back. Research, a plant and stock are given for the second half (stated below).
import { mkdir } from 'node:fs/promises';
import { hours, start } from './v1.e2e.mjs';

const SHOTS = new URL('../docs/screenshots/ARAC-TASARIM-2/', import.meta.url).pathname;
const M = '#module-panel';
const D = '#design-editor';
const wait = (page, ms = 150) => page.waitForTimeout(ms);
const CASES = [
  { id: 'land-640x360', viewport: { width: 640, height: 360 }, seed: 't1-a-b', tank: 'm_tank_s', deco: 'd_fin', other: 'm_camera', part: 'm_tracks' },
  { id: 'bio-863x360', viewport: { width: 863, height: 360 }, seed: 'k1-ui-b', bio: true, tank: 'b_fat', deco: 'd_plume', other: 'b_eyes', part: 'b_legs' },
  { id: 'subsea-640x360', viewport: { width: 640, height: 360 }, seed: 'k1-ui-b', sea: true, tank: 'm_tank_s', deco: 'd_fin', other: 'm_camera', part: 'm_screw' },
];

export async function runV2(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  const jobs = [...CASES.map((c) => [c.id, { viewport: c.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, (p, x) => touch(p, x, baseUrl, c, check)]), ['mouse-1280x720', { viewport: { width: 1280, height: 720 } }, (p) => mouse(p, baseUrl, check)]];
  for (const [id, opts, go] of jobs.filter((j) => j[0].includes(process.env.E2E_CASE ?? ''))) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
    try {
      await go(page, ctx);
    } catch (e) {
      check(`v2 (${id}): the run finishes`, false, String(e).slice(0, 500));
      await page.screenshot({ path: `${outDir}/v2-${id}-stopped.png` });
    }
    check(`v2 (${id}): no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
const run = (page, js, a) => page.evaluate(([js, a]) => { const g = window.__genesis.game; const st = g.state.states.find((s) => s.id === g.player); const ui = g.hudUi.vehicleUi; const ed = g.hudUi.designer; return new Function('g', 'st', 'col', 'ui', 'ed', 'a', `return ${js}`)(g, st, st.life.colonies[0], ui, ed, a); }, [js, a]);
const pieces = (page) => run(page, 'ui.pieces');
const tap = async (page, role) => { await page.locator(`${D} [data-role="${role}"]`).tap(); await wait(page, 80); };
/** Research, a plant, energy and stock: only so that a design can be built within the test. */
const give = (page, sea) =>
  page.evaluate((sea) => {
    const g = window.__genesis.game;
    const s = g.session.state;
    const st = s.states.find((x) => x.id === g.player);
    st.research.done = [...new Set([...st.research.done, 'C_VEHICLES', 'A_BIOMASS', 'A_HUSBANDRY', 'B_GEOLOGY', 'B_ALLOYS', 'B_REFINING', 'B_MATERIALS', 'B_STORAGE', 'B_GEOTHERMAL'])].sort();
    const col = st.life.colonies[0];
    const body = s.bodies.find((b) => b.id === col.bodyId);
    const own = body.sectors.filter((x) => x.owner === st.id && (sea ? x.elevationM < body.seaLevelM : x.elevationM >= body.seaLevelM));
    const at = own.find((x) => x.buildings.storage) ?? own[0];
    const fac = st.vehicles.style === 'mechanical' ? 'workshop' : 'biolab';
    at.buildings[fac] = (at.buildings[fac] ?? 0) + 1;
    at.buildings.geothermal = (at.buildings.geothermal ?? 0) + 4;
    window.__genesis.setStock({ steel: 400, components: 200, wire: 200, silicate: 400, carbon: 400, biomass: 300, alloy: 120, highAlloy: 120, composite: 120, ceramic: 120, semiconductor: 20, cell: 20 });
    g.session.tick();
    g.hudUi.renderVehiclePanel(true);
  }, !!sea);
/** The whole vehicle is on the canvas, nothing sticks out of the page, and what is tapped is large enough. */
const layout = (page) =>
  page.evaluate((D) => {
    const ed = window.__genesis.game.hudUi.designer;
    const cv = document.querySelector(`${D} canvas`).getBoundingClientRect();
    const sels = ['drive', 'power', 'tank', 'sensor', 'protect', ...window.__genesis.game.hudUi.vehicleUi.pieces.map((p) => p.n)];
    const boxes = sels.map((s) => ed.locate(s)).filter(Boolean);
    const cut = boxes.filter((b) => b.x - b.w / 2 < cv.left || b.x + b.w / 2 > cv.right || b.y - b.h / 2 < cv.top || b.y + b.h / 2 > cv.bottom).length;
    const [a, z] = [ed.pointAt(-500, 0), ed.pointAt(500, 900)];
    const btn = [...document.querySelectorAll(`${D} button`)].map((b) => b.getBoundingClientRect()).filter((r) => r.width);
    const top = [...document.querySelectorAll(`${D} .dz-top > *`)].map((b) => b.getBoundingClientRect());
    return { cut, whole: a.x > cv.left && z.x < cv.right && z.y > cv.top && a.y < cv.bottom, share: +((cv.width * cv.height) / (innerWidth * innerHeight)).toFixed(2), body: Math.round(z.x - a.x), small: btn.filter((r) => r.width < 28 || r.height < 26).length, out: top.filter((r) => r.right > innerWidth + 1).length, boxes: boxes.length };
  }, D);

async function touch(page, ctx, baseUrl, c, check) {
  const n = c.id;
  const shot = (k) => page.screenshot({ path: `${SHOTS}${k}-${n}.png` });
  const cdp = await ctx.newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id })) });
  /** One finger from a to b; `hold` takes the picture while it is down. */
  const drag = async (a, b, hold) => {
    await send('touchStart', [a]);
    for (let k = 1; k <= 8; k++) await send('touchMove', [{ x: a.x + ((b.x - a.x) * k) / 8, y: a.y + ((b.y - a.y) * k) / 8 }]);
    if (hold) await hold();
    await send('touchEnd', []);
    await wait(page, 100);
  };
  const at = (sel) => run(page, 'ed.locate(a)', sel);
  const point = (x, y) => run(page, 'ed.pointAt(a[0], a[1])', [x, y]);

  await start(page, baseUrl, c);
  await page.locator('[data-module="vehicles"]').tap();
  await wait(page);
  // --- natural start: the editor is an offer, and what cannot be built can be kept as a draft.
  const simple = await page.evaluate((M) => ({ advanced: !!document.querySelector(`${M} [data-role="vp-advanced"]`), tpls: document.querySelectorAll(`${M} [data-tpl]`).length, slots: document.querySelectorAll(`${M} [data-slot]`).length, editor: !!document.querySelector('#design-editor') }), M);
  await page.locator(`${M} [data-role="vp-preview"]`).evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
  await shot('01-simple');
  check(`v2 (${n}): the simple screen stays as it was and offers the editor`, simple.advanced && simple.tpls >= 3 && simple.slots >= 5 && !simple.editor, JSON.stringify(simple));
  await page.locator(`${M} [data-role="vp-advanced"]`).tap();
  await page.waitForSelector(D);
  await page.locator(`${D} [data-role="dz-name"]`).fill('Taslak deneme');
  await page.locator(`${D} [data-role="dz-name"]`).blur();
  await tap(page, 'dz-save');
  await hours(page, 1);
  const draft = await run(page, '({ n: st.vehicles.blueprints.length, name: st.vehicles.blueprints[0]?.name })');
  await page.locator(`${M} [data-vtab="production"]`).tap();
  await wait(page);
  const stop = await page.locator(`${M} [data-role="vp-produce-1"]`).first().evaluate((b) => [b.disabled, b.title]);
  check(`v2 (${n}): a design that cannot be built is kept as a draft and not produced, with the reason`, draft.n === 1 && draft.name === 'Taslak deneme' && stop[0] && stop[1].length > 8, JSON.stringify({ draft, stop }));

  // --- given: research, a plant, energy, stock.
  await give(page, c.sea);
  await page.locator(`${M} [data-vtab="design"]`).tap();
  await wait(page);
  if (c.sea) await page.locator(`${M} [data-role="vp-class"]`).selectOption('sub');
  await page.locator(`${M} [data-tpl="std"]`).tap();
  await wait(page);
  await page.locator(`${M} [data-role="vp-advanced"]`).tap();
  await page.waitForSelector(D);
  await wait(page, 250);
  const fit = {};
  for (const z of [70, 120, 100]) {
    await page.evaluate((z) => window.__genesis.game.setHudLook(1000, z), z);
    await wait(page, 200);
    fit[z] = await layout(page);
    await shot(`02-editor-hud${z}`);
  }
  check(`v2 (${n}): the whole vehicle is seen, large, at every HUD size; every button can be tapped`, Object.values(fit).every((f) => f.whole && !f.cut && !f.out && !f.small && f.share > 0.32 && f.body > 130), JSON.stringify(fit));

  // --- add a second tank, drag it, pair it, turn and size it.
  const before = await run(page, '({ parts: ui.parts, place: ui.place })');
  const bill = () => page.evaluate((D) => document.querySelector(`${D} [data-role="dz-figures"]`)?.textContent ?? '', D);
  await tap(page, 'dz-stats');
  const cost0 = await bill();
  await tap(page, 'dz-tab-tank');
  await tap(page, `dz-add-${c.tank}`);
  const one = await pieces(page);
  const cost1 = await bill();
  await shot('03-added');
  check(`v2 (${n}): "+" adds a second tank; it is paid for and carries`, one.length === 1 && one[0].part === c.tank && cost0 !== cost1 && cost0.includes('depo'), JSON.stringify({ one, cost0, cost1 }).slice(0, 700));
  await tap(page, 'dz-stats');
  const from = await at(one[0].n);
  const to = await point(180, c.sea ? -150 : c.bio ? 60 : -120);
  await drag(from, to, async () => shot('04-dragging'));
  const moved = await pieces(page);
  check(`v2 (${n}): a finger drags it under the body; it takes hold there and nothing else moves`, moved[0].on === 'belly' && Math.abs(moved[0].x - 180) < 60 && JSON.stringify(await run(page, '({ parts: ui.parts, place: ui.place })')) === JSON.stringify(before), JSON.stringify(moved));
  await tap(page, 'dz-sym');
  const pair = await pieces(page);
  const [cost2, count] = [await run(page, 'JSON.stringify(ui.pieces.map((p) => p.part))'), await page.locator(`${D} [data-role="dz-count"]`).textContent()];
  check(`v2 (${n}): symmetry makes the twin on the other side, and the pair is two parts`, pair.length === 2 && pair[0].sym === pair[1].sym && !!pair[1].far !== !!pair[0].far && / 2\//.test(count), JSON.stringify({ pair, cost2, count }));
  await tap(page, 'dz-less');
  const knob = await run(page, 'ed.handlesAt(a)', pair[0].n);
  const mid = await at(pair[0].n);
  await drag(knob.turn, { x: mid.x - 60, y: mid.y - 60 });
  const turned = await pieces(page);
  check(`v2 (${n}): the handle turns both halves alike; a smaller look keeps the figures`, turned[0].rot === turned[1].rot && turned[0].rot > 20 && turned[0].rot < 70 && turned[1].scale === 900, JSON.stringify(turned));
  await shot('05-pair-turned');
  await tap(page, 'dz-undo');
  const undone = await pieces(page);
  await tap(page, 'dz-redo');
  check(`v2 (${n}): one gesture is one step back, and forth again`, undone[0].rot === 0 && undone[0].scale === 900 && JSON.stringify(await pieces(page)) === JSON.stringify(turned), JSON.stringify(undone));
  await tap(page, 'dz-undo');

  // --- an ornament pulled out of the list; a pinch over a part; a loose part.
  await tap(page, 'dz-tab-deco');
  const src = await page.locator(`${D} [data-part="${c.deco}"]`).evaluate((b) => { b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  // Held where it is wanted, then let go: after a flick Chromium takes the next tap within about a second as "stop scrolling".
  await drag(src, await point(-60, 1000), () => wait(page, 300));
  const deco = await pieces(page);
  check(`v2 (${n}): an ornament pulled out of the list lands where the finger lets go`, deco.length === 3 && deco[2].part === c.deco && deco[2].on === 'top' && Math.abs(deco[2].x + 60) < 80, JSON.stringify(deco[2]));
  await shot('06-ornament');
  // The figures and the bill, opened over the drawing and closed again.
  const open = () => page.locator(`${D} .dz-info`).isVisible();
  const wasOpen = await open();
  if (!wasOpen) await tap(page, 'dz-stats');
  await shot('06b-cost');
  const told = await page.locator(`${D} .dz-info`).innerText();
  check(`v2 (${n}): the bill and its raw equivalent are read in the editor, marked as an estimate`, (await open()) && /Ham madde eşdeğeri \(temel tariflerle tahmin, ayrıca ödenmez\)/.test(told), told.slice(0, 400));
  if (!wasOpen) await tap(page, 'dz-stats');
  const was = JSON.stringify(await pieces(page));
  const steps = await run(page, 'ui.past.back.length');
  const w0 = (await at(deco[2].n)).w;
  const p0 = await at(deco[2].n);
  await send('touchStart', [p0]);
  await send('touchMove', [{ x: p0.x + 14, y: p0.y }]);
  await send('touchStart', [{ x: p0.x + 14, y: p0.y }, { x: p0.x + 60, y: p0.y + 40 }]);
  for (let k = 1; k <= 6; k++) await send('touchMove', [{ x: p0.x + 14 - k * 5, y: p0.y }, { x: p0.x + 60 + k * 8, y: p0.y + 40 + k * 6 }]);
  await send('touchEnd', []);
  await wait(page);
  const w1 = (await at(deco[2].n)).w;
  await shot('07-pinched');
  check(`v2 (${n}): two fingers zoom the view and move no part, even when one had begun to`, JSON.stringify(await pieces(page)) === was && (await run(page, 'ui.past.back.length')) === steps && w1 > w0 * 1.25, `${w0} -> ${w1}`);
  const cv = await page.locator(`${D} canvas`).boundingBox();
  await drag({ x: cv.x + 12, y: cv.y + 12 }, { x: cv.x + 60, y: cv.y + 30 });
  check(`v2 (${n}): a finger on empty ground moves the view only`, JSON.stringify(await pieces(page)) === was, was);
  await tap(page, 'dz-fit');
  const loose = await at(deco[2].n);
  await drag(loose, await point(-60, 1750), async () => shot('08-loose'));
  const wrong = await page.evaluate((D) => ({ save: document.querySelector(`${D} [data-role="dz-save"]`).textContent, warn: document.querySelector(`${D} [data-role="dz-stats"]`).textContent }), D);
  check(`v2 (${n}): a part that hangs in the air is marked, and the design can only be kept as a draft`, wrong.save === 'Taslak' && /⚠ 1/.test(wrong.warn), JSON.stringify(wrong));
  await tap(page, 'dz-undo');

  // --- back to the simple screen and once more.
  await tap(page, 'dz-tab-hull');
  await page.locator(`${D} .dz-part`).first().tap();
  await wait(page);
  if (await page.locator(`${D} [data-role="dz-form"]`).count()) await tap(page, 'dz-form');
  await shot('09-form');
  await tap(page, 'dz-done');
  const kept = await run(page, '({ pieces: ui.pieces, place: ui.place })');
  await page.locator(`${M} [data-slot="sensor"]`).selectOption(c.other);
  await wait(page);
  const after = await run(page, '({ pieces: ui.pieces, tank: ui.place?.tank, sensor: ui.parts.sensor })');
  await page.locator(`${M} [data-role="vp-preview"]`).evaluate((e) => e.scrollIntoView({ block: 'nearest' }));
  await shot('10-simple-again');
  check(`v2 (${n}): the simple screen keeps what was placed by hand, also when a part is changed there`, after.sensor === c.other && JSON.stringify(after.pieces) === JSON.stringify(kept.pieces) && kept.pieces.length === 3 && JSON.stringify(after.tank) === JSON.stringify(kept.place?.tank) && (await page.locator(`${M} [data-role="vp-reset"]`).count()) === 1, JSON.stringify(after));
  await page.locator(`${M} [data-role="vp-advanced"]`).tap();
  await page.waitForSelector(D);
  await wait(page);
  await tap(page, 'dz-tab-drive');
  await tap(page, 'dz-reset');
  const none = await pieces(page);
  await tap(page, 'dz-cancel');
  check(`v2 (${n}): "place anew" clears the hand work, and leaving without keeping brings it back`, none.length === 0 && (await pieces(page)).length === 3, `${none.length}`);

  // --- saved, built, and the built one is its own.
  await page.locator(`${M} [data-role="vp-advanced"]`).tap();
  await page.waitForSelector(D);
  await page.locator(`${D} [data-role="dz-name"]`).fill('El yapımı');
  await page.locator(`${D} [data-role="dz-name"]`).blur();
  await wait(page);
  await tap(page, 'dz-save');
  await hours(page, 1);
  const bp = await run(page, 'st.vehicles.blueprints.find((b) => b.name === "El yapımı")');
  check(`v2 (${n}): saved with its pieces, places and forms, and no figure in it`, bp?.schema === 3 && bp.pieces?.length === 3 && !!bp.place && !Object.keys(bp).some((k) => /cost|speed|range|stat/i.test(k)), JSON.stringify(bp).slice(0, 700));
  await page.locator(`${M} [data-vtab="production"]`).tap();
  await wait(page);
  const row = page.locator(`${M} [data-role="vp-produce"] .lp-job`).filter({ hasText: 'El yapımı' });
  await row.locator('[data-role="vp-produce-1"]').tap();
  await hours(page, 1);
  await wait(page, 300);
  await shot('10b-production');
  const paid = await run(page, 'col.vehicleOrders?.[0]?.paid ?? col.vehicleOrders?.[0] ?? null');
  await hours(page, 24 * 40, 'g.state.units.some((u) => u.kind === "vehicle" && u.owner === g.player)');
  const built = await run(page, 'g.state.units.find((u) => u.kind === "vehicle" && u.owner === g.player)?.vehicle.look');
  check(`v2 (${n}): the vehicle that is built is the one that was drawn`, JSON.stringify(built?.pieces) === JSON.stringify(bp?.pieces) && JSON.stringify(built?.place) === JSON.stringify(bp?.place) && !!paid, JSON.stringify(built ?? null).slice(0, 400));
  await page.evaluate(() => {
    const g = window.__genesis.game;
    const u = g.state.units.find((x) => x.kind === 'vehicle' && x.owner === g.player);
    g.hudUi.openModule(null);
    g.setHudLook(1000, 70);
    g.hudUi.focusUnit(u.id);
  });
  await wait(page, 1200);
  // Close to where the vehicle really is.
  for (let k = 0; k < 6; k++) {
    await page.evaluate(() => {
      const g = window.__genesis.game;
      const u = g.state.units.find((x) => x.kind === 'vehicle' && x.owner === g.player);
      const v = g.visOf(u.bodyId);
      const a = (u.angle + v.rotation) * 2 * Math.PI;
      const p = g.camera.worldToScreen({ x: v.x + v.r * Math.cos(a), y: v.y + v.r * Math.sin(a) });
      g.camera.pan(innerWidth / 2 - p.x, innerHeight / 2 - p.y);
      g.camera.zoomAt(1.6, { x: innerWidth / 2, y: innerHeight / 2 });
      g.relock();
    });
    await wait(page, 60);
  }
  await wait(page, 500);
  await shot('11-world');
  await page.evaluate(() => window.__genesis.game.camera.zoomAt(1.6, { x: innerWidth / 2, y: innerHeight / 2 }));
  await wait(page, 500);
  await shot('11b-world-near');
  const drawn = await run(page, 'g.lastRenderStats.vehicleModels');
  check(`v2 (${n}): and it is drawn on the map from kept pictures`, drawn >= 1 && (await run(page, 'g.vehicleSprites.made')) >= 1, String(drawn));
}

async function mouse(page, baseUrl, check) {
  const n = 'mouse 1280x720';
  const at = (sel) => run(page, 'ed.locate(a)', sel);
  await start(page, baseUrl, { seed: 't1-a-b' });
  await page.click('[data-module="vehicles"]');
  await give(page, false);
  await page.click(`${M} [data-role="vp-advanced"]`);
  await page.waitForSelector(D);
  await wait(page, 250);
  const speed = await run(page, 'g.clock.speed');
  const t0 = await at('tank');
  await page.mouse.move(t0.x, t0.y);
  await page.mouse.down();
  await page.mouse.move(t0.x + 60, t0.y, { steps: 6 });
  await page.mouse.up();
  const place = await run(page, 'ui.place.tank');
  check(`v2 (${n}): the mouse drags a slot's part within its bounds`, place.x > 0 && place.x <= 600, JSON.stringify(place));
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('r');
  const nudged = await run(page, 'ui.place.tank');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  const back = await run(page, 'ui.place.tank');
  await page.keyboard.press('Control+y');
  await page.keyboard.press('4');
  await page.keyboard.press(' ');
  check(`v2 (${n}): arrows, turn, undo and redo by keyboard; the world's shortcuts sleep`, nudged.x === place.x - 20 && nudged.rot !== place.rot && JSON.stringify(back) === JSON.stringify(place) && (await run(page, 'g.clock.speed')) === speed, JSON.stringify({ place, nudged, back }));
  const w0 = (await at('tank')).w;
  await page.mouse.move(t0.x, t0.y);
  await page.mouse.wheel(0, -400);
  await wait(page);
  check(`v2 (${n}): the wheel zooms on the cursor`, (await at('tank')).w > w0 * 1.4, String(w0));
  await page.keyboard.press('Escape');
  await page.click(`${D} [data-role="dz-fit"]`);
  await page.screenshot({ path: `${SHOTS}12-mouse-1280x720.png` });
  // The parts budget: tapped until it is spent.
  await page.click(`${D} [data-role="dz-tab-deco"]`);
  for (let k = 0; k < 26; k++) await page.click(`${D} [data-part="${['d_fin', 'd_lamp', 'd_plate', 'd_rail'][k % 4]}"]`);
  const full = await page.evaluate((D) => ({ count: document.querySelector(`${D} [data-role="dz-count"]`).textContent, note: document.querySelector(`${D} [data-role="dz-note"]`).textContent }), D);
  await page.screenshot({ path: `${SHOTS}13-budget-1280x720.png` });
  check(`v2 (${n}): the budget of parts is seen and ends with a word`, / 24\/24/.test(full.count) && /bütçesi/.test(full.note) && (await pieces(page)).length === 24, JSON.stringify(full));
}
