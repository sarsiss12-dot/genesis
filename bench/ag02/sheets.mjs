import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../../docs/screenshots/AG-02-VISUAL/', import.meta.url));
const sheets = {
  architecture: [
    ['Karbon · mekanik', 'carbon-machine'], ['Karbon · biyoorganik', 'carbon-bio'],
    ['Silisyum · mekanik', 'silicon-machine'], ['Silisyum · biyoorganik', 'silicon-bio'],
    ['Bor · mekanik', 'boron-machine'], ['Bor · biyoorganik', 'boron-bio'],
    ['Melez · mekanik', 'carbonSilicon-machine'], ['Melez · biyoorganik', 'carbonSilicon-bio'],
    ['Karbon · eksenli ırk', 'race-axial'], ['Karbon · radyal ırk', 'race-radial'],
  ],
  worlds: [
    ['Doğal başlangıç · yakın', 'normal-near'], ['Doğal başlangıç · orta', 'normal-mid'],
    ['Doğal başlangıç · uzak', 'normal-far'], ['Kara · hazırlanan gece sahnesi', 'race-axial-night'],
    ['Doğal silisyum ekolojisi', 'native-silicon'], ['Doğal bor ekolojisi', 'native-boron'],
    ['Doğal melez ekolojisi', 'native-hybrid'], ['Doğal sucul · su', 'water-normal'],
    ['Doğal sucul · amonyak', 'ammonia-normal'], ['Doğal sucul · metan', 'methane-normal'],
    ['Yabancı yapı · su · HUD %70', 'water-foreign'], ['Yabancı yapı · amonyak · HUD %70', 'ammonia-foreign'],
    ['Yabancı yapı · metan · HUD %70', 'methane-foreign'], ['Amonyak · HUD %120', 'ammonia-hud120'],
  ],
  'modules-and-layers': [
    ...[1, 3, 5, 10, 15].map(n => [n + ' depo modülü', 'modules-' + String(n).padStart(2, '0')]),
    ['Maden · Faaliyet açık', 'normal-activity'], ['Maden · Faaliyet kapalı', 'normal-activity-off'],
    ['Gözlemevi · Faaliyet açık', 'observatory-activity-on'],
    ['Gözlemevi · Faaliyet kapalı', 'observatory-activity-off'],
    ['Son görülen varlık · Faaliyet açık', 'remembered-activity-on'],
    ['Son görülen varlık · Faaliyet kapalı', 'remembered-activity-off'],
  ],
};
const work = await mkdtemp(path.join(root, '.sheet-'));
const magick = (...args) => {
  const result = spawnSync('magick', args, { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr);
};
try {
  for (const [name, scenes] of Object.entries(sheets)) {
    const rows = [];
    for (const [title, id] of scenes) {
      const row = path.join(work, id + '.png');
      const label = side => ['(', '-size', '640x30', 'xc:#171d25', '-font', 'DejaVu-Sans', '-pointsize', '15',
        '-gravity', 'west', '-fill', '#ecedf1', '-annotate', '+12+0', side + '  ·  ' + title, ')'];
      const cell = (side, kind) => ['(', ...label(side),
        '(', path.join(root, kind, id + '.png'), '-resize', '640x267', '-gravity', 'center', '-background', '#11151b',
        '-extent', '640x267', ')', '-append', ')'];
      magick(...cell('Önce', 'before'), ...cell('Sonra', 'after'), '+append', row);
      rows.push(row);
    }
    magick(...rows, '-append', path.join(root, name + '.png'));
  }
} finally {
  await rm(work, { recursive: true });
}
