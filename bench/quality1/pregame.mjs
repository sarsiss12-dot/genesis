import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseline = process.argv.includes('--baseline');
const output = new URL('../../docs/screenshots/GENESIS-QUALITY-1/' + (baseline ? 'before' : 'after') + '/', import.meta.url);
const url = process.env.Q1_URL ?? 'http://127.0.0.1:' + (baseline ? 4194 : 4195) + '/';
const browser = await chromium.launch({ executablePath: process.env.Q1_CHROMIUM });
const cases = [
  { seed:'k1-flow', width:863, population:50000 },
  { seed:'k1-sea', width:640, population:3000, sea:true, bio:true },
  { seed:'s11', width:1280, population:500000 },
  { seed:'s11', width:640, population:50000, amphibious:true },
  { seed:'pg-e2e', width:863, population:3000, sea:true, bio:true, challenge:true },
];
const read = () => {
  const w = window.__genesisPregame.preview.world;
  const player = w.states[0];
  const b = w.bodies.find(x=>x.id===w.homeBodyId);
  const c = player.life.colonies.find(x=>x.bodyId===b.id);
  const num = n=>n.toLocaleString('tr-TR');
  return {
    profile:document.querySelector('[data-role="start-profile"]')?.innerText,
    pop:document.querySelector('[data-role="start-population"]')?.innerText,
    stock:document.querySelector('[data-role="start-stock"]')?.innerText,
    workforce:document.querySelector('[data-role="start-workers"]')?.innerText,
    power:document.querySelector('[data-role="start-power"]')?.innerText,
    actualPop:num(b.sectors.filter(q=>q.owner===player.id).reduce((sum,q)=>sum+q.population,0)),
    actualFood:num(c.food),actualLiquid:num(c.liquid),habitat:w.species[0].design.habitat, seed:w.config.seed,state:w,
  };
};
const golden = [];
try {
  for (const spec of cases) {
    const {seed,width,population,sea,bio,amphibious,challenge} = spec;
    const p = await browser.newPage({ viewport:{width,height:width===1280?720:360},isMobile:width<1280,hasTouch:true,deviceScaleFactor:width<1280?2:1 });
    const log={...spec,console:[]};
    golden.push(log);
    p.on('pageerror', e=>log.console.push(e.message));
    const tap = locator=>p.locator(locator).tap();
    const field = async (name,value)=>{
      const f=p.locator('#pregame [aria-label="' + name + '"]');
      await f.fill(String(value));
      await f.press('Enter');
    };
    await p.goto(new URL('?speed=0',url).href);
    await tap('#menu [data-role="new"]');
    if (sea) {
      await p.getByRole('group',{name:'Biyokimya'}).getByRole('button',{name:/^Bor\s/}).tap();
      await p.getByRole('group',{name:'Çözücü (yaşam sıvısı)'}).getByRole('button',{name:/^Amonyak/}).tap();
      await p.getByRole('button',{name:/^Sucul/}).first().tap();
    } else if (amphibious) await p.getByRole('button',{name:/^Amfibik/}).first().tap();
    await tap('#pregame [data-tab="world"]');
    if (bio) await p.getByRole('group',{name:'Üretim ve mimari'}).getByRole('button',{name:'Biyo-organik'}).tap();
    await field('Tohum',seed);
    await field('Başlangıç nüfusu',population);
    await p.waitForFunction(({seed,population})=>{
      const w=window.__genesisPregame.preview.world;
      return w?.config.seed===seed && w.config.startPopulation===population;
    },spec);
    const shot='pregame-' + (challenge?'challenge':amphibious?'amphibious':seed) + '.png';
    if (challenge) {
      await tap('#pregame [data-id="random"]');
      await p.waitForFunction(()=>window.__genesisPregame.preview.world?.config.homeworld==='random');
      assert.equal(await p.locator('#pregame [data-role="blocking"]').count(),0);
      log.randomCompatible = true;
      await tap('#pregame [data-id="challenge"]');
      await p.locator('#pregame [data-role="blocking"]').first().waitFor();
      await p.locator('#pregame [data-role="start"]:enabled').waitFor();
      await p.screenshot({path:new URL('pregame-incompatible.png',output).pathname,scale:'css'});
    }
    await p.screenshot({path:new URL(shot,output).pathname,scale:'css'});
    const {state,...summary}=await p.evaluate(read);
    log.summary=summary;
    if(!baseline) {
      assert(summary.profile.includes(bio?'Biyo-organik':'Mekanik'));
      assert(summary.pop.startsWith(summary.actualPop));
      assert(summary.stock.startsWith(summary.actualFood));
      assert(summary.stock.includes(summary.actualLiquid + ' t'));
      assert(summary.workforce && summary.power);
    }
    if (challenge) {
      await tap('#pregame [data-role="start"]');
      assert(await p.locator('#pregame').isVisible());
      assert.match(await p.locator('#pregame [data-role="start"]').innerText(), /Yine de/);
      log.challengeConfirmed = true;
    } else {
      await tap('#pregame [data-role="back"]');
      await tap('#menu [data-role="new"]');
      assert.equal(await p.locator('#pregame [aria-label="Tohum"]').inputValue(), seed);
      log.returned = true;
    }
    await tap('#pregame [data-role="start"]');
    await p.waitForFunction(()=>window.__genesis?.game?.lastRenderStats);
    const actual=await p.evaluate(()=>window.__genesis.game.state);
    assert.deepEqual(actual,state);
    log.exactWorld = true;
    log.tick = actual.tick;
    assert.deepEqual(log.console,[]);
    await p.close();
  }
} finally {
  await writeFile(new URL(baseline?'baseline/pregame.json':'pregame.json',import.meta.url),
    JSON.stringify({ revision:process.env.Q1_REV,chromium:browser.version(),cases:golden },null,2)+'\n');
  await browser.close();
}
