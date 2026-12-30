import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { runGorNat, runGor } from '../../e2e/gor.e2e.mjs';
import { runKol, runKolNat } from '../../e2e/kol.e2e.mjs';
import { runYas } from '../../e2e/yas.e2e.mjs';
import { runYersecB, runYersecC, runYersecD, runYersecE } from '../../e2e/yersec.e2e.mjs';
import { runB1 } from '../../e2e/b1.e2e.mjs';
import { runV1 } from '../../e2e/v1.e2e.mjs';
import { runAstNat } from '../../e2e/ast.e2e.mjs';

const url=process.env.AUDIT_URL ?? 'http://127.0.0.1:4193/';
const evidenceDir=fileURLToPath(new URL('.',import.meta.url));
const root=fileURLToPath(new URL('../../docs/screenshots/GENESIS-QUALITY-AUDIT/raw/',import.meta.url));
const available={gornat:runGorNat, gorfixed:runGor, kolnat:runKolNat, kolfixed:runKol, yasfixed:runYas, yersecb:runYersecB, yersecc:runYersecC, yersecd:runYersecD, yersece:runYersecE, science:runB1, vehicle:runV1, astnat:runAstNat};
const parts=process.argv.slice(2);
if (!parts.length || parts.some(p=>!available[p])) throw new Error('Select targeted audit parts');
const browser=await chromium.launch({executablePath:process.env.AUDIT_CHROMIUM});
await mkdir(root,{recursive:true});

let failed=false;
for(const part of parts) {
  const started=performance.now();
  const checks=[];
  const images=[];
  // Reuse current game workflows while redirecting every screenshot to the audit evidence folder.
  const captureBrowser={
    async newContext(options) {
      const context=await browser.newContext(options);
      const newPage=context.newPage.bind(context);
      context.newPage=async()=>{
        const page=await newPage();
        const screenshot=page.screenshot.bind(page);
        page.screenshot=async options=>{
          if(!options?.path) return screenshot(options);
          const name=part+'-'+path.basename(options.path);
          const img=await screenshot({...options,path:path.join(root,name),scale:'css'});
          const state=await page.evaluate(()=> {
            const G=window.__genesis;
            const g=G?.game;
            return {viewport:[innerWidth,innerHeight,devicePixelRatio], tick:g?.state.tick, seed:G?.config.seed,
              zoom:g?.camera.zoom, hud:g?.settings.hudScale, activity:g?.settings.activity, selection:g?.selection,
              panels:[...document.querySelectorAll('#card,#details,#module-panel,#economy-panel')].filter(e=>e.getClientRects().length).map(e=>e.id)};
          });
          images.push({file:name,wallMs:Math.round(performance.now()-started),...state});
          return img;
        };
        return page;
      };
      return context;
    },
  };
  let error;
  try {
    await available[part](captureBrowser,url,evidenceDir,(name,ok,detail='')=>{
      checks.push({name,ok:!!ok,detail,wallMs:Math.round(performance.now()-started)});
      console.log(part,ok?'PASS':'FAIL',name);
    });
  } catch(e) {error=String(e.stack??e); console.error(error);}
  failed ||= !!error || checks.some(check=>!check.ok);
  await writeFile(new URL(part+'.json',import.meta.url),JSON.stringify({
    part,revision:process.env.AUDIT_REV,chromium:browser.version(),checks,images,error,wallMs:Math.round(performance.now()-started),
  },null,2)+'\n');
}
await browser.close();
if(failed) process.exitCode=1;
