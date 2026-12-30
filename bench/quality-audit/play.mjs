import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.env.AUDIT_URL ?? 'http://127.0.0.1:4193/';
const shots = new URL('../../docs/screenshots/GENESIS-QUALITY-AUDIT/raw/', import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.AUDIT_CHROMIUM });
const scenarios = [
  { id: 'land', seed: 'k1-flow', population: 50000, width: 863 },
  { id: 'sea', seed: 'k1-sea', population: 3000, width: 640, sea: true, chemistry: /^Bor\s/, solvent: /^Amonyak/ },
  { id: 'desk', seed: 's11', population: 500000, width: 1280 },
];
const out = { revision: process.env.AUDIT_REV, chromium: browser.version(), scenarios: [] };

async function snap(p, log, id, action) {
  await p.waitForTimeout(160);
  const name = log.id + '-' + id + '.png';
  await p.screenshot({ path: new URL(name, shots).pathname, scale: 'css' });
  const state = await p.evaluate(() => {
    const G = window.__genesis;
    const visible = e => !!e?.getClientRects().length && getComputedStyle(e).display !== 'none';
    const panels = ['pregame', 'hud', 'layers', 'module-panel', 'economy-panel', 'card', 'details']
      .map(id => document.getElementById(id)).filter(visible).map(e => {
        const b = e.getBoundingClientRect();
        return { id: e.id, rect: [b.left, b.top, b.width, b.height].map(Math.round),
          scroll: [e.clientHeight, e.scrollHeight], text: e.innerText.replace(/\s+/g, ' ').slice(0, 1100) };
      });
    if (!G?.game) return { panels };
    const g = G.game;
    const s = g.state;
    const home = s.bodies.find(b => b.id === s.homeBodyId);
    const st = s.states.find(q => q.id === g.player);
    const col = st.life.colonies[0];
    const own = home.sectors.filter(q => q.owner === g.player);
    return {
      tick: s.tick, hud: g.settings.hudScale, activity: g.settings.activity, symbols: g.settings.symbols,
      layer: g.viewLayer, radius: G.homeScreen().r, zoom: g.camera.zoom,
      selection: g.selection, stats: g.lastRenderStats, panels, climate: home.climate,
      ownTiles: own.length, population: own.reduce((n, q) => n + q.population, 0),
      buildings: own.map(q => [q.index, q.buildings, q.macro?.map(c => ({ id: c.id, width: c.width, family: c.family, n: c.modules.length }))]),
      stock: col.stock, known: st.known?.[home.id]?.length, assayed: st.assayed?.[home.id]?.length,
      projects: st.research.projects, tech: st.research.done, orders: col.orders.map(q => ({ kind: q.kind, sector: q.sector, building: q.building, done: q.done, work: q.work })),
      crisis: col.crisis ?? null, traceCount: G.traceMarks().length,
      discovery: Array.from(document.querySelectorAll('.discovery')).map(x => x.innerText).slice(0, 4),
    };
  });
  log.steps.push({ id, file: name, action, clicks: log.clicks, wallMs: Math.round(performance.now() - log.start), ...state });
  console.log(log.id, id, state.tick ?? '-');
}

async function start(p, s, log) {
  const press = async (l, label) => {
    await l.tap();
    log.clicks++;
    log.actions.push([label, Math.round(performance.now() - log.start)]);
  };
  const tab = name => p.locator('#pregame button[data-tab="' + name + '"]');
  await p.goto(new URL('?speed=0', url).href);
  await press(p.locator('#menu [data-role="new"]'), 'Yeni Oyun');
  if (s.chemistry) {
    await press(p.getByRole('group', { name: 'Biyokimya' }).getByRole('button', { name: s.chemistry }), 'Bor');
    await press(p.getByRole('group', { name: 'Çözücü (yaşam sıvısı)' }).getByRole('button', { name: s.solvent }), 'Amonyak');
  }
  if (s.sea) {
    await press(p.getByRole('button', { name: /Sucul/ }).first(), 'Sucul');
    const group = p.getByRole('group', { name: 'Üretim ve mimari' });
    for (const loc of await p.locator('#pregame button[data-tab]').all()) {
      if (await group.isVisible()) break;
      await press(loc, 'Pregame sekmesi');
    }
    await press(group.getByRole('button', { name: 'Biyo-organik' }), 'Biyo-organik');
  }
  if (s.id !== 'desk') await snap(p, log, 'pregame', 'Tür ve başlangıç özeti');
  await press(tab('world'), 'Dünya');
  for (const [label, value] of [['Tohum', s.seed], ['Başlangıç nüfusu', String(s.population)]]) {
    const f = p.getByRole('textbox', { name: label }).or(p.locator('#pregame [aria-label="' + label + '"]')).first();
    await f.fill(value);
    await f.press('Enter');
    log.actions.push([label + '=' + value, Math.round(performance.now() - log.start)]);
  }
  await snap(p, log, 'world', 'Dünya seçimi');
  await press(p.locator('#pregame [data-role="start"]'), 'Başlat');
  await p.waitForFunction(() => window.__genesis?.game?.lastRenderStats);
  return press;
}

