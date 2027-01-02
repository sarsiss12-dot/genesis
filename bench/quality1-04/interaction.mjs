import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const url = process.env.Q1_URL ?? 'http://127.0.0.1:4195/';
const output = resolve(process.env.Q104_TARGET_OUT ?? 'bench/quality1-04/raw/targeted');
const shots = resolve(process.env.Q104_SHOTS ?? 'docs/screenshots/GENESIS-Q1-04/targeted');
const fixtureOnly = process.argv.includes('--fixture-only');
const naturalOnly = process.argv.includes('--natural-only');
const browser = await chromium.launch({ executablePath: process.env.Q1_CHROMIUM });
const profiles = [
  { seed: 'k1-flow', population: 50000, sea: false },
  { seed: 'k1-sea', population: 3000, sea: true },
];
const currentFrame = p => p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
const cases = [];
await mkdir(output, { recursive: true });
await mkdir(shots, { recursive: true });

function keys(profile, width, kind) {
  return [kind, profile.seed, width].join('-');
}

function snapshot() {
  const G = window.__genesis;
  const g = G.game;
  const box = document.getElementById('first-decision');
  const rect = box?.getBoundingClientRect();
  const h = G.homeScreen();
  const card = document.querySelector('#card');
  const targetingBar = document.querySelector('[data-role="target-bar"]');
  return { hash: g.session.hash(), tick: g.state.tick, speed: g.clock.speed,
    selection: g.selection, selectedUnit: g.selectedUnit, targets: g.targeting,
    activeModule: g.hudUi.activeModule(), drawer: { open: g.hudUi.unitsUi.open, selected: g.hudUi.unitsUi.sel,
      scroll: card.scrollTop, inert: card.inert, covered: card.hasAttribute('data-panel-covered'),
      focus: card.contains(document.activeElement), className: card.className },
    camera: { x: g.camera.cx, y: g.camera.cy, rot: g.camera.rot, zoom: g.camera.zoom,
      follow: g.followId, body: h },
    banner: { visible: !!rect?.width, rect: rect?.toJSON(), dismissed: box?.hidden },
    targetingBar: targetingBar?.getBoundingClientRect().toJSON(),
    panels: g.hudUi.panelLayout.read(),
    commands: g.session.log.map(e => e.env.cmd),
    pending: g.session.pending.length,
    gestures: window.q104Gestures.slice(),
  };
}

async function enter(p, spec, record) {
  await p.goto(new URL('?speed=0', url).href);
  await p.locator('#menu [data-role="new"]').tap();
  if (spec.sea) {
    await p.getByRole('group', { name: 'Biyokimya' }).getByRole('button', { name: /^Bor\s/ }).tap();
    await p.getByRole('group', { name: 'Çözücü (yaşam sıvısı)' }).getByRole('button', { name: /^Amonyak/ }).tap();
    await p.getByRole('button', { name: /^Sucul/ }).first().tap();
  }
  await p.locator('#pregame [data-tab="world"]').tap();
  if (spec.sea) await p.getByRole('group', { name: 'Üretim ve mimari' }).getByRole('button', { name: 'Biyo-organik' }).tap();
  const seed = p.locator('#pregame [aria-label="Tohum"]');
  const pop = p.locator('#pregame [aria-label="Başlangıç nüfusu"]');
  await p.evaluate(() => {
    window.q104PendingStart = [];
    document.addEventListener('change', event => {
      if (event.target.getAttribute('aria-label') !== 'Tohum') return;
      const start = document.querySelector('#pregame [data-role="start"]');
      window.q104PendingStart.push({ seed: event.target.value, disabled: start.disabled,
        pending: !!document.querySelector('#pregame [data-role="start-pending"]'),
        previous: window.__genesisPregame.preview.world?.config.seed });
    });
  });
  // Traverse an actual seed change even when the persisted form defaults to the requested seed.
  await seed.fill(spec.seed + '-preview-check');
  await seed.press('Tab');
  await seed.fill(spec.seed);
  await seed.press('Tab');
  await pop.fill(String(spec.population));
  await pop.press('Tab');
  await p.waitForFunction(({ seed, population }) => {
    const w = window.__genesisPregame.preview.world;
    return w?.config.seed === seed && w.config.startPopulation === population &&
      !document.querySelector('#pregame [data-role="start"]').disabled;
  }, spec);
  const pending = await p.evaluate(() => window.q104PendingStart);
  assert(pending.length >= 2 && pending.every(change => change.disabled && change.pending), JSON.stringify(pending));
  const expected = await p.evaluate(() => window.__genesisPregame.preview.world);
  if (record) await record(p, pending);
  await p.locator('#pregame [data-role="start"]').tap();
  await p.waitForFunction(() => window.__genesis?.game.lastRenderStats);
  const actual = await p.evaluate(() => window.__genesis.game.state);
  assert.deepEqual(actual, expected);
  assert.equal(actual.tick, 0);
  await p.evaluate(() => {
    const g = window.__genesis.game;
    const original = g.onGesture;
    window.q104Gestures = [];
    g.onGesture = function (event) {
      window.q104Gestures.push({ ...event, atMs: performance.now() });
      return original.call(this, event);
    };
  });
  return pending;
}

