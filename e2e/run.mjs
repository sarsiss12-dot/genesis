// Usage: npm run build && npm run e2e   (writes e2e/results/*.json and screenshots)
import { startServer } from './server.mjs';
import { runUi } from './ui.e2e.mjs';
import { runPerf } from './perf.e2e.mjs';
import { runPregame } from './pregame.e2e.mjs';
import { runHudUi } from './hudui.e2e.mjs';
import { runVehicles } from './vehicles.e2e.mjs';
import { runAndroid } from './android.e2e.mjs';
import { runAirSub } from './airsub.e2e.mjs';
import { runF63 } from './f63.e2e.mjs';
import { runClose } from './close.e2e.mjs';
import { runK1 } from './k1.e2e.mjs';
import { runK2 } from './k2.e2e.mjs';
import { runK21 } from './k21.e2e.mjs';
import { runK3 } from './k3.e2e.mjs';
import { runE1 } from './e1.e2e.mjs';
import { runE2 } from './e2.e2e.mjs';
import { runV1 } from './v1.e2e.mjs';
import { runV2 } from './v2.e2e.mjs';
import { runV3 } from './v3.e2e.mjs';
import { runL1 } from './l1.e2e.mjs';
import { runL11 } from './l11.e2e.mjs';
import { runT11 } from './t11.e2e.mjs';
import { chromium } from 'playwright';

const outDir = new URL('./results/', import.meta.url).pathname;
const which = process.argv[2] ?? 'all';
// E2E_URL: use a preview that already runs (several groups side by side share one server).
const server = process.env.E2E_URL ? { url: process.env.E2E_URL, stop() {} } : await startServer();
let ok = true;
try {
  if (which === 'all' || which === 'ui') ok = (await runUi(server.url, outDir)) && ok;
  if (which === 'all' || which === 'perf') await runPerf(server.url, outDir);
  if (which === 'hud') {
    // Quick run of the HUD.1 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runHudUi(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'vehicles') {
    // Quick run of the F6.0 vehicle checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runVehicles(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
      await runAirSub(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'android') {
    // Quick run of the F6.1-01 Android checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runAndroid(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'f63') {
    // Quick run of the F6.3 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runF63(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'k1') {
    // Quick run of the KOMPLEKS-1 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runK1(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'k2') {
    // Quick run of the KOMPLEKS-2 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runK2(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'k21') {
    // Quick run of the KOMPLEKS-2.1 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runK21(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'k3') {
    // Quick run of the KOMPLEKS-3 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runK3(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'e1') {
    // Quick run of the ENDÜSTRİ-1 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runE1(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'v1') {
    // Quick run of the ENDÜSTRİ-2.1 and ARAÇ-TASARIM-1 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runV1(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'v2') {
    // Quick run of the ARAÇ-TASARIM-2 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runV2(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'l1') {
    // Quick run of the LOJİSTİK-1 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runL1(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'l11') {
    // Quick run of the LOJİSTİK-1 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runL11(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'v3') {
    // Quick run of the ARAÇ-TASARIM-3 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runV3(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'e2') {
    // Quick run of the ENDÜSTRİ-2 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runE2(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 't11') {
    // Quick run of the KOMPLEKS-1.1 checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runT11(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'close') {
    // Quick run of the F6.3-CLOSE checks alone (also part of 'ui').
    const browser = await chromium.launch();
    try {
      await runClose(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
  if (which === 'pregame') {
    // Quick run of the pregame checks alone (the full set is part of 'ui').
    const browser = await chromium.launch();
    try {
      await runPregame(browser, server.url, outDir, (name, pass, detail = '') => {
        ok &&= !!pass;
        console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
      });
    } finally {
      await browser.close();
    }
  }
} finally {
  server.stop();
}
process.exit(ok ? 0 : 1);
