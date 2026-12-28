import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [url, label] = process.argv.slice(2);
assert(url && ['before', 'after'].includes(label), 'Usage: node bench/ag02/capture.mjs URL before|after');
const root = new URL('../../docs/screenshots/AG-02-VISUAL/', import.meta.url);
const folder = new URL(label + '/', root);
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.AG02_CHROMIUM });
const report = {};

async function start(seed, width, sea, solvent, chemistry) {
  const context = await browser.newContext({
    viewport: { width, height: 360 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  await context.addInitScript(() => localStorage.setItem('genesis.view', JSON.stringify({ quality: 'high', dprCap: 2 })));
  const page = await context.newPage();
  page.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
  await page.goto(new URL('?speed=0', url).href);
  await page.locator('#menu [data-role="new"]').tap();
  await page.locator('#pregame [data-role="start"]').waitFor();
  if (sea) await page.getByRole('button', { name: /Sucul/ }).first().tap();
  if (chemistry) await page.getByRole('group', { name: 'Biyokimya' }).getByRole('button', { name: chemistry }).tap();
  if (solvent) {
    await page.getByRole('group', { name: 'Çözücü (yaşam sıvısı)' }).getByRole('button', { name: solvent }).tap();
  }
  await page.locator('#pregame [data-tab="world"]').tap();
  const seedInput = page.locator('#pregame [aria-label="Tohum"]');
  await seedInput.fill(seed);
  await seedInput.press('Enter');
  await page.locator('#pregame [data-role="start"]').tap();
  await page.waitForFunction(() => window.__genesis?.game?.lastRenderStats);
  await page.evaluate(() => {
    const g = window.__genesis.game;
    const frame = g.frame.bind(g);
    // Freeze the presentation clock as well as the game clock (wind, water and idle animation).
    g.frame = () => {
      g.last = 60_000;
      frame(60_000);
    };
  });
  return { page, context };
}

const errors = [];
async function capture(page, id, { sector, share = 1 / 3, hud = 100, activity = false } = {}) {
  await page.evaluate(({ sector, share, hud }) => {
    const g = window.__genesis.game;
    const home = g.state.bodies.find(b => b.id === g.state.homeBodyId);
    const i = sector ?? home.sectors.find(q => q.centre && q.owner === g.player).index;
    g.settings.hudScale = hud;
    g.applyHudSettings();
    g.hudTimer = -Infinity;
    g.selection = null;
    g.focusSurface(home.id, i, share, share >= 0.8 ? 56 : 42);
  }, { sector, share, hud });
  const toggle = page.getByRole('button', { name: /Faaliyet/ }).first();
  const active = await page.evaluate(() => window.__genesis.game.settings.activity);
  if (active !== activity) await toggle.tap();
  await page.evaluate(() => {
    const g = window.__genesis.game;
    const schedule = window.requestAnimationFrame;
    // Complete the texture queue with the actual game renderer and identical viewport before taking the PNG.
    try {
      window.requestAnimationFrame = () => 0;
      for (let i = 0; i < 3; i++) {
        g.frame(60_000);
        g.art.pump(Infinity);
      }
      g.frame(60_000);
    } finally {
      window.requestAnimationFrame = schedule;
    }
  });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: new URL(id + '.png', folder).pathname, scale: 'css' });
  report[id] = await page.evaluate(() => {
    const G = window.__genesis;
    const g = G.game;
    const home = g.state.bodies.find(b => b.id === g.state.homeBodyId);
    const { cx, cy, rot, zoom } = g.camera;
    return {
      seed: G.config.seed, tick: g.state.tick, rotation0: home.rotation0, climate: home.climate,
      camera: { cx, cy, rot, zoom, radius: G.homeScreen().r }, viewport: [innerWidth, innerHeight, devicePixelRatio],
      hud: g.settings.hudScale, activity: g.settings.activity, stats: g.lastRenderStats, terrainJobs: g.art.stats.queued,
      traces: G.traceMarks().length, symbols: G.symbolMarks().length,
    };
  });
  console.log(id, report[id].stats.archForms ?? 0, report[id].stats.flora, report[id].terrainJobs);
}

// Prepared save-like scene in the ordinary player renderer. It changes only one owned sector.
// Persistent builder art, not the climate, selects each structure's identity.
async function fixture(page, { base, organic = false, mark, count = 0, foreign = false, night = false, role = 'mixed', off = false }) {
  return page.evaluate(({ base, organic, mark, count, foreign, night, role, off }) => {
    const g = window.__genesis.game;
    const s = g.state;
    const home = s.bodies.find(b => b.id === s.homeBodyId);
    const q = home.sectors.find(q => q.owner === g.player && q.centre);
    const original = q.macro.find(c => c.art).art;
    const owner = s.states.find(x => x.id === g.player);
    owner.research.done = [...new Set([...owner.research.done, 'C_OBSERVATION'])].sort();
    const rotation = (home.orbit.phase0 + (home.orbit.apsis ?? 0)) + 0.5 - (q.index + 0.5) / home.sectors.length;
    home.rotation0 = ((rotation + (night ? 0.5 : 0)) % 1 + 1) % 1;
    if (!foreign) home.climate.life = base;
    const art = { style: base === 'silicon' ? 'strata' : base === 'boron' ? 'fiber' : 'shell',
      base, mark: mark ?? original.mark, ...(organic ? { craft: 'organic' } : {}) };
    const definitions = {
      mixed: [
        ['mine', ['mine', 'mine', 'mine', 'mine']],
        ['science', ['observatory', 'observatory', 'observatory', 'observatory']],
        ['industry', ['refinery', 'refinery', 'refinery', 'refinery']],
      ],
      life: [
        ['life', ['housing', 'housing', 'housing', 'housing']],
        ['food', ['farm', 'farm', 'farm', 'farm']],
        ['energy', ['solar', 'reactor', 'battery', 'solar']],
      ],
    };
    const specs = count ? [['logistics', Array(count).fill('storage')]] : definitions[role];
    q.buildings = {};
    q.macro = specs.map(([family, modules], slot) => ({
      id: s.nextId++, width: count ? 3 : 1, family, slot, seed: 47 + slot, art,
      modules: modules.map((type, k) => {
        q.buildings[type] = (q.buildings[type] ?? 0) + 1;
        return { id: s.nextId++, type, tier: 's', units: 1, seed: k + 7, ...(off && k > 0 ? { off: true } : {}) };
      }),
    }));
    return { sector: q.index, id: q.macro[0].id, widths: q.macro.map(c => c.width), art };
  }, { base, organic, mark, count, foreign, night, role, off });
}

try {
  // Natural start. Auto-start query seed and test fixtures are absent here.
  const natural = await start('ag02-land', 863, false);
  for (const [id, share] of [['near', 0.36], ['mid', 0.15], ['far', 0.035]]) {
    await capture(natural.page, 'normal-' + id, { share });
  }
  await capture(natural.page, 'normal-activity-off', { share: 0.27 });
  assert(!report['normal-activity-off'].stats.mines);
  await capture(natural.page, 'normal-activity', { share: 0.27, activity: true });
  assert(report['normal-activity'].stats.mines.tiles > 0);
  await natural.context.close();

  for (const [id, name] of [['silicon', /^Silisyum/], ['boron', /^Bor\s/], ['hybrid', /^Karbon-silisyum/]]) {
    const native = await start('ag02-land', 863, false, undefined, name);
    await capture(native.page, 'native-' + id, { share: 0.38 });
    await native.context.close();
  }

  const land = await start('ag02-land', 863, false);
  for (const base of ['carbon', 'silicon', 'boron', 'carbonSilicon']) {
    for (const organic of [false, true]) {
      const setup = await fixture(land.page, { base, organic, mark: (58 << 16) + 180, role: 'mixed' });
      const id = base + (organic ? '-bio' : '-machine');
      await capture(land.page, id, { sector: setup.sector, share: 0.84 });
      report[id].fixture = setup;
      if (id === 'carbon-machine') {
        await capture(land.page, 'observatory-activity-on', { sector: setup.sector, share: 0.36, activity: true });
        await capture(land.page, 'observatory-activity-off', { sector: setup.sector, share: 0.36 });
        assert(report['observatory-activity-on'].stats.sky.fans > 0);
        assert(!report['observatory-activity-off'].stats.sky);
      }
    }
  }
  for (const [id, mark] of [['race-axial', (14 << 16) + 180], ['race-radial', (59 << 16) + 473]]) {
    const setup = await fixture(land.page, { base: 'carbon', mark, role: 'life', off: true });
    await capture(land.page, id, { sector: setup.sector, share: 0.84 });
    report[id].fixture = setup;
  }
  const night = await fixture(land.page, { base: 'carbon', mark: (14 << 16) + 180, role: 'life', off: true, night: true });
  await capture(land.page, 'race-axial-night', { sector: night.sector, share: 0.84 });
  report['race-axial-night'].fixture = night;
  for (const count of [1, 3, 5, 10, 15]) {
    const setup = await fixture(land.page, { base: 'carbonSilicon', count, mark: (58 << 16) + 180 });
    const id = 'modules-' + String(count).padStart(2, '0');
    await capture(land.page, id, { sector: setup.sector, share: 0.86 });
    report[id].fixture = { ...setup, count };
    report[id].form = await land.page.evaluate(id => window.__genesis.complexForm(id), setup.id);
    const settled = await land.page.evaluate(async id => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return window.__genesis.complexForm(id);
    }, setup.id);
    assert.equal(settled.hash, report[id].form.hash);
    assert.equal(settled.sprites.draws, report[id].form.sprites.draws);
  }
  await land.context.close();

  const trace = await start('ag02-land', 863, false);
  const remembered = await trace.page.evaluate(() => {
    const g = window.__genesis.game;
    const s = g.state;
    const home = s.bodies.find(b => b.id === s.homeBodyId);
    const me = s.states.find(x => x.id === g.player);
    const other = s.states.find(x => x.id !== g.player);
    const n = home.sectors.length;
    const own = home.sectors.filter(q => q.owner === g.player);
    const sector = home.sectors.find(q => own.every(p => {
      const d = Math.abs(p.index - q.index);
      return Math.min(d, n - d) > 5;
    })).index;
    s.tick = 181;
    me.sites = { [home.id]: [{ sector, slot: 1, width: 1, family: 'science', owner: other.id, tick: 0 }] };
    return sector;
  });
  for (const activity of [false, true]) {
    const id = activity ? 'remembered-activity-on' : 'remembered-activity-off';
    await capture(trace.page, id, { sector: remembered, share: 0.3, activity });
    assert.equal(report[id].traces, 1);
  }
  await trace.context.close();

  for (const [id, solvent] of [['water', /^Su\b/], ['ammonia', /^Amonyak\b/], ['methane', /^Metan\b/]]) {
    const sea = await start('k1-sea', 640, true, solvent);
    await capture(sea.page, id + '-normal', { share: 0.56 });
    const setup = await fixture(sea.page, { base: 'boron', organic: true, mark: (361 << 14) + 321, foreign: true });
    await capture(sea.page, id + '-foreign', { sector: setup.sector, share: 0.86, hud: 70 });
    report[id + '-foreign'].fixture = setup;
    if (id === 'ammonia') await capture(sea.page, id + '-hud120', { sector: setup.sector, share: 0.3, hud: 120 });
    await sea.context.close();
  }
  assert.equal(errors.length, 0, errors.join('\n'));
  assert.equal(new Set(Object.keys(report).filter(id => id.startsWith('modules-')).map(id => report[id].form.hash)).size, 5);
} finally {
  await writeFile(new URL('capture-' + label + '.json', import.meta.url), JSON.stringify({ chromium: browser.version(), errors, scenes: report }, null, 2) + '\n');
  await browser.close();
}
