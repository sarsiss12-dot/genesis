import assert from 'node:assert/strict';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';

const baseURL = process.env.Q1_BASE_URL ?? 'http://127.0.0.1:4194/';
const candidateURL = process.env.Q1_URL ?? 'http://127.0.0.1:4195/';
const browserPath = process.env.Q1_CHROMIUM;
const frames = Number(process.env.Q104_FIXED_FRAMES ?? 240);
const seconds = Number(process.env.Q104_LIVE_SECONDS ?? 60);
const cycles = Number(process.env.Q104_CYCLES ?? 2);
const minimumLiveFrames = Number(process.env.Q104_MIN_LIVE_FRAMES ?? 100);
const maxSeconds = Math.max(seconds, Number(process.env.Q104_MAX_SECONDS ?? 150));
const output = resolve(process.env.Q104_PERF_OUT ?? 'bench/quality1-04/raw/performance');
const screenshots = resolve(process.env.Q104_SHOTS ?? 'docs/screenshots/GENESIS-Q1-04/performance');
const cpuThrottle = 4;
const viewport = { width: 863, height: 360 };
const deviceScaleFactor = 2;
const seed = 'perf500k';
const radius = 2400;
const identity = JSON.parse(await readFile(process.env.Q104_IDENTITY ?? 'bench/quality1-04/raw/identity.json', 'utf8'));
assert(identity.base.manifest && identity.candidate.manifest && identity.base.checkout && identity.candidate.checkout);
assert(Number.isInteger(frames) && frames > 0 && Number.isInteger(cycles) && cycles > 0);
assert(Number.isFinite(seconds) && seconds > 0);
await mkdir(output, { recursive: true });
await mkdir(screenshots, { recursive: true });