function handset(cdp) {
  return async points => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points[0] });
    for (const step of points.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: step });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
}

async function pregameScroll(p, touch, label) {
  const measure = () => p.evaluate(() => {
    const summary = document.querySelector('.pg-summary');
    const view = summary.getBoundingClientRect();
    const power = document.querySelector('[data-role="start-power"]').getBoundingClientRect();
    const workers = document.querySelector('[data-role="start-workers"]').getBoundingClientRect();
    return { view: view.toJSON(), power: power.toJSON(), workers: workers.toJSON(),
      scroll: summary.scrollTop, max: summary.scrollHeight - summary.clientHeight,
      powerVisible: power.top >= view.top && power.bottom <= view.bottom,
      workersVisible: workers.top >= view.top && workers.bottom <= view.bottom };
  });
  const before = await measure();
  await p.screenshot({ path: join(shots, label + '-pregame-before.png'), scale: 'css' });
  const x = before.view.x + before.view.width * 0.5;
  const first = before.view.bottom - 8;
  const last = before.view.top + 6;
  await touch(Array.from({ length: 9 }, (_, i) => [{ x, y: first + (last - first) * i / 8 }]));
  await p.waitForTimeout(350);
  const after = await measure();
  assert(after.powerVisible && after.workersVisible, JSON.stringify({ before, after }));
  if (!(before.powerVisible && before.workersVisible)) assert(after.scroll > before.scroll);
  await p.screenshot({ path: join(shots, label + '-pregame-after.png'), scale: 'css' });
  return { before, after };
}

async function focusMid(p) {
  await p.evaluate(() => {
    const g = window.__genesis.game;
    const h = g.state.homeBodyId;
    g.flyTo(h, g.bodyZoom(h) * 1.3);
  });
  await p.waitForFunction(() => !window.__genesis.game.flight &&
    window.__genesis.game.followId === window.__genesis.game.state.homeBodyId);
  await currentFrame(p);
}

function selectMapPath(type) {
  const h = window.__genesis.homeScreen();
  const at = (x, y) => document.elementFromPoint(x, y)?.id === 'view';
  const open = points => points.flat().every(p => p.x >= 18 && p.x <= innerWidth - 18 &&
    p.y >= 18 && p.y <= innerHeight - 18 && at(p.x, p.y));
  if (type === 'turn') {
    for (const distance of [0.8 * h.r, 0.6 * h.r, 0.9 * h.r]) {
      for (let angle = -Math.PI; angle < Math.PI; angle += 0.25) {
        const path = Array.from({ length: 9 }, (_, i) => {
          const a = angle + i * 0.5 / 8;
          return [{ x: h.x + distance * Math.cos(a), y: h.y + distance * Math.sin(a) }];
        });
        if (open(path)) return path;
      }
    }
  }
  for (let y = 120; y < innerHeight - 50; y += 14) {
    for (let x = 70; x < innerWidth - 110; x += 14) {
      if (type === 'pan' && Math.hypot(x - h.x, y - h.y) < h.r * 1.15 + 30) continue;
      const path = Array.from({ length: 9 }, (_, i) => type === 'pan' ? [{ x: x + i * 5, y }] :
        [{ x: x - i * 2, y, id: 0 }, { x: x + 36 + i * 2, y, id: 1 }]);
      if (open(path)) return path;
    }
  }
  return null;
}

