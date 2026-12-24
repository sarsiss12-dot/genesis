/**
 * ARAÇ-TASARIM-3: 200 vehicles of 200 different designs of 8 further pieces, all in the picture at once (a scene of its own, no game: on
 * the map what stands in one place is one mark). Far (11 px), middle (18 px) and near (32 px, the largest the map draws), all on
 * their way, the first 90 frames from an empty cache (a view just opened: a second and a half); then the same standing. Builds take
 * turns. Milliseconds a frame: median, p95 and the slowest. Chromium, processor not slowed.
 * Usage: node e2e/crowd.bench.mjs out.jsonl 5 e1=<tree> e2=<tree>
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { build } from 'vite';

const [out, reps, ...trees] = process.argv.slice(2);
const dir = await mkdtemp(path.join(tmpdir(), 'crowd-'));
const code = {};
for (const t of trees) {
  const [label, root] = t.split('=');
  const at = path.resolve(root, 'src').replaceAll('\\', '/');
  const src = path.join(dir, `${label}.ts`);
  await writeFile(src, `
import { VehicleSprites } from '${at}/app/vehicleSprites';
import { template } from '${at}/sim/vehicles';
import { autoPlace, ownForms } from '${at}/sim/designCore';
const DECO = ['d_fin', 'd_lamp', 'd_plate', 'd_rail', 'd_crate', 'd_stack', 'd_port', 'd_antenna'];
const L = Array.from({ length: 200 }, (_, k) => {
  const [cls, style] = ([['land', 'mechanical'], ['land', 'biological'], ['air', 'mechanical'], ['sub', 'mechanical'], ['sub', 'biological']] as const)[k % 5]!;
  const parts = template(cls, 'scout', style);
  const mark = 1000003 * (k + 1);
  const pieces = Array.from({ length: 8 }, (_, i) => ({ n: i + 1, part: DECO[(i + k) % 8]!, on: 'side' as const, x: -450 + ((i * 173 + k * 37) % 900), y: 100 + ((i * 91 + k * 53) % 700), rot: ((i * 40 + k * 7) % 181) - 90, scale: 700 + ((i * 130 + k) % 800) }));
  return { cls, style, parts, seed: k, art: { style: 'shell' as const, base: 'carbon' as const, mark }, place: autoPlace(parts, mark), forms: ownForms(parts, mark), pieces };
});
const cv = document.body.appendChild(document.createElement('canvas'));
cv.width = 1830; cv.height = 824;
const c = cv.getContext('2d')!;
(window as unknown as { crowd: unknown }).crowd = (px: number, state: 'moving' | 'still') => {
  const sp = new VehicleSprites((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
  const T: number[] = [];
  for (let f = 0; f < 90; f++) {
    const now = 1000 + f * 16;
    const t0 = performance.now();
    c.clearRect(0, 0, cv.width, cv.height);
    L.forEach((l, k) => {
      c.save();
      c.scale(2, 2);
      c.translate(22 + (k % 20) * 45, 25 + Math.floor(k / 20) * 40);
      sp.draw(c, l as never, px, state, sp.frame(now, k, state), { accent: '#e0b050' }, 2);
      c.restore();
    });
    c.getImageData(0, 0, 1, 1);
    T.push(performance.now() - t0);
  }
  const s = T.sort((a, b) => a - b);
  return { median: s[45], p95: s[85], first: s[89], made: sp.made, direct: sp.direct };
};
`);
  await build({ configFile: false, logLevel: 'error', build: { outDir: dir, emptyOutDir: false, lib: { entry: src, formats: ['iife'], name: 'x', fileName: () => `${label}.js` } } });
  code[label] = await readFile(path.join(dir, `${label}.js`), 'utf8');
}
writeFileSync(out, '');
const b = await chromium.launch();
const labels = Object.keys(code);
for (let r = 0; r < Number(reps); r++)
  for (let q = 0; q < labels.length; q++) {
    const label = labels[(q + r) % labels.length];
    const p = await b.newPage();
    await p.setContent('<body></body>');
    await p.addScriptTag({ content: code[label] });
    for (const [px, state] of [[11, 'moving'], [18, 'moving'], [32, 'moving'], [32, 'still']]) appendFileSync(out, JSON.stringify({ build: label, rep: r, px, state, ...(await p.evaluate(([px, state]) => window.crowd(px, state), [px, state])) }) + '\n');
    await p.close();
  }
await b.close();
