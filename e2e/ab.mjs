// A/B performance of several builds on the *same workload* (F2.0-02, KI-0020).
// Builds are measured alternately over the same simulation tick window with the
// same seed and speed, so every build simulates exactly the same impacts
// (reported as impactsT1T2). Pixel 7 landscape EMULATION, CPU throttled 4x,
// graphics forced to high. Not a real Android device (KI-0001).
// Usage: node e2e/ab.mjs f0=<dist dir> f1=<dist dir> cand=<dist dir> -- meteors10x|high1x|species500k [reps]
// species500k (F3.0-09): a species game started from the pregame (fixed seed, 500,000 people,
// life ledger active), 10x speed, close view of the home surface while it rotates under the camera.
// Build an old commit's dist with `git worktree add <dir> <commit> && cd <dir> && npm ci && npm run build`.
import { chromium, devices } from 'playwright';
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const sep = args.indexOf('--');
const builds = args.slice(0, sep).map((a) => { const [label, dir] = a.split('='); return { label, dir }; });
const [scName, repsS] = args.slice(sep + 1);
const reps = Number(repsS || 3);
const SC = {
  meteors10x: { query: 'seed=perf&speed=10&meteors=200', t1: 300, t2: 1500 },
  high1x: { query: 'seed=perf&speed=1&meteors=2', t1: 60, t2: 160 },
  species500k: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 1100 }, t1: 300, t2: 1500 },
  // F4.0-10: the species500k close view plus 10,000 buildings added to the player's home sectors
  // (same mix in every build; older builds draw them but have no production network).
  stress10k: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 1100 }, t1: 300, t2: 1500, buildings: 10000 },
  // F6.0-07: the species500k close view plus 200 player land vehicles patrolling between neighbouring own land sectors.
  // Candidate-only scale scenario: builds before F6.0 have no vehicles to compare with. The injected vehicles start
  // with full tanks (1000 kWh, the template's small battery); docks recharge them from the real colony grid.
  // F6.3-08: the true near view (on-screen home radius 2400 px: smoothed silhouette, ground strata, near
  // building/vehicle art, activity layer off). Same camera/workload in every build.
  near2400: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 2400 }, t1: 300, t2: 1500 },
  // KOMPLEKS-2.1: the same near view, and the whole home body, with the mineral layer on (off by default since K2.1).
  mineral2400: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 2400 }, t1: 300, t2: 1500, minerals: true },
  mineralfar: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 500 }, t1: 300, t2: 1500, minerals: true },
  // KOMPLEKS-3: a dense city: every standing complex of the player filled to its limit with mixed modules (test set-up,
  // the same rule in every build), near and at the distance where several tiles are in view.
  city2400: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 2400 }, t1: 300, t2: 1500, city: true },
  city1100: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 1100 }, t1: 300, t2: 1500, city: true },
  // BİLİM-2 (KI-0080): the same city with equipment built into its plants (older builds ignore `fits`).
  city2400f: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 2400 }, t1: 300, t2: 1500, city: true, fits: true },
  city1100f: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 1100 }, t1: 300, t2: 1500, city: true, fits: true },
  // ARAÇ-TASARIM-2: the same count where every vehicle is its own design of 24 pieces (an older build ignores pieces and
  // forms), and the near view of them with and without pieces.
  vehicles200p: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 1100 }, t1: 300, t2: 1500, vehicles: 200, pieces: 24 },
  vehiclesnear: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 2400 }, t1: 300, t2: 1500, vehicles: 200, pieces: 0 },
  vehiclesnearp: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 2400 }, t1: 300, t2: 1500, vehicles: 200, pieces: 24 },
  vehiclesfar: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 500 }, t1: 300, t2: 1500, vehicles: 200, pieces: 24 },
  vehicles1x: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 1, closeR: 2400 }, t1: 10, t2: 130, vehicles: 200, pieces: 24 },
  // ARAÇ-TASARIM-3: vehicles in one place are one mark on the map, so the scenes above draw few of the 200. Here half of them
  // patrol every pair of land tiles of the world and half hang in its air: 200 looks, as many in the picture as the map can show.
  crowdfar: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 500 }, t1: 200, t2: 900, vehicles: 200, pieces: 8, round: true },
  crowdmid: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 1100 }, t1: 200, t2: 900, vehicles: 200, pieces: 8, round: true },
  crowdnear: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 2400 }, t1: 200, t2: 900, vehicles: 200, pieces: 8, round: true },
  // UZAY-ARAÇ-1.1: the whole home body in the picture: every fan of a colony full of observatories (AB_WATCH) is drawn.
  watchall: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 170 }, t1: 200, t2: 900, vehicles: 200, pieces: 8, round: true },
  crowd1x: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 1, closeR: 1100 }, t1: 10, t2: 80, vehicles: 200, pieces: 8, round: true },
  // ASTEROİT-1: a belt of AB_STONES asteroids whose ways are known (the classic start hides nothing): the whole of it, and one
  // stone close by, with AB_MINERS craft of the fixture bench/ast1/miner.json at it (half dig, half fly round; new builds only).
  belt: { query: `seed=belt&speed=10&asteroids=${process.env.AB_STONES ?? 200}`, t1: 200, t2: 900, look: 'belt' },
  beltnear: { query: `seed=belt&speed=10&asteroids=${process.env.AB_STONES ?? 200}`, t1: 200, t2: 900, look: 'stone' },
  // KOLONİ-1: a saved world for every build, AB_SAVES=<path prefix><label>.save (bench/kolplaces): the home ground close by, or the moon.
  placeshome: { query: 'seed=places&speed=10', t1: 600, t2: 1800, save: 'home' },
  placesmoon: { query: 'seed=places&speed=10', t1: 600, t2: 1800, save: 'moon' },
  beltdig: { query: `seed=belt&speed=10&asteroids=${process.env.AB_STONES ?? 200}`, t1: 200, t2: 900, look: 'dig' },
  vehicles200: { query: '', pregame: { seed: 'perf500k', pop: 500000, speed: 10, closeR: 1100 }, t1: 300, t2: 1500, vehicles: 200 },
}[scName];