async function chooseUnitDisk(p, id) {
  return p.evaluate(id => {
    const g = window.__genesis.game;
    const m = g.symbolMarks.find(q => q.ids.includes(id));
    if (!m) return null;
    const at = document.elementFromPoint(m.x, m.y);
    const pick = g.pickAt({ x: m.x, y: m.y });
    const owner = at?.closest('#view,[data-role="target-bar"],#first-decision,#card,#hud');
    return { x: m.x, y: m.y, radius: m.r, ids: m.ids, surface: at?.id,
      owner: owner?.id || owner?.dataset.role, pick };
  }, id);
}

async function revealBelowHud(p, touch, probe) {
  let hit = await probe();
  const pans = [];
  for (let pass = 0; !hit && pass < 2; pass++) {
    const before = await p.evaluate(snapshot);
    if (before.camera.follow !== null) await p.locator('[data-role="lock"]').tap();
    const path = await p.evaluate(() => {
      for (let x = 70; x < innerWidth - 48; x += 28) {
        const path = Array.from({ length: 10 }, (_, i) => [{ x, y: 122 + i * 10 }]);
        if (path.every(([point]) => document.elementFromPoint(point.x, point.y)?.id === 'view')) return path;
      }
      return null;
    });
    assert(path, 'No visible canvas path for a downward finger drag');
    await touch(path);
    await currentFrame(p);
    const after = await p.evaluate(snapshot);
    assert(Math.hypot(after.camera.x - before.camera.x, after.camera.y - before.camera.y) > 0);
    assert.deepEqual(after.selection, before.selection);
    assert.deepEqual(after.commands, before.commands);
    assert.equal(after.pending, before.pending);
    assert.equal(after.banner.dismissed, before.banner.dismissed);
    assert.equal(after.banner.visible, before.banner.visible);
    hit = await probe();
    pans.push({ before, path, after, hit });
  }
  return { hit, pans };
}

async function step(p, ticks = 1) {
  await p.evaluate(n => {
    const g = window.__genesis.game;
    const now = g.last < 0 ? performance.now() : g.last;
    for (let i = 0; i < n; i++) g.handleEvents(g.session.tick(), now);
  }, ticks);
  await currentFrame(p);
}

