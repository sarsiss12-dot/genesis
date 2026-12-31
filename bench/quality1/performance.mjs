import assert from 'node:assert/strict';
import os from 'node:os';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser=await chromium.launch({executablePath:process.env.Q1_CHROMIUM});
const baseUrl=process.env.Q1_BASE_URL ?? 'http://127.0.0.1:4194/';
const candidateUrl=process.env.Q1_URL ?? 'http://127.0.0.1:4195/';
const seconds=Number(process.env.Q1_PERF_SECONDS??10);
const smoke=process.env.Q1_PERF_SMOKE==='1';
const activityRepeat=process.argv.includes('--activity-repeat');
const layoutDiagnosis=process.argv.includes('--layout-diagnosis');
const file=new URL(smoke ? 'performance-smoke.json' : activityRepeat ? 'performance-activity-repeat.json' : layoutDiagnosis ? 'performance-layout.json' : 'performance.json',import.meta.url);
const fixedFrames=layoutDiagnosis ? 120 : 60;
const cgroupCpu=await readFile('/sys/fs/cgroup/cpu.max','utf8').then(text=>text.trim(),()=>null);
const out={base:process.env.Q1_BASE_REV,candidate:process.env.Q1_REV,chromium:browser.version(),node:process.version,
  environment:{cpus:os.availableParallelism(),processor:os.cpus()[0].model,cgroupCpu,viewport:[863,360,2],cpuThrottleLive:layoutDiagnosis?null:4,seconds:layoutDiagnosis?0:seconds,
    fixedReplayFrames:fixedFrames,seed:'perf500k',cameraRadius:2400,quality:'high'},runs:[]};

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