// Injection only for the declared 200+200 stress scene. Adapted from the AG-02 crowd fixture.
async function setUp(page, probes) {
  await page.evaluate(probes => {
    const G = window.__genesis;
    const g = G.game;
    const s = g.state;
    const home = s.bodies.find(b => b.id === s.homeBodyId);
    const st = s.states.find(x => x.id === g.player);
    const owned = home.sectors.filter(q => q.owner === g.player);
    const land = home.sectors.filter(q => q.elevationM >= home.seaLevelM
      && home.sectors[(q.index + 1) % home.sectors.length].elevationM >= home.seaLevelM);
    const spec = {
      life: ['housing', 'admin'], food: ['farm', 'ranch', 'pump', 'tank'],
      energy: ['geothermal', 'battery', 'solar'], mine: ['mine'],
      industry: ['refinery', 'workshop'], science: ['observatory', 'biolab', 'techlab'], logistics: ['storage', 'tank'],
    };
    const fits = { mine: ['drill'], observatory: ['telescope'], farm: ['greenhouse'], refinery: ['furnace'] };
    const centre = owned.find(q => q.centre);
    for (const q of owned) {
      // Existing footprints and real local visibility. Fill the standing complexes to their limits.
      for (const c of q.macro ?? []) {
        const types = spec[c.family];
        for (let k = c.modules.length; k < c.width * 5; k++) {
          const type = types[k % types.length];
          c.modules.push({ id: s.nextId++, type, tier: 's', units: 1, seed: k + 1, ...(fits[type] ? { fits: fits[type] } : {}) });
          q.buildings[type] = (q.buildings[type] ?? 0) + 1;
        }
      }
    }
    if (!owned.some(q => q.buildings.observatory)) {
      const c = centre.macro.find(c => c.width > 0);
      const module = c.modules.at(-1);
      centre.buildings[module.type]--;
      module.type = 'observatory';
      module.fits = ['telescope'];
      centre.buildings.observatory = 1;
    }
    for (const b of s.bodies) if (b.kind !== 'star' && b.id !== home.id) st.sky[b.id] = { level: 3, progress: 0 };
    // Same vehicle load as the existing crowd A/B fixture: half patrol on land, half in the air.
    st.vehicles ??= { style: 'mechanical', blueprints: [], groups: [], nextId: 1 };
    const surfaceParts = { hull: 'm_frame', drive: 'm_wheels', power: 'm_cells', tank: 'm_tank_s', sensor: 'm_camera' };
    const airParts = { hull: 'm_airframe', drive: 'm_prop', power: 'm_cells', tank: 'm_tank_l', sensor: 'm_optic' };
    const deco = ['d_fin', 'd_lamp', 'd_plate', 'd_rail', 'd_crate', 'd_stack', 'd_port', 'd_antenna'];
    const bp = { id: st.vehicles.nextId++, rev: 1, name: 'AG-02 yük testi', cls: 'land', role: 'scout',
      style: 'mechanical', parts: surfaceParts, seed: 12345, catalog: 1, schema: 3, tick: 0 };
    st.vehicles.blueprints.push(bp);
    const n = home.sectors.length;
    for (let k = 0; k < 200; k++) {
      const air = k % 2 === 1;
      const a = air ? (centre.index + (k >> 1)) % n : land[(k >> 1) % land.length].index;
      const art = { style: ['shell', 'lattice', 'strata', 'fiber'][k % 4],
        base: ['carbon', 'silicon', 'boron', 'carbonSilicon'][k % 4], mark: (k * 1047389) % 16777216 };
      const pieces = Array.from({ length: 8 }, (_, i) => ({ n: i + 1, part: deco[(i + k) % deco.length], on: 'side',
        x: -450 + ((i * 173 + k * 37) % 900), y: 100 + ((i * 91 + k * 53) % 700), rot: ((i * 40 + k * 7) % 181) - 90,
        scale: 700 + ((i * 130 + k) % 800) }));
      s.units.push({
        id: s.nextId++, owner: g.player, kind: 'vehicle', bodyId: home.id,
        layer: air ? 'atmosphere' : 'surface', angle: (a + 0.5) / n, altitudeKm: air ? 2 : 0,
        speed: 20 / (2 * Math.PI * home.radiusKm), orbitPeriodS: 0, targetAngle: null,
        status: 'idle', stallReason: null, explore: false, surveyEnd: -1,
        vehicle: { bp: bp.id, rev: 1, fuel: air ? 3000 : 1000, power: 20, life: 0, condition: 1000, km: 0,
          task: { kind: 'patrol', a, b: (a + 1) % n, leg: 0 },
          look: { cls: air ? 'air' : 'land', style: 'mechanical', parts: air ? airParts : surfaceParts, seed: 12345 + k, art, pieces } },
      });
    }
    const gm = 6.674e-20 * 5.5e12 * (4 / 3) * Math.PI * home.radiusKm ** 3;
    for (let k = 0; k < probes; k++) {
      const angle = k / probes;
      const a = angle * 2 * Math.PI;
      const altitudeKm = Math.max(400, home.atmosphereKm + 50) + (k % 5) * 15;
      const r = home.radiusKm + altitudeKm;
      const speed = Math.sqrt(gm / r);
      s.units.push({
        id: s.nextId++, owner: g.player, bodyId: home.id, kind: 'satellite', layer: 'orbit', angle, altitudeKm,
        speed: 0, orbitPeriodS: 2 * Math.PI * Math.sqrt(r ** 3 / gm), targetAngle: null,
        status: 'moving', stallReason: null, explore: false, surveyEnd: -1,
        spaceflight: { position: { x: r * Math.cos(a), y: r * Math.sin(a) },
          velocity: { x: -speed * Math.sin(a), y: speed * Math.cos(a) }, dryKg: 6000, fuelKg: 3000 },
      });
    }
  }, probes);
}

function stats(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  const quantile = p => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? null;
  const sum = sorted.reduce((total, value) => total + value, 0);
  return { n: sorted.length, mean: sorted.length ? sum / sorted.length : null, p50: quantile(0.5),
    p95: quantile(0.95), p99: quantile(0.99), max: sorted.at(-1) ?? null };
}