/** Start a species game through the pregame (menu → Yeni Oyun → seed/population → Başlat) and look at the surface closely. */
async function pregameStart(page, pg) {
  await page.waitForSelector('#menu [data-role="new"]', { timeout: 60000 });
  await page.click('#menu [data-role="new"]');
  await page.waitForSelector('#pregame [data-role="habitability"]', { timeout: 60000 });
  await page.click('#pregame [data-tab="world"]');
  await page.fill('#pregame [aria-label="Tohum"]', pg.seed);
  await page.press('#pregame [aria-label="Tohum"]', 'Enter');
  await page.fill('#pregame [aria-label="Başlangıç nüfusu"]', String(pg.pop));
  await page.press('#pregame [aria-label="Başlangıç nüfusu"]', 'Enter');
  await page.waitForTimeout(500);
  await page.click('#pregame [data-role="start"]');
  await page.waitForFunction(() => window.__genesis?.game, null, { timeout: 60000 });
  await page.evaluate(([speed, closeR]) => {
    const G = window.__genesis;
    const g = G.game;
    g.setSpeed(speed);
    g.camera.zoom *= Math.max(1, closeR / G.homeScreen().r);
    const s = g.state;
    const b = s.bodies.find((x) => x.id === s.homeBodyId);
    const idx = b.sectors.findIndex((x) => x.owner === g.player);
    const h = G.homeScreen();
    const a = ((idx + 0.5) / b.sectors.length + g.renderRotation(b.id) + (g.camera.rot ?? 0) / (Math.PI * 2)) * Math.PI * 2;
    g.camera.pan(-Math.cos(a) * h.r * 0.85, -Math.sin(a) * h.r * 0.85);
    g.followId = null;
  }, [pg.speed, pg.closeR]);
}
const M = devices['Pixel 7 landscape'];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
function serve(dir, port) {
  const srv = http.createServer(async (req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    try { const b = await readFile(path.join(dir, p)); res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); }
    catch { res.writeHead(404); res.end(); }
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}
const servers = await Promise.all(builds.map((b, i) => serve(b.dir, 4300 + i)));
const browser = await chromium.launch();
const out = [];
// BİLİM-2 (KI-0080): AB_REPLAY=<blocks> draws the same frames of the same frozen world in every build: the clock is stopped at
// t1, every frame runs one tick and one draw, called by hand and flushed to the pixels (getImageData), builds in turn (the
// order is reversed every other block). No throttling and no waiting for the display: what is measured is the drawing alone.
const REPLAY = Number(process.env.AB_REPLAY ?? 0);
const FRAMES = Number(process.env.AB_FRAMES ?? 60);
// YÖRÜNGE-1: matching circular initial conditions on both builds. The old
// build advances its demo satellites and the new build advances physical probes.
const PROBES = Number(process.env.AB_PROBES ?? 0);
const pages = [];
const replayPrepare = async (page, t1) => {
  await page.evaluate((t1) => {
    const g = window.__genesis.game;
    g.setSpeed(0);
    window.requestAnimationFrame = () => 0;
    while (g.state.tick < t1) g.session.tick();
    window.__ms = [];
    window.__now = performance.now() + 1000;
    g.perf.render.add = (ms) => { const t = performance.now(); g.ctx.getImageData(0, 0, 1, 1); window.__ms.push([ms, ms + performance.now() - t]); };
  }, t1);
};
const replayBlock = (page, n) => page.evaluate((n) => {
  const g = window.__genesis.game;
  window.__ms = [];
  const ticks = [];
  for (let i = 0; i < n; i++) { const t = performance.now(); g.session.tick(); ticks.push(performance.now() - t); g.frame((window.__now += 100)); }
  return { ms: window.__ms, ticks, tick: g.state.tick, stats: g.lastRenderStats };
}, n);
for (let rep = 0; rep < (REPLAY ? 1 : reps); rep++) {
  for (const [i, b] of builds.entries()) {
    const ctx = await browser.newContext(M);
    await ctx.addInitScript(() => { try { localStorage.setItem('genesis.view', JSON.stringify({ dprCap: 2, quality: 'high', sectorGrid: false })); } catch { /* storage unavailable */ } });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    if (!REPLAY) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(`http://localhost:${4300 + i}/?${SC.query}`);
    if (SC.pregame) await pregameStart(page, PROBES ? { ...SC.pregame, speed: 0 } : SC.pregame);
    if (SC.save) {
      await page.waitForFunction(() => window.__genesis?.game?.state.tick >= 0, null, { timeout: 60000 });
      await page.evaluate(([text, look]) => {
        localStorage.setItem('genesis.save.quick', text);
        const g = window.__genesis.game;
        g.setSpeed(0);
        g.load();
        const s = g.state;
        const own = (b) => b.sectors.findIndex((x) => x.owner === g.player);
        const b = look === 'home' ? s.bodies.find((x) => x.id === s.homeBodyId) : s.bodies.find((x) => x.kind === 'moon' && x.orbit?.parentId === s.homeBodyId && own(x) >= 0);
        g.focusSurface(b.id, own(b), 1 / 2);
        window.__at = s.tick;
      }, [await readFile(`${process.env.AB_SAVES}${b.label}.save`, 'utf8'), SC.save]);
      await page.waitForTimeout(1800);
      const at = await page.evaluate(() => window.__at);
      [SC.t1, SC.t2] = [at + 600, at + 1800];
      await page.evaluate(() => window.__genesis.game.setSpeed(10));
    }
    if (SC.look) {
      await page.waitForFunction(() => window.__genesis?.game?.state.tick >= 0, null, { timeout: 60000 });
      await page.evaluate(([look, miners, fix]) => {
        const g = window.__genesis.game;
        const s = g.state;
        const stone = s.bodies.find((b) => b.kind === 'asteroid');
        const st = s.states.find((x) => x.id === g.player) ?? s.states[0];
        const k = fix && stone.radiusKm / Math.hypot(fix.down.spaceflight.position.x, fix.down.spaceflight.position.y);
        for (let i = 0; i < miners; i++) {
          const u = structuredClone(i % 2 ? fix.over : fix.down);
          const f = u.spaceflight;
          const a = (i * 2 * Math.PI) / Math.max(1, miners);
          const turn = (v, by) => ({ x: by * (v.x * Math.cos(a) - v.y * Math.sin(a)), y: by * (v.x * Math.sin(a) + v.y * Math.cos(a)) });
          f.position = turn(f.position, k);
          f.velocity = turn(f.velocity, k);
          if (f.landed) f.landed = { ...f.landed, sector: i % stone.sectors.length, angle: ((i % stone.sectors.length) + 0.5) / stone.sectors.length };
          s.units.push({ ...u, id: s.nextId++, owner: st.id, bodyId: stone.id });
        }
        g.settings.symbols = true;
        if (look === 'dig') g.focusSurface(stone.id, 1, 1 / 2);
        else g.flyTo((look === 'belt' ? s.bodies.find((b) => b.kind === 'star') : stone).id, look === 'belt' ? 0 : 2 * g.bodyZoom(stone.id));
      }, [SC.look, Number(process.env.AB_MINERS ?? 0), process.env.AB_MINERS ? JSON.parse(await readFile(new URL('../bench/ast1/miner.json', import.meta.url))) : null]);
      await page.waitForTimeout(1800);
    }
    if (SC.minerals) await page.evaluate(() => window.__genesis.game.hudUi.setOverlay('survey', true));
    if (SC.city)
      await page.evaluate((fitted) => {
        const FITS = { farm: ['greenhouse'], mine: ['drill'], refinery: ['furnace'], workshop: ['lathe'], biolab: ['incubator'], observatory: ['wideCam', 'gauges', 'spectrograph'], pump: ['membrane'], ranch: ['bioreactor'] };
        const g = window.__genesis.game;
        const s = g.state;
        const FAM = { life: ['housing', 'admin'], food: ['farm', 'ranch', 'pump', 'tank'], energy: ['geothermal', 'battery', 'solar'], mine: ['mine'], industry: ['refinery', 'workshop'], science: ['biolab', 'techlab', 'observatory'], logistics: ['storage', 'tank'] };
        for (const sec of s.bodies.find((x) => x.id === s.homeBodyId).sectors) {
          if (sec.owner !== g.player) continue;
          for (const c of sec.macro ?? [])
            for (let k = c.modules.length; c.width > 0 && k < c.width * 5; k++) {
              const type = FAM[c.family][k % FAM[c.family].length];
              c.modules.push({ id: s.nextId++, type, tier: 's', units: 1, seed: k + 1, ...(fitted && FITS[type] ? { fits: FITS[type] } : {}) });
              sec.buildings[type] = (sec.buildings[type] ?? 0) + 1;
            }
        }
      }, !!SC.fits);
    if (SC.buildings)
      await page.evaluate((count) => {
        const g = window.__genesis.game;
        const s = g.state;
        const own = s.bodies.find((x) => x.id === s.homeBodyId).sectors.filter((x) => x.owner === g.player);
        const mix = ['housing', 'farm', 'storage', 'mine', 'workshop', 'pump'];
        for (let k = 0; k < count; k++) {
          const sec = own[k % own.length];
          const t = mix[k % mix.length];
          sec.buildings[t] = (sec.buildings[t] ?? 0) + 1;
        }
      }, SC.buildings);
    if (SC.vehicles)
      await page.evaluate(([count, extra, round]) => {
        const DECO = ['d_fin', 'd_lamp', 'd_plate', 'd_rail', 'd_crate', 'd_stack', 'd_port', 'd_antenna'];
        const pieces = (k) => Array.from({ length: extra }, (_, i) => ({ n: i + 1, part: DECO[(i + k) % 8], on: 'side', x: -450 + ((i * 173 + k * 37) % 900), y: 100 + ((i * 91 + k * 53) % 700), rot: ((i * 40 + k * 7) % 181) - 90, scale: 700 + ((i * 130 + k) % 800), ...(i % 3 ? {} : { far: true }) }));
        const g = window.__genesis.game;
        const s = g.state;
        const b = s.bodies.find((x) => x.id === s.homeBodyId);
        const n = b.sectors.length;
        // Patrol pairs of neighbouring own land sectors (land vehicles cannot cross the sea: sim classPass).
        const land = (i) => b.sectors[i].elevationM >= b.seaLevelM;
        const own = b.sectors.map((x, i) => (land(i) && land((i + 1) % n) && (round || (x.owner === g.player && b.sectors[(i + 1) % n].owner === g.player)) ? i : -1)).filter((i) => i >= 0);
        // A storage depot on that land is the vehicles' dock (the range check needs a reachable dock to return to).
        if (own.length) b.sectors[own[0]].buildings.storage = (b.sectors[own[0]].buildings.storage ?? 0) + 1;
        const st = s.states.find((x) => x.id === g.player);
        st.vehicles ??= { style: 'mechanical', blueprints: [], groups: [], nextId: 1 };
        const parts = { hull: 'm_frame', drive: 'm_wheels', power: 'm_cells', tank: 'm_tank_s', sensor: 'm_camera' };
        const bp = { id: st.vehicles.nextId++, rev: 1, name: 'Yük testi', cls: 'land', role: 'scout', style: 'mechanical', parts, seed: 12345, catalog: 1, schema: 3, tick: s.tick };
        st.vehicles.blueprints.push(bp);
        const speed = (60 * 20) / 60 / (2 * Math.PI * b.radiusKm);
        const air = { hull: 'm_airframe', drive: 'm_prop', power: 'm_cells', tank: 'm_tank_l', sensor: 'm_optic' };
        for (let k = 0; k < count; k++) {
          const up = round && k % 2 === 1;
          const a = up ? (k >> 1) % n : own[(round ? k >> 1 : k) % own.length];
          const z = (a + 1) % n;
          s.units.push({ id: s.nextId++, owner: g.player, kind: 'vehicle', bodyId: b.id, layer: up ? 'atmosphere' : 'surface', angle: (a + 0.5) / n, altitudeKm: up ? 2 : 0, speed, orbitPeriodS: 0, targetAngle: null, status: 'idle', stallReason: null, explore: false, surveyEnd: -1,
            vehicle: { bp: bp.id, rev: 1, // ARAÇ-TASARIM-1: every vehicle wears a people's look and its places (an older build ignores both).
              look: { cls: up ? 'air' : 'land', style: 'mechanical', parts: { ...(up ? air : parts) }, seed: 12345 + k, art: { style: ['shell', 'lattice', 'strata', 'fiber'][k % 4], base: ['carbon', 'silicon', 'boron', 'carbonSilicon'][k % 4], mark: (k * 7919 * 131) % 16777216 }, place: { tank: { x: 0, y: 60, rot: 4, scale: 1150 }, sensor: { x: 90, y: 0, rot: 14, scale: 1250 } }, ...(extra ? { forms: { hull: 1 + (k % 3), drive: 1 + (k % 3) }, pieces: pieces(k) } : {}) }, fuel: up ? 3000 : 1000, power: 20, life: 0, condition: 1000, task: { kind: 'patrol', a, b: z, leg: 0 }, km: 0 } });
        }
      }, [SC.vehicles, SC.pieces ?? 0, !!SC.round]);
    if (PROBES) {
      await page.evaluate((count) => {
        const g = window.__genesis.game;
        const s = g.state;
        const b = s.bodies.find((x) => x.id === s.homeBodyId);
        const gm = 6.674e-20 * 5.5e12 * (4 / 3) * Math.PI * b.radiusKm ** 3;
        for (let i = 0; i < count; i++) {
          const angle = i / count;
          const a = angle * 2 * Math.PI;
          const altitude = Math.max(400, b.atmosphereKm + 50) + (i % 5) * 15;
          const r = b.radiusKm + altitude;
          const period = 2 * Math.PI * Math.sqrt(r ** 3 / gm);
          const speed = Math.sqrt(gm / r);
          s.units.push({
            id: s.nextId++, owner: g.player, bodyId: b.id, kind: 'satellite', layer: 'orbit',
            angle, altitudeKm: altitude, speed: 0, orbitPeriodS: period, targetAngle: null,
            status: 'moving', stallReason: null, explore: false, surveyEnd: -1,
            ...(s.schema >= 27 ? { spaceflight: {
              position: { x: r * Math.cos(a), y: r * Math.sin(a) },
              velocity: { x: -speed * Math.sin(a), y: speed * Math.cos(a) }, dryKg: 6000, fuelKg: 3000,
            } } : {}),
          });
        }
      }, PROBES);
    }
    // UZAY-ARAÇ-1.1: AB_WATCH=<observatories a tile>: every own tile gets them with all instruments, the ways of all bodies are
    // measured, and there are remembered buildings of others (an older build has no field for those). AB_ACTIVITY=on|off.
    if (process.env.AB_WATCH)
      await page.evaluate((k) => {
        const g = window.__genesis.game;
        const s = g.state;
        const st = s.states.find((x) => x.id === g.player);
        const home = s.bodies.find((x) => x.id === s.homeBodyId);
        for (const b of s.bodies) if (b.kind !== 'star' && b.id !== home.id) st.sky[b.id] = { level: 3, progress: 0 };
        for (const sec of home.sectors) {
          if (sec.owner !== g.player) continue;
          const c = (sec.macro ?? []).find((x) => x.modules.length);
          if (!c) continue;
          c.modules.push({ id: s.nextId++, type: 'observatory', tier: 's', units: k, seed: 1, fits: ['telescope', 'wideCam', 'spectrograph', 'infrared', 'radar', 'array'] });
          sec.buildings.observatory = (sec.buildings.observatory ?? 0) + k;
        }
        const foe = s.states.find((x) => x.id !== st.id);
        if (s.schema >= 29 && foe) st.sites = { [home.id]: home.sectors.filter((x) => x.owner !== g.player).slice(0, 60).map((x) => ({ sector: x.index, slot: 0, width: 1, family: 'mine', owner: foe.id, tick: 0 })) };
      }, Number(process.env.AB_WATCH));
    if (process.env.AB_ACTIVITY) await page.evaluate((on) => { window.__genesis.game.settings.activity = on; }, process.env.AB_ACTIVITY === 'on');
    if (REPLAY) { await replayPrepare(page, SC.t1); pages.push({ page, cdp, label: b.label }); continue; }
    if (PROBES && SC.pregame) await page.evaluate((speed) => window.__genesis.game.setSpeed(speed), SC.pregame.speed);
    await page.waitForFunction(() => window.__genesis?.game, null, { timeout: 60000 });
    await page.evaluate(() => { window.__frames = 0; window.__ft = []; let last = performance.now(); const f = (t) => { window.__frames++; window.__ft.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await page.waitForFunction((t) => window.__genesis.game.state.tick >= t, SC.t1, { timeout: 300000, polling: 50 });
    const a = await page.evaluate(() => { const g = window.__genesis.game; window.__frames = 0; window.__ft = []; g.perf.reset(); const art = g.art?.stats; return { tick: g.state.tick, impacts: g.state.impacts.length, t: performance.now(), genMs: art ? art.genMs : 0, genPx: art ? art.generatedPx : 0 }; });
    await page.waitForFunction((t) => window.__genesis.game.state.tick >= t, SC.t2, { timeout: 600000, polling: 50 });
    const z = await page.evaluate(([T1, T2]) => { const g = window.__genesis.game; const ft = window.__ft.slice(1).sort((x, y) => x - y); const art = g.art?.stats; return { win: g.state.impacts.filter((i) => i.tick >= T1 && i.tick < T2).length, tick: g.state.tick, impacts: g.state.impacts.length, t: performance.now(), frames: window.__frames, p50: ft[Math.floor(ft.length * 0.5)], p95: ft[Math.floor(ft.length * 0.95)], max: ft[ft.length - 1], render: g.perf.report().renderMs, genMs: art ? art.genMs : 0, genPx: art ? art.generatedPx : 0, quality: g.art?.quality, dropped: g.clock.droppedTicks, tickMs: g.perf.report().tickMs, pop: g.state.bodies.reduce((p, b) => p + b.sectors.reduce((q, x) => q + (x.owner === g.player ? x.population : 0), 0), 0), bio: g.lastRenderStats ? { flora: g.lastRenderStats.flora, creatures: g.lastRenderStats.creatures, weather: g.lastRenderStats.weather ?? null, buildingGroups: g.lastRenderStats.buildingGroups, archForms: g.lastRenderStats.archForms ?? null, vehicleModels: g.lastRenderStats.vehicleModels ?? null, vehicles: g.state.units.filter((u) => u.kind === 'vehicle').length, vehKm: g.state.units.reduce((k, u) => k + (u.vehicle?.km ?? 0), 0) } : null }; }, [SC.t1, SC.t2]);
    const secs = (z.t - a.t) / 1000;
    const r = { build: b.label, rep, probes: PROBES, ticks: [a.tick, z.tick], impactsInWindow: z.impacts - a.impacts, impactsT1T2: z.win, secs: +secs.toFixed(2), fps: +(z.frames / secs).toFixed(1), frameP50: +z.p50.toFixed(1), frameP95: +z.p95.toFixed(1), frameMax: +z.max.toFixed(0), renderMean: +z.render.mean.toFixed(2), renderP95: +z.render.p95.toFixed(2), genMsWindow: +(z.genMs - a.genMs).toFixed(0), genMpxWindow: +((z.genPx - a.genPx) / 1e6).toFixed(2), quality: z.quality, dropped: z.dropped, tickMean: +z.tickMs.mean.toFixed(3), tickP50: +(z.tickMs.p50 ?? 0).toFixed(3), tickP95: +(z.tickMs.p95 ?? 0).toFixed(3), pop: z.pop, bio: z.bio };
    // What is still held after a collection (MB).
    await cdp.send('HeapProfiler.collectGarbage');
    r.heapMb = +((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6).toFixed(1);
    console.log(JSON.stringify(r));
    out.push(r);
    // Optional visual check of what was measured: AB_SHOT=<path prefix> saves the first repetition's last frame.
    if (process.env.AB_SHOT && rep === 0) await page.screenshot({ path: `${process.env.AB_SHOT}-${scName}-${b.label}.png` });
    await ctx.close();
  }
}
if (REPLAY) {
  const all = Object.fromEntries(pages.map((p) => [p.label, { js: [], full: [], ticks: [] }]));
  // ASTEROİT-1.1: the first block meets empty sprite and texture caches (cold); the measured blocks after it are warm.
  for (const p of pages) p.cold = (await replayBlock(p.page, FRAMES)).ms.map((x) => x[1]);
  for (let k = 0; k < REPLAY; k++)
    for (const p of k % 2 ? [...pages].reverse() : pages) {
      const r = await replayBlock(p.page, FRAMES);
      p.last = r;
      all[p.label].js.push(...r.ms.map((x) => x[0]));
      all[p.label].full.push(...r.ms.map((x) => x[1]));
      all[p.label].ticks.push(...r.ticks);
    }
  const q = (v, k) => { const s = [...v].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(3); };
  for (const p of pages) {
    const v = all[p.label];
    console.log(JSON.stringify({ build: p.label, scene: scName, frames: v.full.length, jsP50: q(v.js, 0.5), jsP95: q(v.js, 0.95), p50: q(v.full, 0.5), p95: q(v.full, 0.95), p99: q(v.full, 0.99), max: q(v.full, 1), coldFirst: +p.cold[0].toFixed(3), coldMax: q(p.cold, 1), coldP95: q(p.cold, 0.95), tickP50: q(v.ticks, 0.5), tickP95: q(v.ticks, 0.95), tickP99: q(v.ticks, 0.99), tickMax: q(v.ticks, 1), mean: +(v.full.reduce((x, y) => x + y, 0) / v.full.length).toFixed(3), tick: p.last.tick, stats: p.last.stats }));
    if (process.env.AB_PROFILE) {
      await p.cdp.send('Profiler.enable');
      await p.cdp.send('Profiler.setSamplingInterval', { interval: 200 });
      await p.cdp.send('Profiler.start');
      await replayBlock(p.page, FRAMES * 4);
      const { profile } = await p.cdp.send('Profiler.stop');
      await writeFile(`${process.env.AB_PROFILE}-${scName}-${p.label}.json`, JSON.stringify(profile));
    }
    if (process.env.AB_SHOT) await p.page.screenshot({ path: `${process.env.AB_SHOT}-${scName}-${p.label}.png` });
  }
  await browser.close();
  servers.forEach((s) => s.close());
  process.exit(0);
}
await browser.close();
servers.forEach((s) => s.close());
await writeFile(`e2e/results/ab-${scName}.json`, JSON.stringify(out, null, 2));
