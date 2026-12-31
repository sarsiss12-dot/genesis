import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.argv.includes('--baseline');
const paced = process.argv.includes('--paced');
const guided = process.argv.includes('--guided');
const cancel = process.argv.includes('--cancel');
const shortage = process.argv.includes('--shortage');
const doubleTap = process.argv.includes('--double');
const seaFinish = process.argv.includes('--sea-finish');
const tech = process.argv.includes('--tech');
const name = shortage ? 'fixture-shortage' : doubleTap ? 'double' : cancel ? 'cancel' : guided ? 'guided' : paced ? 'paced' : seaFinish ? 'sea-finish' : tech ? 'tech-return' : 'early';
const root = new URL('../../docs/screenshots/GENESIS-QUALITY-1/' + (base?'before':'after') + '/', import.meta.url);
const origin = process.env.Q1_URL ?? 'http://127.0.0.1:' + (base?4194:4195) + '/';
const browser = await chromium.launch({ executablePath: process.env.Q1_CHROMIUM });
const started = performance.now();
const cases = [
  {seed:'k1-flow', width:863, population:50000},
  {seed:'k1-sea', width:640, population:3000, sea:true},
  {seed:'s11', width:1280, population:500000},
];
const results = [];

async function enter(p, log) {
  const tap = async (selector, label=selector) => {
    const l=typeof selector==='string'?p.locator(selector).first():selector;
    log.attempts++;
    await l.tap();
    log.taps++;
    log.actions.push([label, Math.round(performance.now()-log.start)]);
  };
  const fill = async (name,value)=>{
    const f=p.locator('#pregame [aria-label="' + name + '"]');
    await f.fill(String(value));
    await f.press('Enter');
    log.actions.push([name+'='+value,Math.round(performance.now()-log.start)]);
  };
  await p.goto(new URL('?speed=0',origin).href);
  await tap('#menu [data-role="new"]','Yeni Oyun');
  if(log.sea) {
    await tap(p.getByRole('group',{name:'Biyokimya'}).getByRole('button',{name:/^Bor\s/}),'Bor');
    await tap(p.getByRole('group',{name:'Çözücü (yaşam sıvısı)'}).getByRole('button',{name:/^Amonyak/}),'Amonyak');
    await tap(p.getByRole('button',{name:/^Sucul/}).first(),'Sucul');
  }
  await tap('#pregame button[data-tab="world"]','Gezegen');
  if(log.sea) await tap(p.getByRole('group',{name:'Üretim ve mimari'}).getByRole('button',{name:'Biyo-organik'}),'Biyo-organik');
  await fill('Tohum',log.seed);
  await fill('Başlangıç nüfusu',log.population);
  await tap('#pregame [data-role="start"]','Başlat');
  await p.waitForFunction(()=>window.__genesis?.game?.lastRenderStats);
  return tap;
}

async function inspect(p,log,stage,shot=true) {
  const data=await p.evaluate(()=>{
    const g=window.__genesis.game;
    const s=g.state;
    const me=s.states.find(q=>q.id===g.player);
    const c=me.life.colonies[0];
    const home=s.bodies.find(q=>q.id===c.bodyId);
    const panel=[...document.querySelectorAll('#card,#economy-panel,#module-panel,#life-panel')]
      .filter(q=>q.getClientRects().length && getComputedStyle(q).visibility==='visible');
    return { tick:s.tick, speed:g.clock.speed, hash:g.session.hash(), player:g.player, selection:g.selection,
      map:[g.camera.cx,g.camera.cy,g.camera.zoom,g.viewLayer], stocks:c.stock, workers:c.jobs, tech:me.research.done,
      orders:c.orders.map(o=>({id:o.id,sector:o.sector,complex:o.complex,after:o.after,type:o.kind,building:o.building,done:o.done,work:o.work,cost:o.cost,held:o.held,wait:o.wait})),
      mines:home.sectors.filter(q=>q.owner===me.id && q.buildings.mine).map(q=>[q.index,q.buildings.mine]),
      commands:g.session.log.map(x=>x.env.cmd), panels:panel.map(q=>({id:q.id,scroll:[q.clientHeight,q.scrollHeight,q.scrollTop],
        scroller:[...q.querySelectorAll('.ep-pane')].map(e=>[e.clientHeight,e.scrollHeight,e.scrollTop])})),
      prompt:document.querySelector('[data-role="q1-review-reason"]')?.innerText,
      status:document.querySelector('[data-role="q1-follow"]')?.innerText,
    };
  });
  const entry={stage,atMs:Math.round(performance.now()-log.start),taps:log.taps,attempts:log.attempts,...data};
  log.steps.push(entry);
  if (shot) {
    entry.image=name+'-'+log.seed+'-'+stage+'.png';
    await p.screenshot({path:new URL(entry.image,root).pathname,scale:'css'});
  }
  console.log(log.seed,stage,data.tick,data.orders.length,data.hash);
  return entry;
}