const cells = [
  { scene: 'natural', activity: false },
  { scene: 'crowd', activity: false },
  { scene: 'natural', activity: true },
  { scene: 'crowd', activity: true },
];

async function run({ version, scene, activity }, image) {
  const started = new Date().toISOString();
  const browser = await chromium.launch({ executablePath: browserPath });
  const errors = [];
  const messages = [];
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await context.addInitScript(() => localStorage.setItem('genesis.view', JSON.stringify({ quality: 'high', dprCap: 2 })));
    const p = await context.newPage();
    p.on('pageerror', err => errors.push(err.message));
    p.on('console', message => {
      if (['error', 'warning'].includes(message.type())) messages.push({ type: message.type(), text: message.text() });
    });
    const cdp = await context.newCDPSession(p);
    const url = new URL('?speed=0', version === 'base' ? baseURL : candidateURL);
    await p.goto(url.href);
    await p.locator('#menu [data-role="new"]').tap();
    await p.locator('#pregame button[data-tab="world"]').tap();
    const seedInput = p.locator('#pregame [aria-label="Tohum"]');
    await seedInput.fill(seed);
    await seedInput.press('Enter');
    const population = p.locator('#pregame [aria-label="Başlangıç nüfusu"]');
    await population.fill('500000');
    await population.press('Enter');
    await p.locator('#pregame [data-role="start"]').tap();
    await p.waitForFunction(() => window.__genesis?.game?.lastRenderStats);
    if (scene === 'crowd') await setUp(p, 200);
    if (activity) await p.locator('[data-role="activity"]').tap();
    await p.evaluate(targetRadius => {
      const G = window.__genesis;
      const g = G.game;
      const body = g.state.bodies.find(q => q.id === g.state.homeBodyId);
      const centre = body.sectors.find(q => q.owner === g.player && q.centre);
      g.focusSurface(body.id, centre.index, 1 / 3, 52);
      g.focusSurface(body.id, centre.index, targetRadius / (3 * G.homeScreen().r), 52);
      const raf = window.requestAnimationFrame;
      try {
        window.requestAnimationFrame = () => 0;
        for (let k = 0; k < 6; k++) {
          g.frame(performance.now());
          g.art.pump(Infinity);
        }
      } finally {
        window.requestAnimationFrame = raf;
      }
    }, radius);
    const sceneState = () => p.evaluate(() => {
      const G = window.__genesis;
      const g = G.game;
      const s = g.state;
      const home = s.bodies.find(b => b.id === s.homeBodyId);
      const complexes = home.sectors.filter(q => q.owner === g.player).flatMap(q => q.macro ?? []);
      const firstDecision = document.querySelector('#first-decision');
      return {
        hash: g.session.hash(), seed: s.config.seed, population: s.config.startPopulation, tick: s.tick,
        activity: g.settings.activity, symbols: g.settings.symbols, quality: g.settings.quality,
        hud: g.settings.hudScale, speed: g.clock.speed, viewport: [innerWidth, innerHeight, devicePixelRatio],
        zoom: g.camera.zoom, radius: G.homeScreen().r, camera: [g.camera.cx, g.camera.cy, g.camera.rot],
        overlay: g.hudUi.overlay, firstDecision: !!firstDecision?.getBoundingClientRect().width,
        complexes: complexes.length, modules: complexes.reduce((n, c) => n + c.modules.length, 0),
        local: s.units.filter(u => u.kind === 'vehicle').length,
        space: s.units.filter(u => u.spaceflight).length,
        drawn: g.lastRenderStats,
        cache: { complex: G.complexForm(complexes[0].id).sprites,
          flora: { ...g.biota.floraCache, count: g.biota.floraCached }, vehicle: G.vehicleSprites(),
          terrain: { ...g.art.stats } },
      };
    });
    const initial = await sceneState();
    assert.equal(initial.tick, 0);
    assert.equal(initial.activity, activity);
    assert.equal(initial.symbols, true);
    assert.equal(initial.quality, 'high');
    assert.equal(initial.seed, seed);
    assert.equal(initial.population, 500000);
    assert.deepEqual(initial.viewport, [viewport.width, viewport.height, deviceScaleFactor]);
    assert(Math.abs(initial.radius - radius) < 0.01, JSON.stringify(initial.radius));
    if (scene === 'crowd') {
      assert.equal(initial.local, 200);
      assert.equal(initial.space, 200);
    }
    await p.screenshot({ path: join(screenshots, image), scale: 'css' });

    const fixed = await p.evaluate(n => {
      const g = window.__genesis.game;
      const raf = window.requestAnimationFrame;
      const frame = [];
      const tick = [];
      let now = performance.now();
      g.perf.reset();
      try {
        window.requestAnimationFrame = () => 0;
        for (let i = 0; i < n; i++) {
          let start = performance.now();
          g.session.tick();
          tick.push(performance.now() - start);
          start = performance.now();
          g.frame(now += 1000 / 60);
          g.ctx.getImageData(0, 0, 1, 1);
          frame.push(performance.now() - start);
        }
      } finally {
        window.requestAnimationFrame = raf;
        g.last = performance.now();
      }
      return { frame, tick, render: g.perf.render.values(), endTick: g.state.tick, endHash: g.session.hash() };
    }, frames);
    assert.equal(fixed.endTick, frames);
    assert.equal(fixed.frame.length, frames);
    assert.equal(fixed.tick.length, frames);
    assert.equal(fixed.render.length, frames);
    for (const kind of ['frame', 'render', 'tick']) fixed[kind + 'Stats'] = stats(fixed[kind]);

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
    await cdp.send('Performance.enable');
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]));
    const initialMetrics = await metrics();
    await p.evaluate(() => {
      const g = window.__genesis.game;
      const streams = ['frame', 'render', 'tick', 'ticksPerFrame'];
      g.perf.reset();
      const values = Object.fromEntries(streams.map(k => [k, []]));
      const initialTotals = Object.fromEntries(streams.map(k => [k, g.perf[k].total]));
      for (const key of streams) {
        const stream = g.perf[key];
        const original = stream.add;
        stream.add = function (value) {
          values[key].push(value);
          return original.call(this, value);
        };
      }
      window.q104Perf = { values, initialTotals, start: performance.now(), startTick: g.state.tick,
        startDropped: g.clock.droppedTicks };
      g.setSpeed(10);
    });
    for (let requested = seconds; ; requested += 30) {
      await p.waitForTimeout((requested === seconds ? seconds : 30) * 1000);
      const count = await p.evaluate(() => window.q104Perf.values.frame.length);
      if (count >= minimumLiveFrames || requested + 30 > maxSeconds) break;
    }
    const live = await p.evaluate(() => {
      const g = window.__genesis.game;
      const run = window.q104Perf;
      const streams = Object.keys(run.values);
      return { ...run.values, elapsedMs: performance.now() - run.start, startTick: run.startTick,
        endTick: g.state.tick, dropped: g.clock.droppedTicks - run.startDropped, speed: g.clock.speed,
        ring: Object.fromEntries(streams.map(k => [k, { capacity: g.perf[k].capacity,
          lastWindow: g.perf[k].count, total: g.perf[k].total - run.initialTotals[k] }])),
      };
    });
    assert.equal(live.speed, 10);
    for (const kind of ['frame', 'render', 'tick', 'ticksPerFrame']) {
      assert.equal(live[kind].length, live.ring[kind].total);
      live[kind + 'Stats'] = stats(live[kind]);
    }
    const end = await sceneState();
    const before = await metrics();
    const control = [];
    let controlError;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        let now = performance.now();
        await p.locator('[data-role="economy-toggle"]').tap();
        const panel = p.locator('#economy-panel');
        const pane = panel.locator('.ep-pane').first();
        await pane.waitFor();
        const openMs = performance.now() - now;
        await panel.locator('[data-tab="res"]').tap();
        const bounds = await pane.boundingBox();
        await p.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        const previous = await pane.evaluate(e => ({ scroll: e.scrollTop, max: e.scrollHeight - e.clientHeight }));
        now = performance.now();
        await p.mouse.wheel(0, 400);
        await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const scrollMs = performance.now() - now;
        const scroll = await pane.evaluate(e => e.scrollTop);
        const close = panel.locator('.close');
        const closeHit = await close.evaluate(e => {
          const rect = e.getBoundingClientRect();
          const at = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return { rect: rect.toJSON(), contained: e.contains(at), owner: at?.closest('#economy-panel,#card,#details')?.id };
        });
        now = performance.now();
        await close.tap();
        await pane.waitFor({ state: 'hidden' });
        control.push({ openMs, scrollMs, closeMs: performance.now() - now, previous, scroll, closeHit });
      }
    } catch (error) {
      controlError = String(error.message);
    }
    const after = await metrics();
    const names = ['LayoutCount', 'RecalcStyleCount', 'LayoutDuration', 'RecalcStyleDuration', 'Nodes'];
    const delta = (a, b) => Object.fromEntries(names.map(k => [k, (b[k] ?? 0) - (a[k] ?? 0)]));
    return { version, scene, activity, started, finished: new Date().toISOString(),
      chromium: browser.version(), image, initial, end, fixed, live, control, controlError,
      layout: { live: delta(initialMetrics, before), controls: delta(before, after) },
      heap: { beforeLive: initialMetrics.JSHeapUsedSize, afterLive: before.JSHeapUsedSize,
        afterControls: after.JSHeapUsedSize }, errors, messages };
  } finally {
    await browser.close();
  }
}

