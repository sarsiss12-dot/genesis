/**
 * ARAÇ-TASARIM-2: what the number of pieces of a design costs to draw, with every vehicle in view (test set-up, no game).
 * 200 vehicles of 200 different designs at map size: first frames (pictures are made), then moving frames; direct drawing
 * without kept pictures for comparison; and one large vehicle as in the editor. Chromium, processor slowed four times.
 * Usage: node e2e/pieces.bench.mjs out.json
 */
import { writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { build } from 'vite';

const dir = await mkdtemp(path.join(tmpdir(), 'pieces-'));
const src = path.join(dir, 'i.ts');
const at = path.resolve('src').replaceAll('\\', '/');
await writeFile(src, `
import { drawVehicleLocal } from '${at}/app/vehicleArt';
import { VehicleSprites } from '${at}/app/vehicleSprites';
import { template } from '${at}/sim/vehicles';
import { autoPlace, ownForms } from '${at}/sim/designCore';
const DECO = ['d_fin', 'd_lamp', 'd_plate', 'd_rail', 'd_crate', 'd_stack', 'd_port', 'd_antenna'];
const cv = document.body.appendChild(document.createElement('canvas'));
cv.width = 1830; cv.height = 824;
const c = cv.getContext('2d')!;
(window as any).run = (n: number, h: number) => {
  const looks = Array.from({ length: 200 }, (_, k) => {
    const parts = template('land', 'scout', 'mechanical');
    const mark = 1000003 * (k + 1);
    const pieces = Array.from({ length: n }, (_, i) => ({ n: i + 1, part: DECO[(i + k) % 8]!, on: 'side' as const, x: -450 + ((i * 173 + k * 37) % 900), y: 100 + ((i * 91 + k * 53) % 700), rot: ((i * 40 + k * 7) % 181) - 90, scale: 700 + ((i * 130 + k) % 800) }));
    return { cls: 'land' as const, style: 'mechanical' as const, parts, seed: k, art: { style: 'shell' as const, base: 'carbon' as const, mark }, place: autoPlace(parts, mark), forms: ownForms(parts, mark), ...(n ? { pieces } : {}) };
  });
  const sp = new VehicleSprites((w, hh) => { const e = document.createElement('canvas'); e.width = w; e.height = hh; return e; });
  const o = { accent: '#e0b050' };
  const frame = (now: number, kept: boolean) => {
    const t = performance.now();
    c.clearRect(0, 0, cv.width, cv.height);
    for (const [k, l] of looks.entries()) {
      c.save();
      c.translate(45 + (k % 20) * 91, 60 + Math.floor(k / 20) * 78);
      if (kept) sp.draw(c, l, h, 'moving', sp.frame(now, k, 'moving'), o, 2);
      else drawVehicleLocal(c, l, h, { ...o, phase: now / 120, moving: true });
      c.restore();
    }
    c.getImageData(0, 0, 1, 1);
    return performance.now() - t;
  };
  const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;
  const p95 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)]!;
  const first = Array.from({ length: 24 }, (_, i) => frame(i * 63, true));
  const warm = Array.from({ length: 60 }, (_, i) => frame(24 * 63 + i * 63, true));
  const direct = Array.from({ length: 12 }, (_, i) => frame(i * 63, false));
  const big = Array.from({ length: 40 }, (_, i) => { const t = performance.now(); c.clearRect(0, 0, 1830, 824); c.save(); c.translate(900, 400); drawVehicleLocal(c, looks[i]!, 400, { ...o, phase: 0, moving: false }); c.restore(); c.getImageData(0, 0, 1, 1); return performance.now() - t; });
  return { pieces: n, h, firstMax: Math.max(...first), warmMed: med(warm), warmP95: p95(warm), directMed: med(direct), editorMed: med(big), pictures: sp.size, direct: sp.direct };
};`);
await build({ configFile: false, logLevel: 'error', build: { outDir: dir, emptyOutDir: false, lib: { entry: src, formats: ['iife'], name: 'x', fileName: () => 'i.js' } } });
await writeFile(path.join(dir, 'i.html'), '<body><script src="i.js"></script>');
const b = await chromium.launch();
const out = [];
for (let rep = 0; rep < 5; rep++)
  for (const n of rep % 2 ? [48, 36, 24, 12, 0] : [0, 12, 24, 36, 48]) {
    const p = await b.newPage();
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.goto(`file://${path.join(dir, 'i.html')}`);
    out.push({ rep, ...(await p.evaluate((k) => window.run(k, 13), n)) });
    await p.close();
  }
await b.close();
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const n of [0, 12, 24, 36, 48]) {
  const r = out.filter((x) => x.pieces === n);
  console.log(n, Object.fromEntries(['firstMax', 'warmMed', 'warmP95', 'directMed', 'editorMed', 'pictures', 'direct'].map((k) => [k, +med(r.map((x) => x[k])).toFixed(2)])));
}
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(out, null, 1));