async function natural(p, profile, width, log, shot, touch) {
  await enter(p, profile, async (page, pending) => {
    log.pendingStart = pending;
    log.pregame = await pregameScroll(page, touch, log.id);
  });
  await focusMid(p);
  const entry = await p.evaluate(snapshot);
  assert(entry.banner.visible);
  const overlap = await p.evaluate(() => {
    const banner = document.getElementById('first-decision');
    const button = banner.querySelector('[data-role="first-decision"]');
    const r = button.getBoundingClientRect();
    const point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    return { ...point, owner: document.elementFromPoint(point.x, point.y)?.closest('#first-decision')?.id };
  });
  log.entry = { ...entry, overlap };
  assert.equal(overlap.owner, 'first-decision');
  await shot('banner');
  for (const phase of ['turn', 'pan', 'pinch']) {
    const path = await p.evaluate(selectMapPath, phase);
    assert(path, phase + ': no actual canvas clearance');
    const before = await p.evaluate(snapshot);
    await touch(path);
    await currentFrame(p);
    const after = await p.evaluate(snapshot);
    const gestures = after.gestures.slice(before.gestures.length);
    const delta = { x: after.camera.x - before.camera.x, y: after.camera.y - before.camera.y,
      zoom: after.camera.zoom / before.camera.zoom, rot: after.camera.rot - before.camera.rot };
    log[phase] = { path, before, after, gestures, delta };
    assert(after.banner.visible && !after.banner.dismissed);
    assert.deepEqual(after.selection, before.selection);
    assert.equal(after.pending, before.pending);
    assert.deepEqual(after.commands, before.commands);
    if (phase === 'turn') {
      assert(gestures.some(e => e.type === 'pan'));
      assert(Math.cos(delta.rot - 0.5) > 0.995, JSON.stringify(delta));
    } else if (phase === 'pan') {
      assert(gestures.some(e => e.type === 'pan') && Math.hypot(delta.x, delta.y) > 0);
      assert.equal(after.camera.follow, null);
    } else {
      assert(gestures.some(e => e.type === 'pinch') && delta.zoom > 1.1);
    }
    assert(!gestures.some(e => e.type === 'tap' || e.type === 'doubleTap'));
    await shot(phase);
  }

  await focusMid(p);
  const scout = await p.evaluate(() => {
    const g = window.__genesis.game;
    const h = g.state.bodies.find(b => b.id === g.state.homeBodyId);
    const u = g.state.units.find(u => u.owner === g.player && u.bodyId === h.id && u.kind === 'scout');
    return { id: u.id, expectedSector: Math.floor(u.angle * h.sectors.length), sectors: h.sectors.length };
  });
  const access = await revealBelowHud(p, touch, () => chooseUnitDisk(p, scout.id));
  const disk = access.hit;
  const beforeSelect = await p.evaluate(snapshot);
  log.beforeSelect = { scout, disk, access, before: beforeSelect };
  assert(beforeSelect.banner.visible && disk?.surface === 'view');
  assert.equal(disk.pick?.unitId, scout.id);
  await p.touchscreen.tap(disk.x, disk.y);
  await p.waitForFunction(() => document.querySelector('#details:not(.hidden)')?.dataset.subject === 'unit');
  log.selected = await p.evaluate(snapshot);
  assert.equal(log.selected.selectedUnit, scout.id);
  assert.equal(log.selected.pending, 0);
  await shot('selected-unit');
  await p.locator('#details:not(.hidden) .close').tap();
  await p.locator('#card:not(.hidden) .close').first().tap();
  await p.locator('[data-role="first-decision"]').waitFor();

  // Same free world point receives two normal touches. The game's native tracker reports doubleTap.
  await p.waitForTimeout(420);
  await focusMid(p);
  const empty = await p.evaluate(() => {
    const g = window.__genesis.game;
    for (let y = 142; y < innerHeight - 58; y += 20) for (let x = innerWidth - 80; x > 150; x -= 20) {
      if (document.elementFromPoint(x, y)?.id === 'view' && !g.pickAt({ x, y })) return { x, y };
    }
    return null;
  });
  assert(empty);
  const beforeDouble = await p.evaluate(snapshot);
  await p.touchscreen.tap(empty.x, empty.y);
  await p.touchscreen.tap(empty.x, empty.y);
  await currentFrame(p);
  log.double = { empty, before: beforeDouble, after: await p.evaluate(snapshot) };
  const doubleGestures = log.double.after.gestures.slice(beforeDouble.gestures.length);
  assert(doubleGestures.some(e => e.type === 'doubleTap'), JSON.stringify(doubleGestures));
  assert(log.double.after.banner.visible);
  assert.deepEqual(log.double.after.commands, beforeDouble.commands);

  await focusMid(p);
  log.beforeDrawer = await revealBelowHud(p, touch, () => chooseUnitDisk(p, scout.id));
  assert(log.beforeDrawer.hit?.surface === 'view');
  await p.locator('[data-role="units-tab"]').tap();
  const row = p.locator('#card [data-unit="' + scout.id + '"]');
  await row.locator('[data-role="ud-unit"]').tap();
  const move = row.locator('[data-role="ud-move"]');
  await move.scrollIntoViewIfNeeded();
  const drawer = await p.evaluate(snapshot);
  for (const method of ['visible', 'keyboard']) {
    await move.tap();
    const during = await p.evaluate(snapshot);
    assert.deepEqual(during.targets?.unitIds, [scout.id]);
    assert.equal(during.banner.visible, false);
    assert.equal(during.banner.dismissed, false);
    if (method === 'visible') await p.locator('[data-role="target-cancel"]').tap();
    else await p.keyboard.press('Escape');
    await move.waitFor();
    const after = await p.evaluate(snapshot);
    log['back-' + method] = { drawer, during, after };
    assert.equal(after.targets, null);
    assert.equal(after.drawer.selected, scout.id);
    assert.equal(after.drawer.scroll, drawer.drawer.scroll);
    assert.deepEqual(after.camera, drawer.camera);
    assert.equal(after.pending, 0);
  }

  await move.tap();
  await currentFrame(p);
  const reach = await revealBelowHud(p, touch, () => chooseUnitDisk(p, scout.id));
  const target = reach.hit;
  const aiming = await p.evaluate(snapshot);
  log.aiming = { target, reach, aiming };
  if (target && target.surface !== 'view') {
    await shot('target-covered');
    await p.touchscreen.tap(target.x, target.y);
    await step(p);
    log.coveredTap = await p.evaluate(snapshot);
  }
  assert.equal(target?.surface, 'view');
  assert.equal(target.pick?.unitId, scout.id);
  const bar = aiming.panels.find(area => area.id === 'target-bar');
  assert(bar, 'The visible targeting bar must reserve its actual CSS bounds');
  assert(target.x + target.radius <= bar.x0 || target.x - target.radius >= bar.x1 ||
    target.y + target.radius <= bar.y0 || target.y - target.radius >= bar.y1);
  await shot('aim');
  await p.touchscreen.tap(target.x, target.y);
  await step(p);
  const ordered = await p.evaluate(snapshot);
  log.ordered = ordered;
  assert.equal(ordered.targets, null);
  assert.deepEqual(ordered.selection, aiming.selection);
  assert.equal(ordered.commands.length, 1);
  assert.equal(ordered.commands[0].type, 'moveUnit');
  assert.equal(ordered.commands[0].unitId, scout.id);
  assert.equal(Math.floor(ordered.commands[0].targetAngle * scout.sectors), scout.expectedSector);
  assert.equal(ordered.drawer.selected, scout.id);
  await shot('ordered');
  await p.locator('[data-role="units-tab"]').tap();
  await p.locator('[data-role="first-decision"]').waitFor();
  await p.touchscreen.tap(overlap.x, overlap.y);
  await p.locator('#economy-panel:not(.hidden)').waitFor();
  await currentFrame(p);
  log.overlayTap = await p.evaluate(snapshot);
  assert.equal(log.overlayTap.commands.length, 1);
  assert.equal(log.overlayTap.pending, 0);
  await shot('banner-button');

  const economy = p.locator('#economy-panel');
  const pane = economy.locator('.ep-pane').first();
  const layout = await pane.evaluate(e => ({ rect: e.getBoundingClientRect().toJSON(), top: e.scrollTop,
    max: e.scrollHeight - e.clientHeight }));
  const { x, y, width: paneWidth, height } = layout.rect;
  const swipe = Array.from({ length: 9 }, (_, i) => [{ x: x + paneWidth * 0.76,
    y: y + 10 + (height - 20) * (1 - i / 8) }]);
  await touch(swipe);
  await p.waitForTimeout(350);
  const scrolled = await pane.evaluate(e => e.scrollTop);
  const focus = [];
  for (let i = 0; i < 5; i++) {
    await p.keyboard.press('Tab');
    focus.push(await p.evaluate(snapshot));
  }
  const afterScroll = await p.evaluate(snapshot);
  if (layout.max > 0 && layout.top < layout.max - 2) assert(scrolled > layout.top, JSON.stringify(layout));
  if (afterScroll.drawer.covered) {
    assert(afterScroll.drawer.inert);
    assert(focus.every(state => !state.drawer.focus));
  }
  assert.deepEqual(afterScroll.camera, log.overlayTap.camera);
  await economy.locator('.close').tap();
  await currentFrame(p);
  const afterClose = await p.evaluate(snapshot);
  log.economyFocus = { layout, scrolled, afterScroll, afterClose,
    focus: focus.map(state => ({ cardFocused: state.drawer.focus, cardInert: state.drawer.inert })) };
  assert.deepEqual(afterClose.selection, log.overlayTap.selection);
  assert.equal(afterClose.drawer.inert, false);
  assert.equal(afterClose.pending, 0);
  await shot('economy-after-close');

  await p.keyboard.press('1');
  await p.waitForFunction(tick => {
    const g = window.__genesis.game;
    return g.clock.speed === 1 && g.state.tick > tick;
  }, afterClose.tick);
  const normal = await p.evaluate(snapshot);
  await p.keyboard.press('4');
  await p.waitForFunction(tick => {
    const g = window.__genesis.game;
    return g.clock.speed === 10 && g.state.tick > tick;
  }, normal.tick);
  const fast = await p.evaluate(snapshot);
  await p.getByRole('button', { name: 'Duraklat', exact: true }).tap();
  await p.waitForFunction(() => window.__genesis.game.clock.speed === 0);
  const paused = await p.evaluate(snapshot);
  await p.waitForTimeout(350);
  const still = await p.evaluate(snapshot);
  log.clock = { normal, fast, paused, still };
  assert.equal(paused.tick, still.tick);
  assert.deepEqual(still.commands, ordered.commands);
}

