/**
 * ARAÇ-TASARIM-2: what the number of pieces of a design costs to draw, with every vehicle in view (test set-up, no game).
 * 200 vehicles of 200 different designs at map size (13 px): the first frame, a moving frame with kept pictures and the share
 * of vehicles that had one, the same frame drawn directly; and one large vehicle (400 px) as in the editor. Milliseconds, medians. Chromium, processor slowed four times.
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
const DESIGNS = (n: number) => Array.from({ length: 200 }, (_, k) => {
  const parts = template('land', 'scout', 'mechanical');
  const mark = 1000003 * (k + 1);
  const pieces = Array.from({ length: n }, (_, i) => ({ n: i + 1, part: DECO[(i + k) % 8]!, on: 'side' as const, x: -450 + ((i * 173 + k * 37) % 900), y: 100 + ((i * 91 + k * 53) % 700), rot: ((i * 40 + k * 7) % 181) - 90, scale: 700 + ((i * 130 + k) % 800) }));
  return { cls: 'land' as const, style: 'mechanical' as const, parts, seed: k, art: { style: 'shell' as const, base: 'carbon' as const, mark }, place: autoPlace(parts, mark), forms: ownForms(parts, mark), ...(n ? { pieces } : {}) };
});
const o = { accent: '#e0b050' };
const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;
let looks: any[], sp: VehicleSprites, H = 13;
const frame = (now: number, kept: boolean) => {
  const t = performance.now();
  c.clearRect(0, 0, cv.width, cv.height);
  for (const [k, l] of looks.entries()) {
    c.save();
    c.translate(45 + (k % 20) * 91, 60 + Math.floor(k / 20) * 78);
    if (kept) sp.draw(c, l, H, 'moving', sp.frame(now, k, 'moving'), o, 2);
    else drawVehicleLocal(c, l, H, { ...o, phase: now / 120, moving: true });
    c.restore();
  }
  c.getImageData(0, 0, 1, 1);
  return performance.now() - t;
};
const fresh = () => new VehicleSprites((w, hh) => { const e = document.createElement('canvas'); e.width = w; e.height = hh; return e; });
// Pictures come a few a frame: walk on until twelve frames in a row made none.
(window as any).prepare = (n: number, h: number) => {
  looks = DESIGNS(n); H = h; sp = fresh();
  for (let t = 0, idle = 0; idle < 12 && t < 900; t++) { const was = sp.made; frame(t * 63, true); idle = sp.made === was ? idle + 1 : 0; }
};
(window as any).measure = () => {
  const was = [sp.used, sp.direct];
  const kept = med(Array.from({ length: 12 }, (_, i) => frame((900 + i) * 63, true)));
  const share = (sp.used - was[0]!) / (sp.used - was[0]! + sp.direct - was[1]!);
  const direct = med(Array.from({ length: 4 }, (_, i) => frame(i * 63, false)));
  const pictures = sp.size;
  sp = fresh();
  const first = frame(1, true);
  const editor = med(Array.from({ length: 12 }, (_, i) => { const t = performance.now(); c.clearRect(0, 0, 1830, 824); c.save(); c.translate(900, 400); drawVehicleLocal(c, looks[i]!, 400, { ...o, phase: 0, moving: false }); c.restore(); c.getImageData(0, 0, 1, 1); return performance.now() - t; }));
  return { kept, share, direct, first, editor, pictures };
};`);
await build({ configFile: false, logLevel: 'error', build: { outDir: dir, emptyOutDir: false, lib: { entry: src, formats: ['iife'], name: 'x', fileName: () => 'i.js' } } });
await writeFile(path.join(dir, 'i.html'), '<body><script src="i.js"></script>');
const b = await chromium.launch();
const out = [];
for (let rep = 0; rep < 5; rep++)
  for (const n of rep % 2 ? [48, 24, 12, 0] : [0, 12, 24, 48]) {
    const p = await b.newPage();
    await p.goto(`file://${path.join(dir, 'i.html')}`);
    await p.evaluate((k) => window.prepare(k, 13), n);
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    out.push({ rep, pieces: n, ...(await p.evaluate(() => window.measure())) });
    await p.close();
    if (process.env.LOG) console.log(JSON.stringify(out.at(-1)));
  }
await b.close();
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const n of [0, 12, 24, 48]) {
  const r = out.filter((x) => x.pieces === n);
  console.log(n, Object.fromEntries(['kept', 'share', 'direct', 'first', 'editor', 'pictures'].map((k) => [k, +med(r.map((x) => x[k])).toFixed(2)])));
}
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(out, null, 1));