const q = values => {
  const a=values.toSorted((x,y)=>x-y);
  const p = x => a[Math.min(a.length-1,Math.floor(x*a.length))]??0;
  return {n:a.length,p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)};
};
async function run(version, url, kind, activity, order, dismiss=false) {
  const context=await browser.newContext({viewport:{width:863,height:360},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  try {
    await context.addInitScript(()=>localStorage.setItem('genesis.view',JSON.stringify({quality:'high',dprCap:2})));
    const p=await context.newPage();
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const cdp=await context.newCDPSession(p);
    await p.goto(new URL('?speed=0',url).href);
    await p.locator('#menu [data-role="new"]').tap();
    await p.locator('#pregame button[data-tab="world"]').tap();
    await p.locator('#pregame [aria-label="Tohum"]').fill('perf500k');
    await p.locator('#pregame [aria-label="Tohum"]').press('Enter');
    await p.locator('#pregame [aria-label="Başlangıç nüfusu"]').fill('500000');
    await p.locator('#pregame [aria-label="Başlangıç nüfusu"]').press('Enter');
    await p.locator('#pregame [data-role="start"]').tap();
    await p.waitForFunction(()=>window.__genesis?.game?.lastRenderStats);
    if(dismiss) await p.locator('[data-role="first-dismiss"]').tap();
    if(kind==='crowd') await setUp(p,200);
    if(activity) await p.locator('[data-role="activity"]').tap();
    await p.evaluate(()=>{
      const G=window.__genesis;
      const g=G.game;
      const b=g.state.bodies.find(q=>q.id===g.state.homeBodyId);
      const centre=b.sectors.find(q=>q.owner===g.player&&q.centre);
      g.focusSurface(b.id,centre.index,1/3,52);
      g.focusSurface(b.id,centre.index,(1/3)*2400/G.homeScreen().r,52);
      const raf=window.requestAnimationFrame;
      try {
        window.requestAnimationFrame=()=>0;
        for(let k=0;k<3;k++) {g.frame(performance.now());g.art.pump(Infinity);}
      } finally {window.requestAnimationFrame=raf;}
    });
    const cache=()=>p.evaluate(()=>{
      const G=window.__genesis;
      const g=G.game;
      const s=g.state;
      const home=s.bodies.find(b=>b.id===s.homeBodyId);
      const own=home.sectors.filter(q=>q.owner===g.player).flatMap(q=>q.macro??[]);
      return {tick:s.tick,complex:G.complexForm(own[0].id).sprites,flora:{...g.biota.floraCache,count:g.biota.floraCached},
        vehicle:G.vehicleSprites(),terrain:{...g.art.stats},stats:g.lastRenderStats,zoom:g.camera.zoom,radius:G.homeScreen().r,
        complexes:own.length,modules:own.reduce((n,c)=>n+c.modules.length,0),
        local:s.units.filter(u=>u.kind==='vehicle').length,space:s.units.filter(u=>u.spaceflight).length};
    });
    const initial=await cache();
    const shots=new URL('../../docs/screenshots/GENESIS-QUALITY-1/' + (version==='base'?'before':'after') + '/',import.meta.url);
    await mkdir(shots,{recursive:true});
    const image=(activityRepeat ? 'perf-repeat-' : layoutDiagnosis ? 'perf-layout-' : 'perf-') + kind + '-' + order + (activity?'-on':'-off') + '.png';
    await p.screenshot({path:new URL(image,shots).pathname,scale:'css'});
    assert.equal(initial.tick,0);
    if(kind==='crowd') {assert.equal(initial.local,200);assert.equal(initial.space,200);}
    const fixed=await p.evaluate(n=>{
      const g=window.__genesis.game;
      const raf=window.requestAnimationFrame;
      const frames=[],ticks=[];
      let now=performance.now();
      try {
        window.requestAnimationFrame=()=>0;
        for(let i=0;i<n;i++) {
          let start=performance.now();
          g.session.tick();
          ticks.push(performance.now()-start);
          start=performance.now();
          g.frame(now+=1000/60);
          g.ctx.getImageData(0,0,1,1);
          frames.push(performance.now()-start);
        }
      } finally {window.requestAnimationFrame=raf;g.last=performance.now();}
      return {frames,ticks,end:g.state.tick};
    },fixedFrames);
    const replay={...fixed,frameStats:q(fixed.frames),tickStats:q(fixed.ticks),fpsStats:q(fixed.frames.filter(x=>x>0).map(x=>1000/x))};
    if(layoutDiagnosis) {
      assert.equal(errors.length,0,errors.join('\n'));
      assert.equal(fixed.end,fixedFrames);
      return {version,kind,activity,order,dismiss,image,initial,end:await cache(),fixed:replay};
    }
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await cdp.send('Performance.enable');
    await p.evaluate(()=>{
      const g=window.__genesis.game;
      g.perf.reset();
      g.setSpeed(10);
    });
    await p.waitForTimeout(seconds*1000);
    const live=await p.evaluate(()=>{
      const g=window.__genesis.game;
      return {report:g.perf.report(),frame:g.perf.frame.values(),render:g.perf.render.values(),
        tick:g.perf.tick.values(),dropped:g.clock.droppedTicks};
    });
    const end=await cache();
    const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
    const before=await metrics();
    const control=[];
    let controlError;
    try {
      for(let attempt=0;attempt<3;attempt++) {
        let now=performance.now();
        await p.locator('[data-role="economy-toggle"]').tap();
        const pane=p.locator('#economy-panel .ep-pane').first();
        await pane.waitFor();
        const openMs=performance.now()-now;
        const bounds=await pane.boundingBox();
        await p.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
        now=performance.now();
        await p.mouse.wheel(0,400);
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const scrollMs=performance.now()-now;
        const scroll=await pane.evaluate(e=>e.scrollTop);
        now=performance.now();
        await p.locator('#economy-panel .close').tap();
        await pane.waitFor({state:'hidden'});
        control.push({openMs,scrollMs,scroll,closeMs:performance.now()-now});
      }
    } catch (error) {
      controlError=String(error.message);
    }
    const after=await metrics();
    const layout=Object.fromEntries(['LayoutCount','RecalcStyleCount','LayoutDuration','RecalcStyleDuration','Nodes'].map(k=>[k,(after[k]??0)-(before[k]??0)]));
    assert.equal(errors.length,0,errors.join('\n'));
    assert(live.frame.length>0 && live.tick.length>0);
    return {version,kind,activity,order,image,initial,end,live,control,controlError,layout,jsHeapUsedBytes:before.JSHeapUsedSize,
      liveFpsPercentiles:q(live.frame.filter(x=>x>0).map(x=>1000/x)),
      fixed:replay};
  } finally {await context.close();}
}
try {
  const paired=[
    ['base',baseUrl,'AB',[false,true]], ['candidate',candidateUrl,'AB',[false,true]],
    ['candidate',candidateUrl,'BA',[true,false]], ['base',baseUrl,'BA',[true,false]],
  ];
  if (process.env.Q1_PERF_RESUME==='1') {
    const previous=JSON.parse(await readFile(file,'utf8'));
    assert.deepEqual({base:previous.base,candidate:previous.candidate,environment:previous.environment}, {base:out.base,candidate:out.candidate,environment:out.environment});
    out.runs=previous.runs;
  }
  const diagnosticPairs=[
    ['base',baseUrl,'ABC',[true]], ['candidate',candidateUrl,'ABC',[true]], ['candidate',candidateUrl,'ABC-dismiss',[true],true],
    ['candidate',candidateUrl,'CBA-dismiss',[true],true], ['candidate',candidateUrl,'CBA',[true]], ['base',baseUrl,'CBA',[true]],
  ];
  for (const [version,url,order,activities,dismiss] of layoutDiagnosis ? diagnosticPairs : smoke ? paired.slice(0,1) : paired) {
    for (const kind of layoutDiagnosis ? ['crowd'] : ['natural','crowd']) for (const activity of smoke ? activities.slice(0,1) : activityRepeat ? [true] : activities) {
      if (out.runs.some(q=>q.version===version&&q.kind===kind&&q.activity===activity&&q.order===order)) continue;
      const result=await run(version,url,kind,activity,order,dismiss);
      out.runs.push(result);
      if(layoutDiagnosis) console.log(version,kind,order,result.fixed.frameStats);
      else console.log(version,kind,order,activity,result.live.report.fps.toFixed(1),result.live.report.frameMs.p95,result.fixed.frameStats.p95);
      await writeFile(file,JSON.stringify(out,null,2)+'\n');
    }
  }
} finally {await browser.close();}
if(out.runs.some(r=>r.controlError)) process.exitCode=1;
