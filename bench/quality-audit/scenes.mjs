import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url=process.env.AUDIT_URL ?? 'http://127.0.0.1:4193/';
const root=new URL('../../docs/screenshots/GENESIS-QUALITY-AUDIT/raw/',import.meta.url);
const browser=await chromium.launch({executablePath:process.env.AUDIT_CHROMIUM});
const cases=[];
await mkdir(root,{recursive:true});

async function open(width, id, sea=false, choice=null) {
  const ctx=await browser.newContext({viewport:{width,height:360},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  await ctx.addInitScript(()=>localStorage.setItem('genesis.view',JSON.stringify({quality:'high',dprCap:2})));
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('?speed=0',url).href);
  await page.locator('#menu [data-role="new"]').tap();
  if(choice) await page.getByRole('group',{name:'Biyokimya'}).getByRole('button',{name:choice}).tap();
  if(sea) await page.getByRole('button',{name:/Sucul/}).first().tap();
  await page.locator('#pregame button[data-tab="world"]').tap();
  const seed=page.locator('#pregame [aria-label="Tohum"]');
  await seed.fill(sea?'k1-sea':'ag02-land');
  await seed.press('Enter');
  await page.locator('#pregame [data-role="start"]').tap();
  await page.waitForFunction(()=>window.__genesis?.game?.lastRenderStats);
  await page.evaluate(()=>{
    const g=window.__genesis.game;
    const frame=g.frame.bind(g);
    g.frame=()=>{g.last=60000;frame(60000);};
  });
  return {ctx,page,width,id,errors};
}

async function arrange(h, options) {
  return h.page.evaluate(({dense=false,base=null,craft='mechanical',count=0,mark=null,night=false,foreign=false})=>{
    const g=window.__genesis.game;
    const s=g.state;
    const b=s.bodies.find(b=>b.id===s.homeBodyId);
    const centre=b.sectors.find(q=>q.centre && q.owner===g.player);
    const sectors=b.sectors.length;
    const ringDistance=i=>Math.min((i-centre.index+sectors)%sectors,(centre.index-i+sectors)%sectors);
    const own=b.sectors.filter(q=>q.owner===g.player).sort((a,b)=>ringDistance(a.index)-ringDistance(b.index));
    const types=[
      ['mine',['mine','mine','mine','mine','mine']],
      ['science',['observatory','biolab','observatory','techlab','observatory']],
      ['industry',['refinery','workshop','refinery','workshop','refinery']],
      ['energy',['solar','battery','geothermal','solar','battery']],
      ['logistics',['storage','storage','storage','storage','storage']],
      ['food',['farm','farm','pump','ranch','tank']],
      ['life',['housing','admin','housing','housing','housing']],
    ];
    if(dense || base || count) {
      for(const [j,q] of (dense?own:[centre]).entries()) {
        const original=q.macro?.find(c=>c.art)?.art ?? centre.macro.find(c=>c.art).art;
        const art=base?{style:base==='boron'?'fiber':base==='silicon'?'strata':'shell',base,
          mark:mark??original.mark,...(craft==='organic'?{craft:'organic'}:{})}:original;
        q.buildings={};
        const specs=count?[['logistics',Array(count).fill('storage')]]
          :dense?[types[j%types.length],types[(j+1)%types.length],types[(j+3)%types.length]]
          :[types[0],types[1],types[2]];
        q.macro=specs.map(([family,list],slot)=>({
          id:s.nextId++,family,width:count?3:1,slot,seed:101+slot,art,
          modules:list.map((type,k)=>{
            q.buildings[type]=(q.buildings[type]??0)+1;
            return {id:s.nextId++,type,seed:4+k,tier:'s',units:1,...(dense&&(k===2||j===6)?{off:true}:{})};
          }),
        }));
        if(dense && j===0) q.buildings.pylon=1;
      }
    }
    if(night||base&& !foreign) {
      const angle=(b.orbit?.phase0??0)+(b.orbit?.apsis??0)+0.5-(centre.index+0.5)/sectors+(night?0.5:0);
      b.rotation0=((angle%1)+1)%1;
    }
    return {centre:centre.index,n:sectors,climate:b.climate,seed:s.config.seed,inventory:own.map(q=>({
      sector:q.index, complexes:q.macro?.map(c=>({id:c.id,width:c.width,art:c.art,modules:c.modules.map(m=>[m.type,m.units,!!m.off])})),
      powerLines:q.buildings.pylon??0, buildings:q.buildings, underground:q.undergroundBuildings, camp:!!q.camp,claim:!!q.outpost,
    }))};
  },options);
}
async function shot(h, name, opt) {
  const result=await h.page.evaluate(({share,hud,activity,layer,selected})=>{
    const G=window.__genesis;
    const g=G.game;
    const b=g.state.bodies.find(b=>b.id===g.state.homeBodyId);
    const sec=b.sectors.find(q=>q.centre&&q.owner===g.player).index;
    g.settings.hudScale=hud;
    if(g.settings.activity!==activity) document.querySelector('[data-role="activity"]').click();
    g.applyHudSettings();
    g.hudTimer=-Infinity;
    g.viewLayer=layer??'surface';
    g.selection=null;
    g.focusSurface(b.id,sec,share,50);
    if(selected) g.selection={kind:'sector',bodyId:b.id,index:sec};
    const raf=window.requestAnimationFrame;
    window.requestAnimationFrame=()=>0;
    const boxes=[];
    const orig=g.ctx.fillRect;
    const text=[];
    const oldText=g.ctx.fillText;
    try {
      g.frame(60000);
      g.art.pump(Infinity);
      g.ctx.fillRect=function(x,y,w,h) {
        if(this.fillStyle.replace(/\s/g,'')==='rgba(14,12,10,0.8)' && (h===28||h===16)) boxes.push([x,y,w,h].map(v=>Math.round(v*10)/10));
        return orig.call(this,x,y,w,h);
      };
      g.ctx.fillText=function(t,x,y,w) {
        if(this.fillStyle==='#efe7d7'||this.fillStyle==='#d9cbb0') text.push([t,Math.round(x),Math.round(y)]);
        return w===undefined?oldText.call(this,t,x,y):oldText.call(this,t,x,y,w);
      };
      g.frame(60000);
    } finally {g.ctx.fillRect=orig;g.ctx.fillText=oldText;window.requestAnimationFrame=raf;}
    return {
      tick:g.state.tick,seed:G.config.seed,viewport:[innerWidth,innerHeight,devicePixelRatio],
      camera:{x:g.camera.cx,y:g.camera.cy,z:g.camera.zoom,rotation:g.camera.rot,radius:G.homeScreen().r},
      hud:g.settings.hudScale,activity:g.settings.activity,layer:g.viewLayer,selected:!!selected,
      stats:g.lastRenderStats,boxes,text,queued:g.art.stats.queued,climate:b.climate,rotation:b.rotation0,
    };
  },opt);
  await h.page.screenshot({path:new URL(name+'.png',root).pathname,scale:'css'});
  cases.push({name,fixture:h.id!=='sparse',...result});
  console.log(name,result.stats.activityLabels??0,result.stats.activityHidden??{});
}

const inventories={};
try {
  for(const width of [640,863]) {
    for(const mode of ['sparse','dense']) {
      const h=await open(width,mode);
      inventories[mode+'-'+width]=await arrange(h,{dense:mode==='dense'});
      for(const hud of [70,100,120]) for(const [lod,share] of [['near',0.65],['mid',0.22],['far',0.025]]) {
        for(const activity of [false,true]) await shot(h,[mode,width,hud,lod,activity?'on':'off'].join('-'),{hud,share,activity});
      }
      if(mode==='dense'&&width===863) {
        for(const layer of ['underground','orbit']) await shot(h,'dense-'+layer,{hud:100,share:0.3,activity:true,layer});
        await shot(h,'dense-selected-far',{hud:100,share:0.025,activity:true,selected:true});
      }
      assert.deepEqual(h.errors,[]);
      await h.ctx.close();
    }
  }
  const h=await open(863,'art');
  for(const base of ['carbon','silicon','boron','carbonSilicon']) for(const craft of ['mechanical','organic']) {
    await arrange(h,{base,craft,mark:(58<<16)+180});
    await shot(h,['art',base,craft].join('-'),{hud:100,share:0.74,activity:false});
  }
  for(const count of [1,3,5,10,15]) {
    await arrange(h,{base:'carbonSilicon',count,mark:(58<<16)+180});
    await shot(h,'growth-'+String(count),{hud:100,share:0.74,activity:false});
  }
  for(const [label,mark,night] of [['axial',(14<<16)+180,false],['radial',(59<<16)+473,false],['night',(14<<16)+180,true]]) {
    await arrange(h,{base:'carbon',mark,night});
    await shot(h,'art-'+label,{hud:100,share:0.74,activity:false});
  }
  assert.deepEqual(h.errors,[]);
  await h.ctx.close();
  for(const [id,choice] of [['silicon',/^Silisyum/],['boron',/^Bor\s/],['hybrid',/^Karbon-silisyum/]]) {
    const nat=await open(863,'sparse',false,choice);
    await shot(nat,'native-'+id,{hud:100,share:0.37,activity:false});
    assert.deepEqual(nat.errors,[]);
    await nat.ctx.close();
  }
  const sea=await open(640,'foreign',true);
  await arrange(sea,{base:'boron',craft:'organic',foreign:true});
  await shot(sea,'art-foreign-boron-water',{hud:70,share:0.63,activity:false});
  assert.deepEqual(sea.errors,[]);
  await sea.ctx.close();
} finally {
  await writeFile(new URL('scenes.json',import.meta.url),JSON.stringify({revision:process.env.AUDIT_REV,chromium:browser.version(),inventories,cases},null,2)+'\n');
  await browser.close();
}
const matrix=cases.filter(s=>/^(sparse|dense)-\d/.test(s.name));
assert.equal(matrix.length,72);
for(let i=0;i<matrix.length;i+=2) {
  assert.deepEqual(matrix[i].camera,matrix[i+1].camera);
  assert.equal(matrix[i].tick,matrix[i+1].tick);
}
