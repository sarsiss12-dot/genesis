import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import { chromium } from 'playwright';

const [before, after] = process.argv.slice(2);
assert(before && after, 'Usage: node bench/ag02/perf.mjs BEFORE_URL AFTER_URL');
const browser = await chromium.launch({ executablePath: process.env.AG02_CHROMIUM });
const seed = 'perf500k';
const seconds = Number(process.env.AG02_SECONDS ?? 3);
const cpu = Number(process.env.AG02_CPU ?? 4);
const replayFrames = Number(process.env.AG02_REPLAY_FRAMES ?? 12);
const repetitions = Number(process.env.AG02_REPETITIONS ?? 2);
const settleTerrain = process.env.AG02_SETTLE_TERRAIN === '1';
const runs = [];
const builds = { before, after };
const distances = { near: 2400, middle: 1100, far: 500 };
const environment = {
  seed, seconds, cdpCpuThrottle: cpu, chromium: browser.version(), node: process.version,
  cpuModel: os.cpus()[0]?.model, runtimeCPUs: os.availableParallelism(),
  viewport: [863, 360, 2], speed: 10, quality: 'high', replayFrames, repetitions, settleTerrain,
};
const out = process.env.AG02_OUT ?? new URL('perf-results.json', import.meta.url);
const selected = process.env.AG02_CASE;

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

async function measure(build, repetition, distance, probes, activity) {
  const context = await browser.newContext({
    viewport: { width: 863, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  try {
    await context.addInitScript(() => localStorage.setItem('genesis.view', JSON.stringify({ quality: 'high', dprCap: 2 })));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const cdp = await context.newCDPSession(page);
    await page.goto(new URL('?speed=0', builds[build]).href);
    await page.locator('#menu [data-role="new"]').tap();
    await page.locator('#pregame [data-tab="world"]').tap();
    const seedInput = page.locator('#pregame [aria-label="Tohum"]');
    await seedInput.fill(seed);
    await seedInput.press('Enter');
    const pop = page.locator('#pregame [aria-label="Başlangıç nüfusu"]');
    await pop.fill('500000');
    await pop.press('Enter');
    await page.locator('#pregame [data-role="start"]').tap();
    await page.waitForFunction(() => window.__genesis?.game?.lastRenderStats);
    await setUp(page, probes);
    await page.evaluate(({ radius, activity }) => {
      const G = window.__genesis;
      const g = G.game;
      const home = g.state.bodies.find(b => b.id === g.state.homeBodyId);
      const i = home.sectors.find(q => q.centre && q.owner === g.player).index;
      g.settings.activity = activity;
      g.focusSurface(home.id, i);
      g.focusSurface(home.id, i, (1 / 3) * radius / G.homeScreen().r);
    }, { radius: distances[distance], activity });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.evaluate(settle => {
      const art = window.__genesis.game.art;
      if (settle) art.pump(Infinity);
      else for (let i = 0; i < 20 && art.stats.queued; i++) art.pump(20);
    }, settleTerrain);
    await cdp.send('Performance.enable');
    const read = () => page.evaluate(() => {
      const G = window.__genesis;
      const g = G.game;
      const s = g.state;
      const home = s.bodies.find(b => b.id === s.homeBodyId);
      const complexes = home.sectors.filter(q => q.owner === g.player).flatMap(q => q.macro ?? []);
      return {
        tick: s.tick, fpsAndTimes: g.perf.report(), dropped: g.clock.droppedTicks,
        cache: {
          complex: G.complexForm(complexes[0].id).sprites, terrain: { ...g.art.stats },
          flora: { ...g.biota.floraCache, count: g.biota.floraCached }, vehicle: G.vehicleSprites(),
        },
        chosenRadius: G.homeScreen().r, stats: g.lastRenderStats,
        probes: s.units.filter(u => u.spaceflight).length,
        local: s.units.filter(u => u.kind === 'vehicle').length,
        complexes: complexes.length, modules: complexes.reduce((n, c) => n + c.modules.length, 0),
      };
    });
    const initial = await read();
    assert(initial.local === 200 && initial.probes === probes);
    assert(initial.complexes > 0 && initial.modules >= 50);
    assert(distance === 'far' || initial.stats.flora > 0, 'Expected native flora on screen');
    const replay = await page.evaluate(n => {
      const g = window.__genesis.game;
      const saved = window.requestAnimationFrame;
      const frames = [];
      const ticks = [];
      const firstTick = g.state.tick;
      try {
        window.requestAnimationFrame = () => 0;
        let now = performance.now();
        for (let k = 0; k < n; k++) {
          let t = performance.now();
          g.session.tick();
          ticks.push(performance.now() - t);
          t = performance.now();
          g.frame(now += 1000 / 60);
          g.ctx.getImageData(0, 0, 1, 1);
          frames.push(performance.now() - t);
        }
      } finally {
        window.requestAnimationFrame = saved;
        g.last = performance.now();
      }
      return { firstTick, endTick: g.state.tick, frames, ticks };
    }, replayFrames);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.evaluate(() => {
      const g = window.__genesis.game;
      g.perf.reset();
      g.setSpeed(10);
    });
    await page.waitForTimeout(seconds * 1000);
    const measured = await read();
    const metrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    assert(measured.tick > 0 && measured.fpsAndTimes.frameMs.n > 0);
    assert.equal(errors.length, 0, errors.join('\n'));
    return {
      build, repetition, distance, probes, activity, initial, replay, measured,
      jsHeapUsedBytes: metrics.JSHeapUsedSize, jsHeapTotalBytes: metrics.JSHeapTotalSize,
    };
  } finally {
    await context.close();
  }
}

try {
  for (let i = 0; i < repetitions; i++) {
    const repetition = i % 2 === 0 ? 'AB' : 'BA';
    const order = i % 2 === 0 ? ['before', 'after'] : ['after', 'before'];
    for (const distance of Object.keys(distances)) for (const probes of [50, 200]) for (const activity of [false, true]) {
      if (selected && selected !== [distance, probes, activity].join(':')) continue;
      for (const build of order) {
        const result = await measure(build, repetition, distance, probes, activity);
        const { fps, frameMs, tickMs } = result.measured.fpsAndTimes;
        runs.push(result);
        await writeFile(out, JSON.stringify({ environment, runs }, null, 2) + '\n');
        console.log(build, repetition, distance, probes, activity, fps.toFixed(1), frameMs.p95, tickMs.p95);
      }
    }
  }
} finally {
  await browser.close();
}