async function focus(p, share, hud = 100) {
  await p.evaluate(({share,hud}) => {
    const g = window.__genesis.game;
    const b = g.state.bodies.find(b => b.id === g.state.homeBodyId);
    g.settings.hudScale = hud;
    g.applyHudSettings();
    g.selection = null;
    g.focusSurface(b.id, b.sectors.find(q => q.centre && q.owner === g.player).index, share, 51);
  }, {share,hud});
}
async function speedSteps(p, n) {
  return p.evaluate(n => {
    const g = window.__genesis.game;
    for (let i = 0; i < n; i++) g.handleEvents(g.session.tick(), performance.now());
    g.hudUi.cardKey = '';
    g.hudUi.renderCard();
  }, n);
}
async function early(p, s, log, press) {
  await snap(p, log, 'entry', 'Yeni oyun açıldı');
  await focus(p, 0.31);
  await snap(p, log, 'surface', 'Kurucu karoya kamera odağı');
  if (s.id === 'desk') return;
  for (const [lod, share, hud] of [['near',0.75,70],['mid',0.26,100],['far',0.055,120]]) {
    await focus(p, share, hud);
    await snap(p, log, lod + '-off', 'Faaliyet kapalı');
    await press(p.getByRole('button', { name: /Faaliyet/ }).first(), 'Faaliyet ON');
    await snap(p, log, lod + '-on', 'Faaliyet açık, aynı seed/tick/kamera');
    await press(p.getByRole('button', { name: /Faaliyet/ }).first(), 'Faaliyet OFF');
  }
  await focus(p, 0.36);
  const point = await p.evaluate(() => {
    const G = window.__genesis;
    const g = G.game;
    const b = g.state.bodies.find(q => q.id === g.state.homeBodyId);
    const own = b.sectors.filter(q => q.owner === g.player && G.freeSlots(b.id, q.index) > 0);
    const q = own.find(q => q.buildings.mine) ?? own[0];
    if (!q) return null;
    g.focusSurface(b.id, q.index, 0.38, 51);
    g.unlock();
    const pt = G.groundScreen(b.id, q.index, 0.9, -13);
    g.camera.pan(innerWidth * 0.40 - pt.x, 185 - pt.y);
    return G.groundScreen(b.id, q.index, 0.9, -13);
  });
  if (point) {
    await p.touchscreen.tap(point.x, point.y);
    log.clicks++;
    await snap(p, log, 'tile', 'Karoya gerçek dokunuş');
    const build = p.locator('#card [data-role="tp-build"]:not([disabled])').first();
    if (await build.count()) {
      await press(build, 'İnşa');
      const family = p.locator('#card [data-role="tp-family"][data-family="mine"]');
      if (await family.count()) await press(family, 'Maden ailesi');
      await snap(p, log, 'mine-plan', 'Hizmet alanı ve maden inşa önizlemesi');
      const ok = p.locator('#card [data-role="tp-confirm"]');
      if (await ok.count() && await ok.isEnabled()) {
        await press(ok, 'Onayla');
        await speedSteps(p, 1);
        await snap(p, log, 'build-order', 'Normal inşa emri');
      } else log.actions.push(['Maden onayı engellendi', log.steps.at(-1).panels]);
    }
  }
  await p.evaluate(() => {
    const g = window.__genesis.game;
    g.selection = null;
    g.hudUi.cardKey = '';
    g.hudUi.renderCard();
  });
  await press(p.locator('[data-role="economy-toggle"]'), 'Ekonomi');
  await snap(p, log, 'economy', 'İlk ekonomi ekranı');
  const close=p.locator('#economy-panel .close').first();
  if(await close.count()) {
    try {await press(close,'Ekonomiyi kapat');}
    catch(error) {
      const tapTarget=await close.evaluate(e=>{
        const b=e.getBoundingClientRect();
        const x=Math.round(b.left+b.width/2),y=Math.round(b.top+b.height/2);
        const hit=document.elementFromPoint(x,y);
        return {x,y,hit:hit?.outerHTML.slice(0,250),parent:hit?.closest('#card,#economy-panel')?.id};
      });
      log.actions.push(['Ekonomi kapatma denemesi engellendi',tapTarget,String(error).slice(0,500)]);
      await snap(p,log,'economy-obstruction','Kapatma düğmesi, asıl dokunulan panel ve engel');
      await p.keyboard.press('Escape');
      log.actions.push(['Escape ile geri dönmeyi dene']);
      if(await close.isVisible()) {
        await p.evaluate(()=>window.__genesis.game.economyPanel.close());
        log.actions.push(['Denetim sürücüsü ile paneli kapat']);
      }
    }
  }
  await p.evaluate(() => window.__genesis.game.toResearch('B_GEOLOGY'));
  await snap(p, log, 'science', 'Bilim ağacını aç (doğrudan görünüm odağı)');
  const research = p.locator('#module-panel [data-role="chain"], #module-panel [data-role="start"], #module-panel [data-role="queue"]').filter({visible:true}).first();
  if (await research.count() && await research.isEnabled()) await press(research, 'Araştırma emri');
  // These are ordinary game commands. The driver never mutates technology, stock, population or visibility.
  await p.evaluate(() => {
    const g = window.__genesis.game;
    g.submit({ issuer: g.player, cmd: { type: 'research', op: 'focus', focus: 'planet' } });
  });
  const after = [60,1440,1440];
  for (let i = 0; i < after.length; i++) {
    await speedSteps(p, after[i]);
    if (i === 1) await focus(p, 0.35);
    await snap(p, log, 'economy-time-' + String(i + 1), 'Normal simülasyonu ' + after[i] + ' tick ilerlet');
  }
}