async function save(file, data) {
  await writeFile(file + '.part', JSON.stringify(data) + '\n');
  await rename(file + '.part', file);
}

const config = { identity, node: process.version, cpus: os.availableParallelism(), cpuModel: os.cpus()[0].model,
  cpuQuota: (await readFile('/sys/fs/cgroup/cpu.max', 'utf8')).trim(), ram: os.totalmem(),
  os: [os.platform(), os.release(), os.arch()], viewport, deviceScaleFactor, seed, radius, cpuThrottle,
  fixedFrames: frames, warmupFrames: 6, seconds, maxSeconds, minimumLiveFrames, cycles };
const configFile = join(output, 'config.json');
const previousConfig = await readFile(configFile, 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
if (previousConfig) assert.deepEqual(JSON.parse(previousConfig), config);
else await save(configFile, config);

for (let cycle = 1; cycle <= cycles; cycle++) {
  const order = cycle % 2 === 1 ? cells : cells.toReversed();
  for (const cell of order) {
    for (const [index, version] of ['base', 'candidate', 'candidate', 'base'].entries()) {
      const pair = index < 2 ? 'AB' : 'BA';
      const prefix = [cycle, cell.scene, cell.activity ? 'on' : 'off', pair, version].join('-');
      const file = join(output, prefix + '.json');
      const existing = await readFile(file, 'utf8').catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (existing) {
        assert.equal(JSON.parse(existing).fixed.frame.length, frames);
        continue;
      }
      try {
        const result = await run({ version, ...cell }, prefix + '.png');
        await save(file, { cycle, pair, ...result });
        console.log(prefix, result.live.frameStats.n, result.fixed.frameStats.p95, result.live.frameStats.p95,
          result.control.length, result.controlError ?? '', result.errors.length);
      } catch (error) {
        const tag = new Date().toISOString().replaceAll(':', '-');
        await save(join(output, prefix + '-error-' + tag + '.json'), { cycle, pair, version, ...cell,
          error: String(error.stack ?? error) });
        console.error(prefix, error);
        process.exitCode = 1;
      }
    }
  }
}
