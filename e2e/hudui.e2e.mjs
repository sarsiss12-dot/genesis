// HUD.1 acceptance (F4.1/HUD.1-05): top bar, dropdowns, scope, speed, menu,
// modules, quick-select, overlays, selection card, near focus, input isolation,
// settings — in a species game at 640x360, 863x360 (touch emulation) and PC.
// Emulation only, not a real device (KI-0001).
import { mkdir } from 'node:fs/promises';

const SIZES = [
  { name: '640x360', viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, hasTouch: true, small: true },
  { name: '863x360', viewport: { width: 863, height: 360 }, deviceScaleFactor: 2, hasTouch: true, small: true },
  { name: 'pc', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false, small: false },
];
const SHOTS = new URL('../docs/screenshots/F5.1-F6.0/', import.meta.url).pathname;

const wait = (page, ms = 320) => page.waitForTimeout(ms);
const click = (page, loc, touch) => (touch ? loc.tap() : loc.click());

async function startSpecies(page) {
  await page.waitForSelector('#menu [data-role="new"]');
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="habitability"]');
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game?.state.tick > 2);
  await page.evaluate(() => window.__genesis.game.setSpeed(0));
  await wait(page, 400);
}

/** HUD buttons: inside the view, >= 40 px, no overlaps; top bar on one row. */
function layout(page) {
  return page.evaluate(() => {
    const vis = (e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
    };
    const boxes = [...document.querySelectorAll('#hud button, #modules button, #layers button')].filter(vis).map((b) => ({ a: b.getAttribute('aria-label'), r: b.getBoundingClientRect() }));
    const out = boxes.filter(({ r }) => r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map((b) => b.a);
    const small = boxes.filter(({ r }) => r.width < 39.5 || r.height < 39.5).map((b) => b.a);
    const clash = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i].r;
        const q = boxes[j].r;
        if (p.left < q.right - 0.5 && q.left < p.right - 0.5 && p.top < q.bottom - 0.5 && q.top < p.bottom - 0.5) clash.push(`${boxes[i].a}|${boxes[j].a}`);
      }
    const top = [...document.querySelectorAll('#hud button')].filter(vis).map((b) => Math.round(b.getBoundingClientRect().top));
    const hud = document.getElementById('hud').getBoundingClientRect();
    return { n: boxes.length, out, small, clash, rows: new Set(top).size, hudH: Math.round(hud.height), hScroll: document.documentElement.scrollWidth - innerWidth };
  });
}

function dropState(page, role) {
  return page.evaluate((role) => {
    const d = document.getElementById('hud-drop');
    const b = document.querySelector(`[data-role="${role}"]`);
    const r = d.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    return {
      open: !d.classList.contains('hidden'),
      kind: d.dataset.kind,
      below: r.top >= br.bottom - 1,
      inside: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
      hScroll: d.scrollWidth - d.clientWidth,
      expanded: b.getAttribute('aria-expanded'),
      text: d.innerText,
    };
  }, role);
}