async function recall(p, profile, width, log, shot, touch) {
  log.pendingStart = await enter(p, profile);
  const fixture = await p.evaluate(() => {
    const g = window.__genesis.game;
    const s = g.state;
    const b = s.bodies.find(q => q.id === s.homeBodyId);
    const st = s.states.find(q => q.id === g.player);
    const foe = s.states.find(q => q.id !== st.id);
    const scout = s.units.find(u => u.owner === st.id && u.bodyId === b.id && u.kind === 'scout');
    const home = Math.floor(scout.angle * b.sectors.length);
    const n = b.sectors.length;
    const own = b.sectors.filter(q => q.owner === st.id);
    const isSea = q => q.elevationM < b.seaLevelM;
    const distance = (a, b) => Math.min((a - b + n) % n, (b - a + n) % n);
    const empty = b.sectors.filter(q => q.owner === null && isSea(q) === isSea(b.sectors[home]) &&
      own.every(o => distance(o.index, q.index) >= 3)).sort((a, b) => distance(a.index, home) - distance(b.index, home));
    const tile = empty[0];
    assertPresent(tile);
    const c = structuredClone(own.flatMap(q => q.macro ?? []).find(m => m.width > 0));
    c.id = s.nextId++;
    for (const m of c.modules) m.id = s.nextId++;
    delete c.target;
    delete c.want;
    tile.owner = foe.id;
    tile.macro = [c];
    tile.buildings = Object.fromEntries(c.modules.map(m => [m.type, 1]));
    return { target: tile.index, home, scout: scout.id, n, owner: foe.name, body: b.id };
    function assertPresent(value) {
      if (!value) throw new Error('No matching vacant sector for the declared recall fixture');
    }
  });
  log.fixture = fixture;
  const command = async sector => p.evaluate(({ scout, n, sector }) => {
    const g = window.__genesis.game;
    g.submit({ issuer: g.player, cmd: { type: 'moveUnit', unitId: scout, targetAngle: (sector + 0.5) / n } });
  }, { ...fixture, sector });
  const runUntil = async predicate => {
    for (let hour = 0; hour < 30 * 24; hour += 6) {
      await step(p, 6 * 60);
      if (await p.evaluate(predicate, fixture)) return true;
    }
    return false;
  };
  await command(fixture.target);
  assert(await runUntil(({ body, target }) => {
    const g = window.__genesis.game;
    const st = g.state.states.find(q => q.id === g.player);
    return st.sites?.[body]?.some(site => site.sector === target);
  }), 'The scout did not observe the declared fixture');
  await command(fixture.home);
  assert(await runUntil(({ body, target }) => {
    const g = window.__genesis.game;
    const st = g.state.states.find(q => q.id === g.player);
    const site = st.sites?.[body]?.find(q => q.sector === target);
    return site && g.state.tick - site.tick > 180;
  }), 'The scout did not leave the observed site');

  await p.evaluate(({ body, target }) => {
    const g = window.__genesis.game;
    const tile = g.state.bodies.find(q => q.id === body).sectors[target];
    delete tile.macro;
    tile.buildings = {};
    tile.owner = null;
    g.focusSurface(body, target, 0.3);
  }, fixture);
  await step(p, 180);
  const access = await revealBelowHud(p, touch, () => p.evaluate(({ target }) => {
    const m = window.__genesis.traceMarks().find(m => m.list.some(t => t.sector === target));
    if (!m) return null;
    const e = document.elementFromPoint(m.x, m.y);
    return { x: m.x, y: m.y, fresh: m.fresh, surface: e?.id, pick: window.__genesis.game.pickAt(m) };
  }, fixture));
  const hit = access.hit;
  const before = await p.evaluate(snapshot);
  log.beforeTrace = { before, hit, access };
  assert(before.banner.visible && !before.banner.dismissed);
  assert.equal(hit?.surface, 'view');
  assert.equal(hit.fresh, false);
  assert.equal(hit.pick?.kind, 'trace');
  await shot('before-trace');
  await p.touchscreen.tap(hit.x, hit.y);
  await p.locator('#card [data-role="trace"]').waitFor();
  log.trace = { after: await p.evaluate(snapshot), text: await p.locator('#card').innerText() };
  assert(log.trace.text.includes(fixture.owner));
  assert.match(log.trace.text, /mevcut durum bilinmiyor/);
  assert.doesNotMatch(log.trace.text, /Hasar|Nüfus|stok/i);
  assert.deepEqual(log.trace.after.commands, before.commands);
  assert.equal(log.trace.after.pending, 0);
  await shot('known-only');
  await p.locator('#card .close').tap();
  await p.locator('[data-role="first-decision"]').waitFor();
}