async function normalTicks(p,n) {
  await p.evaluate(n=>{
    const g=window.__genesis.game;
    // A real frame would give every tick in its batch the same frame timestamp.
    const frameTime = g.last < 0 ? performance.now() : g.last;
    for(let i=0;i<n;i++) g.handleEvents(g.session.tick(),frameTime);
    g.hudUi.renderCard();
    g.economyPanel.update(true);
  },n);
}

async function mine(p,tap,log) {
  const pt=await p.evaluate(()=>{
    const G=window.__genesis;
    const g=G.game;
    const b=g.state.bodies.find(q=>q.id===g.state.homeBodyId);
    const owned=b.sectors.filter(q=>q.owner===g.player && G.freeSlots(b.id,q.index)>0);
    const tile=owned.find(q=>q.buildings.mine)??owned[0];
    g.focusSurface(b.id,tile.index,.38,51);
    g.unlock();
    const xy=G.groundScreen(b.id,tile.index,.9,-13);
    g.camera.pan(innerWidth*.40-xy.x,185-xy.y);
    return G.groundScreen(b.id,tile.index,.9,-13);
  });
  log.actions.push(['Kamera odağı (sürücü)',Math.round(performance.now()-log.start)]);
  log.attempts++;
  await p.touchscreen.tap(pt.x,pt.y);
  log.taps++;
  await tap('#card [data-role="tp-build"]:not([disabled])','İnşa');
  await tap('#card [data-role="tp-family"][data-family="mine"]','Maden');
  await inspect(p,log,'preview');
  await tap('#card [data-role="tp-confirm"]','Onayla');
  await normalTicks(p,1);
  const order=(await inspect(p,log,'ordered')).orders.find(o=>o.building==='mine');
  assert(order);
  return order;
}