export async function runHudUi(browser, baseUrl, outDir, check) {
  await mkdir(SHOTS, { recursive: true });
  for (const sz of SIZES) {
    const ctx = await browser.newContext({ viewport: sz.viewport, deviceScaleFactor: sz.deviceScaleFactor, hasTouch: sz.hasTouch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(baseUrl);
    await startSpecies(page);
    const t = sz.hasTouch;
    const n = sz.name;

    // --- layout
    const l = await layout(page);
    check(`hud (${n}): one-row top bar (≤ 56 px), every HUD/module/layer button inside the view, ≥ 40 px, no overlap, no page scroll`, l.rows === 1 && l.hudH <= 56 && !l.out.length && !l.small.length && !l.clash.length && l.hScroll <= 0, JSON.stringify(l));
    if (n === '640x360') await page.screenshot({ path: `${SHOTS}01-hud-640x360.png` });

    // --- resource dropdowns: open below, inside, one at a time, same button / ESC / outside close
    const res = {};
    for (const k of ['energy', 'materials', 'food', 'people']) {
      await click(page, page.locator(`[data-role="res-${k}"]`), t);
      await wait(page, 150);
      res[k] = await dropState(page, `res-${k}`);
    }
    const allOk = Object.values(res).every((d) => d.open && d.below && d.inside && d.hScroll <= 1 && d.text.length > 20);
    check(`hud (${n}): the four resource dropdowns open directly below their button, inside the view, no horizontal scroll; opening one replaces the other`, allOk && res.people.kind === 'people' && res.energy.kind === 'energy', JSON.stringify(Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { ...v, text: v.text.slice(0, 40) }]))));
    // Live data: people chip = population, materials 'Katı depo' = sum of the local stock.
    const live = await page.evaluate(() => {
      const g = window.__genesis.game;
      const me = g.state.states.find((s) => s.id === g.player);
      const col = me.life.colonies[0];
      const pop = g.state.bodies.find((b) => b.id === col.bodyId).sectors.reduce((a, x) => a + (x.owner === me.id ? x.population : 0), 0);
      const stock = Object.values(col.stock).reduce((a, v) => a + v, 0);
      return { pop, stock, chip: document.querySelector('[data-role="res-people"] .val').textContent };
    });
    const matText = res.materials.text;
    check(`hud (${n}): dropdown values are the live state (population chip, solid stock total), energy lists fuels separately`, live.chip.replace(/\D/g, '') === String(live.pop) && matText.replace(/\./g, '').includes(String(live.stock)) && /Yakıtlar/.test(res.energy.text) && /kW/.test(res.energy.text), JSON.stringify({ ...live, mat: matText.slice(-60) }));
    await click(page, page.locator('[data-role="res-people"]'), t);
    await wait(page, 150);
    const closedSame = !(await dropState(page, 'res-people')).open;
    await click(page, page.locator('[data-role="res-food"]'), t);
    await page.keyboard.press('Escape');
    await wait(page, 150);
    const closedEsc = !(await dropState(page, 'res-food')).open;
    // Input isolation: a tap on the world that closes the dropdown changes nothing else.
    await click(page, page.locator('[data-role="res-energy"]'), t);
    if (n === '863x360') await page.screenshot({ path: `${SHOTS}02-dropdown-energy-863x360.png` });
    const sel0 = await page.evaluate(() => JSON.stringify(window.__genesis.game.selection));
    const vp = sz.viewport;
    // An empty spot of the world, clear of the dropdown and the HUD.
    // F6.3-05: the right edge (last 34 px) now holds the "Üniteler" tab, so the spot moved inwards.
    const spot = { x: vp.width - 60, y: Math.round(vp.height / 2) };
    if (t) await page.touchscreen.tap(spot.x, spot.y);
    else await page.mouse.click(spot.x, spot.y);
    await wait(page, 200);
    const iso = await page.evaluate(() => ({ open: !document.getElementById('hud-drop').classList.contains('hidden'), sel: JSON.stringify(window.__genesis.game.selection) }));
    check(`hud (${n}): dropdown closes with the same button, ESC and an outside tap; that tap does not act on the world (input isolation)`, closedSame && closedEsc && !iso.open && iso.sel === sel0, JSON.stringify({ closedSame, closedEsc, iso, sel0 }));

    // --- scope switch
    await click(page, page.locator('[data-role="res-materials"]'), t);
    await wait(page, 150);
    const s1 = (await dropState(page, 'res-materials')).text;
    await click(page, page.locator('#hud-drop .drop-scope'), t);
    await wait(page, 200);
    const s2 = (await dropState(page, 'res-materials')).text;
    await page.keyboard.press('Escape');
    const scope = await page.evaluate(() => window.__genesis.game.hudUi.scope);
    await click(page, page.locator('[data-role="scope"]'), t);
    await wait(page, 150);
    const scopeBack = await page.evaluate(() => window.__genesis.game.hudUi.scope);
    check(`hud (${n}): local/global scope switch in the dropdown and the top bar`, /Yerel/.test(s1) && /Toplam/.test(s2) && scope === 'global' && scopeBack === 'local', JSON.stringify({ scope, scopeBack }));

    // --- speed: pause always visible; small screens use the speed dropdown
    const pauseVisible = await page.getByRole('button', { name: 'Duraklat' }).isVisible();
    if (sz.small) {
      const wide = await page.locator('[data-speed="5"]').isVisible();
      await click(page, page.getByRole('button', { name: 'Hız seçimi' }), t);
      await click(page, page.getByRole('button', { name: 'Hız 5x' }), t);
      await wait(page, 150);
      const sp = await page.evaluate(() => window.__genesis.game.clock.speed);
      check(`hud (${n}): pause visible; speeds via the "Hız seçimi" dropdown on small screens (5x set)`, pauseVisible && !wide && sp === 5, JSON.stringify({ wide, sp }));
    } else {
      await page.getByRole('button', { name: 'Hız 5x' }).click();
      const sp = await page.evaluate(() => window.__genesis.game.clock.speed);
      check(`hud (${n}): pause and 1/2/5/10 speed buttons visible on PC`, pauseVisible && sp === 5 && (await page.getByRole('button', { name: 'Hız 10x' }).isVisible()), `speed ${sp}`);
    }
    await click(page, page.getByRole('button', { name: 'Duraklat' }), t);

    // --- secondary menu + developer overlay
    await click(page, page.getByRole('button', { name: 'Menü', exact: true }), t);
    await wait(page, 150);
    const menuText = (await dropState(page, 'menu')).text;
    const perf0 = await page.locator('#perf').isVisible();
    await click(page, page.getByRole('button', { name: 'Geliştirici katmanı' }), t);
    await wait(page, 400);
    const perf1 = await page.evaluate(() => ({ vis: !document.getElementById('perf').classList.contains('hidden'), text: document.getElementById('perf').innerText }));
    await click(page, page.getByRole('button', { name: 'Menü', exact: true }), t);
    await click(page, page.getByRole('button', { name: 'Geliştirici katmanı' }), t);
    const perf2 = await page.locator('#perf').isVisible();
    check(`hud (${n}): menu holds save/load/settings/home/system/back/dev/main menu; developer overlay (FPS/tick + demo meteor) is off by default and toggles`, ['Kaydet', 'Yükle', 'Görünüm ayarları', 'Ana gezegen', 'Sistemi göster', 'Geri', 'Geliştirici katmanı', 'Ana menü'].every((x) => menuText.includes(x)) && !perf0 && perf1.vis && /FPS/.test(perf1.text) && /Demo meteoru/.test(perf1.text) && !perf2, JSON.stringify({ perf0, perf1: perf1.text.slice(0, 40), perf2 }));

    // --- modules: single active panel
    await click(page, page.locator('[data-module="economy"]'), t);
    await wait(page);
    const m1 = await page.evaluate(() => ({ econ: window.__genesis.game.economyPanel.open, life: window.__genesis.game.lifePanel.open }));
    await click(page, page.locator('[data-module="species"]'), t);
    await wait(page);
    const m2 = await page.evaluate(() => ({ econ: window.__genesis.game.economyPanel.open, life: window.__genesis.game.lifePanel.open }));
    const lifeText = await page.evaluate(() => document.getElementById('life-panel').innerText);
    await click(page, page.locator('[data-module="build"]'), t);
    await wait(page);
    const m3 = await page.evaluate(() => ({ econ: window.__genesis.game.economyPanel.open, tab: window.__genesis.game.economyPanel.tab, life: window.__genesis.game.lifePanel.open, status: document.querySelector('#economy-panel [data-role="ep-sector-status"]')?.textContent ?? '' }));
    if (n === 'pc') await page.screenshot({ path: `${SHOTS}03-build-context-pc.png` });
    // Economy panel at small sizes: fixed header, inner scroll of the pane, inside the view.
    const ep = await page.evaluate(() => {
      const p = document.getElementById('economy-panel');
      const r = p.getBoundingClientRect();
      const pane = p.querySelector('.ep-pane');
      return { inside: r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5, hScroll: p.scrollWidth - p.clientWidth, paneScroll: getComputedStyle(pane).overflowY, tabsTop: Math.round(p.querySelector('[data-role="ep-tabs"]').getBoundingClientRect().top - r.top) };
    });
    check(`hud (${n}): modules keep one active panel (economy → species → build); build tab shows habitat/area/energy status; panel has fixed tabs and an inner scroll`, m1.econ && !m1.life && m2.life && !m2.econ && /Geçici öncelik/.test(lifeText) && /Sıvılar ve tanklar/.test(lifeText) && m3.econ && m3.tab === 'build' && !m3.life && /habitat/.test(m3.status) && /modül yeri/.test(m3.status) && /enerji/.test(m3.status) && ep.inside && ep.hScroll <= 1 && ep.paneScroll === 'auto', JSON.stringify({ m1, m2, m3, ep }));
    // F5.0-05 research panel (was honestly locked until F5): pools, tree tabs, start the suggestion.
    if (await page.locator('[data-module="research"]').isVisible()) await click(page, page.locator('[data-module="research"]'), t);
    else {
      await click(page, page.getByRole('button', { name: 'Diğer modüller' }), t);
      await click(page, page.locator('#hud-drop').getByRole('button', { name: 'Araştırma', exact: true }), t);
    }
    await wait(page);
    const rp0 = await page.evaluate(() => ({ text: document.getElementById('module-panel').innerText, econ: window.__genesis.game.economyPanel.open, tabs: document.querySelectorAll('#module-panel [data-tree]').length, pools: [...document.querySelectorAll('#module-panel [data-pool]')].map((x) => x.title), techs: document.querySelectorAll('#module-panel [data-tech]').length }));
    await click(page, page.locator('#module-panel [data-role="start-suggested"]'), t);
    await page.evaluate(() => window.__genesis.game.setSpeed(10));
    await page.waitForFunction(() => window.__genesis.game.state.states.find((x) => x.id === window.__genesis.game.player).research.projects.length > 0, null, { timeout: 8000 }).catch(() => {});
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    await wait(page);
    const rp1 = await page.evaluate(() => ({ projects: window.__genesis.game.state.states.find((x) => x.id === window.__genesis.game.player).research.projects.map((p) => p.tech), panel: document.querySelectorAll('#module-panel [data-role="projects"] .rp-proj').length, r: (() => { const r = document.getElementById('module-panel').getBoundingClientRect(); return { inside: r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5, h: document.getElementById('module-panel').scrollWidth - document.getElementById('module-panel').clientWidth }; })() }));
    // F6.2-04: dependency graph: nodes of the open tree with status, AND/OR edges, lanes; tapping a
    // node opens its detail (start/queue); zoom; the graph pans inside its own box (no page overflow).
    const g0 = await page.evaluate(() => {
      const p = document.getElementById('module-panel');
      const v = p.querySelector('[data-role="rp-graph-view"]');
      return { nodes: p.querySelectorAll('.rp-node').length, edges: p.querySelectorAll('.rp-edge').length, or: p.querySelectorAll('.rp-edge-or').length, lanes: p.querySelectorAll('.rp-lane').length, w: v ? v.querySelector('svg').getAttribute('width') : null, boxW: v?.clientWidth ?? 0 };
    });
    await page.evaluate(() => document.querySelector('#module-panel [data-role="rp-tree-head"]')?.scrollIntoView());
    for (const tr of ['planet']) await click(page, page.locator(`#module-panel [data-tree="${tr}"]`), t);
    await wait(page, 150);
    const gB = await page.evaluate(() => ({ w: document.querySelector('#module-panel [data-role="rp-graph-view"] svg')?.getAttribute('width') ?? null, nodes: document.querySelectorAll('#module-panel .rp-node').length, ids: [...document.querySelectorAll('#module-panel .rp-node')].map((x) => x.dataset.tech) }));
    const nodeId = gB.ids.find((x) => x === 'B_GEOLOGY') ?? gB.ids[0];
    await page.evaluate((id) => document.querySelector(`#module-panel .rp-node[data-tech="${id}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true })), nodeId);
    await wait(page, 150);
    const gD = await page.evaluate(() => ({ detail: !!document.querySelector('#module-panel [data-role="rp-graph-detail"] [data-role="tech-detail"]'), open: document.querySelector('#module-panel .rp-node-open')?.dataset.tech ?? null }));
    await click(page, page.locator('#module-panel [data-role="rp-zoom-in"]'), t);
    await wait(page, 120);
    const gZ = await page.evaluate(() => ({ w: document.querySelector('#module-panel [data-role="rp-graph-view"] svg')?.getAttribute('width') ?? null, h: document.getElementById('module-panel').scrollWidth - document.getElementById('module-panel').clientWidth }));
    check(`hud (${n}): research dependency graph — nodes with status, AND/OR edges, lanes; a node opens its detail; zoom in; pans inside its box (F6.2-04)`, g0.nodes >= 5 && g0.edges >= 3 && g0.lanes >= 1 && gB.nodes >= 10 && gD.detail && gD.open === nodeId && Number(gZ.w) > Number(gB.w) && gZ.h <= 1, JSON.stringify({ g0, gBn: gB.nodes, gBw: gB.w, gD, gZ }));
    if (n === 'pc') await page.screenshot({ path: `${SHOTS}05-research-pc.png` });
    else await page.screenshot({ path: `${SHOTS}05-research-${n}.png` });
    check(`hud (${n}): research panel shows pools, three tree tabs and the catalogue; the suggested project starts by command; panel fits`, /^Biyolojik.*Teknik.*Uzaysal/.test(rp0.pools.join(' ')) && rp0.pools.every((x) => /stok \d+, günde \+\d+/.test(x)) && rp0.tabs === 3 && rp0.techs >= 5 && !rp0.econ && rp1.projects.length === 1 && rp1.panel === 1 && rp1.r.inside && rp1.r.h <= 1, JSON.stringify({ tabs: rp0.tabs, techs: rp0.techs, rp1 }));

    // --- map overlays (BİLİM-1: research fills the screen, so it is closed by its fixed cross first)
    await click(page, page.locator('#module-panel .close').first(), t);
    await click(page, page.locator('[data-module="map"]'), t);
    await wait(page, 150);
    // K2-1: the resource layer is already on in species worlds; a second tap would turn it off.
    for (const k of ['zones', 'grid', 'survey']) if (!(await page.evaluate((k) => window.__genesis.game.hudUi.overlays[k], k))) await click(page, page.locator(`#module-panel [data-overlay="${k}"]`), t);
    await wait(page, 400);
    const ov = await page.evaluate(() => {
      const o = window.__genesis.game.hudUi.overlay;
      return o && { grid: o.grid.size, survey: o.survey.length, text: document.getElementById('module-panel').innerText };
    });
    check(`hud (${n}): map overlays (zones/grid/survey) toggle with a legend; grid marks and known deposits present`, ov && ov.grid > 0 && ov.survey > 0 && /Şebeke:/.test(ov.text) && /Maden:/.test(ov.text), JSON.stringify(ov && { ...ov, text: ov.text.slice(0, 60) }));
    if (n === '863x360') {
      await page.evaluate(() => window.__genesis.game.hudUi.openModule(null));
      await page.evaluate(() => {
        const g = window.__genesis.game;
        g.focusSurface(g.state.homeBodyId, g.state.bodies.find((b) => b.id === g.state.homeBodyId).sectors.findIndex((x) => x.owner === g.player));
        g.camera.zoom *= 0.25;
      });
      await page.evaluate(() => window.__genesis.game.lockOn(window.__genesis.game.state.homeBodyId));
      await wait(page, 600);
      await page.screenshot({ path: `${SHOTS}05-overlays-863x360.png` });
    }
    for (const k of ['zones', 'grid', 'survey']) await page.evaluate((k) => window.__genesis.game.hudUi.setOverlay(k, false), k);

    // --- units quick-select: pin, stale ids cleaned, select + focus
    await page.evaluate(() => window.__genesis.game.hudUi.openModule('units', true));
    await wait(page);
    const firstPin = page.locator('#module-panel [data-role="pin"]').first();
    await click(page, firstPin, t);
    await wait(page, 150);
    const pinned = await page.evaluate(() => JSON.parse(localStorage.getItem('genesis.pins.v1') ?? '{}'));
    const ids = Object.values(pinned)[0] ?? [];
    await page.evaluate(() => {
      const all = JSON.parse(localStorage.getItem('genesis.pins.v1'));
      const k = Object.keys(all)[0];
      all[k].push(987654);
      localStorage.setItem('genesis.pins.v1', JSON.stringify(all));
      const h = window.__genesis.game.hudUi;
      h.pinKey = '';
    });
    const cleaned = await page.evaluate(() => window.__genesis.game.hudUi.pinned());
    await click(page, page.locator('#module-panel [data-role="pins"] [data-role="focus-unit"]').first(), t);
    await wait(page, 800);
    const foc = await page.evaluate(() => ({ sel: window.__genesis.game.selectedUnit, follow: window.__genesis.game.followId }));
    check(`hud (${n}): quick-select pins a unit by stable id (saved locally), stale ids are dropped, focus selects and follows its body`, ids.length === 1 && cleaned.length === 1 && cleaned[0] === ids[0] && foc.sel === ids[0] && foc.follow !== null, JSON.stringify({ ids, cleaned, foc }));
    await page.evaluate(() => window.__genesis.game.hudUi.pin(window.__genesis.game.hudUi.pinned()[0]));

    // --- selection card + near focus + details
    await page.evaluate(() => {
      const g = window.__genesis.game;
      g.hudUi.openModule(null);
      const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
      g.selectedUnit = null;
      g.selection = { kind: 'sector', bodyId: b.id, index: b.sectors.findIndex((x) => x.owner === g.player) };
    });
    await wait(page, 400);
    const card = await page.evaluate(() => {
      const c = document.getElementById('card');
      const r = c.getBoundingClientRect();
      const over = [...document.querySelectorAll('#layers button, #modules button, #hud button')].filter((b) => {
        const q = b.getBoundingClientRect();
        return q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
      }).length;
      return { vis: !c.classList.contains('hidden'), inside: r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && r.top >= 0, over, text: c.innerText };
    });
    await click(page, page.locator('[data-role="card-focus"]'), t);
    await wait(page, 500);
    const near = await page.evaluate(() => {
      const g = window.__genesis.game;
      const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
      const i = g.selection.index;
      const area = g.freeArea();
      const turns = (i + 0.5) / b.sectors.length + g.renderRotation(b.id);
      const a = turns * 2 * Math.PI + g.camera.rot;
      // KOMPLEKS-1: the drawn ground (relief included), not the mean radius.
      const p = window.__genesis.groundScreen(b.id, i);
      return { follow: g.followId, p, area, inArea: p.x >= area.x0 && p.x <= area.x1 && p.y >= area.y0 && p.y <= area.y1, up: Math.abs(Math.sin(a) + 1) < 0.02 };
    });
    if (n === 'pc') await page.screenshot({ path: `${SHOTS}04-near-surface-pc.png` });
    await page.evaluate(() => window.__genesis.game.setSpeed(1));
    await wait(page, 1200);
    const near2 = await page.evaluate(() => {
      const g = window.__genesis.game;
      const b = g.state.bodies.find((x) => x.id === g.state.homeBodyId);
      return window.__genesis.groundScreen(b.id, g.selection.index);
    });
    await page.evaluate(() => window.__genesis.game.setSpeed(0));
    const drift = Math.hypot(near2.x - near.p.x, near2.y - near.p.y);
    await click(page, page.locator('[data-role="card-details"]'), t);
    await wait(page);
    const det = await page.evaluate(() => {
      const visible = (id) => {
        const node = document.getElementById(id);
        return node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
      };
      // A covered card retains its DOM rectangle and scroll but cannot be seen or receive input.
      const card = document.getElementById('card');
      return { details: visible('details'), card: visible('card'), inert: card.inert || card.getClientRects().length === 0 };
    });
    check(
      `hud (${n}): selection card bottom-right over no HUD button; near focus puts the sector surface (facing up) in the free view area and it stays there while time runs (rotation lock); Ayrıntı opens details`,
      card.vis && card.inside && card.over === 0 && /Yakın odak/.test(card.text) && near.follow !== null && near.inArea && near.up && drift < 3 && det.details && !det.card && det.inert,
      JSON.stringify({ card: { ...card, text: card.text.slice(0, 50) }, near, drift: +drift.toFixed(2), det }),
    );
    await page.keyboard.press('Escape');

    // --- settings: HUD opacity/scale saved
    await page.evaluate(() => window.__genesis.game.openSettings());
    await click(page, page.getByRole('button', { name: 'Arayüz ölçeği 120', exact: true }), t);
    const set = await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('genesis.view')).hudScale, css: document.documentElement.style.getPropertyValue('--hud-z') }));
    const l2 = await layout(page);
    await click(page, page.getByRole('button', { name: 'Arayüz ölçeği 100', exact: true }), t);
    check(`hud (${n}): HUD scale setting is saved and applied (F6.1: steps 70–120, CSS zoom); layout still fits at 120%`, set.saved === 120 && set.css === '1.2' && !l2.out.length && !l2.clash.length && l2.rows === 1, JSON.stringify({ set, l2 }));
    await page.keyboard.press('Escape');
    check(`hud (${n}): no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