try {
  const variants = [...(!fixtureOnly ? [['natural', natural]] : []), ...(!naturalOnly ? [['recall-fixture', recall]] : [])];
  for (const [kind, action] of variants) {
    for (const profile of profiles) for (const width of [640, 863]) {
      const id = keys(profile, width, kind);
      if (process.env.Q104_CASE && !id.includes(process.env.Q104_CASE)) continue;
      const context = await browser.newContext({ viewport: { width, height: 360 }, deviceScaleFactor: 2,
        isMobile: true, hasTouch: true, serviceWorkers: 'block' });
      try {
        const page = await context.newPage();
        const log = { id, profile, width, kind, errors: [], warnings: [] };
        cases.push(log);
        page.on('pageerror', e => log.errors.push(e.message));
        page.on('console', m => { if (m.type() === 'error') log.warnings.push(m.text()); });
        page.setDefaultTimeout(9000);
        const shot = stage => page.screenshot({ path: join(shots, id + '-' + stage + '.png'), scale: 'css' });
        const touch = handset(await context.newCDPSession(page));
        try {
          await action(page, profile, width, log, shot, touch);
          assert.deepEqual(log.errors, []);
          log.ok = true;
        } catch (error) {
          log.ok = false;
          log.error = String(error.stack ?? error);
          await shot('failed');
        }
        console.log(id, log.ok ? 'PASS' : log.error);
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await writeFile(join(output, fixtureOnly ? 'recall.json' : naturalOnly ? 'natural.json' : 'interaction.json'),
    JSON.stringify({ url, revision: process.env.Q1_REV, chromium: browser.version(), cases }, null, 2) + '\n');
  await browser.close();
}
if (!cases.length || cases.some(c => !c.ok)) process.exitCode = 1;