await mkdir(shots, {recursive:true});
try {
  for (const s of scenarios.filter(q => !process.env.AUDIT_CASE || process.env.AUDIT_CASE === q.id)) {
    const context = await browser.newContext({ viewport: {width:s.width, height:s.width === 1280 ? 720 : 360},
      deviceScaleFactor:s.width === 1280 ? 1 : 2, hasTouch:true, isMobile:s.width !== 1280 });
    const p = await context.newPage();
    p.setDefaultTimeout(6500);
    const paced = process.env.AUDIT_PACED === '1';
    const log = {...s, id:paced?'paced-'+s.id:s.id, chemistry:s.chemistry?.source, solvent:s.solvent?.source, start:performance.now(), clicks:0, actions:[], steps:[], console:[]};
    p.on('pageerror', e => log.console.push(String(e.stack ?? e)));
    p.on('console', e => { if (e.type() === 'error') log.console.push(e.text()); });
    out.scenarios.push(log);
    try {
      const press=await start(p,s,log);
      await early(p,s,log,press);
      if(paced) {
        await p.evaluate(() => {
          const g=window.__genesis.game;
          g.hudUi.openModule(null);
          g.setSpeed(1);
        });
        const at=performance.now();
        await snap(p,log,'wall-00','1× gerçek süre gözlemi başlıyor');
        for(const minute of [1,5,15]) {
          await p.waitForTimeout(Math.max(0,at+minute*60000-performance.now()));
          if(minute===5) await press(p.locator('[data-role="economy-toggle"]'),'5. dakikada Ekonomi');
          if(minute===15 && await p.locator('#economy-panel .close').isVisible()) await press(p.locator('#economy-panel .close'),'15. dakikada haritaya dön');
          await snap(p,log,'wall-'+String(minute).padStart(2,'0'),'1× gözlem, duvar saati '+minute+' dk');
        }
      }
    }
    catch(e) { log.error=String(e.stack ?? e); console.error(log.id,log.error); }
    log.wallMs=Math.round(performance.now()-log.start);
    await context.close();
  }
} finally {
  const name = process.env.AUDIT_PACED === '1' ? 'play-paced.json' : process.env.AUDIT_CASE ? 'play-' + process.env.AUDIT_CASE + '.json' : 'play.json';
  await writeFile(new URL(name, import.meta.url), JSON.stringify(out,null,2)+'\n');
  await browser.close();
}
assert(out.scenarios.some(s => s.steps.some(x => x.id === 'entry')));
