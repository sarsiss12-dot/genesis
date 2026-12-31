import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser=await chromium.launch({executablePath:process.env.Q1_CHROMIUM});
const bases={
  old:process.env.Q1_BASE_URL??'http://127.0.0.1:4194/',
  next:process.env.Q1_URL??'http://127.0.0.1:4195/',
};
const slot='genesis.save.quick';
const output={revision:process.env.Q1_REV};
const state=()=>{const g=window.__genesis.game;return {hash:g.session.hash(),tick:g.state.tick,schema:g.state.schema,seed:g.state.config.seed,orderCount:g.session.log.length};};
try {
  const old=await browser.newPage();
  await old.goto(new URL('?speed=0',bases.old).href);
  await old.locator('#menu [data-role="new"]').click();
  await old.locator('#pregame [data-tab="world"]').click();
  const field=old.locator('#pregame [aria-label="Tohum"]');
  await field.fill('k1-flow');
  await field.press('Enter');
  await old.locator('#pregame [data-role="start"]').click();
  await old.waitForFunction(()=>window.__genesis?.game?.lastRenderStats);
  await old.evaluate(()=>{const g=window.__genesis.game;for(let i=0;i<60;i++)g.handleEvents(g.session.tick(),performance.now());});
  await old.keyboard.press('s');
  const saved=await old.evaluate(slot=>localStorage.getItem(slot),slot);
  assert(saved);
  output.written=await old.evaluate(state);
  assert.equal(output.written.schema,32);
  await old.close();
  const open=async text=>{
    const p=await browser.newPage({viewport:{width:640,height:360},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await p.addInitScript(({slot,text})=>localStorage.setItem(slot,text),{slot,text});
    await p.goto(new URL('?speed=0',bases.next).href);
    await p.getByRole('button',{name:/Devam Et/}).tap();
    await p.waitForFunction(()=>window.__genesis?.game?.lastRenderStats);
    assert.equal(await p.locator('[data-role="first-decision"]').count(),0);
    return p;
  };
  const modern=await open(saved);
  output.loaded=await modern.evaluate(state);
  assert.deepEqual(output.loaded,output.written);
  await modern.close();
  const legacy=await readFile(new URL('../../tests/fixtures/save-v31-kol1-settlement.json',import.meta.url),'utf8');
  const migrated=await open(legacy);
  output.migrated=await migrated.evaluate(state);
  assert.equal(output.migrated.schema,32);
  assert(output.migrated.tick>0);
  await migrated.close();
} finally {
  await writeFile(new URL('save.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
  await browser.close();
}