try {
  for (const spec of (seaFinish?cases.filter(c=>c.sea):paced||cancel||shortage||doubleTap||tech?cases.slice(0,1):cases)) {
    const {width}=spec;
    const log={...spec,fixture:shortage,doubleTap,start:performance.now(),taps:0,attempts:0,actions:[],steps:[],errors:[]};
    const p=await browser.newPage({viewport:{width,height:width===1280?720:360},isMobile:width<1280,deviceScaleFactor:width<1280?2:1,hasTouch:true});
    p.setDefaultTimeout(9000);
    p.on('pageerror',err=>log.errors.push({ message:err.message, stack:err.stack, stage:log.steps.at(-1)?.stage??'enter' }));
    results.push(log);
    const tap=await enter(p,log);
    await inspect(p,log,'entry');
    if (tech) {
      await tap('[data-role="first-decision"]','İlk karar önerisini aç');
      await tap('#economy-panel [data-role="ep-show-locked"]','Yapılamayanları göster');
      const economy=p.locator('#economy-panel');
      const blocked=economy.locator('button[data-building][aria-label*="araştırma gerekli:"]').first();
      const building=await blocked.getAttribute('data-building');
      await tap(blocked,'Araştırma gerektiren yapıyı seç');
      const link=economy.locator('[data-role="ep-preview"] [data-role="tech-link"]').first();
      const node=await link.getAttribute('data-tech');
      const reason=economy.locator('[data-role="ep-preview-reason"]');
      const why=await reason.innerText();
      assert(await economy.locator('[data-role="ep-order"]').isDisabled());
      const locked=await inspect(p,log,'locked');
      await tap(link,'Kilitli teknolojiyi gör');
      assert.equal(await p.evaluate(()=>window.__genesis.game.hudUi.researchUi.open),node);
      await inspect(p,log,'technology');
      await tap('[data-role="rp-back"]','Aynı inşa önizlemesine dön');
      assert.equal(await reason.innerText(),why);
      assert(await economy.locator('[data-role="ep-order"]').isDisabled());
      const returned=await inspect(p,log,'returned');
      assert.equal(returned.hash,locked.hash);
      assert.deepEqual(returned.commands,[]);
      log.lock={building,node,reason:why};
    } else if (guided) {
      await tap('[data-role="first-decision"]','İlk karar önerisini aç');
      const preview=await inspect(p,log,'preview');
      assert(preview.prompt && !preview.orders.length);
      const go=p.locator('#economy-panel [data-role="ep-order"]').first();
      if (shortage) {
        const previous=await p.evaluate(()=>{
          const g=window.__genesis.game;
          const col=g.state.states.find(s=>s.id===g.player).life.colonies[0];
          const snapshot={iron:col.stock.iron,stores:col.stores.map(s=>s.stock.iron)};
          delete col.stock.iron;
          for (const s of col.stores) delete s.stock.iron;
          g.economyPanel.update(true);
          return snapshot;
        });
        await inspect(p,log,'shortage');
        assert(await go.isDisabled());
        assert.match(await p.locator('[data-role="ep-preview-reason"]').innerText(), /malzeme|depo/i);
        const pane=p.locator('#economy-panel .ep-pane');
        const scroll=await pane.evaluate(e=>e.scrollTop);
        await tap('#economy-panel [data-role="ep-cost"] button[data-mat="iron"]','Eksik demiri aç');
        await inspect(p,log,'material');
        await tap('#economy-panel [data-role="mat-back"]','Aynı önizlemeye dön');
        assert(Math.abs(scroll-await pane.evaluate(e=>e.scrollTop))<=2);
        assert(await go.isDisabled());
        await p.evaluate(previous=>{
          const g=window.__genesis.game;
          const col=g.state.states.find(s=>s.id===g.player).life.colonies[0];
          col.stock.iron=previous.iron;
          col.stores.forEach((s,i)=>{ if(previous.stores[i]!==undefined) s.stock.iron=previous.stores[i]; });
          g.economyPanel.update(true);
        },previous);
        assert(await go.isEnabled());
        const solved=await inspect(p,log,'restored');
        assert.deepEqual(solved.commands,[]);
        assert.deepEqual(solved.orders,[]);
      } else if(await go.count() && await go.isEnabled()) {
        if (doubleTap) {
          await go.scrollIntoViewIfNeeded();
          const point=await go.boundingBox();
          assert(point);
          const x=point.x+point.width/2, y=point.y+point.height/2;
          log.confirmHits=[];
          for (let i=0;i<2;i++) {
            log.confirmHits.push(await p.evaluate(({x,y})=>{
              const hit=document.elementFromPoint(x,y);
              const button=hit?.closest('button');
              return {x,y,surface:hit?.closest('#economy-panel,#card,#life-panel')?.id,role:button?.dataset.role,label:button?.getAttribute('aria-label'),text:button?.textContent,disabled:button?.disabled};
            },{x,y}));
            log.attempts++;
            await p.touchscreen.tap(x,y);
            log.taps++;
            log.actions.push(['Aynı onay noktasına dokunuş '+(i+1),Math.round(performance.now()-log.start)]);
          }
          assert.deepEqual(log.confirmHits.map(h=>[h.surface,h.role,h.disabled]),[
            ['economy-panel','ep-order',false],['economy-panel','ep-order',true],
          ]);
          const afterTap=await inspect(p,log,'confirmed');
          assert.deepEqual(afterTap.selection,preview.selection);
        } else await tap(go,'Siparişi ver');
        await tap('[data-role="q1-track-order"]','İşi izle');
        await normalTicks(p,1);
        const ordered=await inspect(p,log,'ordered');
        assert.equal(ordered.commands.filter(c=>c.type==='build').length,1);
        assert(ordered.orders.length && ordered.status);
        const work=p.locator('[data-role="q1-follow"] [data-role="q1-order-link"]');
        if (!doubleTap && await work.isVisible()) {
          await tap(work,'İşgücünü göster');
          await p.locator('#life-panel').waitFor();
          await inspect(p,log,'work-link');
          await tap('#life-panel [data-role="q1-decision-back"]','Aynı işe dön');
          const returned=await inspect(p,log,'job-return');
          assert.equal(returned.status,ordered.status);
          assert.deepEqual(returned.commands,ordered.commands);
        }
        if (doubleTap) {
          assert.equal(ordered.orders.filter(o=>o.building===ordered.orders[0].building).length,1);
        } else if (cancel) {
          await tap('[data-role="q1-cancel"]','Bu işi iptal et');
          await normalTicks(p,1);
          const cancelled=await inspect(p,log,'cancelled');
          assert(cancelled.commands.filter(c=>c.type==='order' && c.op==='cancel').length===1);
          assert(!cancelled.orders.some(o => o.id===ordered.orders[0].id));
        } else {
          for(const n of [1800,1800,3600,7200]) {
            await normalTicks(p,n);
            const phase=await inspect(p,log,'tick-'+n+'-'+log.steps.length,false);
            if(!phase.status?.includes('İnşa tamamlandı')) continue;
            await tap('[data-role="q1-built"]','Tamamlanan yapıyı aç');
            await inspect(p,log,'finished');
            break;
          }
        }
      }
    } else {
      const order=await mine(p,tap,log);
      if (paced) {
        await p.keyboard.press('1');
        log.actions.push(['Klavye: 1× gerçek saat',Math.round(performance.now()-log.start)]);
        const at=performance.now();
        for(const minute of [0,1,5,15]) {
          await p.waitForTimeout(Math.max(0,at+minute*60000-performance.now()));
          await inspect(p,log,'minute-'+minute);
        }
        await p.keyboard.press('Space');
      } else if (seaFinish) {
        const complex=p.locator('#card [data-role="tp-complex"][data-complex="'+order.complex+'"]');
        for (let step=1;step<=16;step++) {
          await normalTicks(p,3000);
          const phase=await inspect(p,log,'tick-'+step*3000,false);
          if (phase.orders.some(o=>o.id===order.id)) continue;
          assert(phase.mines.some(([sector])=>sector===order.sector));
          if (await complex.getAttribute('aria-expanded')!=='true') await tap(complex,'Tamamlanan madeni aç');
          const card=p.locator('#card');
          log.completed={state:await card.locator('[data-role="tp-state"]').first().innerText(),
            output:await card.locator('[data-role="q1-output"]').allInnerTexts()};
          await inspect(p,log,'finished');
          break;
        }
        if (!log.completed) await inspect(p,log,'still-waiting');
      } else for (const n of [60,2880,6000]) {
        await normalTicks(p,n);
        await inspect(p,log,'tick-'+n);
      }
    }
    if (log.errors.length) console.error(log.seed,JSON.stringify(log.errors));
    await p.close();
  }
} finally {
  await writeFile(new URL((base?'baseline/':'')+name+'.json',import.meta.url),
    JSON.stringify({revision:process.env.Q1_REV,chromium:browser.version(),durationMs:Math.round(performance.now()-started),cases:results},null,2)+'\n');
  await browser.close();
}
if (results.some(r=>r.errors.length)) process.exitCode=1;
